/* Printer struk thermal (ESC/POS) — cetak langsung ke printer kasir tanpa dialog cetak browser.
   Cara sambung (dipilih per perangkat, disimpan di localStorage 'ann-printer'):
   - bt      : Bluetooth langsung (Web Bluetooth / BLE). Chrome/Edge di Android, Windows, Mac. Mis. printer "RPP02N".
   - serial  : Port COM (Web Serial). Laptop Windows: kabel USB yang muncul sebagai COM, atau Bluetooth yang sudah
               dipasangkan di Pengaturan Windows (muncul sebagai "Standard Serial over Bluetooth link").
   - usb     : Kabel USB langsung (WebUSB). Untuk HP Android dengan kabel OTG; di Windows biasanya ditolak driver.
   - rawbt   : Aplikasi RawBT di Android (Bluetooth klasik), cadangan bila Bluetooth langsung tidak menemukan printer.
   - browser : Dialog cetak browser (cara lama). Perlu driver printer terpasang, mis. "POS-58" di Windows.
   Kertas 58 mm = 32 karakter per baris, 80 mm = 48 karakter (font A). */
(function () {
  const KEY = 'ann-printer';
  const enc = new TextEncoder();
  const isAndroid = /Android/i.test(navigator.userAgent || '');
  const cfg = () => { try { return Object.assign({ mode: 'browser' }, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return { mode: 'browser' }; } };
  const save = (patch) => { const c = Object.assign(cfg(), patch); try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* abaikan */ } return c; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const MODES = {
    bt: { label: 'Bluetooth langsung', icon: 'fa-brands fa-bluetooth-b', ok: () => !!(navigator.bluetooth && window.isSecureContext),
      desc: 'Untuk printer Bluetooth seperti RPP02N. Pakai Chrome atau Edge di HP Android / laptop.' },
    serial: { label: 'Kabel USB / port COM (laptop)', icon: 'fa-solid fa-plug', ok: () => !!(navigator.serial && window.isSecureContext),
      desc: 'Laptop Windows dengan Chrome/Edge: printer lewat kabel USB, atau Bluetooth yang sudah dipasangkan di Pengaturan Windows.' },
    usb: { label: 'Kabel USB langsung (HP Android)', icon: 'fa-brands fa-usb', ok: () => !!(navigator.usb && window.isSecureContext),
      desc: 'HP Android dengan kabel OTG ke printer. Di laptop Windows biasanya tidak bisa (dipegang driver Windows).' },
    rawbt: { label: 'Aplikasi RawBT (Android)', icon: 'fa-solid fa-mobile-screen', ok: () => isAndroid,
      desc: 'Cadangan bila printer tidak muncul di Bluetooth langsung. Pasang aplikasi RawBT dari Play Store, pilih printer di sana.' },
    browser: { label: 'Dialog cetak browser', icon: 'fa-solid fa-print', ok: () => true,
      desc: 'Cara lama. Printer harus sudah terpasang di komputer (driver mis. POS-58), lalu pilih printernya di jendela cetak.' },
  };
  const mode = () => { const m = cfg().mode; return MODES[m] && MODES[m].ok() ? m : 'browser'; };
  const direct = () => mode() !== 'browser';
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
  function Doc(mm) {
    const W = cols(mm), B = [0x1b, 0x40, 0x1b, 0x74, 0x00]; /* reset + code page PC437 */
    const raw = (...b) => { B.push(...b); return d; };
    const put = (s) => { enc.encode(ascii(s)).forEach((x) => B.push(x)); };
    const d = {
      W,
      raw,
      align: (n) => raw(0x1b, 0x61, n),
      bold: (on) => raw(0x1b, 0x45, on ? 1 : 0),
      size: (n) => raw(0x1d, 0x21, n), /* 0x00 normal · 0x01 tinggi 2x · 0x11 lebar & tinggi 2x */
      line: (s = '') => { put(s); return raw(0x0a); },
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
      feed: (n = 1) => raw(0x1b, 0x64, n),
      bytes: () => { d.feed(4); return Uint8Array.from(B); },
    };
    return d;
  }

  /* ---------- Isi struk (sama dengan struk HTML di UI.printStruk / UI.ldStruk) ---------- */
  function rentSaleDoc(x, kind, mm) {
    const { DB, Rules, D, rupiah } = window.Ann;
    const st = DB.settings(); const RC = Object.assign({ footerRent: 'Bawa struk ini & kartu identitas saat mengembalikan barang.', footerSale: 'Barang yang sudah dibeli tidak dapat ditukar kecuali cacat produksi.' }, st.receipt || {});
    const d = Doc(mm); const k = x.kasir || {}; const paid = Rules.paidTotal(x);
    const L = kind === 'sale' ? x.items.map((i) => [i.name, `${i.qty} x ${rupiah(i.price)}`, rupiah(i.qty * i.price)]) : x.items.map((i) => [i.name, `${i.qty} x ${rupiah(Rules.lineUnit(i, x.days))}`, rupiah(i.qty * Rules.lineUnit(i, x.days))]);
    d.center('ANNAPURNA ADVENTURE', { bold: true, size: 0x01 }).center(st.address || '').center('WA ' + (st.phone || '')).hr();
    d.row('No. nota', window.NO(x), { bold: true }).row('Tanggal', D.fmtDateTime(x.createdAt)).row('Kasir', k.by || ((DB.session() || {}).name || '-')).row('Customer', x.customer.name);
    if (kind === 'rent') d.row('Sewa', D.fmtRange(x.start, x.end) + ' - ' + x.days + ' mlm').row('Kembali maks.', D.fmtDate(x.end) + ' 22.00');
    d.hr(); L.forEach(([n, q, t]) => { d.text(n).row('  ' + q, t); }); d.hr();
    d.row('Subtotal', rupiah(x.subtotal));
    if (x.discount) d.row(DB.discLabel(x.discount), '- ' + rupiah(x.discount.amount || x.discount.fixed || 0));
    if (x.settleDisc && +x.settleDisc.amount) d.row('Diskon pelunasan', '- ' + rupiah(x.settleDisc.amount));
    d.row('TOTAL', rupiah(x.total), { bold: true, tall: true });
    d.row('Dibayar (' + (k.method || x.method || '-') + ')', rupiah(paid));
    if (k.method === 'Tunai') d.row('Tunai', rupiah(k.received || paid)).row('Kembalian', rupiah(k.change || 0));
    if (x.total - paid > 0) d.row('Sisa bayar saat ambil', rupiah(x.total - paid), { bold: true });
    if ((x.svc || []).length) { d.hr(); x.svc.forEach((v) => d.row(v.kind === 'pasang' ? 'Jasa tenda' + (v.note ? ' (' + v.note + ')' : '') : 'Ongkir antar/jemput', rupiah(v.amount))); d.row('Layanan dibayar', rupiah(x.svc.reduce((a, v) => a + v.amount, 0)), { bold: true }); }
    d.hr().center((kind === 'rent' ? RC.footerRent : RC.footerSale) || '').center('Terima kasih!', { bold: true }).center('IG ' + (st.instagram || '@annapurnaadv'));
    return d.bytes();
  }
  /* Laundry: baris teks sudah disusun UI.ldStruk (T = rincian, P = pembayaran) */
  function laundryDoc(p, mm) {
    const d = Doc(mm);
    d.center('ANNAPURNA ADVENTURE', { bold: true, size: 0x01 }).center('LAUNDRY OUTDOOR EQUIPMENT', { bold: true }).center(p.address).center('WA ' + p.phone).hr('=');
    p.T.forEach((l) => d.line(l));
    d.row('TOTAL', p.total, { bold: true, tall: true });
    p.P.forEach((l) => d.line(l));
    d.feed(1).center(`[ ${p.stamp} ]`, { bold: true, size: 0x11 }).feed(1);
    if (p.notes) d.hr().text('Catatan: ' + p.notes);
    d.hr().bold(1).line('KETENTUAN').bold(0);
    p.terms.forEach((t, i) => { const w = wrap(t, d.W - 3); w.forEach((l, j) => d.line((j ? '   ' : `${i + 1}. `.padEnd(3)) + l)); });
    const half = Math.floor((d.W - 2) / 2);
    d.feed(2).line('.'.repeat(half) + '  ' + '.'.repeat(half)).line(p.pickLabel.padEnd(half).slice(0, half) + '  ' + 'Paraf pelanggan'.slice(0, half));
    d.hr('=').center('Simpan struk ini untuk pengambilan.').center('Terima kasih!', { bold: true }).center('IG ' + p.instagram);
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
    const srv = await dev.gatt.connect();
    const services = await srv.getPrimaryServices();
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
  async function serialPort(pick) {
    if (!pick) { const ports = await navigator.serial.getPorts(); if (ports.length) return ports[ports.length - 1]; }
    return navigator.serial.requestPort({ allowedBluetoothServiceClassIds: ['00001101-0000-1000-8000-00805f9b34fb'] });
  }
  async function serialWrite(data, pick) {
    const port = await serialPort(pick);
    if (!port.writable) await port.open({ baudRate: +cfg().baud || 9600 });
    const w = port.writable.getWriter();
    try { for (let i = 0; i < data.length; i += 512) await w.write(data.slice(i, i + 512)); await sleep(150); }
    finally { w.releaseLock(); try { await port.close(); } catch (e) { /* abaikan */ } }
    const info = port.getInfo ? port.getInfo() : {};
    save({ name: info.bluetoothServiceClassId ? 'Printer Bluetooth (COM)' : 'Printer kabel (COM)' });
  }

  /* ---------- Kabel USB langsung (WebUSB) ---------- */
  async function usbWrite(data, pick) {
    let dev = null;
    if (!pick) dev = (await navigator.usb.getDevices())[0] || null;
    if (!dev) dev = await navigator.usb.requestDevice({ filters: [{ classCode: 7 }] }).catch(() => navigator.usb.requestDevice({ filters: [] }));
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
    save({ name: dev.productName || 'Printer USB' });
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
  const errText = (e) => {
    const n = (e && e.name) || '';
    if (n === 'NotFoundError') return 'Tidak ada printer yang dipilih.';
    if (n === 'SecurityError') return 'Browser menolak akses printer. Pastikan memakai Chrome/Edge dan klik tombol cetak langsung.';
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

  /* ---------- Jendela pengaturan printer (tombol printer di topbar admin) ---------- */
  function setup() {
    const { modal, toast, esc } = window.UI; const c = cfg(); const cur = mode();
    const mm = +(Object.assign({ paper: 58 }, window.Ann.DB.settings().receipt || {}).paper) || 58;
    const avail = Object.keys(MODES).filter((k) => MODES[k].ok());
    const m = modal({ title: '<i class="fa-solid fa-print"></i> Printer struk di perangkat ini', size: 'md', body: `
      <p class="muted" style="margin:0 0 12px;font-size:13.5px">Pilihan ini hanya berlaku di HP/laptop ini. Ukuran kertas: <b>${mm} mm</b> (diatur Owner di Konfigurasi → Nota &amp; Struk).</p>
      <div class="pk-opts prn-opts">${avail.map((k) => `<label class="pk-opt"><input type="radio" name="prnMode" value="${k}" ${k === cur ? 'checked' : ''}><span><i class="${MODES[k].icon}"></i><b>${MODES[k].label}</b><small>${MODES[k].desc}</small></span></label>`).join('')}</div>
      ${!navigator.bluetooth ? '<p class="muted" style="font-size:12.5px;margin:10px 0 0"><i class="fa-solid fa-circle-info"></i> Browser ini tidak mendukung Bluetooth langsung (mis. iPhone/Safari/Firefox). Pakai Chrome atau Edge.</p>' : ''}
      <div class="notice" style="margin-top:12px" id="prnNow"><i class="fa-solid fa-circle-info"></i><div>${cur === 'browser' ? 'Sekarang: dialog cetak browser.' : `Sekarang: <b>${esc(MODES[cur].label)}</b>${c.name ? ' · ' + esc(c.name) : ''}`}</div></div>
      <details style="margin-top:10px" id="prnHelp"><summary>Cara menyambungkan printer RPP02N</summary><ol style="font-size:13px;margin:8px 0 0;padding-left:18px;line-height:1.6">
        <li>Nyalakan printer, pastikan kertas terpasang.</li>
        <li><b>HP Android:</b> pilih <i>Bluetooth langsung</i> → <i>Sambungkan &amp; tes cetak</i> → pilih <b>RPP02N</b> di daftar. Bila RPP02N tidak muncul, klik <i>Tampilkan semua perangkat</i>, atau pakai <i>Aplikasi RawBT</i>.</li>
        <li><b>Laptop dengan kabel USB:</b> colok kabel, pilih <i>Kabel USB / port COM</i> → pilih port printer. Bila tidak ada port yang muncul, pasang driver printer lalu pakai <i>Dialog cetak browser</i>.</li>
        <li><b>Laptop dengan Bluetooth:</b> pasangkan RPP02N dulu di Pengaturan Windows → Bluetooth, lalu pilih <i>Bluetooth langsung</i> atau <i>Kabel USB / port COM</i> (port Bluetooth).</li>
        <li>Printer hanya bisa tersambung ke satu perangkat. Putuskan dari HP lain dulu bila gagal.</li></ol></details>`,
      foot: `<button type="button" class="btn btn-light" id="prnAll" hidden><i class="fa-brands fa-bluetooth-b"></i> Tampilkan semua perangkat</button><button type="button" class="btn btn-primary" id="prnTest"><i class="fa-solid fa-print"></i> Sambungkan &amp; tes cetak</button>` });
    const sel = () => (m.el.querySelector('input[name="prnMode"]:checked') || {}).value || 'browser';
    const sync = () => { const v = sel(); m.$('#prnAll').hidden = v !== 'bt'; m.$('#prnTest').innerHTML = v === 'browser' ? '<i class="fa-solid fa-check"></i> Simpan' : '<i class="fa-solid fa-print"></i> Sambungkan &amp; tes cetak'; };
    m.el.addEventListener('change', (e) => { if (e.target.name === 'prnMode') sync(); }); sync();
    const run = async (all) => {
      const v = sel(); const prev = cfg();
      if (v !== prev.mode) { bt.dev = null; bt.ch = null; }
      save({ mode: v, name: v === prev.mode ? prev.name : '' });
      if (v === 'browser') { toast('Struk akan dicetak lewat dialog cetak browser.'); m.close(); stateBtn(); return; }
      const b = m.$('#prnTest'); b.disabled = true;
      try { await send(testDoc(mm), true, all); toast(v === 'rawbt' ? 'Tes cetak dikirim ke aplikasi RawBT.' : 'Printer tersambung. Cek kertas tes yang keluar.'); m.close(); }
      catch (e) { if (!(e && e.name === 'NotFoundError')) toast(errText(e), 'err'); else toast('Printer belum dipilih.', 'err'); save({ mode: prev.mode, name: prev.name }); }
      finally { b.disabled = false; stateBtn(); }
    };
    m.$('#prnTest').addEventListener('click', () => run(false));
    m.$('#prnAll').addEventListener('click', () => run(true));
  }
  function stateBtn() {
    const b = document.getElementById('prnBtn'); if (!b) return;
    const m = mode(), c = cfg();
    b.innerHTML = `<i class="fa-solid fa-print"></i>${m !== 'browser' ? '<span class="dot prn-on"></span>' : ''}`;
    b.title = m === 'browser' ? 'Printer struk: dialog cetak browser. Klik untuk menyambungkan printer Bluetooth / kabel.' : `Printer struk: ${MODES[m].label}${c.name ? ' (' + c.name + ')' : ''}. Klik untuk mengubah.`;
    b.setAttribute('aria-label', b.title);
  }

  window.Printer = { mode, direct, cols, print, setup, stateBtn, rentSaleDoc, laundryDoc, testDoc, Doc, ascii, wrap, MODES };
})();
