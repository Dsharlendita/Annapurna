/* Printer struk thermal (ESC/POS) — cetak langsung ke printer kasir tanpa dialog cetak browser.
   Cara sambung (dipilih per perangkat, disimpan di localStorage 'ann-printer'):
   - bt      : Bluetooth langsung (Web Bluetooth / BLE). Chrome/Edge di Android, Windows, Mac. Mis. printer "RPP02N".
   - serial  : Port COM (Web Serial), label "Bluetooth / kabel USB (laptop)", pilihan bawaan di laptop. Bluetooth yang sudah
               dipasangkan di Pengaturan Windows (muncul sebagai "Standard Serial over Bluetooth link"), atau kabel USB.
               Port yang dipilih diingat ('ann-printer'.port), jadi cetak berikutnya tanpa memilih lagi.
   Cetak pertama di panel admin pada perangkat yang belum diatur langsung membuka jendela penyambungan (firstTime).
   - usb     : Kabel USB langsung (WebUSB). Untuk HP Android dengan kabel OTG; di Windows biasanya ditolak driver.
   - rawbt   : Aplikasi RawBT di Android (Bluetooth klasik), cadangan bila Bluetooth langsung tidak menemukan printer.
   - browser : Dialog cetak browser (cara lama). Perlu driver printer terpasang, mis. "POS-58" di Windows.
   Kertas 58 mm = 32 karakter per baris, 80 mm = 48 karakter (font A). */
