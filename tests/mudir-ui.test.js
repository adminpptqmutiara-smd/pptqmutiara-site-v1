'use strict';
/** Tahap 9C di Chrome: portal Mudir (beranda gabungan, laporan dua unit, data induk baca-saja) di HP dan desktop. */
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const P = require('./lib/peramban');
const { reqId } = require('./lib/bantu');
const { masuk, pergi, periksaTampilan } = P;

const JAM = 3600 * 1000;
const tgl = (selisih = 0) => new Date(Date.now() + 7 * JAM + selisih * 24 * JAM).toISOString().slice(0, 10);
const URL_PUTRI = 'https://script.google.com/macros/s/sim-putri/exec';

let u;
before(async () => { u = await P.siapkan(); });
after(async () => { await u?.selesai(); });

/** Putra berisi data contoh dan satu setoran, Putri berisi satu santri, Supreme berisi satu Mudir. */
function siapkan() {
  const { s, d } = u.dataBaru(['akun_tahfizh']);
  const putri = u.putriBaru();
  const halaqah = putri.harus(putri.admin(), 'halaqahSimpan', { nama: 'Al-Khansa' });
  putri.santri({ nama: 'Aisyah Rahma', nis: '101', halaqah_id: halaqah.id, wali_nama: 'Yusuf Rahma', wali_no_wa: '081200000009' });
  const { mudir, s: supreme } = u.supremeBaru();
  const token = s.masuk(d.akun_tahfizh.username, d.akun_tahfizh.password).data.token;
  s.harus(token, 'setoranSimpan', {
    santri_id: d.ahmad, tanggal: tgl(), surah_awal: 78, ayat_awal: 1, surah_akhir: 78, ayat_akhir: 10,
    jumlah: 7, satuan: 'baris', kelancaran: 'Lancar', catatan: ''
  }, { reqId: reqId() });
  return { s, d, putri, supreme, mudir };
}

const halaman = (hal) => hal.locator('.halaman:not([hidden])');
const menu = (hal, layar, id) => hal.locator((layar === 'hp' ? '.nav-bawah' : 'aside') + ` a[href="#/mudir/${id}"]`);

