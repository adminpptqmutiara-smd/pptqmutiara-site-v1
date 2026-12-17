/* Portal Mudir (server Supreme): beranda gabungan, pelanggaran berat, laporan dua unit, dan data induk baca-saja. */
(function () {
  const App = window.App;
  const { daftarPortal, halamanMalas, halamanLaporan, halamanAkun } = App;
  const DASAR = ['js/admin/umum.js', 'js/akademik/quran.js', 'js/akademik/umum.js', 'js/akademik/form.js', 'js/keuangan/umum.js', 'js/kesantrian/umum.js'];
  const BERANDA = [...DASAR, 'js/mudir/beranda.js'];
  const PELANGGARAN = [...DASAR, 'js/mudir/pelanggaran.js'];
  const INDUK = [...DASAR, 'js/mudir/induk.js'];
  // Kode dan data disiapkan di belakang agar menunya langsung terbuka.
  (window.requestIdleCallback || setTimeout)(() => {
    new Set([...PELANGGARAN, ...INDUK, ...App.BERKAS_LAPORAN]).forEach((b) => App.muatSkrip(b).catch(() => {}));
    App.api.segar('mudirPelanggaran', 'mudirPelanggaran', {}, () => {});
  });
  daftarPortal('mudir', {
    beranda: halamanMalas(BERANDA, (el) => App.berandaMudir(el)),
    pelanggaran: halamanMalas(PELANGGARAN, (el) => App.halamanPelanggaranMudir(el)),
    laporan: halamanLaporan(() => ({
      portal: 'mudir', action: 'mudirLaporan', unit: true, judul: 'Laporan Dua Unit',
      jenis: ['hafalan', 'absen', 'pelanggaran', 'tagihan', 'tamu'], alamat: (j) => '#/mudir/laporan/' + j
    })),
    'data-induk': halamanMalas(INDUK, (el) => App.halamanIndukMudir(el)),
    akun: halamanAkun
  });
})();
