<?php

use App\Http\Controllers\Annapurna\ActivityController;
use App\Http\Controllers\Annapurna\AsistenController;
use App\Http\Controllers\Annapurna\AdminController;
use App\Http\Controllers\Annapurna\ApiController;
use App\Http\Controllers\Annapurna\AuthController;
use App\Http\Controllers\Annapurna\BookingRequestController;
use App\Http\Controllers\Annapurna\BootController;
use App\Http\Controllers\Annapurna\BookingServiceController;
use App\Http\Controllers\Annapurna\ChatMissController;
use App\Http\Controllers\Annapurna\ConfigController;
use App\Http\Controllers\Annapurna\GoogleAuthController;
use App\Http\Controllers\Annapurna\FinanceController;
use App\Http\Controllers\Annapurna\LaundryController;
use App\Http\Controllers\Annapurna\NotaLinkController;
use App\Http\Controllers\Annapurna\OrderController;
use App\Http\Controllers\Annapurna\OwnerController;
use App\Http\Controllers\Annapurna\RekapController;
use App\Http\Controllers\Annapurna\PageController;
use App\Http\Controllers\Annapurna\PermintaanController;
use App\Http\Controllers\Annapurna\PromoController;
use App\Http\Controllers\Annapurna\ReturnController;
use App\Http\Controllers\Annapurna\ReviewController;
use App\Http\Controllers\Annapurna\StaffController;
use App\Http\Controllers\Annapurna\SyncController;
use App\Http\Controllers\Annapurna\VerificationController;
use App\Models\EmailLog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Masuk / daftar dengan Google (kunci di .env: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET)
Route::get('/auth/google', [GoogleAuthController::class, 'redirect'])->middleware('throttle:20,1')->name('auth.google');
Route::get('/auth/google/callback', [GoogleAuthController::class, 'callback'])->middleware('throttle:20,1')->name('auth.google.callback');

// Kode verifikasi lewat email: masuk dengan kode & lupa kata sandi (tanpa login, dibatasi 10x/menit per IP)
// Cek status pesanan tanpa login (nomor pesanan + nomor WhatsApp), dibatasi 10x/menit per IP
Route::get('/api/cek-pesanan', [OrderController::class, 'lookup'])->middleware('throttle:10,1')->name('api.cek-pesanan');

// Lupa kata sandi langkah pertama: staff → notifikasi + WhatsApp Owner; customer → Google / kode email (5x/menit per IP)
Route::post('/api/lupa-sandi', [VerificationController::class, 'forgot'])->middleware('throttle:5,1')->name('api.lupa-sandi');

Route::middleware('throttle:10,1')->controller(VerificationController::class)->group(function () {
    Route::post('/api/kode/kirim', 'send')->name('api.kode.kirim');
    Route::post('/api/kode/cek', 'verify')->name('api.kode.cek');
    Route::post('/api/kode/sandi-baru', 'newPassword')->name('api.kode.sandi-baru');
});

// Data server untuk tampilan (dimuat di layout sebelum skrip halaman)
Route::get('/boot.js', [BootController::class, 'public'])->name('boot');
Route::get('/boot-staff.js', [BootController::class, 'staff'])->middleware(['auth', 'role:admin,owner'])->name('boot.staff');

// Halaman Publik
Route::controller(PageController::class)->group(function () {
    Route::get('/', 'home')->name('home');
    Route::get('/katalog', 'katalog')->name('katalog');
    Route::get('/belanja', 'belanja')->name('belanja');
    Route::get('/produk', 'produk')->name('produk');
    Route::get('/paket', 'paket')->name('paket');
    Route::get('/laundry', 'laundry')->name('laundry');
    Route::get('/tentang', 'tentang')->name('tentang');
    Route::get('/ketentuan', 'ketentuan')->name('ketentuan');
    Route::get('/privasi', 'privasi')->name('privasi');
    Route::get('/kontak', 'kontak')->name('kontak');

    Route::get('/masuk', 'masuk')->name('masuk');
    Route::get('/daftar', 'daftar')->name('daftar');

    Route::get('/keranjang', 'keranjang')->name('keranjang');
    Route::get('/checkout', 'checkout')->name('checkout');
    Route::get('/pembayaran', 'pembayaran')->name('pembayaran');
    Route::get('/pesanan', 'pesanan')->name('pesanan');
    Route::get('/invoice', 'invoice')->name('invoice');
    Route::get('/n/{token}', [NotaLinkController::class, 'show'])->name('nota.short');
    Route::get('/profil', 'profil')->name('profil');
});

