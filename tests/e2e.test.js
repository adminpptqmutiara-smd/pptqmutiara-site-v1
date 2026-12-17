'use strict';
/** Uji kerangka di Chrome: semua menu di HP dan desktop, navigasi, jaringan, dan komponen. */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const P = require('./lib/peramban');
const { masuk, tunggu, pergi, tenang, pilihMenu, periksaTampilan, periksaMuat, potret } = P;

const MENU = {
  wali: ['beranda', 'hafalan', 'absen', 'tagihan', 'catatan', 'pelanggaran', 'akun'],
  tahfizh: ['beranda', 'setoran', 'catatan', 'akun'],
  musyrif: ['beranda', 'kegiatan', 'pelanggaran', 'tamu', 'catatan', 'laporan', 'akun'],
  admin: ['dasbor', 'data-induk', 'akun', 'tagihan', 'rekap', 'supreme', 'notifikasi', 'arsip', 'pengaturan']
};
const AKUN = { wali: 'akunHasan', tahfizh: 'akun_tahfizh', musyrif: 'akun_musyrif', admin: 'admin' };

let u; let sim; let s; let d;
before(async () => {
  u = await P.siapkan();
  sim = u.sim;
  u.supremeBaru(); // menu Supreme Admin Putra memuat data dari server Supreme
  ({ s, d } = u.dataBaru([...Object.values(AKUN).filter((k) => k !== 'admin')]));
  // Pegawai dengan dua peran: memilih portal.
  const dua = s.pegawai({ nama: 'Dua Peran', no_wa: '081300000077', peran: ['ustadz_tahfizh', 'musyrif'], halaqah_ids: [], asrama_ids: [] });
  s.aktifkan(dua.akunBaru, P.SANDI);
  d.akun_dua = { ...dua.akunBaru, password: P.SANDI };
});
after(async () => { await u?.selesai(); });

/** Buka aplikasi dan masuk sebagai pemilik portal. */
async function sebagai(portal, layar = 'hp') {
  const t = await u.buka(layar);
  await masuk(t.hal, d[AKUN[portal]]);
  return t;
}