(function () {
  const KEY = 'ann-printer';
  const enc = new TextEncoder();
  const isAndroid = /Android/i.test(navigator.userAgent || '');
  const isWindows = /Windows/i.test(navigator.userAgent || '');
  const SPP = '00001101-0000-1000-8000-00805f9b34fb'; /* Bluetooth klasik "Serial Port" (dipakai RPP02N dkk.) */
  const cfg = () => { try { return Object.assign({ mode: 'browser' }, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return { mode: 'browser' }; } };
  const save = (patch) => { const c = Object.assign(cfg(), patch); try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* abaikan */ } return c; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const MODES = {
    bt: { label: 'Bluetooth langsung (HP Android)', icon: 'fa-brands fa-bluetooth-b', ok: () => !!(navigator.bluetooth && window.isSecureContext),
      desc: 'HP Android dengan Chrome: pilih printer (mis. RPP02N) di daftar. Tidak perlu dipasangkan dulu.' },
    serial: { label: 'Bluetooth / kabel USB (laptop)', icon: 'fa-solid fa-laptop', ok: () => !!(navigator.serial && window.isSecureContext),
      desc: 'Laptop dengan Chrome/Edge. Printer Bluetooth (mis. RPP02N) dipasangkan sekali di Pengaturan Bluetooth Windows, kabel tidak perlu. Setelah itu struk langsung tercetak.' },
    usb: { label: 'Kabel USB langsung (HP Android)', icon: 'fa-brands fa-usb', ok: () => !!(navigator.usb && window.isSecureContext),
      desc: 'HP Android dengan kabel OTG ke printer. Di laptop Windows biasanya tidak bisa (dipegang driver Windows).' },
    rawbt: { label: 'Aplikasi RawBT (Android)', icon: 'fa-solid fa-mobile-screen', ok: () => isAndroid,
      desc: 'Cadangan bila printer tidak muncul di Bluetooth langsung. Pasang aplikasi RawBT dari Play Store, pilih printer di sana.' },
    browser: { label: 'Dialog cetak browser', icon: 'fa-solid fa-print', ok: () => true,
      desc: 'Cara lama. Printer harus sudah terpasang di komputer (driver mis. POS-58), lalu pilih printernya di jendela cetak.' },
  };
  const mode = () => { const m = cfg().mode; return MODES[m] && MODES[m].ok() ? m : 'browser'; };
  const direct = () => mode() !== 'browser';
  /* Urutan pilihan & pilihan bawaan: laptop → Bluetooth/kabel (port COM), HP Android → Bluetooth langsung */
  const ORDER = isAndroid ? ['bt', 'rawbt', 'usb', 'serial', 'browser'] : ['serial', 'bt', 'usb', 'rawbt', 'browser'];
  const recommended = () => ORDER.find((k) => MODES[k].ok()) || 'browser';
  const saved = () => { try { return !!localStorage.getItem(KEY); } catch (e) { return true; } };
  /* Panel admin di perangkat yang belum pernah diatur: cetak pertama langsung membuka penyambungan printer */
  const firstTime = () => !saved() && !!(document.getElementById('wmPrn') || document.getElementById('prnBtn')) && recommended() !== 'browser';
  const cols = (mm) => (+mm === 80 ? 48 : 32);

  /* ---------- Penyusun ESC/POS ---------- */
  /* Printer thermal murah hanya kenal ASCII: huruf beraksen & simbol diganti padanannya */
  const ascii = (s) => String(s ?? '').replace(/[   ]/g, ' ').replace(/[×✕]/g, 'x').replace(/[·•]/g, '-').replace(/[−–—]/g, '-')
    .replace(/→/g, '->').replace(/←/g, '<-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...')
    .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e\n]/g, '');
  const wrap = (s, w) => {
    const out = []; ascii(s).split('\n').forEach((para) => {
      let cur = ''; para.split(/ +/).forEach((word) => {
        while (word.length > w) { if (cur) { out.push(cur); cur = ''; } out.push(word.slice(0, w)); word = word.slice(w); }
        if (!word) return;
        if (!cur) cur = word; else if (cur.length + 1 + word.length <= w) cur += ' ' + word; else { out.push(cur); cur = word; }
      });
      out.push(cur);
    });
    return out;
  };
  /* preview = true: tidak menyusun byte ESC/POS, tapi baris HTML untuk pratinjau template di Konfigurasi (isi & tata letak sama persis) */
  function Doc(mm, preview) {
    const W = cols(mm), B = [0x1b, 0x40, 0x1b, 0x74, 0x00]; /* reset + code page PC437 */
    const raw = (...b) => { if (!preview) B.push(...b); return d; };
    const put = (s) => { enc.encode(ascii(s)).forEach((x) => B.push(x)); };
    const P = { al: 0, b: 0, sz: 0, L: [] }; /* status & baris pratinjau */
    const pvEsc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const d = {
      W,
      raw,
      align: (n) => { P.al = n; return raw(0x1b, 0x61, n); },
      bold: (on) => { P.b = on ? 1 : 0; return raw(0x1b, 0x45, on ? 1 : 0); },
      size: (n) => { P.sz = n; return raw(0x1d, 0x21, n); }, /* 0x00 normal · 0x01 tinggi 2x · 0x11 lebar & tinggi 2x */
      line: (s = '') => { if (preview) { P.L.push({ t: ascii(s), al: P.al, b: P.b, sz: P.sz }); return d; } put(s); return raw(0x0a); },
      text: (s, w = W) => { wrap(s, w).forEach((l) => d.line(l)); return d; },
      center: (s, o = {}) => { d.align(1); if (o.bold) d.bold(1); if (o.size) d.size(o.size); d.text(s, o.size === 0x11 ? Math.floor(W / 2) : W); if (o.size) d.size(0); if (o.bold) d.bold(0); return d.align(0); },
      /* kiri–kanan dalam satu baris; bila tidak muat, teks kiri dibungkus dan nilai kanan di baris sendiri */
      row: (a, b, o = {}) => {
        a = ascii(a); b = ascii(b); if (o.bold) d.bold(1); if (o.tall) d.size(0x01);
        if (a.length + b.length + 1 <= W) d.line(a + ' '.repeat(W - a.length - b.length) + b);
        else { wrap(a, W).forEach((l) => d.line(l)); d.line(' '.repeat(Math.max(0, W - b.length)) + b); }
        if (o.tall) d.size(0); if (o.bold) d.bold(0); return d;
      },
      hr: (c = '-') => d.line(c.repeat(W)),
      feed: (n = 1) => { if (preview) { for (let i = 0; i < n; i++) P.L.push({ t: '', al: 0, b: 0, sz: 0 }); return d; } return raw(0x1b, 0x64, n); },
      bytes: () => {
        if (!preview) { d.feed(4); return Uint8Array.from(B); }
        /* Pratinjau: kertas putih selebar W huruf. Tinggi 2x = diregangkan tegak, lebar & tinggi 2x = huruf 2x lebih besar.
           preview === 'print': untuk dialog cetak browser, huruf diskalakan agar W karakter pas selebar kertas (lebar huruf Courier = 0,6 em) */
        const box = preview === 'print'
          ? `width:100%;color:#000;font:${((mm === 80 ? 72 : 53) / (W * 0.6)).toFixed(2)}mm/1.32 'Courier New',monospace`
          : `width:calc(${W}ch + 28px);max-width:100%;margin:0 auto;padding:14px;background:#fff;color:#111;border:1px solid #e3ded2;border-radius:6px;box-shadow:0 6px 18px rgba(0,0,0,.08);font:12.5px/1.45 'Courier New',monospace;overflow-x:auto`;
        return `<div style="${box}">${P.L.map((l) => {
          const big = l.sz === 0x11, tall = l.sz === 0x01;
          const st = `white-space:pre;text-align:${l.al === 1 ? 'center' : 'left'};${l.b ? 'font-weight:700;' : ''}${big ? 'font-size:2em;line-height:1.2;' : ''}${tall ? 'transform:scaleY(1.8);margin:.45em 0;' : ''}`;
          return `<div style="${st}">${pvEsc(l.t) || '&nbsp;'}</div>`;
        }).join('')}</div>`;
      },
    };
    return d;
  }

  /* ---------- Status bayar untuk cap besar di struk ---------- */
  /* Sewa: lunas / dp / verifying (bukti sudah diunggah, menunggu admin cek) / none (belum bayar sama sekali).
     Pembelian: lunas / verifying / unpaid. Laundry: lunas / unpaid.
     'verifying' dibedakan dari 'none': dulu disamakan jadi "[BELUM BAYAR]" padahal customer sudah upload
     bukti, cuma belum dicek admin — dua keadaan yang beda dan membingungkan kalau distempel sama. */
  function payState(x, kind) {
    const { Rules, Laundry } = window.Ann;
    if (kind === 'laundry') return Laundry.paid(x) >= Laundry.total(x) ? 'lunas' : 'unpaid';
    const paid = Rules.paidTotal(x), tot = +x.total || 0;
    if (kind === 'sale') return x.paymentStatus === 'paid' || paid >= tot ? 'lunas' : window.UI && UI.pendingPay(x) ? 'verifying' : 'unpaid';
    if (paid >= tot) return 'lunas';
    if (paid > 0) return 'dp';
    return window.UI && UI.pendingPay(x) ? 'verifying' : 'none';
  }
  /* Tambahan setelah booking dibuat: selisih ganti barang & biaya perpanjangan yang sudah disetujui.
     base = tagihan awal (total sekarang dikurangi tambahan itu). */
  function rentExtras(x) {
    const ch = (x.changes || []).filter((c) => c.status === 'disetujui'), ex = (x.extensions || []).filter((e) => e.status === 'disetujui');
    const chg = ch.reduce((a, c) => a + (+c.diff || 0), 0), ext = ex.reduce((a, e) => a + (+e.cost || 0), 0);
    return { ch, ex, chg, ext, any: ch.length + ex.length > 0, base: (+x.total || 0) - chg - ext };
  }
  /* Tagihan awal sudah lunas, yang belum dibayar tinggal biaya perpanjangan / selisih ganti barang:
     stempelnya menyebut itu, bukan "DP" (customer tidak sedang membayar DP). */
  function extraUnpaid(x) {
    const E = rentExtras(x); const paid = window.Ann.Rules.paidTotal(x);
    if (paid <= 0 || paid >= (+x.total || 0) || paid < E.base) return '';
    const e = E.ext > 0, c = E.chg > 0;
    return e && c ? 'TAMBAHAN BELUM LUNAS' : e ? 'PERPANJANGAN BELUM LUNAS' : c ? 'PENGGANTIAN BARANG BELUM LUNAS' : '';
  }
  /* Biaya layanan sewa (jasa tenda + ongkir antar/jemput) yang ditagih terpisah dari sewa */
  function svcBill(x) { const S = window.Ann.Svc; return S && S.has && S.has(x) ? S.bill(x) : { jasa: 0, ongkir: 0, ongkirSet: false, total: 0, paid: 0, due: 0 }; }
  /* Huruf stempel dobel lebar: maks. W/2 karakter per baris. Stempel panjang (mis. "LAYANAN BELUM LUNAS") dipecah per kata,
     tiap baris di tengah, supaya tidak terpotong di tengah kata / kurung. */
  function stampBlock(d, stamp) {
    if (!stamp) return; const max = Math.floor(d.W / 2); const full = `[ ${stamp} ]`; d.feed(1);
    if (full.length <= max) d.center(full, { bold: true, size: 0x11 }); else wrap(stamp, max).forEach((l) => d.center(l, { bold: true, size: 0x11 }));
    d.feed(1);
  }
  function stampText(x, kind, T) {
    const s = payState(x, kind); T = Object.assign({ stampLunas: 'LUNAS', stampDp: 'DP', stampNone: 'BELUM BAYAR', stampVerifying: 'PEMBAYARAN BELUM DIVERIFIKASI', stampUnpaid: 'BELUM LUNAS' }, T || {});
    if (kind === 'rent') return s === 'lunas' ? (svcBill(x).due > 0 ? 'LAYANAN BELUM LUNAS' : T.stampLunas) : s === 'dp' ? (extraUnpaid(x) || T.stampDp) : s === 'verifying' ? T.stampVerifying : T.stampNone;
    if (kind === 'sale') return s === 'lunas' ? T.stampLunas : s === 'verifying' ? T.stampVerifying : T.stampUnpaid;
    if (kind === 'laundry') return s === 'lunas' ? T.stampLunas : T.stampUnpaid;
    return T.stampLunas;
  }

  /* ---------- Isi struk (sama dengan struk HTML di UI.printStruk / UI.ldStruk) ---------- */
  /* Tanggal singkat untuk riwayat bayar: 17/12 09.15 */
  const shortDT = (iso) => { const t = new Date(iso); if (isNaN(t)) return ''; const p2 = (n) => String(n).padStart(2, '0'); return `${p2(t.getDate())}/${p2(t.getMonth() + 1)} ${p2(t.getHours())}.${p2(t.getMinutes())}`; };
  /* Judul bagian: tebal, diapit garis */
  const section = (d, t) => d.bold(1).line(t).bold(0);
  const signBox = (d, a, b) => { const half = Math.floor((d.W - 2) / 2); d.feed(2).line('.'.repeat(half) + '  ' + '.'.repeat(half)).line(a.padEnd(half).slice(0, half) + '  ' + b.slice(0, half)); };
  const terms = (d, title, list) => { if (!list || !list.length) return; d.hr(); section(d, title); list.forEach((t, i) => { wrap(t, d.W - 3).forEach((l, j) => d.line((j ? '   ' : `${i + 1}. `.padEnd(3)) + l)); }); };

  /* ---------- Penyusun struk dari teks berkode (dipakai internal) ----------
     Aturan baris:
       ---  = garis        ===  = garis ganda       # teks = judul besar (kapital, di tengah)
       ^teks = rata tengah  *teks* = tebal           Label: {kode} = label di kiri, isi di kanan
       {kode} diganti data transaksi. Baris yang semua kodenya kosong tidak dicetak.
       Kode blok (sendirian di satu baris) mencetak bagian otomatis: {rincian}, {pembayaran}, {stempel}, {layanan}, {ketentuan}, {tanda_tangan} */
  /* Medsos toko (DB.socials) & apakah dicetak. Bawaan: Instagram tampil, lainnya tidak. Kunci lama showIg / showTiktok tetap dibaca. */
  const SHORT = { instagram: 'IG', x: 'X', link: '' };
  const socList = () => { try { return window.Ann.DB.socials(); } catch (e) { return []; } };
  function socOn(T, type) { const m = T.socShow || {}; if (m[type] != null) return !!m[type]; if (type === 'instagram') return T.showIg !== false; if (type === 'tiktok') return !!T.showTiktok; return false; }
  const waChoice = (T) => (T.waSrc || (T.showStorePhone === false ? 'off' : 'phone'));
  function buildText(kind, T) {
    T = T || {}; const L = [];
    L.push('# {nama_toko}'); if (T.title) L.push('^*' + T.title + '*');
    if (T.showAddress !== false) L.push('^{alamat_toko}'); if (T.showHours) L.push('^{jam_buka}');
    if (waChoice(T) !== 'off') L.push('^WA {wa_struk}');
    if (T.headNote) L.push('^' + T.headNote);
    L.push('===', '*No. nota: {no_nota}*', (kind === 'laundry' ? 'Diterima' : 'Tanggal') + ': {tanggal}');
    if (kind === 'laundry') L.push('Est. selesai: {estimasi}', 'Diambil: {tgl_ambil}');
    L.push('Kasir: {kasir}', '---', (kind === 'laundry' ? 'Pelanggan' : 'Customer') + ': {nama}', 'No. WA: {no_wa}');
    /* Identitas jaminan: khusus Rental (barang harus kembali, jadi butuh jaminan & pencocokan identitas saat
       barang dikembalikan). Baris otomatis tidak dicetak bila datanya kosong (lihat renderTpl). */
    if (kind === 'rent') L.push('Jenis identitas: {jenis_identitas}', '*Nama identitas: {nama_identitas}*');
    if (kind === 'rent') L.push('Tgl sewa: {tgl_sewa}', 'Lama sewa: {lama}', 'Kembali maks.: {tgl_kembali} {jam_kembali}');
    L.push('*Status bayar: {status_bayar}*', '===', '{rincian}', '{pembayaran}', '{stempel}');
    if (kind !== 'laundry') L.push('{layanan}'); else L.push('Catatan: {catatan}');
    const defOn = kind === 'laundry';
    if (kind !== 'sale' && (T.showTerms != null ? T.showTerms : defOn)) L.push('{ketentuan}');
    if (kind !== 'sale' && (T.showSign != null ? T.showSign : defOn)) L.push('{tanda_tangan}');
    L.push('===', '^{pesan_penutup}'); const th = T.thanks != null ? T.thanks : 'Terima kasih!'; if (th) L.push('^*' + th + '*');
    /* Medsos dari Profil toko: yang dinyalakan Owner di Nota & Struk (socShow), urut sesuai Profil toko */
    const clean = (v) => String(v || '').replace(/[{}*]/g, '');
    socList().filter((x) => socOn(T, x.type)).forEach((x) => L.push('^' + clean((SHORT[x.type] || x.label) + ' ' + x.text)));
    if (T.showEmail) L.push('^{email_toko}');
    return L.join('\n');
  }
  const tplText = (kind, T) => buildText(kind, T);
  /* Nomor WA yang dicetak: dari Profil toko (Telepon / WhatsApp) atau nomor yang diketik Owner */
  const fmtWa = (n) => { const d = String(n || '').replace(/\D/g, ''); if (!d) return ''; const z = d.startsWith('62') ? '0' + d.slice(2) : d; return z.replace(/^(\d{4})(\d{4})(\d+)$/, '$1-$2-$3'); };
  function waStruk(T, st) { const c = waChoice(T); if (c === 'off') return ''; if (c === 'custom') return String(T.waCustom || '').trim(); if (c === 'whatsapp') return fmtWa(st.whatsapp) || st.phone || ''; return st.phone || fmtWa(st.whatsapp); }
  /* Cetak template ke Doc. V = nilai kode, BL = fungsi pencetak kode blok */
  function renderTpl(d, text, V, BL) {
    const KV = /^([^:{}]{1,24}):\s*(.*\{[a-z_0-9]+\}.*)$/;
    String(text || '').replace(/\r/g, '').split('\n').forEach((raw) => {
      let ln = raw.replace(/\s+$/, '');
      const blk = ln.trim().match(/^\{([a-z_]+)\}$/);
      if (blk && BL[blk[1]]) { BL[blk[1]](d); return; }
      if (/^-{3,}$/.test(ln.trim())) { d.hr('-'); return; }
      if (/^={3,}$/.test(ln.trim())) { d.hr('='); return; }
      if (!ln.trim()) { d.feed(1); return; }
      let big = false, mid = false, bold0 = false;
      const wrapped = ln.match(/^\*\s*([#^].*)\*$/); if (wrapped) { bold0 = true; ln = wrapped[1]; } /* *^teks* = ^*teks* */
      if (/^#\s*/.test(ln)) { big = true; ln = ln.replace(/^#\s*/, ''); } else if (/^\^\s*/.test(ln)) { mid = true; ln = ln.replace(/^\^\s*/, ''); }
      let bold = bold0; if (/\*[^*]+\*/.test(ln)) { bold = true; ln = ln.replace(/\*([^*]+)\*/g, '$1'); }
      const codes = ln.match(/\{[a-z_0-9]+\}/g) || [];
      if (codes.length) {
        const known = codes.filter((c) => Object.prototype.hasOwnProperty.call(V, c.slice(1, -1)));
        if (known.length === codes.length && known.every((c) => V[c.slice(1, -1)] == null || String(V[c.slice(1, -1)]).trim() === '')) return; /* semua kosong: lewati baris */
      }
      const fill = (s) => s.replace(/\{([a-z_0-9]+)\}/g, (m, k) => (Object.prototype.hasOwnProperty.call(V, k) ? (V[k] == null ? '' : String(V[k])) : m)).replace(/\s{2,}/g, ' ').trim();
      const kv = !big && !mid && ln.match(KV);
      if (kv) { d.row(kv[1].trim(), fill(kv[2]), { bold }); return; }
      const out = fill(ln); if (!out) return;
      if (big) d.center(out.toUpperCase(), { bold: true, size: 0x01 });
      else if (mid) d.center(out, { bold });
      else { if (bold) d.bold(1); d.text(out); if (bold) d.bold(0); }
    });
  }
  const storeVars = (st, T) => ({ nama_toko: st.storeName || 'Annapurna Adventure', alamat_toko: st.address || '', wa_toko: st.phone || '', wa_struk: waStruk(T || {}, st), jam_buka: st.hours || '', instagram: st.instagram || '@annapurnaadv', tiktok: st.tiktok || '', email_toko: st.email || '' });

  /* Metode singkat per pembayaran: "BCA", "QRIS", "Tunai" (tanpa nama staff di belakangnya) */
  const payVia = (p) => { const v = String(p.via || '').replace(/^Kasir · /, '').split(' · ')[0].trim(); if (/qris/i.test(v)) return 'QRIS'; if (/tunai|cash/i.test(v)) return 'Tunai'; return v.replace(/^transfer\s*[-—]?\s*/i, ''); };
  /* Keterangan tiap pembayaran sewa. Server mencatat pembayaran online pertama sebagai "DP" dan sisanya "Pelunasan",
     jadi dihitung ulang dari urutan bayar: tagihan awal = total dikurangi selisih ganti barang yang disetujui.
     Bayar pertama yang langsung menutup tagihan awal = "Lunas"; uang yang masuk setelah tagihan awal lunas
     (dan ada ganti barang dengan selisih) = "Selisih ganti barang". Jenis lain (Perpanjangan, dll.) tetap. */
  function payLabels(x, pays, isRent) {
    const E = isRent ? rentExtras(x) : { chg: 0, ext: 0, base: +x.total || 0 };
    const add = E.chg + E.ext, base = E.base; let cum = 0;
    const extraLbl = E.ext > 0 && E.chg > 0 ? 'Perpanjangan & ganti barang' : E.ext > 0 ? 'Perpanjangan sewa' : 'Selisih ganti barang';
    return pays.map((p) => {
      const amt = +p.amount || 0; const t = p.type || 'Bayar'; let l = t;
      if (isRent && (t === 'DP' || t === 'Pelunasan')) {
        if ((E.chg > 0 || E.ext > 0) && cum >= base) l = extraLbl;
        else if (cum + amt >= base) l = cum === 0 ? (add > 0 ? 'Sewa awal (lunas)' : 'Lunas') : 'Pelunasan';
        else l = cum === 0 ? 'DP' : 'Cicilan';
      }
      if (isRent && t === 'Perpanjangan') l = 'Perpanjangan sewa';
      cum += amt; return l;
    });
  }
  /* kind: 'rent' | 'sale'. Template dari Konfigurasi → Nota & Struk (DB.receiptCfg).
     opt.tpl = template yang sedang diedit (pratinjau), opt.preview = true (pratinjau HTML) / 'print' (dialog cetak browser). */
  function rentSaleDoc(x, kind, mm, opt = {}) {
    const { DB, Rules, D, rupiah } = window.Ann;
    const st = DB.settings(); const T = opt.tpl || DB.receiptCfg()[kind === 'sale' ? 'sale' : 'rent'];
    const d = Doc(mm, opt.preview); const W = d.W; const k = x.kasir || {}; const paid = Rules.paidTotal(x);
    const isRent = kind !== 'sale';
    const items = (x.items || []).map((i) => { const unit = isRent ? Rules.lineUnit(i, x.days) : +i.price || 0; return { name: i.name, qty: +i.qty || 0, unit, sum: (+i.qty || 0) * unit }; });
    const qty = items.reduce((a, i) => a + i.qty, 0);
    const stamp = stampText(x, kind, T);
    /* k.method = metode yang diisi manual staff di kasir (kalau ada, dianggap paling akurat).
       Selain itu pakai UI.actualMethod(x): bank/QRIS yang sungguh-sungguh dipakai customer saat bayar
       (bukan x.method, yang cuma placeholder generik dari saat booking dibuat). */
    const method = k.method || (window.UI && UI.actualMethod(x)) || x.method || '';
    const rentPays = (x.payments || []).filter((p) => +p.amount);
    /* Layanan (jasa tenda / ongkir): masuk ke TOTAL & daftar pembayaran, supaya stempel di akhir berlaku untuk semuanya */
    const SB = isRent ? svcBill(x) : { total: 0, paid: 0, due: 0 };
    const svcPays = [];
    if (isRent) (x.svc || []).forEach((v) => { const key = String(v.id || '').replace(/[PO]$/, '') || v.at; const o = svcPays.find((q) => q._k === key); if (o) o.amount += +v.amount || 0; else svcPays.push({ _k: key, _svc: true, at: v.at, amount: +v.amount || 0, via: v.via || 'Tunai' }); });
    const pays = [...rentPays, ...svcPays.filter((p) => p.amount)];
    const rentSisa = Math.max(0, x.total - paid);
    const sisa = rentSisa + (isRent ? SB.due : 0);
    const paidAll = paid + (isRent ? SB.paid : 0);
    const V = Object.assign(storeVars(st, T), {
      no_nota: window.NO ? window.NO(x) : (x.no || x.id || ''), tanggal: D.fmtDateTime(x.createdAt), kasir: k.by || ((DB.session() || {}).name || ''),
      nama: (x.customer || {}).name || '-', no_wa: (x.customer || {}).phone || (isRent ? '-' : ''), status_bayar: stamp, metode: method,
      subtotal: rupiah(x.subtotal), total: rupiah(x.total + (SB.total || 0)), dibayar: rupiah(paidAll), sisa: rupiah(sisa), jumlah_barang: `${qty} pcs`,
      tgl_sewa: isRent ? D.fmtRange(x.start, x.end) : '', lama: isRent ? x.days + ' malam' : '', tgl_kembali: isRent ? D.fmtDate(x.end) : '', jam_kembali: isRent ? String(st.returnTime || '22:00').replace(':', '.') : '',
      jenis_identitas: isRent ? (x.idType || '') : '', nama_identitas: isRent ? (x.idName || '') : '',
      catatan: x.notes || x.note || '', pesan_penutup: T.footer || '',
    });
    const BL = {
      rincian: (d) => {
        section(d, isRent ? `RINCIAN SEWA (${x.days} MALAM)` : 'RINCIAN BARANG');
        d.row(isRent ? 'Qty x harga sewa' : 'Qty x harga', 'Jumlah'); d.hr();
        items.forEach((i, n) => {
          const pre = `${n + 1}. `; wrap(i.name, W - pre.length).forEach((l, j) => d.line((j ? ' '.repeat(pre.length) : pre) + l));
          d.row(' '.repeat(pre.length) + `${i.qty} x ${rupiah(i.unit)}`, rupiah(i.sum));
        });
        /* Ganti barang yang sudah disetujui: rincian di atas sudah memakai barang baru, jadi dicatat asal-usulnya
           (barang lama -> barang baru, waktu, selisih) supaya struk cocok dengan riwayat booking. */
        const chg = isRent ? (x.changes || []).filter((c) => c.status === 'disetujui') : [];
        if (chg.length) {
          d.hr(); section(d, 'GANTI BARANG');
          chg.forEach((c) => {
            wrap(`${shortDT(c.at)} ${c.qty}x ${c.fromName} -> ${c.toName}`.trim(), W - 2).forEach((l, j) => d.line((j ? '  ' : '- ') + l));
            const df = +c.diff || 0;
            d.row('  Selisih', (df < 0 ? '- ' : '+ ') + rupiah(Math.abs(df)));
          });
        }
        /* Perpanjangan sewa yang sudah disetujui: tanggal kembali baru & biayanya */
        const ext = isRent ? (x.extensions || []).filter((e) => e.status === 'disetujui') : [];
        if (ext.length) {
          d.hr(); section(d, 'PERPANJANGAN SEWA');
          ext.forEach((e) => { d.line(`- ${shortDT(e.at)} +${e.days} hari`.replace(/\s+/g, ' ')); d.row(`  s/d ${D.fmtDate(e.to)}`, '+ ' + rupiah(e.cost)); });
        }
        d.hr();
        d.row('Jumlah barang', `${qty} pcs` + (items.length > 1 ? ` (${items.length} jenis)` : ''));
        d.row('Subtotal', rupiah(x.subtotal));
        if (x.discount) d.row(DB.discLabel(x.discount), '- ' + rupiah(x.discount.amount || x.discount.fixed || 0));
        if (x.settleDisc && +x.settleDisc.amount) d.row('Diskon pelunasan', '- ' + rupiah(x.settleDisc.amount));
        if (isRent && +x.fine) d.row('Denda', rupiah(x.fine));
        if (SB.total > 0 || SB.paid > 0) {
          d.row('Total sewa', rupiah(x.total), { bold: true }); d.hr(); section(d, 'LAYANAN TAMBAHAN');
          if (SB.jasa) d.row('Jasa tenda', rupiah(SB.jasa));
          if (SB.ongkirSet) d.row('Ongkir antar/jemput', rupiah(SB.ongkir));
          d.hr('='); d.row('TOTAL', rupiah(x.total + SB.total), { bold: true, tall: true }); d.hr('=');
        } else { d.hr('='); d.row('TOTAL', rupiah(x.total), { bold: true, tall: true }); d.hr('='); }
      },
      pembayaran: (d) => {
        section(d, 'PEMBAYARAN');
        /* Ada layanan: pembayaran sewa diberi keterangan "Sewa" supaya tidak tertukar dengan pembayaran layanan */
        const lbl = [...payLabels(x, rentPays, isRent).map((l) => (SB.total > 0 && l === 'Lunas' ? 'Sewa (lunas)' : l)), ...pays.slice(rentPays.length).map(() => 'Layanan tambahan')];
        if (pays.length > 1) {
          /* Tiap pembayaran: keterangan + metodenya sendiri (mis. "Lunas · BCA" lalu "Selisih ganti barang · Tunai"),
             bukan satu "Metode" untuk semua, karena customer bisa membayar tiap tahap dengan cara berbeda. */
          pays.forEach((p, n) => { d.row(lbl[n], payVia(p)); d.row(`  ${shortDT(p.at)}`, rupiah(p.amount)); });
        } else if (method) d.row('Metode', method);
        d.row(pays.length > 1 ? 'Total dibayar' : (isRent && pays[0] ? 'Dibayar (' + lbl[0].replace(/\s*\((.*)\)/, ' $1') + ')' : 'Dibayar'), rupiah(paidAll), { bold: true });
        /* Uang pas (kembalian Rp 0) → baris uang diterima & kembalian tidak dicetak; hanya muncul bila ada kembalian */
        if (k.method === 'Tunai' && (k.received || 0) > paid) d.row('Uang diterima', rupiah(k.received)).row('Kembalian', rupiah(k.change || 0));
        /* Sudah lunas → baris sisa bayar tidak dicetak (revisi kasir: tidak perlu "Sisa bayar Rp 0") */
        if (sisa > 0) d.row(isRent && rentSisa > 0 && !extraUnpaid(x) ? 'SISA BAYAR SAAT AMBIL' : rentSisa > 0 ? 'SISA BAYAR' : 'SISA LAYANAN', rupiah(sisa), { bold: true });
      },
      stempel: (d) => stampBlock(d, stamp),
      /* Layanan tambahan kini dicetak di {rincian} (sebelum TOTAL) & {pembayaran}; kode {layanan} di template lama dibiarkan kosong */
      layanan: () => {},
      ketentuan: (d) => terms(d, 'KETENTUAN SEWA', isRent ? (st.rentalTerms || []) : []),
      tanda_tangan: (d) => signBox(d, isRent ? 'Penyewa' : 'Pembeli', 'Petugas'),
    };
    renderTpl(d, tplText(isRent ? 'rent' : 'sale', T), V, BL);
    return d.bytes();
  }
  /* Data struk laundry (template + angka). tpl = template laundry (DB.receiptCfg().laundry, atau yang sedang diedit di Konfigurasi) */
  function laundryParts(o, tpl) {
    const { DB, Laundry } = window.Ann;
    const st = DB.settings(); const TP = tpl || DB.receiptCfg().laundry;
    const total = Laundry.total(o), paid = Laundry.paid(o); const lunas = paid >= total;
    return { TP, st, total, paid, lunas, stamp: lunas ? (TP.stampLunas || 'LUNAS') : (TP.stampUnpaid || 'BELUM LUNAS'), terms: Laundry.terms() };
  }
  /* o = pesanan laundry. opt.tpl / opt.preview sama seperti rentSaleDoc */
  function laundryDoc(o, mm, opt = {}) {
    const { DB, Laundry, D, rupiah } = window.Ann;
    const d = Doc(mm, opt.preview); const W = d.W; const { TP, st, total, paid, stamp, terms: ldTerms } = laundryParts(o, opt.tpl);
    const k = o.kasir || {}; const cust = o.customer || {}; const items = o.items || [];
    const sub = items.reduce((a, i) => a + i.price * i.qty, 0);
    const pays = (o.payments || []).filter((p) => +p.amount);
    const via = (p) => String(p.via || '').replace(/^Kasir · /, '').split(' · ')[0];
    const sisa = Math.max(0, total - paid);
    const V = Object.assign(storeVars(st, TP), {
      no_nota: o.no || '-', tanggal: D.fmtDateTime(o.createdAt), estimasi: D.fmtDate(Laundry.est(o)), tgl_ambil: o.status === 'selesai' && o.pickedAt ? D.fmtDateTime(o.pickedAt) : '',
      kasir: o.by || ((DB.session() || {}).name || ''), nama: cust.name || '-', no_wa: cust.phone || '-', status_bayar: stamp || '', metode: k.method || (pays[0] ? via(pays[0]) : ''),
      subtotal: rupiah(sub), total: rupiah(total), dibayar: rupiah(paid), sisa: rupiah(sisa), jumlah_barang: `${Laundry.qty(o)} pcs`, catatan: o.notes || '', pesan_penutup: TP.footer || '',
    });
    const BL = {
      rincian: (d) => {
        section(d, 'RINCIAN CUCIAN');
        d.row('Qty x harga', 'Jumlah'); d.hr();
        items.forEach((i, n) => {
          const pre = `${n + 1}. `; wrap(i.name, W - pre.length).forEach((l, j) => d.line((j ? ' '.repeat(pre.length) : pre) + l));
          d.row(' '.repeat(pre.length) + `${i.qty} x ${rupiah(i.price)}`, rupiah(i.qty * i.price));
        });
        d.hr();
        d.row('Jumlah barang', `${Laundry.qty(o)} pcs` + (items.length > 1 ? ` (${items.length} jenis)` : ''));
        d.row('Subtotal', rupiah(sub));
        if (+o.ongkir) d.row('Ongkir antar/jemput', rupiah(o.ongkir));
        if (+o.discount) d.row(o.discountReason ? 'Diskon ' + o.discountReason : 'Diskon', '- ' + rupiah(o.discount));
        d.hr('='); d.row('TOTAL', rupiah(total), { bold: true, tall: true }); d.hr('=');
      },
      pembayaran: (d) => {
        section(d, 'PEMBAYARAN');
        if (pays.length > 1) pays.forEach((p) => d.row(`${shortDT(p.at)} ${via(p)}`.trim(), rupiah(p.amount)));
        d.row(pays.length > 1 ? 'Total dibayar' : 'Dibayar' + (pays[0] && via(pays[0]) ? ` (${via(pays[0])})` : ''), rupiah(paid), { bold: true });
        if (k.method === 'Tunai' && k.received && k.received > paid) d.row('Uang diterima', rupiah(k.received)).row('Kembalian', rupiah(k.change || 0));
        if (sisa > 0) d.row('SISA BAYAR', rupiah(sisa), { bold: true });
      },
      stempel: (d) => stampBlock(d, stamp),
      layanan: () => {},
      ketentuan: (d) => terms(d, 'KETENTUAN', ldTerms),
      tanda_tangan: (d) => signBox(d, o.pickedAt ? D.fmtDate(o.pickedAt) : 'Tgl ambil', 'Paraf pelanggan'),
    };
    renderTpl(d, tplText('laundry', TP), V, BL);
    return d.bytes();
  }
  function testDoc(mm) {
    const d = Doc(mm);
    d.center('ANNAPURNA ADVENTURE', { bold: true, size: 0x01 }).center('Tes printer struk').hr();
    d.row('Perangkat', cfg().name || MODES[mode()].label).row('Kertas', `${mm} mm (${d.W} huruf)`).row('Waktu', new Date().toLocaleString('id-ID'));
    d.hr().row('TOTAL', 'Rp 123.456', { bold: true, tall: true }).hr().center('Bila baris di atas rapi dan tidak terpotong, printer siap dipakai.');
    return d.bytes();
  }

  /* ---------- Bluetooth langsung (BLE) ---------- */
  /* Layanan GATT yang umum dipakai printer thermal murah (RPP02N, MTP-II, PT-210, Xprinter, dll.) */
  const BLE_SERVICES = ['000018f0-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', '49535343-fe7d-4ae5-8fa9-9fafd205e455',
    '0000ff00-0000-1000-8000-00805f9b34fb', '0000ffe0-0000-1000-8000-00805f9b34fb', '0000fee7-0000-1000-8000-00805f9b34fb', '0000ae30-0000-1000-8000-00805f9b34fb',
    '0000ae00-0000-1000-8000-00805f9b34fb', '0000ff80-0000-1000-8000-00805f9b34fb', '0000ffb0-0000-1000-8000-00805f9b34fb'];
  const BLE_NAMES = ['RPP', 'MTP', 'PT-', 'POS', 'Printer', 'BlueTooth Printer', 'Thermal', 'OK', 'XP-', 'MPT', 'RP', 'PRT'];
  const bt = { dev: null, ch: null };
  async function btFind(dev) {
    /* Sambungan GATT pertama sering ditolak (NetworkError) bila printer baru dinyalakan atau baru lepas dari HP lain,
       terutama di Windows: dicoba sampai 3 kali dengan jeda */
    let services = null;
    for (let n = 1; ; n++) {
      try { const srv = await dev.gatt.connect(); services = await srv.getPrimaryServices(); break; }
      catch (e) {
        if (e && e.name === 'NotFoundError') throw new Error('Printer tersambung, tapi jalur cetaknya tidak ditemukan. Di laptop pilih "Bluetooth / kabel USB (laptop)"; di HP coba "Aplikasi RawBT".');
        if (n >= 3 || !e || e.name !== 'NetworkError') throw e;
        try { dev.gatt.disconnect(); } catch (x) { /* abaikan */ }
        await sleep(1000 * n);
      }
    }
    for (const s of services) {
      let chars = []; try { chars = await s.getCharacteristics(); } catch (e) { continue; }
      const c = chars.find((x) => x.properties.write) || chars.find((x) => x.properties.writeWithoutResponse);
      if (c) return c;
    }
    throw new Error('Printer tersambung, tapi jalur cetaknya tidak ditemukan. Coba cara "Aplikasi RawBT" atau kabel.');
  }
  async function btConnect(pick, all) {
    if (bt.ch && bt.dev && bt.dev.gatt.connected) return bt.ch;
    const ask = () => navigator.bluetooth.requestDevice(all ? { acceptAllDevices: true, optionalServices: BLE_SERVICES }
      : { filters: [...BLE_NAMES.map((n) => ({ namePrefix: n })), ...BLE_SERVICES.slice(0, 7).map((s) => ({ services: [s] }))], optionalServices: BLE_SERVICES });
    let dev = bt.dev, ch = null;
    /* Halaman baru: coba printer yang pernah dipilih tanpa memunculkan daftar lagi (bila browser mendukung) */
    const want = cfg().btId;
    if (!dev && !pick && want && navigator.bluetooth.getDevices) {
      try { dev = (await navigator.bluetooth.getDevices()).find((x) => x.id === want) || null; if (dev) ch = await btFind(dev); } catch (e) { dev = null; ch = null; }
    }
    if (!dev || !ch) { if (!dev || pick) dev = await ask(); ch = await btFind(dev); }
    if (dev !== bt.dev) dev.addEventListener('gattserverdisconnected', () => { bt.ch = null; });
    bt.dev = dev; bt.ch = ch;
    save({ btId: dev.id, name: dev.name || 'Printer Bluetooth' });
    return bt.ch;
  }
  async function btWrite(data) {
    const c = await btConnect(false);
    const withResp = !!c.properties.write;
    let size = withResp ? 180 : 20;
    for (let i = 0; i < data.length;) {
      const part = data.slice(i, i + size);
      try { if (withResp) await c.writeValueWithResponse(part); else { await c.writeValueWithoutResponse(part); await sleep(8); } i += part.length; }
      catch (e) { if (size > 20) { size = 20; continue; } throw e; } /* paket terlalu besar untuk printer ini: kecilkan */
    }
  }

  /* ---------- Port COM (Web Serial) ---------- */
  /* Port yang sekali dipilih diingat browser (getPorts) dan ditandai di 'ann-printer'.port, jadi cetak berikutnya tanpa memilih lagi */
  const portKey = (p) => { const i = (p.getInfo && p.getInfo()) || {}; return i.bluetoothServiceClassId ? 'bt:' + i.bluetoothServiceClassId : i.usbVendorId ? `usb:${i.usbVendorId}:${i.usbProductId}` : 'com'; };
  const portName = (p) => { const k = portKey(p); return k.startsWith('bt:') ? 'Printer Bluetooth' : k.startsWith('usb:') ? 'Printer kabel USB' : 'Printer Bluetooth / COM'; };
  let serialCur = null;
  /* Daftar port yang dicoba berurutan. Windows membuat DUA port COM untuk satu printer Bluetooth (keluar & masuk)
     dengan tanda yang sama, jadi bila satu gagal dibuka, port berikutnya dicoba */
  async function serialPorts(pick) {
    if (!pick && serialCur) return [serialCur];
    if (!pick) {
      const ports = (await navigator.serial.getPorts()).reverse(); const want = cfg().port;
      const list = [...ports.filter((x) => portKey(x) === want), ...ports.filter((x) => portKey(x) !== want)];
      if (list.length) return list;
    }
    const p = await navigator.serial.requestPort({ allowedBluetoothServiceClassIds: [SPP] });
    save({ port: portKey(p), name: portName(p) });
    return [p];
  }
  async function serialPort(pick) {
    let err = null;
    for (const p of await serialPorts(pick)) {
      try { await serialOpen(p); serialCur = p; return p; } catch (e) { err = e; }
    }
    serialCur = null; throw err;
  }
  async function serialOpen(port) {
    if (port.writable) return;
    const o = { baudRate: +cfg().baud || 9600 };
    /* Bluetooth: printer yang baru bangun kadang menolak sambungan pertama, jadi dicoba sekali lagi */
    try { await port.open(o); } catch (e) { if (e && e.name === 'InvalidStateError') return; await sleep(1200); await port.open(o); }
  }
  async function serialWrite(data, pick) {
    const port = await serialPort(pick); /* sudah terbuka */
    const w = port.writable.getWriter();
    try { for (let i = 0; i < data.length; i += 512) await w.write(data.slice(i, i + 512)); await sleep(150); }
    finally { w.releaseLock(); try { await port.close(); } catch (e) { /* abaikan */ } }
  }

  /* ---------- Kabel USB langsung (WebUSB) ---------- */
  async function usbDevice(pick) {
    let dev = null;
    if (!pick) dev = (await navigator.usb.getDevices())[0] || null;
    if (!dev) { dev = await navigator.usb.requestDevice({ filters: [{ classCode: 7 }] }).catch(() => navigator.usb.requestDevice({ filters: [] })); save({ name: dev.productName || 'Printer USB' }); }
    return dev;
  }
  async function usbWrite(data, pick) {
    const dev = await usbDevice(pick);
    if (!dev.opened) await dev.open();
    if (!dev.configuration) await dev.selectConfiguration(1);
    let itf = null, ep = null;
    for (const i of dev.configuration.interfaces) for (const alt of i.alternates) {
      const out = alt.endpoints.find((e) => e.direction === 'out' && e.type === 'bulk');
      if (out && (!itf || alt.interfaceClass === 7)) { itf = i; ep = out; }
    }
    if (!itf) throw new Error('Jalur cetak USB tidak ditemukan pada perangkat ini.');
    try { await dev.claimInterface(itf.interfaceNumber); }
    catch (e) { throw new Error('Printer sedang dipakai driver komputer. Di laptop Windows pilih cara "Kabel USB / port COM" atau "Dialog cetak browser".'); }
    try { for (let i = 0; i < data.length; i += 4096) await dev.transferOut(ep.endpointNumber, data.slice(i, i + 4096)); }
    finally { try { await dev.releaseInterface(itf.interfaceNumber); } catch (e) { /* abaikan */ } }
  }

  /* ---------- RawBT (Android) ---------- */
  function rawbtWrite(data) {
    let s = ''; data.forEach((b) => { s += String.fromCharCode(b); });
    location.href = 'intent:base64,' + btoa(s) + '#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;';
  }

  async function send(data, pick, all) {
    const m = mode();
    if (m === 'bt') { if (pick) { bt.dev = null; bt.ch = null; await btConnect(true, all); } return btWrite(data); }
    if (m === 'serial') return serialWrite(data, pick);
    if (m === 'usb') return usbWrite(data, pick);
    if (m === 'rawbt') return rawbtWrite(data);
    throw new Error('browser');
  }
  /* Hanya memilih & menyambungkan printer (tanpa tes cetak); dipakai saat cetak pertama agar yang keluar langsung struknya */
  async function connect(m, all) {
    if (m === 'bt') { bt.dev = null; bt.ch = null; await btConnect(true, all); }
    else if (m === 'serial') { const p = await serialPort(true); try { await p.close(); } catch (e) { /* abaikan */ } }
    else if (m === 'usb') await usbDevice(true);
  }
  const errText = (e) => {
    const n = (e && e.name) || '';
    if (n === 'NotFoundError') return 'Tidak ada printer yang dipilih.';
    if (n === 'SecurityError') return 'Browser menolak akses printer. Pastikan memakai Chrome/Edge dan klik tombol cetak langsung.';
    if (n === 'NetworkError' && mode() === 'serial') return 'Port printer tidak bisa dibuka. Pastikan printer menyala, dekat laptop, dan tidak sedang tersambung ke HP. Bila ada dua port RPP02N, klik Atur printer lalu pilih port yang lain.';
    if (n === 'InvalidStateError') return 'Printer sedang dipakai tab atau aplikasi lain. Tutup tab Annapurna yang lain lalu coba lagi.';
    if (n === 'NetworkError' && mode() === 'bt' && !isAndroid) return 'Bluetooth langsung gagal di laptop ini. Pasangkan printer sekali di Pengaturan Bluetooth Windows, lalu pilih cara "Bluetooth / kabel USB (laptop)".';
    if (n === 'NetworkError') return 'Printer tidak bisa disambungkan. Pastikan printer menyala, dekat, dan tidak sedang tersambung ke HP lain.';
    return (e && e.message) || 'Gagal mengirim ke printer.';
  };
  /* Cetak ke printer langsung. Bila gagal: jendela pilihan "Coba lagi" / "Dialog cetak browser" (fallback = cara lama).
     Tombol di jendela itu = klik baru, jadi browser tetap mengizinkan pop-up cetak & daftar Bluetooth. */
  async function print(data, fallback) {
    const { toast, modal, esc } = window.UI;
    try { await send(data); if (mode() !== 'rawbt') toast('Struk dikirim ke printer.'); return true; }
    catch (e) {
      const m = modal({ title: '<i class="fa-solid fa-triangle-exclamation"></i> Struk belum tercetak', body: `
        <p style="margin:0 0 8px">${esc(e && e.name === 'NotFoundError' ? 'Printer belum dipilih.' : errText(e))}</p>
        <p class="muted" style="margin:0;font-size:13px">Cek printer menyala dan kertas terpasang, lalu coba lagi. Bisa juga cetak lewat dialog cetak browser.</p>`,
        foot: `<button type="button" class="btn btn-light" id="prnSet"><i class="fa-solid fa-gear"></i> Atur printer</button>${fallback ? '<button type="button" class="btn btn-light" id="prnOld"><i class="fa-regular fa-window-maximize"></i> Dialog cetak browser</button>' : ''}<button type="button" class="btn btn-primary" id="prnRe"><i class="fa-solid fa-rotate-right"></i> Coba lagi</button>` });
      m.$('#prnRe').addEventListener('click', () => { m.close(); print(data, fallback); });
      m.$('#prnSet').addEventListener('click', () => { m.close(); setup(); });
      if (fallback) m.$('#prnOld').addEventListener('click', () => { m.close(); fallback(); });
      return false;
    }
  }

  /* ---------- Jendela pengaturan printer (menu akun admin → Printer struk) ---------- */
  /* opts.after (cetak pertama di perangkat ini): tombol jadi "Sambungkan & cetak struk"; setelah tersambung, struk yang diminta langsung dicetak */
  function setup(opts = {}) {
    const { modal, toast, esc } = window.UI; const c = cfg(); const cur = mode(); const after = opts.after;
    const pre = saved() ? cur : recommended();
    const mm = +(Object.assign({ paper: 58 }, window.Ann.DB.settings().receipt || {}).paper) || 58;
    const avail = ORDER.filter((k) => MODES[k].ok());
    const goLabel = after ? 'Sambungkan &amp; cetak struk' : 'Sambungkan &amp; tes cetak';
    const winHelp = isWindows ? `<div class="notice" style="margin-top:12px" id="prnWin"><i class="fa-brands fa-bluetooth-b"></i><div>
        <b>Printer Bluetooth di laptop (mis. RPP02N), cukup sekali:</b>
        <ol style="margin:6px 0 0;padding-left:18px;line-height:1.6;font-size:13px">
          <li>Nyalakan printer, lalu <a href="ms-settings:bluetooth"><b>buka Pengaturan Bluetooth Windows</b></a> → <i>Add device</i> → <i>Bluetooth</i> → <b>RPP02N</b> (PIN bila diminta: <b>0000</b> atau <b>1234</b>).</li>
          <li>Kembali ke sini, klik <b>${goLabel}</b> → pilih <b>RPP02N</b> (atau <i>Standard Serial over Bluetooth link</i>) → <b>Connect</b>.</li>
        </ol>Setelah itu printer diingat: cukup nyalakan printer dan klik cetak struk.</div></div>` : '';
    const m = modal({ title: `<i class="fa-solid fa-print"></i> ${after ? 'Sambungkan printer struk' : 'Printer struk di perangkat ini'}`, size: 'md', body: `
      <p class="muted" style="margin:0 0 12px;font-size:13.5px">${after ? 'Perangkat ini belum tersambung ke printer struk. ' : ''}Pilihan ini hanya berlaku di HP/laptop ini. Ukuran kertas: <b>${mm} mm</b> (diatur Owner di Konfigurasi → Nota &amp; Struk).</p>
      <div class="pk-opts prn-opts">${avail.map((k) => `<label class="pk-opt"><input type="radio" name="prnMode" value="${k}" ${k === pre ? 'checked' : ''}><span><i class="${MODES[k].icon}"></i><b>${MODES[k].label}</b><small>${MODES[k].desc}</small></span></label>`).join('')}</div>
      ${!navigator.bluetooth && !navigator.serial ? '<p class="muted" style="font-size:12.5px;margin:10px 0 0"><i class="fa-solid fa-circle-info"></i> Browser ini tidak bisa menyambung ke printer Bluetooth (mis. iPhone/Safari/Firefox). Pakai Chrome atau Edge.</p>' : ''}
      ${winHelp}
      <div class="notice" style="margin-top:12px" id="prnNow"><i class="fa-solid fa-circle-info"></i><div>${!saved() ? 'Belum ada printer yang disambungkan di perangkat ini.' : cur === 'browser' ? 'Sekarang: dialog cetak browser.' : `Sekarang: <b>${esc(MODES[cur].label)}</b>${c.name ? ' · ' + esc(c.name) : ''}`}</div></div>
      <details style="margin-top:10px" id="prnHelp"><summary>Bila printer tidak tersambung</summary><ol style="font-size:13px;margin:8px 0 0;padding-left:18px;line-height:1.6">
        <li>Nyalakan printer, pastikan kertas terpasang dan baterai cukup.</li>
        <li>Printer hanya bisa tersambung ke satu perangkat. Matikan Bluetooth di HP lain yang pernah memakai printer ini.</li>
        <li><b>Laptop:</b> bila RPP02N tidak ada di daftar port, pasangkan dulu di Pengaturan Bluetooth Windows (langkah di atas). Bila ada dua port, coba yang lain.</li>
        <li><b>HP Android:</b> bila RPP02N tidak muncul di <i>Bluetooth langsung</i>, klik <i>Tampilkan semua perangkat</i>, atau pakai <i>Aplikasi RawBT</i>.</li>
        <li>Tidak bisa juga? Pilih <i>Dialog cetak browser</i> (perlu driver printer terpasang).</li></ol></details>`,
      foot: `<button type="button" class="btn btn-light" id="prnAll" hidden><i class="fa-brands fa-bluetooth-b"></i> Tampilkan semua perangkat</button><button type="button" class="btn btn-primary" id="prnTest"><i class="fa-solid fa-print"></i> ${goLabel}</button>` });
    const sel = () => (m.el.querySelector('input[name="prnMode"]:checked') || {}).value || 'browser';
    const sync = () => {
      const v = sel(); m.$('#prnAll').hidden = v !== 'bt'; if (m.$('#prnWin')) m.$('#prnWin').hidden = v !== 'serial';
      m.$('#prnTest').innerHTML = v === 'browser' ? `<i class="fa-solid fa-check"></i> ${after ? 'Simpan &amp; cetak' : 'Simpan'}` : `<i class="fa-solid fa-print"></i> ${goLabel}`;
    };
    m.el.addEventListener('change', (e) => { if (e.target.name === 'prnMode') sync(); }); sync();
    const run = async (all) => {
      const v = sel(); const prev = cfg(); const had = saved();
      if (v !== prev.mode) { bt.dev = null; bt.ch = null; serialCur = null; }
      save(v === prev.mode ? { mode: v } : { mode: v, name: '', port: '' });
      if (v === 'browser') { toast('Struk akan dicetak lewat dialog cetak browser.'); m.close(); stateBtn(); if (after) after(); return; }
      const b = m.$('#prnTest'); b.disabled = true;
      try {
        if (after) { await connect(v, all); m.close(); stateBtn(); after(); return; }
        await send(testDoc(mm), true, all); toast(v === 'rawbt' ? 'Tes cetak dikirim ke aplikasi RawBT.' : 'Printer tersambung. Cek kertas tes yang keluar.'); m.close();
      } catch (e) {
        toast(e && e.name === 'NotFoundError' ? 'Printer belum dipilih.' : errText(e), 'err');
        if (had) save({ mode: prev.mode, name: prev.name, port: prev.port }); else try { localStorage.removeItem(KEY); } catch (x) { /* abaikan */ }
      } finally { b.disabled = false; stateBtn(); }
    };
    m.$('#prnTest').addEventListener('click', () => run(false));
    m.$('#prnAll').addEventListener('click', () => run(true));
  }
  function stateBtn() {
    const m = mode(), c = cfg();
    const st = document.getElementById('wmPrnSt'); /* status di menu akun admin */
    if (st) st.textContent = !saved() ? 'Belum disambungkan (pakai dialog cetak)' : m === 'browser' ? 'Dialog cetak browser' : MODES[m].label + (c.name ? ' · ' + c.name : '');
    const b = document.getElementById('prnBtn'); if (!b) return;
    b.innerHTML = `<i class="fa-solid fa-print"></i>${m !== 'browser' ? '<span class="dot prn-on"></span>' : ''}`;
    b.title = !saved() ? 'Printer struk belum disambungkan. Klik untuk menyambungkan printer Bluetooth / kabel.' : m === 'browser' ? 'Printer struk: dialog cetak browser. Klik untuk menyambungkan printer Bluetooth / kabel.' : `Printer struk: ${MODES[m].label}${c.name ? ' (' + c.name + ')' : ''}. Klik untuk mengubah.`;
    b.setAttribute('aria-label', b.title);
  }

  window.Printer = { mode, direct, firstTime, recommended, cols, print, setup, stateBtn, rentSaleDoc, laundryDoc, payLabels, payVia, rentExtras, extraUnpaid, tplText, fmtWa, waStruk, socOn, laundryParts, payState, stampText, testDoc, Doc, ascii, wrap, MODES };
})();
