@extends('annapurna.layouts.app')

@section('title', 'Annapurna Adventure — Sewa & Beli Alat Camping dan Outdoor di Purwokerto')
@section('page', 'home')
@section('title_suffix', '')

@section('head')
  @php($heroSlides = \App\Support\HeroSlides::visible())
  {{-- Gambar slide pertama dimuat lebih awal (versi kecil untuk layar HP); slide lain dimuat belakangan --}}
  <link rel="preload" as="image" href="{{ asset($heroSlides[0]['img']) }}" media="(min-width: 701px)" fetchpriority="high">
  <link rel="preload" as="image" href="{{ asset($heroSlides[0]['imgM']) }}" media="(max-width: 700px)" fetchpriority="high">
  <meta name="description" content="Sewa dan beli perlengkapan camping dan outdoor di Annapurna Adventure, Purwokerto. Tenda, carrier, footwear, jaket, sleeping bag, cooking set, paket tenda, BBQ, dan tektok. Sewa per malam, kegiatan 3 hari, atau ekspedisi 5 hari.">
@endsection

@section('content')
<main>
  {{-- Hero: banner bergeser. Slide 1 → katalog sewa, 2 → belanja, 3 → laundry. Gambar & teks diatur owner di Konfigurasi → Tampilan Beranda → Gambar Hero --}}
  <section class="hs" id="hero" aria-roledescription="carousel" aria-label="Promo utama">
    <div class="hs-track" id="hsTrack">
      @foreach ($heroSlides as $i => $sl)
        <a class="hs-slide{{ $i === 0 ? ' on' : '' }}" href="{{ route(\App\Support\HeroSlides::TARGETS[$sl['to']]) }}" data-i="{{ $i }}" role="group" aria-roledescription="slide" aria-label="{{ $i + 1 }} dari {{ count($heroSlides) }}: {{ $sl['title'] }}" @if ($i) aria-hidden="true" tabindex="-1" @endif>
          <picture class="hs-img">
            <source media="(max-width: 700px)" srcset="{{ asset($sl['imgM']) }}">
            <img src="{{ asset($sl['img']) }}" alt="" style="object-position: {{ $sl['pos'] }} center" @if ($i === 0) fetchpriority="high" @else fetchpriority="low" @endif decoding="async">
          </picture>
          <div class="wrap hs-tx">
            @if ($sl['eyebrow'])<span class="hs-eyebrow">{{ $sl['eyebrow'] }}</span>@endif
            @if ($i === 0)<h1 class="hs-title">{{ $sl['title'] }}</h1>@else<h2 class="hs-title">{{ $sl['title'] }}</h2>@endif
            @if ($sl['text'])<p class="hs-lead">{{ $sl['text'] }}</p>@endif
            @if ($sl['cta'])<span class="hs-cta">{{ $sl['cta'] }} <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></span>@endif
          </div>
        </a>
      @endforeach
    </div>
    @if (count($heroSlides) > 1)
      <button class="hs-arrow prev" type="button" id="hsPrev" aria-label="Slide sebelumnya"><i class="fa-solid fa-chevron-left"></i></button>
      <button class="hs-arrow next" type="button" id="hsNext" aria-label="Slide berikutnya"><i class="fa-solid fa-chevron-right"></i></button>
      <div class="hs-dots" id="hsDots" role="tablist" aria-label="Pilih slide">
        @foreach ($heroSlides as $i => $sl)
          <button type="button" role="tab" data-go="{{ $i }}" class="{{ $i === 0 ? 'on' : '' }}" aria-selected="{{ $i === 0 ? 'true' : 'false' }}" aria-label="{{ $sl['eyebrow'] ?: $sl['title'] }}"><span></span></button>
        @endforeach
      </div>
    @endif
  </section>

  {{-- Pencarian mengambang di tepi bawah banner, lalu 4 keunggulan toko --}}
  <section class="hs-bar">
    <div class="wrap">
      <form class="hero-search hs-search" id="heroSearch" role="search">
        <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
        <label class="sr-only" for="heroQ">Cari perlengkapan</label>
        <input id="heroQ" name="q" placeholder="Cari tenda, carrier, sleeping bag…" autocomplete="off">
        <div class="hs-mode" role="radiogroup" aria-label="Cari untuk">
          <label><input type="radio" name="hmode" value="sewa" checked><span>Sewa</span></label>
          <label><input type="radio" name="hmode" value="beli"><span>Beli</span></label>
        </div>
        <button class="btn btn-primary" type="submit">Cari</button>
      </form>
      <ul class="hs-perks">
        <li><span class="ic"><i class="fa-solid fa-shield-halved"></i></span><div><b>Bersih &amp; terawat</b><small>Alat sewa dibersihkan &amp; dicek</small></div></li>
        <li><span class="ic"><i class="fa-solid fa-tags"></i></span><div><b>Baru &amp; original</b><small>Perlengkapan baru siap dipakai</small></div></li>
        <li><span class="ic"><i class="fa-regular fa-gem"></i></span><div><b>Harga bersahabat</b><small>Sewa mulai per malam</small></div></li>
        <li><span class="ic"><i class="fa-solid fa-stopwatch"></i></span><div><b>Mudah &amp; cepat</b><small>Pesan online atau di toko</small></div></li>
      </ul>
    </div>
  </section>

  <section class="mine-sec" id="mineSec" hidden>
    <div class="wrap" id="mineBox"></div>
  </section>

  <section class="section" id="kategori" style="padding-bottom:40px">
    <div class="wrap">
      <div class="sec-head" data-reveal>
        <div><div class="eyebrow">Jelajahi Kategori</div><h2 class="sec-title">Pilih Perlengkapan Sesuai Kebutuhanmu</h2></div>
        <a class="link" href="{{ route('katalog') }}">Lihat Semua Produk <i class="fa-solid fa-arrow-right"></i></a>
      </div>
      <div class="cat-grid" id="catGrid" data-reveal-group></div>
    </div>
  </section>

  <section class="section promo-sec" id="promo" hidden style="padding:8px 0 40px">
    <div class="wrap"><div class="sec-head"><div><div class="eyebrow">Promo</div><h2 class="sec-title big">Promo Spesial</h2></div></div><div class="promo-strip" id="promoStrip"></div></div>
  </section>

  <section class="section bestseller">
    <div class="wrap">
      <div class="sec-head" data-reveal>
        <div><div class="eyebrow" id="bestEyebrow">Produk Pilihan</div><h2 class="sec-title big" id="bestTitle">Produk Rental Terlaris</h2><p class="best-note" id="bestNote"></p></div>
        <a class="btn btn-light btn-sm" href="{{ route('katalog') }}">Lihat Semua <i class="fa-solid fa-arrow-right"></i></a>
      </div>
      <div class="prod-grid" id="bestGrid" data-reveal-group></div>
    </div>
  </section>

  <section class="section shop-sec" id="belanja">
    <div class="wrap">
      <div class="sec-head" data-reveal>
        <div><div class="eyebrow"><i class="fa-solid fa-bag-shopping"></i> Belanja Alat</div><h2 class="sec-title big">Produk Jual Terlaris</h2><p class="best-note">Perlengkapan baru siap kamu miliki. Bayar penuh, ambil di toko.</p></div>
        <a class="btn btn-primary btn-sm" href="{{ route('belanja') }}">Belanja Sekarang <i class="fa-solid fa-arrow-right"></i></a>
      </div>
      <div class="prod-grid" id="shopGrid" data-reveal-group></div>
    </div>
  </section>

  <section class="section ai-plan-sec">
    <div class="wrap">
      <div class="ai-plan-band" data-reveal>
        <div>
          <span class="ai-tag"><i class="fa-solid fa-wand-magic-sparkles"></i> Asisten Trip</span>
          <h2>Bingung harus sewa apa saja?</h2>
          <p>Ceritakan rencanamu, asisten kami menyusun daftar alat, jumlah, dan total biayanya, lalu cek ketersediaannya sekaligus.</p>
          <button type="button" class="ai-band-ask" id="aiAsk"><i class="fa-regular fa-comments"></i> Ada pertanyaan soal sewa atau pesanan? Tanya Asisten Trip</button>
        </div>
        <form class="ai-plan-form" id="aiPlanForm">
          <div class="row"><input id="aiPlanQ" placeholder="Contoh: camping di Baturraden berempat 1 malam" aria-label="Rencana trip"><button class="btn btn-gold" type="submit"><i class="fa-solid fa-wand-magic-sparkles"></i> Buat rencana</button></div>
          <div class="ex"><button type="button">Naik Slamet berdua 3 malam</button><button type="button">Tektok Prau sendirian</button><button type="button">Kemah keluarga 5 orang 1 malam</button></div>
        </form>
      </div>
    </div>
  </section>

  <section class="section" id="cara-sewa">
    <div class="wrap howto">
      <div class="howto-intro" data-reveal="left">
        <span class="ms">Annapurna</span>
        <h2 id="howTitle">Cara Sewa</h2>
        <h3>Mudah, Cepat, Tanpa Ribet</h3>
        <p id="howSub">Nikmati proses penyewaan yang praktis dan aman bersama Annapurna Adventure.</p>
        <div class="seg how-tabs" role="tablist" aria-label="Cara transaksi"><button type="button" class="active" data-how="sewa" role="tab">Cara Sewa</button><button type="button" data-how="beli" role="tab">Cara Beli</button></div>
        <div class="stroke" style="color:var(--g800)" id="swoosh"></div>
        <div class="mtn" style="color:var(--g900)" id="mtnSolid"></div>
      </div>
      <ol class="steps" data-how-steps="sewa" data-reveal-group>
        <li class="step"><a href="{{ route('katalog') }}"><div class="blob"><span class="num">1</span><i class="fa-regular fa-calendar-days"></i></div><h4>Pilih Produk</h4><p>Lihat katalog dan tentukan perlengkapan yang kamu butuhkan.</p></a></li>
        <li class="step-arrow" aria-hidden="true"><i class="fa-solid fa-arrow-right"></i></li>
        <li class="step"><a href="{{ route('keranjang') }}"><div class="blob"><span class="num">2</span><i class="fa-regular fa-clipboard"></i></div><h4>Isi Form Sewa</h4><p>Lengkapi data diri dan pilih tanggal ambil &amp; kembali.</p></a></li>
        <li class="step-arrow" aria-hidden="true"><i class="fa-solid fa-arrow-right"></i></li>
        <li class="step"><a href="{{ route('ketentuan') }}#bayar"><div class="blob"><span class="num">3</span><i class="fa-regular fa-credit-card"></i></div><h4>Lakukan Pembayaran</h4><p>Transfer atau pembayaran online yang tersedia.</p></a></li>
        <li class="step-arrow" aria-hidden="true"><i class="fa-solid fa-arrow-right"></i></li>
        <li class="step"><a href="{{ route('pesanan') }}"><div class="blob"><span class="num">4</span><i class="fa-solid fa-store"></i></div><h4>Ambil di Toko</h4><p>Tunjukkan nota digital &amp; kartu identitas, barang siap dipakai!</p></a></li>
      </ol>
      <ol class="steps" data-how-steps="beli" hidden>
        <li class="step"><a href="{{ route('belanja') }}"><div class="blob"><span class="num">1</span><i class="fa-solid fa-bag-shopping"></i></div><h4>Pilih Barang</h4><p>Buka halaman Beli Alat, pilih perlengkapan baru yang kamu inginkan.</p></a></li>
        <li class="step-arrow" aria-hidden="true"><i class="fa-solid fa-arrow-right"></i></li>
        <li class="step"><a href="{{ route('keranjang') }}"><div class="blob"><span class="num">2</span><i class="fa-solid fa-cart-shopping"></i></div><h4>Checkout</h4><p>Masukkan ke keranjang, isi data diri, dan pilih metode pembayaran.</p></a></li>
        <li class="step-arrow" aria-hidden="true"><i class="fa-solid fa-arrow-right"></i></li>
        <li class="step"><a href="{{ route('ketentuan') }}#bayar"><div class="blob"><span class="num">3</span><i class="fa-regular fa-credit-card"></i></div><h4>Bayar Penuh</h4><p>Transfer atau QRIS, lalu unggah bukti. Admin memverifikasi pembayaranmu.</p></a></li>
        <li class="step-arrow" aria-hidden="true"><i class="fa-solid fa-arrow-right"></i></li>
        <li class="step"><a href="{{ route('pesanan') }}?tab=beli"><div class="blob"><span class="num">4</span><i class="fa-solid fa-store"></i></div><h4>Ambil di Toko</h4><p>Barang dikemas, kamu dapat notifikasi saat siap diambil.</p></a></li>
      </ol>
    </div>
  </section>

  {{-- Layanan tambahan: laundry & jasa tenda (isi & harga diambil dari pengaturan toko) --}}
  <section class="section svc-sec" id="layanan" aria-labelledby="svcTitle">
    <div class="wrap">
      <div class="svc-head" data-reveal>
        <div><div class="eyebrow">Layanan Kami</div><h2 class="sec-title" id="svcTitle">Lebih dari sekadar sewa</h2></div>
        <p>Perlengkapan kotor sehabis mendaki kami cucikan, dan tenda bisa kami pasangkan langsung di lokasi camping.</p>
      </div>
      <div class="svc-grid" id="svcGrid"></div>
    </div>
  </section>

  <section class="cta" id="cta">
    <div class="cta-bg" aria-hidden="true" data-reveal></div>
    <div class="wrap" data-reveal="left">
      <h2>Perlengkapan Lengkap, Petualangan Tanpa Batas</h2>
      <p>Dari tenda hingga carrier, semua kebutuhan camping kamu bisa disewa atau dibeli di Annapurna Adventure. Sewa untuk trip berikutnya, atau miliki sendiri perlengkapan barunya — kami siap menjadi partner setiap perjalananmu, dari gunung hingga hutan.</p>
      <div class="cta-btns"><a class="btn btn-gold" href="{{ route('katalog') }}"><i class="fa-solid fa-campground"></i> Sewa Alat</a><a class="btn btn-onDark" href="{{ route('belanja') }}"><i class="fa-solid fa-bag-shopping"></i> Belanja Alat</a></div>
    </div>
  </section>

  <section class="section" id="testimoni" style="padding:48px 0 56px">
    <div class="wrap testi">
      <div class="testi-intro" data-reveal="left">
        <div class="eyebrow">Testimoni</div>
        <h2 class="sec-title">Apa Kata Mereka?</h2>
        <p class="sec-sub">Terima kasih sudah mempercayai Annapurna Adventure!</p>
        <div class="seg testi-tabs" role="tablist" aria-label="Jenis testimoni"><button type="button" class="active" data-tt="rent" role="tab"><i class="fa-solid fa-campground"></i> Penyewa</button><button type="button" data-tt="buy" role="tab"><i class="fa-solid fa-bag-shopping"></i> Pembeli</button></div>
        <div class="testi-score" id="testiScore"></div>
        <div class="testi-nav" id="testiNav" hidden>
          <button class="icon-btn" data-dir="-1" aria-label="Testimoni sebelumnya"><i class="fa-solid fa-arrow-left"></i></button>
          <button class="icon-btn" data-dir="1" aria-label="Testimoni berikutnya"><i class="fa-solid fa-arrow-right"></i></button>
        </div>
        <div class="mtn" style="color:#9aa89a" id="mtnSolid2"></div>
      </div>
      <div class="testi-track" id="testiCards" data-reveal-group></div>
    </div>
  </section>
