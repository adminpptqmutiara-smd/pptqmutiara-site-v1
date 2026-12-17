'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { buatLingkungan } = require('../tools/sim/gas-mock');
const { buatServer, dataContoh, jpeg, reqId } = require('./lib/bantu');

const biasa = (x) => JSON.parse(JSON.stringify(x));
/** Salinan isi seluruh sheet, untuk memastikan tidak ada yang berubah. */
const potret = (s) => JSON.stringify(s.ss().getSheets().filter((l) => l.getName() !== 'LogAudit').map((l) => [l.getName(), [...l.sel]]));
const nama = (daftar) => daftar.map((x) => x.nama);
const baris = (s, sheet) => biasa(s.jalankan(`dbReset_(); dbSemua_(${JSON.stringify(sheet)}, { termasukDihapus: true })`));

describe('Kripto', () => {
  const e = buatLingkungan();
  const heks = (kode, isi) => { Object.assign(e.ctx, isi); return e.jalankan(kode); };
  const contoh = ['', 'a', 'password', 'ﷺ rahasia 😀 ñ', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'x'.repeat(65), 'p'.repeat(300)];

  test('HMAC-SHA256 sama persis dengan pustaka Node', () => {
    for (const k of contoh) for (const t of contoh) {
      assert.equal(heks('heks_(hmac_(k, t))', { k, t }), crypto.createHmac('sha256', k).update(t).digest('hex'), `${k.length}/${t.length}`);
    }
  });

  test('PBKDF2 sama persis dengan pustaka Node', () => {
    for (const putaran of [1, 2, 3, 500, 20000]) {
      for (const [k, g] of [['password', 'salt'], ['ﷺ😀', 'g'.repeat(80)], ['k'.repeat(100), '']]) {
        assert.equal(heks('heks_(pbkdf2_(utf8_(k), utf8_(g), n))', { k, g, n: putaran }),
          crypto.pbkdf2Sync(k, g, putaran, 32, 'sha256').toString('hex'));
      }
    }
  });
});

describe('Admin pertama', () => {
  test('dibuat saat setup; password hanya ada di Script Properties', () => {
    const s = buatServer();
    const sandi = s.sementara();
    assert.match(sandi, /^[a-z2-9]{10}$/);
    assert.ok(!s.log.join('\n').includes(sandi), 'tidak dicetak ke log');
    assert.ok(!potret(s).includes(sandi), 'tidak tersimpan di Sheet');
    s.ctx.setupPutra();
    assert.equal(s.sementara(), sandi, 'setup ulang tidak mengganti');
    assert.equal(baris(s, 'Akun').length, 1);
  });

  test('password sementara dihapus setelah diganti, dan bisa dibuat ulang dari editor', () => {
    const s = buatServer();
    const token = s.admin();
    assert.equal(s.properti.has('ADMIN_PASSWORD_SEMENTARA'), false);
    s.ctx.resetPasswordAdmin();
    assert.equal(s.panggil(token, 'induk').code, 'AUTH', 'sesi lama keluar');
    assert.equal(s.masuk('admin', 'admin-rahasia').code, 'SALAH');
    assert.equal(s.masuk('admin', s.sementara()).data.profil.wajibGanti, true);
  });
});

describe('Login', () => {
  test('pesan sama untuk username tak dikenal dan password salah', () => {
    const s = buatServer(); s.admin();
    const a = s.masuk('admin', 'salah'); const b = s.masuk('tidak.ada', 'salah');
    assert.deepEqual([a.message, a.code], [b.message, b.code]);
    assert.equal(a.message, 'Username atau password salah.');
    assert.equal(s.masuk('', '').code, 'SALAH');
    assert.equal(s.masuk('admin', 'x'.repeat(500)).code, 'SALAH');
  });

  test('username tidak peka huruf besar dan spasi tepi', () => {
    const s = buatServer(); s.admin();
    assert.equal(s.masuk('  ADMIN ', 'admin-rahasia').success, true);
  });

  for (const [judul, username] of [['akun terdaftar', 'admin'], ['username tak dikenal', 'siapa.saja']]) {
    test(`lima kali gagal mengunci 15 menit (${judul})`, () => {
      const s = buatServer(); s.admin();
      for (let i = 0; i < 4; i++) assert.equal(s.masuk(username, 'salah' + i).code, 'SALAH', 'percobaan ' + (i + 1));
      assert.equal(s.masuk(username, 'salah').code, 'TERKUNCI');
      assert.equal(s.masuk(username, 'admin-rahasia').code, 'TERKUNCI', 'password benar pun ditolak');
    });
  }

  test('kunci berakhir setelah waktunya, dan hitungan gagal kembali nol setelah berhasil', () => {
    const s = buatServer(); s.admin();
    for (let i = 0; i < 5; i++) s.masuk('admin', 'salah');
    s.jalankan(`dbReset_(); dalamLock_(function(){ var p = {}; p[dbSemua_('Akun')[0].id] = { kunci_sampai: waktuTeks_(new Date(Date.now() - 1000)) }; dbUbah_('Akun', p, 'uji'); })`);
    assert.equal(s.masuk('admin', 'admin-rahasia').success, true);
    for (let i = 0; i < 4; i++) s.masuk('admin', 'salah');
    assert.equal(s.masuk('admin', 'admin-rahasia').success, true);
    assert.equal(baris(s, 'Akun')[0].gagal_login, 0);
  });

  test('sisa waktu kunci berkurang sama untuk akun terdaftar dan username tak dikenal', () => {
    const s = buatServer(); s.admin();
    for (const u of ['admin', 'siapa.saja']) for (let i = 0; i < 5; i++) s.masuk(u, 'salah');
    // Tiga menit kemudian (jam di dalam tiruan server dimajukan).
    s.jalankan('Date.now = (function (n) { return function () { return n() + 180000; }; })(Date.now.bind(Date))');
    const a = s.masuk('admin', 'salah'); const b = s.masuk('siapa.saja', 'salah');
    assert.equal(a.code, 'TERKUNCI');
    assert.deepEqual([b.code, b.message], [a.code, a.message]);
    assert.match(b.message, /12 menit/);
  });

  test('login tidak bisa diselipkan di dalam batch', () => {
    const s = buatServer(); s.admin();
    const r = s.panggil('', 'batch', { panggilan: [{ action: 'masuk', data: { username: 'admin', password: 'admin-rahasia' } }] });
    assert.equal(r.data.masuk.code, 'DITOLAK');
    assert.ok(!JSON.stringify(r).includes('token'));
  });

  test('password tidak tersimpan atau tercatat dalam bentuk asli', () => {
    const s = buatServer(); const d = dataContoh(s);
    s.aktifkan(d.akunHasan, 'sandi-hasan-77'); s.masuk(d.akunHasan.username, 'percobaan-salah-88');
    const semua = potret(s) + JSON.stringify(baris(s, 'LogAudit')) + s.log.join('\n');
    for (const rahasia of ['sandi-hasan-77', 'percobaan-salah-88', 'admin-rahasia', d.akunHasan.password, d.akunImam.password]) {
      assert.ok(!semua.includes(rahasia), rahasia);
    }
    const akun = baris(s, 'Akun');
    assert.ok(akun.every((a) => /^v1\$20000\$[0-9a-f]{64}$/.test(a.hash) && a.salt.length === 32));
    assert.equal(new Set(akun.map((a) => a.salt)).size, akun.length);
    const aksi = baris(s, 'LogAudit').map((x) => x.aksi);
    for (const a of ['masuk', 'login_gagal', 'ganti_password', 'buat_akun']) assert.ok(aksi.includes(a), a);
  });

  test('server tidak pernah mengirim hash atau salt', () => {
    const s = buatServer(); const d = dataContoh(s);
    const akun = baris(s, 'Akun');
    const balasan = JSON.stringify([s.panggil(s.admin(), 'akunDaftar'), s.panggil(s.admin(), 'induk'), s.masuk('admin', 'admin-rahasia')]);
    for (const a of akun) { assert.ok(!balasan.includes(a.hash)); assert.ok(!balasan.includes(a.salt)); }
    assert.ok(d.akunHasan);
  });
});