// Autentikasi Pengguna
Route::controller(AuthController::class)->group(function () {
    Route::post('/masuk', 'login')->name('masuk.submit');
    Route::post('/daftar', 'register')->name('daftar.submit');
    Route::match(['get', 'post'], '/keluar', 'logout')->name('logout');
    Route::get('/api/me', 'me')->name('api.me');
});

// REST API Endpoints untuk Interaksi Frontend
Route::prefix('api')->name('api.')->group(function () {
    Route::post('/login', [AuthController::class, 'login'])->name('login');
    Route::post('/register', [AuthController::class, 'register'])->name('register');
    Route::post('/logout', [AuthController::class, 'logout'])->name('logout');

    Route::controller(ApiController::class)->group(function () {
        Route::get('/katalog', 'products')->name('katalog');
        Route::get('/kategori', 'categories')->name('categories');
        Route::get('/produk/{id}', 'productDetail')->name('product.detail');
        Route::get('/paket', 'packages')->name('packages');
        Route::post('/cek-stok', 'checkAvailability')->name('check.availability');
        Route::post('/booking', 'storeBooking')->name('booking.store');
        Route::post('/sale', 'storeSale')->name('sale.store');
        Route::post('/pembayaran/upload', 'uploadPayment')->name('payment.upload');
        Route::post('/promo/check', [PromoController::class, 'check'])->name('promo.check');
        Route::post('/ulasan', [ReviewController::class, 'store'])->name('ulasan.store');
    });

    Route::post('/nota-link', [NotaLinkController::class, 'store'])->name('nota.store');
    Route::post('/chat/miss', [ChatMissController::class, 'store'])->middleware('throttle:30,1')->name('chat.miss');
    // Asisten Trip (Gemini lewat server; kunci GEMINI_API_KEY di .env). Lewat batas → tampilan memakai jawaban cadangan.
    Route::post('/chat', [AsistenController::class, 'chat'])->middleware('throttle:15,1')->name('chat');
    Route::post('/ai/rencana', [AsistenController::class, 'rencana'])->middleware('throttle:15,1')->name('ai.rencana');
});

// Panel Admin (Role: Admin & Owner)
Route::prefix('admin')->name('admin.')->middleware(['auth', 'role:admin,owner', 'password.changed'])->controller(AdminController::class)->group(function () {
    Route::redirect('/', '/admin/dashboard');
    Route::get('/dashboard', 'dashboard')->name('dashboard');
    Route::get('/booking', 'booking')->name('booking');
    Route::get('/pengembalian', 'pengembalian')->name('pengembalian');
    Route::get('/permintaan', 'permintaan')->name('permintaan');
    Route::get('/barang', 'barang')->name('barang');
    Route::get('/penjualan', 'penjualan')->name('penjualan');
    Route::get('/keuangan', 'keuangan')->name('keuangan');
    Route::get('/laporan', 'laporan')->name('laporan');
    Route::get('/ulasan', 'ulasan')->name('ulasan');
    Route::get('/pengaturan', 'pengaturan')->name('pengaturan');
    Route::get('/sop', 'sop')->name('sop');
    Route::get('/perawatan', 'perawatan')->name('perawatan');
    Route::get('/kalender', 'kalender')->name('kalender');
    Route::get('/kasir', 'kasir')->name('kasir');
    Route::get('/laundry', 'laundry')->name('laundry');
});

