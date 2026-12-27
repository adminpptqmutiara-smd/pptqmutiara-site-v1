/* Bagian bersama kesantrian: kartu dan isian pelanggaran, keputusan pelanggaran berat, tamu, dan foto kegiatan.
   Dipakai portal Musyrif dan koreksi Admin. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const { formDialog } = App.adminUmum;
  const K = (App.kesantrian = App.kesantrian || {});

  const wajib = html`<span class="text-bahaya" aria-hidden="true">*</span>`;
  const MENUNGGU = 'Menunggu Konfirmasi';
  K.MENUNGGU = MENUNGGU;
  K.KATEGORI = ['Ringan', 'Sedang', 'Berat'];
  K.TINDAK = ['Sedang Dibina', 'Selesai Dibina'];

  const tercatat = (teks) => html`<div class="tercatat">${ui.ikon('history')}<span><small>Data tercatat saat ini</small>${teks}</span></div>`;
  /** Sisa waktu ubah dalam jam atau menit. */
  const sisaWaktu = (sampai) => {
    const menit = Math.floor((Date.parse(sampai) - Date.now()) / 60000);
    return menit >= 60 ? Math.floor(menit / 60) + ' jam' : Math.max(1, menit) + ' menit';
  };
  const waktuCatat = (p) => A.tanggal(p.tanggal) + (String(p.dibuat || '').startsWith(p.tanggal) ? ', ' + A.jam(p.dibuat) : '');

  /* ---------- Kartu pelanggaran ---------- */
  K.tampilDiWali = (p) => p.status === 'Disetujui' || p.status === 'Tidak Perlu';
  K.badgeTampil = (p) => (K.tampilDiWali(p) ? ui.badge('Tampil di Wali', 'hijau', 'eye') : ui.badge(p.status));

  const keputusan = (p) => {
    if (p.status === MENUNGGU) {
      return ui.peringatan('kuning', 'Belum tampil di portal wali dan WhatsApp belum dikirim sampai disetujui Mudir.', 'hourglass');
    }
    if (p.status === 'Ditolak') {
      return ui.peringatan('merah', 'Ditolak oleh ' + p.konfirmator + ': ' + p.alasan);
    }
    if (p.status === 'Disetujui') {
      return html`<p class="text-sm text-teks-2">Disetujui ${p.konfirmator} · ${p.terkirim ? 'WhatsApp terkirim' : 'WhatsApp belum terkirim'}</p>`;
    }
    return '';
  };

  K.kartuPelanggaran = (p, { aksi, penulis = true } = {}) => html`
    <li class="kartu kartu-pelanggaran tingkat-${p.kategori}" data-pelanggaran="${p.id}">
      <div class="flex items-start justify-between gap-2">
        <span class="min-w-0">${ui.identitas({ nama: p.santri, sub: [p.nis ? 'NIS ' + p.nis : '', p.asrama].filter(Boolean).join(' · '), fotoId: p.fotoId })}</span>
        ${aksi || ''}
      </div>
      <div class="flex flex-wrap items-center gap-2">${ui.badge(p.kategori)}${K.badgeTampil(p)}<span class="text-sm text-teks-2">${waktuCatat(p)}</span></div>
      <div class="kutipan grid gap-1">
        <p class="text-xs font-semibold text-teks-2">Bentuk Pelanggaran</p>
        <p class="text-base font-semibold">${p.jenis}</p>
        <p>${p.kronologi}</p>
      </div>
      ${p.sanksi ? html`<p class="text-sm wrap-anywhere"><strong>Tindakan Pembinaan:</strong> <span class="whitespace-pre-line">${p.sanksi}</span></p>` : ''}
      ${keputusan(p)}
      <div class="flex flex-wrap items-center justify-between gap-2 border-t border-garis pt-3 text-sm">
        ${ui.badge(p.tindak, p.tindak === 'Selesai Dibina' ? 'hijau' : 'ungu', p.tindak === 'Selesai Dibina' ? 'check' : 'circle-dashed')}
        <span class="text-teks-2">${A.bisaUbah(p.ubahSampai) ? 'Sisa waktu ubah: ' + sisaWaktu(p.ubahSampai)
          : [penulis ? 'Oleh ' + p.penulis : '', p.laporan ? 'dari ' + p.laporan : ''].filter(Boolean).join(' · ')}</span>
      </div>
    </li>`;

  /* ---------- Isian pelanggaran ---------- */
  const barisPilih = (s, mati) => html`
    <button type="button" class="baris-pilih" data-pilih-santri="${s.id}" ${mati ? 'disabled' : ''}>
      ${ui.identitas({ nama: s.nama, sub: [s.asrama, s.nis ? 'NIS ' + s.nis : ''].filter(Boolean).join(' · '), fotoId: s.fotoId, ukuran: 32 })}
      ${mati ? html`<span class="text-xs font-semibold text-bahaya">Tidak dapat memilih diri sendiri</span>` : ''}
    </button>`;

  /** Pemilih santri dengan pencarian; nilainya disimpan di isian tersembunyi santri_id. */
  function pasangPemilih(form, santri, diri, awal) {
    const nilai = form.querySelector('[name="santri_id"]');
    const terpilih = form.querySelector('[data-terpilih]');
    const pemilih = form.querySelector('[data-pemilih]');
    const cari = pemilih.querySelector('[data-cari-santri]');
    const daftar = pemilih.querySelector('[data-pilihan]');
    const gambar = () => {
      const q = cari.value.trim().toLowerCase();
      const cocok = santri.filter((s) => !q || (s.nama + ' ' + (s.nis || '')).toLowerCase().includes(q));
      App.pasang(daftar, cocok.length ? cocok.slice(0, 40).map((s) => barisPilih(s, s.id === diri))
        : html`<p class="py-3 text-center text-sm text-teks-2">Tidak ada nama yang cocok.</p>`);
    };
    const pilih = (id) => {
      const s = santri.find((x) => x.id === id && x.id !== diri);
      nilai.value = s ? s.id : '';
      terpilih.hidden = !s;
      pemilih.hidden = !!s;
      App.pasang(terpilih, s ? html`<div class="santri-terpilih">
        ${ui.identitas({ nama: s.nama, sub: [s.asrama, s.nis ? 'NIS ' + s.nis : ''].filter(Boolean).join(' · '), fotoId: s.fotoId })}
        <button type="button" class="tombol tombol-garis tombol-kecil" data-ganti-santri>Ganti</button></div>` : '');
      if (!s) gambar();
      nilai.dispatchEvent(new Event('input', { bubbles: true }));
    };
    cari.addEventListener('input', App.adminUmum.tunda(gambar));
    cari.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
    form.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pilih-santri]');
      if (b) return pilih(b.dataset.pilihSantri);
      if (e.target.closest('[data-ganti-santri]')) { pilih(''); cari.focus(); }
    });
    pilih(awal || '');
  }

  /**
   * Dialog catat (tanpa baris) atau ubah pelanggaran.
   * laporan: { id, tanggal, label } bila dicatat dari laporan kegiatan. admin: koreksi dengan alasan.
   */
  K.dialogPelanggaran = ({ baris, santri, jenis, diri, laporan, santriId, admin, sukses, basi }) => {
    const lama = baris || null;
    const tautan = lama ? lama.laporanId : laporan ? laporan.id : '';
    const tanggalTetap = tautan ? (lama ? lama.tanggal : laporan.tanggal) : '';
    const daftar = [...santri];
    if (lama && !daftar.some((s) => s.id === lama.santriId)) daftar.unshift({ id: lama.santriId, nama: lama.santri, nis: lama.nis, asrama: lama.asrama, fotoId: lama.fotoId });
    // Jenis yang sudah disembunyikan Admin tetap tampil pada catatan lamanya; tingkatnya seperti saat dicatat.
    const pilihanJenis = lama
      ? [{ id: lama.jenisId, nama: lama.jenis, kategori: lama.kategori, sanksi: '' }, ...jenis.filter((j) => j.id !== lama.jenisId)]
      : jenis;
    const maks = lama && lama.dibuat ? lama.dibuat.slice(0, 10) : A.hariIni();

    const d = formDialog({
      judul: admin ? 'Koreksi Pelanggaran' : lama ? 'Ubah Pelanggaran' : 'Catat Pelanggaran',
      simpan: admin ? 'Simpan Koreksi' : 'Simpan',
      isi: html`${admin ? tercatat([lama.santri, lama.jenis, A.tanggal(lama.tanggal)].join(' · ')) : ''}
        ${lama && lama.status === 'Ditolak' ? ui.peringatan('merah', 'Ditolak: ' + lama.alasan + ' Ubah isinya untuk mengajukan lagi.') : ''}
        <div><span class="label-isian">Santri ${wajib}</span>
          <input type="hidden" name="santri_id">
          <div data-terpilih hidden></div>
          <div class="grid gap-2" data-pemilih>
            <input type="search" class="isian" data-cari-santri placeholder="Cari nama santri" aria-label="Cari nama santri" autocomplete="off">
            <div class="daftar-pilih max-h-48" data-pilihan></div>
          </div></div>
        <div><label class="label-isian" for="plg-jenis">Jenis Pelanggaran ${wajib}</label>
          <select id="plg-jenis" name="jenis_id" class="isian"><option value="">Pilih jenis pelanggaran</option>
            ${K.KATEGORI.map((k) => {
              const isi = pilihanJenis.filter((j) => j.kategori === k);
              return isi.length ? html`<optgroup label="${k}">${A.opsi(isi.map((j) => [j.id, j.nama]), lama && lama.jenisId)}</optgroup>` : '';
            })}
          </select></div>
        ${!pilihanJenis.length ? ui.peringatan('kuning', 'Daftar jenis pelanggaran masih kosong. Minta Admin mengisinya di Data Induk.', 'info') : ''}
        <div data-tingkat></div>
        <div>${tanggalTetap
          ? html`<span class="label-isian">Tanggal</span><input type="hidden" name="tanggal" value="${tanggalTetap}">
              <p class="isian-tetap">${A.tanggal(tanggalTetap)}${ui.ikon('lock', 'size-4')}</p>
              <p class="mt-1.5 text-sm text-teks-2">Mengikuti laporan kegiatan.</p>`
          : html`<label class="label-isian" for="plg-tanggal">Tanggal ${wajib}</label>
              <input type="date" id="plg-tanggal" name="tanggal" class="isian" value="${lama ? lama.tanggal : A.hariIni()}" max="${maks}" ${admin ? '' : html`min="${A.geserHari(maks, -31)}"`}>`}</div>
        <div><label class="label-isian" for="plg-kronologi">Kronologi Kejadian ${wajib}</label>
          <textarea id="plg-kronologi" name="kronologi" class="isian" rows="3" maxlength="1000" placeholder="Tulis apa adanya: kapan, di mana, apa yang terjadi">${lama ? lama.kronologi : ''}</textarea>
          <p class="mt-1.5 text-sm text-teks-2">Terlihat wali di portal; tidak dikirim lewat WhatsApp.</p></div>
        <div><label class="label-isian" for="plg-sanksi">Tindakan Pembinaan / Sanksi</label>
          <textarea id="plg-sanksi" name="sanksi" class="isian" rows="2" maxlength="300">${lama ? lama.sanksi : ''}</textarea></div>
        <div><span class="label-isian" id="label-tindak">Status Pembinaan ${wajib}</span>
          <div class="pilih-satu kolom-2" role="radiogroup" aria-labelledby="label-tindak">${K.TINDAK.map((t) => html`
            <label><input type="radio" class="sr-only" name="tindak_lanjut" value="${t}" ${t === (lama ? lama.tindak : K.TINDAK[0]) ? 'checked' : ''}><span>${t}</span></label>`)}</div></div>
        ${tautan && !lama ? html`<input type="hidden" name="laporan_id" value="${tautan}">` : ''}
        ${admin ? A.isianAlasan('plg') : ''}`,
      periksa: (n) => {
        if (!n.santri_id) return ['santri_id', 'Pilih santri.'];
        if (!n.jenis_id) return ['jenis_id', 'Pilih jenis pelanggaran.'];
        if (!n.tanggal) return ['tanggal', 'Tanggal wajib diisi.'];
        if (!n.kronologi.trim()) return ['kronologi', 'Kronologi wajib diisi.'];
        return admin ? A.periksaAlasan(n) : null;
      },
      kirim: async (n, reqId) => {
        const r = await App.api.tulis('pelanggaranSimpan', { ...n, id: lama ? lama.id : undefined }, { reqId });
        if (!r.success && (r.code === 'SUDAH_ADA' || r.code === 'TIDAK_ADA') && basi) basi();
        return r;
      },
      sukses: (r, n) => {
        const s = daftar.find((x) => x.id === n.santri_id) || {};
        const j = pilihanJenis.find((x) => x.id === n.jenis_id) || {};
        const sama = lama && r.data.status === lama.status;
        ui.toast(r.data.status === MENUNGGU && !sama ? 'Tersimpan. Menunggu keputusan Mudir.'
          : r.data.status === 'Tidak Perlu' && !sama ? 'Tersimpan dan tampil di portal wali.' : 'Perubahan tersimpan.');
        sukses({
          ...lama, id: r.data.id, tanggal: r.data.tanggal, santriId: n.santri_id, santri: s.nama || '', nis: s.nis || '', fotoId: s.fotoId || '', asrama: s.asrama || '',
          jenisId: n.jenis_id, jenis: j.nama || '', kategori: r.data.kategori, kronologi: n.kronologi.trim(), sanksi: n.sanksi.trim(), tindak: n.tindak_lanjut,
          status: r.data.status, alasan: sama ? lama.alasan : '', konfirmator: sama ? lama.konfirmator : '', terkirim: sama ? lama.terkirim : false,
          sidik: sama ? lama.sidik : undefined, laporanId: tautan, laporan: lama ? lama.laporan : laporan ? laporan.label : '',
          penulis: lama ? lama.penulis : App.sesi.ambil().nama, dibuat: lama ? lama.dibuat : A.sekarangIso(), ubahSampai: r.data.ubahSampai
        });
      }
    });

    const form = d.querySelector('form');
    pasangPemilih(form, daftar, admin ? '' : diri, lama ? lama.santriId : santriId);
    const pilih = form.querySelector('[name="jenis_id"]');
    const sanksi = form.querySelector('[name="sanksi"]');
    let otomatis = lama ? null : '';
    const tingkat = () => {
      const j = pilihanJenis.find((x) => x.id === pilih.value);
      App.pasang(form.querySelector('[data-tingkat]'), j ? html`<div class="grid gap-2">
        <p class="flex items-center gap-2 text-sm font-semibold">Tingkat: ${ui.badge(j.kategori)}</p>
        ${j.kategori === 'Berat' ? ui.peringatan('kuning', 'Perlu keputusan Mudir sebelum tampil di portal wali dan dikirim lewat WhatsApp.', 'triangle-alert') : ''}
      </div>` : '');
    };
    pilih.addEventListener('change', () => {
      const j = pilihanJenis.find((x) => x.id === pilih.value);
      // Sanksi baku mengisi sendiri selama belum diketik manual.
      if (j && (sanksi.value === otomatis || !sanksi.value)) { sanksi.value = j.sanksi || ''; otomatis = sanksi.value; }
      tingkat();
    });
    tingkat();
    return d;
  };

  /* ---------- Keputusan pelanggaran berat (hanya Mudir, lewat server Supreme) ---------- */
  const HASIL_WA = {
    antre: 'Disetujui. Pesan WhatsApp masuk antrean (dikirim pukul 07.00–20.00).',
    nonaktif: 'Disetujui dan tampil di portal wali. WhatsApp belum aktif; Admin dapat mengirim ulang dari menu Notifikasi WA.',
    tanpa_nomor: 'Disetujui dan tampil di portal wali. Nomor WhatsApp wali belum diisi.'
  };

  const MUDIR_UNIT = { putra: 'Putra', putri: 'Putri' };

  const dialogKeputusan = (p, setuju, { sukses, basi }) => formDialog({
    judul: setuju ? 'Setujui Pelanggaran Berat' : 'Tolak Pelanggaran Berat',
    simpan: setuju ? 'Setujui' : 'Tolak',
    ikon: setuju ? 'send' : 'undo-2',
    isi: html`<div class="tercatat">${ui.ikon('triangle-alert')}<span><small>${p.santri} · ${p.asrama} · ${A.tanggal(p.tanggal)}</small>${p.jenis}</span></div>
      ${setuju ? html`<p class="text-teks-2">Wali akan melihat catatan ini di portal dan menerima pesan WhatsApp.</p>`
        : html`<div><label class="label-isian" for="tolak-alasan">Alasan Penolakan ${wajib}</label>
            <textarea id="tolak-alasan" name="alasan" class="isian" rows="3" maxlength="200"></textarea>
            <p class="mt-1.5 text-sm text-teks-2">Alasan terlihat oleh Musyrif pencatat, tidak oleh wali.</p></div>`}`,
    periksa: (n) => (setuju ? null : A.periksaAlasan(n)),
    kirim: async (n, reqId) => {
      const r = await App.api.tulis('mudirPutusan', { unit: p.unit, id: p.idAsli, sidik: p.sidik, keputusan: setuju ? 'setuju' : 'tolak', alasan: n.alasan }, { reqId });
      // Isi sudah berubah atau diputus orang lain: tutup, lalu tampilkan data terbaru.
      if (!r.success && ['BERUBAH', 'SUDAH_ADA', 'TIDAK_ADA'].includes(r.code)) { ui.tutupDialog(); basi(); }
      return r;
    },
    sukses: (r, n) => {
      ui.toast(setuju ? HASIL_WA[r.data.wa] : 'Ditolak. Musyrif dapat memperbaiki catatannya.', setuju && r.data.wa !== 'antre' ? 'info' : 'sukses');
      sukses({ ...p, status: r.data.status, alasan: setuju ? '' : n.alasan.trim(), konfirmator: App.sesi.ambil().nama, terkirim: false, sidik: undefined, pratinjau: undefined });
    }
  });

  const kasus = (p) => html`
    <article class="grid gap-3" data-kasus="${p.id}">
      <section class="kartu grid gap-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="min-w-0">${ui.identitas({ nama: p.santri, sub: [p.nis ? 'NIS ' + p.nis : '', p.asrama].filter(Boolean).join(' · '), ukuran: 72 })}</span>
          ${ui.badge('Berat')}
        </div>
        ${ui.rincian([['Musyrif Pelapor', p.penulis], ['Waktu Kejadian', waktuCatat(p)], ['Sumber', p.laporan ? 'Laporan ' + p.laporan : 'Catatan langsung'], ['Status Pembinaan', p.tindak]])}
        <div class="grid gap-1"><h3 class="text-xs font-semibold text-teks-2">Bentuk Pelanggaran</h3><p class="peringatan peringatan-merah">${ui.ikon('triangle-alert')}<span>${p.jenis}</span></p></div>
        <div class="grid gap-1"><h3 class="text-xs font-semibold text-teks-2">Kronologi · hanya di portal, tidak lewat WhatsApp</h3><p class="kutipan">${p.kronologi}</p></div>
        <div class="grid gap-1"><h3 class="text-xs font-semibold text-teks-2">Tindakan Pembinaan / Sanksi</h3><p class="kutipan">${p.sanksi || '-'}</p></div>
      </section>
      ${p.pratinjau ? html`<section class="kartu grid gap-2">
        <h3 class="flex items-center gap-2 text-sm font-semibold">${ui.ikon('message-square')}Pratinjau Pesan WhatsApp Wali</h3>
        <p class="pesan-wa" data-pratinjau>${p.pratinjau}</p>
      </section>` : ''}
      <section class="grid gap-2 sm:grid-cols-2">
        <button type="button" class="tombol tombol-utama" data-putus="setuju">${ui.ikon('send')}<span>Setujui &amp; Kirim ke Wali Santri</span></button>
        <button type="button" class="tombol tombol-garis" data-putus="tolak">${ui.ikon('undo-2')}<span>Tolak &amp; Kembalikan ke Musyrif</span></button>
      </section>
    </article>`;

  /** Antrean kasus yang menunggu keputusan: pilih satu, periksa, lalu setujui atau tolak. */
  K.antreanKeputusan = (wadah, { sukses, basi }) => {
    let daftar = [];
    let dipilih = '';
    const gambar = () => {
      if (!daftar.length) {
        App.pasang(wadah, ui.kosong({ ikon: 'shield-check', judul: 'Tidak ada yang menunggu', teks: 'Semua pelanggaran berat sudah diputuskan.' }));
        return;
      }
      if (!daftar.some((p) => p.id === dipilih)) dipilih = daftar[0].id;
      App.pasang(wadah, html`<div class="grid gap-3">
        ${ui.peringatan('kuning', 'Pelanggaran berat tidak tampil di portal wali dan WhatsApp tidak dikirim sebelum Anda menyetujui.', 'shield-check')}
        <div class="grid gap-2">
          <h2 class="judul-bagian">Antrean Keputusan <span class="text-teks-2">(${daftar.length})</span></h2>
          <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">${daftar.map((p) => html`
            <button type="button" class="baris-pilih" data-antrean="${p.id}" aria-pressed="${p.id === dipilih}">
              ${ui.identitas({ nama: p.santri, sub: p.jenis + ' · ' + MUDIR_UNIT[p.unit] + ' · ' + A.tanggal(p.tanggal), ukuran: 32 })}
            </button>`)}</div>
        </div>
        ${kasus(daftar.find((p) => p.id === dipilih))}
      </div>`);
    };
    wadah.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.antrean) { dipilih = b.dataset.antrean; gambar(); return; }
      if (b.dataset.putus) dialogKeputusan(daftar.find((p) => p.id === dipilih), b.dataset.putus === 'setuju', { sukses, basi });
    });
    return {
      gambar(baris) {
        // Yang paling lama menunggu didahulukan.
        daftar = baris.filter((p) => p.status === MENUNGGU && p.sidik).sort((a, b) => String(a.dibuat).localeCompare(String(b.dibuat)));
        gambar();
      }
    };
  };

  /* ---------- Tamu ---------- */
  const menitSejak = (tanggal, jam) => Date.parse(tanggal + 'T' + jam + ':00+07:00') / 60000;
  /** "1 j 45 m" untuk kunjungan yang sudah selesai. */
  K.durasi = (t) => {
    if (!t.pulang) return '';
    const [hari, jam] = t.pulang.length > 5 ? t.pulang.split(' ') : [t.tanggal, t.pulang];
    const m = menitSejak(hari, jam) - menitSejak(t.tanggal, t.datang);
    if (!(m >= 0)) return '';
    return m >= 1440 ? Math.floor(m / 1440) + ' hari' : (m >= 60 ? Math.floor(m / 60) + ' j ' : '') + (m % 60) + ' m';
  };
  K.teksPulang = (t) => (t.pulang.length > 5 ? A.tanggal(t.pulang.slice(0, 10)) + ' ' + t.pulang.slice(11) : t.pulang);

  K.kartuTamu = (t, { aksi, tanggal } = {}) => html`
    <li class="kartu kartu-tamu ${t.pulang ? '' : 'masih-ada'}" data-tamu="${t.id}">
      <div class="flex items-start justify-between gap-2">
        <span class="min-w-0">${ui.identitas({ nama: t.nama, sub: t.asal, jenis: 'tamu' })}</span>
        ${t.pulang ? ui.badge('Selesai', 'abu', 'check') : ui.badge('Berkunjung', 'kuning', 'clock')}
      </div>
      <div class="kutipan"><p class="text-xs font-semibold text-teks-2">Keperluan</p><p>${t.keperluan}</p></div>
      ${t.santri ? html`<p class="flex items-start gap-2 text-sm">${ui.ikon('graduation-cap', 'size-4')}<span>Mengunjungi <strong>${t.santri}</strong></span></p>` : ''}
      <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
        <p class="flex items-center gap-2">${ui.ikon('clock', 'size-4')}<span>${tanggal && tanggal !== t.tanggal ? A.tanggal(t.tanggal) + ' · ' : ''}Datang <strong>${t.datang}</strong>${t.pulang ? html` · Pulang <strong>${K.teksPulang(t)}</strong>` : ''}</span></p>
        ${t.pulang && K.durasi(t) ? html`<span class="text-teks-2">Durasi ${K.durasi(t)}</span>` : ''}
        ${t.hp ? html`<p class="flex items-center gap-2">${ui.ikon('phone', 'size-4')}<span>${t.hp}</span></p>` : ''}
      </div>
      ${aksi ? html`<div class="flex flex-wrap justify-end gap-2 border-t border-garis pt-3">${aksi}</div>` : ''}
    </li>`;

  /** Dialog tamu baru (tanpa baris) atau ubah. */
  K.dialogTamu = ({ baris, santri, admin, sukses }) => {
    const lama = baris || null;
    const daftar = !lama || !lama.santriId || santri.some((s) => s.id === lama.santriId) ? santri : [{ id: lama.santriId, nama: lama.santri }, ...santri];
    const maks = lama && lama.dibuat ? lama.dibuat.slice(0, 10) : A.hariIni();
    const pulangLama = lama && lama.pulang ? (lama.pulang.length > 5 ? lama.pulang.split(' ') : [lama.tanggal, lama.pulang]) : ['', ''];
    const teks = (nama, label, nilai, panjang, contoh) => html`<div><label class="label-isian" for="tamu-${nama}">${label} ${wajib}</label>
      <input type="text" id="tamu-${nama}" name="${nama}" class="isian" maxlength="${panjang}" value="${nilai}" placeholder="${contoh}" autocomplete="off"></div>`;
    const d = formDialog({
      judul: admin ? 'Koreksi Data Tamu' : lama ? 'Ubah Data Tamu' : 'Tamu Baru',
      simpan: admin ? 'Simpan Koreksi' : 'Simpan',
      isi: html`${admin ? tercatat([lama.nama, A.tanggal(lama.tanggal), lama.datang].join(' · ')) : ''}
        ${teks('nama', 'Nama Tamu', lama ? lama.nama : '', 100, 'Nama lengkap')}
        ${teks('asal', 'Asal', lama ? lama.asal : '', 100, 'Kota atau instansi')}
        ${teks('keperluan', 'Keperluan', lama ? lama.keperluan : '', 200, 'Tujuan kunjungan')}
        <div class="grid grid-cols-2 gap-3">
          <div><label class="label-isian" for="tamu-tanggal">Tanggal ${wajib}</label>
            <input type="date" id="tamu-tanggal" name="tanggal" class="isian" value="${lama ? lama.tanggal : A.hariIni()}" max="${maks}" ${admin ? '' : html`min="${A.geserHari(maks, -31)}"`}></div>
          <div><label class="label-isian" for="tamu-datang">Jam Datang ${wajib}</label>
            <input type="time" id="tamu-datang" name="jam_datang" class="isian" value="${lama ? lama.datang : A.jam(A.sekarangIso())}"></div>
        </div>
        <div class="grid grid-cols-2 items-start gap-3">
          <div><label class="label-isian" for="tamu-pulang">Jam Pulang</label>
            <input type="time" id="tamu-pulang" name="jam_pulang" class="isian" value="${pulangLama[1]}"></div>
          <div data-hari-pulang ${pulangLama[1] ? '' : 'hidden'}><label class="label-isian" for="tamu-tgl-pulang">Tanggal Pulang</label>
            <input type="date" id="tamu-tgl-pulang" name="tanggal_pulang" class="isian" value="${pulangLama[0]}" max="${A.hariIni()}"></div>
        </div>
        <div><label class="label-isian" for="tamu-santri">Santri yang Dikunjungi (opsional)</label>
          <select id="tamu-santri" name="santri_id" class="isian"><option value="">Tidak ada</option>${A.opsi(daftar.map((s) => [s.id, s.nama]), lama && lama.santriId)}</select></div>
        <div><label class="label-isian" for="tamu-hp">Nomor HP (opsional)</label>
          <input type="tel" id="tamu-hp" name="no_hp" class="isian" inputmode="tel" maxlength="20" value="${lama ? lama.hp : ''}" placeholder="081234567890" autocomplete="off"></div>
        ${admin ? A.isianAlasan('tamu') : ''}`,
      periksa: (n) => {
        for (const [k, label] of [['nama', 'Nama tamu'], ['asal', 'Asal'], ['keperluan', 'Keperluan']]) if (!n[k].trim()) return [k, label + ' wajib diisi.'];
        if (!n.tanggal) return ['tanggal', 'Tanggal wajib diisi.'];
        if (!n.jam_datang) return ['jam_datang', 'Jam datang wajib diisi.'];
        const hari = n.tanggal_pulang || n.tanggal;
        if (n.jam_pulang && hari < n.tanggal) return ['tanggal_pulang', 'Tanggal pulang tidak boleh sebelum tanggal datang.'];
        if (n.jam_pulang && hari === n.tanggal && n.jam_pulang < n.jam_datang) return ['jam_pulang', 'Jam pulang tidak boleh sebelum jam datang.'];
        return admin ? A.periksaAlasan(n) : null;
      },
      kirim: (n, reqId) => App.api.tulis('tamuSimpan', { ...n, id: lama ? lama.id : undefined }, { reqId }),
      sukses: (r, n) => {
        ui.toast(admin ? 'Koreksi tersimpan.' : 'Data tamu tersimpan.');
        sukses({
          ...lama, id: r.data.id, tanggal: n.tanggal, datang: n.jam_datang, pulang: r.data.pulang, nama: n.nama.trim(), asal: n.asal.trim(),
          keperluan: n.keperluan.trim(), santriId: n.santri_id, santri: (daftar.find((s) => s.id === n.santri_id) || {}).nama || '', hp: n.no_hp.trim(),
          penulis: lama ? lama.penulis : App.sesi.ambil().nama, dibuat: lama ? lama.dibuat : A.sekarangIso(), ubahSampai: r.data.ubahSampai
        });
      }
    });
    const pulang = d.querySelector('[name="jam_pulang"]');
    const hari = d.querySelector('[data-hari-pulang]');
    pulang.addEventListener('input', () => {
      hari.hidden = !pulang.value;
      const isian = hari.querySelector('input');
      if (pulang.value && !isian.value) isian.value = d.querySelector('[name="tanggal"]').value;
    });
    return d;
  };

  /* ---------- Foto kegiatan ---------- */
  const SISI = 1280;
  const SASARAN_BYTE = 300 * 1024;

  /** Perkecil di perangkat: sisi terpanjang 1280 piksel, sekitar 300 KB, selalu JPEG. */
  K.kompresFoto = (berkas) => new Promise((selesai, gagal) => {
    if (!/^image\/(jpeg|png|webp)$/.test(berkas.type)) return gagal(new Error('Pakai foto berformat JPG, PNG, atau WebP.'));
    if (berkas.size > 25 * 1024 * 1024) return gagal(new Error('Ukuran foto terlalu besar. Maksimal 25 MB.'));
    const alamat = URL.createObjectURL(berkas);
    const img = new Image();
    img.onerror = () => { URL.revokeObjectURL(alamat); gagal(new Error('Foto tidak bisa dibuka. Pilih foto lain.')); };
    img.onload = () => {
      URL.revokeObjectURL(alamat);
      let sisi = Math.min(SISI, Math.max(img.naturalWidth, img.naturalHeight));
      // Turunkan mutu dulu; bila masih besar, baru perkecil ukurannya.
      for (let putaran = 0; putaran < 5; putaran++) {
        const skala = sisi / Math.max(img.naturalWidth, img.naturalHeight);
        const k = document.createElement('canvas');
        k.width = Math.round(img.naturalWidth * skala);
        k.height = Math.round(img.naturalHeight * skala);
        if (Math.min(k.width, k.height) < 100) return gagal(new Error('Foto terlalu kecil atau terlalu panjang. Pilih foto lain.'));
        const g = k.getContext('2d');
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, k.width, k.height);
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, 0, 0, k.width, k.height);
        for (const mutu of [0.82, 0.72, 0.62, 0.52]) {
          const url = k.toDataURL('image/jpeg', mutu);
          if ((url.length - 23) * 0.75 <= SASARAN_BYTE) return selesai({ url, foto: url.split(',')[1] });
        }
        sisi = Math.round(sisi * 0.82);
      }
      return gagal(new Error('Foto tidak bisa diperkecil. Pilih foto lain.'));
    };
    img.src = alamat;
  });

  /** Unggah foto satu laporan. Mengembalikan balasan server. */
  K.unggahFoto = async (laporanId, hasil, { alasan, reqId } = {}) => {
    const r = await App.api.tulis('kegiatanFoto', { id: laporanId, foto: hasil.foto, alasan }, { reqId });
    if (r.success) App.api.basi();
    return r;
  };

  /** Tampilkan foto laporan (privat, diambil lewat API) di dalam wadah. */
  K.tampilFoto = (wadah, fotoId) => {
    App.pasang(wadah, html`<div class="rangka h-48"></div>`);
    App.foto.besar(fotoId).then((url) => {
      if (!wadah.isConnected) return;
      App.pasang(wadah, App.urlGambar(url) ? html`<img src="${url}" alt="Foto dokumentasi kegiatan" class="foto-kegiatan">`
        : App.foto.kosong(fotoId, 'Foto belum bisa dimuat. Tutup lalu buka lagi.'));
    });
  };
})();
