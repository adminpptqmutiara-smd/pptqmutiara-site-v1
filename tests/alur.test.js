'use strict';
/** Uji alur tahap 2 di Chrome: login pertama, foto, data induk, dan kelola akun. */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const P = require('./lib/peramban');
const { buatServer } = require('./lib/bantu');
const { masuk, isiMasuk, tunggu, pergi, tenang, pilihMenu, periksaTampilan, potret, gambarContoh, SANDI } = P;

let u; let sim;
before(async () => { u = await P.siapkan(); sim = u.sim; });
after(async () => { await u?.selesai(); });

const hasil = (hal, pemilih) => hal.locator(pemilih);
const toast = (hal, teks) => hal.locator('.toast', { hasText: teks }).first().waitFor();
const galatDi = (hal, teks) => hal.getByText(teks, { exact: false }).locator('visible=true').first().waitFor();
const baris = (hal, nama) => hal.locator('.halaman:not([hidden]) .tabel tbody tr', { hasText: nama });
const sheet = (s, nama) => JSON.parse(s.jalankan(`dbReset_(); JSON.stringify(dbSemua_('${nama}'))`));
const keluarPaksa = async (hal) => {
  await hal.evaluate(() => window.App.api.baca('sesiSaya'));
  await hal.getByRole('heading', { name: 'Masuk ke Portal' }).waitFor();
};

/** Isi lalu simpan layar wajib ganti password. */
async function gantiPertama(hal, baru = SANDI) {
  await hal.getByRole('heading', { name: 'Ganti Password' }).waitFor();
  await hal.locator('#baru').fill(baru);
  await hal.locator('#ulang').fill(baru);
  await hal.getByRole('button', { name: 'Simpan', exact: true }).click();
}

