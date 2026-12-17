/**
 * Aktivasi akun dan lupa password lewat kode OTP WhatsApp (PRD 5.2).
 * Kode berlaku 5 menit, maksimal 5 percobaan, kirim ulang setelah 60 detik, 3 kali per jam.
 * Username yang tidak terdaftar diperlakukan sama, sehingga daftar akun tidak bisa ditebak.
 * Kode hanya disimpan sebagai sidik HMAC di cache; tidak masuk Sheet atau log.
 */
const OTP = Object.freeze({
  BERLAKU: 300, MAKS_COBA: 5, JEDA: 60, PER_JAM: 3,
  SEMUA_PER_JAM: 100, // batas kiriman satu unit, melindungi kuota dan nomor bot
  TIKET: 600
});
const PESAN_KODE_SALAH = 'Kode salah atau kedaluwarsa.';

function kunciRahasia_(awalan, teks) {
  return awalan + heks_(hmac_(propWajib_(PROP.TOKEN_SECRET), awalan + teks)).substring(0, 40);
}

function kodeOtp_() {
  const b = byteAcak_();
  const n = ((b[0] & 127) * 16777216 + b[1] * 65536 + b[2] * 256 + b[3]) % 1000000;
  return ('00000' + n).slice(-6);
}

function galatHabis_(pesan) {
  return new GalatApp(pesan || 'Waktu habis. Minta kode baru.', 'HABIS');
}

/** Waktu-waktu permintaan dalam satu jam terakhir. */
function riwayatJam_(kunci, kini) {
  return (cacheAmbil_(kunci) || []).filter(function (t) { return t > kini - 3600; });
}

/** Rute mandiri: pengiriman WhatsApp dilakukan di luar lock. */
function apiOtpMinta_(konteks, data) {
  const username = bacaUsername_(data.username);
  if (!username) throw galatIsian_('username', 'Username wajib diisi.');
  if (!waSiap_('otp')) {
    throw new GalatApp('Kode lewat WhatsApp belum aktif. Minta kartu akun ke Admin.', 'WA_NONAKTIF');
  }
  const akun = akunMenurutUsername_(username);
  const keadaan = akun ? keadaanAkun_(akun) : null;
  const nomor = keadaan && keadaan.aktif ? nomorAkun_(keadaan) : '';
  const kode = kodeOtp_();

  dalamLock_(function () {
    const kini = detikSekarang_();
    const kunciUser = kunciRahasia_('minta_', username);
    const riwayat = riwayatJam_(kunciUser, kini);
    const sejak = riwayat.length ? kini - riwayat[riwayat.length - 1] : OTP.JEDA;
    if (riwayat.length >= OTP.PER_JAM) {
      throw new GalatApp('Terlalu sering meminta kode. Coba lagi dalam ' + Math.ceil((riwayat[0] + 3600 - kini) / 60) + ' menit.', 'TUNGGU');
    }
    if (sejak < OTP.JEDA) throw new GalatApp('Tunggu ' + (OTP.JEDA - sejak) + ' detik sebelum meminta kode lagi.', 'TUNGGU');
    // Batas unit diperiksa untuk semua permintaan agar balasannya tidak membedakan akun.
    const semua = riwayatJam_('otp_semua', kini);
    if (semua.length >= OTP.SEMUA_PER_JAM) throw new GalatApp('Pengiriman kode sedang penuh. Coba lagi nanti.', 'TUNGGU');
    if (nomor) cacheSimpan_('otp_semua', semua.concat(kini), 3600);
    cacheSimpan_(kunciUser, riwayat.concat(kini), 3600);
    cacheSimpan_(kunciRahasia_('otp_', username), {
      a: nomor ? akun.id : '', h: kunciRahasia_('kode_', username + ':' + kode), habis: kini + OTP.BERLAKU, coba: 0
    }, OTP.BERLAKU + 60);
  });

  if (nomor) {
    const r = waKirim_(nomor, 'Kode OTP ' + namaPondok_() + ': ' + kode + '\nBerlaku 5 menit. Jangan berikan kode ini kepada siapa pun.');
    if (r.ok) catatMasalah_('');
    else if (gangguanUmum_(r.alasan)) catatMasalah_(r.alasan);
    dalamLock_(function () {
      dbReset_();
      dbTambah_('LogWA', [barisWa_('otp', keadaan.nama, nomor, 'Kode OTP (disamarkan)', r.ok ? 'Terkirim' : 'Gagal', akun.id, r.alasan)], 'sistem');
      catatAudit_(akun.id, 'minta_otp', 'Akun', akun.id);
      SpreadsheetApp.flush();
    });
  } else {
    // Lama balasan dibuat mirip dengan pengiriman sungguhan.
    Utilities.sleep(1000 + Math.floor(Math.random() * 1500));
  }
  return { tunggu: OTP.JEDA, berlaku: OTP.BERLAKU };
}

