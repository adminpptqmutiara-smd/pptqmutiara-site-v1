'use strict';
/** Tahap 9B di browser: halaman Supreme milik Admin Putra (pengurus, kelas kitab, absen, catatan, sambungan). */
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { siapkan, isiMasuk, pilihMenu, periksaTampilan, tenang, LAYAR } = require('./lib/peramban');
const { reqId } = require('./lib/bantu');

const JAM = 3600 * 1000;
const tgl = () => new Date(Date.now() + 7 * JAM).toISOString().slice(0, 10);

let u;
before(async () => { u = await siapkan(); });
after(async () => { await u?.selesai(); });

const SANDI_ADMIN = { username: 'admin', password: 'admin-rahasia' };

/** Masuk sebagai Admin Putra lalu buka menu Supreme. */
async function bukaSupreme(layar, tab) {
  const t = await u.buka(layar);
  await isiMasuk(t.hal, SANDI_ADMIN, 'Putra');
  await t.hal.waitForFunction(() => location.hash.startsWith('#/admin'));
  await t.hal.locator('h1:visible').first().waitFor();
  await pilihMenu(t.hal, layar, 'admin', 'supreme');
  if (tab) {
    await t.hal.locator('.tab-bar a', { hasText: tab }).click();
    await tenang(t.hal);
  }
  return t;
}

const isi = (s, sheet) => JSON.parse(s.jalankan(`dbReset_(); JSON.stringify(dbSemua_('${sheet}', { termasukDihapus: true }))`));

