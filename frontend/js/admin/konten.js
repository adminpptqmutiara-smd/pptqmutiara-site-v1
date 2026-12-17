/* Admin: Konten Landing. Susunan bagian, isi tiap bagian, daftar materi, galeri, dan data alumni. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const situs = App.situsAdmin;
  const { formDialog, pasangKirim, daftarBerhalaman, isianCari, tunda } = App.adminUmum;

  const PANJANG = new Set(['beranda:isi', 'profil:isi', 'visimisi:isi', 'kurikulum:isi', 'struktur:isi', 'alumni:isi', 'galeri:isi', 'pendaftaran:isi', 'kontak:isi', 'sosmed:isi']);
  const PERLU_PENGESAHAN = { kurikulum: 'Tampilkan setelah materinya disahkan Yayasan.', struktur: 'Tampilkan setelah susunannya disahkan Yayasan.' };

  const milik = (d, kode, jenis) => d.butir.filter((x) => x.bagian === kode && x.jenis === jenis);

  /** Apakah ada yang bisa dilihat pengunjung bila bagian ini ditampilkan. Mengikuti aturan server. */
  const berisi = (d, b) => {
    const kode = b.bagian;
    if (kode === 'beranda') return true;
    if (kode === 'struktur') return d.pengurus.some((p) => p.tampil);
    const butir = d.butir.some((x) => x.bagian === kode && x.tampil);
    if (kode === 'alumni') return !!(b.isi || b.tautan || butir || d.alumni.some((a) => a.izin_tampil));
    return !!(b.isi || b.tautan || butir || (kode === 'profil' && b.gambar_id));
  };

  const statusBagian = (d, b) => {
    if (!b.tampil) return ['Disembunyikan', 'abu'];
    return berisi(d, b) ? ['Tampil', 'hijau'] : ['Belum ada isinya', 'jingga'];
  };

  const tombolUrut = (data, indeks, awal, akhir, nama) => html`
    <button type="button" class="tombol-ikon disabled:opacity-30" ${App.mentah(data)} data-arah="naik" aria-label="Naikkan ${nama}" ${indeks <= awal ? 'disabled' : ''}>${ui.ikon('chevron-up')}</button>
    <button type="button" class="tombol-ikon disabled:opacity-30" ${App.mentah(data)} data-arah="turun" aria-label="Turunkan ${nama}" ${indeks >= akhir ? 'disabled' : ''}>${ui.ikon('chevron-down')}</button>`;

  const isianBagian = (kode, f, b) => {
    const nomor = kode === 'pendaftaran';
    return [
      ui.isian({ id: 's-judul', nama: 'judul', label: f.judul || 'Judul', nilai: b.judul, maks: 120, wajib: true }),
      f.isi ? ui.isian({ id: 's-isi', nama: 'isi', label: f.isi, tipe: PANJANG.has(kode + ':isi') ? 'textarea' : 'text', nilai: b.isi, maks: 2000 }) : '',
      f.label ? ui.isian({ id: 's-label', nama: 'label', label: f.label, nilai: b.label, maks: 80 }) : '',
      f.tautan ? ui.isian({
        id: 's-tautan', nama: 'tautan', label: f.tautan, nilai: b.tautan, maks: nomor ? 20 : 300, tipe: nomor ? 'tel' : 'url',
        contoh: nomor ? '08xxxxxxxxxx' : 'https://', bantuan: nomor ? 'Dipakai tombol WhatsApp. Kosongkan bila belum ada.' : 'Harus diawali https://'
      }) : ''
    ];
  };

  /* ---------- Dialog butir dan alumni ---------- */
  const dialogButir = (kode, jenis, def, butir) => {
    const f = def.butir[jenis];
    const nama = f.nama || (jenis === 'jadwal' ? 'jadwal' : 'butir');
    const b = butir || { judul: '', isi: '', label: '', tautan: '', tampil: true };
    formDialog({
      judul: (butir ? 'Ubah ' : 'Tambah ') + nama.toLowerCase(),
      isi: html`
        ${ui.isian({ id: 'd-judul', nama: 'judul', label: f.judul || 'Judul', nilai: b.judul, maks: 120, wajib: true })}
        ${f.isi ? ui.isian({ id: 'd-isi', nama: 'isi', label: f.isi, tipe: 'textarea', nilai: b.isi, maks: 2000 }) : ''}
        ${f.label ? ui.isian({ id: 'd-label', nama: 'label', label: f.label, nilai: b.label, maks: 80 }) : ''}
        ${f.tautan ? ui.isian({ id: 'd-tautan', nama: 'tautan', label: f.tautan, tipe: 'url', nilai: b.tautan, maks: 300, contoh: 'https://', bantuan: 'Harus diawali https://' }) : ''}
        ${ui.saklar('tampil', 'Tampilkan', 'Terlihat di landing selama bagiannya juga tampil.', b.tampil)}`,
      periksa: (v) => (v.judul.trim() ? null : ['judul', (f.judul || 'Judul') + ' wajib diisi.']),
      kirim: (v, reqId) => App.api.tulis('butirSimpan', { ...(butir ? { id: butir.id } : { bagian: kode, jenis }), judul: v.judul, isi: v.isi || '', label: v.label || '', tautan: v.tautan || '', tampil: v.tampil === 'on' }, { reqId }),
      sukses: () => { ui.toast(butir ? 'Perubahan tersimpan.' : 'Sudah ditambahkan.'); situs.sesudah(); }
    });
  };

  const dialogAlumni = (a) => {
    const x = a || { nama: '', angkatan: '', capaian: '', kegiatan: '', izin_tampil: false };
    formDialog({
      judul: a ? 'Ubah alumni' : 'Tambah alumni',
      isi: html`
        ${ui.isian({ id: 'd-nama', nama: 'nama', label: 'Nama', nilai: x.nama, maks: 80, wajib: true })}
        ${ui.isian({ id: 'd-angkatan', nama: 'angkatan', label: 'Angkatan', nilai: x.angkatan, maks: 20 })}
        ${ui.isian({ id: 'd-capaian', nama: 'capaian', label: 'Capaian', nilai: x.capaian, maks: 200 })}
        ${ui.isian({ id: 'd-kegiatan', nama: 'kegiatan', label: 'Kegiatan sekarang', nilai: x.kegiatan, maks: 200 })}
        ${ui.saklar('izin_tampil', 'Alumni setuju ditampilkan', 'Tanpa persetujuan, datanya hanya tersimpan di sini.', x.izin_tampil)}`,
      periksa: (v) => (v.nama.trim() ? null : ['nama', 'Nama wajib diisi.']),
      kirim: (v, reqId) => App.api.tulis('alumniSimpan', { ...(a ? { id: a.id } : {}), nama: v.nama, angkatan: v.angkatan, capaian: v.capaian, kegiatan: v.kegiatan, izin_tampil: v.izin_tampil === 'on' }, { reqId }),
      sukses: () => { ui.toast(a ? 'Perubahan tersimpan.' : 'Alumni ditambahkan.'); situs.sesudah(); }
    });
  };

  App.adminKonten = (wadah) => {
    let pilih = 'beranda';
    let kotor = false;     // ada ketikan yang belum disimpan
    let tergambar = '';    // bagian yang formulirnya sedang tampil
    let halAlumni = 1;
    let cari = '';

    App.pasang(wadah, html`<div class="tata-konten">
      <section class="kartu grid gap-2 self-start" aria-labelledby="judul-susunan">
        <h2 class="judul-bagian" id="judul-susunan">Susunan Halaman</h2>
        <div data-susunan>${ui.memuat(4)}</div>
      </section>
      <div class="grid grid-cols-1 gap-4" data-penyunting></div>
    </div>`);
    const susunan = wadah.querySelector('[data-susunan]');
    const penyunting = wadah.querySelector('[data-penyunting]');

    const gambarSusunan = (d) => {
      App.pasang(susunan, html`<ol class="susunan">${d.bagian.map((b, i) => {
        const [teks, warna] = statusBagian(d, b);
        const nama = d.definisi.find((x) => x.kode === b.bagian).nama;
        return html`<li class="susunan-baris" data-bagian="${b.bagian}">
          <a class="susunan-pilih" href="#/admin/pengaturan/landing/${b.bagian}" ${b.bagian === pilih ? App.mentah('aria-current="true"') : ''}>
            <span class="font-semibold leading-snug">${nama}</span>${ui.badge(teks, warna)}</a>
          ${b.bagian === 'beranda' ? html`<span class="px-2 text-xs font-semibold text-teks-2">Selalu pertama</span>`
            : html`<span class="flex">${tombolUrut('data-urut-bagian="' + b.bagian + '"', i, 1, d.bagian.length - 1, nama)}</span>`}
          <label class="saklar"><span class="sr-only">Tampilkan ${nama}</span>
            <input type="checkbox" role="switch" data-saklar="${b.bagian}" ${b.tampil ? 'checked' : ''}><span class="saklar-rel" aria-hidden="true"></span></label>
        </li>`;
      })}</ol>`);
    };

    /* Kerangka penyunting: formulir, gambar, dan daftar dipisah agar ketikan tidak tertimpa saat data baru datang. */
    const gambarForm = (d) => {
      const b = d.bagian.find((x) => x.bagian === pilih);
      const def = d.definisi.find((x) => x.kode === pilih);
      const f = def.isian;
      const el = penyunting.querySelector('[data-bagian-form]');
      App.pasang(el, html`<form class="kartu grid grid-cols-1 gap-4" novalidate data-form-bagian="${pilih}">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="judul-bagian">${def.nama}</h2>
          <a class="tombol tombol-polos tombol-kecil" href="#/situs/${pilih}">${ui.ikon('eye', 'size-4')}<span>Pratinjau</span></a>
        </div>
        ${PERLU_PENGESAHAN[pilih] ? ui.peringatan('biru', PERLU_PENGESAHAN[pilih], 'info') : ''}
        ${isianBagian(pilih, f, b)}
        ${ui.saklar('tampil', 'Tampilkan bagian ini', 'Bagian yang belum ada isinya tidak terlihat pengunjung.', b.tampil)}
        <div data-pesan></div>
        ${ui.tombol({ label: 'Simpan Bagian', ikon: 'check', tipe: 'submit' })}
      </form>`);
      const form = el.querySelector('form');
      const kode = pilih;
      form.addEventListener('input', () => { kotor = true; });
      pasangKirim({
        form,
        periksa: (v) => (v.judul.trim() ? null : ['judul', 'Judul wajib diisi.']),
        kirim: (v, reqId) => App.api.tulis('bagianSimpan', { bagian: kode, judul: v.judul, isi: v.isi || '', label: v.label || '', tautan: v.tautan || '', tampil: v.tampil === 'on' }, { reqId }),
        sukses: () => { if (pilih === kode) kotor = false; ui.toast('Bagian tersimpan.'); situs.sesudah(); }
      });
      tergambar = pilih;
      kotor = false;
    };

    const kartuGambar = (b, label) => html`<section class="kartu grid grid-cols-1 gap-3">
      <h2 class="judul-bagian">${label}</h2>
      ${b.gambar_id ? html`<div class="situs-foto max-w-md" role="img" aria-label="${label} yang terpasang" data-foto-id="${b.gambar_id}" data-foto-besar></div>` : html`<p class="text-teks-2">Belum ada gambar.</p>`}
      <div class="flex flex-wrap gap-2">
        <label class="tombol tombol-garis tombol-berkas">${ui.ikon('upload', 'size-5')}<span>${b.gambar_id ? 'Ganti Gambar' : 'Pilih Gambar'}</span>
          <input type="file" class="sr-only" accept="image/png,image/jpeg,image/webp" data-gambar-bagian="${b.bagian}" aria-label="${label}"></label>
        ${b.gambar_id ? html`<button type="button" class="tombol tombol-polos" data-lepas-bagian="${b.bagian}">${ui.ikon('trash-2')}<span>Lepas Gambar</span></button>` : ''}
      </div></section>`;

    const kartuDaftar = (d, def, jenis) => {
      const f = def.butir[jenis];
      const nama = f.nama || (jenis === 'jadwal' ? 'Jadwal' : 'Butir');
      const judulTombol = nama.replace(/(^|\s)(?!atau\b|dan\b)([a-z])/g, (m, sela, huruf) => sela + huruf.toUpperCase());
      const daftar = milik(d, def.kode, jenis);
      return html`<section class="kartu grid grid-cols-1 gap-3" data-daftar="${jenis}">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="judul-bagian">Daftar ${nama.toLowerCase()}</h2>
          <button type="button" class="tombol tombol-utama" data-tambah="${jenis}">${ui.ikon('plus')}<span>Tambah ${judulTombol}</span></button>
        </div>
        ${daftar.length ? html`<ul class="grid grid-cols-1 gap-2">${daftar.map((x, i) => html`<li class="butir-baris" data-butir="${x.id}">
          ${f.gambar ? html`<span class="butir-foto" aria-hidden="true" ${x.gambar_id ? html`data-foto-id="${x.gambar_id}"` : ''}>${ui.ikon('image', 'size-5')}</span>` : ''}
          <div class="min-w-0 flex-1">
            <p class="font-semibold leading-snug wrap-anywhere">${x.judul}</p>
            ${x.label || x.isi ? html`<p class="line-clamp-2 text-sm text-teks-2 wrap-anywhere">${[x.label, x.isi].filter(Boolean).join(' · ')}</p>` : ''}
            <p class="mt-1">${ui.badge(x.tampil ? 'Tampil' : 'Disembunyikan', x.tampil ? 'hijau' : 'abu')}</p>
          </div>
          <div class="butir-aksi">
            ${tombolUrut('data-urut-butir="' + x.id + '"', i, 0, daftar.length - 1, x.judul)}
            ${f.gambar ? html`<label class="tombol-ikon tombol-berkas" title="${x.gambar_id ? 'Ganti foto' : 'Pasang foto'}">${ui.ikon('image-plus')}
              <input type="file" class="sr-only" accept="image/png,image/jpeg,image/webp" data-gambar-butir="${x.id}" aria-label="${x.gambar_id ? 'Ganti' : 'Pasang'} foto ${x.judul}"></label>
              ${x.gambar_id ? html`<button type="button" class="tombol-ikon" data-lepas-butir="${x.id}" aria-label="Lepas foto ${x.judul}">${ui.ikon('image-off')}</button>` : ''}` : ''}
            <button type="button" class="tombol-ikon" data-ubah="${x.id}" aria-label="Ubah ${x.judul}">${ui.ikon('pencil')}</button>
            <button type="button" class="tombol-ikon" data-hapus="${x.id}" aria-label="Hapus ${x.judul}">${ui.ikon('trash-2')}</button>
          </div></li>`)}</ul>` : html`<p class="text-teks-2">Belum ada isi.</p>`}
      </section>`;
    };

    const gambarAlumni = (d) => {
      const el = penyunting.querySelector('[data-alumni-tabel]');
      if (!el) return;
      const kata = cari.trim().toLowerCase();
      const semua = d.alumni.filter((a) => !kata || (a.nama + ' ' + a.angkatan).toLowerCase().includes(kata));
      App.pasang(el, semua.length ? daftarBerhalaman({
        semua, halaman: halAlumni, label: 'Data alumni',
        kolom: [
          { judul: 'Nama', utama: true, isi: (a) => html`<span class="font-semibold">${a.nama}</span>` },
          { judul: 'Angkatan', isi: (a) => a.angkatan || '-' },
          { judul: 'Capaian', isi: (a) => a.capaian || '-' },
          { judul: 'Publik', isi: (a) => ui.badge(a.izin_tampil ? 'Tampil' : 'Disembunyikan', a.izin_tampil ? 'hijau' : 'abu') }
        ],
        aksi: (a) => html`<button type="button" class="tombol-ikon" data-ubah-alumni="${a.id}" aria-label="Ubah ${a.nama}">${ui.ikon('pencil')}</button>
          <button type="button" class="tombol-ikon" data-hapus-alumni="${a.id}" aria-label="Hapus ${a.nama}">${ui.ikon('trash-2')}</button>`
      }) : ui.kosong({ ikon: 'graduation-cap', judul: kata ? 'Tidak ditemukan' : 'Belum ada alumni', teks: kata ? 'Coba nama atau angkatan lain.' : 'Tambahkan data alumni yang sudah setuju ditampilkan.' }));
    };

    const gambarTambahan = (d) => {
      const b = d.bagian.find((x) => x.bagian === pilih);
      const def = d.definisi.find((x) => x.kode === pilih);
      const el = penyunting.querySelector('[data-bagian-lain]');
      App.pasang(el, html`
        ${def.isian.gambar ? kartuGambar(b, def.isian.gambar) : ''}
        ${Object.keys(def.butir || {}).map((jenis) => kartuDaftar(d, def, jenis))}
        ${pilih === 'struktur' ? html`<section class="kartu grid grid-cols-1 gap-3"><h2 class="judul-bagian">Nama dan foto pengurus</h2>
          <p class="text-teks-2">${d.pengurus.filter((p) => p.tampil).length} dari ${d.pengurus.length} pengurus ditampilkan.</p>
          <a class="tombol tombol-garis justify-self-start" href="#/admin/pengaturan/struktur">${ui.ikon('network')}<span>Kelola Struktur Pengurus</span></a></section>` : ''}
        ${pilih === 'alumni' ? html`<section class="kartu grid grid-cols-1 gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2"><h2 class="judul-bagian">Data alumni</h2>
            <button type="button" class="tombol tombol-utama" data-tambah-alumni="1">${ui.ikon('plus')}<span>Tambah Alumni</span></button></div>
          ${isianCari(cari, 'Cari nama atau angkatan')}
          <div data-alumni-tabel></div></section>` : ''}`);
      gambarAlumni(d);
    };

    const gambar = () => {
      const d = situs.data();
      if (!d) return;
      if (!d.kelola) {
        App.pasang(wadah, situs.khususPutra());
        return;
      }
      gambarSusunan(d);
      if (tergambar !== pilih) {
        App.pasang(penyunting, html`<div data-bagian-form></div><div class="grid grid-cols-1 gap-4" data-bagian-lain></div>`);
        gambarForm(d);
      } else if (!kotor) gambarForm(d);
      gambarTambahan(d);
    };

    wadah.addEventListener('change', async (e) => {
      const d = situs.data();
      const saklar = e.target.closest('[data-saklar]');
      if (saklar) {
        const b = d.bagian.find((x) => x.bagian === saklar.dataset.saklar);
        const tampil = saklar.checked;
        if (b.bagian === pilih) {
          const isian = penyunting.querySelector('[data-form-bagian] [name="tampil"]');
          if (isian) isian.checked = tampil;
        }
        await situs.aksi(saklar, 'bagianSimpan', { bagian: b.bagian, judul: b.judul, isi: b.isi, label: b.label, tautan: b.tautan, tampil },
          tampil ? 'Bagian ditampilkan.' : 'Bagian disembunyikan.');
        return;
      }
      const berkasInput = e.target.closest('[data-gambar-bagian], [data-gambar-butir]');
      const berkas = berkasInput?.files?.[0];
      if (!berkas) return;
      const sasaran = berkasInput.dataset.gambarBagian ? { bagian: berkasInput.dataset.gambarBagian } : { id: berkasInput.dataset.gambarButir };
      berkasInput.value = '';
      App.gambarSitus.pasangFoto(berkas, sasaran, { judul: 'Pasang gambar', sukses: () => situs.sesudah() });
    });

    wadah.addEventListener('input', tunda((e) => {
      if (!e.target.matches('[data-cari]')) return;
      cari = e.target.value;
      halAlumni = 1;
      gambarAlumni(situs.data());
    }));

    wadah.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t || !wadah.contains(t)) return;
      const d = situs.data();
      if (t.dataset.urutBagian) { situs.aksi(t, 'bagianUrut', { bagian: t.dataset.urutBagian, arah: t.dataset.arah }); return; }
      if (t.dataset.urutButir) { situs.aksi(t, 'butirUrut', { id: t.dataset.urutButir, arah: t.dataset.arah }); return; }
      if (t.dataset.halamanKe) { halAlumni = Number(t.dataset.halamanKe); gambarAlumni(d); return; }
      const def = d?.definisi.find((x) => x.kode === pilih);
      if (t.dataset.tambah) { dialogButir(pilih, t.dataset.tambah, def, null); return; }
      if (t.dataset.tambahAlumni) { dialogAlumni(null); return; }
      if (t.dataset.ubahAlumni) { dialogAlumni(d.alumni.find((a) => a.id === t.dataset.ubahAlumni)); return; }
      const idButir = t.dataset.ubah || t.dataset.hapus || t.dataset.lepasButir;
      const butir = idButir && d.butir.find((x) => x.id === idButir);
      if (t.dataset.ubah) { dialogButir(pilih, butir.jenis, def, butir); return; }
      if (t.dataset.hapus) {
        ui.konfirmasi({ judul: 'Hapus "' + butir.judul + '"?', teks: 'Isi ini hilang dari landing.', ya: 'Hapus', bahaya: true, lanjut: () => situs.aksi(null, 'butirHapus', { id: butir.id }, 'Sudah dihapus.') });
        return;
      }
      if (t.dataset.hapusAlumni) {
        const a = d.alumni.find((x) => x.id === t.dataset.hapusAlumni);
        ui.konfirmasi({ judul: 'Hapus data ' + a.nama + '?', teks: 'Datanya hilang dari daftar alumni.', ya: 'Hapus', bahaya: true, lanjut: () => situs.aksi(null, 'alumniHapus', { id: a.id }, 'Data alumni dihapus.') });
        return;
      }
      const lepas = t.dataset.lepasBagian ? { bagian: t.dataset.lepasBagian } : t.dataset.lepasButir ? { id: t.dataset.lepasButir } : null;
      if (lepas) {
        ui.konfirmasi({ judul: 'Lepas gambar ini?', teks: 'Gambar tidak lagi tampil di landing.', ya: 'Lepas', bahaya: true, lanjut: () => situs.aksi(null, 'situsGambar', { ...lepas, hapus: true }, 'Gambar dilepas.') });
      }
    });

    situs.ikut(gambar, (pesan) => App.pasang(susunan, ui.galat({ teks: pesan })));
    return {
      tampil(sisa = []) {
        const baru = sisa[0] || pilih;
        const d = situs.data();
        pilih = d?.definisi && !d.definisi.some((x) => x.kode === baru) ? 'beranda' : baru;
        gambar();
        if (sisa[0] && !matchMedia('(min-width: 64rem)').matches) requestAnimationFrame(() => penyunting.scrollIntoView({ block: 'start' }));
        situs.muat();
      }
    };
  };
})();
