<?php

namespace App\Http\Controllers\Annapurna;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Category;
use App\Models\CustomerFlag;
use App\Models\Finance;
use App\Models\Package;
use App\Models\PackageItem;
use App\Models\Product;
use App\Models\ProductUnit;
use App\Models\Promo;
use App\Models\Review;
use App\Models\Sale;
use App\Models\Setting;
use App\Models\User;
use App\Models\UserNotification;
use App\Support\Audit;
use App\Support\FeData;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * POST /api/sync/{collection}  { items: [...] | {...}, removed: [id, ...] }
 *
 * Menerima perubahan yang dibuat di tampilan (data.js menulis ke penyimpanan browser,
 * lalu mengirim selisihnya ke sini). Setiap koleksi punya aturan siapa yang boleh mengubah.
 * Jawaban: { ok, map: { idLama: idBaru }, skipped: [...] }. Tampilan mengganti ID lokal
 * dengan ID server dari `map`.
 */
class SyncController extends Controller
{
    private const STAFF = ['admin', 'owner'];

    private array $map = [];
    private array $skipped = [];

    public function sync(Request $request, string $collection): JsonResponse
    {
        $handler = match ($collection) {
            'products' => 'products',
            'packages' => 'packages',
            'categories' => 'categories',
            'promos' => 'promos',
            'reviews' => 'reviews',
            'expenses' => 'expenses',
            'incomes' => 'incomes',
            'customerMeta' => 'customerMeta',
            'settings' => 'settings',
            'notifications' => 'notifications',
            'audit' => 'audit',
            default => null,
        };
        abort_unless($handler !== null, 404, 'Jenis data tidak dikenal.');

        $items = $request->input('items', []);
        $removed = array_values(array_filter((array) $request->input('removed', []), 'is_scalar'));
        abort_unless(is_array($items), 422, 'Format data tidak valid.');

        // 3 percobaan: deadlock MySQL (1213) membatalkan seluruh transaksi, jadi diulang dari awal dengan hasil yang dikosongkan
        DB::transaction(function () use ($handler, $items, $removed) {
            $this->map = [];
            $this->skipped = [];
            $this->{$handler}($items, $removed);
        }, 3);
        BootController::bump();

        return response()->json(['ok' => true, 'map' => (object) $this->map, 'skipped' => $this->skipped]);
    }

    private function user(): User
    {
        return Auth::user();
    }

    private function staffOnly(): void
    {
        abort_unless(in_array($this->user()->role, self::STAFF, true), 403, 'Hanya staff yang boleh mengubah data ini.');
    }

    /** Jalur gambar yang aman untuk disimpan: data URL baru → file; jalur assets/ atau storage/ yang sudah ada → apa adanya; lainnya ditolak. */
    private function imagePath(mixed $g, string $dir): ?string
    {
        if (! is_string($g) || $g === '') {
            return null;
        }
        if (str_starts_with($g, 'data:image/')) {
            return $this->storeImage($g, $dir);
        }
        return preg_match('#^(assets/img|storage)/[A-Za-z0-9._/-]+$#', $g) ? $g : null;
    }

    /** Gambar baru dari tampilan dikirim sebagai data URL; simpan sebagai file di storage/public. */
    private function storeImage(?string $img, string $dir): ?string
    {
        if (! $img || ! str_starts_with($img, 'data:image/')) {
            return $img;
        }
        if (! preg_match('#^data:image/(png|jpe?g|webp|gif);base64,(.+)$#', $img, $m)) {
            return null;
        }
        $bin = base64_decode($m[2], true);
        if ($bin === false || strlen($bin) > 5 * 1024 * 1024) {
            return null;
        }
        $path = $dir . '/' . Str::random(20) . '.' . ($m[1] === 'jpeg' ? 'jpg' : $m[1]);
        Storage::disk('public')->put($path, $bin);

        return 'storage/' . $path;
    }

    // ------------------------------------------------------------------ Katalog

