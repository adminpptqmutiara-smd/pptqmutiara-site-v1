'use strict';
/** Uji server tahap 6: jenis tagihan, tagihan satuan dan massal, pembayaran, bukti, wali, WhatsApp, dan pengingat. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { buatServer, dataContoh, jpeg, reqId } = require('./lib/bantu');

const JAM = 3600 * 1000;
const HARI = 24 * JAM;
const tgl = (selisih = 0) => new Date(Date.now() + 7 * JAM + selisih * HARI).toISOString().slice(0, 10);
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const panjang = (t) => `${Number(t.slice(8))} ${BULAN[Number(t.slice(5, 7)) - 1]} ${t.slice(0, 4)}`;
const biasa = (x) => JSON.parse(JSON.stringify(x));
const TOKEN = 'token-rahasia-fonnte-123';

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

function siapkan(opsi = {}) {
  const s = buatServer();
  const d = dataContoh(s);
  const a = s.admin();
  d.spp = s.harus(a, 'jenisTagihanSimpan', { nama: 'SPP', nominal: 500000, periode: 'Bulanan' }).id;
  d.buku = s.harus(a, 'jenisTagihanSimpan', { nama: 'Uang Buku', nominal: 250000, periode: 'Sekali' }).id;
  const t = {
    admin: a,
    tahfizh: s.aktifkan(d.akun_tahfizh),
    musyrif: s.aktifkan(d.akun_musyrif),
    hasan: s.aktifkan(d.akunHasan),
    imam: s.aktifkan(d.akunImam)
  };
  let menit = 10 * 60;
  s.ctx.menitSekarang_ = () => menit;
  const nyalakanWa = (isi = {}) => s.harus(t.admin, 'waSimpan', Object.assign({ token: TOKEN, aktif: true, otp: true, info: false }, isi));
  if (opsi.wa !== false) nyalakanWa();
  const isian = (lain = {}) => Object.assign({
    jenisId: d.spp, periode: '2026-12', jatuhTempo: tgl(10), nominal: 500000, daftar: [{ santriId: d.ahmad }]
  }, lain);
  const buat = (lain) => s.harus(t.admin, 'tagihanBuat', isian(lain)).ids[0];
  const bayar = (tagihanId, jumlah, lain = {}) => s.harus(t.admin, 'pembayaranSimpan', Object.assign({ tagihanId, jumlah, tanggal: tgl(), cara: 'Tunai' }, lain));
  const sheet = (nama) => biasa(s.jalankan(`dbReset_(); dbSemua_('${nama}', { termasukDihapus: true })`));
  const log = (jenis) => sheet('LogWA').filter((x) => x.jenis.startsWith('tagihan_') && (!jenis || x.jenis === jenis));
  const kiriman = () => s.wa.permintaan.filter((p) => p.url.endsWith('/send'));
  const antrean = () => s.ctx.tugasLimaMenit();
  const detail = (id) => s.harus(t.admin, 'tagihanDetail', { id });
  /** Majukan jam server, lalu masuk lagi karena sesi 12 jam sudah habis. */
  const lompat = (ms) => {
    majukanJam(s, ms);
    t.admin = s.masuk('admin', 'admin-rahasia').data.token;
  };
  return { s, d, t, a, isian, buat, bayar, sheet, log, kiriman, antrean, detail, nyalakanWa, lompat, jam: (j) => { menit = j * 60; } };
}

const ditolak = (r, kode = 'DITOLAK') => { assert.equal(r.success, false, JSON.stringify(r.data)); assert.equal(r.code, kode, r.message); };
const salahIsian = (r, isian) => { ditolak(r, 'TIDAK_VALID'); assert.equal(r.isian, isian, r.message); };

test('hanya Admin yang menyentuh data keuangan; wali hanya membaca miliknya', () => {
  const u = siapkan();
  const { s, d, t, isian } = u;
  const id = u.buat();
  const p = u.bayar(id, 100000).id;
  const admin = ['keuanganData', 'tagihanDetail', 'jenisTagihanSimpan', 'jenisTagihanSembunyikan', 'tagihanBuat', 'tagihanUbah',
    'tagihanSembunyikan', 'pembayaranSimpan', 'pembayaranBatal', 'pembayaranBukti', 'bayarAtur', 'bayarSimpan'];
  for (const aksi of admin) {
    for (const siapa of ['tahfizh', 'musyrif', 'hasan']) {
      ditolak(s.panggil(t[siapa], aksi, Object.assign({ id, tagihanId: id }, isian())));
    }
    ditolak(s.panggil('', aksi, { id: p }), 'AUTH');
  }
  for (const siapa of ['admin', 'tahfizh', 'musyrif']) ditolak(s.panggil(t[siapa], 'tagihanWali', {}));
  assert.equal(u.sheet('Tagihan').length, 1);
  assert.equal(u.sheet('Pembayaran').length, 1);
});

