/**
 * Pengelolaan data Supreme oleh Admin Putra lewat token delegasi: pengurus (Mudir dan guru Taklim),
 * Kelas Kitab, anggota kelas, dan status sinkron. Semua rute di sini hanya ada di server Supreme.
 */
const PERAN_SUPREME_ = PERAN_UNIT.supreme;

function apiSupremeData_() {
  const akun = {};
  dbSemua_('Akun').forEach(function (a) { akun[a.ref_id] = a; });
  const pegawai = dbSemua_('Pegawai').map(function (p) {
    const a = akun[p.id];
    return {
      id: p.id, nama: p.nama, gelar: p.gelar, no_wa: p.no_wa, status: p.status, peran: daftar_(p.jabatan),
      akun: a ? { id: a.id, username: a.username, aktif: a.status === 'Aktif', wajibGanti: !!a.wajib_ganti, loginTerakhir: a.login_terakhir } : null
    };
  }).sort(function (x, y) { return x.nama.localeCompare(y.nama, 'id'); });
  const nama = namaPengajar_();
  const anggota = kelompok_(dbSemua_('AnggotaKelas').slice().sort(function (a, b) { return String(a.nama).localeCompare(String(b.nama), 'id'); }), 'kelas_id', 'id');
  const perId = {};
  dbSemua_('AnggotaKelas').forEach(function (a) { perId[a.id] = a; });
  return {
    pegawai: pegawai,
    kelas: dbSemua_('KelasKitab').map(function (k) {
      return {
        id: k.id, nama: k.nama, level: k.level, pengajar_id: k.pengajar_id, pengajar: nama[k.pengajar_id] || '',
        anggota: (anggota[k.id] || []).map(function (id) { return { id: perId[id].santri_id, nama: perId[id].nama }; })
      };
    }).sort(function (x, y) { return x.nama.localeCompare(y.nama, 'id'); }),
    sinkron: ringkasSinkron_()
  };
}

/** Pengurus Supreme: Mudir atau guru Taklim. Akun dibuat otomatis untuk yang aktif. */
function apiSupremePegawaiSimpan_(konteks, data) {
  const aktor = konteks.sesi.akunId;
  const lama = barisLama_('Pegawai', data.id, 'Pengurus');
  const diminta = Array.isArray(data.peran) ? data.peran : [];
  const peran = PERAN_SUPREME_.filter(function (p) { return diminta.indexOf(p) !== -1; });
  if (!peran.length) throw galatIsian_('peran', 'Pilih minimal satu peran.');
  const isi = {
    nama: teks_(data, 'nama', 'Nama lengkap', { wajib: true }),
    gelar: teks_(data, 'gelar', 'Gelar', { maks: 40 }),
    no_wa: noWa_(data, 'no_wa', 'Nomor WhatsApp', true),
    status: pilihan_(data, 'status', 'status pegawai', STATUS_PEGAWAI),
    jabatan: peran.join(',')
  };
  if (lama) {
    const kelasDipegang = dbSemua_('KelasKitab').filter(function (k) { return k.pengajar_id === lama.id; });
    if (kelasDipegang.length && (peran.indexOf('ustadz_taklim') === -1 || isi.status !== 'Aktif')) {
      throw galatIsian_('peran', 'Masih mengajar kelas ' + kelasDipegang[0].nama + '. Ganti pengajar kelas itu lebih dulu.');
    }
  }
  const pegawaiId = simpanBaris_('Pegawai', lama, isi, aktor);
  const akun = akunMilik_(pegawaiId);
  let akunBaru = null;
  if (akun) {
    const ubah = {};
    ubah[akun.id] = { peran: peran.join(',') };
    dbUbah_('Akun', ubah, aktor);
    if (isi.status !== 'Aktif' && akun.status === 'Aktif') {
      const mati = {};
      mati[akun.id] = { status: 'Nonaktif', sesi_versi: (akun.sesi_versi || 0) + 1 };
      dbUbah_('Akun', mati, aktor);
    }
  } else if (isi.status === 'Aktif') {
    akunBaru = buatAkun_(usernameUnik_(kataNama_(isi.nama).join('.')), peran, pegawaiId, isi.nama, aktor);
  }
  // Nama pengajar tampil di unit.
  if (lama && lama.nama !== isi.nama && dbSemua_('KelasKitab').some(function (k) { return k.pengajar_id === pegawaiId; })) {
    antreKelas_(aktor);
    sinkronSetelahJawab_(konteks);
  }
  selesaiUbah_(['induk', 'akun']);
  return { id: pegawaiId, akunBaru: akunBaru };
}

