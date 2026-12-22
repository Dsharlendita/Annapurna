(function () {
  if (window.Admin.blocked) return;
  const { DB, Rules, STATUS, D, rupiah } = Ann;
  const { $, $$, esc, asset, url, param, toast, modal: modalRaw, confirmBox, pill, downloadCSV, bindExport, validate, fileToDataURL } = UI;
  Admin.init('barang', 'Data Barang');
  /* Semua jendela (form barang, restock, unit, paket, dll.) tidak tertutup saat klik di luar kotak, supaya isian tidak hilang.
     Hanya bisa ditutup lewat tombol ×, Batal / Tutup, atau Simpan. */
  const modal = (opts) => { const mm = modalRaw(opts);
    ['mousedown', 'mouseup', 'click'].forEach((t) => mm.el.addEventListener(t, (e) => { if (!e.target.closest('.modal-box')) e.stopImmediatePropagation(); }, true));
    return mm; };
  const T = D.today();
  const cats = () => DB.categories(true);
  const prods = () => DB.products(true);
  const ACTIVE_ST = ['menunggu_pembayaran', 'menunggu_konfirmasi', 'dikonfirmasi', 'disewa'];
  const catName = (id) => (cats().find((c) => c.id === id) || { name: id }).name;
  function fillCats() { $('#fCat').innerHTML = '<option value="">Semua kategori</option>' + cats().map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join(''); }
  /* Barang sewa & barang jual adalah dua stok terpisah (barang jual tidak bisa disewa, barang sewa tidak dijual). */
  let KIND = (param('jenis') === 'jual' || param('low')) ? 'buy' : 'rent';
  let TAB = 'sewa';
  const kindOf = (p) => (p.rent > 0 ? 'rent' : 'buy');
  /* Hitung ulang / pindah stok untuk unit fisik barang sewa. targets = { kombinasi: jumlah yang diinginkan }, '' = tanpa varian.
     Unit yang sedang disewa tidak diubah. Kelebihan dipindah ke kombinasi yang kurang; sisanya dinonaktifkan. Mengembalikan pesan error bila gagal. */
  function reconcileUnits(units, targets, reason) {
    const alive = (u) => u.status !== 'terjual' && u.status !== 'nonaktif';
    const keyOf = (u) => u.size || '';
    const logU = (u, text) => { u.log = u.log || []; u.log.push({ at: D.nowStamp(), text, by: Admin.me.name }); };
    const pool = [];
    for (const [k, want] of Object.entries(targets)) {
      const have = units.filter((u) => alive(u) && keyOf(u) === k);
      const extra = have.length - want;
      if (extra <= 0) continue;
      const free = have.filter((u) => !u.out);
      if (free.length < extra) return `Stok ${k || 'barang'} tidak bisa dikurangi ${extra} unit: ${have.length - free.length} unit sedang disewa atau dibooking.`;
      free.slice(0, extra).forEach((u) => pool.push(u));
    }
    for (const [k, want] of Object.entries(targets)) {
      let need = want - units.filter((u) => alive(u) && keyOf(u) === k).length;
      while (need > 0 && pool.length) {
        const u = pool.shift(); const from = keyOf(u);
        if (k) u.size = k; else delete u.size;
        logU(u, `Dipindah${from ? ' dari ' + from : ''}${k ? ' ke ' + k : ''} (pindah stok)`); need--;
      }
    }
    pool.forEach((u) => { u.status = 'nonaktif'; logU(u, `Dikurangi lewat hitung ulang${reason ? ': ' + reason : ''}`); });
    return null;
  }
  const soldQty = (id) => DB.sales().filter((s) => s.status !== 'dibatalkan').reduce((n, s) => n + s.items.filter((i) => i.productId === id).reduce((t, i) => t + i.qty, 0), 0);
  const TYPE_OPTS = { rent: [['', 'Semua barang sewa'], ['full', 'Sewa hampir penuh'], ['care', 'Perlu perawatan']], buy: [['', 'Semua barang jual'], ['lowsale', 'Stok menipis']] };
  function fillType() { const v = $('#fType').value; $('#fType').innerHTML = TYPE_OPTS[KIND].map(([k, l]) => `<option value="${k}">${l}</option>`).join(''); $('#fType').value = TYPE_OPTS[KIND].some(([k]) => k === v) ? v : ''; }
  function list() {
    const q = $('#q').value.trim().toLowerCase(), c = $('#fCat').value, t = $('#fType').value, st = $('#fStatus').value;
    return prods().filter((p) => kindOf(p) === KIND && (!q || [p.name, p.sku, p.brand, ...(p.units || []).map((u) => u.code)].join(' ').toLowerCase().includes(q)) && (!c || p.cat === c)
      && (!st || (st === 'aktif' ? p.active !== false : p.active === false))
      && (!t || (t === 'lowsale' && DB.lowStock().some((x) => x.id === p.id)) || (t === 'full' && isFull(p)) || (t === 'care' && needsCare(p))));
  }
  const isFull = (p) => p.rent > 0 && p.active !== false && Rules.availableOn(p.id, T) <= 2;
  const needsCare = (p) => (p.units || []).some((u) => u.status === 'aktif' && (u.care || DB.serviceDue(p, u)));
  function quick() {
    const P = prods().filter((p) => kindOf(p) === KIND); const off = P.filter((p) => p.active === false).length;
    const cur = $('#fType').value || ($('#fStatus').value === 'nonaktif' ? 'off' : '');
    const box = $('#quickF'); if (!box) return;
    const chips = KIND === 'rent'
      ? [['', 'Semua barang sewa', P.length, 'fa-campground', ''], ['care', 'Perlu perawatan', P.filter(needsCare).length, 'fa-soap', 'Unit perlu dicuci, sedang diperbaiki, atau perlu servis berkala'], ['full', 'Sewa hampir penuh', P.filter(isFull).length, 'fa-calendar-xmark', 'Tersisa 2 unit atau kurang untuk hari ini'], ['off', 'Tidak aktif', off, 'fa-toggle-off', '']]
      : [['', 'Semua barang jual', P.length, 'fa-bag-shopping', ''], ['lowsale', 'Stok menipis', DB.lowStock().filter((p) => kindOf(p) === 'buy').length, 'fa-cart-flatbed', 'Stok di bawah / sama dengan stok minimum'], ['off', 'Tidak aktif', off, 'fa-toggle-off', '']];
    box.innerHTML = chips.map(([k, l, n, ic, tip]) => `<button type="button" data-qf="${k}" class="${cur === k ? 'on' : ''} ${n && k && k !== 'off' ? 'warn' : ''}" ${tip ? `title="${tip}"` : ''}><i class="fa-solid ${ic}"></i> ${l} <b>${n}</b></button>`).join('')
      + (cur === 'care' ? '<p class="qf-hint"><i class="fa-solid fa-circle-info"></i> Barang dengan unit yang <b>perlu dicuci</b>, <b>sedang diperbaiki</b>, atau <b>perlu servis berkala</b>. Kerjakan di <a class="link" href="perawatan">Perawatan Unit</a>.</p>'
        : cur === 'full' ? '<p class="qf-hint"><i class="fa-solid fa-circle-info"></i> Barang sewa yang tersisa 2 unit atau kurang untuk hari ini.</p>'
        : cur === 'lowsale' ? '<p class="qf-hint"><i class="fa-solid fa-circle-info"></i> Stok barang jual sudah sama / di bawah stok minimum. Segera restock.</p>' : '');
  }

  function draw() {
    fillType(); quick();
    const P = prods();
    $('#cS').textContent = P.filter((p) => kindOf(p) === 'rent').length; $('#cJ').textContent = P.filter((p) => kindOf(p) === 'buy').length; $('#cK').textContent = cats().length;
    $('#add').innerHTML = `<i class="fa-solid fa-plus"></i> Tambah barang ${KIND === 'rent' ? 'sewa' : 'jual'}`;
    /* Satu menu "Restock ▾": beberapa barang sekaligus (satu nota supplier), satu barang, riwayat */
    if (!$('#rsMulti')) $('#add').insertAdjacentHTML('afterend', `<button type="button" class="btn btn-light btn-sm" id="rsMulti"><i class="fa-solid fa-layer-group"></i> Restock banyak barang</button><button type="button" class="btn btn-light btn-sm" id="rsHist"><i class="fa-solid fa-clock-rotate-left"></i> Riwayat restock</button>`);
    $('#th').innerHTML = KIND === 'rent'
      ? '<tr><th>Barang</th><th>Kategori</th><th class="num">Tarif sewa</th><th>Unit / stok</th><th>Kondisi</th><th class="num">Aksi</th></tr>'
      : '<tr><th>Barang</th><th>Kategori</th><th class="num">Harga beli · jual</th><th title="Stok saat ini & batas restock (stok minimum)">Stok &amp; batas restock</th><th class="num">Terjual</th><th class="num">Aksi</th></tr>';
    const L = list();
    const prodCell = (p) => `<td><div class="prod"><img loading="lazy" decoding="async" src="${asset(p.img)}" alt=""><div><strong>${esc(p.name)}</strong><small>${esc(p.sku || p.id)}${p.brand ? ` · ${esc(p.brand)}` : ''}${p.badge ? ` · ${esc(p.badge)}` : ''}${p.featured ? ' · <i class="fa-solid fa-star" style="color:var(--gold)"></i> Unggulan' : ''}</small></div></div></td>`;
    /* Varian 2 atribut: ringkas per atribut 1 (mis. ukuran) + tombol tabel Ukuran × Warna */
    const varChips = (p) => { if (!DB.hasVariant(p)) return '';
      if (!DB.isVar2(p)) { const O = p.variant.options; const shown = O.length > 6 ? O.slice(0, 5) : O; const nm = (o) => esc(o.name.replace(/\s*\(.*\)/, ''));
        return `<div class="var-chips" title="${esc(O.map((o) => o.name + ': ' + o.stock).join(', '))}"><small class="muted">${esc(DB.variantLabel(p) || 'Ukuran')} · stok</small>${shown.map((o) => `<span>${nm(o)} <b>${o.stock}</b></span>`).join('')}${O.length > 6 ? `<span class="muted">+${O.length - 5} lainnya</span>` : ''}</div>`; }
      const [A, B] = DB.variantAxes(p); const tot = (a) => p.variant.options.filter((o) => DB.vParts(p, o.name)[0] === a).reduce((x, o) => x + (+o.stock || 0), 0);
      return `<div class="var-chips">${A.values.map((a) => `<span>${esc(String(a).replace(/\s*\(.*\)/, ''))} <b>${tot(a)}</b></span>`).join('')}</div><button type="button" class="link-btn var-mx-btn" data-vmx="${p.id}"><i class="fa-solid fa-table-cells"></i> ${esc(String(A.label).replace(/\s*\(.*\)/, ''))} × ${esc(B.label)} (${B.values.length} ${esc(B.label.toLowerCase())})</button>`; };
    /* Aksi per baris: Restock & Edit; tombol Unit hanya muncul bila ada unit yang perlu perawatan (selain itu di menu "⋯") */
    const actions = (p, off) => `<td><div class="acts acts-compact">
          <button class="btn btn-primary btn-xs" data-stk="${p.id}" title="Tambah atau kurangi stok"><i class="fa-solid fa-boxes-stacked"></i> Ubah stok</button>
          <button class="btn btn-light btn-xs" data-edit="${p.id}"><i class="fa-solid fa-pen"></i> Edit</button>
          <div class="act-more"><button class="btn btn-light btn-xs act-more-btn" type="button" aria-haspopup="true" aria-expanded="false" title="Aksi lainnya"><i class="fa-solid fa-ellipsis"></i></button>
            <div class="act-menu" role="menu" hidden>
              ${KIND === 'rent' && p.units ? `<button type="button" role="menuitem" data-units="${p.id}"><i class="fa-solid fa-barcode"></i> Daftar unit & kondisi${needsCare(p) ? ' <span class="dot-warn"></span>' : ''}</button>` : ''}
              <button type="button" role="menuitem" data-hist="${p.id}"><i class="fa-solid fa-clock-rotate-left"></i> ${KIND === 'rent' ? 'Riwayat penyewaan' : 'Riwayat penjualan'}</button>
              <a role="menuitem" href="${url('produk?id=' + p.id + (KIND === 'buy' ? '&mode=beli' : ''))}" target="_blank" rel="noopener noreferrer"><i class="fa-regular fa-eye"></i> Lihat di website</a>
              <button type="button" role="menuitem" data-toggle="${p.id}" class="${off ? '' : 'danger'}"><i class="fa-solid ${off ? 'fa-toggle-off' : 'fa-toggle-on'}"></i> ${off ? 'Aktifkan kembali' : 'Nonaktifkan barang'}</button>
            </div></div></div></td>`;
    $('#rows').innerHTML = L.length ? L.map((p) => {
      const off = p.active === false;
      if (KIND === 'rent') {
        const rented = Rules.rentedNow(p.id), avail = Rules.availableOn(p.id, T);
        return `<tr class="${off ? 'row-off' : ''}">${prodCell(p)}<td>${esc(catName(p.cat))}</td>
          <td class="num">${rupiah(p.rent)}<small>/ malam</small><small>${[p.rent3 && '3 hari ' + rupiah(p.rent3), p.rent5 && '5 hari ' + rupiah(p.rent5)].filter(Boolean).join(' · ')}</small></td>
          <td>${varChips(p)}<span class="stock-chip">Stok <b>${p.stock}</b></span><span class="stock-chip">Tersedia <b style="color:${avail <= 2 ? 'var(--red)' : 'var(--g700)'}">${avail}</b></span>${rented ? `<span class="stock-chip">Disewa <b>${rented}</b></span>` : ''}</td>
          <td><span class="pill ${DB.condTone(p.cond)}">${esc(p.cond || 'Baik')}</span>${DB.condRentable(p.cond) ? '' : '<small style="color:var(--red)">Tidak bisa disewa</small>'}${off ? '<small><span class="pill gray plain">Tidak Aktif</span></small>' : ''}</td>
          ${actions(p, off)}</tr>`;
      }
      const low = DB.lowStock().some((x) => x.id === p.id);
      return `<tr class="${off ? 'row-off' : ''}">${prodCell(p)}<td>${esc(catName(p.cat))}</td>
        <td class="num">${rupiah(p.price)}<small>${p.cost != null && p.cost !== '' ? `modal ${rupiah(p.cost)} · margin ${p.price ? Math.round(((p.price - p.cost) / p.price) * 100) : 0}%` : '<b style="color:var(--red)">harga beli belum diisi</b>'}</small></td>
        <td>${varChips(p)}<span class="stock-chip">Stok <b style="color:${low ? 'var(--red)' : 'var(--g700)'}">${p.stock}</b></span><span class="stock-chip ${low ? 'restock' : ''}" title="Ingatkan restock bila stok ≤ ${p.minStock ?? 0}">Min. stok <b>${p.minStock ?? 0}</b></span>${low ? '<small class="need-restock"><i class="fa-solid fa-triangle-exclamation"></i> Perlu restock</small>' : ''}${off ? '<small><span class="pill gray plain">Tidak Aktif</span></small>' : ''}</td>
        <td class="num">${soldQty(p.id)} unit</td>
        ${actions(p, off)}</tr>`;
    }).join('') : `<tr><td colspan="6" class="muted" style="text-align:center;padding:26px">Tidak ada barang ${KIND === 'rent' ? 'sewa' : 'jual'} yang cocok.</td></tr>`;
    $('#cats').innerHTML = cats().map((c) => { const n = prods().filter((p) => p.cat === c.id).length; const off = c.active === false; const at = DB.attrsForCat(c.id); return `<div class="list-row ${off ? 'row-off' : ''}"><img loading="lazy" decoding="async" src="${asset(c.img)}" alt="" style="width:52px;height:42px;object-fit:cover;border-radius:8px"><div class="nm"><strong>${esc(c.name)}</strong>${off ? ' <span class="pill gray plain">Tidak Aktif</span>' : ''}<small>${n} barang${at.length ? ' · atribut: ' + at.map((a) => esc(a.name) + (a.variant ? ' (varian stok)' : '')).join(', ') : ''}</small></div></div>`; }).join('');
  }

  const ACTIVE_STS = ['menunggu_pembayaran', 'menunggu_konfirmasi', 'dikonfirmasi', 'disewa'];
  const bookedSize = (pid, size) => DB.bookings().filter((b) => ACTIVE_STS.includes(b.status)).reduce((n, b) => n + b.items.reduce((t, it) => t + it.components.filter((c) => c.productId === pid && c.size === size).reduce((u, c) => u + c.qty * it.qty, 0), 0), 0);

  function form(p) {
    /* Merek yang sudah tercatat (dari semua barang). Saat disimpan, tulisan disamakan: "EIGER" → "Eiger" bila "Eiger" sudah ada. */
    const BRANDS = (() => { const out = []; DB.products().forEach((x) => { const b0 = String(x.brand || '').trim(); if (b0 && !out.some((o) => o.toLowerCase() === b0.toLowerCase())) out.push(b0); }); return out.sort((a0, b0) => a0.localeCompare(b0, 'id')); })();
    const sameBrand = (v) => { const c = String(v || '').trim().replace(/\s+/g, ' '); return BRANDS.find((b0) => b0.toLowerCase() === c.toLowerCase()) || c; };
    const isNew = !p;
    p = p ? JSON.parse(JSON.stringify(DB.get('products').find((x) => x.id === p.id) || p)) : { id: '', name: '', cat: cats()[0].id, img: '', rent: 0, price: 0, stock: 1, rating: 5, reviews: 0, cond: 'Sangat Baik', badge: '', featured: false, desc: '', specs: [], specsExtra: [], active: true, minDays: 1 };
    let specsExtra = (p.specsExtra || []).map((x) => Object.assign({ label: '', value: '' }, x));
    let newAttrs = []; /* Atribut baru (field + nilai) yang diketik langsung dari form ini, belum tentu sudah ada di Konfigurasi Sistem */
    let badgeColor = DB.badgeColor(p.badge);
    let img = p.img;
    /* Foto tambahan (maks. 8: tampak depan, belakang, detail…) & foto per nilai varian pertama (mis. per warna).
       Foto langsung diunggah ke server saat dipilih; bila gagal (offline) tetap disimpan dan dikirim bersama data barang. */
    let gallery = (p.gallery || []).filter(Boolean).slice(0, 8);
    const vImgs = Object.assign({}, (p.variant && p.variant.imgs) || {});
    const pend = new Set();
    const swapImg = (from, to) => { if (img === from) img = to; gallery = gallery.map((x) => (x === from ? to : x)); Object.keys(vImgs).forEach((k) => { if (vImgs[k] === from) vImgs[k] = to; }); };
    const upl = (dataUrl) => { const pr = UI.uploadImage(dataUrl, 'products').then((path) => { if (path && path !== dataUrl) swapImg(dataUrl, path); }).finally(() => pend.delete(pr)); pend.add(pr); return pr; };
    const pick = async (f, title) => { if (!f) return null; if (!/^image\//.test(f.type)) { toast('Pilih file gambar (JPG/PNG/WEBP).', 'err'); return null; } if (f.size > 10e6) { toast('Ukuran foto maksimal 10 MB.', 'err'); return null; }
      return UI.cropImage(f, { aspect: 1, size: 800, title }); };
    /* Varian: 1 atribut (mis. Ukuran) atau 2 atribut (mis. Ukuran + Warna) dengan stok per kombinasi */
    const V0 = DB.hasVariant(p) ? p.variant : null;
    /* Varian ala marketplace: nama varian & pilihannya diketik langsung di form (atribut di Konfigurasi hanya jadi saran) */
    /* Foto varian dipasang ke salah satu varian (imgAx 1/2), mis. Warna, bukan Ukuran */
    let imgAx = V0 && V0.label2 && +V0.imgAxis === 2 ? 2 : 1;
    let vOn = !!V0, L1 = V0 ? String(V0.label || '') : '', L2 = V0 && V0.label2 ? String(V0.label2) : '', on2 = !!(V0 && V0.label2);
    const priceMap = {}, skuMap = {}; if (V0) V0.options.forEach((o) => { if (+o.price > 0) priceMap[o.name] = +o.price; if (o.sku) skuMap[o.name] = o.sku; });
    let vattr = V0 ? (V0.attrId || '') : '';
    let vattr2 = V0 && V0.label2 ? (V0.attrId2 || '') : '';
    const stockMap = {}; if (V0) V0.options.forEach((o) => { stockMap[o.name] = o.stock; });
    const parts0 = (n) => DB.vParts(p, n);
    let sel1 = new Set(V0 ? V0.options.map((o) => String(parts0(o.name)[0])) : []);
    let sel2 = new Set(V0 && V0.label2 ? V0.options.map((o) => String(parts0(o.name)[1] || '')).filter(Boolean) : []);
    /* stok kombinasi lama: "42" (1 atribut) → dipakai sebagai stok awal "42 / Hitam" bila owner menambah atribut kedua */
    const attrVals = Object.assign({}, p.attrs || {});
    const varAttrs = (cat) => DB.attrsForCat(cat).filter((a) => a.variant && a.type === 'pilihan');
    const infoAttrs = (cat) => DB.attrsForCat(cat).filter((a) => !a.variant);
    const sec = (ic, t, sub) => `<div class="pf-sec"><h4><i class="fa-solid ${ic}"></i> ${t}</h4>${sub ? `<p>${sub}</p>` : ''}</div>`;
    let fk = isNew ? KIND : kindOf(p);
    const kindOpt = (k, ic, t, d) => `<label class="pk-opt"><input type="radio" name="pkind" value="${k}" ${fk === k ? 'checked' : ''}><span><i class="fa-solid ${ic}"></i><b>${t}</b><small>${d}</small></span></label>`;
    const m = modal({ guard: true, title: isNew ? 'Tambah barang' : `Edit ${esc(p.name)}`, size: 'xl', body: `
      <form id="pf" novalidate class="pf">
        ${isNew ? `<div class="pk-pick"><p class="pk-q">Jenis barang</p><div class="pk-opts">${kindOpt('rent', 'fa-campground', 'Barang sewa', 'Disewakan per malam / 3 hari / 5 hari. Punya unit fisik yang kembali ke gudang.')}${kindOpt('buy', 'fa-bag-shopping', 'Barang jual', 'Dijual putus ke customer. Stok berkurang saat terjual dan tidak bisa disewa.')}</div></div>`
          : `<div class="notice ${fk === 'rent' ? 'green' : 'blue'}" style="margin-bottom:14px"><i class="fa-solid ${fk === 'rent' ? 'fa-campground' : 'fa-bag-shopping'}"></i><div><b>Barang ${fk === 'rent' ? 'sewa' : 'jual'}</b> · jenis barang tidak bisa diubah supaya riwayat ${fk === 'rent' ? 'penyewaan' : 'penjualan'} tidak tercampur.</div></div>`}
        ${sec('fa-circle-info', 'Informasi dasar')}
        <div class="pf-top">
          <div><div class="pf-photo" id="prev">${img ? `<img src="${asset(img)}" alt="">` : '<i class="fa-regular fa-image"></i>'}<span class="pf-main-tag">Foto utama</span></div>
            <label class="btn btn-light btn-xs btn-block" style="margin-top:8px;cursor:pointer"><i class="fa-solid fa-upload"></i> ${img ? 'Ganti' : 'Upload'} foto utama<input type="file" accept="image/*" id="pImg" hidden></label><span class="hint">Wajib. JPG/PNG/WEBP</span></div>
          <div>
            <div class="field"><label>Nama barang <span class="req">*</span></label><input class="input" name="pname" value="${esc(p.name)}" placeholder="Contoh: Jaket Gunung Waterproof"></div>
              <div class="field"><label>Kategori</label><select class="select" name="cat">${cats().map((c) => `<option value="${c.id}" ${c.id === p.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
            <label class="vx-switch pf-act"><input type="checkbox" id="pActive" ${p.active !== false ? 'checked' : ''}><span class="vx-sw" aria-hidden="true"></span><span><b>Tampil di website</b><small id="pActS">${p.active !== false ? 'Aktif: customer bisa melihat & memesan barang ini.' : 'Nonaktif: disembunyikan dari website, data tetap tersimpan.'}</small></span></label>
            <!-- Isian yang jarang diubah dilipat (tetap tersimpan seperti biasa) -->
            <details class="more-box pf-more"><summary><i class="fa-solid fa-plus"></i> Pengaturan lain <span class="opt">(merek, kode barang, kondisi, label)</span></summary><div class="more-in">
            <div class="grid-3">
              <div class="field"><label>Merek <span class="opt">(opsional)</span></label><input class="input" name="brand" value="${esc(p.brand || '')}" placeholder="Ketik baru atau pilih yang sudah ada" list="brandL" autocomplete="off"><datalist id="brandL">${BRANDS.map((b0) => `<option value="${esc(b0)}">`).join('')}</datalist><span class="hint">${BRANDS.length ? `Sudah tercatat: ${BRANDS.slice(0, 8).map(esc).join(', ')}${BRANDS.length > 8 ? '…' : ''}. Huruf besar/kecil disamakan otomatis.` : 'Ketik nama merek.'}</span></div>
              <div class="field" id="skuF"><label>Kode barang / SKU <span class="opt">(opsional)</span></label><input class="input" name="sku" value="${esc(p.sku || '')}" placeholder="JKT-WP-01"><span class="hint">Jadi awalan kode unit baru. Kode unit lama diubah lewat Daftar unit.</span></div>
              <div class="field" data-k="rent"><label>Kondisi</label><input class="input" name="cond" list="condL" autocomplete="off" placeholder="Ketik baru atau pilih yang sudah ada" value="${esc(p.cond || '')}"><datalist id="condL">${DB.COND_LIST.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></div>
            </div>
            <div class="grid-2">
              <div class="field"><label>Label <span class="opt">(opsional)</span></label><input class="input" name="badge" list="badgeL" autocomplete="off" placeholder="Ketik baru atau pilih yang sudah ada" value="${esc(p.badge || '')}"><datalist id="badgeL">${DB.badges().map((b) => `<option value="${esc(b.name)}">`).join('')}</datalist>
                <div class="badge-color-pick" id="badgeColorPick" ${p.badge ? '' : 'hidden'}><input type="color" id="badgeColorInput" value="${badgeColor}"><span class="bcp-preview" id="badgeColorPreview">${esc(p.badge || '')}</span></div>
                <span class="hint">Warna berlaku untuk semua barang yang pakai label ini. Label Terlaris, Hampir habis, dan Rating Tertinggi diberikan otomatis oleh sistem.</span></div>
            </div>
            </div></details>
          </div>
        </div>
        <div class="pf-gal">
          <div class="pf-gal-h"><b><i class="fa-regular fa-images"></i> Foto lainnya</b> <span class="opt">(opsional, maks. 8)</span><small>Total 9 foto bersama foto utama. Mis. tampak depan, tampak belakang, detail bahan, atau isi kemasan. Boleh dikosongkan.</small></div>
          <div class="pf-gal-grid" id="galGrid"></div>
        </div>

        ${sec('fa-tags', 'Harga & ketentuan', '<span data-k="rent">Isi 3 tarif sewa sesuai price list: per malam, perkegiatan 3 hari, dan ekspedisi 5 hari.</span><span data-k="buy">Isi harga jual dan stok minimum untuk pengingat restock.</span>')}
        <div class="grid-3" data-k="rent">
          <div class="field"><label>Sewa per malam (Rp) <span class="req">*</span></label><input class="input" type="number" min="0" step="1000" name="rent" value="${p.rent}"></div>
          <div class="field"><label>Perkegiatan · 3 hari (Rp)</label><input class="input" type="number" min="0" step="1000" name="rent3" value="${p.rent3 || ''}" placeholder="Otomatis"><span class="hint" id="r3h">Kosongkan = otomatis</span></div>
          <div class="field"><label>Ekspedisi · 5 hari (Rp)</label><input class="input" type="number" min="0" step="1000" name="rent5" value="${p.rent5 || ''}" placeholder="Otomatis"><span class="hint" id="r5h">Kosongkan = otomatis</span></div>
        </div>
        <div class="grid-2" data-k="buy"><!-- Harga beli/modal & harga jual: tidak diubah (dipakai Keuangan) -->
          <div class="field" data-k="buy"><label>Harga beli / modal (Rp) <span class="req">*</span></label><input class="input" type="number" min="0" step="500" name="cost" value="${p.cost != null ? p.cost : ''}" placeholder="Harga dari supplier"></div>
          <div class="field" data-k="buy"><label>Harga jual (Rp) <span class="req">*</span></label><input class="input" type="number" min="0" step="1000" name="price" value="${p.price}"><span class="hint" id="priceHint" hidden>Barang bervarian: harga tiap varian diisi di tabel <b>Varian &amp; stok</b>. Angka ini dipakai sebagai harga awal varian baru.</span><div class="mk-info" id="mkInfo"></div></div>
        </div>
        <details class="more-box pf-more"><summary><i class="fa-solid fa-plus"></i> Aturan khusus barang ini <span class="opt">(opsional)</span></summary><div class="more-in">
        <div class="grid-4">
          <div class="field" data-k="rent"><label>Minimal sewa (malam)</label><input class="input" type="number" min="1" max="30" name="minDays" value="${p.minDays || 1}"></div>
          <div class="field" data-k="rent"><label>Jaminan / deposit (Rp) <span class="opt">(opsional)</span></label><input class="input" type="number" min="0" step="5000" name="deposit" value="${p.deposit || 0}"><span class="hint">Opsional</span></div>
          <div class="field" data-k="buy"><label>Stok minimum</label><input class="input" type="number" min="0" name="minStock" value="${p.minStock ?? (DB.settings().minStockDefault ?? 2)}"><span class="hint">Staff diberi notifikasi bila stok ≤ angka ini.</span></div>
          <div class="field" data-k="rent"><label>Perawatan tiap … kali sewa</label><input class="input" type="number" min="0" name="serviceEvery" value="${p.serviceEvery || ''}" placeholder="${DB.settings().serviceEvery || 10} (default)"><span class="hint">Kosongkan = ikut aturan toko.</span></div>
          <div class="field" data-k="rent"><label>Wajib dicuci setiap kembali</label><select class="select" name="wash"><option value="" ${p.wash == null ? 'selected' : ''}>Ikuti kategori${DB.washCats().includes(p.cat) ? ' (ya)' : ' (tidak)'}</option><option value="1" ${p.wash === true ? 'selected' : ''}>Ya, selalu dicuci</option><option value="0" ${p.wash === false ? 'selected' : ''}>Tidak perlu dicuci</option></select></div>
        </div>
        </div></details>

        ${sec('fa-layer-group', 'Varian & stok', 'Punya pilihan warna, ukuran, atau model? Aktifkan varian, ketik nama-namanya, lalu isi foto, stok, dan harga tiap varian. Bila tidak, cukup isi jumlah stok.')}
        <label class="vx-switch"><input type="checkbox" id="vOn" ${V0 ? 'checked' : ''}><span class="vx-sw" aria-hidden="true"></span><span><b>Barang ini punya varian</b><small>Contoh: warna Mulberry / Sky Blue, ukuran S / M / L, atau ukuran sepatu 39–44</small></span></label>
        <div class="grid-3">
          <div class="field" id="stockF"><label>Stok (unit)</label><input class="input" type="number" min="0" name="stock" value="${p.stock}"><span class="hint" id="stockHint">${p.id ? 'Ketik jumlah stok yang benar sekarang. Saat disimpan, sistem menanyakan alasannya.' : 'Jumlah stok awal barang ini.'}</span></div>
        </div>
        ${p.id ? `<p class="stk-note"><i class="fa-solid fa-circle-info"></i> <span><b>Stok bertambah</b> → ditanya: pembelian baru (isi harga beli, dicatat di Keuangan) atau hanya koreksi. <b>Stok berkurang</b> → diminta alasan (rusak, hilang, hitung ulang).${p.rent > 0 ? ' Untuk barang sewa, unit yang sedang di gudang dinonaktifkan otomatis.' : ''}</span></p>` : ''}
        <div id="vBox"></div>

        ${sec('fa-list-check', 'Deskripsi & spesifikasi', 'Boleh dikosongkan. Isi seperlunya, misalnya barang habis pakai seperti gas cukup deskripsi singkat.')}
        <div class="field"><label>Deskripsi <span class="opt">(opsional)</span></label><textarea class="textarea" name="desc" rows="4" placeholder="Jelaskan kegunaan, keunggulan, dan cara pakai singkat">${esc(p.desc || '')}</textarea></div>
        <div class="field"><label>Kelengkapan <span class="opt">(opsional)</span></label><input class="input" name="includes" value="${esc(p.includes || '')}" placeholder="${fk === 'rent' ? 'Contoh: frame, flysheet, 12 pasak, tas · dicek saat barang kembali' : 'Contoh: 1 jaket, 1 pouch'}"></div>
        <div class="grid-3 pf-spec">
          <div class="field"><label>Bahan <span class="opt">(opsional)</span></label><input class="input" name="material" value="${esc(p.material || '')}" placeholder="Nylon ripstop 420D"></div>
          <div class="field"><label>Berat <span class="opt">(opsional)</span></label><input class="input" name="weight" value="${esc(p.weight || '')}" placeholder="1,2 kg"></div>
          <div class="field"><label>Ukuran / kapasitas <span class="opt">(opsional)</span></label><input class="input" name="dimension" value="${esc(p.dimension || '')}" placeholder="60 liter · 4 orang"></div>
          <div class="field" id="colorF"><label>Warna <span class="opt">(opsional)</span></label><input class="input" name="color" value="${esc(p.color || '')}" placeholder="Hijau army"></div>
        </div>
        <div><h5 class="pf-mini">Spesifikasi lain <span class="opt">(opsional, bila kolom di atas belum cukup)</span></h5><div id="specExtraBox"></div><button type="button" class="btn btn-light btn-sm" id="addSpecExtra"><i class="fa-solid fa-plus"></i> Tambah spesifikasi lain</button></div>
        <div id="attrBox"></div>
        <div style="margin-bottom:16px"><h5 class="pf-mini">Atribut lain <span class="opt">(opsional, bila kategori ini butuh field atribut baru selain di atas)</span></h5><div id="newAttrBox"></div><button type="button" class="btn btn-light btn-sm" id="addNewAttr"><i class="fa-solid fa-plus"></i> Tambah atribut lain</button><div class="hint" style="margin-top:8px">Beda dari "Spesifikasi lain" di atas: field ini tersimpan permanen untuk kategori barang ini dan muncul lagi di barang lain sekategori, tanpa perlu diatur Owner di Konfigurasi Sistem.</div></div>
        <div class="field"><label>Poin unggulan <span class="opt">(opsional, satu per baris)</span></label><textarea class="textarea" name="specs" rows="3" placeholder="Waterproof 3000mm&#10;Double layer">${esc((p.specs || []).join('\n'))}</textarea><span class="hint">Tampil sebagai daftar singkat di halaman produk.</span></div>
        <!-- Sematkan di beranda kini diatur di Konfigurasi Sistem → Tampilan & dokumen → Tampilan Beranda -->
      </form>`,
      foot: `<button class="btn btn-light" data-close>Batal</button><button class="btn btn-primary" id="pSave"><i class="fa-solid fa-floppy-disk"></i> Simpan</button>` });
    const F = m.$('#pf'), E = F.elements;
    m.$('#pActive').addEventListener('change', (e) => { m.$('#pActS').textContent = e.target.checked ? 'Aktif: customer bisa melihat & memesan barang ini.' : 'Nonaktif: disembunyikan dari website, data tetap tersimpan.'; });
    /* Barang yang sudah ada: stok tidak diketik di sini (mencegah stok bertambah tanpa tercatat / tercatat dua kali) */
    let dirty = false; F.addEventListener('input', () => { dirty = true; });
    /* Stok bisa diubah langsung di Edit: tambah lewat Restock, kurang/pindah lewat Edit (hitung ulang). */
    m.el.addEventListener('click', async (e) => { const g = e.target.closest('[data-go]'); if (!g || g.closest('.pf-nav')) return;
      if (dirty && !(await confirmBox({ title: 'Tutup form tanpa menyimpan?', text: 'Perubahan lain di form ini belum disimpan. Simpan dulu bila perlu, lalu buka Restock.', ok: 'Tutup & lanjut', cancel: 'Kembali ke form' }))) return;
      m.close(); setTimeout(() => (g.dataset.go === 'restock' ? restockModal(p.id) : unitsModal(p.id)), 230); });
    /* Harga paket 3 & 5 hari: kosong = otomatis (disimpan 0 seperti sebelumnya); tampilkan perkiraan nominalnya */
    const autoHint = () => { if (!E.rent || !m.$('#r3h')) return; const r = +E.rent.value || 0; const v3 = +E.rent3.value || 0;
      const a3 = Rules.tierPlan({ d1: r, d3: 0, d5: 0 }, 3).total; const a5 = Rules.tierPlan({ d1: r, d3: v3, d5: 0 }, 5).total;
      m.$('#r3h').textContent = r ? `Kosongkan = otomatis ${rupiah(a3)}` : 'Kosongkan = otomatis'; m.$('#r5h').textContent = r ? `Kosongkan = otomatis ${rupiah(a5)}` : 'Kosongkan = otomatis'; };
    ['rent', 'rent3'].forEach((n) => E[n] && E[n].addEventListener('input', autoHint)); autoHint();
    /* Markup = (jual − beli) ÷ beli · Margin keuntungan = (jual − beli) ÷ jual — dihitung langsung saat diketik */
    const mk = () => { const box = m.$('#mkInfo'); if (!box) return; const b = +String(E.cost.value).replace(/[^\d]/g, '') || 0, j = +String(E.price.value).replace(/[^\d]/g, '') || 0;
      if (!b || !j) { box.innerHTML = '<span class="muted">Isi harga beli &amp; jual untuk melihat markup dan margin.</span>'; return; }
      const up = Math.round(((j - b) / b) * 100), mg = Math.round(((j - b) / j) * 100), neg = j < b;
      box.innerHTML = `<span class="${neg ? 'bad' : ''}">Markup penjualan <b>${up}%</b></span><span class="${neg ? 'bad' : ''}">Margin keuntungan <b>${mg}%</b></span><span>Laba per unit <b>${neg ? '− ' : ''}${rupiah(Math.abs(j - b))}</b></span>`; };
    ['cost', 'price'].forEach((k) => E[k] && E[k].addEventListener('input', mk)); mk();
    { const secs = m.$$('.pf-sec'); secs.forEach((x, i) => { x.id = 'pfs' + i; });
      /* Kepala & tombol Simpan tetap di tempat; hanya isi form yang digulir, jadi navigasi bagian tidak menempel/menutupi judul modal */
      m.$('.modal-box').classList.add('pf-modal');
      m.$('.modal-body').insertAdjacentHTML('afterbegin', `<nav class="pf-nav">${secs.map((x, i) => `<button type="button" data-go="pfs${i}">${x.querySelector('h4').innerHTML}</button>`).join('')}</nav>`);
      m.$('.pf-nav').addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) m.$('#' + b.dataset.go).scrollIntoView({ behavior: 'smooth', block: 'start' }); }); }
    const O = Admin.isOwner;
    /* Tampilkan hanya isian yang relevan untuk jenis barang */
    const applyKind = () => { m.$$('[data-k]').forEach((el) => { el.hidden = el.dataset.k !== fk; }); m.$('#stockF label').textContent = fk === 'rent' ? 'Jumlah unit' : 'Stok'; };
    m.$$('input[name="pkind"]').forEach((r) => r.addEventListener('change', () => { fk = r.value; applyKind(); }));
    const attrById = (id) => DB.attributes(true).find((a) => a.id === id);
    const curAttr = () => attrById(vattr);
    const norm = (t) => String(t || '').replace(/\s*\(.*\)/, '').trim().toLowerCase();
    /* Atribut Konfigurasi yang namanya cocok dengan nama varian → dipakai sebagai saran pilihan (isi cepat) */
    const attrByLabel = (lbl) => { if (!norm(lbl)) return null; const all = DB.attributes(true).filter((a) => a.type === 'pilihan'); const mine = varAttrs(E.cat.value).concat(all); return mine.find((a) => norm(a.name) === norm(lbl)) || null; };
    const syncAttr = () => { const a1 = attrByLabel(L1); vattr = a1 ? a1.id : (V0 && V0.label === L1 ? V0.attrId || '' : ''); const a2 = on2 ? attrByLabel(L2) : null; vattr2 = a2 ? a2.id : (V0 && V0.label2 === L2 ? V0.attrId2 || '' : ''); };
    syncAttr();
    const isVar = () => vOn;
    const is2 = () => vOn && on2;
    const lbl1 = () => L1.trim() || 'Varian';
    const lbl2 = () => L2.trim() || 'Varian 2';
    const vals1 = () => [...sel1];
    const vals2 = () => [...sel2];
    const combo = (a, b) => (is2() ? `${a}${DB.VSEP}${b}` : a);
    /* Daftar opsi varian sesuai pilihan sekarang: [{ name, v1, v2 }] */
    const combos = () => { const A = vals1(); if (!is2()) return A.map((a) => ({ name: a, v1: a })); const B = vals2(); return A.flatMap((a) => B.map((b) => ({ name: combo(a, b), v1: a, v2: b }))); };
    const stockOf = (c) => (stockMap[c.name] != null ? +stockMap[c.name] : 0);
    const usedOf = (name) => (p.id ? bookedSize(p.id, name) : 0);
    /* Pilihan yang sedang dipakai booking aktif tidak bisa dihapus */
    const lockedVal = (axis, v) => !!p.id && (V0 ? V0.options : []).some((o) => { const [a, b] = parts0(o.name); return String(axis === 1 ? a : b) === String(v) && usedOf(o.name); });
    /* Jenis varian & pilihan yang SUDAH TERCATAT: dari Konfigurasi (Atribut & Varian) + barang lain. Dipakai sebagai pilihan cepat & penyeragam tulisan. */
    const otherVars = () => DB.products().filter((x) => x.id !== p.id && DB.hasVariant(x));
    /* varAttrs(cat) sudah menghormati pengaturan "Bisa dipakai di kategori" (lewat DB.attrsForCat -> field
       `cats` di atribut). Dulu ada tambahan `...DB.attributes(true).filter(a => a.variant)` di sini yang
       mengambil SEMUA jenis varian se-toko tanpa peduli kategori -- itu sebabnya mengedit barang Fashion
       ikut menyarankan "Ukuran sepatu (EU)" dkk. yang sama sekali tidak relevan. Dihapus. Begitu juga saran
       dari barang lain (otherVars) kini dibatasi ke kategori yang sama saja. */
    const recLabels = () => { const L = [...varAttrs(E.cat.value).map((a) => a.name)];
      otherVars().filter((x) => x.cat === E.cat.value).forEach((x) => { if (x.variant.label) L.push(x.variant.label); if (x.variant.label2) L.push(x.variant.label2); });
      const out = []; L.forEach((n) => { const c = String(n || '').trim(); if (c && !out.some((o) => norm(o) === norm(c))) out.push(c); }); return out; };
    const recValues = (lbl) => { if (!norm(lbl)) return []; const a = attrByLabel(lbl); const V = a ? [...a.values] : [];
      otherVars().forEach((x) => { const ax = norm(x.variant.label) === norm(lbl) ? 0 : x.variant.label2 && norm(x.variant.label2) === norm(lbl) ? 1 : -1; if (ax < 0) return;
        x.variant.options.forEach((o) => { const v = String(DB.vParts(x, o.name)[ax] || ''); if (v) V.push(v); }); });
      const out = []; V.forEach((v) => { const c = String(v).trim(); if (c && !out.some((o) => o.toLowerCase() === c.toLowerCase())) out.push(c); }); return out; };
    const sameCase = (v, list) => list.find((x) => x.toLowerCase() === String(v).trim().toLowerCase()) || v; /* "ungu" → "Ungu" bila sudah tercatat */
    const LBL_SUGGEST = () => [...new Set([...recLabels(), 'Warna', 'Ukuran', 'Model', 'Kapasitas'])];
    function drawV() { drawV0(); }
    function axisEditor(axis) {
      const L = axis === 1 ? L1 : L2, vals = axis === 1 ? vals1() : vals2(); const a = attrByLabel(L);
      const quick = recValues(L).filter((v) => !vals.some((x) => norm(x) === norm(v)));
      const labs = L ? [] : recLabels().filter((n) => norm(n) !== norm(axis === 1 ? L2 : L1)).slice(0, 10);
      return `<div class="vx-ax">
        <div class="vx-ax-h"><span class="vx-n">Varian ${axis}</span><input class="input vx-lbl" data-lbl="${axis}" list="vxL" value="${esc(L)}" placeholder="Nama varian, mis. ${axis === 1 ? 'Warna' : 'Ukuran'}" maxlength="30" aria-label="Nama varian ${axis}">
          ${axis === 2 ? `<button type="button" class="vx-x" data-rm2 title="Hapus varian kedua"><i class="fa-solid fa-trash-can"></i></button>` : ''}</div>
        ${!L ? `<p class="vx-note"><i class="fa-solid fa-circle-info"></i> Ketik nama varian <b>baru</b>, atau pilih jenis varian yang <b>sudah tercatat</b>:</p>
        ${labs.length ? `<div class="vx-quick vx-labs">${labs.map((n) => `<button type="button" data-pickl="${axis}" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}` : ''}
        <div class="vx-vals">${vals.map((v) => { const lock = lockedVal(axis, v); return `<span class="vx-chip ${lock ? 'lock' : ''}">${esc(v)}${lock ? '<i class="fa-solid fa-lock" title="Sedang dipakai booking aktif"></i>' : `<button type="button" data-rmv="${axis}" data-v="${esc(v)}" aria-label="Hapus ${esc(v)}"><i class="fa-solid fa-xmark"></i></button>`}</span>`; }).join('')}
          <input class="vx-new" data-newv="${axis}" ${quick.length ? `list="vxV${axis}"` : ''} placeholder="${vals.length ? 'Tambah pilihan…' : `Ketik pilihan lalu Enter, mis. ${axis === 1 ? 'Merah' : 'M'}`}" maxlength="30" aria-label="Tambah pilihan varian ${axis}"></div>
        ${L ? `<p class="vx-note"><i class="fa-solid fa-circle-info"></i> Ketik pilihan <b>baru</b> lalu Enter, atau klik pilihan ${esc(L.toLowerCase())} yang <b>sudah tercatat</b>${quick.length ? ':' : ' (belum ada yang tercatat).'}</p>` : ''}
        ${quick.length ? `<div class="vx-quick"><small>Sudah tercatat:</small>${quick.slice(0, 14).map((q) => `<button type="button" data-qv="${axis}" data-v="${esc(q)}">+ ${esc(q)}</button>`).join('')}${quick.length > 1 ? `<button type="button" class="all" data-qvall="${axis}">+ Semua</button>` : ''}</div>` : ''}
        ${quick.length ? `<datalist id="vxV${axis}">${recValues(L).map((v) => `<option value="${esc(v)}">`).join('')}</datalist>` : ''}
      </div>`;
    }
    /* Blok "Foto varian": satu kotak foto besar per pilihan. Disarankan untuk warna/model (tampilannya beda), opsional untuk ukuran. */
    const LOOKS = /warna|color|colour|motif|corak|model|tipe|type|desain|design|varian|gambar/i;
    const axVals = () => (is2() && imgAx === 2 ? vals2() : vals1());
    const axLbl = () => (is2() && imgAx === 2 ? lbl2() : lbl1());
    function photoBlock() {
      const vals = axVals(); const n = vals.filter((v) => vImgs[v]).length; const L = axLbl(); const rec = LOOKS.test(L);
      const sw = is2() ? `<div class="vp-ax"><span>Foto untuk:</span>${[1, 2].map((a) => `<button type="button" data-imgax="${a}" class="${imgAx === a ? 'on' : ''}">${esc(a === 1 ? lbl1() : lbl2())}</button>`).join('')}</div>` : '';
      return `<div class="vp">
        <div class="vp-h"><b><i class="fa-regular fa-images"></i> Foto varian</b>${rec ? '<span class="pill blue plain">Disarankan</span>' : '<span class="pill gray plain">Opsional</span>'}<span class="vp-cnt">${n}/${vals.length} ada foto</span></div>
        <p class="vp-sub">${rec ? `Upload foto tiap ${esc(L.toLowerCase())} supaya customer melihat tampilan yang dipilih.` : `Tampilan tiap ${esc(L.toLowerCase())} biasanya sama, jadi boleh dikosongkan.`} Pilihan tanpa foto memakai foto utama.</p>
        ${sw}
        <div class="vp-grid">${vals.map((v) => { const im = vImgs[v]; return `<div class="vp-item"><label class="vp-box ${im ? 'has' : ''}" title="${im ? 'Ganti' : 'Upload'} foto ${esc(v)}">${im ? `<img src="${asset(im)}" alt="">` : '<i class="fa-solid fa-camera"></i><small>Upload</small>'}<input type="file" accept="image/*" data-vimg="${esc(v)}" hidden></label>
          ${im ? `<button type="button" class="vp-del" data-vdel="${esc(v)}" title="Hapus foto ${esc(v)}" aria-label="Hapus foto ${esc(v)}"><i class="fa-solid fa-xmark"></i></button>` : ''}<span class="vp-name">${esc(v)}</span></div>`; }).join('')}</div>
        ${n && n < vals.length ? `<p class="vp-warn"><i class="fa-solid fa-circle-exclamation"></i> ${vals.length - n} ${esc(L.toLowerCase())} belum punya foto: ${vals.filter((v) => !vImgs[v]).map(esc).join(', ')}. Customer akan melihat foto utama untuk pilihan itu.</p>` : ''}
      </div>`;
    }
    /* Varian 2 tingkat → tabel kotak (matriks): baris = varian 1, kolom = varian 2. Tab memilih isi kotak: stok / harga / SKU. */
    let vMode = 'stock';
    const matrixHtml = (C, buy, rent) => {
      const A = vals1().filter((v) => C.some((c) => c.v1 === v)), Bv = vals2().filter((v) => C.some((c) => c.v2 === v));
      const cOf = (a, b) => C.find((c) => c.v1 === a && c.v2 === b); const base = +E.price.value || 0; const st = vMode === 'stock';
      const cell = (c) => { if (!c) return '<td class="vm-na">—</td>'; const u = usedOf(c.name);
        if (vMode === 'price') return `<td><label class="vm-rp"><span>Rp</span><input class="input" type="number" min="0" step="500" data-vp="${esc(c.name)}" value="${priceMap[c.name] != null ? priceMap[c.name] : base || ''}" placeholder="0" aria-label="Harga ${esc(c.name)}"></label></td>`;
        if (vMode === 'sku') return `<td><input class="input" data-vk="${esc(c.name)}" value="${esc(skuMap[c.name] || '')}" maxlength="40" placeholder="—" aria-label="SKU ${esc(c.name)}"></td>`;
        return `<td><input class="input" type="number" min="${u}" data-vs="${esc(c.name)}" value="${stockOf(c)}" aria-label="Stok ${esc(c.name)}"${rent && u ? ` title="${u} sedang disewa (stok minimal ${u})"` : ''}>${rent && u ? `<i class="vm-used" title="${u} sedang disewa">${u}</i>` : ''}</td>`; };
      const im = (v, ax) => (imgAx === ax && vImgs[v] ? `<img class="vx-mini" src="${asset(vImgs[v])}" alt="">` : '');
      const rowSum = (a) => Bv.reduce((s0, b) => s0 + (cOf(a, b) ? stockOf(cOf(a, b)) : 0), 0);
      const colSum = (b) => A.reduce((s0, a) => s0 + (cOf(a, b) ? stockOf(cOf(a, b)) : 0), 0);
      const tabs = [['stock', 'Stok'], ...(buy ? [['price', 'Harga jual']] : []), ['sku', 'SKU']];
      const tip = st ? `Ketik stok tiap kombinasi. <b>+ Tambah</b> menambah stok satu baris atau satu kolom sekaligus.` : vMode === 'price' ? 'Harga jual tiap kombinasi. <b>Samakan</b> mengisi satu baris dengan harga yang sama.' : 'Kode SKU tiap kombinasi. Boleh dikosongkan.';
      const act = (a) => (st ? `<button type="button" class="vm-btn" data-rowadd="${esc(a)}" title="Tambah stok semua ${esc(lbl2().toLowerCase())} ${esc(a)}"><i class="fa-solid fa-plus"></i> Tambah</button>`
        : vMode === 'price' ? `<button type="button" class="vm-btn" data-rowprice="${esc(a)}" title="Samakan harga semua ${esc(a)}"><i class="fa-solid fa-equals"></i> Samakan</button>` : '');
      const hasAct = vMode !== 'sku';
      return `<div class="vm-card">
        <div class="vm-bar"><div class="vm-seg" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" data-vmode="${k}" class="${vMode === k ? 'on' : ''}" aria-selected="${vMode === k}">${l}</button>`).join('')}</div>
          ${st ? `<span class="vm-sum">Total <b id="vTot">${C.reduce((a0, c) => a0 + stockOf(c), 0)}</b> unit</span>` : `<span class="vm-sum">Total stok <b id="vTot">${C.reduce((a0, c) => a0 + stockOf(c), 0)}</b> unit</span>`}</div>
        <p class="vm-tip">${tip}</p>
        <div class="vm-scroll"><table class="vm vm-${vMode}">
          <thead><tr><th class="vm-corner"><span class="vm-c2">${esc(lbl2())} →</span><span class="vm-c1">${esc(lbl1())} ↓</span></th>${Bv.map((b) => `<th class="vm-col">${im(b, 2)}<span>${esc(b)}</span></th>`).join('')}${st ? '<th class="vm-tot">Total</th>' : ''}${hasAct ? '<th class="vm-act"></th>' : ''}</tr></thead>
          <tbody>${A.map((a) => `<tr><th class="vm-row">${im(a, 1)}<span>${esc(a)}</span></th>${Bv.map((b) => cell(cOf(a, b))).join('')}${st ? `<td class="vm-tot" data-rt="${esc(a)}">${rowSum(a)}</td>` : ''}${hasAct ? `<td class="vm-act">${act(a)}</td>` : ''}</tr>`).join('')}</tbody>
          ${st ? `<tfoot><tr class="vm-totrow"><th class="vm-row">Total</th>${Bv.map((b) => `<td data-ct="${esc(b)}">${colSum(b)}</td>`).join('')}<td class="vm-tot vm-grand">${C.reduce((a0, c) => a0 + stockOf(c), 0)}</td><td class="vm-act"></td></tr>
            <tr class="vm-addrow"><th class="vm-row"></th>${Bv.map((b) => `<td><button type="button" class="vm-btn" data-coladd="${esc(b)}" title="Tambah stok semua ${esc(lbl1().toLowerCase())} ${esc(b)}"><i class="fa-solid fa-plus"></i> Tambah</button></td>`).join('')}<td></td><td></td></tr></tfoot>` : ''}
        </table></div></div>`;
    };
    function drawV0() {
      const has = isVar();
      const lockStock = has; E.stock.readOnly = lockStock; m.$('#stockF').classList.toggle('ro', lockStock);
      m.$('#stockF').hidden = has && !(p.id && p.units);
      const ph = m.$('#priceHint'); if (ph) ph.hidden = !(has && fk === 'buy');
      /* Barang bervarian: kode/SKU & warna diisi per varian, jadi isian di tingkat barang disembunyikan */
      if (m.$('#skuF')) m.$('#skuF').hidden = has; if (m.$('#colorF')) m.$('#colorF').hidden = has;
      if (!has) { m.$('#vBox').innerHTML = ''; return; }
      /* Varian kedua dihapus (mis. warna + ukuran → warna): stok tiap warna = jumlah semua kombinasi lamanya, otomatis */
      if (!is2() && V0 && V0.label2) vals1().forEach((v) => { if (stockMap[v] == null) stockMap[v] = V0.options.filter((o) => String(parts0(o.name)[0]) === String(v)).reduce((s0, o) => s0 + (+o.stock || 0), 0); });
      const C = combos(); const total = C.reduce((a, c) => a + stockOf(c), 0); E.stock.value = total;
      const buy = fk === 'buy', rent = fk === 'rent'; const two = is2(); const base = +E.price.value || 0;
      const span = (v1) => C.filter((c) => c.v1 === v1).length;
      const rows = C.map((c, i) => {
        const first = !two || i === 0 || C[i - 1].v1 !== c.v1; const u = usedOf(c.name); const v1 = c.v1; const im = imgAx === 1 || !two ? vImgs[v1] : '';
        return `<tr>${first ? `<td class="vx-v1" ${two ? `rowspan="${span(v1)}"` : ''}><div class="vx-v1in">${im ? `<img class="vx-mini" src="${asset(im)}" alt="">` : ''}<b>${esc(v1)}</b></div></td>` : ''}
          ${two ? `<td class="vx-v2">${imgAx === 2 && vImgs[c.v2] ? `<img class="vx-mini" src="${asset(vImgs[c.v2])}" alt="">` : ''}${esc(c.v2)}</td>` : ''}
          <td><input class="input" type="number" min="${u}" data-vs="${esc(c.name)}" value="${stockOf(c)}" aria-label="Stok ${esc(c.name)}">${rent && u ? `<small class="vx-used">${u} sedang disewa</small>` : ''}</td>
          ${buy ? `<td><div class="vx-rp"><span>Rp</span><input class="input" type="number" min="0" step="500" data-vp="${esc(c.name)}" value="${priceMap[c.name] != null ? priceMap[c.name] : base || ''}" placeholder="0" aria-label="Harga ${esc(c.name)}"></div></td>` : ''}
          <td><input class="input" data-vk="${esc(c.name)}" value="${esc(skuMap[c.name] || '')}" maxlength="40" placeholder="Opsional" aria-label="SKU ${esc(c.name)}"></td></tr>`;
      }).join('');
      const cols = (two ? 2 : 1);
      m.$('#vBox').innerHTML = `<div class="vx"><datalist id="vxL">${LBL_SUGGEST().map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
        <div class="vx-axes">${axisEditor(1)}${two ? axisEditor(2) : `<button type="button" class="vx-add2" data-add2><i class="fa-solid fa-plus"></i> Tambah varian kedua <span>mis. warna + ukuran</span></button>`}</div>
        ${C.length ? photoBlock() : ''}
        ${C.length ? `<div class="vx-bulk"><span><i class="fa-solid fa-wand-magic-sparkles"></i> Atur sekaligus</span><input class="input" type="number" min="0" data-bk="stock" placeholder="Stok">${buy ? '<input class="input" type="number" min="0" step="500" data-bk="price" placeholder="Harga (Rp)">' : ''}<button type="button" class="btn btn-light btn-sm" data-bkapply>Terapkan ke semua</button></div>
        ${two ? matrixHtml(C, buy, rent) : `<div class="vx-tbl-wrap"><table class="vx-tbl"><thead><tr><th>${esc(lbl1())}</th><th>Stok <span class="req">*</span></th>${buy ? '<th>Harga jual <span class="req">*</span></th>' : ''}<th>SKU</th></tr></thead>
          <tbody>${rows}</tbody><tfoot><tr><td colspan="${cols}">Total stok</td><td><b id="vTot">${total}</b> unit</td>${buy ? '<td></td>' : ''}<td></td></tr></tfoot></table></div>`}
        <p class="var-hint"><i class="fa-solid fa-circle-info"></i> ${rent ? `Tarif sewa sama untuk semua varian (diatur di Harga & ketentuan).${p.id ? ' Ketik stok yang benar; saat Simpan ditanya pembelian baru atau koreksi.' : ''}` : 'Harga & stok bisa beda tiap varian. Kosongkan SKU bila tidak dipakai.'}</p>`
          : `<p class="var-hint"><i class="fa-solid fa-circle-info"></i> Isi nama varian${lbl1() === 'Varian' ? ' (mis. Warna)' : ''}, lalu ketik pilihannya dan tekan Enter. Tabel stok${buy ? ' & harga' : ''} muncul otomatis.</p>`}
      </div>`;
      drawUnassigned(); warnNow();
    }
    /* Peringatan stok di Edit: menambah diarahkan ke Restock; mengurangi wajib memilih alasan hitung ulang */
    const warnNow = () => {
      if (!p.id) return;
      const orig = DB.hasVariant(p) ? p.variant.options.reduce((a, o) => a + (+o.stock || 0), 0) : (+p.stock || 0);
      const tot = combos().reduce((a, c) => a + stockOf(c), 0);
      const diff = tot - orig;
      let w = m.$('#vWarn');
      if (!w) { w = document.createElement('div'); w.id = 'vWarn'; w.className = 'notice'; const tv = m.$('#vTot'); const anc = tv && (tv.closest('.vm-card') || tv.closest('table') || tv.closest('.var-tbl')); if (anc) anc.insertAdjacentElement('afterend', w); else E.stock.closest('.field').insertAdjacentElement('afterend', w); }
      w.style.display = diff ? '' : 'none';
      w.innerHTML = !diff ? '' : `<i class="fa-solid fa-triangle-exclamation"></i><div>Total sekarang <b>${tot}</b> (sebelumnya <b>${orig}</b>). ${diff > 0 ? 'Saat Simpan, ditanya: <b>pembelian baru</b> (dicatat di Keuangan) atau <b>hanya koreksi</b>.' : `Saat Simpan, diminta <b>alasan</b> pengurangan.${fk === 'rent' ? ' Unit yang sedang di gudang dinonaktifkan otomatis.' : ''}`}</div>`;
    };
    const recount = () => { drawUnassigned(); const C = combos(); const tot = C.reduce((a, c) => a + stockOf(c), 0); E.stock.value = tot; const t = m.$('#vTot'); if (t) t.textContent = tot; const g = m.$('.vm-grand'); if (g) g.textContent = tot;
      const hint = m.$('#stockHint');
      if (hint && p.id && p.units) { const left = unplacedList().filter((u) => !assign[u.code]).length; hint.innerHTML = `Total <b>${tot}</b> unit.${left ? ` Belum dibagi: <b style="color:var(--red)">${left}</b>.` : ''} Ubah stok di tabel; saat Simpan ditanya pembelian atau koreksi.`; }
      warnNow();
      if (is2()) { m.$$('[data-rt]').forEach((td) => { td.textContent = vals2().filter((v) => sel2.has(v)).reduce((s0, b) => s0 + stockOf({ name: combo(td.dataset.rt, b) }), 0); }); m.$$('[data-ct]').forEach((td) => { td.textContent = vals1().filter((v) => sel1.has(v)).reduce((s0, a) => s0 + stockOf({ name: combo(a, td.dataset.ct) }), 0); }); } };
    /* Stok awal kombinasi baru: ambil dari stok lama bila sebelumnya hanya 1 atribut */
    /* Unit yang belum punya kombinasi (mis. dibuat sebelum barang punya atribut): admin memilih kombinasinya di sini */
    const assign = {}; const manual = new Set(); /* manual = unit yang dipilih sendiri lewat "Atur satu-satu" */
    const keptSet = () => new Set(V0 ? V0.options.map((o) => o.name).filter((n) => combos().some((c) => c.name === n)) : []);
    const unplacedList = () => { const k = keptSet(); return (p.units || []).filter((u) => u.status !== 'terjual' && u.status !== 'nonaktif' && !k.has(u.size)); };
    /* Tabel stok = sumber utama. Unit fisik lama (mis. TND-2P-01) otomatis ditempatkan ke pilihan varian sesuai urutan & jumlah stok di tabel. */
    const autoAssign = () => {
      if (!(p.id && (+E.rent.value || 0) > 0)) return;
      const list = unplacedList(); if (!list.length) return;
      const kept = keptSet(); const C = combos().filter((c) => !kept.has(c.name));
      list.forEach((u) => { if (!manual.has(u.code) || !C.some((c) => c.name === assign[u.code])) { delete assign[u.code]; manual.delete(u.code); } });
      const used = {}; Object.values(assign).forEach((n) => { used[n] = (used[n] || 0) + 1; });
      const free = list.filter((u) => !assign[u.code]).sort((x, y) => String(x.code).localeCompare(String(y.code), 'id', { numeric: true }));
      C.forEach((c) => { let need = stockOf(c) - (used[c.name] || 0); while (need > 0 && free.length) { const u = free.shift(); assign[u.code] = c.name; used[c.name] = (used[c.name] || 0) + 1; need--; } });
    };
    const drawUnassigned = () => {
      autoAssign();
      let box = m.$('#vUnplaced');
      const list = p.id && (+E.rent.value || 0) > 0 ? unplacedList() : [];
      if (!list.length) { if (box) box.remove(); return; }
      const pendList = list.filter((u) => !assign[u.code]);
      if (!box) {
        const anchor = m.$('#vTot') && (m.$('#vTot').closest('.vm-card') || m.$('#vTot').closest('table') || m.$('#vTot').closest('.var-tbl')); const vb = m.$('#vBox'); if (!anchor && !vb) return;
        box = document.createElement('div'); box.id = 'vUnplaced';
        if (anchor) anchor.insertAdjacentElement('afterend', box); else vb.appendChild(box);
        box.addEventListener('change', (e) => { const s0 = e.target.closest('[data-ua]'); if (!s0) return;
          if (s0.value) { assign[s0.dataset.ua] = s0.value; manual.add(s0.dataset.ua); } else { delete assign[s0.dataset.ua]; manual.delete(s0.dataset.ua); }
          applyAssign(); });
      }
      const kept = keptSet(); const newC = combos().map((c) => c.name).filter((n) => !kept.has(n)); const lab = (n) => esc(String(n).split(DB.VSEP).join(' / '));
      const by = {}; list.forEach((u) => { if (assign[u.code]) (by[assign[u.code]] = by[assign[u.code]] || []).push(u.code); });
      box.className = `notice ${pendList.length ? 'amber' : 'green'} vu-box`;
      box.innerHTML = `<i class="fa-solid ${pendList.length ? 'fa-circle-exclamation' : 'fa-circle-check'}"></i><div class="vu-in">
        <b>${list.length} unit lama ${pendList.length ? `· ${pendList.length} belum mendapat ${esc(lbl1().toLowerCase())}` : 'sudah ditempatkan otomatis sesuai tabel'}</b>
        <small>Barang ini sudah punya unit fisik bernomor sebelum diberi varian. Sistem menempatkannya mengikuti jumlah stok di tabel.${pendList.length ? ` Stok di tabel (${combos().reduce((a0, c) => a0 + stockOf(c), 0)}) kurang dari jumlah unit, jadi tambah stok di tabel untuk ${pendList.map((u) => esc(u.code)).join(', ')}.` : ' Stok di luar unit lama dihitung sebagai tambahan stok.'}</small>
        ${Object.keys(by).length ? `<ul class="vu-list">${Object.entries(by).map(([n, cs]) => `<li><b>${lab(n)}</b> ${cs.map((c0) => `<code>${esc(c0)}</code>`).join(' ')}</li>`).join('')}</ul>` : ''}
        <details class="vu-det"><summary>Warna/pilihan unit aslinya berbeda? Atur satu-satu</summary><div class="vu-rows">${list.map((u) => `<label><code>${esc(u.code)}</code><select class="select" data-ua="${esc(u.code)}"><option value="">— pilih —</option>${newC.map((n) => `<option value="${esc(n)}"${assign[u.code] === n ? ' selected' : ''}>${lab(n)}</option>`).join('')}</select></label>`).join('')}</div></details></div>`;
    };
    /* stok kombinasi baru tidak lagi diisi otomatis; diatur lewat pembagian unit */
    /* Atribut kedua ditambahkan ke barang yang sudah punya stok: stok lama langsung ikut, tanpa isi satu-satu.
       - Unit yang sudah punya ukuran tetap di ukurannya, masuk ke warna pertama yang dicentang.
       - Unit tanpa ukuran (atau stok tanpa unit) masuk ke kombinasi pertama.
       Setelah itu bisa diubah di tabel (pindah stok, tanpa alasan). */
    const seedCombos = () => {
      if (!p.id || !is2()) return;
      const first = vals2().find((v) => sel2.has(v)); if (!first) return;
      const C = combos(); const kept = keptSet();
      if (p.units) {
        Object.keys(assign).forEach((k) => { if (!C.some((c) => c.name === assign[k])) delete assign[k]; });
        let moved = 0;
        p.units.forEach((u) => {
          if (u.status === 'terjual' || u.status === 'nonaktif' || assign[u.code] || kept.has(u.size)) return;
          const base = u.size ? String(u.size).split(DB.VSEP)[0] : '';
          if (base && !C.some((c) => c.v1 === base)) return; /* ukuran ini sedang tidak dicentang: biarkan, pilih manual */
          const target = base ? C.find((c) => c.v1 === base && c.v2 === first) : C.find((c) => c.v2 === first);
          if (target) { assign[u.code] = target.name; manual.add(u.code); moved++; }
        });
        if (moved) { applyAssign(); toast(`${moved} unit lama otomatis masuk ke kombinasi. Ubah di tabel bila perlu.`); }
        return;
      }
      /* Barang tanpa unit fisik (jual): stok lama dipindah ke kombinasi pertama, per ukuran bila sebelumnya ada ukuran */
      if (C.some((c) => stockMap[c.name] != null)) return; /* sudah ada stok kombinasi: jangan ditimpa */
      if (V0 && !V0.label2 && V0.options) V0.options.forEach((o) => { const t = C.find((c) => c.v1 === o.name && c.v2 === first); if (t && !kept.has(t.name)) stockMap[t.name] = +o.stock || 0; });
      else { const t = C.find((c) => c.v2 === first); const total = +p.stock || 0; if (t && !kept.has(t.name) && total) stockMap[t.name] = total; }
    };
    const applyAssign = () => {
      const cnt = {}; Object.values(assign).forEach((n) => { cnt[n] = (cnt[n] || 0) + 1; });
      const kept = keptSet(); combos().forEach((c) => { if (!kept.has(c.name) && (cnt[c.name] || 0) > stockOf(c)) stockMap[c.name] = cnt[c.name]; }); /* stok minimal = jumlah unit yang ditempatkan */
      drawV(); recount();
    };
    function addValue(axis, val, quiet) {
      const inp = m.$(`[data-newv="${axis}"]`); const raw = val != null ? val : (inp ? inp.value : '');
      const recV = recValues(axis === 1 ? L1 : L2); const list = String(raw).split(',').map((t) => sameCase(t.replace(/\//g, '-').trim().replace(/\s+/g, ' ').slice(0, 30), recV)).filter(Boolean);
      if (!list.length) { if (inp) inp.focus(); return; }
      const sel = axis === 1 ? sel1 : sel2; let n = 0;
      list.forEach((v) => { if ([...sel].some((x) => norm(x) === norm(v))) return; sel.add(v); n++; });
      if (inp) inp.value = '';
      if (!n) { if (!quiet) { toast('Pilihan itu sudah ada.'); if (inp) inp.focus(); } return; }
      seedCombos(); drawV(); recount(); const again = m.$(`[data-newv="${axis}"]`); if (again && val == null && !quiet) again.focus(); dirty = true;
    }
    function drawAttrs() {
      const L = infoAttrs(E.cat.value);
      [['color', /^warna$/i], ['material', /^(bahan|material)$/i], ['weight', /^berat$/i]].forEach(([k, re]) => { const fld = E[k] && E[k].closest('.field'); if (fld) fld.hidden = L.some((x) => re.test(x.name)); });
      m.$('#attrBox').innerHTML = L.length ? `<h5 class="pf-mini">Atribut tambahan</h5><div class="grid-3">${L.map((a) => `<div class="field"><label>${esc(a.name)}${a.required ? ' <span class="req">*</span>' : ''}</label>${a.type === 'pilihan'
        ? `<input class="input" data-at="${a.id}" list="attL${a.id}" autocomplete="off" placeholder="Ketik baru atau pilih yang sudah ada" value="${esc(attrVals[a.id] || '')}"><datalist id="attL${a.id}">${a.values.map((v) => `<option value="${esc(v)}">`).join('')}</datalist>`
        : `<input class="input" data-at="${a.id}" ${a.type === 'angka' ? 'type="number"' : ''} value="${esc(attrVals[a.id] || '')}">`}</div>`).join('')}</div>` : '';
    }
    function drawSpecExtra() {
      m.$('#specExtraBox').innerHTML = specsExtra.map((x, i) => `<div class="grid-2 pf-spec-extra" style="align-items:center;gap:8px;margin-bottom:8px">
        <input class="input" data-sx="label" data-i="${i}" value="${esc(x.label)}" placeholder="Nama spesifikasi, mis. Kapasitas tabung">
        <div style="display:flex;gap:8px"><input class="input" data-sx="value" data-i="${i}" value="${esc(x.value)}" placeholder="Isinya, mis. 1 kg" style="flex:1"><button type="button" class="icon-btn" data-sxrm="${i}" aria-label="Hapus baris" title="Hapus baris"><i class="fa-solid fa-xmark"></i></button></div>
      </div>`).join('');
    }
    function drawNewAttrs() {
      m.$('#newAttrBox').innerHTML = newAttrs.map((x, i) => `<div class="grid-2 pf-spec-extra" style="align-items:center;gap:8px;margin-bottom:8px">
        <input class="input" data-na="name" data-i="${i}" value="${esc(x.name)}" placeholder="Nama atribut, mis. Bahan lapisan">
        <div style="display:flex;gap:8px"><input class="input" data-na="value" data-i="${i}" value="${esc(x.value)}" placeholder="Isinya, mis. Polyester" style="flex:1"><button type="button" class="icon-btn" data-narm="${i}" aria-label="Hapus baris" title="Hapus baris"><i class="fa-solid fa-xmark"></i></button></div>
      </div>`).join('');
    }
    function drawBadgeColor() {
      const inp = m.$('#badgeColorInput'); if (inp) inp.value = badgeColor;
      const pv = m.$('#badgeColorPreview'); if (pv) { pv.textContent = m.$('[name="badge"]').value.trim() || '…'; pv.style.background = badgeColor; pv.style.color = DB.contrastText(badgeColor); }
    }
    m.$('#vOn').addEventListener('change', (e) => {
      if (!e.target.checked && p.id && DB.hasVariant(p) && p.variant.options.some((o) => bookedSize(p.id, o.name))) { e.target.checked = true; toast('Varian tidak bisa dimatikan karena masih dipakai booking aktif.', 'err'); return; }
      vOn = e.target.checked; if (vOn && !L1) { const sug = varAttrs(E.cat.value)[0]; L1 = sug ? sug.name : ''; syncAttr(); }
      drawV(); recount(); if (vOn) { const t = m.$(L1 ? '[data-newv="1"]' : '[data-lbl="1"]'); if (t) t.focus(); }
    });
    E.cat.addEventListener('change', () => { syncAttr(); drawV(); drawAttrs(); });
    E.price && E.price.addEventListener('change', () => { if (isVar() && fk === 'buy') drawV(); });
    m.$('#vBox').addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.lbl) { const v = sameCase(t.value.trim().replace(/\s+/g, ' ').slice(0, 30), recLabels()); if (t.dataset.lbl === '1') L1 = v; else L2 = v; syncAttr(); drawV(); }
    });
    m.$('#vBox').addEventListener('input', (e) => {
      const d = e.target.dataset;
      if (d.vs != null) { stockMap[d.vs] = Math.max(0, parseInt(e.target.value, 10) || 0); recount(); }
      if (d.vp != null) { const n = Math.max(0, parseInt(e.target.value, 10) || 0); if (n) priceMap[d.vp] = n; else delete priceMap[d.vp]; }
      if (d.vk != null) { const v = e.target.value.trim(); if (v) skuMap[d.vk] = v; else delete skuMap[d.vk]; }
    });
    m.$('#vBox').addEventListener('click', (e) => {
      const t = (q) => e.target.closest(q);
      let b;
      if ((b = t('[data-rmv]'))) { const ax = +b.dataset.rmv; const v = b.dataset.v; (ax === 1 ? sel1 : sel2).forEach((x) => { if (String(x) === v) (ax === 1 ? sel1 : sel2).delete(x); }); drawV(); recount(); dirty = true; return; }
      if ((b = t('[data-qv]'))) { addValue(+b.dataset.qv, b.dataset.v); return; }
      if ((b = t('[data-qvall]'))) { const ax = +b.dataset.qvall; const a = attrByLabel(ax === 1 ? L1 : L2); if (a) addValue(ax, a.values.join(',')); return; }
      if (t('[data-pickl]')) { const b0 = t('[data-pickl]'); if (b0.dataset.pickl === '1') L1 = b0.dataset.v; else L2 = b0.dataset.v; syncAttr(); drawV(); const f = m.$(`[data-newv="${b0.dataset.pickl}"]`); if (f) f.focus(); dirty = true; return; }
      if (t('[data-add2]')) { on2 = true; L2 = ''; sel2 = new Set(); syncAttr(); drawV(); const f = m.$('[data-lbl="2"]'); if (f) f.focus(); return; }
      if (t('[data-rm2]')) { if (vals2().some((v) => lockedVal(2, v))) { toast(`${lbl2()} masih dipakai booking aktif, tidak bisa dihapus.`, 'err'); return; } on2 = false; L2 = ''; sel2 = new Set(); syncAttr(); drawV(); recount(); dirty = true; return; }
      if (t('[data-vmode]')) { vMode = t('[data-vmode]').dataset.vmode; drawV(); return; }
      if (t('[data-coladd]')) { const b = t('[data-coladd]').dataset.coladd; const col = combos().filter((c) => c.v2 === b);
        confirmBox({ title: `Tambah stok ${esc(b)}`, text: `Jumlah yang ditambahkan ke <b>setiap</b> ${esc(lbl1().toLowerCase())} ${esc(b)} (${col.length} kombinasi). Saat Simpan, sistem tetap menanyakan pembelian baru atau koreksi.`, ok: 'Tambahkan',
          input: { label: `Tambah berapa per ${esc(lbl1().toLowerCase())}?`, type: 'number', required: true, error: 'Isi jumlahnya.', value: '1' } }).then((r) => {
          if (r === false || r == null) return; const n = parseInt(r, 10) || 0; if (!n) return;
          col.forEach((c) => { stockMap[c.name] = Math.max(usedOf(c.name), stockOf(c) + n); }); drawV(); recount(); dirty = true; toast(`+${n} untuk setiap ${lbl1().toLowerCase()} ${b}.`); });
        return; }
      if (t('[data-rowadd]')) { const a = t('[data-rowadd]').dataset.rowadd; const row = combos().filter((c) => c.v1 === a);
        confirmBox({ title: `Tambah stok ${esc(a)}`, text: `Jumlah yang ditambahkan ke <b>setiap</b> ${esc(lbl2().toLowerCase())} ${esc(a)} (${row.length} kombinasi). Saat Simpan, sistem tetap menanyakan pembelian baru atau koreksi.`, ok: 'Tambahkan',
          input: { label: `Tambah berapa per ${esc(lbl2().toLowerCase())}?`, type: 'number', required: true, error: 'Isi jumlahnya.', value: '1' } }).then((r) => {
          if (r === false || r == null) return; const n = parseInt(r, 10) || 0; if (!n) return;
          row.forEach((c) => { stockMap[c.name] = Math.max(usedOf(c.name), stockOf(c) + n); }); drawV(); recount(); dirty = true; toast(`+${n} untuk setiap ${lbl2().toLowerCase()} ${a}.`); });
        return; }
      if (t('[data-rowprice]')) { const a = t('[data-rowprice]').dataset.rowprice; const row = combos().filter((c) => c.v1 === a);
        confirmBox({ title: `Samakan harga ${esc(a)}`, text: `Harga jual untuk semua ${esc(lbl2().toLowerCase())} ${esc(a)} (${row.length} kombinasi).`, ok: 'Terapkan',
          input: { label: 'Harga jual (Rp)', type: 'number', required: true, error: 'Isi harganya.', value: String(priceMap[row[0] && row[0].name] || +E.price.value || '') } }).then((r) => {
          if (r === false || r == null) return; const n = parseInt(r, 10) || 0; if (!n) return;
          row.forEach((c) => { priceMap[c.name] = n; }); drawV(); dirty = true; toast(`Harga ${a} disamakan.`); });
        return; }
      if (t('[data-bkapply]')) {
        const sv = m.$('[data-bk="stock"]').value, pv = m.$('[data-bk="price"]') ? m.$('[data-bk="price"]').value : '';
        if (sv === '' && pv === '') { toast('Isi stok atau harga dulu, lalu Terapkan.', 'err'); return; }
        combos().forEach((c) => { if (sv !== '') stockMap[c.name] = Math.max(usedOf(c.name), parseInt(sv, 10) || 0); if (pv !== '' && +pv > 0) priceMap[c.name] = parseInt(pv, 10); });
        drawV(); recount(); dirty = true; toast('Diterapkan ke semua varian.');
      }
    });
    m.$('#vBox').addEventListener('keydown', (e) => {
      const d = e.target.dataset;
      if (d.newv && (e.key === 'Enter' || e.key === ',')) { e.preventDefault(); addValue(+d.newv); }
      if (d.newv && e.key === 'Backspace' && !e.target.value) { const ax = +d.newv; const vals = ax === 1 ? vals1() : vals2(); const last = vals[vals.length - 1]; if (last != null && !lockedVal(ax, last)) { (ax === 1 ? sel1 : sel2).delete(last); drawV(); recount(); const f = m.$(`[data-newv="${ax}"]`); if (f) f.focus(); } }
      if (d.lbl && e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
    });
    /* Pilihan yang diketik lalu ditinggal (tanpa Enter) tetap ditambahkan */
    m.$('#vBox').addEventListener('focusout', (e) => { const t = e.target; const d = t.dataset; if (!d || !d.newv || !t.value.trim()) return; const v = t.value; setTimeout(() => { if (t.isConnected) addValue(+d.newv, v, true); }, 0); });
    m.$('#attrBox').addEventListener('input', (e) => { const k = e.target.dataset.at; if (k) attrVals[k] = e.target.value; });
    m.$('#specExtraBox').addEventListener('input', (e) => { const f = e.target.dataset.sx; const i = +e.target.dataset.i; if (f && specsExtra[i]) specsExtra[i][f] = e.target.value; });
    m.$('#specExtraBox').addEventListener('click', (e) => { const x = e.target.closest('[data-sxrm]'); if (!x) return; specsExtra.splice(+x.dataset.sxrm, 1); drawSpecExtra(); });
    m.$('#addSpecExtra').addEventListener('click', () => { specsExtra.push({ label: '', value: '' }); drawSpecExtra(); const ins = m.$$('[data-sx="label"]'); ins[ins.length - 1].focus(); });
    m.$('#newAttrBox').addEventListener('input', (e) => { const f = e.target.dataset.na; const i = +e.target.dataset.i; if (f && newAttrs[i]) newAttrs[i][f] = e.target.value; });
    m.$('#newAttrBox').addEventListener('click', (e) => { const x = e.target.closest('[data-narm]'); if (!x) return; newAttrs.splice(+x.dataset.narm, 1); drawNewAttrs(); });
    m.$('#addNewAttr').addEventListener('click', () => { newAttrs.push({ name: '', value: '' }); drawNewAttrs(); const ins = m.$$('[data-na="name"]'); ins[ins.length - 1].focus(); });
    m.$('[name="badge"]').addEventListener('input', (e) => {
      const v = e.target.value.trim(); m.$('#badgeColorPick').hidden = !v;
      const match = DB.badges().find((b) => b.name.toLowerCase() === v.toLowerCase());
      if (match) badgeColor = match.color; else if (!v) badgeColor = '#9e9e9e';
      drawBadgeColor();
    });
    m.$('#badgeColorInput').addEventListener('input', (e) => { badgeColor = e.target.value; drawBadgeColor(); });
    drawV(); drawAttrs(); drawSpecExtra(); drawNewAttrs(); drawBadgeColor(); applyKind();
    m.$('#pImg').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > 5e6) { toast('Ukuran foto maksimal 5 MB.', 'err'); return; }
      e.target.value = '';
      /* Atur posisi & zoom dulu supaya foto produk tidak terpotong asal (hasil persegi 800×800) */
      const out = await UI.cropImage(f, { aspect: 1, size: 800, title: 'Atur foto barang' }); if (!out) return;
      img = out; drawMain(); upl(out);
    });
    function drawMain() { m.$('#prev').innerHTML = `${img ? `<img src="${asset(img)}" alt="">` : '<i class="fa-regular fa-image"></i>'}<span class="pf-main-tag">Foto utama</span>`; }
    function drawGal() {
      m.$('#galGrid').innerHTML = gallery.map((g, i) => `<div class="pf-gal-it"><img src="${asset(g)}" alt="Foto ${i + 2}"><span class="n">${i + 2}</span>
          <div class="acts"><button type="button" data-gmain="${i}" title="Jadikan foto utama"><i class="fa-solid fa-star"></i></button><button type="button" data-gdel="${i}" title="Hapus foto"><i class="fa-solid fa-xmark"></i></button></div></div>`).join('')
        + (gallery.length < 8 ? `<label class="pf-gal-add"><i class="fa-solid fa-plus"></i><span>Tambah foto</span><small>${8 - gallery.length} lagi</small><input type="file" accept="image/*" multiple data-gadd hidden></label>` : '');
    }
    m.$('#galGrid').addEventListener('change', async (e) => {
      const t = e.target; if (!t.matches('[data-gadd]')) return; const files = [...t.files].slice(0, 8 - gallery.length); t.value = '';
      for (const f of files) { if (gallery.length >= 8) break; const out = await pick(f, `Atur foto ${gallery.length + 2}`); if (!out) continue; gallery.push(out); drawGal(); upl(out); dirty = true; }
    });
    m.$('#galGrid').addEventListener('click', (e) => {
      const d = e.target.closest('[data-gdel]'), mn = e.target.closest('[data-gmain]');
      if (d) { gallery.splice(+d.dataset.gdel, 1); drawGal(); dirty = true; }
      if (mn) { const i = +mn.dataset.gmain; const old = img; img = gallery[i]; if (old) gallery[i] = old; else gallery.splice(i, 1); drawMain(); drawGal(); dirty = true; }
    });
    drawGal();
    /* Foto per varian: blok Foto varian (kunci = pilihan varian yang dipilih di "Foto untuk", mis. warna) */
    m.$('#vBox').addEventListener('change', async (e) => {
      const t = e.target; if (t.dataset.vimg == null) return; const v = t.dataset.vimg; const f = t.files && t.files[0]; t.value = '';
      const out = await pick(f, `Foto ${axLbl().toLowerCase()} ${v}`); if (!out) return; vImgs[v] = out; drawV(); upl(out); dirty = true;
    });
    m.$('#vBox').addEventListener('click', (e) => { const b = e.target.closest('[data-vdel]'); if (b) { e.preventDefault(); delete vImgs[b.dataset.vdel]; drawV(); dirty = true; return; }
      const ax = e.target.closest('[data-imgax]'); if (ax && +ax.dataset.imgax !== imgAx) { imgAx = +ax.dataset.imgax; drawV(); dirty = true; } });
    /* Stok di form lebih banyak dari stok sekarang: tawarkan langsung membuka Restock dengan selisihnya */
    /* Pengurangan stok barang jual: alasan dipilih di sini (tanpa pengeluaran). Mengembalikan null bila dibatalkan. */
    /* Stok bertambah: pembelian baru atau hanya koreksi, dalam SATU jendela.
       Pembelian → isi harga beli, tanggal, supplier di sini juga; disimpan lewat finishRestock (sama persis dengan Restock).
       Mengembalikan { how: 'beli', cost, date, supplier, note } / { how: 'koreksi' } / null (kembali ke form). */
    const askAdd = (diff, plan) => new Promise((resolve) => {
      const nm = (sz) => (sz ? String(sz).split(DB.VSEP).join(' / ') : esc(E.pname.value.trim() || p.name || 'Barang'));
      const cost0 = E.cost && E.cost.value !== '' ? +E.cost.value : (p.cost != null && p.cost !== '' ? +p.cost : '');
      const sups = [...new Set((DB.restocks ? DB.restocks() : []).map((x) => x.supplier).filter(Boolean))].slice(0, 12); /* supplier yang pernah dipakai */
      const opt = (k, ic, t, d, dis) => `<button type="button" class="stk-opt" data-ad="${k}" ${dis ? 'disabled' : ''}><span class="ic"><i class="fa-solid ${ic}"></i></span><span><b>${t}</b><small>${d}</small></span><i class="fa-solid fa-chevron-right muted"></i></button>`;
      const am = modal({ guard: true, title: `Stok bertambah ${diff} · dari mana?`, size: 'lg', body: `<div class="stk-opts">
        ${opt('beli', 'fa-receipt', 'Pembelian baru', plan ? `Barang baru dibeli dari supplier. Dicatat sebagai pengeluaran "Pembelian Barang" di Keuangan.${fk === 'rent' ? ' Kode unit baru dibuat otomatis.' : ''}` : 'Belum bisa: susunan varian juga berubah. Lihat petunjuk di bawah.', !plan)}
        ${opt('koreksi', 'fa-pen-to-square', 'Hanya koreksi', 'Stok lama yang belum tercatat atau salah hitung. Tidak masuk Keuangan.')}</div>
        ${plan ? `<div class="ad-buy" id="adBuy" hidden>
          <ul class="ad-lines">${plan.map((l) => `<li><span>+${l.qty}</span>${nm(l.size)}</li>`).join('')}</ul>
          <div class="grid-3">
            <div class="field"><label>Harga beli per unit (Rp) <span class="req">*</span></label><input class="input" type="number" min="0" id="adCost" value="${cost0}" placeholder="Harga dari supplier"></div>
            <div class="field"><label>Tanggal beli</label><input class="input" type="date" id="adDate" value="${D.today()}" max="${D.today()}"></div>
            <div class="field"><label>Supplier <span class="opt">(opsional)</span></label><input class="input" id="adSup" list="adSupL" placeholder="Nama toko / supplier"><datalist id="adSupL">${sups.map((x) => `<option value="${esc(x)}">`).join('')}</datalist></div>
          </div>
          <div class="ad-sum" id="adSum"></div>
        </div>` : `<div class="notice amber" style="margin-top:12px"><i class="fa-solid fa-circle-info"></i><div>Anda <b>mengubah susunan varian</b> (menghapus / mengganti nama pilihan) <b>sekaligus menambah stok</b>. Supaya stok lama tidak tercampur dengan pembelian, simpan susunan varian dulu, lalu tambah stoknya.</div></div>`}`,
        foot: `<button class="btn btn-light" data-close>Kembali ke form</button>${plan ? '<button class="btn btn-primary" id="adOk" hidden><i class="fa-solid fa-check"></i> Simpan pembelian</button>' : '<button class="btn btn-primary" id="adFirst"><i class="fa-solid fa-layer-group"></i> Simpan perubahan varian dulu</button>'}` });
      let done = false; const fin = (v) => { if (done) return; done = true; am.close(); resolve(v); };
      const sum = () => { const c = +(am.$('#adCost') || {}).value || 0; am.$('#adSum').innerHTML = c ? `Total pengeluaran: <b>${diff} × ${rupiah(c)} = ${rupiah(diff * c)}</b>` : '<span class="muted">Isi harga beli untuk melihat total pengeluaran.</span>'; };
      if (plan) { am.$('#adCost').addEventListener('input', sum); sum(); }
      am.el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ad]');
        if (b && !b.disabled) {
          if (b.dataset.ad === 'koreksi') { fin({ how: 'koreksi' }); return; }
          am.$$('[data-ad]').forEach((x) => x.classList.toggle('on', x === b)); am.$('#adBuy').hidden = false; am.$('#adOk').hidden = false; setTimeout(() => am.$('#adCost').focus(), 50); return;
        }
        if (e.target.closest('#adOk')) { const c = +am.$('#adCost').value || 0; if (!c) { am.$('#adCost').classList.add('err'); am.$('#adCost').focus(); toast('Isi harga beli per unit.', 'err'); return; }
          fin({ how: 'beli', cost: c, date: am.$('#adDate').value || D.today(), supplier: am.$('#adSup').value.trim(), note: '' }); return; }
        if (e.target.closest('#adFirst')) { fin({ how: 'struktur' }); return; }
        if (e.target.closest('[data-close]')) { if (!done) { done = true; resolve(null); } }
      });
    });
    const askKoreksi = (diff) => new Promise((resolve) => {
      const km = modal({ guard: true, title: `Stok berkurang ${diff} · alasannya?`, body: `
        <div class="notice" style="margin-bottom:12px"><i class="fa-solid fa-circle-info"></i><div>Pengurangan stok <b>tidak</b> mengubah Keuangan. ${fk === 'rent' ? 'Unit yang sedang di gudang dinonaktifkan otomatis dan tetap terlihat di Daftar unit.' : ''}</div></div>
        <div class="grid-2"><div class="field"><label>Alasan <span class="req">*</span></label><select class="select" id="kxWhy"><option>Barang rusak</option><option>Barang hilang</option><option>Hitung ulang stok</option><option>Salah input sebelumnya</option>${fk === 'buy' ? '<option>Dijual di luar sistem</option>' : ''}<option>Lainnya</option></select></div>
        <div class="field"><label>Catatan <span class="opt">(wajib bila Lainnya)</span></label><input class="input" id="kxNote" maxlength="120"></div></div>`,
        foot: '<button class="btn btn-light" data-close>Kembali ke form</button><button class="btn btn-primary" id="kxOk"><i class="fa-solid fa-check"></i> Simpan</button>' });
      km.$('#kxOk').addEventListener('click', () => {
        const why = km.$('#kxWhy').value; const note = km.$('#kxNote').value.trim();
        if (why === 'Lainnya' && !note) { km.$('#kxNote').classList.add('err'); km.$('#kxNote').focus(); return; }
        km.close(); resolve({ why, note });
      });
      km.el.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) resolve(null); });
    });
    m.$('#pSave').addEventListener('click', async () => {
      if (pend.size) { const b = m.$('#pSave'); const h = b.innerHTML; b.disabled = true; b.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Mengunggah foto…'; await Promise.allSettled([...pend]); b.disabled = false; b.innerHTML = h; }
      if (!validate(F, { pname: (v) => (v.length < 3 ? 'Nama minimal 3 karakter.' : ''), stock: (v) => (v === '' || +v < 0 ? 'Stok tidak valid.' : ''),
        rent: () => (fk === 'rent' && +E.rent.value <= 0 ? 'Isi harga sewa per malam.' : ''), price: () => (fk === 'buy' && !isVar() && +E.price.value <= 0 ? 'Isi harga jual.' : ''), cost: (v) => (fk === 'buy' && String(v).replace(/[^\d]/g, '') === '' ? 'Isi harga beli (modal) supaya laba penjualan bisa dihitung.' : ''), minDays: (v) => (fk === 'rent' && !(+v >= 1) ? 'Minimal 1 malam.' : '') })) return;
      let variant = null;
      if (isVar()) {
        const C = combos();
        if (!C.length) { toast(is2() ? `Centang minimal satu ${lbl1().toLowerCase()} dan satu ${lbl2().toLowerCase()}, atau pilih "Tanpa varian".` : 'Centang minimal satu nilai varian, atau pilih "Tanpa varian".', 'err'); return; }
        const a = curAttr();
        if (!L1.trim()) { toast('Isi nama varian (mis. Warna atau Ukuran).', 'err'); const f = m.$('[data-lbl="1"]'); if (f) f.focus(); return; }
        if (is2() && !L2.trim()) { toast('Isi nama varian kedua, atau hapus varian kedua.', 'err'); return; }
        if (is2() && norm(L1) === norm(L2)) { toast('Nama varian 1 dan 2 tidak boleh sama.', 'err'); return; }
        if (fk === 'buy') { const noPrice = C.filter((c) => !(+priceMap[c.name] > 0) && !(+E.price.value > 0)); if (noPrice.length) { toast(`Isi harga jual untuk ${noPrice.length > 2 ? noPrice.length + ' varian' : noPrice.map((c) => c.name).join(', ')}.`, 'err'); return; } }
        variant = { attrId: a ? a.id : '', label: lbl1(), options: C.map((c) => Object.assign({ name: c.name, stock: Math.max(0, stockOf(c)) }, is2() ? { v1: c.v1, v2: c.v2 } : {},
          fk === 'buy' ? { price: +priceMap[c.name] > 0 ? +priceMap[c.name] : +E.price.value || 0 } : {}, skuMap[c.name] ? { sku: skuMap[c.name] } : {})) };
        if (is2()) { const a2 = attrById(vattr2); Object.assign(variant, { attrId2: a2 ? a2.id : '', label2: lbl2() }); }
        if (!p.id && !variant.options.some((o) => o.stock > 0) && fk === 'rent') { toast('Isi stok minimal 1 unit pada salah satu kombinasi.', 'err'); return; }
        for (const o of variant.options) { const used = usedOf(o.name); if (o.stock < used) { toast(`Stok ${o.name} tidak boleh kurang dari ${used} (sedang dipakai booking).`, 'err'); return; } }
        if (V0) { const gone = V0.options.filter((o) => !variant.options.some((x) => x.name === o.name) && usedOf(o.name)); if (gone.length) { toast(`${gone.map((o) => o.name).join(', ')} masih dipakai booking aktif, tidak bisa dihapus.`, 'err'); return; } }
        /* Edit hanya membagi unit yang sudah ada ke kombinasi baru. Total tidak boleh bertambah atau berkurang di sini:
           tambah stok lewat Restock, pindah stok antar kombinasi lama lewat Koreksi stok. */
        if (fk === 'rent' && p.units) {
          /* kombinasi yang tetap ada (terkunci) = nama lama yang masih dipakai di varian baru */
          const keptNames = new Set(variant.options.map((o) => o.name).filter((n) => V0 && V0.options.some((o) => o.name === n)));
          const unplacedUnits = p.units.filter((u) => u.status !== 'terjual' && u.status !== 'nonaktif' && !keptNames.has(u.size));
          const unplaced = unplacedUnits.length;
          const newSum = variant.options.filter((o) => !keptNames.has(o.name)).reduce((s0, o) => s0 + (+o.stock || 0), 0);
          /* unit yang belum berkombinasi wajib dipilih kombinasinya (lihat cek di bawah) */
        }
      } else if (p.id && DB.hasVariant(p) && p.variant.options.some((o) => bookedSize(p.id, o.name))) { toast('Varian tidak bisa dilepas karena masih dipakai di booking aktif.', 'err'); return; }
      let stkChange = null, restockAfter = null, stockOverride = null, buyInfo = null, reopenStock = false;
      if (p.id) {
        const oldTot = DB.hasVariant(p) ? p.variant.options.reduce((a, o) => a + (+o.stock || 0), 0) : (+p.stock || 0);
        const newTot = variant ? variant.options.reduce((a, o) => a + (+o.stock || 0), 0) : (parseInt(E.stock.value, 10) || 0);
        if (newTot > oldTot) {
          /* Stok bertambah: tanya dulu. Pembelian baru → alur Restock asli (stok + pengeluaran "Pembelian Barang" + riwayat restock di server).
             Koreksi → stok langsung disimpan, tidak masuk Keuangan. */
          const diff = newTot - oldTot;
          const keyOf = (o) => String(o.v1 != null ? o.v1 : String(o.name).split(DB.VSEP)[0]);
          const rest = {};
          if (V0 && variant) V0.options.filter((x) => !variant.options.some((o) => o.name === x.name)).forEach((x) => { const k = keyOf(x); rest[k] = (rest[k] || 0) + (+x.stock || 0); });
          /* Dari tanpa varian → bervarian: stok lama = unit lama yang ditempatkan (sewa) atau diisi berurutan sesuai tabel (jual) */
          const placed = {}; Object.values(assign).forEach((n) => { placed[n] = (placed[n] || 0) + 1; }); let left0 = oldTot;
          const structure = variant ? variant.options.map((o) => {
            if (!V0) { const s0 = fk === 'rent' && (p.units || []).length ? (placed[o.name] || 0) : Math.min(+o.stock || 0, left0); left0 -= s0; return s0; }
            const ex = V0 && V0.options.find((x) => x.name === o.name); if (ex) return +ex.stock || 0;
            const k = keyOf(o); const s0 = Math.min(rest[k] || 0, +o.stock || 0); rest[k] = (rest[k] || 0) - s0; return s0; }) : [oldTot];
          const adds = variant ? variant.options.map((o, i) => (+o.stock || 0) - structure[i]) : [diff];
          const canPlan = structure.reduce((a, b) => a + b, 0) === oldTot && !adds.some((x) => x < 0);
          const plan = variant ? variant.options.map((o, i) => ({ size: o.name, qty: adds[i], isNew: false })).filter((x) => x.qty > 0) : [{ size: '', qty: diff, isNew: false }];
          const ans = await askAdd(diff, canPlan ? plan : null); if (!ans) return;
          if (ans.how === 'beli') { restockAfter = plan; buyInfo = ans; stockOverride = oldTot; if (variant) variant.options = variant.options.map((o, i) => Object.assign({}, o, { stock: structure[i] })); }
          else if (ans.how === 'struktur') {
            /* Simpan susunan varian dulu dengan stok lama; form dibuka lagi di bagian stok untuk menambah */
            /* Pilihan lama yang tetap ada → stok lama; pilihan baru → 0. Stok dari pilihan yang dihapus = pengurangan (wajib alasan). */
            if (!variant) return;
            variant.options = variant.options.map((o) => { const ex = V0 && V0.options.find((x) => x.name === o.name); return Object.assign({}, o, { stock: ex ? +ex.stock || 0 : 0 }); });
            const kept = variant.options.reduce((a, o) => a + (+o.stock || 0), 0); const gone = oldTot - kept;
            if (gone > 0) { const kx = await askKoreksi(gone); if (!kx) return; stkChange = { why: kx.why + (kx.note ? ': ' + kx.note : '') + ' (pilihan varian dihapus)', oldTot, newTot: kept }; }
            reopenStock = true; stockOverride = kept;
          }
          else stkChange = { why: 'Koreksi (bukan pembelian)', oldTot, newTot, plus: true };
        }
        if (newTot < oldTot) {
          /* Stok berkurang: alasan wajib. Barang sewa: unit di gudang dinonaktifkan otomatis (reconcileUnits), unit yang sedang disewa tidak tersentuh */
          const kx = await askKoreksi(oldTot - newTot); if (!kx) return;
          stkChange = { why: kx.why + (kx.note ? ': ' + kx.note : ''), oldTot, newTot };
        }
      }
      const missing = infoAttrs(E.cat.value).filter((a) => a.required && !String(attrVals[a.id] || '').trim());
      if (missing.length) { toast(`Isi atribut wajib: ${missing.map((a) => a.name).join(', ')}.`, 'err'); return; }
      /* "Atribut lain": tolak nama yang sama persis dengan field Atribut tambahan yang sudah ada, supaya tidak diam-diam menimpa nilai di field aslinya */
      const clashAttr = newAttrs.find((r) => { const n = String(r.name || '').trim(); return n && infoAttrs(E.cat.value).some((a) => a.name.toLowerCase() === n.toLowerCase()); });
      if (clashAttr) { toast(`"${clashAttr.name}" sudah ada di Atribut tambahan di atas, isi nilainya di situ saja (bukan di Atribut lain).`, 'err'); return; }
      const reqVar = varAttrs(E.cat.value).filter((a) => a.required);
      if (reqVar.length && !variant) { toast(`Kategori ini wajib memakai varian ${reqVar.map((a) => a.name).join(' / ')}.`, 'err'); return; }
      const attrs = {}; infoAttrs(E.cat.value).forEach((a) => { const v = String(attrVals[a.id] || '').trim(); if (v) attrs[a.id] = v; });
      if (!img && gallery.length) { img = gallery.shift(); drawMain(); drawGal(); } /* foto utama kosong: foto lain pertama jadi utama */
      if (!img) { toast('Upload minimal 1 foto barang (foto utama).', 'err'); return; }
      if (variant) { const ax2 = is2() && imgAx === 2; const keep = new Set(ax2 ? vals2() : vals1()); const vi = {}; Object.keys(vImgs).forEach((k) => { if (keep.has(k) && vImgs[k]) vi[k] = vImgs[k]; });
        if (Object.keys(vi).length) { variant.imgs = vi; if (ax2) variant.imgAxis = 2; } }
      /* Atribut kedua dihapus: unit lama ikut ke kombinasi dengan ukuran yang sama (stok per ukuran sudah dijumlahkan di form) */
      if (fk === 'rent' && variant && p.id && !is2() && V0 && V0.label2) unplacedList().forEach((u) => { if (assign[u.code]) return; const v1 = parts0(u.size)[0]; const c = combos().find((x) => x.v1 === v1); if (c) assign[u.code] = c.name; });
      if (fk === 'rent' && variant && p.id) { const pend = unplacedList().filter((u) => !assign[u.code]); if (pend.length) { toast(`${pend.length} unit lama (${pend.map((u) => u.code).join(', ')}) belum punya ${lbl1().toLowerCase()}. Tambah stok di tabel atau atur satu-satu.`, 'err'); return; } }
      let units = p.units ? JSON.parse(JSON.stringify(p.units)) : null;
      if (units) units.forEach((u) => { if (assign[u.code]) u.size = assign[u.code]; });
      if (units && (+E.rent.value || 0) > 0) {
        const alive = (u) => u.status !== 'terjual' && u.status !== 'nonaktif';
        /* Struktur varian berubah (mis. 1 atribut → 2 atribut): unit lama dipindah ke kombinasi baru dengan nilai atribut 1 yang sama */
        if (variant) {
          const names = variant.options.map((o) => o.name); const room = {}; variant.options.forEach((o) => { room[o.name] = o.stock - units.filter((u) => alive(u) && u.size === o.name).length; });
          units.filter((u) => alive(u) && !names.includes(u.size)).forEach((u) => { const v1 = String(u.size || '').split(DB.VSEP)[0];
            /* Bandingkan sebagai teks (v1 bisa tersimpan angka) dan cadangkan dari awalan nama kombinasi ("39 / Abu-abu" → "39") */
            const cand = variant.options.find((o) => String(o.v1 != null ? o.v1 : String(o.name).split(DB.VSEP)[0]) === v1 && room[o.name] > 0);
            if (cand) { u.size = cand.name; room[cand.name] -= 1; u.log = u.log || []; u.log.push({ at: D.nowStamp(), text: `Varian unit disesuaikan: ${v1 || '-'} → ${cand.name}`, by: Admin.me.name }); } });
        } else if (DB.hasVariant(p)) units.forEach((u) => { delete u.size; });
        const live = (size) => units.filter((u) => alive(u) && (size == null || u.size === size)).length;
        const stray = variant ? units.filter((u) => alive(u) && !variant.options.some((o) => o.name === u.size)).length : 0;
        if (stray) { const sz = [...new Set(units.filter((u) => alive(u) && !variant.options.some((o) => o.name === u.size)).map((u) => String(u.size || '').split(DB.VSEP)[0]))]; toast(`Ada ${stray} unit fisik ${sz.join(', ')} yang belum masuk kombinasi. Isi stok kombinasi ${sz.join(', ')} minimal sebanyak unitnya, atau nonaktifkan unit lewat tombol Unit.`, 'err'); return; }
        if (p.id) {
          const targets = variant ? Object.fromEntries(variant.options.map((o) => [o.name, o.stock])) : { '': stockOverride != null ? stockOverride : (parseInt(E.stock.value, 10) || 0) };
          const err = reconcileUnits(units, targets, stkChange ? stkChange.why : '');
          if (err) { toast(err, 'err'); return; }
        }
      }
      const all = prods();
      const t = (k) => (E[k].value || '').trim();
      const obj = Object.assign({}, p, { id: p.id || 'p' + (Math.max(0, ...all.map((x) => parseInt(x.id.slice(1), 10) || 0)) + 1), name: t('pname'), cat: E.cat.value, cond: E.cond.value,
        rent: fk === 'rent' ? Math.max(0, +E.rent.value || 0) : 0, rent3: fk === 'rent' ? Math.max(0, +E.rent3.value || 0) : 0, rent5: fk === 'rent' ? Math.max(0, +E.rent5.value || 0) : 0, price: fk === 'buy' ? Math.max(0, +E.price.value || 0) : 0, cost: fk === 'buy' ? Math.max(0, +String(E.cost.value).replace(/[^\d]/g, '') || 0) : (p.cost != null ? p.cost : null), stock: stockOverride != null ? stockOverride : Math.max(0, parseInt(E.stock.value, 10) || 0), badge: t('badge'),
        brand: sameBrand(t('brand')), sku: t('sku'), color: t('color'), material: t('material'), weight: t('weight'), dimension: t('dimension'), includes: t('includes'),
        minDays: Math.max(1, parseInt(E.minDays.value, 10) || 1), deposit: Math.max(0, +E.deposit.value || 0), variant, attrs,
        minStock: Math.max(0, parseInt(E.minStock.value, 10) || 0), serviceEvery: parseInt(E.serviceEvery.value, 10) || null, wash: fk === 'rent' && E.wash ? (E.wash.value === '1' ? true : E.wash.value === '0' ? false : null) : null,
        desc: t('desc'), specs: E.specs.value.split('\n').map((s) => s.trim()).filter(Boolean),
        specsExtra: specsExtra.map((x) => ({ label: String(x.label || '').trim(), value: String(x.value || '').trim() })).filter((x) => x.label && x.value),
        featured: fk === 'rent' && !!p.featured, /* diatur di Tampilan Beranda */ active: m.$('#pActive').checked, img, gallery: gallery.slice(0, 8) });
      /* Barang jual bervarian: harga barang = harga varian termurah (untuk kartu produk, urutan harga, & laporan) */
      if (variant && fk === 'buy') obj.price = Math.min(...variant.options.map((o) => +o.price || 0).filter((n) => n > 0));
      if (!variant) delete obj.variant;
      if (!obj.gallery.length) delete obj.gallery;
      if (!obj.specsExtra.length) delete obj.specsExtra;
      if (units) obj.units = units;
      const before = stockMap0(isNew ? null : DB.product(obj.id));
      if (stkChange) DB.audit({ type: 'barang', action: stkChange.plus ? `Koreksi stok ${obj.name}: +${stkChange.newTot - stkChange.oldTot} (bukan pembelian, tidak masuk Keuangan)` : `Koreksi stok ${obj.name} (${stkChange.why || 'pindah stok'})`, ref: obj.id, changes: [{ field: 'Stok', from: String(stkChange.oldTot), to: String(stkChange.newTot) }] });
      /* Nilai baru yang diketik di kombobox Kondisi / Label / Atribut tambahan → otomatis masuk ke daftar pusat (Konfigurasi Sistem) */
      (function saveNewComboValues() {
        const condName = String(obj.cond || '').trim(); const condAll = DB.conditions();
        if (condName && !condAll.some((c) => c.name.toLowerCase() === condName.toLowerCase())) {
          const next = [...condAll, { name: condName, rentable: true, tone: 'gray' }];
          DB.saveConfig('conditions', next, `Menambah status barang baru "${condName}" dari form barang`, [{ field: 'Status barang', from: '', to: condName }]);
        }
        const badgeName = String(obj.badge || '').trim();
        if (badgeName) {
          const badgeAll = DB.badges(); const idx = badgeAll.findIndex((b) => b.name.toLowerCase() === badgeName.toLowerCase());
          if (idx < 0) { badgeAll.push({ name: badgeName, color: badgeColor }); DB.saveConfig('badges', badgeAll, `Menambah label barang baru "${badgeName}" (warna ${badgeColor}) dari form barang`, [{ field: 'Label barang', from: '', to: `${badgeName} (${badgeColor})` }]); }
          else if (badgeAll[idx].color !== badgeColor) { const oldColor = badgeAll[idx].color; badgeAll[idx].color = badgeColor; DB.saveConfig('badges', badgeAll, `Mengubah warna label "${badgeName}" dari form barang`, [{ field: `Warna label ${badgeName}`, from: oldColor, to: badgeColor }]); }
        }
        const attrAll = DB.attributes(true); let attrCh = false; const added = [];
        infoAttrs(E.cat.value).filter((a) => a.type === 'pilihan').forEach((a) => {
          const v = String(attrs[a.id] || '').trim(); if (!v) return; const def = attrAll.find((x) => x.id === a.id);
          if (def && !def.values.some((x) => x.toLowerCase() === v.toLowerCase())) { def.values.push(v); attrCh = true; added.push({ field: def.name, from: '', to: v }); }
        });
        /* "+ Tambah atribut lain": field atribut baru yang diketik langsung dari form barang (bukan dari Konfigurasi Sistem).
           Kalau namanya sudah ada (di kategori manapun), nilai baru ditambahkan ke daftar pilihan yang sudah ada & kategori ini diikutkan;
           kalau belum ada sama sekali, dibuat definisi atribut baru (tipe pilihan, bukan varian) khusus kategori ini. */
        newAttrs.forEach((row) => {
          const name = String(row.name || '').trim(), val = String(row.value || '').trim(); if (!name || !val) return;
          /* Cegah tabrakan diam-diam: kalau namanya sama persis dengan field Atribut tambahan yang sudah tampil di atas,
             abaikan baris ini (nilai yang benar sudah diisi lewat field aslinya, bukan di sini). */
          if (infoAttrs(E.cat.value).some((a) => a.name.toLowerCase() === name.toLowerCase())) return;
          let def = attrAll.find((x) => x.name.toLowerCase() === name.toLowerCase());
          if (def) {
            if (!(def.cats || []).includes(E.cat.value)) { def.cats = [...(def.cats || []), E.cat.value]; attrCh = true; }
            if (def.type === 'pilihan' && !def.values.some((x) => x.toLowerCase() === val.toLowerCase())) { def.values.push(val); attrCh = true; }
          } else {
            def = { id: 'at-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Math.random().toString(36).slice(2, 6), name, type: 'pilihan', values: [val], variant: false, cats: [E.cat.value], required: false, active: true };
            attrAll.push(def); attrCh = true;
          }
          obj.attrs[def.id] = val; added.push({ field: def.name, from: '', to: val });
        });
        if (attrCh) DB.saveConfig('attributes', attrAll, 'Menambah atribut barang baru dari form barang', added);
      })();
      DB.saveProduct(obj); m.close(); toast(isNew ? 'Barang baru ditambahkan.' : 'Perubahan disimpan.'); draw();
      /* Tambah stok lewat Restock: struktur sudah tersimpan, sekarang Restock terbuka dengan kombinasi terisi */
      if (restockAfter && buyInfo) { setTimeout(() => finishRestock(obj.id, restockAfter.map((l) => ({ size: l.size, qty: l.qty })), buyInfo), 230); return; }
      if (restockAfter) { setTimeout(() => restockModal(obj.id, { rows: restockAfter }), 230); return; }
      if (reopenStock) { toast('Susunan varian disimpan. Sekarang ketik tambahan stoknya.'); setTimeout(() => stockChoice(obj.id), 300); return; }
      /* Stok bertambah lewat form (bukan Restock): tanyakan apakah ini pembelian baru → catat ke pengeluaran */
      const after = stockMap0(DB.product(obj.id)); const add = Object.keys(after).map((k) => ({ size: k === '_' ? '' : k, qty: after[k] - (before[k] || 0) })).filter((x) => x.qty > 0);
      const sumOf = (M) => Object.values(M).reduce((a, n) => a + n, 0);
      /* Hanya tanyakan pembelian bila TOTAL stok memang naik. Edit membagi stok yang ada, jadi total sama = bukan pembelian */
      if (add.length && isNew) purchasePrompt(DB.product(obj.id), add, isNew, fk); /* barang lama: sudah ditanya sebelum simpan (askAdd) */
    });
  }
  const stockMap0 = (p) => { const M = {}; if (!p) return M; if (DB.hasVariant(p)) p.variant.options.forEach((o) => { M[o.name] = +o.stock || 0; }); else M._ = +p.stock || 0; return M; };
  function purchasePrompt(p, add, isNew, fk) {
    const qty = add.reduce((a, x) => a + x.qty, 0); const rent = fk === 'rent';
    const m = modal({ guard: true, title: isNew ? 'Stok awal: barang baru dibeli?' : `Stok ${esc(p.name)} bertambah ${qty} unit`, body: `
      <p style="font-size:13.5px;margin:0 0 10px">${isNew ? `Barang ini dibuat dengan stok awal <b>${qty} unit</b>.` : `Stok bertambah <b>${qty} unit</b>${add.some((x) => x.size) ? ` (${esc(add.map((x) => `${x.size} +${x.qty}`).join(', '))})` : ''}.`} Apakah ini <b>pembelian baru</b>?</p>
      <div class="notice" style="margin-bottom:12px"><i class="fa-solid fa-circle-info"></i><div><b>Ya, pembelian baru</b> → dicatat sebagai pengeluaran <b>Pembelian Barang</b> lini <b>${rent ? 'Rental' : 'Penjualan'}</b>, supaya rekap keuangan benar.<br><b>Bukan</b> → hanya koreksi data / stok lama yang sudah dimiliki toko, tidak masuk keuangan.</div></div>
      <div class="grid-2"><div class="field"><label>Harga beli per unit (Rp)</label><input class="input" type="number" min="0" id="ppCost" value="${p.cost || ''}" placeholder="Harga dari supplier"></div>
      <div class="field"><label>Supplier <span class="opt">(opsional)</span></label><input class="input" id="ppSup"></div></div>
      <div class="kv total" id="ppSum"></div>`,
      foot: '<button class="btn btn-light" id="ppNo">Bukan, hanya koreksi</button><button class="btn btn-primary" id="ppOk"><i class="fa-solid fa-receipt"></i> Ya, pembelian baru</button>' });
    const sum = () => { m.$('#ppSum').innerHTML = `<span>Total pengeluaran</span><span>${qty} × ${rupiah(+m.$('#ppCost').value || 0)} = <b>${rupiah(qty * (+m.$('#ppCost').value || 0))}</b></span>`; };
    m.$('#ppCost').addEventListener('input', sum); sum(); setTimeout(() => m.$('#ppCost').focus(), 60);
    m.$('#ppNo').addEventListener('click', () => { m.close(); if (!isNew) DB.audit({ type: 'stok', action: `Koreksi stok ${p.name}: +${qty} (bukan pembelian, tidak masuk Keuangan)`, ref: p.id }); toast('Stok disimpan sebagai koreksi (tidak masuk Keuangan).'); });
    m.$('#ppOk').addEventListener('click', () => { const r = DB.recordPurchase({ productId: p.id, kind: fk, lines: add, cost: +m.$('#ppCost').value, supplier: m.$('#ppSup').value.trim() });
      if (!r.ok) { toast(r.msg, 'err'); m.$('#ppCost').focus(); return; } m.close(); draw(); toast(`Pembelian ${rupiah(r.amount)} tercatat di Keuangan (lini ${rent ? 'Rental' : 'Penjualan'}).`); });
  }
  /* ---------- Restock barang jual ----------
     Stok bertambah + harga beli diperbarui + pengeluaran "Pembelian Barang" (lini Penjualan) tercatat otomatis. */
  /* Restock: satu form untuk satu nota supplier. Tiap baris = satu kombinasi (ukuran/warna) + jumlah.
     Harga beli, tanggal, dan supplier berlaku untuk semua baris → SATU pengeluaran "Pembelian Barang". */
  /* Satu tombol "Ubah stok": tanya tambah atau kurangi, lalu buka alur yang tepat (stok selalu tercatat dengan alasan) */
  /* Tombol "Ubah stok": buka form barang langsung di bagian Varian & stok. Stok diketik; alasannya ditanya saat Simpan. */
  function stockChoice(pid) {
    const p = DB.product(pid); if (!p) return; form(p);
    setTimeout(() => { const t = document.querySelector('#pfs2') || document.querySelector('#stockF'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const inp = document.querySelector('#stockF input:not([readonly])') || document.querySelector('[data-vs]'); if (inp) setTimeout(() => inp.focus({ preventScroll: true }), 400); }, 350);
  }
  function restockModal(pid, opts = {}) {
    const p = DB.product(pid); if (!p) return;
    const rent = kindOf(p) === 'rent'; const sized = DB.hasVariant(p); const two = sized && DB.isVar2(p);
    const vl = DB.variantLabel(p) || 'Ukuran';
    const lab = (name) => (two ? DB.vParts(p, name).join(' / ') : name);
    const initRows = opts.rows || (opts.size || opts.newCombo ? [{ size: opts.size || '', qty: opts.qty, newCombo: opts.newCombo || null }] : [{}]);
    const rowHtml = (r = {}) => `<div class="rs-b-row">
        ${sized ? `<select class="select" data-f="sz"><option value="">Pilih ${esc(vl.toLowerCase())}…</option>${p.variant.options.map((o) => `<option value="${esc(o.name)}">${esc(lab(o.name))} · stok ${o.stock}</option>`).join('')}<option value="__new">+ ${two ? 'Kombinasi' : esc(vl)} baru…</option></select>` : '<span class="muted" style="font-size:13px">Stok barang</span>'}
        <input class="input" type="number" min="1" max="200" data-f="qty" placeholder="Jumlah" value="${r.qty ? esc(String(r.qty)) : ''}">
        <span class="rs-sub muted">—</span>
        <button type="button" class="icon-btn" data-f="x" aria-label="Hapus baris" title="Hapus baris"><i class="fa-solid fa-xmark"></i></button>
        ${sized ? `<div class="rs-b-new" hidden><input class="input" data-f="v1" placeholder="${esc(p.variant.label)} baru (mis. 44)" maxlength="30" value="${esc(r.newCombo ? r.newCombo.v1 || '' : '')}">${two ? `<input class="input" data-f="v2" placeholder="${esc(p.variant.label2)} baru (mis. Hitam)" maxlength="30" value="${esc(r.newCombo ? r.newCombo.v2 || '' : '')}">` : ''}</div>` : ''}
      </div>`;
    const m = modal({ guard: true, title: `Restock ${rent ? 'barang sewa' : 'barang jual'} · ${esc(p.name)}`, size: 'lg', body: `
      <div class="rs-head"><img src="${asset(p.img)}" alt=""><div><b>${esc(p.name)}</b><small>${rent ? `<b>${p.stock}</b> unit sewa · tarif ${rupiah(p.rent)}/malam` : `Stok sekarang <b>${p.stock}</b> unit · harga jual ${rupiah(p.price)}`}</small></div></div>
      ${rent ? '<div class="notice green" style="margin:0 0 12px"><i class="fa-solid fa-barcode"></i><div>Unit fisik baru dibuat otomatis dengan kode lanjutan dan langsung bisa disewakan. Satu nota = satu pengeluaran <b>Pembelian Barang</b> (lini Rental).</div></div>' : '<p class="muted" style="font-size:12.5px;margin:0 0 10px"><i class="fa-solid fa-circle-info"></i> Satu nota = satu pengeluaran <b>Pembelian Barang</b> (lini Penjualan). Belanja stok tidak mengurangi laba.</p>'}
      <div class="rs-b-head muted">${sized ? esc(vl) + (two ? ' & ' + esc(p.variant.label2) : '') + ' · jumlah' : 'Jumlah'}</div>
      <div id="rsBRows">${initRows.map((r) => rowHtml(r)).join('')}</div>
      <button type="button" class="btn btn-light btn-sm" id="rsBAdd"><i class="fa-solid fa-plus"></i> Tambah baris</button>
      <div class="grid-3" style="margin-top:14px">
        <div class="field"><label>Harga beli per unit (Rp) <span class="req">*</span></label><input class="input" type="number" min="0" id="rsCost" value="${p.cost != null && p.cost !== '' ? p.cost : ''}" placeholder="Harga dari supplier"></div>
        <div class="field"><label>Tanggal beli</label><input class="input" type="date" id="rsDate" value="${T}" max="${T}"></div>
        <div class="field"><label>Supplier / toko <span class="opt">(opsional)</span></label><input class="input" id="rsSup" placeholder="Contoh: ${rent ? 'Consina Store Purwokerto' : 'Toko Sumber Gas'}"></div>
      </div>
      <div class="field"><label>Catatan <span class="opt">(opsional)</span></label><input class="input" id="rsNote" placeholder="Contoh: no. nota 0231, garansi 1 tahun"></div>
      <div class="rs-sum" id="rsSum"></div>`,
      foot: '<button class="btn btn-light" data-close>Batal</button><button class="btn btn-primary" id="rsOk"><i class="fa-solid fa-check"></i> Simpan restock</button>' });
    const num = (el) => +String((el && el.value) || '').replace(/[^\d]/g, '') || 0;
    const rowsEl = () => m.$$('.rs-b-row');
    rowsEl().forEach((row, i) => { const r = initRows[i] || {}; if (sized && r.newCombo) row.querySelector('[data-f="sz"]').value = '__new'; else if (sized && r.size) row.querySelector('[data-f="sz"]').value = r.size; });
    const sum = () => {
      let q = 0;
      rowsEl().forEach((row) => {
        const qty = num(row.querySelector('[data-f="qty"]')); q += qty;
        const sz = row.querySelector('[data-f="sz"]'); const isNew = sz && sz.value === '__new';
        const nv = row.querySelector('.rs-b-new'); if (nv) nv.hidden = !isNew;
        const cur = sized ? (sz && sz.value && !isNew ? DB.sizeStock(p, sz.value) : null) : p.stock;
        row.querySelector('.rs-sub').textContent = isNew ? 'baru' : cur == null ? '—' : qty ? `${cur} → ${cur + qty}` : `stok ${cur}`;
      });
      const c = num(m.$('#rsCost'));
      m.$('#rsSum').innerHTML = `<div class="kv"><span>Total unit masuk</span><b>${q} unit${rent && q ? ' (unit fisik baru)' : ''}</b></div>
        <div class="kv"><span>Total belanja (satu pengeluaran)</span><strong>${q && c ? rupiah(q * c) : '-'}</strong></div>
        ${rent && c && p.rent ? `<div class="kv"><span>Balik modal per unit</span><span style="color:var(--g700);font-weight:700">± ${Math.ceil(c / p.rent)} malam sewa</span></div>` : ''}`;
    };
    m.$('#rsBAdd').addEventListener('click', () => { m.$('#rsBRows').insertAdjacentHTML('beforeend', rowHtml()); sum(); });
    m.el.addEventListener('click', (e) => {
      const x = e.target.closest('[data-f="x"]'); if (!x) return; const row = x.closest('.rs-b-row');
      if (rowsEl().length > 1) row.remove(); else row.querySelectorAll('input,select').forEach((i) => { i.value = ''; }); sum();
    });
    m.el.addEventListener('input', sum); m.el.addEventListener('change', sum); sum();
    setTimeout(() => { const f = rowsEl()[0]; const el = f && (f.querySelector('[data-f="sz"]') || f.querySelector('[data-f="qty"]')); if (el) el.focus(); }, 50);
    m.$('#rsOk').addEventListener('click', () => {
      const lines = []; let bad = null;
      rowsEl().forEach((row) => {
        const sz = row.querySelector('[data-f="sz"]'); const qEl = row.querySelector('[data-f="qty"]'); const q = num(qEl); const v = sz ? sz.value : '';
        if (!q && !v) return;
        if (sized && !v) { bad = bad || sz; return; }
        if (!q) { bad = bad || qEl; return; }
        if (v === '__new') {
          const v1 = row.querySelector('[data-f="v1"]').value.trim().replace(/\s+/g, ' ');
          const v2 = two ? row.querySelector('[data-f="v2"]').value.trim().replace(/\s+/g, ' ') : '';
          if (!v1 || (two && !v2)) { bad = bad || row.querySelector(!v1 ? '[data-f="v1"]' : '[data-f="v2"]'); return; }
          lines.push({ newCombo: { v1, v2 }, qty: q });
        } else lines.push({ size: v, qty: q });
      });
      m.el.querySelectorAll('.err').forEach((i) => i.classList.remove('err'));
      if (bad) { bad.classList.add('err'); bad.focus(); toast(sized && bad.matches('[data-f="sz"]') ? `Pilih ${vl.toLowerCase()} untuk setiap baris.` : 'Lengkapi baris restock yang ditandai.', 'err'); return; }
      if (!lines.length) { toast('Isi jumlah minimal satu baris.', 'err'); return; }
      const cost = num(m.$('#rsCost')); if (!cost) { toast('Isi harga beli per unit.', 'err'); m.$('#rsCost').focus(); return; }
      /* nilai baru → tambahkan ke atribut (supaya muncul di form barang & filter) */
      const newVals = lines.filter((l) => l.newCombo);
      if (newVals.length) {
        const all = DB.attributes(true); let ch = false; const added = [];
        newVals.forEach((l) => [[p.variant.attrId, l.newCombo.v1], [p.variant.attrId2, l.newCombo.v2]].forEach(([id, v]) => {
          const a = all.find((x) => x.id === id); if (a && v && !a.values.some((x) => x.toLowerCase() === v.toLowerCase())) { a.values.push(v); ch = true; added.push(v); } }));
        if (ch) DB.saveConfig('attributes', all, `Menambahkan nilai varian baru dari restock ${p.name}`, [{ field: 'Nilai', from: '', to: [...new Set(added)].join(', ') }]);
      }
      const date = m.$('#rsDate').value || T, supplier = m.$('#rsSup').value, note = m.$('#rsNote').value;
      if (!finishRestock(pid, lines, { cost, date, supplier, note }, () => m.close())) return;
      if (opts.onDone) setTimeout(opts.onDone, 300);
    });
  }
  /* Simpan pembelian stok (dipakai jendela Restock & jendela "Stok bertambah" di form barang).
     Satu fungsi yang sama → stok, pengeluaran "Pembelian Barang" di Keuangan, riwayat restock & kiriman ke server selalu identik. */
  function finishRestock(pid, lines, info, close) {
    const p = DB.product(pid); if (!p) return false;
    const rent = kindOf(p) === 'rent'; const two = DB.hasVariant(p) && DB.isVar2(p);
    const lab = (name) => (two ? DB.vParts(p, name).join(' / ') : name);
    const { cost, date, supplier, note } = info;
    const r = DB.restockBatch({ productId: pid, kind: rent ? 'rent' : 'sale', lines, cost, date, supplier, note });
    if (!r.ok) { toast(r.msg, 'err'); return false; }
    if (close) close();
      r.restocks.forEach((rec, i) => syncRestock({ productId: pid, qty: rec.qty, cost, size: rec.size, date, supplier, note, expenseId: r.expenseId, expenseTotal: i === 0 ? r.amount : null, units: rec.units || null }, rent));
    draw();
      if (rent) {
        modal({ title: 'Restock barang sewa tersimpan', body: `<div class="notice green" style="margin-bottom:12px"><i class="fa-solid fa-circle-check"></i><div><b>+${r.total} unit ${esc(p.name)}</b> siap disewakan. Satu pengeluaran ${rupiah(r.amount)} tercatat di Keuangan (lini Rental).</div></div>
          <ul class="ho-items" style="margin-bottom:10px">${r.restocks.map((x) => `<li><span>+${x.qty}</span> ${esc(x.size ? lab(x.size) : p.name)}${x.units && x.units.length ? `<div class="rs-units">${x.units.map((c) => `<span>${esc(c)}</span>`).join('')}</div>` : ''}</li>`).join('')}</ul>
          <p style="font-size:13px;margin:0 0 4px"><b>Kode unit baru</b> <span class="muted">(tempel label pada barang)</span></p>`,
          foot: `<button class="btn btn-light" data-close>Tutup</button><button class="btn btn-primary" data-close data-units-after="${p.id}"><i class="fa-solid fa-barcode"></i> Lihat unit</button>` }).el.addEventListener('click', (e) => { const b = e.target.closest('[data-units-after]'); if (b) setTimeout(() => { const x = document.querySelector(`[data-units="${b.dataset.unitsAfter}"]`); if (x) x.click(); }, 250); });
      } else toast(`Restock tersimpan: +${r.total} ${esc(p.name)}. Pengeluaran ${rupiah(r.amount)} tercatat di Keuangan.`);
    return true;
  }
  /* Tabel stok Ukuran × Warna (barang varian 2 atribut): total unit & tersedia hari ini per kombinasi */
  function varMatrix(pid) {
    const p = DB.product(pid); if (!p || !DB.isVar2(p)) return; const [A, B] = DB.variantAxes(p); const rent = kindOf(p) === 'rent';
    const cell = (a, b) => { const o = p.variant.options.find((x) => { const [v1, v2] = DB.vParts(p, x.name); return v1 === a && v2 === b; }); if (!o) return '<td class="muted">—</td>';
      const av = rent ? Rules.availableOn(p.id, T, null, o.name) : DB.saleableStock(p, o.name); return `<td><b>${o.stock}</b>${rent ? `<small class="${av ? '' : 'zero'}">${av} siap</small>` : ''}</td>`; };
    modal({ title: `Stok per kombinasi · ${esc(p.name)}`, size: 'lg', body: `<p class="muted" style="font-size:12.5px;margin:0 0 10px">Angka besar = jumlah ${rent ? 'unit' : 'stok'}${rent ? '; kecil = siap disewa hari ini' : ''}. Ubah stok lewat <b>Edit</b>, tambah unit lewat <b>Restock</b>.</p>
      <div class="var-mx var-mx-ro"><table><thead><tr><th>${esc(A.label)} \\ ${esc(B.label)}</th>${B.values.map((b) => `<th>${esc(b)}</th>`).join('')}<th>Total</th></tr></thead><tbody>
      ${A.values.map((a) => `<tr><td>${esc(a)}</td>${B.values.map((b) => cell(a, b)).join('')}<td><b>${p.variant.options.filter((o) => DB.vParts(p, o.name)[0] === a).reduce((x, o) => x + (+o.stock || 0), 0)}</b></td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Total</td>${B.values.map((b) => `<td>${p.variant.options.filter((o) => DB.vParts(p, o.name)[1] === b).reduce((x, o) => x + (+o.stock || 0), 0)}</td>`).join('')}<td>${p.stock}</td></tr></tfoot></table></div>`,
      foot: `<button class="btn btn-light" data-close>Tutup</button>${rent ? `<button class="btn btn-light" data-close data-after-close="units:${esc(p.id)}"><i class="fa-solid fa-barcode"></i> Unit fisik</button>` : ''}<button class="btn btn-primary" data-close data-after-close="restock:${esc(p.id)}"><i class="fa-solid fa-truck-ramp-box"></i> Restock</button>` });
  }
  /* Sambungkan restock ke backend yang sudah ada: POST api/admin/products/{id}/restock
     (server mencatat stok/unit fisik + pengeluaran "Pembelian Barang" + riwayat restock). Satu panggilan per barang.
     404 = barang belum ada di server (dibuat di perangkat ini) → diabaikan. */
  function syncRestock(a, rent) {
    if (!window.Api) return;
    Api.post(`api/admin/products/${encodeURIComponent(a.productId)}/restock`, { qty: a.qty, unit_cost: a.cost, kind: rent ? 'rent' : 'sale', size: a.size || (a.newCombo ? [a.newCombo.v1, a.newCombo.v2].filter(Boolean).join(DB.VSEP || ' / ') : '') || null, supplier: a.supplier || null, restock_date: a.date || null, note: a.note || null, expense_id: a.expenseId || null, expense_total: a.expenseTotal || null, from_app: true, unit_codes: a.units || null }, { redirectOn401: false })
      .then((r) => { if (r && !r.ok && r.status && ![404, 405].includes(r.status)) toast(`Restock tersimpan, tetapi gagal dikirim ke server: ${r.msg}`, 'err'); });
  }
  /* Restock beberapa barang sekaligus (satu nota supplier). Setiap baris memakai fungsi restock yang sama seperti
     restock per barang (DB.restock / DB.restockRent) → pengeluaran "Pembelian Barang" tetap tercatat per barang seperti biasa. */
  function restockMulti() {
    const rent = KIND === 'rent';
    const L = prods().filter((x) => kindOf(x) === KIND && x.active !== false).sort((a, b) => a.name.localeCompare(b.name));
    const lab = (x, n) => (DB.isVar2(x) ? DB.vParts(x, n).join(' / ') : n);
    const rowHtml = () => `<div class="rm-row"><select class="select" data-rm="p"><option value="">Pilih barang…</option>${L.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>
      <div class="rm-sz"><select class="select" data-rm="s" disabled><option value="">Tidak ada varian</option></select><a href="#" class="rm-sz-edit" data-rm="edit" hidden><i class="fa-solid fa-pen"></i> Atur varian di Edit Barang</a></div>
      <input class="input" type="number" min="1" data-rm="q" placeholder="Jumlah"><input class="input" type="number" min="0" data-rm="c" placeholder="Harga beli / unit">
      <span class="rm-sub">-</span><button type="button" class="icon-btn" data-rm="x" title="Hapus baris" aria-label="Hapus baris"><i class="fa-solid fa-xmark"></i></button></div>`;
    const m = modal({ guard: true, title: `Restock beberapa barang ${rent ? 'sewa' : 'jual'}`, size: 'xl', body: `
      <p class="muted" style="font-size:13px;margin:0 0 12px">Untuk belanja beberapa barang sekaligus dari satu supplier. ${rent ? 'Unit fisik baru dibuat otomatis per barang. ' : ''}Setiap barang dicatat sebagai pengeluaran "Pembelian Barang" di Keuangan. sama seperti restock per barang.</p>
      <div class="grid-3"><div class="field"><label>Tanggal beli</label><input class="input" type="date" id="rmDate" value="${T}" max="${T}"></div>
        <div class="field"><label>Supplier / toko <span class="opt">(opsional)</span></label><input class="input" id="rmSup"></div>
        <div class="field"><label>No. nota / catatan <span class="opt">(opsional)</span></label><input class="input" id="rmNote"></div></div>
      <div class="rm-head"><span>Barang</span><span>Ukuran / pilihan</span><span>Jumlah</span><span>Harga beli / unit</span><span>Subtotal</span><span></span></div>
      <div id="rmRows">${rowHtml()}${rowHtml()}</div>
      <button type="button" class="btn btn-light btn-sm" id="rmAdd"><i class="fa-solid fa-plus"></i> Tambah baris</button>
      <div class="rm-total"><span>Total belanja</span><b id="rmTot">Rp 0</b></div>`,
      foot: '<button class="btn btn-light" data-close>Batal</button><button class="btn btn-primary" id="rmOk"><i class="fa-solid fa-check"></i> Simpan restock</button>' });
    m.$('.modal-box').classList.add('wc-modal');
    const num = (el) => +String(el.value || '').replace(/[^\d]/g, '') || 0;
    const calc = () => { let t = 0; m.$$('.rm-row').forEach((r) => { const q = num(r.querySelector('[data-rm="q"]')), c = num(r.querySelector('[data-rm="c"]')); r.querySelector('.rm-sub').textContent = q && c ? rupiah(q * c) : '-'; t += q * c; }); m.$('#rmTot').textContent = rupiah(t);
      const n = m.$$('.rm-row').filter((r) => r.querySelector('[data-rm="p"]').value).length; m.$('#rmOk').innerHTML = `<i class="fa-solid fa-check"></i> Simpan restock${n ? ` (${n} barang)` : ''}`; };
    m.$('#rmAdd').addEventListener('click', () => { m.$('#rmRows').insertAdjacentHTML('beforeend', rowHtml()); calc(); });
    m.el.addEventListener('click', (e) => { const x = e.target.closest('[data-rm="x"]'); if (x) { const rows = m.$$('.rm-row'); if (rows.length > 1) x.closest('.rm-row').remove(); else x.closest('.rm-row').querySelectorAll('input,select').forEach((i) => { i.value = ''; }); calc(); } });
    m.el.addEventListener('change', (e) => { const sp = e.target.closest('[data-rm="p"]'); if (sp) { const r = sp.closest('.rm-row'); const x = DB.product(sp.value); const ss = r.querySelector('[data-rm="s"]'); const edit = r.querySelector('[data-rm="edit"]');
        if (x && DB.hasVariant(x)) { ss.disabled = false; ss.innerHTML = `<option value="">Pilih ${esc((DB.variantLabel(x) || 'pilihan').toLowerCase())}…</option>` + x.variant.options.map((o) => `<option value="${esc(o.name)}">${esc(lab(x, o.name))} (stok ${+o.stock || 0})</option>`).join(''); edit.hidden = true; }
        else { ss.disabled = true; ss.innerHTML = '<option value="">Tidak ada varian</option>'; edit.hidden = !x; if (x) edit.dataset.pid = x.id; }
        const ci = r.querySelector('[data-rm="c"]'); if (x && !ci.value && x.cost) ci.value = x.cost; } calc(); });
    m.el.addEventListener('click', (e) => { const ed = e.target.closest('[data-rm="edit"]'); if (!ed) return; e.preventDefault();
      const pid = ed.dataset.pid; if (!pid) return; const sel = ed.closest('.rm-row').querySelector('[data-rm="p"]');
      form(DB.product(pid));
      /* Setelah form Edit Barang ditutup (tersimpan atau batal), baris ini otomatis disegarkan supaya varian baru langsung terbaca */
      const before = document.querySelectorAll('.modal').length;
      const iv = setInterval(() => { if (document.querySelectorAll('.modal').length <= before) { clearInterval(iv); sel.dispatchEvent(new Event('change', { bubbles: true })); } }, 250);
    });
    m.el.addEventListener('input', calc);
    m.$('#rmOk').addEventListener('click', () => {
      const lines = []; let bad = null;
      m.$$('.rm-row').forEach((r) => { const pid = r.querySelector('[data-rm="p"]').value; if (!pid) return; const x = DB.product(pid);
        const sz = r.querySelector('[data-rm="s"]').value; const q = num(r.querySelector('[data-rm="q"]')); const c = num(r.querySelector('[data-rm="c"]'));
        const el = DB.hasVariant(x) && !sz ? r.querySelector('[data-rm="s"]') : !q ? r.querySelector('[data-rm="q"]') : !c ? r.querySelector('[data-rm="c"]') : null;
        if (el && !bad) bad = el; lines.push({ x, sz, q, c }); });
      m.$$('.rm-row .err').forEach((i) => i.classList.remove('err'));
      if (!lines.length) { toast('Pilih minimal satu barang.', 'err'); return; }
      if (bad) { bad.classList.add('err'); bad.focus(); toast(bad.dataset.rm === 's' ? 'Pilih ukuran / pilihan barangnya.' : bad.dataset.rm === 'q' ? 'Isi jumlah barang masuk.' : 'Isi harga beli per unit.', 'err'); return; }
      const date = m.$('#rmDate').value || T, supplier = m.$('#rmSup').value, note = m.$('#rmNote').value;
      const done = []; const fail = [];
      lines.forEach((l) => { const args = { newCombo: null, productId: l.x.id, size: l.sz, qty: l.q, cost: l.c, date, supplier, note };
        const r = rent ? DB.restockRent(args) : DB.restock(args); if (r && r.ok) { done.push({ l, r }); syncRestock(Object.assign({ expenseId: r.restock && r.restock.expenseId, units: (r.restock && r.restock.units) || r.units || null }, args), rent); } else fail.push(`${l.x.name}: ${(r && r.msg) || 'gagal'}`); });
      m.close(); draw();
      const tot = done.reduce((a, d) => a + d.l.q * d.l.c, 0);
      modal({ title: 'Restock tersimpan', body: `${done.length ? `<div class="notice green" style="margin-bottom:12px"><i class="fa-solid fa-circle-check"></i><div><b>${done.length} barang</b> di-restock, total belanja <b>${rupiah(tot)}</b> tercatat di Keuangan (Pembelian Barang).</div></div>` : ''}
        ${fail.length ? `<div class="notice red" style="margin-bottom:12px"><i class="fa-solid fa-triangle-exclamation"></i><div>Tidak tersimpan:<br>${fail.map(esc).join('<br>')}</div></div>` : ''}
        <ul class="ho-items">${done.map((d) => `<li><span>+${d.l.q}</span> ${esc(d.l.x.name)}${d.l.sz ? ` · ${esc(lab(d.l.x, d.l.sz))}` : ''}${d.r.restock && d.r.restock.units && d.r.restock.units.length ? `<div class="rs-units">${d.r.restock.units.map((c) => `<span>${esc(c)}</span>`).join('')}</div>` : ''}</li>`).join('')}</ul>
        ${rent && done.some((d) => d.r.restock && d.r.restock.units) ? '<p class="muted" style="font-size:12.5px;margin-top:8px">Tempel kode unit baru pada barangnya.</p>' : ''}`,
        foot: '<button class="btn btn-primary" data-close>Selesai</button>' });
    });
    calc();
  }
  function restockHistory() {
    const L = DB.restocks().filter((r) => r.status !== 'dibatalkan' && (KIND === 'rent' ? r.kind === 'rent' : r.kind !== 'rent'));
    const tot = L.reduce((a, r) => a + r.qty * r.cost, 0);
    modal({ title: `Riwayat restock barang ${KIND === 'rent' ? 'sewa' : 'jual'}`, size: 'lg', body: L.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Tanggal</th><th>Barang</th><th class="num">Jumlah</th><th class="num">Harga beli</th><th class="num">Total</th><th>Supplier</th><th>Oleh</th></tr></thead><tbody>
      ${L.map((r) => `<tr><td>${D.fmtDate(r.date)}</td><td>${esc(r.name)}${r.size ? ` · ${esc(r.size)}` : ''}${r.units && r.units.length ? `<small>${esc(r.units.join(', '))}</small>` : ''}${r.note ? `<small>${esc(r.note)}</small>` : ''}</td><td class="num">${r.qty}</td><td class="num">${rupiah(r.cost)}</td><td class="num">${rupiah(r.qty * r.cost)}</td><td>${esc(r.supplier || '-')}</td><td>${esc(r.by || '-')}</td></tr>`).join('')}
      </tbody><tfoot><tr><td colspan="4">Total belanja ${KIND === 'rent' ? 'barang sewa' : 'stok'}</td><td class="num">${rupiah(tot)}</td><td colspan="2"></td></tr></tfoot></table></div>` : `<p class="muted">Belum ada restock barang ${KIND === 'rent' ? 'sewa' : 'jual'}.</p>`,
      foot: `${KIND === 'buy' ? `<a class="btn btn-light" href="${Admin.A ? Admin.A('laporan?type=penjualan#sec-restock') : 'laporan?type=penjualan#sec-restock'}"><i class="fa-solid fa-file-lines"></i> Laporan restock</a>` : ''}<button class="btn btn-primary" data-close>Tutup</button>` });
  }
  /* Nonaktifkan unit sewa: Hilang / Rusak total / Lainnya (catatan wajib untuk Lainnya) */
  function offUnit(pid, code, done, preset) {
    const mm = modal({ guard: true, title: `Nonaktifkan unit ${code}`, body: `<p class="muted" style="font-size:13px;margin-bottom:12px">Unit keluar dari stok dan tidak bisa disewa. Riwayatnya tetap tersimpan, dan unit bisa diaktifkan kembali kapan saja.</p>
      <div class="off-opts">${[['hilang', 'fa-circle-question', 'Hilang', 'Tidak kembali / tidak ditemukan di gudang'], ['rusak', 'fa-heart-crack', 'Rusak total', 'Tidak bisa diperbaiki lagi'], ['lainnya', 'fa-ellipsis', 'Lainnya', 'Mis. sudah terlalu tua dan dipensiunkan']].map(([k, ic, t, d]) => `<label class="pk-opt"><input type="radio" name="offR" value="${k}" ${k === (preset || 'hilang') ? 'checked' : ''}><span><i class="fa-solid ${ic}"></i><b>${t}</b><small>${d}</small></span></label>`).join('')}</div>
      <div class="field" style="margin-top:12px"><label>Catatan <span class="opt" id="offOpt">(opsional)</span></label><input class="input" id="offN" placeholder="Contoh: frame patah di 3 ruas, tidak ada suku cadang"></div>`,
      foot: '<button class="btn btn-light" data-close>Batal</button><button class="btn btn-danger" id="offOk"><i class="fa-solid fa-ban"></i> Nonaktifkan unit</button>' });
    const sync = () => { mm.$('#offOpt').textContent = mm.$('input[name="offR"]:checked').value === 'lainnya' ? '(wajib)' : '(opsional)'; };
    mm.$$('input[name="offR"]').forEach((r) => r.addEventListener('change', sync)); sync();
    mm.$('#offOk').addEventListener('click', () => {
      const r = mm.$('input[name="offR"]:checked').value, note = mm.$('#offN').value.trim();
      if (r === 'lainnya' && !note) { mm.$('#offN').classList.add('err'); toast('Tulis catatan untuk alasan "Lainnya".', 'err'); return; }
      const label = { hilang: 'Hilang', rusak: 'Rusak total', lainnya: 'Lainnya' }[r];
      DB.updateUnit(pid, code, { status: 'nonaktif', offReason: r, care: null, careInfo: null, notes: note || label }, `Unit dinonaktifkan · ${label}${note ? ': ' + note : ''}`);
      mm.close(); toast(`${code} dinonaktifkan (${label}).`); if (done) done();
    });
  }
  function unitsModal(pid) {
    const UF = { v1: '', v2: '', st: '' };
    const draw = () => {
      const p = DB.get('products').find((x) => x.id === pid); const every = p.serviceEvery || DB.settings().serviceEvery || 0;
      const U = p.units || []; const sz = DB.hasVariant(p);
      const sum = (f) => U.filter(f).length;
      const st = (u) => DB.unitState(u);
      const OFF = U.filter((u) => u.status !== 'aktif' && u.status !== 'terjual'); const offBy = (r) => OFF.filter((u) => st(u).reason === r).length;
      const rowOf = (u) => { const due = DB.serviceDue(p, u); const off = u.status !== 'aktif'; const S = st(u); const ci = u.careInfo || {};
          const acts = off ? (u.status === 'nonaktif' ? `<button class="btn btn-light btn-xs" data-uon="${u.code}">Aktifkan</button>` : '')
            : S.k === 'out' ? (S.due ? `<button class="btn btn-wa btn-xs" data-uwa="${S.booking}" title="Kirim pengingat ke customer"><i class="fa-brands fa-whatsapp"></i> ${S.due === 'late' ? 'Tagih denda' : 'Ingatkan'}</button>` : `<span class="muted unit-wait"><i class="fa-solid fa-person-hiking"></i> Dibawa customer</span>`)
            : S.k === 'cuci' ? `<button class="btn btn-primary btn-xs" data-uclean="${u.code}"><i class="fa-solid fa-check"></i> Sudah bersih</button>`
            : S.k === 'perbaikan' ? `<a class="btn btn-primary btn-xs" href="perawatan"><i class="fa-solid fa-screwdriver-wrench"></i> Proses perbaikan</a>`
            : `<button class="btn btn-light btn-xs" data-uwash="${u.code}" title="Kirim ke antrian cuci"><i class="fa-solid fa-soap"></i> Cuci</button><button class="btn btn-light btn-xs" data-ubroke="${u.code}" title="Laporkan kerusakan"><i class="fa-solid fa-triangle-exclamation"></i> Rusak</button>${due ? `<button class="btn btn-gold btn-xs" data-usvc="${u.code}" title="Catat perawatan berkala"><i class="fa-solid fa-clipboard-check"></i> Perawatan</button>` : ''}`;
          return `<tr class="${off ? 'row-off' : ''}"><td><b class="mono">${u.code}</b>${u.notes ? `<small class="unit-note">${esc(NOTXT(u.notes))}</small>` : ''}</td>${sz ? `<td>${esc(String(u.size || '').replace(/\s*\(.*\)/, ''))}</td>` : ''}
          <td><span class="pill ${S.tone} plain">${esc(S.l)}</span>${S.k === 'perbaikan' ? `<small class="issue">${esc(ci.issue || '')}</small>` : S.k === 'cuci' && ci.booking ? `<small>dari ${ci.booking}</small>` : ''}</td>
          <td class="num">${u.rents}×</td>
          <td>${!every ? '<span class="muted">Belum dijadwalkan</span>' : due ? '<span class="pill amber plain">Perlu servis</span>' : `<span class="muted">${u.sinceService}/${every}×</span>`}<small>${u.lastService ? 'terakhir ' + D.fmtDate(u.lastService) : 'belum pernah'}</small></td>
          <td><div class="acts">${acts}<button class="btn btn-light btn-xs" data-ulog="${u.code}" title="Riwayat unit"><i class="fa-solid fa-clock-rotate-left"></i></button><button class="btn btn-light btn-xs" data-urename="${u.code}" title="Ubah kode unit"><i class="fa-solid fa-pen"></i></button>${off || S.k === 'out' ? '' : `<button class="btn btn-light btn-xs" data-uoff="${u.code}" title="Nonaktifkan unit (hilang / rusak total)"><i class="fa-solid fa-ban"></i></button>`}</div></td></tr>`; };
      /* Filter & kelompok per kombinasi (ukuran / warna) supaya unit mudah dicari */
      const stOf = (u) => (u.status !== 'aktif' ? 'off' : st(u).k);
      const pass = (u) => { const [a, b2] = sz ? DB.vParts(p, u.size) : ['', '']; return (!UF.v1 || a === UF.v1) && (!UF.v2 || b2 === UF.v2) && (!UF.st || stOf(u) === UF.st); };
      const UL = U.filter(pass); const AX = DB.variantAxes(p);
      const chip = (k, v, l, n) => `<button type="button" class="chip ${UF[k] === v ? 'on' : ''}" data-uf="${k}|${esc(v)}">${esc(l)}${n != null ? ` <b>${n}</b>` : ''}</button>`;
      const STL = [['', 'Semua status'], ['siap', 'Siap disewa'], ['out', 'Disewa'], ['cuci', 'Perlu dicuci'], ['perbaikan', 'Perbaikan'], ['off', 'Nonaktif']];
      const filt = `<div class="u-filter">${sz ? AX.map((x, i) => `<div class="u-frow"><span>${esc(String(x.label).replace(/\s*\(.*\)/, ''))}</span>${chip('v' + (i + 1), '', 'Semua')}${x.values.map((v) => chip('v' + (i + 1), v, v, U.filter((u) => DB.vParts(p, u.size)[i] === v && u.status === 'aktif').length)).join('')}</div>`).join('') : ''}
        <div class="u-frow"><span>Status</span>${STL.map(([k, l]) => chip('st', k, l, k ? U.filter((u) => stOf(u) === k).length : null)).join('')}</div></div>`;
      const groups = sz ? p.variant.options.map((o) => ({ o, L: UL.filter((u) => u.size === o.name) })).filter((g) => g.L.length) : [{ o: null, L: UL }];
      const stray = sz ? UL.filter((u) => !p.variant.options.some((o) => o.name === u.size)) : []; if (stray.length) groups.push({ o: { name: 'Tanpa ' + DB.variantLabel(p).toLowerCase() }, L: stray });
      const COLS = 5 + (sz ? 1 : 0);
      const grpHead = (g) => { const k = (f) => g.L.filter(f).length; return `<tr class="u-grp"><td colspan="${COLS}"><b>${esc(String(g.o.name).replace(/\s*\(.*\)/, ''))}</b> <span>${g.L.filter((u) => u.status === 'aktif').length} unit</span><small>${[['siap', 'siap', 'green'], ['out', 'disewa', 'blue'], ['cuci', 'perlu dicuci', 'teal'], ['perbaikan', 'perbaikan', 'red']].map(([s0, l, t]) => { const n = k((u) => u.status === 'aktif' && st(u).k === s0); return n ? `<em class="${t}">${n} ${l}</em>` : ''; }).join('')}</small></td></tr>`; };
      m.$('.modal-body').innerHTML = `<p class="muted" style="font-size:13px;margin:0 0 10px">Total aktif <b>${sum((u) => u.status === 'aktif')}</b> unit. Klik status di bawah untuk memfilter.</p>
        <div class="unit-legend"><b>Status:</b> <span class="pill green plain">Siap disewa</span> bisa diberikan · <span class="pill blue plain">Disewa</span> <span class="pill teal plain">Perlu dicuci</span> <span class="pill red plain">Perbaikan</span> belum bisa disewa · <span class="pill gray plain">Nonaktif</span> keluar dari stok.</div>
        ${filt}<p class="muted" style="font-size:12.5px;margin:0 0 12px">${DB.needsWash(p) ? '<i class="fa-solid fa-soap"></i> Kategori ini <b>wajib dicuci setiap kembali</b>. ' : ''}${every ? `Servis berkala setiap ${every} kali sewa.` : 'Jadwal servis berkala belum diatur (Konfigurasi Sistem).'} Unit tidak dihapus — nonaktifkan bila hilang / rusak total. <a class="link" href="perawatan">Buka Perawatan Unit</a></p>
        <div class="table-wrap"><table class="table"><thead><tr><th>Kode</th>${sz ? `<th>${esc(DB.variantLabel(p))}</th>` : ''}<th>Status</th><th class="num">Disewa</th><th>Servis berkala</th><th class="num">Aksi</th></tr></thead><tbody>
        ${groups.map((g) => (sz ? grpHead(g) : '') + g.L.map(rowOf).join('')).join('') || `<tr><td colspan="${COLS}" class="muted" style="text-align:center;padding:18px">Tidak ada unit yang cocok dengan filter.</td></tr>`}
        </tbody></table></div>
        <div style="margin-top:12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">${sz ? `<select class="select sm" id="uSize" style="width:auto">${p.variant.options.map((o) => `<option>${esc(o.name)}</option>`).join('')}</select>` : ''}<button type="button" class="btn btn-primary btn-sm" id="uAdd"><i class="fa-solid fa-truck-ramp-box"></i> Tambah unit (restock)</button><button type="button" class="btn btn-light btn-sm" id="uRenameBulk" ${U.length ? '' : 'disabled'}><i class="fa-solid fa-pen"></i> Ganti semua kode sekaligus</button><span class="muted" style="font-size:12.5px">Harga beli dicatat sebagai pengeluaran Rental. "Ganti semua kode" menomori ulang semua unit barang ini pakai awalan baru (riwayat tiap unit tetap aman).</span></div>`;
    };
    const p0 = DB.product(pid);
    const m = modal({ title: `Daftar unit & kondisi · ${esc(p0.name)}`, size: 'xl', body: '<div></div>', foot: '<button class="btn btn-primary" data-close>Selesai</button>' });
    const body = m.$('.modal-body');
    body.addEventListener('click', async (e) => {
      const uf = e.target.closest('[data-uf]'); if (uf) { const [k, v] = uf.dataset.uf.split('|'); UF[k] = v; draw(); return; }
      const svc = e.target.closest('[data-usvc]'), lg = e.target.closest('[data-ulog]'), off = e.target.closest('[data-uoff]'), on = e.target.closest('[data-uon]');
      const ren = e.target.closest('[data-urename]');
      if (ren) {
        const oldCode = ren.dataset.urename;
        const r = await confirmBox({ title: `Ubah kode unit ${oldCode}`, text: 'Riwayat sewa, perawatan, dan kondisi unit ini tidak akan hilang — hanya kodenya yang berganti.', ok: 'Simpan kode baru', input: { label: 'Kode baru', value: oldCode, required: true, error: 'Kode tidak boleh kosong.', placeholder: 'Contoh: TENDA-CONSINA-01' } });
        if (r === false || r == null) return;
        const newCode = String(r).trim();
        if (!newCode || newCode === oldCode) return;
        const clash = DB.get('products').some((x) => (x.units || []).some((u) => u.code === newCode));
        if (clash) { toast(`Kode "${newCode}" sudah dipakai unit lain.`, 'err'); return; }
        if (!window.Api) { toast('Tidak bisa menyambung ke server, coba lagi.', 'err'); return; }
        Api.post(`api/admin/products/${encodeURIComponent(pid)}/units/rename`, { old_code: oldCode, new_code: newCode }, { redirectOn401: false })
          .then((res) => {
            if (!res || res.ok === false) { toast(`Gagal mengubah kode: ${(res && res.msg) || 'coba lagi.'}`, 'err'); return; }
            DB.updateUnit(pid, oldCode, { code: newCode }, `Ubah kode unit: ${oldCode} → ${newCode}`);
            toast(`Kode unit diubah jadi ${newCode}.`); draw();
          })
          .catch(() => toast('Gagal menghubungi server, coba lagi.', 'err'));
        return;
      }
      const wsh = e.target.closest('[data-uwash]'), brk = e.target.closest('[data-ubroke]'), cln = e.target.closest('[data-uclean]');
      if (wsh) { DB.setCare(pid, wsh.dataset.uwash, 'cuci'); toast(`${wsh.dataset.uwash} masuk antrian cuci.`); draw(); return; }
      if (cln) { DB.finishCare(pid, cln.dataset.uclean); toast(`${cln.dataset.uclean} sudah bersih dan siap disewa.`); draw(); return; }
      if (brk) { const r = await confirmBox({ title: `Laporkan kerusakan ${brk.dataset.ubroke}`, text: 'Unit masuk daftar perbaikan dan tidak dihitung di stok sampai selesai diperbaiki.', ok: 'Masukkan ke perbaikan', input: { label: 'Kerusakan apa?', required: true, error: 'Jelaskan kerusakannya.', placeholder: 'Contoh: flysheet sobek 5 cm' } });
        if (r === false) return; DB.setCare(pid, brk.dataset.ubroke, 'perbaikan', { issue: r }); toast('Unit masuk daftar perbaikan.'); draw(); return; }
      /* Tambah unit = pembelian barang sewa → lewat Restock supaya harga beli tercatat di pengeluaran Rental */
      if (e.target.closest('#uAdd')) { restockModal(pid, { size: m.$('#uSize') ? m.$('#uSize').value : '', onDone: draw }); return; }
      if (e.target.closest('#uRenameBulk')) {
        const p1 = DB.product(pid); const total = (p1.units || []).length;
        const r1 = await confirmBox({ title: `Ganti semua kode unit · ${p1.name}`, text: `Semua ${total} unit di barang ini akan diberi kode baru berurutan memakai awalan ini, mis. "AWALAN-01", "AWALAN-02", dst sesuai urutan unit sekarang. Riwayat sewa/servis/kondisi tiap unit tetap aman, cuma kodenya yang berubah.`, ok: 'Ganti semua', input: { label: 'Awalan kode baru', required: true, error: 'Awalan tidak boleh kosong.', placeholder: 'Contoh: TENDA-CONSINA' } });
        if (r1 === false || r1 == null) return;
        const prefix = String(r1).trim(); if (!prefix) return;
        if (!window.Api) { toast('Tidak bisa menyambung ke server, coba lagi.', 'err'); return; }
        Api.post(`api/admin/products/${encodeURIComponent(pid)}/units/rename-bulk`, { prefix }, { redirectOn401: false })
          .then((res) => {
            if (!res || res.ok === false) { toast(`Gagal mengubah kode: ${(res && res.msg) || 'coba lagi.'}`, 'err'); return; }
            const map = res.map || {};
            Object.entries(map).forEach(([oldC, newC]) => { if (oldC !== newC) DB.updateUnit(pid, oldC, { code: newC }, `Ubah kode unit (massal): ${oldC} → ${newC}`); });
            toast(`${Object.keys(map).length} kode unit berhasil diubah.`); draw();
          })
          .catch(() => toast('Gagal menghubungi server, coba lagi.', 'err'));
        return;
      }
      if (svc) {
        const code = svc.dataset.usvc;
        const mm = modal({ guard: true, title: `Perawatan berkala · ${code}`, body: `<p class="muted" style="font-size:13px;margin-bottom:10px">Pengecekan rutin setiap ${p0.serviceEvery || DB.settings().serviceEvery || 10} kali sewa. Untuk kerusakan gunakan tombol <b>Rusak</b>.</p><div class="field"><label>Yang dicek / dikerjakan</label><textarea class="textarea" id="svN" placeholder="Contoh: cek frame & pasak, lapisi ulang anti air"></textarea></div>
          <div class="field"><label>Biaya (Rp) <span class="opt">(opsional)</span></label><input class="input" type="number" min="0" step="1000" id="svC" value="0"><span class="hint">Bila diisi, tercatat sebagai pengeluaran "Perawatan Alat". Kalau ternyata ada kerusakan, gunakan tombol <b>Rusak</b>.</span></div>`,
          foot: '<button class="btn btn-light" data-close>Batal</button><button class="btn btn-primary" id="svOk">Simpan perawatan</button>' });
        mm.$('#svOk').addEventListener('click', () => {
          const note = mm.$('#svN').value.trim(); if (!note) { mm.$('#svN').classList.add('err'); return; }
          const cost = Math.max(0, +mm.$('#svC').value || 0);
          DB.updateUnit(pid, code, { sinceService: 0, lastService: D.nowStamp() }, `Servis berkala: ${note}`, cost ? [{ field: 'Biaya', from: '', to: rupiah(cost) }] : []);
          if (cost) DB.saveFinance('out', { id: DB.nextId('EXP', DB.expenses()), date: D.today(), category: DB.financeCats('out').find((c) => /perawatan/i.test(c)) || 'Perawatan Alat', desc: `Perawatan ${code} (${p0.name}): ${note}`, amount: cost });
          mm.close(); toast('Perawatan tercatat.'); draw();
        });
      }
      if (lg) { const u = DB.units(pid).find((x) => x.code === lg.dataset.ulog);
        modal({ title: `Riwayat unit ${u.code}`, body: u.log.length ? `<ul class="timeline">${u.log.slice().reverse().map((l) => `<li>${esc(NOTXT(l.text))}${l.by ? ` · ${esc(l.by)}` : ''}<small>${D.fmtDateTime(l.at)}</small></li>`).join('')}</ul>` : '<p class="muted">Belum ada riwayat.</p>' }); }
      if (off) { offUnit(pid, off.dataset.uoff, draw); return; }
      const wa = e.target.closest('[data-uwa]'); if (wa) { Admin.remindCustomer(DB.booking(wa.dataset.uwa)); return; }
      if (on) { DB.updateUnit(pid, on.dataset.uon, { status: 'aktif', offReason: null, notes: '' }, 'Unit diaktifkan kembali'); toast(`${on.dataset.uon} aktif kembali.`); draw(); }
    });
    draw();
    m.el.addEventListener('transitionend', () => {}, { once: true });
    const obs = new MutationObserver(() => { if (!document.body.contains(m.el)) { obs.disconnect(); window.dispatchEvent(new Event('units:closed')); } }); obs.observe(document.body, { childList: true });
  }
  window.addEventListener('units:closed', () => draw());
  function history(id) {
    const p = DB.product(id);
    if (kindOf(p) === 'buy') return saleHistory(p);
    const rows = [];
    DB.bookings().forEach((b) => b.items.forEach((i) => i.components.forEach((c) => { if (c.productId !== id) return;
      const q = c.qty * i.qty;
      if (b.out) rows.push({ at: b.out.at, t: 'Keluar', b, q, cond: b.out.cond });
      if (b.ret) rows.push({ at: b.ret.at, t: 'Kembali', b, q, cond: b.ret.cond });
      if (!b.out && ['dikonfirmasi', 'menunggu_konfirmasi', 'menunggu_pembayaran'].includes(b.status)) rows.push({ at: b.start, t: 'Dipesan', b, q, cond: '-' });
    })));
    rows.sort((a, b) => String(b.at).localeCompare(a.at));
    modal({ title: `Riwayat · ${esc(p.name)}`, size: 'lg', body: rows.length ? `<div class="table-wrap"><table class="table wide"><thead><tr><th>Tanggal</th><th>Jenis</th><th>Booking</th><th>Customer</th><th class="num">Jml</th><th>Kondisi</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.at.length > 10 ? D.fmtDateTime(r.at) : D.fmtDate(r.at)}</td><td><span class="pill ${r.t === 'Keluar' ? 'amber' : r.t === 'Kembali' ? 'green' : 'blue'}">${r.t}</span></td><td>${NO(r.b)}</td><td>${esc(r.b.customer.name)}</td><td class="num">${r.q}</td><td>${esc(r.cond)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Belum ada riwayat penyewaan untuk barang ini.</p>' });
  }
  /* Riwayat barang jual: penjualan (ORD) + perubahan stok, bukan riwayat penyewaan */
  function saleHistory(p) {
    const SL = STATUS.sale || {};
    const sales = DB.sales().flatMap((s) => s.items.filter((i) => i.productId === p.id).map((i) => ({ at: s.createdAt, s, i })));
    const stock = DB.audits().filter((a) => a.ref === p.id && ['stok', 'tambah', 'harga'].includes(a.type)).map((a) => ({ at: a.at, a }));
    const rows = [...sales, ...stock].sort((x, y) => String(y.at).localeCompare(x.at));
    const done = sales.filter((r) => r.s.status !== 'dibatalkan');
    const qty = done.reduce((n, r) => n + r.i.qty, 0), omzet = done.reduce((n, r) => n + r.i.qty * r.i.price, 0);
    const sum = `<div class="stat-mini"><span>Terjual <b>${qty} unit</b></span><span>Pendapatan <b>${rupiah(omzet)}</b></span><span>Stok sekarang <b>${p.stock}</b></span><span>Stok minimum <b>${p.minStock ?? 0}</b></span></div>`;
    modal({ title: `Riwayat Penjualan · ${esc(p.name)}`, size: 'lg', body: rows.length ? `${sum}<div class="table-wrap" data-no-paginate><table class="table wide"><thead><tr><th>Tanggal</th><th>Jenis</th><th>Referensi</th><th>Keterangan</th><th class="num">Jml</th><th class="num">Nilai</th></tr></thead><tbody>${rows.map((r) => r.s
      ? `<tr><td class="nw">${D.fmtDateTime ? D.fmtDateTime(r.at) : D.fmtDate(r.at)}</td><td><span class="pill ${r.s.status === 'dibatalkan' ? 'red' : 'blue'} plain">Penjualan</span></td><td><b>${NO(r.s)}</b></td><td>${esc(r.s.customer.name)}${r.i.size ? ` · ${esc(r.i.size)}` : ''}<small>${(SL[r.s.status] || { label: r.s.status }).label}</small></td><td class="num">${r.i.qty}</td><td class="num">${rupiah(r.i.qty * r.i.price)}</td></tr>`
      : `<tr><td class="nw">${D.fmtDateTime ? D.fmtDateTime(r.at) : D.fmtDate(r.at)}</td><td><span class="pill gray plain">${r.a.type === 'tambah' ? 'Barang baru' : r.a.type === 'harga' ? 'Harga' : 'Stok'}</span></td><td class="muted">${esc(r.a.by || '-')}</td><td>${esc(NOTXT(r.a.action))}${(r.a.changes || []).length ? `<small>${r.a.changes.map((c) => `${esc(c.field)}: ${esc(c.from || '–')} → ${esc(c.to || '–')}`).join(' · ')}</small>` : ''}</td><td class="num">—</td><td class="num">—</td></tr>`).join('')}</tbody></table></div>`
      : `${sum}<p class="muted">Belum ada riwayat penjualan untuk barang ini.</p>` });
  }
  function catForm(c) {
    const isNew = !c; c = c || { id: '', name: '', img: 'assets/img/categories/tenda.jpg' }; let img = c.img;
    const m = modal({ guard: true, title: isNew ? 'Tambah kategori' : 'Edit kategori', body: `<form id="cf" novalidate>
        <div class="field"><label>Nama kategori</label><input class="input" name="cname" value="${esc(c.name)}" placeholder="Contoh: Peralatan Masak"></div>
        <div class="field"><label>Gambar kategori</label><div style="display:flex;gap:12px;align-items:center"><img id="cPrev" src="${asset(img)}" style="width:72px;height:72px;object-fit:cover;border-radius:10px"><label class="btn btn-light btn-sm" style="cursor:pointer"><i class="fa-solid fa-upload"></i> Ganti gambar<input type="file" accept="image/*" id="cImg" hidden></label></div></div></form>`,
      foot: `<button class="btn btn-light" data-close>Batal</button><button class="btn btn-primary" id="cSave">Simpan</button>` });
    m.$('#cImg').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; e.target.value = ''; const out = await UI.cropImage(f, { aspect: 1, size: 600, title: 'Atur gambar kategori' }); if (!out) return; img = out; m.$('#cPrev').src = img; });
    m.$('#cSave').addEventListener('click', () => {
      const F = m.$('#cf'); if (!validate(F, { cname: (v) => (v.length < 3 ? 'Nama minimal 3 karakter.' : '') })) return;
      const name = F.elements.cname.value.trim(); const all = cats();
      if (isNew) { let id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); if (all.some((x) => x.id === id)) id += '-' + Date.now().toString(36).slice(-3); DB.saveCategory({ id, name, img, active: true }); }
      else DB.saveCategory(Object.assign({}, c, { name, img }));
      m.close(); fillCats(); draw(); toast('Kategori disimpan.');
    });
  }

  /* ---------- Paket sewa (tab "Paket Sewa") ----------
     Paket disimpan di koleksi 'packages'; perubahan dikirim ke server lewat sinkronisasi (api/sync/packages). */
  const PK_TYPE = [['tenda', 'Paket Tenda'], ['bbq', 'Paket BBQ'], ['tektok', 'Paket Tektok']];
  const pkts = () => DB.packages();
  function drawPkt() {
    const L = pkts();
    $('#cP').textContent = L.length;
    $('#thPkt').innerHTML = '<tr><th>Nama paket</th><th>Jenis</th><th>Untuk</th><th class="num">Per malam</th><th class="num">3 hari</th><th class="num">5 hari</th><th>Isi paket</th><th>Status</th><th></th></tr>';
    $('#rowsPkt').innerHTML = L.length ? L.map((pk) => `<tr>
      <td><div class="prod"><img loading="lazy" decoding="async" src="${asset(pk.img)}" alt=""><div><b>${esc(pk.name)}</b>${pk.popular ? ' <span class="pill amber">Populer</span>' : ''}${pk.tagline ? `<br><small class="muted">${esc(pk.tagline)}</small>` : ''}</div></div></td>
      <td>${esc((PK_TYPE.find(([k]) => k === pk.type) || [null, pk.type])[1])}</td>
      <td>${esc(pk.people || '-')}</td>
      <td class="num">${rupiah(pk.price)}</td>
      <td class="num">${pk.price3 ? rupiah(pk.price3) : '-'}</td>
      <td class="num">${pk.price5 ? rupiah(pk.price5) : '-'}</td>
      <td>${pk.items.length} alat<br><small class="muted" title="${esc(pk.items.map((i) => (DB.product(i.productId) || {}).name || i.productId).join(', '))}">${pk.items.slice(0, 3).map((i) => esc((DB.product(i.productId) || {}).name || i.productId)).join(', ')}${pk.items.length > 3 ? ' …' : ''}</small></td>
      <td>${pk.active === false ? '<span class="pill gray">Tidak aktif</span>' : '<span class="pill green">Aktif</span>'}</td>
      <td><div style="display:flex;gap:6px;flex-wrap:nowrap;align-items:center;white-space:nowrap">
        <button class="btn btn-light btn-xs" data-pkedit="${pk.id}"><i class="fa-solid fa-pen"></i> Edit</button>
        <button class="btn btn-light btn-xs" data-pktoggle="${pk.id}">${pk.active === false ? 'Aktifkan' : 'Nonaktifkan'}</button>
        <button class="btn btn-light btn-xs" data-pkdel="${pk.id}" style="color:var(--red);padding:4px 9px;flex:none" aria-label="Hapus paket" title="Hapus paket"><i class="fa-solid fa-trash"></i> Hapus</button>
      </div></td>
    </tr>`).join('') : '<tr><td colspan="9" class="muted">Belum ada paket. Klik "Tambah paket".</td></tr>';
  }
  function pkForm(pk) {
    const isNew = !pk;
    const p = pk || { name: '', tagline: '', img: '', price: '', price3: '', price5: '', people: '', pMin: '', pMax: '', type: 'tenda', popular: false, active: true, items: [] };
    let img = p.img || '';
    let items = p.items.map((i) => ({ productId: i.productId, qty: i.qty }));
    let pickIdx = null, pickQ = '';
    const rentable = () => prods().filter((x) => (x.rent || 0) > 0);
    const thumb = (x, size) => (x && x.img)
      ? `<img src="${asset(x.img)}" alt="" style="width:${size}px;height:${size}px;object-fit:cover;border-radius:8px;flex:none">`
      : `<span style="width:${size}px;height:${size}px;border-radius:8px;background:var(--sand);display:inline-flex;align-items:center;justify-content:center;flex:none;color:#8a8f86"><i class="fa-regular fa-image"></i></span>`;
    const pickList = () => {
      const q = pickQ.trim().toLowerCase();
      const L = rentable().filter((x) => !q || [x.name, catName(x.cat)].some((t) => String(t || '').toLowerCase().includes(q))).slice(0, 80);
      return L.length ? L.map((x) => `<button type="button" class="pk-hit" data-pid="${x.id}">${thumb(x, 40)}<span style="flex:1;min-width:0"><b style="display:block;font-size:13.5px">${esc(x.name)}</b><small class="muted">${esc(catName(x.cat))} · ${rupiah(x.rent)}/malam</small></span></button>`).join('')
        : '<p class="muted" style="font-size:13px;padding:8px">Barang tidak ditemukan.</p>';
    };
    const rowsHtml = () => items.map((it, i) => {
      const x = prods().find((y) => y.id === it.productId);
      return `<div class="pk-row" data-i="${i}" style="position:relative;display:flex;gap:10px;align-items:center;padding:10px;border:1px solid var(--line);border-radius:12px;background:#fff;margin-bottom:10px">
        ${thumb(x, 48)}
        <button type="button" class="btn btn-light btn-sm" data-pick="${i}" style="flex:1;min-width:0;justify-content:space-between;text-align:left;${x ? '' : 'color:#8a8f86'}"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${x ? esc(x.name) : 'Pilih barang…'}</span><i class="fa-solid fa-chevron-down" style="margin-left:8px"></i></button>
        <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;color:#6b766e;flex:none">Jumlah <input class="input" type="number" min="1" data-f="qty" value="${it.qty || 1}" style="width:76px"></label>
        <button type="button" class="btn btn-light btn-sm" data-rm="${i}" aria-label="Hapus alat" style="color:var(--red);flex:none"><i class="fa-solid fa-trash"></i></button>
        ${pickIdx === i ? `<div class="pk-pop" style="position:absolute;left:10px;right:10px;top:calc(100% + 4px);z-index:30;background:#fff;border:1px solid var(--line-2);border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.15);padding:10px"><input class="input" id="pkQ" placeholder="Ketik nama barang atau kategori…" value="${esc(pickQ)}" autocomplete="off"><div id="pkList" style="max-height:280px;overflow:auto;margin-top:8px">${pickList()}</div></div>` : ''}
      </div>`;
    }).join('') || '<p class="muted" style="font-size:12.5px">Belum ada alat. Klik "Tambah alat".</p>';
    const m = modal({ guard: true, title: isNew ? 'Tambah paket' : `Edit ${esc(p.name)}`, size: 'xl', body: `
      <form id="pkF" novalidate>
        <div class="grid-2">
          <div class="field"><label>Nama paket <span class="req">*</span></label><input class="input" name="name" value="${esc(p.name)}" placeholder="Contoh: Paket Tenda 2 Orang"></div>
          <div class="field"><label>Jenis</label><select class="select" name="type">${PK_TYPE.map(([k, l]) => `<option value="${k}" ${k === p.type ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        </div>
        <div class="field"><label>Keterangan singkat</label><textarea class="textarea" name="tagline" rows="2">${esc(p.tagline || '')}</textarea></div>
        <div class="grid-3">
          <div class="field"><label>Per malam (Rp) <span class="req">*</span></label><input class="input" type="number" min="0" step="500" name="price" value="${p.price ?? ''}"></div>
          <div class="field"><label>3 hari (Rp)</label><input class="input" type="number" min="0" step="500" name="price3" value="${p.price3 ?? ''}"><small class="muted pk-tk-note" hidden>Tidak berlaku untuk paket tektok.</small></div>
          <div class="field"><label>5 hari (Rp)</label><input class="input" type="number" min="0" step="500" name="price5" value="${p.price5 ?? ''}"><small class="muted pk-tk-note" hidden>Tidak berlaku untuk paket tektok.</small></div>
        </div>
        <div class="grid-3">
          <div class="field"><label>Untuk (label)</label><input class="input" name="people" value="${esc(p.people || '')}" placeholder="2–3 orang"></div>
          <div class="field"><label>Min orang</label><input class="input" type="number" min="1" name="pMin" value="${p.pMin ?? ''}"></div>
          <div class="field"><label>Max orang</label><input class="input" type="number" min="1" name="pMax" value="${p.pMax ?? ''}"></div>
        </div>
        <div class="grid-2" style="align-items:start">
          <div class="field"><label>Foto paket</label>
            <div style="width:180px"><div class="pf-photo" id="pkPrev" style="width:180px;height:180px">${img ? `<img src="${asset(img)}" alt="">` : '<i class="fa-regular fa-image"></i>'}</div>
              <label class="btn btn-light btn-xs btn-block" style="margin-top:8px;cursor:pointer"><i class="fa-solid fa-upload"></i> Upload foto<input type="file" accept="image/*" id="pkFile" hidden></label><span class="hint">JPG/PNG, maks. 5 MB</span></div>
          </div>
          <div class="field"><label>Opsi tampilan</label>
            <div style="display:flex;flex-direction:column;gap:12px;margin-top:6px"><label><input type="checkbox" name="popular" ${p.popular ? 'checked' : ''}> Tandai "Populer"</label><label><input type="checkbox" name="active" ${p.active !== false ? 'checked' : ''}> Aktif (tampil di website)</label></div>
          </div>
        </div>
        <div class="field"><label>Isi paket <span class="muted" style="font-weight:400">(klik kolom barang untuk mencari dan memilih)</span></label>
          <div id="pkItems">${rowsHtml()}</div>
          <button type="button" class="btn btn-light btn-sm" id="pkAdd"><i class="fa-solid fa-plus"></i> Tambah alat</button></div>
      </form>`,
      foot: '<button class="btn btn-light" data-close>Batal</button><button class="btn btn-primary" id="pkSave">Simpan paket</button>' });
    const syncQty = () => { [...m.$('#pkItems').querySelectorAll('.pk-row')].forEach((r) => { const i = +r.dataset.i; if (items[i]) items[i].qty = Math.max(1, +r.querySelector('[data-f="qty"]').value || 1); }); };
    const redraw = () => { m.$('#pkItems').innerHTML = rowsHtml(); if (pickIdx !== null) { const q = m.$('#pkQ'); if (q) q.focus(); } };
    m.$('#pkAdd').addEventListener('click', () => { syncQty(); items.push({ productId: '', qty: 1 }); pickIdx = items.length - 1; pickQ = ''; redraw(); });
    m.$('#pkItems').addEventListener('click', (e) => {
      const opt = e.target.closest('.pk-hit'), pick = e.target.closest('[data-pick]'), rm = e.target.closest('[data-rm]');
      if (opt && pickIdx !== null) { syncQty(); items[pickIdx].productId = opt.dataset.pid; pickIdx = null; pickQ = ''; redraw(); return; }
      if (pick) { syncQty(); const i = +pick.dataset.pick; pickIdx = pickIdx === i ? null : i; pickQ = ''; redraw(); return; }
      if (rm) { syncQty(); items.splice(+rm.dataset.rm, 1); pickIdx = null; redraw(); }
    });
    m.$('#pkItems').addEventListener('input', (e) => { if (e.target.id === 'pkQ') { pickQ = e.target.value; m.$('#pkList').innerHTML = pickList(); } });
    /* Paket tektok hanya per malam: harga 3 dan 5 hari dikunci dan dikosongkan */
    const applyType = () => {
      const tk = m.$('#pkF').elements['type'].value === 'tektok';
      ['price3', 'price5'].forEach((n) => { const el = m.$('#pkF').elements[n]; el.disabled = tk; if (tk) el.value = ''; el.closest('.field').querySelector('.pk-tk-note').hidden = !tk; });
    };
    m.$('#pkF').elements['type'].addEventListener('change', applyType);
    applyType();
    m.$('#pkFile').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > 5e6) { toast('Ukuran foto maksimal 5 MB.', 'err'); return; }
      e.target.value = '';
      /* Atur posisi & zoom dulu, sama seperti foto barang lainnya (hasil persegi 800×800) */
      const out = await UI.cropImage(f, { aspect: 1, size: 800, title: 'Atur foto paket' }); if (!out) return;
      img = out; m.$('#pkPrev').innerHTML = `<img src="${img}" alt="">`;
    });
    m.$('#pkSave').addEventListener('click', () => {
      syncQty();
      const f = m.$('#pkF'); const v = (n) => f.elements[n];
      const name = v('name').value.trim();
      if (!name) { toast('Isi nama paket.', 'err'); v('name').focus(); return; }
      if (!(+v('price').value > 0)) { toast('Isi harga sewa per malam.', 'err'); v('price').focus(); return; }
      if (!items.length) { toast('Tambahkan minimal satu alat ke paket.', 'err'); return; }
      if (items.some((i) => !i.productId)) { toast('Pilih barang untuk setiap baris isi paket.', 'err'); return; }
      const num = (x) => (x === '' || +x <= 0 ? null : +x);
      const obj = { id: p.id || ('pk-' + Date.now().toString(36)), name, tagline: v('tagline').value.trim(), img, price: +v('price').value, price3: v('type').value === 'tektok' ? null : num(v('price3').value), price5: v('type').value === 'tektok' ? null : num(v('price5').value), people: v('people').value.trim(), pMin: num(v('pMin').value), pMax: num(v('pMax').value), type: v('type').value, popular: v('popular').checked, active: v('active').checked, items };
      const cur = pkts(); const idx = cur.findIndex((x) => x.id === obj.id);
      const L = cur.filter((x) => x.id !== obj.id);
      if (idx >= 0) L.splice(idx, 0, obj); else L.push(obj);
      DB.set('packages', L); m.close(); toast(isNew ? 'Paket ditambahkan.' : 'Paket disimpan.'); drawPkt();
    });
  }
  $('#addPkt').addEventListener('click', () => pkForm());
  $('#pPaket').addEventListener('click', async (e) => {
    const ed = e.target.closest('[data-pkedit]'), tg = e.target.closest('[data-pktoggle]'), dl = e.target.closest('[data-pkdel]');
    if (ed) { pkForm(pkts().find((x) => x.id === ed.dataset.pkedit)); return; }
    if (tg) {
      const pk = pkts().find((x) => x.id === tg.dataset.pktoggle); const off = pk.active === false;
      DB.set('packages', pkts().map((x) => (x.id === pk.id ? Object.assign({}, x, { active: off }) : x)));
      toast(off ? 'Paket diaktifkan.' : 'Paket dinonaktifkan.'); drawPkt(); return;
    }
    if (dl) {
      const pk = pkts().find((x) => x.id === dl.dataset.pkdel);
      const ok = await confirmBox({ title: `Hapus ${esc(pk.name)}?`, text: 'Paket dihapus dari daftar dan tidak tampil lagi di website. Riwayat pesanan yang sudah ada tetap tersimpan.', ok: 'Hapus', danger: true });
      if (!ok) return;
      DB.set('packages', pkts().filter((x) => x.id !== pk.id)); toast('Paket dihapus.'); drawPkt();
    }
  });

  function setTab(tab) {
    $$('#tabs .tab').forEach((x) => x.classList.toggle('active', x.dataset.tab === tab));
    TAB = tab; $('#pBarang').hidden = tab === 'kategori' || tab === 'paket'; $('#pKategori').hidden = tab !== 'kategori'; $('#pPaket').hidden = tab !== 'paket'; if (tab === 'paket') drawPkt();
    if (tab !== 'kategori') { const k = tab === 'jual' ? 'buy' : 'rent'; if (k !== KIND) { KIND = k; $('#fType').value = ''; $('#fStatus').value = ''; } draw(); }
  }
  /* Menu "⋯" di tabel: ditampilkan sebagai lapisan di atas halaman (agar tidak tertutup / terpotong tabel).
     Klik pada item menu meneruskan klik ke tombol asli di baris tabel, jadi semua aksi lama tetap berjalan. */
  let floating = null;
  const closeMenus = () => { if (floating) { floating.el.remove(); floating.btn.setAttribute('aria-expanded', 'false'); floating = null; } };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.act-more-btn');
    if (floating && floating.el.contains(e.target)) {
      const it = e.target.closest('[data-idx]'); const orig = it && floating.src.children[+it.dataset.idx];
      closeMenus(); if (orig && orig.tagName !== 'A') { e.preventDefault(); orig.click(); }
      return;
    }
    if (!b) { closeMenus(); return; }
    const reopen = floating && floating.btn === b; closeMenus(); if (reopen) return;
    const src = b.nextElementSibling; const el = src.cloneNode(true);
    el.hidden = false; el.classList.add('act-menu-float'); [...el.children].forEach((c, i) => { c.dataset.idx = i; c.removeAttribute('data-hist'); c.removeAttribute('data-toggle'); });
    document.body.appendChild(el); b.setAttribute('aria-expanded', 'true'); floating = { el, btn: b, src };
    const r = b.getBoundingClientRect(); const w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = Math.max(8, r.right - w) + 'px'; el.style.top = (r.bottom + h + 8 > innerHeight ? r.top - h - 6 : r.bottom + 6) + 'px';
  });
  window.addEventListener('scroll', closeMenus, true); window.addEventListener('resize', closeMenus);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });
  $('#tabs').addEventListener('click', (e) => { const t = e.target.closest('.tab'); if (t) setTab(t.dataset.tab); });
  ['#q', '#fCat', '#fType', '#fStatus'].forEach((s) => $(s).addEventListener('input', draw));
  $('#quickF').addEventListener('click', (e) => { const b = e.target.closest('[data-qf]'); if (!b) return; const k = b.dataset.qf; fillType(); $('#fType').value = ['care', 'full', 'lowsale'].includes(k) ? k : ''; $('#fStatus').value = k === 'off' ? 'nonaktif' : ''; draw(); });
  $('#add').addEventListener('click', () => form());
  if (Admin.isOwner) $('#addCat').addEventListener('click', () => { location.href = Admin.O('konfigurasi?s=kategori'); }); else $('#addCat').remove();
  document.querySelector('.content').addEventListener('click', async (e) => {
    const un = e.target.closest('[data-units]'); if (un) { unitsModal(un.dataset.units); return; }
    const sk = e.target.closest('[data-stk]'); if (sk) { stockChoice(sk.dataset.stk); return; }
    const rs = e.target.closest('[data-restock]'); if (rs) { restockModal(rs.dataset.restock); return; }
    if (e.target.closest('#rsHist')) { restockHistory(); return; }
    if (e.target.closest('#rsMulti')) { restockMulti(); return; }
    const vx = e.target.closest('[data-vmx]'); if (vx) { varMatrix(vx.dataset.vmx); return; }
    const ed = e.target.closest('[data-edit]'), tg = e.target.closest('[data-toggle]'), h = e.target.closest('[data-hist]'), ce = e.target.closest('[data-cedit]'), ct = e.target.closest('[data-ctoggle]');
    if (ed) form(DB.product(ed.dataset.edit));
    if (h) history(h.dataset.hist);
    if (tg) {
      const p = DB.product(tg.dataset.toggle); const off = p.active === false;
      const used = DB.bookings().filter((b) => ACTIVE_ST.includes(b.status) && b.items.some((i) => i.components.some((c) => c.productId === p.id))).length;
      const ok = await confirmBox(off
        ? { title: `Aktifkan ${esc(p.name)}?`, text: 'Barang akan tampil lagi di katalog dan bisa disewa / dibeli customer.', ok: 'Aktifkan' }
        : { title: `Nonaktifkan ${esc(p.name)}?`, text: `Barang disembunyikan dari katalog dan tidak bisa dipesan lagi. Data & riwayat transaksinya tetap tersimpan.${used ? ` <br><strong>${used} booking aktif</strong> yang memakai barang ini tetap berjalan.` : ''}`, ok: 'Nonaktifkan' });
      if (!ok) return;
      const raw = DB.get('products').find((x) => x.id === p.id);
      DB.saveProduct(Object.assign({}, raw, { active: off })); toast(off ? 'Barang diaktifkan kembali.' : 'Barang dinonaktifkan.'); draw();
    }
    if (ce) catForm(cats().find((c) => c.id === ce.dataset.cedit));
    if (ct) {
      const c = cats().find((x) => x.id === ct.dataset.ctoggle); const off = c.active === false;
      const n = prods().filter((p) => p.cat === c.id && p.active !== false).length;
      if (!(await confirmBox(off ? { title: `Aktifkan kategori ${esc(c.name)}?`, text: 'Kategori dan barang aktif di dalamnya tampil lagi di website.', ok: 'Aktifkan' }
        : { title: `Nonaktifkan kategori ${esc(c.name)}?`, text: `Kategori disembunyikan dari website${n ? `, termasuk ${n} barang di dalamnya` : ''}. Tidak ada data yang dihapus.`, ok: 'Nonaktifkan' }))) return;
      DB.saveCategory(Object.assign({}, c, { active: off })); fillCats(); draw(); toast(off ? 'Kategori diaktifkan.' : 'Kategori dinonaktifkan.');
    }
  });
  bindExport($('#exp'), () => { const L = list();
    const vtxt = (p) => (DB.hasVariant(p) ? p.variant.options.map((o) => `${o.name.replace(/\s*\(.*\)/, '')}: ${o.stock}`).join(', ') : '-');
    if (KIND === 'buy') return { filename: `barang-jual-${T}`, title: 'Data Barang Jual & Stok', subtitle: `Posisi stok per ${D.fmtDate(T, true)}`,
      summary: [['Jenis barang', String(L.length)], ['Total stok', String(L.reduce((a, p) => a + p.stock, 0))], ['Nilai stok (harga beli)', L.reduce((a, p) => a + (+p.stock || 0) * (+p.cost || 0), 0)], ['Total terjual', String(L.reduce((a, p) => a + soldQty(p.id), 0)) + ' unit']],
      columns: [{ header: 'ID' }, { header: 'Nama Barang', width: 30 }, { header: 'Kategori' }, { header: 'Harga Beli', type: 'money' }, { header: 'Harga Jual', type: 'money' }, { header: 'Stok', type: 'number' }, { header: 'Stok Minimum', type: 'number' }, { header: 'Terjual', type: 'number' }, { header: 'Ukuran' }, { header: 'Status' }],
      rows: L.map((p) => [p.id, p.name, catName(p.cat), p.cost ?? '', p.price, p.stock, p.minStock ?? 0, soldQty(p.id), vtxt(p), p.active === false ? 'Tidak aktif' : 'Aktif']),
      foot: ['Total', '', '', '', L.reduce((a, p) => a + p.stock, 0), '', L.reduce((a, p) => a + soldQty(p.id), 0), '', ''] };
    return { filename: `barang-sewa-${T}`, title: 'Data Barang Sewa & Unit', subtitle: `Posisi stok per ${D.fmtDate(T, true)}`,
      summary: [['Jenis barang', String(L.length)], ['Total unit', String(L.reduce((a, p) => a + p.stock, 0))], ['Sedang disewa', String(L.reduce((a, p) => a + Rules.rentedNow(p.id), 0)) + ' unit']],
      columns: [{ header: 'ID' }, { header: 'Nama Barang', width: 30 }, { header: 'Kategori' }, { header: 'Sewa / malam', type: 'money' }, { header: 'Perkegiatan 3 hari', type: 'money' }, { header: 'Ekspedisi 5 hari', type: 'money' }, { header: 'Total Unit', type: 'number' }, { header: 'Tersedia', type: 'number' }, { header: 'Disewa', type: 'number' }, { header: 'Ukuran' }, { header: 'Status' }],
      rows: L.map((p) => [p.id, p.name, catName(p.cat), p.rent, p.rent3 || '', p.rent5 || '', p.stock, Rules.availableOn(p.id, T), Rules.rentedNow(p.id), vtxt(p), p.active === false ? 'Tidak aktif' : 'Aktif']),
      foot: ['Total', '', '', '', '', '', L.reduce((a, p) => a + p.stock, 0), L.reduce((a, p) => a + Rules.availableOn(p.id, T), 0), L.reduce((a, p) => a + Rules.rentedNow(p.id), 0), '', ''] }; });
  fillCats();   /* pilihan filter kategori (dulu ikut terhapus saat menu Data Barang dirombak, sehingga hanya ada "Semua kategori") */
  fillType();
  if (param('low')) { setTab('jual'); $('#fType').value = 'lowsale'; }
  else if (param('jenis') === 'jual') setTab('jual');
  if (param('service') || param('care')) { $('#fType').value = 'care'; }
  if (UI.param('q')) $('#q').value = UI.param('q');
  /* Dibuka dari Konfigurasi → Atribut & Varian → Detail → Edit barang */
  if (param('edit')) setTimeout(() => { const p = DB.product(param('edit')); if (p) form(p); }, 0);
  draw();
  drawPkt(); /* isi jumlah paket di tab sejak halaman dibuka */
  if (param('unit') && DB.product(param('unit'))) unitsModal(param('unit'));
})();

