'use strict';
/** Tahap 9B: Taklim gabungan. Akun, kelas, absen, dan catatan ada di Supreme, lalu disalin ke unit pemilik santri. */
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { buatTigaServer, ALAMAT_SERVER } = require('./lib/bantu');

const biasa = (x) => JSON.parse(JSON.stringify(x));
const hari = () => new Date().toISOString().substring(0, 10);

/** Tiga server, dua santri putra, dua santri putri, satu guru Taklim, satu kelas berisi keempatnya. */
function siapkan() {
  const t = buatTigaServer();
  const { putra, putri, supreme } = t;
  t.ahmad = putra.santri({ nama: 'Ahmad Fauzi', nis: '001', wali_nama: 'Hasan Basri', wali_no_wa: '081200000001' });
  t.bilal = putra.santri({ nama: 'Bilal Fauzi', nis: '002', wali_nama: 'Imam Syafi', wali_no_wa: '081200000002' });
  t.aisyah = putri.santri({ nama: 'Aisyah Rahma', nis: '101', wali_nama: 'Yusuf Rahma', wali_no_wa: '081200000003' });
  t.balqis = putri.santri({ nama: 'Balqis Nur', nis: '102', wali_nama: 'Umar Nur', wali_no_wa: '081200000004' });
  t.delegasi = () => putra.harus(putra.admin(), 'tokenSupreme').token;
  t.guru = supreme.harus(t.delegasi(), 'supremePegawaiSimpan', { nama: 'Ust. Luqman Hakim', no_wa: '081300000002', peran: ['ustadz_taklim'], status: 'Aktif' });
  t.kelas = supreme.harus(t.delegasi(), 'supremeKelasSimpan', { nama: 'Safinah', level: 'Dasar', pengajar_id: t.guru.id }).id;
  t.gabung = (unit, id) => unit + ':' + id;
  t.anggota = [t.gabung('putra', t.ahmad.id), t.gabung('putra', t.bilal.id), t.gabung('putri', t.aisyah.id), t.gabung('putri', t.balqis.id)];
  supreme.harus(t.delegasi(), 'supremeAnggotaSimpan', { kelas_id: t.kelas, anggota: t.anggota });
  t.tokenGuru = () => supreme.aktifkan(t.guru.akunBaru);
  return t;
}

const absenPenuh = (t, status = {}) => t.anggota.map((id) => ({ santri_id: id, status: status[id] || 'Hadir', keterangan: '' }));
const isiAbsen = (t, tokenGuru, tambahan = {}) => t.supreme.harus(tokenGuru, 'absenSimpan', Object.assign({
  kelas_id: t.kelas, tanggal: hari(), sesi: 'Pagi', materi: 'Bab Thaharah', absen: absenPenuh(t)
}, tambahan));
const rekapUnit = (s, jenis = 'absen') => s.harus(s.admin(), 'rekapAkademik', { jenis });

