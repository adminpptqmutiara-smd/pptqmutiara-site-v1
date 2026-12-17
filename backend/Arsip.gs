/**
 * Arsip media bulanan, pembersihan log, cadangan harian, dan arsip per tahun ajaran
 * (tahap 7, PRD 5.11).
 *
 * Aturan utama:
 * - Tanpa konfirmasi Admin tidak ada media atau log yang dihapus. Setelah dikonfirmasi
 *   masih ada jeda 7 hari, dan selama jeda itu konfirmasi bisa dibatalkan.
 * - Sesaat sebelum dihapus, tiap berkas diperiksa ulang. Yang kembali dipakai dipertahankan.
 * - Foto profil aktif tidak pernah masuk daftar. Bukti bayar disimpan sampai tahun ajaran berakhir.
 * - Hafalan, absen, pelanggaran, dan tagihan tidak dihapus; dipindah ke spreadsheet arsip.
 */
const ARSIP = Object.freeze({
  UMUR_HARI: 30,
  JEDA_HARI: 7,
  LOG_HARI: 183, // sekitar 6 bulan
  SIMPAN_CADANGAN: 4,
  MAKS_ITEM: 500,
  MAKS_AMBIL: 6,
  MAKS_AMBIL_KARAKTER: 1500000,
  BARIS_HALAMAN: 4000,
  POTONG_HAPUS: 10,
  WAKTU_MS: 4.5 * 60000,
  MENUNGGU: 'Menunggu Unduh',
  DIUNDUH: 'Sudah Diunduh',
  DIKONFIRMASI: 'Dikonfirmasi',
  SELESAI: 'Selesai',
  DIGANTI: 'Digantikan',
  DIHAPUS: 'Dihapus',
  DIPERTAHANKAN: 'Dipertahankan',
  HILANG: 'Tidak ditemukan'
});

/** Lembar yang disalin ke arsip unduhan. Akun dan Pengaturan sengaja tidak ikut. */
const LEMBAR_SALINAN_ = Object.freeze([
  'Santri', 'Wali', 'WaliSantri', 'Pegawai', 'Halaqah', 'KelasKitab', 'AnggotaKelas', 'Asrama', 'PembinaAsrama',
  'SetoranHafalan', 'SesiTaklim', 'LaporanKegiatan', 'Absen', 'CatatanSantri', 'JenisPelanggaran', 'Pelanggaran', 'Tamu',
  'JenisTagihan', 'Tagihan', 'Pembayaran'
]);

/* ---------- Tahun ajaran ---------- */

function bulanAwalTa_(setelan) {
  const n = Number((setelan || pengaturanSemua_()).tahun_ajaran_bulan);
  return n >= 1 && n <= 12 ? n : 7;
}

/** Tahun mulai dari tahun ajaran yang memuat sebuah tanggal. */
function tahunAjaran_(tanggal, bulan) {
  const tahun = Number(tanggal.substring(0, 4));
  return Number(tanggal.substring(5, 7)) >= bulan ? tahun : tahun - 1;
}

function awalTa_(tahun, bulan) {
  return tahun + '-' + (bulan < 10 ? '0' : '') + bulan + '-01';
}

function labelTa_(tahun, bulan) {
  return bulan === 1 ? String(tahun) : tahun + '/' + (tahun + 1);
}

/* ---------- Media mana yang boleh diarsipkan ---------- */

function bahanArsip_() {
  const semua = function (sheet) { return petaId_(dbSemua_(sheet, { termasukDihapus: true })); };
  const hariIni = hariIni_();
  const bulan = bulanAwalTa_();
  const santri = semua('Santri');
  const pegawaiAktif = Object.create(null);
  dbLihat_('Pegawai').forEach(function (p) { if (p.status === 'Aktif' && p.santri_id) pegawaiAktif[p.santri_id] = true; });
  return {
    batas: geserHari_(hariIni, -ARSIP.UMUR_HARI), awalTahunIni: awalTa_(tahunAjaran_(hariIni, bulan), bulan),
    santri: santri, pegawai: semua('Pegawai'), pegawaiAktifPerSantri: pegawaiAktif,
    laporan: semua('LaporanKegiatan'), asrama: namaSemua_('Asrama'), bayar: semua('Pembayaran'), tagihan: semua('Tagihan'),
    jenisTagihan: namaSemua_('JenisTagihan')
  };
}

/** null bila foto harus dipertahankan; selain itu jenis dan keterangannya. */
function nilaiArsip_(foto, k) {
  if (foto.diarsipkan_pada || foto.dibuat_pada.substring(0, 10) > k.batas) return null;
  if (foto.milik === 'LaporanKegiatan') {
    const x = k.laporan[foto.milik_id];
    return {
      jenis: 'Foto kegiatan',
      label: x ? [x.kegiatan, x.waktu, k.asrama[x.asrama_id], x.tanggal.substring(0, 10)].filter(Boolean).join(' ') : 'Laporan kegiatan'
    };
  }
  if (foto.milik === 'Santri' || foto.milik === 'Pegawai') {
    const santri = foto.milik === 'Santri';
    const orang = (santri ? k.santri : k.pegawai)[foto.milik_id];
    const aktif = (!!orang && !orang.dihapus_pada && orang.status === 'Aktif') || (santri && !!k.pegawaiAktifPerSantri[foto.milik_id]);
    const dipakai = !!orang && !foto.dihapus_pada && orang.foto_id === foto.id;
    if (dipakai && aktif) return null;
    return { jenis: dipakai ? 'Foto profil tidak aktif' : 'Foto profil lama', label: orang ? orang.nama : foto.milik };
  }
  if (foto.milik === 'Pembayaran') {
    const p = k.bayar[foto.milik_id];
    if ((p ? p.tanggal : foto.dibuat_pada).substring(0, 10) >= k.awalTahunIni) return null;
    const t = p ? k.tagihan[p.tagihan_id] : null;
    const s = t ? k.santri[t.santri_id] : null;
    return { jenis: 'Bukti bayar', label: [s && s.nama, t && k.jenisTagihan[t.jenis_id], t && t.periode].filter(Boolean).join(' ') || 'Pembayaran' };
  }
  // Media lain (landing dan struktur) dipertahankan selama masih tampil.
  return foto.dihapus_pada ? { jenis: 'Media tidak tampil', label: foto.milik } : null;
}

