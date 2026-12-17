/* Catatan santri (Apresiasi dan Perhatian) untuk ustadz dan musyrif */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;

  const PERIODE = [[31, '31 hari terakhir'], [92, '3 bulan terakhir'], [366, '1 tahun terakhir']];
  const PER_MUAT = 20;
  const taruhCatatan = (entri) => (d) => ({ ...d, catatan: A.taruh(d.catatan, entri) });

  App.halamanCatatan = (el, tugas) => {
    // Catatan asrama ditulis di portal Musyrif; yang lain di portal bernama sama dengan tugasnya.
    const portal = tugas === 'asrama' ? 'musyrif' : tugas;
    const peran = tugas === 'asrama' ? 'musyrif' : 'ustadz_' + tugas;
    App.pasang(el, html`${ui.judul('Catatan Santri')}
      <div class="grid gap-4">
        <div data-alat></div>
        <div data-hasil>${ui.memuat(3)}</div>
      </div>`);
    const alat = el.querySelector('[data-alat]');
    const hasil = el.querySelector('[data-hasil]');
    const saring = { sifat: '', santri: '', hari: 31, tampil: PER_MUAT };
    let baru = null; // permintaan membuka dialog catatan baru, menunggu data
    let alatSiap = false;

    const pemuat = A.pemuat({
      action: 'catatanData', tampil: gambar,
      gagal: (r) => App.pasang(hasil, ui.galat({ teks: r.message }))
    });
    const milik = (d) => d.santri.filter((s) => s.milik);

    function muat() {
      const bawaan = saring.hari === 31;
      const kunci = 'catatan:' + tugas + (bawaan ? '' : ':' + saring.hari);
      if (kunci !== pemuat.kunci) App.pasang(hasil, ui.memuat(3));
      const sampai = A.hariIni();
      pemuat.buka(kunci, bawaan ? { tugas } : { tugas, dari: A.geserHari(sampai, -saring.hari), sampai });
    }

    function bangunAlat() {
      alatSiap = true;
      App.pasang(alat, html`<div class="grid gap-3">
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Sifat catatan">
          ${[['', 'Semua'], ...A.SIFAT.map((s) => [s, s])].map(([nilai, label]) => html`
            <label class="keping"><input type="radio" class="sr-only" name="sifat-saring" value="${nilai}" ${nilai === saring.sifat ? 'checked' : ''}><span>${label}</span></label>`)}
        </div>
        <div class="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_auto]">
          <select class="isian" data-saring="santri" aria-label="Santri"></select>
          <select class="isian" data-saring="hari" aria-label="Periode">${A.opsi(PERIODE, saring.hari)}</select>
          <button type="button" class="tombol tombol-utama" data-baru hidden>${ui.ikon('plus')}<span>Catatan</span></button>
        </div>
      </div>`);
      alat.addEventListener('change', (e) => {
        if (e.target.name === 'sifat-saring') saring.sifat = e.target.value;
        else if (e.target.dataset.saring === 'santri') saring.santri = e.target.value;
        else if (e.target.dataset.saring === 'hari') {
          saring.hari = Number(e.target.value);
          saring.tampil = PER_MUAT;
          return muat();
        } else return;
        saring.tampil = PER_MUAT;
        gambar(pemuat.data);
      });
      alat.addEventListener('click', (e) => { if (e.target.closest('[data-baru]')) tambah(); });
      hasil.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b || !pemuat.data) return;
        if (b.dataset.ubahCatatan) ubah(b.dataset.ubahCatatan);
        if (b.hasAttribute('data-lagi')) { saring.tampil += PER_MUAT; gambar(pemuat.data); }
      });
    }

    function gambar(d) {
      if (!d) return;
      const bisaIsi = milik(d).length > 0;
      const pilih = alat.querySelector('[data-saring="santri"]');
      if (!d.santri.some((s) => s.id === saring.santri)) saring.santri = '';
      App.pasang(pilih, html`<option value="">Semua santri</option>${A.opsi(d.santri.map((s) => [s.id, s.nama]), saring.santri)}`);
      alat.querySelector('[data-baru]').hidden = !bisaIsi;

      const daftar = d.catatan.filter((c) => (!saring.sifat || c.sifat === saring.sifat) && (!saring.santri || c.santriId === saring.santri));
      const santri = new Map(d.santri.map((s) => [s.id, s]));
      App.pasang(hasil, daftar.length ? html`<div class="grid gap-3">
        <p class="text-sm text-teks-2">${daftar.length} catatan</p>
        <ul class="grid items-start gap-3 lg:grid-cols-2">${daftar.slice(0, saring.tampil).map((c) => {
          const s = santri.get(c.santriId);
          return A.kartuCatatan(c, {
            nama: ui.identitas({ nama: c.santri, sub: s && s.nis ? 'NIS ' + s.nis : '', fotoId: s ? s.fotoId : '', ukuran: 32 }),
            aksi: A.tombolUbah({ sampai: c.ubahSampai, aksi: 'ubah-catatan', id: c.id, label: 'Ubah catatan ' + c.santri })
          });
        })}</ul>
        ${daftar.length > saring.tampil ? html`<button type="button" class="tombol tombol-garis justify-self-center" data-lagi>Tampilkan lebih banyak</button>` : ''}
      </div>` : ui.kosong({
        ikon: 'notebook-pen', judul: 'Belum ada catatan',
        teks: bisaIsi ? 'Catatan yang Anda tulis akan tampil di sini.' : 'Tidak ada catatan pada saringan ini.'
      }));

      // Dialog hanya dibuka bila halaman ini masih tampak.
      if (baru !== null && !el.hidden) {
        const santriId = baru;
        baru = null;
        if (bisaIsi) tambah(santriId);
      }
    }

    function tambah(santriId) {
      const daftar = milik(pemuat.data);
      A.dialogCatatan({
        santri: daftar, tugas, santriId: santriId || (daftar.some((s) => s.id === saring.santri) ? saring.santri : ''),
        sukses: (entri) => pemuat.ubah(taruhCatatan({ ...entri, peran }))
      });
    }
    function ubah(id) {
      const baris = pemuat.data.catatan.find((c) => c.id === id);
      if (!baris) return;
      A.dialogCatatan({ baris, santri: milik(pemuat.data), tugas, sukses: (entri) => pemuat.ubah(taruhCatatan(entri)) });
    }

    return {
      tampil(sisa = []) {
        if (!alatSiap) bangunAlat();
        if (sisa[0] === 'baru') {
          baru = sisa[1] || '';
          history.replaceState(null, '', '#/' + portal + '/catatan');
        }
        // Data tersimpan langsung tergambar sehingga dialog catatan baru terbuka tanpa menunggu.
        muat();
      }
    };
  };
})();