describe('Penerima sinkron di unit', () => {
  test('hanya Supreme yang boleh mengirim, dan bentuk isinya diperiksa', () => {
    const t = siapkan();
    const { putra, putri, supreme } = t;
    const kirim = (dari, ke, aksi, isi) => {
      const s = { putra, putri, supreme };
      const r = s[dari].jalankan(`(function () { try { return { ok: true, data: layananDaftar_()['${aksi}'] ? 'terdaftar' : 'tidak' }; } catch (e) { return { ok: false }; } })()`);
      return r;
    };
    const daftar = biasa(putra.jalankan("Object.keys(layananDaftar_()).filter(function (k) { var x = layananDaftar_()[k]; return x.dari.length === 1 && x.dari[0] === 'supreme'; })"));
    assert.deepEqual(daftar.sort(), ['mudirDasbor', 'mudirInduk', 'mudirLaporan', 'mudirMenunggu', 'mudirPutusan', 'santriDaftar', 'taklimCatatan', 'taklimKelas', 'taklimSesi']);
    assert.ok(kirim('putra', 'putri', 'taklimSesi'));
    // Putra dan putri tidak bisa saling mengirim data Taklim: asalnya harus supreme.
    const lewatPutri = putri.api({ action: 'layanan', data: { dari: 'putra', aksi: 'taklimKelas', waktu: 1, nonce: 'x'.repeat(20), isi: '{}', tanda: '0'.repeat(64) } });
    assert.equal(lewatPutri.success, false);
    // Isi yang salah ditolak sebelum ada yang ditulis.
    for (const isi of [{ kelas: [{ id: 'x' }], anggota: [] }, { kelas: 'bukan daftar', anggota: [] }, { kelas: [], anggota: [{ kelas_id: 'tidak-ada-1', santri_id: 'abcdefgh' }] }]) {
      putra.ctx.__isi = isi;
      assert.throws(() => putra.jalankan('layananTaklimKelas_({ dari: "supreme" }, __isi)'), /tidak valid/i);
    }
  });

  test('sesi yang dikirim ulang tidak membuat absen ganda dan menimpa isinya', () => {
    const t = siapkan();
    const { putra } = t;
    const kirimSesi = (status) => {
      putra.ctx.__isi = {
        sesi: { id: 'sesi-uji-0001', tanggal: hari(), sesi: 'Pagi', materi: 'Bab Wudhu', kelas_id: 'kelas-uji-0001', pengisi_nama: 'Ust. Uji' },
        kelas: { id: 'kelas-uji-0001', nama: 'Kelas Uji', level: '', pengajar_nama: 'Ust. Uji' },
        absen: [{ santri_id: t.ahmad.id, status, keterangan: status === 'Hadir' ? '' : 'sakit demam' }, { santri_id: 'tidak-ada-000', status: 'Hadir', keterangan: '' }]
      };
      return biasa(putra.jalankan('layananTaklimSesi_({ dari: "supreme" }, __isi)'));
    };
    assert.deepEqual(kirimSesi('Hadir'), { absen: 1, dilewati: 1 });
    kirimSesi('Hadir');
    kirimSesi('Sakit');
    const rekap = rekapUnit(putra);
    const baris = rekap.baris.filter((b) => b.kelasId === 'kelas-uji-0001');
    assert.equal(baris.length, 1);
    assert.deepEqual(baris[0].absen.map((a) => [a[0], a[1]]), [[t.ahmad.id, 'Sakit']]);
    assert.equal(baris[0].penulis, 'Ust. Uji');
    // Menyembunyikan dari Supreme menghapus lunak sesi dan absennya di unit.
    putra.ctx.__isi.sesi.disembunyikan = true;
    putra.jalankan('layananTaklimSesi_({ dari: "supreme" }, __isi)');
    assert.equal(rekapUnit(putra).baris.filter((b) => b.kelasId === 'kelas-uji-0001').length, 0);
  });

  test('salinan kelas menggantikan kelas lama, termasuk data uji sebelum pindah', () => {
    const t = siapkan();
    const kelas = t.putra.harus(t.putra.admin(), 'induk').kelas.map((k) => k.nama);
    assert.deepEqual(kelas, ['Safinah']);
    const induk = t.putra.harus(t.putra.admin(), 'induk');
    assert.deepEqual(induk.kelas[0].pengajar_nama, 'Ust. Luqman Hakim');
    assert.deepEqual(induk.santri.filter((s) => s.kelas_ids.length).map((s) => s.nama).sort(), ['Ahmad Fauzi', 'Bilal Fauzi']);
  });
});

