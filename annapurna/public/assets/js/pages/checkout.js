(function () {
  const { DB, Rules, D, rupiah, Svc } = Ann; const { $, $$, esc, asset, Cart, toast, validate, isPhone, isEmail } = UI;
  let user = DB.session();
  /* Satu checkout untuk semua isi keranjang: sewa (DP) + beli (bayar penuh), dibayar sekali di halaman Pembayaran */
  const cart = Cart.all();
  const root = $('#root');
  if (!cart.length) { location.replace('keranjang'); return; }
  const st = DB.settings();
  const rent = cart.filter((c) => c.type === 'rent'), buy = cart.filter((c) => c.type === 'buy');
  const rentTotal = rent.reduce((s, i) => s + Cart.lineTotal(i), 0);
  const buyTotal = buy.reduce((s, i) => s + Cart.lineTotal(i), 0);
  const dp = Math.round(rentTotal * st.dpPercent / 100);
  const earliest = rent.map((r) => r.start).sort()[0];

  /* ---------- Opsi pembayaran: DP {dpPercent}% atau Lunas (Full Payment) ----------
     Aturan bisnis (berdasarkan jarak tanggal ambil ke tanggal booking dibuat, hari ini):
       H-2 atau lebih (>= 2 hari lagi) : boleh pilih DP atau Lunas.
       H-1 (1 hari lagi) / H (hari ini): WAJIB Lunas, opsi DP disembunyikan.
     Divalidasi ulang di server (lihat ApiController::storeBooking) supaya tidak bisa dimanipulasi dari browser. */
  const mustFullPay = (startIso) => D.diffDays(D.today(), startIso) < 2;
  const anyMustFull = rent.some((it) => mustFullPay(it.start));
  let payOpt = anyMustFull ? 'full' : 'dp';
  const depOf = (it) => { if (it.kind === 'package') { const pk = DB.pkg(it.refId); return pk ? pk.items.reduce((a, x) => a + ((DB.product(x.productId) || {}).deposit || 0) * x.qty, 0) * it.qty : 0; } return ((DB.product(it.refId) || {}).deposit || 0) * it.qty; };
  const depositTotal = rent.reduce((a, it) => a + depOf(it), 0);

  /* ---------- Pengambilan barang: ambil di toko / diantar / jasa tenda ----------
     Jasa tenda (ketentuan mitra): bongkar pasang · pasang saja · bongkar saja — tarif per tenda, di luar ongkir.
     Biaya jasa & ongkir TIDAK masuk DP: disepakati lewat WhatsApp setelah DP, lalu dicatat staff.
     Jadwal antar = tanggal mulai sewa, jadwal jemput = tanggal kembali; customer cukup memilih jam. */
  const latest = rent.map((r) => r.end).sort().slice(-1)[0];
  const tentsInCart = Svc.tentCount(rent.map((it) => { const r = Cart.resolve(it); return { kind: it.kind, refId: it.refId, qty: it.qty, components: r && r.components }; }));
  /* Lokasi antar / camping sengaja dikosongkan: customer mengisi sendiri (alamat profil belum tentu lokasi camping) */
  const SV = { pick: 'ambil', tentMode: 'pasang', address: '', time: '08:00', backTime: '16:00', tents: Math.max(1, tentsInCart) };
  /* Mode efektif yang disimpan ke booking: ambil | antar | pasang | pasang_saja | bongkar_saja */
  Object.defineProperty(SV, 'mode', { get: () => (SV.pick === 'tenda' ? SV.tentMode : SV.pick) });
  const HOURS = Svc.hours();
  const svcFee = () => (Svc.isTent(SV.mode) ? SV.tents * Svc.fee(SV.mode) : 0);
  const minFee = Math.min(...Svc.TENT_MODES.map((m) => Svc.fee(m)));

  /* Barang beli: ambil di toko atau diantar ke tempat (ongkir dikonfirmasi admin via WhatsApp, tidak masuk total belanja) */
  const SB = { pick: 'ambil', address: '' };
  const buyBlock = buy.length ? `<div class="dl-buy" ${rent.length ? 'style="margin-top:18px"' : ''}>
        ${rent.length ? '<h4 style="margin:0 0 8px;font-size:14px"><i class="fa-solid fa-bag-shopping"></i> Barang beli</h4>' : ''}
        <div class="dl-opts" role="radiogroup" aria-label="Cara penerimaan barang beli">
          <label class="radio-card"><input type="radio" name="bpick" value="ambil" checked><span class="rc-ic"><i class="fa-solid fa-store"></i></span><span><strong>Ambil di toko</strong><small>${esc(st.address)}</small><small>${esc(st.hours || '')}</small></span></label>
          <label class="radio-card"><input type="radio" name="bpick" value="antar"><span class="rc-ic"><i class="fa-solid fa-truck-fast"></i></span><span><strong>Dikirim ke alamat</strong><small>Dikirim via ekspedisi (J&amp;T, JNE, SPX, AnterAja, Grab, Gojek) ke alamatmu. Ongkir dikonfirmasi admin via WhatsApp.</small></span><span class="dl-price">+ ongkir</span></label>
        </div>
        <div id="dlBuyFields"></div>
      </div>` : '';
  const blocked = !!user && DB.blockedContact(user.email, user.phone);
  let promo = null;
  const promoCalc = () => (promo ? DB.checkPromo(promo, { rent: rentTotal, buy: buyTotal, starts: rent.map((r) => r.start) }) : null);
  function drawSum() {
    const pr = promoCalc(); const dr = pr && pr.ok ? pr.rent : 0, db = pr && pr.ok ? pr.buy : 0;
    const full = payOpt === 'full';
    const dpNow = full ? Math.max(0, rentTotal - dr) : Math.round((rentTotal - dr) * st.dpPercent / 100);
    $('#coSum').innerHTML = `${rent.length && buy.length ? '<div class="sum-h"><i class="fa-solid fa-campground"></i> Sewa</div>' : ''}${rent.length ? `<div class="kv"><span>Total sewa</span><span>${rupiah(rentTotal)}</span></div>${dr ? `<div class="kv"><span>Diskon sewa (${esc(pr.promo.code)})</span><span style="color:var(--g700)">− ${rupiah(dr)}</span></div>` : ''}<div class="kv hl"><span>${full ? 'Lunas (Full Payment)' : `DP ${st.dpPercent}%`}</span><span>${rupiah(dpNow)}</span></div>` : ''}
      ${rent.length && buy.length ? '<div class="sum-h" style="margin-top:8px"><i class="fa-solid fa-bag-shopping"></i> Beli</div>' : ''}${buy.length ? `<div class="kv"><span>Total belanja${rent.length ? ' <small class="muted">(bayar penuh)</small>' : ''}</span><span>${rupiah(buyTotal)}</span></div>${db ? `<div class="kv"><span>Diskon belanja (${esc(pr.promo.code)})</span><span style="color:var(--g700)">− ${rupiah(db)}</span></div>` : ''}` : ''}
      ${SV.mode !== 'ambil' ? `<div class="kv svc-kv"><span>${Svc.isTent(SV.mode) ? `${Svc.spec(SV.mode).short} ${SV.tents} tenda + ${Svc.spec(SV.mode).ongkir}` : 'Ongkir antar'}</span><span>${Svc.isTent(SV.mode) ? rupiah(svcFee()) + ' + ongkir' : 'sesuai jarak'}<small>dibayar ke admin, tidak masuk DP</small></span></div>` : ''}
      ${buy.length && SB.pick === 'antar' ? `<div class="kv svc-kv"><span>Ongkir antar barang beli</span><span>sesuai jarak<small>hubungi admin, dibayar ke admin, tidak masuk total belanja</small></span></div>` : ''}
      ${depositTotal ? `<div class="kv dep-kv"><span>Jaminan <small>dibayar saat ambil, dikembalikan saat kembali</small></span><span>${rupiah(depositTotal)}</span></div>` : ''}
      <div class="kv total"><span>Dibayar sekarang</span><span id="payNow">${rupiah(dpNow + buyTotal - db)}</span></div>`;
    const sb = document.getElementById('coStickyAmt'); if (sb) sb.textContent = rupiah(dpNow + buyTotal - db);
  }
  root.innerHTML = `<form id="coForm" class="layout-2" novalidate>
    <div>
      <div class="card">
        <div class="card-title"><i class="fa-regular fa-id-card"></i> Data ${rent.length ? 'penyewa' : 'pembeli'}</div>
        ${user ? '' : `<div class="notice green guest-note"><i class="fa-solid fa-bolt"></i><div><strong>Tidak perlu daftar.</strong> Isi data di bawah, akunmu dibuat otomatis supaya kamu bisa cek pesanan kapan saja. Sudah punya akun? <a class="link" href="masuk?next=checkout">Masuk</a></div></div>`}
        <div class="grid-2">
          <div class="field"><label for="name">Nama lengkap</label><input class="input" id="name" name="name" value="${esc(user ? user.name : '')}" autocomplete="name"></div>
          <div class="field"><label for="phone">No. WhatsApp</label><input class="input" id="phone" name="phone" inputmode="tel" value="${esc(user ? user.phone || '' : '')}" autocomplete="tel" placeholder="08xxxxxxxxxx"></div>
        </div>
        <div class="field"><label for="email">Email</label><input class="input" id="email" name="email" type="email" value="${esc(user ? user.email : '')}" autocomplete="email" placeholder="nama@email.com"></div>
        ${rent.length ? UI.idField('ckId', (user && user.idType) || 'KTP', { label: 'Kartu identitas yang dibawa saat ambil', hint: 'Kartu asli dititipkan sebagai jaminan selama masa sewa. Pilih <b>Lainnya</b> bila memakai identitas lain.' }) : ''}
      </div>

      <div class="card">
        <div class="card-title"><i class="fa-solid fa-store"></i> Pengambilan barang</div>
        ${rent.length ? `${buy.length ? '<h4 style="margin:0 0 8px;font-size:14px"><i class="fa-solid fa-tents"></i> Barang sewa</h4>' : ''}<div class="dl-opts" role="radiogroup" aria-label="Cara pengambilan barang">
          <label class="radio-card"><input type="radio" name="dpick" value="ambil" checked><span class="rc-ic"><i class="fa-solid fa-store"></i></span><span><strong>Ambil di toko</strong><small>${esc(st.address)}</small><small>${esc(st.hours || '')}</small></span></label>
          <label class="radio-card"><input type="radio" name="dpick" value="antar"><span class="rc-ic"><i class="fa-solid fa-truck-fast"></i></span><span><strong>Diantar ke lokasi</strong><small>Staff mengantar barang ke alamatmu. Pengembalian diatur bersama admin.</small></span><span class="dl-price">+ ongkir</span></label>
          ${tentsInCart ? `<label class="radio-card"><input type="radio" name="dpick" value="tenda"><span class="rc-ic"><i class="fa-solid fa-tents"></i></span><span><strong>Jasa tenda</strong><small>Bongkar pasang, pasang saja, atau bongkar saja oleh tim kami.</small></span><span class="dl-price">mulai ${rupiah(minFee)}/tenda + ongkir</span></label>` : ''}
        </div>
        <div id="dlFields"></div>` : ''}${buyBlock}
        <p class="muted" style="font-size:13px;margin-top:12px"><i class="fa-solid fa-circle-info"></i> Tunjukkan nota digital${rent.length ? ' dan kartu identitas asli' : ''} saat ${rent.length ? 'menerima' : 'mengambil'} barang.</p>
        <div class="field" style="margin-top:14px"><label for="notes">Catatan untuk admin <span class="muted">(opsional)</span></label><input class="input" id="notes" name="notes" placeholder="Contoh: ambil sore sekitar jam 4"></div>
      </div>

      ${rent.length ? `<div class="card">
        <div class="card-title"><i class="fa-solid fa-wallet"></i> Opsi pembayaran</div>
        ${anyMustFull ? `<div class="notice amber"><i class="fa-solid fa-circle-info"></i><div>Untuk sewa H-1 dan hari H, pembayaran wajib dilakukan secara penuh (lunas).</div></div>`
          : `<div class="dl-opts" role="radiogroup" aria-label="Opsi pembayaran">
          <label class="radio-card"><input type="radio" name="payopt" value="dp" ${payOpt === 'dp' ? 'checked' : ''}><span class="rc-ic"><i class="fa-solid fa-hand-holding-dollar"></i></span><span><strong>DP ${st.dpPercent}%</strong><small>Sisanya dilunasi saat ambil / kembali barang.</small></span></label>
          <label class="radio-card"><input type="radio" name="payopt" value="full" ${payOpt === 'full' ? 'checked' : ''}><span class="rc-ic"><i class="fa-solid fa-circle-check"></i></span><span><strong>Lunas (Full Payment)</strong><small>Bayar penuh sekarang, tidak ada sisa pembayaran saat ambil barang.</small></span></label>
        </div>`}
      </div>` : ''}

      ${rent.length ? `<div class="notice" style="margin-top:18px"><i class="fa-solid fa-triangle-exclamation"></i><div><strong>Kebijakan pembatalan sewa</strong><ul>${st.cancelPolicy.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
        <p style="margin-top:6px">Tanggal ambil paling awal: <strong>${D.fmtDate(earliest, true)}</strong>. ${D.addDays(earliest, -st.cancelDays) < D.today()
          ? `<strong>Pengambilan kurang dari ${st.cancelDays} hari lagi</strong>, jadi bila dibatalkan setelah pesan, DP tidak dapat dikembalikan.`
          : `Batas pembatalan dengan DP kembali: <strong>${D.fmtDate(D.addDays(earliest, -st.cancelDays), true)}</strong>.`}</p></div></div>
        <div class="field" style="margin-top:14px"><label class="check"><input type="checkbox" name="agree" id="agree"> <span>Saya sudah membaca dan setuju dengan <a class="link" href="ketentuan" target="_blank" rel="noopener noreferrer">ketentuan sewa</a> dan kebijakan pembatalan.</span></label></div>` : ''}
    </div>

    <aside class="card sticky-side">
      <div class="card-title">Pesananmu</div>
      ${rent.length ? `<small class="muted" style="font-weight:700">SEWA</small>${rent.map((it) => { const r = Cart.resolve(it); return `<div class="mini-line"><img loading="lazy" decoding="async" src="${asset(r.img)}" alt=""><div class="nm">${it.qty}× ${esc(r.name)}<small>${D.fmtRange(it.start, it.end)} · ${esc(Rules.tierLabel(r.tiers, Rules.rentalDays(it.start, it.end)))}</small>${Rules.tierBreak(r.tiers, Rules.rentalDays(it.start, it.end)) ? `<small class="dur-break">${esc(Rules.tierBreak(r.tiers, Rules.rentalDays(it.start, it.end)))} / unit</small>` : ''}</div><span>${rupiah(Cart.lineTotal(it))}</span></div>`; }).join('')}` : ''}
      ${buy.length ? `<small class="muted" style="font-weight:700;display:block;margin-top:10px">BELI</small>${buy.map((it) => { const r = Cart.resolve(it); return `<div class="mini-line"><img loading="lazy" decoding="async" src="${asset(r.img)}" alt=""><div class="nm">${it.qty}× ${esc(r.name)}</div><span>${rupiah(Cart.lineTotal(it))}</span></div>`; }).join('')}` : ''}
      <div class="promo-box"><label for="promoIn"><i class="fa-solid fa-ticket"></i> Kode promo</label><div class="promo-row"><input class="input" id="promoIn" placeholder="Contoh: WEEKDAY15" autocomplete="off"><button type="button" class="btn btn-light btn-sm" id="promoBtn">Pakai</button></div><div id="promoMsg"></div></div>
      <div style="margin-top:10px" id="coSum"></div>
      ${blocked ? `<div class="notice red" style="margin-top:12px"><i class="fa-solid fa-user-lock"></i><div>Akunmu sedang tidak bisa membuat pesanan baru. Silakan hubungi admin Annapurna via WhatsApp.</div></div>` : ''}
      <button class="btn btn-primary btn-block" ${blocked ? 'disabled' : ''} type="submit" style="margin-top:14px">Buat pesanan &amp; bayar <i class="fa-solid fa-arrow-right"></i></button>
      <a class="btn btn-ghost btn-block btn-sm" href="keranjang" style="margin-top:6px"><i class="fa-solid fa-arrow-left"></i> Ubah keranjang</a>
    </aside>
    <div class="sticky-buy co-sticky"><div><small>Dibayar sekarang</small><b id="coStickyAmt">-</b></div><button class="btn btn-primary" type="submit" ${blocked ? 'disabled' : ''}>Buat pesanan <i class="fa-solid fa-arrow-right"></i></button></div>
  </form>`;
  document.body.classList.add('has-sticky');

  const form = $('#coForm');
  UI.idBind(form, 'ckId');
  drawSum();

  function drawDeliv() {
    const box = $('#dlFields'); if (!box) return;
    if (SV.mode === 'ambil') { box.innerHTML = ''; return; }
    const opt = (v) => HOURS.map((h) => `<option value="${h}" ${h === v ? 'selected' : ''}>${h.replace(':', '.')}</option>`).join('');
    const m = SV.mode, sp = Svc.spec(m), tent = Svc.isTent(m);
    const back = sp.pickup === true; const out = !!sp.deliver;
    box.innerHTML = `<div class="dl-fields">
      ${tent ? `<div class="dl-tentopts" role="radiogroup" aria-label="Jenis jasa tenda">${Svc.TENT_MODES.map((k) => { const x = Svc.spec(k); return `<label class="radio-card sm"><input type="radio" name="dtent" value="${k}" ${k === m ? 'checked' : ''}><span><strong>${x.short} <em>${rupiah(Svc.fee(k))}/tenda</em></strong><small>${x.desc}</small></span></label>`; }).join('')}</div>` : ''}
      <div class="field"><label for="dlAddr">${tent ? 'Lokasi camping' : 'Alamat / lokasi antar'}</label><textarea class="textarea" id="dlAddr" name="dlAddr" rows="2" placeholder="${tent ? 'Contoh: Bumi Perkemahan Baturraden, Banyumas' : 'Contoh: Jl. Raya Baturraden No. 12, Banyumas'}">${esc(SV.address)}</textarea></div>
      ${tent ? `<div class="dl-tents"><span>Jumlah tenda <small class="muted">(${tentsInCart} tenda di keranjang)</small></span><div class="qty sm"><button type="button" data-tq="-1" aria-label="Kurangi"><i class="fa-solid fa-minus"></i></button><input value="${SV.tents}" readonly aria-label="Jumlah tenda"><button type="button" data-tq="1" aria-label="Tambah"><i class="fa-solid fa-plus"></i></button></div><b>${rupiah(svcFee())}</b></div>` : ''}
      <div class="dl-sched">
        ${out ? `<span class="lbl">${tent ? 'Antar &amp; pasang' : 'Diantar'}</span><span class="row"><span class="date">${D.fmtDate(earliest, true)}</span> pukul <select class="select" id="dlTime" aria-label="Jam antar">${opt(SV.time)}</select></span>`
          : `<span class="lbl">Ambil di toko</span><span class="row"><span class="date">${D.fmtDate(earliest, true)}</span> <span class="muted">sesuai jam buka toko</span></span>`}
        ${back ? `<span class="lbl">Bongkar &amp; jemput</span><span class="row"><span class="date">${D.fmtDate(latest, true)}</span> pukul <select class="select" id="dlBack" aria-label="Jam jemput">${opt(SV.backTime)}</select></span>`
          : tent ? `<span class="lbl">Pengembalian</span><span class="row">Kamu bongkar sendiri &amp; kembalikan ke toko paling lambat <span class="date">${D.fmtDate(latest, true)} pukul ${Svc.fmtT(st.returnTime || '22:00')}</span></span>` : ''}
      </div>
      <p class="dl-info"><i class="fa-brands fa-whatsapp"></i><span>${tent ? `Biaya jasa ${rupiah(svcFee())} + ${sp.ongkir} sesuai jarak` : 'Ongkir sesuai jarak'} dikonfirmasi admin via WhatsApp setelah DP, <b>tidak masuk DP</b>, dan dibayar langsung ke admin.${!tent ? ' Pengembalian bisa diantar sendiri ke toko atau dijemput, atur bersama admin.' : ''}${back ? ` Jemput paling lambat pukul ${Svc.fmtT(st.returnTime || '22:00')} supaya tidak dihitung terlambat.` : ''}</span></p>
    </div>`;
  }
  function drawBuyDeliv() {
    const box = $('#dlBuyFields'); if (!box) return;
    if (SB.pick !== 'antar') { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="dl-fields">
      <div class="field"><label for="dlAddrBuy">Alamat lengkap <span class="req">*</span></label><textarea class="textarea" id="dlAddrBuy" name="dlAddrBuy" rows="2" placeholder="Nama jalan, no. rumah, RT/RW, desa/kelurahan, kecamatan, kota/kabupaten, kode pos">${esc(SB.address)}</textarea></div>
      <p class="dl-info"><i class="fa-brands fa-whatsapp"></i><span>Ongkir dihitung sesuai ekspedisi &amp; berat paket, dikonfirmasi admin via WhatsApp setelah kamu mengirim bukti pembayaran, <b>tidak masuk total belanja</b>, dan dibayar langsung ke admin. Nomor resi dikirim lewat WhatsApp setelah paket diserahkan ke ekspedisi.</span></p>
    </div>`;
  }
  if (rent.length) form.addEventListener('change', (e) => { if (e.target.name === 'payopt') { payOpt = e.target.value; drawSum(); } });
  if (buy.length) {
    form.addEventListener('change', (e) => { if (e.target.name === 'bpick') { SB.pick = e.target.value; drawBuyDeliv(); drawSum(); } });
    form.addEventListener('input', (e) => { if (e.target.id === 'dlAddrBuy') SB.address = e.target.value; });
  }
  if (rent.length) {
    form.addEventListener('change', (e) => {
      if (e.target.name === 'dpick') { SV.pick = e.target.value; drawDeliv(); drawSum(); }
      if (e.target.name === 'dtent') { SV.tentMode = e.target.value; drawDeliv(); drawSum(); }
      if (e.target.id === 'dlTime') SV.time = e.target.value;
      if (e.target.id === 'dlBack') SV.backTime = e.target.value;
    });
    form.addEventListener('input', (e) => { if (e.target.id === 'dlAddr') SV.address = e.target.value; });
    form.addEventListener('click', (e) => { const b = e.target.closest('[data-tq]'); if (!b) return; SV.tents = Math.max(1, Math.min(Math.max(tentsInCart, 1), SV.tents + +b.dataset.tq)); drawDeliv(); drawSum(); });
  }
  const applyPromo = () => { const v = $('#promoIn').value.trim(); if (!v) { promo = null; $('#promoMsg').innerHTML = ''; drawSum(); return; }
    const r = DB.checkPromo(v, { rent: rentTotal, buy: buyTotal, starts: rent.map((x) => x.start) });
    promo = r.ok ? r.promo.code : null;
    $('#promoMsg').innerHTML = `<p class="promo-msg ${r.ok ? 'ok' : 'no'}"><i class="fa-solid ${r.ok ? 'fa-circle-check' : 'fa-circle-xmark'}"></i> ${esc(r.ok ? `${r.promo.name}: hemat ${rupiah(r.rent + r.buy)}` : r.msg)}</p>`; drawSum(); };
  $('#promoBtn').addEventListener('click', applyPromo);
  $('#promoIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); applyPromo(); } });
  const pre = new URLSearchParams(location.search).get('promo'); if (pre) { $('#promoIn').value = pre; applyPromo(); }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!UI.idRead(form, 'ckId').ok) return;
    /* Paket berisi barang berukuran wajib sudah dipilih ukurannya */
    const noSz = cart.filter((it) => it.type === 'rent' && it.kind === 'package' && ((Cart.resolve(it) || {}).missingSizes || []).length);
    if (noSz.length) { toast('Pilih dulu ukuran barang di paket (mis. sepatu / jaket) di keranjang.', 'err'); setTimeout(() => (location.href = UI.url('keranjang')), 900); return; }
    const ok = validate(form, {
      name: (v) => (v.length < 3 ? 'Isi nama lengkap.' : ''),
      phone: (v) => (!isPhone(v) ? 'Nomor WhatsApp tidak valid. Contoh: 081234567890.' : ''),
      email: (v) => (!isEmail(v) ? 'Format email belum benar.' : ''),
      agree: (v, el) => (!el.checked ? 'Centang persetujuan untuk melanjutkan.' : ''),
      dlAddrBuy: (v) => (SB.pick === 'antar' && v.length < 15 ? 'Isi alamat lengkap (jalan, no. rumah, kelurahan, kecamatan, kota) supaya paket tidak salah kirim.' : ''),
      dlAddr: (v) => (SV.mode !== 'ambil' && v.length < 8 ? 'Isi alamat / lokasi lengkap supaya admin bisa menghitung ongkir.' : ''),
    });
    if (!ok) return;
    if (blocked) { toast('Akun ini tidak bisa membuat pesanan. Hubungi admin.', 'err'); return; }
    const F = { name: form.elements.name.value.trim(), phone: form.phone.value.trim(), email: form.email.value.trim() };
    if (!user) {
      /* Checkout tanpa daftar: akun customer dibuat otomatis DAN langsung login di server, supaya halaman
         pembayaran terbuka tanpa diarahkan ke halaman Masuk. Bila server tidak tersedia, akun lokal yang dipakai. */
      const pre = DB.accountStatus(F);
      if (pre.status === 'blocked') { blockedNotice(); return; }
      if (pre.status === 'staff') { toast('Email/nomor ini milik akun staff. Gunakan data pribadi customer.', 'err'); return; }
      if (pre.status === 'exists') { loginFirst(pre, F); return; }
      const btn = form.querySelector('[type=submit]');
      /* auto_created: server membuat akun TANPA kata sandi yang diketahui; customer membuat kata sandi sendiri
         nanti (kartu di Pesanan Saya / Profil), atau masuk lagi lewat kode email / Google */
      const sv = await Api.busy(btn, () => Api.post('daftar', { name: F.name, email: F.email, phone: F.phone, auto_created: true }, { redirectOn401: false }), 'Menyiapkan pesanan…');
      if (sv === undefined) return; /* tombol sedang diproses (klik ganda) */
      if (sv && sv.ok && sv.raw && sv.raw.user) {
        user = DB.adoptSession(sv.raw.user);
        const L = DB.get('users') || []; const me = L.find((u) => String(u.email).toLowerCase() === String(user.email).toLowerCase()); if (me) { me.autoCreated = true; me.needsPassword = true; DB.set('users', L); }
      } else if (sv && sv.errors && sv.errors.email) {
        /* Email sudah terdaftar di server: masuk dulu, keranjang tetap aman */
        loginFirst({ user: { name: F.name, email: F.email.trim().toLowerCase() }, by: 'email' }, F); return;
      } else if (!sv || sv.offline || sv.status === 404 || sv.status === 405) {
        const r = DB.quickAccount(F);
        if (r.status === 'exists') { loginFirst(r, F); return; }
        if (r.status !== 'created') { toast('Data tidak bisa dipakai untuk membuat pesanan.', 'err'); return; }
        user = r.user;
      } else { toast(sv.msg || 'Gagal menyiapkan akun. Coba lagi.', 'err'); return; }
      toast('Akunmu dibuat otomatis. Pesanan bisa dicek di menu Pesanan.');
    } else if (DB.blockedContact(F.email, F.phone)) { blockedNotice(); return; }
    proceed();
  });
  function blockedNotice() {
    UI.modal({ title: 'Pesanan tidak bisa dibuat', body: '<div class="notice red"><i class="fa-solid fa-user-lock"></i><div>Data ini sedang tidak bisa membuat pesanan baru. Silakan hubungi admin Annapurna via WhatsApp untuk informasi lebih lanjut.</div></div>', foot: `<a class="btn btn-primary" href="${UI.waLink('Halo Annapurna, saya tidak bisa membuat pesanan di website.')}" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-whatsapp"></i> Hubungi admin</a>` });
  }
  function loginFirst(r, F) {
    const m = UI.modal({ title: 'Kamu sudah punya akun', body: `<p style="font-size:14px;margin-bottom:12px">${r.by === 'email' ? 'Email' : 'Nomor WhatsApp'} ini sudah terdaftar atas nama <strong>${esc(r.user.name)}</strong>. Masuk dulu untuk melanjutkan — isi keranjangmu tetap aman.</p>
      <div class="seg" id="lfTab" style="margin-bottom:14px"><button type="button" class="active" data-t="code">Kode verifikasi</button><button type="button" data-t="pw">Kata sandi</button></div>
      <div id="lfBody"></div>`, foot: '<button class="btn btn-light" data-close>Batal</button><button class="btn btn-primary" id="lfOk">Masuk &amp; lanjutkan</button>' });
    /* Kode verifikasi dikirim server ke email akun (Api.code) — hanya bila email pengirim sudah dipasang toko */
    const canCode = document.body.dataset.mail === '1', canGoogle = document.body.dataset.google === '1';
    let mode = canCode ? 'code' : 'pw', sent = null;
    if (!canCode) { const tc = m.$('#lfTab [data-t="code"]'); if (tc) tc.remove(); }
    if (canGoogle) m.$('#lfBody').insertAdjacentHTML('afterend', `<div class="or-sep"><span>atau</span></div><a class="btn btn-light btn-block btn-google" href="${UI.url('auth/google?next=' + encodeURIComponent('checkout'))}"><i class="fa-brands fa-google"></i> Masuk dengan Google</a>`);
    const draw = () => {
      m.$$('#lfTab button').forEach((b) => b.classList.toggle('active', b.dataset.t === mode));
      m.$('#lfBody').innerHTML = mode === 'pw' ? `<div class="field"><label>Kata sandi</label><input class="input" type="password" id="lfPw" autocomplete="current-password"></div>`
        : sent ? Api.code.field('lfCode', sent) : `<button type="button" class="btn btn-light btn-sm" id="lfSend"><i class="fa-solid fa-paper-plane"></i> Kirim kode verifikasi ke email</button>`;
      const sendCode = async (btn) => { const x = await Api.busy(btn, () => Api.code.send(r.user.email, 'login'), 'Mengirim…'); if (!x) return; if (!x.ok) { toast(x.msg, 'err'); return; } sent = x.raw; draw(); Api.code.countdown(m.$('#lfCodeRe'), sent.resendIn); m.$('#lfCode').focus(); };
      const sb = m.$('#lfSend'); if (sb) sb.addEventListener('click', (ev) => sendCode(ev.currentTarget));
      const rb = m.$('#lfCodeRe'); if (rb) rb.addEventListener('click', (ev) => sendCode(ev.currentTarget));
    };
    m.$('#lfTab').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { mode = b.dataset.t; draw(); } });
    draw();
    m.$('#lfOk').addEventListener('click', async () => {
      let res;
      if (mode === 'pw') {
        /* Kata sandi dicek server; akun di browser hanya disalin dari jawaban server */
        const s = await Api.busy(m.$('#lfOk'), () => Api.post('masuk', { email: r.user.email, password: (m.$('#lfPw') || {}).value || '' }, { redirectOn401: false }), 'Masuk…');
        if (!s) return;
        res = s.ok && s.raw && s.raw.user ? { ok: true, user: DB.adoptSession(s.raw.user) } : { ok: false, msg: s.msg };
      }
      else {
        if (!sent) { toast('Kirim kode verifikasi dulu.', 'err'); return; }
        const s = await Api.busy(m.$('#lfOk'), () => Api.code.check(r.user.email, 'login', (m.$('#lfCode') || {}).value || ''), 'Memeriksa…');
        if (!s) return;
        res = s.ok && s.raw && s.raw.user ? { ok: true, user: DB.adoptSession(s.raw.user) } : { ok: false, msg: s.msg };
      }
      if (!res.ok) { toast(res.msg || 'Gagal masuk.', 'err'); return; }
      user = DB.session(); m.close();
      if (DB.blockedContact(user.email, F.phone)) { blockedNotice(); return; }
      proceed();
    });
  }
  async function proceed() {
    const pr = promoCalc(); const usePr = pr && pr.ok ? pr : null;
    const bad = cart.filter((it) => it.qty > Cart.availability(it));
    if (bad.length) { toast('Stok berubah untuk beberapa alat. Periksa lagi keranjangmu.', 'err'); setTimeout(() => (location.href = 'keranjang'), 1200); return; }

    const submitBtn = form.querySelector('[type=submit]');
    const customer = { name: form.elements.name.value.trim(), phone: form.phone.value.trim(), email: user.email };
    const common = { customer, userEmail: user.email, method: 'Transfer / QRIS', /* rekening tujuan dipilih di halaman pembayaran */ delivery: 'ambil', notes: form.notes.value.trim(), idType: UI.idRead(form, 'ckId', true).value, createdAt: D.nowStamp() };
    /* Layanan antar / bongkar pasang menempel ke booking sewa. Bila checkout memecah beberapa booking (durasi berbeda),
       layanan dipasang ke booking yang tanggal ambilnya paling awal (dan jumlah tendanya mengikuti isi booking itu). */
    let svcPlaced = false;
    const ids = [];
    const groups = {};
    rent.forEach((it) => { const k = it.start + '|' + it.end; (groups[k] = groups[k] || []).push(it); });
    /* Durasi berbeda dalam satu checkout = beberapa booking → ditandai satu "pesanan gabungan" */
    const grp = Object.keys(groups).length > 1 ? 'GRP-' + Date.now().toString(36).toUpperCase() : null;

    await Api.busy(submitBtn, async () => {
      let failed = null; /* jawaban server yang menolak pesanan (bila ada) */
      for (const [k, items] of Object.entries(groups)) {
        const [start, end] = k.split('|');
        const days = Rules.rentalDays(start, end);
        const lines = items.map((it) => { const r = Cart.resolve(it); return Object.assign({ kind: it.kind, refId: it.refId, name: r.name, img: r.img, qty: it.qty, pricePerDay: r.unit, tiers: r.tiers, components: r.components }, r.size ? { size: r.size } : {}); });
        const subtotal = Rules.itemsSubtotal(lines, days);
        const disc = usePr && usePr.rent ? (usePr.promo.type === 'persen' ? { code: usePr.promo.code, type: 'persen', value: usePr.promo.value, amount: 0 } : { code: usePr.promo.code, type: 'nominal', fixed: Math.round(usePr.rent * subtotal / rentTotal), amount: 0 }) : null;
        const dep = items.reduce((a, it) => a + depOf(it), 0);
        /* H-1 / H (kurang dari 2 hari ke tanggal ambil booking ini): wajib Lunas, berapa pun pilihan customer di form */
        const effPayOpt = mustFullPay(start) ? 'full' : payOpt;
        const b = Object.assign({}, common, { id: DB.nextId('RNT', DB.bookings()), items: lines, start, end, days, deposit: dep, subtotal, total: subtotal, dp: effPayOpt === 'full' ? subtotal : Math.round(subtotal * st.dpPercent / 100), paymentOption: effPayOpt, fine: 0, discount: disc,
          status: 'menunggu_pembayaran', paymentStatus: 'unpaid', payments: [], refunds: [], changes: [], history: [{ at: D.nowStamp(), text: 'Booking dibuat' }] }, grp ? { group: grp } : {});
        if (SV.mode !== 'ambil' && !svcPlaced && start === earliest) {
          svcPlaced = true;
          const sp = Svc.spec(SV.mode), tent = Svc.isTent(SV.mode);
          b.delivery = SV.mode;
          b.deliv = Object.assign({ address: SV.address.trim(), date: start, time: sp.deliver ? SV.time : '' }, sp.pickup ? { backDate: latest, backTime: SV.backTime } : {}, tent ? { tents: SV.tents } : {}, { returnMode: sp.pickup === true ? 'jemput' : sp.pickup === false ? 'toko' : '' });
          b.history.push({ at: D.nowStamp(), text: `Minta ${tent ? `${sp.label.toLowerCase()} (${SV.tents} tenda)` : 'diantar ke lokasi'} · ${Svc.brief(b)}` });
        }
        Rules.recalc(b); if (!b.discount) delete b.discount;

        // Persiapkan data kirim ke API /api/booking Laravel
        const apiItems = [];
        items.forEach((it) => {
          const r = Cart.resolve(it);
          if (it.kind === 'package') {
            /* Paket dikirim utuh: server menghitung harga paket (per malam / 3 hari / 5 hari) dan merinci isinya */
            apiItems.push({ product_id: it.refId, qty: it.qty || 1 });
          } else {
            apiItems.push({
              product_id: it.refId,
              product_name: r ? r.name : (DB.product(it.refId) || {}).name,
              qty: it.qty,
              size: it.size || null,
              price_per_day: r ? r.unit : undefined,
            });
          }
        });

        const apiPayload = {
          customer_name: customer.name,
          customer_phone: customer.phone,
          customer_email: customer.email,
          customer_address: (b.deliv && b.deliv.address) || null,
          /* Jadwal & alamat layanan antar / jemput / pasang tenda (ongkir diisi admin setelah disepakati) */
          service: b.deliv ? { address: b.deliv.address || null, scheduled_date: b.deliv.date || null, scheduled_time: b.deliv.time || null, back_date: b.deliv.backDate || null, back_time: b.deliv.backTime || null, tents_count: b.deliv.tents || 0 } : null,
          start_date: start,
          end_date: end,
          items: apiItems,
          payment_method: common.method,
          delivery_mode: b.delivery || 'ambil',
          notes: common.notes || null,
          promo_code: usePr && usePr.promo ? usePr.promo.code : null,
          guarantee_type: common.idType || null,
          payment_option: effPayOpt,
        };

        /* Pesanan WAJIB tercatat di server. Bila ditolak (stok habis, data tidak valid, server error, koneksi putus),
           jangan disimpan hanya di browser: pesanan seperti itu tidak pernah sampai ke admin. */
        const svRes = await Api.post('api/booking', apiPayload, { redirectOn401: false });
        if (!svRes || !svRes.ok || !svRes.data || !svRes.data.booking) { failed = svRes || { msg: '' }; break; }
        {
          b.id = svRes.data.booking.booking_code || b.id;
          if (svRes.data.booking.id) b.serverId = svRes.data.booking.id; /* ID angka di server: dipakai endpoint pickup / return */
          b.booking_code = svRes.data.booking.booking_code;
          b.nota_no = svRes.data.booking.nota_no;
          b.notaNo = svRes.data.booking.nota_no;
          /* dp_amount & payment_option di server adalah yang final (aturan H-1/H dihitung ulang & divalidasi di sana) */
          if (svRes.data.booking.dp_amount != null) b.dp = +svRes.data.booking.dp_amount;
          if (svRes.data.booking.payment_option) b.paymentOption = svRes.data.booking.payment_option;
        }

        DB.saveBooking(b);
        ids.push(b.id);
      }

      if (buy.length) {
        const items = buy.map((it) => { const p = DB.product(it.refId); return Object.assign({ productId: p.id, name: DB.variantName(p, it.size), img: p.img, qty: it.qty, price: DB.priceOf(p, it.size), cost: p.cost != null && p.cost !== '' ? +p.cost : null }, it.size ? { size: it.size } : {}); });
        const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
        const dAmt = usePr ? usePr.buy : 0;
        const o = Object.assign({}, common, { id: DB.nextId('ORD', DB.sales()), items, subtotal, total: subtotal - dAmt, ...(dAmt ? { discount: { code: usePr.promo.code, amount: dAmt } } : {}), delivery: SB.pick === 'antar' ? 'antar' : 'ambil', ...(SB.pick === 'antar' ? { deliv: { address: SB.address.trim() } } : {}), status: 'menunggu_pembayaran', paymentStatus: 'unpaid', payments: [], history: [{ at: D.nowStamp(), text: SB.pick === 'antar' ? `Pesanan dibuat · minta diantar ke ${SB.address.trim()}` : 'Pesanan dibuat' }] });

        const salePayload = {
          customer_name: customer.name,
          customer_phone: customer.phone,
          customer_email: customer.email,
          customer_address: (SB.pick === 'antar' && SB.address) ? SB.address.trim() : null,
          items: buy.map((it) => ({
            product_id: it.refId,
            qty: it.qty,
            size: it.size || null,   /* ukuran / varian: stok per ukuran dikurangi server */
          })),
          payment_method: common.method,
          delivery_mode: SB.pick === 'antar' ? 'antar' : 'ambil',
          notes: common.notes || null,
          promo_code: usePr && usePr.promo && usePr.buy ? usePr.promo.code : null,
        };

        const svSale = await Api.post('api/sale', salePayload, { redirectOn401: false });
        if (!svSale || !svSale.ok || !svSale.data || !svSale.data.sale) failed = svSale || { msg: '' };
        else {
          o.id = svSale.data.sale.sale_code || o.id;
          if (svSale.data.sale.id) o.serverId = svSale.data.sale.id;
          o.sale_code = svSale.data.sale.sale_code;
          o.nota_no = svSale.data.sale.nota_no;
          o.notaNo = svSale.data.sale.nota_no;
          DB.saveSale(o);
          ids.push(o.id);
        }
      }

      if (failed) {
        const why = failed.offline ? 'Koneksi internet terputus.' : (failed.msg || 'Server sedang bermasalah.');
        if (!ids.length) {
          /* Tidak ada yang tercatat: keranjang tetap utuh supaya bisa dicoba lagi */
          UI.modal({ title: 'Pesanan belum terkirim', body: `<div class="notice red"><i class="fa-solid fa-circle-exclamation"></i><div><b>Pesananmu belum masuk ke toko.</b> ${esc(why)}<br>Keranjangmu masih utuh. Coba lagi, atau hubungi kami lewat WhatsApp bila masalah berlanjut.</div></div>`,
            foot: `<a class="btn btn-light" href="${UI.waLink('Halo Annapurna, saya gagal checkout di website: ' + why)}" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-whatsapp"></i> WhatsApp</a><button class="btn btn-primary" data-close>Coba lagi</button>` });
          return;
        }
        /* Sebagian booking (durasi berbeda) sudah tercatat: lanjut bayar yang sudah masuk, sisanya dipesan ulang */
        toast(`Sebagian pesanan belum terkirim: ${why} Pesan ulang barang yang belum masuk setelah membayar.`, 'err');
      }

      if (usePr) DB.usePromo(usePr.promo.code);
      /* Kosongkan bagian keranjang yang sudah tercatat di server; bagian yang gagal tetap di keranjang untuk dipesan ulang */
      { const rentOk = ids.some((id) => String(id).startsWith('RNT')), buyOk = ids.some((id) => !String(id).startsWith('RNT'));
        if (rent.length && !rentOk) Cart.clear('buy'); else if (buy.length && !buyOk) Cart.clear('rent'); else Cart.clear(); }
      /* Pesanan sudah tercatat dengan tanggalnya sendiri: tanggal sewa di navbar dikosongkan untuk pesanan berikutnya */
      if (rent.length) { DB.setTrip(null); try { sessionStorage.setItem('annapurna:tripReset', '1'); } catch (e) { /* abaikan */ } }
      /* Bunyi "pesanan diterima" langsung saat ini juga — beda dari notifikasi lain yang baru bunyi lewat
         sinkronisasi berkala, karena ini hasil aksi customer sendiri di halaman yang sama. */
      UI.custChime && UI.custChime();
      location.href = 'pembayaran?ids=' + ids.join(',');
    }, 'Menyimpan pesanan…');
  }
})();

