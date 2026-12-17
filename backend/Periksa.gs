/**
 * Validasi isian di server. Semua teks dibersihkan dan dibatasi panjangnya;
 * pesan galat menyebut nama isian agar bisa ditampilkan di formulir.
 */
function galatIsian_(isian, pesan) {
  const galat = new GalatApp(pesan, 'TIDAK_VALID');
  galat.isian = isian;
  return galat;
}

function teks_(data, kunci, label, opsi) {
  const o = opsi || {};
  const mentah = data[kunci];
  if (mentah !== undefined && mentah !== null && typeof mentah !== 'string' && typeof mentah !== 'number') {
    throw galatIsian_(kunci, label + ' tidak valid.');
  }
  // Karakter kontrol dibuang; baris baru hanya dipertahankan bila diminta.
  let nilai = String(mentah === undefined || mentah === null ? '' : mentah)
    .replace(o.baris ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]+/g, ' ').trim();
  if (!nilai && o.wajib) throw galatIsian_(kunci, label + ' wajib diisi.');
  const maks = o.maks || 100;
  if (nilai.length > maks) throw galatIsian_(kunci, label + ' maksimal ' + maks + ' karakter.');
  return nilai;
}

function pilihan_(data, kunci, label, daftar) {
  const nilai = String(data[kunci] || '');
  if (daftar.indexOf(nilai) === -1) throw galatIsian_(kunci, 'Pilih ' + label + '.');
  return nilai;
}

/** Bilangan bulat dalam rentang; kosong menjadi ''. */
function bulat_(data, kunci, label, min, maks) {
  const mentah = String(data[kunci] === undefined || data[kunci] === null ? '' : data[kunci]).trim();
  if (!mentah) return '';
  const n = Number(mentah);
  if (!/^\d+$/.test(mentah) || n < min || n > maks) throw galatIsian_(kunci, label + ' harus angka ' + min + ' sampai ' + maks + '.');
  return n;
}

/** Tanggal yyyy-MM-dd yang benar-benar ada; kosong diperbolehkan. */
function tanggal_(data, kunci, label) {
  const nilai = teks_(data, kunci, label, { maks: 10 });
  if (!nilai) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nilai);
  const t = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
  if (!t || t.getUTCMonth() !== +m[2] - 1 || t.getUTCDate() !== +m[3] || +m[1] < 1900 || +m[1] > 2100) {
    throw galatIsian_(kunci, label + ' tidak valid.');
  }
  return nilai;
}

/** Nomor WhatsApp disimpan sebagai 08xxxxxxxxxx. */
function noWa_(data, kunci, label, wajib) {
  let nilai = teks_(data, kunci, label, { wajib: wajib, maks: 25 });
  if (!nilai) return '';
  if (!/^\+?[\d\s().-]+$/.test(nilai)) throw galatIsian_(kunci, label + ' hanya boleh berisi angka.');
  nilai = nilai.replace(/\D/g, '');
  if (nilai.indexOf('62') === 0) nilai = '0' + nilai.substring(2);
  else if (nilai.charAt(0) === '8') nilai = '0' + nilai;
  if (!/^08\d{8,12}$/.test(nilai)) throw galatIsian_(kunci, label + ' tidak valid. Contoh: 081234567890.');
  return nilai;
}

/** Rujukan ke baris lain: harus ada, atau kosong bila tidak wajib. */
function rujukan_(data, kunci, label, sheet, wajib) {
  const id = String(data[kunci] || '');
  if (!id) {
    if (wajib) throw galatIsian_(kunci, 'Pilih ' + label + '.');
    return '';
  }
  if (!dbCari_(sheet, id)) throw galatIsian_(kunci, label + ' tidak ditemukan. Muat ulang halaman.');
  return id;
}

function daftarRujukan_(data, kunci, label, sheet) {
  const mentah = data[kunci] === undefined ? [] : data[kunci];
  if (!Array.isArray(mentah) || mentah.length > 200) throw galatIsian_(kunci, label + ' tidak valid.');
  const unik = {};
  mentah.forEach(function (id) {
    if (!dbCari_(sheet, String(id))) throw galatIsian_(kunci, label + ' tidak ditemukan. Muat ulang halaman.');
    unik[String(id)] = true;
  });
  return Object.keys(unik);
}
