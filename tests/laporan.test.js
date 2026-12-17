'use strict';
/** Uji server tahap 7: rangkuman harian, data laporan, dasbor, arsip media, cadangan, dan arsip tahun ajaran. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { buatServer, dataContoh, jpeg, reqId } = require('./lib/bantu');

const JAM = 3600 * 1000;
const HARI = 24 * JAM;
const biasa = (x) => JSON.parse(JSON.stringify(x));
const TOKEN = 'token-rahasia-fonnte-123';
/** Tanggal WIB hari nyata, digeser sekian hari. */
const tglAsli = (selisih = 0) => new Date(Date.now() + 7 * JAM + selisih * HARI).toISOString().slice(0, 10);
const geser = (tanggal, n) => new Date(Date.parse(tanggal + 'T00:00:00Z') + n * HARI).toISOString().slice(0, 10);

/**
 * Jam server tiruan dipasang pada waktu WIB tertentu. Uji dimulai pada tanggal tetap
 * agar tidak bergantung pada hari uji dijalankan.
 */
function setelJam(s, tanggal, jam) {
  const target = Date.parse(`${tanggal}T${jam}:00+07:00`);
  s.jalankan(`
    if (!globalThis.__DateAsli) globalThis.__DateAsli = Date;
    globalThis.__geser = ${target} - globalThis.__DateAsli.now();
    globalThis.Date = class extends globalThis.__DateAsli {
      constructor(...a) { if (a.length) super(...a); else super(globalThis.__DateAsli.now() + globalThis.__geser); }
      static now() { return globalThis.__DateAsli.now() + globalThis.__geser; }
    };
  `);
}

const HARI_INI = '2026-12-01';

function siapkan(opsi = {}) {
  const s = buatServer();
  setelJam(s, opsi.mulai || HARI_INI, '09:00');
  const d = dataContoh(s);
  let a = s.admin();
  d.mudir = s.pegawai({ nama: 'Kyai Abdullah', no_wa: '081300000009', peran: ['mudir'] }).id;
  const adm = s.pegawai({ nama: 'Fatimah Admin', no_wa: '081300000010', peran: ['admin'] });
  d.adminBernomor = adm.id;
  const m2 = s.pegawai({ nama: 'Umar Faruq', no_wa: '081300000006', peran: ['musyrif'], asrama_ids: [d.r2] });
  d.akun_musyrif2 = m2.akunBaru;
  const jenis = (nama, kategori) => s.harus(a, 'jenisSimpan', { nama, kategori, sanksi: '' }).id;
  d.ringan = jenis('Terlambat shalat Subuh', 'Ringan');
  d.berat = jenis('Keluar tanpa izin', 'Berat');
  d.spp = s.harus(a, 'jenisTagihanSimpan', { nama: 'SPP', nominal: 500000, periode: 'Bulanan' }).id;
  const akun = {
    tahfizh: d.akun_tahfizh, musyrif: d.akun_musyrif, musyrif2: d.akun_musyrif2, hasan: d.akunHasan, imam: d.akunImam
  };
  const t = { admin: a };
  Object.keys(akun).forEach((k) => { t[k] = s.aktifkan(akun[k]); });
  let menit = 9 * 60;
  s.ctx.menitSekarang_ = () => menit;
  let kini = { tanggal: opsi.mulai || HARI_INI, jam: '09:00' };
  /** Pindah waktu; sesi 12 jam habis, jadi semua masuk lagi. */
  const ke = (tanggal, jam = '09:00') => {
    kini = { tanggal, jam };
    setelJam(s, tanggal, jam);
    menit = Number(jam.slice(0, 2)) * 60 + Number(jam.slice(3));
    t.admin = s.masuk('admin', 'admin-rahasia').data.token;
    Object.keys(akun).forEach((k) => { t[k] = s.masuk(akun[k].username, 'rahasia123').data.token; });
  };
  const sheet = (nama) => biasa(s.jalankan(`dbReset_(); dbSemua_('${nama}', { termasukDihapus: true })`));
  const kiriman = () => s.wa.permintaan.filter((p) => p.url.endsWith('/send'));
  const antrean = () => s.ctx.tugasLimaMenit();
  const nyalakanWa = () => s.harus(t.admin, 'waSimpan', { token: TOKEN, aktif: true, otp: true, info: false, alamatWeb: 'https://lptq.github.io/web' });
  if (opsi.wa !== false) nyalakanWa();

  const setor = (token, isi) => s.harus(token || t.tahfizh, 'setoranSimpan', Object.assign({
    santri_id: d.ahmad, tanggal: kini.tanggal, surah_awal: 78, ayat_awal: 1, surah_akhir: 78, ayat_akhir: 10, jumlah: 8, satuan: 'baris', kelancaran: 'Lancar'
  }, isi)).id;
  // Absen Taklim diisi di server Supreme lalu disalin ke unit; di sini salinannya langsung dimasukkan lewat penerima sinkron.
  let nomorSesi = 0;
  const absen = (isi) => {
    const sesi = Object.assign({ id: 'sesi-laporan-' + String(++nomorSesi).padStart(4, '0'), tanggal: kini.tanggal, sesi: 'Pagi', materi: 'Thaharah', kelas_id: d.k2, pengisi_nama: 'Ust. Luqman Hakim' }, isi);
    s.ctx.__isi = {
      sesi,
      kelas: { id: sesi.kelas_id, nama: sesi.kelas_id === d.k1 ? 'Jurumiyah' : 'Safinah', level: '', pengajar_nama: 'Ust. Luqman Hakim' },
      absen: [{ santri_id: d.bilal, status: 'Hadir', keterangan: '' }, { santri_id: d.chairul, status: 'Alpa', keterangan: '' }]
    };
    s.jalankan('layananTaklimSesi_({ dari: "supreme" }, __isi)');
    return sesi.id;
  };
  const kegiatan = (isi, token) => s.harus(token || t.musyrif, 'laporanSimpan', Object.assign({
    asrama_id: d.r1, tanggal: kini.tanggal, kegiatan: 'Takrir', waktu: 'Malam', uraian: 'URAIAN-INTERNAL',
    absen: [{ santri_id: d.ahmad, status: 'Hadir' }, { santri_id: d.daud, status: 'Sakit', keterangan: 'Demam' }]
  }, isi)).id;
  const langgar = (isi, token) => s.harus(token || t.musyrif, 'pelanggaranSimpan', Object.assign({
    santri_id: d.ahmad, jenis_id: d.ringan, tanggal: kini.tanggal, kronologi: 'KRONOLOGI-RAHASIA', sanksi: '', tindak_lanjut: 'Sedang Dibina'
  }, isi)).id;
  const tamu = (isi) => s.harus(t.musyrif, 'tamuSimpan', Object.assign({
    tanggal: kini.tanggal, jam_datang: '08:00', nama: 'Bapak Ridwan', asal: 'Bekasi', keperluan: 'Menjenguk', santri_id: d.ahmad, no_hp: '081299998888'
  }, isi)).id;
  const tagih = (isi) => s.harus(t.admin, 'tagihanBuat', Object.assign({
    jenisId: d.spp, periode: '2026-12', jatuhTempo: geser(kini.tanggal, 10), nominal: 500000, daftar: [{ santriId: d.ahmad }]
  }, isi)).ids[0];
  const bayar = (tagihanId, jumlah) => s.harus(t.admin, 'pembayaranSimpan', { tagihanId, jumlah, tanggal: kini.tanggal, cara: 'Tunai' }).id;
  const laporanData = (token, portal, jenisData, isi) => s.panggil(token, 'laporanData', Object.assign({ portal, jenis: jenisData }, isi));
  return { s, d, t, ke, sheet, kiriman, antrean, nyalakanWa, setor, absen, kegiatan, langgar, tamu, tagih, bayar, laporanData };
}

