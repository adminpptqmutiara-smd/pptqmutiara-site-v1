/**
 * Akademik (tahap 4): setoran hafalan, absen taklim, catatan santri, tampilan wali,
 * serta koreksi Admin.
 *
 * Aturan ubah (PRD): ustadz boleh mengubah isiannya sendiri selama 24 jam. Setelah itu
 * hanya Admin, dengan alasan wajib yang dicatat di LogAudit. Data tidak pernah dihapus,
 * hanya disembunyikan oleh Admin.
 */
const AKADEMIK = Object.freeze({
  BATAS_UBAH_MS: 24 * 3600 * 1000,
  MUNDUR_HARI: 31, // isian baru ustadz paling lama 31 hari ke belakang
  RENTANG_HARI: 366,
  RENTANG_REKAP_HARI: 93,
  BAWAAN_HARI: 31,
  TERBARU_HARI: 90,
  SESI: Object.freeze(['Subuh', 'Pagi', 'Siang', 'Sore', 'Malam']),
  STATUS_ABSEN: Object.freeze(['Hadir', 'Izin', 'Sakit', 'Alpa']),
  KELANCARAN: Object.freeze(['Lancar', 'Cukup', 'Kurang']),
  SIFAT: Object.freeze(['Apresiasi', 'Perhatian']),
  SATUAN: Object.freeze(['baris', 'halaman']),
  PERAN_TUGAS: Object.freeze({ tahfizh: 'ustadz_tahfizh', taklim: 'ustadz_taklim', asrama: 'musyrif' }),
  CACHE_DETIK: 300
});

/* ---------- Tanggal ---------- */

function hariIni_() {
  return sekarang_().substring(0, 10);
}

function geserHari_(tanggal, selisih) {
  const t = new Date(Date.UTC(+tanggal.substring(0, 4), +tanggal.substring(5, 7) - 1, +tanggal.substring(8, 10) + selisih));
  return t.toISOString().substring(0, 10);
}

function jarakHari_(awal, akhir) {
  return Math.round((Date.parse(akhir + 'T00:00:00Z') - Date.parse(awal + 'T00:00:00Z')) / 86400000);
}

/** Rentang tanggal untuk daftar; kosong berarti sekian hari terakhir. */
function rentang_(data, maksHari) {
  const hariIni = hariIni_();
  const sampai = tanggal_(data, 'sampai', 'Tanggal akhir') || hariIni;
  const dari = tanggal_(data, 'dari', 'Tanggal awal') || geserHari_(sampai, -AKADEMIK.BAWAAN_HARI);
  if (dari > sampai) throw galatIsian_('dari', 'Tanggal awal tidak boleh setelah tanggal akhir.');
  if (jarakHari_(dari, sampai) > maksHari) throw galatIsian_('dari', 'Rentang tanggal paling lama ' + maksHari + ' hari.');
  return { dari: dari, sampai: sampai, hariIni: hariIni };
}

function dalamRentang_(baris, r) {
  const t = baris.tanggal.substring(0, 10);
  return t >= r.dari && t <= r.sampai;
}

/** Terbaru lebih dulu: menurut tanggal kegiatan, lalu waktu isi. */
function urutTerbaru_(a, b) {
  return b.tanggal.localeCompare(a.tanggal) || b.dibuat.localeCompare(a.dibuat);
}

/**
 * Tanggal isian. Tidak boleh di masa depan. Isian baru ustadz paling lama 31 hari ke belakang.
 * Pada perubahan, tanggal tidak boleh melewati hari data dibuat: pembacaan per rentang
 * bergantung pada aturan ini (lihat dbSejak_).
 */
function tanggalIsian_(data, lama, olehAdmin) {
  const nilai = tanggal_(data, 'tanggal', 'Tanggal');
  if (!nilai) throw galatIsian_('tanggal', 'Tanggal wajib diisi.');
  const batasAtas = lama ? lama.dibuat_pada.substring(0, 10) : hariIni_();
  if (nilai > batasAtas) {
    throw galatIsian_('tanggal', lama ? 'Tanggal tidak boleh setelah hari data ini diisi.' : 'Tanggal tidak boleh di masa depan.');
  }
  const berubah = !lama || nilai !== lama.tanggal.substring(0, 10);
  if (berubah && !olehAdmin && nilai < geserHari_(batasAtas, -AKADEMIK.MUNDUR_HARI)) {
    throw galatIsian_('tanggal', 'Tanggal paling lama ' + AKADEMIK.MUNDUR_HARI + ' hari ke belakang.');
  }
  return nilai;
}

/* ---------- Hak ubah ---------- */

function batasUbah_(baris) {
  return Date.parse(baris.dibuat_pada) + AKADEMIK.BATAS_UBAH_MS;
}

/** Waktu terakhir pemilik sesi boleh mengubah baris ini; '' bila bukan isiannya. */
function ubahSampai_(sesi, baris) {
  const batas = batasUbah_(baris);
  return baris.dibuat_oleh === sesi.akunId && batas ? waktuTeks_(new Date(batas)) : '';
}

/**
 * 'sendiri' bila isian milik sendiri, masih dalam 24 jam, dan tugasnya masih berlaku.
 * 'admin' bila pemilik sesi Admin (alasan wajib). Selain itu ditolak.
 */
