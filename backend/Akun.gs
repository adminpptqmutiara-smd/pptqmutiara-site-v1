/** Akun pengguna: dibuat otomatis dari data induk, dikelola Admin. */
const GELAR_DEPAN_ = /^(ust|ustad|ustadz|ustadzah|ustz|kh|h|hj|drs|dra|dr|ir|prof)$/;

function hurufUsername_(teks) {
  return String(teks || '').normalize('NFD').toLowerCase().replace(/[^a-z0-9\s.-]/g, '');
}

/** Dua kata pertama nama tanpa gelar: "Ust. Ahmad Fauzi, S.Pd." menjadi ["ahmad", "fauzi"]. */
function kataNama_(nama) {
  const kata = hurufUsername_(String(nama || '').split(',')[0]).split(/[\s.-]+/).filter(Boolean);
  while (kata.length > 1 && GELAR_DEPAN_.test(kata[0])) kata.shift();
  return kata.slice(0, 2);
}

/** Tambahkan angka bila sudah dipakai, termasuk oleh akun yang disembunyikan. */
function usernameUnik_(dasar) {
  const awal = String(dasar || 'akun').substring(0, 40) || 'akun';
  const dipakai = {};
  dbSemua_('Akun', { termasukDihapus: true }).forEach(function (a) { dipakai[a.username] = true; });
  let calon = awal;
  for (let n = 2; dipakai[calon]; n++) calon = awal + n;
  return calon;
}

function usernameWali_(santri) {
  const anak = kataNama_(santri.panggilan || santri.nama)[0] || 'santri';
  return usernameUnik_('wali.' + anak);
}

function akunMilik_(refId) {
  return dbSemua_('Akun').filter(function (a) { return a.ref_id === refId; })[0] || null;
}

/** Buat akun beserta password sementara. Mengembalikan isi kartu akun (ditampilkan satu kali). */
function buatAkun_(username, peran, refId, nama, aktor) {
  const akun = dbTambah_('Akun', [{
    username: username, peran: peran.join(','), status: 'Aktif', wajib_ganti: true, gagal_login: 0, sesi_versi: 0, ref_id: refId
  }], aktor)[0];
  const password = pasangPasswordSementara_(akun, aktor);
  catatAudit_(aktor, 'buat_akun', 'Akun', akun.id);
  return { id: akun.id, nama: nama, username: username, password: password };
}

function apiAkunDaftar_(konteks) {
  const wali = unit_() === 'supreme' ? {} : petaId_(dbSemua_('Wali'));
  const pegawai = petaId_(dbSemua_('Pegawai'));
  return dbSemua_('Akun').map(function (a) {
    const k = keadaanAkun_(a);
    const jenis = k.peran[0] === 'wali' ? 'wali' : 'pegawai';
    const pemilik = (jenis === 'wali' ? wali : pegawai)[a.ref_id];
    let alasan = '';
    if (a.status !== 'Aktif') alasan = 'Dinonaktifkan Admin';
    else if (!pemilik) alasan = 'Data pemilik disembunyikan';
    else if (!k.peran.length) alasan = 'Tidak punya portal';
    else if (jenis === 'wali' && !k.anak.length) alasan = 'Tidak ada anak berstatus aktif';
    else if (jenis === 'pegawai' && pemilik.status !== 'Aktif') alasan = 'Pegawai nonaktif';
    else if (!k.aktif) alasan = 'Santri terkait tidak aktif';
    return {
      id: a.id, username: a.username, nama: pemilik ? pemilik.nama : '', jenis: jenis, peran: daftar_(a.peran),
      status: k.aktif ? 'Aktif' : 'Nonaktif', dinonaktifkan: a.status !== 'Aktif', alasan: alasan,
      wajibGanti: !!a.wajib_ganti, loginTerakhir: a.login_terakhir, terkunciMenit: sisaKunci_(a.kunci_sampai),
      fotoId: jenis === 'pegawai' && pemilik ? fotoPegawai_(pemilik) : '', diriSendiri: a.id === konteks.sesi.akunId
    };
  }).sort(function (x, y) { return x.nama.localeCompare(y.nama, 'id'); });
}

function akunOrangLain_(konteks, id) {
  const akun = dbCari_('Akun', String(id || ''));
  if (!akun) throw new GalatApp('Akun tidak ditemukan.', 'TIDAK_ADA');
  if (akun.id === konteks.sesi.akunId) {
    throw new GalatApp('Tindakan ini tidak bisa dipakai pada akun Anda sendiri. Gunakan Ganti Password.', 'DITOLAK');
  }
  return akun;
}

/** Password sementara baru: sesi lama keluar, kunci dibuka, wajib ganti saat login. */
function apiAkunReset_(konteks, data) {
  const akun = akunOrangLain_(konteks, data.id);
  const password = pasangPasswordSementara_(akun, konteks.sesi.akunId);
  catatAudit_(konteks.sesi.akunId, 'reset_password', 'Akun', akun.id);
  const sumber = daftar_(akun.peran).indexOf('wali') !== -1 ? 'Wali' : 'Pegawai';
  const pemilik = dbCari_(sumber, akun.ref_id);
  selesaiUbah_(['akun']);
  return { id: akun.id, nama: pemilik ? pemilik.nama : '', username: akun.username, password: password };
}

