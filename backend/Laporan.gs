/**
 * Data laporan untuk semua portal dan dasbor Admin (tahap 7, PRD bagian 7).
 *
 * Satu pintu: portal dan jenis diperiksa terhadap peran, lalu baris dibatasi menurut
 * kepemilikan data sebelum apa pun dikirim. Berkas Excel dan PDF dibuat di browser
 * dari data ini, sehingga isinya tidak mungkin melebihi yang boleh dilihat.
 */
const LAPORAN = Object.freeze({
  PORTAL: Object.freeze({
    wali: Object.freeze({ peran: Object.freeze(['wali']), jenis: Object.freeze(['hafalan', 'absen', 'pelanggaran', 'tagihan']) }),
    tahfizh: Object.freeze({ peran: Object.freeze(['ustadz_tahfizh']), jenis: Object.freeze(['hafalan']) }),
    taklim: Object.freeze({ peran: Object.freeze(['ustadz_taklim']), jenis: Object.freeze(['absen']) }),
    musyrif: Object.freeze({ peran: Object.freeze(['musyrif']), jenis: Object.freeze(['absen', 'pelanggaran', 'tamu']) }),
    admin: Object.freeze({ peran: Object.freeze(['admin']), jenis: Object.freeze(['hafalan', 'absen', 'pelanggaran', 'tagihan', 'tamu']) })
  }),
  RENTANG_ABSEN_HARI: 93,
  CACHE_DASBOR: 60
});

/** Identitas santri untuk penyaring dan kolom laporan. Tanpa data wali atau alamat. */
function bahanSantriLaporan_() {
  const halaqah = namaSemua_('Halaqah');
  const asrama = namaSemua_('Asrama');
  const kelas = namaSemua_('KelasKitab');
  const ikut = Object.create(null);
  dbLihat_('AnggotaKelas').forEach(function (a) { if (kelas[a.kelas_id]) (ikut[a.santri_id] = ikut[a.santri_id] || []).push(kelas[a.kelas_id]); });
  const peta = Object.create(null);
  dbSemua_('Santri', { termasukDihapus: true }).forEach(function (s) {
    peta[s.id] = {
      id: s.id, nama: s.nama, nis: s.nis, halaqah: halaqah[s.halaqah_id] || '', asrama: asrama[s.asrama_id] || '',
      kelas: ikut[s.id] || [], aktif: !s.dihapus_pada && s.status === 'Aktif'
    };
  });
  return peta;
}

/** Santri yang tampil di penyaring: yang ada di lingkup dan masih aktif, ditambah yang muncul di baris. */
function santriLaporan_(peta, lingkup, muncul) {
  return Object.keys(peta)
    .filter(function (id) { return muncul[id] || (peta[id].aktif && (!lingkup || lingkup[id])); })
    .map(function (id) { return peta[id]; })
    .sort(urutNama_);
}

/** { santriId: true } dari santri aktif binaan untuk satu tugas . */
function lingkupTugas_(sesi, tugas) {
  const peta = Object.create(null);
  santriTugas_(sesi, tugas).forEach(function (s) { peta[s.id] = true; });
  return peta;
}

function lingkupAnak_(sesi) {
  const peta = Object.create(null);
  sesi.anak.forEach(function (id) { peta[id] = true; });
  return peta;
}

function apiLaporanData_(konteks, data) {
  const sesi = konteks.sesi;
  const portal = pilihan_(data, 'portal', 'portal', Object.keys(LAPORAN.PORTAL));
  const aturan = LAPORAN.PORTAL[portal];
  if (!punyaPeran_(sesi, aturan.peran)) throw galatDitolak_();
  const jenis = pilihan_(data, 'jenis', 'jenis laporan', LAPORAN.PORTAL.admin.jenis);
  if (aturan.jenis.indexOf(jenis) === -1) throw galatDitolak_();
  const r = rentang_(data, jenis === 'absen' ? LAPORAN.RENTANG_ABSEN_HARI : AKADEMIK.RENTANG_HARI);
  const kunci = ['lap', portal, jenis, r.dari, r.sampai, versi_('akademik'), versi_('kesantrian'), versi_('keuangan'), versi_('induk'),
    versi_('akun'), sesi.akunId, sesi.peran.join('.'), r.hariIni].join('_');
  return denganCache_(kunci, AKADEMIK.CACHE_DETIK, function () {
    const susun = { hafalan: laporanHafalan_, absen: laporanAbsen_, pelanggaran: laporanPelanggaran_, tagihan: laporanTagihan_, tamu: laporanTamu_ };
    const peta = bahanSantriLaporan_();
    const hasil = susun[jenis](sesi, portal, r, peta);
    const muncul = Object.create(null);
    hasil.muncul.forEach(function (id) { muncul[id] = true; });
    return {
      jenis: jenis, portal: portal, hariIni: r.hariIni, dari: r.dari, sampai: r.sampai,
      santri: santriLaporan_(peta, hasil.lingkup, muncul), baris: hasil.baris, kelompok: hasil.kelompok || []
    };
  });
}

