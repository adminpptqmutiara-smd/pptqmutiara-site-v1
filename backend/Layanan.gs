/**
 * Kanal antar server (Putra, Putri, Supreme) dan token delegasi.
 *
 * Kanal: satu rute `layanan` yang tidak memakai token pengguna. Setiap permintaan ditandatangani HMAC
 * dengan rahasia bersama (RAHASIA_ANTAR_SERVER di Script Properties ketiga server) dan memuat asal,
 * tujuan, tindakan, waktu, dan nonce sekali pakai. Isi tanda tangan mencakup tujuan, sehingga
 * permintaan untuk satu server tidak bisa dipakai di server lain.
 * Penerima hanya menjalankan tindakan yang terdaftar di layananDaftar_ untuk asal itu.
 *
 * Panggilan keluar memakai UrlFetchApp dan HARUS dilakukan di luar lock, karena server tujuan
 * bisa lambat atau mati. Tindakan tulis di server tujuan harus aman diulang (kunci data sendiri),
 * sebab satu nonce hanya bisa dipakai sekali dan percobaan ulang memakai nonce baru.
 *
 * Token delegasi: Admin Putra memperoleh token berumur pendek untuk mengelola data Supreme tanpa
 * punya akun di sana. Hanya server Supreme yang menerimanya, dan hanya untuk rute bertanda `delegasi`.
 */
const KANAL = Object.freeze({
  JENDELA_DETIK: 300, // selisih jam yang diterima antar server
  NONCE_DETIK: 900, // nonce diingat lebih lama daripada jendela waktu
  DELEGASI_DETIK: 900,
  MIN_RAHASIA: 32,
  MAKS_ISI: 200000
});

const POLA_URL_SERVER_ = /^https:\/\/script\.google\.com\/[A-Za-z0-9._\/-]+\/exec$/;

function rahasiaKanal_() {
  const rahasia = prop_(PROP.RAHASIA_ANTAR) || '';
  if (rahasia.length < KANAL.MIN_RAHASIA) throw new GalatApp('Kanal antar server belum disiapkan.', 'KANAL');
  return rahasia;
}

/** Alamat /exec server lain dari Script Properties; kosong bila belum diisi atau bentuknya salah. */
function urlServer_(unit) {
  const kunci = { putra: PROP.URL_PUTRA, putri: PROP.URL_PUTRI, supreme: PROP.URL_SUPREME }[unit];
  const url = kunci ? String(prop_(kunci) || '').trim() : '';
  return POLA_URL_SERVER_.test(url) ? url : '';
}

function tandaLayanan_(dari, ke, aksi, waktu, nonce, isiTeks) {
  return heks_(hmac_(rahasiaKanal_(), ['layanan', dari, ke, aksi, String(waktu), nonce, isiTeks].join('\n')));
}

/** Permintaan keluar yang siap dikirim. Tiap permintaan membawa nonce dan waktu baru. */
function susunLayanan_(ke, aksi, isi) {
  if (APP.UNIT.indexOf(ke) === -1 || ke === unit_()) throw new Error('Tujuan layanan tidak sah.');
  const url = urlServer_(ke);
  if (!url) throw new GalatApp('Alamat ' + NAMA_UNIT[ke] + ' belum diisi di Script Properties.', 'KANAL');
  const isiTeks = JSON.stringify(isi || {});
  const dari = unit_();
  const waktu = detikSekarang_();
  const nonce = heks_(byteAcak_()).substring(0, 32);
  return {
    url: url, method: 'post', contentType: 'text/plain', muteHttpExceptions: true,
    payload: JSON.stringify({ action: 'layanan', data: { dari: dari, aksi: aksi, waktu: waktu, nonce: nonce, isi: isiTeks, tanda: tandaLayanan_(dari, ke, aksi, waktu, nonce, isiTeks) } })
  };
}