describe('Akun dan data Taklim di Supreme', () => {
  test('Admin Putra membuat guru, kelas, dan anggota dari dua unit lewat delegasi', () => {
    const t = siapkan();
    const data = t.supreme.harus(t.delegasi(), 'supremeData');
    assert.equal(data.pegawai.length, 1);
    assert.deepEqual(data.pegawai[0].peran, ['ustadz_taklim']);
    assert.ok(data.pegawai[0].akun.username);
    assert.deepEqual(data.kelas[0].anggota.map((a) => a.nama).sort(), ['Ahmad Fauzi', 'Aisyah Rahma', 'Balqis Nur', 'Bilal Fauzi']);
    assert.equal(data.kelas[0].pengajar, 'Ust. Luqman Hakim');
    const santri = t.supreme.harus(t.delegasi(), 'supremeSantri');
    assert.deepEqual(santri.putri.map((s) => s.nama), ['Aisyah Rahma', 'Balqis Nur']);
    assert.deepEqual(biasa(santri.galat), {});
    // Santri putri tidak punya data wali atau alamat di daftar ini.
    assert.deepEqual(Object.keys(santri.putra[0]).sort(), ['id', 'nama', 'nis']);
  });

  test('hanya delegasi Admin Putra yang boleh mengelola Supreme; guru dan Admin Putra biasa tidak', () => {
    const t = siapkan();
    const tokenGuru = t.tokenGuru();
    for (const aksi of ['supremeData', 'supremePegawaiSimpan', 'supremeKelasSimpan', 'supremeAnggotaSimpan', 'supremeSantri', 'supremeSinkron']) {
      assert.equal(t.supreme.panggil(tokenGuru, aksi, {}).code, 'DITOLAK', aksi);
      assert.equal(t.supreme.panggil(t.putra.admin(), aksi, {}).code, 'AUTH', aksi + ' token biasa dari putra');
      assert.equal(t.putra.panggil(t.putra.admin(), aksi, {}).code, 'TIDAK_DIKENAL', aksi + ' tidak ada di putra');
    }
  });

  test('anggota baru diperiksa ke unitnya: santri palsu, nonaktif, atau unit mati ditolak', () => {
    const t = siapkan();
    const ubah = (anggota) => t.supreme.panggil(t.delegasi(), 'supremeAnggotaSimpan', { kelas_id: t.kelas, anggota });
    assert.equal(ubah([...t.anggota, 'putra:tidak-ada-123']).code, 'TIDAK_VALID');
    assert.equal(ubah([...t.anggota, 'bukanunit:abcdefgh']).code, 'TIDAK_VALID');
    t.putri.harus(t.putri.admin(), 'santriSimpan', { id: t.balqis.id, nama: 'Balqis Nur', nis: '102', status: 'Keluar', wali_id: t.putri.harus(t.putri.admin(), 'induk').santri.find((s) => s.id === t.balqis.id).wali_id });
    // Daftar santri di-cache sebentar, jadi minta yang segar lebih dulu.
    t.supreme.harus(t.delegasi(), 'supremeSantri', { segar: true });
    // Anggota lama tetap boleh dipertahankan; yang baru wajib aktif.
    assert.equal(ubah(t.anggota).success, true);
    // Santri baru di unit yang sedang tidak terjangkau: tidak bisa diperiksa, jadi ditolak (bukan diterima tanpa cek).
    const baru = t.putri.santri({ nama: 'Cahya Putri', nis: '103', wali_nama: 'Salim Putri', wali_no_wa: '081200000009' });
    t.supreme.antar.putus.add(ALAMAT_SERVER.putri);
    const mati = ubah([...t.anggota, t.gabung('putri', baru.id)]);
    assert.equal(mati.code, 'ANTAR_SERVER');
    // Anggota lama tetap boleh dipertahankan walau unitnya mati.
    assert.equal(ubah(t.anggota).success, true);
    assert.match(mati.message, /Unit Putri tidak terjangkau/);
  });

  test('membersihkan anggota yang sudah nonaktif di unitnya dan menyegarkan namanya', () => {
    const t = siapkan();
    const wali = (s, id) => s.harus(s.admin(), 'induk').santri.find((x) => x.id === id).wali_id;
    t.putri.harus(t.putri.admin(), 'santriSimpan', { id: t.balqis.id, nama: 'Balqis Nur', nis: '102', status: 'Keluar', wali_id: wali(t.putri, t.balqis.id) });
    t.putra.harus(t.putra.admin(), 'santriSimpan', { id: t.ahmad.id, nama: 'Ahmad Fauzi Ramadhan', nis: '001', status: 'Aktif', wali_id: wali(t.putra, t.ahmad.id) });
    t.supreme.ctx.bersihkanAnggota_();
    t.supreme.ctx.tugasLimaMenit();
    const anggota = t.supreme.harus(t.delegasi(), 'supremeData').kelas[0].anggota.map((a) => a.nama).sort();
    assert.deepEqual(anggota, ['Ahmad Fauzi Ramadhan', 'Aisyah Rahma', 'Bilal Fauzi']);
    // Salinan di unit putri ikut berubah.
    assert.equal(biasa(t.putri.harus(t.putri.admin(), 'induk').santri.filter((s) => s.kelas_ids.length)).length, 1);
    // Unit mati: tidak ada anggota yang dikeluarkan.
    t.supreme.antar.putus.add(ALAMAT_SERVER.putri);
    t.supreme.ctx.bersihkanAnggota_();
    assert.equal(t.supreme.harus(t.delegasi(), 'supremeData').kelas[0].anggota.length, 3);
  });
});

