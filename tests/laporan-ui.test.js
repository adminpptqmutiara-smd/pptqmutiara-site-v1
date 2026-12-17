'use strict';
/** Uji tahap 7 di Chrome: laporan semua portal beserta unduhan Excel dan PDF, dasbor, arsip media, dan rangkuman. */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const P = require('./lib/peramban');
const { masuk, tunggu, pergi, tenang, periksaTampilan, periksaMuat, potret } = P;
const { jpeg } = require('./lib/bantu');

const JAM = 3600 * 1000;
const tgl = (selisih = 0) => new Date(Date.now() + 7 * JAM + selisih * 24 * JAM).toISOString().slice(0, 10);

let u;
before(async () => { u = await P.siapkan(); });
after(async () => { await u?.selesai(); });

function siapkan() {
  const { s, d } = u.dataBaru(['akun_tahfizh', 'akun_musyrif', 'akunHasan']);
  const a = s.admin();
  s.ctx.menitSekarang_ = () => 10 * 60;
  const t = { admin: a };
  Object.entries({ tahfizh: d.akun_tahfizh, musyrif: d.akun_musyrif, hasan: d.akunHasan })
    .forEach(([k, akun]) => { t[k] = s.masuk(akun.username, akun.password).data.token; });
  d.ringan = s.harus(a, 'jenisSimpan', { nama: 'Terlambat shalat Subuh', kategori: 'Ringan', sanksi: '' }).id;
  d.sedang = s.harus(a, 'jenisSimpan', { nama: 'Membawa gawai', kategori: 'Sedang', sanksi: '' }).id;
  d.spp = s.harus(a, 'jenisTagihanSimpan', { nama: 'Syahriah', nominal: 500000, periode: 'Bulanan' }).id;
  const setor = (isi) => s.harus(t.tahfizh, 'setoranSimpan', Object.assign({
    santri_id: d.ahmad, tanggal: tgl(), surah_awal: 78, ayat_awal: 1, surah_akhir: 78, ayat_akhir: 10, jumlah: 8, satuan: 'baris', kelancaran: 'Lancar'
  }, isi));
  setor({});
  setor({ santri_id: d.chairul, jumlah: 2, satuan: 'halaman', kelancaran: 'Cukup', catatan: '=HYPERLINK("x")' });
  // Absen Taklim ditulis di Supreme lalu disalin ke unit; di sini salinannya langsung dimasukkan.
  s.ctx.__isi = {
    sesi: { id: 'sesi-laporan-ui-0001', tanggal: tgl(), sesi: 'Pagi', materi: 'Thaharah', kelas_id: d.k2, pengisi_nama: 'Ust. Luqman Hakim' },
    kelas: { id: d.k2, nama: 'Safinah', level: '', pengajar_nama: 'Ust. Luqman Hakim' },
    absen: [{ santri_id: d.bilal, status: 'Hadir', keterangan: '' }, { santri_id: d.chairul, status: 'Alpa', keterangan: '' }]
  };
  s.jalankan('layananTaklimSesi_({ dari: "supreme" }, __isi)');
  s.harus(t.musyrif, 'laporanSimpan', { asrama_id: d.r1, tanggal: tgl(), kegiatan: 'Takrir', waktu: 'Malam', uraian: 'Berjalan baik', absen: [{ santri_id: d.ahmad, status: 'Hadir' }, { santri_id: d.daud, status: 'Sakit', keterangan: 'Demam' }] });
  const langgar = (isi) => s.harus(t.musyrif, 'pelanggaranSimpan', Object.assign({ santri_id: d.ahmad, jenis_id: d.ringan, tanggal: tgl(), kronologi: 'KRONOLOGI-RAHASIA', sanksi: 'Menyapu masjid', tindak_lanjut: 'Sedang Dibina' }, isi));
  langgar({});
  langgar({ santri_id: d.daud, jenis_id: d.sedang });
  s.harus(t.musyrif, 'tamuSimpan', { tanggal: tgl(), jam_datang: '08:00', nama: 'Bapak Ridwan', asal: 'Bekasi', keperluan: 'Menjenguk', santri_id: d.ahmad, no_hp: '081299998888' });
  const tagih = (santriId, periode) => s.harus(a, 'tagihanBuat', { jenisId: d.spp, periode, jatuhTempo: tgl(5), nominal: 500000, daftar: [{ santriId }] }).ids[0];
  d.tagihanAhmad = tagih(d.ahmad, tgl().slice(0, 7));
  tagih(d.chairul, tgl().slice(0, 7));
  s.harus(a, 'pembayaranSimpan', { tagihanId: d.tagihanAhmad, jumlah: 200000, tanggal: tgl(), cara: 'Tunai' });
  d.akun = d;
  return { s, d, t, a };
}