function laporanHafalan_(sesi, portal, r) {
  const lingkup = portal === 'wali' ? lingkupAnak_(sesi) : portal === 'tahfizh' ? lingkupTugas_(sesi, 'tahfizh') : null;
  const pengisi = namaPengisi_();
  const baris = dbSejak_('SetoranHafalan', r.dari)
    .filter(function (b) { return dalamRentang_(b, r) && (!lingkup || lingkup[b.santri_id]); })
    .map(function (b) {
      const h = bentukSetoran_(b, pengisi);
      h.ayat = jumlahAyat_(b);
      delete h.diubah;
      return h;
    }).sort(urutTerbaru_);
  return { lingkup: lingkup, baris: baris, muncul: baris.map(function (b) { return b.santriId; }) };
}

/**
 * Baris absen dibuat ringkas: [tanggal, santriId, status, nomor kelompok, keterangan].
 * kelompok: [sumber, jenis kegiatan, kelas atau asrama, sesi atau waktu].
 */
function laporanAbsen_(sesi, portal, r) {
  const lingkup = portal === 'wali' ? lingkupAnak_(sesi)
    : portal === 'taklim' ? lingkupTugas_(sesi, 'taklim')
    : portal === 'musyrif' ? lingkupTugas_(sesi, 'asrama') : null;
  const kelompok = [];
  const nomor = Object.create(null);
  const nomorKelompok = function (isi) {
    const k = isi.join('|');
    if (nomor[k] === undefined) { nomor[k] = kelompok.length; kelompok.push(isi); }
    return nomor[k];
  };
  /** { sesiId: { tanggal, kel } } untuk kegiatan yang boleh dilihat. */
  const kegiatan = Object.create(null);
  const pakaiTaklim = portal === 'wali' || portal === 'taklim' || portal === 'admin';
  const pakaiAsrama = portal === 'wali' || portal === 'musyrif' || portal === 'admin';
  if (pakaiTaklim) {
    const kelas = namaSemua_('KelasKitab');
    let milik = null;
    if (portal === 'taklim') {
      milik = Object.create(null);
      dbLihat_('KelasKitab').forEach(function (k) { if (k.pengajar_id === sesi.pegawaiId) milik[k.id] = true; });
    }
    dbSejak_('SesiTaklim', r.dari).forEach(function (s) {
      if (!dalamRentang_(s, r) || (milik && !milik[s.kelas_id])) return;
      kegiatan[s.id] = { sumber: 'taklim', tanggal: s.tanggal.substring(0, 10), isi: ['taklim', 'Taklim', kelas[s.kelas_id] || '', s.sesi] };
    });
  }
  if (pakaiAsrama) {
    const asrama = namaSemua_('Asrama');
    dbSejak_('LaporanKegiatan', r.dari).forEach(function (x) {
      if (!dalamRentang_(x, r) || (portal === 'musyrif' && !terlihatMusyrif_(sesi, x))) return;
      kegiatan[x.id] = { sumber: 'asrama', tanggal: x.tanggal.substring(0, 10), isi: ['asrama', x.kegiatan, asrama[x.asrama_id] || '', x.waktu] };
    });
  }
  // Pada portal petugas, kegiatan sudah membatasi barisnya: santri yang pindah tetap ada di riwayat.
  const saringSantri = portal === 'wali' ? lingkup : null;
  const muncul = Object.create(null);
  const baris = [];
  dbSejak_('Absen', r.dari).forEach(function (a) {
    const x = kegiatan[a.sesi_id];
    if (!x || x.sumber !== a.sumber || (saringSantri && !saringSantri[a.santri_id])) return;
    muncul[a.santri_id] = true;
    baris.push([x.tanggal, a.santri_id, a.status, nomorKelompok(x.isi), a.keterangan]);
  });
  baris.sort(function (a, b) { return b[0].localeCompare(a[0]) || a[3] - b[3]; });
  return { lingkup: lingkup, baris: baris, kelompok: kelompok, muncul: Object.keys(muncul) };
}

