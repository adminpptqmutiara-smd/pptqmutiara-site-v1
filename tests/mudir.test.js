'use strict';
/**
 * Tahap 9C: portal Mudir di server Supreme. Mudir membaca data Putra dan Putri sekaligus (baca saja),
 * dan satu-satunya yang bisa dilakukannya adalah memutuskan pelanggaran berat.
 */
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { buatTigaServer, dataContoh, ALAMAT_SERVER } = require('./lib/bantu');

const JAM = 3600 * 1000;
const tgl = (selisih = 0) => new Date(Date.now() + 7 * JAM + selisih * 24 * JAM).toISOString().slice(0, 10);
const biasa = (x) => JSON.parse(JSON.stringify(x));
const ditolak = (r, kode = 'DITOLAK') => { assert.equal(r.success, false, JSON.stringify(r.data)); assert.equal(r.code, kode, r.message); };

/** Tiga server; data lengkap di Putra, dua santri di Putri, satu Mudir, satu guru Taklim. */
function siapkan() {
  const t = buatTigaServer();
  const { putra, putri, supreme } = t;
  const a = putra.admin();
  const d = dataContoh(putra);
  t.d = d;
  t.jenisBerat = putra.harus(a, 'jenisSimpan', { nama: 'Keluar asrama tanpa izin', kategori: 'Berat', sanksi: 'Menghafal satu halaman' }).id;
  t.jenisRingan = putra.harus(a, 'jenisSimpan', { nama: 'Terlambat shalat Subuh', kategori: 'Ringan' }).id;
  putra.harus(a, 'waSimpan', { token: 'token-rahasia-fonnte-123', aktif: true, otp: true, info: true, alamatWeb: 'https://lptq.github.io/web' });
  t.musyrif = putra.aktifkan(d.akun_musyrif);
  t.tahfizh = putra.aktifkan(d.akun_tahfizh);
  t.hasan = putra.aktifkan(d.akunHasan);

  const ha = putri.harus(putri.admin(), 'halaqahSimpan', { nama: 'Al-Khansa' });
  t.putriHalaqah = ha.id;
  t.aisyah = putri.santri({ nama: 'Aisyah Rahma', nis: '101', halaqah_id: ha.id, wali_nama: 'Yusuf Rahma', wali_no_wa: '081200000009' });
  const ar = putri.harus(putri.admin(), 'asramaSimpan', { nama: 'Khadijah' }).id;
  t.putriAsrama = ar;

  t.delegasi = () => putra.harus(a, 'tokenSupreme').token;
  const m = supreme.harus(t.delegasi(), 'supremePegawaiSimpan', { nama: 'Ust. Mudir Pondok', no_wa: '081300000050', peran: ['mudir'], status: 'Aktif' });
  t.mudir = supreme.aktifkan(m.akunBaru);
  const g = supreme.harus(t.delegasi(), 'supremePegawaiSimpan', { nama: 'Ust. Luqman Hakim', no_wa: '081300000002', peran: ['ustadz_taklim'], status: 'Aktif' });
  t.guru = supreme.aktifkan(g.akunBaru);
  return t;
}

const berat = (t, isi = {}) => Object.assign({
  santri_id: t.d.ahmad, jenis_id: t.jenisBerat, tanggal: tgl(), kronologi: 'KRONOLOGI-RAHASIA di gerbang timur.',
  sanksi: 'Menghafal satu halaman', tindak_lanjut: 'Sedang Dibina'
}, isi);

