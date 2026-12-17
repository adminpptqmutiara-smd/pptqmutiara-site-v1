/**
 * Pengaturan Global dan landing page (PRD 5.9 dan 5.10).
 * Hanya dikelola Admin unit putra. Yang keluar tanpa login hanya isi yang saklar Tampilkannya hidup.
 * Gambar landing adalah satu-satunya berkas yang dibagikan lewat tautan, dan hanya selama tampil.
 */
const SITUS = Object.freeze({
  MAKS_IKON: 45000, // satu sel Sheets memuat paling banyak 50.000 karakter
  MAKS_BUTIR: 24,
  MAKS_PENGURUS: 60,
  MAKS_ALUMNI: 200,
  MAKS_GAMBAR: 400 * 1024,
  SISI_GAMBAR: 1280,
  SISI_PENGURUS: 480,
  MAKS_FOTO_PENGURUS: 120 * 1024
});

/**
 * Bagian landing yang tetap. isian: kolom yang diisi pada bagiannya;
 * butir: daftar yang boleh ditambah, beserta nama kolomnya.
 */
const SITUS_BAGIAN = Object.freeze([
  { kode: 'beranda', nama: 'Beranda & Motto', menu: 'Beranda',
    isian: { judul: 'Motto (judul utama)', isi: 'Kalimat pengantar', label: 'Tulisan kecil di atas motto', gambar: 'Foto utama' },
    butir: { item: { nama: 'Poin keunggulan', judul: 'Poin' } } },
  { kode: 'profil', nama: 'Profil Pondok', menu: 'Profil',
    isian: { judul: 'Judul', isi: 'Sejarah singkat, pendiri, dan legalitas', gambar: 'Foto profil pondok' },
    butir: { item: { nama: 'Angka pondok', label: 'Angka', judul: 'Keterangan', isi: 'Penjelasan' } } },
  { kode: 'visimisi', nama: 'Visi & Misi', menu: 'Visi Misi',
    isian: { judul: 'Judul', isi: 'Visi' },
    butir: { item: { nama: 'Misi', judul: 'Nama misi', isi: 'Penjelasan' } } },
  { kode: 'kurikulum', nama: 'Kurikulum & Jadwal', menu: 'Kurikulum',
    isian: { judul: 'Judul', isi: 'Pengantar' },
    butir: {
      item: { nama: 'Materi', label: 'Kelompok', judul: 'Nama materi', isi: 'Penjelasan' },
      jadwal: { nama: 'Jadwal harian', judul: 'Waktu', isi: 'Kegiatan', label: 'Penanggung jawab' }
    } },
  { kode: 'struktur', nama: 'Struktur Pengurus', menu: 'Struktural',
    isian: { judul: 'Judul', isi: 'Pengantar' }, butir: {} },
  { kode: 'alumni', nama: 'Data Alumni', menu: 'Alumni',
    isian: { judul: 'Judul', isi: 'Pengantar' },
    butir: { item: { nama: 'Angka alumni', label: 'Angka', judul: 'Keterangan', isi: 'Penjelasan' } } },
  { kode: 'galeri', nama: 'Galeri & Berita', menu: 'Galeri',
    isian: { judul: 'Judul', isi: 'Pengantar' },
    butir: { item: { nama: 'Foto atau berita', label: 'Kategori', judul: 'Judul', isi: 'Isi', tautan: 'Tautan berita (https)', gambar: 'Foto' } } },
  { kode: 'pendaftaran', nama: 'Info Pendaftaran', menu: 'Pendaftaran',
    isian: { judul: 'Judul', isi: 'Pengantar', label: 'Tahun ajaran atau gelombang', tautan: 'Nomor WhatsApp panitia' },
    butir: { item: { nama: 'Kartu informasi', judul: 'Judul kartu', isi: 'Isi (satu baris satu poin)' } } },
  { kode: 'kontak', nama: 'Kontak & Lokasi', menu: 'Kontak',
    isian: { judul: 'Judul', isi: 'Pengantar', tautan: 'Tautan Google Maps (https)' },
    butir: { item: { nama: 'Baris kontak', judul: 'Nama (Alamat, WhatsApp, Jam layanan)', isi: 'Isi' } } },
  { kode: 'sosmed', nama: 'Media Sosial', menu: '',
    isian: { judul: 'Judul' },
    butir: { item: { nama: 'Akun media sosial', judul: 'Nama (Instagram, YouTube, …)', tautan: 'Tautan (https)' } } }
]);

