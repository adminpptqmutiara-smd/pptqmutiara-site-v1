/**
 * Sisi unit (putra dan putri) untuk Taklim gabungan: menerima salinan dari server Supreme.
 * Semua tindakan ini hanya bisa dipanggil lewat kanal antar server oleh Supreme, bertanda tangan,
 * dan aman diulang: baris dicari dengan kunci sendiri (id sesi + id santri, id catatan, id kelas),
 * bukan ditambah buta. Unit hanya menyimpan baris santrinya sendiri.
 */
const POLA_ID_TAKLIM_ = /^[A-Za-z0-9-]{8,40}$/;

function isiTaklimWajib_(kondisi, pesan) {
  if (!kondisi) throw new GalatApp(pesan || 'Isi kiriman tidak valid.', 'TIDAK_VALID');
}

function teksTaklim_(nilai, maks) {
  const s = String(nilai === undefined || nilai === null ? '' : nilai).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim();
  isiTaklimWajib_(s.length <= maks);
  return s;
}

function tanggalTaklim_(nilai) {
  const s = String(nilai || '');
  isiTaklimWajib_(/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s));
  return s;
}

function kelasTaklim_(k) {
  isiTaklimWajib_(k && typeof k === 'object' && POLA_ID_TAKLIM_.test(String(k.id || '')));
  return { id: String(k.id), nama: teksTaklim_(k.nama, 60) || 'Kelas', level: teksTaklim_(k.level, 40), pengajar_nama: teksTaklim_(k.pengajar_nama, 80) };
}

/** Salin satu kelas ke KelasKitab unit (baca saja bagi Admin unit). */
function salinKelas_(kelas, aktor) {
  const ada = dbSemua_('KelasKitab', { termasukDihapus: true }).filter(function (x) { return x.id === kelas.id; })[0];
  if (!ada) {
    dbTambah_('KelasKitab', [{ id: kelas.id, nama: kelas.nama, level: kelas.level, pengajar_id: '', pengajar_nama: kelas.pengajar_nama }], aktor);
    return;
  }
  const beda = ada.nama !== kelas.nama || ada.level !== kelas.level || ada.pengajar_nama !== kelas.pengajar_nama || ada.pengajar_id !== '' || ada.dihapus_pada;
  if (beda) {
    dbUbah_('KelasKitab', { [ada.id]: { nama: kelas.nama, level: kelas.level, pengajar_id: '', pengajar_nama: kelas.pengajar_nama, dihapus_pada: '' } }, aktor);
  }
}

function santriUnitAktif_() {
  const peta = Object.create(null);
  dbLihat_('Santri').forEach(function (s) { if (s.status === 'Aktif') peta[s.id] = s; });
  return peta;
}

