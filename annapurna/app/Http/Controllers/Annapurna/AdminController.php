<?php

namespace App\Http\Controllers\Annapurna;

use App\Http\Controllers\Controller;
use App\Models\Setting;
use App\Models\User;
use App\Support\Audit;
use App\Support\FeData;
use Illuminate\Contracts\View\View;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class AdminController extends Controller
{
    public function dashboard(): View { return view('annapurna.admin.dashboard'); }
    public function booking(): View { return view('annapurna.admin.booking'); }
    public function pengembalian(): View { return view('annapurna.admin.pengembalian'); }
    public function permintaan(): View { return view('annapurna.admin.permintaan'); }
    public function barang(): View { return view('annapurna.admin.barang'); }
    public function penjualan(): View { return view('annapurna.admin.penjualan'); }
    public function keuangan(): View { return view('annapurna.admin.keuangan'); }
    public function laporan(): View { return view('annapurna.admin.laporan'); }
    public function ulasan(): View { return view('annapurna.admin.ulasan'); }
    public function pengaturan(): View { return view('annapurna.admin.pengaturan'); }
    public function sop(): View { return view('annapurna.admin.sop'); }
    public function perawatan(): View { return view('annapurna.admin.perawatan'); }
    public function kalender(): View { return view('annapurna.admin.kalender'); }
    public function kasir(): View { return view('annapurna.admin.kasir'); }
    public function laundry(): View { return view('annapurna.admin.laundry'); }

    /**
     * GET /api/admin/pengaturan
     * Mengambil konfigurasi profil toko dan daftar rekening bank.
     */
    public function getSettings(): JsonResponse
    {
        $settings = [
            'storeName' => Setting::get('store_name', 'Annapurna Adventure'),
            'hours'     => Setting::get('hours', 'Setiap hari, 09.00 – 22.00 WIB'),
            'phone'     => Setting::get('phone', '+62 896 3469 6969'),
            'whatsapp'  => Setting::get('whatsapp', '6289634696969'),
            'email'     => Setting::get('email', 'annapurnaadv@gmail.com'),
            'instagram' => Setting::get('instagram', '@annapurna.adv'),
            'tiktok'    => Setting::get('tiktok', ''),
            'socials'   => Setting::get('socials'),
            'address'   => Setting::get('address', 'Jl. Kampus No. 8-9 Grendeng, Purwokerto, Jawa Tengah'),
            'banks'     => Setting::get('banks', [
                ['bank' => 'BCA', 'number' => '1234567890', 'holder' => 'Annapurna Adventure']
            ]),
            'qrisImg'   => Setting::get('qris_img', ''),
        ];

        return response()->json([
            'ok' => true,
            'data' => $settings,
        ]);
    }

    /**
     * POST /api/admin/pengaturan
     * Menyimpan perubahan profil toko dan rekening bank (khusus Owner).
     */
    public function updateSettings(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'storeName' => ['required', 'string', 'max:100'],
            'hours'     => ['nullable', 'string', 'max:100'],
            'phone'     => ['nullable', 'string', 'max:30'],
            'whatsapp'  => ['required', 'regex:/^62\d{8,13}$/'],
            'email'     => ['required', 'email', 'max:100'],
            'instagram' => ['nullable', 'string', 'max:100'],
            'tiktok'    => ['nullable', 'string', 'max:100'],
            'socials'   => ['nullable', 'array', 'max:20'],
            'socials.*.type'   => ['required', 'string', 'in:instagram,tiktok,facebook,youtube,x,threads,shopee,tokopedia,link'],
            'socials.*.handle' => ['required', 'string', 'max:200'],
            'address'   => ['nullable', 'string'],
            'banks'     => ['required', 'array', 'min:1'],
            'banks.*.bank'   => ['required', 'string'],
            'banks.*.number' => ['required', 'string'],
            'banks.*.holder' => ['required', 'string'],
            'qrisImg'   => ['nullable', 'string', 'max:255', 'regex:'.FeData::QRIS_IMG_PATTERN],
        ], [
            'qrisImg.regex'      => 'Gambar QRIS belum selesai diunggah atau tidak valid. Unggah ulang gambar QRIS.',
            'storeName.required' => 'Nama toko wajib diisi.',
            'whatsapp.regex'     => 'Format WhatsApp harus diawali 62 (contoh: 6281234567890).',
            'banks.required'     => 'Minimal cantumkan satu rekening pembayaran.',
        ]);

        Setting::set('store_name', $validated['storeName']);
        Setting::set('hours', $validated['hours'] ?? '');
        Setting::set('phone', $validated['phone'] ?? '');
        Setting::set('whatsapp', $validated['whatsapp']);
        Setting::set('email', $validated['email']);
        Setting::set('instagram', $validated['instagram'] ?? '');
        Setting::set('tiktok', $validated['tiktok'] ?? '');
        if (array_key_exists('socials', $validated)) {
            // Medsos toko (footer website, Kontak, struk). instagram & tiktok di atas ikut diisi dari daftar ini oleh tampilan.
            $socials = array_values(array_map(fn ($x) => ['type' => $x['type'], 'handle' => trim($x['handle'])], $validated['socials'] ?? []));
            Setting::set('socials', $socials);
            $first = fn ($t) => collect($socials)->firstWhere('type', $t)['handle'] ?? '';
            Setting::set('instagram', $first('instagram'));
            Setting::set('tiktok', $first('tiktok'));
        }
        Setting::set('address', $validated['address'] ?? '');
        Setting::set('banks', $validated['banks']);

        // QRIS Toko: dicatat terpisah ke Histori Sistem bila memang berubah (ditambah/diganti/dihapus),
        // supaya histori jelas menyebut perubahan QRIS, bukan cuma "memperbarui pengaturan" yang umum.
        $oldQris = Setting::get('qris_img', '');
        $newQris = $validated['qrisImg'] ?? '';
        Setting::set('qris_img', $newQris);

        // Catat ke Audit Trail SHA-256
        Audit::log(
            'pengaturan',
            'Memperbarui profil toko dan rekening pembayaran',
            Auth::user()
        );
        if ($oldQris !== $newQris) {
            Audit::log(
                'pengaturan',
                $newQris ? 'Mengubah QRIS toko' : 'Menghapus QRIS toko',
                Auth::user()
            );
        }

        return response()->json([
            'ok' => true,
            'msg' => 'Pengaturan toko berhasil disimpan.',
            'data' => $validated,
        ]);
    }

    /**
     * POST /api/akun/profil
     * Memperbarui nama dan nomor HP pengguna yang sedang login.
     */
    public function updateProfile(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = Auth::user();
        if (!$user) {
            return response()->json(['ok' => false, 'msg' => 'Tidak terautentikasi.'], 401);
        }

        $validated = $request->validate([
            'name'  => ['required', 'string', 'min:3', 'max:100'],
            'phone' => ['nullable', 'string', 'max:20'],
            'address' => ['nullable', 'string', 'max:255'],
        ]);

        $user->name = trim($validated['name']);
        $user->phone = isset($validated['phone']) ? trim($validated['phone']) : null;
        // Alamat dipakai customer (halaman Profil). Hanya diubah bila dikirim, supaya form staf yang tidak punya kolom alamat aman.
        if ($request->has('address')) {
            $user->address = isset($validated['address']) ? trim($validated['address']) : null;
        }
        $user->save();

        Audit::log('staff', "Memperbarui profil mandiri akun {$user->name}", $user);

        return response()->json([
            'ok' => true,
            'msg' => 'Profil berhasil diperbarui.',
            'user' => [
                'id' => 'u' . $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone ?? '',
            ]
        ]);
    }
}
