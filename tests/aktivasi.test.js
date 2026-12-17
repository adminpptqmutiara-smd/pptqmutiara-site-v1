'use strict';
/** Uji alur tahap 3 di Chrome: aktivasi, lupa password, Notifikasi WA, dan kartu akun. */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const P = require('./lib/peramban');
const { masuk, isiMasuk, tunggu, pergi, tenang, periksaTampilan, periksaMuat, potret, SANDI } = P;

let u; let sim;
before(async () => { u = await P.siapkan(); sim = u.sim; });
after(async () => { await u?.selesai(); });

const toast = (hal, teks) => hal.locator('.toast', { hasText: teks }).first().waitFor();
const teks = (hal, t) => hal.getByText(t, { exact: false }).locator('visible=true').first().waitFor();
const sheet = (s, nama) => JSON.parse(s.jalankan(`dbReset_(); JSON.stringify(dbSemua_('${nama}'))`));
const kiriman = (s) => s.wa.permintaan.filter((p) => p.url.endsWith('/send'));
const kodeTerakhir = (s) => /(\d{6})/.exec(kiriman(s).at(-1).isi.message)[1];
const salahDari = (k) => (k === '000000' ? '111111' : '000000');
const baris = (hal, nama) => hal.locator('.halaman:not([hidden]) .tabel tbody tr', { hasText: nama });

function dataWa(aktif = []) {
  const { s, d } = u.dataBaru(aktif);
  let menit = 600;
  s.ctx.menitSekarang_ = () => menit;
  const nyalakan = () => s.harus(s.admin(), 'waSimpan', { token: 'simulasi-token', aktif: true, otp: true, info: true, alamatWeb: sim.url + '/' });
  return { s, d, nyalakan, jam: (j) => { menit = j * 60; } };
}

