/* Arsip media bulanan: unduh ZIP, konfirmasi tersimpan, penghapusan setelah jeda, cadangan, dan arsip tahun ajaran.
   Tidak ada yang dihapus dari halaman ini; penghapusan dilakukan server setelah Admin mengonfirmasi. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const E = App.ekspor;
  const { daftarBerhalaman, formDialog } = App.adminUmum;
  const SEKALI_AMBIL = 6;
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  const ukuran = (b) => (b < 1024 * 1024 ? (b ? Math.max(1, Math.round(b / 1024)) : 0) + ' KB' : A.angka(Math.round(b / (1024 * 102.4)) / 10) + ' MB');
  const waktu = (t) => (t ? A.tanggal(String(t).slice(0, 10)) + ', ' + String(t).slice(11, 16).replace(':', '.') : '-');
  /** Jenis berkas dikenali dari awal isinya. */
  const akhiran = (b64) => (b64.startsWith('iVBOR') ? 'png' : b64.startsWith('JVBER') ? 'pdf' : b64.startsWith('UklGR') ? 'webp' : 'jpg');
  const galat = (r) => { const e = new Error(r.message); e.server = true; return e; };
  const minta = async (action, data) => {
    const r = await App.api.baca(action, data);
    if (!r.success) throw galat(r);
    return r.data;
  };

  /**
   * Ambil berkas sedikit demi sedikit lalu masukkan ke ZIP.
   * item = [{ fotoId, jenis, label, tanggal }]; hasil: [{ ...item, berkas }] dengan berkas kosong bila hilang.
   */
  async function kumpulkan(zip, item, maju) {
    const antre = item.slice();
    const hasil = [];
    let nomor = 0;
    while (antre.length) {
      const bagian = antre.slice(0, SEKALI_AMBIL);
      const d = await minta('mediaUnduh', { daftar: bagian.map((i) => i.fotoId) });
      let selesai = 0;
      bagian.forEach((i) => {
        const isi = d.berkas[i.fotoId];
        if (!isi && !d.hilang.includes(i.fotoId)) return; // diminta lagi
        let berkas = '';
        if (isi) {
          nomor++;
          berkas = 'media/' + E.namaBerkas(i.jenis) + '/' + (i.tanggal ? i.tanggal + '-' : '') + E.namaBerkas(i.label) + '-' + nomor + '.' + akhiran(isi);
          // Foto sudah terkompresi, jadi cukup disimpan apa adanya.
          zip.file(berkas, isi, { base64: true, compression: 'STORE', createFolders: false });
        }
        hasil.push({ ...i, berkas });
        antre.splice(antre.indexOf(i), 1);
        selesai++;
      });
      if (!selesai) throw new Error('Server tidak mengirim berkas. Coba lagi.');
      maju(hasil.length, item.length);
    }
    return hasil;
  }

  async function salinanLembar(id, nama) {
    const baris = [];
    let kolom = [];
    for (let halaman = 0; ; halaman++) {
      const d = await minta('arsipSalinan', { id, lembar: nama, halaman });
      kolom = d.kolom;
      baris.push(...d.baris);
      if (!d.lanjut) return { nama, kolom, baris };
    }
  }

  const bungkus = (zip, maju) => zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }, (m) => maju(Math.round(m.percent)));

  App.adminArsip = (el) => {
    App.pasang(el, html`${ui.judul('Arsip Media', 'Berkas lama diunduh dulu ke PC pondok, baru dihapus dari Google Drive.')}
      <div class="grid gap-4">
        <div class="grid gap-4" data-utama-arsip>${ui.memuat(3)}</div>
        <section class="grid gap-3" data-tahun hidden></section>
        <section class="grid gap-3" data-riwayat hidden></section>
      </div>`);
    const wadah = el.querySelector('[data-utama-arsip]');
    const wadahTahun = el.querySelector('[data-tahun]');
    const wadahRiwayat = el.querySelector('[data-riwayat]');
    let data = null;
    let tahun = null;
    let proses = null; // unduhan yang sedang berjalan: { kunci, teks, nilai, maks }
    let pindah = null; // pemindahan tahun ajaran yang sedang berjalan
    let hal = 1;

    /* ---------- Kemajuan unduhan ---------- */
    const kemajuan = (kunci) => html`<div class="grid gap-1.5" data-kemajuan="${kunci}" role="status" ${proses?.kunci === kunci ? '' : 'hidden'}>
      <p class="text-sm font-semibold" data-teks>${proses?.kunci === kunci ? proses.teks : ''}</p>
      <progress class="kemajuan" max="${proses?.maks || 1}" value="${proses?.nilai || 0}"></progress></div>`;
    function lapor(teks, nilai, maks) {
      Object.assign(proses, { teks, nilai, maks });
      const k = el.querySelector('[data-kemajuan="' + proses.kunci + '"]');
      if (!k) return;
      k.hidden = false;
      k.querySelector('[data-teks]').textContent = teks;
      const p = k.querySelector('progress');
      p.max = maks || 1;
      p.value = nilai;
    }
    /** Satu unduhan pada satu waktu; halaman ditahan agar tidak tertutup tanpa sengaja. */
    async function jalankan(kunci, kerja) {
      if (proses) return ui.toast('Masih ada unduhan yang berjalan.', 'info');
      proses = { kunci, teks: 'Menyiapkan…', nilai: 0, maks: 1 };
      const tahan = (e) => { e.preventDefault(); e.returnValue = ''; };
      window.addEventListener('beforeunload', tahan);
      gambar();
      try {
        await App.muatSkrip('js/vendor/jszip.min.js');
        await kerja(new window.JSZip());
      } catch (e) {
        ui.toast((e.server ? e.message : 'Unduhan gagal: ' + e.message) + ' Tidak ada yang berubah; ulangi unduhan.', 'gagal');
      }
      window.removeEventListener('beforeunload', tahan);
      proses = null;
      gambar();
      muat(true);
    }

    const unduhArsip = (arsip) => jalankan(arsip.id, async (zip) => {
      const rinci = await minta('arsipRincian', { id: arsip.id });
      const ada = rinci.item.filter((i) => i.ada);
      const hasil = await kumpulkan(zip, ada, (n, dari) => lapor('Mengunduh berkas ' + n + ' dari ' + dari, n, dari));
      const lembar = [];
      const log = [];
      const semua = [...rinci.lembar, 'LogWA', 'LogAudit'];
      for (let i = 0; i < semua.length; i++) {
        lapor('Menyalin data ' + (i + 1) + ' dari ' + semua.length, i, semua.length);
        (semua[i].startsWith('Log') ? log : lembar).push(await salinanLembar(arsip.id, semua[i]));
      }
      const peta = new Map(hasil.map((h) => [h.id, h.berkas]));
      lembar.unshift({
        nama: 'DaftarMedia', kolom: ['Jenis', 'Keterangan', { judul: 'Tanggal', jenis: 'tanggal' }, 'Ukuran (byte)', 'Berkas di ZIP'],
        baris: rinci.item.map((i) => [i.jenis, i.label, i.tanggal, i.ukuran, peta.get(i.id) || 'Tidak ditemukan di Drive'])
      });
      lapor('Menyusun ZIP…', 0, 100);
      zip.file('data.xlsx', await (await E.excel(lembar)).arrayBuffer());
      zip.file('log.xlsx', await (await E.excel(log)).arrayBuffer());
      const blob = await bungkus(zip, (p) => lapor('Menyusun ZIP ' + p + '%', p, 100));
      E.unduh(blob, 'arsip-' + E.namaBerkas(App.unit.nama(App.sesi.ambil().unit)) + '-' + arsip.periode + '.zip');
      const terunduh = hasil.filter((h) => h.berkas).length;
      const hilang = rinci.item.filter((i) => !peta.get(i.id)).map((i) => i.id);
      // Unduh ulang saat menunggu penghapusan tidak mengubah status.
      if (arsip.status !== 'Dikonfirmasi') {
        const r = await App.api.tulis('arsipDiunduh', { id: arsip.id, jumlah: terunduh, hilang });
        if (!r.success) throw galat(r);
        arsip.status = 'Sudah Diunduh';
      }
      ui.toast('ZIP tersimpan di folder Unduhan.');
      if (hilang.length) ui.toast(hilang.length + ' berkas tidak ditemukan di Drive; tercatat di data.xlsx.', 'info');
    });

    const unduhAktif = () => jalankan('aktif', async (zip) => {
      const d = await minta('mediaAktif', {});
      if (!d.item.length) return ui.toast('Belum ada media yang sedang dipakai.', 'info');
      const hasil = await kumpulkan(zip, d.item, (n, dari) => lapor('Mengunduh berkas ' + n + ' dari ' + dari, n, dari));
      const daftar = await E.excel([{
        nama: 'DaftarMedia', kolom: ['Jenis', 'Keterangan', 'Berkas di ZIP'],
        baris: hasil.map((h) => [h.jenis, h.label, h.berkas || 'Tidak ditemukan di Drive'])
      }]);
      zip.file('daftar.xlsx', await daftar.arrayBuffer());
      const blob = await bungkus(zip, (p) => lapor('Menyusun ZIP ' + p + '%', p, 100));
      E.unduh(blob, 'media-aktif-' + E.namaBerkas(App.unit.nama(App.sesi.ambil().unit)) + '-' + data.hariIni + '.zip');
      ui.toast('ZIP tersimpan di folder Unduhan.');
    });

    /* ---------- Daftar arsip dan empat langkahnya ---------- */
    const langkah = ({ no, judul, tanda, aktif, isi }) => html`<li class="langkah-arsip ${aktif ? 'aktif' : ''}" data-langkah="${no}">
      <div class="flex flex-wrap items-center justify-between gap-2"><span class="langkah-nomor">${no}</span>${tanda}</div>
      <h3 class="font-semibold">${judul}</h3>${isi}</li>`;
    const tombol = (aksi, label, ikon, id, { utama, mati } = {}) => html`<button type="button" class="tombol ${utama ? 'tombol-utama' : 'tombol-garis'} w-full" data-arsip="${aksi}" data-id="${id}" ${mati ? 'disabled' : ''}>${ui.ikon(ikon)}<span>${label}</span></button>`;

    function kartuArsip(a) {
      const menunggu = a.status === 'Menunggu Unduh';
      const diunduh = a.status === 'Sudah Diunduh';
      const dikonfirmasi = a.status === 'Dikonfirmasi';
      const log = a.logWa + a.logAudit;
      return html`<section class="kartu grid gap-3" data-daftar-arsip="${a.id}">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="judul-bagian">Arsip ${A.namaBulan(a.periode)}</h2>
          ${ui.badge(a.status, menunggu ? 'kuning' : diunduh ? 'biru' : 'ungu', menunggu ? 'download' : diunduh ? 'laptop' : 'hourglass')}
        </div>
        <ol class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          ${langkah({
            no: 1, judul: 'Daftar Media Lebih dari ' + data.umurHari + ' Hari', tanda: ui.badge('Selesai', 'hijau', 'circle-check'),
            isi: html`<p class="text-sm"><strong>${a.jumlah} berkas</strong>, ${ukuran(a.ukuran)}. Dibuat ${A.tanggal(a.dibuat.slice(0, 10))}.</p>
              <ul class="grid gap-1 text-sm text-teks-2">${a.rincian.map((r) => html`<li>${r.jenis}: ${r.jumlah} (${ukuran(r.ukuran)})</li>`)}
              ${log ? html`<li>Log sebelum ${A.tanggal(a.logSebelum)}: ${a.logWa} pesan WA, ${a.logAudit} catatan audit</li>` : ''}</ul>`
          })}
          ${langkah({
            no: 2, judul: 'Unduh Arsip Bulanan', aktif: menunggu,
            tanda: menunggu ? ui.badge('Belum diunduh', 'kuning', 'clock') : ui.badge('Sudah diunduh', 'hijau', 'circle-check'),
            isi: html`<p class="text-sm text-teks-2">Satu ZIP berisi media, salinan data (Excel), dan log yang akan dibersihkan.</p>
              ${menunggu ? '' : html`<p class="text-sm text-teks-2">Diunduh ${waktu(a.diunduh)}.</p>`}
              ${kemajuan(a.id)}
              ${tombol('unduh', menunggu ? 'Unduh Arsip Bulanan' : 'Unduh Ulang', 'download', a.id, { utama: menunggu, mati: !!proses })}`
          })}
          ${langkah({
            no: 3, judul: 'Periksa di PC Pondok', aktif: diunduh,
            tanda: dikonfirmasi ? ui.badge('Dikonfirmasi', 'hijau', 'circle-check') : ui.badge('Menunggu', 'abu', 'clock'),
            isi: html`<p class="text-sm text-teks-2">Buka ZIP, pastikan foto dan Excel terbaca, simpan, lalu konfirmasi.</p>
              ${dikonfirmasi ? html`<p class="text-sm text-teks-2">Oleh ${a.oleh || 'Admin'}, ${waktu(a.dikonfirmasi)}.</p>`
                : tombol('konfirmasi', 'Sudah Tersimpan', 'check', a.id, { utama: diunduh, mati: !diunduh || !!proses })}`
          })}
          ${langkah({
            no: 4, judul: 'Penghapusan Permanen', aktif: dikonfirmasi,
            tanda: dikonfirmasi ? ui.badge('Masa tunggu', 'kuning', 'hourglass') : ui.badge('Belum dijadwalkan', 'abu', 'lock'),
            isi: dikonfirmasi
              ? html`<p class="text-sm">Dihapus mulai <strong data-hapus-setelah>${A.tanggalHari(a.hapusSetelah)}</strong> dini hari.</p>
                ${tombol('batal', 'Batalkan Konfirmasi', 'x', a.id, { mati: !!proses })}`
              : html`<p class="text-sm text-teks-2">Baru berjalan ${data.jedaHari} hari setelah konfirmasi. Tanpa konfirmasi tidak ada yang dihapus.</p>`
          })}
        </ol>
      </section>`;
    }

    function gambar() {
      if (!data) return;
      const c = data.cadangan;
      App.pasang(wadah, html`
        ${data.pemicu ? '' : ui.peringatan('kuning', 'Pemicu otomatis belum terpasang. Jalankan fungsi pemasangan di Apps Script sesuai panduan.', 'triangle-alert')}
        ${data.aktif.length ? data.aktif.map(kartuArsip)
          : ui.kosong({ ikon: 'archive', judul: 'Belum ada daftar arsip', teks: 'Daftar dibuat otomatis tiap tanggal 1 bila ada media berumur lebih dari ' + data.umurHari + ' hari atau log lama.' })}
        <div class="grid gap-4 lg:grid-cols-2">
          <section class="kartu grid content-start gap-3" data-lindung>
            <h2 class="judul-bagian">Yang Selalu Dipertahankan</h2>
            <ul class="grid gap-2">${['Foto profil santri dan pegawai yang masih aktif', 'Media halaman depan dan struktur pengurus yang tampil, ikon website, dan favicon',
              'Bukti bayar sampai tahun ajarannya berakhir', 'Hafalan, absen, pelanggaran, dan tagihan: tidak dihapus, hanya dipindah per tahun ajaran']
              .map((t) => html`<li class="flex items-start gap-2">${ui.ikon('shield-check', 'size-5 shrink-0 text-primary')}<span>${t}</span></li>`)}</ul>
            <p class="text-sm text-teks-2">Media yang sedang dipakai bisa disimpan juga di PC pondok.</p>
            ${kemajuan('aktif')}
            <button type="button" class="tombol tombol-garis w-full" data-arsip="aktif" ${proses ? 'disabled' : ''}>${ui.ikon('download')}<span>Unduh Media Aktif</span></button>
          </section>
          <section class="kartu grid content-start gap-3" data-cadangan-arsip>
            <h2 class="judul-bagian">Cadangan Data</h2>
            ${ui.rincian([['Cadangan terakhir', c.terakhir ? waktu(c.terakhir) : 'Belum ada'], ['Tersimpan', c.jumlah + ' dari ' + c.maks + ' cadangan terakhir']])}
            <p class="text-sm text-teks-2">Dibuat otomatis tiap dini hari di folder Cadangan Google Drive. Cara memulihkan ada di panduan pemasangan.</p>
          </section>
        </div>`);
      gambarRiwayat();
    }

    function gambarRiwayat() {
      const r = data.riwayat;
      wadahRiwayat.hidden = false;
      App.pasang(wadahRiwayat, html`<h2 class="judul-bagian">Riwayat Arsip</h2>
        ${r.length ? daftarBerhalaman({
          semua: r, halaman: hal, label: 'Riwayat arsip',
          kolom: [
            { judul: 'Daftar', utama: true, isi: (a) => html`<strong>${A.namaBulan(a.periode)}</strong><span class="block text-teks-2">${a.jumlah} berkas, ${ukuran(a.ukuran)}</span>` },
            { judul: 'Diunduh', isi: (a) => waktu(a.diunduh) },
            { judul: 'Selesai', isi: (a) => waktu(a.selesai) },
            { judul: 'Hasil', isi: (a) => html`${a.dihapus} dihapus${a.dipertahankan ? html`<span class="block text-teks-2">${a.dipertahankan} dipertahankan</span>` : ''}` },
            { judul: 'Dikonfirmasi Oleh', isi: (a) => a.oleh || '-' }
          ]
        }) : html`<p class="kartu text-teks-2">Belum ada arsip yang selesai.</p>`}`);
    }

    /* ---------- Arsip per tahun ajaran ---------- */
    function gambarTahun() {
      if (!tahun) return;
      wadahTahun.hidden = false;
      App.pasang(wadahTahun, html`<div class="kartu grid gap-3">
        <h2 class="judul-bagian">Arsip Tahun Ajaran</h2>
        <p class="text-sm text-teks-2">Data tahun ajaran yang sudah berakhir disalin ke spreadsheet arsip, diperiksa, lalu dipindahkan dari database aktif. Pelanggaran yang menunggu konfirmasi dan tagihan belum lunas tetap di tempatnya.</p>
        <form class="flex flex-wrap items-end gap-3" data-bulan-awal novalidate>
          <div class="w-full sm:w-64"><label class="label-isian" for="ta-bulan">Bulan awal tahun ajaran</label>
            <select id="ta-bulan" name="bulanAwal" class="isian" ${pindah ? 'disabled' : ''}>${A.opsi(BULAN.map((b, i) => [i + 1, b]), tahun.bulanAwal)}</select></div>
          <button type="submit" class="tombol tombol-garis" ${pindah ? 'disabled' : ''}>${ui.ikon('check')}<span>Simpan Bulan</span></button>
          <div class="w-full" data-pesan></div>
        </form>
        <p class="text-sm">Tahun ajaran berjalan: <strong>${tahun.berjalan}</strong></p>
        ${pindah ? html`<p class="peringatan peringatan-biru" role="status" data-pindah>${ui.ikon('loader-circle', 'size-5 animate-spin')}<span>Memindahkan tahun ajaran ${pindah.label}: ${pindah.teks}. Biarkan halaman ini terbuka.</span></p>` : ''}
        ${tahun.daftar.length ? html`<ul class="grid gap-2">${tahun.daftar.map((t) => html`<li class="baris-dasbor" data-tahun-ajaran="${t.tahun}">
          <span class="min-w-0"><span class="block font-semibold">Tahun ajaran ${t.label}</span>
            <span class="block text-sm text-teks-2">${t.rincian.filter((x) => x.jumlah).map((x) => x.label + ': ' + A.angka(x.jumlah)).join(' · ')}</span></span>
          <button type="button" class="tombol tombol-garis" data-arsip="tahun" data-id="${t.tahun}" ${pindah ? 'disabled' : ''}>${ui.ikon('archive')}<span>Pindahkan ke Arsip</span></button></li>`)}</ul>`
          : html`<p class="text-teks-2">Belum ada data tahun ajaran lalu yang perlu dipindahkan.</p>`}
      </div>`);
      const form = wadahTahun.querySelector('[data-bulan-awal]');
      App.adminUmum.pasangKirim({
        form,
        kirim: (nilai, reqId) => App.api.tulis('arsipAtur', { bulanAwal: Number(nilai.bulanAwal) }, { reqId }),
        sukses: () => { ui.toast('Bulan awal tahun ajaran disimpan.'); App.api.basi(); muat(true); }
      });
    }

    async function pindahTahun(t, reqId) {
      pindah = { label: t.label, teks: 'menyiapkan cadangan' };
      const tahan = (e) => { e.preventDefault(); e.returnValue = ''; };
      window.addEventListener('beforeunload', tahan);
      gambarTahun();
      let total = 0;
      // Satu kelompok data per panggilan agar tidak melewati batas waktu Apps Script.
      for (let i = 0; i < 20; i++) {
        const r = await App.api.tulis('arsipTahunPindah', { tahun: t.tahun, paham: true }, i ? undefined : { reqId });
        if (!r.success) { ui.toast(r.message + ' Tekan Pindahkan ke Arsip lagi untuk melanjutkan.', 'gagal'); break; }
        if (r.data.selesai) { ui.toast('Tahun ajaran ' + t.label + ' dipindahkan: ' + A.angka(total) + ' baris.'); break; }
        total += r.data.dipindah;
        pindah.teks = r.data.label + ' selesai (' + A.angka(total) + ' baris)';
        gambarTahun();
      }
      window.removeEventListener('beforeunload', tahan);
      pindah = null;
      App.api.basi();
      gambarTahun();
      muat(true);
    }

    /* ---------- Dialog ---------- */
    const centang = (teks) => html`<div><label class="centang-baris items-start gap-3"><input type="checkbox" name="paham" value="ya"><span>${teks}</span></label></div>`;
    const periksaCentang = (nilai) => (nilai.paham ? null : ['paham', 'Centang pernyataan ini lebih dulu.']);

    function konfirmasi(a) {
      const hapus = A.geserHari(data.hariIni, data.jedaHari);
      formDialog({
        judul: 'Sudah Tersimpan di PC Pondok?', simpan: 'Konfirmasi',
        isi: html`${ui.peringatan('kuning', a.jumlah + ' berkas dan log lama dihapus permanen mulai ' + A.tanggalHari(hapus) + '. Selama ' + data.jedaHari + ' hari masih bisa dibatalkan.', 'triangle-alert')}
          ${centang('Saya sudah membuka ZIP di PC pondok dan memeriksa foto serta datanya.')}`,
        periksa: periksaCentang,
        kirim: (nilai, reqId) => App.api.tulis('arsipKonfirmasi', { id: a.id, paham: true }, { reqId }),
        sukses: () => { ui.toast('Dikonfirmasi. Penghapusan dijadwalkan.'); App.api.basi(); muat(true); }
      });
    }

    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-aksi="muat-ulang"]')) { App.pasang(wadah, ui.memuat(3)); return muat(true); }
      const h = e.target.closest('[data-halaman-ke]');
      if (h) { hal = Number(h.dataset.halamanKe); return gambarRiwayat(); }
      const t = e.target.closest('[data-arsip]');
      if (!t) return;
      const aksi = t.dataset.arsip;
      if (aksi === 'aktif') return unduhAktif();
      if (aksi === 'tahun') {
        const x = tahun.daftar.find((y) => String(y.tahun) === t.dataset.id);
        return formDialog({
          judul: 'Pindahkan Tahun Ajaran ' + x.label + '?', simpan: 'Pindahkan', ikon: 'archive',
          isi: html`<p class="text-teks-2">${A.angka(x.jumlah)} baris dipindahkan ke spreadsheet arsip. Setelah dipindah, data itu tidak tampil lagi di portal dan laporan. Cadangan dibuat lebih dulu.</p>
            ${centang('Saya paham data tahun ajaran ini keluar dari portal.')}`,
          periksa: periksaCentang,
          // Pemindahan berjalan bertahap di halaman, dialog cukup meneruskan persetujuan.
          kirim: async (nilai, reqId) => ({ success: true, data: reqId }),
          sukses: (r) => pindahTahun(x, r.data)
        });
      }
      const a = data.aktif.find((x) => x.id === t.dataset.id);
      if (!a) return;
      if (aksi === 'unduh') return unduhArsip(a);
      if (aksi === 'konfirmasi') return konfirmasi(a);
      return ui.konfirmasi({
        judul: 'Batalkan konfirmasi?', teks: 'Penghapusan Arsip ' + A.namaBulan(a.periode) + ' tidak jadi dijalankan. Daftar kembali menunggu konfirmasi.', ya: 'Batalkan Konfirmasi',
        lanjut: async () => {
          const r = await App.api.tulis('arsipBatal', { id: a.id });
          if (!r.success) ui.toast(r.message, 'gagal');
          else ui.toast('Konfirmasi dibatalkan.');
          App.api.basi();
          muat(true);
        }
      });
    });

    function muat(paksa) {
      App.api.segar('arsipData', 'arsipData', {}, (d) => { data = d; gambar(); },
        { paksa, gagal: (r) => App.pasang(wadah, ui.galat({ teks: r.message })) });
      App.api.segar('arsipTahunData', 'arsipTahunData', {}, (d) => { tahun = d; if (!pindah) gambarTahun(); }, { paksa });
    }

    return { tampil() { muat(false); } };
  };
})();
