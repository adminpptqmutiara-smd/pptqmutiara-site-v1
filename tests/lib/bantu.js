'use strict';
/** Pembantu uji: menyiapkan server tiruan dengan Admin dan data contoh. */
const { buatLingkungan } = require('../../tools/sim/gas-mock');

let nomor = 0;
const reqId = () => 'uji-' + Date.now().toString(36) + '-' + (++nomor);

/** JPEG minimal yang sah menurut pemeriksa server (penanda SOF berisi ukuran). */
function jpeg(lebar, tinggi, isi = 64) {
  const sof = [0xff, 0xc0, 0x00, 0x11, 0x08, tinggi >> 8, tinggi & 255, lebar >> 8, lebar & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  const komentar = [];
  for (let sisa = isi; sisa > 0; sisa -= 60000) {
    const n = Math.min(sisa, 60000);
    komentar.push(0xff, 0xfe, (n + 2) >> 8, (n + 2) & 255, ...Array(n).fill(65));
  }
  return Buffer.from([0xff, 0xd8, ...komentar, ...sof, 0xff, 0xd9]).toString('base64');
}

function buatServer(unit = 'Putra', opsi = {}) {
  const e = buatLingkungan({ jaringan: opsi.jaringan });
  e.ctx['setup' + unit]();
  const sementara = () => e.properti.get('ADMIN_PASSWORD_SEMENTARA').split(': ').pop();

  /** Panggilan seperti dari browser; rute tulis otomatis diberi reqId. */
  const panggil = (token, action, data = {}, opsi = {}) => e.api({ action, token, data, reqId: opsi.reqId || reqId() });
  /** Panggil dan pastikan berhasil. */
  const harus = (token, action, data, opsi) => {
    const r = panggil(token, action, data, opsi);
    if (!r.success) throw new Error(action + ' gagal: ' + r.code + ' ' + r.message);
    return r.data;
  };
  const masuk = (username, password) => e.api({ action: 'masuk', data: { username, password } });

  /** Masuk dengan password sementara lalu menggantinya. Mengembalikan token baru. */
  const aktifkan = (akun, baru = 'rahasia123') => {
    const r = masuk(akun.username, akun.password);
    if (!r.success) throw new Error('masuk gagal: ' + r.message);
    return harus(r.data.token, 'gantiPassword', { baru }).token;
  };
  let tokenAdmin = null;
  const admin = () => (tokenAdmin = tokenAdmin || aktifkan({ username: 'admin', password: sementara() }, 'admin-rahasia'));

  const santri = (isi) => harus(admin(), 'santriSimpan', Object.assign({
    status: 'Aktif', wali_hubungan: 'Ayah', kelas_ids: []
  }, isi));
  const pegawai = (isi) => harus(admin(), 'pegawaiSimpan', Object.assign({
    status: 'Aktif', halaqah_ids: [], kelas_ids: [], asrama_ids: []
  }, isi));

  /** Pegawai beserta akun portalnya, dibuat langsung di database server ini (dipakai di Supreme, yang belum punya layar Admin). */
  const akunLangsung = (peran, nama, noWa = '081300000099') => {
    e.ctx.__arg = { peran, nama, noWa };
    const hasil = e.jalankan(`(function (a) {
      return dalamLock_(function () {
        dbReset_();
        const p = dbTambah_('Pegawai', [{ nama: a.nama, jabatan: a.peran.join(','), no_wa: a.noWa, status: 'Aktif' }], 'uji')[0];
        const k = buatAkun_(usernameUnik_(kataNama_(a.nama).join('.')), a.peran, p.id, a.nama, 'uji');
        selesaiUbah_(['akun', 'induk']);
        return k;
      });
    })(__arg)`);
    return JSON.parse(JSON.stringify(hasil));
  };

  /**
   * Keputusan Mudir seperti yang diterima unit dari Supreme (layananMudirPutusan_). Mengembalikan bentuk
   * jawaban rute: { success, data } atau { success: false, code, message }.
   */
  const putusan = (isi, pemutus = 'mudiruji0001') => {
    e.ctx.__arg = Object.assign({ pemutus }, isi);
    try {
      return { success: true, data: JSON.parse(JSON.stringify(e.jalankan('layananMudirPutusan_({ dari: "supreme" }, __arg)'))) };
    } catch (g) {
      return { success: false, code: g.kode, message: g.message, isian: g.isian };
    }
  };
  /** Antrean pelanggaran berat yang dilihat Mudir dari unit ini. */
  const menunggu = () => JSON.parse(JSON.stringify(e.jalankan('layananMudirMenunggu_()'))).baris;
  /** Pembacaan unit atas nama Mudir: nama layanan tanpa awalan 'layanan' dan isinya. */
  const bacaMudir = (nama, isi = {}) => {
    e.ctx.__arg = isi;
    return JSON.parse(JSON.stringify(e.jalankan('layananMudir' + nama + '_({ dari: "supreme" }, __arg)')));
  };

  return Object.assign(e, { panggil, harus, masuk, aktifkan, admin, santri, pegawai, sementara, akunLangsung, putusan, menunggu, bacaMudir });
}

const ALAMAT_SERVER = {
  putra: 'https://script.google.com/macros/s/uji-putra/exec',
  putri: 'https://script.google.com/macros/s/uji-putri/exec',
  supreme: 'https://script.google.com/macros/s/uji-supreme/exec'
};

/**
 * Tiga server yang saling terhubung seperti saat dipasang: alamat /exec diisi di Script Properties
 * dan rahasia kanal dari Supreme disalin ke putra dan putri.
 */
function buatTigaServer() {
  const jaringan = new Map();
  const putra = buatServer('Putra', { jaringan });
  const putri = buatServer('Putri', { jaringan });
  const supreme = buatServer('Supreme', { jaringan });
  jaringan.set(ALAMAT_SERVER.putra, putra);
  jaringan.set(ALAMAT_SERVER.putri, putri);
  jaringan.set(ALAMAT_SERVER.supreme, supreme);
  const rahasia = supreme.properti.get('RAHASIA_ANTAR_SERVER');
  [putra, putri].forEach((s) => {
    s.properti.set('RAHASIA_ANTAR_SERVER', rahasia);
    s.properti.set('URL_SERVER_SUPREME', ALAMAT_SERVER.supreme);
  });
  putri.properti.set('URL_SERVER_PUTRA', ALAMAT_SERVER.putra);
  supreme.properti.set('URL_SERVER_PUTRA', ALAMAT_SERVER.putra);
  supreme.properti.set('URL_SERVER_PUTRI', ALAMAT_SERVER.putri);
  return { putra, putri, supreme, jaringan, rahasia };
}

/**
 * Data contoh: dua halaqah, dua kelas, dua asrama, empat santri, dan lima pegawai.
 * Ahmad dan Bilal bersaudara (satu akun wali).
 */
function salinTaklim(s, kelas, anggota) {
  s.ctx.__arg = { kelas, anggota };
  return JSON.parse(JSON.stringify(s.jalankan('layananTaklimKelas_({ dari: "supreme" }, __arg)')));
}

function dataContoh(s) {
  const a = s.admin();
  const buat = (action, isi) => s.harus(a, action, isi).id;
  const d = {};
  d.h1 = buat('halaqahSimpan', { nama: 'Al-Fatih' });
  d.h2 = buat('halaqahSimpan', { nama: 'An-Nur' });
  // Kelas kitab kini dikelola di server Supreme dan hanya disalin ke unit, sehingga id-nya berasal dari Supreme.
  d.k1 = 'kelas-jurumiyah';
  d.k2 = 'kelas-safinah';
  d.r1 = buat('asramaSimpan', { nama: 'Abu Bakar' });
  d.r2 = buat('asramaSimpan', { nama: 'Umar' });

  const ahmad = s.santri({ nama: 'Ahmad Fauzi', panggilan: 'Ahmad', nis: '001', halaqah_id: d.h1, asrama_id: d.r1, wali_nama: 'Hasan Basri', wali_no_wa: '081200000001' });
  d.ahmad = ahmad.id;
  d.akunHasan = ahmad.akunBaru;
  d.waliHasan = s.harus(a, 'induk').wali[0].id;
  d.bilal = s.santri({ nama: 'Bilal Fauzi', nis: '002', halaqah_id: d.h2, asrama_id: d.r2, wali_id: d.waliHasan }).id;
  const citra = s.santri({ nama: 'Chairul Anwar', nis: '003', halaqah_id: d.h1, asrama_id: d.r2, wali_nama: 'Imam Syafi', wali_no_wa: '081200000002' });
  d.chairul = citra.id;
  d.akunImam = citra.akunBaru;
  const daud = s.santri({ nama: 'Daud Hakim', nis: '004', halaqah_id: d.h2, asrama_id: d.r1, wali_nama: 'Yusuf Hakim', wali_no_wa: '081200000003' });
  d.daud = daud.id;
  d.akunYusuf = daud.akunBaru;

  const orang = (kunci, isi) => {
    const r = s.pegawai(isi);
    d[kunci] = r.id;
    d['akun_' + kunci] = r.akunBaru;
  };
  orang('tahfizh', { nama: 'Ust. Hamzah Ali', no_wa: '081300000001', peran: ['ustadz_tahfizh'], halaqah_ids: [d.h1] });
  orang('musyrif', { nama: 'Zaid Harits', no_wa: '081300000003', peran: ['musyrif'], asrama_ids: [d.r1] });
  // Salinan kelas dari Supreme: Jurumiyah (Ahmad, Daud) dan Safinah (Bilal, Chairul) diajar Ust. Luqman Hakim.
  salinTaklim(s, [
    { id: d.k1, nama: 'Jurumiyah', level: '', pengajar_nama: 'Ust. Luqman Hakim' },
    { id: d.k2, nama: 'Safinah', level: '', pengajar_nama: 'Ust. Luqman Hakim' }
  ], [
    { kelas_id: d.k1, santri_id: d.ahmad, nama: 'Ahmad Fauzi' }, { kelas_id: d.k1, santri_id: d.daud, nama: 'Daud Hakim' },
    { kelas_id: d.k2, santri_id: d.bilal, nama: 'Bilal Fauzi' }, { kelas_id: d.k2, santri_id: d.chairul, nama: 'Chairul Anwar' }
  ]);
  return d;
}

module.exports = { buatServer, buatTigaServer, ALAMAT_SERVER, dataContoh, salinTaklim, jpeg, reqId };
