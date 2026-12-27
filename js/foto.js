/* Foto profil: diambil lewat API (bukan tautan publik), digabung per layar, dan disimpan per akun. */
(function () {
  'use strict';
  const App = window.App;
  const MAKS_SIMPAN = 120;
  const memori = new Map();
  const besar = new Map();
  const tidakAda = new Set();
  const diarsipkan = new Set(); // sudah dihapus dari Drive setelah disimpan di PC pondok
  const diminta = new Set();
  let antrean = new Set();
  let jadwal = 0;

  const awalan = () => 'u:' + (App.sesi.ambil()?.akunId || 'tamu') + ':foto:';

  function ambil(id) {
    if (memori.has(id)) return memori.get(id);
    const v = App.simpan.ambil(awalan() + id);
    if (v) memori.set(id, v);
    return v;
  }

  function ingat(id, url) {
    memori.set(id, url);
    // Penyimpanan perangkat dibatasi; yang paling lama dibuang.
    const kunciUrut = awalan() + '_urut';
    const urut = (App.simpan.ambil(kunciUrut) || []).filter((x) => x !== id);
    urut.push(id);
    while (urut.length > MAKS_SIMPAN) App.simpan.hapus(awalan() + urut.shift());
    App.simpan.tulis(awalan() + id, url);
    App.simpan.tulis(kunciUrut, urut);
  }

  function tempel(el, url) {
    if (el.querySelector('img[data-foto]') || !App.urlGambar(url)) return;
    const img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    img.dataset.foto = '';
    img.src = url;
    el.appendChild(img);
  }

  const tempelSemua = (id, url) => document.querySelectorAll('[data-foto-id="' + CSS.escape(id) + '"]').forEach((el) => tempel(el, url));

  async function jalankan() {
    jadwal = 0;
    const daftar = [...antrean];
    antrean = new Set();
    const akun = App.sesi.ambil()?.akunId;
    if (!akun) return;
    for (let i = 0; i < daftar.length; i += 24) {
      const bagian = daftar.slice(i, i + 24);
      bagian.forEach((id) => diminta.add(id));
      App.api.baca('fotoAmbil', { daftar: bagian }).then((r) => {
        bagian.forEach((id) => diminta.delete(id));
        if (!r.success || App.sesi.ambil()?.akunId !== akun) return;
        Object.entries(r.data.foto).forEach(([id, url]) => { ingat(id, url); tempelSemua(id, url); });
        [...r.data.ditolak, ...(r.data.arsip || [])].forEach((id) => tidakAda.add(id));
      });
    }
  }

  App.foto = {
    ambil,
    /** Isi semua tempat foto di dalam elemen; yang belum tersimpan diambil bersama-sama. */
    antre(akar) {
      akar.querySelectorAll('[data-foto-id]').forEach((el) => {
        const id = el.dataset.fotoId;
        if (el.hasAttribute('data-foto-besar')) {
          // Versi kecil yang sudah tersimpan tampil dulu, lalu diganti versi tajam.
          const kecil = ambil(id);
          if (kecil) tempel(el, kecil);
          App.foto.besar(id).then((url) => {
            if (!App.urlGambar(url)) return;
            const img = el.querySelector('img[data-foto]');
            if (img) img.src = url;
            else tempel(el, url);
          });
          return;
        }
        const url = ambil(id);
        if (url) return tempel(el, url);
        if (!tidakAda.has(id) && !diminta.has(id)) antrean.add(id);
      });
      if (antrean.size && !jadwal) jadwal = setTimeout(jalankan, 0);
    },
    /** Foto ukuran penuh, hanya disimpan selama aplikasi terbuka. */
    besar(id) {
      if (!besar.has(id)) {
        besar.set(id, App.api.baca('fotoAmbil', { daftar: [id], besar: true }).then((r) => {
          const url = r.success ? r.data.foto[id] || '' : '';
          if (r.success && (r.data.arsip || []).includes(id)) diarsipkan.add(id);
          if (!url) besar.delete(id);
          return url;
        }));
      }
      return besar.get(id);
    },
    /** Isi pengganti saat foto tidak bisa tampil: sudah diarsipkan, atau gagal dimuat. */
    kosong(id, gagal) {
      const { ui } = App;
      return diarsipkan.has(id) ? ui.peringatan('biru', 'Berkas ini sudah dipindah ke arsip pondok. Salinannya tersimpan di PC pondok.', 'archive')
        : ui.peringatan('merah', gagal);
    },
    /** Setelah mengunggah, foto langsung tampil tanpa mengambil ulang. */
    simpan(id, hasil) {
      ingat(id, hasil.urlKecil);
      besar.set(id, Promise.resolve(hasil.url));
    },
    kosongkan() {
      memori.clear(); besar.clear(); tidakAda.clear(); diminta.clear(); diarsipkan.clear();
      antrean = new Set();
    },

    /** Satu tombol ganti foto; perangkat menawarkan kamera atau galeri sendiri. */
    ganti(kunci, nama, ada) {
      const { html, ui } = App;
      return html`<label class="tombol tombol-garis tombol-berkas">${ui.ikon('camera')}<span>${ada ? 'Ganti Foto' : 'Unggah Foto'}</span>
        <input type="file" class="sr-only" accept="image/jpeg,image/png" data-foto-berkas="${kunci}" aria-label="${ada ? 'Ganti Foto' : 'Unggah Foto'} untuk ${nama}"></label>`;
    },

    /** Dua tombol pemilih foto: kamera dan galeri. "kunci" menandai milik siapa. */
    pemilih(kunci, nama) {
      const { html, ui } = App;
      const tombol = (label, ikon, varian, kamera) => html`
        <label class="tombol tombol-${varian} tombol-berkas">
          ${ui.ikon(ikon)}<span>${label}</span>
          <input type="file" class="sr-only" accept="image/jpeg,image/png" ${kamera ? App.mentah('capture="user"') : ''}
            data-foto-berkas="${kunci}" aria-label="${label}${nama ? ' untuk ' + nama : ''}">
        </label>`;
      return html`<div class="grid gap-2 sm:grid-cols-2">${tombol('Ambil Foto', 'camera', 'utama', true)}${tombol('Pilih dari Galeri', 'image', 'garis', false)}</div>`;
    }
  };

  /* Pilihan berkas di mana pun diteruskan ke penerima sesuai kuncinya. */
  const penerima = new Map();
  App.foto.terima = (awal, fungsi) => penerima.set(awal, fungsi);
  document.addEventListener('change', (e) => {
    const input = e.target;
    if (!input.matches || !input.matches('input[data-foto-berkas]')) return;
    const berkas = input.files && input.files[0];
    const kunci = input.dataset.fotoBerkas;
    input.value = ''; // memilih berkas yang sama lagi tetap terdeteksi
    if (!berkas) return;
    const fungsi = penerima.get(kunci.split(':')[0]);
    if (!fungsi) return;
    App.muatSkrip('js/foto-editor.js')
      .then(() => fungsi(berkas, kunci.split(':').slice(1), input))
      .catch((galat) => App.ui.toast(galat.message, 'gagal'));
  });
})();
