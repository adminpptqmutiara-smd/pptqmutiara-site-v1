/* Admin: siapkan gambar untuk Pengaturan Global. Semuanya diperkecil di perangkat sebelum dikirim. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const SISI = 1280;
  const SASARAN = 300 * 1024;
  const MAKS_IKON = 45000; // batas satu sel Sheets di server

  function buka(berkas, jenis) {
    return new Promise((selesai, gagal) => {
      if (!jenis.includes(berkas.type)) return gagal(new Error(jenis.includes('image/svg+xml') ? 'Pakai gambar PNG, JPG, WebP, atau SVG.' : 'Pakai foto berformat JPG, PNG, atau WebP.'));
      if (berkas.size > 25 * 1024 * 1024) return gagal(new Error('Ukuran berkas terlalu besar. Maksimal 25 MB.'));
      const alamat = URL.createObjectURL(berkas);
      const img = new Image();
      img.onload = () => selesai({ img, bersihkan: () => URL.revokeObjectURL(alamat) });
      img.onerror = () => { URL.revokeObjectURL(alamat); gagal(new Error('Gambar tidak bisa dibuka. Pilih gambar lain.')); };
      img.src = alamat;
    });
  }

  function kanvas(lebar, tinggi) {
    const k = document.createElement('canvas');
    k.width = lebar;
    k.height = tinggi;
    const g = k.getContext('2d');
    g.imageSmoothingQuality = 'high';
    return { k, g };
  }

  /** Ikon persegi: gambar utuh di tengah, latar tetap tembus pandang. Hasilnya data URL kecil. */
  async function ikon(berkas, ukuran) {
    const { img, bersihkan } = await buka(berkas, ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']);
    try {
      const lebar = img.naturalWidth || 512;
      const tinggi = img.naturalHeight || 512;
      for (const sisi of [ukuran, Math.round(ukuran * 0.75), Math.round(ukuran * 0.5)]) {
        const { k, g } = kanvas(sisi, sisi);
        const skala = sisi / Math.max(lebar, tinggi);
        g.drawImage(img, (sisi - lebar * skala) / 2, (sisi - tinggi * skala) / 2, lebar * skala, tinggi * skala);
        const png = k.toDataURL('image/png');
        if (png.length <= MAKS_IKON) return png;
      }
      // Gambar bergaya foto terlalu berat sebagai PNG: pakai JPEG berlatar putih.
      const { k, g } = kanvas(ukuran, ukuran);
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, ukuran, ukuran);
      const skala = ukuran / Math.max(lebar, tinggi);
      g.drawImage(img, (ukuran - lebar * skala) / 2, (ukuran - tinggi * skala) / 2, lebar * skala, tinggi * skala);
      for (const mutu of [0.85, 0.7, 0.5]) {
        const url = k.toDataURL('image/jpeg', mutu);
        if (url.length <= MAKS_IKON) return url;
      }
      throw new Error('Gambar tidak bisa diperkecil. Pilih gambar yang lebih sederhana.');
    } finally {
      bersihkan();
    }
  }

  /** Foto landing: sisi terpanjang 1280 piksel, sekitar 300 KB, JPEG. */
  async function foto(berkas) {
    const { img, bersihkan } = await buka(berkas, ['image/png', 'image/jpeg', 'image/webp']);
    try {
      let sisi = Math.min(SISI, Math.max(img.naturalWidth, img.naturalHeight));
      for (let putaran = 0; putaran < 5; putaran++) {
        const skala = sisi / Math.max(img.naturalWidth, img.naturalHeight);
        const { k, g } = kanvas(Math.round(img.naturalWidth * skala), Math.round(img.naturalHeight * skala));
        if (Math.min(k.width, k.height) < 100) throw new Error('Foto terlalu kecil atau terlalu panjang. Pilih foto lain.');
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, k.width, k.height);
        g.drawImage(img, 0, 0, k.width, k.height);
        for (const mutu of [0.82, 0.72, 0.62, 0.52]) {
          const url = k.toDataURL('image/jpeg', mutu);
          if ((url.length - 23) * 0.75 <= SASARAN) return { url, foto: url.split(',')[1] };
        }
        sisi = Math.round(sisi * 0.82);
      }
      throw new Error('Foto tidak bisa diperkecil. Pilih foto lain.');
    } finally {
      bersihkan();
    }
  }

  const IZIN = 'Gambar ini sudah mendapat izin untuk ditampilkan ke publik. Foto santri berupa kegiatan kelompok, tanpa nama lengkap, dan dengan izin wali.';

  /** Pratinjau lalu unggah satu foto landing. sasaran: { bagian } atau { id }. */
  async function pasangFoto(berkas, sasaran, { judul, sukses }) {
    let hasil;
    try { hasil = await foto(berkas); } catch (e) { ui.toast(e.message, 'gagal'); return; }
    const d = ui.dialog({
      judul, tahan: true,
      isi: html`<form class="grid grid-cols-1 gap-4" novalidate>
        <img src="${hasil.url}" alt="Pratinjau gambar" class="gambar-bukti">
        <div><label class="centang-baris gap-3 text-sm font-semibold"><input type="checkbox" name="izin" value="ya"><span>${IZIN}</span></label></div>
        <div data-pesan></div>
        <div class="grid grid-cols-2 gap-3">
          ${ui.tombol({ label: 'Batal', varian: 'garis', aksi: 'tutup-dialog' })}
          ${ui.tombol({ label: 'Unggah', ikon: 'upload', tipe: 'submit' })}
        </div></form>`
    });
    App.adminUmum.pasangKirim({
      form: d.querySelector('form'),
      periksa: (v) => (v.izin ? null : ['izin', 'Centang pernyataan izin publikasi lebih dulu.']),
      kirim: (v, reqId) => App.api.tulis('situsGambar', { ...sasaran, foto: hasil.foto, izin: true }, { reqId }),
      sukses: () => { ui.tutupDialog(); ui.toast('Gambar terpasang.'); sukses(); }
    });
  }

  App.gambarSitus = { ikon, foto, pasangFoto, IZIN };
})();