function hakUbah_(sesi, baris, masihTugas) {
  const milik = !!baris && baris.dibuat_oleh === sesi.akunId;
  const dalamBatas = !!baris && Date.now() < batasUbah_(baris);
  if (milik && dalamBatas && masihTugas()) return 'sendiri';
  if (punyaPeran_(sesi, ['admin'])) {
    if (!baris) throw new GalatApp('Data tidak ditemukan. Muat ulang halaman.', 'TIDAK_ADA');
    return 'admin';
  }
  if (milik && !dalamBatas) throw new GalatApp('Batas ubah 24 jam sudah lewat. Hubungi Admin untuk koreksi.', 'LEWAT_BATAS');
  throw galatDitolak_();
}

function alasan_(data) {
  const nilai = teks_(data, 'alasan', 'Alasan', { wajib: true, maks: 200 });
  if (nilai.length < 5) throw galatIsian_('alasan', 'Tulis alasan minimal 5 karakter.');
  return nilai;
}

/**
 * Santri aktif binaan milik pegawai ini sendiri .
 * Musyrif yang masih santri tidak termasuk binaannya sendiri.
 */
function binaanSendiri_(sesi, tugas) {
  const peta = Object.create(null);
  if (!punyaPeran_(sesi, [AKADEMIK.PERAN_TUGAS[tugas]])) return peta;
  const grup = Object.create(null);
  if (tugas === 'tahfizh') {
    dbLihat_('Halaqah').forEach(function (h) { if (h.ustadz_id === sesi.pegawaiId) grup[h.id] = true; });
    dbLihat_('Santri').forEach(function (s) { if (s.status === 'Aktif' && grup[s.halaqah_id]) peta[s.id] = true; });
    return peta;
  }
  if (tugas === 'asrama') {
    const diri = santriDiri_(sesi);
    const asrama = asramaSendiri_(sesi);
    dbLihat_('Santri').forEach(function (s) { if (s.status === 'Aktif' && asrama[s.asrama_id] && s.id !== diri) peta[s.id] = true; });
    return peta;
  }
  dbLihat_('KelasKitab').forEach(function (k) { if (k.pengajar_id === sesi.pegawaiId) grup[k.id] = true; });
  const aktif = petaSantriAktif_();
  dbLihat_('AnggotaKelas').forEach(function (a) { if (grup[a.kelas_id] && aktif[a.santri_id]) peta[a.santri_id] = true; });
  return peta;
}

/** Id santri di Supreme berbentuk 'putra:<id>' atau 'putri:<id>' agar tidak bentrok antar unit. */
function unitSantri_(idGabung) {
  return String(idGabung || '').split(':')[0];
}

const LABEL_ASAL_ = Object.freeze({ putra: 'Putra', putri: 'Putri' });

/** Peta nama halaqah untuk tampilan. Di Supreme, "halaqah" santri adalah asalnya: Putra atau Putri. */
function petaHalaqahTampil_() {
  return unit_() === 'supreme' ? Object.assign({}, LABEL_ASAL_) : petaNama_('Halaqah');
}

function petaAsramaTampil_() {
  return unit_() === 'supreme' ? {} : petaNama_('Asrama');
}

/** { id: nama } semua santri yang pernah tercatat, termasuk yang sudah tidak aktif. */
function namaSantriSemua_() {
  if (unit_() !== 'supreme') return namaSemua_('Santri');
  const peta = Object.create(null);
  dbSemua_('AnggotaKelas', { termasukDihapus: true }).forEach(function (a) { if (a.nama) peta[a.santri_id] = a.nama; });
  return peta;
}

function santriAda_(id) {
  if (unit_() !== 'supreme') return !!dbCari_('Santri', id);
  return dbLihat_('AnggotaKelas').some(function (a) { return a.santri_id === id; });
}

function petaSantriAktif_() {
  const peta = Object.create(null);
  if (unit_() === 'supreme') {
    // Anggota kelas dari kedua unit; nama disalin saat Admin memilih anggota.
    dbLihat_('AnggotaKelas').forEach(function (a) {
      peta[a.santri_id] = { id: a.santri_id, nama: a.nama, nis: '', foto_id: '', halaqah_id: unitSantri_(a.santri_id), status: 'Aktif' };
    });
    return peta;
  }
  dbLihat_('Santri').forEach(function (s) { if (s.status === 'Aktif') peta[s.id] = s; });
  return peta;
}

/* ---------- Nama ---------- */

/** Nama termasuk data yang sudah disembunyikan, agar riwayat tetap terbaca. */
function namaSemua_(sheet) {
  const peta = Object.create(null);
  dbSemua_(sheet, { termasukDihapus: true }).forEach(function (b) { peta[b.id] = b.nama; });
  return peta;
}

/** { akunId: nama pengisi }. */
function namaPengisi_() {
  const pegawai = namaSemua_('Pegawai');
  const peta = Object.create(null);
  dbSemua_('Akun', { termasukDihapus: true }).forEach(function (a) {
    peta[a.id] = pegawai[a.ref_id] || (String(a.peran).indexOf('admin') !== -1 ? 'Admin' : 'Petugas');
  });
  return peta;
}

function ringkasSantri_(s, halaqah, milik) {
  return { id: s.id, nama: s.nama, nis: s.nis, fotoId: s.foto_id, halaqahId: s.halaqah_id, halaqah: halaqah[s.halaqah_id] || '', milik: !!milik };
}

function urutNama_(a, b) {
  return a.nama.localeCompare(b.nama, 'id');
}