/** Geser jam server tiruan; tanpa argumen kembali ke jam sekarang. */
function jamServer(s, tanggal) {
  const geser = tanggal ? Date.parse(tanggal + 'T09:00:00+07:00') - Date.now() : 0;
  s.jalankan(`
    if (!globalThis.__DateAsli) globalThis.__DateAsli = Date;
    globalThis.__geser = ${geser};
    globalThis.Date = class extends globalThis.__DateAsli {
      constructor(...a) { if (a.length) super(...a); else super(globalThis.__DateAsli.now() + globalThis.__geser); }
      static now() { return globalThis.__DateAsli.now() + globalThis.__geser; }
    };
  `);
}

/** Media berumur dua bulan dan setoran tahun ajaran lalu. */
function siapkanArsip() {
  const { s, d } = u.dataBaru(['akun_tahfizh', 'akun_musyrif', 'akunHasan']);
  s.admin();
  const token = (akun) => s.masuk(akun.username, akun.password).data.token;
  jamServer(s, '2025-09-01');
  s.harus(token(d.akun_tahfizh), 'setoranSimpan', { santri_id: d.ahmad, tanggal: '2025-09-01', surah_awal: 78, ayat_awal: 1, surah_akhir: 78, ayat_akhir: 10, jumlah: 8, satuan: 'baris', kelancaran: 'Lancar' });
  jamServer(s, tgl(-60));
  const musyrif = token(d.akun_musyrif);
  const wali = token(d.akunHasan);
  d.laporan = s.harus(musyrif, 'laporanSimpan', { asrama_id: d.r1, tanggal: tgl(-60), kegiatan: 'Takrir', waktu: 'Malam', uraian: 'Berjalan baik', absen: [{ santri_id: d.ahmad, status: 'Hadir' }, { santri_id: d.daud, status: 'Hadir' }] }).id;
  d.fotoKegiatan = s.harus(musyrif, 'kegiatanFoto', { id: d.laporan, foto: jpeg(800, 600, 900) }).fotoId;
  const profil = () => ({ jenis: 'santri', id: d.ahmad, foto: jpeg(600, 800, 500), kecil: jpeg(96, 128, 200) });
  d.fotoLama = s.harus(wali, 'fotoSimpan', profil()).fotoId;
  d.fotoAktif = s.harus(wali, 'fotoSimpan', profil()).fotoId;
  jamServer(s);
  s.ctx.tugasBulanan();
  return { s, d };
}
/** Daftar isi ZIP dan nama lembar tiap Excel di dalamnya, dibaca pustaka lain. */
const bacaZip = (berkas) => JSON.parse(execFileSync('python3', ['-I', '-c',
  'import openpyxl,zipfile,io,json,sys\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\n' +
  'x={n:{s.title:[[str(c.value) if c.value is not None else "" for c in r] for r in s.iter_rows()] for s in openpyxl.load_workbook(io.BytesIO(z.read(n))).worksheets} for n in z.namelist() if n.endswith(".xlsx")}\n' +
  'print(json.dumps({"nama":sorted(z.namelist()),"excel":x,"kepala":[z.read(n)[:2].hex() for n in z.namelist() if n.endswith(".jpg")]}))', berkas], { maxBuffer: 20e6 }).toString());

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
const sampai = async (fungsi, pesan) => {
  for (let i = 0; i < 80; i++) { if (await fungsi()) return; await new Promise((r) => setTimeout(r, 100)); }
  assert.fail(pesan);
};
/** Klik tombol unduh lalu kembalikan lokasi berkas yang tersimpan. */
async function unduhan(hal, tombol, nama) {
  const [berkas] = await Promise.all([hal.waitForEvent('download', { timeout: 30000 }), tombol.click()]);
  const tujuan = path.join(P.HASIL, nama + path.extname(berkas.suggestedFilename()));
  await berkas.saveAs(tujuan);
  return { tujuan, nama: berkas.suggestedFilename() };
}
/** Isi berkas Excel dibaca pustaka lain (openpyxl) agar formatnya teruji sungguhan. */
const bacaExcel = (berkas) => JSON.parse(execFileSync('python3', ['-I', '-c',
  'import openpyxl,json,sys\nw=openpyxl.load_workbook(sys.argv[1])\nprint(json.dumps({s.title:[[str(c.value) if c.value is not None else "" for c in r] for r in s.iter_rows()] for s in w.worksheets}))', berkas]).toString());
