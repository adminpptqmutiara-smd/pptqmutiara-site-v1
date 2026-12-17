/**
 * REST API: satu pintu masuk POST berisi JSON { action, token, reqId, data }.
 * Dikirim sebagai text/plain agar browser tidak melakukan preflight CORS.
 * Balasan: { success, data, message, code, retryable, ms }.
 */

/**
 * Daftar rute. akses: 'publik' | 'masuk' | [daftar peran].
 * tulis: true berarti wajib reqId, dijalankan di dalam lock, dan aman diulang.
 * sendiri: true berarti tidak boleh dipanggil dari dalam batch.
 * delegasi: true berarti boleh dipanggil dengan token delegasi Admin Putra (hanya di server Supreme).
 */
function rute_() {
  return {
    ping: { fn: apiPing_, akses: 'publik' },
    konfigPublik: { fn: apiKonfigPublik_, akses: 'publik' },
    landing: { fn: apiLanding_, akses: 'publik' },
    gambarPublik: { fn: apiGambarPublik_, akses: 'publik', sendiri: true },
    batch: { fn: apiBatch_, akses: 'publik' },
    layanan: { fn: apiLayanan_, akses: 'publik', sendiri: true },
    tokenSupreme: { fn: apiTokenSupreme_, akses: ['admin'], sendiri: true },
    sambunganCek: { fn: apiSambunganCek_, akses: ['admin', 'mudir'], delegasi: true, sendiri: true },
    // Portal Mudir (hanya di server Supreme): data gabungan dua unit, baca saja, dan keputusan pelanggaran berat.
    mudirDasbor: { fn: apiMudirDasbor_, akses: ['mudir'] },
    mudirLaporan: { fn: apiMudirLaporan_, akses: ['mudir'] },
    mudirInduk: { fn: apiMudirInduk_, akses: ['mudir'] },
    mudirPelanggaran: { fn: apiMudirPelanggaran_, akses: ['mudir'] },
    mudirPutusan: { fn: apiMudirPutusan_, akses: ['mudir'], tulis: true, mandiri: true },
    // Pengelolaan Supreme oleh Admin Putra (hanya ada di server Supreme, lewat token delegasi).
    supremeData: { fn: apiSupremeData_, akses: ['admin'], delegasi: true },
    supremePegawaiSimpan: { fn: apiSupremePegawaiSimpan_, akses: ['admin'], tulis: true, rahasia: true, delegasi: true },
    supremeKelasSimpan: { fn: apiSupremeKelasSimpan_, akses: ['admin'], tulis: true, delegasi: true },
    supremeKelasSembunyikan: { fn: apiSupremeKelasSembunyikan_, akses: ['admin'], tulis: true, delegasi: true },
    supremeSantri: { fn: apiSupremeSantri_, akses: ['admin'], delegasi: true, sendiri: true },
    supremeAnggotaSimpan: { fn: apiSupremeAnggotaSimpan_, akses: ['admin'], tulis: true, mandiri: true, delegasi: true },
    supremeSinkron: { fn: apiSupremeSinkron_, akses: ['admin'], tulis: true, mandiri: true, delegasi: true },

    masuk: { fn: apiMasuk_, akses: 'publik', sendiri: true },
    otpMinta: { fn: apiOtpMinta_, akses: 'publik', tulis: true, mandiri: true },
    otpCek: { fn: apiOtpCek_, akses: 'publik', tulis: true, rahasia: true },
    otpSimpan: { fn: apiOtpSimpan_, akses: 'publik', tulis: true, mandiri: true, rahasia: true },

    sesiSaya: { fn: apiSesiSaya_, akses: 'masuk', bolehWajibGanti: true },
    keluar: { fn: apiKeluar_, akses: 'masuk', tulis: true, bolehWajibGanti: true },
    gantiPassword: { fn: apiGantiPassword_, akses: 'masuk', tulis: true, bolehWajibGanti: true },

    santriBinaan: { fn: apiBinaan_, akses: ['ustadz_tahfizh', 'ustadz_taklim', 'musyrif'] },
    santriProfil: { fn: apiSantriProfil_, akses: 'masuk' },
    profilSaya: { fn: apiProfilSaya_, akses: PERAN_PEGAWAI },
    alamatSimpan: { fn: apiAlamatSimpan_, akses: PERAN_PEGAWAI, tulis: true },
    fotoAmbil: { fn: apiFotoAmbil_, akses: 'masuk' },
    fotoSimpan: { fn: apiFotoSimpan_, akses: 'masuk', tulis: true, mandiri: true },

    induk: { fn: apiInduk_, akses: ['admin'] },
    santriSimpan: { fn: apiSantriSimpan_, akses: ['admin'], tulis: true, rahasia: true },
    waliSimpan: { fn: apiWaliSimpan_, akses: ['admin'], tulis: true },
    pegawaiSimpan: { fn: apiPegawaiSimpan_, akses: ['admin'], tulis: true, rahasia: true },
    halaqahSimpan: { fn: apiHalaqahSimpan_, akses: ['admin'], tulis: true },
    asramaSimpan: { fn: apiAsramaSimpan_, akses: ['admin'], tulis: true },
    jenisSimpan: { fn: apiJenisSimpan_, akses: ['admin'], tulis: true },
    indukSembunyikan: { fn: apiSembunyikan_, akses: ['admin'], tulis: true },

    akunDaftar: { fn: apiAkunDaftar_, akses: ['admin'], delegasi: true },
    akunReset: { fn: apiAkunReset_, akses: ['admin'], tulis: true, rahasia: true, delegasi: true },
    akunStatus: { fn: apiAkunStatus_, akses: ['admin'], tulis: true, delegasi: true },
    akunKirimInfo: { fn: apiKirimInfo_, akses: ['admin'], tulis: true, delegasi: true },
    akunKartu: { fn: apiKartu_, akses: ['admin'], tulis: true, mandiri: true, rahasia: true, delegasi: true },

    waAtur: { fn: apiWaAtur_, akses: ['admin'], delegasi: true },
    waSimpan: { fn: apiWaSimpan_, akses: ['admin'], tulis: true, delegasi: true },
    waCek: { fn: apiWaCek_, akses: ['admin'], delegasi: true },
    waTes: { fn: apiWaTes_, akses: ['admin'], tulis: true, mandiri: true, delegasi: true },
    waLog: { fn: apiWaLog_, akses: ['admin'], delegasi: true },
    waKirimUlang: { fn: apiWaKirimUlang_, akses: ['admin'], tulis: true, delegasi: true },

    tahfizhData: { fn: apiTahfizhData_, akses: ['ustadz_tahfizh'] },
    setoranSimpan: { fn: apiSetoranSimpan_, akses: ['ustadz_tahfizh', 'admin'], tulis: true },
    taklimData: { fn: apiTaklimData_, akses: ['ustadz_taklim'] },
    absenSimpan: { fn: apiAbsenSimpan_, akses: ['ustadz_taklim', 'admin'], tulis: true, delegasi: true },
    catatanData: { fn: apiCatatanData_, akses: ['ustadz_tahfizh', 'ustadz_taklim', 'musyrif'] },
    catatanSimpan: { fn: apiCatatanSimpan_, akses: ['ustadz_tahfizh', 'ustadz_taklim', 'musyrif', 'admin'], tulis: true },
    anakAkademik: { fn: apiAnakAkademik_, akses: ['wali'] },
    rekapAkademik: { fn: apiRekapAkademik_, akses: ['admin'], delegasi: true },
    akademikSembunyikan: { fn: apiAkademikSembunyikan_, akses: ['admin'], tulis: true, delegasi: true },

    musyrifBeranda: { fn: apiMusyrifBeranda_, akses: ['musyrif'] },
    kegiatanData: { fn: apiKegiatanData_, akses: ['musyrif'] },
    laporanSimpan: { fn: apiLaporanSimpan_, akses: ['musyrif', 'admin'], tulis: true },
    kegiatanFoto: { fn: apiKegiatanFoto_, akses: ['musyrif', 'admin'], tulis: true, mandiri: true },
    pelanggaranData: { fn: apiPelanggaranData_, akses: ['musyrif'] },
    pelanggaranSimpan: { fn: apiPelanggaranSimpan_, akses: ['musyrif', 'admin'], tulis: true },
    tamuData: { fn: apiTamuData_, akses: ['musyrif'] },
    tamuSimpan: { fn: apiTamuSimpan_, akses: ['musyrif', 'admin'], tulis: true },
    tamuPulang: { fn: apiTamuPulang_, akses: ['musyrif'], tulis: true },
    anakPelanggaran: { fn: apiAnakPelanggaran_, akses: ['wali'] },
    rekapKesantrian: { fn: apiRekapKesantrian_, akses: ['admin'] },
    kesantrianSembunyikan: { fn: apiKesantrianSembunyikan_, akses: ['admin'], tulis: true },

    keuanganData: { fn: apiKeuanganData_, akses: ['admin'] },
    tagihanDetail: { fn: apiTagihanDetail_, akses: ['admin'] },
    jenisTagihanSimpan: { fn: apiJenisTagihanSimpan_, akses: ['admin'], tulis: true },
    jenisTagihanSembunyikan: { fn: apiJenisTagihanSembunyikan_, akses: ['admin'], tulis: true },
    tagihanBuat: { fn: apiTagihanBuat_, akses: ['admin'], tulis: true },
    tagihanUbah: { fn: apiTagihanUbah_, akses: ['admin'], tulis: true },
    tagihanSembunyikan: { fn: apiTagihanSembunyikan_, akses: ['admin'], tulis: true },
    pembayaranSimpan: { fn: apiPembayaranSimpan_, akses: ['admin'], tulis: true },
    pembayaranBatal: { fn: apiPembayaranBatal_, akses: ['admin'], tulis: true },
    pembayaranBukti: { fn: apiPembayaranBukti_, akses: ['admin'], tulis: true, mandiri: true },
    tagihanWali: { fn: apiTagihanWali_, akses: ['wali'] },
    bayarAtur: { fn: apiBayarAtur_, akses: ['admin'] },
    bayarSimpan: { fn: apiBayarSimpan_, akses: ['admin'], tulis: true },

    laporanData: { fn: apiLaporanData_, akses: ['wali', 'admin', 'ustadz_tahfizh', 'ustadz_taklim', 'musyrif'] },
    dasbor: { fn: apiDasbor_, akses: ['admin'] },

    rangkumanAtur: { fn: apiRangkumanAtur_, akses: ['admin'] },
    rangkumanSimpan: { fn: apiRangkumanSimpan_, akses: ['admin'], tulis: true },
    rangkumanContoh: { fn: apiRangkumanContoh_, akses: ['admin'], tulis: true, mandiri: true },

    arsipData: { fn: apiArsipData_, akses: ['admin'] },
    arsipRincian: { fn: apiArsipRincian_, akses: ['admin'] },
    mediaAktif: { fn: apiMediaAktif_, akses: ['admin'] },
    mediaUnduh: { fn: apiMediaUnduh_, akses: ['admin'], sendiri: true },
    arsipSalinan: { fn: apiArsipSalinan_, akses: ['admin'], sendiri: true },
    arsipDiunduh: { fn: apiArsipDiunduh_, akses: ['admin'], tulis: true },
    arsipKonfirmasi: { fn: apiArsipKonfirmasi_, akses: ['admin'], tulis: true },
    arsipBatal: { fn: apiArsipBatal_, akses: ['admin'], tulis: true },
    arsipAtur: { fn: apiArsipAtur_, akses: ['admin'], tulis: true },
    arsipTahunData: { fn: apiArsipTahunData_, akses: ['admin'] },
    arsipTahunPindah: { fn: apiArsipTahunPindah_, akses: ['admin'], tulis: true },

    situsData: { fn: apiSitusData_, akses: ['admin'] },
    identitasSimpan: { fn: apiIdentitasSimpan_, akses: ['admin'], tulis: true },
    bagianSimpan: { fn: apiBagianSimpan_, akses: ['admin'], tulis: true },
    bagianUrut: { fn: apiBagianUrut_, akses: ['admin'], tulis: true },
    butirSimpan: { fn: apiButirSimpan_, akses: ['admin'], tulis: true },
    butirUrut: { fn: apiButirUrut_, akses: ['admin'], tulis: true },
    butirHapus: { fn: apiButirHapus_, akses: ['admin'], tulis: true },
    pengurusSimpan: { fn: apiPengurusSimpan_, akses: ['admin'], tulis: true },
    pengurusUrut: { fn: apiPengurusUrut_, akses: ['admin'], tulis: true },
    pengurusHapus: { fn: apiPengurusHapus_, akses: ['admin'], tulis: true },
    alumniSimpan: { fn: apiAlumniSimpan_, akses: ['admin'], tulis: true },
    alumniHapus: { fn: apiAlumniHapus_, akses: ['admin'], tulis: true },
    situsGambar: { fn: apiSitusGambar_, akses: ['admin'], tulis: true, mandiri: true }
  };
}

