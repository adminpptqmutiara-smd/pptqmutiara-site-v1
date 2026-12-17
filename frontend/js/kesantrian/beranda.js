/* Beranda Musyrif: yang perlu dikerjakan hari ini. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const K = App.kesantrian;
  const TAMU_TAMPIL = 3;

  const MENU = [
    ['kegiatan', 'Laporan dan absen asrama'], ['pelanggaran', 'Catatan pembinaan santri'],
    ['tamu', 'Kunjungan ke asrama'], ['catatan', 'Apresiasi dan perhatian']];

  const banner = (href, ikon, judul, keterangan, tombol, tanda) => html`
    <a href="${href}" class="kartu kartu-tekan kartu-pengingat" ${App.mentah('data-' + tanda)}>
      <span class="flex min-w-0 items-center gap-3">
        <span class="ikon-kartu">${ui.ikon(ikon, 'size-6')}</span>
        <span class="min-w-0"><span class="block font-semibold">${judul}</span><span class="block text-sm text-teks-2">${keterangan}</span></span>
      </span>
      <span class="inline-flex items-center gap-1 text-sm font-semibold text-primary">${tombol}${ui.ikon('chevron-right')}</span>
    </a>`;

  function ringkasan(d) {
    const jaga = (App.sesi.ambil().peran || []).includes('musyrif');
    const milik = d.asrama.filter((a) => a.milik);
    const asrama = milik.length ? milik : d.asrama;
    const santri = asrama.reduce((n, a) => n + a.jumlah, 0);
    return html`
      <div class="kartu kartu-salam">
        <span class="min-w-0"><span class="block text-sm">${A.tanggalHari(d.hariIni)}</span>
          <span class="block text-lg font-bold leading-snug">${asrama.length ? asrama.map((a) => a.nama).join(', ') : 'Belum ada asrama'}</span>
          <span class="block text-sm">${asrama.length ? santri + ' santri' + (milik.length ? ' binaan' : ' · semua asrama') : 'Penugasan diatur oleh Admin.'}</span></span>
        <span>${ui.ikon('house', 'size-6')}</span>
      </div>
      ${d.menunggu ? ui.peringatan('kuning', d.menunggu + ' catatan berat Anda menunggu keputusan Mudir.', 'hourglass') : ''}
      ${d.ditolak ? banner('#/musyrif/pelanggaran', 'undo-2', d.ditolak + ' Catatan Ditolak',
        'Baca alasannya lalu perbaiki.', 'Lihat', 'ditolak') : ''}
      <nav class="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Menu cepat">${MENU.map(([id, ket]) => {
        const m = App.PORTAL.musyrif.menu.find((x) => x.id === id);
        return html`<a href="#/musyrif/${id}" class="kartu kartu-tekan kartu-menu">
          <span class="ikon-kartu">${ui.ikon(m.ikon, 'size-6')}</span>
          <span class="min-w-0"><span class="block font-semibold leading-snug">${m.label}</span><span class="block text-sm text-teks-2">${ket}</span></span>
        </a>`;
      })}</nav>
      <div class="grid items-start gap-4 lg:grid-cols-2">
        <section class="grid gap-3" data-laporan-hari>
          <h2 class="judul-bagian">Laporan Hari Ini <span class="text-teks-2">(${d.laporan.length})</span></h2>
          ${d.laporan.length ? html`<ul class="grid gap-2">${d.laporan.map((x) => html`
            <li><a href="#/musyrif/kegiatan/riwayat" class="kartu kartu-tekan">
              <span class="min-w-0"><span class="block font-semibold">${x.kegiatan} ${x.waktu}</span>
                <span class="block text-sm text-teks-2">${x.asrama} · diisi ${A.jam(x.dibuat)}</span></span>
              ${ui.badge(x.hadir + '/' + x.total + ' hadir', 'hijau', 'users')}
            </a></li>`)}</ul>`
            : html`<p class="kartu text-teks-2">Belum ada laporan kegiatan hari ini.</p>`}
          ${milik.length ? html`<a href="#/musyrif/kegiatan/input" class="tombol tombol-utama">${ui.ikon('clipboard-check')}<span>Isi Laporan</span></a>` : ''}
        </section>
        <section class="grid gap-3" data-tamu-hari>
          <h2 class="judul-bagian">Tamu <span class="text-teks-2">(${d.tamu.length})</span></h2>
          ${d.tamu.length ? html`<ul class="grid gap-3">${d.tamu.slice(0, TAMU_TAMPIL).map((t) => K.kartuTamu(t, { tanggal: d.hariIni }))}</ul>
            <a href="#/musyrif/tamu" class="tautan-kembali justify-self-start">Lihat Buku Tamu${ui.ikon('arrow-right', 'size-4')}</a>`
            : html`<p class="kartu text-teks-2">Belum ada tamu hari ini.</p>`}
          ${jaga ? html`<a href="#/musyrif/tamu/baru" class="tombol tombol-garis">${ui.ikon('plus')}<span>Tamu Baru</span></a>` : ''}
        </section>
      </div>
      <a href="#/musyrif/catatan" class="kartu kartu-tekan">
        <span class="min-w-0"><span class="block text-sm font-semibold text-teks-2">Catatan Hari Ini</span>
          <span class="mt-1 flex flex-wrap gap-2">${ui.badge(d.catatanHariIni.apresiasi + ' Apresiasi', 'toska', 'thumbs-up')}${ui.badge(d.catatanHariIni.perhatian + ' Perhatian', 'kuning', 'circle-alert')}</span></span>
        <span class="text-primary">${ui.ikon('chevron-right')}</span>
      </a>`;
  }

  App.berandaMusyrif = (el) => {
    App.pasang(el, html`${ui.judul('Beranda')}
      <div class="grid gap-4">
        <div data-pengingat></div>
        <div class="grid gap-4" data-ringkasan>${ui.memuat(3)}</div>
        <section class="grid gap-3" data-binaan></section>
      </div>`);
    const pengingat = () => App.pasang(el.querySelector('[data-pengingat]'), App.pengingatFoto('musyrif'));
    const wadah = el.querySelector('[data-ringkasan]');
    const pemuat = A.pemuat({
      action: 'musyrifBeranda',
      tampil: (d) => App.pasang(wadah, ringkasan(d)),
      gagal: (r) => App.pasang(wadah, ui.galat({ teks: r.message }))
    });
    const binaan = App.binaan(el.querySelector('[data-binaan]'), 'asrama');
    pemuat.buka('musyrif');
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