function bentukSetoran_(b, pengisi) {
  return {
    id: b.id, tanggal: b.tanggal.substring(0, 10), santriId: b.santri_id,
    sa: b.surah_awal, aa: b.ayat_awal, sk: b.surah_akhir, ak: b.ayat_akhir,
    jumlah: b.jumlah, satuan: b.satuan, kelancaran: b.kelancaran, catatan: b.catatan,
    penulis: pengisi[b.dibuat_oleh] || 'Petugas', dibuat: b.dibuat_pada, diubah: b.diubah_pada
  };
}

function bentukCatatan_(b, pegawai) {
  return {
    id: b.id, tanggal: b.tanggal.substring(0, 10), santriId: b.santri_id, isi: b.isi, sifat: b.sifat,
    penulis: pegawai[b.penulis_id] || b.penulis_nama || 'Petugas', peran: b.peran_penulis, dibuat: b.dibuat_pada, diubah: b.diubah_pada
  };
}

/** Cache baca per akun; batal otomatis saat data akademik atau data induk berubah. */
function cacheAkademik_(konteks, nama, bagian, bangun) {
  const kunci = ['akd', nama, versi_('akademik'), versi_('kesantrian'), versi_('induk'), konteks.sesi.akunId, konteks.sesi.peran.join('.'), hariIni_()]
    .concat(bagian).join('_');
  return denganCache_(kunci, AKADEMIK.CACHE_DETIK, bangun);
}

/** Jumlah catatan bertanggal hari ini yang boleh dilihat pemilik sesi untuk satu peran. */
function catatanHariIni_(sesi, peran, hariIni) {
  const hasil = { apresiasi: 0, perhatian: 0 };
  dbSejak_('CatatanSantri', hariIni).forEach(function (c) {
    if (c.tanggal.substring(0, 10) !== hariIni || c.peran_penulis !== peran) return;
    if (c.penulis_id !== sesi.pegawaiId) return;
    hasil[c.sifat === 'Apresiasi' ? 'apresiasi' : 'perhatian']++;
  });
  return hasil;
}

/* ---------- Setoran hafalan ---------- */

function apiTahfizhData_(konteks, data) {
  const sesi = konteks.sesi;
  const r = rentang_(data, AKADEMIK.RENTANG_HARI);
  return cacheAkademik_(konteks, 'tahfizh', [r.dari, r.sampai], function () {
    const milik = binaanSendiri_(sesi, 'tahfizh');
    const halaqah = petaNama_('Halaqah');
    const santri = santriTugas_(sesi, 'tahfizh')
      .map(function (s) { return ringkasSantri_(s, halaqah, milik[s.id]); }).sort(urutNama_);
    const terlihat = Object.create(null);
    santri.forEach(function (s) { terlihat[s.id] = true; });
    const pengisi = namaPengisi_();
    const setoran = dbSejak_('SetoranHafalan', r.dari)
      .filter(function (b) { return terlihat[b.santri_id] && dalamRentang_(b, r); })
      .map(function (b) {
        const h = bentukSetoran_(b, pengisi);
        h.ubahSampai = milik[b.santri_id] ? ubahSampai_(sesi, b) : '';
        return h;
      }).sort(urutTerbaru_);
    return {
      hariIni: r.hariIni, dari: r.dari, sampai: r.sampai, santri: santri, setoran: setoran,
      catatanHariIni: catatanHariIni_(sesi, 'ustadz_tahfizh', r.hariIni)
    };
  });
}

function angkaWajib_(data, kunci, label, min, maks) {
  const n = bulat_(data, kunci, label, min, maks);
  if (n === '') throw galatIsian_(kunci, label + ' wajib diisi.');
  return n;
}

/** Surah, ayat, jumlah, dan kelancaran. */
function isianSetoran_(data) {
  const sa = angkaWajib_(data, 'surah_awal', 'Surah awal', 1, 114);
  const sk = angkaWajib_(data, 'surah_akhir', 'Surah akhir', 1, 114);
  const aa = angkaWajib_(data, 'ayat_awal', 'Ayat awal', 1, AYAT_SURAH[sa - 1]);
  const ak = angkaWajib_(data, 'ayat_akhir', 'Ayat akhir', 1, AYAT_SURAH[sk - 1]);
  if (sa === sk && ak < aa) throw galatIsian_('ayat_akhir', 'Ayat akhir tidak boleh sebelum ayat awal.');
  const satuan = pilihan_(data, 'satuan', 'satuan', AKADEMIK.SATUAN);
  const mentah = String(data.jumlah === undefined || data.jumlah === null ? '' : data.jumlah).trim().replace(',', '.');
  const jumlah = Number(mentah);
  if (!mentah) throw galatIsian_('jumlah', 'Jumlah wajib diisi.');
  if (satuan === 'baris' && (!/^\d+$/.test(mentah) || jumlah < 1 || jumlah > 300)) {
    throw galatIsian_('jumlah', 'Jumlah baris harus angka bulat 1 sampai 300.');
  }
  if (satuan === 'halaman' && (!/^\d+(\.5)?$/.test(mentah) || jumlah < 0.5 || jumlah > 50)) {
    throw galatIsian_('jumlah', 'Jumlah halaman 0,5 sampai 50, kelipatan setengah.');
  }
  return {
    surah_awal: sa, ayat_awal: aa, surah_akhir: sk, ayat_akhir: ak, jumlah: jumlah, satuan: satuan,
    kelancaran: pilihan_(data, 'kelancaran', 'kelancaran', AKADEMIK.KELANCARAN),
    catatan: teks_(data, 'catatan', 'Catatan', { maks: 500, baris: true })
  };
}