function doGet() {
  // GET hanya untuk memeriksa bahwa server hidup. Tidak mengembalikan data.
  return json_({ success: true, data: { app: APP.NAMA }, message: 'Server aktif.' });
}

function doPost(e) {
  const mulai = Date.now();
  let hasil;
  try {
    dbReset_();
    hasil = proses_(bacaBody_(e));
  } catch (galat) {
    hasil = gagalDari_(galat);
  }
  hasil.ms = Date.now() - mulai;
  return json_(hasil);
}

function bacaBody_(e) {
  const teks = e && e.postData && e.postData.contents;
  if (!teks || teks.length > APP.MAKS_BODY) throw new GalatApp('Permintaan tidak valid.', 'TIDAK_VALID');
  let body;
  try {
    body = JSON.parse(teks);
  } catch (x) {
    throw new GalatApp('Permintaan tidak valid.', 'TIDAK_VALID');
  }
  if (!body || typeof body !== 'object' || typeof body.action !== 'string') {
    throw new GalatApp('Permintaan tidak valid.', 'TIDAK_VALID');
  }
  return body;
}

/** Rute yang ada di server Supreme. Sisanya membutuhkan data putra atau putri, sehingga tidak dilayani. */
const RUTE_SUPREME = Object.freeze([
  'ping', 'konfigPublik', 'batch', 'layanan', 'masuk', 'otpMinta', 'otpCek', 'otpSimpan', 'sesiSaya', 'keluar', 'gantiPassword',
  'profilSaya', 'alamatSimpan', 'fotoAmbil', 'fotoSimpan', 'sambunganCek',
  'waAtur', 'waSimpan', 'waCek', 'waTes', 'waLog', 'waKirimUlang',
  // Pengelolaan oleh Admin Putra (delegasi)
  'supremeData', 'supremePegawaiSimpan', 'supremeKelasSimpan', 'supremeKelasSembunyikan', 'supremeSantri', 'supremeAnggotaSimpan', 'supremeSinkron',
  'akunDaftar', 'akunReset', 'akunStatus', 'akunKirimInfo', 'akunKartu', 'rekapAkademik', 'akademikSembunyikan',
  // Portal Mudir
  'mudirDasbor', 'mudirLaporan', 'mudirInduk', 'mudirPelanggaran', 'mudirPutusan',
  // Taklim gabungan
  'taklimData', 'absenSimpan', 'catatanData', 'catatanSimpan', 'santriBinaan'
]);
/** Rute yang hanya ada di satu kelompok server. */
const RUTE_HANYA = Object.freeze({
  tokenSupreme: ['putra'],
  supremeData: ['supreme'], supremePegawaiSimpan: ['supreme'], supremeKelasSimpan: ['supreme'], supremeKelasSembunyikan: ['supreme'],
  supremeSantri: ['supreme'], supremeAnggotaSimpan: ['supreme'], supremeSinkron: ['supreme'],
  // Absen Taklim dicatat di Supreme; di unit hanya salinannya yang dibaca.
  taklimData: ['supreme'], absenSimpan: ['supreme'],
  mudirDasbor: ['supreme'], mudirLaporan: ['supreme'], mudirInduk: ['supreme'], mudirPelanggaran: ['supreme'], mudirPutusan: ['supreme']
});

