<?php

namespace App\Console\Commands;

use App\Http\Controllers\Annapurna\BootController;
use App\Models\ReportArchive;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;

/**
 * Kosongkan data masa uji sebelum website dipakai sungguhan (dijalankan sekali di terminal hosting):
 *   php artisan data:reset-uji              → hanya menampilkan jumlah data yang akan dihapus (aman)
 *   php artisan data:reset-uji --jalankan   → benar-benar menghapus (minta konfirmasi ketik HAPUS)
 *
 * DIHAPUS: semua transaksi (sewa, jual, laundry, pembayaran, refund, pemasukan & pengeluaran, ganti barang,
 *   perpanjangan, pengiriman), ulasan, akun customer, notifikasi, log aktivitas, email keluar, kode login,
 *   arsip rekap lama di web, nomor urut nota (mulai lagi dari 001), file bukti bayar & refund.
 * DISIMPAN: barang, unit, kategori, paket, harga laundry, promo, pengaturan, riwayat restock,
 *   akun Owner & staff, sambungan Google Drive, dan arsip rekap BULAN LALU. Arsip bulan lalu sengaja
 *   disimpan: tanpa itu rekap otomatis menganggap bulan lalu belum direkap lalu membuat rekap kosong.
 * Unit yang tercatat disewa/terjual dikembalikan ke "tersedia", hitungan sewa & servis unit jadi 0.
 * Stok barang jual TIDAK dikembalikan otomatis: cocokkan dengan stok fisik setelah reset.
 * Penghapusan tidak bisa dibatalkan: backup database dulu lewat cPanel.
 */
class ResetDataUji extends Command
{
    protected $signature = 'data:reset-uji {--jalankan : Benar-benar menghapus (tanpa ini hanya menampilkan jumlah)} {--paksa : Tetap jalan walau rekap bulan lalu belum ada}';

    protected $description = 'Kosongkan data transaksi & akun customer dari masa uji (barang, staff, pengaturan tetap)';

    /** Tabel transaksi & riwayat yang dikosongkan seluruhnya */
    private const TABLES = [
        'booking_changes', 'booking_extensions', 'booking_items', 'booking_returns', 'booking_services', 'bookings',
        'sale_deliveries', 'sale_items', 'sales',
        'laundry_order_items', 'laundry_status_logs', 'laundry_orders',
        'payments', 'refunds', 'finances', 'nota_links', 'reviews',
        'user_notifications', 'activity_logs', 'email_logs', 'chat_misses', 'customer_flags',
        'login_codes', 'password_reset_tokens', 'document_sequences', 'sessions', 'jobs', 'failed_jobs',
    ];

    public function handle(): int
    {
        $keep = CarbonImmutable::now('Asia/Jakarta')->subMonthNoOverflow()->format('Y-m');
        $hasKeep = ReportArchive::where('period', $keep)->exists();

        $rows = [];
        foreach (self::TABLES as $t) {
            if (Schema::hasTable($t)) {
                $rows[] = [$t, DB::table($t)->count()];
            }
        }
        $rows[] = ['users (customer)', DB::table('users')->where('role', 'customer')->count()];
        $rows[] = ["report_archives (selain {$keep})", DB::table('report_archives')->where('period', '!=', $keep)->count()];
        $rows[] = ['product_units disewa/terjual → tersedia', DB::table('product_units')->whereIn('status', ['disewa', 'terjual'])->count()];
        $files = collect(['payments', 'refunds'])->sum(fn ($d) => count(Storage::disk('public')->allFiles($d)));
        $rows[] = ['file bukti bayar & refund', $files];

        $this->table(['Data', 'Jumlah'], $rows);
        $this->line("Arsip rekap {$keep}: " . ($hasKeep ? 'ada (disimpan)' : 'BELUM ADA'));

        if (! $this->option('jalankan')) {
            $this->info('Mode lihat saja: belum ada yang dihapus. Jalankan lagi dengan --jalankan untuk menghapus.');

            return self::SUCCESS;
        }
        if (! $hasKeep && ! $this->option('paksa')) {
            $this->error("Rekap {$keep} belum tersimpan. Buat rekapnya dulu (buka panel admin), lalu ulangi. Pakai --paksa untuk tetap lanjut.");

            return self::FAILURE;
        }
        $this->warn('Data di atas akan DIHAPUS PERMANEN. Pastikan database sudah di-backup.');
        if ($this->ask('Ketik HAPUS untuk melanjutkan') !== 'HAPUS') {
            $this->info('Dibatalkan. Tidak ada yang dihapus.');

            return self::SUCCESS;
        }

        Schema::disableForeignKeyConstraints();
        try {
            foreach (self::TABLES as $t) {
                if (Schema::hasTable($t)) {
                    DB::table($t)->truncate();
                }
            }
            DB::table('restocks')->update(['finance_id' => null]);   // catatan pengeluaran restock ikut terhapus
            DB::table('report_archives')->where('period', '!=', $keep)->delete();
            DB::table('users')->where('role', 'customer')->delete();
            DB::table('product_units')->whereIn('status', ['disewa', 'terjual'])->update(['status' => 'tersedia']);
            DB::table('product_units')->update(['rents_count' => 0, 'since_service' => 0]);
        } finally {
            Schema::enableForeignKeyConstraints();
        }
        foreach (['payments', 'refunds'] as $d) {
            Storage::disk('public')->deleteDirectory($d);
        }
        BootController::bump();

        $this->info('Selesai. Semua akun keluar otomatis: Owner & staff masuk lagi, lalu tekan Ctrl+F5 di tiap perangkat.');
        $this->line('Jangan lupa cocokkan stok barang jual dengan stok fisik di toko.');

        return self::SUCCESS;
    }
}
