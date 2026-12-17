/* Setoran hafalan: input cepat per santri, setoran hari ini, dan rekap. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const { daftarBerhalaman, isianCari, tunda, pasangKirim } = App.adminUmum;

  const milikSaya = (d) => d.santri.filter((s) => s.milik);
  const taruhSetoran = (entri) => (d) => ({ ...d, setoran: A.taruh(d.setoran, entri) });

  App.halamanSetoran = (el) => {
    App.pasang(el, html`${ui.judul('Setoran')}
      <div class="grid gap-4">
        <div data-segmen></div>
        <div data-muat>${ui.memuat(3)}</div>
        <div data-input hidden></div>
        <div data-rekap hidden></div>
      </div>`);
    const bagian = (n) => el.querySelector('[data-' + n + ']');
    let tab = 'input';
    let pilihAwal = '';
    let form = null;

    const gagal = (r) => {
      bagian('muat').hidden = false;
      App.pasang(bagian('muat'), ui.galat({ teks: r.message }));
    };
    const utama = A.pemuat({ action: 'tahfizhData', tampil: gambarUtama, gagal });

    /* ---------- Tab ---------- */
    function tampilkanTab() {
      const d = utama.data;
      if (!d) return;
      const bisaIsi = milikSaya(d).length > 0;
      // Ustadz tanpa halaqah hanya membaca.
      const aktif = bisaIsi ? tab : 'rekap';
      App.pasang(bagian('segmen'), bisaIsi ? A.segmen([
        { id: 'input', label: 'Input', ikon: 'file-pen-line', href: '#/tahfizh/setoran/input' },
        { id: 'rekap', label: 'Rekap', ikon: 'chart-column', href: '#/tahfizh/setoran/rekap' }], aktif, 'Setoran') : '');
      bagian('muat').hidden = true;
      bagian('input').hidden = aktif !== 'input';
      bagian('rekap').hidden = aktif !== 'rekap';
      if (aktif === 'rekap') bukaRekap();
    }

    function gambarUtama(d) {
      if (milikSaya(d).length) {
        if (!form) bangunInput();
        perbaruiInput(d);
      }
      tampilkanTab();
    }

    /* ---------- Input ---------- */
    function bangunInput() {
      App.pasang(bagian('input'), html`<div class="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <form class="grid gap-3" novalidate data-form-setoran>
          <section class="kartu grid gap-3">
            <div class="flex items-center justify-between gap-2"><h2 class="judul-bagian">Pilih Santri</h2><span class="badge badge-ungu" data-jumlah></span></div>
            <div><input type="hidden" name="santri_id"><div data-terpilih hidden></div></div>
            <div class="grid gap-2" data-pemilih>
              ${isianCari('', 'Cari nama santri')}
              <div class="daftar-pilih" data-pilihan></div>
            </div>
          </section>
          <section class="kartu grid gap-4">${A.isianSetoran('baru')}</section>
          <div data-pesan></div>
          <div class="grid gap-2 sm:grid-cols-[auto_1fr]">
            <button type="submit" class="tombol tombol-garis">${ui.ikon('check')}<span>Simpan</span></button>
            <button type="submit" class="tombol tombol-utama" data-lanjut><span>Simpan &amp; Santri Berikutnya</span>${ui.ikon('arrow-right')}</button>
          </div>
        </form>
        <section class="grid gap-3" data-hari-ini aria-live="polite"></section>
      </div>`);
      form = bagian('input').querySelector('form');
      A.pasangSurah(form);
      form.querySelector('[data-cari]').addEventListener('input', tunda(() => gambarPilihan(utama.data)));
      form.querySelector('[data-pemilih]').addEventListener('click', (e) => {
        const b = e.target.closest('[data-pilih-santri]');
        if (b) pilih(b.dataset.pilihSantri);
      });
      form.querySelector('[data-terpilih]').addEventListener('click', (e) => {
        if (!e.target.closest('[data-ganti]')) return;
        pilih('');
        form.querySelector('[data-cari]').focus();
      });
      bagian('input').querySelector('[data-hari-ini]').addEventListener('click', (e) => {
        const b = e.target.closest('[data-ubah-setoran]');
        if (b) ubah(utama, b.dataset.ubahSetoran);
      });
      pasangKirim({
        form,
        periksa: A.periksaSetoran,
        kirim: (n, reqId) => App.api.tulis('setoranSimpan', n, { reqId }),
        sukses: (r, n, tombol) => {
          const nama = (utama.data.santri.find((s) => s.id === n.santri_id) || {}).nama;
          ui.toast('Setoran ' + nama + ' tersimpan.');
          utama.ubah(taruhSetoran(A.setoranDari(n, r.data)));
          kosongkan();
          if (tombol.hasAttribute('data-lanjut')) {
            pilih(berikutnya(utama.data, n.santri_id));
            form.scrollIntoView({ block: 'start' });
          }
        }
      });
    }

    /** Tanggal dan satuan dipertahankan untuk santri berikutnya. */
    function kosongkan() {
      form.querySelectorAll('[name^="surah_"], [name^="ayat_"], [name="jumlah"], [name="catatan"]').forEach((x) => { x.value = ''; x.removeAttribute('max'); x.removeAttribute('placeholder'); });
      form.querySelectorAll('[name="kelancaran"]').forEach((x) => { x.checked = false; });
    }

    const sudahSetor = (d) => new Set(d.setoran.filter((s) => s.tanggal === d.hariIni).map((s) => s.santriId));
    /** Santri berikutnya yang belum setor hari ini; bila semua sudah, urutan berikutnya. */
    function berikutnya(d, id) {
      const daftar = milikSaya(d);
      const i = daftar.findIndex((s) => s.id === id);
      const putar = [...daftar.slice(i + 1), ...daftar.slice(0, i + 1)].filter((s) => s.id !== id);
      const sudah = sudahSetor(d);
      return (putar.find((s) => !sudah.has(s.id)) || putar[0] || {}).id || '';
    }

    function pilih(id) {
      const s = milikSaya(utama.data).find((x) => x.id === id);
      form.querySelector('[name="santri_id"]').value = s ? s.id : '';
      const kartu = form.querySelector('[data-terpilih]');
      kartu.hidden = !s;
      form.querySelector('[data-pemilih]').hidden = !!s;
      App.pasang(kartu, s ? html`<div class="santri-terpilih">
        ${ui.identitas({ nama: s.nama, sub: 'NIS ' + s.nis + (s.halaqah ? ' · ' + s.halaqah : ''), fotoId: s.fotoId })}
        <button type="button" class="tombol tombol-garis tombol-kecil" data-ganti>Ganti</button></div>` : '');
      if (s) {
        form.querySelector('[data-cari]').value = '';
        gambarPilihan(utama.data);
        ui.bersihkanGalat(form);
      }
    }

    function gambarPilihan(d) {
      const q = form.querySelector('[data-cari]').value.trim().toLowerCase();
      const sudah = sudahSetor(d);
      const cocok = milikSaya(d).filter((s) => !q || s.nama.toLowerCase().includes(q) || String(s.nis).toLowerCase().includes(q));
      App.pasang(form.querySelector('[data-pilihan]'), cocok.length ? cocok.map((s) => html`
        <button type="button" class="baris-pilih" data-pilih-santri="${s.id}">
          ${ui.identitas({ nama: s.nama, sub: 'NIS ' + s.nis, fotoId: s.fotoId })}
          ${sudah.has(s.id) ? ui.badge('Sudah setor', 'hijau', 'check') : ''}
        </button>`) : html`<p class="py-3 text-center text-teks-2">Tidak ada nama yang cocok.</p>`);
    }

    function perbaruiInput(d) {
      form.querySelector('[data-jumlah]').textContent = milikSaya(d).length + ' santri';
      const kini = form.querySelector('[name="santri_id"]').value;
      if (pilihAwal) { pilih(pilihAwal); pilihAwal = ''; }
      else if (kini && !milikSaya(d).some((s) => s.id === kini)) pilih('');
      gambarPilihan(d);
      const milik = new Map(milikSaya(d).map((s) => [s.id, s]));
      const hari = d.setoran.filter((s) => milik.has(s.santriId) && (s.tanggal === d.hariIni || s.dibuat.slice(0, 10) === d.hariIni));
      App.pasang(bagian('input').querySelector('[data-hari-ini]'), html`
        <div class="flex items-center justify-between gap-2"><h2 class="judul-bagian">Setoran Hari Ini</h2><span class="text-sm font-semibold text-primary">${hari.length} setoran</span></div>
        ${hari.length ? html`<ul class="grid gap-2">${hari.map((s) => {
          const x = milik.get(s.santriId);
          return html`<li class="kartu grid gap-2" data-setoran="${s.id}">
            <div class="flex items-start justify-between gap-2">
              ${ui.identitas({ nama: x.nama, sub: s.tanggal === d.hariIni ? 'Pukul ' + A.jam(s.dibuat) : A.tanggal(s.tanggal), fotoId: x.fotoId })}
              ${A.badgeLancar(s.kelancaran)}
            </div>
            <div class="flex items-center justify-between gap-2">
              <p class="min-w-0 text-sm"><strong>${A.hafalan(s)}</strong> · ${A.jumlah(s)}${s.ubahSampai ? '' : html`<span class="block text-teks-2">Diisi ${s.penulis}</span>`}</p>
              ${A.tombolUbah({ sampai: s.ubahSampai, aksi: 'ubah-setoran', id: s.id, label: 'Ubah setoran ' + x.nama })}
            </div>
          </li>`;
        })}</ul>` : html`<p class="kartu text-teks-2">Belum ada setoran hari ini.</p>`}
        <p class="text-sm text-teks-2">Isian bisa diubah selama 24 jam. Setelah itu hubungi Admin.</p>`);
    }

    function ubah(pemuat, id) {
      const baris = pemuat.data.setoran.find((s) => s.id === id);
      if (!baris) return;
      A.dialogSetoran({ baris, santri: milikSaya(pemuat.data), sukses: (entri) => pemuat.ubah(taruhSetoran(entri)) });
    }

    /* ---------- Rekap ---------- */
    const saring = { dari: '', sampai: '', santri: '', halaqah: '', hal: 1, halSantri: 1 };
    let rekapSiap = false;
    const rekap = A.pemuat({
      action: 'tahfizhData', tampil: gambarRekap,
      gagal: (r) => App.pasang(bagian('rekap').querySelector('[data-hasil]'), ui.galat({ teks: r.message }))
    });

    function bukaRekap() {
      if (!rekapSiap) {
        rekapSiap = true;
        saring.sampai = A.hariIni();
        saring.dari = A.geserHari(saring.sampai, -31);
        App.pasang(bagian('rekap'), html`<div class="grid gap-4">
          <a class="tombol tombol-garis justify-self-start" href="#/tahfizh/setoran/laporan">${ui.ikon('chart-column')}<span>Grafik dan Unduhan</span></a>
          <section class="kartu grid gap-3">
            ${A.rentang(saring.dari, saring.sampai)}
            <div class="grid gap-3 sm:max-w-md sm:grid-cols-2" data-pilih-saring></div>
          </section>
          <div class="grid gap-4" data-hasil></div>
        </div>`);
        A.pasangRentang(bagian('rekap'), 366, (dari, sampai) => {
          Object.assign(saring, { dari, sampai, hal: 1, halSantri: 1 });
          muatRekap();
        });
        bagian('rekap').addEventListener('change', (e) => {
          const nama = e.target.dataset.saring;
          if (!nama) return;
          saring[nama] = e.target.value;
          if (nama === 'halaqah') saring.santri = '';
          saring.hal = saring.halSantri = 1;
          gambarRekap(rekap.data);
        });
        bagian('rekap').addEventListener('click', (e) => {
          const b = e.target.closest('button');
          if (!b || !rekap.data) return;
          if (b.dataset.ubahSetoran) return ubah(rekap, b.dataset.ubahSetoran);
          if (b.dataset.lihatSantri) { saring.santri = b.dataset.lihatSantri; saring.hal = 1; return gambarRekap(rekap.data); }
          const nav = b.closest('[data-tabel]');
          if (b.dataset.halamanKe && nav) {
            saring[nav.dataset.tabel] = Number(b.dataset.halamanKe);
            gambarRekap(rekap.data);
          }
        });
      }
      muatRekap();
    }

    function muatRekap() {
      const bawaan = saring.sampai === A.hariIni() && saring.dari === A.geserHari(saring.sampai, -31);
      const kunci = bawaan ? 'tahfizh' : 'tahfizh:' + saring.dari + ':' + saring.sampai;
      const hasil = bagian('rekap').querySelector('[data-hasil]');
      if (kunci !== rekap.kunci) App.pasang(hasil, ui.memuat(3));
      rekap.buka(kunci, bawaan ? {} : { dari: saring.dari, sampai: saring.sampai });
    }

    function gambarRekap(d) {
      if (!d) return;
      const halaqah = [...new Map(d.santri.filter((s) => s.halaqahId).map((s) => [s.halaqahId, s.halaqah]))].sort((a, b) => a[1].localeCompare(b[1], 'id'));
      if (!halaqah.some((h) => h[0] === saring.halaqah)) saring.halaqah = '';
      const pilihan = d.santri.filter((s) => !saring.halaqah || s.halaqahId === saring.halaqah);
      if (!pilihan.some((s) => s.id === saring.santri)) saring.santri = '';
      App.pasang(bagian('rekap').querySelector('[data-pilih-saring]'), html`
        ${halaqah.length > 1 ? html`<select class="isian" data-saring="halaqah" aria-label="Halaqah"><option value="">Semua halaqah</option>${A.opsi(halaqah, saring.halaqah)}</select>` : ''}
        <select class="isian" data-saring="santri" aria-label="Santri"><option value="">Semua santri</option>${A.opsi(pilihan.map((s) => [s.id, s.nama]), saring.santri)}</select>`);

      const peta = new Map(pilihan.map((s) => [s.id, s]));
      const daftar = d.setoran.filter((s) => peta.has(s.santriId) && (!saring.santri || s.santriId === saring.santri));
      const perSantri = pilihan.map((s) => {
        const punya = daftar.filter((x) => x.santriId === s.id);
        return { id: s.id, santri: s, jumlah: punya.length, halaman: A.totalHalaman(punya), terakhir: punya[0] };
      });
      const dituju = saring.santri ? 1 : pilihan.length;
      const identitas = (s) => ui.identitas({ nama: s.nama, sub: s.halaqah, fotoId: s.fotoId, ukuran: 32 });

      App.pasang(bagian('rekap').querySelector('[data-hasil]'), html`
        ${A.statistik([
          { label: 'Setoran', nilai: daftar.length, ket: 'dalam rentang ini' },
          { label: 'Total Ziyadah', nilai: A.angka(A.totalHalaman(daftar)), ket: 'halaman (15 baris)' },
          { label: 'Santri Setor', nilai: new Set(daftar.map((s) => s.santriId)).size, ket: 'dari ' + dituju + ' santri' }])}
        ${saring.santri || !pilihan.length ? '' : html`<section class="grid gap-3" data-tabel="halSantri">
          <h2 class="judul-bagian">Rekap per Santri</h2>
          ${daftarBerhalaman({
            semua: perSantri, halaman: saring.halSantri, label: 'Rekap per santri',
            kolom: [
              { judul: 'Santri', utama: true, isi: (x) => identitas(x.santri) },
              { judul: 'Setoran', angka: true, isi: (x) => x.jumlah },
              { judul: 'Halaman', angka: true, isi: (x) => A.angka(x.halaman) },
              { judul: 'Terakhir', isi: (x) => (x.terakhir ? A.tanggal(x.terakhir.tanggal) : '-') }],
            aksi: (x) => html`<button type="button" class="tombol tombol-garis tombol-kecil" data-lihat-santri="${x.id}" aria-label="Lihat setoran ${x.santri.nama}">Lihat</button>`
          })}
        </section>`}
        <section class="grid gap-3" data-tabel="hal">
          <h2 class="judul-bagian">Riwayat Setoran</h2>
          ${daftar.length ? daftarBerhalaman({
            semua: daftar, halaman: saring.hal, label: 'Riwayat setoran',
            kolom: [
              { judul: 'Santri', utama: true, isi: (s) => identitas(peta.get(s.santriId)) },
              { judul: 'Tanggal', isi: (s) => A.tanggal(s.tanggal) },
              { judul: 'Hafalan', isi: (s) => html`${A.hafalan(s)}${s.catatan ? html`<span class="block text-teks-2">${s.catatan}</span>` : ''}` },
              { judul: 'Jumlah', isi: (s) => A.jumlah(s) },
              { judul: 'Kelancaran', isi: (s) => A.badgeLancar(s.kelancaran) },
              { judul: 'Pengisi', isi: (s) => s.penulis }],
            aksi: (s) => (peta.get(s.santriId).milik
              ? A.tombolUbah({ sampai: s.ubahSampai, aksi: 'ubah-setoran', id: s.id, label: 'Ubah setoran ' + peta.get(s.santriId).nama }) : '')
          }) : ui.kosong({ ikon: 'book-open', judul: 'Belum ada setoran', teks: 'Tidak ada setoran pada saringan ini.' })}
        </section>`);
    }

    return {
      tampil(sisa = []) {
        tab = sisa[0] === 'rekap' ? 'rekap' : 'input';
        if (sisa[0] === 'input' && sisa[1]) {
          if (form && utama.data && milikSaya(utama.data).some((s) => s.id === sisa[1])) pilih(sisa[1]);
          else pilihAwal = sisa[1];
          // Alamat dikembalikan agar santri yang sama tidak dipilih ulang saat halaman dibuka lagi.
          history.replaceState(null, '', '#/tahfizh/setoran/input');
        }
        // Data tersimpan langsung tergambar; yang baru menyusul di belakang.
        utama.buka('tahfizh');
      }
    };
  };
})();