test('jenis tagihan: nama unik, nominal sah, periode terkunci setelah dipakai, tidak bisa disembunyikan bila dipakai', () => {
  const u = siapkan();
  const { s, d, a } = u;
  salahIsian(s.panggil(a, 'jenisTagihanSimpan', { nama: 'spp', nominal: 1000, periode: 'Bulanan' }), 'nama');
  salahIsian(s.panggil(a, 'jenisTagihanSimpan', { nama: 'Seragam', nominal: 0, periode: 'Sekali' }), 'nominal');
  salahIsian(s.panggil(a, 'jenisTagihanSimpan', { nama: 'Seragam', nominal: '12,5', periode: 'Sekali' }), 'nominal');
  salahIsian(s.panggil(a, 'jenisTagihanSimpan', { nama: 'Seragam', nominal: -1, periode: 'Sekali' }), 'nominal');
  salahIsian(s.panggil(a, 'jenisTagihanSimpan', { nama: 'Seragam', nominal: 1000, periode: 'Mingguan' }), 'periode');
  u.buat();
  salahIsian(s.panggil(a, 'jenisTagihanSimpan', { id: d.spp, nama: 'SPP', nominal: 600000, periode: 'Sekali' }), 'periode');
  s.harus(a, 'jenisTagihanSimpan', { id: d.spp, nama: 'SPP Bulanan', nominal: 600000, periode: 'Bulanan' });
  // Nominal baku baru tidak mengubah tagihan yang sudah terbit.
  assert.equal(s.harus(a, 'keuanganData').tagihan[0].nominal, 500000);
  ditolak(s.panggil(a, 'jenisTagihanSembunyikan', { id: d.spp }), 'DIPAKAI');
  s.harus(a, 'jenisTagihanSembunyikan', { id: d.buku });
  const data = s.harus(a, 'keuanganData');
  assert.deepEqual(data.jenis.map((j) => [j.nama, j.dipakai]), [['SPP Bulanan', 1]]);
  assert.equal(data.namaJenis[d.buku], 'Uang Buku');
  salahIsian(s.panggil(a, 'tagihanBuat', u.isian({ jenisId: d.buku, periode: '2026' })), 'jenisId');
});

test('tagihan satuan: status Belum Lunas, potongan, dan pesan WhatsApp pertama', () => {
  const u = siapkan();
  const { s, d, a } = u;
  s.harus(a, 'bayarSimpan', { bank: 'BSI', rekening: '123 456 789', nama: 'Yayasan MSM', petunjuk: 'Tulis nama santri di berita transfer.' });
  const r = s.harus(a, 'tagihanBuat', u.isian({ daftar: [{ santriId: d.ahmad, potongan: 50000, keterangan: 'Beasiswa' }] }));
  assert.equal(r.dibuat, 1);
  assert.deepEqual(r.dilewati, []);
  assert.equal(r.wa.antre, 1);
  const data = s.harus(a, 'keuanganData');
  const x = data.tagihan[0];
  assert.equal(x.status, 'Belum Lunas');
  assert.deepEqual([x.nominal, x.potongan, x.dibayar, x.periode, x.keterangan], [500000, 50000, 0, '2026-12', 'Beasiswa']);
  assert.equal(data.santri.find((y) => y.id === d.ahmad).wali, 'Hasan Basri');
  assert.equal(u.kiriman().length, 0, 'pesan menunggu antrean, tidak dikirim saat membuat');
  u.antrean();
  assert.equal(u.kiriman().length, 1);
  const p = u.kiriman()[0].isi;
  assert.equal(p.target, '081200000001');
  for (const potongan of ['Hasan Basri', 'Ahmad Fauzi', 'Tagihan: SPP', 'Periode: Desember 2026', 'Rp450.000', 'sudah dipotong Rp50.000',
    'Jatuh tempo: ' + panjang(tgl(10)), 'Transfer ke BSI 123 456 789 a.n. Yayasan MSM.', 'Tulis nama santri']) {
    assert.ok(p.message.includes(potongan), potongan + ' tidak ada di pesan:\n' + p.message);
  }
  assert.ok(!/https?:\/\/|password|Password/.test(p.message));
  assert.equal(u.log('tagihan_baru')[0].status, 'Terkirim');
  const rincian = u.detail(x.id);
  assert.equal(rincian.wali[0].noWa, '081200000001');
  assert.deepEqual(rincian.pesan.map((m) => [m.jenis, m.status]), [['baru', 'Terkirim'], ['sebelum', 'Terjadwal'], ['hari', 'Terjadwal'], ['sesudah', 'Terjadwal'], ['lunas', 'Menunggu Lunas']]);
  assert.deepEqual(rincian.pesan.slice(1, 4).map((m) => m.tanggal), [tgl(7), tgl(10), tgl(17)]);
});