/** Santri tujuan isian: binaan sendiri untuk ustadz; Admin boleh santri mana pun yang ada. */
function santriIsian_(data, lama, hak, binaan) {
  const id = String(data.santri_id || '');
  if (!id) throw galatIsian_('santri_id', 'Pilih santri.');
  if (hak === 'admin') {
    if ((!lama || id !== lama.santri_id) && !santriAda_(id)) throw galatIsian_('santri_id', 'Santri tidak ditemukan.');
  } else if (!binaan[id]) {
    throw galatDitolak_();
  }
  return id;
}

/** Tambah atau ubah satu baris isian ber-santri (setoran dan catatan). */
function simpanIsian_(konteks, opsi) {
  const aktor = konteks.sesi.akunId;
  let id;
  if (opsi.lama) {
    id = opsi.lama.id;
    const ubah = {};
    ubah[id] = opsi.isi;
    dbUbah_(opsi.sheet, ubah, aktor, { potongan: opsi.potongan });
  } else {
    id = dbTambah_(opsi.sheet, [opsi.isi], aktor)[0].id;
  }
  if (opsi.hak === 'admin') catatAudit_(aktor, 'koreksi_' + opsi.jenis, opsi.sheet, id, opsi.alasan);
  selesaiUbah_(['akademik']);
  if (unit_() === 'supreme' && opsi.sheet === 'CatatanSantri') {
    antreCatatan_(id, opsi.isi.santri_id, aktor);
    sinkronSetelahJawab_(konteks);
  }
  const dibuat = opsi.lama ? opsi.lama.dibuat_pada : sekarang_();
  return { id: id, ubahSampai: opsi.hak === 'admin' ? '' : waktuTeks_(new Date(batasUbah_({ dibuat_pada: dibuat }))) };
}

function apiSetoranSimpan_(konteks, data) {
  const sesi = konteks.sesi;
  const id = String(data.id || '');
  const binaan = binaanSendiri_(sesi, 'tahfizh');
  let lama = null;
  let potongan = null;
  let hak = 'sendiri';
  if (id) {
    potongan = potonganId_('SetoranHafalan', id);
    lama = barisPotongan_(potongan, id);
    hak = hakUbah_(sesi, lama, function () { return !!binaan[lama.santri_id]; });
  } else if (!punyaPeran_(sesi, ['ustadz_tahfizh'])) {
    throw new GalatApp('Admin hanya mengoreksi data yang sudah ada.', 'DITOLAK');
  }
  const santriId = santriIsian_(data, lama, hak, binaan);
  const isi = Object.assign({ tanggal: tanggalIsian_(data, lama, hak === 'admin'), santri_id: santriId }, isianSetoran_(data));
  if (!lama) isi.jenis = 'Ziyadah';
  return simpanIsian_(konteks, {
    sheet: 'SetoranHafalan', jenis: 'setoran', isi: isi, lama: lama, potongan: potongan,
    hak: hak, alasan: hak === 'admin' ? alasan_(data) : ''
  });
}

/* ---------- Catatan santri ---------- */

function apiCatatanData_(konteks, data) {
  const sesi = konteks.sesi;
  const tugas = pilihan_(data, 'tugas', 'tugas', Object.keys(AKADEMIK.PERAN_TUGAS));
  const peran = AKADEMIK.PERAN_TUGAS[tugas];
  if (!punyaPeran_(sesi, [peran])) throw galatDitolak_();
  const r = rentang_(data, AKADEMIK.RENTANG_HARI);
  return cacheAkademik_(konteks, 'catatan', [tugas, r.dari, r.sampai], function () {
    const milik = binaanSendiri_(sesi, tugas);
    const halaqah = petaHalaqahTampil_();
    const santri = santriTugas_(sesi, tugas)
      .map(function (s) { return ringkasSantri_(s, halaqah, milik[s.id]); }).sort(urutNama_);
    const pegawai = namaSemua_('Pegawai');
    const namaSantri = namaSantriSemua_();
    const catatan = dbSejak_('CatatanSantri', r.dari)
      .filter(function (c) {
        return c.peran_penulis === peran && dalamRentang_(c, r) && c.penulis_id === sesi.pegawaiId;
      })
      .map(function (c) {
        const h = bentukCatatan_(c, pegawai);
        h.santri = namaSantri[c.santri_id] || '';
        h.ubahSampai = milik[c.santri_id] ? ubahSampai_(sesi, c) : '';
        return h;
      }).sort(urutTerbaru_);
    return { hariIni: r.hariIni, dari: r.dari, sampai: r.sampai, tugas: tugas, santri: santri, catatan: catatan };
  });
}

