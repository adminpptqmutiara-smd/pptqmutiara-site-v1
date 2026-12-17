/* Pelanggaran santri: daftar dan pencatatan oleh Musyrif; yang berat diputuskan Mudir. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const K = App.kesantrian;

  const PERIODE = [[90, '90 hari terakhir'], [183, '6 bulan terakhir'], [366, '1 tahun terakhir']];
  const PER_MUAT = 15;

  App.halamanPelanggaran = (el) => {
    App.pasang(el, html`${ui.judul('Pelanggaran')}
      <div class="grid gap-4">
        <div data-muat>${ui.memuat(3)}</div>
        <div class="grid gap-4" data-daftar hidden>
          ${ui.peringatan('biru', 'Catat sebagai bahan pembinaan, tanpa poin. Ringan dan Sedang langsung tampil di portal wali; Berat menunggu keputusan Mudir.', 'info')}
          <button type="button" class="tombol tombol-utama sm:justify-self-start" data-baru hidden>${ui.ikon('plus')}<span>Catat Pelanggaran Baru</span></button>
          <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Tingkat pelanggaran" data-tingkat></div>
          <div class="grid gap-2 sm:grid-cols-2 sm:max-w-md">
            <select class="isian" data-saring="santri" aria-label="Santri"></select>
            <select class="isian" data-saring="hari" aria-label="Periode">${A.opsi(PERIODE, 90)}</select>
          </div>
          <div class="grid gap-3" data-hasil></div>
          <a class="tombol tombol-garis justify-self-start" href="#/musyrif/laporan/pelanggaran">${ui.ikon('chart-column')}<span>Grafik dan Unduhan</span></a>
        </div>
      </div>`);
    const bagian = (n) => el.querySelector('[data-' + n + ']');
    const saring = { tingkat: '', santri: '', hari: 90, tampil: PER_MUAT };
    let baru = null; // permintaan membuka isian baru, menunggu data

    const pemuat = A.pemuat({
      action: 'pelanggaranData', tampil: gambar,
      gagal: (r) => {
        bagian('daftar').hidden = true;
        bagian('muat').hidden = false;
        App.pasang(bagian('muat'), ui.galat({ teks: r.message }));
      }
    });

    function muat() {
      const bawaan = saring.hari === 90;
      const kunci = 'pelanggaran' + (bawaan ? '' : ':' + saring.hari);
      if (kunci !== pemuat.kunci) {
        bagian('muat').hidden = false;
        bagian('daftar').hidden = true;
        App.pasang(bagian('muat'), ui.memuat(3));
      }
      const sampai = A.hariIni();
      pemuat.buka(kunci, bawaan ? {} : { dari: A.geserHari(sampai, -saring.hari), sampai });
    }

    const taruh = (entri) => (d) => ({ ...d, baris: A.taruh(d.baris, entri) });
    /** Santri yang boleh dipilih: binaan sendiri, ditambah diri sendiri yang tampil terkunci. */
    const pilihanSantri = (d) => d.santri.filter((s) => s.milik || s.id === d.diri);
    const bisaCatat = (d) => d.bisaCatat && d.santri.some((s) => s.milik && s.id !== d.diri);

    function tambah(santriId) {
      const d = pemuat.data;
      K.dialogPelanggaran({
        santri: pilihanSantri(d), jenis: d.jenis, diri: d.diri,
        santriId: santriId || (d.santri.some((s) => s.milik && s.id === saring.santri) ? saring.santri : ''),
        sukses: (entri) => pemuat.ubah(taruh(entri)),
        basi: () => pemuat.ubah((v) => v)
      });
    }

    function ubah(id) {
      const d = pemuat.data;
      const baris = d.baris.find((p) => p.id === id);
      if (!baris) return;
      K.dialogPelanggaran({
        baris, santri: pilihanSantri(d), jenis: d.jenis, diri: d.diri,
        sukses: (entri) => pemuat.ubah(taruh(entri)),
        basi: () => pemuat.ubah((v) => v)
      });
    }

    function gambarDaftar(d) {
      bagian('baru').hidden = !bisaCatat(d);
      const nama = new Map(d.santri.map((s) => [s.id, s.nama]));
      d.baris.forEach((p) => { if (!nama.has(p.santriId)) nama.set(p.santriId, p.santri); });
      if (!nama.has(saring.santri)) saring.santri = '';
      App.pasang(el.querySelector('[data-saring="santri"]'), html`<option value="">Semua santri</option>${A.opsi(
        [...nama].sort((a, b) => a[1].localeCompare(b[1], 'id')), saring.santri)}`);

      const milikSantri = d.baris.filter((p) => !saring.santri || p.santriId === saring.santri);
      // Tombol saring digambar sekali; setelahnya hanya jumlahnya yang diganti agar fokus tidak hilang.
      const keping = bagian('tingkat');
      if (!keping.firstElementChild) {
        App.pasang(keping, [['', 'Semua'], ...K.KATEGORI.map((k) => [k, k])].map(([nilai, label]) => html`
          <label class="keping"><input type="radio" class="sr-only" name="tingkat-saring" value="${nilai}" ${nilai === saring.tingkat ? 'checked' : ''}><span>${label} <span class="tabular-nums" data-jumlah="${nilai}"></span></span></label>`));
      }
      keping.querySelectorAll('[data-jumlah]').forEach((x) => {
        x.textContent = '(' + milikSantri.filter((p) => !x.dataset.jumlah || p.kategori === x.dataset.jumlah).length + ')';
      });

      const daftar = milikSantri.filter((p) => !saring.tingkat || p.kategori === saring.tingkat);
      App.pasang(bagian('hasil'), daftar.length ? html`
        <ul class="grid items-start gap-3 lg:grid-cols-2">${daftar.slice(0, saring.tampil).map((p) => K.kartuPelanggaran(p, {
          aksi: A.tombolUbah({ sampai: p.ubahSampai, aksi: 'ubah-pelanggaran', id: p.id, label: 'Ubah pelanggaran ' + p.santri })
        }))}</ul>
        ${daftar.length > saring.tampil ? html`<button type="button" class="tombol tombol-garis justify-self-center" data-lagi>Tampilkan lebih banyak</button>` : ''}`
        : ui.kosong({
          ikon: 'shield-check', judul: 'Belum ada catatan pelanggaran',
          teks: 'Catatan yang Anda tulis akan tampil di sini.'
        }));
    }

    function gambar(d) {
      if (!d) return;
      bagian('muat').hidden = true;
      bagian('daftar').hidden = false;
      gambarDaftar(d);
      // Isian baru hanya dibuka bila halaman ini masih tampak.
      if (baru !== null && !el.hidden) {
        const santriId = baru;
        baru = null;
        if (bisaCatat(d)) tambah(santriId);
      }
    }

    bagian('daftar').addEventListener('change', (e) => {
      const nama = e.target.name === 'tingkat-saring' ? 'tingkat' : e.target.dataset.saring;
      if (!nama) return;
      saring[nama] = nama === 'hari' ? Number(e.target.value) : e.target.value;
      saring.tampil = PER_MUAT;
      if (nama === 'hari') muat();
      else gambar(pemuat.data);
    });
    bagian('daftar').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || !pemuat.data) return;
      if (b.hasAttribute('data-baru')) tambah();
      if (b.dataset.ubahPelanggaran) ubah(b.dataset.ubahPelanggaran);
      if (b.hasAttribute('data-lagi')) { saring.tampil += PER_MUAT; gambar(pemuat.data); }
    });

    return {
      tampil(sisa = []) {
        if (sisa[0] === 'baru') {
          baru = sisa[1] || '';
          history.replaceState(null, '', '#/musyrif/pelanggaran');
        }
        // Data tersimpan langsung tergambar; pindah tab tidak menunggu server.
        muat();
      }
    };
  };
})();
