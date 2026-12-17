'use strict';
/** Tahap 9A di browser: pilihan masuk ketiga, portal Mudir, dan token delegasi di api.js. */
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { siapkan, isiMasuk, masuk, periksaTampilan, LAYAR } = require('./lib/peramban');

let u;
before(async () => { u = await siapkan(); });
after(async () => { await u.selesai(); });

for (const layar of ['hp', 'desktop']) {
  describe('Masuk di layar ' + layar, () => {
    test('tiga pilihan unit, dengan keterangan untuk Supreme', async () => {
      const t = await u.buka(layar);
      await t.hal.getByRole('heading', { name: 'Masuk ke Portal' }).waitFor();
      const label = await t.hal.locator('.pilih-unit span').allTextContents();
      assert.deepEqual(label, ['Unit Putra', 'Unit Putri', 'Unit Supreme']);
      assert.equal(await t.hal.locator('[data-bantuan-unit]').isHidden(), true);
      await t.hal.getByText('Unit Supreme', { exact: true }).click();
      await t.hal.locator('[data-bantuan-unit]').waitFor();
      assert.match(await t.hal.locator('[data-bantuan-unit]').textContent(), /Mudir dan Ustadz atau Ustadzah Taklim/);
      await periksaTampilan(t.hal, 'masuk ' + layar);
      await t.hal.getByText('Unit Putra', { exact: true }).click();
      assert.equal(await t.hal.locator('[data-bantuan-unit]').isHidden(), true);
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('Mudir masuk ke Supreme, melihat status sambungan, dan membuka halaman akun', async () => {
      const { mudir } = u.supremeBaru();
      const t = await u.buka(layar);
      await masuk(t.hal, mudir, 'Supreme');
      assert.equal(await t.hal.evaluate(() => location.hash), '#/mudir/beranda');
      await t.hal.getByText('Sambungan ke unit').waitFor();
      await t.hal.locator('[data-sambungan]').getByText('Unit Putra').waitFor();
      await t.hal.locator('[data-sambungan]').getByText('Unit Putri').waitFor();
      assert.equal(await t.hal.locator('[data-sambungan] .badge').filter({ hasText: 'Tersambung' }).count(), 2);
      assert.match(await t.hal.locator('[data-identitas]:visible, [data-identitas-admin]:visible').first().textContent(), /Mudir · Unit Supreme/);
      await periksaTampilan(t.hal, 'beranda mudir ' + layar);
      // Halaman Akun memakai rute profil yang sama dengan portal lain.
      await t.hal.locator(layar === 'hp' ? '.nav-bawah a[href="#/mudir/akun"]' : 'aside a[href="#/mudir/akun"]').click();
      await t.hal.locator('.halaman:not([hidden])').getByText('Haji Mudir Utama').first().waitFor();
      assert.equal(await t.hal.locator('h1:visible').first().textContent(), 'Akun');
      await periksaTampilan(t.hal, 'akun mudir ' + layar);
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });
  });
}

describe('Supreme', () => {
  test('sambungan terputus ke Unit Putri tampil jelas, dan hanya server Supreme yang dihubungi sesi ini', async () => {
    const { s, mudir } = u.supremeBaru();
    s.antar.putus.add('https://script.google.com/macros/s/sim-putri/exec');
    const t = await u.buka('hp');
    const awal = u.sim.permintaan.length;
    await masuk(t.hal, mudir, 'Supreme');
    await t.hal.locator('[data-sambungan]').getByText('Unit Putri tidak terjangkau.').waitFor();
    await t.hal.locator('[data-sambungan] .badge').filter({ hasText: 'Terputus' }).waitFor();
    assert.ok(u.sim.permintaan.slice(awal).every((p) => p.unit === 'supreme' || p.action === 'konfigPublik'), 'sesi Mudir hanya berbicara dengan Supreme');
    await t.tutup();
  });

  test('akun Putra tidak berlaku di Supreme, dan akun Mudir tidak berlaku di Putra', async () => {
    const { d } = u.dataBaru(['akunHasan']);
    const { mudir } = u.supremeBaru();
    const t = await u.buka('hp');
    await isiMasuk(t.hal, d.admin, 'Supreme');
    await t.hal.locator('[data-pesan]').getByText('Username atau password salah.').waitFor();
    await t.hal.reload();
    await isiMasuk(t.hal, mudir, 'Putra');
    await t.hal.locator('[data-pesan]').getByText('Username atau password salah.').waitFor();
    await t.tutup();
  });

  test('Admin Putra memperoleh token delegasi di browser dan memakainya hanya ke Supreme', async () => {
    u.dataBaru();
    u.supremeBaru();
    const t = await u.buka('desktop');
    const awal = u.sim.permintaan.length;
    await isiMasuk(t.hal, { username: 'admin', password: 'admin-rahasia' }, 'Putra');
    await t.hal.waitForFunction(() => location.hash.startsWith('#/admin'));
    const hasil = await t.hal.evaluate(async () => {
      const a = await window.App.api.baca('sambunganCek', {}, { unit: 'supreme', delegasi: true });
      const b = await window.App.api.baca('sambunganCek', {}, { unit: 'supreme', delegasi: true });
      const salah = await window.App.api.baca('sambunganCek', {}, { unit: 'putra', delegasi: true });
      const tersimpan = Object.keys(localStorage).some((k) => /d\.[A-Za-z0-9_-]{20,}\.[0-9a-f]{64}/.test(localStorage.getItem(k) || ''));
      return { a: a.success && a.data.putra.ok, b: b.success, salah: salah.code, tersimpan };
    });
    assert.deepEqual(hasil, { a: true, b: true, salah: 'DITOLAK', tersimpan: false });
    const baru = u.sim.permintaan.slice(awal);
    const diminta = baru.filter((p) => p.action === 'tokenSupreme');
    assert.equal(diminta.length, 1, 'token dipakai ulang selama belum hampir habis');
    assert.equal(diminta[0].unit, 'putra');
    // Token delegasi dikirim ke Supreme, bukan token sesi Admin.
    const ke = baru.filter((p) => p.action === 'sambunganCek' && p.unit === 'supreme');
    assert.ok(ke.length >= 2 && ke.every((p) => /^d\./.test(p.token)));
    await t.tutup();
  });

  test('token delegasi yang ditolak diganti sekali dan permintaan diulang', async () => {
    u.dataBaru();
    u.supremeBaru();
    const t = await u.buka('desktop');
    const awal = u.sim.permintaan.length;
    await isiMasuk(t.hal, { username: 'admin', password: 'admin-rahasia' }, 'Putra');
    await t.hal.waitForFunction(() => location.hash.startsWith('#/admin'));
    await t.hal.evaluate(() => window.App.api.baca('sambunganCek', {}, { unit: 'supreme', delegasi: true }));
    // Supreme dipasang ulang dengan rahasia lain: token lama tidak berlaku, tetapi Putra pun harus ikut berganti.
    const baru = 'r'.repeat(48);
    u.sim.unit.supreme.properti.set('RAHASIA_ANTAR_SERVER', baru);
    u.sim.unit.putra.properti.set('RAHASIA_ANTAR_SERVER', baru);
    u.sim.unit.putri.properti.set('RAHASIA_ANTAR_SERVER', baru);
    const r = await t.hal.evaluate(() => window.App.api.baca('sambunganCek', {}, { unit: 'supreme', delegasi: true }).then((x) => ({ ok: x.success, putra: x.data && x.data.putra.ok })));
    assert.deepEqual(r, { ok: true, putra: true });
    assert.equal(u.sim.permintaan.slice(awal).filter((p) => p.action === 'tokenSupreme').length, 2);
    await t.tutup();
  });

  test('bukan Admin Putra: delegasi ditolak di browser tanpa menghubungi server', async () => {
    const { d } = u.dataBaru(['akunHasan']);
    const t = await u.buka('hp');
    await masuk(t.hal, d.akunHasan, 'Putra');
    const awal = u.sim.permintaan.length;
    const code = await t.hal.evaluate(() => window.App.api.baca('sambunganCek', {}, { unit: 'supreme', delegasi: true }).then((x) => x.code));
    assert.equal(code, 'DITOLAK');
    assert.equal(u.sim.permintaan.slice(awal).filter((p) => p.action === 'tokenSupreme').length, 0);
    await t.tutup();
  });

  test('Supreme belum dipasang di config.js: pilihan tetap bisa dibuka dengan pesan yang jelas', async () => {
    u.sim.terpasang = false;
    try {
      const t = await u.buka('hp');
      await t.hal.getByText('Unit Supreme', { exact: true }).click();
      await t.hal.getByText('Server Unit Supreme belum dipasang.').waitFor();
      await t.tutup();
    } finally {
      u.sim.terpasang = true;
    }
  });
});