function apiCatatanSimpan_(konteks, data) {
  const sesi = konteks.sesi;
  const id = String(data.id || '');
  let lama = null;
  let potongan = null;
  let hak = 'sendiri';
  let tugas = '';
  let binaan = Object.create(null);
  if (id) {
    potongan = potonganId_('CatatanSantri', id);
    lama = barisPotongan_(potongan, id);
    // Catatan Taklim di unit hanyalah salinan dari Supreme; koreksinya dilakukan di Supreme.
    if (lama && unit_() !== 'supreme' && lama.peran_penulis === 'ustadz_taklim') {
      throw new GalatApp('Catatan Taklim dikoreksi lewat menu Supreme.', 'DITOLAK');
    }
    tugas = Object.keys(AKADEMIK.PERAN_TUGAS).filter(function (t) { return !!lama && AKADEMIK.PERAN_TUGAS[t] === lama.peran_penulis; })[0] || '';
    if (tugas) binaan = binaanSendiri_(sesi, tugas);
    hak = hakUbah_(sesi, lama, function () { return !!binaan[lama.santri_id]; });
  } else {
    if (!punyaPeran_(sesi, ['ustadz_tahfizh', 'ustadz_taklim', 'musyrif'])) {
      throw new GalatApp('Admin hanya mengoreksi data yang sudah ada.', 'DITOLAK');
    }
    tugas = pilihan_(data, 'tugas', 'tugas', Object.keys(AKADEMIK.PERAN_TUGAS));
    if (!punyaPeran_(sesi, [AKADEMIK.PERAN_TUGAS[tugas]])) throw galatDitolak_();
    binaan = binaanSendiri_(sesi, tugas);
  }
  const santriId = santriIsian_(data, lama, hak, binaan);
  const isi = {
    tanggal: tanggalIsian_(data, lama, hak === 'admin'),
    santri_id: santriId,
    sifat: pilihan_(data, 'sifat', 'sifat catatan', AKADEMIK.SIFAT),
    isi: teks_(data, 'isi', 'Isi catatan', { wajib: true, maks: 500, baris: true })
  };
  if (!lama) {
    isi.penulis_id = sesi.pegawaiId;
    isi.peran_penulis = AKADEMIK.PERAN_TUGAS[tugas];
  }
  return simpanIsian_(konteks, {
    sheet: 'CatatanSantri', jenis: 'catatan', isi: isi, lama: lama, potongan: potongan,
    hak: hak, alasan: hak === 'admin' ? alasan_(data) : ''
  });
}

/* ---------- Absen taklim ---------- */

/** { sesiId: [baris absen] } untuk sumber 'taklim' pada sesi yang diminta. */
function absenPerSesi_(dari, sesiDicari) {
  const peta = Object.create(null);
  dbSejak_('Absen', dari).forEach(function (a) {
    if (a.sumber !== 'taklim' || !sesiDicari[a.sesi_id]) return;
    (peta[a.sesi_id] = peta[a.sesi_id] || []).push(a);
  });
  return peta;
}

function daftarSesi_(r, kelasTerlihat) {
  return dbSejak_('SesiTaklim', r.dari).filter(function (s) {
    return (!kelasTerlihat || kelasTerlihat[s.kelas_id]) && dalamRentang_(s, r);
  });
}

function bentukSesi_(daftar, dari, pengisi) {
  const dicari = Object.create(null);
  daftar.forEach(function (s) { dicari[s.id] = true; });
  const absen = absenPerSesi_(dari, dicari);
  return daftar.map(function (s) {
    return {
      id: s.id, tanggal: s.tanggal.substring(0, 10), sesi: s.sesi, materi: s.materi, kelasId: s.kelas_id,
      penulis: pengisi[s.dibuat_oleh] || s.pengisi_nama || 'Petugas', dibuat: s.dibuat_pada, diubah: s.diubah_pada,
      absen: (absen[s.id] || []).map(function (a) { return [a.santri_id, a.status, a.keterangan]; })
    };
  });
}

function apiTaklimData_(konteks, data) {
  const sesi = konteks.sesi;
  const r = rentang_(data, AKADEMIK.RENTANG_HARI);
  return cacheAkademik_(konteks, 'taklim', [r.dari, r.sampai], function () {
    const halaqah = petaHalaqahTampil_();
    const aktif = petaSantriAktif_();
    const anggota = Object.create(null);
    dbLihat_('AnggotaKelas').forEach(function (a) {
      if (aktif[a.santri_id]) (anggota[a.kelas_id] = anggota[a.kelas_id] || []).push(a.santri_id);
    });
    const mengajar = punyaPeran_(sesi, ['ustadz_taklim']);
    const kelas = dbSemua_('KelasKitab')
      .map(function (k) {
        return { id: k.id, nama: k.nama, level: k.level, milik: mengajar && k.pengajar_id === sesi.pegawaiId, anggota: anggota[k.id] || [] };
      })
      .filter(function (k) { return k.milik; })
      .sort(urutNama_);
    const terlihat = Object.create(null);
    const santriMilik = binaanSendiri_(sesi, 'taklim');
    const ikut = Object.create(null);
    kelas.forEach(function (k) {
      terlihat[k.id] = true;
      k.anggota.forEach(function (id) { ikut[id] = true; });
    });
    const santri = Object.keys(ikut)
      .map(function (id) { return ringkasSantri_(aktif[id], halaqah, santriMilik[id]); }).sort(urutNama_);
    const pengisi = namaPengisi_();
    const mentah = daftarSesi_(r, terlihat);
    const perId = Object.create(null);
    mentah.forEach(function (s) { perId[s.id] = s; });
    const daftar = bentukSesi_(mentah, r.dari, pengisi).sort(urutTerbaru_);
    // Santri yang sudah pindah kelas atau nonaktif tetap bernama di riwayat.
    const namaSantri = namaSantriSemua_();
    const lain = {};
    daftar.forEach(function (s) {
      s.ubahSampai = santriMilik && kelas.some(function (k) { return k.id === s.kelasId && k.milik; })
        ? ubahSampai_(sesi, perId[s.id]) : '';
      s.absen.forEach(function (a) { if (!ikut[a[0]]) lain[a[0]] = namaSantri[a[0]] || ''; });
    });
    return {
      hariIni: r.hariIni, dari: r.dari, sampai: r.sampai, santri: santri, kelas: kelas, sesi: daftar, lain: lain,
      catatanHariIni: catatanHariIni_(sesi, 'ustadz_taklim', r.hariIni)
    };
  });
}

