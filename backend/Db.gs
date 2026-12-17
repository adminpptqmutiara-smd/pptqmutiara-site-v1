/**
 * Akses data Sheets: baca sekali per eksekusi, tulis per blok.
 * Semua fungsi tulis HARUS dipanggil di dalam dalamLock_ (router melakukannya untuk rute tulis).
 */
let SS_MEMO_ = null;
let TABEL_MEMO_ = {};

function dbReset_() {
  SS_MEMO_ = null;
  TABEL_MEMO_ = {};
}

function ss_() {
  if (!SS_MEMO_) SS_MEMO_ = SpreadsheetApp.openById(propWajib_(PROP.SPREADSHEET));
  return SS_MEMO_;
}

function lembar_(nama) {
  const lembar = ss_().getSheetByName(nama);
  if (!lembar) throw new GalatApp('Server belum disiapkan dengan lengkap. Jalankan fungsi setup lagi.', 'BELUM_SETUP');
  return lembar;
}

function dariSel_(nilai, tipe) {
  if (Object.prototype.toString.call(nilai) === '[object Date]') {
    return Utilities.formatDate(nilai, APP.ZONA, "yyyy-MM-dd'T'HH:mm:ssXXX");
  }
  if (tipe === 'n') return nilai === '' ? null : Number(nilai);
  if (tipe === 'b') return nilai === true || String(nilai).toUpperCase() === 'YA';
  return String(nilai);
}

/** Sheet beserta baris judulnya. Cukup untuk menambah data tanpa membaca seluruh isi. */
function kepala_(nama) {
  if (TABEL_MEMO_[nama]) return TABEL_MEMO_[nama];
  const lembar = lembar_(nama);
  const kepala = lembar.getRange(1, 1, 1, Math.max(lembar.getLastColumn(), 1)).getValues()[0].map(String);
  periksaStruktur_(nama, kepala);
  return { lembar: lembar, kepala: kepala };
}

function periksaStruktur_(nama, kepala) {
  kolomSkema_(nama).forEach(function (k) {
    if (kepala.indexOf(k.nama) === -1) {
      throw new GalatApp('Struktur database belum lengkap. Jalankan fungsi setup lagi.', 'BELUM_SETUP');
    }
  });
}

/**
 * Tabel atau potongannya. nilai[i] adalah baris sheet ke-(barisAwal + i);
 * mulai adalah indeks baris data pertama di dalam nilai.
 */
function susunTabel_(nama, lembar, kepala, nilai, barisAwal, mulai) {
  const tipe = {};
  kolomSkema_(nama).forEach(function (k) { tipe[k.nama] = k.tipe; });
  const iId = kepala.indexOf('id');
  const baris = [];
  const posisi = {};
  const peta = Object.create(null);
  for (let i = mulai; i < nilai.length; i++) {
    if (nilai[i][iId] === '') continue;
    const objek = {};
    kepala.forEach(function (k, j) { if (tipe[k]) objek[k] = dariSel_(nilai[i][j], tipe[k]); });
    posisi[objek.id] = i;
    peta[objek.id] = objek;
    baris.push(objek);
  }
  return { lembar: lembar, kepala: kepala, nilai: nilai, barisAwal: barisAwal, baris: baris, posisi: posisi, peta: peta };
}

function tabel_(nama) {
  if (TABEL_MEMO_[nama]) return TABEL_MEMO_[nama];
  const lembar = lembar_(nama);
  const nilai = lembar.getDataRange().getValues();
  const kepala = nilai[0].map(String);
  periksaStruktur_(nama, kepala);
  TABEL_MEMO_[nama] = susunTabel_(nama, lembar, kepala, nilai, 1, 1);
  return TABEL_MEMO_[nama];
}

/** Isi satu kolom dari baris 2 sampai akhir, sebagai teks. */
function kolomData_(t, kolom) {
  const akhir = t.lembar.getLastRow();
  if (akhir < 2) return [];
  return t.lembar.getRange(2, t.kepala.indexOf(kolom) + 1, akhir - 1, 1).getValues()
    .map(function (r) { return dariSel_(r[0], 't'); });
}

function bacaPotongan_(nama, t, barisAwal, jumlah) {
  const nilai = jumlah > 0 ? t.lembar.getRange(barisAwal, 1, jumlah, t.kepala.length).getValues() : [];
  return susunTabel_(nama, t.lembar, t.kepala, nilai, barisAwal, 0);
}

/**
 * Bagian sheet besar sejak tanggal tertentu: dari baris pertama yang dibuat pada atau
 * setelah tanggal itu sampai akhir. Selalu memuat semua baris yang diminta, walau
 * urutan sheet diubah tangan. Hanya benar untuk data yang tanggal kegiatannya tidak
 * melewati tanggal dibuat.
 */
function potonganSejak_(nama, tanggal) {
  if (TABEL_MEMO_[nama]) return TABEL_MEMO_[nama];
  const t = kepala_(nama);
  const dibuat = kolomData_(t, 'dibuat_pada');
  let awal = 0;
  // Baris tanpa waktu buat (diketik tangan) ikut dibaca.
  while (awal < dibuat.length && dibuat[awal] !== '' && dibuat[awal] < tanggal) awal++;
  return bacaPotongan_(nama, t, awal + 2, dibuat.length - awal);
}

