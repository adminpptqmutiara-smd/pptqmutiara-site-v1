/* Absen kelas per sesi: satu layar untuk seluruh kelas, lalu rekapnya. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const { daftarBerhalaman, pasangKirim } = App.adminUmum;

  App.halamanAbsen = (el) => {
    App.pasang(el, html`${ui.judul('Absen')}
      <div class="grid gap-4">
        <div data-segmen></div>
        <div data-muat>${ui.memuat(3)}</div>
        <div data-input hidden></div>
        <div data-ubah hidden></div>
        <div data-rekap hidden></div>
      </div>`);
    const bagian = (n) => el.querySelector('[data-' + n + ']');
    let tab = 'input';
    let kelasAwal = '';
    let sesiDiubah = '';
    let isi = null; // formulir input baru
    let ubahan = null; // formulir ubah yang sedang terbuka

    const utama = A.pemuat({
      action: 'taklimData', tampil: gambar,
      gagal: (r) => { bagian('muat').hidden = false; App.pasang(bagian('muat'), ui.galat({ teks: r.message })); }
    });

    const kelasSaya = (d) => d.kelas.filter((k) => k.milik);
    const petaSantri = (d) => new Map(d.santri.map((s) => [s.id, s]));
    const orang = (d, peta, id) => peta.get(id) || { id, nama: d.lain[id] || 'Santri', nis: '', fotoId: '' };
    const urutNama = (a, b) => a.nama.localeCompare(b.nama, 'id');
    const taruhSesi = (entri) => (d) => ({ ...d, sesi: A.taruh(d.sesi, entri) });

    const entriDari = (n, daftar, balasan, lama, kelasId) => ({
      ...lama, id: balasan.id, tanggal: n.tanggal, sesi: n.sesi, materi: n.materi.trim(), kelasId,
      penulis: lama ? lama.penulis : App.sesi.ambil().nama, dibuat: lama ? lama.dibuat : A.sekarangIso(), ubahSampai: balasan.ubahSampai,
      absen: [...new Map([...(lama ? lama.absen : []).map((a) => [a[0], a]),
        ...daftar.map((a) => [a.santri_id, [a.santri_id, a.status, a.status === 'Hadir' ? '' : a.keterangan.trim()]])]).values()]
    });

    const ringkasanForm = (wadah) => {
      const h = A.hitungAbsen(A.bacaKehadiran(wadah).map((a) => a.status));
      App.pasang(wadah.querySelector('[data-ringkasan]'), A.teksAbsen(h));
    };

    const bilahSimpan = html`<div class="bilah-ringkas">
      <div data-pesan></div>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="min-w-0 text-sm font-semibold" data-ringkasan></p>
        <button type="submit" class="tombol tombol-utama">${ui.ikon('check')}<span>Simpan Absen</span></button>
      </div>
    </div>`;

    /* ---------- Tab ---------- */
    function tampilkanTab() {
      const d = utama.data;
      if (!d) return;
      const bisaIsi = kelasSaya(d).length > 0;
      const aktif = sesiDiubah ? 'ubah' : bisaIsi ? tab : 'rekap';
      App.pasang(bagian('segmen'), bisaIsi ? A.segmen([
        { id: 'input', label: 'Input', ikon: 'file-pen-line', href: '#/taklim/absen/input' },
        { id: 'rekap', label: 'Rekap', ikon: 'chart-column', href: '#/taklim/absen/rekap' }], sesiDiubah ? 'rekap' : aktif, 'Absen') : '');
      bagian('muat').hidden = true;
      ['input', 'ubah', 'rekap'].forEach((n) => { bagian(n).hidden = aktif !== n; });
      if (aktif === 'rekap') bukaRekap();
      if (aktif === 'ubah') bukaUbah();
    }

    function gambar(d) {
      if (kelasSaya(d).length) {
        if (!isi) bangunInput();
        perbaruiInput(d);
      }
      tampilkanTab();
    }

    /* ---------- Input absen baru ---------- */
    function bangunInput() {
      App.pasang(bagian('input'), html`<form class="grid gap-4" novalidate data-form-absen>
        <section class="kartu grid gap-4">
          <h2 class="judul-bagian">Informasi Sesi</h2>
          ${A.isianSesi('absen', {}, {
            kelas: html`<div><label class="label-isian" for="absen-kelas">Kelas</label><select id="absen-kelas" name="kelas_id" class="isian"></select></div>`
          })}
        </section>
        <div data-sudah></div>
        <section class="grid gap-3">
          <div class="flex flex-wrap items-baseline justify-between gap-2"><h2 class="judul-bagian">Daftar Santri</h2><p class="text-sm text-teks-2">Semua Hadir; ketuk status untuk mengubah.</p></div>
          <div data-daftar></div>
        </section>
        ${bilahSimpan}
      </form>`);
      isi = bagian('input').querySelector('form');
      isi.dataset.kelas = '';
      A.pasangKehadiran(isi, () => ringkasanForm(isi));
      isi.addEventListener('change', (e) => {
        if (['kelas_id', 'tanggal', 'sesi'].includes(e.target.name)) perbaruiInput(utama.data);
      });
      pasangKirim({
        form: isi,
        periksa: A.periksaSesi,
        kirim: async (n, reqId) => {
          const r = await App.api.tulis('absenSimpan', {
            kelas_id: n.kelas_id, tanggal: n.tanggal, sesi: n.sesi, materi: n.materi, absen: A.bacaKehadiran(isi)
          }, { reqId });
          // Data di server sudah berbeda dari layar: ambil ulang, isian tetap dipertahankan.
          if (!r.success && (r.code === 'SUDAH_ADA' || r.isian === 'absen')) utama.ubah((d) => d);
          return r;
        },
        sukses: (r, n) => {
          const kelas = utama.data.kelas.find((k) => k.id === n.kelas_id);
          const daftar = A.bacaKehadiran(isi);
          ui.toast('Absen ' + kelas.nama + ' sesi ' + n.sesi + ' tersimpan.');
          // Kosongkan sesi dan materi lebih dulu agar tidak dianggap ganda.
          isi.querySelector('[name="sesi"]').value = '';
          isi.querySelector('[name="materi"]').value = '';
          isi.dataset.kelas = '';
          utama.ubah(taruhSesi(entriDari(n, daftar, r.data, null, n.kelas_id)));
          location.hash = '#/taklim/absen/rekap';
        }
      });
    }

    function perbaruiInput(d) {
      if (!d) return;
      const kelas = kelasSaya(d);
      const pilih = isi.querySelector('[name="kelas_id"]');
      const kini = kelasAwal || pilih.value;
      kelasAwal = '';
      App.pasang(pilih, A.opsi(kelas.map((k) => [k.id, k.nama + (k.level ? ' · ' + k.level : '')]), kini));
      const k = kelas.find((x) => x.id === pilih.value);
      const peta = petaSantri(d);
      const anggota = k.anggota.map((id) => peta.get(id)).filter(Boolean).sort(urutNama);
      // Daftar hanya digambar ulang bila kelas atau anggotanya berubah; pilihan yang sudah dibuat dipertahankan.
      const tanda = k.id + ':' + anggota.map((s) => s.id).join(',');
      if (isi.dataset.kelas !== tanda) {
        const sama = isi.dataset.kelas.split(':')[0] === k.id;
        const lama = new Map(sama ? A.bacaKehadiran(isi).map((a) => [a.santri_id, a]) : []);
        isi.dataset.kelas = tanda;
        App.pasang(isi.querySelector('[data-daftar]'), anggota.length
          ? A.isianKehadiran(anggota.map((s) => {
            const a = lama.get(s.id);
            return { ...s, status: a ? a.status : 'Hadir', ket: a ? a.keterangan : '' };
          }))
          : ui.kosong({ ikon: 'users', judul: 'Kelas belum punya santri', teks: 'Anggota kelas diatur oleh Admin.' }));
      }
      const tanggal = isi.querySelector('[name="tanggal"]').value;
      const namaSesi = isi.querySelector('[name="sesi"]').value;
      const ada = d.sesi.find((s) => s.kelasId === k.id && s.tanggal === tanggal && s.sesi === namaSesi);
      App.pasang(isi.querySelector('[data-sudah]'), ada ? html`<div class="peringatan peringatan-kuning" role="status">
        ${ui.ikon('circle-alert')}<span class="grid justify-items-start">Absen sesi ini sudah diisi oleh ${ada.penulis}.
        <a class="tautan underline" href="#/taklim/absen/${A.bisaUbah(ada.ubahSampai) ? 'sesi/' + ada.id : 'rekap'}">${A.bisaUbah(ada.ubahSampai) ? 'Ubah absen itu' : 'Lihat di Rekap'}</a></span></div>` : '');
      isi.querySelector('[type="submit"]').disabled = !!ada || !anggota.length;
      ringkasanForm(isi);
    }

    /* ---------- Ubah absen tersimpan (milik sendiri, 24 jam) ---------- */
    function bukaUbah() {
      const d = utama.data;
      const wadah = bagian('ubah');
      // Formulir yang sudah terbuka tidak digambar ulang saat data disegarkan.
      if (ubahan === sesiDiubah) return;
      const s = d.sesi.find((x) => x.id === sesiDiubah);
      if (!s || !A.bisaUbah(s.ubahSampai)) {
        App.pasang(wadah, ui.kosong({
          ikon: 'lock', judul: s ? 'Absen tidak bisa diubah' : 'Absen tidak ditemukan',
          teks: 'Batas ubah 24 jam. Setelah itu hubungi Admin.',
          aksi: html`<a href="#/taklim/absen/rekap" class="tombol tombol-garis">Ke Rekap</a>`
        }));
        return;
      }
      ubahan = s.id;
      const peta = petaSantri(d);
      const kelas = d.kelas.find((k) => k.id === s.kelasId);
      const tercatat = new Set(s.absen.map((a) => a[0]));
      const baris = [
        ...s.absen.map(([id, status, ket]) => ({ ...orang(d, peta, id), status, ket })),
        ...kelas.anggota.filter((id) => !tercatat.has(id)).map((id) => ({ ...orang(d, peta, id), status: 'Hadir', ket: '' }))
      ].sort(urutNama);
      App.pasang(wadah, html`<form class="grid gap-4" novalidate data-form-ubah-absen>
        <a href="#/taklim/absen/rekap" class="tautan-kembali">${ui.ikon('arrow-left', 'size-4')}Kembali ke Rekap</a>
        <section class="kartu grid gap-4">
          <h2 class="judul-bagian">Ubah Absen ${kelas.nama}</h2>
          ${A.isianSesi('ubah', s, { kelas: '' })}
        </section>
        <div data-daftar>${A.isianKehadiran(baris)}</div>
        ${bilahSimpan}
      </form>`);
      const form = wadah.querySelector('form');
      A.pasangKehadiran(form, () => ringkasanForm(form));
      ringkasanForm(form);
      pasangKirim({
        form,
        periksa: A.periksaSesi,
        kirim: (n, reqId) => App.api.tulis('absenSimpan', {
          id: s.id, tanggal: n.tanggal, sesi: n.sesi, materi: n.materi, absen: A.bacaKehadiran(form)
        }, { reqId }),
        sukses: (r, n) => {
          const daftar = A.bacaKehadiran(form);
          ui.toast('Absen diperbarui.');
          ubahan = null;
          utama.ubah(taruhSesi(entriDari(n, daftar, r.data, s, s.kelasId)));
          location.hash = '#/taklim/absen/rekap';
        }
      });
    }

    /* ---------- Rekap ---------- */
    const saring = { dari: '', sampai: '', kelas: '', hal: 1, halSantri: 1 };
    let rekapSiap = false;
    const rekap = A.pemuat({
      action: 'taklimData', tampil: gambarRekap,
      gagal: (r) => App.pasang(bagian('rekap').querySelector('[data-hasil]'), ui.galat({ teks: r.message }))
    });

    function bukaRekap() {
      if (!rekapSiap) {
        rekapSiap = true;
        saring.sampai = A.hariIni();
        saring.dari = A.geserHari(saring.sampai, -31);
        App.pasang(bagian('rekap'), html`<div class="grid gap-4">
          <section class="kartu grid gap-3">
            ${A.rentang(saring.dari, saring.sampai)}
            <div class="sm:max-w-md" data-pilih-saring></div>
          </section>
          <div class="grid gap-4" data-hasil></div>
        </div>`);
        A.pasangRentang(bagian('rekap'), 366, (dari, sampai) => {
          Object.assign(saring, { dari, sampai, hal: 1, halSantri: 1 });
          muatRekap();
        });
        bagian('rekap').addEventListener('change', (e) => {
          if (!e.target.dataset.saring) return;
          saring.kelas = e.target.value;
          saring.hal = saring.halSantri = 1;
          gambarRekap(rekap.data);
        });
        bagian('rekap').addEventListener('click', (e) => {
          const b = e.target.closest('button');
          if (!b || !rekap.data) return;
          if (b.dataset.lihatSesi) return lihat(rekap.data, b.dataset.lihatSesi);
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
      const kunci = bawaan ? 'taklim' : 'taklim:' + saring.dari + ':' + saring.sampai;
      if (kunci !== rekap.kunci) App.pasang(bagian('rekap').querySelector('[data-hasil]'), ui.memuat(3));
      rekap.buka(kunci, bawaan ? {} : { dari: saring.dari, sampai: saring.sampai });
    }

    function gambarRekap(d) {
      if (!d) return;
      if (!d.kelas.some((k) => k.id === saring.kelas)) saring.kelas = '';
      App.pasang(bagian('rekap').querySelector('[data-pilih-saring]'), html`
        <select class="isian" data-saring="kelas" aria-label="Kelas"><option value="">Semua kelas</option>${A.opsi(d.kelas.map((k) => [k.id, k.nama]), saring.kelas)}</select>`);
      const daftar = d.sesi.filter((s) => !saring.kelas || s.kelasId === saring.kelas);
      const namaKelas = new Map(d.kelas.map((k) => [k.id, k.nama]));
      const peta = petaSantri(d);
      const total = A.hitungAbsen(daftar.flatMap((s) => s.absen.map((a) => a[1])));
      const perSantri = new Map();
      daftar.forEach((s) => s.absen.forEach(([id, status]) => {
        if (!perSantri.has(id)) perSantri.set(id, []);
        perSantri.get(id).push(status);
      }));
      const santri = [...perSantri].map(([id, status]) => ({ ...orang(d, peta, id), id, h: A.hitungAbsen(status) })).sort(urutNama);

      App.pasang(bagian('rekap').querySelector('[data-hasil]'), !daftar.length
        ? ui.kosong({ ikon: 'calendar-check', judul: 'Belum ada absen', teks: 'Tidak ada sesi pada saringan ini.' })
        : html`
          <section class="kartu grid gap-3"><div class="flex items-center justify-between gap-2"><h2 class="judul-bagian">Rasio Kehadiran</h2><span class="text-sm font-semibold text-primary">${daftar.length} sesi</span></div>${A.rasioAbsen(total)}</section>
          <section class="grid gap-3" data-tabel="hal">
            <h2 class="judul-bagian">Daftar Sesi</h2>
            ${daftarBerhalaman({
              semua: daftar, halaman: saring.hal, label: 'Daftar sesi',
              kolom: [
                { judul: 'Kelas', utama: true, isi: (s) => html`<strong>${namaKelas.get(s.kelasId) || 'Kelas'}</strong><span class="block text-teks-2">${s.materi}</span>` },
                { judul: 'Tanggal', isi: (s) => A.tanggal(s.tanggal) + ' · ' + s.sesi },
                { judul: 'Kehadiran', isi: (s) => A.teksAbsen(A.hitungAbsen(s.absen.map((a) => a[1]))) },
                { judul: 'Pengisi', isi: (s) => s.penulis }],
              aksi: (s) => html`<button type="button" class="tombol tombol-garis tombol-kecil" data-lihat-sesi="${s.id}" aria-label="Lihat absen ${s.sesi} ${A.tanggal(s.tanggal)}">Lihat</button>
                ${A.bisaUbah(s.ubahSampai) ? html`<a href="#/taklim/absen/sesi/${s.id}" class="tombol tombol-utama tombol-kecil">${ui.ikon('pencil', 'size-4')}<span>Ubah</span></a>`
                  : s.ubahSampai ? html`<span class="terkunci">${ui.ikon('lock', 'size-4')}Lewat 24 jam</span>` : ''}`
            })}
          </section>
          <section class="grid gap-3" data-tabel="halSantri">
            <h2 class="judul-bagian">Rekap per Santri</h2>
            ${daftarBerhalaman({
              semua: santri, halaman: saring.halSantri, label: 'Rekap kehadiran per santri',
              kolom: [
                { judul: 'Santri', utama: true, isi: (s) => ui.identitas({ nama: s.nama, sub: s.nis ? 'NIS ' + s.nis : '', fotoId: s.fotoId, ukuran: 32 }) },
                ...A.STATUS.map((st) => ({ judul: st, angka: true, isi: (s) => s.h[st] }))],
              aksi: () => ''
            })}
          </section>`);
    }

    function lihat(d, id) {
      const s = d.sesi.find((x) => x.id === id);
      if (!s) return;
      const peta = petaSantri(d);
      const baris = s.absen.map(([sid, status, ket]) => ({ ...orang(d, peta, sid), status, ket })).sort(urutNama);
      ui.dialog({
        judul: 'Absen ' + s.sesi + ', ' + A.tanggal(s.tanggal), jenis: 'bawah',
        isi: html`<p class="text-sm text-teks-2">${(d.kelas.find((k) => k.id === s.kelasId) || {}).nama} · ${s.materi} · diisi ${s.penulis}</p>
          <ul class="grid gap-2">${baris.map((b) => html`<li class="flex items-start justify-between gap-3 border-b border-garis pb-2">
            <span class="min-w-0">${ui.identitas({ nama: b.nama, sub: b.ket, fotoId: b.fotoId, ukuran: 32 })}</span>${ui.badge(b.status)}</li>`)}</ul>`
      });
    }

    return {
      tampil(sisa = []) {
        const sebelum = sesiDiubah;
        sesiDiubah = sisa[0] === 'sesi' ? sisa[1] || '' : '';
        if (!sesiDiubah || sesiDiubah !== sebelum) ubahan = null;
        tab = sisa[0] === 'rekap' ? 'rekap' : 'input';
        if (sisa[0] === 'input' && sisa[1]) {
          kelasAwal = sisa[1];
          history.replaceState(null, '', '#/taklim/absen/input');
        }
        utama.buka('taklim');
      }
    };
  };
})();