for (const layar of Object.keys(LAYAR)) {
  describe('Halaman Supreme Admin Putra di layar ' + layar, () => {
    test('tambah guru Taklim, buat kelas, pilih anggota putra, lalu absen terlihat dan bisa dikoreksi', async () => {
      const { d } = u.dataBaru();
      const { s: su } = u.supremeBaru();
      const t = await bukaSupreme(layar);
      const { hal } = t;
      assert.equal(await hal.locator('h1:visible').first().textContent(), 'Supreme');

      // --- Pengurus ---
      await hal.getByRole('button', { name: 'Tambah Pengurus' }).click();
      const dlg = hal.locator('dialog[open]');
      await dlg.locator('#sp-nama').fill('Ust. Ibrahim Nur');
      await dlg.locator('#sp-no_wa').fill('081300000555');
      await dlg.getByText('Ustadz Taklim', { exact: true }).click();
      await dlg.getByRole('button', { name: 'Simpan dan Buat Akun' }).click();
      const kartu = hal.locator('[data-kartu-akun]');
      await kartu.waitFor();
      const username = await kartu.locator('[data-username]').textContent();
      const password = await kartu.locator('[data-sandi]').textContent();
      assert.match(await kartu.textContent(), /unit=supreme/);
      await periksaTampilan(hal, 'kartu akun supreme ' + layar);
      await hal.locator('dialog[open] button.tombol', { hasText: 'Tutup' }).click();
      await hal.locator('td[data-label="Nama"]', { hasText: 'Ust. Ibrahim Nur' }).waitFor();
      await periksaTampilan(hal, 'supreme pengurus ' + layar);

      // --- Kelas kitab ---
      await hal.locator('.tab-bar a', { hasText: 'Kelas Kitab' }).click();
      await hal.getByRole('heading', { name: 'Belum ada data' }).waitFor();
      await hal.getByRole('button', { name: 'Tambah Kelas' }).click();
      await dlg.locator('#sk-nama').fill('Safinah');
      await dlg.locator('#sk-pengajar_id').selectOption({ label: 'Ust. Ibrahim Nur' });
      await dlg.getByRole('button', { name: 'Simpan', exact: true }).click();
      const baris = hal.locator('tr[data-baris]', { hasText: 'Safinah' });
      await baris.waitFor();
      assert.match(await baris.textContent(), /Ust\. Ibrahim Nur/);

      // --- Anggota: santri Putra dan Putri dalam satu kelas ---
      await baris.getByRole('button', { name: 'Anggota' }).click();
      await dlg.getByText('Santri Putra').waitFor();
      await dlg.getByText('Ahmad', { exact: false }).first().click();
      await periksaTampilan(hal, 'supreme anggota ' + layar);
      await dlg.getByRole('button', { name: 'Simpan Anggota' }).click();
      await dlg.waitFor({ state: 'detached' });
      await hal.locator('tr[data-baris]', { hasText: 'Safinah' }).getByText(/Putra 1/).waitFor();
      const kelas = isi(su, 'KelasKitab').find((k) => k.nama === 'Safinah');
      assert.ok(kelas && kelas.pengajar_id);
      assert.equal(isi(su, 'AnggotaKelas').filter((a) => a.kelas_id === kelas.id).length, 1);

      // --- Guru mengisi absen lewat API, Admin melihatnya di tab Absen ---
      const tk = su.aktifkan({ username: username.trim(), password: password.trim() }, 'rahasia123');
      const ahmad = isi(su, 'AnggotaKelas')[0].santri_id;
      su.harus(tk, 'absenSimpan', {
        kelas_id: kelas.id, tanggal: tgl(), sesi: 'Subuh', materi: 'Bab Thaharah', absen: [{ santri_id: ahmad, status: 'Sakit', keterangan: 'Demam' }]
      }, { reqId: reqId() });
      await hal.locator('.tab-bar a', { hasText: 'Absen Taklim' }).click();
      const absen = hal.locator('tr[data-baris]', { hasText: 'Safinah' });
      await absen.waitFor();
      assert.match(await absen.textContent(), /Bab Thaharah/);
      await periksaTampilan(hal, 'supreme absen ' + layar);

      // Koreksi: Sakit menjadi Hadir, wajib beralasan.
      await absen.getByRole('button', { name: /^Koreksi absen/ }).click();
      await dlg.getByRole('button', { name: 'Simpan Koreksi' }).click();
      await dlg.locator('.pesan-galat').first().waitFor();
      assert.equal(isi(su, 'Absen').filter((a) => a.status === 'Hadir').length, 0, 'tanpa alasan tidak tersimpan');
      await dlg.locator('#koreksi-alasan').fill('Santri sudah sehat dan hadir');
      await dlg.locator('input[name="status:putra:' + d.ahmad + '"][value="Hadir"]').check({ force: true });
      await dlg.getByRole('button', { name: 'Simpan Koreksi' }).click();
      await dlg.waitFor({ state: 'detached' });
      await hal.getByText(/Hadir 1/).first().waitFor();
      assert.deepEqual(isi(su, 'Absen').map((x) => x.status), ['Hadir']);
      assert.match(JSON.stringify(isi(su, 'LogAudit')), /koreksi/);
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('catatan Taklim tampil dan bisa disembunyikan; status sambungan dan kirim sekarang', async () => {
      const { s: putra, d } = u.dataBaru();
      const { s: su } = u.supremeBaru();
      const delegasi = () => putra.harus(putra.admin(), 'tokenSupreme').token;
      const guru = su.harus(delegasi(), 'supremePegawaiSimpan', { nama: 'Ust. Luqman Hakim', no_wa: '081300000002', peran: ['ustadz_taklim'], status: 'Aktif' });
      const kelas = su.harus(delegasi(), 'supremeKelasSimpan', { nama: 'Jurumiyah', level: '', pengajar_id: guru.id }).id;
      su.harus(delegasi(), 'supremeAnggotaSimpan', { kelas_id: kelas, anggota: ['putra:' + d.ahmad] });
      const tk = su.aktifkan(guru.akunBaru);
      su.harus(tk, 'catatanSimpan', { tugas: 'taklim', santri_id: 'putra:' + d.ahmad, tanggal: tgl(), sifat: 'Apresiasi', isi: 'Aktif bertanya di kelas.' }, { reqId: reqId() });

      const t = await bukaSupreme(layar, 'Sambungan');
      const { hal } = t;
      await hal.getByText(/sudah sampai di Putra dan Putri|menunggu dikirim/).waitFor();
      await periksaTampilan(hal, 'supreme sambungan ' + layar);
      await hal.getByRole('button', { name: 'Kirim Sekarang' }).click();
      await hal.getByText('Semua terkirim.').waitFor();

      await hal.locator('.tab-bar a', { hasText: 'Catatan Taklim' }).click();
      const baris = hal.locator('tr[data-baris]', { hasText: 'Aktif bertanya di kelas.' });
      await baris.waitFor();
      assert.match(await baris.textContent(), /Putra/);
      await periksaTampilan(hal, 'supreme catatan ' + layar);
      await baris.getByRole('button', { name: /^Sembunyikan catatan/ }).click();
      const dlg = hal.locator('dialog[open]');
      await dlg.getByRole('button', { name: 'Sembunyikan' }).click();
      await dlg.locator('.pesan-galat').first().waitFor();
      await dlg.locator('#sembunyi-alasan').fill('Salah santri');
      await dlg.getByRole('button', { name: 'Sembunyikan' }).click();
      await dlg.waitFor({ state: 'detached' });
      await hal.getByRole('heading', { name: 'Belum ada data' }).waitFor();
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });
  });
}