function cariRute_(aksi) {
  const semua = rute_();
  if (!Object.prototype.hasOwnProperty.call(semua, aksi)) return null;
  const unit = unit_();
  if (unit === 'supreme' && RUTE_SUPREME.indexOf(aksi) === -1) return null;
  if (Object.prototype.hasOwnProperty.call(RUTE_HANYA, aksi) && RUTE_HANYA[aksi].indexOf(unit) === -1) return null;
  return semua[aksi];
}

/** Peran diperiksa di server untuk setiap permintaan; kepemilikan data diperiksa di tiap fungsi. */
function periksaAkses_(rute, sesi) {
  if (rute.akses === 'publik') return;
  if (!sesi) throw new GalatApp('Sesi berakhir. Silakan masuk lagi.', 'AUTH');
  if (sesi.delegasi && !rute.delegasi) throw new GalatApp('Anda tidak punya akses untuk tindakan ini.', 'DITOLAK');
  if (sesi.wajibGanti && !rute.bolehWajibGanti) throw new GalatApp('Ganti password sementara lebih dulu.', 'GANTI_PASSWORD');
  if (rute.akses === 'masuk') return;
  const boleh = rute.akses.some(function (p) { return sesi.peran.indexOf(p) !== -1; });
  if (!boleh) throw new GalatApp('Anda tidak punya akses untuk tindakan ini.', 'DITOLAK');
}