// Panel Owner / Super Admin (Khusus Role: Owner)
Route::prefix('owner')->name('owner.')->middleware(['auth', 'role:owner', 'password.changed'])->controller(OwnerController::class)->group(function () {
    Route::redirect('/', '/owner/dashboard');
    Route::get('/dashboard', 'dashboard')->name('dashboard');
    Route::get('/histori', 'histori')->name('histori');
    Route::get('/staff', 'staff')->name('staff');
    Route::get('/integrasi', 'integrasi')->name('integrasi');
    // Hubungkan Google Drive (izin drive.file) untuk menyimpan rekap bulanan
    Route::get('/integrasi/google/hubungkan', [RekapController::class, 'connect'])->middleware('throttle:10,1')->name('integrasi.google');
    Route::get('/konfigurasi', 'konfigurasi')->name('konfigurasi');
    Route::get('/pelanggan', 'pelanggan')->name('pelanggan');
    Route::get('/promo', 'promo')->name('promo');
});

// Endpoint Akun & Profil Pengguna Login
Route::middleware('auth')->group(function () {
    Route::post('/api/akun/profil', [AdminController::class, 'updateProfile'])->name('api.akun.profil');
    Route::post('/api/akun/ganti-sandi', [StaffController::class, 'changePassword'])->name('api.akun.ganti-sandi');
    Route::post('/akun/kata-sandi', [StaffController::class, 'changePassword'])->name('akun.kata-sandi');

    // Pesanan Saya (customer): data dari database, bukan localStorage
    Route::get('/api/pesanan', [OrderController::class, 'myOrders'])->name('api.pesanan');
    // Pembaruan otomatis Pesanan Saya: tanda perubahan + data akun (notifikasi) terbaru
    Route::get('/api/pesanan/denyut', [OrderController::class, 'myPulse'])->name('api.pesanan.denyut');
    Route::get('/api/akun/data', [\App\Http\Controllers\Annapurna\BootController::class, 'account'])->name('api.akun.data');
    Route::post('/api/pesanan/{id}/batal', [OrderController::class, 'customerCancel'])->name('api.pesanan.batal');
    // Pesanan beli: customer membatalkan (belum dibayar) / menandai sudah diterima
    // Customer menekan tombol WhatsApp konfirmasi layanan antar / tenda (atau tanya ongkir pesanan beli)
    Route::post('/api/pesanan/{id}/konfirmasi-layanan', [OrderController::class, 'customerServiceConfirm'])->name('api.pesanan.konfirmasi-layanan');
    Route::post('/api/pesanan/beli/{id}/batal', [OrderController::class, 'customerSaleCancel'])->name('api.pesanan.beli.batal');
    Route::post('/api/pesanan/beli/{id}/diterima', [OrderController::class, 'customerSaleReceived'])->name('api.pesanan.beli.diterima');
    // Customer mengajukan perpanjangan / ganti barang (menunggu persetujuan admin)
    Route::post('/api/pesanan/{id}/perpanjang', [BookingRequestController::class, 'customerExtend'])->name('api.pesanan.perpanjang');
    Route::post('/api/pesanan/{id}/ganti', [BookingRequestController::class, 'customerChange'])->name('api.pesanan.ganti');

    // Perubahan dari tampilan (katalog, promo, ulasan, keuangan manual, pengaturan, notifikasi, status pelanggan)
    Route::post('/api/sync/{collection}', [SyncController::class, 'sync'])->name('api.sync');
});

// Unggah gambar slide hero beranda (Konfigurasi owner)
Route::post('/api/owner/hero-gambar', [\App\Http\Controllers\Annapurna\HeroImageController::class, 'store'])
    ->middleware(['auth', 'role:owner', 'throttle:30,1'])->name('api.owner.hero-gambar');
// Unggah foto barang: foto utama, foto tambahan (maks. 8) & foto per varian (Data Barang)
Route::post('/api/staff/gambar', [\App\Http\Controllers\Annapurna\HeroImageController::class, 'storeProduct'])
    ->middleware(['auth', 'role:admin,owner', 'throttle:60,1'])->name('api.staff.gambar');

