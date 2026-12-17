'use strict';
/** Syarat selesai tahap 2 dari sisi browser: isolasi wali, pemisahan peran, dan pemisahan unit. */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const P = require('./lib/peramban');
const { buatServer, jpeg } = require('./lib/bantu');
const { masuk, isiMasuk, tunggu, pergi, potret, periksaTampilan } = P;

let u; let sim; let s; let d;
const foto = {};
const SEMUA = ['akunHasan', 'akunImam', 'akun_tahfizh', 'akun_musyrif'];
const NAMA = ['Ahmad Fauzi', 'Bilal Fauzi', 'Chairul Anwar', 'Daud Hakim'];
before(async () => {
  u = await P.siapkan(); sim = u.sim;
  ({ s, d } = u.dataBaru(SEMUA));
  // Foto sungguhan (bisa digambar browser) dengan ukuran yang diminta server.
  const t = await u.buka('hp');
  const [besar, kecil] = await t.hal.evaluate(() => [[600, 800], [96, 128]].map(([w, h]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').fillRect(0, 0, w / 2, h);
    return c.toDataURL('image/jpeg', 0.8).split(',')[1];
  }));
  await t.tutup();
  for (const k of ['ahmad', 'chairul', 'daud', 'bilal']) {
    foto[k] = s.harus(s.admin(), 'fotoSimpan', { jenis: 'santri', id: d[k], foto: besar, kecil }).fotoId;
  }
});
after(async () => { await u?.selesai(); });

const api = (hal, action, data) => hal.evaluate(([a, x]) => window.App.api.baca(a, x), [action, data || {}]);
const tulis = (hal, action, data) => hal.evaluate(([a, x]) => window.App.api.tulis(a, x), [action, data]);
/** Semua yang tersimpan di perangkat dan tergambar di halaman. */
const jejak = (hal) => hal.evaluate(() => JSON.stringify(localStorage) + document.documentElement.innerHTML);

describe('Wali hanya melihat anaknya sendiri', () => {
  test('server menolak data santri lain, dan perangkat tidak menyimpan apa pun tentangnya', async () => {
    const t = await u.buka('hp');
    await masuk(t.hal, d.akunHasan);
    for (const menu of ['akun', 'beranda']) await pergi(t.hal, '#/wali/' + menu);
    await t.hal.locator('[data-aksi="pilih-anak"]:visible').click();
    assert.equal(await t.hal.locator('dialog [data-nilai]').count() || await t.hal.locator('dialog button .identitas').count(), 2);
    await t.hal.keyboard.press('Escape');

    assert.equal((await api(t.hal, 'santriProfil', { id: d.ahmad })).success, true);
    assert.equal((await api(t.hal, 'santriProfil', { id: d.chairul })).code, 'DITOLAK');
    const r = await api(t.hal, 'fotoAmbil', { daftar: [foto.ahmad, foto.chairul] });
    assert.deepEqual(Object.keys(r.data.foto), [foto.ahmad]);
    assert.deepEqual(r.data.ditolak, [foto.chairul]);
    for (const action of ['induk', 'akunDaftar', 'profilSaya']) assert.equal((await api(t.hal, action)).code, 'DITOLAK', action);
    assert.equal((await api(t.hal, 'santriBinaan', { tugas: 'tahfizh' })).code, 'DITOLAK');
    assert.equal((await tulis(t.hal, 'fotoSimpan', { jenis: 'santri', id: d.chairul, foto: jpeg(600, 800), kecil: jpeg(96, 128) })).code, 'DITOLAK');
    assert.equal((await tulis(t.hal, 'akunReset', { id: 'apa-saja' })).code, 'DITOLAK');
    assert.equal((await tulis(t.hal, 'santriSimpan', { id: d.ahmad, nama: 'Diubah Wali' })).code, 'DITOLAK');

    for (const alamat of ['#/admin/data-induk/santri/' + d.chairul, '#/admin/akun', '#/tahfizh/beranda']) {
      await t.hal.evaluate((a) => { location.hash = a; }, alamat);
      await tunggu(t.hal, 'wali', 'beranda');
    }
    const isi = await jejak(t.hal);
    for (const rahasia of ['Chairul', 'Daud', 'Imam Syafi', '0812000000', d.chairul, foto.chairul]) {
      assert.equal(isi.includes(rahasia), false, 'tidak boleh ada: ' + rahasia);
    }
    await t.tutup();
  });

  test('akun lain di perangkat yang sama tidak melihat sisa data', async () => {
    const t = await u.buka('hp');
    await masuk(t.hal, d.akunHasan);
    await pergi(t.hal, '#/wali/akun');
    await t.hal.locator('[data-foto-akun] img[data-foto]').waitFor();
    await t.hal.locator('.halaman:not([hidden]) [data-aksi="keluar"]').click();
    await t.hal.locator('dialog [data-ya]').click();
    await masuk(t.hal, d.akunImam);
    await pergi(t.hal, '#/wali/akun');
    await t.hal.locator('[data-biodata] .rincian').waitFor();
    const isi = await jejak(t.hal);
    for (const rahasia of ['Ahmad', 'Bilal', 'Hasan', d.ahmad, foto.ahmad]) assert.equal(isi.includes(rahasia), false, rahasia);
    await t.tutup();
  });
});