function proses_(body) {
  const rute = cariRute_(body.action);
  if (!rute) throw new GalatApp('Tindakan tidak dikenal.', 'TIDAK_DIKENAL');
  // Rute publik tidak membaca sesi, kecuali batch yang bisa memuat rute terlindungi.
  const perluSesi = body.token && (rute.akses !== 'publik' || body.action === 'batch');
  const sesi = perluSesi ? bacaSesi_(String(body.token)) : null;
  periksaAkses_(rute, sesi);
  const konteks = { sesi: sesi, token: body.token || '', setelah: [] };
  const data = body.data && typeof body.data === 'object' ? body.data : {};
  const hasil = rute.tulis ? tulisAman_(body, rute, konteks, data) : sukses_(rute.fn(konteks, data));
  // Token diperpanjang selama dipakai. Tidak ikut disimpan di cache anti-dobel.
  if (sesi && sesi.tokenBaru) hasil.token = sesi.tokenBaru;
  // Pekerjaan lanjutan (misalnya sinkron antar server) dijalankan di luar lock dan tidak boleh menggagalkan jawaban.
  konteks.setelah.forEach(function (kerja) {
    try {
      kerja();
    } catch (galat) {
      console.warn('Pekerjaan lanjutan gagal: ' + galat.message);
    }
  });
  return hasil;
}

