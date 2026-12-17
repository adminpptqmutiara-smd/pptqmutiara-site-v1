/**
 * Foto profil 3:4. Disimpan pribadi di Drive (tidak dibagikan lewat tautan) dan
 * hanya dikirim lewat API setelah pemeriksaan hak akses.
 * Dua ukuran: penuh 600×800 dan kecil 96×128 untuk daftar. Keduanya disiapkan di browser.
 */
const UKURAN_FOTO_ = Object.freeze({ penuh: [600, 800], kecil: [96, 128] });

/** Musyrif yang masih santri berbagi satu foto dengan data santrinya. */
function fotoPegawai_(pegawai) {
  if (pegawai.santri_id) {
    const s = dbCari_('Santri', pegawai.santri_id);
    if (s) return s.foto_id;
  }
  return pegawai.foto_id;
}

/** Lebar dan tinggi dari penanda SOF berkas JPEG; null bila bukan JPEG yang utuh. */
function ukuranJpeg_(byte) {
  const b = function (i) { return byte[i] & 255; };
  const n = byte.length;
  if (n < 20 || b(0) !== 0xff || b(1) !== 0xd8 || b(n - 2) !== 0xff || b(n - 1) !== 0xd9) return null;
  let i = 2;
  while (i + 9 < n && b(i) === 0xff) {
    const tanda = b(i + 1);
    if (tanda === 0xff) { i++; continue; }
    if (tanda >= 0xc0 && tanda <= 0xcf && tanda !== 0xc4 && tanda !== 0xc8 && tanda !== 0xcc) {
      return [(b(i + 7) << 8) | b(i + 8), (b(i + 5) << 8) | b(i + 6)];
    }
    if (tanda === 0xda) return null;
    i += 2 + ((b(i + 2) << 8) | b(i + 3));
  }
  return null;
}

/** JPEG utuh dalam batas ukuran; cocok(lebar, tinggi) memeriksa dimensinya. */
function bacaJpeg_(teks, maks, cocok) {
  const salah = function (pesan) { return new GalatApp(pesan, 'TIDAK_VALID'); };
  if (typeof teks !== 'string' || !teks || !/^[A-Za-z0-9+/]+={0,2}$/.test(teks)) throw salah('Foto tidak terbaca. Pilih ulang foto.');
  if (teks.length > Math.ceil(maks / 3) * 4) throw salah('Ukuran foto terlalu besar.');
  const byte = Utilities.base64Decode(teks);
  const d = ukuranJpeg_(byte);
  if (byte.length > maks || !d || !cocok(d[0], d[1])) throw salah('Format foto tidak sesuai. Pilih ulang foto.');
  return byte;
}

function berukuran_(ukuran) {
  return function (lebar, tinggi) { return lebar === ukuran[0] && tinggi === ukuran[1]; };
}

/** Siapa pemilik foto yang diunggah, dan apakah pemilik sesi berhak menggantinya. */
function sasaranFoto_(sesi, jenis, id) {
  const admin = punyaPeran_(sesi, ['admin']);
  if (jenis === 'santri') {
    if (!admin && sesi.anak.indexOf(id) === -1) throw galatDitolak_();
    if (!dbCari_('Santri', id)) throw new GalatApp('Santri tidak ditemukan.', 'TIDAK_ADA');
    return { sheet: 'Santri', id: id };
  }
  if (jenis === 'pegawai') {
    if (!admin && sesi.pegawaiId !== id) throw galatDitolak_();
    const p = dbCari_('Pegawai', id);
    if (!p) throw new GalatApp('Pegawai tidak ditemukan.', 'TIDAK_ADA');
    return p.santri_id && dbCari_('Santri', p.santri_id) ? { sheet: 'Santri', id: p.santri_id } : { sheet: 'Pegawai', id: id };
  }
  throw new GalatApp('Permintaan tidak valid.', 'TIDAK_VALID');
}