/* ---------- Menyusun daftar bulanan ---------- */

/** Foto yang sudah masuk daftar terkonfirmasi tidak didata ulang. */
function dalamDaftarTerkonfirmasi_() {
  const batch = Object.create(null);
  dbLihat_('ArsipMedia').forEach(function (a) { if (a.status === ARSIP.DIKONFIRMASI) batch[a.id] = true; });
  const foto = Object.create(null);
  dbLihat_('ArsipItem').forEach(function (i) { if (batch[i.arsip_id]) foto[i.foto_id] = true; });
  return foto;
}

/** Mendata media lama dan log lama. Mengembalikan daftar baru, atau null bila tidak ada isinya. */
function susunArsip_(aktor) {
  dbReset_();
  const bahan = bahanArsip_();
  const sudah = dalamDaftarTerkonfirmasi_();
  const calon = [];
  dbSemua_('Foto', { termasukDihapus: true }).some(function (f) {
    const nilai = sudah[f.id] ? null : nilaiArsip_(f, bahan);
    if (nilai) calon.push({ foto: f, jenis: nilai.jenis, label: nilai.label });
    return calon.length >= ARSIP.MAKS_ITEM;
  });
  // Ukuran dibaca dari Drive di luar kunci. Berkas yang sudah tidak ada dilewati.
  const item = [];
  calon.forEach(function (c) {
    try {
      let ukuran = DriveApp.getFileById(c.foto.berkas_id).getSize();
      if (c.foto.kecil_id) ukuran += DriveApp.getFileById(c.foto.kecil_id).getSize();
      item.push({ foto_id: c.foto.id, jenis: c.jenis, label: c.label.substring(0, 150), tanggal: c.foto.dibuat_pada.substring(0, 10), ukuran: ukuran, hasil: '' });
    } catch (e) {
      console.warn('Media dilewati karena tidak terbaca: ' + e.message);
    }
  });

  return dalamLock_(function () {
    dbReset_();
    const sebelum = geserHari_(hariIni_(), -ARSIP.LOG_HARI);
    const logWa = dbLihat_('LogWA').filter(function (b) { return logLama_('LogWA', b, sebelum); }).length;
    const logAudit = dbLihat_('LogAudit').filter(function (b) { return logLama_('LogAudit', b, sebelum); }).length;
    // Daftar lama yang belum dikonfirmasi digantikan, sehingga hanya ada satu daftar yang perlu diunduh.
    const ganti = {};
    dbLihat_('ArsipMedia').forEach(function (a) {
      if (a.status === ARSIP.MENUNGGU || a.status === ARSIP.DIUNDUH) ganti[a.id] = { status: ARSIP.DIGANTI };
    });
    dbUbah_('ArsipMedia', ganti, aktor);
    if (!item.length && !logWa && !logAudit) {
      selesaiUbah_(['arsip']);
      return null;
    }
    const ukuran = item.reduce(function (n, i) { return n + i.ukuran; }, 0);
    const arsip = dbTambah_('ArsipMedia', [{
      periode: hariIni_().substring(0, 7), status: ARSIP.MENUNGGU, jumlah: item.length, ukuran: ukuran,
      log_sebelum: sebelum, log_wa: logWa, log_audit: logAudit, dihapus: 0, dipertahankan: 0
    }], aktor)[0];
    dbTambah_('ArsipItem', item.map(function (i) { return Object.assign({ arsip_id: arsip.id }, i); }), aktor);
    catatAudit_(aktor, 'daftar_arsip', 'ArsipMedia', arsip.id);
    selesaiUbah_(['arsip']);
    return arsip;
  });
}

/** Pesan yang masih antre tidak pernah dianggap log lama. */
function logLama_(sheet, baris, sebelum) {
  if (!baris.waktu || baris.waktu.substring(0, 10) >= sebelum) return false;
  return sheet !== 'LogWA' || (baris.status !== 'Antre' && baris.status !== 'Mengirim');
}

function ukuranTeks_(byte) {
  if (byte < 1024 * 1024) return Math.max(1, Math.round(byte / 1024)) + ' KB';
  return String(Math.round(byte / (1024 * 102.4)) / 10).replace('.', ',') + ' MB';
}

function adminBernomor_() {
  return dbLihat_('Pegawai').filter(function (p) { return p.status === 'Aktif' && p.no_wa && daftar_(p.jabatan).indexOf('admin') !== -1; });
}

function pesanArsip_(nama, arsip, alamatWeb) {
  const teks = [
    "Assalamu'alaikum, " + nama + '.',
    '*Arsip Media ' + namaUnit_() + '*',
    arsip.jumlah
      ? arsip.jumlah + ' berkas media berumur lebih dari ' + ARSIP.UMUR_HARI + ' hari (' + ukuranTeks_(arsip.ukuran) + ') siap diunduh.'
      : 'Log lama siap diunduh sebelum dibersihkan.',
    'Buka portal Admin, menu Arsip Media, lalu tekan Unduh Arsip Bulanan.',
    'Tidak ada yang dihapus tanpa konfirmasi Anda.'
  ];
  if (alamatWeb) teks.push('', alamatWeb + '?unit=' + unit_() + '#/admin/arsip');
  return teks.join('\n');
}