/** Isi awal diambil dari blueprint pondok. Bagian yang belum disahkan atau belum ada isinya disembunyikan. */
const SITUS_AWAL = Object.freeze({
  beranda: { judul: 'Mutqin dalam Hafalan, Santun dalam Akhlak, Kokoh dalam Ilmu', tampil: true },
  profil: { judul: 'Profil Pondok' },
  visimisi: {
    judul: 'Visi & Misi',
    isi: "Mencetak generasi penghafal Al-Qur'an yang mutqin hafalannya, lurus akidahnya, mulia akhlaknya, dan memahami dasar-dasar ilmu syar'i sebagai bekal pengabdiannya.",
    tampil: true,
    item: [{ judul: 'Sistem tahfidz terukur' }, { judul: "Penguatan ilmu syar'i dasar" }, { judul: 'Pembinaan karakter dan asrama' }, { judul: 'Tata kelola profesional' }]
  },
  kurikulum: {
    judul: 'Kurikulum',
    item: [
      { label: 'Tahfidz', judul: 'Sabaq, sabqi, dan manzil' },
      { label: 'Tahfidz', judul: 'Mushaf pojok 15 baris' },
      { label: 'Tahfidz', judul: 'Ujian kenaikan juz dan kelipatan 5 juz' },
      { label: 'Kitab Kuning', judul: 'Kelas kitab kuning 3 level' }
    ]
  },
  struktur: { judul: 'Struktur Pengurus' },
  alumni: { judul: 'Alumni' },
  galeri: { judul: 'Galeri & Berita' },
  pendaftaran: { judul: 'Info Pendaftaran' },
  kontak: { judul: 'Kontak & Lokasi' },
  sosmed: { judul: 'Media Sosial' }
});

/** Dipanggil setup unit putra. Hanya mengisi bila konten belum pernah dibuat. */
function siapkanSitus_() {
  if (dbSemua_('KontenLanding', { termasukDihapus: true }).length) return;
  const baris = [];
  SITUS_BAGIAN.forEach(function (b, i) {
    const awal = SITUS_AWAL[b.kode] || {};
    baris.push({ bagian: b.kode, jenis: 'bagian', judul: awal.judul || b.nama, isi: awal.isi || '', label: '', tautan: '', gambar_id: '', urutan: i + 1, tampil: !!awal.tampil });
    (awal.item || []).forEach(function (x, j) {
      baris.push({ bagian: b.kode, jenis: 'item', judul: x.judul, isi: x.isi || '', label: x.label || '', tautan: '', gambar_id: '', urutan: j + 1, tampil: true });
    });
  });
  dbTambah_('KontenLanding', baris, 'setup');
}

function harusPutra_() {
  if (unit_() !== 'putra') throw new GalatApp('Pengaturan Global dikelola Admin unit putra.', 'DITOLAK');
}

function definisiBagian_(kode) {
  const temu = SITUS_BAGIAN.filter(function (b) { return b.kode === kode; })[0];
  if (!temu) throw new GalatApp('Bagian tidak dikenal.', 'TIDAK_VALID');
  return temu;
}

function urutNaik_(a, b) {
  return (a.urutan || 0) - (b.urutan || 0) || String(a.dibuat_pada).localeCompare(String(b.dibuat_pada));
}

function urutBerikut_(daftar) {
  return daftar.reduce(function (maks, x) { return Math.max(maks, x.urutan || 0); }, 0) + 1;
}

/** Baris pengaturan tiap bagian, diurutkan; Beranda selalu paling atas. */
function barisBagian_() {
  const peta = {};
  dbSemua_('KontenLanding').forEach(function (r) { if (r.jenis === 'bagian') peta[r.bagian] = r; });
  return SITUS_BAGIAN.map(function (b, i) {
    return peta[b.kode] || { id: '', bagian: b.kode, jenis: 'bagian', judul: b.nama, isi: '', label: '', tautan: '', gambar_id: '', urutan: i + 1, tampil: false };
  }).sort(function (a, b) {
    return (a.bagian === 'beranda' ? -1 : 0) - (b.bagian === 'beranda' ? -1 : 0) || urutNaik_(a, b);
  });
}