function apiAkunStatus_(konteks, data) {
  const akun = akunOrangLain_(konteks, data.id);
  const status = pilihan_(data, 'status', 'status', ['Aktif', 'Nonaktif']);
  const ubah = {};
  ubah[akun.id] = { status: status, sesi_versi: (akun.sesi_versi || 0) + (status === 'Nonaktif' ? 1 : 0) };
  dbUbah_('Akun', ubah, konteks.sesi.akunId);
  catatAudit_(konteks.sesi.akunId, status === 'Aktif' ? 'aktifkan_akun' : 'nonaktifkan_akun', 'Akun', akun.id);
  selesaiUbah_(['akun']);
  return true;
}

/** Nomor WhatsApp pemilik akun: wali atau pegawai. */
function nomorAkun_(keadaan) {
  const pemilik = keadaan.waliId ? dbCari_('Wali', keadaan.waliId) : dbCari_('Pegawai', keadaan.pegawaiId);
  return pemilik && /^08\d{8,12}$/.test(pemilik.no_wa) ? pemilik.no_wa : '';
}

function daftarAkunDipilih_(data, maks) {
  const ids = Array.isArray(data.ids) ? data.ids.map(String) : [];
  const unik = ids.filter(function (id, i) { return ids.indexOf(id) === i; });
  if (!unik.length) throw new GalatApp('Pilih akun lebih dulu.', 'TIDAK_VALID');
  if (unik.length > maks) throw new GalatApp('Maksimal ' + maks + ' akun sekali kirim.', 'TIDAK_VALID');
  return unik;
}

/** Username dan tautan halaman masuk lewat antrean WhatsApp, tanpa password. */
function apiKirimInfo_(konteks, data) {
  const ids = daftarAkunDipilih_(data, 200);
  const setelan = waSetelan_();
  if (!waSiap_('info', setelan) || !setelan.alamatWeb) {
    throw new GalatApp('Aktifkan pesan Info Akun di menu Notifikasi WA lebih dulu.', 'WA_NONAKTIF');
  }
  const antre = {};
  dbLihat_('LogWA').forEach(function (b) {
    if (b.jenis === 'info_akun' && (b.status === 'Antre' || b.status === 'Mengirim')) antre[b.ref_id] = true;
  });
  const hasil = { antre: 0, sudahAntre: 0, nonaktif: 0, tanpaNomor: [], diLuarJam: !dalamJamKirim_() };
  const baris = [];
  ids.forEach(function (id) {
    const akun = dbCari_('Akun', id);
    const keadaan = akun ? keadaanAkun_(akun) : null;
    if (!keadaan || !keadaan.aktif) { hasil.nonaktif++; return; }
    const nomor = nomorAkun_(keadaan);
    if (!nomor) { hasil.tanpaNomor.push(keadaan.nama); return; }
    if (antre[id]) { hasil.sudahAntre++; return; }
    baris.push(barisWa_('info_akun', keadaan.nama, nomor, pesanInfoAkun_(keadaan.nama, akun.username, setelan.alamatWeb), 'Antre', id, ''));
  });
  antreWa_(baris, konteks.sesi.akunId);
  hasil.antre = baris.length;
  catatAudit_(konteks.sesi.akunId, 'kirim_info_akun', 'Akun', '', baris.length + ' akun');
  return hasil;
}

/**
 * Password sementara baru untuk beberapa akun sekaligus, untuk dicetak sebagai kartu akun.
 * Rute mandiri: hash dihitung di luar lock, penulisan di dalamnya.
 */
function apiKartu_(konteks, data) {
  const ids = daftarAkunDipilih_(data, 10);
  const siap = [];
  const dilewati = [];
  ids.forEach(function (id) {
    const akun = dbCari_('Akun', id);
    const keadaan = akun ? keadaanAkun_(akun) : null;
    if (!keadaan) return dilewati.push({ id: id, nama: '', alasan: 'Akun tidak ditemukan.' });
    if (id === konteks.sesi.akunId) return dilewati.push({ id: id, nama: keadaan.nama, alasan: 'Akun Anda sendiri.' });
    if (!keadaan.aktif) return dilewati.push({ id: id, nama: keadaan.nama || akun.username, alasan: 'Akun tidak aktif.' });
    siap.push({ id: id, nama: keadaan.nama, username: akun.username, baru: passwordSementara_(akun) });
  });
  if (siap.length) {
    dalamLock_(function () {
      dbReset_();
      const ubah = {};
      siap.forEach(function (k) {
        // Versi sesi dibaca ulang di dalam lock agar semua sesi lama pasti keluar.
        const kini = dbCari_('Akun', k.id);
        ubah[k.id] = Object.assign({}, k.baru.ubah, { sesi_versi: (kini.sesi_versi || 0) + 1 });
      });
      dbUbah_('Akun', ubah, konteks.sesi.akunId);
      const waktu = sekarang_();
      dbTambah_('LogAudit', siap.map(function (k) {
        return { waktu: waktu, akun_id: konteks.sesi.akunId, aksi: 'reset_password', entitas: 'Akun', ref_id: k.id, alasan: 'cetak kartu akun' };
      }), konteks.sesi.akunId);
      selesaiUbah_(['akun']);
    });
  }
  return {
    kartu: siap.map(function (k) { return { id: k.id, nama: k.nama, username: k.username, password: k.baru.password }; }),
    dilewati: dilewati
  };
}
