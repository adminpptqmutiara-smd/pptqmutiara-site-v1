'use strict';
/** Uji tahap 8 di Chrome: landing page publik dan Pengaturan Global di HP dan desktop. */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const P = require('./lib/peramban');
const { buatServer, jpeg } = require('./lib/bantu');
const { masuk, tunggu, pergi, tenang, periksaTampilan, periksaMuat, potret, gambarContoh, tanpaJaringan } = P;

let u;
before(async () => { u = await P.siapkan(); });
after(async () => { await u?.selesai(); });

const sampai = async (fungsi, pesan) => {
  for (let i = 0; i < 100; i++) { if (await fungsi()) return; await new Promise((r) => setTimeout(r, 100)); }
  assert.fail(pesan);
};
const toast = (hal, teks) => hal.locator('.toast', { hasText: teks }).first().waitFor();
const dalamHalaman = (hal) => hal.locator('.halaman:not([hidden])');
const dialogDari = (hal) => hal.locator('dialog.dialog');
const pilihBerkas = (lokator, berkas) => lokator.setInputFiles(berkas);
const gambarTerbuka = (hal, pemilih) => hal.waitForFunction((p) => {
  const g = [...document.querySelectorAll(p)];
  return g.length && g.every((x) => x.complete && x.naturalWidth > 0);
}, pemilih);

async function cek(hal, nama, penuh = true) {
  await tenang(hal);
  await periksaTampilan(hal, nama);
  if (await hal.locator('dialog.dialog').count()) await periksaMuat(hal, 'dialog.dialog', nama);
  await potret(hal, nama, penuh);
}

/** Tautan gambar Drive dijawab dengan berkas yang tersimpan di simulator; bisa dimatikan untuk uji cadangan. */
async function tiruDrive(konteks, s, keadaan = { mati: false }) {
  await konteks.route(/drive\.google\.com/, (r) => {
    const berkas = s.berkas.get(new URL(r.request().url()).searchParams.get('id'));
    if (keadaan.mati || !berkas || berkas.akses !== 'ANYONE_WITH_LINK') return r.fulfill({ status: 403, body: '' });
    return r.fulfill({ status: 200, contentType: 'image/jpeg', body: berkas.blob.data });
  });
}

/** Foto contoh sungguhan (JPEG buatan browser) ditaruh di Drive tiruan setelah lolos pemeriksaan server. */
async function pasangGambar(hal, s, a, sasaran, lebar = 1280, tinggi = 720, warna = 262) {
  const b64 = await hal.evaluate(([w, h, rona]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    const l = g.createLinearGradient(0, 0, w, h); l.addColorStop(0, `hsl(${rona},70%,72%)`); l.addColorStop(1, `hsl(${rona + 40},60%,40%)`);
    g.fillStyle = l; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(w * (i + 1) / 8, h * 0.58, h * 0.09, 0, 7); g.fill(); g.fillRect(w * (i + 1) / 8 - h * 0.1, h * 0.69, h * 0.2, h * 0.31); }
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  }, [lebar, tinggi, warna]);
  const id = s.harus(a, 'situsGambar', { ...sasaran, foto: jpeg(lebar, tinggi), izin: true }).fotoId;
  const berkasId = JSON.parse(s.jalankan(`dbReset_(); JSON.stringify(dbSemua_('Foto').filter(function (f) { return f.id === '${id}'; })[0].berkas_id)`));
  s.berkas.get(berkasId).blob.data = Buffer.from(b64, 'base64');
  return id;
}

