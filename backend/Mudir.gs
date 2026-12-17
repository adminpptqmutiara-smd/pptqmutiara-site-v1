/**
 * Portal Mudir (tahap 9C). Mudir punya akun di server Supreme dan melihat data Putra dan Putri
 * sekaligus. Aturannya:
 * - Baca saja. Satu-satunya perubahan yang bisa dilakukan Mudir adalah memutuskan pelanggaran berat.
 * - Supreme tidak menyimpan salinan data unit. Setiap tampilan memanggil kedua unit secara paralel
 *   lewat kanal antar server, hasilnya disimpan sebentar (CACHE_MUDIR_DETIK) dan dibuang saat ada keputusan.
 * - Satu unit yang mati tidak menggagalkan unit lainnya: layar memperlihatkan galat per unit.
 * - Keputusan dijalankan di unit (data pelanggaran dan antrean WhatsApp ada di sana). Unit mencatat
 *   pemutus sebagai 'supreme:<akun Mudir>' dan Supreme mencatat audit sendiri.
 * - Nomor WhatsApp, alamat, dan data kredensial tidak dikirim ke Mudir.
 */
const MUDIR = Object.freeze({
  CACHE_DETIK: 120,
  CACHE_ANTREAN_DETIK: 30,
  UNIT: Object.freeze(['putra', 'putri']),
  LABEL: Object.freeze({ putra: 'Putra', putri: 'Putri' })
});

/* ---------- Sisi unit (putra dan putri): pembaca baca-saja dan keputusan ---------- */

/** Sesi bayangan: hak baca Admin atas laporan, hanya dipakai pembaca di bawah ini. Tidak pernah keluar dari fungsi. */
function sesiMudir_() {
  return {
    akunId: 'supreme:mudir', username: 'mudir', nama: 'Mudir', peran: ['admin'], delegasi: false, sesiVersi: 0,
    dicabut: [], wajibGanti: false, aktif: true, waliId: '', pegawaiId: '', anak: [], sid: 'mudir'
  };
}

function layananMudirDasbor_() {
  const d = dasborUnit_();
  const keluar = Object.assign({}, d);
  // Arsip dan cadangan adalah urusan teknis Admin unit.
  delete keluar.arsip;
  delete keluar.cadangan;
  return keluar;
}

function layananMudirLaporan_(asal, isi) {
  const data = { portal: 'admin', jenis: String(isi.jenis || '') };
  if (isi.dari) data.dari = String(isi.dari);
  if (isi.sampai) data.sampai = String(isi.sampai);
  return apiLaporanData_({ sesi: sesiMudir_() }, data);
}

/** Data induk untuk dilihat: identitas dan penugasan saja, tanpa nomor WhatsApp, alamat, atau tanggal lahir. */
function layananMudirInduk_() {
  const d = apiInduk_();
  const ambil = function (baris, kolom) {
    const h = {};
    kolom.forEach(function (k) { h[k] = baris[k]; });
    return h;
  };
  return {
    santri: d.santri.map(function (s) {
      return ambil(s, ['id', 'nis', 'nama', 'panggilan', 'angkatan', 'status', 'total_juz', 'halaqah_id', 'asrama_id', 'kelas_ids', 'wali_id', 'fotoId']);
    }),
    wali: d.wali.map(function (w) { return ambil(w, ['id', 'nama', 'hubungan', 'santri_ids']); }),
    pegawai: d.pegawai.map(function (p) {
      return ambil(p, ['id', 'nama', 'gelar', 'peran', 'status', 'bidang_ajar', 'halaqah_ids', 'asrama_ids', 'fotoId']);
    }),
    halaqah: d.halaqah.map(function (h) { return ambil(h, ['id', 'nama', 'ustadz_id', 'tahun_ajaran']); }),
    asrama: d.asrama.map(function (a) { return ambil(a, ['id', 'nama', 'pembina_ids']); }),
    kelas: d.kelas.map(function (k) { return ambil(k, ['id', 'nama', 'level', 'pengajar_nama']); })
  };
}

