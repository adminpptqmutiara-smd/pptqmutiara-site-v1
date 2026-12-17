/** Login, keluar, ganti password, dan akun Admin pertama. */
const PESAN_LOGIN_SALAH = 'Username atau password salah.';

function bacaUsername_(nilai) {
  return String(nilai || '').trim().toLowerCase().substring(0, 60);
}

function galatTerkunci_(sisaMenit) {
  return new GalatApp('Akun terkunci. Coba lagi dalam ' + sisaMenit + ' menit.', 'TERKUNCI');
}

function sisaKunci_(kunciSampai) {
  const selisih = Date.parse(kunciSampai || '') - Date.now();
  return selisih > 0 ? Math.ceil(selisih / 60000) : 0;
}

function akunMenurutUsername_(username) {
  return dbSemua_('Akun').filter(function (a) { return a.username === username; })[0] || null;
}

/**
 * Username yang tidak terdaftar diperlakukan sama (termasuk terkunci),
 * sehingga orang luar tidak bisa menebak username mana yang ada.
 */
function gagalTanpaAkun_(username) {
  const kunci = kunciRahasia_('gagal_', username);
  return dalamLock_(function () {
    let catatan = cacheAmbil_(kunci) || { jumlah: 0, sampai: '' };
    const sisa = sisaKunci_(catatan.sampai);
    if (sisa) throw galatTerkunci_(sisa);
    catatan = { jumlah: catatan.jumlah + 1, sampai: '' };
    const terkunci = catatan.jumlah >= APP.MAKS_GAGAL;
    if (terkunci) catatan = { jumlah: 0, sampai: new Date(Date.now() + APP.KUNCI_MENIT * 60000).toISOString() };
    cacheSimpan_(kunci, catatan, 21600); // umur terpanjang yang diizinkan cache
    if (terkunci) throw galatTerkunci_(APP.KUNCI_MENIT);
    throw new GalatApp(PESAN_LOGIN_SALAH, 'SALAH');
  });
}

/** Catat satu kegagalan pada akun; mengunci setelah 5 kali. Dipanggil di dalam lock. */
function catatGagal_(akun) {
  const jumlah = (akun.gagal_login || 0) + 1;
  const terkunci = jumlah >= APP.MAKS_GAGAL;
  const ubah = {};
  ubah[akun.id] = terkunci
    ? { gagal_login: 0, kunci_sampai: waktuTeks_(new Date(Date.now() + APP.KUNCI_MENIT * 60000)) }
    : { gagal_login: jumlah };
  dbUbah_('Akun', ubah, 'sistem');
  catatAudit_(akun.id, terkunci ? 'akun_terkunci' : 'login_gagal', 'Akun', akun.id);
  return terkunci;
}

function apiMasuk_(konteks, data) {
  const username = bacaUsername_(data.username);
  const password = String(data.password || '');
  if (!username || !password || password.length > 100) throw new GalatApp(PESAN_LOGIN_SALAH, 'SALAH');

  const awal = akunMenurutUsername_(username);
  // Hash dihitung di luar lock agar login orang lain tidak mengantre.
  const salt = awal ? awal.salt : 'tidak-ada';
  const hash = hashPassword_(password, salt, awal && /^v1\$(\d+)\$/.test(awal.hash) ? Number(RegExp.$1) : APP.PUTARAN_HASH);
  if (!awal) return gagalTanpaAkun_(username);

  return dalamLock_(function () {
    dbReset_();
    const akun = dbCari_('Akun', awal.id);
    if (!akun) throw new GalatApp(PESAN_LOGIN_SALAH, 'SALAH');
    const sisa = sisaKunci_(akun.kunci_sampai);
    if (sisa) throw galatTerkunci_(sisa);
    if (!akun.hash || akun.salt !== salt || !samaAman_(akun.hash, hash)) {
      if (catatGagal_(akun)) throw galatTerkunci_(APP.KUNCI_MENIT);
      throw new GalatApp(PESAN_LOGIN_SALAH, 'SALAH');
    }
    const keadaan = keadaanAkun_(akun);
    if (!keadaan.aktif) throw new GalatApp('Akun ini tidak aktif. Hubungi Admin.', 'NONAKTIF');
    const ubah = {};
    ubah[akun.id] = { gagal_login: 0, kunci_sampai: '', login_terakhir: sekarang_(), sesi_dicabut: cabutanBerlaku_(akun.sesi_dicabut).join(',') };
    dbUbah_('Akun', ubah, akun.id);
    catatAudit_(akun.id, 'masuk', 'Akun', akun.id);
    return { token: tokenBaru_(akun), profil: profilSesi_(keadaan) };
  });
}

function apiSesiSaya_(konteks) {
  return profilSesi_(konteks.sesi);
}

/** Daftar perangkat yang sudah keluar; entri lebih tua dari masa sesi dibuang. */
function cabutanBerlaku_(teks) {
  const batas = detikSekarang_() - APP.SESI_DIAM_DETIK;
  return daftar_(teks).filter(function (x) { return Number(x.split(':')[1]) > batas; }).slice(-20);
}

function apiKeluar_(konteks) {
  const akun = dbCari_('Akun', konteks.sesi.akunId);
  const ubah = {};
  ubah[akun.id] = { sesi_dicabut: cabutanBerlaku_(akun.sesi_dicabut).concat(konteks.sesi.sid + ':' + detikSekarang_()).join(',') };
  dbUbah_('Akun', ubah, akun.id);
  selesaiUbah_(['akun']);
  return true;
}