function beritahuArsip_(arsip) {
  dalamLock_(function () {
    dbReset_();
    if (!waSiap_('aktif')) return;
    const alamat = pengaturanSemua_().alamat_web || '';
    antreWa_(adminBernomor_().map(function (p) {
      return barisWa_('arsip', p.nama, p.no_wa, pesanArsip_(p.nama, arsip, alamat), 'Antre', p.id + '|' + arsip.id);
    }), 'sistem');
  });
}

function siapkanWaArsip_(log) {
  const bagian = String(log.ref_id).split('|');
  const arsip = dbCari_('ArsipMedia', bagian[1]);
  if (!arsip || arsip.status !== ARSIP.MENUNGGU) return { gagal: 'Dibatalkan: arsip ini sudah diunduh atau diganti.' };
  const p = adminBernomor_().filter(function (x) { return x.id === bagian[0]; })[0];
  if (!p) return { gagal: 'Penerima bukan lagi Admin aktif atau nomornya kosong.' };
  return { tujuan: p.no_wa, nama: p.nama, pesan: log.isi_tersamar };
}

/* ---------- Pemicu harian dan bulanan ---------- */

/** Setiap tanggal 1. */
function tugasBulanan() {
  if (!prop_(PROP.UNIT) || unit_() === 'supreme') return;
  const arsip = susunArsip_('sistem');
  if (arsip) beritahuArsip_(arsip);
}

/** Setiap dini hari: cadangan database, lalu penghapusan yang jeda 7 harinya sudah habis. */
function tugasHarian() {
  if (!prop_(PROP.UNIT)) return;
  dbReset_();
  try {
    dalamLock_(cadangkan_);
  } catch (e) {
    console.error('Cadangan harian gagal: ' + e.message);
  }
  if (unit_() !== 'supreme') hapusArsipJatuhTempo_();
  else {
    try {
      bersihkanAnggota_();
    } catch (galat) {
      console.error('Pembersihan anggota kelas gagal: ' + galat.message);
    }
  }
}

/** Jalankan dari editor Apps Script untuk membuat daftar arsip tanpa menunggu tanggal 1. */
function daftarArsipSekarang() {
  tugasBulanan();
  Logger.log('Selesai. Buka portal Admin, menu Arsip Media.');
}

/* ---------- Cadangan ---------- */

function daftarCadangan_() {
  try {
    return JSON.parse(prop_(PROP.CADANGAN) || '[]');
  } catch (e) {
    return [];
  }
}

/** Satu cadangan per hari; hanya 4 terakhir yang disimpan. Dipanggil di dalam lock. */
function cadangkan_() {
  const daftar = daftarCadangan_();
  const hariIni = hariIni_();
  if (daftar.length && daftar[daftar.length - 1].tanggal === hariIni) return daftar[daftar.length - 1];
  SpreadsheetApp.flush();
  const folder = DriveApp.getFolderById(propWajib_(PROP.FOLDER_CADANGAN));
  const salinan = DriveApp.getFileById(propWajib_(PROP.SPREADSHEET)).makeCopy('Cadangan ' + namaUnit_() + ' ' + hariIni, folder);
  const baru = { id: salinan.getId(), tanggal: hariIni, waktu: sekarang_() };
  daftar.push(baru);
  // Hanya berkas cadangan buatan sistem yang tercatat di sini yang dibuang.
  while (daftar.length > ARSIP.SIMPAN_CADANGAN) {
    const lama = daftar.shift();
    try { Drive.Files.remove(lama.id); } catch (e) { console.warn('Cadangan lama tidak terhapus: ' + e.message); }
  }
  PropertiesService.getScriptProperties().setProperty(PROP.CADANGAN, JSON.stringify(daftar));
  return baru;
}

/** Jalankan dari editor untuk membuat cadangan hari ini. */
function cadanganSekarang() {
  const c = dalamLock_(function () { dbReset_(); return cadangkan_(); });
  Logger.log('Cadangan tanggal ' + c.tanggal + ' tersedia di folder Cadangan.');
}

/**
 * Uji pemulihan: membuka cadangan terbaru sebagai salinan terpisah dan memeriksa isinya.
 * Database yang sedang dipakai tidak disentuh. Jalankan dari editor Apps Script.
 */
function pulihkanKeSalinanUji() {
  const daftar = daftarCadangan_();
  if (!daftar.length) throw new Error('Belum ada cadangan. Jalankan cadanganSekarang lebih dulu.');
  const c = daftar[daftar.length - 1];
  const folder = DriveApp.getFolderById(propWajib_(PROP.FOLDER_UTAMA));
  const salinan = DriveApp.getFileById(c.id).makeCopy('Uji Pulih ' + namaUnit_() + ' ' + c.tanggal, folder);
  const ss = SpreadsheetApp.openById(salinan.getId());
  const hasil = Object.keys(SKEMA).map(function (nama) {
    const lembar = ss.getSheetByName(nama);
    if (!lembar) return { lembar: nama, ada: false, baris: 0 };
    return { lembar: nama, ada: true, baris: Math.max(0, lembar.getLastRow() - 1) };
  });
  hasil.forEach(function (h) { Logger.log(h.lembar + ': ' + (h.ada ? h.baris + ' baris' : 'tidak ada di cadangan ini')); });
  Logger.log('Salinan uji: ' + ss.getUrl() + ' (boleh dihapus setelah diperiksa).');
  return { tanggal: c.tanggal, id: salinan.getId(), lembar: hasil };
}

