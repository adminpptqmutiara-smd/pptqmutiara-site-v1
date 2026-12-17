/* Portal Ustadz Taklim (server Supreme): absen dan catatan untuk santri Putra dan Putri. */
(function () {
  const App = window.App;
  const { daftarPortal, halamanMalas, halamanAkun } = App;
  const DASAR = ['js/admin/umum.js', 'js/akademik/quran.js', 'js/akademik/umum.js', 'js/akademik/form.js'];
  const ABSEN = [...DASAR, 'js/akademik/absen.js'];
  const CATATAN = [...DASAR, 'js/akademik/catatan.js'];
  // Kode dan catatan disiapkan di belakang agar menunya langsung terbuka.
  (window.requestIdleCallback || setTimeout)(() => {
    [...ABSEN, ...CATATAN].forEach((b) => App.muatSkrip(b).catch(() => {}));
    App.api.segar('catatan:taklim', 'catatanData', { tugas: 'taklim' }, () => {});
  });
  daftarPortal('taklim', {
    beranda: halamanMalas(['js/akademik/umum.js', 'js/binaan.js', 'js/akademik/beranda.js'], (el) => App.berandaUstadz(el, 'taklim')),
    // Taklim berjalan di server Supreme, yang tidak punya laporan Excel/PDF; rekap ada di menu Supreme (Admin Putra).
    absen: halamanMalas(ABSEN, (el) => App.halamanAbsen(el)),
    catatan: halamanMalas(CATATAN, (el) => App.halamanCatatan(el, 'taklim')),
    akun: halamanAkun
  });
})();
