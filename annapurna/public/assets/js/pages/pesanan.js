(function () {
  /* Satu status yang menjawab "saya harus apa sekarang?" (status booking + pembayaran digabung untuk customer) */
  const one = (tone, label) => `<span class="pill ${tone}">${label}</span>`;
  function custPill(b) {
    const T0 = D.today(); const left = Math.max(0, (b.total || 0) - Rules.paidTotal(b));
    switch (b.status) {
      case 'menunggu_pembayaran': return one('amber', b.paymentStatus === 'dp_verifying' ? 'Menunggu dicek admin' : 'Menunggu pembayaran');
      case 'menunggu_konfirmasi': return one('blue', 'Menunggu dicek admin');
      case 'dikonfirmasi': return one('green', b.start <= T0 ? 'Siap diambil hari ini' : 'Siap diambil');
      case 'disewa': return b.end < T0 ? one('red', 'Terlambat dikembalikan') : one('teal', b.end === T0 ? 'Kembalikan hari ini' : 'Sedang disewa');
      case 'selesai': return left ? one('amber', `Selesai · sisa ${rupiah(left)}`) : one('gray', 'Selesai');
      case 'dibatalkan': return one('red', b.paymentStatus === 'refund_pending' ? 'Dibatalkan · refund diproses' : b.paymentStatus === 'refunded' ? 'Dibatalkan · DP dikembalikan' : 'Dibatalkan');
      default: return pill('rental', b.status);
    }
  }
  function custSalePill(s) {
    if (s.status === 'menunggu_pembayaran') return one('amber', s.paymentStatus === 'verifying' ? 'Menunggu dicek admin' : 'Menunggu pembayaran');
    if (s.status === 'diproses' && s.paymentStatus === 'verifying') return one('blue', 'Menunggu dicek admin');
    return pill('sale', s.status);
  }
  const { DB, Rules, D, rupiah, Svc } = Ann; const { $, $$, esc, asset, param, toast, modal, confirmBox, pill, Cart, stars, reviewModal } = UI;
  const user = Site.requireLogin(); if (!user) return;
  const st = DB.settings();
  let tab = param('tab') || 'sewa';
  if (param('paid')) toast('Bukti pembayaran terkirim. Admin akan memverifikasi dalam 1×24 jam.');

  const mine = () => ({
    rent: DB.bookings().filter((b) => b.customer.email === user.email).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    buy: DB.sales().filter((s) => s.customer.email === user.email).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  });
  const done = ['selesai', 'dibatalkan'];

  function lines(items) {
    return items.map((it) => `<div class="mini-line"><img loading="lazy" decoding="async" src="${asset(it.img)}" alt=""><div class="nm">${it.qty}× ${esc(it.name)}${it.kind === 'package' ? ' <span class="pill green plain">Paket</span>' : ''}<small>${it.pricePerDay ? rupiah(it.pricePerDay) + ' / malam' : rupiah(it.price)}</small></div></div>`).join('');
  }
  function revBtn(x) {
    const r = DB.reviewFor(x.id);
    return r ? `<button class="btn btn-ghost btn-sm rv-done" data-act="review" data-id="${x.id}" title="Lihat / ubah ulasan">${stars(r.rating, false)} Ulasanmu${r.reply ? (r.replySeen === false ? ' <span class="pill amber plain">Balasan baru</span>' : ' <span class="pill green plain"><i class="fa-solid fa-reply"></i> Dibalas</span>') : ''}</button>`
      : `<button class="btn btn-gold btn-sm" data-act="review" data-id="${x.id}"><i class="fa-regular fa-star"></i> Beri ulasan</button>`;
  }
  function rentCard(b) {
    const paid = Rules.paidTotal(b);
    const pendingChange = b.changes.find((c) => c.status === 'menunggu');
    const acts = [];
    if (!['selesai', 'dibatalkan'].includes(b.status)) acts.push(`<button class="btn btn-ghost btn-sm wa-admin" data-act="waadmin" data-id="${b.id}" title="Tanya admin soal pesanan ini (mis. minta diantar)"><i class="fa-brands fa-whatsapp"></i> Chat admin</button>`);
    acts.push(`<button class="btn btn-ghost btn-sm" data-act="detail" data-id="${b.id}">Detail</button>`);
    if (['dikonfirmasi', 'disewa', 'selesai'].includes(b.status)) acts.push(`<a class="btn btn-light btn-sm" href="invoice?id=${b.id}"><i class="fa-solid fa-receipt"></i> Nota digital</a>`);
    if (b.status === 'dikonfirmasi' && !pendingChange) acts.push(`<button class="btn btn-outline btn-sm" data-act="change" data-id="${b.id}"><i class="fa-solid fa-arrows-rotate"></i> Ganti barang</button>`);
    const pendExt = (b.extensions || []).find((x) => x.status === 'menunggu');
    if (['dikonfirmasi', 'disewa'].includes(b.status)) acts.push(pendExt ? `<span class="pill amber">Perpanjangan s/d ${D.fmtDate(pendExt.to)} menunggu admin</span>` : `<button class="btn btn-outline btn-sm" data-act="extend" data-id="${b.id}"><i class="fa-solid fa-calendar-plus"></i> Perpanjang sewa</button>`);
    if (['menunggu_pembayaran', 'menunggu_konfirmasi', 'dikonfirmasi'].includes(b.status)) acts.push(`<button class="btn btn-danger btn-sm" data-act="cancel" data-id="${b.id}">Batalkan</button>`);
    if (b.status === 'menunggu_pembayaran') acts.push(`<a class="btn btn-primary btn-sm" href="pembayaran?ids=${b.id}">Bayar DP ${rupiah(b.dp)}</a>`);
    if (b.status === 'selesai') { acts.push(revBtn(b)); acts.push(`<button class="btn btn-primary btn-sm" data-act="again" data-id="${b.id}"><i class="fa-solid fa-rotate-right"></i> Sewa lagi</button>`); }
    const late = b.status === 'disewa' && D.today() > b.end;
    return `<article class="order-card">
      <div class="oh"><div><strong>${NO(b)}</strong><small>Dibuat ${D.fmtDateTime(b.createdAt)}</small>${b.group ? (() => { const mates = DB.bookings().filter((x) => x.group === b.group && x.id !== b.id); return mates.length ? `<small class="grp-tag"><i class="fa-solid fa-link"></i> Pesanan gabungan · ${mates.map((x) => `${NO(x)} kembali ${D.fmtDate(x.end)}`).join(', ')}</small>` : ''; })() : ''}</div><div style="display:flex;gap:6px;flex-wrap:wrap">${custPill(b)}</div></div>
      ${UI.orderTracker(b)}
      <div class="ob">
        <div>
          <div style="display:flex;gap:18px;flex-wrap:wrap;font-size:13.5px;margin-bottom:8px">
            <span><i class="fa-regular fa-calendar" style="color:var(--g600)"></i> ${D.fmtRange(b.start, b.end)} · ${b.days} malam</span>
            <span><i class="fa-solid ${Svc.icon(b)}" style="color:var(--g600)"></i> ${esc(Svc.label(b))}</span>
          </div>
          ${lines(b.items)}
          ${pendingChange ? `<div class="notice" style="margin-top:10px"><i class="fa-solid fa-arrows-rotate"></i><div>Permintaan ganti <strong>${esc(pendingChange.fromName)}</strong> → <strong>${esc(pendingChange.toName)}</strong> sedang ditinjau admin.</div></div>` : ''}
          ${late ? `<div class="notice red" style="margin-top:10px"><i class="fa-solid fa-clock"></i><div>Sudah lewat tanggal kembali ${D.diffDays(b.end, D.today())} hari. Segera kembalikan untuk menghindari denda bertambah.</div></div>` : ''}
          ${b.status === 'dibatalkan' && b.cancel && !b.cancel.auto ? cancelNotice(b) : ''}
        </div>
        ${sumBox(b, paid)}
      </div>
      ${svcBox(b)}
      <div class="of">${acts.join('')}</div>
    </article>`;
  }
  /* Layanan antar / bongkar pasang: jadwal + tombol konfirmasi ongkir ke admin */
  /* Ringkasan biaya kartu pesanan. Bila ada layanan antar / jasa tenda: total yang harus dibayar = sewa + layanan (sama seperti nota) */
  function sumBox(b, paid) {
    const pend = UI.pendingPay(b) ? `<small class="pay-wait-s"><i class="fa-regular fa-clock"></i> ${rupiah(UI.pendingPay(b))} menunggu verifikasi</small>` : '';
    if (!Svc.has(b)) return `<div class="sum"><small>Total sewa</small><strong>${rupiah(b.total)}</strong><small>Sudah dibayar ${rupiah(paid)}</small>${pend}${b.status !== 'dibatalkan' && b.total - paid > 0 ? `<small style="color:var(--orange);font-weight:700">Sisa ${rupiah(b.total - paid)}</small>` : ''}</div>`;
    const bl = Svc.bill(b); const all = b.total + bl.total; const pd = paid + bl.paid; const plus = bl.ongkirSet ? '' : ' + ongkir';
    return `<div class="sum sum-svc"><div class="kv"><span>Sewa</span><span>${rupiah(b.total)}</span></div><div class="kv"><span>Layanan</span><span>${rupiah(bl.total)}${plus}</span></div>
      <small>Total yang harus dibayar</small><strong>${rupiah(all)}${bl.ongkirSet ? '' : '<em> + ongkir</em>'}</strong><small>Sudah dibayar ${rupiah(pd)}</small>${pend}
      ${b.status !== 'dibatalkan' && all - pd > 0 ? `<small style="color:var(--orange);font-weight:700">Sisa ${rupiah(all - pd)}${plus}</small>` : ''}</div>`;
  }
  /* Kotak layanan antar / jasa tenda: kiri = jadwal & lokasi, kanan = rincian biaya layanan */
  function svcBox(b) {
    if (!Svc.has(b)) return '';
    const d = b.deliv || {}; const live = !['selesai', 'dibatalkan'].includes(b.status);
    const rm = Svc.returnMode(b); const tent = Svc.isTent(b); const bl = Svc.bill(b);
    const row = (ic, t) => `<div class="r"><i class="fa-solid ${ic}"></i><span>${t}</span></div>`;
    const sched = [
      row('fa-location-dot', esc(d.address || '-')),
      Svc.delivers(b) ? row('fa-truck-fast', `${Svc.outLabel(b) === 'Antar' ? 'Diantar' : 'Antar &amp; pasang'} <b>${D.fmtDate(d.date || b.start, true)}</b> pukul ${esc(Svc.fmtT(d.time) || '-')}`) : row('fa-store', `Ambil barang di toko <b>${D.fmtDate(b.start, true)}</b>`),
      rm === 'jemput' ? row('fa-rotate-left', `${tent ? 'Bongkar &amp; jemput' : 'Dijemput staff'} <b>${D.fmtDate(d.backDate || b.end, true)}</b>${d.backTime ? ' pukul ' + esc(Svc.fmtT(d.backTime)) : ''}`) : row('fa-store', `Kembalikan ke toko <b>${D.fmtDate(b.end, true)}</b>`),
    ].join('');
    const cost = `${tent ? `<div class="kv"><span>Jasa ${esc(Svc.short(b).toLowerCase())} (${d.tents || 1} tenda)</span><span>${rupiah(bl.jasa)}</span></div>` : ''}
      <div class="kv"><span>${esc(Svc.ongkirText(b).replace(/^o/, 'O'))}</span><span>${bl.ongkirSet ? rupiah(bl.ongkir) : '<em>menunggu admin</em>'}</span></div>
      <div class="kv tot"><span>Total layanan</span><span>${rupiah(bl.total)}${bl.ongkirSet ? '' : ' + ongkir'}</span></div>
      ${bl.paid ? `<div class="kv"><span>Sudah dibayar</span><span>${rupiah(bl.paid)}</span></div>` : ''}
      <div class="kv due"><span>${bl.ongkirSet && !bl.due ? 'Layanan lunas' : 'Sisa layanan (bayar ke admin)'}</span><span>${bl.ongkirSet && !bl.due ? '<i class="fa-solid fa-circle-check"></i>' : rupiah(bl.due) + (bl.ongkirSet ? '' : ' + ongkir')}</span></div>`;
    return `<div class="svc-box2">
      <div class="sb-h"><i class="fa-solid ${Svc.icon(b)}"></i> <b>${esc(Svc.label(b))}</b>${live && b.status !== 'menunggu_pembayaran' ? `<a class="btn btn-wa btn-xs" href="${UI.waLink(Svc.waText(b))}" target="_blank" rel="noopener" data-direct="1"><i class="fa-brands fa-whatsapp"></i> ${bl.ongkirSet ? 'Chat admin' : 'Konfirmasi ongkir'}</a>` : ''}</div>
      <div class="sb-grid"><div class="sb-sched">${sched}</div><div class="sb-cost">${cost}</div></div>
    </div>`;
  }
  /* Pembelian yang minta diantar ke tempat: alamat + ongkir (dikonfirmasi admin via WhatsApp, sama dengan alur sewa) */
  function saleSvcBox(s) {
    if (!Svc.isSaleDeliv(s)) return '';
    const d = s.deliv || {}; const bl = Svc.bill(s); const live = !['selesai', 'dibatalkan'].includes(s.status);
    return `<div class="svc-box2">
      <div class="sb-h"><i class="fa-solid fa-truck-fast"></i> <b>Dikirim ke alamat</b>${live && s.status !== 'menunggu_pembayaran' ? `<a class="btn btn-wa btn-xs" href="${UI.waLink(Svc.waTextSale(s))}" target="_blank" rel="noopener" data-direct="1"><i class="fa-brands fa-whatsapp"></i> ${bl.ongkirSet ? 'Chat admin' : 'Hubungi admin (ongkir)'}</a>` : ''}</div>
      <div class="sb-grid"><div class="sb-sched"><div class="r"><i class="fa-solid fa-location-dot"></i><span>${esc(d.address || '-')}</span></div>${Svc.shipRows(s).filter((r) => !['Catatan kurir', 'Penerima', 'Kota / kode pos'].includes(r[1])).map(([ic, l, v]) => `<div class="r"><i class="fa-solid ${ic}"></i><span><span class="muted">${esc(l)}:</span> <b>${esc(v)}</b></span></div>`).join('')}</div>
      <div class="sb-cost"><div class="kv"><span>Ongkir antar</span><span>${bl.ongkirSet ? rupiah(bl.ongkir) : '<em>menunggu admin</em>'}</span></div>
        ${bl.paid ? `<div class="kv"><span>Sudah dibayar</span><span>${rupiah(bl.paid)}</span></div>` : ''}
        <div class="kv due"><span>${bl.ongkirSet && !bl.due ? 'Ongkir lunas' : 'Sisa ongkir (bayar ke admin)'}</span><span>${bl.ongkirSet && !bl.due ? '<i class="fa-solid fa-circle-check"></i>' : bl.ongkirSet ? rupiah(bl.due) : 'sesuai jarak'}</span></div></div></div>
    </div>`;
  }
  function saleCard(s) {
    const acts = [...(!['selesai', 'dibatalkan'].includes(s.status) ? [`<button class="btn btn-ghost btn-sm wa-admin" data-act="waadmin" data-id="${s.id}" title="Tanya admin soal pesanan ini (mis. minta diantar)"><i class="fa-brands fa-whatsapp"></i> Chat admin</button>`] : []), `<button class="btn btn-ghost btn-sm" data-act="sdetail" data-id="${s.id}">Detail</button>`];
    if (s.paymentStatus === 'paid') acts.push(`<a class="btn btn-light btn-sm" href="invoice?id=${s.id}"><i class="fa-solid fa-receipt"></i> Nota digital</a>`);
    if (s.status === 'menunggu_pembayaran') { acts.push(`<button class="btn btn-danger btn-sm" data-act="scancel" data-id="${s.id}">Batalkan</button>`); acts.push(`<a class="btn btn-primary btn-sm" href="pembayaran?ids=${s.id}">Bayar ${rupiah(s.total)}</a>`); }
    if (s.status === 'siap_diambil') acts.push(`<button class="btn btn-primary btn-sm" data-act="received" data-id="${s.id}"><i class="fa-solid fa-check"></i> ${Svc.isSaleDeliv(s) ? 'Pesanan sudah saya terima' : 'Sudah saya ambil'}</button>`);
    if (s.status === 'selesai') { acts.push(revBtn(s)); acts.push(`<button class="btn btn-outline btn-sm" data-act="buyagain" data-id="${s.id}">Beli lagi</button>`); }
    return `<article class="order-card">
      <div class="oh"><div><strong>${NO(s)}</strong><small>Dibuat ${D.fmtDateTime(s.createdAt)}</small></div><div style="display:flex;gap:6px;flex-wrap:wrap">${Svc.isSaleDeliv(s) ? '<span class="svc-tag antar"><i class="fa-solid fa-truck-fast"></i> Dikirim</span>' : ''}${Svc.isSaleDeliv(s) && s.status === 'siap_diambil' ? (Svc.shipStatus(s) === 'dikirim' ? '<span class="pill blue">Dalam Pengiriman</span>' : Svc.shipStatus(s) === 'tiba' ? '<span class="pill green">Sudah Tiba</span>' : '<span class="pill green">Siap Dikirim</span>') : custSalePill(s)}</div></div>
      ${UI.orderTracker(s)}
      <div class="ob"><div><div style="font-size:13.5px;margin-bottom:8px">${Svc.isSaleDeliv(s) ? '<i class="fa-solid fa-truck-fast" style="color:var(--g600)"></i> ' + (s.status === 'siap_diambil' ? (Svc.shipStatus(s) === 'dikirim' ? '<strong style="color:var(--g700)">Sedang dikirim</strong>' : '<strong style="color:var(--g700)">Siap dikirim</strong> — admin akan menghubungimu') : 'Dikirim ke alamat') : `<i class="fa-solid fa-store" style="color:var(--g600)"></i> ${s.status === 'siap_diambil' ? '<strong style="color:var(--g700)">Siap diambil di toko</strong> — bawa nota digital' : 'Ambil di toko'}`}</div>${lines(s.items)}</div>
      <div class="sum"><small>Total belanja</small><strong>${rupiah(s.total)}</strong>${s.status !== 'dibatalkan' ? `<small>Sudah dibayar ${rupiah(Rules.paidTotal ? (s.payments || []).reduce((a, p) => a + (+p.amount || 0), 0) : 0)}</small>` : ''}${UI.pendingPay(s) ? `<small class="pay-wait-s"><i class="fa-regular fa-clock"></i> ${rupiah(UI.pendingPay(s))} menunggu verifikasi</small>` : ''}</div></div>
      ${saleSvcBox(s)}
      <div class="of">${acts.join('')}</div>
    </article>`;
  }
  const empty = (t, p, a) => `<div class="card empty-state"><div class="ic"><i class="fa-solid fa-receipt"></i></div><h3>${t}</h3><p>${p}</p>${a}</div>`;

  function draw() {
    const { rent, buy } = mine();
    const running = rent.filter((b) => !done.includes(b.status));
    const hist = [...rent.filter((b) => done.includes(b.status)).map((b) => ({ ...b, _t: 'rent' })), ...buy.filter((s) => done.includes(s.status)).map((s) => ({ ...s, _t: 'buy' }))].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const activeBuy = buy.filter((s) => !done.includes(s.status));
    $('#cSewa').textContent = running.length; $('#cBeli').textContent = activeBuy.length; $('#cRiw').textContent = hist.length;
    $$('#tabs .tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === tab));
    let html = '';
    if (tab === 'sewa') html = running.length ? running.map(rentCard).join('') : empty('Belum ada rental berjalan', 'Pilih alat dan tanggal sewa, lalu bayar DP untuk mengunci booking.', '<a class="btn btn-primary" href="katalog">Sewa alat sekarang</a>');
    if (tab === 'beli') html = activeBuy.length ? activeBuy.map(saleCard).join('') : empty('Belum ada pembelian berjalan', 'Butuh gas kaleng atau alat baru? Belanja langsung dari katalog.', '<a class="btn btn-primary" href="belanja">Belanja alat</a>');
    if (tab === 'riwayat') html = hist.length ? hist.map((x) => (x._t === 'rent' ? rentCard(x) : saleCard(x))).join('') : empty('Riwayat masih kosong', 'Rental dan pembelian yang sudah selesai akan tercatat di sini.', '');
    $('#list').innerHTML = html;
  }
  $$('#tabs .tab').forEach((t) => t.addEventListener('click', () => { tab = t.dataset.tab; history.replaceState(null, '', '?tab=' + tab); draw(); }));

  function detail(b) {
    modal({ title: `Detail ${NO(b)}`, size: 'lg', body: `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px">${custPill(b)}</div>
      <div class="grid-2" style="gap:20px">
        <div>
          <h4 style="margin-bottom:8px">Barang</h4>${lines(b.items)}
          <div class="kv"><span>Tanggal sewa</span><span>${D.fmtRange(b.start, b.end)}</span></div>
          <div class="kv"><span>Lama sewa</span><span>${b.days} malam · ${esc(Rules.tierLabel(b.items[0] ? (b.items[0].tiers || { d1: b.items[0].pricePerDay }) : {}, b.days))}</span></div>
          <div class="kv"><span>Pengambilan</span><span>${esc(Svc.label(b))}</span></div>
          ${Svc.has(b) ? `<div class="kv"><span>Jadwal</span><span style="text-align:right">${esc(Svc.brief(b))}</span></div>` : ''}
          <div class="kv"><span>Metode bayar</span><span>${esc(UI.actualMethod(b))}</span></div>
          <div class="kv"><span>Subtotal sewa</span><span>${rupiah(b.subtotal)}</span></div>
          ${b.fine ? `<div class="kv"><span>Denda</span><span style="color:var(--red)">${rupiah(b.fine)}</span></div>` : ''}
          <div class="kv total"><span>Total</span><span>${rupiah(b.total)}</span></div>
          <div class="kv hl"><span>Sudah dibayar</span><span>${rupiah(Rules.paidTotal(b))}</span></div>${UI.pendingPayHtml(b)}
          ${b.ret ? `<div class="notice green" style="margin-top:10px"><i class="fa-solid fa-box"></i><div>Dikembalikan ${D.fmtDateTime(b.ret.at)} · kondisi <strong>${esc(b.ret.cond)}</strong>${b.ret.note ? ' · ' + esc(b.ret.note) : ''}</div></div>` : ''}
        </div>
        <div>
          <h4 style="margin-bottom:10px">Riwayat status</h4>
          <ul class="timeline">${[...b.history].reverse().map((h) => `<li>${esc(h.text)}<small>${D.fmtDateTime(h.at)}</small></li>`).join('')}</ul>
          ${b.changes.length ? `<h4 style="margin:12px 0 8px">Permintaan ganti barang</h4>${b.changes.map((c) => `<div class="kv"><span>${esc(c.fromName)} → ${esc(c.toName)}</span><span class="pill ${c.status === 'disetujui' ? 'green' : c.status === 'ditolak' ? 'red' : 'amber'}">${c.status}</span></div>`).join('')}` : ''}
          ${b.proof ? `<h4 style="margin:12px 0 8px">Bukti pembayaran</h4><img src="${b.proof}" alt="Bukti pembayaran" style="border-radius:10px;max-height:200px">` : ''}
        </div>
      </div>`, foot: `<button class="btn btn-light" data-close>Tutup</button>${['dikonfirmasi', 'disewa', 'selesai'].includes(b.status) ? `<a class="btn btn-primary" href="invoice?id=${b.id}">Lihat bukti booking</a>` : ''}` });
  }
  function sdetail(s) {
    modal({ title: `Detail ${NO(s)}`, body: `<div style="display:flex;gap:6px;margin-bottom:12px">${custSalePill(s)}</div>${lines(s.items)}
      <div class="kv"><span>Pengambilan</span><span>${Svc.isSaleDeliv(s) ? `<span class="svc-tag antar"><i class="fa-solid fa-truck-fast"></i> Diantar</span> ${esc((s.deliv || {}).address || '')}` : 'Ambil di toko'}</span></div>
      <div class="kv"><span>Subtotal</span><span>${rupiah(s.subtotal)}</span></div>
      <div class="kv total"><span>Total</span><span>${rupiah(s.total)}</span></div>
      <h4 style="margin:14px 0 10px">Riwayat status</h4><ul class="timeline">${[...s.history].reverse().map((h) => `<li>${esc(h.text)}<small>${D.fmtDateTime(h.at)}</small></li>`).join('')}</ul>`, foot: `<button class="btn btn-light" data-close>Tutup</button>` });
  }

  /* Info pembatalan & pengembalian DP di kartu pesanan (metode transfer / tunai + bukti dari admin) */
  function cancelNotice(b) {
    const c = b.cancel; const rf = c.refund || null; const last = (b.refunds || []).slice(-1)[0];
    const amt = last ? last.amount : (Rules.refundAmount ? Rules.refundAmount(b) : b.dp);
    if (!c.refundable) return `<div class="notice red" style="margin-top:10px"><i class="fa-solid fa-circle-info"></i><div>Dibatalkan kurang dari H-${st.cancelDays}, DP tidak dikembalikan.</div></div>`;
    let t;
    if (c.refundStatus === 'selesai') {
      const how = UI.refundText((last && last.method) ? last : rf, true);
      t = `DP ${rupiah(amt)} sudah dikembalikan${how ? ` (${esc(how)})` : ''}${last && last.at ? ` pada ${D.fmtDateTime(last.at)}` : ''}.${last && last.proof ? ` <button type="button" class="link-btn" data-act="rfproof" data-id="${b.id}"><i class="fa-regular fa-image"></i> Lihat bukti</button>` : ''}`;
    } else if (c.refundStatus === 'menunggu') {
      t = rf && rf.method === 'tunai'
        ? `DP ${rupiah(amt)} bisa diambil <b>tunai di toko</b>${st.address ? ` (${esc(st.address)}${st.hours ? `, ${esc(st.hours)}` : ''})` : ''}. Tunjukkan nomor booking <b>${esc(NO(b))}</b> & identitas saat mengambil.`
        : rf && rf.method === 'transfer'
          ? `Pengembalian DP ${rupiah(amt)} sedang diproses admin dan akan ditransfer ke <b>${esc(rf.bank)} ${esc(rf.account)}</b> a.n. ${esc(rf.holder)}. Bukti transfer dikirim lewat WhatsApp.`
          : `Pengembalian DP ${rupiah(amt)} sedang diproses admin.`;
    } else t = 'Booking dibatalkan sebelum pembayaran.';
    return `<div class="notice green" style="margin-top:10px"><i class="fa-solid fa-circle-info"></i><div>${t}</div></div>`;
  }

  async function cancel(b) {
    const refundable = Rules.canRefund(b);
    const hasDp = ['dp_verifying', 'dp_paid'].includes(b.paymentStatus);
    const msg = !hasDp ? 'Booking ini belum dibayar, jadi bisa langsung dibatalkan tanpa biaya.'
      : refundable ? `Kamu membatalkan paling lambat H-${st.cancelDays}. DP <strong>${rupiah(b.dp)}</strong> akan dikembalikan penuh oleh admin.`
      : `Tanggal ambil tinggal ${Math.max(0, D.diffDays(D.today(), b.start))} hari lagi (kurang dari H-${st.cancelDays}). <strong>DP ${rupiah(b.dp)} tidak dapat dikembalikan.</strong>`;
    /* DP dikembalikan → customer wajib memilih metode pengembalian (transfer ke rekening / tunai di toko) */
    if (hasDp && refundable) {
      const m = modal({ title: `Batalkan ${NO(b)}?`, body: `<p style="color:var(--ink-2)">${msg}</p>
        <div class="field cx-reason" style="margin:14px 0 0"><label>Alasan pembatalan <span class="req" style="color:var(--red)">*</span></label><textarea class="textarea" id="cxReason" placeholder="Contoh: jadwal pendakian diundur"></textarea><span class="error hidden" id="cxReasonErr">Tulis alasan pembatalan.</span></div>
        ${UI.refundFields({ holder: b.customer.name || '' })}`,
        foot: '<button class="btn btn-light" data-close>Kembali</button><button class="btn btn-danger" id="cxOk">Batalkan booking</button>' });
      UI.refundBind(m.el);
      m.$('#cxReason').addEventListener('input', () => { m.$('#cxReason').classList.remove('err'); m.$('#cxReasonErr').classList.add('hidden'); });
      m.$('#cxOk').addEventListener('click', async () => {
        const reason = m.$('#cxReason').value.trim();
        if (!reason) { m.$('#cxReason').classList.add('err'); m.$('#cxReasonErr').classList.remove('hidden'); m.$('#cxReason').focus(); return; }
        const rf = UI.refundRead(m.el); if (!rf.ok) return;
        const btn = m.$('#cxOk'); btn.disabled = true;
        if (await doCancel(b, reason, { hasDp, refundable, refund: rf.data })) m.close(); else btn.disabled = false;
      });
      return;
    }
    const reason = await confirmBox({ title: `Batalkan ${NO(b)}?`, text: msg, ok: 'Batalkan booking', cancel: 'Kembali', danger: true, input: { label: 'Alasan pembatalan', placeholder: 'Contoh: jadwal pendakian diundur', required: true, error: 'Tulis alasan pembatalan.' } });
    if (!reason) return;
    await doCancel(b, reason, { hasDp, refundable, refund: null });
  }
  /* Simpan ke server DULU (aturan H-n & nominal refund dihitung server, metode pengembalian ikut dikirim).
     Ditolak server → batal tidak disimpan. Booking yang belum ada di server (404/405) tetap dibatalkan lokal. */
  async function doCancel(b, reason, { hasDp, refundable, refund }) {
    const r = await Api.post(`api/pesanan/${encodeURIComponent(b.id)}/batal`, Object.assign({ reason }, UI.refundPayload(refund)), { redirectOn401: false });
    if (!r.ok) { toast(r.msg || 'Gagal membatalkan booking.', 'err'); return false; }
    if (r.source === 'server' && r.data && r.data.id) { DB.mergeServer('bookings', [r.data]); b = DB.booking(b.id); }
    b.status = 'dibatalkan';
    b.cancel = { at: D.nowStamp(), reason, refundable: hasDp ? refundable : true, refundStatus: hasDp ? (refundable ? 'menunggu' : 'hangus') : 'tidak_perlu', ...(refund ? { refund } : {}) };
    if (hasDp) b.paymentStatus = refundable ? 'refund_pending' : 'forfeited';
    b.history.push({ at: D.nowStamp(), text: `Customer membatalkan booking (${reason})${refund ? ` · pengembalian DP: ${UI.refundText(refund, true)}` : ''}` });
    DB.saveBooking(b);
    DB.notifyStaff('Pembatalan booking', `${b.customer.name} membatalkan ${NO(b)}.${hasDp && refundable ? ` DP perlu dikembalikan (${UI.refundText(refund) || 'metode belum dipilih'}).` : ''}`, 'admin/permintaan?tab=cancel');
    toast(hasDp && refundable ? (refund && refund.method === 'tunai' ? 'Booking dibatalkan. DP bisa diambil tunai di toko.' : 'Booking dibatalkan. Pengembalian DP sedang diproses.') : 'Booking dibatalkan.');
    draw();
    return true;
  }

  function extend(b) {
    const st = DB.settings(); const maxEnd = D.addDays(b.start, st.maxRentDays || 60);
    const m = modal({ title: `Perpanjang sewa · ${NO(b)}`, body: `
      <p class="muted" style="margin-bottom:14px">Sewa sekarang ${D.fmtRange(b.start, b.end)}. Pilih tambahannya; admin akan mengecek dan menyetujui.</p>
      <div class="field"><label>Tambah berapa malam?</label><div class="x-quick" id="xQuick">${[1, 2, 3].map((n) => `<button type="button" data-n="${n}" class="${n === 1 ? 'on' : ''}">+${n} malam</button>`).join('')}</div></div>
      <div class="field"><label>Tanggal kembali baru <span class="opt">(atau pilih sendiri)</span></label><input class="input" type="date" id="xEnd" min="${D.addDays(b.end, 1)}" max="${maxEnd}" value="${D.addDays(b.end, 1)}"></div>
      <div id="xInfo"></div>
      <div class="field" style="margin-top:12px"><label>Alasan (opsional)</label><input class="input" id="xWhy" placeholder="Contoh: cuaca buruk, pendakian diundur sehari"></div>`,
      foot: '<button class="btn btn-light" data-close>Batal</button><button class="btn btn-primary" id="xOk">Ajukan perpanjangan</button>' });
    const calc = () => { const r = Rules.extendCheck(b, m.$('#xEnd').value);
      m.$('#xInfo').innerHTML = r.extraDays > 0 ? `<div class="notice ${r.ok ? 'green' : 'red'}"><i class="fa-solid ${r.ok ? 'fa-circle-check' : 'fa-circle-xmark'}"></i><div>${r.ok ? `Tambahan <strong>${r.extraDays} malam</strong>, biaya <strong>${rupiah(r.cost)}</strong> (dibayar saat pengembalian).` : esc(r.msg)}</div></div>` : '';
      m.$('#xOk').disabled = !r.ok; return r; };
    const syncQ = () => { const n = D.diffDays(b.end, m.$('#xEnd').value); m.$$('#xQuick [data-n]').forEach((x) => x.classList.toggle('on', +x.dataset.n === n)); };
    m.$('#xQuick').addEventListener('click', (e) => { const q = e.target.closest('[data-n]'); if (!q) return; m.$('#xEnd').value = D.addDays(b.end, +q.dataset.n); syncQ(); calc(); });
    m.$('#xEnd').addEventListener('change', () => { syncQ(); calc(); }); calc();
    m.$('#xOk').addEventListener('click', async () => { const r = calc(); if (!r.ok) return; const to = m.$('#xEnd').value;
      /* Dikirim ke server (biaya dihitung server); booking contoh lama yang belum ada di server tetap diproses lokal */
      const sv = await Api.busy(m.$('#xOk'), () => Api.post(`api/pesanan/${encodeURIComponent(b.id)}/perpanjang`, { to_date: to, reason: m.$('#xWhy').value.trim() }, { redirectOn401: false }), 'Mengirim…');
      if (!sv) return; if (!sv.ok) { toast(sv.msg || 'Permintaan gagal dikirim.', 'err'); return; }
      if (sv.source === 'server' && sv.data && sv.data.id) {
        DB.mergeServer('bookings', [sv.data]);
        DB.notifyStaff('Permintaan perpanjangan', `${b.customer.name} ingin memperpanjang ${NO(b)} sampai ${D.fmtDate(to, true)} (+${r.extraDays} hari).`, 'admin/permintaan?tab=extend');
        m.close(); toast('Permintaan perpanjangan terkirim ke admin.'); draw(); return;
      }
      b.extensions = b.extensions || []; b.extensions.push({ id: 'EXT-' + Date.now(), at: D.nowStamp(), from: b.end, to, days: r.extraDays, cost: r.cost, reason: m.$('#xWhy').value.trim(), status: 'menunggu', source: 'customer' });
      b.history.push({ at: D.nowStamp(), text: `Mengajukan perpanjangan sampai ${D.fmtDate(to, true)}` }); DB.saveBooking(b);
      DB.notifyStaff('Permintaan perpanjangan', `${b.customer.name} ingin memperpanjang ${NO(b)} sampai ${D.fmtDate(to, true)} (+${r.extraDays} hari).`, 'admin/permintaan?tab=extend');
      m.close(); toast('Permintaan perpanjangan terkirim ke admin.'); draw(); });
  }

  function change(b) {
    UI.changeModal(b, { mode: 'customer', onSubmit: async (r) => {
      const sv = await Api.post(`api/pesanan/${encodeURIComponent(b.id)}/ganti`, { from_id: r.line.refId, to_id: r.p.id, to_size: r.size || null, qty: r.qty, reason: r.reason || '' }, { redirectOn401: false });
      if (!sv.ok) { toast(sv.msg || 'Permintaan gagal dikirim.', 'err'); return false; }
      if (sv.source === 'server' && sv.data && sv.data.id) {
        DB.mergeServer('bookings', [sv.data]);
        DB.notifyStaff('Permintaan ganti barang', `${b.customer.name} ingin mengganti ${r.qty}× ${r.line.name} menjadi ${r.toName} (${NO(b)}).`, 'admin/permintaan');
        toast('Permintaan ganti barang terkirim ke admin.'); draw(); return true;
      }
      b.changes = b.changes || [];
      b.changes.push({ id: 'CHG-' + Date.now(), at: D.nowStamp(), lineIndex: r.lineIndex, fromId: r.line.refId, fromName: r.line.name, toId: r.p.id, toName: r.toName, toSize: r.size || null, qty: r.qty, diff: r.diff, reason: r.reason, status: 'menunggu', source: 'customer' });
      b.history.push({ at: D.nowStamp(), text: `Mengajukan ganti ${r.qty}× ${r.line.name} → ${r.toName}` });
      DB.saveBooking(b);
      DB.notifyStaff('Permintaan ganti barang', `${b.customer.name} ingin mengganti ${r.qty}× ${r.line.name} menjadi ${r.toName} (${NO(b)}).`, 'admin/permintaan');
      toast('Permintaan ganti barang terkirim ke admin.'); draw();
    } });
  }

  $('#list').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]'); if (!btn) return;
    const id = btn.dataset.id, act = btn.dataset.act;
    if (act === 'waadmin') { UI.waContact(`Halo admin, saya mau tanya soal pesanan #${NO(DB.booking(id) || DB.sale(id) || { id })}.`, { focus: id }); return; }
    if (act === 'detail') detail(DB.booking(id));
    if (act === 'cancel') cancel(DB.booking(id));
    if (act === 'rfproof') { const b = DB.booking(id); const last = (b.refunds || []).slice(-1)[0]; if (last && last.proof) modal({ title: `Bukti pengembalian DP · ${NO(b)}`, body: `<img src="${last.proof}" alt="Bukti pengembalian DP" style="width:100%;border-radius:10px;display:block">`, foot: '<button class="btn btn-light" data-close>Tutup</button>' }); }
    if (act === 'change') change(DB.booking(id));
    if (act === 'extend') extend(DB.booking(id));
    if (act === 'again') {
      const b = DB.booking(id); const days = b.days;
      b.items.forEach((it) => Cart.add(Object.assign({ type: 'rent', kind: it.kind, refId: it.refId, qty: it.qty, start: D.rel(1), end: D.rel(1 + days) }, it.size ? { size: it.size } : {})));
      toast('Alat dari booking ini ditambahkan ke keranjang. Atur tanggalnya di keranjang.');
      setTimeout(() => (location.href = 'keranjang'), 800);
    }
    if (act === 'sdetail') sdetail(DB.sale(id));
    if (act === 'review') reviewModal(id.startsWith('RNT') ? DB.booking(id) : DB.sale(id), draw);
    if (act === 'scancel') {
      if (!(await confirmBox({ title: `Batalkan ${id}?`, text: 'Pesanan pembelian ini belum dibayar dan akan dibatalkan.', ok: 'Batalkan pesanan', danger: true }))) return;
      /* Disimpan ke server: stok dikembalikan & toko melihat pembatalannya */
      const r = await Api.post(`api/pesanan/beli/${encodeURIComponent(id)}/batal`, {}, { redirectOn401: false });
      if (!r || !r.ok) { toast((r && r.msg) || 'Pesanan belum bisa dibatalkan. Coba lagi.', 'err'); return; }
      const s = DB.sale(id); if (s) { (s.history = s.history || []).push({ at: D.nowStamp(), text: 'Customer membatalkan pesanan' }); DB.saveSale(s); }
      if (r.data && r.data.id) DB.mergeServer('sales', [r.data]);
      toast('Pesanan dibatalkan.'); draw();
    }
    if (act === 'received') {
      const r = await Api.post(`api/pesanan/beli/${encodeURIComponent(id)}/diterima`, {}, { redirectOn401: false });
      if (!r || !r.ok) { toast((r && r.msg) || 'Belum tersimpan. Coba lagi.', 'err'); return; }
      const s = DB.sale(id); if (s) { s.status = 'selesai'; (s.history = s.history || []).push({ at: D.nowStamp(), text: 'Barang sudah diambil customer' }); DB.saveSale(s); }
      if (r.data && r.data.id) DB.mergeServer('sales', [r.data]); toast('Terima kasih! Pesanan selesai.'); draw(); setTimeout(() => reviewModal(DB.sale(id), draw), 500); }
    if (act === 'buyagain') { const s = DB.sale(id); s.items.forEach((i) => UI.Cart.add(Object.assign({ type: 'buy', kind: 'product', refId: i.productId, qty: i.qty }, i.size ? { size: i.size } : {}))); location.href = 'keranjang'; }
  });

  /* Pesanan milik akun ini diambil dari database (bisa dibuat dari HP/laptop lain).
     Salinan lokal milik email ini yang tidak ada di server (data contoh / data lama) dibuang. */
  async function syncMine() {
    const r = await Api.get('api/pesanan', { redirectOn401: false });
    if (r.status === 401) { Site.sessionExpired(); return false; }
    if (!r.ok || !r.data || !Array.isArray(r.data.bookings)) return false;
    const own = (x) => x.customer && String(x.customer.email || '').toLowerCase() === String(user.email || '').toLowerCase();
    DB.mergeServer('bookings', r.data.bookings, { prune: own });
    DB.mergeServer('sales', r.data.sales || [], { prune: own });
    return true;
  }

  function openFromUrl() {
    const openId = param('id');
    if (openId) { const b = DB.booking(openId); if (b && b.customer.email === user.email) detail(b); }
    const revId = param('review');
    if (revId) { const x = revId.startsWith('RNT') ? DB.booking(revId) : DB.sale(revId); if (x && x.customer.email === user.email && x.status === 'selesai') reviewModal(x, draw); }
  }
  draw();
  /* Status baru dari toko (verifikasi pembayaran, barang keluar, dibatalkan, dll.) tampil tanpa refresh */
  document.addEventListener('ann:orders', () => draw());
  syncMine().then((ok) => {
    draw();
    if (!ok) toast('Pesanan terbaru gagal dimuat dari server. Yang tampil adalah data tersimpan di perangkat ini.', 'err');
    openFromUrl();
  });
})();