function laporanPelanggaran_(sesi, portal, r) {
  const lingkup = portal === 'wali' ? lingkupAnak_(sesi) : portal === 'musyrif' ? lingkupTugas_(sesi, 'asrama') : null;
  const diri = portal === 'musyrif' ? santriDiri_(sesi) : '';
  if (diri && lingkup) delete lingkup[diri];
  const jenis = namaSemua_('JenisPelanggaran');
  const pengisi = namaPengisi_();
  const baris = dbLihat_('Pelanggaran')
    .filter(function (p) {
      if (!dalamRentang_(p, r)) return false;
      if (portal === 'wali') return lingkup[p.santri_id] && tampilWali_(p);
      if (portal === 'musyrif') return p.santri_id !== diri && terlihatMusyrif_(sesi, p);
      return true;
    })
    .map(function (p) {
      const h = {
        id: p.id, tanggal: p.tanggal.substring(0, 10), santriId: p.santri_id, jenis: jenis[p.jenis_id] || '', kategori: p.kategori,
        sanksi: p.sanksi, tindak: p.tindak_lanjut, penulis: pengisi[p.dibuat_oleh] || 'Petugas', dibuat: p.dibuat_pada
      };
      // Wali tidak menerima status konfirmasi.
      if (portal !== 'wali') h.status = p.status_konfirmasi;
      return h;
    }).sort(urutTerbaru_);
  return { lingkup: lingkup, baris: baris, muncul: baris.map(function (b) { return b.santriId; }) };
}

/** Semua tagihan yang berlaku; penyaringan periode, jenis, dan status dilakukan di layar. */
function laporanTagihan_(sesi, portal) {
  const lingkup = portal === 'wali' ? lingkupAnak_(sesi) : null;
  const bayar = petaBayar_();
  const jenis = namaSemua_('JenisTagihan');
  const baris = dbLihat_('Tagihan')
    .filter(function (t) { return !lingkup || lingkup[t.santri_id]; })
    .map(function (t) {
      const dibayar = jumlahBayar_(bayar[t.id]);
      return {
        id: t.id, santriId: t.santri_id, jenis: jenis[t.jenis_id] || '', periode: t.periode, jatuhTempo: t.jatuh_tempo.substring(0, 10),
        nominal: t.nominal || 0, potongan: t.potongan || 0, neto: netoTagihan_(t), dibayar: dibayar, status: t.status
      };
    })
    .sort(function (a, b) { return b.jatuhTempo.localeCompare(a.jatuhTempo) || a.jenis.localeCompare(b.jenis, 'id'); });
  return { lingkup: lingkup, baris: baris, muncul: baris.map(function (b) { return b.santriId; }) };
}

/** Daftar tamu dipakai bersama oleh petugas jaga, sama seperti menu Tamu. */
function laporanTamu_(sesi, portal, r) {
  const lingkup = portal === 'musyrif' ? lingkupTugas_(sesi, 'asrama') : null;
  const pengisi = namaPengisi_();
  const nama = namaSemua_('Santri');
  const baris = dbSejak_('Tamu', r.dari)
    .filter(function (b) { return dalamRentang_(b, r); })
    .map(function (b) {
      const h = bentukTamu_(b, pengisi, nama);
      delete h.diubah;
      return h;
    }).sort(urutTamu_);
  return { lingkup: lingkup, baris: baris, muncul: baris.map(function (b) { return b.santriId; }).filter(Boolean) };
}

/* ---------- Dasbor Admin ---------- */

/** Ringkasan dasbor satu unit, dipakai Admin unit dan Mudir (lewat layananMudirDasbor_). */
function dasborUnit_() {
  const kunci = ['dsb', versi_('akademik'), versi_('kesantrian'), versi_('keuangan'), versi_('induk'), versi_('arsip'), hariIni_()].join('_');
  return denganCache_(kunci, LAPORAN.CACHE_DASBOR, susunDasbor_);
}

function apiDasbor_() {
  const hasil = dasborUnit_();
  // Status pesan berubah oleh pemicu, jadi selalu dibaca baru.
  const wa = apiWaLog_();
  hasil.wa = {
    aktif: waSetelan_().aktif, antre: wa.antre, gagal: wa.gagal,
    daftar: wa.baris.filter(function (b) { return b.status === 'Gagal'; }).slice(0, 5)
  };
  return hasil;
}