/* ---------- Publik ---------- */

function ikonAman_(nilai) {
  const teks = String(nilai || '');
  return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(teks) ? teks : urlAman_(teks);
}

function urlGambarPublik_(berkasId) {
  return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(berkasId) + '&sz=w' + SITUS.SISI_GAMBAR;
}

/** Isi landing yang boleh dilihat siapa pun, beserta peta gambar yang sedang tampil. */
function susunSitus_() {
  const foto = {};
  dbSemua_('Foto').forEach(function (f) { if (f.milik === 'Landing' || f.milik === 'Struktur') foto[f.id] = f; });
  const tampilGambar = {};
  const gambar = function (id) {
    const f = id ? foto[id] : null;
    if (!f) return null;
    tampilGambar[f.id] = f.berkas_id;
    return { id: f.id, url: urlGambarPublik_(f.berkas_id) };
  };
  const butir = {};
  dbSemua_('KontenLanding').sort(urutNaik_).forEach(function (r) {
    if (r.jenis === 'bagian' || !r.tampil) return;
    (butir[r.bagian + '/' + r.jenis] = butir[r.bagian + '/' + r.jenis] || []).push(r);
  });
  const keluarButir = function (r) {
    return { id: r.id, judul: r.judul, isi: r.isi, label: r.label, tautan: urlAman_(r.tautan), gambar: r.bagian === 'galeri' ? gambar(r.gambar_id) : null };
  };

  const hasil = [];
  barisBagian_().forEach(function (b) {
    if (!b.tampil) return;
    const kode = b.bagian;
    const x = {
      kode: kode, judul: b.judul, isi: b.isi, label: b.label,
      tautan: kode === 'pendaftaran' ? String(b.tautan || '').replace(/\D/g, '') : urlAman_(b.tautan),
      item: (butir[kode + '/item'] || []).map(keluarButir),
      jadwal: (butir[kode + '/jadwal'] || []).map(keluarButir)
    };
    let berisi = !!(x.isi || x.item.length || x.jadwal.length || x.tautan);
    if (kode === 'beranda') berisi = true;
    if (kode === 'struktur') {
      x.pengurus = dbSemua_('StrukturPengurus').filter(function (p) { return p.tampil; }).sort(urutNaik_).map(function (p) {
        return { id: p.id, nama: p.nama, jabatan: p.jabatan, atasan_id: p.atasan_id, foto: gambar(p.foto_id) };
      });
      berisi = x.pengurus.length > 0;
    }
    if (kode === 'alumni') {
      x.alumni = dbSemua_('Alumni').filter(function (a) { return a.izin_tampil; }).sort(urutAlumni_).map(function (a) {
        return { id: a.id, nama: a.nama, angkatan: a.angkatan, capaian: a.capaian, kegiatan: a.kegiatan };
      });
      berisi = berisi || x.alumni.length > 0;
    }
    if (b.gambar_id && (kode === 'beranda' || kode === 'profil')) {
      x.gambar = gambar(b.gambar_id);
      berisi = berisi || !!x.gambar;
    }
    if (berisi) hasil.push(x);
  });
  return { data: { bagian: hasil }, gambar: tampilGambar };
}

function urutAlumni_(a, b) {
  return String(b.angkatan).localeCompare(String(a.angkatan)) || String(a.nama).localeCompare(String(b.nama));
}

function situsTersimpan_() {
  return denganCache_('situs_' + versi_('landing'), 3600, susunSitus_);
}

function apiLanding_() {
  return situsTersimpan_().data;
}

/** Cadangan bila gambar tidak bisa dimuat lewat tautan Drive. Hanya gambar yang sedang tampil. */
function apiGambarPublik_(konteks, data) {
  const tampil = situsTersimpan_().gambar;
  const foto = {};
  (Array.isArray(data.ids) ? data.ids.slice(0, 6) : []).map(String).forEach(function (id) {
    if (!Object.prototype.hasOwnProperty.call(tampil, id)) return;
    try {
      foto[id] = 'data:image/jpeg;base64,' + denganCache_('isi_' + tampil[id], 21600, function () {
        return Utilities.base64Encode(DriveApp.getFileById(tampil[id]).getBlob().getBytes());
      });
    } catch (e) {
      console.warn('Gambar tidak terbaca: ' + e.message);
    }
  });
  return { foto: foto };
}