describe('Login pertama dan foto', () => {
  test('wali wajib ganti password, lalu mengunggah foto kedua anaknya', async () => {
    const { s, d } = u.dataBaru();
    const t = await u.buka('hp');
    await isiMasuk(t.hal, d.akunHasan);
    await t.hal.getByRole('heading', { name: 'Ganti Password' }).waitFor();
    await periksaTampilan(t.hal, 'wajib ganti');
    await potret(t.hal, 'alur-ganti-password', true);
    for (const alamat of ['#/wali/tagihan', '#/', '#/foto', '#/masuk']) {
      await t.hal.evaluate((a) => { location.hash = a; }, alamat);
      await t.hal.waitForFunction(() => location.hash === '#/ganti-password');
    }
    await t.hal.locator('#baru').fill('123');
    await t.hal.getByRole('button', { name: 'Simpan', exact: true }).click();
    await galatDi(t.hal, 'Password baru minimal 6 karakter.');
    await t.hal.locator('#baru').fill('rahasia123');
    await t.hal.locator('#ulang').fill('rahasia124');
    await t.hal.getByRole('button', { name: 'Simpan', exact: true }).click();
    await galatDi(t.hal, 'Ulangi password dengan isi yang sama.');
    await t.hal.locator('#baru').fill(d.akunHasan.username);
    await t.hal.locator('#ulang').fill(d.akunHasan.username);
    await t.hal.getByRole('button', { name: 'Simpan', exact: true }).click();
    await galatDi(t.hal, 'tidak boleh sama dengan username');
    await gantiPertama(t.hal);

    await t.hal.getByRole('heading', { name: 'Foto Santri' }).waitFor();
    assert.equal(await t.hal.locator('[data-kartu-foto]').count(), 2);
    await periksaTampilan(t.hal, 'foto santri');
    await potret(t.hal, 'alur-foto-santri', true);

    const galeri = (id) => t.hal.locator(`[data-kartu-foto="${id}"] input[type=file]:not([capture])`);
    await galeri(d.ahmad).setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('bukan gambar') });
    await toast(t.hal, 'JPG');
    await galeri(d.ahmad).setInputFiles(await gambarContoh(t.hal, 100, 120));
    await toast(t.hal, 'kecil');
    assert.equal(await t.hal.locator('dialog').count(), 0);

    await galeri(d.ahmad).setInputFiles(await gambarContoh(t.hal, 1600, 900));
    await t.hal.locator('dialog canvas').waitFor();
    await periksaTampilan(t.hal, 'atur foto');
    await t.hal.locator('dialog input[type=range]').fill('2');
    await t.hal.locator('dialog canvas').focus();
    await t.hal.keyboard.press('ArrowLeft');
    await potret(t.hal, 'alur-atur-foto');
    await t.hal.getByRole('button', { name: 'Simpan Foto' }).click();
    await t.hal.locator(`[data-kartu-foto="${d.ahmad}"]`).getByText('Sudah ada foto').waitFor();
    await galeri(d.bilal).setInputFiles(await gambarContoh(t.hal));
    await t.hal.getByRole('button', { name: 'Simpan Foto' }).click();
    await t.hal.getByRole('link', { name: 'Lanjut ke Beranda' }).click();
    await tunggu(t.hal, 'wali', 'beranda');
    assert.equal(await t.hal.locator('.kartu-pengingat').count(), 0);
    await t.hal.locator('[data-aksi="pilih-anak"] img[data-foto]:visible').waitFor();
    const santri = sheet(s, 'Santri').filter((x) => [d.ahmad, d.bilal].includes(x.id));
    assert.ok(santri.every((x) => x.foto_id));
    assert.equal(sheet(s, 'Foto').length, 2);

    // Foto tetap ada setelah masuk lagi di perangkat lain; password lama tidak berlaku.
    const lain = await u.buka('desktop');
    await isiMasuk(lain.hal, d.akunHasan);
    await lain.hal.locator('[data-pesan]').getByText('Username atau password salah.').waitFor();
    await masuk(lain.hal, { username: d.akunHasan.username, password: SANDI });
    await tunggu(lain.hal, 'wali', 'beranda');
    await lain.hal.locator('[data-aksi="pilih-anak"] img[data-foto]:visible').waitFor();
    assert.deepEqual(t.masalah, []);
    await t.tutup(); await lain.tutup();
  });

  test('ustadz: foto profil bisa ditunda, diingatkan di Beranda, lalu diambil dengan kamera', async () => {
    const { s, d } = u.dataBaru();
    const t = await u.buka('hp');
    await isiMasuk(t.hal, d.akun_tahfizh);
    await gantiPertama(t.hal);
    await t.hal.getByRole('heading', { name: 'Foto Profil Anda' }).waitFor();
    await potret(t.hal, 'alur-foto-profil', true);
    await t.hal.getByRole('link', { name: 'Nanti Saja' }).click();
    await tunggu(t.hal, 'tahfizh', 'beranda');
    await t.hal.locator('.kartu-pengingat').click();
    await t.hal.getByRole('heading', { name: 'Foto Profil Anda' }).waitFor();
    await t.hal.locator('input[capture="user"]').setInputFiles(await gambarContoh(t.hal));
    await t.hal.getByRole('button', { name: 'Simpan Foto' }).click();
    await t.hal.getByRole('link', { name: 'Lanjut ke Beranda' }).click();
    await tunggu(t.hal, 'tahfizh', 'beranda');
    assert.equal(await t.hal.locator('.kartu-pengingat').count(), 0);
    assert.ok(sheet(s, 'Pegawai').find((x) => x.id === d.tahfizh).foto_id);
    assert.deepEqual(t.masalah, []);
    await t.tutup();
  });

  test('unggah foto gagal bisa dicoba lagi tanpa foto ganda', async () => {
    const { s, d } = u.dataBaru(['akunImam']);
    const t = await u.buka('hp');
    await masuk(t.hal, d.akunImam);
    await pilihMenu(t.hal, 'hp', 'wali', 'akun');
    await t.hal.locator('input[data-foto-berkas^="unggah:santri"]').setInputFiles(await gambarContoh(t.hal));
    await t.hal.locator('dialog canvas').waitFor();
    // Setiap balasan hilang setelah server memprosesnya (Chrome pun mengulang sendiri).
    sim.gangguan = { jenis: 'hilang', sisa: 99, action: 'fotoSimpan' };
    await t.hal.getByRole('button', { name: 'Simpan Foto' }).click();
    await t.hal.getByRole('button', { name: 'Coba Lagi' }).waitFor();
    sim.gangguan = null;
    await t.hal.getByRole('button', { name: 'Coba Lagi' }).click();
    await toast(t.hal, 'Foto tersimpan.');
    assert.equal(sheet(s, 'Foto').filter((x) => !x.dihapus).length, 1);
    await t.hal.locator('[data-foto-akun] img[data-foto]').waitFor();
    await t.hal.locator('[data-foto-akun]').getByText('Ganti Foto').waitFor();
    assert.deepEqual(P.tanpaJaringan(t.masalah), []);
    await t.tutup();
  });
});