describe('Ganti password', () => {
  test('password sementara membatasi akses sampai diganti', () => {
    const s = buatServer(); const d = dataContoh(s);
    const t = s.masuk(d.akunHasan.username, d.akunHasan.password).data.token;
    for (const [aksi, isi] of [['santriProfil', { id: d.ahmad }], ['fotoAmbil', { daftar: [] }], ['fotoSimpan', {}]]) {
      assert.equal(s.panggil(t, aksi, isi).code, 'GANTI_PASSWORD', aksi);
    }
    assert.equal(s.panggil(t, 'sesiSaya').success, true);
    const baru = s.harus(t, 'gantiPassword', { baru: 'baru-123' });
    assert.equal(baru.pertama, true);
    assert.equal(s.panggil(t, 'sesiSaya').code, 'AUTH', 'token lama tidak berlaku');
    assert.equal(s.panggil(baru.token, 'santriProfil', { id: d.ahmad }).success, true);
  });

  test('aturan password baru', () => {
    const s = buatServer(); const d = dataContoh(s);
    const t = s.masuk(d.akunHasan.username, d.akunHasan.password).data.token;
    for (const baru of ['', '12345', d.akunHasan.username, d.akunHasan.username.toUpperCase(), d.akunHasan.password, 'x'.repeat(101)]) {
      const r = s.panggil(t, 'gantiPassword', { baru });
      assert.deepEqual([r.success, r.isian], [false, 'baru'], baru);
    }
  });

  test('ganti berikutnya wajib password lama; salah 5 kali mengunci', () => {
    const s = buatServer(); s.admin();
    const t = s.masuk('admin', 'admin-rahasia').data.token;
    for (let i = 0; i < 4; i++) assert.equal(s.panggil(t, 'gantiPassword', { lama: 'salah', baru: 'lain-123' }).isian, 'lama');
    assert.equal(s.panggil(t, 'gantiPassword', { lama: 'salah', baru: 'lain-123' }).code, 'TERKUNCI');
    assert.equal(s.panggil(t, 'gantiPassword', { lama: 'admin-rahasia', baru: 'lain-123' }).code, 'TERKUNCI');
    assert.equal(s.masuk('admin', 'admin-rahasia').code, 'TERKUNCI');
  });

  test('perangkat lain keluar setelah password diganti', () => {
    const s = buatServer(); s.admin();
    const hp = s.masuk('admin', 'admin-rahasia').data.token;
    const laptop = s.masuk('admin', 'admin-rahasia').data.token;
    const baru = s.harus(laptop, 'gantiPassword', { lama: 'admin-rahasia', baru: 'lain-123' }).token;
    assert.equal(s.panggil(hp, 'induk').code, 'AUTH');
    assert.equal(s.panggil(baru, 'induk').success, true);
  });

  test('permintaan ulang ganti password mengembalikan hasil yang sama', () => {
    const s = buatServer(); const d = dataContoh(s);
    const t = s.masuk(d.akunHasan.username, d.akunHasan.password).data.token;
    const id = reqId();
    const a = s.panggil(t, 'gantiPassword', { baru: 'baru-123' }, { reqId: id });
    assert.equal(a.success, true);
    // Token lama sudah dicabut, jadi percobaan ulang diminta masuk lagi, bukan menyimpan dua kali.
    assert.equal(s.panggil(t, 'gantiPassword', { baru: 'baru-123' }, { reqId: id }).code, 'AUTH');
    assert.equal(s.masuk(d.akunHasan.username, 'baru-123').success, true);
  });
});