/**
 * Rute tulis: wajib reqId, aman diulang, dan berjalan di dalam lock.
 * mandiri: rute mengunci sendiri (misalnya unggah berkas) agar orang lain tidak mengantre.
 * rahasia: hasilnya berisi password sementara, jadi disimpan singkat saja untuk percobaan ulang.
 */
function tulisAman_(body, rute, konteks, data) {
  const reqId = String(body.reqId || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(reqId)) throw new GalatApp('Permintaan tidak valid.', 'TIDAK_VALID');
  // Kunci anti-dobel terikat pada tindakan dan akun, sehingga hasil tidak bisa diambil akun lain.
  // Tanpa sesi, kunci terikat pada isi permintaan: mengetahui reqId saja tidak cukup untuk mengambil token.
  const pemilik = konteks.sesi ? konteks.sesi.akunId : kunciRahasia_('isi_', JSON.stringify(data));
  const kunci = 'idem_' + body.action + '_' + pemilik + '_' + reqId;
  const umur = rute.rahasia || body.action === 'gantiPassword' ? 600 : 21600;
  const jalankan = function () {
    const pernah = cacheAmbil_(kunci);
    if (pernah !== null) return pernah;
    const hasil = sukses_(rute.fn(konteks, data));
    cacheSimpan_(kunci, hasil, umur);
    return hasil;
  };
  if (!rute.mandiri) return dalamLock_(jalankan);

  const cache = CacheService.getScriptCache();
  const pernah = cacheAmbil_(kunci);
  if (pernah !== null) return pernah;
  if (cache.get('jalan_' + kunci)) throw new GalatApp('Permintaan sebelumnya masih diproses.', 'SIBUK', true);
  cache.put('jalan_' + kunci, '1', 120);
  try {
    return jalankan();
  } finally {
    cache.remove('jalan_' + kunci);
  }
}

/** Beberapa permintaan baca dalam satu eksekusi. Rute tulis ditolak. */
function apiBatch_(konteks, data) {
  const daftar = Array.isArray(data.panggilan) ? data.panggilan.slice(0, 8) : [];
  const keluar = {};
  daftar.forEach(function (p) {
    const aksi = String((p && p.action) || '');
    try {
      const rute = cariRute_(aksi);
      if (!rute || rute.tulis || rute.sendiri || aksi === 'batch') throw new GalatApp('Tidak diizinkan di dalam batch.', 'DITOLAK');
      periksaAkses_(rute, konteks.sesi);
      keluar[aksi] = sukses_(rute.fn(konteks, p.data || {}));
    } catch (galat) {
      keluar[aksi] = gagalDari_(galat);
    }
  });
  return keluar;
}

function sukses_(data) {
  return { success: true, data: data === undefined ? null : data };
}

/** Pesan teknis hanya dicatat di log server, tidak dikirim ke browser. */
function gagalDari_(galat) {
  if (galat instanceof GalatApp) {
    const hasil = { success: false, message: galat.message, code: galat.kode, retryable: galat.bisaDiulang };
    if (galat.isian) hasil.isian = galat.isian;
    return hasil;
  }
  console.error(galat && galat.stack ? galat.stack : String(galat));
  return { success: false, message: 'Terjadi kesalahan di server.', code: 'SERVER', retryable: false };
}

function json_(objek) {
  return ContentService.createTextOutput(JSON.stringify(objek)).setMimeType(ContentService.MimeType.JSON);
}
