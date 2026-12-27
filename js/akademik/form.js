/* Isian setoran, absen, dan catatan; dipakai halaman ustadz dan koreksi Admin. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const wajib = html`<span class="text-bahaya" aria-hidden="true">*</span>`;

  /** Batas tanggal mengikuti server: tidak di masa depan; ustadz paling lama 31 hari ke belakang. */
  const isianTanggal = (id, nilai, { dibuat, admin }) => {
    const maks = dibuat ? dibuat.slice(0, 10) : A.hariIni();
    return html`<div><label class="label-isian" for="${id}">Tanggal ${wajib}</label>
      <input type="date" id="${id}" name="tanggal" class="isian" value="${nilai || A.hariIni()}" max="${maks}" ${admin ? '' : html`min="${A.geserHari(maks, -31)}"`} required></div>`;
  };

  const pilihan = (nama, label, daftar, terpilih, kelas = '') => html`<div>
    <span class="label-isian" id="label-${nama}">${label} ${wajib}</span>
    <div class="pilih-satu ${kelas}" role="radiogroup" aria-labelledby="label-${nama}">${daftar.map(([nilai, teks]) => html`
      <label><input type="radio" class="sr-only" name="${nama}" value="${nilai}" ${nilai === terpilih ? 'checked' : ''}><span data-nilai-pilihan="${nilai}">${teks}</span></label>`)}</div></div>`;

  const pilihSantri = (id, santri, terpilih) => html`<div><label class="label-isian" for="${id}">Santri ${wajib}</label>
    <select id="${id}" name="santri_id" class="isian">
      <option value="">Pilih santri</option>
      ${A.opsi(santri.map((s) => [s.id, s.nama + (s.halaqah ? ' · ' + s.halaqah : '')]), terpilih)}
    </select></div>`;

  /* ---------- Setoran ---------- */
  const opsiSurah = (terpilih) => html`<option value="">Pilih surah</option>${App.SURAH.map(([nama], i) =>
    html`<option value="${i + 1}" ${i + 1 === terpilih ? 'selected' : ''}>${i + 1}. ${nama}</option>`)}`;

  const surahAyat = (awalan, ujung, label, surah, ayat) => html`<div class="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
    <div><label class="label-isian" for="${awalan}-surah-${ujung}">Surah ${label} ${wajib}</label>
      <select id="${awalan}-surah-${ujung}" name="surah_${ujung}" class="isian" data-surah="${ujung}">${opsiSurah(surah)}</select></div>
    <div><label class="label-isian" for="${awalan}-ayat-${ujung}">Ayat ${label} ${wajib}</label>
      <input type="number" id="${awalan}-ayat-${ujung}" name="ayat_${ujung}" class="isian text-center" inputmode="numeric" min="1"
        ${surah ? html`max="${App.SURAH[surah - 1][1]}" placeholder="1–${App.SURAH[surah - 1][1]}"` : ''} value="${ayat || ''}"></div>
  </div>`;

  A.isianSetoran = (awalan, s = {}, opsi = {}) => html`
    <div class="grid grid-cols-2 gap-3">
      ${isianTanggal(awalan + '-tanggal', s.tanggal, { dibuat: s.dibuat, admin: opsi.admin })}
      <div><span class="label-isian">Jenis Setoran</span><p class="isian-tetap">Ziyadah${ui.ikon('lock', 'size-4')}</p></div>
    </div>
    ${surahAyat(awalan, 'awal', 'Awal', s.sa, s.aa)}
    ${surahAyat(awalan, 'akhir', 'Akhir', s.sk, s.ak)}
    <div class="grid grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-3">
      <div><label class="label-isian" for="${awalan}-jumlah">Jumlah ${wajib}</label>
        <input type="text" id="${awalan}-jumlah" name="jumlah" class="isian text-center" inputmode="decimal" maxlength="5" value="${s.jumlah ? String(s.jumlah).replace('.', ',') : ''}"></div>
      ${pilihan('satuan', 'Satuan', [['baris', 'Baris'], ['halaman', 'Halaman']], s.satuan || 'baris', 'kolom-2')}
    </div>
    ${pilihan('kelancaran', 'Kelancaran', ['Lancar', 'Cukup', 'Kurang'].map((x) => [x, x]), s.kelancaran, 'kolom-3')}
    <div><label class="label-isian" for="${awalan}-catatan">Catatan (opsional)</label>
      <textarea id="${awalan}-catatan" name="catatan" class="isian" rows="2" maxlength="500" placeholder="Catatan tajwid atau makhraj">${s.catatan || ''}</textarea></div>`;

  /** Surah akhir mengikuti surah awal sampai diubah sendiri; batas ayat menyesuaikan surah. */
  A.pasangSurah = (form) => {
    const awal = form.querySelector('[data-surah="awal"]');
    const akhir = form.querySelector('[data-surah="akhir"]');
    let sebelum = awal.value;
    const batas = (pilih) => {
      const ayat = form.querySelector('[name="ayat_' + pilih.dataset.surah + '"]');
      if (pilih.value) {
        ayat.max = App.SURAH[pilih.value - 1][1];
        ayat.placeholder = '1–' + ayat.max;
      } else {
        ayat.removeAttribute('max');
        ayat.removeAttribute('placeholder');
      }
    };
    awal.addEventListener('change', () => {
      if (!akhir.value || akhir.value === sebelum) { akhir.value = awal.value; batas(akhir); }
      sebelum = awal.value;
      batas(awal);
    });
    akhir.addEventListener('change', () => batas(akhir));
  };

  A.periksaSetoran = (n) => {
    if (!n.santri_id) return ['santri_id', 'Pilih santri.'];
    if (!n.tanggal) return ['tanggal', 'Tanggal wajib diisi.'];
    for (const [ujung, label] of [['awal', 'awal'], ['akhir', 'akhir']]) {
      const surah = Number(n['surah_' + ujung]);
      if (!surah) return ['surah_' + ujung, 'Pilih surah ' + label + '.'];
      const ayat = n['ayat_' + ujung];
      const maks = App.SURAH[surah - 1][1];
      if (!/^\d+$/.test(ayat) || +ayat < 1 || +ayat > maks) return ['ayat_' + ujung, 'Ayat ' + label + ' harus 1 sampai ' + maks + '.'];
    }
    if (n.surah_awal === n.surah_akhir && +n.ayat_akhir < +n.ayat_awal) return ['ayat_akhir', 'Ayat akhir tidak boleh sebelum ayat awal.'];
    const jumlah = String(n.jumlah).trim().replace(',', '.');
    if (n.satuan === 'baris' && (!/^\d+$/.test(jumlah) || +jumlah < 1 || +jumlah > 300)) return ['jumlah', 'Isi 1 sampai 300 baris.'];
    if (n.satuan === 'halaman' && (!/^\d+(\.5)?$/.test(jumlah) || +jumlah < 0.5 || +jumlah > 50)) return ['jumlah', 'Isi 0,5 sampai 50, kelipatan setengah.'];
    if (!n.kelancaran) return ['kelancaran', 'Pilih kelancaran.'];
    return null;
  };

  /** Bentuk baris daftar dari nilai formulir yang sudah diterima server. */
  A.setoranDari = (n, balasan, lama) => ({
    ...lama, id: balasan.id, tanggal: n.tanggal, santriId: n.santri_id, sa: +n.surah_awal, aa: +n.ayat_awal, sk: +n.surah_akhir, ak: +n.ayat_akhir,
    jumlah: Number(String(n.jumlah).replace(',', '.')), satuan: n.satuan, kelancaran: n.kelancaran, catatan: n.catatan.trim(),
    penulis: lama ? lama.penulis : App.sesi.ambil().nama, dibuat: lama ? lama.dibuat : A.sekarangIso(), ubahSampai: balasan.ubahSampai
  });

  /* ---------- Bagian khusus koreksi Admin ---------- */
  const tercatat = (teks) => html`<div class="tercatat">${ui.ikon('history')}<span><small>Data tercatat saat ini</small>${teks}</span></div>`;
  A.isianAlasan = (awalan) => html`<div><label class="label-isian" for="${awalan}-alasan">Alasan Koreksi ${wajib}</label>
    <textarea id="${awalan}-alasan" name="alasan" class="isian" rows="2" maxlength="200" aria-describedby="${awalan}-bantu"></textarea>
    <p class="mt-1.5 text-sm text-teks-2" id="${awalan}-bantu">Wajib diisi. Perubahan dicatat di Log Audit.</p></div>`;
  A.periksaAlasan = (n) => (String(n.alasan || '').trim().length < 5 ? ['alasan', 'Tulis alasan minimal 5 karakter.'] : null);

  /** Dialog ubah setoran. admin: koreksi dengan alasan. */
  A.dialogSetoran = ({ baris, santri, admin, sukses }) => {
    const nama = (santri.find((x) => x.id === baris.santriId) || {}).nama || baris.santri || '';
    const daftar = santri.some((x) => x.id === baris.santriId) ? santri : [{ id: baris.santriId, nama }, ...santri];
    const d = App.adminUmum.formDialog({
      judul: admin ? 'Koreksi Setoran Hafalan' : 'Ubah Setoran',
      simpan: admin ? 'Simpan Koreksi' : 'Simpan',
      isi: html`${admin ? tercatat([nama, A.hafalan(baris), A.jumlah(baris)].join(' · ')) : ''}
        ${pilihSantri('ubah-santri', daftar, baris.santriId)}
        ${A.isianSetoran('ubah', baris, { admin })}
        ${admin ? A.isianAlasan('ubah') : ''}`,
      periksa: (n) => A.periksaSetoran(n) || (admin ? A.periksaAlasan(n) : null),
      kirim: (n, reqId) => App.api.tulis('setoranSimpan', { ...n, id: baris.id }, { reqId }),
      sukses: (r, n) => {
        ui.toast(admin ? 'Koreksi tersimpan.' : 'Setoran diperbarui.');
        sukses(A.setoranDari(n, r.data, baris), n);
      }
    });
    A.pasangSurah(d.querySelector('form'));
    return d;
  };

  /* ---------- Catatan ---------- */
  A.catatanDari = (n, balasan, lama, santri) => ({
    ...lama, id: balasan.id, tanggal: n.tanggal, santriId: n.santri_id, sifat: n.sifat, isi: n.isi.trim(),
    santri: (santri.find((x) => x.id === n.santri_id) || {}).nama || (lama && lama.santri) || '',
    penulis: lama ? lama.penulis : App.sesi.ambil().nama, dibuat: lama ? lama.dibuat : A.sekarangIso(), ubahSampai: balasan.ubahSampai
  });

  /** Dialog tambah (tanpa baris) atau ubah catatan. */
  A.dialogCatatan = ({ baris, santri, santriId, tugas, admin, sukses }) => {
    const lama = baris || null;
    const daftar = !lama || santri.some((x) => x.id === lama.santriId) ? santri : [{ id: lama.santriId, nama: lama.santri }, ...santri];
    return App.adminUmum.formDialog({
      judul: admin ? 'Koreksi Catatan' : lama ? 'Ubah Catatan' : 'Catatan Baru',
      simpan: admin ? 'Simpan Koreksi' : 'Simpan',
      isi: html`${admin ? tercatat([lama.santri, lama.sifat, A.tanggal(lama.tanggal)].join(' · ')) : ''}
        ${pilihSantri('catatan-santri', daftar, lama ? lama.santriId : santriId)}
        ${isianTanggal('catatan-tanggal', lama && lama.tanggal, { dibuat: lama && lama.dibuat, admin })}
        <div><label class="label-isian" for="catatan-sifat">Sifat Catatan ${wajib}</label>
          <select id="catatan-sifat" name="sifat" class="isian"><option value="">Pilih sifat catatan</option>${A.opsi(A.SIFAT.map((x) => [x, x]), lama && lama.sifat)}</select></div>
        <div><label class="label-isian" for="catatan-isi">Isi Catatan ${wajib}</label>
          <textarea id="catatan-isi" name="isi" class="isian" rows="4" maxlength="500" placeholder="Perkembangan adab, tahsin, atau kedisiplinan santri">${lama ? lama.isi : ''}</textarea>
          <p class="mt-1.5 text-sm text-teks-2">Catatan ini terlihat oleh wali santri beserta nama penulisnya.</p></div>
        ${admin ? A.isianAlasan('catatan') : ''}`,
      periksa: (n) => {
        if (!n.santri_id) return ['santri_id', 'Pilih santri.'];
        if (!n.tanggal) return ['tanggal', 'Tanggal wajib diisi.'];
        if (!n.sifat) return ['sifat', 'Pilih sifat catatan.'];
        if (!n.isi.trim()) return ['isi', 'Isi catatan wajib diisi.'];
        return admin ? A.periksaAlasan(n) : null;
      },
      kirim: (n, reqId) => App.api.tulis('catatanSimpan', { ...n, id: lama ? lama.id : undefined, tugas }, { reqId }),
      sukses: (r, n) => {
        ui.toast(admin ? 'Koreksi tersimpan.' : 'Catatan tersimpan.');
        sukses(A.catatanDari(n, r.data, lama, santri));
      }
    });
  };

  /* ---------- Absen ---------- */
  /** baris = [{ id, nama, nis, fotoId, status, ket }]; kolom '' untuk satu lajur (dalam dialog). */
  A.isianKehadiran = (baris, kolom = 'lg:grid-cols-2') => html`<ul class="grid gap-3 ${kolom}">${baris.map((b) => html`
    <li class="kartu grid content-start gap-3" data-hadir="${b.id}">
      ${ui.identitas({ nama: b.nama, sub: b.nis ? 'NIS ' + b.nis : '', fotoId: b.fotoId })}
      <div class="pilih-satu kolom-4 pilih-status" role="radiogroup" aria-label="Kehadiran ${b.nama}">${A.STATUS.map((s) => html`
        <label><input type="radio" class="sr-only" name="status:${b.id}" value="${s}" ${s === b.status ? 'checked' : ''}><span class="status-${s}">${s}</span></label>`)}</div>
      <div data-ket ${b.status === 'Hadir' ? 'hidden' : ''}>
        <input type="text" name="ket:${b.id}" class="isian" maxlength="200" value="${b.ket || ''}" placeholder="Keterangan (opsional)" aria-label="Keterangan untuk ${b.nama}"></div>
    </li>`)}</ul>`;

  /** Tampilkan isian keterangan bagi yang tidak hadir dan hitung ulang ringkasan. */
  A.pasangKehadiran = (wadah, hitung) => {
    wadah.addEventListener('change', (e) => {
      if (!e.target.name || !e.target.name.startsWith('status:')) return;
      e.target.closest('[data-hadir]').querySelector('[data-ket]').hidden = e.target.value === 'Hadir';
      hitung();
    });
  };
  A.bacaKehadiran = (wadah) => [...wadah.querySelectorAll('[data-hadir]')].map((li) => ({
    santri_id: li.dataset.hadir,
    status: li.querySelector('input[type="radio"]:checked').value,
    keterangan: li.querySelector('[data-ket] input').value
  }));

  A.isianSesi = (awalan, s, { kelas, admin }) => html`
    ${kelas}
    <div class="grid grid-cols-2 gap-3">
      ${isianTanggal(awalan + '-tanggal', s.tanggal, { dibuat: s.dibuat, admin })}
      <div><label class="label-isian" for="${awalan}-sesi">Sesi ${wajib}</label>
        <select id="${awalan}-sesi" name="sesi" class="isian"><option value="">Pilih sesi</option>${A.opsi(A.SESI.map((x) => [x, x]), s.sesi)}</select></div>
    </div>
    <div><label class="label-isian" for="${awalan}-materi">Materi ${wajib}</label>
      <input type="text" id="${awalan}-materi" name="materi" class="isian" maxlength="150" value="${s.materi || ''}" placeholder="Kitab dan bab yang diajarkan"></div>`;

  A.periksaSesi = (n) => {
    if (!n.tanggal) return ['tanggal', 'Tanggal wajib diisi.'];
    if (!n.sesi) return ['sesi', 'Pilih sesi.'];
    if (!n.materi.trim()) return ['materi', 'Materi wajib diisi.'];
    return null;
  };
})();