/**
 * Samakan pengaturan berbagi berkas dengan yang sedang tampil: tampil dibuka lewat tautan,
 * tidak tampil dikembalikan menjadi pribadi. Dipanggil di dalam lock setelah setiap perubahan.
 */
function selaraskanBagikan_(aktor) {
  const tampil = susunSitus_().gambar;
  const ubah = {};
  dbSemua_('Foto', { termasukDihapus: true }).forEach(function (f) {
    if ((f.milik !== 'Landing' && f.milik !== 'Struktur') || f.diarsipkan_pada) return;
    const mau = Object.prototype.hasOwnProperty.call(tampil, f.id);
    if (mau === !!f.publik) return;
    try {
      const berkas = DriveApp.getFileById(f.berkas_id);
      if (mau) berkas.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      else berkas.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
      ubah[f.id] = { publik: mau };
    } catch (e) {
      // Bila akun Google melarang berbagi tautan, landing memakai cadangan lewat API.
      console.warn('Pengaturan berbagi gambar gagal: ' + e.message);
    }
  });
  dbUbah_('Foto', ubah, aktor);
}

/** Penutup setiap perubahan isi landing. */
function situsBerubah_(sesi, aksi, entitas, refId) {
  selaraskanBagikan_(sesi.akunId);
  catatAudit_(sesi.akunId, aksi, entitas, refId);
  selesaiUbah_(['landing', 'foto']);
}

/* ---------- Admin ---------- */

function apiSitusData_() {
  const pengaturan = pengaturanSemua_();
  const identitas = {
    nama_pondok: pengaturan.nama_pondok || PENGATURAN_AWAL.nama_pondok,
    ikon_url: ikonAman_(pengaturan.ikon_url),
    favicon_url: ikonAman_(pengaturan.favicon_url)
  };
  if (unit_() !== 'putra') return { kelola: false, identitas: identitas };
  const semua = dbSemua_('KontenLanding').sort(urutNaik_);
  const rapi = function (r) {
    return { id: r.id, bagian: r.bagian, jenis: r.jenis, judul: r.judul, isi: r.isi, label: r.label, tautan: r.tautan, gambar_id: r.gambar_id, tampil: r.tampil };
  };
  return {
    kelola: true,
    identitas: identitas,
    definisi: SITUS_BAGIAN,
    bagian: barisBagian_().map(rapi),
    butir: semua.filter(function (r) { return r.jenis !== 'bagian'; }).map(rapi),
    pengurus: dbSemua_('StrukturPengurus').sort(urutNaik_).map(function (p) {
      return { id: p.id, nama: p.nama, jabatan: p.jabatan, atasan_id: p.atasan_id, foto_id: p.foto_id, pegawai_id: p.pegawai_id, urutan: p.urutan, tampil: p.tampil };
    }),
    alumni: dbSemua_('Alumni').sort(urutAlumni_).map(function (a) {
      return { id: a.id, nama: a.nama, angkatan: a.angkatan, capaian: a.capaian, kegiatan: a.kegiatan, izin_tampil: a.izin_tampil };
    }),
    pegawai: dbSemua_('Pegawai').filter(function (p) { return p.status === 'Aktif'; }).map(function (p) {
      return { id: p.id, nama: p.nama, gelar: p.gelar, jabatan: p.jabatan };
    }).sort(function (a, b) { return a.nama.localeCompare(b.nama); })
  };
}

/** Ikon diperkecil di browser menjadi PNG kecil, lalu disimpan sebagai data URL. '' berarti kembali ke bawaan. */
function ikon_(data, kunci, label) {
  const nilai = String(data[kunci] || '');
  if (!nilai) return '';
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(nilai);
  if (!m) throw galatIsian_(kunci, label + ' harus berupa gambar PNG, JPG, atau WebP.');
  if (nilai.length > SITUS.MAKS_IKON) throw galatIsian_(kunci, label + ' terlalu besar. Pakai gambar yang lebih sederhana.');
  const b = Utilities.base64Decode(m[2]).slice(0, 12).map(function (x) { return x & 255; });
  const cocok = m[1] === 'png' ? b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71
    : m[1] === 'jpeg' ? b[0] === 255 && b[1] === 216
      : b[0] === 82 && b[1] === 73 && b[8] === 87 && b[9] === 69;
  if (!cocok) throw galatIsian_(kunci, label + ' rusak. Pilih ulang gambar.');
  return nilai;
}

