'use strict';
/** Uji tahap 6 di Chrome: tagihan Admin, pembayaran dan bukti, cara bayar, saklar WA, tagihan wali, dan popup tunggakan. */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const P = require('./lib/peramban');
const { jpeg } = require('./lib/bantu');
const { masuk, tunggu, pergi, tenang, periksaTampilan, periksaMuat, potret, gambarContoh } = P;

const JAM = 3600 * 1000;
const tgl = (selisih = 0) => new Date(Date.now() + 7 * JAM + selisih * 24 * JAM).toISOString().slice(0, 10);
const bulanIni = () => tgl().slice(0, 7);
const TOKEN = 'token-rahasia-fonnte-123';

let u;
before(async () => { u = await P.siapkan(); });
after(async () => { await u?.selesai(); });

function siapkan(opsi = {}) {
  const { s, d } = u.dataBaru(['akun_musyrif', 'akunHasan', 'akunImam']);
  const a = s.admin();
  s.ctx.menitSekarang_ = () => 10 * 60;
  if (opsi.jenis !== false) {
    d.spp = s.harus(a, 'jenisTagihanSimpan', { nama: 'Syahriah', nominal: 500000, periode: 'Bulanan' }).id;
    d.buku = s.harus(a, 'jenisTagihanSimpan', { nama: 'Uang Kitab', nominal: 250000, periode: 'Sekali' }).id;
  }
  const buat = (lain) => s.harus(a, 'tagihanBuat', Object.assign({
    jenisId: d.spp, periode: bulanIni(), jatuhTempo: tgl(10), nominal: 500000, daftar: [{ santriId: d.ahmad }]
  }, lain)).ids[0];
  const bayar = (tagihanId, jumlah, lain) => s.harus(a, 'pembayaranSimpan', Object.assign({ tagihanId, jumlah, tanggal: tgl(), cara: 'Tunai' }, lain)).id;
  const rekening = () => s.harus(a, 'bayarSimpan', {
    bank: 'Bank Syariah Indonesia', rekening: '7123456789', nama: 'Yayasan Mutiara Shirotol Mustaqim', petunjuk: 'Setelah transfer, kirim bukti kepada Admin pondok.'
  });
  const isi = (sheet) => JSON.parse(s.jalankan(`dbReset_(); JSON.stringify(dbSemua_('${sheet}', { termasukDihapus: true }))`));
  return { s, d, a, buat, bayar, rekening, isi };
}

async function sebagai(akun, layar, portal) {
  const t = await u.buka(layar);
  await masuk(t.hal, akun);
  await tunggu(t.hal, portal, portal === 'admin' ? 'dasbor' : 'beranda');
  return t;
}

async function cek(hal, nama, penuh = true) {
  await tenang(hal);
  await periksaTampilan(hal, nama);
  if (await hal.locator('dialog.dialog').count()) await periksaMuat(hal, 'dialog.dialog', nama);
  await potret(hal, nama, penuh);
}

const toast = (hal, teks) => hal.locator('.toast', { hasText: teks }).first().waitFor();
const dalamHalaman = (hal) => hal.locator('.halaman:not([hidden])');
const pilihTombol = (wadah, nama, nilai) => wadah.locator(`input[name="${nama}"][value="${nilai}"] + span`).click();
const dialogDari = (hal) => hal.locator('dialog.dialog');
const sampai = async (fungsi, pesan) => {
  for (let i = 0; i < 80; i++) { if (await fungsi()) return; await new Promise((r) => setTimeout(r, 100)); }
  assert.fail(pesan);
};

