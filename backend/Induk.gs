/** Data induk: santri, wali, pegawai, halaqah, kelas kitab, dan asrama. Hanya Admin. */
const STATUS_SANTRI = Object.freeze(['Aktif', 'Lulus', 'Keluar']);
const STATUS_PEGAWAI = Object.freeze(['Aktif', 'Nonaktif']);
const HUBUNGAN_WALI = Object.freeze(['Ayah', 'Ibu', 'Wali']);

function petaId_(daftar) {
  const peta = {};
  daftar.forEach(function (b) { peta[b.id] = b; });
  return peta;
}

/** { kunci: [nilai, ...] } */
function kelompok_(daftar, kunci, nilai) {
  const peta = {};
  daftar.forEach(function (b) {
    if (!peta[b[kunci]]) peta[b[kunci]] = [];
    peta[b[kunci]].push(b[nilai]);
  });
  return peta;
}

function salin_(baris, kolom) {
  const o = { id: baris.id };
  kolom.forEach(function (k) { o[k] = baris[k] === null ? '' : baris[k]; });
  return o;
}

const KOLOM_SANTRI_ = ['nis', 'nama', 'panggilan', 'tempat_lahir', 'tgl_lahir', 'alamat', 'angkatan', 'status', 'total_juz', 'halaqah_id', 'asrama_id'];
const KOLOM_PEGAWAI_ = ['nama', 'gelar', 'tempat_lahir', 'tgl_lahir', 'alamat', 'no_wa', 'pendidikan_terakhir', 'hafalan_juz', 'bidang_ajar', 'tgl_bergabung', 'status', 'santri_id'];

/** Seluruh data induk dalam satu panggilan, agar pencarian dan perpindahan tab instan. */
function apiInduk_() {
  return denganCache_('induk_' + versi_('induk'), 600, bangunInduk_);
}

function bangunInduk_() {
  const santri = dbSemua_('Santri');
  const ada = petaId_(santri);
  const links = dbSemua_('WaliSantri').filter(function (l) { return ada[l.santri_id]; });
  const waliSantri = kelompok_(links, 'wali_id', 'santri_id');
  const santriWali = kelompok_(links, 'santri_id', 'wali_id');
  const kelas = dbSemua_('KelasKitab');
  const kelasAda = petaId_(kelas);
  const kelasSantri = kelompok_(dbSemua_('AnggotaKelas').filter(function (a) { return kelasAda[a.kelas_id]; }), 'santri_id', 'kelas_id');
  const pembina = dbSemua_('PembinaAsrama');
  const asramaPegawai = kelompok_(pembina, 'pegawai_id', 'asrama_id');
  const pegawaiAsrama = kelompok_(pembina, 'asrama_id', 'pegawai_id');
  const halaqah = dbSemua_('Halaqah');
  const wali = dbSemua_('Wali');
  const waliAda = petaId_(wali);
  const urut = function (a, b) { return a.nama.localeCompare(b.nama, 'id'); };

  return {
    santri: santri.map(function (s) {
      const w = (santriWali[s.id] || []).filter(function (id) { return waliAda[id]; });
      return Object.assign(salin_(s, KOLOM_SANTRI_), { fotoId: s.foto_id, kelas_ids: kelasSantri[s.id] || [], wali_id: w[0] || '' });
    }).sort(urut),
    wali: wali.map(function (w) {
      return Object.assign(salin_(w, ['nama', 'hubungan', 'no_wa']), { santri_ids: waliSantri[w.id] || [] });
    }).sort(urut),
    pegawai: dbSemua_('Pegawai').map(function (p) {
      return Object.assign(salin_(p, KOLOM_PEGAWAI_), {
        peran: daftar_(p.jabatan), fotoId: fotoPegawai_(p),
        halaqah_ids: halaqah.filter(function (h) { return h.ustadz_id === p.id; }).map(function (h) { return h.id; }),
        asrama_ids: asramaPegawai[p.id] || []
      });
    }).sort(urut),
    halaqah: halaqah.map(function (h) { return salin_(h, ['nama', 'ustadz_id', 'tahun_ajaran']); }).sort(urut),
    // Salinan dari server Supreme: dilihat saja di unit.
    kelas: kelas.map(function (k) { return salin_(k, ['nama', 'level', 'pengajar_nama']); }).sort(urut),
    asrama: dbSemua_('Asrama').map(function (a) {
      return Object.assign(salin_(a, ['nama']), { pembina_ids: pegawaiAsrama[a.id] || [] });
    }).sort(urut),
    jenis: daftarJenis_()
  };
}