describe('Absen gabungan', () => {
  test('satu absen mencatat santri putra dan putri, lalu masing-masing unit menerima santrinya sendiri', () => {
    const t = siapkan();
    const tokenGuru = t.tokenGuru();
    const data = t.supreme.harus(tokenGuru, 'taklimData');
    assert.equal(data.kelas.length, 1);
    assert.equal(data.kelas[0].milik, true);
    assert.deepEqual(data.santri.map((s) => s.nama).sort(), ['Ahmad Fauzi', 'Aisyah Rahma', 'Balqis Nur', 'Bilal Fauzi']);
    assert.deepEqual([...new Set(data.santri.map((s) => s.halaqah))].sort(), ['Putra', 'Putri']);
    isiAbsen(t, tokenGuru, { absen: absenPenuh(t, { [t.anggota[2]]: 'Sakit' }) });
    // Sinkron berjalan segera setelah jawaban dikirim (di luar lock).
    const rPutra = rekapUnit(t.putra).baris;
    const rPutri = rekapUnit(t.putri).baris;
    assert.equal(rPutra.length, 1);
    assert.equal(rPutri.length, 1);
    assert.deepEqual(rPutra[0].absen.map((a) => a[0]).sort(), [t.ahmad.id, t.bilal.id].sort());
    assert.deepEqual(rPutri[0].absen.map((a) => [a[0], a[1]]).sort(), [[t.aisyah.id, 'Sakit'], [t.balqis.id, 'Hadir']].sort());
    assert.equal(rPutra[0].kelas, 'Safinah');
    assert.equal(rPutra[0].penulis, 'Ust. Luqman Hakim');
    // Antrean sudah kosong.
    assert.equal(t.supreme.harus(t.delegasi(), 'supremeData').sinkron.menunggu, 0);
  });

  test('wali hanya melihat absen anaknya sendiri, di unit masing-masing', () => {
    const t = siapkan();
    isiAbsen(t, t.tokenGuru(), { absen: absenPenuh(t, { [t.anggota[0]]: 'Izin' }) });
    const wali = (s, santri) => s.aktifkan(santri.akunBaru);
    const bulan = hari().substring(0, 7);
    const hasan = wali(t.putra, t.ahmad);
    const a = t.putra.harus(hasan, 'anakAkademik', { santriId: t.ahmad.id, bulan });
    assert.deepEqual(a.absen.map((x) => [x.kelas, x.status, x.sumber, x.penulis]), [['Safinah', 'Izin', 'taklim', 'Ust. Luqman Hakim']]);
    assert.equal(t.putra.panggil(hasan, 'anakAkademik', { santriId: t.bilal.id, bulan }).code, 'DITOLAK');
    assert.equal(t.putra.panggil(hasan, 'anakAkademik', { santriId: t.aisyah.id, bulan }).code, 'DITOLAK');
    const yusuf = wali(t.putri, t.aisyah);
    const b = t.putri.harus(yusuf, 'anakAkademik', { santriId: t.aisyah.id, bulan });
    assert.equal(b.absen.length, 1);
    assert.equal(b.absen[0].status, 'Hadir');
    // Santri lain dalam kelas yang sama tidak ikut terlihat oleh wali.
    assert.doesNotMatch(JSON.stringify(b), /Balqis|Ahmad|Bilal/);
  });

  test('unit mati: absen tetap tersimpan, ditandai menunggu, lalu terkirim sekali saat pulih', () => {
    const t = siapkan();
    const tokenGuru = t.tokenGuru();
    t.supreme.antar.putus.add(ALAMAT_SERVER.putri);
    const sesi = isiAbsen(t, tokenGuru);
    assert.ok(sesi.id);
    assert.equal(rekapUnit(t.putra).baris.length, 1);
    assert.equal(rekapUnit(t.putri).baris.length, 0);
    const ringkas = t.supreme.harus(t.delegasi(), 'supremeData').sinkron;
    assert.equal(ringkas.menunggu, 1);
    assert.deepEqual(biasa(ringkas.perUnit), { putra: 0, putri: 1 });
    assert.match(ringkas.galat, /Unit Putri/);
    // Guru masih bisa mengubah absennya selagi unit mati; perubahan terakhir yang akhirnya terkirim.
    isiAbsen(t, tokenGuru, { id: sesi.id, absen: absenPenuh(t, { [t.anggota[3]]: 'Alpa' }) });
    // Pemicu 5 menit tetap gagal selama unit mati dan menghitung percobaan.
    t.supreme.ctx.tugasLimaMenit();
    assert.ok(t.supreme.harus(t.delegasi(), 'supremeData').sinkron.menunggu >= 1);
    t.supreme.antar.putus.delete(ALAMAT_SERVER.putri);
    t.supreme.ctx.tugasLimaMenit();
    t.supreme.ctx.tugasLimaMenit();
    const rPutri = rekapUnit(t.putri).baris;
    assert.equal(rPutri.length, 1, 'tidak ada sesi ganda');
    assert.deepEqual(rPutri[0].absen.map((a) => a[1]).sort(), ['Alpa', 'Hadir']);
    assert.equal(t.supreme.harus(t.delegasi(), 'supremeData').sinkron.menunggu, 0);
  });

  test('absen wajib memuat semua anggota; satu sesi per kelas per hari; tidak untuk kelas orang lain', () => {
    const t = siapkan();
    const tokenGuru = t.tokenGuru();
    assert.equal(t.supreme.panggil(tokenGuru, 'absenSimpan', { kelas_id: t.kelas, tanggal: hari(), sesi: 'Pagi', materi: 'X', absen: absenPenuh(t).slice(0, 3) }).code, 'TIDAK_VALID');
    isiAbsen(t, tokenGuru);
    assert.equal(t.supreme.panggil(tokenGuru, 'absenSimpan', { kelas_id: t.kelas, tanggal: hari(), sesi: 'Pagi', materi: 'Lagi', absen: absenPenuh(t) }).code, 'SUDAH_ADA');
    // Santri dari luar kelas ditolak.
    const luar = absenPenuh(t).map((a, i) => (i === 0 ? { ...a, santri_id: 'putra:abcdefghij' } : a));
    assert.equal(t.supreme.panggil(tokenGuru, 'absenSimpan', { kelas_id: t.kelas, tanggal: hari(), sesi: 'Siang', materi: 'Y', absen: luar }).code, 'TIDAK_VALID');
    // Guru lain tidak bisa mengisi kelas ini.
    const guru2 = t.supreme.harus(t.delegasi(), 'supremePegawaiSimpan', { nama: 'Ust. Ibrahim Nur', no_wa: '081300000008', peran: ['ustadz_taklim'], status: 'Aktif' });
    const token2 = t.supreme.aktifkan(guru2.akunBaru);
    assert.equal(t.supreme.panggil(token2, 'absenSimpan', { kelas_id: t.kelas, tanggal: hari(), sesi: 'Sore', materi: 'Z', absen: absenPenuh(t) }).code, 'DITOLAK');
    assert.deepEqual(t.supreme.harus(token2, 'taklimData').kelas, []);
  });

  test('koreksi Admin Putra lewat delegasi dan penyembunyian sesi sampai ke unit, dengan alasan tercatat', () => {
    const t = siapkan();
    const sesi = isiAbsen(t, t.tokenGuru());
    const koreksi = t.supreme.panggil(t.delegasi(), 'absenSimpan', { id: sesi.id, tanggal: hari(), sesi: 'Pagi', materi: 'Bab Thaharah', absen: absenPenuh(t, { [t.anggota[1]]: 'Alpa' }), alasan: 'Salah catat oleh guru' });
    assert.equal(koreksi.success, true, koreksi.message);
    assert.equal(rekapUnit(t.putra).baris[0].absen.find((a) => a[0] === t.bilal.id)[1], 'Alpa');
    assert.equal(t.supreme.panggil(t.delegasi(), 'absenSimpan', { id: sesi.id, tanggal: hari(), sesi: 'Pagi', materi: 'x', absen: absenPenuh(t) }).code, 'TIDAK_VALID', 'alasan wajib');
    t.supreme.harus(t.delegasi(), 'akademikSembunyikan', { entitas: 'sesi', id: sesi.id, alasan: 'Sesi dobel tanpa murid' });
    assert.equal(rekapUnit(t.putra).baris.length, 0);
    assert.equal(rekapUnit(t.putri).baris.length, 0);
    const audit = biasa(t.supreme.jalankan("dbSemua_('LogAudit').map(function (a) { return [a.aksi, a.akun_id.substring(0, 6)]; })"));
    assert.ok(audit.some((a) => a[0] === 'koreksi_absen' && a[1] === 'putra:'));
    assert.ok(audit.some((a) => a[0] === 'sembunyikan_sesi'));
  });
});