for (const layar of ['hp', 'desktop']) {
  describe('Portal Mudir di layar ' + layar, () => {
    test('beranda memuat angka kedua unit, dan unit yang terputus ditandai tanpa menutup unit lain', async () => {
      const { supreme, mudir } = siapkan();
      const t = await u.buka(layar);
      await masuk(t.hal, mudir, 'Supreme');
      await t.hal.locator('[data-unit="putra"]').waitFor();
      const putra = t.hal.locator('[data-unit="putra"]');
      const putri = t.hal.locator('[data-unit="putri"]');
      await putra.getByText('Santri Aktif').waitFor();
      assert.match(await putra.textContent(), /Santri Aktif\s*4/);
      assert.match(await putri.textContent(), /Santri Aktif\s*1/);
      assert.match(await putra.textContent(), /Setoran Hari Ini\s*1/);
      assert.equal(await t.hal.locator('[data-menunggu]').count(), 0);
      assert.doesNotMatch(await t.hal.content(), /08\d{9,}/);
      await periksaTampilan(t.hal, `${layar}-mudir-beranda-dua-unit`);
      await t.tutup();

      // Unit Putri terputus pada kunjungan berikutnya.
      supreme.antar.putus.add(URL_PUTRI);
      supreme.ctx.naikkanVersi_('mudir'); // hasil kunjungan pertama masih tersimpan beberapa menit di server
      const t2 = await u.buka(layar);
      await masuk(t2.hal, mudir, 'Supreme');
      await t2.hal.locator('[data-unit="putri"]').getByText(/belum dapat dimuat/).waitFor();
      assert.match(await t2.hal.locator('[data-unit="putra"]').textContent(), /Santri Aktif\s*4/);
      await periksaTampilan(t2.hal, `${layar}-mudir-beranda-putri-putus`);
      supreme.antar.putus.delete(URL_PUTRI);
      assert.deepEqual(t2.masalah, []);
      await t2.tutup();
    });

    test('menu Mudir lengkap dan hanya itu; antrean pelanggaran berat kosong tampil jelas', async () => {
      const { mudir } = siapkan();
      const t = await u.buka(layar);
      await masuk(t.hal, mudir, 'Supreme');
      const label = await t.hal.locator(layar === 'hp' ? '.nav-bawah a span' : 'aside nav a span').allTextContents();
      assert.deepEqual(label, ['Beranda', 'Pelanggaran', 'Laporan', 'Data Induk', 'Akun']);
      await menu(t.hal, layar, 'pelanggaran').click();
      await t.hal.getByRole('heading', { name: 'Pelanggaran Berat' }).waitFor();
      await halaman(t.hal).getByText('Tidak ada yang menunggu').waitFor();
      await periksaTampilan(t.hal, `${layar}-mudir-pelanggaran-kosong`);
      // Rute portal lain tidak dibuka: kembali ke beranda Mudir.
      await t.hal.evaluate(() => { location.hash = '#/admin/dasbor'; });
      await t.hal.waitForFunction(() => location.hash.startsWith('#/mudir/'));
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('laporan dua unit: saringan unit, tab jenis, dan berpindah menu tanpa menunggu server', async () => {
      const { mudir } = siapkan();
      const t = await u.buka(layar);
      await masuk(t.hal, mudir, 'Supreme');
      await menu(t.hal, layar, 'laporan').click();
      await t.hal.getByRole('heading', { name: 'Laporan Dua Unit' }).waitFor();
      const tabel = halaman(t.hal).locator('[data-tabel]');
      await tabel.getByText('Ahmad Fauzi').first().waitFor();
      assert.match(await halaman(t.hal).textContent(), /Putra · Al-Fatih/);
      await periksaTampilan(t.hal, `${layar}-mudir-laporan-hafalan`);
      // Hanya Putri: tidak ada setoran.
      await halaman(t.hal).locator('[data-unit]').selectOption('putri');
      await halaman(t.hal).getByText('Belum ada data').waitFor();
      await halaman(t.hal).locator('[data-unit]').selectOption('putra');
      await tabel.getByText('Ahmad Fauzi').first().waitFor();
      assert.doesNotMatch(await halaman(t.hal).locator('[data-tabel]').textContent(), /Putra · Al-Fatih/);
      await halaman(t.hal).locator('[data-unit]').selectOption('');
      // Tab lain tersedia, termasuk tagihan.
      await t.hal.locator('[data-jenis]').filter({ hasText: 'Tagihan' }).click();
      await halaman(t.hal).getByText('Belum ada data').waitFor();
      await periksaTampilan(t.hal, `${layar}-mudir-laporan-tagihan`);
      // Kembali ke menu yang baru dibuka: tampil seketika tanpa panggilan baru.
      await menu(t.hal, layar, 'data-induk').click();
      await t.hal.getByRole('heading', { name: 'Data Induk' }).waitFor();
      const awal = u.sim.permintaan.length;
      const mulai = Date.now();
      await menu(t.hal, layar, 'laporan').click();
      await t.hal.getByRole('heading', { name: 'Laporan Dua Unit' }).waitFor();
      assert.ok(Date.now() - mulai < 1500);
      assert.equal(u.sim.permintaan.length, awal, 'menu yang masih segar tidak memanggil server');
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('data induk baca-saja: dua unit, pencarian, tanpa nomor WhatsApp dan tombol ubah', async () => {
      const { mudir } = siapkan();
      const t = await u.buka(layar);
      await masuk(t.hal, mudir, 'Supreme');
      await menu(t.hal, layar, 'data-induk').click();
      await t.hal.getByRole('heading', { name: 'Data Induk' }).waitFor();
      const hasil = halaman(t.hal).locator('[data-hasil]');
      await hasil.getByText('Ahmad Fauzi').first().waitFor();
      await periksaTampilan(t.hal, `${layar}-mudir-induk-santri`);
      await halaman(t.hal).locator('[data-cari]').fill('daud');
      await hasil.getByText('Daud Hakim').first().waitFor();
      await hasil.getByText('Ahmad Fauzi').waitFor({ state: 'detached' });
      await halaman(t.hal).locator('[data-cari]').fill('');
      await halaman(t.hal).locator('[data-tab="pegawai"]').click();
      await hasil.getByText('Ust. Hamzah Ali').first().waitFor();
      await periksaTampilan(t.hal, `${layar}-mudir-induk-pegawai`);
      await halaman(t.hal).locator('[data-tab="santri"]').click();
      await halaman(t.hal).locator('[data-unit]').selectOption('putri');
      await hasil.getByText('Aisyah Rahma').first().waitFor();
      await hasil.getByText('Ahmad Fauzi').waitFor({ state: 'detached' });
      const isi = await t.hal.content();
      assert.doesNotMatch(isi, /08\d{9,}/);
      assert.equal(await halaman(t.hal).getByRole('button', { name: /Tambah|Ubah|Hapus|Simpan|Reset/ }).count(), 0);
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });
  });
}
