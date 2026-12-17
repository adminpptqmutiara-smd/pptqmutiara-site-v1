/* Admin: Data Induk santri, wali, pegawai, halaqah, asrama, dan jenis pelanggaran. Kelas Kitab dikelola di menu Supreme. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const { daftarBerhalaman, isianCari, tunda, kartuAkun, formDialog, pasangKirim } = App.adminUmum;

  const TAB = {
    santri: { label: 'Santri', ikon: 'users', tambah: true, status: ['Aktif', 'Lulus', 'Keluar'], foto: true, cari: 'Cari nama atau NIS' },
    wali: { label: 'Wali', ikon: 'circle-user-round', cari: 'Cari wali, anak, atau nomor' },
    pegawai: { label: 'Pegawai', ikon: 'user-cog', tambah: true, status: ['Aktif', 'Nonaktif'], foto: true, cari: 'Cari nama atau nomor' },
    halaqah: { label: 'Halaqah', ikon: 'book-open', tambah: true, cari: 'Cari halaqah atau ustadz' },
    asrama: { label: 'Asrama', ikon: 'building-2', tambah: true, cari: 'Cari asrama atau pembina' },
    jenis: { label: 'Jenis Pelanggaran', ikon: 'triangle-alert', tambah: true, cari: 'Cari pelanggaran atau tingkat' }
  };
  const TINGKAT = ['Ringan', 'Sedang', 'Berat'];
  const PERAN = ['ustadz_tahfizh', 'musyrif', 'admin', 'mudir'];
  const berportal = (peran) => peran.some((p) => p !== 'mudir');
  const ALAMAT = '#/admin/data-induk/';

  const urutNama = (daftar) => [...daftar].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  // Jenis pelanggaran diurutkan menurut tingkat lebih dulu, sama seperti dari server.
  const urutData = (jenis, daftar) => (jenis === 'jenis'
    ? urutNama(daftar).sort((a, b) => TINGKAT.indexOf(a.kategori) - TINGKAT.indexOf(b.kategori)) : urutNama(daftar));
  const opsi = (daftar, kosong, label = (x) => x.nama) => [{ nilai: '', label: kosong }, ...daftar.map((x) => ({ nilai: x.id, label: label(x) }))];

  App.adminInduk = (el) => {
    let data = null;
    let segarSelesai = false; // data sudah dicocokkan dengan server
    let generasi = 0;         // naik setiap ada perubahan, agar balasan lama diabaikan
    let tab = '';
    let form = null;          // formulir santri atau pegawai yang sedang diisi
    const saring = {};
    const fotoTertunda = [];  // unggahan foto yang belum berhasil
    Object.keys(TAB).forEach((k) => { saring[k] = { q: '', status: '', tanpaFoto: false, hal: 1 }; });

    App.pasang(el, html`<div data-bagian-daftar></div><div data-bagian-form hidden></div>`);
    const bagianDaftar = el.querySelector('[data-bagian-daftar]');
    const bagianForm = el.querySelector('[data-bagian-form]');

    const cari = (jenis, id) => (data && data[jenis].find((x) => x.id === id)) || null;
    const nama = (jenis, id) => cari(jenis, id)?.nama || '';
    const namaBanyak = (jenis, ids) => ids.map((id) => nama(jenis, id)).filter(Boolean).join(', ');
    const santriAktif = () => data.santri.filter((s) => s.status === 'Aktif');

    /* ================= Data ================= */
    function muat(paksa) {
      const g = generasi;
      App.api.segar('induk', 'induk', {}, (d) => {
        if (g !== generasi) return;
        data = d;
        terima();
      }, {
        paksa,
        gagal: (r) => {
          if (data) return;
          const wadah = form ? form.el : bagianDaftar.querySelector('[data-isi]');
          if (wadah) App.pasang(wadah, ui.galat({ teks: r.message }));
        }
      }).then((r) => {
        if (!r.success || g !== generasi) return;
        segarSelesai = true;
        if (form) gambarForm();
      });
    }

    function terima() {
      if (form) gambarForm();
      gambarIsi();
    }

    /** Terapkan perubahan yang sudah diterima server, lalu cocokkan lagi di belakang. */
    function ubahData(fungsi) {
      generasi++;
      if (data) {
        data = { ...data };
        fungsi(data);
        App.api.setLokal('induk', data);
        gambarIsi();
      }
    }
    const pasangBaris = (d, jenis, baris) => {
      const lama = d[jenis].find((x) => x.id === baris.id);
      d[jenis] = urutData(jenis, [...d[jenis].filter((x) => x.id !== baris.id), { ...lama, ...baris }]);
    };

    /* ================= Daftar ================= */
    const identitas = (b, sub) => ui.identitas({ nama: b.nama, sub, fotoId: b.fotoId });
    const lencanaStatus = (b) => ui.badge(b.status);
    const KOLOM = {
      santri: () => [
        { judul: 'Santri', utama: true, isi: (s) => identitas(s, s.nis ? 'NIS ' + s.nis : 'NIS belum diisi') },
        { judul: 'Halaqah', isi: (s) => nama('halaqah', s.halaqah_id) || '-' },
        { judul: 'Asrama', isi: (s) => nama('asrama', s.asrama_id) || '-' },
        { judul: 'Total Juz', angka: true, isi: (s) => (s.total_juz === '' ? '-' : s.total_juz) },
        { judul: 'Status', isi: lencanaStatus }
      ],
      wali: () => [
        { judul: 'Wali', utama: true, isi: (w) => identitas(w, w.hubungan) },
        { judul: 'Nomor WhatsApp', isi: (w) => w.no_wa },
        { judul: 'Anak', isi: (w) => namaBanyak('santri', w.santri_ids) || '-' }
      ],
      pegawai: () => [
        { judul: 'Pegawai', utama: true, isi: (p) => identitas({ ...p, nama: [p.nama, p.gelar].filter(Boolean).join(', ') }, p.bidang_ajar || p.pendidikan_terakhir || '') },
        { judul: 'Peran', isi: (p) => html`<div class="flex flex-wrap gap-1">${p.peran.map((x) => ui.badge(App.NAMA_PERAN[x] || x, 'ungu'))}</div>` },
        { judul: 'Nomor WhatsApp', isi: (p) => p.no_wa },
        { judul: 'Status', isi: lencanaStatus }
      ],
      halaqah: () => [
        { judul: 'Halaqah', utama: true, isi: (h) => html`<span class="font-semibold">${h.nama}</span>` },
        { judul: 'Ustadz pengampu', isi: (h) => nama('pegawai', h.ustadz_id) || '-' },
        { judul: 'Tahun ajaran', isi: (h) => h.tahun_ajaran || '-' },
        { judul: 'Santri aktif', angka: true, isi: (h) => santriAktif().filter((s) => s.halaqah_id === h.id).length }
      ],
      asrama: () => [
        { judul: 'Asrama', utama: true, isi: (a) => html`<span class="font-semibold">${a.nama}</span>` },
        { judul: 'Pembina', isi: (a) => namaBanyak('pegawai', a.pembina_ids) || '-' },
        { judul: 'Santri aktif', angka: true, isi: (a) => santriAktif().filter((s) => s.asrama_id === a.id).length }
      ],
      jenis: () => [
        { judul: 'Pelanggaran', utama: true, isi: (j) => html`<span class="font-semibold">${j.nama}</span>` },
        { judul: 'Tingkat', isi: (j) => ui.badge(j.kategori) },
        { judul: 'Sanksi baku', isi: (j) => j.sanksi || '-' }
      ]
    };
    const TEKS_CARI = {
      santri: (s) => [s.nama, s.nis, s.panggilan],
      wali: (w) => [w.nama, w.no_wa, namaBanyak('santri', w.santri_ids)],
      pegawai: (p) => [p.nama, p.no_wa],
      halaqah: (h) => [h.nama, nama('pegawai', h.ustadz_id)],
      asrama: (a) => [a.nama, namaBanyak('pegawai', a.pembina_ids)],
      jenis: (j) => [j.nama, j.kategori, j.sanksi]
    };

    const aksiBaris = (b) => html`
      ${tab === 'santri' || tab === 'pegawai'
        ? html`<a href="${ALAMAT}${tab}/${b.id}" class="tombol tombol-garis tombol-kecil">${ui.ikon('pencil', 'size-4')}<span>Ubah</span></a>`
        : html`<button type="button" class="tombol tombol-garis tombol-kecil" data-ubah="${b.id}">${ui.ikon('pencil', 'size-4')}<span>Ubah</span></button>`}
      <button type="button" class="tombol tombol-polos tombol-kecil" data-sembunyikan="${b.id}">${ui.ikon('eye-off', 'size-4')}<span>Sembunyikan</span></button>`;

    const tombolTambah = () => (tab === 'santri' || tab === 'pegawai'
      ? html`<a href="${ALAMAT}${tab}/baru" class="tombol tombol-utama">${ui.ikon('plus')}<span>Tambah</span></a>`
      : html`<button type="button" class="tombol tombol-utama" data-tambah>${ui.ikon('plus')}<span>Tambah</span></button>`);

    function gambarKerangka() {
      const t = TAB[tab];
      const s = saring[tab];
      App.pasang(bagianDaftar, html`${ui.judul('Data Induk')}
        <nav class="tab-bar" aria-label="Jenis data">${Object.entries(TAB).map(([k, x]) => html`
          <a href="${ALAMAT}${k}" class="tab" ${k === tab ? App.mentah('aria-current="page"') : ''}>${x.label}</a>`)}</nav>
        <div class="grid grid-cols-1 gap-3">
          <div data-tertunda></div>
          <div class="bilah-alat">
            ${isianCari(s.q, t.cari)}
            ${t.status ? html`<select class="isian" data-status aria-label="Status">
              <option value="">Semua status</option>${t.status.map((x) => html`<option ${x === s.status ? 'selected' : ''}>${x}</option>`)}</select>` : ''}
            ${t.foto ? html`<label class="keping"><input type="checkbox" class="sr-only" data-tanpa-foto ${s.tanpaFoto ? 'checked' : ''}><span>${ui.ikon('check', 'size-4 centang')}Belum ada foto</span></label>` : ''}
            ${t.tambah ? html`<span class="sm:ml-auto">${tombolTambah()}</span>` : ''}
          </div>
          ${tab === 'wali' ? ui.peringatan('biru', 'Wali baru ditambahkan lewat form santri.') : ''}
          ${tab === 'jenis' ? ui.peringatan('biru', 'Daftar ini dipilih Musyrif saat mencatat pelanggaran. Tingkat Berat menunggu konfirmasi sebelum terlihat wali.') : ''}
          <div data-isi>${ui.memuat(4)}</div>
        </div>`);
      const isian = bagianDaftar.querySelector('[data-cari]');
      const ulang = tunda(() => { s.hal = 1; gambarIsi(); });
      isian.addEventListener('input', () => { s.q = isian.value; ulang(); });
      bagianDaftar.querySelector('[data-status]')?.addEventListener('change', (e) => { s.status = e.target.value; s.hal = 1; gambarIsi(); });
      bagianDaftar.querySelector('[data-tanpa-foto]')?.addEventListener('change', (e) => { s.tanpaFoto = e.target.checked; s.hal = 1; gambarIsi(); });
      // Posisi tab aktif digeser agar terlihat di layar sempit.
      const aktif = bagianDaftar.querySelector('.tab[aria-current]');
      requestAnimationFrame(() => { if (aktif) aktif.parentElement.scrollLeft = aktif.offsetLeft - 16; });
    }

    function gambarTertunda() {
      const wadah = bagianDaftar.querySelector('[data-tertunda]');
      if (!wadah) return;
      App.pasang(wadah, html`${fotoTertunda.map((f, i) => html`
        <div class="peringatan peringatan-kuning flex-wrap items-center" role="status">
          ${ui.ikon('image', 'size-5')}<span class="min-w-0 flex-1">Data ${f.nama} tersimpan, tetapi fotonya belum terunggah.</span>
          <span class="flex gap-2"><button type="button" class="tombol tombol-utama tombol-kecil" data-unggah-ulang="${i}" ${f.jalan ? 'disabled' : ''}>${f.jalan ? 'Mengunggah…' : 'Coba Lagi'}</button>
          <button type="button" class="tombol tombol-polos tombol-kecil" data-abaikan="${i}" ${f.jalan ? 'disabled' : ''}>Abaikan</button></span>
        </div>`)}`);
    }

    function gambarIsi() {
      const wadah = bagianDaftar.querySelector('[data-isi]');
      if (!wadah || !data) return;
      gambarTertunda();
      const s = saring[tab];
      const t = TAB[tab];
      const q = s.q.trim().toLowerCase();
      const semua = data[tab];
      const cocok = semua.filter((b) => (!s.status || b.status === s.status) && (!s.tanpaFoto || !b.fotoId)
        && (!q || TEKS_CARI[tab](b).join(' ').toLowerCase().includes(q)));
      if (!semua.length) {
        App.pasang(wadah, ui.kosong({ ikon: t.ikon, judul: 'Belum ada ' + t.label.toLowerCase(), teks: t.tambah ? 'Tekan Tambah untuk mengisi yang pertama.' : 'Data muncul setelah santri ditambahkan.' }));
      } else if (!cocok.length) {
        App.pasang(wadah, ui.kosong({ ikon: 'search', judul: 'Tidak ada yang cocok', teks: 'Ubah kata pencarian atau filter.' }));
      } else {
        App.pasang(wadah, daftarBerhalaman({ label: 'Daftar ' + t.label.toLowerCase(), kolom: KOLOM[tab](), semua: cocok, halaman: s.hal, aksi: aksiBaris }));
      }
    }

    /* ---------- Sembunyikan: hilang seketika, kembali bila ditolak ---------- */
    function sembunyikan(jenis, b) {
      ui.konfirmasi({
        judul: 'Sembunyikan ' + b.nama + '?',
        teks: 'Data tidak dihapus permanen, hanya tidak ditampilkan lagi.' + (jenis === 'pegawai' || jenis === 'wali' ? ' Akun loginnya dinonaktifkan.' : '')
          + (jenis === 'jenis' ? ' Catatan pelanggaran yang sudah ada tidak berubah.' : ''),
        ya: 'Sembunyikan', bahaya: true,
        lanjut: async () => {
          ubahData((d) => { d[jenis] = d[jenis].filter((x) => x.id !== b.id); });
          const r = await App.api.tulis('indukSembunyikan', { jenis, id: b.id });
          if (!App.sesi.ambil()) return;
          if (r.success) {
            App.api.basi();
            ui.toast(b.nama + ' disembunyikan.');
          } else {
            ubahData((d) => { pasangBaris(d, jenis, b); });
            ui.toast(r.message, 'gagal');
          }
          muat(true);
        }
      });
    }

    /* ---------- Dialog halaqah, kelas, asrama, dan wali ---------- */
    const pengampu = (peran) => data.pegawai.filter((p) => p.peran.includes(peran));
    const DIALOG = {
      halaqah: (b) => ({
        judul: b ? 'Ubah Halaqah' : 'Tambah Halaqah', action: 'halaqahSimpan', wajib: [['nama', 'Nama halaqah wajib diisi.']],
        isi: html`${ui.isian({ id: 'dlg-nama', nama: 'nama', label: 'Nama halaqah', nilai: b?.nama, wajib: true, maks: 60 })}
          ${ui.isian({ id: 'dlg-ustadz_id', nama: 'ustadz_id', label: 'Ustadz pengampu', tipe: 'select', nilai: b?.ustadz_id || '', opsi: opsi(pengampu('ustadz_tahfizh'), 'Belum ditentukan'), bantuan: 'Pilihan berisi pegawai berperan Ustadz Tahfizh.' })}
          ${ui.isian({ id: 'dlg-tahun_ajaran', nama: 'tahun_ajaran', label: 'Tahun ajaran', nilai: b?.tahun_ajaran, maks: 20 })}`
      }),
      asrama: (b) => ({
        judul: b ? 'Ubah Asrama' : 'Tambah Asrama', action: 'asramaSimpan', wajib: [['nama', 'Nama asrama wajib diisi.']],
        isi: html`${ui.isian({ id: 'dlg-nama', nama: 'nama', label: 'Nama asrama', nilai: b?.nama, wajib: true, maks: 60 })}
          ${ui.keping({ nama: 'pembina_ids', label: 'Pembina', terpilih: b?.pembina_ids || [], kosong: 'Belum ada pegawai berperan Musyrif.', opsi: pengampu('musyrif').map((p) => ({ nilai: p.id, label: p.nama })) })}`
      }),
      jenis: (b) => ({
        judul: b ? 'Ubah Jenis Pelanggaran' : 'Tambah Jenis Pelanggaran', action: 'jenisSimpan',
        wajib: [['nama', 'Nama pelanggaran wajib diisi.'], ['kategori', 'Pilih tingkat pelanggaran.']],
        isi: html`${ui.isian({ id: 'dlg-nama', nama: 'nama', label: 'Nama pelanggaran', nilai: b?.nama, wajib: true, maks: 100 })}
          ${ui.isian({ id: 'dlg-kategori', nama: 'kategori', label: 'Tingkat', tipe: 'select', wajib: true, nilai: b?.kategori || '', opsi: [{ nilai: '', label: 'Pilih tingkat' }, ...TINGKAT.map((x) => ({ nilai: x, label: x }))], bantuan: b ? 'Perubahan tingkat berlaku untuk catatan sesudahnya.' : '' })}
          ${ui.isian({ id: 'dlg-sanksi', nama: 'sanksi', label: 'Sanksi baku (opsional)', tipe: 'textarea', nilai: b?.sanksi, maks: 300, bantuan: 'Terisi otomatis saat Musyrif memilih jenis ini, dan masih bisa diubah.' })}`
      }),
      wali: (b) => ({
        judul: 'Ubah Wali', action: 'waliSimpan',
        wajib: [['wali_nama', 'Nama wali wajib diisi.'], ['wali_no_wa', 'Nomor WhatsApp wali wajib diisi.']],
        isi: html`<p class="text-sm text-teks-2">Anak: ${namaBanyak('santri', b.santri_ids) || '-'}</p>
          ${isianWali(b, 'dlg-')}`
      })
    };

    const isianWali = (w, awal = '') => html`
      ${ui.isian({ id: awal + 'wali_nama', nama: 'wali_nama', label: 'Nama wali', nilai: w?.nama, wajib: true, maks: 100 })}
      ${ui.isian({ id: awal + 'wali_hubungan', nama: 'wali_hubungan', label: 'Hubungan', tipe: 'select', nilai: w?.hubungan || 'Ayah', opsi: ['Ayah', 'Ibu', 'Wali'].map((x) => ({ nilai: x, label: x })) })}
      ${ui.isian({ id: awal + 'wali_no_wa', nama: 'wali_no_wa', label: 'Nomor WhatsApp', tipe: 'tel', angka: 'tel', nilai: w?.no_wa, wajib: true, maks: 25, bantuan: 'Dipakai untuk kode OTP dan informasi pondok' })}`;

    function bukaDialog(jenis, b) {
      const d = DIALOG[jenis](b);
      formDialog({
        judul: d.judul, isi: d.isi,
        periksa: (v) => d.wajib.find(([k]) => !String(v[k] || '').trim()),
        kirim: (v, reqId) => App.api.tulis(d.action, { ...v, ...(b ? { id: b.id } : {}) }, { reqId }),
        sukses: (r, v) => {
          const baris = jenis === 'wali'
            ? { id: b.id, nama: v.wali_nama.trim(), hubungan: v.wali_hubungan, no_wa: v.wali_no_wa.trim() }
            : { ...v, id: r.data.id, nama: v.nama.trim(), ...(jenis === 'jenis' ? { sanksi: v.sanksi.trim() } : {}) };
          ubahData((x) => pasangBaris(x, jenis, baris));
          App.api.basi();
          ui.toast('Data tersimpan.');
          muat(true);
        }
      });
    }

    /* ================= Formulir santri dan pegawai ================= */
    function bukaForm(jenis, id) {
      if (form && form.jenis === jenis && form.id === id && form.kotor) return;
      const wadah = document.createElement('div');
      bagianForm.replaceChildren(wadah);
      form = { jenis, id, el: wadah, kotor: false, foto: null, sidik: '' };
      App.pasang(wadah, html`${kepalaForm(jenis, id)}${ui.memuat(3)}`);
      gambarForm();
    }

    const kepalaForm = (jenis, id) => html`
      <a href="${ALAMAT}${jenis}" class="tautan-kembali">${ui.ikon('arrow-left', 'size-4')}<span>${TAB[jenis].label}</span></a>
      ${ui.judul((id === 'baru' ? 'Tambah ' : 'Ubah ') + TAB[jenis].label)}`;

    /** Digambar sekali data tersedia; digambar ulang hanya bila datanya berubah dan belum disentuh. */
    function gambarForm() {
      if (!form || !data || form.kotor || form.mengirim) return;
      const { jenis, id } = form;
      const baris = id === 'baru' ? null : cari(jenis, id);
      if (id !== 'baru' && (!baris || baris._sementara)) {
        if (segarSelesai && !baris) {
          App.pasang(form.el, html`${kepalaForm(jenis, id)}${ui.kosong({ ikon: 'search', judul: 'Data tidak ditemukan', teks: 'Mungkin sudah disembunyikan.' })}`);
          form.sidik = '';
        }
        return;
      }
      const sidik = JSON.stringify(baris || 'baru');
      if (form.sidik === sidik) return;
      form.sidik = sidik;
      form.baris = baris;
      App.pasang(form.el, html`${kepalaForm(jenis, id)}
        <form class="tata-form" novalidate>
          <aside class="kartu kolom-foto" data-foto-form></aside>
          <div class="grid min-w-0 grid-cols-1 gap-4">
            ${jenis === 'santri' ? isiSantri(baris) : isiPegawai(baris)}
          </div>
          <div class="bilah-simpan">
            <div data-pesan></div>
            <div class="flex justify-end gap-3">
              <button type="button" class="tombol tombol-garis flex-1 sm:flex-none" data-batal>Batal</button>
              <button type="submit" class="tombol tombol-utama flex-1 sm:flex-none">${ui.ikon('check')}<span>Simpan</span></button>
            </div>
          </div>
        </form>`);
      const f = form.el.querySelector('form');
      const ini = form;
      gambarFotoForm();
      f.addEventListener('input', (e) => { if (!e.target.matches('[data-saring-wali]')) ini.kotor = true; });
      f.addEventListener('change', (e) => { if (!e.target.matches('[data-saring-wali]')) ini.kotor = true; });
      if (jenis === 'santri') pasangSantri(f, ini);
      else pasangPegawai(f, ini);
    }

    function gambarFotoForm() {
      const wadah = form?.el.querySelector('[data-foto-form]');
      if (!wadah) return;
      const b = form.baris;
      const label = b?.nama || (form.jenis === 'santri' ? 'santri' : 'pegawai');
      App.pasang(wadah, html`
        <h2 class="judul-bagian">Foto</h2>
        ${form.foto ? html`<span class="foto-34 w-40" role="img" aria-label="Foto baru"><img src="${form.foto.url}" alt=""></span>`
          : ui.fotoKotak({ nama: label, fotoId: b?.fotoId, kelas: 'w-40' })}
        ${App.foto.ganti('form:' + form.jenis, label, !!(form.foto || b?.fotoId))}
        <p class="text-center text-sm text-teks-2">${form.foto ? 'Foto diunggah saat Anda menekan Simpan.' : 'Format JPG atau PNG, latar polos, wajah jelas.'}</p>`);
    }

    App.foto.terima('form', (berkas, [jenis], input) => {
      const ini = form;
      if (!ini || ini.jenis !== jenis) return;
      return App.aturFoto(berkas, {
        nama: ini.el.querySelector('[name="nama"]')?.value || '', tombolSimpan: 'Pakai Foto',
        simpan: async (hasil) => {
          if (form === ini) { ini.foto = hasil; ini.kotor = true; gambarFotoForm(); }
          return { success: true };
        },
        ulangi: () => input.click()
      });
    });

    const kartu = (judul, isi, atribut = '') => html`<section class="kartu grid grid-cols-1 gap-4" ${App.mentah(atribut)}><h2 class="judul-bagian">${judul}</h2>${isi}</section>`;
    const dua = (isi) => html`<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">${isi}</div>`;

    /* ---------- Santri ---------- */
    const labelWali = (w) => {
      const anak = namaBanyak('santri', w.santri_ids);
      return w.nama + ' (' + w.hubungan + ')' + (anak ? ' · anak: ' + anak : '');
    };
    const opsiWali = (q, terpilih) => data.wali
      .filter((w) => w.id === terpilih || !q || labelWali(w).toLowerCase().includes(q))
      .map((w) => ({ nilai: w.id, label: labelWali(w) }));

    const isiSantri = (s) => {
      const waliId = s?.wali_id && cari('wali', s.wali_id) ? s.wali_id : '';
      const lama = !!waliId;
      return html`
        ${kartu('Identitas', dua(html`
          ${ui.isian({ id: 'nama', label: 'Nama lengkap', nilai: s?.nama, wajib: true, maks: 100 })}
          ${ui.isian({ id: 'panggilan', label: 'Nama panggilan', nilai: s?.panggilan, maks: 40 })}
          ${ui.isian({ id: 'nis', label: 'NIS', nilai: s?.nis, maks: 30 })}
          ${ui.isian({ id: 'angkatan', label: 'Angkatan', nilai: s?.angkatan, maks: 20 })}
          ${ui.isian({ id: 'tempat_lahir', label: 'Tempat lahir', nilai: s?.tempat_lahir, maks: 60 })}
          ${ui.isian({ id: 'tgl_lahir', label: 'Tanggal lahir', tipe: 'date', nilai: s?.tgl_lahir })}
          <div class="sm:col-span-2">${ui.isian({ id: 'alamat', label: 'Alamat', tipe: 'textarea', nilai: s?.alamat, maks: 300 })}</div>
          ${ui.isian({ id: 'status', label: 'Status', tipe: 'select', nilai: s?.status || 'Aktif', opsi: TAB.santri.status.map((x) => ({ nilai: x, label: x })) })}
          ${ui.isian({ id: 'total_juz', label: 'Total juz', tipe: 'number', angka: 'numeric', nilai: s ? s.total_juz : 0 })}`))}
        ${kartu('Penempatan', html`
          ${dua(html`
            ${ui.isian({ id: 'halaqah_id', label: 'Halaqah', tipe: 'select', nilai: s?.halaqah_id || '', opsi: opsi(data.halaqah, 'Belum ditentukan') })}
            ${ui.isian({ id: 'asrama_id', label: 'Asrama', tipe: 'select', nilai: s?.asrama_id || '', opsi: opsi(data.asrama, 'Belum ditentukan') })}`)}
          <div><span class="label-isian">Kelas kitab</span>
            <p class="text-sm" data-kelas-santri>${(s?.kelas_ids || []).map((id) => (data.kelas.find((k) => k.id === id) || {}).nama).filter(Boolean).join(', ') || 'Belum masuk kelas.'}</p>
            <p class="mt-1 text-sm text-teks-2">Kelas kitab diatur di menu Supreme.</p></div>`)}
        ${kartu('Wali', html`
          ${data.wali.length ? html`<div class="pilih-unit" role="radiogroup" aria-label="Cara mengisi wali">
            <label><input type="radio" name="wali_mode" value="baru" class="sr-only" ${lama ? '' : 'checked'}><span>Wali baru</span></label>
            <label><input type="radio" name="wali_mode" value="lama" class="sr-only" ${lama ? 'checked' : ''}><span>Wali yang sudah ada</span></label>
          </div>` : ''}
          <div class="grid grid-cols-1 gap-4" data-wali="baru" ${lama ? 'hidden' : ''}>${isianWali(null)}</div>
          <div class="grid grid-cols-1 gap-4" data-wali="lama" ${lama ? '' : 'hidden'}>
            ${data.wali.length > 8 ? html`<input type="search" class="isian" data-saring-wali placeholder="Cari nama wali atau anak" aria-label="Cari nama wali atau anak">` : ''}
            ${ui.isian({ id: 'wali_id', label: 'Pilih wali', tipe: 'select', nilai: waliId, opsi: [{ nilai: '', label: 'Pilih wali' }, ...opsiWali('', waliId)], bantuan: 'Kakak adik memakai satu akun wali. Data wali diubah lewat tab Wali.' })}
          </div>`)}`;
    };

    function pasangSantri(f, ini) {
      f.querySelectorAll('input[name="wali_mode"]').forEach((r) => r.addEventListener('change', () => {
        f.querySelectorAll('[data-wali]').forEach((d) => { d.hidden = d.dataset.wali !== r.value; });
      }));
      const saringWali = f.querySelector('[data-saring-wali]');
      saringWali?.addEventListener('input', tunda(() => {
        const pilih = f.querySelector('#wali_id');
        const nilai = pilih.value;
        const daftar = opsiWali(saringWali.value.trim().toLowerCase(), nilai);
        App.pasang(pilih, html`<option value="">${daftar.length ? 'Pilih wali' : 'Tidak ada yang cocok'}</option>${daftar.map((o) => html`<option value="${o.nilai}" ${o.nilai === nilai ? 'selected' : ''}>${o.label}</option>`)}`);
      }));
      pasangSimpan(f, ini, {
        action: 'santriSimpan',
        periksa: (v) => {
          if (!v.nama.trim()) return ['nama', 'Nama lengkap wajib diisi.'];
          if (v.wali_mode === 'lama') return v.wali_id ? null : ['wali_id', 'Pilih wali.'];
          if (!v.wali_nama.trim()) return ['wali_nama', 'Nama wali wajib diisi.'];
          if (!v.wali_no_wa.trim()) return ['wali_no_wa', 'Nomor WhatsApp wali wajib diisi.'];
          return null;
        },
        data: ({ wali_mode: mode, ...v }) => v,
        baris: (v, id) => ({
          id, nis: v.nis.trim(), nama: v.nama.trim(), panggilan: v.panggilan.trim(), tempat_lahir: v.tempat_lahir.trim(), tgl_lahir: v.tgl_lahir,
          alamat: v.alamat.trim(), angkatan: v.angkatan.trim(), status: v.status, total_juz: v.total_juz === '' ? '' : Number(v.total_juz),
          halaqah_id: v.halaqah_id, asrama_id: v.asrama_id, kelas_ids: ini.baris?.kelas_ids || [], fotoId: ini.baris?.fotoId || '',
          // Wali baru belum punya id di perangkat; formulir menunggu data server.
          wali_id: v.wali_id || '', _sementara: !v.wali_id
        })
      });
    }

    /* ---------- Pegawai ---------- */
    const lain = (id) => (data.pegawai.filter((p) => p.id === id)[0] || {}).nama || '';
    const isiPegawai = (p) => {
      const peran = p?.peran || [];
      const milik = p?.id || '';
      const penugasan = (nilai, label, kunci, daftar, pemegang, kosong) => html`
        <div data-tugas="${nilai}" ${peran.includes(nilai) ? '' : 'hidden'}>
          ${ui.keping({ nama: kunci, label, terpilih: p?.[kunci] || [], kosong, opsi: daftar.map((x) => ({ nilai: x.id, label: x.nama, ket: pemegang(x) })) })}
        </div>`;
      return html`
        ${kartu('Biodata', dua(html`
          ${ui.isian({ id: 'nama', label: 'Nama lengkap', nilai: p?.nama, wajib: true, maks: 100, bantuan: 'Tanpa gelar.' })}
          ${ui.isian({ id: 'gelar', label: 'Gelar', nilai: p?.gelar, maks: 40 })}
          ${ui.isian({ id: 'tempat_lahir', label: 'Tempat lahir', nilai: p?.tempat_lahir, maks: 60 })}
          ${ui.isian({ id: 'tgl_lahir', label: 'Tanggal lahir', tipe: 'date', nilai: p?.tgl_lahir })}
          <div class="sm:col-span-2">${ui.isian({ id: 'alamat', label: 'Alamat', tipe: 'textarea', nilai: p?.alamat, maks: 300 })}</div>
          ${ui.isian({ id: 'no_wa', label: 'Nomor WhatsApp', tipe: 'tel', angka: 'tel', nilai: p?.no_wa, wajib: true, maks: 25, bantuan: 'Dipakai untuk kode OTP dan informasi pondok' })}
          ${ui.isian({ id: 'pendidikan_terakhir', label: 'Pendidikan terakhir', nilai: p?.pendidikan_terakhir, maks: 100 })}
          ${ui.isian({ id: 'hafalan_juz', label: 'Hafalan (juz)', tipe: 'number', angka: 'numeric', nilai: p?.hafalan_juz ?? '' })}
          ${ui.isian({ id: 'bidang_ajar', label: 'Bidang ajar', nilai: p?.bidang_ajar, maks: 100 })}
          ${ui.isian({ id: 'tgl_bergabung', label: 'Tanggal bergabung', tipe: 'date', nilai: p?.tgl_bergabung })}
          ${ui.isian({ id: 'status', label: 'Status', tipe: 'select', nilai: p?.status || 'Aktif', opsi: TAB.pegawai.status.map((x) => ({ nilai: x, label: x })) })}`))}
        ${kartu('Peran', html`
          ${ui.keping({ nama: 'peran', label: 'Boleh lebih dari satu', terpilih: peran, wajib: true, opsi: PERAN.map((x) => ({ nilai: x, label: App.NAMA_PERAN[x] })) })}
          <div data-tugas="musyrif" ${peran.includes('musyrif') ? '' : 'hidden'}>
            ${ui.isian({ id: 'santri_id', label: 'Santri terkait', tipe: 'select', nilai: p?.santri_id || '', opsi: opsi(data.santri.filter((s) => s.status === 'Aktif' || s.id === p?.santri_id), 'Bukan santri', (s) => s.nama + (s.nis ? ' (' + s.nis + ')' : '')), bantuan: 'Isi bila musyrif ini juga santri. Profilnya memakai foto santri tersebut.' })}
          </div>`)}
        ${kartu('Penugasan', html`
          <p class="text-sm text-teks-2" data-tanpa-tugas>Pilih peran Ustadz Tahfizh atau Musyrif untuk mengatur penugasan. Ustadz Taklim dan Mudir dibuat di menu Supreme.</p>
          ${penugasan('ustadz_tahfizh', 'Halaqah', 'halaqah_ids', data.halaqah, (h) => (h.ustadz_id && h.ustadz_id !== milik ? 'Dipegang ' + lain(h.ustadz_id) : ''), 'Belum ada halaqah.')}
          ${penugasan('musyrif', 'Asrama', 'asrama_ids', data.asrama, (a) => namaBanyak('pegawai', a.pembina_ids.filter((x) => x !== milik)), 'Belum ada asrama.')}`)}`;
    };

    function pasangPegawai(f, ini) {
      const atur = () => {
        const dipilih = ui.nilaiForm(f).peran;
        f.querySelectorAll('[data-tugas]').forEach((d) => { d.hidden = !dipilih.includes(d.dataset.tugas); });
        f.querySelector('[data-tanpa-tugas]').hidden = ['ustadz_tahfizh', 'musyrif'].some((x) => dipilih.includes(x));
        // Akun dibuat otomatis untuk pegawai aktif yang punya portal dan belum punya akun.
        const punyaAkun = ini.baris && berportal(ini.baris.peran);
        const buat = !punyaAkun && berportal(dipilih) && f.querySelector('#status').value === 'Aktif';
        const tulisan = f.querySelector('[type="submit"] span');
        if (tulisan && tulisan.textContent !== 'Kirim Ulang') tulisan.textContent = buat ? 'Simpan dan Buat Akun' : 'Simpan';
      };
      f.addEventListener('change', (e) => { if (e.target.name === 'peran' || e.target.name === 'status') atur(); });
      atur();
      pasangSimpan(f, ini, {
        action: 'pegawaiSimpan',
        periksa: (v) => {
          if (!v.nama.trim()) return ['nama', 'Nama lengkap wajib diisi.'];
          if (!v.no_wa.trim()) return ['no_wa', 'Nomor WhatsApp wajib diisi.'];
          if (!v.peran.length) return ['peran', 'Pilih minimal satu peran.'];
          return null;
        },
        data: (v) => v,
        baris: (v, id) => ({
          id, nama: v.nama.trim(), gelar: v.gelar.trim(), tempat_lahir: v.tempat_lahir.trim(), tgl_lahir: v.tgl_lahir, alamat: v.alamat.trim(),
          no_wa: v.no_wa.trim(), pendidikan_terakhir: v.pendidikan_terakhir.trim(), hafalan_juz: v.hafalan_juz === '' ? '' : Number(v.hafalan_juz),
          bidang_ajar: v.bidang_ajar.trim(), tgl_bergabung: v.tgl_bergabung, status: v.status, santri_id: v.santri_id || '', peran: v.peran,
          halaqah_ids: v.halaqah_ids || [], kelas_ids: [], asrama_ids: v.asrama_ids || [], fotoId: ini.baris?.fotoId || ''
        })
      });
    }

    /* ---------- Simpan formulir ---------- */
    function pasangSimpan(f, ini, def) {
      const batal = f.querySelector('[data-batal]');
      const keluar = () => {
        if (form === ini) form = null;
        App.router.ke(ALAMAT + ini.jenis);
      };
      batal.addEventListener('click', () => {
        if (!ini.kotor) return keluar();
        ui.konfirmasi({ judul: 'Buang isian?', teks: 'Perubahan yang belum disimpan akan hilang.', ya: 'Buang', bahaya: true, lanjut: keluar });
      });
      pasangKirim({
        form: f, lain: [batal],
        periksa: (v) => def.periksa({ wali_nama: '', wali_no_wa: '', ...v }),
        kirim: async (v, reqId) => {
          ini.mengirim = true;
          const r = await App.api.tulis(def.action, { ...def.data(v), ...(ini.id === 'baru' ? {} : { id: ini.id }) }, { reqId });
          ini.mengirim = false;
          return r;
        },
        sukses: (r, v) => {
          const baris = def.baris(v, r.data.id);
          const foto = ini.foto;
          const tampil = form === ini && f.offsetParent !== null;
          if (form === ini) form = null;
          segarSelesai = false;
          ubahData((d) => pasangBaris(d, ini.jenis, baris));
          App.api.basi();
          ui.toast('Data ' + baris.nama + ' tersimpan.');
          if (tampil) App.router.ke(ALAMAT + ini.jenis);
          if (r.data.akunBaru) kartuAkun(r.data.akunBaru);
          if (foto) unggah({ jenis: ini.jenis, id: r.data.id, nama: baris.nama, hasil: foto, reqId: App.api.idUnik() });
          else muat(true);
        }
      });
    }

    /* ---------- Unggah foto setelah data tersimpan ---------- */
    async function unggah(tugas) {
      tugas.jalan = true;
      gambarTertunda();
      const r = await App.unggahFoto(tugas.jenis, tugas.id, tugas.hasil, tugas.reqId);
      if (!App.sesi.ambil()) return;
      tugas.jalan = false;
      const i = fotoTertunda.indexOf(tugas);
      if (r.success && i !== -1) fotoTertunda.splice(i, 1);
      if (!r.success) {
        if (i === -1) fotoTertunda.push(tugas);
        ui.toast('Foto ' + tugas.nama + ' belum terunggah. ' + r.message, 'gagal');
      }
      gambarTertunda();
      muat(true);
    }

    document.addEventListener('lptq:foto', (e) => {
      const { jenis, id, fotoId } = e.detail;
      if (el.isConnected && data && cari(jenis, id)) ubahData((d) => pasangBaris(d, jenis, { id, fotoId }));
    });
    window.addEventListener('beforeunload', (e) => { if (el.isConnected && form?.kotor) e.preventDefault(); });

    bagianDaftar.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t || t.disabled) return;
      if (t.dataset.halamanKe) { saring[tab].hal = Number(t.dataset.halamanKe); gambarIsi(); return; }
      if (t.hasAttribute('data-tambah')) { if (data) bukaDialog(tab, null); return; }
      if (t.dataset.ubah) { const b = cari(tab, t.dataset.ubah); if (b) bukaDialog(tab, b); return; }
      if (t.dataset.sembunyikan) { const b = cari(tab, t.dataset.sembunyikan); if (b) sembunyikan(tab, b); return; }
      if (t.dataset.unggahUlang) { unggah(fotoTertunda[Number(t.dataset.unggahUlang)]); return; }
      if (t.dataset.abaikan) { fotoTertunda.splice(Number(t.dataset.abaikan), 1); gambarTertunda(); }
    });

    return {
      tampil(sisa = []) {
        const [t = tab || 'santri', rinci = ''] = sisa;
        if (!TAB[t]) return App.router.ke(ALAMAT + 'santri');
        const diForm = !!rinci && (t === 'santri' || t === 'pegawai');
        if (tab !== t) {
          tab = t;
          gambarKerangka();
        }
        bagianDaftar.hidden = diForm;
        bagianForm.hidden = !diForm;
        if (diForm) bukaForm(t, rinci);
        else if (form && !form.kotor) {
          form = null;
          bagianForm.replaceChildren();
        }
        gambarIsi();
        muat(false);
      }
    };
  };
})();
