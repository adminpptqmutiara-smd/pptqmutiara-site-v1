/* Beranda Ustadz Tahfizh dan Taklim: yang perlu dikerjakan hari ini dan daftar santri binaan. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;

  const tombolBesar = (href, ikon, judul, keterangan, utama) => html`
    <a href="${href}" class="kartu kartu-tekan ${utama ? 'kartu-utama' : ''}">
      <span class="flex min-w-0 items-center gap-3">
        <span class="ikon-kartu">${ui.ikon(ikon, 'size-6')}</span>
        <span class="min-w-0"><span class="block font-semibold">${judul}</span><span class="block text-sm ${utama ? '' : 'text-teks-2'}">${keterangan}</span></span>
      </span>
      <span>${ui.ikon('arrow-right')}</span>
    </a>`;

  const kartuCatatanHariIni = (portal, h) => html`
    <a href="#/${portal}/catatan" class="kartu kartu-tekan">
      <span class="min-w-0"><span class="block text-sm font-semibold text-teks-2">Catatan Hari Ini</span>
        <span class="mt-1 flex flex-wrap gap-2">${ui.badge(h.apresiasi + ' Apresiasi', 'toska', 'thumbs-up')}${ui.badge(h.perhatian + ' Perhatian', 'kuning', 'circle-alert')}</span></span>
      <span class="text-primary">${ui.ikon('chevron-right')}</span>
    </a>`;

  function tahfizh(d) {
    const milik = d.santri.filter((s) => s.milik);
    const hari = d.setoran.filter((s) => s.tanggal === d.hariIni);
    const sudah = new Set(hari.map((s) => s.santriId));
    // Ustadz yang belum memegang halaqah melihat gambaran seluruh halaqah.
    const dasar = milik.length ? milik : d.santri;
    const jumlah = dasar.filter((s) => sudah.has(s.id)).length;
    const belum = milik.filter((s) => !sudah.has(s.id));
    return html`<div class="grid gap-3 sm:grid-cols-2">
        <a href="#/tahfizh/setoran/rekap" class="kartu kartu-tekan">
          <span class="min-w-0"><span class="block text-sm font-semibold text-teks-2">Setoran Hari Ini</span>
            <span class="block text-3xl font-bold tabular-nums" data-sudah-setor>${jumlah}<span class="text-lg text-teks-2">/${dasar.length} santri</span></span></span>
          <span class="text-primary">${ui.ikon('chevron-right')}</span>
        </a>
        ${kartuCatatanHariIni('tahfizh', d.catatanHariIni)}
        ${milik.length ? html`
          ${tombolBesar('#/tahfizh/setoran/input', 'book-open', 'Input Setoran Ziyadah', 'Catat hafalan baru santri halaqah', true)}
          ${tombolBesar('#/tahfizh/catatan/baru', 'notebook-pen', 'Buat Catatan Santri', 'Apresiasi atau perhatian')}` : ''}
      </div>
      ${belum.length ? html`<section class="grid gap-3">
        <h2 class="judul-bagian">Belum Setor Hari Ini <span class="text-teks-2">(${belum.length})</span></h2>
        <ul class="grid gap-2 sm:grid-cols-2">${belum.map((s) => html`
          <li><a href="#/tahfizh/setoran/input/${s.id}" class="kartu kartu-tekan" aria-label="Input setoran ${s.nama}">
            ${ui.identitas({ nama: s.nama, sub: 'NIS ' + s.nis, fotoId: s.fotoId })}
            <span class="text-primary">${ui.ikon('file-pen-line')}</span></a></li>`)}</ul>
      </section>` : ''}`;
  }

  function taklim(d) {
    const milik = d.kelas.filter((k) => k.milik);
    const kelas = milik.length ? milik : d.kelas;
    return html`${kelas.length ? html`<section class="grid gap-3">
        <h2 class="judul-bagian">Absen Hari Ini</h2>
        <ul class="grid items-start gap-3 lg:grid-cols-2">${kelas.map((k) => {
          const sesi = d.sesi.filter((s) => s.kelasId === k.id && s.tanggal === d.hariIni);
          return html`<li class="kartu grid gap-3" data-kelas="${k.id}">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="min-w-0"><strong class="block">${k.nama}</strong><span class="text-sm text-teks-2">${k.level ? k.level + ' · ' : ''}${k.anggota.length} santri</span></p>
              ${sesi.length ? ui.badge(sesi.length + ' sesi terisi', 'hijau', 'check') : ui.badge('Belum diisi', 'abu')}
            </div>
            ${sesi.map((s) => html`<div class="flex flex-wrap items-center justify-between gap-2 border-t border-garis pt-3">
              <p class="min-w-0 text-sm"><strong>${s.sesi}</strong> · ${s.materi}<span class="block text-teks-2">${A.teksAbsen(A.hitungAbsen(s.absen.map((a) => a[1])))}</span></p>
              <a href="#/taklim/absen/${A.bisaUbah(s.ubahSampai) ? 'sesi/' + s.id : 'rekap'}" class="tombol tombol-garis tombol-kecil">${A.bisaUbah(s.ubahSampai) ? 'Ubah' : 'Lihat'}</a>
            </div>`)}
            ${k.milik ? html`<a href="#/taklim/absen/input/${k.id}" class="tombol tombol-utama">${ui.ikon('calendar-check')}<span>Isi Absen</span></a>` : ''}
          </li>`;
        })}</ul>
      </section>` : ui.kosong({ ikon: 'users', judul: 'Belum ada kelas', teks: 'Penugasan kelas diatur oleh Admin.' })}
      <div class="grid gap-3 sm:grid-cols-2">
        ${kartuCatatanHariIni('taklim', d.catatanHariIni)}
        ${milik.length ? tombolBesar('#/taklim/catatan/baru', 'notebook-pen', 'Buat Catatan Santri', 'Apresiasi atau perhatian') : ''}
      </div>`;
  }

  App.berandaUstadz = (el, tugas) => {
    App.pasang(el, html`${ui.judul('Beranda')}
      <div class="grid gap-4">
        <div data-pengingat></div>
        <div class="grid gap-4" data-ringkasan>${ui.memuat(2)}</div>
        <section class="grid gap-3" data-binaan></section>
      </div>`);
    const pengingat = () => App.pasang(el.querySelector('[data-pengingat]'), App.pengingatFoto(tugas));
    const ringkasan = el.querySelector('[data-ringkasan]');
    const gambar = { tahfizh, taklim }[tugas];
    const pemuat = A.pemuat({
      action: tugas + 'Data',
      tampil: (d) => App.pasang(ringkasan, gambar(d)),
      gagal: (r) => App.pasang(ringkasan, ui.galat({ teks: r.message }))
    });
    const binaan = App.binaan(el.querySelector('[data-binaan]'), tugas);
    pemuat.buka(tugas);
    let pertama = true;
    return {
      tampil() {
        pengingat();
        if (pertama) { pertama = false; return; }
        pemuat.segarkan();
        binaan.segarkan();
      }
    };
  };
})();
