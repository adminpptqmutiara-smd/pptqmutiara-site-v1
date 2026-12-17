/** Cache server berlapis dengan pemecahan nilai besar dan pembatalan lewat nomor versi. */
const POTONG_CACHE_ = 30000; // karakter per potongan, aman di bawah batas 100 KB

function cacheAmbil_(kunci) {
  const cache = CacheService.getScriptCache();
  const kepala = cache.get(kunci);
  if (kepala === null) return null;
  if (kepala.indexOf('__potong:') !== 0) return JSON.parse(kepala);
  const jumlah = Number(kepala.slice(9));
  const daftar = [];
  for (let i = 0; i < jumlah; i++) daftar.push(kunci + '#' + i);
  const bagian = cache.getAll(daftar);
  let teks = '';
  for (let i = 0; i < jumlah; i++) {
    if (bagian[daftar[i]] === undefined || bagian[daftar[i]] === null) return null;
    teks += bagian[daftar[i]];
  }
  return JSON.parse(teks);
}

function cacheSimpan_(kunci, nilai, detik) {
  const cache = CacheService.getScriptCache();
  const teks = JSON.stringify(nilai);
  try {
    if (teks.length <= POTONG_CACHE_) {
      cache.put(kunci, teks, detik);
      return;
    }
    const jumlah = Math.ceil(teks.length / POTONG_CACHE_);
    if (jumlah > 30) return; // terlalu besar, tidak di-cache
    const isi = {};
    for (let i = 0; i < jumlah; i++) isi[kunci + '#' + i] = teks.substr(i * POTONG_CACHE_, POTONG_CACHE_);
    cache.putAll(isi, detik);
    cache.put(kunci, '__potong:' + jumlah, detik);
  } catch (e) {
    console.warn('Cache dilewati: ' + e.message); // cache bersifat opsional
  }
}

function versi_(lingkup) {
  const cache = CacheService.getScriptCache();
  const kunci = 'versi_' + lingkup;
  let nilai = cache.get(kunci);
  if (!nilai) {
    nilai = Utilities.getUuid().substring(0, 8);
    cache.put(kunci, nilai, 21600);
  }
  return nilai;
}

function naikkanVersi_(lingkup) {
  CacheService.getScriptCache().put('versi_' + lingkup, Utilities.getUuid().substring(0, 8), 21600);
}

function denganCache_(kunci, detik, bangun) {
  const ada = cacheAmbil_(kunci);
  if (ada !== null) return ada;
  const data = bangun();
  cacheSimpan_(kunci, data, detik);
  return data;
}
