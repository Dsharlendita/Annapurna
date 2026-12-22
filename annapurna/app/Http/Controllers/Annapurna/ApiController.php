<?php

namespace App\Http\Controllers\Annapurna;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Booking;
use App\Models\BookingItem;
use App\Models\Category;
use App\Models\DocumentSequence;
use App\Models\Package;
use App\Models\Payment;
use App\Models\Product;
use App\Models\ProductUnit;
use App\Models\Promo;
use App\Models\CustomerFlag;
use App\Models\Sale;
use App\Models\SaleDelivery;
use App\Models\SaleItem;
use App\Models\Setting;
use App\Support\Audit;
use App\Support\RentalPricing;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class ApiController extends Controller
{
    /**
     * Mengambil daftar kategori aktif.
     */
    public function categories(): JsonResponse
    {
        // Kunci 'active' tetap dikirim untuk tampilan lama (kolom DB: is_active)
        $categories = Category::where('is_active', true)->get()
            ->map(fn (Category $c) => $c->toArray() + ['active' => $c->is_active]);
        return response()->json(['ok' => true, 'data' => $categories]);
    }

    /**
     * Mengambil daftar produk (sewa / beli).
     */
    public function products(Request $request): JsonResponse
    {
        $query = Product::where('is_active', true)->with('category');

        if ($request->filled('cat') && $request->input('cat') !== 'all') {
            $query->where('category_id', $request->input('cat'));
        }

        if ($request->filled('mode')) {
            if ($request->input('mode') === 'rent') {
                $query->where('rent_price', '>', 0);
            } elseif ($request->input('mode') === 'buy') {
                $query->where('sale_price', '>', 0);
            }
        }

        if ($request->filled('q')) {
            $searchTerm = '%' . $request->input('q') . '%';
            $query->where(function ($q) use ($searchTerm) {
                $q->where('name', 'like', $searchTerm)
                  ->orWhere('brand', 'like', $searchTerm)
                  ->orWhere('sku', 'like', $searchTerm);
            });
        }

        $products = $query->get()->map(function ($p) {
            return [
                'id' => $p->id,
                'name' => $p->name,
                'cat' => $p->category_id,
                'brand' => $p->brand,
                'sku' => $p->sku,
                'img' => $p->img,
                'rent' => $p->rent_price,
                'price' => $p->sale_price,
                'stock' => $p->stock,
                'rating' => (float)$p->rating,
                'reviews' => $p->reviews_count,
                'cond' => $p->condition,
                'badge' => $p->badge,
                'featured' => $p->is_featured,
                'active' => $p->is_active,
                'desc' => $p->description,
                'specs' => $p->specs ?? [],
                'attrs' => $p->attrs ?? [],
                'color' => $p->color,
                'material' => $p->material,
                'weight' => $p->weight,
                'dimension' => $p->dimension,
                'includes' => $p->includes,
                'minDays' => $p->min_days,
                'variant' => $p->variant_data,
            ];
        });

        return response()->json(['ok' => true, 'data' => $products]);
    }

    /** Jawaban 422 bila email / nomor HP pemesan diblokir Owner (customer_flags). */
    private function blockedResponse(?string $email, ?string $phone): ?JsonResponse
    {
        if (CustomerFlag::isBlocked($email, $phone) || CustomerFlag::isBlocked(Auth::user()?->email, null)) {
            return response()->json([
                'ok' => false,
                'field' => 'customer_email',
                'msg' => 'Maaf, pesanan online untuk data ini tidak dapat diproses. Silakan hubungi toko lewat WhatsApp.',
            ], 422);
        }

        return null;
    }

    /**
     * Mengambil detail satu produk.
     */
    public function productDetail(string $id): JsonResponse
    {
        $p = Product::where('id', $id)->with('category')->first();

        if (!$p) {
            return response()->json(['ok' => false, 'msg' => 'Produk tidak ditemukan.'], 404);
        }

        return response()->json(['ok' => true, 'data' => $p->toArray() + ['reviews' => $p->reviewList()]]);
    }

    /**
     * Mengambil daftar paket hemat camping/hiking.
     */
    public function packages(): JsonResponse
    {
        $packages = Package::where('is_active', true)->with('items.product')->get();
        return response()->json(['ok' => true, 'data' => $packages]);
    }

    /**
     * Cek ketersediaan stok sewa berdasarkan rentang tanggal.
     */
    public function checkAvailability(Request $request): JsonResponse
    {
        $request->validate([
            'product_id' => 'required|string|exists:products,id',
            'start_date' => 'required|date',
            'end_date' => 'required|date|after:start_date',
        ]);

        $productId = $request->input('product_id');
        $start = $request->input('start_date');
        $end = $request->input('end_date');

        // Total unit fisik yang aktif
        $totalUnits = ProductUnit::where('product_id', $productId)
            ->where('status', '!=', 'nonaktif')
            ->count();

        // Jika tidak ada unit fisik spesifik, ambil dari stok tabel products
        if ($totalUnits === 0) {
            $product = Product::find($productId);
            $totalUnits = $product ? $product->stock : 0;
        }

        // Jumlah unit yang sudah dibooking pada rentang tanggal tersebut
        $bookedQty = BookingItem::where('product_id', $productId)
            ->whereHas('booking', function ($q) use ($start, $end) {
                $q->whereNotIn('status', ['selesai', 'dibatalkan'])
                  ->where('start_date', '<=', $end)
                  ->where('end_date', '>=', $start);
            })
            ->sum('qty');

        $available = max(0, $totalUnits - $bookedQty);

        return response()->json([
            'ok' => true,
            'product_id' => $productId,
            'total_units' => $totalUnits,
            'booked_units' => $bookedQty,
            'available' => $available,
        ]);
    }

    /**
     * Simpan Booking Rental Baru (Checkout Rental).
     */
    public function storeBooking(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'customer_name' => 'required|string',
            'customer_phone' => 'required|string',
            'customer_email' => 'nullable|email',
            'customer_address' => 'nullable|string',
            'start_date' => 'required|date',
            'end_date' => 'required|date|after_or_equal:start_date',
            'items' => 'required|array|min:1',
            'items.*.product_id' => 'required|string',
            'items.*.qty' => 'required|integer|min:1',
            'payment_method' => 'nullable|string',
            'delivery_mode' => 'nullable|string',
            'notes' => 'nullable|string',
            'promo_code' => 'nullable|string',
            'payment_option' => 'nullable|string|in:dp,full',
            'guarantee_type' => 'nullable|string',
            'guarantee_name' => 'nullable|string|max:150',
            'is_walk_in' => 'nullable|boolean',
            'channel' => 'nullable|string|in:online,offline',
            'status' => 'nullable|string',
            'payment_status' => 'nullable|string',
        ]);

        // Hanya staf (kasir) yang boleh menentukan walk-in / status / status bayar. Customer selalu mulai dari "menunggu pembayaran".
        $isStaff = in_array(Auth::user()?->role, ['admin', 'owner'], true);
        if (!$isStaff) {
            unset($validated['status'], $validated['payment_status'], $validated['channel']);
            $request->merge(['is_walk_in' => false]);
            if ($blocked = $this->blockedResponse($validated['customer_email'] ?? null, $validated['customer_phone'] ?? null)) {
                return $blocked;
            }
            // Tanggal ambil: tidak boleh lewat, dan setelah toko tutup (22.00 WIB) paling cepat besok (sama dengan tampilan)
            if ($why = \App\Support\PickupWindow::reject(\Carbon\CarbonImmutable::parse($validated['start_date'])->toDateString())) {
                return response()->json(['message' => $why, 'errors' => ['start_date' => [$why]]], 422);
            }
        }

        return DB::transaction(function () use ($validated, $request) {
            $days = RentalPricing::nights($validated['start_date'], $validated['end_date']);

            $subtotal = 0;
            $itemsData = [];

            foreach ($validated['items'] as $it) {
                $pid = $it['product_id'];
                $product = Product::find($pid);
                if ($product) {
                    $qty = (int)$it['qty'];
                    // Harga dihitung server (tarif per malam / 3 hari / 5 hari) — price_per_day dari browser diabaikan
                    $pricePerDay = (int)$product->rent_price;
                    $itemSubtotal = RentalPricing::lineTotal(RentalPricing::productTiers($product), $days) * $qty;
                    $subtotal += $itemSubtotal;

                    $itemsData[] = [
                        'product_id' => $product->id,
                        'product_name' => $it['product_name'] ?? $product->name,
                        'product_img' => $product->img,
                        'size' => $it['size'] ?? null,
                        'qty' => $qty,
                        'price_per_day' => $pricePerDay,
                        'subtotal' => $itemSubtotal,
                    ];
                } else {
                    $pkg = Package::where('id', $pid)->with('items.product')->first();
                    if ($pkg) {
                        $qty = (int)$it['qty'];
                        $pkgPrice = (int)$pkg->price_per_day;
                        $itemSubtotal = RentalPricing::lineTotal(RentalPricing::packageTiers($pkg), $days) * $qty;
                        $subtotal += $itemSubtotal;

                        if ($pkg->items->isNotEmpty()) {
                            foreach ($pkg->items as $idx => $pki) {
                                if ($pki->product) {
                                    $itemsData[] = [
                                        'product_id' => $pki->product_id,
                                        'product_name' => $pkg->name . ' (' . $pki->product->name . ')',
                                        'product_img' => $pki->product->img ?: $pkg->img,
                                        'size' => null,
                                        'qty' => (int)$pki->qty * $qty,
                                        'price_per_day' => $idx === 0 ? $pkgPrice : 0,
                                        'subtotal' => $idx === 0 ? $itemSubtotal : 0,
                                    ];
                                }
                            }
                        }
                    }
                }
            }

            if (!$itemsData) {
                throw \Illuminate\Validation\ValidationException::withMessages(['items' => 'Barang yang dipesan tidak ditemukan.']);
            }

            // Hitung diskon promo jika ada
            $discount = 0;
            if (!empty($validated['promo_code'])) {
                $promo = Promo::where('code', strtoupper($validated['promo_code']))->lockForUpdate()->first();
                // Tanggal ambil dipakai untuk aturan "hanya Senin–Kamis", sama seperti di tampilan
                $check = $promo?->calculateDiscount($subtotal, 'rent', $validated['start_date']);
                if ($check && $check['valid']) {
                    $discount = min((int) $check['discount'], $subtotal);
                    $promo->increment('used_count');
                }
            }

            // Diskon manual kasir (hanya staf). Dulu tidak dikirim/diterima, sehingga total di server lebih besar dari nota kasir.
            $discReason = null;
            if (in_array(Auth::user()?->role, ['admin', 'owner'], true) && (int) $request->input('discount_amount', 0) > 0) {
                $discount = min($subtotal, $discount + (int) $request->input('discount_amount'));
                $discReason = mb_substr((string) $request->input('discount_reason', 'Diskon kasir'), 0, 150);
            } elseif ($discount > 0) {
                $discReason = 'Promo ' . strtoupper((string) $validated['promo_code']);
            }

            $total = max(0, $subtotal - $discount);
            // Uang jaminan = jaminan per barang × jumlah (paket: jaminan isi paket), sama dengan rumus tampilan checkout.
            // Sewa kasir (walk-in) tanpa jaminan uang, seperti di tampilan kasir.
            $depositAmount = 0;
            if (! $request->boolean('is_walk_in')) {
                foreach ($validated['items'] as $it) {
                    $qty = max(1, (int) ($it['qty'] ?? 1));
                    $pkg = Package::with('items')->find($it['product_id']);
                    if ($pkg) {
                        foreach ($pkg->items as $pi) {
                            $depositAmount += (int) (Product::whereKey($pi->product_id)->value('deposit') ?? 0) * (int) $pi->qty * $qty;
                        }
                    } else {
                        $depositAmount += (int) (Product::whereKey($it['product_id'])->value('deposit') ?? 0) * $qty;
                    }
                }
            }
            // Opsi pembayaran: DP 50% atau Lunas (Full Payment). H-1 / H wajib Lunas, dihitung & divalidasi di server
            // (bukan hanya di frontend) supaya tidak bisa dimanipulasi oleh customer untuk tetap memilih DP di H-1/H.
            // Dihitung dari selisih tanggal booking dibuat (hari ini, WIB) ke tanggal ambil (start_date).
            $isStaffBooking = in_array(Auth::user()?->role, ['admin', 'owner'], true);
            $daysToPickup = \Carbon\CarbonImmutable::now('Asia/Jakarta')->startOfDay()
                ->diffInDays(\Carbon\CarbonImmutable::parse($validated['start_date'])->startOfDay(), false);
            $mustFullPayment = !$isStaffBooking && $daysToPickup < 2; // H-1 (1) atau H (0, atau negatif)
            $paymentOption = $mustFullPayment ? 'full' : (($validated['payment_option'] ?? 'dp') === 'full' ? 'full' : 'dp');

            $dpPercent = (int)Setting::get('dp_percent', 50);
            $dpAmount = $paymentOption === 'full' ? $total : (int)round($total * $dpPercent / 100);
            $payWindowHours = (int)Setting::get('pay_window_hours', 1);

            // Kode sementara unik; diganti RNT-YYYYMMDD-{id} setelah insert (count()+1 bentrok bila ada data terhapus / checkout bersamaan)
            $code = 'RNT-TMP-' . bin2hex(random_bytes(6));
            $notaNo = DocumentSequence::nextNota('rent');

            $isWalkIn = $request->boolean('is_walk_in');
            $channel = $validated['channel'] ?? ($isWalkIn ? 'offline' : 'online');
            $status = $validated['status'] ?? ($isWalkIn ? 'dikonfirmasi' : 'menunggu_pembayaran');
            $paymentStatus = $validated['payment_status'] ?? ($isWalkIn ? 'lunas' : 'unpaid');
            $customerEmail = !empty($validated['customer_email']) ? strtolower(trim($validated['customer_email'])) : 'kasir-' . date('YmdHis') . '@annapurna.local';

            $booking = Booking::create([
                'booking_code' => $code,
                'nota_no' => $notaNo,
                'user_id' => Auth::id(),
                'customer_name' => trim($validated['customer_name']),
                'customer_phone' => trim($validated['customer_phone']),
                'customer_email' => $customerEmail,
                'customer_address' => $validated['customer_address'] ?? null,
                'start_date' => $validated['start_date'],
                'end_date' => $validated['end_date'],
                'days' => $days,
                'subtotal' => $subtotal,
                'discount_amount' => $discount,
                'discount_reason' => $discReason,
                'total_amount' => $total,
                'dp_amount' => $dpAmount,
                'payment_option' => $paymentOption,
                'deposit_amount' => $depositAmount,
                'payment_method' => $validated['payment_method'] ?? 'Transfer Bank',
                'status' => $status,
                'payment_status' => $paymentStatus,
                'channel' => $channel,
                'delivery_mode' => $validated['delivery_mode'] ?? 'ambil',
                'notes' => $validated['notes'] ?? null,
                'guarantee_type' => $request->input('guarantee_type'),
                'guarantee_name' => $request->input('guarantee_name'),
                'expired_at' => $isWalkIn ? null : now()->addHours($payWindowHours),
            ]);

            $booking->update(['booking_code' => 'RNT-' . date('Ymd') . '-' . str_pad((string)$booking->id, 4, '0', STR_PAD_LEFT)]);

            foreach ($itemsData as $item) {
                $booking->items()->create($item);
            }

            // Layanan antar / jemput / pasang tenda yang diminta saat checkout: jadwal & alamat disimpan di server
            // (dulu hanya di browser customer, sehingga admin di perangkat lain tidak melihat alamat & jam antar).
            // Status "menunggu": ongkir belum disepakati, diisi admin lewat "Isi ongkir".
            $svcIn = (array) $request->input('service', []);
            if (($validated['delivery_mode'] ?? 'ambil') !== 'ambil' && $svcIn) {
                $date = fn ($v) => is_string($v) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) ? $v : null;
                $time = fn ($v) => is_string($v) && preg_match('/^\d{1,2}[:.]\d{2}$/', $v) ? str_replace('.', ':', $v) : null;
                \App\Models\BookingService::create([
                    'booking_id' => $booking->id,
                    'service_mode' => (string) $validated['delivery_mode'],
                    'tents_count' => max(0, min(50, (int) ($svcIn['tents_count'] ?? 0))),
                    'address' => mb_substr((string) ($svcIn['address'] ?? $validated['customer_address'] ?? ''), 0, 500) ?: null,
                    'scheduled_date' => $date($svcIn['scheduled_date'] ?? null) ?? $validated['start_date'],
                    'scheduled_time' => $time($svcIn['scheduled_time'] ?? null),
                    'back_date' => $date($svcIn['back_date'] ?? null) ?? $validated['end_date'],
                    'back_time' => $time($svcIn['back_time'] ?? null),
                    'status' => 'menunggu',
                ]);
            }

            return response()->json([
                'ok' => true,
                'msg' => 'Booking berhasil dibuat!',
                'booking' => $booking->load('items'),
                'redirect' => route('pembayaran', ['ids' => $booking->booking_code]),
            ]);
        });
    }

    /**
     * Menyimpan pesanan pembelian barang baru (Checkout Barang Beli).
     */
    public function storeSale(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'customer_name' => 'nullable|string|max:100',
            'customer_phone' => 'nullable|string|max:30',
            'customer_email' => 'nullable|email|max:100',
            'items' => 'required|array|min:1',
            'items.*.product_id' => 'required|string',
            'items.*.qty' => 'required|integer|min:1',
            'payment_method' => 'nullable|string',
            'delivery_mode' => 'nullable|string',
            'notes' => 'nullable|string',
            'is_walk_in' => 'nullable|boolean',
            'promo_code' => 'nullable|string|max:50',
            'items.*.size' => 'nullable|string|max:100',
        ]);

        // Walk-in (langsung lunas) & diskon manual hanya boleh dari kasir (staf), bukan dari checkout publik
        if (!in_array(Auth::user()?->role, ['admin', 'owner'], true)) {
            $request->merge(['is_walk_in' => false, 'discount_amount' => 0, 'discount_reason' => null]);
            if ($blocked = $this->blockedResponse($validated['customer_email'] ?? null, $validated['customer_phone'] ?? null)) {
                return $blocked;
            }
        }

        return DB::transaction(function () use ($validated, $request) {
            $subtotal = 0;
            $itemsData = [];

            foreach ($validated['items'] as $it) {
                $product = Product::whereKey($it['product_id'])->lockForUpdate()->firstOrFail();
                $qty = (int) $it['qty'];
                if ($product->stock < $qty) {
                    throw \Illuminate\Validation\ValidationException::withMessages([
                        'items' => "Stok {$product->name} tinggal {$product->stock}.",
                    ]);
                }
                $size = isset($it['size']) && $it['size'] !== '' ? mb_substr((string) $it['size'], 0, 100) : null;
                // Harga per varian (bila diisi di form barang); selain itu harga jual barang
                $price = $product->sale_price ?: 0;
                if ($size !== null && is_array($product->variant_data)) {
                    foreach ($product->variant_data['options'] ?? [] as $o) {
                        if ((string) ($o['name'] ?? '') === $size && (int) ($o['price'] ?? 0) > 0) {
                            $price = (int) $o['price'];
                            break;
                        }
                    }
                }
                $lineSubtotal = $price * $qty;
                $subtotal += $lineSubtotal;

                $itemsData[] = [
                    'product_id' => $product->id,
                    'product_name' => $product->name,
                    'size' => $size,
                    'product_img' => $product->img,
                    'qty' => $qty,
                    'unit_price' => $price,
                    'unit_cost' => $product->cost_price ?? null,
                    'subtotal' => $lineSubtotal,
                ];

                // Kurangi stok produk
                // Penjualan kasir (staff): stok dikurangi tampilan kasir lalu ikut sinkronisasi barang
                // (api/sync/products). Penjualan online dari customer dikurangi di sini.
                if (! $request->boolean('is_walk_in')) {
                    // Barang berukuran / bervarian: stok ukuran itu ikut dikurangi (dulu hanya stok total)
                    $vd = $product->variant_data;
                    if ($size && is_array($vd) && ! empty($vd['options'])) {
                        $i = collect($vd['options'])->search(fn ($o) => ($o['name'] ?? null) === $size);
                        if ($i === false) {
                            throw \Illuminate\Validation\ValidationException::withMessages(['items' => "Ukuran {$size} untuk {$product->name} tidak tersedia."]);
                        }
                        if ((int) ($vd['options'][$i]['stock'] ?? 0) < $qty) {
                            throw \Illuminate\Validation\ValidationException::withMessages(['items' => "Stok {$product->name} ukuran {$size} tinggal " . (int) ($vd['options'][$i]['stock'] ?? 0) . '.']);
                        }
                        $vd['options'][$i]['stock'] = (int) $vd['options'][$i]['stock'] - $qty;
                        $product->variant_data = $vd;
                    }
                    $product->stock = (int) $product->stock - $qty;
                    $product->save();
                }
            }

            $code = 'ORD-TMP-' . bin2hex(random_bytes(6)); // diganti ORD-YYYYMMDD-{id} setelah insert
            $notaNo = DocumentSequence::nextNota('sale');
            $payWindowHours = (int) Setting::get('pay_window_hours', 1);

            $isWalkIn = $request->boolean('is_walk_in');
            $discount = (int) $request->input('discount_amount', 0);
            // Kode promo pembelian (checkout online). Dulu tidak dikirim tampilan, sehingga total di server tanpa diskon promo.
            if (! empty($validated['promo_code'])) {
                $promo = Promo::where('code', strtoupper($validated['promo_code']))->lockForUpdate()->first();
                $check = $promo?->calculateDiscount($subtotal, 'buy');
                if ($check && $check['valid'] && $check['discount'] > 0) {
                    $discount = min($subtotal, $discount + (int) $check['discount']);
                    $request->merge(['discount_reason' => trim(($request->input('discount_reason') ? $request->input('discount_reason') . ' + ' : '') . 'Promo ' . $promo->code)]);
                    $promo->increment('used_count');
                }
            }
            $total = max(0, $subtotal - $discount);

            $sale = Sale::create([
                'sale_code' => $code,
                'nota_no' => $notaNo,
                'user_id' => Auth::id(),
                'customer_name' => $validated['customer_name'] ?? 'Pelanggan Umum',
                'customer_phone' => $validated['customer_phone'] ?? null,
                'customer_email' => $validated['customer_email'] ?? null,
                'subtotal' => $subtotal,
                'discount_amount' => $discount,
                'discount_reason' => $request->input('discount_reason'),
                'total_amount' => $total,
                'payment_method' => $validated['payment_method'] ?? 'Transfer Bank',
                'status' => $isWalkIn ? 'selesai' : 'menunggu_pembayaran',
                'payment_status' => $isWalkIn ? 'paid' : 'unpaid',
                'channel' => $isWalkIn ? 'offline' : 'online',
                'delivery_mode' => $validated['delivery_mode'] ?? 'ambil',
                'notes' => $validated['notes'] ?? null,
                'expired_at' => $isWalkIn ? null : now()->addHours($payWindowHours),
            ]);

            $sale->update(['sale_code' => 'ORD-' . date('Ymd') . '-' . str_pad((string) $sale->id, 4, '0', STR_PAD_LEFT)]);

            foreach ($itemsData as $item) {
                $sale->items()->create($item);
            }

            // Penjualan kasir dibayar langsung di toko: catat pembayaran + pemasukan SEKALI di server
            // (dulu tidak ada baris pembayaran, sehingga omzet kasir hilang dari Keuangan setelah sinkron).
            if ($isWalkIn && $total > 0) {
                $ref = $sale->nota_no ?: $sale->sale_code;
                $sale->payments()->create(Payment::receivedInStore($total, 'Penjualan', $validated['payment_method'] ?? 'Tunai', Auth::id(), 'Dibayar di kasir'));
                \App\Models\Finance::create([
                    'finance_code' => \App\Models\Finance::generateCode('income'),
                    'ref' => $ref,
                    'type' => 'income',
                    'category' => 'Penjualan',
                    'line' => 'sale',
                    'amount' => $total,
                    'transaction_date' => now('Asia/Jakarta')->toDateString(),
                    'description' => "Penjualan kasir {$ref} via " . ($validated['payment_method'] ?? 'Tunai'),
                    'status' => 'aktif',
                    'created_by' => Auth::id(),
                ]);
            }

            if (($validated['delivery_mode'] ?? 'ambil') === 'antar') {
                $sale->delivery()->create([
                    'method' => 'ekspedisi',
                    'address' => $request->input('address') ?: ($validated['notes'] ?? null),
                    'ship_status' => 'siap_dikirim',
                ]);
            }

            return response()->json([
                'ok' => true,
                'msg' => 'Pesanan pembelian berhasil dibuat!',
                'sale' => $sale->load(['items', 'delivery']),
                'redirect' => route('pembayaran', ['ids' => $sale->sale_code]),
            ]);
        });
    }

    /**
     * Upload Bukti Pembayaran (DP / Pelunasan).
     */
    public function uploadPayment(Request $request): JsonResponse
    {
        $request->validate([
            'booking_id' => 'nullable|string',
            'sale_id' => 'nullable|string',
            'payment_type' => 'required|in:DP,Pelunasan,Denda,Penjualan',
            'amount' => 'required|integer|min:1',
            'bank_name' => 'nullable|string',
            'proof_file' => 'required|image|mimes:jpeg,png,jpg,webp|max:5120',
        ]);

        $bInput = $request->input('booking_id');
        $sInput = $request->input('sale_id');

        $booking = $bInput ? Booking::findByRef((string)$bInput) : null;

        $sale = null;
        if ($sInput) {
            $sale = is_numeric($sInput) ? Sale::find($sInput) : Sale::where('sale_code', $sInput)->orWhere('nota_no', $sInput)->first();
        }

        if (!$booking && !$sale) {
            return response()->json(['ok' => false, 'msg' => 'Pesanan untuk bukti pembayaran ini tidak ditemukan.'], 404);
        }

        // Hanya pemilik pesanan (atau staf) yang boleh mengunggah bukti — kode RNT-/ORD- mudah ditebak
        $user = Auth::user();
        $isStaff = in_array($user?->role, ['admin', 'owner'], true);
        $owns = function ($order) use ($user) {
            return $user && (($order->user_id && $order->user_id === $user->id)
                || ($order->customer_email && strtolower($order->customer_email) === strtolower($user->email)));
        };
        foreach (array_filter([$booking, $sale]) as $order) {
            if (!$isStaff && !$owns($order)) {
                return response()->json(['ok' => false, 'msg' => 'Kamu tidak punya akses ke pesanan ini.'], 403);
            }
            if (in_array($order->status, ['dibatalkan', 'selesai'], true)) {
                return response()->json(['ok' => false, 'msg' => 'Pesanan ini sudah ' . $order->status . ', bukti tidak bisa diunggah.'], 422);
            }
        }

        $path = $request->file('proof_file')->store('payments', 'public');

        $payment = Payment::create([
            'booking_id' => $booking?->id,
            'sale_id' => $sale?->id,
            'payment_type' => $request->input('payment_type'),
            'amount' => $request->input('amount'),
            'payment_method' => 'Transfer',
            'bank_name' => $request->input('bank_name'),
            'proof_file' => $path,
            'status' => 'pending',
            'paid_at' => now(),
            'notes' => $request->input('notes'),
        ]);

        // Bukti DP → menunggu konfirmasi. Bukti pelunasan/denda tidak boleh memundurkan booking yang sudah dikonfirmasi/disewa.
        if ($booking && $request->input('payment_type') === 'DP' && $booking->status === 'menunggu_pembayaran') {
            $booking->update([
                'status' => 'menunggu_konfirmasi',
                'payment_status' => 'dp_verifying',
            ]);
        }

        if ($sale) {
            $sale->update([
                'status' => 'diproses',
                'payment_status' => 'verifying',
            ]);
        }

        return response()->json([
            'ok' => true,
            'msg' => 'Bukti pembayaran berhasil diunggah dan sedang diverifikasi oleh admin.',
            'payment' => $payment,
        ]);
    }

    /**
     * Menyimpan rincian pengiriman penjualan (Kurir toko / Ekspedisi).
     */
    public function saveSaleDelivery(Request $request, string $id): JsonResponse
    {
        $sale = is_numeric($id) ? Sale::find($id) : Sale::where('sale_code', $id)->orWhere('nota_no', $id)->firstOrFail();

        $validated = $request->validate([
            'method' => 'required|in:kurir,ekspedisi',
            'expedition' => 'nullable|string|max:50',
            'tracking_no' => 'nullable|string|max:100',
            'courier_name' => 'nullable|string|max:100',
            'courier_phone' => 'nullable|string|max:30',
            'ongkir' => 'nullable|integer|min:0',
            'address' => 'nullable|string',
            'ship_status' => 'nullable|in:siap_dikirim,dikirim,tiba',
            'ship_date' => 'nullable|date',
        ]);

        $delivery = SaleDelivery::updateOrCreate(
            ['sale_id' => $sale->id],
            [
                'method' => $validated['method'],
                'expedition' => $validated['expedition'] ?? null,
                'tracking_no' => $validated['tracking_no'] ?? null,
                'courier_name' => $validated['courier_name'] ?? null,
                'courier_phone' => $validated['courier_phone'] ?? null,
                'ongkir' => (int)($validated['ongkir'] ?? 0),
                'address' => $validated['address'] ?? null,
                'ship_status' => $validated['ship_status'] ?? 'dikirim',
                'ship_date' => $validated['ship_date'] ?? now()->toDateString(),
            ]
        );

        Audit::log(
            'layanan',
            "Mengatur pengiriman penjualan {$sale->nota_no} via " . ($delivery->method === 'ekspedisi' ? $delivery->expedition . ' (Resi: ' . $delivery->tracking_no . ')' : 'Kurir Toko (' . $delivery->courier_name . ')'),
            $sale
        );

        return response()->json([
            'ok' => true,
            'msg' => 'Rincian pengiriman berhasil disimpan.',
            'data' => $delivery,
        ]);
    }

    /**
     * Pelunasan kasir atau pencatatan piutang sewa.
     */
    public function settleBooking(Request $request, string $id): JsonResponse
    {
        $found = Booking::findByRef($id);
        if (!$found) {
            return response()->json(['ok' => false, 'msg' => 'Booking tidak ditemukan di server.'], 404);
        }

        $validated = $request->validate([
            'settle_disc_amount' => 'nullable|integer|min:0',
            'settle_disc_reason' => 'nullable|string|max:150',
            'settle_later' => 'nullable|boolean',
            'piutang_amount' => 'nullable|integer|min:0',
            'piutang_note' => 'nullable|string',
            'payment_amount' => 'nullable|integer|min:0',
            'payment_method' => 'nullable|string',
        ]);

        return DB::transaction(function () use ($found, $validated) {
            $booking = Booking::whereKey($found->id)->lockForUpdate()->firstOrFail();
            $settleDisc = (int)($validated['settle_disc_amount'] ?? 0);
            $settleLater = !empty($validated['settle_later']);
            $piutangAmt = (int)($validated['piutang_amount'] ?? 0);
            $payAmt = (int)($validated['payment_amount'] ?? 0);

            // Update field diskon pelunasan & piutang
            $booking->update([
                'settle_disc_amount' => $settleDisc,
                'settle_disc_reason' => $validated['settle_disc_reason'] ?? null,
                'settle_later' => $settleLater,
                'piutang_amount' => $settleLater ? $piutangAmt : 0,
                'piutang_note' => $settleLater ? ($validated['piutang_note'] ?? null) : null,
            ]);

            // Jika ada pembayaran yang diterima saat pelunasan
            if ($payAmt > 0) {
                $booking->payments()->create(Payment::receivedInStore($payAmt, 'Pelunasan', $validated['payment_method'] ?? 'Tunai', Auth::id(), 'Pelunasan di kasir'));

                // Uang yang diterima kasir wajib masuk buku kas (sebelumnya hanya tercatat sebagai pembayaran)
                \App\Models\Finance::create([
                    'finance_code' => \App\Models\Finance::generateCode('income'),
                    'ref' => $booking->nota_no,
                    'type' => 'income',
                    'category' => 'Pelunasan Sewa',
                    'line' => 'rent',
                    'amount' => $payAmt,
                    'transaction_date' => now()->toDateString(),
                    'description' => "Pelunasan {$booking->nota_no} ({$booking->customer_name}) via " . ($validated['payment_method'] ?? 'Kasir · Tunai'),
                    'status' => 'aktif',
                    'created_by' => Auth::id(),
                ]);
            }

            // Status & piutang dihitung dari pembayaran yang benar-benar tercatat di server.
            // Dulu: tanda "bayar saat kembali / piutang" yang masih terkirim membuat booking yang SUDAH lunas tetap "DP dibayar"
            // dan piutangnya tidak pernah hilang.
            $totalPaid = (int) $booking->payments()->where('status', 'verified')->sum('amount');
            $netTotal = max(0, (int) $booking->total_amount - $settleDisc);
            $remaining = max(0, $netTotal - $totalPaid);

            if ($remaining === 0) {
                $booking->update(['payment_status' => 'lunas', 'settle_later' => false, 'piutang_amount' => 0, 'piutang_note' => null]);
                $settleLater = false;
            } else {
                // Piutang hanya untuk barang yang SUDAH kembali; selama disewa ini sekadar "bayar saat kembali"
                $booking->update([
                    'payment_status' => in_array($booking->payment_status, ['unpaid'], true) ? 'unpaid' : 'dp_paid',
                    'piutang_amount' => $settleLater && $booking->status === 'selesai' ? $remaining : 0,
                ]);
                $piutangAmt = (int) $booking->piutang_amount;
            }

            Audit::log(
                'keuangan',
                "Memproses pelunasan kasir booking {$booking->nota_no}" . ($settleDisc > 0 ? " (Diskon: Rp " . number_format($settleDisc, 0, ',', '.') . ")" : "") . ($settleLater ? " (Sisa piutang: Rp " . number_format($piutangAmt, 0, ',', '.') . ")" : ""),
                $booking
            );

            return response()->json([
                'ok' => true,
                'msg' => 'Pelunasan booking berhasil diproses.',
                'booking' => $booking->fresh()->load('payments'),
            ]);
        });
    }
}
