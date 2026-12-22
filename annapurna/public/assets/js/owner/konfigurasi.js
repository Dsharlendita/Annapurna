(function () {
  if (window.Admin.blocked) return;
  const { DB, D, rupiah, Svc } = Ann;
  const { $, $$, esc, asset, param, toast, modal, confirmBox, validate, fileToDataURL } = UI;
  Admin.init('owner-konfigurasi', 'Konfigurasi Sistem');

  const SECTIONS = [
    ['kategori', 'fa-folder-tree', 'Kategori Barang', 'Kelompok barang di katalog dan form barang.'],
    ['atribut', 'fa-ruler-combined', 'Atribut & Varian', 'Varian yang dipakai barang (otomatis), daftar saran, dan atribut info.'],
    ['status', 'fa-toggle-on', 'Kualitas Barang', 'Pilihan kualitas (Sangat Baik, Baik, …).'],
    ['label', 'fa-tags', 'Label Produk', 'Label yang ditampilkan di kartu produk (Baru, Premium, …).'],
    ['rental', 'fa-calendar-check', 'Aturan Rental', 'DP, aturan durasi & harga paket, jam batas pengembalian.'],
    ['hero', 'fa-images', 'Gambar Hero', 'Banner bergeser paling atas di beranda: gambar, teks, dan tujuan klik.'],
    ['beranda', 'fa-fire', 'Tampilan Beranda', 'Pratinjau Produk Terlaris & tata cara sewa/beli.'],
    ['nota', 'fa-receipt', 'Nota & Struk', 'Ukuran kertas, kop & bagian bawah struk rental, pembelian, laundry.'],
    ['ketentuan', 'fa-file-contract', 'Halaman Ketentuan', 'Semua isi halaman Ketentuan di website: sewa, pembayaran, pembatalan, tektok, laundry, antar & kirim.'],
    ['pesan', 'fa-comment-dots', 'Template Pesan WhatsApp', 'Pesan otomatis ke customer: invoice, nota sewa, pengingat, laundry.'],
    ['asisten', 'fa-comments', 'Asisten Trip (Tanya jawab AI)', 'Topik & jawaban yang dipakai chatbot AI, data toko yang boleh dipakai, pertanyaan belum terjawab.'],
    ['layanan', 'fa-jug-detergent', 'Laundry & Jasa Tenda', 'Harga laundry, estimasi selesai, ketentuan struk, tarif jasa tenda.'],
    ['batal', 'fa-rotate-left', 'Pembatalan & Refund', 'Batas H- dan persentase DP yang dikembalikan.'],
    ['denda', 'fa-gavel', 'Aturan Denda', 'Denda keterlambatan & kerusakan.'],
    ['stok', 'fa-soap', 'Perawatan & Stok', 'Wajib cuci, perawatan berkala, stok minimum.'],
    ['keuangan', 'fa-wallet', 'Keuangan & Ongkir', 'Pencatatan ongkir & jenis pemasukan/pengeluaran manual.'],
    ['form', 'fa-list-check', 'Form & Field Staff', 'Isian wajib saat barang keluar & kembali.'],
    ['sop', 'fa-clipboard-list', 'SOP & Peraturan Staff', 'Standar kerja yang dibaca staff.'],
  ];
  /* 16 bagian dikelompokkan jadi 5 menu; tiap bagian jadi tab di dalam kelompoknya. Isi & penyimpanan tiap bagian tidak berubah,
     tautan lama ?s=<bagian> tetap berlaku. */
  const GROUPS = [
    ['barang', 'fa-boxes-stacked', 'Barang', 'Kategori, atribut & varian, kualitas, label, perawatan & stok.', ['kategori', 'atribut', 'status', 'label', 'stok']],
    ['sewa', 'fa-calendar-check', 'Sewa & pembayaran', 'Aturan rental, denda, pembatalan & refund, laundry & jasa tenda, keuangan & ongkir.', ['rental', 'denda', 'batal', 'layanan', 'keuangan']],
    ['tampilan', 'fa-display', 'Tampilan & dokumen', 'Gambar hero & beranda, nota & struk, halaman ketentuan.', ['hero', 'beranda', 'nota', 'ketentuan']],
    ['komunikasi', 'fa-comment-dots', 'Komunikasi', 'Template pesan WhatsApp & Asisten Trip (AI).', ['pesan', 'asisten']],
    ['staff', 'fa-user-gear', 'Staff', 'Form & field staff, SOP & peraturan.', ['form', 'sop']],
  ];
  const groupOf = (k) => GROUPS.find((g) => g[4].includes(k)) || GROUPS[0];
  let cur = param('s') && SECTIONS.some((x) => x[0] === param('s')) ? param('s') : 'atribut';
  /* Halaman penuh (bukan popup): peringatkan bila keluar/kembali saat ada perubahan di bagian konfigurasi yang
     sedang dibuka belum disimpan. #cfgMain diisi ulang total setiap pindah bagian (lihat go()), jadi satu guard
     di kontainer ini sudah menjangkau form apa pun yang sedang ditampilkan. */
  const guard = UI.unsavedGuard($('#cfgMain'));
  $('#cfgMain').addEventListener('submit', () => guard.markClean());
  const S = () => DB.settings();
  let ntKind = ''; /* tab template struk yang terakhir dibuka (tetap setelah simpan) */
  const TYPE_LABEL = { pilihan: 'Pilihan', teks: 'Teks bebas', angka: 'Angka' };
  const CTX = { umum: 'Umum', barang_keluar: 'Barang keluar', pengembalian: 'Pengembalian', pembatalan: 'Pembatalan & refund', penjualan: 'Penjualan' };
  const TONES = [['green', 'Hijau'], ['blue', 'Biru'], ['amber', 'Kuning'], ['red', 'Merah'], ['gray', 'Abu-abu']];
  const MODES = [['wajib', 'Wajib'], ['opsional', 'Opsional'], ['sembunyi', 'Sembunyikan']];
  const lines = (v) => String(v || '').split(/\n|,/).map((x) => x.trim()).filter(Boolean);
  const catName = (id) => (DB.categories(true).find((c) => c.id === id) || { name: id }).name;
  const productsRaw = () => DB.get('products');
  /* Apakah barang memakai atribut ini? Varian bisa 2 sumbu (mis. Ukuran × Warna: attrId & attrId2); varian lama hanya
     menyimpan nama (label / label2) tanpa id; atribut biasa ada di p.attrs. Dulu hanya attrId yang dihitung → Warna "0 barang". */
  const usesAttr = (p, a) => { const v = p.variant || {}; const nm = String(a.name || '').toLowerCase();
    return v.attrId === a.id || v.attrId2 === a.id || (!v.attrId && v.label && String(v.label).toLowerCase() === nm) || (!v.attrId2 && v.label2 && String(v.label2).toLowerCase() === nm) || !!(p.attrs && p.attrs[a.id]); };
  /* Tombol Hapus (merah): hanya untuk data yang tidak dipakai barang mana pun; yang dipakai cukup dinonaktifkan */
  const DEL_BTN = (k, id, title) => `<button class="btn btn-light btn-xs" data-${k}="${esc(id)}" style="color:#b42318" title="${esc(title)}"><i class="fa-solid fa-trash-can"></i> Hapus</button>`;
  const head = (t, sub, btn) => `<div class="cfg-head"><div><h2>${t}</h2><p>${sub}</p></div>${btn || ''}</div>`;
  const listEditor = (id, arr, ph) => `<div class="line-list" id="${id}">${arr.map((t) => lineRow(t, ph)).join('')}</div><button type="button" class="btn btn-light btn-sm" data-addline="${id}" data-ph="${esc(ph || '')}"><i class="fa-solid fa-plus"></i> Tambah poin</button>`;
  const lineRow = (t, ph) => `<div class="line-row"><textarea class="textarea" rows="2" placeholder="${esc(ph || '')}">${esc(t)}</textarea><button type="button" class="btn btn-light btn-xs" data-rmline title="Keluarkan poin"><i class="fa-solid fa-xmark"></i></button></div>`;
  const readLines = (id) => $$(`#${id} textarea`).map((t) => t.value.trim()).filter(Boolean);
  const saveBar = (id) => `<div class="cfg-save"><button class="btn btn-primary" id="${id}"><i class="fa-solid fa-floppy-disk"></i> Simpan perubahan</button><span class="muted">Perubahan langsung berlaku untuk staff dan website, serta tercatat di histori.</span></div>`;

  function nav() {
    const g0 = groupOf(cur);
    $('#cfgNav').innerHTML = GROUPS.map(([g, ic, t, d, keys]) => `<button class="${g === g0[0] ? 'on' : ''}" data-s="${g === g0[0] ? cur : keys[0]}"><i class="fa-solid ${ic}"></i><span><b>${t}</b><small>${d}</small></span></button>`).join('');
    $('#cfgTabs').innerHTML = g0[4].map((k) => { const sc = SECTIONS.find((x) => x[0] === k); return `<button type="button" role="tab" aria-selected="${k === cur}" class="${k === cur ? 'on' : ''}" data-s="${k}"><i class="fa-solid ${sc[1]}"></i> ${sc[2]}</button>`; }).join('');
  }
  function go(k) { const mn = $('#cfgMain'); mn.onclick = mn.oninput = mn.onchange = null; cur = k; history.replaceState(null, '', '?s=' + k); nav(); R[k](); guard.markClean(); window.scrollTo({ top: 0, behavior: 'smooth' }); }

  /* ---------- Alasan & besaran diskon (Kasir, Catat barang keluar/kembali, Detail booking) ---------- */
  function drawDisc() {
    const box = $('#discPanel'); if (!box) return;
    const L = DB.discReasons().map((r) => Object.assign({}, r));
    const row = (r, i) => `<div class="disc-row"><input class="input" data-dn="${i}" value="${esc(r.name)}" placeholder="Alasan, mis. Promo akhir pekan" maxlength="60" aria-label="Alasan diskon"><div class="disc-pct"><input class="input" data-dp="${i}" inputmode="numeric" value="${r.pct === '' ? '' : r.pct}" placeholder="—" aria-label="Besaran bawaan (%)"><span>%</span></div><button type="button" class="btn btn-light btn-xs" data-drm="${i}" title="Hapus alasan"><i class="fa-solid fa-xmark"></i></button></div>`;
    const draw = () => { box.innerHTML = `<div class="panel-h"><h3><i class="fa-solid fa-tags"></i> Alasan &amp; besaran diskon</h3></div>
      <p class="muted" style="font-size:13px;margin:-4px 0 12px">Pilihan alasan saat staff memberi diskon di <b>Kasir</b>, <b>Catat barang keluar / kembali</b>, dan <b>Detail booking</b>. Besaran bawaan langsung terisi saat alasan dipilih, tapi staff tetap bisa mengubahnya (Rp atau %). Kosongkan besaran bila diisi staff sendiri. Pilihan <b>Lainnya…</b> (ketik alasan) selalu tersedia.</p>
      <div class="disc-head"><span>Alasan</span><span>Besaran bawaan</span><span></span></div><div id="discRows">${L.map(row).join('')}</div>
      <div class="tpl-acts" style="margin-top:10px"><button type="button" class="btn btn-light btn-sm" id="discAdd"><i class="fa-solid fa-plus"></i> Tambah alasan</button><button type="button" class="btn btn-primary btn-sm" id="discSave"><i class="fa-solid fa-floppy-disk"></i> Simpan alasan diskon</button></div>`; };
    draw();
    box.oninput = (e) => { const n = e.target.dataset.dn, p = e.target.dataset.dp; if (n != null) L[n].name = e.target.value; if (p != null) L[p].pct = e.target.value.replace(/[^\d]/g, ''); };
    box.onclick = (e) => {
      const rm = e.target.closest('[data-drm]'); if (rm) { L.splice(+rm.dataset.drm, 1); draw(); return; }
      if (e.target.closest('#discAdd')) { L.push({ name: '', pct: '' }); draw(); box.querySelector(`[data-dn="${L.length - 1}"]`).focus(); return; }
      if (e.target.closest('#discSave')) {
        const next = L.map((r) => ({ name: String(r.name || '').trim().replace(/\s+/g, ' '), pct: r.pct === '' || r.pct == null ? '' : Math.min(100, Math.max(0, +r.pct || 0)) })).filter((r) => r.name);
        if (!next.length) { toast('Isi minimal satu alasan diskon.', 'err'); return; }
        const dup = next.find((r, i) => next.findIndex((x) => x.name.toLowerCase() === r.name.toLowerCase()) !== i); if (dup) { toast(`Alasan "${dup.name}" tertulis dua kali.`, 'err'); return; }
        const old = DB.discReasons(); const txt = (A) => A.map((r) => `${r.name}${r.pct !== '' ? ' ' + r.pct + '%' : ''}`).join(', ');
        if (txt(old) === txt(next)) { toast('Tidak ada perubahan.'); return; }
        DB.saveConfig('discReasons', next, 'Mengubah alasan & besaran diskon', [{ field: 'Alasan diskon', from: txt(old), to: txt(next) }]); toast('Alasan diskon disimpan. Langsung berlaku di kasir & pelunasan.'); drawDisc();
      }
    };
  }
  /* ---------- Aturan durasi sewa (ketentuan mitra, bisa diubah Owner) ---------- */
  function drawDur() {
    const box = $('#durPanel'); if (!box) return;
    const Rr = Ann.Rules.durRules(); const mode = S().durMode || 'aturan';
    const rentP = DB.products().filter((p) => (+p.rent || 0) > 0 && +p.rent3 > 0 && +p.rent5 > 0 && p.active !== false);
    let pid = (rentP.find((p) => p.id === 'fw-low') || rentP[0] || {}).id;
    const txt = (a) => a.join(' + ');
    const parse = (v) => String(v).replace(/\s+/g, '').split('+').filter(Boolean).map(Number);
    const name = { 1: '1 malam', 3: 'Paket 3 (Perkegiatan)', 5: 'Paket 5 (Ekspedisi)' };
    box.innerHTML = `<div class="panel-h"><h3><i class="fa-solid fa-calendar-days"></i> Aturan durasi sewa &amp; harga paket</h3></div>
      <p class="muted" style="font-size:13px;margin:-4px 0 12px">Menentukan paket yang dipakai untuk setiap lama sewa. Isi dengan angka paket: <b>1</b> = per malam, <b>3</b> = paket 3 hari, <b>5</b> = paket 5 hari, digabung dengan tanda <b>+</b> (mis. <code>5+3+1</code>). Batas pengembalian tetap sesuai tanggal yang dipilih customer. Perubahan berlaku untuk booking baru.</p>
      <div class="grid-2" style="max-width:720px"><div class="field"><label>Cara menghitung</label><select class="select" id="durMode"><option value="aturan" ${mode === 'aturan' ? 'selected' : ''}>Ikuti tabel aturan di bawah (ketentuan mitra)</option><option value="termurah" ${mode === 'termurah' ? 'selected' : ''}>Kombinasi tarif termurah (otomatis)</option></select></div>
      <div class="field"><label>Pratinjau harga dengan barang</label><select class="select" id="durP">${rentP.map((p) => `<option value="${p.id}" ${p.id === pid ? 'selected' : ''}>${esc(p.name)} (${rupiah(p.rent)} / ${rupiah(p.rent3)} / ${rupiah(p.rent5)})</option>`).join('')}</select></div></div>
      <div class="table-wrap" data-no-paginate><table class="table dur-tbl"><thead><tr><th>Lama sewa</th><th>Dihitung sebagai</th><th>Keterangan</th><th class="num">Harga contoh</th></tr></thead><tbody id="durRows"></tbody></table></div>
      <p class="muted" style="font-size:12.5px;margin:8px 0 12px" id="durMore"></p>
      <div class="tpl-acts"><button type="button" class="btn btn-primary btn-sm" id="durSave"><i class="fa-solid fa-floppy-disk"></i> Simpan aturan durasi</button><button type="button" class="btn btn-light btn-sm" id="durReset"><i class="fa-solid fa-rotate-left"></i> Kembalikan ke aturan mitra</button></div>`;
    const cur = {}; for (let n = 1; n <= 10; n++) cur[n] = Rr[n].slice();
    const price = (B) => { const p = DB.product(pid); if (!p) return 0; const k = { 1: p.rent, 3: p.rent3, 5: p.rent5 }; return B.reduce((a, x) => a + (+k[x] || 0), 0); };
    const rows = () => { $('#durRows').innerHTML = Array.from({ length: 10 }, (_, i) => i + 1).map((n) => { const B = cur[n]; const sum = B.reduce((a, x) => a + x, 0); const bad = !B.length || sum < n;
      return `<tr class="${bad ? 'bad' : ''}"><td><b>${n} hari</b></td><td><input class="input sm" data-dur="${n}" value="${txt(B)}" style="max-width:130px" aria-label="Aturan ${n} hari"></td><td><small class="${bad ? 'err-t' : 'muted'}">${bad ? `Total paket (${sum} hari) kurang dari ${n} hari` : B.map((x) => name[x]).join(' + ')}${!bad && sum > n ? ` · dibulatkan ke ${sum} hari` : ''}</small></td><td class="num">${bad ? '—' : rupiah(price(B))}</td></tr>`; }).join('');
      const ex = [11, 12, 14, 15].map((n) => `${n} hari = ${txt(Ann.Rules.durBlocks(n, cur))}`).join(' · ');
      $('#durMore').innerHTML = `<i class="fa-solid fa-circle-info"></i> Lebih dari 10 hari: paket 5 + aturan sisa harinya. Contoh: ${ex}.`;
      $('#durRows').closest('table').style.opacity = $('#durMode').value === 'aturan' ? 1 : 0.45; };
    rows();
    box.oninput = (e) => { const n = e.target.dataset.dur; if (!n) return; const B = parse(e.target.value); if (B.every((x) => [1, 3, 5].includes(x))) { cur[n] = B; const pos = e.target.selectionStart; rows(); const el = box.querySelector(`[data-dur="${n}"]`); el.focus(); el.setSelectionRange(pos, pos); } };
    box.onchange = (e) => { if (e.target.id === 'durP') { pid = e.target.value; rows(); } if (e.target.id === 'durMode') rows(); };
    $('#durReset').onclick = () => { for (let n = 1; n <= 10; n++) cur[n] = Ann.Rules.DUR_DEFAULT[n].slice(); $('#durMode').value = 'aturan'; rows(); toast('Aturan dikembalikan ke ketentuan mitra. Tekan Simpan untuk menerapkan.'); };
    $('#durSave').onclick = () => {
      for (let n = 1; n <= 10; n++) { const v = box.querySelector(`[data-dur="${n}"]`).value; const B = parse(v); if (!B.length || !B.every((x) => [1, 3, 5].includes(x)) || B.reduce((a, x) => a + x, 0) < n) { toast(`Aturan ${n} hari belum benar. Pakai angka 1, 3, 5 dengan tanda +, totalnya minimal ${n}.`, 'err'); box.querySelector(`[data-dur="${n}"]`).focus(); return; } cur[n] = B; }
      const old = Ann.Rules.durRules(); const oldMode = S().durMode || 'aturan'; const mode2 = $('#durMode').value;
      const ch = []; for (let n = 1; n <= 10; n++) if (txt(old[n]) !== txt(cur[n])) ch.push({ field: `${n} hari`, from: txt(old[n]), to: txt(cur[n]) });
      if (oldMode !== mode2) ch.push({ field: 'Cara menghitung', from: oldMode, to: mode2 });
      if (!ch.length) { toast('Tidak ada perubahan.'); return; }
      const chR = ch.filter((c) => c.field !== 'Cara menghitung'); if (chR.length) DB.saveConfig('durRules', cur, 'Mengubah aturan durasi sewa', chR); if (oldMode !== mode2) DB.saveConfig('durMode', mode2, 'Mengubah cara menghitung durasi sewa', ch.filter((c) => c.field === 'Cara menghitung'));
      toast('Aturan durasi disimpan. Berlaku untuk booking baru.'); drawDur();
    };
  }
  const R = {
    /* ---------- Halaman Ketentuan (navbar website): semua isi diatur di sini ---------- */
    ketentuan() {
      const st = S();
      const BL = [['rentalTerms', 'Ketentuan sewa', 'fa-file-lines', 'Contoh: Penyewa wajib menyerahkan KTP asli'], ['payTerms', 'Pembayaran', 'fa-wallet', 'Kode {dp} = persen DP, {jam_bayar} = batas jam bayar'], ['cancelPolicy', 'Kebijakan pembatalan', 'fa-rotate-left', 'Contoh: Pembatalan paling lambat H-2 …'],
        ['tektokTerms', 'Paket tektok', 'fa-person-hiking', 'Contoh: Paket tektok khusus sewa 1 malam'], ['laundryTerms', 'Laundry (juga dicetak di struk laundry)', 'fa-jug-detergent', 'Contoh: Pengambilan wajib menunjukkan nota'], ['shipTerms', 'Antar & kirim barang', 'fa-truck-fast', 'Contoh: Barang beli dikirim via ekspedisi']];
      $('#cfgMain').innerHTML = head('Halaman Ketentuan', `Isi halaman <a class="link" href="${UI.url('ketentuan')}" target="_blank" rel="noopener">Ketentuan</a> di website. Tabel durasi & paket mengikuti <b>Aturan Rental</b>, rekening & QRIS mengikuti pengaturan toko.`)
        + BL.map(([k, t, ic, ph]) => `<div class="cfg-block"><h3><i class="fa-solid ${ic}"></i> ${t}</h3>${listEditor('kt_' + k, st[k] || [], ph)}</div>`).join('') + saveBar('saveKt');
      $('#saveKt').addEventListener('click', () => {
        const next = Object.assign({}, S()); BL.forEach(([k]) => { next[k] = readLines('kt_' + k); });
        const empty = BL.find(([k]) => !next[k].length); if (empty) { toast(`Bagian "${empty[1]}" minimal berisi 1 poin.`, 'err'); return; }
        cfgSave(next, 'Mengubah isi halaman Ketentuan', BL.map(([k, t]) => [k, t, (v) => `${(v || []).length} poin`]));
      });
    },
    /* ---------- Template pesan WhatsApp ----------
       Owner mengatur kalimat pesan otomatis. Kode {nama}, {no_nota}, … diganti data asli saat dikirim.
       Staff tetap bisa mengedit isi pesan di jendela kirim sebelum WhatsApp dibuka. */
    pesan() {
      const saved = Object.assign({}, S().waTemplates || {}); const cur = {}; DB.WA_TPL.forEach((t) => { cur[t.key] = typeof saved[t.key] === 'string' && saved[t.key].trim() ? saved[t.key] : t.def; });
      const openKey = param('t') || '';
      const SAMPLE = { nama: 'Dimas Saputra', nama_depan: 'Dimas', no_nota: 'RNTL/019/X/2026', tanggal: D.fmtDate(D.today(), true), total: rupiah(185000), dibayar: rupiah(92500), sisa: rupiah(92500), metode: 'Tunai',
        rincian: '• 1× Tenda Kapasitas 4 (Double Layer) — Rp 40.000\n• 1× Sleeping Bag — Rp 10.000\nTotal sewa: Rp 50.000 · Sudah dibayar: Rp 25.000 · Sisa: Rp 25.000',
        link_nota: 'https://annapurna.id/invoice?id=…', pengiriman: 'Diantar ke: Kost Lestari, Jl. Kampus', tgl_sewa: '20–21 Okt 2026', tgl_ambil: '20 Oktober 2026', tgl_kembali: '21 Oktober 2026', jam_kembali: String(S().returnTime || '22:00').replace(':', '.'),
        lama: '1 malam', status: 'Booking Dikonfirmasi · DP Lunas', terlambat: 2, denda: rupiah(80000), total_bayar: rupiah(105000), estimasi: 'Kamis, 24 Oktober 2026' };
      const prev = (k) => DB.waFill(cur[k], Object.assign({}, SAMPLE, k.startsWith('ld_') ? { no_nota: 'DRY/004/X/2026', rincian: '*NOTA LAUNDRY DRY/004/X/2026*\nTanggal terima: 21 Oktober 2026\n• 1× Tenda 2P Double Layer = Rp 30.000\n• 1× Sarung tangan = Rp 5.000\n*Total: Rp 35.000*\nDibayar saat pengambilan: Rp 35.000' } : k.startsWith('sale') || k === 'kasir_sale' ? { no_nota: 'ODR/008/X/2026', rincian: '• 1× Kursi Camping = Rp 185.000\nOngkir antar: Rp 20.000\n*Total: Rp 205.000* · Dibayar: Rp 205.000 · LUNAS' } : {}));
      const waHtml = (t) => esc(t).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/(^|\s)_([^_\n]+)_/g, '$1<i>$2</i>');
      const groups = [...new Set(DB.WA_TPL.map((t) => t.group))];
      const ICON = { Penjualan: 'fa-bag-shopping', Rental: 'fa-campground', Laundry: 'fa-jug-detergent', Staff: 'fa-user-gear' };
      const card = (t) => { const changed = cur[t.key] !== t.def;
        return `<details class="tpl-card" data-tc="${t.key}" ${openKey === t.key ? 'open' : ''}><summary><span class="ic"><i class="fa-brands fa-whatsapp"></i></span><span class="t"><b>${esc(t.title)}</b><small>Dipakai di: ${esc(t.when)}</small></span>${changed ? '<span class="pill blue plain" data-chg>Diubah</span>' : '<span class="pill gray plain" data-chg>Bawaan</span>'}<i class="fa-solid fa-chevron-down muted"></i></summary>
          <div class="tpl-body"><div>
            <label class="muted" style="font-size:12.5px;font-weight:600">Isi template</label>
            <textarea class="textarea" data-tk="${t.key}" spellcheck="false">${esc(cur[t.key])}</textarea>
            <div class="tpl-vars">${[...new Set([...t.vars, 'nama_toko', 'alamat_toko', 'jam_buka'])].map((v) => `<button type="button" data-ins="${t.key}|${v}" title="${esc(DB.WA_VARS[v] || v)}">{${v}}</button>`).join('')}</div>
            <p class="muted" style="font-size:12px;margin:0 0 8px">Klik kode untuk menyisipkan di posisi kursor. <b>*teks*</b> = tebal, <b>_teks_</b> = miring di WhatsApp. Kode yang datanya kosong otomatis dihapus.</p>
            <div class="tpl-acts"><button type="button" class="btn btn-light btn-xs" data-tdef="${t.key}" ${changed ? '' : 'disabled'}><i class="fa-solid fa-rotate-left"></i> Kembalikan ke bawaan</button></div></div>
            <div class="tpl-prev"><h5>Pratinjau (data contoh)</h5><div class="tpl-bubble" data-tp="${t.key}">${waHtml(prev(t.key))}</div></div></div></details>`; };
      $('#cfgMain').innerHTML = head('Template Pesan WhatsApp', 'Atur kalimat pesan otomatis yang dikirim staff ke customer. Saat mengirim, staff tetap bisa mengedit pesan sebelum WhatsApp dibuka.')
        + groups.map((g) => `<div class="cfg-block"><h3><i class="fa-solid ${ICON[g] || 'fa-comment'}"></i> ${esc(g)}</h3><div class="tpl-list">${DB.WA_TPL.filter((t) => t.group === g).map(card).join('')}</div></div>`).join('')
        + `<div class="cfg-block"><h3><i class="fa-solid fa-code"></i> Arti kode</h3><div class="kv-grid">${Object.entries(DB.WA_VARS).map(([k, l]) => `<div class="kv"><span><code>{${k}}</code></span><span>${esc(l)}</span></div>`).join('')}</div></div>`
        + saveBar('saveTpl');
      const box = $('#cfgMain');
      const sync = (k) => { const b = box.querySelector(`[data-tp="${k}"]`); if (b) b.innerHTML = waHtml(prev(k)); const t = DB.WA_TPL.find((x) => x.key === k); const card0 = box.querySelector(`[data-tc="${k}"]`); const ch = cur[k] !== t.def;
        card0.querySelector('[data-chg]').outerHTML = ch ? '<span class="pill blue plain" data-chg>Diubah</span>' : '<span class="pill gray plain" data-chg>Bawaan</span>'; card0.querySelector('[data-tdef]').disabled = !ch; };
      box.oninput = (e) => { const k = e.target.dataset.tk; if (!k) return; cur[k] = e.target.value; sync(k); };
      box.onchange = null;
      box.onclick = (e) => {
        const ins = e.target.closest('[data-ins]'); if (ins) { const [k, v] = ins.dataset.ins.split('|'); const ta = box.querySelector(`[data-tk="${k}"]`); const s0 = ta.selectionStart ?? ta.value.length, e0 = ta.selectionEnd ?? s0;
          ta.value = ta.value.slice(0, s0) + `{${v}}` + ta.value.slice(e0); ta.focus(); ta.selectionStart = ta.selectionEnd = s0 + v.length + 2; cur[k] = ta.value; sync(k); return; }
        const df = e.target.closest('[data-tdef]'); if (df) { const k = df.dataset.tdef; const t = DB.WA_TPL.find((x) => x.key === k); cur[k] = t.def; box.querySelector(`[data-tk="${k}"]`).value = t.def; sync(k); return; }
        if (e.target.closest('#saveTpl')) {
          const empty = DB.WA_TPL.filter((t) => !String(cur[t.key] || '').trim()); if (empty.length) { toast(`Template "${empty[0].title}" masih kosong. Isi atau kembalikan ke bawaan.`, 'err'); return; }
          const next = {}; DB.WA_TPL.forEach((t) => { if (cur[t.key].trim() !== t.def.trim()) next[t.key] = cur[t.key]; });
          const ch = DB.WA_TPL.filter((t) => (saved[t.key] || '') !== (next[t.key] || '')).map((t) => ({ field: t.title, from: saved[t.key] ? 'versi Owner' : 'bawaan', to: next[t.key] ? 'versi Owner (diperbarui)' : 'bawaan' }));
          if (!ch.length) { toast('Tidak ada perubahan.'); return; }
          DB.saveConfig('waTemplates', next, 'Mengubah template pesan WhatsApp', ch); toast('Template pesan disimpan. Berlaku untuk semua staff.'); R.pesan();
        }
      };
      if (openKey) setTimeout(() => { const c = box.querySelector(`[data-tc="${openKey}"]`); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 200);
    },
    /* ---------- Asisten Trip: basis pengetahuan chatbot AI (topik + jawaban) ----------
       Chatbot memakai AI, bukan lagi aturan JIKA (kata kunci) – MAKA, jadi owner cukup menulis topik & jawabannya.
       Catatan transisi: kolom `keys` dari aturan lama TIDAK ditampilkan, tapi tetap ikut tersimpan apa adanya
       supaya Asisten Trip di website tetap jalan sampai chatbot AI di server siap. Topik baru tidak punya `keys`. */
    asisten() {
      let rules = DB.chatRules(); let sp = DB.chatSpecial(); let open = '';
      const grab = () => { $$('[data-ri]').forEach((el) => { const r = rules[+el.dataset.ri]; const k = el.dataset.k;
        if (k === 'active') r.active = el.checked; else r[k] = el.value; });
        $$('[data-sp]').forEach((el) => { sp[el.dataset.sp] = el.checked; }); };
      const preview = (r) => { const t = String(r.answer || '').replace(/\s+/g, ' ').trim(); return t ? (t.length > 80 ? t.slice(0, 80) + '…' : t) : (r.builtin ? 'Jawaban otomatis bawaan' : 'Belum ada jawaban'); };
      const card = (r, i) => `<details class="cb-rule ${r.active === false ? 'off' : ''}" data-card="${i}" ${open === String(i) ? 'open' : ''}>
          <summary><span class="cb-t"><b>${esc(r.title || 'Topik baru')}</b><small>${esc(preview(r))}</small></span>
            <span class="cb-tags">${r.builtin ? '<span class="pill gray plain">Bawaan</span>' : '<span class="pill blue plain">Buatan Owner</span>'}${r.active === false ? '<span class="pill red plain">Nonaktif</span>' : ''}</span></summary>
          <div class="cb-body">
            <div class="field"><label>Topik / pertanyaan</label><input class="input" data-ri="${i}" data-k="title" value="${esc(r.title || '')}" placeholder="Contoh: Sewa untuk rombongan sekolah"></div>
            <div class="field"><label>Jawaban</label><textarea class="input cb-ans" rows="4" data-ri="${i}" data-k="answer" placeholder="${r.builtin ? 'Kosongkan untuk memakai jawaban otomatis bawaan (selalu mengikuti pengaturan toko).' : 'Tulis jawaban/informasi untuk topik ini. **tebal**, baris diawali - menjadi daftar, dan isian seperti {jam_buka} terisi otomatis.'}">${esc(r.answer || '')}</textarea>
              ${r.builtin && !String(r.answer || '').trim() ? '<small class="muted">Memakai jawaban otomatis bawaan.</small>' : ''}</div>
            <div class="cb-row"><div class="field" style="margin:0"><label>Tombol di bawah jawaban</label><select class="select" data-ri="${i}" data-k="action">${DB.CHAT_ACTIONS.map(([v, l]) => `<option value="${v}" ${(r.action || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
              <label class="cb-sw"><input type="checkbox" data-ri="${i}" data-k="active" ${r.active === false ? '' : 'checked'}> Aktif</label>
              <span class="cb-acts">${r.builtin ? (String(r.answer || '').trim() ? `<button type="button" class="btn btn-light btn-xs" data-reset="${i}">Pakai jawaban bawaan</button>` : '') : `<button type="button" class="btn btn-light btn-xs" data-del="${i}"><i class="fa-solid fa-trash-can"></i> Hapus</button>`}</span></div>
          </div></details>`;
      /* Pertanyaan belum terjawab dari SEMUA customer (server). Sebelum termuat / bila gagal: catatan di perangkat ini. */
      let srvMiss = null;
      const missList = () => srvMiss || DB.chatMisses();
      if (window.Api) Api.get('api/owner/chat/misses', { redirectOn401: false }).then((r) => {
        if (!r || !r.ok || !Array.isArray(r.data)) return;
        srvMiss = r.data.map((m) => ({ key: m.question_norm, text: m.question_text, count: m.count, last: m.last_at }));
        if (document.body.contains($('#saveCb'))) { grab(); draw(); }
      });
      const draw = () => {
        const miss = missList();
        $('#cfgMain').innerHTML = head('Asisten Trip – Tanya jawab AI', 'Asisten Trip memakai <b>chatbot AI</b> yang memahami pertanyaan customer dengan bahasa sehari-hari. Tulis topik dan jawabannya di sini sebagai bahan pengetahuan chatbot. Fitur Rencanakan trip (sistem rekomendasi) tidak diatur di sini.')
          + `<div class="cfg-block"><h3><i class="fa-solid fa-book-open"></i> Topik &amp; jawaban <small class="muted" style="font-weight:500">${rules.filter((r) => r.active !== false).length} aktif dari ${rules.length}</small></h3>
              <p class="muted" style="font-size:12.5px;margin:-6px 0 10px">Chatbot menjawab berdasarkan topik yang aktif. Bila pertanyaan di luar semua topik, customer diarahkan ke admin dan pertanyaannya dicatat di "Pertanyaan belum terjawab".</p>
              <div class="cb-list">${rules.map(card).join('')}</div>
              <button type="button" class="btn btn-light btn-sm" id="cbAdd"><i class="fa-solid fa-plus"></i> Tambah topik</button>
              <div class="cb-ph"><b>Isian otomatis untuk jawaban</b> (klik untuk menyisipkan): ${DB.CHAT_PH.map(([k, l]) => `<button type="button" class="chip" data-ph="${k}" title="${esc(l)}">${k}</button>`).join(' ')}</div></div>
            <div class="cfg-block"><h3><i class="fa-solid fa-database"></i> Data toko yang boleh dipakai chatbot</h3>
              <p class="muted" style="font-size:12.5px;margin:-6px 0 10px">Jawaban untuk hal berikut dihitung langsung dari data stok, harga, dan pesanan. Matikan bila chatbot tidak boleh menjawabnya.</p>
              <div class="cb-sp">${DB.CHAT_SPECIAL.map(([k, l]) => `<label class="cb-sw"><input type="checkbox" data-sp="${k}" ${sp[k] !== false ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div></div>
            <div class="cfg-block"><h3><i class="fa-solid fa-circle-question"></i> Pertanyaan belum terjawab <small class="muted" style="font-weight:500">${miss.length}</small></h3>
              ${miss.length ? `<div class="table-wrap" data-no-paginate><table class="table"><thead><tr><th>Pertanyaan customer</th><th class="num">Ditanyakan</th><th>Terakhir</th><th class="num">Aksi</th></tr></thead><tbody>
                ${miss.slice(0, 30).map((m) => `<tr><td>${esc(m.text)}</td><td class="num">${m.count}×</td><td>${D.fmtDateTime(m.last)}</td><td><div class="acts"><button type="button" class="btn btn-primary btn-xs" data-mk="${esc(m.key)}">Jadikan topik</button><button type="button" class="btn btn-light btn-xs" data-ign="${esc(m.key)}">Abaikan</button></div></td></tr>`).join('')}
                </tbody></table></div>` : '<p class="muted" style="font-size:13px">Belum ada. Pertanyaan customer yang belum bisa dijawab chatbot akan muncul di sini.</p>'}</div>
            ${saveBar('saveCb')}`;
      };
      draw();
      const box = $('#cfgMain');
      let lastTa = null;
      box.onfocusin = (e) => { if (e.target.matches('.cb-ans')) lastTa = e.target; };
      if (box._cbT) box.removeEventListener('toggle', box._cbT, true);
      box._cbT = (e) => { const d = e.target.closest && e.target.closest('[data-card]'); if (d && d.open) open = d.dataset.card; };
      box.addEventListener('toggle', box._cbT, true);
      const newRule = (extra) => Object.assign({ id: 'cr-' + Date.now().toString(36), title: '', answer: '', action: '', priority: 'normal', active: true, builtin: false }, extra || {});
      box.onclick = async (e) => {
        const t = e.target;
        if (t.closest('#cbAdd')) { grab(); rules.push(newRule()); open = String(rules.length - 1); draw(); const c = box.querySelector(`[data-card="${open}"]`); if (c) { c.scrollIntoView({ block: 'center' }); c.querySelector('input').focus(); } return; }
        const del = t.closest('[data-del]'); if (del) { grab(); const r = rules[+del.dataset.del]; if (!(await confirmBox({ title: `Hapus topik ${r.title || ''}?`, text: 'Topik dihapus setelah kamu menekan Simpan perubahan.', ok: 'Hapus', danger: true }))) return; rules.splice(+del.dataset.del, 1); open = ''; draw(); return; }
        const rs = t.closest('[data-reset]'); if (rs) { grab(); rules[+rs.dataset.reset].answer = ''; draw(); return; }
        const ph = t.closest('[data-ph]'); if (ph) { const ta = lastTa && document.body.contains(lastTa) ? lastTa : box.querySelector('details[open] .cb-ans'); if (!ta) { toast('Klik dulu kolom jawaban yang ingin diisi.', 'err'); return; } const p0 = ta.selectionStart || ta.value.length; ta.value = ta.value.slice(0, p0) + ph.dataset.ph + ta.value.slice(p0); ta.focus(); return; }
        const mk = t.closest('[data-mk]'); if (mk) { grab(); const m = missList().find((x) => x.key === mk.dataset.mk); rules.push(newRule({ title: m ? m.text.slice(0, 60) : '', fromMiss: mk.dataset.mk })); open = String(rules.length - 1); draw(); toast('Topik baru dibuat dari pertanyaan. Rapikan judulnya, tulis jawaban, lalu simpan.'); const c = box.querySelector(`[data-card="${open}"]`); if (c) c.scrollIntoView({ block: 'center' }); return; }
        const ig = t.closest('[data-ign]'); if (ig) { DB.dismissChatMiss(ig.dataset.ign); if (srvMiss) srvMiss = srvMiss.filter((x) => x.key !== ig.dataset.ign); grab(); draw(); return; }
        if (t.closest('#saveCb')) {
          grab();
          const bad = rules.find((r) => r.active !== false && (!String(r.title || '').trim() || (!r.builtin && !String(r.answer || '').trim())));
          if (bad) { toast(`Lengkapi topik "${bad.title || 'tanpa judul'}": topik dan jawaban wajib diisi.`, 'err'); open = String(rules.indexOf(bad)); draw(); return; }
          /* keys lama dibawa apa adanya (tidak ditampilkan) agar Asisten Trip di website tetap jalan selama masa transisi */
          const clean = rules.map((r) => Object.assign({ id: r.id, title: String(r.title).trim(), answer: String(r.answer || '').trim(), action: r.action || '', priority: r.priority === 'tinggi' ? 'tinggi' : 'normal', active: r.active !== false, builtin: !!r.builtin }, Array.isArray(r.keys) && r.keys.length ? { keys: r.keys } : {}));
          rules.filter((r) => r.fromMiss).forEach((r) => { DB.dismissChatMiss(r.fromMiss); if (srvMiss) srvMiss = srvMiss.filter((x) => x.key !== r.fromMiss); });
          const next = Object.assign({}, S(), { chatRules: clean, chatSpecial: Object.assign({}, sp) });
          cfgSave(next, 'Mengubah topik Asisten Trip (tanya jawab AI)', [['chatRules', 'Topik tanya jawab', (v) => `${(v || []).filter((r) => r.active !== false).length} aktif dari ${(v || []).length} topik`], ['chatSpecial', 'Data toko untuk chatbot', (v) => Object.entries(v || {}).filter(([, on]) => !on).map(([k]) => k + ' nonaktif').join(', ') || 'semua aktif']]);
        }
      };
      box.oninput = null; box.onchange = null;
    },
    /* ---------- Laundry & Jasa Tenda ---------- */
    layanan() {
      const st = S(); let cats = JSON.parse(JSON.stringify(DB.laundryPrices()));
      /* Nilai yang sedang diketik (hari, ketentuan, tarif) disimpan dulu supaya tidak hilang saat daftar harga digambar ulang */
      const tmp = { days: +st.laundryDays || 3, terms: (st.laundryTerms || []).slice(), fees: {}, other: DB.laundryOther() };
      const grab = () => { if (!$('#ldDays')) return; tmp.days = $('#ldDays').value; tmp.terms = $$('#ldTerms textarea').map((t) => t.value); $$('[data-fee]').forEach((el) => { tmp.fees[el.dataset.fee] = el.value; });
        if ($('#ldoName')) Object.assign(tmp.other, { enabled: $('#ldoOn').checked, name: $('#ldoName').value, note: $('#ldoNote').value, minPrice: num($('#ldoMin').value) }); };
      const FK = { pasang: 'setupFee', pasang_saja: 'pasangFee', bongkar_saja: 'bongkarFee' };
      const ICONS = [['fa-tent', 'Ikon tenda'], ['fa-bed', 'Ikon sleeping bag'], ['fa-shirt', 'Ikon pakaian'], ['fa-suitcase-rolling', 'Ikon tas'], ['fa-shoe-prints', 'Ikon sepatu'], ['fa-rug', 'Ikon matras'], ['fa-hat-cowboy', 'Ikon topi'], ['fa-mitten', 'Ikon sarung tangan'], ['fa-jug-detergent', 'Ikon umum']];
      const draw = () => {
        grab();
        $('#cfgMain').innerHTML = head('Laundry & Jasa Tenda', 'Harga di sini langsung tampil di halaman Laundry & beranda website, kasir, dan struk. Laundry tanpa antar jemput: customer antar & ambil sendiri di toko.')
          + `<div class="cfg-block"><h3><i class="fa-solid fa-tags"></i> Daftar harga laundry</h3>
            <div class="ld-cfg">${cats.map((c, ci) => `<div class="ld-cfg-cat">
              <div class="ld-cfg-h"><select class="select" data-ci="${ci}" data-k="icon" aria-label="Ikon kategori">${ICONS.map(([ic, l]) => `<option value="${ic}" ${ic === c.icon ? 'selected' : ''}>${l}</option>`).join('')}</select>
                <input class="input" data-ci="${ci}" data-k="name" value="${esc(c.name)}" placeholder="Nama kategori" aria-label="Nama kategori">
                <button type="button" class="btn btn-light btn-xs" data-rmcat="${ci}" title="Hapus kategori"><i class="fa-solid fa-trash-can"></i></button></div>
              ${c.items.map((it, ii) => `<div class="ld-cfg-row"><label class="ld-thumb ${it.img ? 'has' : ''}" style="${it.img ? `background-image:url('${asset(it.img)}')` : ''}" title="${it.img ? 'Ganti gambar' : 'Pasang gambar'}">${it.img ? '' : '<i class="fa-regular fa-image"></i>'}<input type="file" accept="image/*" hidden data-ldimg="${ci}|${ii}"></label><input class="input" data-ci="${ci}" data-ii="${ii}" data-k="name" value="${esc(it.name)}" placeholder="Nama barang" aria-label="Nama barang">
                <div class="ld-cfg-pr"><span>Rp</span><input class="input" data-ci="${ci}" data-ii="${ii}" data-k="price" inputmode="numeric" value="${it.price ? Number(it.price).toLocaleString('id-ID') : ''}" placeholder="0" aria-label="Harga"></div>
                <button type="button" class="icon-btn sm" data-rmit="${ci}|${ii}" aria-label="Hapus ${esc(it.name)}"><i class="fa-solid fa-xmark"></i></button></div>`).join('')}
              <button type="button" class="btn btn-ghost btn-xs" data-addit="${ci}"><i class="fa-solid fa-plus"></i> Tambah barang</button></div>`).join('')}</div>
            <button type="button" class="btn btn-light btn-sm" id="addLdCat"><i class="fa-solid fa-folder-plus"></i> Tambah kategori laundry</button>
            <p class="muted" style="font-size:12.5px;margin:10px 0 0"><i class="fa-regular fa-image"></i> Klik kotak gambar di kiri tiap barang untuk memasang / mengganti gambar. Admin juga bisa mengganti gambar dari menu Laundry → Daftar harga.</p></div>
          <div class="cfg-block"><h3><i class="fa-solid fa-plus"></i> Laundry lain-lain <small class="muted" style="font-weight:500">barang di luar daftar, nama &amp; harga diisi manual di kasir</small></h3>
            <label class="chk-line" style="margin-bottom:10px"><input type="checkbox" id="ldoOn" ${tmp.other.enabled !== false ? 'checked' : ''}> <span>Tampilkan kartu <b>Lain-lain</b> di kasir &amp; halaman Laundry website</span></label>
            <div class="ld-cfg-other" style="display:grid;grid-template-columns:auto minmax(0,1fr) 200px;gap:12px;align-items:start">
              <label class="ld-thumb ${tmp.other.img ? 'has' : ''}" style="width:72px;height:72px;border-radius:12px;border:1px dashed var(--line-2);background:var(--g50) center/cover no-repeat;display:grid;place-items:center;color:var(--g600);cursor:pointer;${tmp.other.img ? `background-image:url('${asset(tmp.other.img)}');border-style:solid` : ''}" title="Gambar kartu Lain-lain">${tmp.other.img ? '' : '<i class="fa-regular fa-image"></i>'}<input type="file" accept="image/*" hidden data-ldimg="other"></label>
              <div><div class="field"><label>Nama kartu</label><input class="input" id="ldoName" value="${esc(tmp.other.name)}" maxlength="30"></div>
                <div class="field"><label>Keterangan <span class="opt">(tampil di kasir &amp; website)</span></label><input class="input" id="ldoNote" value="${esc(tmp.other.note || '')}" maxlength="140"></div></div>
              <div class="field"><label>Harga minimal (mulai dari)</label><div class="ld-cfg-pr"><span>Rp</span><input class="input" id="ldoMin" inputmode="numeric" value="${Number(tmp.other.minPrice || 0).toLocaleString('id-ID')}"></div><small class="muted">Staff tidak bisa mengisi harga di bawah angka ini.</small></div>
            </div></div>
          <div class="cfg-block"><h3 id="ldTermsH"><i class="fa-solid fa-receipt"></i> Struk &amp; ketentuan laundry</h3>
            <div class="field" style="max-width:260px"><label>Estimasi lama pengerjaan (hari)</label><input class="input" type="number" min="1" max="30" id="ldDays" value="${esc(String(tmp.days))}"><small class="muted">Tanggal estimasi selesai otomatis terisi di kasir, staff tetap bisa mengubahnya.</small></div>
            <div class="field"><label>Ketentuan laundry <span class="opt">(tampil di halaman Laundry website &amp; dicetak di struk)</span></label>${listEditor('ldTerms', tmp.terms, 'Contoh: Pengambilan wajib menunjukkan struk.')}</div></div>
          <div class="cfg-block"><h3><i class="fa-solid fa-tents"></i> Tarif jasa tenda <small class="muted" style="font-weight:500">per tenda, di luar ongkir</small></h3>
            <div class="ld-cfg-fees">${Svc.TENT_MODES.map((k) => `<div class="field"><label>${Svc.spec(k).short}</label><div class="ld-cfg-pr"><span>Rp</span><input class="input" inputmode="numeric" data-fee="${FK[k]}" value="${esc(tmp.fees[FK[k]] != null ? tmp.fees[FK[k]] : Number(Svc.fee(k)).toLocaleString('id-ID'))}"></div><small class="muted">${Svc.spec(k).desc}</small></div>`).join('')}</div></div>
          ${saveBar('saveLd')}`;
      };
      const num = (v) => +String(v || '').replace(/[^\d]/g, '') || 0;
      draw();
      const box = $('#cfgMain');
      const onInput = (e) => { const t = e.target; if (t.dataset.ci == null) return; const c = cats[+t.dataset.ci];
        if (t.dataset.ii != null) { const it = c.items[+t.dataset.ii]; if (t.dataset.k === 'price') { it.price = num(t.value); t.value = it.price ? it.price.toLocaleString('id-ID') : ''; } else it.name = t.value; }
        else c[t.dataset.k] = t.value; };
      box.oninput = onInput;
      box.onchange = async (e) => { const fi = e.target.closest('[data-ldimg]');
        if (fi) { const f = fi.files[0]; fi.value = ''; if (!f) return; if (f.size > 8e6) { toast('Ukuran gambar maksimal 8 MB.', 'err'); return; }
          const out = await UI.cropImage(f, { aspect: 4 / 3, size: 640, title: 'Atur gambar laundry' }); if (!out) return;
          if (fi.dataset.ldimg === 'other') { grab(); tmp.other.img = out; } else { const [ci, ii] = fi.dataset.ldimg.split('|').map(Number); cats[ci].items[ii].img = out; }
          draw(); toast('Gambar dipasang. Jangan lupa Simpan perubahan.'); return; }
        onInput(e); };
      box.onclick = async (e) => {
        const a = e.target.closest('[data-addit]'); if (a) { cats[+a.dataset.addit].items.push({ id: 'ld-' + Date.now().toString(36), name: '', price: 0 }); draw(); const L = $$(`[data-ci="${a.dataset.addit}"][data-k="name"][data-ii]`); L[L.length - 1].focus(); return; }
        const r = e.target.closest('[data-rmit]'); if (r) { const [ci, ii] = r.dataset.rmit.split('|').map(Number); cats[ci].items.splice(ii, 1); draw(); return; }
        const rc = e.target.closest('[data-rmcat]'); if (rc) { const c = cats[+rc.dataset.rmcat]; if (c.items.length && !(await confirmBox({ title: `Hapus kategori ${c.name}?`, text: `${c.items.length} harga di dalamnya ikut terhapus dari daftar.`, ok: 'Hapus', danger: true }))) return; cats.splice(+rc.dataset.rmcat, 1); draw(); return; }
        if (e.target.closest('#addLdCat')) { cats.push({ id: 'ldc-' + Date.now().toString(36), name: '', icon: 'fa-jug-detergent', items: [{ id: 'ld-' + Date.now().toString(36), name: '', price: 0 }] }); draw(); return; }
        if (e.target.closest('#saveLd')) {
          if (!cats.length) { toast('Minimal ada satu kategori laundry.', 'err'); return; }
          if (cats.some((c) => !c.name.trim() || !c.items.length || c.items.some((i) => !i.name.trim() || !i.price))) { toast('Lengkapi nama kategori, nama barang, dan harga (tidak boleh kosong).', 'err'); return; }
          grab(); if (!String(tmp.other.name || '').trim()) { toast('Isi nama kartu Lain-lain.', 'err'); $('#ldoName').focus(); return; }
          const next = Object.assign({}, S(), { laundry: cats.map((c) => Object.assign({}, c, { name: c.name.trim(), items: c.items.map((i) => Object.assign({}, i, { name: i.name.trim() })) })), laundryDays: Math.max(1, Math.min(30, +$('#ldDays').value || 3)), laundryTerms: readLines('ldTerms'),
            laundryOther: Object.assign({}, tmp.other, { name: String(tmp.other.name).trim(), note: String(tmp.other.note || '').trim(), minPrice: Math.max(0, +tmp.other.minPrice || 0) }) });
          $$('[data-fee]').forEach((el) => { next[el.dataset.fee] = num(el.value); });
          const flat = (L) => (L || []).map((c) => `${c.name}: ` + c.items.map((i) => `${i.name} ${rupiah(i.price)}`).join(', ')).join(' | ');
          cfgSave(next, 'Mengubah pengaturan laundry & jasa tenda', [['laundry', 'Harga laundry', flat], ['laundryOther', 'Laundry lain-lain', (v) => `${v && v.enabled === false ? 'Nonaktif' : 'Aktif'} · ${(v && v.name) || ''} mulai ${rupiah((v && v.minPrice) || 0)}${v && v.img ? ' · bergambar' : ''}`], ['laundryDays', 'Estimasi pengerjaan (hari)'], ['laundryTerms', 'Ketentuan struk laundry', (v) => `${(v || []).length} poin`],
            ['setupFee', 'Tarif bongkar pasang', rupiah], ['pasangFee', 'Tarif pasang saja', rupiah], ['bongkarFee', 'Tarif bongkar saja', rupiah]]);
        }
      };
    },
    /* ---------- Kategori ---------- */
    kategori() {
      const cats = DB.categories(true); const P = productsRaw();
      $('#cfgMain').innerHTML = head('Kategori Barang', 'Kategori tampil di katalog customer dan dipakai untuk menentukan atribut apa saja yang muncul di form barang.', '<button class="btn btn-primary btn-sm" id="addCat"><i class="fa-solid fa-plus"></i> Tambah kategori</button>')
        + `<div class="cfg-cards">${cats.map((c) => { const n = P.filter((p) => p.cat === c.id).length; const at = DB.attrsForCat(c.id); const off = c.active === false;
          return `<article class="cfg-card ${off ? 'row-off' : ''}"><img loading="lazy" decoding="async" src="${asset(c.img)}" alt=""><div class="cc-bd"><strong>${esc(c.name)}</strong>${off ? ' <span class="pill gray plain">Tidak aktif</span>' : ''}<small>${n} barang</small>
            <div class="chips">${at.length ? at.map((a) => `<span class="${a.variant ? 'v' : ''}">${esc(a.name)}</span>`).join('') : '<span class="none">Tanpa atribut</span>'}</div></div>
            <div class="cc-act"><button class="btn btn-light btn-xs" data-cedit="${c.id}"><i class="fa-solid fa-pen"></i> Edit</button><button class="btn btn-light btn-xs" data-ctoggle="${c.id}">${off ? 'Aktifkan' : 'Nonaktifkan'}</button>${n ? '' : DEL_BTN('cdel', c.id, 'Hanya untuk kategori tanpa barang')}</div></article>`; }).join('')}</div>`;
      $('#addCat').addEventListener('click', () => catForm());
    },
    /* ---------- Atribut ---------- */
    atribut() {
      /* Varian = diambil otomatis dari data barang (yang diketik owner/admin di form barang) + daftar saran (atribut bertanda varian).
         Atribut info (Gender, Kapasitas, …) tetap per kategori supaya tidak muncul di form barang yang tidak relevan. */
      const G = variantGroups(); const P = productsRaw();
      const INFO = DB.attributes(true).filter((a) => !a.variant);
      const chip = (v, n) => `<span class="${n ? '' : 'sug'}" title="${n ? `${n} barang` : 'Hanya saran, belum dipakai barang'}">${esc(v)}${n ? ` <b>${n}</b>` : ''}</span>`;
      $('#cfgMain').innerHTML = head('Atribut & Varian Barang', 'Varian (warna, ukuran, model) dibuat langsung di form barang oleh owner atau admin, lalu otomatis terkumpul di sini. Buka <b>Detail</b> untuk melihat kategori & barang yang memakainya, menyeragamkan penulisan, atau mengatur daftar saran.')
        + `<div class="panel"><div class="panel-h"><h3><i class="fa-solid fa-layer-group" style="color:var(--g600)"></i> Varian barang</h3><button class="btn btn-primary btn-sm" id="addVg"><i class="fa-solid fa-plus"></i> Tambah jenis varian</button></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Jenis varian</th><th>Pilihan</th><th>Dipakai di kategori</th><th class="num">Barang</th><th class="num">Aksi</th></tr></thead><tbody>
        ${G.length ? G.map((g) => `<tr><td><strong>${esc(g.name)}</strong><small>${g.values.length} pilihan${g.attr ? ' · ada daftar saran' : ''}</small></td>
          <td style="max-width:340px"><div class="chips vg-chips">${g.values.slice(0, 12).map((v) => chip(v.v, v.prods.length)).join('')}${g.values.length > 12 ? `<span class="none">+${g.values.length - 12} lagi</span>` : ''}</div></td>
          <td>${g.cats.length ? g.cats.map((c) => esc(catName(c))).join(', ') : '<span class="muted">Belum dipakai</span>'}</td><td class="num">${g.prods.length}</td>
          <td class="num"><button class="btn btn-light btn-xs" data-vg="${esc(g.key)}"><i class="fa-solid fa-magnifying-glass"></i> Detail</button></td></tr>`).join('')
          : '<tr><td colspan="5" class="muted" style="text-align:center;padding:20px">Belum ada varian. Varian dibuat di form Tambah/Edit barang.</td></tr>'}
        </tbody></table></div></div>
        <div class="panel" style="margin-top:16px"><div class="panel-h"><h3><i class="fa-solid fa-tag" style="color:var(--g600)"></i> Atribut info</h3><button class="btn btn-light btn-sm" id="addAt"><i class="fa-solid fa-plus"></i> Tambah atribut info</button></div>
        <p class="muted" style="font-size:13px;margin:0 0 10px">Keterangan tambahan di halaman produk (bukan stok terpisah), misalnya Gender atau Tipe tenda. Muncul di form barang sesuai kategori yang dipilih.</p>
        <div class="table-wrap"><table class="table"><thead><tr><th>Atribut</th><th>Pilihan</th><th>Berlaku untuk</th><th>Dipakai</th><th class="num">Aksi</th></tr></thead><tbody>
        ${INFO.length ? INFO.map((a) => { const used = P.filter((p) => usesAttr(p, a)).length; const off = a.active === false;
          return `<tr class="${off ? 'row-off' : ''}"><td><strong>${esc(a.name)}</strong><small>${TYPE_LABEL[a.type]}${off ? ' · <b>nonaktif</b>' : ''}</small></td>
            <td style="max-width:280px"><div class="chips">${a.type === 'pilihan' ? a.values.map((v) => `<span>${esc(v)}</span>`).join('') : `<span class="none">Diisi bebas (${TYPE_LABEL[a.type].toLowerCase()})</span>`}</div></td>
            <td>${(a.cats || []).length ? a.cats.map(catName).map(esc).join(', ') : 'Semua kategori'}</td><td>${used} barang</td>
            <td><div class="acts"><button class="btn btn-light btn-xs" data-aedit="${a.id}"><i class="fa-solid fa-pen"></i> Edit</button><button class="btn btn-light btn-xs" data-atoggle="${a.id}">${off ? 'Aktifkan' : 'Nonaktifkan'}</button>${used ? '' : DEL_BTN('adel', a.id, 'Hanya untuk atribut yang belum dipakai barang')}</div></td></tr>`; }).join('')
          : '<tr><td colspan="5" class="muted" style="text-align:center;padding:20px">Belum ada atribut info.</td></tr>'}
        </tbody></table></div></div>`;
      $('#addAt').addEventListener('click', () => attrForm(null, { info: true }));
      $('#addVg').addEventListener('click', () => vgNew());
      $$('#cfgMain [data-vg]').forEach((b) => b.addEventListener('click', () => vgDetail(b.dataset.vg)));
    },
    /* ---------- Status ---------- */
    status() {
      const L = DB.conditions().map((c) => Object.assign({}, c)); const P = productsRaw();
      const draw = () => {
        $('#condRows').innerHTML = L.map((c, i) => { const used = P.filter((p) => p.cond === c.name).length; return `<div class="cond-row">
          <input class="input" data-cn="${i}" value="${esc(c.name)}" ${used ? 'readonly title="Sedang dipakai barang, nama tidak bisa diubah"' : ''}>
          <label class="switch"><input type="checkbox" data-cr="${i}" ${c.rentable !== false ? 'checked' : ''}><span></span> Bisa disewa</label>
          <select class="select" data-ct="${i}">${TONES.map(([k, l]) => `<option value="${k}" ${c.tone === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <span class="pill ${c.tone}">${esc(c.name || '…')}</span><span class="muted" style="font-size:12.5px">${used} barang</span>
          ${used ? '<span></span>' : `<button type="button" class="btn btn-light btn-xs" data-crm="${i}" title="Keluarkan"><i class="fa-solid fa-xmark"></i></button>`}</div>`; }).join('');
      };
      $('#cfgMain').innerHTML = head('Kualitas Barang', 'Penilaian kualitas fisik barang/unit (misalnya Sangat Baik, Baik, Cukup). Kualitas yang tidak "bisa disewa" membuat unit tidak ditawarkan ke customer. Untuk barang kotor atau rusak, staff memakai alur <b>Perawatan Unit</b> (cuci & perbaikan), bukan kualitas ini.', '<button class="btn btn-light btn-sm" id="addCond"><i class="fa-solid fa-plus"></i> Tambah status</button>')
        + `<div class="panel"><div id="condRows" class="cond-list"></div></div>${saveBar('saveCond')}`;
      draw();
      $('#condRows').addEventListener('input', (e) => { const t = e.target; if (t.dataset.cn != null) L[+t.dataset.cn].name = t.value; if (t.dataset.ct != null) { L[+t.dataset.ct].tone = t.value; draw(); } if (t.dataset.cr != null) L[+t.dataset.cr].rentable = t.checked; });
      $('#condRows').addEventListener('click', (e) => { const r = e.target.closest('[data-crm]'); if (r) { L.splice(+r.dataset.crm, 1); draw(); } });
      $('#addCond').addEventListener('click', () => { L.push({ name: '', rentable: true, tone: 'gray' }); draw(); const ins = $$('[data-cn]'); ins[ins.length - 1].focus(); });
      $('#saveCond').addEventListener('click', () => {
        const clean = L.map((c) => Object.assign({}, c, { name: c.name.trim() })).filter((c) => c.name);
        if (new Set(clean.map((c) => c.name.toLowerCase())).size !== clean.length) { toast('Ada nama status yang sama.', 'err'); return; }
        if (!clean.some((c) => c.rentable)) { toast('Minimal satu status harus bisa disewa.', 'err'); return; }
        const old = DB.conditions();
        const fmt = (l) => l.map((c) => `${c.name}${c.rentable ? '' : ' (tidak disewakan)'}`).join(', ');
        if (fmt(old) === fmt(clean) && JSON.stringify(old) === JSON.stringify(clean)) { toast('Tidak ada perubahan.'); return; }
        DB.saveConfig('conditions', clean, 'Mengubah daftar status / kondisi barang', [{ field: 'Status barang', from: fmt(old), to: fmt(clean) }]);
        toast('Status barang disimpan.'); R.status();
      });
    },
    /* ---------- Label produk ---------- */
    label() {
      const L = DB.badges().map((b) => Object.assign({}, b)); const P = productsRaw();
      const draw = () => {
        $('#badgeRows').innerHTML = L.map((b, i) => { const used = P.filter((p) => p.badge === b.name).length; return `<div class="badge-row">
          <input class="input" data-bn="${i}" value="${esc(b.name)}" ${used ? 'readonly title="Sedang dipakai barang, nama tidak bisa diubah"' : ''}>
          <input type="color" data-bt="${i}" value="${esc(b.color)}">
          <span class="pc-badge adm" style="position:static;background:${esc(b.color)};color:${esc(DB.contrastText(b.color))}">${esc(b.name || '…')}</span>
          <span class="muted" style="font-size:12.5px">${used} barang</span>
          ${used ? '<span></span>' : `<button type="button" class="btn btn-light btn-xs" data-brm="${i}" title="Keluarkan"><i class="fa-solid fa-xmark"></i></button>`}</div>`; }).join('');
      };
      $('#cfgMain').innerHTML = head('Label Produk', 'Label pilihan admin yang tampil di kartu produk (bukan klaim data otomatis, misalnya "Baru" atau "Promo"). Label Terlaris, Hampir habis, dan Rating Tertinggi dihitung otomatis oleh sistem dan tidak ada di daftar ini. Staff juga bisa menambah label baru & mengubah warnanya langsung dari form barang, tidak wajib lewat sini.', '<button class="btn btn-light btn-sm" id="addBadge"><i class="fa-solid fa-plus"></i> Tambah label</button>')
        + `<div class="panel"><div id="badgeRows" class="cond-list"></div></div>${saveBar('saveBadge')}`;
      draw();
      $('#badgeRows').addEventListener('input', (e) => { const t = e.target; if (t.dataset.bn == null) return; const i = +t.dataset.bn; L[i].name = t.value;
        const pv = t.closest('.badge-row').querySelector('.pc-badge'); if (pv) pv.textContent = t.value || '…'; });
      $('#badgeRows').addEventListener('change', (e) => { const t = e.target; if (t.dataset.bt == null) return; const i = +t.dataset.bt; L[i].color = t.value; draw(); });
      $('#badgeRows').addEventListener('click', (e) => { const r = e.target.closest('[data-brm]'); if (r) { L.splice(+r.dataset.brm, 1); draw(); } });
      $('#addBadge').addEventListener('click', () => { L.push({ name: '', color: '#9e9e9e' }); draw(); const ins = $$('[data-bn]'); ins[ins.length - 1].focus(); });
      $('#saveBadge').addEventListener('click', () => {
        const clean = L.map((b) => Object.assign({}, b, { name: b.name.trim() })).filter((b) => b.name);
        if (new Set(clean.map((b) => b.name.toLowerCase())).size !== clean.length) { toast('Ada nama label yang sama.', 'err'); return; }
        const old = DB.badges();
        const fmt = (l) => l.map((b) => `${b.name} (${b.color})`).join(', ');
        if (fmt(old) === fmt(clean)) { toast('Tidak ada perubahan.'); return; }
        DB.saveConfig('badges', clean, 'Mengubah daftar label produk', [{ field: 'Label produk', from: fmt(old), to: fmt(clean) }]);
        toast('Label produk disimpan.'); R.label();
      });
    },
    /* ---------- Sesi staff: logout otomatis ---------- */
    sesi() {
      const cur = +(S().idleLogoutMin ?? 0);
      $('#cfgMain').innerHTML = head('Sesi Staff', 'Secara bawaan staff tidak dikeluarkan otomatis. Nyalakan hanya bila komputer kasir sering dipakai bergantian atau ditinggal dalam keadaan login.') + `<div class="panel"><form id="ssf" novalidate>
        <div class="field" style="max-width:360px"><label>Logout otomatis setelah tidak aktif</label><select class="select" name="idle">${[[0, 'Nonaktif — staff tidak pernah dikeluarkan otomatis (bawaan)'], [15, '15 menit'], [30, '30 menit'], [60, '60 menit'], [120, '2 jam'], [240, '4 jam']].map(([v, l]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <p class="muted" style="font-size:13px;margin:0"><i class="fa-solid fa-circle-info"></i> "Tidak aktif" = tidak ada klik, ketik, atau gulir di panel. Staff yang lupa menekan <b>Keluar</b> (misalnya langsung menutup browser) akan tercatat <b>Logout otomatis</b> dengan jam aktivitas terakhirnya, sehingga durasi kerja di Histori Login selalu terisi dan akun tidak terbuka terlalu lama di komputer toko.</p>
      </form></div>${saveBar('saveSs')}`;
      $('#saveSs').addEventListener('click', () => { const v = +$('#ssf').elements.idle.value; cfgSave(Object.assign({}, S(), { idleLogoutMin: v }), 'Mengubah logout otomatis staff', [['idleLogoutMin', 'Logout otomatis', (x) => (+x ? `${x} menit` : 'Tidak pernah')]]); });
    },
    /* ---------- Nota & struk kasir ---------- */
    /* ---------- Gambar Hero beranda: 3 banner bergeser (Sewa → katalog, Beli → belanja, Laundry → laundry) ---------- */
    hero() {
      const tmp = DB.heroSlides().map((x) => Object.assign({}, x));
      const TARGETS = [['katalog', 'Katalog sewa'], ['belanja', 'Belanja (produk jual)'], ['laundry', 'Layanan laundry'], ['paket', 'Paket sewa']];
      const NAME = { sewa: 'Sewa', beli: 'Beli', laundry: 'Laundry' };
      const DEFIMG = { sewa: ['assets/img/hero.jpg', 'assets/img/hero-m.jpg'], beli: ['assets/img/hero-slide-beli.jpg', 'assets/img/hero-slide-beli-m.jpg'], laundry: ['assets/img/hero-slide-laundry.jpg', 'assets/img/hero-slide-laundry-m.jpg'] };
      const busy = new Set();
      const POS = { left: 'left', center: 'center', right: 'right' };
      /* Pratinjau = markup & CSS slide yang sama persis dengan beranda, digambar di ukuran asli (desktop 1440×576, HP 390×488)
         lalu diperkecil proporsional (fitHsp) → tidak ada teks terpotong, selalu ikut berubah saat gambar/teks diganti */
      const slideHtml = (x, mob) => `<div class="hs ${mob ? 'hs-mob' : ''}" style="height:100%"><div class="hs-track"><div class="hs-slide on">
          <span class="hs-img"><img src="${asset(mob ? x.imgM || x.img : x.img)}" alt="" style="object-position:${POS[x.pos] || 'center'} center"></span>
          <div class="wrap hs-tx">${x.eyebrow ? `<span class="hs-eyebrow">${esc(x.eyebrow)}</span>` : ''}<div class="hs-title">${esc(x.title || 'Judul banner')}</div>${x.text ? `<p class="hs-lead">${esc(x.text)}</p>` : ''}${x.cta ? `<span class="hs-cta">${esc(x.cta)} <i class="fa-solid fa-arrow-right"></i></span>` : ''}</div>
        </div></div></div>`;
      const over = (x) => `${!x.on ? '<div class="hsp-over"><span><i class="fa-solid fa-eye-slash"></i> Disembunyikan</span></div>' : ''}${busy.has(x.id) ? '<div class="hsp-over dark"><span><i class="fa-solid fa-spinner fa-spin"></i> Mengunggah gambar…</span></div>' : ''}`;
      const pvDesk = (x) => `<div class="hsp" data-vw="1440" data-vh="576"><div class="hsp-in" style="width:1440px;height:576px">${slideHtml(x, false)}</div>${over(x)}<span class="hsp-tag"><i class="fa-solid fa-desktop"></i> Laptop</span></div>`;
      const pvMob = (x) => `<div class="hsp hsp-m" data-vw="390" data-vh="488"><div class="hsp-in" style="width:390px;height:488px">${slideHtml(x, true)}</div>${over(x)}<span class="hsp-tag"><i class="fa-solid fa-mobile-screen"></i> HP</span></div>`;
      const fitHsp = () => $$('#cfgMain .hsp').forEach((el) => { const k = el.clientWidth / +el.dataset.vw; el.querySelector('.hsp-in').style.transform = `scale(${k})`; el.style.height = Math.round(+el.dataset.vh * k) + 'px'; });
      if (!window.__hspRO) { window.__hspRO = true; addEventListener('resize', () => fitHsp()); }
      const card = (x, n) => `<div class="cfg-block hs-cfg" data-sid="${x.id}" style="padding:16px 18px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px">
            <h3 style="margin:0"><i class="fa-solid fa-image"></i> Slide ${n + 1} · ${NAME[x.id]}</h3>
            <label class="chk-line" style="margin:0"><input type="checkbox" data-f="on" ${x.on ? 'checked' : ''}> <span>Tampilkan di beranda</span></label>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:18px;align-items:start">
            <div>
              <div data-pv>${pvDesk(x)}</div>
              <div style="display:flex;gap:12px;align-items:flex-start;margin-top:10px">
                <div data-pvm>${pvMob(x)}</div>
                <div style="flex:1;min-width:0">
                  <div style="display:flex;gap:8px;flex-wrap:wrap">
                    <label class="btn btn-light btn-sm" style="cursor:pointer"><i class="fa-solid fa-upload"></i> Ganti gambar<input type="file" accept="image/jpeg,image/png,image/webp" data-up hidden></label>
                    ${x.img !== DEFIMG[x.id][0] ? `<button type="button" class="btn btn-light btn-sm" data-reset><i class="fa-solid fa-rotate-left"></i> Gambar bawaan</button>` : ''}
                  </div>
                  <div class="field" style="margin-top:10px"><label>Fokus gambar</label>
                    <select class="input" data-f="pos">${[['left', 'Kiri'], ['center', 'Tengah'], ['right', 'Kanan']].map(([v, l]) => `<option value="${v}" ${x.pos === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
                  <small class="muted" style="display:block;line-height:1.45">Bagian gambar yang dijaga tetap terlihat saat banner dipotong (terutama di HP). Teks tampil di sisi kiri, jadi objek utama sebaiknya di kanan.</small>
                </div>
              </div>
            </div>
            <div>
              <div class="field"><label>Klik banner membuka</label><select class="input" data-f="to">${TARGETS.map(([v, l]) => `<option value="${v}" ${x.to === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
              <div class="field"><label>Label kecil <span class="opt">(opsional)</span></label><input class="input" data-f="eyebrow" maxlength="40" value="${esc(x.eyebrow)}" placeholder="Contoh: Sewa Alat Camping"></div>
              <div class="field"><label>Judul</label><input class="input" data-f="title" maxlength="70" value="${esc(x.title)}" placeholder="Contoh: Jelajahi Alam, Lengkapi Petualanganmu"></div>
              <div class="field"><label>Keterangan <span class="opt">(opsional)</span></label><textarea class="textarea" data-f="text" rows="3" maxlength="200">${esc(x.text)}</textarea></div>
              <div class="field"><label>Tulisan tombol <span class="opt">(opsional)</span></label><input class="input" data-f="cta" maxlength="30" value="${esc(x.cta)}" placeholder="Contoh: Lihat Katalog Sewa"></div>
            </div>
          </div>
        </div>`;
      const draw = () => {
        $('#cfgMain').innerHTML = head('Gambar Hero Beranda', `Banner bergeser di bagian paling atas <a class="link" href="${UI.url('')}" target="_blank" rel="noopener">beranda</a>. Seluruh banner bisa diklik dan membuka halaman tujuannya. Banner berganti otomatis setiap 6 detik dan bisa digeser oleh customer.`)
          + `<div class="notice" style="margin-bottom:14px"><i class="fa-solid fa-circle-info"></i><div>Gunakan foto <b>mendatar (landscape), minimal 1920 × 800 piksel</b>, format JPG/PNG/WEBP. Gambar otomatis diperkecil sebelum diunggah, sekaligus dibuatkan versi kecil untuk HP. Perubahan gambar & teks baru tampil di beranda setelah <b>Simpan perubahan</b>.</div></div>`
          + `<div id="hsCards">${tmp.map(card).join('')}</div>${saveBar('saveHs')}`;
        bind(); fitHsp(); setTimeout(fitHsp, 60);
      };
      const redrawPv = (x) => { const c = $(`[data-sid="${x.id}"]`); if (!c) return; c.querySelector('[data-pv]').innerHTML = pvDesk(x); c.querySelector('[data-pvm]').innerHTML = pvMob(x); fitHsp(); };
      const upload = async (dataUrl) => {
        const root = document.body.dataset.base || '/'; const csrf = (document.querySelector('meta[name="csrf-token"]') || {}).content || '';
        const res = await fetch(root + 'api/owner/hero-gambar', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': csrf }, body: JSON.stringify({ img: dataUrl }) });
        const j = await res.json().catch(() => ({}));
        if (!res.ok || !j.ok || !j.path) throw new Error(j.msg || j.message || 'Server menolak gambar (kode ' + res.status + ').');
        return j.path;
      };
      const bind = () => {
        const box = $('#hsCards');
        const onEdit = (e) => {
          const t = e.target, c = t.closest('[data-sid]'); if (!c || !t.dataset.f) return;
          const x = tmp.find((s) => s.id === c.dataset.sid); x[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value; redrawPv(x);
        };
        box.addEventListener('input', onEdit); box.addEventListener('change', async (e) => {
          const t = e.target; if (!t.matches('[data-up]')) { onEdit(e); return; }
          const c = t.closest('[data-sid]'); const x = tmp.find((s) => s.id === c.dataset.sid); const f = t.files && t.files[0]; t.value = '';
          if (!f) return;
          if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { toast('Pilih gambar JPG, PNG, atau WEBP.', 'err'); return; }
          busy.add(x.id); redrawPv(x); $('#saveHs').disabled = true;
          try {
            const probe = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(f); });
            if (probe.naturalWidth < 1000 || probe.naturalWidth < probe.naturalHeight) toast('Gambar kecil atau tegak: hasilnya bisa kurang tajam / terpotong. Disarankan foto mendatar min. 1920 px.', 'warn');
            URL.revokeObjectURL(probe.src);
            const [big, small] = await Promise.all([fileToDataURL(f, 2200), fileToDataURL(f, 1000)]);
            const [img, imgM] = await Promise.all([upload(big), upload(small)]);
            Object.assign(x, { img, imgM }); toast('Gambar diunggah. Klik Simpan perubahan untuk memasang di beranda.');
          } catch (err) { toast('Gagal mengunggah gambar: ' + (err.message || 'periksa koneksi'), 'err'); }
          busy.delete(x.id); if (!busy.size) $('#saveHs').disabled = false;
          draw();
        });
        box.addEventListener('click', (e) => {
          const b = e.target.closest('[data-reset]'); if (!b) return;
          const x = tmp.find((s) => s.id === b.closest('[data-sid]').dataset.sid); [x.img, x.imgM] = DEFIMG[x.id]; draw();
        });
        $('#saveHs').addEventListener('click', () => {
          if (busy.size) { toast('Tunggu gambar selesai diunggah.', 'err'); return; }
          const bad = tmp.find((x) => x.on && !String(x.title || '').trim()); if (bad) { toast(`Judul slide ${NAME[bad.id]} wajib diisi.`, 'err'); return; }
          if (!tmp.some((x) => x.on)) { toast('Minimal 1 slide harus tampil di beranda.', 'err'); return; }
          const clean = tmp.map((x) => ({ id: x.id, on: !!x.on, to: x.to, img: x.img, imgM: x.imgM, pos: x.pos, eyebrow: String(x.eyebrow || '').trim(), title: String(x.title || '').trim(), text: String(x.text || '').trim(), cta: String(x.cta || '').trim() }));
          const next = Object.assign({}, S(), { heroSlides: clean });
          const sum = (v) => (Array.isArray(v) ? v.filter((x) => x.on !== false).map((x) => NAME[x.id] || x.id).join(', ') + ' tampil' : 'bawaan');
          cfgSave(next, 'Mengubah gambar hero beranda', [['heroSlides', 'Slide hero', sum]]);
        });
      };
      draw();
    },
    nota() {
      /* Template struk terpisah: Rental (sewa), Pembelian, Laundry. Pratinjau di kanan memakai penyusun struk yang sama dengan printer. */
      const C = DB.receiptCfg();
      const tmp = { paper: C.paper, rent: Object.assign({}, C.rent), sale: Object.assign({}, C.sale), laundry: Object.assign({}, C.laundry) };
      let kind = ['rent', 'sale', 'laundry'].includes(param('t')) && !ntKind ? param('t') : ntKind || 'rent';
      let pv = { rent: 'dp', laundry: 'lunas' }; /* status contoh di pratinjau */
      const KINDS = [['rent', 'fa-campground', 'Struk rental'], ['sale', 'fa-bag-shopping', 'Struk pembelian'], ['laundry', 'fa-jug-detergent', 'Struk laundry']];
      const PR = window.Printer || {};
      /* Yang diatur Owner hanya KOP (atas), KONTAK & MEDSOS, dan BAGIAN BAWAH. Bagian tengah struk (nota, customer, rincian, total, status bayar) otomatis dari sistem. */
      const tg = (k, title, desc, def = true) => { const T = tmp[kind]; const on = def ? T[k] !== false : !!T[k];
        return `<label class="rt-tg"><input type="checkbox" data-rt="${k}" ${on ? 'checked' : ''}><span class="vx-sw" aria-hidden="true"></span><span><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</span></label>`; };
      const inp = (k, label, ph, max = 40) => `<div class="field"><label>${label}</label><input class="input" data-rt="${k}" value="${esc(tmp[kind][k] || '')}" placeholder="${esc(ph || '')}" maxlength="${max}"></div>`;
      const ta = (k, label, rows = 3) => `<div class="field"><label>${label}</label><textarea class="textarea" data-rt="${k}" rows="${rows}" maxlength="240">${esc(tmp[kind][k] || '')}</textarea></div>`;
      const grp = (ic, t, body, sub) => `<div class="rt-grp"><div class="rt-grp-h"><i class="fa-solid ${ic}"></i> ${t}</div>${sub ? `<p class="rt-sub">${sub}</p>` : ''}${body}</div>`;
      const waSel = () => { const T = tmp[kind]; const st = S(); const cur = T.waSrc || (T.showStorePhone === false ? 'off' : 'phone');
        const opts = [['phone', 'Nomor telepon toko', st.phone || ''], ['whatsapp', 'Nomor WhatsApp toko', PR.fmtWa ? PR.fmtWa(st.whatsapp) : st.whatsapp || ''], ['custom', 'Nomor lain (ketik sendiri)', ''], ['off', 'Tidak ditampilkan', '']];
        return `<div class="field"><label>Nomor WhatsApp di struk</label><select class="input" data-rt="waSrc">${opts.map(([v, l, n]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${esc(l)}${n ? ' · ' + esc(n) : ''}</option>`).join('')}</select>
          <input class="input" data-rt="waCustom" id="rtWaC" style="margin-top:8px" ${cur === 'custom' ? '' : 'hidden'} value="${esc(T.waCustom || '')}" placeholder="Contoh: 0812-3456-7890" maxlength="20" inputmode="tel">
          <small class="muted">Nomor toko diambil dari <a class="link" href="${UI.url('admin/pengaturan')}">Pengaturan → Profil toko</a>.</small></div>`; };
      const form = () => {
        const st = S();
        const atas = grp('fa-store', 'Bagian atas (kop)', inp('title', 'Judul struk <span class="opt">(opsional)</span>', kind === 'rent' ? 'Contoh: STRUK SEWA' : kind === 'sale' ? 'Contoh: STRUK PEMBELIAN' : 'Contoh: LAUNDRY OUTDOOR EQUIPMENT')
          + tg('showAddress', 'Alamat toko', esc(st.address || '')) + tg('showHours', 'Jam buka toko', esc(st.hours || ''), false)
          + waSel()
          + inp('headNote', 'Catatan di kop <span class="opt">(opsional)</span>', 'Contoh: Sewa & jual alat outdoor', 60), `Nama toko dicetak otomatis dari <a class="link" href="${UI.url('admin/pengaturan')}">Profil toko</a>.`);
        const tengah = `<div class="rt-auto"><i class="fa-solid fa-gears"></i><div><b>Bagian tengah otomatis dari sistem</b><small>No. nota, tanggal, kasir, customer &amp; No. WA${kind === 'rent' ? ', tanggal sewa, lama sewa, batas kembali' : kind === 'laundry' ? ', estimasi selesai' : ''}, rincian barang &amp; harga, total, pembayaran, dan cap ${kind === 'rent' ? 'DP / LUNAS / BELUM BAYAR' : kind === 'laundry' ? 'LUNAS / BELUM LUNAS' : 'LUNAS'}.${kind === 'sale' ? ' Struk pembelian hanya bisa dicetak bila sudah lunas.' : ''}</small></div></div>`;
        const val = (v) => (v ? esc(v) : '<span style="color:var(--red,#c0392b)">Belum diisi di Profil toko</span>');
        const socs = DB.socials(st);
        const socTg = (x) => { const on = PR.socOn ? PR.socOn(tmp[kind], x.type) : x.type === 'instagram';
          return `<label class="rt-tg"><input type="checkbox" data-soc="${x.type}" ${on ? 'checked' : ''}><span class="vx-sw" aria-hidden="true"></span><span><b><i class="${x.icon}" style="width:16px;opacity:.75"></i> ${esc(x.label)}</b><small>${esc(x.text)}</small></span></label>`; };
        const medsos = grp('fa-hashtag', 'Medsos & kontak di bagian bawah', (socs.length ? socs.map(socTg).join('') : '<p class="muted" style="font-size:13px;margin:0 0 6px">Belum ada medsos di Profil toko.</p>')
          + tg('showEmail', 'Email', val(st.email), false)
          + `<a class="btn btn-light btn-xs" style="margin-top:10px" href="${UI.url('admin/pengaturan')}"><i class="fa-solid fa-plus"></i> Tambah / ubah medsos di Profil toko</a>`,
          'Nyalakan yang mau dicetak. Daftar medsos, username, dan email diatur di Pengaturan → Profil toko.');
        const extra = kind === 'rent' ? tg('showTerms', 'Ketentuan sewa', 'Diambil dari <a class="link" href="?s=ketentuan">Halaman Ketentuan</a>', false) + tg('showSign', 'Kolom tanda tangan', 'Penyewa & petugas', false)
          : kind === 'laundry' ? tg('showTerms', 'Ketentuan laundry', 'Diatur di <a class="link" href="?s=layanan">Laundry &amp; Jasa Tenda</a>') + tg('showSign', 'Kolom tanggal ambil & paraf pelanggan') : '';
        const bawah = grp('fa-align-center', 'Bagian bawah', ta('footer', 'Pesan penutup') + inp('thanks', 'Ucapan <span class="opt">(kosongkan untuk menyembunyikan)</span>', 'Terima kasih!', 40) + extra);
        return atas + tengah + bawah + medsos;
      };
      /* Data contoh untuk pratinjau (tidak disimpan) */
      const sample = () => {
        const now = D.nowStamp(), t0 = D.today(), me = (DB.session() || {}).name || 'Kasir';
        if (kind === 'laundry') {
          const items = [{ name: 'Sleeping bag', qty: 1, price: 25000 }, { name: 'Tenda 2 orang', qty: 1, price: 35000 }];
          return { no: 'DRY/012/XII/2026', createdAt: now, estDone: D.addDays(t0, Ann.Laundry.days()), by: me, customer: { name: 'Mas Andi', phone: '081234567890' }, items, notes: '', status: 'diterima',
            payments: pv.laundry === 'lunas' ? [{ at: now, amount: 60000, via: 'Kasir · QRIS' }] : [] };
        }
        if (kind === 'sale') return { no: 'ODR/007/XII/2026', createdAt: now, kasir: { by: me, method: 'QRIS' }, customer: { name: 'Pak Budi', phone: '081234567890' },
          items: [{ name: 'Gas Hi-Cook 230 g', qty: 2, price: 25000 }], subtotal: 50000, total: 50000, paymentStatus: 'paid', payments: [{ at: now, amount: 50000, type: 'Lunas' }] };
        const items = [{ name: 'Tenda Dome 4P', qty: 1, pricePerDay: 35000 }, { name: 'Kursi Lipat', qty: 1, pricePerDay: 7500 }];
        const x = { no: 'RNTL/023/XII/2026', createdAt: now, kasir: { by: me, method: 'Transfer / QRIS' }, customer: { name: 'Pak Ikun', phone: '089634696969' }, start: t0, end: D.addDays(t0, 2), days: 2, items };
        x.subtotal = items.reduce((a, i) => a + Ann.Rules.lineUnit(i, 2) * i.qty, 0); x.total = x.subtotal;
        const dp = Math.round(x.total * (+S().dpPercent || 50) / 100);
        x.payments = pv.rent === 'lunas' ? [{ at: D.addDays(t0, -1) + 'T10:00:00', amount: dp, type: 'DP' }, { at: now, amount: x.total - dp, type: 'Pelunasan' }] : pv.rent === 'dp' ? [{ at: now, amount: dp, type: 'DP' }] : [];
        return x;
      };
      const preview = () => {
        const box = $('#ntPrev'); if (!box) return;
        if (!window.Printer) { box.innerHTML = '<p class="muted">Pratinjau tidak tersedia.</p>'; return; }
        try { const x = sample(); box.innerHTML = kind === 'laundry' ? Printer.laundryDoc(x, tmp.paper, { preview: true, tpl: tmp.laundry }) : Printer.rentSaleDoc(x, kind, tmp.paper, { preview: true, tpl: tmp[kind] }); }
        catch (e) { box.innerHTML = `<p class="muted">Pratinjau gagal dimuat: ${esc(e.message || '')}</p>`; }
      };
      const pvSeg = () => (kind === 'rent' ? [['dp', 'Contoh DP'], ['lunas', 'Contoh lunas'], ['none', 'Belum bayar']] : kind === 'laundry' ? [['lunas', 'Contoh lunas'], ['unpaid', 'Belum lunas']] : [])
        .map(([v, l]) => `<button type="button" data-pv="${v}" class="${pv[kind] === v ? 'on' : ''}">${l}</button>`).join('');
      const draw = () => {
        $('#cfgMain').innerHTML = head('Nota & Struk', 'Atur bagian atas & bawah struk: judul, alamat, nomor WhatsApp, medsos, dan pesan penutup. Isi transaksi di tengah struk otomatis dari sistem. Rental, pembelian, dan laundry diatur terpisah.') + `<div class="panel"><form id="ntf" novalidate>
          <h4 class="cfg-sub" style="margin-top:0">Ukuran kertas struk</h4>
          <div class="pk-opts nt-paper">${[[58, '58 mm', 'Printer thermal kecil (paling umum, kertas 57–58 mm).'], [80, '80 mm', 'Printer thermal besar (kertas 79–80 mm), tulisan lebih lega.']].map(([v, t, d]) => `<label class="pk-opt"><input type="radio" name="paper" value="${v}" ${+tmp.paper === v ? 'checked' : ''}><span><i class="fa-solid fa-receipt"></i><b>${t}</b><small>${d}</small></span></label>`).join('')}</div>
          <p class="muted" style="font-size:12.5px;margin:8px 0 0"><i class="fa-solid fa-circle-info"></i> Ukuran ini dipakai semua tombol <b>Cetak struk</b>. Panjang kertas mengikuti isi struk secara otomatis. Di jendela cetak, pilih printer thermal dan atur <b>Margin: Tidak ada</b>.</p>
          <h4 class="cfg-sub">Template struk</h4>
          <div class="af-seg" id="ntKind" style="flex-wrap:wrap">${KINDS.map(([k, ic, l]) => `<button type="button" data-kind="${k}" class="${k === kind ? 'on' : ''}"><i class="fa-solid ${ic}"></i> ${l}</button>`).join('')}</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:22px;align-items:start;margin-top:6px">
            <div id="ntForm">${form()}</div>
            <div class="rt-pv-col"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px"><b style="font-size:13.5px">Pratinjau (${tmp.paper} mm)</b><div class="af-seg" id="ntPv" style="margin:0">${pvSeg()}</div></div>
              <div id="ntPrev" style="background:var(--g50, #f4f6f2);border-radius:12px;padding:16px;max-height:calc(100vh - 190px);min-height:420px;overflow:auto"></div>
              <small class="muted" style="display:block;margin-top:6px">Data di pratinjau hanya contoh. Pratinjau berubah langsung saat isian diubah, tapi baru berlaku setelah disimpan.</small></div>
          </div>
        </form></div>
        ${saveBar('saveNt')}`;
        preview();
        const F = $('#ntf');
        const onEdit = (e) => {
          const t = e.target;
          if (t.name === 'paper') { tmp.paper = +t.value; draw(); return; }
          if (t.dataset.soc) { tmp[kind].socShow = Object.assign({}, tmp[kind].socShow || {}, { [t.dataset.soc]: t.checked }); preview(); return; }
          const k = t.dataset.rt; if (!k) return;
          tmp[kind][k] = t.type === 'checkbox' ? t.checked : t.value;
          if (k === 'waSrc') { const c = $('#rtWaC'); if (c) { c.hidden = t.value !== 'custom'; if (!c.hidden) c.focus(); } }
          preview();
        };
        F.addEventListener('input', onEdit); F.addEventListener('change', (e) => { if (['checkbox', 'radio', 'select-one'].includes(e.target.type)) onEdit(e); });
        F.addEventListener('click', (e) => {
          const kb = e.target.closest('[data-kind]'); if (kb) { kind = kb.dataset.kind; draw(); return; }
          const pb = e.target.closest('[data-pv]'); if (pb) { pv[kind] = pb.dataset.pv; $$('#ntPv [data-pv]').forEach((b) => b.classList.toggle('on', b === pb)); preview(); }
        });
        $('#saveNt').addEventListener('click', () => {
          const KEYS = ['title', 'showAddress', 'showHours', 'waSrc', 'waCustom', 'headNote', 'socShow', 'showIg', 'showTiktok', 'showEmail', 'footer', 'thanks', 'showTerms', 'showSign'];
          const bad = ['rent', 'sale', 'laundry'].find((k) => tmp[k].waSrc === 'custom' && !String(tmp[k].waCustom || '').replace(/\D/g, ''));
          if (bad) { kind = bad; draw(); toast('Isi nomor WhatsApp lain untuk struk, atau pilih nomor dari Profil toko.', 'err'); return; }
          const R = {}; ['rent', 'sale', 'laundry'].forEach((k) => { const T = tmp[k]; const o = {}; KEYS.forEach((f) => { if (T[f] === undefined) return; o[f] = typeof T[f] === 'string' ? T[f].trim() : T[f]; });
            if (o.waSrc == null) o.waSrc = T.showStorePhone === false ? 'off' : 'phone'; R[k] = o; });
          const next = Object.assign({}, S(), { receipt: { paper: tmp.paper, rent: R.rent, sale: R.sale, laundry: R.laundry } });
          /* Histori: sebutkan bagian yang berubah (kertas / template rental / pembelian / laundry) */
          const old = DB.receiptCfg(); const NM = { rent: 'rental', sale: 'pembelian', laundry: 'laundry' };
          const sig = (T, k) => JSON.stringify([PR.tplText ? PR.tplText(k, T) : '', T.socShow || {}, T.footer, T.thanks, T.title, T.headNote, T.waSrc === 'custom' ? T.waCustom : '']);
          const parts = [...(old.paper !== tmp.paper ? [`kertas ${old.paper} → ${tmp.paper} mm`] : []), ...['rent', 'sale', 'laundry'].filter((k) => sig(old[k], k) !== sig(R[k], k)).map((k) => 'template ' + NM[k])];
          if (!parts.length) { toast('Tidak ada perubahan.'); return; }
          ntKind = kind;
          /* Histori: tiap isian yang berubah dicatat per jenis struk (mis. "Struk rental · Nomor WA: Telepon toko → 0812…") */
          const WAL = { phone: 'Telepon toko', whatsapp: 'WhatsApp toko', custom: 'Nomor lain', off: 'Tidak ditampilkan' };
          const onoff = (v) => (v ? 'Tampil' : 'Tidak tampil');
          const FL = [['title', 'Judul'], ['showAddress', 'Alamat toko', onoff, true], ['showHours', 'Jam buka', onoff, false], ['headNote', 'Catatan kop'], ['footer', 'Pesan penutup'], ['thanks', 'Ucapan'], ['showEmail', 'Email', onoff, false], ['showTerms', 'Ketentuan', onoff, null], ['showSign', 'Tanda tangan', onoff, null]];
          const det = []; if (old.paper !== tmp.paper) det.push({ field: 'Ukuran kertas', from: old.paper + ' mm', to: tmp.paper + ' mm' });
          ['rent', 'sale', 'laundry'].forEach((k) => { const a = old[k], b2 = R[k]; const P0 = `Struk ${NM[k]} · `;
            const wa = (T) => { const c = T.waSrc || (T.showStorePhone === false ? 'off' : 'phone'); return c === 'custom' ? 'Nomor lain: ' + (T.waCustom || '') : WAL[c]; };
            if (wa(a) !== wa(b2)) det.push({ field: P0 + 'Nomor WA', from: wa(a), to: wa(b2) });
            FL.forEach(([f, l, fm, dv]) => { const g = (T) => (T[f] == null && dv !== undefined ? (dv === null ? k === 'laundry' : dv) : T[f]); const x = g(a), y = g(b2);
              if (String(x ?? '') !== String(y ?? '')) det.push({ field: P0 + l, from: fm ? fm(x) : String(x || '(kosong)'), to: fm ? fm(y) : String(y || '(kosong)') }); });
            DB.socials(S()).forEach((x) => { const on1 = PR.socOn ? PR.socOn(a, x.type) : false, on2 = PR.socOn ? PR.socOn(b2, x.type) : false; if (on1 !== on2) det.push({ field: P0 + x.label, from: onoff(on1), to: onoff(on2) }); });
          });
          DB.set('settings', next); DB.audit({ type: 'konfigurasi', action: 'Mengubah nota & struk: ' + parts.join(', '), changes: det }); toast('Konfigurasi disimpan.'); draw();
        });
      };
      draw();
    },
    /* ---------- Tampilan beranda: Produk Rental Terlaris ---------- */
    beranda() {
      const hb = Object.assign({ mode: 'gabungan', days: 90, count: 6, onlyAvailable: true }, S().homeBest || {});
      const opt = (v, t, d) => `<label class="pk-opt"><input type="radio" name="mode" value="${v}" ${hb.mode === v ? 'checked' : ''}><span><i class="fa-solid ${v === 'otomatis' ? 'fa-chart-line' : v === 'manual' ? 'fa-hand-pointer' : 'fa-layer-group'}"></i><b>${t}</b><small>${d}</small></span></label>`;
      /* Sematkan / lepas langsung dari sini (dulu lewat Data Barang). Maks. setengah dari jumlah tampil (6 → 3). */
      const MAXPIN = Math.max(1, Math.floor((+(S().homeBest || {}).count || 6) / 2));
      const rentProds = () => DB.products().filter((p) => p.active !== false && p.rent > 0);
      const setPin = (id, on) => {
        const p = DB.product(id); if (!p) return;
        if (on && rentProds().filter((x) => x.featured).length >= MAXPIN) { toast(`Maksimal ${MAXPIN} barang disematkan. Lepas salah satu dulu.`, 'err'); return; }
        p.featured = on; DB.saveProduct(p);
        DB.audit({ type: 'konfigurasi', action: `${on ? 'Menyematkan' : 'Melepas sematan'} ${p.name} di beranda (Produk Rental Terlaris)` });
        toast(on ? `${p.name} disematkan di beranda.` : `Sematan ${p.name} dilepas.`); draw();
      };
      const draw = () => {
        const prev = DB.homeBest(); const pins = rentProds().filter((x) => x.featured); const full = pins.length >= MAXPIN;
        $('#hbPins').innerHTML = `<div class="hb-pins-h"><b>Barang disematkan</b> <span class="muted">${pins.length} dari maks. ${MAXPIN}</span></div>`
          + (pins.length > MAXPIN ? `<div class="notice amber hb-over"><i class="fa-solid fa-triangle-exclamation"></i><div>Ada <b>${pins.length}</b> barang disematkan, tapi beranda hanya menampilkan <b>${MAXPIN}</b> barang sematan (sisanya tidak tampil). Lepas yang tidak perlu dengan tombol ×.</div></div>` : '')
          + (pins.length ? pins.map((p) => `<span class="hb-pin"><img src="${UI.asset(p.img)}" alt=""> ${esc(p.name)} <button type="button" class="icon-btn" data-unpin="${p.id}" title="Lepas sematan" aria-label="Lepas sematan ${esc(p.name)}"><i class="fa-solid fa-xmark"></i></button></span>`).join('') : '<span class="muted" style="font-size:13px">Belum ada. Tekan <b>Sematkan</b> di pratinjau atau pilih barang di bawah.</span>')
          + `<div class="hb-add"><select class="select" id="hbPick" ${full ? 'disabled' : ''}><option value="">${full ? `Sudah ${MAXPIN} barang disematkan` : '+ Sematkan barang lain…'}</option>${rentProds().filter((p) => !p.featured).sort((a, b) => a.name.localeCompare(b.name)).map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></div>`;
        $('#hbPrev').innerHTML = prev.items.length ? prev.items.map((x, i) => `<li><span class="hb-n">${i + 1}</span><img loading="lazy" decoding="async" src="${UI.asset(x.p.img)}" alt=""><span class="hb-name">${esc(x.p.name)}</span>${x.pinned ? '<span class="pill gray plain">Disematkan</span>' : ''}<span class="hb-c">${x.n ? `${x.n}× disewa` : 'cadangan (rating)'}</span>
          ${x.pinned ? `<button type="button" class="btn btn-light btn-xs" data-unpin="${x.p.id}"><i class="fa-solid fa-thumbtack-slash"></i> Lepas</button>` : `<button type="button" class="btn btn-light btn-xs" data-pin="${x.p.id}" ${full ? 'disabled title="Maksimal barang disematkan sudah tercapai"' : ''}><i class="fa-solid fa-thumbtack"></i> Sematkan</button>`}</li>`).join('') : '<li class="muted">Belum ada barang sewa.</li>';
      };
      $('#cfgMain').innerHTML = head('Tampilan Beranda', 'Mengatur isi section "Produk Rental Terlaris" di beranda customer.') + `<div class="panel">
        <h4 class="cfg-sub" style="margin-top:0">Produk Rental Terlaris</h4>
        <p class="muted" style="font-size:13px;margin:-4px 0 10px"><i class="fa-solid fa-wand-magic-sparkles"></i> Diatur otomatis: barang yang <b>disematkan</b> tampil lebih dulu, sisanya barang yang paling sering disewa. Barang yang stoknya habis hari ini disembunyikan.</p>
        <div class="hb-pins" id="hbPins"></div>
        <h4 class="cfg-sub">Pratinjau di beranda</h4><ol class="hb-prev" id="hbPrev"></ol>
      </div>
      <div class="panel" style="margin-top:18px"><h4 class="cfg-sub" style="margin-top:0">Tata cara di beranda</h4>
        <p class="muted" style="font-size:12.5px;margin:-4px 0 10px">Langkah yang tampil di section "Cara Sewa | Cara Beli" beranda. Minimal 2, maksimal 5 langkah.</p>
        <div class="seg biz-view" id="htTab"><button type="button" data-ht="sewa" class="active">Cara Sewa</button><button type="button" data-ht="beli">Cara Beli</button></div>
        <div id="htList" class="ht-list"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button type="button" class="btn btn-light btn-sm" id="htAdd"><i class="fa-solid fa-plus"></i> Tambah langkah</button><button type="button" class="btn btn-ghost btn-sm" id="htReset"><i class="fa-solid fa-rotate-left"></i> Kembalikan ke bawaan</button></div>
      </div>${saveBar('saveHt')}`;
      draw();
      $('#cfgMain').onclick = (e) => { const a = e.target.closest('[data-pin]'); if (a) { setPin(a.dataset.pin, true); return; } const r = e.target.closest('[data-unpin]'); if (r) setPin(r.dataset.unpin, false); };
      $('#cfgMain').onchange = (e) => { if (e.target.id === 'hbPick' && e.target.value) setPin(e.target.value, true); };
      /* Editor tata cara sewa / beli */
      const ICONS = [['fa-calendar-days', 'Kalender'], ['fa-magnifying-glass', 'Cari'], ['fa-bag-shopping', 'Tas belanja'], ['fa-cart-shopping', 'Keranjang'], ['fa-clipboard', 'Form'], ['fa-credit-card', 'Pembayaran'], ['fa-qrcode', 'QRIS'], ['fa-receipt', 'Nota'], ['fa-box', 'Paket/kemas'], ['fa-store', 'Toko'], ['fa-person-hiking', 'Pendaki'], ['fa-campground', 'Tenda'], ['fa-rotate-left', 'Kembali'], ['fa-circle-check', 'Selesai']];
      const ht = JSON.parse(JSON.stringify(S().howto || {})); let htK = 'sewa';
      const drawHt = () => {
        $('#htList').innerHTML = (ht[htK] || []).map((x, i) => `<div class="ht-row"><span class="ht-n">${i + 1}</span>
          <select class="select" data-hi="${i}" data-hf="icon">${ICONS.map(([v, l]) => `<option value="${v}" ${x.icon === v ? 'selected' : ''}>${l}</option>`).join('')}</select><i class="fa-solid ${esc(x.icon)} ht-ic"></i>
          <input class="input" data-hi="${i}" data-hf="title" value="${esc(x.title)}" maxlength="30" placeholder="Judul langkah">
          <input class="input ht-text" data-hi="${i}" data-hf="text" value="${esc(x.text)}" maxlength="120" placeholder="Penjelasan singkat">
          <span class="ht-mv"><button type="button" class="icon-btn sm" data-hup="${i}" ${i ? '' : 'disabled'} aria-label="Naikkan"><i class="fa-solid fa-arrow-up"></i></button><button type="button" class="icon-btn sm" data-hdel="${i}" aria-label="Hapus" ${(ht[htK] || []).length <= 2 ? 'disabled' : ''}><i class="fa-solid fa-trash-can"></i></button></span></div>`).join('');
        $('#htAdd').disabled = (ht[htK] || []).length >= 5;
      };
      drawHt();
      $('#htTab').addEventListener('click', (e) => { const b = e.target.closest('[data-ht]'); if (!b) return; htK = b.dataset.ht; $$('#htTab [data-ht]').forEach((x) => x.classList.toggle('active', x === b)); drawHt(); });
      $('#htList').addEventListener('input', (e) => { const i = e.target.dataset.hi; if (i == null) return; ht[htK][+i][e.target.dataset.hf] = e.target.value; if (e.target.dataset.hf === 'icon') drawHt(); });
      $('#htList').addEventListener('change', (e) => { if (e.target.dataset.hf === 'icon') { ht[htK][+e.target.dataset.hi].icon = e.target.value; drawHt(); } });
      $('#htList').addEventListener('click', (e) => { const u = e.target.closest('[data-hup]'); if (u) { const i = +u.dataset.hup; [ht[htK][i - 1], ht[htK][i]] = [ht[htK][i], ht[htK][i - 1]]; drawHt(); } const d = e.target.closest('[data-hdel]'); if (d) { ht[htK].splice(+d.dataset.hdel, 1); drawHt(); } });
      $('#htAdd').addEventListener('click', () => { ht[htK].push({ icon: 'fa-circle-check', title: '', text: '' }); drawHt(); });
      $('#htReset').addEventListener('click', () => { ht[htK] = JSON.parse(JSON.stringify(Ann.DEFAULT_SETTINGS.howto[htK])); drawHt(); toast('Langkah dikembalikan ke bawaan (belum disimpan).'); });
      $('#saveHt').addEventListener('click', () => {
        for (const k of ['sewa', 'beli']) { if ((ht[k] || []).some((x) => !String(x.title).trim() || !String(x.text).trim())) { toast(`Lengkapi judul & penjelasan semua langkah ${k === 'sewa' ? 'Cara Sewa' : 'Cara Beli'}.`, 'err'); return; } }
        const fmt = (v) => (v || []).map((x, i) => `${i + 1}. ${x.title}`).join(' · ');
        cfgSave(Object.assign({}, S(), { howto: { sewa: ht.sewa, beli: ht.beli } }), 'Mengubah tata cara sewa/beli di beranda', [['howto', 'Tata cara', (v) => `Sewa: ${fmt(v && v.sewa)} | Beli: ${fmt(v && v.beli)}`]]);
      });
    },
    /* ---------- Aturan rental ---------- */
    rental() {
      const st = S();
      $('#cfgMain').innerHTML = head('Aturan Rental', 'Dipakai otomatis saat customer booking, di keranjang, nota, dan halaman Tentang Kami.') + `<div class="panel"><form id="rf" novalidate>
        <div class="grid-3">
          <div class="field"><label>Minimal DP (%)</label><input class="input" type="number" min="10" max="100" name="dpPercent" value="${st.dpPercent}"><span class="hint">Dibayar customer untuk mengunci booking.</span></div>
          <div class="field"><label>Batas waktu bayar DP (jam)</label><input class="input" type="number" min="1" max="48" name="payWindowHours" value="${st.payWindowHours || 1}"><span class="hint">Lewat batas ini, booking yang belum dibayar dibatalkan otomatis.</span></div>
          <div class="field"><label>Maksimal lama sewa (malam)</label><input class="input" type="number" min="1" max="60" name="maxRentDays" value="${st.maxRentDays || 14}"></div>
          <div class="field"><label>Waktu pelunasan sisa sewa</label><select class="select" name="settleWhen"><option value="keduanya" ${(st.settleWhen || 'keduanya') === 'keduanya' ? 'selected' : ''}>Boleh saat ambil barang atau saat barang kembali</option><option value="ambil" ${st.settleWhen === 'ambil' ? 'selected' : ''}>Wajib lunas saat ambil barang</option></select><span class="hint">Barang yang sudah kembali tapi belum lunas tercatat sebagai piutang di Dashboard.</span></div>
          <div class="field"><label>Jam batas pengembalian</label><input class="input" type="time" name="returnTime" value="${st.returnTime || '22:00'}"><span class="hint">Sesuai price list: jam tutup toko 22.00 WIB.</span></div>
        </div>
        <label class="chk-line" style="margin-top:0"><input type="checkbox" name="lateAfterReturnTime" ${st.lateAfterReturnTime ? 'checked' : ''}> Barang yang kembali di hari terakhir <b>setelah jam batas</b> dihitung terlambat 1 hari</label>
        <h4 class="cfg-sub">Ketentuan rental (tampil di halaman Ketentuan)</h4>${listEditor('terms', st.rentalTerms, 'Contoh: Penyewa wajib menyerahkan KTP asli')}
        <h4 class="cfg-sub">Ketentuan paket tektok (tampil di halaman Ketentuan &amp; Paket Sewa)</h4>${listEditor('tektokT', st.tektokTerms || [], 'Contoh: Paket tektok khusus sewa 1 malam')}
      </form></div>${saveBar('saveRental')}
      <div class="panel" style="margin-top:18px" id="durPanel"></div>
      <div class="panel" style="margin-top:18px" id="discPanel"></div>`;
      drawDur(); drawDisc();
      $('#saveRental').addEventListener('click', () => {
        const F = $('#rf'), E = F.elements;
        if (!validate(F, { dpPercent: (v) => (!(+v >= 10 && +v <= 100) ? 'Isi 10–100.' : ''), payWindowHours: (v) => (!(+v >= 1 && +v <= 48) ? 'Isi 1–48 jam.' : ''), maxRentDays: (v) => (!(+v >= 1) ? 'Minimal 1.' : ''), returnTime: (v) => (!v ? 'Isi jam.' : '') })) return;
        const next = Object.assign({}, S(), { dpPercent: +E.dpPercent.value, payWindowHours: +E.payWindowHours.value, maxRentDays: +E.maxRentDays.value, settleWhen: E.settleWhen.value, returnTime: E.returnTime.value, lateAfterReturnTime: E.lateAfterReturnTime.checked, rentalTerms: readLines('terms') , tektokTerms: readLines('tektokT')});
        cfgSave(next, 'Mengubah aturan rental', [['settleWhen', 'Waktu pelunasan', (v) => (v === 'ambil' ? 'wajib saat ambil' : 'saat ambil / saat kembali')], ['tektokTerms', 'Ketentuan paket tektok', (v) => `${(v || []).length} poin`], ['dpPercent', 'Minimal DP (%)'], ['payWindowHours', 'Batas waktu bayar DP (jam)'], ['maxRentDays', 'Maksimal lama sewa (hari)'], ['returnTime', 'Jam batas pengembalian'], ['lateAfterReturnTime', 'Terlambat bila lewat jam batas', (v) => (v ? 'Ya' : 'Tidak')], ['rentalTerms', 'Ketentuan rental', (v) => `${v.length} poin`]]);
      });
    },
    batal() {
      const st = S();
      $('#cfgMain').innerHTML = head('Pembatalan & Refund', 'Dipakai saat customer membatalkan booking dan saat staff memproses refund.') + `<div class="panel"><form id="bf" novalidate>
        <div class="grid-2">
          <div class="field"><label>Batas pembatalan dengan refund (H-)</label><input class="input" type="number" min="0" max="30" name="cancelDays" value="${st.cancelDays}"><span class="hint">Batal paling lambat H-${st.cancelDays}: DP dikembalikan. Kurang dari itu: DP hangus.</span></div>
          <div class="field"><label>DP yang dikembalikan (%)</label><input class="input" type="number" min="0" max="100" name="refundPercent" value="${st.refundPercent ?? 100}"><span class="hint">100 = dikembalikan penuh.</span></div>
        </div>
        <h4 class="cfg-sub">Kebijakan pembatalan (tampil di halaman Ketentuan)</h4>${listEditor('policy', st.cancelPolicy, 'Contoh: Pembatalan paling lambat H-2 …')}
      </form></div>${saveBar('saveBatal')}`;
      $('#saveBatal').addEventListener('click', () => {
        const F = $('#bf'), E = F.elements;
        if (!validate(F, { cancelDays: (v) => (v === '' || +v < 0 ? 'Tidak valid.' : ''), refundPercent: (v) => (!(+v >= 0 && +v <= 100) ? 'Isi 0–100.' : '') })) return;
        cfgSave(Object.assign({}, S(), { cancelDays: +E.cancelDays.value, refundPercent: +E.refundPercent.value, cancelPolicy: readLines('policy') }), 'Mengubah aturan pembatalan & refund',
          [['cancelDays', 'Batas refund (H-)'], ['refundPercent', 'DP dikembalikan (%)'], ['cancelPolicy', 'Kebijakan pembatalan', (v) => `${v.length} poin`]]);
      });
    },
    denda() {
      const st = S();
      $('#cfgMain').innerHTML = head('Aturan Denda', 'Dihitung otomatis saat staff memproses pengembalian barang.') + `<div class="panel"><form id="df" novalidate>
        <div class="field"><label>Cara menghitung denda keterlambatan</label><div class="seg-pick">
          <label><input type="radio" name="lateFeeMode" value="persen" ${st.lateFeeMode !== 'nominal' ? 'checked' : ''}><span><b>Persentase harga sewa</b><small>Contoh 100% = denda sama dengan harga sewa per malam</small></span></label>
          <label><input type="radio" name="lateFeeMode" value="nominal" ${st.lateFeeMode === 'nominal' ? 'checked' : ''}><span><b>Nominal tetap</b><small>Contoh Rp20.000 per barang per malam</small></span></label></div></div>
        <div class="grid-2">
          <div class="field" id="fPct"><label>Persentase (% harga sewa / malam)</label><input class="input" type="number" min="0" max="300" name="lateFeePercent" value="${st.lateFeePercent}"></div>
          <div class="field" id="fAmt"><label>Nominal (Rp / barang / malam)</label><input class="input" type="number" min="0" step="1000" name="lateFeeAmount" value="${st.lateFeeAmount || 0}"></div>
        </div>
        <div class="notice green" id="dPrev"></div>
        <h4 class="cfg-sub">Aturan kerusakan & kehilangan</h4>${listEditor('dmg', st.damageRules || [], 'Contoh: Hilang = mengganti 100% harga barang')}
      </form></div>${saveBar('saveDenda')}`;
      const F = $('#df'), E = F.elements;
      const prev = () => { const nom = E.lateFeeMode.value === 'nominal'; $('#fPct').hidden = nom; $('#fAmt').hidden = !nom;
        $('#dPrev').innerHTML = `<i class="fa-solid fa-calculator"></i><div>Contoh: menyewa 2 barang @ ${rupiah(50000)}/malam, terlambat 1 malam (lewat jam batas) → denda <strong>${rupiah(nom ? (+E.lateFeeAmount.value || 0) * 2 : 100000 * (+E.lateFeePercent.value || 0) / 100)}</strong>.</div>`; };
      F.addEventListener('input', prev); prev();
      $('#saveDenda').addEventListener('click', () => {
        cfgSave(Object.assign({}, S(), { lateFeeMode: E.lateFeeMode.value, lateFeePercent: +E.lateFeePercent.value || 0, lateFeeAmount: +E.lateFeeAmount.value || 0, damageRules: readLines('dmg') }), 'Mengubah aturan denda',
          [['lateFeeMode', 'Cara hitung denda', (v) => (v === 'nominal' ? 'Nominal tetap' : 'Persentase')], ['lateFeePercent', 'Denda (%)'], ['lateFeeAmount', 'Denda nominal', rupiah], ['damageRules', 'Aturan kerusakan', (v) => `${v.length} poin`]]);
      });
    },
    stok() {
      const st = S(); const q = DB.careQueue(); const wc = DB.washCats();
      $('#cfgMain').innerHTML = head('Perawatan & Stok', 'Aturan pembersihan, perawatan berkala, dan pengingat stok. Setiap barang tetap bisa punya nilai sendiri di form barang (Data Barang → Edit).') + `<div class="panel"><form id="kf" novalidate>
        <h4 class="cfg-sub" style="margin-top:0"><i class="fa-solid fa-soap" style="color:var(--g600)"></i> Wajib dicuci / dibersihkan setiap kembali</h4>
        <p class="muted" style="font-size:13px;margin:-4px 0 10px">Unit dari kategori yang dicentang otomatis masuk antrian cuci saat staff mencatat barang kembali, dan staff mendapat pengingat. Unit belum bisa diserahkan ke customer sampai ditandai bersih.</p>
        <div class="cat-checks" id="wc">${DB.categories(true).map((c) => `<label><input type="checkbox" value="${c.id}" ${wc.includes(c.id) ? 'checked' : ''}> ${esc(c.name)}</label>`).join('')}</div>
        <h4 class="cfg-sub"><i class="fa-solid fa-calendar-check" style="color:var(--g600)"></i> Perawatan berkala & stok</h4>
        <div class="grid-2">
          <div class="field"><label>Perawatan berkala setiap … kali disewa</label><input class="input" type="number" min="0" max="100" name="serviceEvery" value="${st.serviceEvery || 0}"><span class="hint"><b>0 = nonaktif</b> (bawaan). Isi angka bila ingin pengingat cek menyeluruh rutin (frame, lapisan anti air). Hanya pengingat — unit tetap bisa disewa.</span></div>
          <div class="field"><label>Stok minimum default barang jual</label><input class="input" type="number" min="0" name="minStockDefault" value="${st.minStockDefault ?? 2}"><span class="hint">Di bawah angka ini muncul di "Stok jual menipis".</span></div>
        </div>
        <div class="notice green"><i class="fa-solid fa-circle-info"></i><div>Saat ini: <b>${q.cuci.length}</b> unit perlu dicuci, <b>${q.perbaikan.length}</b> dalam perbaikan, <b>${q.berkala.length}</b> jatuh tempo perawatan berkala, <b>${DB.lowStock().length}</b> barang jual di bawah minimum. <a class="link" href="${Admin.A('perawatan')}">Buka Perawatan Unit</a></div></div>
      </form></div>${saveBar('saveStok')}`;
      $('#saveStok').addEventListener('click', () => {
        const F = $('#kf'), E = F.elements;
        if (!validate(F, { serviceEvery: (v) => (!(+v >= 0) ? 'Isi 0 atau lebih.' : '') })) return;
        const washCats = $$('#wc input:checked').map((x) => x.value);
        cfgSave(Object.assign({}, S(), { serviceEvery: +E.serviceEvery.value, minStockDefault: Math.max(0, +E.minStockDefault.value || 0), washCats }), 'Mengubah aturan perawatan & stok',
          [['washCats', 'Wajib dicuci setiap kembali', (v) => (v || []).map(catName).join(', ') || '—'], ['serviceEvery', 'Perawatan berkala tiap … kali sewa'], ['minStockDefault', 'Stok minimum default']]);
      });
    },
    keuangan() {
      const fc = S().financeCats || { in: [], out: [] };
      const FN = Object.assign({ saleShipLedger: false, saleShipKurir: true, saleShipLine: 'sale', rentShipLine: 'rent' }, S().finance || {});
      const LBL = { rent: 'Rental', sale: 'Penjualan', umum: 'Umum' };
      const finBlock = `<div class="panel" style="margin-bottom:18px"><div class="panel-h"><h3><i class="fa-solid fa-truck-fast"></i> Pencatatan ongkir</h3></div>
        <div class="field"><label>Ongkir penjualan yang <b>dikirim langsung oleh staff toko</b></label>
          <label class="chk-line"><input type="checkbox" id="sslKurir" ${FN.saleShipKurir !== false ? 'checked' : ''}> <span><b>Dicatat sebagai pemasukan lini Penjualan</b>, karena menjadi penghasilan toko <span class="pill green plain">Ketentuan mitra</span></span></label></div>
        <div class="field"><label>Ongkir penjualan <b>via ekspedisi</b> (J&amp;T, JNE, SPX, AnterAja, Grab, Gojek)</label>
          <label class="chk-line"><input type="radio" name="ssl" value="0" ${FN.saleShipLedger ? '' : 'checked'}> <span><b>Tidak dicatat di keuangan</b>: titipan customer yang diteruskan ke ekspedisi. <span class="pill green plain">Ketentuan mitra</span><br><small class="muted">Contoh: beli Rp155 rb + ongkir Rp20 rb → yang tercatat hanya Rp155 rb. Ongkir tetap tampil di invoice &amp; status bayar.</small></span></label>
          <label class="chk-line"><input type="radio" name="ssl" value="1" ${FN.saleShipLedger ? 'checked' : ''}> <span><b>Dicatat sebagai pemasukan</b> lini <select class="select sm" id="sslLine" style="width:auto;display:inline-block">${['sale', 'umum', 'rent'].map((k) => `<option value="${k}" ${FN.saleShipLine === k ? 'selected' : ''}>${LBL[k]}</option>`).join('')}</select></span></label></div>
        <div class="field" style="max-width:420px"><label>Ongkir antar-jemput &amp; jasa tenda untuk <b>sewa</b> masuk lini</label><select class="select" id="rslLine">${['rent', 'umum'].map((k) => `<option value="${k}" ${FN.rentShipLine === k ? 'selected' : ''}>${LBL[k]}${k === 'rent' ? ' (ketentuan mitra)' : ''}</option>`).join('')}</select><span class="hint">Staff toko yang mengantar / memasang tenda = penghasilan toko.</span></div>
        <button type="button" class="btn btn-primary btn-sm" id="saveFin"><i class="fa-solid fa-floppy-disk"></i> Simpan pencatatan ongkir</button></div>
        <div class="panel" style="margin-bottom:18px"><div class="panel-h"><h3><i class="fa-solid fa-sitemap"></i> Panduan lini (otomatis di form Keuangan)</h3></div>
        <div class="table-wrap" data-no-paginate><table class="table"><thead><tr><th>Lini</th><th>Pemasukan</th><th>Pengeluaran</th></tr></thead><tbody>
          <tr><td><b>Rental</b></td><td>Sewa, DP, denda, laundry, jasa tenda, ongkir sewa (otomatis)</td><td>Restock barang sewa (otomatis dari Data Barang), perawatan &amp; perbaikan (otomatis), deterjen &amp; kebutuhan laundry, bensin antar-jemput sewa, kebutuhan rental lainnya</td></tr>
          <tr><td><b>Penjualan</b></td><td>Penjualan barang (otomatis, tanpa ongkir)</td><td>Restock barang jual (otomatis dari Data Barang; jadi modal saat terjual), kemasan barang jual</td></tr>
          <tr><td><b>Umum</b></td><td>Pemasukan lain (opsional), mis. sewa lapak event</td><td>Wifi/internet, listrik &amp; air, gaji staff, sewa tempat, promosi, operasional lainnya (opsional)</td></tr>
        </tbody></table></div><p class="muted" style="font-size:12.5px;margin:8px 0 0">Laba bersih toko = Laba Rental + Laba Penjualan + (pemasukan Umum − pengeluaran Umum).</p></div>`;
      const box = (k, t, arr) => `<div class="panel"><div class="panel-h"><h3>${t}</h3></div><p class="muted" style="font-size:13px;margin:-6px 0 12px">Satu kategori per baris.</p><textarea class="textarea" id="fc-${k}" rows="8">${esc(arr.join('\n'))}</textarea></div>`;
      $('#cfgMain').innerHTML = head('Keuangan & Ongkir', 'Pilihan kategori saat staff mencatat pemasukan lain dan pengeluaran. Pemasukan dari rental, penjualan, denda, dan refund tetap tercatat otomatis.')
        + finBlock + `<div class="grid-dash" style="grid-template-columns:1fr 1fr">${box('in', 'Pemasukan lainnya', fc.in)}${box('out', 'Pengeluaran (jenis biaya)', fc.out)}</div>${saveBar('saveFc')}`;
      $('#saveFin').addEventListener('click', () => {
        const next = { saleShipLedger: $('[name=ssl]:checked').value === '1', saleShipKurir: $('#sslKurir').checked, saleShipLine: $('#sslLine').value, rentShipLine: $('#rslLine').value };
        const old = Object.assign({ saleShipLedger: false, saleShipKurir: true, saleShipLine: 'sale', rentShipLine: 'rent' }, S().finance || {});
        if (JSON.stringify(old) === JSON.stringify(next)) { toast('Tidak ada perubahan.'); return; }
        const desc = (v) => `ongkir staff toko ${v.saleShipKurir !== false ? 'dicatat' : 'tidak dicatat'} · ongkir ekspedisi ${v.saleShipLedger ? 'dicatat (lini ' + LBL[v.saleShipLine] + ')' : 'tidak dicatat'} · ongkir sewa lini ${LBL[v.rentShipLine]}`;
        DB.saveConfig('finance', next, 'Mengubah pencatatan ongkir', [{ field: 'Pencatatan ongkir', from: desc(old), to: desc(next) }]); toast('Pencatatan ongkir disimpan. Berlaku untuk rekap keuangan & dashboard.'); R.keuangan();
      });
      $('#saveFc').addEventListener('click', () => {
        const next = { in: [...new Set(lines($('#fc-in').value.replace(/,/g, '\n')))], out: [...new Set(lines($('#fc-out').value.replace(/,/g, '\n')))] };
        if (!next.in.length || !next.out.length) { toast('Masing-masing minimal satu kategori.', 'err'); return; }
        const ch = []; ['in', 'out'].forEach((k) => { if (fc[k].join('|') !== next[k].join('|')) ch.push({ field: k === 'in' ? 'Kategori pemasukan' : 'Kategori pengeluaran', from: fc[k].join(', '), to: next[k].join(', ') }); });
        if (!ch.length) { toast('Tidak ada perubahan.'); return; }
        DB.saveConfig('financeCats', next, 'Mengubah kategori keuangan', ch); toast('Kategori keuangan disimpan.'); R.keuangan();
      });
    },
    /* ---------- Form & field ---------- */
    form() {
      const f = JSON.parse(JSON.stringify(S().forms || {}));
      f.pickup = Object.assign({ note: 'opsional', photo: 'opsional', idCard: 'wajib', custom: [] }, f.pickup);
      f.return = Object.assign({ note: 'opsional', photo: 'opsional', custom: [] }, f.return);
      const BUILT = { pickup: [['idCard', 'Identitas jaminan (KTP/KTM/SIM)'], ['photo', 'Foto barang saat keluar'], ['note', 'Catatan']], return: [['photo', 'Foto kondisi barang'], ['note', 'Catatan pemeriksaan']] };
      /* Versi ringkas: Owner hanya mengatur isian bawaan (Wajib / Opsional / Sembunyikan). Tambah field sendiri ditiadakan;
         "Kelengkapan sudah dicek" kini isian tetap. Field tambahan lama tidak dipakai lagi, datanya di booking lama tetap tampil. */
      const FIX = { pickup: ['Unit yang diserahkan', 'Kelengkapan sudah dicek bersama customer', 'Pelunasan diterima'], return: ['Tanggal & jam kembali', 'Kondisi barang', 'Biaya kerusakan (bila ada)'] };
      const oldCustom = (f.pickup.custom || []).length + (f.return.custom || []).length;
      const TYPES = [['teks', 'Teks'], ['angka', 'Angka'], ['pilihan', 'Pilihan'], ['centang', 'Centang (konfirmasi)'], ['foto', 'Foto']];
      const card = (k, t) => `<div class="panel form-cfg"><div class="panel-h"><h3>${t}</h3></div>
        <div class="fc-list">${FIX[k].map((n) => `<div class="fc-row"><span>${n}</span><span class="pill green plain">Selalu wajib</span></div>`).join('')}
        ${BUILT[k].map(([key, n]) => `<div class="fc-row"><span>${n}</span><div class="seg sm">${MODES.map(([m, l]) => `<button type="button" data-f="${k}|${key}|${m}" class="${f[k][key] === m ? 'active' : ''}">${l}</button>`).join('')}</div></div>`).join('')}</div>
        </div>`;
      const draw = () => { $('#formCards').innerHTML = card('pickup', '<i class="fa-solid fa-box-open" style="color:var(--g600)"></i> Barang keluar') + card('return', '<i class="fa-solid fa-rotate-left" style="color:var(--g600)"></i> Pengembalian barang'); };
      $('#cfgMain').innerHTML = head('Form & Field Staff', 'Atur isian di form Catat barang keluar & Proses pengembalian: Wajib, Opsional, atau Sembunyikan. Foto bawaannya opsional; ubah ke Wajib bila memang diperlukan (mis. saat sering ada kerusakan).')
        + (oldCustom ? `<div class="notice" style="margin-bottom:14px"><i class="fa-solid fa-circle-info"></i><div>${oldCustom} field tambahan buatan sendiri tidak dipakai lagi di form staff. Data yang sudah tercatat di booking lama tetap tampil di detail booking.</div></div>` : '')
        + `<div class="grid-dash" style="grid-template-columns:1fr 1fr" id="formCards"></div>${saveBar('saveForm')}
          <div class="cfg-block" style="margin-top:18px"><h3><i class="fa-regular fa-id-card"></i> Jenis kartu identitas jaminan</h3>
            <p class="muted" style="font-size:12.5px;margin:-4px 0 10px">Pilihan di kasir, catat barang keluar, dan checkout customer. Pilihan <b>Lainnya</b> (ketik manual, mis. Paspor) selalu tersedia.</p>
            <div class="field" style="max-width:520px"><input class="input" id="idTypes" value="${esc(DB.idTypes().join(', '))}" placeholder="KTP, KTM, SIM, Kartu Pelajar"><span class="hint">Pisahkan dengan koma.</span></div>
            <button type="button" class="btn btn-primary btn-sm" id="saveIdT"><i class="fa-solid fa-floppy-disk"></i> Simpan jenis identitas</button></div>`;
      draw();
      const box = $('#formCards');
      box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-f]'); if (b) { const [k, key, m] = b.dataset.f.split('|'); f[k][key] = m; draw(); return; }
      });
      $('#saveIdT').addEventListener('click', () => { const L = [...new Set(lines($('#idTypes').value).filter((x) => !/^lain/i.test(x)))];
        if (!L.length) { toast('Isi minimal satu jenis identitas.', 'err'); return; }
        const old = DB.idTypes(); if (old.join('|') === L.join('|')) { toast('Tidak ada perubahan.'); return; }
        DB.saveConfig('idTypes', L, 'Mengubah jenis kartu identitas jaminan', [{ field: 'Jenis identitas', from: old.join(', '), to: L.join(', ') }]); toast('Jenis identitas disimpan.'); R.form(); });
      $('#saveForm').addEventListener('click', () => {
        for (const k of ['pickup', 'return']) f[k].custom = []; /* field tambahan ditiadakan */
        const old = S().forms || {}; const KL = { note: 'Catatan', photo: 'Foto', idCard: 'Identitas jaminan' }; const desc = (x) => { const o = x || {}; return [...Object.entries(o).filter(([k]) => k !== 'custom').map(([k, v]) => `${KL[k] || k}: ${v}`), ...(o.custom || []).map((c) => `+${c.label}${c.required ? '*' : ''}`)].join(', '); };
        const ch = [['pickup', 'Form barang keluar'], ['return', 'Form pengembalian']].filter(([k]) => desc(old[k]) !== desc(f[k])).map(([k, l]) => ({ field: l, from: desc(old[k]), to: desc(f[k]) }));
        if (!ch.length) { toast('Tidak ada perubahan.'); return; }
        DB.saveConfig('forms', f, 'Mengubah form & field staff', ch); toast('Form staff disimpan.'); R.form();
      });
    },
    /* ---------- SOP ---------- */
    sop() {
      const L = DB.sops();
      $('#cfgMain').innerHTML = head('SOP & Peraturan Staff', 'Tampil di menu SOP staff, di dashboard (yang disematkan), dan bisa dibuka lewat tautan “Lihat SOP” di form terkait (misalnya SOP pengembalian saat staff memproses pengembalian).', '<button class="btn btn-primary btn-sm" id="addSop"><i class="fa-solid fa-plus"></i> Tambah SOP</button>')
        + `<div class="sop-list">${L.map((x) => `<article class="sop-card ${x.active === false ? 'row-off' : ''}"><div class="sop-h"><span class="pill blue plain">${CTX[x.context] || x.context}</span>${x.pinned ? '<span class="pill amber plain"><i class="fa-solid fa-thumbtack"></i> Disematkan</span>' : ''}${x.active === false ? '<span class="pill gray plain">Diarsipkan</span>' : ''}</div>
          <h3>${esc(x.title)}</h3><p>${esc(x.body)}</p><div class="acts" style="justify-content:flex-start"><button class="btn btn-light btn-xs" data-sedit="${x.id}"><i class="fa-solid fa-pen"></i> Edit</button><button class="btn btn-light btn-xs" data-stoggle="${x.id}">${x.active === false ? 'Aktifkan' : 'Arsipkan'}</button>${DEL_BTN('sdel', x.id, 'Hapus SOP ini')}</div></article>`).join('') || '<p class="muted">Belum ada SOP.</p>'}</div>`;
      $('#addSop').addEventListener('click', () => sopForm());
    },
  };

  function cfgSave(next, action, fields) {
    const old = S(); const ch = fields.filter(([k]) => JSON.stringify(old[k]) !== JSON.stringify(next[k])).map(([k, l, f]) => ({ field: l, from: f ? f(old[k] ?? '') : String(old[k] ?? ''), to: f ? f(next[k]) : String(next[k]) }));
    if (!ch.length) { toast('Tidak ada perubahan.'); return; }
    /* DB.set → write('settings') → perubahan otomatis terkirim ke server (api/sync/settings) */
    DB.set('settings', next); DB.audit({ type: 'konfigurasi', action, changes: ch }); toast('Konfigurasi disimpan.'); R[cur]();
  }

  function catForm(c) {
    const isNew = !c; c = c || { id: '', name: '', img: 'assets/img/categories/tenda.jpg', active: true }; let img = c.img;
    const m = modal({ guard: true, title: isNew ? 'Tambah kategori' : 'Edit kategori', body: `<form id="cf" novalidate>
      <div class="field"><label>Nama kategori</label><input class="input" name="cname" value="${esc(c.name)}" placeholder="Contoh: Peralatan Hiking"></div>
      <div class="field"><label>Gambar kategori</label><div style="display:flex;gap:12px;align-items:center"><img id="cPrev" src="${asset(img)}" style="width:72px;height:72px;object-fit:cover;border-radius:10px"><label class="btn btn-light btn-sm" style="cursor:pointer"><i class="fa-solid fa-upload"></i> Ganti gambar<input type="file" accept="image/*" id="cImg" hidden></label></div></div>
      <p class="muted" style="font-size:12.5px">Atribut untuk kategori ini diatur di bagian <a href="javascript:void(0)" id="goAtribut" style="color:var(--g700);font-weight:600;text-decoration:underline">Atribut Barang</a>.</p></form>`,
      foot: '<button class="btn btn-light" data-close>Batal</button><button class="btn btn-primary" id="cSave">Simpan</button>' });
    m.$('#cImg').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; e.target.value = ''; const out = await UI.cropImage(f, { aspect: 1, size: 600, title: 'Atur gambar kategori' }); if (!out) return; img = out; m.$('#cPrev').src = img; });
    /* requestClose (bukan close langsung): kalau form ini sudah diubah tapi belum disimpan, tetap tanya dulu
       sebelum ikut pindah ke tab Atribut -- konsisten dengan peringatan "Perubahan belum disimpan" di modal lain. */
    m.$('#goAtribut').addEventListener('click', () => m.requestClose(() => go('atribut')));
    m.$('#cSave').addEventListener('click', () => {
      const F = m.$('#cf'); if (!validate(F, { cname: (v) => (v.length < 3 ? 'Nama minimal 3 karakter.' : '') })) return;
      const name = F.elements.cname.value.trim();
      if (isNew) { let id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); if (DB.categories(true).some((x) => x.id === id)) id += '-' + Date.now().toString(36).slice(-3); DB.saveCategory({ id, name, img, active: true }); }
      else DB.saveCategory(Object.assign({}, c, { name, img }));
      m.close(); toast('Kategori disimpan.'); R.kategori();
    });
  }

  /* ---------- Varian barang: dikumpulkan otomatis dari data barang + daftar saran ----------
     Kelompok = nama varian (label) yang sama persis, mis. "Warna", "Ukuran pakaian". Satu barang bisa punya 2 sumbu (label & label2). */
  const vNorm = (t) => String(t || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const ACTIVE_BK = ['menunggu_pembayaran', 'menunggu_konfirmasi', 'dikonfirmasi', 'disewa'];
  const bookedSize = (pid, size) => DB.bookings().filter((b) => ACTIVE_BK.includes(b.status)).some((b) => (b.items || []).some((it) => (it.components || [{ productId: it.refId, size: it.size }]).some((c) => c.productId === pid && c.size === size)));
  function variantGroups() {
    const M = new Map();
    const grp = (label) => { const k = vNorm(label); if (!M.has(k)) M.set(k, { key: k, name: String(label).trim(), attr: null, vals: new Map(), prods: [], cats: new Set() }); return M.get(k); };
    productsRaw().forEach((p) => {
      if (!DB.hasVariant(p)) return;
      const V = p.variant; const axes = [[V.label, 0], ...(V.label2 ? [[V.label2, 1]] : [])];
      axes.forEach(([lbl, ax]) => {
        if (!lbl) return; const g = grp(lbl); g.prods.push({ p, ax }); g.cats.add(p.cat);
        [...new Set(V.options.map((o) => String(DB.vParts(p, o.name)[ax] || '')))].filter(Boolean).forEach((v) => {
          const vk = vNorm(v); if (!g.vals.has(vk)) g.vals.set(vk, { v, prods: [], cats: new Set() });
          const e = g.vals.get(vk); if (!e.prods.includes(p)) e.prods.push(p); e.cats.add(p.cat);
        });
      });
    });
    DB.attributes(true).filter((a) => a.variant && a.type === 'pilihan').forEach((a) => {
      const g = grp(a.name); g.attr = a; g.name = a.name;
      (a.values || []).forEach((v) => { const vk = vNorm(v); if (!g.vals.has(vk)) g.vals.set(vk, { v, prods: [], cats: new Set() }); g.vals.get(vk).sug = true; });
    });
    return [...M.values()].map((g) => Object.assign(g, { values: [...g.vals.values()], cats: [...g.cats] })).sort((a, b) => b.prods.length - a.prods.length || a.name.localeCompare(b.name));
  }
  /* Simpan daftar saran (atribut bertanda varian) untuk kelompok ini; dibuat bila belum ada.
     Catatan: dulu baris ini selalu me-reset `a.cats = []` (balik ke "semua kategori") setiap kali daftar
     saran diubah -- jadi pengaturan "berlaku untuk kategori apa" yang sudah diatur lewat saveVgCats() di
     bawah kehapus diam-diam begitu pilihan varian disunting. Sekarang `cats` tidak disentuh di sini sama
     sekali; hanya saveVgCats() yang boleh mengubahnya. */
  function saveSuggest(g, values, msg) {
    const all = DB.attributes(true); let a = g.attr && all.find((x) => x.id === g.attr.id);
    if (!a) { a = { id: 'at-' + Date.now().toString(36), name: g.name, type: 'pilihan', values: [], variant: true, cats: [], required: false, active: true }; all.push(a); }
    const old = (a.values || []).join(', '); a.values = values; a.variant = true;
    DB.saveConfig('attributes', all, msg, [{ field: `Saran ${g.name}`, from: old, to: values.join(', ') }]);
    g.attr = a;
  }
  /* Simpan pembatasan kategori untuk kelompok varian ini ("semua kategori" = cats []). Dibuat bila belum
     ada daftar saran sama sekali -- nilai yang sedang dipakai barang (g.values) dipindah jadi daftar saran
     awal, supaya pembatasan kategori ada tempat untuk disimpan. */
  function saveVgCats(g, cats) {
    const all = DB.attributes(true); let a = g.attr && all.find((x) => x.id === g.attr.id);
    if (!a) { a = { id: 'at-' + Date.now().toString(36), name: g.name, type: 'pilihan', values: g.values.map((v) => v.v), variant: true, cats: [], required: false, active: true }; all.push(a); }
    const old = (a.cats || []).length ? a.cats.map(catName).join(', ') : 'Semua kategori';
    a.cats = cats; a.variant = true;
    const neu = cats.length ? cats.map(catName).join(', ') : 'Semua kategori';
    DB.saveConfig('attributes', all, `Mengubah kategori varian ${g.name}: ${old} → ${neu}`, [{ field: `Berlaku untuk kategori (varian ${g.name})`, from: old, to: neu }]);
    g.attr = a;
  }
  /* Ganti nama satu pilihan di semua barang (mis. "merah" → "Merah"). Ikut: nama opsi, stok, harga, foto varian, unit fisik. */
  function renameValue(g, from, to) {
    const blocks = [], targets = [];
    g.prods.forEach(({ p, ax }) => {
      const opts = p.variant.options.filter((o) => vNorm(DB.vParts(p, o.name)[ax]) === vNorm(from)); if (!opts.length) return;
      if (p.variant.options.some((o) => vNorm(DB.vParts(p, o.name)[ax]) === vNorm(to)) && vNorm(from) !== vNorm(to)) { blocks.push(`${p.name} sudah punya pilihan "${to}"`); return; }
      if (opts.some((o) => bookedSize(p.id, o.name))) { blocks.push(`${p.name} sedang dipakai booking aktif`); return; }
      targets.push({ p, ax });
    });
    if (blocks.length) return { ok: false, msg: blocks.slice(0, 3).join('; ') + (blocks.length > 3 ? `, dan ${blocks.length - 3} lainnya` : '') };
    targets.forEach(({ p: p0, ax }) => {
      const p = JSON.parse(JSON.stringify(DB.get('products').find((x) => x.id === p0.id))); const two = !!p.variant.label2; const map = {};
      p.variant.options.forEach((o) => { const parts = DB.vParts(p, o.name).map(String); if (vNorm(parts[ax]) !== vNorm(from)) return;
        parts[ax] = to; const nn = two ? `${parts[0]}${DB.VSEP}${parts[1]}` : parts[0]; map[o.name] = nn; o.name = nn; if (two) { o.v1 = parts[0]; o.v2 = parts[1]; } });
      if (ax === (+p.variant.imgAxis === 2 ? 1 : 0) && p.variant.imgs) Object.keys(p.variant.imgs).forEach((k) => { if (vNorm(k) === vNorm(from)) { const v = p.variant.imgs[k]; delete p.variant.imgs[k]; p.variant.imgs[to] = v; } });
      (p.units || []).forEach((u) => { if (map[u.size]) u.size = map[u.size]; });
      DB.saveProduct(p);
    });
    if (g.attr) { const vals = (g.attr.values || []).map((v) => (vNorm(v) === vNorm(from) ? to : v)); saveSuggest(g, [...new Set(vals)], `Mengganti pilihan varian ${g.name}: "${from}" → "${to}"`); }
    DB.audit({ type: 'barang', action: `Mengganti nama pilihan varian ${g.name}: "${from}" → "${to}" di ${targets.length} barang`, changes: [{ field: g.name, from, to }] });
    return { ok: true, n: targets.length };
  }
  function renameGroup(g, to) {
    g.prods.forEach(({ p: p0, ax }) => { const p = JSON.parse(JSON.stringify(DB.get('products').find((x) => x.id === p0.id))); if (ax === 0) p.variant.label = to; else p.variant.label2 = to; DB.saveProduct(p); });
    if (g.attr) { const all = DB.attributes(true); const a = all.find((x) => x.id === g.attr.id); if (a) { const old = a.name; a.name = to; DB.saveConfig('attributes', all, `Mengganti nama varian "${old}" → "${to}"`, [{ field: 'Nama', from: old, to }]); } }
    DB.audit({ type: 'barang', action: `Mengganti nama jenis varian "${g.name}" → "${to}" di ${g.prods.length} barang`, changes: [{ field: 'Jenis varian', from: g.name, to }] });
  }
  function vgNew() {
    const m = modal({ guard: true, title: 'Tambah jenis varian', body: `<p class="muted" style="margin:0 0 10px;font-size:13px">Jenis varian baru jadi <b>daftar saran</b> di form barang (tombol isi cepat). Varian juga bisa langsung diketik di form barang tanpa lewat sini.</p>
      <div class="field"><label>Nama jenis varian</label><input class="input" id="vgN" placeholder="Contoh: Warna, Ukuran pakaian, Model" maxlength="30"></div>
      <div class="field"><label>Pilihan <span class="opt">(pisahkan dengan koma)</span></label><input class="input" id="vgV" placeholder="Contoh: Hitam, Navy, Hijau Army"></div>`,
      foot: '<button class="btn btn-light" data-close>Batal</button><button class="btn btn-primary" id="vgOk"><i class="fa-solid fa-floppy-disk"></i> Simpan</button>' });
    m.$('#vgOk').addEventListener('click', () => {
      const n = m.$('#vgN').value.trim().replace(/\s+/g, ' '); const vals = [...new Set(m.$('#vgV').value.split(',').map((x) => x.trim().replace(/\//g, '-')).filter(Boolean))];
      if (n.length < 2) { toast('Isi nama jenis varian.', 'err'); return; }
      const g0 = variantGroups().find((g) => g.key === vNorm(n));
      if (g0 && g0.attr) { toast(`Jenis varian "${g0.name}" sudah ada. Buka Detail untuk menambah pilihan.`, 'err'); return; }
      saveSuggest(g0 || { name: n, attr: null }, vals, `Menambahkan jenis varian "${n}"`); m.close(); toast('Jenis varian ditambahkan.'); R.atribut();
    });
  }
  function vgDetail(key) {
    const g = variantGroups().find((x) => x.key === key); if (!g) { R.atribut(); return; }
    const sugSet = new Set((g.attr ? g.attr.values : []).map(vNorm));
    const catList = DB.categories(true);
    const restrictCats = (g.attr && g.attr.cats) || [];
    const vgCatAllInit = !restrictCats.length;
    const m = modal({ guard: true, title: `Varian · ${esc(g.name)}`, size: 'lg', body: `
      <div class="vg-head"><div><small class="muted">Nama jenis varian</small><div class="vg-name"><b>${esc(g.name)}</b><button type="button" class="btn btn-light btn-xs" id="vgRen"><i class="fa-solid fa-pen"></i> Ubah nama</button></div></div>
        <div class="vg-stats"><span><b>${g.values.length}</b> pilihan</span><span><b>${g.prods.length}</b> barang</span><span><b>${g.cats.length}</b> kategori</span></div></div>
      <h4 class="cfg-sub">Pilihan</h4>
      <div class="table-wrap"><table class="table"><thead><tr><th>Pilihan</th><th>Dipakai</th><th>Saran di form</th><th class="num">Aksi</th></tr></thead><tbody>
        ${g.values.map((v) => `<tr><td><b>${esc(v.v)}</b></td><td>${v.prods.length ? `${v.prods.length} barang <small>${[...v.cats].map((c) => esc(catName(c))).join(', ')}</small>` : '<span class="muted">Belum dipakai</span>'}</td>
          <td><label class="chk-line" style="margin:0"><input type="checkbox" data-sug="${esc(v.v)}" ${sugSet.has(vNorm(v.v)) ? 'checked' : ''}> <span style="font-size:13px">Tampilkan</span></label></td>
          <td class="num"><div class="acts"><button class="btn btn-light btn-xs" data-vren="${esc(v.v)}"><i class="fa-solid fa-pen"></i> Ubah nama</button><button class="btn btn-light btn-xs" data-vdelv="${esc(v.v)}" style="color:#b42318"><i class="fa-solid fa-trash-can"></i></button></div></td></tr>`).join('')}
      </tbody></table></div>
      <div class="var2-add" style="margin-top:10px"><input class="input" id="vgAdd" placeholder="Tambah pilihan ke saran, mis. Navy" maxlength="30"><button type="button" class="btn btn-light btn-xs" id="vgAddB"><i class="fa-solid fa-plus"></i> Tambah</button></div>
      <h4 class="cfg-sub">Bisa dipakai di kategori</h4>
      <p class="muted" style="font-size:12.5px;margin:0 0 8px">Menentukan kategori mana saja yang akan melihat "${esc(g.name)}" sebagai saran jenis varian saat mengisi form Tambah/Edit barang.</p>
      <div class="af-seg" id="vgCatMode"><button type="button" data-cm="all" class="${vgCatAllInit ? 'on' : ''}">Semua kategori</button><button type="button" data-cm="some" class="${vgCatAllInit ? '' : 'on'}">Kategori tertentu</button></div>
      <div class="cat-checks" id="vgCatBox" ${vgCatAllInit ? 'hidden' : ''}>${catList.map((c) => `<label><input type="checkbox" value="${c.id}" ${restrictCats.includes(c.id) ? 'checked' : ''}> ${esc(c.name)}</label>`).join('')}</div>
      <h4 class="cfg-sub">Dipakai di kategori</h4>
      <p class="muted" style="font-size:12.5px;margin:0 0 8px">Kategori barang yang <b>sudah benar-benar memakai</b> varian ini (dihitung otomatis dari Data Barang, bukan pengaturan).</p>
      <div class="chips">${g.cats.length ? g.cats.map((c) => `<span>${esc(catName(c))} <b>${g.prods.filter((x) => x.p.cat === c).length}</b></span>`).join('') : '<span class="none">Belum dipakai barang</span>'}</div>
      <h4 class="cfg-sub">Barang yang memakai</h4>
      ${g.prods.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Barang</th><th>Kategori</th><th>Pilihan</th><th class="num"></th></tr></thead><tbody>
        ${g.prods.map(({ p, ax }) => `<tr><td><div class="prod"><img src="${asset(p.img)}" alt="" loading="lazy"><div><strong>${esc(p.name)}</strong><small>${p.rent ? 'Barang sewa' : 'Barang jual'}${p.active === false ? ' · nonaktif' : ''}</small></div></div></td><td>${esc(catName(p.cat))}</td>
          <td style="max-width:240px"><div class="chips">${[...new Set(p.variant.options.map((o) => String(DB.vParts(p, o.name)[ax] || '')))].filter(Boolean).map((v) => `<span>${esc(v)}</span>`).join('')}</div></td>
          <td class="num"><a class="btn btn-light btn-xs" href="${UI.url('admin/barang?edit=' + encodeURIComponent(p.id) + (p.rent ? '' : '&jenis=jual'))}"><i class="fa-solid fa-pen"></i> Edit barang</a></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">Belum ada barang yang memakai varian ini.</p>'}
      ${!g.prods.length && g.attr ? `<div style="margin-top:14px"><button class="btn btn-light btn-sm" id="vgDel" style="color:#b42318"><i class="fa-solid fa-trash-can"></i> Hapus jenis varian ini</button></div>` : ''}`,
      foot: '<button class="btn btn-light" data-close>Tutup</button>' });
    const reopen = () => { m.close(); setTimeout(() => { R.atribut(); vgDetail(variantGroups().some((x) => x.key === key) ? key : vNorm(g.name)); }, 240); };
    const ask = (title, value) => new Promise((res) => { const q = modal({ guard: true, title, body: `<div class="field"><input class="input" id="askV" value="${esc(value)}" maxlength="30"></div>`, foot: '<button class="btn btn-light" data-close>Batal</button><button class="btn btn-primary" id="askOk">Simpan</button>' });
      const done = () => { const v = q.$('#askV').value.trim().replace(/\s+/g, ' ').replace(/\//g, '-'); q.close(); res(v); };
      q.$('#askOk').addEventListener('click', done); q.$('#askV').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); done(); } }); q.el.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) res(null); }); setTimeout(() => q.$('#askV').select(), 50); });
    m.$('#vgRen').addEventListener('click', async () => { const to = await ask(`Ubah nama jenis varian "${g.name}"`, g.name); if (!to || to === g.name) return; if (to.length < 2) { toast('Nama terlalu pendek.', 'err'); return; }
      renameGroup(g, to); toast(`Nama varian diganti di ${g.prods.length} barang.`); m.close(); setTimeout(() => { R.atribut(); vgDetail(vNorm(to)); }, 240); });
    let vgCatAll = vgCatAllInit;
    m.$('#vgCatMode').addEventListener('click', (e) => {
      const b = e.target.closest('[data-cm]'); if (!b) return;
      vgCatAll = b.dataset.cm === 'all'; m.$$('#vgCatMode button').forEach((x) => x.classList.toggle('on', x === b)); m.$('#vgCatBox').hidden = vgCatAll;
      saveVgCats(g, vgCatAll ? [] : [...m.$$('#vgCatBox input:checked')].map((x) => x.value));
      toast(vgCatAll ? `"${g.name}" jadi saran di semua kategori.` : 'Centang kategori yang dipakai di bawah.');
    });
    m.el.addEventListener('change', (e) => {
      const vc = e.target.closest('#vgCatBox input[type=checkbox]');
      if (vc) { saveVgCats(g, [...m.$$('#vgCatBox input:checked')].map((x) => x.value)); toast('Pengaturan kategori disimpan.'); return; }
      const c = e.target.closest('[data-sug]'); if (!c) return; const v = c.dataset.sug; const cur = (g.attr ? g.attr.values : []).filter((x) => vNorm(x) !== vNorm(v));
      saveSuggest(g, c.checked ? [...cur, v] : cur, `${c.checked ? 'Menambah' : 'Mengeluarkan'} "${v}" ${c.checked ? 'ke' : 'dari'} saran varian ${g.name}`); g.attr = DB.attributes(true).find((x) => x.variant && vNorm(x.name) === key) || g.attr; toast(c.checked ? `"${v}" tampil sebagai saran.` : `"${v}" dikeluarkan dari saran.`); });
    m.el.addEventListener('click', async (e) => {
      const rn = e.target.closest('[data-vren]'); if (rn) { const from = rn.dataset.vren; const to = await ask(`Ubah nama pilihan "${from}"`, from); if (!to || to === from) return;
        const r = renameValue(g, from, to); if (!r.ok) { toast('Tidak bisa diganti: ' + r.msg + '.', 'err'); return; } toast(`"${from}" diganti jadi "${to}" di ${r.n} barang.`); reopen(); return; }
      const dv = e.target.closest('[data-vdelv]'); if (dv) { const v = g.values.find((x) => x.v === dv.dataset.vdelv);
        if (v.prods.length) { toast(`"${v.v}" masih dipakai: ${v.prods.slice(0, 3).map((p) => p.name).join(', ')}${v.prods.length > 3 ? ` dan ${v.prods.length - 3} lainnya` : ''}. Hapus pilihan ini dari barang-barang tersebut lewat Edit barang dulu.`, 'err'); return; }
        if (!(await confirmBox({ title: `Hapus "${v.v}"?`, text: 'Pilihan ini dikeluarkan dari daftar saran varian.', ok: 'Hapus', danger: true }))) return;
        saveSuggest(g, (g.attr ? g.attr.values : []).filter((x) => vNorm(x) !== vNorm(v.v)), `Menghapus pilihan "${v.v}" dari varian ${g.name}`); toast('Pilihan dihapus.'); reopen(); return; }
      if (e.target.closest('#vgAddB')) { const vals = m.$('#vgAdd').value.split(',').map((x) => x.trim().replace(/\//g, '-')).filter(Boolean); if (!vals.length) return;
        const cur = g.attr ? [...g.attr.values] : []; vals.forEach((v) => { if (!cur.some((x) => vNorm(x) === vNorm(v))) cur.push(v); }); saveSuggest(g, cur, `Menambah saran varian ${g.name}: ${vals.join(', ')}`); toast('Ditambahkan ke saran.'); reopen(); return; }
      if (e.target.closest('#vgDel')) { if (!(await confirmBox({ title: `Hapus jenis varian "${g.name}"?`, text: 'Daftar saran ini dihapus. Tidak ada barang yang memakainya.', ok: 'Hapus', danger: true }))) return;
        const all = DB.attributes(true).filter((x) => x.id !== g.attr.id); DB.saveConfig('attributes', all, `Menghapus jenis varian "${g.name}"`, [{ field: 'Varian', from: g.name, to: '' }]); m.close(); toast('Jenis varian dihapus.'); R.atribut(); }
    });
    m.$('#vgAdd').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); m.$('#vgAddB').click(); } });
  }
  function attrForm(a, opts = {}) {
    const isNew = !a; a = a ? JSON.parse(JSON.stringify(a)) : { id: '', name: '', type: 'pilihan', values: [], variant: false, cats: [], required: false, active: true };
    const P = productsRaw(); const cats = DB.categories(true);
    /* Nilai yang dipakai barang (tidak boleh dikeluarkan). Varian 2 sumbu: nilai sumbu-1 / sumbu-2 diambil dari "M / Hitam" lewat DB.vParts */
    const usedVals = (v) => P.filter((p) => { const V = p.variant;
      if (V && V.attrId === a.id && V.options.some((o) => (V.label2 ? DB.vParts(p, o.name)[0] : o.name) === v)) return true;
      if (V && V.attrId2 === a.id && V.options.some((o) => DB.vParts(p, o.name)[1] === v)) return true;
      return !!(p.attrs && p.attrs[a.id] === v); }).length;
    /* Versi sederhana: 3 pertanyaan. Tipe selalu "pilihan" (atribut lama bertipe teks/angka tetap berlaku apa adanya).
       "Wajib diisi staff" mengikuti jawaban nomor 3 (stok terpisah → wajib). */
    const legacy = !isNew && a.type && a.type !== 'pilihan';
    const allCats = !(a.cats || []).length;
    const m = modal({ guard: true, title: isNew ? 'Tambah atribut info' : `Edit atribut · ${esc(a.name)}`, size: 'lg', body: `<form id="af" novalidate class="af-steps">
      <div class="af-q"><div class="af-b"><b>1. Nama atribut & pilihannya</b>
        <div class="field"><input class="input" name="aname" value="${esc(a.name)}" placeholder="Contoh: Ukuran sepatu"></div>
        ${legacy ? `<p class="muted" style="font-size:12.5px">Atribut ini bertipe <b>${esc(TYPE_LABEL[a.type] || a.type)}</b> (diisi bebas per barang) dan tetap berlaku seperti sebelumnya.</p>` : `<div class="field" id="valF"><div class="tag-input" id="tags"></div><input class="input" id="tagIn" placeholder="Ketik pilihan lalu tekan Enter, contoh: 39, 40, 41"><span class="hint">Pilihan yang sudah dipakai barang tidak bisa dihapus.</span></div>`}
      </div></div>
      <div class="af-q"><div class="af-b"><b>2. Untuk kategori apa?</b>
        <div class="af-seg" id="catMode"><button type="button" data-cm="all" class="${allCats ? 'on' : ''}">Semua kategori</button><button type="button" data-cm="some" class="${allCats ? '' : 'on'}">Kategori tertentu</button></div>
        <div class="cat-checks" id="catBox" ${allCats ? 'hidden' : ''}>${cats.map((c) => `<label><input type="checkbox" value="${c.id}" ${(a.cats || []).includes(c.id) ? 'checked' : ''}> ${esc(c.name)}</label>`).join('')}</div>
      </div></div>
      ${legacy || !a.variant ? '' : `<div class="af-q"><div class="af-b"><b>3. Apakah stoknya dihitung terpisah untuk setiap pilihan?</b>
        <div class="pk-opts">
          <label class="pk-opt"><input type="radio" name="avariant" value="1" ${a.variant ? 'checked' : ''}><span><i class="fa-solid fa-layer-group"></i><b>Ya, stok terpisah</b><small>Contoh: sepatu 40 dan 41 stoknya beda. Customer wajib memilih, staff wajib mengisi stok tiap pilihan.</small></span></label>
          <label class="pk-opt"><input type="radio" name="avariant" value="0" ${a.variant ? '' : 'checked'}><span><i class="fa-solid fa-tag"></i><b>Tidak, hanya keterangan</b><small>Contoh: tipe tenda single / double layer. Tampil di halaman produk saja.</small></span></label>
        </div></div></div>`}
      </form>`, foot: '<button class="btn btn-light" data-close>Batal</button><button class="btn btn-primary" id="aSave"><i class="fa-solid fa-floppy-disk"></i> Simpan atribut</button>' });
    const F = m.$('#af'), E = F.elements;
    let catAll = allCats;
    m.$('#catMode').addEventListener('click', (e) => { const b = e.target.closest('[data-cm]'); if (!b) return; catAll = b.dataset.cm === 'all'; m.$$('#catMode button').forEach((x) => x.classList.toggle('on', x === b)); m.$('#catBox').hidden = catAll; });
    const drawTags = () => {
      if (!m.$('#tags')) return;
      m.$('#tags').innerHTML = a.values.map((v, i) => { const u = a.id ? usedVals(v) : 0; return `<span class="tag">${esc(v)}${u ? `<small>${u}</small>` : `<button type="button" data-tr="${i}" aria-label="Keluarkan ${esc(v)}">×</button>`}</span>`; }).join('') || '<span class="muted" style="font-size:12.5px">Belum ada pilihan.</span>';
    };
    const addTags = () => { if (!m.$('#tagIn')) return; lines(m.$('#tagIn').value).forEach((v) => { if (!a.values.some((x) => x.toLowerCase() === v.toLowerCase())) a.values.push(v); }); m.$('#tagIn').value = ''; drawTags(); };
    if (m.$('#tagIn')) {
      m.$('#tagIn').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTags(); } });
      m.$('#tagIn').addEventListener('blur', addTags);
      m.$('#tags').addEventListener('click', (e) => { const b = e.target.closest('[data-tr]'); if (b) { a.values.splice(+b.dataset.tr, 1); drawTags(); } });
    }
    drawTags();
    m.$('#aSave').addEventListener('click', () => {
      addTags();
      if (!validate(F, { aname: (v) => (v.length < 2 ? 'Isi nama atribut.' : DB.attributes(true).some((x) => x.id !== a.id && x.name.toLowerCase() === v.toLowerCase()) ? 'Nama atribut sudah ada.' : '') })) return;
      if (!legacy && !a.values.length) { toast('Isi minimal satu pilihan (ketik lalu Enter).', 'err'); m.$('#tagIn').focus(); return; }
      const pickedCats = catAll ? [] : m.$$('.cat-checks input:checked').map((x) => x.value);
      if (!catAll && !pickedCats.length) { toast('Pilih minimal satu kategori, atau pilih "Semua kategori".', 'err'); return; }
      const isVar = !legacy && !!F.querySelector('input[name="avariant"]') && (F.querySelector('input[name="avariant"]:checked') || {}).value === '1'; /* atribut info: tanpa pertanyaan varian */
      const next = Object.assign({}, a, { id: a.id || 'at-' + Date.now().toString(36), name: E.aname.value.trim(), type: legacy ? a.type : 'pilihan', values: legacy ? [] : a.values,
        cats: pickedCats, variant: isVar, required: legacy ? !!a.required : isVar });
      const all = DB.attributes(true); const i = all.findIndex((x) => x.id === next.id); const old = i >= 0 ? all[i] : null;
      if (old && old.variant && !next.variant && P.some((p) => p.variant && (p.variant.attrId === old.id || p.variant.attrId2 === old.id))) { toast('Atribut ini masih dipakai sebagai varian stok barang, tidak bisa diubah jadi atribut biasa.', 'err'); return; }
      if (i >= 0) all[i] = next; else all.push(next);
      const ch = old ? [['name', 'Nama'], ['type', 'Tipe'], ['values', 'Nilai'], ['cats', 'Kategori'], ['variant', 'Varian stok'], ['required', 'Wajib']].filter(([k]) => JSON.stringify(old[k]) !== JSON.stringify(next[k]))
        .map(([k, l]) => ({ field: l, from: fmtA(k, old[k]), to: fmtA(k, next[k]) })) : [{ field: 'Nilai', from: '', to: next.values.join(', ') || TYPE_LABEL[next.type] }, { field: 'Kategori', from: '', to: fmtA('cats', next.cats) }];
      DB.saveConfig('attributes', all, `${old ? 'Mengubah' : 'Menambahkan'} atribut barang "${next.name}"`, ch);
      if (old && old.name !== next.name) { const prods = productsRaw(); prods.forEach((p) => { if (p.variant && p.variant.attrId === next.id) p.variant.label = next.name; if (p.variant && p.variant.attrId2 === next.id) p.variant.label2 = next.name; }); DB.set('products', prods); }
      m.close(); toast('Atribut disimpan.'); R.atribut();
    });
  }
  const fmtA = (k, v) => (k === 'cats' ? ((v || []).length ? v.map(catName).join(', ') : 'Semua kategori') : k === 'values' ? (v || []).join(', ') : typeof v === 'boolean' ? (v ? 'Ya' : 'Tidak') : String(v ?? ''));

  function sopForm(x) {
    const isNew = !x; x = x || { id: '', title: '', body: '', context: 'umum', pinned: false, active: true };
    const m = modal({ guard: true, title: isNew ? 'Tambah SOP / peraturan' : 'Edit SOP', size: 'lg', body: `<form id="sf" novalidate>
      <div class="field"><label>Judul</label><input class="input" name="stitle" value="${esc(x.title)}" placeholder="Contoh: Peraturan Barang Keluar"></div>
      <div class="grid-2"><div class="field"><label>Berlaku saat</label><select class="select" name="sctx">${Object.entries(CTX).map(([k, l]) => `<option value="${k}" ${x.context === k ? 'selected' : ''}>${l}</option>`).join('')}</select><span class="hint">SOP otomatis ditampilkan di form yang sesuai.</span></div>
      <div class="field"><label>&nbsp;</label><label class="chk-line" style="margin-top:8px"><input type="checkbox" name="spin" ${x.pinned ? 'checked' : ''}> Sematkan di dashboard staff</label></div></div>
      <div class="field"><label>Isi peraturan</label><textarea class="textarea" name="sbody" rows="6" placeholder="Tuliskan langkah atau aturan yang harus diikuti staff">${esc(x.body)}</textarea></div></form>`,
      foot: '<button class="btn btn-light" data-close>Batal</button><button class="btn btn-primary" id="sSave">Simpan SOP</button>' });
    m.$('#sSave').addEventListener('click', () => {
      const F = m.$('#sf'), E = F.elements;
      if (!validate(F, { stitle: (v) => (v.length < 3 ? 'Isi judul.' : ''), sbody: (v) => (v.length < 10 ? 'Isi peraturan minimal 10 karakter.' : '') })) return;
      const all = DB.sops(); const next = Object.assign({}, x, { id: x.id || 'sop-' + Date.now().toString(36), title: E.stitle.value.trim(), body: E.sbody.value.trim(), context: E.sctx.value, pinned: E.spin.checked });
      const i = all.findIndex((y) => y.id === next.id); if (i >= 0) all[i] = next; else all.push(next);
      DB.saveConfig('sops', all, `${isNew ? 'Menambahkan' : 'Mengubah'} SOP "${next.title}"`, isNew ? [{ field: 'Berlaku saat', from: '', to: CTX[next.context] }] : [{ field: 'Isi', from: x.body.slice(0, 60), to: next.body.slice(0, 60) }]);
      if (!isNew || true) DB.notifyStaff(`SOP ${isNew ? 'baru' : 'diperbarui'}: ${next.title}`, 'Owner memperbarui standar kerja. Baca di menu SOP & Peraturan.', 'admin/sop');
      m.close(); toast('SOP disimpan dan staff diberi notifikasi.'); R.sop();
    });
  }

  $('#cfgNav').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (b) go(b.dataset.s); });
  $('#cfgTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (b) go(b.dataset.s); });
  $('#cfgMain').addEventListener('click', async (e) => {
    const t = e.target;
    const al = t.closest('[data-addline]'); if (al) { $('#' + al.dataset.addline).insertAdjacentHTML('beforeend', lineRow('', al.dataset.ph)); $('#' + al.dataset.addline).lastElementChild.querySelector('textarea').focus(); return; }
    if (t.closest('[data-rmline]')) { t.closest('.line-row').remove(); return; }
    const ce = t.closest('[data-cedit]'); if (ce) catForm(DB.categories(true).find((c) => c.id === ce.dataset.cedit));
    const ct = t.closest('[data-ctoggle]'); if (ct) { const c = DB.categories(true).find((x) => x.id === ct.dataset.ctoggle); const off = c.active === false;
      if (await confirmBox(off ? { title: `Aktifkan ${esc(c.name)}?`, text: 'Kategori tampil lagi di website.', ok: 'Aktifkan' } : { title: `Nonaktifkan ${esc(c.name)}?`, text: 'Kategori dan barang di dalamnya disembunyikan dari website. Tidak ada data yang dihapus.', ok: 'Nonaktifkan' })) { DB.saveCategory(Object.assign({}, c, { active: off })); R.kategori(); } }
    const ae = t.closest('[data-aedit]'); if (ae) attrForm(DB.attributes(true).find((a) => a.id === ae.dataset.aedit));
    const at = t.closest('[data-atoggle]'); if (at) { const all = DB.attributes(true); const a = all.find((x) => x.id === at.dataset.atoggle); const off = a.active === false;
      if (!off && productsRaw().some((p) => usesAttr(p, a)) && !(await confirmBox({ title: `Nonaktifkan "${esc(a.name)}"?`, text: 'Atribut tidak muncul lagi di form barang baru. Barang yang sudah memakai atribut ini tetap memakai stok per nilainya.', ok: 'Nonaktifkan' }))) return;
      a.active = off; DB.saveConfig('attributes', all, `${off ? 'Mengaktifkan' : 'Menonaktifkan'} atribut barang "${a.name}"`, [{ field: 'Status', from: off ? 'Nonaktif' : 'Aktif', to: off ? 'Aktif' : 'Nonaktif' }]); R.atribut(); }
    const se = t.closest('[data-sedit]'); if (se) sopForm(DB.sops().find((x) => x.id === se.dataset.sedit));
    const st = t.closest('[data-stoggle]'); if (st) { const all = DB.sops(); const x = all.find((y) => y.id === st.dataset.stoggle); const off = x.active === false; x.active = off;
      DB.saveConfig('sops', all, `${off ? 'Mengaktifkan kembali' : 'Mengarsipkan'} SOP "${x.title}"`, []); R.sop(); }

    /* ---------- Hapus permanen (diperiksa ulang saat diklik) ---------- */
    const ad = t.closest('[data-adel]'); if (ad) { const all = DB.attributes(true); const a = all.find((x) => x.id === ad.dataset.adel); if (!a) return;
      if (productsRaw().some((p) => usesAttr(p, a))) { toast(`Atribut "${a.name}" dipakai barang, jadi tidak bisa dihapus. Gunakan Nonaktifkan.`, 'err'); return; }
      if (!(await confirmBox({ title: `Hapus atribut "${esc(a.name)}"?`, text: 'Atribut belum dipakai barang mana pun, jadi bisa dihapus permanen dari daftar.', ok: 'Hapus', danger: true }))) return;
      DB.saveConfig('attributes', all.filter((x) => x.id !== a.id), `Menghapus atribut barang "${a.name}"`, [{ field: 'Atribut', from: a.name, to: '(dihapus)' }]); toast(`Atribut "${a.name}" dihapus.`); R.atribut(); return; }
    const cd = t.closest('[data-cdel]'); if (cd) { const cats = DB.categories(true); const c = cats.find((x) => x.id === cd.dataset.cdel); if (!c) return;
      if (productsRaw().some((p) => p.cat === c.id)) { toast(`Kategori "${c.name}" masih berisi barang, jadi tidak bisa dihapus. Gunakan Nonaktifkan.`, 'err'); return; }
      /* Atribut yang HANYA berlaku untuk kategori ini akan berubah jadi "Semua kategori" bila kategorinya hilang, jadi diminta diubah dulu */
      const only = DB.attributes(true).filter((a) => (a.cats || []).length === 1 && a.cats[0] === c.id);
      if (only.length) { toast(`Atribut ${only.map((a) => `"${a.name}"`).join(', ')} hanya berlaku untuk kategori ini. Ubah atau hapus atribut itu dulu di Atribut Barang.`, 'err'); return; }
      if (!(await confirmBox({ title: `Hapus kategori "${esc(c.name)}"?`, text: 'Kategori ini tidak berisi barang, jadi bisa dihapus permanen.', ok: 'Hapus', danger: true }))) return;
      const attrs = DB.attributes(true); if (attrs.some((a) => (a.cats || []).includes(c.id))) DB.saveConfig('attributes', attrs.map((a) => (a.cats || []).includes(c.id) ? Object.assign({}, a, { cats: a.cats.filter((x) => x !== c.id) }) : a), `Melepas kategori "${c.name}" dari atribut barang`, []);
      DB.set('categories', cats.filter((x) => x.id !== c.id)); DB.audit({ type: 'konfigurasi', action: `Menghapus kategori ${c.name}`, ref: c.id });
      toast(`Kategori "${c.name}" dihapus.`); R.kategori(); return; }
    const sd = t.closest('[data-sdel]'); if (sd) { const all = DB.sops(); const x = all.find((y) => y.id === sd.dataset.sdel); if (!x) return;
      if (!(await confirmBox({ title: `Hapus SOP "${esc(x.title)}"?`, text: 'SOP dihapus permanen dari daftar. Bila hanya ingin disembunyikan, pakai Arsipkan.', ok: 'Hapus', danger: true }))) return;
      DB.saveConfig('sops', all.filter((y) => y.id !== x.id), `Menghapus SOP "${x.title}"`, []); toast('SOP dihapus.'); R.sop(); }
  });
  nav(); R[cur]();
})();
