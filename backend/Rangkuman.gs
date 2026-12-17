/**
 * Rangkuman harian lewat WhatsApp (tahap 7, PRD 5.8).
 *
 * Aturan utama:
 * - Periode dihitung sejak rangkuman terakhir yang TERKIRIM. Isian setelah jam kirim,
 *   atau saat pengiriman gagal, masuk ke rangkuman berikutnya.
 * - Yang dihitung adalah waktu isian dibuat: [dari, sampai). Batas atas tidak ikut agar
 *   isian pada detik yang sama tidak hilang dan tidak terhitung dua kali.
 * - Penerima hanya Admin dan Mudir. Putra dan putri mengirim pesan sendiri-sendiri.
 */
const RANGKUMAN = Object.freeze({
  BAGIAN: Object.freeze(['setoran', 'absen', 'pelanggaran', 'tamu', 'kegiatan', 'keuangan', 'petugas']),
  PERAN: Object.freeze(['admin', 'mudir']),
  MAKS_HARI: 7, // periode terpanjang bila rangkuman lama tidak terkirim
  MAKS_NAMA: 25,
  MAKS_BARIS: 15,
  MAKS_PENERIMA: 10
});

function setelanRangkuman_(setelan) {
  const p = setelan || pengaturanSemua_();
  const isi = daftar_(p.rangkuman_isi === undefined ? RANGKUMAN.BAGIAN.join(',') : p.rangkuman_isi);
  return {
    aktif: p.rangkuman_aktif === 'YA',
    jam: p.rangkuman_jam || PENGATURAN_AWAL.rangkuman_jam,
    penerima: daftar_(p.rangkuman_penerima || ''),
    isi: RANGKUMAN.BAGIAN.filter(function (b) { return isi.indexOf(b) !== -1; })
  };
}

/** Pegawai yang boleh menerima rangkuman: Admin dan Mudir yang masih aktif. */
function calonPenerima_() {
  return dbLihat_('Pegawai').filter(function (p) {
    return p.status === 'Aktif' && daftar_(p.jabatan).some(function (x) { return RANGKUMAN.PERAN.indexOf(x) !== -1; });
  }).sort(urutNama_);
}

/** Jadwal kirim terakhir yang sudah lewat, ditulis "tanggal jam". */
function slotRangkuman_(jam) {
  const kini = sekarang_();
  const hari = kini.substring(0, 10);
  return (kini.substring(11, 16) >= jam ? hari : geserHari_(hari, -1)) + ' ' + jam;
}

function jadwalBerikut_(jam) {
  const kini = sekarang_();
  const hari = kini.substring(0, 10);
  return (kini.substring(11, 16) >= jam ? geserHari_(hari, 1) : hari) + ' ' + jam;
}

/* ---------- Penyusunan isi ---------- */

function jumlahAyat_(b) {
  if (b.surah_awal === b.surah_akhir) return b.ayat_akhir - b.ayat_awal + 1;
  let n = AYAT_SURAH[b.surah_awal - 1] - b.ayat_awal + 1 + b.ayat_akhir;
  // Hafalan boleh berjalan mundur (misalnya dari An-Nas ke atas).
  for (let s = Math.min(b.surah_awal, b.surah_akhir) + 1; s < Math.max(b.surah_awal, b.surah_akhir); s++) n += AYAT_SURAH[s - 1];
  return n;
}

function daftarNama_(daftar) {
  const lebih = daftar.length - RANGKUMAN.MAKS_NAMA;
  return daftar.slice(0, RANGKUMAN.MAKS_NAMA).join(', ') + (lebih > 0 ? ', dan ' + lebih + ' lainnya' : '');
}

function barisBerbatas_(daftar) {
  const lebih = daftar.length - RANGKUMAN.MAKS_BARIS;
  const hasil = daftar.slice(0, RANGKUMAN.MAKS_BARIS).map(function (x) { return '- ' + x; });
  if (lebih > 0) hasil.push('- dan ' + lebih + ' lainnya');
  return hasil;
}

/**
 * Petugas yang belum mengisi pada satu tanggal: halaqah tanpa setoran, kelas kitab tanpa absen,
 * dan asrama tanpa laporan kegiatan. Hanya kelompok yang punya santri aktif dan petugas aktif.
 */
