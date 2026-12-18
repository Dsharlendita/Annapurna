<?php

namespace App\Support;

use App\Models\Setting;

/**
 * Slide hero beranda (gaya banner bergeser seperti toko outdoor besar).
 * Diatur owner di Konfigurasi → Tampilan Beranda → Gambar Hero (kunci pengaturan: heroSlides).
 * Urutan & tujuan tetap: 1 Sewa (katalog), 2 Beli (belanja), 3 Laundry. Owner mengganti gambar, teks, dan bisa menyembunyikan slide.
 * Bawaan yang sama ada di public/assets/js/data.js (HERO_SLIDES) untuk tampilan di browser.
 */
class HeroSlides
{
    /** Tujuan klik → nama route */
    public const TARGETS = ['katalog' => 'katalog', 'belanja' => 'belanja', 'laundry' => 'laundry', 'paket' => 'paket'];

    public const DEFAULTS = [
        ['id' => 'sewa', 'on' => true, 'to' => 'katalog', 'img' => 'assets/img/hero.jpg', 'imgM' => 'assets/img/hero-m.jpg', 'pos' => 'center',
            'eyebrow' => 'Sewa Alat Camping', 'title' => 'Jelajahi Alam, Lengkapi Petualanganmu',
            'text' => 'Tenda, carrier, sleeping bag, dan perlengkapan lain yang bersih & terawat. Sewa per malam dengan harga bersahabat.',
            'cta' => 'Lihat Katalog Sewa'],
        ['id' => 'beli', 'on' => true, 'to' => 'belanja', 'img' => 'assets/img/hero-slide-beli.jpg', 'imgM' => 'assets/img/hero-slide-beli-m.jpg', 'pos' => 'center',
            'eyebrow' => 'Belanja Perlengkapan', 'title' => 'Perlengkapan Baru, Siap Kamu Miliki',
            'text' => 'Produk baru dan original untuk setiap pendakian, dari gas & cooking set sampai matras dan aksesoris.',
            'cta' => 'Belanja Sekarang'],
        ['id' => 'laundry', 'on' => true, 'to' => 'laundry', 'img' => 'assets/img/hero-slide-laundry.jpg', 'imgM' => 'assets/img/hero-slide-laundry-m.jpg', 'pos' => 'center',
            'eyebrow' => 'Laundry Outdoor', 'title' => 'Kotor Habis Mendaki? Biar Kami Cuci',
            'text' => 'Tenda, sleeping bag, carrier, jaket, dan sepatu gunung dicuci bersih, kering, dan wangi.',
            'cta' => 'Lihat Layanan Laundry'],
    ];

    /** Slide lengkap (nilai tersimpan ditimpakan ke bawaan), termasuk yang disembunyikan. */
    public static function all(): array
    {
        $saved = Setting::get('heroSlides');
        $saved = is_array($saved) ? $saved : [];
        $byId = [];
        foreach ($saved as $s) {
            if (is_array($s) && ! empty($s['id'])) {
                $byId[$s['id']] = $s;
            }
        }
        return array_map(function (array $d) use ($byId) {
            $s = array_merge($d, array_intersect_key($byId[$d['id']] ?? [], $d));
            $s['on'] = (bool) $s['on'];
            if (! isset(self::TARGETS[$s['to']])) {
                $s['to'] = $d['to'];
            }
            if (! in_array($s['pos'], ['left', 'center', 'right'], true)) {
                $s['pos'] = 'center';
            }
            foreach (['img', 'imgM'] as $k) {
                // Gambar bawaan lama (resolusi rendah) yang sempat tersimpan → pakai gambar bawaan baru
                if ($s[$k] === 'assets/img/svc-laundry.jpg') {
                    $s[$k] = $d[$k];
                }
                if (! is_string($s[$k]) || $s[$k] === '' || str_starts_with($s[$k], 'data:')) {
                    $s[$k] = $d[$k];
                }
            }
            if (! $s['imgM']) {
                $s['imgM'] = $s['img'];
            }
            return $s;
        }, self::DEFAULTS);
    }

    /** Slide yang tampil di beranda. Bila semua disembunyikan, slide pertama tetap tampil. */
    public static function visible(): array
    {
        $all = self::all();
        $on = array_values(array_filter($all, fn ($s) => $s['on']));
        return $on ?: [$all[0]];
    }
}
