<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Menyederhanakan balik: "Awalan kode unit" terpisah dari SKU ternyata cuma bikin 2 kolom isian yang
 * mirip (SKU vs. awalan kode unit) tanpa manfaat nyata untuk toko ini -- Kode barang/SKU sudah cukup
 * dipakai juga sebagai awalan kode unit baru (lihat unitPrefix() di public/assets/js/data.js). Migration
 * ini aman dijalankan baik kolomnya sudah ada (dari migration sebelumnya) maupun belum pernah dibuat sama
 * sekali -- keduanya berakhir di kondisi yang sama (kolom tidak ada).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('products', 'unit_code_prefix')) {
            Schema::table('products', function (Blueprint $table) {
                $table->dropColumn('unit_code_prefix');
            });
        }
    }

    public function down(): void
    {
        if (! Schema::hasColumn('products', 'unit_code_prefix')) {
            Schema::table('products', function (Blueprint $table) {
                $table->string('unit_code_prefix', 30)->nullable()->after('sku');
            });
        }
    }
};
