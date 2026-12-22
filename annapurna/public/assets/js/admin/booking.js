(function () {
  if (window.Admin.blocked) return;
  const { DB, Rules, STATUS, D, rupiah } = Ann;
  const { $, $$, esc, asset, url, param, toast, modal, confirmBox, pill, downloadCSV, bindExport, validate, fileToDataURL } = UI;
  Admin.init('booking', 'Transaksi Rental');
  /* Pesanan yang belum dibayar tidak tampil di admin (lihat DB.hiddenFromStaff), jadi tab "Menunggu Bayar" tidak diperlukan */
  const TABS = [['semua', 'Semua'], ['menunggu_konfirmasi', 'Menunggu Konfirmasi'], ['dikonfirmasi', 'Dikonfirmasi'], ['disewa', 'Sedang Disewa'], ['selesai', 'Selesai'], ['dibatalkan', 'Dibatalkan']];
  let tab = param('tab') || 'semua';
  /* Terlambat dikembalikan (denda berjalan) — ditampilkan di tabel terpisah di atas, tidak ikut tabel utama */
  const isLate = (b) => b.status === 'disewa' && UI.billOf(b).late > 0;
  /* Keterlambatan tidak ditampilkan dobel di sini: rinciannya ada di Barang Keluar & Kembali dan Dashboard.
     Cukup satu baris petunjuk; booking terlambat tetap muncul di tabel (tab Sedang Disewa) dengan tombol Tagih denda. */
  function drawLate() {
    const L = DB.staffBookings().filter(isLate);
    if (!L.length) { $('#lateBox').innerHTML = ''; return; }
    const tot = L.reduce((a, b) => a + (UI.billOf(b).fine || 0), 0);
    $('#lateBox').innerHTML = `<div class="late-line"><i class="fa-solid fa-triangle-exclamation"></i><span><b>${L.length} sewa terlambat</b> · denda berjalan ${rupiah(tot)}</span><a class="link" href="${UI.url('admin/pengembalian')}">Tagih di Barang Keluar &amp; Kembali <i class="fa-solid fa-arrow-right"></i></a></div>`;
  }
  /* Ringkasan layanan antar / jasa tenda untuk satu baris: jenis, jadwal, dan status ongkir & pembayaran layanan */
  const sd = (iso) => D.fmtDate(iso).replace(/ \d{4}$/, '');
  function svcCell(b) {
    if (!Ann.Svc.has(b)) return '';
    const S = Ann.Svc, d = b.deliv || {}, bl = S.bill(b);
    const out = S.delivers(b) ? `${S.outLabel(b) === 'Antar' ? 'Antar' : 'Pasang'} ${sd(d.date || b.start)}${d.time ? ' ' + S.fmtT(d.time) : ''}` : '';
    const back = S.returnMode(b) === 'jemput' ? `${S.isTent(b) ? 'Bongkar' : 'Jemput'} ${sd(d.backDate || b.end)}${d.backTime ? ' ' + S.fmtT(d.backTime) : ''}` : '';
    const live = !['selesai', 'dibatalkan'].includes(b.status);
    const st = b.status === 'dibatalkan' ? '' : !bl.ongkirSet ? '<span class="sv-b warn"><i class="fa-solid fa-hourglass-half"></i> Ongkir belum disepakati</span>'
      : bl.due > 0 ? `<span class="sv-b bad"><i class="fa-solid fa-circle-exclamation"></i> Belum dibayar ${rupiah(bl.due)}</span>`
      : '<span class="sv-b ok"><i class="fa-solid fa-circle-check"></i> Layanan lunas</span>';
    return `<div class="sv-cell"><div class="sv-top"><span class="sv-k"><i class="fa-solid ${S.icon(b)}"></i> ${esc(S.short(b))}${S.isTent(b) && d.tents ? ' · ' + d.tents + ' tenda' : ''}</span>${bl.ongkirSet ? `<span class="sv-o">ongkir ${rupiah(bl.ongkir)}</span>` : ''}</div>
      ${out || back ? `<small class="sv-when">${[out, back].filter(Boolean).join(' → ')}</small>` : ''}${d.courier ? `<small class="sv-who">Pengantar: <b>${esc(d.courier)}</b></small>` : ''}${st}
      ${live ? (() => { /* Satu tombol, labelnya sesuai yang belum diisi */ const lbl = !bl.ongkirSet ? ['fa-calculator', 'Isi ongkir', 'btn-primary'] : !d.courier ? ['fa-motorcycle', 'Atur pengantar', 'btn-primary'] : ['fa-pen', 'Ubah pengantaran', 'btn-light'];
        /* Baru diverifikasi pembayarannya & butuh ongkir: sorot (pulse) supaya staff tidak lupa mengisi */
        const flagged = !bl.ongkirSet && Admin.ongkirFlag && Admin.ongkirFlag.has(b.id);
        return `<button type="button" class="btn ${lbl[2]} btn-xs${flagged ? ' unsaved-hl' : ''}" data-act="svcpay" data-id="${b.id}" style="justify-self:start"><i class="fa-solid ${lbl[0]}"></i> ${lbl[1]}</button>`; })() : ''}</div>`;
  }
  /* Kolom pembayaran: sewa (total, DP, sisa) + layanan bila ada */
  function payCell(b) {
    if (b.status === 'dibatalkan') return `<div class="kv"><span>Total</span><b>${rupiah(b.total)}</b></div><small>Dibatalkan</small>`;
    const S = Ann.Svc; const sisa = Admin.sisa(b);
    let h = `<div class="kv"><span>Total sewa</span><b>${rupiah(b.total)}</b></div><div class="kv"><span>${b.paymentOption === 'full' ? 'Dibayar di muka' : 'DP'}</span><span>${rupiah(b.dp)}</span></div><div class="kv ${sisa ? 'due' : ''}"><b>Sisa Bayar</b><b>${sisa ? rupiah(sisa) : 'Lunas'}</b></div>`;
    if (S.has(b)) { const bl = S.bill(b); h += `<div class="kv lay"><span>Layanan</span><span>${rupiah(bl.total)}${bl.ongkirSet ? '' : ' + ongkir'}</span></div>`; }
    return h;
  }
  function list() {
    const q = $('#q').value.trim().toLowerCase(), f = $('#from').value, t = $('#to').value;
    return DB.staffBookings().filter((b) => (tab === 'semua' || b.status === tab)
      && (!q || [b.id, NO(b), b.customer.name, b.customer.phone, b.idName, Admin.itemsText(b)].join(' ').toLowerCase().includes(q))
      && (!f || b.start >= f) && (!t || b.start <= t))
      /* DP belum dicek padahal tanggal ambil hari ini / lewat: paling atas */
      .sort((a, b) => (!!Admin.dpLate(b) - !!Admin.dpLate(a)) || String(b.createdAt).localeCompare(a.createdAt));
  }
  function draw() {
    const all = DB.staffBookings();
    $('#tabs').innerHTML = TABS.map(([k, l]) => `<button class="tab ${k === tab ? 'active' : ''}" data-tab="${k}">${l} <span class="cnt">${k === 'semua' ? all.length : all.filter((b) => b.status === k).length}</span></button>`).join('');
    drawLate();
    const L = list();
    $('#rows').innerHTML = L.length ? L.map((b) => {
      const acts = Admin.bookingActions(b).slice(0, 1);
      const late = b.status === 'disewa' && b.end < D.today(); const due = b.status === 'disewa' && b.end <= D.today();
      const mates = Admin.groupMates(b); const dpk = Admin.dpLate(b);
      return `<tr${dpk ? ' class="row-dp-late"' : ''}>
        <td class="bk-who"><strong>${NO(b)}</strong><span>${esc(b.customer.name)}</span><small>${esc(b.customer.phone)}<br>dibuat ${D.fmtDate(b.createdAt)}</small></td>
        <td style="min-width:220px;max-width:280px"><span class="bk-items">${esc(Admin.itemsText(b))}</span>${svcCell(b)}${(b.changes || []).some((c) => c.status === 'menunggu') ? '<small style="color:#9a6508"><i class="fa-solid fa-arrows-rotate"></i> Ada permintaan ganti</small>' : ''}${b.group ? `<small class="grp-tag"><i class="fa-solid fa-link"></i> Pesanan gabungan${mates.length ? ' · ' + mates.map((x) => x.id).join(', ') : ''}</small>` : ''}</td>
        <td>${D.fmtRange(b.start, b.end)}<small>${b.days} malam${late ? ' · <span style="color:var(--red);font-weight:700">terlambat</span>' : ''}</small></td>
        <td class="bk-pay">${payCell(b)}</td>
        <td class="bk-st">${pill('rental', b.status)}${dpk ? `<span class="pill red plain" title="Bukti DP belum dicek padahal tanggal ambil ${dpk === 'late' ? 'sudah lewat' : 'hari ini'}"><i class="fa-solid fa-triangle-exclamation"></i> DP belum dicek · ${dpk === 'late' ? 'lewat tgl ambil' : 'diambil hari ini'}</span>` : ''}${b.status === 'selesai' && Admin.sisa(b) > 0 ? `<span class="pill red plain" title="${esc((b.piutang && b.piutang.note) || 'Sisa pembayaran belum diterima')}"><i class="fa-solid fa-hand-holding-dollar"></i> Piutang ${rupiah(Admin.sisa(b))}</span>` : b.status === 'disewa' && b.settleLater && Admin.sisa(b) > 0 ? `<span class="pill amber plain"><i class="fa-regular fa-clock"></i> Lunas saat kembali</span>` : (b.status === 'dikonfirmasi' && b.paymentStatus === 'lunas') ? `<span class="pill green plain" title="Pembayaran sudah lunas (full payment), tinggal menunggu barang diambil"><i class="fa-solid fa-circle-check"></i> Sudah Lunas – Tinggal Ambil</span>` : UI.paymentPill(b)}</td>
        <td><div class="acts">${due ? `<button class="btn btn-wa btn-xs" data-remind="${b.id}" title="${late ? 'Kirim nota + denda ke customer' : 'Ingatkan pengembalian hari ini'}"><i class="fa-brands fa-whatsapp"></i> ${late ? 'Tagih denda' : 'Ingatkan'}</button>` : ''}${acts.map(([k, ic, l, c]) => { const lock = k === 'pickup' && Admin.ongkirMissing(b); return `<button class="btn ${c} btn-xs" data-act="${k}" data-id="${b.id}" ${lock ? 'disabled' : ''} title="${lock ? 'Isi ongkir dulu sebelum barang bisa dicatat keluar' : l}"><i class="fa-solid ${ic}"></i> ${l}</button>`; }).join('')}<button class="btn btn-light btn-xs" data-act="detail" data-id="${b.id}">Detail</button></div></td></tr>`;
    }).join('') : `<tr><td colspan="6"><div class="empty-state" style="padding:28px"><div class="ic"><i class="fa-regular fa-calendar"></i></div><h3>Tidak ada booking</h3><p>Coba ubah filter atau kata kunci pencarian.</p></div></td></tr>`;
    $('#count').textContent = `Menampilkan ${L.length} booking.`;
  }
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (b) { tab = b.dataset.tab; draw(); } });
  ['#q', '#from', '#to'].forEach((s) => $(s).addEventListener('input', draw));
  $('#reset').addEventListener('click', () => { $('#q').value = $('#from').value = $('#to').value = ''; tab = 'semua'; draw(); });
  $('#lateBox').addEventListener('click', (e) => { const w = e.target.closest('[data-remind]'); if (w) { Admin.remindCustomer(DB.booking(w.dataset.remind)).then(draw); return; } const d = e.target.closest('[data-detail]'); if (d) Admin.bookingModal(d.dataset.detail, draw); });
  $('#rows').addEventListener('click', (e) => { const w = e.target.closest('[data-remind]'); if (w) { Admin.remindCustomer(DB.booking(w.dataset.remind)).then(draw); return; } const b = e.target.closest('[data-act]'); if (b) Admin.runBooking(b.dataset.act, b.dataset.id, draw); });
  bindExport($('#exp'), () => { const L = list(); const f = $('#from').value, t = $('#to').value;
    return { filename: `transaksi-rental-${D.today()}`, title: 'Data Transaksi Rental', subtitle: `Status: ${TABS.find((x) => x[0] === tab)[1]}${f || t ? ` · Tanggal ambil ${f ? D.fmtDate(f, true) : '…'} – ${t ? D.fmtDate(t, true) : '…'}` : ''}`,
      summary: [['Jumlah booking', String(L.length)], ['Nilai sewa', L.filter((b) => b.status !== 'dibatalkan').reduce((a, b) => a + b.total, 0)], ['Sudah dibayar', L.reduce((a, b) => a + Rules.paidTotal(b), 0)]],
      columns: [{ header: 'No. Booking' }, { header: 'Tgl Booking' }, { header: 'Customer' }, { header: 'Telepon' }, { header: 'Barang', width: 40 }, { header: 'Periode Sewa' }, { header: 'Hari', type: 'number' }, { header: 'Total', type: 'money' }, { header: 'DP', type: 'money' }, { header: 'Dibayar', type: 'money' }, { header: 'Status' }, { header: 'Pembayaran' }],
      rows: L.map((b) => [NO(b), D.fmtDate(b.createdAt), b.customer.name, b.customer.phone, Admin.itemsText(b), D.fmtRange(b.start, b.end), b.days, b.total, b.dp, Rules.paidTotal(b), STATUS.rental[b.status].label, STATUS.payment[b.paymentStatus].label]),
      foot: ['Total', '', '', '', '', '', L.reduce((a, b) => a + b.days, 0), L.reduce((a, b) => a + b.total, 0), L.reduce((a, b) => a + b.dp, 0), L.reduce((a, b) => a + Rules.paidTotal(b), 0), '', ''] }; });
  /* Tampilkan data tersimpan dulu (cepat), lalu ambil data terbaru dari database dan gambar ulang */
  draw();
  $('#count').textContent = 'Memuat data booking dari server…';
  Admin.syncOrders().then((ok) => {
    draw();
    if (!ok) toast('Data booking dari server gagal dimuat. Yang tampil adalah data tersimpan di perangkat ini.', 'err');
    if (param('id')) Admin.bookingModal(param('id'), draw);
  });
  /* Pesanan baru / perubahan dari perangkat lain (pengecekan otomatis tiap ±20 detik): daftar digambar ulang tanpa pindah halaman */
  document.addEventListener('ann:orders', () => { drawLate(); draw(); });
})();

