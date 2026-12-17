'use strict';
/** Uji server tahap 4: setoran, absen, catatan, portal wali, dan koreksi Admin. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { buatServer, buatTigaServer, dataContoh, reqId } = require('./lib/bantu');

/** Majukan jam server tiruan (Date di dalam vm saja). */
function majukanJam(s, ms) {
  s.jalankan(`
    if (!globalThis.__DateAsli) globalThis.__DateAsli = Date;
    globalThis.__geser = ${ms};
    globalThis.Date = class extends globalThis.__DateAsli {
      constructor(...a) { if (a.length) super(...a); else super(globalThis.__DateAsli.now() + globalThis.__geser); }
      static now() { return globalThis.__DateAsli.now() + globalThis.__geser; }
    };
  `);
}

const JAM = 3600 * 1000;
const tgl = (selisih = 0) => new Date(Date.now() + 7 * JAM + selisih * 24 * JAM).toISOString().slice(0, 10);

/** Server dengan data contoh dan token setiap peran. */
function siapkan() {
  const tiga = buatTigaServer();
  const s = tiga.putra;
  const su = tiga.supreme;
  const d = dataContoh(s);
  // Taklim kini di server Supreme: guru, kelas Jurumiyah (Ahmad, Daud) dan Safinah (Bilal, Chairul) dibuat lewat Admin Putra.
  const ds = () => s.harus(s.admin(), 'tokenSupreme').token;
  d.guru = su.harus(ds(), 'supremePegawaiSimpan', { nama: 'Ust. Luqman Hakim', no_wa: '081300000002', peran: ['ustadz_taklim'], status: 'Aktif' });
  d.akun_taklim = d.guru.akunBaru;
  d.k1 = su.harus(ds(), 'supremeKelasSimpan', { nama: 'Jurumiyah' }).id; // belum ada pengajar
  d.k2 = su.harus(ds(), 'supremeKelasSimpan', { nama: 'Safinah', pengajar_id: d.guru.id }).id;
  su.harus(ds(), 'supremeAnggotaSimpan', { kelas_id: d.k1, anggota: ['putra:' + d.ahmad, 'putra:' + d.daud] });
  su.harus(ds(), 'supremeAnggotaSimpan', { kelas_id: d.k2, anggota: ['putra:' + d.bilal, 'putra:' + d.chairul] });
  const tk = su.aktifkan(d.akun_taklim);
  const t = {
    admin: s.admin(),
    tahfizh: s.aktifkan(d.akun_tahfizh),
    musyrif: s.aktifkan(d.akun_musyrif),
    hasan: s.aktifkan(d.akunHasan),
    imam: s.aktifkan(d.akunImam)
  };
  const setoran = (isi) => Object.assign({
    santri_id: d.ahmad, tanggal: tgl(), surah_awal: 78, ayat_awal: 1, surah_akhir: 78, ayat_akhir: 20,
    jumlah: 15, satuan: 'baris', kelancaran: 'Lancar', catatan: ''
  }, isi);
  // Kelas Safinah (k2): Bilal dan Chairul.
  const absen = (isi) => Object.assign({
    kelas_id: d.k2, tanggal: tgl(), sesi: 'Subuh', materi: 'Bab Thaharah',
    absen: [{ santri_id: 'putra:' + d.bilal, status: 'Hadir' }, { santri_id: 'putra:' + d.chairul, status: 'Izin', keterangan: 'Pulang' }]
  }, isi);
  const catatan = (isi) => Object.assign({ tugas: 'tahfizh', santri_id: d.ahmad, tanggal: tgl(), sifat: 'Apresiasi', isi: 'Bacaan makin tartil.' }, isi);
  return { s, su, ds, tk, d, t, setoran, absen, catatan };
}

const ditolak = (r, kode = 'DITOLAK') => { assert.equal(r.success, false, JSON.stringify(r.data)); assert.equal(r.code, kode, r.message); };
const baris = (s, sheet) => s.jalankan(`dbReset_(); JSON.stringify(dbSemua_('${sheet}', { termasukDihapus: true }))`);
const isiSheet = (s, sheet) => JSON.parse(baris(s, sheet));

