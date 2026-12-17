/**
 * Sesi: token bertanda tangan HMAC. Berakhir setelah 12 jam tidak aktif;
 * dicabut lewat sesi_versi (ganti atau reset password) atau daftar perangkat yang keluar.
 */
const PERAN_PEGAWAI = Object.freeze(['ustadz_tahfizh', 'ustadz_taklim', 'musyrif', 'admin', 'mudir']);
/** Peran yang memiliki portal di server putra dan putri. Mudir di sana hanya menerima WhatsApp. */
const PERAN_PORTAL = Object.freeze(['wali', 'ustadz_tahfizh', 'ustadz_taklim', 'musyrif', 'admin']);
/** Peran yang bisa masuk di tiap server. Akun dengan peran lain di server itu tidak punya portal. */
/** Ustadz Taklim mengajar santri putra dan putri sekaligus, jadi akunnya ada di server Supreme, bukan di unit. */
const PERAN_PORTAL_UNIT = Object.freeze(PERAN_PORTAL.filter(function (p) { return p !== 'ustadz_taklim'; }));
const PERAN_UNIT = Object.freeze({ putra: PERAN_PORTAL_UNIT, putri: PERAN_PORTAL_UNIT, supreme: Object.freeze(['mudir', 'ustadz_taklim']) });

function daftar_(teks) {
  return String(teks || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
}

function detikSekarang_() {
  return Math.floor(Date.now() / 1000);
}

function tandaToken_(isi) {
  return heks_(hmac_(propWajib_(PROP.TOKEN_SECRET), 'sesi.' + isi));
}

function buatToken_(muatan) {
  const isi = Utilities.base64EncodeWebSafe(JSON.stringify(muatan)).replace(/=+$/, '');
  return isi + '.' + tandaToken_(isi);
}

function tokenBaru_(akun) {
  return buatToken_({ a: akun.id, v: akun.sesi_versi || 0, u: unit_(), t: detikSekarang_(), s: heks_(byteAcak_()).substring(0, 16) });
}

/** Isi token bila tanda tangannya sah, selain itu null. */
function bukaToken_(token) {
  const m = /^([A-Za-z0-9_-]{20,600})\.([0-9a-f]{64})$/.exec(String(token || ''));
  if (!m || !samaAman_(tandaToken_(m[1]), m[2])) return null;
  const pad = m[1] + '==='.slice((m[1].length + 3) % 4);
  try {
    return JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(pad)).getDataAsString());
  } catch (e) {
    return null;
  }
}

/** Anak aktif milik seorang wali. */
function anakWali_(waliId) {
  return dbLihat_('WaliSantri')
    .filter(function (w) { return w.wali_id === waliId; })
    .map(function (w) { return dbCari_('Santri', w.santri_id); })
    .filter(function (s) { return s && s.status === 'Aktif'; });
}

/** Musyrif yang masih santri kehilangan akses bila ia lulus atau keluar. */
function santriTerkaitAktif_(pegawai) {
  if (!pegawai.santri_id) return true;
  const s = dbCari_('Santri', pegawai.santri_id);
  return !!s && s.status === 'Aktif';
}

/**
 * Keadaan akun saat ini: pemilik, peran, dan apakah masih boleh masuk.
 * Santri lulus atau keluar, dan pegawai nonaktif, otomatis kehilangan akses.
 */
function keadaanAkun_(akun) {
  const bolehDi = PERAN_UNIT[unit_()] || [];
  const peran = daftar_(akun.peran).filter(function (p) { return bolehDi.indexOf(p) !== -1; });
  const k = {
    akunId: akun.id, username: akun.username, peran: peran, sesiVersi: akun.sesi_versi || 0,
    dicabut: daftar_(akun.sesi_dicabut), wajibGanti: !!akun.wajib_ganti, aktif: akun.status === 'Aktif' && peran.length > 0,
    nama: '', waliId: '', pegawaiId: '', anak: []
  };
  if (peran.indexOf('wali') !== -1) {
    const wali = dbCari_('Wali', akun.ref_id);
    const anak = wali ? anakWali_(wali.id) : [];
    k.waliId = wali ? wali.id : '';
    k.nama = wali ? wali.nama : '';
    k.anak = anak.map(function (s) { return s.id; });
    k.peran = ['wali'];
    k.aktif = k.aktif && !!wali && anak.length > 0;
  } else {
    const pegawai = dbCari_('Pegawai', akun.ref_id);
    k.pegawaiId = pegawai ? pegawai.id : '';
    k.nama = pegawai ? pegawai.nama : '';
    k.aktif = k.aktif && !!pegawai && pegawai.status === 'Aktif' && santriTerkaitAktif_(pegawai);
  }
  return k;
}

function keadaanTersimpan_(akunId) {
  return denganCache_('sesi_' + versi_('akun') + '_' + akunId, 600, function () {
    const akun = dbCari_('Akun', akunId);
    return akun ? keadaanAkun_(akun) : { hilang: true };
  });
}

/** Dipanggil router untuk setiap permintaan yang membawa token. */
function bacaSesi_(token) {
  if (String(token || '').substring(0, 2) === 'd.') return bacaSesiDelegasi_(token);
  const isi = bukaToken_(token);
  if (!isi || isi.u !== unit_()) return null;
  const sekarang = detikSekarang_();
  if (!(sekarang - isi.t < APP.SESI_DIAM_DETIK)) return null;
  const k = keadaanTersimpan_(String(isi.a));
  if (k.hilang || !k.aktif || k.sesiVersi !== isi.v || k.dicabut.some(function (x) { return x.split(':')[0] === isi.s; })) return null;
  const sesi = Object.assign({}, k, { sid: isi.s });
  // Token diperbarui selama dipakai, sehingga batas 12 jam dihitung dari aktivitas terakhir.
  if (sekarang - isi.t > APP.SESI_PERBARUI_DETIK) sesi.tokenBaru = buatToken_(Object.assign({}, isi, { t: sekarang }));
  return sesi;
}

/** Data pemilik sesi untuk layar: nama, foto, anak, atau biodata pegawai. */
function profilSesi_(k) {
  const hasil = {
    akunId: k.akunId, username: k.username, nama: k.nama, peran: k.peran, wajibGanti: k.wajibGanti,
    unit: unit_(), fotoId: '', anak: [], pegawai: null
  };
  if (k.pegawaiId) {
    const p = dbCari_('Pegawai', k.pegawaiId);
    hasil.fotoId = fotoPegawai_(p);
    hasil.pegawai = { id: p.id };
  }
  if (k.anak.length) {
    const halaqah = petaNama_('Halaqah');
    const asrama = petaNama_('Asrama');
    hasil.anak = k.anak.map(function (id) {
      const s = dbCari_('Santri', id);
      return {
        id: s.id, nama: s.nama, fotoId: s.foto_id,
        sub: [halaqah[s.halaqah_id], asrama[s.asrama_id]].filter(Boolean).join(' · ')
      };
    });
  }
  return hasil;
}

function petaNama_(sheet) {
  const peta = {};
  dbSemua_(sheet).forEach(function (b) { peta[b.id] = b.nama; });
  return peta;
}
