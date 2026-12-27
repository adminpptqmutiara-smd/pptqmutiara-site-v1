/* Portal Admin */
(function () {
  const App = window.App;
  const { html, daftarPortal, halamanMalas, denganLaporan } = App;
  const REKAP = ['js/admin/umum.js', 'js/akademik/quran.js', 'js/akademik/umum.js', 'js/akademik/form.js', 'js/kesantrian/umum.js', 'js/admin/rekap.js'];
  const TAGIHAN = ['js/admin/umum.js', 'js/akademik/quran.js', 'js/akademik/umum.js', 'js/akademik/form.js', 'js/kesantrian/umum.js', 'js/keuangan/umum.js', 'js/admin/tagihan.js'];
  /** Pilihan antara daftar koreksi dan laporan di menu Rekap dan Laporan. */
  App.segmenRekap = (aktif) => html`<div class="mb-4">${App.akademik.segmen([
    { id: 'rekap', label: 'Rekap', ikon: 'history', href: '#/admin/rekap/hafalan' },
    { id: 'laporan', label: 'Laporan', ikon: 'chart-column', href: '#/admin/rekap/laporan' }], aktif, 'Rekap dan Laporan')}</div>`;
  // Data induk disiapkan di belakang agar menunya langsung terisi.
  (window.requestIdleCallback || setTimeout)(() => {
    App.api.segar('induk', 'induk', {}, () => {});
    ['js/admin/umum.js', 'js/admin/induk.js'].forEach((b) => App.muatSkrip(b).catch(() => {}));
  });
  const DASAR_AKADEMIK = ['js/admin/umum.js', 'js/akademik/quran.js', 'js/akademik/umum.js', 'js/akademik/form.js'];
  const DASBOR = ['js/admin/umum.js', 'js/akademik/quran.js', 'js/akademik/umum.js', 'js/keuangan/umum.js', 'js/laporan/grafik.js', 'js/admin/dasbor.js'];
  daftarPortal('admin', {
    dasbor: halamanMalas(DASBOR, (el) => App.adminDasbor(el)),
    'data-induk': halamanMalas(['js/admin/umum.js', 'js/admin/induk.js'], (el) => App.adminInduk(el)),
    akun: halamanMalas(['js/admin/umum.js', 'js/admin/kartu.js', 'js/admin/massal.js', 'js/admin/akun.js'], (el) => App.adminAkun(el)),
    tagihan: halamanMalas(TAGIHAN, (el) => App.adminTagihan(el)),
    rekap: denganLaporan(halamanMalas(REKAP, (el) => App.adminRekap(el)), () => ({
      portal: 'admin', jenis: ['hafalan', 'absen', 'pelanggaran', 'tagihan', 'tamu'], judul: 'Rekap dan Laporan',
      alamat: (j) => '#/admin/rekap/laporan/' + j, kepala: App.segmenRekap('laporan')
    })),
    supreme: halamanMalas([...DASAR_AKADEMIK, 'js/admin/supreme.js'], (el) => App.adminSupreme(el)),
    notifikasi: halamanMalas(['js/admin/umum.js', 'js/admin/notifikasi.js'], (el) => App.adminNotifikasi(el)),
    arsip: halamanMalas(['js/admin/umum.js', 'js/akademik/quran.js', 'js/akademik/umum.js', 'js/laporan/ekspor.js', 'js/admin/arsip.js'], (el) => App.adminArsip(el)),
    pengaturan: halamanMalas(['js/akun.js', 'js/admin/umum.js', 'js/admin/bayar.js', 'js/bagan.js', 'js/admin/gambar.js', 'js/admin/pengaturan.js', 'js/admin/konten.js', 'js/admin/struktur.js'],
      (el) => App.adminPengaturan(el))
  });
})();
