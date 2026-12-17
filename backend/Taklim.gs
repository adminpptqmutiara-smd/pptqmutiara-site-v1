/**
 * Taklim gabungan (tahap 9B).
 *
 * Server Supreme memegang akun guru Taklim, Kelas Kitab, anggota kelas (santri putra dan putri), absen,
 * dan catatan Taklim. Setiap perubahan dikirim ke unit pemilik santri lewat antrean sinkron:
 *   - disimpan lebih dulu di SinkronTaklim (status "menunggu"),
 *   - dicoba segera setelah jawaban dikirim ke pengguna, lalu diulang tiap 5 menit sampai berhasil,
 *   - penerima di unit menyimpan dengan kunci sendiri, sehingga pengiriman ulang tidak membuat data ganda.
 * Panggilan keluar tidak pernah dilakukan di dalam lock.
 */
const SINKRON = Object.freeze({
  PER_PUTARAN: 20,
  UNIT_SANTRI: Object.freeze(['putra', 'putri']),
  AKSI: Object.freeze({ sesi: 'taklimSesi', kelas: 'taklimKelas', catatan: 'taklimCatatan' }),
  CACHE_SANTRI_DETIK: 120
});

function gabungSantri_(unit, id) {
  return unit + ':' + id;
}

/** { unit, id } dari id gabungan, atau null bila bentuknya salah. */
function pecahSantri_(gabung) {
  const m = /^(putra|putri):([A-Za-z0-9-]{8,40})$/.exec(String(gabung || ''));
  return m ? { unit: m[1], id: m[2] } : null;
}

/* ---------- Antrean sinkron (di Supreme) ---------- */

/** Tandai satu perubahan untuk dikirim ke satu unit. Dipanggil di dalam lock penulisan. */
function antreSinkron_(jenis, refId, unit, aktor) {
  const ada = dbSemua_('SinkronTaklim').filter(function (b) { return b.jenis === jenis && b.ref_id === refId && b.unit === unit; })[0];
  const isi = { status: 'menunggu', percobaan: 0, versi: idBaru_(), galat: '' };
  if (ada) {
    dbUbah_('SinkronTaklim', { [ada.id]: isi }, aktor);
  } else {
    dbTambah_('SinkronTaklim', [Object.assign({ jenis: jenis, ref_id: refId, unit: unit, terakhir: '' }, isi)], aktor);
  }
}

/** Unit-unit yang memegang santri sebuah sesi absen. */
function unitSesi_(sesiId, tanggalBuat) {
  const unit = {};
  potonganSejak_('Absen', tanggalBuat.substring(0, 10)).baris.forEach(function (a) {
    if (a.sumber === 'taklim' && a.sesi_id === sesiId) unit[unitSantri_(a.santri_id)] = true;
  });
  return Object.keys(unit);
}

/** Setelah sesi absen disimpan atau disembunyikan. */
function antreSesi_(sesiId, tanggalBuat, aktor) {
  unitSesi_(sesiId, tanggalBuat).forEach(function (u) { antreSinkron_('sesi', sesiId, u, aktor); });
}

/** Setelah Kelas Kitab atau anggotanya berubah: kedua unit menerima salinan penuh. */
function antreKelas_(aktor) {
  SINKRON.UNIT_SANTRI.forEach(function (u) { antreSinkron_('kelas', 'semua', u, aktor); });
}

function antreCatatan_(catatanId, santriId, aktor) {
  const unit = unitSantri_(santriId);
  if (SINKRON.UNIT_SANTRI.indexOf(unit) !== -1) antreSinkron_('catatan', catatanId, unit, aktor);
}

/** Jalankan setelah jawaban dikirim: sinkron tidak boleh menahan pengguna dan tidak boleh gagal ke pengguna. */
function sinkronSetelahJawab_(konteks) {
  if (unit_() !== 'supreme') return;
  konteks.setelah = konteks.setelah || [];
  konteks.setelah.push(function () { jalankanSinkron_(SINKRON.PER_PUTARAN); });
}

function namaPengajar_() {
  const peta = Object.create(null);
  dbSemua_('Pegawai', { termasukDihapus: true }).forEach(function (p) { peta[p.id] = p.nama; });
  return peta;
}

