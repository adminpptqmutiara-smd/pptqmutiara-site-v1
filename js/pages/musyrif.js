/* Portal Musyrif. */
(function () {
  const App = window.App;
  const { daftarPortal, halamanMalas, halamanLaporan, halamanAkun } = App;
  const DASAR = ['js/admin/umum.js', 'js/akademik/quran.js', 'js/akademik/umum.js', 'js/akademik/form.js', 'js/kesantrian/umum.js'];
  const halaman = (berkas) => [...DASAR, 'js/kesantrian/' + berkas + '.js'];
  const BERANDA = [...halaman('beranda'), 'js/binaan.js'];
  const KEGIATAN = halaman('kegiatan');
  const PELANGGARAN = halaman('pelanggaran');
  const TAMU = halaman('tamu');
  const CATATAN = [...DASAR, 'js/akademik/catatan.js'];
  // Kode dan data disiapkan di belakang agar menunya langsung terbuka.
  (window.requestIdleCallback || setTimeout)(() => {
    new Set([...KEGIATAN, ...PELANGGARAN, ...TAMU, ...CATATAN, ...App.BERKAS_LAPORAN]).forEach((b) => App.muatSkrip(b).catch(() => {}));
    App.api.segar('kegiatan', 'kegiatanData', {}, () => {});
    App.api.segar('pelanggaran', 'pelanggaranData', {}, () => {});
  });
  daftarPortal('musyrif', {
    beranda: halamanMalas(BERANDA, (el) => App.berandaMusyrif(el)),
    kegiatan: halamanMalas(KEGIATAN, (el) => App.halamanKegiatan(el)),
    pelanggaran: halamanMalas(PELANGGARAN, (el) => App.halamanPelanggaran(el)),
    tamu: halamanMalas(TAMU, (el) => App.halamanTamu(el)),
    catatan: halamanMalas(CATATAN, (el) => App.halamanCatatan(el, 'asrama')),
    laporan: halamanLaporan(() => ({ portal: 'musyrif', jenis: ['absen', 'pelanggaran', 'tamu'], alamat: (j) => '#/musyrif/laporan/' + j })),
    akun: halamanAkun
  });
})();
