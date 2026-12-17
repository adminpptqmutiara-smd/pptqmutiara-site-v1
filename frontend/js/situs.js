/* Landing page publik (PRD 5.9). Isinya dari Pengaturan Global di server unit putra; tidak ada tombol Daftar. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;

  const MENU = { beranda: 'Beranda', profil: 'Profil', visimisi: 'Visi Misi', kurikulum: 'Kurikulum', struktur: 'Struktural', alumni: 'Alumni', galeri: 'Galeri', pendaftaran: 'Pendaftaran', kontak: 'Kontak' };
  const NAMA = { profil: 'Profil Pondok', visimisi: 'Visi & Misi', kurikulum: 'Kurikulum & Jadwal', struktur: 'Struktur Pengurus', alumni: 'Alumni', galeri: 'Galeri & Berita', pendaftaran: 'Info Pendaftaran', kontak: 'Kontak & Lokasi' };
  const IKON_SOSMED = [[/whats\s*app/i, 'message-circle'], [/youtube/i, 'video'], [/instagram|foto/i, 'camera']];

  let isi = null;       // data terakhir yang digambar
  let akar = null;
  let pengamat = null;

  /* ---------- Gambar publik, dengan cadangan lewat API bila tautan Drive gagal ---------- */
  const cadangan = new Map(); // id → data URL
  let antre = new Set();
  let jadwal = 0;
  const gambar = (g, alt, kelas = '') => html`<img src="${cadangan.get(g.id) || App.urlGambar(g.url)}" alt="${alt}" loading="lazy" decoding="async" data-situs-gambar="${g.id}" class="${kelas}">`;
  async function ambilCadangan() {
    jadwal = 0;
    const ids = [...antre];
    antre = new Set();
    for (let i = 0; i < ids.length; i += 6) {
      const r = await App.api.baca('gambarPublik', { ids: ids.slice(i, i + 6) }, { unit: 'putra' });
      ids.slice(i, i + 6).forEach((id) => {
        const url = r.success ? App.urlGambar(r.data.foto[id]) : '';
        if (url) cadangan.set(id, url);
        document.querySelectorAll('img[data-situs-gambar="' + CSS.escape(id) + '"]').forEach((img) => {
          if (url) img.src = url;
          else img.remove();
        });
      });
    }
  }
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (!img.matches?.('img[data-situs-gambar]')) return;
    const id = img.dataset.situsGambar;
    if (img.src.startsWith('data:')) return img.remove();
    antre.add(id);
    if (!jadwal) jadwal = setTimeout(ambilCadangan, 50);
  }, true);

  /* ---------- Potongan tampilan ---------- */
  const paragraf = (teks, kelas = '') => (teks ? html`<p class="whitespace-pre-line ${kelas}">${teks}</p>` : '');
  const kepalaBagian = (b, tengah = false) => html`
    <header class="${tengah ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'} grid gap-2">
      <p class="situs-tanda ${tengah ? 'justify-self-center' : ''}">${NAMA[b.kode]}</p>
      <h2 class="situs-judul" id="judul-${b.kode}" tabindex="-1">${b.judul}</h2>
      ${b.kode === 'profil' || b.kode === 'visimisi' ? '' : paragraf(b.isi, 'text-teks-2')}
    </header>`;

  const NOMOR = ['ungu', 'kuning', 'toska'];
  const angka = (daftar) => (daftar.length ? html`<ul class="situs-angka">${daftar.map((x) => html`
    <li class="kartu grid content-start gap-1">${x.label ? html`<p class="text-3xl font-extrabold text-primary wrap-anywhere">${x.label}</p>` : ''}
      <h3 class="font-semibold">${x.judul}</h3>${paragraf(x.isi, 'text-sm text-teks-2')}</li>`)}</ul>` : '');

  const BAGIAN = {
    profil: (b) => html`
      <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div class="grid gap-4">${kepalaBagian(b)}${paragraf(b.isi, 'text-teks-2')}</div>
        <div class="grid gap-3">${b.gambar ? html`<figure class="situs-foto">${gambar(b.gambar, b.judul)}</figure>` : ''}${angka(b.item)}</div>
      </div>`,
    visimisi: (b) => html`${kepalaBagian(b, true)}
      ${b.isi ? html`<blockquote class="situs-visi motif"><p class="situs-tanda situs-tanda-terang">Visi</p><p class="text-lg font-bold leading-relaxed whitespace-pre-line lg:text-xl">${b.isi}</p></blockquote>` : ''}
      ${b.item.length ? html`<ol class="situs-kisi situs-kisi-4">${b.item.map((x, i) => html`
        <li class="kartu situs-misi situs-warna-${NOMOR[i % 3]}"><span class="situs-nomor" aria-hidden="true">${i + 1}</span>
          <h3 class="font-semibold">${x.judul}</h3>${paragraf(x.isi, 'text-sm text-teks-2')}</li>`)}</ol>` : ''}`,
    kurikulum: (b) => {
      const kelompok = new Map();
      b.item.forEach((x) => { if (!kelompok.has(x.label)) kelompok.set(x.label, []); kelompok.get(x.label).push(x); });
      return html`${kepalaBagian(b)}
        ${[...kelompok].map(([nama, daftar]) => html`<div class="grid gap-3">
          ${nama ? html`<h3 class="judul-bagian">${nama}</h3>` : ''}
          <ul class="situs-kisi situs-kisi-3">${daftar.map((x, i) => html`<li class="kartu kartu-lembut grid content-start gap-2">
            <span class="situs-nomor situs-warna-${NOMOR[i % 3]}" aria-hidden="true">${i + 1}</span>
            <h4 class="font-semibold">${x.judul}</h4>${paragraf(x.isi, 'text-sm text-teks-2')}</li>`)}</ul></div>`)}
        ${b.jadwal.length ? html`<div class="grid gap-3"><h3 class="judul-bagian">Jadwal Harian Santri</h3>
          <div class="bingkai-tabel"><table class="tabel" aria-label="Jadwal harian santri">
            <thead><tr><th scope="col">Waktu</th><th scope="col">Kegiatan</th><th scope="col">Penanggung jawab</th></tr></thead>
            <tbody>${b.jadwal.map((x) => html`<tr><td class="utama" data-label="Waktu"><div class="font-bold text-primary">${x.judul}</div></td>
              <td data-label="Kegiatan"><div class="whitespace-pre-line">${x.isi}</div></td><td data-label="Penanggung jawab"><div>${x.label || '-'}</div></td></tr>`)}</tbody></table></div></div>` : ''}`;
    },
    struktur: (b) => html`${kepalaBagian(b, true)}
      ${App.bagan(b.pengurus, {
        foto: (p) => html`<span class="simpul-foto" aria-hidden="true">${ui.inisial(p.nama)}${p.foto ? gambar(p.foto, '') : ''}</span>`
      })}`,
    alumni: (b) => html`${kepalaBagian(b)}${angka(b.item)}
      ${b.alumni.length ? html`<ul class="situs-kisi situs-kisi-3">${b.alumni.map((a) => html`
        <li class="kartu grid content-start gap-3">
          <div class="flex items-center gap-3"><span class="simpul-foto" aria-hidden="true">${ui.inisial(a.nama)}</span>
            <span class="min-w-0"><span class="block font-semibold wrap-anywhere">${a.nama}</span>
              ${a.angkatan ? html`<span class="block text-sm text-teks-2">Angkatan ${a.angkatan}</span>` : ''}</span></div>
          ${a.capaian ? ui.badge(a.capaian, 'ungu', 'graduation-cap') : ''}${paragraf(a.kegiatan, 'text-sm text-teks-2')}
        </li>`)}</ul>` : ''}`,
    galeri: (b) => {
      const kartu = (x) => html`<li class="kartu situs-berita">
        ${x.gambar ? html`<figure class="situs-foto">${gambar(x.gambar, x.judul)}</figure>` : ''}
        <div class="grid content-start gap-2">${x.label ? ui.badge(x.label, 'ungu') : ''}<h3 class="font-semibold leading-snug">${x.judul}</h3>
          ${paragraf(x.isi, 'text-sm text-teks-2')}
          ${x.tautan ? html`<a class="tautan gap-1.5" href="${x.tautan}" target="_blank" rel="noopener">Baca selengkapnya<span class="sr-only">: ${x.judul}</span>${ui.ikon('external-link', 'size-4')}</a>` : ''}</div></li>`;
      // Yang berfoto tampil lebih dulu; urutan Admin tetap dipakai di dalam tiap kelompok.
      const urut = [...b.item.filter((x) => x.gambar), ...b.item.filter((x) => !x.gambar)];
      return html`${kepalaBagian(b)}${urut.length ? html`<ul class="situs-kisi situs-kisi-3">${urut.map(kartu)}</ul>` : ''}`;
    },
    pendaftaran: (b) => html`<div class="situs-daftar">
      <div class="flex flex-wrap items-start justify-between gap-3">${kepalaBagian(b)}${b.label ? ui.badge(b.label, 'ungu', 'calendar') : ''}</div>
      ${b.item.length ? html`<ul class="situs-kisi situs-kisi-3">${b.item.map((x) => {
        const baris = x.isi.split('\n').map((t) => t.trim()).filter(Boolean);
        return html`<li class="kartu grid content-start gap-2"><h3 class="font-semibold">${x.judul}</h3>
          ${baris.length ? html`<ul class="grid gap-1.5 text-sm text-teks-2">${baris.map((t) => html`<li class="flex gap-2">${ui.ikon('check', 'size-4 mt-0.5 text-primary')}<span class="min-w-0 wrap-anywhere">${t}</span></li>`)}</ul>` : ''}</li>`;
      })}</ul>` : ''}
      ${b.tautan ? html`<div class="kartu flex flex-wrap items-center justify-between gap-3">
        <p class="font-semibold">Ada pertanyaan seputar pendaftaran?</p>
        <a class="tombol tombol-utama" href="https://wa.me/62${b.tautan.replace(/^0|^62/, '')}" target="_blank" rel="noopener">${ui.ikon('message-circle')}<span>Hubungi Panitia via WhatsApp</span></a></div>` : ''}
    </div>`,
    kontak: (b) => html`${kepalaBagian(b)}
      ${b.item.length ? html`<ul class="situs-kisi situs-kisi-3">${b.item.map((x) => html`
        <li class="kartu kartu-lembut grid content-start gap-1"><h3 class="flex items-center gap-2 font-semibold">${ui.ikon('map-pin', 'size-4 text-primary')}${x.judul}</h3>${paragraf(x.isi, 'text-sm text-teks-2 wrap-anywhere')}</li>`)}</ul>` : ''}
      ${b.tautan ? html`<a class="tombol tombol-garis justify-self-start" href="${b.tautan}" target="_blank" rel="noopener">${ui.ikon('map')}<span>Buka di Google Maps</span></a>` : ''}`
  };

  const hero = (b, adaKurikulum, sesi) => html`
    <section class="situs-hero motif" data-bagian="beranda" aria-labelledby="judul-beranda">
      <div class="situs-lebar grid items-center gap-8 py-10 lg:py-16 ${b.gambar ? 'lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]' : ''}">
        <div class="grid content-start gap-4">
          ${b.label ? html`<p class="situs-tanda situs-tanda-terang">${b.label}</p>` : ''}
          <h1 class="text-3xl font-extrabold leading-tight tracking-tight lg:text-5xl" id="judul-beranda" tabindex="-1">${b.judul}</h1>
          ${paragraf(b.isi, 'max-w-xl text-white/90')}
          <div class="flex flex-wrap gap-3">
            <a class="tombol situs-tombol-terang" href="${sesi ? '#/' : '#/masuk'}">${ui.ikon('log-in')}<span>${sesi ? 'Buka Portal' : 'Masuk ke Portal'}</span></a>
            ${adaKurikulum ? html`<button type="button" class="tombol situs-tombol-samar" data-ke="kurikulum">${ui.ikon('book-open')}<span>Pelajari Kurikulum</span></button>` : ''}
          </div>
          ${b.item?.length ? html`<ul class="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">${b.item.map((x) => html`<li class="flex items-center gap-1.5">${ui.ikon('circle-check', 'size-4 text-amber-200')}<span>${x.judul}</span></li>`)}</ul>` : ''}
        </div>
        ${b.gambar ? html`<figure class="situs-foto situs-foto-hero">${gambar(b.gambar, 'Kegiatan di ' + App.identitasPondok.nama_pondok)}</figure>` : ''}
      </div>
    </section>`;

  const kaki = (bagian) => {
    const kontak = bagian.find((b) => b.kode === 'kontak');
    const sosmed = bagian.find((b) => b.kode === 'sosmed');
    const menu = bagian.filter((b) => MENU[b.kode]);
    const nama = App.identitasPondok.nama_pondok;
    const sesi = App.sesi.ambil();
    return html`<div class="situs-lebar grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div class="grid content-start gap-3">${ui.lambang(App.identitasPondok.ikon_url, 'size-12')}<p class="font-bold" data-nama-pondok>${nama}</p></div>
        <nav class="grid grid-cols-2 content-start gap-x-4 gap-y-1 sm:grid-cols-1" aria-label="Navigasi kaki halaman"><h2 class="col-span-full font-semibold">Navigasi</h2>
          ${menu.map((b) => html`<button type="button" class="situs-tautan-kaki" data-ke="${b.kode}">${MENU[b.kode]}</button>`)}
          <a class="situs-tautan-kaki" href="${sesi ? '#/' : '#/masuk'}">${sesi ? 'Buka Portal' : 'Masuk'}</a></nav>
        ${kontak && kontak.item.length ? html`<div class="grid content-start gap-2"><h2 class="font-semibold">Kontak</h2>
          ${kontak.item.slice(0, 4).map((x) => html`<p class="text-sm text-white/90 wrap-anywhere"><span class="block font-semibold">${x.judul}</span><span class="whitespace-pre-line">${x.isi}</span></p>`)}</div>` : ''}
        ${sosmed && sosmed.item.length ? html`<div class="grid content-start gap-1" data-bagian="sosmed"><h2 class="font-semibold">${sosmed.judul}</h2>
          ${sosmed.item.map((x) => html`<a class="situs-tautan-kaki gap-2" href="${x.tautan}" target="_blank" rel="noopener">${ui.ikon((IKON_SOSMED.find(([p]) => p.test(x.judul)) || [0, 'link'])[1], 'size-4')}<span>${x.judul}</span></a>`)}</div>` : ''}
      </div>
      <div class="situs-lebar border-t border-white/20 py-4 text-sm text-white/85">© ${new Date().getFullYear()} <span data-nama-pondok>${nama}</span></div>`;
  };

  const tautanMenu = (bagian) => bagian.filter((b) => MENU[b.kode]).map((b) => html`<button type="button" class="situs-menu" data-ke="${b.kode}">${MENU[b.kode]}</button>`);

  function keBagian(kode, halus = true) {
    const el = akar?.querySelector('[data-bagian="' + CSS.escape(kode) + '"]');
    if (!el) return;
    const tenang = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'start', behavior: halus && !tenang ? 'smooth' : 'auto' });
    el.querySelector('[tabindex="-1"]')?.focus({ preventScroll: true });
  }

  /** Tandai menu sesuai bagian yang sedang dibaca. */
  function amati() {
    pengamat?.disconnect();
    if (!window.IntersectionObserver) return;
    pengamat = new IntersectionObserver((daftar) => {
      daftar.filter((x) => x.isIntersecting).forEach((x) => {
        akar.querySelectorAll('.situs-menu').forEach((t) => {
          if (t.dataset.ke === x.target.dataset.bagian) t.setAttribute('aria-current', 'true');
          else t.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-35% 0px -60% 0px' });
    akar.querySelectorAll('main [data-bagian]').forEach((el) => pengamat.observe(el));
  }

  function gambarIsi(data) {
    isi = data;
    const sesi = App.sesi.ambil();
    const bagian = data.bagian;
    const beranda = bagian.find((b) => b.kode === 'beranda');
    const lain = bagian.filter((b) => b.kode !== 'beranda' && BAGIAN[b.kode]);
    App.pasang(akar.querySelector('main'), html`
      ${beranda ? hero(beranda, bagian.some((b) => b.kode === 'kurikulum'), sesi) : ''}
      ${lain.map((b, i) => html`<section class="situs-bagian ${i % 2 ? 'situs-selang' : ''}" data-bagian="${b.kode}" aria-labelledby="judul-${b.kode}">
        <div class="situs-lebar grid gap-6">${BAGIAN[b.kode](b)}</div></section>`)}
      ${!bagian.length ? html`<div class="situs-lebar py-10">${ui.kosong({ ikon: 'info', judul: 'Halaman sedang disiapkan', teks: 'Silakan masuk ke portal lewat tombol di atas.' })}</div>` : ''}`);
    App.pasang(akar.querySelector('[data-menu-situs]'), html`${tautanMenu(bagian)}`);
    akar.querySelector('[data-buka-menu]').hidden = !bagian.some((b) => MENU[b.kode]);
    App.pasang(akar.querySelector('footer'), kaki(bagian));
    amati();
  }

  App.aksi('menu-situs', () => {
    const d = ui.dialog({
      judul: 'Menu', jenis: 'bawah',
      isi: html`<nav class="grid grid-cols-2 gap-2" aria-label="Bagian halaman">${(isi?.bagian || []).filter((b) => MENU[b.kode]).map((b) => html`
        <button type="button" class="tombol tombol-garis" data-ke-menu="${b.kode}">${MENU[b.kode]}</button>`)}</nav>`
    });
    d.addEventListener('click', (e) => {
      const t = e.target.closest('[data-ke-menu]');
      if (!t) return;
      const kode = t.dataset.keMenu;
      ui.tutupDialog();
      requestAnimationFrame(() => keBagian(kode));
    });
  });

  /** wadah: elemen aplikasi. tujuan: kode bagian yang langsung dituju (opsional). */
  App.halamanSitus = (wadah, tujuan) => {
    const sesi = App.sesi.ambil();
    const { nama_pondok: nama, ikon_url: ikon } = App.identitasPondok;
    isi = null;
    App.pasang(wadah, html`<div class="situs">
      <a href="#isi" class="lewati" data-aksi="ke-isi">Lewati ke isi</a>
      <header class="situs-kepala">
        <div class="situs-lebar flex min-h-16 items-center justify-between gap-3">
          <button type="button" class="situs-merek" data-ke="beranda">${ui.lambang(ikon, 'size-10')}<span data-nama-pondok>${nama}</span></button>
          <nav class="situs-nav" aria-label="Bagian halaman" data-menu-situs></nav>
          <div class="flex shrink-0 items-center gap-1">
            <a class="tombol tombol-utama tombol-kecil" href="${sesi ? '#/' : '#/masuk'}">${sesi ? 'Buka Portal' : 'Masuk'}</a>
            <button type="button" class="tombol-ikon xl:hidden" data-aksi="menu-situs" aria-label="Buka menu" data-buka-menu hidden>${ui.ikon('menu')}</button>
          </div>
        </div>
      </header>
      <main id="isi" tabindex="-1"><div class="situs-lebar grid gap-4 py-8" role="status" aria-label="Memuat"><div class="rangka h-64"></div><div class="rangka h-32"></div></div></main>
      <footer class="situs-kaki motif"></footer>
    </div>`);
    akar = wadah.firstElementChild;
    const milik = akar;
    akar.addEventListener('click', (e) => {
      const t = e.target.closest('[data-ke]');
      if (t) keBagian(t.dataset.ke);
    });
    let sudah = false;
    const tampil = (d) => {
      if (!milik.isConnected || milik !== akar) return;
      gambarIsi(d);
      if (!sudah && tujuan) requestAnimationFrame(() => keBagian(tujuan, false));
      sudah = true;
    };
    App.api.segar('situs', 'landing', {}, tampil, {
      unit: 'putra', publik: true, paksa: true,
      gagal: (r) => {
        if (!milik.isConnected) return;
        App.pasang(milik.querySelector('main'), html`<div class="situs-lebar py-10">${ui.galat({ teks: r.message })}</div>`);
      }
    });
  };
})();