test('tagihan ganda ditolak: satuan, periode bebas, massal, dan percobaan ulang', () => {
  const u = siapkan();
  const { s, d, a } = u;
  const kunci = reqId();
  const pertama = s.harus(a, 'tagihanBuat', u.isian(), { reqId: kunci });
  const ulang = s.harus(a, 'tagihanBuat', u.isian(), { reqId: kunci });
  assert.deepEqual(ulang.ids, pertama.ids);
  assert.equal(u.sheet('Tagihan').length, 1);
  assert.equal(u.log().length, 1);

  const ganda = s.panggil(a, 'tagihanBuat', u.isian({ jatuhTempo: tgl(20), nominal: 100000 }));
  ditolak(ganda, 'SUDAH_ADA');
  assert.match(ganda.message, /Ahmad Fauzi sudah punya tagihan SPP Desember 2026/);
  // Jenis atau periode lain boleh.
  s.harus(a, 'tagihanBuat', u.isian({ periode: '2027-01' }));
  s.harus(a, 'tagihanBuat', u.isian({ jenisId: d.buku, periode: 'Tahun Ajaran 2026/2027' }));
  ditolak(s.panggil(a, 'tagihanBuat', u.isian({ jenisId: d.buku, periode: '  tahun  ajaran 2026/2027 ' })), 'SUDAH_ADA');

  // Massal: yang sudah punya dilewati dan disebut namanya.
  const massal = s.harus(a, 'tagihanBuat', u.isian({ daftar: [d.ahmad, d.bilal, d.chairul, d.daud].map((santriId) => ({ santriId })) }));
  assert.equal(massal.dibuat, 3);
  assert.deepEqual(massal.dilewati, ['Ahmad Fauzi']);
  const semua = s.panggil(a, 'tagihanBuat', u.isian({ daftar: [d.ahmad, d.bilal].map((santriId) => ({ santriId })) }));
  ditolak(semua, 'SUDAH_ADA');
  assert.match(semua.message, /Semua santri terpilih sudah punya/);
  const kembar = u.sheet('Tagihan').map((x) => [x.santri_id, x.jenis_id, x.periode.toLowerCase()].join('|'));
  assert.equal(new Set(kembar).size, kembar.length);
  assert.equal(kembar.length, 6);
});

test('isian tagihan diperiksa di server dan tidak ada yang tersimpan separuh', () => {
  const u = siapkan();
  const { s, d, a, isian } = u;
  const coba = (lain, kolom) => salahIsian(s.panggil(a, 'tagihanBuat', isian(lain)), kolom);
  coba({ jenisId: 'tidakada' }, 'jenisId');
  coba({ periode: '' }, 'periode');
  coba({ periode: '2026-13' }, 'periode');
  coba({ periode: 'Desember' }, 'periode');
  coba({ jatuhTempo: '' }, 'jatuhTempo');
  coba({ jatuhTempo: '2026-02-30' }, 'jatuhTempo');
  coba({ jatuhTempo: tgl(500) }, 'jatuhTempo');
  coba({ nominal: 0 }, 'nominal');
  coba({ nominal: 2000000000 }, 'nominal');
  coba({ daftar: [] }, 'daftar');
  coba({ daftar: [{ santriId: d.ahmad }, { santriId: d.ahmad }] }, 'daftar');
  coba({ daftar: [{ santriId: d.ahmad }, { santriId: 'tidakada' }] }, 'daftar');
  coba({ daftar: [{ santriId: d.ahmad }, { santriId: d.bilal, potongan: 500000 }] }, 'potongan');
  coba({ daftar: [{ santriId: d.ahmad, potongan: 'abc' }] }, 'potongan');
  const induk = s.harus(a, 'induk').santri.find((x) => x.id === d.daud);
  s.harus(a, 'santriSimpan', Object.assign({}, induk, { status: 'Lulus', wali_id: induk.wali_id }));
  coba({ daftar: [{ santriId: d.ahmad }, { santriId: d.daud }] }, 'daftar');
  assert.equal(u.sheet('Tagihan').length, 0);
  assert.equal(u.log().length, 0);
});

