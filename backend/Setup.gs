/**
 * Penyiapan lingkungan. Jalankan dari editor Apps Script:
 *   setupPutra  di akun Google unit putra
 *   setupPutri  di akun Google unit putri
 *   setupSupreme di akun Google untuk Mudir dan Taklim gabungan (server ketiga)
 * Aman dijalankan ulang: yang sudah ada tidak dibuat dua kali dan data tidak dihapus.
 */
function setupPutra() { setup_('putra'); }
function setupPutri() { setup_('putri'); }
function setupSupreme() { setup_('supreme'); }

function setup_(unit) {
  return dalamLock_(function () {
    dbReset_();
    const props = PropertiesService.getScriptProperties();
    const unitLama = props.getProperty(PROP.UNIT);
    if (unitLama && unitLama !== unit) {
      throw new Error('Proyek ini sudah disiapkan untuk unit ' + unitLama + '. Pakai proyek Apps Script lain untuk unit ' + unit + '.');
    }
    const judul = APP.NAMA + ' - ' + NAMA_UNIT[unit];

    const folderUtama = folderUtama_(props, judul);
    // Supreme tidak punya bukti bayar maupun media landing.
    [[PROP.FOLDER_FOTO, 'Foto'], [PROP.FOLDER_BUKTI, 'Bukti Bayar'], [PROP.FOLDER_PUBLIK, 'Publik'], [PROP.FOLDER_CADANGAN, 'Cadangan']]
      .filter(function (pasang) { return unit !== 'supreme' || pasang[0] === PROP.FOLDER_FOTO || pasang[0] === PROP.FOLDER_CADANGAN; })
      .forEach(function (pasang) { subFolder_(props, folderUtama, pasang[0], pasang[1]); });

    const ss = spreadsheet_(props, folderUtama, judul);
    props.setProperty(PROP.UNIT, unit);
    const sheetBaru = siapkanSheet_(ss, unit);
    siapkanRahasia_(props);
    if (unit === 'supreme') siapkanRahasiaKanal_(props);
    siapkanPengaturan_();
    if (unit === 'putra') siapkanSitus_();
    props.setProperty(PROP.VERSI_SKEMA, String(APP.VERSI_SKEMA));
    // Supreme tidak punya Admin sendiri: akun Mudir dan Taklim dibuat Admin Putra lewat token delegasi.
    if (unit !== 'supreme') {
      buatAdminPertama_();
      hapusPeranKabid_();
    }
    pasangPemicu_();
    selesaiUbah_(['pengaturan', 'akun', 'induk', 'landing', 'foto']);

    Logger.log('Setup selesai untuk unit ' + unit + '.');
    Logger.log('Sheet baru atau diperbarui: ' + (sheetBaru.length ? sheetBaru.join(', ') : 'tidak ada'));
    Logger.log('Database: ' + ss.getUrl());
    Logger.log('Folder: ' + folderUtama.getUrl());
    return { unit: unit, diperbarui: sheetBaru };
  });
}

// Bila ID tersimpan tetapi berkasnya tidak bisa dibuka, setup berhenti.
// Membuat database baru secara diam-diam akan membuat data lama seolah hilang.
function folderUtama_(props, judul) {
  const id = props.getProperty(PROP.FOLDER_UTAMA);
  if (id) return DriveApp.getFolderById(id);
  const folder = DriveApp.createFolder(judul);
  props.setProperty(PROP.FOLDER_UTAMA, folder.getId());
  return folder;
}

function subFolder_(props, induk, kunci, nama) {
  const id = props.getProperty(kunci);
  if (id) return DriveApp.getFolderById(id);
  const folder = induk.createFolder(nama);
  props.setProperty(kunci, folder.getId());
  return folder;
}

function spreadsheet_(props, folder, judul) {
  const id = props.getProperty(PROP.SPREADSHEET);
  if (id) return SpreadsheetApp.openById(id);
  const ss = SpreadsheetApp.create('Database - ' + judul);
  props.setProperty(PROP.SPREADSHEET, ss.getId());
  DriveApp.getFileById(ss.getId()).moveTo(folder);
  ss.setSpreadsheetTimeZone(APP.ZONA);
  return ss;
}

