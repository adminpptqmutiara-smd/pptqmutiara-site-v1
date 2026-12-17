/**
 * Kesantrian (tahap 5): laporan kegiatan dan absen asrama, pelanggaran, konfirmasi
 * pelanggaran berat, daftar tamu, tampilan wali, serta koreksi Admin.
 *
 * Aturan utama (PRD 5.4): pelanggaran berat tidak pernah terlihat wali dan tidak
 * mengirim WhatsApp sebelum disetujui Mudir. Keputusan dibuat di server Supreme dan dijalankan
 * di unit lewat layananMudirPutusan_ (Mudir.gs); tidak ada rute portal unit yang bisa memutuskan.
 * Aturan ubah sama dengan akademik: isian sendiri 24 jam, setelahnya Admin dengan alasan.
 */
const KESANTRIAN = Object.freeze({
  KEGIATAN: Object.freeze(['Tahajjud', 'Shalat Jamaah', 'Takrir', "Muraja'ah", 'Piket']),
  WAKTU: Object.freeze(['Dini Hari', 'Subuh', 'Pagi', 'Dzuhur', 'Ashar', 'Maghrib', 'Isya', 'Malam']),
  KATEGORI: Object.freeze(['Ringan', 'Sedang', 'Berat']),
  TINDAK: Object.freeze(['Sedang Dibina', 'Selesai Dibina']),
  TIDAK_PERLU: 'Tidak Perlu',
  MENUNGGU: 'Menunggu Konfirmasi',
  DISETUJUI: 'Disetujui',
  DITOLAK: 'Ditolak',
  BAWAAN_PELANGGARAN_HARI: 90,
  MAKS_WALI: 200
});

/* ---------- Siapa melihat apa ---------- */

/** Santri milik pegawai ini sendiri bila ia musyrif yang masih santri; '' bila bukan. */
function santriDiri_(sesi) {
  const p = sesi.pegawaiId ? dbCari_('Pegawai', sesi.pegawaiId) : null;
  return p ? p.santri_id : '';
}

/** { asramaId: true } asrama yang dibina sendiri. */
function asramaSendiri_(sesi) {
  const peta = Object.create(null);
  if (!punyaPeran_(sesi, ['musyrif'])) return peta;
  dbLihat_('PembinaAsrama').forEach(function (p) { if (p.pegawai_id === sesi.pegawaiId) peta[p.asrama_id] = true; });
  return peta;
}

/** Matriks PRD: Musyrif melihat isiannya sendiri. Peninjauan lintas asrama dilakukan Mudir di server Supreme. */
function terlihatMusyrif_(sesi, baris) {
  return baris.dibuat_oleh === sesi.akunId;
}

/** Cache baca per akun; batal otomatis saat data kesantrian atau data induk berubah. */
function cacheKesantrian_(konteks, nama, bagian, bangun) {
  const kunci = ['kst', nama, versi_('kesantrian'), versi_('akademik'), versi_('induk'), konteks.sesi.akunId, konteks.sesi.peran.join('.'), hariIni_()]
    .concat(bagian).join('_');
  return denganCache_(kunci, AKADEMIK.CACHE_DETIK, bangun);
}

/** Santri yang terlihat di portal musyrif, dengan tanda boleh diisi. */
function santriAsrama_(sesi) {
  const milik = binaanSendiri_(sesi, 'asrama');
  const halaqah = petaNama_('Halaqah');
  const asrama = petaNama_('Asrama');
  return santriTugas_(sesi, 'asrama').map(function (s) {
    const h = ringkasSantri_(s, halaqah, milik[s.id]);
    h.asramaId = s.asrama_id;
    h.asrama = asrama[s.asrama_id] || '';
    return h;
  }).sort(urutNama_);
}

/** Asrama yang tampil di portal musyrif beserta anggotanya yang aktif. */
function daftarAsrama_(sesi) {
  const milik = asramaSendiri_(sesi);
  const anggota = Object.create(null);
  dbLihat_('Santri').forEach(function (s) {
    if (s.status === 'Aktif') (anggota[s.asrama_id] = anggota[s.asrama_id] || []).push(s.id);
  });
  return dbLihat_('Asrama')
    .filter(function (a) { return milik[a.id]; })
    .map(function (a) { return { id: a.id, nama: a.nama, milik: !!milik[a.id], anggota: anggota[a.id] || [] }; })
    .sort(urutNama_);
}

function daftarJenis_() {
  const urutan = { Ringan: 0, Sedang: 1, Berat: 2 };
  return dbLihat_('JenisPelanggaran')
    .map(function (j) { return { id: j.id, nama: j.nama, kategori: j.kategori, sanksi: j.sanksi_baku }; })
    .sort(function (a, b) { return urutan[a.kategori] - urutan[b.kategori] || urutNama_(a, b); });
}

/* ---------- Laporan kegiatan dan absen asrama ---------- */

/** { laporanId: [baris absen] } untuk sumber 'asrama'. */
function absenAsrama_(dari, laporanDicari) {
  const peta = Object.create(null);
  dbSejak_('Absen', dari).forEach(function (a) {
    if (a.sumber !== 'asrama' || !laporanDicari[a.sesi_id]) return;
    (peta[a.sesi_id] = peta[a.sesi_id] || []).push(a);
  });
  return peta;
}

function bentukLaporan_(daftar, dari, pengisi) {
  const dicari = Object.create(null);
  daftar.forEach(function (x) { dicari[x.id] = true; });
  const absen = absenAsrama_(dari, dicari);
  const jenis = namaSemua_('JenisPelanggaran');
  const pelanggaran = Object.create(null);
  dbSejak_('Pelanggaran', dari).forEach(function (p) {
    if (p.laporan_id && dicari[p.laporan_id]) {
      (pelanggaran[p.laporan_id] = pelanggaran[p.laporan_id] || []).push([p.santri_id, jenis[p.jenis_id] || '', p.jenis_id]);
    }
  });
  const asrama = namaSemua_('Asrama');
  return daftar.map(function (x) {
    return {
      id: x.id, tanggal: x.tanggal.substring(0, 10), kegiatan: x.kegiatan, waktu: x.waktu, uraian: x.uraian,
      asramaId: x.asrama_id, asrama: asrama[x.asrama_id] || '', fotoId: x.foto_id,
      penulis: pengisi[x.dibuat_oleh] || 'Petugas', dibuat: x.dibuat_pada, diubah: x.diubah_pada,
      absen: (absen[x.id] || []).map(function (a) { return [a.santri_id, a.status, a.keterangan]; }),
      pelanggaran: pelanggaran[x.id] || []
    };
  });
}