/* ---------- Penghapusan setelah jeda ---------- */

/** Berkas dihapus permanen lewat Drive API (layanan lanjutan). Yang sudah tidak ada dianggap selesai. */
function hapusPermanen_(id) {
  if (!id) return;
  try {
    Drive.Files.remove(id);
  } catch (e) {
    if (!/not found|tidak ditemukan/i.test(e.message)) throw e;
  }
}

function hapusArsipJatuhTempo_() {
  const mulai = Date.now();
  dbReset_();
  const hariIni = hariIni_();
  const siap = dbLihat_('ArsipMedia')
    .filter(function (a) { return a.status === ARSIP.DIKONFIRMASI && a.hapus_setelah && a.hapus_setelah.substring(0, 10) <= hariIni; })
    .map(function (a) { return a.id; });
  siap.forEach(function (id) {
    const gagal = Object.create(null);
    let lanjut = true;
    while (lanjut && Date.now() - mulai < ARSIP.WAKTU_MS) lanjut = dalamLock_(function () { return hapusPotongan_(id, gagal); });
  });
}

/**
 * Satu kelompok kecil di dalam lock, sehingga pembatalan atau perubahan data tidak bisa
 * menyelip di antara pemeriksaan dan penghapusan. Mengembalikan true bila masih ada sisa.
 */
function hapusPotongan_(arsipId, gagal) {
  dbReset_();
  const arsip = dbCari_('ArsipMedia', arsipId);
  if (!arsip || arsip.status !== ARSIP.DIKONFIRMASI || arsip.hapus_setelah.substring(0, 10) > hariIni_()) return false;
  const semua = dbLihat_('ArsipItem').filter(function (i) { return i.arsip_id === arsipId; });
  const sisa = semua.filter(function (i) { return !i.hasil && !gagal[i.id]; }).slice(0, ARSIP.POTONG_HAPUS);
  if (sisa.length) {
    const bahan = bahanArsip_();
    const foto = petaId_(dbSemua_('Foto', { termasukDihapus: true }));
    const ubahItem = {};
    const ubahFoto = {};
    const waktu = sekarang_();
    sisa.forEach(function (i) {
      const f = foto[i.foto_id];
      if (!f) { ubahItem[i.id] = { hasil: ARSIP.HILANG }; return; }
      if (!nilaiArsip_(f, bahan)) { ubahItem[i.id] = { hasil: ARSIP.DIPERTAHANKAN }; return; }
      try {
        hapusPermanen_(f.berkas_id);
        hapusPermanen_(f.kecil_id);
        ubahItem[i.id] = { hasil: ARSIP.DIHAPUS };
        ubahFoto[f.id] = { diarsipkan_pada: waktu };
      } catch (e) {
        gagal[i.id] = true; // dicoba lagi pada pemicu berikutnya
        console.warn('Media belum terhapus: ' + e.message);
      }
    });
    dbUbah_('ArsipItem', ubahItem, 'sistem');
    dbUbah_('Foto', ubahFoto, 'sistem');
    selesaiUbah_(['foto', 'arsip']);
    return true;
  }
  if (semua.some(function (i) { return !i.hasil; })) return false;
  bersihkanLog_(arsip);
  const hitung = function (h) { return semua.filter(function (i) { return i.hasil === h; }).length; };
  const ubah = {};
  ubah[arsipId] = { status: ARSIP.SELESAI, selesai_pada: sekarang_(), dihapus: hitung(ARSIP.DIHAPUS), dipertahankan: hitung(ARSIP.DIPERTAHANKAN) };
  dbUbah_('ArsipMedia', ubah, 'sistem');
  catatAudit_('sistem', 'hapus_arsip', 'ArsipMedia', arsipId);
  selesaiUbah_(['arsip']);
  return false;
}

/**
 * Buang baris dari sebuah sheet tanpa mengubah urutan sisanya, dalam satu kali tulis agar
 * tidak ada keadaan setengah jadi. Baris yang diketik tangan tanpa id ikut dipertahankan.
 */
function pangkasSheet_(nama, buang) {
  delete TABEL_MEMO_[nama];
  const t = tabel_(nama);
  const iId = t.kepala.indexOf('id');
  const isi = t.nilai.slice(1);
  const simpan = isi.filter(function (r) {
    if (r[iId] === '') return r.some(function (v) { return v !== ''; });
    return !buang(t.peta[String(r[iId])]);
  });
  const dibuang = isi.length - simpan.length;
  if (!dibuang) return 0;
  const kosong = t.kepala.map(function () { return ''; });
  const baru = simpan.map(function (r) { return r.map(amankanSel_); });
  while (baru.length < isi.length) baru.push(kosong);
  t.lembar.getRange(2, 1, baru.length, t.kepala.length).setValues(baru);
  delete TABEL_MEMO_[nama];
  return dibuang;
}

/** Hanya log yang sudah ikut diunduh pada daftar ini. */
function bersihkanLog_(arsip) {
  const sebelum = arsip.log_sebelum.substring(0, 10);
  if (!sebelum) return;
  ['LogWA', 'LogAudit'].forEach(function (sheet) {
    pangkasSheet_(sheet, function (b) { return !!b && logLama_(sheet, b, sebelum); });
  });
}

/* ---------- Rute Admin: arsip media ---------- */

function arsipWajib_(id) {
  const a = dbCari_('ArsipMedia', String(id || ''));
  if (!a) throw new GalatApp('Daftar arsip tidak ditemukan. Muat ulang halaman.', 'TIDAK_ADA');
  return a;
}