test('pembayaran sebagian lalu lunas; tidak boleh berlebih; konfirmasi lunas terkirim', () => {
  const u = siapkan();
  const { s, a } = u;
  const id = u.buat();
  u.antrean();
  const coba = (lain, kolom) => salahIsian(s.panggil(a, 'pembayaranSimpan', Object.assign({ tagihanId: id, jumlah: 1000, tanggal: tgl(), cara: 'Tunai' }, lain)), kolom);
  coba({ jumlah: 500001 }, 'jumlah');
  coba({ jumlah: 0 }, 'jumlah');
  coba({ tanggal: tgl(1) }, 'tanggal');
  coba({ tanggal: '' }, 'tanggal');
  coba({ cara: 'QRIS' }, 'cara');
  const satu = u.bayar(id, 200000, { catatan: 'Cicilan 1' });
  assert.deepEqual([satu.status, satu.sisa, satu.wa], ['Sebagian', 300000, '']);
  coba({ jumlah: 300001 }, 'jumlah');
  const dua = u.bayar(id, 300000, { cara: 'Transfer' });
  assert.deepEqual([dua.status, dua.sisa, dua.wa], ['Lunas', 0, 'antre']);
  ditolak(s.panggil(a, 'pembayaranSimpan', { tagihanId: id, jumlah: 1, tanggal: tgl(), cara: 'Tunai' }), 'SUDAH_LUNAS');
  u.antrean();
  const pesan = u.kiriman().at(-1).isi.message;
  assert.ok(pesan.includes('sudah lunas'));
  assert.ok(pesan.includes('Total dibayar: Rp500.000'));
  assert.equal(u.kiriman().length, 2);
  const x = u.detail(id);
  assert.equal(x.tagihan.kali, 2);
  assert.equal(x.tagihan.tanpaBukti, 2);
  assert.deepEqual(x.pembayaran.map((p) => [p.jumlah, p.cara, p.penulis]).sort(), [[200000, 'Tunai', 'Admin Pondok'], [300000, 'Transfer', 'Admin Pondok']]);
  assert.deepEqual(x.pesan.map((m) => m.status), ['Terkirim', 'Tidak Perlu', 'Tidak Perlu', 'Tidak Perlu', 'Terkirim']);
});

test('koreksi dan pembatalan pembayaran wajib beralasan, status dihitung ulang, jejak tercatat', () => {
  const u = siapkan();
  const { s, a } = u;
  const id = u.buat();
  const p = u.bayar(id, 500000).id;
  // Konfirmasi lunas masih antre; tagihan baru sudah dibatalkan karena lunas.
  assert.deepEqual(u.log().map((x) => [x.jenis, x.status]), [['tagihan_baru', 'Gagal'], ['tagihan_lunas', 'Antre']]);
  salahIsian(s.panggil(a, 'pembayaranSimpan', { id: p, jumlah: 400000, tanggal: tgl(), cara: 'Tunai' }), 'alasan');
  salahIsian(s.panggil(a, 'pembayaranBatal', { id: p, alasan: 'ab' }), 'alasan');
  const koreksi = s.harus(a, 'pembayaranSimpan', { id: p, jumlah: 400000, tanggal: tgl(-1), cara: 'Transfer', alasan: 'Salah ketik nominal' });
  assert.deepEqual([koreksi.status, koreksi.sisa], ['Sebagian', 100000]);
  assert.equal(u.log('tagihan_lunas')[0].status, 'Gagal');
  assert.match(u.log('tagihan_lunas')[0].keterangan, /belum lunas lagi/);
  u.antrean();
  assert.equal(u.kiriman().length, 0);

  const batal = s.harus(a, 'pembayaranBatal', { id: p, alasan: 'Uang dikembalikan' });
  assert.deepEqual([batal.status, batal.sisa], ['Belum Lunas', 500000]);
  assert.equal(u.detail(id).pembayaran.length, 0);
  assert.equal(u.sheet('Pembayaran').length, 1, 'pembayaran batal disembunyikan, bukan dihapus');
  ditolak(s.panggil(a, 'pembayaranBatal', { id: p, alasan: 'Sekali lagi' }), 'TIDAK_ADA');
  const audit = u.sheet('LogAudit').map((x) => [x.aksi, x.alasan]);
  assert.ok(audit.some(([aksi, al]) => aksi === 'koreksi_pembayaran' && al.includes('Salah ketik nominal') && al.includes('Rp500.000')));
  assert.ok(audit.some(([aksi, al]) => aksi === 'batal_pembayaran' && al.includes('Uang dikembalikan')));
});