/** Kunci yang tidak dikirim dibiarkan seperti semula. */
function apiIdentitasSimpan_(konteks, data) {
  harusPutra_();
  const isi = { nama_pondok: teks_(data, 'nama_pondok', 'Nama pondok', { wajib: true, maks: 80 }) };
  if (data.ikon_url !== undefined) isi.ikon_url = ikon_(data, 'ikon_url', 'Ikon');
  if (data.favicon_url !== undefined) isi.favicon_url = ikon_(data, 'favicon_url', 'Favicon');
  pengaturanTulis_(isi, konteks.sesi.akunId);
  catatAudit_(konteks.sesi.akunId, 'ubah_identitas', 'Pengaturan', '');
  selesaiUbah_(['pengaturan', 'landing']);
  return true;
}

function tautanBagian_(data, kode) {
  if (kode === 'pendaftaran') return noWa_(data, 'tautan', 'Nomor WhatsApp panitia', false);
  return tautanHttps_(data, 'tautan', 'Tautan');
}

function tautanHttps_(data, kunci, label) {
  const nilai = teks_(data, kunci, label, { maks: 300 });
  if (nilai && !urlAman_(nilai)) throw galatIsian_(kunci, label + ' harus diawali https://');
  return nilai;
}

function apiBagianSimpan_(konteks, data) {
  harusPutra_();
  const def = definisiBagian_(String(data.bagian || ''));
  const f = def.isian;
  const isi = {
    judul: teks_(data, 'judul', f.judul || 'Judul', { wajib: true, maks: 120 }),
    isi: f.isi ? teks_(data, 'isi', f.isi, { maks: 2000, baris: true }) : '',
    label: f.label ? teks_(data, 'label', f.label, { maks: 80 }) : '',
    tautan: f.tautan ? tautanBagian_(data, def.kode) : '',
    tampil: data.tampil === true
  };
  const semua = barisBagian_();
  const lama = semua.filter(function (b) { return b.bagian === def.kode; })[0];
  let id = lama.id;
  if (id) {
    const ubah = {};
    ubah[id] = isi;
    dbUbah_('KontenLanding', ubah, konteks.sesi.akunId);
  } else {
    id = dbTambah_('KontenLanding', [Object.assign({ bagian: def.kode, jenis: 'bagian', gambar_id: '', urutan: lama.urutan }, isi)], konteks.sesi.akunId)[0].id;
  }
  situsBerubah_(konteks.sesi, 'ubah_landing', 'KontenLanding', id);
  return { id: id };
}

/** Tukar posisi satu baris dengan tetangganya, lalu nomori ulang. */
function geser_(sheet, daftar, id, arah, aktor) {
  const i = daftar.map(function (x) { return x.id; }).indexOf(id);
  if (i === -1) throw new GalatApp('Data tidak ditemukan. Muat ulang halaman.', 'TIDAK_ADA');
  const j = i + (arah === 'naik' ? -1 : 1);
  if (j < 0 || j >= daftar.length) return false;
  const baru = daftar.slice();
  baru[i] = daftar[j];
  baru[j] = daftar[i];
  const ubah = {};
  baru.forEach(function (x, n) { if (x.urutan !== n + 1) ubah[x.id] = { urutan: n + 1 }; });
  dbUbah_(sheet, ubah, aktor);
  return true;
}

function arah_(data) {
  return pilihan_(data, 'arah', 'arah', ['naik', 'turun']);
}

function apiBagianUrut_(konteks, data) {
  harusPutra_();
  const kode = definisiBagian_(String(data.bagian || '')).kode;
  if (kode === 'beranda') throw new GalatApp('Beranda selalu paling atas.', 'TIDAK_VALID');
  const daftar = barisBagian_().filter(function (b) { return b.bagian !== 'beranda' && b.id; });
  const baris = daftar.filter(function (b) { return b.bagian === kode; })[0];
  geser_('KontenLanding', daftar, baris ? baris.id : '', arah_(data), konteks.sesi.akunId);
  situsBerubah_(konteks.sesi, 'urutkan_landing', 'KontenLanding', baris.id);
  return true;
}

