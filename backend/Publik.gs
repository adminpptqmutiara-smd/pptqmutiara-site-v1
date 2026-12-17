/** Data yang boleh dibaca tanpa login. */
function apiPing_() {
  return { unit: unit_(), waktu: sekarang_() };
}

function urlAman_(nilai) {
  const teks = String(nilai || '').trim();
  return /^https:\/\/[^\s"'<>]+$/.test(teks) ? teks : '';
}

function apiKonfigPublik_() {
  return denganCache_('konfig_' + versi_('pengaturan'), 3600, function () {
    const semua = pengaturanSemua_();
    const keluar = {};
    PENGATURAN_PUBLIK.forEach(function (k) {
      keluar[k] = /_url$/.test(k) ? ikonAman_(semua[k]) : String(semua[k] || '');
    });
    keluar.nama_pondok = keluar.nama_pondok || PENGATURAN_AWAL.nama_pondok;
    keluar.unit = unit_();
    return keluar;
  });
}

function pengaturanSemua_() {
  const peta = {};
  dbSemua_('Pengaturan').forEach(function (b) { peta[b.kunci] = b.nilai; });
  return peta;
}

/** Tambah atau ubah beberapa pengaturan. Dipanggil di dalam lock. */
function pengaturanTulis_(isi, aktor) {
  const baris = {};
  dbSemua_('Pengaturan').forEach(function (b) { baris[b.kunci] = b; });
  const ubah = {};
  const baru = [];
  Object.keys(isi).forEach(function (k) {
    if (!baris[k]) baru.push({ kunci: k, nilai: isi[k] });
    else if (baris[k].nilai !== isi[k]) ubah[baris[k].id] = { nilai: isi[k] };
  });
  dbUbah_('Pengaturan', ubah, aktor);
  dbTambah_('Pengaturan', baru, aktor);
}
