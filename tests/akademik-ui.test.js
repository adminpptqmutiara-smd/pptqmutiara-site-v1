'use strict';
/** Uji tahap 4 di Chrome: isian ustadz, batas 24 jam, portal wali, dan koreksi Admin. */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const P = require('./lib/peramban');
const { reqId } = require('./lib/bantu');
const { masuk, tunggu, pergi, tenang, periksaTampilan, periksaMuat, potret } = P;

const JAM = 3600 * 1000;
const tgl = (selisih = 0) => new Date(Date.now() + 7 * JAM + selisih * 24 * JAM).toISOString().slice(0, 10);

let u;
before(async () => { u = await P.siapkan(); });
after(async () => { await u?.selesai(); });

/** Server baru berisi data contoh; token dipakai untuk menyiapkan isian lewat API. */
function siapkan() {
  const { s, d } = u.dataBaru(['akun_tahfizh', 'akunHasan']);
  const token = (akun) => s.masuk(akun.username, akun.password).data.token;
  const isi = (sheet) => JSON.parse(s.jalankan(`dbReset_(); JSON.stringify(dbSemua_('${sheet}', { termasukDihapus: true }))`));
  return { s, d, token, isi };
}

let nomorSalinan = 0;
/** Salinan absen Taklim yang diterima unit dari Supreme, tanpa menjalankan Supreme. */
function salinSesi(s, d, { tanggal, sesi = 'Subuh', materi = 'Bab Thaharah', absen }) {
  s.ctx.__isi = {
    sesi: { id: 'sesi-uji-' + String(++nomorSalinan).padStart(4, '0'), tanggal, sesi, materi, kelas_id: d.k2, pengisi_nama: 'Ust. Luqman Hakim' },
    kelas: { id: d.k2, nama: 'Safinah', level: '', pengajar_nama: 'Ust. Luqman Hakim' },
    absen
  };
  s.jalankan('layananTaklimSesi_({ dari: "supreme" }, __isi)');
}
function salinCatatan(s, { santri_id, tanggal, sifat, isi }) {
  s.ctx.__isi = { catatan: { id: 'catatan-uji-' + String(++nomorSalinan).padStart(4, '0'), santri_id, tanggal, sifat, isi, penulis_nama: 'Ust. Luqman Hakim' } };
  s.jalankan('layananTaklimCatatan_({ dari: "supreme" }, __isi)');
}

/** Putra (data contoh) + Supreme berisi guru Taklim, kelas Safinah, dan anggotanya Bilal dan Chairul. */
function siapkanSupreme() {
  const k = siapkan();
  const { s, d } = k;
  const { s: su } = u.supremeBaru();
  const delegasi = () => s.harus(s.admin(), 'tokenSupreme').token;
  const guru = su.harus(delegasi(), 'supremePegawaiSimpan', { nama: 'Ust. Luqman Hakim', no_wa: '081300000002', peran: ['ustadz_taklim'], status: 'Aktif' });
  const kelas = su.harus(delegasi(), 'supremeKelasSimpan', { nama: 'Safinah', level: '', pengajar_id: guru.id }).id;
  su.harus(delegasi(), 'supremeAnggotaSimpan', { kelas_id: kelas, anggota: ['putra:' + d.bilal, 'putra:' + d.chairul] });
  su.aktifkan(guru.akunBaru, 'rahasia123');
  const isiSu = (sheet) => JSON.parse(su.jalankan(`dbReset_(); JSON.stringify(dbSemua_('${sheet}', { termasukDihapus: true }))`));
  return { ...k, su, kelas, isiSu, akunTaklim: { username: guru.akunBaru.username, password: 'rahasia123' }, g: (id) => 'putra:' + id };
}