    private function categories(array $items, array $removed): void
    {
        $this->staffOnly();
        foreach ($items as $x) {
            if (empty($x['id'])) {
                continue;
            }
            $attrs = FeData::fromFeCategory($x);
            $attrs['img'] = $this->storeImage($attrs['img'], 'categories');
            if (! Category::whereKey($attrs['id'])->exists()) {
                $attrs['sort_order'] = (int) Category::max('sort_order') + 1;
            }
            Category::updateOrCreate(['id' => $attrs['id']], $attrs);
        }
        foreach ($removed as $id) {
            // Kategori yang masih dipakai produk tidak dihapus, cukup dinonaktifkan
            Product::where('category_id', $id)->exists()
                ? Category::whereKey($id)->update(['is_active' => false])
                : Category::whereKey($id)->delete();
        }
        if ($items || $removed) {
            Audit::log('katalog', 'Memperbarui kategori: ' . implode(', ', array_column($items, 'name') ?: $removed));
        }
    }

    private function products(array $items, array $removed): void
    {
        $this->staffOnly();
        foreach ($items as $x) {
            if (empty($x['id']) || empty($x['cat'])) {
                $this->skipped[] = $x['id'] ?? '?';
                continue;
            }
            if (! Category::whereKey($x['cat'])->exists()) {
                Category::create(['id' => $x['cat'], 'name' => Str::headline($x['cat']), 'sort_order' => (int) Category::max('sort_order') + 1]);
            }
            $attrs = FeData::fromFeProduct($x);
            $attrs['img'] = $this->storeImage($attrs['img'], 'products');
            // Foto tambahan (maks. 8) & foto per varian: data URL disimpan jadi file, selain itu hanya jalur gambar yang dikenal
            $attrs['images'] = $attrs['images'] ? array_values(array_filter(array_map(fn ($g) => $this->imagePath($g, 'products'), $attrs['images']))) ?: null : null;
            if (is_array($attrs['variant_data']) && isset($attrs['variant_data']['imgs'])) {
                $vi = [];
                foreach (array_slice((array) $attrs['variant_data']['imgs'], 0, 60, true) as $k => $g) {
                    if (($g = $this->imagePath($g, 'products')) !== null) {
                        $vi[(string) $k] = $g;
                    }
                }
                if ($vi) {
                    $attrs['variant_data']['imgs'] = $vi;
                } else {
                    unset($attrs['variant_data']['imgs']);
                }
            }
            $p = Product::whereKey($attrs['id'])->lockForUpdate()->first();
            // Stok dikirim sebagai selisih dari angka server terakhir yang dilihat tampilan,
            // jadi penjualan online yang sudah mengurangi stok di server tidak tertimpa.
            if ($p && isset($x['_stockFrom']) && is_numeric($x['_stockFrom'])) {
                $attrs['stock'] = max(0, (int) $p->stock + ($attrs['stock'] - (int) $x['_stockFrom']));
            }
            // Stok per ukuran / varian juga sebagai selisih (pesanan online mengurangi stok ukuran di server)
            $vFrom = $x['_variantFrom'] ?? null;
            $srvOpts = $p && is_array($p->variant_data) ? collect($p->variant_data['options'] ?? [])->keyBy('name') : collect();
            if ($p && is_array($vFrom) && ! empty($attrs['variant_data']['options']) && $srvOpts->isNotEmpty()) {
                foreach ($attrs['variant_data']['options'] as $i => $o) {
                    $name = $o['name'] ?? null;
                    if ($name !== null && array_key_exists($name, $vFrom) && $srvOpts->has($name)) {
                        $attrs['variant_data']['options'][$i]['stock'] = max(0, (int) ($srvOpts[$name]['stock'] ?? 0) + ((int) ($o['stock'] ?? 0) - (int) $vFrom[$name]));
                    }
                }
                $attrs['stock'] = array_sum(array_map(fn ($o) => (int) ($o['stock'] ?? 0), $attrs['variant_data']['options']));
            }
            $p ? $p->update($attrs) : Product::create($attrs + ['sort_order' => (int) Product::max('sort_order') + 1]);
            $this->saveUnits($attrs['id'], $x['units'] ?? null);
        }
        foreach ($removed as $id) {
            // Produk yang pernah dipakai transaksi hanya dinonaktifkan agar nota lama tetap utuh
            $p = Product::find($id);
            if (! $p) {
                continue;
            }
            $used = DB::table('booking_items')->where('product_id', $id)->exists() || DB::table('sale_items')->where('product_id', $id)->exists();
            $used ? $p->update(['is_active' => false]) : $p->delete();
        }
        if ($items || $removed) {
            Audit::log('katalog', 'Memperbarui barang: ' . implode(', ', array_slice(array_column($items, 'name'), 0, 5) ?: $removed));
        }
    }