describe('Password dan penguncian', () => {
  test('lima kali salah mengunci akun, termasuk untuk password yang benar', async () => {
    const { d } = u.dataBaru(['akunHasan']);
    const t = await u.buka('hp');
    await isiMasuk(t.hal, { username: d.akunHasan.username, password: 'keliru1' });
    for (let i = 2; i <= 4; i++) {
      await t.hal.locator('[data-pesan] .peringatan-merah').waitFor();
      await t.hal.locator('#password').fill('keliru' + i);
      await t.hal.getByRole('button', { name: 'Masuk', exact: true }).click();
      await t.hal.getByRole('button', { name: 'Masuk', exact: true }).waitFor();
    }
    await t.hal.locator('#password').fill('keliru5');
    await t.hal.getByRole('button', { name: 'Masuk', exact: true }).click();
    await t.hal.locator('[data-pesan] .peringatan-kuning', { hasText: 'Akun terkunci' }).waitFor();
    await potret(t.hal, 'alur-terkunci', true);
    await t.hal.locator('#password').fill(d.akunHasan.password);
    await t.hal.getByRole('button', { name: 'Masuk', exact: true }).click();
    await t.hal.getByRole('button', { name: 'Masuk', exact: true }).waitFor();
    await t.hal.locator('[data-pesan] .peringatan-kuning', { hasText: 'Coba lagi dalam' }).waitFor();
    assert.equal(await t.hal.evaluate(() => window.App.sesi.ambil()), null);
    await t.tutup();
  });

  test('ganti password di Akun: yang lama diperiksa, perangkat lain dikeluarkan', async () => {
    const { d } = u.dataBaru(['akun_musyrif']);
    const a = await u.buka('hp');
    const b = await u.buka('desktop');
    await masuk(a.hal, d.akun_musyrif);
    await masuk(b.hal, d.akun_musyrif);
    await pilihMenu(a.hal, 'hp', 'musyrif', 'akun');
    const form = a.hal.locator('[data-form-password]:visible');
    await form.locator('#lama').fill('bukan-ini');
    await form.locator('#baru').fill('sandi-baru-1');
    await form.locator('#ulang').fill('sandi-baru-1');
    await form.getByRole('button', { name: 'Simpan', exact: true }).click();
    await galatDi(a.hal, 'Password lama salah.');
    await form.locator('#lama').fill(d.akun_musyrif.password);
    await form.getByRole('button', { name: 'Simpan', exact: true }).click();
    await toast(a.hal, 'Password tersimpan.');
    assert.equal(await form.locator('#baru').inputValue(), '');
    await a.hal.reload();
    await tunggu(a.hal, 'musyrif', 'akun');
    assert.equal((await a.hal.evaluate(() => window.App.api.baca('sesiSaya'))).success, true);
    await keluarPaksa(b.hal);
    await masuk(b.hal, { username: d.akun_musyrif.username, password: 'sandi-baru-1' });
    await a.tutup(); await b.tutup();
  });

  test('pegawai menyimpan alamatnya sendiri', async () => {
    const { s, d } = u.dataBaru(['akun_tahfizh']);
    const t = await u.buka('hp');
    await masuk(t.hal, d.akun_tahfizh);
    await pilihMenu(t.hal, 'hp', 'tahfizh', 'akun');
    await t.hal.locator('#akun-alamat:enabled').fill('Jalan Melati 7');
    await t.hal.getByRole('button', { name: 'Simpan Alamat' }).click();
    await toast(t.hal, 'Alamat tersimpan.');
    assert.equal(sheet(s, 'Pegawai').find((x) => x.id === d.tahfizh).alamat, 'Jalan Melati 7');
    await t.hal.reload();
    await tunggu(t.hal, 'tahfizh', 'akun');
    await t.hal.waitForFunction(() => document.querySelector('#akun-alamat')?.value === 'Jalan Melati 7');
    await t.tutup();
  });
});

