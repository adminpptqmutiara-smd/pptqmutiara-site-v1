/* Laporan semua portal: saringan, ringkasan, grafik, tabel dengan pencarian, serta unduhan Excel dan PDF.
   Server sudah membatasi data menurut peran; saringan di sini hanya mempersempitnya. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const F = App.keuangan;
  const G = App.grafik;
  const { daftarBerhalaman, isianCari, tunda } = App.adminUmum;
  const DITOLAK = 'Ditolak';
  const urut = (a, b) => String(a).localeCompare(String(b), 'id');
  const unik = (daftar) => [...new Set(daftar.filter(Boolean))].sort(urut);
  const selisihHari = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);

  /* ---------- Pengelompokan waktu ---------- */
  const senin = (t) => A.geserHari(t, -((new Date(t + 'T00:00:00Z').getUTCDay() + 6) % 7));
  const pendek = (t) => A.tanggal(t).slice(0, -5);
  const SATUAN_WAKTU = {
    minggu: { kunci: (r) => senin(r.tanggal), label: (k) => { const akhir = A.geserHari(k, 6); return (k.slice(0, 7) === akhir.slice(0, 7) ? Number(k.slice(8)) : pendek(k)) + '–' + pendek(akhir); } },
    bulan: { kunci: (r) => r.tanggal.slice(0, 7), label: (k) => A.namaBulan(k) }
  };
  /** [[kunci, baris]] berurutan dari yang paling lama. */
  const kelompokkan = (baris, kunci) => {
    const peta = new Map();
    baris.forEach((r) => { const k = kunci(r); if (!peta.has(k)) peta.set(k, []); peta.get(k).push(r); });
    return [...peta].sort((a, b) => a[0].localeCompare(b[0]));
  };
  const pilihanWaktu = (state) => html`<div class="pilih-satu kolom-2 w-full sm:w-64" role="radiogroup" aria-label="Kelompokkan grafik">
    ${[['minggu', 'Per Minggu'], ['bulan', 'Per Bulan']].map(([v, l]) => html`<label><input type="radio" class="sr-only" name="satuan-waktu" data-satuan value="${v}" ${state.satuan === v ? 'checked' : ''}><span>${l}</span></label>`)}</div>`;
  const kartuGrafik = (judul, isi, alat) => html`<section class="kartu grid gap-3" data-grafik>
    <div class="flex flex-wrap items-center justify-between gap-2"><h2 class="judul-bagian">${judul}</h2>${alat || ''}</div>${isi}</section>`;

  const namaSantri = (r) => r.s.nama;
  const kolomSantri = (sub) => ({ judul: 'Santri', utama: true, isi: (r) => html`<strong>${r.s.nama}</strong><span class="block text-teks-2">${sub(r)}</span>` });
  const saringSantri = { nama: 'santri', label: 'Santri', semua: 'Semua santri', opsi: (d) => d.santri.map((s) => [s.id, s.nama]), cocok: (r, v) => r.santriId === v };
  const denganSantri = (d, daftar) => {
    const peta = new Map(d.santri.map((s) => [s.id, s]));
    return daftar.map((r) => ({ ...r, s: peta.get(r.santriId) || { nama: r.santri || '', nis: '', halaqah: '', asrama: '', kelas: [] } }));
  };

  const jamPulang = (p) => (!p ? '' : p.length > 5 ? A.tanggal(p.slice(0, 10)) + ' ' + p.slice(11) : p);

  /* ---------- Isi per jenis laporan ---------- */
  const JENIS = {
    hafalan: {
      label: 'Hafalan', ikon: 'book-open', rentang: 366, waktu: true, cari: 'Cari santri, surah, atau pengisi',
      baris: (d) => denganSantri(d, d.baris),
      saring: [saringSantri, { nama: 'halaqah', label: 'Halaqah', semua: 'Semua halaqah', opsi: (d, baris) => unik(baris.map((r) => r.s.halaqah)).map((x) => [x, x]), cocok: (r, v) => r.s.halaqah === v }],
      ringkasan: (b) => [
        { label: 'Setoran', nilai: b.length, ket: 'kali' },
        { label: 'Ziyadah', nilai: A.angka(A.totalHalaman(b)), ket: 'halaman (15 baris)' },
        { label: 'Santri Setor', nilai: new Set(b.map((r) => r.santriId)).size, ket: 'santri' }],
      grafik: (b, state) => {
        const s = SATUAN_WAKTU[state.satuan];
        return kartuGrafik('Perkembangan Hafalan', G.batang(kelompokkan(b, s.kunci).map(([k, isi]) => {
          const halaman = A.totalHalaman(isi);
          return { label: s.label(k), nilai: halaman, teks: A.angka(halaman) + ' halaman · ' + isi.length + ' setoran' };
        }), 'Halaman hafalan per ' + state.satuan), pilihanWaktu(state));
      },
      tabel: [kolomSantri((r) => r.s.halaqah),
        { judul: 'Tanggal', isi: (r) => A.tanggal(r.tanggal) },
        { judul: 'Hafalan', isi: (r) => html`${A.hafalan(r)}${r.catatan ? html`<span class="block text-teks-2">${r.catatan}</span>` : ''}` },
        { judul: 'Jumlah', isi: (r) => A.jumlah(r) },
        { judul: 'Kelancaran', isi: (r) => A.badgeLancar(r.kelancaran) },
        { judul: 'Pengisi', isi: (r) => r.penulis }],
      berkas: [
        { judul: 'Tanggal', lebar: 1.1, jenis: 'tanggal', nilai: (r) => r.tanggal },
        { judul: 'Santri', lebar: 1.8, nilai: namaSantri },
        { judul: 'NIS', nilai: (r) => r.s.nis },
        { judul: 'Halaqah', lebar: 1.1, nilai: (r) => r.s.halaqah },
        { judul: 'Hafalan', lebar: 2.2, nilai: (r) => A.hafalan(r) },
        { judul: 'Jumlah', lebar: 0.7, angka: true, nilai: (r) => r.jumlah },
        { judul: 'Satuan', lebar: 0.8, nilai: (r) => r.satuan },
        { judul: 'Jumlah Ayat', angka: true, nilai: (r) => r.ayat },
        { judul: 'Kelancaran', lebar: 1, nilai: (r) => r.kelancaran },
        { judul: 'Catatan', lebar: 2, nilai: (r) => r.catatan },
        { judul: 'Pengisi', lebar: 1.3, nilai: (r) => r.penulis }]
    },
    absen: {
      label: 'Absensi', ikon: 'calendar-check', rentang: 93, cari: 'Cari santri, kegiatan, atau keterangan',
      baris: (d) => denganSantri(d, d.baris.map((b, i) => {
        const k = d.kelompok[b[3]];
        return { id: 'a' + i, tanggal: b[0], santriId: b[1], status: b[2], sumber: k[0], kegiatan: k[1], kelompok: k[2], waktu: k[3], keterangan: b[4] };
      })),
      saring: [saringSantri,
        { nama: 'kelas', label: 'Kelas', semua: 'Semua kelas', lawan: 'asrama', opsi: (d, b) => unik(b.filter((r) => r.sumber === 'taklim').map((r) => r.kelompok)).map((x) => [x, x]), cocok: (r, v) => r.sumber === 'taklim' && r.kelompok === v },
        { nama: 'asrama', label: 'Asrama', semua: 'Semua asrama', lawan: 'kelas', opsi: (d, b) => unik(b.filter((r) => r.sumber === 'asrama').map((r) => r.kelompok)).map((x) => [x, x]), cocok: (r, v) => r.sumber === 'asrama' && r.kelompok === v }],
      ringkasan: (b) => {
        const h = A.hitungAbsen(b.map((r) => r.status));
        const warna = { Hadir: 'hijau', Izin: 'biru', Sakit: 'kuning', Alpa: 'merah' };
        return A.STATUS.map((s) => ({ label: s, nilai: A.angka(b.length ? (h[s] * 100) / b.length : 0) + '%', ket: h[s] + ' kali', warna: warna[s] }));
      },
      grafik: (b) => {
        const per = (kunci) => kelompokkan(b, kunci).map(([k, isi]) => ({ kunci: k, hitung: A.hitungAbsen(isi.map((r) => r.status)) }));
        const kegiatan = per((r) => r.kegiatan).map((x) => ({ label: x.kunci, hitung: x.hitung }));
        const hari = per((r) => r.tanggal).slice(-7).map((x) => ({ label: A.tanggalHari(x.kunci).split(',')[0] + ', ' + pendek(x.kunci), hitung: x.hitung }));
        const warna = G.legenda(A.STATUS.map((s) => ['rasio-' + s, s]));
        return html`<div class="grid items-start gap-4 lg:grid-cols-2">
          ${kartuGrafik('Per Jenis Kegiatan', html`${warna}${G.kehadiran(kegiatan, 'Kehadiran per jenis kegiatan')}`)}
          ${kartuGrafik('Kehadiran Harian', html`<p class="text-sm text-teks-2">${hari.length} hari terakhir yang ada isiannya.</p>${G.kehadiran(hari, 'Kehadiran harian')}`)}
        </div>`;
      },
      tabel: [kolomSantri((r) => (r.sumber === 'taklim' ? 'Kelas ' : '') + r.kelompok),
        { judul: 'Tanggal', isi: (r) => A.tanggal(r.tanggal) },
        { judul: 'Kegiatan', isi: (r) => r.kegiatan + ' · ' + r.waktu },
        { judul: 'Status', isi: (r) => ui.badge(r.status) },
        { judul: 'Keterangan', isi: (r) => r.keterangan || '-' }],
      berkas: [
        { judul: 'Tanggal', lebar: 1, jenis: 'tanggal', nilai: (r) => r.tanggal },
        { judul: 'Santri', lebar: 1.8, nilai: namaSantri },
        { judul: 'NIS', nilai: (r) => r.s.nis },
        { judul: 'Kegiatan', lebar: 1.3, nilai: (r) => r.kegiatan },
        { judul: 'Kelas atau Asrama', lebar: 1.4, nilai: (r) => r.kelompok },
        { judul: 'Sesi atau Waktu', lebar: 1, nilai: (r) => r.waktu },
        { judul: 'Status', lebar: 0.7, nilai: (r) => r.status },
        { judul: 'Keterangan', lebar: 2, nilai: (r) => r.keterangan }]
    },
    pelanggaran: {
      label: 'Pelanggaran', ikon: 'triangle-alert', rentang: 366, cari: 'Cari santri, bentuk, atau pencatat',
      baris: (d) => denganSantri(d, d.baris),
      saring: [saringSantri, { nama: 'kategori', label: 'Tingkat', semua: 'Semua tingkat', opsi: () => ['Ringan', 'Sedang', 'Berat'].map((x) => [x, x]), cocok: (r, v) => r.kategori === v }],
      ringkasan: (b) => {
        const sah = b.filter((r) => r.status !== DITOLAK);
        const tolak = b.length - sah.length;
        return [
          { label: 'Catatan', nilai: sah.length, ket: tolak ? tolak + ' ditolak tidak dihitung' : 'pelanggaran' },
          { label: 'Santri', nilai: new Set(sah.map((r) => r.santriId)).size, ket: 'tercatat' },
          { label: 'Selesai Dibina', nilai: sah.filter((r) => r.tindak === 'Selesai Dibina').length, ket: 'catatan' }];
      },
      grafik: (b) => {
        const sah = b.filter((r) => r.status !== DITOLAK);
        return kartuGrafik('Jumlah per Tingkat', G.batang(['Ringan', 'Sedang', 'Berat'].map((k) => {
          const n = sah.filter((r) => r.kategori === k).length;
          return { label: k, nilai: n, teks: n + ' catatan', warna: 'grafik-' + k };
        }), 'Jumlah pelanggaran per tingkat'));
      },
      tabel: [kolomSantri((r) => r.s.asrama),
        { judul: 'Tanggal', isi: (r) => A.tanggal(r.tanggal) },
        { judul: 'Pelanggaran', isi: (r) => html`${r.jenis}${r.sanksi ? html`<span class="block text-teks-2">${r.sanksi}</span>` : ''}` },
        { judul: 'Tingkat', isi: (r) => ui.badge(r.kategori) },
        { judul: 'Pembinaan', isi: (r) => html`${r.tindak}${r.status === DITOLAK || r.status === 'Menunggu Konfirmasi' ? html`<span class="block">${ui.badge(r.status)}</span>` : ''}` },
        { judul: 'Pencatat', isi: (r) => r.penulis }],
      berkas: [
        { judul: 'Tanggal', lebar: 1, jenis: 'tanggal', nilai: (r) => r.tanggal },
        { judul: 'Santri', lebar: 1.7, nilai: namaSantri },
        { judul: 'NIS', nilai: (r) => r.s.nis },
        { judul: 'Asrama', lebar: 1.1, nilai: (r) => r.s.asrama },
        { judul: 'Pelanggaran', lebar: 1.8, nilai: (r) => r.jenis },
        { judul: 'Tingkat', lebar: 0.8, nilai: (r) => r.kategori },
        { judul: 'Tindakan Pembinaan', lebar: 2, nilai: (r) => r.sanksi },
        { judul: 'Pembinaan', lebar: 1.1, nilai: (r) => r.tindak },
        // Wali tidak menerima status konfirmasi.
        { judul: 'Konfirmasi', lebar: 1.1, petugas: true, nilai: (r) => r.status },
        { judul: 'Pencatat', lebar: 1.2, nilai: (r) => r.penulis }]
    },
    tagihan: {
      label: 'Tagihan', ikon: 'receipt-text', rentang: 0, cari: 'Cari santri, jenis, atau periode',
      baris: (d) => denganSantri(d, d.baris),
      saring: [saringSantri,
        { nama: 'periode', label: 'Periode', semua: 'Semua periode', opsi: (d, b) => [...new Set(b.map((r) => r.periode))].map((x) => [x, F.periode(x)]), cocok: (r, v) => r.periode === v },
        { nama: 'jenisTagihan', label: 'Jenis', semua: 'Semua jenis', opsi: (d, b) => unik(b.map((r) => r.jenis)).map((x) => [x, x]), cocok: (r, v) => r.jenis === v },
        { nama: 'status', label: 'Status', semua: 'Semua status', opsi: () => ['Belum Lunas', 'Sebagian', 'Lunas'].map((x) => [x, x]), cocok: (r, v) => r.status === v }],
      ringkasan: (b, d) => {
        const jumlah = (f) => b.reduce((n, r) => n + f(r), 0);
        const lewat = b.filter((r) => r.status !== F.LUNAS && r.jatuhTempo < d.hariIni);
        return [
          { label: 'Ditagih', nilai: F.rupiah(jumlah((r) => r.neto)), ket: b.length + ' tagihan' },
          { label: 'Dibayar', nilai: F.rupiah(jumlah((r) => r.dibayar)), ket: b.filter((r) => r.status === F.LUNAS).length + ' lunas', warna: 'hijau' },
          { label: 'Tunggakan', nilai: F.rupiah(jumlah(F.sisa)), ket: lewat.length + ' lewat jatuh tempo', warna: 'merah' }];
      },
      uang: true,
      grafik: (b) => {
        const per = new Map();
        // Urutan periode mengikuti jatuh tempo, dari yang paling lama.
        [...b].sort((x, y) => x.jatuhTempo.localeCompare(y.jatuhTempo)).forEach((r) => {
          if (!per.has(r.periode)) per.set(r.periode, []);
          per.get(r.periode).push(r);
        });
        const daftar = [...per].slice(-12);
        return kartuGrafik('Dibayar dan Tunggakan per Periode', html`
          ${G.legenda([['rasio-Hadir', 'Dibayar'], ['rasio-Alpa', 'Tunggakan']])}
          ${G.tumpuk(daftar.map(([periode, isi]) => {
            const bayar = isi.reduce((n, r) => n + r.dibayar, 0);
            const sisa = F.jumlahSisa(isi);
            const teks = F.rupiah(bayar) + ' dari ' + F.rupiah(bayar + sisa);
            return { label: F.periode(periode), teks, baca: F.periode(periode) + ': dibayar ' + F.rupiah(bayar) + ', tunggakan ' + F.rupiah(sisa), bagian: [['rasio-Hadir', bayar], ['rasio-Alpa', sisa]] };
          }), 'Pembayaran per periode')}
          ${per.size > daftar.length ? html`<p class="text-sm text-teks-2">Grafik menampilkan 12 periode terakhir; tabel memuat semuanya.</p>` : ''}`);
      },
      tabel: [kolomSantri((r) => r.s.nis ? 'NIS ' + r.s.nis : ''),
        { judul: 'Tagihan', isi: (r) => html`${r.jenis}<span class="block text-teks-2">${F.periode(r.periode)}</span>` },
        { judul: 'Jatuh Tempo', isi: (r) => A.tanggal(r.jatuhTempo) },
        { judul: 'Ditagih', angka: true, isi: (r) => F.rupiah(r.neto) },
        { judul: 'Dibayar', angka: true, isi: (r) => F.rupiah(r.dibayar) },
        { judul: 'Status', isi: (r) => F.badge(r) }],
      berkas: [
        { judul: 'Santri', lebar: 1.8, nilai: namaSantri },
        { judul: 'NIS', nilai: (r) => r.s.nis },
        { judul: 'Jenis', lebar: 1.3, nilai: (r) => r.jenis },
        { judul: 'Periode', lebar: 1.2, nilai: (r) => F.periode(r.periode) },
        { judul: 'Jatuh Tempo', lebar: 1, jenis: 'tanggal', nilai: (r) => r.jatuhTempo },
        { judul: 'Nominal', angka: true, uang: true, nilai: (r) => r.nominal },
        { judul: 'Potongan', lebar: 0.9, angka: true, uang: true, nilai: (r) => r.potongan },
        { judul: 'Ditagih', lebar: 1, angka: true, uang: true, nilai: (r) => r.neto },
        { judul: 'Dibayar', lebar: 1, angka: true, uang: true, nilai: (r) => r.dibayar },
        { judul: 'Tunggakan', lebar: 1, angka: true, uang: true, nilai: (r) => F.sisa(r) },
        { judul: 'Status', lebar: 1, nilai: (r) => r.status }]
    },
    tamu: {
      label: 'Tamu', ikon: 'door-open', rentang: 366, waktu: true, cari: 'Cari tamu, asal, keperluan, atau santri',
      baris: (d) => denganSantri(d, d.baris),
      saring: [{ ...saringSantri, label: 'Santri dikunjungi' }],
      ringkasan: (b) => [
        { label: 'Kunjungan', nilai: b.length, ket: 'tamu' },
        { label: 'Santri Dikunjungi', nilai: new Set(b.map((r) => r.santriId).filter(Boolean)).size, ket: 'santri' },
        { label: 'Belum Pulang', nilai: b.filter((r) => !r.pulang).length, ket: 'tamu' }],
      grafik: (b, state) => {
        const s = SATUAN_WAKTU[state.satuan];
        return kartuGrafik('Jumlah Tamu', G.batang(kelompokkan(b, s.kunci).map(([k, isi]) => ({ label: s.label(k), nilai: isi.length, teks: isi.length + ' tamu' })), 'Jumlah tamu per ' + state.satuan), pilihanWaktu(state));
      },
      tabel: [{ judul: 'Tamu', utama: true, isi: (r) => html`<strong>${r.nama}</strong><span class="block text-teks-2">${r.asal}</span>` },
        { judul: 'Tanggal', isi: (r) => A.tanggal(r.tanggal) },
        { judul: 'Jam', isi: (r) => r.datang + ' – ' + (jamPulang(r.pulang) || 'belum pulang') },
        { judul: 'Keperluan', isi: (r) => r.keperluan },
        { judul: 'Santri', isi: (r) => r.santri || '-' },
        { judul: 'Pencatat', isi: (r) => r.penulis }],
      berkas: [
        { judul: 'Tanggal', lebar: 1, jenis: 'tanggal', nilai: (r) => r.tanggal },
        { judul: 'Nama Tamu', lebar: 1.6, nilai: (r) => r.nama },
        { judul: 'Asal', lebar: 1.2, nilai: (r) => r.asal },
        { judul: 'Keperluan', lebar: 2, nilai: (r) => r.keperluan },
        { judul: 'Datang', lebar: 0.7, nilai: (r) => r.datang },
        { judul: 'Pulang', lebar: 1, nilai: (r) => jamPulang(r.pulang) },
        { judul: 'Santri Dikunjungi', lebar: 1.5, nilai: (r) => r.santri },
        { judul: 'No. HP Tamu', lebar: 1.1, nilai: (r) => r.hp },
        { judul: 'Pencatat', lebar: 1.2, nilai: (r) => r.penulis }]
    }
  };

  const teksBerkas = (kolom, r) => {
    const v = kolom.nilai(r);
    if (v === '' || v === null || v === undefined) return '';
    if (kolom.jenis === 'tanggal') return A.tanggal(v);
    if (kolom.uang) return F.rupiah(v);
    return typeof v === 'number' ? A.angka(v) : String(v);
  };

  /**
   * opsi: portal, jenis (daftar jenis yang boleh), alamat(jenis) untuk tab, anak ({ id, nama }) pada portal Wali,
   * judul, dan kepala (potongan tampilan di atas judul, misalnya tautan kembali).
   * Portal Mudir memakai action 'mudirLaporan' dan unit: true (pilihan Putra, Putri, atau keduanya).
   */
  App.laporan = (el, opsi) => {
    const sampai = A.hariIni();
    const waktu = { dari: A.geserHari(sampai, -30), sampai };
    const state = { jenis: opsi.jenis[0], satuan: 'minggu', q: '', hal: 1, saring: {}, unit: '' };
    let data = null; // { d, baris }
    let tampil = []; // baris sesudah saringan dan pencarian
    let mengunduh = false;

    App.pasang(el, html`${opsi.kepala || ''}
      ${ui.judul(opsi.judul || 'Laporan', opsi.anak ? opsi.anak.nama : '')}
      ${opsi.jenis.length > 1 ? html`<nav class="tab-bar" aria-label="Jenis laporan">${opsi.jenis.map((j) =>
        html`<a class="tab gap-2" href="${opsi.alamat(j)}" data-jenis="${j}">${ui.ikon(JENIS[j].ikon, 'size-4')}<span>${JENIS[j].label}</span></a>`)}</nav>` : ''}
      <div class="grid grid-cols-1 gap-4">
        <section class="kartu grid grid-cols-1 gap-3" data-saringan>
          <div class="grid grid-cols-2 gap-3 sm:max-w-md" data-rentang>
            <label><span class="label-isian">Dari</span><input type="date" class="isian" data-dari value="${waktu.dari}" max="${sampai}"></label>
            <label><span class="label-isian">Sampai</span><input type="date" class="isian" data-sampai value="${waktu.sampai}" max="${sampai}"></label>
          </div>
          ${opsi.unit ? html`<label class="sm:max-w-xs"><span class="label-isian">Unit</span><select class="isian" data-unit>
            <option value="">Putra dan Putri</option><option value="putra">Hanya Putra</option><option value="putri">Hanya Putri</option></select></label>` : ''}
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 empty:hidden" data-pilih></div>
          <div data-wadah-cari></div>
        </section>
        <div class="grid gap-2 empty:hidden" data-peringatan></div>
        <div class="grid grid-cols-1 gap-4" data-hasil></div>
      </div>`);
    const cari = (n) => el.querySelector('[data-' + n + ']');
    const hasil = cari('hasil');

    const pemuat = A.pemuat({
      action: opsi.action || 'laporanData',
      tampil: (d) => {
        if (d.jenis !== state.jenis) return;
        data = { d, baris: JENIS[d.jenis].baris(d) };
        // Unit yang gagal dimuat ditandai; unit lain tetap tampil.
        App.pasang(cari('peringatan'), (d.peringatan || []).map((p) => ui.peringatan('kuning', p, 'triangle-alert')));
        // Wali melihat laporan anak yang sedang dipilih.
        if (opsi.anak) data.baris = data.baris.filter((r) => r.santriId === opsi.anak.id);
        gambarSaringan();
        gambar();
      },
      gagal: (r) => { data = null; App.pasang(cari('peringatan'), ''); App.pasang(hasil, ui.galat({ teks: r.message })); }
    });

    function muat() {
      const def = JENIS[state.jenis];
      // Rentang yang terlalu panjang untuk jenis ini dipendekkan dari tanggal awal.
      if (def.rentang && selisihHari(waktu.dari, waktu.sampai) > def.rentang) {
        waktu.dari = A.geserHari(waktu.sampai, -def.rentang);
        cari('dari').value = waktu.dari;
        ui.toast('Laporan ' + def.label.toLowerCase() + ' paling lama ' + def.rentang + ' hari; tanggal awal disesuaikan.', 'info');
      }
      const params = { portal: opsi.portal, jenis: state.jenis, ...(def.rentang ? waktu : {}), ...(state.unit ? { unit: state.unit } : {}) };
      const kunci = 'lap:' + opsi.portal + ':' + state.jenis + (state.unit ? ':' + state.unit : '') + (def.rentang ? ':' + waktu.dari + ':' + waktu.sampai : '');
      if (kunci !== pemuat.kunci) { data = null; App.pasang(hasil, ui.memuat(3)); App.pasang(cari('pilih'), ''); }
      pemuat.buka(kunci, params);
    }

    // Untuk satu anak, saringan santri dan kelompoknya tidak ada gunanya.
    const saringanAktif = () => JENIS[state.jenis].saring.filter((s) => !(opsi.anak && ['santri', 'halaqah', 'kelas', 'asrama'].includes(s.nama)));

    function gambarSaringan() {
      const daftar = saringanAktif().map((s) => ({ ...s, pilihan: s.opsi(data.d, data.baris) }));
      daftar.forEach((s) => { if (state.saring[s.nama] && !s.pilihan.some((p) => p[0] === state.saring[s.nama])) delete state.saring[s.nama]; });
      const fokus = document.activeElement?.dataset?.saring;
      App.pasang(cari('pilih'), daftar.filter((s) => s.pilihan.length).map((s) => html`<label>
        <span class="label-isian">${s.label}</span><select class="isian" data-saring="${s.nama}">
          <option value="">${s.semua}</option>${A.opsi(s.pilihan, state.saring[s.nama] || '')}</select></label>`));
      if (fokus) cari('pilih').querySelector('[data-saring="' + fokus + '"]')?.focus();
    }

    function saring() {
      const aktif = saringanAktif().filter((s) => state.saring[s.nama]);
      const q = state.q.trim().toLowerCase();
      const def = JENIS[state.jenis];
      return data.baris.filter((r) => aktif.every((s) => s.cocok(r, state.saring[s.nama])) &&
        (!q || def.berkas.some((k) => teksBerkas(k, r).toLowerCase().includes(q))));
    }

    function gambar() {
      if (!data) return;
      const def = JENIS[state.jenis];
      tampil = saring();
      if (!tampil.length) {
        App.pasang(hasil, ui.kosong(data.baris.length
          ? { ikon: 'search', judul: 'Tidak ada yang cocok', teks: 'Ubah saringan atau kata pencarian.' }
          : { ikon: def.ikon, judul: 'Belum ada data', teks: def.rentang ? 'Tidak ada isian pada rentang tanggal ini.' : 'Belum ada tagihan.' }));
        return;
      }
      const ringkas = def.ringkasan(tampil, data.d);
      const kolom = opsi.anak ? [{ ...def.tabel[1], utama: true }, ...def.tabel.slice(2)] : def.tabel;
      App.pasang(hasil, html`
        ${def.uang ? html`<div class="grid gap-3 sm:grid-cols-3" data-ringkasan>${ringkas.map((x) => html`<div class="angka-ringkas ${x.warna ? 'ringkas-' + x.warna : ''}">
            <p class="text-xs font-semibold">${x.label}</p><p class="text-2xl font-bold tabular-nums wrap-anywhere">${x.nilai}</p><p class="text-xs text-teks-2">${x.ket}</p></div>`)}</div>`
          : html`<div data-ringkasan>${A.statistik(ringkas)}</div>`}
        ${def.grafik(tampil, state)}
        <section class="grid gap-3" data-tabel>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="judul-bagian">Daftar (${A.angka(tampil.length)} baris)</h2>
            <div class="grid w-full grid-cols-2 gap-2 sm:w-auto">
              <button type="button" class="tombol tombol-garis" data-unduh="excel">${ui.ikon('file-spreadsheet')}<span>Unduh Excel</span></button>
              <button type="button" class="tombol tombol-garis" data-unduh="pdf">${ui.ikon('file-text')}<span>Unduh PDF</span></button>
            </div>
          </div>
          ${daftarBerhalaman({ semua: tampil, halaman: state.hal, label: 'Laporan ' + def.label.toLowerCase(), kolom })}
        </section>`);
    }

    /** Keterangan saringan yang ikut ditulis di berkas. */
    function keterangan() {
      const def = JENIS[state.jenis];
      const daftar = [def.rentang ? 'Periode: ' + A.tanggal(waktu.dari) + ' – ' + A.tanggal(waktu.sampai) : 'Semua tagihan yang tercatat sampai ' + A.tanggal(data.d.hariIni)];
      const pilihan = saringanAktif().filter((s) => state.saring[s.nama]).map((s) => {
        const o = s.opsi(data.d, data.baris).find((p) => p[0] === state.saring[s.nama]);
        return s.label + ': ' + (o ? o[1] : state.saring[s.nama]);
      });
      if (opsi.anak) pilihan.unshift('Santri: ' + opsi.anak.nama);
      if (opsi.unit) pilihan.unshift('Unit: ' + (state.unit ? App.unit.nama(state.unit) : 'Putra dan Putri'));
      if (state.q.trim()) pilihan.push('Pencarian: ' + state.q.trim());
      if (pilihan.length) daftar.push(pilihan.join(' · '));
      return daftar;
    }

    async function unduh(bentuk, tombol) {
      if (mengunduh || !data) return;
      mengunduh = true;
      ui.sibuk(tombol, 'Menyusun…');
      const jenis = state.jenis;
      const def = JENIS[jenis];
      const baris = tampil;
      const kolom = def.berkas.filter((k) => !(k.petugas && opsi.portal === 'wali') && !(opsi.anak && (k.judul === 'Santri' || k.judul === 'NIS')));
      const judul = 'Laporan ' + def.label + (opsi.anak ? ' ' + opsi.anak.nama : '');
      const ringkasan = def.ringkasan(baris, data.d).map((x) => [x.label, x.nilai]);
      const ket = keterangan();
      const nama = App.ekspor.namaBerkas(judul + ' ' + (opsi.unit ? (state.unit ? App.unit.nama(state.unit) : 'Putra dan Putri') : App.unit.nama(App.sesi.ambil().unit)) + ' ' + (def.rentang ? waktu.dari + ' ' + waktu.sampai : data.d.hariIni));
      try {
        const blob = bentuk === 'excel'
          ? await App.ekspor.excel([
            { nama: def.label, kolom: kolom.map((k) => ({ judul: k.judul, jenis: k.jenis })), baris: baris.map((r) => kolom.map((k) => k.nilai(r))) },
            { nama: 'Ringkasan', kolom: ['Keterangan', 'Nilai'], baris: [['Pondok', App.identitasPondok.nama_pondok], ['Unit', opsi.unit ? (state.unit ? App.unit.nama(state.unit) : 'Putra dan Putri') : App.unit.nama(App.sesi.ambil().unit)], ['Laporan', judul], ...ket.map((k) => ['Saringan', k]), ...ringkasan] }])
          : await App.ekspor.pdf({
            judul, keterangan: ket, ringkasan,
            kolom: kolom.filter((k) => k.lebar), baris: baris.map((r) => kolom.filter((k) => k.lebar).map((k) => teksBerkas(k, r)))
          });
        App.ekspor.unduh(blob, nama + (bentuk === 'excel' ? '.xlsx' : '.pdf'));
        ui.toast('Berkas ' + (bentuk === 'excel' ? 'Excel' : 'PDF') + ' diunduh.');
      } catch (e) {
        console.error(e);
        ui.toast('Berkas belum bisa dibuat. Periksa koneksi, lalu coba lagi.', 'gagal');
      }
      mengunduh = false;
      if (tombol.isConnected) ui.selesaiSibuk(tombol);
    }

    function pilihJenis(jenis) {
      if (jenis !== state.jenis) {
        // Pilihan santri tetap dipakai di jenis lain; saringan lain dikosongkan.
        state.jenis = jenis;
        state.saring = state.saring.santri ? { santri: state.saring.santri } : {};
        state.q = '';
        state.hal = 1;
        data = null;
      }
      el.querySelectorAll('[data-jenis]').forEach((a) => {
        if (a.dataset.jenis === jenis) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
      const def = JENIS[jenis];
      cari('rentang').hidden = !def.rentang;
      const wadahCari = cari('wadah-cari');
      if (wadahCari.dataset.untuk !== jenis) {
        wadahCari.dataset.untuk = jenis;
        App.pasang(wadahCari, isianCari(state.q, def.cari));
        wadahCari.querySelector('input').addEventListener('input', tunda((e) => { state.q = e.target.value; state.hal = 1; gambar(); }));
      }
      muat();
    }

    el.addEventListener('change', (e) => {
      const t = e.target;
      if (t.matches('[data-dari], [data-sampai]')) {
        const dari = cari('dari').value;
        const akhir = cari('sampai').value;
        if (!dari || !akhir) return;
        if (dari > akhir) return ui.toast('Tanggal awal tidak boleh setelah tanggal akhir.', 'gagal');
        Object.assign(waktu, { dari, sampai: akhir });
        state.hal = 1;
        muat();
      } else if (t.matches('[data-unit]')) {
        state.unit = t.value;
        state.saring = {};
        state.hal = 1;
        muat();
      } else if (t.dataset.saring) {
        const def = JENIS[state.jenis].saring.find((s) => s.nama === t.dataset.saring);
        state.saring[def.nama] = t.value;
        // Kelas dan asrama tidak dipilih bersamaan.
        if (def.lawan && t.value) {
          state.saring[def.lawan] = '';
          const lawan = el.querySelector('[data-saring="' + def.lawan + '"]');
          if (lawan) lawan.value = '';
        }
        state.hal = 1;
        gambar();
      } else if (t.matches('[data-satuan]')) {
        state.satuan = t.value;
        gambar();
        el.querySelector('[data-satuan][value="' + state.satuan + '"]')?.focus();
      }
    });
    el.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t || t.disabled) return;
      if (t.dataset.unduh) return unduh(t.dataset.unduh, t);
      if (t.dataset.halamanKe) {
        state.hal = Number(t.dataset.halamanKe);
        gambar();
        el.querySelector('[data-tabel]')?.scrollIntoView({ block: 'start' });
      }
    });

    return { tampil(sisa = []) { pilihJenis(opsi.jenis.includes(sisa[0]) ? sisa[0] : state.jenis); } };
  };
})();