function butirAda_(id) {
  const x = dbCari_('KontenLanding', String(id || ''));
  if (!x || x.jenis === 'bagian') throw new GalatApp('Data tidak ditemukan. Muat ulang halaman.', 'TIDAK_ADA');
  return x;
}

function apiButirSimpan_(konteks, data) {
  harusPutra_();
  const lama = data.id ? butirAda_(data.id) : null;
  const def = definisiBagian_(lama ? lama.bagian : String(data.bagian || ''));
  const jenis = lama ? lama.jenis : String(data.jenis || 'item');
  const f = def.butir[jenis];
  if (!f) throw new GalatApp('Bagian ini tidak punya daftar tersebut.', 'TIDAK_VALID');
  const isi = {
    judul: teks_(data, 'judul', f.judul, { wajib: true, maks: 120 }),
    isi: f.isi ? teks_(data, 'isi', f.isi, { maks: 1500, baris: true, wajib: jenis === 'jadwal' }) : '',
    label: f.label ? teks_(data, 'label', f.label, { maks: 60 }) : '',
    tautan: f.tautan ? tautanHttps_(data, 'tautan', 'Tautan') : '',
    tampil: data.tampil === true
  };
  if (def.kode === 'sosmed' && !isi.tautan) throw galatIsian_('tautan', 'Tautan wajib diisi.');
  let id;
  if (lama) {
    id = lama.id;
    const ubah = {};
    ubah[id] = isi;
    dbUbah_('KontenLanding', ubah, konteks.sesi.akunId);
  } else {
    const saudara = dbSemua_('KontenLanding').filter(function (r) { return r.bagian === def.kode && r.jenis === jenis; });
    if (saudara.length >= SITUS.MAKS_BUTIR) throw new GalatApp('Paling banyak ' + SITUS.MAKS_BUTIR + ' baris per daftar.', 'TIDAK_VALID');
    id = dbTambah_('KontenLanding', [Object.assign({ bagian: def.kode, jenis: jenis, gambar_id: '', urutan: urutBerikut_(saudara) }, isi)], konteks.sesi.akunId)[0].id;
  }
  situsBerubah_(konteks.sesi, 'ubah_landing', 'KontenLanding', id);
  return { id: id };
}

function apiButirUrut_(konteks, data) {
  harusPutra_();
  const x = butirAda_(data.id);
  const saudara = dbSemua_('KontenLanding').filter(function (r) { return r.bagian === x.bagian && r.jenis === x.jenis; }).sort(urutNaik_);
  geser_('KontenLanding', saudara, x.id, arah_(data), konteks.sesi.akunId);
  situsBerubah_(konteks.sesi, 'urutkan_landing', 'KontenLanding', x.id);
  return true;
}

/** Baris disembunyikan permanen; gambarnya masuk daftar yang boleh diarsipkan. */
function apiButirHapus_(konteks, data) {
  harusPutra_();
  const x = butirAda_(data.id);
  dbHapusLunak_('KontenLanding', [x.id], konteks.sesi.akunId);
  if (x.gambar_id && dbCari_('Foto', x.gambar_id)) dbHapusLunak_('Foto', [x.gambar_id], konteks.sesi.akunId);
  situsBerubah_(konteks.sesi, 'hapus_landing', 'KontenLanding', x.id);
  return true;
}

function pengurusAda_(id) {
  const x = dbCari_('StrukturPengurus', String(id || ''));
  if (!x) throw new GalatApp('Pengurus tidak ditemukan. Muat ulang halaman.', 'TIDAK_ADA');
  return x;
}

/**
 * Bagan selalu utuh: atasan harus pengurus yang tampil dan tidak boleh melingkar,
 * dan pengurus yang punya bawahan tidak bisa disembunyikan atau dihapus.
 */