/** Satu baris menurut id, tanpa membaca baris lain. */
function potonganId_(nama, id) {
  if (TABEL_MEMO_[nama]) return TABEL_MEMO_[nama];
  const t = kepala_(nama);
  const i = id ? kolomData_(t, 'id').indexOf(id) : -1;
  return bacaPotongan_(nama, t, i + 2, i === -1 ? 0 : 1);
}

/** Salinan baris aktif dari sebuah potongan, atau null. */
function barisPotongan_(potongan, id) {
  const temu = potongan.peta[id];
  return temu && !temu.dihapus_pada ? Object.assign({}, temu) : null;
}

/** Baris aktif yang dibuat sejak tanggal tertentu (lihat potonganSejak_). */
function dbSejak_(nama, tanggal) {
  return potonganSejak_(nama, tanggal).baris
    .filter(function (b) { return !b.dihapus_pada; })
    .map(function (b) { return Object.assign({}, b); });
}

/** Semua baris. Baris yang dihapus lunak disembunyikan kecuali diminta. Hasil berupa salinan. */
function dbSemua_(nama, opsi) {
  const semua = tabel_(nama).baris;
  const pilih = opsi && opsi.termasukDihapus ? semua : semua.filter(function (b) { return !b.dihapus_pada; });
  return pilih.map(function (b) { return Object.assign({}, b); });
}

function dbCari_(nama, id) {
  const temu = tabel_(nama).peta[id];
  return temu && !temu.dihapus_pada ? Object.assign({}, temu) : null;
}

/** Baris aktif tanpa disalin, untuk pembacaan berulang. Jangan diubah. */
function dbLihat_(nama) {
  return tabel_(nama).baris.filter(function (b) { return !b.dihapus_pada; });
}

function periksaKolom_(nama, objek) {
  const dikenal = kolomSkema_(nama).map(function (k) { return k.nama; });
  Object.keys(objek).forEach(function (k) {
    if (dikenal.indexOf(k) === -1) throw new Error('Kolom "' + k + '" tidak ada di sheet ' + nama);
  });
}

function siapkanRuang_(lembar, barisAkhir, jumlahKolom) {
  const maks = lembar.getMaxRows();
  if (barisAkhir <= maks) return;
  const tambah = Math.max(barisAkhir - maks, 500);
  lembar.insertRowsAfter(maks, tambah);
  lembar.getRange(maks + 1, 1, tambah, jumlahKolom).setNumberFormat('@');
}

/** Tambah banyak baris dengan satu kali tulis. */
function dbTambah_(nama, daftar, aktor) {
  if (!daftar.length) return [];
  const t = kepala_(nama);
  const waktu = sekarang_();
  const jadi = daftar.map(function (data) {
    periksaKolom_(nama, data);
    return Object.assign({}, data, {
      id: data.id || idBaru_(), dibuat_oleh: aktor, dibuat_pada: waktu,
      diubah_oleh: '', diubah_pada: '', dihapus_pada: ''
    });
  });
  const isi = jadi.map(function (o) {
    return t.kepala.map(function (k) { return amankanSel_(o[k]); });
  });
  const mulai = t.lembar.getLastRow() + 1;
  siapkanRuang_(t.lembar, mulai + isi.length - 1, t.kepala.length);
  t.lembar.getRange(mulai, 1, isi.length, t.kepala.length).setValues(isi);
  delete TABEL_MEMO_[nama];
  return jadi;
}

/** Ubah banyak baris: { id: { kolom: nilai } }. Ditulis sebagai satu blok. */
function dbUbah_(nama, perubahan, aktor, opsi) {
  const ids = Object.keys(perubahan);
  if (!ids.length) return 0;
  const t = (opsi && opsi.potongan) || tabel_(nama);
  const waktu = sekarang_();
  let awal = Infinity;
  let akhir = -1;
  ids.forEach(function (id) {
    if (!Object.prototype.hasOwnProperty.call(t.posisi, id)) throw new GalatApp('Data tidak ditemukan.', 'TIDAK_ADA');
    const ubah = perubahan[id];
    periksaKolom_(nama, ubah);
    ['id', 'dibuat_oleh', 'dibuat_pada'].forEach(function (k) {
      if (Object.prototype.hasOwnProperty.call(ubah, k)) throw new Error('Kolom ' + k + ' tidak boleh diubah');
    });
    const i = t.posisi[id];
    const isi = Object.assign({}, ubah, { diubah_oleh: aktor, diubah_pada: waktu });
    Object.keys(isi).forEach(function (k) { t.nilai[i][t.kepala.indexOf(k)] = isi[k]; });
    awal = Math.min(awal, i);
    akhir = Math.max(akhir, i);
  });
  // Seluruh sel pada blok dinetralkan lagi: nilai yang dibaca dari Sheet sudah kehilangan apostrofnya.
  const blok = t.nilai.slice(awal, akhir + 1).map(function (r) { return r.map(amankanSel_); });
  t.lembar.getRange(t.barisAwal + awal, 1, blok.length, t.kepala.length).setValues(blok);
  delete TABEL_MEMO_[nama];
  return ids.length;
}

/** Data tidak pernah dihapus permanen, hanya disembunyikan. */
function dbHapusLunak_(nama, ids, aktor, opsi) {
  const waktu = sekarang_();
  const perubahan = {};
  ids.forEach(function (id) { perubahan[id] = { dihapus_pada: waktu }; });
  return dbUbah_(nama, perubahan, aktor, opsi);
}
