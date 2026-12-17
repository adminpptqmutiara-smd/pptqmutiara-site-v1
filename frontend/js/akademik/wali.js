/* Portal Wali: Beranda, Hafalan, Riwayat Absen, Catatan, dan Pelanggaran untuk anak yang sedang dipilih. Hanya baca.
   Halaman Tagihan ada di keuangan/wali.js. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const PER_MUAT = 20;
  const SELANG_SEGAR = 60000;

  const anakAktif = () => {
    const s = App.sesi.ambil() || {};
    return (s.anak || []).find((a) => a.id === s.anakAktif) || (s.anak || [])[0];
  };

  /**
   * Kerangka halaman wali: data anak per bulan, tersimpan di perangkat, dan disegarkan
   * selama halaman tampak sehingga isian petugas muncul paling lambat sekitar satu menit.
   * Data yang tidak dibagi per bulan (perBulan false) dimuat sekaligus.
   */
  const halaman = (el, { judul, pilihBulan, gambar, klik, ubah, action = 'anakAkademik', perBulan = true, laporan }) => {
    const anak = anakAktif();
    if (!anak) {
      App.pasang(el, html`${ui.judul(judul)}${ui.kosong({ ikon: 'users', judul: 'Belum ada santri', teks: 'Hubungkan data santri lewat Admin.' })}`);
      return { tampil() {} };
    }
    let bulan = A.hariIni().slice(0, 7);
    App.pasang(el, html`${ui.judul(judul)}
      <div class="grid gap-4">
        ${laporan ? html`<a class="tombol tombol-garis justify-self-start" href="#/wali/${laporan}/laporan">${ui.ikon('chart-column')}<span>Grafik dan Unduhan</span></a>` : ''}
        ${pilihBulan ? html`<label class="sm:max-w-xs"><span class="label-isian">Bulan</span>
          <select class="isian" data-bulan>${A.opsi(A.daftarBulan().map((b) => [b, A.namaBulan(b)]), bulan)}</select></label>` : ''}
        <div class="grid gap-4" data-hasil>${ui.memuat(3)}</div>
      </div>`);
    const hasil = el.querySelector('[data-hasil]');
    const pemuat = A.pemuat({
      action,
      tampil: (d) => App.pasang(hasil, gambar(d, anak)),
      gagal: (r) => App.pasang(hasil, ui.galat({ teks: r.message }))
    });
    const muat = () => {
      const kunci = action + ':' + anak.id + (perBulan ? ':' + bulan : '');
      if (kunci !== pemuat.kunci) App.pasang(hasil, ui.memuat(3));
      pemuat.buka(kunci, perBulan ? { santriId: anak.id, bulan } : { santriId: anak.id });
    };
    el.addEventListener('change', (e) => {
      if (e.target.matches('[data-bulan]')) { bulan = e.target.value; muat(); }
      else if (ubah && pemuat.data && ubah(e)) App.pasang(hasil, gambar(pemuat.data, anak));
    });
    el.addEventListener('click', (e) => {
      if (klik && pemuat.data && klik(e)) App.pasang(hasil, gambar(pemuat.data, anak));
    });

    const segarkan = () => {
      if (!el.isConnected) return berhenti();
      if (!el.closest('[hidden]') && !document.hidden && App.sesi.ambil()) pemuat.ambilUlang();
    };
    const jadwal = setInterval(segarkan, SELANG_SEGAR);
    document.addEventListener('visibilitychange', segarkan);
    function berhenti() {
      clearInterval(jadwal);
      document.removeEventListener('visibilitychange', segarkan);
    }
    return { tampil: muat };
  };

  const kosongBulan = (ikon, judul, bulan) => ui.kosong({ ikon, judul, teks: 'Belum ada isian pada ' + A.namaBulan(bulan) + '.' });

  /* ---------- Potongan tampilan ---------- */
  const kartuSetoran = (s) => html`<li class="kartu grid content-start gap-2" data-setoran="${s.id}">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="text-sm text-teks-2">${A.tanggalHari(s.tanggal)}${String(s.dibuat).startsWith(s.tanggal) ? ' · ' + A.jam(s.dibuat) : ''}</span>
      ${A.badgeLancar(s.kelancaran)}
    </div>
    <p class="text-lg font-semibold leading-snug">${A.hafalan(s)}</p>
    <p class="text-sm">Jumlah: <strong>${A.jumlah(s)}</strong></p>
    ${s.catatan ? html`<p class="kutipan">${s.catatan}</p>` : ''}
    ${ui.identitas({ nama: s.penulis, sub: 'Ustadz Tahfizh', ukuran: 32 })}
  </li>`;

  // Kehadiran dari kelas taklim dan dari kegiatan asrama dibedakan dengan tanda jenisnya.
  const JENIS_ABSEN = { taklim: ['Taklim', 'ungu', 'book-marked'], asrama: ['Asrama', 'toska', 'house'] };
  const kartuAbsen = (a) => html`<li class="kartu kartu-absen absen-${a.status}" data-absen="${a.id}" data-sumber="${a.sumber}">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="text-sm text-teks-2">${A.tanggalHari(a.tanggal)} · ${a.sesi}</span>${ui.badge(a.status)}
    </div>
    <p><strong class="block">${a.materi}</strong><span class="mt-1 flex flex-wrap items-center gap-2 text-sm text-teks-2">${ui.badge(...JENIS_ABSEN[a.sumber])}${a.kelas}</span></p>
    ${a.keterangan ? html`<p class="kutipan">${a.keterangan}</p>` : ''}
    <p class="text-sm text-teks-2">Dicatat ${a.penulis}</p>
  </li>`;

  const kehadiran = (daftar) => {
    const h = A.hitungAbsen(daftar.map((a) => a.status));
    const warna = { Hadir: 'hijau', Izin: 'biru', Sakit: 'kuning', Alpa: 'merah' };
    return { h, kartu: A.statistik(A.STATUS.map((s) => ({ label: s, nilai: h[s], ket: 'kali', warna: warna[s] }))) };
  };
  const rincianSumber = (daftar) => {
    const asrama = daftar.filter((a) => a.sumber === 'asrama').length;
    return (daftar.length - asrama) + ' sesi taklim dan ' + asrama + ' kegiatan asrama';
  };

  /* ---------- Beranda ---------- */
  const bagianBeranda = (judul, menu, isi) => html`<section class="grid gap-3" data-bagian="${menu}">
    <div class="flex items-center justify-between gap-2"><h2 class="judul-bagian">${judul}</h2><a class="tautan" href="#/wali/${menu}" aria-label="Lihat semua ${judul}">Lihat semua</a></div>
    ${isi}</section>`;

  const pintasan = (menu, ikon, judul, keterangan) => html`<a href="#/wali/${menu}" class="kartu kartu-tekan">
    <span class="flex min-w-0 items-center gap-3"><span class="ikon-kartu">${ui.ikon(ikon, 'size-6')}</span>
      <span class="min-w-0"><span class="block font-semibold">${judul}</span><span class="block text-sm text-teks-2">${keterangan}</span></span></span>
    <span class="text-primary">${ui.ikon('chevron-right')}</span></a>`;

  /** Ringkasan tunggakan anak terpilih untuk pintasan di beranda. */
  const ringkasTagihan = (anak, d) => {
    if (!d) return 'Tagihan dan riwayat bayar';
    const belum = App.keuangan.belumLunas(d.tagihan.filter((t) => t.santriId === anak.id));
    return belum.length ? App.html`<strong class="text-bahaya">${App.keuangan.rupiah(App.keuangan.jumlahSisa(belum))}</strong> belum lunas (${belum.length})`
      : 'Tidak ada tunggakan';
  };
  let tagihan = null; // { anakId, data }

  function beranda(d, anak) {
    const { h, kartu } = kehadiran(d.absen);
    return html`
      <section class="kartu grid gap-3">
        <p class="min-w-0"><strong class="block text-lg leading-snug">${d.santri.nama}</strong>
          <span class="text-sm text-teks-2">${d.santri.halaqah ? 'Halaqah ' + d.santri.halaqah : 'Belum masuk halaqah'}</span></p>
        ${A.statistik([
          { label: 'Total Hafalan', nilai: d.santri.totalJuz === '' ? '-' : A.angka(d.santri.totalJuz), ket: 'juz' },
          { label: 'Setoran', nilai: d.setoran.length, ket: 'bulan ini' },
          { label: 'Ziyadah', nilai: A.angka(A.totalHalaman(d.setoran)), ket: 'halaman bulan ini' }])}
      </section>
      ${bagianBeranda('Setoran Terbaru', 'hafalan', d.terbaru.setoran.length
        ? html`<ul class="grid items-start gap-3 lg:grid-cols-2">${d.terbaru.setoran.map(kartuSetoran)}</ul>`
        : html`<p class="kartu text-teks-2">Belum ada setoran terbaru.</p>`)}
      ${bagianBeranda('Kehadiran Bulan Ini', 'absen', d.absen.length
        ? html`${kartu}<p class="text-sm text-teks-2">${rincianSumber(d.absen)}, hadir ${h.Hadir} kali.</p>`
        : html`<p class="kartu text-teks-2">Belum ada absen bulan ini.</p>`)}
      ${bagianBeranda('Catatan Terbaru', 'catatan', d.terbaru.catatan.length
        ? html`<ul class="grid items-start gap-3 lg:grid-cols-2">${d.terbaru.catatan.map((c) => A.kartuCatatan(c))}</ul>`
        : html`<p class="kartu text-teks-2">Belum ada catatan terbaru.</p>`)}
      <div class="grid gap-3 sm:grid-cols-2">
        ${pintasan('tagihan', 'receipt-text', 'Tagihan', html`<span data-ringkas-tagihan>${ringkasTagihan(anak, tagihan?.anakId === anak.id ? tagihan.data : null)}</span>`)}
        ${pintasan('pelanggaran', 'triangle-alert', 'Pelanggaran', 'Catatan pelanggaran')}
      </div>`;
  }

  App.waliKerangka = halaman;

  App.waliBeranda = (el) => {
    const kendali = halaman(el, { judul: 'Beranda', gambar: beranda });
    const wadah = document.createElement('div');
    wadah.className = 'mb-4 empty:hidden';
    el.querySelector('header').after(wadah);
    return {
      tampil() {
        App.pasang(wadah, App.pengingatFoto('wali'));
        kendali.tampil();
        const anak = anakAktif();
        if (!anak) return;
        App.api.segar('tagihanWali:' + anak.id, 'tagihanWali', { santriId: anak.id }, (data) => {
          tagihan = { anakId: anak.id, data };
          const tempat = el.querySelector('[data-ringkas-tagihan]');
          if (tempat) App.pasang(tempat, ringkasTagihan(anak, data));
        });
      }
    };
  };

  /* ---------- Hafalan ---------- */
  App.waliHafalan = (el) => {
    let tampil = PER_MUAT;
    return halaman(el, {
      judul: 'Hafalan', pilihBulan: true, laporan: 'hafalan',
      ubah: (e) => { if (e.target.matches('[data-bulan]')) tampil = PER_MUAT; return false; },
      klik: (e) => { if (!e.target.closest('[data-lagi]')) return false; tampil += PER_MUAT; return true; },
      gambar: (d) => html`
        ${A.statistik([
          { label: 'Total Hafalan', nilai: d.santri.totalJuz === '' ? '-' : A.angka(d.santri.totalJuz), ket: 'juz' },
          { label: 'Setoran', nilai: d.setoran.length, ket: 'bulan terpilih' },
          { label: 'Ziyadah', nilai: A.angka(A.totalHalaman(d.setoran)), ket: 'halaman (15 baris)' }])}
        ${d.setoran.length ? html`<section class="grid gap-3">
          <h2 class="judul-bagian">Daftar Setoran</h2>
          <ul class="flex flex-wrap gap-2">${['Lancar', 'Cukup', 'Kurang'].map((k) => html`<li>${A.badgeLancar(k)} <strong class="text-sm tabular-nums">${d.setoran.filter((s) => s.kelancaran === k).length}</strong></li>`)}</ul>
          <ul class="grid items-start gap-3 lg:grid-cols-2">${d.setoran.slice(0, tampil).map(kartuSetoran)}</ul>
          ${d.setoran.length > tampil ? html`<button type="button" class="tombol tombol-garis justify-self-center" data-lagi>Tampilkan lebih banyak</button>` : ''}
        </section>` : kosongBulan('book-open', 'Belum ada setoran', d.bulan)}`
    });
  };

  /* ---------- Riwayat absen ---------- */
  App.waliAbsen = (el) => {
    let tampil = PER_MUAT;
    return halaman(el, {
      judul: 'Riwayat Absen', pilihBulan: true, laporan: 'absen',
      ubah: (e) => { if (e.target.matches('[data-bulan]')) tampil = PER_MUAT; return false; },
      klik: (e) => { if (!e.target.closest('[data-lagi]')) return false; tampil += PER_MUAT; return true; },
      gambar: (d) => {
        const { h, kartu } = kehadiran(d.absen);
        return d.absen.length ? html`
            ${kartu}
            <section class="kartu grid gap-3"><h2 class="judul-bagian">Rasio Kehadiran</h2>${A.rasioAbsen(h)}
              <p class="text-sm text-teks-2">${rincianSumber(d.absen)}.</p></section>
            <section class="grid gap-3">
              <h2 class="judul-bagian">Daftar Kehadiran</h2>
              <ul class="grid items-start gap-3 lg:grid-cols-2">${d.absen.slice(0, tampil).map(kartuAbsen)}</ul>
              ${d.absen.length > tampil ? html`<button type="button" class="tombol tombol-garis justify-self-center" data-lagi>Tampilkan lebih banyak</button>` : ''}
            </section>` : kosongBulan('calendar-check', 'Belum ada absen', d.bulan);
      }
    });
  };

  /* ---------- Pelanggaran ---------- */
  const kartuPelanggaran = (p) => html`<li class="kartu kartu-pelanggaran tingkat-${p.kategori}" data-pelanggaran="${p.id}">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="text-sm text-teks-2">${A.tanggalHari(p.tanggal)}</span>${ui.badge(p.kategori)}
    </div>
    <p class="text-lg font-semibold leading-snug">${p.jenis}</p>
    <p class="kutipan">${p.kronologi}</p>
    ${p.sanksi ? html`<p class="text-sm wrap-anywhere"><strong>Tindakan Pembinaan:</strong> <span class="whitespace-pre-line">${p.sanksi}</span></p>` : ''}
    <p>${ui.badge(p.tindak, p.tindak === 'Selesai Dibina' ? 'hijau' : 'ungu', p.tindak === 'Selesai Dibina' ? 'check' : 'circle-dashed')}</p>
    <div class="border-t border-garis pt-3">${ui.identitas({ nama: p.penulis, sub: 'Musyrif', ukuran: 32 })}</div>
  </li>`;

  App.waliPelanggaran = (el) => {
    let tampil = PER_MUAT;
    return halaman(el, {
      judul: 'Pelanggaran', action: 'anakPelanggaran', perBulan: false, laporan: 'pelanggaran',
      klik: (e) => { if (!e.target.closest('[data-lagi]')) return false; tampil += PER_MUAT; return true; },
      gambar: (d) => (d.baris.length ? html`
        ${ui.peringatan('biru', 'Catatan ini bahan pembinaan santri, tanpa poin.')}
        ${A.statistik(['Ringan', 'Sedang', 'Berat'].map((k) => ({ label: k, nilai: d.baris.filter((p) => p.kategori === k).length, ket: 'catatan' })))}
        <ul class="grid items-start gap-3 lg:grid-cols-2">${d.baris.slice(0, tampil).map(kartuPelanggaran)}</ul>
        ${d.baris.length > tampil ? html`<button type="button" class="tombol tombol-garis justify-self-center" data-lagi>Tampilkan lebih banyak</button>` : ''}`
        : ui.kosong({ ikon: 'shield-check', judul: 'Tidak ada catatan pelanggaran', teks: 'Belum ada pelanggaran yang dicatat untuk ' + d.santri.nama + '.' }))
    });
  };

  /* ---------- Catatan ---------- */
  App.waliCatatan = (el) => {
    let sifat = '';
    let tampil = PER_MUAT;
    return halaman(el, {
      judul: 'Catatan', pilihBulan: true,
      ubah: (e) => {
        if (e.target.matches('[data-bulan]')) { tampil = PER_MUAT; return false; }
        if (e.target.name !== 'sifat-wali') return false;
        sifat = e.target.value;
        tampil = PER_MUAT;
        return true;
      },
      klik: (e) => { if (!e.target.closest('[data-lagi]')) return false; tampil += PER_MUAT; return true; },
      gambar: (d) => {
        const jumlah = (s) => d.catatan.filter((c) => !s || c.sifat === s).length;
        const daftar = d.catatan.filter((c) => !sifat || c.sifat === sifat);
        return d.catatan.length ? html`
          ${A.statistik([
            { label: 'Total', nilai: jumlah(''), ket: 'catatan' },
            { label: 'Apresiasi', nilai: jumlah('Apresiasi'), ket: 'catatan' },
            { label: 'Perhatian', nilai: jumlah('Perhatian'), ket: 'catatan' }])}
          <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Sifat catatan">
            ${[['', 'Semua'], ...A.SIFAT.map((s) => [s, s])].map(([nilai, label]) => html`
              <label class="keping"><input type="radio" class="sr-only" name="sifat-wali" value="${nilai}" ${nilai === sifat ? 'checked' : ''}><span>${label} (${jumlah(nilai)})</span></label>`)}
          </div>
          ${daftar.length ? html`<ul class="grid items-start gap-3 lg:grid-cols-2">${daftar.slice(0, tampil).map((c) => A.kartuCatatan(c))}</ul>`
            : html`<p class="kartu text-teks-2">Tidak ada catatan pada saringan ini.</p>`}
          ${daftar.length > tampil ? html`<button type="button" class="tombol tombol-garis justify-self-center" data-lagi>Tampilkan lebih banyak</button>` : ''}
          <p class="text-sm text-teks-2">Catatan hanya dapat dilihat oleh wali santri yang bersangkutan dan petugas yang berwenang.</p>`
          : kosongBulan('notebook-pen', 'Belum ada catatan', d.bulan);
      }
    });
  };
})();
