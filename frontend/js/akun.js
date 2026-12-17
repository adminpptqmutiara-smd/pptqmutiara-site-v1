/* Halaman Akun: foto, biodata, ganti password, ganti portal, dan keluar. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;

  const kartuFoto = (jenis, id, nama, sub, fotoId) => html`
    <section class="kartu grid justify-items-center gap-3 text-center">
      ${ui.fotoKotak({ nama, fotoId, kelas: 'w-40' })}
      <div class="min-w-0">
        <p class="text-lg font-bold leading-snug">${nama}</p>
        ${sub ? html`<p class="text-sm text-teks-2">${sub}</p>` : ''}
      </div>
      ${App.foto.ganti('unggah:' + jenis + ':' + id, nama, !!fotoId)}
    </section>`;

  const ttl = (d) => [d.tempat_lahir, App.tanggal(d.tgl_lahir)].filter(Boolean).join(', ');

  const biodataSantri = (d) => html`
    <section class="kartu kartu-lembut grid gap-3">
      <h2 class="judul-bagian">Biodata Santri</h2>
      ${ui.rincian([['NIS', d.nis], ['Nama lengkap', d.nama], ['Panggilan', d.panggilan], ['Tempat, tanggal lahir', ttl(d)],
        ['Alamat', d.alamat], ['Angkatan', d.angkatan], ['Status', d.status], ['Total juz', d.total_juz],
        ['Halaqah', d.halaqah], ['Kelas kitab', d.kelas.join(', ')], ['Asrama', d.asrama]])}
      <p class="text-sm text-teks-2">Diubah oleh Admin.</p>
    </section>`;

  const biodataPegawai = (d, peran) => html`
    <section class="kartu kartu-lembut grid gap-3">
      <h2 class="judul-bagian">Biodata</h2>
      ${ui.rincian([['Nama', [d.nama, d.gelar].filter(Boolean).join(', ')], ['Nomor WhatsApp', d.no_wa], ['Peran', peran]])}
      <p class="flex items-center gap-1.5 text-sm text-teks-2">${ui.ikon('lock', 'size-4')}<span>Diubah oleh Admin</span></p>
      ${ui.rincian([['Tempat, tanggal lahir', ttl(d)], ['Pendidikan terakhir', d.pendidikan_terakhir], ['Hafalan (juz)', d.hafalan_juz],
        ['Bidang ajar', d.bidang_ajar], ['Tanggal bergabung', App.tanggal(d.tgl_bergabung)], ['Status', d.status],
        ...[['Halaqah', d.halaqah], ['Kelas kitab', d.kelas], ['Asrama', d.asrama]].filter(([, x]) => x.length).map(([l, x]) => [l, x.join(', ')])])}
    </section>`;

  /** Pasang halaman akun di dalam el. Mengembalikan { tampil }. */
  App.akun = (el, { judul = 'Akun', tambahan = '' } = {}) => {
    const awal = App.sesi.ambil();
    const wali = (awal.anak || []).length > 0;
    const pegawai = !wali && awal.pegawai;
    const peran = awal.peran.map((p) => App.NAMA_PERAN[p] || p).join(', ');

    App.pasang(el, html`${judul ? ui.judul(judul) : ''}
      <div class="grid items-start gap-4 lg:grid-cols-2">
        <div class="grid gap-4">
          <div data-foto-akun></div>
          <section class="kartu grid gap-2">
            ${ui.rincian([['Username', awal.username], ['Unit', App.unit.nama(awal.unit)]])}
            <div class="flex flex-wrap gap-2">${awal.peran.map((p) => ui.badge(App.NAMA_PERAN[p] || p, 'ungu'))}</div>
          </section>
          ${wali || pegawai ? html`<div class="grid gap-4" data-biodata>${ui.memuat(1)}</div>` : ''}
        </div>
        <div class="grid gap-4">
          ${pegawai ? html`
            <form class="kartu grid gap-3" novalidate data-form-alamat>
              <h2 class="judul-bagian">Alamat</h2>
              <div data-pesan></div>
              ${ui.isian({ id: 'akun-alamat', nama: 'alamat', label: 'Alamat rumah', tipe: 'textarea', maks: 300, nonaktif: true })}
              ${ui.tombol({ label: 'Simpan Alamat', ikon: 'check', tipe: 'submit', penuh: true, nonaktif: true })}
            </form>` : ''}
          <section class="kartu grid gap-3">
            <h2 class="judul-bagian">Ganti Password</h2>
            ${App.formPassword({ lama: true })}
          </section>
          ${tambahan}
          ${App.sesi.portal(awal).length > 1 ? html`<a href="#/pilih-portal" class="tombol tombol-garis">${ui.ikon('arrow-left-right')}<span>Ganti portal</span></a>` : ''}
          ${ui.tombol({ label: 'Keluar', varian: 'bahaya', ikon: 'log-out', aksi: 'keluar', penuh: true })}
        </div>
      </div>`);

    App.pasangFormPassword(el.querySelector('[data-form-password]'), () => {});

    const anakAktif = () => {
      const s = App.sesi.ambil();
      return (s.anak || []).find((a) => a.id === s.anakAktif) || (s.anak || [])[0];
    };
    const gambarFoto = () => {
      const s = App.sesi.ambil();
      if (!s) return;
      const wadah = el.querySelector('[data-foto-akun]');
      if (wali) {
        const a = anakAktif();
        if (a) App.pasang(wadah, kartuFoto('santri', a.id, a.nama, a.sub, a.fotoId));
      } else if (pegawai) {
        App.pasang(wadah, kartuFoto('pegawai', pegawai.id, s.nama, peran, s.fotoId));
      } else {
        wadah.hidden = true;
      }
    };

    const alamat = el.querySelector('[data-form-alamat]');
    let diubah = false;
    let tersimpan = '';
    if (alamat) {
      const isian = alamat.querySelector('textarea');
      const tombol = alamat.querySelector('[type="submit"]');
      const pesan = alamat.querySelector('[data-pesan]');
      let kirim = { sidik: null, reqId: '' };
      isian.addEventListener('input', () => { diubah = isian.value !== tersimpan; });
      alamat.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (tombol.disabled) return;
        const nilai = isian.value.trim();
        if (nilai !== kirim.sidik) kirim = { sidik: nilai, reqId: App.api.idUnik() };
        pesan.textContent = '';
        ui.sibuk(tombol);
        const r = await App.api.tulis('alamatSimpan', { alamat: nilai }, { reqId: kirim.reqId });
        if (!alamat.isConnected) return;
        ui.selesaiSibuk(tombol);
        if (r.success) {
          kirim = { sidik: null, reqId: '' };
          tersimpan = nilai;
          diubah = false;
          App.api.basi();
          ui.toast('Alamat tersimpan.');
          return;
        }
        if (r.isian && ui.galatIsian(alamat, r.isian, r.message)) return;
        App.pasang(pesan, ui.peringatan('merah', r.message));
      });
    }

    const muatBiodata = () => {
      const wadah = el.querySelector('[data-biodata]');
      if (!wadah) return;
      const gagal = (r) => App.pasang(wadah, ui.galat({ teks: r.message }));
      if (wali) {
        const a = anakAktif();
        if (a) App.api.segar('santri:' + a.id, 'santriProfil', { id: a.id }, (d) => App.pasang(wadah, biodataSantri(d)), { gagal });
        return;
      }
      App.api.segar('profilSaya', 'profilSaya', {}, (d) => {
        App.pasang(wadah, biodataPegawai(d, peran));
        const isian = alamat.querySelector('textarea');
        // Isian yang sedang diketik tidak ditimpa data dari server.
        if (!diubah) { isian.value = d.alamat; tersimpan = d.alamat; }
        isian.disabled = false;
        alamat.querySelector('[type="submit"]').disabled = false;
      }, { gagal });
    };

    document.addEventListener('lptq:foto', () => { if (el.isConnected) gambarFoto(); });

    return {
      tampil() {
        gambarFoto();
        muatBiodata();
      }
    };
  };
})();