/** Daftar absen dari formulir: santri unik, status dikenal, keterangan hanya untuk yang tidak hadir. */
function isianAbsen_(data) {
  const mentah = data.absen;
  if (!Array.isArray(mentah) || !mentah.length || mentah.length > 200) throw galatIsian_('absen', 'Daftar absen tidak valid.');
  const sudah = Object.create(null);
  return mentah.map(function (a) {
    if (!a || typeof a !== 'object') throw galatIsian_('absen', 'Daftar absen tidak valid.');
    const id = String(a.santri_id || '');
    if (!id || sudah[id]) throw galatIsian_('absen', 'Daftar absen tidak valid.');
    sudah[id] = true;
    const status = pilihan_(a, 'status', 'status kehadiran', AKADEMIK.STATUS_ABSEN);
    return { santri_id: id, status: status, keterangan: status === 'Hadir' ? '' : teks_(a, 'keterangan', 'Keterangan', { maks: 200 }) };
  });
}

/** Satu absen per kelas, tanggal, dan sesi. */
function tolakSesiGanda_(kelasId, tanggal, namaSesi, kecualiId) {
  const ganda = dbSejak_('SesiTaklim', tanggal).filter(function (s) {
    return s.id !== kecualiId && s.kelas_id === kelasId && s.tanggal.substring(0, 10) === tanggal && s.sesi === namaSesi;
  })[0];
  if (ganda) {
    const nama = namaPengisi_()[ganda.dibuat_oleh] || 'petugas lain';
    const galat = new GalatApp('Absen sesi ' + namaSesi + ' tanggal ini sudah diisi oleh ' + nama + '. Buka lewat Rekap untuk melihatnya.', 'SUDAH_ADA');
    galat.isian = 'sesi';
    throw galat;
  }
}

function apiAbsenSimpan_(konteks, data) {
  const sesi = konteks.sesi;
  const aktor = sesi.akunId;
  const id = String(data.id || '');
  const mengajar = function (kelas) { return !!kelas && kelas.pengajar_id === sesi.pegawaiId && punyaPeran_(sesi, ['ustadz_taklim']); };
  let lama = null;
  let potonganSesi = null;
  let kelas = null;
  let hak = 'sendiri';
  if (id) {
    potonganSesi = potonganId_('SesiTaklim', id);
    lama = barisPotongan_(potonganSesi, id);
    kelas = lama ? dbCari_('KelasKitab', lama.kelas_id) : null;
    hak = hakUbah_(sesi, lama, function () { return mengajar(kelas); });
    if (data.kelas_id && String(data.kelas_id) !== lama.kelas_id) {
      throw galatIsian_('kelas_id', 'Kelas pada absen yang sudah tersimpan tidak bisa diganti.');
    }
  } else {
    if (!punyaPeran_(sesi, ['ustadz_taklim'])) throw new GalatApp('Admin hanya mengoreksi data yang sudah ada.', 'DITOLAK');
    kelas = dbCari_('KelasKitab', String(data.kelas_id || ''));
    if (!mengajar(kelas)) throw galatDitolak_();
  }
  const kelasId = lama ? lama.kelas_id : kelas.id;
  const alasan = hak === 'admin' ? alasan_(data) : '';
  const isi = {
    tanggal: tanggalIsian_(data, lama, hak === 'admin'),
    sesi: pilihan_(data, 'sesi', 'sesi', AKADEMIK.SESI),
    materi: teks_(data, 'materi', 'Materi', { wajib: true, maks: 150 })
  };
  const daftar = isianAbsen_(data);
  if (!lama || isi.tanggal !== lama.tanggal.substring(0, 10) || isi.sesi !== lama.sesi) {
    tolakSesiGanda_(kelasId, isi.tanggal, isi.sesi, id);
  }

  const aktif = petaSantriAktif_();
  const anggota = Object.create(null);
  dbLihat_('AnggotaKelas').forEach(function (a) { if (a.kelas_id === kelasId && aktif[a.santri_id]) anggota[a.santri_id] = true; });

  const sesiId = lama ? lama.id : idBaru_();
  let potonganAbsen = null;
  const tercatat = Object.create(null);
  if (lama) {
    potonganAbsen = potonganSejak_('Absen', lama.dibuat_pada.substring(0, 10));
    potonganAbsen.baris.forEach(function (a) {
      if (!a.dihapus_pada && a.sumber === 'taklim' && a.sesi_id === sesiId) tercatat[a.santri_id] = a;
    });
  }

  const ubah = {};
  const baru = [];
  daftar.forEach(function (a) {
    const ada = tercatat[a.santri_id];
    if (ada) {
      if (ada.status !== a.status || ada.keterangan !== a.keterangan) ubah[ada.id] = { status: a.status, keterangan: a.keterangan };
      return;
    }
    if (!anggota[a.santri_id]) throw galatIsian_('absen', 'Anggota kelas sudah berubah. Muat ulang halaman.');
    baru.push(Object.assign({ sumber: 'taklim', sesi_id: sesiId }, a));
  });
  // Absen baru harus memuat seluruh anggota kelas.
  if (!lama && baru.length !== Object.keys(anggota).length) {
    throw galatIsian_('absen', 'Anggota kelas sudah berubah. Muat ulang halaman.');
  }

  if (potonganAbsen) dbUbah_('Absen', ubah, aktor, { potongan: potonganAbsen });
  // Baris absen ditulis lebih dulu: bila terputus, tidak ada sesi tanpa daftar hadir.
  dbTambah_('Absen', baru, aktor);
  if (lama) {
    const perubahan = {};
    perubahan[sesiId] = isi;
    dbUbah_('SesiTaklim', perubahan, aktor, { potongan: potonganSesi });
  } else {
    dbTambah_('SesiTaklim', [Object.assign({ id: sesiId, kelas_id: kelasId, pengajar_id: kelas.pengajar_id }, isi)], aktor);
  }
  if (hak === 'admin') catatAudit_(aktor, 'koreksi_absen', 'SesiTaklim', sesiId, alasan);
  selesaiUbah_(['akademik']);
  const dibuat = lama ? lama.dibuat_pada : sekarang_();
  if (unit_() === 'supreme') {
    antreSesi_(sesiId, dibuat, aktor);
    sinkronSetelahJawab_(konteks);
  }
  return { id: sesiId, ubahSampai: hak === 'admin' ? '' : waktuTeks_(new Date(batasUbah_({ dibuat_pada: dibuat }))) };
}