/** Buat sheet yang belum ada dan tambahkan kolom yang kurang di ujung kanan. */
function siapkanSheet_(ss, unit) {
  const berubah = [];
  sheetUnit_(unit).forEach(function (nama) {
    const kolom = kolomSkema_(nama).map(function (k) { return k.nama; });
    let lembar = ss.getSheetByName(nama);
    const baru = !lembar;
    if (baru) lembar = ss.insertSheet(nama);
    const lebar = lembar.getLastColumn();
    const kepala = lebar ? lembar.getRange(1, 1, 1, lebar).getValues()[0].map(String) : [];
    const kurang = kolom.filter(function (k) { return kepala.indexOf(k) === -1; });
    if (!kurang.length) return;
    const total = kepala.length + kurang.length;
    if (total > lembar.getMaxColumns()) lembar.insertColumnsAfter(lembar.getMaxColumns(), total - lembar.getMaxColumns());
    // Format teks mencegah Sheets mengubah nomor WhatsApp, tanggal, dan jam.
    lembar.getRange(1, kepala.length + 1, lembar.getMaxRows(), kurang.length).setNumberFormat('@');
    lembar.getRange(1, kepala.length + 1, 1, kurang.length).setValues([kurang])
      .setFontWeight('bold').setBackground('#4c1d95').setFontColor('#ffffff');
    lembar.setFrozenRows(1);
    berubah.push(nama);
  });
  ss.getSheets().forEach(function (lembar) {
    const bawaan = /^(Sheet1|Lembar1)$/.test(lembar.getName());
    if (bawaan && lembar.getLastRow() === 0) ss.deleteSheet(lembar);
  });
  return berubah;
}

/** Rahasia dibuat sekali, disimpan di Script Properties, dan tidak pernah dicetak ke log. */
function siapkanRahasia_(props) {
  [PROP.TOKEN_SECRET, PROP.PEPPER].forEach(function (kunci) {
    if (!props.getProperty(kunci)) props.setProperty(kunci, Utilities.getUuid() + Utilities.getUuid());
  });
}

/**
 * Rahasia kanal antar server dibuat di Supreme saja. Nilainya disalin tangan ke Script Properties
 * server putra dan putri, sehingga ketiganya pasti sama dan tidak ada yang tertinggal berbeda.
 */
function siapkanRahasiaKanal_(props) {
  if (!props.getProperty(PROP.RAHASIA_ANTAR)) props.setProperty(PROP.RAHASIA_ANTAR, Utilities.getUuid() + Utilities.getUuid());
}

function siapkanPengaturan_() {
  const ada = pengaturanSemua_();
  const baru = Object.keys(PENGATURAN_AWAL)
    .filter(function (k) { return !Object.prototype.hasOwnProperty.call(ada, k); })
    .map(function (k) { return { kunci: k, nilai: PENGATURAN_AWAL[k] }; });
  dbTambah_('Pengaturan', baru, 'setup');
}

/**
 * Tahap 9C: peran Kabid dihapus, tugas melihatnya pindah ke Mudir di server Supreme.
 * Peran lama dicabut dari data pegawai dan akun. Akun yang hanya punya peran Kabid dinonaktifkan
 * dan semua sesinya dicabut; pegawainya tetap ada dan perannya bisa diatur ulang oleh Admin.
 * Aman dijalankan ulang.
 */
function hapusPeranKabid_() {
  const lama = ['kabid_akademik', 'kabid_kesantrian'];
  const bersih = function (teks) {
    return daftar_(teks).filter(function (p) { return lama.indexOf(p) === -1; }).join(',');
  };
  const adaLama = function (teks) {
    return daftar_(teks).some(function (p) { return lama.indexOf(p) !== -1; });
  };
  const ubahPegawai = {};
  dbSemua_('Pegawai').forEach(function (p) {
    if (adaLama(p.jabatan)) ubahPegawai[p.id] = { jabatan: bersih(p.jabatan) };
  });
  const ubahAkun = {};
  dbSemua_('Akun').forEach(function (a) {
    if (!adaLama(a.peran)) return;
    const sisa = bersih(a.peran);
    ubahAkun[a.id] = sisa ? { peran: sisa } : { peran: '', status: 'Nonaktif', sesi_versi: (a.sesi_versi || 0) + 1 };
  });
  dbUbah_('Pegawai', ubahPegawai, 'setup');
  dbUbah_('Akun', ubahAkun, 'setup');
  const jumlah = Object.keys(ubahPegawai).length + Object.keys(ubahAkun).length;
  if (jumlah) {
    catatAudit_('setup', 'hapus_peran_kabid', 'Akun', '', Object.keys(ubahPegawai).length + ' pegawai, ' + Object.keys(ubahAkun).length + ' akun');
  }
}

/** Jalankan dari editor untuk mengukur lama hash password di server Google. */
function ukurKecepatan() {
  const mulai = Date.now();
  hashPassword_('contoh-password', 'contoh-salt');
  Logger.log('Hash password: ' + (Date.now() - mulai) + ' ms');
}