function apiPengurusSimpan_(konteks, data) {
  harusPutra_();
  const lama = data.id ? pengurusAda_(data.id) : null;
  const semua = dbSemua_('StrukturPengurus');
  if (!lama && semua.length >= SITUS.MAKS_PENGURUS) throw new GalatApp('Paling banyak ' + SITUS.MAKS_PENGURUS + ' pengurus.', 'TIDAK_VALID');
  const isi = {
    pegawai_id: rujukan_(data, 'pegawai_id', 'pegawai', 'Pegawai', false),
    nama: teks_(data, 'nama', 'Nama', { wajib: true, maks: 100 }),
    jabatan: teks_(data, 'jabatan', 'Jabatan', { wajib: true, maks: 80 }),
    atasan_id: rujukan_(data, 'atasan_id', 'atasan', 'StrukturPengurus', false),
    tampil: data.tampil === true
  };
  const peta = {};
  semua.forEach(function (p) { peta[p.id] = p; });
  if (isi.atasan_id) {
    if (!peta[isi.atasan_id].tampil) throw galatIsian_('atasan_id', 'Atasan yang dipilih sedang disembunyikan.');
    let naik = isi.atasan_id;
    for (let n = 0; naik && n <= semua.length; n++) {
      if (lama && naik === lama.id) throw galatIsian_('atasan_id', 'Atasan tidak boleh diri sendiri atau bawahannya.');
      naik = peta[naik] ? peta[naik].atasan_id : '';
    }
  }
  if (lama && !isi.tampil) tanpaBawahan_(lama, semua, 'disembunyikan');
  const saudara = semua.filter(function (p) { return p.atasan_id === isi.atasan_id && (!lama || p.id !== lama.id); });
  let id;
  if (lama) {
    id = lama.id;
    if (lama.atasan_id !== isi.atasan_id) isi.urutan = urutBerikut_(saudara);
    const ubah = {};
    ubah[id] = isi;
    dbUbah_('StrukturPengurus', ubah, konteks.sesi.akunId);
  } else {
    id = dbTambah_('StrukturPengurus', [Object.assign({ foto_id: '', urutan: urutBerikut_(saudara) }, isi)], konteks.sesi.akunId)[0].id;
  }
  situsBerubah_(konteks.sesi, 'ubah_pengurus', 'StrukturPengurus', id);
  return { id: id };
}

function tanpaBawahan_(x, semua, kata) {
  const bawahan = semua.filter(function (p) { return p.atasan_id === x.id; });
  if (bawahan.length) {
    throw galatIsian_('tampil', x.nama + ' masih punya ' + bawahan.length + ' bawahan, jadi belum bisa ' + kata + '. Pindahkan bawahannya lebih dulu.');
  }
}

function apiPengurusUrut_(konteks, data) {
  harusPutra_();
  const x = pengurusAda_(data.id);
  const saudara = dbSemua_('StrukturPengurus').filter(function (p) { return p.atasan_id === x.atasan_id; }).sort(urutNaik_);
  geser_('StrukturPengurus', saudara, x.id, arah_(data), konteks.sesi.akunId);
  situsBerubah_(konteks.sesi, 'urutkan_pengurus', 'StrukturPengurus', x.id);
  return true;
}

function apiPengurusHapus_(konteks, data) {
  harusPutra_();
  const x = pengurusAda_(data.id);
  tanpaBawahan_(x, dbSemua_('StrukturPengurus'), 'dihapus');
  dbHapusLunak_('StrukturPengurus', [x.id], konteks.sesi.akunId);
  if (x.foto_id && dbCari_('Foto', x.foto_id)) dbHapusLunak_('Foto', [x.foto_id], konteks.sesi.akunId);
  situsBerubah_(konteks.sesi, 'hapus_pengurus', 'StrukturPengurus', x.id);
  return true;
}

function apiAlumniSimpan_(konteks, data) {
  harusPutra_();
  const lama = data.id ? dbCari_('Alumni', String(data.id)) : null;
  if (data.id && !lama) throw new GalatApp('Alumni tidak ditemukan. Muat ulang halaman.', 'TIDAK_ADA');
  if (!lama && dbSemua_('Alumni').length >= SITUS.MAKS_ALUMNI) throw new GalatApp('Paling banyak ' + SITUS.MAKS_ALUMNI + ' alumni.', 'TIDAK_VALID');
  const isi = {
    nama: teks_(data, 'nama', 'Nama', { wajib: true, maks: 100 }),
    angkatan: teks_(data, 'angkatan', 'Angkatan', { maks: 20 }),
    capaian: teks_(data, 'capaian', 'Capaian hafalan', { maks: 120 }),
    kegiatan: teks_(data, 'kegiatan', 'Kegiatan sekarang', { maks: 300, baris: true }),
    izin_tampil: data.izin_tampil === true
  };
  let id;
  if (lama) {
    id = lama.id;
    const ubah = {};
    ubah[id] = isi;
    dbUbah_('Alumni', ubah, konteks.sesi.akunId);
  } else {
    id = dbTambah_('Alumni', [Object.assign({ santri_id: '' }, isi)], konteks.sesi.akunId)[0].id;
  }
  situsBerubah_(konteks.sesi, 'ubah_alumni', 'Alumni', id);
  return { id: id };
}