function apiSupremeKelasSimpan_(konteks, data) {
  const aktor = konteks.sesi.akunId;
  const lama = barisLama_('KelasKitab', data.id, 'Kelas kitab');
  const isi = {
    nama: teks_(data, 'nama', 'Nama kelas', { wajib: true, maks: 60 }),
    level: teks_(data, 'level', 'Level', { maks: 40 }),
    pengajar_id: pengampu_(String(data.pengajar_id || ''), 'pengajar_id', 'ustadz_taklim', 'Pengajar')
  };
  namaUnik_('KelasKitab', 'nama', isi.nama, lama && lama.id, 'Kelas');
  const id = simpanBaris_('KelasKitab', lama, isi, aktor);
  antreKelas_(aktor);
  selesaiUbah_(['induk', 'akademik']);
  sinkronSetelahJawab_(konteks);
  return { id: id };
}

function apiSupremeKelasSembunyikan_(konteks, data) {
  const aktor = konteks.sesi.akunId;
  const baris = barisLama_('KelasKitab', String(data.id || '-'), 'Kelas kitab');
  const anggota = dbSemua_('AnggotaKelas').filter(function (a) { return a.kelas_id === baris.id; });
  if (anggota.length) throw new GalatApp('Masih ada ' + anggota.length + ' anggota di kelas ini. Kosongkan dulu.', 'MASIH_DIPAKAI');
  dbHapusLunak_('KelasKitab', [baris.id], aktor);
  catatAudit_(aktor, 'sembunyikan', 'KelasKitab', baris.id);
  antreKelas_(aktor);
  selesaiUbah_(['induk', 'akademik']);
  sinkronSetelahJawab_(konteks);
  return true;
}

/** Santri aktif di kedua unit untuk dipilih sebagai anggota kelas. */
function apiSupremeSantri_(konteks, data) {
  const daftarSantri = santriGabungan_(data.segar === true);
  return { putra: daftarSantri.putra, putri: daftarSantri.putri, galat: daftarSantri.galat };
}

/**
 * Ganti seluruh anggota satu kelas. Rute mandiri: santri baru diperiksa ke unitnya lebih dulu (di luar lock),
 * baru penulisan di dalam lock. Anggota lama tetap boleh walau unitnya sedang tidak terjangkau.
 */
