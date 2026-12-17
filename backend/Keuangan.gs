/**
 * Keuangan (tahap 6, PRD 5.6): jenis tagihan, tagihan satuan dan massal, pembayaran dan
 * bukti bayar, tampilan wali, cara bayar unit, serta pesan WhatsApp tagihan dan pengingat.
 *
 * Aturan utama:
 * - Tagihan ganda (santri + jenis + periode yang sama) ditolak.
 * - Status tagihan selalu dihitung ulang dari pembayaran yang masih berlaku.
 * - Pengingat dan pesan tagihan berhenti begitu tagihan lunas.
 * - Hanya Admin yang menulis; wali hanya membaca tagihan anaknya sendiri.
 */
const KEUANGAN = Object.freeze({
  PERIODE: Object.freeze(['Bulanan', 'Sekali']),
  CARA: Object.freeze(['Tunai', 'Transfer']),
  BELUM: 'Belum Lunas',
  SEBAGIAN: 'Sebagian',
  LUNAS: 'Lunas',
  MAKS_NOMINAL: 1000000000,
  MAKS_MASSAL: 500,
  RENTANG_HARI: 400, // riwayat lunas yang dikirim ke layar, dan batas mundur/maju tanggal
  PENGINGAT: Object.freeze(['sebelum', 'hari', 'sesudah'])
});

/* ---------- Bantuan ---------- */

/** Rupiah bulat dalam rentang. Kosong ditolak kecuali nilai bawaan diberikan. */
function uang_(data, kunci, label, min, maks, bawaan) {
  const mentah = String(data[kunci] === undefined || data[kunci] === null ? '' : data[kunci]).trim();
  if (!mentah) {
    if (bawaan !== undefined) return bawaan;
    throw galatIsian_(kunci, label + ' wajib diisi.');
  }
  const n = Number(mentah);
  if (!/^\d+$/.test(mentah) || n < min || n > maks) {
    throw galatIsian_(kunci, label + ' harus ' + rupiah_(min) + ' sampai ' + rupiah_(maks) + '.');
  }
  return n;
}