    /** Unit fisik dari tampilan: disimpan per kode unit. Unit tidak pernah dihapus (cukup dinonaktifkan). */
    private function saveUnits(string $productId, $units): void
    {
        if (! is_array($units)) {
            return;
        }
        foreach ($units as $u) {
            $code = is_array($u) ? trim((string) ($u['code'] ?? '')) : '';
            if ($code === '' || strlen($code) > 50) {
                continue;
            }
            $row = ProductUnit::where('unit_code', $code)->lockForUpdate()->first();
            if ($row && $row->product_id !== $productId) {
                $this->skipped[] = $code;              // kode unit sudah dipakai barang lain
                continue;
            }
            $attrs = FeData::fromFeUnit($u);
            $row ? $row->update($attrs) : ProductUnit::create($attrs + ['product_id' => $productId, 'unit_code' => $code, 'purchase_cost' => isset($u['cost']) ? max(0, (int) $u['cost']) : null]);
        }
    }

    // ------------------------------------------------------------------ Paket

    /** Paket sewa: data dari tampilan (id, name, price, price3, price5, items[{productId, qty}], ...) */
    private function packages(array $items, array $removed): void
    {
        $this->staffOnly();
        $types = ['tenda', 'bbq', 'tektok'];
        $num = fn ($v) => ($v === null || $v === '' || (int) $v <= 0) ? null : (int) $v;
        foreach ($items as $x) {
            if (empty($x['id']) || trim((string) ($x['name'] ?? '')) === '') {
                $this->skipped[] = $x['id'] ?? '?';
                continue;
            }
            $attrs = [
                'id' => (string) $x['id'],
                'name' => trim((string) $x['name']),
                'tagline' => $x['tagline'] ?? null,
                'img' => $this->storeImage($x['img'] ?? null, 'packages'),
                'price_per_day' => max(0, (int) ($x['price'] ?? 0)),
                'price_3' => $num($x['price3'] ?? null),
                'price_5' => $num($x['price5'] ?? null),
                'people' => $x['people'] ?? null,
                'people_min' => $num($x['pMin'] ?? null),
                'people_max' => $num($x['pMax'] ?? null),
                'type' => in_array($x['type'] ?? '', $types, true) ? $x['type'] : 'tenda',
                'is_popular' => (bool) ($x['popular'] ?? false),
                'is_active' => array_key_exists('active', $x) ? (bool) $x['active'] : true,
            ];
            if ($attrs['type'] === 'tektok') {
                // Paket tektok hanya per malam
                $attrs['price_3'] = null;
                $attrs['price_5'] = null;
            }
            $pk = Package::whereKey($attrs['id'])->lockForUpdate()->first();
            if ($pk) {
                $pk->update($attrs);
            } else {
                $pk = Package::create($attrs + ['sort_order' => (int) Package::max('sort_order') + 1]);
            }
            $pk->items()->delete();
            foreach ((array) ($x['items'] ?? []) as $it) {
                $pid = $it['productId'] ?? null;
                if (! $pid || ! Product::whereKey($pid)->exists()) {
                    continue;
                }
                PackageItem::create(['package_id' => $pk->id, 'product_id' => $pid, 'qty' => max(1, (int) ($it['qty'] ?? 1))]);
            }
        }
        foreach ($removed as $id) {
            // Paket tidak dipakai di tabel pesanan, jadi aman dihapus; isinya ikut terhapus (cascade)
            Package::whereKey($id)->delete();
        }
        if ($items || $removed) {
            Audit::log('katalog', 'Memperbarui paket: ' . implode(', ', array_slice(array_column($items, 'name'), 0, 5) ?: $removed));
        }
    }

