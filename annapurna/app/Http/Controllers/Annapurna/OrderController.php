<?php

namespace App\Http\Controllers\Annapurna;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Payment;
use App\Models\Refund;
use App\Models\Sale;
use App\Models\Setting;
use App\Services\PaymentService;
use App\Support\Audit;
use App\Support\OrderPresenter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * Daftar & aksi status booking yang dibaca langsung dari database
 * (menggantikan data booking di localStorage untuk halaman admin/booking dan pesanan).
 */
class OrderController extends Controller
{
    private const ACTIVE = ['menunggu_pembayaran', 'menunggu_konfirmasi', 'dikonfirmasi'];

    /** Tabel yang perubahannya berarti "ada pesanan baru / berubah" bagi panel admin. */
    private const PULSE_TABLES = ['bookings', 'sales', 'laundry_orders', 'payments', 'booking_extensions', 'booking_changes', 'refunds', 'booking_returns'];

    /**
     * GET /api/admin/denyut — tanda perubahan data pesanan (jumlah baris + waktu ubah terakhir per tabel).
     * Dipanggil panel admin tiap beberapa detik; ringan (satu query agregat per tabel), sehingga daftar pesanan
     * lengkap hanya diambil ulang bila tanda ini berubah.
     */
    public function adminPulse(): JsonResponse
    {
        $parts = [];
        foreach (self::PULSE_TABLES as $t) {
            $row = DB::table($t)->selectRaw('COUNT(*) as c, MAX(updated_at) as u')->first();
            $parts[] = $t . ':' . ($row->c ?? 0) . ':' . ($row->u ?? '');
        }

        return response()->json(['ok' => true, 'sig' => sha1(implode('|', $parts))]);
    }

    /** GET /api/admin/bookings — semua booking (FE sendiri menyembunyikan pesanan online yang belum dibayar). */
    public function adminBookings(): JsonResponse
    {
        $rows = Booking::with(OrderPresenter::BOOKING_WITH)
            ->latest('id')
            ->limit(1000)
            ->get()
            ->map(fn ($b) => OrderPresenter::booking($b));

        return response()->json(['ok' => true, 'data' => $rows]);
    }

    /** GET /api/admin/sales — semua penjualan (online & kasir) dalam bentuk objek tampilan. */
    public function adminSales(): JsonResponse
    {
        $rows = \App\Models\Sale::with(OrderPresenter::SALE_WITH)
            ->latest('id')
            ->limit(1000)
            ->get()
            ->map(fn ($s) => OrderPresenter::sale($s));

        return response()->json(['ok' => true, 'data' => $rows]);
    }

    /** GET /api/pesanan — booking & pembelian milik customer yang sedang login. */
    public function myOrders(): JsonResponse
    {
        $user = Auth::user();
        $mine = fn ($q) => $q->where('user_id', $user->id)->orWhere('customer_email', strtolower($user->email));

        return response()->json(['ok' => true, 'data' => [
            'bookings' => Booking::with(OrderPresenter::BOOKING_WITH)->where($mine)->latest('id')->get()->map(fn ($b) => OrderPresenter::booking($b)),
            'sales' => Sale::with(OrderPresenter::SALE_WITH)->where($mine)->latest('id')->get()->map(fn ($s) => OrderPresenter::sale($s)),
        ]]);
    }