function apiKegiatanData_(konteks, data) {
  const sesi = konteks.sesi;
  const r = rentang_(data, AKADEMIK.RENTANG_HARI);
  return cacheKesantrian_(konteks, 'kegiatan', [r.dari, r.sampai], function () {
    const asrama = daftarAsrama_(sesi);
    const santri = santriAsrama_(sesi);
    const dikenal = Object.create(null);
    santri.forEach(function (s) { dikenal[s.id] = true; });
    const milik = asramaSendiri_(sesi);
    const mentah = dbSejak_('LaporanKegiatan', r.dari).filter(function (x) { return dalamRentang_(x, r) && terlihatMusyrif_(sesi, x); });
    const perId = Object.create(null);
    mentah.forEach(function (x) { perId[x.id] = x; });
    const laporan = bentukLaporan_(mentah, r.dari, namaPengisi_()).sort(urutTerbaru_);
    const namaSantri = namaSemua_('Santri');
    const lain = {};
    laporan.forEach(function (x) {
      x.ubahSampai = milik[x.asramaId] ? ubahSampai_(sesi, perId[x.id]) : '';
      x.absen.forEach(function (a) { if (!dikenal[a[0]]) lain[a[0]] = namaSantri[a[0]] || ''; });
    });
    return {
      hariIni: r.hariIni, dari: r.dari, sampai: r.sampai, kegiatan: KESANTRIAN.KEGIATAN, waktu: KESANTRIAN.WAKTU,
      asrama: asrama, santri: santri, laporan: laporan, lain: lain, jenis: daftarJenis_(),
      diri: santriDiri_(sesi), bisaCatat: punyaPeran_(sesi, ['musyrif'])
    };
  });
}

/** Satu laporan per asrama, tanggal, kegiatan, dan waktu. */
function tolakLaporanGanda_(asramaId, isi, kecualiId) {
  const ganda = dbSejak_('LaporanKegiatan', isi.tanggal).filter(function (x) {
    return x.id !== kecualiId && x.asrama_id === asramaId && x.tanggal.substring(0, 10) === isi.tanggal &&
      x.kegiatan === isi.kegiatan && x.waktu === isi.waktu;
  })[0];
  if (ganda) {
    const nama = namaPengisi_()[ganda.dibuat_oleh] || 'petugas lain';
    const galat = new GalatApp('Laporan ' + isi.kegiatan + ' ' + isi.waktu + ' tanggal ini sudah diisi oleh ' + nama + '.', 'SUDAH_ADA');
    galat.isian = 'waktu';
    throw galat;
  }
}

