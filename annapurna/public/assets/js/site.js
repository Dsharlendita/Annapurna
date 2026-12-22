(function () {
  const { DB, D, rupiah } = window.Ann;
  const { $, $$, esc, asset, url, toast, Cart, waLink } = window.UI;
  const page = document.body.dataset.page || '';
  const FOCUS_PAGES = ['checkout', 'pembayaran'];

  const MTN = {
    line: `<svg viewBox="0 0 200 80" fill="none" aria-hidden="true"><path d="M4 76 L52 34 L66 46 L98 10 L120 32 L132 24 L196 76" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><path d="M98 10 L90 30 L100 24 L106 34 M52 34 L48 48 L56 44" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/></svg>`,
    solid: `<svg viewBox="0 0 240 90" aria-hidden="true"><path d="M0 88 C30 80 48 64 70 50 L92 62 L128 18 C134 12 140 12 146 20 L170 50 L184 42 L240 88 Z" fill="currentColor"/><path d="M128 18 L118 44 L132 34 L138 50 L146 20 Z M70 50 L64 70 L76 60 Z" fill="#fff" opacity=".85"/></svg>`,
    hand: `<svg viewBox="0 0 64 40" fill="none" aria-hidden="true"><path d="M3 36 L22 12 L30 20 L42 4 L61 36" stroke="#fff" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M42 4 L38 16 L45 12 L48 20" stroke="#fff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`,
    swoosh: `<svg viewBox="0 0 120 16" fill="none" aria-hidden="true"><path d="M3 12 C35 2 80 1 117 6" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M14 14 C40 8 70 7 96 9" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".7"/></svg>`,
  };
  window.MTN = MTN;

  /* ---------- Suara notifikasi untuk customer ----------
     Sama seperti suara "pesanan baru" di panel Admin (lihat admin.js), tapi lebih sederhana: satu nada
     "ding" singkat, dibunyikan tiap ada notifikasi BARU (mis. DP diverifikasi, booking dikonfirmasi/
     dibatalkan) yang terdeteksi lewat sinkronisasi berkala (denyut) di startMyPulse() di bawah.
     Nyala/mati per perangkat (localStorage), lewat menu akun → "Suara notifikasi". Browser baru
     mengizinkan suara setelah halaman disentuh/diklik sekali (kebijakan browser). */
  const CS_SND_KEY = 'ann-cust-sound';
  const csSndOn = () => { try { return localStorage.getItem(CS_SND_KEY) !== '0'; } catch (e) { return true; } };
  let csActx = null;
  function csAudioCtx() {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    if (!csActx) { try { csActx = new C(); } catch (e) { return null; } }
    if (csActx.state === 'suspended') csActx.resume().catch(() => {});
    return csActx;
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => document.addEventListener(ev, () => { if (csSndOn()) csAudioCtx(); }, { capture: true, passive: true }));
  function csChime() {
    const c = csAudioCtx(); if (!c || c.state !== 'running') return;
    const t0 = c.currentTime + 0.03;
    const master = c.createGain(); master.gain.value = 0.7; master.connect(c.destination);
    [[1318.5, 0], [1568, 0.12]].forEach(([f, d]) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(master);
      const at = t0 + d;
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.5, at + 0.015); g.gain.exponentialRampToValueAtTime(0.001, at + 0.35);
      o.start(at); o.stop(at + 0.4);
    });
  }
  function csSndBtnState() {
    const on = csSndOn();
    const st = $('#csSndSt'), ic = $('#csSndIc'), sw = $('#csSndSw');
    if (st) st.textContent = on ? 'Nyala' : 'Mati di perangkat ini';
    if (ic) ic.className = `fa-solid ${on ? 'fa-volume-high' : 'fa-volume-xmark'}`;
    if (sw) sw.classList.toggle('on', on);
  }
  function csToggleSound() { try { localStorage.setItem(CS_SND_KEY, csSndOn() ? '0' : '1'); } catch (e) { /* abaikan */ } if (csSndOn()) csAudioCtx(); csSndBtnState(); }
  /* Dipanggil LANGSUNG oleh halaman lain (mis. checkout.js) untuk aksi instan milik customer sendiri
     ("pesanan diterima"), beda dari csChime di atas yang baru bunyi lewat sinkronisasi berkala (denyut). */
  window.UI && (window.UI.custChime = () => { if (csSndOn()) csChime(); });

  const LINKS = [
    { href: './', label: 'Beranda', key: 'home', icon: 'fa-house' },
    { href: 'katalog', label: 'Sewa Alat', key: 'katalog', icon: 'fa-campground' },
    { href: 'belanja', label: 'Beli Alat', key: 'belanja', icon: 'fa-bag-shopping' },
    { href: 'paket', label: 'Paket Sewa', key: 'paket', icon: 'fa-box-open' },
    { href: 'laundry', label: 'Laundry', key: 'laundry', icon: 'fa-jug-detergent' },
    { href: 'tentang', label: 'Tentang Kami', key: 'tentang', icon: 'fa-mountain-sun' },
    { href: 'ketentuan', label: 'Ketentuan', key: 'ketentuan', icon: 'fa-file-contract' },
    { href: 'kontak', label: 'Kontak', key: 'kontak', icon: 'fa-phone' },
  ];

  function renderHeader() {
    const el = $('#site-header'); if (!el) return;
    const s = DB.session();
    const notif = s ? DB.notifications(s.email) : [];
    const unread = notif.filter((n) => !n.read).length;
    const initials = s ? s.name.split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase() : '';
    el.outerHTML = `<header class="nav" id="nav">
      <div class="wrap nav-inner">
        <a class="brand" href="${url('./')}" aria-label="Annapurna Adventure — Beranda"><img src="${asset('assets/img/logo.png')}" alt="Annapurna Adventure"></a>
        <nav class="nav-links" aria-label="Menu utama">${LINKS.map((l) => `<a href="${url(l.href)}" class="${page === l.key ? 'active' : ''}">${l.label}</a>`).join('')}</nav>
        <div class="nav-actions">
          <span class="trip-wrap"><button class="trip-chip ${DB.trip() ? 'set' : ''}" id="tripChip" title="Tanggal sewa"><i class="fa-regular fa-calendar"></i><span>${DB.trip() ? D.fmtRange(DB.trip().start, DB.trip().end) : 'Pilih tanggal'}</span></button>${DB.trip() ? '<button type="button" class="trip-x" id="tripClear" aria-label="Hapus tanggal sewa" title="Hapus tanggal"><i class="fa-solid fa-xmark"></i></button>' : ''}</span>
          <button class="icon-btn" id="openSearch" aria-label="Cari produk"><i class="fa-solid fa-magnifying-glass"></i></button>
          <a class="icon-btn" href="${url('keranjang')}" aria-label="Keranjang"><i class="fa-solid fa-cart-shopping"></i><span class="dot" id="cartDot">0</span></a>
          ${s ? `
          <div class="dropdown" id="notifDd">
            <button class="icon-btn" data-dd aria-label="Notifikasi"><i class="fa-regular fa-bell"></i>${unread ? `<span class="dot" style="background:var(--orange)">${unread > 99 ? "99+" : unread}</span>` : ''}</button>
            <div class="dropdown-menu notif-menu nx-menu" id="nxBox"></div>
          </div>
          <div class="dropdown" id="userDd">
            <button class="user-chip" data-dd aria-label="Menu akun"><span class="av">${esc(initials)}</span><span class="nm">${esc(s.name.split(' ')[0])}</span><i class="fa-solid fa-chevron-down" style="font-size:10px"></i></button>
            <div class="dropdown-menu acc-menu">
              <div class="dropdown-head"><strong>${esc(s.name)}</strong><small>${esc(s.email)}</small></div><hr>
              ${DB.isStaff(s) ? `<a href="${url(DB.panelHome(s))}"><i class="fa-solid ${s.role === 'owner' ? 'fa-crown' : 'fa-gauge'}"></i> ${s.role === 'owner' ? 'Panel Owner' : 'Panel Admin'}</a>` : ''}
              <a href="${url('pesanan')}"><i class="fa-solid fa-receipt"></i> Pesanan Saya</a><a href="#" id="allNotif"><i class="fa-regular fa-bell"></i> Semua notifikasi</a>
              <a href="${url('pesanan?tab=riwayat')}"><i class="fa-solid fa-clock-rotate-left"></i> Riwayat Rental</a>
              <a href="${url('profil')}"><i class="fa-regular fa-user"></i> Profil & Alamat</a><hr>
              <div class="wm-sec">Perangkat ini</div>
              <a href="#" class="wm-dev" id="csSnd"><i class="fa-solid fa-volume-high" id="csSndIc"></i><span>Suara notifikasi<small id="csSndSt"></small></span><span class="wm-sw" id="csSndSw" aria-hidden="true"></span></a>
              <hr>
              <button class="item" id="logoutBtn"><i class="fa-solid fa-arrow-right-from-bracket"></i> Keluar</button>
            </div>
          </div>` : `<a class="btn btn-primary btn-sm btn-auth" href="${url('masuk')}">Masuk / Daftar</a>`}
          <button class="icon-btn nav-toggle" id="openDrawer" aria-label="Buka menu"><i class="fa-solid fa-bars"></i></button>
        </div>
      </div>
    </header>
    <div class="drawer" id="drawer" aria-hidden="true">
      <div class="drawer-bg" data-close-drawer></div>
      <aside class="drawer-panel" aria-label="Menu">
        <div class="dh"><img src="${asset('assets/img/logo.png')}" alt="Annapurna Adventure"><button class="icon-btn" data-close-drawer aria-label="Tutup menu"><i class="fa-solid fa-xmark"></i></button></div>
        ${LINKS.map((l) => `<a class="dl ${page === l.key ? 'active' : ''}" href="${url(l.href)}"><i class="fa-solid ${l.icon}"></i>${l.label}</a>`).join('')}
        <a class="dl ${page === 'belanja' ? 'active' : ''}" href="${url('belanja')}"><i class="fa-solid fa-bag-shopping"></i>Belanja Alat</a>
        <a class="dl" href="${url('keranjang')}"><i class="fa-solid fa-cart-shopping"></i>Keranjang</a>
        ${s ? `<a class="dl" href="${url('pesanan')}"><i class="fa-solid fa-receipt"></i>Pesanan Saya</a>
               <a class="dl" href="${url('profil')}"><i class="fa-regular fa-user"></i>Profil</a>
               ${DB.isStaff(s) ? `<a class="dl" href="${url(DB.panelHome(s))}"><i class="fa-solid ${s.role === 'owner' ? 'fa-crown' : 'fa-gauge'}"></i>${s.role === 'owner' ? 'Panel Owner' : 'Panel Admin'}</a>` : ''}
               <button class="btn btn-light btn-block" id="logoutBtn2">Keluar</button>`
             : `<a class="btn btn-primary btn-block" href="${url('masuk')}">Masuk</a><a class="btn btn-outline btn-block" style="margin-top:4px" href="${url('daftar')}">Daftar akun baru</a>`}
      </aside>
    </div>
    <div class="search-pop" id="searchPop" role="dialog" aria-label="Cari produk">
      <div class="box">
        <div class="row"><i class="fa-solid fa-magnifying-glass"></i><input id="searchInput" placeholder="Cari tenda, carrier, sleeping bag…" autocomplete="off"><button class="icon-btn" id="closeSearch" aria-label="Tutup pencarian"><i class="fa-solid fa-xmark"></i></button></div>
        <div class="res" id="searchRes"></div>
      </div>
    </div>`;
    bindHeader();
  }

  function bindHeader() {
    const nav = $('#nav');
    const onScroll = () => { nav.classList.toggle('is-scrolled', scrollY > 10); const t = $('#toTop'); t && t.classList.toggle('show', scrollY > 500); };
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
    updateCartDot();
    document.addEventListener('cart:change', updateCartDot);

    const drawer = $('#drawer');
    $('#openDrawer').addEventListener('click', () => { drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false'); });
    $$('[data-close-drawer]').forEach((b) => b.addEventListener('click', () => { drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); }));

    $$('.dropdown').forEach((dd) => {
      dd.querySelector('[data-dd]').addEventListener('click', (e) => { e.stopPropagation(); $$('.dropdown.open').forEach((o) => o !== dd && o.classList.remove('open')); dd.classList.toggle('open'); });
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('.dropdown')) $$('.dropdown.open').forEach((o) => o.classList.remove('open')); });

    const s = DB.session();
    const logout = () => { toast('Kamu sudah keluar.'); UI.serverLogout(url('./')); };
    $('#logoutBtn') && $('#logoutBtn').addEventListener('click', logout);
    $('#logoutBtn2') && $('#logoutBtn2').addEventListener('click', logout);
    if ($('#nxBox')) UI.notifMenu($('#nxBox'), s.email, renderHeader);
    $('#allNotif') && $('#allNotif').addEventListener('click', (e) => { e.preventDefault(); UI.notifCenter(s.email, () => {}); });
    $('#csSnd') && $('#csSnd').addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); csToggleSound(); });
    csSndBtnState();
    $('#tripChip') && $('#tripChip').addEventListener('click', () => UI.tripModal(() => location.reload()));
    $('#tripClear') && $('#tripClear').addEventListener('click', (e) => { e.stopPropagation(); DB.setTrip(null); UI.toast('Tanggal sewa dihapus.'); setTimeout(() => location.reload(), 500); });
    /* Setelah pesanan dibuat, tanggal sewa direset: beri tahu sekali supaya customer tidak bingung */
    try { sessionStorage.removeItem('annapurna:tripReset'); } catch (e) { /* abaikan */ }
    /* Checkout & pembayaran: fokus ke satu tombol bayar (tanpa menu bawah, Asisten Trip & tombol ke atas) supaya isian tidak tertutup di HP */
    if (FOCUS_PAGES.includes(page)) document.body.classList.add('flow-focus');
    /* Detail produk di HP: cukup bar "Sewa / Beli" di bawah (seperti aplikasi belanja), menu bawah tidak ditampilkan */
    else if (/\/produk\/?$/.test(location.pathname)) document.body.classList.add('pd-focus'); /* halaman produk memakai data-page "katalog" */
    else bottomNav(s);
    remindCustomer(s);
    setTimeout(() => pwCard(s), 0);
    if (s && s.role === 'customer') startMyPulse(s);   /* status pesanan & notifikasi terbarui sendiri (tanpa refresh) */

    const pop = $('#searchPop'), inp = $('#searchInput'), res = $('#searchRes');
    const open = (q) => { pop.classList.add('open'); inp.value = q || ''; draw(); setTimeout(() => inp.focus(), 30); };
    const close = () => pop.classList.remove('open');
    const draw = () => {
      const q = inp.value.trim().toLowerCase();
      const cats = DB.categories();
      const list = DB.products().filter((p) => !q || p.name.toLowerCase().includes(q) || (cats.find((c) => c.id === p.cat) || {}).name.toLowerCase().includes(q)).slice(0, 8);
      res.innerHTML = list.length ? list.map((p) => `<a href="${url('produk?id=' + p.id)}"><img src="${asset(p.img)}" alt=""><div><strong>${esc(p.name)}</strong><small>${p.rent ? rupiah(p.rent) + ' / malam' : 'Beli ' + rupiah(p.price)}</small></div></a>`).join('')
        + (q ? `<a href="${url('katalog?q=' + encodeURIComponent(q))}" style="justify-content:center;color:var(--g700);font-weight:600">Lihat semua hasil untuk “${esc(q)}”</a>` : '')
        : `<div class="empty">Tidak ada alat yang cocok dengan “${esc(q)}”. Coba kata lain, misalnya “tenda” atau “matras”.</div>`;
    };
    $('#openSearch').addEventListener('click', () => open());
    $('#closeSearch').addEventListener('click', close);
    pop.addEventListener('click', (e) => { if (e.target === pop) close(); });
    inp.addEventListener('input', draw);
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Enter') location.href = url('katalog?q=' + encodeURIComponent(inp.value.trim()));
    });
    window.openSearch = open;
  }

  function updateCartDot() { const d = $('#cartDot'); if (d) { const n = Cart.count(); d.textContent = n; } }

  function renderFooter() {
    const el = $('#site-footer'); if (!el) return;
    const st = DB.settings(); const name = st.storeName || 'Annapurna Adventure'; const soc = DB.socials(st);
    const socA = (x, inner, cls = '') => (x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener"${cls}>${inner}</a>` : `<span${cls}>${inner}</span>`);
    el.outerHTML = `<footer class="footer">
      <div class="wrap footer-grid">
        <div>
          <img class="flogo" src="${asset('assets/img/logo-white.png')}" alt="${esc(name)}">
          <p>${esc(name)} Shop &amp; Rental. Sewa mudah, harga bersahabat, kenangan tak terlupakan. Teman terbaik setiap petualanganmu!</p>
        </div>
        <details class="f-col" open>
          <summary><h5>Menu</h5></summary>
          <ul>${LINKS.map((l) => `<li><a href="${url(l.href)}">${l.label}</a></li>`).join('')}<li><a href="${url('./#layanan')}">Jasa Tenda</a></li><li><a href="${url('kontak#cek-pesanan')}">Cek Status Pesanan</a></li></ul>
        </details>
        <details class="f-col" open>
          <summary><h5>Kontak</h5></summary>
          <ul class="kontak">
            <li><i class="fa-solid fa-wand-magic-sparkles"></i><button type="button" class="link-btn f-ai" data-ai-open>Tanya Asisten Trip (instan, 24 jam)</button></li>
            ${st.phone || st.whatsapp ? `<li><i class="fa-brands fa-whatsapp"></i><a href="${waLink()}" target="_blank" rel="noopener">${esc(st.phone || st.whatsapp)}</a></li>` : ''}
            ${soc.map((x) => `<li><i class="${x.icon}"></i>${socA(x, esc(x.text))}</li>`).join('')}
            ${st.email ? `<li><i class="fa-solid fa-envelope"></i><a href="mailto:${esc(st.email)}">${esc(st.email)}</a></li>` : ''}
            ${st.hours ? `<li><i class="fa-regular fa-clock"></i><span>${esc(st.hours)}</span></li>` : ''}
            ${st.address ? `<li><i class="fa-solid fa-location-dot"></i><a href="${url('kontak#lokasi')}">${esc(st.address)}</a></li>` : ''}
          </ul>
        </details>
        <div>
          <h5>Ikuti Kami</h5>
          <div class="soc">${soc.filter((x) => x.url).map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener" aria-label="${esc(x.label)}" title="${esc(x.label)}"><i class="${x.icon}"></i></a>`).join('')}</div>
          <div class="f-deco"><span style="color:#b9d3a6">${MTN.line}</span><span class="script">Jangan Cuma Mimpi,<br>Rasakan Petualangannya!</span></div>
        </div>
      </div>
      <div class="wrap footer-bottom"><span>© ${new Date().getFullYear()} ${esc(name)}</span><span><a href="${url('ketentuan')}">Ketentuan Sewa</a> &nbsp;·&nbsp; <a href="${url('privasi')}">Kebijakan Privasi</a> &nbsp;·&nbsp; <a href="${url('tentang#faq')}">FAQ</a></span></div>
    </footer>
    <button class="to-top" id="toTop" aria-label="Kembali ke atas"><i class="fa-solid fa-arrow-up"></i></button>`;
    $('#toTop').addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));
    /* HP: kolom Menu & Kontak di footer dilipat (tekan judulnya untuk membuka) supaya footer tidak terlalu panjang */
    /* Ikuti ukuran layar setiap saat (termasuk saat HP diputar / jendela diubah ukurannya): HP = tertutup, laptop = terbuka */
    const fq = matchMedia('(max-width: 640px)');
    const syncFoot = () => document.querySelectorAll('.footer details.f-col').forEach((d) => { d.open = !fq.matches; });
    syncFoot(); (fq.addEventListener ? fq.addEventListener('change', syncFoot) : fq.addListener(syncFoot));
    /* HP: tombol melayang (Asisten Trip) disembunyikan sementara saat layar digeser, muncul lagi saat berhenti,
       supaya tidak menutupi tombol "Sewa" / "Beli" di kartu yang sedang dilihat */
    let scrT = null;
    addEventListener('scroll', () => { if (!fq.matches) return; document.body.classList.add('is-scrolling'); clearTimeout(scrT); scrT = setTimeout(() => document.body.classList.remove('is-scrolling'), 700); }, { passive: true });
  }

  /* ---------- Pembaruan otomatis untuk customer ----------
     Tiap ±30 detik (±90 detik bila tab tidak dilihat) halaman memanggil GET api/pesanan/denyut: satu jawaban kecil berisi
     tanda perubahan pesanan & notifikasi milik akun ini. Hanya bila tanda berubah (mis. admin memverifikasi pembayaran),
     pesanan & notifikasi diambil ulang, lalu halaman digambar ulang lewat event 'ann:orders' (dipakai Pesanan Saya).
     Ditunda selama ada jendela (modal) terbuka supaya isian tidak terganggu. */
  /* Sesi login di server sudah habis (mis. tab HP lama terbuka di latar belakang) padahal data lama masih tersimpan di perangkat:
     tanpa ini halaman tampil data usang selamanya. Keluarkan akun & arahkan masuk lagi supaya status pesanan tidak menyesatkan. */
  let expiredShown = false;
  function sessionExpired() {
    if (expiredShown) return; expiredShown = true;
    try { toast('Sesi login berakhir. Silakan masuk lagi supaya status pesananmu terbaru.', 'err'); } catch (e) { /* abaikan */ }
    DB.clearSession();
    setTimeout(() => location.replace(url('masuk?next=' + encodeURIComponent(location.pathname.split('/').pop() + location.search))), 1800);
  }
  let myPulseOn = false;
  function startMyPulse(s) {
    if (myPulseOn || !window.Api) return;
    myPulseOn = true;
    let sig0 = null, busy = false, last = Date.now();
    const own = (x) => x.customer && String(x.customer.email || '').toLowerCase() === String(s.email || '').toLowerCase();
    const tick = async () => {
      if (busy) return; busy = true; last = Date.now();
      try {
        const r = await Api.get('api/pesanan/denyut', { redirectOn401: false });
        if (r && r.status === 401) { sessionExpired(); return; }
        const sig = r && r.ok && r.raw && r.raw.sig;
        if (!sig) return;
        if (sig0 === null) { sig0 = sig; return; }          /* pertama kali: data halaman ini sudah termuat */
        if (sig === sig0 || document.querySelector('.modal')) return;
        const unreadBefore = DB.notifications(s.email).filter((n) => !n.read).length;
        const o = await Api.get('api/pesanan', { redirectOn401: false });
        if (o && o.ok && o.data && Array.isArray(o.data.bookings)) {
          DB.mergeServer('bookings', o.data.bookings, { prune: own });
          DB.mergeServer('sales', o.data.sales || [], { prune: own });
        }
        const a = await Api.get('api/akun/data', { redirectOn401: false });
        if (a && a.ok && a.raw) DB.applyServer(a.raw);
        sig0 = sig;
        renderHeader();
        /* Bunyi notifikasi hanya kalau jumlah belum-dibaca benar-benar bertambah (ada notifikasi baru beneran),
           bukan tiap kali ada perubahan data apa pun (mis. staf isi ongkir), supaya tidak bising. */
        if (csSndOn() && DB.notifications(s.email).filter((n) => !n.read).length > unreadBefore) csChime();
        document.dispatchEvent(new CustomEvent('ann:orders', { detail: { customer: true } }));
      } catch (e) { /* jaringan putus: coba lagi di putaran berikut */ } finally { busy = false; }
    };
    setInterval(() => { if (Date.now() - last >= (document.hidden ? 90e3 : 30e3)) tick(); }, 5e3);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 10e3) tick(); });
    tick();
  }
  /* Akun belum punya kata sandi (dibuat otomatis saat checkout / lewat Google) → tawarkan buat kata sandi (opsional).
     hasPassword=false datang dari server; needsPassword hanya untuk akun lokal saat server tidak tersedia. */
  function pwCard(s) {
    const srv = !!s && s.role === 'customer' && s.hasPassword === false;
    /* Tidak ditampilkan di halaman pembayaran supaya customer fokus membayar; muncul di Pesanan Saya setelah bukti terkirim.
       Di Profil, akun server memakai form Ganti Kata Sandi yang sudah menyesuaikan (tanpa kata sandi lama). */
    if (!s || !(srv || s.needsPassword) || !['pesanan', 'profil'].includes(page) || (srv && page === 'profil')) return;
    let skip = false; try { skip = sessionStorage.getItem('ann-pw-skip') === '1'; } catch (e) { skip = false; }
    const root = document.getElementById('root') || document.getElementById('list');
    if (skip || !root || document.getElementById('pwCard')) return;
    root.insertAdjacentHTML('beforebegin', `<div class="card pw-card" id="pwCard"><span class="pw-ic"><i class="fa-solid fa-user-check"></i></span><div class="pw-t"><strong>Buat kata sandi untuk akunmu</strong><small>Akunmu belum punya kata sandi. Buat sekarang supaya nanti bisa masuk lagi dengan ${esc(s.email)} dan kata sandi ini.</small></div>
      <form class="pw-f" id="pwF"><input class="input" type="password" id="pwNew" placeholder="Kata sandi baru (min. 6 karakter)" autocomplete="new-password"><button class="btn btn-primary btn-sm">Simpan</button><button type="button" class="btn btn-ghost btn-sm" id="pwSkip">Nanti saja</button></form></div>`);
    $('#pwF').addEventListener('submit', async (e) => {
      e.preventDefault(); const v = $('#pwNew').value;
      if (v.length < 6) { $('#pwNew').classList.add('err'); toast('Kata sandi minimal 6 karakter.', 'err'); return; }
      if (srv) {
        /* Disimpan di server (tanpa kata sandi lama, karena akun ini memang belum punya) */
        const r = await Api.busy($('#pwF button.btn-primary'), () => Api.changePassword('', v), 'Menyimpan…'); if (!r) return;
        if (!r.ok) { toast(r.msg || 'Kata sandi belum tersimpan. Coba lagi.', 'err'); return; }
        const cur = DB.session(); if (cur) { cur.hasPassword = true; cur.needsPassword = false; try { localStorage.setItem('annapurna:session', JSON.stringify(cur)); } catch (_) { /* abaikan */ } }
      } else DB.setOwnPassword(v);
      $('#pwCard').remove(); toast('Kata sandi tersimpan. Berikutnya kamu bisa masuk dengan email dan kata sandi ini.');
    });
    $('#pwSkip').addEventListener('click', () => { $('#pwCard').remove(); try { sessionStorage.setItem('ann-pw-skip', '1'); } catch (e) { /* abaikan */ } });
  }
  /* Menu bawah untuk HP */
  function bottomNav(s) {
    if (document.getElementById('bnav')) return;
    const cart = DB.cart().reduce((a, c) => a + c.qty, 0);
    /* Menu bawah HP: Beranda · Sewa · Beli · Laundry · Pesanan · Akun. Keranjang ada di navbar atas (ikon + jumlah). */
    /* Header HP hanya logo, cari & keranjang: notifikasi belum dibaca ditandai di menu Akun (daftar notifikasi ada di halaman Profil) */
    const unreadN = s ? DB.notifications(s.email).filter((n) => !n.read).length : 0;
    const items = [['./', 'Beranda', 'fa-house', 'home'], ['katalog', 'Sewa', 'fa-campground', 'katalog'], ['belanja', 'Beli', 'fa-bag-shopping', 'belanja'], ['laundry', 'Laundry', 'fa-jug-detergent', 'laundry'], ['pesanan', 'Pesanan', 'fa-receipt', 'pesanan'], [s ? 'profil' : 'masuk', s ? 'Akun' : 'Masuk', s ? 'fa-user' : 'fa-right-to-bracket', s ? 'profil' : 'masuk']];
    document.body.insertAdjacentHTML('beforeend', `<nav class="bnav" id="bnav" aria-label="Menu bawah">${items.map(([h, l, ic, k]) => `<a href="${url(h)}" class="${page === k || (k === 'katalog' && (page === 'produk' || page === 'paket')) ? 'on' : ''}"${page === k ? ' aria-current="page"' : ''}><i class="fa-solid ${ic}"></i>${k === 'profil' && unreadN ? `<em class="bn-dot">${unreadN > 9 ? '9+' : unreadN}</em>` : ''}<span>${l}</span></a>`).join('')}</nav>`);
    document.body.classList.add('has-bnav');
  }
  /* Pengingat otomatis untuk customer: H-1 & hari-H ambil, H-1 & hari-H kembali, terlambat */
  function remindCustomer(s) {
    if (!s || DB.isStaff(s)) return;
    const T = D.today(), TM = D.addDays(T, 1); const st = DB.settings(); const sent = DB.get('custNotices');
    const mine = DB.bookings().filter((b) => b.customer.email === s.email || b.userEmail === s.email);
    const urgent = [];
    const push = (key, title, text, link, bar) => { if (!sent.includes(key)) { DB.notify(s.email, title, text, link); sent.push(key); } if (bar) urgent.push(bar); };
    mine.forEach((b) => {
      if (b.status === 'dikonfirmasi' && b.start === TM) push(`${b.id}|ambil-1|${T}`, 'Besok jadwal ambil barang', `${NO(b)}: ambil barang besok ${D.fmtDate(b.start, true)} di toko (${st.hours}). Bawa kartu identitas asli.`, `pesanan?id=${b.id}`);
      if (b.status === 'dikonfirmasi' && b.start === T) push(`${b.id}|ambil|${T}`, 'Hari ini jadwal ambil barang', `${NO(b)}: barang siap diambil hari ini di toko (${st.hours}). Tunjukkan nota & kartu identitas.`, `invoice?id=${b.id}`, { ic: 'fa-store', t: `<b>Hari ini jadwal ambil ${NO(b)}.</b> Toko buka ${esc(st.hours)} — bawa kartu identitas & tunjukkan nota.`, a: [`invoice?id=${b.id}`, 'Lihat nota'] });
      if (b.status === 'disewa' && b.end === TM) push(`${b.id}|kembali-1|${T}`, 'Besok jadwal pengembalian', `${NO(b)}: kembalikan barang besok ${D.fmtDate(b.end, true)}${st.lateAfterReturnTime ? `, paling lambat pukul ${st.returnTime}` : ''}. Butuh lebih lama? Ajukan perpanjangan.`, `pesanan?id=${b.id}`);
      if (b.status === 'disewa' && b.end === T) push(`${b.id}|kembali|${T}`, 'Hari ini jadwal pengembalian', `${NO(b)}: kembalikan barang hari ini${st.lateAfterReturnTime ? ` paling lambat pukul ${st.returnTime}` : ''} agar tidak kena denda.`, `pesanan?id=${b.id}`, { ic: 'fa-rotate-left', t: `<b>Hari ini jadwal pengembalian ${NO(b)}${st.lateAfterReturnTime ? `, paling lambat pukul ${esc(st.returnTime)}` : ''}.</b> Butuh lebih lama? Ajukan perpanjangan.`, a: [`pesanan?id=${b.id}`, 'Perpanjang / lihat pesanan'] });
      if (b.status === 'disewa' && b.end < T) push(`${b.id}|telat|${T}`, 'Pengembalian terlambat', `${NO(b)} sudah lewat ${D.diffDays(b.end, T)} hari dari jadwal kembali. Segera kembalikan agar denda tidak bertambah.`, `pesanan?id=${b.id}`, { ic: 'fa-triangle-exclamation', bad: true, t: `<b>${NO(b)} terlambat ${D.diffDays(b.end, T)} hari.</b> Segera kembalikan ke toko agar denda tidak bertambah.`, a: [waLink(`Halo Annapurna, saya mau mengembalikan ${NO(b)}`), 'Hubungi toko'] });
    });
    DB.set('custNotices', sent.slice(-300));
    const hideKey = 'ann-bar-' + T;
    let hidden = false; try { hidden = sessionStorage.getItem(hideKey) === '1'; } catch (e) { hidden = false; }
    if (urgent.length && !hidden && !document.getElementById('remBar')) {
      const u = urgent[0];
      const nav = document.getElementById('nav');
      nav && nav.insertAdjacentHTML('afterend', `<div class="rem-bar ${u.bad ? 'bad' : ''}" id="remBar"><div class="wrap"><i class="fa-solid ${u.ic}"></i><span>${u.t}${urgent.length > 1 ? ` <small>(+${urgent.length - 1} pengingat lain)</small>` : ''}</span><a class="btn btn-sm ${u.bad ? 'btn-light' : 'btn-primary'}" href="${/^https?:/.test(u.a[0]) ? u.a[0] : url(u.a[0])}" ${/^https?:/.test(u.a[0]) ? 'target="_blank" rel="noopener noreferrer"' : ''}>${u.a[1]}</a><button class="icon-btn" id="remX" aria-label="Tutup"><i class="fa-solid fa-xmark"></i></button></div></div>`);
      const hideBar = () => { const el = document.getElementById('remBar'); if (el) el.remove(); try { sessionStorage.setItem(hideKey, '1'); } catch (e) { /* abaikan */ } };
      document.getElementById('remX').addEventListener('click', hideBar);
      /* Tombol aksi (mis. "Lihat nota") = pengingat sudah dibaca → langsung disembunyikan, tidak perlu menekan × */
      document.querySelectorAll('#remBar a').forEach((a) => a.addEventListener('click', hideBar));
    }
  }

  function requireLogin() {
    if (DB.session()) return DB.session();
    location.replace(url('masuk?next=' + encodeURIComponent(location.pathname.split('/').pop() + location.search)));
    return null;
  }

  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce && 'IntersectionObserver' in window) document.documentElement.classList.add('motion');
  let io;
  function reveal(root) {
    root = root || document;
    const els = [...root.querySelectorAll('[data-reveal]:not(.in), [data-reveal-group]:not(.in)')];
    if (!document.documentElement.classList.contains('motion')) { els.forEach((e) => e.classList.add('in')); return; }
    io = io || new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting) return;
      const el = en.target;
      if (el.hasAttribute('data-reveal-group')) [...el.children].forEach((c, i) => c.style.setProperty('--i', Math.min(i, 8)));
      el.classList.add('in'); io.unobserve(el);
    }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    els.forEach((e) => io.observe(e));
  }
  function parallax() {
    const layers = [...document.querySelectorAll('.hero-bg')];
    if (!layers.length || reduce) return;
    let ticking = false;
    const run = () => {
      const vh = innerHeight;
      layers.forEach((l) => {
        const box = l.parentElement.getBoundingClientRect();
        if (box.bottom < 0 || box.top > vh) return;
        const k = l.classList.contains('hero-bg') ? 0.28 : 0.12;
        const y = l.classList.contains('hero-bg') ? -box.top * k : (box.top + box.height / 2 - vh / 2) * -k;
        l.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      });
      ticking = false;
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(run); } }, { passive: true });
    addEventListener('resize', run); run();
  }
  const startMotion = () => setTimeout(() => { reveal(); parallax(); document.documentElement.classList.add('ready'); }, 0);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startMotion); else startMotion();

  window.Site = { renderHeader, renderFooter, requireLogin, sessionExpired, reveal, MTN };
  renderHeader();
  renderFooter();
})();