    // ------------------------------------------------------------------ Promo

    private function promos(array $items, array $removed): void
    {
        $this->staffOnly();
        foreach ($items as $x) {
            if (empty($x['code'])) {
                continue;
            }
            $attrs = FeData::fromFePromo($x);
            $srvId = preg_match('/^PR-(\d+)$/', (string) ($x['id'] ?? ''), $m) ? (int) $m[1] : null;
            $promo = ($srvId ? Promo::find($srvId) : null) ?? Promo::where('code', $attrs['code'])->first();
            if ($promo && $promo->code !== $attrs['code'] && Promo::where('code', $attrs['code'])->exists()) {
                $this->skipped[] = $x['id'];   // kode baru bentrok dengan promo lain
                continue;
            }
            $promo ? $promo->update($attrs) : $promo = Promo::create($attrs);
            if (($x['id'] ?? null) !== 'PR-' . $promo->id) {
                $this->map[$x['id'] ?? $attrs['code']] = 'PR-' . $promo->id;
            }
        }
        foreach ($removed as $id) {
            if (preg_match('/^PR-(\d+)$/', (string) $id, $m)) {
                Promo::whereKey((int) $m[1])->delete();
            }
        }
        if ($items) {
            Audit::log('promo', 'Memperbarui promo: ' . implode(', ', array_column($items, 'code')));
        }
    }

    // ------------------------------------------------------------------ Ulasan

    private function reviews(array $items, array $removed): void
    {
        $u = $this->user();
        $isStaff = in_array($u->role, self::STAFF, true);

        foreach ($items as $x) {
            $srvId = preg_match('/^REV-(\d+)$/', (string) ($x['id'] ?? ''), $m) ? (int) $m[1] : null;
            $review = $srvId ? Review::find($srvId) : null;
            $ref = (string) ($x['refId'] ?? '');
            $booking = $ref !== '' ? Booking::findByRef($ref) : null;
            $sale = $ref !== '' && ! $booking ? Sale::where('sale_code', $ref)->orWhere('nota_no', $ref)->first() : null;

            if (! $isStaff) {
                // Customer hanya boleh menulis / mengubah ulasannya sendiri untuk transaksinya sendiri
                $own = ($booking && $booking->user_id === $u->id) || ($sale && $sale->user_id === $u->id)
                    || ($booking && strcasecmp($booking->customer_email, $u->email) === 0) || ($sale && strcasecmp((string) $sale->customer_email, $u->email) === 0);
                if (! $own || ($review && $review->user_id !== $u->id)) {
                    $this->skipped[] = $x['id'] ?? '?';
                    continue;
                }
                // Ulasan untuk transaksi yang sama: perbarui, jangan dobel
                $review ??= Review::where('user_id', $u->id)->where($booking ? 'booking_id' : 'sale_id', $booking?->id ?? $sale?->id)->first();
            }

            $attrs = [
                'customer_name' => mb_substr((string) ($x['name'] ?? $u->name), 0, 255),
                'rating' => max(1, min(5, (int) ($x['rating'] ?? 5))),
                'comment' => mb_substr((string) ($x['text'] ?? ''), 0, 2000),
                'product_ids' => array_values(array_filter((array) ($x['productIds'] ?? []), 'is_string')),
            ];
            if (! $review) {
                $attrs += [
                    'booking_id' => $booking?->id,
                    'sale_id' => $sale?->id,
                    'user_id' => $isStaff ? null : $u->id,
                    'customer_email' => $isStaff ? ($x['email'] ?? null) : $u->email,
                ];
            }
            if ($isStaff) {
                $replyChanged = $review && (string) $review->reply !== (string) ($x['reply'] ?? '');
                $attrs += [
                    'customer_label' => $x['role'] ?? null,
                    'avatar' => $this->storeImage($x['img'] ?? null, 'reviews'),
                    'is_visible' => ($x['visible'] ?? true) !== false,
                    'is_featured' => ! empty($x['featured']) && ($x['visible'] ?? true) !== false,
                    'featured_order' => (int) ($x['order'] ?? 0),
                    'reply' => ($x['reply'] ?? '') !== '' ? $x['reply'] : null,
                    'seen_at' => ! empty($x['seen']) ? ($review?->seen_at ?? now()) : null,
                ];
                if ($replyChanged || (! $review && ! empty($x['reply']))) {
                    // Balasan baru / diubah: customer perlu membacanya lagi
                    $attrs += ['reply_at' => now(), 'replied_by' => $u->id, 'reply_seen_at' => null];
                }
                if (! $review) {
                    $attrs['customer_email'] = $x['email'] ?? null;
                }
            } elseif (! $review) {
                $attrs += ['customer_label' => $sale ? 'Pembeli' : 'Penyewa', 'is_visible' => true];
            } else {
                $changed = (int) $review->rating !== $attrs['rating'] || (string) $review->comment !== $attrs['comment'];
                if (! $changed && ! empty($x['replySeen']) && $review->reply) {
                    // Customer hanya membuka balasan toko: catat "sudah dibaca", ulasan TIDAK ditandai baru bagi staf
                    $attrs = ['reply_seen_at' => now()];
                } else {
                    $attrs['seen_at'] = null;   // ulasan diubah customer: tandai belum dibaca staf
                }
            }

            $review ? $review->update($attrs) : $review = Review::create($attrs);
            if (($x['id'] ?? null) !== 'REV-' . $review->id) {
                $this->map[$x['id'] ?? ('new' . $review->id)] = 'REV-' . $review->id;
            }
        }

        if ($isStaff) {
            foreach ($removed as $id) {
                if (preg_match('/^REV-(\d+)$/', (string) $id, $m)) {
                    Review::whereKey((int) $m[1])->delete();
                }
            }
        }
    }

