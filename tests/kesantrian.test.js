'use strict';
/** Uji server tahap 5: kegiatan dan absen asrama, pelanggaran, konfirmasi berat, tamu, dan catatan musyrif. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { buatServer, dataContoh, jpeg } = require('./lib/bantu');

const JAM = 3600 * 1000;
const tgl = (selisih = 0) => new Date(Date.now() + 7 * JAM + selisih * 24 * JAM).toISOString().slice(0, 10);
const biasa = (x) => JSON.parse(JSON.stringify(x));
const TOKEN = 'token-rahasia-fonnte-123';

/** Majukan jam server tiruan (Date di dalam vm saja). */
function majukanJam(s, ms) {
  s.jalankan(`
    if (!globalThis.__DateAsli) globalThis.__DateAsli = Date;
    globalThis.__geser = ${ms};
    globalThis.Date = class extends globalThis.__DateAsli {
      constructor(...a) { if (a.length) super(...a); else super(globalThis.__DateAsli.now() + globalThis.__geser); }
      static now() { return globalThis.__DateAsli.now() + globalThis.__geser; }
    };
  `);
}

/**
 * Data contoh: asrama r1 (Ahmad, Daud) dibina Zaid; r2 (Bilal, Chairul) dibina musyrif kedua.
 * Wali Hasan: Ahmad dan Bilal.
 */
function siapkan(opsi = {}) {
  const s = buatServer();
  const d = dataContoh(s);
  const a = s.admin();
  const m2 = s.pegawai({ nama: 'Umar Faruq', no_wa: '081300000006', peran: ['musyrif'], asrama_ids: [d.r2] });
  d.musyrif2 = m2.id;
  const jenis = (nama, kategori, sanksi = '') => s.harus(a, 'jenisSimpan', { nama, kategori, sanksi }).id;
  d.ringan = jenis('Terlambat shalat Subuh', 'Ringan', 'Membaca Al-Matsurat');
  d.sedang = jenis('Lalai piket kamar', 'Sedang');
  d.berat = jenis('Keluar asrama tanpa izin', 'Berat', 'Menghafal satu halaman mufradat');
  d.berat2 = jenis('Merokok', 'Berat');
  const t = {
    admin: a,
    tahfizh: s.aktifkan(d.akun_tahfizh),
    musyrif: s.aktifkan(d.akun_musyrif),
    musyrif2: s.aktifkan(m2.akunBaru),
    hasan: s.aktifkan(d.akunHasan),
    imam: s.aktifkan(d.akunImam),
    yusuf: s.aktifkan(d.akunYusuf)
  };
  d.akun_musyrif2 = m2.akunBaru;
  let menit = 10 * 60;
  s.ctx.menitSekarang_ = () => menit;
  const nyalakanWa = (isi = {}) => s.harus(a, 'waSimpan', Object.assign({ token: TOKEN, aktif: true, otp: true, info: true, alamatWeb: 'https://lptq.github.io/web' }, isi));
  if (opsi.wa !== false) nyalakanWa();
  const pelanggaran = (isi) => Object.assign({
    santri_id: d.ahmad, jenis_id: d.ringan, tanggal: tgl(), kronologi: 'Datang setelah rakaat pertama.', sanksi: '', tindak_lanjut: 'Sedang Dibina'
  }, isi);
  const berat = (isi) => pelanggaran(Object.assign({ jenis_id: d.berat, kronologi: 'KRONOLOGI-RAHASIA di gerbang timur.', sanksi: 'Menghafal satu halaman mufradat' }, isi));
  const laporan = (isi) => Object.assign({
    asrama_id: d.r1, tanggal: tgl(), kegiatan: 'Takrir', waktu: 'Malam', uraian: 'URAIAN-INTERNAL tentang kamar.',
    absen: [{ santri_id: d.ahmad, status: 'Hadir' }, { santri_id: d.daud, status: 'Alpa', keterangan: 'Tidur' }]
  }, isi);
  const tamu = (isi) => Object.assign({
    tanggal: tgl(), jam_datang: '00:00', nama: 'Bapak Ridwan', asal: 'Bekasi', keperluan: 'Menjenguk', santri_id: d.ahmad, no_hp: '081299998888'
  }, isi);
  const log = () => biasa(s.jalankan('dbReset_(); dbSemua_("LogWA")')).filter((x) => x.jenis === 'pelanggaran_berat');
  const sheet = (nama) => biasa(s.jalankan(`dbReset_(); dbSemua_('${nama}', { termasukDihapus: true })`));
  const kiriman = () => s.wa.permintaan.filter((p) => p.url.endsWith('/send'));
  const antrean = () => s.ctx.tugasLimaMenit();
  const wali = (token, santriId) => s.harus(token, 'anakPelanggaran', { santriId }).baris;
  const daftar = (token, isi) => s.harus(token, 'pelanggaranData', isi || {}).baris;
  /** Keputusan Mudir seperti diterima unit dari Supreme; sidik diambil dari antrean yang dilihat Mudir. */
  const putuskan = (id, keputusan = 'setuju', alasan) => {
    const b = s.menunggu().find((x) => x.id === id) || {};
    return s.putusan({ id, keputusan, alasan, sidik: b.sidik });
  };
  return { s, d, t, pelanggaran, berat, laporan, tamu, log, sheet, kiriman, antrean, wali, daftar, putuskan, menunggu: () => s.menunggu(), nyalakanWa, jam: (j) => { menit = j * 60; } };
}

const ditolak = (r, kode = 'DITOLAK') => { assert.equal(r.success, false, JSON.stringify(r.data)); assert.equal(r.code, kode, r.message); };
const salahIsian = (r, isian) => { ditolak(r, 'TIDAK_VALID'); assert.equal(r.isian, isian, r.message); };

