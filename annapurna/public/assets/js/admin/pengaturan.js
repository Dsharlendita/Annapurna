(function () {
  if (window.Admin.blocked) return;
  const { DB, Rules, STATUS, D, rupiah } = Ann;
  const { $, $$, esc, asset, url, param, toast, modal, confirmBox, pill, downloadCSV, bindExport, validate, fileToDataURL } = UI;
  const owner = Admin.isOwner;
  Admin.init('pengaturan', owner ? 'Pengaturan' : 'Profil Saya');
  let S;
  const F = $('#sf'), E = F.elements;
  /* Form halaman penuh: peringatkan bila keluar/kembali saat ada perubahan belum disimpan (Profil Toko & Rekening). */
  const guard = UI.unsavedGuard(F, { saveSelector: '[type=submit]' });
  const FIELDS = ['storeName', 'hours', 'phone', 'whatsapp', 'email', 'address'];
  /* Media sosial: daftar bebas (+ Tambah medsos). instagram & tiktok tetap diisi dari daftar ini untuk bagian lama yang masih membacanya. */
  const SOC = DB.SOC;
  const socRow = (x) => { const P = SOC[x.type] || SOC.instagram;
    return `<div class="soc-row"><span class="soc-ic"><i class="${P.icon}"></i></span><select class="input" data-k="type" aria-label="Platform">${Object.entries(SOC).map(([k, v]) => `<option value="${k}" ${k === x.type ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select>
      <input class="input" data-k="handle" value="${esc(x.handle || '')}" placeholder="${esc(P.ph)}" aria-label="Username atau link"><button type="button" class="btn btn-danger btn-xs" data-rmsoc aria-label="Hapus medsos"><i class="fa-regular fa-trash-can"></i></button></div>`; };
  const readSoc = () => $$('#socList .soc-row').map((r) => ({ type: r.querySelector('[data-k=type]').value, handle: r.querySelector('[data-k=handle]').value.trim() })).filter((x, i, a) => x.handle && a.findIndex((y) => y.type === x.type && y.handle.toLowerCase() === x.handle.toLowerCase()) === i); /* baris kembar digabung */
  const lineRow = (v) => `<div class="row"><textarea class="textarea" rows="2">${esc(v)}</textarea><button type="button" class="btn btn-danger btn-xs" data-rmline aria-label="Hapus"><i class="fa-regular fa-trash-can"></i></button></div>`;
  const bankRow = (b) => `<div class="bank-row"><input class="input" placeholder="Bank" value="${esc(b.bank)}" data-k="bank"><input class="input" placeholder="No. rekening" value="${esc(b.number)}" data-k="number"><input class="input" placeholder="Atas nama" value="${esc(b.holder)}" data-k="holder"><button type="button" class="btn btn-danger btn-xs" data-rmbank aria-label="Hapus"><i class="fa-regular fa-trash-can"></i></button></div>`;
  /* QRIS Toko: disimpan sebagai path gambar (storage/qris/...) di settings.qrisImg, diperlakukan seperti data
     pembayaran (nomor rekening), bukan foto produk — tanpa crop paksa jadi persegi (QRIS bank biasanya potret
     dengan logo & nama merchant). Baru berlaku setelah "Simpan pengaturan" ditekan (Batalkan perubahan membatalkan). */
  let qrisImg = '', qrisUpload = null;
  function renderQris() {
    $('#qrisBody').innerHTML = qrisImg
      ? `<div class="qris-prev" style="display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap">
          <img src="${asset(qrisImg)}" alt="QRIS Toko" style="width:160px;max-width:100%;border:1px solid var(--line,#ddd);border-radius:8px;background:#fff">
          <div style="display:flex;gap:8px;flex-direction:column">
            <button type="button" class="btn btn-light btn-sm" id="qrisChange"><i class="fa-solid fa-rotate"></i> Upload / Ganti QR</button>
            <button type="button" class="btn btn-danger btn-sm" id="qrisRemove"><i class="fa-regular fa-trash-can"></i> Hapus</button>
          </div></div>`
      : `<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">
          <div class="muted" style="font-size:12.5px;max-width:34ch">Belum ada QR QRIS toko. Pelanggan yang membayar lewat QRIS tidak akan melihat opsi ini sampai diunggah.</div>
          <button type="button" class="btn btn-light btn-sm" id="qrisChange"><i class="fa-solid fa-upload"></i> Upload / Ganti QR</button>
        </div>`;
    const ch = $('#qrisChange'); if (ch) ch.addEventListener('click', () => $('#qrisFile').click());
    const rm = $('#qrisRemove'); if (rm) rm.addEventListener('click', () => { qrisImg = ''; qrisUpload = null; renderQris(); });
  }
  $('#qrisFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { toast('Format QR harus JPG, PNG, atau WEBP.', 'err'); return; }
    if (f.size > 5 * 1024 * 1024) { toast('Ukuran file QR maksimal 5 MB.', 'err'); return; }
    // Hanya diperkecil & dikompres (menjaga rasio asli), TIDAK dipotong persegi seperti foto produk.
    const dataUrl = await fileToDataURL(f, 1000);
    qrisImg = dataUrl; renderQris();
    const mine = dataUrl;
    qrisUpload = UI.uploadImage(dataUrl, 'qris').then((path) => { if (qrisImg === mine && path && path !== dataUrl) { qrisImg = path; renderQris(); } return path; });
  });
  async function load() {
    const res = await Api.try('GET', 'api/admin/pengaturan', null, () => DB.settings());
    S = (res && res.data) || DB.settings();
    FIELDS.forEach((k) => (E[k].value = S[k] || ''));
    $('#banks').innerHTML = (S.banks || []).map(bankRow).join('');
    qrisImg = S.qrisImg || ''; qrisUpload = null; renderQris();
    const soc = Array.isArray(S.socials) ? S.socials : DB.socials(S).map((x) => ({ type: x.type, handle: x.handle }));
    $('#socList').innerHTML = soc.map(socRow).join('');
    guard.markClean();
  }
  function show(t) {
    $$('#tabs .tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === t));
    $$('[data-pane]').forEach((s) => (s.hidden = s.dataset.pane !== t));
    $('#saveBar').style.display = t === 'akun' ? 'none' : 'flex';
  }
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (b) show(b.dataset.tab); });
  document.querySelector('.content').addEventListener('click', (e) => {
    if (e.target.closest('[data-rmline]')) e.target.closest('.row').remove();
    if (e.target.closest('[data-rmbank]')) { if ($$('.bank-row').length <= 1) { toast('Minimal satu rekening pembayaran.', 'err'); return; } e.target.closest('.bank-row').remove(); }
    const al = e.target.closest('[data-addline]'); if (al) { $('#' + al.dataset.addline).insertAdjacentHTML('beforeend', lineRow('')); $('#' + al.dataset.addline).lastElementChild.querySelector('textarea').focus(); }
  });
  $('#addSoc').addEventListener('click', () => { const used = readSoc().map((x) => x.type); const type = Object.keys(SOC).find((k) => !used.includes(k)) || 'link';
    $('#socList').insertAdjacentHTML('beforeend', socRow({ type, handle: '' })); $('#socList').lastElementChild.querySelector('[data-k=handle]').focus(); });
  $('#socList').addEventListener('click', (e) => { const b = e.target.closest('[data-rmsoc]'); if (b) b.closest('.soc-row').remove(); });
  $('#socList').addEventListener('change', (e) => { const sel = e.target.closest('[data-k=type]'); if (!sel) return; const P = SOC[sel.value]; const row = sel.closest('.soc-row');
    row.querySelector('.soc-ic').innerHTML = `<i class="${P.icon}"></i>`; row.querySelector('[data-k=handle]').placeholder = P.ph; });
  $('#addBank').addEventListener('click', () => $('#banks').insertAdjacentHTML('beforeend', bankRow({ bank: '', number: '', holder: S.storeName })));
  $('#revert').addEventListener('click', () => { load(); toast('Perubahan dibatalkan.'); });
  F.addEventListener('submit', async (e) => {
    e.preventDefault();
    const ok = validate(F, { storeName: (v) => (!v ? 'Wajib diisi.' : ''), whatsapp: (v) => (!/^62\d{8,13}$/.test(v) ? 'Gunakan format 628xxxxxxxxx.' : ''), email: (v) => (!UI.isEmail(v) ? 'Email tidak valid.' : '') });
    if (!ok) { const bad = F.querySelector('.err'); const pane = bad && bad.closest('[data-pane]'); if (pane) show(pane.dataset.pane); return; }
    const banks = $$('.bank-row').map((r) => ({ bank: r.querySelector('[data-k=bank]').value.trim(), number: r.querySelector('[data-k=number]').value.trim(), holder: r.querySelector('[data-k=holder]').value.trim() })).filter((b) => b.bank && b.number);
    if (!banks.length) { show('bayar'); toast('Isi minimal satu rekening yang lengkap.', 'err'); return; }
    const lines = (id) => $$(`#${id} textarea`).map((t) => t.value.trim()).filter(Boolean);
    if (qrisUpload) { const btn0 = F.querySelector('[type="submit"]'); btn0.disabled = true; await qrisUpload.catch(() => {}); btn0.disabled = false; }
    /* Server hanya mengirim 8 kolom profil toko: gabungkan dengan pengaturan lengkap supaya ketentuan, kebijakan, dll. tidak hilang */
    const next = Object.assign({}, DB.settings(), S, { banks, qrisImg });
    FIELDS.forEach((k) => (next[k] = E[k].value.trim()));
    next.socials = readSoc();
    const first = (t) => (next.socials.find((x) => x.type === t) || {}).handle || '';
    next.instagram = first('instagram'); next.tiktok = first('tiktok');
    const btn = F.querySelector('[type="submit"]');
    const r = await Api.busy(btn, () => Api.try('POST', 'api/admin/pengaturan', next, () => DB.saveSettings(next)), 'Menyimpan…');
    if (r && r.ok) {
      DB.saveSettings(next);
      await load();
      toast(r.msg || 'Pengaturan disimpan dan tercatat di histori.');
    } else if (r) {
      toast(r.msg || 'Gagal menyimpan pengaturan.', 'err');
    }
  });
  const A = $('#af'); A.elements.aname.value = Admin.me.name; A.elements.aphone.value = Admin.me.phone || '';
  A.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validate(A, { aname: (v) => (v.length < 3 ? 'Minimal 3 huruf.' : '') })) return;
    const payload = { name: A.elements.aname.value.trim(), phone: A.elements.aphone.value.trim() };
    const btn = A.querySelector('[type="submit"]');
    const r = await Api.busy(btn, () => Api.try('POST', 'api/akun/profil', payload, () => DB.updateProfile(payload)), 'Menyimpan…');
    if (r && r.ok) {
      DB.updateProfile(payload);
      toast('Profil disimpan.');
      setTimeout(() => location.reload(), 600);
    } else if (r) {
      toast(r.msg || 'Gagal menyimpan profil.', 'err');
    }
  });
  const P = $('#pf');
  P.addEventListener('submit', async (e) => { e.preventDefault(); if (!validate(P, { old: (v) => (!v ? 'Wajib diisi.' : ''), npw: (v) => (v.length < 6 ? 'Minimal 6 karakter.' : '') })) return;
    const r = await Api.busy(P.querySelector('[type="submit"]'), () => Api.changePassword(P.elements.old.value, P.elements.npw.value), 'Menyimpan…'); if (!r) return;
    if (!r.ok) { if (r.field === 'old') validate(P, { old: () => r.msg || 'Kata sandi lama salah.' }); else toast(r.msg, 'err'); return; } P.reset(); toast('Kata sandi diganti.'); });
  /* Lupa kata sandi lama: atur ulang lewat kode ke email akun (Owner & Admin yang sedang masuk) */
  UI.forgotOldLink(P);
  if ($('#reset')) $('#reset').addEventListener('click', async () => { if (!(await confirmBox({ title: 'Setel ulang data demo?', text: 'Semua data kembali ke contoh awal, termasuk histori sistem demo. Kamu tetap masuk sebagai owner.', ok: 'Setel ulang', danger: true }))) return; DB.reset(); toast('Data demo dipulihkan.'); setTimeout(() => location.reload(), 700); });
  if (owner) { load(); if (param('tab')) show(param('tab')); }
  else {
    $('#tabs').hidden = true; if ($('#demoPanel')) $('#demoPanel').remove(); show('akun');
    $('.page-sub').textContent = 'Ubah nama, nomor HP, dan kata sandi akunmu. Pengaturan toko hanya dapat diubah oleh Owner.';
    $('#akunHead').textContent = 'Profil staff';
  }
})();

