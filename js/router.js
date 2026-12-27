/* Router berbasis hash. Halaman dibuat sekali lalu disembunyikan atau ditampilkan. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;

  let portalAktif = null;
  let wadahIsi = null;
  let halamanAktif = '';
  let alamatAktif = '';
  const halamanDom = new Map();
  const posisiGulir = new Map();
  let urutan = 0;

  const sekarang = () => {
    const [bagian = '', halaman = '', ...sisa] = location.hash.replace(/^#\/?/, '').split('/');
    return { bagian, halaman, sisa };
  };
  const ganti = (hash) => { history.replaceState(null, '', hash); jalankan(); };

  /** Halaman di luar kerangka portal. */
  function layar(akar, gambar, judul) {
    reset();
    gambar(akar);
    window.scrollTo(0, 0);
    if (judul) document.title = judul + ' · ' + App.identitasPondok.nama_pondok;
  }

  function reset() {
    portalAktif = null;
    wadahIsi = null;
    halamanAktif = '';
    alamatAktif = '';
    halamanDom.clear();
    posisiGulir.clear();
  }

  /** Landing page: skripnya baru diunduh saat dibuka. */
  async function situs(akar, tujuan, giliran) {
    if (!App.halamanSitus) {
      try {
        await Promise.all(['js/bagan.js', 'js/situs.js'].map(App.muatSkrip));
      } catch (e) {
        if (giliran === urutan) layar(akar, (a) => App.pasang(a, html`<div class="p-4">${ui.galat({ teks: e.message })}<a class="tombol tombol-utama mt-3 w-full" href="#/masuk">Masuk</a></div>`), 'Beranda');
        return;
      }
      if (giliran !== urutan) return;
    }
    layar(akar, (a) => App.halamanSitus(a, tujuan));
    document.title = App.identitasPondok.nama_pondok;
  }

  async function jalankan() {
    const giliran = ++urutan;
    const akar = document.getElementById('app');
    const sesi = App.sesi.ambil();
    const { bagian, halaman, sisa } = sekarang();
    ui.tutupDialog();

    if (!sesi) {
      if (bagian === 'aktivasi') return layar(akar, (a) => App.halamanOtp(a, 'aktivasi'), 'Aktivasi akun');
      if (bagian === 'lupa') return layar(akar, (a) => App.halamanOtp(a, 'lupa'), 'Lupa password');
      // Tautan lama dari pesan WhatsApp dan kartu akun (?unit=…) tetap langsung ke halaman masuk.
      if (bagian === '' && new URLSearchParams(location.search).has('unit')) return ganti('#/masuk');
      if (bagian === '' || bagian === 'situs') return situs(akar, halaman, giliran);
      if (bagian !== 'masuk') return ganti('#/masuk');
      return layar(akar, App.halamanMasuk, 'Masuk');
    }
    // Password sementara harus diganti sebelum membuka apa pun.
    if (sesi.wajibGanti) {
      if (bagian !== 'ganti-password') return ganti('#/ganti-password');
      return layar(akar, App.halamanGantiPassword, 'Ganti password');
    }
    if (bagian === 'situs') return situs(akar, halaman, giliran);
    const boleh = App.sesi.portal(sesi);
    const awal = boleh.length > 1 ? '#/pilih-portal' : '#/' + boleh[0];
    if (!boleh.length) return App.sesi.akhiri('Akun ini belum punya portal.');
    if (['', 'masuk', 'ganti-password', 'aktivasi', 'lupa'].includes(bagian)) return ganti(awal);
    if (bagian === 'pilih-portal') return layar(akar, App.halamanPilihPortal, 'Pilih portal');
    if (bagian === 'foto') {
      if (!App.punyaIsianFoto(sesi)) return ganti(awal);
      return layar(akar, App.halamanFoto, 'Unggah foto');
    }
    // Penjaga akses tampilan. Server tetap memeriksa hak akses pada setiap permintaan.
    if (!boleh.includes(bagian)) {
      ui.toast('Halaman itu tidak tersedia untuk akun Anda.', 'gagal');
      return ganti(awal);
    }
    const def = App.PORTAL[bagian];
    if (!def.menu.some((m) => m.id === halaman)) return ganti('#/' + bagian + '/' + def.menu[0].id);

    if (portalAktif !== bagian) {
      reset();
      portalAktif = bagian;
      wadahIsi = App.kerangka(akar, bagian);
    }
    App.tandaiMenu(halaman);
    const judulMenu = def.menu.find((m) => m.id === halaman).label;
    document.title = judulMenu + ' · ' + def.nama;

    if (!App.halaman[bagian]) {
      App.pasang(wadahIsi, ui.memuat(3));
      try {
        await App.muatSkrip('js/pages/' + bagian + '.js');
      } catch (e) {
        if (giliran === urutan) { App.pasang(wadahIsi, ui.galat({ teks: e.message })); portalAktif = null; }
        return;
      }
      if (giliran !== urutan) return;
      wadahIsi.textContent = '';
    }

    const alamat = [halaman, ...sisa].join('/');
    if (alamatAktif) posisiGulir.set(alamatAktif, window.scrollY);
    let el = halamanDom.get(halaman);
    if (!el) {
      el = document.createElement('section');
      el.className = 'halaman';
      el.dataset.halaman = halaman;
      wadahIsi.appendChild(el);
      // Halaman boleh mengembalikan { tampil(sisa) } yang dipanggil setiap kali dibuka.
      halamanDom.set(halaman, { el, kendali: App.halaman[bagian][halaman](el) });
      el = halamanDom.get(halaman);
    }
    const isi = el;
    halamanDom.forEach((x) => { x.el.hidden = x !== isi; });
    isi.kendali?.tampil?.(sisa);
    const pindah = alamatAktif !== '' && alamatAktif !== alamat;
    halamanAktif = halaman;
    alamatAktif = alamat;
    // Formulir selalu dibuka dari atas; daftar kembali ke posisi terakhirnya.
    window.scrollTo(0, sisa.length > 1 ? 0 : posisiGulir.get(alamat) || 0);
    // Pembaca layar diberi tahu halaman baru lewat fokus pada judul.
    if (pindah) [...isi.el.querySelectorAll('h1')].find((h) => h.offsetParent)?.focus({ preventScroll: true });
  }

  /** Pindah alamat tanpa menambah riwayat, lalu langsung digambar. */
  const ke = (hash) => ganti(hash);

  App.router = { jalankan, reset, sekarang, ke };
  App.aksi('muat-ulang', () => { App.router.reset(); jalankan(); });
})();
