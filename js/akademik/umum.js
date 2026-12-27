/* Alat bersama halaman akademik: tanggal, label hafalan, ringkasan kehadiran, dan pengambilan data. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = (App.akademik = App.akademik || {});

  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const BARIS_PER_HALAMAN = 15; // mushaf pojok

  A.STATUS = ['Hadir', 'Izin', 'Sakit', 'Alpa'];
  A.SESI = ['Subuh', 'Pagi', 'Siang', 'Sore', 'Malam'];
  A.SIFAT = ['Apresiasi', 'Perhatian'];
  A.PERAN_CATATAN = { ustadz_tahfizh: 'Ustadz Tahfizh', ustadz_taklim: 'Ustadz Taklim', musyrif: 'Musyrif' };

  /* ---------- Waktu (selalu mengikuti zona pondok) ---------- */
  const bagianWaktu = () => Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
  }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  A.hariIni = () => { const p = bagianWaktu(); return p.year + '-' + p.month + '-' + p.day; };
  A.sekarangIso = () => { const p = bagianWaktu(); return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute + ':' + p.second + '+07:00'; };
  const keUtc = (t) => new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10)));
  A.geserHari = (t, n) => { const d = keUtc(t); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  /** '2026-11-30' menjadi '30 Nov 2026'. */
  A.tanggal = (t) => (t ? Number(t.slice(8, 10)) + ' ' + BULAN[Number(t.slice(5, 7)) - 1].slice(0, 3) + ' ' + t.slice(0, 4) : '');
  A.tanggalHari = (t) => (t ? HARI[keUtc(t).getUTCDay()] + ', ' + A.tanggal(t) : '');
  A.jam = (iso) => String(iso || '').slice(11, 16);
  A.namaBulan = (b) => BULAN[Number(b.slice(5, 7)) - 1] + ' ' + b.slice(0, 4);
  /** Bulan berjalan dan sebelas bulan sebelumnya. */
  A.daftarBulan = (jumlah = 12) => {
    const kini = A.hariIni();
    return Array.from({ length: jumlah }, (_, i) => new Date(Date.UTC(+kini.slice(0, 4), +kini.slice(5, 7) - 1 - i, 1)).toISOString().slice(0, 7));
  };

  /* ---------- Hafalan ---------- */
  A.angka = (n) => Number(n || 0).toLocaleString('id-ID', { maximumFractionDigits: 1 });
  A.surah = (n) => (App.SURAH[n - 1] ? App.SURAH[n - 1][0] : '');
  /** "Maryam: 16–30" atau "An-Naba' 31 – An-Nazi'at 15". */
  A.hafalan = (s) => (s.sa === s.sk ? A.surah(s.sa) + ': ' + s.aa + '–' + s.ak : A.surah(s.sa) + ' ' + s.aa + ' – ' + A.surah(s.sk) + ' ' + s.ak);
  A.jumlah = (s) => A.angka(s.jumlah) + ' ' + s.satuan;
  A.totalHalaman = (daftar) => daftar.reduce((n, s) => n + (s.satuan === 'halaman' ? s.jumlah : s.jumlah / BARIS_PER_HALAMAN), 0);
  const WARNA_LANCAR = { Lancar: ['hijau', 'circle-check'], Cukup: ['kuning', 'circle-dashed'], Kurang: ['jingga', 'circle-alert'] };
  A.badgeLancar = (k) => ui.badge(k, ...(WARNA_LANCAR[k] || ['abu']));

  /* ---------- Batas ubah 24 jam ---------- */
  A.bisaUbah = (sampai) => !!sampai && Date.parse(sampai) > Date.now();
  /** Tombol ubah selama masih boleh; setelah itu tanda terkunci. Kosong untuk isian orang lain. */
  A.tombolUbah = ({ sampai, aksi, id, label }) => {
    if (A.bisaUbah(sampai)) {
      return html`<button type="button" class="tombol tombol-garis tombol-kecil" data-${aksi}="${id}" aria-label="${label}">${ui.ikon('pencil', 'size-4')}<span>Ubah</span></button>`;
    }
    return sampai ? html`<span class="terkunci">${ui.ikon('lock', 'size-4')}Lewat 24 jam</span>` : '';
  };

  /* ---------- Kehadiran ---------- */
  A.hitungAbsen = (status) => status.reduce((h, s) => { h[s] = (h[s] || 0) + 1; return h; }, { Hadir: 0, Izin: 0, Sakit: 0, Alpa: 0 });
  A.teksAbsen = (h) => A.STATUS.map((s) => s + ' ' + h[s]).join(' · ');
  A.rasioAbsen = (h) => {
    const total = A.STATUS.reduce((n, s) => n + h[s], 0);
    const persen = (s) => (total ? (h[s] * 100) / total : 0);
    return html`<div class="grid gap-3">
      <div class="batang-rasio" role="img" aria-label="${A.STATUS.map((s) => s + ' ' + A.angka(persen(s)) + ' persen').join(', ')}">
        ${A.STATUS.map((s) => (h[s] ? html`<span class="rasio-${s}" style="width:${persen(s)}%"></span>` : ''))}
      </div>
      <ul class="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
        ${A.STATUS.map((s) => html`<li class="flex items-center gap-2"><span class="titik rasio-${s}"></span><span>${s}</span><strong class="ml-auto tabular-nums">${A.angka(persen(s))}%</strong></li>`)}
      </ul>
    </div>`;
  };

  /* ---------- Catatan ---------- */
  /** Kartu catatan; dipakai ustadz dan portal Wali. */
  A.kartuCatatan = (c, { nama, aksi } = {}) => html`
    <li class="kartu kartu-catatan catatan-${c.sifat}" data-catatan="${c.id}">
      <div class="flex flex-wrap items-center justify-between gap-2">
        ${ui.badge(c.sifat)}<span class="text-sm text-teks-2">${A.tanggal(c.tanggal)}${String(c.dibuat || '').startsWith(c.tanggal) ? ' · ' + A.jam(c.dibuat) : ''}</span>
      </div>
      ${nama || ''}
      <p class="whitespace-pre-line wrap-anywhere">${c.isi}</p>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="min-w-0 text-sm text-teks-2">${c.penulis}${A.PERAN_CATATAN[c.peran] ? ' · ' + A.PERAN_CATATAN[c.peran] : ''}</p>
        ${aksi || ''}
      </div>
    </li>`;

  /* ---------- Potongan tampilan ---------- */
  A.statistik = (daftar) => html`<div class="statistik ${daftar.length === 3 ? 'statistik-3' : ''}">
    ${daftar.map((x) => html`<div class="angka-ringkas ${x.warna ? 'ringkas-' + x.warna : ''}">
      <p class="text-xs font-semibold">${x.label}</p>
      <p class="text-2xl font-bold tabular-nums">${x.nilai}</p>
      ${x.ket ? html`<p class="text-xs text-teks-2">${x.ket}</p>` : ''}
    </div>`)}</div>`;

  A.segmen = (daftar, aktif, label) => html`<nav class="segmen" aria-label="${label}">
    ${daftar.map((x) => html`<a href="${x.href}" ${x.id === aktif ? App.mentah('aria-current="page"') : ''}>${ui.ikon(x.ikon)}<span>${x.label}</span></a>`)}</nav>`;

  A.opsi = (daftar, terpilih) => daftar.map(([nilai, label]) => html`<option value="${nilai}" ${String(nilai) === String(terpilih) ? 'selected' : ''}>${label}</option>`);

  /** Saringan "dari" dan "sampai" untuk rekap. */
  A.rentang = (dari, sampai) => html`<div class="grid grid-cols-2 gap-3 sm:max-w-md">
    <label><span class="label-isian">Dari</span><input type="date" class="isian" data-dari value="${dari}" max="${A.hariIni()}"></label>
    <label><span class="label-isian">Sampai</span><input type="date" class="isian" data-sampai value="${sampai}" max="${A.hariIni()}"></label>
  </div>`;
  /** Panggil fungsi(dari, sampai) setiap rentang berubah dan masuk akal. */
  A.pasangRentang = (el, maksHari, fungsi) => {
    const dari = el.querySelector('[data-dari]');
    const sampai = el.querySelector('[data-sampai]');
    [dari, sampai].forEach((x) => x.addEventListener('change', () => {
      if (!dari.value || !sampai.value) return;
      if (dari.value > sampai.value) return ui.toast('Tanggal awal tidak boleh setelah tanggal akhir.', 'gagal');
      if ((keUtc(sampai.value) - keUtc(dari.value)) / 86400000 > maksHari) return ui.toast('Rentang tanggal paling lama ' + maksHari + ' hari.', 'gagal');
      fungsi(dari.value, sampai.value);
    }));
  };

  /**
   * Pemuat data satu daftar. Data tersimpan tampil seketika lalu disegarkan;
   * balasan untuk saringan yang sudah ditinggalkan diabaikan.
   */
  A.pemuat = ({ action, tampil, gagal }) => {
    let kunci = '';
    let params = {};
    let data = null;
    const muat = (opsi = {}) => {
      const diminta = kunci;
      return App.api.segar(diminta, action, params, (d) => {
        if (diminta !== kunci) return;
        data = d;
        tampil(d);
      }, { ...opsi, gagal: (r) => { if (diminta === kunci) gagal(r); } });
    };
    return {
      get data() { return data; },
      get kunci() { return kunci; },
      buka(kunciBaru, paramsBaru = {}) {
        if (kunciBaru !== kunci) data = null;
        kunci = kunciBaru;
        params = paramsBaru;
        return muat();
      },
      segarkan: () => (kunci ? muat() : null),
      /** Ambil ulang walau masih segar; tampilan hanya diganti bila datanya berubah. */
      ambilUlang: () => (kunci ? muat({ paksa: true, diam: !!data }) : null),
      /** Terapkan perubahan yang sudah diterima server, lalu ambil ulang di belakang. */
      ubah(fungsi) {
        App.api.basi();
        if (!data) return muat({ paksa: true });
        data = fungsi(data) || data;
        App.api.setLokal(kunci, data);
        tampil(data);
        return muat({ paksa: true });
      }
    };
  };

  /** Ganti atau tambahkan baris menurut id, terbaru di atas. */
  A.taruh = (daftar, baru) => {
    const lama = daftar.find((x) => x.id === baru.id);
    const gabung = { ...lama, ...baru };
    return [gabung, ...daftar.filter((x) => x.id !== baru.id)]
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || String(b.dibuat).localeCompare(String(a.dibuat)));
  };
})();