describe('Sesi', () => {
  const isiToken = (t) => JSON.parse(Buffer.from(t.split('.')[0], 'base64url').toString());
  const tokenLama = (s, t, detik) => { s.ctx.muatan = Object.assign(isiToken(t), { t: Math.floor(Date.now() / 1000) - detik }); return s.jalankan('buatToken_(muatan)'); };

  test('token yang diubah atau dipalsukan ditolak', () => {
    const s = buatServer(); const t = s.admin();
    const [isi, tanda] = t.split('.');
    const ubah = Buffer.from(JSON.stringify(Object.assign(isiToken(t), { t: 9999999999 }))).toString('base64url');
    for (const palsu of ['', 'x', ubah + '.' + tanda, isi + '.' + '0'.repeat(64), isi, t + 'a', 'a.b.c']) {
      assert.equal(s.panggil(palsu, 'induk').code, 'AUTH', palsu.slice(0, 20));
    }
    assert.equal(s.panggil(t, 'induk').success, true);
  });

  test('berakhir setelah 12 jam tidak aktif dan diperpanjang selama dipakai', () => {
    const s = buatServer(); const t = s.admin();
    assert.equal(s.panggil(tokenLama(s, t, 12 * 3600 + 5), 'induk').code, 'AUTH');
    const r = s.panggil(tokenLama(s, t, 11 * 3600), 'induk');
    assert.equal(r.success, true);
    assert.ok(r.token, 'token baru dikirim');
    assert.ok(Date.now() / 1000 - isiToken(r.token).t < 5);
    assert.equal(s.panggil(t, 'induk').token, undefined, 'token yang masih baru tidak diganti');
  });

  test('keluar hanya mencabut perangkat itu, termasuk token perpanjangannya', () => {
    const s = buatServer(); s.admin();
    const hp = s.masuk('admin', 'admin-rahasia').data.token;
    const laptop = s.masuk('admin', 'admin-rahasia').data.token;
    const hpBaru = s.panggil(tokenLama(s, hp, 3600), 'induk').token;
    s.harus(hp, 'keluar');
    assert.equal(s.panggil(hp, 'induk').code, 'AUTH');
    assert.equal(s.panggil(hpBaru, 'induk').code, 'AUTH');
    assert.equal(s.panggil(laptop, 'induk').success, true);
  });

  test('token unit putra ditolak unit putri', () => {
    const a = buatServer('Putra'); const b = buatServer('Putri');
    const t = a.admin(); b.admin();
    assert.equal(b.panggil(t, 'induk').code, 'AUTH');
    // Sekalipun rahasianya tidak sengaja disamakan, unit pada token tetap diperiksa.
    b.properti.set('TOKEN_SECRET', a.properti.get('TOKEN_SECRET'));
    assert.equal(b.panggil(t, 'induk').code, 'AUTH');
    assert.equal(b.masuk('admin', 'salah').code, 'SALAH');
  });

  test('reset password dan nonaktifkan akun langsung mengeluarkan pemiliknya', () => {
    const s = buatServer(); const d = dataContoh(s);
    let t = s.aktifkan(d.akunHasan);
    assert.equal(s.panggil(t, 'sesiSaya').success, true);
    const kartu = s.harus(s.admin(), 'akunReset', { id: d.akunHasan.id });
    assert.equal(s.panggil(t, 'sesiSaya').code, 'AUTH');
    assert.equal(s.masuk(kartu.username, 'rahasia123').code, 'SALAH');
    t = s.aktifkan(kartu, 'rahasia456');
    s.harus(s.admin(), 'akunStatus', { id: kartu.id, status: 'Nonaktif' });
    assert.equal(s.panggil(t, 'sesiSaya').code, 'AUTH');
    assert.equal(s.masuk(kartu.username, 'rahasia456').code, 'NONAKTIF');
    assert.equal(s.masuk(kartu.username, 'salah').code, 'SALAH', 'status tidak bocor tanpa password benar');
    s.harus(s.admin(), 'akunStatus', { id: kartu.id, status: 'Aktif' });
    assert.equal(s.panggil(t, 'sesiSaya').code, 'AUTH', 'token lama tidak hidup lagi');
    assert.equal(s.masuk(kartu.username, 'rahasia456').success, true);
  });

  test('Admin tidak bisa mereset atau menonaktifkan akunnya sendiri', () => {
    const s = buatServer(); const a = s.admin();
    const id = s.harus(a, 'akunDaftar')[0].id;
    assert.equal(s.panggil(a, 'akunReset', { id }).code, 'DITOLAK');
    assert.equal(s.panggil(a, 'akunStatus', { id, status: 'Nonaktif' }).code, 'DITOLAK');
  });

  test('santri lulus menutup akses wali hanya bila tidak ada anak aktif lain', () => {
    const s = buatServer(); const d = dataContoh(s);
    const t = s.aktifkan(d.akunHasan);
    const ubah = (id, status) => {
      const x = s.harus(s.admin(), 'induk').santri.find((y) => y.id === id);
      s.harus(s.admin(), 'santriSimpan', Object.assign({}, x, { status }));
    };
    ubah(d.ahmad, 'Lulus');
    assert.deepEqual(s.harus(t, 'sesiSaya').anak.map((x) => x.nama), ['Bilal Fauzi']);
    assert.equal(s.panggil(t, 'santriProfil', { id: d.ahmad }).code, 'DITOLAK');
    ubah(d.bilal, 'Keluar');
    assert.equal(s.panggil(t, 'sesiSaya').code, 'AUTH');
    assert.equal(s.masuk(d.akunHasan.username, 'rahasia123').code, 'NONAKTIF');
    ubah(d.bilal, 'Aktif');
    assert.equal(s.masuk(d.akunHasan.username, 'rahasia123').success, true);
  });

  test('pegawai nonaktif dan musyrif yang santrinya lulus kehilangan akses', () => {
    const s = buatServer(); const d = dataContoh(s);
    const t = s.aktifkan(d.akun_musyrif);
    const p = () => s.harus(s.admin(), 'induk').pegawai.find((x) => x.id === d.musyrif);
    s.harus(s.admin(), 'pegawaiSimpan', Object.assign(p(), { santri_id: d.daud }));
    assert.equal(s.panggil(t, 'sesiSaya').success, true);
    const daud = s.harus(s.admin(), 'induk').santri.find((x) => x.id === d.daud);
    s.harus(s.admin(), 'santriSimpan', Object.assign({}, daud, { status: 'Lulus' }));
    assert.equal(s.panggil(t, 'sesiSaya').code, 'AUTH');
    s.harus(s.admin(), 'pegawaiSimpan', Object.assign(p(), { santri_id: '' }));
    assert.equal(s.panggil(t, 'sesiSaya').success, true);
    s.harus(s.admin(), 'pegawaiSimpan', Object.assign(p(), { status: 'Nonaktif' }));
    assert.equal(s.panggil(t, 'sesiSaya').code, 'AUTH');
  });

  test('perubahan peran berlaku pada permintaan berikutnya', () => {
    const s = buatServer(); const d = dataContoh(s);
    const t = s.aktifkan(d.akun_tahfizh);
    assert.equal(s.panggil(t, 'santriBinaan', { tugas: 'tahfizh' }).success, true);
    const p = s.harus(s.admin(), 'induk').pegawai.find((x) => x.id === d.tahfizh);
    s.harus(s.admin(), 'pegawaiSimpan', Object.assign(p, { peran: ['musyrif'] }));
    assert.equal(s.panggil(t, 'santriBinaan', { tugas: 'tahfizh' }).code, 'DITOLAK');
    assert.deepEqual(s.harus(t, 'sesiSaya').peran, ['musyrif']);
    assert.equal(s.harus(s.admin(), 'induk').halaqah.find((h) => h.id === d.h1).ustadz_id, '', 'penugasan lama dilepas');
  });
});

