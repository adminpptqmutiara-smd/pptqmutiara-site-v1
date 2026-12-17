/* Portal Wali: halaman Tagihan dan popup tunggakan setelah login. Hanya baca. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const F = App.keuangan;

  const kartuTagihan = (t, hariIni) => {
    const tempo = F.tempo(t, hariIni);
    const lunas = t.status === F.LUNAS;
    return html`<li class="kartu kartu-tagihan ${lunas ? 'tagihan-lunas' : tempo.lewat ? 'tagihan-lewat' : ''}" data-tagihan="${t.id}">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="min-w-0"><h3 class="text-lg font-semibold leading-snug wrap-anywhere">${t.jenis}</h3>
          <p class="text-sm text-teks-2">Periode: ${F.periode(t.periode)}</p></div>
        ${F.badge(t)}
      </div>
      <dl class="rincian-uang">
        <div><dt>Nominal pokok</dt><dd>${F.rupiah(t.nominal)}</dd></div>
        <div><dt>Potongan${t.keterangan ? html`<small>${t.keterangan}</small>` : ''}</dt><dd>${t.potongan ? '-' + F.rupiah(t.potongan) : 'Rp0'}</dd></div>
        ${t.dibayar ? html`<div><dt>Sudah dibayar</dt><dd>${F.rupiah(t.dibayar)}</dd></div>` : ''}
        <div class="total"><dt>${lunas ? 'Total tagihan' : 'Sisa harus dibayar'}</dt><dd>${F.rupiah(lunas ? F.neto(t) : F.sisa(t))}</dd></div>
      </dl>
      <p class="flex flex-wrap items-center justify-between gap-2 text-sm ${tempo.lewat ? 'text-bahaya' : 'text-teks-2'}">
        <span class="flex items-center gap-1.5">${ui.ikon('calendar-clock', 'size-4')}Jatuh tempo: ${A.tanggal(t.jatuhTempo)}</span>
        ${tempo.teks ? ui.badge(tempo.teks, tempo.lewat ? 'merah' : 'abu') : ''}
      </p>
      ${t.pembayaran.length ? html`<ul class="grid gap-2 border-t border-garis pt-3" aria-label="Pembayaran ${t.jenis} ${F.periode(t.periode)}">
        ${t.pembayaran.map((p) => html`<li class="flex flex-wrap items-center justify-between gap-2">
          <span class="min-w-0 text-sm"><strong class="block">${F.rupiah(p.jumlah)}</strong><span class="text-teks-2">${A.tanggal(p.tanggal)} · ${p.cara}</span></span>
          ${p.buktiId ? html`<button type="button" class="tombol tombol-garis tombol-kecil" data-bukti-id="${p.buktiId}" data-judul="${t.jenis + ' · ' + A.tanggal(p.tanggal)}"
            aria-label="Lihat bukti ${F.rupiah(p.jumlah)} tanggal ${A.tanggal(p.tanggal)}">${ui.ikon('image', 'size-4')}<span>Lihat Bukti</span></button>` : ''}
        </li>`)}</ul>` : ''}
    </li>`;
  };

  const panduan = (b) => html`<section class="kartu grid content-start gap-3" data-panduan>
    <div class="flex items-center gap-3"><span class="ikon-kartu">${ui.ikon('landmark', 'size-6')}</span>
      <h2 class="judul-bagian">Panduan dan Rekening Resmi Pondok</h2></div>
    ${b.petunjuk ? html`<p class="kutipan">${b.petunjuk}</p>` : ''}
    ${b.rekening ? F.rekening(b) : ''}
    ${F.adaCaraBayar(b) ? '' : html`<p class="text-teks-2">Rekening dan petunjuk bayar belum diisi. Silakan hubungi Admin pondok.</p>`}
    <p class="text-sm text-teks-2">Admin mencatat pembayaran Anda. Status tagihan berubah setelah dicatat.</p>
  </section>`;

  App.waliTagihan = (el) => {
    let tab = 'belum';
    return App.waliKerangka(el, {
      judul: 'Tagihan', action: 'tagihanWali', perBulan: false, laporan: 'tagihan',
      ubah: (e) => { if (e.target.name !== 'tab-tagihan') return false; tab = e.target.value; return true; },
      klik: (e) => {
        const t = e.target.closest('button');
        if (t?.dataset.salin) F.salin(t.dataset.salin);
        if (t?.dataset.buktiId) F.lihatBukti(t.dataset.buktiId, t.dataset.judul);
        return false;
      },
      gambar: (d, anak) => {
        const milik = d.tagihan.filter((t) => t.santriId === anak.id);
        const belum = F.belumLunas(milik);
        // Riwayat lunas: yang terbaru di atas.
        const lunas = milik.filter((t) => t.status === F.LUNAS).reverse();
        const daftar = tab === 'belum' ? belum : lunas;
        const lain = (App.sesi.ambil().anak || []).filter((a) => a.id !== anak.id)
          .map((a) => ({ ...a, sisa: F.jumlahSisa(F.belumLunas(d.tagihan.filter((t) => t.santriId === a.id))) })).filter((a) => a.sisa);
        return html`
          <section class="motif grid gap-1 rounded-2xl p-5 text-white shadow-kartu" data-total>
            <p class="text-sm font-semibold">Total belum lunas</p>
            <p class="text-3xl font-bold tabular-nums">${F.rupiah(F.jumlahSisa(belum))}</p>
            <p class="text-sm wrap-anywhere">${belum.length ? belum.length + ' tagihan aktif' : 'Tidak ada tunggakan'} · ${anak.nama}</p>
          </section>
          ${lain.map((a) => html`<button type="button" class="kartu kartu-tekan kartu-pengingat" data-aksi="ganti-anak" data-nilai="${a.id}">
            <span class="min-w-0"><span class="block font-semibold wrap-anywhere">${a.nama} juga punya tagihan belum lunas</span>
              <span class="block text-sm text-teks-2">${F.rupiah(a.sisa)} · ketuk untuk melihat</span></span>
            <span class="text-primary">${ui.ikon('arrow-left-right')}</span></button>`)}
          <div class="pilih-satu kolom-2 sm:max-w-md" role="radiogroup" aria-label="Status tagihan">
            ${[['belum', 'Belum Lunas (' + belum.length + ')'], ['lunas', 'Riwayat Lunas (' + lunas.length + ')']].map(([v, label]) => html`
              <label><input type="radio" class="sr-only" name="tab-tagihan" value="${v}" ${v === tab ? 'checked' : ''}><span>${label}</span></label>`)}
          </div>
          <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
            ${daftar.length ? html`<ul class="grid items-start gap-3">${daftar.map((t) => kartuTagihan(t, d.hariIni))}</ul>`
              : ui.kosong(tab === 'belum' ? { ikon: 'circle-check', judul: 'Tidak ada tunggakan', teks: 'Semua tagihan ' + anak.nama + ' sudah lunas.' }
                : { ikon: 'receipt-text', judul: 'Belum ada riwayat lunas', teks: 'Tagihan yang sudah lunas tampil di sini.' })}
            ${panduan(d.bayar)}
          </div>`;
      }
    });
  };

  /* ---------- Popup tunggakan: sekali setiap login selama masih ada yang belum lunas ---------- */
  function tampilkan(d, belum) {
    const sesi = App.sesi.ambil();
    const banyakAnak = (sesi.anak || []).length > 1;
    const b = d.bayar;
    const dialog = ui.dialog({
      judul: 'Tunggakan Pembayaran', jenis: 'bawah',
      isi: html`<div class="grid gap-4" data-popup-tagihan>
        <p class="text-sm text-teks-2">${banyakAnak ? 'Daftar tagihan yang belum lunas:' : html`Daftar tagihan yang belum lunas untuk <strong>${belum[0].santri}</strong>:`}</p>
        <ul class="grid gap-2">${belum.map((t) => {
          const tempo = F.tempo(t, d.hariIni);
          return html`<li class="grid gap-2 rounded-2xl bg-soft p-3">
            <div class="flex items-start justify-between gap-3">
              <p class="min-w-0"><strong class="block wrap-anywhere">${t.jenis}</strong>
                <span class="block text-sm text-teks-2">${banyakAnak ? t.santri + ' · ' : ''}${F.periode(t.periode)}</span></p>
              <strong class="shrink-0 tabular-nums ${tempo.lewat ? 'text-bahaya' : ''}">${F.rupiah(F.sisa(t))}</strong>
            </div>
            <p class="flex flex-wrap items-center justify-between gap-2 text-sm">
              ${ui.badge('Jatuh tempo: ' + A.tanggal(t.jatuhTempo), tempo.lewat ? 'merah' : 'kuning')}<span class="${tempo.lewat ? 'text-bahaya' : 'text-teks-2'}">${tempo.teks}</span></p>
          </li>`;
        })}</ul>
        <p class="flex items-center justify-between gap-3 rounded-2xl border border-garis p-3">
          <span class="min-w-0"><span class="block text-sm text-teks-2">Total tunggakan</span>
            <strong class="block text-xl tabular-nums" data-total-popup>${F.rupiah(F.jumlahSisa(belum))}</strong></span>
          ${ui.badge(belum.length + ' tagihan', 'merah')}</p>
        <p class="flex items-start gap-2 text-sm text-teks-2">${ui.ikon('info', 'size-5')}<span class="min-w-0 wrap-anywhere">${b.rekening
          ? 'Transfer ke ' + b.bank + ' ' + b.rekening + ' a.n. ' + b.nama + '. ' : ''}${b.petunjuk || (b.rekening ? '' : 'Silakan hubungi Admin pondok.')}</span></p>
        <button type="button" class="tombol tombol-utama" data-lihat-tagihan>${ui.ikon('receipt-text')}<span>Lihat &amp; Bayar Tagihan</span></button>
        <button type="button" class="tombol tombol-polos" data-aksi="tutup-dialog">Tutup / Nanti Saja</button>
      </div>`
    });
    dialog.querySelector('[data-lihat-tagihan]').addEventListener('click', () => {
      const s = App.sesi.ambil();
      const aktif = s.anakAktif || s.anak[0].id;
      ui.tutupDialog();
      // Bila anak yang sedang dipilih tidak punya tunggakan, pindah ke anak yang punya.
      if (!belum.some((t) => t.santriId === aktif)) {
        App.sesi.ubah({ anakAktif: belum[0].santriId });
        App.router.reset();
        location.hash = '#/wali/tagihan';
        App.router.jalankan();
        return;
      }
      location.hash = '#/wali/tagihan';
    });
  }

  let sedang = false;
  App.popupTagihan = async () => {
    const sesi = App.sesi.ambil();
    if (!sesi || !sesi.popupTagihan || sedang) return;
    sedang = true;
    const r = await App.api.baca('tagihanWali', {});
    sedang = false;
    const kini = App.sesi.ambil();
    // Gagal atau sudah berpindah: dicoba lagi saat halaman wali berikutnya dibuka.
    if (!r.success || !kini || kini.akunId !== sesi.akunId || !kini.popupTagihan || !location.hash.startsWith('#/wali/')) return;
    const belum = F.belumLunas(r.data.tagihan);
    if (!belum.length || location.hash.startsWith('#/wali/tagihan')) return App.sesi.ubah({ popupTagihan: false });
    // Tidak menimpa dialog yang sedang dibuka wali.
    if (document.querySelector('dialog.dialog')) return;
    App.sesi.ubah({ popupTagihan: false });
    tampilkan(r.data, belum);
  };
})();