function bentukKelasSinkron_(k, pengajar) {
  return { id: k.id, nama: k.nama, level: k.level, pengajar_nama: pengajar[k.pengajar_id] || '' };
}

/** Isi kiriman untuk satu baris antrean, dibaca dari data Supreme saat ini (selalu yang terbaru). */
function muatanSinkron_(b) {
  const pengajar = namaPengajar_();
  if (b.jenis === 'kelas') {
    const kelas = dbSemua_('KelasKitab');
    const ada = {};
    kelas.forEach(function (k) { ada[k.id] = true; });
    return {
      kelas: kelas.map(function (k) { return bentukKelasSinkron_(k, pengajar); }),
      anggota: dbSemua_('AnggotaKelas')
        .filter(function (a) { return ada[a.kelas_id] && unitSantri_(a.santri_id) === b.unit; })
        .map(function (a) { return { kelas_id: a.kelas_id, santri_id: pecahSantri_(a.santri_id).id, nama: a.nama }; })
    };
  }
  if (b.jenis === 'sesi') {
    const sesi = dbSemua_('SesiTaklim', { termasukDihapus: true }).filter(function (s) { return s.id === b.ref_id; })[0];
    if (!sesi) return null;
    const kelas = dbSemua_('KelasKitab', { termasukDihapus: true }).filter(function (k) { return k.id === sesi.kelas_id; })[0];
    const pengisi = namaPengisi_();
    const absen = potonganSejak_('Absen', sesi.dibuat_pada.substring(0, 10)).baris.filter(function (a) {
      return !a.dihapus_pada && a.sumber === 'taklim' && a.sesi_id === sesi.id && unitSantri_(a.santri_id) === b.unit;
    }).map(function (a) { return { santri_id: pecahSantri_(a.santri_id).id, status: a.status, keterangan: a.keterangan }; });
    return {
      sesi: {
        id: sesi.id, tanggal: sesi.tanggal.substring(0, 10), sesi: sesi.sesi, materi: sesi.materi, kelas_id: sesi.kelas_id,
        pengisi_nama: pengisi[sesi.dibuat_oleh] || (String(sesi.dibuat_oleh).indexOf('putra:') === 0 ? 'Admin Putra' : 'Petugas'),
        disembunyikan: !!sesi.dihapus_pada
      },
      kelas: kelas ? bentukKelasSinkron_(kelas, pengajar) : { id: sesi.kelas_id, nama: 'Kelas', level: '', pengajar_nama: '' },
      absen: absen
    };
  }
  const c = dbSemua_('CatatanSantri', { termasukDihapus: true }).filter(function (x) { return x.id === b.ref_id; })[0];
  if (!c) return null;
  return {
    catatan: {
      id: c.id, tanggal: c.tanggal.substring(0, 10), santri_id: pecahSantri_(c.santri_id).id, isi: c.isi, sifat: c.sifat,
      penulis_nama: pengajar[c.penulis_id] || 'Ustadz Taklim', disembunyikan: !!c.dihapus_pada
    }
  };
}

/**
 * Kirim baris antrean yang menunggu (paling lama dulu). Aman dijalankan bersamaan dan berulang:
 * penerima menyimpan dengan kunci sendiri. Hasilnya: { terkirim, gagal, sisa }.
 */
