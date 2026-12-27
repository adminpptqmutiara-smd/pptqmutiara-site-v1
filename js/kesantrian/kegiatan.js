/* Laporan kegiatan asrama beserta absen: tiga langkah (Detail, Presensi, Kirim), lalu riwayatnya. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const K = App.kesantrian;
  const { pasangKirim } = App.adminUmum;

  const LANGKAH = ['Detail', 'Presensi', 'Kirim'];
  const PER_MUAT = 15;
  const urutNama = (a, b) => a.nama.localeCompare(b.nama, 'id');
  const wajib = html`<span class="text-bahaya" aria-hidden="true">*</span>`;
  // Isian milik langkah Detail; bila ada yang salah, langkah itu dibuka kembali.
  const ISIAN_DETAIL = ['asrama_id', 'tanggal', 'kegiatan', 'waktu', 'uraian'];

  App.halamanKegiatan = (el) => {
    App.pasang(el, html`${ui.judul('Laporan Kegiatan')}
      <div class="grid gap-4">
        <div data-segmen></div>
        <div data-muat>${ui.memuat(3)}</div>
        <div data-input hidden></div>
        <div data-ubah hidden></div>
        <div data-riwayat hidden></div>
      </div>`);
    const bagian = (n) => el.querySelector('[data-' + n + ']');
    let tab = 'input';
    let diubah = ''; // id laporan yang sedang diubah
    let formBaru = null;
    let formUbah = null; // { id, ... }

    const utama = A.pemuat({
      action: 'kegiatanData', tampil: gambar,
      gagal: (r) => { bagian('muat').hidden = false; App.pasang(bagian('muat'), ui.galat({ teks: r.message })); }
    });

    const asramaSaya = (d) => (d.bisaCatat ? d.asrama.filter((a) => a.milik) : []);
    const peta = (d) => new Map(d.santri.map((s) => [s.id, s]));
    const orang = (d, p, id) => p.get(id) || { id, nama: d.lain[id] || 'Santri', nis: '', fotoId: '' };
    const taruhLaporan = (entri) => (d) => ({ ...d, laporan: A.taruh(d.laporan, entri) });

    function tampilkanTab() {
      const d = utama.data;
      if (!d) return;
      const bisaIsi = asramaSaya(d).length > 0;
      const aktif = diubah ? 'ubah' : bisaIsi ? tab : 'riwayat';
      App.pasang(bagian('segmen'), bisaIsi ? A.segmen([
        { id: 'input', label: 'Input', ikon: 'file-pen-line', href: '#/musyrif/kegiatan/input' },
        { id: 'riwayat', label: 'Riwayat', ikon: 'history', href: '#/musyrif/kegiatan/riwayat' }], diubah ? 'riwayat' : aktif, 'Laporan Kegiatan') : '');
      bagian('muat').hidden = true;
      ['input', 'ubah', 'riwayat'].forEach((n) => { bagian(n).hidden = aktif !== n; });
      if (aktif === 'riwayat') bukaRiwayat();
      if (aktif === 'ubah') bukaUbah();
    }

    function gambar(d) {
      if (asramaSaya(d).length) {
        if (!formBaru) formBaru = bangunForm(bagian('input'), d, null);
        formBaru.perbarui(d);
      }
      tampilkanTab();
    }

    /* ---------- Formulir tiga langkah (baru atau ubah) ---------- */
    function bangunForm(wadah, awal, lama) {
      const awalan = lama ? 'ubah' : 'lap';
      let langkah = 1;
      let foto = null; // hasil kompres foto yang belum diunggah

      App.pasang(wadah, html`<form class="grid gap-4" novalidate data-form-laporan="${awalan}">
        ${lama ? html`<a href="#/musyrif/kegiatan/riwayat" class="tautan-kembali">${ui.ikon('arrow-left', 'size-4')}Kembali ke Riwayat</a>
          <h2 class="judul-bagian">Ubah Laporan ${lama.kegiatan} ${lama.waktu}</h2>` : ''}
        <ol class="langkah" aria-label="Langkah laporan">${LANGKAH.map((n, i) => html`<li data-langkah="${i + 1}"><span>${i + 1}</span>${n}</li>`)}</ol>

        <section class="grid gap-4" data-panel="1">
          <div class="kartu grid gap-4">
            <div data-pilih-asrama></div>
            <div><label class="label-isian" for="${awalan}-tanggal">Tanggal ${wajib}</label>
              <input type="date" id="${awalan}-tanggal" name="tanggal" class="isian" value="${lama ? lama.tanggal : A.hariIni()}"
                max="${lama ? lama.dibuat.slice(0, 10) : A.hariIni()}" min="${A.geserHari(lama ? lama.dibuat.slice(0, 10) : A.hariIni(), -31)}"></div>
            <div class="grid grid-cols-2 gap-3">
              <div><label class="label-isian" for="${awalan}-kegiatan">Kegiatan ${wajib}</label>
                <select id="${awalan}-kegiatan" name="kegiatan" class="isian"><option value="">Pilih</option>${A.opsi(awal.kegiatan.map((x) => [x, x]), lama && lama.kegiatan)}</select></div>
              <div><label class="label-isian" for="${awalan}-waktu">Waktu ${wajib}</label>
                <select id="${awalan}-waktu" name="waktu" class="isian"><option value="">Pilih</option>${A.opsi(awal.waktu.map((x) => [x, x]), lama && lama.waktu)}</select></div>
            </div>
            <div><label class="label-isian" for="${awalan}-uraian">Uraian (opsional)</label>
              <textarea id="${awalan}-uraian" name="uraian" class="isian" rows="3" maxlength="1000" placeholder="Jalannya kegiatan atau hal yang perlu dicatat">${lama ? lama.uraian : ''}</textarea>
              <p class="mt-1.5 text-sm text-teks-2">Uraian dan foto tidak tampil di portal wali.</p></div>
            <div class="grid gap-2"><span class="label-isian mb-0">Foto Dokumentasi (opsional)</span>
              <div data-pratinjau></div>
              <div class="flex flex-wrap gap-2">
                <label class="tombol tombol-garis tombol-berkas">${ui.ikon('camera')}<span data-label-foto>${lama && lama.fotoId ? 'Ganti Foto' : 'Pilih Foto'}</span>
                  <input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp" data-berkas aria-label="Foto dokumentasi kegiatan"></label>
                <button type="button" class="tombol tombol-polos" data-buang-foto hidden>${ui.ikon('x')}<span>Batalkan Foto</span></button>
              </div></div>
          </div>
          <div data-sudah></div>
          <button type="button" class="tombol tombol-utama" data-ke="2"><span>Lanjut ke Presensi</span>${ui.ikon('arrow-right')}</button>
        </section>

        <section class="grid gap-3 hidden" data-panel="2">
          <div data-hitung></div>
          ${ui.peringatan('biru', 'Semua santri awalnya Hadir. Ketuk status untuk mengganti.')}
          <div data-daftar></div>
          <div class="bilah-ringkas">
            <div class="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
              <button type="button" class="tombol tombol-garis" data-ke="1">${ui.ikon('arrow-left')}<span>Detail</span></button>
              <button type="button" class="tombol tombol-utama" data-ke="3"><span>Periksa &amp; Kirim</span>${ui.ikon('arrow-right')}</button>
            </div>
          </div>
        </section>

        <section class="grid gap-3 hidden" data-panel="3">
          <div data-tinjau></div>
          <div class="bilah-ringkas">
            <div data-pesan></div>
            <div class="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
              <button type="button" class="tombol tombol-garis" data-ke="2">${ui.ikon('arrow-left')}<span>Presensi</span></button>
              <button type="submit" class="tombol tombol-utama">${ui.ikon('check')}<span>Simpan Laporan</span></button>
            </div>
          </div>
        </section>
      </form>`);

      const form = wadah.querySelector('form');
      const isian = (n) => form.querySelector('[name="' + n + '"]');
      const daftarEl = form.querySelector('[data-daftar]');
      let tanda = null;
      let data = awal;

      const asramaId = () => (lama ? lama.asramaId : isian('asrama_id').value);
      const asrama = () => data.asrama.find((a) => a.id === asramaId()) || { nama: lama ? lama.asrama : '', anggota: [] };
      const ganda = () => data.laporan.find((x) => x.id !== (lama && lama.id) && x.asramaId === asramaId() &&
        x.tanggal === isian('tanggal').value && x.kegiatan === isian('kegiatan').value && x.waktu === isian('waktu').value);

      function barisHadir() {
        const p = peta(data);
        const dipilih = new Map(daftarEl.querySelector('[data-hadir]') ? A.bacaKehadiran(daftarEl).map((a) => [a.santri_id, a]) : []);
        const tercatat = lama ? new Map(lama.absen.map(([id, status, ket]) => [id, { status, keterangan: ket }])) : new Map();
        const ids = [...new Set([...tercatat.keys(), ...asrama().anggota])];
        return ids.map((id) => {
          const a = dipilih.get(id) || tercatat.get(id);
          return { ...orang(data, p, id), status: a ? a.status : 'Hadir', ket: a ? a.keterangan : '' };
        }).sort(urutNama);
      }

      function hitung() {
        const h = A.hitungAbsen(daftarEl.querySelector('[data-hadir]') ? A.bacaKehadiran(daftarEl).map((a) => a.status) : []);
        App.pasang(form.querySelector('[data-hitung]'), A.statistik([
          { label: 'Hadir', nilai: h.Hadir, warna: 'hijau' }, { label: 'Izin', nilai: h.Izin, warna: 'biru' },
          { label: 'Sakit', nilai: h.Sakit, warna: 'kuning' }, { label: 'Alpa', nilai: h.Alpa, warna: 'merah' }]));
      }

      function periksaGanda() {
        const ada = ganda();
        App.pasang(form.querySelector('[data-sudah]'), ada ? html`<div class="peringatan peringatan-kuning" role="status">
          ${ui.ikon('circle-alert')}<span class="grid justify-items-start">Laporan ini sudah diisi oleh ${ada.penulis}.
          <a class="tautan underline" href="#/musyrif/kegiatan/${A.bisaUbah(ada.ubahSampai) ? 'ubah/' + ada.id : 'riwayat'}">${A.bisaUbah(ada.ubahSampai) ? 'Ubah laporan itu' : 'Lihat di Riwayat'}</a></span></div>` : '');
        form.querySelector('[data-panel="1"] [data-ke="2"]').disabled = !!ada;
      }

      function perbarui(d) {
        data = d;
        if (!lama) {
          const milik = asramaSaya(d);
          const wadahPilih = form.querySelector('[data-pilih-asrama]');
          const kini = isian('asrama_id') ? isian('asrama_id').value : '';
          App.pasang(wadahPilih, html`<div><label class="label-isian" for="lap-asrama">Asrama</label>
            <select id="lap-asrama" name="asrama_id" class="isian">${A.opsi(milik.map((a) => [a.id, a.nama + ' · ' + a.anggota.length + ' santri']), kini)}</select></div>`);
        } else {
          App.pasang(form.querySelector('[data-pilih-asrama]'), html`<div><span class="label-isian">Asrama</span><p class="isian-tetap">${lama.asrama}${ui.ikon('lock', 'size-4')}</p></div>`);
        }
        susunDaftar();
        periksaGanda();
        if (langkah === 3) tinjau();
      }

      /** Daftar hanya digambar ulang bila asrama atau penghuninya berubah; pilihan yang dibuat dipertahankan. */
      function susunDaftar() {
        const kunci = asramaId() + ':' + asrama().anggota.join(',');
        if (kunci === tanda) return;
        if (tanda !== null && tanda.split(':')[0] !== asramaId()) daftarEl.textContent = '';
        tanda = kunci;
        const baris = barisHadir();
        App.pasang(daftarEl, baris.length ? A.isianKehadiran(baris)
          : ui.kosong({ ikon: 'users', judul: 'Asrama belum punya santri', teks: 'Penghuni asrama diatur oleh Admin.' }));
        form.querySelector('[type="submit"]').disabled = !baris.length;
        hitung();
      }

      function tinjau() {
        const absen = A.bacaKehadiran(daftarEl);
        const p = peta(data);
        const tidakHadir = absen.filter((a) => a.status !== 'Hadir');
        App.pasang(form.querySelector('[data-tinjau]'), html`<div class="grid gap-3">
          <section class="kartu grid gap-3">
            <h2 class="judul-bagian">Periksa Laporan</h2>
            ${ui.rincian([['Kegiatan', isian('kegiatan').value + ' ' + isian('waktu').value], ['Tanggal', A.tanggalHari(isian('tanggal').value)],
              ['Asrama', asrama().nama], ['Kehadiran', A.teksAbsen(A.hitungAbsen(absen.map((a) => a.status)))], ['Uraian', isian('uraian').value.trim()]])}
            ${foto ? html`<img src="${foto.url}" alt="Foto yang akan diunggah" class="foto-kegiatan">` : ''}
          </section>
          <section class="kartu grid gap-2">
            <h3 class="font-semibold">Tidak Hadir (${tidakHadir.length})</h3>
            ${tidakHadir.length ? html`<ul class="grid gap-2">${tidakHadir.map((a) => {
              const s = orang(data, p, a.santri_id);
              return html`<li class="flex items-start justify-between gap-3 border-b border-garis pb-2">
                <span class="min-w-0">${ui.identitas({ nama: s.nama, sub: a.keterangan, fotoId: s.fotoId, ukuran: 32 })}</span>${ui.badge(a.status)}</li>`;
            })}</ul>` : html`<p class="text-teks-2">Semua santri hadir.</p>`}
          </section>
        </div>`);
      }

      /** Periksa langkah Detail. Mengembalikan [isian, pesan] bila salah. */
      function periksaDetail() {
        if (!isian('tanggal').value) return ['tanggal', 'Tanggal wajib diisi.'];
        if (!isian('kegiatan').value) return ['kegiatan', 'Pilih jenis kegiatan.'];
        if (!isian('waktu').value) return ['waktu', 'Pilih waktu.'];
        return null;
      }

      function keLangkah(n, gulir = true) {
        if (n > 1) {
          const salah = periksaDetail();
          if (salah) { keLangkah(1, false); ui.galatIsian(form, ...salah); return; }
          if (ganda()) return keLangkah(1);
        }
        langkah = n;
        form.querySelectorAll('[data-panel]').forEach((p) => p.classList.toggle('hidden', Number(p.dataset.panel) !== n));
        form.querySelectorAll('[data-langkah]').forEach((li) => {
          const i = Number(li.dataset.langkah);
          li.classList.toggle('selesai', i < n);
          if (i === n) li.setAttribute('aria-current', 'step');
          else li.removeAttribute('aria-current');
        });
        if (n === 3) tinjau();
        if (gulir) form.scrollIntoView({ block: 'start' });
      }

      function aturFoto(hasil) {
        foto = hasil;
        form.querySelector('[data-buang-foto]').hidden = !foto;
        const pratinjau = form.querySelector('[data-pratinjau]');
        if (foto) App.pasang(pratinjau, html`<img src="${foto.url}" alt="Pratinjau foto kegiatan" class="foto-kegiatan">`);
        else if (lama && lama.fotoId) K.tampilFoto(pratinjau, lama.fotoId);
        else pratinjau.textContent = '';
      }

      A.pasangKehadiran(daftarEl, hitung);
      form.addEventListener('change', async (e) => {
        if (e.target.matches('[data-berkas]')) {
          const berkas = e.target.files && e.target.files[0];
          e.target.value = '';
          if (!berkas) return;
          try { aturFoto(await K.kompresFoto(berkas)); } catch (galat) { ui.toast(galat.message, 'gagal'); }
          return;
        }
        if (e.target.name === 'asrama_id') susunDaftar();
        if (['asrama_id', 'tanggal', 'kegiatan', 'waktu'].includes(e.target.name)) periksaGanda();
      });
      form.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.ke) keLangkah(Number(b.dataset.ke));
        if (b.hasAttribute('data-buang-foto')) aturFoto(null);
      });
      // Tombol Enter tidak mengirim laporan sebelum diperiksa.
      form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault(); });

      pasangKirim({
        form,
        periksa: () => {
          const salah = periksaDetail();
          if (salah) keLangkah(1, false);
          return salah;
        },
        // Isian dibaca langsung dari formulir karena sebagian langkah sedang tersembunyi.
        kirim: async (n, reqId) => {
          const r = await App.api.tulis('laporanSimpan', {
            id: lama ? lama.id : undefined, asrama_id: asramaId(), tanggal: isian('tanggal').value, kegiatan: isian('kegiatan').value,
            waktu: isian('waktu').value, uraian: isian('uraian').value, absen: A.bacaKehadiran(daftarEl)
          }, { reqId });
          if (!r.success) {
            if (ISIAN_DETAIL.includes(r.isian)) keLangkah(1, false);
            if (r.code === 'SUDAH_ADA' || r.isian === 'absen') utama.ubah((d) => d);
          }
          return r;
        },
        sukses: (r) => {
          const absen = A.bacaKehadiran(daftarEl);
          const entri = {
            ...lama, id: r.data.id, tanggal: isian('tanggal').value, kegiatan: isian('kegiatan').value, waktu: isian('waktu').value,
            uraian: isian('uraian').value.trim(), asramaId: asramaId(), asrama: asrama().nama, fotoId: lama ? lama.fotoId : '',
            penulis: lama ? lama.penulis : App.sesi.ambil().nama, dibuat: lama ? lama.dibuat : A.sekarangIso(), ubahSampai: r.data.ubahSampai,
            absen: absen.map((a) => [a.santri_id, a.status, a.status === 'Hadir' ? '' : a.keterangan.trim()]),
            pelanggaran: lama ? lama.pelanggaran : []
          };
          const menunggu = foto;
          ui.toast('Laporan ' + entri.kegiatan + ' ' + entri.waktu + ' tersimpan.');
          if (lama) formUbah = null;
          else {
            // Kosongkan agar siap untuk kegiatan berikutnya.
            isian('kegiatan').value = '';
            isian('waktu').value = '';
            isian('uraian').value = '';
            daftarEl.textContent = '';
            tanda = null;
            aturFoto(null);
            keLangkah(1, false);
          }
          utama.ubah(taruhLaporan(entri));
          location.hash = '#/musyrif/kegiatan/riwayat';
          if (menunggu) unggah(entri.id, menunggu);
        }
      });

      keLangkah(1, false);
      if (lama && lama.fotoId) aturFoto(null);
      return { perbarui };
    }

    /** Foto diunggah di belakang agar laporan langsung terasa tersimpan. */
    async function unggah(id, hasil) {
      ui.toast('Mengunggah foto…', 'info');
      const r = await K.unggahFoto(id, hasil, { reqId: App.api.idUnik() });
      if (r.success) {
        ui.toast('Foto tersimpan.');
        utama.ubah((d) => ({ ...d, laporan: d.laporan.map((x) => (x.id === id ? { ...x, fotoId: r.data.fotoId } : x)) }));
      } else {
        ui.toast('Laporan sudah tersimpan, tetapi foto belum terunggah. Ulangi lewat tombol Ubah di Riwayat.', 'gagal');
      }
    }

    /* ---------- Ubah laporan tersimpan (milik sendiri, 24 jam) ---------- */
    function bukaUbah() {
      const d = utama.data;
      const wadah = bagian('ubah');
      const lama = d.laporan.find((x) => x.id === diubah);
      if (!lama || !A.bisaUbah(lama.ubahSampai)) {
        formUbah = null;
        App.pasang(wadah, ui.kosong({
          ikon: 'lock', judul: lama ? 'Laporan tidak bisa diubah' : 'Laporan tidak ditemukan',
          teks: 'Batas ubah 24 jam. Setelah itu hubungi Admin.',
          aksi: html`<a href="#/musyrif/kegiatan/riwayat" class="tombol tombol-garis">Ke Riwayat</a>`
        }));
        return;
      }
      // Formulir yang sudah terbuka tidak digambar ulang saat data disegarkan.
      if (formUbah && formUbah.id === lama.id) return formUbah.form.perbarui(d);
      formUbah = { id: lama.id, form: bangunForm(wadah, d, lama) };
      formUbah.form.perbarui(d);
    }

    /* ---------- Riwayat ---------- */
    const saring = { dari: '', sampai: '', asrama: '', kegiatan: '', tampil: PER_MUAT };
    let riwayatSiap = false;
    const riwayat = A.pemuat({
      action: 'kegiatanData', tampil: gambarRiwayat,
      gagal: (r) => App.pasang(bagian('riwayat').querySelector('[data-hasil]'), ui.galat({ teks: r.message }))
    });

    function bukaRiwayat() {
      if (!riwayatSiap) {
        riwayatSiap = true;
        saring.sampai = A.hariIni();
        saring.dari = A.geserHari(saring.sampai, -31);
        App.pasang(bagian('riwayat'), html`<div class="grid gap-4">
          <section class="kartu grid gap-3">
            ${A.rentang(saring.dari, saring.sampai)}
            <div class="grid gap-2 sm:grid-cols-2 sm:max-w-md" data-pilih-saring></div>
          </section>
          <div class="grid gap-3" data-hasil></div>
          <a class="tombol tombol-garis justify-self-start" href="#/musyrif/laporan/absen">${ui.ikon('chart-column')}<span>Rekap Absen dan Unduhan</span></a>
        </div>`);
        A.pasangRentang(bagian('riwayat'), 366, (dari, sampai) => {
          Object.assign(saring, { dari, sampai, tampil: PER_MUAT });
          muatRiwayat();
        });
        bagian('riwayat').addEventListener('change', (e) => {
          if (!e.target.dataset.saring) return;
          saring[e.target.dataset.saring] = e.target.value;
          saring.tampil = PER_MUAT;
          gambarRiwayat(riwayat.data);
        });
        bagian('riwayat').addEventListener('click', (e) => {
          const b = e.target.closest('button');
          if (!b || !riwayat.data) return;
          if (b.dataset.lihatLaporan) lihat(riwayat.data, b.dataset.lihatLaporan);
          if (b.hasAttribute('data-lagi')) { saring.tampil += PER_MUAT; gambarRiwayat(riwayat.data); }
        });
      }
      muatRiwayat();
    }

    function muatRiwayat() {
      const bawaan = saring.sampai === A.hariIni() && saring.dari === A.geserHari(saring.sampai, -31);
      const kunci = bawaan ? 'kegiatan' : 'kegiatan:' + saring.dari + ':' + saring.sampai;
      if (kunci !== riwayat.kunci) App.pasang(bagian('riwayat').querySelector('[data-hasil]'), ui.memuat(3));
      riwayat.buka(kunci, bawaan ? {} : { dari: saring.dari, sampai: saring.sampai });
    }

    function gambarRiwayat(d) {
      if (!d) return;
      if (!d.asrama.some((a) => a.id === saring.asrama)) saring.asrama = '';
      App.pasang(bagian('riwayat').querySelector('[data-pilih-saring]'), html`
        <select class="isian" data-saring="asrama" aria-label="Asrama"><option value="">Semua asrama</option>${A.opsi(d.asrama.map((a) => [a.id, a.nama]), saring.asrama)}</select>
        <select class="isian" data-saring="kegiatan" aria-label="Kegiatan"><option value="">Semua kegiatan</option>${A.opsi(d.kegiatan.map((x) => [x, x]), saring.kegiatan)}</select>`);
      const daftar = d.laporan.filter((x) => (!saring.asrama || x.asramaId === saring.asrama) && (!saring.kegiatan || x.kegiatan === saring.kegiatan));
      const hasil = bagian('riwayat').querySelector('[data-hasil]');
      if (!daftar.length) {
        App.pasang(hasil, ui.kosong({ ikon: 'clipboard-check', judul: 'Belum ada laporan', teks: 'Tidak ada laporan pada saringan ini.' }));
        return;
      }
      const total = A.hitungAbsen(daftar.flatMap((x) => x.absen.map((a) => a[1])));
      App.pasang(hasil, html`
        <section class="kartu grid gap-3"><div class="flex items-center justify-between gap-2"><h2 class="judul-bagian">Rasio Kehadiran</h2><span class="text-sm font-semibold text-primary">${daftar.length} laporan</span></div>${A.rasioAbsen(total)}</section>
        <ul class="grid items-start gap-3 lg:grid-cols-2">${daftar.slice(0, saring.tampil).map((x) => html`
          <li class="kartu grid gap-2" data-laporan="${x.id}">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <p class="min-w-0"><strong class="block">${x.kegiatan} ${x.waktu}</strong><span class="text-sm text-teks-2">${A.tanggalHari(x.tanggal)} · ${x.asrama}</span></p>
              ${x.fotoId ? ui.badge('1 foto', 'ungu', 'image') : ''}
            </div>
            <p class="text-sm">${A.teksAbsen(A.hitungAbsen(x.absen.map((a) => a[1])))}</p>
            ${x.pelanggaran.length ? html`<p>${ui.badge(x.pelanggaran.length + ' pelanggaran dicatat', 'jingga', 'triangle-alert')}</p>` : ''}
            <div class="flex flex-wrap items-center justify-between gap-2 border-t border-garis pt-2">
              <span class="text-sm text-teks-2">${x.penulis}</span>
              <span class="flex flex-wrap items-center gap-2">
                <button type="button" class="tombol tombol-garis tombol-kecil" data-lihat-laporan="${x.id}" aria-label="Lihat laporan ${x.kegiatan} ${x.waktu} ${A.tanggal(x.tanggal)}">Lihat</button>
                ${A.bisaUbah(x.ubahSampai) ? html`<a href="#/musyrif/kegiatan/ubah/${x.id}" class="tombol tombol-utama tombol-kecil" aria-label="Ubah laporan ${x.kegiatan} ${x.waktu} ${A.tanggal(x.tanggal)}">${ui.ikon('pencil', 'size-4')}<span>Ubah</span></a>`
                  : x.ubahSampai ? html`<span class="terkunci">${ui.ikon('lock', 'size-4')}Lewat 24 jam</span>` : ''}
              </span>
            </div>
          </li>`)}</ul>
        ${daftar.length > saring.tampil ? html`<button type="button" class="tombol tombol-garis justify-self-center" data-lagi>Tampilkan lebih banyak</button>` : ''}`);
    }

    /** Rincian laporan, daftar hadir, dan jalan mencatat pelanggaran dari laporan ini. */
    function lihat(d, id) {
      const x = d.laporan.find((l) => l.id === id);
      if (!x) return;
      const p = peta(d);
      const baris = x.absen.map(([sid, status, ket]) => ({ ...orang(d, p, sid), id: sid, status, ket })).sort(urutNama);
      const binaan = new Set(d.santri.filter((s) => s.milik).map((s) => s.id));
      const dialog = ui.dialog({
        judul: x.kegiatan + ' ' + x.waktu, jenis: 'bawah',
        isi: html`<p class="text-sm text-teks-2">${A.tanggalHari(x.tanggal)} · ${x.asrama} · diisi ${x.penulis}</p>
          ${x.uraian ? html`<p class="kutipan">${x.uraian}</p>` : ''}
          ${x.fotoId ? html`<div data-foto-laporan></div>` : ''}
          <ul class="grid gap-2">${baris.map((b) => {
            const catatan = x.pelanggaran.filter((v) => v[0] === b.id);
            return html`<li class="grid gap-1 border-b border-garis pb-2">
              <div class="flex items-start justify-between gap-3">
                <span class="min-w-0">${ui.identitas({ nama: b.nama, sub: b.ket, fotoId: b.fotoId, ukuran: 32 })}</span>${ui.badge(b.status)}</div>
              ${catatan.length ? html`<p class="flex flex-wrap gap-1">${catatan.map((v) => ui.badge(v[1], 'jingga', 'triangle-alert'))}</p>` : ''}
              ${d.bisaCatat && binaan.has(b.id) ? html`<button type="button" class="tombol tombol-polos tombol-kecil justify-self-end" data-catat="${b.id}" aria-label="Catat pelanggaran ${b.nama}">${ui.ikon('plus', 'size-4')}<span>Catat Pelanggaran</span></button>` : ''}
            </li>`;
          })}</ul>`
      });
      if (x.fotoId) K.tampilFoto(dialog.querySelector('[data-foto-laporan]'), x.fotoId);
      dialog.addEventListener('click', (e) => {
        const b = e.target.closest('[data-catat]');
        if (!b) return;
        const hadirDi = new Set(x.absen.map((a) => a[0]));
        K.dialogPelanggaran({
          santri: d.santri.filter((s) => hadirDi.has(s.id) && (s.milik || s.id === d.diri)), jenis: d.jenis, diri: d.diri, santriId: b.dataset.catat,
          laporan: { id: x.id, tanggal: x.tanggal, label: x.kegiatan + ' ' + x.waktu },
          basi: () => riwayat.ubah((v) => v),
          sukses: (entri) => riwayat.ubah((v) => ({
            ...v, laporan: v.laporan.map((l) => (l.id === x.id ? { ...l, pelanggaran: [...l.pelanggaran, [entri.santriId, entri.jenis, entri.jenisId]] } : l))
          }))
        });
      });
    }

    return {
      tampil(sisa = []) {
        const sebelum = diubah;
        diubah = sisa[0] === 'ubah' ? sisa[1] || '' : '';
        if (!diubah || diubah !== sebelum) formUbah = null;
        tab = sisa[0] === 'riwayat' ? 'riwayat' : 'input';
        utama.buka('kegiatan');
      }
    };
  };
})();