function hasilLayanan_(ke, balasan) {
  let isi = null;
  try {
    isi = JSON.parse(balasan.getContentText());
  } catch (e) { /* halaman galat Google atau balasan kosong */ }
  if (!isi || typeof isi !== 'object' || typeof isi.success !== 'boolean') {
    throw new GalatApp(NAMA_UNIT[ke] + ' tidak terjangkau.', 'ANTAR_SERVER', true);
  }
  // Kode yang memberi tahu layar bahwa datanya sudah berubah diteruskan apa adanya.
  const kode = ['BERUBAH', 'SUDAH_ADA', 'TIDAK_ADA'].indexOf(isi.code) !== -1 ? isi.code : 'ANTAR_SERVER';
  if (!isi.success) throw new GalatApp(NAMA_UNIT[ke] + ': ' + String(isi.message || 'Ditolak.').substring(0, 150), kode, !!isi.retryable);
  return isi.data;
}

/** Satu panggilan ke server lain. Melempar GalatApp bila gagal. Jangan dipanggil di dalam lock. */
function panggilLayanan_(ke, aksi, isi) {
  const permintaan = susunLayanan_(ke, aksi, isi);
  let balasan;
  try {
    balasan = UrlFetchApp.fetch(permintaan.url, permintaan);
  } catch (e) {
    console.warn('Layanan ke ' + ke + ' gagal: ' + e.message);
    throw new GalatApp(NAMA_UNIT[ke] + ' tidak terjangkau.', 'ANTAR_SERVER', true);
  }
  return hasilLayanan_(ke, balasan);
}

/**
 * Beberapa panggilan sekaligus. daftar: [{ ke, aksi, isi }].
 * Hasil berurutan sama: { ok, data } atau { ok: false, galat }. Satu server mati tidak menggagalkan yang lain.
 */
function panggilLayananBanyak_(daftar) {
  const siap = [];
  const hasil = daftar.map(function (p) {
    try {
      siap.push({ p: p, permintaan: susunLayanan_(p.ke, p.aksi, p.isi) });
      return null;
    } catch (galat) {
      return { ok: false, galat: galat instanceof GalatApp ? galat.message : 'Terjadi kesalahan di server.' };
    }
  });
  let balasan = [];
  try {
    balasan = siap.length ? UrlFetchApp.fetchAll(siap.map(function (x) { return x.permintaan; })) : [];
  } catch (e) {
    // fetchAll melempar galat untuk semuanya bila satu alamat tidak terjangkau: coba satu per satu.
    console.warn('Layanan paralel gagal, dicoba satu per satu: ' + e.message);
    balasan = siap.map(function (x) {
      try {
        // Nonce lama mungkin sudah terpakai oleh percobaan paralel tadi, jadi permintaan dibuat baru.
        const baru = susunLayanan_(x.p.ke, x.p.aksi, x.p.isi);
        return UrlFetchApp.fetch(baru.url, baru);
      } catch (galat) {
        return null;
      }
    });
  }
  let n = 0;
  return hasil.map(function (h) {
    if (h) return h;
    const ke = siap[n].p.ke;
    const b = balasan[n++];
    try {
      if (!b) throw new GalatApp(NAMA_UNIT[ke] + ' tidak terjangkau.', 'ANTAR_SERVER', true);
      return { ok: true, data: hasilLayanan_(ke, b) };
    } catch (galat) {
      return { ok: false, galat: galat instanceof GalatApp ? galat.message : 'Terjadi kesalahan di server.' };
    }
  });
}

/* ---------- Sisi penerima ---------- */