// API Admin (Pengaturan Toko, Keuangan, & Restock)
Route::prefix('api/admin')->name('api.admin.')->middleware(['auth', 'role:admin,owner'])->group(function () {
    Route::get('/pengaturan', [AdminController::class, 'getSettings'])->name('pengaturan.get');

    // Daftar booking & aksi status (Verifikasi DP / Tolak bukti / Batalkan)
    Route::controller(OrderController::class)->group(function () {
        Route::get('/bookings', 'adminBookings')->name('bookings.index');
        Route::get('/sales', 'adminSales')->name('sales.index');
        // Tanda perubahan pesanan (panel admin mengecek pesanan baru tanpa refresh)
        Route::get('/denyut', 'adminPulse')->name('denyut');
        // Status pesanan beli: dikemas / siap diambil / selesai / dibatalkan
        Route::post('/sale/{id}/status', 'adminSaleStatus')->name('sale.status');
        // Perpanjangan / ganti barang yang dicatat langsung di toko (langsung disetujui)
        Route::post('/booking/{id}/perpanjang', [BookingRequestController::class, 'storeExtend'])->name('booking.perpanjang');
        Route::post('/booking/{id}/ganti', [BookingRequestController::class, 'storeChange'])->name('booking.ganti');
        Route::post('/booking/{id}/verifikasi', 'verifyBooking')->name('booking.verify');
        Route::post('/booking/{id}/batal', 'adminCancel')->name('booking.cancel');
    });
    Route::post('/pengaturan', [AdminController::class, 'updateSettings'])->middleware('role:owner')->name('pengaturan.update');

    Route::controller(FinanceController::class)->group(function () {
        Route::get('/keuangan/ringkasan', 'summary')->name('keuangan.ringkasan');
        Route::get('/keuangan/transaksi', 'transactions')->name('keuangan.transaksi');
        Route::post('/keuangan', 'store')->name('keuangan.store');
        Route::post('/keuangan/{id}/batal', 'voidTransaction')->name('keuangan.void');
        Route::post('/products/{id}/restock', 'restock')->name('products.restock');
        Route::post('/produk/{id}/restock', 'restock')->name('produk.restock');
        Route::post('/products/{id}/units/rename', 'renameUnit')->name('products.unit.rename');
        Route::post('/products/{id}/units/rename-bulk', 'renameUnitsBulk')->name('products.unit.renameBulk');
        Route::post('/pembayaran/{id}/verifikasi', 'verifyPayment')->name('pembayaran.verifikasi');
    });

    // Manajemen Laundry
    Route::controller(LaundryController::class)->group(function () {
        Route::get('/laundry', 'index')->name('laundry.index');
        Route::get('/laundry/prices', 'getPrices')->name('laundry.prices');
        Route::post('/laundry', 'store')->name('laundry.store');
        Route::get('/laundry/{id}', 'show')->name('laundry.show');
        Route::post('/laundry/{id}/status', 'updateStatus')->name('laundry.status');
        Route::post('/laundry/{id}/bayar', 'addPayment')->name('laundry.bayar');
        Route::post('/laundry/{id}/notify', 'notifyReady')->name('laundry.notify');
    });

    // Layanan Tambahan Sewa (Antar/Jemput & Pasang Tenda)
    Route::controller(BookingServiceController::class)->group(function () {
        Route::get('/layanan', 'index')->name('booking.service.index');
        Route::post('/booking/{bookingId}/service', 'store')->name('booking.service.store');
        Route::post('/service/{serviceId}/bayar', 'addPayment')->name('booking.service.pay');
    });

    // Pengembalian Barang & Denda Rental
    Route::controller(ReturnController::class)->group(function () {
        Route::get('/pengembalian', 'index')->name('pengembalian.index');
        Route::post('/booking/{id}/pickup', 'pickup')->name('booking.pickup');
        Route::post('/booking/{id}/return', 'processReturn')->name('booking.return');
    });

    // Ulasan & Moderasi Testimoni
    Route::controller(ReviewController::class)->group(function () {
        Route::get('/ulasan', 'index')->name('ulasan.index');
        Route::post('/ulasan/{id}/toggle-feature', 'toggleFeature')->name('ulasan.toggle-feature');
        Route::post('/ulasan/{id}/toggle-visibility', 'toggleVisibility')->name('ulasan.toggle-visibility');
        Route::post('/ulasan/{id}/reply', 'reply')->name('ulasan.reply');
        Route::post('/ulasan/reorder', 'reorder')->name('ulasan.reorder');
    });

    // Modul Permintaan Admin (Ganti Barang, Perpanjangan, Refund)
    Route::controller(PermintaanController::class)->group(function () {
        Route::get('/permintaan', 'index')->name('permintaan.index');
        Route::post('/permintaan/change/{id}/action', 'actionChange')->name('permintaan.change.action');
        Route::post('/permintaan/extend/{id}/action', 'actionExtend')->name('permintaan.extend.action');
        Route::post('/permintaan/refund/{bookingId}', 'actionRefund')->name('permintaan.refund.action');
        Route::post('/permintaan/refund/{bookingId}/notified', 'notifyRefund')->name('permintaan.refund.notified');
    });

    // Pengiriman Penjualan Belanja & Pelunasan Kasir
    Route::post('/sales/{id}/delivery', [ApiController::class, 'saveSaleDelivery'])->name('sales.delivery');
    Route::post('/booking/{id}/settle', [ApiController::class, 'settleBooking'])->name('booking.settle');

    // Rekap laporan bulanan: 8 PDF diunggah ke Google Drive Owner
    Route::post('/rekap', [RekapController::class, 'store'])->middleware('throttle:10,1')->name('rekap.store');
    Route::get('/rekap/{period}/aktivitas', [ActivityController::class, 'rekap'])->name('rekap.aktivitas');
});

