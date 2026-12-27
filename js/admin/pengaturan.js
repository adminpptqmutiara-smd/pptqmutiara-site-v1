/* Admin: Pengaturan. Tab Identitas, Konten Landing, Struktur Pengurus, Unit (pembayaran), dan Akun Saya. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const { pasangKirim } = App.adminUmum;

  /* ---------- Data Pengaturan Global, dipakai tiga tab pertama ---------- */
  let data = null;
  let akun = '';
  const pendengar = new Set();
  const gagal = new Set();
  const terima = (d) => { data = d; pendengar.forEach((f) => f(d)); };
  const situs = (App.situsAdmin = {
    data: () => data,
    /** fungsi(data) dipanggil setiap data berubah. galat(pesan) bila belum ada data sama sekali. */
    ikut(fungsi, galat) {
      pendengar.add(fungsi);
      if (galat) gagal.add(galat);
      if (data) fungsi(data);
    },
    muat(paksa) {
      return App.api.segar('situs', 'situsData', {}, terima, { paksa, gagal: (r) => { if (!data) gagal.forEach((f) => f(r.message)); } });
    },
    /** Setelah perubahan tersimpan: ambil ulang agar semua tab mengikuti. */
    sesudah() {
      App.api.basi();
      return situs.muat(true);
    },
    /** Tombol kecil (naik, turun, saklar, hapus): kirim, beri kabar bila gagal, lalu muat ulang. */
    async aksi(tombol, action, isi, pesan) {
      if (tombol) { tombol.disabled = true; tombol.setAttribute('aria-busy', 'true'); }
      const r = await App.api.tulis(action, isi);
      if (tombol) { tombol.disabled = false; tombol.removeAttribute('aria-busy'); }
      if (!r.success) ui.toast(r.message, 'gagal');
      else if (pesan) ui.toast(pesan);
      await situs.sesudah();
      return r;
    }
  });

  const khususPutra = () => ui.peringatan('biru', 'Identitas, konten landing, dan struktur pengurus dikelola Admin Unit Putra.', 'info');
  situs.khususPutra = khususPutra;

  /* ---------- Identitas ---------- */
  const identitas = (wadah) => {
    const pilihan = {}; // ikon yang diganti tetapi belum disimpan
    let berubah = false;
    let gambarSekali = false;
    App.pasang(wadah, ui.memuat(2));

    const nilaiKini = () => ({
      nama: wadah.querySelector('[name="nama_pondok"]')?.value.trim() || data.identitas.nama_pondok,
      ikon: pilihan.ikon ?? data.identitas.ikon_url,
      favicon: pilihan.favicon ?? data.identitas.favicon_url
    });

    const pratinjau = () => {
      const v = nilaiKini();
      const fav = App.urlGambar(v.favicon) || 'assets/favicon.svg';
      return html`
        <figure class="grid gap-2"><figcaption class="text-sm font-semibold">Tab browser</figcaption>
          <div class="contoh-tab"><span class="contoh-tab-isi"><img src="${fav}" alt="Favicon" class="size-4 shrink-0 object-contain"><span class="truncate">${v.nama}</span></span></div></figure>
        <figure class="grid gap-2"><figcaption class="text-sm font-semibold">Navbar, halaman masuk, dan portal</figcaption>
          <div class="motif flex items-center gap-3 rounded-2xl p-3 text-white">${ui.lambang(v.ikon, 'size-11')}<span class="min-w-0 font-bold leading-snug wrap-anywhere">${v.nama}</span></div></figure>
        <figure class="grid gap-2"><figcaption class="text-sm font-semibold">Kepala laporan PDF</figcaption>
          <div class="contoh-kop">${ui.lambang(v.ikon, 'size-11')}<span class="min-w-0 font-bold uppercase leading-snug wrap-anywhere">${v.nama}</span></div></figure>`;
    };
    // Lambang pada pratinjau tidak boleh ikut diganti oleh identitas yang sedang tersimpan.
    const gambarPratinjau = () => {
      const el = wadah.querySelector('[data-pratinjau]');
      App.pasang(el, pratinjau());
      el.querySelectorAll('[data-lambang]').forEach((x) => { x.removeAttribute('data-lambang'); });
    };

    const kartuIkon = (jenis, judul, ket) => {
      const url = nilaiKini()[jenis];
      return html`<div class="grid gap-2" data-kartu-ikon="${jenis}">
        <p class="label-isian !mb-0">${judul}</p>
        <div class="flex flex-wrap items-center gap-3 rounded-2xl bg-soft p-3">
          <span class="contoh-ikon">${App.urlGambar(url) ? html`<img src="${url}" alt="${judul} saat ini" class="size-full object-contain">` : html`<img src="assets/favicon.svg" alt="${judul} bawaan" class="size-full object-contain">`}</span>
          <div class="grid min-w-0 flex-1 gap-2">
            <p class="text-sm text-teks-2">${url ? ket : 'Memakai lambang bawaan.'}</p>
            <div class="flex flex-wrap gap-2">
              <label class="tombol tombol-garis tombol-kecil tombol-berkas">${ui.ikon('upload', 'size-4')}<span>Pilih ${judul}</span>
                <input type="file" class="sr-only" accept="image/png,image/jpeg,image/webp,image/svg+xml" data-berkas-ikon="${jenis}" aria-label="Pilih ${judul}"></label>
              ${url ? html`<button type="button" class="tombol tombol-polos tombol-kecil" data-bawaan="${jenis}">${ui.ikon('rotate-ccw', 'size-4')}<span>Bawaan</span></button>` : ''}
            </div>
          </div>
        </div></div>`;
    };

    const gambarIkon = (jenis) => {
      const el = wadah.querySelector('[data-kartu-ikon="' + jenis + '"]');
      const baru = App.pasang(document.createElement('div'), kartuIkon(jenis, jenis === 'ikon' ? 'Ikon' : 'Favicon', jenis === 'ikon' ? 'Dipakai di navbar, halaman masuk, portal, dan PDF.' : 'Dipakai di tab browser.'));
      el.replaceWith(baru.firstElementChild);
    };
    /** Nilai ikon yang diganti ikut menjadi isian formulir, sehingga kiriman ulang tidak tertukar. */
    const ganti = (jenis, nilai) => {
      pilihan[jenis] = nilai;
      berubah = true;
      const isian = wadah.querySelector('[data-nilai-ikon="' + jenis + '"]');
      isian.name = jenis + '_url';
      isian.value = nilai;
      gambarIkon(jenis);
      gambarPratinjau();
    };

    function gambar() {
      Object.keys(pilihan).forEach((k) => delete pilihan[k]);
      berubah = false;
      gambarSekali = true;
      const baca = !data.kelola;
      App.pasang(wadah, html`<div class="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        <div class="grid gap-4">
          ${baca ? khususPutra() : ''}
          ${baca ? html`<section class="kartu grid gap-3">${ui.rincian([['Nama pondok', data.identitas.nama_pondok]])}</section>`
            : html`<form class="kartu grid grid-cols-1 gap-4" novalidate data-form-identitas>
              ${ui.isian({ id: 'nama_pondok', label: 'Nama pondok', nilai: data.identitas.nama_pondok, maks: 80, wajib: true, bantuan: 'Tampil di header, halaman masuk, pesan, dan laporan.' })}
              ${kartuIkon('ikon', 'Ikon', 'Dipakai di navbar, halaman masuk, portal, dan PDF.')}
              ${kartuIkon('favicon', 'Favicon', 'Dipakai di tab browser.')}
              <input type="hidden" data-nilai-ikon="ikon"><input type="hidden" data-nilai-ikon="favicon">
              <div data-pesan></div>
              ${ui.tombol({ label: 'Simpan Identitas', ikon: 'check', tipe: 'submit' })}
            </form>`}
        </div>
        <section class="kartu grid gap-4"><h2 class="judul-bagian">Pratinjau</h2><div class="grid gap-4" data-pratinjau></div></section>
      </div>`);
      gambarPratinjau();
      const form = wadah.querySelector('form');
      if (!form) return;
      form.addEventListener('input', (e) => {
        if (e.target.name !== 'nama_pondok') return;
        berubah = true;
        gambarPratinjau();
      });
      pasangKirim({
        form,
        periksa: (v) => (v.nama_pondok.trim() ? null : ['nama_pondok', 'Nama pondok wajib diisi.']),
        kirim: (v, reqId) => App.api.tulis('identitasSimpan', v, { reqId }),
        sukses: () => {
          const v = nilaiKini();
          const baru = { nama_pondok: v.nama, ikon_url: v.ikon, favicon_url: v.favicon };
          App.terapkanIdentitas({ ...App.identitasPondok, ...baru });
          App.simpan.tulis('p:putra:konfig', { t: 0, h: '', data: App.identitasPondok });
          data = { ...data, identitas: baru };
          ui.toast('Identitas tersimpan.');
          gambar();
          situs.sesudah();
        }
      });
    }

    wadah.addEventListener('click', (e) => {
      const t = e.target.closest('[data-bawaan]');
      if (t) ganti(t.dataset.bawaan, '');
    });
    wadah.addEventListener('change', async (e) => {
      const input = e.target.closest('[data-berkas-ikon]');
      const berkas = input?.files?.[0];
      if (!berkas) return;
      const jenis = input.dataset.berkasIkon;
      input.value = '';
      try { ganti(jenis, await App.gambarSitus.ikon(berkas, jenis === 'ikon' ? 192 : 64)); } catch (galat) { ui.toast(galat.message, 'gagal'); }
    });

    situs.ikut(() => { if (!berubah || !gambarSekali) gambar(); }, (pesan) => App.pasang(wadah, ui.galat({ teks: pesan })));
    return { tampil: () => situs.muat() };
  };

  const unit = (wadah) => {
    App.pasang(wadah, html`<div class="grid grid-cols-1 gap-4 lg:max-w-xl"><section class="kartu grid gap-3" data-bayar-unit></section></div>`);
    return App.adminBayar(wadah.querySelector('[data-bayar-unit]'));
  };

  const TAB = [
    { id: 'identitas', label: 'Identitas', buat: identitas },
    { id: 'landing', label: 'Konten Landing', buat: (w) => App.adminKonten(w) },
    { id: 'struktur', label: 'Struktur Pengurus', buat: (w) => App.adminStruktur(w) },
    { id: 'unit', label: 'Unit', buat: unit },
    { id: 'akun', label: 'Akun Saya', buat: (w) => App.akun(w, { judul: '' }) }
  ];

  App.adminPengaturan = (el) => {
    // Data akun sebelumnya tidak boleh tampil untuk akun lain.
    const kini = App.sesi.ambil().akunId;
    if (akun !== kini) { akun = kini; data = null; pendengar.clear(); gagal.clear(); }
    const dibuat = new Map();
    App.pasang(el, html`${ui.judul('Pengaturan')}
      <nav class="tab-bar" aria-label="Bagian pengaturan">${TAB.map((t) => html`<a class="tab" href="#/admin/pengaturan/${t.id}" data-tab="${t.id}">${t.label}</a>`)}</nav>
      ${TAB.map((t) => html`<div data-isi-tab="${t.id}" hidden></div>`)}`);
    return {
      tampil(sisa = []) {
        // "pembayaran" adalah tautan lama dari menu Tagihan.
        const minta = sisa[0] === 'pembayaran' ? 'unit' : sisa[0];
        const tab = TAB.find((t) => t.id === minta) || TAB[0];
        el.querySelectorAll('[data-tab]').forEach((a) => {
          if (a.dataset.tab === tab.id) a.setAttribute('aria-current', 'page');
          else a.removeAttribute('aria-current');
        });
        el.querySelector('[data-tab="' + tab.id + '"]').scrollIntoView({ block: 'nearest', inline: 'nearest' });
        el.querySelectorAll('[data-isi-tab]').forEach((w) => { w.hidden = w.dataset.isiTab !== tab.id; });
        let kendali = dibuat.get(tab.id);
        if (!kendali) {
          kendali = tab.buat(el.querySelector('[data-isi-tab="' + tab.id + '"]')) || {};
          dibuat.set(tab.id, kendali);
        }
        kendali.tampil?.(sisa.slice(1));
      }
    };
  };
})();