test('daftar surah server dan web sama persis: 114 surah, 6236 ayat', () => {
  const s = buatServer();
  const server = JSON.parse(s.jalankan('JSON.stringify(AYAT_SURAH)'));
  const kotak = { window: { App: {} } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../frontend/js/akademik/quran.js'), 'utf8'), kotak);
  const web = kotak.window.App.SURAH;
  assert.equal(web.length, 114);
  assert.deepEqual(server, JSON.parse(JSON.stringify(web.map((x) => x[1]))));
  assert.equal(server.reduce((a, b) => a + b, 0), 6236);
  assert.equal(new Set(web.map((x) => x[0])).size, 114);
});

test('setoran: ustadz tahfizh hanya santri binaannya, tampil di portal wali dengan nama pengisi', () => {
  const { s, d, t, setoran } = siapkan();
  const r = s.harus(t.tahfizh, 'setoranSimpan', setoran());
  assert.ok(r.id);
  assert.ok(Date.parse(r.ubahSampai) > Date.now() + 23 * JAM);

  ditolak(s.panggil(t.tahfizh, 'setoranSimpan', setoran({ santri_id: d.bilal })));
  const data = s.harus(t.tahfizh, 'tahfizhData');
  assert.deepEqual(data.santri.map((x) => x.nama), ['Ahmad Fauzi', 'Chairul Anwar']);
  assert.ok(data.santri.every((x) => x.milik));
  assert.equal(data.setoran.length, 1);
  assert.equal(data.setoran[0].penulis, 'Ust. Hamzah Ali');
  assert.equal(data.setoran[0].ubahSampai, r.ubahSampai);
  assert.equal(isiSheet(s, 'SetoranHafalan')[0].jenis, 'Ziyadah');

  const wali = s.harus(t.hasan, 'anakAkademik', { santriId: d.ahmad });
  assert.equal(wali.setoran.length, 1);
  assert.equal(wali.terbaru.setoran.length, 1);
  assert.equal(wali.setoran[0].penulis, 'Ust. Hamzah Ali');
  assert.equal(wali.santri.halaqah, 'Al-Fatih');
  // Anak lain milik wali yang sama tidak tercampur.
  assert.equal(s.harus(t.hasan, 'anakAkademik', { santriId: d.bilal }).setoran.length, 0);
});

test('setoran: isian diperiksa di server', () => {
  const { s, t, setoran } = siapkan();
  const salah = (isi, kolom) => {
    const r = s.panggil(t.tahfizh, 'setoranSimpan', setoran(isi));
    ditolak(r, 'TIDAK_VALID');
    assert.equal(r.isian, kolom, JSON.stringify(isi) + ' ' + r.message);
  };
  salah({ santri_id: '' }, 'santri_id');
  salah({ tanggal: '' }, 'tanggal');
  salah({ tanggal: tgl(1) }, 'tanggal');
  salah({ tanggal: tgl(-32) }, 'tanggal');
  salah({ tanggal: '2026-02-30' }, 'tanggal');
  salah({ surah_awal: 115 }, 'surah_awal');
  salah({ surah_akhir: '' }, 'surah_akhir');
  salah({ ayat_akhir: 41 }, 'ayat_akhir'); // An-Naba' hanya 40 ayat
  salah({ ayat_awal: 0 }, 'ayat_awal');
  salah({ ayat_awal: 10, ayat_akhir: 5 }, 'ayat_akhir');
  salah({ jumlah: 0 }, 'jumlah');
  salah({ jumlah: 1.5 }, 'jumlah');
  salah({ jumlah: 301 }, 'jumlah');
  salah({ jumlah: 0.25, satuan: 'halaman' }, 'jumlah');
  salah({ jumlah: 51, satuan: 'halaman' }, 'jumlah');
  salah({ satuan: 'juz' }, 'satuan');
  salah({ kelancaran: '' }, 'kelancaran');
  salah({ catatan: 'a'.repeat(501) }, 'catatan');
  assert.equal(isiSheet(s, 'SetoranHafalan').length, 0);

  // Menghafal juz 30 dari belakang: surah awal lebih besar dari surah akhir diperbolehkan.
  s.harus(t.tahfizh, 'setoranSimpan', setoran({ surah_awal: 114, ayat_awal: 1, surah_akhir: 112, ayat_akhir: 4, jumlah: '1,5', satuan: 'halaman', tanggal: tgl(-31) }));
  assert.equal(isiSheet(s, 'SetoranHafalan')[0].jumlah, 1.5);
});

test('batas 24 jam: ustadz boleh mengubah sebelum lewat, sesudahnya hanya Admin dengan alasan', () => {
  const { s, su, ds, tk, d, t, setoran, absen, catatan } = siapkan();
  const idS = s.harus(t.tahfizh, 'setoranSimpan', setoran()).id;
  const idA = su.harus(tk, 'absenSimpan', absen()).id;
  const idC = s.harus(t.tahfizh, 'catatanSimpan', catatan()).id;

  // Sesi habis setelah 12 jam diam, jadi masuk lagi setiap kali jam dimajukan.
  const masuk = (a) => s.masuk(a.username, 'rahasia123').data.token;
  const masukSu = (a) => su.masuk(a.username, 'rahasia123').data.token;
  majukanJam(s, 23 * JAM);
  majukanJam(su, 23 * JAM);
  s.harus(masuk(d.akun_tahfizh), 'setoranSimpan', setoran({ id: idS, ayat_akhir: 30 }));
  su.harus(masukSu(d.akun_taklim), 'absenSimpan', absen({ id: idA, materi: 'Bab Wudhu' }));
  s.harus(masuk(d.akun_tahfizh), 'catatanSimpan', catatan({ id: idC, isi: 'Diubah ustadz.' }));

  // Mengubah isian tidak memperpanjang batas: dihitung sejak pertama disimpan.
  majukanJam(s, 24 * JAM + 60000);
  majukanJam(su, 24 * JAM + 60000);
  const ustadz = masuk(d.akun_tahfizh);
  const taklim = masukSu(d.akun_taklim);
  const admin = s.masuk('admin', 'admin-rahasia').data.token;
  const wali = masuk(d.akunHasan);

  ditolak(s.panggil(ustadz, 'setoranSimpan', setoran({ id: idS, ayat_akhir: 35 })), 'LEWAT_BATAS');
  ditolak(su.panggil(taklim, 'absenSimpan', absen({ id: idA })), 'LEWAT_BATAS');
  ditolak(s.panggil(ustadz, 'catatanSimpan', catatan({ id: idC })), 'LEWAT_BATAS');
  // Menyertakan alasan tidak membuka kunci untuk ustadz.
  ditolak(s.panggil(ustadz, 'setoranSimpan', setoran({ id: idS, alasan: 'salah ketik ayat' })), 'LEWAT_BATAS');

  const koreksi = [
    ['setoranSimpan', setoran({ id: idS, tanggal: tgl(), ayat_akhir: 35 })],
    ['absenSimpan', absen({ id: idA, materi: 'Bab Shalat' })],
    ['catatanSimpan', catatan({ id: idC, isi: 'Diperbaiki Admin.', sifat: 'Perhatian' })]
  ];
  koreksi.forEach(([aksi, isi]) => {
    // Absen Taklim dikoreksi Admin Putra lewat Supreme (token delegasi); lainnya langsung di unit.
    const [server, token] = aksi === 'absenSimpan' ? [su, s.harus(admin, 'tokenSupreme').token] : [s, admin];
    const tanpa = server.panggil(token, aksi, isi);
    ditolak(tanpa, 'TIDAK_VALID');
    assert.equal(tanpa.isian, 'alasan');
    ditolak(server.panggil(token, aksi, Object.assign({ alasan: 'ya' }, isi)), 'TIDAK_VALID');
    assert.equal(server.harus(token, aksi, Object.assign({ alasan: 'Salah catat oleh ustadz' }, isi)).ubahSampai, '');
  });

  const audit = isiSheet(s, 'LogAudit').filter((x) => x.aksi.startsWith('koreksi_'));
  assert.deepEqual(audit.map((x) => x.aksi), ['koreksi_setoran', 'koreksi_catatan']);
  const auditSupreme = isiSheet(su, 'LogAudit').filter((x) => x.aksi.startsWith('koreksi_'));
  assert.deepEqual(auditSupreme.map((x) => x.aksi), ['koreksi_absen']);
  assert.ok([...audit, ...auditSupreme].every((x) => x.alasan === 'Salah catat oleh ustadz'));

  const lihat = s.harus(wali, 'anakAkademik', { santriId: d.ahmad, bulan: tgl().slice(0, 7) });
  assert.equal(lihat.terbaru.setoran[0].ak, 35);
  assert.equal(lihat.terbaru.catatan[0].isi, 'Diperbaiki Admin.');
  // Penulis asli tetap tertulis setelah koreksi.
  assert.equal(lihat.terbaru.catatan[0].penulis, 'Ust. Hamzah Ali');
});

test('Admin hanya mengoreksi dan menyembunyikan, tidak membuat isian baru', () => {
  const { s, su, ds, tk, t, setoran, absen, catatan } = siapkan();
  ditolak(s.panggil(t.admin, 'setoranSimpan', setoran()));
  ditolak(s.panggil(t.admin, 'absenSimpan', absen()), 'TIDAK_DIKENAL'); // rute absen hanya ada di Supreme
  ditolak(su.panggil(ds(), 'absenSimpan', absen()));
  ditolak(s.panggil(t.admin, 'catatanSimpan', catatan()));
  ditolak(s.panggil(t.admin, 'setoranSimpan', setoran({ id: 'tidak-ada', alasan: 'percobaan saja' })), 'TIDAK_ADA');
});

test('hak akses antar peran: setiap rute menolak peran yang tidak berhak', () => {
  const { s, su, ds, tk, d, t, setoran, absen, catatan } = siapkan();
  const uji = {
    tahfizhData: [{}, ['tahfizh']],
    setoranSimpan: [setoran(), ['tahfizh', 'admin']],
    catatanData: [{ tugas: 'tahfizh' }, ['tahfizh']],
    catatanSimpan: [catatan(), ['tahfizh', 'admin']],
    anakAkademik: [{ santriId: d.ahmad }, ['hasan', 'imam']],
    rekapAkademik: [{ jenis: 'hafalan' }, ['admin']],
    akademikSembunyikan: [{ entitas: 'setoran', id: 'x', alasan: 'percobaan' }, ['admin']]
  };
  for (const [aksi, [isi, boleh]] of Object.entries(uji)) {
    for (const [peran, token] of Object.entries(t)) {
      if (!boleh.includes(peran)) ditolak(s.panggil(token, aksi, isi));
    }
    ditolak(s.panggil('', aksi, isi), 'AUTH');
  }
  // Ustadz tahfizh tidak bisa melihat atau mengisi catatan taklim, dan sebaliknya.
  ditolak(s.panggil(t.tahfizh, 'catatanData', { tugas: 'taklim' }));
  ditolak(su.panggil(tk, 'catatanData', { tugas: 'tahfizh' }));
  ditolak(su.panggil(tk, 'catatanSimpan', catatan()));
  // Unit tidak lagi melayani Taklim; Supreme menolak peran selain Taklim dan Admin Putra.
  for (const aksi of ['taklimData', 'absenSimpan']) ditolak(s.panggil(t.tahfizh, aksi, {}), 'TIDAK_DIKENAL');
  for (const aksi of ['taklimData', 'absenSimpan']) ditolak(su.panggil('', aksi, absen()), 'AUTH');
});

test('wali: mengganti ID santri ditolak, dan respons tidak memuat nomor WhatsApp', () => {
  const { s, d, t, setoran, catatan } = siapkan();
  s.harus(t.tahfizh, 'setoranSimpan', setoran());
  s.harus(t.tahfizh, 'catatanSimpan', catatan());
  ditolak(s.panggil(t.imam, 'anakAkademik', { santriId: d.ahmad }));
  ditolak(s.panggil(t.imam, 'anakAkademik', { santriId: 'tidak-ada' }));
  ditolak(s.panggil(t.imam, 'anakAkademik', {}));
  const r = s.panggil(t.hasan, 'anakAkademik', { santriId: d.ahmad });
  const teks = JSON.stringify(r.data);
  assert.doesNotMatch(teks, /08[12]\d{8}/);
  assert.doesNotMatch(teks, /no_wa|noWa/);
  assert.equal(r.data.catatan[0].penulis, 'Ust. Hamzah Ali');
  assert.equal(r.data.catatan[0].peran, 'ustadz_tahfizh');
  ditolak(s.panggil(t.hasan, 'anakAkademik', { santriId: d.ahmad, bulan: '2099-01' }), 'TIDAK_VALID');
  ditolak(s.panggil(t.hasan, 'anakAkademik', { santriId: d.ahmad, bulan: '2026-13' }), 'TIDAK_VALID');
});

test('absen: seluruh anggota tercatat sekali, sesi ganda ditolak, tampil di wali', () => {
  const { s, su, ds, tk, d, t, absen } = siapkan();
  // Anggota kurang, orang luar kelas, ganda, dan isian salah ditolak.
  ditolak(su.panggil(tk, 'absenSimpan', absen({ absen: [{ santri_id: 'putra:' + d.bilal, status: 'Hadir' }] })), 'TIDAK_VALID');
  ditolak(su.panggil(tk, 'absenSimpan', absen({ absen: [...absen().absen, { santri_id: 'putra:' + d.ahmad, status: 'Hadir' }] })), 'TIDAK_VALID');
  ditolak(su.panggil(tk, 'absenSimpan', absen({ absen: [absen().absen[0], absen().absen[0]] })), 'TIDAK_VALID');
  ditolak(su.panggil(tk, 'absenSimpan', absen({ absen: [{ santri_id: 'putra:' + d.bilal, status: 'Bolos' }, absen().absen[1]] })), 'TIDAK_VALID');
  ditolak(su.panggil(tk, 'absenSimpan', absen({ sesi: 'Dini hari' })), 'TIDAK_VALID');
  ditolak(su.panggil(tk, 'absenSimpan', absen({ materi: '  ' })), 'TIDAK_VALID');
  ditolak(su.panggil(tk, 'absenSimpan', absen({ kelas_id: d.k1 }))); // bukan kelasnya
  assert.equal(isiSheet(s, 'Absen').length, 0);

  const id = su.harus(tk, 'absenSimpan', absen({ absen: [{ santri_id: 'putra:' + d.bilal, status: 'Hadir', keterangan: 'diabaikan' }, absen().absen[1]] })).id;
  const ganda = su.panggil(tk, 'absenSimpan', absen());
  ditolak(ganda, 'SUDAH_ADA');
  assert.match(ganda.message, /Ust\. Luqman Hakim/);
  su.harus(tk, 'absenSimpan', absen({ sesi: 'Malam' }));

  // Ubah status satu santri: tidak menambah baris.
  su.harus(tk, 'absenSimpan', absen({ id, absen: [{ santri_id: 'putra:' + d.bilal, status: 'Sakit', keterangan: 'Demam' }, absen().absen[1]] }));
  const semua = isiSheet(s, 'Absen');
  assert.equal(semua.length, 4);
  assert.equal(new Set(semua.map((a) => a.sesi_id + a.santri_id)).size, 4);
  // Memindah sesi ke yang sudah terisi ditolak; kelas tidak bisa diganti.
  ditolak(su.panggil(tk, 'absenSimpan', absen({ id, sesi: 'Malam' })), 'SUDAH_ADA');
  ditolak(su.panggil(tk, 'absenSimpan', absen({ id, kelas_id: d.k1 })), 'TIDAK_VALID');

  const data = su.harus(tk, 'taklimData');
  assert.deepEqual(data.kelas.map((k) => k.nama), ['Safinah']);
  assert.deepEqual(data.santri.map((x) => x.nama), ['Bilal Fauzi', 'Chairul Anwar']);
  assert.equal(data.sesi.length, 2);
  const subuh = data.sesi.find((x) => x.id === id);
  assert.deepEqual(subuh.absen.find((a) => a[0] === 'putra:' + d.bilal), ['putra:' + d.bilal, 'Sakit', 'Demam']);
  assert.ok(subuh.ubahSampai);

  const wali = s.harus(t.hasan, 'anakAkademik', { santriId: d.bilal });
  assert.equal(wali.absen.length, 2);
  const w = wali.absen.find((a) => a.sesi === 'Subuh');
  assert.deepEqual([w.sumber, w.status, w.keterangan, w.materi, w.kelas], ['taklim', 'Sakit', 'Demam', 'Bab Thaharah', 'Safinah']);
  assert.equal(s.harus(t.hasan, 'anakAkademik', { santriId: d.ahmad }).absen.length, 0);
});

test('absen: perubahan anggota kelas setelah absen tidak merusak riwayat', () => {
  const { s, su, ds, tk, d, t, absen } = siapkan();
  const id = su.harus(tk, 'absenSimpan', absen()).id;
  // Chairul pindah ke Jurumiyah, Ahmad masuk Safinah.
  su.harus(ds(), 'supremeAnggotaSimpan', { kelas_id: d.k1, anggota: ['putra:' + d.daud, 'putra:' + d.chairul] });
  su.harus(ds(), 'supremeAnggotaSimpan', { kelas_id: d.k2, anggota: ['putra:' + d.bilal, 'putra:' + d.ahmad] });
  const data = su.harus(tk, 'taklimData');
  assert.equal(data.lain['putra:' + d.chairul], 'Chairul Anwar');
  // Absen lama (Bilal, Chairul) tetap utuh dan boleh diperbarui dengan menambah anggota kelas yang sekarang.
  su.harus(tk, 'absenSimpan', absen({ id, absen: [...absen().absen, { santri_id: 'putra:' + d.ahmad, status: 'Hadir' }] }));
  assert.equal(s.harus(t.hasan, 'anakAkademik', { santriId: d.ahmad }).absen.length, 1);
  assert.equal(isiSheet(su, 'Absen').filter((x) => x.sesi_id === id).length, 3);
  assert.equal(isiSheet(s, 'Absen').length, 3);
});

test('catatan: sifat wajib, ustadz hanya melihat miliknya, dan tidak ada peran pengawas di unit', () => {
  const { s, su, ds, tk, d, t, setoran, catatan } = siapkan();
  const r = s.panggil(t.tahfizh, 'catatanSimpan', catatan({ sifat: '' }));
  ditolak(r, 'TIDAK_VALID');
  assert.equal(r.isian, 'sifat');
  ditolak(s.panggil(t.tahfizh, 'catatanSimpan', catatan({ isi: '' })), 'TIDAK_VALID');
  ditolak(s.panggil(t.tahfizh, 'catatanSimpan', catatan({ santri_id: d.bilal })));
  const idT = s.harus(t.tahfizh, 'catatanSimpan', catatan()).id;
  su.harus(tk, 'catatanSimpan', catatan({ tugas: 'taklim', santri_id: 'putra:' + d.bilal, sifat: 'Perhatian', isi: 'Sering terlambat.' }));

  const th = s.harus(t.tahfizh, 'catatanData', { tugas: 'tahfizh' });
  assert.deepEqual(th.catatan.map((c) => c.isi), ['Bacaan makin tartil.']);
  assert.ok(th.catatan[0].ubahSampai);
  // Catatan Taklim hanya disalin ke unit: tidak ada portal ustadz atau pengawas yang membukanya di sana.
  const salinan = isiSheet(s, 'CatatanSantri').find((c) => c.peran_penulis === 'ustadz_taklim');
  assert.ok(salinan);
  ditolak(s.panggil(t.tahfizh, 'catatanData', { tugas: 'taklim' }));
  assert.equal(s.harus(t.tahfizh, 'tahfizhData').santri.length, 2);
  ditolak(s.panggil(t.tahfizh, 'taklimData', {}), 'TIDAK_DIKENAL');
  // Admin Putra tidak bisa mengoreksi salinan catatan Taklim di unit; koreksi dilakukan di Supreme.
  ditolak(s.panggil(t.admin, 'catatanSimpan', { id: salinan.id, sifat: 'Apresiasi', isi: 'x', alasan: 'Salah catat oleh guru' }));
  ditolak(s.panggil(t.admin, 'akademikSembunyikan', { entitas: 'catatan', id: salinan.id, alasan: 'Salah catat oleh guru' }));
  assert.equal(s.harus(t.tahfizh, 'tahfizhData').catatanHariIni.apresiasi, 1);
  assert.equal(su.harus(tk, 'taklimData').catatanHariIni.perhatian, 1);

  // Peran lain tidak bisa mengubah catatan orang.
  ditolak(s.panggil(t.musyrif, 'catatanSimpan', catatan({ id: idT })));
  ditolak(s.panggil(t.musyrif, 'setoranSimpan', setoran()));
  ditolak(su.panggil(tk, 'catatanSimpan', catatan({ id: idT, tugas: 'taklim' })));
});

test('ustadz yang tidak lagi memegang santri tidak bisa mengubah isian lamanya', () => {
  const { s, d, t, setoran } = siapkan();
  const id = s.harus(t.tahfizh, 'setoranSimpan', setoran()).id;
  s.harus(t.admin, 'santriSimpan', { id: d.ahmad, nama: 'Ahmad Fauzi', nis: '001', status: 'Aktif', halaqah_id: d.h2, asrama_id: d.r1, kelas_ids: [d.k1], wali_id: d.waliHasan });
  ditolak(s.panggil(t.tahfizh, 'setoranSimpan', setoran({ id })));
  assert.equal(s.harus(t.tahfizh, 'tahfizhData').setoran.length, 0);
});

test('Admin menyembunyikan data dengan alasan; data tetap tersimpan tetapi tidak tampil', () => {
  const { s, su, ds, tk, d, t, setoran, absen, catatan } = siapkan();
  const idS = s.harus(t.tahfizh, 'setoranSimpan', setoran()).id;
  const idA = su.harus(tk, 'absenSimpan', absen()).id;
  const idA2 = su.harus(tk, 'absenSimpan', absen({ sesi: 'Malam' })).id;
  const idC = s.harus(t.tahfizh, 'catatanSimpan', catatan({ santri_id: d.chairul })).id;
  ditolak(s.panggil(t.admin, 'akademikSembunyikan', { entitas: 'setoran', id: idS }), 'TIDAK_VALID');
  // Sesi absen Taklim hanya ada di Supreme (unit hanya menyimpan salinan).
  ditolak(s.panggil(t.admin, 'akademikSembunyikan', { entitas: 'sesi', id: idA, alasan: 'Data ganda' }), 'TIDAK_VALID');
  [['setoran', idS, s, t.admin], ['sesi', idA, su, ds()], ['catatan', idC, s, t.admin]].forEach(([entitas, id, server, token]) => {
    server.harus(token, 'akademikSembunyikan', { entitas, id, alasan: 'Data ganda' });
    ditolak(server.panggil(token, 'akademikSembunyikan', { entitas, id, alasan: 'Data ganda' }), 'TIDAK_ADA');
  });
  assert.equal(s.harus(t.hasan, 'anakAkademik', { santriId: d.ahmad }).setoran.length, 0);
  assert.deepEqual(s.harus(t.hasan, 'anakAkademik', { santriId: d.bilal }).absen.map((a) => a.sesi), ['Malam']);
  assert.equal(s.harus(t.imam, 'anakAkademik', { santriId: d.chairul }).catatan.length, 0);
  assert.deepEqual(su.harus(tk, 'taklimData').sesi.map((x) => x.id), [idA2]);
  // Baris tidak dihapus, hanya ditandai.
  assert.equal(isiSheet(s, 'SetoranHafalan').length, 1);
  assert.equal(isiSheet(s, 'Absen').length, 4);
  assert.equal(isiSheet(s, 'Absen').filter((a) => a.dihapus_pada).length, 2);
  // Sesi yang disembunyikan boleh diisi ulang.
  su.harus(tk, 'absenSimpan', absen());
  // Ustadz tidak bisa mengubah data yang sudah disembunyikan.
  ditolak(s.panggil(t.tahfizh, 'setoranSimpan', setoran({ id: idS })));
});

test('rekap Admin: ketiga jenis memuat nama; rentang dibatasi', () => {
  const { s, su, ds, tk, d, t, setoran, absen, catatan } = siapkan();
  s.harus(t.tahfizh, 'setoranSimpan', setoran());
  su.harus(tk, 'absenSimpan', absen());
  s.harus(t.tahfizh, 'catatanSimpan', catatan());
  const h = s.harus(t.admin, 'rekapAkademik', { jenis: 'hafalan' });
  assert.deepEqual([h.baris[0].santri, h.baris[0].halaqah, h.baris[0].penulis, h.santri.length], ['Ahmad Fauzi', 'Al-Fatih', 'Ust. Hamzah Ali', 4]);
  const a = s.harus(t.admin, 'rekapAkademik', { jenis: 'absen' });
  assert.equal(a.baris[0].kelas, 'Safinah');
  assert.equal(a.namaSantri[d.chairul], 'Chairul Anwar');
  assert.equal(s.harus(t.admin, 'rekapAkademik', { jenis: 'catatan' }).baris[0].penulis, 'Ust. Hamzah Ali');
  ditolak(s.panggil(t.admin, 'rekapAkademik', { jenis: 'hafalan', dari: '2025-01-01', sampai: tgl() }), 'TIDAK_VALID');
  ditolak(s.panggil(t.admin, 'rekapAkademik', { jenis: 'hafalan', dari: tgl(), sampai: tgl(-1) }), 'TIDAK_VALID');
  assert.equal(s.harus(t.admin, 'rekapAkademik', { jenis: 'hafalan', dari: tgl(-10), sampai: tgl(-1) }).baris.length, 0);
});

test('perubahan langsung terlihat walau hasil baca di-cache', () => {
  const { s, d, t, setoran } = siapkan();
  assert.equal(s.harus(t.hasan, 'anakAkademik', { santriId: d.ahmad }).setoran.length, 0);
  assert.equal(s.harus(t.tahfizh, 'tahfizhData').setoran.length, 0);
  const sebelum = s.hitung.baca;
  s.harus(t.tahfizh, 'tahfizhData');
  assert.ok(s.hitung.baca - sebelum <= 1, 'bacaan kedua seharusnya dari cache');
  s.harus(t.tahfizh, 'setoranSimpan', setoran());
  assert.equal(s.harus(t.hasan, 'anakAkademik', { santriId: d.ahmad }).setoran.length, 1);
  assert.equal(s.harus(t.tahfizh, 'tahfizhData').setoran.length, 1);
});

test('permintaan ulang tidak menggandakan data, dan lima petugas menyimpan tanpa kehilangan', () => {
  const { s, su, ds, tk, d, t, setoran, absen } = siapkan();
  const id = reqId();
  const a = su.harus(tk, 'absenSimpan', absen(), { reqId: id });
  const b = su.harus(tk, 'absenSimpan', absen(), { reqId: id });
  assert.equal(a.id, b.id);
  assert.equal(isiSheet(s, 'SesiTaklim').length, 1);
  assert.equal(isiSheet(s, 'Absen').length, 2);

  // Kunci dipakai orang lain: permintaan diminta diulang, tidak ada yang tertulis.
  s.kunci.sibuk = true;
  const r = s.panggil(t.tahfizh, 'setoranSimpan', setoran(), { reqId: id });
  assert.equal(r.code, 'SIBUK');
  assert.equal(r.retryable, true);
  s.kunci.sibuk = false;
  assert.equal(isiSheet(s, 'SetoranHafalan').length, 0);

  // Tiga petugas di unit (dua ustadz tahfizh dan Admin yang mengoreksi) menyimpan bersamaan.
  const awal = s.harus(t.tahfizh, 'setoranSimpan', setoran()).id;
  const buat = (n, isi) => {
    const p = s.pegawai(Object.assign({ nama: 'Penyimpan ' + n, no_wa: '08131111000' + n }, isi));
    return { id: p.id, token: s.aktifkan(p.akunBaru) };
  };
  const tahfizh2 = buat(1, { peran: ['ustadz_tahfizh'], halaqah_ids: [d.h2] });
  const simpan = [
    () => s.harus(t.tahfizh, 'setoranSimpan', setoran({ ayat_akhir: 21 })),
    () => s.harus(tahfizh2.token, 'setoranSimpan', setoran({ santri_id: d.bilal })),
    () => s.harus(t.admin, 'setoranSimpan', setoran({ id: awal, ayat_akhir: 33, alasan: 'Salah catat' }))
  ];
  // Dua petugas lain selesai menyimpan tepat sebelum petugas pertama mendapat kunci.
  s.kunci.sebelum = () => simpan.slice(1).forEach((f) => f());
  simpan[0]();
  s.kunci.sebelum = null;
  assert.deepEqual(isiSheet(s, 'SetoranHafalan').map((x) => x.ayat_akhir).sort(), [20, 21, 33]);

  // Dua guru Taklim di Supreme: guru kedua memegang kelas Jurumiyah.
  const guru2 = su.harus(ds(), 'supremePegawaiSimpan', { nama: 'Penyimpan 2', no_wa: '081311110002', peran: ['ustadz_taklim'], status: 'Aktif' });
  su.harus(ds(), 'supremeKelasSimpan', { id: d.k1, nama: 'Jurumiyah', pengajar_id: guru2.id });
  const taklim2 = su.aktifkan(guru2.akunBaru);
  const dua = [
    () => su.harus(tk, 'absenSimpan', absen({ sesi: 'Pagi' })),
    () => su.harus(taklim2, 'absenSimpan', absen({
      kelas_id: d.k1, absen: [{ santri_id: 'putra:' + d.ahmad, status: 'Hadir' }, { santri_id: 'putra:' + d.daud, status: 'Alpa' }]
    }))
  ];
  su.kunci.sebelum = () => dua.slice(1).forEach((f) => f());
  dua[0]();
  su.kunci.sebelum = null;
  assert.equal(isiSheet(su, 'SesiTaklim').length, 3);
  assert.equal(isiSheet(su, 'Absen').length, 6);
  assert.equal(new Set(isiSheet(su, 'Absen').map((a) => a.id)).size, 6);
  // Salinan di unit lengkap dan tidak ganda, setelah pengiriman otomatis.
  su.ctx.tugasLimaMenit();
  assert.equal(isiSheet(s, 'SesiTaklim').length, 3);
  assert.equal(isiSheet(s, 'Absen').length, 6);
  assert.equal(new Set(isiSheet(s, 'Absen').map((a) => a.sesi_id + a.santri_id)).size, 6);
});

test('teks berawalan formula disimpan sebagai teks biasa, juga setelah baris lain diubah', () => {
  const { s, su, ds, tk, t, setoran, absen, catatan } = siapkan();
  const idS = s.harus(t.tahfizh, 'setoranSimpan', setoran({ catatan: '=IMPORTXML("x")' })).id;
  s.harus(t.tahfizh, 'catatanSimpan', catatan({ isi: '+1+1' }));
  const idA = su.harus(tk, 'absenSimpan', absen({ materi: '=1+1', absen: [{ santri_id: absen().absen[0].santri_id, status: 'Izin', keterangan: '@cmd' }, absen().absen[1]] })).id;
  s.harus(t.tahfizh, 'setoranSimpan', setoran({ id: idS, catatan: '=IMPORTXML("x")', ayat_akhir: 25 }));
  su.harus(tk, 'absenSimpan', absen({ id: idA, materi: '=2+2' }));
  const lembar = ['SetoranHafalan', 'CatatanSantri', 'SesiTaklim', 'Absen'];
  lembar.forEach((nama) => {
    assert.equal(s.ss().getSheetByName(nama).formula.length, 0, nama);
    if (nama !== 'SetoranHafalan') assert.equal(su.ss().getSheetByName(nama).formula.length, 0, 'supreme ' + nama);
  });
  assert.equal(isiSheet(s, 'SetoranHafalan')[0].catatan, '=IMPORTXML("x")');
  assert.equal(isiSheet(su, 'SesiTaklim')[0].materi, '=2+2');
  assert.equal(isiSheet(s, 'SesiTaklim')[0].materi, '=2+2'); // salinan di unit
});

test('data besar: baca per rentang tidak memuat baris lama, ubah tepat pada barisnya', () => {
  const { s, su, ds, tk, d, t, setoran, absen } = siapkan();
  // 20.000 baris absen lama disisipkan langsung, tertanggal setahun lalu.
  su.jalankan(`
    dbReset_();
    const lama = [];
    for (let i = 0; i < 20000; i++) lama.push({ sumber: 'taklim', sesi_id: 'lama' + i, santri_id: 'putra:${d.bilal}', status: 'Hadir', keterangan: '' });
    const asli = sekarang_;
    sekarang_ = () => '2025-01-01T05:00:00+07:00';
    dbTambah_('Absen', lama, 'uji');
    sekarang_ = asli;
  `);
  const id = su.harus(tk, 'absenSimpan', absen()).id;
  const jumlah = su.jalankan(`dbReset_(); potonganSejak_('Absen', '${tgl(-31)}').baris.length`);
  assert.equal(jumlah, 2);
  assert.equal(su.jalankan(`dbReset_(); potonganSejak_('Absen', '2024-01-01').baris.length`), 20002);
  su.harus(tk, 'absenSimpan', absen({ id, absen: [{ santri_id: 'putra:' + d.bilal, status: 'Alpa' }, absen().absen[1]] }));
  const semua = isiSheet(su, 'Absen');
  assert.equal(semua.length, 20002);
  assert.equal(semua[19999].status, 'Hadir');
  assert.equal(semua.filter((a) => a.status === 'Alpa').length, 1);
  assert.equal(s.harus(t.hasan, 'anakAkademik', { santriId: d.bilal }).absen.length, 1);

  // Ubah satu setoran di tengah banyak baris.
  const ids = [1, 2, 3].map((n) => s.harus(t.tahfizh, 'setoranSimpan', setoran({ ayat_akhir: 10 + n })).id);
  s.harus(t.tahfizh, 'setoranSimpan', setoran({ id: ids[1], ayat_akhir: 40 }));
  assert.deepEqual(isiSheet(s, 'SetoranHafalan').map((x) => x.ayat_akhir), [11, 40, 13]);
});
