/* Pelanggaran berat Mudir: antrean dari kedua unit yang menunggu keputusan. Hanya Mudir yang dapat melepasnya ke wali. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const K = App.kesantrian;

  App.halamanPelanggaranMudir = (el) => {
    App.pasang(el, html`${ui.judul('Pelanggaran Berat')}
      <div class="grid gap-4">
        <div class="grid gap-2 empty:hidden" data-peringatan></div>
        <div data-antrean>${ui.memuat(3)}</div>
      </div>`);
    const antrean = el.querySelector('[data-antrean]');
    const peringatan = el.querySelector('[data-peringatan]');
    let daftar = null;
    const pemuat = A.pemuat({
      action: 'mudirPelanggaran',
      tampil: (d) => {
        App.pasang(peringatan, (d.peringatan || []).map((p) => ui.peringatan('kuning', p, 'triangle-alert')));
        daftar.gambar(d.baris);
      },
      gagal: (r) => { App.pasang(peringatan, ''); App.pasang(antrean, ui.galat({ teks: r.message })); }
    });
    daftar = K.antreanKeputusan(antrean, {
      // Keputusan sudah diterima unit: baris dibuang dari antrean, lalu antrean diambil ulang di belakang.
      sukses: (entri) => pemuat.ubah((d) => ({ ...d, baris: d.baris.filter((b) => b.id !== entri.id) })),
      basi: () => pemuat.ubah((d) => d)
    });
    pemuat.buka('mudirPelanggaran');
    let pertama = true;
    return {
      tampil() {
        if (pertama) { pertama = false; return; }
        pemuat.segarkan();
      }
    };
  };
})();
