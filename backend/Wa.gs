/**
 * WhatsApp lewat Fonnte: pengaturan, antrean, dan pengiriman (PRD 5.7).
 * Token hanya ada di Script Properties dan tidak pernah dikirim ke browser.
 * Kode OTP dan password tidak pernah ditulis ke log.
 */
const WA = Object.freeze({
  ALAMAT: 'https://api.fonnte.com',
  PER_PUTARAN: 15,
  MAKS_COBA: 3,
  MULAI_MENIT: 7 * 60, // pesan antrean dikirim pukul 07.00 sampai 20.00
  SELESAI_MENIT: 20 * 60,
  JEDA_MIN_MS: 2000, // jeda antarpesan agar nomor bot tidak diblokir
  JEDA_ACAK_MS: 3000,
  MACET_MS: 10 * 60000,
  MAKS_LOG: 200,
  SALIN_NAMA_MS: 60 * 60000
});

/** Jenis pesan antrean dan saklar yang mengaturnya. */
const WA_SAKLAR = Object.freeze({
  info_akun: 'info', pelanggaran_berat: 'pelanggaran',
  tagihan_baru: 'tagihan', tagihan_lunas: 'tagihan', tagihan_pengingat: 'pengingat',
  rangkuman: 'rangkuman', arsip: 'aktif'
});

function waSetelan_() {
  const p = pengaturanSemua_();
  return {
    aktif: p.wa_aktif === 'YA', otp: p.wa_otp !== 'TIDAK', info: p.wa_info !== 'TIDAK',
    pelanggaran: p.wa_pelanggaran !== 'TIDAK', tagihan: p.wa_tagihan !== 'TIDAK', pengingat: p.wa_pengingat !== 'TIDAK',
    rangkuman: p.rangkuman_aktif === 'YA',
    alamatWeb: p.alamat_web || ''
  };
}

function waSiap_(saklar, setelan) {
  const s = setelan || waSetelan_();
  return !!prop_(PROP.FONNTE_TOKEN) && s.aktif && s[saklar];
}

function menitSekarang_() {
  const jam = Utilities.formatDate(new Date(), APP.ZONA, 'HH:mm').split(':');
  return Number(jam[0]) * 60 + Number(jam[1]);
}

function dalamJamKirim_() {
  const m = menitSekarang_();
  return m >= WA.MULAI_MENIT && m <= WA.SELESAI_MENIT;
}

function fonnte_(jalur, isi) {
  const token = prop_(PROP.FONNTE_TOKEN);
  if (!token) return { ok: false, alasan: 'Token Fonnte belum diisi.', data: {} };
  let balasan;
  try {
    balasan = UrlFetchApp.fetch(WA.ALAMAT + jalur, {
      method: 'post', headers: { Authorization: token }, payload: isi || {}, muteHttpExceptions: true
    });
  } catch (e) {
    console.warn('Fonnte tidak terjangkau: ' + e.message);
    return { ok: false, alasan: 'Koneksi ke Fonnte gagal.', data: {} };
  }
  let data;
  try {
    data = JSON.parse(balasan.getContentText()) || {};
  } catch (e) {
    return { ok: false, alasan: 'Fonnte membalas HTTP ' + balasan.getResponseCode() + '.', data: {} };
  }
  // Sebagian balasan galat Fonnte memakai "Status" berhuruf besar.
  const ok = data.status === true || data.Status === true;
  return { ok: ok, alasan: ok ? '' : String(data.reason || 'Ditolak Fonnte.').substring(0, 150), data: data };
}

function waKirim_(nomor, pesan) {
  return fonnte_('/send', { target: nomor, message: pesan, countryCode: '62' });
}

/** Gangguan yang menimpa semua pesan: antrean ditahan, percobaan tidak dihitung. */
function gangguanUmum_(alasan) {
  return /token|disconnect|quota|expired|account/i.test(alasan);
}