/** Sesi absen satu kelas beserta kehadiran santri unit ini. Idempotent. */
function layananTaklimSesi_(asal, isi) {
  const s = isi.sesi;
  isiTaklimWajib_(s && typeof s === 'object' && POLA_ID_TAKLIM_.test(String(s.id || '')));
  const sesi = {
    id: String(s.id), tanggal: tanggalTaklim_(s.tanggal), sesi: String(s.sesi || ''), materi: teksTaklim_(s.materi, 150),
    kelas_id: String(s.kelas_id || ''), pengisi_nama: teksTaklim_(s.pengisi_nama, 80), disembunyikan: s.disembunyikan === true
  };
  isiTaklimWajib_(AKADEMIK.SESI.indexOf(sesi.sesi) !== -1 && POLA_ID_TAKLIM_.test(sesi.kelas_id));
  const kelas = kelasTaklim_(isi.kelas);
  isiTaklimWajib_(kelas.id === sesi.kelas_id);
  isiTaklimWajib_(Array.isArray(isi.absen) && isi.absen.length <= 300);
  const sudah = Object.create(null);
  const absen = isi.absen.map(function (a) {
    isiTaklimWajib_(a && typeof a === 'object' && POLA_ID_TAKLIM_.test(String(a.santri_id || '')) && !sudah[a.santri_id]);
    sudah[a.santri_id] = true;
    isiTaklimWajib_(AKADEMIK.STATUS_ABSEN.indexOf(a.status) !== -1);
    return { santri_id: String(a.santri_id), status: a.status, keterangan: a.status === 'Hadir' ? '' : teksTaklim_(a.keterangan, 200) };
  });
  const aktor = 'supreme';
  return dalamLock_(function () {
    dbReset_();
    const aktif = santriUnitAktif_();
    const lama = dbSemua_('SesiTaklim', { termasukDihapus: true }).filter(function (x) { return x.id === sesi.id; })[0];
    if (!lama && sesi.disembunyikan) return { absen: 0, dilewati: 0 };
    salinKelas_(kelas, aktor);
    // Baris sesi ditulis lebih dulu: tanggal buatnya dipakai untuk menemukan baris absen pada pengiriman ulang.
    const isiSesi = { tanggal: sesi.tanggal, sesi: sesi.sesi, materi: sesi.materi, kelas_id: sesi.kelas_id, pengajar_id: '', pengisi_nama: sesi.pengisi_nama };
    let dibuat;
    if (lama) {
      dibuat = lama.dibuat_pada;
      dbUbah_('SesiTaklim', { [lama.id]: Object.assign({}, isiSesi, { dihapus_pada: sesi.disembunyikan ? (lama.dihapus_pada || sekarang_()) : '' }) }, aktor);
    } else {
      dibuat = dbTambah_('SesiTaklim', [Object.assign({ id: sesi.id }, isiSesi)], aktor)[0].dibuat_pada;
    }
    const potongan = potonganSejak_('Absen', dibuat.substring(0, 10));
    const ada = Object.create(null);
    potongan.baris.forEach(function (a) {
      if (a.sumber === 'taklim' && a.sesi_id === sesi.id) (ada[a.santri_id] = ada[a.santri_id] || []).push(a);
    });
    const ubah = {};
    const hapus = [];
    const baru = [];
    let dilewati = 0;
    const kini = Object.create(null);
    if (!sesi.disembunyikan) {
      absen.forEach(function (a) {
        if (!aktif[a.santri_id]) { dilewati++; return; }
        kini[a.santri_id] = true;
        const punya = (ada[a.santri_id] || []).filter(function (x) { return !x.dihapus_pada; });
        if (punya.length) {
          if (punya[0].status !== a.status || punya[0].keterangan !== a.keterangan) ubah[punya[0].id] = { status: a.status, keterangan: a.keterangan };
          // Sisa baris kembar (tidak seharusnya ada) disembunyikan.
          punya.slice(1).forEach(function (x) { hapus.push(x.id); });
        } else {
          baru.push({ sumber: 'taklim', sesi_id: sesi.id, santri_id: a.santri_id, status: a.status, keterangan: a.keterangan });
        }
      });
    }
    Object.keys(ada).forEach(function (id) {
      if (kini[id]) return;
      ada[id].forEach(function (x) { if (!x.dihapus_pada) hapus.push(x.id); });
    });
    if (Object.keys(ubah).length) dbUbah_('Absen', ubah, aktor, { potongan: potongan });
    if (hapus.length) dbHapusLunak_('Absen', hapus, aktor, { potongan: potonganSejak_('Absen', dibuat.substring(0, 10)) });
    dbTambah_('Absen', baru, aktor);
    selesaiUbah_(['akademik', 'induk']);
    return { absen: baru.length + Object.keys(ubah).length, dilewati: dilewati };
  });
}

