<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Pemasukan penjualan online dulu tercatat berkategori "Penjualan Penjualan" (kata dobel),
 * sementara penjualan kasir "Penjualan". Disamakan supaya laporan tidak terpecah. Nominal tidak diubah.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('finances')->where('category', 'Penjualan Penjualan')->update(['category' => 'Penjualan']);
    }

    public function down(): void
    {
        // Tidak dikembalikan: kategori lama hanya salah tulis.
    }
};
