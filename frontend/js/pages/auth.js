/* Masuk, ganti password wajib, unggah foto pertama, dan pilih portal. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;

  const pondok = () => App.identitasPondok;

  /* ---------- Masuk ---------- */
  App.halamanMasuk = (akar) => {
    const unit = App.unit.ambil();
    App.pasang(akar, html`
      <main class="min-h-dvh lg:grid lg:grid-cols-2">
        <section class="motif flex flex-col justify-center gap-4 px-6 py-8 text-white lg:px-16">
          <div class="mx-auto flex w-full max-w-md items-center gap-4 lg:flex-col lg:items-start">
            ${ui.lambang(pondok().ikon_url, 'size-14 lg:size-20')}
            <div class="min-w-0">
              <p class="text-lg font-bold leading-snug lg:text-4xl" data-nama-pondok>${pondok().nama_pondok}</p>
              <p class="mt-1 text-sm text-white/85 lg:mt-3 lg:text-base">Portal wali santri, ustadz, musyrif, admin, dan mudir.</p>
            </div>
          </div>
        </section>
        <section class="flex flex-col items-center justify-center px-4 py-6 lg:py-10">
          <form class="kartu grid w-full max-w-md gap-4 lg:p-8" id="form-masuk" novalidate>
            <h1 class="text-2xl font-bold tracking-tight" tabindex="-1">Masuk ke Portal</h1>
            <fieldset>
              <legend class="label-isian">Unit</legend>
              <div class="pilih-unit">
                ${App.unit.daftar.map((u) => html`<label><input type="radio" name="unit" value="${u}" class="sr-only" ${u === unit ? 'checked' : ''}><span>${App.unit.nama(u)}</span></label>`)}
              </div>
              <p class="mt-2 text-sm text-teks-2" data-bantuan-unit hidden>Untuk Mudir dan Ustadz atau Ustadzah Taklim.</p>
            </fieldset>
            <div data-pesan></div>
            ${ui.isian({ id: 'username', label: 'Username', autocomplete: 'username', maks: 60, contoh: 'wali.namaanak atau nama.depan' })}
            ${ui.isian({ id: 'password', label: 'Password', tipe: 'password', autocomplete: 'current-password', maks: 100 })}
            ${ui.tombol({ label: 'Masuk', ikon: 'log-in', tipe: 'submit', penuh: true })}
            <nav class="flex flex-wrap items-center justify-between gap-x-4" aria-label="Bantuan masuk">
              <a href="#/aktivasi" class="tautan">Aktivasi Akun</a>
              <a href="#/lupa" class="tautan">Lupa Password</a>
              <a href="#/situs" class="tautan gap-1.5">${ui.ikon('house', 'size-4')}<span>Beranda Pondok</span></a>
            </nav>
            <p class="flex gap-2 rounded-xl bg-soft p-3 text-sm text-deep">${ui.ikon('info', 'size-5')}<span>Akun dibuat oleh Admin. Tidak menerima kode WhatsApp? Minta kartu akun ke Admin.</span></p>
          </form>
        </section>
      </main>`);

    const form = akar.querySelector('#form-masuk');
    const nama = form.querySelector('#username');
    nama.autocapitalize = 'none';
    nama.spellcheck = false;
    const pesan = form.querySelector('[data-pesan]');
    const tombol = form.querySelector('[type="submit"]');
    const tampil = (warna, teks, ikon) => App.pasang(pesan, ui.peringatan(warna, teks, ikon));
    const cekUnit = () => {
      const u = App.unit.ambil();
      pesan.textContent = '';
      form.querySelector('[data-bantuan-unit]').hidden = u !== 'supreme';
      if (!App.api.terpasang(u)) return tampil('biru', 'Server ' + App.unit.nama(u) + ' belum dipasang.');
      App.api.hangatkan(u);
    };
    form.addEventListener('change', (e) => {
      if (e.target.name !== 'unit') return;
      App.unit.pilih(e.target.value);
      cekUnit();
    });
    cekUnit();

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (tombol.disabled) return;
      ui.bersihkanGalat(form);
      const { username = '', password = '' } = ui.nilaiForm(form);
      if (!username.trim()) return ui.galatIsian(form, 'username', 'Username wajib diisi.');
      if (!password) return ui.galatIsian(form, 'password', 'Password wajib diisi.');
      const u = App.unit.ambil();
      pesan.textContent = '';
      ui.sibuk(tombol, 'Memeriksa…');
      const unitRadio = form.querySelectorAll('input[name="unit"]');
      unitRadio.forEach((r) => { r.disabled = true; });
      const r = await App.api.sekali('masuk', { username: username.trim(), password }, { unit: u });
      if (!form.isConnected) return;
      if (r.success) {
        App.router.reset();
        App.sesi.mulai(r.data.profil, r.data.token, u);
        // Portal akun ini diunduh lebih dulu agar langsung terbuka.
        App.sesi.portal().forEach((p) => App.muatSkrip('js/pages/' + p + '.js').catch(() => {}));
        location.hash = '#/';
        return;
      }
      ui.selesaiSibuk(tombol);
      unitRadio.forEach((x) => { x.disabled = false; });
      if (r.code === 'TERKUNCI') tampil('kuning', r.message);
      else tampil('merah', r.message);
      if (r.code === 'SALAH') {
        const kata = form.querySelector('#password');
        kata.value = '';
        kata.focus();
      }
    });
  };

  /* ---------- Formulir password, dipakai di layar wajib ganti dan halaman Akun ---------- */
  App.formPassword = ({ lama = false, label = 'Simpan' } = {}) => {
    const sesi = App.sesi.ambil();
    return html`<form class="grid gap-4" novalidate data-form-password>
      <input type="text" class="sr-only" autocomplete="username" value="${sesi.username}" readonly tabindex="-1" aria-hidden="true">
      <div data-pesan></div>
      ${lama ? ui.isian({ id: 'lama', label: 'Password Lama', tipe: 'password', autocomplete: 'current-password', maks: 100 }) : ''}
      ${ui.isian({ id: 'baru', label: 'Password Baru', tipe: 'password', autocomplete: 'new-password', maks: 100, bantuan: 'Minimal 6 karakter.' })}
      ${ui.isian({ id: 'ulang', label: 'Ulangi Password', tipe: 'password', autocomplete: 'new-password', maks: 100 })}
      ${ui.tombol({ label, ikon: 'check', tipe: 'submit', penuh: true })}
    </form>`;
  };

  App.pasangFormPassword = (form, sukses) => {
    const tombol = form.querySelector('[type="submit"]');
    const pesan = form.querySelector('[data-pesan]');
    // Isi yang sama dikirim ulang dengan nomor permintaan yang sama.
    let kirim = { sidik: '', reqId: '' };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (tombol.disabled) return;
      ui.bersihkanGalat(form);
      pesan.textContent = '';
      const v = ui.nilaiForm(form);
      if ('lama' in v && !v.lama) return ui.galatIsian(form, 'lama', 'Password lama wajib diisi.');
      if ((v.baru || '').length < 6) return ui.galatIsian(form, 'baru', 'Password baru minimal 6 karakter.');
      if (v.baru !== v.ulang) return ui.galatIsian(form, 'ulang', 'Ulangi password dengan isi yang sama.');
      const data = { baru: v.baru, ...(v.lama ? { lama: v.lama } : {}) };
      const sidik = JSON.stringify(data);
      if (sidik !== kirim.sidik) kirim = { sidik, reqId: App.api.idUnik() };
      ui.sibuk(tombol);
      const r = await App.api.tulis('gantiPassword', data, { reqId: kirim.reqId });
      if (!form.isConnected) return;
      ui.selesaiSibuk(tombol);
      if (r.success) {
        kirim = { sidik: '', reqId: '' };
        ui.toast('Password tersimpan.');
        form.reset();
        sukses(r.data);
        return;
      }
      if (r.code === 'TIDAK_VALID' || r.code === 'SALAH') kirim = { sidik: '', reqId: '' };
      if (r.isian && ui.galatIsian(form, r.isian, r.message)) return;
      App.pasang(pesan, ui.peringatan(r.code === 'TERKUNCI' ? 'kuning' : 'merah', r.message));
    });
  };

  /* ---------- Layar di luar portal ---------- */
  const kerangkaTengah = (isi) => html`
    <header class="motif px-4 py-5 text-white">
      <div class="mx-auto flex max-w-md items-center gap-3">
        ${ui.lambang(pondok().ikon_url)}
        <span class="min-w-0 font-semibold leading-snug" data-nama-pondok>${pondok().nama_pondok}</span>
      </div>
    </header>
    <main class="mx-auto grid max-w-md grid-cols-1 gap-4 px-4 py-6">${isi}</main>`;

  const LANGKAH = ['Password', 'Foto', 'Beranda'];
  const penanda = (aktif) => html`<ol class="langkah" aria-label="Langkah">
    ${LANGKAH.map((l, i) => html`<li ${i === aktif ? App.mentah('aria-current="step"') : ''} class="${i < aktif ? 'selesai' : ''}">
      <span>${i < aktif ? ui.ikon('check', 'size-4') : i + 1}</span>${l}</li>`)}
  </ol>`;

  App.halamanGantiPassword = (akar) => {
    App.pasang(akar, kerangkaTengah(html`
      ${App.punyaIsianFoto(App.sesi.ambil()) ? penanda(0) : ''}
      <section class="kartu grid gap-4">
        <h1 class="text-2xl font-bold tracking-tight" tabindex="-1">Ganti Password</h1>
        ${ui.peringatan('kuning', 'Ganti password sementara Anda sebelum melanjutkan.', 'triangle-alert')}
        ${App.formPassword()}
      </section>
      ${ui.tombol({ label: 'Keluar', varian: 'polos', ikon: 'log-out', aksi: 'keluar', penuh: true })}`));
    App.pasangFormPassword(akar.querySelector('[data-form-password]'), () => {
      location.hash = App.butuhFoto(App.sesi.ambil()) ? '#/foto' : '#/';
    });
  };

  /* ---------- Unggah foto setelah ganti password ---------- */
  const isiFoto = () => {
    const s = App.sesi.ambil();
    const lengkap = !App.butuhFoto(s);
    const lanjut = lengkap
      ? html`<a href="#/" class="tombol tombol-utama">${ui.ikon('arrow-right')}<span>Lanjut ke Beranda</span></a>`
      : html`<a href="#/" class="tombol tombol-polos">Nanti Saja</a>`;
    const petunjuk = html`<p class="text-center text-sm text-teks-2">Format JPG atau PNG, latar polos, wajah jelas.</p>`;
    if ((s.anak || []).length) {
      return html`${penanda(1)}
        <h1 class="text-2xl font-bold tracking-tight" tabindex="-1">Foto Santri</h1>
        ${petunjuk}
        ${s.anak.map((a) => html`
          <section class="kartu grid gap-3" data-kartu-foto="${a.id}">
            <div class="flex items-center gap-4">
              ${ui.fotoKotak({ nama: a.nama, fotoId: a.fotoId, kelas: 'w-20' })}
              <div class="grid min-w-0 gap-1">
                <p class="font-semibold">${a.nama}</p>
                <p class="text-sm text-teks-2">${a.sub}</p>
                ${a.fotoId ? ui.badge('Sudah ada foto', 'hijau', 'circle-check') : ui.badge('Belum ada foto', 'abu', 'circle-dashed')}
              </div>
            </div>
            ${App.foto.pemilih('unggah:santri:' + a.id, a.nama)}
          </section>`)}
        ${lanjut}`;
    }
    return html`${penanda(1)}
      <section class="kartu grid gap-4">
        <h1 class="text-center text-2xl font-bold tracking-tight" tabindex="-1">Foto Profil Anda</h1>
        ${ui.fotoKotak({ nama: s.nama, fotoId: s.fotoId, kelas: 'bingkai-unggah mx-auto w-48' })}
        ${petunjuk}
        ${App.foto.pemilih('unggah:pegawai:' + s.pegawai.id, s.nama)}
      </section>
      ${lanjut}`;
  };

  App.halamanFoto = (akar) => {
    App.pasang(akar, kerangkaTengah(html`<div class="grid gap-4" data-layar-foto>${isiFoto()}</div>`));
  };
  document.addEventListener('lptq:foto', () => {
    const el = document.querySelector('[data-layar-foto]');
    if (el) App.pasang(el, isiFoto());
  });

  /* ---------- Pilih portal ---------- */
  App.halamanPilihPortal = (akar) => {
    const sesi = App.sesi.ambil();
    App.pasang(akar, html`
      <header class="motif px-4 py-6 text-white">
        <div class="mx-auto max-w-xl">
          <p class="mb-3 text-sm text-white/85">Assalamu'alaikum,</p>
          ${ui.identitas({ nama: sesi.nama, sub: App.unit.nama(sesi.unit), fotoId: sesi.fotoId, ukuran: 72, terang: true })}
        </div>
      </header>
      <main class="mx-auto grid max-w-xl gap-3 px-4 py-6">
        <h1 class="text-2xl font-bold tracking-tight" tabindex="-1">Pilih portal</h1>
        ${App.sesi.portal(sesi).map((id) => html`
          <a href="#/${id}" class="kartu kartu-tekan min-h-20">
            <span class="flex items-center gap-3"><span class="ikon-heksa">${ui.ikon(App.PORTAL[id].ikon, 'size-6')}</span><span class="font-semibold">Portal ${App.PORTAL[id].nama}</span></span>
            <span class="text-primary">${ui.ikon('arrow-right')}</span>
          </a>`)}
        ${ui.tombol({ label: 'Keluar', varian: 'garis', ikon: 'log-out', aksi: 'keluar', penuh: true })}
      </main>`);
  };
})();
