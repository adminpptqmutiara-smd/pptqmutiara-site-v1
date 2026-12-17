/* Portal Wali Santri */
(function () {
  const App = window.App;
  const { daftarPortal, halamanMalas, halamanAkun, denganLaporan } = App;
  const BERKAS = ['js/akademik/quran.js', 'js/akademik/umum.js', 'js/keuangan/umum.js', 'js/akademik/wali.js', 'js/keuangan/wali.js'];
  // Kode dan data bulan ini disiapkan di belakang agar menunya langsung terisi.
  (window.requestIdleCallback || setTimeout)(() => BERKAS.forEach((b) => App.muatSkrip(b).catch(() => {})));
  // Popup tunggakan diperiksa sekali setelah login, di halaman wali mana pun yang pertama terbuka.
  const periksaTagihan = () => {
    if (!App.sesi.ambil()?.popupTagihan) return;
    Promise.all(BERKAS.map(App.muatSkrip)).then(() => App.popupTagihan()).catch(() => {});
  };
  const denganPopup = (buat) => (el) => {
    const kendali = buat(el);
    return { tampil(sisa) { kendali?.tampil?.(sisa); periksaTagihan(); } };
  };
  const halaman = (nama) => denganPopup(halamanMalas(BERKAS, (el) => App[nama](el)));
  // Laporan wali selalu untuk anak yang sedang dipilih.
  const berlaporan = (nama, menu, judul) => denganPopup(denganLaporan(halamanMalas(BERKAS, (el) => App[nama](el)), () => {
    const s = App.sesi.ambil();
    const anak = (s.anak || []).find((a) => a.id === s.anakAktif) || (s.anak || [])[0];
    return {
      portal: 'wali', jenis: [menu], judul, anak: anak || { id: '', nama: '' },
      kepala: App.html`<a class="tautan-kembali" href="#/wali/${menu}">${App.ui.ikon('arrow-left', 'size-4')}Kembali</a>`
    };
  }));
  daftarPortal('wali', {
    beranda: halaman('waliBeranda'),
    hafalan: berlaporan('waliHafalan', 'hafalan', 'Laporan Hafalan'),
    absen: berlaporan('waliAbsen', 'absen', 'Laporan Absensi'),
    tagihan: berlaporan('waliTagihan', 'tagihan', 'Laporan Tagihan'),
    catatan: halaman('waliCatatan'),
    pelanggaran: berlaporan('waliPelanggaran', 'pelanggaran', 'Laporan Pelanggaran'),
    akun: denganPopup(halamanAkun)
  });
})();