function petugasBelum_(tanggal) {
  const santri = petaSantriAktif_();
  const pegawai = Object.create(null);
  dbLihat_('Pegawai').forEach(function (p) { if (p.status === 'Aktif') pegawai[p.id] = p; });
  const pada = function (b) { return b.tanggal.substring(0, 10) === tanggal; };
  const adaPeran = function (id, peran) { return !!pegawai[id] && daftar_(pegawai[id].jabatan).indexOf(peran) !== -1; };
  const hasil = [];

  const halaqahSetor = Object.create(null);
  dbSejak_('SetoranHafalan', tanggal).forEach(function (b) {
    if (pada(b) && santri[b.santri_id]) halaqahSetor[santri[b.santri_id].halaqah_id] = true;
  });
  const halaqahIsi = Object.create(null);
  Object.keys(santri).forEach(function (id) { halaqahIsi[santri[id].halaqah_id] = true; });
  dbLihat_('Halaqah').forEach(function (h) {
    if (!halaqahIsi[h.id] || halaqahSetor[h.id] || !adaPeran(h.ustadz_id, 'ustadz_tahfizh')) return;
    hasil.push({ nama: pegawai[h.ustadz_id].nama, tugas: 'Setoran', kelompok: h.nama, pegawaiId: h.ustadz_id });
  });

  const kelasAbsen = Object.create(null);
  dbSejak_('SesiTaklim', tanggal).forEach(function (s) { if (pada(s)) kelasAbsen[s.kelas_id] = true; });
  const kelasIsi = Object.create(null);
  dbLihat_('AnggotaKelas').forEach(function (a) { if (santri[a.santri_id]) kelasIsi[a.kelas_id] = true; });
  dbLihat_('KelasKitab').forEach(function (k) {
    if (!kelasIsi[k.id] || kelasAbsen[k.id] || !adaPeran(k.pengajar_id, 'ustadz_taklim')) return;
    hasil.push({ nama: pegawai[k.pengajar_id].nama, tugas: 'Absen taklim', kelompok: k.nama, pegawaiId: k.pengajar_id });
  });

  const asramaLapor = Object.create(null);
  dbSejak_('LaporanKegiatan', tanggal).forEach(function (x) { if (pada(x)) asramaLapor[x.asrama_id] = true; });
  const asramaIsi = Object.create(null);
  Object.keys(santri).forEach(function (id) { asramaIsi[santri[id].asrama_id] = true; });
  const pembina = Object.create(null);
  dbLihat_('PembinaAsrama').forEach(function (p) {
    if (adaPeran(p.pegawai_id, 'musyrif')) (pembina[p.asrama_id] = pembina[p.asrama_id] || []).push(p.pegawai_id);
  });
  dbLihat_('Asrama').forEach(function (a) {
    if (!asramaIsi[a.id] || asramaLapor[a.id] || !pembina[a.id]) return;
    hasil.push({
      nama: pembina[a.id].map(function (id) { return pegawai[id].nama; }).join(', '),
      tugas: 'Laporan kegiatan', kelompok: a.nama, pegawaiId: pembina[a.id][0]
    });
  });
  return hasil.sort(function (a, b) { return a.tugas.localeCompare(b.tugas) || a.kelompok.localeCompare(b.kelompok, 'id'); });
}

const HARI_ID_ = Object.freeze(['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']);

function hariTanggal_(tanggal) {
  return HARI_ID_[new Date(tanggal + 'T00:00:00Z').getUTCDay()] + ', ' + tanggalIndonesia_(tanggal);
}

function waktuSingkat_(iso) {
  return Number(iso.substring(8, 10)) + ' ' + BULAN_ID_[Number(iso.substring(5, 7)) - 1].substring(0, 3) + ' ' + iso.substring(11, 16).replace(':', '.');
}

