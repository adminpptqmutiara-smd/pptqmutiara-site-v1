/* Inti aplikasi: templat aman, penyimpanan perangkat, sesi, dan pemuatan skrip. */
(function () {
  'use strict';
  const App = (window.App = {});
  App.config = window.APP_CONFIG;
  const skrip = document.currentScript;
  App.versi = skrip && skrip.src.indexOf('?v=') > -1 ? skrip.src.split('?v=')[1] : 'dev';

  /* ---------- Templat HTML: semua nilai di-escape kecuali hasil templat lain ---------- */
  const PETA_ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };
  App.esc = (nilai) => String(nilai ?? '').replace(/[&<>"'`]/g, (c) => PETA_ESC[c]);

  class Aman {
    constructor(teks) { this.teks = teks; }
    toString() { return this.teks; }
  }
  const tulis = (v) => {
    if (v === null || v === undefined || v === false) return '';
    if (v instanceof Aman) return v.teks;
    if (Array.isArray(v)) return v.map(tulis).join('');
    return App.esc(v);
  };
  App.html = (potongan, ...nilai) =>
    new Aman(potongan.reduce((hasil, p, i) => hasil + p + (i < nilai.length ? tulis(nilai[i]) : ''), ''));
  /** Hanya untuk markup buatan aplikasi sendiri (misalnya ikon), tidak pernah untuk data. */
  App.mentah = (teks) => new Aman(String(teks));
  App.pasang = (el, templat) => {
    el.innerHTML = tulis(templat);
    if (App.foto) App.foto.antre(el);
    return el;
  };

  /** Hanya alamat gambar yang aman. */
  App.urlGambar = (u) => (/^(https:\/\/|data:image\/(png|jpe?g|webp);|blob:)/i.test(String(u || '')) ? String(u) : '');

  /* ---------- Penyimpanan perangkat (boleh gagal tanpa merusak aplikasi) ---------- */
  const AWALAN = 'lptq:v1:';
  const memori = new Map();
  App.simpan = {
    ambil(k, bawaan = null) {
      try {
        const v = localStorage.getItem(AWALAN + k);
        if (v !== null) return JSON.parse(v);
      } catch (e) { /* mode privat atau data rusak */ }
      return memori.has(k) ? memori.get(k) : bawaan;
    },
    tulis(k, v) {
      memori.set(k, v);
      try { localStorage.setItem(AWALAN + k, JSON.stringify(v)); } catch (e) { /* kuota penuh */ }
    },
    hapus(k) {
      memori.delete(k);
      try { localStorage.removeItem(AWALAN + k); } catch (e) { /* abaikan */ }
    },
    daftarKunci(awal) {
      const semua = new Set([...memori.keys()].filter((k) => k.startsWith(awal)));
      try {
        Object.keys(localStorage).filter((k) => k.startsWith(AWALAN + awal)).forEach((k) => semua.add(k.slice(AWALAN.length)));
      } catch (e) { /* abaikan */ }
      return [...semua];
    },
    hapusAwalan(awal) {
      [...memori.keys()].filter((k) => k.startsWith(awal)).forEach((k) => memori.delete(k));
      try {
        Object.keys(localStorage).filter((k) => k.startsWith(AWALAN + awal)).forEach((k) => localStorage.removeItem(k));
      } catch (e) { /* abaikan */ }
    }
  };

  /* ---------- Sesi ---------- */
  const PERAN_PORTAL = {
    wali: ['wali'],
    ustadz_tahfizh: ['tahfizh'],
    ustadz_taklim: ['taklim'],
    musyrif: ['musyrif'],
    // Taklim dan Mudir ada di server Supreme, bukan di unit.
    admin: ['admin'],
    mudir: ['mudir']
  };
  App.NAMA_PERAN = Object.freeze({
    wali: 'Wali Santri', ustadz_tahfizh: 'Ustadz Tahfizh', ustadz_taklim: 'Ustadz Taklim', musyrif: 'Musyrif',
    admin: 'Admin', mudir: 'Mudir'
  });
  /** Hanya bagian profil yang dipakai tampilan yang disimpan di perangkat. */
  const dariProfil = (p) => ({
    akunId: p.akunId, username: p.username, nama: p.nama, peran: p.peran, wajibGanti: !!p.wajibGanti,
    fotoId: p.fotoId || '', anak: p.anak || [], pegawai: p.pegawai || null
  });
  App.sesi = {
    ambil() {
      const s = App.simpan.ambil('sesi');
      if (s && !s.token) { App.simpan.hapus('sesi'); return null; }
      return s;
    },
    /** Masuk: sisa data akun sebelumnya dibuang lebih dulu. */
    mulai(profil, token, unit) {
      if (App.api) App.api.lupakanDelegasi();
      App.simpan.hapusAwalan('u:');
      if (App.foto) App.foto.kosongkan();
      // popupTagihan: portal Wali menampilkan tunggakan sekali setiap kali masuk.
      App.simpan.tulis('sesi', { ...dariProfil(profil), token, unit, popupTagihan: true });
    },
    ubah(bagian) {
      const s = App.sesi.ambil();
      if (s) App.simpan.tulis('sesi', { ...s, ...bagian });
    },
    /** Perbarui profil dari server. struktur: hak akses atau daftar anak berubah. */
    terapkan(profil) {
      const lama = App.sesi.ambil();
      if (!lama || lama.akunId !== profil.akunId) return { berubah: false, struktur: false };
      const baru = { ...lama, ...dariProfil(profil) };
      const inti = (s) => JSON.stringify([s.peran, (s.anak || []).map((a) => a.id), s.wajibGanti]);
      const hasil = { berubah: JSON.stringify(lama) !== JSON.stringify(baru), struktur: inti(lama) !== inti(baru) };
      if (hasil.berubah) App.simpan.tulis('sesi', baru);
      return hasil;
    },
    portal(s = App.sesi.ambil()) {
      if (!s) return [];
      return [...new Set((s.peran || []).flatMap((p) => PERAN_PORTAL[p] || []))];
    },
    /** Keluar: sesi dan semua data akun di perangkat ini dihapus. */
    akhiri(pesan) {
      if (App.api) App.api.lupakanDelegasi();
      App.simpan.hapus('sesi');
      App.simpan.hapusAwalan('u:');
      if (App.foto) App.foto.kosongkan();
      if (App.router) App.router.reset();
      if (App.ui) App.ui.tutupDialog();
      if (location.hash === '#/masuk') App.router.jalankan();
      else location.hash = '#/masuk';
      if (pesan && App.ui) App.ui.toast(pesan, 'info');
    }
  };

  const NAMA_UNIT = { putra: 'Unit Putra', putri: 'Unit Putri', supreme: 'Unit Supreme' };
  App.unit = {
    daftar: ['putra', 'putri', 'supreme'],
    ambil: () => { const u = App.simpan.ambil('unit'); return NAMA_UNIT[u] ? u : 'putra'; },
    pilih: (u) => App.simpan.tulis('unit', NAMA_UNIT[u] ? u : 'putra'),
    nama: (u) => NAMA_UNIT[u] || NAMA_UNIT.putra
  };

  /* ---------- Muat skrip portal sesuai kebutuhan ---------- */
  const skripDimuat = new Map();
  App.muatSkrip = (jalur) => {
    if (!skripDimuat.has(jalur)) {
      skripDimuat.set(jalur, new Promise((selesai, gagal) => {
        const el = document.createElement('script');
        el.src = jalur + '?v=' + App.versi;
        el.async = false; // beberapa berkas dimuat sekaligus tetapi dijalankan berurutan
        el.onload = () => selesai();
        el.onerror = () => { skripDimuat.delete(jalur); el.remove(); gagal(new Error('Gagal memuat halaman. Periksa koneksi.')); };
        document.head.appendChild(el);
      }));
    }
    return skripDimuat.get(jalur);
  };

  /* Halaman per portal didaftarkan oleh berkas di js/pages/. */
  App.halaman = {};
  App.daftarPortal = (portal, daftar) => { App.halaman[portal] = daftar; };

  /* Aksi klik lewat atribut data-aksi, satu pendengar untuk seluruh aplikasi. */
  const aksi = {};
  App.aksi = (nama, fungsi) => { aksi[nama] = fungsi; };
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-aksi]');
    if (!el || el.disabled) return;
    const fungsi = aksi[el.dataset.aksi];
    if (fungsi) { e.preventDefault(); fungsi(el, e); }
  });
})();
