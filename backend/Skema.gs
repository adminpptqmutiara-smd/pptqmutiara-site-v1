/**
 * Skema database (PRD bagian 4).
 * Format kolom: "nama" (teks), "nama:n" (angka), "nama:b" (ya/tidak).
 * Perubahan skema harus aditif: tambah kolom di AKHIR daftar, lalu naikkan APP.VERSI_SKEMA.
 */
const KOLOM_DASAR = Object.freeze(['dibuat_oleh', 'dibuat_pada', 'diubah_oleh', 'diubah_pada', 'dihapus_pada']);

const SKEMA = Object.freeze({
  Akun: ['username', 'hash', 'salt', 'peran', 'status', 'wajib_ganti:b', 'gagal_login:n', 'kunci_sampai', 'sesi_versi:n', 'login_terakhir', 'ref_id', 'sesi_dicabut'],
  Santri: ['nis', 'nama', 'panggilan', 'tempat_lahir', 'tgl_lahir', 'alamat', 'angkatan', 'status', 'total_juz:n', 'foto_id', 'halaqah_id', 'asrama_id'],
  Wali: ['nama', 'hubungan', 'no_wa'],
  WaliSantri: ['wali_id', 'santri_id'],
  Pegawai: ['nama', 'jabatan', 'no_wa', 'gelar', 'tempat_lahir', 'tgl_lahir', 'alamat', 'pendidikan_terakhir', 'hafalan_juz:n', 'bidang_ajar', 'tgl_bergabung', 'status', 'foto_id', 'santri_id'],
  Halaqah: ['nama', 'ustadz_id', 'tahun_ajaran'],
  KelasKitab: ['nama', 'level', 'pengajar_id', 'pengajar_nama'],
  AnggotaKelas: ['kelas_id', 'santri_id', 'nama'],
  Asrama: ['nama'],
  PembinaAsrama: ['asrama_id', 'pegawai_id'],
  SetoranHafalan: ['tanggal', 'santri_id', 'jenis', 'surah_awal:n', 'ayat_awal:n', 'surah_akhir:n', 'ayat_akhir:n', 'jumlah:n', 'satuan', 'kelancaran', 'catatan'],
  UjianJuz: ['tanggal', 'santri_id', 'juz:n', 'jenis', 'jumlah_salah:n', 'hasil', 'penguji_id'],
  SesiTaklim: ['tanggal', 'sesi', 'materi', 'kelas_id', 'pengajar_id', 'pengisi_nama'],
  LaporanKegiatan: ['tanggal', 'kegiatan', 'uraian', 'foto_id', 'asrama_id', 'waktu'],
  Absen: ['sumber', 'sesi_id', 'santri_id', 'status', 'keterangan'],
  CatatanSantri: ['tanggal', 'santri_id', 'isi', 'sifat', 'penulis_id', 'peran_penulis', 'penulis_nama'],
  JenisPelanggaran: ['nama', 'kategori', 'sanksi_baku'],
  Pelanggaran: ['tanggal', 'santri_id', 'jenis_id', 'kronologi', 'sanksi', 'tindak_lanjut', 'status_konfirmasi', 'dikonfirmasi_oleh', 'terkirim_wali:b', 'laporan_id', 'kategori', 'alasan_konfirmasi', 'dikonfirmasi_pada'],
  Tamu: ['tanggal', 'jam_datang', 'jam_pulang', 'nama', 'asal', 'keperluan', 'santri_id', 'no_hp'],
  JenisTagihan: ['nama', 'nominal_baku:n', 'periode'],
  Tagihan: ['santri_id', 'jenis_id', 'periode', 'nominal:n', 'potongan:n', 'jatuh_tempo', 'status', 'keterangan'],
  Pembayaran: ['tagihan_id', 'tanggal', 'jumlah:n', 'cara', 'bukti_id', 'catatan'],
  Pengaturan: ['kunci', 'nilai'],
  LogWA: ['waktu', 'tujuan', 'jenis', 'isi_tersamar', 'status', 'percobaan:n', 'ref_id', 'nama', 'dikirim_pada', 'keterangan'],
  LogAudit: ['waktu', 'akun_id', 'aksi', 'entitas', 'ref_id', 'alasan'],
  KontenLanding: ['bagian', 'judul', 'isi', 'gambar_id', 'urutan:n', 'tampil:b', 'jenis', 'label', 'tautan'],
  StrukturPengurus: ['nama', 'jabatan', 'atasan_id', 'foto_id', 'pegawai_id', 'urutan:n', 'tampil:b'],
  Alumni: ['nama', 'angkatan', 'capaian', 'kegiatan', 'izin_tampil:b', 'santri_id'],
  Foto: ['berkas_id', 'kecil_id', 'milik', 'milik_id', 'diarsipkan_pada', 'publik:b'],
  ArsipMedia: ['periode', 'status', 'jumlah:n', 'ukuran:n', 'log_sebelum', 'log_wa:n', 'log_audit:n', 'diunduh_pada', 'diunduh_oleh', 'dikonfirmasi_pada', 'dikonfirmasi_oleh', 'hapus_setelah', 'selesai_pada', 'dihapus:n', 'dipertahankan:n'],
  ArsipItem: ['arsip_id', 'foto_id', 'jenis', 'label', 'tanggal', 'ukuran:n', 'hasil'],
  SinkronTaklim: ['jenis', 'ref_id', 'unit', 'status', 'percobaan:n', 'versi', 'terakhir', 'galat']
});

/** Daftar kolom lengkap sebuah sheet: id, kolom khusus, lalu kolom dasar. */
function kolomSkema_(nama) {
  if (!Object.prototype.hasOwnProperty.call(SKEMA, nama)) throw new Error('Sheet tidak ada di skema: ' + nama);
  const khusus = SKEMA[nama].map(function (k) {
    const bagian = k.split(':');
    return { nama: bagian[0], tipe: bagian[1] || 't' };
  });
  const dasar = KOLOM_DASAR.map(function (k) { return { nama: k, tipe: 't' }; });
  return [{ nama: 'id', tipe: 't' }].concat(khusus, dasar);
}

/** Sheet yang dibuat di server Supreme. Server putra dan putri memakai seluruh skema. */
const SHEET_SUPREME = Object.freeze(['Akun', 'Pegawai', 'Pengaturan', 'LogWA', 'LogAudit', 'Foto',
  'KelasKitab', 'AnggotaKelas', 'SesiTaklim', 'Absen', 'CatatanSantri', 'SinkronTaklim']);

function sheetUnit_(unit) {
  return unit === 'supreme' ? SHEET_SUPREME.slice() : Object.keys(SKEMA);
}