function apiAlumniHapus_(konteks, data) {
  harusPutra_();
  const x = dbCari_('Alumni', String(data.id || ''));
  if (!x) throw new GalatApp('Alumni tidak ditemukan. Muat ulang halaman.', 'TIDAK_ADA');
  dbHapusLunak_('Alumni', [x.id], konteks.sesi.akunId);
  situsBerubah_(konteks.sesi, 'hapus_alumni', 'Alumni', x.id);
  return true;
}

/* ---------- Gambar ---------- */

/** Baris pemilik gambar: bagian (beranda, profil), butir galeri, atau pengurus. */
function sasaranGambar_(data) {
  if (data.pengurus_id) {
    const p = pengurusAda_(data.pengurus_id);
    return { sheet: 'StrukturPengurus', kolom: 'foto_id', milik: 'Struktur', baris: p };
  }
  if (data.bagian) {
    const def = definisiBagian_(String(data.bagian));
    const baris = barisBagian_().filter(function (b) { return b.bagian === def.kode; })[0];
    if (!def.isian.gambar || !baris.id) throw new GalatApp('Bagian ini tidak memakai gambar.', 'TIDAK_VALID');
    return { sheet: 'KontenLanding', kolom: 'gambar_id', milik: 'Landing', baris: baris };
  }
  const x = butirAda_(data.id);
  if (!(definisiBagian_(x.bagian).butir[x.jenis] || {}).gambar) throw new GalatApp('Baris ini tidak memakai gambar.', 'TIDAK_VALID');
  return { sheet: 'KontenLanding', kolom: 'gambar_id', milik: 'Landing', baris: x };
}

/** Pasang atau lepas gambar publik. Memasang wajib menyatakan sudah ada izin publikasi. */
function apiSitusGambar_(konteks, data) {
  harusPutra_();
  const sesi = konteks.sesi;
  const awal = sasaranGambar_(data);
  const hapus = data.hapus === true;
  let berkas = null;
  if (!hapus) {
    if (data.izin !== true) throw galatIsian_('izin', 'Centang pernyataan izin publikasi lebih dulu.');
    const pengurus = awal.milik === 'Struktur';
    const isi = bacaJpeg_(data.foto, pengurus ? SITUS.MAKS_FOTO_PENGURUS : SITUS.MAKS_GAMBAR, pengurus
      ? berukuran_([SITUS.SISI_PENGURUS, SITUS.SISI_PENGURUS])
      : function (l, t) { return l >= 100 && t >= 100 && l <= SITUS.SISI_GAMBAR && t <= SITUS.SISI_GAMBAR; });
    // Berkas dibuat di luar lock karena Drive lambat.
    berkas = DriveApp.getFolderById(propWajib_(PROP.FOLDER_PUBLIK))
      .createFile(Utilities.newBlob(isi, 'image/jpeg', awal.milik.toLowerCase() + '-' + awal.baris.id + '-' + idBaru_() + '.jpg'));
  }
  let fotoId = '';
  try {
    dalamLock_(function () {
      dbReset_();
      const s = sasaranGambar_(data);
      const lamaId = s.baris[s.kolom];
      if (berkas) fotoId = dbTambah_('Foto', [{ berkas_id: berkas.getId(), kecil_id: '', milik: s.milik, milik_id: s.baris.id, publik: false }], sesi.akunId)[0].id;
      const ubah = {};
      ubah[s.baris.id] = {};
      ubah[s.baris.id][s.kolom] = fotoId;
      dbUbah_(s.sheet, ubah, sesi.akunId);
      if (lamaId && dbCari_('Foto', lamaId)) dbHapusLunak_('Foto', [lamaId], sesi.akunId);
      situsBerubah_(sesi, hapus ? 'lepas_gambar' : 'unggah_gambar_publik', s.sheet, s.baris.id);
    });
  } catch (galat) {
    if (berkas) buangBerkas_([berkas.getId()]);
    throw galat;
  }
  return { fotoId: fotoId };
}
