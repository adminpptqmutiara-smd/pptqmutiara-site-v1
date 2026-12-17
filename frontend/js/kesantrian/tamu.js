/* Buku tamu asrama per hari: siapa datang, keperluannya, dan kapan pulang. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const K = App.kesantrian;

  App.halamanTamu = (el) => {
    App.pasang(el, html`${ui.judul('Buku Tamu')}
      <div class="grid gap-4">
        <button type="button" class="tombol tombol-utama sm:justify-self-start" data-baru hidden>${ui.ikon('plus')}<span>Tamu Baru</span></button>
        <div class="kartu grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 sm:max-w-md">
          <button type="button" class="pil" data-geser="-1" aria-label="Hari sebelumnya">${ui.ikon('chevron-left')}</button>
          <input type="date" class="isian text-center" data-tanggal aria-label="Tanggal kunjungan">
          <button type="button" class="pil" data-geser="1" aria-label="Hari berikutnya">${ui.ikon('chevron-right')}</button>
        </div>
        <div class="grid gap-4" data-hasil>${ui.memuat(3)}</div>
        <a class="tombol tombol-garis justify-self-start" href="#/musyrif/laporan/tamu">${ui.ikon('chart-column')}<span>Grafik dan Unduhan</span></a>
      </div>`);
    const hasil = el.querySelector('[data-hasil]');
    const isianTanggal = el.querySelector('[data-tanggal]');
    let tanggal = ''; // kosong berarti hari ini, termasuk setelah berganti hari
    let baru = false; // permintaan membuka isian baru, menunggu data

    const pemuat = A.pemuat({
      action: 'tamuData', tampil: gambar,
      gagal: (r) => App.pasang(hasil, ui.galat({ teks: r.message }))
    });
    const dilihat = () => tanggal || A.hariIni();

    function muat() {
      const t = dilihat();
      isianTanggal.value = t;
      isianTanggal.max = A.hariIni();
      el.querySelector('[data-geser="1"]').disabled = t >= A.hariIni();
      const kunci = 'tamu' + (tanggal ? ':' + tanggal : '');
      if (kunci !== pemuat.kunci) App.pasang(hasil, ui.memuat(3));
      pemuat.buka(kunci, tanggal ? { dari: tanggal, sampai: tanggal } : { dari: t, sampai: t });
    }
    function pindah(t) {
      tanggal = t && t < A.hariIni() ? t : '';
      muat();
    }

    const taruh = (entri) => (d) => ({
      ...d, baris: [entri, ...d.baris.filter((x) => x.id !== entri.id)]
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.datang.localeCompare(a.datang))
    });

    const aksi = (d, t) => {
      const bisaUbah = A.bisaUbah(t.ubahSampai);
      const bisaPulang = d.bisaCatat && !t.pulang;
      if (!bisaUbah && !bisaPulang) return '';
      return html`${A.tombolUbah({ sampai: t.ubahSampai, aksi: 'ubah-tamu', id: t.id, label: 'Ubah data tamu ' + t.nama })}
        ${bisaPulang ? html`<button type="button" class="tombol tombol-utama tombol-kecil" data-pulang="${t.id}" aria-label="Tandai ${t.nama} pulang">${ui.ikon('log-out', 'size-4')}<span>Tandai Pulang</span></button>` : ''}`;
    };

    function gambar(d) {
      if (!d) return;
      el.querySelector('[data-baru]').hidden = !d.bisaCatat;
      const t = dilihat();
      const hari = d.baris.filter((x) => x.tanggal === t);
      const sisa = d.baris.filter((x) => x.tanggal !== t && !x.pulang);
      const masih = hari.filter((x) => !x.pulang).length;
      const daftar = (baris) => html`<ul class="grid items-start gap-3 lg:grid-cols-2">${baris.map((x) => K.kartuTamu(x, { aksi: aksi(d, x), tanggal: t }))}</ul>`;
      App.pasang(hasil, html`
        ${A.statistik([{ label: 'Berkunjung', nilai: masih, warna: 'kuning', ket: 'belum pulang' }, { label: 'Selesai', nilai: hari.length - masih, warna: 'hijau', ket: 'sudah pulang' }])}
        <section class="grid gap-3">
          <h2 class="judul-bagian">Kunjungan ${t === A.hariIni() ? 'Hari Ini' : A.tanggal(t)} <span class="text-teks-2">(${hari.length})</span></h2>
          ${hari.length ? daftar(hari) : ui.kosong({ ikon: 'door-open', judul: 'Belum ada tamu', teks: 'Tidak ada kunjungan tercatat pada tanggal ini.' })}
        </section>
        ${sisa.length ? html`<section class="grid gap-3" data-belum-pulang>
          <h2 class="judul-bagian">Belum Tercatat Pulang <span class="text-teks-2">(${sisa.length})</span></h2>
          ${daftar(sisa)}
        </section>` : ''}`);
      // Isian baru hanya dibuka bila halaman ini masih tampak.
      if (baru && !el.hidden) {
        baru = false;
        if (d.bisaCatat) tambah();
      }
    }

    function tambah() {
      K.dialogTamu({
        santri: pemuat.data.santri,
        sukses: (entri) => {
          // Tamu bertanggal lain: pindah ke tanggalnya agar langsung terlihat.
          if (entri.tanggal !== dilihat()) { App.api.basi(); pindah(entri.tanggal); } else pemuat.ubah(taruh(entri));
        }
      });
    }

    async function tandaiPulang(tombol) {
      const id = tombol.dataset.pulang;
      ui.sibuk(tombol);
      const r = await App.api.tulis('tamuPulang', { id }, { reqId: App.api.idUnik() });
      if (tombol.isConnected) ui.selesaiSibuk(tombol);
      if (r.success) {
        ui.toast('Tamu ditandai pulang.');
        pemuat.ubah((d) => ({ ...d, baris: d.baris.map((x) => (x.id === id ? { ...x, pulang: r.data.pulang } : x)) }));
      } else {
        ui.toast(r.message, 'gagal');
        if (r.code === 'SUDAH_ADA' || r.code === 'TIDAK_ADA') pemuat.ubah((d) => d);
      }
    }

    isianTanggal.addEventListener('change', () => pindah(isianTanggal.value));
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.geser) return pindah(A.geserHari(dilihat(), Number(b.dataset.geser)));
      if (!pemuat.data) return;
      if (b.hasAttribute('data-baru')) tambah();
      if (b.dataset.pulang) tandaiPulang(b);
      if (b.dataset.ubahTamu) {
        const baris = pemuat.data.baris.find((x) => x.id === b.dataset.ubahTamu);
        if (baris) K.dialogTamu({ baris, santri: pemuat.data.santri, sukses: (entri) => pemuat.ubah(taruh(entri)) });
      }
    });

    return {
      tampil(sisa = []) {
        if (sisa[0] === 'baru') {
          baru = true;
          tanggal = '';
          history.replaceState(null, '', '#/musyrif/tamu');
        }
        muat();
      }
    };
  };
})();