    // ------------------------------------------------------------------ Keuangan manual

    private function expenses(array $items, array $removed): void
    {
        $this->finance('expense', $items);
    }

    private function incomes(array $items, array $removed): void
    {
        $this->finance('income', $items);
    }

    /** Pemasukan lain / pengeluaran yang dicatat staff. Tidak bisa dihapus, hanya dibatalkan. */
    private function finance(string $type, array $items): void
    {
        $this->staffOnly();
        $u = $this->user();
        foreach ($items as $x) {
            $newCode = null;
            $amount = (int) ($x['amount'] ?? 0);
            if (empty($x['id']) || $amount <= 0) {
                $this->skipped[] = $x['id'] ?? '?';
                continue;
            }
            $f = Finance::where('finance_code', $x['id'])->lockForUpdate()->first();
            if ($f && ($f->source !== 'manual' || $f->type !== $type)) {
                $f = null;   // kode sama milik baris lain: buat kode baru
                $newCode = Finance::generateCode($type);
            } elseif ($f && ! empty($x['_new'])) {
                // Catatan BARU dari tampilan, tapi kodenya sudah dipakai catatan lain (dibuat perangkat staf lain dengan
                // nomor urut yang sama). Catatan lama tidak boleh ditimpa: beri kode baru. Pengecualian: kiriman ulang
                // catatan yang sama dari staf yang sama (respons sebelumnya hilang) dianggap catatan yang sama.
                $same = (int) $f->created_by === (int) $u->id && (int) $f->amount === $amount
                    && (string) $f->description === (string) ($x['desc'] ?? '-');
                if (! $same) {
                    $f = null;
                    $newCode = Finance::generateCode($type);
                }
            }
            $line = in_array($x['line'] ?? null, ['rent', 'sale', 'umum'], true) ? $x['line'] : null;
            $attrs = [
                'type' => $type,
                'category' => mb_substr((string) ($x['category'] ?? 'Lainnya'), 0, 255),
                'line' => $line,
                'amount' => $amount,
                'transaction_date' => preg_match('/^\d{4}-\d{2}-\d{2}/', (string) ($x['date'] ?? ''), $m) ? $m[0] : now()->toDateString(),
                'description' => (string) ($x['desc'] ?? '-'),
                'ref' => $x['ref'] ?? null,
                'source' => 'manual',
            ];
            $voided = ($x['status'] ?? 'aktif') === 'dibatalkan';
            if ($voided && (! $f || $f->status !== 'dibatalkan')) {
                $attrs += ['status' => 'dibatalkan', 'void_reason' => $x['voidReason'] ?? null, 'voided_by' => $u->id, 'voided_at' => now()];
            }
            if ($f) {
                // Entri yang sudah dibatalkan tidak bisa diaktifkan atau diubah lagi
                if ($f->status !== 'dibatalkan') {
                    $f->update($attrs);
                }
                continue;
            }
            $code = $newCode ?? (preg_match('/^(INC|EXP)-[\w-]{1,40}$/', $x['id']) ? $x['id'] : Finance::generateCode($type));
            $f = Finance::create($attrs + ['finance_code' => $code, 'status' => $voided ? 'dibatalkan' : 'aktif', 'created_by' => $u->id]);
            if ($code !== $x['id']) {
                $this->map[$x['id']] = $code;
            }
        }
    }

