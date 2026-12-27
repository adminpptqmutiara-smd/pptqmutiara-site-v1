/* Grafik batang sederhana dari HTML dan CSS. Setiap angka juga tertulis, tidak hanya lewat warna. */
(function () {
  'use strict';
  const App = window.App;
  const { html } = App;
  const A = App.akademik;
  const persen = (n, maks) => (maks > 0 ? Math.round((n / maks) * 1000) / 10 : 0);

  /** daftar = [{ label, nilai, teks }]; panjang batang dibandingkan nilai terbesar. */
  const batang = (daftar, label) => {
    const maks = Math.max(0, ...daftar.map((x) => x.nilai));
    return html`<ul class="grafik" aria-label="${label}">${daftar.map((x) => html`<li class="grafik-baris">
      <span class="grafik-label">${x.label}</span><span class="grafik-nilai">${x.teks}</span>
      <span class="grafik-rel" aria-hidden="true"><span class="grafik-isi ${x.warna || ''}" style="width:${persen(x.nilai, maks)}%"></span></span>
    </li>`)}</ul>`;
  };

  /** Batang bertumpuk. daftar = [{ label, teks, bagian: [[kelas, nilai]], baca }]; penuh = jumlah bagiannya. */
  const tumpuk = (daftar, label) => html`<ul class="grafik" aria-label="${label}">${daftar.map((x) => {
    const total = x.bagian.reduce((n, b) => n + b[1], 0);
    return html`<li class="grafik-baris">
      <span class="grafik-label">${x.label}</span><span class="grafik-nilai">${x.teks}</span>
      <span class="grafik-rel" role="img" aria-label="${x.baca}">${x.bagian.map(([kelas, n]) => (n ? html`<span class="grafik-isi ${kelas}" style="width:${persen(n, total)}%"></span>` : ''))}</span>
    </li>`;
  })}</ul>`;

  const legenda = (daftar) => html`<ul class="flex flex-wrap gap-x-4 gap-y-1 text-sm">${daftar.map(([kelas, teks]) =>
    html`<li class="flex items-center gap-2"><span class="titik ${kelas}"></span><span>${teks}</span></li>`)}</ul>`;

  /** Kehadiran per baris (hari atau kegiatan) sebagai batang bertumpuk empat status. */
  const kehadiran = (daftar, label) => tumpuk(daftar.map((x) => {
    const total = A.STATUS.reduce((n, s) => n + x.hitung[s], 0);
    return {
      label: x.label, teks: A.angka(persen(x.hitung.Hadir, total)) + '% hadir (' + x.hitung.Hadir + '/' + total + ')',
      baca: x.label + ': ' + A.teksAbsen(x.hitung), bagian: A.STATUS.map((s) => ['rasio-' + s, x.hitung[s]])
    };
  }), label);

  /**
   * Batang tegak berkelompok. kelompok = [{ label, nilai: [n], atas }]; seri = [[kelas, nama]].
   * Tabel angkanya disediakan untuk pembaca layar.
   */
  const tegak = ({ kelompok, seri, label, format = A.angka }) => {
    const maks = Math.max(0, ...kelompok.flatMap((k) => k.nilai));
    return html`<div class="grafik-tegak" aria-hidden="true">${kelompok.map((k) => html`<div class="tegak-kelompok">
        <span class="tegak-atas">${k.atas ?? ''}</span>
        <span class="tegak-batang">${k.nilai.map((n, i) => html`<span class="tegak-isi ${seri[i][0]}" style="height:${n ? Math.max(3, persen(n, maks)) : 0}%" title="${seri[i][1]}: ${format(n)}"></span>`)}</span>
        <span class="tegak-label">${k.label}</span>
      </div>`)}</div>
      <table class="sr-only"><caption>${label}</caption><thead><tr><th scope="col">Waktu</th>${seri.map((s) => html`<th scope="col">${s[1]}</th>`)}</tr></thead>
        <tbody>${kelompok.map((k) => html`<tr><th scope="row">${k.label}</th>${k.nilai.map((n) => html`<td>${format(n)}</td>`)}</tr>`)}</tbody></table>`;
  };

  App.grafik = { batang, tumpuk, legenda, kehadiran, tegak };
})();