/** Tindakan yang boleh dipanggil server lain: asal yang diizinkan, tujuan yang diizinkan, dan fungsinya. */
function layananDaftar_() {
  return {
    ping: { dari: APP.UNIT, ke: APP.UNIT, fn: layananPing_ },
    // Taklim gabungan: hanya Supreme yang boleh mengirim ke unit, dan hanya unit yang boleh ditanya daftar santrinya.
    taklimSesi: { dari: ['supreme'], ke: ['putra', 'putri'], fn: layananTaklimSesi_ },
    taklimKelas: { dari: ['supreme'], ke: ['putra', 'putri'], fn: layananTaklimKelas_ },
    taklimCatatan: { dari: ['supreme'], ke: ['putra', 'putri'], fn: layananTaklimCatatan_ },
    santriDaftar: { dari: ['supreme'], ke: ['putra', 'putri'], fn: layananSantriDaftar_ },
    // Portal Mudir (tahap 9C): Supreme membaca data unit tanpa mengubahnya, kecuali keputusan pelanggaran berat.
    mudirDasbor: { dari: ['supreme'], ke: ['putra', 'putri'], fn: layananMudirDasbor_ },
    mudirLaporan: { dari: ['supreme'], ke: ['putra', 'putri'], fn: layananMudirLaporan_ },
    mudirInduk: { dari: ['supreme'], ke: ['putra', 'putri'], fn: layananMudirInduk_ },
    mudirMenunggu: { dari: ['supreme'], ke: ['putra', 'putri'], fn: layananMudirMenunggu_ },
    mudirPutusan: { dari: ['supreme'], ke: ['putra', 'putri'], fn: layananMudirPutusan_ }
  };
}

function layananPing_(asal, isi) {
  return { unit: unit_(), dari: asal.dari, waktu: sekarang_(), gema: String(isi.gema === undefined ? '' : isi.gema).substring(0, 40) };
}

function ditolakLayanan_(alasan) {
  // Alasan hanya masuk log server; si pemanggil tidak diberi tahu bagian mana yang salah.
  console.warn('Layanan ditolak: ' + alasan);
  return new GalatApp('Permintaan antar server ditolak.', 'DITOLAK');
}

/** Rute `layanan`. Urutan: bentuk, tanda tangan, waktu, nonce, daftar tindakan. */
function apiLayanan_(konteks, data) {
  const ke = unit_();
  const dari = String(data.dari || '');
  const aksi = String(data.aksi || '');
  const nonce = String(data.nonce || '');
  const tanda = String(data.tanda || '');
  const waktu = data.waktu;
  const isiTeks = typeof data.isi === 'string' ? data.isi : '';
  if (APP.UNIT.indexOf(dari) === -1 || dari === ke) throw ditolakLayanan_('asal ' + dari);
  if (!/^[a-z][A-Za-z0-9]{1,40}$/.test(aksi) || !/^[A-Za-z0-9]{16,64}$/.test(nonce) || !/^[0-9a-f]{64}$/.test(tanda) ||
      !Number.isInteger(waktu) || isiTeks.length > KANAL.MAKS_ISI) throw ditolakLayanan_('bentuk');
  rahasiaKanal_();
  if (!samaAman_(tandaLayanan_(dari, ke, aksi, waktu, nonce, isiTeks), tanda)) throw ditolakLayanan_('tanda tangan dari ' + dari);
  if (Math.abs(detikSekarang_() - waktu) > KANAL.JENDELA_DETIK) {
    throw new GalatApp('Permintaan kedaluwarsa atau jam server tidak cocok.', 'KEDALUWARSA');
  }
  // Nonce hanya boleh dipakai sekali. Pemeriksaan dan pencatatan satu kesatuan agar tidak bisa menyalip.
  dalamLock_(function () {
    const kunci = kunciRahasia_('nonce_', dari + ':' + nonce);
    if (cacheAmbil_(kunci) !== null) throw ditolakLayanan_('nonce ulang dari ' + dari);
    cacheSimpan_(kunci, 1, KANAL.NONCE_DETIK);
  });
  const tindakan = Object.prototype.hasOwnProperty.call(layananDaftar_(), aksi) ? layananDaftar_()[aksi] : null;
  if (!tindakan || tindakan.dari.indexOf(dari) === -1 || tindakan.ke.indexOf(ke) === -1) {
    throw new GalatApp('Layanan tidak dikenal.', 'TIDAK_DIKENAL');
  }
  let isi = {};
  if (isiTeks) {
    try {
      isi = JSON.parse(isiTeks);
    } catch (e) {
      throw ditolakLayanan_('isi bukan JSON');
    }
    if (!isi || typeof isi !== 'object' || Array.isArray(isi)) throw ditolakLayanan_('isi bukan objek');
  }
  return tindakan.fn({ dari: dari }, isi);
}

/* ---------- Token delegasi (Admin Putra → Supreme) ---------- */