test('ubah dan sembunyikan tagihan: alasan wajib, total tidak di bawah yang dibayar, yang berpembayaran tidak bisa disembunyikan', () => {
  const u = siapkan();
  const { s, a } = u;
  const id = u.buat();
  const ubah = (lain) => Object.assign({ id, nominal: 500000, potongan: 0, jatuhTempo: tgl(10), alasan: 'Keringanan biaya' }, lain);
  salahIsian(s.panggil(a, 'tagihanUbah', ubah({ alasan: '' })), 'alasan');
  const p = u.bayar(id, 300000).id;
  salahIsian(s.panggil(a, 'tagihanUbah', ubah({ potongan: 250000 })), 'nominal');
  salahIsian(s.panggil(a, 'tagihanUbah', ubah({ potongan: 500000 })), 'potongan');
  ditolak(s.panggil(a, 'tagihanSembunyikan', { id, alasan: 'Salah santri' }), 'DIPAKAI');
  // Potongan yang membuat total sama dengan yang dibayar = lunas, konfirmasi dikirim.
  const r = s.harus(a, 'tagihanUbah', ubah({ potongan: 200000, keterangan: 'Anak kedua' }));
  assert.deepEqual([r.status, r.sisa, r.wa], ['Lunas', 0, 'antre']);
  const naik = s.harus(a, 'tagihanUbah', ubah({}));
  assert.deepEqual([naik.status, naik.sisa], ['Sebagian', 200000]);
  assert.equal(u.log('tagihan_lunas')[0].status, 'Gagal');
  s.harus(a, 'pembayaranBatal', { id: p, alasan: 'Salah tagihan' });
  salahIsian(s.panggil(a, 'tagihanSembunyikan', { id }), 'alasan');
  u.buat({ periode: '2027-02' });
  s.harus(a, 'tagihanSembunyikan', { id, alasan: 'Salah santri' });
  assert.equal(s.harus(a, 'keuanganData').tagihan.length, 1);
  assert.ok(u.log().filter((x) => x.ref_id.startsWith(id)).every((x) => x.status === 'Gagal'));
  ditolak(s.panggil(a, 'tagihanDetail', { id }), 'TIDAK_ADA');
  // Setelah disembunyikan, tagihan yang sama boleh dibuat ulang.
  u.buat();
  assert.equal(s.harus(a, 'keuanganData').tagihan.length, 2);
});

test('pengingat H-3, H, dan H+7 masing-masing sekali, hanya pada jam kirim', () => {
  const u = siapkan();
  const { s } = u;
  u.buat({ jatuhTempo: tgl(4) });
  u.antrean();
  assert.equal(u.log('tagihan_pengingat').length, 0, 'hari pembuatan tidak ada pengingat');

  u.lompat(HARI); // H-3
  u.jam(6);
  u.antrean();
  assert.equal(u.log('tagihan_pengingat').length, 0, 'sebelum jam 07.00 belum dibuat');
  u.jam(7);
  u.antrean();
  u.antrean();
  assert.equal(u.log('tagihan_pengingat').length, 1);
  assert.equal(u.log('tagihan_pengingat')[0].status, 'Terkirim');
  assert.ok(u.kiriman().at(-1).isi.message.includes('(3 hari lagi)'));
  assert.ok(u.kiriman().at(-1).isi.message.startsWith("Assalamu'alaikum, Hasan Basri."));

  u.lompat(2 * HARI);
  u.antrean();
  assert.equal(u.log('tagihan_pengingat').length, 1, 'H-2 tidak ada pengingat');
  u.lompat(4 * HARI); // H
  u.antrean();
  assert.ok(u.kiriman().at(-1).isi.message.includes('(hari ini)'));
  u.lompat(11 * HARI); // H+7
  u.antrean();
  u.antrean();
  assert.ok(u.kiriman().at(-1).isi.message.includes('(terlewat 7 hari)'));
  assert.equal(u.log('tagihan_pengingat').length, 3);
  u.lompat(18 * HARI);
  u.antrean();
  assert.equal(u.log('tagihan_pengingat').length, 3, 'tidak ada pengingat setelah H+7');
  assert.equal(u.kiriman().length, 4);
});

