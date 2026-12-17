'use strict';
/** Tahap 9A: server Supreme, kanal antar server bertanda tangan, dan token delegasi Admin Putra. */
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { buatTigaServer, buatServer, ALAMAT_SERVER, jpeg, reqId } = require('./lib/bantu');

const biasa = (x) => JSON.parse(JSON.stringify(x));
const SEKARANG = () => Math.floor(Date.now() / 1000);

/** Tanda tangan kanal dihitung ulang dengan pustaka kripto Node.js, bukan dengan kode yang diuji. */
function layanan(rahasia, { dari, ke, aksi = 'ping', isi = {}, waktu = SEKARANG(), nonce = crypto.randomBytes(16).toString('hex') }) {
  const isiTeks = JSON.stringify(isi);
  const tanda = crypto.createHmac('sha256', rahasia).update(['layanan', dari, ke, aksi, String(waktu), nonce, isiTeks].join('\n')).digest('hex');
  return { action: 'layanan', data: { dari, aksi, waktu, nonce, isi: isiTeks, tanda } };
}

function siapkan() {
  const t = buatTigaServer();
  const mudir = t.supreme.akunLangsung(['mudir'], 'Haji Mudir Utama');
  const taklim = t.supreme.akunLangsung(['ustadz_taklim'], 'Ust. Luqman Hakim');
  const masuk = (s, akun, baru = 'rahasia123') => s.aktifkan(akun, baru);
  return { ...t, mudir, taklim, masuk };
}

describe('Setup server Supreme', () => {
  test('hanya membuat sheet, folder, dan pemicu yang dibutuhkan, tanpa Admin dan tanpa data santri', () => {
    const { supreme } = siapkan();
    assert.equal(supreme.properti.get('UNIT'), 'supreme');
    const sheet = supreme.ss().sheets ? [...supreme.ss().sheets.keys()] : supreme.ss().getSheets().map((x) => x.getName());
    assert.deepEqual(sheet.sort(), ['Absen', 'Akun', 'AnggotaKelas', 'CatatanSantri', 'Foto', 'KelasKitab', 'LogAudit', 'LogWA', 'Pegawai', 'Pengaturan', 'SesiTaklim', 'SinkronTaklim']);
    assert.ok(supreme.properti.get('FOLDER_FOTO_ID') && supreme.properti.get('FOLDER_CADANGAN_ID'));
    assert.equal(supreme.properti.get('FOLDER_BUKTI_ID') ?? null, null);
    assert.equal(supreme.properti.get('FOLDER_PUBLIK_ID') ?? null, null);
    assert.equal(supreme.properti.get('ADMIN_PASSWORD_SEMENTARA') ?? null, null);
    assert.deepEqual(supreme.pemicu.map((p) => p.fungsi).sort(), ['tugasHarian', 'tugasLimaMenit']);
    assert.ok(supreme.properti.get('RAHASIA_ANTAR_SERVER').length >= 32);
  });

  test('setup berulang tidak mengubah rahasia, dan proyek putra tidak bisa dijadikan Supreme', () => {
    const { supreme, putra } = siapkan();
    const rahasia = supreme.properti.get('RAHASIA_ANTAR_SERVER');
    const spreadsheet = supreme.properti.get('SPREADSHEET_ID');
    supreme.ctx.setupSupreme();
    assert.equal(supreme.properti.get('RAHASIA_ANTAR_SERVER'), rahasia);
    assert.equal(supreme.properti.get('SPREADSHEET_ID'), spreadsheet);
    assert.equal(supreme.pemicu.length, 2);
    assert.throws(() => putra.ctx.setupSupreme(), /sudah disiapkan untuk unit putra/);
    // Putra dan putri tidak membuat rahasia sendiri: nilainya disalin dari Supreme.
    const baru = buatServer('Putra');
    assert.equal(baru.properti.get('RAHASIA_ANTAR_SERVER') ?? null, null);
  });

  test('server Supreme hanya melayani rute miliknya', () => {
    const { supreme, putra, putri, mudir, masuk } = siapkan();
    const t = masuk(supreme, mudir);
    for (const aksi of ['induk', 'landing', 'dasbor', 'tokenSupreme', 'pelanggaranKonfirmasi']) {
      assert.equal(supreme.panggil(t, aksi, {}).code, 'TIDAK_DIKENAL', aksi);
    }
    assert.equal(supreme.panggil(t, 'sesiSaya').success, true);
    // tokenSupreme hanya ada di putra.
    assert.equal(putri.panggil(putri.admin(), 'tokenSupreme').code, 'TIDAK_DIKENAL');
    assert.equal(putra.panggil(putra.admin(), 'tokenSupreme').success, true);
    assert.equal(supreme.api({ action: 'ping' }).data.unit, 'supreme');
  });

  test('pemicu lima menit dan harian berjalan di Supreme tanpa menyentuh data tagihan atau rangkuman', () => {
    const { supreme } = siapkan();
    supreme.ctx.tugasLimaMenit();
    supreme.ctx.tugasHarian();
    supreme.ctx.tugasBulanan();
    assert.deepEqual(supreme.log.filter((x) => /^ERROR/.test(x)), []);
  });
});