    // ------------------------------------------------------------------ Pelanggan

    private function customerMeta(array $items, array $removed): void
    {
        $this->staffOnly();
        foreach ($items as $email => $meta) {
            $email = strtolower(trim((string) $email));
            if (! filter_var($email, FILTER_VALIDATE_EMAIL) || ! is_array($meta)) {
                continue;
            }
            $flag = in_array($meta['flag'] ?? 'normal', ['normal', 'jaminan', 'blacklist'], true) ? $meta['flag'] : 'normal';
            $phone = User::where('email', $email)->value('phone') ?? Booking::where('customer_email', $email)->latest('id')->value('customer_phone');
            CustomerFlag::updateOrCreate(['email' => $email], ['flag' => $flag, 'note' => $meta['note'] ?? null, 'phone' => $phone, 'updated_by' => $this->user()->id]);
            Audit::log('pelanggan', "Mengubah status pelanggan {$email} menjadi {$flag}");
        }
    }

    // ------------------------------------------------------------------ Pengaturan

    private function settings(array $items, array $removed): void
    {
        $this->staffOnly();
        $isOwner = $this->user()->role === 'owner';
        $changed = [];
        foreach ($items as $key => $value) {
            if (! is_string($key) || ! preg_match('/^[a-zA-Z][a-zA-Z0-9_]{0,60}$/', $key)) {
                continue;
            }
            if (! $isOwner && ! in_array($key, FeData::ADMIN_SETTINGS, true)) {
                $this->skipped[] = $key;
                continue;
            }
            if ($key === 'integration' && is_array($value)) {
                unset($value['driveConnected'], $value['driveAccount']);   // diatur lewat tombol Hubungkan (server)
            }
            if ($key === 'qrisImg' && ! ($value === '' || $value === null || (is_string($value) && preg_match(FeData::QRIS_IMG_PATTERN, $value)))) {
                $this->skipped[] = $key;   // QRIS tampil di halaman bayar customer: hanya gambar yang diunggah lewat server
                continue;
            }
            if ($key === 'heroSlides') {
                $value = $this->heroSlides($value);
                if ($value === null) {
                    $this->skipped[] = $key;
                    continue;
                }
            }
            Setting::set($key, $value);
            $changed[] = $key;
        }
        if ($changed) {
            Audit::log('konfigurasi', 'Mengubah pengaturan: ' . implode(', ', $changed));
        }
    }