test('pengingat berhenti setelah lunas, termasuk yang sudah menunggu di antrean', () => {
  const u = siapkan();
  const { s, d, t } = u;
  const lunas = u.buat({ jatuhTempo: tgl(4) });
  const cicil = u.buat({ jatuhTempo: tgl(4), daftar: [{ santriId: d.chairul }] });
  u.antrean();
  u.lompat(HARI);
  u.bayar(lunas, 500000, { tanggal: tgl(1) });
  u.bayar(cicil, 200000, { tanggal: tgl(1) });
  u.antrean();
  let ingat = u.log('tagihan_pengingat');
  assert.deepEqual(ingat.map((x) => x.ref_id.split(':')[0]), [cicil], 'hanya tagihan belum lunas');
  assert.ok(u.kiriman().at(-1).isi.message.includes('Sisa: Rp300.000'));

  // Hari H: pengingat dibuat, lalu dilunasi sebelum antrean sempat mengirim.
  u.lompat(4 * HARI);
  s.jalankan('buatPengingatTagihan_()');
  assert.equal(u.log('tagihan_pengingat').filter((x) => x.status === 'Antre').length, 1);
  u.bayar(cicil, 300000, { tanggal: tgl(4) });
  ingat = u.log('tagihan_pengingat');
  assert.equal(ingat.at(-1).status, 'Gagal');
  assert.match(ingat.at(-1).keterangan, /sudah lunas/);
  const sebelum = u.kiriman().length;
  u.antrean();
  assert.ok(u.kiriman().slice(sebelum).every((k) => k.isi.message.includes('sudah lunas')));
  // Dikirim ulang oleh Admin pun tetap dibatalkan karena sudah lunas.
  s.harus(t.admin, 'waKirimUlang', { id: ingat.at(-1).id });
  const jumlah = u.kiriman().length;
  u.antrean();
  assert.equal(u.kiriman().length, jumlah);
  assert.match(u.log('tagihan_pengingat').at(-1).keterangan, /sudah lunas/);
  u.lompat(11 * HARI);
  u.antrean();
  assert.equal(u.log('tagihan_pengingat').length, 2);
});

test('jadwal pengingat bisa diubah atau dimatikan; saklar dan jatuh tempo baru dihormati', () => {
  const u = siapkan();
  const { s, a, t } = u;
  u.nyalakanWa({ sebelum: 1, hariH: false, sesudah: 0, pengingat: false });
  let atur = s.harus(a, 'waAtur');
  assert.deepEqual(biasa(atur.jadwal), { sebelum: 1, hariH: false, sesudah: 0 });
  assert.equal(atur.pengingat, false);
  salahIsian(s.panggil(a, 'waSimpan', { aktif: true, sebelum: 31 }), 'sebelum');
  const id = u.buat({ jatuhTempo: tgl(2) });
  assert.deepEqual(u.detail(id).pesan.map((m) => m.status), ['Antre', 'Terjadwal', 'Dimatikan', 'Dimatikan', 'Menunggu Lunas']);
  u.antrean();
  u.lompat(HARI);
  u.antrean();
  assert.equal(u.log('tagihan_pengingat').length, 0, 'saklar mati');
  // Dinyalakan pada hari yang sama: masih terkirim. Layar lama tanpa isian jadwal tidak mengubahnya.
  u.nyalakanWa({ pengingat: true });
  atur = s.harus(t.admin, 'waAtur');
  assert.deepEqual(biasa(atur.jadwal), { sebelum: 1, hariH: false, sesudah: 0 });
  assert.equal(atur.tagihan, true);
  u.antrean();
  assert.equal(u.log('tagihan_pengingat').length, 1);
  // Menyimpan pengaturan lagi tidak menggandakan.
  u.nyalakanWa({ pengingat: true, hariH: true });
  u.antrean();
  assert.equal(u.log('tagihan_pengingat').length, 1);

  // Jatuh tempo digeser: pengingat lama yang antre dibatalkan, jadwal baru berlaku.
  u.lompat(2 * HARI);
  s.jalankan('buatPengingatTagihan_()');
  assert.equal(u.log('tagihan_pengingat').at(-1).status, 'Antre');
  s.harus(t.admin, 'tagihanUbah', { id, nominal: 500000, potongan: 0, jatuhTempo: tgl(5), alasan: 'Perpanjangan waktu' });
  u.antrean();
  assert.match(u.log('tagihan_pengingat').at(-1).keterangan, /jatuh tempo berubah/);
  u.lompat(4 * HARI);
  u.antrean();
  assert.equal(u.log('tagihan_pengingat').at(-1).status, 'Terkirim');
});