function bentukArsip_(a, nama) {
  return {
    id: a.id, periode: a.periode, status: a.status, jumlah: a.jumlah, ukuran: a.ukuran, dibuat: a.dibuat_pada,
    logSebelum: a.log_sebelum.substring(0, 10), logWa: a.log_wa || 0, logAudit: a.log_audit || 0,
    diunduh: a.diunduh_pada, dikonfirmasi: a.dikonfirmasi_pada, hapusSetelah: a.hapus_setelah.substring(0, 10),
    selesai: a.selesai_pada, dihapus: a.dihapus || 0, dipertahankan: a.dipertahankan || 0,
    oleh: nama[a.dikonfirmasi_oleh] || nama[a.diunduh_oleh] || ''
  };
}

function apiArsipData_() {
  const nama = namaPengisi_();
  const item = dbLihat_('ArsipItem');
  const semua = dbLihat_('ArsipMedia').slice().reverse();
  const aktif = semua.filter(function (a) { return [ARSIP.MENUNGGU, ARSIP.DIUNDUH, ARSIP.DIKONFIRMASI].indexOf(a.status) !== -1; })
    .map(function (a) {
      const per = {};
      item.forEach(function (i) {
        if (i.arsip_id !== a.id) return;
        const p = per[i.jenis] = per[i.jenis] || { jenis: i.jenis, jumlah: 0, ukuran: 0 };
        p.jumlah++;
        p.ukuran += i.ukuran || 0;
      });
      return Object.assign(bentukArsip_(a, nama), { rincian: Object.keys(per).sort().map(function (k) { return per[k]; }) });
    });
  const cadangan = daftarCadangan_();
  return {
    hariIni: hariIni_(), jedaHari: ARSIP.JEDA_HARI, umurHari: ARSIP.UMUR_HARI,
    aktif: aktif,
    riwayat: semua.filter(function (a) { return a.status === ARSIP.SELESAI; }).slice(0, 24).map(function (a) { return bentukArsip_(a, nama); }),
    cadangan: { jumlah: cadangan.length, terakhir: cadangan.length ? cadangan[cadangan.length - 1].waktu : '', maks: ARSIP.SIMPAN_CADANGAN },
    pemicu: pemicuAda_('tugasHarian') && pemicuAda_('tugasBulanan'),
    bulanAwal: bulanAwalTa_()
  };
}

/** Daftar berkas yang harus diunduh untuk satu arsip. */
function apiArsipRincian_(konteks, data) {
  const a = arsipWajib_(data.id);
  if (a.status === ARSIP.SELESAI || a.status === ARSIP.DIGANTI) throw new GalatApp('Daftar ini sudah tidak bisa diunduh.', 'DITOLAK');
  const foto = petaId_(dbSemua_('Foto', { termasukDihapus: true }));
  return {
    arsip: bentukArsip_(a, namaPengisi_()),
    lembar: LEMBAR_SALINAN_,
    item: dbLihat_('ArsipItem').filter(function (i) { return i.arsip_id === a.id; }).map(function (i) {
      return { id: i.id, fotoId: i.foto_id, jenis: i.jenis, label: i.label, tanggal: i.tanggal.substring(0, 10), ukuran: i.ukuran, ada: !!foto[i.foto_id] && !foto[i.foto_id].diarsipkan_pada };
    })
  };
}

/** Media yang sedang dipakai dan dipertahankan, agar bisa disimpan juga di PC pondok. */
function apiMediaAktif_() {
  const bahan = bahanArsip_();
  const berkas = [];
  const tambah = function (fotoId, jenis, label) { if (fotoId) berkas.push({ fotoId: fotoId, jenis: jenis, label: label }); };
  const sudah = petaId_(dbLihat_('Foto').filter(function (f) { return !f.diarsipkan_pada; }));
  dbLihat_('Santri').forEach(function (s) {
    if ((s.status === 'Aktif' || bahan.pegawaiAktifPerSantri[s.id]) && sudah[s.foto_id]) tambah(s.foto_id, 'Foto santri', s.nama);
  });
  dbLihat_('Pegawai').forEach(function (p) { if (p.status === 'Aktif' && !p.santri_id && sudah[p.foto_id]) tambah(p.foto_id, 'Foto pegawai', p.nama); });
  // Media landing dan struktur yang tampil.
  Object.keys(sudah).forEach(function (id) {
    const f = sudah[id];
    if (['Santri', 'Pegawai', 'LaporanKegiatan', 'Pembayaran'].indexOf(f.milik) === -1) tambah(id, 'Media publik', f.milik);
  });
  return { item: berkas };
}

/** Beberapa berkas sekaligus untuk disusun menjadi ZIP di browser. Hanya Admin. */
function apiMediaUnduh_(konteks, data) {
  const diminta = Array.isArray(data.daftar) ? data.daftar.slice(0, ARSIP.MAKS_AMBIL).map(String) : [];
  const peta = petaFoto_();
  const berkas = {};
  const hilang = [];
  let panjang = 0;
  diminta.forEach(function (id) {
    if (panjang >= ARSIP.MAKS_AMBIL_KARAKTER) return; // sisanya diminta lagi
    const f = Object.prototype.hasOwnProperty.call(peta, id) ? peta[id] : null;
    const lama = f ? null : dbSemua_('Foto', { termasukDihapus: true }).filter(function (x) { return x.id === id; })[0];
    const berkasId = f ? f[0] : lama && lama.berkas_id;
    try {
      if (!berkasId || (f && f[4])) throw new Error('tidak ada');
      berkas[id] = Utilities.base64Encode(DriveApp.getFileById(berkasId).getBlob().getBytes());
      panjang += berkas[id].length;
    } catch (e) {
      hilang.push(id);
    }
  });
  return { berkas: berkas, hilang: hilang };
}