/** Jalankan isian dengan jam server digeser, misalnya untuk membuat data berumur lebih dari 24 jam. */
function padaWaktu(s, geser, fungsi) {
  const atur = (ms) => s.jalankan(`
    if (!globalThis.__DateAsli) globalThis.__DateAsli = Date;
    globalThis.__geser = ${ms};
    globalThis.Date = class extends globalThis.__DateAsli {
      constructor(...a) { if (a.length) super(...a); else super(globalThis.__DateAsli.now() + globalThis.__geser); }
      static now() { return globalThis.__DateAsli.now() + globalThis.__geser; }
    };
  `);
  atur(geser);
  try { return fungsi(); } finally { atur(0); }
}

async function sebagai(akun, layar, portal, unit) {
  const t = await u.buka(layar);
  await masuk(t.hal, akun, unit);
  await tunggu(t.hal, portal, portal === 'admin' ? 'dasbor' : 'beranda');
  return t;
}

/** Periksa tampilan halaman atau dialog yang sedang terbuka, lalu simpan potretnya. */
async function cek(hal, nama, penuh = true) {
  await tenang(hal);
  await periksaTampilan(hal, nama);
  if (await hal.locator('dialog.dialog').count()) await periksaMuat(hal, 'dialog.dialog', nama);
  await potret(hal, nama, penuh);
}

const toast = (hal, teks) => hal.locator('.toast', { hasText: teks }).first().waitFor();
const dalamHalaman = (hal) => hal.locator('.halaman:not([hidden])');
/** Pilihan berbentuk tombol: radio tersembunyi, yang diklik teksnya. */
const pilihTombol = (wadah, nama, nilai) => wadah.locator(`input[name="${nama}"][value="${nilai}"] + span`).click();

async function isiSetoran(wadah, { awalan = 'baru', surah = '78', dari = '1', sampai = '20', jumlah = '15', lancar = 'Lancar' } = {}) {
  await wadah.locator(`#${awalan}-surah-awal`).selectOption(surah);
  await wadah.locator(`#${awalan}-ayat-awal`).fill(dari);
  await wadah.locator(`#${awalan}-ayat-akhir`).fill(sampai);
  await wadah.locator(`#${awalan}-jumlah`).fill(jumlah);
  await pilihTombol(wadah, 'kelancaran', lancar);
}

