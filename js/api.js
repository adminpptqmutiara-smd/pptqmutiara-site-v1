/* Komunikasi dengan server: batas waktu, coba ulang, anti-dobel, dan cache perangkat. */
(function () {
  'use strict';
  const App = window.App;
  const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
  // "sekali" tidak pernah diulang otomatis, agar satu percobaan login tidak terhitung dua kali.
  const WAKTU = { baca: [25000, 40000, 40000], tulis: [90000, 90000], sekali: [60000], jeda: 1200 };
  let gantiToken = 0; // sedang mengganti password: token lama wajar ditolak

  const catatan = [];
  const ukur = (action, total, server) => {
    catatan.push({ action, total, server: server ?? null, jaringan: server != null ? total - server : null });
    if (catatan.length > 100) catatan.shift();
  };

  const idUnik = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12));

  const alamat = (unit) => App.config.API[unit] || '';

  /**
   * Token delegasi: Admin Putra meminta token berumur 15 menit dari server putra untuk mengelola data
   * di server Supreme. Disimpan di memori saja (tidak di perangkat), per akun, dan diperbarui sebelum habis.
   */
  let delegasi = null;
  async function tokenDelegasi() {
    const sesi = App.sesi.ambil();
    if (delegasi && sesi && delegasi.akunId === sesi.akunId && Date.now() < delegasi.habis - 60000) return delegasi.token;
    delegasi = null;
    if (!sesi || sesi.unit !== 'putra' || !(sesi.peran || []).includes('admin')) return null;
    const r = await panggil('baca', 'tokenSupreme', {}, { unit: 'putra' });
    if (!r.success) return r;
    delegasi = { akunId: sesi.akunId, token: r.data.token, habis: Date.now() + r.data.berlaku * 1000 };
    return delegasi.token;
  }

  function tungguOnline(ms) {
    return new Promise((selesai) => {
      if (navigator.onLine !== false) return selesai();
      const beres = () => { clearTimeout(t); window.removeEventListener('online', beres); selesai(); };
      const t = setTimeout(beres, ms);
      window.addEventListener('online', beres);
    });
  }

  async function sekali(url, muatan, batas) {
    const kendali = new AbortController();
    const timer = setTimeout(() => kendali.abort(), batas);
    const awal = performance.now();
    try {
      const balasan = await fetch(url, {
        method: 'POST',
        redirect: 'follow',
        cache: 'no-store',
        signal: kendali.signal,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(muatan)
      });
      const teks = await balasan.text();
      try {
        const hasil = JSON.parse(teks);
        ukur(muatan.action, Math.round(performance.now() - awal), hasil.ms);
        return hasil;
      } catch (e) {
        return { success: false, code: 'JARINGAN', retryable: true, message: 'Server sedang bermasalah. Coba lagi sebentar.' };
      }
    } catch (galat) {
      return {
        success: false, code: 'JARINGAN', retryable: true,
        message: galat.name === 'AbortError' ? 'Server terlalu lama merespons.' : 'Koneksi terputus. Periksa internet Anda.'
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async function panggil(jenis, action, data, opsi = {}) {
    const sesi = App.sesi.ambil();
    const unit = opsi.unit || (sesi ? sesi.unit : App.unit.ambil());
    const url = alamat(unit);
    if (!url) {
      return { success: false, code: 'BELUM_DIPASANG', message: 'Server ' + App.unit.nama(unit) + ' belum dipasang.' };
    }
    const muatan = { action, data: data || {} };
    if (opsi.delegasi) {
      // Hanya Admin Putra, dan hanya ke server Supreme.
      const t = unit === 'supreme' ? await tokenDelegasi() : null;
      if (!t) return { success: false, code: 'DITOLAK', message: 'Hanya Admin Putra yang bisa mengelola Supreme.' };
      if (typeof t === 'object') return t;
      muatan.token = t;
    } else if (sesi && sesi.token && sesi.unit === unit) {
      // Token hanya dikirim ke server tempat akun itu masuk.
      muatan.token = sesi.token;
    }
    // reqId yang sama dipakai saat mencoba ulang, sehingga server tidak menyimpan dua kali.
    if (jenis === 'tulis') muatan.reqId = opsi.reqId || idUnik();

    const batas = WAKTU[jenis];
    let hasil;
    if (action === 'gantiPassword') gantiToken++;
    try {
      for (let i = 0; i < batas.length; i++) {
        if (i) {
          await tidur(WAKTU.jeda * i);
          await tungguOnline(15000);
        }
        hasil = await sekali(url, muatan, batas[i]);
        if (hasil.success || !hasil.retryable) break;
      }
    } finally {
      if (action === 'gantiPassword') gantiToken--;
    }
    // Token delegasi sudah kedaluwarsa atau ditolak: minta yang baru, ulangi sekali dengan reqId yang sama.
    if (opsi.delegasi && hasil.code === 'AUTH' && !opsi.diulang) {
      delegasi = null;
      return panggil(jenis, action, data, { ...opsi, diulang: true, reqId: muatan.reqId });
    }
    // Balasan untuk sesi yang sudah berganti tidak boleh memengaruhi sesi sekarang.
    const kini = App.sesi.ambil();
    if (muatan.token && kini && kini.token === muatan.token) {
      if (hasil.token) App.sesi.ubah({ token: hasil.token });
      if (hasil.success && action === 'gantiPassword') App.sesi.ubah({ token: hasil.data.token, wajibGanti: false });
      if (hasil.code === 'AUTH' && action === 'gantiPassword') {
        App.sesi.akhiri('Password mungkin sudah terganti. Silakan masuk dengan password baru.');
      } else if (hasil.code === 'AUTH' && !gantiToken) {
        App.sesi.akhiri(hasil.message);
      } else if (hasil.code === 'GANTI_PASSWORD' && !kini.wajibGanti) {
        App.sesi.ubah({ wajibGanti: true });
        App.router.reset();
        App.router.jalankan();
      }
    }
    return hasil;
  }

  const sidik = (teks) => {
    let h = 0;
    for (let i = 0; i < teks.length; i++) h = (h * 31 + teks.charCodeAt(i)) | 0;
    return h + ':' + teks.length;
  };

  // Menjaga urutan: balasan lama tidak boleh menimpa data yang lebih baru.
  let nomorBaca = 0;
  let angkatan = 0; // naik setiap data tersimpan dinyatakan basi
  const diterapkan = new Map();

  App.api = {
    terpasang: (unit) => !!alamat(unit),
    /** Lupakan token delegasi (dipanggil saat keluar). */
    lupakanDelegasi: () => { delegasi = null; },
    baca: (action, data, opsi) => panggil('baca', action, data, opsi),
    tulis: (action, data, opsi) => panggil('tulis', action, data, opsi),
    sekali: (action, data, opsi) => panggil('sekali', action, data, opsi),
    idUnik,
    /** Ganti data tersimpan dengan hasil perubahan yang sudah diterima server; diambil ulang sesudahnya. */
    setLokal(kunci, data) {
      const s = App.sesi.ambil();
      if (!s) return;
      const k = 'u:' + s.akunId + ':' + s.unit + ':' + kunci;
      diterapkan.set(k, ++nomorBaca);
      App.simpan.tulis(k, { t: 0, h: '', data });
    },
    /** Data tersimpan dianggap basi (misalnya setelah menyimpan), sehingga diambil ulang saat dibuka. */
    basi() {
      angkatan++;
      App.simpan.daftarKunci('u:').forEach((k) => {
        const isi = App.simpan.ambil(k);
        if (isi && isi.t) App.simpan.tulis(k, { ...isi, t: 0 });
      });
    },

    /**
     * Tampilkan data tersimpan seketika, lalu segarkan di belakang.
     * tampilkan(data) hanya dipanggil lagi bila datanya berubah.
     */
    async segar(kunci, action, data, tampilkan, opsi = {}) {
      const sesi = App.sesi.ambil();
      const unit = opsi.unit || (sesi ? sesi.unit : App.unit.ambil());
      // Data pribadi disimpan per akun dan terhapus saat keluar.
      const k = (opsi.publik ? 'p:' : 'u:' + (sesi ? sesi.akunId : 'tamu') + ':') + unit + ':' + kunci;
      const lama = App.simpan.ambil(k);
      // diam: penyegaran berkala tidak menggambar ulang data yang sudah tampil.
      if (lama && !opsi.diam) tampilkan(lama.data);
      if (lama && !opsi.paksa && Date.now() - lama.t < (opsi.segarMs ?? 60000)) return { success: true, data: lama.data };
      const ke = ++nomorBaca;
      const saatDiminta = angkatan;
      const hasil = await panggil('baca', action, data, { unit, delegasi: opsi.delegasi });
      // Sudah keluar atau berganti akun saat menunggu: balasan dibuang.
      if (!opsi.publik && App.sesi.ambil()?.akunId !== sesi?.akunId) return hasil;
      if (hasil.success) {
        if (ke < (diterapkan.get(k) || 0)) return hasil;
        diterapkan.set(k, ke);
        const h = sidik(JSON.stringify(hasil.data));
        const kini = App.simpan.ambil(k);
        // Diminta sebelum data dinyatakan basi: boleh tampil, tetapi diambil lagi saat dibuka berikutnya.
        App.simpan.tulis(k, { t: saatDiminta === angkatan ? Date.now() : 0, h, data: hasil.data });
        if (!lama || lama.h !== h || kini?.h !== h) tampilkan(hasil.data);
      } else if (!lama && opsi.gagal) {
        opsi.gagal(hasil);
      }
      return hasil;
    },

    /** Bangunkan server lebih awal agar permintaan pertama tidak terlalu lama. */
    hangatkan(unit = App.unit.ambil()) {
      const url = alamat(unit);
      if (url) fetch(url, { cache: 'no-store' }).then((r) => r.text()).catch(() => {});
    },

    /** Untuk pemeriksaan di console: App.api.kinerja() */
    kinerja: () => console.table(catatan.slice(-30))
  };
})();