    /**
     * POST /api/admin/booking/{id}/verifikasi  { action: terima|tolak, reason? }
     * terima: verifikasi bukti DP yang menunggu, atau (tanpa bukti) catat DP diterima manual.
     * tolak : bukti ditolak, booking kembali menunggu pembayaran dengan batas waktu baru.
     */
    public function verifyBooking(Request $request, string $id): JsonResponse
    {
        $v = $request->validate([
            'action' => 'required|in:terima,tolak',
            'reason' => 'nullable|string|max:255',
        ]);

        return $this->tx(function () use ($id, $v) {
            $b = $this->lockBooking($id);

            if ($v['action'] === 'terima') {
                if (!in_array($b->status, ['menunggu_pembayaran', 'menunggu_konfirmasi'], true)) {
                    throw new \DomainException("Booking berstatus {$b->status}, DP tidak bisa diverifikasi lagi.");
                }
                $pending = $b->payments()->where('status', 'pending')->where('payment_type', 'DP')->latest('id')->first();
                if (!$pending) {
                    // "Tandai DP dibayar": customer transfer/bayar tanpa unggah bukti
                    $pending = Payment::create([
                        'booking_id' => $b->id,
                        'payment_type' => 'DP',
                        'amount' => $b->dp_amount,
                        'payment_method' => 'Dicatat admin',
                        'status' => 'pending',
                        'paid_at' => now(),
                        'notes' => 'DP ditandai dibayar oleh ' . (Auth::user()->name ?? 'admin'),
                    ]);
                }
                PaymentService::verify($pending);
            } else {
                if ($b->status !== 'menunggu_konfirmasi') {
                    throw new \DomainException('Hanya booking yang menunggu konfirmasi yang buktinya bisa ditolak.');
                }
                $b->payments()->where('status', 'pending')->update([
                    'status' => 'rejected',
                    'notes' => 'Ditolak: ' . ($v['reason'] ?? '-'),
                    'verified_by' => Auth::id(),
                    'verified_at' => now(),
                ]);
                $b->update([
                    'status' => 'menunggu_pembayaran',
                    'payment_status' => 'unpaid',
                    // beri waktu unggah ulang; tanpa ini scheduler langsung membatalkan
                    'expired_at' => now()->addHours((int) Setting::get('pay_window_hours', 1)),
                ]);
                Audit::log('rental', "Menolak bukti pembayaran {$this->ref($b)}" . (!empty($v['reason']) ? " ({$v['reason']})" : ''), $b);
            }

            return $this->ok($b);
        });
    }

    /**
     * POST /api/admin/booking/{id}/batal
     * { reason, dp_mode: refund|forfeit, full_refund?, refund_method?, refund_bank?, refund_account_number?, refund_account_name? }
     * Metode pengembalian boleh dikosongkan admin dan dilengkapi saat Proses refund.
     * full_refund = pembatalan karena kesalahan / keterlambatan toko → DP dikembalikan 100% (tidak memakai persen refund).
     */
    public function adminCancel(Request $request, string $id): JsonResponse
    {
        $v = $request->validate(array_merge([
            'reason' => 'required|string|max:255',
            'dp_mode' => 'nullable|in:refund,forfeit,none',
            'full_refund' => 'nullable|boolean',
        ], self::refundRules()), self::refundMessages());

        return $this->tx(function () use ($id, $v) {
            $b = $this->lockBooking($id);
            if (!in_array($b->status, self::ACTIVE, true)) {
                throw new \DomainException("Booking berstatus {$b->status} tidak bisa dibatalkan.");
            }
            $this->cancel($b, $v['reason'], ($v['dp_mode'] ?? 'refund') !== 'forfeit', 'admin', $v);

            return $this->ok($b);
        });
    }

    /**
     * POST /api/pesanan/{id}/batal — pembatalan oleh customer, aturan H-n dihitung di server.
     * { reason, refund_method (wajib bila DP dikembalikan): transfer|tunai, refund_bank, refund_account_number, refund_account_name }
     */
    public function customerCancel(Request $request, string $id): JsonResponse
    {
        $v = $request->validate(array_merge(['reason' => 'required|string|max:255'], self::refundRules()), self::refundMessages());
        $user = Auth::user();

        return $this->tx(function () use ($id, $v, $user) {
            $b = $this->lockBooking($id);
            $owns = ($b->user_id && $b->user_id === $user->id) || strtolower((string) $b->customer_email) === strtolower($user->email);
            abort_unless($owns, 404);
            if (!in_array($b->status, self::ACTIVE, true)) {
                throw new \DomainException('Booking ini sudah tidak bisa dibatalkan.');
            }
            $cancelDays = (int) Setting::get('cancel_days', 2);
            $refundable = now()->startOfDay()->diffInDays($b->start_date->copy()->startOfDay(), false) >= $cancelDays;
            if ($refundable && $this->hasDp($b) && empty($v['refund_method'])) {
                throw new \DomainException('Pilih metode pengembalian DP: transfer atau tunai.');
            }
            $this->cancel($b, $v['reason'], $refundable, 'customer', $v);

            return $this->ok($b);
        });
    }