describe('Masuk di Supreme', () => {
  test('Mudir dan Ustadz Taklim masuk, ganti password, dan mendapat portalnya', () => {
    const { supreme, mudir, taklim } = siapkan();
    const r = supreme.masuk(mudir.username, mudir.password);
    assert.equal(r.success, true);
    assert.deepEqual(biasa(r.data.profil.peran), ['mudir']);
    assert.equal(r.data.profil.unit, 'supreme');
    assert.equal(r.data.profil.wajibGanti, true);
    // Sebelum ganti password, rute lain ditolak.
    assert.equal(supreme.panggil(r.data.token, 'profilSaya').code, 'GANTI_PASSWORD');
    const token = supreme.aktifkan(mudir);
    assert.equal(supreme.harus(token, 'sesiSaya').wajibGanti, false);
    assert.equal(supreme.harus(token, 'profilSaya').nama, 'Haji Mudir Utama');

    const t2 = supreme.aktifkan(taklim);
    assert.deepEqual(biasa(supreme.harus(t2, 'sesiSaya').peran), ['ustadz_taklim']);
  });

  test('peran di luar Mudir dan Taklim tidak bisa masuk ke Supreme, dan Mudir tidak bisa masuk ke putra', () => {
    const { supreme, putra } = siapkan();
    for (const peran of ['admin', 'musyrif', 'ustadz_tahfizh']) {
      const a = supreme.akunLangsung([peran], 'Tamu ' + peran);
      const r = supreme.masuk(a.username, a.password);
      assert.equal(r.code, 'NONAKTIF', peran);
    }
    const m = putra.akunLangsung(['mudir'], 'Mudir Salah Tempat');
    assert.equal(putra.masuk(m.username, m.password).code, 'NONAKTIF');
  });

  test('token dari server lain ditolak walau rahasia sesinya sama', () => {
    const { supreme, putra } = siapkan();
    supreme.properti.set('TOKEN_SECRET', putra.properti.get('TOKEN_SECRET'));
    const tokenPutra = putra.admin();
    assert.equal(supreme.panggil(tokenPutra, 'sesiSaya').code, 'AUTH');
    assert.equal(putra.panggil(tokenPutra, 'sesiSaya').success, true);
  });

  test('aktivasi lewat OTP WhatsApp bekerja di Supreme dan memakai nama pondok dari putra', () => {
    const { supreme, putra, mudir } = siapkan();
    putra.harus(putra.admin(), 'identitasSimpan', { nama_pondok: 'LPTQ Contoh Sentosa' });
    supreme.ctx.samakanNamaPondok();
    assert.equal(supreme.jalankan('dbReset_(); namaPondok_()'), 'LPTQ Contoh Sentosa');
    // Pengaturan WhatsApp Supreme diatur Admin Putra lewat token delegasi.
    const d = putra.harus(putra.admin(), 'tokenSupreme').token;
    supreme.harus(d, 'waSimpan', { token: 'token-rahasia-fonnte-123', aktif: true, otp: true, info: true, alamatWeb: 'https://lptq.github.io/web' });
    supreme.ctx.menitSekarang_ = () => 10 * 60;
    const publik = (action, data) => supreme.api({ action, data, reqId: reqId() });
    assert.equal(publik('otpMinta', { username: mudir.username }).success, true);
    const kirim = supreme.wa.permintaan.filter((p) => p.url.endsWith('/send'));
    assert.equal(kirim.length, 1);
    assert.match(kirim[0].isi.message, /LPTQ Contoh Sentosa/);
    const kode = /(\d{6})/.exec(kirim[0].isi.message)[1];
    const tiket = publik('otpCek', { username: mudir.username, kode });
    assert.equal(tiket.success, true);
    const hasil = publik('otpSimpan', { tiket: tiket.data.tiket, baru: 'passwordbaru1' });
    assert.equal(hasil.success, true);
    assert.deepEqual(biasa(hasil.data.profil.peran), ['mudir']);
    assert.equal(supreme.masuk(mudir.username, 'passwordbaru1').success, true);
  });

  test('profil dan foto pegawai Supreme bekerja tanpa data santri', () => {
    const { supreme, taklim } = siapkan();
    const t = supreme.aktifkan(taklim);
    const profil = supreme.harus(t, 'profilSaya');
    assert.deepEqual([profil.halaqah, profil.kelas, profil.asrama].map(biasa), [[], [], []]);
    const sesi = supreme.harus(t, 'sesiSaya');
    const r = supreme.harus(t, 'fotoSimpan', { jenis: 'pegawai', id: sesi.pegawai.id, foto: jpeg(600, 800, 20 * 1024), kecil: jpeg(96, 128, 4 * 1024) });
    const ambil = supreme.harus(t, 'fotoAmbil', { daftar: [r.fotoId] });
    assert.match(ambil.foto[r.fotoId], /^data:image\/jpeg;base64,/);
    // Foto orang lain tidak bisa diambil.
    assert.equal(supreme.panggil(t, 'fotoSimpan', { jenis: 'santri', id: 'x', foto: '', kecil: '' }).code, 'DITOLAK');
  });
});