describe('Permintaan yang bersamaan', () => {
  /** Tulis langsung ke sel, seperti permintaan lain yang selesai selagi permintaan ini mengantre. */
  const tulisSel = (s, sheet, id, kolom, nilai) => {
    const lembar = s.ss().getSheetByName(sheet);
    const data = lembar.getRange(1, 1, lembar.getLastRow(), lembar.getLastColumn()).getValues();
    const b = data.findIndex((x) => x[0] === id);
    lembar.getRange(b + 1, data[0].indexOf(kolom) + 1, 1, 1).setValues([[nilai]]);
  };

  test('perubahan yang masuk selagi mengantre kunci tidak tertimpa', () => {
    const s = buatServer(); const d = dataContoh(s);
    const t = s.aktifkan(d.akun_tahfizh);
    const saya = d.tahfizh;
    s.jalankan(`naikkanVersi_('akun')`); // sesi dibaca ulang dari Sheet sebelum kunci
    s.kunci.sebelum = () => tulisSel(s, 'Pegawai', saya, 'nama', 'Nama Dari Admin');
    s.harus(t, 'alamatSimpan', { alamat: 'Jalan Baru 1' });
    const p = baris(s, 'Pegawai').find((x) => x.id === saya);
    assert.deepEqual([p.nama, p.alamat], ['Nama Dari Admin', 'Jalan Baru 1']);
  });
});