/** Pelanggaran berat yang belum diputuskan, lengkap dengan sidik isi dan pratinjau pesan untuk wali. */
function layananMudirMenunggu_() {
  const peta = petaPelanggaran_();
  const baris = dbLihat_('Pelanggaran')
    .filter(function (p) { return p.status_konfirmasi === KESANTRIAN.MENUNGGU; })
    .map(function (p) {
      const h = bentukPelanggaran_(p, peta);
      lengkapiKeputusan_(h, p);
      return h;
    })
    .sort(function (a, b) { return String(a.dibuat).localeCompare(String(b.dibuat)); });
  return { baris: baris };
}

/** Keputusan dijalankan di dalam lock unit. Aman diulang: keputusan yang sama dijawab sama. */
function layananMudirPutusan_(asal, isi) {
  const aktor = 'supreme:' + String(isi.pemutus || '');
  return dalamLock_(function () { return putuskanPelanggaran_(aktor, isi); });
}

/* ---------- Sisi Supreme: rute Mudir ---------- */

function unitMudir_(data) {
  const u = String(data.unit || '');
  if (!u) return MUDIR.UNIT.slice();
  if (MUDIR.UNIT.indexOf(u) === -1) throw galatIsian_('unit', 'Pilih unit.');
  return [u];
}

/**
 * Panggil unit-unit secara paralel dan simpan sebentar bila semuanya menjawab.
 * Hasil: { putra: { ok, data } | { ok: false, pesan }, putri: ..., waktu }.
 */
function ambilDariUnit_(units, aksi, isi, detik) {
  const kunci = ['mdr', aksi, versi_('mudir'), units.join('.'), isi.jenis || '', isi.dari || '', isi.sampai || ''].join('_');
  const ada = cacheAmbil_(kunci);
  if (ada !== null) return ada;
  const hasil = panggilLayananBanyak_(units.map(function (u) { return { ke: u, aksi: aksi, isi: isi }; }));
  const keluar = { waktu: sekarang_() };
  units.forEach(function (u, i) {
    keluar[u] = hasil[i].ok ? { ok: true, data: hasil[i].data } : { ok: false, pesan: hasil[i].galat };
  });
  if (hasil.every(function (h) { return h.ok; })) cacheSimpan_(kunci, keluar, detik);
  return keluar;
}

function apiMudirDasbor_(konteks, data) {
  const units = unitMudir_(data);
  return ambilDariUnit_(units, 'mudirDasbor', {}, MUDIR.CACHE_DETIK);
}

function apiMudirInduk_(konteks, data) {
  const units = unitMudir_(data);
  return ambilDariUnit_(units, 'mudirInduk', {}, MUDIR.CACHE_DETIK);
}

/**
 * Laporan dua unit digabung ke bentuk yang sama dengan laporanData, sehingga layar laporan yang ada
 * dipakai ulang. Id santri diberi awalan unit; saat dua unit tampil bersama, nama halaqah, asrama,
 * dan kelas diberi awalan unit agar tidak tertukar.
 */
function apiMudirLaporan_(konteks, data) {
  const jenis = pilihan_(data, 'jenis', 'jenis laporan', LAPORAN.PORTAL.admin.jenis);
  const units = unitMudir_(data);
  const isi = { jenis: jenis };
  if (data.dari) isi.dari = tanggal_(data, 'dari', 'Tanggal awal');
  if (data.sampai) isi.sampai = tanggal_(data, 'sampai', 'Tanggal akhir');
  const hasil = ambilDariUnit_(units, 'mudirLaporan', isi, MUDIR.CACHE_DETIK);
  return gabungLaporan_(units, hasil, jenis);
}

function tanggalBaris_(b) {
  if (Array.isArray(b)) return String(b[0]);
  return String(b.tanggal || b.jatuhTempo || '');
}

