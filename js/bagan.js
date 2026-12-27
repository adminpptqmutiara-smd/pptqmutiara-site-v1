/* Bagan struktur pengurus dari relasi atasan langsung. Dipakai landing dan Pengaturan Admin. */
(function () {
  'use strict';
  const App = window.App;
  const { html } = App;

  /** Pengurus dikelompokkan di bawah atasannya; yang atasannya tidak ikut tampil menjadi puncak. */
  App.pohonPengurus = (daftar) => {
    const ada = new Set(daftar.map((p) => p.id));
    const anak = new Map();
    daftar.forEach((p) => {
      const induk = ada.has(p.atasan_id) ? p.atasan_id : '';
      if (!anak.has(induk)) anak.set(induk, []);
      anak.get(induk).push(p);
    });
    return (induk = '') => anak.get(induk) || [];
  };

  /**
   * foto(p) menggambar foto atau inisial. isiSimpul boleh membungkus kartu (misalnya menjadi tombol).
   * lebar: di layar lebar bawahan dijajarkan menyamping.
   */
  App.bagan = (daftar, { foto, bungkus = (isi) => html`<div class="simpul">${isi}</div>`, lebar = true } = {}) => {
    const anak = App.pohonPengurus(daftar);
    const cabang = (p, dalam) => {
      const bawahan = dalam < 8 ? anak(p.id) : [];
      return html`<li>${bungkus(html`${foto(p)}<span class="min-w-0">
          <span class="simpul-jabatan">${p.jabatan}</span><span class="simpul-nama">${p.nama}</span></span>`, p)}
        ${bawahan.length ? html`<ul aria-label="Bawahan ${p.nama}">${bawahan.map((x) => cabang(x, dalam + 1))}</ul>` : ''}</li>`;
    };
    return html`<ul class="bagan ${lebar ? 'bagan-lebar' : ''}" aria-label="Bagan pengurus">${anak().map((p) => cabang(p, 0))}</ul>`;
  };
})();
