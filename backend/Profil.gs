/** Profil yang dilihat selain oleh form Admin. Nomor WhatsApp wali tidak pernah ikut di sini. */
function apiSantriProfil_(konteks, data) {
  const id = String(data.id || '');
  const admin = punyaPeran_(konteks.sesi, ['admin']);
  // Ditolak dengan pesan yang sama baik data ada maupun tidak.
  if (!admin && !santriTerlihat_(konteks.sesi)[id]) throw galatDitolak_();
  const s = dbCari_('Santri', id);
  if (!s) throw galatDitolak_();
  const kelas = petaNama_('KelasKitab');
  const milik = dbSemua_('AnggotaKelas').filter(function (a) { return a.santri_id === id && kelas[a.kelas_id]; });
  return Object.assign(salin_(s, ['nis', 'nama', 'panggilan', 'tempat_lahir', 'tgl_lahir', 'alamat', 'angkatan', 'status', 'total_juz']), {
    fotoId: s.foto_id,
    halaqah: petaNama_('Halaqah')[s.halaqah_id] || '',
    asrama: petaNama_('Asrama')[s.asrama_id] || '',
    kelas: milik.map(function (a) { return kelas[a.kelas_id]; })
  });
}

/** Biodata pegawai yang sedang masuk. */
function apiProfilSaya_(konteks) {
  const p = dbCari_('Pegawai', konteks.sesi.pegawaiId);
  const supreme = unit_() === 'supreme'; // Supreme tidak punya halaqah, kelas kitab, atau asrama
  const asrama = supreme ? {} : petaNama_('Asrama');
  return Object.assign(salin_(p, ['nama', 'gelar', 'tempat_lahir', 'tgl_lahir', 'alamat', 'no_wa', 'pendidikan_terakhir', 'hafalan_juz', 'bidang_ajar', 'tgl_bergabung', 'status']), {
    fotoId: fotoPegawai_(p),
    halaqah: supreme ? [] : dbSemua_('Halaqah').filter(function (h) { return h.ustadz_id === p.id; }).map(function (h) { return h.nama; }),
    kelas: supreme ? [] : dbSemua_('KelasKitab').filter(function (k) { return k.pengajar_id === p.id; }).map(function (k) { return k.nama; }),
    asrama: supreme ? [] : dbSemua_('PembinaAsrama').filter(function (x) { return x.pegawai_id === p.id && asrama[x.asrama_id]; }).map(function (x) { return asrama[x.asrama_id]; })
  });
}

/** Pegawai hanya boleh mengubah alamatnya sendiri; nama, nomor, dan peran milik Admin. */
function apiAlamatSimpan_(konteks, data) {
  const ubah = {};
  ubah[konteks.sesi.pegawaiId] = { alamat: teks_(data, 'alamat', 'Alamat', { maks: 300, baris: true }) };
  dbUbah_('Pegawai', ubah, konteks.sesi.akunId);
  catatAudit_(konteks.sesi.akunId, 'ubah_alamat', 'Pegawai', konteks.sesi.pegawaiId);
  selesaiUbah_(['induk']);
  return true;
}