test('WhatsApp mati atau nomor kosong: dicatat Gagal, bisa dikirim ulang; saklar tagihan dihormati', () => {
  const u = siapkan({ wa: false });
  const { s, d, a } = u;
  const r = s.harus(a, 'tagihanBuat', u.isian());
  assert.equal(r.wa.nonaktif, 1);
  assert.equal(u.log()[0].status, 'Gagal');
  u.nyalakanWa({ tagihan: false });
  const mati = s.harus(a, 'tagihanBuat', u.isian({ daftar: [{ santriId: d.chairul }] }));
  assert.equal(mati.wa.nonaktif, 1);
  u.antrean();
  assert.equal(u.kiriman().length, 0);
  u.nyalakanWa({ tagihan: true });
  s.harus(a, 'waKirimUlang', { id: u.log()[0].id });
  u.antrean();
  assert.equal(u.kiriman().length, 1);
  assert.equal(u.log()[0].status, 'Terkirim');
  assert.ok(u.kiriman()[0].isi.message.includes('Silakan hubungi Admin pondok.'));
  // Wali tanpa nomor.
  s.jalankan(`dbReset_(); const w = dbSemua_('Wali').filter((x) => x.nama === 'Yusuf Hakim')[0]; const o = {}; o[w.id] = { no_wa: '' }; dbUbah_('Wali', o, 'uji');`);
  const kosong = s.harus(a, 'tagihanBuat', u.isian({ daftar: [{ santriId: d.daud }] }));
  assert.equal(kosong.wa.tanpaNomor, 1);
  assert.match(u.log().at(-1).keterangan, /belum diisi/);
  assert.equal(s.harus(a, 'waLog').baris[0].bisaUlang, true);
});

test('wali melihat tagihan semua anaknya saja, beserta pembayaran dan cara bayar', () => {
  const u = siapkan();
  const { s, d, t, a } = u;
  s.harus(a, 'tagihanBuat', u.isian({ daftar: [d.ahmad, d.bilal, d.chairul].map((santriId) => ({ santriId })) }));
  const lama = s.harus(t.hasan, 'tagihanWali');
  assert.deepEqual(lama.tagihan.map((x) => x.santri).sort(), ['Ahmad Fauzi', 'Bilal Fauzi']);
  assert.deepEqual(Object.keys(lama.bayar).sort(), ['bank', 'nama', 'petunjuk', 'rekening']);
  assert.equal(lama.tagihan[0].jenis, 'SPP');
  assert.ok(lama.tagihan.every((x) => !('tanpaBukti' in x)));
  assert.ok(!JSON.stringify(lama).includes('0812'), 'nomor WhatsApp tidak ikut');
  const ahmad = lama.tagihan.find((x) => x.santriId === d.ahmad);
  u.bayar(ahmad.id, 500000);
  s.harus(a, 'bayarSimpan', { bank: 'BSI', rekening: '7771', nama: 'MSM' });
  const baru = s.harus(t.hasan, 'tagihanWali');
  assert.equal(baru.bayar.rekening, '7771');
  const lunas = baru.tagihan.find((x) => x.id === ahmad.id);
  assert.deepEqual([lunas.status, lunas.dibayar, lunas.pembayaran.length], ['Lunas', 500000, 1]);
  assert.deepEqual(s.harus(t.imam, 'tagihanWali').tagihan.map((x) => x.santri), ['Chairul Anwar']);
  // Data dari browser diabaikan: tidak ada cara meminta milik anak lain.
  assert.deepEqual(s.harus(t.imam, 'tagihanWali', { santriId: d.ahmad }).tagihan.map((x) => x.santri), ['Chairul Anwar']);
});