function gabungLaporan_(units, hasil, jenis) {
  const dua = units.length > 1;
  const keluar = { jenis: jenis, portal: 'mudir', hariIni: '', dari: '', sampai: '', santri: [], baris: [], kelompok: [], peringatan: [], waktu: hasil.waktu };
  units.forEach(function (u) {
    const h = hasil[u];
    if (!h.ok) {
      keluar.peringatan.push(NAMA_UNIT[u] + ' tidak dapat dimuat: ' + h.pesan);
      return;
    }
    const d = h.data;
    const awalan = u + ':';
    const tag = dua ? MUDIR.LABEL[u] + ' · ' : '';
    const beri = function (nama) { return nama ? tag + nama : ''; };
    keluar.hariIni = keluar.hariIni || d.hariIni;
    keluar.dari = keluar.dari || d.dari;
    keluar.sampai = keluar.sampai || d.sampai;
    d.santri.forEach(function (s) {
      keluar.santri.push(Object.assign({}, s, {
        id: awalan + s.id, unit: u, halaqah: beri(s.halaqah), asrama: beri(s.asrama), kelas: (s.kelas || []).map(beri)
      }));
    });
    const geser = keluar.kelompok.length;
    d.kelompok.forEach(function (k) { keluar.kelompok.push([k[0], k[1], beri(k[2]), k[3]]); });
    d.baris.forEach(function (b) {
      if (Array.isArray(b)) {
        const c = b.slice();
        c[1] = awalan + c[1];
        c[3] = c[3] + geser;
        keluar.baris.push(c);
        return;
      }
      const c = Object.assign({}, b, { unit: u });
      if (c.id) c.id = awalan + c.id;
      if (c.santriId) c.santriId = awalan + c.santriId;
      keluar.baris.push(c);
    });
  });
  if (dua) {
    keluar.baris.sort(function (a, b) { return tanggalBaris_(b).localeCompare(tanggalBaris_(a)); });
    keluar.santri.sort(function (a, b) { return a.nama.localeCompare(b.nama, 'id'); });
  }
  return keluar;
}

/** Antrean pelanggaran berat dari kedua unit, yang paling lama menunggu di atas. */
function apiMudirPelanggaran_(konteks, data) {
  const units = unitMudir_(data);
  const hasil = ambilDariUnit_(units, 'mudirMenunggu', {}, MUDIR.CACHE_ANTREAN_DETIK);
  const baris = [];
  const peringatan = [];
  units.forEach(function (u) {
    if (!hasil[u].ok) {
      peringatan.push(NAMA_UNIT[u] + ' tidak dapat dimuat: ' + hasil[u].pesan);
      return;
    }
    hasil[u].data.baris.forEach(function (p) {
      baris.push(Object.assign({}, p, { unit: u, idAsli: p.id, id: u + ':' + p.id, asrama: [MUDIR.LABEL[u], p.asrama].filter(Boolean).join(' · ') }));
    });
  });
  baris.sort(function (a, b) { return String(a.dibuat).localeCompare(String(b.dibuat)); });
  return { baris: baris, peringatan: peringatan, waktu: hasil.waktu };
}

/**
 * Keputusan Mudir. Rute mandiri: panggilan ke unit dilakukan di luar lock, lalu audit Supreme ditulis
 * di dalam lock. Bila jawaban dari unit hilang di jalan, pengulangan dengan reqId yang sama aman
 * karena unit menjawab keputusan yang sama dengan hasil yang sama.
 */
function apiMudirPutusan_(konteks, data) {
  const sesi = konteks.sesi;
  const unit = pilihan_(data, 'unit', 'unit', MUDIR.UNIT);
  const id = String(data.id || '');
  if (!/^[A-Za-z0-9-]{8,40}$/.test(id)) throw galatIsian_('id', 'Data tidak valid. Muat ulang halaman.');
  const setuju = pilihan_(data, 'keputusan', 'keputusan', ['setuju', 'tolak']) === 'setuju';
  const alasan = setuju ? '' : alasan_(data);
  const hasil = panggilLayanan_(unit, 'mudirPutusan', {
    id: id, sidik: String(data.sidik || ''), keputusan: setuju ? 'setuju' : 'tolak', alasan: alasan, pemutus: sesi.akunId
  });
  dalamLock_(function () {
    if (!hasil.ulang) catatAudit_(sesi.akunId, setuju ? 'setujui_pelanggaran' : 'tolak_pelanggaran', 'Pelanggaran', unit + ':' + id, alasan);
    selesaiUbah_(['mudir']);
  });
  return { unit: unit, id: id, status: hasil.status, wa: hasil.wa };
}