describe('Aktivasi dan lupa password', () => {
  test('HP: aktivasi dari tautan masuk sampai unggah foto', async () => {
    const { s, d, nyalakan } = dataWa();
    const t = await u.buka('hp');
    await t.hal.getByRole('link', { name: 'Aktivasi Akun' }).waitFor();
    await periksaTampilan(t.hal, 'masuk');
    await potret(t.hal, 'wa-masuk-hp', true);
    await t.hal.getByRole('link', { name: 'Aktivasi Akun' }).click();
    await t.hal.getByRole('heading', { name: 'Aktivasi Akun' }).waitFor();
    await periksaTampilan(t.hal, 'langkah 1');

    await t.hal.getByRole('button', { name: 'Kirim Kode OTP' }).click();
    await teks(t.hal, 'Username wajib diisi.');
    await t.hal.locator('#username').fill(d.akunHasan.username);
    await t.hal.getByRole('button', { name: 'Kirim Kode OTP' }).click();
    await teks(t.hal, 'Kode lewat WhatsApp belum aktif');
    nyalakan();
    await potret(t.hal, 'wa-langkah1-hp', true);
    await t.hal.getByRole('button', { name: 'Kirim Kode OTP' }).click();

    await t.hal.locator('#kode').waitFor();
    assert.equal(kiriman(s).length, 1);
    await teks(t.hal, 'Berlaku 4:5');
    const ulang = t.hal.getByRole('button', { name: /Kirim ulang/ });
    assert.equal(await ulang.isDisabled(), true);
    assert.match(await ulang.textContent(), /Kirim ulang \(\d+ detik\)/);
    await periksaTampilan(t.hal, 'langkah 2');
    assert.equal(await t.hal.locator('.titik-langkah [aria-current="step"]').textContent().then((x) => x.trim()), '2Kode OTP');
    const kode = kodeTerakhir(s);
    await t.hal.locator('#kode').pressSequentially(salahDari(kode));
    await teks(t.hal, 'Kode salah atau kedaluwarsa');
    assert.equal(await t.hal.locator('#kode').inputValue(), '');
    await potret(t.hal, 'wa-kode-salah-hp', true);

    // HP memuat ulang halaman setelah pindah ke WhatsApp: tetap di langkah kode.
    await t.hal.reload();
    await t.hal.locator('#kode').waitFor();
    await t.hal.locator('#kode').pressSequentially(kode.slice(0, 4));
    assert.equal((await t.hal.locator('.otp-kotak').textContent()).replace(/\s/g, ''), kode.slice(0, 4));
    await potret(t.hal, 'wa-langkah2-hp', true);
    // Tempel dengan spasi atau tanda baca tetap terbaca.
    await t.hal.locator('#kode').fill(kode.slice(0, 3) + ' - ' + kode.slice(3));

    await t.hal.locator('#baru').waitFor();
    await periksaTampilan(t.hal, 'langkah 3');
    await t.hal.locator('#baru').fill('123');
    await t.hal.getByRole('button', { name: 'Simpan', exact: true }).click();
    await teks(t.hal, 'Password baru minimal 6 karakter.');
    await t.hal.locator('#baru').fill(d.akunHasan.username);
    await t.hal.locator('#ulang').fill(d.akunHasan.username);
    await t.hal.getByRole('button', { name: 'Simpan', exact: true }).click();
    await teks(t.hal, 'tidak boleh sama dengan username');
    await t.hal.locator('#baru').fill(SANDI);
    await t.hal.locator('#ulang').fill(SANDI);
    await potret(t.hal, 'wa-langkah3-hp', true);
    await t.hal.getByRole('button', { name: 'Simpan', exact: true }).click();

    await t.hal.getByRole('heading', { name: 'Password tersimpan' }).waitFor();
    await periksaTampilan(t.hal, 'sukses');
    await potret(t.hal, 'wa-sukses-hp', true);
    await t.hal.getByRole('link', { name: 'Lanjutkan' }).click();
    await t.hal.getByRole('heading', { name: 'Foto Santri' }).waitFor();
    assert.equal(await t.hal.evaluate(() => sessionStorage.length), 0);
    const simpanan = await t.hal.evaluate(() => JSON.stringify(localStorage));
    assert.ok(!simpanan.includes(SANDI) && !simpanan.includes(kode));
    // Setelah masuk, alamat aktivasi mengarah ke portal.
    await t.hal.evaluate(() => { location.hash = '#/aktivasi'; });
    await tunggu(t.hal, 'wali', 'beranda');
    assert.deepEqual(t.masalah, []);
    await t.tutup();
  });

  test('desktop: lupa password dengan unit dari tautan, jeda kirim ulang, lalu masuk', async () => {
    const { s, d, nyalakan } = dataWa(['akun_tahfizh']);
    nyalakan();
    const putri = await u.buka('desktop', '/?unit=putri#/masuk');
    await putri.hal.getByRole('heading', { name: 'Masuk ke Portal' }).waitFor();
    assert.equal(await putri.hal.locator('input[value="putri"]').isChecked(), true);
    await putri.tutup();

    const t = await u.buka('desktop', '/?unit=putra#/masuk');
    await periksaTampilan(t.hal, 'masuk desktop');
    await t.hal.getByRole('link', { name: 'Lupa Password' }).click();
    await t.hal.getByRole('heading', { name: 'Lupa Password' }).waitFor();
    await t.hal.locator('#username').fill(d.akun_tahfizh.username);
    await t.hal.keyboard.press('Enter');
    await t.hal.locator('#kode').waitFor();
    await potret(t.hal, 'wa-langkah2-desktop', true);
    // Kembali lalu minta lagi dalam 60 detik: langsung ke isian kode tanpa kirim ulang.
    await t.hal.getByRole('button', { name: 'Ganti username' }).click();
    await t.hal.keyboard.press('Escape');
    await t.hal.getByRole('button', { name: 'Kirim Kode OTP' }).click();
    await t.hal.locator('#kode').waitFor();
    assert.equal(kiriman(s).length, 1);
    await t.hal.locator('#kode').pressSequentially(kodeTerakhir(s));
    await t.hal.locator('#baru').fill('ganti-baru-1');
    await t.hal.locator('#ulang').fill('ganti-baru-1');
    await t.hal.keyboard.press('Enter');
    await t.hal.getByRole('heading', { name: 'Password tersimpan' }).waitFor();
    await potret(t.hal, 'wa-sukses-desktop', true);
    const lain = await u.buka('desktop');
    await masuk(lain.hal, { username: d.akun_tahfizh.username, password: 'ganti-baru-1' });
    assert.deepEqual(t.masalah, []);
    await t.tutup(); await lain.tutup();
  });

  test('koneksi putus saat menyimpan: isian tetap ada dan bisa dikirim ulang', async () => {
    const { s, d, nyalakan } = dataWa();
    nyalakan();
    const t = await u.buka('hp', '/#/aktivasi');
    await t.hal.locator('#username').fill(d.akunImam.username);
    sim.gangguan = { jenis: 'hilang', action: 'otpMinta', sisa: 1 };
    await t.hal.getByRole('button', { name: 'Kirim Kode OTP' }).click();
    await t.hal.locator('#kode').waitFor({ timeout: 20000 });
    assert.equal(kiriman(s).length, 1, 'balasan hilang tidak membuat kode terkirim dua kali');
    sim.gangguan = { jenis: 'hilang', action: 'otpCek', sisa: 1 };
    await t.hal.locator('#kode').pressSequentially(kodeTerakhir(s));
    await t.hal.locator('#baru').waitFor({ timeout: 20000 });
    sim.gangguan = { jenis: 'putus', action: 'otpSimpan', sisa: 9 };
    await t.hal.locator('#baru').fill(SANDI);
    await t.hal.locator('#ulang').fill(SANDI);
    await t.hal.getByRole('button', { name: 'Simpan', exact: true }).click();
    await t.hal.locator('[data-pesan] [role="alert"]').waitFor({ timeout: 30000 });
    assert.equal(await t.hal.locator('#baru').inputValue(), SANDI);
    sim.gangguan = null;
    await t.hal.getByRole('button', { name: 'Simpan', exact: true }).click();
    await t.hal.getByRole('heading', { name: 'Password tersimpan' }).waitFor();
    await t.tutup();
  });
});