// API Manajemen Staff, Promo & Konfigurasi (Khusus Role: Owner)
Route::prefix('api/owner')->name('api.owner.')->middleware(['auth', 'role:owner'])->group(function () {
    // Histori aktivitas semua perangkat (dari server)
    Route::get('/aktivitas', [ActivityController::class, 'index'])->name('aktivitas');
    Route::delete('/drive', [RekapController::class, 'disconnect'])->name('drive.disconnect');
    Route::prefix('staff')->name('staff.')->controller(StaffController::class)->group(function () {
        Route::get('/', 'index')->name('index');
        Route::post('/', 'store')->name('store');
        Route::patch('/{id}', 'update')->name('update');
        Route::post('/{id}/toggle', 'toggle')->name('toggle');
        Route::delete('/{id}', 'destroy')->name('destroy');   // hanya akun yang belum pernah dipakai
        Route::post('/{id}/reset-password', 'resetPassword')->name('reset-password');
    });

    Route::get('/email-logs', function (Request $request) {
        $logs = EmailLog::latest('id')->paginate(10);
        return response()->json($logs);
    })->name('email-logs');

    Route::get('/keuangan/ringkasan', [FinanceController::class, 'summary'])->name('keuangan.ringkasan');

    // Manajemen Promo & Kupon Diskon
    Route::controller(PromoController::class)->group(function () {
        Route::get('/promos', 'index')->name('promos.index');
        Route::post('/promos', 'store')->name('promos.store');
        Route::put('/promos/{id}', 'update')->name('promos.update');
        Route::post('/promos/{id}/toggle', 'toggle')->name('promos.toggle');
        Route::delete('/promos/{id}', 'destroy')->name('promos.destroy');
    });

    // Konfigurasi Sistem Toko
    Route::controller(ConfigController::class)->group(function () {
        Route::get('/konfigurasi', 'index')->name('konfigurasi.index');
        Route::post('/konfigurasi', 'store')->name('konfigurasi.store');
    });

    // Kotak Rekam Pertanyaan Chatbot yang Belum Terjawab
    Route::controller(ChatMissController::class)->group(function () {
        Route::get('/chat/misses', 'index')->name('chat.misses');
        Route::post('/chat/misses/{id}/abaikan', 'dismiss')->name('chat.dismiss');
    });
});

Route::redirect('/login', '/masuk')->name('login');
Route::redirect('/register', '/daftar')->name('register');