/** Salinan data per halaman, dengan nama sebagai ganti kode rujukan agar mudah dibaca di Excel. */
function apiArsipSalinan_(konteks, data) {
  const a = arsipWajib_(data.id);
  const nama = String(data.lembar || '');
  const log = nama === 'LogWA' || nama === 'LogAudit';
  if (!log && LEMBAR_SALINAN_.indexOf(nama) === -1) throw new GalatApp('Permintaan tidak valid.', 'TIDAK_VALID');
  const halaman = Math.max(0, Math.floor(Number(data.halaman) || 0));
  const t = kepala_(nama);
  const jumlah = Math.max(0, t.lembar.getLastRow() - 1);
  const awal = halaman * ARSIP.BARIS_HALAMAN;
  const potongan = bacaPotongan_(nama, t, awal + 2, Math.max(0, Math.min(ARSIP.BARIS_HALAMAN, jumlah - awal)));
  const rujukan = {
    santri_id: 'Santri', wali_id: 'Wali', pegawai_id: 'Pegawai', ustadz_id: 'Pegawai', pengajar_id: 'Pegawai', penulis_id: 'Pegawai',
    halaqah_id: 'Halaqah', kelas_id: 'KelasKitab', asrama_id: 'Asrama', jenis_id: nama === 'Tagihan' ? 'JenisTagihan' : 'JenisPelanggaran'
  };
  const peta = {};
  let pengisi = null;
  const kolom = kolomSkema_(nama).map(function (k) { return k.nama; });
  const sebelum = a.log_sebelum.substring(0, 10);
  const baris = potongan.baris
    .filter(function (b) { return !log || logLama_(nama, b, sebelum); })
    .map(function (b) {
      return kolom.map(function (k) {
        const v = b[k];
        if (v === null || v === undefined) return '';
        if (v && rujukan[k]) {
          peta[rujukan[k]] = peta[rujukan[k]] || namaSemua_(rujukan[k]);
          return peta[rujukan[k]][v] || v;
        }
        if (v && /^(dibuat_oleh|diubah_oleh|dikonfirmasi_oleh|akun_id)$/.test(k)) {
          pengisi = pengisi || namaPengisi_();
          return pengisi[v] || v;
        }
        return v;
      });
    });
  return {
    kolom: kolom.map(function (k) { return k.replace(/_id$/, '').replace(/_/g, ' '); }),
    baris: baris, lanjut: awal + ARSIP.BARIS_HALAMAN < jumlah
  };
}

function apiArsipDiunduh_(konteks, data) {
  const a = arsipWajib_(data.id);
  if (a.status !== ARSIP.MENUNGGU && a.status !== ARSIP.DIUNDUH) throw new GalatApp('Status daftar sudah berubah. Muat ulang halaman.', 'DITOLAK');
  const item = dbLihat_('ArsipItem').filter(function (i) { return i.arsip_id === a.id; });
  const hilang = {};
  (Array.isArray(data.hilang) ? data.hilang : []).forEach(function (id) { hilang[String(id)] = true; });
  const jumlahHilang = item.filter(function (i) { return hilang[i.id]; }).length;
  if (Number(data.jumlah) + jumlahHilang !== item.length) {
    throw new GalatApp('Unduhan belum lengkap. Ulangi Unduh Arsip Bulanan.', 'DITOLAK');
  }
  const ubah = {};
  ubah[a.id] = { status: ARSIP.DIUNDUH, diunduh_pada: sekarang_(), diunduh_oleh: konteks.sesi.akunId };
  dbUbah_('ArsipMedia', ubah, konteks.sesi.akunId);
  catatAudit_(konteks.sesi.akunId, 'unduh_arsip', 'ArsipMedia', a.id, jumlahHilang ? jumlahHilang + ' berkas tidak ditemukan' : '');
  selesaiUbah_(['arsip']);
  return true;
}

function apiArsipKonfirmasi_(konteks, data) {
  const a = arsipWajib_(data.id);
  if (a.status !== ARSIP.DIUNDUH) throw new GalatApp('Unduh arsip lebih dulu, lalu periksa berkasnya di PC pondok.', 'DITOLAK');
  if (data.paham !== true) throw galatIsian_('paham', 'Centang pernyataan bahwa berkas sudah diperiksa.');
  const ubah = {};
  ubah[a.id] = {
    status: ARSIP.DIKONFIRMASI, dikonfirmasi_pada: sekarang_(), dikonfirmasi_oleh: konteks.sesi.akunId,
    hapus_setelah: geserHari_(hariIni_(), ARSIP.JEDA_HARI)
  };
  dbUbah_('ArsipMedia', ubah, konteks.sesi.akunId);
  catatAudit_(konteks.sesi.akunId, 'konfirmasi_arsip', 'ArsipMedia', a.id);
  selesaiUbah_(['arsip']);
  return { hapusSetelah: ubah[a.id].hapus_setelah };
}

function apiArsipBatal_(konteks, data) {
  const a = arsipWajib_(data.id);
  if (a.status !== ARSIP.DIKONFIRMASI) throw new GalatApp('Status daftar sudah berubah. Muat ulang halaman.', 'DITOLAK');
  if (dbLihat_('ArsipItem').some(function (i) { return i.arsip_id === a.id && i.hasil === ARSIP.DIHAPUS; })) {
    throw new GalatApp('Penghapusan sudah berjalan, konfirmasi tidak bisa dibatalkan.', 'DITOLAK');
  }
  const ubah = {};
  ubah[a.id] = { status: ARSIP.DIUNDUH, dikonfirmasi_pada: '', dikonfirmasi_oleh: '', hapus_setelah: '' };
  dbUbah_('ArsipMedia', ubah, konteks.sesi.akunId);
  catatAudit_(konteks.sesi.akunId, 'batal_konfirmasi_arsip', 'ArsipMedia', a.id);
  selesaiUbah_(['arsip']);
  return true;
}

