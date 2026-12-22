# Catatan Progres & Analisis Kebutuhan Backend
## Sistem Informasi Sewa dan Penjualan Perlengkapan Outdoor — Annapurna Adventure
**Referensi:** Dokumen Teknis (Technical Specification) Versi 1.0 (2 Oktober 2026)  
**Terakhir Diperbarui:** 21 Oktober 2026 (lihat Bagian C: revisi mitra 21 Oktober 2026, termasuk C.9–C.12 revisi lanjutan)  

---

## 1. Ringkasan Status Proyek

Aplikasi **Annapurna Adventure** saat ini telah memiliki antarmuka (UI/UX) berbasis Blade + Vanilla CSS + JavaScript yang **100% presisi dan sangat matang** sesuai dengan Dokumen Teknis Bab 10. Logika bisnis sewa, perhitungan denda, alur checkout, aturan sistem pakar Asisten Trip, dan simulasi operasional admin/owner telah berjalan dengan baik di sisi klien (frontend / `public/assets/js/`).

Namun, arsitektur backend Laravel saat ini masih bersifat **fondasi / hybrid**:
- Sebagian besar data operasional masih disimpan di state klien (`data.js` / localStorage).
- Backend Laravel baru memuat migrasi 15 tabel dasar dari total 32 tabel di dokumen teknis.
- Lapisan `app/Services/` belum diimplementasikan di server.
- **Tidak memakai payment gateway (Midtrans dibatalkan atas permintaan mitra, 23 Okt 2026).** Pembayaran dikonfirmasi manual oleh staff (lihat bagian 3.3).

File catatan ini merangkum perbandingan detail komponen per komponen serta peta jalan (*roadmap*) pengembangan backend agar sistem **100% sesuai dengan Dokumen Teknis**.

---

## 2. Matriks Kesesuaian Komponen (Dokumen Teknis vs Kode Saat Ini)