const bacaPdf = (berkas) => execFileSync('pdftotext', ['-layout', berkas, '-']).toString();

/** Pindah tab laporan lalu tunggu tabnya aktif: judul "Daftar (n baris)" tab lama bisa sama dengan tab baru. */
async function bukaJenis(l, jenis) {
  await l.locator(`[data-jenis="${jenis}"]`).click();
  await l.locator(`[data-jenis="${jenis}"][aria-current="page"]`).waitFor();
}

for (const layar of Object.keys(P.LAYAR)) {
  describe('Laporan di layar ' + layar, () => {
    test('Admin: lima jenis laporan, saringan, pencarian, Excel, dan PDF', async () => {
      const { d } = siapkan();
      const t = await sebagai(d.admin, layar, 'admin');
      const hal = t.hal;
      await P.pilihMenu(hal, layar, 'admin', 'rekap');
      const h = dalamHalaman(hal);
      await h.locator('[data-utama]').getByRole('link', { name: 'Laporan', exact: true }).click();
      const l = h.locator('[data-laporan-halaman]');
      await l.getByRole('heading', { name: /Daftar \(2 baris\)/ }).waitFor();
      assert.match(await l.locator('[data-ringkasan]').textContent(), /Setoran\s*2[\s\S]*2,5/);
      await cek(hal, `${layar}-laporan-admin-hafalan`);
      await l.getByText('Per Bulan').click();
      await l.locator('[data-grafik]').getByText('2,5 halaman · 2 setoran').waitFor();

      // Saringan santri dan pencarian.
      await l.locator('[data-saring="santri"]').selectOption(d.chairul);
      await l.getByRole('heading', { name: /Daftar \(1 baris\)/ }).waitFor();
      await l.locator('[data-saring="santri"]').selectOption('');
      await l.locator('[data-cari]').fill('zzz');
      await l.getByText('Tidak ada yang cocok').waitFor();
      await l.locator('[data-cari]').fill('');
      await l.getByRole('heading', { name: /Daftar \(2 baris\)/ }).waitFor();

      const x = await unduhan(hal, l.getByRole('button', { name: 'Unduh Excel' }), `${layar}-hafalan`);
      assert.match(x.nama, /^laporan-hafalan-unit-putra-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.xlsx$/);
      const isi = bacaExcel(x.tujuan);
      assert.deepEqual(Object.keys(isi), ['Hafalan', 'Ringkasan']);
      assert.equal(isi.Hafalan.length, 3);
      assert.deepEqual(isi.Hafalan[0].slice(0, 4), ['Tanggal', 'Santri', 'NIS', 'Halaqah']);
      // Teks berawalan tanda rumus tetap teks.
      assert.ok(isi.Hafalan.some((b) => b.includes('=HYPERLINK("x")')));
      const p = await unduhan(hal, l.getByRole('button', { name: 'Unduh PDF' }), `${layar}-hafalan`);
      const teks = bacaPdf(p.tujuan);
      assert.match(teks, /LPTQ Mutiara Shirotol Mustaqim/);
      assert.match(teks, /Laporan Hafalan/);
      assert.match(teks, /Unit Putra · Dicetak/);
      assert.match(teks, /Chairul Anwar/);
      assert.match(teks, /Halaman 1 dari 1/);

      await bukaJenis(l, 'absen');
      await l.getByRole('heading', { name: /Daftar \(4 baris\)/ }).waitFor();
      assert.match(await l.locator('[data-ringkasan]').textContent(), /Hadir\s*50%/);
      // Warna batang mengikuti status, bukan warna bawaan.
      const warna = await l.locator('[data-grafik] .grafik-rel').first().locator('.grafik-isi')
        .evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundColor));
      assert.ok(warna.length >= 2 && new Set(warna).size === warna.length, 'warna batang: ' + warna);
      await cek(hal, `${layar}-laporan-admin-absen`);
      await l.locator('[data-saring="kelas"]').selectOption({ label: 'Safinah' });
      await l.getByRole('heading', { name: /Daftar \(2 baris\)/ }).waitFor();
      await l.locator('[data-saring="asrama"]').selectOption({ label: 'Abu Bakar' });
      assert.equal(await l.locator('[data-saring="kelas"]').inputValue(), '');
      await l.getByRole('heading', { name: /Daftar \(2 baris\)/ }).waitFor();

      await bukaJenis(l, 'pelanggaran');
      await l.getByRole('heading', { name: /Daftar \(2 baris\)/ }).waitFor();
      await cek(hal, `${layar}-laporan-admin-pelanggaran`);

      await bukaJenis(l, 'tagihan');
      await l.getByRole('heading', { name: /Daftar \(2 baris\)/ }).waitFor();
      assert.equal(await l.locator('[data-rentang]').isVisible(), false);
      assert.match(await l.locator('[data-ringkasan]').textContent(), /Ditagih\s*Rp1\.000\.000[\s\S]*Dibayar\s*Rp200\.000[\s\S]*Tunggakan\s*Rp800\.000/);
      await cek(hal, `${layar}-laporan-admin-tagihan`);
      const tg = await unduhan(hal, l.getByRole('button', { name: 'Unduh Excel' }), `${layar}-tagihan`);
      const baris = bacaExcel(tg.tujuan).Tagihan;
      assert.equal(baris.length, 3);
      assert.ok(baris.some((b) => b.includes('500000') && b.includes('200000') && b.includes('300000')));
      await l.locator('[data-saring="status"]').selectOption('Sebagian');
      await l.getByRole('heading', { name: /Daftar \(1 baris\)/ }).waitFor();

      await bukaJenis(l, 'tamu');
      await l.getByRole('heading', { name: /Daftar \(1 baris\)/ }).waitFor();
      await cek(hal, `${layar}-laporan-admin-tamu`);
      const tm = await unduhan(hal, l.getByRole('button', { name: 'Unduh PDF' }), `${layar}-tamu`);
      assert.match(bacaPdf(tm.tujuan), /Bapak Ridwan/);

      // Kembali ke daftar koreksi.
      await l.getByRole('link', { name: 'Rekap', exact: true }).click();
      await h.locator('[data-utama] [data-hasil]').waitFor();
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('Musyrif: laporan asrama binaan; Ustadz: dari Rekap ke laporan', async () => {
      const { d } = siapkan();
      let t = await sebagai(d.akun_musyrif, layar, 'musyrif');
      let hal = t.hal;
      await P.pilihMenu(hal, layar, 'musyrif', 'laporan');
      let h = dalamHalaman(hal);
      await h.getByRole('heading', { name: /Daftar \(2 baris\)/ }).waitFor();
      await cek(hal, `${layar}-laporan-musyrif`);
      await bukaJenis(h, 'pelanggaran');
      await h.getByRole('heading', { name: /Daftar \(2 baris\)/ }).waitFor();
      await bukaJenis(h, 'tamu');
      await h.getByRole('heading', { name: /Daftar \(1 baris\)/ }).waitFor();
      // Tautan dari layar isian membuka laporan yang sesuai.
      for (const [asal, tautan, baris] of [['kegiatan/riwayat', 'Rekap Absen dan Unduhan', 2], ['pelanggaran', 'Grafik dan Unduhan', 2], ['tamu', 'Grafik dan Unduhan', 1]]) {
        await pergi(hal, '#/musyrif/' + asal);
        await dalamHalaman(hal).getByRole('link', { name: tautan }).click();
        await dalamHalaman(hal).getByRole('heading', { name: new RegExp('Daftar \\(' + baris + ' baris\\)') }).waitFor();
        assert.equal(await hal.evaluate(() => location.hash), '#/musyrif/laporan/' + (asal.startsWith('kegiatan') ? 'absen' : asal));
      }
      assert.deepEqual(t.masalah, []);
      await t.tutup();

      t = await sebagai(d.akun_tahfizh, layar, 'tahfizh');
      hal = t.hal;
      await P.pilihMenu(hal, layar, 'tahfizh', 'setoran');
      h = dalamHalaman(hal);
      await h.getByRole('link', { name: 'Rekap', exact: true }).click();
      await h.getByRole('link', { name: 'Grafik dan Unduhan' }).click();
      await h.getByRole('heading', { name: 'Laporan Hafalan' }).waitFor();
      await h.getByRole('heading', { name: /Daftar \(1 baris\)|Daftar \(2 baris\)/ }).waitFor();
      await cek(hal, `${layar}-laporan-tahfizh`);
      await h.getByRole('link', { name: 'Kembali ke Rekap' }).click();
      await h.getByRole('heading', { name: 'Setoran', exact: true }).waitFor();
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('Dasbor Admin: angka hari ini, grafik, petugas, WhatsApp gagal, dan pelanggaran berat', async () => {
      const { s, d, t: token, a } = siapkan();
      s.harus(a, 'waSimpan', { token: 'TOKEN-UJI-FONNTE-123456', aktif: true, otp: true, info: false, alamatWeb: 'https://lptq.github.io/web' });
      s.pegawai({ nama: 'Umar Said', no_wa: '081300000009', peran: ['musyrif'], asrama_ids: [d.r2] });
      const berat = s.harus(a, 'jenisSimpan', { nama: 'Keluar tanpa izin', kategori: 'Berat', sanksi: '' }).id;
      s.harus(token.musyrif, 'pelanggaranSimpan', { santri_id: d.ahmad, jenis_id: berat, tanggal: tgl(), kronologi: 'Malam hari', sanksi: '', tindak_lanjut: 'Sedang Dibina' });
      s.harus(a, 'tagihanBuat', { jenisId: d.spp, periode: '2026-01', jatuhTempo: tgl(-3), nominal: 500000, daftar: [{ santriId: d.daud }] });
      s.ctx.dbTambah_('LogWA', [s.ctx.barisWa_('tagihan_lunas', 'Hasan Basri', '081200000001', 'Isi pesan', 'Gagal', d.tagihanAhmad, 'Nomor ditolak')], 'sistem');

      const t = await sebagai(d.admin, layar, 'admin');
      const hal = t.hal;
      const h = dalamHalaman(hal);
      const nilai = (id) => h.locator(`[data-angka="${id}"]`);
      await nilai('santri').waitFor();
      assert.match(await nilai('santri').textContent(), /Santri Aktif\s*4/);
      assert.match(await nilai('setoran').textContent(), /Setoran Hari Ini\s*2\s*Dari 4 santri berhalaqah/);
      assert.match(await nilai('alpa').textContent(), /Alpa Hari Ini\s*1/);
      assert.match(await nilai('pelanggaran').textContent(), /Pelanggaran\s*3\s*1 Berat menunggu/);
      assert.match(await nilai('tamu').textContent(), /Tamu\s*1/);
      assert.match(await nilai('tunggakan').textContent(), /Rp500\.000\s*1 tagihan lewat jatuh tempo/);
      const bagian = (n) => h.locator(`[data-bagian="${n}"]`);
      assert.match(await bagian('kehadiran').locator('table').textContent(), /Hadir[\s\S]*Alpa/);
      assert.match(await bagian('petugas').textContent(), /Umar Said[\s\S]*Umar[\s\S]*Laporan kegiatan/);
      assert.match(await bagian('wa').textContent(), /3 gagal[\s\S]*Hasan Basri[\s\S]*Tagihan Lunas[\s\S]*Nomor ditolak/);
      assert.match(await bagian('berat').textContent(), /Ahmad Fauzi[\s\S]*Keluar tanpa izin[\s\S]*1 pelanggaran berat menunggu keputusan Mudir/);
      await cek(hal, `${layar}-dasbor`);
      await bagian('wa').getByRole('button', { name: 'Kirim Ulang' }).first().click();
      await toast(hal, 'Pesan masuk antrean lagi.');
      await bagian('wa').getByText('2 gagal').waitFor();
      await nilai('setoran').click();
      await dalamHalaman(hal).locator('[data-utama] [data-hasil]').waitFor();
      assert.equal(await hal.evaluate(() => location.hash), '#/admin/rekap/hafalan');
      await pergi(hal, '#/admin/dasbor');
      await h.locator('[data-menunggu]').click();
      await dalamHalaman(hal).locator('[data-hasil]').waitFor();
      assert.equal(await hal.evaluate(() => location.hash), '#/admin/rekap/pelanggaran');
      assert.equal(await dalamHalaman(hal).locator('[data-kasus]').count(), 0, 'keputusan bukan wewenang Admin');
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('Arsip Media: unduh ZIP, konfirmasi, batal, hapus setelah jeda, media aktif, dan tahun ajaran', async () => {
      const { s, d } = siapkanArsip();
      const t = await sebagai(d.admin, layar, 'admin');
      const hal = t.hal;
      const h = dalamHalaman(hal);
      await h.locator('[data-pengingat-arsip]').click();
      const kartu = h.locator('[data-daftar-arsip]');
      await kartu.waitFor();
      assert.match(await kartu.locator('[data-langkah="1"]').textContent(), /2 berkas[\s\S]*Foto kegiatan: 1[\s\S]*Foto profil lama: 1/);
      assert.ok(await kartu.getByRole('button', { name: 'Sudah Tersimpan' }).isDisabled(), 'belum diunduh, belum bisa dikonfirmasi');
      await h.locator('[data-tahun-ajaran="2025"]').waitFor();
      await cek(hal, `${layar}-arsip-awal`);

      const z = await unduhan(hal, kartu.getByRole('button', { name: 'Unduh Arsip Bulanan' }), `${layar}-arsip`);
      assert.match(z.nama, /^arsip-unit-putra-\d{4}-\d{2}\.zip$/);
      const isi = bacaZip(z.tujuan);
      const media = isi.nama.filter((n) => n.startsWith('media/'));
      assert.equal(media.length, 2);
      assert.ok(media.some((n) => /^media\/foto-kegiatan\/\d{4}-\d{2}-\d{2}-takrir-malam-/.test(n)), media.join());
      assert.ok(media.some((n) => n.startsWith('media/foto-profil-lama/')));
      assert.deepEqual(isi.kepala, ['ffd8', 'ffd8']);
      const data = isi.excel['data.xlsx'];
      assert.ok(['DaftarMedia', 'Santri', 'SetoranHafalan', 'Pembayaran'].every((n) => data[n]), Object.keys(data).join());
      assert.equal(data.DaftarMedia.length, 3);
      assert.equal(data.Santri.length, 5);
      assert.ok(data.SetoranHafalan.some((b) => b.includes('Ahmad Fauzi')), 'rujukan ditulis sebagai nama');
      assert.deepEqual(Object.keys(isi.excel['log.xlsx']), ['LogWA', 'LogAudit']);
      assert.ok(!data.Akun && !data.Pengaturan);
      await toast(hal, 'ZIP tersimpan');
      await kartu.getByText('Sudah Diunduh', { exact: true }).waitFor();

      const konfirmasi = async () => {
        await kartu.getByRole('button', { name: 'Sudah Tersimpan' }).click();
        await hal.locator('dialog.dialog').waitFor();
        await hal.locator('dialog.dialog').getByRole('button', { name: 'Konfirmasi' }).click();
        await hal.locator('dialog.dialog [data-galat]').waitFor();
        await cek(hal, `${layar}-arsip-konfirmasi`, false);
        await hal.locator('dialog.dialog input[name="paham"]').check();
        await hal.locator('dialog.dialog').getByRole('button', { name: 'Konfirmasi' }).click();
        await kartu.locator('[data-hapus-setelah]').waitFor();
      };
      await konfirmasi();
      await cek(hal, `${layar}-arsip-masa-tunggu`);
      await kartu.getByRole('button', { name: 'Batalkan Konfirmasi' }).click();
      await hal.locator('dialog.dialog [data-ya]').click();
      await toast(hal, 'Konfirmasi dibatalkan.');
      await kartu.getByText('Sudah Diunduh', { exact: true }).waitFor();
      await konfirmasi();

      const aktif = await unduhan(hal, h.getByRole('button', { name: 'Unduh Media Aktif' }), `${layar}-media-aktif`);
      const isiAktif = bacaZip(aktif.tujuan);
      assert.equal(isiAktif.nama.filter((n) => n.startsWith('media/foto-santri/')).length, 1);
      assert.ok(isiAktif.excel['daftar.xlsx'].DaftarMedia.some((b) => b.includes('Ahmad Fauzi')));

      // Setelah jeda, pemicu harian menghapus dan riwayat terisi.
      jamServer(s, tgl(8));
      s.ctx.tugasHarian();
      jamServer(s);
      await hal.evaluate(() => window.App.api.basi());
      await pergi(hal, '#/admin/dasbor');
      await pergi(hal, '#/admin/arsip');
      await h.locator('[data-riwayat] [data-baris]').waitFor();
      assert.match(await h.locator('[data-riwayat] [data-baris]').textContent(), /2 berkas[\s\S]*2 dihapus/);
      await h.getByText('Belum ada daftar arsip').waitFor();

      // Portal menyatakan foto kegiatan yang sudah dihapus berada di arsip.
      const m = await sebagai(d.akun_musyrif, layar, 'musyrif');
      await pergi(m.hal, '#/musyrif/kegiatan');
      const hasil = await m.hal.evaluate(async (id) => {
        await window.App.muatSkrip('js/kesantrian/umum.js').catch(() => {});
        const wadah = document.body.appendChild(document.createElement('div'));
        window.App.kesantrian.tampilFoto(wadah, id);
        for (let i = 0; i < 80 && wadah.querySelector('.rangka'); i++) await new Promise((r) => setTimeout(r, 100));
        const teks = wadah.textContent;
        wadah.remove();
        return teks;
      }, d.fotoKegiatan);
      assert.match(hasil, /sudah dipindah ke arsip pondok/);
      assert.deepEqual(m.masalah, []);
      await m.tutup();

      // Tahun ajaran yang sudah berakhir.
      const lalu = h.locator('[data-tahun-ajaran="2025"]');
      assert.match(await lalu.textContent(), /Tahun ajaran 2025\/2026[\s\S]*Setoran hafalan: 1/);
      await lalu.getByRole('button', { name: 'Pindahkan ke Arsip' }).click();
      await hal.locator('dialog.dialog input[name="paham"]').check();
      await hal.locator('dialog.dialog').getByRole('button', { name: 'Pindahkan' }).click();
      await toast(hal, 'Tahun ajaran 2025/2026 dipindahkan');
      await h.getByText('Belum ada data tahun ajaran lalu').waitFor();
      await h.locator('#ta-bulan').selectOption('1');
      await h.getByRole('button', { name: 'Simpan Bulan' }).click();
      await toast(hal, 'Bulan awal tahun ajaran disimpan.');
      await cek(hal, `${layar}-arsip-selesai`);
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('Rangkuman harian: atur jam, penerima, isi, saklar, dan kirim contoh', async () => {
      const { s, d, a } = siapkan();
      s.pegawai({ nama: 'Ustadz Mudir', no_wa: '081300000007', peran: ['mudir'] });

      const t = await sebagai(d.admin, layar, 'admin');
      const hal = t.hal;
      await pergi(hal, '#/admin/notifikasi');
      const k = dalamHalaman(hal).locator('[data-rangkuman]');
      const atur = k.locator('[data-atur-rangkuman]');
      const contoh = k.locator('[data-contoh]');
      await atur.waitFor();
      await k.getByText('WhatsApp belum aktif.', { exact: false }).waitFor();
      assert.equal(await atur.locator('[name="jam"]').inputValue(), '20:00');
      assert.equal(await atur.locator('[name="isi"]:checked').count(), 7);
      assert.match(await atur.textContent(), /Ustadz Mudir\s*Mudir · 0813/);
      assert.ok(!(await atur.textContent()).includes('Umar Faruq'), 'selain Admin dan Mudir tidak ditawarkan');

      // Aktif tanpa penerima ditolak di bawah isian.
      await atur.getByText('Kirim otomatis').click();
      await atur.getByRole('button', { name: 'Simpan Rangkuman' }).click();
      await atur.getByText('Pilih minimal satu penerima.').waitFor();
      await atur.locator('label.keping', { hasText: 'Ustadz Mudir' }).click();
      await atur.locator('label.keping', { hasText: 'Tamu' }).click();
      await atur.locator('[name="jam"]').fill('19:30');

      // Menyalakan WhatsApp tidak menimpa isian yang belum disimpan.
      const wa = dalamHalaman(hal).locator('[data-atur]');
      await wa.locator('[name="token"]').fill('TOKEN-UJI-FONNTE-123456');
      await wa.getByText('Kirim WhatsApp').click();
      await wa.getByRole('button', { name: 'Simpan', exact: true }).click();
      await toast(hal, 'Pengaturan WhatsApp tersimpan.');
      assert.equal(await atur.locator('[name="jam"]').inputValue(), '19:30');

      await atur.getByRole('button', { name: 'Simpan Rangkuman' }).click();
      await toast(hal, 'Pengaturan rangkuman tersimpan.');
      await k.getByText('Aktif', { exact: true }).waitFor();
      assert.match(await k.locator('dl').textContent(), /Belum pernah[\s\S]*19\.30/);
      assert.equal(await k.getByText('WhatsApp belum aktif.', { exact: false }).count(), 0);
      const tersimpan = s.harus(a, 'rangkumanAtur');
      assert.deepEqual([tersimpan.aktif, tersimpan.jam, tersimpan.penerima.length, tersimpan.isi.includes('tamu'), tersimpan.isi.length], [true, '19:30', 1, false, 6]);

      const sebelum = s.wa.permintaan.filter((p) => p.url.endsWith('/send')).length;
      await contoh.locator('select').selectOption({ label: 'Ustadz Mudir' });
      await contoh.getByRole('button', { name: 'Kirim Contoh' }).click();
      await toast(hal, 'Contoh terkirim ke Ustadz Mudir.');
      const kiriman = s.wa.permintaan.filter((p) => p.url.endsWith('/send')).slice(sebelum);
      assert.equal(kiriman.length, 1);
      assert.match(kiriman[0].isi.message, /^\(Contoh\)[\s\S]*Setoran Hafalan/);
      assert.ok(!kiriman[0].isi.message.includes('kunjungan dicatat'), 'bagian yang dimatikan tidak ikut');
      await dalamHalaman(hal).locator('[data-log]').getByText('Contoh Rangkuman').first().waitFor();
      await cek(hal, `${layar}-rangkuman`);

      // Tetap sama setelah dimuat ulang.
      await hal.reload();
      await atur.waitFor();
      assert.equal(await atur.locator('[name="jam"]').inputValue(), '19:30');
      assert.equal(await atur.locator('[name="otomatis"]').isChecked(), true);
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });

    test('Wali: laporan hanya untuk anak yang dipilih, tanpa status konfirmasi', async () => {
      const { d } = siapkan();
      const t = await sebagai(d.akunHasan, layar, 'wali');
      const hal = t.hal;
      // Popup tunggakan ditutup lebih dulu.
      await hal.locator('dialog.dialog').waitFor();
      await hal.locator('dialog.dialog [data-aksi="tutup-dialog"]').first().click();
      const h = dalamHalaman(hal);
      for (const [menu, judul] of [['hafalan', 'Laporan Hafalan'], ['absen', 'Laporan Absensi'], ['pelanggaran', 'Laporan Pelanggaran'], ['tagihan', 'Laporan Tagihan']]) {
        await P.pilihMenu(hal, layar, 'wali', menu);
        await h.getByRole('link', { name: 'Grafik dan Unduhan' }).click();
        await h.getByRole('heading', { name: judul }).waitFor();
        await h.getByRole('heading', { name: /Daftar \(1 baris\)/ }).waitFor();
        assert.equal(await h.locator('[data-saring="santri"], [data-saring="halaqah"], [data-saring="kelas"], [data-saring="asrama"]').count(), 0);
        await cek(hal, `${layar}-laporan-wali-${menu}`);
        const x = await unduhan(hal, h.getByRole('button', { name: 'Unduh Excel' }), `${layar}-wali-${menu}`);
        const isi = bacaExcel(x.tujuan);
        const semua = JSON.stringify(isi);
        assert.ok(!semua.includes('Bilal') && !semua.includes('Chairul') && !semua.includes('Daud'), 'hanya anak sendiri: ' + menu);
        assert.ok(!semua.includes('Konfirmasi') && !semua.includes('KRONOLOGI'), menu);
        await h.getByRole('link', { name: 'Kembali', exact: true }).click();
        await h.getByRole('link', { name: 'Grafik dan Unduhan' }).waitFor();
      }
      assert.deepEqual(t.masalah, []);
      await t.tutup();
    });
  });
}