/* ---------- Arsip per tahun ajaran ---------- */

const LANGKAH_TA_ = Object.freeze([
  { kode: 'hafalan', label: 'Setoran hafalan' }, { kode: 'taklim', label: 'Absen taklim' }, { kode: 'asrama', label: 'Kegiatan dan absen asrama' },
  { kode: 'pelanggaran', label: 'Pelanggaran' }, { kode: 'keuangan', label: 'Tagihan lunas dan pembayarannya' }
]);

/**
 * Baris yang dipindah untuk satu langkah, dipilih menurut tanggal kegiatan dalam [dari, sebelum).
 * Hasil: [{ sheet, ids }]. Yang belum selesai (menunggu konfirmasi, belum lunas) tetap aktif.
 */
function pilihanTahun_(langkah, dari, sebelum) {
  const dalam = function (t) { const x = String(t).substring(0, 10); return x >= dari && x < sebelum; };
  const semua = function (sheet) { return dbSemua_(sheet, { termasukDihapus: true }); };
  const ids = function (daftar) { return daftar.map(function (b) { return b.id; }); };
  const satu = function (sheet, saring) { return [{ sheet: sheet, ids: ids(semua(sheet).filter(saring)) }]; };
  const denganAbsen = function (induk, sumber) {
    const daftar = semua(induk).filter(function (b) { return dalam(b.tanggal); });
    const peta = petaId_(daftar);
    return [
      { sheet: 'Absen', ids: ids(semua('Absen').filter(function (a) { return a.sumber === sumber && !!peta[a.sesi_id]; })) },
      { sheet: induk, ids: ids(daftar) }
    ];
  };
  if (langkah === 'hafalan') return satu('SetoranHafalan', function (b) { return dalam(b.tanggal); });
  if (langkah === 'taklim') return denganAbsen('SesiTaklim', 'taklim');
  if (langkah === 'asrama') return denganAbsen('LaporanKegiatan', 'asrama');
  if (langkah === 'pelanggaran') {
    return satu('Pelanggaran', function (p) { return dalam(p.tanggal) && (p.status_konfirmasi !== KESANTRIAN.MENUNGGU || !!p.dihapus_pada); });
  }
  const bayar = Object.create(null);
  semua('Pembayaran').forEach(function (p) { (bayar[p.tagihan_id] = bayar[p.tagihan_id] || []).push(p); });
  const tagihan = semua('Tagihan').filter(function (t) {
    if (!dalam(t.jatuh_tempo)) return false;
    if (t.dihapus_pada) return true;
    return t.status === KEUANGAN.LUNAS && (bayar[t.id] || []).every(function (p) { return !!p.dihapus_pada || p.tanggal.substring(0, 10) < sebelum; });
  });
  const dipilih = petaId_(tagihan);
  return [
    { sheet: 'Pembayaran', ids: ids(semua('Pembayaran').filter(function (p) { return !!dipilih[p.tagihan_id]; })) },
    { sheet: 'Tagihan', ids: ids(tagihan) }
  ];
}

/** Tahun ajaran yang sudah berakhir dan masih punya data di database aktif. */
function ringkasTahun_() {
  const bulan = bulanAwalTa_();
  const ini = tahunAjaran_(hariIni_(), bulan);
  let terlama = ini;
  [['SetoranHafalan', 'tanggal'], ['SesiTaklim', 'tanggal'], ['LaporanKegiatan', 'tanggal'], ['Pelanggaran', 'tanggal'], ['Tagihan', 'jatuh_tempo']]
    .forEach(function (x) {
      tabel_(x[0]).baris.forEach(function (b) {
        if (/^20\d\d-\d\d/.test(b[x[1]])) terlama = Math.min(terlama, tahunAjaran_(b[x[1]], bulan));
      });
    });
  const daftar = [];
  for (let tahun = terlama; tahun < ini; tahun++) {
    const rincian = LANGKAH_TA_.map(function (l) {
      const jumlah = pilihanTahun_(l.kode, awalTa_(tahun, bulan), awalTa_(tahun + 1, bulan)).reduce(function (n, p) { return n + p.ids.length; }, 0);
      return { kode: l.kode, label: l.label, jumlah: jumlah };
    });
    const jumlah = rincian.reduce(function (n, r) { return n + r.jumlah; }, 0);
    if (jumlah) daftar.push({ tahun: tahun, label: labelTa_(tahun, bulan), jumlah: jumlah, rincian: rincian });
  }
  return { bulanAwal: bulan, berjalan: labelTa_(ini, bulan), daftar: daftar };
}

function apiArsipTahunData_() {
  const kunci = ['ta', versi_('akademik'), versi_('kesantrian'), versi_('keuangan'), versi_('pengaturan'), versi_('arsip'), hariIni_()].join('_');
  return denganCache_(kunci, 600, ringkasTahun_);
}

function daftarArsipTahun_() {
  try {
    return JSON.parse(prop_(PROP.ARSIP_TAHUN) || '{}');
  } catch (e) {
    return {};
  }
}