/** Isi landing selengkap mungkin, untuk memeriksa semua bagian. */
async function isiLanding(hal, s, d) {
  const a = s.admin();
  const bagian = (kode, judul, lain) => s.harus(a, 'bagianSimpan', { bagian: kode, judul, tampil: true, ...lain });
  const butir = (b, judul, lain, jenis = 'item') => s.harus(a, 'butirSimpan', { bagian: b, jenis, judul, tampil: true, ...lain }).id;
  bagian('profil', 'Pondok Tahfidz yang Menumbuhkan Adab', { isi: 'LPTQ Mutiara Shirotol Mustaqim membina santri putra dan putri untuk menghafal, memahami, dan mengamalkan Al-Qur\'an.\n\nContoh isi untuk uji tampilan.' });
  butir('profil', 'Santri mukim', { label: '120' });
  butir('profil', 'Halaqah', { label: '8' });
  bagian('kurikulum', 'Kurikulum Tahfidz dan Diniyah', {});
  butir('kurikulum', '04.30 - 06.00', { isi: 'Halaqah subuh: setoran hafalan baru', label: 'Ustadz tahfizh' }, 'jadwal');
  butir('kurikulum', '16.00 - 17.30', { isi: "Taklim kitab dan murajaah", label: 'Ustadz taklim' }, 'jadwal');
  bagian('struktur', 'Pengurus Pondok', {});
  const urus = (nama, jabatan, atasan_id) => s.harus(a, 'pengurusSimpan', { nama, jabatan, atasan_id, tampil: true }).id;
  const mudir = urus('Ustadz Abdul Hamid Contoh', 'Mudir Pondok');
  const akademik = urus('Ustadz Salman Contoh', 'Kepala Bidang Akademik', mudir);
  urus('Ustadz Anas Contoh', 'Kepala Bidang Kesantrian', mudir);
  urus('Ustadz Zaid Contoh', 'Koordinator Tahfizh', akademik);
  bagian('alumni', 'Jejak Alumni', {});
  s.harus(a, 'alumniSimpan', { nama: 'Alumni Contoh Satu', angkatan: '2024', capaian: 'Hafal 30 juz', kegiatan: 'Melanjutkan studi', izin_tampil: true });
  s.harus(a, 'alumniSimpan', { nama: 'Alumni Tanpa Izin', angkatan: '2023', capaian: '20 juz', izin_tampil: false });
  bagian('galeri', 'Kegiatan Terbaru', {});
  const g1 = butir('galeri', 'Halaqah pagi di serambi masjid', { label: 'Kegiatan', isi: 'Contoh berita kegiatan.' });
  butir('galeri', 'Pengumuman jadwal liburan', { label: 'Pengumuman', isi: 'Contoh pengumuman tanpa foto.', tautan: 'https://contoh.invalid/berita-yang-alamatnya-sangat-panjang-sekali' });
  bagian('pendaftaran', 'Penerimaan Santri Baru', { isi: 'Informasi pendaftaran disampaikan panitia.', label: 'Gelombang 1', tautan: '081234567890' });
  butir('pendaftaran', 'Syarat', { isi: 'Mampu membaca Al-Qur\'an\nSurat izin orang tua' });
  bagian('kontak', 'Hubungi Kami', { tautan: 'https://maps.google.com/?q=contoh' });
  butir('kontak', 'Alamat', { isi: 'Jalan Contoh Nomor 1' });
  butir('kontak', 'Surel', { isi: 'sekretariat.pondok.dengan.nama.panjang@contoh.invalid' });
  bagian('sosmed', 'Media Sosial', {});
  butir('sosmed', 'Instagram', { tautan: 'https://instagram.com/contoh' });
  butir('sosmed', 'YouTube', { tautan: 'https://youtube.com/@contoh' });
  const foto = {
    beranda: await pasangGambar(hal, s, a, { bagian: 'beranda' }, 1200, 900, 258),
    profil: await pasangGambar(hal, s, a, { bagian: 'profil' }, 1280, 720, 170),
    galeri: await pasangGambar(hal, s, a, { id: g1 }, 1280, 720, 30)
  };
  return { a, mudir, foto };
}