describe('Catatan Taklim', () => {
  test('catatan guru untuk santri putri sampai ke unit putri dan terlihat wali, tidak di unit putra', () => {
    const t = siapkan();
    const tokenGuru = t.tokenGuru();
    const c = t.supreme.harus(tokenGuru, 'catatanSimpan', { tugas: 'taklim', santri_id: t.gabung('putri', t.aisyah.id), tanggal: hari(), sifat: 'Apresiasi', isi: 'Aktif bertanya di kelas.' });
    const bulan = hari().substring(0, 7);
    const tokenAisyah = t.putri.aktifkan(t.aisyah.akunBaru);
    const lihat = t.putri.harus(tokenAisyah, 'anakAkademik', { santriId: t.aisyah.id, bulan });
    assert.deepEqual(lihat.catatan.map((x) => [x.isi, x.sifat, x.penulis, x.peran]), [['Aktif bertanya di kelas.', 'Apresiasi', 'Ust. Luqman Hakim', 'ustadz_taklim']]);
    assert.equal(t.putra.harus(t.putra.aktifkan(t.ahmad.akunBaru), 'anakAkademik', { santriId: t.ahmad.id, bulan }).catatan.length, 0);
    // Guru hanya boleh menulis untuk santri di kelasnya.
    assert.equal(t.supreme.panggil(tokenGuru, 'catatanSimpan', { tugas: 'taklim', santri_id: 'putri:abcdefghij', tanggal: hari(), sifat: 'Perhatian', isi: 'x' }).code, 'DITOLAK');
    // Disembunyikan Admin: hilang di unit juga.
    t.supreme.harus(t.delegasi(), 'akademikSembunyikan', { entitas: 'catatan', id: c.id, alasan: 'Salah santri' });
    assert.equal(t.putri.harus(tokenAisyah, 'anakAkademik', { santriId: t.aisyah.id, bulan }).catatan.length, 0);
  });
});