    private function hasDp(Booking $b): bool
    {
        return $b->payments()->whereIn('status', ['verified', 'pending'])->exists()
            || in_array($b->payment_status, ['dp_verifying', 'dp_paid', 'lunas'], true);
    }

    private function cancel(Booking $b, string $reason, bool $refund, string $by, array $v = []): void
    {
        // Hak refund = uang masuk (terverifikasi + bukti yang belum sempat dicek) × persen refund
        $received = (int) $b->payments()->whereIn('status', ['verified', 'pending'])->sum('amount');
        $pct = !empty($v['full_refund']) ? 100 : max(0, min(100, (int) Setting::get('refund_percent', 100)));
        $hasDp = $this->hasDp($b);

        $b->payments()->where('status', 'pending')->update(['status' => 'rejected', 'notes' => 'Booking dibatalkan']);
        $b->update(array_merge([
            'status' => 'dibatalkan',
            'cancel_at' => now(),
            'cancel_reason' => $reason,
            'cancel_auto' => false,
            'expired_at' => null,
        ], $hasDp ? ['payment_status' => $refund ? 'refund_pending' : 'forfeited'] : []));

        if ($hasDp) {
            $method = $refund ? ($v['refund_method'] ?? null) : null;
            $tf = $method === 'transfer';
            Refund::updateOrCreate(['booking_id' => $b->id], [
                'amount' => $refund ? (int) round($received * $pct / 100) : $received,
                'method' => $method,
                'bank_name' => $tf ? $v['refund_bank'] : null,
                'account_number' => $tf ? $v['refund_account_number'] : null,
                'account_name' => $tf ? $v['refund_account_name'] : null,
                'reason' => $reason,
                'status' => $refund ? 'menunggu' : 'hangus',
                'requested_by' => $by,
            ]);
        }

        $how = $hasDp ? ($refund ? ' (DP dikembalikan' . (!empty($v['refund_method']) ? ", {$v['refund_method']}" : '') . ')' : ' (DP hangus)') : '';
        Audit::log('rental', ($by === 'admin' ? 'Membatalkan' : 'Customer membatalkan') . " booking {$this->ref($b)}: {$reason}{$how}", $b);
    }

    /** Isian metode pengembalian DP (sama dengan form FE UI.refundFields). */
    private static function refundRules(): array
    {
        return [
            'refund_method' => 'nullable|in:transfer,tunai',
            'refund_bank' => 'nullable|required_if:refund_method,transfer|string|max:60',
            'refund_account_number' => ['nullable', 'required_if:refund_method,transfer', 'regex:/^\d{6,30}$/'],
            'refund_account_name' => 'nullable|required_if:refund_method,transfer|string|max:100',
        ];
    }

    private static function refundMessages(): array
    {
        return [
            'reason.required' => 'Tulis alasan pembatalan.',
            'refund_bank.required_if' => 'Isi nama bank / e-wallet tujuan.',
            'refund_account_number.required_if' => 'Isi nomor rekening / HP e-wallet.',
            'refund_account_number.regex' => 'Nomor rekening / HP e-wallet harus 6–30 digit angka.',
            'refund_account_name.required_if' => 'Isi nama pemilik rekening.',
        ];
    }

    private function lockBooking(string $id): Booking
    {
        $found = Booking::findByRef($id);
        abort_unless($found, 404, 'Booking tidak ditemukan.');

        return Booking::whereKey($found->id)->lockForUpdate()->first();
    }

    private function ref(Booking $b): string
    {
        return $b->nota_no ?: $b->booking_code;
    }

    private function ok(Booking $b): JsonResponse
    {
        $b = $b->fresh(OrderPresenter::BOOKING_WITH);

        return response()->json(['ok' => true, 'data' => OrderPresenter::booking($b)]);
    }

