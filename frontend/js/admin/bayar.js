/* Admin: rekening dan petunjuk pembayaran unit, tampil di portal wali dan pesan tagihan. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const { pasangKirim } = App.adminUmum;

  App.adminBayar = (wadah) => {
    let data = null;
    let berubah = false; // isian belum disimpan tidak ditimpa penyegaran

    App.pasang(wadah, ui.memuat(1));

    function gambar() {
      App.pasang(wadah, html`<h2 class="judul-bagian">Pembayaran (Unit)</h2>
        <p class="text-sm text-teks-2">Tampil di portal wali dan di pesan WhatsApp tagihan.</p>
        <form class="grid grid-cols-1 gap-3" novalidate data-form-bayar>
          ${ui.isian({ id: 'bayar-bank', nama: 'bank', label: 'Nama bank', nilai: data.bank, maks: 40, contoh: 'Bank Syariah Indonesia' })}
          ${ui.isian({ id: 'bayar-rekening', nama: 'rekening', label: 'Nomor rekening', nilai: data.rekening, maks: 40, angka: 'numeric' })}
          ${ui.isian({ id: 'bayar-nama', nama: 'nama', label: 'Nama pemilik rekening', nilai: data.nama, maks: 80 })}
          ${ui.isian({ id: 'bayar-petunjuk', nama: 'petunjuk', label: 'Petunjuk pembayaran', tipe: 'textarea', nilai: data.petunjuk, maks: 500, bantuan: 'Contoh: tunai di kantor pondok pada jam kerja.' })}
          <div data-pesan></div>
          ${ui.tombol({ label: 'Simpan Pembayaran', ikon: 'check', tipe: 'submit' })}
        </form>`);
      berubah = false;
      const form = wadah.querySelector('form');
      form.addEventListener('input', () => { berubah = true; });
      pasangKirim({
        form,
        kirim: (v, reqId) => App.api.tulis('bayarSimpan', v, { reqId }),
        sukses: (r) => {
          data = r.data;
          App.api.basi();
          App.api.setLokal('bayarAtur', data);
          ui.toast('Cara bayar tersimpan.');
          gambar();
        }
      });
    }

    return {
      tampil() {
        App.api.segar('bayarAtur', 'bayarAtur', {}, (d) => {
          data = d;
          if (!berubah) gambar();
        }, { gagal: (r) => { if (!data) App.pasang(wadah, ui.galat({ teks: r.message })); } });
      }
    };
  };
})();