describe('Hak akses data', () => {
  let s; let d; const t = {};
  const siapkan = () => {
    if (s) return;
    s = buatServer(); d = dataContoh(s);
    for (const k of ['tahfizh', 'musyrif']) t[k] = s.aktifkan(d['akun_' + k]);
    t.hasan = s.aktifkan(d.akunHasan); t.imam = s.aktifkan(d.akunImam);
  };

  const RUTE_ADMIN = ['induk', 'santriSimpan', 'waliSimpan', 'pegawaiSimpan', 'halaqahSimpan', 'asramaSimpan', 'indukSembunyikan', 'akunDaftar', 'akunReset', 'akunStatus',
    'akunKirimInfo', 'akunKartu', 'waAtur', 'waSimpan', 'waCek', 'waTes', 'waLog', 'waKirimUlang'];

  test('semua rute Admin menolak peran lain dan tidak mengubah data', () => {
    siapkan();
    const sebelum = potret(s);
    for (const [siapa, token] of Object.entries(t)) {
      for (const aksi of RUTE_ADMIN) {
        const r = s.panggil(token, aksi, { id: d.ahmad, jenis: 'santri', status: 'Nonaktif', nama: 'x', peran: ['admin'] });
        assert.equal(r.code, 'DITOLAK', siapa + ' ' + aksi);
      }
    }
    for (const aksi of RUTE_ADMIN) assert.equal(s.panggil(undefined, aksi).code, 'AUTH', aksi);
    assert.equal(potret(s), sebelum);
  });

  test('setiap rute selain daftar publik meminta sesi', () => {
    siapkan();
    const rute = biasa(s.jalankan('Object.keys(rute_()).filter(function (k) { return rute_()[k].akses === "publik"; })'));
    assert.deepEqual(rute.sort(), ['batch', 'gambarPublik', 'konfigPublik', 'landing', 'layanan', 'masuk', 'otpCek', 'otpMinta', 'otpSimpan', 'ping']);
    // 'layanan' terbuka tanpa sesi, tetapi hanya menerima permintaan bertanda tangan dari server lain (lihat supreme.test.js).
  });

  test('wali hanya melihat anaknya sendiri, walau ID di permintaan diganti', () => {
    siapkan();
    assert.equal(s.harus(t.hasan, 'santriProfil', { id: d.ahmad }).nama, 'Ahmad Fauzi');
    assert.equal(s.harus(t.hasan, 'santriProfil', { id: d.bilal }).halaqah, 'An-Nur');
    for (const id of [d.chairul, d.daud, 'tidak-ada', '', undefined, '__proto__', 'constructor']) {
      assert.equal(s.panggil(t.hasan, 'santriProfil', { id }).code, 'DITOLAK', String(id));
    }
    assert.deepEqual(s.harus(t.imam, 'sesiSaya').anak.map((x) => x.nama), ['Chairul Anwar']);
    assert.equal(s.panggil(t.hasan, 'santriBinaan', { tugas: 'tahfizh' }).code, 'DITOLAK');
    assert.equal(s.panggil(t.hasan, 'profilSaya').code, 'DITOLAK');
    assert.equal(s.panggil(t.hasan, 'alamatSimpan', { alamat: 'x' }).code, 'DITOLAK');
  });

  test('batch tidak membuka jalan ke data orang lain', () => {
    siapkan();
    const r = s.harus(t.hasan, 'batch', { panggilan: [{ action: 'santriProfil', data: { id: d.chairul } }, { action: 'induk' }] });
    assert.equal(r.santriProfil.code, 'DITOLAK');
    assert.equal(r.induk.code, 'DITOLAK');
  });

  test('ustadz tahfizh hanya halaqahnya dan musyrif hanya asramanya; unit tidak punya tugas Taklim', () => {
    siapkan();
    const binaan = (token, tugas) => s.panggil(token, 'santriBinaan', { tugas });
    assert.deepEqual(nama(binaan(t.tahfizh, 'tahfizh').data), ['Ahmad Fauzi', 'Chairul Anwar']);
    assert.deepEqual(nama(binaan(t.musyrif, 'asrama').data), ['Ahmad Fauzi', 'Daud Hakim']);
    for (const [siapa, tugas] of [['tahfizh', 'taklim'], ['tahfizh', 'asrama'], ['musyrif', 'tahfizh'], ['musyrif', 'taklim']]) {
      assert.equal(binaan(t[siapa], tugas).code, 'DITOLAK', siapa + ' ' + tugas);
    }
    assert.equal(binaan(t.tahfizh, 'semua').code, 'TIDAK_VALID');
    assert.equal(s.panggil(t.tahfizh, 'santriProfil', { id: d.bilal }).code, 'DITOLAK');
    assert.equal(s.panggil(t.musyrif, 'santriProfil', { id: d.chairul }).code, 'DITOLAK');
    assert.equal(s.panggil(t.tahfizh, 'santriProfil', { id: d.ahmad }).success, true);
  });

  test('peran Kabid sudah dihapus: tidak bisa diberikan, dan peran lama dicabut saat setup', () => {
    const s = buatServer(); const a = s.admin();
    const r = s.panggil(a, 'pegawaiSimpan', { nama: 'Kabid Baru', no_wa: '081300000070', status: 'Aktif', peran: ['kabid_akademik'], halaqah_ids: [], asrama_ids: [] });
    assert.equal(r.code, 'TIDAK_VALID');
    assert.equal(r.isian, 'peran');
    // Data lama dari sebelum tahap 9C: satu pegawai merangkap, satu hanya Kabid.
    const lama = JSON.parse(JSON.stringify(s.jalankan(`dalamLock_(function () {
      dbReset_();
      const a = dbTambah_('Pegawai', [{ nama: 'Rangkap Lama', jabatan: 'musyrif,kabid_kesantrian', no_wa: '081300000071', status: 'Aktif' }], 'uji')[0];
      const b = dbTambah_('Pegawai', [{ nama: 'Kabid Lama', jabatan: 'kabid_akademik', no_wa: '081300000072', status: 'Aktif' }], 'uji')[0];
      const ka = buatAkun_('rangkap.lama', ['musyrif', 'kabid_kesantrian'], a.id, 'Rangkap Lama', 'uji');
      const kb = buatAkun_('kabid.lama', ['kabid_akademik'], b.id, 'Kabid Lama', 'uji');
      selesaiUbah_(['akun', 'induk']);
      return { a: a.id, b: b.id, ka: ka, kb: kb };
    })`)));
    s.jalankan('dalamLock_(function () { dbReset_(); hapusPeranKabid_(); selesaiUbah_(["akun", "induk"]); })');
    const pegawai = JSON.parse(JSON.stringify(s.jalankan('dbReset_(); dbSemua_("Pegawai")')));
    const akun = JSON.parse(JSON.stringify(s.jalankan('dbReset_(); dbSemua_("Akun")')));
    assert.equal(pegawai.find((p) => p.id === lama.a).jabatan, 'musyrif');
    assert.equal(pegawai.find((p) => p.id === lama.b).jabatan, '');
    assert.equal(akun.find((x) => x.ref_id === lama.a).peran, 'musyrif');
    assert.equal(akun.find((x) => x.ref_id === lama.a).status, 'Aktif');
    assert.equal(akun.find((x) => x.ref_id === lama.b).status, 'Nonaktif');
    assert.equal(s.masuk(lama.kb.username, lama.kb.password).code, 'NONAKTIF');
    assert.ok(s.masuk(lama.ka.username, lama.ka.password).success);
    // Dijalankan ulang tidak mengubah apa pun.
    s.jalankan('dalamLock_(function () { dbReset_(); hapusPeranKabid_(); })');
    assert.equal(JSON.parse(JSON.stringify(s.jalankan('dbReset_(); dbSemua_("LogAudit")'))).filter((x) => x.aksi === 'hapus_peran_kabid').length, 1);
  });

  test('nomor WhatsApp wali hanya terlihat oleh Admin', () => {
    siapkan();
    const balasan = [];
    for (const [siapa, token] of Object.entries(t)) {
      balasan.push(s.panggil(token, 'sesiSaya'), s.panggil(token, 'santriProfil', { id: d.ahmad }),
        s.panggil(token, 'santriBinaan', { tugas: { taklim: 'taklim', musyrif: 'asrama' }[siapa] || 'tahfizh' }),
        s.panggil(token, 'profilSaya'));
    }
    const teks = JSON.stringify(balasan);
    for (const n of ['081200000001', '081200000002', '081200000003', 'Hasan Basri\",\"hubungan']) assert.ok(!teks.includes(n), n);
    assert.ok(JSON.stringify(s.harus(s.admin(), 'induk')).includes('081200000001'));
  });

  test('pegawai melihat biodatanya sendiri dan hanya bisa mengubah alamat', () => {
    siapkan();
    s.harus(t.tahfizh, 'alamatSimpan', { alamat: 'Jl. Contoh 1', nama: 'Diganti', peran: ['admin'], no_wa: '089999999999', id: d.musyrif });
    const p = s.harus(t.tahfizh, 'profilSaya');
    assert.deepEqual([p.alamat, p.nama, p.no_wa, p.halaqah], ['Jl. Contoh 1', 'Ust. Hamzah Ali', '081300000001', ['Al-Fatih']]);
    assert.equal(s.harus(t.musyrif, 'profilSaya').alamat, '');
    assert.deepEqual(s.harus(t.tahfizh, 'sesiSaya').peran, ['ustadz_tahfizh']);
  });
});