    /**
     * POST /api/admin/sale/{id}/status  { status, reason?, payment_method? }
     * Status pesanan beli disimpan di server supaya customer & perangkat admin lain melihat perubahan yang sama.
     *   lunas        : bukti transfer yang menunggu diverifikasi, atau (tanpa bukti) catat pembayaran diterima → diproses
     *   tolak_bukti  : bukti ditolak, pesanan kembali menunggu pembayaran dengan batas waktu baru
     *   dikemas | siap_diambil | selesai : maju sesuai alur (pembayaran harus sudah lunas)
     *   dibatalkan   : stok pesanan online dikembalikan, bukti yang belum dicek ditandai ditolak
     */
    public function adminSaleStatus(Request $request, string $id): JsonResponse
    {
        $v = $request->validate([
            'status' => 'required|in:lunas,tolak_bukti,dikemas,siap_diambil,selesai,dibatalkan',
            'reason' => 'nullable|string|max:255',
            'payment_method' => 'nullable|string|max:50',
        ]);

        return $this->tx(function () use ($id, $v) {
            $s = $this->lockSale($id);
            if (in_array($s->status, ['selesai', 'dibatalkan'], true)) {
                throw new \DomainException('Pesanan ini sudah ' . str_replace('_', ' ', $s->status) . ', statusnya tidak bisa diubah lagi.');
            }
            $to = $v['status'];
            if ($to === 'lunas') {
                if ($s->payment_status === 'paid') {
                    throw new \DomainException('Pesanan ini sudah lunas.');
                }
                $p = $s->payments()->where('status', 'pending')->latest('id')->first()
                    ?? Payment::create([
                        'sale_id' => $s->id, 'payment_type' => 'Penjualan', 'amount' => max(1, (int) $s->total_amount),
                        'payment_method' => $v['payment_method'] ?? 'Tunai', 'status' => 'pending', 'paid_at' => now(),
                        'notes' => 'Dicatat admin (tanpa bukti unggahan)',
                    ]);
                PaymentService::verify($p);   // status → diproses, pemasukan tercatat sekali
            } elseif ($to === 'tolak_bukti') {
                if (! $s->payments()->where('status', 'pending')->exists()) {
                    throw new \DomainException('Tidak ada bukti pembayaran yang menunggu dicek.');
                }
                $s->payments()->where('status', 'pending')->update(['status' => 'rejected']);
                $s->update([
                    'status' => 'menunggu_pembayaran',
                    'payment_status' => 'unpaid',
                    'expired_at' => now()->addHours(max(1, (int) Setting::get('pay_window_hours', 1))),
                ]);
            } elseif ($to === 'dibatalkan') {
                \App\Support\SaleStock::restore($s);
                $s->payments()->where('status', 'pending')->update(['status' => 'rejected']);
                $s->update([
                    'status' => 'dibatalkan',
                    // Bukti yang belum dicek ikut ditolak; yang sudah lunas tetap "paid" (dikembalikan manual oleh toko)
                    'payment_status' => $s->payment_status === 'verifying' ? 'unpaid' : $s->payment_status,
                    'cancel_at' => now(),
                    'cancel_reason' => trim((string) ($v['reason'] ?? '')) ?: 'Dibatalkan admin',
                    'cancel_auto' => false,
                ]);
            } else {
                if ($s->payment_status !== 'paid') {
                    throw new \DomainException('Pembayaran pesanan ini belum diverifikasi.');
                }
                $flow = ['menunggu_pembayaran', 'diproses', 'dikemas', 'siap_diambil', 'selesai'];
                if (array_search($to, $flow, true) <= array_search($s->status, $flow, true)) {
                    throw new \DomainException('Status pesanan tidak bisa dimundurkan.');
                }
                $s->update(['status' => $to]);
            }

            return response()->json(['ok' => true, 'data' => OrderPresenter::sale($s->fresh(OrderPresenter::SALE_WITH))]);
        });
    }

    /**
     * POST /api/pesanan/beli/{id}/batal — customer membatalkan pesanan beli yang BELUM dibayar.
     * Stok dikembalikan. Pesanan yang sudah mengunggah bukti / lunas harus dibatalkan lewat toko.
     */
    public function customerSaleCancel(string $id): JsonResponse
    {
        return $this->tx(function () use ($id) {
            $s = $this->lockOwnSale($id);
            if ($s->status !== 'menunggu_pembayaran' || $s->payment_status !== 'unpaid' || $s->payments()->where('status', 'pending')->exists()) {
                throw new \DomainException('Pesanan ini sudah dibayar atau sedang diperiksa toko. Hubungi admin untuk membatalkan.');
            }
            \App\Support\SaleStock::restore($s);
            $s->update(['status' => 'dibatalkan', 'cancel_at' => now(), 'cancel_reason' => 'Dibatalkan customer', 'cancel_auto' => false]);

            return response()->json(['ok' => true, 'data' => OrderPresenter::sale($s->fresh(OrderPresenter::SALE_WITH))]);
        });
    }