    /**
     * Slide hero beranda: hanya kolom yang dikenal, teks dibatasi, gambar baru (data URL) disimpan sebagai file di storage/public/hero.
     * Gambar yang gagal disimpan kembali ke gambar sebelumnya (tidak pernah menyimpan data URL mentah ke pengaturan).
     */
    private function heroSlides(mixed $value): ?array
    {
        if (! is_array($value)) {
            return null;
        }
        $prev = [];
        foreach (\App\Support\HeroSlides::all() as $p) {
            $prev[$p['id']] = $p;
        }
        $limits = ['eyebrow' => 40, 'title' => 70, 'text' => 200, 'cta' => 30];
        $out = [];
        foreach (array_slice($value, 0, 6) as $s) {
            if (! is_array($s) || empty($s['id']) || ! isset($prev[$s['id']])) {
                continue;
            }
            $id = $s['id']; $row = ['id' => $id, 'on' => ! empty($s['on'])];
            $row['to'] = isset(\App\Support\HeroSlides::TARGETS[$s['to'] ?? '']) ? $s['to'] : $prev[$id]['to'];
            $row['pos'] = in_array($s['pos'] ?? '', ['left', 'center', 'right'], true) ? $s['pos'] : 'center';
            foreach ($limits as $k => $max) {
                $row[$k] = mb_substr(trim(strip_tags((string) ($s[$k] ?? ''))), 0, $max);
            }
            foreach (['img', 'imgM'] as $k) {
                $img = $s[$k] ?? null;
                if (is_string($img) && str_starts_with($img, 'data:image/')) {
                    $img = $this->storeImage($img, 'hero');
                } elseif (! is_string($img) || ! preg_match('#^(assets/img|storage/hero)/[A-Za-z0-9._/-]+$#', $img)) {
                    $img = null;
                }
                $row[$k] = $img ?: $prev[$id][$k];
            }
            $out[] = $row;
        }
        return $out ?: null;
    }

    // ------------------------------------------------------------------ Histori aktivitas

    /** Catatan histori dari tampilan. Hanya bertambah: tidak bisa diubah atau dihapus. */
    private function audit(array $items, array $removed): void
    {
        $this->staffOnly();
        foreach ($items as $e) {
            if (! is_array($e) || empty($e['id'])) {
                continue;
            }
            if (str_starts_with((string) $e['id'], 'L')) {
                continue;                                // sudah dari server
            }
            $log = Audit::fromClient($e, $this->user());
            if ($log) {
                $this->map[$e['id']] = 'L' . $log->id;
            }
        }
    }

    // ------------------------------------------------------------------ Notifikasi

    private function notifications(array $items, array $removed): void
    {
        $u = $this->user();
        $isStaff = in_array($u->role, self::STAFF, true);
        $staffEmails = User::whereIn('role', self::STAFF)->pluck('email')->map(fn ($e) => strtolower($e))->all();

        foreach ($items as $x) {
            $email = strtolower((string) ($x['email'] ?? ''));
            $srvId = preg_match('/^N(\d+)$/', (string) ($x['id'] ?? ''), $m) ? (int) $m[1] : null;

            if ($srvId) {
                // Notifikasi yang sudah ada: hanya pemiliknya yang boleh menandai dibaca
                $n = UserNotification::where('id', $srvId)->where('user_id', $u->id)->first();
                if ($n) {
                    $n->update(['read_at' => ! empty($x['read']) ? ($n->read_at ?? now()) : null]);
                }
                continue;
            }
            // "@staff" = semua staf aktif (diteruskan server; tampilan tidak tahu daftar staf yang sebenarnya)
            if ($email === '@staff') {
                UserNotification::sendToStaff(mb_substr((string) ($x['title'] ?? ''), 0, 150), (string) ($x['text'] ?? ''), $x['link'] ?? null, $u->id);
                continue;
            }
            // Notifikasi baru: customer hanya boleh mengirim ke staff atau ke dirinya sendiri
            if (! $isStaff && ! in_array($email, $staffEmails, true) && $email !== strtolower($u->email)) {
                $this->skipped[] = $x['id'] ?? '?';
                continue;
            }
            $n = UserNotification::send($email, mb_substr((string) ($x['title'] ?? ''), 0, 150), (string) ($x['text'] ?? ''), $x['link'] ?? null);
            if ($n && $email === strtolower($u->email) && isset($x['id'])) {
                $this->map[$x['id']] = 'N' . $n->id;
            }
        }

        foreach ($removed as $id) {
            if (preg_match('/^N(\d+)$/', (string) $id, $m)) {
                UserNotification::where('id', (int) $m[1])->where('user_id', $u->id)->delete();
            }
        }
    }
}