function barisWa_(jenis, nama, tujuan, isi, status, refId, keterangan) {
  const waktu = sekarang_();
  return {
    waktu: waktu, tujuan: tujuan, nama: nama, jenis: jenis, isi_tersamar: isi, status: status, percobaan: status === 'Antre' ? 0 : 1,
    ref_id: refId || '', dikirim_pada: status === 'Terkirim' ? waktu : '', keterangan: keterangan || ''
  };
}

function namaUnit_() {
  return NAMA_UNIT[unit_()];
}

function namaPondok_() {
  return pengaturanSemua_().nama_pondok || PENGATURAN_AWAL.nama_pondok;
}

/**
 * Nama pondok diatur di unit putra, sedangkan pesan WhatsApp unit putri disusun di server putri.
 * Server putri menyalin nama itu paling sering sejam sekali. Bila alamat server putra belum diisi
 * atau tidak terjangkau, nama yang tersimpan tetap dipakai.
 */
function salinNamaPondok_(paksa) {
  if (unit_() === 'putra') return '';
  const url = String(prop_(PROP.URL_PUTRA) || '').trim();
  if (!/^https:\/\/script\.google\.com\/[A-Za-z0-9._\/-]+\/exec$/.test(url)) return '';
  const props = PropertiesService.getScriptProperties();
  if (!paksa && Date.now() - Number(prop_(PROP.NAMA_DIPERIKSA) || 0) < WA.SALIN_NAMA_MS) return '';
  props.setProperty(PROP.NAMA_DIPERIKSA, String(Date.now()));
  let nama = '';
  try {
    const balasan = JSON.parse(UrlFetchApp.fetch(url, {
      method: 'post', contentType: 'text/plain', payload: JSON.stringify({ action: 'konfigPublik' }), muteHttpExceptions: true
    }).getContentText());
    if (balasan.success && balasan.data.unit === 'putra') nama = String(balasan.data.nama_pondok || '').trim().substring(0, 80);
  } catch (e) {
    console.warn('Nama pondok belum bisa disalin dari unit putra: ' + e.message);
  }
  if (!nama) return '';
  try {
    dalamLock_(function () {
      dbReset_();
      if (namaPondok_() === nama) return;
      pengaturanTulis_({ nama_pondok: nama }, 'sistem');
      selesaiUbah_(['pengaturan']);
    });
  } catch (e) {
    // Server sedang sibuk: dicoba lagi pada pemeriksaan berikutnya, tugas lain tetap jalan.
    props.deleteProperty(PROP.NAMA_DIPERIKSA);
    console.warn('Nama pondok belum tersimpan: ' + e.message);
    return '';
  }
  return nama;
}

/** Jalankan dari editor Apps Script unit putri setelah mengisi URL_SERVER_PUTRA. */
function samakanNamaPondok() {
  const nama = salinNamaPondok_(true);
  Logger.log(nama ? 'Nama pondok disamakan: ' + nama
    : 'Belum bisa disalin. Pastikan ini proyek unit putri dan URL_SERVER_PUTRA berisi alamat /exec unit putra.');
}

/** Tautan ke halaman masuk, dengan unit sudah terpilih. Bukan tautan yang langsung masuk. */
function pesanInfoAkun_(nama, username, alamatWeb) {
  return [
    "Assalamu'alaikum, " + nama + '.',
    'Akun portal ' + namaPondok_() + ' ' + namaUnit_() + ' sudah dibuat.',
    'Username: ' + username,
    '',
    'Buka ' + alamatWeb + '?unit=' + unit_() + '#/masuk lalu pilih Aktivasi Akun untuk membuat password. Bila sudah punya password, langsung masuk.'
  ].join('\n');
}

/* ---------- Antrean ---------- */

/** Dipanggil di dalam lock. */
function antreWa_(daftar, aktor) {
  if (!daftar.length) return;
  dbTambah_('LogWA', daftar, aktor);
  PropertiesService.getScriptProperties().setProperty(PROP.ANTREAN_ADA, '1');
}

