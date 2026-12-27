/* Portal Ustadz Tahfizh */
(function () {
  const App = window.App;
  const { daftarPortal, halamanMalas, halamanAkun, denganLaporan } = App;
  const DASAR = ['js/admin/umum.js', 'js/akademik/quran.js', 'js/akademik/umum.js', 'js/akademik/form.js'];
  const SETORAN = [...DASAR, 'js/akademik/setoran.js'];
  const CATATAN = [...DASAR, 'js/akademik/catatan.js'];
  // Kode dan catatan disiapkan di belakang agar menunya langsung terbuka.
  (window.requestIdleCallback || setTimeout)(() => {
    [...SETORAN, ...CATATAN].forEach((b) => App.muatSkrip(b).catch(() => {}));
    App.api.segar('catatan:tahfizh', 'catatanData', { tugas: 'tahfizh' }, () => {});
  });
  daftarPortal('tahfizh', {
    beranda: halamanMalas(['js/akademik/umum.js', 'js/binaan.js', 'js/akademik/beranda.js'], (el) => App.berandaUstadz(el, 'tahfizh')),
    setoran: denganLaporan(halamanMalas(SETORAN, (el) => App.halamanSetoran(el)), () => ({
      portal: 'tahfizh', jenis: ['hafalan'], judul: 'Laporan Hafalan',
      kepala: App.html`<a class="tautan-kembali" href="#/tahfizh/setoran/rekap">${App.ui.ikon('arrow-left', 'size-4')}Kembali ke Rekap</a>`
    })),
    catatan: halamanMalas(CATATAN, (el) => App.halamanCatatan(el, 'tahfizh')),
    akun: halamanAkun
  });
})();