</main>
@endsection

@push('styles')
<style>
  /* Beranda memakai tampilan klasik sesuai prototype. Gaya ini hanya berlaku di beranda. */
  body[data-page="home"] .cat-grid { grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 14px; }
  body[data-page="home"] .cat-card { border: 1px solid var(--line); border-radius: var(--r); text-align: center; }
  body[data-page="home"] .cat-card:hover { border-color: var(--g500); box-shadow: var(--shadow); }
  body[data-page="home"] .cat-card .ph { aspect-ratio: 1 / 1; background: var(--sand); }
  body[data-page="home"] .cat-card .ph img { width: 100%; height: 100%; object-fit: cover; padding: 0; }
  body[data-page="home"] .cat-card:hover .ph img { transform: scale(1.08) rotate(-1deg); }
  body[data-page="home"] .cat-card .tx { display: block; padding: 14px 10px 16px; }
  body[data-page="home"] .cat-card strong { display: block; font-size: 14.5px; font-weight: 600; line-height: 1.35; }
  body[data-page="home"] .cat-card small { white-space: normal; font-size: 12.5px; }


  @media (max-width: 1180px) { body[data-page="home"] .cat-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  @media (max-width: 768px) {
    body[data-page="home"] .cat-grid { grid-template-columns: repeat(6, 132px); overflow-x: auto; }
    body[data-page="home"] .cat-card .tx { display: block; }
  }
</style>
@endpush

@push('scripts')
  <script src="{{ asset('assets/js/pages/index.js') }}?v={{ config('app.asset_version') }}"></script>
@endpush