describe('Foto profil', () => {
  const foto = () => ({ foto: jpeg(600, 800, 500), kecil: jpeg(96, 128) });
  let s; let d; const t = {};
  const siapkan = () => {
    if (s) return;
    s = buatServer(); d = dataContoh(s);
    for (const k of ['tahfizh', 'musyrif']) t[k] = s.aktifkan(d['akun_' + k]);
    t.hasan = s.aktifkan(d.akunHasan); t.imam = s.aktifkan(d.akunImam);
  };
  const lihat = (token, id) => s.harus(token, 'fotoAmbil', { daftar: [id] }).foto[id];

  test('wali hanya mengunggah foto anaknya', () => {
    siapkan();
    d.fotoAhmad = s.harus(t.hasan, 'fotoSimpan', Object.assign({ jenis: 'santri', id: d.ahmad }, foto())).fotoId;
    const jumlah = s.berkas.size;
    for (const [token, jenis, id] of [[t.hasan, 'santri', d.chairul], [t.hasan, 'pegawai', d.tahfizh], [t.tahfizh, 'santri', d.ahmad], [t.tahfizh, 'pegawai', d.musyrif], [t.imam, 'santri', d.ahmad]]) {
      assert.equal(s.panggil(token, 'fotoSimpan', Object.assign({ jenis, id }, foto())).code, 'DITOLAK');
    }
    assert.equal(s.berkas.size, jumlah, 'tidak ada berkas yang dibuat');
    assert.equal(s.harus(t.hasan, 'sesiSaya').anak.find((x) => x.id === d.ahmad).fotoId, d.fotoAhmad);
  });

  test('hanya pemilik, wali, pengampu, dan Admin yang bisa melihat', () => {
    siapkan();
    for (const siapa of ['hasan', 'tahfizh', 'musyrif']) assert.match(lihat(t[siapa], d.fotoAhmad), /^data:image\/jpeg;base64,/, siapa);
    assert.ok(lihat(s.admin(), d.fotoAhmad));
    for (const siapa of ['imam']) {
      const r = s.harus(t[siapa], 'fotoAmbil', { daftar: [d.fotoAhmad] });
      assert.deepEqual([r.foto, r.ditolak], [{}, [d.fotoAhmad]], siapa);
    }
    const aneh = s.harus(t.hasan, 'fotoAmbil', { daftar: ['__proto__', 'constructor', 'x'] });
    assert.deepEqual(aneh.foto, {});
    assert.equal(s.panggil(undefined, 'fotoAmbil', { daftar: [d.fotoAhmad] }).code, 'AUTH');
    assert.ok(!JSON.stringify(s.harus(s.admin(), 'induk')).includes('file-'), 'ID berkas Drive tidak dikirim');
  });

  test('foto besar dan kecil dikirim terpisah, dari cache pada permintaan berikutnya', () => {
    siapkan();
    const kecil = lihat(t.hasan, d.fotoAhmad);
    const besar = s.harus(t.hasan, 'fotoAmbil', { daftar: [d.fotoAhmad], besar: true }).foto[d.fotoAhmad];
    assert.ok(besar.length > kecil.length);
    s.hitung.drive = 0;
    lihat(t.hasan, d.fotoAhmad);
    assert.equal(s.hitung.drive, 0);
  });

  test('menolak berkas yang bukan JPEG 3:4 berukuran benar', () => {
    siapkan();
    const jumlah = s.berkas.size;
    const png = Buffer.from('\x89PNG\r\n\x1a\n' + 'x'.repeat(100), 'latin1').toString('base64');
    for (const isi of [
      { foto: png }, { foto: jpeg(800, 600) }, { foto: jpeg(600, 801) }, { foto: '' }, { foto: 'bukan base64!' }, { foto: 'abc' },
      { foto: jpeg(600, 800, 160 * 1024) }, { kecil: jpeg(96, 128, 20 * 1024) }, { kecil: jpeg(600, 800) }, { kecil: undefined }
    ]) {
      const r = s.panggil(t.hasan, 'fotoSimpan', Object.assign({ jenis: 'santri', id: d.ahmad }, foto(), isi));
      assert.equal(r.success, false, JSON.stringify(Object.keys(isi)));
      assert.notEqual(r.code, 'DITOLAK');
    }
    assert.equal(s.berkas.size, jumlah);
    s.harus(t.hasan, 'fotoSimpan', { jenis: 'santri', id: d.bilal, foto: jpeg(600, 800, 140 * 1024), kecil: jpeg(96, 128, 10 * 1024) });
  });

  test('mengganti foto menyimpan berkas lama untuk arsip; permintaan ulang tidak membuat berkas ganda', () => {
    siapkan();
    const id = reqId();
    const isi = Object.assign({ jenis: 'santri', id: d.ahmad }, foto());
    const jumlah = s.berkas.size;
    const a = s.panggil(t.hasan, 'fotoSimpan', isi, { reqId: id });
    const b = s.panggil(t.hasan, 'fotoSimpan', isi, { reqId: id });
    assert.deepEqual(a.data, b.data);
    assert.equal(s.berkas.size, jumlah + 2);
    assert.equal([...s.berkas.values()].filter((f) => f.sampah).length, 0, 'berkas lama tidak dibuang sebelum diarsipkan');
    assert.equal(lihat(t.hasan, d.fotoAhmad), undefined, 'foto lama tidak bisa diambil lagi');
    d.fotoAhmad = a.data.fotoId;
    assert.ok(lihat(t.hasan, d.fotoAhmad));
    assert.equal(s.kunci.dipegang, false);
  });

  test('server sibuk saat menyimpan: berkas yang terlanjur dibuat dibuang', () => {
    siapkan();
    const sampah = [...s.berkas.values()].filter((f) => f.sampah).length;
    s.kunci.sibuk = true;
    const r = s.panggil(t.hasan, 'fotoSimpan', Object.assign({ jenis: 'santri', id: d.bilal }, foto()));
    s.kunci.sibuk = false;
    assert.deepEqual([r.code, r.retryable], ['SIBUK', true]);
    assert.equal([...s.berkas.values()].filter((f) => f.sampah).length, sampah + 2);
  });

  test('foto pegawai hanya untuk dirinya dan Admin', () => {
    siapkan();
    const id = s.harus(t.tahfizh, 'fotoSimpan', Object.assign({ jenis: 'pegawai', id: d.tahfizh }, foto())).fotoId;
    assert.ok(lihat(t.tahfizh, id));
    assert.ok(lihat(s.admin(), id));
    assert.equal(lihat(t.musyrif, id), undefined);
    assert.equal(lihat(t.hasan, id), undefined);
  });

  test('musyrif yang masih santri berbagi satu foto', () => {
    siapkan();
    const p = s.harus(s.admin(), 'induk').pegawai.find((x) => x.id === d.musyrif);
    s.harus(s.admin(), 'pegawaiSimpan', Object.assign(p, { santri_id: d.chairul }));
    const id = s.harus(t.musyrif, 'fotoSimpan', Object.assign({ jenis: 'pegawai', id: d.musyrif }, foto())).fotoId;
    const induk = s.harus(s.admin(), 'induk');
    assert.equal(induk.santri.find((x) => x.id === d.chairul).fotoId, id);
    assert.equal(induk.pegawai.find((x) => x.id === d.musyrif).fotoId, id);
    assert.equal(s.harus(t.musyrif, 'sesiSaya').fotoId, id);
    assert.ok(lihat(t.imam, id), 'wali santri itu ikut melihat');
  });
});