/* ---------- Portal wali ---------- */

/** Data akademik satu anak untuk satu bulan, ditambah isian terbaru untuk Beranda. */
function apiAnakAkademik_(konteks, data) {
  const id = String(data.santriId || '');
  // Ditolak sebelum data apa pun dibaca, baik santrinya ada maupun tidak.
  if (konteks.sesi.anak.indexOf(id) === -1) throw galatDitolak_();
  const hariIni = hariIni_();
  const bulan = String(data.bulan || hariIni.substring(0, 7));
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(bulan) || bulan > hariIni.substring(0, 7)) {
    throw galatIsian_('bulan', 'Bulan tidak valid.');
  }
  return cacheAkademik_(konteks, 'anak', [id, bulan], function () {
    const s = dbCari_('Santri', id);
    const batasBaru = geserHari_(hariIni, -AKADEMIK.TERBARU_HARI);
    const awalBulan = bulan + '-01';
    const dari = awalBulan < batasBaru ? awalBulan : batasBaru;
    const milik = function (b) { return b.santri_id === id; };
    const diBulan = function (b) { return b.tanggal.substring(0, 7) === bulan; };
    const baru = function (b) { return b.tanggal >= batasBaru; };

    const pengisi = namaPengisi_();
    const pegawai = namaSemua_('Pegawai');
    const setoran = dbSejak_('SetoranHafalan', dari).filter(milik)
      .map(function (b) {
        const h = bentukSetoran_(b, pengisi);
        delete h.santriId;
        delete h.diubah;
        return h;
      }).sort(urutTerbaru_);
    const catatan = dbSejak_('CatatanSantri', dari).filter(milik)
      .map(function (b) {
        const h = bentukCatatan_(b, pegawai);
        delete h.santriId;
        delete h.diubah;
        return h;
      }).sort(urutTerbaru_);

    const sesiPeta = Object.create(null);
    dbSejak_('SesiTaklim', awalBulan).forEach(function (x) { if (diBulan(x)) sesiPeta[x.id] = x; });
    const kelas = namaSemua_('KelasKitab');
    const absen = dbSejak_('Absen', awalBulan)
      .filter(function (a) { return milik(a) && a.sumber === 'taklim' && sesiPeta[a.sesi_id]; })
      .map(function (a) {
        const x = sesiPeta[a.sesi_id];
        return {
          id: a.id, sumber: 'taklim', tanggal: x.tanggal.substring(0, 10), sesi: x.sesi, materi: x.materi,
          kelas: kelas[x.kelas_id] || '', status: a.status, keterangan: a.keterangan,
          penulis: pengisi[x.dibuat_oleh] || x.pengisi_nama || 'Petugas', dibuat: x.dibuat_pada
        };
      })
      .concat(absenAsramaAnak_(id, awalBulan, diBulan, pengisi))
      .sort(urutTerbaru_);

    return {
      hariIni: hariIni, bulan: bulan,
      santri: { id: id, nama: s.nama, totalJuz: s.total_juz, halaqah: petaNama_('Halaqah')[s.halaqah_id] || '' },
      setoran: setoran.filter(diBulan), absen: absen, catatan: catatan.filter(diBulan),
      terbaru: { setoran: setoran.filter(baru).slice(0, 3), catatan: catatan.filter(baru).slice(0, 3) }
    };
  });
}

