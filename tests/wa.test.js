'use strict';
/** Aktivasi lewat OTP, antrean WhatsApp, kartu akun, dan pengaturan Fonnte. */
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { buatServer, dataContoh, reqId } = require('./lib/bantu');

const TOKEN = 'token-rahasia-fonnte-123';
const biasa = (x) => JSON.parse(JSON.stringify(x));

function siapkan(opsi = {}) {
  const s = buatServer();
  const d = dataContoh(s);
  const a = s.admin();
  let menit = 10 * 60;
  s.ctx.menitSekarang_ = () => menit;
  if (opsi.wa !== false) {
    s.harus(a, 'waSimpan', { token: TOKEN, aktif: true, otp: true, info: true, alamatWeb: 'https://lptq.github.io/web' });
  }
  const publik = (action, data, id) => s.api({ action, data, reqId: id || reqId() });
  const kiriman = () => s.wa.permintaan.filter((p) => p.url.endsWith('/send'));
  const kodeTerakhir = () => /(\d{6})/.exec(kiriman().at(-1).isi.message)[1];
  const log = () => biasa(s.jalankan('dbReset_(); dbSemua_("LogWA")'));
  const baris = (nama, id) => biasa(s.jalankan(`dbReset_(); dbCari_(${JSON.stringify(nama)}, ${JSON.stringify(id)})`));
  const akun = (username) => biasa(s.jalankan(`dbReset_(); akunMenurutUsername_(${JSON.stringify(username)})`));
  /** Anggap waktu berlalu: semua cache pembatas OTP digeser mundur. */
  const lewat = (detik) => {
    const asli = s.asliDetik || (s.asliDetik = s.ctx.detikSekarang_);
    s.geser = (s.geser || 0) + detik;
    s.ctx.detikSekarang_ = () => asli() + s.geser;
  };
  return { s, d, a, publik, kiriman, kodeTerakhir, log, baris, akun, lewat, jam: (j, m = 0) => { menit = j * 60 + m; } };
}

/** Alur lengkap sampai password baru tersimpan. */
function aktivasi(u, username, baru = 'passwordku1') {
  assert.ok(u.publik('otpMinta', { username }).success);
  const cek = u.publik('otpCek', { username, kode: u.kodeTerakhir() });
  assert.ok(cek.success, cek.message);
  return u.publik('otpSimpan', { tiket: cek.data.tiket, baru });
}

const salahDari = (kode) => (kode === '000000' ? '111111' : '000000');

