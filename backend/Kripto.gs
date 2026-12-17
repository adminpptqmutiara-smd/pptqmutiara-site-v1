/**
 * SHA-256, HMAC, dan PBKDF2 (RFC 2898) yang berjalan langsung di V8.
 * Memanggil layanan Utilities ribuan kali terlalu lambat, sehingga dihitung di sini.
 * Hasilnya diuji sama persis dengan pustaka kripto Node.js (tests/backend.test.js).
 */
const SHA_K_ = new Int32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);
const SHA_W_ = new Int32Array(64);

/** Satu putaran kompresi: state (8 kata) diperbarui dengan 16 kata pertama di SHA_W_. */
function shaBlok_(h) {
  const w = SHA_W_;
  for (let i = 16; i < 64; i++) {
    const x = w[i - 15];
    const y = w[i - 2];
    const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
    const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
    w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
  }
  let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], j = h[7];
  for (let i = 0; i < 64; i++) {
    const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
    const t1 = (j + S1 + ((e & f) ^ (~e & g)) + SHA_K_[i] + w[i]) | 0;
    const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
    const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
    j = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
  }
  h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
  h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + j) | 0;
}

function shaAwal_() {
  return new Int32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
}

/** Lanjutkan hash dari state tertentu. "sebelumnya" = jumlah byte yang sudah diproses. */
function shaLanjut_(state, data, sebelumnya) {
  const h = new Int32Array(state);
  const total = data.length + sebelumnya;
  const panjang = ((data.length + 9 + 63) >> 6) << 6;
  const penuh = new Uint8Array(panjang);
  penuh.set(data);
  penuh[data.length] = 0x80;
  const bit = total * 8;
  const tinggi = Math.floor(bit / 4294967296);
  for (let i = 0; i < 4; i++) {
    penuh[panjang - 8 + i] = (tinggi >>> (24 - 8 * i)) & 255;
    penuh[panjang - 4 + i] = (bit >>> (24 - 8 * i)) & 255;
  }
  for (let awal = 0; awal < panjang; awal += 64) {
    for (let i = 0; i < 16; i++) {
      const p = awal + 4 * i;
      SHA_W_[i] = (penuh[p] << 24) | (penuh[p + 1] << 16) | (penuh[p + 2] << 8) | penuh[p + 3];
    }
    shaBlok_(h);
  }
  return h;
}

function kataKeByte_(h) {
  const b = new Uint8Array(32);
  for (let i = 0; i < 8; i++) {
    b[4 * i] = h[i] >>> 24; b[4 * i + 1] = (h[i] >>> 16) & 255; b[4 * i + 2] = (h[i] >>> 8) & 255; b[4 * i + 3] = h[i] & 255;
  }
  return b;
}

function utf8_(teks) {
  const keluar = [];
  for (const huruf of String(teks)) {
    let c = huruf.codePointAt(0);
    if (c >= 0xd800 && c <= 0xdfff) c = 0xfffd;
    if (c < 0x80) keluar.push(c);
    else if (c < 0x800) keluar.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) keluar.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else keluar.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return new Uint8Array(keluar);
}

/** State HMAC setelah blok kunci, agar tidak dihitung ulang tiap putaran. */
function hmacSiap_(kunci) {
  const k = kunci.length > 64 ? kataKeByte_(shaLanjut_(shaAwal_(), kunci, 0)) : kunci;
  return [0x36, 0x5c].map(function (isian) {
    const h = shaAwal_();
    for (let i = 0; i < 16; i++) {
      let kata = 0;
      for (let j = 0; j < 4; j++) kata = (kata << 8) | ((k[4 * i + j] || 0) ^ isian);
      SHA_W_[i] = kata;
    }
    shaBlok_(h);
    return h;
  });
}

function hmacDenganState_(siap, data) {
  return kataKeByte_(shaLanjut_(siap[1], kataKeByte_(shaLanjut_(siap[0], data, 64)), 64));
}

function hmac_(kunci, data) {
  return hmacDenganState_(hmacSiap_(typeof kunci === 'string' ? utf8_(kunci) : kunci), typeof data === 'string' ? utf8_(data) : data);
}

/** PBKDF2-HMAC-SHA256, keluaran 32 byte. */
function pbkdf2_(kunci, garam, putaran) {
  const siap = hmacSiap_(kunci);
  const awal = new Uint8Array(garam.length + 4);
  awal.set(garam);
  awal[awal.length - 1] = 1;
  let u = hmacDenganState_(siap, awal);
  const kata = new Int32Array(8);
  for (let i = 0; i < 8; i++) kata[i] = (u[4 * i] << 24) | (u[4 * i + 1] << 16) | (u[4 * i + 2] << 8) | u[4 * i + 3];
  const hasil = new Int32Array(kata);
  const h = new Int32Array(8);
  for (let n = 1; n < putaran; n++) {
    // Pesan selalu 32 byte, jadi tiap HMAC cukup dua blok.
    for (let sisi = 0; sisi < 2; sisi++) {
      for (let i = 0; i < 8; i++) SHA_W_[i] = sisi === 0 ? kata[i] : h[i];
      SHA_W_[8] = 0x80000000 | 0;
      for (let i = 9; i < 15; i++) SHA_W_[i] = 0;
      SHA_W_[15] = (64 + 32) * 8;
      if (sisi === 0) { h.set(siap[0]); shaBlok_(h); }
      else { kata.set(siap[1]); shaBlok_(kata); }
    }
    for (let i = 0; i < 8; i++) hasil[i] ^= kata[i];
  }
  return kataKeByte_(hasil);
}

function heks_(byte) {
  let s = '';
  for (let i = 0; i < byte.length; i++) s += (byte[i] < 16 ? '0' : '') + byte[i].toString(16);
  return s;
}

/** Perbandingan dengan waktu tetap, agar isi tidak bisa ditebak dari lama pemeriksaan. */
function samaAman_(a, b) {
  const x = String(a), y = String(b);
  let beda = x.length ^ y.length;
  for (let i = 0; i < x.length; i++) beda |= x.charCodeAt(i) ^ y.charCodeAt(i % (y.length || 1));
  return beda === 0;
}

/** Teks acak dari UUID (acak kriptografis) yang diaduk dengan rahasia server. */
function byteAcak_() {
  return hmac_(propWajib_(PROP.TOKEN_SECRET), Utilities.getUuid() + Utilities.getUuid());
}

/* ---------- Password ---------- */

function hashPassword_(password, salt, putaran) {
  const n = putaran || APP.PUTARAN_HASH;
  const kunci = hmac_(propWajib_(PROP.PEPPER), password);
  return 'v1$' + n + '$' + heks_(pbkdf2_(kunci, utf8_(salt), n));
}

function cocokPassword_(password, salt, tersimpan) {
  const m = /^v1\$(\d{1,7})\$[0-9a-f]{64}$/.exec(String(tersimpan || ''));
  if (!m) return false;
  return samaAman_(hashPassword_(password, salt, Number(m[1])), tersimpan);
}

/** Password sementara: tanpa huruf yang mirip (0/o, 1/l/i). */
function passwordAcak_() {
  const huruf = 'abcdefghjkmnpqrstuvwxyz23456789';
  const acak = byteAcak_();
  let s = '';
  for (let i = 0; i < 10; i++) s += huruf.charAt(acak[i] % huruf.length);
  return s;
}
