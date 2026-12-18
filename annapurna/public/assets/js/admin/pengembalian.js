(function () {
  if (window.Admin.blocked) return;
  const { DB, Rules, STATUS, D, rupiah } = Ann;
  const { $, $$, esc, asset, url, param, toast, modal, confirmBox, pill, downloadCSV, bindExport, validate, fileToDataURL } = UI;
  Admin.init('pengembalian', 'Booking Rental');
  const T = D.today();
  function logRows() {
    const k = $('#kind').value, f = $('#from').value, t = $('#to').value; const rows = [];
    DB.bookings().forEach((b) => {
      const qty = b.items.reduce((s, i) => s + i.qty, 0);
      if (b.out) rows.push({ at: b.out.at, kind: 'keluar', b, qty, cond: b.out.cond, fine: 0, by: b.out.by, note: b.out.note });
      if (b.ret) rows.push({ at: b.ret.at, kind: 'kembali', b, qty, cond: b.ret.cond, fine: b.ret.fine || 0, by: b.ret.by, note: b.ret.note, late: b.ret.lateDays });
    });
    return rows.filter((r) => (!k || r.kind === k) && (!f || D.day(r.at) >= f) && (!t || D.day(r.at) <= t)).sort((a, b) => b.at.localeCompare(a.at));
  }
  function draw() {
    const B = DB.bookings();
    const out = B.filter((b) => b.status === 'dikonfirmasi').sort((a, b) => a.start.localeCompare(b.start));
    /* Urut tanggal kembali; booking dari pesanan gabungan yang sama ditaruh berdekatan */
    const rent0 = B.filter((b) => b.status === 'disewa').sort((a, b) => a.end.localeCompare(b.end));
    const rent = []; rent0.forEach((b) => { if (rent.includes(b)) return; rent.push(b); if (b.group) rent0.filter((x) => x !== b && x.group === b.group).forEach((x) => rent.push(x)); });
    const late = rent.filter((b) => b.end < T);
    const units = rent.reduce((s, b) => s + b.items.reduce((t, i) => t + i.qty, 0), 0);
    const fines = B.filter((b) => b.ret).reduce((s, b) => s + (b.ret.fine || 0), 0);
    const st = (ic, tone, l, v) => `<div class="stat"><span class="ic ${tone}"><i class="fa-solid ${ic}"></i></span><div><small>${l}</small><strong>${v}</strong></div></div>`;
    $('#stats').innerHTML = st('fa-box-open', 'gold', 'Menunggu diambil', out.filter((b) => b.start <= T).length) + st('fa-person-hiking', '', 'Unit sedang disewa', units) + st('fa-triangle-exclamation', 'red', 'Terlambat kembali', late.length) + st('fa-coins', 'blue', 'Total denda tercatat', rupiah(fines));
    const outRow = (b) => `<div class="list-row"><div class="nm"><strong>${NO(b)} · ${esc(b.customer.name)}</strong><small>${esc(Admin.itemsText(b))}</small>${Admin.svcLine(b)}<small>${Ann.Svc.delivers(b) ? 'Antar' : 'Ambil'} ${D.fmtDate(b.start, true)}${b.start === T ? ' · <b style="color:var(--g700)">hari ini</b>' : b.start < T ? ' · <b style="color:var(--red)">lewat jadwal</b>' : ''} · sisa ${rupiah(Admin.sisa(b))}</small></div><button class="btn btn-primary btn-xs" data-act="pickup" data-id="${b.id}"><i class="fa-solid fa-check"></i> Keluar</button></div>`;
    const outToday = out.filter((b) => b.start <= T), outLater = out.filter((b) => b.start > T);
    $('#toOut').innerHTML = outToday.length ? outToday.map(outRow).join('') : '<p class="muted" style="padding:14px 4px">Tidak ada barang yang dijadwalkan diambil hari ini.</p>';
    $('#outSub').textContent = outToday.length ? `${outToday.length} booking` : '';
    $('#toOutLater').innerHTML = outLater.length ? outLater.map(outRow).join('') : '<p class="muted" style="padding:10px 4px">Belum ada jadwal ambil berikutnya.</p>';
    $('#outLaterN').textContent = outLater.length ? `(${outLater.length})` : '';
    const due = rent.filter((b) => b.end <= T); const todo = due.filter((b) => !Admin.remindedToday(b));
    $('#dueBanner').innerHTML = due.length ? `<div class="notice ${todo.length ? '' : 'green'} due-banner"><i class="fa-brands fa-whatsapp"></i><div><strong>${due.filter((b) => b.end === T).length} rental harus kembali hari ini${late.length ? ` dan ${late.length} terlambat` : ''}.</strong> ${todo.length ? `${todo.length} penyewa belum diingatkan — kirim pengingat lewat WhatsApp agar barang kembali tepat waktu.` : 'Semua penyewa sudah diingatkan hari ini.'}</div></div>` : '';
    const retRow = (b) => { const ld = Rules.lateDays(b); return `<div class="list-row ${param('remind') === b.id ? 'hl-row' : ''}"><div class="nm"><strong>${NO(b)} · ${esc(b.customer.name)}</strong><small>${esc(Admin.itemsText(b))}</small>${b.group ? `<small class="grp-tag"><i class="fa-solid fa-link"></i> Pesanan gabungan${Admin.groupMates(b).length ? ' · ' + Admin.groupMates(b).map((x) => `${NO(x)} kembali ${D.fmtDate(x.end)}`).join(', ') : ''}</small>` : ''}${Ann.Svc.returnMode(b) === 'jemput' ? Admin.svcLine(b) : ''}<small>${Ann.Svc.returnMode(b) === 'jemput' ? 'Dijemput' : 'Kembali'} ${D.fmtDate(b.end, true)}${ld ? ` · <b style="color:var(--red)">terlambat ${ld} malam (denda ±${rupiah(Rules.lateFee(b, ld))})</b>` : b.end === T ? ' · <b style="color:#9a6508">hari ini</b>' : ''}</small></div>${b.end <= T ? `<button class="btn ${Admin.remindedToday(b) ? 'btn-light' : 'btn-wa'} btn-xs" data-remind="${b.id}" title="${ld ? 'Kirim nota + rincian denda via WhatsApp' : 'Kirim pengingat via WhatsApp'}"><i class="fa-brands fa-whatsapp"></i> ${Admin.remindedToday(b) ? 'Kirim ulang' : ld ? 'Tagih denda' : 'Ingatkan'}</button>` : `<a class="btn btn-light btn-xs" href="${Admin.custLink(b.customer)}" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><i class="fa-brands fa-whatsapp"></i></a>`}<button class="btn btn-primary btn-xs" data-act="return" data-id="${b.id}"><i class="fa-solid fa-rotate-left"></i> Terima</button></div>`; };
    const retDue = rent.filter((b) => b.end <= T), retLater = rent.filter((b) => b.end > T);
    $('#toRet').innerHTML = retDue.length ? retDue.map(retRow).join('') : '<p class="muted" style="padding:14px 4px">Tidak ada barang yang harus kembali hari ini.</p>';
    $('#retSub').textContent = retDue.length ? `${retDue.length} booking${late.length ? ` · ${late.length} terlambat` : ''}` : '';
    $('#toRetLater').innerHTML = retLater.length ? retLater.map(retRow).join('') : '<p class="muted" style="padding:10px 4px">Tidak ada barang lain yang sedang disewa.</p>';
    $('#retLaterN').textContent = retLater.length ? `(${retLater.length})` : '';
    /* Pesanan lain yang menunggu diambil customer hari ini: penjualan & laundry */
    const saleReady = DB.sales().filter((x) => x.status === 'siap_diambil' || x.status === 'siap').length;
    const ldReady = DB.laundry().filter((o) => o.status === 'siap').length;
    $('#otherToday').innerHTML = saleReady || ldReady ? `<div class="hi-other">${saleReady ? `<a href="${url('admin/penjualan')}"><i class="fa-solid fa-bag-shopping"></i> <b>${saleReady}</b> pesanan beli siap diambil</a>` : ''}${ldReady ? `<a href="${url('admin/laundry')}"><i class="fa-solid fa-jug-detergent"></i> <b>${ldReady}</b> laundry siap diambil</a>` : ''}</div>` : '';    const L = logRows();
    $('#log').innerHTML = L.length ? L.map((r) => `<tr><td>${D.fmtDateTime(r.at)}</td><td><span class="pill ${r.kind === 'keluar' ? 'amber' : 'green'}">${r.kind === 'keluar' ? 'Keluar' : 'Kembali'}</span></td>
      <td><a href="#" data-act="detail" data-id="${r.b.id}" style="font-weight:700;color:var(--g700)">${NO(r.b)}</a></td><td>${esc(r.b.customer.name)}</td><td style="min-width:190px;max-width:260px">${esc(Admin.itemsText(r.b))}${r.note ? `<small>${esc(r.note)}</small>` : ''}</td>
      <td class="num">${r.qty}</td><td>${/Rusak|Hilang/.test(r.cond) ? `<span style="color:var(--red);font-weight:600">${esc(r.cond)}</span>` : esc(r.cond)}${r.late ? `<small>Terlambat ${r.late} hari</small>` : ''}</td><td class="num">${r.fine ? rupiah(r.fine) : '-'}</td><td>${esc(r.by || '-')}</td></tr>`).join('')
      : '<tr><td colspan="9" class="muted" style="text-align:center;padding:24px">Belum ada catatan pada filter ini.</td></tr>';
  }
  document.addEventListener('click', (e) => { const r = e.target.closest('[data-remind]'); if (r) { Admin.remindCustomer(DB.booking(r.dataset.remind)).then(draw); } });
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && b.closest('.content')) { e.preventDefault(); Admin.runBooking(b.dataset.act, b.dataset.id, draw); } });
  ['#kind', '#from', '#to'].forEach((s) => $(s).addEventListener('change', draw));
  bindExport($('#exp'), () => { const L = logRows(); const f = $('#from').value, t = $('#to').value;
    return { filename: `barang-keluar-masuk-${T}`, title: 'Log Barang Keluar & Kembali', subtitle: f || t ? `Periode ${f ? D.fmtDate(f, true) : '…'} – ${t ? D.fmtDate(t, true) : '…'}` : 'Semua periode',
      summary: [['Barang keluar', String(L.filter((r) => r.kind === 'keluar').length)], ['Barang kembali', String(L.filter((r) => r.kind === 'kembali').length)], ['Total denda', L.reduce((a, r) => a + r.fine, 0)]],
      columns: [{ header: 'Tanggal' }, { header: 'Jenis' }, { header: 'Booking' }, { header: 'Customer' }, { header: 'Barang', width: 40 }, { header: 'Jml', type: 'number' }, { header: 'Kondisi' }, { header: 'Terlambat' }, { header: 'Denda', type: 'money' }, { header: 'Petugas' }, { header: 'Catatan', width: 30 }],
      rows: L.map((r) => [D.fmtDateTime(r.at), r.kind === 'keluar' ? 'Keluar' : 'Kembali', r.b.id, r.b.customer.name, Admin.itemsText(r.b), r.qty, r.cond, r.late ? r.late + ' hari' : '-', r.fine, r.by || '-', r.note || '']),
      foot: ['Total', '', '', '', '', L.reduce((a, r) => a + r.qty, 0), '', '', L.reduce((a, r) => a + r.fine, 0), '', ''] }; });
  draw();
  async function syncServer() {
    try {
      const res = await fetch(url('./api/admin/pengembalian'), { headers: { 'Accept': 'application/json' } });
      const d = await res.json();
      if (d && d.ok && d.stats) {
        if ($('#stats') && d.stats) {
          const st = (ic, tone, l, v) => `<div class="stat"><span class="ic ${tone}"><i class="fa-solid ${ic}"></i></span><div><small>${l}</small><strong>${v}</strong></div></div>`;
          $('#stats').innerHTML = st('fa-box-open', 'gold', 'Menunggu diambil', DB.bookings().filter((b) => b.status === 'dikonfirmasi' && b.start <= T).length) + st('fa-person-hiking', '', 'Unit sedang disewa', d.stats.renting_units) + st('fa-triangle-exclamation', 'red', 'Terlambat kembali', d.stats.late_returns) + st('fa-coins', 'blue', 'Total denda tercatat', rupiah(d.stats.total_fines));
        }
      }
    } catch (_) {}
  }
  syncServer();
  /* Gambar ulang setelah booking & penjualan terbaru dari server selesai dimuat */
  document.addEventListener('ann:orders', () => draw());
})();

