/* Kerangka portal: header identitas, sidebar desktop, navigasi bawah HP, dan laci menu Admin. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;

  const M = (id, label, ikon) => ({ id, label, ikon });
  App.PORTAL = {
    wali: {
      nama: 'Wali Santri', ikon: 'users',
      menu: [M('beranda', 'Beranda', 'house'), M('hafalan', 'Hafalan', 'book-open'), M('absen', 'Absen', 'calendar-check'),
        M('tagihan', 'Tagihan', 'receipt-text'), M('catatan', 'Catatan', 'notebook-pen'), M('pelanggaran', 'Pelanggaran', 'triangle-alert'), M('akun', 'Akun', 'circle-user-round')]
    },
    tahfizh: {
      nama: 'Ustadz Tahfizh', ikon: 'book-open',
      menu: [M('beranda', 'Beranda', 'house'), M('setoran', 'Setoran', 'book-open'), M('catatan', 'Catatan', 'notebook-pen'), M('akun', 'Akun', 'circle-user-round')]
    },
    taklim: {
      nama: 'Ustadz Taklim', ikon: 'library',
      menu: [M('beranda', 'Beranda', 'house'), M('absen', 'Absen', 'calendar-check'), M('catatan', 'Catatan', 'notebook-pen'), M('akun', 'Akun', 'circle-user-round')]
    },
    musyrif: {
      nama: 'Musyrif', ikon: 'building-2',
      menu: [M('beranda', 'Beranda', 'house'), M('kegiatan', 'Kegiatan', 'clipboard-check'), M('pelanggaran', 'Pelanggaran', 'triangle-alert'),
        M('tamu', 'Tamu', 'door-open'), M('catatan', 'Catatan', 'notebook-pen'), M('laporan', 'Laporan', 'chart-column'), M('akun', 'Akun', 'circle-user-round')]
    },
    mudir: {
      nama: 'Mudir', ikon: 'landmark',
      menu: [M('beranda', 'Beranda', 'house'), M('pelanggaran', 'Pelanggaran', 'shield-check'), M('laporan', 'Laporan', 'chart-column'),
        M('data-induk', 'Data Induk', 'database'), M('akun', 'Akun', 'circle-user-round')]
    },
    admin: {
      nama: 'Admin', ikon: 'user-cog', laci: true,
      // Menu Supreme hanya untuk Admin Putra: hanya server Putra yang bisa memberi token delegasi.
      get menu() {
        const dasar = [M('dasbor', 'Dasbor', 'layout-dashboard'), M('data-induk', 'Data Induk', 'database'), M('akun', 'Akun', 'user-cog'),
          M('tagihan', 'Tagihan', 'receipt-text'), M('rekap', 'Rekap dan Laporan', 'chart-column'), M('notifikasi', 'Notifikasi WA', 'message-square'),
          M('arsip', 'Arsip Media', 'archive'), M('pengaturan', 'Pengaturan', 'settings')];
        const sesi = App.sesi && App.sesi.ambil();
        if (sesi && sesi.unit === 'putra') dasar.splice(5, 0, M('supreme', 'Supreme', 'landmark'));
        return dasar;
      }
    }
  };

  const identitasSesi = (portal, sesi) => {
    if (portal === 'wali') {
      const anak = (sesi.anak || []).find((a) => a.id === sesi.anakAktif) || (sesi.anak || [])[0];
      if (anak) return { nama: anak.nama, sub: anak.sub, fotoId: anak.fotoId, banyak: sesi.anak.length > 1 };
    }
    return { nama: sesi.nama, sub: App.PORTAL[portal].nama + ' · ' + App.unit.nama(sesi.unit), fotoId: sesi.fotoId };
  };

  const kepalaIdentitas = (portal, sesi) => {
    const i = identitasSesi(portal, sesi);
    const isi = ui.identitas({ nama: i.nama, sub: i.sub, fotoId: i.fotoId, terang: true });
    if (!i.banyak) return isi;
    return html`<button type="button" class="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl text-left" data-aksi="pilih-anak">
      ${isi}<span class="flex items-center gap-1 text-sm text-white/90"><span class="sr-only">Ganti anak</span>${ui.ikon('chevron-down')}</span></button>`;
  };

  const identitasAdmin = (sesi) => ui.identitas({ nama: sesi.nama, sub: 'Admin', fotoId: sesi.fotoId, ukuran: 32 });

  /** Perbarui identitas di header setelah profil atau foto berubah. */
  App.perbaruiKepala = () => {
    const sesi = App.sesi.ambil();
    const portal = App.router.sekarang().bagian;
    if (!sesi || !App.PORTAL[portal]) return;
    document.querySelectorAll('[data-identitas]').forEach((el) => App.pasang(el, kepalaIdentitas(portal, sesi)));
    document.querySelectorAll('[data-identitas-admin]').forEach((el) => App.pasang(el, identitasAdmin(sesi)));
  };

  const tautanMenu = (portal, m, kelas) => html`
    <a href="#/${portal}/${m.id}" class="${kelas}" data-menu="${m.id}">${ui.ikon(m.ikon)}<span>${m.label}</span></a>`;

  const tombolGantiPortal = (sesi, kelas) => App.sesi.portal(sesi).length > 1
    ? html`<a href="#/pilih-portal" class="${kelas}">${ui.ikon('arrow-left-right')}<span>Ganti portal</span></a>` : '';

  /** Bangun kerangka sekali per portal; perpindahan menu hanya mengganti isi. */
  App.kerangka = (akar, portal) => {
    const def = App.PORTAL[portal];
    const sesi = App.sesi.ambil();
    const konfig = App.identitasPondok;
    const bawah = def.menu.length > 5 ? def.menu.slice(0, 4) : def.menu;
    const sisa = def.menu.slice(bawah.length);

    App.pasang(akar, html`
      <a href="#isi" class="lewati" data-aksi="ke-isi">Lewati ke isi</a>
      <div class="min-h-dvh lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside class="motif sticky top-0 hidden h-dvh flex-col gap-4 overflow-y-auto p-4 text-white lg:flex" aria-label="Menu ${def.nama}">
          <div class="flex items-center gap-3">
            ${ui.lambang(konfig.ikon_url)}
            <span class="text-sm font-semibold leading-snug" data-nama-pondok>${konfig.nama_pondok}</span>
          </div>
          ${def.laci ? '' : html`<div class="rounded-2xl bg-white/10 p-3" data-identitas>${kepalaIdentitas(portal, sesi)}</div>`}
          <nav class="grid gap-1">${def.menu.map((m) => tautanMenu(portal, m, 'menu-samping'))}</nav>
          <div class="mt-auto grid gap-1">
            ${tombolGantiPortal(sesi, 'menu-samping')}
            <button type="button" class="menu-samping" data-aksi="keluar">${ui.ikon('log-out')}<span>Keluar</span></button>
          </div>
        </aside>

        <div class="flex min-w-0 flex-col">
          ${def.laci ? html`
            <header class="sticky top-0 z-20 flex items-center gap-3 border-b border-garis bg-white px-4 py-2.5 lg:px-8">
              <button type="button" class="tombol-ikon lg:hidden" data-aksi="buka-laci" data-nilai="${portal}" aria-label="Buka menu">${ui.ikon('menu', 'size-6')}</button>
              <span class="badge badge-ungu">${App.unit.nama(sesi.unit)}</span>
              <span class="ml-auto min-w-0" data-identitas-admin>${identitasAdmin(sesi)}</span>
            </header>` : html`
            <header class="motif sticky top-0 z-20 px-4 py-3 text-white lg:hidden" data-identitas>${kepalaIdentitas(portal, sesi)}</header>`}
          <main id="isi" class="mx-auto w-full flex-1 px-4 pt-5 ${def.laci ? 'max-w-6xl' : 'max-w-5xl pb-28'} lg:px-8 lg:pb-10"></main>
        </div>
      </div>
      ${def.laci ? '' : html`
        <nav class="nav-bawah lg:hidden" aria-label="Menu utama">
          ${bawah.map((m) => tautanMenu(portal, m, 'menu-bawah'))}
          ${sisa.length ? html`<button type="button" class="menu-bawah" data-aksi="menu-lainnya" data-nilai="${portal}" data-lainnya="${sisa.map((m) => m.id).join(' ')}" aria-haspopup="dialog">${ui.ikon('ellipsis')}<span>Lainnya</span></button>` : ''}
        </nav>`}`);
    return akar.querySelector('#isi');
  };

  /** Tandai menu yang sedang dibuka. */
  App.tandaiMenu = (halaman) => {
    document.querySelectorAll('[data-menu]').forEach((a) => {
      if (a.dataset.menu === halaman) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    const lainnya = document.querySelector('[data-lainnya]');
    if (lainnya) {
      if (lainnya.dataset.lainnya.split(' ').includes(halaman)) lainnya.setAttribute('aria-current', 'page');
      else lainnya.removeAttribute('aria-current');
    }
  };

  const menuDialog = (portal, daftar, judul, jenis) => {
    const sesi = App.sesi.ambil();
    const aktif = App.router.sekarang().halaman;
    ui.dialog({
      judul, jenis,
      isi: html`<nav class="grid gap-1" aria-label="${judul}">
        ${daftar.map((m) => html`<a href="#/${portal}/${m.id}" class="menu-lembar" data-aksi="menu-pilih" ${m.id === aktif ? App.mentah('aria-current="page"') : ''}>${ui.ikon(m.ikon)}<span>${m.label}</span></a>`)}
        ${tombolGantiPortal(sesi, 'menu-lembar')}
        <button type="button" class="menu-lembar text-bahaya" data-aksi="keluar">${ui.ikon('log-out')}<span>Keluar</span></button>
      </nav>`
    });
  };

  App.aksi('menu-lainnya', (el) => {
    const portal = el.dataset.nilai;
    menuDialog(portal, App.PORTAL[portal].menu.slice(4), 'Lainnya', 'bawah');
  });
  App.aksi('buka-laci', (el) => {
    const portal = el.dataset.nilai;
    menuDialog(portal, App.PORTAL[portal].menu, 'Menu Admin', 'laci');
  });
  App.aksi('menu-pilih', (el) => { ui.tutupDialog(); location.hash = el.getAttribute('href'); });
  App.aksi('ke-isi', () => { const isi = document.getElementById('isi'); isi.tabIndex = -1; isi.focus(); });

  App.aksi('keluar', () => {
    ui.tutupDialog();
    ui.konfirmasi({
      judul: 'Keluar dari akun?', teks: 'Data akun ini akan dihapus dari perangkat.', ya: 'Keluar',
      lanjut: () => {
        // Server diberi tahu di latar; perangkat langsung dibersihkan.
        App.api.tulis('keluar');
        App.sesi.akhiri('Anda sudah keluar.');
      }
    });
  });

  App.aksi('pilih-anak', () => {
    const sesi = App.sesi.ambil();
    const aktif = sesi.anakAktif || sesi.anak[0].id;
    ui.dialog({
      judul: 'Pilih anak', jenis: 'bawah',
      isi: html`<div class="grid gap-2">${sesi.anak.map((a) => html`
        <button type="button" class="kartu kartu-tekan" data-aksi="ganti-anak" data-nilai="${a.id}" aria-pressed="${a.id === aktif}">
          ${ui.identitas({ nama: a.nama, sub: a.sub, fotoId: a.fotoId })}
          ${a.id === aktif ? html`<span class="text-primary">${ui.ikon('circle-check')}<span class="sr-only">Sedang dipilih</span></span>` : ''}
        </button>`)}</div>`
    });
  });
  App.aksi('ganti-anak', (el) => {
    App.sesi.ubah({ anakAktif: el.dataset.nilai });
    ui.tutupDialog();
    App.router.reset();
    App.router.jalankan();
  });

  /* ---------- Foto profil ---------- */
  /** Akun ini punya foto yang bisa diisi: anak bagi wali, diri sendiri bagi pegawai. */
  App.punyaIsianFoto = (s) => (s.anak || []).length > 0 || !!s.pegawai;
  /** Masih ada foto yang kosong. */
  App.butuhFoto = (s) => (s.anak || []).some((a) => !a.fotoId) || (!!s.pegawai && !s.fotoId);

  /** Catat foto baru di sesi, lalu beri tahu layar yang sedang terbuka. */
  App.fotoTersimpan = (jenis, id, fotoId) => {
    const s = App.sesi.ambil();
    if (!s) return;
    if (jenis === 'santri' && (s.anak || []).some((a) => a.id === id)) {
      App.sesi.ubah({ anak: s.anak.map((a) => (a.id === id ? { ...a, fotoId } : a)) });
    }
    if (jenis === 'pegawai' && s.pegawai && s.pegawai.id === id) App.sesi.ubah({ fotoId });
    App.perbaruiKepala();
    document.dispatchEvent(new CustomEvent('lptq:foto', { detail: { jenis, id, fotoId } }));
  };

  // Kunci pemilih "unggah:<jenis>:<id>": atur foto lalu langsung simpan.
  App.foto.terima('unggah', (berkas, [jenis, id], input) => App.aturFoto(berkas, {
    nama: input.getAttribute('aria-label').split(' untuk ')[1] || '',
    simpan: (hasil, reqId) => App.unggahFoto(jenis, id, hasil, reqId),
    ulangi: () => input.click()
  }));

  /* ---------- Isi halaman yang dipakai beberapa portal ---------- */
  const pengingatFoto = (App.pengingatFoto = (portal) => {
    const s = App.sesi.ambil();
    if (!App.butuhFoto(s)) return '';
    return html`<a href="#/foto" class="kartu kartu-tekan kartu-pengingat">
      <span class="flex min-w-0 items-center gap-3">
        <span class="ikon-kartu">${ui.ikon('camera', 'size-6')}</span>
        <span class="min-w-0"><span class="block font-semibold">${portal === 'wali' ? 'Lengkapi foto santri' : 'Lengkapi foto profil'}</span>
          <span class="block text-sm text-teks-2">Foto membantu mengenali nama dengan tepat.</span></span>
      </span>
      <span class="text-primary">${ui.ikon('chevron-right')}</span>
    </a>`;
  });

  /** Beranda: pengingat foto, pintasan menu, dan daftar santri binaan untuk pegawai. */
  App.halamanBeranda = (portal, daftar, { binaan } = {}) => (el) => {
    const menu = App.PORTAL[portal].menu;
    App.pasang(el, html`${ui.judul('Beranda')}
      <div class="grid gap-3">
        <div data-pengingat></div>
        <div class="grid gap-3 sm:grid-cols-2">
          ${daftar.map(([id, keterangan]) => {
            const m = menu.find((x) => x.id === id);
            return html`<a href="#/${portal}/${id}" class="kartu kartu-tekan">
              <span class="flex min-w-0 items-center gap-3">
                <span class="ikon-kartu">${ui.ikon(m.ikon, 'size-6')}</span>
                <span class="min-w-0"><span class="block font-semibold">${m.label}</span><span class="block text-sm text-teks-2">${keterangan}</span></span>
              </span>
              <span class="text-primary">${ui.ikon('chevron-right')}</span>
            </a>`;
          })}
        </div>
        ${binaan ? html`<section class="mt-3 grid gap-3" data-binaan></section>` : ''}
      </div>`);
    let daftarBinaan = null;
    if (binaan) {
      App.muatSkrip('js/binaan.js').then(() => {
        daftarBinaan = App.binaan(el.querySelector('[data-binaan]'), binaan);
      }).catch((e) => App.pasang(el.querySelector('[data-binaan]'), ui.galat({ teks: e.message })));
    }
    return {
      tampil() {
        App.pasang(el.querySelector('[data-pengingat]'), pengingatFoto(portal));
        daftarBinaan?.segarkan();
      }
    };
  };

  /** Halaman yang kodenya baru diunduh saat pertama dibuka. buat(el) mengembalikan { tampil }. */
  App.halamanMalas = (berkas, buat) => (el) => {
    let kendali = null;
    let tunggu = null;
    App.pasang(el, ui.memuat(3));
    // Beberapa berkas dijalankan sesuai urutan penulisannya.
    Promise.all([].concat(berkas).map(App.muatSkrip)).then(() => {
      kendali = buat(el);
      if (tunggu) kendali.tampil(tunggu);
    }).catch((e) => App.pasang(el, ui.galat({ teks: e.message })));
    return { tampil(sisa = []) { if (kendali) kendali.tampil(sisa); else tunggu = sisa; } };
  };
  App.halamanAkun = App.halamanMalas('js/akun.js', (el) => App.akun(el));

  App.BERKAS_LAPORAN = Object.freeze(['js/admin/umum.js', 'js/akademik/quran.js', 'js/akademik/umum.js', 'js/keuangan/umum.js',
    'js/laporan/ekspor.js', 'js/laporan/grafik.js', 'js/laporan/laporan.js']);
  App.halamanLaporan = (opsi) => App.halamanMalas(App.BERKAS_LAPORAN, (el) => App.laporan(el, opsi()));
  /** Halaman yang punya sub-halaman laporan di alamat #/portal/menu/laporan/... */
  App.denganLaporan = (buatUtama, opsi) => (el) => {
    el.textContent = '';
    const utama = el.appendChild(document.createElement('div'));
    const laporan = el.appendChild(document.createElement('div'));
    utama.dataset.utama = '';
    laporan.dataset.laporanHalaman = '';
    laporan.hidden = true;
    let kendaliUtama = null;
    let kendaliLaporan = null;
    return {
      tampil(sisa = []) {
        const buka = sisa[0] === 'laporan';
        utama.hidden = buka;
        laporan.hidden = !buka;
        // Masing-masing baru disiapkan saat pertama kali dibuka.
        if (buka) {
          kendaliLaporan = kendaliLaporan || App.halamanLaporan(opsi)(laporan);
          kendaliLaporan.tampil(sisa.slice(1));
        } else {
          kendaliUtama = kendaliUtama || buatUtama(utama);
          kendaliUtama.tampil?.(sisa);
        }
      }
    };
  };
})();