describe('Pemisahan peran ustadz dan musyrif', () => {
  for (const [kunci, portal, tugas, binaan, portalLain] of [
    ['akun_tahfizh', 'tahfizh', 'tahfizh', ['Ahmad Fauzi', 'Chairul Anwar'], ['taklim', 'musyrif', 'admin']],
    ['akun_musyrif', 'musyrif', 'asrama', ['Ahmad Fauzi', 'Daud Hakim'], ['tahfizh', 'taklim', 'admin']]
  ]) {
    test(portal + ' hanya melihat santri binaannya dan tidak bisa membuka portal lain', async () => {
      const t = await u.buka('hp');
      await masuk(t.hal, d[kunci]);
      await t.hal.locator('[data-binaan] .identitas-nama').first().waitFor();
      assert.deepEqual(await t.hal.locator('[data-binaan] .identitas-nama').allTextContents(), binaan);
      await t.hal.locator('[data-binaan] img[data-foto]').first().waitFor();
      await periksaTampilan(t.hal, 'beranda ' + portal);
      await potret(t.hal, 'hak-beranda-' + portal, true);
      await t.hal.locator('[data-aksi="lihat-santri"]').first().click();
      await t.hal.locator('dialog .rincian').waitFor();
      assert.doesNotMatch(await t.hal.locator('dialog').textContent(), /0812|Wali/);
      await t.hal.keyboard.press('Escape');

      for (const nama of NAMA) {
        const id = d[nama.split(' ')[0].toLowerCase()];
        const r = await api(t.hal, 'santriProfil', { id });
        assert.equal(r.success, binaan.includes(nama), portal + ' ' + nama);
        if (!r.success) assert.equal(r.code, 'DITOLAK');
        else assert.doesNotMatch(JSON.stringify(r.data), /0812|no_wa|wali/);
      }
      for (const lain of ['tahfizh', 'taklim', 'asrama'].filter((x) => x !== tugas)) {
        assert.equal((await api(t.hal, 'santriBinaan', { tugas: lain })).code, 'DITOLAK', lain);
      }
      for (const action of ['induk', 'akunDaftar']) assert.equal((await api(t.hal, action)).code, 'DITOLAK', action);
      assert.equal((await tulis(t.hal, 'fotoSimpan', { jenis: 'santri', id: d.ahmad, foto: jpeg(600, 800), kecil: jpeg(96, 128) })).code, 'DITOLAK');
      for (const p of portalLain) {
        await t.hal.evaluate((a) => { location.hash = a; }, `#/${p}/beranda`);
        await tunggu(t.hal, portal, 'beranda');
      }
      assert.doesNotMatch(await jejak(t.hal), /0812000000/);
      await t.tutup();
    });
  }

  test('perubahan penugasan langsung membatasi akses', async () => {
    const t = await u.buka('hp');
    await masuk(t.hal, d.akun_tahfizh);
    assert.equal((await api(t.hal, 'santriProfil', { id: d.bilal })).code, 'DITOLAK');
    s.harus(s.admin(), 'halaqahSimpan', { id: d.h1, nama: 'Al-Fatih' });
    assert.equal((await api(t.hal, 'santriProfil', { id: d.ahmad })).code, 'DITOLAK');
    s.harus(s.admin(), 'halaqahSimpan', { id: d.h1, nama: 'Al-Fatih', ustadz_id: d.tahfizh });
    await t.tutup();
  });
});