describe('Admin: Notifikasi WA dan Info Akun', () => {
  for (const layar of ['hp', 'desktop']) {
    test(layar + ': atur token, cek koneksi, pesan tes, kirim info, dan kirim ulang', async () => {
      const { s, d } = dataWa();
      const t = await u.buka(layar);
      await masuk(t.hal, d.admin);
      await pergi(t.hal, '#/admin/akun');
      await t.hal.locator('[data-pilih-semua]').check();
      await t.hal.getByRole('button', { name: 'Kirim Info Akun' }).click();
      await t.hal.locator('dialog [data-ya]').click();
      await t.hal.getByRole('link', { name: 'Buka Notifikasi WA' }).click();
      await tunggu(t.hal, 'admin', 'notifikasi');
      await teks(t.hal, 'Belum diatur');
      await periksaTampilan(t.hal, 'notifikasi kosong');

      await t.hal.locator('[data-atur] [name="aktif"]').check();
      await t.hal.getByRole('button', { name: 'Simpan', exact: true }).click();
      await teks(t.hal, 'Isi token Fonnte lebih dulu.');
      await t.hal.locator('#token').fill('simulasi-token-9876');
      assert.equal(await t.hal.locator('#alamatWeb').inputValue(), sim.url + '/');
      await t.hal.getByRole('button', { name: 'Simpan', exact: true }).click();
      await toast(t.hal, 'Pengaturan WhatsApp tersimpan.');
      await teks(t.hal, 'Tersambung');
      await teks(t.hal, '6281200009999');
      assert.equal(await t.hal.locator('#token').inputValue(), '');
      assert.match(await t.hal.locator('#token').getAttribute('placeholder'), /9876$/);
      assert.ok(!(await t.hal.content()).includes('simulasi-token-9876'));
      assert.ok(!(await t.hal.evaluate(() => JSON.stringify(localStorage))).includes('simulasi-token-9876'));

      await t.hal.locator('#nomor').fill('12');
      await t.hal.getByRole('button', { name: 'Kirim Tes' }).click();
      await t.hal.locator('[data-tes] .pesan-galat').waitFor();
      await t.hal.locator('#nomor').fill('081234567890');
      await t.hal.getByRole('button', { name: 'Kirim Tes' }).click();
      await toast(t.hal, 'Pesan tes terkirim.');
      await baris(t.hal, '081234567890').waitFor();

      await pergi(t.hal, '#/admin/akun');
      await t.hal.locator('[data-pilih-semua]').check();
      await teks(t.hal, '5 akun dipilih').catch(() => {});
      await t.hal.locator('[data-pilih]:not([disabled])').first().uncheck();
      await teks(t.hal, '5 akun dipilih').catch(() => {});
      await t.hal.locator('[data-pilih]:not([disabled])').first().check();
      await periksaTampilan(t.hal, 'akun terpilih');
      await potret(t.hal, 'wa-akun-pilih-' + layar);
      await t.hal.getByRole('button', { name: 'Kirim Info Akun' }).click();
      await t.hal.locator('dialog [data-ya]').click();
      await t.hal.locator('[data-hasil-info]').waitFor();
      await periksaMuat(t.hal, 'dialog .dialog-isi', 'hasil info');
      assert.match(await t.hal.locator('[data-hasil-info]').textContent(), /5 pesan masuk antrean/);
      await t.hal.getByRole('link', { name: 'Lihat Log' }).click();
      await tunggu(t.hal, 'admin', 'notifikasi');
      await t.hal.getByLabel('Status pesan').selectOption('Antre');
      await baris(t.hal, 'Hasan Basri').waitFor();

      s.wa.balas = (url, isi) => (url.endsWith('/send') && isi.target === '081200000001' ? { status: false, reason: 'target invalid' } : null);
      for (let i = 0; i < 3; i++) s.ctx.tugasLimaMenit();
      await pergi(t.hal, '#/admin/akun');
      await t.hal.evaluate(() => window.App.api.basi());
      await pergi(t.hal, '#/admin/notifikasi');
      await t.hal.getByLabel('Status pesan').selectOption('Gagal');
      await baris(t.hal, 'Hasan Basri').getByText('target invalid').waitFor();
      await periksaTampilan(t.hal, 'log gagal');
      await potret(t.hal, 'wa-log-gagal-' + layar, true);
      s.wa.balas = null;
      await baris(t.hal, 'Hasan Basri').getByRole('button', { name: 'Kirim Ulang' }).click();
      await toast(t.hal, 'antrean');
      s.ctx.tugasLimaMenit();
      assert.ok(sheet(s, 'LogWA').filter((b) => b.jenis === 'info_akun').every((b) => b.status === 'Terkirim'));
      await t.hal.evaluate(() => window.App.api.basi());
      await pergi(t.hal, '#/admin/akun');
      await pergi(t.hal, '#/admin/notifikasi');
      await t.hal.getByLabel('Status pesan').selectOption('Terkirim');
      await baris(t.hal, 'Hasan Basri').waitFor();
      await t.hal.getByLabel('Status pesan').selectOption('');
      await tenang(t.hal);
      await potret(t.hal, 'wa-notifikasi-' + layar, true);

      await t.hal.getByRole('button', { name: 'Hapus Token' }).click();
      await t.hal.locator('dialog [data-ya]').click();
      await toast(t.hal, 'Token dihapus.');
      await teks(t.hal, 'Belum diatur');
      assert.equal(s.properti.has('FONNTE_TOKEN'), false);
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test(layar + ': cetak kartu akun menghasilkan PDF dan password baru bisa dipakai', async () => {
      const { s, d } = dataWa();
      for (let i = 0; i < 6; i++) s.pegawai({ nama: i ? 'Pegawai Uji ' + i : 'Muhammad Abdurrahman Al-Fātiḥ Ibnu Sulaimān Ḥāfiẓ Panjang Sekali Namanya', no_wa: '0814000000' + (10 + i), peran: ['musyrif'] });
      const t = await u.buka(layar);
      await masuk(t.hal, d.admin);
      await pergi(t.hal, '#/admin/akun');
      assert.equal(await t.hal.getByRole('button', { name: 'Cetak Kartu Akun' }).isDisabled(), true);
      await t.hal.locator('[data-pilih-semua]').check();
      await teks(t.hal, '11 akun dipilih');
      await t.hal.getByRole('button', { name: 'Cetak Kartu Akun' }).click();
      await periksaMuat(t.hal, 'dialog .dialog-isi', 'konfirmasi kartu');
      sim.gangguan = { jenis: 'putus', action: 'akunKartu', sisa: 20 };
      await t.hal.locator('dialog [data-ya]').click();
      await t.hal.getByRole('heading', { name: 'Berhenti di tengah jalan' }).waitFor({ timeout: 60000 });
      sim.gangguan = null;
      await t.hal.getByRole('button', { name: 'Lanjutkan Membuat' }).click();
      await t.hal.getByRole('heading', { name: 'Kartu akun siap' }).waitFor({ timeout: 60000 });
      assert.match(await t.hal.locator('[data-hasil-kartu]').textContent(), /11 kartu/);
      await periksaMuat(t.hal, 'dialog .dialog-isi', 'kartu siap');
      await potret(t.hal, 'wa-kartu-siap-' + layar);
      await t.hal.getByRole('button', { name: 'Tutup', exact: true }).click();
      await teks(t.hal, 'PDF belum diunduh');
      const unduhan = t.hal.waitForEvent('download');
      await t.hal.getByRole('button', { name: 'Unduh PDF' }).click();
      const berkas = await unduhan;
      assert.equal(berkas.suggestedFilename(), 'kartu-akun-putra.pdf');
      const tujuan = P.HASIL + '/kartu-akun-' + layar + '.pdf';
      await berkas.saveAs(tujuan);
      assert.equal(fs.readFileSync(tujuan).subarray(0, 5).toString(), '%PDF-');
      await t.hal.getByRole('button', { name: 'Tutup', exact: true }).click();
      assert.equal(await t.hal.locator('dialog').count(), 0);
      assert.equal(sheet(s, 'Akun').filter((a) => a.wajib_ganti).length, 11);
      assert.deepEqual(P.tanpaJaringan(t.masalah), []);
      await t.tutup();
    });
  }
});