describe('Dasbor dan laporan gabungan', () => {
  test('dasbor memuat dua unit tanpa urusan teknis, dan hanya Mudir yang boleh membukanya', () => {
    const t = siapkan();
    const { supreme } = t;
    const r = supreme.harus(t.mudir, 'mudirDasbor');
    assert.equal(r.putra.ok, true);
    assert.equal(r.putri.ok, true);
    assert.equal(r.putra.data.santriAktif, 4);
    assert.equal(r.putri.data.santriAktif, 1);
    for (const u of ['putra', 'putri']) {
      assert.ok(!('arsip' in r[u].data), 'arsip media urusan Admin unit');
      assert.ok(!('cadangan' in r[u].data));
      assert.ok(!('wa' in r[u].data), 'status WhatsApp urusan Admin unit');
    }
    // Hanya satu unit bila diminta.
    const satu = supreme.harus(t.mudir, 'mudirDasbor', { unit: 'putri' });
    assert.equal(satu.putri.ok, true);
    assert.ok(!('putra' in satu));
    ditolak(supreme.panggil(t.mudir, 'mudirDasbor', { unit: 'supreme' }), 'TIDAK_VALID');
    // Yang lain ditolak, termasuk Admin Putra lewat token delegasi.
    ditolak(supreme.panggil(t.guru, 'mudirDasbor'));
    ditolak(supreme.panggil(t.delegasi(), 'mudirDasbor'));
    ditolak(supreme.panggil('', 'mudirDasbor'), 'AUTH');
    // Rute portal Mudir tidak ada di unit.
    ditolak(t.putra.panggil(t.putra.admin(), 'mudirDasbor'), 'TIDAK_DIKENAL');
    ditolak(t.putri.panggil(t.putri.admin(), 'mudirPutusan', {}), 'TIDAK_DIKENAL');
  });

  test('hasil disimpan sebentar, dan satu unit yang mati tidak menggagalkan unit lain', () => {
    const t = siapkan();
    const { supreme, jaringan } = t;
    const pertama = supreme.harus(t.mudir, 'mudirDasbor');
    const kedua = supreme.harus(t.mudir, 'mudirDasbor');
    assert.equal(kedua.waktu, pertama.waktu, 'dari cache');
    // Unit Putri tidak terjangkau: Putra tetap tampil. Hasil yang cacat tidak disimpan.
    jaringan.delete(ALAMAT_SERVER.putri);
    supreme.ctx.naikkanVersi_('mudir');
    const sebagian = supreme.harus(t.mudir, 'mudirDasbor');
    assert.equal(sebagian.putra.ok, true);
    assert.equal(sebagian.putri.ok, false);
    assert.match(sebagian.putri.pesan, /tidak terjangkau/);
    jaringan.set(ALAMAT_SERVER.putri, t.putri);
    const pulih = supreme.harus(t.mudir, 'mudirDasbor');
    assert.equal(pulih.putri.ok, true);
  });

  test('laporan digabung ke bentuk laporan biasa; id santri dan nama kelompok diberi tanda unit', () => {
    const t = siapkan();
    const { putra, putri, supreme, d } = t;
    putra.harus(t.tahfizh, 'setoranSimpan', {
      santri_id: d.ahmad, tanggal: tgl(), surah_awal: 78, ayat_awal: 1, surah_akhir: 78, ayat_akhir: 20, jumlah: 15, satuan: 'baris', kelancaran: 'Lancar', catatan: ''
    });
    putra.harus(t.musyrif, 'laporanSimpan', {
      asrama_id: d.r1, tanggal: tgl(), kegiatan: 'Takrir', waktu: 'Malam', uraian: 'URAIAN-INTERNAL',
      absen: [{ santri_id: d.ahmad, status: 'Hadir' }, { santri_id: d.daud, status: 'Alpa', keterangan: 'Tidur' }]
    });
    putra.harus(t.musyrif, 'pelanggaranSimpan', berat(t, { jenis_id: t.jenisRingan, kronologi: 'Terlambat.' }));
    putra.harus(t.musyrif, 'tamuSimpan', { tanggal: tgl(), jam_datang: '09:00', nama: 'Bapak Ridwan', asal: 'Bekasi', keperluan: 'Menjenguk', santri_id: d.ahmad, no_hp: '081299998888' });

    const hafalan = supreme.harus(t.mudir, 'mudirLaporan', { jenis: 'hafalan' });
    assert.equal(hafalan.portal, 'mudir');
    assert.equal(hafalan.baris.length, 1);
    assert.equal(hafalan.baris[0].santriId, 'putra:' + d.ahmad);
    assert.equal(hafalan.baris[0].unit, 'putra');
    assert.ok(hafalan.santri.some((s) => s.id === 'putra:' + d.ahmad) && hafalan.santri.some((s) => s.id === 'putri:' + t.aisyah.id));
    // Dua unit tampil bersama: halaqah diberi awalan unit agar tidak tertukar.
    assert.equal(hafalan.santri.find((s) => s.id === 'putri:' + t.aisyah.id).halaqah, 'Putri · Al-Khansa');
    assert.equal(hafalan.santri.find((s) => s.id === 'putra:' + d.ahmad).halaqah, 'Putra · Al-Fatih');
    // Satu unit saja: nama asli.
    const putraSaja = supreme.harus(t.mudir, 'mudirLaporan', { jenis: 'hafalan', unit: 'putra' });
    assert.equal(putraSaja.santri.find((s) => s.id === 'putra:' + d.ahmad).halaqah, 'Al-Fatih');
    assert.ok(putraSaja.santri.every((s) => s.unit === 'putra'));

    const absen = supreme.harus(t.mudir, 'mudirLaporan', { jenis: 'absen' });
    assert.equal(absen.baris.length, 2);
    for (const b of absen.baris) {
      assert.match(b[1], /^putra:/);
      assert.ok(absen.kelompok[b[3]], 'nomor kelompok sah');
    }
    assert.deepEqual(biasa(absen.kelompok[absen.baris[0][3]]).slice(0, 2), ['asrama', 'Takrir']);

    const pelanggaran = supreme.harus(t.mudir, 'mudirLaporan', { jenis: 'pelanggaran' });
    assert.equal(pelanggaran.baris.length, 1);
    assert.ok(!JSON.stringify(pelanggaran).includes('081200000001'));
    assert.equal(supreme.harus(t.mudir, 'mudirLaporan', { jenis: 'tamu' }).baris.length, 1);
    assert.deepEqual(biasa(supreme.harus(t.mudir, 'mudirLaporan', { jenis: 'tagihan' }).baris), []);
    ditolak(supreme.panggil(t.mudir, 'mudirLaporan', { jenis: 'rahasia' }), 'TIDAK_VALID');
    ditolak(supreme.panggil(t.mudir, 'mudirLaporan', { jenis: 'absen', dari: 'bukan-tanggal' }), 'TIDAK_VALID');
    ditolak(supreme.panggil(t.guru, 'mudirLaporan', { jenis: 'absen' }));
    // Unit tidak melayani permintaan laporan dari pengguna.
    void putri;
  });

  test('data induk untuk dilihat: tanpa nomor WhatsApp, alamat, atau data akun', () => {
    const t = siapkan();
    const { supreme, d } = t;
    const r = supreme.harus(t.mudir, 'mudirInduk');
    const teks = JSON.stringify(r);
    for (const rahasia of ['081200000001', '081300000001', '081200000009', 'no_wa', 'alamat', 'username', 'password', 'hash', 'salt']) {
      assert.ok(!teks.toLowerCase().includes(rahasia.toLowerCase()), rahasia);
    }
    assert.equal(r.putra.data.santri.length, 4);
    assert.equal(r.putri.data.santri[0].nama, 'Aisyah Rahma');
    assert.ok(r.putra.data.pegawai.some((p) => p.id === d.tahfizh && p.peran.includes('ustadz_tahfizh')));
    assert.equal(r.putra.data.halaqah.length, 2);
    // Mudir tidak punya rute untuk mengubah data induk.
    for (const aksi of ['santriSimpan', 'pegawaiSimpan', 'induk', 'indukSembunyikan', 'akunReset']) {
      const r = supreme.panggil(t.mudir, aksi, {});
      assert.equal(r.success, false, aksi);
      assert.ok(['DITOLAK', 'TIDAK_DIKENAL'].includes(r.code), aksi + ' ' + r.code);
    }
  });
});