/** Teks rangkuman untuk isian yang dibuat pada [dari, sampai). */
function pesanRangkuman_(dari, sampai, atur, alamatWeb) {
  const awal = dari.substring(0, 10);
  const diPeriode = function (b) { return b.dibuat_pada >= dari && b.dibuat_pada < sampai; };
  const baru = function (sheet) { return dbSejak_(sheet, awal).filter(diPeriode); };
  const nama = namaSemua_('Santri');
  const santri = petaSantriAktif_();
  const ada = function (bagian) { return atur.isi.indexOf(bagian) !== -1; };
  // Rangkuman pagi melaporkan petugas untuk hari sebelumnya, karena hari itu belum berjalan.
  const hariLapor = sampai.substring(11, 16) < '12:00' ? geserHari_(sampai.substring(0, 10), -1) : sampai.substring(0, 10);

  const teks = [
    '*Rangkuman Harian ' + namaUnit_() + '*', namaPondok_(), hariTanggal_(hariLapor),
    'Periode: ' + waktuSingkat_(dari) + ' sampai ' + waktuSingkat_(sampai)
  ];
  const judul = function (j) { teks.push('', '*' + j + '*'); };

  if (ada('setoran')) {
    judul('Setoran Hafalan');
    const setor = Object.create(null);
    const total = { ayat: 0, halaman: 0, baris: 0 };
    baru('SetoranHafalan').forEach(function (b) {
      setor[b.santri_id] = true;
      total.ayat += jumlahAyat_(b);
      total[b.satuan === 'halaman' ? 'halaman' : 'baris'] += b.jumlah || 0;
    });
    const berhalaqah = Object.keys(santri).filter(function (id) { return santri[id].halaqah_id; });
    const belum = berhalaqah.filter(function (id) { return !setor[id]; })
      .map(function (id) { return nama[id]; }).sort(function (a, b) { return a.localeCompare(b, 'id'); });
    teks.push('Santri setor: ' + Object.keys(setor).length + ' (santri berhalaqah: ' + berhalaqah.length + ')');
    const rinci = ['halaman', 'baris'].filter(function (k) { return total[k]; })
      .map(function (k) { return String(total[k]).replace('.', ',') + ' ' + k; });
    teks.push('Total: ' + [total.ayat + ' ayat'].concat(rinci).join(', '));
    teks.push(belum.length ? 'Belum setor (' + belum.length + '): ' + daftarNama_(belum) : 'Semua santri berhalaqah sudah setor.');
  }

  if (ada('absen')) {
    judul('Absensi (taklim dan asrama)');
    const absen = baru('Absen');
    if (!absen.length) teks.push('Belum ada absen yang diisi.');
    else {
      const hitung = { Hadir: 0, Izin: 0, Sakit: 0, Alpa: 0 };
      absen.forEach(function (a) { hitung[a.status] = (hitung[a.status] || 0) + 1; });
      teks.push(AKADEMIK.STATUS_ABSEN.map(function (s) { return s + ' ' + hitung[s]; }).join(' · '));
      const alpa = absen.filter(function (a) { return a.status === 'Alpa'; });
      if (alpa.length) {
        const sesi = Object.create(null);
        const kelas = namaSemua_('KelasKitab');
        dbSemua_('SesiTaklim', { termasukDihapus: true }).forEach(function (s) { sesi[s.id] = (kelas[s.kelas_id] || 'Taklim') + ' ' + s.sesi; });
        dbSemua_('LaporanKegiatan', { termasukDihapus: true }).forEach(function (x) { sesi[x.id] = x.kegiatan + ' ' + x.waktu; });
        const per = Object.create(null);
        alpa.forEach(function (a) {
          const n = nama[a.santri_id] || 'Santri';
          (per[n] = per[n] || []).push(sesi[a.sesi_id] || '');
        });
        teks.push('Alpa:');
        Array.prototype.push.apply(teks, barisBerbatas_(Object.keys(per).sort(function (a, b) { return a.localeCompare(b, 'id'); })
          .map(function (n) { return n + ' (' + per[n].filter(Boolean).join(', ') + ')'; })));
      }
    }
  }

  if (ada('pelanggaran')) {
    judul('Pelanggaran');
    const daftar = baru('Pelanggaran').filter(function (p) { return p.status_konfirmasi !== KESANTRIAN.DITOLAK; });
    if (!daftar.length) teks.push('Tidak ada pelanggaran yang dicatat.');
    else {
      teks.push(KESANTRIAN.KATEGORI.map(function (k) {
        return k + ' ' + daftar.filter(function (p) { return p.kategori === k; }).length;
      }).join(' · '));
      const jenis = namaSemua_('JenisPelanggaran');
      const berat = daftar.filter(function (p) { return p.kategori === 'Berat'; }).map(function (p) {
        return (nama[p.santri_id] || 'Santri') + ': ' + (jenis[p.jenis_id] || 'pelanggaran') +
          (p.status_konfirmasi === KESANTRIAN.MENUNGGU ? ' (menunggu konfirmasi)' : '');
      });
      if (berat.length) {
        teks.push('Berat:');
        Array.prototype.push.apply(teks, barisBerbatas_(berat));
      }
    }
  }

  if (ada('tamu')) {
    judul('Tamu');
    teks.push(baru('Tamu').length + ' kunjungan dicatat.');
  }

  if (ada('kegiatan')) {
    judul('Kegiatan Asrama');
    const laporan = baru('LaporanKegiatan');
    const per = KESANTRIAN.KEGIATAN.map(function (k) {
      const n = laporan.filter(function (x) { return x.kegiatan === k; }).length;
      return n ? k + ' ' + n : '';
    }).filter(Boolean);
    teks.push(laporan.length + ' laporan' + (per.length ? ': ' + per.join(', ') : '.'));
  }

  if (ada('keuangan')) {
    judul('Keuangan');
    const bayar = baru('Pembayaran');
    teks.push('Pembayaran masuk: ' + bayar.length + ' transaksi, ' + rupiah_(jumlahBayar_(bayar)));
    // Tanggal jatuh tempo yang belum pernah dilaporkan pada rangkuman sebelumnya.
    const semuaBayar = petaBayar_();
    const hariAkhir = sampai.substring(0, 10);
    const jatuh = dbLihat_('Tagihan').filter(function (t) {
      const tempo = t.jatuh_tempo.substring(0, 10);
      return t.status !== KEUANGAN.LUNAS && tempo > awal && tempo <= hariAkhir;
    });
    const sisa = jatuh.reduce(function (n, t) { return n + Math.max(0, netoTagihan_(t) - jumlahBayar_(semuaBayar[t.id])); }, 0);
    teks.push('Jatuh tempo pada periode ini dan belum lunas: ' + (jatuh.length ? jatuh.length + ' tagihan, ' + rupiah_(sisa) : 'tidak ada'));
  }

  if (ada('petugas')) {
    judul('Belum Mengisi (' + tanggalIndonesia_(hariLapor) + ')');
    const belum = petugasBelum_(hariLapor).map(function (p) { return p.nama + ': ' + p.tugas.toLowerCase() + ' ' + p.kelompok; });
    if (!belum.length) teks.push('Semua petugas sudah mengisi.');
    else Array.prototype.push.apply(teks, barisBerbatas_(belum));
  }

  if (alamatWeb) teks.push('', 'Portal Admin: ' + alamatWeb + '?unit=' + unit_() + '#/admin/dasbor');
  return teks.join('\n');
}

