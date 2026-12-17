'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { buatLingkungan } = require('../tools/sim/gas-mock');

const siap = (unit = 'Putra') => { const e = buatLingkungan(); e.ctx['setup' + unit](); return e; };
/** Nilai dari vm berbeda realm; ubah ke objek biasa sebelum dibandingkan. */
const biasa = (x) => JSON.parse(JSON.stringify(x));
const reqId = () => 'uji-' + Math.random().toString(36).slice(2, 12) + '-0001';

/** Rute contoh hanya untuk menguji perilaku router (tidak ada di aplikasi). */
function pasangRuteUji(e) {
  e.jalankan(`
    var HITUNG_UJI = 0;
    var asliRute = rute_;
    rute_ = function () {
      return Object.assign(asliRute(), {
        rahasia: { fn: function (k) { return { akun: k.sesi.akunId }; }, akses: ['admin'] },
        siapaSaja: { fn: function () { return 'ok'; }, akses: 'masuk' },
        simpanUji: { fn: function (k, d) { HITUNG_UJI++; return { n: HITUNG_UJI, akun: k.sesi.akunId }; }, akses: 'masuk', tulis: true },
        gagalUji: { fn: function () { HITUNG_UJI++; throw new Error('rahasia internal xyz'); }, akses: 'publik', tulis: true }
      });
    };
    bacaSesi_ = function (t) {
      var peta = { tokenAdmin: { akunId: 'a1', peran: ['admin'] }, tokenWali: { akunId: 'w1', peran: ['wali'] } };
      return Object.prototype.hasOwnProperty.call(peta, t) ? peta[t] : null;
    };
  `);
}

describe('Setup', () => {
  test('membuat semua sheet, folder, rahasia, dan pengaturan awal', () => {
    const e = siap();
    const skema = biasa(e.jalankan('SKEMA'));
    const nama = e.ss().getSheets().map((s) => s.getName());
    assert.deepEqual([...nama].sort(), Object.keys(skema).sort());
    for (const s of e.ss().getSheets()) {
      const kepala = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0];
      assert.equal(kepala[0], 'id');
      assert.equal(kepala.at(-1), 'dihapus_pada');
      assert.equal(s.beku, 1);
      assert.equal(s.format.get('2:1'), '@', 'kolom berformat teks');
      assert.equal(s.format.get('1000:' + kepala.length), '@');
    }
    assert.equal(e.properti.get('UNIT'), 'putra');
    for (const k of ['SPREADSHEET_ID', 'FOLDER_UTAMA_ID', 'FOLDER_FOTO_ID', 'FOLDER_BUKTI_ID', 'FOLDER_PUBLIK_ID', 'FOLDER_CADANGAN_ID']) assert.ok(e.properti.get(k), k);
    assert.ok(e.properti.get('TOKEN_SECRET').length >= 60);
    assert.ok(e.properti.get('PEPPER').length >= 60);
    assert.notEqual(e.properti.get('TOKEN_SECRET'), e.properti.get('PEPPER'));
    assert.equal(e.jalankan('dbReset_(); dbSemua_("Pengaturan").length'), 22);
    assert.ok(!e.log.join('\n').includes(e.properti.get('PEPPER')), 'rahasia tidak dicetak');
    assert.ok(!e.log.join('\n').includes(e.properti.get('TOKEN_SECRET')));
  });

  test('aman dijalankan ulang tanpa mengganti rahasia atau menghapus data', () => {
    const e = siap();
    const sebelum = new Map(e.properti);
    const jumlahBerkas = e.berkas.size;
    e.jalankan(`dalamLock_(function(){ dbTambah_('Asrama', [{ nama: 'Al-Fatih' }], 'uji'); dbUbah_('Pengaturan', (function(){ var o={}; o[dbSemua_('Pengaturan')[0].id]={nilai:'Nama Baru'}; return o; })(), 'uji'); })`);
    e.ctx.setupPutra();
    assert.deepEqual([...e.properti], [...sebelum]);
    assert.equal(e.berkas.size, jumlahBerkas);
    assert.equal(e.jalankan('dbReset_(); dbSemua_("Asrama").length'), 1);
    assert.equal(e.jalankan('dbReset_(); dbSemua_("Pengaturan").length'), 22);
    assert.equal(e.jalankan('dbReset_(); dbSemua_("Pengaturan")[0].nilai'), 'Nama Baru');
  });

  test('menambah kolom yang kurang di ujung kanan tanpa menggeser data', () => {
    const e = siap();
    e.jalankan(`dalamLock_(function(){ dbTambah_('Asrama', [{ nama: 'Al-Fatih' }], 'uji'); })`);
    const s = e.ss().getSheetByName('Asrama');
    const akhir = s.getLastColumn();
    s.sel.delete('1:' + akhir); // seolah-olah kolom terakhir belum ada
    s.sel.delete('2:' + akhir);
    assert.throws(() => e.jalankan('dbReset_(); dbSemua_("Asrama")'), /setup/);
    e.ctx.setupPutra();
    assert.equal(s.nilai(1, akhir), 'dihapus_pada');
    assert.equal(e.jalankan('dbReset_(); dbSemua_("Asrama")[0].nama'), 'Al-Fatih');
  });

  test('menolak menyiapkan unit berbeda pada proyek yang sama', () => {
    const e = siap('Putra');
    assert.throws(() => e.ctx.setupPutri(), /unit putra/);
    assert.equal(e.properti.get('UNIT'), 'putra');
  });

  test('tidak membuat database baru diam-diam bila database lama tidak bisa dibuka', () => {
    const e = siap();
    e.berkas.delete(e.properti.get('SPREADSHEET_ID'));
    const jumlah = e.berkas.size;
    assert.throws(() => e.ctx.setupPutra(), /tidak ditemukan/);
    assert.equal(e.berkas.size, jumlah);
  });

  test('dua unit terpisah', () => {
    const a = siap('Putra'); const b = siap('Putri');
    assert.equal(a.api({ action: 'ping' }).data.unit, 'putra');
    assert.equal(b.api({ action: 'ping' }).data.unit, 'putri');
  });
});

