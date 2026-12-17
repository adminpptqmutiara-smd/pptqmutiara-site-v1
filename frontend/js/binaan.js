/* Daftar santri binaan di Beranda ustadz dan musyrif, dengan pencarian dan biodata singkat. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;

  // Di Supreme biodata santri tidak tersedia (datanya ada di unit masing-masing), jadi barisnya hanya daftar.
  const baris = (s) => (App.sesi.ambil()?.unit === 'supreme'
    ? html`<div class="kartu" data-cari="${s.nama.toLowerCase()}">${ui.identitas({ nama: s.nama, sub: s.sub, fotoId: s.fotoId })}</div>`
    : html`
    <button type="button" class="kartu kartu-tekan" data-aksi="lihat-santri" data-nilai="${s.id}" data-cari="${s.nama.toLowerCase()}">
      ${ui.identitas({ nama: s.nama, sub: s.sub, fotoId: s.fotoId })}
      <span class="text-primary">${ui.ikon('chevron-right')}</span>
    </button>`);

  /** tugas: 'tahfizh', 'taklim', atau 'asrama'. */
  App.binaan = (el, tugas) => {
    const JUDUL = { tahfizh: 'Santri Halaqah', taklim: 'Santri Kelas', asrama: 'Santri Asrama' };
    App.pasang(el, html`
      <h2 class="judul-bagian">${JUDUL[tugas]} <span class="text-teks-2" data-jumlah></span></h2>
      <input type="search" class="isian" placeholder="Cari nama santri" aria-label="Cari nama santri" data-cari-isian hidden>
      <div data-daftar>${ui.memuat(3)}</div>`);
    const daftar = el.querySelector('[data-daftar]');
    const cari = el.querySelector('[data-cari-isian]');
    let tunda = 0;
    const saring = () => {
      const q = cari.value.trim().toLowerCase();
      daftar.querySelectorAll('[data-cari]').forEach((b) => { b.hidden = !b.dataset.cari.includes(q); });
      const kosong = daftar.querySelector('[data-tak-ketemu]');
      if (kosong) kosong.hidden = !!daftar.querySelector('[data-cari]:not([hidden])');
    };
    cari.addEventListener('input', () => { clearTimeout(tunda); tunda = setTimeout(saring, 150); });

    const tampil = (data) => {
      el.querySelector('[data-jumlah]').textContent = '(' + data.length + ')';
      cari.hidden = data.length <= 5;
      App.pasang(daftar, data.length
        ? html`<div class="grid gap-2 sm:grid-cols-2">${data.map(baris)}</div>
          <p class="py-4 text-center text-teks-2" data-tak-ketemu hidden>Tidak ada nama yang cocok.</p>`
        : ui.kosong({ ikon: 'users', judul: 'Belum ada santri', teks: 'Penugasan diatur oleh Admin.' }));
      saring();
    };
    const muat = () => App.api.segar('binaan:' + tugas, 'santriBinaan', { tugas }, tampil, {
      gagal: (r) => App.pasang(daftar, ui.galat({ teks: r.message }))
    });
    muat();
    return { segarkan: muat };
  };

  App.aksi('lihat-santri', (el) => {
    const id = el.dataset.nilai;
    const d = ui.dialog({ judul: 'Biodata Santri', jenis: 'bawah', isi: html`<div class="grid gap-4" data-profil>${ui.memuat(2)}</div>` });
    const wadah = d.querySelector('[data-profil]');
    App.api.segar('santri:' + id, 'santriProfil', { id }, (s) => {
      if (!d.isConnected) return;
      App.pasang(wadah, html`
        <div class="flex items-center gap-4">
          ${ui.fotoKotak({ nama: s.nama, fotoId: s.fotoId, kelas: 'w-24' })}
          <div class="min-w-0"><p class="text-lg font-bold leading-snug">${s.nama}</p><p class="text-sm text-teks-2">NIS ${s.nis}</p></div>
        </div>
        ${ui.rincian([['Panggilan', s.panggilan], ['Tempat, tanggal lahir', [s.tempat_lahir, App.tanggal(s.tgl_lahir)].filter(Boolean).join(', ')],
          ['Alamat', s.alamat], ['Angkatan', s.angkatan], ['Total juz', s.total_juz], ['Halaqah', s.halaqah],
          ['Kelas kitab', s.kelas.join(', ')], ['Asrama', s.asrama]])}`);
    }, { gagal: (r) => { if (d.isConnected) App.pasang(wadah, ui.galat({ teks: r.message, aksi: false })); } });
  });
})();