for (const layar of Object.keys(P.LAYAR)) {
  describe('Portal ustadz di layar ' + layar, () => {
    test('tahfizh: input berurutan, ubah, rekap, dan catatan', async () => {
      const { d, isi } = siapkan();
      const t = await sebagai(d.akun_tahfizh, layar, 'tahfizh');
      const hal = t.hal;
      await hal.locator('[data-sudah-setor]').waitFor();
      assert.match(await hal.locator('[data-sudah-setor]').textContent(), /^0\/2 santri$/);
      await cek(hal, `${layar}-tahfizh-beranda-kosong`);

      await hal.getByRole('link', { name: /Input Setoran Ziyadah/ }).click();
      const form = hal.locator('[data-form-setoran]');
      await form.locator('[data-pilih-santri]').first().waitFor();
      await cek(hal, `${layar}-tahfizh-setoran-pilih`);
      // Isian kosong ditolak di bawah isiannya tanpa menghubungi server.
      await form.getByRole('button', { name: 'Simpan', exact: true }).click();
      await hal.getByText('Pilih santri.', { exact: true }).waitFor();
      await form.locator(`[data-pilih-santri="${d.ahmad}"]`).click();
      await isiSetoran(form, { dari: '30', sampai: '1' });
      await form.getByRole('button', { name: 'Simpan', exact: true }).click();
      await hal.getByText('Ayat akhir tidak boleh sebelum ayat awal.').waitFor();
      assert.equal(isi('SetoranHafalan').length, 0);

      await isiSetoran(form, { jumlah: '15' });
      await cek(hal, `${layar}-tahfizh-setoran-isi`);
      await form.getByRole('button', { name: /Santri Berikutnya/ }).click();
      await toast(hal, 'Setoran Ahmad Fauzi tersimpan.');
      // Santri berikutnya yang belum setor langsung terpilih dan isian kosong lagi.
      await form.locator('.santri-terpilih', { hasText: 'Chairul Anwar' }).waitFor();
      assert.equal(await form.locator('#baru-jumlah').inputValue(), '');
      assert.equal(await form.locator('input[name="kelancaran"]:checked').count(), 0);
      await hal.locator('[data-hari-ini] [data-setoran]').first().waitFor();

      await isiSetoran(form, { surah: '19', dari: '16', sampai: '30', jumlah: '1,5', lancar: 'Cukup' });
      await pilihTombol(form, 'satuan', 'halaman');
      await form.getByRole('button', { name: 'Simpan', exact: true }).click();
      await toast(hal, 'Setoran Chairul Anwar tersimpan.');
      await hal.waitForFunction(() => document.querySelectorAll('[data-hari-ini] [data-setoran]').length === 2);
      assert.deepEqual(isi('SetoranHafalan').map((x) => [x.jumlah, x.satuan]), [[15, 'baris'], [1.5, 'halaman']]);
      await cek(hal, `${layar}-tahfizh-setoran-hari-ini`);

      await hal.locator('[data-hari-ini] [data-ubah-setoran]').first().click();
      const dialog = hal.locator('dialog.dialog');
      await dialog.locator('#ubah-jumlah').waitFor();
      await cek(hal, `${layar}-tahfizh-setoran-ubah`, false);
      await pilihTombol(dialog, 'kelancaran', 'Kurang');
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await toast(hal, 'Setoran diperbarui.');
      await hal.locator('[data-hari-ini] .badge', { hasText: 'Kurang' }).waitFor();
      assert.equal(isi('SetoranHafalan').filter((x) => x.kelancaran === 'Kurang').length, 1);

      await hal.getByRole('link', { name: 'Rekap' }).click();
      await dalamHalaman(hal).locator('[data-tabel="hal"] .tabel tbody tr').nth(1).waitFor();
      assert.match(await dalamHalaman(hal).locator('.statistik').textContent(), /Setoran\s+2\s.*Total Ziyadah\s+2,5\s.*Santri Setor\s+2\s/s);
      await cek(hal, `${layar}-tahfizh-setoran-rekap`);
      await dalamHalaman(hal).locator('[data-saring="santri"]').selectOption(d.ahmad);
      await hal.waitForFunction(() => document.querySelectorAll('.halaman:not([hidden]) [data-tabel="hal"] tbody tr').length === 1);

      // Beranda ikut diperbarui, lalu catatan baru dari tombol Beranda.
      await pergi(hal, '#/tahfizh/beranda');
      await hal.waitForFunction(() => /2\/2/.test(document.querySelector('[data-sudah-setor]')?.textContent));
      await cek(hal, `${layar}-tahfizh-beranda-isi`);
      await hal.getByRole('link', { name: /Buat Catatan Santri/ }).click();
      await dialog.locator('#catatan-isi').waitFor();
      await cek(hal, `${layar}-tahfizh-catatan-baru`, false);
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await hal.getByText('Pilih santri.', { exact: true }).waitFor();
      await dialog.locator('#catatan-santri').selectOption(d.ahmad);
      await dialog.locator('#catatan-sifat').selectOption('Apresiasi');
      await dialog.locator('#catatan-isi').fill('Bacaan makin tartil.\n<b>teks biasa</b>');
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await toast(hal, 'Catatan tersimpan.');
      const kartu = hal.locator('[data-catatan]');
      await kartu.first().waitFor();
      assert.match(await kartu.first().textContent(), /<b>teks biasa<\/b>/);
      assert.equal(await kartu.locator('b').count(), 0);
      await cek(hal, `${layar}-tahfizh-catatan`);
      await dalamHalaman(hal).locator('.keping', { hasText: 'Perhatian' }).click();
      await hal.getByRole('heading', { name: 'Belum ada catatan' }).waitFor();
      await dalamHalaman(hal).locator('.keping', { hasText: 'Semua' }).click();
      await kartu.first().locator('[data-ubah-catatan]').click();
      await dialog.locator('#catatan-sifat').selectOption('Perhatian');
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await hal.locator('[data-catatan] .badge', { hasText: 'Perhatian' }).waitFor();
      assert.equal(await hal.locator('dialog').count(), 0);
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('tahfizh: dari daftar belum setor, dan isian lewat 24 jam terkunci', async () => {
      const { s, d, token } = siapkan();
      padaWaktu(s, -25 * JAM, () => s.harus(token(d.akun_tahfizh), 'setoranSimpan', {
        santri_id: d.ahmad, tanggal: tgl(-2), surah_awal: 78, ayat_awal: 1, surah_akhir: 78, ayat_akhir: 10,
        jumlah: 7, satuan: 'baris', kelancaran: 'Lancar', catatan: 'Catatan lama'
      }, { reqId: reqId() }));
      const t = await sebagai(d.akun_tahfizh, layar, 'tahfizh');
      const hal = t.hal;
      await hal.getByRole('link', { name: 'Input setoran Chairul Anwar' }).click();
      await hal.locator('.santri-terpilih', { hasText: 'Chairul Anwar' }).waitFor();
      assert.equal(await hal.evaluate(() => location.hash), '#/tahfizh/setoran/input');
      await dalamHalaman(hal).getByRole('button', { name: 'Ganti' }).click();
      await dalamHalaman(hal).locator('[data-cari]').fill('ahm');
      await hal.waitForFunction(() => document.querySelectorAll('[data-pilih-santri]').length === 1);
      await pergi(hal, '#/tahfizh/setoran/rekap');
      const baris = dalamHalaman(hal).locator('[data-tabel="hal"] tbody tr');
      await baris.first().waitFor();
      assert.match(await baris.first().textContent(), /Lewat 24 jam/);
      assert.equal(await baris.locator('[data-ubah-setoran]').count(), 0);
      await cek(hal, `${layar}-tahfizh-rekap-terkunci`);
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('taklim: absen satu kelas, sesi ganda, ubah, rekap, dan catatan', async () => {
      const { d, kelas, isiSu: isi, akunTaklim, g } = siapkanSupreme();
      const t = await sebagai(akunTaklim, layar, 'taklim', 'Supreme');
      const hal = t.hal;
      await hal.locator(`[data-kelas="${kelas}"]`).waitFor();
      await cek(hal, `${layar}-taklim-beranda-kosong`);
      await hal.getByRole('link', { name: 'Isi Absen' }).click();
      const form = hal.locator('[data-form-absen]');
      await form.locator('[data-hadir]').nth(1).waitFor();
      assert.equal(await form.locator('input[value="Hadir"]:checked').count(), 2);
      assert.match(await form.locator('[data-ringkasan]').textContent(), /Hadir 2 · Izin 0/);

      await pilihTombol(form, 'status:' + g(d.chairul), 'Izin');
      await form.locator(`[name="ket:${g(d.chairul)}"]`).fill('Pulang');
      assert.match(await form.locator('[data-ringkasan]').textContent(), /Hadir 1 · Izin 1/);
      await form.getByRole('button', { name: 'Simpan Absen' }).click();
      await hal.getByText('Pilih sesi.', { exact: true }).waitFor();
      await form.locator('#absen-sesi').selectOption('Subuh');
      await form.locator('#absen-materi').fill('Bab Thaharah');
      // Pilihan kehadiran tetap ada setelah galat isian.
      assert.equal(await form.locator(`input[name="status:${g(d.chairul)}"][value="Izin"]`).isChecked(), true);
      await cek(hal, `${layar}-taklim-absen-isi`);
      await potret(hal, `${layar}-taklim-absen-layar`);
      await form.getByRole('button', { name: 'Simpan Absen' }).click();
      await toast(hal, 'Absen Safinah sesi Subuh tersimpan.');
      await hal.waitForFunction(() => location.hash === '#/taklim/absen/rekap');
      await dalamHalaman(hal).locator('[data-tabel="hal"] tbody tr').first().waitFor();
      assert.deepEqual(isi('Absen').map((x) => [x.status, x.keterangan]).sort(), [['Hadir', ''], ['Izin', 'Pulang']]);
      await cek(hal, `${layar}-taklim-absen-rekap`);

      await dalamHalaman(hal).getByRole('button', { name: /^Lihat absen/ }).click();
      await hal.locator('dialog.dialog', { hasText: 'Chairul Anwar' }).waitFor();
      await cek(hal, `${layar}-taklim-absen-lihat`, false);
      await hal.keyboard.press('Escape');

      // Sesi yang sama tidak bisa diisi dua kali.
      await dalamHalaman(hal).getByRole('link', { name: 'Input' }).click();
      assert.equal(await form.locator('#absen-materi').inputValue(), '');
      await form.locator('#absen-sesi').selectOption('Subuh');
      await form.getByText('Absen sesi ini sudah diisi').waitFor();
      assert.equal(await form.getByRole('button', { name: 'Simpan Absen' }).isDisabled(), true);
      await cek(hal, `${layar}-taklim-absen-ganda`);
      await form.getByRole('link', { name: 'Ubah absen itu' }).click();
      const ubah = hal.locator('[data-form-ubah-absen]');
      await ubah.locator('[data-hadir]').nth(1).waitFor();
      assert.equal(await ubah.locator('#ubah-materi').inputValue(), 'Bab Thaharah');
      await pilihTombol(ubah, 'status:' + g(d.chairul), 'Sakit');
      await ubah.locator('#ubah-materi').fill('Bab Thaharah (ulang)');
      await cek(hal, `${layar}-taklim-absen-ubah`);
      await ubah.getByRole('button', { name: 'Simpan Absen' }).click();
      await toast(hal, 'Absen diperbarui.');
      await dalamHalaman(hal).getByText('Bab Thaharah (ulang)').first().waitFor();
      assert.equal(isi('SesiTaklim').length, 1);
      assert.equal(isi('Absen').length, 2);
      assert.equal(isi('Absen').find((x) => x.santri_id === g(d.chairul)).status, 'Sakit');

      await pergi(hal, '#/taklim/beranda');
      await hal.locator(`[data-kelas="${kelas}"]`, { hasText: '1 sesi terisi' }).waitFor();
      await cek(hal, `${layar}-taklim-beranda-isi`);
      // Alamat dikembalikan ke daftar catatan begitu dialognya diminta.
      await hal.evaluate((id) => { location.hash = '#/taklim/catatan/baru/' + id; }, g(d.bilal));
      const dialog = hal.locator('dialog.dialog');
      await dialog.locator('#catatan-isi').waitFor();
      assert.equal(await dialog.locator('#catatan-santri').inputValue(), g(d.bilal));
      assert.equal(await hal.evaluate(() => location.hash), '#/taklim/catatan');
      await dialog.locator('#catatan-sifat').selectOption('Perhatian');
      await dialog.locator('#catatan-isi').fill('Sering terlambat.');
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await hal.locator('[data-catatan]', { hasText: 'Sering terlambat.' }).waitFor();
      assert.equal(isi('CatatanSantri')[0].peran_penulis, 'ustadz_taklim');
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('taklim: balasan hilang lalu Kirim Ulang tidak menggandakan absen', async () => {
      const { d, kelas, isiSu: isi, akunTaklim, g } = siapkanSupreme();
      const t = await sebagai(akunTaklim, layar, 'taklim', 'Supreme');
      const hal = t.hal;
      await pergi(hal, '#/taklim/absen/input');
      const form = hal.locator('[data-form-absen]');
      await form.locator('[data-hadir]').nth(1).waitFor();
      await form.locator('#absen-sesi').selectOption('Malam');
      await form.locator('#absen-materi').fill('Fiqih ibadah');
      u.sim.gangguan = { jenis: 'hilang', sisa: 9, action: 'absenSimpan' };
      await form.getByRole('button', { name: 'Simpan Absen' }).click();
      const ulang = form.getByRole('button', { name: 'Kirim Ulang' });
      await ulang.waitFor({ timeout: 40000 });
      u.sim.gangguan = null;
      await ulang.click();
      await toast(hal, 'Absen Safinah sesi Malam tersimpan.');
      assert.equal(isi('SesiTaklim').length, 1);
      assert.equal(isi('Absen').length, 2);
      assert.deepEqual(P.tanpaJaringan(t.masalah), []);
      await t.tutup();
    });
  });
}

for (const layar of Object.keys(P.LAYAR)) {
  describe('Portal wali di layar ' + layar, () => {
    /** Isian dari kedua ustadz untuk Ahmad dan Bilal. */
    function isiContoh() {
      const k = siapkan();
      const { s, d, token } = k;
      const tahfizh = token(d.akun_tahfizh);
      const kirim = (t, action, data) => s.harus(t, action, data, { reqId: reqId() });
      kirim(tahfizh, 'setoranSimpan', {
        santri_id: d.ahmad, tanggal: tgl(), surah_awal: 19, ayat_awal: 16, surah_akhir: 19, ayat_akhir: 30,
        jumlah: 15, satuan: 'baris', kelancaran: 'Lancar', catatan: 'Makhraj <i>baik</i>.'
      });
      kirim(tahfizh, 'catatanSimpan', { tugas: 'tahfizh', santri_id: d.ahmad, tanggal: tgl(), sifat: 'Apresiasi', isi: 'Disiplin dalam halaqah.' });
      salinSesi(s, d, { tanggal: tgl(), absen: [{ santri_id: d.bilal, status: 'Sakit', keterangan: 'Demam' }, { santri_id: d.chairul, status: 'Hadir', keterangan: '' }] });
      salinCatatan(s, { santri_id: d.bilal, tanggal: tgl(), sifat: 'Perhatian', isi: 'Perlu istirahat.' });
      return { ...k, tahfizh, kirim };
    }

    test('beranda, hafalan, absen, dan catatan mengikuti anak yang dipilih', async () => {
      const { s, d } = isiContoh();
      const t = await sebagai(d.akunHasan, layar, 'wali');
      const hal = t.hal;
      const isi = dalamHalaman(hal);
      await isi.locator('[data-bagian="hafalan"] [data-setoran]').waitFor();
      assert.match(await isi.textContent(), /Ahmad Fauzi.*Halaqah Al-Fatih.*Maryam: 16–30.*Ust\. Hamzah Ali/s);
      assert.equal(await isi.getByText('<i>baik</i>', { exact: false }).count(), 1);
      await cek(hal, `${layar}-wali-beranda-isi`);

      await pergi(hal, '#/wali/hafalan');
      await isi.locator('[data-setoran]').waitFor();
      assert.match(await isi.locator('.statistik').textContent(), /Setoran\s+1\s.*Ziyadah\s+1\s/s);
      assert.equal(await isi.locator('button, input[type="number"], form').count(), 0, 'wali hanya membaca');
      await cek(hal, `${layar}-wali-hafalan-isi`);
      const bulanLalu = await isi.locator('[data-bulan] option').nth(1).getAttribute('value');
      await isi.locator('[data-bulan]').selectOption(bulanLalu);
      await hal.getByRole('heading', { name: 'Belum ada setoran' }).waitFor();
      await cek(hal, `${layar}-wali-hafalan-kosong`);
      await isi.locator('[data-bulan]').selectOption({ index: 0 });
      await isi.locator('[data-setoran]').waitFor();

      await pergi(hal, '#/wali/catatan');
      await isi.locator('[data-catatan]').waitFor();
      assert.match(await isi.locator('[data-catatan]').textContent(), /Disiplin dalam halaqah.*Ust\. Hamzah Ali · Ustadz Tahfizh/s);
      await cek(hal, `${layar}-wali-catatan-isi`);
      await isi.locator('.keping', { hasText: 'Perhatian' }).click();
      await isi.getByText('Tidak ada catatan pada saringan ini.').waitFor();

      // Ganti anak: seluruh data berganti.
      await hal.locator('[data-aksi="pilih-anak"]:visible').click();
      await hal.locator('dialog button', { hasText: 'Bilal Fauzi' }).click();
      await isi.locator('[data-catatan]', { hasText: 'Perlu istirahat.' }).waitFor();
      assert.equal(await isi.locator('[data-catatan]').count(), 1);
      await pergi(hal, '#/wali/absen');
      await isi.locator('[data-absen]').waitFor();
      assert.match(await isi.locator('[data-absen]').textContent(), /Subuh.*Sakit.*Bab Thaharah.*Safinah.*Demam.*Ust\. Luqman Hakim/s);
      assert.equal(await isi.locator('[data-absen]').getAttribute('data-sumber'), 'taklim');
      assert.match(await isi.textContent(), /1 sesi taklim dan 0 kegiatan asrama/);
      await cek(hal, `${layar}-wali-absen-isi`);
      // Tidak ada nomor WhatsApp pada data yang diterima wali.
      assert.doesNotMatch(await hal.evaluate(() => JSON.stringify(localStorage)), /08130000000/);
      assert.ok(s);
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('isian baru muncul sendiri saat halaman dibiarkan terbuka', async () => {
      const { d, kirim, tahfizh } = isiContoh();
      const t = await u.buka(layar);
      const hal = t.hal;
      await hal.clock.install();
      await masuk(hal, d.akunHasan);
      await pergi(hal, '#/wali/hafalan');
      const kartu = dalamHalaman(hal).locator('[data-setoran]');
      await kartu.first().waitFor();
      assert.equal(await kartu.count(), 1);
      kirim(tahfizh, 'setoranSimpan', {
        santri_id: d.ahmad, tanggal: tgl(), surah_awal: 78, ayat_awal: 1, surah_akhir: 78, ayat_akhir: 5,
        jumlah: 3, satuan: 'baris', kelancaran: 'Cukup', catatan: ''
      });
      await hal.clock.fastForward(61000);
      await hal.waitForFunction(() => document.querySelectorAll('.halaman:not([hidden]) [data-setoran]').length === 2);
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });
  });
}

for (const layar of Object.keys(P.LAYAR)) {
  describe('Rekap Admin di layar ' + layar, () => {
    test('koreksi dan sembunyikan dengan alasan, terlihat di portal wali', async () => {
      const { s, d, token, isi } = siapkan();
      const kirim = (akun, action, data) => padaWaktu(s, -25 * JAM, () => s.harus(token(akun), action, data, { reqId: reqId() }));
      // Berumur lebih dari 24 jam: hanya Admin yang bisa mengubah.
      kirim(d.akun_tahfizh, 'setoranSimpan', {
        santri_id: d.ahmad, tanggal: tgl(-2), surah_awal: 78, ayat_awal: 1, surah_akhir: 78, ayat_akhir: 10,
        jumlah: 7, satuan: 'baris', kelancaran: 'Lancar', catatan: ''
      });
      kirim(d.akun_tahfizh, 'catatanSimpan', { tugas: 'tahfizh', santri_id: d.ahmad, tanggal: tgl(-2), sifat: 'Perhatian', isi: 'Salah tulis santri.' });
      salinSesi(s, d, { tanggal: tgl(-2), absen: [{ santri_id: d.bilal, status: 'Alpa', keterangan: '' }, { santri_id: d.chairul, status: 'Hadir', keterangan: '' }] });
      const t = await sebagai(d.admin, layar, 'admin');
      const hal = t.hal;
      const dialog = hal.locator('dialog.dialog');
      const halaman = dalamHalaman(hal);
      const baris = halaman.locator('.tabel tbody tr');

      await pergi(hal, '#/admin/rekap');
      await baris.first().waitFor();
      await cek(hal, `${layar}-admin-rekap-hafalan`);
      await baris.first().getByRole('button', { name: /^Koreksi/ }).click();
      await dialog.locator('#ubah-jumlah').fill('10');
      await dialog.getByRole('button', { name: 'Simpan Koreksi' }).click();
      await hal.getByText('Tulis alasan minimal 5 karakter.').waitFor();
      await dialog.locator('#ubah-alasan').fill('Jumlah baris salah hitung');
      await cek(hal, `${layar}-admin-koreksi-setoran`, false);
      await dialog.getByRole('button', { name: 'Simpan Koreksi' }).click();
      await toast(hal, 'Koreksi tersimpan.');
      await halaman.getByText('10 baris').waitFor();
      assert.equal(isi('SetoranHafalan')[0].jumlah, 10);

      await halaman.getByRole('link', { name: 'Absen', exact: true }).click();
      // Absen Taklim berasal dari Supreme: di unit hanya dibaca, koreksinya lewat menu Supreme.
      await halaman.getByText('Hadir 1 · Izin 0 · Sakit 0 · Alpa 1').waitFor();
      await halaman.getByText('Dikelola di menu Supreme').first().waitFor();
      assert.equal(await baris.first().getByRole('button').count(), 0);
      await cek(hal, `${layar}-admin-rekap-absen`);

      await halaman.getByRole('link', { name: 'Catatan', exact: true }).click();
      await baris.first().getByRole('button', { name: /^Sembunyikan/ }).waitFor();
      await halaman.locator('[data-cari]').fill('tidak ada');
      await hal.getByRole('heading', { name: 'Tidak ada yang cocok' }).waitFor();
      await halaman.locator('[data-cari]').fill('ahmad');
      await baris.first().getByRole('button', { name: /^Koreksi catatan/ }).click();
      await dialog.locator('#catatan-sifat').selectOption('Apresiasi');
      await dialog.locator('#catatan-alasan').fill('Sifat keliru');
      await dialog.getByRole('button', { name: 'Simpan Koreksi' }).click();
      await halaman.locator('.badge', { hasText: 'Apresiasi' }).waitFor();
      await cek(hal, `${layar}-admin-rekap-catatan`);
      await baris.first().getByRole('button', { name: /^Sembunyikan/ }).click();
      await dialog.getByRole('button', { name: 'Sembunyikan' }).click();
      await hal.getByText('Tulis alasan minimal 5 karakter.').waitFor();
      await dialog.locator('#sembunyi-alasan').fill('Dicatat pada santri yang salah');
      await cek(hal, `${layar}-admin-sembunyi`, false);
      await dialog.getByRole('button', { name: 'Sembunyikan' }).click();
      await toast(hal, 'Data disembunyikan.');
      await hal.getByRole('heading', { name: /Belum ada catatan|Tidak ada yang cocok/ }).waitFor();
      assert.ok(isi('CatatanSantri')[0].dihapus_pada);
      const audit = isi('LogAudit').map((x) => JSON.stringify(x)).join('\n');
      assert.match(audit, /koreksi_setoran/);
      assert.match(audit, /sembunyikan_catatan/);

      const wali = s.harus(token(d.akunHasan), 'anakAkademik', { santriId: d.ahmad, bulan: tgl(-2).slice(0, 7) });
      assert.deepEqual([wali.catatan.length, wali.setoran[0].jumlah], [0, 10]);
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });
  });
}