/** Dijalankan pemicu tiap 5 menit. Berhenti seketika bila antrean kosong. */
function tugasLimaMenit() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty(PROP.UNIT)) return;
  props.setProperty(PROP.WA_DIPERIKSA, sekarang_());
  salinNamaPondok_(false);
  const supreme = unit_() === 'supreme'; // Supreme tidak punya rangkuman maupun tagihan
  if (supreme) {
    // Ulangi pengiriman absen dan kelas Taklim yang belum sampai ke unit.
    try {
      jalankanSinkron_(SINKRON.PER_PUTARAN);
    } catch (galat) {
      console.error('Sinkron Taklim gagal: ' + galat.message);
    }
  }
  // Rangkuman mengikuti jam pilihan Admin, jadi diperiksa di luar jam kirim juga.
  if (!supreme) jadwalRangkuman_();
  const jamKirim = dalamJamKirim_();
  // Pengingat dibuat lebih dulu agar ikut terkirim pada putaran ini.
  if (jamKirim) { if (!supreme) buatPengingatTagihan_(); }
  else if (props.getProperty(PROP.RANGKUMAN_ANTRE) !== '1') return;
  if (props.getProperty(PROP.ANTREAN_ADA) !== '1') return;
  dbReset_();
  prosesAntrean_();
}

/** Pengiriman berjalan di luar lock agar pengguna lain tidak mengantre. */
function prosesAntrean_() {
  const cache = CacheService.getScriptCache();
  if (cache.get('wa_jalan')) return 0;
  cache.put('wa_jalan', '1', 360);
  try {
    const ambil = dalamLock_(klaimAntrean_);
    if (!ambil.length) return 0;
    const hasil = [];
    let tahan = '';
    ambil.forEach(function (p, i) {
      if (tahan) {
        hasil.push({ id: p.id, ok: false, tahan: true, alasan: tahan });
        return;
      }
      if (i) Utilities.sleep(WA.JEDA_MIN_MS + Math.floor(Math.random() * WA.JEDA_ACAK_MS));
      const r = waKirim_(p.tujuan, p.pesan);
      if (!r.ok && gangguanUmum_(r.alasan)) tahan = r.alasan;
      hasil.push({ id: p.id, ok: r.ok, tahan: !!tahan, alasan: r.alasan });
    });
    dalamLock_(function () { catatHasil_(hasil); });
    return hasil.filter(function (h) { return h.ok; }).length;
  } finally {
    cache.remove('wa_jalan');
  }
}

/** Pilih pesan untuk putaran ini dan tandai "Mengirim". Penerima diambil dari data terbaru. */
function klaimAntrean_() {
  dbReset_();
  const setelan = waSetelan_();
  const bolehKirim = !!prop_(PROP.FONNTE_TOKEN) && setelan.aktif;
  const jamKirim = dalamJamKirim_();
  const batasMacet = Date.now() - WA.MACET_MS;
  const ubah = {};
  const ambil = [];
  // Rangkuman didahulukan karena punya jam kirim; pesan lain menurut urutan antre.
  const urutan = dbLihat_('LogWA').slice().sort(function (a, b) { return (b.jenis === 'rangkuman') - (a.jenis === 'rangkuman'); });
  urutan.forEach(function (b) {
    if (b.status === 'Mengirim' && Date.parse(b.diubah_pada) < batasMacet) {
      // Terputus di tengah pengiriman: tidak dikirim ulang otomatis agar tidak dobel.
      ubah[b.id] = { status: 'Gagal', keterangan: 'Hasil pengiriman tidak diketahui.' };
      return;
    }
    if (b.status !== 'Antre' || !bolehKirim || ambil.length >= WA.PER_PUTARAN || !setelan[WA_SAKLAR[b.jenis]]) return;
    if (!jamKirim && b.jenis !== 'rangkuman') return;
    // Pesan Info Akun memuat alamat web, jadi menunggu sampai alamatnya diisi.
    if (b.jenis === 'info_akun' && !setelan.alamatWeb) return;
    const siap = b.jenis === 'info_akun' ? siapkanWaInfoAkun_(b, setelan)
      : b.jenis === 'pelanggaran_berat' ? siapkanWaPelanggaran_(b)
      : b.jenis === 'rangkuman' ? siapkanWaRangkuman_(b)
      : b.jenis === 'arsip' ? siapkanWaArsip_(b) : siapkanWaTagihan_(b);
    if (siap.gagal) {
      ubah[b.id] = { status: 'Gagal', keterangan: siap.gagal };
      return;
    }
    ubah[b.id] = { status: 'Mengirim', percobaan: (b.percobaan || 0) + 1, tujuan: siap.tujuan, nama: siap.nama, isi_tersamar: siap.pesan };
    ambil.push({ id: b.id, tujuan: siap.tujuan, pesan: siap.pesan });
  });
  dbUbah_('LogWA', ubah, 'sistem');
  tandaiAntrean_();
  return ambil;
}

