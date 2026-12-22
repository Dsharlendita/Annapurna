<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * "Awalan kode unit" (opsional): dipakai untuk kode unit fisik BARU (mis. hasil restock) pada barang
 * sewa, menggantikan tebakan otomatis dari SKU. Mengubah ini tidak mengubah kode unit yang sudah ada --
 * itu diubah satu per satu lewat FinanceController::renameUnit (tombol "Ubah kode" di Daftar unit).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('products', 'unit_code_prefix')) {
            Schema::table('products', function (Blueprint $table) {
                $table->string('unit_code_prefix', 30)->nullable()->after('sku');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('products', 'unit_code_prefix')) {
            Schema::table('products', function (Blueprint $table) {
                $table->dropColumn('unit_code_prefix');
            });
        }
    }
};