/** Awal periode: sejak rangkuman terakhir yang terkirim, paling jauh beberapa hari. */
function awalPeriode_(sampai) {
  const batas = waktuTeks_(new Date(Date.parse(sampai) - RANGKUMAN.MAKS_HARI * 86400000));
  const terakhir = prop_(PROP.RANGKUMAN_TERAKHIR) || prop_(PROP.RANGKUMAN_AWAL) || waktuTeks_(new Date(Date.parse(sampai) - 86400000));
  return terakhir < batas ? batas : terakhir;
}

/* ---------- Jadwal dan antrean ---------- */

/**
 * Dipanggil pemicu 5 menit. Hanya membaca Script Properties selama belum waktunya.
 * Satu jadwal diproses satu kali.
 */
function jadwalRangkuman_() {
  const props = PropertiesService.getScriptProperties();
  const jam = props.getProperty(PROP.RANGKUMAN_JADWAL);
  if (!jam) return 0;
  const slot = slotRangkuman_(jam);
  if ((props.getProperty(PROP.RANGKUMAN_SLOT) || '') >= slot) return 0;
  return dalamLock_(function () {
    dbReset_();
    if ((props.getProperty(PROP.RANGKUMAN_SLOT) || '') >= slot) return 0;
    const setelan = pengaturanSemua_();
    const atur = setelanRangkuman_(setelan);
    let jumlah = 0;
    // WhatsApp yang sedang dimatikan melewati jadwal ini; isinya masuk rangkuman berikutnya.
    if (atur.aktif && waSiap_('rangkuman')) jumlah = antreRangkuman_(atur, setelan.alamat_web || '');
    props.setProperty(PROP.RANGKUMAN_SLOT, slot);
    return jumlah;
  });
}