for (const layar of Object.keys(P.LAYAR)) {
  describe('Semua menu di layar ' + layar, () => {
    test('halaman masuk', async () => {
      const t = await u.buka(layar);
      await t.hal.getByRole('heading', { name: 'Masuk ke Portal' }).waitFor();
      await periksaTampilan(t.hal, 'masuk');
      await potret(t.hal, `${layar}-00-masuk`, true);
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    for (const portal of Object.keys(MENU)) {
      test('portal ' + portal, async () => {
        const t = await sebagai(portal, layar);
        await tunggu(t.hal, portal, MENU[portal][0]);
        assert.deepEqual(await t.hal.evaluate((p) => window.App.PORTAL[p].menu.map((m) => m.id), portal), MENU[portal]);
        for (const id of [...MENU[portal].slice(1), MENU[portal][0]]) {
          await pilihMenu(t.hal, layar, portal, id);
          await periksaTampilan(t.hal, `${portal}/${id}`);
          const aktif = await t.hal.evaluate(() => [...document.querySelectorAll('[aria-current="page"]')]
            .filter((e) => e.checkVisibility() && !e.matches('.tab, .pil, .segmen a')).map((e) => e.dataset.menu || 'lainnya'));
          if (layar === 'desktop') assert.deepEqual(aktif, [id]);
          else if (portal !== 'admin') assert.equal(aktif.length, 1, 'menu aktif ' + id);
          await potret(t.hal, `${layar}-${portal}-${id}`, true);
        }
        if (layar === 'hp' && portal !== 'admin') {
          assert.ok(await t.hal.locator('.nav-bawah > *').count() <= 5, 'navigasi bawah maksimal 5');
          assert.equal(await t.hal.locator('aside').isVisible(), false);
        }
        if (layar === 'desktop') assert.equal(await t.hal.locator('.nav-bawah:visible').count(), 0);
        // Isi paling bawah tidak boleh tertutup navigasi.
        await pilihMenu(t.hal, layar, portal, portal === 'admin' ? 'dasbor' : 'akun');
        await t.hal.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        const tertutup = await t.hal.evaluate(() => {
          const nav = document.querySelector('.nav-bawah');
          if (!nav || !nav.checkVisibility()) return false;
          return document.querySelector('.halaman:not([hidden])').getBoundingClientRect().bottom > nav.getBoundingClientRect().top + 0.5;
        });
        assert.equal(tertutup, false);
        assert.deepEqual(t.masalah, []);
        await t.tutup();
      });
    }

    test('data induk: lima tab, formulir, dan dialog', async () => {
      const t = await sebagai('admin', layar);
      for (const tab of ['santri', 'wali', 'pegawai', 'halaqah', 'asrama']) {
        await pergi(t.hal, '#/admin/data-induk/' + tab);
        await t.hal.locator('.tabel tbody tr').first().waitFor();
        await periksaTampilan(t.hal, 'tab ' + tab);
        assert.equal(await t.hal.locator('.tab[aria-current="page"]').getAttribute('href'), '#/admin/data-induk/' + tab);
        await potret(t.hal, `${layar}-induk-${tab}`, true);
        const tombol = tab === 'wali' ? t.hal.locator('[data-ubah]').first() : t.hal.locator('[data-tambah]');
        if (['wali', 'halaqah', 'asrama'].includes(tab)) {
          await tombol.click();
          await t.hal.locator('dialog form').waitFor();
          await periksaTampilan(t.hal, 'dialog ' + tab);
          await periksaMuat(t.hal, 'dialog.dialog', 'dialog ' + tab);
          await potret(t.hal, `${layar}-induk-${tab}-dialog`);
          await t.hal.getByRole('button', { name: 'Batal' }).click();
        }
      }
      for (const [alamat, nama] of [['santri/baru', 'santri-baru'], ['santri/' + d.ahmad, 'santri-ubah'], ['pegawai/baru', 'pegawai-baru'], ['pegawai/' + d.musyrif, 'pegawai-ubah']]) {
        await pergi(t.hal, '#/admin/data-induk/' + alamat);
        await t.hal.locator('form.tata-form:visible').waitFor();
        await periksaTampilan(t.hal, 'form ' + nama);
        await potret(t.hal, `${layar}-form-${nama}`, true);
        // Tombol Simpan tidak menutupi isian terakhir.
        await t.hal.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        const tertutup = await t.hal.evaluate(() => {
          const f = [...document.querySelectorAll('form.tata-form')].find((x) => x.checkVisibility());
          const kartu = [...f.querySelectorAll('section.kartu')].filter((x) => x.checkVisibility()).at(-1);
          return kartu.getBoundingClientRect().bottom > f.querySelector('.bilah-simpan').getBoundingClientRect().top + 0.5;
        });
        assert.equal(tertutup, false, 'isian terakhir ' + nama);
      }
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('dialog, lembar Lainnya, dan pilih anak', async () => {
      const t = await sebagai('wali', layar);
      if (layar === 'hp') {
        await t.hal.locator('[data-aksi="menu-lainnya"]').click();
        await periksaTampilan(t.hal, 'lembar lainnya');
        await potret(t.hal, `${layar}-wali-lainnya`);
        await t.hal.keyboard.press('Escape');
        await t.hal.locator('dialog').waitFor({ state: 'detached' });
      }
      const ganti = t.hal.locator('[data-aksi="pilih-anak"]:visible');
      await ganti.click();
      await potret(t.hal, `${layar}-wali-pilih-anak`);
      await t.hal.locator('dialog button', { hasText: 'Bilal Fauzi' }).click();
      assert.match(await ganti.textContent(), /Bilal Fauzi/);
      // Halaman Akun mengikuti anak yang dipilih.
      await pilihMenu(t.hal, layar, 'wali', 'akun');
      await t.hal.locator('[data-biodata] .rincian').waitFor();
      assert.match(await t.hal.locator('[data-biodata]').textContent(), /Bilal Fauzi.*An-Nur/s);
      await ganti.click();
      await t.hal.locator('dialog button', { hasText: 'Ahmad Fauzi' }).click();
      await t.hal.locator('[data-biodata]').getByText('Al-Fatih').waitFor();
      await ganti.click();
      await t.hal.locator('dialog button', { hasText: 'Bilal Fauzi' }).click();
      await t.hal.reload();
      await t.hal.locator('h1:visible').waitFor();
      assert.match(await t.hal.locator('[data-aksi="pilih-anak"]:visible').textContent(), /Bilal Fauzi/);
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('pegawai dua peran memilih dan mengganti portal', async () => {
      const t = await u.buka(layar);
      await masuk(t.hal, d.akun_dua);
      await t.hal.getByRole('heading', { name: 'Pilih portal' }).waitFor();
      await periksaTampilan(t.hal, 'pilih portal');
      await potret(t.hal, `${layar}-pilih-portal`);
      await t.hal.locator('a[href="#/musyrif"]').click();
      await tunggu(t.hal, 'musyrif', 'beranda');
      await pilihMenu(t.hal, layar, 'musyrif', 'akun');
      await t.hal.locator('.halaman:not([hidden]) a[href="#/pilih-portal"]').click();
      await t.hal.locator('a[href="#/tahfizh"]').click();
      await tunggu(t.hal, 'tahfizh', 'beranda');
      assert.equal(await t.hal.locator('.halaman').count(), 1, 'halaman portal lama dibuang');
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });
  });
}

describe('Navigasi dan penjagaan', () => {
  test('tanpa sesi semua alamat menuju halaman masuk', async () => {
    for (const jalur of ['/#/admin/dasbor', '/#/wali/tagihan', '/#/ngawur', '/#/pilih-portal', '/#/foto', '/#/ganti-password']) {
      const t = await u.buka('hp', jalur);
      await t.hal.getByRole('heading', { name: 'Masuk ke Portal' }).waitFor();
      assert.equal(await t.hal.evaluate(() => location.hash), '#/masuk');
      await t.tutup();
    }
  });

  test('sesi buatan di perangkat tanpa token sah tidak membuka data', async () => {
    const t = await u.buka('desktop');
    await t.hal.evaluate(() => localStorage.setItem('lptq:v1:sesi', JSON.stringify({ akunId: 'x', username: 'x', nama: 'Palsu', peran: ['admin'], anak: [], token: 'palsu', unit: 'putra' })));
    await t.hal.reload();
    await t.hal.getByRole('heading', { name: 'Masuk ke Portal' }).waitFor();
    assert.equal(await t.hal.evaluate(() => window.App.sesi.ambil()), null);
    await t.tutup();
  });

  test('portal lain ditolak, halaman tak dikenal ke beranda, tombol kembali bekerja', async () => {
    const t = await sebagai('wali');
    await t.hal.evaluate(() => { location.hash = '#/admin/dasbor'; });
    await t.hal.getByText('Halaman itu tidak tersedia').waitFor();
    await tunggu(t.hal, 'wali', 'beranda');
    await t.hal.evaluate(() => { location.hash = '#/wali/tidak-ada'; });
    await tunggu(t.hal, 'wali', 'beranda');
    await pilihMenu(t.hal, 'hp', 'wali', 'hafalan');
    await pilihMenu(t.hal, 'hp', 'wali', 'absen');
    await t.hal.goBack(); await tunggu(t.hal, 'wali', 'hafalan');
    await t.hal.goBack(); await tunggu(t.hal, 'wali', 'beranda');
    await t.hal.goForward(); await tunggu(t.hal, 'wali', 'hafalan');
    await t.tutup();
  });

  test('menu yang pernah dibuka tampil di bawah 100 ms tanpa memanggil server', async () => {
    for (const portal of ['musyrif', 'admin']) {
      const t = await sebagai(portal);
      const daftar = MENU[portal];
      for (const id of daftar) await pergi(t.hal, `#/${portal}/${id}`);
      await t.hal.waitForTimeout(500);
      const awal = sim.permintaan.length;
      const waktu = await t.hal.evaluate(async ([p, menu]) => {
        const hasil = [];
        for (let putar = 0; putar < 2; putar++) {
          for (const id of menu) {
            const mulai = performance.now();
            await new Promise((r) => { addEventListener('hashchange', () => requestAnimationFrame(r), { once: true }); location.hash = '#/' + p + '/' + id; });
            hasil.push(performance.now() - mulai);
            if (!document.querySelector(`.halaman[data-halaman="${id}"]:not([hidden]) h1`)) hasil.push(9999);
          }
        }
        return hasil;
      }, [portal, daftar]);
      assert.ok(Math.max(...waktu) < 100, portal + ' paling lambat ' + Math.max(...waktu).toFixed(1) + ' ms');
      assert.equal(sim.permintaan.length, awal, portal + ': tidak ada panggilan selama data masih segar');
      await t.tutup();
    }
  });

  test('keluar meminta konfirmasi, mencabut sesi, lalu menghapus data akun di perangkat', async () => {
    const t = await sebagai('tahfizh');
    await t.hal.locator('[data-binaan] .identitas-nama').first().waitFor();
    await pilihMenu(t.hal, 'hp', 'tahfizh', 'akun');
    await t.hal.locator('[data-biodata] .rincian').first().waitFor();
    assert.ok(await t.hal.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('lptq:v1:u:'))));
    const token = await t.hal.evaluate(() => window.App.sesi.ambil().token);
    await t.hal.locator('.halaman:not([hidden]) [data-aksi="keluar"]').click();
    await t.hal.getByRole('button', { name: 'Batal' }).click();
    assert.ok(await t.hal.evaluate(() => !!window.App.sesi.ambil()));
    await t.hal.locator('.halaman:not([hidden]) [data-aksi="keluar"]').click();
    await t.hal.locator('dialog [data-ya]').click();
    await t.hal.getByRole('heading', { name: 'Masuk ke Portal' }).waitFor();
    const kunci = await t.hal.evaluate(() => Object.keys(localStorage));
    assert.deepEqual(kunci.filter((k) => k.startsWith('lptq:v1:u:') || k.startsWith('lptq:v1:foto') || k === 'lptq:v1:sesi'), []);
    await t.hal.goBack();
    await t.hal.getByRole('heading', { name: 'Masuk ke Portal' }).waitFor();
    assert.equal(await t.hal.locator('.nav-bawah').count(), 0);
    await t.hal.waitForTimeout(300);
    assert.equal(s.panggil(token, 'sesiSaya').code, 'AUTH', 'token lama tidak berlaku lagi di server');
    await t.tutup();
  });

  test('aplikasi tetap bisa dipakai bila penyimpanan perangkat diblokir', async () => {
    const t = await u.buka('hp');
    await t.konteks.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('diblokir'); } }));
    await t.hal.reload();
    await masuk(t.hal, d.akunHasan);
    await pilihMenu(t.hal, 'hp', 'wali', 'akun');
    await t.hal.locator('[data-biodata] .rincian').waitFor();
    assert.deepEqual(t.masalah, []);
    await t.tutup();
  });
});