/** Baris yang sedang diubah, atau null untuk data baru. */
function barisLama_(sheet, id, label) {
  if (!id) return null;
  const baris = dbCari_(sheet, String(id));
  if (!baris) throw new GalatApp(label + ' tidak ditemukan. Muat ulang halaman.', 'TIDAK_ADA');
  return baris;
}

/** Tambah atau ubah satu baris; mengembalikan id. */
function simpanBaris_(sheet, lama, isi, aktor) {
  if (!lama) {
    const baru = dbTambah_(sheet, [isi], aktor)[0];
    catatAudit_(aktor, 'tambah', sheet, baru.id);
    return baru.id;
  }
  const ubah = {};
  ubah[lama.id] = isi;
  dbUbah_(sheet, ubah, aktor);
  catatAudit_(aktor, 'ubah', sheet, lama.id);
  return lama.id;
}

function namaUnik_(sheet, isian, nama, kecualiId, label) {
  const kembar = dbSemua_(sheet).some(function (b) {
    return b.id !== kecualiId && b.nama.toLowerCase() === nama.toLowerCase();
  });
  if (kembar) throw galatIsian_(isian, label + ' "' + nama + '" sudah ada.');
}

/**
 * Samakan tabel penghubung dengan daftar yang diinginkan.
 * pemilik = { kolom, id }, pasangan = nama kolom lainnya.
 */
function samakanTautan_(sheet, pemilik, pasangan, ids, aktor) {
  const lama = dbSemua_(sheet).filter(function (l) { return l[pemilik.kolom] === pemilik.id; });
  const mau = {};
  ids.forEach(function (id) { mau[id] = true; });
  const buang = [];
  lama.forEach(function (l) {
    if (mau[l[pasangan]]) delete mau[l[pasangan]]; // sudah ada, tidak ditambah lagi
    else buang.push(l.id);
  });
  if (buang.length) dbHapusLunak_(sheet, buang, aktor);
  dbTambah_(sheet, Object.keys(mau).map(function (id) {
    const o = {};
    o[pemilik.kolom] = pemilik.id;
    o[pasangan] = id;
    return o;
  }), aktor);
}

/* ---------- Santri dan wali ---------- */

function bacaWali_(data, kecualiId) {
  const isi = {
    nama: teks_(data, 'wali_nama', 'Nama wali', { wajib: true }),
    hubungan: pilihan_(data, 'wali_hubungan', 'hubungan wali', HUBUNGAN_WALI),
    no_wa: noWa_(data, 'wali_no_wa', 'Nomor WhatsApp wali', true)
  };
  const kembar = dbSemua_('Wali').filter(function (w) { return w.id !== kecualiId && w.no_wa === isi.no_wa; })[0];
  if (kembar) {
    throw galatIsian_('wali_no_wa', 'Nomor ini sudah dipakai wali ' + kembar.nama + '. Pilih "Wali yang sudah ada" agar kakak adik berbagi satu akun.');
  }
  return isi;
}