function apiFotoSimpan_(konteks, data) {
  const sesi = konteks.sesi;
  const jenis = String(data.jenis || '');
  const id = String(data.id || '');
  sasaranFoto_(sesi, jenis, id);
  const penuh = bacaJpeg_(data.foto, APP.MAKS_FOTO, berukuran_(UKURAN_FOTO_.penuh));
  const kecil = bacaJpeg_(data.kecil, APP.MAKS_FOTO_KECIL, berukuran_(UKURAN_FOTO_.kecil));

  // Berkas dibuat di luar lock karena Drive lambat.
  const folder = DriveApp.getFolderById(propWajib_(PROP.FOLDER_FOTO));
  const nama = jenis + '-' + id + '-' + idBaru_();
  const berkas = folder.createFile(Utilities.newBlob(penuh, 'image/jpeg', nama + '.jpg'));
  const berkasKecil = folder.createFile(Utilities.newBlob(kecil, 'image/jpeg', nama + '-kecil.jpg'));
  let fotoId = '';
  try {
    dalamLock_(function () {
      dbReset_();
      const sasaran = sasaranFoto_(sesi, jenis, id);
      const pemilik = dbCari_(sasaran.sheet, sasaran.id);
      // Berkas lama tidak dibuang di sini: ia diarsipkan lewat menu Arsip Media.
      const usang = pemilik.foto_id ? dbCari_('Foto', pemilik.foto_id) : null;
      fotoId = dbTambah_('Foto', [{ berkas_id: berkas.getId(), kecil_id: berkasKecil.getId(), milik: sasaran.sheet, milik_id: sasaran.id }], sesi.akunId)[0].id;
      const ubah = {};
      ubah[sasaran.id] = { foto_id: fotoId };
      dbUbah_(sasaran.sheet, ubah, sesi.akunId);
      if (usang) dbHapusLunak_('Foto', [usang.id], sesi.akunId);
      catatAudit_(sesi.akunId, 'unggah_foto', sasaran.sheet, sasaran.id);
      selesaiUbah_(['induk', 'foto']);
    });
  } catch (galat) {
    buangBerkas_([berkas.getId(), berkasKecil.getId()]);
    throw galat;
  }
  return { fotoId: fotoId };
}

/** Siapa yang boleh mengganti foto kegiatan: pengisi laporan dalam 24 jam, atau Admin. */
function sasaranLaporan_(sesi, id) {
  const lama = dbCari_('LaporanKegiatan', id);
  const hak = hakUbah_(sesi, lama, function () { return !!asramaSendiri_(sesi)[lama.asrama_id]; });
  return { lama: lama, hak: hak };
}

/** Satu foto per laporan kegiatan, sisi terpanjang 1280 piksel, dikompres di browser. */
function apiKegiatanFoto_(konteks, data) {
  const sesi = konteks.sesi;
  const id = String(data.id || '');
  const awal = sasaranLaporan_(sesi, id);
  if (awal.hak === 'admin') alasan_(data);
  const sisi = APP.SISI_FOTO_KEGIATAN;
  const isi = bacaJpeg_(data.foto, APP.MAKS_FOTO_KEGIATAN, function (l, t) { return l >= 100 && t >= 100 && l <= sisi && t <= sisi; });

  const folder = DriveApp.getFolderById(propWajib_(PROP.FOLDER_FOTO));
  const berkas = folder.createFile(Utilities.newBlob(isi, 'image/jpeg', 'kegiatan-' + id + '-' + idBaru_() + '.jpg'));
  let fotoId = '';
  try {
    dalamLock_(function () {
      dbReset_();
      const sasaran = sasaranLaporan_(sesi, id);
      const usang = sasaran.lama.foto_id ? dbCari_('Foto', sasaran.lama.foto_id) : null;
      fotoId = dbTambah_('Foto', [{ berkas_id: berkas.getId(), kecil_id: '', milik: 'LaporanKegiatan', milik_id: id }], sesi.akunId)[0].id;
      const ubah = {};
      ubah[id] = { foto_id: fotoId };
      dbUbah_('LaporanKegiatan', ubah, sesi.akunId);
      if (usang) dbHapusLunak_('Foto', [usang.id], sesi.akunId);
      catatAudit_(sesi.akunId, 'unggah_foto', 'LaporanKegiatan', id, sasaran.hak === 'admin' ? alasan_(data) : '');
      selesaiUbah_(['kesantrian', 'foto']);
    });
  } catch (galat) {
    buangBerkas_([berkas.getId()]);
    throw galat;
  }
  return { fotoId: fotoId };
}