test('cara bayar: nomor rekening wajib lengkap dengan bank dan pemilik', () => {
  const u = siapkan();
  const { s, a } = u;
  salahIsian(s.panggil(a, 'bayarSimpan', { rekening: '123456' }), 'bank');
  salahIsian(s.panggil(a, 'bayarSimpan', { rekening: '123456', bank: 'BSI' }), 'nama');
  salahIsian(s.panggil(a, 'bayarSimpan', { rekening: 'abc123', bank: 'BSI', nama: 'MSM' }), 'rekening');
  s.harus(a, 'bayarSimpan', { petunjuk: 'Bayar tunai di kantor.' });
  assert.equal(s.harus(a, 'bayarAtur').petunjuk, 'Bayar tunai di kantor.');
  // Nilai yang diawali tanda rumus tersimpan sebagai teks biasa.
  s.harus(a, 'bayarSimpan', { petunjuk: '=HYPERLINK("x")' });
  assert.equal(s.harus(a, 'bayarAtur').petunjuk, '=HYPERLINK("x")');
});

test('bukti bayar: hanya Admin dan wali santrinya yang melihat; mengganti wajib beralasan', () => {
  const u = siapkan();
  const { s, t, a } = u;
  const id = u.buat();
  const p = u.bayar(id, 100000).id;
  const foto = jpeg(900, 1600, 2000);
  ditolak(s.panggil(a, 'pembayaranBukti', { id: p, foto: jpeg(900, 1700) }), 'TIDAK_VALID');
  ditolak(s.panggil(a, 'pembayaranBukti', { id: p, foto: jpeg(900, 1200, 600 * 1024) }), 'TIDAK_VALID');
  ditolak(s.panggil(a, 'pembayaranBukti', { id: p, foto: Buffer.from('bukan gambar sama sekali').toString('base64') }), 'TIDAK_VALID');
  ditolak(s.panggil(a, 'pembayaranBukti', { id: 'tidakada', foto }), 'TIDAK_ADA');
  const satu = s.harus(a, 'pembayaranBukti', { id: p, foto }).buktiId;
  assert.equal(u.detail(id).pembayaran[0].buktiId, satu);
  assert.equal(u.detail(id).tagihan.tanpaBukti, 0);
  const ambil = (token, fid) => s.harus(token, 'fotoAmbil', { daftar: [fid], besar: true });
  assert.ok(ambil(a, satu).foto[satu].startsWith('data:image/jpeg;base64,'));
  assert.ok(ambil(t.hasan, satu).foto[satu]);
  for (const siapa of ['imam', 'tahfizh', 'musyrif']) assert.deepEqual(biasa(ambil(t[siapa], satu).ditolak), [satu], siapa);

  salahIsian(s.panggil(a, 'pembayaranBukti', { id: p, foto }), 'alasan');
  const dua = s.harus(a, 'pembayaranBukti', { id: p, foto, alasan: 'Foto buram' }).buktiId;
  assert.notEqual(dua, satu);
  assert.deepEqual(biasa(ambil(t.hasan, satu).ditolak), [satu]);
  assert.ok(ambil(t.hasan, dua).foto[dua]);
  assert.ok(u.sheet('LogAudit').some((x) => x.aksi === 'ganti_bukti' && x.alasan === 'Foto buram'));
  // Pembayaran yang dibatalkan: buktinya tidak lagi terlihat wali.
  s.harus(a, 'pembayaranBatal', { id: p, alasan: 'Salah catat' });
  assert.deepEqual(biasa(ambil(t.hasan, dua).ditolak), [dua]);
});

test('santri dengan tagihan belum lunas tidak bisa disembunyikan', () => {
  const u = siapkan();
  const { s, d, a } = u;
  const id = u.buat({ daftar: [{ santriId: d.chairul }] });
  const r = s.panggil(a, 'indukSembunyikan', { jenis: 'santri', id: d.chairul });
  ditolak(r, 'DIPAKAI');
  assert.match(r.message, /belum lunas/);
  u.bayar(id, 500000);
  s.harus(a, 'indukSembunyikan', { jenis: 'santri', id: d.chairul });
  const data = s.harus(a, 'keuanganData');
  assert.equal(data.santri.find((x) => x.id === d.chairul).nama, 'Chairul Anwar');
  assert.equal(data.santri.find((x) => x.id === d.chairul).aktif, false);
});
