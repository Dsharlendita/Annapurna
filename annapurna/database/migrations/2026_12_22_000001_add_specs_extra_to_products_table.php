<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * "Spesifikasi lain": daftar {label, value} bebas per barang (opsional, beda dari atribut
 * terstruktur di kolom attrs), diisi lewat tombol "+ Tambah spesifikasi lain" di form barang.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('products', 'specs_extra')) {
            Schema::table('products', function (Blueprint $table) {
                $table->json('specs_extra')->nullable()->after('attrs');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('products', 'specs_extra')) {
            Schema::table('products', function (Blueprint $table) {
                $table->dropColumn('specs_extra');
            });
        }
    }
};