function apiSantriSimpan_(konteks, data) {
  const aktor = konteks.sesi.akunId;
  const lama = barisLama_('Santri', data.id, 'Santri');
  const id = lama ? lama.id : '';
  const isi = {
    nis: teks_(data, 'nis', 'NIS', { maks: 30 }),
    nama: teks_(data, 'nama', 'Nama lengkap', { wajib: true }),
    panggilan: teks_(data, 'panggilan', 'Nama panggilan', { maks: 40 }),
    tempat_lahir: teks_(data, 'tempat_lahir', 'Tempat lahir', { maks: 60 }),
    tgl_lahir: tanggal_(data, 'tgl_lahir', 'Tanggal lahir'),
    alamat: teks_(data, 'alamat', 'Alamat', { maks: 300, baris: true }),
    angkatan: teks_(data, 'angkatan', 'Angkatan', { maks: 20 }),
    status: pilihan_(data, 'status', 'status santri', STATUS_SANTRI),
    total_juz: bulat_(data, 'total_juz', 'Total juz', 0, 30),
    halaqah_id: rujukan_(data, 'halaqah_id', 'Halaqah', 'Halaqah'),
    asrama_id: rujukan_(data, 'asrama_id', 'Asrama', 'Asrama')
  };
  if (isi.nis && dbSemua_('Santri').some(function (s) { return s.id !== id && s.nis === isi.nis; })) {
    throw galatIsian_('nis', 'NIS ini sudah dipakai santri lain.');
  }
  // Kelas kitab dikelola di server Supreme dan hanya disalin ke sini: tidak diubah dari form santri.
  // Semua isian diperiksa sebelum ada yang ditulis, agar tidak tersimpan separuh.
  const waliLama = data.wali_id ? barisLama_('Wali', data.wali_id, 'Wali') : null;
  const waliBaru = waliLama ? null : bacaWali_(data, '');

  const santriId = simpanBaris_('Santri', lama, isi, aktor);
  const waliId = waliLama ? waliLama.id : simpanBaris_('Wali', null, waliBaru, aktor);
  samakanTautan_('WaliSantri', { kolom: 'santri_id', id: santriId }, 'wali_id', [waliId], aktor);

  let akunBaru = null;
  if (isi.status === 'Aktif' && !akunMilik_(waliId)) {
    akunBaru = buatAkun_(usernameWali_(isi), ['wali'], waliId, dbCari_('Wali', waliId).nama, aktor);
  }
  selesaiUbah_(['induk', 'akun']);
  return { id: santriId, akunBaru: akunBaru };
}

function apiWaliSimpan_(konteks, data) {
  const lama = barisLama_('Wali', data.id, 'Wali');
  if (!lama) throw new GalatApp('Wali baru ditambahkan lewat form santri.', 'TIDAK_VALID');
  simpanBaris_('Wali', lama, bacaWali_(data, lama.id), konteks.sesi.akunId);
  selesaiUbah_(['induk', 'akun']);
  return { id: lama.id };
}

/* ---------- Pegawai ---------- */

function apiPegawaiSimpan_(konteks, data) {
  const aktor = konteks.sesi.akunId;
  const lama = barisLama_('Pegawai', data.id, 'Pegawai');
  const id = lama ? lama.id : '';
  const diminta = Array.isArray(data.peran) ? data.peran : [];
  // Ustadz Taklim memiliki akun di server Supreme, bukan di unit.
  const peran = PERAN_PEGAWAI.filter(function (p) { return p !== 'ustadz_taklim' && diminta.indexOf(p) !== -1; });
  if (!peran.length) throw galatIsian_('peran', 'Pilih minimal satu peran.');
  const punya = function (daftar) { return daftar.some(function (p) { return peran.indexOf(p) !== -1; }); };

  const isi = {
    nama: teks_(data, 'nama', 'Nama lengkap', { wajib: true }),
    gelar: teks_(data, 'gelar', 'Gelar', { maks: 40 }),
    tempat_lahir: teks_(data, 'tempat_lahir', 'Tempat lahir', { maks: 60 }),
    tgl_lahir: tanggal_(data, 'tgl_lahir', 'Tanggal lahir'),
    alamat: teks_(data, 'alamat', 'Alamat', { maks: 300, baris: true }),
    no_wa: noWa_(data, 'no_wa', 'Nomor WhatsApp', true),
    pendidikan_terakhir: teks_(data, 'pendidikan_terakhir', 'Pendidikan terakhir'),
    hafalan_juz: bulat_(data, 'hafalan_juz', 'Hafalan', 0, 30),
    bidang_ajar: teks_(data, 'bidang_ajar', 'Bidang ajar'),
    tgl_bergabung: tanggal_(data, 'tgl_bergabung', 'Tanggal bergabung'),
    status: pilihan_(data, 'status', 'status pegawai', STATUS_PEGAWAI),
    santri_id: punya(['musyrif']) ? rujukan_(data, 'santri_id', 'Santri terkait', 'Santri') : '',
    jabatan: peran.join(',')
  };
  if (isi.santri_id && dbSemua_('Pegawai').some(function (p) { return p.id !== id && p.santri_id === isi.santri_id; })) {
    throw galatIsian_('santri_id', 'Santri ini sudah terhubung dengan pegawai lain.');
  }
  if (id === konteks.sesi.pegawaiId && (peran.indexOf('admin') === -1 || isi.status !== 'Aktif' || !santriTerkaitAktif_(isi))) {
    throw galatIsian_('peran', 'Anda tidak bisa mencabut peran Admin atau menonaktifkan diri sendiri.');
  }
  const halaqah = punya(['ustadz_tahfizh']) ? daftarRujukan_(data, 'halaqah_ids', 'Halaqah', 'Halaqah') : [];
  const asrama = punya(['musyrif']) ? daftarRujukan_(data, 'asrama_ids', 'Asrama', 'Asrama') : [];

  const pegawaiId = simpanBaris_('Pegawai', lama, isi, aktor);
  tugaskan_('Halaqah', 'ustadz_id', pegawaiId, halaqah, aktor);
  samakanTautan_('PembinaAsrama', { kolom: 'pegawai_id', id: pegawaiId }, 'asrama_id', asrama, aktor);

  const akun = akunMilik_(pegawaiId);
  let akunBaru = null;
  if (akun) {
    const ubah = {};
    ubah[akun.id] = { peran: peran.join(',') };
    dbUbah_('Akun', ubah, aktor);
  } else if (isi.status === 'Aktif' && punya(PERAN_PORTAL)) {
    akunBaru = buatAkun_(usernameUnik_(kataNama_(isi.nama).join('.')), peran, pegawaiId, isi.nama, aktor);
  }
  selesaiUbah_(['induk', 'akun']);
  return { id: pegawaiId, akunBaru: akunBaru };
}