describe('Data induk', () => {
  test('username otomatis: gelar dibuang, dua kata pertama, angka bila kembar', () => {
    const s = buatServer(); const d = dataContoh(s);
    assert.equal(d.akunHasan.username, 'wali.ahmad');
    assert.equal(d.akun_tahfizh.username, 'hamzah.ali');
    assert.equal(s.pegawai({ nama: 'Ustadz Hamzah Ali, S.Pd.I', no_wa: '081300000010', peran: ['musyrif'] }).akunBaru.username, 'hamzah.ali2');
    assert.equal(s.santri({ nama: 'Ahmad Zaki', wali_nama: 'Umar', wali_no_wa: '081200000010' }).akunBaru.username, 'wali.ahmad2');
    assert.equal(s.pegawai({ nama: "Mu'adz", no_wa: '081300000011', peran: ['musyrif'] }).akunBaru.username, 'muadz');
    assert.equal(s.pegawai({ nama: 'محمد', no_wa: '081300000012', peran: ['musyrif'] }).akunBaru.username, 'akun');
  });

  test('kakak adik berbagi satu akun wali', () => {
    const s = buatServer(); const d = dataContoh(s);
    const induk = s.harus(s.admin(), 'induk');
    assert.equal(induk.wali.find((w) => w.id === d.waliHasan).santri_ids.length, 2);
    assert.equal(baris(s, 'Akun').filter((a) => a.peran === 'wali').length, 3);
    const r = s.panggil(s.admin(), 'santriSimpan', { nama: 'Adik', status: 'Aktif', wali_nama: 'Hasan', wali_hubungan: 'Ayah', wali_no_wa: '+62 812-0000-0001', kelas_ids: [] });
    assert.equal(r.isian, 'wali_no_wa');
    assert.match(r.message, /Hasan Basri/);
  });

  test('isian yang salah ditolak tanpa menyimpan apa pun', () => {
    const s = buatServer(); const d = dataContoh(s);
    const dasar = { nama: 'Baru', status: 'Aktif', wali_nama: 'W', wali_hubungan: 'Ibu', wali_no_wa: '081200000020', kelas_ids: [] };
    const sebelum = potret(s);
    for (const [ubah, isian] of [
      [{ nama: ' ' }, 'nama'], [{ nama: 'x'.repeat(101) }, 'nama'], [{ nama: { a: 1 } }, 'nama'], [{ status: 'Entah' }, 'status'], [{ nis: '001' }, 'nis'],
      [{ tgl_lahir: '2015-02-30' }, 'tgl_lahir'], [{ tgl_lahir: '15/02/2015' }, 'tgl_lahir'], [{ total_juz: 31 }, 'total_juz'], [{ total_juz: '1.5' }, 'total_juz'],
      [{ halaqah_id: 'tidak-ada' }, 'halaqah_id'], [{ asrama_id: d.h1 }, 'asrama_id'],
      [{ wali_nama: '' }, 'wali_nama'], [{ wali_no_wa: '123' }, 'wali_no_wa'], [{ wali_no_wa: '0812abc00000' }, 'wali_no_wa'], [{ wali_hubungan: 'Paman' }, 'wali_hubungan']
    ]) {
      const r = s.panggil(s.admin(), 'santriSimpan', Object.assign({}, dasar, ubah));
      assert.deepEqual([r.success, r.isian], [false, isian], JSON.stringify(ubah));
    }
    assert.equal(s.panggil(s.admin(), 'santriSimpan', Object.assign({}, dasar, { id: 'tidak-ada' })).code, 'TIDAK_ADA');
    for (const [aksi, isi, isian] of [
      ['pegawaiSimpan', { nama: 'P', status: 'Aktif', no_wa: '081300000030', peran: [] }, 'peran'],
      ['pegawaiSimpan', { nama: 'P', status: 'Aktif', no_wa: '081300000030', peran: ['wali', 'super'] }, 'peran'],
      ['pegawaiSimpan', { nama: 'P', status: 'Aktif', no_wa: '', peran: ['musyrif'] }, 'no_wa'],
      ['pegawaiSimpan', { nama: 'P', status: 'Aktif', no_wa: '081300000030', peran: ['musyrif'], asrama_ids: ['x'] }, 'asrama_ids'],
      ['halaqahSimpan', { nama: 'al-fatih' }, 'nama'],
      ['halaqahSimpan', { nama: 'Baru', ustadz_id: d.musyrif }, 'ustadz_id'],
      ['asramaSimpan', { nama: 'Baru', pembina_ids: [d.tahfizh] }, 'pembina_ids']
    ]) assert.equal(s.panggil(s.admin(), aksi, isi).isian, isian, aksi + ' ' + isian);
    assert.equal(potret(s), sebelum);
  });

  test('teks berbahaya disimpan apa adanya, tidak menjadi formula', () => {
    const s = buatServer(); s.admin();
    s.santri({ nama: '=IMPORTXML("x")', alamat: '+1\n<script>x</script>', wali_nama: '@wali', wali_no_wa: '081200000040' });
    const x = s.harus(s.admin(), 'induk').santri[0];
    assert.equal(x.nama, '=IMPORTXML("x")');
    assert.equal(x.alamat, '+1\n<script>x</script>');
    assert.equal(s.ss().getSheets().reduce((n, l) => n + l.formula.length, 0), 0);
  });

  test('permintaan ulang tidak menggandakan santri atau akun', () => {
    const s = buatServer(); const a = s.admin();
    const id = reqId();
    const isi = { nama: 'Sekali', status: 'Aktif', wali_nama: 'W', wali_hubungan: 'Ibu', wali_no_wa: '081200000050', kelas_ids: [] };
    const x = s.panggil(a, 'santriSimpan', isi, { reqId: id });
    const y = s.panggil(a, 'santriSimpan', isi, { reqId: id });
    assert.deepEqual(x.data, y.data);
    assert.equal(s.harus(a, 'induk').santri.length, 1);
    assert.equal(baris(s, 'Akun').length, 2);
  });

  test('Mudir hanya menerima WhatsApp sehingga tidak dibuatkan akun', () => {
    const s = buatServer(); s.admin();
    const r = s.pegawai({ nama: 'Mudir Pondok', no_wa: '081300000060', peran: ['mudir'] });
    assert.equal(r.akunBaru, null);
    assert.deepEqual(s.harus(s.admin(), 'induk').pegawai.find((p) => p.id === r.id).peran, ['mudir']);
    const x = s.harus(s.admin(), 'induk').pegawai.find((p) => p.id === r.id);
    assert.ok(s.harus(s.admin(), 'pegawaiSimpan', Object.assign(x, { peran: ['mudir', 'ustadz_tahfizh'] })).akunBaru);
  });

  test('Admin tidak bisa mencabut aksesnya sendiri', () => {
    const s = buatServer(); const a = s.admin();
    const saya = s.harus(a, 'induk').pegawai[0];
    for (const ubah of [{ peran: ['musyrif'] }, { status: 'Nonaktif' }]) {
      assert.equal(s.panggil(a, 'pegawaiSimpan', Object.assign({}, saya, { no_wa: '081300000070' }, ubah)).success, false);
    }
    assert.equal(s.panggil(a, 'indukSembunyikan', { jenis: 'pegawai', id: saya.id }).code, 'DITOLAK');
    s.harus(a, 'pegawaiSimpan', Object.assign({}, saya, { nama: 'Admin Baru', no_wa: '081300000070' }));
    assert.equal(s.harus(a, 'sesiSaya').nama, 'Admin Baru');
  });

  test('sembunyikan: ditolak selama masih dipakai, data tidak dihapus permanen', () => {
    const s = buatServer(); const d = dataContoh(s); const a = s.admin();
    for (const [jenis, id] of [['halaqah', d.h1], ['asrama', d.r1], ['wali', d.waliHasan]]) {
      assert.equal(s.panggil(a, 'indukSembunyikan', { jenis, id }).code, 'DIPAKAI', jenis);
    }
    assert.equal(s.panggil(a, 'indukSembunyikan', { jenis: 'akun', id: d.ahmad }).success, false);
    assert.equal(s.panggil(a, 'indukSembunyikan', { jenis: 'santri', id: d.h1 }).code, 'TIDAK_ADA');
    const t = s.aktifkan(d.akunYusuf);
    s.harus(a, 'indukSembunyikan', { jenis: 'santri', id: d.daud });
    assert.equal(s.panggil(t, 'sesiSaya').code, 'AUTH');
    assert.equal(s.harus(a, 'induk').santri.length, 3);
    assert.equal(baris(s, 'Santri').length, 4);
    const tt = s.aktifkan(d.akun_tahfizh);
    s.harus(a, 'indukSembunyikan', { jenis: 'pegawai', id: d.tahfizh });
    assert.equal(s.panggil(tt, 'sesiSaya').code, 'AUTH');
    assert.equal(s.harus(a, 'induk').halaqah.find((h) => h.id === d.h1).ustadz_id, '');
    assert.equal(s.harus(a, 'akunDaftar').find((x) => x.username === d.akun_tahfizh.username).status, 'Nonaktif');
  });

  test('menyimpan ulang santri tidak menggandakan tautan wali, dan tidak mengubah anggota kelas', () => {
    const s = buatServer(); const d = dataContoh(s); const a = s.admin();
    const x = s.harus(a, 'induk').santri.find((y) => y.id === d.ahmad);
    for (let i = 0; i < 3; i++) s.harus(a, 'santriSimpan', x);
    const aktif = (sheet) => baris(s, sheet).filter((b) => !b.dihapus_pada && b.santri_id === d.ahmad).length;
    assert.deepEqual([aktif('WaliSantri'), aktif('AnggotaKelas')], [1, 1]);
    // Kelas kitab dikelola di Supreme: kelas_ids dari formulir diabaikan, salinan di unit tidak berubah.
    s.harus(a, 'santriSimpan', Object.assign({}, x, { kelas_ids: [d.k1, d.k2] }));
    assert.equal(aktif('AnggotaKelas'), 1);
  });

  test('data induk dilayani dari cache dan diperbarui setelah ada perubahan', () => {
    const s = buatServer(); const d = dataContoh(s); const a = s.admin();
    s.harus(a, 'induk'); s.hitung.baca = 0;
    s.harus(a, 'induk');
    assert.equal(s.hitung.baca, 0);
    s.harus(a, 'halaqahSimpan', { id: d.h1, nama: 'Nama Baru' });
    assert.ok(s.harus(a, 'induk').halaqah.some((h) => h.nama === 'Nama Baru'));
  });

  test('ratusan santri tetap terbaca utuh', () => {
    const s = buatServer(); const a = s.admin();
    s.jalankan(`dbReset_(); dalamLock_(function(){
      var santri = [], wali = [], link = [];
      for (var i = 0; i < 600; i++) {
        santri.push({ id: 's' + i, nama: 'Santri ' + i, status: 'Aktif', alamat: 'Jalan panjang nomor ' + i });
        wali.push({ id: 'w' + i, nama: 'Wali ' + i, no_wa: '0812' + (10000000 + i) });
        link.push({ santri_id: 's' + i, wali_id: 'w' + i });
      }
      dbTambah_('Santri', santri, 'uji'); dbTambah_('Wali', wali, 'uji'); dbTambah_('WaliSantri', link, 'uji'); naikkanVersi_('induk');
    })`);
    s.hitung.baca = 0;
    const r = s.harus(a, 'induk');
    assert.equal(r.santri.length, 600);
    assert.equal(r.wali.length, 600);
    assert.ok(s.hitung.baca <= 12, 'tiap sheet dibaca sekali: ' + s.hitung.baca);
    s.hitung.baca = 0;
    assert.equal(s.harus(a, 'induk').santri.length, 600);
    assert.equal(s.hitung.baca, 0, 'hasil besar tetap muat di cache');
  });
});