function siapkanWaInfoAkun_(log, setelan) {
  const akun = dbCari_('Akun', log.ref_id);
  const keadaan = akun ? keadaanAkun_(akun) : null;
  if (!keadaan || !keadaan.aktif) return { gagal: 'Akun tidak aktif.' };
  const nomor = nomorAkun_(keadaan);
  if (!nomor) return { gagal: 'Nomor WhatsApp belum diisi.' };
  return { tujuan: nomor, nama: keadaan.nama, pesan: pesanInfoAkun_(keadaan.nama, akun.username, setelan.alamatWeb) };
}

function catatHasil_(hasil) {
  dbReset_();
  const waktu = sekarang_();
  const ubah = {};
  let tahan = '';
  hasil.forEach(function (h) {
    const b = dbCari_('LogWA', h.id);
    if (!b) return;
    if (h.ok) ubah[h.id] = { status: 'Terkirim', dikirim_pada: waktu, keterangan: '' };
    else if (h.tahan) {
      tahan = h.alasan;
      ubah[h.id] = { status: 'Antre', percobaan: Math.max(0, (b.percobaan || 1) - 1), keterangan: h.alasan };
    } else ubah[h.id] = { status: b.percobaan >= WA.MAKS_COBA ? 'Gagal' : 'Antre', keterangan: h.alasan };
  });
  dbUbah_('LogWA', ubah, 'sistem');
  hasil.forEach(function (h) {
    const b = h.ok ? dbCari_('LogWA', h.id) : null;
    if (b && b.jenis === 'pelanggaran_berat') tandaiPelanggaranTerkirim_(b);
    if (b && b.jenis === 'rangkuman') tandaiRangkumanTerkirim_(b);
  });
  if (tahan) catatMasalah_(tahan);
  else if (hasil.some(function (h) { return h.ok; })) catatMasalah_('');
  tandaiAntrean_();
}

/** Gangguan terakhir ditampilkan kepada Admin; kosong berarti pengiriman sudah berhasil lagi. */
function catatMasalah_(alasan) {
  const props = PropertiesService.getScriptProperties();
  if (alasan) props.setProperty(PROP.WA_MASALAH, alasan);
  else props.deleteProperty(PROP.WA_MASALAH);
}

function tandaiAntrean_() {
  const sisa = dbLihat_('LogWA').filter(function (b) { return b.status === 'Antre' || b.status === 'Mengirim'; });
  const props = PropertiesService.getScriptProperties();
  if (sisa.length) props.setProperty(PROP.ANTREAN_ADA, '1');
  else props.deleteProperty(PROP.ANTREAN_ADA);
  if (sisa.some(function (b) { return b.jenis === 'rangkuman'; })) props.setProperty(PROP.RANGKUMAN_ANTRE, '1');
  else props.deleteProperty(PROP.RANGKUMAN_ANTRE);
}

/** Dipanggil setup: tiga pemicu (5 menit, harian, bulanan), tidak dibuat dua kali. Supreme tanpa pemicu bulanan. */
function pasangPemicu_() {
  if (!pemicuAda_('tugasLimaMenit')) ScriptApp.newTrigger('tugasLimaMenit').timeBased().everyMinutes(5).create();
  if (!pemicuAda_('tugasHarian')) ScriptApp.newTrigger('tugasHarian').timeBased().everyDays(1).atHour(1).create();
  if (unit_() !== 'supreme' && !pemicuAda_('tugasBulanan')) ScriptApp.newTrigger('tugasBulanan').timeBased().onMonthDay(1).atHour(2).create();
}