describe('Database', () => {
  const tambah = (e, nama, daftar) => biasa(e.jalankan(`dbReset_(); dalamLock_(function(){ return dbTambah_(${JSON.stringify(nama)}, ${JSON.stringify(daftar)}, 'uji'); })`));
  const semua = (e, nama) => biasa(e.jalankan(`dbReset_(); dbSemua_(${JSON.stringify(nama)})`));

  test('teks berbahaya tidak pernah menjadi formula, termasuk setelah baris lain diubah', () => {
    const e = siap();
    const jahat = ['=HYPERLINK("x")', '+62812', '-1+1', '@SUM(A1)', "'kutip", '\t=1'];
    const hasil = tambah(e, 'Asrama', jahat.map((nama) => ({ nama })));
    assert.deepEqual(semua(e, 'Asrama').map((x) => x.nama), jahat);
    // Ubah baris pertama dan terakhir sehingga seluruh blok ditulis ulang.
    e.jalankan(`dbReset_(); dalamLock_(function(){ var p = {}; p['${hasil[0].id}'] = { nama: '=2+2' }; p['${hasil.at(-1).id}'] = { nama: 'aman' }; dbUbah_('Asrama', p, 'uji'); })`);
    assert.deepEqual(semua(e, 'Asrama').map((x) => x.nama), ['=2+2', ...jahat.slice(1, -1), 'aman']);
    assert.equal(e.ss().getSheetByName('Asrama').formula.length, 0);
  });

  test('nomor, tanggal, angka, dan ya/tidak terbaca sesuai tipe', () => {
    const e = siap();
    tambah(e, 'Wali', [{ nama: 'Uji', no_wa: '081200000000' }]);
    tambah(e, 'Santri', [{ nama: 'Uji', nis: '0007', tgl_lahir: '2015-01-02', total_juz: 3 }]);
    tambah(e, 'Pelanggaran', [{ terkirim_wali: false }, { terkirim_wali: true }]);
    assert.equal(semua(e, 'Wali')[0].no_wa, '081200000000');
    const s = semua(e, 'Santri')[0];
    assert.deepEqual([s.nis, s.tgl_lahir, s.total_juz], ['0007', '2015-01-02', 3]);
    assert.deepEqual(semua(e, 'Pelanggaran').map((x) => x.terkirim_wali), [false, true]);
  });

  test('sel tanggal yang diketik manual tidak rusak saat blok ditulis ulang', () => {
    const e = siap();
    const [a, b, c] = tambah(e, 'Santri', [{ nama: 'A' }, { nama: 'B' }, { nama: 'C' }]);
    const s = e.ss().getSheetByName('Santri');
    const kol = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0].indexOf('tgl_lahir') + 1;
    s.sel.set('3:' + kol, e.jalankan('new Date("2015-03-04T00:00:00+07:00")'));
    e.jalankan(`dbReset_(); dalamLock_(function(){ var p={}; p['${a.id}']={nama:'A2'}; p['${c.id}']={nama:'C2'}; dbUbah_('Santri', p, 'uji'); })`);
    assert.equal(semua(e, 'Santri').find((x) => x.id === b.id).tgl_lahir, '2015-03-04T00:00:00+07:00');
  });

  test('menulis lebih dari 1000 baris dengan satu kali tulis dan tetap berformat teks', () => {
    const e = siap();
    const banyak = Array.from({ length: 1500 }, (_, i) => ({ nama: String(i).padStart(6, '0') }));
    e.hitung.tulis = 0;
    tambah(e, 'Asrama', banyak);
    assert.equal(e.hitung.tulis, 1);
    const hasil = semua(e, 'Asrama');
    assert.equal(hasil.length, 1500);
    assert.equal(hasil[1499].nama, '001499');
  });

  test('satu sheet dibaca sekali per eksekusi', () => {
    const e = siap();
    tambah(e, 'Asrama', [{ nama: 'A' }]);
    e.jalankan('dbReset_()'); e.hitung.baca = 0;
    e.jalankan('dbSemua_("Asrama"); dbSemua_("Asrama"); dbCari_("Asrama","x")');
    assert.equal(e.hitung.baca, 1);
  });

  test('hapus lunak menyembunyikan data tanpa membuangnya', () => {
    const e = siap();
    const [a] = tambah(e, 'Asrama', [{ nama: 'A' }, { nama: 'B' }]);
    e.jalankan(`dbReset_(); dalamLock_(function(){ dbHapusLunak_('Asrama', ['${a.id}'], 'uji'); })`);
    assert.deepEqual(semua(e, 'Asrama').map((x) => x.nama), ['B']);
    assert.equal(e.jalankan(`dbReset_(); dbSemua_('Asrama', { termasukDihapus: true }).length`), 2);
    assert.equal(e.jalankan(`dbCari_('Asrama', '${a.id}')`), null);
    assert.equal(e.jalankan(`dbCari_('Asrama', '__proto__')`), null);
  });

  test('menolak kolom tak dikenal dan perubahan id', () => {
    const e = siap();
    const [a] = tambah(e, 'Asrama', [{ nama: 'A' }]);
    assert.throws(() => tambah(e, 'Asrama', [{ salah: 1 }]), /tidak ada/);
    assert.throws(() => e.jalankan(`dbReset_(); dbUbah_('Asrama', { '${a.id}': { id: 'lain' } }, 'uji')`), /tidak boleh/);
    assert.throws(() => e.jalankan(`dbReset_(); dbUbah_('Asrama', { 'tidakada': { nama: 'x' } }, 'uji')`), /tidak ditemukan/);
  });
});