    /** POST /api/pesanan/beli/{id}/diterima — customer menandai pesanan beli sudah diambil / diterima. */
    public function customerSaleReceived(string $id): JsonResponse
    {
        return $this->tx(function () use ($id) {
            $s = $this->lockOwnSale($id);
            if ($s->status !== 'siap_diambil' || $s->payment_status !== 'paid') {
                throw new \DomainException('Pesanan ini belum siap diambil.');
            }
            $s->update(['status' => 'selesai']);

            return response()->json(['ok' => true, 'data' => OrderPresenter::sale($s->fresh(OrderPresenter::SALE_WITH))]);
        });
    }

    /**
     * GET /api/pesanan/denyut — tanda perubahan pesanan & notifikasi milik customer yang sedang login.
     * Dipanggil Pesanan Saya tiap ±30 detik (ringan: beberapa query agregat); daftar lengkap hanya diambil bila tanda berubah,
     * sehingga status baru (mis. admin memverifikasi pembayaran) tampil tanpa refresh.
     */
    public function myPulse(): JsonResponse
    {
        $u = Auth::user();
        $mine = fn ($q) => $q->where('user_id', $u->id)->orWhere('customer_email', strtolower($u->email));
        $agg = fn ($q) => $q->selectRaw('COUNT(*) as c, MAX(updated_at) as u')->first();
        $one = fn ($r) => ($r->c ?? 0) . ':' . ($r->u ?? '');

        $bIds = Booking::where($mine)->pluck('id')->all();
        $sIds = Sale::where($mine)->pluck('id')->all();
        $parts = [
            $one($agg(Booking::where($mine))),
            $one($agg(Sale::where($mine))),
            $one($agg(DB::table('payments')->where(fn ($q) => $q->whereIn('booking_id', $bIds)->orWhereIn('sale_id', $sIds)))),
        ];
        foreach (['booking_extensions', 'booking_changes', 'refunds', 'booking_returns', 'booking_services'] as $t) {
            $parts[] = $one($agg(DB::table($t)->whereIn('booking_id', $bIds)));
        }
        $n = DB::table('user_notifications')->where('user_id', $u->id)
            ->selectRaw('COUNT(*) as c, MAX(id) as m, MAX(updated_at) as u, SUM(CASE WHEN read_at IS NULL THEN 1 ELSE 0 END) as r')->first();
        $parts[] = 'n' . ($n->c ?? 0) . ':' . ($n->m ?? 0) . ':' . ($n->u ?? '') . ':' . ($n->r ?? 0);

        return response()->json(['ok' => true, 'sig' => sha1(implode('|', $parts))]);
    }

