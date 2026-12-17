'use strict';
/** Pengaturan Global dan landing page (PRD 5.9, 5.10, dan kriteria "Pengaturan Global"). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buatServer, dataContoh, jpeg, reqId } = require('./lib/bantu');

const PNG = 'data:image/png;base64,' + Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]).toString('base64');
const publik = (s, action = 'landing', data = {}) => {
  const r = s.api({ action, data });
  if (!r.success) throw new Error(r.code + ' ' + r.message);
  return r.data;
};
const bagian = (s, kode) => publik(s).bagian.find((b) => b.kode === kode);
const berkasFoto = (s, fotoId) => {
  const lembar = s.ctx.SpreadsheetApp.openById(s.properti.get('SPREADSHEET_ID')).getSheetByName('Foto');
  const isi = lembar.getRange(1, 1, lembar.getLastRow(), lembar.getLastColumn()).getValues();
  const k = (n) => isi[0].indexOf(n);
  const r = isi.find((x) => x[k('id')] === fotoId);
  return { baris: Object.fromEntries(isi[0].map((n, i) => [n, r[i]])), berkas: s.berkas.get(r[k('berkas_id')]) };
};

test('isi awal berasal dari blueprint; yang belum disahkan atau kosong tidak tampil', () => {
  const s = buatServer();
  const isi = publik(s).bagian;
  assert.deepEqual(isi.map((b) => b.kode), ['beranda', 'visimisi']);
  assert.equal(isi[0].judul, 'Mutqin dalam Hafalan, Santun dalam Akhlak, Kokoh dalam Ilmu');
  assert.match(isi[1].isi, /^Mencetak generasi penghafal Al-Qur'an/);
  assert.equal(isi[1].item.length, 4);
  const data = s.harus(s.admin(), 'situsData');
  assert.equal(data.kelola, true);
  assert.equal(data.bagian.length, 10);
  assert.equal(data.bagian.find((b) => b.bagian === 'kurikulum').tampil, false);
  assert.equal(data.butir.filter((b) => b.bagian === 'kurikulum').length, 4);
  // Setup ulang tidak menggandakan isi.
  s.ctx.setupPutra();
  assert.equal(s.harus(s.admin(), 'situsData').butir.length, data.butir.length);
});

test('saklar Tampilkan, urutan, dan bagian kosong', () => {
  const s = buatServer();
  const a = s.admin();
  s.harus(a, 'bagianSimpan', { bagian: 'kurikulum', judul: 'Kurikulum', tampil: true });
  let k = bagian(s, 'kurikulum');
  assert.equal(k.item.length, 4);
  const data = s.harus(a, 'situsData');
  const butir = data.butir.filter((b) => b.bagian === 'kurikulum');
  s.harus(a, 'butirSimpan', { id: butir[0].id, judul: butir[0].judul, label: butir[0].label, tampil: false });
  assert.equal(bagian(s, 'kurikulum').item.length, 3);
  s.harus(a, 'butirSimpan', { bagian: 'kurikulum', jenis: 'jadwal', judul: '04.30 - 05.30', isi: 'Halaqah subuh', label: 'Musyrif', tampil: true });
  assert.equal(bagian(s, 'kurikulum').jadwal[0].isi, 'Halaqah subuh');
  s.harus(a, 'butirUrut', { id: butir[2].id, arah: 'naik' });
  assert.deepEqual(bagian(s, 'kurikulum').item.map((x) => x.id), [butir[2].id, butir[1].id, butir[3].id]);

  // Bagian dengan saklar hidup tetapi kosong tidak tampil.
  s.harus(a, 'bagianSimpan', { bagian: 'galeri', judul: 'Galeri', tampil: true });
  assert.equal(bagian(s, 'galeri'), undefined);
  assert.deepEqual(publik(s).bagian.map((b) => b.kode), ['beranda', 'visimisi', 'kurikulum']);
  s.harus(a, 'bagianUrut', { bagian: 'kurikulum', arah: 'naik' });
  assert.deepEqual(publik(s).bagian.map((b) => b.kode), ['beranda', 'kurikulum', 'visimisi']);
  assert.equal(s.panggil(a, 'bagianUrut', { bagian: 'beranda', arah: 'turun' }).success, false);
  s.harus(a, 'butirHapus', { id: butir[2].id });
  assert.equal(bagian(s, 'kurikulum').item.length, 2);
});

test('isian divalidasi: tautan hanya https, WhatsApp panitia dinormalkan, teks rumus dinetralkan', () => {
  const s = buatServer();
  const a = s.admin();
  const salah = s.panggil(a, 'butirSimpan', { bagian: 'sosmed', judul: 'Instagram', tautan: 'javascript:alert(1)', tampil: true });
  assert.equal(salah.success, false);
  assert.equal(salah.isian, 'tautan');
  assert.equal(s.panggil(a, 'butirSimpan', { bagian: 'sosmed', judul: 'Instagram', tampil: true }).success, false);
  assert.equal(s.panggil(a, 'bagianSimpan', { bagian: 'kontak', judul: 'Kontak', tautan: 'http://peta.contoh', tampil: true }).success, false);
  assert.equal(s.panggil(a, 'butirSimpan', { bagian: 'struktur', judul: 'x' }).success, false);
  s.harus(a, 'bagianSimpan', { bagian: 'pendaftaran', judul: '=HYPERLINK("x")', tautan: '0812-3456-7890', tampil: true });
  const p = bagian(s, 'pendaftaran');
  assert.equal(p.tautan, '081234567890');
  assert.equal(p.judul, '=HYPERLINK("x")');
});

test('struktur: bagan utuh, tidak melingkar, yang punya bawahan tidak bisa disembunyikan', () => {
  const s = buatServer();
  const a = s.admin();
  const d = dataContoh(s);
  const simpan = (isi) => s.panggil(a, 'pengurusSimpan', Object.assign({ tampil: true }, isi));
  const mudir = simpan({ nama: 'Mudir Contoh', jabatan: 'Mudir' }).data.id;
  const kabid = simpan({ nama: 'Salman Farisi', jabatan: 'Kabid Akademik', atasan_id: mudir, pegawai_id: d.tahfizh }).data.id;
  const lain = simpan({ nama: 'Anas Malik', jabatan: 'Kabid Kesantrian', atasan_id: mudir }).data.id;
  // Bagian masih disembunyikan: tidak bocor ke publik.
  assert.equal(bagian(s, 'struktur'), undefined);
  s.harus(a, 'bagianSimpan', { bagian: 'struktur', judul: 'Struktur', tampil: true });
  let p = bagian(s, 'struktur').pengurus;
  assert.equal(p.length, 3);
  assert.deepEqual(Object.keys(p[0]).sort(), ['atasan_id', 'foto', 'id', 'jabatan', 'nama']);

  let r = simpan({ id: mudir, nama: 'Mudir Contoh', jabatan: 'Mudir', tampil: false });
  assert.equal(r.success, false);
  assert.match(r.message, /2 bawahan/);
  assert.equal(s.panggil(a, 'pengurusHapus', { id: mudir }).success, false);
  r = simpan({ id: mudir, nama: 'Mudir Contoh', jabatan: 'Mudir', atasan_id: kabid });
  assert.match(r.message, /bawahannya/);
  assert.equal(simpan({ id: kabid, nama: 'Salman', jabatan: 'Kabid', atasan_id: kabid }).success, false);

  s.harus(a, 'pengurusUrut', { id: lain, arah: 'naik' });
  assert.deepEqual(bagian(s, 'struktur').pengurus.filter((x) => x.atasan_id === mudir).map((x) => x.id), [lain, kabid]);
  s.harus(a, 'pengurusSimpan', { id: lain, nama: 'Anas Malik', jabatan: 'Kabid Kesantrian', atasan_id: mudir, tampil: false });
  assert.equal(bagian(s, 'struktur').pengurus.length, 2);
  r = simpan({ nama: 'Staf', jabatan: 'Staf', atasan_id: lain });
  assert.match(r.message, /disembunyikan/);
  s.harus(a, 'pengurusHapus', { id: kabid });
  assert.equal(bagian(s, 'struktur').pengurus.length, 1);
});

test('alumni tampil hanya bila setuju', () => {
  const s = buatServer();
  const a = s.admin();
  s.harus(a, 'bagianSimpan', { bagian: 'alumni', judul: 'Alumni', tampil: true });
  const id = s.harus(a, 'alumniSimpan', { nama: 'Alumni Satu', angkatan: '2024', capaian: '30 juz', izin_tampil: false }).id;
  assert.equal(bagian(s, 'alumni'), undefined);
  assert.ok(!JSON.stringify(publik(s)).includes('Alumni Satu'));
  s.harus(a, 'alumniSimpan', { id, nama: 'Alumni Satu', angkatan: '2024', capaian: '30 juz', izin_tampil: true });
  assert.equal(bagian(s, 'alumni').alumni[0].nama, 'Alumni Satu');
  s.harus(a, 'alumniHapus', { id });
  assert.equal(bagian(s, 'alumni'), undefined);
});

test('gambar publik: wajib izin, dibagikan hanya selama tampil, yang diganti boleh diarsipkan', () => {
  const s = buatServer();
  const a = s.admin();
  const foto = jpeg(1280, 720);
  assert.equal(s.panggil(a, 'situsGambar', { bagian: 'beranda', foto }).isian, 'izin');
  assert.equal(s.panggil(a, 'situsGambar', { bagian: 'visimisi', foto, izin: true }).success, false);
  assert.equal(s.panggil(a, 'situsGambar', { bagian: 'beranda', foto: jpeg(1600, 900), izin: true }).success, false);
  const satu = s.harus(a, 'situsGambar', { bagian: 'beranda', foto, izin: true }).fotoId;
  let b = berkasFoto(s, satu);
  assert.equal(b.berkas.akses, 'ANYONE_WITH_LINK');
  assert.equal(b.berkas.induk, s.properti.get('FOLDER_PUBLIK_ID'));
  assert.equal(bagian(s, 'beranda').gambar.url, 'https://drive.google.com/thumbnail?id=' + b.berkas.id + '&sz=w1280');
  assert.match(publik(s, 'gambarPublik', { ids: [satu] }).foto[satu], /^data:image\/jpeg;base64,/);

  // Disembunyikan: dikembalikan menjadi pribadi dan tidak bisa diambil publik.
  s.harus(a, 'bagianSimpan', { bagian: 'beranda', judul: 'Motto', tampil: false });
  assert.equal(berkasFoto(s, satu).berkas.akses, 'PRIVATE');
  assert.deepEqual(publik(s, 'gambarPublik', { ids: [satu] }).foto, {});
  // Admin tetap bisa melihat pratinjaunya.
  assert.ok(s.harus(a, 'fotoAmbil', { daftar: [satu], besar: true }).foto[satu]);
  s.harus(a, 'bagianSimpan', { bagian: 'beranda', judul: 'Motto', tampil: true });
  assert.equal(berkasFoto(s, satu).berkas.akses, 'ANYONE_WITH_LINK');

  const dua = s.harus(a, 'situsGambar', { bagian: 'beranda', foto: jpeg(800, 600), izin: true }).fotoId;
  b = berkasFoto(s, satu);
  assert.equal(b.berkas.akses, 'PRIVATE');
  assert.ok(b.baris.dihapus_pada);
  assert.equal(bagian(s, 'beranda').gambar.id, dua);
  s.harus(a, 'situsGambar', { bagian: 'beranda', hapus: true });
  assert.equal(bagian(s, 'beranda').gambar, undefined);
  assert.equal(berkasFoto(s, dua).berkas.akses, 'PRIVATE');
});

test('foto pengurus persegi dan foto profil santri tidak pernah ikut publik', () => {
  const s = buatServer();
  const a = s.admin();
  const d = dataContoh(s);
  const profil = s.harus(a, 'fotoSimpan', { jenis: 'santri', id: d.ahmad, foto: jpeg(600, 800), kecil: jpeg(96, 128) }).fotoId;
  assert.deepEqual(publik(s, 'gambarPublik', { ids: [profil] }).foto, {});
  const id = s.harus(a, 'pengurusSimpan', { nama: 'Mudir', jabatan: 'Mudir', tampil: true }).id;
  assert.equal(s.panggil(a, 'situsGambar', { pengurus_id: id, foto: jpeg(600, 800), izin: true }).success, false);
  const f = s.harus(a, 'situsGambar', { pengurus_id: id, foto: jpeg(480, 480), izin: true }).fotoId;
  assert.notEqual(berkasFoto(s, f).berkas.akses, 'ANYONE_WITH_LINK');
  s.harus(a, 'bagianSimpan', { bagian: 'struktur', judul: 'Struktur', tampil: true });
  assert.equal(berkasFoto(s, f).berkas.akses, 'ANYONE_WITH_LINK');
  assert.equal(bagian(s, 'struktur').pengurus[0].foto.id, f);
  assert.notEqual(berkasFoto(s, profil).berkas.akses, 'ANYONE_WITH_LINK');
  s.harus(a, 'pengurusHapus', { id });
  assert.equal(berkasFoto(s, f).berkas.akses, 'PRIVATE');
});

test('bila Drive menolak berbagi, simpan tetap berhasil dan cadangan lewat API tersedia', () => {
  const s = buatServer();
  s.drive.gagalBagikan = true;
  const f = s.harus(s.admin(), 'situsGambar', { bagian: 'beranda', foto: jpeg(640, 360), izin: true }).fotoId;
  assert.ok(publik(s, 'gambarPublik', { ids: [f] }).foto[f]);
});

test('identitas: ikon dan favicon langsung terbaca publik setelah disimpan, dan bisa dikembalikan', () => {
  const s = buatServer();
  const a = s.admin();
  assert.equal(publik(s, 'konfigPublik').ikon_url, '');
  s.harus(a, 'identitasSimpan', { nama_pondok: 'Pondok Uji', ikon_url: PNG, favicon_url: PNG });
  let k = publik(s, 'konfigPublik');
  assert.deepEqual([k.nama_pondok, k.ikon_url, k.favicon_url], ['Pondok Uji', PNG, PNG]);
  s.harus(a, 'identitasSimpan', { nama_pondok: 'Pondok Uji', favicon_url: '' });
  k = publik(s, 'konfigPublik');
  assert.deepEqual([k.ikon_url, k.favicon_url], [PNG, '']);
  for (const buruk of ['data:image/svg+xml;base64,PHN2Zz4=', 'https://contoh.invalid/x.png', 'data:image/png;base64,' + Buffer.from('bukan png sama sekali').toString('base64'), PNG + 'A'.repeat(46000)]) {
    assert.equal(s.panggil(a, 'identitasSimpan', { nama_pondok: 'x', ikon_url: buruk }).success, false, buruk.slice(0, 30));
  }
  assert.equal(s.panggil(a, 'identitasSimpan', { nama_pondok: '' }).success, false);
});

test('hanya Admin unit putra yang mengelola; publik tidak bisa menulis', () => {
  const s = buatServer();
  const d = dataContoh(s);
  const wali = s.aktifkan(d.akunHasan);
  const musyrif = s.aktifkan(d.akun_musyrif);
  const tulis = ['identitasSimpan', 'bagianSimpan', 'bagianUrut', 'butirSimpan', 'butirUrut', 'butirHapus', 'pengurusSimpan', 'pengurusUrut', 'pengurusHapus', 'alumniSimpan', 'alumniHapus', 'situsGambar'];
  for (const t of [wali, musyrif, '']) {
    for (const action of ['situsData', ...tulis]) {
      const r = s.api({ token: t, action, data: { bagian: 'beranda', judul: 'x' }, reqId: reqId() });
      assert.ok(['DITOLAK', 'AUTH'].includes(r.code), action + ' ' + r.code);
    }
  }
  const p = buatServer('Putri');
  const a = p.admin();
  assert.equal(p.harus(a, 'situsData').kelola, false);
  for (const action of tulis) {
    const r = p.panggil(a, action, { bagian: 'beranda', judul: 'x', nama_pondok: 'x', nama: 'x', jabatan: 'x' });
    assert.equal(r.code, 'DITOLAK', action + ' ' + r.message);
  }
  assert.deepEqual(publik(p).bagian, []);
});

test('server putri menyalin nama pondok dari unit putra untuk pesan WhatsApp', () => {
  const s = buatServer('Putri');
  const nama = () => publik(s, 'konfigPublik').nama_pondok;
  const bawaan = nama();
  const URL_PUTRA = 'https://script.google.com/macros/s/AKfycbContoh_123-abc/exec';
  const panggilanPutra = () => s.wa.permintaan.filter((p) => p.url === URL_PUTRA).length;
  let balasan = { success: true, data: { unit: 'putra', nama_pondok: 'LPTQ Nama Baru' } };
  s.wa.balas = (url) => (url === URL_PUTRA ? balasan : null);

  // Tanpa alamat, atau alamat selain Apps Script, tidak ada permintaan keluar.
  s.ctx.tugasLimaMenit();
  s.properti.set('URL_SERVER_PUTRA', 'https://contoh.test/exec');
  s.ctx.tugasLimaMenit();
  assert.equal(s.wa.permintaan.length, 0);
  assert.equal(nama(), bawaan);

  s.properti.set('URL_SERVER_PUTRA', URL_PUTRA);
  s.ctx.tugasLimaMenit();
  assert.equal(nama(), 'LPTQ Nama Baru');
  assert.equal(s.ctx.namaPondok_(), 'LPTQ Nama Baru');
  assert.equal(s.wa.permintaan.find((p) => p.url === URL_PUTRA).dalamKunci, false);

  // Paling sering sejam sekali.
  s.ctx.tugasLimaMenit();
  assert.equal(panggilanPutra(), 1);

  // Server putra terputus atau balasannya bukan dari unit putra: nama terakhir tetap dipakai.
  for (const buruk of ['putus', { success: true, data: { unit: 'putri', nama_pondok: 'Salah' } }, { success: false }]) {
    balasan = buruk;
    s.properti.delete('NAMA_PONDOK_DIPERIKSA');
    s.ctx.tugasLimaMenit();
    assert.equal(s.ctx.namaPondok_(), 'LPTQ Nama Baru');
  }
  assert.equal(panggilanPutra(), 4);

  // Dijalankan manual dari editor: tidak menunggu sejam.
  balasan = { success: true, data: { unit: 'putra', nama_pondok: 'LPTQ Nama Terbaru' } };
  s.ctx.samakanNamaPondok();
  assert.equal(nama(), 'LPTQ Nama Terbaru');
});

test('server putra tidak menyalin nama dari mana pun', () => {
  const s = buatServer();
  s.properti.set('URL_SERVER_PUTRA', 'https://script.google.com/macros/s/AKfycbContoh/exec');
  s.ctx.tugasLimaMenit();
  s.ctx.samakanNamaPondok();
  assert.equal(s.wa.permintaan.length, 0);
});
