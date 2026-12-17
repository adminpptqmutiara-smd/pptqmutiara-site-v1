/** Kesalahan yang pesannya aman ditampilkan kepada pengguna. */
class GalatApp extends Error {
  constructor(pesan, kode, bisaDiulang) {
    super(pesan);
    this.name = 'GalatApp';
    this.kode = kode || 'GALAT';
    this.bisaDiulang = !!bisaDiulang;
  }
}

function waktuTeks_(tanggal) {
  return Utilities.formatDate(tanggal, APP.ZONA, "yyyy-MM-dd'T'HH:mm:ssXXX");
}

function sekarang_() {
  return waktuTeks_(new Date());
}

function idBaru_() {
  return Utilities.getUuid().replace(/-/g, '').substring(0, 20);
}

/**
 * Netralkan nilai sebelum ditulis ke Sheet.
 * Teks yang diawali tanda formula diberi apostrof supaya tidak pernah dijalankan.
 * Apostrof tidak ikut terbaca kembali oleh getValues().
 */
function amankanSel_(nilai) {
  if (nilai === null || nilai === undefined) return '';
  if (typeof nilai === 'boolean') return nilai ? 'YA' : 'TIDAK';
  // Sel yang diketik manual bisa terbaca sebagai tanggal; simpan kembali dalam format baku.
  if (Object.prototype.toString.call(nilai) === '[object Date]') {
    return Utilities.formatDate(nilai, APP.ZONA, "yyyy-MM-dd'T'HH:mm:ssXXX");
  }
  const teks = String(nilai);
  return /^['=+\-@\t\r]/.test(teks) ? "'" + teks : teks;
}

function dalamLock_(fungsi) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(APP.TUNGGU_LOCK_MS)) {
    throw new GalatApp('Server sedang sibuk. Coba lagi sebentar.', 'SIBUK', true);
  }
  try {
    // Bacaan sebelum kunci didapat bisa sudah usang: permintaan lain mungkin menulis selagi mengantre.
    TABEL_MEMO_ = {};
    return fungsi();
  } finally {
    // Perubahan dipastikan tersimpan sebelum kunci dilepas, juga saat terjadi galat.
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  }
}

/** Tandai data berubah agar cache server dibangun ulang. */
function selesaiUbah_(lingkup) {
  SpreadsheetApp.flush();
  lingkup.forEach(naikkanVersi_);
}