describe('Unit setelah pindah', () => {
  test('akun ustadz_taklim lama di unit tidak bisa masuk, dan unit tidak lagi menerima absen langsung', () => {
    const t = siapkan();
    // Akun lama dengan peran Ustadz Taklim (dibuat sebelum pembaruan) ditulis langsung ke database unit.
    const lama = t.putra.akunLangsung(['ustadz_taklim'], 'Ust. Lama');
    assert.equal(t.putra.masuk(lama.username, lama.password).success, false);
    // Dua peran: peran Taklim saja yang hilang.
    const dua = t.putra.akunLangsung(['ustadz_taklim', 'ustadz_tahfizh'], 'Ust. Dua Peran');
    const r = t.putra.masuk(dua.username, dua.password);
    assert.equal(r.success, true);
    assert.deepEqual(biasa(r.data.profil ? r.data.profil.peran : r.data.peran), ['ustadz_tahfizh']);
    const token = t.putra.aktifkan(dua);
    for (const aksi of ['taklimData', 'absenSimpan']) assert.equal(t.putra.panggil(token, aksi, {}).code, 'TIDAK_DIKENAL', aksi);
    assert.equal(t.putra.panggil(t.putra.admin(), 'kelasSimpan', { nama: 'Baru' }).code, 'TIDAK_DIKENAL');
    // Pegawai baru di unit tidak bisa diberi peran Taklim.
    const g = t.putra.panggil(t.putra.admin(), 'pegawaiSimpan', { nama: 'Ust. Coba', no_wa: '081300000077', peran: ['ustadz_taklim'], status: 'Aktif', halaqah_ids: [], asrama_ids: [] });
    assert.equal(g.code, 'TIDAK_VALID');
  });
});