describe('Kanal antar server', () => {
  test('server memanggil server lain dan menerima balasannya', () => {
    const { supreme, putra, putri } = siapkan();
    const dariSupreme = biasa(supreme.jalankan("panggilLayanan_('putra', 'ping', { gema: 'halo' })"));
    assert.equal(dariSupreme.unit, 'putra');
    assert.equal(dariSupreme.dari, 'supreme');
    assert.equal(dariSupreme.gema, 'halo');
    assert.equal(biasa(putra.jalankan("panggilLayanan_('supreme', 'ping', {})")).unit, 'supreme');
    assert.equal(biasa(putri.jalankan("panggilLayanan_('putra', 'ping', {})")).dari, 'putri');
    assert.throws(() => supreme.jalankan("panggilLayanan_('supreme', 'ping', {})"), /Tujuan layanan tidak sah/);
  });

  test('permintaan bertanda tangan sah diterima; nonce yang sama ditolak pada pemakaian kedua', () => {
    const { putra, rahasia } = siapkan();
    const p = layanan(rahasia, { dari: 'supreme', ke: 'putra', isi: { gema: 'uji' } });
    const r = putra.api(p);
    assert.equal(r.success, true);
    assert.equal(r.data.gema, 'uji');
    const ulang = putra.api(p);
    assert.equal(ulang.success, false);
    assert.equal(ulang.code, 'DITOLAK');
    // Nonce yang sama dari asal lain tidak bentrok, tetapi tetap butuh tanda tangannya sendiri.
    assert.equal(putra.api(layanan(rahasia, { dari: 'putri', ke: 'putra', nonce: p.data.nonce })).success, true);
  });

  test('tanpa tanda tangan, tanda salah, atau isi diubah: ditolak dengan pesan yang sama', () => {
    const { putra, rahasia } = siapkan();
    const pesan = new Set();
    const tolak = (body) => {
      const r = putra.api(body);
      assert.equal(r.success, false);
      assert.equal(r.code, 'DITOLAK');
      pesan.add(r.message);
    };
    tolak({ action: 'layanan', data: {} });
    tolak({ action: 'layanan' });
    tolak({ action: 'layanan', data: { dari: 'supreme', aksi: 'ping', waktu: SEKARANG(), nonce: 'a'.repeat(32), isi: '{}', tanda: '0'.repeat(64) } });
    const sah = layanan(rahasia, { dari: 'supreme', ke: 'putra', isi: { gema: 'asli' } });
    tolak({ ...sah, data: { ...sah.data, isi: JSON.stringify({ gema: 'diubah' }) } });
    tolak({ ...sah, data: { ...sah.data, aksi: 'pingg' } });
    tolak({ ...sah, data: { ...sah.data, dari: 'putri' } });
    tolak({ ...sah, data: { ...sah.data, waktu: sah.data.waktu + 1 } });
    tolak({ ...sah, data: { ...sah.data, nonce: 'b'.repeat(32) } });
    // Rahasia lain.
    tolak(layanan('rahasia-lain-yang-panjang-sekali-0123456789', { dari: 'supreme', ke: 'putra' }));
    // Asal sama dengan tujuan, atau asal tidak dikenal.
    tolak(layanan(rahasia, { dari: 'putra', ke: 'putra' }));
    tolak(layanan(rahasia, { dari: 'orangluar', ke: 'putra' }));
    // Bentuk salah: nonce pendek, tanda bukan heks, isi bukan teks.
    tolak(layanan(rahasia, { dari: 'supreme', ke: 'putra', nonce: 'pendek' }));
    tolak({ ...sah, data: { ...sah.data, tanda: 'zz' } });
    tolak({ ...sah, data: { ...sah.data, isi: { gema: 'objek' } } });
    assert.equal(pesan.size, 1, 'semua penolakan memakai pesan yang sama');
    // Tanda tangan yang sah tetap berlaku sesudah semua percobaan itu.
    assert.equal(putra.api(sah).success, true);
  });

  test('permintaan untuk satu server tidak bisa dipakai di server lain', () => {
    const { putra, putri, rahasia } = siapkan();
    const untukPutri = layanan(rahasia, { dari: 'supreme', ke: 'putri' });
    assert.equal(putra.api(untukPutri).code, 'DITOLAK');
    assert.equal(putri.api(untukPutri).success, true);
  });

  test('permintaan kedaluwarsa atau berasal dari jam yang jauh berbeda ditolak', () => {
    const { putra, rahasia } = siapkan();
    for (const geser of [-400, 400]) {
      const r = putra.api(layanan(rahasia, { dari: 'supreme', ke: 'putra', waktu: SEKARANG() + geser }));
      assert.equal(r.code, 'KEDALUWARSA', String(geser));
    }
    assert.equal(putra.api(layanan(rahasia, { dari: 'supreme', ke: 'putra', waktu: SEKARANG() - 200 })).success, true);
  });

  test('tindakan di luar daftar ditolak walau tanda tangannya sah', () => {
    const { putra, rahasia } = siapkan();
    for (const aksi of ['masuk', 'induk', 'hapusSemua', 'constructor', '__proto__']) {
      const r = putra.api(layanan(rahasia, { dari: 'supreme', ke: 'putra', aksi }));
      assert.equal(r.success, false, aksi);
      assert.ok(['TIDAK_DIKENAL', 'DITOLAK'].includes(r.code), aksi + ' ' + r.code);
    }
  });

  test('rute layanan tidak bisa dipanggil lewat batch atau dengan token pengguna', () => {
    const { putra, rahasia } = siapkan();
    const a = putra.admin();
    const sah = layanan(rahasia, { dari: 'supreme', ke: 'putra' });
    const r = putra.panggil(a, 'batch', { panggilan: [{ action: 'layanan', data: sah.data }] });
    assert.equal(r.data.layanan.code, 'DITOLAK');
    // Token Admin tidak menggantikan tanda tangan.
    assert.equal(putra.api({ action: 'layanan', token: a, data: { dari: 'supreme', aksi: 'ping' } }).code, 'DITOLAK');
  });

  test('server yang belum diberi rahasia menolak semua panggilan kanal', () => {
    const { rahasia } = siapkan();
    const kosong = buatServer('Putri');
    const r = kosong.api(layanan(rahasia, { dari: 'supreme', ke: 'putri' }));
    assert.equal(r.success, false);
    assert.equal(r.code, 'KANAL');
    kosong.properti.set('RAHASIA_ANTAR_SERVER', 'pendek');
    assert.equal(kosong.api(layanan('pendek', { dari: 'supreme', ke: 'putri' })).code, 'KANAL');
  });

  test('gangguan jaringan dan alamat salah dilaporkan tanpa menjatuhkan server pemanggil', () => {
    const { supreme, putra } = siapkan();
    putra.antar.putus.add(ALAMAT_SERVER.supreme);
    supreme.antar.putus.add(ALAMAT_SERVER.putra);
    const galat = (kode) => { try { supreme.jalankan(kode); } catch (e) { return e; } return null; };
    const e1 = galat("panggilLayanan_('putra', 'ping', {})");
    assert.equal(e1.kode, 'ANTAR_SERVER');
    assert.equal(e1.bisaDiulang, true);
    assert.equal(e1.message, 'Unit Putra tidak terjangkau.');

    supreme.antar.putus.clear();
    supreme.antar.halamanGalat.add(ALAMAT_SERVER.putra);
    assert.equal(galat("panggilLayanan_('putra', 'ping', {})").message, 'Unit Putra tidak terjangkau.');
    supreme.antar.halamanGalat.clear();

    supreme.properti.set('URL_SERVER_PUTRA', 'http://salah.example/exec');
    assert.equal(galat("panggilLayanan_('putra', 'ping', {})").kode, 'KANAL');
    supreme.properti.delete('URL_SERVER_PUTRI');
    assert.match(galat("panggilLayanan_('putri', 'ping', {})").message, /Unit Putri belum diisi/);
  });

  test('balasan penolakan dari server tujuan diteruskan sebagai galat antar server', () => {
    const { supreme, putra } = siapkan();
    putra.properti.set('RAHASIA_ANTAR_SERVER', 'x'.repeat(40));
    let e = null;
    try { supreme.jalankan("panggilLayanan_('putra', 'ping', {})"); } catch (x) { e = x; }
    assert.equal(e.kode, 'ANTAR_SERVER');
    assert.match(e.message, /^Unit Putra: /);
  });

  test('panggilan paralel: satu server mati tidak menggagalkan yang lain', () => {
    const { supreme } = siapkan();
    const semua = biasa(supreme.jalankan("panggilLayananBanyak_([{ ke: 'putra', aksi: 'ping', isi: {} }, { ke: 'putri', aksi: 'ping', isi: {} }])"));
    assert.deepEqual(semua.map((x) => x.ok), [true, true]);
    assert.deepEqual(semua.map((x) => x.data.unit), ['putra', 'putri']);
    supreme.antar.putus.add(ALAMAT_SERVER.putri);
    // fetchAll sungguhan melempar galat untuk semuanya bila satu alamat tak terjangkau; kode lalu mencoba satu per satu.
    const rusak = biasa(supreme.jalankan("panggilLayananBanyak_([{ ke: 'putra', aksi: 'ping', isi: {} }, { ke: 'putri', aksi: 'ping', isi: {} }])"));
    assert.deepEqual(rusak.map((x) => x.ok), [true, false]);
    assert.equal(rusak[1].galat, 'Unit Putri tidak terjangkau.');
  });

  test('panggilan keluar dilakukan di luar lock', () => {
    const { supreme, mudir, masuk } = siapkan();
    const t = masuk(supreme, mudir);
    supreme.harus(t, 'sambunganCek');
    assert.ok(supreme.antar.permintaan.length >= 2);
    assert.ok(supreme.antar.permintaan.every((p) => p.dalamKunci === false));
  });
});

