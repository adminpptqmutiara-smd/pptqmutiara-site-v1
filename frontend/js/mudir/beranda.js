/* Beranda Mudir: angka hari ini dari kedua unit, antrean pelanggaran berat, dan status sambungan ke unit. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const F = App.keuangan;
  const UNIT = ['putra', 'putri'];

  const angka = (label, ikon, nilai, ket, warna) => html`<div class="kartu kartu-angka">
    <span class="flex items-start justify-between gap-2"><span class="text-sm font-semibold">${label}</span>
      <span class="ikon-angka ${warna || ''}">${ui.ikon(ikon, 'size-5')}</span></span>
    <span class="kartu-angka-nilai ${String(nilai).length > 7 ? 'panjang' : ''}">${nilai}</span>
    <span class="text-xs ${warna ? 'font-semibold' : 'text-teks-2'}">${ket}</span></div>`;

  const bagianUnit = (unit, s) => html`<section class="grid gap-3" aria-label="${App.unit.nama(unit)}" data-unit="${unit}">
    <h2 class="judul-bagian">${App.unit.nama(unit)}</h2>
    ${s.ok ? html`<div class="grid grid-cols-2 gap-3 md:grid-cols-3">
      ${angka('Santri Aktif', 'users', A.angka(s.data.santriAktif), 'Terdaftar')}
      ${angka('Setoran Hari Ini', 'book-open', A.angka(s.data.setoran.santri), 'Dari ' + A.angka(s.data.setoran.berhalaqah) + ' santri berhalaqah')}
      ${angka('Alpa Hari Ini', 'user-x', A.angka(s.data.alpa), 'Taklim dan asrama', s.data.alpa ? 'angka-merah' : '')}
      ${angka('Pelanggaran', 'triangle-alert', A.angka(s.data.pelanggaran.hariIni), s.data.pelanggaran.menunggu ? s.data.pelanggaran.menunggu + ' Berat menunggu' : 'Dicatat hari ini', s.data.pelanggaran.menunggu ? 'angka-kuning' : '')}
      ${angka('Tamu', 'door-open', A.angka(s.data.tamu), 'Kunjungan hari ini')}
      ${angka('Tunggakan', 'banknote', F.rupiah(s.data.tunggakan.nilai), s.data.tunggakan.jumlah ? s.data.tunggakan.jumlah + ' tagihan lewat jatuh tempo' : 'Tidak ada yang lewat tempo', s.data.tunggakan.jumlah ? 'angka-merah' : '')}
    </div>` : ui.peringatan('kuning', App.unit.nama(unit) + ' belum dapat dimuat: ' + s.pesan, 'triangle-alert')}
  </section>`;

  const menunggu = (d) => UNIT.reduce((n, u) => n + (d[u] && d[u].ok ? d[u].data.pelanggaran.menunggu : 0), 0);

  const kartuSambungan = (unit, s) => html`
    <div class="kartu">
      <span class="flex min-w-0 items-center gap-3">
        <span class="ikon-kartu">${ui.ikon(s.ok ? 'circle-check' : 'triangle-alert', 'size-6')}</span>
        <span class="min-w-0"><span class="block font-semibold">${App.unit.nama(unit)}</span>
          <span class="block text-sm text-teks-2">${s.ok ? 'Tersambung' : s.pesan}</span></span>
      </span>
      ${s.ok ? ui.badge('Tersambung', 'hijau', 'circle-check') : ui.badge('Terputus', 'merah', 'triangle-alert')}
    </div>`;

  App.berandaMudir = (el) => {
    App.pasang(el, html`${ui.judul('Beranda')}
      <div class="grid gap-5">
        <div class="grid gap-5" data-dasbor>${ui.memuat(3)}</div>
        <section class="grid gap-3" aria-label="Sambungan ke unit">
          <h2 class="judul-bagian">Sambungan ke unit</h2>
          <div class="grid gap-3 sm:grid-cols-2" data-sambungan>${ui.memuat(2)}</div>
        </section>
      </div>`);
    const dasbor = el.querySelector('[data-dasbor]');
    const isi = el.querySelector('[data-sambungan]');
    const gambarDasbor = (d) => {
      const n = menunggu(d);
      App.pasang(dasbor, html`
        ${n ? html`<a href="#/mudir/pelanggaran" class="kartu kartu-tekan kartu-pengingat" data-menunggu>
          <span class="flex min-w-0 items-center gap-3"><span class="ikon-kartu">${ui.ikon('shield-check', 'size-6')}</span>
            <span class="min-w-0"><span class="block font-semibold">${n} Pelanggaran Berat Menunggu Keputusan</span>
              <span class="block text-sm text-teks-2">Belum tampil di wali dan WhatsApp belum dikirim.</span></span></span>
          <span class="inline-flex items-center gap-1 text-sm font-semibold text-primary">Tinjau${ui.ikon('chevron-right')}</span></a>` : ''}
        ${UNIT.map((u) => bagianUnit(u, d[u]))}`);
    };
    const gambarSambungan = (data) => App.pasang(isi, html`${UNIT.map((u) => kartuSambungan(u, data[u]))}`);
    return {
      tampil() {
        App.api.segar('mudirDasbor', 'mudirDasbor', {}, gambarDasbor, {
          segarMs: 60000, gagal: (r) => App.pasang(dasbor, ui.galat({ teks: r.message }))
        });
        App.api.segar('sambungan', 'sambunganCek', {}, gambarSambungan, {
          segarMs: 30000, gagal: (r) => App.pasang(isi, ui.galat({ teks: r.message }))
        });
      }
    };
  };
})();