/** Salinan penuh daftar kelas dan anggotanya yang berasal dari unit ini. */
function layananTaklimKelas_(asal, isi) {
  isiTaklimWajib_(Array.isArray(isi.kelas) && isi.kelas.length <= 200 && Array.isArray(isi.anggota) && isi.anggota.length <= 4000);
  const kelas = isi.kelas.map(kelasTaklim_);
  const ada = Object.create(null);
  kelas.forEach(function (k) { ada[k.id] = true; });
  const sudah = Object.create(null);
  const anggota = isi.anggota.map(function (a) {
    isiTaklimWajib_(a && typeof a === 'object' && ada[String(a.kelas_id)] && POLA_ID_TAKLIM_.test(String(a.santri_id || '')));
    const kunci = a.kelas_id + '|' + a.santri_id;
    isiTaklimWajib_(!sudah[kunci]);
    sudah[kunci] = true;
    return { kelas_id: String(a.kelas_id), santri_id: String(a.santri_id), nama: teksTaklim_(a.nama, 100) };
  });
  const aktor = 'supreme';
  return dalamLock_(function () {
    dbReset_();
    const aktif = santriUnitAktif_();
    kelas.forEach(function (k) { salinKelas_(k, aktor); });
    // Kelas lama yang tidak lagi ada di Supreme (termasuk data uji sebelum pindah) disembunyikan; riwayatnya tetap terbaca.
    const hilang = dbSemua_('KelasKitab').filter(function (k) { return !ada[k.id]; }).map(function (k) { return k.id; });
    if (hilang.length) dbHapusLunak_('KelasKitab', hilang, aktor);
    const terpilih = Object.create(null);
    const tambah = [];
    const ubah = {};
    const buang = [];
    const sekarang = Object.create(null);
    anggota.forEach(function (a) { if (aktif[a.santri_id]) sekarang[a.kelas_id + '|' + a.santri_id] = a; });
    dbSemua_('AnggotaKelas').forEach(function (a) {
      const kunci = a.kelas_id + '|' + a.santri_id;
      const baru = sekarang[kunci];
      if (!baru || terpilih[kunci]) { buang.push(a.id); return; }
      terpilih[kunci] = true;
      if (a.nama !== baru.nama) ubah[a.id] = { nama: baru.nama };
    });
    Object.keys(sekarang).forEach(function (kunci) {
      if (!terpilih[kunci]) tambah.push({ kelas_id: sekarang[kunci].kelas_id, santri_id: sekarang[kunci].santri_id, nama: sekarang[kunci].nama });
    });
    if (buang.length) dbHapusLunak_('AnggotaKelas', buang, aktor);
    dbUbah_('AnggotaKelas', ubah, aktor);
    dbTambah_('AnggotaKelas', tambah, aktor);
    selesaiUbah_(['akademik', 'induk']);
    return { kelas: kelas.length, anggota: Object.keys(sekarang).length };
  });
}

/** Catatan Ustadz Taklim untuk satu santri unit ini. */
function layananTaklimCatatan_(asal, isi) {
  const c = isi.catatan;
  isiTaklimWajib_(c && typeof c === 'object' && POLA_ID_TAKLIM_.test(String(c.id || '')) && POLA_ID_TAKLIM_.test(String(c.santri_id || '')));
  const catatan = {
    tanggal: tanggalTaklim_(c.tanggal), santri_id: String(c.santri_id), isi: teksTaklim_(c.isi, 500),
    sifat: String(c.sifat || ''), penulis_nama: teksTaklim_(c.penulis_nama, 80) || 'Ustadz Taklim'
  };
  isiTaklimWajib_(AKADEMIK.SIFAT.indexOf(catatan.sifat) !== -1 && catatan.isi);
  const aktor = 'supreme';
  return dalamLock_(function () {
    dbReset_();
    const lama = dbSemua_('CatatanSantri', { termasukDihapus: true }).filter(function (x) { return x.id === String(c.id); })[0];
    const hilang = c.disembunyikan === true;
    if (!lama && hilang) return { catatan: 0 };
    if (!santriUnitAktif_()[catatan.santri_id]) return { catatan: 0, dilewati: 1 };
    const isiBaris = { tanggal: catatan.tanggal, santri_id: catatan.santri_id, isi: catatan.isi, sifat: catatan.sifat, penulis_id: '', peran_penulis: 'ustadz_taklim', penulis_nama: catatan.penulis_nama };
    if (lama) {
      dbUbah_('CatatanSantri', { [lama.id]: Object.assign({}, isiBaris, { dihapus_pada: hilang ? (lama.dihapus_pada || sekarang_()) : '' }) }, aktor);
    } else {
      dbTambah_('CatatanSantri', [Object.assign({ id: String(c.id) }, isiBaris)], aktor);
    }
    selesaiUbah_(['akademik']);
    return { catatan: 1 };
  });
}

/** Santri aktif unit ini untuk memilih anggota kelas di Supreme. Tanpa data wali, alamat, atau foto. */
function layananSantriDaftar_() {
  const santri = dbLihat_('Santri').filter(function (s) { return s.status === 'Aktif'; })
    .map(function (s) { return { id: s.id, nama: s.nama, nis: s.nis || '' }; })
    .sort(function (a, b) { return a.nama.localeCompare(b.nama, 'id'); });
  return { unit: unit_(), santri: santri.slice(0, 3000) };
}