describe('Pemisahan Unit Putra dan Unit Putri', () => {
  let putri;
  before(() => { putri = buatServer('Putri'); sim.unit.putri = putri; });

  test('akun Putra tidak berlaku di Putri dan tokennya ditolak', async () => {
    const t = await u.buka('hp');
    await isiMasuk(t.hal, d.akunHasan, 'Putri');
    await t.hal.locator('[data-pesan]').getByText('Username atau password salah.').waitFor();
    await t.hal.reload();
    assert.equal(await t.hal.getByRole('radio', { name: 'Unit Putri' }).isChecked(), true, 'pilihan unit diingat');
    await masuk(t.hal, d.akunHasan, 'Putra');
    const token = await t.hal.evaluate(() => window.App.sesi.ambil().token);
    assert.equal(putri.panggil(token, 'sesiSaya').code, 'AUTH');
    const awal = sim.permintaan.length;
    await pergi(t.hal, '#/wali/akun');
    await t.hal.locator('[data-biodata] .rincian').waitFor();
    assert.ok(sim.permintaan.slice(awal).every((p) => p.unit === 'putra'), 'sesi Putra hanya berbicara dengan server Putra');
    await t.tutup();
  });

  test('Admin Putri melihat datanya sendiri, bukan data Putra', async () => {
    const t = await u.buka('desktop');
    await isiMasuk(t.hal, { username: 'admin', password: putri.sementara() }, 'Putri');
    await t.hal.locator('#baru').fill('sandi-putri-1');
    await t.hal.locator('#ulang').fill('sandi-putri-1');
    await t.hal.getByRole('button', { name: 'Simpan', exact: true }).click();
    await t.hal.waitForFunction(() => ['#/foto', '#/admin/dasbor'].includes(location.hash));
    await pergi(t.hal, '#/admin/data-induk/santri');
    await t.hal.getByText('Belum ada santri').waitFor();
    assert.match(await t.hal.locator('.halaman:not([hidden])').evaluate(() => document.body.textContent), /Unit Putri/);
    assert.doesNotMatch(await jejak(t.hal), /Fauzi|Chairul/);
    await t.tutup();
  });
});

describe('Isian berbahaya', () => {
  test('nama berisi markup tampil sebagai teks di semua layar tahap 2', async () => {
    const jahat = '<img src=x onerror="window.__xss=1">';
    const baru = s.santri({ nama: jahat, panggilan: '"><svg onload=window.__xss=1>', alamat: '=HYPERLINK("x")', wali_nama: jahat, wali_no_wa: '081200000066', halaqah_id: d.h1 });
    const a = await u.buka('desktop');
    await masuk(a.hal, d.admin);
    for (const alamat of ['santri', 'wali', 'santri/' + baru.id]) {
      await pergi(a.hal, '#/admin/data-induk/' + alamat);
      await a.hal.locator('.tabel tbody tr:visible, form.tata-form:visible').first().waitFor();
    }
    assert.equal(await a.hal.locator('#nama').inputValue(), jahat);
    await pergi(a.hal, '#/admin/akun');
    await a.hal.getByText(jahat).locator('visible=true').first().waitFor();
    const t = await u.buka('hp');
    await masuk(t.hal, d.akun_tahfizh);
    await t.hal.locator('[data-binaan]').getByText(jahat).click();
    await t.hal.locator('dialog .rincian').waitFor();
    for (const x of [a, t]) {
      assert.equal(await x.hal.evaluate(() => window.__xss), undefined);
      assert.equal(await x.hal.locator('img[src="x"], svg[onload]').count(), 0);
      assert.deepEqual(x.masalah, []);
    }
    await a.tutup(); await t.tutup();
  });
});