describe('Admin: data induk', () => {
  let s; let d; let t;
  before(async () => {
    ({ s, d } = u.dataBaru());
    t = await u.buka('desktop');
    await masuk(t.hal, d.admin);
  });
  after(async () => { await t?.tutup(); });
  const form = () => t.hal.locator('form.tata-form:visible');
  const simpan = () => form().locator('[type=submit]').click();

  test('Admin pertama masuk dengan password dari setup dan wajib menggantinya', async () => {
    const baru = buatServer();
    const lama = sim.unit.putra;
    sim.unit.putra = baru;
    try {
      const a = await u.buka('desktop');
      await isiMasuk(a.hal, { username: 'admin', password: baru.sementara() });
      await gantiPertama(a.hal, 'sandi-admin-1');
      await a.hal.waitForFunction(() => ['#/foto', '#/admin/dasbor'].includes(location.hash));
      await pergi(a.hal, '#/admin/data-induk/santri');
      await a.hal.getByText('Belum ada santri').waitFor();
      await periksaTampilan(a.hal, 'data induk kosong');
      assert.deepEqual(a.masalah, []);
      await a.tutup();
    } finally { sim.unit.putra = lama; }
  });

  test('tambah santri dengan wali baru dan foto: kartu akun tampil, bisa dicetak, dan bisa dipakai masuk', async () => {
    await pergi(t.hal, '#/admin/data-induk/santri');
    await t.hal.getByRole('link', { name: 'Tambah' }).click();
    await form().waitFor();
    await simpan();
    await galatDi(t.hal, 'Nama lengkap wajib diisi.');
    await t.hal.locator('#nama').fill('Fikri Ramadhan');
    await simpan();
    await galatDi(t.hal, 'Nama wali wajib diisi.');
    await t.hal.locator('#wali_nama').fill('Abdul Somad');
    await t.hal.locator('#wali_no_wa').fill('abc');
    await simpan();
    await form().locator('.galat-isian:visible, [aria-invalid="true"]').first().waitFor();
    assert.equal(await t.hal.locator('#wali_no_wa').getAttribute('aria-invalid'), 'true');
    await t.hal.locator('#wali_no_wa').fill('0812-0000-0099');
    // Kelas kitab tidak dipilih di sini: kelas dan anggotanya diatur di menu Supreme.
    await form().getByText('Kelas kitab diatur di menu Supreme.').waitFor();
    await t.hal.locator('#halaqah_id').selectOption(d.h1);
    await t.hal.locator('input[data-foto-berkas^="form:santri"]:visible, [data-foto-form] input[type=file]').first().setInputFiles(await gambarContoh(t.hal));
    await t.hal.getByRole('button', { name: 'Pakai Foto' }).click();
    await t.hal.locator('[data-foto-form] img[alt=""]').waitFor();
    await simpan();
    const kartu = t.hal.locator('[data-kartu-akun]');
    await kartu.waitFor();
    const akun = { username: await kartu.locator('[data-username]').textContent(), password: await kartu.locator('[data-sandi]').textContent() };
    assert.equal(akun.username, 'wali.fikri');
    assert.ok(akun.password.length >= 8);
    // Menekan latar atau Esc tidak membuang password yang hanya tampil sekali.
    await t.hal.keyboard.press('Escape');
    await t.hal.mouse.click(5, 5);
    assert.equal(await kartu.count(), 1);
    await potret(t.hal, 'alur-kartu-akun');
    await t.hal.evaluate(() => { window.print = () => { window.__cetak = document.getElementById('cetak').textContent; }; });
    await t.hal.getByRole('button', { name: 'Cetak' }).click();
    assert.match(await t.hal.evaluate(() => window.__cetak), /wali\.fikri/);
    await t.hal.emulateMedia({ media: 'print' });
    assert.equal(await t.hal.locator('#app').isVisible(), false);
    assert.equal(await t.hal.locator('dialog').isVisible(), false);
    assert.equal(await t.hal.locator('#cetak').isVisible(), true);
    await potret(t.hal, 'alur-kartu-cetak');
    await t.hal.emulateMedia({ media: 'screen' });
    await t.hal.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    assert.equal(await t.hal.locator('#cetak').count(), 0);
    await t.hal.locator('dialog').getByRole('button', { name: 'Tutup', exact: true }).last().click();
    await baris(t.hal, 'Fikri Ramadhan').locator('img[data-foto]').waitFor();
    assert.match(await baris(t.hal, 'Fikri Ramadhan').textContent(), /Al-Fatih/);
    // Password tidak tersimpan di perangkat maupun di log.
    const jejak = await t.hal.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + document.body.innerHTML);
    assert.equal(jejak.includes(akun.password), false);
    assert.equal(JSON.stringify(sheet(s, 'Akun')).includes(akun.password), false);

    const wali = await u.buka('hp');
    await isiMasuk(wali.hal, akun);
    await gantiPertama(wali.hal);
    // Foto sudah diunggah Admin, jadi wali langsung ke Beranda.
    await tunggu(wali.hal, 'wali', 'beranda');
    await wali.hal.getByText('Fikri Ramadhan').locator('visible=true').first().waitFor();
    await wali.hal.locator('img[data-foto]:visible').first().waitFor();
    await wali.tutup();
  });

  test('adik memakai wali yang sudah ada tanpa akun baru', async () => {
    await pergi(t.hal, '#/admin/data-induk/santri/baru');
    await form().waitFor();
    await t.hal.locator('#nama').fill('Ghani Fauzi');
    await form().getByText('Wali yang sudah ada').click();
    await simpan();
    await galatDi(t.hal, 'Pilih wali.');
    await t.hal.locator('#wali_id').selectOption(d.waliHasan);
    await simpan();
    await toast(t.hal, 'Data Ghani Fauzi tersimpan.');
    await baris(t.hal, 'Ghani Fauzi').waitFor();
    assert.equal(await t.hal.locator('[data-kartu-akun]').count(), 0);
    await pergi(t.hal, '#/admin/data-induk/wali');
    await baris(t.hal, 'Hasan Basri').getByText('Ahmad Fauzi, Bilal Fauzi, Ghani Fauzi').waitFor();
  });

  test('ubah santri; isian yang belum disimpan tidak hilang diam-diam', async () => {
    await pergi(t.hal, '#/admin/data-induk/santri');
    await baris(t.hal, 'Ahmad Fauzi').getByRole('link', { name: 'Ubah' }).click();
    await form().locator('#nama').waitFor();
    await t.hal.locator('#panggilan').fill('Mad');
    await form().getByRole('button', { name: 'Batal' }).click();
    await t.hal.getByRole('heading', { name: 'Buang isian?' }).waitFor();
    await t.hal.locator('dialog').getByRole('button', { name: 'Batal' }).click();
    // Pindah menu lalu kembali: isian masih ada.
    await pilihMenu(t.hal, 'desktop', 'admin', 'akun');
    await pergi(t.hal, '#/admin/data-induk/santri/' + d.ahmad);
    assert.equal(await t.hal.locator('#panggilan').inputValue(), 'Mad');
    await t.hal.locator('#nis').fill('002');
    await simpan();
    await t.hal.locator('#nis[aria-invalid="true"]').waitFor();
    await t.hal.locator('#nis').fill('001');
    await t.hal.locator('#total_juz').fill('3');
    await t.hal.locator('#asrama_id').selectOption(d.r2);
    await simpan();
    await toast(t.hal, 'Data Ahmad Fauzi tersimpan.');
    await t.hal.waitForFunction(() => location.hash === '#/admin/data-induk/santri');
    assert.match(await baris(t.hal, 'Ahmad Fauzi').textContent(), /Umar.*3/s);
    assert.equal(sheet(s, 'Santri').find((x) => x.id === d.ahmad).panggilan, 'Mad');
  });

  test('balasan hilang saat menyimpan: Kirim Ulang tidak membuat data ganda', async () => {
    await pergi(t.hal, '#/admin/data-induk/santri/baru');
    await form().locator('#nama').fill('Harun Yahya');
    await t.hal.locator('#wali_nama').fill('Yahya');
    await t.hal.locator('#wali_no_wa').fill('081200000088');
    sim.gangguan = { jenis: 'hilang', sisa: 99, action: 'santriSimpan' };
    await simpan();
    await form().getByRole('button', { name: 'Kirim Ulang' }).waitFor();
    sim.gangguan = null;
    assert.equal(await t.hal.locator('#nama').inputValue(), 'Harun Yahya');
    await form().getByRole('button', { name: 'Kirim Ulang' }).click();
    await t.hal.locator('[data-kartu-akun]').waitFor();
    const password = await t.hal.locator('[data-sandi]').textContent();
    const username = await t.hal.locator('[data-username]').textContent();
    assert.equal(sheet(s, 'Santri').filter((x) => x.nama === 'Harun Yahya').length, 1);
    assert.equal(sheet(s, 'Wali').filter((x) => x.nama === 'Yahya').length, 1);
    assert.equal(s.masuk(username, password).success, true, 'password pada kartu berlaku');
    await t.hal.locator('dialog').getByRole('button', { name: 'Tutup', exact: true }).last().click();
  });

  test('foto gagal terunggah setelah data tersimpan: bisa dicoba lagi dari daftar', async () => {
    await pergi(t.hal, '#/admin/data-induk/santri/' + d.bilal);
    await form().locator('#nama').waitFor();
    await t.hal.locator('[data-foto-form]:visible input[type=file]').setInputFiles(await gambarContoh(t.hal));
    await t.hal.getByRole('button', { name: 'Pakai Foto' }).click();
    sim.gangguan = { jenis: 'html', sisa: 99, action: 'fotoSimpan' };
    await simpan();
    await t.hal.getByText('Data Bilal Fauzi tersimpan, tetapi fotonya belum terunggah.').waitFor();
    sim.gangguan = null;
    await t.hal.getByRole('button', { name: 'Coba Lagi' }).click();
    await baris(t.hal, 'Bilal Fauzi').locator('img[data-foto]').waitFor();
    assert.equal(await t.hal.getByText('fotonya belum terunggah').count(), 0);
    assert.ok(sheet(s, 'Santri').find((x) => x.id === d.bilal).foto_id);
  });

  test('tambah pegawai dua peran: akun dibuat, penugasan tampil, portal bisa dipilih', async () => {
    await pergi(t.hal, '#/admin/data-induk/pegawai/baru');
    await form().locator('#nama').fill('Umair Said');
    await t.hal.locator('#no_wa').fill('081300000077');
    await simpan();
    await form().locator('[role=alert]:visible, .galat-isian:visible').first().waitFor();
    await form().getByText('Ustadz Tahfizh', { exact: true }).click();
    await form().getByText('Musyrif', { exact: true }).click();
    await form().getByText('Dipegang Ust. Hamzah Ali').waitFor();
    await form().locator('[data-tugas="ustadz_tahfizh"]').getByText('An-Nur').click();
    await form().locator('[data-tugas="musyrif"]').getByText('Umar').click();
    assert.equal(await form().locator('[type=submit]').textContent().then((x) => x.trim()), 'Simpan dan Buat Akun');
    await periksaTampilan(t.hal, 'form pegawai terisi');
    await simpan();
    const kartu = t.hal.locator('[data-kartu-akun]');
    await kartu.waitFor();
    const akun = { username: await kartu.locator('[data-username]').textContent(), password: await kartu.locator('[data-sandi]').textContent() };
    await t.hal.locator('dialog').getByRole('button', { name: 'Tutup', exact: true }).last().click();
    await baris(t.hal, 'Umair Said').getByText('Musyrif').waitFor();
    await pergi(t.hal, '#/admin/data-induk/halaqah');
    await baris(t.hal, 'An-Nur').getByText('Umair Said').waitFor();

    const p = await u.buka('hp');
    await isiMasuk(p.hal, akun);
    await gantiPertama(p.hal);
    await p.hal.getByRole('link', { name: 'Nanti Saja' }).click();
    await p.hal.getByRole('heading', { name: 'Pilih portal' }).waitFor();
    assert.equal(await p.hal.locator('main a.kartu').count(), 2);
    await p.hal.locator('a[href="#/tahfizh"]').click();
    await p.hal.locator('[data-binaan]').getByText('Bilal Fauzi').waitFor();
    await p.tutup();
  });

  test('halaqah, asrama, dan wali lewat dialog', async () => {
    const dialog = t.hal.locator('dialog');
    await pergi(t.hal, '#/admin/data-induk/halaqah');
    await t.hal.locator('[data-tambah]').click();
    await dialog.getByRole('button', { name: 'Simpan' }).click();
    await galatDi(t.hal, 'Nama halaqah wajib diisi.');
    await dialog.locator('#dlg-nama').fill('Al-Furqan');
    await dialog.locator('#dlg-ustadz_id').selectOption(d.tahfizh);
    await dialog.getByRole('button', { name: 'Simpan' }).click();
    await baris(t.hal, 'Al-Furqan').getByText('Ust. Hamzah Ali').waitFor();
    await t.hal.locator('[data-tambah]').click();
    await dialog.locator('#dlg-nama').fill('al-furqan');
    await dialog.getByRole('button', { name: 'Simpan' }).click();
    await dialog.locator('[aria-invalid="true"]').waitFor();
    await dialog.getByRole('button', { name: 'Batal' }).click();

    await pergi(t.hal, '#/admin/data-induk/asrama');
    await baris(t.hal, 'Umar').getByRole('button', { name: 'Ubah' }).click();
    await dialog.getByText('Zaid Harits').click();
    await dialog.getByRole('button', { name: 'Simpan' }).click();
    await baris(t.hal, 'Umar').getByText('Zaid Harits').waitFor();

    await pergi(t.hal, '#/admin/data-induk/wali');
    await baris(t.hal, 'Imam Syafi').getByRole('button', { name: 'Ubah' }).click();
    await dialog.locator('#dlg-wali_no_wa').fill('081255555555');
    await dialog.getByRole('button', { name: 'Simpan' }).click();
    await baris(t.hal, 'Imam Syafi').getByText('081255555555').waitFor();
    assert.equal(sheet(s, 'Wali').find((x) => x.nama === 'Imam Syafi').no_wa.replace(/^'/, ''), '081255555555');
  });

  test('sembunyikan: yang masih dipakai kembali tampil, yang bebas hilang', async () => {
    await pergi(t.hal, '#/admin/data-induk/halaqah');
    await baris(t.hal, 'Al-Fatih').getByRole('button', { name: 'Sembunyikan' }).click();
    await t.hal.locator('dialog [data-ya]').click();
    await t.hal.locator('.toast-gagal, .toast').filter({ hasText: 'santri' }).first().waitFor();
    await baris(t.hal, 'Al-Fatih').waitFor();
    await pergi(t.hal, '#/admin/data-induk/halaqah');
    await baris(t.hal, 'Al-Furqan').getByRole('button', { name: 'Sembunyikan' }).click();
    await t.hal.locator('dialog [data-ya]').click();
    await toast(t.hal, 'Al-Furqan disembunyikan.');
    assert.equal(await baris(t.hal, 'Al-Furqan').count(), 0);
    await t.hal.reload();
    await t.hal.locator('h1:visible').waitFor();
    await tenang(t.hal);
    await baris(t.hal, 'Al-Fatih').waitFor();
    assert.equal(await baris(t.hal, 'Al-Furqan').count(), 0);
  });

  test('cari, filter status, belum ada foto, dan halaman', async () => {
    for (let i = 1; i <= 22; i++) s.santri({ nama: 'Santri Tambahan ' + String(i).padStart(2, '0'), wali_id: d.waliHasan });
    await t.hal.evaluate(() => window.App.api.basi());
    await pergi(t.hal, '#/admin/data-induk/santri');
    await t.hal.reload();
    await t.hal.locator('h1:visible').waitFor();
    await tenang(t.hal);
    const isi = t.hal.locator('.halaman:not([hidden]) .tabel tbody tr');
    await t.hal.getByText(/1–20 dari \d+/).waitFor();
    assert.equal(await isi.count(), 20);
    await t.hal.getByRole('button', { name: 'Halaman berikutnya' }).click();
    await t.hal.getByText(/21–\d+ dari/).waitFor();
    await periksaTampilan(t.hal, 'halaman dua');
    const cari = t.hal.locator('[data-cari]:visible');
    await cari.fill('fauzi');
    await t.hal.getByText('1–3 dari 3').waitFor();
    await cari.fill('tidak mungkin ada');
    await t.hal.getByText('Tidak ada yang cocok').waitFor();
    await cari.fill('');
    await t.hal.getByText('Belum ada foto', { exact: true }).locator('visible=true').click();
    await cari.fill('fauzi');
    await t.hal.getByText('1–2 dari 2').waitFor(); // Bilal sudah punya foto
    await t.hal.locator('[data-status]:visible').selectOption('Lulus');
    await t.hal.getByText('Tidak ada yang cocok').waitFor();
    assert.deepEqual(P.tanpaJaringan(t.masalah), []);
  });
});

describe('Admin: akun', () => {
  let s; let d; let t;
  before(async () => {
    ({ s, d } = u.dataBaru(['akunHasan', 'akun_tahfizh']));
    t = await u.buka('desktop');
    await masuk(t.hal, d.admin);
    await pergi(t.hal, '#/admin/akun');
  });
  after(async () => { await t?.tutup(); });

  test('daftar akun: akun sendiri tanpa tombol, bisa dicari', async () => {
    await baris(t.hal, 'wali.ahmad').waitFor();
    assert.equal(await baris(t.hal, 'Admin Pondok').getByRole('button').count(), 0);
    await periksaTampilan(t.hal, 'akun');
    await t.hal.locator('[data-cari]:visible').fill('hamzah');
    await t.hal.getByText('1–1 dari 1').waitFor();
    await t.hal.locator('[data-cari]:visible').fill('');
    await t.hal.getByText(/dari 6/).waitFor();
  });

  test('reset password: pemilik dikeluarkan dan memakai password baru yang wajib diganti', async () => {
    const wali = await u.buka('hp');
    await masuk(wali.hal, d.akunHasan);
    sim.gangguan = { jenis: 'hilang', sisa: 99, action: 'akunReset' };
    await baris(t.hal, 'wali.ahmad').getByRole('button', { name: 'Reset Password' }).click();
    await t.hal.locator('dialog [data-ya]').click();
    await t.hal.getByRole('button', { name: 'Coba Lagi' }).waitFor();
    sim.gangguan = null;
    await t.hal.getByRole('button', { name: 'Coba Lagi' }).click();
    const kartu = t.hal.locator('[data-kartu-akun]');
    await kartu.waitFor();
    const password = await kartu.locator('[data-sandi]').textContent();
    await t.hal.locator('dialog').getByRole('button', { name: 'Tutup', exact: true }).last().click();
    await baris(t.hal, 'wali.ahmad').getByText('Ya', { exact: true }).waitFor();
    await keluarPaksa(wali.hal);
    await isiMasuk(wali.hal, d.akunHasan);
    await wali.hal.locator('[data-pesan] .peringatan-merah').waitFor();
    await isiMasuk(wali.hal, { username: d.akunHasan.username, password });
    await wali.hal.getByRole('heading', { name: 'Ganti Password' }).waitFor();
    await wali.tutup();
  });

  test('nonaktifkan lalu aktifkan', async () => {
    const ustadz = await u.buka('hp');
    await masuk(ustadz.hal, d.akun_tahfizh);
    await baris(t.hal, 'hamzah').getByRole('button', { name: 'Nonaktifkan' }).click();
    await t.hal.locator('dialog [data-ya]').click();
    await toast(t.hal, 'Akun dinonaktifkan.');
    await baris(t.hal, 'hamzah').getByText('Dinonaktifkan Admin').waitFor();
    await keluarPaksa(ustadz.hal);
    await isiMasuk(ustadz.hal, d.akun_tahfizh);
    await ustadz.hal.locator('[data-pesan] .peringatan-merah', { hasText: 'tidak aktif' }).waitFor();
    await baris(t.hal, 'hamzah').getByRole('button', { name: 'Aktifkan' }).click();
    await toast(t.hal, 'Akun diaktifkan.');
    await masuk(ustadz.hal, d.akun_tahfizh);
    await tunggu(ustadz.hal, 'tahfizh', 'beranda');
    await ustadz.tutup();
  });

  test('perubahan status yang gagal dikembalikan', async () => {
    sim.gangguan = { jenis: 'html', sisa: 99, action: 'akunStatus' };
    await baris(t.hal, 'hamzah').getByRole('button', { name: 'Nonaktifkan' }).click();
    await t.hal.locator('dialog [data-ya]').click();
    await toast(t.hal, 'Server sedang bermasalah');
    sim.gangguan = null;
    await baris(t.hal, 'hamzah').getByRole('button', { name: 'Nonaktifkan' }).waitFor();
    assert.equal(sheet(s, 'Akun').find((x) => x.username.startsWith('hamzah')).dinonaktifkan || false, false);
  });
});
