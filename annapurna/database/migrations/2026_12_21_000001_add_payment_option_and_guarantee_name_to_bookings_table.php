<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Revisi mitra (21 Des 2026):
 * 1) Opsi pembayaran saat booking website: DP 50% atau Lunas (Full Payment). H-1 / H wajib Lunas (dihitung & divalidasi di server).
 * 2) Nama identitas (sesuai kartu jaminan) dicatat terpisah dari jenis identitas, supaya mudah dicari saat barang dikembalikan.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->enum('payment_option', ['dp', 'full'])->default('dp')->after('dp_amount');
            $table->string('guarantee_name', 150)->nullable()->after('guarantee_type');
        });
    }

    public function down(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->dropColumn(['payment_option', 'guarantee_name']);
        });
    }
};