describe('Keputusan pelanggaran berat', () => {
  test('hanya Mudir yang melepas: Admin dan semua peran unit tidak punya rutenya', () => {
    const t = siapkan();
    const { putra, supreme, d } = t;
    const p = putra.harus(t.musyrif, 'pelanggaranSimpan', berat(t));
    for (const token of [t.musyrif, t.tahfizh, t.hasan, putra.admin()]) {
      ditolak(putra.panggil(token, 'pelanggaranKonfirmasi', { id: p.id, keputusan: 'setuju' }), 'TIDAK_DIKENAL');
    }
    // Peran Supreme lain dan Admin Putra (delegasi) pun tidak.
    ditolak(supreme.panggil(t.guru, 'mudirPutusan', { unit: 'putra', id: p.id, keputusan: 'setuju' }));
    ditolak(supreme.panggil(t.delegasi(), 'mudirPutusan', { unit: 'putra', id: p.id, keputusan: 'setuju' }));
    // Pemanggil layanan harus Supreme: putri tidak bisa memerintah putra.
    const palsu = t.putri.api({ action: 'layanan', data: { dari: 'putri', aksi: 'mudirPutusan', waktu: Math.floor(Date.now() / 1000), nonce: 'a'.repeat(20), isi: '{}', tanda: '0'.repeat(64) } });
    assert.equal(palsu.success, false);
    assert.equal(putra.jalankan('dbReset_(); dbSemua_("Pelanggaran")')[0].status_konfirmasi, 'Menunggu Konfirmasi');
    assert.deepEqual(biasa(putra.harus(t.hasan, 'anakPelanggaran', { santriId: d.ahmad }).baris), []);
  });

  test('antrean Mudir memuat sidik dan pratinjau, tanpa nomor WhatsApp wali', () => {
    const t = siapkan();
    const { putra, supreme } = t;
    putra.harus(t.musyrif, 'pelanggaranSimpan', berat(t));
    putra.harus(t.musyrif, 'pelanggaranSimpan', berat(t, { jenis_id: t.jenisRingan, kronologi: 'Ringan.' }));
    const r = supreme.harus(t.mudir, 'mudirPelanggaran');
    assert.equal(r.baris.length, 1);
    const b = r.baris[0];
    assert.equal(b.unit, 'putra');
    assert.equal(b.id, 'putra:' + b.idAsli);
    assert.ok(b.sidik);
    assert.match(b.pratinjau, /Pelanggaran berat: Keluar asrama tanpa izin/);
    assert.match(b.asrama, /^Putra · /);
    assert.equal(b.kronologi, 'KRONOLOGI-RAHASIA di gerbang timur.');
    assert.ok(!JSON.stringify(r).includes('08120000000'));
    assert.deepEqual(biasa(r.peringatan), []);
    ditolak(supreme.panggil(t.guru, 'mudirPelanggaran'));
  });

  test('setuju: status di unit berubah, wali melihat, WhatsApp antre, audit di unit dan di Supreme', () => {
    const t = siapkan();
    const { putra, supreme, d } = t;
    const p = putra.harus(t.musyrif, 'pelanggaranSimpan', berat(t));
    const b = supreme.harus(t.mudir, 'mudirPelanggaran').baris[0];
    const r = supreme.harus(t.mudir, 'mudirPutusan', { unit: 'putra', id: b.idAsli, sidik: b.sidik, keputusan: 'setuju' });
    assert.equal(r.status, 'Disetujui');
    assert.equal(r.wa, 'antre');
    assert.equal(r.unit, 'putra');

    const baris = biasa(putra.jalankan('dbReset_(); dbSemua_("Pelanggaran")'))[0];
    assert.equal(baris.status_konfirmasi, 'Disetujui');
    assert.match(baris.dikonfirmasi_oleh, /^supreme:[A-Za-z0-9]{20}$/);
    assert.equal(putra.harus(t.hasan, 'anakPelanggaran', { santriId: d.ahmad }).baris.length, 1);
    const wa = biasa(putra.jalankan('dbReset_(); dbSemua_("LogWA")')).filter((x) => x.jenis === 'pelanggaran_berat');
    assert.equal(wa.length, 1);
    assert.equal(wa[0].status, 'Antre');
    // Musyrif pencatat melihat siapa yang memutuskan.
    assert.equal(putra.harus(t.musyrif, 'pelanggaranData').baris[0].konfirmator, 'Mudir');
    const auditUnit = biasa(putra.jalankan('dbReset_(); dbSemua_("LogAudit")')).filter((x) => x.aksi === 'setujui_pelanggaran');
    assert.equal(auditUnit.length, 1);
    assert.equal(auditUnit[0].akun_id, baris.dikonfirmasi_oleh);
    const auditSupreme = biasa(supreme.jalankan('dbReset_(); dbSemua_("LogAudit")')).filter((x) => x.aksi === 'setujui_pelanggaran');
    assert.equal(auditSupreme.length, 1);
    assert.equal(auditSupreme[0].ref_id, 'putra:' + p.id);

    // Antrean Mudir langsung kosong (cache dibuang), dan pengulangan tidak menggandakan apa pun.
    assert.deepEqual(biasa(supreme.harus(t.mudir, 'mudirPelanggaran').baris), []);
    const ulang = supreme.harus(t.mudir, 'mudirPutusan', { unit: 'putra', id: b.idAsli, sidik: b.sidik, keputusan: 'setuju' });
    assert.equal(ulang.status, 'Disetujui');
    assert.equal(biasa(putra.jalankan('dbReset_(); dbSemua_("LogWA")')).filter((x) => x.jenis === 'pelanggaran_berat').length, 1);
    assert.equal(biasa(supreme.jalankan('dbReset_(); dbSemua_("LogAudit")')).filter((x) => x.aksi === 'setujui_pelanggaran').length, 1);
    // Keputusan sebaliknya sesudahnya ditolak.
    ditolak(supreme.panggil(t.mudir, 'mudirPutusan', { unit: 'putra', id: b.idAsli, sidik: b.sidik, keputusan: 'tolak', alasan: 'Berubah pikiran saja.' }), 'SUDAH_ADA');
  });

  test('tolak wajib beralasan; isi yang sudah berubah diteruskan sebagai BERUBAH', () => {
    const t = siapkan();
    const { putra, supreme, d } = t;
    const p = putra.harus(t.musyrif, 'pelanggaranSimpan', berat(t));
    const b = supreme.harus(t.mudir, 'mudirPelanggaran').baris[0];
    const kirim = (isi) => supreme.panggil(t.mudir, 'mudirPutusan', Object.assign({ unit: 'putra', id: b.idAsli, sidik: b.sidik }, isi));
    const tanpa = kirim({ keputusan: 'tolak' });
    ditolak(tanpa, 'TIDAK_VALID');
    assert.equal(tanpa.isian, 'alasan');
    ditolak(kirim({ keputusan: 'tolak', alasan: 'ya' }), 'TIDAK_VALID');
    ditolak(kirim({ keputusan: 'mungkin' }), 'TIDAK_VALID');
    ditolak(kirim({ unit: 'supreme', keputusan: 'setuju' }), 'TIDAK_VALID');
    ditolak(kirim({ id: 'x', keputusan: 'setuju' }), 'TIDAK_VALID');
    assert.equal(biasa(putra.jalankan('dbReset_(); dbSemua_("Pelanggaran")'))[0].status_konfirmasi, 'Menunggu Konfirmasi');

    // Musyrif mengubah isi setelah Mudir membuka: keputusan atas isi lama ditolak.
    putra.harus(t.musyrif, 'pelanggaranSimpan', berat(t, { id: p.id, kronologi: 'Isi berbeda.' }));
    ditolak(kirim({ keputusan: 'setuju' }), 'BERUBAH');
    assert.equal(biasa(putra.jalankan('dbReset_(); dbSemua_("LogWA")')).filter((x) => x.jenis === 'pelanggaran_berat').length, 0);

    // Perubahan di unit tidak membuang cache Mudir (paling lama 30 detik); keputusan atas sidik lama aman karena ditolak BERUBAH.
    supreme.ctx.naikkanVersi_('mudir');
    const baru = supreme.harus(t.mudir, 'mudirPelanggaran').baris[0];
    const tolak = supreme.harus(t.mudir, 'mudirPutusan', { unit: 'putra', id: baru.idAsli, sidik: baru.sidik, keputusan: 'tolak', alasan: 'Santri sudah punya izin pulang.' });
    assert.equal(tolak.status, 'Ditolak');
    assert.equal(tolak.wa, '');
    assert.deepEqual(biasa(putra.harus(t.hasan, 'anakPelanggaran', { santriId: d.ahmad }).baris), []);
    const m = putra.harus(t.musyrif, 'pelanggaranData').baris[0];
    assert.equal(m.alasan, 'Santri sudah punya izin pulang.');
    assert.equal(m.konfirmator, 'Mudir');
    assert.equal(putra.harus(t.musyrif, 'musyrifBeranda').ditolak, 1);
  });

  test('unit tidak terjangkau: keputusan gagal dan boleh diulang, tanpa mengubah apa pun', () => {
    const t = siapkan();
    const { putra, supreme, jaringan } = t;
    putra.harus(t.musyrif, 'pelanggaranSimpan', berat(t));
    const b = supreme.harus(t.mudir, 'mudirPelanggaran').baris[0];
    jaringan.delete(ALAMAT_SERVER.putra);
    const gagal = supreme.panggil(t.mudir, 'mudirPutusan', { unit: 'putra', id: b.idAsli, sidik: b.sidik, keputusan: 'setuju' }, { reqId: 'putusan-ulang-1' });
    ditolak(gagal, 'ANTAR_SERVER');
    assert.equal(gagal.retryable, true);
    assert.equal(biasa(supreme.jalankan('dbReset_(); dbSemua_("LogAudit")')).filter((x) => x.aksi === 'setujui_pelanggaran').length, 0);
    jaringan.set(ALAMAT_SERVER.putra, putra);
    const ok = supreme.panggil(t.mudir, 'mudirPutusan', { unit: 'putra', id: b.idAsli, sidik: b.sidik, keputusan: 'setuju' }, { reqId: 'putusan-ulang-1' });
    assert.ok(ok.success, ok.message);
    assert.equal(ok.data.status, 'Disetujui');
  });

  test('jawaban yang hilang di jalan: pengulangan memakai keputusan yang sudah tercatat', () => {
    const t = siapkan();
    const { putra, supreme } = t;
    putra.harus(t.musyrif, 'pelanggaranSimpan', berat(t));
    const b = supreme.harus(t.mudir, 'mudirPelanggaran').baris[0];
    // Unit sudah menerapkan keputusan, tetapi Supreme tidak menerima jawabannya.
    const aktor = JSON.parse(JSON.stringify(supreme.jalankan('dbReset_(); dbSemua_("Akun")'))).find((x) => x.peran === 'mudir').id;
    const langsung = putra.putusan({ id: b.idAsli, sidik: b.sidik, keputusan: 'setuju', pemutus: aktor }, aktor);
    assert.ok(langsung.success, langsung.message);
    const r = supreme.harus(t.mudir, 'mudirPutusan', { unit: 'putra', id: b.idAsli, sidik: b.sidik, keputusan: 'setuju' });
    assert.equal(r.status, 'Disetujui');
    assert.equal(biasa(putra.jalankan('dbReset_(); dbSemua_("LogWA")')).filter((x) => x.jenis === 'pelanggaran_berat').length, 1);
  });

  test('pelanggaran bukan berat atau yang sudah diputuskan tidak bisa diputuskan lagi', () => {
    const t = siapkan();
    const { putra, supreme } = t;
    const ringan = putra.harus(t.musyrif, 'pelanggaranSimpan', berat(t, { jenis_id: t.jenisRingan, kronologi: 'Ringan.' }));
    ditolak(supreme.panggil(t.mudir, 'mudirPutusan', { unit: 'putra', id: ringan.id, keputusan: 'setuju', sidik: 'x' }), 'SUDAH_ADA');
    ditolak(supreme.panggil(t.mudir, 'mudirPutusan', { unit: 'putri', id: ringan.id, keputusan: 'setuju', sidik: 'x' }), 'TIDAK_ADA');
    assert.equal(biasa(putra.jalankan('dbReset_(); dbSemua_("Pelanggaran")'))[0].status_konfirmasi, 'Tidak Perlu');
  });
});

