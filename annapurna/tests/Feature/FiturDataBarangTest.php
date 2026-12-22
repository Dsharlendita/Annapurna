<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Payment;
use App\Models\ProductUnit;
use App\Models\Refund;
use App\Models\Restock;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Fitur baru Data Barang & Konfigurasi (Des 2026):
 * ubah kode unit (satuan & massal), unggah gambar staff/hero, QRIS toko, dan refund 100% karena kesalahan toko.
 */
class FiturDataBarangTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $owner;
    private User $budi;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(\Illuminate\Foundation\Http\Middleware\ValidateCsrfToken::class);
        Storage::fake('public');

        $mk = fn ($name, $email, $role) => User::create(['name' => $name, 'email' => $email, 'phone' => '0812', 'role' => $role, 'status' => 'aktif', 'must_change_password' => false, 'password' => 'rahasia123']);
        $this->admin = $mk('Dita', 'dita@annapurna.id', 'admin');
        $this->owner = $mk('Pemilik', 'owner@annapurna.id', 'owner');
        $this->budi = $mk('Budi', 'budi@mail.com', 'customer');

        DB::table('categories')->insert(['id' => 'tenda', 'name' => 'Tenda']);
        foreach (['tnd-4' => 'Tenda 4P', 'tnd-2' => 'Tenda 2P'] as $id => $name) {
            DB::table('products')->insert(['id' => $id, 'name' => $name, 'category_id' => 'tenda', 'rent_price' => 40000, 'rent_price_3' => 0, 'rent_price_5' => 0, 'sale_price' => 0, 'stock' => 3, 'is_active' => true]);
        }
    }

    private function unit(string $pid, string $code): ProductUnit
    {
        return ProductUnit::create(['product_id' => $pid, 'unit_code' => $code, 'condition' => 'Baik', 'status' => 'tersedia']);
    }

    // ------------------------------------------------------------------ Ubah kode unit

    public function test_ubah_kode_satu_unit_menjaga_baris_dan_riwayat_restock(): void
    {
        $u = $this->unit('tnd-4', 'TND4-01');
        Restock::create(['product_id' => 'tnd-4', 'kind' => 'rent', 'qty' => 1, 'unit_cost' => 0, 'total_cost' => 0, 'unit_codes' => ['TND4-01'], 'restock_date' => now()->toDateString()]);

        $this->actingAs($this->admin)->postJson('/api/admin/products/tnd-4/units/rename', ['old_code' => 'TND4-01', 'new_code' => 'CONSINA-01'])
            ->assertOk()->assertJson(['ok' => true, 'code' => 'CONSINA-01']);

        $this->assertSame('CONSINA-01', $u->fresh()->unit_code);          // baris yang sama (riwayat ikut)
        $this->assertSame(1, ProductUnit::count());
        $this->assertSame(['CONSINA-01'], Restock::first()->unit_codes);
    }

    public function test_ubah_kode_satu_unit_ditolak_bila_kode_dipakai_unit_lain(): void
    {
        $this->unit('tnd-4', 'TND4-01');
        $this->unit('tnd-2', 'TND2-01');

        $this->actingAs($this->admin)->postJson('/api/admin/products/tnd-4/units/rename', ['old_code' => 'TND4-01', 'new_code' => 'TND2-01'])
            ->assertStatus(422);
        $this->actingAs($this->admin)->postJson('/api/admin/products/tnd-4/units/rename', ['old_code' => 'TIDAK-ADA', 'new_code' => 'X-01'])
            ->assertStatus(404);
    }

    public function test_ganti_semua_kode_unit_berhasil_walau_urutan_kode_tertukar(): void
    {
        // Unit pertama (id kecil) berkode -02 dan sebaliknya: dulu selalu 409 karena kolom unit_code unik
        $a = $this->unit('tnd-4', 'TENDA-02');
        $b = $this->unit('tnd-4', 'TENDA-01');
        Restock::create(['product_id' => 'tnd-4', 'kind' => 'rent', 'qty' => 2, 'unit_cost' => 0, 'total_cost' => 0, 'unit_codes' => ['TENDA-02', 'TENDA-01'], 'restock_date' => now()->toDateString()]);

        $this->actingAs($this->admin)->postJson('/api/admin/products/tnd-4/units/rename-bulk', ['prefix' => 'tenda'])
            ->assertOk()->assertJsonPath('map.TENDA-02', 'TENDA-01')->assertJsonPath('map.TENDA-01', 'TENDA-02');

        $this->assertSame('TENDA-01', $a->fresh()->unit_code);
        $this->assertSame('TENDA-02', $b->fresh()->unit_code);
        $this->assertSame(['TENDA-01', 'TENDA-02'], Restock::first()->unit_codes);
    }

    public function test_ganti_semua_kode_unit_ditolak_bila_bentrok_dengan_barang_lain(): void
    {
        $this->unit('tnd-4', 'TND4-01');
        $this->unit('tnd-2', 'SAMA-01');

        $this->actingAs($this->admin)->postJson('/api/admin/products/tnd-4/units/rename-bulk', ['prefix' => 'sama'])->assertStatus(422);
        $this->assertSame('TND4-01', ProductUnit::where('product_id', 'tnd-4')->value('unit_code'));
    }

    public function test_customer_tidak_boleh_mengubah_kode_unit(): void
    {
        $this->unit('tnd-4', 'TND4-01');
        $this->actingAs($this->budi)->postJson('/api/admin/products/tnd-4/units/rename', ['old_code' => 'TND4-01', 'new_code' => 'X-01'])->assertStatus(403);
        $this->actingAs($this->budi)->postJson('/api/admin/products/tnd-4/units/rename-bulk', ['prefix' => 'X'])->assertStatus(403);
    }

    // ------------------------------------------------------------------ Unggah gambar

    private function png(int $w, int $h): string
    {
        $im = imagecreatetruecolor($w, $h);
        ob_start();
        imagepng($im);

        return 'data:image/png;base64,' . base64_encode(ob_get_clean());
    }

    public function test_unggah_foto_barang_dan_qris_masuk_folder_yang_dikenal(): void
    {
        $r = $this->actingAs($this->admin)->postJson('/api/staff/gambar', ['img' => $this->png(300, 300)])->assertOk();
        $this->assertMatchesRegularExpression('#^storage/products/[A-Za-z0-9]{24}\.png$#', $r->json('path'));

        $q = $this->actingAs($this->admin)->postJson('/api/staff/gambar', ['img' => $this->png(120, 120), 'dir' => 'qris'])->assertOk();
        $this->assertStringStartsWith('storage/qris/', $q->json('path'));

        // Folder tak dikenal → dipaksa ke products (tidak bisa menulis ke folder sembarang)
        $x = $this->actingAs($this->admin)->postJson('/api/staff/gambar', ['img' => $this->png(300, 300), 'dir' => '../../config'])->assertOk();
        $this->assertStringStartsWith('storage/products/', $x->json('path'));
    }

    public function test_unggah_gambar_menolak_format_salah_terlalu_kecil_dan_customer(): void
    {
        $this->actingAs($this->admin)->postJson('/api/staff/gambar', ['img' => 'data:text/html;base64,' . base64_encode('<script>')])->assertStatus(422);
        $this->actingAs($this->admin)->postJson('/api/staff/gambar', ['img' => $this->png(50, 50)])->assertStatus(422);
        $this->actingAs($this->budi)->postJson('/api/staff/gambar', ['img' => $this->png(300, 300)])->assertStatus(403);
    }

    public function test_gambar_hero_hanya_owner(): void
    {
        $this->actingAs($this->admin)->postJson('/api/owner/hero-gambar', ['img' => $this->png(800, 400)])->assertStatus(403);
        $r = $this->actingAs($this->owner)->postJson('/api/owner/hero-gambar', ['img' => $this->png(800, 400)])->assertOk();
        $this->assertStringStartsWith('storage/hero/', $r->json('path'));
    }

    // ------------------------------------------------------------------ QRIS toko

    private function settings(string $qris): array
    {
        return ['storeName' => 'Annapurna', 'whatsapp' => '6281234567890', 'email' => 'toko@mail.com',
            'banks' => [['bank' => 'BCA', 'number' => '123', 'holder' => 'Annapurna']], 'qrisImg' => $qris];
    }

    public function test_qris_hanya_menerima_gambar_hasil_unggah(): void
    {
        foreach (['https://contoh.com/qr-palsu.png', 'data:image/png;base64,AAAA', 'javascript:alert(1)', '../.env'] as $bad) {
            $this->actingAs($this->owner)->postJson('/api/admin/pengaturan', $this->settings($bad))->assertStatus(422)->assertJsonValidationErrors('qrisImg');
        }
        $this->actingAs($this->owner)->postJson('/api/admin/pengaturan', $this->settings('storage/qris/AbC123.png'))->assertOk();
        $this->assertSame('storage/qris/AbC123.png', Setting::get('qris_img'));
        $this->actingAs($this->owner)->postJson('/api/admin/pengaturan', $this->settings(''))->assertOk();
        $this->assertSame('', (string) Setting::get('qris_img'));
    }

    public function test_qris_lewat_sinkron_pengaturan_juga_disaring(): void
    {
        $this->actingAs($this->owner)->postJson('/api/sync/settings', ['items' => ['qrisImg' => 'https://contoh.com/qr.png']])->assertOk();
        $this->assertNull(Setting::get('qrisImg'));
        $this->actingAs($this->owner)->postJson('/api/sync/settings', ['items' => ['qrisImg' => 'storage/qris/AbC123.png']])->assertOk();
        $this->assertSame('storage/qris/AbC123.png', Setting::get('qrisImg'));
    }

    // ------------------------------------------------------------------ Refund 100% (kesalahan toko)

    public function test_batal_karena_kesalahan_toko_dp_kembali_penuh(): void
    {
        Setting::set('refund_percent', 50);
        $b = Booking::create([
            'booking_code' => 'RNT-20261223-0001', 'nota_no' => 'RNTL/001/XII/2026', 'user_id' => $this->budi->id,
            'customer_name' => 'Budi', 'customer_phone' => '0812', 'customer_email' => 'budi@mail.com',
            'start_date' => now()->addDays(10)->toDateString(), 'end_date' => now()->addDays(12)->toDateString(), 'days' => 2,
            'subtotal' => 100000, 'total_amount' => 100000, 'dp_amount' => 50000, 'status' => 'dikonfirmasi', 'payment_status' => 'dp_paid',
        ]);
        Payment::create(['booking_id' => $b->id, 'payment_type' => 'DP', 'amount' => 50000, 'status' => 'verified']);

        $this->actingAs($this->admin)->postJson('/api/admin/booking/RNT-20261223-0001/batal', ['reason' => 'Tenda rusak, kesalahan toko', 'dp_mode' => 'refund', 'full_refund' => true])
            ->assertOk();
        $this->assertSame(50000, Refund::first()->amount);   // bukan 50% dari pengaturan
    }
}
