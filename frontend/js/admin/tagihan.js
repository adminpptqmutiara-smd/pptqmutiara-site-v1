/* Admin: tagihan satuan dan massal, jenis tagihan, rincian tagihan, dan pencatatan pembayaran. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const F = App.keuangan;
  const K = App.kesantrian;
  const { daftarBerhalaman, isianCari, tunda, formDialog, pasangKirim } = App.adminUmum;
  const ALAMAT = '#/admin/tagihan';
  const PERIODE_JENIS = { Bulanan: 'Bulanan', Sekali: 'Sekali bayar' };

  const wajib = html`<span class="text-bahaya" aria-hidden="true">*</span>`;
  const isianTanggal = ({ id, nama, label, nilai = '', maks }) => html`<div><label class="label-isian" for="${id}">${label} ${wajib}</label>
    <input type="date" id="${id}" name="${nama}" class="isian" value="${nilai}" ${maks ? html`max="${maks}"` : ''}></div>`;
  const kembali = html`<a href="${ALAMAT}" class="tautan-kembali">${ui.ikon('arrow-left', 'size-4')}<span>Kembali ke Daftar Tagihan</span></a>`;
  const opsiAwal = (label, daftar, terpilih) => html`<option value="">${label}</option>${A.opsi(daftar, terpilih)}`;
  const cocok = (teks, q) => teks.some((x) => String(x || '').toLowerCase().includes(q));

  /** Keterangan nasib pesan WhatsApp setelah satu tindakan. */
  const teksWa = (wa) => ({
    antre: ' Pesan WhatsApp masuk antrean.',
    nonaktif: ' WhatsApp belum aktif, pesan tercatat Gagal.',
    tanpa_nomor: ' Wali belum punya nomor WhatsApp.'
  }[wa] || '');

  const periksaUang = (n, nama, label) => (!(Number(F.bersihUang(n[nama])) > 0) ? [nama, label + ' wajib diisi.'] : null);

  App.adminTagihan = (el) => {
    let layar = 'daftar'; // daftar | jenis | buat | rinci
    let buat = ''; // satuan | massal
    let rinciId = '';
    const saring = { q: '', periode: '', jenis: '', status: '', hal: 1 };

    App.pasang(el, html`<div data-layar="daftar"></div><div data-layar="buat" hidden></div><div data-layar="rinci" hidden></div>`);
    const wadah = (n) => el.querySelector('[data-layar="' + n + '"]');

    const data = A.pemuat({
      action: 'keuanganData',
      tampil: () => {
        gambarDaftar();
        if (layar === 'buat') gambarBuat();
      },
      gagal: (r) => {
        App.pasang(wadah('daftar').querySelector('[data-hasil]'), ui.galat({ teks: r.message }));
        if (layar === 'buat') App.pasang(wadah('buat'), html`${kembali}${ui.judul('Buat Tagihan')}${ui.galat({ teks: r.message })}`);
      }
    });
    const rinci = A.pemuat({
      action: 'tagihanDetail',
      tampil: (d) => { if (d.tagihan.id === rinciId) gambarRinci(d); },
      gagal: (r) => App.pasang(wadah('rinci'), html`${kembali}${ui.judul('Rincian Tagihan')}${ui.galat({ teks: r.message })}`)
    });
    const muatData = () => data.buka('keuangan');
    const namaJenis = (id) => data.data?.namaJenis[id] || 'Tagihan';
    const petaSantri = () => Object.fromEntries((data.data?.santri || []).map((s) => [s.id, s]));
    const namaAsrama = (id) => (data.data?.asrama.find((x) => x.id === id) || {}).nama || '';
    const subSantri = (s) => [s.nis ? 'NIS ' + s.nis : '', namaAsrama(s.asramaId)].filter(Boolean).join(' · ');

    /* ================= Daftar dan jenis ================= */
    App.pasang(wadah('daftar'), html`
      <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
        <header><h1 class="text-2xl font-bold tracking-tight" tabindex="-1">Tagihan</h1>
          <p class="mt-1 text-teks-2">Tagihan santri, pembayaran, dan status pelunasan.</p>
          <a href="#/admin/pengaturan/pembayaran" class="tautan gap-1.5">${ui.ikon('landmark', 'size-4')}<span>Rekening &amp; Cara Bayar</span></a></header>
        <div class="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <a href="${ALAMAT}/buat/satuan" class="tombol tombol-garis max-sm:px-2 max-sm:text-sm">${ui.ikon('user-plus')}<span>Tagihan Satuan</span></a>
          <a href="${ALAMAT}/buat/massal" class="tombol tombol-utama max-sm:px-2 max-sm:text-sm">${ui.ikon('layers')}<span>Buat Tagihan Massal</span></a>
        </div>
      </div>
      <div class="mb-3 grid gap-2 empty:hidden" data-peringatan></div>
      <nav class="tab-bar" aria-label="Bagian tagihan"></nav>
      <div class="grid grid-cols-1 gap-3">
        <div class="grid grid-cols-1 gap-3" data-saringan>
          <div class="grid gap-3 sm:grid-cols-3" data-ringkas></div>
          <div class="bilah-alat">
            ${isianCari('', 'Cari santri, NIS, atau wali')}
            <select class="isian" data-pilih-saring="periode" aria-label="Periode"></select>
            <select class="isian" data-pilih-saring="jenis" aria-label="Jenis tagihan"></select>
            <select class="isian" data-pilih-saring="status" aria-label="Status tagihan">
              ${opsiAwal('Semua status', ['Belum Lunas', 'Sebagian', 'Lunas'].map((x) => [x, x]), '')}</select>
          </div>
        </div>
        <div class="grid grid-cols-1 gap-3" data-hasil>${ui.memuat(3)}</div>
      </div>`);
    const bagian = (n) => wadah('daftar').querySelector('[data-' + n + ']');

    function gambarPeringatan(d) {
      const isi = [];
      if (!F.adaCaraBayar(d.bayar)) {
        isi.push(html`<a href="#/admin/pengaturan/pembayaran" class="kartu kartu-tekan kartu-pengingat">
          <span class="min-w-0"><span class="block font-semibold">Rekening dan petunjuk bayar belum diisi</span>
            <span class="block text-sm text-teks-2">Pesan tagihan meminta wali menghubungi Admin. Ketuk untuk mengisi.</span></span>
          <span class="text-primary">${ui.ikon('chevron-right')}</span></a>`);
      }
      if (!d.wa.tagihan || !d.wa.pengingat) {
        const mati = !d.wa.tagihan && !d.wa.pengingat ? 'WhatsApp tagihan dan pengingat belum aktif.'
          : !d.wa.tagihan ? 'WhatsApp tagihan belum aktif.' : 'Pengingat tagihan belum aktif.';
        isi.push(html`<a href="#/admin/notifikasi" class="kartu kartu-tekan kartu-pengingat">
          <span class="min-w-0"><span class="block font-semibold">${mati}</span>
            <span class="block text-sm text-teks-2">Atur di Notifikasi WA.</span></span>
          <span class="text-primary">${ui.ikon('chevron-right')}</span></a>`);
      }
      App.pasang(bagian('peringatan'), isi);
    }

    function gambarPilihan(d) {
      const periode = [...new Set(d.tagihan.map((t) => t.periode))].sort().reverse();
      const jenis = [...new Set(d.tagihan.map((t) => t.jenisId))].map((id) => [id, namaJenis(id)]).sort((a, b) => a[1].localeCompare(b[1], 'id'));
      const isi = (n, label, daftar) => {
        if (saring[n] && !daftar.some(([v]) => v === saring[n])) saring[n] = '';
        const s = wadah('daftar').querySelector('[data-pilih-saring="' + n + '"]');
        App.pasang(s, opsiAwal(label, daftar, saring[n]));
      };
      isi('periode', 'Semua periode', periode.map((p) => [p, F.periode(p)]));
      isi('jenis', 'Semua jenis', jenis);
    }

    function gambarRingkas(daftar) {
      const total = daftar.reduce((n, t) => n + F.neto(t), 0);
      const dibayar = daftar.reduce((n, t) => n + t.dibayar, 0);
      const hitung = (s) => daftar.filter((t) => t.status === s).length;
      const persen = total ? Math.floor((dibayar * 1000) / total) / 10 : 0;
      App.pasang(bagian('ringkas'), html`
        <div class="angka-ringkas" data-total="tertagih"><p class="text-xs font-semibold">Total Tertagih</p>
          <p class="angka-uang">${F.rupiah(total)}</p><p class="text-xs text-teks-2">${daftar.length} tagihan · ${new Set(daftar.map((t) => t.santriId)).size} santri</p></div>
        <div class="angka-ringkas" data-total="terbayar"><p class="text-xs font-semibold">Total Terbayar</p>
          <p class="angka-uang">${F.rupiah(dibayar)}</p>
          <progress class="kemajuan" max="100" value="${persen}" aria-label="Persentase terbayar"></progress>
          <p class="text-xs text-teks-2">${A.angka(persen)}% · ${hitung('Lunas')} lunas</p></div>
        <div class="angka-ringkas" data-total="sisa"><p class="text-xs font-semibold">Sisa Tunggakan</p>
          <p class="angka-uang text-bahaya">${F.rupiah(total - dibayar)}</p>
          <p class="text-xs text-teks-2">${hitung('Belum Lunas')} belum lunas · ${hitung('Sebagian')} sebagian</p></div>`);
    }

    function gambarTagihan(d) {
      const santri = petaSantri();
      const dasar = d.tagihan.filter((t) => (!saring.periode || t.periode === saring.periode) && (!saring.jenis || t.jenisId === saring.jenis));
      gambarRingkas(dasar);
      const q = saring.q.trim().toLowerCase();
      // Belum lunas dengan jatuh tempo terlama di atas; yang lunas menyusul dari yang terbaru.
      const daftar = dasar.filter((t) => {
        const s = santri[t.santriId] || {};
        return (!saring.status || t.status === saring.status) && (!q || cocok([s.nama, s.nis, s.wali], q));
      }).sort((a, b) => (a.status === 'Lunas') - (b.status === 'Lunas')
        || (a.status === 'Lunas' ? b.jatuhTempo.localeCompare(a.jatuhTempo) : a.jatuhTempo.localeCompare(b.jatuhTempo))
        || String((santri[a.santriId] || {}).nama).localeCompare(String((santri[b.santriId] || {}).nama), 'id'));
      const hasil = bagian('hasil');
      if (!daftar.length) {
        App.pasang(hasil, ui.kosong(d.tagihan.length
          ? { ikon: 'search', judul: 'Tidak ada yang cocok', teks: 'Ubah pencarian atau saringan.' }
          : { ikon: 'receipt-text', judul: 'Belum ada tagihan', teks: 'Buat tagihan satuan atau massal.' }));
        return;
      }
      App.pasang(hasil, html`${daftarBerhalaman({
        label: 'Daftar tagihan', semua: daftar, halaman: saring.hal,
        aksi: (t) => html`<a href="${ALAMAT}/rinci/${t.id}" class="tombol ${t.status === 'Lunas' ? 'tombol-garis' : 'tombol-utama'} tombol-kecil"
          aria-label="${t.status === 'Lunas' ? 'Rincian' : 'Bayar'} ${namaJenis(t.jenisId)} ${(santri[t.santriId] || {}).nama}">${t.status === 'Lunas'
          ? html`${ui.ikon('eye', 'size-4')}<span>Rincian</span>` : html`${ui.ikon('banknote', 'size-4')}<span>Bayar</span>`}</a>`,
        kolom: [
          { judul: 'Santri', utama: true, isi: (t) => { const s = santri[t.santriId] || {}; return ui.identitas({ nama: s.nama, sub: subSantri(s), fotoId: s.fotoId }); } },
          { judul: 'Wali', isi: (t) => (santri[t.santriId] || {}).wali || '-' },
          { judul: 'Jenis', isi: (t) => html`${namaJenis(t.jenisId)}<span class="block text-teks-2">${F.periode(t.periode)}</span>` },
          { judul: 'Nominal', angka: true, isi: (t) => (t.potongan ? html`<s class="text-teks-2">${F.rupiah(t.nominal)}</s><span class="block text-xs text-primary">Potongan -${F.rupiah(t.potongan)}</span>` : F.rupiah(t.nominal)) },
          { judul: 'Total', angka: true, isi: (t) => html`<strong class="whitespace-nowrap">${F.rupiah(F.neto(t))}</strong>` },
          { judul: 'Jatuh Tempo', isi: (t) => { const x = F.tempo(t, d.hariIni); return html`<span class="${x.lewat ? 'text-bahaya' : ''}">${A.tanggal(t.jatuhTempo)}${x.lewat ? html`<span class="block text-xs">${x.teks}</span>` : ''}</span>`; } },
          { judul: 'Status', isi: (t) => F.badge(t, true) }]
      })}
      <p class="text-sm text-teks-2">Tagihan lunas dengan jatuh tempo lebih dari 400 hari lalu tidak ditampilkan.</p>`);
    }

    function gambarJenis(d) {
      const hasil = bagian('hasil');
      App.pasang(hasil, html`
        <button type="button" class="tombol tombol-utama justify-self-start" data-tambah-jenis>${ui.ikon('plus')}<span>Tambah Jenis</span></button>
        ${d.jenis.length ? daftarBerhalaman({
          label: 'Jenis tagihan', semua: d.jenis, halaman: saring.hal,
          aksi: (j) => html`<button type="button" class="tombol tombol-garis tombol-kecil" data-ubah-jenis="${j.id}" aria-label="Ubah ${j.nama}">${ui.ikon('pencil', 'size-4')}<span>Ubah</span></button>
            ${j.dipakai ? '' : html`<button type="button" class="tombol tombol-polos tombol-kecil" data-sembunyi-jenis="${j.id}" aria-label="Sembunyikan ${j.nama}">${ui.ikon('eye-off', 'size-4')}<span>Sembunyikan</span></button>`}`,
          kolom: [
            { judul: 'Nama', utama: true, isi: (j) => html`<strong>${j.nama}</strong>` },
            { judul: 'Nominal Baku', angka: true, isi: (j) => F.rupiah(j.nominal) },
            { judul: 'Periode', isi: (j) => PERIODE_JENIS[j.periode] || j.periode },
            { judul: 'Dipakai', isi: (j) => (j.dipakai ? j.dipakai + ' tagihan' : 'Belum dipakai') }]
        }) : ui.kosong({ ikon: 'layers', judul: 'Belum ada jenis tagihan', teks: 'Contoh: Syahriah bulanan atau uang kitab per semester.' })}
        <p class="text-sm text-teks-2">Jenis yang sudah dipakai tagihan tidak bisa disembunyikan.</p>`);
    }

    function gambarDaftar() {
      const jenis = layar === 'jenis';
      App.pasang(wadah('daftar').querySelector('.tab-bar'), [['', 'Daftar Tagihan', !jenis], ['/jenis', 'Jenis Tagihan', jenis]].map(([jalur, label, aktif]) => html`
        <a href="${ALAMAT + jalur}" class="tab" ${aktif ? App.mentah('aria-current="page"') : ''}>${label}</a>`));
      bagian('saringan').hidden = jenis;
      const d = data.data;
      if (!d) return;
      gambarPeringatan(d);
      gambarPilihan(d);
      if (jenis) gambarJenis(d);
      else gambarTagihan(d);
    }

    function dialogJenis(j) {
      formDialog({
        judul: j ? 'Ubah Jenis Tagihan' : 'Tambah Jenis Tagihan',
        isi: html`${ui.isian({ id: 'jenis-nama', nama: 'nama', label: 'Nama jenis', nilai: j ? j.nama : '', maks: 60, wajib: true, contoh: 'Syahriah' })}
          ${F.isianUang({ id: 'jenis-nominal', nama: 'nominal', label: 'Nominal baku', nilai: j ? j.nominal : '', wajib: true })}
          ${ui.isian({
            id: 'jenis-periode', nama: 'periode', label: 'Jenis periode', tipe: 'select', nilai: j ? j.periode : 'Bulanan', wajib: true,
            nonaktif: !!(j && j.dipakai), opsi: Object.entries(PERIODE_JENIS).map(([nilai, label]) => ({ nilai, label })),
            bantuan: j && j.dipakai ? 'Jenis periode tidak bisa diubah karena sudah ada tagihannya.' : 'Bulanan: dipilih per bulan. Sekali bayar: periode ditulis sendiri.'
          })}`,
        periksa: (n) => (!n.nama.trim() ? ['nama', 'Nama jenis tagihan wajib diisi.'] : periksaUang(n, 'nominal', 'Nominal baku')),
        kirim: (n, reqId) => App.api.tulis('jenisTagihanSimpan', { id: j ? j.id : undefined, nama: n.nama.trim(), nominal: F.bersihUang(n.nominal), periode: n.periode }, { reqId }),
        sukses: (r, n) => {
          ui.toast('Jenis tagihan tersimpan.');
          const baru = { id: r.data.id, nama: n.nama.trim(), nominal: Number(F.bersihUang(n.nominal)), periode: n.periode, dipakai: j ? j.dipakai : 0 };
          data.ubah((d) => ({
            ...d, namaJenis: { ...d.namaJenis, [baru.id]: baru.nama },
            jenis: [...d.jenis.filter((x) => x.id !== baru.id), baru].sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
          }));
        }
      });
    }

    function sembunyikanJenis(j) {
      ui.konfirmasi({
        judul: 'Sembunyikan jenis tagihan?', teks: j.nama + ' tidak bisa dipilih lagi untuk tagihan baru.', ya: 'Sembunyikan',
        lanjut: async () => {
          const r = await App.api.tulis('jenisTagihanSembunyikan', { id: j.id });
          if (!r.success) { ui.toast(r.message, 'gagal'); App.api.basi(); return data.ambilUlang(); }
          ui.toast('Jenis tagihan disembunyikan.');
          data.ubah((d) => ({ ...d, jenis: d.jenis.filter((x) => x.id !== j.id) }));
        }
      });
    }

    wadah('daftar').addEventListener('input', tunda((e) => {
      if (!e.target.matches('[data-cari]')) return;
      saring.q = e.target.value;
      saring.hal = 1;
      if (data.data) gambarTagihan(data.data);
    }));
    wadah('daftar').addEventListener('change', (e) => {
      const n = e.target.dataset.pilihSaring;
      if (!n) return;
      saring[n] = e.target.value;
      saring.hal = 1;
      if (data.data) gambarTagihan(data.data);
    });
    wadah('daftar').addEventListener('click', (e) => {
      const t = e.target.closest('button');
      const d = data.data;
      if (!t || !d) return;
      if (t.dataset.halamanKe) { saring.hal = Number(t.dataset.halamanKe); return gambarDaftar(); }
      if (t.hasAttribute('data-tambah-jenis')) return dialogJenis(null);
      const id = t.dataset.ubahJenis || t.dataset.sembunyiJenis;
      const j = id && d.jenis.find((x) => x.id === id);
      if (!j) return;
      if (t.dataset.ubahJenis) dialogJenis(j);
      else sembunyikanJenis(j);
    });

    /* ================= Buat tagihan ================= */
    let formBuat = false; // formulir sudah digambar; penyegaran data tidak menimpa isian

    function gambarBuat() {
      const d = data.data;
      const massal = buat === 'massal';
      const judul = massal ? 'Buat Tagihan Massal' : 'Tagihan Satuan';
      if (!d) { App.pasang(wadah('buat'), html`${kembali}${ui.judul(judul)}${ui.memuat(3)}`); return; }
      if (formBuat) return;
      const aktif = d.santri.filter((s) => s.aktif);
      if (!d.jenis.length || !aktif.length) {
        App.pasang(wadah('buat'), html`${kembali}${ui.judul(judul)}
          ${!d.jenis.length ? ui.kosong({ ikon: 'layers', judul: 'Belum ada jenis tagihan', teks: 'Tambahkan jenis tagihan lebih dulu.', aksi: html`<a href="${ALAMAT}/jenis" class="tombol tombol-utama">Buka Jenis Tagihan</a>` })
            : ui.kosong({ ikon: 'users', judul: 'Belum ada santri aktif', teks: 'Tambahkan santri di Data Induk.', aksi: html`<a href="#/admin/data-induk" class="tombol tombol-utama">Buka Data Induk</a>` })}`);
        return;
      }
      formBuat = true;
      const bulanIni = d.hariIni.slice(0, 7);
      const bulan = Array.from({ length: 19 }, (_, i) => new Date(Date.UTC(+bulanIni.slice(0, 4), +bulanIni.slice(5, 7) - 1 + 6 - i, 1)).toISOString().slice(0, 7));
      const terpilih = new Set(aktif.map((s) => s.id));
      const potongan = Object.create(null);
      const keterangan = Object.create(null);
      const pilih = { asrama: '', halaqah: '', q: '' };

      App.pasang(wadah('buat'), html`${kembali}${ui.judul(judul, massal ? 'Satu jenis tagihan untuk banyak santri sekaligus.' : 'Satu tagihan untuk satu santri.')}
        <form class="grid grid-cols-1 gap-4" novalidate data-form-buat="${buat}">
          <section class="kartu grid grid-cols-1 gap-4 sm:grid-cols-2">
            ${massal ? '' : html`<div class="sm:col-span-2"><label class="label-isian" for="buat-santri">Santri ${wajib}</label>
              <select id="buat-santri" name="santri" class="isian">${opsiAwal('Pilih santri', aktif.map((s) => [s.id, s.nama + (namaAsrama(s.asramaId) ? ' · ' + namaAsrama(s.asramaId) : '')]), '')}</select></div>`}
            <div><label class="label-isian" for="buat-jenis">Jenis tagihan ${wajib}</label>
              <select id="buat-jenis" name="jenisId" class="isian">${opsiAwal('Pilih jenis', d.jenis.map((j) => [j.id, j.nama]), '')}</select></div>
            <div data-periode></div>
            ${F.isianUang({ id: 'buat-nominal', nama: 'nominal', label: 'Nominal', wajib: true, bantuan: 'Terisi dari nominal baku; boleh diubah.' })}
            ${isianTanggal({ id: 'buat-tempo', nama: 'jatuhTempo', label: 'Jatuh tempo' })}
            ${massal ? '' : html`${F.isianUang({ id: 'buat-potongan', nama: 'potongan', label: 'Potongan (opsional)' })}
              ${ui.isian({ id: 'buat-keterangan', nama: 'keterangan', label: 'Keterangan potongan (opsional)', maks: 120, contoh: 'Beasiswa' })}`}
          </section>
          ${massal ? html`<fieldset class="kartu grid min-w-0 grid-cols-1 gap-3" data-kelompok="daftar">
            <legend class="sr-only">Santri yang ditagih</legend>
            <h2 class="judul-bagian">Santri yang Ditagih</h2>
            <div class="grid gap-3 sm:grid-cols-3">
              <select class="isian" data-filter="asrama" aria-label="Saring asrama">${opsiAwal('Semua asrama', d.asrama.map((x) => [x.id, x.nama]), '')}</select>
              <select class="isian" data-filter="halaqah" aria-label="Saring halaqah">${opsiAwal('Semua halaqah', d.halaqah.map((x) => [x.id, x.nama]), '')}</select>
              <label class="isian-cari !w-full">${ui.ikon('search')}<span class="sr-only">Cari nama santri</span>
                <input type="search" class="isian" data-filter="q" placeholder="Cari nama santri" autocomplete="off"></label>
            </div>
            <p class="text-sm text-teks-2">Yang ditagih hanya santri tercentang pada asrama dan halaqah terpilih. Pencarian hanya membantu menemukan.</p>
            <label class="centang-baris gap-3 font-semibold"><input type="checkbox" data-semua checked><span>Pilih semua yang tampil</span></label>
            <ul class="grid gap-2" data-daftar-santri></ul>
          </fieldset>` : ''}
          <div class="bilah-simpan">
            <p class="text-sm font-semibold" data-ringkas-buat></p>
            <div data-pesan></div>
            ${ui.tombol({ label: massal ? 'Periksa Tagihan' : 'Buat Tagihan', ikon: massal ? 'eye' : 'check', tipe: 'submit' })}
          </div>
        </form>`);

      const form = wadah('buat').querySelector('form');
      const isi = (n) => form.querySelector('[name="' + n + '"]');
      const jenisDipilih = () => data.data.jenis.find((j) => j.id === isi('jenisId').value);
      const periodeDipilih = () => (isi('periode') ? isi('periode').value.trim().replace(/\s+/g, ' ') : '');
      const kunciPeriode = (p) => p.toLowerCase().replace(/\s+/g, ' ').trim();

      function gambarPeriode() {
        const j = jenisDipilih();
        App.pasang(form.querySelector('[data-periode]'), j && j.periode === 'Sekali'
          ? html`<label class="label-isian" for="buat-periode">Periode ${wajib}</label>
              <input type="text" id="buat-periode" name="periode" class="isian" maxlength="40" placeholder="Semester Ganjil 2026/2027">`
          : html`<label class="label-isian" for="buat-periode">Periode ${wajib}</label>
              <select id="buat-periode" name="periode" class="isian">${A.opsi(bulan.map((b) => [b, A.namaBulan(b)]), bulanIni)}</select>`);
      }

      /** Santri yang sudah punya tagihan jenis dan periode ini. Server tetap memeriksa ulang. */
      const sudahPunya = () => {
        const j = isi('jenisId').value;
        const p = kunciPeriode(periodeDipilih());
        return new Set(j && p ? data.data.tagihan.filter((t) => t.jenisId === j && kunciPeriode(t.periode) === p).map((t) => t.santriId) : []);
      };
      const dalamFilter = () => aktif.filter((s) => (!pilih.asrama || s.asramaId === pilih.asrama) && (!pilih.halaqah || s.halaqahId === pilih.halaqah));
      const tampil = () => dalamFilter().filter((s) => !pilih.q || cocok([s.nama, s.nis], pilih.q));
      const akanDibuat = () => { const ada = sudahPunya(); return dalamFilter().filter((s) => terpilih.has(s.id) && !ada.has(s.id)); };
      const nominal = () => Number(F.bersihUang(isi('nominal').value));
      const total = (daftar) => daftar.reduce((n, s) => n + Math.max(0, nominal() - Number(F.bersihUang(potongan[s.id]))), 0);

      function ringkas() {
        const tempat = form.querySelector('[data-ringkas-buat]');
        if (massal) {
          const daftar = akanDibuat();
          tempat.textContent = 'Akan dibuat ' + daftar.length + ' tagihan' + (nominal() ? ', total ' + F.rupiah(total(daftar)) : '') + '.';
        } else {
          const s = isi('santri').value;
          const pot = Number(F.bersihUang(isi('potongan').value));
          tempat.textContent = s && sudahPunya().has(s) ? 'Santri ini sudah punya tagihan jenis dan periode tersebut.'
            : nominal() ? 'Total tagihan ' + F.rupiah(Math.max(0, nominal() - pot)) + '.' : '';
        }
      }

      function gambarSantri() {
        if (!massal) return;
        const ada = sudahPunya();
        const daftar = tampil();
        const bisa = daftar.filter((s) => !ada.has(s.id));
        const semua = form.querySelector('[data-semua]');
        semua.checked = bisa.length > 0 && bisa.every((s) => terpilih.has(s.id));
        semua.disabled = !bisa.length;
        App.pasang(form.querySelector('[data-daftar-santri]'), daftar.length ? daftar.map((s) => {
          const punya = ada.has(s.id);
          return html`<li class="baris-tagih" data-baris-santri="${s.id}">
            <label class="centang-baris"><input type="checkbox" data-pilih="${s.id}" ${!punya && terpilih.has(s.id) ? 'checked' : ''} ${punya ? 'disabled' : ''}><span class="sr-only">Tagih ${s.nama}</span></label>
            <span class="min-w-0">${ui.identitas({ nama: s.nama, sub: punya ? 'Sudah punya tagihan ini' : subSantri(s), fotoId: s.fotoId, ukuran: 32 })}</span>
            ${punya ? '' : html`<span class="baris-potongan">
              <span class="isian-uang"><span aria-hidden="true">Rp</span><input type="text" class="isian" inputmode="numeric" maxlength="13" data-uang data-potongan="${s.id}"
                value="${potongan[s.id] || ''}" placeholder="Potongan" aria-label="Potongan untuk ${s.nama}"></span>
              <input type="text" class="isian" maxlength="120" data-ket="${s.id}" value="${keterangan[s.id] || ''}" placeholder="Keterangan potongan"
                aria-label="Keterangan potongan ${s.nama}" ${potongan[s.id] ? '' : 'hidden'}></span>`}
          </li>`;
        }) : html`<li class="text-teks-2">Tidak ada santri pada saringan ini.</li>`);
      }

      const segar = () => { gambarSantri(); ringkas(); };
      gambarPeriode();
      segar();

      form.addEventListener('change', (e) => {
        const t = e.target;
        if (t.name === 'jenisId') {
          const j = jenisDipilih();
          isi('nominal').value = j ? Number(j.nominal).toLocaleString('id-ID') : '';
          ui.bersihkanGalat(form);
          gambarPeriode();
          segar();
        } else if (t.name === 'periode' || t.name === 'santri') segar();
        else if (t.dataset.filter === 'asrama' || t.dataset.filter === 'halaqah') { pilih[t.dataset.filter] = t.value; segar(); }
        else if (t.dataset.pilih) { if (t.checked) terpilih.add(t.dataset.pilih); else terpilih.delete(t.dataset.pilih); segar(); }
        else if (t.hasAttribute('data-semua')) {
          const ada = sudahPunya();
          tampil().filter((s) => !ada.has(s.id)).forEach((s) => { if (t.checked) terpilih.add(s.id); else terpilih.delete(s.id); });
          segar();
        }
      });
      form.addEventListener('input', (e) => {
        const t = e.target;
        if (t.dataset.filter === 'q') { pilih.q = t.value.trim().toLowerCase(); return segar(); }
        if (t.dataset.potongan) {
          potongan[t.dataset.potongan] = t.value;
          const ket = form.querySelector('[data-ket="' + t.dataset.potongan + '"]');
          ket.hidden = !t.value;
        }
        if (t.dataset.ket) keterangan[t.dataset.ket] = t.value;
        if (t.name === 'periode') segar();
        else ringkas();
      });
      // Enter pada isian pencarian tidak mengirim formulir.
      form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-filter="q"], [data-potongan], [data-ket]')) e.preventDefault(); });

      const periksaUmum = (n) => {
        if (!n.jenisId) return ['jenisId', 'Pilih jenis tagihan.'];
        if (!String(n.periode || '').trim()) return ['periode', 'Periode wajib diisi.'];
        return periksaUang(n, 'nominal', 'Nominal') || (!n.jatuhTempo ? ['jatuhTempo', 'Jatuh tempo wajib diisi.'] : null);
      };
      const muatan = (n, daftar) => ({
        jenisId: n.jenisId, periode: String(n.periode).trim(), jatuhTempo: n.jatuhTempo, nominal: F.bersihUang(n.nominal), daftar
      });
      const selesai = (r) => {
        const w = r.data.wa;
        const bagianPesan = [r.data.dibuat + ' tagihan dibuat.'];
        if (r.data.dilewati.length) bagianPesan.push(r.data.dilewati.length + ' dilewati karena sudah ada: ' + r.data.dilewati.slice(0, 3).join(', ') + (r.data.dilewati.length > 3 ? ', dan lainnya.' : '.'));
        if (w.antre) bagianPesan.push('WhatsApp ' + w.antre + ' tagihan masuk antrean.');
        if (w.nonaktif) bagianPesan.push('WhatsApp belum aktif untuk ' + w.nonaktif + ' tagihan.');
        if (w.tanpaNomor) bagianPesan.push(w.tanpaNomor + ' tagihan tanpa nomor wali.');
        ui.toast(bagianPesan.join(' '));
        formBuat = false;
        App.api.basi();
        data.ambilUlang();
        // Pengguna yang sudah pindah halaman tidak ditarik kembali.
        if (!form.isConnected || el.hidden) return;
        App.router.ke(r.data.ids.length === 1 && !massal ? ALAMAT + '/rinci/' + r.data.ids[0] : ALAMAT);
      };

      if (!massal) {
        pasangKirim({
          form,
          periksa: (n) => (!n.santri ? ['santri', 'Pilih santri.'] : periksaUmum(n)
            || (Number(F.bersihUang(n.potongan)) >= Number(F.bersihUang(n.nominal)) ? ['potongan', 'Potongan harus lebih kecil dari nominal.'] : null)),
          kirim: (n, reqId) => App.api.tulis('tagihanBuat', muatan(n, [{ santriId: n.santri, potongan: F.bersihUang(n.potongan), keterangan: (n.keterangan || '').trim() }]), { reqId }),
          sukses: selesai
        });
        return;
      }
      // Massal: diperiksa dulu dalam dialog, karena pesan ke banyak wali tidak bisa ditarik.
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        ui.bersihkanGalat(form);
        const n = ui.nilaiForm(form);
        const salah = periksaUmum(n);
        if (salah) return ui.galatIsian(form, salah[0], salah[1]);
        const daftar = akanDibuat();
        if (!daftar.length) return ui.galatIsian(form, 'daftar', 'Pilih minimal satu santri yang belum punya tagihan ini.');
        if (daftar.length > 500) return ui.galatIsian(form, 'daftar', 'Paling banyak 500 santri sekali buat.');
        const lebih = daftar.find((s) => Number(F.bersihUang(potongan[s.id])) >= nominal());
        if (lebih) return ui.galatIsian(form, 'daftar', 'Potongan ' + lebih.nama + ' harus lebih kecil dari nominal.');
        const j = jenisDipilih();
        const berpotongan = daftar.filter((s) => Number(F.bersihUang(potongan[s.id])) > 0).length;
        const kirimDaftar = daftar.map((s) => ({ santriId: s.id, potongan: F.bersihUang(potongan[s.id]), keterangan: Number(F.bersihUang(potongan[s.id])) ? (keterangan[s.id] || '').trim() : '' }));
        formDialog({
          judul: 'Buat ' + daftar.length + ' Tagihan?', simpan: 'Buat Tagihan',
          isi: html`${ui.rincian([['Jenis', j.nama], ['Periode', F.periode(n.periode.trim())], ['Jatuh tempo', A.tanggal(n.jatuhTempo)],
            ['Jumlah santri', daftar.length + (berpotongan ? ' (' + berpotongan + ' dengan potongan)' : '')], ['Total tagihan', F.rupiah(total(daftar))]])}
            <p class="text-sm text-teks-2">${data.data.wa.tagihan ? 'Pesan WhatsApp ke wali masuk antrean dan dikirim bertahap pukul 07.00–20.00.' : 'WhatsApp tagihan belum aktif; pesan akan tercatat Gagal.'}</p>`,
          kirim: (_, reqId) => App.api.tulis('tagihanBuat', muatan(n, kirimDaftar), { reqId }),
          sukses: selesai
        });
      });
    }

    /* ================= Rincian dan pembayaran ================= */
    const LABEL_PESAN = {
      baru: () => 'Penerbitan Tagihan',
      sebelum: (p) => (p.selisih === undefined ? 'Pengingat sebelum jatuh tempo' : 'Pengingat H' + p.selisih),
      hari: () => 'Hari Jatuh Tempo',
      sesudah: (p) => (p.selisih === undefined ? 'Pengingat sesudah jatuh tempo' : 'Pengingat H+' + p.selisih),
      lunas: () => 'Konfirmasi Lunas'
    };
    const mati = { warna: 'abu', ikon: 'circle-minus' };
    const TANDA_PESAN = {
      Terjadwal: { warna: 'ungu', ikon: 'clock' }, Terlewat: mati, Dimatikan: mati,
      'Tidak Perlu': { warna: 'abu', ikon: 'check' }, 'Tidak Ada': mati, 'Menunggu Lunas': { warna: 'abu', ikon: 'hourglass' }
    };
    /** Terkirim, Antre, dan Gagal memakai tanda bawaan. */
    const tandaPesan = (status) => ui.badge(status, TANDA_PESAN[status]?.warna, TANDA_PESAN[status]?.ikon);
    let kunciBayar = ''; // formulir bayar hanya digambar ulang bila sisanya berubah
    let buktiBaru = null;

    /** Terapkan balasan server ke rincian yang tampil, lalu ambil ulang. */
    function perbaruiRinci(fungsi) {
      rinci.ubah((d) => {
        const baru = fungsi({ ...d, tagihan: { ...d.tagihan }, pembayaran: [...d.pembayaran] });
        const t = baru.tagihan;
        t.dibayar = baru.pembayaran.reduce((n, p) => n + p.jumlah, 0);
        t.kali = baru.pembayaran.length;
        return baru;
      });
      data.ambilUlang();
    }
    /** Balasan ditolak karena data berubah di tempat lain: ambil ulang. */
    const bilaBasi = (r) => {
      if (['SUDAH_LUNAS', 'TIDAK_ADA', 'DIPAKAI'].includes(r.code)) { App.api.basi(); rinci.ambilUlang(); }
      return r;
    };

    async function unggahBukti(id, hasil, alasan, reqId) {
      const r = await App.api.tulis('pembayaranBukti', { id, foto: hasil.foto, alasan }, { reqId });
      if (r.success) App.foto.simpan(r.data.buktiId, { url: hasil.url, urlKecil: hasil.url });
      return r;
    }

    /** Pemilih gambar bukti dengan pratinjau. */
    function pasangBukti(form, simpan) {
      form.querySelector('[data-berkas-bukti]').addEventListener('change', async (e) => {
        const berkas = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!berkas) return;
        try {
          const hasil = await K.kompresFoto(berkas);
          if (!form.isConnected) return;
          simpan(hasil);
          ui.bersihkanGalat(form);
          App.pasang(form.querySelector('[data-pratinjau]'), html`<img src="${hasil.url}" alt="Pratinjau bukti bayar" class="gambar-bukti">
            <button type="button" class="tombol tombol-polos tombol-kecil justify-self-start" data-buang-bukti>${ui.ikon('trash-2', 'size-4')}<span>Buang Gambar</span></button>`);
        } catch (galat) { ui.toast(galat.message, 'gagal'); }
      });
      form.addEventListener('click', (e) => {
        if (!e.target.closest('[data-buang-bukti]')) return;
        simpan(null);
        form.querySelector('[data-pratinjau]').textContent = '';
      });
    }
    const pemilihBukti = (label) => html`<div class="grid grid-cols-1 gap-2">
      <span class="label-isian !mb-0">Bukti bayar</span>
      <div class="grid gap-2 empty:hidden" data-pratinjau></div>
      <label class="tombol tombol-garis tombol-berkas justify-self-start">${ui.ikon('upload')}<span>${label}</span>
        <input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp" data-berkas-bukti aria-label="${label}"></label>
      <p class="text-sm text-teks-2">Gambar JPG, PNG, atau WebP; diperkecil otomatis.</p></div>`;

    const isianBayar = (awalan, p, hariIni) => html`
      ${isianTanggal({ id: awalan + '-tanggal', nama: 'tanggal', label: 'Tanggal bayar', nilai: p.tanggal || hariIni, maks: hariIni })}
      ${F.isianUang({ id: awalan + '-jumlah', nama: 'jumlah', label: 'Jumlah bayar', nilai: p.jumlah || '', wajib: true })}`;
    const isianCara = (p) => html`<div data-kelompok="cara"><span class="label-isian">Cara bayar ${wajib}</span>
      <div class="pilih-satu kolom-2" role="radiogroup" aria-label="Cara bayar">${F.CARA.map((c) => html`
        <label><input type="radio" class="sr-only" name="cara" value="${c}" ${p.cara === c ? 'checked' : ''}><span>${c}</span></label>`)}</div></div>`;
    const isianCatatan = (awalan, p) => ui.isian({ id: awalan + '-catatan', nama: 'catatan', label: 'Catatan (opsional)', tipe: 'textarea', nilai: p.catatan || '', maks: 200, contoh: 'Nomor referensi atau nama penyetor' });
    const periksaBayar = (n, maks) => (!n.tanggal ? ['tanggal', 'Tanggal bayar wajib diisi.']
      : periksaUang(n, 'jumlah', 'Jumlah bayar')
        || (Number(F.bersihUang(n.jumlah)) > maks ? ['jumlah', 'Jumlah melebihi sisa tagihan ' + F.rupiah(maks) + '.'] : null)
        || (typeof n.cara !== 'string' ? ['cara', 'Pilih cara bayar.'] : null));
    const muatanBayar = (n) => ({ tanggal: n.tanggal, jumlah: F.bersihUang(n.jumlah), cara: n.cara, catatan: (n.catatan || '').trim() });

    function formBayar(d, tempat) {
      const sisa = F.sisa(d.tagihan);
      const kunci = d.tagihan.id + ':' + sisa;
      if (kunci === kunciBayar && tempat.childElementCount) return;
      kunciBayar = kunci;
      buktiBaru = null;
      if (!sisa) {
        App.pasang(tempat, html`<section class="kartu grid justify-items-center gap-2 text-center" data-sudah-lunas>
          <span class="ikon-kartu">${ui.ikon('circle-check', 'size-6')}</span><h2 class="judul-bagian">Tagihan Lunas</h2>
          <p class="text-sm text-teks-2">Pengingat sudah berhenti. Pembayaran masih bisa dikoreksi di riwayat.</p></section>`);
        return;
      }
      App.pasang(tempat, html`<section class="kartu grid grid-cols-1 gap-3">
        <h2 class="judul-bagian">Catat Pembayaran Baru</h2>
        <form class="grid grid-cols-1 gap-3" novalidate data-form-bayar>
          ${isianBayar('bayar', {}, d.hariIni)}
          <button type="button" class="tombol tombol-polos tombol-kecil -mt-2 justify-self-start" data-lunasi="${sisa}">Bayar Sisa Pelunasan (${F.rupiah(sisa)})</button>
          ${isianCara({})}
          ${pemilihBukti('Pilih Gambar Bukti')}
          ${isianCatatan('bayar', {})}
          <div data-pesan></div>
          ${ui.tombol({ label: 'Simpan Pembayaran', ikon: 'check', tipe: 'submit' })}
        </form></section>`);
      const form = tempat.querySelector('form');
      pasangBukti(form, (h) => { buktiBaru = h; });
      form.querySelector('[data-lunasi]').addEventListener('click', (e) => {
        const isi = form.querySelector('[name="jumlah"]');
        isi.value = String(e.currentTarget.dataset.lunasi);
        isi.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const id = d.tagihan.id;
      pasangKirim({
        form,
        periksa: (n) => periksaBayar(n, sisa),
        kirim: async (n, reqId) => bilaBasi(await App.api.tulis('pembayaranSimpan', { tagihanId: id, ...muatanBayar(n) }, { reqId })),
        sukses: async (r, n) => {
          const bukti = buktiBaru;
          buktiBaru = null;
          kunciBayar = '';
          ui.toast('Pembayaran tersimpan.' + (r.data.status === 'Lunas' ? ' Tagihan lunas.' : ' Sisa ' + F.rupiah(r.data.sisa) + '.') + teksWa(r.data.wa));
          App.api.basi();
          if (rinciId !== id) return data.ambilUlang();
          const m = muatanBayar(n);
          perbaruiRinci((v) => {
            v.tagihan.status = r.data.status;
            v.pembayaran = [{ ...m, id: r.data.id, jumlah: Number(m.jumlah), buktiId: '', penulis: App.sesi.ambil().nama, dibuat: A.sekarangIso(), diubah: '' }, ...v.pembayaran]
              .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
            return v;
          });
          if (!bukti) return;
          const unggah = await unggahBukti(r.data.id, bukti, undefined, App.api.idUnik());
          if (!unggah.success) return ui.toast('Pembayaran tersimpan, tetapi bukti belum terunggah. ' + unggah.message + ' Unggah lagi dari riwayat.', 'gagal');
          ui.toast('Bukti bayar tersimpan.');
          App.api.basi();
          if (rinciId !== id) return;
          perbaruiRinci((v) => { v.pembayaran = v.pembayaran.map((p) => (p.id === r.data.id ? { ...p, buktiId: unggah.data.buktiId } : p)); return v; });
        }
      });
    }

    function dialogBukti(d, p) {
      let hasil = null;
      const dialog = formDialog({
        judul: p.buktiId ? 'Ganti Bukti Bayar' : 'Unggah Bukti Bayar', simpan: 'Unggah', ikon: 'upload',
        isi: html`<p class="text-sm text-teks-2">${F.rupiah(p.jumlah)} · ${A.tanggal(p.tanggal)} · ${p.cara}</p>
          <input type="hidden" name="pilihanKe" value="0">
          <div data-kelompok="foto">${pemilihBukti('Pilih Gambar Bukti')}</div>
          ${p.buktiId ? A.isianAlasan('bukti') : ''}`,
        periksa: (n) => (!hasil ? ['foto', 'Pilih gambar bukti.'] : p.buktiId ? A.periksaAlasan(n) : null),
        kirim: async (n, reqId) => bilaBasi(await unggahBukti(p.id, hasil, n.alasan, reqId)),
        sukses: (r) => {
          ui.toast('Bukti bayar tersimpan.');
          App.api.basi();
          if (rinciId === d.tagihan.id) perbaruiRinci((v) => { v.pembayaran = v.pembayaran.map((x) => (x.id === p.id ? { ...x, buktiId: r.data.buktiId } : x)); return v; });
        }
      });
      const form = dialog.querySelector('form');
      pasangBukti(form, (h) => {
        hasil = h;
        // Gambar lain berarti permintaan lain, bukan kiriman ulang yang sama.
        form.elements.pilihanKe.value = String(Number(form.elements.pilihanKe.value) + 1);
      });
    }

    function dialogKoreksi(d, p) {
      const maks = F.sisa(d.tagihan) + p.jumlah;
      formDialog({
        judul: 'Koreksi Pembayaran', simpan: 'Simpan Koreksi',
        isi: html`<div class="tercatat">${ui.ikon('history')}<span><small>Data tercatat saat ini</small>${F.rupiah(p.jumlah)} · ${A.tanggal(p.tanggal)} · ${p.cara}</span></div>
          ${isianBayar('koreksi', p, d.hariIni)}${isianCara(p)}${isianCatatan('koreksi', p)}${A.isianAlasan('koreksi')}`,
        periksa: (n) => periksaBayar(n, maks) || A.periksaAlasan(n),
        kirim: async (n, reqId) => bilaBasi(await App.api.tulis('pembayaranSimpan', { id: p.id, ...muatanBayar(n), alasan: n.alasan }, { reqId })),
        sukses: (r, n) => {
          ui.toast('Koreksi tersimpan.' + teksWa(r.data.wa));
          App.api.basi();
          const m = muatanBayar(n);
          if (rinciId === d.tagihan.id) perbaruiRinci((v) => {
            v.tagihan.status = r.data.status;
            v.pembayaran = v.pembayaran.map((x) => (x.id === p.id ? { ...x, ...m, jumlah: Number(m.jumlah), diubah: A.sekarangIso() } : x)).sort((a, b) => b.tanggal.localeCompare(a.tanggal));
            return v;
          });
        }
      });
    }

    function dialogBatal(d, p) {
      formDialog({
        judul: 'Batalkan Pembayaran', simpan: 'Batalkan Bayar', ikon: '',
        isi: html`<p class="text-teks-2">Pembayaran ${F.rupiah(p.jumlah)} tanggal ${A.tanggal(p.tanggal)} dibatalkan dan status tagihan dihitung ulang.</p>
          ${A.isianAlasan('batal')}`,
        periksa: A.periksaAlasan,
        kirim: async (n, reqId) => bilaBasi(await App.api.tulis('pembayaranBatal', { id: p.id, alasan: n.alasan }, { reqId })),
        sukses: (r) => {
          ui.toast('Pembayaran dibatalkan.' + teksWa(r.data.wa));
          App.api.basi();
          if (rinciId === d.tagihan.id) perbaruiRinci((v) => {
            v.tagihan.status = r.data.status;
            v.pembayaran = v.pembayaran.filter((x) => x.id !== p.id);
            return v;
          });
        }
      });
    }

    function dialogUbah(d) {
      const t = d.tagihan;
      formDialog({
        judul: 'Ubah Tagihan', simpan: 'Simpan Perubahan',
        isi: html`<div class="tercatat">${ui.ikon('history')}<span><small>Data tercatat saat ini</small>${F.rupiah(t.nominal)} · potongan ${F.rupiah(t.potongan)} · jatuh tempo ${A.tanggal(t.jatuhTempo)}</span></div>
          ${F.isianUang({ id: 'ubah-nominal', nama: 'nominal', label: 'Nominal', nilai: t.nominal, wajib: true })}
          ${F.isianUang({ id: 'ubah-potongan', nama: 'potongan', label: 'Potongan', nilai: t.potongan || '' })}
          ${ui.isian({ id: 'ubah-keterangan', nama: 'keterangan', label: 'Keterangan potongan', nilai: t.keterangan, maks: 120 })}
          ${isianTanggal({ id: 'ubah-tempo', nama: 'jatuhTempo', label: 'Jatuh tempo', nilai: t.jatuhTempo })}
          <p class="text-sm text-teks-2">Santri, jenis, dan periode tidak bisa diubah. Bila salah, sembunyikan lalu buat tagihan baru.</p>
          ${A.isianAlasan('ubah')}`,
        periksa: (n) => {
          const nominal = Number(F.bersihUang(n.nominal));
          const potongan = Number(F.bersihUang(n.potongan));
          return periksaUang(n, 'nominal', 'Nominal') || (potongan >= nominal ? ['potongan', 'Potongan harus lebih kecil dari nominal.'] : null)
            || (nominal - potongan < t.dibayar ? ['nominal', 'Total tidak boleh di bawah yang sudah dibayar (' + F.rupiah(t.dibayar) + ').'] : null)
            || (!n.jatuhTempo ? ['jatuhTempo', 'Jatuh tempo wajib diisi.'] : null) || A.periksaAlasan(n);
        },
        kirim: async (n, reqId) => bilaBasi(await App.api.tulis('tagihanUbah', {
          id: t.id, nominal: F.bersihUang(n.nominal), potongan: F.bersihUang(n.potongan), keterangan: n.keterangan.trim(), jatuhTempo: n.jatuhTempo, alasan: n.alasan
        }, { reqId })),
        sukses: (r, n) => {
          ui.toast('Tagihan diperbarui.' + teksWa(r.data.wa));
          App.api.basi();
          if (rinciId === t.id) perbaruiRinci((v) => {
            Object.assign(v.tagihan, { nominal: Number(F.bersihUang(n.nominal)), potongan: Number(F.bersihUang(n.potongan)), keterangan: n.keterangan.trim(), jatuhTempo: n.jatuhTempo, status: r.data.status });
            return v;
          });
        }
      });
    }

    function dialogSembunyi(d) {
      const t = d.tagihan;
      formDialog({
        judul: 'Sembunyikan Tagihan', simpan: 'Sembunyikan', ikon: '',
        isi: html`<p class="text-teks-2">Tagihan ${d.jenis} ${F.periode(t.periode)} untuk ${d.santri.nama} tidak lagi tampil di portal wali. Pesan WhatsApp yang belum terkirim dibatalkan.</p>
          ${A.isianAlasan('sembunyi')}`,
        periksa: A.periksaAlasan,
        kirim: async (n, reqId) => bilaBasi(await App.api.tulis('tagihanSembunyikan', { id: t.id, alasan: n.alasan }, { reqId })),
        sukses: () => {
          ui.toast('Tagihan disembunyikan.');
          App.api.basi();
          data.ubah((v) => ({ ...v, tagihan: v.tagihan.filter((x) => x.id !== t.id) }));
          if (rinciId === t.id && !el.hidden) App.router.ke(ALAMAT);
        }
      });
    }

    function kerangkaRinci() {
      App.pasang(wadah('rinci'), html`${kembali}
        <header class="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h1 class="text-2xl font-bold tracking-tight" tabindex="-1">Rincian Tagihan</h1><span data-status-tagihan></span></header>
        <div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          <div class="grid min-w-0 grid-cols-1 gap-4 max-lg:contents">
            <div class="grid min-w-0 grid-cols-1 gap-4 max-lg:order-1" data-info>${ui.memuat(2)}</div>
            <div class="grid min-w-0 grid-cols-1 gap-4 empty:hidden max-lg:order-3" data-pesan-wa></div>
            <div class="grid min-w-0 grid-cols-1 gap-4 empty:hidden max-lg:order-4" data-riwayat></div>
          </div>
          <div class="min-w-0 empty:hidden max-lg:order-2" data-tempat-bayar></div>
        </div>`);
      kunciBayar = '';
    }

    function gambarRinci(d) {
      const t = d.tagihan;
      const w = wadah('rinci');
      const tempo = F.tempo(t, d.hariIni);
      App.pasang(w.querySelector('[data-status-tagihan]'), F.badge(t, true));
      App.pasang(w.querySelector('[data-info]'), html`
        <section class="kartu grid gap-3" data-santri>
          ${ui.identitas({ nama: d.santri.nama, sub: [d.santri.nis ? 'NIS ' + d.santri.nis : '', d.santri.halaqah ? 'Halaqah ' + d.santri.halaqah : '', d.santri.asrama].filter(Boolean).join(' · '), fotoId: d.santri.fotoId, ukuran: 72 })}
          <div class="grid gap-1 rounded-xl bg-soft p-3">
            <p class="text-xs font-semibold text-teks-2">Wali santri</p>
            ${d.wali.length ? d.wali.map((x) => html`<p class="wrap-anywhere"><strong>${x.nama}</strong>${x.hubungan ? ' (' + x.hubungan + ')' : ''} · <span class="tabular-nums">${x.noWa || 'tanpa nomor'}</span></p>`)
              : html`<p>Belum ada data wali.</p>`}
            <p class="text-xs text-teks-2">Nomor WhatsApp wali hanya terlihat oleh Admin.</p>
          </div>
        </section>
        <section class="kartu grid gap-3" data-biaya>
          <div><h2 class="judul-bagian wrap-anywhere">${d.jenis}</h2>
            <p class="text-sm text-teks-2">Periode: ${F.periode(t.periode)}</p></div>
          <p class="flex flex-wrap items-center gap-2 ${tempo.lewat ? 'text-bahaya' : ''}">${ui.ikon('calendar-clock')}<span>Jatuh tempo <strong>${A.tanggal(t.jatuhTempo)}</strong></span>
            ${tempo.teks ? ui.badge(tempo.teks, tempo.lewat ? 'merah' : 'abu') : ''}</p>
          <dl class="rincian-uang">
            <div><dt>Nominal</dt><dd>${F.rupiah(t.nominal)}</dd></div>
            <div><dt>Potongan${t.keterangan ? html`<small>${t.keterangan}</small>` : ''}</dt><dd>${t.potongan ? '-' + F.rupiah(t.potongan) : 'Rp0'}</dd></div>
            <div><dt>Total tertagih</dt><dd>${F.rupiah(F.neto(t))}</dd></div>
            <div><dt>Sudah dibayar</dt><dd>${F.rupiah(t.dibayar)}</dd></div>
            <div class="total"><dt>Sisa harus dibayar</dt><dd data-sisa>${F.rupiah(F.sisa(t))}</dd></div>
          </dl>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="tombol tombol-garis tombol-kecil" data-ubah-tagihan>${ui.ikon('pencil', 'size-4')}<span>Ubah Tagihan</span></button>
            ${t.kali ? '' : html`<button type="button" class="tombol tombol-polos tombol-kecil" data-sembunyi-tagihan>${ui.ikon('eye-off', 'size-4')}<span>Sembunyikan</span></button>`}
          </div>
          ${t.kali ? html`<p class="text-sm text-teks-2">Tagihan yang sudah punya pembayaran tidak bisa disembunyikan.</p>` : ''}
        </section>`);
      App.pasang(w.querySelector('[data-pesan-wa]'), html`<section class="kartu grid gap-3" data-jadwal>
        <h2 class="judul-bagian">Jadwal dan Status Pesan WhatsApp</h2>
        <ol class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">${d.pesan.map((p) => html`<li class="grid content-start gap-1 rounded-xl border border-garis p-3" data-pesan-jenis="${p.jenis}">
          <p class="font-semibold">${LABEL_PESAN[p.jenis](p)}</p>
          <p class="text-sm text-teks-2">${p.tanggal ? A.tanggal(p.tanggal) : '-'}</p>
          ${tandaPesan(p.status)}
          ${p.keterangan ? html`<p class="text-xs text-teks-2">${p.keterangan}</p>` : ''}</li>`)}</ol>
        <p class="text-sm text-teks-2">Pengingat berhenti otomatis begitu tagihan lunas.</p>
        ${d.pesan.some((p) => p.status === 'Gagal') ? html`<a href="#/admin/notifikasi" class="tautan gap-1.5 justify-self-start text-sm">${ui.ikon('refresh-cw', 'size-4')}<span>Kirim ulang pesan Gagal di Notifikasi WA</span></a>` : ''}
      </section>`);
      App.pasang(w.querySelector('[data-riwayat]'), html`<section class="kartu grid gap-3">
        <div class="flex flex-wrap items-center justify-between gap-2"><h2 class="judul-bagian">Riwayat Pembayaran</h2>
          <span class="text-sm font-semibold">Total masuk ${F.rupiah(t.dibayar)}</span></div>
        ${d.pembayaran.length ? html`<ul class="grid gap-3">${d.pembayaran.map((p) => {
          const sebut = F.rupiah(p.jumlah) + ' tanggal ' + A.tanggal(p.tanggal);
          return html`<li class="grid gap-2 rounded-xl border border-garis p-3" data-bayar-id="${p.id}">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <p><strong class="block text-lg tabular-nums">${F.rupiah(p.jumlah)}</strong><span class="text-sm text-teks-2">${A.tanggal(p.tanggal)} · ${p.cara}</span></p>
              ${p.buktiId ? ui.badge('Ada bukti', 'hijau', 'image') : ui.badge('Tanpa bukti', 'kuning', 'circle-alert')}
            </div>
            ${p.catatan ? html`<p class="kutipan">${p.catatan}</p>` : ''}
            <p class="text-xs text-teks-2">Dicatat ${p.penulis}${p.diubah && p.diubah !== p.dibuat ? ' · pernah diubah' : ''}</p>
            <div class="flex flex-wrap gap-2">
              ${p.buktiId ? html`<button type="button" class="tombol tombol-garis tombol-kecil" data-lihat-bukti="${p.id}" aria-label="Lihat bukti ${sebut}">${ui.ikon('eye', 'size-4')}<span>Lihat Bukti</span></button>` : ''}
              <button type="button" class="tombol tombol-garis tombol-kecil" data-unggah-bukti="${p.id}" aria-label="${p.buktiId ? 'Ganti' : 'Unggah'} bukti ${sebut}">${ui.ikon('upload', 'size-4')}<span>${p.buktiId ? 'Ganti Bukti' : 'Unggah Bukti'}</span></button>
              <button type="button" class="tombol tombol-garis tombol-kecil" data-koreksi-bayar="${p.id}" aria-label="Koreksi pembayaran ${sebut}">${ui.ikon('pencil', 'size-4')}<span>Koreksi</span></button>
              <button type="button" class="tombol tombol-polos tombol-kecil" data-batal-bayar="${p.id}" aria-label="Batalkan pembayaran ${sebut}">${ui.ikon('x', 'size-4')}<span>Batalkan</span></button>
            </div></li>`;
        })}</ul>` : html`<p class="text-teks-2">Belum ada pembayaran.</p>`}
      </section>`);
      formBayar(d, w.querySelector('[data-tempat-bayar]'));
    }

    wadah('rinci').addEventListener('click', (e) => {
      const t = e.target.closest('button');
      const d = rinci.data;
      if (!t || !d || d.tagihan.id !== rinciId) return;
      if (t.hasAttribute('data-ubah-tagihan')) return dialogUbah(d);
      if (t.hasAttribute('data-sembunyi-tagihan')) return dialogSembunyi(d);
      const id = t.dataset.lihatBukti || t.dataset.unggahBukti || t.dataset.koreksiBayar || t.dataset.batalBayar;
      const p = id && d.pembayaran.find((x) => x.id === id);
      if (!p) return;
      if (t.dataset.lihatBukti) F.lihatBukti(p.buktiId, F.rupiah(p.jumlah) + ' · ' + A.tanggal(p.tanggal));
      else if (t.dataset.unggahBukti) dialogBukti(d, p);
      else if (t.dataset.koreksiBayar) dialogKoreksi(d, p);
      else dialogBatal(d, p);
    });

    return {
      tampil(sisa = []) {
        const [bagianKe = '', arg = ''] = sisa;
        const baru = bagianKe === 'rinci' && arg ? 'rinci' : bagianKe === 'buat' ? 'buat' : bagianKe === 'jenis' ? 'jenis' : 'daftar';
        if (baru !== layar) saring.hal = 1;
        layar = baru;
        ['daftar', 'buat', 'rinci'].forEach((n) => { wadah(n).hidden = n !== (layar === 'jenis' ? 'daftar' : layar); });
        if (layar === 'buat') {
          const jenisBuat = arg === 'massal' ? 'massal' : 'satuan';
          if (jenisBuat !== buat || !formBuat) { buat = jenisBuat; formBuat = false; gambarBuat(); }
        } else formBuat = false;
        if (layar === 'rinci') {
          if (rinciId !== arg || !wadah('rinci').querySelector('[data-info]')) { rinciId = arg; kerangkaRinci(); }
          rinci.buka('tagihanDetail:' + arg, { id: arg });
        } else gambarDaftar();
        muatData();
      }
    };
  };
})();