describe('Aktivasi dan lupa password lewat OTP', () => {
  test('kode dikirim ke nomor wali, lalu password baru langsung masuk', () => {
    const u = siapkan();
    const { username } = u.d.akunHasan;
    const minta = u.publik('otpMinta', { username: ' ' + username.toUpperCase() + ' ' });
    assert.deepEqual(minta.data, { tunggu: 60, berlaku: 300 });
    assert.equal(u.kiriman().length, 1);
    const p = u.kiriman()[0];
    assert.equal(p.isi.target, '081200000001');
    assert.equal(p.isi.countryCode, '62');
    assert.equal(p.token, TOKEN);
    assert.equal(p.dalamKunci, false, 'pengiriman di luar lock');
    assert.match(p.isi.message, /Kode OTP .*: \d{6}\n/);
    assert.ok(!/https?:\/\//.test(p.isi.message), 'tanpa tautan');

    const cek = u.publik('otpCek', { username, kode: u.kodeTerakhir() });
    const simpan = u.publik('otpSimpan', { tiket: cek.data.tiket, baru: 'passwordku1' });
    assert.ok(simpan.success, simpan.message);
    assert.equal(simpan.data.profil.username, username);
    assert.equal(simpan.data.profil.wajibGanti, false);
    assert.equal(u.s.harus(simpan.data.token, 'sesiSaya').nama, 'Hasan Basri');
    assert.ok(u.s.masuk(username, 'passwordku1').success);
    assert.equal(u.s.masuk(username, u.d.akunHasan.password).code, 'SALAH');
  });

  test('kode dan password tidak tersimpan di Sheet, log, atau balasan', () => {
    const u = siapkan();
    const { username } = u.d.akunHasan;
    aktivasi(u, username, 'sangat-rahasia-77');
    const kode = u.kodeTerakhir();
    const semuaSheet = JSON.stringify(u.s.ss().getSheets().map((x) => x.getDataRange().getValues()));
    assert.ok(!new RegExp('(^|\\D)' + kode + '(\\D|$)').test(JSON.stringify(u.log())), 'kode tidak ada di LogWA');
    assert.ok(!semuaSheet.includes('Berlaku 5 menit'), 'isi pesan OTP tidak ditulis');
    assert.ok(!semuaSheet.includes('sangat-rahasia-77'));
    assert.ok(!semuaSheet.includes(TOKEN));
    assert.ok(!u.s.log.join('\n').includes(kode));
    assert.ok(!JSON.stringify([...u.s.cache]).includes('"' + kode + '"'));
    const [otp] = u.log().filter((b) => b.jenis === 'otp');
    assert.equal(otp.isi_tersamar, 'Kode OTP (disamarkan)');
    assert.equal(otp.status, 'Terkirim');
    assert.equal(otp.tujuan, '081200000001');
  });

  test('kode salah 5 kali ditolak, termasuk kode yang benar sesudahnya', () => {
    const u = siapkan();
    const { username } = u.d.akunHasan;
    u.publik('otpMinta', { username });
    const benar = u.kodeTerakhir();
    for (let i = 1; i <= 4; i++) {
      const r = u.publik('otpCek', { username, kode: salahDari(benar) });
      assert.equal(r.message, 'Kode salah atau kedaluwarsa.', 'percobaan ' + i);
      assert.equal(r.code, 'TIDAK_VALID');
    }
    assert.equal(u.publik('otpCek', { username, kode: salahDari(benar) }).code, 'HABIS');
    assert.equal(u.publik('otpCek', { username, kode: benar }).code, 'HABIS');
  });

  test('kode kedaluwarsa setelah 5 menit', () => {
    const u = siapkan();
    const { username } = u.d.akunHasan;
    u.publik('otpMinta', { username });
    u.lewat(301);
    assert.equal(u.publik('otpCek', { username, kode: u.kodeTerakhir() }).message, 'Kode salah atau kedaluwarsa.');
  });

  test('kode dan tiket hanya sekali pakai; kode lama gugur saat minta baru', () => {
    const u = siapkan();
    const { username } = u.d.akunHasan;
    u.publik('otpMinta', { username });
    const lama = u.kodeTerakhir();
    u.lewat(61);
    u.publik('otpMinta', { username });
    const baru = u.kodeTerakhir();
    if (lama !== baru) assert.ok(!u.publik('otpCek', { username, kode: lama }).success);
    const cek = u.publik('otpCek', { username, kode: baru });
    assert.ok(cek.success);
    assert.ok(!u.publik('otpCek', { username, kode: baru }).success, 'dipakai ulang');
    assert.ok(u.publik('otpSimpan', { tiket: cek.data.tiket, baru: 'passwordku1' }).success);
    assert.equal(u.publik('otpSimpan', { tiket: cek.data.tiket, baru: 'passwordku2' }).code, 'HABIS');
    for (const tiket of ['', 'x', undefined, 'a'.repeat(64)]) {
      assert.equal(u.publik('otpSimpan', { tiket, baru: 'passwordku2' }).code, 'HABIS');
    }
  });

  test('aturan password baru berlaku dan tiket tetap bisa dipakai setelah salah isi', () => {
    const u = siapkan();
    const { username } = u.d.akunHasan;
    u.publik('otpMinta', { username });
    const { tiket } = u.publik('otpCek', { username, kode: u.kodeTerakhir() }).data;
    for (const baru of ['12345', username, username.toUpperCase(), '']) {
      assert.equal(u.publik('otpSimpan', { tiket, baru }).code, 'TIDAK_VALID', baru);
    }
    assert.ok(u.publik('otpSimpan', { tiket, baru: '123456' }).success);
  });

  test('tiket gugur bila password diganti lewat jalur lain', () => {
    const u = siapkan();
    const { username } = u.d.akunHasan;
    u.publik('otpMinta', { username });
    const { tiket } = u.publik('otpCek', { username, kode: u.kodeTerakhir() }).data;
    u.s.harus(u.a, 'akunReset', { id: u.akun(username).id });
    assert.equal(u.publik('otpSimpan', { tiket, baru: 'passwordku1' }).code, 'HABIS');
  });

  test('lupa password mengeluarkan semua sesi lama dan membuka kunci', () => {
    const u = siapkan();
    const { username } = u.d.akunHasan;
    const sesiLama = u.s.aktifkan(u.d.akunHasan, 'lama-sekali1');
    for (let i = 0; i < 5; i++) u.s.masuk(username, 'salah-salah');
    assert.equal(u.s.masuk(username, 'lama-sekali1').code, 'TERKUNCI');
    const r = aktivasi(u, username, 'baru-sekali1');
    assert.ok(r.success);
    assert.equal(u.s.panggil(sesiLama, 'sesiSaya').code, 'AUTH');
    assert.ok(u.s.panggil(r.data.token, 'sesiSaya').success);
    assert.ok(u.s.masuk(username, 'baru-sekali1').success);
  });

  test('jeda 60 detik dan maksimal 3 kali per jam', () => {
    const u = siapkan();
    const { username } = u.d.akunHasan;
    assert.ok(u.publik('otpMinta', { username }).success);
    const cepat = u.publik('otpMinta', { username });
    assert.equal(cepat.code, 'TUNGGU');
    assert.match(cepat.message, /Tunggu \d+ detik/);
    u.lewat(61); assert.ok(u.publik('otpMinta', { username }).success);
    u.lewat(61); assert.ok(u.publik('otpMinta', { username }).success);
    u.lewat(61);
    const habis = u.publik('otpMinta', { username });
    assert.match(habis.message, /Terlalu sering/);
    assert.equal(u.kiriman().length, 3);
    u.lewat(3600);
    assert.ok(u.publik('otpMinta', { username }).success);
  });

  test('permintaan yang diulang dengan reqId sama tidak mengirim dua kali', () => {
    const u = siapkan();
    const id = reqId();
    const data = { username: u.d.akunHasan.username };
    assert.ok(u.publik('otpMinta', data, id).success);
    assert.ok(u.publik('otpMinta', data, id).success);
    assert.equal(u.kiriman().length, 1);
  });

  test('username tidak terdaftar, akun nonaktif, dan gagal kirim dijawab sama', () => {
    const u = siapkan();
    const contoh = biasa(u.publik('otpMinta', { username: u.d.akunHasan.username }));
    delete contoh.ms;

    u.s.harus(u.a, 'akunStatus', { id: u.akun(u.d.akunImam.username).id, status: 'Nonaktif', alasan: 'uji' });
    u.s.wa.balas = () => ({ status: false, reason: 'target invalid' });
    for (const username of ['tidak.ada', u.d.akunImam.username, u.d.akunYusuf.username]) {
      const r = biasa(u.publik('otpMinta', { username }));
      delete r.ms;
      assert.deepEqual(r, contoh, username);
      const terkirim = username === u.d.akunYusuf.username ? u.kodeTerakhir() : '';
      const cek = u.publik('otpCek', { username, kode: salahDari(terkirim) });
      assert.equal(cek.message, 'Kode salah atau kedaluwarsa.', username);
      assert.equal(u.publik('otpMinta', { username }).code, 'TUNGGU', 'batasnya juga sama');
    }
    assert.equal(u.kiriman().length, 2, 'hanya akun aktif yang dikirimi');
    assert.ok(u.s.wa.jeda.some((ms) => ms >= 700), 'akun tidak ada diberi jeda');
    assert.equal(u.log().filter((b) => b.status === 'Gagal').length, 1);
  });

  test('batas kiriman satu unit per jam', () => {
    const u = siapkan();
    u.s.jalankan('cacheSimpan_("otp_semua", Array(100).fill(detikSekarang_()), 3600)');
    assert.equal(u.publik('otpMinta', { username: u.d.akunHasan.username }).code, 'TUNGGU');
    assert.equal(u.kiriman().length, 0);
  });

  test('pesan jelas bila WhatsApp belum diatur atau OTP dimatikan', () => {
    const u = siapkan({ wa: false });
    const data = { username: u.d.akunHasan.username };
    const r = u.publik('otpMinta', data);
    assert.equal(r.code, 'WA_NONAKTIF');
    assert.match(r.message, /kartu akun/);
    u.s.harus(u.a, 'waSimpan', { token: TOKEN, aktif: true, otp: false, info: false, alamatWeb: '' });
    assert.equal(u.publik('otpMinta', data).code, 'WA_NONAKTIF');
    u.s.harus(u.a, 'waSimpan', { aktif: true, otp: true, info: false, alamatWeb: '' });
    assert.ok(u.publik('otpMinta', data).success);
  });

  test('pegawai memakai nomornya sendiri; Admin awal tanpa nomor tidak dikirimi', () => {
    const u = siapkan();
    assert.ok(aktivasi(u, u.d.akun_tahfizh.username).success);
    assert.equal(u.kiriman().at(-1).isi.target, '081300000001');
    const sebelum = u.kiriman().length;
    assert.ok(u.publik('otpMinta', { username: 'admin' }).success);
    assert.equal(u.kiriman().length, sebelum);
  });
});

describe('Balasan ulang rute tanpa login', () => {
  test('token hanya bisa diambil ulang dengan isi permintaan yang sama persis', () => {
    const u = siapkan();
    const { username } = u.d.akunHasan;
    u.publik('otpMinta', { username });
    const cek = u.publik('otpCek', { username, kode: u.kodeTerakhir() }, 'ulang-cek-00000001');
    assert.equal(u.publik('otpCek', { username, kode: u.kodeTerakhir() }, 'ulang-cek-00000001').data.tiket, cek.data.tiket);
    const isi = { tiket: cek.data.tiket, baru: 'passwordku1' };
    const satu = u.publik('otpSimpan', isi, 'ulang-simpan-000001');
    assert.equal(u.publik('otpSimpan', isi, 'ulang-simpan-000001').data.token, satu.data.token, 'kirim ulang jaringan tetap berhasil');
    for (const lain of [{}, { baru: 'passwordku1' }, { tiket: 'x', baru: 'passwordku1' }]) {
      const r = u.publik('otpSimpan', lain, 'ulang-simpan-000001');
      assert.equal(r.success, false);
      assert.ok(!JSON.stringify(r).includes(satu.data.token));
    }
    const tebak = u.publik('otpCek', { username, kode: '000000' }, 'ulang-cek-00000001');
    assert.ok(!JSON.stringify(tebak).includes(cek.data.tiket));
  });
});

describe('Pengaturan Fonnte', () => {
  test('token disimpan di Script Properties dan tidak pernah dikembalikan utuh', () => {
    const u = siapkan();
    assert.equal(u.s.properti.get('FONNTE_TOKEN'), TOKEN);
    const r = u.s.harus(u.a, 'waAtur');
    assert.equal(r.tokenAda, true);
    assert.equal(r.tokenSamar, '••••-123');
    assert.equal(r.alamatWeb, 'https://lptq.github.io/web/');
    assert.ok(!JSON.stringify(r).includes(TOKEN));
    assert.ok(!JSON.stringify(u.s.harus(u.a, 'waLog')).includes(TOKEN));
    assert.ok(!JSON.stringify(u.publik('konfigPublik', {})).includes('wa_'));
    // Simpan tanpa mengisi token mempertahankan token lama.
    u.s.harus(u.a, 'waSimpan', { token: '', aktif: true, otp: true, info: true, alamatWeb: r.alamatWeb });
    assert.equal(u.s.properti.get('FONNTE_TOKEN'), TOKEN);
    const hapus = u.s.harus(u.a, 'waSimpan', { hapusToken: true, aktif: true, otp: true, info: true, alamatWeb: r.alamatWeb });
    assert.equal(hapus.tokenAda, false);
    assert.equal(hapus.aktif, false);
    assert.equal(u.s.properti.has('FONNTE_TOKEN'), false);
  });

  test('isian tidak sah ditolak', () => {
    const u = siapkan({ wa: false });
    const dasar = { token: TOKEN, aktif: true, otp: true, info: true, alamatWeb: 'https://a.github.io/' };
    for (const [ubah, isian] of [
      [{ token: 'abc' }, 'token'], [{ token: 'ada spasi di sini' }, 'token'], [{ token: '' }, 'token'],
      [{ alamatWeb: '' }, 'alamatWeb'], [{ alamatWeb: 'http://situs.com' }, 'alamatWeb'],
      [{ alamatWeb: 'javascript:alert(1)' }, 'alamatWeb'], [{ alamatWeb: 'https://a.com/?x=1' }, 'alamatWeb'],
      [{ alamatWeb: 'https://a.com/#/masuk' }, 'alamatWeb']
    ]) {
      const r = u.s.panggil(u.a, 'waSimpan', Object.assign({}, dasar, ubah));
      assert.equal(r.code, 'TIDAK_VALID', JSON.stringify(ubah));
      assert.equal(r.isian, isian, JSON.stringify(ubah));
    }
    assert.equal(u.s.properti.has('FONNTE_TOKEN'), false);
    assert.ok(u.s.panggil(u.a, 'waSimpan', Object.assign({}, dasar, { alamatWeb: 'http://localhost:8123' })).success);
  });

  test('cek koneksi dan pesan tes', () => {
    const u = siapkan();
    const cek = u.s.harus(u.a, 'waCek');
    assert.equal(cek.tersambung, true);
    assert.equal(cek.kuota, '1000');
    u.jam(23);
    assert.equal(u.s.harus(u.a, 'waTes', { nomor: '+62 812-3456-7890' }), true);
    assert.equal(u.kiriman().at(-1).isi.target, '081234567890');
    assert.equal(u.kiriman().at(-1).dalamKunci, false);
    u.s.wa.balas = () => ({ Status: false, reason: 'token invalid' });
    assert.match(u.s.panggil(u.a, 'waCek').message, /token invalid/);
    assert.match(u.s.panggil(u.a, 'waTes', { nomor: '081234567890' }).message, /token invalid/);
    u.s.wa.balas = () => 'putus';
    assert.match(u.s.panggil(u.a, 'waCek').message, /Koneksi ke Fonnte gagal/);
    assert.deepEqual(u.log().map((b) => b.status), ['Terkirim', 'Gagal']);
  });

  test('setup memasang tepat tiga pemicu walau diulang', () => {
    const u = siapkan();
    u.s.ctx.setupPutra();
    u.s.ctx.setupPutra();
    assert.deepEqual(u.s.pemicu, [
      { fungsi: 'tugasLimaMenit', menit: 5 }, { fungsi: 'tugasHarian', hari: 1, jam: 1 }, { fungsi: 'tugasBulanan', tanggal: 1, jam: 2 }
    ]);
    u.s.ctx.tugasLimaMenit();
    const r = u.s.harus(u.a, 'waAtur');
    assert.equal(r.pemicu, true);
    assert.match(r.diperiksa, /^\d{4}-\d{2}-\d{2}T/);
  });
});

describe('Antrean Info Akun', () => {
  const semuaAkun = (u) => u.s.harus(u.a, 'akunDaftar').map((x) => x.id);

  test('masuk antrean, dikirim bertahap oleh pemicu, tanpa password', () => {
    const u = siapkan();
    const r = u.s.harus(u.a, 'akunKirimInfo', { ids: semuaAkun(u) });
    assert.equal(r.antre, 5, 'tiga wali dan dua pegawai');
    assert.deepEqual(r.tanpaNomor.length, 1, 'Admin awal tanpa nomor');
    assert.equal(u.kiriman().length, 0, 'tidak langsung dikirim');
    assert.equal(u.s.harus(u.a, 'waLog').antre, 5);

    const ulang = u.s.harus(u.a, 'akunKirimInfo', { ids: semuaAkun(u) });
    assert.equal(ulang.antre, 0);
    assert.equal(ulang.sudahAntre, 5);

    u.s.ctx.tugasLimaMenit();
    assert.equal(u.kiriman().length, 5);
    assert.ok(u.kiriman().every((p) => !p.dalamKunci));
    assert.equal(u.s.wa.jeda.filter((ms) => ms >= 2000).length, 4, 'jeda antarpesan');
    const semua = u.kiriman().map((p) => p.isi.message).join('\n');
    for (const rahasia of [u.d.akunHasan.password, u.d.akunImam.password]) assert.ok(!semua.includes(rahasia));
    const hasan = u.kiriman().find((p) => p.isi.target === '081200000001').isi.message;
    assert.ok(hasan.includes('Username: ' + u.d.akunHasan.username));
    assert.ok(hasan.includes('https://lptq.github.io/web/?unit=putra#/masuk '));
    assert.ok(u.log().every((b) => b.status === 'Terkirim' && b.dikirim_pada && b.percobaan === 1));
    assert.equal(u.s.properti.has('WA_ANTREAN_ADA'), false);
    const n = u.s.wa.permintaan.length;
    u.s.ctx.tugasLimaMenit();
    assert.equal(u.s.wa.permintaan.length, n);
  });

  test('maksimal 15 pesan tiap putaran', () => {
    const u = siapkan();
    for (let i = 0; i < 12; i++) u.s.pegawai({ nama: 'Pegawai Uji ' + i, no_wa: '0814000000' + (10 + i), peran: ['musyrif'] });
    assert.equal(u.s.harus(u.a, 'akunKirimInfo', { ids: semuaAkun(u) }).antre, 17);
    u.s.ctx.tugasLimaMenit();
    assert.equal(u.kiriman().length, 15);
    u.s.ctx.tugasLimaMenit();
    assert.equal(u.kiriman().length, 17);
  });

  test('hanya dikirim pukul 07.00 sampai 20.00', () => {
    const u = siapkan();
    u.jam(21);
    const r = u.s.harus(u.a, 'akunKirimInfo', { ids: semuaAkun(u) });
    assert.equal(r.diLuarJam, true);
    for (const [j, m] of [[21, 0], [20, 1], [6, 59], [0, 0]]) { u.jam(j, m); u.s.ctx.tugasLimaMenit(); }
    assert.equal(u.kiriman().length, 0);
    u.jam(7);
    u.s.ctx.tugasLimaMenit();
    assert.equal(u.kiriman().length, 5);
  });

  test('gagal dicoba maksimal 3 kali lalu bisa dikirim ulang Admin', () => {
    const u = siapkan();
    const id = u.akun(u.d.akunHasan.username).id;
    u.s.harus(u.a, 'akunKirimInfo', { ids: [id] });
    u.s.wa.balas = () => ({ status: false, reason: 'target invalid' });
    for (let i = 1; i <= 3; i++) {
      u.s.ctx.tugasLimaMenit();
      assert.equal(u.log()[0].percobaan, i);
      assert.equal(u.log()[0].status, i < 3 ? 'Antre' : 'Gagal');
    }
    u.s.ctx.tugasLimaMenit();
    assert.equal(u.kiriman().length, 3);
    const tampil = u.s.harus(u.a, 'waLog').baris[0];
    assert.equal(tampil.bisaUlang, true);
    assert.equal(tampil.keterangan, 'target invalid');
    assert.equal('isi_tersamar' in tampil, false);

    // Nomor diperbaiki, lalu dikirim ulang: penerima diambil dari data terbaru.
    u.s.wa.balas = null;
    u.s.harus(u.a, 'waliSimpan', { id: u.d.waliHasan, wali_nama: 'Hasan Basri', wali_hubungan: 'Ayah', wali_no_wa: '081299999999' });
    u.s.harus(u.a, 'waKirimUlang', { id: tampil.id });
    u.s.ctx.tugasLimaMenit();
    assert.equal(u.kiriman().at(-1).isi.target, '081299999999');
    assert.equal(u.log()[0].status, 'Terkirim');
    assert.equal(u.s.panggil(u.a, 'waKirimUlang', { id: tampil.id }).code, 'DITOLAK');
  });

  test('gangguan perangkat atau token menahan antrean tanpa menghabiskan percobaan', () => {
    const u = siapkan();
    u.s.harus(u.a, 'akunKirimInfo', { ids: semuaAkun(u) });
    u.s.wa.balas = () => ({ status: false, reason: 'request invalid on disconnected device' });
    for (let i = 0; i < 5; i++) u.s.ctx.tugasLimaMenit();
    assert.equal(u.kiriman().length, 5, 'satu percobaan per putaran');
    assert.ok(u.log().every((b) => b.status === 'Antre' && b.percobaan === 0));
    assert.match(u.s.harus(u.a, 'waAtur').masalah, /disconnected/);
    u.s.wa.balas = null;
    u.s.ctx.tugasLimaMenit();
    assert.ok(u.log().every((b) => b.status === 'Terkirim'));
    assert.equal(u.s.harus(u.a, 'waAtur').masalah, '');
  });

  test('akun yang dinonaktifkan sebelum giliran tidak dikirimi', () => {
    const u = siapkan();
    const id = u.akun(u.d.akunHasan.username).id;
    u.s.harus(u.a, 'akunKirimInfo', { ids: [id] });
    u.s.harus(u.a, 'akunStatus', { id, status: 'Nonaktif', alasan: 'uji' });
    u.s.ctx.tugasLimaMenit();
    assert.equal(u.kiriman().length, 0);
    assert.equal(u.log()[0].status, 'Gagal');
  });

  test('pesan yang terputus di tengah pengiriman tidak dikirim dobel', () => {
    const u = siapkan();
    u.s.harus(u.a, 'akunKirimInfo', { ids: [u.akun(u.d.akunHasan.username).id] });
    u.s.jalankan(`dalamLock_(function(){ var b = dbSemua_('LogWA')[0]; var o = {}; o[b.id] = { status: 'Mengirim', percobaan: 1 }; dbUbah_('LogWA', o, 'uji'); })`);
    u.s.ctx.tugasLimaMenit();
    assert.equal(u.log()[0].status, 'Mengirim', 'belum 10 menit');
    u.s.jalankan(`dalamLock_(function(){ var t = tabel_('LogWA'); var i = t.posisi[dbSemua_('LogWA')[0].id]; t.lembar.getRange(i + 1, t.kepala.indexOf('diubah_pada') + 1, 1, 1).setValues([['2026-01-01T08:00:00+07:00']]); })`);
    u.s.ctx.tugasLimaMenit();
    assert.equal(u.log()[0].status, 'Gagal');
    assert.equal(u.kiriman().length, 0);
  });

  test('ditolak bila pesan Info Akun belum diaktifkan atau tidak ada pilihan', () => {
    const u = siapkan({ wa: false });
    assert.equal(u.s.panggil(u.a, 'akunKirimInfo', { ids: [u.akun('admin').id] }).code, 'WA_NONAKTIF');
    u.s.harus(u.a, 'waSimpan', { token: TOKEN, aktif: true, otp: true, info: true, alamatWeb: 'https://a.github.io/' });
    for (const ids of [[], undefined, 'semua']) assert.equal(u.s.panggil(u.a, 'akunKirimInfo', { ids }).code, 'TIDAK_VALID');
  });
});

describe('Kartu akun', () => {
  test('membuat password sementara baru dan mengeluarkan sesi lama', () => {
    const u = siapkan();
    const hasan = u.akun(u.d.akunHasan.username);
    const sesi = u.s.aktifkan(u.d.akunHasan, 'punya-sendiri1');
    const adminId = u.akun('admin').id;
    const imam = u.akun(u.d.akunImam.username).id;
    u.s.harus(u.a, 'akunStatus', { id: imam, status: 'Nonaktif', alasan: 'uji' });
    const r = u.s.harus(u.a, 'akunKartu', { ids: [hasan.id, hasan.id, adminId, imam, 'tidak-ada'] });
    assert.equal(r.kartu.length, 1);
    assert.deepEqual(r.dilewati.map((x) => x.alasan), ['Akun Anda sendiri.', 'Akun tidak aktif.', 'Akun tidak ditemukan.']);
    const [k] = r.kartu;
    assert.equal(k.nama, 'Hasan Basri');
    assert.equal(u.s.panggil(sesi, 'sesiSaya').code, 'AUTH');
    const masuk = u.s.masuk(k.username, k.password);
    assert.equal(masuk.data.profil.wajibGanti, true);
    assert.ok(!JSON.stringify(u.s.ss().getSheets().map((x) => x.getDataRange().getValues())).includes(k.password));
    assert.ok(u.s.panggil(u.a, 'sesiSaya').success, 'sesi Admin tetap');
  });

  test('maksimal 10 akun sekali proses dan aman diulang', () => {
    const u = siapkan();
    const ids = u.s.harus(u.a, 'akunDaftar').map((x) => x.id);
    assert.equal(u.s.panggil(u.a, 'akunKartu', { ids: ids.concat(['a', 'b', 'c', 'd', 'e', 'f']) }).code, 'TIDAK_VALID');
    const id = reqId();
    const satu = u.s.harus(u.a, 'akunKartu', { ids }, { reqId: id });
    const dua = u.s.harus(u.a, 'akunKartu', { ids }, { reqId: id });
    assert.deepEqual(biasa(dua), biasa(satu));
  });
});