| Bab Dokumen | Deskripsi Komponen | Status Saat Ini | Keterangan |
| :--- | :--- | :---: | :--- |
| **Bab 1 & 2** | Stack Teknologi (PHP 8.2, Laravel 12, MySQL 8, Dompdf, Excel) | ⚠️ **Sebagian** | Core Laravel 12, Dompdf, Excel sudah terpasang di `composer.json`. Tidak perlu paket payment gateway (pembayaran manual). |
| **Bab 2.4** | Autentikasi & Otorisasi (`EnsureRole`, Session, Bcrypt) | ✅ **Sesuai** | Guard web, proteksi role `admin` & `owner`, auto-logout saat staff dinonaktifkan sudah berjalan di [EnsureRole.php](file:///d:/KULIAH%20SEMESTER%207/IUM%20COMPRO%20PROECT/Annapurna/annapurna/app/Http/Middleware/EnsureRole.php). |
| **Bab 2.7** | Scheduler & Queue Jobs (`bookings:expire-unpaid`, dsb.) | ❌ **Belum Ada** | Belum ada scheduled commands di `app/Console/Commands` atau [console.php](file:///d:/KULIAH%20SEMESTER%207/IUM%20COMPRO%20PROECT/Annapurna/annapurna/routes/console.php). |
| **Bab 3 & 4** | Kebutuhan Sistem & 22 Use Case (UC-01 s/d UC-22) | ⚠️ **Sebagian** | UI dan simulasi lengkap; integrasi penuh database di backend masih perlu disambungkan. |
| **Bab 3 (NF-02)** | Audit Trail Hash Chain SHA-256 (`activity_logs`) | ✅ **100% Sesuai** | Model [ActivityLog.php](file:///d:/KULIAH%20SEMESTER%207/IUM%20COMPRO%20PROECT/Annapurna/annapurna/app/Models/ActivityLog.php) dan [Audit.php](file:///d:/KULIAH%20SEMESTER%207/IUM%20COMPRO%20PROECT/Annapurna/annapurna/app/Support/Audit.php) sudah memiliki append-only, genesis 64 nol, dan fungsi verifikasi `firstBrokenId()`. |
| **Bab 5** | Siklus Status & Formula Bisnis (DP 50%, denda lewat jam 22.00, refund H-2) | ✅ **Sesuai** | Logika perhitungan dan enum status sudah sesuai di rule sistem dan [ApiController.php](file:///d:/KULIAH%20SEMESTER%207/IUM%20COMPRO%20PROECT/Annapurna/annapurna/app/Http/Controllers/Annapurna/ApiController.php). |
| **Bab 6 & 7** | ERD & Kamus Data (32 Tabel Database) | ⚠️ **Perlu Penyesuaian** | Baru ada 15 tabel migrasi bisnis di backend. 17 tabel pendukung belum dimigrasikan. |
| **Bab 8.1** | Service Layer Backend (`app/Services/`) | ❌ **Belum Ada** | Belum ada direktori `app/Services/`. Logika bisnis masih berada di frontend dan controller. |
| **Bab 9** | Route & Endpoint API | ⚠️ **Sebagian** | Route halaman web lengkap. Endpoint backend untuk panel Admin & Owner (`/api/admin/*`, `/api/owner/*`) belum dibuat. |
| **Bab 10** | Desain UI/UX & CSS Design Tokens | ✅ **100% Sesuai** | Seluruh variabel warna (`--g950`, `--g700`, `--gold`, `--cream`, dll.), font `Figtree`, dan `Kaushan Script` presisi di [style.css](file:///d:/KULIAH%20SEMESTER%207/IUM%20COMPRO%20PROECT/Annapurna/annapurna/public/assets/css/style.css). |
| **Bab 11** | Asisten Trip AI (NLP & Forward-Chaining) | ⚠️ **Jalan di Klien** | 100% sesuai aturan dokumen di [ai.js](file:///d:/KULIAH%20SEMESTER%207/IUM%20COMPRO%20PROECT/Annapurna/annapurna/public/assets/js/ai.js). Belum memiliki endpoint backend `POST /api/ai/plan` dan `POST /api/chat`. |
| **Bab 11/12** | Pembayaran | ✅ **Manual (keputusan mitra)** | Tidak memakai Midtrans. Customer mengunggah bukti transfer/QRIS, staff memverifikasi. Backend cukup menyimpan bukti & status verifikasi (bagian 3.3). |
| **Bab 13** | Database Seeder & Akun Bawaan | ✅ **100% Sesuai** | Akun default (owner, dita, customer) persis sesuai di [DatabaseSeeder.php](file:///d:/KULIAH%20SEMESTER%207/IUM%20COMPRO%20PROECT/Annapurna/annapurna/database/seeders/DatabaseSeeder.php). |
| **Bab 14** | Skenario Pengujian Black Box | ⚠️ **Belum Otomatis** | Belum ada berkas automated test di `tests/Feature/` dan `tests/Unit/`. |

---

## 3. Rincian Kesenjangan (*Gaps*) yang Perlu Dilengkapi

### 3.1. Database & Migrasi (Bab 6 & 7)
Total tabel pada dokumen teknis adalah **32 tabel** (+1 `payment_logs` = 33 tabel). Saat ini migrasi baru mendefinisikan 15 tabel bisnis.

#### Tabel yang Perlu Dibuat:
1. `product_variants`: Relasi varian ukuran ke produk (saat ini masih tersimpan sebagai JSON `variant_data` di `products`).
2. `booking_item_units`: Pivot nomor unit fisik barang yang diserahterimakan saat sewa keluar.
3. `attributes` & `attribute_category`: Master data atribut filter barang.
4. `unit_logs`: Riwayat status per unit fisik (keluar, kembali, cuci, perbaikan).
5. `booking_changes`: Tabel pengajuan ganti barang oleh penyewa.
6. `booking_extensions`: Tabel pengajuan perpanjangan sewa (maks. 14 hari).
7. `booking_histories`: Linimasa perjalanan rental per booking.
8. `refunds`: Pencatatan refund pembatalan, nominal, dan rekening tujuan.
9. `review_products`: Relasi N:M ulasan ke banyak barang.
10. `customer_notes`: Catatan flag pelanggan oleh Owner (`normal`, `jaminan`, `blacklist`).
11. `sops`: Standar Operasional Prosedur staff toko.
12. `login_codes`: Kode OTP login sekali pakai (masa berlaku 10 menit).
13. `monthly_archives`: Rekap bulanan periode YYYY-MM untuk Google Drive.
15. Pemisahan `expenses` dan `incomes` (saat ini digabung dalam tabel `finances`).

#### Penyesuaian Kolom pada Tabel yang Sudah Ada:
* **`bookings`**:
  - Dokumen menspesifikasikan Primary Key berupa `VARCHAR(20)` dengan format kode `RNT-1001` (bukan big integer auto-increment).
  - Penambahan kolom: `out_at`, `out_cond`, `out_by`, `return_at`, `return_cond`, `late_days`, `damage_fee`, `return_by`, `cancel_at`, `cancel_reason`.
* **`products`**:
  - Kolom harga jual di dokumen adalah `sell_price`, saat ini bernama `sale_price`.
  - Kolom `service_every` (siklus servis per n kali sewa) perlu ditambahkan.
* **`payments`**:
  - Dokumen menggunakan relasi polimorfik (`payable_type`, `payable_id`) untuk menghubungkan rental atau penjualan.
  - Penambahan kolom verifikasi manual: `method` (transfer/QRIS/tunai), `proof_path`, `verified_by`, `verified_at`, `reject_reason`. **Tidak ada kolom gateway** (Midtrans tidak dipakai).

---

### 3.2. Lapisan Service Backend (`app/Services/`) (Bab 8.1)
Dokumen merinci 17 kelas Service yang perlu diimplementasikan:
1. **`AvailabilityService`**: Menghitung ketersediaan unit fisik per rentang tanggal per produk, per ukuran, dan per paket sewa dengan `lockForUpdate`.
2. **`PricingService`**: Menghitung lama sewa, subtotal, DP (default 50%), hari keterlambatan, dan denda (mode persen / nominal).
3. **`PromoService`**: Validasi kuota promo, minimal order, periode aktif, dan pengurangan kuota.
4. **`BookingService`**: Alur pembuatan rental, pembatalan, perpanjangan, dan penggantian barang.
5. **`PaymentService`**: Upload bukti transfer, verifikasi admin, penolakan, pelunasan di toko.
6. **`RentalService`**: Pencatatan serah terima barang keluar (pilih unit) dan barang kembali (cek kondisi, denda).
7. **`UnitService`**: Manajemen status unit inventaris fisik, pencatatan servis / cuci berkala.
8. **`SaleService`**: Alur transaksi pembelian barang toko dan pengurangan stok.
9. **`RefundService`**: Kalkulasi hak refund (≥ H-2 dapat 100%, < H-2 hangus) dan pemrosesan transfer.
10. **`FinanceService`**: Pencatatan kas masuk, kas keluar, rekap saldo, dan pembatalan transaksi (*void*).
11. **`ReportService`**: Pembuatan laporan rental, penjualan, keuangan, serta ekspor PDF & Excel.
12. **`ArchiveService`**: Rekap bulanan otomatis dan integrasi Google Drive API.
13. **`StaffService`**: Tambah akun staff, reset password sementara, kirim email undangan.
14. **`ChatbotService`**: Menjawab pertanyaan FAQ berdasarkan konfigurasi toko (`settings`).
15. **`TripPlannerService`**: Ekstraksi entitas teks bebas dan penyusunan rekomendasi alat / paket (porting dari `ai.js`).
16. **`InsightService`**: Analitik ulasan pelanggan, rekomendasi barang sering disewa bersama, ringkasan laporan.
17. **`ForecastService`**: Prediksi kebutuhan unit barang 14 hari ke depan berdasarkan data historis sewa.

---

### 3.3. Pembayaran Manual (keputusan mitra, 23 Okt 2026)
Mitra memutuskan **tidak memakai Midtrans / payment gateway**. Semua pembayaran dikonfirmasi manual oleh staff:
1. **Online (DP sewa / pembelian):** customer membayar ke rekening (BCA, Mandiri, BNI, BRI a.n. Muhamad Nasikun) atau QRIS toko, lalu mengunggah foto bukti di halaman Pembayaran (`POST /api/payments/{id}/proof`, simpan file di `storage/app/proofs`, maks. 5 MB).
2. **Verifikasi staff:** `POST /api/admin/payments/{id}/verify` (setujui) atau `/reject` (tolak + alasan). Setujui → booking `dikonfirmasi` / penjualan `diproses`, pembayaran masuk keuangan. Tolak → customer dinotifikasi dan bisa mengunggah ulang.
3. **Di toko / saat pelunasan:** staff mencatat metode (tunai/transfer/QRIS) dan mencentang verifikasi dana (bukti opsional) — lihat C.17.
4. Pesanan yang belum mengunggah bukti sampai batas waktu dibatalkan otomatis (`bookings:expire-unpaid`).
5. Tidak ada `MidtransService`, Snap token, webhook, maupun variabel `.env` MIDTRANS_*.

---

### 3.4. Scheduler & Queue Jobs (Bab 2.7)
Perintah Artisan yang perlu dibuat:
* `php artisan bookings:expire-unpaid`: Menghapus/membatalkan booking tanpa bukti DP melewati batas waktu 60 menit (tiap 15 menit).
* `php artisan rentals:return-reminder`: Kirim notifikasi pengingat ke penyewa yang jadwal kembalinya hari ini (tiap hari jam 08.00).
* `php artisan rentals:mark-overdue`: Menandai rental yang belum kembali lewat jam 22.00 (jam tutup toko) dan menghitung denda per malam (tiap hari jam 00.05).
* `php artisan reports:monthly-archive`: Membuat arsip PDF/Excel bulanan dan unggah ke Google Drive (tanggal 1 jam 06.00).

---

## 4. Peta Jalan Implementasi Backend (Roadmap)

Tahapan pengerjaan yang disarankan saat melanjutkan pengembangan:

```mermaid
graph TD
    A[Tahap 1: Sinkronisasi Database Migrations] --> B[Tahap 2: Pembentukan Service Layer]
    B --> C[Tahap 3: Upload bukti & verifikasi pembayaran manual]
    C --> D[Tahap 4: Endpoint API Admin & Owner]
    D --> E[Tahap 5: Porting Asisten Trip AI ke Backend]
    E --> F[Tahap 6: Console Commands & Automated Tests]
```

1. **Tahap 1: Sinkronisasi Database Migrations**
   - Buat migrasi untuk sisa tabel (variants, units pivot, changes, extensions, refunds, dll.).
   - Perbarui model Eloquent dengan relasi yang sesuai Dokumen Teknis Bab 6.1.
2. **Tahap 2: Pembentukan Service Layer**
   - Buat folder `app/Services/` dan implementasikan service utama: `AvailabilityService`, `PricingService`, `BookingService`, `PaymentService`, `RentalService`.
3. **Tahap 3: Upload bukti & verifikasi pembayaran manual**
   - Endpoint unggah bukti, verifikasi/tolak oleh staff, penyimpanan file bukti, dan pencatatan ke keuangan (tanpa payment gateway).
4. **Tahap 4: Endpoint API Admin & Owner**
   - Buat controller untuk route `/api/admin/*` dan `/api/owner/*`.
   - Hubungkan tombol aksi pada modal di `admin.js` agar memanggil backend endpoint via `fetch()`.
5. **Tahap 5: Porting Asisten Trip AI ke Backend**
   - Pindahkan logika dari `ai.js` ke `TripPlannerService` dan `ChatbotService` dengan endpoint `POST /api/ai/plan` dan `POST /api/chat`.
6. **Tahap 6: Scheduled Jobs & Automated Tests**
   - Buat console commands di `routes/console.php`.
   - Tulis unit/feature test untuk skenario T-01 s/d T-14 dan MT-01 s/d MT-07 di folder `tests/`.

---

## 5. Kredensial Akun Pengujian Default

Akun yang sudah terpasang dan aktif di [DatabaseSeeder.php](file:///d:/KULIAH%20SEMESTER%207/IUM%20COMPRO%20PROECT/Annapurna/annapurna/database/seeders/DatabaseSeeder.php):
* **Owner:** `owner@annapurna.id` / `owner123`
* **Admin / Staff:** `dita@annapurna.id` / `dita123`
* **Customer:** `customer@annapurna.id` / `customer123`

---

## 6. Pembaruan 8 Oktober 2026 — Aturan FE disesuaikan dengan price list WhatsApp

Sumber: 12 poster price list & syarat ketentuan Annapurna Adventure (WhatsApp).

* **Tarif sewa bertingkat:** setiap barang/paket punya 3 tarif — `rent` (per malam), `rent3` (perkegiatan 3 hari 3 malam), `rent5` (ekspedisi 5 hari 5 malam). Paket memakai `price`, `price3`, `price5`.
  Lama sewa lain dihitung dari kombinasi tarif termurah (`Rules.tierPlan` di `data.js`), mis. 4 malam = perkegiatan + 1 malam.
  Setiap baris booking menyimpan `tiers` ({ d1, d3, d5 }) saat checkout agar harga tidak berubah bila price list diubah.
* **Paket Tektok** (Standar Rp60.000, Premium Rp110.000) hanya punya harga 1 malam; untuk 3 / 5 hari dihitung dari harga satuan isinya.
* **Batas pengembalian:** tanggal kembali pukul 22.00 WIB (jam tutup toko). Lewat dari itu = terlambat; denda = tarif per malam × jumlah barang × malam keterlambatan.
* **Kategori:** Tenda, Tas Backpack / Rucksack, Footwear, Fashion, Outdoor Equipment, Cooking Equipment (53 barang sewa).
* **Barang jual:** price list tidak memuat barang jual. Hanya Gas Kaleng (isi Paket BBQ) yang dijual, harga Rp18.000 masih perlu dikonfirmasi.
* **Belum disesuaikan:** `database/seeders/AnnapurnaSeeder.php` dan tabel `products` / `packages` di backend masih memakai katalog lama & satu kolom harga sewa. Perlu kolom `rent_price_3`, `rent_price_5` (produk) dan `price_3`, `price_5` (paket) saat backend disambungkan.

---
---

# BAGIAN B — Kebutuhan Backend dari Revisi Frontend (9–15 Oktober 2026)

> **Untuk siapa:** developer backend yang menyambungkan frontend ke Laravel + MySQL.
> **Prinsip:** seluruh aturan bisnis di bawah **sudah berjalan di frontend** (`public/assets/js/`, data di `localStorage`). Tugas backend adalah **memindahkan data & aturan yang sama ke server** supaya data tidak hilang saat browser dibersihkan, bisa dipakai bersama banyak perangkat, dan tidak bisa dimanipulasi dari browser.
> **Acuan perilaku:** bila ragu, ikuti perilaku frontend. File acuan disebut di setiap bagian.

## B.0 Ringkasan & Prioritas

| No | Fitur | Status FE | Yang harus dikerjakan backend | Prioritas |
|---|---|---|---|---|
| 1 | Manajemen staff, reset kata sandi & email | **Backend sudah dibuat (15 Okt)**; frontend belum tersambung | Sambungkan menu Manajemen Staff & pop-up wajib ganti sandi ke API (lihat B.1 Status) | **P1 (kritis)** |
| 2 | Checkout tamu langsung ke pembayaran | Memakai `POST /daftar` | Pastikan register mengembalikan JSON & login session; rate limit | P1 |
| 3 | Penomoran nota `RNTL/` `DRY/` `ODR/` | Di browser | Nomor urut per bulan yang aman dari tabrakan | P1 |
| 4 | Pesanan belum dibayar tidak tampil di admin | Filter di browser | Query scope + scheduler batal otomatis | P1 |
| 5 | Layanan antar & jasa tenda + ongkir di nota | Di browser | Tabel layanan, pembayaran layanan, endpoint ubah layanan & perbarui nota | P2 |
| 6 | Laundry (kasir, status, struk, WA) | Di browser | Tabel & endpoint laundry, nomor DRY | P2 |
| 7 | Logika keuangan (lini, laba, refund, HPP) | Di browser | Kolom lini, perhitungan laba di server, laporan | P2 |
| 8 | Harga beli & restock | Di browser | Kolom harga beli, snapshot di item jual, tabel restock | P2 |
| 9 | Laporan berbagian & ekspor | Ekspor di browser | Endpoint data laporan (ekspor server opsional) | P3 |
| 10 | Pengaturan baru (tarif jasa, laundry, struk) | `settings` di browser | Simpan di tabel `settings` | P2 |
| 11 | Kotak keluar email & pembersihan data | Simulasi di browser | Tabel `email_logs`, arsip & pembersihan di server | P3 |
| 12 | Scheduler pengingat antar/jemput | Notifikasi di browser | Command terjadwal + notifikasi | P3 |

Urutan kerja yang disarankan ada di **B.14**.

---

## B.1 Manajemen Staff, Reset Kata Sandi & Email (P1 — KRITIS)

### Masalah saat ini (hasil uji)
| Bagian | Kondisi |
|---|---|
| Tambah / ubah / nonaktifkan / reset sandi staff (`owner/staff.js` → `DB.addStaff`, `DB.resetStaffPassword` dan fungsi staff lain di `data.js`) | Hanya mengubah `localStorage` |
| Login (`AuthController@login`) | Dicek dari **database** → **kata sandi lama tetap bisa dipakai**, staff baru dari panel **tidak bisa login**, staff yang "dinonaktifkan" di panel **masih bisa login** |
| Email (`DB.sendMail`) | Simulasi, hanya tercatat di "Kotak keluar" browser. `.env` masih `MAIL_MAILER=log` |
| `app/Mail/StaffAccountCreated.php` + `resources/views/emails/staff-account-created.blade.php` | Sudah ada, **belum pernah dipanggil** |
| Wajib ganti sandi saat login pertama (`forcePassword()` di `admin.js`) | Hanya di browser; server tidak menyimpan sandi baru |

### Endpoint yang dibutuhkan (middleware `auth` + `role:owner`)
| Method & URL | Fungsi | Body | Respons |
|---|---|---|---|
| `GET /api/owner/staff` | Daftar staff (owner & admin) | – | `[{id,name,email,phone,role,status,must_change_password,last_login_at,last_logout_at,created_by,created_at,activity_count}]` |
| `POST /api/owner/staff` | Tambah staff | `name, email (unique), phone, role: admin\|owner, send_email: bool` | `{user, temp_password, mail: {status, error?}}` |
| `PATCH /api/owner/staff/{id}` | Ubah nama/telepon/role | `name, phone, role` | `{user}` |
| `POST /api/owner/staff/{id}/toggle` | Aktif ↔ nonaktif | `reason?` | `{user}` |
| `POST /api/owner/staff/{id}/reset-password` | Reset sandi sementara | – | `{temp_password, mail: {status, error?}}` |
| `POST /api/akun/ganti-sandi` (semua user login) | Ganti sandi (termasuk wajib ganti) | `current_password` (boleh kosong bila `must_change_password=true`), `password`, `password_confirmation` | `{ok}` |

### Aturan
1. **Kata sandi sementara**: 10 karakter acak (huruf besar, kecil, angka), disimpan dengan `Hash::make()`, `must_change_password = true`.
2. **Reset sandi** wajib **langsung membatalkan** kata sandi lama dan **mengeluarkan semua sesi** staff tsb.:
   `DB::table('sessions')->where('user_id', $id)->delete();` + regenerate `remember_token`.
3. **Nonaktifkan**: `status = nonaktif`, hapus sesinya (logout paksa). Login sudah menolak status nonaktif (`AuthController` baris ±27) — pertahankan.
4. Owner **tidak boleh** menonaktifkan / reset dirinya sendiri, dan harus selalu ada minimal 1 owner aktif.
5. **Wajib ganti sandi di server**: middleware baru `EnsurePasswordChanged` — bila `must_change_password = true`, semua request panel selain `/api/akun/ganti-sandi` & logout dibalas `403 {code:'MUST_CHANGE_PASSWORD'}`. Frontend sudah menampilkan pop-up ganti sandi (`admin.js` `forcePassword()`), tinggal arahkan tombol simpannya ke endpoint ini.
6. Setiap aksi dicatat ke `activity_logs` lewat `App\Support\Audit` (tipe `staff`), **tanpa** menyimpan kata sandi.
7. Rate limit: `reset-password` maks. 5×/jam per staff.

### Email
- Buat Mailable kedua: `StaffPasswordReset` (subjek: *Kata sandi sementara akun Staff Annapurna Adventure*), view `emails/staff-password-reset.blade.php` (isi sama dengan pratinjau di `Reports.mailModal` FE: nama, email, role, kata sandi sementara, tombol masuk, peringatan wajib ganti).
- Kirim lewat queue: `Mail::to($user)->queue(new StaffAccountCreated(...))` / `StaffPasswordReset(...)`.
- **Bila email gagal**, API tetap sukses dan mengembalikan `temp_password` + `mail.status = 'gagal'` supaya Owner bisa menyampaikannya lewat WhatsApp (FE sudah punya modal "kirim manual").
- Catat setiap email ke tabel `email_logs` (lihat B.11) → dipakai halaman **Google Drive & Email → Kotak keluar** (10 per halaman).

### Konfigurasi `.env` (contoh Gmail)
```
MAIL_MAILER=smtp
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_ENCRYPTION=tls
MAIL_USERNAME=annapurnaadv@gmail.com
MAIL_PASSWORD=xxxx xxxx xxxx xxxx   # App Password 16 karakter, BUKAN sandi Gmail biasa
MAIL_FROM_ADDRESS=annapurnaadv@gmail.com
MAIL_FROM_NAME="Annapurna Adventure"
QUEUE_CONNECTION=database
```
App Password dibuat di Akun Google → Keamanan → Verifikasi 2 langkah (aktifkan) → Sandi aplikasi. Jalankan worker: `php artisan queue:work`.

### Status (15 Oktober 2026)
Sudah di-push ke repo: `StaffController`, middleware `EnsurePasswordChanged`, Mailable `StaffPasswordReset` + view email, model & migration `email_logs`, kolom `users.auto_created`, route baru di `routes/web.php`.
Belum: **frontend masih memakai fungsi lokal** (`DB.addStaff`, `DB.resetStaffPassword`, dst. di `data.js`/`owner/staff.js`) dan halaman Kotak keluar masih membaca `outbox` lokal. Langkah berikutnya: ganti pemanggilan itu dengan `Api.post/patch` ke route StaffController, lalu uji kriteria di bawah.

### Kriteria selesai (wajib lolos)
- [ ] Reset sandi Dita → login dengan sandi lama **gagal**, dengan sandi sementara **berhasil** lalu dipaksa ganti sandi.
- [ ] Staff baru dari panel bisa login dan menerima email.
- [ ] Staff dinonaktifkan → sesi aktifnya langsung keluar, login ditolak.
- [ ] Email gagal (mis. SMTP salah) → Owner tetap mendapat kata sandi sementara di layar.

---

## B.2 Checkout Tamu Langsung ke Pembayaran (P1)

**FE:** `pages/checkout.js` — bila customer belum login, FE memanggil `POST /daftar` dengan `{name, email, phone, password: <acak>}` lalu `DB.adoptSession(raw.user)` dan langsung ke `pembayaran?ids=…`. Bila server mengembalikan error `email` (sudah terdaftar) → FE menampilkan pop-up "masuk dulu".

Yang harus dipastikan backend:
1. `AuthController@register` saat `wantsJson()` mengembalikan `{ok:true, user:{name,email,phone,role,status,mustChangePw}}` **dan** sudah `Auth::login()` (session aktif) — sekarang sudah begitu, **jangan diubah formatnya**.
2. Validasi error dikembalikan sebagai `422 {errors:{email:[…]}}`.
3. Tambah kolom `users.auto_created` (bool) → akun dari checkout. Kirim email "Atur kata sandi" (link reset Laravel bawaan `password_reset_tokens`) supaya customer bisa login lagi nanti.
4. Cek **blacklist** customer di server (lihat `customer_notes` flag `blacklist`) sebelum membuat akun/booking.
5. Rate limit `POST /daftar`: 10/menit per IP.

---

## B.3 Penomoran Nota (P1)

| Dokumen | Format | Contoh | Reset nomor urut |
|---|---|---|---|
| Sewa | `RNTL/{urut 3 digit}/{bulan Romawi}/{tahun}` | `RNTL/015/X/2026` | setiap bulan |
| Penjualan | `ODR/{urut}/{bulan}/{tahun}` | `ODR/006/X/2026` | setiap bulan |
| Laundry | `DRY/{urut}/{bulan}/{tahun}` | `DRY/004/X/2026` | setiap bulan |

- Bulan Romawi: I…XII, berdasarkan **tanggal transaksi dibuat** (zona `Asia/Jakarta`).
- Buat tabel `document_sequences (prefix, year, month, last_number, PRIMARY(prefix,year,month))` dan ambil nomor di dalam transaksi `lockForUpdate()` supaya dua kasir bersamaan tidak mendapat nomor sama.
- Simpan sebagai kolom `nota_no` (unique) di `bookings`, `sales`, `laundry_orders`. ID internal (`RNT-1001` / auto-increment) tetap boleh dipakai di URL.
- **Migrasi data lama**: nota sewa `RNT/xxx/…` diubah menjadi `RNTL/xxx/…` (nomor urut tetap). Pencarian harus tetap menerima ketikan lama `RNT/7/x/2026` (FE: `window.NOPARSE` di `data.js`).
- QR di nota berisi `nota_no`; endpoint pencarian/scan: `GET /api/admin/cari?no=RNTL/015/X/2026`.

---

## B.4 Pesanan Belum Dibayar Tidak Tampil di Admin (P1)

**FE:** `DB.hiddenFromStaff()`, `DB.staffBookings()`, `DB.staffSales()` di `data.js`.

Aturan (berlaku untuk `bookings` dan `sales` dari website, **bukan** transaksi kasir `channel = offline`):
```
tersembunyi dari staff =
    payment_status = 'unpaid'
AND tidak ada baris payments / bukti bayar
AND status IN ('menunggu_pembayaran', 'dibatalkan')
```
1. Buat **query scope** `scopeVisibleToStaff()` dan pakai di semua endpoint admin/owner: daftar booking, penjualan, dashboard, kalender, permintaan, laporan, pencarian. Pengecualian: pencarian **langsung dengan nomor nota** tetap menemukan pesanan (untuk customer yang sudah transfer tapi lupa upload bukti).
2. **Stok tetap ditahan** selama batas waktu bayar (`AvailabilityService` tetap menghitung booking `menunggu_pembayaran`).
3. Notifikasi staff **tidak** dikirim saat booking dibuat — hanya saat bukti pembayaran diunggah (`POST /api/pembayaran/upload`).
4. Command `bookings:expire-unpaid` (tiap 15 menit, batas jam dari `settings.payWindowHours` / default 1 jam):
   - `status = dibatalkan`, isi `cancel_at`, `cancel_reason = 'Melewati batas waktu pembayaran (N jam)'`, **`cancel_auto = true`**, lepaskan stok.
   - Kirim notifikasi ke **customer saja**: *"Pesanan dibatalkan karena melewati batas waktu pembayaran. Silakan buat pesanan baru."* (FE menampilkan pesan ini bila `cancel.auto = true`).
   - Berlaku juga untuk `sales`.
5. Tab "Menunggu Bayar" di admin sudah dihapus dari FE; endpoint tidak perlu menyediakannya.

---

## B.5 Layanan Antar & Jasa Tenda + Ongkir di Nota (P2)

**FE acuan:** objek `Svc` di `data.js`, `pages/checkout.js`, `admin.js` (`svcSection`, `svcEdit`, `svcPay`, `svcSchedule`), `pages/invoice.js` (`svcBill`, `grandTotal`).

### Jenis layanan (`bookings.delivery_mode`)
| Kode | Nama | Antar | Jemput | Tarif jasa (settings) | Ongkir |
|---|---|---|---|---|---|
| `ambil` | Ambil di toko | – | – | – | – |
| `antar` | Diantar ke lokasi | ✔ | sesuai kesepakatan (`return_mode`) | – | ✔ |
| `pasang` | Bongkar pasang | ✔ | ✔ (otomatis) | `setupFee` (25.000/tenda) | PP |
| `pasang_saja` | Pasang saja | ✔ | ✘ (customer kembalikan ke toko) | `pasangFee` (15.000/tenda) | antar |
| `bongkar_saja` | Bongkar saja | ✘ (ambil di toko) | ✔ | `bongkarFee` (15.000/tenda) | jemput |

### Tabel baru `booking_services` (1:1 dengan booking)
```
booking_id FK unique, mode, address TEXT, deliver_date DATE NULL, deliver_time TIME NULL,
pickup_date DATE NULL, pickup_time TIME NULL, tents TINYINT NULL,
return_mode ENUM('jemput','toko','') DEFAULT '',
ongkir INT NULL            -- NULL = belum diinput admin ("menunggu konfirmasi")
jasa_override INT NULL     -- bila admin menyesuaikan biaya jasa
wa_confirmed_at DATETIME NULL, nota_updated_at DATETIME NULL, nota_updated_by FK users NULL
```
### Tabel baru `service_payments`
```
id, booking_id FK, kind ENUM('pasang','ongkir'), amount INT, paid_at DATETIME,
method VARCHAR (Tunai/Transfer/QRIS), note, created_by FK users
```
### Aturan
1. **Biaya layanan TIDAK masuk total sewa / DP.** Tagihan layanan = `jasa (tents × tarif, atau jasa_override) + ongkir`. Nota menampilkan **Total keseluruhan = total sewa + total layanan**, **Sudah dibayar**, **Sisa yang harus dibayar** (FE `grandTotal()`).
2. Jasa tenda hanya boleh dipilih bila booking berisi produk kategori `tenda`; `tents ≤ jumlah unit tenda` di booking.
3. Jadwal: antar = `start_date`, jemput = `end_date` (boleh diubah admin). Jam jemput ≤ jam tutup (`settings.returnTime`, default 22:00).
4. Checkout: lokasi **wajib diisi customer** (tidak diisi otomatis dari alamat profil).
5. Pembayaran layanan dialokasikan ke **jasa dulu, sisanya ongkir** (FE `svcPay`).
6. Pendapatan jasa & ongkir masuk **lini Rental** (lihat B.7).

### Endpoint (role admin/owner)
| Method & URL | Fungsi |
|---|---|
| `PUT /api/admin/bookings/{id}/layanan` | Tambah/ubah layanan (dipakai tombol **Tambah layanan** untuk booking yang awalnya ambil di toko). Tidak boleh bila status `disewa`/`selesai`/`dibatalkan` |
| `POST /api/admin/bookings/{id}/nota-layanan` | Perbarui nota: `ongkir` (wajib, boleh 0), `jasa`, opsional `pay_now {amount, method}` → isi `service_payments`, notifikasi customer |
| `POST /api/bookings/{id}/layanan/konfirmasi-wa` (customer) | Catat `wa_confirmed_at` saat customer menekan tombol konfirmasi WhatsApp |
| `GET /api/admin/jadwal-antar-jemput?from&to` | Daftar jadwal (dipakai Kalender & Dashboard) |

### Scheduler
`deliveries:remind` tiap hari 07.00 → notifikasi staff untuk antar/jemput **hari ini & besok** (FE: `dueTodayNotices()` di `admin.js`, sekali per jadwal).

---

## B.6 Laundry (P2)

**FE acuan:** `pages/laundry.js` (halaman customer: hanya daftar harga + kalkulator, **tidak ada pesanan online & tidak ada antar jemput**), `admin/laundry.js`, `admin/kasir.js` (mode Laundry), `admin.js` (`ldStruk`, `ldWaText`, `ldNotify`, `ldPickup`, `ldPay`, `ldAdvance`), objek `Laundry` di `data.js`.

### Tabel
```
laundry_categories: id, name, icon, sort
laundry_items:      id, category_id FK, name, price INT, is_active, sort
laundry_orders:     id, nota_no (DRY/…) unique, customer_name, customer_phone,
                    status ENUM('diterima','dicuci','siap','selesai','dibatalkan'),
                    received_at DATETIME, est_done DATE, ready_at, notified_ready_at, picked_at,
                    discount INT DEFAULT 0, notes, cancel_reason, created_by FK users
laundry_order_items: id, order_id FK, item_id NULL, name, category, price INT (snapshot), qty
laundry_payments:   id, order_id FK, amount, method, type ENUM('Lunas','Sebagian'), paid_at, created_by
laundry_histories:  id, order_id FK, text, created_at, created_by
```
(Harga laundry boleh juga disimpan di `settings.laundry` sebagai JSON — yang penting bisa diedit **Owner** di Konfigurasi Sistem → Laundry & Jasa Tenda.)

### Aturan
1. Total = Σ(qty × harga) − diskon. Estimasi selesai default = tanggal terima + `settings.laundryDays` (default 3), bisa diubah kasir.
2. Alur status: `diterima → dicuci → siap → selesai`; batal hanya dari `diterima`.
3. **Mulai dicuci**: tanpa kabar ke customer, tanpa struk.
4. **Tandai siap diambil**: wajib kabari customer via WhatsApp (pesan + nota) → simpan `notified_ready_at`.
5. **Sudah diambil**: bila **sudah lunas** → langsung `selesai`, tanpa struk. Bila **belum lunas** → wajib catat pelunasan dulu, lalu wajib cetak struk pelunasan. Server **menolak** `selesai` bila belum lunas.
6. Pendapatan laundry masuk **lini Rental**, kategori `Jasa Laundry`, modal = 0.
7. Struk: ukuran kertas dari `settings.receipt.paper` (default **58 mm**), memuat tgl terima, estimasi selesai, rincian, status bayar, ketentuan (`settings.laundryTerms`), kolom tgl ambil & paraf.

### Endpoint (admin/owner)
`GET/POST /api/admin/laundry`, `GET /api/admin/laundry/{id}`, `POST /api/admin/laundry/{id}/status` (`to`), `POST /api/admin/laundry/{id}/bayar`, `POST /api/admin/laundry/{id}/ambil` (pelunasan + selesai dalam 1 transaksi), `POST /api/admin/laundry/{id}/kabari` (catat WA), `GET /api/laundry/harga` (publik).

---

## B.7 Logika Keuangan (P2)

**FE acuan:** `Admin.ledger()` di `admin.js`, `admin/keuangan.js`, `owner/dashboard.js`, `reports.js`.

### Lini usaha
Tambah kolom `finances.line ENUM('rent','sale','umum')`.

| Lini | Pemasukan | Pengeluaran | Laba |
|---|---|---|---|
| **Rental** | DP, pelunasan, denda sewa + **laundry** + **jasa tenda** + **ongkir**; **refund DP mengurangi pemasukan** (bukan pengeluaran) | **Selalu Rp0** (ketentuan mitra). Server harus memaksa pengeluaran yang "rent" → `umum` | = pemasukan |
| **Penjualan** | Pembayaran pesanan jual | Belanja/restock stok (arus kas, **tidak mengurangi laba**) | pemasukan − **modal barang terjual (HPP)** |
| **Umum** | Pemasukan lain-lain | Semua biaya operasional: perawatan/perbaikan alat, deterjen, listrik, bensin antar, gaji, promosi, dll. | pemasukan − pengeluaran |

- **Laba bersih toko** = laba Rental + laba Penjualan + laba Umum.
- **Arus kas** = total uang masuk − total uang keluar (termasuk belanja stok) — ditampilkan terpisah.
- Kategori manual yang mengandung *laundry / tenda / bongkar / pasang / ongkir* **selalu** lini Rental (FE mengunci pilihan lininya).
- **HPP** diakui saat pembayaran penjualan masuk, sebanding dengan porsi pembayaran: `HPP = Σ(unit_cost × qty) × (amount / total)`.

### Endpoint
- `GET /api/owner/keuangan/ringkasan?from&to&line` → `{in, out, cogs, profit, by:{rent,sale,umum}}` dengan bentuk sama seperti `Admin.ledger()`.
- `GET /api/admin/keuangan/transaksi?from&to&line&type&q&page` (15 per halaman, ada pencarian).
- `POST /api/admin/keuangan` (catat pemasukan lain / pengeluaran), `PATCH` (edit), `POST …/{id}/batal` (void, tidak boleh dihapus).
- Staff (admin) hanya melihat **kas harian** (tanpa laba) — sama seperti FE.

---

## B.8 Harga Beli (Modal) & Restock (P2)

**FE acuan:** `admin/barang.js` (form barang: *Harga beli / modal*, markup & margin; tombol **Restock**, *Riwayat restock*), `DB.restock()` & `Rules.saleCost()` di `data.js`.

### Kolom & tabel
- `products.cost_price INT NULL` — harga beli terakhir. Wajib untuk barang jual baru.
- `sale_items.unit_cost INT NULL` — **snapshot harga beli saat transaksi** (laba bulan lalu tidak berubah bila harga beli diubah).
- `restocks`: `id, product_id FK, variant VARCHAR NULL, qty INT, unit_cost INT, supplier, note, restock_date DATE, finance_id FK NULL, created_by, created_at`.

### Aturan restock (`POST /api/admin/produk/{id}/restock`, 1 transaksi DB)
1. Tambah stok produk (atau stok varian ukuran yang dipilih).
2. Perbarui `products.cost_price` bila harga beli berubah.
3. Buat pengeluaran `finances` kategori **Pembelian Barang**, lini **sale**, nominal `qty × unit_cost`, `ref = restock_id`.
4. Catat audit (stok sebelum → sesudah, harga beli lama → baru).

Ubah stok lewat form Edit barang = **koreksi stok** (tanpa pengeluaran).

### Laporan modal
Data per produk (dipakai Dashboard tab Penjualan & Laporan): `harga beli rata-rata, harga jual rata-rata, unit terjual, total modal, total jual, laba, margin` — total sama persis dengan kartu Pemasukan/Modal/Laba. Produk tanpa harga beli diberi tanda *"harga beli belum diisi"* (modal dihitung 0).

---

## B.9 Laporan (P3)

**FE acuan:** `reports.js` (`R.*`, `salesByProduct`, `toSpec`), `admin/laporan.js`, ekspor di `ui.js` (`exportExcel`, `exportPDF` — sudah mendukung `sections`).

| Jenis | Isi |
|---|---|
| Laporan Rental | Booking sewa **+ laundry** dalam satu laporan; ringkasan pendapatan sewa & denda, laundry, jasa tenda & ongkir, refund (pengurang), total pendapatan Rental |
| Laporan Penjualan | **Satu laporan, 3 bagian berpembatas**: (1) Laba per produk, (2) Rincian per transaksi (harga jual, harga modal, laba, margin), (3) Restock barang. Hanya pesanan **sudah dibayar** yang dihitung |
| Laporan Keuangan | Uang masuk/keluar, laba per lini, laba bersih toko |
| Stok, Pengembalian, Kerusakan & Denda, Aktivitas Staff, Histori Login | seperti sebelumnya |

Endpoint: `GET /api/owner/laporan/{jenis}?from&to&order` → objek `{title, note, sum[], cols[], rows[], foot[]}` atau `{…, sections:[…]}` — **bentuk sama dengan `reports.js`** supaya FE tinggal menampilkan. Ekspor PDF/Excel boleh tetap di browser; bila dibuat di server (`ReportService`), PDF memakai A4 landscape dan judul bagian tidak boleh tertinggal sendirian di bawah halaman.

Rekap bulanan (`reports:monthly-archive`) wajib menyimpan `pemasukan, pengeluaran, laba, byLine` ke `monthly_archives.summary`.

---

## B.10 Pengaturan (`settings`) Baru (P2)

| Key | Default | Dipakai |
|---|---|---|
| `setupFee` / `pasangFee` / `bongkarFee` | 25000 / 15000 / 15000 | Tarif jasa tenda per tenda |
| `laundry` | 6 kategori, 15 item (price list mitra) | Harga laundry |
| `laundryDays` | 3 | Estimasi selesai |
| `laundryTerms` | 4 poin | Ketentuan di struk laundry |
| `receipt.paper` | 58 | Ukuran struk (58/80 mm) — sewa, jual, laundry |
| `instagram` | `@annapurnaadv` | Footer, kontak, struk |
| `financeCats.in` | + `Jasa Laundry`, `Jasa Tenda (Bongkar/Pasang)`, `Ongkir Antar Jemput` | Kategori keuangan |
| `cleanup.mode` | `approve` | Pembersihan data setelah rekap |
| `rentalTerms[0]` | menyebut layanan antar/jasa tenda | Ketentuan sewa |

Hanya **Owner** yang boleh mengubah; setiap perubahan dicatat di `activity_logs` (field: dari → ke). Endpoint: `GET /api/settings` (publik, tanpa data sensitif), `PATCH /api/owner/settings`.

---

## B.11 Kotak Keluar Email & Pembersihan Data (P3)

- Tabel `email_logs`: `id, kind (staff_invite|password_reset|monthly_report|…), to, subject, status (terkirim|gagal|antre), error, sent_at`. Endpoint `GET /api/owner/email-logs?page` (**10 per halaman**, terbaru di atas).
- Pembersihan setelah rekap (`ArchiveService`): hanya jalan bila rekap bulan tsb. sudah tersimpan. Mode `approve` (default, butuh persetujuan Owner), `auto`, `off`. Yang dihapus & yang selalu disimpan mengikuti daftar di halaman *Google Drive & Email* (sama dengan `DB.cleanupArchived()` di `data.js`). Endpoint: `GET /api/owner/pembersihan` (status + jumlah per jenis data), `POST /api/owner/pembersihan/{periode}` (jalankan), `POST …/tunda`.

---

## B.11a Asisten Trip — Aturan Tanya Jawab yang Diatur Owner (P3)

**FE acuan:** `DB.chatRules()`, `DB.chatMatch()`, `DB.chatRender()`, `DB.logChatMiss()` di `data.js`; `fromRule()` & `answer()` di `ai.js`; menu **Konfigurasi Sistem → Asisten Trip (Tanya jawab)** di `owner/konfigurasi.js`.

- Tanya jawab = **chatbot berbasis aturan JIKA–MAKA** (tidak memakai layanan AI luar). Rencanakan trip = **sistem rekomendasi berbasis pengetahuan** (tetap di kode).
- Aturan disimpan di `settings.chatRules` (array `{id, title, keys[], answer, action, priority: normal|tinggi, active, builtin}`) dan `settings.chatSpecial` (aktif/nonaktif aturan khusus berbasis data). Cukup disimpan lewat `PATCH /api/owner/settings` (B.10).
- Jawaban Owner berupa **teks**, bukan HTML. Server/FE wajib meng-escape lalu hanya mengizinkan `**tebal**`, daftar `- `, dan isian `{jam_buka}`, `{alamat}`, `{whatsapp}`, `{dp_persen}`, `{batas_kembali}`, `{denda}`, `{batas_bayar}`, `{nama_toko}`, `{instagram}`, `{link_*}`.
- Pertanyaan yang tidak cocok dengan aturan mana pun (ELSE) dicatat. Tabel baru `chat_misses (id, question_norm UNIQUE, question_text, count, first_at, last_at, dismissed_at)` + endpoint `POST /api/chat/miss` (publik, rate limit 30/menit per IP, maks. 200 karakter) dan `GET /api/owner/chat/misses`, `POST /api/owner/chat/misses/{id}/abaikan`.
- Urutan pemeriksaan: nomor nota → aturan prioritas tinggi → aturan khusus berbasis data → aturan prioritas normal (skor kata kunci, frasa ≥ 2 kata bernilai 2) → ELSE (ke admin + dicatat).
- Perubahan aturan dicatat di `activity_logs` (tipe `konfigurasi`).

## B.11b Pembaruan Frontend 15 Oktober 2026 (v18) yang Berdampak ke Backend

| Perubahan FE | Yang perlu diperhatikan backend |
|---|---|
| **Logout otomatis staff bawaan nonaktif** (`settings.idleLogoutMin = 0`; Owner bisa memilih 15/30/60/120/240 menit di Konfigurasi → Sesi Staff) | Jangan memaksa sesi staff berakhir karena tidak aktif. Atur `SESSION_LIFETIME` cukup panjang (mis. 10080 menit = 7 hari) dan `SESSION_EXPIRE_ON_CLOSE=false`. Bila Owner mengisi nilai > 0, server boleh menolak request staff yang `last_activity`-nya lebih lama dari nilai itu (opsional). Logout otomatis tetap dicatat di Histori Login. |
| **Dashboard admin "Pusat tindakan"** (Mendesak / Hari ini / Perlu dicek) dihitung di browser dari booking, laundry, jadwal antar-jemput, permintaan, servis unit, dan ulasan | Saat data pindah ke server, sediakan `GET /api/admin/dashboard/tugas` yang mengembalikan daftar `{tier, jenis, ref, judul, keterangan, tag, aksi[]}` dengan aturan tingkat yang sama (terlambat & DP menunggu ≥ 1 jam & laundry lewat estimasi & ulasan ≤ 2 bintang = mendesak; ambil/antar/jemput/kembali hari ini & laundry siap belum dikabari = hari ini; permintaan, servis, ulasan, jadwal besok = perlu dicek). Pakai scope `visibleToStaff` (B.4). |
| Laundry "siap diambil" yang belum dikabari muncul di Pusat tindakan | Pakai kolom `laundry_orders.notified_ready_at` (B.6); `NULL` = belum dikabari. |
| Ikon kategori laundry Matras diganti `fa-rug` | Bila `settings.laundry` disimpan di server, migrasikan ikon `fa-grip-lines` → `fa-rug`. |
| Ringkasan "Total yang harus dibayar" di Pesanan Saya = total sewa + total layanan | Endpoint detail pesanan customer sebaiknya mengembalikan `total_sewa`, `total_layanan`, `ongkir_ditetapkan`, `dibayar_sewa`, `dibayar_layanan`, `sisa` (rumus sama dengan nota, B.5). |

## B.12 Data yang Masih di `localStorage` (harus dipindah ke database)

| Key `annapurna:*` | Tabel tujuan |
|---|---|
| `users`, `session` | `users`, `sessions` (session Laravel) |
| `products`, `categories`, `packages` | `products`, `product_variants`, `categories`, `packages`, `package_items` |
| `bookings` | `bookings`, `booking_items`, `booking_services`, `service_payments`, `booking_returns`, `booking_changes`, `booking_extensions`, `refunds`, `booking_histories` |
| `sales` | `sales`, `sale_items` (+`unit_cost`) |
| `laundry` | `laundry_orders` dkk. |
| `restocks` | `restocks` |
| `expenses`, `incomes` | `finances` (+`line`) |
| `promos` | `promos` |
| `reviews` | `reviews`, `review_products` |
| `settings` | `settings` |
| `notifications` | `notifications` (Laravel database notifications) |
| `audit` | `activity_logs` (hash chain) |
| `outbox` | `email_logs` |
| `archives`, `cleanupReq` | `monthly_archives` |
| `chatMiss` | `chat_misses` |
| `customerMeta`, `customerArchive` | `customer_notes`, ringkasan pelanggan |
| `loginCode` | `login_codes` |
| `cart` | tetap di browser |
| `trip` (**sessionStorage**) | tetap di browser — tanggal sewa sengaja kosong setiap website dibuka lagi, direset setelah pesanan dibuat & saat logout |

---

## B.13 Scheduler (tambahan dari Bab 2.7)

| Command | Jadwal | Fungsi |
|---|---|---|
| `bookings:expire-unpaid` | tiap 15 menit | Batal otomatis + `cancel_auto` + notifikasi customer saja (B.4) — juga untuk `sales` |
| `deliveries:remind` | tiap hari 07.00 | Notifikasi staff antar/jemput hari ini & besok (B.5) |
| `laundry:overdue` | tiap hari 08.00 | Notifikasi staff laundry yang lewat estimasi selesai |
| `rentals:return-reminder` | tiap hari 08.00 | Seperti sebelumnya |
| `rentals:mark-overdue` | tiap hari 00.05 | Seperti sebelumnya |
| `reports:monthly-archive` | tgl 1 06.00 | Rekap + simpan laba per lini + kirim email (catat di `email_logs`) |

Jangan lupa cron server: `* * * * * php artisan schedule:run` dan `php artisan queue:work` (supervisor).

---

## B.14 Urutan Kerja yang Disarankan

1. **Minggu 1 — Keamanan akun (B.1, B.2):** API staff, middleware wajib ganti sandi, email SMTP + queue, `email_logs`.
2. **Minggu 2 — Fondasi transaksi (B.3, B.4):** `document_sequences`, `nota_no`, scope `visibleToStaff`, `bookings:expire-unpaid`.
3. **Minggu 3 — Keuangan & barang (B.7, B.8, B.10):** kolom `line`, `cost_price`, `unit_cost`, `restocks`, ringkasan keuangan.
4. **Minggu 4 — Layanan & laundry (B.5, B.6):** tabel & endpoint, scheduler pengingat.
5. **Minggu 5 — Laporan & arsip (B.9, B.11, B.13):** endpoint laporan, pembersihan data, cron.
6. **Terakhir:** ganti pemanggilan `DB.*` di FE menjadi `fetch()` ke endpoint di atas secara bertahap (mulai dari staff & keuangan), lalu uji ulang alur end-to-end.

## B.15 Skenario Uji Tambahan

| Kode | Skenario | Hasil yang diharapkan |
|---|---|---|
| T-B01 | Owner reset sandi staff | Sandi lama ditolak, sandi sementara diterima, staff dipaksa ganti sandi, email tercatat |
| T-B02 | Staff dinonaktifkan saat sedang login | Request berikutnya ditolak / diarahkan ke halaman masuk |
| T-B03 | Checkout tamu | Akun dibuat, session aktif, langsung ke halaman pembayaran tanpa ke halaman Masuk |
| T-B04 | Dua kasir membuat transaksi bersamaan | Nomor `RNTL`/`DRY` tidak ada yang sama |
| T-B05 | Booking tidak dibayar sampai batas waktu | Tidak pernah muncul di admin, customer melihat pesan batal otomatis, stok kembali |
| T-B06 | Admin tambah layanan antar + perbarui nota ongkir 60.000, bayar 25.000 | Nota customer: total keseluruhan = sewa + 85.000, sisa layanan 60.000; pemasukan jasa/ongkir di lini Rental |
| T-B07 | Pengeluaran kategori "Perawatan Alat" dikirim dengan `line=rent` | Tersimpan sebagai `umum`; pengeluaran Rental tetap Rp0 |
| T-B08 | Restock 48 gas @12.000 lalu terjual 5 @20.000 | Pengeluaran 576.000 (kas), laba penjualan = 100.000 − 60.000 = 40.000 |
| T-B09 | Laundry belum lunas ditandai diambil | Ditolak sampai pelunasan tercatat |
| T-B10 | Refund DP 15.000 | Pemasukan Rental berkurang 15.000, pengeluaran tidak bertambah |

---

# Bagian C — Kebutuhan Backend dari Revisi Mitra 21 Oktober 2026

Semua fitur di bawah sudah berjalan di frontend (data di `localStorage`, migrasi otomatis `migrateRev2110` di `data.js`). Saat dipindah ke server, pakai struktur berikut.

## C.1 Gambar item laundry & laundry "Lain-lain"
- `laundry_items`: tambah kolom `image_path VARCHAR(255) NULL`. Gambar bisa diganti **admin & owner** (bukan hanya owner) → endpoint `POST /api/admin/laundry-items/{id}/image` (multipart, maks. 8 MB, simpan versi 640×480 JPG).
- `settings.laundry_other` (JSON): `{ enabled, name, minPrice (default 5000), note, img }` — diubah owner di Konfigurasi → Laundry & Jasa Tenda.
- `laundry_order_items`: tambah `is_custom BOOLEAN DEFAULT 0`. Item "Lain-lain" menyimpan `name` & `price` hasil input manual staff, `laundry_item_id = NULL`.
- **Validasi server:** item custom wajib `name` ≥ 2 karakter dan `price ≥ settings.laundry_other.minPrice`.

## C.2 Penjualan tanpa data customer (pelanggan umum)
- Penjualan dari kasir boleh tanpa nama & no. WA. Frontend menyimpan `customer = { name: 'Pelanggan Umum', phone: '', walkIn: true }`.
- `sales`: `customer_name` & `customer_phone` jadi `NULL`-able, tambah `is_walk_in BOOLEAN DEFAULT 0`.
- Penjualan walk-in **tidak** dihitung di Data Pelanggan / arsip pelanggan.
- Sewa & laundry: nama + no. WA **tetap wajib** (validasi server).

## C.3 Foto barang keluar / kembali opsional
- Default `settings.forms.pickup.photo` dan `settings.forms.return.photo` = `opsional`. Owner tetap bisa mengubah ke `wajib` di Konfigurasi → Form & Field Staff.
- Kolom foto di `booking_out` / `booking_returns` → `NULL`-able. Server hanya mewajibkan foto bila setting = `wajib`.

## C.4 Varian 2 atribut (stok per kombinasi, harga sama)
- `product_variants` (lihat Bagian 3.1 no. 1): tambah `attribute_id_2 NULL`, `value_1 VARCHAR(40)`, `value_2 VARCHAR(40) NULL`, `name VARCHAR(90)` (= `value_1` atau `value_1 + ' / ' + value_2`, contoh `42 / Hitam`), `stock INT`.
- `products`: `variant_label`, `variant_label_2 NULL`, `variant_attribute_id`, `variant_attribute_id_2 NULL`.
- Unit fisik (`product_units.size`) & baris booking/penjualan (`size`) menyimpan **nama kombinasi** (`42 / Hitam`). Ketersediaan dihitung per kombinasi.
- Atribut baru bawaan: **Warna** (`at-warna`, varian stok, kategori fashion/footwear/tas). Owner bisa menambah nilai langsung dari form barang (tercatat di histori).
- Saat struktur varian berubah (1 → 2 atribut), unit lama dipindah ke kombinasi dengan `value_1` yang sama; server wajib menolak bila jumlah stok kombinasi < unit fisik aktif.

## C.5 Restock barang sewa
- Tabel `restocks` (sudah ada untuk barang jual): tambah `kind ENUM('sale','rent') DEFAULT 'sale'`, `unit_codes JSON NULL`, `note TEXT NULL`.
- Restock barang sewa: membuat N baris `product_units` baru (kode lanjutan, mis. `TND-4P-07`), `product_units.purchase_cost` diisi harga beli, `products.cost` diperbarui, dan otomatis membuat pengeluaran `Pembelian Barang` dengan **lini Rental** (`line = 'rent'`).
- Laporan Penjualan → bagian Restock hanya memuat `kind = 'sale'`.
- Endpoint: `POST /api/admin/products/{id}/restock` `{ size?, qty (1–200), cost, date, supplier?, note? }`.

## C.6 Identitas jaminan "Lainnya"
- `settings.id_types` (JSON array, default `["KTP","KTM","SIM","Kartu Pelajar"]`) diatur owner. Pilihan **Lainnya** selalu tersedia dan diketik manual (mis. Paspor, Kartu Pegawai).
- `bookings.id_type` & `booking_out.id_card` → `VARCHAR(40)` teks bebas (bukan ENUM). Validasi: wajib bila `forms.pickup.idCard = wajib`, panjang 2–40 karakter.
- Dipakai di kasir (sewa), catat barang keluar, dan checkout customer.

## C.7 Invoice penjualan & tombol Hubungi customer di detail booking
- Gambar invoice dibuat di frontend (canvas). Backend cukup menyediakan data invoice (`GET /api/sales/{id}/invoice`) dan token nota publik (lihat Share/`public_token`).
- Total tagihan invoice = total barang + ongkir antar (bila sudah dikonfirmasi admin); sudah dibayar = pembayaran barang + pembayaran ongkir.

## C.8 Template pesan WhatsApp
- Tabel `wa_templates` (`key VARCHAR(40) PK`, `body TEXT`, `updated_by`, `updated_at`), atau `settings.wa_templates` JSON. Kosong = pakai bawaan (`WA_TPL` di `data.js`).
- 12 kunci: `sale_nota`, `kasir_sale`, `kasir_rent`, `rent_booking`, `rent_reminder`, `rent_fine`, `svc_nota`, `ld_diterima`, `ld_dicuci`, `ld_siap`, `ld_selesai`, `ld_dibatalkan`.
- Kode pengganti: `{nama} {nama_depan} {no_nota} {tanggal} {rincian} {total} {dibayar} {sisa} {metode} {link_nota} {pengiriman} {tgl_sewa} {tgl_ambil} {tgl_kembali} {jam_kembali} {lama} {status} {terlambat} {denda} {total_bayar} {estimasi} {nama_toko} {alamat_toko} {jam_buka} {wa_toko}`.
- Hanya owner yang boleh mengubah template (audit `konfigurasi`). Staff mengedit isi pesan per pengiriman di jendela kirim (tidak disimpan sebagai template, hanya dicatat "dihubungi via WhatsApp" di riwayat transaksi).

## C.9 Link nota pendek (`/n/{token}`)
Saat ini link nota publik membawa **seluruh isi nota** di parameter `s` (ratusan karakter), karena data transaksi masih di browser staff. Frontend sudah siap memakai link pendek: `Share.short()` di `data.js` memanggil endpoint di bawah, dan otomatis kembali ke link panjang bila endpoint belum ada (404/405/offline), tanpa mencoba lagi di sesi itu.
- Tabel `nota_links`: `token CHAR(8) PK` (acak, huruf+angka, unik), `kind ENUM('rent','sale','laundry')`, `ref_id VARCHAR(30)`, `payload LONGTEXT` (isi `s` dari frontend; nanti diganti data langsung dari tabel transaksi), `created_by`, `created_at`, `expires_at NULL`. Index `(kind, ref_id)`.
- `POST /api/nota-link` (auth staff / pemilik pesanan) body `{ kind, id, payload }` → `{ data: { token, url } }`. Bila `(kind, ref_id)` sudah punya token, perbarui `payload` dan kembalikan token yang sama (link lama tetap berlaku).
- `GET /n/{token}` (publik, tanpa login) → render halaman `invoice` dengan data token (nomor HP disamarkan seperti `Share.snapshot`). Token tidak ditemukan → halaman "Nota tidak ditemukan".
- Rate limit (mis. 30/menit per IP) dan jangan tampilkan email, bukti bayar, atau foto identitas.

## C.10 Pengeluaran lini Rental
- Lini Rental sekarang **punya pengeluaran**: Laba Rental = pemasukan Rental − pengeluaran Rental.
- `expenses.line` boleh `rent` (form Keuangan sudah menyediakan pilihan Rental / Penjualan / Umum).
- Pengelompokan di dashboard (`rentOutKind` di `admin.js`): **restock** (kategori/keterangan memuat "Pembelian Barang"/"Restock"), **perawatan & perbaikan** (kategori Perawatan/Perbaikan/Servis/Cuci), sisanya **operasional & kebutuhan lain**.
- Perawatan & perbaikan alat (termasuk biaya dari menu Perawatan Unit) otomatis masuk lini Rental.
- Laporan/rekap bulanan (`byLine`) wajib menyimpan `rent.out` (sebelumnya dipaksa 0).

## C.11 Dashboard owner berdasarkan periode
Endpoint ringkasan (`GET /api/owner/summary`) perlu menerima `period=day|week|month` + `month=YYYY-MM`:
- `day` = hari ini vs kemarin;
- `week` = Senin–hari ini vs rentang yang sama minggu lalu;
- `month` = bulan terpilih vs bulan sebelumnya.

Isi: pemasukan, pengeluaran, laba per lini (`rent`, `sale`, `umum`), rincian pengeluaran Rental (C.10), dan jumlah transaksi.

## C.12 Restock kombinasi baru & daftar pilihan varian
- `POST /api/admin/products/{id}/restock` menerima `new_combo: { value_1, value_2? }`. Server membuat baris `product_variants` baru (stok 0) lalu menambah unit, dan menambahkan nilai baru ke `attributes.values` bila belum ada.
- Checkout dari halaman produk dapat berisi beberapa baris barang yang sama dengan `size` (kombinasi) berbeda dalam satu booking. Validasi ketersediaan dilakukan **per kombinasi** dan dikunci bersamaan (`lockForUpdate`) agar tidak ada stok ganda.

## C.13 Semua penambahan stok wajib tercatat di keuangan
- Penambahan unit dari menu **Unit fisik → Tambah unit** kini selalu lewat **Restock** (harga beli wajib) → pengeluaran lini Rental.
- Stok yang bertambah lewat **form Edit barang** atau **stok awal barang baru**: staff memilih "pembelian baru" (dicatat) atau "koreksi / stok lama" (tidak dicatat). Endpoint `POST /api/admin/products/{id}/purchase` `{ kind, lines:[{size,qty}], cost, supplier? }` → buat `restocks` + `expenses` (`category = Pembelian Barang`, `line = rent|sale`) **tanpa** mengubah stok lagi.
- Server wajib menolak perubahan stok naik lewat `PUT /products/{id}` tanpa salah satu pilihan di atas (`purchase` atau `correction: true` + alasan), agar tidak ada stok yang masuk tanpa jejak uang.

## C.14 Pencatatan ongkir (Konfigurasi → Keuangan & Ongkir)
- `settings.finance` = `{ saleShipLedger: false, saleShipLine: 'sale', rentShipLine: 'rent' }` (bawaan = ketentuan mitra).
- **Ongkir penjualan** = titipan untuk ekspedisi → **tidak** masuk pemasukan/laba (bawaan). Tetap disimpan di `sales.svc` untuk status bayar & invoice. Bila owner mengaktifkan `saleShipLedger`, ongkir masuk pemasukan lini `saleShipLine`.
- **Ongkir & jasa tenda sewa** (`bookings.svc`) = pemasukan lini `rentShipLine` (bawaan Rental).
- Endpoint ringkasan/laporan wajib memakai aturan ini agar angka sama dengan dashboard.

## C.15 Aturan durasi sewa (Konfigurasi → Aturan Rental)
- `settings.durMode` = `'aturan'` (bawaan) | `'termurah'`.
- `settings.durRules` = `{ "1":[1], "2":[3], "3":[3], "4":[5], "5":[5], "6":[5,1], "7":[5,3], "8":[5,3], "9":[5,3,1], "10":[5,5] }` (angka = blok tarif: 1 = per malam, 3 = perkegiatan, 5 = ekspedisi). Total blok ≥ lama sewa.
- Lebih dari 10 hari: `[5] + aturan(n − 5)` secara berulang (14 hari = 5+5+3+1).
- Harga = jumlah tarif blok. Bila barang tidak punya salah satu tarif yang diperlukan, atau mode `termurah`, pakai kombinasi tarif termurah (perilaku lama).
- **Server wajib menghitung ulang harga** dengan aturan yang sama saat booking dibuat (jangan percaya harga dari browser), dan menyimpan harga final di booking. Perubahan aturan hanya berlaku untuk booking baru.
- Batas pengembalian tetap sesuai tanggal yang dipilih customer, bukan jumlah hari paket.

## C.16 Jenis biaya → lini otomatis
- Kategori pengeluaran bawaan baru: Wifi / Internet, Listrik & Air, Gaji Staff, Sewa Tempat (Umum); Deterjen & Kebutuhan Laundry, Bensin Antar-Jemput Sewa, Kebutuhan Rental Lainnya (Rental); Kemasan Barang Jual (Penjualan).
- Lini dari kategori ditentukan `guessLine` (`admin/keuangan.js`); staff masih bisa mengubah lini manual. Server menyimpan `line` apa adanya dari form.

## C.17 Pelunasan sewa, diskon pelunasan & piutang (revisi mitra 23 Okt 2026)
- Booking: `settle_disc` JSON `{ amount, reason, by, at, stage: keluar|kembali|detail }`, **sekali per booking**, maks. sebesar sisa sewa. Rumus: `total = subtotal − promo − settle_disc.amount + fine`.
- Pembayaran (`booking_payments`): tambah `via` (Tunai/Transfer/QRIS + nama staff), `verified_by`, `proof_path NULL` (bukti transfer, opsional). Pelunasan masuk keuangan **saat dicatat staff** (sudah diverifikasi).
- Booking: `settle_later BOOLEAN` (sisa dibayar saat kembali), `piutang` JSON `{ at, amount, note, by }` bila barang sudah kembali tapi belum lunas. Kartu identitas tetap ditahan; piutang dihapus saat lunas.
- `settings.settleWhen` = `'keduanya'` (bawaan) | `'ambil'` (wajib lunas saat ambil). `settings.settleReasons` = daftar alasan diskon.
- Endpoint: `POST /api/admin/bookings/{id}/settle` `{ disc?: {amount|percent, reason}, pay?: {amount, via, proof?}, later?: bool, note? }`. Server wajib menolak diskon kedua dan diskon > sisa.
- Template WA baru `rent_due` (Tagih sisa pembayaran).

## C.18 DP kasir bisa diedit
- Kasir sewa (ambil nanti): nominal DP bebas antara `ceil(total × dpPercent%)` dan `total`. Server memvalidasi batas yang sama.

## C.19 Pengiriman penjualan & ongkir
- `sales.deliv`: `method` = `ekspedisi` | `kurir`. Ekspedisi: `exp` (J&T Express, JNE, SPX Express, AnterAja, GrabExpress, GoSend), `resi`. Kurir: `courier`, `courierPhone`. `recName`, `recPhone`, `address` diambil otomatis dari pesanan. `notifiedAt` = waktu customer dikabari via WA.
- Keuangan: ongkir penjualan **kurir toko** = pemasukan lini Penjualan (`settings.finance.saleShipKurir`, bawaan `true`); ongkir **ekspedisi** tidak dicatat (bawaan).
- Template WA baru `ship_exp` & `ship_kurir`.

## C.20 Lain-lain
- Paket tektok (`packages.tektok = true`) dikunci 1 malam: server memaksa `end = start + 1`.
- Paket BBQ memakai `ck-grill-m` (Grillpan Sedang/Standar), bukan `ck-grill-s`.
- Halaman publik baru `GET /ketentuan` (route `ketentuan`, `PageController@ketentuan`). Isi dari settings: `rentalTerms`, `cancelPolicy`, `tektokTerms`, `laundryTerms`, `durations`, `durRules`, `banks`, `dpPercent`.
- Rekening toko (`settings.banks`): BCA 0462165976, Mandiri 900.001593.150.5, BNI 0396885037, BRI 3120 0103 4920 532, semua a.n. Muhamad Nasikun. QRIS: `settings.qrisImg` = `assets/img/qris-annapurna.png` (Annapurna Adventure Shop, NMID ID1023290695809; gambar digambar ulang resolusi tinggi, isi kode diverifikasi sama dengan aslinya).

## C.21 Alasan & besaran diskon (Konfigurasi → Aturan Rental)
- `settings.discReasons` = `[{ name, pct }]` (pct kosong = diisi staff). Bawaan: Rating / ulasan Google Maps 10%, Promo toko, Pelanggan setia 5%, Kompensasi kendala barang. Pilihan "Lainnya…" (teks bebas) selalu ada.
- Dipakai di Kasir (jual / sewa / laundry), Catat barang keluar / kembali, dan Detail booking.
- Kasir menyimpan `discount: { code: <alasan>, reason, type: nominal|persen, value, amount }` (laundry: `discount` angka + `discountReason`). Diskon persen dihitung dari subtotal (kasir) atau harga sewa (pelunasan). Alasan wajib bila ada diskon.

## C.22 Pengiriman / pengantaran & ongkir dalam satu jendela (revisi 23 Okt)
- **Penjualan** (`Atur pengiriman & ongkir`): `sales.deliv` menyimpan `method`, `exp`/`resi` atau `courier`/`courierPhone`, `ongkir`, `shipDate`, `date`. Pembayaran ongkir disimpan di `sales.svc[]` (`kind: 'ongkir'`, `via`). Pencatatan ke keuangan mengikuti `settings.finance` (C.14/C.19).
- **Sewa** (`Atur pengantaran & ongkir`): `bookings.deliv.courier` & `courierPhone` (staff pengantar) + ongkir/jasa seperti sebelumnya. Ditampilkan di nota, invoice A4, struk, dan pesan WA.
- Nota publik: nomor HP **customer** disamarkan, nomor HP **staff pengantar** tidak (customer perlu menghubunginya).
- Label diskon di semua dokumen: `DB.discLabel(discount)` → "Diskon · <alasan> <n>%" atau "Promo <kode>". Laundry: `discountReason`.
- Status pesanan penjualan diantar: tampil "Siap Dikirim" → "Dalam Pengiriman" → "Sudah Tiba" (dari `deliv.ship`), tidak lagi bertabrakan.

## C.23 Pembatalan H-2: metode pengembalian DP (transfer / tunai) — 9 Nov 2026
**Alur**
1. Customer membatalkan booking (Pesanan → Batalkan). Bila DP sudah dibayar **dan** pembatalan ≥ H-`cancelDays`, customer **wajib** memilih metode pengembalian:
   - `transfer` → isi `refund_bank`, `refund_account_number` (6–30 digit), `refund_account_name`.
   - `tunai` → DP diambil di toko (alamat & jam buka dari settings).
2. Admin (Booking → Permintaan → tab **Pembatalan & Refund**) melihat metode + rekening (tombol **Salin** nomor rekening). Tunai: tombol **Kabari siap diambil** (template WA `refund_cash_ready`).
3. **Proses refund**: rekening, nama & jumlah bisa disalin; upload **foto bukti** (wajib untuk transfer, opsional untuk tunai); no. referensi transfer opsional. Simpan → jendela WhatsApp terbuka dengan foto bukti + pesan (`refund_tf` / `refund_cash`). Setelah dikirim, FE memanggil endpoint `notified`. Tombol **Kirim ulang bukti** tersedia setelah refund selesai.
4. Admin yang membatalkan booking (Batalkan booking) bisa langsung mengisi metode; boleh dikosongkan lalu dilengkapi saat Proses refund.

**Database** — migrasi `2026_11_09_000001_add_refund_method_to_refunds_table.php` (tabel `refunds`):
`method` ENUM(transfer,tunai) NULL, `bank_name` VARCHAR(60), `account_number` VARCHAR(30), `account_name` VARCHAR(100), `transfer_ref` VARCHAR(100), `proof_file` (disk `public`, folder `refunds/`), `requested_by` ENUM(customer,admin), `notified_at` TIMESTAMP. Kolom lama `bank_account` tetap diisi ringkasan "BANK NOMOR a.n. NAMA". Model `Refund` menambah atribut `proof_url`.

**Endpoint** (`{id}` = id angka / `booking_code` / `nota_no`)
| Method & URL | Siapa | Body |
|---|---|---|
| `POST /api/booking/{id}/batal` | customer login (pemilik booking) | `reason`, `refund_method`, `refund_bank`, `refund_account_number`, `refund_account_name` |
| `POST /api/admin/booking/{id}/batal` | admin/owner | `reason`, `dp_mode` (refund\|forfeit\|none), `refund_*` opsional |
| `POST /api/admin/permintaan/refund/{id}` | admin/owner | multipart: `amount`, `status` (selesai\|hangus\|tidak_perlu), `reason`, `refund_*`, `transfer_ref`, `proof_file` (jpg/png/webp ≤ 5 MB; wajib bila transfer diselesaikan) |
| `POST /api/admin/permintaan/refund/{id}/notified` | admin/owner | — (isi `notified_at`) |

- Controller baru `BookingCancelController` (customer & admin). Server menghitung ulang hak refund (`cancelDays`, `refundPercent`) — tidak percaya angka dari FE. Status yang bisa dibatalkan customer: `menunggu_pembayaran`, `menunggu_konfirmasi`, `dikonfirmasi` (selain itu 409).
- `PermintaanController@actionRefund` sekarang menerima **kode booking** (sebelumnya hanya `int`, sehingga panggilan dari FE yang mengirim `RNT-…` selalu gagal).
- FE tetap menyimpan data di perangkat lebih dulu; `Api.try` memakai data lokal bila route belum ada (404/405).
- Data FE: `booking.cancel.refund = { method, bank, account, holder }`, `booking.refunds[] = { at, amount, method, bank, account, holder, ref, proof (dataURL), by, waAt }`.
- Template WA baru (Konfigurasi → Template Pesan WhatsApp, grup Rental): `refund_tf`, `refund_cash_ready`, `refund_cash`. Variabel baru: `{jumlah_refund}`, `{rekening}`, `{ref_transfer}`, `{tgl_refund}`.

## C.24 Asisten Trip → chatbot AI (FE saja) — 9 Nov 2026
- Konfigurasi → **Asisten Trip (Tanya jawab AI)**: kolom kata kunci, label JIKA–MAKA, prioritas, deteksi bentrok, dan "Coba tanya" dihapus. Owner cukup mengisi **topik + jawaban** (+ tombol & aktif/nonaktif) sebagai basis pengetahuan chatbot.
- `settings.chatRules[]` = `{ id, title, answer, action, priority, active, builtin }`. Field `keys` milik aturan lama **tetap disimpan** (tidak ditampilkan) agar Asisten Trip di website masih jalan selama chatbot AI di server belum siap; topik baru tidak punya `keys`.
- **Untuk backend chatbot AI**: kirim topik aktif (`title` + `answer`, isian `{jam_buka}` dll. sudah diganti) sebagai konteks/system prompt; toggle `settings.chatSpecial` menentukan data toko (stok, harga, status pesanan) yang boleh dipakai. Pertanyaan yang tidak terjawab tetap direkam ke `POST /api/chat/miss`.

## C.25 Manajemen Staff: kata sandi dibuat Owner, hanya akun Admin / Staff — 9 Nov 2026
- **Tambah staff**: Owner mengisi `password` + `password_confirmation` sendiri (min. 8 karakter, wajib huruf & angka, tanpa spasi). Sistem **tidak lagi** membuat kata sandi sementara untuk staff baru; respons `POST /api/owner/staff` tidak lagi berisi `temp` / `temp_password`.
- `mustChangePw` (boolean, bawaan `true`): bila dicentang Owner, staff wajib mengganti kata sandi saat login pertama (`users.must_change_password`).
- **Role**: akun baru selalu `admin`. Validasi `role` hanya menerima `admin` (pesan: "Owner hanya bisa membuat akun Admin / Staff."). Pilihan Owner dihapus dari form tambah & edit; `PATCH /api/owner/staff/{id}` menolak perubahan role (422).
- **Email undangan** (`StaffAccountCreated`): kata sandi **tidak** dikirim lewat email (ditulis "Diberikan langsung oleh Owner"). Konstruktor: `new StaffAccountCreated($staff, $owner, ?string $temporaryPassword = null, bool $mustChange = true)`.
- **Atur ulang kata sandi** (tombol kunci) tetap memakai kata sandi sementara buatan sistem seperti sebelumnya.

## C.26 Form Catat barang keluar & Proses pengembalian diringkas (FE saja) — 9 Nov 2026
Tidak ada perubahan endpoint maupun isi payload `POST /api/admin/booking/{id}/pickup` dan `/return`.
- Barang keluar: pilihan "Kondisi barang saat keluar" dihapus dari form; `condition` selalu dikirim `Baik` (kondisi detail tercatat per unit, pengecualian lewat catatan). Unit dipilih otomatis dan hanya ditampilkan ringkas; daftar unit dibuka lewat "Ganti unit".
- Barang kembali: tanggal/jam otomatis = sekarang (bisa diubah). Mode bawaan "Semua kembali" (unit wajib cuci → `cuci`, lainnya → `siap`). Status per unit, biaya kerusakan, dan aturan kerusakan hanya muncul di mode "Ada yang rusak / hilang"; catatan wajib bila ada unit rusak/hilang.
- Isian opsional dari Form & Field (catatan, foto, field kustom tidak wajib) dilipat di "+ Catatan / foto"; isian wajib tetap tampil langsung.
- SOP tidak lagi memakai centang wajib; cukup tautan "Lihat SOP" di form (berlaku juga di Proses refund).

## C.27 Penyederhanaan alur + sambungan ke endpoint yang sudah ada — 10 Nov 2026
Tidak ada perubahan file backend di bagian ini. FE hanya memakai endpoint yang SUDAH ADA dengan benar.

**Sambungan baru dari FE (endpoint sudah ada)**
- `POST api/booking` & `POST api/sale`: FE kini menyimpan `data.booking.id` / `data.sale.id` sebagai `serverId`.
- `POST api/admin/booking/{serverId}/pickup` & `/return`: sebelumnya FE mengirim kode booking ke parameter `int $id` → selalu gagal. Sekarang memakai `serverId`. **`pay_now` dan `pay_fine` selalu 0** karena uang sudah dicatat lewat `/settle` (mencegah Payment tercatat dua kali).
- `POST api/pembayaran/upload`: FE menyimpan `payment.id` dari respons sebagai `serverPaymentId`; `bank_name` = rekening yang dipilih customer di halaman pembayaran (BCA/Mandiri/BNI/BRI/QRIS).
- `POST api/admin/pembayaran/{serverPaymentId}/verifikasi`: dipanggil saat admin menekan Verifikasi DP (booking) dan Verifikasi pembayaran (penjualan).
- Kasir: setelah `POST api/booking` berhasil, uang yang diterima di kasir dikirim SEKALI ke `POST api/admin/booking/{kode}/settle` (`payment_amount`, `payment_method: "Kasir · Tunai/Transfer/QRIS"`). Tercatat sebagai Payment tipe "Pelunasan" walau isinya DP / lunas.
- `payment_method` di `POST api/booking` sekarang `"Transfer / QRIS"` (rekening dipilih saat bayar).

**Belum bisa disambungkan (perlu dibuat di backend)**
1. **Tolak bukti bayar**: belum ada endpoint (mis. `POST api/admin/pembayaran/{id}/tolak` → payment `rejected`, booking kembali `menunggu_pembayaran`).
2. **Customer mengajukan perpanjangan / ganti barang**: belum ada endpoint pengajuan, jadi tabel `booking_extensions` / `booking_changes` tidak terisi dan `actionExtend` / `actionChange` (`int $id`) dipanggil FE dengan ID lokal (`EXT-…` / `CHG-…`) → gagal. Usul: `POST api/booking/{kode}/perpanjang` & `/ganti-barang` yang mengembalikan `id`, lalu FE memakai id itu.
3. **Login dengan kode verifikasi (OTP) & kata sandi untuk akun dari checkout tanpa login** — *(koreksi: catatan sebelumnya menyebut backend tidak membuat akun; itu keliru)*.
   Saat checkout tanpa login, FE memanggil `POST /daftar` dengan kata sandi acak yang tidak diketahui customer → backend membuat user & `Auth::login`. Jadi booking terhubung ke akun dan pembatalan customer berjalan selama sesi masih aktif. Yang BELUM ada:
   - `POST api/masuk/kode` `{ identifier }` (email / no. WA) → kirim kode 6 digit (berlaku 5 menit) via email/WA, balas `{ ok, dest }`.
   - `POST api/masuk/verifikasi` `{ identifier, code }` → bila cocok `Auth::login`, balas `{ ok, user }` (bentuk sama dengan respons `/masuk`).
   - `POST api/akun/buat-sandi` `{ password, password_confirmation }` untuk akun dari checkout (tanpa kata sandi lama), dan tandai akun itu (mis. kolom `needs_password`) saat `/daftar` dipanggil dari checkout.
   Saat ini ketiganya hanya disimulasikan di FE (kode ditampilkan di layar). Dipakai di: halaman Masuk (tab Kode verifikasi & Lupa kata sandi), jendela "Kamu sudah punya akun" di checkout, dan kartu "Buat kata sandi" di Pesanan Saya.
4. **Unit fisik saat pickup**: FE mengirim `unit_ids` berbentuk `{indeksBaris: [{pid, code}]}`, backend mengharapkan `{booking_item_id: product_unit_id}` → diabaikan (tidak error). Perlu disepakati format (mis. kirim kode unit).
5. **Diskon kasir**: `storeBooking` hanya menerima `promo_code`; diskon manual kasir (alasan + nominal) belum terkirim.

**Perubahan alur FE (tanpa efek ke backend)**
- Checkout & pembayaran di HP: tanpa menu bawah / Asisten Trip; bagian "Metode pembayaran" dihapus dari checkout; rekening dipilih di halaman pembayaran; kartu "buat kata sandi" pindah ke Pesanan Saya.
- Produk: kalender ketersediaan hanya informasi & dilipat; ketentuan lengkap + kebijakan pembatalan dilipat. Katalog: 12 barang + "Muat lebih banyak".
- Perpanjangan: tombol cepat +1/+2/+3 malam (alur pengajuan tetap).
- Admin: menu "Barang Keluar & Kembali" + "Perawatan unit" pindah jadi tab di Booking Rental (URL halaman tetap sama, `GET api/admin/pengembalian` tetap dipakai). Dashboard: "Jadwal hari ini" & "Booking terbaru" dihapus (sudah ada di Perlu tindakan & menu Booking), jadwal antar/jasa tenda 7 hari dilipat. Detail booking: satu tombol utama + menu "Lainnya". Tombol ongkir dobel dihapus.
- Kasir: perbaikan bug klik Simpan pertama hilang setelah mengisi "Uang diterima".

## C.28 Penyederhanaan lanjutan (FE saja) — 10 Nov 2026
- Kasir mode Laundry hanya menerima laundry baru; proses (mulai dicuci, siap, bayar, diambil) cukup di menu Laundry.
- **Perbaikan bug lama**: halaman admin Laundry kosong karena fungsi `inTab` tidak ada di `admin/laundry.js`.
- Keranjang & checkout menampilkan rincian tarif, mis. "6 malam = Ekspedisi (5 hari) Rp38.000 + 1 malam × Rp15.000" (`Rules.tierBreak`). Rumus harga TIDAK berubah.
- Pesanan Saya: satu status untuk customer (gabungan status booking + pembayaran). Data status tidak berubah.
- Konfigurasi: menu "Sesi Staff" dihapus dan logout otomatis tidak dipakai (`settings.idleLogoutMin` diabaikan). "Tampilan Beranda" tidak lagi punya pilihan mode/periode/jumlah; memakai nilai `homeBest` yang tersimpan (bawaan: gabungan, 90 hari, 6 barang, sembunyikan stok habis).
- Manajemen Staff: kartu "Sedang login" diganti "Belum ganti sandi awal".
- Catatan: login "Kode verifikasi" (OTP) di halaman Masuk/Checkout hanya ada di FE; backend belum punya endpoint OTP.

## C.29 Konfigurasi dikelompokkan, Form & Field ringkas, penjualan ambil di toko (FE saja) — 10 Nov 2026
- Konfigurasi Sistem: 16 bagian dikelompokkan jadi 5 menu (Barang · Sewa & pembayaran · Tampilan & dokumen · Komunikasi · Staff) dengan tab. Kunci `settings` dan tautan `?s=<bagian>` tidak berubah.
- Form & Field Staff versi ringkas: hanya Wajib / Opsional / Sembunyikan untuk isian bawaan; "tambah field" ditiadakan dan `forms.*.custom` disimpan kosong. "Kelengkapan sudah dicek bersama customer" jadi isian tetap (wajib) dan tetap tercatat di `out.extra` seperti sebelumnya, jadi data lama & baru formatnya sama.
- Penjualan ambil di toko: `diproses → siap_diambil → selesai` (tanpa `dikemas`). Pesanan yang dikirim tetap `diproses → dikemas → siap_diambil → selesai`. Status `dikemas` tetap ada.
- Logout otomatis staff tidak dipakai (dikonfirmasi tidak diperlukan).
- Proses refund (admin): bila pilihan metode customer tidak ada di perangkat admin, FE mengambilnya dari `GET api/admin/permintaan` (`data.refunds[]`: `method`, `bank_name`, `account_number`, `account_name`, `booking.booking_code`) lalu mengisi form otomatis. Endpoint ini sudah ada, tidak perlu diubah.

## C.30 Revisi lanjutan (FE saja, endpoint yang sudah ada dipakai) — 10 Nov 2026
- **Link nota pendek di semua pesan WhatsApp**: FE memakai `POST api/nota-link` → `/n/{token}` (sudah ada). Link pendek disimpan & dipakai ulang selama isi nota sama. Pemendek hanya dimatikan bila endpoint 404/405; gangguan sesaat (offline/timeout/419/5xx) tidak lagi mematikannya untuk seluruh sesi.
- **Jendela kirim WhatsApp** (laundry, kasir, penjualan, refund): satu tombol "Kirim ke …" (HP: bagikan gambar+pesan; komputer: gambar otomatis tersalin/terunduh lalu WhatsApp terbuka). Judul & tombol selalu terlihat; notifikasi kecil pindah ke bawah saat ada jendela terbuka (sebelumnya menutupi tombol X).
- **Sematkan di beranda** pindah dari form Data Barang ke Konfigurasi → Tampilan Beranda (maks. 3 = setengah dari 6). Tetap memakai field `featured` produk (backend: `products.is_featured`).
- **Atur ulang kata sandi staff** pindah ke jendela Edit staff (endpoint `reset-password` tetap sama).
- **Penjualan ambil di toko**: Cek pembayaran (bukti + nominal + rekening; Tolak / Sesuai) → Siap diambil (+ WhatsApp template `sale_ready`) → Serahkan barang (cocokkan pesanan; opsional WhatsApp `sale_thanks`). Penolakan bukti hanya di FE sampai ada endpoint tolak bukti (lihat C.27).
- **Data Barang**: hanya tata letak. Isian jarang dipakai dilipat; harga paket 3/5 hari kosong = otomatis (tetap disimpan 0 seperti sebelumnya). Harga beli/modal, harga jual, jendela "Stok awal" (pengeluaran) dan Restock **tidak diubah**.
- **Tambah atribut**: 3 pertanyaan (nama & pilihan, kategori, stok terpisah?). Atribut baru bertipe `pilihan`; `required` = `variant`. Atribut lama bertipe teks/angka tetap berlaku.
- **Tombol pengantaran** di daftar booking: satu tombol berlabel sesuai keadaan (Isi ongkir → Atur pengantar → Ubah pengantaran). Detail booking hanya menampilkan informasi layanan; "Ubah/Tambah layanan" ada di menu Lainnya.

## C.31 Data Barang: satu pintu stok & restock lebih ringkas (FE saja) — 10 Nov 2026
- **Stok di form Edit barang** (barang yang sudah ada) hanya ditampilkan. Stok berubah lewat:
  - **Restock** → fungsi lama `DB.restock` / `DB.restockRent` (pengeluaran "Pembelian Barang" + unit fisik baru) — **tidak diubah**.
  - **Koreksi stok** (barang jual / sewa tanpa unit): mengubah stok + catatan histori (alasan), **tanpa** pengeluaran. Barang sewa dengan unit fisik dikoreksi lewat jendela Unit (nonaktifkan / aktifkan unit).
  - Stok awal barang **baru** tetap lewat form + jendela "Stok awal: barang baru dibeli?" (tidak diubah).
- **Restock beberapa barang** (satu nota supplier): tiap baris memanggil fungsi restock yang sama → pengeluaran tetap dicatat **per barang** seperti restock satuan. Saat backend membuat endpoint barang/restock, cukup satu endpoint restock per barang.
- Jendela restock satuan: tanggal/supplier/catatan dilipat; pilihan ukuran jadi tombol berisi stok saat ini.
- Toolbar: satu menu "Restock ▾" (beberapa barang · satu barang · riwayat).
- Promo: aturan lain (deskripsi, periode, minimal, kuota, hari kerja, tampil di beranda) dilipat dengan ringkasan; field & sinkron `api/owner/promos` tidak berubah.
- Laundry (customer): daftar harga per kategori (bawaan kategori pertama), "Semua" tetap ada.

## C.32 Keranjang sewa/beli terpisah, perawatan unit lebih ringan, tampilan HP (FE saja) — 10 Nov 2026
- **Keranjang & checkout dipisah**: `keranjang?t=sewa|beli`, `checkout?t=sewa|beli`. Checkout sewa hanya mengirim `POST api/booking`, checkout beli hanya `POST api/sale` (endpoint tidak berubah). Setelah checkout, hanya keranjang jenis itu yang dikosongkan.
- **Perawatan unit** (tabel `product_units` di backend tetap dipakai, tidak ada yang dihapus):
  - Label status unit: Siap · Disewa · Dicuci · Diperbaiki · Nonaktif.
  - Wajib cuci bawaan hanya kategori **Tenda**; per barang bisa diatur `products.wash` (true = selalu dicuci, false = tidak, kosong = ikuti kategori). Sleeping Bag = true. **Backend perlu kolom/aturan yang sama** saat menentukan unit masuk antrean cuci.
  - Perawatan berkala bawaan **nonaktif** (`settings.serviceEvery = 0`); bisa dinyalakan Owner. Migrasi sekali jalan hanya mengganti nilai yang masih sama dengan bawaan lama.
  - Halaman Perawatan: tombol "Semua selesai dicuci".
  - Barang keluar: unit berstatus Dicuci boleh dipilih setelah staff mengonfirmasi sudah bersih (unit ditandai selesai dicuci dulu).
- **Tabel**: bawaan 20 baris per halaman (pilihan 20/30/50).
- **Data Barang**: tombol Unit di baris hanya muncul bila ada unit yang perlu perawatan; selain itu di menu ⋯.
- **HP**: daftar produk beranda & "Alat lain" di halaman produk digeser ke samping; Cara Sewa 2 kolom.

## C.33 Atur ulang kata sandi staff dibuat Owner + menu Keuangan dikelompokkan — 10 Nov 2026
- `POST api/owner/staff/{id}/reset-password` kini menerima `password` + `password_confirmation` (min. 8, huruf & angka, tanpa spasi), `mustChangePw` (bawaan true), `sendEmail` (bawaan false). Bila `password` dikirim: kata sandi itu yang dipakai, respons **tanpa** `temp`, dan email (opsional) **tidak** memuat kata sandi. Bila tidak dikirim: perilaku lama (kata sandi sementara acak + email) tetap. Rate limit & pengakhiran sesi tetap.
- `StaffPasswordReset` mail: konstruktor `($staff, $owner, ?string $temporaryPassword = null, bool $mustChange = true)`; view menampilkan "Diberikan langsung oleh Owner" bila tanpa kata sandi.
- File backend yang berubah di bagian ini: `StaffController.php` (resetPassword), `app/Mail/StaffPasswordReset.php`, `resources/views/emails/staff-password-reset.blade.php`.
- Menu samping Owner: "Catatan keuangan" & "Laporan" dalam satu grup "Keuangan" (halaman & URL tidak berubah).
- Setelah Owner membuat kata sandi staff (tambah staff / buat kata sandi baru), FE membuka WhatsApp ke nomor HP staff dengan template `staff_pw` (email, kata sandi, link masuk). Ini dari perangkat Owner; backend tidak mengirim apa pun dan tetap tidak menyimpan / mengembalikan kata sandi.

## C.34 Ganti kata sandi staff: pengingat, bukan paksaan (FE saja) — 10 Nov 2026
- Staff dengan `must_change_password = true` tidak lagi dikunci jendela wajib ganti (dulu tombolnya "Keluar" → logout). Sekarang muncul **pengingat** di atas halaman panel: "Ganti sekarang" (form ganti kata sandi, bisa ditutup) atau "Nanti saja" (disembunyikan sampai login berikutnya). Panel tetap bisa dipakai.
- Middleware `password.changed` tidak perlu diubah: middleware itu hanya menolak permintaan JSON ke grup `/admin` & `/owner` (halaman tetap terbuka) dan tidak dipasang di grup `api/admin` / `api/owner`. **Jangan** dipasang ke grup API, karena staff yang belum mengganti kata sandi akan terkunci.
- Centang Owner berganti nama jadi "Ingatkan staff untuk mengganti kata sandi ini" (field tetap `mustChangePw` → `must_change_password`). Setelah kata sandi diganti di `api/akun/ganti-sandi`, flag kembali false seperti biasa.

## C.35 Sambungan tambahan ke endpoint yang sudah ada — 10 Nov 2026
- **Restock** (satu barang & beberapa barang) kini memanggil `POST api/admin/products/{id}/restock` `{qty, unit_cost, kind: rent|sale, size, supplier, restock_date, note}` — satu panggilan per barang. Server mencatat stok/unit, pengeluaran "Pembelian Barang", dan riwayat restock. 404 (barang hanya ada di perangkat) diabaikan.
- **Konfigurasi**: semua bagian yang memakai `cfgSave` (Asisten AI, Perawatan & Stok, Form & Field, Tampilan Beranda, dll.) kini mengirim setiap key yang berubah ke `POST api/owner/konfigurasi {key, value, action, changes}`. Catatan: validasi `value => required` menolak array kosong (mis. `washCats: []`); pertimbangkan `present` agar nilai kosong bisa disimpan.

## C.36 Tampilan HP (FE saja, tidak ada perubahan backend) — 10 Nov 2026
- Beranda: hero = judul + pengantar + pencarian (tombol Sewa/Beli/Laundry & 4 keunggulan hanya di laptop); Cara Sewa jadi "jalur pendakian"; promo & etalase produk digeser ke samping; footer dilipat (Menu & Kontak). Tinggi ±10.700 → ±4.600 px.
- Kartu produk ringkas (2 per layar), seluruh kartu bisa ditekan untuk membuka detail; detail produk tanpa menu bawah (cukup bar Sewa/Beli).
- Menu bawah didesain ulang (dok hijau hutan, menu aktif emas + penanda puncak gunung); ruang menu/bar bawah dipindah ke dalam footer.
- Asisten Trip: lembar dari bawah dengan tombol X, latar gelap, tombol Kembali Android menutup jendela.
- Kasir: kategori satu baris, tanggal berdampingan, 12 barang + "Tampilkan lebih banyak", bar ringkasan transaksi, catatan penjelasan DP / lunas.
- Halaman admin: kartu angka & ringkasan 2 kolom; tabel 10 baris per halaman di HP (laptop 20).
- Laundry: langkah jadi jalur pendakian, keunggulan sejajar 3 kolom.
- Audit 27 halaman di lebar 390px: tidak ada yang melebar ke samping; teks minimal 11px; area sentuh ±36–40px.

## C.37 Refund tampil di invoice & nota (FE saja) — 10 Nov 2026
- Invoice → Riwayat pembayaran menampilkan baris refund (tanggal, "Refund DP · Transfer BCA ••7890" / "Tunai di toko", − nominal).
- Nota bergambar: cap "DIBATALKAN · DP DIKEMBALIKAN", baris "Dikembalikan" + tanggal & metode, "Total dikembalikan".
- Nomor rekening disamarkan (4 digit terakhir). Data diambil dari `booking.refunds` → lihat kontrak data di C.38.

## C.38 Penggabungan dengan commit Aji `0013c27` (booking dari database) — PERLU DIBACA SEBELUM MERGE
Branch `revisi-alur-fe` dikerjakan dari `a49a8fb`, sebelum commit `0013c27`. *(Catatan ini disusun dari pesan commit & daftar file `0013c27`, bukan dari isi kodenya — mohon dicek ulang nama controller/endpoint-nya.)* Saat `git pull` muncul 5 conflict: `PermintaanController.php`, `routes/web.php`, `config/app.php`, `public/assets/js/admin.js`, `public/assets/js/pages/pesanan.js` (auto-merge: `data.js`, `checkout.js`, `admin/booking.js` — tetap perlu dicek logikanya).

**Fitur yang dobel — saran: pakai versi `0013c27`, buang versi branch ini**
| Fitur | Versi `0013c27` (pakai) | Versi branch ini (buang) |
|---|---|---|
| Batal booking customer & admin (aturan H-n di server) | `OrderController` | `BookingCancelController.php` + 2 route `.../batal` |
| ID `RNT-…` ditolak endpoint int | diperbaiki di server | diakali di FE dengan `serverId` (boleh dibiarkan, tidak bentrok) |

**Yang hanya ada di branch ini — tetap dipakai, tapi perlu disambungkan ke versi `0013c27`**
1. Endpoint batal customer di `OrderController` perlu menerima & menyimpan pilihan refund customer: `refund_method` (`transfer`|`tunai`), `refund_bank`, `refund_account_number`, `refund_account_name` (kolom dari migrasi `2026_11_09_000001_add_refund_method_to_refunds_table.php`).
2. `PermintaanController@actionRefund` (versi branch ini) menerima kode booking + foto bukti + metode, dan `notifyRefund`. Gabungkan dengan perubahan refund-dicatat-pengeluaran di `0013c27` (jangan sampai pengeluaran tercatat dua kali).
3. Kata sandi staff dari Owner (`StaffController@store/resetPassword`, email tanpa kata sandi) — tidak bentrok dengan `0013c27`.
4. Tombol "Tolak bukti" penjualan & booking di FE: sambungkan ke endpoint tolak DP yang dibuat di `0013c27`.

**Kontrak data untuk `OrderPresenter` (supaya fitur FE tampil saat booking dibaca dari MySQL)**
- `refunds[]`: `{ at, amount, method, bank, account, holder, ref }` → baris refund di invoice/nota & isian otomatis Proses refund.
- `cancel`: `{ at, by: 'customer'|'admin', reason, refundable, refundStatus, refund: { method, bank, account, holder } }` → pesan pembatalan & jendela refund.
- `payments[]`: `{ at, amount, type: 'DP'|'Lunas'|'Pelunasan'|'Perpanjangan', via }`; `paymentStatus`: `unpaid|dp_verifying|dp_paid|lunas|refund_pending|refunded`.
- `out.extra[]` (barang keluar) memuat `{ label: 'Kelengkapan sudah dicek bersama customer', value: 'Ya', type: 'centang' }`.
- Produk: `featured` (↔ `products.is_featured`), `wash` (true/false/null, aturan cuci per barang — belum ada kolomnya).

## RINGKASAN UNTUK BACKEND — endpoint yang BELUM ada (FE sudah siap / tersimpan di browser saja)
| No | Fitur | Endpoint yang dibutuhkan | Catatan |
|---|---|---|---|
| 1 | **Data Barang** (paling besar) | tambah / edit barang, koreksi stok, status unit (cuci / perbaikan / aktif / nonaktif), sematkan (`is_featured`), aturan cuci (`wash`) | Restock **sudah** tersambung ke `products/{id}/restock` |
| 2 | Tolak bukti bayar **penjualan** | mis. `POST api/admin/sales/{id}/tolak` | Booking: pakai endpoint tolak DP dari `0013c27` |
| 3 | Pengajuan perpanjangan / ganti barang **dari customer** | `POST api/booking/{kode}/perpanjang`, `.../ganti` | Persetujuan admin sudah ada (`permintaan/extend|change/{id}/action`) |
| 4 | Login kode verifikasi (OTP) & buat kata sandi akun dari checkout | `api/masuk/kode`, `api/masuk/verifikasi`, `api/akun/buat-sandi` | Kontrak di C.27 |
| 5 | Format unit fisik saat barang keluar | sepakati format `unit_ids` di `/pickup` | C.27 |
| 6 | Diskon manual kasir | `storeBooking` menerima `discount_amount` + `discount_reason` | saat ini hanya `promo_code` |
| 7 | Google Drive & rekap otomatis | login Google, scheduler, upload, email, arsip/hapus data setelah upload berhasil | FE masih simulasi |
| 8 | Asisten Trip (chatbot AI) | `api/chat`, `api/ai/rencana` | FE punya cadangan lokal |
| 9 | Validasi `api/owner/konfigurasi` | ubah `value => required` jadi `present` | supaya daftar kosong (mis. `washCats: []`) bisa disimpan |

## File backend yang diubah di branch `revisi-alur-fe` (perlu review)
- Baru: `app/Http/Controllers/Annapurna/BookingCancelController.php` (dobel dengan `0013c27` → lihat C.38), `database/migrations/2026_11_09_000001_add_refund_method_to_refunds_table.php`
- Diubah: `PermintaanController.php`, `StaffController.php`, `app/Models/Refund.php`, `app/Mail/StaffAccountCreated.php`, `app/Mail/StaffPasswordReset.php`, `resources/views/emails/staff-account-created.blade.php`, `resources/views/emails/staff-password-reset.blade.php`, `routes/web.php`, `config/app.php` (hanya `ASSET_VERSION`)
- Setelah merge: `php artisan migrate` lalu `php artisan optimize:clear`.

## C.39 Hasil merge `revisi-alur-fe` + `0013c27` — 13 Nov 2026 (Aji)
Saran C.38 diikuti. Ringkasnya, untuk FE:

**Pembatalan** — `BookingCancelController` dihapus, fiturnya dipindah ke `OrderController`:
| Endpoint | Body |
|---|---|
| `POST /api/pesanan/{kode}/batal` (customer) | `reason`, `refund_method`, `refund_bank`, `refund_account_number`, `refund_account_name` |
| `POST /api/admin/booking/{kode}/batal` (admin) | `reason`, `dp_mode` (refund\|forfeit), `refund_*` opsional |
- `/api/booking/{id}/batal` **tidak ada lagi**; `pesanan.js` sudah memakai `/api/pesanan/{kode}/batal`.
- Customer yang batal ≥ H-`cancel_days` dengan DP wajib memilih metode (422 bila kosong). Nominal = uang masuk × `refund_percent` (setting server, snake_case).
- Semua aksi **simpan ke server dulu** (`srvBooking`). Ditolak server → tidak ada yang berubah di perangkat & jendela tetap terbuka.
- Respons booking (`OrderPresenter`) sekarang membawa `cancel.refund = {method, bank, account, holder}`, `cancel.by`, dan `refunds[] = {at, amount, method, bank, account, holder, ref, proof (URL), waAt}`. Admin di perangkat lain otomatis melihat rekening tujuan.

**Refund** — `actionRefund` = versi Dita (metode, rekening, foto bukti, `notifyRefund`) + penjagaan `0013c27`: booking harus dibatalkan, tidak bisa refund dua kali, nominal ≤ uang masuk, pengeluaran "Refund DP" dicatat **sekali**.

**Barang keluar / kembali** — dikirim ke server lewat `srvBooking` sebelum disimpan lokal (fetch lama setelah simpan dihapus).
- Pickup: `condition` selalu `Baik` (sesuai C.26), tanpa `pay_now`.
- Return: `pay_fine` = **denda yang dipotong dari jaminan** (`r.ded`), `payment_method: 'Potong jaminan'`. Sisa denda yang dibayar tunai tetap lewat `/settle`. Jadi denda tidak hilang dan tidak tercatat dua kali.

**Verifikasi DP booking** — pakai `POST /api/admin/booking/{kode}/verifikasi` (`terima`/`tolak`). `syncVerify` (per `serverPaymentId`) tetap dipakai untuk penjualan.

**Lain-lain**: file kosong `git` di root dihapus. `ASSET_VERSION` = `20261113.1`. Tes otomatis: `tests/Feature/RefundMethodTest.php` (7 tes) + 20 tes lama, semua lulus.


## C.40 Database dirapikan — 13 Nov 2026 (Aji)

**Wajib dijalankan setelah pull** (database lokal dibuat ulang; isinya data contoh):
```
php artisan migrate:fresh --seed
php artisan optimize:clear
```

**Migrasi**: 15 file tambal-sulam → 8 file, satu per bagian (akun, katalog, sewa, penjualan, laundry, pembayaran, keuangan, sistem). Penjelasan + ERD: `docs/DATABASE.md`.

**Yang berubah di tabel**
- `laundry_payments` dan `service_payments` **dihapus** → semua masuk `payments` (kolom baru `laundry_order_id`, `booking_service_id`, `payment_method`). `payment_type` tambah `Lunas` dan `Layanan`. Bentuk JSON pembayaran laundry ke FE tetap (`paid_at`, `amount`, `payment_type`, `payment_method`).
- `payments.payment_method` = Tunai / Transfer / QRIS; `bank_name` hanya untuk nama bank. Presenter `via` = bank, kalau kosong metode.
- `bookings.fine_amount` dihapus → denda hanya di `booking_returns.total_fine` (presenter `fine` membaca dari sana).
- `bookings.is_walk_in` & `sales.is_walk_in` dihapus → cukup `channel = offline`. Parameter `is_walk_in: true` dari kasir **tetap diterima** API.
- `refunds.bank_account` dihapus → `$refund->bank_account` sekarang dihitung dari bank + nomor + nama.
- `categories.active` → `is_active`. API `/api/kategori` tetap mengirim kunci `active` juga.

**Pengaturan Owner sekarang benar-benar dipakai server.** `Setting` menyimpan nama kunci dalam snake_case; `dpPercent`/`cancelDays`/`refundPercent`/`durRules` dari `konfigurasi.js` otomatis jadi `dp_percent`/`cancel_days`/… Sebelumnya tersimpan tapi tidak pernah dibaca. `value` boleh daftar kosong.

**Seeder**: katalog awal sekarang dari `database/seeders/data/katalog.json` (14 kategori, 91 produk dengan ID yang sama dengan `data.js`, 485 unit, 11 paket, 3 promo, pengaturan toko). `AnnapurnaSeeder` diganti `KatalogSeeder` + `ContohTransaksiSeeder`; `LaundrySeeder` ikut dipanggil.

**Tes**: `tests/Feature/DatabaseRapiTest.php` (4 tes) — total 31 tes lulus.

**Belum** (data yang masih hanya di browser, lihat daftar di laporan Aji): pengeluaran/pemasukan manual, notifikasi, catatan & blacklist pelanggan, katalog/promo/ulasan dari server, arsip bulanan.

## C.41 Data browser tersambung ke server — 13 Nov 2026 (Aji)

**Wajib setelah pull:** `php artisan migrate:fresh --seed` lalu `php artisan optimize:clear`. `ASSET_VERSION` = `20261113.2`.

**Cara kerjanya (penting untuk FE):**
- `/boot.js` dan `/boot-staff.js` dimuat layout tepat setelah `data.js` → memanggil `Ann.DB.applyServer(snap)`. Katalog, pengaturan, promo, ulasan, status pelanggan, keuangan manual, dan notifikasi di localStorage diganti dengan data server setiap kali halaman dibuka.
- `write()` di `data.js` sekarang otomatis mengirim **selisih** ke `POST /api/sync/{koleksi}` untuk: `products, categories, promos, reviews, expenses, incomes, customerMeta, settings, notifications`. Jadi **cukup panggil fungsi DB seperti biasa** (`DB.saveProduct`, `DB.savePromo`, `DB.saveFinance`, `DB.notify`, `DB.set('settings', …)`, …). Jangan tambahkan `fetch` sendiri untuk data ini.
- `fetch` lama di `promo.js`, `ulasan.js`, `saveConfig`, dan `cfgSave` sudah dihapus. Semuanya dulu gagal diam-diam karena mengirim ID lokal (`PR-…`, `REV-…`) ke endpoint yang meminta angka.
- ID baru diganti ID server otomatis: `PR-{id}`, `REV-{id}`, `N{id}`, dan kode `EXP-…`/`INC-…` bila bentrok.
- Unit fisik barang (`p.units`) **tetap lokal** dan tidak dikirim. Stok dikirim sebagai selisih (`_stockFrom`), supaya penjualan online yang dikurangi server tidak tertimpa.
- Gagal kirim → toast "Perubahan … belum tersimpan ke server", lalu dicoba lagi pada penyimpanan berikutnya.

**Perubahan server lain:**
- Pelanggan yang diblokir Owner ditolak `/api/booking` dan `/api/sale` (422, `field: customer_email`), dicocokkan lewat email **atau** nomor HP. Kasir (staff) tetap bisa melayani.
- Promo saat booking memakai aturan lengkap (periode, kuota, Senin–Kamis) dan menambah `used_count`.
- Penjualan kasir (`is_walk_in`) tidak lagi mengurangi stok di server, karena stok ikut sinkron dari kasir. Penjualan online tetap dikurangi server.
- Restock: kirim `expense_id` (sudah ditambahkan di `barang.js`) → pengeluaran & stok tidak tercatat dua kali.
- `/api/produk/{id}` tidak lagi mengirim harga modal ke publik.
- Katalog seeder = katalog `data.js` (6 kategori, 74 barang, 9 paket). Barang contoh lama `p1…p17` dihapus.

**Tabel baru/berubah:** `user_notifications`, `customer_flags`, `finances.source/voided_by/voided_at`, `reviews.product_ids/customer_email/customer_label/avatar/seen_at`, `products.deposit/min_stock/service_every/wash`, `packages.is_popular`.

**Tes:** `IntegrasiTampilanTest` (13) + uji lapisan sinkronisasi di Node (11) + uji Chrome menyeluruh (owner/admin/customer/pengunjung, 30+ halaman tanpa error JS). Total tes PHP: 44.

**Belum tersambung (backlog):** jejak audit (`audit` lokal vs `activity_logs`), kode login OTP (`loginCode`, masih dibuat di browser), arsip & pembersihan bulanan (`archives`, `cleanupReq`, `customerArchive`), kotak keluar email (`outbox`), daftar penjualan untuk admin, unit fisik per barang, permintaan perpanjangan/ganti barang dari customer.


## C.42 Kode verifikasi lewat email (masuk dengan kode & lupa kata sandi) — 13 Nov 2026 (Aji)

**Setelah pull:** cukup `php artisan migrate` (tabel baru `login_codes`, tidak menghapus data).

**Dulu:** kode 6 digit dibuat di browser dan **ditampilkan di layar** ("Kode: 123456"). Siapa pun bisa masuk sebagai siapa pun, dan sesinya hanya ada di browser (server tidak menganggap login).

**Sekarang:**
- Server membuat kode, menyimpannya teracak, dan mengirimnya ke **email akun** (Gmail toko). Kode tidak pernah dikirim ke browser.
- Berlaku 10 menit, sekali pakai, hangus setelah 5x salah. Kirim ulang paling cepat 60 detik, maksimal 5 kode/jam per akun, dan endpoint dibatasi 10 permintaan/menit per IP.
- Isian boleh email **atau** nomor WhatsApp. Kode tetap dikirim ke email akun. Pengiriman lewat WhatsApp belum ada (butuh layanan gateway).
- *Masuk dengan kode*: khusus customer, hasilnya sesi Laravel asli. *Lupa kata sandi*: customer & Owner. Admin diminta menghubungi Owner. Setelah kata sandi diganti, semua sesi lama akun itu dikeluarkan lalu langsung masuk.
- Akun kasir tanpa email asli (`…@annapurna.local`) → pesan "hubungi toko lewat WhatsApp".

**Endpoint:** `POST /api/kode/kirim {identifier, purpose: login|reset}`, `POST /api/kode/cek {identifier, purpose, code}`, `POST /api/kode/sandi-baru {password, password_confirmation}`.
**FE:** `Api.code.send / check / newPassword / field / countdown` di `api.js`; dipakai `masuk.js` (lupa kata sandi, masuk dengan kode) dan `checkout.js` ("Kamu sudah punya akun"). `DB.sendLoginCode` / `DB.verifyLoginCode` dihapus.

**Mengaktifkan Gmail** (di `.env` masing-masing, jangan di-commit):
```
MAIL_MAILER=smtp
MAIL_SCHEME=smtp
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USERNAME=annapurnaadv@gmail.com
MAIL_PASSWORD="xxxx xxxx xxxx xxxx"   # App Password 16 huruf
MAIL_FROM_ADDRESS="annapurnaadv@gmail.com"
MAIL_FROM_NAME="Annapurna Adventure"
```
Selama `MAIL_MAILER=log`, email tidak dikirim. Isinya (termasuk kode) ada di `storage/logs/laravel.log`, cukup untuk mencoba di laptop.

**Catatan:** email staff (akun baru / reset oleh Owner) memakai antrean. Dengan `QUEUE_CONNECTION=database` email itu baru terkirim kalau `php artisan queue:work` dijalankan. Untuk laptop, pakai `QUEUE_CONNECTION=sync`.

**Tes:** `VerifikasiKodeTest` (6) + uji Chrome (lupa kata sandi → kata sandi baru → masuk; masuk dengan kode). Total 50 tes PHP lulus.


## C.43 Masuk / daftar dengan Google — 13 Nov 2026 (Aji)

**Setelah pull:** `composer install` (paket baru `laravel/socialite`) lalu `php artisan migrate` (kolom `users.google_id`, `users.password_set`).

- Tombol **"Masuk dengan Google"** (halaman masuk), **"Daftar dengan Google"** (halaman daftar), dan pilihan Google di pop-up checkout "Kamu sudah punya akun". Tombol hanya tampil bila `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` diisi di `.env`.
- Email belum terdaftar → akun customer dibuat otomatis (tanpa kata sandi, `password_set = false`). Email sudah terdaftar → masuk ke akun itu dan akun Google disambungkan (`google_id`). Akun nonaktif ditolak. Email Google yang belum terverifikasi ditolak.
- Lupa kata sandi untuk pengguna Gmail: masuk dengan Google, lalu buat kata sandi baru di **Profil**. Akun tanpa kata sandi tidak diminta "kata sandi lama"; sesi FE membawa `hasPassword`.
- Tombol "Masuk dengan kode" & kode lupa sandi lewat email hanya tampil bila `MAIL_MAILER` bukan `log`. Kalau email belum dipasang, "Lupa kata sandi" menawarkan Google atau WhatsApp admin.
- `next` setelah masuk hanya boleh alamat di website ini (alamat luar seperti `//situs-lain` diabaikan).

**Rute:** `GET /auth/google`, `GET /auth/google/callback` (`GoogleAuthController`). **Tes:** `GoogleLoginTest` (7). Total 57 tes lulus.


## C.44 Perbaikan menyeluruh — 15 Nov 2026 (Aji)

**Setelah pull:** `composer install`, `php artisan migrate` (2 migrasi baru, tidak menghapus data), `php artisan optimize:clear`. `ASSET_VERSION` = `20261115.1`.

**Penjualan untuk admin dari server.** `GET /api/admin/sales`. `Admin.init` memanggil `Admin.syncOrders()` (booking + penjualan) di setiap halaman panel, lalu mengirim event `ann:orders`. Halaman yang punya `draw()` menggambar ulang otomatis. Halaman panel baru cukup menambah `document.addEventListener('ann:orders', draw)`.

**Perpanjangan & ganti barang sampai ke server.**
- Customer: `POST /api/pesanan/{id}/perpanjang {to_date, reason}`, `POST /api/pesanan/{id}/ganti {from_id, to_id, to_size, qty, reason}`.
- Admin di toko (langsung disetujui): `POST /api/admin/booking/{id}/perpanjang {to_date, is_paid}`, `POST /api/admin/booking/{id}/ganti {from_id, to_id, to_size, qty, note, paid_now}`.
- Setujui/tolak: `api/admin/permintaan/{extend|change}/{id}/action`, jawabannya membawa booking terbaru (`data`).
- Biaya selalu dihitung server (tarif paket dihitung sekali). `b.extensions` / `b.changes` sekarang datang dari server dengan id angka.
- `fromServer` memakai barang dari server bila isinya berbeda dengan lokal (mis. diganti di perangkat lain).

**Unit fisik tersimpan di server.** `product_units` + `out_ref`, `care`, `care_info`, `history`, status `terjual`. Unit ikut sinkron barang (`p.units` dikirim lewat `api/sync/products`) dan dimuat di `boot-staff.js`. Barang keluar/kembali mencatat unit di server. Unit yang sedang keluar ditolak untuk booking lain.

**Histori aktivitas.** `DB.audit` dari tampilan → `activity_logs` (`api/sync/audit`, kolom `client_ref` mencegah dobel). Histori Owner membaca `GET /api/owner/aktivitas`.
- Dua bug lama diperbaiki di `ActivityLog`: (1) `firstBrokenId` membaca `$log->changes` = properti internal Eloquent, sehingga catatan berisi rincian selalu dianggap rusak; (2) kolom JSON MySQL mengurutkan ulang kunci, sehingga hash tidak cocok. Sekarang kunci diurutkan sebelum di-hash.

**Pembersihan bulanan** tidak lagi menghapus booking/penjualan/keuangan dari server (disimpan permanen untuk pembukuan). Yang dibersihkan hanya sisa data yang memang cuma ada di browser.

**Lain-lain:** email staff dikirim langsung (tanpa antrean). Seeder di server online tidak memakai kata sandi demo (lihat `docs/DEPLOY.md`). Halaman Integrasi diberi label **Mode simulasi** (Google Drive & email rekap belum sungguhan).

**Tes:** `PermintaanPesananTest` (6), `UnitFisikTest` (2), `AktivitasTest` (3), uji Node 12. Total PHP 68 lulus.


## C.45 Google Drive sungguhan — 15 Nov 2026 (Aji)

**Setelah pull:** `php artisan migrate` (tabel baru `drive_connections`, `report_archives`), `php artisan optimize:clear`. `ASSET_VERSION` = `20261115.2`.

- Label "Mode simulasi" dihapus. Owner menekan **Hubungkan** → `GET /owner/integrasi/google/hubungkan` → izin Google `drive.file` (callback tetap `/auth/google/callback`, diteruskan ke `RekapController::finishConnect` lewat session `google_purpose=drive`). Refresh token disimpan terenkripsi.
- Rekap: browser membuat 8 PDF (`UI.exportPDF(spec, { blob: true })`) → `POST /api/admin/rekap` (multipart `period`, `auto`, `summary`, `files[rental|penjualan|keuangan|stok|pengembalian|denda|aktivitas|login]`; lihat C.70). Server membuat folder `folder utama / TAHUN yyyy / REKAP LAPORAN BULAN …`, mengunggah (file bernama sama diganti), menyimpan `report_archives`, mengirim `MonthlyReportMail` bila MAIL_MAILER bukan `log` (`mailStatus`: terkirim | gagal | nonaktif).
- `Reports.generateMonthly(period)` sekarang **async** dan mengembalikan `{ ok, a }` atau `{ ok: false, msg, reconnect }`.
- Status dari server lewat `BootController::userData()`: `DB.driveInfo()` (owner: enabled, connected, email, rootUrl, mailOn), `DB.archives()` (dari server), `DB.rekapDue()` (bulan yang rekap otomatisnya jatuh tempo; dijalankan `Reports.autoMonthly()` di perangkat staff mana pun).
- `integration.driveConnected` / `driveAccount` selalu diisi server; nilai dari tampilan diabaikan.
- `DELETE /api/owner/drive` memutuskan & mencabut izin di akun Google.
- Scheduler `rekap:ingatkan` 10.00 WIB: notifikasi Owner bila rekap belum dibuat.
- Tes: `GoogleDriveRekapTest` (10). Total PHP 78 lulus.
- Verifikasi kode lewat WhatsApp **tidak** dibuat (keputusan Owner).

## C.46 Data contoh browser tidak masuk laporan — 15 Nov 2026 (Aji)

- **Laundry:** `Admin.syncOrders()` sekarang juga memuat semua laundry server (`GET api/admin/laundry?tab=semua`) dan membuang laundry lokal yang tidak ada di server (contoh `DRY-1001…`). Sebelumnya pemasukan laundry contoh ikut terhitung di Keuangan.
- **Kasir laundry:** setelah server menjawab, catatan sementara (`DRY-1004`) diganti kode server (`DRY-20261115-0001`) lewat `DB.saveLaundry(o, idLama)`. Sebelumnya tersimpan dua kali → pemasukan laundry dobel.
- **Rekap PDF Aktivitas & Histori Login** memakai `GET /api/admin/rekap/{period}/aktivitas` (Owner: bulan mana pun; Admin: hanya bulan yang rekap otomatisnya jatuh tempo), bukan histori di browser.
- `ASSET_VERSION` = `20261115.3`. Tes PHP 79 lulus.

## C.47 Mulai dari 0 — 15 Nov 2026 (Aji)

- **Browser tidak lagi membuat data contoh** (booking, penjualan, laundry, keuangan, histori, email, notifikasi, status pelanggan). `VERSION` data.js = `ann-v20`, jadi browser lama otomatis dibersihkan sekali. Fungsi `seedBookings()` dll. tetap ada tapi tidak dipakai.
- **`php artisan data:kosongkan`** mengosongkan transaksi & histori uji di database (katalog, unit, paket, pengaturan, akun, koneksi Google Drive tetap). Ditolak di server online kecuali `--paksa`.
- Dita: setelah pull, jalankan `php artisan data:kosongkan` bila ingin database laptop juga mulai dari 0.
- `ASSET_VERSION` = `20261115.4`. Tes PHP 81 lulus.

## C.48 Asisten Trip memakai Gemini — 15 Nov 2026 (Aji)

- **Server:** `POST /api/chat` dan `POST /api/ai/rencana` (`AsistenController`, klien `App\Support\Gemini`). Kunci di `.env`: `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-2.5-flash`), `GEMINI_DAILY_LIMIT` (default 1000 panggilan/hari). Batas 15 pertanyaan/menit per pengunjung.
- Gemini menerima: info toko & katalog + harga dari MySQL, topik aktif Konfigurasi → Asisten Trip (dikirim tampilan sebagai `pengetahuan[]`), konteks halaman/keranjang **tanpa data pribadi**. Jawaban selalu JSON `{teks, aksi[], saran[], wa, handoff}`.
- **Hibrida (ai.js):** status pesanan, stok, ukuran, harga per durasi, cek keranjang, rencana trip, dan topik prioritas tinggi tetap dijawab sistem. Topik umum, sapaan, dan pertanyaan di luar topik → Gemini. Gagal/kuota habis/tanpa kunci (503/429/502) → jawaban berbasis aturan seperti sebelumnya.
- Rencanakan Trip: Gemini hanya memahami cerita (orang, malam, jenis, tempat, alat yang sudah punya); daftar alat & biaya tetap dihitung `recommend()`.
- Pertanyaan yang Gemini tidak tahu (`tidak_tahu`) dicatat ke `chat_misses`. Konfigurasi Owner sekarang menampilkan pertanyaan belum terjawab **dari semua customer** (`GET api/owner/chat/misses`).
- Tes: `AsistenGeminiTest` (6). Total PHP 87 lulus. `ASSET_VERSION` = `20261115.5`.
- (C.48 lanjutan) Gemini juga menerima **promo aktif** dari database. Pertanyaan saran/izin/diskon soal trip ("tips camping saat hujan?") dicoba ke Gemini dulu; daftar alat jadi cadangan. `ASSET_VERSION` = `20261115.6`.


## C.49 Persiapan hosting — 15 Nov 2026 (Aji)

- Panel **Setel ulang data demo** (Pengaturan) hanya tampil saat `APP_ENV=local`.
- Pencatatan pertanyaan chatbot memakai alamat relatif (aman bila website di subfolder).
- `SEED_OWNER_PASSWORD` / `SEED_ADMIN_PASSWORD` dibaca lewat `config('app.seed_passwords')`, jadi tetap terbaca setelah `config:cache`. `ASSET_VERSION` = `20261115.7`.

## C.50 Gabung kerja Dita dengan versi terbaru — 23 Nov 2026 (Aji)

- Commit Dita (`b68a152`, `2645aba`) dibuat dari salinan lama, jadi beberapa fitur sempat hilang. Sudah digabung ulang: semua fitur baru Dita tetap ada (paket tektok + sinkron `api/sync/packages`, Data Barang, restock per batch `expense_total`, hero per halaman, akun demo dihapus dari halaman masuk), dan fitur yang sempat hilang kembali (unit fisik ikut tersinkron, sinkron audit, rekap Google Drive, `syncLaundryAll`, Gemini hibrida, `ann-v20` tanpa data demo).
- Gambar baru dikecilkan (total ±22 MB → ±4,5 MB, lebar maks 2400 px, kualitas 82).
- Tes baru: `PaketSewaTest` (2). Total PHP 89 lulus, JS 12 lulus. `ASSET_VERSION` = `20261123.1`.
- **Untuk tim:** selalu `git pull` sebelum mulai mengedit, dan jangan menyalin folder/file dari salinan lama ke repo.

## C.51 Akun dari checkout & header keamanan — 23 Nov 2026 (Aji)

- **Akun dari checkout tanpa daftar** sekarang dibuat server tanpa kata sandi yang diketahui (`auto_created=true` → `password_set=false`). Customer bisa membuat kata sandi lewat kartu di **Pesanan Saya** (tersimpan ke server, tanpa kata sandi lama), lewat **Lupa kata sandi** (kode email), atau masuk dengan Google. Bila mencoba masuk dengan kata sandi sebelum membuatnya, muncul petunjuk yang jelas. Sebelumnya akun ini memakai kata sandi acak yang tidak diketahui siapa pun.
- **Open redirect ditutup:** `?next=` hanya boleh halaman di website ini (`AuthPayload::safeNext`, `UI.safeNext`). `https://…`, `//…`, `\…`, `javascript:` diabaikan.
- **Header keamanan** (`App\Http\Middleware\SecurityHeaders`, temuan OWASP ZAP): Content-Security-Policy dengan **nonce** per permintaan (tanpa `unsafe-inline` untuk skrip), `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` (kamera tetap boleh untuk scan QR), HSTS saat https, `X-Powered-By` dan cookie `XSRF-TOKEN` (tanpa HttpOnly, tidak dipakai tampilan) tidak dikirim. Skrip di jendela cetak struk ikut memakai nonce. File statis diberi header lewat `public/.htaccess`.
- **ATURAN UNTUK TIM (wajib):**
  - Skrip inline di Blade harus ditulis `<script nonce="{{ $cspNonce ?? '' }}">`. `<script>` tanpa nonce **tidak dijalankan** browser.
  - Jangan memakai `onclick="…"`, `onchange="…"`, dsb. (di Blade maupun di string HTML dari JS). Pakai `addEventListener`, atau atribut `data-print` (cetak) / `data-after-close="units:ID"`.
  - Jangan memuat skrip/CSS/font dari CDN; simpan di `public/assets/vendor/`. Gambar dari situs luar juga diblokir (`img-src 'self' data: blob:`).
  - Cek error di Console browser (F12) setelah mengubah tampilan: pesan "Refused to … Content Security Policy" berarti aturan di atas dilanggar.
- Tes baru: `AkunCheckoutTest` (5), `HeaderKeamananTest` (5). Total PHP 99 lulus, JS 12 lulus. Semua halaman publik/admin/owner dicek di Chrome: tanpa pelanggaran CSP; ekspor Excel/PDF, cetak, peta, serta tombol Unit fisik/Restock di Data Barang berfungsi. `ASSET_VERSION` = `20261123.2`.

## C.52 Halaman Kebijakan Privasi — 23 Nov 2026 (Aji)

- Halaman baru **`/privasi`** (`resources/views/annapurna/pages/privasi.blade.php`), tautannya ada di footer. Dibutuhkan Google Cloud (**Branding → Privacy policy link**) sebelum aplikasi login Google bisa di-**Publish**.
- Isinya mengikuti data yang benar-benar disimpan website: akun, pesanan (termasuk jenis kartu identitas jaminan & bukti transfer), login Google, Google Drive toko, Gemini (tanpa data pribadi). Bila menambah fitur yang menyimpan data pribadi baru, perbarui halaman ini dan tanggal berlakunya.
- `ASSET_VERSION` = `20261123.3`. PHP 100 tes lulus.

## C.53 Pesanan beli tidak tampil di dashboard admin; checkout gagal diam-diam — 23 Nov 2026 (Aji)

- **Dashboard admin, tab Penjualan:** tab ini digambar sebelum data pesanan dari server selesai dimuat, lalu tidak pernah digambar ulang (event `ann:orders` hanya memanggil `draw()` tab Sewa). Akibatnya pesanan beli baru tidak tampil sampai halaman dimuat ulang. Sekarang `ann:orders` menggambar ulang semua tab + badge (`dashboard.js`). Ditemukan saat uji di hosting: pesanan `ORD-20261123-0001` sudah ada di database server tapi tidak terlihat oleh admin.
- **Checkout:** `api/booking` / `api/sale` dulu memakai `Api.try` dengan cadangan lokal, dan hasil yang gagal (422/500/koneksi putus) diabaikan; pesanan tetap disimpan di browser customer sehingga tidak pernah sampai ke admin. Sekarang memakai `Api.post`; bila ditolak muncul jendela "Pesanan belum terkirim" + alasannya, keranjang tetap utuh, dan tidak ada pesanan yang disimpan hanya di browser.
- **Unggah bukti bayar** (`pembayaran.js`): bila gagal sampai ke server, muncul pesan error dan pesanan tidak ditandai "sudah dibayar".
- Diuji di Chrome: beli berhasil → halaman pembayaran; server menolak → tetap di checkout dengan pesan; admin di browser baru langsung melihat badge & pesanan di tab Penjualan. `ASSET_VERSION` = `20261123.4`.

## C.54 Pesanan baru muncul di panel admin tanpa refresh — 23 Nov 2026 (Aji)

- Endpoint baru **`GET api/admin/denyut`** (`OrderController::adminPulse`, staf saja): tanda perubahan (jumlah baris + `updated_at` terakhir) tabel bookings, sales, laundry_orders, payments, booking_extensions, booking_changes, refunds, booking_returns. Ringan: satu query agregat per tabel.
- `admin.js` (`startPulse`): cek tiap 20 detik saat tab dilihat, 60 detik saat tab di belakang, dan langsung saat tab dibuka lagi. Daftar pesanan lengkap hanya diambil ulang bila tanda berubah → event `ann:orders` → halaman & badge sidebar digambar ulang + toast "Pesanan baru masuk: …". Judul tab diberi angka `(n)` bila pesanan masuk saat tab tidak dilihat. Pembaruan ditunda selama ada jendela (modal) terbuka.
- Pesanan online baru tampil untuk staf setelah customer mengunggah bukti bayar (aturan lama `hiddenFromStaff`).
- Tes: `DenyutPesananTest`. Uji dua browser: pesanan muncul di dashboard admin ±19 detik setelah customer mengunggah bukti, tanpa refresh. `ASSET_VERSION` = `20261123.5`.

## C.55 Status pesanan beli disimpan di server; stok online tidak terhitung dua kali — 23 Nov 2026 (Aji)

- **Masalah:** aksi admin untuk pesanan beli (verifikasi tanpa bukti, tolak bukti, dikemas, siap diambil, selesai, batalkan) hanya tersimpan di browser admin. Customer tetap melihat "menunggu dicek admin" walau notifikasinya "dibatalkan", dan status di layar admin bisa kembali ke status lama setelah data server dimuat ulang.
- **Endpoint baru `POST api/admin/sale/{id}/status`** (`OrderController::adminSaleStatus`) `{ status: lunas | tolak_bukti | dikemas | siap_diambil | selesai | dibatalkan, reason?, payment_method? }`:
  - `lunas`: verifikasi bukti yang menunggu, atau catat pembayaran tanpa bukti (`PaymentService::verify`, pemasukan sekali).
  - `tolak_bukti`: bukti → rejected, pesanan kembali menunggu pembayaran dengan batas waktu baru.
  - Status maju saja (tidak bisa mundur), harus sudah lunas.
  - `dibatalkan`: stok pesanan online dikembalikan (`App\Support\SaleStock::restore`), bukti yang belum dicek ditolak, `payment_status` verifying → unpaid.
- `admin.js` (`srvSale`): semua aksi di atas dikirim ke server lebih dulu; perubahan lokal hanya bila server menerima, lalu data server digabung (`srvSaleMerge`).
- **Stok:** server mengurangi stok saat customer memesan; dulu tampilan admin mengurangi lagi saat verifikasi (lewat sinkron selisih stok) → stok berkurang dua kali, dan stok terakhir tidak bisa diverifikasi. Sekarang `DB.sellStock(..., { unitsOnly: true })` untuk pesanan online (unit fisik saja). Pembatalan otomatis karena tidak dibayar (`bookings:expire-unpaid`) juga mengembalikan stok.
- Notifikasi pembatalan membuka tab **Riwayat** (tempat pesanan batal tampil) dan menyertakan alasan.
- Tes: `StatusPenjualanTest` (5). PHP 106 lulus. Uji tampilan: verifikasi → siap diambil, batal → customer melihat "Dibatalkan", stok 6 → 5 (2 dibeli, 1 batal). `ASSET_VERSION` = `20261123.6`.

## C.56 Perbaikan Tahap 1 dari laporan uji menyeluruh — 24 Nov 2026 (Aji)

Laporan: `docs/Laporan-Uji-Menyeluruh-2026-11-23.md` (tidak di-commit; repo publik).

- **Laundry:** bayar / ubah status / batal / kabari siap kini server dulu (`ldPay`, `ldAdvance`, `ldNotify` di admin.js). Bayar dulu error karena `o.history` kosong & `S.method` tidak ada. Pemetaan server → tampilan disatukan di `Admin.ldFromServer` / `Admin.ldSaveServer` (dipakai juga halaman Laundry). Tanda "sudah dikabari" dikirim setelah WhatsApp benar-benar terkirim.
- **Kasir:** jual / sewa / laundry menunggu jawaban server; gagal = pesan error, form tidak dikosongkan, stok tidak dikurangi. Diskon manual dikirim (`discount_amount`, diterima server hanya dari staf). Penjualan kasir kini mencatat Payment + Finance di server (dulu tidak ada → omzet Rp 0 di Keuangan). Sewa kasir dengan layanan: pelunasan hanya uang sewa (biaya layanan tidak dobel).
- **Kode keuangan:** catatan baru dikirim dengan `_new`; bila kodenya sudah dipakai catatan lain, server memberi kode baru (dulu catatan staf lain tertimpa).
- **Restock dari aplikasi** (`from_app`): server hanya mencatat riwayat (+ `unit_codes`), tidak membuat unit / stok / pengeluaran lagi (dulu unit dobel).
- **Pesanan beli customer:** `POST api/pesanan/beli/{id}/batal` (belum dibayar, stok kembali) dan `/diterima`. Batal / perpanjang / ganti sewa oleh customer tidak lagi "berhasil" diam-diam saat server menolak.
- **Promo** untuk pesanan beli dihitung server (`promo_code` di `api/sale`). Booking menerima diskon kasir (staf saja).
- **Jam dari server** kini UTC bertanda `Z` (OrderPresenter, FeData, Audit, Rekap, ReturnController). Dulu tanpa penanda → browser membaca sebagai WIB (geser 7 jam) → pesanan baru langsung tampil "dibatalkan" di HP customer.
- **Batas bayar** bawaan server 1 jam (sama dengan tampilan & teks ketentuan).
- **Data publik** `boot.js`: email pemberi ulasan tidak ikut.
- Jendela detail booking (error `m.$(...).forEach`), simpan Pengaturan toko (data 8 kolom menimpa seluruh pengaturan).
- Tes: `PerbaikanTahap1Test` (8). PHP 114 lulus. Uji tampilan dua browser: 10/10 lulus + regresi sewa, beli, detail, CSP. `ASSET_VERSION` = `20261124.1`.

## C.57 Perbaikan Tahap 2 — 24 Nov 2026 (Aji)

- **Notifikasi ke staf:** `DB.notifyStaff` kini mengirim ke `@staff`; server (`SyncController::notifications` → `UserNotification::sendToStaff`) meneruskan ke SEMUA owner/admin aktif, kecuali pengirim. Dulu hanya akun bawaan di browser (owner@ / dita@), staf baru tidak pernah menerima.
- **Daftar staf Owner** dikirim lewat `boot-staff.js` (`staffList`) dan menggantikan akun bawaan di browser (dashboard, histori, Manajemen Staff).
- **Profil customer** disimpan ke `POST api/akun/profil` (kini menerima `address`). Dulu hanya di browser lalu kembali ke data lama.
- **Cek pesanan tanpa login:** `GET api/cek-pesanan?no=&hp=` (throttle 10/menit, wajib cocok nomor pesanan + WhatsApp, tanpa data pribadi). Halaman Kontak memakainya.
- **Notifikasi otomatis dari server:** selamat datang (daftar, checkout, Google) dan pembatalan otomatis karena tidak dibayar (`bookings:expire-unpaid`).
- **Halaman pembayaran** mengambil pesanan dari server bila tagihan belum ada di perangkat itu (dulu "Tagihan tidak ditemukan").
- Tes: `PerbaikanTahap2Test` (6). Uji tampilan 5/5 lulus. `ASSET_VERSION` = `20261124.2`.

## C.58 Perbaikan Tahap 3 — 24 Nov 2026 (Aji)

**Ada migration baru** → di hosting jalankan `php artisan migrate --force`:
`2026_11_24_000001_add_deposit_to_bookings_table` (deposit_amount, deposit_in, deposit_out) dan `2026_11_24_000002_add_size_to_sale_items_table` (size).

- **Pelunasan sewa** (`settleApply`, admin.js): server dulu & ditunggu; gagal = tidak dicatat di browser (dulu `fetch('/api/…')` tanpa ditunggu). Server (`ApiController::settleBooking`) menghitung lunas & piutang dari pembayaran yang tercatat: lunas → piutang hilang walau tanda "bayar nanti" masih terkirim; piutang hanya untuk barang yang sudah kembali.
- **Layanan antar/jemput/tenda:** checkout mengirim `service` (alamat, jam, tenda) → `BookingService` status `menunggu`. `BookingServiceController::store` hanya mengubah kolom yang dikirim (dulu tenda & jam terhapus saat isi ongkir), `ambil` = hapus layanan. Presenter mengirim `deliv.ongkir`, `deliv.jasa`, dan `svc` (pembayaran layanan, dibagi jasa dulu lalu ongkir). "Isi ongkir", "Ubah layanan", dan layanan kasir (`Admin.svcServer`) kini server dulu.
- **Jaminan:** dihitung server saat checkout (jaminan barang × qty, paket = isi paket; walk-in 0), `deposit_in` saat barang keluar, `deposit_out` saat kembali; dikirim ke semua perangkat.
- **Stok per ukuran:** pesanan online mengurangi/mengembalikan stok ukuran (`sale_items.size`, `SaleStock::restore`). Sinkron barang mengirim stok ukuran sebagai selisih (`_variantFrom`), seperti `_stockFrom`.
- **Unit fisik:** sinkron barang hanya mengirim unit yang berubah di perangkat itu (perangkat dengan data lama tidak lagi menimpa unit).
- **Riwayat restock** dari server (`boot-staff.js` → `restocks`).
- **Manajemen Staff:** tambah/ubah/nonaktif/reset tidak lagi "berhasil" di browser saat server menolak.
- **Hak admin:** boleh mengubah `attributes`, `laundry`, `laundryOther` (Data Barang & gambar laundry). Kiriman sinkron yang ditolak server kini memunculkan pesan untuk staf.
- **Pengiriman pesanan beli** (`api/admin/sales/{id}/delivery`): server dulu & ditunggu.
- Tes: `PerbaikanTahap3Test` (6) + 1 tes JS (unit). PHP 126, JS 13 lulus. Uji tampilan Tahap 3 10/10 + regresi lengkap lulus. `ASSET_VERSION` = `20261124.3`.

## C.59 Perbaikan kecil-kecil — 24 Nov 2026 (Aji)

**Ada migration baru** → di hosting jalankan `php artisan migrate --force`: `2026_11_24_000003_add_small_flags_to_reviews_and_services` (`reviews.reply_seen_at`, `booking_services.customer_wa_at`, `sale_deliveries.customer_wa_at`).

- **Balasan ulasan dibaca:** disimpan di server (`reply_seen_at`); presenter mengirim `replySeen` (balasan baru / diubah = belum dibaca). Customer yang hanya membuka balasan tidak lagi menandai ulasannya "baru" bagi staf (dulu `seen_at` direset). Customer mengubah isi ulasan tetap menandainya baru.
- **Konfirmasi layanan via WhatsApp:** `POST api/pesanan/{id}/konfirmasi-layanan` (sewa dengan layanan, atau pesanan beli diantar) → `deliv.waAt` terlihat admin di perangkat mana pun. Tombol WA tetap bisa dipakai walau pencatatan gagal (hanya muncul pesan).
- **Tanda konfirmasi refund terkirim:** gagal simpan ke server kini diberitahukan (dulu diam).
- **Abaikan pertanyaan chatbot:** `DB.dismissChatMiss` kini mengembalikan hasil dan memberi tahu bila gagal (dulu diam).
- **Versi data staf** (`boot-staff.js`) kini ikut berubah saat riwayat restock atau daftar staf berubah. Sebelumnya file itu di-cache lama dan perangkat lain tidak melihat staf baru / restock baru sampai data lain berubah.
- Tes: `PerbaikanKecilTest` (4). PHP 130 lulus. Uji tampilan 6/6 + regresi Tahap 1–3, sewa, beli, CSP lulus. `ASSET_VERSION` = `20261124.4`.
- Catatan uji: jangan menjalankan skrip uji sewa pada database yang Tenda 4P-nya diberi jaminan (alur barang keluar menunggu centang "jaminan diterima").

## C.60 Halaman lebih ringan (hosting terasa lambat) — 24 Nov 2026 (Aji)

Pengukuran: server hosting tidak kewalahan (CPU/memori 0%), tetapi throughput unduhan hanya ±70–100 KB/detik, jadi berat halaman sangat menentukan. Perubahan (tidak mengubah tampilan):
- `hero.jpg` (460 KB) dulu di-*preload* di SEMUA halaman (`layouts/app.blade.php`), padahal halaman selain beranda memakai gambar hero sendiri. Kini preload hanya di beranda (`pages/index.blade.php`), dengan varian `media` untuk layar ≤900 px.
- Gambar hero versi HP baru: `public/assets/img/hero-m.jpg` (101 KB). `style.css` memakainya di layar ≤900 px untuk `.hero-bg`, `.page-hero`, `.ab-cta-bg`, `.bestseller` (bagian "Produk Terlaris" ternyata juga memuat `hero.jpg` penuh). HP tidak lagi mengunduh `hero.jpg`.
- `wa/cat-*.jpg` 600 px → 420 px (237 KB → 102 KB), `cta.jpg` 2400 → 1600 px (118 KB → 55 KB).
- Hasil beranda: laptop −198 KB; HP ±−650 KB; halaman lain −460 KB pada kunjungan pertama.
- Catatan: gambar bernama sama di-cache browser sampai 7 hari, jadi pengunjung lama baru memakai versi kecil setelah cache habis. `ASSET_VERSION` = `20261124.5`.

## C.61 Pembaruan otomatis di halaman Booking, Laundry, dan Pesanan Saya — 24 Nov 2026 (Aji)

Temuan uji di hosting: admin melihat notifikasi tetapi daftar booking baru muncul setelah pindah halaman, dan customer harus refresh untuk melihat status baru.
- **Admin:** pengecekan otomatis `api/admin/denyut` (C.54) sudah berjalan, tetapi halaman **Booking Rental** (`admin/booking.js`) dan **Laundry** (`admin/laundry.js`) tidak mendengarkan event `ann:orders`, jadi daftarnya tidak digambar ulang. Kini keduanya mendengarkan.
- **Customer (baru):** `GET api/pesanan/denyut` (`OrderController::myPulse`) = tanda perubahan pesanan, pembayaran, perpanjangan, ganti barang, refund, pengembalian, layanan, dan notifikasi MILIK AKUN ITU. `site.js` (`startMyPulse`) memeriksanya tiap ±30 detik (±90 detik bila tab tidak dilihat); bila berubah mengambil `api/pesanan` + `api/akun/data` (`BootController::account`, notifikasi), menyegarkan header, dan mengirim event `ann:orders` yang didengar `pages/pesanan.js`. Ditunda selama ada jendela (modal) terbuka. Hanya untuk customer yang login.
- Route memakai method controller (bukan closure) supaya `php artisan route:cache` / `optimize` di hosting tidak gagal.
- Tes: `PembaruanOtomatisTest` (2). PHP 132. Uji dua browser: booking baru muncul di halaman admin ±20 detik, status baru + notifikasi muncul di Pesanan Saya ±20–30 detik, tanpa refresh. `ASSET_VERSION` = `20261124.6`.
- Regresi menangkap error baru pada pengunjung tanpa login (`s` null di `site.js`), sudah diperbaiki sebelum rilis.

- **C.62 Sesi customer habis di tab yang masih terbuka.** Sesi server 120 menit; tab HP (Safari dibekukan di latar belakang) tetap menampilkan data lama dari penyimpanan lokal, sinkron & denyut gagal 401 secara diam-diam (status pesanan usang, mis. masih "Rental berjalan / menunggu verifikasi" padahal sudah selesai). Kini 401 pada denyut/sinkron Pesanan Saya memunculkan pesan lalu mengarahkan ke halaman masuk (`Site.sessionExpired`).

- **C.63 Kirim nota ke WhatsApp toko.** Di HP, menu Bagikan bawaan HP membuat customer harus memilih sendiri kontak toko. Kini tombol utama "Chat WhatsApp Annapurna" selalu membuka wa.me ke nomor toko (pesan + link nota); "Bagikan gambar nota" menjadi tombol kedua khusus HP. Pesan admin ke customer tidak berubah.

- **C.64 CSRF aktif di semua request POST/PUT/PATCH/DELETE.** Pengecualian `api/*` dan `akun/kata-sandi` dihapus (`bootstrap/app.php`). Front-end sudah mengirim `X-CSRF-TOKEN`; bila server menjawab 419, `api.js` mengambil token baru dari halaman lalu mengulang satu kali. Test: `CsrfTest` (menyalakan pemeriksaan yang biasanya dilewati saat test).

- **C.65 Lupa kata sandi dipisah: customer vs staff.** Sebelumnya (email toko belum aktif) semua orang, termasuk customer, melihat tombol "Hubungi Owner" yang membuka WhatsApp nomor toko/admin. Kini langkah pertama meminta email akun lalu `POST api/lupa-sandi` (`VerificationController::forgot`, throttle 5x/menit, CSRF aktif). **Staff (admin aktif):** Owner langsung mendapat notifikasi lonceng "{nama} lupa kata sandi" yang menuju **Manajemen Staff** (`owner/staff`; permintaan berulang digabung, tidak menumpuk), tercatat di log aktivitas sebagai Sistem, dan staff mendapat tombol WhatsApp ke nomor Owner (setting `owner_whatsapp`, bawaan 6285742202043 / Pak Ikun). Nomor Owner hanya dikirim server untuk akun staff. **Customer, Owner, atau email tak dikenal:** jawaban sama (`kind: customer`), tampilan menawarkan Masuk dengan Google lalu buat kata sandi di Profil (atau kode email bila `MAIL_MAILER` aktif); tidak ada jalur ke Owner. Staff nonaktif ditolak 403. Catatan: jawaban berbeda untuk akun staff berarti orang bisa mengetahui sebuah email adalah akun staff; dibatasi 5x/menit. Juga: pesan bawaan Laravel 429 "Too Many Attempts." kini diganti pesan Indonesia di `api.js`. Tes: `VerifikasiKodeTest::test_lupa_sandi_staff_ke_owner_customer_tidak`. PHP 137.

- **C.66 Nomor Owner dari profil, status email jujur, pratinjau email, ikon mata kata sandi.** (1) Tombol "Hubungi Owner" di Lupa kata sandi kini memakai **Nomor HP di profil Owner** (Pengaturan → Akun & Sistem), format 08xx → 628xx (`VerificationController::ownerWa`); cadangan: setting `owner_whatsapp`, lalu 6285742202043. (2) Tambah staff / atur ulang kata sandi: bila `MAIL_MAILER=log` (hosting belum memasang email), status email `tidak_aktif` dan panel menampilkan "Email otomatis belum aktif… tidak terkirim" (sebelumnya tertulis "dikirim" padahal email hanya masuk log). (3) Respons `mail` sekarang membawa data pratinjau (`kind`, `to`, `subject`, `at`, `data{name,email,role,by,ownerSetPw,mustChange}`), jadi "Lihat email" dan "Buka di aplikasi email" tidak lagi kosong / "undefined"; Owner bisa mengirim email itu manual dari aplikasi emailnya. Kata sandi buatan Owner tidak ikut. (4) Ikon mata tampil/sembunyi di isian kata sandi Profil (customer) dan Pengaturan → Akun (owner/admin), handler global `[data-pw-toggle]` di `ui.js`; kembali tersembunyi saat form di-reset. Tes: `RefundMethodTest::test_email_staff_tidak_ditulis_terkirim_bila_server_email_belum_aktif`, tambahan di `VerifikasiKodeTest`. PHP 138.

- **C.67 Tambah staff terlihat "macet".** Server menolak (mis. email sudah dipakai akun customer → 422 `errors.email`), tetapi isian form staff bernama `semail`, jadi `Api.showErrors` tidak menemukan isiannya dan tidak menampilkan apa pun; tombol kembali normal tanpa pesan sehingga terlihat macet. Kini `Api.showErrors(form, r, map)` menerima peta nama field (form staff: `SF_MAP`) dan menampilkan error yang tidak punya isian sebagai toast. Pesan email terpakai diperjelas: "Email ini sudah dipakai akun lain (bisa jadi akun customer). Pakai email lain untuk akun staff."

- **C.68 Email dikarantina filter spam keluar JagoanHosting.** Email website (SMTP `no-reply@annapurna-adventure-shop.web.id`) diterima server, lalu diteruskan ke `mailgateway.jagoanhosting.com`, dan dua email tes ("Tes SMTP Annapurna", isi 1 kalimat) masuk *spam quarantine* (SpamAssassin 5/5: BAYES_99, BAYES_999, KAM_INFOUSMEBIZ, rule Block-outgoing-Spam). DNS sudah benar (SPF mencakup gateway, DKIM ada, DMARC `p=reject`). Perbaikan sesuai saran support: semua email transaksional kini **multipart HTML + teks** (`resources/views/emails/text/*`); subjek kode tanpa angka di depan ("Kode verifikasi masuk/atur ulang kata sandi akun Annapurna Adventure"); header **Reply-To** global dari `MAIL_REPLY_TO_ADDRESS` (`config/mail.php` → `reply_to`). `php artisan mail:tes {email} --jenis=info|kode|staff` mengirim email lengkap / template asli (pengganti tinker, karena hosting memblokir `eval`). Batas waktu SMTP 15 detik (`MAIL_TIMEOUT`). Catatan: KAM_INFOUSMEBIZ dipicu TLD domain, tidak bisa diubah dari kode; bila email tetap dikarantina, pakai layanan pengirim khusus (SMTP relay transaksional). Tes: `EmailTemplateTest` (2). PHP 140.

- **C.69 Rakit sendiri camping lebih lengkap + nomor Owner.** Asisten Trip (`ai.js recommend`) untuk camping (bukan mendaki) bermalam kini juga menambahkan **Flysheet** (3x3 untuk ≥4 orang, 2x3 di bawahnya) dan **Meja Lipat**; semua trip bermalam yang memasak menambahkan **Gas Kaleng (Sewa)** 1 kaleng per kompor per malam. Customer bisa menulis "sudah punya meja/flysheet". Daftar `sudah_punya` di prompt Gemini (`AsistenController`) disamakan: shoes, jacket, pole, glasses, fly, table. Migrasi `2026_11_27_000001` mengganti nomor HP Owner yang masih nomor contoh seeder (081200001111) menjadi 085742202043 (Pak Ikun); nomor yang sudah diisi Owner tidak disentuh. Seeder & data contoh FE ikut diperbarui. Tes: `NomorOwnerTest`. PHP 141.

- **C.70 Rekap Drive: Laporan Kerusakan & Denda ikut diunggah; petunjuk izin Google lebih jelas.** (1) `Rekap::FILES` dan `Reports.MONTHLY` kini 8 laporan: `denda` ("Laporan Kerusakan & Denda") ditambahkan setelah Pengembalian. Rekap bulan yang sudah ada cukup ditekan **Perbarui & unggah ulang**: file lama ditimpa (nama sama), file Kerusakan & Denda ditambahkan. Test `test_daftar_laporan_rekap_tampilan_sama_dengan_server` mencocokkan kedua daftar supaya tidak berbeda lagi. (2) Keluhan "Hubungkan baru berhasil setelah kotak Buat rekap otomatis dicentang": di kode tidak ada kaitan antara keduanya. Yang gagal adalah `?drive=izin`, yaitu kotak izin *file Google Drive* di halaman Google tidak dicentang, padahal dulu pesannya hanya toast singkat "centang izin…". Sekarang petunjuk merah tetap tampil di atas panel dan menjelaskan letak kotaknya di halaman Google, ditambah hint "Tidak wajib untuk menghubungkan Google Drive" di bawah kotak rekap otomatis. (3) Email Owner (penerima rekap) boleh dikosongkan; alamat yang salah tetap ditolak. Bila kosong, rekap tetap diunggah dan email ringkasan tidak dikirim. Sebelumnya kolom ini wajib, sehingga centang rekap otomatis tidak bisa disimpan tanpa email. PHP 142.

- **C.71 Email sistem dan email Owner.** Pembagiannya: akun Gmail khusus sistem hanya sebagai **pengirim** (SMTP + Sandi Aplikasi di `.env`), sedangkan Gmail Owner menjadi email akun Owner, penerima rekap, akun Google Drive, dan `MAIL_REPLY_TO_ADDRESS`. Akun admin memakai email pribadi masing-masing. Perintah baru **`php artisan owner:email <email>`** (`AturEmailOwner`) mengganti email akun Owner dan `integration.ownerEmail` sekaligus. Alamatnya tidak ditulis di kode karena repo publik. Kata sandi tetap; email yang sudah dipakai akun lain ditolak; Owner aktif lebih dari satu → `--dari=`. Perubahan tercatat di histori (Sistem), lalu `BootController::bump()`, dan muncul peringatan bila Reply-To belum diarahkan ke email itu. `mail:tes` kini memeriksa kesalahan umum SMTP Gmail (`TestMail::gmailProblems`): FROM ≠ USERNAME, sandi berspasi atau tidak 16 huruf, port/scheme salah. Bila autentikasi ditolak (535), muncul penjelasan Sandi Aplikasi. Kolom "Dari" di pratinjau email kini memakai `MAIL_FROM_ADDRESS` (`drive.mailFrom`), bukan tulisan tetap `no-reply@annapurna.id`. Tes: `EmailOwnerTest` (4).

- **C.72 Halaman Masuk hanya kata sandi + Google; pratinjau email tidak lagi terkesan "kirim manual".** Atas permintaan Dita, tombol "Masuk dengan kode lewat email" dihapus dari `/masuk` (blade dan `masuk.js`). Akun tanpa kata sandi (dibuat saat checkout) tetap bisa masuk lewat **Lupa kata sandi?** → kode ke email → buat kata sandi, atau lewat Google. Endpoint `api/kode` purpose `login` tetap dipakai checkout ("Kamu sudah punya akun"). Jendela "Staff ditambahkan" / "atur ulang": "Email … **sudah dikirim otomatis**, tidak perlu dikirim ulang" + saran cek Spam; tombol "Lihat email" → "Pratinjau email". Di pratinjau ada keterangan sudah/belum terkirim, dan tombol mailto menjadi "Kirim manual (cadangan)". Penyebab email staff tidak sampai tetap di sisi pengirim (C.68), dan akan beres setelah SMTP pindah ke Gmail sistem / Brevo.

- **C.73 Pengirim email = Brevo; kata sandi tercantum di email staff.** Hosting kini mengirim lewat Brevo (`smtp-relay.brevo.com:587`). Domain toko diautentikasi di Brevo (TXT brevo-code + CNAME `brevo1/brevo2._domainkey`; DMARC lama `p=reject` tetap). Pengirim `no-reply@annapurna-adventure-shop.web.id`, Reply-To `owner.annapurna@gmail.com`. Tes `mail:tes` sampai ke Gmail. Status kiriman dilihat di Brevo → Transactional → Logs. SMTP key hangus bila 90 hari tanpa kiriman, tapi email rekap bulanan menjaganya tetap aktif. Atas keputusan Owner, **kata sandi buatan Owner kini tercantum di email** "akun staff dibuat" dan "atur ulang kata sandi" (`StaffAccountCreated` / `StaffPasswordReset` menerima kata sandi itu). Label "sementara" dan langkah "buat kata sandi baru" hanya muncul bila wajib ganti; ada tambahan saran "hapus email ini setelah masuk". Respons ke panel tetap **tanpa** kata sandi (`mail.data.pwInMail` = penanda), dan pratinjau menampilkan ••••••••. Tes: `KataSandiDiEmailTest` (3). PHP 149.

- **C.74 Scan QR di hosting: "Pesanan RNT-202611 tidak ditemukan" menumpuk.** (1) Pesanan dari server berkode `RNT-20261127-0012` / `ORD-…` / `DRY-…` (`OrderPresenter` id = `booking_code`), tetapi `findRef` hanya membaca `(RNT|ORD)-\d{3,6}`, jadi kodenya terpotong menjadi `RNT-202611`. Di lokal lancar karena data contoh memakai `RNT-1028`. Sekarang: `id=` dari link QR dibaca utuh, pola `REF_CODE = (RNT|ORD|DRY)-(\d{8}-\d{1,6}|\d{1,10})`, dan nota/QR laundry (`DRY/…`, `admin/laundry?id=`) ikut dikenali. Bila pesanan belum termuat di panel, `syncOrders(true)` dipanggil sekali lalu dicari ulang. (2) Loop kamera memanggil `openRef` setiap frame dan menumpuk toast. Kini kode yang sama diperiksa sekali (ulang paling cepat 4 detik), dan kegagalan ditulis di `#qrMsg` di bawah kamera. `UI.toast` juga tidak menumpuk pesan yang sama persis selama masih tampil. Uji Chrome dengan kamera tiruan: kode salah → 0 toast, pesan "Pesanan RNT-20261127-9999 tidak ditemukan"; QR `admin/booking?id=RNT-20261127-0012` → halaman booking.

- **C.75 Deadlock MySQL saat menyimpan histori.** Log hosting 27 Nov 15:15 dan 15:16: `1213 Deadlock found` pada `insert into activity_logs` saat beberapa unit ditandai "Selesai dicuci" berturut-turut. Panel lalu menampilkan "Perubahan histori aktivitas belum tersimpan ke server: Server Error". Penyebabnya: penulis rantai hash mengunci baris terakhir dengan `lockForUpdate()->latest('id')`. Di InnoDB itu next-key lock (baris + celah setelahnya), sehingga dua INSERT bersamaan saling menunggu. Di lokal tidak muncul karena SQLite. Perbaikan: `ActivityLog::lockHead()` mengunci **satu baris tetap** `document_sequences (AUDIT, 0, 0)` lewat kunci unik (kunci baris saja, tanpa celah), lalu membaca baris terakhir. Dipakai `Audit::log`, `Audit::fromClient`, dan `ActivityLog::record` (yang sebelumnya **tanpa kunci**, sehingga rantai bisa bercabang). Baris kunci dibuat migrasi `2026_11_27_000002`. Transaksi histori & `SyncController` memakai 3 percobaan (`DB::transaction(…, 3)`, map/skipped dikosongkan tiap percobaan). Uji MySQL 8.4 lokal, 8 proses × 40 tulisan bersamaan: cara lama **286/320 gagal deadlock**, cara baru **320/320 berhasil** (2×), rantai utuh tanpa cabang. Tes: `RantaiHistoriTest` (3). PHP 152.

- **C.76 Subtotal booking setelah ganti barang / perpanjangan.** Nota & detail booking menampilkan "Subtotal (setelah ganti barang) Rp40.000" padahal Total awal 40.000 + tambahan 40.000 = Total baru 80.000. Penyebabnya: `BookingRequests::approveChange` / `approveExtension` hanya menambah `total_amount`, sedangkan `subtotal` tetap harga awal. Subtotal itu juga dipakai "Harga sewa" saat pelunasan, dasar diskon persen, "Subtotal sewa" di Pesanan customer, dan struk. Sekarang `subtotal` ikut bertambah, dan migrasi `2026_11_27_000003` menambahkan selisih ganti barang + biaya perpanjangan yang sudah disetujui ke subtotal booking lama (sekali). Atas permintaan Dita, baris Subtotal **tidak ditampilkan** bila ada ganti barang yang disetujui (cukup Total awal + Tambahan ganti barang = Total baru), di `admin.js` (detail booking) dan `invoice.js`. Booking tanpa ganti barang tetap menampilkan Subtotal (untuk menjelaskan diskon). Tes: tambahan di `PermintaanPesananTest` (+1). PHP 153.

- **C.77 Hapus akun staf yang belum pernah dipakai.** `DELETE /api/owner/staff/{id}` (Owner saja). Syaratnya ada di `StaffController::deleteBlocker`: role admin (bukan Owner), bukan diri sendiri, `last_login_at` kosong, dan tidak ada `activity_logs.user_id`. Selain itu ditolak 422 ("Gunakan Nonaktifkan"). Penghapusan menghapus sesi & token reset; notifikasi/kode verifikasi ikut terhapus (cascade), rujukan lain menjadi null (semua FK ke users `nullOnDelete`/`cascadeOnDelete`). User tanpa soft delete, jadi emailnya bisa dipakai lagi. Tercatat di histori Owner. Daftar staf membawa `canDelete`; tombol **Hapus** (merah) hanya muncul untuk akun tersebut. Alasan tidak ada hapus untuk staf yang sudah bekerja: jejak di histori, pembayaran, dan laporan harus tetap utuh; Nonaktifkan memblokir login. Untuk tes berulang tanpa menghapus, bisa pakai alamat Gmail `nama+tes1@gmail.com`. Tes: `HapusStaffTest` (2).

- **C.78 Ajakan ulasan di beranda.** Kartu "trip terakhir" di beranda customer (`pages/index.js`, tampil bila tidak ada pesanan aktif) kini memiliki tombol **Beri ulasan** (emas) di samping "Sewa lagi" bila booking selesai terakhir belum diulas, dengan judul "Gimana trip terakhirmu? Beri ulasan, yuk!". Bila sudah diulas, tombolnya menampilkan bintang "Ulasanmu" untuk melihat/mengubah ulasan. Memakai `UI.reviewModal` yang sama dengan Riwayat Pesanan, dan kartu digambar ulang setelah ulasan disimpan. Tombol ulasan di Riwayat Pesanan tetap ada.

- **C.79 Hapus di Konfigurasi Sistem.** Tombol **Hapus** (merah) di `owner/konfigurasi.js`: **Atribut** hanya bila dipakai 0 barang (varian maupun atribut biasa); **Kategori** hanya bila berisi 0 barang dan tidak ada atribut yang *hanya* berlaku untuk kategori itu (bila ada, Owner diminta mengubah atribut dulu, supaya atribut tidak tiba-tiba berlaku untuk "Semua kategori"); atribut yang juga berlaku untuk kategori lain dilepas dari kategori yang dihapus; **SOP** selalu bisa dihapus (teks saja; Arsipkan tetap ada). Syarat diperiksa ulang saat diklik. Atribut & SOP tersimpan lewat `saveConfig` (sinkron pengaturan); kategori lewat sinkron `categories` + `removed` (server tetap hanya menghapus kategori tanpa produk). Data yang dipakai tetap hanya Nonaktifkan. Uji Chrome: hapus atribut "Warna" (0 barang) & 1 SOP, tetap hilang setelah muat ulang, server tidak lagi menyimpannya.

- **C.80 Filter kategori Data Barang kosong.** Dropdown `#fCat` di `admin/barang.js` hanya berisi "Semua kategori" karena panggilan `fillCats()` saat halaman dibuka ikut terhapus ketika menu Data Barang dirombak (`b68a152`); fungsi itu hanya terpanggil setelah kategori disimpan/dinonaktifkan. Panggilannya dipasang lagi sebelum `fillType()`. Uji Chrome: 6 kategori muncul, filter "Tenda" menyaring tabel.

- **C.81 Atribut varian sumbu kedua ("Warna 0 barang").** Barang bisa memakai 2 atribut varian (mis. Ukuran × Warna: `variant.attrId` & `variant.attrId2`, opsi "M / Hitam"). Konfigurasi hanya menghitung `attrId`, sehingga Warna tampil "0 barang" dan tombol Hapus (C.79) ikut muncul, padahal berbahaya. Kini `usesAttr(p, a)` di `owner/konfigurasi.js` memeriksa `attrId`, `attrId2`, varian lama tanpa id (`label`/`label2` = nama atribut), dan `p.attrs`. Dipakai untuk jumlah "Dipakai", tombol & cek Hapus, serta konfirmasi Nonaktifkan. Form atribut juga diperbaiki: nilai yang dipakai sumbu-2 terkunci (`DB.vParts`), larangan mengubah varian→biasa memeriksa `attrId2`, dan ganti nama ikut memperbarui `label2`. Uji Chrome: barang "39 / Hitam, 40 / Navy" → Warna "1 barang", tanpa Hapus, Hitam & Navy terkunci.

- **C.82 DP belum dicek saat tanggal ambil tiba / lewat (usulan Dita).** Verifikasi DP dilakukan manual (tanpa payment gateway), jadi satu pesanan bisa terselip. Tidak ada tindakan otomatis; yang ditambahkan hanya penanda. `Admin.dpLate(b)` bernilai `today`/`late` untuk `menunggu_konfirmasi` dengan `start` = / < hari ini. Dashboard "Perlu tindakan": kartu **"DP … belum dicek · lewat tanggal ambil / diambil hari ini"** paling atas, dengan tombol **Cek bukti DP** + **Hubungi customer** (WA berisi permintaan maaf; bila lewat, tawarkan ambil/jadwal ulang/batal dengan DP kembali penuh; tercatat di riwayat & histori). Daftar Booking: baris disorot merah & di urutan teratas. Detail booking: petunjuk (konfirmasi/tolak; bila batal karena keterlambatan toko → konfirmasi DP dulu, lalu Batalkan + pilih **Kembalikan DP**, karena DP belum terverifikasi belum tercatat sebagai pembayaran dan aturan H-n akan memilih "hangus"). Notifikasi ke semua staf aktif termasuk Owner, sekali per pesanan per hari (`dueTodayNotices`). Penjualan: pembayaran `verifying` lebih dari 1 hari ditandai & di urutan teratas di dashboard penjualan + notifikasi.
- **C.83 Jam pesan malam & jam tutup.** `Rules.pickupMin/pickupDefault/pickupNote` (data.js): lewat `lateOrderTime` (20:00) tanggal ambil bawaan besok dengan catatan *"Pesan lewat jam 20.00 otomatis diambil besok ya. Mau ambil malam ini? Pilih tanggal hari ini aja, toko buka sampai jam 22.00."*; lewat jam tutup (= `returnTime`, 22:00) tanggal hari ini dikunci. Dipakai di pemilih tanggal produk (`dateGuard`), bar & jendela tanggal sewa, keranjang (tanggal terkunci digeser otomatis), dan Asisten Trip. Catatan tampil lewat `UI.pickNote`. Trip tersimpan yang tanggalnya sudah terkunci dianggap kedaluwarsa. Server: `App\Support\PickupWindow::reject()` di `ApiController` (customer saja, kasir bebas) menolak tanggal ambil yang lewat atau "hari ini" setelah jam tutup WIB. Sebelumnya server sama sekali tidak memeriksa tanggal ambil. Tes: `JamAmbilTest` (2).

- **C.84 Owner: tanpa penanda "Belum ganti sandi awal" + lupa kata sandi lama dari Pengaturan.** Penanda & hitungan "Belum ganti sandi awal" di Manajemen Staff tidak berlaku untuk Owner (tidak ada yang memberi Owner kata sandi awal). Migrasi `2026_11_28_000001` mematikan `must_change_password` akun Owner. Di Pengaturan → Akun & Sistem (khusus Owner) ada tautan **"Lupa kata sandi lama? Atur ulang lewat kode email"**: kode 6 digit dikirim ke email akun Owner (`api/kode/kirim` purpose reset → `cek` → `sandi-baru`). Kata sandi lama tidak diperlukan, dan perangkat lain dikeluarkan. Berguna bila Owner biasa masuk lewat Google lalu lupa sandinya. Admin tetap lewat Owner (atur ulang dari Manajemen Staff). Uji Chrome: kode dari log → sandi baru → masuk dengan sandi baru berhasil.
- **C.85 "Lupa kata sandi lama?" untuk Admin & Customer juga.** Jendela atur ulang lewat kode dipindah ke `ui.js` (`UI.forgotOldLink(form)` / `UI.forgotOldPw()`), lalu dipakai di Pengaturan (Owner & Admin) dan Profil customer (tidak tampil untuk akun Google yang belum punya kata sandi). Server (`VerificationController::checkUser`): admin yang **sedang masuk** boleh meminta kode reset untuk akunnya **sendiri**. Dari halaman Masuk (belum login) atau untuk akun staff lain tetap ditolak ("minta Owner"). Tes: `VerifikasiKodeTest::test_admin_yang_sedang_masuk_bisa_atur_ulang_sandinya_sendiri`. Uji Chrome: admin kode → sandi baru → masuk berhasil; customer kode terkirim.
- **C.86 Tab Notifikasi di Profil customer lebih lega.** Tiap notifikasi (`#nList .notif-item`) kini berupa kartu dengan jarak 10px, padding, dan sudut membulat; yang belum dibaca tetap berlatar kuning dengan garis tepi lembut; ikon lonceng dalam kotak. Baris kosong berlebih antara judul dan isi (`<br>` setelah `<strong>` blok) dibuang (`.nf-bd` / `.nf-tx`).
- **C.87 Suara pesanan baru di panel admin/owner.** Saat pengecekan otomatis (`pulse`, tiap 20 detik) menemukan pesanan **online** baru (bukti bayar sudah dikirim), panel membunyikan bel "ting-ting-tong" dua kali (Web Audio, tanpa file) lalu mengucapkan "Pesanan sewa/beli baru dari {nama}. Silakan cek pembayarannya." lewat suara bahasa Indonesia browser (bila tidak ada suara Indonesia, hanya bel). Transaksi kasir (`channel offline`) tidak berbunyi. Tombol speaker di topbar menyalakan/mematikan per perangkat (`localStorage ann-order-sound`, bawaan nyala) dan memutar suara uji. Browser baru mengizinkan suara setelah halaman diklik sekali: sebelum itu tombol speaker bertanda kuning "!". Fungsi `Admin.orderAlert(items)` untuk uji.
- **C.88 Cetak struk langsung ke printer thermal (Bluetooth / kabel).** File baru `public/assets/js/printer.js` (dimuat di layout admin & app) menyusun struk sewa, jual, dan laundry sebagai perintah ESC/POS (58 mm = 32 huruf, 80 mm = 48 huruf; huruf non-ASCII diganti padanannya) lalu mengirimnya langsung ke printer, tanpa dialog cetak browser. Tombol printer di topbar admin membuka pengaturan per perangkat (`localStorage ann-printer`): **Bluetooth langsung** (Web Bluetooth/BLE, mis. RPP02N, Chrome/Edge Android & laptop), **Kabel USB / port COM** (Web Serial; laptop Windows, termasuk Bluetooth yang dipasangkan di Windows), **Kabel USB langsung** (WebUSB, HP Android + OTG), **Aplikasi RawBT** (Android, Bluetooth klasik), atau **Dialog cetak browser** (cara lama, bawaan). Tombol "Sambungkan & tes cetak" mencetak kertas uji. Bila kirim gagal, muncul jendela "Coba lagi / Dialog cetak browser / Atur printer". `UI.printStruk` dan `UI.ldStruk` otomatis memakai printer langsung bila dipilih. `Permissions-Policy` kini mengizinkan `usb`, `bluetooth`, `serial` untuk situs sendiri. iPhone/Safari tidak mendukung Bluetooth web.
- **C.89 Checkout di HP: opsi "Jasa tenda" tidak lagi terjepit.** Label harga "mulai Rp 15.000/tenda + ongkir" memakai `white-space: nowrap`, sehingga di layar HP judul & deskripsi opsi menyempit jadi satu kata per baris dan kartu meluber ke kanan (hanya terjadi bila keranjang berisi tenda, karena opsi ini hanya muncul saat itu). Sekarang pada lebar ≤600px harga turun ke baris sendiri di bawah deskripsi (`.dl-opts .dl-price`), `.dl-opts` dibatasi `minmax(0, 1fr)`, dan radio tidak ikut menyusut.
- **C.90 Komentar kode tampil di jendela detail booking.** Pada booking yang memakai layanan antar / jasa tenda, teks `/* Detail hanya menampilkan informasi layanan; … */` ikut tercetak di bawah rincian layanan, karena komentar JavaScript itu berada di dalam template string HTML (`admin.js`, fungsi detail layanan). Kini ditulis `${'' /* … */}` sehingga tidak tampil. Ditemukan saat uji ulang laporan pengujian v3 (1 Des 2026); dicek ulang di Chrome: tidak tampil, tanpa error.
- **C.91 Printer struk: sekali sambung, tinggal cetak (laptop lewat Bluetooth).** Pilihan "Kabel USB / port COM" diganti nama **"Bluetooth / kabel USB (laptop)"** (Web Serial, termasuk RPP02N yang dipasangkan di Pengaturan Bluetooth Windows, tanpa kabel) dan jadi pilihan bawaan di laptop; "Bluetooth langsung" jadi "(HP Android)" dan bawaan di Android. Port yang dipilih diingat (`ann-printer.port`), jadi cetak berikutnya langsung keluar tanpa memilih lagi; sambungan Bluetooth yang gagal pertama kali dicoba ulang sekali. Di panel admin pada perangkat yang belum pernah diatur, klik cetak struk pertama (sewa, jual, laundry) langsung membuka jendela "Sambungkan printer struk" lalu mencetak struk itu (tanpa kertas tes). Di Windows ada panduan 2 langkah dengan tautan `ms-settings:bluetooth` ke Pengaturan Bluetooth. Pesan galat port COM lebih jelas (port tidak bisa dibuka / dipakai tab lain). Batal memilih printer tidak menyimpan apa pun.
- **C.92 Rekap bulanan otomatis bawaan nyala.** Di server online pengaturan `integration` hanya berisi `ownerEmail` (Owner belum pernah menekan Simpan pengaturan), sehingga `Rekap::duePeriod()` selalu `null`: rekap November tidak dibuat dan pengingat `rekap:ingatkan` tidak terkirim. Sekarang `autoMonthly` yang belum pernah disimpan dianggap nyala (tanggal 1, 06.00, sama dengan tampilan); rekap otomatis hanya mati bila Owner mencabut centang lalu menyimpan. Halaman Google Drive & Email dan dashboard Owner memakai bawaan yang sama, supaya centang tidak tampil kosong lalu tersimpan mati. Uji di `GoogleDriveRekapTest::test_jadwal_rekap_otomatis`.
- **C.93 Printer struk gagal tersambung (NetworkError).** Dua kelemahan di `printer.js`: (1) Bluetooth langsung (BLE) hanya mencoba sambungan GATT sekali, padahal printer yang baru dinyalakan atau baru lepas dari HP lain sering menolak sambungan pertama, terutama di Windows. Kini dicoba sampai 3 kali dengan jeda 1 dan 2 detik; bila printer tidak punya jalur cetak BLE, pesannya mengarahkan ke cara laptop / RawBT (bukan "Printer belum dipilih"). (2) Windows membuat **dua port COM** untuk satu printer Bluetooth (keluar & masuk) dengan tanda yang sama (`com`), dan yang diambil selalu port terakhir; bila itu port "masuk", cetak selalu gagal. Kini semua port yang diizinkan dicoba berurutan sampai ada yang terbuka, dan port yang berhasil dipakai untuk cetak berikutnya. Pesan galat BLE di laptop kini menyuruh memasangkan printer di Pengaturan Bluetooth Windows lalu memilih "Bluetooth / kabel USB (laptop)". Diuji dengan printer palsu (BLE gagal 2x lalu berhasil; port pertama rusak): versi lama gagal 3 dari 4 skenario, versi baru lulus semua. `asset_version` 20261215.1.
- **C.94 Review & perbaikan fitur Data Barang / Konfigurasi (push Dita 18–22 Des).** (1) **Ganti semua kode unit** (`FinanceController::renameUnitsBulk`): kolom `unit_code` unik, jadi bila urutan kode tidak lagi sama dengan urutan id (mis. -02 sempat diganti satu per satu) kode akhir bertabrakan dengan kode lama unit lain → selalu 409. Kini dua tahap: semua unit diberi kode sementara `~TMP-{id}`, baru kode akhir. (2) Ubah kode satuan & massal kini ikut mengganti kode di riwayat restock (`restocks.unit_codes`) supaya tidak menampilkan kode lama. (3) **QRIS toko**: `qrisImg` sebelumnya menerima teks apa saja padahal tampil di halaman bayar customer. Kini hanya kosong, `storage/qris/<file>.png|jpg|webp` (hasil unggah), atau `assets/img/...` (`FeData::QRIS_IMG_PATTERN`), di `AdminController::updateSettings` (422) dan sinkron pengaturan (dilewati). (4) `PaymentOptionTest` dikunci ke 10.00 WIB (`travelTo`): uji hari H gagal bila dijalankan setelah jam tutup 22.00. (5) Tanggal promo contoh di `KatalogSeeder` digeser relatif ke hari ini (promo GASKEUN di database uji sudah habis 8 Des). (6) `asset_version` 20261223.1 (JS/CSS 22 Des belum dinaikkan). Tes baru `FiturDataBarangTest` (11): ubah kode unit satuan/massal/bentrok/customer, unggah foto barang/QRIS/hero (folder dibatasi, format & ukuran, hak akses), QRIS disaring, refund 100% karena kesalahan toko. PHP 173 lulus; uji Chrome (`uji-fungsional.mjs`, diperbarui: format jawaban laundry, HTTP 201 pengeluaran, tanggal WIB, VT-5/VT-6) 21 lulus + 8 uji keamanan aman, TC-002 tertahan (butuh SMTP).