/** Spreadsheet arsip satu tahun ajaran, dibuat saat pertama dipakai bersama salinan data induknya. */
function spreadsheetArsip_(tahun, bulan) {
  const daftar = daftarArsipTahun_();
  if (daftar[tahun]) return SpreadsheetApp.openById(daftar[tahun]);
  const ss = SpreadsheetApp.create('Arsip ' + labelTa_(tahun, bulan).replace('/', '-') + ' - ' + namaUnit_());
  DriveApp.getFileById(ss.getId()).moveTo(DriveApp.getFolderById(propWajib_(PROP.FOLDER_UTAMA)));
  ss.setSpreadsheetTimeZone(APP.ZONA);
  ['Santri', 'Pegawai', 'Halaqah', 'KelasKitab', 'Asrama', 'JenisPelanggaran', 'JenisTagihan'].forEach(function (nama) {
    salinKeArsip_(ss, nama, dbSemua_(nama, { termasukDihapus: true }).map(function (b) { return b.id; }));
  });
  daftar[tahun] = ss.getId();
  PropertiesService.getScriptProperties().setProperty(PROP.ARSIP_TAHUN, JSON.stringify(daftar));
  return ss;
}

/** Salin baris ke arsip. Aman diulang: id yang sudah ada tidak disalin dua kali. */
function salinKeArsip_(ss, nama, ids) {
  const t = tabel_(nama);
  let lembar = ss.getSheetByName(nama);
  if (!lembar) {
    lembar = ss.insertSheet(nama);
    if (t.kepala.length > lembar.getMaxColumns()) lembar.insertColumnsAfter(lembar.getMaxColumns(), t.kepala.length - lembar.getMaxColumns());
    lembar.getRange(1, 1, lembar.getMaxRows(), t.kepala.length).setNumberFormat('@');
    lembar.getRange(1, 1, 1, t.kepala.length).setValues([t.kepala]).setFontWeight('bold');
    lembar.setFrozenRows(1);
    ss.getSheets().forEach(function (l) { if (/^(Sheet1|Lembar1)$/.test(l.getName()) && l.getLastRow() === 0) ss.deleteSheet(l); });
  }
  const kepala = lembar.getRange(1, 1, 1, lembar.getLastColumn()).getValues()[0].map(String);
  const iId = kepala.indexOf('id');
  const bacaId = function () {
    const akhir = lembar.getLastRow();
    const peta = Object.create(null);
    if (akhir > 1) lembar.getRange(2, iId + 1, akhir - 1, 1).getValues().forEach(function (r) { peta[String(r[0])] = true; });
    return peta;
  };
  const ada = bacaId();
  const baru = ids.filter(function (id) { return !ada[id]; }).map(function (id) {
    const baris = t.nilai[t.posisi[id]];
    return kepala.map(function (k) { const j = t.kepala.indexOf(k); return j === -1 ? '' : amankanSel_(baris[j]); });
  });
  if (baru.length) {
    const mulai = lembar.getLastRow() + 1;
    siapkanRuang_(lembar, mulai + baru.length - 1, kepala.length);
    lembar.getRange(mulai, 1, baru.length, kepala.length).setValues(baru);
    SpreadsheetApp.flush();
  }
  const sesudah = bacaId();
  if (ids.some(function (id) { return !sesudah[id]; })) throw new GalatApp('Salinan arsip belum lengkap. Tidak ada data yang dipindah; coba lagi.', 'GAGAL', true);
}

/**
 * Memindahkan satu kelompok data per panggilan agar tidak melewati batas waktu Apps Script.
 * Baris disalin dan diperiksa dulu, baru dibuang dari database aktif.
 */
function apiArsipTahunPindah_(konteks, data) {
  const bulan = bulanAwalTa_();
  const tahun = bulat_(data, 'tahun', 'Tahun ajaran', 2000, 2100);
  if (tahun === '' || tahun >= tahunAjaran_(hariIni_(), bulan)) throw galatIsian_('tahun', 'Hanya tahun ajaran yang sudah berakhir yang bisa diarsipkan.');
  if (data.paham !== true) throw galatIsian_('paham', 'Centang persetujuan lebih dulu.');
  const dari = awalTa_(tahun, bulan);
  const sebelum = awalTa_(tahun + 1, bulan);
  let langkah = null;
  let pilihan = null;
  LANGKAH_TA_.some(function (l) {
    const p = pilihanTahun_(l.kode, dari, sebelum);
    if (!p.some(function (x) { return x.ids.length; })) return false;
    langkah = l;
    pilihan = p;
    return true;
  });
  if (!langkah) return { selesai: true, label: '', dipindah: 0 };
  cadangkan_();
  const ss = spreadsheetArsip_(tahun, bulan);
  pilihan.forEach(function (p) { if (p.ids.length) salinKeArsip_(ss, p.sheet, p.ids); });
  let dipindah = 0;
  pilihan.forEach(function (p) {
    if (!p.ids.length) return;
    const peta = Object.create(null);
    p.ids.forEach(function (id) { peta[id] = true; });
    dipindah += pangkasSheet_(p.sheet, function (b) { return !!b && !!peta[b.id]; });
  });
  catatAudit_(konteks.sesi.akunId, 'arsip_tahun_ajaran', 'ArsipMedia', String(tahun), langkah.label + ': ' + dipindah + ' baris');
  selesaiUbah_(['akademik', 'kesantrian', 'keuangan', 'arsip']);
  return { selesai: false, label: langkah.label, dipindah: dipindah };
}

function apiArsipAtur_(konteks, data) {
  const bulan = bulat_(data, 'bulanAwal', 'Bulan awal tahun ajaran', 1, 12);
  if (bulan === '') throw galatIsian_('bulanAwal', 'Pilih bulan awal tahun ajaran.');
  pengaturanTulis_({ tahun_ajaran_bulan: String(bulan) }, konteks.sesi.akunId);
  catatAudit_(konteks.sesi.akunId, 'atur_tahun_ajaran', 'Pengaturan', '');
  selesaiUbah_(['pengaturan', 'arsip']);
  return { bulanAwal: bulan };
}
