/**
 * Kepemilikan data. Semua endpoint yang menyentuh data santri harus lewat fungsi di sini.
 */
function punyaPeran_(sesi, daftar) {
  return daftar.some(function (p) { return sesi.peran.indexOf(p) !== -1; });
}

/** Santri aktif yang diampu pegawai menurut jenis tugas: 'tahfizh', 'taklim', atau 'asrama'. */
function santriTugas_(sesi, tugas) {
  const aktif = unit_() === 'supreme'
    ? Object.keys(petaSantriAktif_()).map(function (id) { return petaSantriAktif_()[id]; })
    : dbSemua_('Santri').filter(function (s) { return s.status === 'Aktif'; });
  if (tugas === 'tahfizh') {
    if (!punyaPeran_(sesi, ['ustadz_tahfizh'])) throw galatDitolak_();
    const milik = {};
    dbSemua_('Halaqah').forEach(function (h) { if (h.ustadz_id === sesi.pegawaiId) milik[h.id] = true; });
    return aktif.filter(function (s) { return milik[s.halaqah_id]; });
  }
  if (tugas === 'taklim') {
    if (!punyaPeran_(sesi, ['ustadz_taklim'])) throw galatDitolak_();
    const kelas = {};
    dbSemua_('KelasKitab').forEach(function (k) { if (k.pengajar_id === sesi.pegawaiId) kelas[k.id] = true; });
    const anggota = {};
    dbSemua_('AnggotaKelas').forEach(function (a) { if (kelas[a.kelas_id]) anggota[a.santri_id] = true; });
    return aktif.filter(function (s) { return anggota[s.id]; });
  }
  if (tugas === 'asrama') {
    if (!punyaPeran_(sesi, ['musyrif'])) throw galatDitolak_();
    const asrama = {};
    dbSemua_('PembinaAsrama').forEach(function (p) { if (p.pegawai_id === sesi.pegawaiId) asrama[p.asrama_id] = true; });
    return aktif.filter(function (s) { return asrama[s.asrama_id]; });
  }
  throw new GalatApp('Permintaan tidak valid.', 'TIDAK_VALID');
}

/** { santriId: true } untuk semua santri yang boleh dilihat pemilik sesi (selain Admin). */
function santriTerlihat_(sesi) {
  const peta = {};
  sesi.anak.forEach(function (id) { peta[id] = true; });
  [['tahfizh', ['ustadz_tahfizh']], ['taklim', ['ustadz_taklim']], ['asrama', ['musyrif']]]
    .forEach(function (t) {
      if (punyaPeran_(sesi, t[1])) santriTugas_(sesi, t[0]).forEach(function (s) { peta[s.id] = true; });
    });
  return peta;
}

function galatDitolak_() {
  return new GalatApp('Anda tidak punya akses untuk tindakan ini.', 'DITOLAK');
}

/** Daftar santri binaan untuk portal ustadz dan musyrif. Tanpa data wali atau alamat. */
function apiBinaan_(konteks, data) {
  const halaqah = petaHalaqahTampil_();
  const asrama = petaAsramaTampil_();
  return santriTugas_(konteks.sesi, String(data.tugas || ''))
    .map(function (s) {
      return {
        id: s.id, nama: s.nama, fotoId: s.foto_id,
        sub: [halaqah[s.halaqah_id], asrama[s.asrama_id]].filter(Boolean).join(' · ')
      };
    })
    .sort(function (a, b) { return a.nama.localeCompare(b.nama, 'id'); });
}