test('pelanggaran ringan dan sedang langsung tampil di wali tanpa WhatsApp', () => {
  const u = siapkan();
  const { s, d, t, pelanggaran } = u;
  const r = s.harus(t.musyrif, 'pelanggaranSimpan', pelanggaran());
  assert.equal(r.status, 'Tidak Perlu');
  assert.equal(r.kategori, 'Ringan');
  s.harus(t.musyrif, 'pelanggaranSimpan', pelanggaran({ jenis_id: d.sedang }));
  const w = u.wali(t.hasan, d.ahmad);
  assert.equal(w.length, 2);
  assert.equal(w[0].penulis, 'Zaid Harits');
  assert.ok(w.every((x) => !('status' in x) && !('alasan' in x) && !('sidik' in x)));
  u.antrean();
  assert.equal(u.log().length, 0);
  assert.equal(u.kiriman().length, 0);
});

test('hanya musyrif yang mencatat, dan hanya santri binaannya', () => {
  const u = siapkan();
  const { s, d, t, pelanggaran } = u;
  ditolak(s.panggil(t.musyrif, 'pelanggaranSimpan', pelanggaran({ santri_id: d.bilal })));
  ditolak(s.panggil(t.admin, 'pelanggaranSimpan', pelanggaran()));
  ditolak(s.panggil(t.tahfizh, 'pelanggaranSimpan', pelanggaran()));
  ditolak(s.panggil(t.hasan, 'pelanggaranSimpan', pelanggaran()));
  assert.equal(u.sheet('Pelanggaran').length, 0);
  salahIsian(s.panggil(t.musyrif, 'pelanggaranSimpan', pelanggaran({ kronologi: ' ' })), 'kronologi');
  salahIsian(s.panggil(t.musyrif, 'pelanggaranSimpan', pelanggaran({ jenis_id: '' })), 'jenis_id');
  salahIsian(s.panggil(t.musyrif, 'pelanggaranSimpan', pelanggaran({ jenis_id: 'tidakada' })), 'jenis_id');
  salahIsian(s.panggil(t.musyrif, 'pelanggaranSimpan', pelanggaran({ tindak_lanjut: 'Lain' })), 'tindak_lanjut');
  salahIsian(s.panggil(t.musyrif, 'pelanggaranSimpan', pelanggaran({ tanggal: tgl(1) })), 'tanggal');
  salahIsian(s.panggil(t.musyrif, 'pelanggaranSimpan', pelanggaran({ tanggal: tgl(-32) })), 'tanggal');
});

