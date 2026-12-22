<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Opsi pembayaran saat booking website: DP 50% atau Lunas (Full Payment).
 * H-2 atau lebih: boleh pilih DP atau Lunas. H-1 / H (hari ini): wajib Lunas,
 * dan ini divalidasi ulang di server supaya tidak bisa dimanipulasi dari browser.
 */
class PaymentOptionTest extends TestCase
{
    use RefreshDatabase;

    private User $budi;

    protected function setUp(): void
    {
        parent::setUp();
        // Jam dikunci 10.00 WIB: booking "hari ini" ditolak setelah toko tutup (22.00 WIB),
        // jadi tanpa ini uji hari H gagal bila dijalankan malam hari.
        $this->travelTo(\Carbon\Carbon::parse('2026-12-23 10:00:00', 'Asia/Jakarta'));
        $this->withoutMiddleware(\Illuminate\Foundation\Http\Middleware\ValidateCsrfToken::class);
        Storage::fake('public');

        DB::table('categories')->insert(['id' => 'tenda', 'name' => 'Tenda']);
        DB::table('products')->insert(['id' => 'tnd-2', 'name' => 'Tenda 2P', 'category_id' => 'tenda', 'rent_price' => 30000, 'rent_price_3' => 0, 'rent_price_5' => 0, 'sale_price' => 0, 'stock' => 5, 'is_active' => true]);

        $this->budi = User::create(['name' => 'Budi', 'email' => 'budi@mail.com', 'phone' => '0812', 'role' => 'customer', 'status' => 'aktif', 'must_change_password' => false, 'password' => 'rahasia123']);
        Setting::set('dp_percent', 50);
    }

    private function body(string $start, string $end, ?string $paymentOption = null): array
    {
        return array_filter([
            'customer_name' => 'Budi', 'customer_phone' => '0812', 'customer_email' => 'budi@mail.com',
            'start_date' => $start, 'end_date' => $end,
            'items' => [['product_id' => 'tnd-2', 'qty' => 1]],
            'payment_option' => $paymentOption,
        ], fn ($v) => $v !== null);
    }

    public function test_h2_boleh_pilih_dp_atau_lunas(): void
    {
        $start = now()->addDays(2)->toDateString();
        $end = now()->addDays(3)->toDateString();

        $dp = $this->actingAs($this->budi)->postJson('/api/booking', $this->body($start, $end, 'dp'));
        $dp->assertOk();
        $bDp = Booking::where('booking_code', $dp->json('booking.booking_code'))->firstOrFail();
        $this->assertSame('dp', $bDp->payment_option);
        $this->assertSame(15000, $bDp->dp_amount); // 50% dari 30.000

        $full = $this->actingAs($this->budi)->postJson('/api/booking', $this->body($start, $end, 'full'));
        $full->assertOk();
        $bFull = Booking::where('booking_code', $full->json('booking.booking_code'))->firstOrFail();
        $this->assertSame('full', $bFull->payment_option);
        $this->assertSame(30000, $bFull->dp_amount); // lunas = total
    }

    public function test_h1_wajib_lunas_walau_customer_memilih_dp(): void
    {
        $start = now()->addDay()->toDateString();
        $end = now()->addDays(2)->toDateString();

        // Customer tetap mengirim payment_option=dp (manipulasi dari browser) → server tetap memaksa lunas
        $res = $this->actingAs($this->budi)->postJson('/api/booking', $this->body($start, $end, 'dp'));
        $res->assertOk();
        $b = Booking::where('booking_code', $res->json('booking.booking_code'))->firstOrFail();
        $this->assertSame('full', $b->payment_option);
        $this->assertSame(30000, $b->dp_amount);
    }

    public function test_hari_h_wajib_lunas(): void
    {
        $start = now()->toDateString();
        $end = now()->addDay()->toDateString();

        $res = $this->actingAs($this->budi)->postJson('/api/booking', $this->body($start, $end, 'dp'));
        $res->assertOk();
        $b = Booking::where('booking_code', $res->json('booking.booking_code'))->firstOrFail();
        $this->assertSame('full', $b->payment_option);
        $this->assertSame(30000, $b->dp_amount);
    }

    public function test_verifikasi_bukti_pembayaran_lunas_langsung_jadi_status_lunas(): void
    {
        $admin = User::create(['name' => 'Dita', 'email' => 'dita@annapurna.id', 'phone' => '0813', 'role' => 'admin', 'status' => 'aktif', 'must_change_password' => false, 'password' => 'rahasia123']);
        $start = now()->addDays(3)->toDateString();
        $end = now()->addDays(4)->toDateString();

        $res = $this->actingAs($this->budi)->postJson('/api/booking', $this->body($start, $end, 'full'));
        $res->assertOk();
        $b = Booking::where('booking_code', $res->json('booking.booking_code'))->firstOrFail();

        $this->actingAs($this->budi)->post('/api/pembayaran/upload', [
            'booking_id' => $b->booking_code, 'payment_type' => 'DP', 'amount' => $b->dp_amount, 'bank_name' => 'BCA',
            'proof_file' => UploadedFile::fake()->image('bukti.jpg'),
        ], ['Accept' => 'application/json'])->assertOk();

        $this->actingAs($admin)->postJson("/api/admin/booking/{$b->booking_code}/verifikasi", ['action' => 'terima'])
            ->assertOk()->assertJsonPath('data.status', 'dikonfirmasi')->assertJsonPath('data.paymentStatus', 'lunas'); // bukan 'dp_paid' karena booking ini full payment
    }
}
