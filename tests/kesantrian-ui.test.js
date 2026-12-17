'use strict';
/** Uji tahap 5 di Chrome: portal Musyrif, keputusan Mudir atas pelanggaran berat, portal wali, dan koreksi Admin. */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const P = require('./lib/peramban');
const { reqId } = require('./lib/bantu');
const { masuk, tunggu, pergi, tenang, periksaTampilan, periksaMuat, potret, gambarContoh } = P;

const JAM = 3600 * 1000;
const tgl = (selisih = 0) => new Date(Date.now() + 7 * JAM + selisih * 24 * JAM).toISOString().slice(0, 10);

let u;
before(async () => { u = await P.siapkan(); });
after(async () => { await u?.selesai(); });

/** Server baru berisi data contoh dan tiga jenis pelanggaran; token dipakai untuk menyiapkan isian lewat API. */
function siapkan() {
  const { s, d } = u.dataBaru(['akun_musyrif', 'akunHasan']);
  const a = s.admin();
  const jenis = (nama, kategori, sanksi) => s.harus(a, 'jenisSimpan', { nama, kategori, sanksi }).id;
  d.ringan = jenis('Terlambat shalat berjamaah', 'Ringan', 'Membaca 1 halaman setelah Maghrib');
  d.sedang = jenis('Keluar asrama tanpa izin', 'Sedang', '');
  d.berat = jenis('Membawa telepon genggam', 'Berat', 'Telepon disita satu bulan');
  const token = (akun) => s.masuk(akun.username, akun.password).data.token;
  const isi = (sheet) => JSON.parse(s.jalankan(`dbReset_(); JSON.stringify(dbSemua_('${sheet}', { termasukDihapus: true }))`));
  return { s, d, token, isi };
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
const dialogDari = (hal) => hal.locator('dialog.dialog');

for (const layar of Object.keys(P.LAYAR)) {
  describe('Portal Musyrif di layar ' + layar, () => {
    test('beranda, laporan tiga langkah dengan foto, riwayat, dan pelanggaran dari laporan', async () => {
      const { d, isi } = siapkan();
      const t = await sebagai(d.akun_musyrif, layar, 'musyrif');
      const hal = t.hal;
      await hal.locator('[data-laporan-hari]').waitFor();
      await hal.locator('[data-binaan] [data-cari]').nth(1).waitFor();
      assert.match(await dalamHalaman(hal).textContent(), /Abu Bakar[\s\S]*2 santri binaan/);
      await cek(hal, `${layar}-musyrif-beranda-kosong`);

      await hal.getByRole('link', { name: 'Isi Laporan' }).click();
      const form = hal.locator('[data-form-laporan="lap"]');
      await form.locator('[data-hadir]').first().waitFor({ state: 'attached' });
      await cek(hal, `${layar}-musyrif-laporan-detail`);
      // Langkah berikutnya tertahan sampai kegiatan dan waktu dipilih.
      await form.getByRole('button', { name: 'Lanjut ke Presensi' }).click();
      await hal.getByText('Pilih jenis kegiatan.').waitFor();
      await form.locator('[name="kegiatan"]').selectOption({ index: 1 });
      await form.locator('[name="waktu"]').selectOption({ index: 1 });
      await form.locator('[name="uraian"]').fill('Berjalan tertib.');
      await form.locator('[data-berkas]').setInputFiles(await gambarContoh(hal, 2400, 1800));
      await form.locator('[data-pratinjau] img').waitFor();
      await form.getByRole('button', { name: 'Lanjut ke Presensi' }).click();
      await form.locator(`[data-hadir="${d.daud}"]`).waitFor();
      await pilihTombol(form, 'status:' + d.daud, 'Sakit');
      await form.locator(`[name="ket:${d.daud}"]`).fill('Demam');
      assert.match(await form.locator('[data-hitung]').textContent(), /Hadir\s+1\s[\s\S]*Sakit\s+1/);
      await cek(hal, `${layar}-musyrif-laporan-presensi`);
      await form.getByRole('button', { name: /Periksa/ }).click();
      await form.getByRole('heading', { name: 'Periksa Laporan' }).waitFor();
      assert.match(await form.locator('[data-tinjau]').textContent(), /Daud Hakim[\s\S]*Demam/);
      await cek(hal, `${layar}-musyrif-laporan-kirim`);
      assert.equal(isi('LaporanKegiatan').length, 0);
      await form.getByRole('button', { name: 'Simpan Laporan' }).click();
      await toast(hal, 'tersimpan');
      await toast(hal, 'Foto tersimpan.');
      assert.equal(isi('LaporanKegiatan').length, 1);
      assert.ok(isi('LaporanKegiatan')[0].foto_id, 'foto tercatat');
      assert.deepEqual(isi('Absen').map((x) => x.status).sort(), ['Hadir', 'Sakit']);

      const kartu = dalamHalaman(hal).locator('[data-laporan]');
      await kartu.first().waitFor();
      await kartu.first().getByText('1 foto').waitFor();
      await cek(hal, `${layar}-musyrif-laporan-riwayat`);

      await kartu.first().getByRole('button', { name: /Lihat laporan/ }).click();
      const dialog = dialogDari(hal);
      await dialog.locator('img.foto-kegiatan').waitFor();
      await cek(hal, `${layar}-musyrif-laporan-rincian`, false);
      await dialog.locator(`[data-catat="${d.ahmad}"]`).click();
      await dialog.locator('.santri-terpilih', { hasText: 'Ahmad Fauzi' }).waitFor();
      await dialog.locator('[name="jenis_id"]').selectOption(d.ringan);
      assert.equal(await dialog.locator('[name="sanksi"]').inputValue(), 'Membaca 1 halaman setelah Maghrib');
      await dialog.locator('[name="kronologi"]').fill('Datang setelah rakaat kedua.');
      await cek(hal, `${layar}-musyrif-pelanggaran-dari-laporan`, false);
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await toast(hal, 'tampil di portal wali');
      assert.equal(isi('Pelanggaran')[0].laporan_id, isi('LaporanKegiatan')[0].id);
      await kartu.first().getByText('1 pelanggaran dicatat').waitFor();

      // Ubah laporan: foto lama tampil, kehadiran dapat diganti.
      await kartu.first().getByRole('link', { name: /Ubah laporan/ }).click();
      const ubah = hal.locator('[data-form-laporan="ubah"]');
      await ubah.locator('[data-pratinjau] img').waitFor();
      await ubah.getByRole('button', { name: 'Lanjut ke Presensi' }).click();
      await pilihTombol(ubah, 'status:' + d.daud, 'Izin');
      await ubah.getByRole('button', { name: /Periksa/ }).click();
      await ubah.getByRole('button', { name: 'Simpan Laporan' }).click();
      await hal.waitForFunction(() => location.hash === '#/musyrif/kegiatan/riwayat');
      await kartu.first().getByText('Izin 1').waitFor();
      assert.deepEqual(isi('Absen').map((x) => x.status).sort(), ['Hadir', 'Izin']);

      // Isian kembali kosong; kegiatan yang sama pada hari yang sama tidak bisa diisi dua kali.
      await pergi(hal, '#/musyrif/kegiatan/input');
      assert.equal(await form.locator('[name="kegiatan"]').inputValue(), '');
      await form.locator('[name="kegiatan"]').selectOption({ index: 1 });
      await form.locator('[name="waktu"]').selectOption({ index: 1 });
      await form.locator('[data-sudah]').getByText('sudah diisi').waitFor();
      assert.equal(await form.getByRole('button', { name: 'Lanjut ke Presensi' }).isDisabled(), true);

      await pergi(hal, '#/musyrif/beranda');
      await hal.locator('[data-laporan-hari]').getByText('1/2 hadir').waitFor();
      await cek(hal, `${layar}-musyrif-beranda`);
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('pelanggaran berat diputuskan Mudir; buku tamu dan catatan', async () => {
      const { s, d, isi } = siapkan();
      const t = await sebagai(d.akun_musyrif, layar, 'musyrif');
      const hal = t.hal;
      await pergi(hal, '#/musyrif/pelanggaran');
      await hal.getByRole('button', { name: 'Catat Pelanggaran Baru' }).click();
      let dialog = dialogDari(hal);
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await hal.getByText('Pilih santri.', { exact: true }).waitFor();
      await dialog.locator(`[data-pilih-santri="${d.ahmad}"]`).click();
      await dialog.locator('[name="jenis_id"]').selectOption(d.berat);
      await dialog.getByText('Perlu keputusan Mudir').waitFor();
      await dialog.locator('[name="kronologi"]').fill('Ditemukan saat pemeriksaan lemari.');
      await cek(hal, `${layar}-musyrif-pelanggaran-isi`, false);
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await toast(hal, 'Menunggu keputusan Mudir');
      const kartu = dalamHalaman(hal).locator('[data-pelanggaran]');
      await kartu.first().getByText('Belum tampil di portal wali').waitFor();
      await cek(hal, `${layar}-musyrif-pelanggaran-daftar`);
      await dalamHalaman(hal).locator('.keping', { hasText: 'Ringan' }).click();
      await dalamHalaman(hal).getByText('Belum ada catatan pelanggaran').waitFor();
      await dalamHalaman(hal).locator('.keping', { hasText: 'Semua' }).first().click();
      await kartu.first().waitFor();
      assert.equal(s.wa.permintaan.length, 0);
      assert.deepEqual(t.masalah, []);
      await t.tutup();

      const { mudir } = u.supremeBaru();
      const k = await sebagai(mudir, layar, 'mudir', 'Supreme');
      await k.hal.locator('[data-identitas]').getByText('Mudir · Unit Supreme').filter({ visible: true }).waitFor();
      await k.hal.locator('[data-menunggu]').click();
      const kasus = k.hal.locator('[data-kasus]');
      await kasus.waitFor();
      assert.match(await kasus.locator('[data-pratinjau]').textContent(), /Ahmad Fauzi[\s\S]*Membawa telepon genggam/);
      assert.doesNotMatch(await kasus.locator('[data-pratinjau]').textContent(), /pemeriksaan lemari/);
      await cek(k.hal, `${layar}-mudir-putusan`);
      await kasus.getByRole('button', { name: /Tolak/ }).click();
      dialog = dialogDari(k.hal);
      await dialog.getByRole('button', { name: 'Tolak' }).click();
      await k.hal.getByText('Tulis alasan minimal 5 karakter.').waitFor();
      await cek(k.hal, `${layar}-mudir-tolak`, false);
      await dialog.getByRole('button', { name: 'Batal' }).click();
      await kasus.getByRole('button', { name: /Setujui/ }).click();
      await dialogDari(k.hal).getByRole('button', { name: 'Setujui' }).click();
      await toast(k.hal, 'Disetujui');
      await dalamHalaman(k.hal).getByText('Tidak ada yang menunggu').waitFor();
      assert.equal(isi('Pelanggaran')[0].status_konfirmasi, 'Disetujui');
      assert.match(isi('Pelanggaran')[0].dikonfirmasi_oleh, /^supreme:/);
      assert.deepEqual(k.masalah, []);
      await k.tutup();

      const ulang = await sebagai(d.akun_musyrif, layar, 'musyrif');
      await pergi(ulang.hal, '#/musyrif/pelanggaran');
      await dalamHalaman(ulang.hal).locator('[data-pelanggaran]').getByText('Disetujui Mudir').waitFor();
      assert.equal(await ulang.hal.getByRole('link', { name: 'Konfirmasi' }).count(), 0);
      await ulang.tutup();

      const m = await sebagai(d.akun_musyrif, layar, 'musyrif');
      await m.hal.locator('[data-identitas]').getByText('Musyrif · Unit Putra').filter({ visible: true }).waitFor();
      await pergi(m.hal, '#/musyrif/tamu');
      await m.hal.getByRole('button', { name: 'Tamu Baru' }).click();
      dialog = dialogDari(m.hal);
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await m.hal.getByText('Nama tamu wajib diisi.').waitFor();
      await dialog.locator('[name="nama"]').fill('Hasan Basri');
      await dialog.locator('[name="asal"]').fill('Bogor');
      await dialog.locator('[name="keperluan"]').fill('Menjenguk anak');
      await dialog.locator('[name="jam_datang"]').fill('00:01');
      await dialog.locator('[name="santri_id"]').selectOption(d.ahmad);
      await dialog.locator('[name="no_hp"]').fill('081200000001');
      await cek(m.hal, `${layar}-musyrif-tamu-isi`, false);
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await toast(m.hal, 'Data tamu tersimpan.');
      const tamu = dalamHalaman(m.hal).locator('[data-tamu]');
      await tamu.first().getByText('Berkunjung').waitFor();
      await cek(m.hal, `${layar}-musyrif-tamu`);
      await tamu.first().getByRole('button', { name: /Tandai/ }).click();
      await toast(m.hal, 'Tamu ditandai pulang.');
      await tamu.first().getByText('Selesai').waitFor();
      assert.ok(isi('Tamu')[0].jam_pulang);
      await dalamHalaman(m.hal).getByRole('button', { name: 'Hari sebelumnya' }).click();
      await dalamHalaman(m.hal).getByText('Belum ada tamu').waitFor();
      await dalamHalaman(m.hal).getByRole('button', { name: 'Hari berikutnya' }).click();
      await tamu.first().waitFor();

      await pergi(m.hal, '#/musyrif/beranda');
      // Alamat "baru" langsung diganti agar memuat ulang halaman tidak membuka isian lagi.
      await m.hal.evaluate(() => { location.hash = '#/musyrif/catatan/baru'; });
      dialog = dialogDari(m.hal);
      await dialog.locator('[name="santri_id"]').selectOption(d.daud);
      await dialog.locator('[name="sifat"]').selectOption('Apresiasi');
      await dialog.locator('[name="isi"]').fill('Membantu membereskan mushala.');
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await toast(m.hal, 'Catatan tersimpan.');
      await dalamHalaman(m.hal).locator('[data-catatan]').getByText('Zaid Harits · Musyrif').waitFor();
      assert.equal(await m.hal.evaluate(() => location.hash), '#/musyrif/catatan');
      await cek(m.hal, `${layar}-musyrif-catatan`);
      await pergi(m.hal, '#/musyrif/beranda');
      await dalamHalaman(m.hal).getByText('1 Apresiasi').waitFor();
      assert.deepEqual(m.masalah, []);
      await m.tutup();
    });
  });

  describe('Portal Wali dan Admin di layar ' + layar, () => {
    /** Satu laporan asrama, satu pelanggaran ringan, satu berat yang belum diputuskan, dan satu tamu. */
    function isian() {
      const x = siapkan();
      const { s, d, token } = x;
      const a = s.admin();
      s.harus(a, 'waSimpan', { token: 'token-rahasia-fonnte-123', aktif: true, otp: true, info: true, alamatWeb: 'https://contoh.github.io/web' });
      const m = token(d.akun_musyrif);
      s.harus(m, 'laporanSimpan', {
        asrama_id: d.r1, tanggal: tgl(), kegiatan: 'Takrir', waktu: 'Malam', uraian: 'URAIAN-INTERNAL tentang kamar.',
        absen: [{ santri_id: d.ahmad, status: 'Sakit', keterangan: 'Demam' }, { santri_id: d.daud, status: 'Hadir' }]
      });
      const catat = (jenis, kronologi) => s.harus(m, 'pelanggaranSimpan', {
        santri_id: d.ahmad, jenis_id: jenis, tanggal: tgl(), kronologi, sanksi: 'Dibina musyrif', tindak_lanjut: 'Sedang Dibina'
      });
      catat(d.ringan, 'Datang setelah rakaat pertama.');
      catat(d.berat, 'KRONOLOGI-BERAT saat pemeriksaan.');
      s.harus(m, 'tamuSimpan', { tanggal: tgl(), jam_datang: '00:01', nama: 'Bapak Ridwan', asal: 'Bekasi', keperluan: 'Menjenguk', santri_id: d.ahmad, no_hp: '081299998888' });
      return x;
    }

    test('wali melihat pelanggaran berat hanya sesudah disetujui Mudir, dan absen asrama anaknya', async () => {
      const { d, isi } = isian();
      const w = await sebagai(d.akunHasan, layar, 'wali');
      await w.hal.getByText('0 sesi taklim dan 1 kegiatan asrama').waitFor();
      await pergi(w.hal, '#/wali/absen');
      const absen = dalamHalaman(w.hal).locator('[data-sumber="asrama"]');
      await absen.getByText('Demam').waitFor();
      assert.match(await absen.textContent(), /Takrir[\s\S]*Asrama[\s\S]*Abu Bakar[\s\S]*Zaid Harits/);
      assert.doesNotMatch(await w.hal.content(), /URAIAN-INTERNAL/);
      await cek(w.hal, `${layar}-wali-absen`);
      await pergi(w.hal, '#/wali/pelanggaran');
      const kartu = dalamHalaman(w.hal).locator('[data-pelanggaran]');
      await kartu.first().waitFor();
      assert.equal(await kartu.count(), 1);
      assert.doesNotMatch(await w.hal.content(), /KRONOLOGI-BERAT|Membawa telepon genggam/);
      await cek(w.hal, `${layar}-wali-pelanggaran-sebelum`);
      assert.deepEqual(w.masalah, []);
      await w.tutup();

      // Admin hanya melihat bahwa ada yang menunggu; keputusan bukan wewenangnya.
      const a = await sebagai(d.admin, layar, 'admin');
      await a.hal.locator('[data-menunggu]').getByText('1 pelanggaran berat menunggu keputusan Mudir').waitFor();
      await cek(a.hal, `${layar}-admin-dasbor-menunggu`);
      assert.equal(await a.hal.getByRole('button', { name: /Setujui/ }).count(), 0);
      assert.deepEqual(a.masalah, []);
      await a.tutup();

      const { mudir } = u.supremeBaru();
      const k = await sebagai(mudir, layar, 'mudir', 'Supreme');
      const banner = k.hal.locator('[data-menunggu]');
      await banner.getByText('1 Pelanggaran Berat Menunggu Keputusan').waitFor();
      await cek(k.hal, `${layar}-mudir-beranda-menunggu`);
      await banner.click();
      const kasus = k.hal.locator('[data-kasus]');
      await kasus.waitFor();
      await cek(k.hal, `${layar}-mudir-konfirmasi`);
      await kasus.getByRole('button', { name: /Setujui/ }).click();
      await dialogDari(k.hal).getByRole('button', { name: 'Setujui' }).click();
      await toast(k.hal, 'Disetujui');
      await dalamHalaman(k.hal).getByText('Tidak ada yang menunggu').waitFor();
      assert.ok(isi('Pelanggaran').some((p) => p.status_konfirmasi === 'Disetujui'));
      await pergi(k.hal, '#/mudir/beranda');
      await banner.waitFor({ state: 'detached' });
      assert.deepEqual(k.masalah, []);
      await k.tutup();

      const w2 = await sebagai(d.akunHasan, layar, 'wali');
      await pergi(w2.hal, '#/wali/pelanggaran');
      const sesudah = dalamHalaman(w2.hal).locator('[data-pelanggaran]');
      await sesudah.nth(1).waitFor();
      await sesudah.filter({ hasText: 'Membawa telepon genggam' }).getByText('KRONOLOGI-BERAT').waitFor();
      await cek(w2.hal, `${layar}-wali-pelanggaran-sesudah`);
      // Anak kedua tidak punya catatan: milik kakaknya tidak ikut terbawa.
      await w2.hal.locator('[data-aksi="pilih-anak"]:visible').first().click();
      await dialogDari(w2.hal).getByRole('button', { name: /Bilal Fauzi/ }).click();
      await dalamHalaman(w2.hal).getByText('Tidak ada catatan pelanggaran').waitFor();
      assert.deepEqual(w2.masalah, []);
      await w2.tutup();
    });

    test('Admin mengatur jenis pelanggaran, mengoreksi dan menyembunyikan isian kesantrian', async () => {
      const { d, isi } = isian();
      const t = await sebagai(d.admin, layar, 'admin');
      const hal = t.hal;
      const halaman = dalamHalaman(hal);

      await pergi(hal, '#/admin/data-induk/jenis');
      await halaman.getByText('Membawa telepon genggam').filter({ visible: true }).waitFor();
      await cek(hal, `${layar}-admin-jenis`);
      await halaman.getByRole('button', { name: 'Tambah' }).click();
      let dialog = dialogDari(hal);
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await hal.getByText('Nama pelanggaran wajib diisi.').waitFor();
      await dialog.locator('[name="nama"]').fill('Merokok');
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await hal.getByText('Pilih tingkat pelanggaran.').waitFor();
      await dialog.locator('[name="kategori"]').selectOption('Berat');
      await dialog.locator('[name="sanksi"]').fill('Pemanggilan wali');
      await cek(hal, `${layar}-admin-jenis-isi`, false);
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await toast(hal, 'Data tersimpan.');
      await halaman.getByText('Merokok').filter({ visible: true }).waitFor();
      assert.equal(isi('JenisPelanggaran').find((j) => j.nama === 'Merokok').sanksi_baku, 'Pemanggilan wali');
      await halaman.getByRole('searchbox').fill('rokok');
      await hal.waitForFunction(() => [...document.querySelectorAll('[data-sembunyikan]')].filter((e) => e.offsetParent).length === 1);
      await halaman.getByRole('button', { name: 'Sembunyikan' }).filter({ visible: true }).first().click();
      await dialogDari(hal).getByRole('button', { name: 'Sembunyikan' }).click();
      await toast(hal, 'Merokok disembunyikan.');
      assert.ok(isi('JenisPelanggaran').find((j) => j.nama === 'Merokok').dihapus_pada);

      /* Laporan kegiatan: lihat rincian, lalu koreksi kehadiran dan foto dengan alasan. */
      await pergi(hal, '#/admin/rekap/kegiatan');
      await halaman.getByRole('button', { name: /^Lihat laporan Takrir/ }).click();
      dialog = dialogDari(hal);
      await dialog.getByText('URAIAN-INTERNAL tentang kamar.').waitFor();
      await cek(hal, `${layar}-admin-rekap-laporan-rincian`, false);
      await hal.keyboard.press('Escape');
      await dialog.waitFor({ state: 'detached' });
      await cek(hal, `${layar}-admin-rekap-kegiatan`);
      await halaman.getByRole('button', { name: /^Koreksi laporan Takrir/ }).click();
      dialog = dialogDari(hal);
      await pilihTombol(dialog, 'status:' + d.daud, 'Izin');
      await dialog.locator('[data-berkas]').setInputFiles(await gambarContoh(hal, 1600, 1200));
      await dialog.locator('img.foto-kegiatan').waitFor();
      await dialog.getByRole('button', { name: 'Simpan Koreksi' }).click();
      await hal.getByText('Tulis alasan minimal 5 karakter.').waitFor();
      await dialog.locator('[name="alasan"]').fill('Daud ternyata izin pulang.');
      await cek(hal, `${layar}-admin-koreksi-laporan`, false);
      await dialog.getByRole('button', { name: 'Simpan Koreksi' }).click();
      await toast(hal, 'Koreksi tersimpan.');
      await toast(hal, 'Foto tersimpan.');
      await halaman.getByText('Izin 1').filter({ visible: true }).waitFor();
      assert.equal(isi('Absen').find((x) => x.santri_id === d.daud).status, 'Izin');
      assert.ok(isi('LaporanKegiatan')[0].foto_id);

      /* Pelanggaran: koreksi, lalu sembunyikan. */
      await pergi(hal, '#/admin/rekap/pelanggaran');
      await halaman.getByRole('button', { name: /^Koreksi pelanggaran Ahmad/ }).first().waitFor();
      await cek(hal, `${layar}-admin-rekap-pelanggaran`);
      await halaman.getByRole('searchbox').fill('Ringan');
      await hal.waitForFunction(() => [...document.querySelectorAll('[data-koreksi]')].filter((e) => e.offsetParent).length === 1);
      await halaman.getByRole('button', { name: /^Koreksi pelanggaran Ahmad/ }).click();
      dialog = dialogDari(hal);
      await pilihTombol(dialog, 'tindak_lanjut', 'Selesai Dibina');
      await dialog.locator('[name="alasan"]').fill('Pembinaan sudah selesai.');
      await cek(hal, `${layar}-admin-koreksi-pelanggaran`, false);
      await dialog.getByRole('button', { name: 'Simpan Koreksi' }).click();
      await toast(hal, 'Perubahan tersimpan.');
      await halaman.getByText('Selesai Dibina').filter({ visible: true }).waitFor();
      assert.ok(isi('Pelanggaran').some((p) => p.tindak_lanjut === 'Selesai Dibina'));
      await halaman.getByRole('button', { name: /^Sembunyikan pelanggaran Ahmad/ }).click();
      dialog = dialogDari(hal);
      await dialog.locator('[name="alasan"]').fill('Tercatat dua kali.');
      await dialog.getByRole('button', { name: 'Sembunyikan' }).click();
      await toast(hal, 'Data disembunyikan.');
      await halaman.getByText('Tidak ada yang cocok').waitFor();
      assert.equal(isi('Pelanggaran').filter((p) => p.dihapus_pada).length, 1);

      /* Tamu: koreksi, lalu sembunyikan. */
      await pergi(hal, '#/admin/rekap/tamu');
      await halaman.getByRole('button', { name: /^Koreksi tamu Bapak Ridwan/ }).click();
      dialog = dialogDari(hal);
      await dialog.locator('[name="asal"]').fill('Depok');
      await dialog.locator('[name="alasan"]').fill('Asal salah tulis.');
      await dialog.getByRole('button', { name: 'Simpan Koreksi' }).click();
      await toast(hal, 'Koreksi tersimpan.');
      await halaman.getByText('Depok').filter({ visible: true }).waitFor();
      assert.equal(isi('Tamu')[0].asal, 'Depok');
      await cek(hal, `${layar}-admin-rekap-tamu`);
      await halaman.getByRole('button', { name: /^Sembunyikan tamu/ }).click();
      dialog = dialogDari(hal);
      await dialog.locator('[name="alasan"]').fill('Data percobaan.');
      await dialog.getByRole('button', { name: 'Sembunyikan' }).click();
      await halaman.getByText('Belum ada tamu').waitFor();

      /* Saklar WhatsApp khusus pelanggaran berat. */
      await pergi(hal, '#/admin/notifikasi');
      const saklar = halaman.locator('input[name="pelanggaran"]');
      await saklar.waitFor({ state: 'attached' });
      assert.equal(await saklar.isChecked(), true);
      await halaman.locator('.saklar', { hasText: 'Pelanggaran Berat' }).click();
      await halaman.locator('[data-atur]').getByRole('button', { name: 'Simpan' }).click();
      await toast(hal, 'Pengaturan WhatsApp tersimpan.');
      assert.equal(await saklar.isChecked(), false);
      await cek(hal, `${layar}-admin-notifikasi`);
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });
  });
}

module.exports = { reqId, tgl };
