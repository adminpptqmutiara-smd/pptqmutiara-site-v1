/* Dasbor Admin: angka hari ini, kehadiran sepekan, tagihan bulan berjalan, dan hal yang perlu ditindaklanjuti. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const F = App.keuangan;
  const G = App.grafik;
  const { JENIS_PESAN } = App.adminUmum;
  const waktu = (t) => (t ? A.tanggal(String(t).slice(0, 10)) + ', ' + String(t).slice(11, 16).replace(':', '.') : '');

  const angka = ({ id, label, ikon, nilai, ket, href, warna }) => html`<a href="${href}" class="kartu kartu-angka" data-angka="${id}">
    <span class="flex items-start justify-between gap-2"><span class="text-sm font-semibold">${label}</span>
      <span class="ikon-angka ${warna || ''}">${ui.ikon(ikon, 'size-5')}</span></span>
    <span class="kartu-angka-nilai ${String(nilai).length > 7 ? 'panjang' : ''}">${nilai}</span>
    <span class="text-xs ${warna ? 'font-semibold' : 'text-teks-2'}">${ket}</span>
  </a>`;

  const bagian = (nama, judul, isi, { sub, tanda } = {}) => html`<section class="kartu grid content-start gap-3" data-bagian="${nama}">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0"><h2 class="judul-bagian">${judul}</h2>${sub ? html`<p class="text-sm text-teks-2">${sub}</p>` : ''}</div>${tanda || ''}
    </div>${isi}</section>`;
  const aman = (teks) => html`<p class="flex items-center gap-2 text-teks-2">${ui.ikon('circle-check', 'size-5 shrink-0 text-sukses')}<span>${teks}</span></p>`;
  const tautan = (href, teks) => html`<a href="${href}" class="tombol tombol-garis">${teks}</a>`;

  function angkaHariIni(d) {
    const lewat = d.tunggakan.jumlah;
    return html`<div class="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      ${angka({ id: 'santri', label: 'Santri Aktif', ikon: 'users', nilai: A.angka(d.santriAktif), ket: 'Unit ini', href: '#/admin/data-induk' })}
      ${angka({ id: 'setoran', label: 'Setoran Hari Ini', ikon: 'book-open', nilai: A.angka(d.setoran.santri), ket: 'Dari ' + A.angka(d.setoran.berhalaqah) + ' santri berhalaqah', href: '#/admin/rekap/hafalan' })}
      ${angka({ id: 'alpa', label: 'Alpa Hari Ini', ikon: 'user-x', nilai: A.angka(d.alpa), ket: 'Taklim dan asrama', href: '#/admin/rekap/absen', warna: d.alpa ? 'angka-merah' : '' })}
      ${angka({ id: 'pelanggaran', label: 'Pelanggaran', ikon: 'triangle-alert', nilai: A.angka(d.pelanggaran.hariIni), ket: d.pelanggaran.menunggu ? d.pelanggaran.menunggu + ' Berat menunggu' : 'Dicatat hari ini', href: '#/admin/rekap/pelanggaran', warna: d.pelanggaran.menunggu ? 'angka-kuning' : '' })}
      ${angka({ id: 'tamu', label: 'Tamu', ikon: 'door-open', nilai: A.angka(d.tamu), ket: 'Kunjungan hari ini', href: '#/admin/rekap/tamu' })}
      ${angka({ id: 'tunggakan', label: 'Tunggakan', ikon: 'banknote', nilai: F.rupiah(d.tunggakan.nilai), ket: lewat ? lewat + ' tagihan lewat jatuh tempo' : 'Tidak ada yang lewat tempo', href: '#/admin/tagihan', warna: lewat ? 'angka-merah' : '' })}
    </div>`;
  }

  function grafikKehadiran(d) {
    const ada = d.absen.some((x) => A.STATUS.some((s) => x[s]));
    return bagian('kehadiran', 'Grafik Kehadiran Mingguan', !ada ? html`<p class="text-teks-2">Belum ada absen dalam 7 hari terakhir.</p>` : html`
      ${G.legenda(A.STATUS.map((s) => ['rasio-' + s, s]))}
      ${G.tegak({
        label: 'Kehadiran 7 hari terakhir', seri: A.STATUS.map((s) => ['rasio-' + s, s]),
        kelompok: d.absen.map((x) => ({ label: A.tanggalHari(x.tanggal).slice(0, 3), nilai: A.STATUS.map((s) => x[s]), atas: x.Hadir || '' }))
      })}`, { sub: 'Taklim dan asrama, 7 hari terakhir. Angka di atas batang: Hadir.' });
  }

  function ringkasanTagihan(d) {
    const b = d.bulanIni;
    return bagian('tagihan', 'Ringkasan Tagihan dan Pembayaran', !b.jumlah ? html`<p class="text-teks-2">Belum ada tagihan yang jatuh tempo bulan ini.</p>` : html`
      ${G.batang([['Tertagih', b.tertagih, 'grafik-muda'], ['Terbayar', b.terbayar, ''], ['Belum Dibayar', b.tunggakan, 'rasio-Alpa']]
        .map(([label, nilai, warna]) => ({ label, nilai, warna, teks: F.rupiah(nilai) })), 'Tagihan bulan berjalan')}
      <p class="text-sm text-teks-2">${b.jumlah} tagihan jatuh tempo bulan ini.</p>`,
    { sub: 'Menurut bulan jatuh tempo', tanda: ui.badge(A.namaBulan(b.bulan), 'ungu') });
  }

  function petugas(d) {
    const p = d.petugas;
    return bagian('petugas', 'Petugas Belum Mengisi', !p.total ? aman('Semua petugas sudah mengisi hari ini.') : html`
      <ul class="grid gap-2">${p.daftar.map((x) => html`<li class="baris-dasbor">
        ${ui.identitas({ nama: x.nama, sub: x.kelompok, ukuran: 32 })}${ui.badge(x.tugas, 'kuning', 'clock')}</li>`)}</ul>
      ${p.total > p.daftar.length ? html`<p class="text-sm text-teks-2">dan ${p.total - p.daftar.length} lainnya.</p>` : ''}`,
    { sub: 'Hari ini', tanda: p.total ? ui.badge(p.total + ' belum', 'ungu') : '' });
  }

  function waGagal(d) {
    const w = d.wa;
    return bagian('wa', 'WhatsApp Gagal', html`
      ${!w.aktif ? html`<p class="text-sm text-teks-2">Notifikasi WhatsApp sedang mati.</p>` : ''}
      ${!w.daftar.length ? aman('Tidak ada pesan gagal.') : html`<ul class="grid gap-2">${w.daftar.map((x) => html`<li class="baris-dasbor">
        <span class="min-w-0"><span class="block font-semibold wrap-anywhere">${x.nama || x.tujuan}</span>
          <span class="block text-xs text-teks-2">${JENIS_PESAN[x.jenis] || x.jenis} · ${waktu(x.waktu)}</span>
          ${x.keterangan ? html`<span class="block text-xs text-teks-2 wrap-anywhere">${x.keterangan}</span>` : ''}</span>
        ${x.bisaUlang ? html`<button type="button" class="tombol tombol-garis" data-kirim-ulang="${x.id}">${ui.ikon('refresh-cw')}<span>Kirim Ulang</span></button>` : ''}</li>`)}</ul>`}
      ${tautan('#/admin/notifikasi', 'Buka Notifikasi WA')}`,
    { tanda: w.gagal ? ui.badge(w.gagal + ' gagal', 'merah', 'circle-x') : '' });
  }

  function beratMenunggu(d) {
    const p = d.pelanggaran;
    return bagian('berat', 'Pelanggaran Berat Menunggu', !p.menunggu ? aman('Tidak ada yang menunggu keputusan Mudir.') : html`
      <ul class="grid gap-2">${p.daftar.map((x) => html`<li class="baris-dasbor">
        <span class="min-w-0"><span class="block font-semibold wrap-anywhere">${x.santri}</span>
          <span class="block text-sm wrap-anywhere">${x.jenis}</span>
          <span class="block text-xs text-teks-2">${A.tanggal(x.tanggal)} · ${x.penulis}</span></span>
        ${ui.badge('Berat')}</li>`)}</ul>
      <a href="#/admin/rekap/pelanggaran" class="tautan-tinjau" data-menunggu>
        <span class="min-w-0"><span class="block font-semibold">${p.menunggu} pelanggaran berat menunggu keputusan Mudir</span>
          <span class="block text-sm text-teks-2">Hanya Mudir yang dapat melepasnya ke wali.</span></span>
        <span class="tombol tombol-garis">Lihat</span>
      </a>`);
  }

  function arsipMenunggu(a) {
    if (!a) return '';
    const pesan = a.status === 'Sudah Diunduh' ? 'sudah diunduh, menunggu konfirmasi' : 'menunggu diunduh';
    return html`<a href="#/admin/arsip" class="kartu kartu-tekan kartu-pengingat" data-pengingat-arsip>
      <span class="flex min-w-0 items-center gap-3"><span class="ikon-kartu">${ui.ikon('archive', 'size-6')}</span>
        <span class="min-w-0"><span class="block font-semibold">Arsip media ${A.namaBulan(a.periode)} ${pesan}</span>
          <span class="block text-sm text-teks-2">${a.jumlah} berkas. Tidak ada yang dihapus sebelum dikonfirmasi.</span></span></span>
      <span class="text-primary">${ui.ikon('chevron-right')}</span>
    </a>`;
  }

  App.adminDasbor = (el) => {
    App.pasang(el, html`${ui.judul('Dasbor')}
      <div class="grid gap-3"><div data-pengingat></div><div class="grid gap-3" data-isi>${ui.memuat(4)}</div></div>`);
    const isi = el.querySelector('[data-isi]');
    const muat = A.pemuat({
      action: 'dasbor',
      tampil(d) {
        App.pasang(isi, html`<p class="text-teks-2">${A.tanggalHari(d.hariIni)}</p>
          ${arsipMenunggu(d.arsip)}
          ${angkaHariIni(d)}
          <div class="grid gap-3 lg:grid-cols-2">${grafikKehadiran(d)}${ringkasanTagihan(d)}</div>
          <div class="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">${petugas(d)}${waGagal(d)}${beratMenunggu(d)}</div>
          <p class="text-sm text-teks-2" data-cadangan>${d.cadangan ? 'Cadangan data terakhir: ' + waktu(d.cadangan) + '.' : 'Belum ada cadangan data. Cadangan harian dibuat otomatis oleh pemicu Apps Script.'}</p>`);
      },
      gagal: (r) => App.pasang(isi, ui.galat({ teks: r.message }))
    });
    el.addEventListener('click', async (e) => {
      if (e.target.closest('[data-aksi="muat-ulang"]')) { App.pasang(isi, ui.memuat(4)); return muat.ambilUlang(); }
      const t = e.target.closest('[data-kirim-ulang]');
      if (!t) return;
      ui.sibuk(t, 'Mengantre…');
      const r = await App.api.tulis('waKirimUlang', { id: t.dataset.kirimUlang });
      if (!r.success) { ui.selesaiSibuk(t); return ui.toast(r.message, 'gagal'); }
      ui.toast('Pesan masuk antrean lagi.');
      App.api.basi();
      muat.ambilUlang();
    });
    // Selama halaman terbuka, angka diperbarui berkala.
    setInterval(() => { if (!el.hidden && !document.hidden) muat.ambilUlang(); }, 120000);
    return {
      tampil() {
        App.pasang(el.querySelector('[data-pengingat]'), App.pengingatFoto('admin'));
        muat.buka('dasbor');
      }
    };
  };
})();