function jalankanSinkron_(maks) {
  dbReset_();
  const menunggu = dbSemua_('SinkronTaklim').filter(function (b) { return b.status === 'menunggu'; });
  if (!menunggu.length) return { terkirim: 0, gagal: 0, sisa: 0 };
  const putaran = menunggu.slice(0, maks || SINKRON.PER_PUTARAN);
  const kirim = [];
  const hilang = [];
  putaran.forEach(function (b) {
    const isi = muatanSinkron_(b);
    if (isi === null) hilang.push(b); else kirim.push({ b: b, p: { ke: b.unit, aksi: SINKRON.AKSI[b.jenis], isi: isi } });
  });
  // Di luar lock: server unit bisa lambat atau mati.
  const hasil = kirim.length ? panggilLayananBanyak_(kirim.map(function (x) { return x.p; })) : [];
  let terkirim = 0;
  let gagal = 0;
  dalamLock_(function () {
    dbReset_();
    const saatIni = {};
    dbSemua_('SinkronTaklim').forEach(function (b) { saatIni[b.id] = b; });
    const ubah = {};
    const waktu = sekarang_();
    kirim.forEach(function (x, i) {
      const kini = saatIni[x.b.id];
      if (!kini) return;
      // Perubahan baru masuk saat pengiriman berlangsung: biarkan menunggu agar terkirim lagi.
      const basi = kini.versi !== x.b.versi;
      if (hasil[i].ok) {
        terkirim++;
        ubah[kini.id] = basi ? { terakhir: waktu } : { status: 'selesai', terakhir: waktu, galat: '' };
      } else {
        gagal++;
        ubah[kini.id] = { percobaan: (kini.percobaan || 0) + 1, terakhir: waktu, galat: String(hasil[i].galat || '').substring(0, 150) };
      }
    });
    hilang.forEach(function (b) { if (saatIni[b.id]) ubah[b.id] = { status: 'selesai', terakhir: waktu, galat: 'Data sumber tidak ada.' }; });
    dbUbah_('SinkronTaklim', ubah, 'sistem');
  });
  return { terkirim: terkirim, gagal: gagal, sisa: Math.max(0, menunggu.length - putaran.length) };
}

/** Ringkasan antrean untuk Admin. */
function ringkasSinkron_() {
  const hasil = { menunggu: 0, selesai: 0, galat: '', terakhir: '', perUnit: { putra: 0, putri: 0 } };
  dbSemua_('SinkronTaklim').forEach(function (b) {
    if (b.status === 'menunggu') {
      hasil.menunggu++;
      if (hasil.perUnit[b.unit] !== undefined) hasil.perUnit[b.unit]++;
      if (b.galat && !hasil.galat) hasil.galat = (NAMA_UNIT[b.unit] || b.unit) + ': ' + b.galat;
    } else hasil.selesai++;
    if (b.terakhir > hasil.terakhir) hasil.terakhir = b.terakhir;
  });
  return hasil;
}

/* ---------- Daftar santri dari unit ---------- */

/**
 * Santri aktif tiap unit, untuk memilih anggota kelas. Dipanggil di luar lock.
 * Hasil: { putra: [{id,nama,nis}], putri: [...], galat: { putri: 'pesan' } }.
 */
function santriGabungan_(abaikanCache) {
  const kunci = 'santri_gabungan_' + versi_('induk');
  if (!abaikanCache) {
    const ada = cacheAmbil_(kunci);
    if (ada !== null) return ada;
  }
  const hasil = { putra: null, putri: null, galat: {} };
  const balasan = panggilLayananBanyak_(SINKRON.UNIT_SANTRI.map(function (u) { return { ke: u, aksi: 'santriDaftar', isi: {} }; }));
  SINKRON.UNIT_SANTRI.forEach(function (u, i) {
    if (balasan[i].ok) hasil[u] = balasan[i].data.santri; else hasil.galat[u] = balasan[i].galat;
  });
  if (!Object.keys(hasil.galat).length) cacheSimpan_(kunci, hasil, SINKRON.CACHE_SANTRI_DETIK);
  return hasil;
}

/** Keluarkan anggota kelas yang sudah tidak aktif di unitnya. Hanya unit yang menjawab yang diperiksa. */
function bersihkanAnggota_() {
  dbReset_();
  const daftar = santriGabungan_(true);
  dalamLock_(function () {
    dbReset_();
    const aktif = {};
    SINKRON.UNIT_SANTRI.forEach(function (u) {
      if (daftar[u]) daftar[u].forEach(function (s) { aktif[gabungSantri_(u, s.id)] = s.nama; });
    });
    const keluar = [];
    const ubahNama = {};
    dbSemua_('AnggotaKelas').forEach(function (a) {
      const u = unitSantri_(a.santri_id);
      if (!daftar[u]) return;
      if (aktif[a.santri_id] === undefined) keluar.push(a.id);
      else if (aktif[a.santri_id] !== a.nama) ubahNama[a.id] = { nama: aktif[a.santri_id] };
    });
    if (!keluar.length && !Object.keys(ubahNama).length) return;
    dbHapusLunak_('AnggotaKelas', keluar, 'sistem');
    dbUbah_('AnggotaKelas', ubahNama, 'sistem');
    antreKelas_('sistem');
    selesaiUbah_(['akademik', 'induk']);
  });
}