const ditolak = (r, kode = 'DITOLAK') => { assert.equal(r.success, false, JSON.stringify(r.data)); assert.equal(r.code, kode, r.message); };
const salahIsian = (r, isian) => { ditolak(r, 'TIDAK_VALID'); assert.equal(r.isian, isian, r.message); };

/* ---------- Rangkuman harian ---------- */

const rangkumanTerkirim = (u) => u.kiriman().filter((p) => p.isi.message.startsWith('*Rangkuman Harian'));
const aturRangkuman = (u, isi) => u.s.harus(u.t.admin, 'rangkumanSimpan', Object.assign({
  jam: '20:00', aktif: true, penerima: [u.d.mudir], isi: ['setoran', 'absen', 'pelanggaran', 'tamu', 'kegiatan', 'keuangan', 'petugas']
}, isi));

test('rangkuman: hanya Admin; penerima harus Admin atau Mudir bernomor WhatsApp', () => {
  const u = siapkan();
  const atur = u.s.harus(u.t.admin, 'rangkumanAtur');
  assert.equal(atur.aktif, false);
  assert.equal(atur.jam, '20:00');
  assert.ok(atur.calon.some((c) => c.id === u.d.mudir && c.noWa));
  assert.ok(!atur.calon.some((c) => c.id === u.d.tahfizh));
  for (const token of [u.t.tahfizh, u.t.musyrif, u.t.hasan]) ditolak(u.s.panggil(token, 'rangkumanAtur'));
  ditolak(u.s.panggil(u.t.musyrif, 'rangkumanContoh', { penerima: u.d.mudir }));
  const simpan = (isi) => u.s.panggil(u.t.admin, 'rangkumanSimpan', Object.assign({ jam: '20:00', aktif: true, penerima: [u.d.mudir], isi: ['setoran'] }, isi));
  salahIsian(simpan({ penerima: [u.d.tahfizh] }), 'penerima');
  salahIsian(simpan({ penerima: [] }), 'penerima');
  salahIsian(simpan({ jam: '25:00' }), 'jam');
  salahIsian(simpan({ isi: [] }), 'isi');
  assert.ok(simpan({}).success);
});