/** Isi kolom penanggung jawab pada baris terpilih, kosongkan pada yang tidak lagi dipilih. */
function tugaskan_(sheet, kolom, pegawaiId, ids, aktor) {
  const ubah = {};
  dbSemua_(sheet).forEach(function (b) {
    const dipilih = ids.indexOf(b.id) !== -1;
    if (dipilih === (b[kolom] === pegawaiId)) return;
    ubah[b.id] = {};
    ubah[b.id][kolom] = dipilih ? pegawaiId : '';
  });
  dbUbah_(sheet, ubah, aktor);
}

/* ---------- Halaqah, kelas kitab, asrama ---------- */

/** Penanggung jawab harus pegawai dengan peran yang sesuai. */
function pengampu_(id, isian, peran, label) {
  if (!id) return '';
  const p = dbCari_('Pegawai', id);
  if (!p || daftar_(p.jabatan).indexOf(peran) === -1) throw galatIsian_(isian, label + ' tidak valid. Muat ulang halaman.');
  return id;
}

function apiHalaqahSimpan_(konteks, data) {
  const lama = barisLama_('Halaqah', data.id, 'Halaqah');
  const isi = {
    nama: teks_(data, 'nama', 'Nama halaqah', { wajib: true, maks: 60 }),
    ustadz_id: pengampu_(String(data.ustadz_id || ''), 'ustadz_id', 'ustadz_tahfizh', 'Ustadz pengampu'),
    tahun_ajaran: teks_(data, 'tahun_ajaran', 'Tahun ajaran', { maks: 20 })
  };
  namaUnik_('Halaqah', 'nama', isi.nama, lama && lama.id, 'Halaqah');
  const id = simpanBaris_('Halaqah', lama, isi, konteks.sesi.akunId);
  selesaiUbah_(['induk']);
  return { id: id };
}

function apiAsramaSimpan_(konteks, data) {
  const aktor = konteks.sesi.akunId;
  const lama = barisLama_('Asrama', data.id, 'Asrama');
  const isi = { nama: teks_(data, 'nama', 'Nama asrama', { wajib: true, maks: 60 }) };
  namaUnik_('Asrama', 'nama', isi.nama, lama && lama.id, 'Asrama');
  const pembina = daftarRujukan_(data, 'pembina_ids', 'Pembina', 'Pegawai')
    .map(function (id) { return pengampu_(id, 'pembina_ids', 'musyrif', 'Pembina'); });
  const id = simpanBaris_('Asrama', lama, isi, aktor);
  samakanTautan_('PembinaAsrama', { kolom: 'asrama_id', id: id }, 'pegawai_id', pembina, aktor);
  selesaiUbah_(['induk']);
  return { id: id };
}