function susunDasbor_() {
  const hariIni = hariIni_();
  const awal7 = geserHari_(hariIni, -6);
  const santri = petaSantriAktif_();
  const nama = namaSemua_('Santri');
  const pada = function (tanggal) { return function (b) { return b.tanggal.substring(0, 10) === tanggal; }; };

  const setor = Object.create(null);
  dbSejak_('SetoranHafalan', hariIni).filter(pada(hariIni)).forEach(function (b) { setor[b.santri_id] = true; });

  const hari = [];
  const perHari = Object.create(null);
  for (let i = 0; i < 7; i++) {
    const t = geserHari_(awal7, i);
    const x = { tanggal: t, Hadir: 0, Izin: 0, Sakit: 0, Alpa: 0 };
    hari.push(x);
    perHari[t] = x;
  }
  const tanggalSesi = Object.create(null);
  ['SesiTaklim', 'LaporanKegiatan'].forEach(function (sheet) {
    dbSejak_(sheet, awal7).forEach(function (b) { tanggalSesi[b.id] = b.tanggal.substring(0, 10); });
  });
  const alpa = Object.create(null);
  dbSejak_('Absen', awal7).forEach(function (a) {
    const t = tanggalSesi[a.sesi_id];
    if (!perHari[t] || perHari[t][a.status] === undefined) return;
    perHari[t][a.status]++;
    if (t === hariIni && a.status === 'Alpa') alpa[a.santri_id] = true;
  });

  const pelanggaran = dbLihat_('Pelanggaran');
  const menunggu = pelanggaran.filter(function (p) { return p.status_konfirmasi === KESANTRIAN.MENUNGGU; });
  const jenis = namaSemua_('JenisPelanggaran');
  const pengisi = namaPengisi_();

  const bayar = petaBayar_();
  const bulan = hariIni.substring(0, 7);
  const tunggakan = { jumlah: 0, nilai: 0 };
  const bulanIni = { bulan: bulan, jumlah: 0, tertagih: 0, terbayar: 0, tunggakan: 0 };
  dbLihat_('Tagihan').forEach(function (t) {
    const neto = netoTagihan_(t);
    const dibayar = Math.min(neto, jumlahBayar_(bayar[t.id]));
    const tempo = t.jatuh_tempo.substring(0, 10);
    if (t.status !== KEUANGAN.LUNAS && tempo < hariIni) {
      tunggakan.jumlah++;
      tunggakan.nilai += neto - dibayar;
    }
    if (tempo.substring(0, 7) === bulan) {
      bulanIni.jumlah++;
      bulanIni.tertagih += neto;
      bulanIni.terbayar += dibayar;
      bulanIni.tunggakan += neto - dibayar;
    }
  });

  const belum = petugasBelum_(hariIni);
  const cadangan = daftarCadangan_();
  const arsip = dbLihat_('ArsipMedia').filter(function (a) { return a.status === ARSIP.MENUNGGU || a.status === ARSIP.DIUNDUH; }).pop();

  return {
    hariIni: hariIni,
    santriAktif: Object.keys(santri).length,
    setoran: { santri: Object.keys(setor).length, berhalaqah: Object.keys(santri).filter(function (id) { return santri[id].halaqah_id; }).length },
    alpa: Object.keys(alpa).length,
    pelanggaran: {
      hariIni: pelanggaran.filter(function (p) { return p.tanggal.substring(0, 10) === hariIni && p.status_konfirmasi !== KESANTRIAN.DITOLAK; }).length,
      menunggu: menunggu.length,
      daftar: menunggu.slice().sort(function (a, b) { return a.dibuat_pada.localeCompare(b.dibuat_pada); }).slice(0, 3).map(function (p) {
        return { id: p.id, santri: nama[p.santri_id] || '', jenis: jenis[p.jenis_id] || '', tanggal: p.tanggal.substring(0, 10), penulis: pengisi[p.dibuat_oleh] || 'Petugas' };
      })
    },
    tamu: dbSejak_('Tamu', hariIni).filter(pada(hariIni)).length,
    tunggakan: tunggakan,
    absen: hari,
    bulanIni: bulanIni,
    petugas: { total: belum.length, daftar: belum.slice(0, 10) },
    arsip: arsip ? { periode: arsip.periode, status: arsip.status, jumlah: arsip.jumlah, ukuran: arsip.ukuran } : null,
    cadangan: cadangan.length ? cadangan[cadangan.length - 1].waktu : ''
  };
}