/** Kehadiran satu anak pada kegiatan asrama. Uraian dan foto laporan memuat santri lain, jadi tidak dikirim. */
function absenAsramaAnak_(id, awalBulan, diBulan, pengisi) {
  const laporan = Object.create(null);
  dbSejak_('LaporanKegiatan', awalBulan).forEach(function (x) { if (diBulan(x)) laporan[x.id] = x; });
  const asrama = namaSemua_('Asrama');
  return dbSejak_('Absen', awalBulan)
    .filter(function (a) { return a.santri_id === id && a.sumber === 'asrama' && laporan[a.sesi_id]; })
    .map(function (a) {
      const x = laporan[a.sesi_id];
      return {
        id: a.id, sumber: 'asrama', tanggal: x.tanggal.substring(0, 10), sesi: x.waktu, materi: x.kegiatan,
        kelas: asrama[x.asrama_id] || '', status: a.status, keterangan: a.keterangan,
        penulis: pengisi[x.dibuat_oleh] || 'Petugas', dibuat: x.dibuat_pada
      };
    });
}

/* ---------- Rekap dan koreksi Admin ---------- */

function apiRekapAkademik_(konteks, data) {
  if (unit_() === 'supreme') return rekapTaklimSupreme_(konteks, data);
  const jenis = pilihan_(data, 'jenis', 'jenis data', ['hafalan', 'absen', 'catatan']);
  const r = rentang_(data, AKADEMIK.RENTANG_REKAP_HARI);
  return cacheAkademik_(konteks, 'rekap', [jenis, r.dari, r.sampai], function () {
    const halaqah = namaSemua_('Halaqah');
    const semuaSantri = dbSemua_('Santri', { termasukDihapus: true });
    const perId = Object.create(null);
    semuaSantri.forEach(function (s) { perId[s.id] = s; });
    const namaSantri = function (id) { return perId[id] ? perId[id].nama : ''; };
    const pilihanSantri = semuaSantri.filter(function (s) { return !s.dihapus_pada; })
      .map(function (s) { return ringkasSantri_(s, halaqah, false); }).sort(urutNama_);
    const hasil = { jenis: jenis, hariIni: r.hariIni, dari: r.dari, sampai: r.sampai };

    if (jenis === 'hafalan') {
      const pengisi = namaPengisi_();
      hasil.santri = pilihanSantri;
      hasil.baris = dbSejak_('SetoranHafalan', r.dari).filter(function (b) { return dalamRentang_(b, r); })
        .map(function (b) {
          const h = bentukSetoran_(b, pengisi);
          h.santri = namaSantri(b.santri_id);
          h.halaqah = perId[b.santri_id] ? halaqah[perId[b.santri_id].halaqah_id] || '' : '';
          return h;
        }).sort(urutTerbaru_);
      return hasil;
    }
    if (jenis === 'catatan') {
      const pegawai = namaSemua_('Pegawai');
      hasil.santri = pilihanSantri;
      hasil.baris = dbSejak_('CatatanSantri', r.dari).filter(function (b) { return dalamRentang_(b, r); })
        .map(function (b) {
          const h = bentukCatatan_(b, pegawai);
          h.santri = namaSantri(b.santri_id);
          return h;
        }).sort(urutTerbaru_);
      return hasil;
    }
    const kelas = namaSemua_('KelasKitab');
    hasil.baris = bentukSesi_(daftarSesi_(r, null), r.dari, namaPengisi_())
      .map(function (s) { s.kelas = kelas[s.kelasId] || ''; return s; }).sort(urutTerbaru_);
    hasil.namaSantri = {};
    hasil.baris.forEach(function (s) { s.absen.forEach(function (a) { hasil.namaSantri[a[0]] = namaSantri(a[0]); }); });
    return hasil;
  });
}

function apiAkademikSembunyikan_(konteks, data) {
  const aktor = konteks.sesi.akunId;
  const supreme = unit_() === 'supreme';
  const entitas = pilihan_(data, 'entitas', 'jenis data', supreme ? ['sesi', 'catatan'] : ['setoran', 'catatan']);
  const sheet = { setoran: 'SetoranHafalan', sesi: 'SesiTaklim', catatan: 'CatatanSantri' }[entitas];
  const id = String(data.id || '');
  const potongan = potonganId_(sheet, id);
  const baris = barisPotongan_(potongan, id);
  if (!baris) throw new GalatApp('Data tidak ditemukan. Muat ulang halaman.', 'TIDAK_ADA');
  if (!supreme && entitas === 'catatan' && baris.peran_penulis === 'ustadz_taklim') {
    throw new GalatApp('Catatan Taklim disembunyikan lewat menu Supreme.', 'DITOLAK');
  }
  const alasan = alasan_(data);
  if (entitas === 'sesi') {
    const absen = potonganSejak_('Absen', baris.dibuat_pada.substring(0, 10));
    const ids = absen.baris
      .filter(function (a) { return !a.dihapus_pada && a.sumber === 'taklim' && a.sesi_id === id; })
      .map(function (a) { return a.id; });
    dbHapusLunak_('Absen', ids, aktor, { potongan: absen });
  }
  dbHapusLunak_(sheet, [id], aktor, { potongan: potongan });
  catatAudit_(aktor, 'sembunyikan_' + entitas, sheet, id, alasan);
  selesaiUbah_(['akademik']);
  if (supreme) {
    if (entitas === 'sesi') antreSesi_(id, baris.dibuat_pada, aktor); else antreCatatan_(id, baris.santri_id, aktor);
    sinkronSetelahJawab_(konteks);
  }
  return true;
}
