/* Alat bersama keuangan: rupiah, periode, status tagihan, jatuh tempo, cara bayar, dan bukti bayar.
   Dipakai halaman Admin dan portal Wali. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const F = (App.keuangan = App.keuangan || {});

  F.LUNAS = 'Lunas';
  F.CARA = ['Tunai', 'Transfer'];

  const ribuan = (teks) => String(teks).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  F.rupiah = (n) => 'Rp' + ribuan(Math.round(Number(n) || 0));
  /** '1.500.000' atau 'Rp 1500000' menjadi '1500000'. */
  F.bersihUang = (teks) => String(teks || '').replace(/\D/g, '');
  F.periode = (p) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(p) ? A.namaBulan(p) : p);
  F.neto = (t) => Math.max(0, t.nominal - (t.potongan || 0));
  F.sisa = (t) => Math.max(0, F.neto(t) - t.dibayar);
  F.belumLunas = (daftar) => daftar.filter((t) => t.status !== F.LUNAS);
  F.jumlahSisa = (daftar) => daftar.reduce((n, t) => n + F.sisa(t), 0);

  const hari = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  /** Keterangan jatuh tempo tagihan yang belum lunas. */
  F.tempo = (t, hariIni) => {
    if (t.status === F.LUNAS) return { teks: '', lewat: false };
    const n = hari(hariIni, t.jatuhTempo);
    if (n < 0) return { teks: 'Terlambat ' + -n + ' hari', lewat: true };
    return { teks: n === 0 ? 'Jatuh tempo hari ini' : n + ' hari lagi', lewat: false };
  };

  F.badge = (t, denganSisa) => {
    if (t.status === 'Sebagian') return ui.badge(denganSisa ? 'Sebagian (Sisa ' + F.rupiah(F.sisa(t)) + ')' : 'Sebagian', 'kuning', 'circle-dashed');
    return ui.badge(t.status);
  };

  /* ---------- Isian nominal: angka diberi titik ribuan saat diketik ---------- */
  F.isianUang = ({ id, nama, label, nilai = '', bantuan, wajib }) => html`<div>
    <label class="label-isian" for="${id}">${label}${wajib ? html` <span class="text-bahaya" aria-hidden="true">*</span>` : ''}</label>
    <span class="isian-uang"><span aria-hidden="true">Rp</span>
      <input type="text" id="${id}" name="${nama}" class="isian" inputmode="numeric" maxlength="13" autocomplete="off" data-uang
        value="${nilai === '' ? '' : ribuan(nilai)}" ${bantuan ? html`aria-describedby="${id}-bantu"` : ''}></span>
    ${bantuan ? html`<p class="mt-1.5 text-sm text-teks-2" id="${id}-bantu">${bantuan}</p>` : ''}
  </div>`;
  // Ditangkap lebih dulu agar pendengar lain membaca nilai yang sudah rapi.
  document.addEventListener('input', (e) => {
    if (!e.target.matches?.('input[data-uang]')) return;
    const angka = F.bersihUang(e.target.value).replace(/^0+(?=\d)/, '');
    e.target.value = angka ? ribuan(angka) : '';
  }, true);

  /* ---------- Rekening dan petunjuk bayar ---------- */
  F.adaCaraBayar = (b) => !!(b && (b.rekening || b.petunjuk));
  F.rekening = (b) => html`<div class="kartu-rekening">
    <p class="text-xs font-semibold text-teks-2">Rekening tujuan</p>
    <p class="font-semibold wrap-anywhere">${b.bank}</p>
    <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3">
      <p class="min-w-0"><span class="block text-xs text-teks-2">Nomor rekening</span>
        <span class="block text-xl font-bold tabular-nums text-deep wrap-anywhere">${b.rekening}</span></p>
      <button type="button" class="tombol tombol-garis tombol-kecil" data-salin="${b.rekening}">${ui.ikon('copy', 'size-4')}<span>Salin</span></button>
    </div>
    <p class="text-sm">Atas nama: <strong class="wrap-anywhere">${b.nama}</strong></p>
  </div>`;

  /** Salin teks; perangkat lama memakai cara cadangan. */
  F.salin = async (teks) => {
    try {
      await navigator.clipboard.writeText(teks);
    } catch (e) {
      const isian = document.createElement('textarea');
      isian.value = teks;
      isian.className = 'sr-only';
      (document.querySelector('dialog.dialog') || document.body).appendChild(isian);
      isian.select();
      const berhasil = document.execCommand('copy');
      isian.remove();
      if (!berhasil) return ui.toast('Belum bisa menyalin. Salin nomornya secara manual.', 'gagal');
    }
    ui.toast('Nomor rekening disalin.');
  };

  /* ---------- Bukti bayar (privat, diambil lewat API) ---------- */
  F.lihatBukti = (fotoId, judul) => {
    const d = ui.dialog({ judul: 'Bukti Bayar', isi: html`${judul ? html`<p class="text-sm text-teks-2">${judul}</p>` : ''}<div data-bukti><div class="rangka h-48"></div></div>` });
    const wadah = d.querySelector('[data-bukti]');
    App.foto.besar(fotoId).then((url) => {
      if (!wadah.isConnected) return;
      App.pasang(wadah, App.urlGambar(url) ? html`<img src="${url}" alt="Bukti bayar" class="gambar-bukti">`
        : App.foto.kosong(fotoId, 'Bukti belum bisa dimuat. Tutup lalu buka lagi.'));
    });
  };
})();
