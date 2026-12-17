/**
 * Log audit: siapa melakukan apa dan kapan. Tidak pernah berisi password atau kode OTP.
 * Panggil di dalam lock.
 */
function catatAudit_(akunId, aksi, entitas, refId, alasan) {
  dbTambah_('LogAudit', [{
    waktu: sekarang_(), akun_id: akunId || '', aksi: aksi, entitas: entitas || '', ref_id: refId || '', alasan: alasan || ''
  }], akunId || 'sistem');
}