test('rangkuman terkirim sekali pada jamnya; isian setelah jam kirim masuk rangkuman berikutnya', () => {
  const u = siapkan();
  aturRangkuman(u);
  u.setor();
  u.absen();
  u.langgar({ jenis_id: u.d.berat });
  u.tamu();
  u.kegiatan();
  const tag = u.tagih({ jatuhTempo: HARI_INI });
  u.bayar(tag, 200000);

  u.antrean();
  assert.equal(rangkumanTerkirim(u).length, 0, 'belum waktunya');
  u.ke(HARI_INI, '20:03');
  u.antrean();
  assert.equal(rangkumanTerkirim(u).length, 1);
  const p = rangkumanTerkirim(u)[0];
  assert.equal(p.isi.target, '081300000009');
  const teks = p.isi.message;
  assert.match(teks, /Rangkuman Harian Unit Putra|Rangkuman Harian .*Putra/);
  assert.match(teks, /Selasa, 1 Desember 2026/);
  assert.match(teks, /Santri setor: 1 \(santri berhalaqah: 4\)/);
  assert.match(teks, /Total: 10 ayat, 8 baris/);
  assert.match(teks, /Belum setor \(3\): Bilal Fauzi, Chairul Anwar, Daud Hakim/);
  assert.match(teks, /Hadir 2 · Izin 0 · Sakit 1 · Alpa 1/);
  assert.match(teks, /Alpa:\n- Chairul Anwar \(Safinah Pagi\)/);
  assert.match(teks, /Ahmad Fauzi: Keluar tanpa izin \(menunggu konfirmasi\)/);
  assert.match(teks, /1 kunjungan dicatat/);
  assert.match(teks, /1 laporan: Takrir 1/);
  assert.match(teks, /Pembayaran masuk: 1 transaksi, Rp200\.000/);
  assert.match(teks, /belum lunas: 1 tagihan, Rp300\.000/);
  assert.match(teks, /Belum Mengisi \(1 Desember 2026\)\*\n- Umar Faruq: laporan kegiatan Umar/);
  assert.match(teks, /#\/admin\/dasbor/);
  assert.ok(!teks.includes('KRONOLOGI-RAHASIA'));

  u.antrean();
  assert.equal(rangkumanTerkirim(u).length, 1, 'tidak dikirim dua kali');

  // Isian setelah jam kirim.
  u.ke(HARI_INI, '20:30');
  u.setor(u.t.tahfizh, { santri_id: u.d.chairul, ayat_awal: 11, ayat_akhir: 15 });
  u.ke(geser(HARI_INI, 1), '20:00');
  u.antrean();
  assert.equal(rangkumanTerkirim(u).length, 2);
  const kedua = rangkumanTerkirim(u)[1].isi.message;
  assert.match(kedua, /Santri setor: 1 /);
  assert.match(kedua, /Total: 5 ayat, 8 baris/);
  assert.match(kedua, /Periode: 1 Des 20\.03 sampai 2 Des 20\.00/);
  assert.match(kedua, /Tidak ada pelanggaran/);
});

test('rangkuman boleh di luar jendela kirim; pesan lain tetap menunggu', () => {
  const u = siapkan();
  aturRangkuman(u, { jam: '21:30' });
  u.ke(HARI_INI, '21:31');
  u.s.jalankan("dalamLock_(function () { dbReset_(); antreWa_([barisWa_('info', 'Uji', '081200000001', 'x', 'Antre', '')], 'uji'); })");
  u.antrean();
  assert.equal(rangkumanTerkirim(u).length, 1);
  const antre = u.sheet('LogWA').filter((b) => b.jenis === 'info');
  assert.deepEqual(antre.map((b) => b.status), ['Antre']);
});

test('rangkuman gagal dicoba tiga kali; periode tidak maju dan yang baru menggantikan', () => {
  const u = siapkan();
  aturRangkuman(u);
  u.setor();
  u.s.wa.balas = () => ({ status: false, reason: 'invalid target' });
  u.ke(HARI_INI, '20:00');
  for (let i = 0; i < 4; i++) { u.antrean(); u.s.jalankan("PropertiesService.getScriptProperties().deleteProperty('WA_MASALAH')"); }
  const log = () => u.sheet('LogWA').filter((b) => b.jenis === 'rangkuman');
  assert.equal(log()[0].status, 'Gagal');
  assert.equal(log()[0].percobaan, 3);
  assert.equal(u.s.properti.get('RANGKUMAN_TERAKHIR'), undefined);
  u.s.wa.balas = null;
  u.ke(geser(HARI_INI, 1), '20:00');
  u.antrean();
  const kirim = rangkumanTerkirim(u).at(-1).isi.message;
  assert.match(kirim, /Santri setor: 1 /, 'isian hari sebelumnya ikut karena belum pernah terkirim');
  assert.ok(u.s.properti.get('RANGKUMAN_TERAKHIR').startsWith('2026-12-02T20:00'));
});

test('rangkuman nonaktif tidak mengirim; Kirim Contoh hanya ke penerima terpilih dan tidak memajukan periode', () => {
  const u = siapkan();
  aturRangkuman(u, { aktif: false });
  u.ke(HARI_INI, '20:00');
  u.antrean();
  assert.equal(rangkumanTerkirim(u).length, 0);
  const r = u.s.harus(u.t.admin, 'rangkumanContoh', { penerima: u.d.mudir });
  assert.equal(r.nama, 'Kyai Abdullah');
  assert.equal(u.kiriman().length, 1);
  assert.match(u.kiriman()[0].isi.message, /^\(Contoh\)\n\*Rangkuman Harian/);
  assert.equal(u.kiriman()[0].isi.target, '081300000009');
  assert.equal(u.s.properti.get('RANGKUMAN_TERAKHIR'), undefined);
  salahIsian(u.s.panggil(u.t.admin, 'rangkumanContoh', { penerima: u.d.tahfizh }), 'contoh');
});

/* ---------- Data laporan ---------- */

function isiData(u) {
  u.setor();
  u.setor(u.t.tahfizh, { santri_id: u.d.chairul });
  u.s.harus(u.t.admin, 'halaqahSimpan', { nama: 'Al-Kahfi' });
  u.absen();
  u.kegiatan();
  u.kegiatan({ asrama_id: u.d.r2, absen: [{ santri_id: u.d.bilal, status: 'Alpa' }, { santri_id: u.d.chairul, status: 'Izin', keterangan: 'Pulang' }] }, u.t.musyrif2);
  u.langgar();
  u.langgar({ santri_id: u.d.bilal }, u.t.musyrif2);
  u.langgar({ jenis_id: u.d.berat });
  u.tamu();
  u.tagih({ daftar: [{ santriId: u.d.ahmad }, { santriId: u.d.chairul }] });
}

const idSantri = (baris) => [...new Set(baris.map((b) => (Array.isArray(b) ? b[1] : b.santriId)))].sort();

test('laporan wali hanya berisi anaknya sendiri, tanpa status konfirmasi dan pelanggaran berat yang menunggu', () => {
  const u = siapkan();
  isiData(u);
  const { d, t } = u;
  const anak = [d.ahmad, d.bilal];
  for (const jenis of ['hafalan', 'absen', 'pelanggaran', 'tagihan']) {
    const r = u.laporanData(t.hasan, 'wali', jenis);
    assert.ok(r.success, r.message);
    assert.ok(r.data.baris.length, jenis);
    assert.ok(idSantri(r.data.baris).every((id) => anak.includes(id)), jenis);
    assert.deepEqual(r.data.santri.map((x) => x.id).sort(), anak.slice().sort(), jenis);
    const teks = JSON.stringify(r);
    for (const rahasia of ['Chairul', 'Daud', '081', 'KRONOLOGI', 'URAIAN', 'Menunggu']) assert.ok(!teks.includes(rahasia), jenis + ' ' + rahasia);
  }
  const plg = u.laporanData(t.hasan, 'wali', 'pelanggaran').data.baris;
  assert.equal(plg.length, 2);
  assert.ok(plg.every((b) => b.status === undefined && b.kategori === 'Ringan'));
  const imam = u.laporanData(t.imam, 'wali', 'absen').data;
  assert.deepEqual(idSantri(imam.baris), [d.chairul]);
  ditolak(u.laporanData(t.hasan, 'wali', 'tamu'));
  for (const portal of ['admin', 'tahfizh', 'taklim', 'musyrif']) ditolak(u.laporanData(t.hasan, portal, 'absen'));
});

test('laporan petugas dibatasi peran dan kepemilikan', () => {
  const u = siapkan();
  isiData(u);
  const { d, t } = u;
  const hafalan = u.laporanData(t.tahfizh, 'tahfizh', 'hafalan').data;
  assert.deepEqual(idSantri(hafalan.baris), [d.ahmad, d.chairul].sort());
  assert.deepEqual(hafalan.santri.map((x) => x.nama), ['Ahmad Fauzi', 'Chairul Anwar']);
  assert.equal(hafalan.baris[0].ayat, 10);
  ditolak(u.laporanData(t.tahfizh, 'tahfizh', 'absen'));
  ditolak(u.laporanData(t.tahfizh, 'musyrif', 'absen'));
  ditolak(u.laporanData(t.tahfizh, 'admin', 'hafalan'));

  const m = u.laporanData(t.musyrif, 'musyrif', 'absen').data;
  assert.deepEqual(idSantri(m.baris), [d.ahmad, d.daud].sort());
  assert.ok(m.kelompok.every((k) => k[0] === 'asrama' && k[2] === 'Abu Bakar'));
  const mp = u.laporanData(t.musyrif, 'musyrif', 'pelanggaran').data;
  assert.equal(mp.baris.length, 2);
  assert.ok(mp.baris.every((b) => b.santriId === d.ahmad && b.status));
  assert.ok(!JSON.stringify(mp).includes('KRONOLOGI'));
  assert.equal(u.laporanData(t.musyrif2, 'musyrif', 'pelanggaran').data.baris.length, 1);
  assert.equal(u.laporanData(t.musyrif, 'musyrif', 'tamu').data.baris.length, 1);
  ditolak(u.laporanData(t.musyrif, 'musyrif', 'hafalan'));
  ditolak(u.laporanData(t.musyrif, 'musyrif', 'tagihan'));

  assert.equal(u.laporanData(t.admin, 'admin', 'absen').data.baris.length, 6);
  assert.equal(u.laporanData(t.admin, 'admin', 'tagihan').data.baris.length, 2);
  salahIsian(u.laporanData(t.admin, 'admin', 'absen', { dari: '2026-01-01', sampai: HARI_INI }), 'dari');
  ditolak(u.s.panggil(undefined, 'laporanData', { portal: 'admin', jenis: 'absen' }), 'AUTH');
});

test('laporan ikut berubah setelah ada isian baru (cache dibatalkan)', () => {
  const u = siapkan();
  u.setor();
  assert.equal(u.laporanData(u.t.admin, 'admin', 'hafalan').data.baris.length, 1);
  u.setor(u.t.tahfizh, { santri_id: u.d.chairul });
  assert.equal(u.laporanData(u.t.admin, 'admin', 'hafalan').data.baris.length, 2);
});

test('dasbor Admin merangkum hari ini', () => {
  const u = siapkan();
  isiData(u);
  const tag = u.tagih({ periode: '2026-11', jatuhTempo: '2026-11-10' });
  u.bayar(tag, 100000);
  const x = u.s.harus(u.t.admin, 'dasbor');
  assert.equal(x.santriAktif, 4);
  assert.deepEqual(x.setoran, { santri: 2, berhalaqah: 4 });
  assert.equal(x.alpa, 2);
  assert.equal(x.pelanggaran.hariIni, 3);
  assert.equal(x.pelanggaran.menunggu, 1);
  assert.equal(x.pelanggaran.daftar[0].santri, 'Ahmad Fauzi');
  assert.equal(x.tamu, 1);
  assert.deepEqual(x.tunggakan, { jumlah: 1, nilai: 400000 });
  assert.equal(x.absen.length, 7);
  assert.deepEqual(x.absen[6], { tanggal: HARI_INI, Hadir: 2, Izin: 1, Sakit: 1, Alpa: 2 });
  assert.equal(x.bulanIni.tertagih, 1000000);
  assert.equal(x.petugas.total, 0);
  assert.equal(x.wa.gagal, 0);
  assert.equal(x.arsip, null);
  ditolak(u.s.panggil(u.t.musyrif, 'dasbor'));
});

/* ---------- Arsip media ---------- */

const profil = () => ({ foto: jpeg(600, 800, 500), kecil: jpeg(96, 128, 200) });

/** Foto kegiatan, foto profil lama, foto profil aktif, dan bukti bayar. */
function isiMedia(u) {
  const { s, d, t } = u;
  const lap = u.kegiatan();
  const kegiatan = s.harus(t.musyrif, 'kegiatanFoto', { id: lap, foto: jpeg(800, 600, 900) }).fotoId;
  const lama = s.harus(t.hasan, 'fotoSimpan', Object.assign({ jenis: 'santri', id: d.ahmad }, profil())).fotoId;
  const aktif = s.harus(t.hasan, 'fotoSimpan', Object.assign({ jenis: 'santri', id: d.ahmad }, profil())).fotoId;
  const bayarId = u.bayar(u.tagih(), 500000);
  const bukti = s.harus(t.admin, 'pembayaranBukti', { id: bayarId, foto: jpeg(900, 1200, 700) }).buktiId;
  return { laporan: lap, kegiatan, lama, aktif, bukti };
}

const baris = (u, id) => u.sheet('Foto').find((f) => f.id === id);
const BULAN_DEPAN = '2027-01-05';

test('arsip: media muda tidak didata; daftar berisi media lama tanpa foto aktif dan bukti tahun berjalan', () => {
  const u = siapkan();
  const m = isiMedia(u);
  u.s.ctx.tugasBulanan();
  assert.equal(u.sheet('ArsipMedia').length, 0);
  u.ke(BULAN_DEPAN, '02:00');
  u.s.ctx.tugasBulanan();
  const data = u.s.harus(u.t.admin, 'arsipData');
  assert.equal(data.aktif.length, 1);
  const a = data.aktif[0];
  assert.equal(a.status, 'Menunggu Unduh');
  assert.equal(a.jumlah, 2);
  assert.ok(a.ukuran > 1000);
  assert.equal(data.pemicu, true);
  const r = u.s.harus(u.t.admin, 'arsipRincian', { id: a.id });
  assert.deepEqual(r.item.map((i) => i.fotoId).sort(), [m.kegiatan, m.lama].sort());
  assert.deepEqual(r.item.map((i) => i.jenis).sort(), ['Foto kegiatan', 'Foto profil lama']);
  // Pesan ke Admin bernomor.
  u.ke(BULAN_DEPAN, '08:00');
  u.antrean();
  const wa = u.kiriman().filter((p) => p.isi.message.includes('Arsip Media'));
  assert.equal(wa.length, 1);
  assert.equal(wa[0].isi.target, '081300000010');
  assert.match(wa[0].isi.message, /Tidak ada yang dihapus tanpa konfirmasi/);
  for (const token of [u.t.tahfizh, u.t.hasan, u.t.musyrif]) {
    ditolak(u.s.panggil(token, 'arsipData'));
    ditolak(u.s.panggil(token, 'mediaUnduh', { daftar: [m.aktif] }));
    ditolak(u.s.panggil(token, 'arsipSalinan', { id: a.id, lembar: 'Santri' }));
  }
  assert.deepEqual(u.s.harus(u.t.admin, 'mediaAktif').item.map((i) => i.fotoId), [m.aktif]);
});

test('arsip: tanpa konfirmasi tidak ada berkas terhapus', () => {
  const u = siapkan();
  isiMedia(u);
  u.ke(BULAN_DEPAN, '02:00');
  u.s.ctx.tugasBulanan();
  const jumlah = () => [...u.s.berkas.values()].filter((f) => f.blob).length;
  const awal = jumlah();
  for (const tanggal of ['2027-01-20', '2027-03-01']) {
    u.ke(tanggal, '01:00');
    u.s.ctx.tugasHarian();
  }
  const id = u.sheet('ArsipMedia')[0].id;
  const r = u.s.harus(u.t.admin, 'arsipRincian', { id });
  u.s.harus(u.t.admin, 'arsipDiunduh', { id, jumlah: r.item.length, hilang: [] });
  u.ke('2027-04-01', '01:00');
  u.s.ctx.tugasHarian();
  assert.equal(jumlah(), awal);
  assert.ok(u.sheet('Foto').every((f) => !f.diarsipkan_pada));
});

test('arsip: unduh, konfirmasi, jeda 7 hari, batal, lalu hapus permanen', () => {
  const u = siapkan();
  const m = isiMedia(u);
  u.ke(BULAN_DEPAN, '02:00');
  u.s.ctx.tugasBulanan();
  u.ke(BULAN_DEPAN, '09:00');
  const { s, t } = u;
  const id = u.sheet('ArsipMedia')[0].id;
  ditolak(s.panggil(t.admin, 'arsipKonfirmasi', { id, paham: true }));
  const r = s.harus(t.admin, 'arsipRincian', { id });
  const unduh = s.harus(t.admin, 'mediaUnduh', { daftar: r.item.map((i) => i.fotoId) });
  assert.equal(Object.keys(unduh.berkas).length, 2);
  assert.equal(unduh.hilang.length, 0);
  const santri = s.harus(t.admin, 'arsipSalinan', { id, lembar: 'Santri', halaman: 0 });
  assert.ok(santri.kolom.includes('nama'));
  assert.equal(santri.baris.length, 4);
  const setoran = s.harus(t.admin, 'arsipSalinan', { id, lembar: 'Absen', halaman: 0 });
  assert.ok(setoran.baris.some((b) => b.includes('Ahmad Fauzi')));
  for (const lembar of ['Akun', 'Pengaturan', 'Foto', '__proto__']) ditolak(s.panggil(t.admin, 'arsipSalinan', { id, lembar }), 'TIDAK_VALID');
  ditolak(s.panggil(t.admin, 'arsipDiunduh', { id, jumlah: 1, hilang: [] }));
  s.harus(t.admin, 'arsipDiunduh', { id, jumlah: 2, hilang: [] });
  salahIsian(s.panggil(t.admin, 'arsipKonfirmasi', { id }), 'paham');
  assert.equal(s.harus(t.admin, 'arsipKonfirmasi', { id, paham: true }).hapusSetelah, '2027-01-12');

  u.ke('2027-01-11', '01:00');
  s.ctx.tugasHarian();
  assert.ok(!baris(u, m.kegiatan).diarsipkan_pada, 'masih dalam jeda');
  s.harus(t.admin, 'arsipBatal', { id });
  u.ke('2027-01-20', '01:00');
  s.ctx.tugasHarian();
  assert.ok(!baris(u, m.kegiatan).diarsipkan_pada, 'konfirmasi sudah dibatalkan');
  s.harus(u.t.admin, 'arsipKonfirmasi', { id, paham: true });

  const berkasLama = [baris(u, m.kegiatan).berkas_id, baris(u, m.lama).berkas_id, baris(u, m.lama).kecil_id];
  const berkasAktif = [baris(u, m.aktif).berkas_id, baris(u, m.aktif).kecil_id, baris(u, m.bukti).berkas_id];
  s.drive.gagalHapus = true;
  u.ke('2027-01-27', '01:00');
  s.ctx.tugasHarian();
  assert.equal(u.sheet('ArsipMedia')[0].status, 'Dikonfirmasi', 'dicoba lagi bila Drive gagal');
  assert.ok(berkasLama.every((x) => s.berkas.has(x)));
  s.drive.gagalHapus = false;
  u.ke('2027-01-28', '01:00');
  s.ctx.tugasHarian();
  assert.ok(berkasLama.every((x) => !s.berkas.has(x)), 'terhapus permanen');
  assert.ok(berkasAktif.every((x) => s.berkas.has(x)), 'foto aktif dan bukti aman');
  const selesai = u.sheet('ArsipMedia')[0];
  assert.deepEqual([selesai.status, selesai.dihapus, selesai.dipertahankan], ['Selesai', 2, 0]);
  u.ke('2027-01-28', '09:00');
  const lihat = s.harus(u.t.musyrif, 'fotoAmbil', { daftar: [m.kegiatan], besar: true });
  assert.deepEqual([lihat.foto, lihat.arsip, lihat.ditolak], [{}, [m.kegiatan], []]);
  const wali = s.harus(u.t.hasan, 'fotoAmbil', { daftar: [m.kegiatan, m.aktif] });
  assert.deepEqual(wali.ditolak, [m.kegiatan], 'wali tetap tidak berhak atas foto kegiatan');
  assert.ok(wali.foto[m.aktif]);
  ditolak(s.panggil(u.t.admin, 'arsipBatal', { id }));
});

test('arsip: berkas yang kembali dipakai dipertahankan', () => {
  const u = siapkan();
  const { s, d, t } = u;
  const foto = s.harus(t.hasan, 'fotoSimpan', Object.assign({ jenis: 'santri', id: d.bilal }, profil())).fotoId;
  const ubah = (status) => s.harus(u.t.admin, 'santriSimpan', {
    id: d.bilal, nama: 'Bilal Fauzi', nis: '002', halaqah_id: d.h2, asrama_id: d.r2, kelas_ids: [d.k2], status, wali_id: d.waliHasan, wali_hubungan: 'Ayah'
  });
  ubah('Keluar');
  u.ke(BULAN_DEPAN, '09:00');
  s.ctx.tugasBulanan();
  const id = u.sheet('ArsipMedia')[0].id;
  assert.equal(s.harus(u.t.admin, 'arsipRincian', { id }).item[0].jenis, 'Foto profil tidak aktif');
  s.harus(u.t.admin, 'arsipDiunduh', { id, jumlah: 1, hilang: [] });
  s.harus(u.t.admin, 'arsipKonfirmasi', { id, paham: true });
  ubah('Aktif');
  u.ke('2027-01-13', '01:00');
  s.ctx.tugasHarian();
  assert.ok(s.berkas.has(baris(u, foto).berkas_id));
  assert.deepEqual([u.sheet('ArsipMedia')[0].status, u.sheet('ArsipMedia')[0].dipertahankan], ['Selesai', 1]);
});

test('arsip: daftar lama yang belum dikonfirmasi digantikan; yang sudah dikonfirmasi tidak didata ulang', () => {
  const u = siapkan();
  isiMedia(u);
  u.ke(BULAN_DEPAN, '09:00');
  u.s.ctx.tugasBulanan();
  u.ke('2027-02-01', '09:00');
  u.s.ctx.tugasBulanan();
  assert.deepEqual(u.sheet('ArsipMedia').map((a) => a.status), ['Digantikan', 'Menunggu Unduh']);
  const id = u.sheet('ArsipMedia')[1].id;
  u.s.harus(u.t.admin, 'arsipDiunduh', { id, jumlah: 2, hilang: [] });
  u.s.harus(u.t.admin, 'arsipKonfirmasi', { id, paham: true });
  u.s.ctx.tugasBulanan();
  assert.equal(u.sheet('ArsipMedia').length, 2, 'tidak ada yang baru untuk didata');
});

test('arsip: log lama ikut diunduh lalu dibersihkan; yang masih antre dan yang baru tetap', () => {
  const u = siapkan({ mulai: '2026-03-01' });
  const { s } = u;
  const tulis = (jenis, status, tujuan) => s.jalankan(`dalamLock_(function () { dbReset_(); antreWa_([barisWa_('${jenis}', '=RUMUS()', '${tujuan}', 'x', '${status}', '')], 'uji'); })`);
  tulis('info', 'Terkirim', '081200000001');
  tulis('info', 'Antre', '081200000002');
  u.ke('2026-11-30', '09:00');
  tulis('info', 'Terkirim', '081200000003');
  const sebelum = u.sheet('LogAudit').length;
  u.ke('2026-12-01', '09:00');
  s.ctx.tugasBulanan();
  const a = s.harus(u.t.admin, 'arsipData').aktif[0];
  assert.equal(a.logWa, 1);
  assert.ok(a.logAudit > 0);
  const log = s.harus(u.t.admin, 'arsipSalinan', { id: a.id, lembar: 'LogWA', halaman: 0 });
  assert.equal(log.baris.length, 1);
  s.harus(u.t.admin, 'arsipDiunduh', { id: a.id, jumlah: 0, hilang: [] });
  s.harus(u.t.admin, 'arsipKonfirmasi', { id: a.id, paham: true });
  u.ke('2026-12-09', '01:00');
  s.ctx.tugasHarian();
  assert.deepEqual(u.sheet('LogWA').map((b) => b.tujuan), ['081200000002', '081200000003', '081300000010']);
  assert.ok(u.sheet('LogWA').filter((b) => b.jenis === 'info').every((b) => b.nama === '=RUMUS()'));
  assert.equal(s.ss().getSheetByName('LogWA') && s.ss().getSheetByName('LogWA').formula.length, 0, 'tidak pernah menjadi formula');
  const audit = u.sheet('LogAudit');
  assert.ok(audit.every((b) => b.waktu >= '2026-06'));
  assert.ok(audit.length > 0 && audit.length < sebelum + 6);
  // Baris baru tetap bisa ditambahkan setelah pemangkasan.
  tulis('info', 'Terkirim', '081200000004');
  assert.equal(u.sheet('LogWA').length, 4);
});

/* ---------- Cadangan ---------- */

test('cadangan harian: satu per hari, hanya empat terakhir, dan bisa dibuka sebagai salinan uji', () => {
  const u = siapkan();
  const { s } = u;
  u.setor();
  const daftar = () => JSON.parse(s.properti.get('CADANGAN') || '[]');
  s.ctx.tugasHarian();
  s.ctx.tugasHarian();
  assert.equal(daftar().length, 1);
  for (let i = 1; i <= 5; i++) { u.ke(geser(HARI_INI, i), '01:00'); s.ctx.tugasHarian(); }
  assert.deepEqual(daftar().map((c) => c.tanggal), [2, 3, 4, 5].map((i) => geser(HARI_INI, i + 0)).map((x) => x));
  assert.ok(daftar().every((c) => s.berkas.has(c.id)));
  assert.equal([...s.berkas.values()].filter((f) => String(f.nama || '').startsWith('Cadangan Unit')).length <= 5, true);
  const hasil = biasa(s.ctx.pulihkanKeSalinanUji());
  assert.notEqual(hasil.id, s.properti.get('SPREADSHEET_ID'));
  assert.ok(hasil.lembar.every((l) => l.ada));
  const jumlah = Object.fromEntries(hasil.lembar.map((l) => [l.lembar, l.baris]));
  assert.equal(jumlah.Santri, 4);
  assert.equal(jumlah.SetoranHafalan, 1);
  assert.equal(u.s.harus(u.t.admin, 'arsipData').cadangan.jumlah, 4);
});

/* ---------- Arsip tahun ajaran ---------- */

test('arsip tahun ajaran memindahkan data tahun lalu setelah disalin; yang belum selesai tetap', () => {
  const u = siapkan({ mulai: '2026-05-10' });
  const { s, d } = u;
  u.setor();
  u.absen();
  u.kegiatan();
  u.langgar();
  const menunggu = u.langgar({ jenis_id: d.berat });
  const lunas = u.tagih({ periode: '2026-05', jatuhTempo: '2026-05-20' });
  u.bayar(lunas, 500000);
  const nunggak = u.tagih({ periode: '2026-04', jatuhTempo: '2026-05-05' });
  u.ke(HARI_INI, '09:00');
  const baru = u.setor();
  u.absen();

  const ringkas = s.harus(u.t.admin, 'arsipTahunData');
  assert.equal(ringkas.berjalan, '2026/2027');
  assert.deepEqual(ringkas.daftar.map((x) => [x.tahun, x.label]), [[2025, '2025/2026']]);
  ditolak(s.panggil(u.t.tahfizh, 'arsipTahunPindah', { tahun: 2025, paham: true }));
  salahIsian(s.panggil(u.t.admin, 'arsipTahunPindah', { tahun: 2026, paham: true }), 'tahun');
  salahIsian(s.panggil(u.t.admin, 'arsipTahunPindah', { tahun: 2025 }), 'paham');

  const langkah = [];
  for (let i = 0; i < 10; i++) {
    const r = s.harus(u.t.admin, 'arsipTahunPindah', { tahun: 2025, paham: true });
    if (r.selesai) break;
    langkah.push([r.label, r.dipindah]);
  }
  assert.equal(langkah.length, 5, JSON.stringify(langkah));
  assert.deepEqual(u.sheet('SetoranHafalan').map((b) => b.id), [baru]);
  assert.equal(u.sheet('SesiTaklim').length, 1);
  assert.equal(u.sheet('LaporanKegiatan').length, 0);
  assert.equal(u.sheet('Absen').length, 2);
  assert.deepEqual(u.sheet('Pelanggaran').map((b) => b.id), [menunggu]);
  assert.deepEqual(u.sheet('Tagihan').map((b) => b.id), [nunggak]);
  assert.equal(u.sheet('Pembayaran').length, 0);

  const arsipId = JSON.parse(s.properti.get('ARSIP_TAHUN'))['2025'];
  const arsip = s.berkas.get(arsipId);
  assert.match(arsip.nama, /Arsip 2025-2026/);
  const isi = (nama) => arsip.getSheetByName(nama).getLastRow() - 1;
  assert.deepEqual(['SetoranHafalan', 'SesiTaklim', 'LaporanKegiatan', 'Absen', 'Pelanggaran', 'Tagihan', 'Pembayaran', 'Santri'].map(isi),
    [1, 1, 1, 4, 1, 1, 1, 4]);
  assert.equal(JSON.parse(s.properti.get('CADANGAN')).length, 1, 'dicadangkan lebih dulu');
  assert.equal(s.harus(u.t.admin, 'arsipTahunData').daftar.length, 0);
  assert.equal(u.laporanData(u.t.admin, 'admin', 'hafalan').data.baris.length, 1);
  assert.equal(s.harus(u.t.admin, 'keuanganData').tagihan.length, 1);
});

test('bulan awal tahun ajaran bisa diatur Admin', () => {
  const u = siapkan();
  salahIsian(u.s.panggil(u.t.admin, 'arsipAtur', { bulanAwal: 13 }), 'bulanAwal');
  u.s.harus(u.t.admin, 'arsipAtur', { bulanAwal: 1 });
  assert.equal(u.s.harus(u.t.admin, 'arsipTahunData').berjalan, '2026');
});