function rupiah_(n) {
  return 'Rp' + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function periodeTeks_(periode) {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(periode);
  return m ? BULAN_ID_[Number(m[2]) - 1] + ' ' + m[1] : periode;
}

/** Dua periode dianggap sama walau berbeda huruf besar atau spasi. */
function kunciTagihan_(santriId, jenisId, periode) {
  return [santriId, jenisId, String(periode).toLowerCase().replace(/\s+/g, ' ').trim()].join('|');
}

function netoTagihan_(t) {
  return Math.max(0, (t.nominal || 0) - (t.potongan || 0));
}

function statusTagihan_(neto, dibayar) {
  if (dibayar <= 0) return KEUANGAN.BELUM;
  return dibayar >= neto ? KEUANGAN.LUNAS : KEUANGAN.SEBAGIAN;
}

/** { tagihanId: [pembayaran yang berlaku] } */
function petaBayar_() {
  const peta = Object.create(null);
  dbLihat_('Pembayaran').forEach(function (p) { (peta[p.tagihan_id] = peta[p.tagihan_id] || []).push(p); });
  return peta;
}

function jumlahBayar_(daftar) {
  return (daftar || []).reduce(function (n, p) { return n + (p.jumlah || 0); }, 0);
}

function tagihanWajib_(id) {
  const t = dbCari_('Tagihan', String(id || ''));
  if (!t) throw new GalatApp('Tagihan tidak ditemukan. Muat ulang halaman.', 'TIDAK_ADA');
  return t;
}

/** Tanggal wajib dalam rentang wajar. */
function tanggalKeuangan_(data, kunci, label, bolehMaju) {
  const nilai = tanggal_(data, kunci, label);
  if (!nilai) throw galatIsian_(kunci, label + ' wajib diisi.');
  const hariIni = hariIni_();
  if (!bolehMaju && nilai > hariIni) throw galatIsian_(kunci, label + ' tidak boleh melewati hari ini.');
  if (jarakHari_(nilai, hariIni) > KEUANGAN.RENTANG_HARI || jarakHari_(hariIni, nilai) > KEUANGAN.RENTANG_HARI) {
    throw galatIsian_(kunci, label + ' terlalu jauh dari hari ini.');
  }
  return nilai;
}

function bentukTagihan_(t, bayar) {
  const daftar = bayar || [];
  return {
    id: t.id, santriId: t.santri_id, jenisId: t.jenis_id, periode: t.periode, nominal: t.nominal, potongan: t.potongan || 0,
    keterangan: t.keterangan, jatuhTempo: t.jatuh_tempo.substring(0, 10), status: t.status, dibayar: jumlahBayar_(daftar),
    kali: daftar.length, tanpaBukti: daftar.filter(function (p) { return !p.bukti_id; }).length, dibuat: t.dibuat_pada
  };
}

/* ---------- Cara bayar unit ---------- */

function caraBayar_(setelan) {
  const p = setelan || pengaturanSemua_();
  return { bank: p.bayar_bank || '', rekening: p.bayar_rekening || '', nama: p.bayar_nama || '', petunjuk: p.bayar_petunjuk || '' };
}

function apiBayarAtur_() {
  return caraBayar_();
}

function apiBayarSimpan_(konteks, data) {
  const isi = {
    bank: teks_(data, 'bank', 'Nama bank', { maks: 40 }),
    rekening: teks_(data, 'rekening', 'Nomor rekening', { maks: 40 }),
    nama: teks_(data, 'nama', 'Nama pemilik rekening', { maks: 80 }),
    petunjuk: teks_(data, 'petunjuk', 'Petunjuk pembayaran', { maks: 500, baris: true })
  };
  if (isi.rekening && !/^[0-9][0-9 .-]{3,39}$/.test(isi.rekening)) throw galatIsian_('rekening', 'Nomor rekening hanya angka, spasi, titik, atau tanda hubung.');
  if (isi.rekening && !isi.bank) throw galatIsian_('bank', 'Nama bank wajib diisi bila ada nomor rekening.');
  if (isi.rekening && !isi.nama) throw galatIsian_('nama', 'Nama pemilik rekening wajib diisi bila ada nomor rekening.');
  pengaturanTulis_({ bayar_bank: isi.bank, bayar_rekening: isi.rekening, bayar_nama: isi.nama, bayar_petunjuk: isi.petunjuk }, konteks.sesi.akunId);
  catatAudit_(konteks.sesi.akunId, 'atur_cara_bayar', 'Pengaturan', '');
  selesaiUbah_(['pengaturan', 'keuangan']);
  return isi;
}

/* ---------- Baca untuk Admin ---------- */

function apiKeuanganData_() {
  const hariIni = hariIni_();
  const kunci = ['keu', versi_('keuangan'), versi_('induk'), versi_('pengaturan'), hariIni].join('_');
  return denganCache_(kunci, AKADEMIK.CACHE_DETIK, function () {
    const batas = geserHari_(hariIni, -KEUANGAN.RENTANG_HARI);
    const bayar = petaBayar_();
    const semua = dbLihat_('Tagihan');
    const dipakai = Object.create(null);
    const perlu = Object.create(null);
    semua.forEach(function (t) { dipakai[t.jenis_id] = (dipakai[t.jenis_id] || 0) + 1; });
    const tagihan = semua
      .filter(function (t) { return t.status !== KEUANGAN.LUNAS || t.jatuh_tempo >= batas; })
      .map(function (t) { perlu[t.santri_id] = true; return bentukTagihan_(t, bayar[t.id]); });

    const wali = petaId_(dbLihat_('Wali'));
    const waliSantri = Object.create(null);
    dbLihat_('WaliSantri').forEach(function (l) { if (wali[l.wali_id] && !waliSantri[l.santri_id]) waliSantri[l.santri_id] = wali[l.wali_id].nama; });
    const santri = dbSemua_('Santri', { termasukDihapus: true })
      .filter(function (s) { return perlu[s.id] || (!s.dihapus_pada && s.status === 'Aktif'); })
      .map(function (s) {
        return {
          id: s.id, nama: s.nama, nis: s.nis, fotoId: s.foto_id, halaqahId: s.halaqah_id, asramaId: s.asrama_id,
          wali: waliSantri[s.id] || '', aktif: !s.dihapus_pada && s.status === 'Aktif'
        };
      }).sort(urutNama_);
    const ringkas = function (b) { return { id: b.id, nama: b.nama }; };
    const setelan = waSetelan_();
    return {
      hariIni: hariIni, tagihan: tagihan, santri: santri,
      jenis: dbSemua_('JenisTagihan').map(function (j) {
        return { id: j.id, nama: j.nama, nominal: j.nominal_baku || 0, periode: j.periode, dipakai: dipakai[j.id] || 0 };
      }).sort(urutNama_),
      // Jenis yang sudah disembunyikan tetap perlu namanya untuk riwayat.
      namaJenis: namaSemua_('JenisTagihan'),
      halaqah: dbSemua_('Halaqah').map(ringkas).sort(urutNama_),
      asrama: dbSemua_('Asrama').map(ringkas).sort(urutNama_),
      bayar: caraBayar_(),
      wa: { tagihan: waSiap_('tagihan', setelan), pengingat: waSiap_('pengingat', setelan) }
    };
  });
}

/** Satu tagihan lengkap: rincian, pembayaran, nomor wali, dan status pesan. Tidak di-cache. */
function apiTagihanDetail_(konteks, data) {
  const t = tagihanWajib_(data.id);
  const pengisi = namaPengisi_();
  const bayar = dbLihat_('Pembayaran').filter(function (p) { return p.tagihan_id === t.id; })
    .sort(function (a, b) { return b.tanggal.localeCompare(a.tanggal) || b.dibuat_pada.localeCompare(a.dibuat_pada); });
  const s = dbSemua_('Santri', { termasukDihapus: true }).filter(function (x) { return x.id === t.santri_id; })[0] || {};
  return {
    hariIni: hariIni_(),
    tagihan: bentukTagihan_(t, bayar),
    jenis: namaSemua_('JenisTagihan')[t.jenis_id] || '',
    santri: {
      id: t.santri_id, nama: s.nama || '', nis: s.nis || '', fotoId: s.foto_id || '',
      halaqah: namaSemua_('Halaqah')[s.halaqah_id] || '', asrama: namaSemua_('Asrama')[s.asrama_id] || ''
    },
    wali: waliSantri_(t.santri_id).map(function (w) { return { nama: w.nama, hubungan: w.hubungan, noWa: w.no_wa }; }),
    pembayaran: bayar.map(function (p) {
      return {
        id: p.id, tanggal: p.tanggal.substring(0, 10), jumlah: p.jumlah, cara: p.cara, catatan: p.catatan, buktiId: p.bukti_id,
        penulis: pengisi[p.dibuat_oleh] || 'Petugas', dibuat: p.dibuat_pada, diubah: p.diubah_pada
      };
    }),
    pesan: statusPesanTagihan_(t)
  };
}

/** Jadwal dan status pesan: penerbitan, tiga pengingat, dan konfirmasi lunas. */
function statusPesanTagihan_(t) {
  const hariIni = hariIni_();
  const jadwal = jadwalPengingat_(pengaturanSemua_());
  const tempo = t.jatuh_tempo.substring(0, 10);
  const lunas = t.status === KEUANGAN.LUNAS;
  const log = dbLihat_('LogWA').filter(function (b) { return b.jenis.indexOf('tagihan_') === 0 && b.ref_id.indexOf(t.id + ':') === 0; });
  const terakhir = function (jenis) {
    const cocok = log.filter(function (b) {
      const bagian = b.ref_id.split(':');
      return bagian[2] === jenis && (!bagian[3] || bagian[3] === tempo);
    });
    return cocok[cocok.length - 1];
  };
  return ['baru'].concat(KEUANGAN.PENGINGAT, ['lunas']).map(function (jenis) {
    const hasil = { jenis: jenis, tanggal: '', status: '', keterangan: '' };
    if (jenis === 'baru') hasil.tanggal = t.dibuat_pada.substring(0, 10);
    else if (jenis !== 'lunas') {
      if (jadwal[jenis] === null) { hasil.status = 'Dimatikan'; return hasil; }
      hasil.selisih = jadwal[jenis];
      hasil.tanggal = geserHari_(tempo, jadwal[jenis]);
    }
    const b = terakhir(jenis);
    // Konfirmasi lunas lama tidak berlaku bila tagihan sudah tidak lunas lagi.
    if (b && !(jenis === 'lunas' && !lunas)) {
      hasil.status = b.status === 'Mengirim' ? 'Antre' : b.status;
      hasil.keterangan = b.keterangan;
      hasil.tanggal = (b.dikirim_pada || b.waktu).substring(0, 10);
    } else if (jenis === 'lunas') hasil.status = 'Menunggu Lunas';
    else if (lunas) hasil.status = 'Tidak Perlu';
    else if (jenis === 'baru') hasil.status = 'Tidak Ada';
    // Tagihan yang dibuat pada atau setelah tanggal pengingat tidak mendapat pengingat itu.
    else if (hasil.tanggal <= t.dibuat_pada.substring(0, 10) || hasil.tanggal < hariIni) hasil.status = 'Terlewat';
    else hasil.status = 'Terjadwal';
    return hasil;
  });
}

/* ---------- Baca untuk wali ---------- */

/** Tagihan semua anak pemilik sesi. Tidak menerima id dari browser, sehingga milik orang lain tidak bisa diminta. */
function apiTagihanWali_(konteks) {
  const sesi = konteks.sesi;
  const hariIni = hariIni_();
  const kunci = ['keuw', versi_('keuangan'), versi_('induk'), versi_('pengaturan'), sesi.akunId, hariIni].join('_');
  return denganCache_(kunci, AKADEMIK.CACHE_DETIK, function () {
    const anak = Object.create(null);
    sesi.anak.forEach(function (id) { anak[id] = true; });
    const batas = geserHari_(hariIni, -KEUANGAN.RENTANG_HARI);
    const bayar = petaBayar_();
    const jenis = namaSemua_('JenisTagihan');
    const nama = namaSemua_('Santri');
    const tagihan = dbLihat_('Tagihan')
      .filter(function (t) { return anak[t.santri_id] && (t.status !== KEUANGAN.LUNAS || t.jatuh_tempo >= batas); })
      .map(function (t) {
        const x = bentukTagihan_(t, bayar[t.id]);
        delete x.tanpaBukti;
        x.jenis = jenis[t.jenis_id] || '';
        x.santri = nama[t.santri_id] || '';
        x.pembayaran = (bayar[t.id] || []).map(function (p) {
          return { id: p.id, tanggal: p.tanggal.substring(0, 10), jumlah: p.jumlah, cara: p.cara, buktiId: p.bukti_id };
        }).sort(function (a, b) { return b.tanggal.localeCompare(a.tanggal); });
        return x;
      })
      .sort(function (a, b) { return a.jatuhTempo.localeCompare(b.jatuhTempo) || a.santri.localeCompare(b.santri, 'id') || a.jenis.localeCompare(b.jenis, 'id'); });
    return { hariIni: hariIni, tagihan: tagihan, bayar: caraBayar_() };
  });
}

/* ---------- Jenis tagihan ---------- */

function apiJenisTagihanSimpan_(konteks, data) {
  const lama = barisLama_('JenisTagihan', data.id, 'Jenis tagihan');
  const isi = {
    nama: teks_(data, 'nama', 'Nama jenis tagihan', { wajib: true, maks: 60 }),
    nominal_baku: uang_(data, 'nominal', 'Nominal baku', 1, KEUANGAN.MAKS_NOMINAL),
    periode: pilihan_(data, 'periode', 'jenis periode', KEUANGAN.PERIODE)
  };
  namaUnik_('JenisTagihan', 'nama', isi.nama, lama && lama.id, 'Jenis tagihan');
  if (lama && lama.periode !== isi.periode && dbLihat_('Tagihan').some(function (t) { return t.jenis_id === lama.id; })) {
    throw galatIsian_('periode', 'Jenis periode tidak bisa diubah karena sudah ada tagihannya.');
  }
  const id = simpanBaris_('JenisTagihan', lama, isi, konteks.sesi.akunId);
  selesaiUbah_(['keuangan']);
  return { id: id };
}

function apiJenisTagihanSembunyikan_(konteks, data) {
  const j = barisLama_('JenisTagihan', String(data.id || '-'), 'Jenis tagihan');
  tolakBilaDipakai_(dbLihat_('Tagihan').filter(function (t) { return t.jenis_id === j.id; }).length,
    'tagihan masih memakai jenis ini, jadi tidak bisa disembunyikan.');
  dbHapusLunak_('JenisTagihan', [j.id], konteks.sesi.akunId);
  catatAudit_(konteks.sesi.akunId, 'sembunyikan', 'JenisTagihan', j.id);
  selesaiUbah_(['keuangan']);
  return true;
}

/* ---------- Buat tagihan ---------- */

/**
 * Satuan maupun massal: daftar = [{ santriId, potongan, keterangan }].
 * Santri yang sudah punya tagihan jenis dan periode itu dilewati; bila semuanya sudah punya, ditolak.
 */
function apiTagihanBuat_(konteks, data) {
  const aktor = konteks.sesi.akunId;
  const jenis = dbCari_('JenisTagihan', String(data.jenisId || ''));
  if (!jenis) throw galatIsian_('jenisId', 'Pilih jenis tagihan.');
  const periode = teks_(data, 'periode', 'Periode', { wajib: true, maks: 40 }).replace(/\s+/g, ' ');
  if (jenis.periode === 'Bulanan' && !/^20\d{2}-(0[1-9]|1[0-2])$/.test(periode)) throw galatIsian_('periode', 'Pilih bulan tagihan.');
  const tempo = tanggalKeuangan_(data, 'jatuhTempo', 'Jatuh tempo', true);
  const nominal = uang_(data, 'nominal', 'Nominal', 1, KEUANGAN.MAKS_NOMINAL);
  const daftar = Array.isArray(data.daftar) ? data.daftar : [];
  if (!daftar.length) throw galatIsian_('daftar', 'Pilih minimal satu santri.');
  if (daftar.length > KEUANGAN.MAKS_MASSAL) throw galatIsian_('daftar', 'Paling banyak ' + KEUANGAN.MAKS_MASSAL + ' santri sekali buat.');

  const santri = petaId_(dbLihat_('Santri'));
  const ada = Object.create(null);
  dbLihat_('Tagihan').forEach(function (t) { ada[kunciTagihan_(t.santri_id, t.jenis_id, t.periode)] = true; });
  const dipilih = Object.create(null);
  const baru = [];
  const dilewati = [];
  // Semua baris diperiksa sebelum ada yang ditulis.
  daftar.forEach(function (d) {
    const id = String((d && d.santriId) || '');
    const s = santri[id];
    if (!s) throw galatIsian_('daftar', 'Santri tidak ditemukan. Muat ulang halaman.');
    if (s.status !== 'Aktif') throw galatIsian_('daftar', s.nama + ' tidak berstatus Aktif.');
    if (dipilih[id]) throw galatIsian_('daftar', s.nama + ' dipilih dua kali.');
    dipilih[id] = true;
    const potongan = uang_({ potongan: d.potongan }, 'potongan', 'Potongan ' + s.nama, 0, KEUANGAN.MAKS_NOMINAL, 0);
    if (potongan >= nominal) throw galatIsian_('potongan', 'Potongan ' + s.nama + ' harus lebih kecil dari nominal ' + rupiah_(nominal) + '.');
    const keterangan = teks_({ keterangan: d.keterangan }, 'keterangan', 'Keterangan potongan', { maks: 120 });
    if (ada[kunciTagihan_(id, jenis.id, periode)]) { dilewati.push(s.nama); return; }
    baru.push({
      santri_id: id, jenis_id: jenis.id, periode: periode, nominal: nominal, potongan: potongan, keterangan: keterangan,
      jatuh_tempo: tempo, status: KEUANGAN.BELUM
    });
  });
  if (!baru.length) {
    const siapa = dilewati.length === 1 ? dilewati[0] + ' sudah' : 'Semua santri terpilih sudah';
    throw new GalatApp(siapa + ' punya tagihan ' + jenis.nama + ' ' + periodeTeks_(periode) + '. Tagihan ganda ditolak.', 'SUDAH_ADA');
  }
  const jadi = dbTambah_('Tagihan', baru, aktor);
  const wa = antreWaTagihan_(jadi, 'baru', aktor);
  catatAudit_(aktor, 'buat_tagihan', 'Tagihan', jadi.length === 1 ? jadi[0].id : jenis.id,
    jadi.length + ' tagihan ' + jenis.nama + ' ' + periodeTeks_(periode));
  selesaiUbah_(['keuangan']);
  return { dibuat: jadi.length, dilewati: dilewati, ids: jadi.map(function (t) { return t.id; }), wa: wa };
}

/**
 * Tulis perubahan tagihan beserta status barunya, lalu urus pesannya:
 * menjadi lunas = pesan tagihan dan pengingat dibatalkan, konfirmasi lunas diantrekan;
 * batal lunas = konfirmasi lunas yang belum terkirim dibatalkan.
 */
function terapkanTagihan_(t, ubahan, dibayar, aktor) {
  const jadi = Object.assign({}, t, ubahan);
  jadi.status = statusTagihan_(netoTagihan_(jadi), dibayar);
  const ubah = {};
  ubah[t.id] = Object.assign({}, ubahan, { status: jadi.status });
  dbUbah_('Tagihan', ubah, aktor);
  let wa = '';
  if (jadi.status === KEUANGAN.LUNAS && t.status !== KEUANGAN.LUNAS) {
    batalkanWaTagihan_(t.id, ['baru'].concat(KEUANGAN.PENGINGAT), 'Dibatalkan: tagihan sudah lunas.', aktor);
    wa = ringkasWa_(antreWaTagihan_([jadi], 'lunas', aktor));
  } else if (jadi.status !== KEUANGAN.LUNAS && t.status === KEUANGAN.LUNAS) {
    batalkanWaTagihan_(t.id, ['lunas'], 'Dibatalkan: tagihan belum lunas lagi.', aktor);
  }
  return { status: jadi.status, sisa: Math.max(0, netoTagihan_(jadi) - dibayar), wa: wa };
}

/** Santri, jenis, dan periode tidak bisa diubah: sembunyikan lalu buat baru. */
function apiTagihanUbah_(konteks, data) {
  const aktor = konteks.sesi.akunId;
  const t = tagihanWajib_(data.id);
  const nominal = uang_(data, 'nominal', 'Nominal', 1, KEUANGAN.MAKS_NOMINAL);
  const potongan = uang_(data, 'potongan', 'Potongan', 0, KEUANGAN.MAKS_NOMINAL, 0);
  if (potongan >= nominal) throw galatIsian_('potongan', 'Potongan harus lebih kecil dari nominal.');
  const keterangan = teks_(data, 'keterangan', 'Keterangan potongan', { maks: 120 });
  const tempo = tanggalKeuangan_(data, 'jatuhTempo', 'Jatuh tempo', true);
  const alasan = alasan_(data);
  const dibayar = jumlahBayar_(petaBayar_()[t.id]);
  if (nominal - potongan < dibayar) {
    throw galatIsian_('nominal', 'Total tidak boleh di bawah yang sudah dibayar (' + rupiah_(dibayar) + ').');
  }
  const hasil = terapkanTagihan_(t, { nominal: nominal, potongan: potongan, keterangan: keterangan, jatuh_tempo: tempo }, dibayar, aktor);
  catatAudit_(aktor, 'ubah_tagihan', 'Tagihan', t.id, alasan);
  selesaiUbah_(['keuangan']);
  return hasil;
}

function apiTagihanSembunyikan_(konteks, data) {
  const aktor = konteks.sesi.akunId;
  const t = tagihanWajib_(data.id);
  const alasan = alasan_(data);
  if ((petaBayar_()[t.id] || []).length) {
    throw new GalatApp('Tagihan ini sudah punya pembayaran. Batalkan pembayarannya lebih dulu.', 'DIPAKAI');
  }
  dbHapusLunak_('Tagihan', [t.id], aktor);
  batalkanWaTagihan_(t.id, ['baru', 'lunas'].concat(KEUANGAN.PENGINGAT), 'Dibatalkan: tagihan disembunyikan.', aktor);
  catatAudit_(aktor, 'sembunyikan_tagihan', 'Tagihan', t.id, alasan);
  selesaiUbah_(['keuangan']);
  return true;
}

/* ---------- Pembayaran ---------- */

function pembayaranWajib_(id) {
  const p = dbCari_('Pembayaran', String(id || ''));
  if (!p) throw new GalatApp('Pembayaran tidak ditemukan. Muat ulang halaman.', 'TIDAK_ADA');
  return p;
}

/** Pembayaran baru, atau koreksi (id diisi, wajib alasan). Jumlah tidak boleh melebihi sisa. */
function apiPembayaranSimpan_(konteks, data) {
  const aktor = konteks.sesi.akunId;
  const lama = data.id ? pembayaranWajib_(data.id) : null;
  const t = tagihanWajib_(lama ? lama.tagihan_id : data.tagihanId);
  const daftar = petaBayar_()[t.id] || [];
  const lain = jumlahBayar_(daftar.filter(function (p) { return !lama || p.id !== lama.id; }));
  const sisa = netoTagihan_(t) - lain;
  if (sisa <= 0) throw new GalatApp('Tagihan ini sudah lunas.', 'SUDAH_LUNAS');
  const tanggal = tanggalKeuangan_(data, 'tanggal', 'Tanggal bayar', false);
  const jumlah = uang_(data, 'jumlah', 'Jumlah bayar', 1, KEUANGAN.MAKS_NOMINAL);
  if (jumlah > sisa) throw galatIsian_('jumlah', 'Jumlah melebihi sisa tagihan ' + rupiah_(sisa) + '.');
  const isi = {
    tanggal: tanggal, jumlah: jumlah, cara: pilihan_(data, 'cara', 'cara bayar', KEUANGAN.CARA),
    catatan: teks_(data, 'catatan', 'Catatan', { maks: 200 })
  };
  const alasan = lama ? alasan_(data) : '';
  let id;
  if (lama) {
    id = lama.id;
    const ubah = {};
    ubah[id] = isi;
    dbUbah_('Pembayaran', ubah, aktor);
  } else {
    id = dbTambah_('Pembayaran', [Object.assign({ tagihan_id: t.id, bukti_id: '' }, isi)], aktor)[0].id;
  }
  const hasil = terapkanTagihan_(t, {}, lain + jumlah, aktor);
  catatAudit_(aktor, lama ? 'koreksi_pembayaran' : 'catat_pembayaran', 'Pembayaran', id,
    lama ? alasan + ' (semula ' + rupiah_(lama.jumlah) + ')' : '');
  selesaiUbah_(['keuangan']);
  return Object.assign({ id: id }, hasil);
}

function apiPembayaranBatal_(konteks, data) {
  const aktor = konteks.sesi.akunId;
  const p = pembayaranWajib_(data.id);
  const t = tagihanWajib_(p.tagihan_id);
  const alasan = alasan_(data);
  const lain = jumlahBayar_((petaBayar_()[t.id] || []).filter(function (x) { return x.id !== p.id; }));
  dbHapusLunak_('Pembayaran', [p.id], aktor);
  const hasil = terapkanTagihan_(t, {}, lain, aktor);
  catatAudit_(aktor, 'batal_pembayaran', 'Pembayaran', p.id, alasan + ' (' + rupiah_(p.jumlah) + ')');
  selesaiUbah_(['keuangan']);
  return hasil;
}

/** Bukti bayar: satu gambar per pembayaran. Mengganti bukti lama wajib memakai alasan. */
function apiPembayaranBukti_(konteks, data) {
  const aktor = konteks.sesi.akunId;
  const id = String(data.id || '');
  const awal = pembayaranWajib_(id);
  if (awal.bukti_id) alasan_(data);
  const sisi = APP.SISI_BUKTI;
  const isi = bacaJpeg_(data.foto, APP.MAKS_BUKTI, function (l, t) { return l >= 100 && t >= 100 && l <= sisi && t <= sisi; });

  const folder = DriveApp.getFolderById(propWajib_(PROP.FOLDER_BUKTI));
  const berkas = folder.createFile(Utilities.newBlob(isi, 'image/jpeg', 'bukti-' + id + '-' + idBaru_() + '.jpg'));
  let buktiId = '';
  try {
    dalamLock_(function () {
      dbReset_();
      const p = pembayaranWajib_(id);
      const alasan = p.bukti_id ? alasan_(data) : '';
      // Bukti lama disimpan sampai akhir tahun ajaran, lalu ikut arsip bulanan.
      const usang = p.bukti_id ? dbCari_('Foto', p.bukti_id) : null;
      buktiId = dbTambah_('Foto', [{ berkas_id: berkas.getId(), kecil_id: '', milik: 'Pembayaran', milik_id: id }], aktor)[0].id;
      const ubah = {};
      ubah[id] = { bukti_id: buktiId };
      dbUbah_('Pembayaran', ubah, aktor);
      if (usang) dbHapusLunak_('Foto', [usang.id], aktor);
      catatAudit_(aktor, usang ? 'ganti_bukti' : 'unggah_bukti', 'Pembayaran', id, alasan);
      selesaiUbah_(['keuangan', 'foto']);
    });
  } catch (galat) {
    buangBerkas_([berkas.getId()]);
    throw galat;
  }
  return { buktiId: buktiId };
}

/** Bukti bayar hanya terlihat oleh Admin dan wali santri yang bersangkutan. */
function bolehBukti_(sesi, pembayaranId) {
  if (!punyaPeran_(sesi, ['wali'])) return false;
  const p = dbCari_('Pembayaran', pembayaranId);
  const t = p ? dbCari_('Tagihan', p.tagihan_id) : null;
  return !!t && sesi.anak.indexOf(t.santri_id) !== -1;
}

/* ---------- WhatsApp tagihan ---------- */

/** Jadwal pengingat relatif terhadap jatuh tempo (hari); null berarti dimatikan. */
function jadwalPengingat_(p) {
  const angka = function (nilai, bawaan) {
    const n = nilai === undefined || nilai === '' ? bawaan : Number(nilai);
    return n >= 1 && n <= 30 ? n : null;
  };
  const sebelum = angka(p.pengingat_sebelum, 3);
  return { sebelum: sebelum === null ? null : -sebelum, hari: p.pengingat_hari_h === 'TIDAK' ? null : 0, sesudah: angka(p.pengingat_sesudah, 7) };
}

/** Data yang dipakai bersama saat menyusun banyak pesan sekaligus. */
function bahanPesanTagihan_() {
  return { santri: namaSemua_('Santri'), jenis: namaSemua_('JenisTagihan'), bayar: petaBayar_(), cara: caraBayar_(), pondok: namaPondok_() + ' ' + namaUnit_() };
}

function barisCaraBayar_(cara) {
  const baris = [];
  if (cara.rekening) baris.push('Transfer ke ' + cara.bank + ' ' + cara.rekening + ' a.n. ' + cara.nama + '.');
  if (cara.petunjuk) baris.push(cara.petunjuk);
  if (!baris.length) baris.push('Silakan hubungi Admin pondok.');
  return ['Cara bayar:'].concat(baris);
}

/** Isi pesan sesuai PRD. Tanpa tautan masuk dan tanpa password. */
function pesanTagihan_(jenis, namaWali, t, bahan) {
  const dibayar = jumlahBayar_(bahan.bayar[t.id]);
  const sisa = Math.max(0, netoTagihan_(t) - dibayar);
  const tempo = t.jatuh_tempo.substring(0, 10);
  const judul = jenis === 'baru' ? 'Tagihan baru dari ' + bahan.pondok + '.'
    : jenis === 'lunas' ? 'Alhamdulillah, pembayaran tagihan di ' + bahan.pondok + ' sudah lunas.'
      : 'Pengingat tagihan dari ' + bahan.pondok + '.';
  const baris = [
    "Assalamu'alaikum, " + namaWali + '.', judul, '',
    'Nama santri: ' + (bahan.santri[t.santri_id] || ''),
    'Tagihan: ' + (bahan.jenis[t.jenis_id] || ''),
    'Periode: ' + periodeTeks_(t.periode)
  ];
  if (jenis === 'lunas') {
    baris.push('Total dibayar: ' + rupiah_(dibayar));
  } else {
    baris.push('Nominal: ' + rupiah_(netoTagihan_(t)) + (t.potongan ? ' (sudah dipotong ' + rupiah_(t.potongan) + ')' : ''));
    if (dibayar) baris.push('Sudah dibayar: ' + rupiah_(dibayar), 'Sisa: ' + rupiah_(sisa));
    const selisih = jarakHari_(hariIni_(), tempo);
    const dekat = jenis === 'baru' ? '' : selisih > 0 ? ' (' + selisih + ' hari lagi)' : selisih === 0 ? ' (hari ini)' : ' (terlewat ' + -selisih + ' hari)';
    baris.push('Jatuh tempo: ' + tanggalIndonesia_(tempo) + dekat, '');
    Array.prototype.push.apply(baris, barisCaraBayar_(bahan.cara));
  }
  baris.push('', 'Rincian dapat dilihat di portal wali.');
  return baris.join('\n');
}

function jenisLogTagihan_(jenis) {
  return jenis === 'baru' ? 'tagihan_baru' : jenis === 'lunas' ? 'tagihan_lunas' : 'tagihan_pengingat';
}

/**
 * Dipanggil di dalam lock. jenis: baru, lunas, sebelum, hari, sesudah.
 * Pesan yang tidak bisa dikirim dicatat Gagal (bisa dikirim ulang Admin), tidak menunggu diam-diam.
 * Mengembalikan jumlah { antre, nonaktif, tanpaNomor } per tagihan.
 */
function antreWaTagihan_(daftar, jenis, aktor) {
  const hasil = { antre: 0, nonaktif: 0, tanpaNomor: 0 };
  if (!daftar.length) return hasil;
  const pengingat = KEUANGAN.PENGINGAT.indexOf(jenis) !== -1;
  const siap = waSiap_(pengingat ? 'pengingat' : 'tagihan');
  const bahan = bahanPesanTagihan_();
  const wali = petaId_(dbLihat_('Wali'));
  const milik = Object.create(null);
  dbLihat_('WaliSantri').forEach(function (l) { if (wali[l.wali_id]) (milik[l.santri_id] = milik[l.santri_id] || []).push(wali[l.wali_id]); });
  const baris = [];
  daftar.forEach(function (t) {
    let antre = 0;
    let bernomor = 0;
    (milik[t.santri_id] || [null]).forEach(function (w) {
      const nomor = w && /^08\d{8,12}$/.test(w.no_wa) ? w.no_wa : '';
      if (nomor) bernomor++;
      const keterangan = !w ? 'Santri belum punya data wali.' : !nomor ? 'Nomor WhatsApp wali belum diisi.'
        : !siap ? 'Pengiriman WhatsApp belum aktif saat dibuat.' : '';
      if (!keterangan) antre++;
      const ref = [t.id, w ? w.id : '', jenis].concat(pengingat ? [t.jatuh_tempo.substring(0, 10)] : []).join(':');
      baris.push(barisWa_(jenisLogTagihan_(jenis), w ? w.nama : bahan.santri[t.santri_id] || '', nomor,
        pesanTagihan_(jenis, w ? w.nama : 'Bapak/Ibu Wali', t, bahan), keterangan ? 'Gagal' : 'Antre', ref, keterangan));
    });
    hasil[antre ? 'antre' : bernomor ? 'nonaktif' : 'tanpaNomor']++;
  });
  antreWa_(baris, aktor);
  return hasil;
}

function ringkasWa_(hitung) {
  return hitung.antre ? 'antre' : hitung.nonaktif ? 'nonaktif' : hitung.tanpaNomor ? 'tanpa_nomor' : '';
}

/** Dipanggil antrean tepat sebelum mengirim: status, penerima, dan isi diperiksa ulang dari data terbaru. */
function siapkanWaTagihan_(log) {
  const bagian = String(log.ref_id).split(':');
  const t = dbCari_('Tagihan', bagian[0]);
  const jenis = bagian[2];
  if (!t) return { gagal: 'Dibatalkan: tagihan sudah disembunyikan.' };
  if (jenis === 'lunas') {
    if (t.status !== KEUANGAN.LUNAS) return { gagal: 'Dibatalkan: tagihan belum lunas lagi.' };
  } else if (t.status === KEUANGAN.LUNAS) return { gagal: 'Dibatalkan: tagihan sudah lunas.' };
  if (bagian[3] && bagian[3] !== t.jatuh_tempo.substring(0, 10)) return { gagal: 'Dibatalkan: jatuh tempo berubah.' };
  const w = waliSantri_(t.santri_id).filter(function (x) { return x.id === bagian[1]; })[0];
  if (!w) return { gagal: 'Wali tidak lagi terhubung dengan santri.' };
  if (!/^08\d{8,12}$/.test(w.no_wa)) return { gagal: 'Nomor WhatsApp wali belum diisi.' };
  return { tujuan: w.no_wa, nama: w.nama, pesan: pesanTagihan_(jenis, w.nama, t, bahanPesanTagihan_()) };
}

/** Pesan tagihan yang masih menunggu dibatalkan. Dipanggil di dalam lock. */
function batalkanWaTagihan_(tagihanId, jenis, alasan, aktor) {
  const ubah = {};
  dbLihat_('LogWA').forEach(function (b) {
    if (b.status !== 'Antre' || b.jenis.indexOf('tagihan_') !== 0 || b.ref_id.indexOf(tagihanId + ':') !== 0) return;
    if (jenis.indexOf(b.ref_id.split(':')[2]) !== -1) ubah[b.id] = { status: 'Gagal', keterangan: alasan };
  });
  if (!Object.keys(ubah).length) return;
  dbUbah_('LogWA', ubah, aktor);
  tandaiAntrean_();
}

/**
 * Sekali sehari pada jam kirim (dipanggil pemicu 5 menit): antrekan pengingat yang jatuh hari ini
 * untuk tagihan belum lunas. Tagihan yang dibuat hari ini dilewati karena baru saja dikirimi pesan.
 */
function buatPengingatTagihan_() {
  const props = PropertiesService.getScriptProperties();
  const hariIni = hariIni_();
  if (props.getProperty(PROP.PENGINGAT_HARI) === hariIni) return 0;
  dbReset_();
  // Saklar mati: tidak ditandai selesai, sehingga menyala di hari yang sama tetap terkirim.
  if (!waSiap_('pengingat')) return 0;
  return dalamLock_(function () {
    if (props.getProperty(PROP.PENGINGAT_HARI) === hariIni) return 0;
    const jadwal = jadwalPengingat_(pengaturanSemua_());
    const santri = petaId_(dbLihat_('Santri'));
    const pernah = Object.create(null);
    dbLihat_('LogWA').forEach(function (b) {
      if (b.jenis === 'tagihan_pengingat') { const x = b.ref_id.split(':'); pernah[x[0] + ':' + x[2] + ':' + x[3]] = true; }
    });
    const tagihan = dbLihat_('Tagihan').filter(function (t) {
      return t.status !== KEUANGAN.LUNAS && santri[t.santri_id] && t.dibuat_pada.substring(0, 10) < hariIni;
    });
    let jumlah = 0;
    KEUANGAN.PENGINGAT.forEach(function (jenis) {
      if (jadwal[jenis] === null) return;
      const tempo = geserHari_(hariIni, -jadwal[jenis]);
      const kena = tagihan.filter(function (t) { return t.jatuh_tempo.substring(0, 10) === tempo && !pernah[t.id + ':' + jenis + ':' + tempo]; });
      antreWaTagihan_(kena, jenis, 'sistem');
      jumlah += kena.length;
    });
    props.setProperty(PROP.PENGINGAT_HARI, hariIni);
    return jumlah;
  });
}
