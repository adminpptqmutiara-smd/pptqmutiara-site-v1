/**
 * Konfigurasi umum. Tidak ada rahasia atau ID di kode:
 * semuanya disimpan di Script Properties oleh fungsi setup.
 */
const APP = Object.freeze({
  NAMA: 'SuperApp LPTQ MSM',
  VERSI_SKEMA: 8,
  ZONA: 'Asia/Jakarta',
  UNIT: Object.freeze(['putra', 'putri', 'supreme']),
  MAKS_BODY: 3 * 1024 * 1024, // batas ukuran satu permintaan (karakter)
  TUNGGU_LOCK_MS: 20000,
  PUTARAN_HASH: 20000, // putaran PBKDF2 untuk password
  MAKS_GAGAL: 5,
  KUNCI_MENIT: 15,
  SESI_DIAM_DETIK: 12 * 3600, // sesi berakhir bila tidak dipakai selama ini
  SESI_PERBARUI_DETIK: 600,
  MAKS_FOTO: 150 * 1024,
  MAKS_FOTO_KECIL: 16 * 1024,
  MAKS_FOTO_KEGIATAN: 400 * 1024, // target di browser sekitar 300 KB
  SISI_FOTO_KEGIATAN: 1280,
  MAKS_BUKTI: 500 * 1024, // bukti bayar dibuat lebih tajam agar tulisannya terbaca
  SISI_BUKTI: 1600
});

/** Nama tampilan tiap server. Supreme memuat Mudir dan Taklim gabungan putra dan putri. */
const NAMA_UNIT = Object.freeze({ putra: 'Unit Putra', putri: 'Unit Putri', supreme: 'Unit Supreme' });

const PROP = Object.freeze({
  UNIT: 'UNIT',
  SPREADSHEET: 'SPREADSHEET_ID',
  FOLDER_UTAMA: 'FOLDER_UTAMA_ID',
  FOLDER_FOTO: 'FOLDER_FOTO_ID',
  FOLDER_BUKTI: 'FOLDER_BUKTI_ID',
  FOLDER_PUBLIK: 'FOLDER_PUBLIK_ID',
  FOLDER_CADANGAN: 'FOLDER_CADANGAN_ID',
  TOKEN_SECRET: 'TOKEN_SECRET',
  PEPPER: 'PEPPER',
  VERSI_SKEMA: 'VERSI_SKEMA',
  URL_PUTRA: 'URL_SERVER_PUTRA', // alamat /exec tiap server, diisi manual di server lain yang perlu memanggilnya
  URL_PUTRI: 'URL_SERVER_PUTRI',
  URL_SUPREME: 'URL_SERVER_SUPREME',
  RAHASIA_ANTAR: 'RAHASIA_ANTAR_SERVER', // sama di ketiga server; dasar tanda tangan kanal antar server
  NAMA_DIPERIKSA: 'NAMA_PONDOK_DIPERIKSA',
  ADMIN_AKUN: 'ADMIN_AKUN_ID',
  ADMIN_SEMENTARA: 'ADMIN_PASSWORD_SEMENTARA',
  FONNTE_TOKEN: 'FONNTE_TOKEN',
  ANTREAN_ADA: 'WA_ANTREAN_ADA',
  WA_DIPERIKSA: 'WA_DIPERIKSA',
  WA_MASALAH: 'WA_MASALAH',
  PENGINGAT_HARI: 'PENGINGAT_HARI',
  RANGKUMAN_JADWAL: 'RANGKUMAN_JADWAL', // jam kirim bila rangkuman aktif
  RANGKUMAN_SLOT: 'RANGKUMAN_SLOT', // jadwal terakhir yang sudah diproses
  RANGKUMAN_ANTRE: 'RANGKUMAN_ANTRE',
  RANGKUMAN_TERAKHIR: 'RANGKUMAN_TERAKHIR', // akhir periode rangkuman terakhir yang terkirim
  RANGKUMAN_AWAL: 'RANGKUMAN_AWAL', // awal periode selama belum ada yang pernah terkirim
  CADANGAN: 'CADANGAN', // daftar berkas cadangan buatan sistem
  ARSIP_TAHUN: 'ARSIP_TAHUN' // daftar spreadsheet arsip per tahun ajaran
});

/** Hanya kunci Pengaturan berikut yang boleh dibaca tanpa login. */
const PENGATURAN_PUBLIK = Object.freeze(['nama_pondok', 'ikon_url', 'favicon_url']);

const PENGATURAN_AWAL = Object.freeze({
  nama_pondok: 'LPTQ Mutiara Shirotol Mustaqim',
  ikon_url: '',
  favicon_url: '',
  wa_aktif: 'TIDAK',
  wa_otp: 'YA',
  wa_info: 'YA',
  wa_pelanggaran: 'YA',
  wa_tagihan: 'YA',
  wa_pengingat: 'YA',
  pengingat_sebelum: '3',
  pengingat_hari_h: 'YA',
  pengingat_sesudah: '7',
  bayar_bank: '',
  bayar_rekening: '',
  bayar_nama: '',
  bayar_petunjuk: '',
  alamat_web: '',
  rangkuman_aktif: 'TIDAK',
  rangkuman_jam: '20:00',
  rangkuman_penerima: '',
  rangkuman_isi: 'setoran,absen,pelanggaran,tamu,kegiatan,keuangan,petugas',
  tahun_ajaran_bulan: '7'
});

function prop_(kunci) {
  return PropertiesService.getScriptProperties().getProperty(kunci);
}

function propWajib_(kunci) {
  const nilai = prop_(kunci);
  if (!nilai) throw new GalatApp('Server belum disiapkan. Jalankan fungsi setup lebih dulu.', 'BELUM_SETUP');
  return nilai;
}

function unit_() {
  return propWajib_(PROP.UNIT);
}