describe('Cache', () => {
  test('nilai besar dipecah lalu disatukan kembali', () => {
    const e = siap();
    const besar = { t: 'ا'.repeat(100000) };
    e.ctx.besar = besar;
    e.jalankan('cacheSimpan_("b", besar, 60)');
    assert.equal(e.jalankan('cacheAmbil_("b").t.length'), 100000);
    e.cache.delete('b#1');
    assert.equal(e.jalankan('cacheAmbil_("b")'), null);
  });
});

describe('API', () => {
  test('ping mengembalikan unit dan waktu WIB', () => {
    const r = siap().api({ action: 'ping' });
    assert.equal(r.success, true);
    assert.match(r.data.waktu, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/);
    assert.equal(typeof r.ms, 'number');
  });

  test('server yang belum disiapkan memberi pesan jelas', () => {
    const e = buatLingkungan();
    for (const action of ['ping', 'konfigPublik']) {
      const r = e.api({ action });
      assert.equal(r.success, false);
      assert.equal(r.code, 'BELUM_SETUP', action);
    }
  });

  test('konfigurasi publik hanya memuat daftar putih dan tautan https', () => {
    const e = siap();
    e.jalankan(`dbReset_(); dalamLock_(function(){
      dbTambah_('Pengaturan', [{ kunci: 'token_rahasia', nilai: 'JANGAN' }], 'uji');
      var o = {}; dbSemua_('Pengaturan').forEach(function (b) {
        if (b.kunci === 'ikon_url') o[b.id] = { nilai: 'javascript:alert(1)' };
        if (b.kunci === 'favicon_url') o[b.id] = { nilai: 'https://contoh.invalid/f.png' };
      });
      dbUbah_('Pengaturan', o, 'uji'); naikkanVersi_('pengaturan'); })`);
    const r = e.api({ action: 'konfigPublik' });
    assert.deepEqual(Object.keys(r.data).sort(), ['favicon_url', 'ikon_url', 'nama_pondok', 'unit']);
    assert.equal(r.data.ikon_url, '');
    assert.equal(r.data.favicon_url, 'https://contoh.invalid/f.png');
    assert.ok(!JSON.stringify(r).includes('JANGAN'));
  });

  test('konfigurasi publik dilayani dari cache', () => {
    const e = siap();
    e.api({ action: 'konfigPublik' });
    e.hitung.baca = 0;
    e.api({ action: 'konfigPublik' });
    assert.equal(e.hitung.baca, 0);
  });

  test('permintaan rusak dan tindakan tak dikenal ditolak', () => {
    const e = siap();
    for (const body of ['', '{', '[]', 'null', '{"data":1}', 'x'.repeat(4 * 1024 * 1024)]) assert.equal(e.api(body).code, 'TIDAK_VALID');
    for (const action of ['tidakAda', '__proto__', 'constructor', 'toString', 'setupPutra', 'dbSemua_']) {
      assert.equal(e.api({ action }).code, 'TIDAK_DIKENAL', action);
    }
  });

  test('hak akses diperiksa di server', () => {
    const e = siap(); pasangRuteUji(e);
    assert.equal(e.api({ action: 'rahasia' }).code, 'AUTH');
    assert.equal(e.api({ action: 'rahasia', token: 'palsu' }).code, 'AUTH');
    assert.equal(e.api({ action: 'rahasia', token: 'tokenWali', data: { peran: ['admin'] } }).code, 'DITOLAK');
    assert.equal(e.api({ action: 'rahasia', token: 'tokenAdmin' }).data.akun, 'a1');
    assert.equal(e.api({ action: 'siapaSaja', token: 'tokenWali' }).data, 'ok');
  });

  test('rute tulis wajib reqId yang sah', () => {
    const e = siap(); pasangRuteUji(e);
    for (const id of [undefined, '', 'pendek', 'ada spasi di sini', 'x'.repeat(65)]) {
      assert.equal(e.api({ action: 'simpanUji', token: 'tokenWali', reqId: id }).code, 'TIDAK_VALID', String(id));
    }
    assert.equal(e.jalankan('HITUNG_UJI'), 0);
  });

  test('permintaan ulang tidak menyimpan dua kali dan tidak bocor antar akun', () => {
    const e = siap(); pasangRuteUji(e);
    const id = reqId();
    const a = e.api({ action: 'simpanUji', token: 'tokenWali', reqId: id });
    const b = e.api({ action: 'simpanUji', token: 'tokenWali', reqId: id });
    assert.deepEqual(a.data, b.data);
    assert.equal(e.jalankan('HITUNG_UJI'), 1);
    const c = e.api({ action: 'simpanUji', token: 'tokenAdmin', reqId: id });
    assert.equal(c.data.akun, 'a1');
    assert.equal(e.jalankan('HITUNG_UJI'), 2);
  });

  test('server sibuk: balasan boleh diulang dan tidak ada yang tersimpan', () => {
    const e = siap(); pasangRuteUji(e);
    e.kunci.sibuk = true;
    const r = e.api({ action: 'simpanUji', token: 'tokenWali', reqId: reqId() });
    assert.deepEqual([r.code, r.retryable], ['SIBUK', true]);
    assert.equal(e.jalankan('HITUNG_UJI'), 0);
  });

  test('kesalahan internal tidak bocor ke browser, tidak di-cache, dan lock dilepas', () => {
    const e = siap(); pasangRuteUji(e);
    const id = reqId();
    const r = e.api({ action: 'gagalUji', reqId: id });
    assert.equal(r.code, 'SERVER');
    assert.ok(!JSON.stringify(r).includes('xyz'));
    assert.ok(e.log.some((x) => x.includes('rahasia internal xyz')));
    e.api({ action: 'gagalUji', reqId: id });
    assert.equal(e.jalankan('HITUNG_UJI'), 2);
    assert.equal(e.kunci.dipegang, false);
  });

  test('batch hanya menjalankan rute baca yang diizinkan', () => {
    const e = siap(); pasangRuteUji(e);
    const panggilan = ['ping', 'konfigPublik', 'rahasia', 'simpanUji', 'batch', 'tidakAda'].map((action) => ({ action }));
    const r = e.api({ action: 'batch', token: 'tokenWali', data: { panggilan } }).data;
    assert.equal(r.ping.success, true);
    assert.equal(r.konfigPublik.success, true);
    assert.equal(r.rahasia.code, 'DITOLAK');
    for (const k of ['simpanUji', 'batch', 'tidakAda']) assert.equal(r[k].success, false, k);
    assert.equal(e.jalankan('HITUNG_UJI'), 0);
    const banyak = Array.from({ length: 30 }, (_, i) => ({ action: 'x' + i }));
    assert.equal(Object.keys(e.api({ action: 'batch', data: { panggilan: banyak } }).data).length, 8);
  });

  test('GET tidak mengembalikan data', () => {
    const e = siap();
    const r = JSON.parse(e.ctx.doGet().getContent());
    assert.deepEqual(Object.keys(r.data), ['app']);
  });
});