/** Foto kegiatan terlihat oleh yang boleh melihat laporannya. Wali tidak pernah. */
function bolehFotoKegiatan_(sesi, laporanId) {
  if (!punyaPeran_(sesi, ['musyrif'])) return false;
  const x = dbCari_('LaporanKegiatan', laporanId);
  return !!x && terlihatMusyrif_(sesi, x);
}

/** Berkas dari unggahan yang gagal disimpan dipindah ke sampah Drive. */
function buangBerkas_(ids) {
  ids.forEach(function (id) {
    try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { console.warn('Berkas lama tidak terhapus: ' + e.message); }
  });
}

function petaFoto_() {
  return denganCache_('petafoto_' + versi_('foto'), 3600, function () {
    const peta = {};
    dbSemua_('Foto', { termasukDihapus: true }).forEach(function (f) {
      // Foto yang sudah diganti tidak dikirim lagi; yang sudah diarsipkan tetap dikenali pemiliknya.
      if (!f.dihapus_pada || f.diarsipkan_pada) peta[f.id] = [f.berkas_id, f.kecil_id, f.milik, f.milik_id, f.diarsipkan_pada ? 1 : 0];
    });
    return peta;
  });
}

/** Foto yang boleh dilihat selain oleh Admin. */
function hakFoto_(sesi) {
  return denganCache_('hakfoto_' + versi_('induk') + '_' + versi_('akun') + '_' + sesi.akunId, 600, function () {
    const hak = { Santri: unit_() === 'supreme' ? {} : santriTerlihat_(sesi), Pegawai: {} };
    if (sesi.pegawaiId) {
      hak.Pegawai[sesi.pegawaiId] = true;
      const p = dbCari_('Pegawai', sesi.pegawaiId);
      if (p && p.santri_id) hak.Santri[p.santri_id] = true;
    }
    return hak;
  });
}

/** Maksimal 24 foto kecil atau 1 foto penuh per panggilan. Yang tidak berhak dilewati. */
function apiFotoAmbil_(konteks, data) {
  const besar = !!data.besar;
  const diminta = Array.isArray(data.daftar) ? data.daftar.slice(0, besar ? 1 : 24).map(String) : [];
  const peta = petaFoto_();
  const admin = punyaPeran_(konteks.sesi, ['admin']);
  const hak = admin ? null : hakFoto_(konteks.sesi);
  const foto = {};
  const ditolak = [];
  const arsip = []; // sudah dipindah ke arsip pondok
  diminta.forEach(function (id) {
    const f = Object.prototype.hasOwnProperty.call(peta, id) ? peta[id] : null;
    const boleh = !!f && (admin || (f[2] === 'LaporanKegiatan' ? bolehFotoKegiatan_(konteks.sesi, f[3])
      : f[2] === 'Pembayaran' ? bolehBukti_(konteks.sesi, f[3]) : !!(hak[f[2]] && hak[f[2]][f[3]])));
    if (!boleh) { ditolak.push(id); return; }
    if (f[4]) { arsip.push(id); return; }
    // Foto kegiatan dan bukti bayar hanya punya satu ukuran.
    const berkasId = besar || !f[1] ? f[0] : f[1];
    try {
      foto[id] = 'data:image/jpeg;base64,' + denganCache_('isi_' + berkasId, 21600, function () {
        return Utilities.base64Encode(DriveApp.getFileById(berkasId).getBlob().getBytes());
      });
    } catch (e) {
      console.warn('Foto tidak terbaca: ' + e.message);
    }
  });
  return { foto: foto, ditolak: ditolak, arsip: arsip };
}
