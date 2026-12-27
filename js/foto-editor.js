/*
 * Atur foto: geser, perbesar, lalu diperkecil di perangkat.
 * Bawaannya foto profil 3:4 (600×800, di bawah 150 KB); foto struktur pengurus persegi memakai pengatur yang sama.
 */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const MAKS_BYTE = 150 * 1024;
  const MAKS_ASAL = 15 * 1024 * 1024;

  function muatGambar(berkas, minL = 150, minT = 200) {
    return new Promise((selesai, gagal) => {
      if (!/^image\/(jpeg|png)$/.test(berkas.type)) return gagal(new Error('Pakai foto berformat JPG atau PNG.'));
      if (berkas.size > MAKS_ASAL) return gagal(new Error('Ukuran foto terlalu besar. Maksimal 15 MB.'));
      const alamat = URL.createObjectURL(berkas);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(alamat);
        if (img.naturalWidth < minL || img.naturalHeight < minT) return gagal(new Error('Foto terlalu kecil. Pilih foto yang lebih jelas.'));
        selesai(img);
      };
      img.onerror = () => { URL.revokeObjectURL(alamat); gagal(new Error('Foto tidak bisa dibuka. Pilih foto lain.')); };
      img.src = alamat;
    });
  }

  function kanvas(lebar, tinggi) {
    const k = document.createElement('canvas');
    k.width = lebar;
    k.height = tinggi;
    return k;
  }

  function jadiJpeg(sumber, maks) {
    for (const mutu of [0.9, 0.82, 0.74, 0.66, 0.56, 0.46, 0.36, 0.26]) {
      const url = sumber.toDataURL('image/jpeg', mutu);
      if ((url.length - 23) * 0.75 <= maks) return url;
    }
    throw new Error('Foto tidak bisa diperkecil. Pilih foto lain.');
  }

  function hasilkan(layar, { maks, profil }) {
    const url = jadiJpeg(layar, maks);
    if (!profil) return { url, foto: url.split(',')[1] };
    const kecil = kanvas(96, 128);
    const g = kecil.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(layar, 0, 0, 96, 128);
    const urlKecil = kecil.toDataURL('image/jpeg', 0.8);
    return { url, urlKecil, foto: url.split(',')[1], kecil: urlKecil.split(',')[1] };
  }

  /**
   * Buka pengatur foto. simpan(hasil, reqId) harus mengembalikan { success, message }.
   * ulangi() membuka pemilih berkas lagi.
   */
  App.aturFoto = async (berkas, { nama, tombolSimpan = 'Simpan Foto', simpan, ulangi, persegi, izin }) => {
    const L = persegi ? persegi : 600;
    const T = persegi ? persegi : 800;
    const hasil = { maks: persegi ? 120 * 1024 : MAKS_BYTE, profil: !persegi };
    let img;
    try { img = await muatGambar(berkas, persegi ? 200 : 150, 200); } catch (galat) { ui.toast(galat.message, 'gagal'); return; }

    const d = ui.dialog({
      judul: 'Atur foto', tahan: true,
      isi: html`
        ${nama ? html`<p class="-mt-2 font-semibold">${nama}</p>` : ''}
        <div class="bingkai-atur ${persegi ? 'bingkai-persegi' : ''}">
          <canvas width="${L}" height="${T}" tabindex="0" aria-label="Pratinjau foto. Geser dengan jari, tetikus, atau tombol panah."></canvas>
          <span class="panduan-wajah" aria-hidden="true"></span>
        </div>
        <p class="text-center text-sm text-teks-2">Posisikan wajah di dalam garis. Geser untuk mengatur.</p>
        <label class="flex items-center gap-3 text-sm font-semibold">${ui.ikon('zoom-in')}<span class="sr-only">Perbesar</span>
          <input type="range" class="geser" min="1" max="4" step="0.01" value="1"></label>
        ${izin ? html`<label class="centang-baris gap-3 text-sm font-semibold"><input type="checkbox" data-izin><span>${izin}</span></label>` : ''}
        <div data-pesan></div>
        <div class="grid grid-cols-2 gap-3">
          <button type="button" class="tombol tombol-garis px-2 whitespace-nowrap" data-ulangi>${ui.ikon('rotate-ccw')}<span>Ulangi</span></button>
          <button type="button" class="tombol tombol-utama px-2 whitespace-nowrap" data-simpan>${ui.ikon('check')}<span>${tombolSimpan}</span></button>
        </div>`
    });

    const layar = d.querySelector('canvas');
    const g = layar.getContext('2d');
    const geser = d.querySelector('input[type="range"]');
    const dasar = Math.max(L / img.naturalWidth, T / img.naturalHeight);
    let skala = dasar;
    let x = (L - img.naturalWidth * skala) / 2;
    let y = (T - img.naturalHeight * skala) / 2;

    const gambar = () => {
      const w = img.naturalWidth * skala;
      const h = img.naturalHeight * skala;
      x = Math.min(0, Math.max(L - w, x)); // bingkai selalu terisi penuh
      y = Math.min(0, Math.max(T - h, y));
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, L, T);
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, x, y, w, h);
    };
    const perbesar = (nilai) => {
      const z = Math.min(4, Math.max(1, nilai));
      const lama = skala;
      skala = dasar * z;
      x = L / 2 - ((L / 2 - x) * skala) / lama;
      y = T / 2 - ((T / 2 - y) * skala) / lama;
      geser.value = z;
      gambar();
    };
    gambar();

    const jari = new Map();
    const jarak = () => { const [a, b] = [...jari.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    layar.addEventListener('pointerdown', (e) => { layar.setPointerCapture(e.pointerId); jari.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
    layar.addEventListener('pointermove', (e) => {
      const lama = jari.get(e.pointerId);
      if (!lama) return;
      const awal = jari.size === 2 ? jarak() : 0;
      jari.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (jari.size === 2) { if (awal) perbesar((skala / dasar) * (jarak() / awal)); return; }
      const rasio = L / layar.clientWidth;
      x += (e.clientX - lama.x) * rasio;
      y += (e.clientY - lama.y) * rasio;
      gambar();
    });
    ['pointerup', 'pointercancel'].forEach((n) => layar.addEventListener(n, (e) => jari.delete(e.pointerId)));
    layar.addEventListener('keydown', (e) => {
      const arah = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
      if (!arah) return;
      e.preventDefault();
      x += arah[0];
      y += arah[1];
      gambar();
    });
    geser.addEventListener('input', () => perbesar(Number(geser.value)));

    const tombolUlang = d.querySelector('[data-ulangi]');
    const tombol = d.querySelector('[data-simpan]');
    const pesan = d.querySelector('[data-pesan]');
    tombolUlang.addEventListener('click', () => { ui.tutupDialog(); if (ulangi) ulangi(); });

    // Percobaan ulang memakai hasil dan nomor permintaan yang sama.
    let siap = null;
    let reqId = '';
    const ubah = () => { siap = null; };
    layar.addEventListener('pointerup', ubah);
    layar.addEventListener('keyup', ubah);
    geser.addEventListener('input', ubah);
    tombol.addEventListener('click', async () => {
      const centang = d.querySelector('[data-izin]');
      if (centang && !centang.checked) {
        App.pasang(pesan, ui.peringatan('merah', 'Centang pernyataan izin publikasi lebih dulu.'));
        centang.focus();
        return;
      }
      try {
        if (!siap) { siap = hasilkan(layar, hasil); reqId = App.api.idUnik(); }
      } catch (galat) { ui.toast(galat.message, 'gagal'); return; }
      pesan.textContent = '';
      ui.sibuk(tombol, 'Mengunggah…');
      tombolUlang.disabled = geser.disabled = true;
      layar.style.pointerEvents = 'none';
      const r = await simpan(siap, reqId);
      if (!d.isConnected) return;
      if (r.success) { ui.tutupDialog(); return; }
      ui.selesaiSibuk(tombol);
      tombolUlang.disabled = geser.disabled = false;
      layar.style.pointerEvents = '';
      App.pasang(tombol, html`${ui.ikon('refresh-cw')}<span>Coba Lagi</span>`);
      App.pasang(pesan, ui.peringatan('merah', r.message));
    });
  };

  /** Unggah ke server, lalu tampilkan foto baru di semua tempat. */
  App.unggahFoto = async (jenis, id, hasil, reqId) => {
    const r = await App.api.tulis('fotoSimpan', { jenis, id, foto: hasil.foto, kecil: hasil.kecil }, { reqId });
    if (r.success) {
      App.foto.simpan(r.data.fotoId, hasil);
      App.api.basi();
      App.fotoTersimpan(jenis, id, r.data.fotoId);
      ui.toast('Foto tersimpan.');
    }
    return r;
  };
})();