describe('Status sambungan', () => {
  test('Mudir melihat status hubungan ke putra dan putri', () => {
    const { supreme, mudir, masuk } = siapkan();
    const t = masuk(supreme, mudir);
    const r = supreme.harus(t, 'sambunganCek');
    assert.equal(r.putra.ok, true);
    assert.equal(r.putri.ok, true);
    assert.ok(r.putra.selisihDetik <= 2);
    supreme.antar.putus.add(ALAMAT_SERVER.putri);
    const g = supreme.harus(t, 'sambunganCek');
    assert.equal(g.putra.ok, true);
    assert.equal(g.putri.ok, false);
    assert.equal(g.putri.pesan, 'Unit Putri tidak terjangkau.');
  });

  test('hanya Mudir dan Admin yang boleh memeriksa; Taklim dan tanpa login tidak', () => {
    const { supreme, putra, taklim, masuk } = siapkan();
    assert.equal(supreme.panggil(masuk(supreme, taklim), 'sambunganCek').code, 'DITOLAK');
    assert.equal(supreme.panggil('', 'sambunganCek').code, 'AUTH');
    assert.equal(putra.panggil(putra.admin(), 'sambunganCek').success, true);
  });
});

describe('Token delegasi Admin Putra', () => {
  test('Admin Putra memperoleh token yang diterima Supreme untuk rute bertanda delegasi', () => {
    const { putra, supreme } = siapkan();
    const r = putra.harus(putra.admin(), 'tokenSupreme');
    assert.match(r.token, /^d\.[A-Za-z0-9_-]+\.[0-9a-f]{64}$/);
    assert.equal(r.berlaku, 900);
    const cek = supreme.harus(r.token, 'sambunganCek');
    assert.equal(cek.putra.ok, true);
    const wa = supreme.harus(r.token, 'waAtur');
    assert.equal(wa.aktif, false);
    // Tulis lewat delegasi tercatat atas nama Admin Putra.
    supreme.harus(r.token, 'waSimpan', { token: 'token-rahasia-fonnte-123', aktif: true, otp: true, info: true, alamatWeb: 'https://lptq.github.io/web' });
    const audit = biasa(supreme.jalankan('dbReset_(); dbSemua_("LogAudit")'));
    const adminId = putra.jalankan('dbReset_(); dbSemua_("Akun")[0].id');
    assert.ok(audit.some((x) => x.aksi === 'atur_wa' && x.akun_id === 'putra:' + adminId));
  });

  test('token delegasi hanya berlaku untuk rute yang secara tegas mengizinkannya', () => {
    const { putra, supreme } = siapkan();
    const d = putra.harus(putra.admin(), 'tokenSupreme').token;
    for (const aksi of ['sesiSaya', 'profilSaya', 'keluar', 'gantiPassword', 'alamatSimpan', 'fotoAmbil', 'fotoSimpan']) {
      assert.equal(supreme.panggil(d, aksi, {}).code, 'DITOLAK', aksi);
    }
    // Di dalam batch pun sama.
    const b = supreme.panggil(d, 'batch', { panggilan: [{ action: 'sesiSaya' }, { action: 'waLog' }] });
    assert.equal(b.data.sesiSaya.code, 'DITOLAK');
    assert.equal(b.data.waLog.success, true);
  });

  test('token delegasi tidak berlaku di putra, putri, atau setelah berubah atau kedaluwarsa', () => {
    const { putra, putri, supreme } = siapkan();
    const d = putra.harus(putra.admin(), 'tokenSupreme').token;
    assert.equal(putra.panggil(d, 'sambunganCek').code, 'AUTH');
    assert.equal(putri.panggil(d, 'sambunganCek').code, 'AUTH');
    const [awal, isi, tanda] = d.split('.');
    // Isi diubah (akun lain), tanda lama.
    const palsu = JSON.parse(Buffer.from(isi, 'base64url').toString());
    palsu.a = 'orang-lain-1234';
    assert.equal(supreme.panggil([awal, Buffer.from(JSON.stringify(palsu)).toString('base64url'), tanda].join('.'), 'sambunganCek').code, 'AUTH');
    // Tanda salah satu huruf.
    assert.equal(supreme.panggil([awal, isi, tanda.slice(0, -1) + (tanda.endsWith('0') ? '1' : '0')].join('.'), 'sambunganCek').code, 'AUTH');
    // Kedaluwarsa setelah 15 menit.
    const asli = supreme.ctx.detikSekarang_;
    supreme.ctx.detikSekarang_ = () => asli() + 901;
    assert.equal(supreme.panggil(d, 'sambunganCek').code, 'AUTH');
    supreme.ctx.detikSekarang_ = asli;
    assert.equal(supreme.panggil(d, 'sambunganCek').success, true);
  });

  test('token delegasi buatan pihak lain atau berumur terlalu panjang ditolak', () => {
    const { supreme, rahasia } = siapkan();
    const buat = (rahasiaPakai, bagian) => {
      const isi = Buffer.from(JSON.stringify({ dari: 'putra', ke: 'supreme', a: 'admin123456', t: SEKARANG(), x: SEKARANG() + 600, ...bagian })).toString('base64url');
      return 'd.' + isi + '.' + crypto.createHmac('sha256', rahasiaPakai).update('delegasi.' + isi).digest('hex');
    };
    assert.equal(supreme.panggil(buat(rahasia, {}), 'sambunganCek').success, true);
    assert.equal(supreme.panggil(buat('rahasia-lain-yang-panjang-sekali-0123456789', {}), 'sambunganCek').code, 'AUTH');
    assert.equal(supreme.panggil(buat(rahasia, { x: SEKARANG() + 90000 }), 'sambunganCek').code, 'AUTH');
    assert.equal(supreme.panggil(buat(rahasia, { dari: 'putri' }), 'sambunganCek').code, 'AUTH');
    assert.equal(supreme.panggil(buat(rahasia, { ke: 'putra' }), 'sambunganCek').code, 'AUTH');
    assert.equal(supreme.panggil(buat(rahasia, { a: '../../x' }), 'sambunganCek').code, 'AUTH');
    assert.equal(supreme.panggil(buat(rahasia, { t: SEKARANG() + 500, x: SEKARANG() + 900 }), 'sambunganCek').code, 'AUTH');
  });

  test('hanya Admin yang bisa meminta token delegasi, dan hanya bila kanal sudah disiapkan', () => {
    const { putra } = siapkan();
    assert.equal(putra.panggil('', 'tokenSupreme').code, 'AUTH');
    const wali = putra.santri({ nama: 'Anak Uji', nis: '901', wali_nama: 'Wali Uji', wali_no_wa: '081200000777' });
    const tw = putra.aktifkan(wali.akunBaru);
    assert.equal(putra.panggil(tw, 'tokenSupreme').code, 'DITOLAK');
    putra.properti.delete('RAHASIA_ANTAR_SERVER');
    assert.equal(putra.panggil(putra.admin(), 'tokenSupreme').code, 'KANAL');
  });

  test('token sesi biasa Mudir tidak bisa dipakai sebagai delegasi, dan sebaliknya', () => {
    const { supreme, mudir, masuk, putra } = siapkan();
    const t = masuk(supreme, mudir);
    assert.equal(supreme.panggil(t, 'waAtur').code, 'DITOLAK');
    const d = putra.harus(putra.admin(), 'tokenSupreme').token;
    assert.equal(supreme.panggil(d.replace(/^d\./, ''), 'sambunganCek').code, 'AUTH');
  });
});