/* ---------- Jenis pelanggaran ---------- */

/** Perubahan tingkat hanya berlaku untuk pelanggaran yang dicatat sesudahnya. */
function apiJenisSimpan_(konteks, data) {
  const aktor = konteks.sesi.akunId;
  const lama = barisLama_('JenisPelanggaran', data.id, 'Jenis pelanggaran');
  const isi = {
    nama: teks_(data, 'nama', 'Nama pelanggaran', { wajib: true, maks: 100 }),
    kategori: pilihan_(data, 'kategori', 'tingkat pelanggaran', KESANTRIAN.KATEGORI),
    sanksi_baku: teks_(data, 'sanksi', 'Sanksi baku', { maks: 300, baris: true })
  };
  namaUnik_('JenisPelanggaran', 'nama', isi.nama, lama && lama.id, 'Pelanggaran');
  const id = simpanBaris_('JenisPelanggaran', lama, isi, aktor);
  selesaiUbah_(['induk']);
  return { id: id };
}

/* ---------- Sembunyikan (hapus tidak permanen) ---------- */

function tolakBilaDipakai_(jumlah, pesan) {
  if (jumlah) throw new GalatApp(jumlah + ' ' + pesan, 'DIPAKAI');
}

function matikanAkun_(refId, aktor) {
  const akun = akunMilik_(refId);
  if (!akun) return;
  const ubah = {};
  ubah[akun.id] = { status: 'Nonaktif', sesi_versi: (akun.sesi_versi || 0) + 1 };
  dbUbah_('Akun', ubah, aktor);
}

function apiSembunyikan_(konteks, data) {
  const aktor = konteks.sesi.akunId;
  const sheet = { santri: 'Santri', wali: 'Wali', pegawai: 'Pegawai', halaqah: 'Halaqah', asrama: 'Asrama', jenis: 'JenisPelanggaran' }[
    pilihan_(data, 'jenis', 'jenis data', ['santri', 'wali', 'pegawai', 'halaqah', 'asrama', 'jenis'])];
  const baris = barisLama_(sheet, String(data.id || '-'), 'Data');
  const aktif = dbSemua_('Santri').filter(function (s) { return s.status === 'Aktif'; });
  const hitung = function (syarat) { return aktif.filter(syarat).length; };

  if (sheet === 'Santri') {
    tolakBilaDipakai_(dbLihat_('Tagihan').filter(function (t) { return t.santri_id === baris.id && t.status !== KEUANGAN.LUNAS; }).length,
      'tagihan santri ini belum lunas. Selesaikan atau sembunyikan tagihannya dulu.');
  } else if (sheet === 'Halaqah') {
    tolakBilaDipakai_(hitung(function (s) { return s.halaqah_id === baris.id; }), 'santri aktif masih di halaqah ini. Pindahkan dulu.');
  } else if (sheet === 'Asrama') {
    tolakBilaDipakai_(hitung(function (s) { return s.asrama_id === baris.id; }), 'santri aktif masih di asrama ini. Pindahkan dulu.');
    samakanTautan_('PembinaAsrama', { kolom: 'asrama_id', id: baris.id }, 'pegawai_id', [], aktor);
  } else if (sheet === 'Wali') {
    const milik = {};
    dbSemua_('WaliSantri').forEach(function (l) { if (l.wali_id === baris.id) milik[l.santri_id] = true; });
    tolakBilaDipakai_(hitung(function (s) { return milik[s.id]; }), 'santri aktif masih terhubung dengan wali ini. Ganti walinya dulu.');
    matikanAkun_(baris.id, aktor);
  } else if (sheet === 'Pegawai') {
    if (baris.id === konteks.sesi.pegawaiId) throw new GalatApp('Anda tidak bisa menyembunyikan data sendiri.', 'DITOLAK');
    tugaskan_('Halaqah', 'ustadz_id', baris.id, [], aktor);
    samakanTautan_('PembinaAsrama', { kolom: 'pegawai_id', id: baris.id }, 'asrama_id', [], aktor);
    matikanAkun_(baris.id, aktor);
  }
  dbHapusLunak_(sheet, [baris.id], aktor);
  catatAudit_(aktor, 'sembunyikan', sheet, baris.id);
  selesaiUbah_(['induk', 'akun']);
  return true;
}
