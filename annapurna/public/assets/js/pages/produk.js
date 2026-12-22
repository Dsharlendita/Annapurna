(function () {
  const { DB, Rules, D, rupiah } = Ann; const { $, $$, esc, asset, param, toast, Cart, stars, productCard, bindProductActions, dateGuard, waLink } = UI;
  const p = DB.product(param('id'));
  const root = $('#root');
  if (!p || (!DB.isActiveProduct(p) && !DB.isStaff(DB.session()))) {
    root.innerHTML = `<div class="empty-state"><div class="ic"><i class="fa-solid fa-tent"></i></div><h3>Produk tidak ditemukan</h3><p>Produk ini mungkin sudah tidak tersedia. Lihat alat lain di katalog.</p><a class="btn btn-primary" href="katalog">Buka katalog</a></div>`;
    return;
  }
  document.title = `${p.name} — Annapurna Adventure`;
  const cat = DB.categories().find((c) => c.id === p.cat) || { name: '' };
  const st = DB.settings();
  let mode = param('mode') === 'beli' && p.price ? 'buy' : p.rent ? 'rent' : 'buy';
  /* Galeri hanya berisi foto barang ini sendiri (bukan foto barang lain di kategori yang sama, supaya tidak menyesatkan) */
  /* Foto geser: foto utama + maks. 8 foto lain, lalu foto varian (mis. per warna) yang belum ada di situ */
  const gallery = [p.img, ...(p.gallery || [])].filter((v, i, a) => v && a.indexOf(v) === i).slice(0, 9);
  const slides = [...gallery, ...Object.values((DB.hasVariant(p) && p.variant.imgs) || {})].filter((v, i, a) => v && a.indexOf(v) === i);

  const detailRows = [
    ['Merek', p.brand], ['Kode barang', p.sku], ['Kategori', cat.name], ['Warna', p.color], ['Bahan', p.material], ['Berat', p.weight], ['Ukuran / kapasitas', p.dimension],
    ...(DB.isVar2(p) ? DB.variantAxes(p).map((x) => [x.label, x.values.join(', ')]) : [[DB.hasVariant(p) ? p.variant.label : 'Pilihan ukuran', DB.hasVariant(p) ? p.variant.options.map((o) => o.name).join(', ') : '']]),
    ...Object.entries(p.attrs || {}).map(([k, v]) => [(DB.attributes(true).find((a) => a.id === k) || { name: '' }).name, v]).filter(([k]) => k),
    ['Status', DB.condRentable(p.cond) ? '' : `${p.cond} — sementara tidak bisa disewa`], ['Kelengkapan', p.includes], ['Minimal sewa', p.rent && p.minDays > 1 ? `${p.minDays} malam` : ''],
    ['Jaminan', p.deposit ? rupiah(p.deposit) + ' (dikembalikan saat barang kembali)' : ''],
    ...(p.specsExtra || []).map((x) => [x.label, x.value]),
  ].filter(([, v]) => v).map(([k, v]) => [k, esc(v)]);
  const alts = p.brand ? DB.products().filter((x) => x.id !== p.id && x.cat === p.cat && x.brand && x.brand !== p.brand && (p.rent ? x.rent : x.price)).slice(0, 4) : [];
  const stx = DB.settings();
  /* Info penting: ringkas & hanya di satu tempat (ketentuan lengkap ada di halaman Ketentuan) */
  const infoRows = (p.rent ? [
    ['fa-id-card', 'Bawa identitas asli', 'KTP / KTM / SIM asli dititipkan selama masa sewa.'],
    ['fa-wallet', `DP ${stx.dpPercent}% saat booking`, 'Sisanya dilunasi saat mengambil barang.'],
    ['fa-clock', 'Batas pengembalian', `Tanggal kembali${stx.lateAfterReturnTime ? ` pukul ${esc(String(stx.returnTime).replace(':', '.'))} WIB` : ''}. Terlambat dikenakan biaya ${esc(DB.lateFeeText())}.`],
    ['fa-rotate-left', 'Pembatalan', `Paling lambat H-${stx.cancelDays}: DP dikembalikan ${stx.refundPercent ?? 100}%. Lewat dari itu DP hangus.`],
  ] : [
    ['fa-store', 'Ambil di toko atau dikirim', `${esc(stx.hours)}. Tunjukkan nota digital saat mengambil.`],
    ['fa-wallet', 'Bayar penuh saat checkout', `${stx.banks.map((b) => b.bank).join(', ')} atau QRIS.`],
]).concat(p.includes ? [['fa-box-open', 'Isi / kelengkapan', esc(p.includes)]] : [])
    .concat(DB.hasVariant(p) && p.dimension ? [['fa-ruler', 'Panduan ukuran', esc(p.dimension)]] : []);
  let selSize = null;
  /* Breadcrumb & menu aktif ikut mode: dibuka dari Beli Alat → "Beli Alat", dari Sewa Alat → "Sewa Alat" */
  const crumbs = () => { const buy = mode === 'buy'; const base = buy ? 'belanja' : 'katalog';
    return `<a href="./">Beranda</a><span>/</span><a href="${base}">${buy ? 'Beli Alat' : 'Sewa Alat'}</a><span>/</span><a href="${base}?cat=${encodeURIComponent(p.cat)}">${esc(cat.name)}</a><span>/</span><span>${esc(p.name)}</span>`; };
  const syncNav = () => { const key = mode === 'buy' ? 'belanja' : 'katalog';
    document.querySelectorAll('.nav-links a, .drawer a').forEach((a) => { const h = (a.getAttribute('href') || '').split('?')[0].replace(/\/$/, ''); if (/(^|\/)(katalog|belanja)$/.test(h)) a.classList.toggle('active', h.endsWith(key)); });
    document.querySelectorAll('#bnav a').forEach((a) => { const h = (a.getAttribute('href') || '').split('?')[0]; if (/(katalog|belanja)$/.test(h)) a.classList.toggle('on', h.endsWith(key)); });
    const c = document.getElementById('pdCrumbs'); if (c) c.innerHTML = crumbs(); };
  root.innerHTML = `
    <div class="crumbs dark" id="pdCrumbs">${crumbs()}</div>
    <div class="detail" style="margin-top:14px">
      <div>
        <div class="gallery">
          <div class="main pg" id="pg" ${slides.length > 1 ? 'tabindex="0" aria-roledescription="carousel" aria-label="Foto barang, geser untuk melihat foto lain"' : ''}>
            <div class="pg-track" id="pgTrack">${slides.map((g, i) => `<div class="pg-slide" aria-hidden="${i ? 'true' : 'false'}"><img ${i ? 'loading="lazy" decoding="async"' : 'id="mainImg" fetchpriority="high"'} src="${asset(g)}" alt="${esc(p.name)}${i ? ' · foto ' + (i + 1) : ''}" draggable="false"></div>`).join('')}</div>
            ${slides.length > 1 ? `<button type="button" class="pg-nav prev" id="pgPrev" aria-label="Foto sebelumnya"><i class="fa-solid fa-chevron-left"></i></button><button type="button" class="pg-nav next" id="pgNext" aria-label="Foto berikutnya"><i class="fa-solid fa-chevron-right"></i></button>
            <span class="pg-count" id="pgCount">1/${slides.length}</span><div class="pg-dots" id="pgDots">${slides.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}${(() => { const ab = DB.autoBadge(p, mode === 'buy' ? 'buy' : 'rent'); const ic = { terlaris: 'fa-fire', hampir: 'fa-hourglass-half', rating: 'fa-star', penuh: 'fa-ban' }; return ab ? `<span class="pc-badge auto ${ab.key} pd-badge-l" title="${esc(ab.title)}"><i class="fa-solid ${ic[ab.key]}"></i> ${ab.label}</span>` : ''; })()}${p.badge ? `<span class="pc-badge adm pd-badge-r" style="background:${DB.badgeColor(p.badge)};color:${DB.contrastText(DB.badgeColor(p.badge))}">${esc(p.badge)}</span>` : ''}</div>
          <div class="thumbs" ${slides.length > 1 ? '' : 'hidden'}>${slides.map((g, i) => `<button class="${i === 0 ? 'active' : ''}" data-img="${asset(g)}" data-i="${i}" aria-label="Foto ${i + 1}"><img loading="lazy" decoding="async" src="${asset(g)}" alt=""></button>`).join('')}</div>
        </div>
        <div class="calendar" id="calBox"></div>
      </div>
      <div>
        <span class="pill green plain">${esc(cat.name)}</span>
        <h1 style="margin-top:10px">${esc(p.name)}</h1>
        <div class="meta">${stars(p.rating, false)}<a href="#ulasan" class="link" style="font-size:inherit">${p.reviews ? `${Number(p.rating).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} · ${p.reviews} ulasan` : 'Belum ada ulasan'}</a></div>
        <div class="price-box">
          ${p.rent ? Rules.tierRows(Rules.productTiers(p)).filter((x) => x.price).map((x) => `<div><small>${esc(x.name)}</small><span class="pb-val"><strong>${rupiah(x.price)}</strong>${x.days === 1 ? '<small>/ malam</small>' : ''}</span></div>`).join('') : ''}
          ${p.price ? `<div><small>Harga beli</small><strong id="buyPriceTop">${UI.priceText(p)}</strong></div>` : ''}
        </div>
        <p style="color:var(--ink-2)">${esc(p.desc || '')}</p>
        <ul class="spec-list">${(p.specs || []).map((s) => `<li><i class="fa-solid fa-check"></i>${esc(s)}</li>`).join('')}</ul>

        ${p.rent && p.price ? `<div class="mode-switch" role="tablist">
          <button data-m="rent"><i class="fa-solid fa-campground"></i> Sewa</button>
          <button data-m="buy"><i class="fa-solid fa-bag-shopping"></i> Beli</button>
        </div>` : ''}
        <div id="orderBox"></div>
      </div>
    </div>

    <div class="card info-rent" id="ketentuan" style="margin-top:36px"><div class="card-title"><i class="fa-solid fa-circle-info"></i> Info penting sebelum ${p.rent ? 'sewa' : 'beli'}</div><ul class="ir-list">${infoRows.map(([ic, t, d]) => `<li><span class="ir-ic"><i class="fa-solid ${ic}"></i></span><div><b>${t}</b><small>${d}</small></div></li>`).join('')}</ul><a class="link" href="ketentuan" style="display:inline-block;margin-top:12px;font-size:14px">Baca ketentuan lengkap <i class="fa-solid fa-arrow-right"></i></a></div>
    ${alts.length ? `<div class="card alt-brands" style="margin-top:36px"><div class="card-title"><i class="fa-solid fa-code-compare"></i> Pilihan merek lain untuk ${esc(cat.name.toLowerCase())}</div><div class="alt-list">${alts.map((x) => `<a class="alt-it" href="produk?id=${x.id}"><img loading="lazy" decoding="async" src="${asset(x.img)}" alt=""><span><small>${esc(x.brand)}</small><b>${esc(x.name)}</b><em>${x.rent ? `${rupiah(x.rent)}/malam` : rupiah(x.price)}${x.attrs && x.attrs['at-kapasitas'] ? ` · ${esc(x.attrs['at-kapasitas'])}` : ''}</em></span></a>`).join('')}</div></div>` : ''}
    ${detailRows.length ? `<div class="card prod-detail" style="margin-top:36px"><div class="card-title"><i class="fa-solid fa-list-check"></i> Detail produk</div><table class="spec-tbl">${detailRows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</table></div>` : ''}

    <section class="card rv-sec" id="ulasan" style="margin-top:18px"></section>

    <div class="sec-head" style="margin-top:48px"><h2 class="sec-title">Alat lain yang sering disewa bersama</h2><a class="link" href="katalog">Lihat semua <i class="fa-solid fa-arrow-right"></i></a></div>
    <div class="prod-grid cols-4" id="related"></div>`;

  /* ---- Galeri geser: jari / mouse (geser), panah, tombol keyboard ← →, gambar kecil, titik penanda ---- */
  let pgI = 0; const N = slides.length; const track = $('#pgTrack'), pgEl = $('#pg');
  function pgGo(i, anim = true) {
    pgI = Math.max(0, Math.min(N - 1, i)); if (!track) return;
    track.style.transition = anim ? '' : 'none'; track.style.transform = `translate3d(${-pgI * 100}%, 0, 0)`;
    track.querySelectorAll('.pg-slide').forEach((s0, k) => s0.setAttribute('aria-hidden', k === pgI ? 'false' : 'true'));
    $$('.thumbs button').forEach((x) => x.classList.toggle('active', +x.dataset.i === pgI));
    const at = $('.thumbs button.active'); if (at && at.scrollIntoView && at.parentElement.scrollWidth > at.parentElement.clientWidth) at.parentElement.scrollTo({ left: at.offsetLeft - 8, behavior: 'smooth' });
    if ($('#pgCount')) $('#pgCount').textContent = `${pgI + 1}/${N}`;
    $$('#pgDots i').forEach((d, k) => d.classList.toggle('on', k === pgI));
    if ($('#pgPrev')) { $('#pgPrev').disabled = pgI === 0; $('#pgNext').disabled = pgI === N - 1; }
  }
  $$('.thumbs button').forEach((b) => b.addEventListener('click', () => pgGo(+b.dataset.i)));
  if (N > 1 && track) {
    $('#pgPrev').addEventListener('click', () => pgGo(pgI - 1)); $('#pgNext').addEventListener('click', () => pgGo(pgI + 1));
    pgEl.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') { e.preventDefault(); pgGo(pgI - 1); } if (e.key === 'ArrowRight') { e.preventDefault(); pgGo(pgI + 1); } });
    let x0 = null, y0 = 0, dx = 0, drag = false, lock = null;
    pgEl.addEventListener('pointerdown', (e) => { if (e.target.closest('.pg-nav, .pc-badge')) return; x0 = e.clientX; y0 = e.clientY; dx = 0; drag = false; lock = null; });
    pgEl.addEventListener('pointermove', (e) => {
      if (x0 == null) return; dx = e.clientX - x0; const dy = e.clientY - y0;
      if (lock == null && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) lock = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; /* geser naik-turun tetap menggulir halaman */
      if (lock !== 'x') return; drag = true; pgEl.classList.add('dragging');
      const edge = (pgI === 0 && dx > 0) || (pgI === N - 1 && dx < 0) ? 0.35 : 1; /* mentok di ujung: terasa "berat" */
      track.style.transition = 'none'; track.style.transform = `translate3d(calc(${-pgI * 100}% + ${dx * edge}px), 0, 0)`;
    });
    const end = () => { if (x0 == null) return; const w = pgEl.clientWidth || 1; x0 = null; pgEl.classList.remove('dragging');
      if (drag) pgGo(Math.abs(dx) > w * 0.18 ? pgI + (dx < 0 ? 1 : -1) : pgI); };
    pgEl.addEventListener('pointerup', end); pgEl.addEventListener('pointercancel', end); pgEl.addEventListener('pointerleave', end);
    pgEl.addEventListener('click', (e) => { if (drag) { e.preventDefault(); e.stopPropagation(); drag = false; } }, true);
    pgGo(0, false);
  }
  /* Foto per varian (mis. per warna): saat customer memilih, foto utama berganti ke foto varian itu */
  const VI = (DB.hasVariant(p) && p.variant.imgs) || {};
  if (Object.keys(VI).length) {
    const syncVarImg = () => {
      const on = document.querySelector('.size-pick button.on[data-size]'); if (!on) return;
      const v1 = String(DB.vParts(p, on.dataset.size)[+p.variant.imgAxis === 2 ? 1 : 0]); const src = VI[v1]; /* imgAxis 2 = foto dipasang di varian kedua */ if (!src) return;
      const k = slides.indexOf(src); if (k >= 0) pgGo(k); /* geser ke foto varian yang dipilih */
    };
    document.addEventListener('click', (e) => { if (e.target.closest('.size-pick [data-size]')) setTimeout(syncVarImg, 0); });
    setTimeout(syncVarImg, 60); /* pilihan awal (otomatis) juga langsung menampilkan foto variannya */
  }

  const box = $('#orderBox');
  function drawOrder() {
    syncNav();
    $$('.mode-switch button').forEach((b) => b.classList.toggle('active', b.dataset.m === mode));
    /* Mode yang tidak tersedia untuk barang ini: tampilkan pemberitahuan + barang serupa yang tersedia */
    if ((mode === 'rent' && !p.rent) || (mode === 'buy' && !p.price)) {
      const rentNA = mode === 'rent';
      /* Urutkan saran: nama paling mirip dulu (mis. "Gas Kompor" → "Gas Kaleng"), lalu barang sekategori */
      const words = (t) => String(t).toLowerCase().replace(/\(.*?\)/g, ' ').split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
      const mine = new Set(words(p.name));
      const head = words(p.name)[0];
      const score = (x) => (head && words(x.name)[0] === head ? 20 : 0) + words(x.name).filter((w) => mine.has(w)).length * 10 + (x.cat === p.cat ? 1 : 0);
      const sim = DB.products().filter((x) => x.active !== false && x.id !== p.id && (rentNA ? x.rent > 0 : x.price > 0) && score(x) > 0)
        .sort((x, y) => score(y) - score(x)).slice(0, 3);
      const top = sim[0] && score(sim[0]) >= 10 ? sim[0] : null;
      const sbx = $('#stickyBuy'); if (sbx) sbx.remove();
      box.innerHTML = `<div class="na-box">
        <div class="notice red"><i class="fa-solid fa-circle-info"></i><div><strong>Maaf, barang ini tidak tersedia untuk ${rentNA ? 'disewakan' : 'dibeli'}.</strong><br>${esc(p.name)} ${rentNA ? 'hanya dijual' : 'hanya disewakan'}. ${top ? `Kamu bisa ${rentNA ? 'menyewa' : 'membeli'} barang yang mirip di bawah ini.` : sim.length ? `Berikut ${esc(cat.name.toLowerCase())} lain yang bisa ${rentNA ? 'disewa' : 'dibeli'}:` : ''}</div></div>
        ${top ? `<a class="na-top" href="produk?id=${encodeURIComponent(top.id)}${rentNA ? '' : '&mode=beli'}"><img loading="lazy" decoding="async" src="${asset(top.img)}" alt=""><span><small>Yang paling mirip untuk ${rentNA ? 'disewa' : 'dibeli'}</small><b>${esc(top.name)}</b><em>${rentNA ? `${rupiah(top.rent)} / malam` : rupiah(top.price)}</em></span><span class="btn btn-primary btn-sm">${rentNA ? 'Sewa' : 'Beli'} ${esc(top.name)} <i class="fa-solid fa-arrow-right"></i></span></a>` : ''}
        ${sim.length > (top ? 1 : 0) ? `<div class="na-list">${sim.filter((x) => x !== top).map((x) => `<a class="na-item" href="produk?id=${encodeURIComponent(x.id)}${rentNA ? '' : '&mode=beli'}"><img loading="lazy" decoding="async" src="${asset(x.img)}" alt=""><span><b>${esc(x.name)}</b><small>${rentNA ? `${rupiah(x.rent)} / malam` : rupiah(x.price)}</small></span><i class="fa-solid fa-chevron-right"></i></a>`).join('')}</div>` : ''}
        <div class="na-acts"><a class="btn btn-light btn-sm" href="${rentNA ? 'katalog' : 'belanja'}?cat=${encodeURIComponent(p.cat)}">Lihat semua ${esc(cat.name.toLowerCase())} ${rentNA ? 'untuk disewa' : 'untuk dibeli'}</a><button class="btn btn-primary btn-sm" type="button" id="naBack">${rentNA ? 'Beli barang ini' : 'Sewa barang ini'}</button></div>
      </div>`;
      $('#naBack').addEventListener('click', () => { mode = rentNA ? 'buy' : 'rent'; drawOrder(); });
      return;
    }
    if (mode === 'rent') {
      box.innerHTML = `
        <div id="dSize"></div>
        <div class="grid-2">
          <div class="field"><label for="dStart">Tanggal ambil</label><input type="date" class="input" id="dStart" value="${sel.start}"></div>
          <div class="field"><label for="dEnd">Tanggal kembali</label><input type="date" class="input" id="dEnd" value="${sel.end}"></div>
        </div>
        <div id="dDur"></div><div id="dHint"></div>
        <div class="field"><label>Jumlah</label><div class="qty"><button type="button" data-q="-1" aria-label="Kurangi"><i class="fa-solid fa-minus"></i></button><input id="dQty" type="number" min="1" value="1" aria-label="Jumlah"><button type="button" data-q="1" aria-label="Tambah"><i class="fa-solid fa-plus"></i></button></div></div>
        <div class="avail-msg" id="dAvail"></div>
        <div class="card" style="padding:16px;margin-top:14px">
          <div class="kv"><span>Harga sewa</span><span id="dLine"></span></div>
          <div class="kv total"><span>Total sewa</span><span id="dTotal"></span></div>
          <div class="kv hl"><span>DP ${st.dpPercent}% dibayar saat booking</span><span id="dDp"></span></div>
        </div>
        <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap">
          <button class="btn btn-outline" id="dCart" style="flex:1"><i class="fa-solid fa-cart-plus"></i> Tambah ke keranjang</button>
          <button class="btn btn-primary" id="dNow" style="flex:1">Sewa sekarang <i class="fa-solid fa-arrow-right"></i></button>
        </div>
        <a class="btn btn-ghost btn-sm" style="margin-top:8px" href="${waLink('Halo Annapurna, saya mau tanya ketersediaan ' + p.name)}" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp"></i> Tanya lewat WhatsApp</a>`;
      const s = $('#dStart'), e = $('#dEnd'), q = $('#dQty'); const picks = []; /* [{ size, qty }] */
      UI.fillTrip(s, e); /* tanggal langsung terisi (hari ini → besok, atau tanggal trip yang dipilih) */
      dateGuard(s, e);
      $('#dDur').appendChild(UI.durationChips(s, e));
      $('#dHint').addEventListener('click', (ev) => { const b = ev.target.closest('[data-extend]'); if (!b) return; e.value = D.addDays(s.value, +b.dataset.extend); e.dispatchEvent(new Event('change', { bubbles: true })); toast(`Lama sewa jadi ${b.dataset.extend} hari, harga tetap sama.`); });
      const calc = () => {
        sel.start = s.value; sel.end = e.value;
        /* Tanggal terisi otomatis (hari ini → besok); customer bisa mengubahnya */
        $('#dHint').innerHTML = '';
        if (!s.value || !e.value || e.value <= s.value) {
          if (DB.hasVariant(p)) $('#dSize').innerHTML = '';
          $('#dAvail').className = 'avail-msg no'; $('#dAvail').innerHTML = `<i class="fa-regular fa-calendar"></i> ${!s.value ? 'Pilih tanggal ambil' : 'Pilih tanggal kembali'} dulu untuk melihat stok &amp; harga.`;
          $('#dLine').textContent = '-'; $('#dTotal').textContent = '-'; $('#dDp').textContent = '-';
          $('#dCart').disabled = $('#dNow').disabled = true;
          const sb = $('#stickyBuy'); if (sb) { sb.querySelector('b').textContent = 'Pilih tanggal'; sb.querySelector('small').textContent = 'Tanggal ambil & kembali'; }
          drawCal(); return false;
        }
        const days = Rules.rentalDays(s.value, e.value);
        const sized = DB.hasVariant(p);
        if (sized) { const list = Rules.sizeAvailability(p.id, s.value, e.value); selSize = UI.firstAvailSize(list, selSize); $('#dSize').innerHTML = UI.sizePicker(p, list, selSize); }
        const avail = sized ? (selSize ? Rules.available(p.id, s.value, e.value, null, selSize) : 0) : Rules.available(p.id, s.value, e.value);
        const qty = Math.max(1, parseInt(q.value, 10) || 1); q.value = qty;
        const minD = p.minDays || 1; const maxD = st.maxRentDays || 60;
        const ok = qty <= avail && days >= minD && days <= maxD;
        const szTxt = selSize ? ` ukuran ${esc(selSize.replace(/\s*\(.*\)/, ''))}` : '';
        $('#dAvail').className = 'avail-msg ' + (ok ? 'ok' : 'no');
        $('#dAvail').innerHTML = !DB.condRentable(p.cond) ? `<i class="fa-solid fa-circle-xmark"></i> Barang sedang <b>${esc(p.cond.toLowerCase())}</b> dan belum bisa disewa. Coba lagi nanti atau tanya admin via WhatsApp.` : days > maxD ? `<i class="fa-solid fa-circle-xmark"></i> Maksimal lama sewa ${maxD} malam.` : days < minD ? `<i class="fa-solid fa-circle-xmark"></i> Minimal sewa ${minD} malam.` : ok ? `<i class="fa-solid fa-circle-check"></i> ${avail} unit${szTxt} tersedia untuk ${D.fmtRange(s.value, e.value)}` : sized && !selSize ? '<i class="fa-solid fa-circle-xmark"></i> Semua ukuran habis di tanggal ini. Pilih tanggal lain di kalender.' : `<i class="fa-solid fa-circle-xmark"></i> ${Rules.availMsg(p, qty, s.value, e.value, selSize, avail)}`;
        const tiers = Rules.productTiers(p); const unitTotal = Rules.tierPlan(tiers, days).total;
        $('#dHint').innerHTML = UI.durHint(tiers, days);
        $('#dLine').textContent = `${Rules.tierLabel(tiers, days)} · ${rupiah(unitTotal)} × ${qty}`;
        $('#dTotal').textContent = rupiah(unitTotal * qty);
        $('#dDp').textContent = rupiah(Math.round(unitTotal * qty * st.dpPercent / 100));
        $('#dCart').disabled = $('#dNow').disabled = !ok;
        const sb = $('#stickyBuy'); if (sb) { sb.querySelector('b').textContent = rupiah(unitTotal * qty); sb.querySelector('small').textContent = `${qty} unit · ${days} malam${selSize ? ' · ' + selSize.replace(/\s*\(.*\)/, '') : ''}`; sb.querySelector('button').disabled = !ok; }
        if ($('#dPickAdd')) { $('#dPickAdd').disabled = !ok || !selSize;
          $('#dPickAdd').querySelector('span').innerHTML = selSize ? `Tambahkan <b>${esc(String(selSize).replace(/\s*\(.*\)/, ''))} × ${qty}</b> ke daftar sewa` : `Pilih ${esc(DB.variantLabel(p).toLowerCase())} dulu`;
          $('#dPickSteps').hidden = picks.length > 0; $('#dPickBox').classList.toggle('has', picks.length > 0); }
        /* Daftar pilihan (beberapa ukuran/warna sekaligus): total & tombol mengikuti daftar */
        if (sized && picks.length) {
          let allOk = days >= minD && days <= maxD; const N = picks.reduce((a, x) => a + x.qty, 0);
          $('#dPicks').innerHTML = `<div class="picks"><div class="picks-h"><b><i class="fa-solid fa-list-check"></i> Daftar sewa (${picks.length} pilihan)</b><span class="muted">${N} unit · ${days} malam</span></div>${picks.map((x, i) => { const av = Rules.available(p.id, s.value, e.value, null, x.size); const bad = x.qty > av; if (bad) allOk = false;
            return `<div class="pick-row ${bad ? 'bad' : ''}"><span class="nm"><b>${esc(String(x.size).replace(/\s*\(.*\)/, ''))}</b><small>${bad ? `stok hanya ${av} di tanggal ini` : `${av} tersedia`}</small></span>
              <span class="qty sm"><button type="button" data-pq="-1" data-pi="${i}" aria-label="Kurangi"><i class="fa-solid fa-minus"></i></button><input value="${x.qty}" readonly aria-label="Jumlah"><button type="button" data-pq="1" data-pi="${i}" aria-label="Tambah" ${x.qty >= av ? 'disabled' : ''}><i class="fa-solid fa-plus"></i></button></span>
              <span class="pr">${rupiah(unitTotal * x.qty)}</span><button type="button" class="icon-btn sm" data-pdel="${i}" aria-label="Hapus ${esc(x.size)}"><i class="fa-solid fa-xmark"></i></button></div>`; }).join('')}</div>`;
          $('#dLine').textContent = `${Rules.tierLabel(tiers, days)} · ${rupiah(unitTotal)} × ${N}`; $('#dTotal').textContent = rupiah(unitTotal * N); $('#dDp').textContent = rupiah(Math.round(unitTotal * N * st.dpPercent / 100));
          $('#dCart').disabled = $('#dNow').disabled = !allOk;
          if (sb) { sb.querySelector('b').textContent = rupiah(unitTotal * N); sb.querySelector('small').textContent = `${N} unit · ${picks.length} pilihan · ${days} malam`; sb.querySelector('button').disabled = !allOk; }
          drawCal(); return allOk;
        } else if ($('#dPicks')) $('#dPicks').innerHTML = '';
        drawCal();
        return ok;
      };
      $$('[data-q]', box).forEach((b) => b.addEventListener('click', () => { q.value = Math.max(1, (+q.value || 1) + +b.dataset.q); calc(); }));
      [s, e, q].forEach((x) => x.addEventListener('change', calc));
      q.addEventListener('input', calc);
      $('#dSize').addEventListener('click', (ev) => { const b = ev.target.closest('[data-size]'); if (b && !b.disabled) { selSize = b.dataset.size; calc(); } });
      const add = () => { if (!calc()) return false; DB.setTrip(s.value, e.value);
        const L = picks.length ? picks : [{ size: selSize, qty: +q.value }];
        L.forEach((x) => Cart.add(Object.assign({ type: 'rent', kind: 'product', refId: p.id, qty: x.qty, start: s.value, end: e.value }, x.size ? { size: x.size } : {}))); return L; };
      $('#dCart').addEventListener('click', () => { const L = add(); if (!L) return; toast(`${esc(DB.variantName(p, L[0].size))} masuk ke keranjang.${DB.hasVariant(p) ? ` Butuh ${esc(DB.variantLabel(p).toLowerCase())} lain? Pilih lalu tambah lagi.` : ''}`); if (picks.length) { picks.length = 0; calc(); } });
      /* Sewa sekarang: langsung ke checkout (tanpa mampir ke keranjang) */
      $('#dNow').addEventListener('click', () => add() && (location.href = UI.url('checkout')));
      if ($('#dPickAdd')) {
        $('#dPickAdd').addEventListener('click', () => { if (!calc() || !selSize) return; const n = Math.max(1, +q.value || 1); const ex = picks.find((x) => x.size === selSize); const av = Rules.available(p.id, s.value, e.value, null, selSize);
          if (ex) ex.qty = Math.min(av, ex.qty + n); else picks.push({ size: selSize, qty: Math.min(av, n) });
          q.value = 1; toast(`${esc(String(selSize).replace(/\s*\(.*\)/, ''))} masuk daftar sewa. Pilih ${esc(DB.variantLabel(p).toLowerCase())} lain, atau tekan Sewa sekarang.`); calc(); });
        $('#dPicks').addEventListener('click', (ev) => { const pq = ev.target.closest('[data-pq]'); if (pq) { const x = picks[+pq.dataset.pi]; x.qty += +pq.dataset.pq; if (x.qty < 1) picks.splice(+pq.dataset.pi, 1); calc(); return; }
          const d = ev.target.closest('[data-pdel]'); if (d) { picks.splice(+d.dataset.pdel, 1); calc(); } });
      }
      if (!$('#stickyBuy')) { document.body.insertAdjacentHTML('beforeend', '<div class="sticky-buy" id="stickyBuy"><div><b></b><small></small></div><button class="btn btn-primary" type="button">Sewa sekarang <i class="fa-solid fa-arrow-right"></i></button></div>'); document.body.classList.add('has-sticky'); }
      $('#stickyBuy button').addEventListener('click', () => { if (!$('#dNow').disabled) $('#dNow').click(); else box.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
      /* Tombol melayang di bawah hanya muncul saat tombol Sewa sekarang di halaman tidak terlihat (tidak dobel) */
      if ('IntersectionObserver' in window) { const io = new IntersectionObserver(([en]) => { const sb = $('#stickyBuy'); if (sb) sb.classList.toggle('sb-hide', en.isIntersecting); }); io.observe($('#dNow')); }
      window.__setStart = (d) => { s.value = d; s.dispatchEvent(new Event('change')); calc(); };
      calc();
    } else {
      const sizedB = DB.hasVariant(p);
      const bList = sizedB ? p.variant.options.map((o) => ({ name: o.name, avail: o.stock })) : [];
      if (sizedB) selSize = UI.firstAvailSize(bList, selSize);
      const stockNow = () => DB.sizeStock(p, selSize);
      box.innerHTML = `
        <div id="bSize">${UI.sizePicker(p, bList, selSize)}</div>
        <div class="field"><label>Jumlah</label><div class="qty"><button type="button" data-q="-1" aria-label="Kurangi"><i class="fa-solid fa-minus"></i></button><input id="bQty" type="number" min="1" value="1" aria-label="Jumlah"><button type="button" data-q="1" aria-label="Tambah"><i class="fa-solid fa-plus"></i></button></div><span class="hint" id="bStock">Stok tersedia: ${stockNow()} unit</span></div>
        <div class="card" style="padding:16px"><div class="kv total" style="border:0;margin:0;padding:0"><span>Subtotal</span><span id="bTotal">${rupiah(DB.priceOf(p, selSize))}</span></div></div>
        <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap">
          <button class="btn btn-outline" id="bCart" style="flex:1" ${p.stock ? '' : 'disabled'}><i class="fa-solid fa-cart-plus"></i> Tambah ke keranjang</button>
          <button class="btn btn-primary" id="bNow" style="flex:1" ${p.stock ? '' : 'disabled'}>Beli sekarang <i class="fa-solid fa-arrow-right"></i></button>
        </div>`;
      const q = $('#bQty');
      const calc = () => { const st0 = stockNow(); const v = Math.min(Math.max(1, st0), Math.max(1, +q.value || 1)); q.value = v; const up = DB.priceOf(p, selSize); $('#bTotal').textContent = rupiah(v * up); if (DB.hasVariant(p) && selSize && $('#buyPriceTop')) $('#buyPriceTop').textContent = rupiah(up); $('#bStock').textContent = `Stok tersedia: ${st0} unit${selSize ? ` (ukuran ${selSize.replace(/\s*\(.*\)/, '')})` : ''}`; $('#bCart').disabled = $('#bNow').disabled = !st0; };
      $('#bSize').addEventListener('click', (ev) => { const b = ev.target.closest('[data-size]'); if (b && !b.disabled) { selSize = b.dataset.size; $('#bSize').innerHTML = UI.sizePicker(p, bList, selSize); calc(); } });
      $$('[data-q]', box).forEach((b) => b.addEventListener('click', () => { q.value = (+q.value || 1) + +b.dataset.q; calc(); }));
      q.addEventListener('change', calc);
      $('#bCart').addEventListener('click', () => UI.quickBuy(p.id, +q.value, false, selSize || undefined));
      $('#bNow').addEventListener('click', () => UI.quickBuy(p.id, +q.value, true, selSize || undefined));
      calc();
      drawCal();
    }
  }
  $$('.mode-switch button').forEach((b) => b.addEventListener('click', () => {
    mode = b.dataset.m;
    if (b.classList.contains('na')) UI.toast(`Maaf, barang ini tidak tersedia untuk ${mode === 'rent' ? 'disewakan' : 'dibeli'}.`, 'err');
    drawOrder();
  }));

  const sel = Object.assign({}, UI.tripDefault());
  let viewMonth = new Date(); viewMonth.setDate(1); let calOpen = false;
  function drawCal() {
    const cb = $('#calBox');
    if (!p.rent) { cb.classList.add('hidden'); return; }
    const y = viewMonth.getFullYear(), m = viewMonth.getMonth();
    const first = new Date(y, m, 1).getDay();
    const n = new Date(y, m + 1, 0).getDate();
    const now = new Date(); const isCur = y === now.getFullYear() && m === now.getMonth();
    let cells = '';
    for (let i = 0; i < first; i++) cells += `<span class="cal-day blank"></span>`;
    for (let d = 1; d <= n; d++) {
      const iso = D.toISO(new Date(y, m, d));
      const past = iso < D.today();
      const a = Rules.availableOn(p.id, iso, null, DB.hasVariant(p) ? selSize : null);
      const cls = past ? 'past' : a <= 0 ? 'full' : a <= Math.max(1, Math.floor(p.stock * .3)) ? 'low' : 'ok';
      const inSel = mode === 'rent' && iso >= sel.start && iso <= sel.end;
      /* Kalender hanya informasi stok (tanggal dipilih lewat isian tanggal di atas) */
      cells += `<span class="cal-day ${cls} ${inSel ? 'sel' : ''}" aria-label="${D.fmtDate(iso)}: ${past ? 'lewat' : a + ' unit tersedia'}">${d}<small>${past ? '' : a <= 0 ? 'Penuh' : a + ' unit'}</small></span>`;
    }
    cb.innerHTML = `<details class="cal-fold" id="calFold" ${calOpen ? 'open' : ''}><summary><span><i class="fa-regular fa-calendar"></i> Lihat ketersediaan per tanggal</span><i class="fa-solid fa-chevron-down tf-chev"></i></summary><div class="cal-head"><h3>Kalender ketersediaan</h3>
        <div style="display:flex;gap:4px;align-items:center"><button class="icon-btn" id="calPrev" ${isCur ? 'disabled style="opacity:.3"' : ''} aria-label="Bulan sebelumnya"><i class="fa-solid fa-chevron-left"></i></button><strong style="min-width:130px;text-align:center">${D.BULAN_PANJANG[m]} ${y}</strong><button class="icon-btn" id="calNext" aria-label="Bulan berikutnya"><i class="fa-solid fa-chevron-right"></i></button></div></div>
      <div class="cal-grid">${D.HARI.map((h) => `<span class="dow">${h}</span>`).join('')}${cells}</div>
      <div class="cal-legend" style="margin-top:12px"><span><i style="background:var(--g100);border:1px solid var(--g200)"></i>Tersedia</span><span><i style="background:#fdf4dc;border:1px solid #f1dca0"></i>Hampir habis</span><span><i style="background:#fae6e2;border:1px solid #f0c6be"></i>Penuh</span></div></details>`;
    $('#calPrev').addEventListener('click', () => { viewMonth.setMonth(viewMonth.getMonth() - 1); drawCal(); });
    $('#calNext').addEventListener('click', () => { viewMonth.setMonth(viewMonth.getMonth() + 1); drawCal(); });
    const fold = $('#calFold', cb); if (fold) fold.addEventListener('toggle', () => { calOpen = fold.open; });
  }
  drawOrder();

  const rel = DB.products().filter((x) => x.id !== p.id && x.rent && (x.cat !== p.cat)).sort((a, b) => b.reviews - a.reviews).slice(0, 4);
  (function reviews() {
    const R = DB.productReviews(p.id); let showAll = false;
    const dist = [5, 4, 3, 2, 1].map((n) => R.filter((r) => r.rating === n).length);
    const draw = () => {
      const list = showAll ? R : R.slice(0, 4);
      $('#ulasan').innerHTML = `<div class="card-title"><i class="fa-regular fa-star"></i> Ulasan pelanggan</div>
        <div class="rv-wrap">
          <div class="rv-score"><strong>${p.reviews ? p.rating.toLocaleString('id-ID') : '–'}</strong>${stars(p.rating, false)}<small>${p.reviews} ulasan</small>
            ${R.length ? `<ul class="rv-dist">${dist.map((c, i) => `<li><span>${5 - i}</span><i class="fa-solid fa-star"></i><div class="bar"><i style="width:${R.length ? (c / R.length) * 100 : 0}%"></i></div><span>${c}</span></li>`).join('')}</ul>` : ''}
            <p class="muted" style="font-size:12.5px;margin-top:10px">Ulasan hanya bisa ditulis oleh pelanggan yang sudah menyelesaikan rental / pembelian.</p></div>
          <div class="rv-list">${list.length ? list.map((r) => `<article class="rv-item">
              <div class="rv-h">${UI.avatar(r.name, r.img)}<div><strong>${esc(r.name)}</strong><small>${r.type === 'rent' ? 'Menyewa' : 'Membeli'} · ${D.fmtDate(r.createdAt, true)}</small></div>${stars(r.rating, false)}</div>
              <p>${esc(r.text)}</p>
              ${r.reply ? `<div class="rv-reply"><strong><i class="fa-solid fa-store"></i> Balasan Annapurna Adventure${r.replyAt ? ` · ${D.fmtDate(r.replyAt, true)}` : ''}</strong> ${esc(r.reply)}</div>` : ''}
            </article>`).join('') : '<p class="muted">Belum ada ulasan tertulis untuk barang ini. Jadilah yang pertama setelah menyewa!</p>'}
            ${R.length > 4 ? `<button class="btn btn-light btn-sm" id="rvMore">${showAll ? 'Tampilkan lebih sedikit' : `Lihat semua ${R.length} ulasan`}</button>` : ''}</div>
        </div>`;
      const b = $('#rvMore'); if (b) b.addEventListener('click', () => { showAll = !showAll; draw(); });
    };
    draw();
  })();

  $('#related').innerHTML = rel.map((x) => productCard(x, 'rent')).join('');
  bindProductActions($('#related'));
  /* HP / tablet: kalender ketersediaan dipindah ke bawah form sewa, supaya customer melihat nama, harga & pilihan sewa dulu */
  (function placeCalendar() {
    const cal = document.getElementById('calBox'); if (!cal) return;
    const home = cal.parentElement, info = home && home.nextElementSibling; if (!info) return;
    const mq = matchMedia('(max-width: 1024px)');
    const place = () => { const target = mq.matches ? info : home; if (cal.parentElement !== target) target.appendChild(cal); cal.classList.toggle('cal-below', mq.matches); };
    place(); if (mq.addEventListener) mq.addEventListener('change', place); else mq.addListener(place);
  })();
})();