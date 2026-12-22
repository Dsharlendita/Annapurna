(function () {
  const { DB, Rules, D } = Ann; const { $, $$, esc, param, productCard, bindProductActions } = UI;
  /* Kategori: dulu single-select (satu kategori aktif), sekarang multi-select checkbox (sama seperti filter Merek) —
     hasil produk adalah gabungan (union) dari semua kategori yang dicentang. Disimpan di URL sebagai daftar id
     dipisah koma, mis. ?cat=tenda,carrier, supaya tautan lama yang hanya kirim satu id (?cat=tenda) tetap jalan. */
  const state = { cats: new Set(param('cat') ? param('cat').split(',').filter(Boolean) : []), q: param('q') || '', mode: window.CATALOG_MODE === 'buy' ? 'buy' : 'rent', sort: 'pop', start: (DB.trip() || {}).start || '', end: (DB.trip() || {}).end || '', only: false, brands: new Set(param('merek') ? [param('merek')] : []) };
  /* Halaman Sewa (/katalog) dan Beli (/belanja) dipisah. Tautan lama katalog?mode=beli diarahkan ke /belanja. */
  if (param('mode') === 'beli' && state.mode !== 'buy') { location.replace(UI.url('belanja' + location.search.replace(/([?&])mode=beli&?/, '$1').replace(/[?&]$/, ''))); return; }
  $('#q').value = state.q;

  const cats = DB.categories();
  /* Merek & nama kategori digabung tanpa membedakan huruf besar/kecil */
  const bk = (b) => String(b || '').trim().toLowerCase();
  document.addEventListener('change', (e) => {
    const b = e.target.closest('[data-brand]'); if (b) { if (b.checked) state.brands.add(b.dataset.brand); else state.brands.delete(b.dataset.brand); draw(); return; }
    const c = e.target.closest('[data-cat]'); if (c) { if (c.checked) state.cats.add(c.dataset.cat); else state.cats.delete(c.dataset.cat); draw(); return; }
  });
  function drawCats() {
    /* Jumlah item per kategori mengikuti filter Merek yang sedang aktif (tapi tidak mengikuti kategori lain yang
       sudah dicentang, supaya tetap kelihatan berapa hasil kalau kategori itu ikut dicentang/dilepas). */
    const modeProds = DB.products().filter((p) => (state.mode === 'rent' ? p.rent : p.price));
    const withBrand = state.brands.size ? modeProds.filter((p) => [...state.brands].some((x) => bk(x) === bk(p.brand))) : modeProds;
    $('#catList').innerHTML = cats.map((c) => {
      const n = withBrand.filter((p) => p.cat === c.id).length;
      return `<label class="check"><input type="checkbox" data-cat="${c.id}" ${state.cats.has(c.id) ? 'checked' : ''}> ${esc(c.name)} <small>${n}</small></label>`;
    }).join('');
  }
  /* Katalog ditampilkan bertahap (12 barang dulu) supaya halaman tidak terlalu panjang di HP */
  const PAGE = 12; let limit = PAGE;
  function draw(more) {
    if (more !== true) limit = PAGE;
    $$('.mode-links a').forEach((b) => b.classList.toggle('active', b.dataset.mode === state.mode));
    $('#dateFilter').classList.toggle('hidden', state.mode === 'buy');
    $('#pageTitle').textContent = state.mode === 'buy' ? 'Belanja Alat Outdoor' : 'Sewa Alat Outdoor';
    $('#crumbNow').textContent = state.mode === 'buy' ? 'Belanja Alat' : 'Sewa Alat';
    drawCats();
    const brandPool = DB.products().filter((p) => (state.mode === 'rent' ? p.rent : p.price));
    let list = brandPool;
    /* Gabungan (union) dari semua kategori yang dicentang; tidak dicentang sama sekali = semua kategori */
    if (state.cats.size) list = list.filter((p) => state.cats.has(p.cat));
    /* Pilihan Merek ditampilkan selalu berdasarkan SELURUH katalog (mode sewa/beli), bukan hasil yang sudah
       disaring kategori — supaya daftar merek tidak hilang/berubah-ubah saat kategori tertentu dipilih.
       Jumlah di tiap merek tetap mengikuti kategori yang aktif, seperti semula. */
    const allBrands = []; brandPool.forEach((p) => { const b = String(p.brand || '').trim(); if (b && !allBrands.some((x) => bk(x) === bk(b))) allBrands.push(b); }); allBrands.sort((a, b) => a.localeCompare(b, 'id'));
    [...state.brands].forEach((b) => { if (!allBrands.some((x) => bk(x) === bk(b))) state.brands.delete(b); });
    $('#brandBox').hidden = allBrands.length < 2;
    $('#brandList').innerHTML = allBrands.map((b) => `<label class="check"><input type="checkbox" data-brand="${esc(b)}" ${[...state.brands].some((x) => bk(x) === bk(b)) ? 'checked' : ''}> ${esc(b)} <small>${list.filter((p) => bk(p.brand) === bk(b)).length}</small></label>`).join('');
    if (state.brands.size) { const want = [...state.brands].map(bk); list = list.filter((p) => want.includes(bk(p.brand))); }
    const q = state.q;
    const found = UI.searchProducts(list, q); list = found.list;
    const hasDates = state.mode === 'rent' && state.start && state.end && state.end > state.start;
    if (hasDates && state.only) list = list.filter((p) => Rules.available(p.id, state.start, state.end) > 0);
    const price = (p) => (state.mode === 'rent' ? p.rent : p.price);
    if (state.sort === 'low') list.sort((a, b) => price(a) - price(b));
    if (state.sort === 'high') list.sort((a, b) => price(b) - price(a));
    if (state.sort === 'rate') list.sort((a, b) => b.rating - a.rating);
    if (state.sort === 'pop' && !(q && found.mode === 'name')) list.sort((a, b) => b.reviews - a.reviews);

    const catNames = [...state.cats].map((id) => (cats.find((c) => c.id === id) || {}).name).filter(Boolean);
    const catName = catNames.length ? ` di kategori ${catNames.join(', ')}` : '';
    $('#resultInfo').innerHTML = `Menampilkan <strong>${list.length}</strong> alat${catName}${state.brands.size ? ` merek ${esc([...state.brands].join(', '))}` : ''}${q ? ` untuk “${esc(state.q)}”` : ''}${found.mode === 'related' ? ' <span class="muted">· tidak ada nama alat yang cocok, menampilkan alat yang berkaitan</span>' : ''}${hasDates ? ` · tanggal ${D.fmtRange(state.start, state.end)}` : ''}`;
    const full = list; list = list.slice(0, limit);
    $('#grid').innerHTML = list.length ? list.map((p) => {
      let card = productCard(p, state.mode);
      /* Satu acuan dengan label kartu: tanggal yang dipilih, atau hari ini */
      const ss = state.mode === 'rent' ? DB.stockState(p) : null;
      const avail = hasDates ? Rules.available(p.id, state.start, state.end) : state.mode === 'rent' ? ss.left : p.stock;
      const cls = avail <= 0 ? 'out' : (ss ? ss.hampir : avail <= 2) ? 'low' : '';
      const txt = state.mode === 'buy' ? (p.stock > 0 ? `Stok ${p.stock}` : 'Stok habis') : avail <= 0 ? (hasDates ? (() => { const nx = Rules.nextAvailable(p.id, 1, state.start, state.end); return nx ? `Penuh · tersedia lagi ${D.fmtDate(nx)}` : 'Penuh di tanggalmu'; })() : 'Sedang disewa semua') : `${avail} unit tersedia${hasDates ? ' di tanggalmu' : ' hari ini'}`;
      return card.replace('<div class="acts">', `<div class="stock-pill ${cls}">${txt}</div><div class="acts">`);
    }).join('') : `<div class="empty-state" style="grid-column:1/-1"><div class="ic"><i class="fa-solid fa-magnifying-glass"></i></div><h3>Alat tidak ditemukan</h3><p>Coba kata kunci lain atau pilih kategori “Semua alat”.</p><button class="btn btn-primary" id="resetF">Tampilkan semua alat</button></div>`;
    let mb = $('#moreBox'); if (!mb) { $('#grid').insertAdjacentHTML('afterend', '<div class="more-wrap" id="moreBox"></div>'); mb = $('#moreBox'); }
    mb.innerHTML = full.length > list.length ? `<button type="button" class="btn btn-light" id="loadMore"><i class="fa-solid fa-chevron-down"></i> Muat lebih banyak <small class="muted">(${list.length} dari ${full.length})</small></button>` : '';
    const lm = $('#loadMore'); lm && lm.addEventListener('click', () => { limit += PAGE; draw(true); });
    const r = $('#resetF'); r && r.addEventListener('click', () => { state.cats.clear(); state.q = ''; $('#q').value = ''; draw(); });
    const u = new URL(location.href);
    ['cat', 'q', 'mode'].forEach((k) => u.searchParams.delete(k));
    if (state.cats.size) u.searchParams.set('cat', [...state.cats].join(','));
    if (state.q) u.searchParams.set('q', state.q);
    if (state.mode === 'buy') u.searchParams.set('mode', 'beli');
    history.replaceState(null, '', u);
  }

  /* Reset Semua: hapus seluruh filter Kategori & Merek sekaligus */
  const resetAll = $('#resetAllFilters'); resetAll && resetAll.addEventListener('click', () => { state.cats.clear(); state.brands.clear(); draw(); });
  /* Tombol Sewa / Beli sekarang berupa tautan ke halaman masing-masing */
  $('#sort').addEventListener('change', (e) => { state.sort = e.target.value; draw(); });
  let t; $('#q').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value.trim(); draw(); }, 180); });
  const syncTrip = () => { const t = DB.trip(); state.start = t ? t.start : ''; state.end = t ? t.end : ''; if (!t) { state.only = false; $('#fOnlyAvail').checked = false; } draw(); };
  if (state.mode !== 'buy') UI.tripBar($('#tripBar'), syncTrip); /* kotak Ambil/Kembali hanya untuk Sewa */
  $('#fOnlyAvail').addEventListener('change', (e) => { if (e.target.checked && !DB.trip()) { e.target.checked = false; UI.tripModal(() => { syncTrip(); UI.tripBar($('#tripBar'), syncTrip); }); return; } state.only = e.target.checked; draw(); });

  const panel = $('#filterPanel'), bg = $('#filterBg');
  const closeF = () => { panel.classList.remove('open'); bg.classList.remove('open'); };
  $('#openFilter').addEventListener('click', () => { panel.classList.add('open'); bg.classList.add('open'); });
  $('#closeFilter').addEventListener('click', closeF);
  bg.addEventListener('click', closeF);

  bindProductActions($('#grid'));
  draw();
})();