function apiSupremeAnggotaSimpan_(konteks, data) {
  const aktor = konteks.sesi.akunId;
  const kelas = barisLama_('KelasKitab', String(data.kelas_id || ''), 'Kelas kitab');
  if (!kelas) throw galatIsian_('kelas_id', 'Pilih kelas.');
  const mentah = Array.isArray(data.anggota) ? data.anggota : [];
  if (mentah.length > 300) throw galatIsian_('anggota', 'Anggota kelas paling banyak 300.');
  const diminta = [];
  mentah.forEach(function (id) {
    if (!pecahSantri_(id)) throw galatIsian_('anggota', 'Daftar anggota tidak valid.');
    if (diminta.indexOf(id) === -1) diminta.push(id);
  });
  dbReset_();
  const sudah = {};
  dbSemua_('AnggotaKelas').forEach(function (a) { if (a.kelas_id === kelas.id) sudah[a.santri_id] = a; });
  const baru = diminta.filter(function (id) { return !sudah[id]; });
  const nama = {};
  if (baru.length) {
    const daftarSantri = santriGabungan_(false);
    baru.forEach(function (id) {
      const p = pecahSantri_(id);
      if (!daftarSantri[p.unit]) throw new GalatApp(NAMA_UNIT[p.unit] + ' tidak terjangkau. Coba lagi sebentar lagi.', 'ANTAR_SERVER', true);
      const s = daftarSantri[p.unit].filter(function (x) { return x.id === p.id; })[0];
      if (!s) throw galatIsian_('anggota', 'Ada santri yang tidak aktif atau tidak ditemukan. Muat ulang daftar santri.');
      nama[id] = s.nama;
    });
  }
  dalamLock_(function () {
    dbReset_();
    const kini = barisLama_('KelasKitab', kelas.id, 'Kelas kitab');
    if (!kini) throw new GalatApp('Kelas tidak ditemukan. Muat ulang halaman.', 'TIDAK_ADA');
    const ada = {};
    const buang = [];
    dbSemua_('AnggotaKelas').forEach(function (a) {
      if (a.kelas_id !== kelas.id) return;
      if (diminta.indexOf(a.santri_id) === -1 || ada[a.santri_id]) buang.push(a.id); else ada[a.santri_id] = true;
    });
    const tambah = diminta.filter(function (id) { return !ada[id]; }).map(function (id) {
      return { kelas_id: kelas.id, santri_id: id, nama: nama[id] || (sudah[id] && sudah[id].nama) || '' };
    });
    if (buang.length) dbHapusLunak_('AnggotaKelas', buang, aktor);
    dbTambah_('AnggotaKelas', tambah, aktor);
    catatAudit_(aktor, 'ubah_anggota', 'KelasKitab', kelas.id, '+' + tambah.length + ' -' + buang.length);
    antreKelas_(aktor);
    selesaiUbah_(['induk', 'akademik']);
  });
  sinkronSetelahJawab_(konteks);
  return { anggota: diminta.length };
}

/** Kirim yang menunggu sekarang. Rute mandiri karena memanggil server unit. */
function apiSupremeSinkron_(konteks) {
  const hasil = jalankanSinkron_(50);
  dbReset_();
  return Object.assign({}, hasil, { ringkas: ringkasSinkron_() });
}

/** Rekap Admin atas data Taklim di Supreme: absen atau catatan. */
function rekapTaklimSupreme_(konteks, data) {
  const jenis = pilihan_(data, 'jenis', 'jenis data', ['absen', 'catatan']);
  const r = rentang_(data, AKADEMIK.RENTANG_REKAP_HARI);
  const hasil = { jenis: jenis, hariIni: r.hariIni, dari: r.dari, sampai: r.sampai };
  const nama = namaSantriSemua_();
  if (jenis === 'catatan') {
    const pegawai = namaSemua_('Pegawai');
    const halaqah = petaHalaqahTampil_();
    hasil.santri = Object.keys(petaSantriAktif_()).map(function (id) { return ringkasSantri_(petaSantriAktif_()[id], halaqah, false); }).sort(urutNama_);
    hasil.baris = dbSejak_('CatatanSantri', r.dari).filter(function (b) { return dalamRentang_(b, r); })
      .map(function (b) {
        const h = bentukCatatan_(b, pegawai);
        h.santri = nama[b.santri_id] || '';
        return h;
      }).sort(urutTerbaru_);
    return hasil;
  }
  const kelas = namaSemua_('KelasKitab');
  hasil.baris = bentukSesi_(daftarSesi_(r, null), r.dari, namaPengisi_())
    .map(function (s) { s.kelas = kelas[s.kelasId] || ''; return s; }).sort(urutTerbaru_);
  hasil.namaSantri = {};
  hasil.baris.forEach(function (s) { s.absen.forEach(function (a) { hasil.namaSantri[a[0]] = nama[a[0]] || ''; }); });
  return hasil;
}