test('pelanggaran berat: tidak terlihat wali dan tidak ada WhatsApp sebelum disetujui', () => {
  const u = siapkan();
  const { s, d, t, berat } = u;
  const r = s.harus(t.musyrif, 'pelanggaranSimpan', berat());
  assert.equal(r.status, 'Menunggu Konfirmasi');

  assert.deepEqual(u.wali(t.hasan, d.ahmad), []);
  // Tidak bocor lewat endpoint wali lain mana pun.
  const lain = JSON.stringify([
    s.harus(t.hasan, 'anakAkademik', { santriId: d.ahmad }), s.harus(t.hasan, 'sesiSaya'),
    s.panggil(t.hasan, 'santriProfil', { santriId: d.ahmad })
  ]);
  assert.ok(!lain.includes('KRONOLOGI-RAHASIA'));
  assert.ok(!lain.includes('Keluar asrama'));
  u.antrean();
  assert.equal(u.log().length, 0);
  assert.equal(u.kiriman().length, 0);

  // Tidak ada rute keputusan di unit: Admin, musyrif, ustadz, maupun wali tidak bisa melepas pelanggaran berat.
  for (const token of [t.musyrif, t.tahfizh, t.hasan, t.admin]) {
    ditolak(s.panggil(token, 'pelanggaranKonfirmasi', { id: r.id, keputusan: 'setuju', sidik: u.menunggu()[0].sidik }), 'TIDAK_DIKENAL');
  }
  assert.equal(u.sheet('Pelanggaran')[0].status_konfirmasi, 'Menunggu Konfirmasi');

  const k = u.putuskan(r.id);
  assert.ok(k.success, k.message);
  assert.deepEqual(k.data, { id: r.id, status: 'Disetujui', wa: 'antre', ulang: false });
  const w = u.wali(t.hasan, d.ahmad);
  assert.equal(w.length, 1);
  assert.equal(w[0].kronologi, 'KRONOLOGI-RAHASIA di gerbang timur.');
  assert.equal(u.log().length, 1);
  assert.equal(u.log()[0].status, 'Antre');
  assert.equal(u.kiriman().length, 0, 'menunggu antrean');

  u.jam(22);
  u.antrean();
  assert.equal(u.kiriman().length, 0, 'di luar jam kirim');
  u.jam(8);
  u.antrean();
  assert.equal(u.kiriman().length, 1);
  const p = u.kiriman()[0].isi;
  assert.equal(p.target, '081200000001');
  assert.match(p.message, /Hasan Basri/);
  assert.match(p.message, /Nama santri: Ahmad Fauzi/);
  const bulan = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  assert.ok(p.message.includes('Tanggal: ' + Number(tgl().slice(8)) + ' ' + bulan[Number(tgl().slice(5, 7)) - 1] + ' ' + tgl().slice(0, 4)));
  assert.match(p.message, /Pelanggaran berat: Keluar asrama tanpa izin/);
  assert.match(p.message, /Tindak lanjut: Menghafal satu halaman mufradat/);
  assert.ok(!p.message.includes('KRONOLOGI-RAHASIA'), 'kronologi hanya di portal');
  assert.ok(!/https?:\/\//.test(p.message), 'tanpa tautan');
  assert.equal(u.sheet('Pelanggaran')[0].terkirim_wali, true);
  assert.equal(u.daftar(t.musyrif)[0].terkirim, true);
  u.antrean();
  assert.equal(u.kiriman().length, 1, 'tidak terkirim dua kali');

  // Keputusan yang sama dari Mudir yang sama dijawab sama tanpa menulis atau mengirim ulang.
  const baris = u.sheet('Pelanggaran')[0];
  const dua = s.putusan({ id: r.id, keputusan: 'setuju' });
  assert.ok(dua.success, dua.message);
  assert.equal(dua.data.ulang, true);
  assert.equal(u.sheet('LogWA').filter((x) => x.jenis === 'pelanggaran_berat').length, 1);
  // Pemutus lain atau keputusan sebaliknya ditolak: sudah diputuskan.
  ditolak(s.putusan({ id: r.id, keputusan: 'setuju' }, 'mudirlain0002'), 'SUDAH_ADA');
  ditolak(s.putusan({ id: r.id, keputusan: 'tolak', alasan: 'Berubah pikiran saja.' }), 'SUDAH_ADA');
  const audit = u.sheet('LogAudit').filter((x) => x.aksi === 'setujui_pelanggaran' && x.ref_id === r.id);
  assert.equal(audit.length, 1);
  assert.equal(audit[0].akun_id, 'supreme:mudiruji0001');
  assert.equal(baris.dikonfirmasi_oleh, 'supreme:mudiruji0001');
  assert.equal(u.daftar(t.musyrif)[0].konfirmator, 'Mudir');
});

test('penolakan Mudir wajib beralasan dan pelanggaran tetap tersembunyi dari wali', () => {
  const u = siapkan();
  const { s, d, t, berat } = u;
  const r = s.harus(t.musyrif, 'pelanggaranSimpan', berat());
  salahIsian(u.putuskan(r.id, 'tolak'), 'alasan');
  salahIsian(u.putuskan(r.id, 'tolak', 'ya'), 'alasan');
  const k = u.putuskan(r.id, 'tolak', 'Santri sudah punya izin pulang.');
  assert.ok(k.success, k.message);
  assert.equal(k.data.status, 'Ditolak');
  assert.deepEqual(u.wali(t.hasan, d.ahmad), []);
  assert.equal(u.log().length, 0);
  const m = u.daftar(t.musyrif)[0];
  assert.equal(m.alasan, 'Santri sudah punya izin pulang.');
  assert.equal(m.konfirmator, 'Mudir');
  assert.equal(s.harus(t.musyrif, 'musyrifBeranda').ditolak, 1);

  // Musyrif memperbaiki lalu pengajuan menunggu lagi.
  const ubah = s.harus(t.musyrif, 'pelanggaranSimpan', berat({ id: r.id, kronologi: 'Keterangan diperbaiki.' }));
  assert.equal(ubah.status, 'Menunggu Konfirmasi');
  assert.equal(u.daftar(t.musyrif)[0].alasan, '');
});

test('keputusan hanya berlaku untuk isi yang dilihat pemberi keputusan', () => {
  const u = siapkan();
  const { s, t, berat } = u;
  const r = s.harus(t.musyrif, 'pelanggaranSimpan', berat());
  const sidik = u.menunggu()[0].sidik;
  assert.ok(sidik);
  assert.equal(u.daftar(t.musyrif)[0].sidik, undefined);
  assert.equal(u.daftar(t.musyrif)[0].pratinjau, undefined);
  assert.match(u.menunggu()[0].pratinjau, /Pelanggaran berat: Keluar asrama tanpa izin/);
  assert.ok(!u.menunggu()[0].pratinjau.includes('KRONOLOGI-RAHASIA'));
  // Yang dilihat Mudir tidak memuat nomor WhatsApp wali.
  assert.ok(!JSON.stringify(u.menunggu()).includes('08120000000'));
  s.harus(t.musyrif, 'pelanggaranSimpan', berat({ id: r.id, kronologi: 'Isi berbeda.' }));
  ditolak(s.putusan({ id: r.id, keputusan: 'setuju', sidik }), 'BERUBAH');
  ditolak(s.putusan({ id: r.id, keputusan: 'setuju' }), 'BERUBAH');
  assert.equal(u.log().length, 0);
});

test('mengubah isi pelanggaran berat yang sudah disetujui mengulang konfirmasi dan membatalkan pesan antre', () => {
  const u = siapkan();
  const { s, d, t, berat } = u;
  const r = s.harus(t.musyrif, 'pelanggaranSimpan', berat());
  u.putuskan(r.id);

  // Status pembinaan saja tidak mengulang konfirmasi.
  const status = s.harus(t.musyrif, 'pelanggaranSimpan', berat({ id: r.id, tindak_lanjut: 'Selesai Dibina' }));
  assert.equal(status.status, 'Disetujui');
  assert.equal(u.wali(t.hasan, d.ahmad)[0].tindak, 'Selesai Dibina');
  assert.equal(u.log()[0].status, 'Antre');

  // Mengganti santri: wali baru tidak boleh melihat sebelum disetujui lagi.
  const pindah = s.harus(t.musyrif, 'pelanggaranSimpan', berat({ id: r.id, santri_id: d.daud }));
  assert.equal(pindah.status, 'Menunggu Konfirmasi');
  assert.deepEqual(u.wali(t.yusuf, d.daud), []);
  assert.deepEqual(u.wali(t.hasan, d.ahmad), []);
  assert.equal(u.log()[0].status, 'Gagal');
  assert.match(u.log()[0].keterangan, /Dibatalkan/);
  u.antrean();
  assert.equal(u.kiriman().length, 0);

  // Pesan lama tidak bisa dihidupkan lagi lewat Kirim Ulang.
  u.putuskan(r.id);
  s.harus(t.admin, 'waKirimUlang', { id: u.log()[0].id });
  u.antrean();
  assert.equal(u.kiriman().length, 1);
  assert.equal(u.kiriman()[0].isi.target, '081200000003', 'hanya wali santri yang disetujui');
  assert.equal(u.log()[0].status, 'Gagal');
});

test('jenis diubah menjadi berat mengulang konfirmasi; diturunkan menjadi ringan langsung tampil', () => {
  const u = siapkan();
  const { s, d, t, pelanggaran, berat } = u;
  const r = s.harus(t.musyrif, 'pelanggaranSimpan', pelanggaran());
  assert.equal(u.wali(t.hasan, d.ahmad).length, 1);
  assert.equal(s.harus(t.musyrif, 'pelanggaranSimpan', berat({ id: r.id })).status, 'Menunggu Konfirmasi');
  assert.equal(u.wali(t.hasan, d.ahmad).length, 0);
  u.putuskan(r.id);
  // Berat lain juga mengulang konfirmasi.
  assert.equal(s.harus(t.musyrif, 'pelanggaranSimpan', berat({ id: r.id, jenis_id: d.berat2 })).status, 'Menunggu Konfirmasi');
  assert.equal(u.wali(t.hasan, d.ahmad).length, 0);
  assert.equal(s.harus(t.musyrif, 'pelanggaranSimpan', pelanggaran({ id: r.id })).status, 'Tidak Perlu');
  assert.equal(u.wali(t.hasan, d.ahmad).length, 1);
  assert.ok(u.sheet('LogAudit').some((x) => x.aksi === 'ubah_tingkat_pelanggaran' && x.alasan === 'Berat menjadi Ringan'));
});

test('mengubah tingkat pada daftar jenis tidak mengubah pelanggaran yang sudah tercatat', () => {
  const u = siapkan();
  const { s, d, t, pelanggaran, berat } = u;
  const rBerat = s.harus(t.musyrif, 'pelanggaranSimpan', berat());
  const rRingan = s.harus(t.musyrif, 'pelanggaranSimpan', pelanggaran());
  s.harus(t.admin, 'jenisSimpan', { id: d.berat, nama: 'Keluar asrama tanpa izin', kategori: 'Ringan' });
  s.harus(t.admin, 'jenisSimpan', { id: d.ringan, nama: 'Terlambat shalat Subuh', kategori: 'Berat' });
  assert.deepEqual(u.wali(t.hasan, d.ahmad).map((x) => x.id), [rRingan.id]);
  // Menyimpan ulang tanpa mengganti jenis mempertahankan tingkatnya.
  assert.equal(s.harus(t.musyrif, 'pelanggaranSimpan', berat({ id: rBerat.id, tindak_lanjut: 'Selesai Dibina' })).kategori, 'Berat');
  assert.equal(u.wali(t.hasan, d.ahmad).length, 1);
});

test('baris dengan keadaan tidak dikenal disembunyikan dari wali', () => {
  const u = siapkan();
  const { s, d, t, pelanggaran } = u;
  const r = s.harus(t.musyrif, 'pelanggaranSimpan', pelanggaran());
  for (const isi of [{ status_konfirmasi: '' }, { status_konfirmasi: 'Tidak Perlu', kategori: 'Berat' }, { kategori: '' }]) {
    s.jalankan(`dbReset_(); dbUbah_('Pelanggaran', ${JSON.stringify({ [r.id]: isi })}, 'uji'); selesaiUbah_(['kesantrian']);`);
    assert.deepEqual(u.wali(t.hasan, d.ahmad), [], JSON.stringify(isi));
  }
});

test('WhatsApp nonaktif atau nomor kosong: persetujuan tetap berlaku, pesan dicatat gagal dan bisa dikirim ulang Admin', () => {
  const u = siapkan({ wa: false });
  const { s, d, t, berat } = u;
  const r = s.harus(t.musyrif, 'pelanggaranSimpan', berat());
  assert.equal(u.putuskan(r.id).data.wa, 'nonaktif');
  assert.equal(u.wali(t.hasan, d.ahmad).length, 1);
  assert.equal(u.log()[0].status, 'Gagal');
  u.nyalakanWa();
  u.antrean();
  assert.equal(u.kiriman().length, 0, 'tidak terkirim diam-diam');
  s.harus(t.admin, 'waKirimUlang', { id: u.log()[0].id });
  u.antrean();
  assert.equal(u.kiriman().length, 1);
  assert.equal(u.sheet('Pelanggaran')[0].terkirim_wali, true);

  // Saklar jenis pesan bisa dimatikan sendiri, dan layar lama tidak mematikannya.
  s.harus(t.admin, 'waSimpan', { aktif: true, otp: true, info: true, alamatWeb: 'https://lptq.github.io/web' });
  assert.equal(s.harus(t.admin, 'waAtur').pelanggaran, true);
  u.nyalakanWa({ pelanggaran: false });
  assert.equal(s.harus(t.admin, 'waAtur').pelanggaran, false);
  const r2 = s.harus(t.musyrif, 'pelanggaranSimpan', berat({ jenis_id: d.berat2 }));
  assert.equal(u.putuskan(r2.id).data.wa, 'nonaktif');

  s.jalankan(`dbReset_(); dbUbah_('Wali', { '${d.waliHasan}': { no_wa: '' } }, 'uji')`);
  const r3 = s.harus(t.musyrif, 'pelanggaranSimpan', berat({ kronologi: 'Kejadian lain.' }));
  assert.equal(u.putuskan(r3.id).data.wa, 'tanpa_nomor');
});

test('pesan Info Akun menunggu alamat web, pesan pelanggaran tidak', () => {
  const u = siapkan({ wa: false });
  const { s, t, berat } = u;
  u.nyalakanWa({ info: false, alamatWeb: '' });
  const r = s.harus(t.musyrif, 'pelanggaranSimpan', berat());
  assert.equal(u.putuskan(r.id).data.wa, 'antre');
  u.antrean();
  assert.equal(u.kiriman().length, 1);
});

test('musyrif yang juga santri tidak bisa mencatat atau melihat pelanggaran dirinya', () => {
  const u = siapkan();
  const { s, d, t, pelanggaran, berat, laporan } = u;
  const p = s.pegawai({ nama: 'Daud Hakim', no_wa: '081300000009', peran: ['musyrif'], asrama_ids: [d.r1], santri_id: d.daud });
  const daud = s.aktifkan(p.akunBaru);
  const r = s.panggil(daud, 'pelanggaranSimpan', pelanggaran({ santri_id: d.daud }));
  ditolak(r);
  assert.match(r.message, /diri sendiri/);
  ditolak(s.panggil(daud, 'catatanSimpan', { tugas: 'asrama', santri_id: d.daud, tanggal: tgl(), sifat: 'Apresiasi', isi: 'Rajin.' }));
  // Ia tetap masuk daftar hadir asramanya.
  s.harus(daud, 'laporanSimpan', laporan());

  const tentangDiri = s.harus(t.musyrif, 'pelanggaranSimpan', berat({ santri_id: d.daud }));
  assert.equal(u.daftar(daud).length, 0);
  assert.equal(s.harus(daud, 'musyrifBeranda').menunggu, 0);
  // Musyrif tidak bisa memutuskan perkara apa pun, apalagi tentang dirinya: rute keputusan tidak ada di unit.
  assert.ok(u.daftar(daud).every((x) => x.id !== tentangDiri.id));
  ditolak(s.panggil(daud, 'pelanggaranKonfirmasi', { id: tentangDiri.id, keputusan: 'setuju' }), 'TIDAK_DIKENAL');
  // Walinya hanya melihat sebagai wali santri, dan hanya setelah disetujui.
  assert.deepEqual(u.wali(t.yusuf, d.daud), []);
});

test('isolasi: musyrif melihat isiannya sendiri, wali hanya anaknya', () => {
  const u = siapkan();
  const { s, d, t, pelanggaran, laporan } = u;
  s.harus(t.musyrif, 'pelanggaranSimpan', pelanggaran());
  s.harus(t.musyrif, 'laporanSimpan', laporan());
  s.harus(t.musyrif2, 'pelanggaranSimpan', pelanggaran({ santri_id: d.chairul }));
  assert.deepEqual(u.daftar(t.musyrif).map((x) => x.santri), ['Ahmad Fauzi']);
  assert.deepEqual(u.daftar(t.musyrif2).map((x) => x.santri), ['Chairul Anwar']);
  assert.equal(s.harus(t.musyrif2, 'kegiatanData').laporan.length, 0);
  assert.deepEqual(s.harus(t.musyrif2, 'kegiatanData').asrama.map((x) => x.nama), ['Umar']);

  ditolak(s.panggil(t.imam, 'anakPelanggaran', { santriId: d.ahmad }));
  ditolak(s.panggil(t.imam, 'anakPelanggaran', { santriId: 'tidakada' }));
  ditolak(s.panggil(t.imam, 'anakPelanggaran', {}));
  for (const aksi of ['musyrifBeranda', 'kegiatanData', 'pelanggaranData', 'tamuData', 'rekapKesantrian']) {
    ditolak(s.panggil(t.hasan, aksi, { jenis: 'tamu' }));
    ditolak(s.panggil(t.tahfizh, aksi, { jenis: 'tamu' }));
  }
  const batch = s.harus(t.hasan, 'batch', { panggilan: [{ action: 'pelanggaranData' }] });
  assert.equal(batch.pelanggaranData.code, 'DITOLAK');
  assert.equal(s.panggil('', 'pelanggaranData').code, 'AUTH');
  // Data petugas tidak memuat nomor WhatsApp wali.
  const semua = JSON.stringify([s.harus(t.musyrif, 'pelanggaranData'), s.harus(t.musyrif, 'kegiatanData'), s.harus(t.musyrif, 'tamuData')]);
  assert.ok(!semua.includes('08120000000'));
});

test('laporan kegiatan: seluruh penghuni, satu per kegiatan, tampil di wali tanpa uraian', () => {
  const u = siapkan();
  const { s, d, t, laporan } = u;
  ditolak(s.panggil(t.musyrif, 'laporanSimpan', laporan({ asrama_id: d.r2 })));
  ditolak(s.panggil(t.admin, 'laporanSimpan', laporan()));
  salahIsian(s.panggil(t.musyrif, 'laporanSimpan', laporan({ kegiatan: 'Futsal' })), 'kegiatan');
  salahIsian(s.panggil(t.musyrif, 'laporanSimpan', laporan({ waktu: '' })), 'waktu');
  salahIsian(s.panggil(t.musyrif, 'laporanSimpan', laporan({ absen: [{ santri_id: d.ahmad, status: 'Hadir' }] })), 'absen');
  salahIsian(s.panggil(t.musyrif, 'laporanSimpan', laporan({ absen: [{ santri_id: d.ahmad, status: 'Hadir' }, { santri_id: d.bilal, status: 'Hadir' }] })), 'absen');
  assert.equal(u.sheet('Absen').length, 0);

  const r = s.harus(t.musyrif, 'laporanSimpan', laporan());
  ditolak(s.panggil(t.musyrif, 'laporanSimpan', laporan()), 'SUDAH_ADA');
  s.harus(t.musyrif, 'laporanSimpan', laporan({ waktu: 'Subuh' }));
  const x = s.harus(t.musyrif, 'kegiatanData').laporan.find((l) => l.id === r.id);
  assert.deepEqual(x.absen, [[d.ahmad, 'Hadir', ''], [d.daud, 'Alpa', 'Tidur']]);

  const w = s.harus(t.yusuf, 'anakAkademik', { santriId: d.daud });
  assert.equal(w.absen.length, 2);
  assert.ok(w.absen.every((a) => a.sumber === 'asrama' && a.materi === 'Takrir' && a.kelas === 'Abu Bakar' && a.status === 'Alpa'));
  assert.ok(!JSON.stringify(w).includes('URAIAN-INTERNAL'));
  assert.ok(!JSON.stringify(w).includes('Ahmad'));

  s.harus(t.musyrif, 'laporanSimpan', laporan({ id: r.id, absen: [{ santri_id: d.ahmad, status: 'Sakit' }, { santri_id: d.daud, status: 'Hadir' }] }));
  assert.equal(s.harus(t.yusuf, 'anakAkademik', { santriId: d.daud }).absen.filter((a) => a.status === 'Hadir').length, 1);
  assert.equal(u.sheet('Absen').length, 4);
  salahIsian(s.panggil(t.musyrif, 'laporanSimpan', laporan({ id: r.id, asrama_id: d.r2 })), 'asrama_id');
  ditolak(s.panggil(t.musyrif2, 'laporanSimpan', laporan({ id: r.id })));
});

test('pelanggaran dari laporan masuk data yang sama dan tidak tercatat dua kali', () => {
  const u = siapkan();
  const { s, d, t, laporan, pelanggaran } = u;
  const x = s.harus(t.musyrif, 'laporanSimpan', laporan({ tanggal: tgl(-2) }));
  const dari = (isi) => pelanggaran(Object.assign({ santri_id: d.daud, laporan_id: x.id, tanggal: tgl() }, isi));
  const r = s.harus(t.musyrif, 'pelanggaranSimpan', dari());
  assert.equal(r.tanggal, tgl(-2), 'tanggal mengikuti laporan');
  ditolak(s.panggil(t.musyrif, 'pelanggaranSimpan', dari()), 'SUDAH_ADA');
  s.harus(t.musyrif, 'pelanggaranSimpan', dari({ jenis_id: d.sedang }));
  salahIsian(s.panggil(t.musyrif2, 'pelanggaranSimpan', dari({ santri_id: d.chairul })), 'santri_id');
  ditolak(s.panggil(t.musyrif, 'pelanggaranSimpan', dari({ laporan_id: 'tidakada' })), 'TIDAK_ADA');
  const daftar = u.daftar(t.musyrif);
  assert.equal(daftar.length, 2);
  assert.ok(daftar.every((p) => p.laporanId === x.id && p.laporan === 'Takrir Malam'));
  assert.equal(s.harus(t.musyrif, 'kegiatanData').laporan[0].pelanggaran.length, 2);
  salahIsian(s.panggil(t.musyrif, 'laporanSimpan', laporan({ id: x.id, tanggal: tgl(-1) })), 'tanggal');
  ditolak(s.panggil(t.musyrif, 'pelanggaranSimpan', dari({ id: r.id, jenis_id: d.sedang })), 'SUDAH_ADA');
});

test('foto kegiatan: privat, hanya untuk yang boleh melihat laporannya', () => {
  const u = siapkan();
  const { s, d, t, laporan } = u;
  const x = s.harus(t.musyrif, 'laporanSimpan', laporan());
  salahIsianFoto(s.panggil(t.musyrif, 'kegiatanFoto', { id: x.id, foto: jpeg(1281, 720) }));
  salahIsianFoto(s.panggil(t.musyrif, 'kegiatanFoto', { id: x.id, foto: jpeg(1280, 720, 420 * 1024) }));
  salahIsianFoto(s.panggil(t.musyrif, 'kegiatanFoto', { id: x.id, foto: Buffer.from('bukan foto').toString('base64') }));
  ditolak(s.panggil(t.musyrif2, 'kegiatanFoto', { id: x.id, foto: jpeg(1280, 720) }));
  const f1 = s.harus(t.musyrif, 'kegiatanFoto', { id: x.id, foto: jpeg(1280, 960, 300 * 1024) }).fotoId;
  const ambil = (token, id) => s.harus(token, 'fotoAmbil', { daftar: [id], besar: true });
  for (const token of [t.musyrif, t.admin]) assert.match(ambil(token, f1).foto[f1], /^data:image\/jpeg;base64,/);
  for (const token of [t.musyrif2, t.hasan, t.tahfizh]) assert.deepEqual(ambil(token, f1).ditolak, [f1]);
  assert.ok(s.harus(t.musyrif, 'fotoAmbil', { daftar: [f1] }).foto[f1], 'tanpa ukuran kecil');
  assert.ok(!JSON.stringify(s.harus(t.hasan, 'anakAkademik', { santriId: d.ahmad })).includes(f1));

  const f2 = s.harus(t.musyrif, 'kegiatanFoto', { id: x.id, foto: jpeg(720, 1280) }).fotoId;
  assert.equal(s.harus(t.musyrif, 'kegiatanData').laporan[0].fotoId, f2);
  assert.deepEqual(ambil(t.musyrif, f1).ditolak, [f1], 'foto lama dibuang');
});

function salahIsianFoto(r) { ditolak(r, 'TIDAK_VALID'); }

test('buku tamu: isian diperiksa, siapa pun yang jaga boleh menandai pulang', () => {
  const u = siapkan();
  const { s, d, t, tamu } = u;
  salahIsian(s.panggil(t.musyrif, 'tamuSimpan', tamu({ nama: '' })), 'nama');
  salahIsian(s.panggil(t.musyrif, 'tamuSimpan', tamu({ asal: '' })), 'asal');
  salahIsian(s.panggil(t.musyrif, 'tamuSimpan', tamu({ keperluan: '' })), 'keperluan');
  salahIsian(s.panggil(t.musyrif, 'tamuSimpan', tamu({ jam_datang: '25:00' })), 'jam_datang');
  salahIsian(s.panggil(t.musyrif, 'tamuSimpan', tamu({ jam_datang: '10:00', jam_pulang: '09:00' })), 'jam_pulang');
  salahIsian(s.panggil(t.musyrif, 'tamuSimpan', tamu({ jam_pulang: '09:00', tanggal_pulang: tgl(1) })), 'tanggal_pulang');
  salahIsian(s.panggil(t.musyrif, 'tamuSimpan', tamu({ no_hp: 'abc' })), 'no_hp');
  ditolak(s.panggil(t.musyrif, 'tamuSimpan', tamu({ santri_id: d.bilal })));
  ditolak(s.panggil(t.admin, 'tamuSimpan', tamu()));
  ditolak(s.panggil(t.hasan, 'tamuSimpan', tamu()));

  const r = s.harus(t.musyrif, 'tamuSimpan', tamu({ santri_id: '', no_hp: '+62 812-9999-8888', nama: '=HYPERLINK("x")' }));
  const semalam = s.harus(t.musyrif, 'tamuSimpan', tamu({ tanggal: tgl(-1), jam_datang: '23:50' }));
  const lihat = s.harus(t.musyrif2, 'tamuData').baris;
  assert.equal(lihat.length, 2, 'buku tamu dipakai bersama');
  assert.equal(lihat[0].nama, '=HYPERLINK("x")', 'teks tetap utuh');
  assert.equal(lihat[0].ubahSampai, '', 'bukan isiannya');
  ditolak(s.panggil(t.musyrif2, 'tamuSimpan', tamu({ id: r.id })));
  ditolak(s.panggil(t.admin, 'tamuPulang', { id: r.id }));

  const p = s.harus(t.musyrif2, 'tamuPulang', { id: r.id });
  assert.match(p.pulang, /^\d\d:\d\d$/);
  ditolak(s.panggil(t.musyrif, 'tamuPulang', { id: r.id }), 'SUDAH_ADA');
  assert.match(s.harus(t.musyrif, 'tamuPulang', { id: semalam.id }).pulang, new RegExp('^' + tgl() + ' \\d\\d:\\d\\d$'));
  // Saringan hari lain tetap memuat tamu yang belum pulang saja.
  s.harus(t.musyrif, 'tamuSimpan', tamu({ tanggal: tgl(-3), nama: 'Masih Menginap' }));
  assert.deepEqual(s.harus(t.musyrif, 'tamuData', { dari: tgl(), sampai: tgl() }).baris.map((x) => x.nama).sort(),
    ['=HYPERLINK("x")', 'Masih Menginap']);
});

test('catatan musyrif: untuk santri binaan, terpisah dari catatan ustadz', () => {
  const u = siapkan();
  const { s, d, t } = u;
  const isi = (x) => Object.assign({ tugas: 'asrama', santri_id: d.ahmad, tanggal: tgl(), sifat: 'Perhatian', isi: 'Sering begadang.' }, x);
  ditolak(s.panggil(t.musyrif, 'catatanSimpan', isi({ santri_id: d.bilal })));
  ditolak(s.panggil(t.musyrif, 'catatanSimpan', isi({ tugas: 'tahfizh' })));
  ditolak(s.panggil(t.tahfizh, 'catatanSimpan', isi()));
  const r = s.harus(t.musyrif, 'catatanSimpan', isi());
  s.harus(t.tahfizh, 'catatanSimpan', isi({ tugas: 'tahfizh', isi: 'Dari ustadz.', santri_id: d.ahmad }));

  assert.deepEqual(s.harus(t.musyrif, 'catatanData', { tugas: 'asrama' }).catatan.map((c) => c.isi), ['Sering begadang.']);
  assert.equal(s.harus(t.musyrif2, 'catatanData', { tugas: 'asrama' }).catatan.length, 0);
  ditolak(s.panggil(t.musyrif, 'catatanData', { tugas: 'taklim' }));
  const w = s.harus(t.hasan, 'anakAkademik', { santriId: d.ahmad }).catatan.find((c) => c.peran === 'musyrif');
  assert.equal(w.penulis, 'Zaid Harits');
  assert.equal(s.harus(t.musyrif, 'musyrifBeranda').catatanHariIni.perhatian, 1);

  ditolak(s.panggil(t.musyrif2, 'catatanSimpan', isi({ id: r.id })));
  ditolak(s.panggil(t.tahfizh, 'catatanSimpan', isi({ id: r.id })));
  s.harus(t.musyrif, 'catatanSimpan', isi({ id: r.id, isi: 'Diperbarui.' }));
  s.harus(t.admin, 'catatanSimpan', isi({ id: r.id, isi: 'Dikoreksi Admin.', alasan: 'Salah ketik nama.' }));
});

test('batas 24 jam: musyrif sebelum lewat, sesudahnya hanya Admin dengan alasan; tamu tetap bisa ditandai pulang', () => {
  const u = siapkan();
  const { s, d, t, laporan, pelanggaran, tamu } = u;
  const l = s.harus(t.musyrif, 'laporanSimpan', laporan()).id;
  const p = s.harus(t.musyrif, 'pelanggaranSimpan', pelanggaran()).id;
  const g = s.harus(t.musyrif, 'tamuSimpan', tamu()).id;
  const masuk = (a) => s.masuk(a.username, 'rahasia123').data.token;
  majukanJam(s, 23 * JAM);
  let m = masuk(d.akun_musyrif);
  s.harus(m, 'laporanSimpan', laporan({ id: l, uraian: 'Diubah.' }));
  s.harus(m, 'pelanggaranSimpan', pelanggaran({ id: p, kronologi: 'Diubah.' }));
  s.harus(m, 'tamuSimpan', tamu({ id: g, asal: 'Depok' }));

  majukanJam(s, 24 * JAM + 60000);
  m = masuk(d.akun_musyrif);
  ditolak(s.panggil(m, 'laporanSimpan', laporan({ id: l })), 'LEWAT_BATAS');
  ditolak(s.panggil(m, 'pelanggaranSimpan', pelanggaran({ id: p })), 'LEWAT_BATAS');
  ditolak(s.panggil(m, 'tamuSimpan', tamu({ id: g })), 'LEWAT_BATAS');
  ditolak(s.panggil(m, 'kegiatanFoto', { id: l, foto: jpeg(800, 600) }), 'LEWAT_BATAS');
  s.harus(m, 'tamuPulang', { id: g });

  const admin = s.masuk('admin', 'admin-rahasia').data.token;
  salahIsian(s.panggil(admin, 'laporanSimpan', laporan({ id: l })), 'alasan');
  salahIsian(s.panggil(admin, 'pelanggaranSimpan', pelanggaran({ id: p })), 'alasan');
  salahIsian(s.panggil(admin, 'tamuSimpan', tamu({ id: g })), 'alasan');
  s.harus(admin, 'laporanSimpan', laporan({ id: l, alasan: 'Salah status.' }));
  s.harus(admin, 'pelanggaranSimpan', pelanggaran({ id: p, alasan: 'Salah isi.' }));
  s.harus(admin, 'tamuSimpan', tamu({ id: g, alasan: 'Salah asal.', jam_pulang: '23:59', tanggal_pulang: tgl(0) }));
  const aksi = u.sheet('LogAudit').map((x) => x.aksi);
  for (const a of ['koreksi_laporan', 'koreksi_pelanggaran', 'koreksi_tamu']) assert.ok(aksi.includes(a), a);
});

test('Admin: rekap, hitungan menunggu, sembunyikan dengan alasan, dan pesan antre dibatalkan', () => {
  const u = siapkan();
  const { s, d, t, laporan, pelanggaran, berat, tamu } = u;
  const l = s.harus(t.musyrif, 'laporanSimpan', laporan()).id;
  const p = s.harus(t.musyrif, 'pelanggaranSimpan', berat()).id;
  const g = s.harus(t.musyrif, 'tamuSimpan', tamu()).id;
  s.harus(t.musyrif, 'pelanggaranSimpan', pelanggaran({ santri_id: d.daud }));
  assert.equal(s.harus(t.admin, 'dasbor').pelanggaran.menunggu, 1);
  assert.equal(s.harus(t.musyrif, 'musyrifBeranda').menunggu, 1);
  assert.equal(s.harus(t.admin, 'rekapKesantrian', { jenis: 'kegiatan' }).baris.length, 1);
  assert.equal(s.harus(t.admin, 'rekapKesantrian', { jenis: 'tamu' }).baris.length, 1);
  const rekap = s.harus(t.admin, 'rekapKesantrian', { jenis: 'pelanggaran' });
  assert.equal(rekap.baris.length, 2);
  assert.ok(rekap.baris.find((x) => x.id === p).sidik);

  u.putuskan(p);
  salahIsian(s.panggil(t.admin, 'kesantrianSembunyikan', { entitas: 'pelanggaran', id: p }), 'alasan');
  ditolak(s.panggil(t.musyrif, 'kesantrianSembunyikan', { entitas: 'pelanggaran', id: p, alasan: 'Salah catat.' }));
  s.harus(t.admin, 'kesantrianSembunyikan', { entitas: 'pelanggaran', id: p, alasan: 'Salah catat.' });
  assert.deepEqual(u.wali(t.hasan, d.ahmad), []);
  u.antrean();
  assert.equal(u.kiriman().length, 0);

  s.harus(t.admin, 'kesantrianSembunyikan', { entitas: 'laporan', id: l, alasan: 'Laporan ganda.' });
  s.harus(t.admin, 'kesantrianSembunyikan', { entitas: 'tamu', id: g, alasan: 'Data percobaan.' });
  assert.equal(s.harus(t.yusuf, 'anakAkademik', { santriId: d.daud }).absen.length, 0);
  assert.equal(s.harus(t.musyrif, 'kegiatanData').laporan.length, 0);
  assert.equal(s.harus(t.musyrif, 'tamuData').baris.length, 0);
  assert.ok(u.sheet('Absen').every((x) => x.dihapus_pada));
});

test('jenis pelanggaran: hanya Admin, nama unik, bisa disembunyikan tanpa merusak riwayat', () => {
  const u = siapkan();
  const { s, d, t, pelanggaran } = u;
  ditolak(s.panggil(t.musyrif, 'jenisSimpan', { nama: 'X', kategori: 'Ringan' }));
  salahIsian(s.panggil(t.admin, 'jenisSimpan', { nama: 'merokok', kategori: 'Ringan' }), 'nama');
  salahIsian(s.panggil(t.admin, 'jenisSimpan', { nama: 'Baru', kategori: 'Parah' }), 'kategori');
  s.harus(t.musyrif, 'pelanggaranSimpan', pelanggaran());
  assert.equal(s.harus(t.admin, 'induk').jenis.length, 4);
  s.harus(t.admin, 'indukSembunyikan', { jenis: 'jenis', id: d.ringan });
  assert.equal(s.harus(t.musyrif, 'pelanggaranData').jenis.length, 3);
  assert.equal(u.daftar(t.musyrif)[0].jenis, 'Terlambat shalat Subuh');
  assert.equal(u.wali(t.hasan, d.ahmad)[0].jenis, 'Terlambat shalat Subuh');
  salahIsian(s.panggil(t.musyrif, 'pelanggaranSimpan', pelanggaran()), 'jenis_id');
  s.harus(t.musyrif, 'pelanggaranSimpan', pelanggaran({ id: u.daftar(t.musyrif)[0].id, tindak_lanjut: 'Selesai Dibina' }));
});

test('kirim ulang permintaan yang sama tidak menggandakan data maupun pesan', () => {
  const u = siapkan();
  const { s, t, berat, laporan, tamu } = u;
  for (const [aksi, isi] of [['pelanggaranSimpan', berat()], ['laporanSimpan', laporan()], ['tamuSimpan', tamu()]]) {
    const a = s.panggil(t.musyrif, aksi, isi, { reqId: 'ulang-' + aksi });
    const b = s.panggil(t.musyrif, aksi, isi, { reqId: 'ulang-' + aksi });
    assert.ok(a.success && b.success, a.message || b.message);
    assert.equal(a.data.id, b.data.id);
  }
  const kirim = { id: u.menunggu()[0].id, keputusan: 'setuju', sidik: u.menunggu()[0].sidik };
  assert.ok(s.putusan(kirim).success);
  assert.ok(s.putusan(kirim).success, 'pengulangan setelah jawaban hilang tetap berhasil');
  assert.equal(u.log().length, 1);
  assert.equal(u.sheet('Pelanggaran').length, 1);
  assert.equal(u.sheet('LaporanKegiatan').length, 1);
  assert.equal(u.sheet('Tamu').length, 1);
});

test('database tahap sebelumnya diperbarui dengan menjalankan setup lagi, tanpa kehilangan data', () => {
  const u = siapkan();
  const { s, t, tamu } = u;
  s.harus(t.musyrif, 'tamuSimpan', tamu());
  // Tiru database lama: kolom baru belum ada.
  for (const [nama, buang] of [['Pelanggaran', 3], ['LaporanKegiatan', 1]]) {
    const lembar = s.ss().getSheetByName(nama);
    const nilai = lembar.getDataRange().getValues();
    const kolom = nilai[0].length;
    const baru = ['kategori', 'alasan_konfirmasi', 'dikonfirmasi_pada', 'waktu'];
    const sisa = nilai[0].map((k, i) => (baru.includes(String(k)) ? -1 : i)).filter((i) => i >= 0);
    assert.equal(kolom - sisa.length, buang);
    lembar.getRange(1, 1, nilai.length, kolom).setValues(nilai.map((r) => [...sisa.map((i) => r[i]), ...Array(buang).fill('')]));
  }
  s.cache.clear();
  const masuk = s.masuk(u.d.akun_musyrif.username, 'rahasia123');
  assert.equal(masuk.success, true);
  assert.equal(s.panggil(masuk.data.token, 'kegiatanData').code, 'BELUM_SETUP');
  s.ctx.setupPutra();
  s.harus(masuk.data.token, 'kegiatanData');
  assert.equal(s.harus(masuk.data.token, 'tamuData').baris.length, 1);
});