/** Dipanggil di dalam lock. Rangkuman lama yang belum terkirim digantikan yang baru. */
function antreRangkuman_(atur, alamatWeb) {
  const sampai = sekarang_();
  const dari = awalPeriode_(sampai);
  const pesan = pesanRangkuman_(dari, sampai, atur, alamatWeb);
  // Bila pengiriman pertama gagal, periode berikutnya tetap dimulai dari sini.
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty(PROP.RANGKUMAN_TERAKHIR) && !props.getProperty(PROP.RANGKUMAN_AWAL)) props.setProperty(PROP.RANGKUMAN_AWAL, dari);
  const lama = {};
  dbLihat_('LogWA').forEach(function (b) {
    if (b.jenis === 'rangkuman' && b.status === 'Antre') lama[b.id] = { status: 'Gagal', keterangan: 'Digantikan rangkuman yang lebih baru.' };
  });
  dbUbah_('LogWA', lama, 'sistem');
  const penerima = calonPenerima_().filter(function (p) { return atur.penerima.indexOf(p.id) !== -1 && p.no_wa; });
  if (!penerima.length) {
    catatMasalah_('Rangkuman tidak dikirim: belum ada penerima yang punya nomor WhatsApp.');
    return 0;
  }
  antreWa_(penerima.map(function (p) {
    return barisWa_('rangkuman', p.nama, p.no_wa, pesan, 'Antre', p.id + '|' + sampai);
  }), 'sistem');
  props.setProperty(PROP.RANGKUMAN_ANTRE, '1');
  return penerima.length;
}

/** Penerima diperiksa ulang tepat sebelum dikirim. */
function siapkanWaRangkuman_(log) {
  const id = String(log.ref_id).split('|')[0];
  const p = calonPenerima_().filter(function (x) { return x.id === id; })[0];
  if (!p) return { gagal: 'Penerima bukan lagi Admin atau Mudir aktif.' };
  if (!p.no_wa) return { gagal: 'Nomor WhatsApp belum diisi.' };
  return { tujuan: p.no_wa, nama: p.nama, pesan: log.isi_tersamar };
}

/** Penanda periode maju hanya setelah ada rangkuman yang benar-benar terkirim. */
function tandaiRangkumanTerkirim_(log) {
  const sampai = String(log.ref_id).split('|')[1] || '';
  const props = PropertiesService.getScriptProperties();
  if (sampai > (props.getProperty(PROP.RANGKUMAN_TERAKHIR) || '')) props.setProperty(PROP.RANGKUMAN_TERAKHIR, sampai);
}

/* ---------- Rute Admin ---------- */

function apiRangkumanAtur_() {
  const setelan = pengaturanSemua_();
  const atur = setelanRangkuman_(setelan);
  const calon = calonPenerima_();
  return {
    aktif: atur.aktif, jam: atur.jam, isi: atur.isi,
    penerima: atur.penerima.filter(function (id) { return calon.some(function (p) { return p.id === id; }); }),
    calon: calon.map(function (p) {
      return { id: p.id, nama: p.nama, noWa: p.no_wa, peran: daftar_(p.jabatan).filter(function (x) { return RANGKUMAN.PERAN.indexOf(x) !== -1; }) };
    }),
    waSiap: !!prop_(PROP.FONNTE_TOKEN) && setelan.wa_aktif === 'YA',
    terakhir: prop_(PROP.RANGKUMAN_TERAKHIR) || '',
    berikutnya: atur.aktif ? berikutRangkuman_(atur.jam) : ''
  };
}

/** Jadwal yang sudah ditandai selesai tidak ditampilkan lagi sebagai yang berikutnya. */
function berikutRangkuman_(jam) {
  const berikut = jadwalBerikut_(jam);
  return (prop_(PROP.RANGKUMAN_SLOT) || '') >= berikut ? geserHari_(berikut.substring(0, 10), 1) + ' ' + jam : berikut;
}