function pemicuAda_(fungsi) {
  return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === fungsi; });
}

/* ---------- Rute Admin ---------- */

function apiWaAtur_() {
  const s = waSetelan_();
  const token = prop_(PROP.FONNTE_TOKEN) || '';
  const jadwal = jadwalPengingat_(pengaturanSemua_());
  return {
    tokenAda: !!token, tokenSamar: token ? '••••' + token.slice(-4) : '',
    aktif: s.aktif, otp: s.otp, info: s.info, pelanggaran: s.pelanggaran, alamatWeb: s.alamatWeb,
    tagihan: s.tagihan, pengingat: s.pengingat,
    jadwal: { sebelum: jadwal.sebelum === null ? 0 : -jadwal.sebelum, hariH: jadwal.hari !== null, sesudah: jadwal.sesudah || 0 },
    pemicu: pemicuAda_('tugasLimaMenit'), diperiksa: prop_(PROP.WA_DIPERIKSA) || '', masalah: prop_(PROP.WA_MASALAH) || ''
  };
}

function alamatWeb_(data) {
  const alamat = teks_(data, 'alamatWeb', 'Alamat web', { maks: 200 });
  if (!alamat) return '';
  if (!/^(https:\/\/[A-Za-z0-9.-]+|http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?)(\/[A-Za-z0-9._~\/-]*)?$/.test(alamat)) {
    throw galatIsian_('alamatWeb', 'Alamat web harus diawali https:// tanpa tanda ? atau #.');
  }
  return /\/([^\/]*\.html)?$/.test(alamat.replace(/^https?:\/\//, '')) ? alamat : alamat + '/';
}

function apiWaSimpan_(konteks, data) {
  const token = teks_(data, 'token', 'Token', { maks: 200 });
  if (token && !/^\S{6,200}$/.test(token)) throw galatIsian_('token', 'Token tidak valid. Salin ulang dari Fonnte.');
  const hapus = data.hapusToken === true;
  const aktif = data.aktif === true && !hapus;
  const info = data.info === true;
  // Layar lama yang belum mengirim saklar ini tidak mematikannya.
  const sebelumnya = waSetelan_();
  const saklar = function (kunci) { return data[kunci] === undefined ? sebelumnya[kunci] : data[kunci] === true; };
  const pelanggaran = saklar('pelanggaran');
  const tagihan = saklar('tagihan');
  const pengingat = saklar('pengingat');
  const jadwal = {};
  [['sebelum', 'pengingat_sebelum', 'Pengingat sebelum jatuh tempo'], ['sesudah', 'pengingat_sesudah', 'Pengingat sesudah jatuh tempo']].forEach(function (x) {
    if (data[x[0]] === undefined) return;
    const n = bulat_(data, x[0], x[2], 0, 30);
    jadwal[x[1]] = String(n === '' ? 0 : n);
  });
  if (data.hariH !== undefined) jadwal.pengingat_hari_h = data.hariH === true ? 'YA' : 'TIDAK';
  const alamat = alamatWeb_(data);
  if (aktif && !token && !prop_(PROP.FONNTE_TOKEN)) throw galatIsian_('token', 'Isi token Fonnte lebih dulu.');
  if (aktif && info && !alamat) throw galatIsian_('alamatWeb', 'Isi alamat web untuk pesan Info Akun.');

  const props = PropertiesService.getScriptProperties();
  if (hapus) props.deleteProperty(PROP.FONNTE_TOKEN);
  else if (token) props.setProperty(PROP.FONNTE_TOKEN, token);
  if (hapus || token) props.deleteProperty(PROP.WA_MASALAH);
  pengaturanTulis_(Object.assign({
    wa_aktif: aktif ? 'YA' : 'TIDAK', wa_otp: data.otp === true ? 'YA' : 'TIDAK', wa_info: info ? 'YA' : 'TIDAK', wa_pelanggaran: pelanggaran ? 'YA' : 'TIDAK',
    wa_tagihan: tagihan ? 'YA' : 'TIDAK', wa_pengingat: pengingat ? 'YA' : 'TIDAK', alamat_web: alamat
  }, jadwal), konteks.sesi.akunId);
  // Jadwal baru diperiksa lagi hari ini juga; pesan yang sudah dibuat tidak diulang.
  props.deleteProperty(PROP.PENGINGAT_HARI);
  catatAudit_(konteks.sesi.akunId, hapus ? 'hapus_token_wa' : 'atur_wa', 'Pengaturan', '');
  selesaiUbah_(['pengaturan']);
  return apiWaAtur_();
}

function apiWaCek_() {
  const r = fonnte_('/device');
  if (!r.ok) throw new GalatApp('Fonnte: ' + r.alasan, 'GAGAL');
  const d = r.data;
  return {
    tersambung: d.device_status === 'connect', nomor: String(d.device || ''), nama: String(d.name || ''),
    paket: String(d.package || ''), kuota: String(d.quota === undefined ? '' : d.quota), berlaku: String(d.expired || '')
  };
}

/** Kirim langsung ke satu nomor, kapan saja, untuk memastikan token dan perangkat bekerja. */
function apiWaTes_(konteks, data) {
  const nomor = noWa_(data, 'nomor', 'Nomor WhatsApp', true);
  if (!prop_(PROP.FONNTE_TOKEN)) throw galatIsian_('nomor', 'Simpan token Fonnte lebih dulu.');
  const pesan = 'Pesan tes dari ' + namaPondok_() + ' ' + namaUnit_() + '. Koneksi WhatsApp berhasil.';
  const r = waKirim_(nomor, pesan);
  dalamLock_(function () {
    dbReset_();
    dbTambah_('LogWA', [barisWa_('tes', '', nomor, pesan, r.ok ? 'Terkirim' : 'Gagal', '', r.alasan)], konteks.sesi.akunId);
    SpreadsheetApp.flush();
  });
  if (!r.ok) throw new GalatApp('Pesan tes gagal. Fonnte: ' + r.alasan, 'GAGAL');
  return true;
}

function apiWaLog_() {
  const semua = dbLihat_('LogWA');
  const hitung = { antre: 0, gagal: 0 };
  semua.forEach(function (b) {
    if (b.status === 'Antre' || b.status === 'Mengirim') hitung.antre++;
    else if (b.status === 'Gagal') hitung.gagal++;
  });
  // Isi pesan tidak dikirim ke browser: daftar hanya memuat tujuan, jenis, dan status.
  const baris = semua.slice(-WA.MAKS_LOG).reverse().map(function (b) {
    return {
      id: b.id, waktu: b.waktu, nama: b.nama, tujuan: b.tujuan, jenis: b.jenis,
      status: b.status === 'Mengirim' ? 'Antre' : b.status, keterangan: b.keterangan, dikirimPada: b.dikirim_pada,
      bisaUlang: b.status === 'Gagal' && !!WA_SAKLAR[b.jenis]
    };
  });
  return { baris: baris, antre: hitung.antre, gagal: hitung.gagal };
}

function apiWaKirimUlang_(konteks, data) {
  const b = dbCari_('LogWA', String(data.id || ''));
  if (!b) throw new GalatApp('Pesan tidak ditemukan.', 'TIDAK_ADA');
  if (b.status !== 'Gagal' || !WA_SAKLAR[b.jenis]) throw new GalatApp('Pesan ini tidak bisa dikirim ulang.', 'DITOLAK');
  const ubah = {};
  ubah[b.id] = { status: 'Antre', percobaan: 0, keterangan: '' };
  dbUbah_('LogWA', ubah, konteks.sesi.akunId);
  const props = PropertiesService.getScriptProperties();
  props.setProperty(PROP.ANTREAN_ADA, '1');
  if (b.jenis === 'rangkuman') props.setProperty(PROP.RANGKUMAN_ANTRE, '1');
  catatAudit_(konteks.sesi.akunId, 'kirim_ulang_wa', 'LogWA', b.id);
  return true;
}