describe('Server dan jaringan', () => {
  test('server belum dipasang dinyatakan terus terang', async () => {
    sim.terpasang = false;
    try {
      const t = await u.buka('hp');
      await t.hal.getByText('Server Unit Putra belum dipasang').waitFor();
      const r = await t.hal.evaluate(() => window.App.api.baca('ping'));
      assert.equal(r.code, 'BELUM_DIPASANG');
      await P.isiMasuk(t.hal, d.akunHasan);
      await t.hal.locator('[data-pesan]').getByText('belum dipasang').waitFor();
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    } finally { sim.terpasang = true; }
  });

  test('nama pondok dari Pengaturan tampil di semua kerangka', async () => {
    const ubah = (nama) => s.jalankan(`dbReset_(); dalamLock_(function(){ var b = dbSemua_('Pengaturan').filter(function(x){return x.kunci==='nama_pondok'})[0]; var p={}; p[b.id]={nilai:${JSON.stringify(nama)}}; dbUbah_('Pengaturan', p, 'uji'); naikkanVersi_('pengaturan'); })`);
    ubah('Pondok <b>Uji</b>');
    try {
      const t = await u.buka('desktop');
      await t.hal.getByText('Pondok <b>Uji</b>').waitFor();
      await masuk(t.hal, d.akun_musyrif);
      assert.equal(await t.hal.locator('aside [data-nama-pondok]').textContent(), 'Pondok <b>Uji</b>');
      await t.tutup();
    } finally { ubah('LPTQ Mutiara Shirotol Mustaqim'); }
  });

  for (const jenis of ['putus', 'html']) {
    test('baca diulang saat balasan ' + jenis, async () => {
      const t = await u.buka('hp');
      await t.hal.waitForLoadState('networkidle');
      const awal = sim.permintaan.length;
      sim.gangguan = { jenis, sisa: 2, action: 'ping' };
      const r = await t.hal.evaluate(() => window.App.api.baca('ping'));
      assert.equal(r.success, true);
      assert.equal(sim.permintaan.length - awal, 3);
      assert.match(sim.permintaan.at(-1).tipe, /^text\/plain/);
      await t.tutup();
    });
  }

  test('masuk tidak diulang otomatis agar percobaan tidak terhitung dua kali', async () => {
    const t = await u.buka('hp');
    await t.hal.waitForLoadState('networkidle');
    // Dihitung di sisi aplikasi: Chrome sendiri kadang mengulang kiriman pada sambungan lama.
    await t.hal.evaluate(() => {
      const asli = window.fetch;
      window.__masuk = 0;
      window.fetch = (a, o) => { if (String(o?.body).includes('"action":"masuk"')) window.__masuk++; return asli(a, o); };
    });
    sim.gangguan = { jenis: 'html', sisa: 99, action: 'masuk' };
    await P.isiMasuk(t.hal, d.akunHasan);
    await t.hal.locator('[data-pesan] .peringatan').waitFor();
    await t.hal.waitForTimeout(2500);
    assert.equal(await t.hal.evaluate(() => window.__masuk), 1);
    sim.gangguan = null;
    assert.equal(await t.hal.getByRole('button', { name: 'Masuk', exact: true }).isEnabled(), true);
    await t.tutup();
  });

  test('tulis diulang dengan reqId yang sama; token tidak dikirim ke unit lain', async () => {
    const t = await sebagai('tahfizh');
    const token = await t.hal.evaluate(() => window.App.sesi.ambil().token);
    const awal = sim.permintaan.length;
    sim.gangguan = { jenis: 'hilang', sisa: 1, action: 'alamatSimpan' };
    const r = await t.hal.evaluate(() => window.App.api.tulis('alamatSimpan', { alamat: 'Jalan Uji 1' }));
    assert.equal(r.success, true);
    const kirim = sim.permintaan.slice(awal).filter((p) => p.action === 'alamatSimpan');
    assert.equal(kirim.length, 2);
    assert.equal(kirim[0].reqId, kirim[1].reqId);
    assert.match(kirim[0].reqId, /^[A-Za-z0-9-]{8,64}$/);
    assert.equal(kirim[0].token, token);
    await t.hal.evaluate(() => window.App.api.baca('ping', {}, { unit: 'putri' }));
    assert.equal(sim.permintaan.at(-1).token, undefined);
    await t.tutup();
  });

  test('cache perangkat tampil seketika dan hanya digambar ulang bila berubah', async () => {
    const t = await u.buka('hp');
    await t.hal.waitForLoadState('networkidle');
    const hitung = await t.hal.evaluate(async () => {
      let n = 0;
      const jalan = (opsi) => window.App.api.segar('uji', 'konfigPublik', {}, () => n++, opsi);
      await jalan(); const pertama = n;
      await jalan(); const segar = n;       // masih segar: dari cache, tanpa server
      await jalan({ paksa: true }); const paksa = n; // data sama: sekali dari cache saja
      return [pertama, segar - pertama, paksa - segar];
    });
    assert.deepEqual(hitung, [1, 1, 1]);
    await t.tutup();
  });

  test('data induk tetap terlihat saat server tidak terjangkau', async () => {
    const t = await sebagai('admin');
    await pergi(t.hal, '#/admin/data-induk/santri');
    await t.hal.getByText('Ahmad Fauzi').waitFor();
    sim.gangguan = { jenis: 'putus', sisa: 99, action: 'induk' };
    await t.hal.reload();
    await t.hal.getByText('Ahmad Fauzi').waitFor({ timeout: 3000 });
    sim.gangguan = null;
    assert.deepEqual(P.tanpaJaringan(t.masalah), []);
    await t.tutup();
  });

  test('putus internet diberi tahu', async () => {
    const t = await u.buka('hp');
    await t.konteks.setOffline(true);
    await t.hal.getByText('Koneksi internet terputus.').waitFor();
    await t.konteks.setOffline(false);
    await t.hal.getByText('Koneksi tersambung lagi.').waitFor();
    await t.tutup();
  });
});