for (const layar of Object.keys(P.LAYAR)) {
  describe('Landing page di layar ' + layar, () => {
    test('semua bagian tampil, tanpa tombol Daftar, navigasi dan tautan bekerja', async () => {
      const { s, d } = u.dataBaru(['akunHasan']);
      const t = await u.buka(layar);
      await tiruDrive(t.konteks, s);
      const hal = t.hal;
      await isiLanding(hal, s, d);
      await hal.goto(u.sim.url + '/');
      await hal.getByRole('heading', { level: 1, name: 'Mutqin dalam Hafalan, Santun dalam Akhlak, Kokoh dalam Ilmu' }).waitFor();
      const kode = ['beranda', 'profil', 'visimisi', 'kurikulum', 'struktur', 'alumni', 'galeri', 'pendaftaran', 'kontak', 'sosmed'];
      for (const k of kode) await hal.locator(`[data-bagian="${k}"]`).first().waitFor();
      // Gambar dimuat malas: gulir sampai bawah lalu pastikan semuanya terbuka.
      for (const img of await hal.locator('img[data-situs-gambar]').all()) await img.scrollIntoViewIfNeeded();
      await gambarTerbuka(hal, 'img[data-situs-gambar]');
      assert.equal(await hal.locator('img[data-situs-gambar]').count(), 3);
      const teks = await hal.locator('body').textContent();
      assert.ok(teks.includes('Alumni Contoh Satu'));
      assert.ok(!teks.includes('Alumni Tanpa Izin'));
      assert.equal(await hal.getByRole('button', { name: /^daftar( sekarang)?$/i }).count(), 0);
      assert.equal(await hal.getByRole('link', { name: /^daftar( sekarang)?$/i }).count(), 0);
      assert.equal(await hal.getByRole('link', { name: /WhatsApp/ }).getAttribute('href'), 'https://wa.me/6281234567890');
      assert.equal(await hal.getByRole('link', { name: 'Buka di Google Maps' }).getAttribute('href'), 'https://maps.google.com/?q=contoh');
      await cek(hal, `${layar}-landing`);

      await hal.evaluate(() => window.scrollTo(0, 0));
      if (layar === 'hp') {
        await hal.getByRole('button', { name: 'Menu' }).click();
        await cek(hal, `${layar}-landing-menu`, false);
        await dialogDari(hal).getByRole('button', { name: 'Kurikulum' }).click();
        await dialogDari(hal).waitFor({ state: 'detached' });
      } else {
        const menu = hal.getByRole('button', { name: 'Kurikulum', exact: true }).first();
        if (await menu.isVisible()) await menu.click();
        else await hal.getByRole('button', { name: 'Pelajari Kurikulum' }).click();
      }
      await sampai(async () => hal.evaluate(() => { const r = document.querySelector('[data-bagian="kurikulum"]').getBoundingClientRect(); return r.top > -5 && r.top < 200; }), 'bagian kurikulum tidak tergulir');
      assert.equal(await hal.evaluate(() => location.hash), '');

      await hal.locator('header').getByRole('link', { name: 'Masuk', exact: true }).click();
      await hal.getByRole('heading', { name: 'Masuk ke Portal' }).waitFor();
      await hal.getByRole('link', { name: 'Beranda Pondok' }).click();
      await hal.locator('[data-bagian="beranda"]').waitFor();

      // Setelah masuk, landing tetap bisa dilihat dan tombolnya menuju portal.
      await pergi(hal, '#/masuk');
      await masuk(hal, d.akunHasan);
      await hal.evaluate(() => { location.hash = '#/situs'; });
      await hal.locator('[data-bagian="beranda"]').waitFor();
      await hal.locator('header').getByRole('link', { name: 'Buka Portal' }).click();
      await tunggu(hal, 'wali', 'beranda');
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('tautan gambar Drive gagal: gambar diambil lewat server', async () => {
      const { s, d } = u.dataBaru();
      const t = await u.buka(layar);
      await tiruDrive(t.konteks, s, { mati: true });
      await isiLanding(t.hal, s, d);
      await t.hal.goto(u.sim.url + '/');
      await t.hal.locator('[data-bagian="beranda"]').waitFor();
      for (const img of await t.hal.locator('img[data-situs-gambar]').all()) await img.scrollIntoViewIfNeeded().catch(() => {});
      await gambarTerbuka(t.hal, 'img[data-situs-gambar]');
      assert.equal(await t.hal.locator('img[data-situs-gambar][src^="data:image/jpeg"]').count(), 3);
      assert.deepEqual(tanpaJaringan(t.masalah), []);
      await t.tutup();
    });
  });

  describe('Pengaturan Global di layar ' + layar, () => {
    async function admin() {
      const { s, d } = u.dataBaru();
      s.admin();
      const t = await u.buka(layar);
      await tiruDrive(t.konteks, s);
      await masuk(t.hal, d.admin);
      await tunggu(t.hal, 'admin', 'dasbor');
      return { s, d, t, hal: t.hal, h: dalamHalaman(t.hal) };
    }
    const pengunjung = async (s) => {
      const t = await u.buka(layar, '/');
      await tiruDrive(t.konteks, s);
      await t.hal.goto(u.sim.url + '/');
      await t.hal.locator('[data-bagian="beranda"]').waitFor();
      return t;
    };

    test('identitas: nama, ikon, dan favicon berpratinjau lalu tampil di landing setelah dimuat ulang', async () => {
      const { s, t, hal, h } = await admin();
      const umum = await pengunjung(s);
      await P.pilihMenu(hal, layar, 'admin', 'pengaturan');
      await h.locator('[name="nama_pondok"]').waitFor();
      await cek(hal, `${layar}-pengaturan-identitas-awal`);
      await h.locator('[name="nama_pondok"]').fill('');
      await h.getByRole('button', { name: 'Simpan Identitas' }).click();
      await h.getByText('Nama pondok wajib diisi.').waitFor();
      await h.locator('[name="nama_pondok"]').fill('LPTQ Contoh Mutiara');
      await pilihBerkas(h.locator('[data-berkas-ikon="ikon"]'), await gambarContoh(hal, 600, 600));
      await h.locator('[data-kartu-ikon="ikon"] img[src^="data:image/"]').waitFor();
      await pilihBerkas(h.locator('[data-berkas-ikon="favicon"]'), await gambarContoh(hal, 300, 500));
      await h.locator('[data-kartu-ikon="favicon"] img[src^="data:image/"]').waitFor();
      assert.equal(await h.locator('[data-pratinjau] img[src^="data:image/"]').count(), 3);
      assert.match(await h.locator('[data-pratinjau]').textContent(), /LPTQ Contoh Mutiara/);
      // Pratinjau tidak mengubah identitas yang sedang berlaku.
      assert.equal(s.api({ action: 'konfigPublik', data: {} }).data.ikon_url, '');
      await cek(hal, `${layar}-pengaturan-identitas`);
      await h.getByRole('button', { name: 'Simpan Identitas' }).click();
      await toast(hal, 'Identitas tersimpan.');
      const konfig = s.api({ action: 'konfigPublik', data: {} }).data;
      assert.ok(konfig.ikon_url.startsWith('data:image/') && konfig.ikon_url.length <= 45000);
      assert.ok(konfig.favicon_url.startsWith('data:image/'));
      assert.equal(konfig.nama_pondok, 'LPTQ Contoh Mutiara');
      await hal.waitForFunction(() => [...document.querySelectorAll('[data-nama-pondok]')].some((el) => el.textContent.trim() === 'LPTQ Contoh Mutiara'));
      assert.equal(await hal.evaluate(() => document.querySelector('link[rel="icon"]').getAttribute('href').startsWith('data:image/')), true);
      assert.ok(await hal.locator('[data-lambang] img[src^="data:image/"], img[data-lambang][src^="data:image/"]').count() > 0, 'lambang navbar ikut berganti');

      // Kriteria PRD: ikon dan favicon tampil di landing setelah dimuat ulang.
      await umum.hal.reload();
      await umum.hal.getByText('LPTQ Contoh Mutiara').first().waitFor();
      await umum.hal.waitForFunction(() => document.querySelector('link[rel="icon"]').getAttribute('href').startsWith('data:image/') && !!document.querySelector('header img[src^="data:image/"]'));
      await cek(umum.hal, `${layar}-landing-identitas-baru`, false);

      await h.getByRole('button', { name: 'Bawaan' }).first().click();
      await h.getByRole('button', { name: 'Simpan Identitas' }).click();
      await sampai(async () => s.api({ action: 'konfigPublik', data: {} }).data.ikon_url === '', 'ikon kembali bawaan');
      assert.ok(s.api({ action: 'konfigPublik', data: {} }).data.favicon_url.startsWith('data:image/'));
      assert.deepEqual(t.masalah, []);
      assert.deepEqual(umum.masalah, []);
      await umum.tutup();
      await t.tutup();
    });

    test('konten landing: saklar, isian, daftar, foto galeri berizin, dan alumni', async () => {
      const { s, t, hal, h } = await admin();
      await pergi(hal, '#/admin/pengaturan/landing');
      await h.locator('.susunan-baris').nth(9).waitFor();
      await cek(hal, `${layar}-pengaturan-landing`);
      const baris = (k) => h.locator(`.susunan-baris[data-bagian="${k}"]`);
      const publik = () => s.api({ action: 'landing', data: {} }).data.bagian;

      await h.locator('[data-bagian="galeri"] .susunan-pilih').click();
      await h.locator('[data-form-bagian="galeri"]').waitFor();
      await baris('galeri').locator('.saklar').click();
      await toast(hal, 'Bagian ditampilkan.');
      await baris('galeri').getByText('Belum ada isinya').waitFor();
      assert.equal(await h.locator('[data-form-bagian="galeri"] [name="tampil"]').isChecked(), true);

      // Ketikan yang belum disimpan tidak tertimpa saat data diperbarui.
      await h.locator('[data-form-bagian="galeri"] [name="judul"]').fill('Galeri Kami');
      await h.getByRole('button', { name: /^Tambah (Foto|Berita|Butir|Galeri)/i }).click();
      const dialog = dialogDari(hal);
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await dialog.locator('.pesan-galat, [aria-invalid="true"]').first().waitFor();
      await dialog.locator('[name="judul"]').fill('Panen hafalan bulanan');
      await cek(hal, `${layar}-pengaturan-landing-butir`, false);
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await toast(hal, 'Sudah ditambahkan.');
      await h.locator('.butir-baris').first().waitFor();
      assert.equal(await h.locator('[data-form-bagian="galeri"] [name="judul"]').inputValue(), 'Galeri Kami');
      await baris('galeri').getByText('Tampil', { exact: true }).waitFor();

      await pilihBerkas(h.locator('[data-gambar-butir]'), await gambarContoh(hal, 2000, 1200));
      await dialog.getByRole('button', { name: 'Unggah' }).click();
      await dialog.getByText('Centang pernyataan izin publikasi lebih dulu.').waitFor();
      await gambarTerbuka(hal, 'dialog .gambar-bukti');
      await cek(hal, `${layar}-pengaturan-landing-izin`, false);
      await dialog.locator('[name="izin"]').check();
      await dialog.getByRole('button', { name: 'Unggah' }).click();
      await toast(hal, 'Gambar terpasang.');
      await gambarTerbuka(hal, '.butir-foto img');
      await h.locator('[data-form-bagian="galeri"]').getByRole('button', { name: 'Simpan Bagian' }).click();
      await toast(hal, 'Bagian tersimpan.');
      const galeri = publik().find((b) => b.kode === 'galeri');
      assert.equal(galeri.judul, 'Galeri Kami');
      assert.ok(galeri.item[0].gambar.id);
      await cek(hal, `${layar}-pengaturan-landing-galeri`);

      // Urutan bagian.
      await baris('visimisi').getByRole('button', { name: /^Turunkan/ }).click();
      await sampai(async () => (await h.locator('.susunan-baris').nth(2).getAttribute('data-bagian')) !== 'visimisi' || (await h.locator('.susunan-baris').nth(3).getAttribute('data-bagian')) === 'visimisi', 'urutan bagian');

      await pergi(hal, '#/admin/pengaturan/landing/alumni');
      await h.getByRole('button', { name: 'Tambah Alumni' }).click();
      await dialog.locator('[name="nama"]').fill('Alumni Uji Panjang Sekali Namanya');
      await dialog.locator('[name="angkatan"]').fill('2025');
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await toast(hal, 'Alumni ditambahkan.');
      await h.getByRole('button', { name: 'Ubah Alumni Uji Panjang Sekali Namanya' }).waitFor();
      await periksaMuat(hal, '.halaman:not([hidden]) [data-alumni-tabel]', 'tabel alumni');
      for (const kartu of await h.locator('[data-bagian-lain] > .kartu').all()) {
        assert.ok(await kartu.evaluate((x) => x.scrollWidth <= x.clientWidth + 1), 'isi kartu tidak melebar');
      }
      assert.ok(await h.locator('[data-alumni-tabel]').evaluate((el) => [el, ...el.querySelectorAll('*')]
        .filter((x) => getComputedStyle(x).overflowX === 'auto').every((x) => x.scrollWidth <= x.clientWidth + 1)), 'tombol di tabel alumni tidak terpotong');
      await cek(hal, `${layar}-pengaturan-landing-alumni`);
      await h.getByRole('button', { name: 'Hapus Alumni Uji Panjang Sekali Namanya' }).click();
      await dialog.getByRole('button', { name: 'Hapus' }).click();
      await h.getByText('Belum ada alumni').waitFor();

      // Pratinjau membuka landing; kembali ke pengaturan tetap bekerja.
      await pergi(hal, '#/admin/pengaturan/landing/galeri');
      await h.getByRole('link', { name: 'Pratinjau' }).click();
      await hal.locator('[data-bagian="galeri"]').getByText('Panen hafalan bulanan').waitFor();
      await hal.evaluate(() => { location.hash = '#/admin/pengaturan/landing/galeri'; });
      await dalamHalaman(hal).locator('.butir-baris').first().waitFor();
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('struktur: atasan membentuk bagan, foto persegi berizin tampil di landing, atasan tidak bisa disembunyikan', async () => {
      const { s, d, t, hal, h } = await admin();
      s.pegawai({ nama: 'Pegawai Uji Struktur', no_wa: '081400000099', peran: ['musyrif'] });
      s.harus(s.admin(), 'bagianSimpan', { bagian: 'struktur', judul: 'Struktur Pengurus', tampil: true });
      await pergi(hal, '#/admin/pengaturan/struktur');
      await h.getByText('Belum ada pengurus').waitFor();
      const dialog = dialogDari(hal);
      await h.getByRole('button', { name: 'Tambah Pengurus' }).click();
      await dialog.getByText('Input Manual').click();
      await dialog.locator('[name="nama"]').fill('Mudir Contoh');
      await dialog.locator('[name="jabatan"]').fill('Mudir Pondok');
      await dialog.locator('.saklar').click();
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await toast(hal, 'Pengurus ditambahkan.');
      await h.locator('.bagan').getByText('Mudir Contoh').waitFor();

      await h.getByRole('button', { name: 'Tambah Pengurus' }).click();
      await dialog.getByText('Ambil dari Data Pegawai').click();
      await dialog.locator('[name="pegawai_id"]').selectOption({ label: 'Pegawai Uji Struktur' });
      assert.equal(await dialog.locator('[name="nama"]').inputValue(), 'Pegawai Uji Struktur');
      assert.equal(await dialog.locator('[name="jabatan"]').inputValue(), 'Musyrif');
      const atasan = await dialog.locator('[name="atasan_id"] option', { hasText: 'Mudir Contoh' }).getAttribute('value');
      await dialog.locator('[name="atasan_id"]').selectOption(atasan);
      await dialog.locator('.saklar').click();
      await cek(hal, `${layar}-pengaturan-struktur-form`, false);
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await toast(hal, 'Pengurus ditambahkan.');
      await h.locator('.bagan ul').getByText('Pegawai Uji Struktur').waitFor();

      await pilihBerkas(h.locator(`[data-foto-pengurus="${atasan}"]`), await gambarContoh(hal, 900, 700));
      await dialog.getByRole('button', { name: 'Pasang Foto' }).click();
      await dialog.getByText('Centang pernyataan izin publikasi lebih dulu.').waitFor();
      await cek(hal, `${layar}-pengaturan-struktur-foto`, false);
      await dialog.locator('[data-izin]').check();
      await dialog.getByRole('button', { name: 'Pasang Foto' }).click();
      await toast(hal, 'Foto terpasang.');
      await gambarTerbuka(hal, '.bagan .simpul-foto img');
      await cek(hal, `${layar}-pengaturan-struktur`);

      await h.getByRole('button', { name: 'Ubah Mudir Contoh' }).first().click();
      await dialog.getByText(/Punya 1 bawahan/).waitFor();
      await dialog.locator('.saklar').click();
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await dialog.getByText(/masih punya 1 bawahan/).waitFor();
      await dialog.getByRole('button', { name: 'Batal' }).click();

      // Kriteria PRD: foto struktur tampil di landing setelah dimuat ulang.
      const umum = await pengunjung(s);
      const foto = umum.hal.locator('[data-bagian="struktur"] .simpul-foto img');
      await foto.scrollIntoViewIfNeeded();
      await gambarTerbuka(umum.hal, '[data-bagian="struktur"] .simpul-foto img');
      assert.deepEqual(await foto.evaluate((x) => [x.naturalWidth, x.naturalHeight]), [480, 480]);
      await umum.tutup();
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('tab Unit, Akun Saya, tautan lama pembayaran, dan unit putri hanya melihat', async () => {
      const { t, hal, h } = await admin();
      await pergi(hal, '#/admin/pengaturan/pembayaran');
      await h.locator('[data-bayar-unit]').getByRole('heading').first().waitFor();
      assert.equal(await h.locator('.tab[aria-current="page"]').getAttribute('data-tab'), 'unit');
      await cek(hal, `${layar}-pengaturan-unit`);
      await h.locator('.tab[data-tab="akun"]').click();
      await h.getByRole('button', { name: /Keluar/ }).first().waitFor();
      await cek(hal, `${layar}-pengaturan-akun`);
      await h.locator('.tab[data-tab="identitas"]').click();
      await h.locator('[name="nama_pondok"]').waitFor();
      assert.deepEqual(t.masalah, []);
      await t.tutup();

      const baru = buatServer('Putri');
      baru.admin();
      u.sim.unit.putri = baru;
      const p = await u.buka(layar, '/?unit=putri#/masuk');
      await masuk(p.hal, { username: 'admin', password: P.SANDI_ADMIN }, 'Putri');
      await tunggu(p.hal, 'admin', 'dasbor');
      for (const tab of ['identitas', 'landing', 'struktur']) {
        await pergi(p.hal, '#/admin/pengaturan/' + tab);
        await dalamHalaman(p.hal).locator(`[data-isi-tab="${tab}"]`).getByText('dikelola Admin Unit Putra').waitFor();
      }
      assert.equal(await dalamHalaman(p.hal).locator('[data-isi-tab] form').count(), 0);
      await cek(p.hal, `${layar}-pengaturan-putri`);
      assert.deepEqual(p.masalah, []);
      await p.tutup();
    });
  });
}