function apiRangkumanSimpan_(konteks, data) {
  const jam = teks_(data, 'jam', 'Jam kirim', { wajib: true, maks: 5 });
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(jam)) throw galatIsian_('jam', 'Jam kirim tidak valid. Contoh: 20:00.');
  const isi = RANGKUMAN.BAGIAN.filter(function (b) { return Array.isArray(data.isi) && data.isi.indexOf(b) !== -1; });
  if (!isi.length) throw galatIsian_('isi', 'Pilih minimal satu bagian isi rangkuman.');
  const calon = calonPenerima_();
  const penerima = calon.filter(function (p) { return Array.isArray(data.penerima) && data.penerima.indexOf(p.id) !== -1; });
  if (penerima.length > RANGKUMAN.MAKS_PENERIMA) throw galatIsian_('penerima', 'Penerima paling banyak ' + RANGKUMAN.MAKS_PENERIMA + ' orang.');
  if (penerima.some(function (p) { return !p.no_wa; })) throw galatIsian_('penerima', 'Penerima harus punya nomor WhatsApp di Data Induk.');
  const aktif = data.aktif === true;
  if (aktif && !penerima.length) throw galatIsian_('penerima', 'Pilih minimal satu penerima.');

  const sebelum = setelanRangkuman_();
  pengaturanTulis_({
    rangkuman_aktif: aktif ? 'YA' : 'TIDAK', rangkuman_jam: jam, rangkuman_isi: isi.join(','),
    rangkuman_penerima: penerima.map(function (p) { return p.id; }).join(',')
  }, konteks.sesi.akunId);

  const props = PropertiesService.getScriptProperties();
  if (!aktif) props.deleteProperty(PROP.RANGKUMAN_JADWAL);
  else if (!sebelum.aktif || sebelum.jam !== jam || !props.getProperty(PROP.RANGKUMAN_JADWAL)) {
    // Baru diaktifkan atau jam diubah: jadwal yang sudah lewat tidak dikirim mendadak.
    const slot = slotRangkuman_(jam);
    const lama = props.getProperty(PROP.RANGKUMAN_SLOT) || '';
    let tandai = slot > lama ? slot : lama;
    // Bila hari ini sudah ada rangkuman, jam baru berlaku mulai besok.
    const hariIni = hariIni_();
    if ((props.getProperty(PROP.RANGKUMAN_TERAKHIR) || '').substring(0, 10) === hariIni && tandai < hariIni + ' ' + jam) tandai = hariIni + ' ' + jam;
    props.setProperty(PROP.RANGKUMAN_SLOT, tandai);
    props.setProperty(PROP.RANGKUMAN_JADWAL, jam);
  }
  catatAudit_(konteks.sesi.akunId, 'atur_rangkuman', 'Pengaturan', '');
  selesaiUbah_(['pengaturan']);
  return apiRangkumanAtur_();
}

/** Kirim contoh berisi data periode berjalan. Tidak menggeser periode rangkuman. */
function apiRangkumanContoh_(konteks, data) {
  const p = calonPenerima_().filter(function (x) { return x.id === String(data.penerima || ''); })[0];
  if (!p || !p.no_wa) throw galatIsian_('contoh', 'Pilih penerima yang punya nomor WhatsApp.');
  if (!prop_(PROP.FONNTE_TOKEN)) throw galatIsian_('contoh', 'Simpan token Fonnte lebih dulu.');
  const setelan = pengaturanSemua_();
  const sampai = waktuTeks_(new Date(Date.now() + 1000));
  const pesan = '(Contoh)\n' + pesanRangkuman_(awalPeriode_(sampai), sampai, setelanRangkuman_(setelan), setelan.alamat_web || '');
  const r = waKirim_(p.no_wa, pesan);
  dalamLock_(function () {
    dbReset_();
    dbTambah_('LogWA', [barisWa_('rangkuman_contoh', p.nama, p.no_wa, pesan, r.ok ? 'Terkirim' : 'Gagal', p.id, r.alasan)], konteks.sesi.akunId);
    SpreadsheetApp.flush();
  });
  if (!r.ok) throw new GalatApp('Contoh gagal dikirim. Fonnte: ' + r.alasan, 'GAGAL');
  return { nama: p.nama };
}