for (const layar of Object.keys(P.LAYAR)) {
  describe('Tagihan Admin di layar ' + layar, () => {
    test('jenis tagihan, tagihan massal dengan potongan, ganda ditolak, dan tagihan satuan', async () => {
      const { d, isi } = siapkan({ jenis: false });
      const t = await sebagai(d.admin, layar, 'admin');
      const hal = t.hal;
      await P.pilihMenu(hal, layar, 'admin', 'tagihan');
      const h = dalamHalaman(hal);
      await h.getByText('Belum ada tagihan').waitFor();
      await h.getByText('Rekening dan petunjuk bayar belum diisi').waitFor();
      await h.getByText('WhatsApp tagihan dan pengingat belum aktif.').or(h.getByText('Pengingat tagihan belum aktif.')).count();
      await cek(hal, `${layar}-admin-tagihan-kosong`);

      // Tanpa jenis tagihan, formulir mengarahkan ke tab Jenis.
      await pergi(hal, '#/admin/tagihan/buat/massal');
      await h.getByRole('link', { name: 'Buka Jenis Tagihan' }).click();
      await h.getByRole('button', { name: 'Tambah Jenis' }).click();
      const dialog = dialogDari(hal);
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await dialog.getByText('Nama jenis tagihan wajib diisi.').waitFor();
      await dialog.locator('[name="nama"]').fill('Syahriah');
      await dialog.locator('[name="nominal"]').fill('500000');
      assert.equal(await dialog.locator('[name="nominal"]').inputValue(), '500.000');
      await cek(hal, `${layar}-admin-tagihan-jenis-form`, false);
      await dialog.getByRole('button', { name: 'Simpan' }).click();
      await toast(hal, 'Jenis tagihan tersimpan.');
      await h.getByText('Belum dipakai').waitFor();
      await cek(hal, `${layar}-admin-tagihan-jenis`);

      await pergi(hal, '#/admin/tagihan');
      await h.getByRole('link', { name: 'Buat Tagihan Massal' }).click();
      const form = h.locator('[data-form-buat="massal"]');
      await form.locator('[data-baris-santri]').nth(3).waitFor();
      await form.getByRole('button', { name: 'Periksa Tagihan' }).click();
      await h.getByText('Pilih jenis tagihan.').waitFor();
      await form.locator('[name="jenisId"]').selectOption({ label: 'Syahriah' });
      assert.equal(await form.locator('[name="nominal"]').inputValue(), '500.000');
      assert.equal(await form.locator('[name="periode"]').inputValue(), bulanIni());
      await form.locator('[name="jatuhTempo"]').fill(tgl(10));
      // Daud tidak ditagih; Bilal mendapat potongan.
      await form.locator(`[data-pilih="${d.daud}"]`).uncheck();
      await form.locator(`[data-potongan="${d.bilal}"]`).fill('100000');
      await form.locator(`[data-ket="${d.bilal}"]`).fill('Beasiswa');
      assert.match(await form.locator('[data-ringkas-buat]').textContent(), /3 tagihan, total Rp1\.400\.000/);
      // Pencarian hanya menyaring tampilan, bukan pilihan.
      await form.locator('[data-filter="q"]').fill('Bilal');
      await sampai(async () => (await form.locator('[data-baris-santri]').count()) === 1, 'pencarian santri');
      assert.match(await form.locator('[data-ringkas-buat]').textContent(), /3 tagihan/);
      await form.locator('[data-filter="q"]').fill('');
      assert.equal(await form.locator(`[data-potongan="${d.bilal}"]`).inputValue(), '100.000');
      await cek(hal, `${layar}-admin-tagihan-massal`);
      await form.getByRole('button', { name: 'Periksa Tagihan' }).click();
      assert.match(await dialog.textContent(), /Buat 3 Tagihan\?[\s\S]*Rp1\.400\.000/);
      assert.equal(isi('Tagihan').length, 0);
      await cek(hal, `${layar}-admin-tagihan-massal-konfirmasi`, false);
      await dialog.getByRole('button', { name: 'Buat Tagihan' }).click();
      await toast(hal, '3 tagihan dibuat.');
      await hal.waitForFunction(() => location.hash === '#/admin/tagihan');
      await sampai(async () => /Rp1\.400\.000/.test(await h.locator('[data-total="tertagih"]').textContent()), 'ringkasan total');
      assert.equal(isi('Tagihan').length, 3);
      assert.match(await h.locator('[data-hasil]').textContent(), /Bilal[\s\S]*Rp400\.000/);
      await cek(hal, `${layar}-admin-tagihan-daftar`);

      await h.locator('[data-cari]').fill('Chairul');
      await sampai(async () => (await h.locator('[data-hasil] tbody tr').count()) === 1, 'pencarian daftar');
      await h.locator('[data-cari]').fill('zzz');
      await h.getByText('Tidak ada yang cocok').waitFor();
      await h.locator('[data-cari]').fill('');

      // Massal kedua: santri yang sudah ditagih tidak bisa dipilih.
      await h.getByRole('link', { name: 'Buat Tagihan Massal' }).click();
      await form.locator('[data-baris-santri]').nth(3).waitFor();
      await form.locator('[name="jenisId"]').selectOption({ label: 'Syahriah' });
      assert.equal(await form.locator(`[data-pilih="${d.ahmad}"]`).isDisabled(), true);
      assert.equal(await form.locator(`[data-pilih="${d.daud}"]`).isDisabled(), false);
      assert.match(await form.locator(`[data-baris-santri="${d.ahmad}"]`).textContent(), /Sudah punya tagihan ini/);
      assert.match(await form.locator('[data-ringkas-buat]').textContent(), /1 tagihan/);

      // Tagihan satuan: ganda ditolak server, lalu jenis lain berhasil dan membuka rinciannya.
      await pergi(hal, '#/admin/tagihan/buat/satuan');
      const satu = h.locator('[data-form-buat="satuan"]');
      await satu.locator('[name="santri"]').selectOption(d.ahmad);
      await satu.locator('[name="jenisId"]').selectOption({ label: 'Syahriah' });
      await satu.locator('[name="jatuhTempo"]').fill(tgl(5));
      assert.match(await satu.locator('[data-ringkas-buat]').textContent(), /sudah punya tagihan/);
      await satu.getByRole('button', { name: 'Buat Tagihan' }).click();
      await satu.locator('[data-pesan] .peringatan, [data-galat]').first().waitFor();
      assert.equal(isi('Tagihan').length, 3);
      await satu.locator('[name="santri"]').selectOption(d.daud);
      await satu.locator('[name="potongan"]').fill('600000');
      await satu.getByRole('button', { name: 'Buat Tagihan' }).click();
      await h.getByText('Potongan harus lebih kecil dari nominal.').waitFor();
      await satu.locator('[name="potongan"]').fill('');
      await cek(hal, `${layar}-admin-tagihan-satuan`);
      await satu.getByRole('button', { name: 'Buat Tagihan' }).click();
      await toast(hal, '1 tagihan dibuat.');
      await hal.waitForFunction(() => location.hash.startsWith('#/admin/tagihan/rinci/'));
      await h.locator('[data-biaya]').getByText('Syahriah').waitFor();
      assert.match(await h.locator('[data-santri]').textContent(), /Daud Hakim/);
      assert.equal(isi('Tagihan').length, 4);
      assert.deepEqual(t.masalah.filter((m) => !/SUDAH_ADA/.test(m)), []);
      await t.tutup();
    });

    test('rincian: bayar sebagian dengan bukti, koreksi, pelunasan, batal, ubah, dan sembunyikan', async () => {
      const { d, buat, isi, rekening } = siapkan();
      rekening();
      const id = buat();
      const t = await sebagai(d.admin, layar, 'admin');
      const hal = t.hal;
      await pergi(hal, '#/admin/tagihan');
      const h = dalamHalaman(hal);
      await h.getByRole('link', { name: /^Bayar Syahriah Ahmad/ }).click();
      await h.getByRole('heading', { name: 'Catat Pembayaran Baru' }).waitFor();
      assert.match(await h.locator('[data-santri]').textContent(), /081200000001/);
      assert.match(await h.locator('[data-jadwal]').textContent(), /Penerbitan Tagihan[\s\S]*Pengingat H-3[\s\S]*Konfirmasi Lunas/);
      await cek(hal, `${layar}-admin-tagihan-rinci`);

      const form = h.locator('[data-form-bayar]');
      await form.getByRole('button', { name: 'Simpan Pembayaran' }).click();
      await h.getByText('Jumlah bayar wajib diisi.').waitFor();
      await form.locator('[name="jumlah"]').fill('900000');
      await form.getByRole('button', { name: 'Simpan Pembayaran' }).click();
      await h.getByText('Jumlah melebihi sisa tagihan Rp500.000.').waitFor();
      await form.locator('[name="jumlah"]').fill('200000');
      await form.getByRole('button', { name: 'Simpan Pembayaran' }).click();
      await h.getByText('Pilih cara bayar.').waitFor();
      await pilihTombol(form, 'cara', 'Transfer');
      await form.locator('[data-berkas-bukti]').setInputFiles(await gambarContoh(hal, 1800, 2400));
      await form.locator('[data-pratinjau] img').waitFor();
      await form.locator('[name="catatan"]').fill('Disetor wali');
      await form.getByRole('button', { name: 'Simpan Pembayaran' }).click();
      await toast(hal, 'Sisa Rp300.000.');
      await toast(hal, 'Bukti bayar tersimpan.');
      await h.getByRole('button', { name: /^Lihat bukti Rp200\.000/ }).waitFor();
      assert.ok(isi('Pembayaran')[0].bukti_id, 'bukti tercatat');
      await sampai(async () => /Sisa Rp300\.000/.test(await h.locator('[data-status-tagihan]').textContent()), 'lencana sebagian');
      await sampai(async () => (await form.locator('[name="jumlah"]').inputValue()) === '', 'formulir bersih');
      assert.equal(await h.getByRole('button', { name: 'Sembunyikan' }).count(), 0);
      await cek(hal, `${layar}-admin-tagihan-sebagian`);

      await h.getByRole('button', { name: /^Lihat bukti/ }).click();
      await dialogDari(hal).locator('img[alt="Bukti bayar"]').waitFor();
      await cek(hal, `${layar}-admin-tagihan-bukti`, false);
      await dialogDari(hal).getByRole('button', { name: 'Tutup' }).click();

      // Ganti bukti wajib beralasan.
      await h.getByRole('button', { name: /^Ganti bukti/ }).click();
      const dialog = dialogDari(hal);
      await dialog.getByRole('button', { name: 'Unggah', exact: true }).click();
      await dialog.getByText('Pilih gambar bukti.').waitFor();
      await dialog.locator('[data-berkas-bukti]').setInputFiles(await gambarContoh(hal, 700, 900));
      await dialog.locator('[data-pratinjau] img').waitFor();
      await dialog.getByRole('button', { name: 'Unggah', exact: true }).click();
      await dialog.locator('[data-galat]').waitFor();
      await dialog.locator('textarea[name="alasan"]').fill('Foto sebelumnya buram');
      const lama = isi('Pembayaran')[0].bukti_id;
      await dialog.getByRole('button', { name: 'Unggah', exact: true }).click();
      await toast(hal, 'Bukti bayar tersimpan.');
      await dialog.waitFor({ state: 'detached' });
      assert.notEqual(isi('Pembayaran')[0].bukti_id, lama);

      await h.getByRole('button', { name: /^Koreksi pembayaran/ }).click();
      await dialog.locator('[name="jumlah"]').fill('250000');
      await dialog.locator('textarea[name="alasan"]').fill('Salah ketik jumlah');
      await cek(hal, `${layar}-admin-tagihan-koreksi`, false);
      await dialog.getByRole('button', { name: 'Simpan Koreksi' }).click();
      await toast(hal, 'Koreksi tersimpan.');
      await sampai(async () => /Rp250\.000/.test(await h.locator('[data-sisa]').textContent()), 'sisa setelah koreksi');

      // Pelunasan lewat tombol sisa.
      await h.getByRole('button', { name: /Bayar Sisa Pelunasan \(Rp250\.000\)/ }).click();
      assert.equal(await form.locator('[name="jumlah"]').inputValue(), '250.000');
      await pilihTombol(form, 'cara', 'Tunai');
      await form.getByRole('button', { name: 'Simpan Pembayaran' }).click();
      await toast(hal, 'Tagihan lunas.');
      await h.locator('[data-sudah-lunas]').waitFor();
      assert.equal(isi('Tagihan')[0].status, 'Lunas');
      await sampai(async () => (await h.locator('[data-bayar-id]').count()) === 2, 'dua pembayaran');
      await cek(hal, `${layar}-admin-tagihan-lunas`);

      // Batalkan keduanya, lalu ubah dan sembunyikan.
      for (const sisa of [1, 0]) {
        await h.getByRole('button', { name: /^Batalkan pembayaran/ }).first().click();
        await dialog.locator('textarea[name="alasan"]').fill('Dicatat pada santri yang salah');
        await dialog.getByRole('button', { name: 'Batalkan Bayar' }).click();
        await sampai(async () => (await h.locator('[data-bayar-id]').count()) === sisa, 'pembayaran dibatalkan');
        await dialog.waitFor({ state: 'detached' });
      }
      await h.getByRole('heading', { name: 'Catat Pembayaran Baru' }).waitFor();
      await h.getByRole('button', { name: 'Ubah Tagihan' }).click();
      await dialog.locator('[name="potongan"]').fill('50000');
      await dialog.locator('[name="keterangan"]').fill('Keringanan');
      await dialog.locator('textarea[name="alasan"]').fill('Keputusan pengurus');
      await cek(hal, `${layar}-admin-tagihan-ubah`, false);
      await dialog.getByRole('button', { name: 'Simpan Perubahan' }).click();
      await toast(hal, 'Tagihan diperbarui.');
      await sampai(async () => /Rp450\.000/.test(await h.locator('[data-sisa]').textContent()), 'total setelah diubah');
      await sampai(async () => (await h.getByRole('button', { name: 'Sembunyikan' }).count()) === 1, 'tombol sembunyikan');
      await h.getByRole('button', { name: 'Sembunyikan' }).click();
      await dialog.locator('textarea[name="alasan"]').fill('Tagihan keliru');
      await dialog.getByRole('button', { name: 'Sembunyikan' }).click();
      await toast(hal, 'Tagihan disembunyikan.');
      await hal.waitForFunction(() => location.hash === '#/admin/tagihan');
      await h.getByText('Belum ada tagihan').waitFor();
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('cara bayar di Pengaturan dan saklar tagihan di Notifikasi WA', async () => {
      const { d, s, a } = siapkan();
      const t = await sebagai(d.admin, layar, 'admin');
      const hal = t.hal;
      await pergi(hal, '#/admin/tagihan');
      await dalamHalaman(hal).getByRole('link', { name: 'Rekening & Cara Bayar' }).click();
      const form = hal.locator('[data-form-bayar]:visible');
      await form.waitFor();
      await form.locator('[name="rekening"]').fill('7123456789');
      await form.getByRole('button', { name: 'Simpan Pembayaran' }).click();
      await form.locator('[data-galat]').waitFor();
      await form.locator('[name="bank"]').fill('Bank Syariah Indonesia');
      await form.locator('[name="nama"]').fill('Yayasan Mutiara Shirotol Mustaqim');
      await form.locator('[name="petunjuk"]').fill('Kirim bukti kepada Admin.');
      await cek(hal, `${layar}-admin-cara-bayar`);
      await form.getByRole('button', { name: 'Simpan Pembayaran' }).click();
      await toast(hal, 'Cara bayar tersimpan.');
      assert.equal(s.harus(a, 'bayarAtur', {}).rekening, '7123456789');

      await pergi(hal, '#/admin/notifikasi');
      const wa = dalamHalaman(hal);
      await wa.locator('[name="tagihan"]').waitFor({ state: 'attached' });
      await wa.locator('[name="token"]').fill(TOKEN);
      // Saklar tagihan dan pengingat sudah hidup bawaan; saklar utama dinyalakan.
      assert.equal(await wa.locator('[name="tagihan"]').isChecked(), true);
      assert.equal(await wa.locator('[name="pengingat"]').isChecked(), true);
      await wa.locator('label.saklar:has([name="aktif"])').click();
      await wa.locator('[name="sebelum"]').fill('40');
      await wa.locator('form:has([name="tagihan"]) [type="submit"]').first().click();
      await wa.locator('[data-galat]').first().waitFor();
      await wa.locator('[name="sebelum"]').fill('5');
      await cek(hal, `${layar}-admin-notifikasi-tagihan`);
      await wa.locator('form:has([name="tagihan"]) [type="submit"]').first().click();
      await sampai(() => { const r = s.harus(a, 'waAtur', {}); return r.tagihan && r.jadwal.sebelum === 5; }, 'pengaturan WA tersimpan');
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });
  });

  describe('Tagihan wali di layar ' + layar, () => {
    test('popup setelah login, halaman Tagihan dua anak, bukti, dan salin rekening', async () => {
      const { d, a, s, buat, bayar, rekening } = siapkan();
      rekening();
      const lewat = buat({ jatuhTempo: tgl(-4) });
      buat({ jenisId: d.buku, periode: 'Semester Ganjil 2026/2027', nominal: 250000, daftar: [{ santriId: d.bilal, potongan: 50000, keterangan: 'Anak kedua' }] });
      const cicil = bayar(lewat, 100000, { cara: 'Transfer' });
      s.harus(a, 'pembayaranBukti', { id: cicil, foto: jpeg(600, 800, 4000) });
      const lunas = buat({ jenisId: d.buku, periode: 'Daftar Ulang', nominal: 250000, jatuhTempo: tgl(-30) });
      bayar(lunas, 250000);

      const t = await u.buka(layar);
      const hal = t.hal;
      await t.konteks.grantPermissions(['clipboard-read', 'clipboard-write']);
      await masuk(hal, d.akunHasan);
      const popup = hal.locator('[data-popup-tagihan]');
      await popup.waitFor();
      assert.match(await popup.textContent(), /Ahmad[\s\S]*Rp400\.000[\s\S]*Bilal[\s\S]*Rp200\.000/);
      assert.equal((await popup.locator('[data-total-popup]').textContent()).trim(), 'Rp600.000');
      assert.match(await popup.textContent(), /Terlambat 4 hari[\s\S]*7123456789/);
      await cek(hal, `${layar}-wali-popup`, false);
      await popup.getByRole('button', { name: /Lihat & Bayar Tagihan/ }).click();
      await tunggu(hal, 'wali', 'tagihan');
      const h = dalamHalaman(hal);
      await h.locator('[data-tagihan]').first().waitFor();
      assert.match(await h.locator('[data-total]').textContent(), /Rp400\.000[\s\S]*Ahmad/);
      assert.match(await h.textContent(), /juga punya tagihan belum lunas/);
      assert.equal(await h.locator('[data-tagihan]').count(), 1);
      await cek(hal, `${layar}-wali-tagihan`);

      await h.getByRole('button', { name: /^Salin/ }).click();
      await toast(hal, 'Nomor rekening disalin.');
      await h.getByRole('button', { name: /^Lihat bukti Rp100\.000/ }).click();
      await dialogDari(hal).locator('img[alt="Bukti bayar"]').waitFor();
      await dialogDari(hal).getByRole('button', { name: 'Tutup' }).click();

      await pilihTombol(h, 'tab-tagihan', 'lunas');
      await h.locator(`[data-tagihan="${lunas}"]`).waitFor();
      await cek(hal, `${layar}-wali-tagihan-lunas`);
      await pilihTombol(h, 'tab-tagihan', 'belum');

      await h.getByRole('button', { name: /juga punya tagihan belum lunas/ }).click();
      await sampai(async () => /Rp200\.000/.test(await dalamHalaman(hal).locator('[data-total]').textContent()), 'ganti anak');
      assert.match(await dalamHalaman(hal).textContent(), /Anak kedua/);

      // Popup tidak muncul lagi selama sesi yang sama.
      await P.pilihMenu(hal, layar, 'wali', 'beranda');
      await dalamHalaman(hal).locator('[data-ringkas-tagihan]', { hasText: 'Rp200.000' }).waitFor();
      assert.equal(await dialogDari(hal).count(), 0);
      await cek(hal, `${layar}-wali-beranda-tagihan`);
      await hal.reload();
      await dalamHalaman(hal).locator('[data-ringkas-tagihan]', { hasText: 'Rp200.000' }).waitFor();
      assert.equal(await dialogDari(hal).count(), 0);
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('tanpa tunggakan tidak ada popup; Nanti Saja menutup popup', async () => {
      const { d, buat, bayar } = siapkan();
      const imam = buat({ daftar: [{ santriId: d.chairul }] });
      const t = await sebagai(d.akunImam, layar, 'wali');
      const popup = t.hal.locator('[data-popup-tagihan]');
      await popup.waitFor();
      assert.match(await popup.textContent(), /Silakan hubungi Admin pondok/);
      await t.hal.getByRole('button', { name: 'Tutup / Nanti Saja' }).click();
      await popup.waitFor({ state: 'detached' });
      await pergi(t.hal, '#/wali/tagihan');
      await dalamHalaman(t.hal).getByText('Rekening dan petunjuk bayar belum diisi').waitFor();
      assert.equal(await dialogDari(t.hal).count(), 0);
      await t.tutup();

      bayar(imam, 500000);
      const t2 = await sebagai(d.akunImam, layar, 'wali');
      await dalamHalaman(t2.hal).locator('[data-ringkas-tagihan]', { hasText: 'Tidak ada tunggakan' }).waitFor();
      assert.equal(await dialogDari(t2.hal).count(), 0);
      await pergi(t2.hal, '#/wali/tagihan');
      await dalamHalaman(t2.hal).getByText('Semua tagihan').waitFor();
      assert.deepEqual(t2.masalah, []);
      await t2.tutup();
    });
  });
}