function apiLaporanSimpan_(konteks, data) {
  const sesi = konteks.sesi;
  const aktor = sesi.akunId;
  const id = String(data.id || '');
  const binaan = asramaSendiri_(sesi);
  let lama = null;
  let potongan = null;
  let hak = 'sendiri';
  let asramaId = '';
  if (id) {
    potongan = potonganId_('LaporanKegiatan', id);
    lama = barisPotongan_(potongan, id);
    hak = hakUbah_(sesi, lama, function () { return !!binaan[lama.asrama_id]; });
    asramaId = lama.asrama_id;
    if (data.asrama_id && String(data.asrama_id) !== asramaId) {
      throw galatIsian_('asrama_id', 'Asrama pada laporan yang sudah tersimpan tidak bisa diganti.');
    }
  } else {
    if (!punyaPeran_(sesi, ['musyrif'])) throw new GalatApp('Admin hanya mengoreksi data yang sudah ada.', 'DITOLAK');
    asramaId = String(data.asrama_id || '');
    if (!binaan[asramaId] || !dbCari_('Asrama', asramaId)) throw galatDitolak_();
  }
  const alasan = hak === 'admin' ? alasan_(data) : '';
  const isi = {
    tanggal: tanggalIsian_(data, lama, hak === 'admin'),
    kegiatan: pilihan_(data, 'kegiatan', 'jenis kegiatan', KESANTRIAN.KEGIATAN),
    waktu: pilihan_(data, 'waktu', 'waktu', KESANTRIAN.WAKTU),
    uraian: teks_(data, 'uraian', 'Uraian', { maks: 1000, baris: true })
  };
  const daftar = isianAbsen_(data);
  // Pelanggaran yang tertaut mengikuti tanggal laporan, jadi tanggalnya tidak boleh bergeser.
  if (lama && isi.tanggal !== lama.tanggal.substring(0, 10) &&
      dbSejak_('Pelanggaran', lama.dibuat_pada.substring(0, 10)).some(function (p) { return p.laporan_id === id; })) {
    throw galatIsian_('tanggal', 'Tanggal tidak bisa diubah karena sudah ada pelanggaran dari laporan ini.');
  }
  if (!lama || isi.tanggal !== lama.tanggal.substring(0, 10) || isi.kegiatan !== lama.kegiatan || isi.waktu !== lama.waktu) {
    tolakLaporanGanda_(asramaId, isi, id);
  }

  const anggota = Object.create(null);
  dbLihat_('Santri').forEach(function (s) { if (s.status === 'Aktif' && s.asrama_id === asramaId) anggota[s.id] = true; });

  const laporanId = lama ? lama.id : idBaru_();
  let potonganAbsen = null;
  const tercatat = Object.create(null);
  if (lama) {
    potonganAbsen = potonganSejak_('Absen', lama.dibuat_pada.substring(0, 10));
    potonganAbsen.baris.forEach(function (a) {
      if (!a.dihapus_pada && a.sumber === 'asrama' && a.sesi_id === laporanId) tercatat[a.santri_id] = a;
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
    if (!anggota[a.santri_id]) throw galatIsian_('absen', 'Penghuni asrama sudah berubah. Muat ulang halaman.');
    baru.push(Object.assign({ sumber: 'asrama', sesi_id: laporanId }, a));
  });
  // Laporan baru harus memuat seluruh penghuni asrama.
  if (!lama && (!baru.length || baru.length !== Object.keys(anggota).length)) {
    throw galatIsian_('absen', 'Penghuni asrama sudah berubah. Muat ulang halaman.');
  }

  if (potonganAbsen) dbUbah_('Absen', ubah, aktor, { potongan: potonganAbsen });
  // Baris absen ditulis lebih dulu: bila terputus, tidak ada laporan tanpa daftar hadir.
  dbTambah_('Absen', baru, aktor);
  if (lama) {
    const perubahan = {};
    perubahan[laporanId] = isi;
    dbUbah_('LaporanKegiatan', perubahan, aktor, { potongan: potongan });
  } else {
    dbTambah_('LaporanKegiatan', [Object.assign({ id: laporanId, asrama_id: asramaId, foto_id: '' }, isi)], aktor);
  }
  if (hak === 'admin') catatAudit_(aktor, 'koreksi_laporan', 'LaporanKegiatan', laporanId, alasan);
  selesaiUbah_(['kesantrian']);
  const dibuat = lama ? lama.dibuat_pada : sekarang_();
  return { id: laporanId, ubahSampai: hak === 'admin' ? '' : waktuTeks_(new Date(batasUbah_({ dibuat_pada: dibuat }))) };
}

/* ---------- Pelanggaran ---------- */

/** Hanya yang tidak perlu konfirmasi atau sudah disetujui. Keadaan yang tidak dikenal disembunyikan. */
function tampilWali_(p) {
  if (p.status_konfirmasi === KESANTRIAN.DISETUJUI) return true;
  return p.status_konfirmasi === KESANTRIAN.TIDAK_PERLU && (p.kategori === 'Ringan' || p.kategori === 'Sedang');
}

/** Sidik isi pelanggaran: persetujuan dan pesan WA hanya berlaku untuk isi yang sama. */
function sidikPelanggaran_(p) {
  return kunciRahasia_('plg_', JSON.stringify([p.santri_id, p.jenis_id, p.kategori, p.tanggal.substring(0, 10), p.kronologi, p.sanksi]))
    .substring(4, 24);
}

function petaPelanggaran_() {
  const akun = namaPengisi_();
  const asrama = namaSemua_('Asrama');
  const santri = Object.create(null);
  dbSemua_('Santri', { termasukDihapus: true }).forEach(function (s) {
    santri[s.id] = { nama: s.nama, nis: s.nis, fotoId: s.foto_id, asrama: asrama[s.asrama_id] || '' };
  });
  const laporan = Object.create(null);
  dbSemua_('LaporanKegiatan', { termasukDihapus: true }).forEach(function (x) {
    laporan[x.id] = x.kegiatan + ' ' + x.waktu;
  });
  return { pengisi: akun, santri: santri, jenis: namaSemua_('JenisPelanggaran'), laporan: laporan };
}

/** Bentuk lengkap untuk petugas. Tidak dipakai untuk wali. */
function bentukPelanggaran_(p, peta) {
  const s = peta.santri[p.santri_id] || { nama: '', nis: '', fotoId: '', asrama: '' };
  return {
    id: p.id, tanggal: p.tanggal.substring(0, 10), santriId: p.santri_id, santri: s.nama, nis: s.nis, fotoId: s.fotoId, asrama: s.asrama,
    jenisId: p.jenis_id, jenis: peta.jenis[p.jenis_id] || '', kategori: p.kategori, kronologi: p.kronologi, sanksi: p.sanksi,
    tindak: p.tindak_lanjut, status: p.status_konfirmasi, alasan: p.alasan_konfirmasi,
    konfirmator: p.dikonfirmasi_oleh ? (POLA_PUTUSAN_.test(p.dikonfirmasi_oleh) ? 'Mudir' : peta.pengisi[p.dikonfirmasi_oleh] || 'Petugas') : '', dikonfirmasi: p.dikonfirmasi_pada,
    terkirim: p.terkirim_wali, laporanId: p.laporan_id, laporan: peta.laporan[p.laporan_id] || '',
    penulis: peta.pengisi[p.dibuat_oleh] || 'Petugas', dibuat: p.dibuat_pada, diubah: p.diubah_pada
  };
}

/** Bekal pemberi keputusan: sidik isi yang dilihatnya dan contoh pesan yang akan diterima wali. */
function lengkapiKeputusan_(h, p) {
  h.sidik = sidikPelanggaran_(p);
  h.pratinjau = pesanPelanggaran_('(nama wali)', p);
}

/** Rentang daftar pelanggaran; bawaannya lebih panjang daripada data harian. */
function rentangPelanggaran_(data, maksHari) {
  const sampai = tanggal_(data, 'sampai', 'Tanggal akhir') || hariIni_();
  return rentang_({ sampai: sampai, dari: data.dari || geserHari_(sampai, -KESANTRIAN.BAWAAN_PELANGGARAN_HARI) }, maksHari);
}

/** Yang masih menunggu keputusan selalu ikut, berapa pun umurnya. */
function pilihPelanggaran_(r, saring) {
  return dbSemua_('Pelanggaran').filter(function (p) {
    return saring(p) && (dalamRentang_(p, r) || p.status_konfirmasi === KESANTRIAN.MENUNGGU);
  });
}

function apiPelanggaranData_(konteks, data) {
  const sesi = konteks.sesi;
  const r = rentangPelanggaran_(data, AKADEMIK.RENTANG_HARI);
  return cacheKesantrian_(konteks, 'pelanggaran', [r.dari, r.sampai], function () {
    const santri = santriAsrama_(sesi);
    const milik = binaanSendiri_(sesi, 'asrama');
    const diri = santriDiri_(sesi);
    const peta = petaPelanggaran_();
    const baris = pilihPelanggaran_(r, function (p) { return p.santri_id !== diri && terlihatMusyrif_(sesi, p); })
      .map(function (p) {
        const h = bentukPelanggaran_(p, peta);
        h.ubahSampai = milik[p.santri_id] ? ubahSampai_(sesi, p) : '';
        return h;
      }).sort(urutTerbaru_);
    return {
      hariIni: r.hariIni, dari: r.dari, sampai: r.sampai, santri: santri, jenis: daftarJenis_(), baris: baris, diri: diri,
      bisaCatat: punyaPeran_(sesi, ['musyrif'])
    };
  });
}

/** Satu laporan tidak mencatat jenis pelanggaran yang sama dua kali untuk santri yang sama. */
function periksaTautanLaporan_(laporanId, santriId, jenisId, kecualiId) {
  const x = dbCari_('LaporanKegiatan', laporanId);
  if (!x) throw new GalatApp('Laporan kegiatan tidak ditemukan. Muat ulang halaman.', 'TIDAK_ADA');
  const awal = x.dibuat_pada.substring(0, 10);
  const hadir = dbSejak_('Absen', awal).some(function (a) { return a.sumber === 'asrama' && a.sesi_id === laporanId && a.santri_id === santriId; });
  if (!hadir) throw galatIsian_('santri_id', 'Santri ini tidak ada di daftar hadir laporan tersebut.');
  const ganda = dbSejak_('Pelanggaran', awal).some(function (p) {
    return p.id !== kecualiId && p.laporan_id === laporanId && p.santri_id === santriId && p.jenis_id === jenisId;
  });
  if (ganda) {
    const galat = new GalatApp('Pelanggaran ini sudah dicatat dari laporan tersebut.', 'SUDAH_ADA');
    galat.isian = 'jenis_id';
    throw galat;
  }
  return x;
}

function apiPelanggaranSimpan_(konteks, data) {
  const sesi = konteks.sesi;
  const aktor = sesi.akunId;
  const id = String(data.id || '');
  const binaan = binaanSendiri_(sesi, 'asrama');
  const diri = santriDiri_(sesi);
  let lama = null;
  let potongan = null;
  let hak = 'sendiri';
  if (id) {
    potongan = potonganId_('Pelanggaran', id);
    lama = barisPotongan_(potongan, id);
    hak = hakUbah_(sesi, lama, function () { return !!binaan[lama.santri_id]; });
  } else if (!punyaPeran_(sesi, ['musyrif'])) {
    throw new GalatApp('Pelanggaran hanya dicatat Musyrif. Admin mengoreksi data yang sudah ada.', 'DITOLAK');
  }
  if (diri && String(data.santri_id || '') === diri) {
    throw new GalatApp('Anda tidak bisa mencatat pelanggaran diri sendiri.', 'DITOLAK');
  }
  const santriId = santriIsian_(data, lama, hak, binaan);
  const alasan = hak === 'admin' ? alasan_(data) : '';

  const jenisId = String(data.jenis_id || '');
  if (!jenisId) throw galatIsian_('jenis_id', 'Pilih jenis pelanggaran.');
  let kategori;
  if (lama && jenisId === lama.jenis_id) {
    // Jenis tidak diganti: tingkatnya tetap seperti saat dicatat.
    kategori = lama.kategori;
  } else {
    const jenis = dbCari_('JenisPelanggaran', jenisId);
    if (!jenis) throw galatIsian_('jenis_id', 'Jenis pelanggaran tidak ditemukan. Muat ulang halaman.');
    kategori = jenis.kategori;
  }

  const laporanId = lama ? lama.laporan_id : String(data.laporan_id || '');
  let tanggal;
  if (laporanId) {
    // Isian dari laporan: laporannya milik sendiri (kecuali koreksi Admin) dan tanggalnya mengikuti laporan.
    // Laporan yang sudah disembunyikan Admin tidak lagi membatasi koreksi pelanggarannya.
    const x = !lama || ((santriId !== lama.santri_id || jenisId !== lama.jenis_id) && dbCari_('LaporanKegiatan', laporanId))
      ? periksaTautanLaporan_(laporanId, santriId, jenisId, id) : null;
    if (!lama && !terlihatMusyrif_(sesi, x)) throw galatDitolak_();
    tanggal = lama ? lama.tanggal.substring(0, 10) : x.tanggal.substring(0, 10);
  } else {
    tanggal = tanggalIsian_(data, lama, hak === 'admin');
  }

  const isi = {
    tanggal: tanggal,
    santri_id: santriId,
    jenis_id: jenisId,
    kategori: kategori,
    kronologi: teks_(data, 'kronologi', 'Kronologi', { wajib: true, maks: 1000, baris: true }),
    sanksi: teks_(data, 'sanksi', 'Tindak lanjut', { maks: 300, baris: true }),
    tindak_lanjut: pilihan_(data, 'tindak_lanjut', 'status pembinaan', KESANTRIAN.TINDAK)
  };

  // Mengubah isi pelanggaran berat membatalkan keputusan sebelumnya. Status pembinaan saja tidak.
  const isiBerubah = !lama || ['santri_id', 'jenis_id', 'kronologi', 'sanksi'].some(function (k) { return isi[k] !== lama[k]; }) ||
    isi.tanggal !== lama.tanggal.substring(0, 10);
  const kosongkan = { dikonfirmasi_oleh: '', dikonfirmasi_pada: '', alasan_konfirmasi: '', terkirim_wali: false };
  if (isiBerubah) {
    Object.assign(isi, kosongkan, { status_konfirmasi: kategori === 'Berat' ? KESANTRIAN.MENUNGGU : KESANTRIAN.TIDAK_PERLU });
  }

  let hasilId = id;
  if (lama) {
    const perubahan = {};
    perubahan[id] = isi;
    dbUbah_('Pelanggaran', perubahan, aktor, { potongan: potongan });
    if (isiBerubah) batalkanWaPelanggaran_(id, aktor);
    if (lama.kategori !== kategori) catatAudit_(aktor, 'ubah_tingkat_pelanggaran', 'Pelanggaran', id, lama.kategori + ' menjadi ' + kategori);
  } else {
    hasilId = dbTambah_('Pelanggaran', [Object.assign({ laporan_id: laporanId }, isi)], aktor)[0].id;
  }
  if (hak === 'admin') catatAudit_(aktor, 'koreksi_pelanggaran', 'Pelanggaran', hasilId, alasan);
  selesaiUbah_(['kesantrian']);
  const dibuat = lama ? lama.dibuat_pada : sekarang_();
  return {
    id: hasilId, kategori: kategori, status: isiBerubah ? isi.status_konfirmasi : lama.status_konfirmasi, tanggal: tanggal,
    ubahSampai: hak === 'admin' ? '' : waktuTeks_(new Date(batasUbah_({ dibuat_pada: dibuat })))
  };
}

/** Pemberi keputusan dari server Supreme dicatat sebagai 'supreme:<akun>' dan tampil sebagai Mudir. */
const POLA_PUTUSAN_ = /^supreme:[A-Za-z0-9-]{8,40}$/;

/**
 * Keputusan Mudir atas satu pelanggaran berat. Hanya dipanggil dari layananMudirPutusan_ (di dalam lock).
 * Aman diulang: keputusan yang sama dari pemutus yang sama dijawab sama tanpa menulis atau mengirim ulang.
 */
function putuskanPelanggaran_(aktor, data) {
  if (!POLA_PUTUSAN_.test(aktor)) throw galatDitolak_();
  const id = String(data.id || '');
  const potongan = potonganId_('Pelanggaran', id);
  const p = barisPotongan_(potongan, id);
  if (!p) throw new GalatApp('Data tidak ditemukan. Muat ulang halaman.', 'TIDAK_ADA');
  const setuju = pilihan_(data, 'keputusan', 'keputusan', ['setuju', 'tolak']) === 'setuju';
  const status = setuju ? KESANTRIAN.DISETUJUI : KESANTRIAN.DITOLAK;
  if (p.status_konfirmasi === status && p.dikonfirmasi_oleh === aktor) return { id: id, status: status, wa: '', ulang: true };
  if (p.status_konfirmasi !== KESANTRIAN.MENUNGGU) {
    throw new GalatApp('Pelanggaran ini sudah tidak menunggu konfirmasi. Muat ulang halaman.', 'SUDAH_ADA');
  }
  if (String(data.sidik || '') !== sidikPelanggaran_(p)) {
    throw new GalatApp('Isi laporan sudah diubah. Muat ulang lalu periksa lagi.', 'BERUBAH');
  }
  const alasan = setuju ? '' : alasan_(data);
  const isi = {
    status_konfirmasi: status,
    dikonfirmasi_oleh: aktor, dikonfirmasi_pada: sekarang_(), alasan_konfirmasi: alasan, terkirim_wali: false
  };
  const perubahan = {};
  perubahan[id] = isi;
  dbUbah_('Pelanggaran', perubahan, aktor, { potongan: potongan });
  const wa = setuju ? antreWaPelanggaran_(Object.assign({}, p, isi), aktor) : '';
  catatAudit_(aktor, setuju ? 'setujui_pelanggaran' : 'tolak_pelanggaran', 'Pelanggaran', id, alasan);
  selesaiUbah_(['kesantrian']);
  return { id: id, status: status, wa: wa, ulang: false };
}

/* ---------- WhatsApp pelanggaran berat ---------- */

const BULAN_ID_ = Object.freeze(['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']);

function tanggalIndonesia_(t) {
  return Number(t.substring(8, 10)) + ' ' + BULAN_ID_[Number(t.substring(5, 7)) - 1] + ' ' + t.substring(0, 4);
}

/** Isi pesan sesuai PRD: nama, tanggal, jenis, tindak lanjut. Kronologi hanya di portal. */
function pesanPelanggaran_(namaWali, p) {
  const santri = namaSemua_('Santri')[p.santri_id] || '';
  const jenis = namaSemua_('JenisPelanggaran')[p.jenis_id] || '';
  return [
    "Assalamu'alaikum, " + namaWali + '.',
    'Pemberitahuan kesantrian ' + namaPondok_() + ' ' + namaUnit_() + '.',
    '',
    'Nama santri: ' + santri,
    'Tanggal: ' + tanggalIndonesia_(p.tanggal),
    'Pelanggaran berat: ' + jenis,
    'Tindak lanjut: ' + (p.sanksi ? p.sanksi.replace(/\s*\n\s*/g, '; ') : p.tindak_lanjut),
    '',
    'Rincian dapat dilihat di portal wali.'
  ].join('\n');
}

function waliSantri_(santriId) {
  const ids = Object.create(null);
  dbLihat_('WaliSantri').forEach(function (l) { if (l.santri_id === santriId) ids[l.wali_id] = true; });
  return dbLihat_('Wali').filter(function (w) { return ids[w.id]; });
}

/**
 * Dipanggil di dalam lock setelah disetujui. Mengembalikan 'antre', 'nonaktif', atau 'tanpa_nomor'.
 * Bila WhatsApp sedang dimatikan, pesan tidak menunggu diam-diam: dicatat Gagal dan bisa dikirim ulang Admin.
 */
function antreWaPelanggaran_(p, aktor) {
  const siap = waSiap_('pelanggaran');
  const sidik = sidikPelanggaran_(p);
  const wali = waliSantri_(p.santri_id);
  let antre = 0;
  let bernomor = 0;
  const daftar = (wali.length ? wali : [null]).map(function (w) {
    const nomor = w && /^08\d{8,12}$/.test(w.no_wa) ? w.no_wa : '';
    if (nomor) bernomor++;
    const keterangan = !w ? 'Santri belum punya data wali.' : !nomor ? 'Nomor WhatsApp wali belum diisi.'
      : !siap ? 'Pengiriman WhatsApp belum aktif saat disetujui.' : '';
    if (!keterangan) antre++;
    return barisWa_('pelanggaran_berat', w ? w.nama : namaSemua_('Santri')[p.santri_id] || '', nomor,
      pesanPelanggaran_(w ? w.nama : 'Bapak/Ibu Wali', p), keterangan ? 'Gagal' : 'Antre',
      p.id + ':' + (w ? w.id : '') + ':' + sidik, keterangan);
  });
  antreWa_(daftar, aktor);
  return antre ? 'antre' : bernomor ? 'nonaktif' : 'tanpa_nomor';
}

/** Dipanggil antrean tepat sebelum mengirim: penerima dan isi diperiksa ulang dari data terbaru. */
function siapkanWaPelanggaran_(log) {
  const bagian = String(log.ref_id).split(':');
  const p = dbCari_('Pelanggaran', bagian[0]);
  if (!p || p.status_konfirmasi !== KESANTRIAN.DISETUJUI || p.kategori !== 'Berat' || sidikPelanggaran_(p) !== bagian[2]) {
    return { gagal: 'Dibatalkan: data pelanggaran berubah.' };
  }
  const w = waliSantri_(p.santri_id).filter(function (x) { return x.id === bagian[1]; })[0];
  if (!w) return { gagal: 'Wali tidak lagi terhubung dengan santri.' };
  if (!/^08\d{8,12}$/.test(w.no_wa)) return { gagal: 'Nomor WhatsApp wali belum diisi.' };
  return { tujuan: w.no_wa, nama: w.nama, pesan: pesanPelanggaran_(w.nama, p) };
}

/** Dipanggil di dalam lock setelah Fonnte menerima pesan. */
function tandaiPelanggaranTerkirim_(log) {
  const bagian = String(log.ref_id).split(':');
  const potongan = potonganId_('Pelanggaran', bagian[0]);
  const p = barisPotongan_(potongan, bagian[0]);
  if (!p || p.terkirim_wali || sidikPelanggaran_(p) !== bagian[2]) return;
  const ubah = {};
  ubah[p.id] = { terkirim_wali: true };
  dbUbah_('Pelanggaran', ubah, 'sistem', { potongan: potongan });
  selesaiUbah_(['kesantrian']);
}

/** Pesan yang belum terkirim untuk isi lama dibatalkan. Dipanggil di dalam lock. */
function batalkanWaPelanggaran_(pelanggaranId, aktor) {
  const ubah = {};
  dbLihat_('LogWA').forEach(function (b) {
    if (b.jenis === 'pelanggaran_berat' && b.status === 'Antre' && b.ref_id.indexOf(pelanggaranId + ':') === 0) {
      ubah[b.id] = { status: 'Gagal', keterangan: 'Dibatalkan: data pelanggaran berubah.' };
    }
  });
  if (!Object.keys(ubah).length) return;
  dbUbah_('LogWA', ubah, aktor);
  tandaiAntrean_();
}

/* ---------- Daftar tamu ---------- */

function bentukTamu_(b, pengisi, santri) {
  return {
    id: b.id, tanggal: b.tanggal.substring(0, 10), datang: b.jam_datang, pulang: b.jam_pulang, nama: b.nama, asal: b.asal,
    keperluan: b.keperluan, santriId: b.santri_id, santri: santri[b.santri_id] || '', hp: b.no_hp,
    penulis: pengisi[b.dibuat_oleh] || 'Petugas', dibuat: b.dibuat_pada, diubah: b.diubah_pada
  };
}

function urutTamu_(a, b) {
  return b.tanggal.localeCompare(a.tanggal) || b.datang.localeCompare(a.datang) || b.dibuat.localeCompare(a.dibuat);
}

function apiTamuData_(konteks, data) {
  const sesi = konteks.sesi;
  const r = rentang_(data, AKADEMIK.RENTANG_HARI);
  return cacheKesantrian_(konteks, 'tamu', [r.dari, r.sampai], function () {
    const pengisi = namaPengisi_();
    const nama = namaSemua_('Santri');
    const awalSisa = geserHari_(r.hariIni, -AKADEMIK.BAWAAN_HARI);
    const jaga = punyaPeran_(sesi, ['musyrif']);
    // Tamu yang belum tercatat pulang selalu ikut agar bisa ditandai.
    const baris = dbSejak_('Tamu', r.dari < awalSisa ? r.dari : awalSisa)
      .filter(function (b) { return dalamRentang_(b, r) || (!b.jam_pulang && b.tanggal.substring(0, 10) >= awalSisa); })
      .map(function (b) {
        const h = bentukTamu_(b, pengisi, nama);
        h.ubahSampai = jaga ? ubahSampai_(sesi, b) : '';
        return h;
      }).sort(urutTamu_);
    return { hariIni: r.hariIni, dari: r.dari, sampai: r.sampai, santri: santriAsrama_(sesi), baris: baris, bisaCatat: jaga };
  });
}

function jam_(data, kunci, label, wajib) {
  const nilai = teks_(data, kunci, label, { wajib: wajib, maks: 5 });
  if (nilai && !/^([01]\d|2[0-3]):[0-5]\d$/.test(nilai)) throw galatIsian_(kunci, label + ' tidak valid. Contoh: 08:30.');
  return nilai;
}

function noHp_(data, kunci) {
  const nilai = teks_(data, kunci, 'Nomor HP', { maks: 20 });
  if (!nilai) return '';
  const angka = nilai.replace(/\D/g, '');
  if (!/^\+?[\d ()-]+$/.test(nilai) || angka.length < 8 || angka.length > 15) throw galatIsian_(kunci, 'Nomor HP tidak valid. Contoh: 081234567890.');
  return nilai;
}

/** Jam pulang disimpan "HH:mm", atau "yyyy-MM-dd HH:mm" bila pulang di hari lain. */
function pulang_(data, tanggal, datang) {
  const jam = jam_(data, 'jam_pulang', 'Jam pulang');
  if (!jam) return '';
  const hari = tanggal_(data, 'tanggal_pulang', 'Tanggal pulang') || tanggal;
  if (hari < tanggal) throw galatIsian_('tanggal_pulang', 'Tanggal pulang tidak boleh sebelum tanggal datang.');
  if (hari > hariIni_()) throw galatIsian_('tanggal_pulang', 'Tanggal pulang tidak boleh di masa depan.');
  if (hari === tanggal && jam < datang) throw galatIsian_('jam_pulang', 'Jam pulang tidak boleh sebelum jam datang.');
  return hari === tanggal ? jam : hari + ' ' + jam;
}

function apiTamuSimpan_(konteks, data) {
  const sesi = konteks.sesi;
  const aktor = sesi.akunId;
  const id = String(data.id || '');
  let lama = null;
  let potongan = null;
  let hak = 'sendiri';
  if (id) {
    potongan = potonganId_('Tamu', id);
    lama = barisPotongan_(potongan, id);
    hak = hakUbah_(sesi, lama, function () { return punyaPeran_(sesi, ['musyrif']); });
  } else if (!punyaPeran_(sesi, ['musyrif'])) {
    throw new GalatApp('Admin hanya mengoreksi data yang sudah ada.', 'DITOLAK');
  }
  const alasan = hak === 'admin' ? alasan_(data) : '';
  const tanggal = tanggalIsian_(data, lama, hak === 'admin');
  const datang = jam_(data, 'jam_datang', 'Jam datang', true);
  let santriId = String(data.santri_id || '');
  if (santriId && !(lama && santriId === lama.santri_id)) {
    santriId = santriIsian_(data, lama, hak, hak === 'admin' ? null : petaSantriTamu_(sesi));
  }
  const isi = {
    tanggal: tanggal,
    jam_datang: datang,
    jam_pulang: pulang_(data, tanggal, datang),
    nama: teks_(data, 'nama', 'Nama tamu', { wajib: true, maks: 100 }),
    asal: teks_(data, 'asal', 'Asal', { wajib: true, maks: 100 }),
    keperluan: teks_(data, 'keperluan', 'Keperluan', { wajib: true, maks: 200 }),
    santri_id: santriId,
    no_hp: noHp_(data, 'no_hp')
  };
  let hasilId = id;
  if (lama) {
    const perubahan = {};
    perubahan[id] = isi;
    dbUbah_('Tamu', perubahan, aktor, { potongan: potongan });
  } else {
    hasilId = dbTambah_('Tamu', [isi], aktor)[0].id;
  }
  if (hak === 'admin') catatAudit_(aktor, 'koreksi_tamu', 'Tamu', hasilId, alasan);
  selesaiUbah_(['kesantrian']);
  const dibuat = lama ? lama.dibuat_pada : sekarang_();
  return { id: hasilId, pulang: isi.jam_pulang, ubahSampai: hak === 'admin' ? '' : waktuTeks_(new Date(batasUbah_({ dibuat_pada: dibuat }))) };
}

/** Pilihan santri yang dikunjungi: santri binaan, termasuk diri sendiri. */
function petaSantriTamu_(sesi) {
  const peta = Object.create(null);
  santriTugas_(sesi, 'asrama').forEach(function (s) { peta[s.id] = true; });
  return peta;
}

/** Petugas jaga mana pun boleh menandai kepulangan tamu yang belum tercatat pulang. */
function apiTamuPulang_(konteks, data) {
  const aktor = konteks.sesi.akunId;
  const id = String(data.id || '');
  const potongan = potonganId_('Tamu', id);
  const b = barisPotongan_(potongan, id);
  if (!b) throw new GalatApp('Data tidak ditemukan. Muat ulang halaman.', 'TIDAK_ADA');
  if (b.jam_pulang) throw new GalatApp('Tamu ini sudah ditandai pulang.', 'SUDAH_ADA');
  const kini = sekarang_();
  const hari = kini.substring(0, 10);
  const jam = kini.substring(11, 16);
  const tanggal = b.tanggal.substring(0, 10);
  if (hari === tanggal && jam < b.jam_datang) {
    throw new GalatApp('Jam datang tamu ini belum lewat. Periksa isiannya.', 'TIDAK_VALID');
  }
  const pulang = hari === tanggal ? jam : hari + ' ' + jam;
  const ubah = {};
  ubah[id] = { jam_pulang: pulang };
  dbUbah_('Tamu', ubah, aktor, { potongan: potongan });
  selesaiUbah_(['kesantrian']);
  return { id: id, pulang: pulang };
}

/* ---------- Beranda musyrif ---------- */

function apiMusyrifBeranda_(konteks) {
  const sesi = konteks.sesi;
  return cacheKesantrian_(konteks, 'beranda', [], function () {
    const hariIni = hariIni_();
    const diri = santriDiri_(sesi);
    const asrama = namaSemua_('Asrama');
    const laporan = dbSejak_('LaporanKegiatan', hariIni)
      .filter(function (x) { return x.tanggal.substring(0, 10) === hariIni && terlihatMusyrif_(sesi, x); });
    const dicari = Object.create(null);
    laporan.forEach(function (x) { dicari[x.id] = true; });
    const absen = absenAsrama_(hariIni, dicari);
    const pelanggaran = dbLihat_('Pelanggaran').filter(function (p) { return p.santri_id !== diri && terlihatMusyrif_(sesi, p); });
    const batas = geserHari_(hariIni, -7);
    const tamu = dbSejak_('Tamu', geserHari_(hariIni, -AKADEMIK.BAWAAN_HARI))
      .filter(function (b) { return !b.jam_pulang || b.tanggal.substring(0, 10) === hariIni; });
    const nama = namaSemua_('Santri');
    const pengisi = namaPengisi_();
    return {
      hariIni: hariIni,
      asrama: daftarAsrama_(sesi).map(function (a) { return { id: a.id, nama: a.nama, milik: a.milik, jumlah: a.anggota.length }; }),
      laporan: laporan.map(function (x) {
        const daftar = absen[x.id] || [];
        return {
          id: x.id, kegiatan: x.kegiatan, waktu: x.waktu, asrama: asrama[x.asrama_id] || '', dibuat: x.dibuat_pada,
          hadir: daftar.filter(function (a) { return a.status === 'Hadir'; }).length, total: daftar.length
        };
      }).sort(function (a, b) { return b.dibuat.localeCompare(a.dibuat); }),
      menunggu: pelanggaran.filter(function (p) { return p.status_konfirmasi === KESANTRIAN.MENUNGGU; }).length,
      ditolak: pelanggaran.filter(function (p) {
        return p.dibuat_oleh === sesi.akunId && p.status_konfirmasi === KESANTRIAN.DITOLAK && p.dikonfirmasi_pada.substring(0, 10) >= batas;
      }).length,
      tamu: tamu.map(function (b) { return bentukTamu_(b, pengisi, nama); }).sort(urutTamu_),
      catatanHariIni: catatanHariIni_(sesi, 'musyrif', hariIni)
    };
  });
}

/* ---------- Portal wali ---------- */

/** Pelanggaran satu anak yang boleh dilihat wali. Tidak memuat status atau alasan konfirmasi. */
function apiAnakPelanggaran_(konteks, data) {
  const id = String(data.santriId || '');
  if (konteks.sesi.anak.indexOf(id) === -1) throw galatDitolak_();
  return cacheKesantrian_(konteks, 'anak', [id], function () {
    const jenis = namaSemua_('JenisPelanggaran');
    const pengisi = namaPengisi_();
    const baris = dbLihat_('Pelanggaran')
      .filter(function (p) { return p.santri_id === id && tampilWali_(p); })
      .map(function (p) {
        return {
          id: p.id, tanggal: p.tanggal.substring(0, 10), jenis: jenis[p.jenis_id] || '', kategori: p.kategori,
          kronologi: p.kronologi, sanksi: p.sanksi, tindak: p.tindak_lanjut,
          penulis: pengisi[p.dibuat_oleh] || 'Petugas', dibuat: p.dibuat_pada
        };
      }).sort(urutTerbaru_).slice(0, KESANTRIAN.MAKS_WALI);
    return { hariIni: hariIni_(), santri: { id: id, nama: dbCari_('Santri', id).nama }, baris: baris };
  });
}

/* ---------- Rekap dan koreksi Admin ---------- */

function apiRekapKesantrian_(konteks, data) {
  const jenis = pilihan_(data, 'jenis', 'jenis data', ['kegiatan', 'pelanggaran', 'tamu']);
  const r = jenis === 'pelanggaran' ? rentangPelanggaran_(data, AKADEMIK.RENTANG_HARI) : rentang_(data, AKADEMIK.RENTANG_REKAP_HARI);
  return cacheKesantrian_(konteks, 'rekap', [jenis, r.dari, r.sampai], function () {
    const semuaSantri = dbSemua_('Santri', { termasukDihapus: true });
    const nama = Object.create(null);
    semuaSantri.forEach(function (s) { nama[s.id] = s.nama; });
    const halaqah = namaSemua_('Halaqah');
    const asrama = namaSemua_('Asrama');
    const pilihanSantri = semuaSantri.filter(function (s) { return !s.dihapus_pada; })
      .map(function (s) {
        const h = ringkasSantri_(s, halaqah, false);
        h.asrama = asrama[s.asrama_id] || '';
        return h;
      }).sort(urutNama_);
    const hasil = { jenis: jenis, hariIni: r.hariIni, dari: r.dari, sampai: r.sampai };

    if (jenis === 'kegiatan') {
      const mentah = dbSejak_('LaporanKegiatan', r.dari).filter(function (x) { return dalamRentang_(x, r); });
      hasil.kegiatan = KESANTRIAN.KEGIATAN;
      hasil.waktu = KESANTRIAN.WAKTU;
      hasil.baris = bentukLaporan_(mentah, r.dari, namaPengisi_()).sort(urutTerbaru_);
      hasil.namaSantri = {};
      hasil.baris.forEach(function (x) { x.absen.forEach(function (a) { hasil.namaSantri[a[0]] = nama[a[0]] || ''; }); });
      return hasil;
    }
    hasil.santri = pilihanSantri;
    if (jenis === 'tamu') {
      const pengisi = namaPengisi_();
      hasil.baris = dbSejak_('Tamu', r.dari).filter(function (b) { return dalamRentang_(b, r); })
        .map(function (b) { return bentukTamu_(b, pengisi, nama); }).sort(urutTamu_);
      return hasil;
    }
    const peta = petaPelanggaran_();
    hasil.jenisPelanggaran = daftarJenis_();
    hasil.baris = pilihPelanggaran_(r, function () { return true; }).map(function (p) {
      const h = bentukPelanggaran_(p, peta);
      if (p.status_konfirmasi === KESANTRIAN.MENUNGGU) lengkapiKeputusan_(h, p);
      return h;
    }).sort(urutTerbaru_);
    return hasil;
  });
}

function apiKesantrianSembunyikan_(konteks, data) {
  const aktor = konteks.sesi.akunId;
  const entitas = pilihan_(data, 'entitas', 'jenis data', ['laporan', 'pelanggaran', 'tamu']);
  const sheet = { laporan: 'LaporanKegiatan', pelanggaran: 'Pelanggaran', tamu: 'Tamu' }[entitas];
  const id = String(data.id || '');
  const potongan = potonganId_(sheet, id);
  const baris = barisPotongan_(potongan, id);
  if (!baris) throw new GalatApp('Data tidak ditemukan. Muat ulang halaman.', 'TIDAK_ADA');
  const alasan = alasan_(data);
  if (entitas === 'laporan') {
    const absen = potonganSejak_('Absen', baris.dibuat_pada.substring(0, 10));
    const ids = absen.baris
      .filter(function (a) { return !a.dihapus_pada && a.sumber === 'asrama' && a.sesi_id === id; })
      .map(function (a) { return a.id; });
    dbHapusLunak_('Absen', ids, aktor, { potongan: absen });
  }
  dbHapusLunak_(sheet, [id], aktor, { potongan: potongan });
  if (entitas === 'pelanggaran') batalkanWaPelanggaran_(id, aktor);
  catatAudit_(aktor, 'sembunyikan_' + entitas, sheet, id, alasan);
  selesaiUbah_(['kesantrian']);
  return true;
}