describe('Mudir tidak mengubah data', () => {
  test('tidak ada rute tulis lain: Taklim, pengurus, kelas, dan data unit tertutup', () => {
    const t = siapkan();
    const { supreme } = t;
    const tulis = {
      absenSimpan: { kelas_id: 'x' }, catatanSimpan: { tugas: 'taklim' }, supremePegawaiSimpan: { nama: 'X' }, supremeKelasSimpan: { nama: 'X' },
      supremeAnggotaSimpan: { kelas_id: 'x', anggota: [] }, supremeSinkron: {}, akunReset: { id: 'x' }, akunStatus: { id: 'x' }, rekapAkademik: { jenis: 'absen' },
      akademikSembunyikan: { entitas: 'sesi', id: 'x', alasan: 'percobaan' }, supremeData: {}, tokenSupreme: {}
    };
    for (const [aksi, isi] of Object.entries(tulis)) {
      const r = supreme.panggil(t.mudir, aksi, isi);
      assert.equal(r.success, false, aksi);
      assert.ok(['DITOLAK', 'TIDAK_DIKENAL'].includes(r.code), aksi + ' ' + r.code);
    }
    // Rute unit tidak dikenal di Supreme.
    for (const aksi of ['laporanData', 'dasbor', 'pelanggaranKonfirmasi', 'keuanganData', 'induk', 'santriSimpan']) ditolak(supreme.panggil(t.mudir, aksi, {}), 'TIDAK_DIKENAL');
    // Mudir masuk ke portal sendiri saja.
    assert.deepEqual(biasa(supreme.harus(t.mudir, 'sesiSaya').peran), ['mudir']);
  });
});