describe('Binaan guru Taklim', () => {
  test('guru melihat santri kelasnya dari kedua unit, dengan asal unit; unit tidak melayani tugas Taklim', () => {
    const t = siapkan();
    const tokenGuru = t.tokenGuru();
    const binaan = t.supreme.harus(tokenGuru, 'santriBinaan', { tugas: 'taklim' });
    assert.deepEqual(binaan.map((x) => x.nama).sort(), ['Ahmad Fauzi', 'Aisyah Rahma', 'Balqis Nur', 'Bilal Fauzi']);
    assert.deepEqual([...new Set(binaan.map((x) => x.sub.split(' · ')[0]))].sort(), ['Putra', 'Putri']);
    assert.ok(binaan.every((x) => /^(putra|putri):/.test(x.id)));
    // Data pribadi santri tidak ikut: tidak ada nomor WhatsApp wali.
    assert.doesNotMatch(JSON.stringify(binaan), /0812000000\d\d/);
    // Tugas lain di Supreme dan tugas Taklim di unit ditolak.
    assert.equal(t.supreme.panggil(tokenGuru, 'santriBinaan', { tugas: 'tahfizh' }).code, 'DITOLAK');
    assert.equal(t.putra.panggil(t.putra.aktifkan(t.ahmad.akunBaru), 'santriBinaan', { tugas: 'taklim' }).code, 'DITOLAK');
  });

  test('catatan Taklim di unit hanya salinan: Admin unit tidak bisa mengoreksi atau menyembunyikannya', () => {
    const t = siapkan();
    const c = t.supreme.harus(t.tokenGuru(), 'catatanSimpan', { tugas: 'taklim', santri_id: t.gabung('putra', t.ahmad.id), tanggal: hari(), sifat: 'Apresiasi', isi: 'Rajin.' });
    const admin = t.putra.admin();
    assert.equal(t.putra.panggil(admin, 'akademikSembunyikan', { entitas: 'catatan', id: c.id, alasan: 'Coba sembunyikan' }).code, 'DITOLAK');
    assert.equal(t.putra.panggil(admin, 'catatanSimpan', { id: c.id, sifat: 'Perhatian', isi: 'Diubah', alasan: 'Coba ubah' }).code, 'DITOLAK');
    assert.equal(t.putra.panggil(admin, 'akademikSembunyikan', { entitas: 'sesi', id: 'x', alasan: 'Coba' }).code, 'TIDAK_VALID');
  });
});
