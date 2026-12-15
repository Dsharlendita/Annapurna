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
  const firstTime = () => !saved() && !!document.getElementById('prnBtn') && recommended() !== 'browser';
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

  /* ---------- Jendela pengaturan printer (tombol printer di topbar admin) ---------- */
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
    const b = document.getElementById('prnBtn'); if (!b) return;
    const m = mode(), c = cfg();
    b.innerHTML = `<i class="fa-solid fa-print"></i>${m !== 'browser' ? '<span class="dot prn-on"></span>' : ''}`;
    b.title = !saved() ? 'Printer struk belum disambungkan. Klik untuk menyambungkan printer Bluetooth / kabel.' : m === 'browser' ? 'Printer struk: dialog cetak browser. Klik untuk menyambungkan printer Bluetooth / kabel.' : `Printer struk: ${MODES[m].label}${c.name ? ' (' + c.name + ')' : ''}. Klik untuk mengubah.`;
    b.setAttribute('aria-label', b.title);
  }

  window.Printer = { mode, direct, firstTime, recommended, cols, print, setup, stateBtn, rentSaleDoc, laundryDoc, testDoc, Doc, ascii, wrap, MODES };
})();