function periksaPasswordBaru_(password, username) {
  if (password.length < 6) throw galatIsian_('baru', 'Password minimal 6 karakter.');
  if (password.length > 100) throw galatIsian_('baru', 'Password terlalu panjang.');
  if (password.trim().toLowerCase() === username) throw galatIsian_('baru', 'Password tidak boleh sama dengan username.');
}

/** Ganti password sendiri. Semua perangkat lain dikeluarkan. */
function apiGantiPassword_(konteks, data) {
  const akun = dbCari_('Akun', konteks.sesi.akunId);
  const baru = String(data.baru || '');
  const sisa = sisaKunci_(akun.kunci_sampai);
  if (sisa) throw galatTerkunci_(sisa);
  // Saat wajib ganti, pengguna baru saja membuktikan password sementaranya lewat login.
  if (!akun.wajib_ganti && !cocokPassword_(String(data.lama || '').substring(0, 100), akun.salt, akun.hash)) {
    // Hitungan gagal tetap tersimpan walau galat dilempar sesudahnya.
    if (catatGagal_(akun)) throw galatTerkunci_(APP.KUNCI_MENIT);
    throw galatIsian_('lama', 'Password lama salah.');
  }
  periksaPasswordBaru_(baru, akun.username);
  if (cocokPassword_(baru, akun.salt, akun.hash)) throw galatIsian_('baru', 'Password baru harus berbeda dari password sekarang.');
  const salt = heks_(byteAcak_()).substring(0, 32);
  const versi = (akun.sesi_versi || 0) + 1;
  const ubah = {};
  ubah[akun.id] = { salt: salt, hash: hashPassword_(baru, salt), wajib_ganti: false, sesi_versi: versi, sesi_dicabut: '', gagal_login: 0 };
  dbUbah_('Akun', ubah, akun.id);
  catatAudit_(akun.id, 'ganti_password', 'Akun', akun.id);
  if (prop_(PROP.ADMIN_AKUN) === akun.id) {
    PropertiesService.getScriptProperties().deleteProperty(PROP.ADMIN_SEMENTARA);
  }
  selesaiUbah_(['akun', 'induk']);
  return { token: tokenBaru_(Object.assign({}, akun, { sesi_versi: versi })), pertama: !!akun.wajib_ganti };
}

/** Pasang password sementara pada akun. Mengembalikan password untuk ditampilkan satu kali. */
function pasangPasswordSementara_(akun, aktor) {
  const baru = passwordSementara_(akun);
  const ubah = {};
  ubah[akun.id] = baru.ubah;
  dbUbah_('Akun', ubah, aktor);
  return baru.password;
}

/** Password acak beserta perubahan kolom akunnya, belum ditulis. */
function passwordSementara_(akun) {
  const password = passwordAcak_();
  const salt = heks_(byteAcak_()).substring(0, 32);
  return {
    password: password,
    ubah: {
      salt: salt, hash: hashPassword_(password, salt), wajib_ganti: true, sesi_versi: (akun.sesi_versi || 0) + 1,
      sesi_dicabut: '', gagal_login: 0, kunci_sampai: ''
    }
  };
}

/* ---------- Dijalankan dari editor Apps Script ---------- */

/** Dipanggil oleh setup. Password disimpan di Script Properties sampai diganti, tidak ditulis ke log. */
function buatAdminPertama_() {
  const ada = dbSemua_('Akun').some(function (a) { return daftar_(a.peran).indexOf('admin') !== -1; });
  if (ada) return false;
  const pegawai = dbTambah_('Pegawai', [{ nama: 'Admin Pondok', jabatan: 'admin', status: 'Aktif' }], 'setup')[0];
  const akun = dbTambah_('Akun', [{
    username: usernameUnik_('admin'), peran: 'admin', status: 'Aktif', wajib_ganti: true, gagal_login: 0, sesi_versi: 0, ref_id: pegawai.id
  }], 'setup')[0];
  umumkanPasswordAdmin_(akun);
  return true;
}

function umumkanPasswordAdmin_(akun) {
  const password = pasangPasswordSementara_(akun, 'setup');
  const props = PropertiesService.getScriptProperties();
  props.setProperty(PROP.ADMIN_AKUN, akun.id);
  props.setProperty(PROP.ADMIN_SEMENTARA, 'username: ' + akun.username + ' | password sementara: ' + password);
  catatAudit_(akun.id, 'password_sementara', 'Akun', akun.id, 'dari editor Apps Script');
  Logger.log('Akun Admin siap. Buka Project Settings > Script Properties > ' + PROP.ADMIN_SEMENTARA + ' untuk melihat password sementara.');
}

/** Jalankan bila Admin lupa password: membuat password sementara baru untuk akun Admin pertama. */
function resetPasswordAdmin() {
  return dalamLock_(function () {
    dbReset_();
    const akun = dbCari_('Akun', prop_(PROP.ADMIN_AKUN) || '');
    if (!akun) throw new Error('Akun Admin pertama tidak ditemukan. Jalankan fungsi setup.');
    const ubah = {};
    ubah[akun.id] = { status: 'Aktif' };
    dbUbah_('Akun', ubah, 'setup');
    const pegawai = {};
    pegawai[akun.ref_id] = { status: 'Aktif' };
    dbUbah_('Pegawai', pegawai, 'setup');
    umumkanPasswordAdmin_(dbCari_('Akun', akun.id));
    selesaiUbah_(['akun', 'induk']);
  });
}