describe('Komponen', () => {
  for (const layar of Object.keys(P.LAYAR)) {
    test('data berbahaya tampil sebagai teks dan tidak merusak layar ' + layar, async () => {
      const t = await u.buka(layar, '/_komponen');
      await t.hal.locator('h1').waitFor();
      await t.hal.locator('[data-uji="identitas"] img[data-foto]').waitFor({ state: 'detached' });
      await periksaTampilan(t.hal, 'galeri');
      await potret(t.hal, `${layar}-komponen`, true);
      assert.equal(await t.hal.evaluate(() => window.__xss), undefined);
      assert.equal(await t.hal.locator('#app script, #app img').count(), 0);
      assert.match(await t.hal.locator('#a').inputValue(), /^<img src=x/);
      await t.hal.getByRole('button', { name: 'Tampilkan password' }).click();
      assert.equal(await t.hal.locator('#e').getAttribute('type'), 'text');
      await t.hal.getByRole('button', { name: 'Buka dialog' }).click();
      await potret(t.hal, `${layar}-komponen-dialog`);
      await periksaMuat(t.hal, 'dialog.dialog', 'dialog dengan teks sangat panjang');
      await t.hal.locator('dialog [data-ya]').click();
      await t.hal.locator('.toast').waitFor();
      await periksaMuat(t.hal, '.toast', 'pesan singkat dengan teks sangat panjang');
      assert.equal(await t.hal.evaluate(() => window.__xss), undefined);
      // Hanya kegagalan foto rusak yang disengaja boleh muncul.
      assert.deepEqual(t.masalah.filter((m) => !/Failed to load resource|ERR_INVALID_URL/.test(m)), []);
      await t.tutup();
    });
  }
});