function tandaDelegasi_(isi) {
  return heks_(hmac_(rahasiaKanal_(), 'delegasi.' + isi));
}

/** Rute di server putra: Admin menerima token berumur 15 menit untuk dipakai di server Supreme. */
function apiTokenSupreme_(konteks) {
  const kini = detikSekarang_();
  const isi = Utilities.base64EncodeWebSafe(JSON.stringify({
    a: konteks.sesi.akunId, dari: unit_(), ke: 'supreme', t: kini, x: kini + KANAL.DELEGASI_DETIK
  })).replace(/=+$/, '');
  return { token: 'd.' + isi + '.' + tandaDelegasi_(isi), berlaku: KANAL.DELEGASI_DETIK };
}

/**
 * Sesi dari token delegasi, atau null. Hanya berlaku di server Supreme.
 * Server Supreme tidak bisa mengetahui bila Admin dinonaktifkan selama 15 menit itu; umur token yang pendek
 * adalah batasnya. Sesi ini hanya boleh memanggil rute yang bertanda delegasi (lihat periksaAkses_).
 */
function bacaSesiDelegasi_(token) {
  if (unit_() !== 'supreme') return null;
  const m = /^d\.([A-Za-z0-9_-]{20,600})\.([0-9a-f]{64})$/.exec(String(token || ''));
  if (!m) return null;
  try {
    rahasiaKanal_();
  } catch (e) {
    return null;
  }
  if (!samaAman_(tandaDelegasi_(m[1]), m[2])) return null;
  let isi;
  try {
    const pad = m[1] + '==='.slice((m[1].length + 3) % 4);
    isi = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(pad)).getDataAsString());
  } catch (e) {
    return null;
  }
  const kini = detikSekarang_();
  if (!isi || isi.dari !== 'putra' || isi.ke !== unit_() || !/^[A-Za-z0-9-]{8,40}$/.test(String(isi.a)) ||
      !Number.isInteger(isi.t) || !Number.isInteger(isi.x) || isi.x - isi.t > KANAL.DELEGASI_DETIK ||
      kini >= isi.x || isi.t > kini + 60) return null;
  return {
    akunId: 'putra:' + isi.a, username: 'admin.putra', nama: 'Admin Putra', peran: ['admin'], delegasi: true, sesiVersi: 0,
    dicabut: [], wajibGanti: false, aktif: true, waliId: '', pegawaiId: '', anak: [], sid: 'delegasi'
  };
}

/* ---------- Pemeriksaan sambungan ---------- */

/** Status hubungan dari server ini ke dua server lain. Dipakai Mudir dan Admin Putra. */
function apiSambunganCek_() {
  const tujuan = APP.UNIT.filter(function (u) { return u !== unit_(); });
  const mulai = Date.now();
  const hasil = panggilLayananBanyak_(tujuan.map(function (u) { return { ke: u, aksi: 'ping', isi: {} }; }));
  const keluar = {};
  tujuan.forEach(function (u, i) {
    const h = hasil[i];
    keluar[u] = h.ok
      ? { ok: true, selisihDetik: Math.abs(detikSekarang_() - Math.floor(Date.parse(h.data.waktu) / 1000)) }
      : { ok: false, pesan: h.galat };
  });
  keluar.ms = Date.now() - mulai;
  return keluar;
}

/** Jalankan dari editor Apps Script di tiap server untuk memeriksa hubungan ke server lain. */
function periksaKanal() {
  rahasiaKanal_();
  Logger.log('Server ini: ' + NAMA_UNIT[unit_()]);
  const h = apiSambunganCek_();
  APP.UNIT.filter(function (u) { return u !== unit_(); }).forEach(function (u) {
    if (!urlServer_(u)) Logger.log(NAMA_UNIT[u] + ': dilewati, alamatnya belum diisi di Script Properties.');
    else Logger.log(NAMA_UNIT[u] + ': ' + (h[u].ok ? 'tersambung (selisih jam ' + h[u].selisihDetik + ' detik)' : 'GAGAL. ' + h[u].pesan));
  });
}