/** Berjalan di dalam lock, sehingga hitungan percobaan tidak bisa dilompati. */
function apiOtpCek_(konteks, data) {
  const username = bacaUsername_(data.username);
  const kode = String(data.kode || '');
  if (!/^\d{6}$/.test(kode)) throw galatIsian_('kode', 'Isi 6 angka.');
  const kunci = kunciRahasia_('otp_', username);
  const catatan = cacheAmbil_(kunci);
  const kini = detikSekarang_();
  if (!catatan || catatan.habis <= kini) throw galatIsian_('kode', PESAN_KODE_SALAH);
  if (catatan.coba >= OTP.MAKS_COBA) throw galatHabis_('Kode salah 5 kali. Minta kode baru.');

  if (!samaAman_(catatan.h, kunciRahasia_('kode_', username + ':' + kode)) || !catatan.a) {
    catatan.coba++;
    cacheSimpan_(kunci, catatan, Math.max(1, catatan.habis - kini) + 60);
    if (catatan.coba >= OTP.MAKS_COBA) throw galatHabis_('Kode salah 5 kali. Minta kode baru.');
    throw galatIsian_('kode', PESAN_KODE_SALAH);
  }
  CacheService.getScriptCache().remove(kunci); // sekali pakai
  const akun = dbCari_('Akun', catatan.a);
  if (!akun || !keadaanAkun_(akun).aktif) throw galatIsian_('kode', PESAN_KODE_SALAH);
  const tiket = heks_(byteAcak_());
  cacheSimpan_(kunciRahasia_('tiket_', tiket), { a: akun.id, v: akun.sesi_versi || 0 }, OTP.TIKET);
  return { tiket: tiket, username: akun.username };
}

/** Pasang password baru dengan tiket dari kode yang benar. Semua sesi lama keluar, lalu langsung masuk. */
function apiOtpSimpan_(konteks, data) {
  const kunci = kunciRahasia_('tiket_', String(data.tiket || '').substring(0, 100));
  const tiket = cacheAmbil_(kunci);
  const akun = tiket ? dbCari_('Akun', tiket.a) : null;
  if (!akun) throw galatHabis_();
  const baru = String(data.baru || '');
  periksaPasswordBaru_(baru, akun.username);
  // Hash dihitung di luar lock.
  const salt = heks_(byteAcak_()).substring(0, 32);
  const hash = hashPassword_(baru, salt);

  return dalamLock_(function () {
    dbReset_();
    const kini = dbCari_('Akun', akun.id);
    if (!cacheAmbil_(kunci) || !kini || (kini.sesi_versi || 0) !== tiket.v || !keadaanAkun_(kini).aktif) throw galatHabis_();
    CacheService.getScriptCache().remove(kunci);
    const isi = {
      salt: salt, hash: hash, wajib_ganti: false, sesi_versi: tiket.v + 1, sesi_dicabut: '', gagal_login: 0, kunci_sampai: '',
      login_terakhir: sekarang_()
    };
    const ubah = {};
    ubah[kini.id] = isi;
    dbUbah_('Akun', ubah, kini.id);
    catatAudit_(kini.id, 'password_lewat_otp', 'Akun', kini.id);
    if (prop_(PROP.ADMIN_AKUN) === kini.id) PropertiesService.getScriptProperties().deleteProperty(PROP.ADMIN_SEMENTARA);
    selesaiUbah_(['akun', 'induk']);
    const terbaru = dbCari_('Akun', kini.id);
    return { token: tokenBaru_(terbaru), profil: profilSesi_(keadaanAkun_(terbaru)) };
  });
}