    /**
     * GET /api/cek-pesanan?no=…&hp=… — cek status pesanan tanpa login (halaman Kontak).
     * Wajib cocok nomor pesanan DAN nomor WhatsApp. Hanya status yang dikembalikan, tanpa data pribadi
     * (email, alamat, bukti bayar, rekening). Dulu hanya mencari di data browser sendiri.
     */
    public function lookup(Request $request): JsonResponse
    {
        $v = $request->validate(['no' => 'required|string|max:60', 'hp' => 'required|string|max:30']);
        $no = strtoupper(preg_replace('/\s+/', '', $v['no']));
        $hp = fn ($p) => preg_replace('/^62/', '0', preg_replace('/\D/', '', (string) $p));
        $want = $hp($v['hp']);
        $notFound = response()->json(['ok' => false, 'msg' => 'Pesanan tidak ditemukan. Periksa lagi nomor pesanan dan nomor WhatsApp.'], 404);
        if (strlen($want) < 8) {
            return $notFound;
        }

        $b = Booking::with(OrderPresenter::BOOKING_WITH)->where(fn ($q) => $q->whereRaw('UPPER(nota_no) = ?', [$no])->orWhereRaw('UPPER(booking_code) = ?', [$no]))->first();
        $s = $b ? null : Sale::with(OrderPresenter::SALE_WITH)->where(fn ($q) => $q->whereRaw('UPPER(nota_no) = ?', [$no])->orWhereRaw('UPPER(sale_code) = ?', [$no]))->first();
        $x = $b ?: $s;
        if (! $x || $hp($x->customer_phone) !== $want) {
            return $notFound;
        }
        $full = $b ? OrderPresenter::booking($b) : OrderPresenter::sale($s);
        $keep = ['id', 'no', 'status', 'paymentStatus', 'start', 'end', 'days', 'total', 'dp', 'createdAt', 'delivery', 'channel'];
        $out = array_intersect_key($full, array_flip($keep));
        $out['customer'] = ['name' => (string) ($full['customer']['name'] ?? '')];
        $out['items'] = array_map(fn ($i) => ['name' => $i['name'] ?? '', 'qty' => $i['qty'] ?? 1], $full['items'] ?? []);
        if (! empty($full['cancel'])) {
            $out['cancel'] = array_intersect_key($full['cancel'], array_flip(['at', 'auto', 'refundable', 'refundStatus']));
        }
        if (! empty($full['deliv'])) {
            $out['deliv'] = array_intersect_key($full['deliv'], array_flip(['date', 'time', 'backDate', 'backTime']));
        }

        return response()->json(['ok' => true, 'data' => $out]);
    }

    /**
     * POST /api/pesanan/{id}/konfirmasi-layanan — customer menekan tombol WhatsApp untuk mengonfirmasi layanan antar / tenda
     * (sewa) atau menanyakan ongkir (pesanan beli). Admin di perangkat mana pun melihat tandanya di nota.
     */
    public function customerServiceConfirm(string $id): JsonResponse
    {
        $u = Auth::user();
        $owns = fn ($o) => ($o->user_id && $o->user_id === $u->id) || strtolower((string) $o->customer_email) === strtolower($u->email);

        $b = Booking::findByRef($id);
        if ($b) {
            abort_unless($owns($b), 404, 'Pesanan tidak ditemukan.');
            $svc = $b->service;
            abort_unless($svc, 404, 'Pesanan ini tidak memakai layanan antar / tenda.');
            $svc->update(['customer_wa_at' => $svc->customer_wa_at ?? now()]);

            return response()->json(['ok' => true]);
        }
        $s = Sale::where('sale_code', $id)->orWhere('nota_no', $id)->first();
        abort_unless($s && $owns($s), 404, 'Pesanan tidak ditemukan.');
        $d = $s->delivery;
        abort_unless($d, 404, 'Pesanan ini tidak diantar.');
        $d->update(['customer_wa_at' => $d->customer_wa_at ?? now()]);

        return response()->json(['ok' => true]);
    }

    /** Pesanan beli milik customer yang sedang login (404 bila bukan miliknya). */
    private function lockOwnSale(string $id): Sale
    {
        $s = $this->lockSale($id);
        $u = Auth::user();
        $owns = $u && (($s->user_id && $s->user_id === $u->id) || strtolower((string) $s->customer_email) === strtolower($u->email));
        abort_unless($owns, 404, 'Pesanan tidak ditemukan.');

        return $s;
    }

    private function lockSale(string $id): Sale
    {
        $q = Sale::query();
        is_numeric($id) ? $q->whereKey((int) $id) : $q->where('sale_code', $id)->orWhere('nota_no', $id);
        $found = $q->first();
        abort_unless($found, 404, 'Pesanan tidak ditemukan.');

        return Sale::whereKey($found->id)->lockForUpdate()->first();
    }

    /** Jalankan dalam transaksi; DomainException = ditolak (rollback) dengan pesan untuk pengguna. */
    private function tx(\Closure $work): JsonResponse
    {
        try {
            return DB::transaction($work);
        } catch (\DomainException $e) {
            return response()->json(['ok' => false, 'msg' => $e->getMessage()], 422);
        }
    }
}
