/* Titik mulai: identitas pondok dari Pengaturan Global, lalu router. */
(function () {
  'use strict';
  const App = window.App;
  const BAWAAN = { nama_pondok: 'LPTQ Mutiara Shirotol Mustaqim', ikon_url: '', favicon_url: '' };
  App.identitasPondok = { ...BAWAAN };

  function terapkanIdentitas(data) {
    App.identitasPondok = { ...BAWAAN, ...data };
    const { nama_pondok: nama, ikon_url: ikon, favicon_url: favicon } = App.identitasPondok;
    document.querySelectorAll('[data-nama-pondok]').forEach((el) => { el.textContent = nama; });
    // Lambang digambar ulang, juga saat ikon diganti atau dikembalikan ke bawaan.
    document.querySelectorAll('[data-lambang]').forEach((el) => {
      const wadah = App.pasang(document.createElement('div'), App.ui.lambang(ikon, el.dataset.lambang || 'size-11'));
      el.replaceWith(wadah.firstElementChild);
    });
    document.getElementById('favicon').href = App.urlGambar(favicon) || 'assets/favicon.svg';
  }
  App.terapkanIdentitas = terapkanIdentitas;

  /** Hak akses, daftar anak, dan foto bisa diubah Admin kapan saja. */
  async function segarkanProfil() {
    if (!App.sesi.ambil()) return;
    const r = await App.api.baca('sesiSaya');
    if (!r.success) return;
    const hasil = App.sesi.terapkan(r.data);
    if (hasil.struktur) {
      App.router.reset();
      App.router.jalankan();
    } else if (hasil.berubah) {
      App.perbaruiKepala();
    }
  }

  window.addEventListener('hashchange', () => App.router.jalankan());
  window.addEventListener('offline', () => App.ui.toast('Koneksi internet terputus.', 'gagal'));
  window.addEventListener('online', () => App.ui.toast('Koneksi tersambung lagi.'));

  let terakhirTerlihat = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') terakhirTerlihat = Date.now();
    else if (Date.now() - terakhirTerlihat > 120000) {
      App.api.hangatkan();
      segarkanProfil();
    }
  });

  // Tautan dari pesan WhatsApp membawa pilihan unit, misalnya ?unit=putri atau ?unit=supreme.
  const unitTautan = new URLSearchParams(location.search).get('unit');
  if (!App.sesi.ambil() && App.unit.daftar.includes(unitTautan)) App.unit.pilih(unitTautan);

  App.router.jalankan();
  if (App.sesi.ambil()) segarkanProfil();
  // Server unit putra sudah dibangunkan oleh pengambilan identitas di bawah, jadi hanya server lain yang perlu.
  else if (App.unit.ambil() !== 'putra') App.api.hangatkan();
  // Identitas pondok dikelola di server unit putra dan dipakai kedua unit.
  // Selalu diperiksa saat aplikasi dibuka, agar ikon yang baru diganti langsung tampil setelah muat ulang.
  App.api.segar('konfig', 'konfigPublik', {}, terapkanIdentitas, { unit: 'putra', publik: true, paksa: true });
})();
