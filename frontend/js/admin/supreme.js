/* Admin Putra: mengelola Supreme (pengurus Taklim dan Mudir, Kelas Kitab beserta anggotanya, absen dan catatan Taklim,
   status sambungan) lewat token delegasi 15 menit. Admin Putri tidak punya menu ini. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const { daftarBerhalaman, isianCari, tunda, kartuAkun, formDialog } = App.adminUmum;
  const ALAMAT = '#/admin/supreme';
  const MAKS_HARI = 93; // sama dengan batas server
  const SEGAR = 60000; // selama ini data yang sudah dimuat dipakai tanpa memanggil server
  const OPS = { unit: 'supreme', delegasi: true };
  const baca = (action, data) => App.api.baca(action, data || {}, OPS);
  const tulis = (action, data, reqId) => App.api.tulis(action, data, { ...OPS, reqId });

  const TAB = {
    pengurus: { label: 'Pengurus', ikon: 'users' },
    kelas: { label: 'Kelas Kitab', ikon: 'library' },
    absen: { label: 'Absen Taklim', ikon: 'calendar-check' },
    catatan: { label: 'Catatan Taklim', ikon: 'notebook-pen' },
    sambungan: { label: 'Sambungan', ikon: 'refresh-cw' }
  };
  const PERAN_SUPREME = ['mudir', 'ustadz_taklim'];
  const UNIT = { putra: 'Putra', putri: 'Putri' };
  /** "putra:abc" menjadi "Putra"; dipakai untuk menandai asal santri di daftar gabungan. */
  const asal = (id) => UNIT[String(id).split(':')[0]] || '';

  // Ikon diberikan oleh pemanggil (lewat ui.ikon dengan nama literal) supaya pembangun ikon (tools/build.js) menemukannya.
  // kunci adalah nama atribut data-* yang tetap (bukan masukan pengguna); id dan aria dilewatkan lewat html sehingga ter-escape.
  const tombolKecil = (kunci, id, label, ikonEl, varian = 'garis', aria = '') =>
    html`<button type="button" class="tombol tombol-${varian} tombol-kecil" ${App.mentah('data-' + kunci)}="${id}" ${aria ? html`aria-label="${aria}"` : ''}>${ikonEl}<span>${label}</span></button>`;

  App.adminSupreme = (el) => {
    if (App.sesi.ambil()?.unit !== 'putra') {
      App.pasang(el, html`${ui.judul('Supreme')}${ui.kosong({ ikon: 'landmark', judul: 'Hanya untuk Admin Putra', teks: 'Pengelolaan Supreme dilakukan oleh Admin Putra.' })}`);
      return { tampil() {} };
    }
    let tab = 'pengurus';
    let data = null;          // supremeData
    let santri = null;        // supremeSantri (dimuat saat dibutuhkan)
    let rekap = null;         // hasil rekapAkademik untuk tab absen/catatan
    let kunciRekap = '';
    let waktuData = 0;
    let waktuRekap = 0;
    const sampai = A.hariIni();
    const saring = { dari: A.geserHari(sampai, -31), sampai, q: '', hal: 1 };
    let cari = '';

    App.pasang(el, html`${ui.judul('Supreme')}
      <p class="text-sm text-teks-2">Mudir dan guru Taklim, kelas kitab, serta absen Taklim yang berlaku untuk santri Putra dan Putri.</p>
      <nav class="tab-bar" aria-label="Bagian Supreme"></nav>
      <div class="grid grid-cols-1 gap-3">
        <div class="flex flex-wrap items-end gap-3" data-saringan hidden>${A.rentang(saring.dari, saring.sampai)}<div class="grow" data-wadah-cari></div></div>
        <div class="flex flex-wrap items-end gap-3" data-cari-biasa><div class="grow" data-wadah-cari-biasa></div><div data-tombol-tambah></div></div>
        <div class="grid grid-cols-1 gap-3" data-hasil>${ui.memuat(3)}</div>
      </div>`);
    const hasil = el.querySelector('[data-hasil]');
    const bagian = (n) => el.querySelector('[data-' + n + ']');

    /* ---------- Pemuatan ---------- */
    const galatMuat = (r) => App.pasang(hasil, ui.galat({ teks: r.message, aksi: 'supreme-muat' }));
    async function muatData(paksa) {
      if (data && !paksa && Date.now() - waktuData < SEGAR) return gambar();
      if (!data) App.pasang(hasil, ui.memuat(3));
      const r = await baca('supremeData');
      if (!App.sesi.ambil()) return;
      if (!r.success) { if (!data) galatMuat(r); else ui.toast(r.message, 'gagal'); return; }
      data = r.data;
      waktuData = Date.now();
      if (tab === 'pengurus' || tab === 'kelas' || tab === 'sambungan') gambar();
    }
    async function muatRekap(paksa) {
      const kunci = tab + ':' + saring.dari + ':' + saring.sampai;
      if (kunci === kunciRekap && rekap && !paksa && Date.now() - waktuRekap < SEGAR) return gambar();
      if (kunci !== kunciRekap) { rekap = null; App.pasang(hasil, ui.memuat(3)); }
      kunciRekap = kunci;
      const r = await baca('rekapAkademik', { jenis: tab, dari: saring.dari, sampai: saring.sampai });
      if (kunci !== kunciRekap || !App.sesi.ambil()) return;
      if (!r.success) { App.pasang(hasil, ui.galat({ teks: r.message, aksi: 'supreme-muat' })); return; }
      rekap = r.data;
      waktuRekap = Date.now();
      gambar();
    }
    const muat = () => (tab === 'absen' || tab === 'catatan' ? muatRekap(true) : muatData(true));

    /* ---------- Tampilan ---------- */
    const KOLOM = {
      pengurus: [
        { judul: 'Nama', utama: true, isi: (p) => html`<strong>${p.nama}</strong>${p.gelar ? html`<span class="block text-teks-2">${p.gelar}</span>` : ''}` },
        { judul: 'Peran', isi: (p) => html`<span class="flex flex-wrap gap-1">${p.peran.map((x) => ui.badge(App.NAMA_PERAN[x] || x, 'ungu'))}</span>` },
        { judul: 'Status', isi: (p) => ui.badge(p.status, p.status === 'Aktif' ? 'hijau' : 'abu') },
        { judul: 'Akun', isi: (p) => (p.akun ? html`${p.akun.username}<span class="block text-teks-2">${p.akun.aktif ? 'Aktif' : 'Nonaktif'}${p.akun.wajibGanti ? ' · belum ganti password' : ''}</span>` : '-') }],
      kelas: [
        { judul: 'Kelas', utama: true, isi: (k) => html`<strong>${k.nama}</strong>${k.level ? html`<span class="block text-teks-2">${k.level}</span>` : ''}` },
        { judul: 'Pengajar', isi: (k) => k.pengajar || '-' },
        { judul: 'Anggota', angka: true, isi: (k) => html`${k.anggota.length}<span class="block text-teks-2">Putra ${k.anggota.filter((a) => asal(a.id) === 'Putra').length} · Putri ${k.anggota.filter((a) => asal(a.id) === 'Putri').length}</span>` }],
      absen: [
        { judul: 'Kelas', utama: true, isi: (b) => html`<strong>${b.kelas}</strong><span class="block text-teks-2">${b.materi}</span>` },
        { judul: 'Tanggal', isi: (b) => A.tanggal(b.tanggal) + ' · ' + b.sesi },
        { judul: 'Kehadiran', isi: (b) => A.teksAbsen(A.hitungAbsen(b.absen.map((a) => a[1]))) },
        { judul: 'Pengisi', isi: (b) => b.penulis }],
      catatan: [
        { judul: 'Santri', utama: true, isi: (b) => html`<strong>${b.santri}</strong><span class="block text-teks-2">${asal(b.santriId)}</span><span class="line-clamp-2 block text-teks-2">${b.isi}</span>` },
        { judul: 'Tanggal', isi: (b) => A.tanggal(b.tanggal) },
        { judul: 'Sifat', isi: (b) => ui.badge(b.sifat) },
        { judul: 'Penulis', isi: (b) => b.penulis }]
    };
    const CARI = {
      pengurus: (p) => [p.nama, p.no_wa, p.akun?.username, ...p.peran.map((x) => App.NAMA_PERAN[x])],
      kelas: (k) => [k.nama, k.level, k.pengajar],
      absen: (b) => [b.kelas, b.materi, b.penulis],
      catatan: (b) => [b.santri, b.isi, b.penulis]
    };
    const sebutan = (b) => (tab === 'absen' ? 'absen ' + b.kelas + ' sesi ' + b.sesi : 'catatan ' + b.santri) + ', ' + A.tanggal(b.tanggal);

    function gambar() {
      const q = cari.trim().toLowerCase();
      if (tab === 'sambungan') return gambarSambungan();
      const sumber = tab === 'pengurus' ? data?.pegawai : tab === 'kelas' ? data?.kelas : rekap?.baris;
      if (!sumber) return;
      const daftar = sumber.filter((x) => !q || CARI[tab](x).some((t) => String(t || '').toLowerCase().includes(q)));
      if (!daftar.length) {
        App.pasang(hasil, ui.kosong({
          ikon: TAB[tab].ikon, judul: q ? 'Tidak ada yang cocok' : 'Belum ada data',
          teks: q ? 'Ubah kata pencarian.' : tab === 'pengurus' ? 'Tambahkan Mudir atau guru Taklim.' : tab === 'kelas' ? 'Buat kelas kitab lebih dulu.' : 'Tidak ada isian pada rentang tanggal ini.'
        }));
        return;
      }
      App.pasang(hasil, daftarBerhalaman({
        semua: daftar, halaman: saring.hal, label: TAB[tab].label, kolom: KOLOM[tab],
        aksi: (b) => {
          if (tab === 'pengurus') {
            return html`${tombolKecil('ubah', b.id, 'Ubah', ui.ikon('pencil', 'size-4'))}
              ${b.akun ? tombolKecil('reset', b.akun.id, 'Reset Password', ui.ikon('key-round', 'size-4'), 'polos') : ''}`;
          }
          if (tab === 'kelas') {
            return html`${tombolKecil('ubah', b.id, 'Ubah', ui.ikon('pencil', 'size-4'))}
              ${tombolKecil('anggota', b.id, 'Anggota', ui.ikon('users', 'size-4'), 'polos')}
              ${tombolKecil('hapus', b.id, 'Sembunyikan', ui.ikon('eye-off', 'size-4'), 'polos')}`;
          }
          return html`${tab === 'absen' ? tombolKecil('koreksi', b.id, 'Koreksi', ui.ikon('pencil', 'size-4'), 'garis', 'Koreksi ' + sebutan(b)) : ''}
            ${tombolKecil('sembunyi', b.id, 'Sembunyikan', ui.ikon('eye-off', 'size-4'), 'polos', 'Sembunyikan ' + sebutan(b))}`;
        }
      }));
    }

    function gambarSambungan() {
      if (!data) return;
      const s = data.sinkron;
      const baik = s.menunggu === 0;
      App.pasang(hasil, html`
        <section class="kartu grid gap-3" aria-label="Status sinkron Taklim">
          <h2 class="text-lg font-semibold">Sinkron absen dan kelas ke unit</h2>
          ${baik
    ? ui.peringatan('biru', 'Semua absen, catatan, dan kelas sudah sampai di Putra dan Putri.')
    : ui.peringatan('kuning', s.menunggu + ' pembaruan menunggu dikirim (Putra ' + s.perUnit.putra + ', Putri ' + s.perUnit.putri + '). Dicoba otomatis tiap 5 menit.')}
          ${s.galat ? html`<p class="text-sm text-teks-2">Kendala terakhir: ${s.galat}</p>` : ''}
          ${s.terakhir ? html`<p class="text-sm text-teks-2">Aktivitas sinkron terakhir: ${s.terakhir.slice(0, 16).replace('T', ' ')}</p>` : ''}
          <div>${ui.tombol({ label: 'Kirim Sekarang', ikon: 'refresh-cw', aksi: 'supreme-sinkron' })}</div>
        </section>
        <p class="text-sm text-teks-2">Absen tersimpan lebih dulu di Supreme. Bila Putra atau Putri sedang tidak terjangkau, kiriman ditahan dan dicoba lagi tanpa membuat data ganda.</p>`);
    }

    /* ---------- Pengurus ---------- */
    function dialogPengurus(p) {
      formDialog({
        judul: p ? 'Ubah Pengurus' : 'Tambah Pengurus', simpan: p ? 'Simpan' : 'Simpan dan Buat Akun',
        isi: html`${ui.isian({ id: 'sp-nama', nama: 'nama', label: 'Nama lengkap', nilai: p?.nama, wajib: true, maks: 100 })}
          ${ui.isian({ id: 'sp-gelar', nama: 'gelar', label: 'Gelar (opsional)', nilai: p?.gelar, maks: 40 })}
          ${ui.isian({ id: 'sp-no_wa', nama: 'no_wa', label: 'Nomor WhatsApp', tipe: 'tel', angka: 'tel', nilai: p?.no_wa, wajib: true, maks: 25, bantuan: 'Dipakai untuk kode OTP.' })}
          ${ui.isian({ id: 'sp-status', nama: 'status', label: 'Status', tipe: 'select', nilai: p?.status || 'Aktif', opsi: ['Aktif', 'Nonaktif'].map((x) => ({ nilai: x, label: x })) })}
          ${ui.keping({ nama: 'peran', label: 'Peran (boleh lebih dari satu)', terpilih: p?.peran || [], wajib: true, opsi: PERAN_SUPREME.map((x) => ({ nilai: x, label: App.NAMA_PERAN[x] })) })}`,
        periksa: (v) => {
          if (!v.nama.trim()) return ['nama', 'Nama lengkap wajib diisi.'];
          if (!v.no_wa.trim()) return ['no_wa', 'Nomor WhatsApp wajib diisi.'];
          if (!v.peran.length) return ['peran', 'Pilih minimal satu peran.'];
          return null;
        },
        kirim: (v, reqId) => tulis('supremePegawaiSimpan', { id: p?.id || '', nama: v.nama.trim(), gelar: v.gelar.trim(), no_wa: v.no_wa.trim(), status: v.status, peran: v.peran }, reqId),
        sukses: (r, v) => {
          ui.toast('Pengurus tersimpan.');
          if (r.data.akunBaru) kartuAkun({ ...r.data.akunBaru, unit: 'supreme' });
          muatData(true);
        }
      });
    }

    function resetPassword(akunId) {
      const p = data.pegawai.find((x) => x.akun && x.akun.id === akunId);
      ui.konfirmasi({
        judul: 'Reset password ' + (p ? p.nama : '') + '?', teks: 'Password lama tidak berlaku lagi dan akun ini keluar dari semua perangkat.', ya: 'Reset Password',
        lanjut: async () => {
          const reqId = App.api.idUnik();
          const r = await tulis('akunReset', { id: akunId }, reqId);
          if (!App.sesi.ambil()) return;
          if (r.success) { kartuAkun({ ...r.data, unit: 'supreme' }); muatData(true); } else ui.toast(r.message, 'gagal');
        }
      });
    }

    /* ---------- Kelas dan anggota ---------- */
    function dialogKelas(k) {
      const pengajar = data.pegawai.filter((p) => p.status === 'Aktif' && p.peran.includes('ustadz_taklim'));
      formDialog({
        judul: k ? 'Ubah Kelas Kitab' : 'Tambah Kelas Kitab', simpan: 'Simpan',
        isi: html`${ui.isian({ id: 'sk-nama', nama: 'nama', label: 'Nama kelas', nilai: k?.nama, wajib: true, maks: 60 })}
          ${ui.isian({ id: 'sk-level', nama: 'level', label: 'Level (opsional)', nilai: k?.level, maks: 40 })}
          ${ui.isian({ id: 'sk-pengajar_id', nama: 'pengajar_id', label: 'Pengajar', tipe: 'select', nilai: k?.pengajar_id || '', opsi: [{ nilai: '', label: 'Belum ditentukan' }, ...pengajar.map((p) => ({ nilai: p.id, label: p.nama }))], bantuan: 'Pilihan berisi pengurus berperan Ustadz Taklim.' })}`,
        periksa: (v) => (v.nama.trim() ? null : ['nama', 'Nama kelas wajib diisi.']),
        kirim: (v, reqId) => tulis('supremeKelasSimpan', { id: k?.id || '', nama: v.nama.trim(), level: v.level.trim(), pengajar_id: v.pengajar_id }, reqId),
        sukses: () => { ui.toast('Kelas tersimpan.'); muatData(true); }
      });
    }

    async function dialogAnggota(k) {
      const d = ui.dialog({ judul: 'Anggota ' + k.nama, tahan: true, isi: ui.memuat(3) });
      const r = await baca('supremeSantri', { segar: true });
      if (!d.isConnected) return;
      ui.tutupDialog();
      if (!r.success) { ui.toast(r.message, 'gagal'); return; }
      santri = r.data;
      const galat = santri.galat || {};
      const terpilih = new Set(k.anggota.map((a) => a.id));
      // Unit yang tidak terjangkau: anggota lama tetap ditampilkan agar tidak terhapus tanpa sengaja.
      const opsi = (u) => (galat[u]
        ? k.anggota.filter((a) => asal(a.id) === UNIT[u]).map((a) => ({ nilai: a.id, label: a.nama }))
        : (santri[u] || []).map((s) => ({ nilai: u + ':' + s.id, label: s.nama + (s.nis ? ' (' + s.nis + ')' : '') })));
      formDialog({
        judul: 'Anggota ' + k.nama, simpan: 'Simpan Anggota',
        isi: html`${['putra', 'putri'].map((u) => html`
          ${galat[u] ? ui.peringatan('kuning', 'Unit ' + UNIT[u] + ' tidak terjangkau. Anggota ' + UNIT[u] + ' yang sudah ada dipertahankan; penambahan menunggu unit tersambung.') : ''}
          ${ui.keping({ nama: 'anggota_' + u, label: 'Santri ' + UNIT[u], terpilih: [...terpilih].filter((id) => id.startsWith(u + ':')), kosong: 'Belum ada santri aktif.', opsi: opsi(u) })}`)}`,
        kirim: (v, reqId) => tulis('supremeAnggotaSimpan', { kelas_id: k.id, anggota: [...(v.anggota_putra || []), ...(v.anggota_putri || [])] }, reqId),
        sukses: () => { ui.toast('Anggota kelas tersimpan.'); muatData(true); }
      });
    }

    function sembunyikanKelas(k) {
      ui.konfirmasi({
        judul: 'Sembunyikan kelas ' + k.nama + '?', teks: 'Kelas kosong tidak tampil lagi. Riwayat absen tetap tersimpan.', ya: 'Sembunyikan',
        lanjut: async () => {
          const r = await tulis('supremeKelasSembunyikan', { id: k.id }, App.api.idUnik());
          if (!App.sesi.ambil()) return;
          if (r.success) { ui.toast('Kelas disembunyikan.'); muatData(true); } else ui.toast(r.message, 'gagal');
        }
      });
    }

    /* ---------- Absen dan catatan Taklim ---------- */
    function koreksiAbsen(b) {
      const baris = b.absen.map(([id, status, ket]) => ({ id, nama: rekap.namaSantri[id] || 'Santri', status, ket }))
        .sort((x, y) => x.nama.localeCompare(y.nama, 'id'));
      const dialog = formDialog({
        judul: 'Koreksi Absen ' + b.kelas, simpan: 'Simpan Koreksi',
        isi: html`<div class="tercatat">${ui.ikon('history')}<span><small>Data tercatat saat ini</small>${A.tanggal(b.tanggal)} · ${b.sesi} · ${A.teksAbsen(A.hitungAbsen(b.absen.map((a) => a[1])))}</span></div>
          ${A.isianSesi('koreksi', b, { kelas: '', admin: true })}
          ${A.isianKehadiran(baris.map((x) => ({ ...x, nama: x.nama + (asal(x.id) ? ' · ' + asal(x.id) : '') })), '')}
          ${A.isianAlasan('koreksi')}`,
        periksa: (n) => A.periksaSesi(n) || A.periksaAlasan(n),
        kirim: (n, reqId) => tulis('absenSimpan', {
          id: b.id, tanggal: n.tanggal, sesi: n.sesi, materi: n.materi, alasan: n.alasan, absen: A.bacaKehadiran(dialog)
        }, reqId),
        sukses: () => { ui.toast('Koreksi tersimpan.'); muatRekap(true); }
      });
      A.pasangKehadiran(dialog.querySelector('form'), () => {});
    }

    function sembunyikan(b) {
      formDialog({
        judul: 'Sembunyikan Data', simpan: 'Sembunyikan', ikon: '',
        isi: html`<p class="text-teks-2">${sebutan(b).replace(/^./, (c) => c.toUpperCase())} tidak lagi tampil di portal mana pun, termasuk portal wali di Putra dan Putri.</p>
          <div><label class="label-isian" for="sembunyi-alasan">Alasan <span class="text-bahaya" aria-hidden="true">*</span></label>
            <textarea id="sembunyi-alasan" name="alasan" class="isian" rows="2" maxlength="200"></textarea>
            <p class="mt-1.5 text-sm text-teks-2">Dicatat di Log Audit.</p></div>`,
        periksa: A.periksaAlasan,
        kirim: (n, reqId) => tulis('akademikSembunyikan', { entitas: tab === 'absen' ? 'sesi' : 'catatan', id: b.id, alasan: n.alasan }, reqId),
        sukses: () => { ui.toast('Data disembunyikan.'); muatRekap(true); }
      });
    }

    /* ---------- Peristiwa ---------- */
    A.pasangRentang(el, MAKS_HARI, (dari, akhir) => {
      Object.assign(saring, { dari, sampai: akhir, hal: 1 });
      muatRekap(true);
    });
    el.addEventListener('input', tunda((e) => {
      if (!e.target.matches('[data-cari]')) return;
      cari = e.target.value;
      saring.hal = 1;
      gambar();
    }));
    App.aksi('supreme-sinkron', async (tombol) => {
      if (!el.contains(tombol)) return;
      ui.sibuk(tombol);
      const r = await tulis('supremeSinkron', {}, App.api.idUnik());
      ui.selesaiSibuk(tombol);
      if (!r.success) { ui.toast(r.message, 'gagal'); return; }
      ui.toast(r.data && r.data.menunggu ? 'Masih ada ' + r.data.menunggu + ' yang menunggu.' : 'Semua terkirim.');
      muatData(true);
    });
    App.aksi('supreme-muat', () => { if (el.isConnected) muat(); });
    el.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t || !el.contains(t)) return;
      if (t.dataset.tambah) return t.dataset.tambah === 'pengurus' ? dialogPengurus(null) : dialogKelas(null);
      if (t.dataset.halamanKe) { saring.hal = Number(t.dataset.halamanKe); return gambar(); }
      if (t.dataset.reset) return resetPassword(t.dataset.reset);
      if (tab === 'pengurus' && t.dataset.ubah) return dialogPengurus(data.pegawai.find((x) => x.id === t.dataset.ubah));
      if (tab === 'kelas') {
        const k = data.kelas.find((x) => x.id === (t.dataset.ubah || t.dataset.anggota || t.dataset.hapus));
        if (!k) return;
        if (t.dataset.ubah) return dialogKelas(k);
        if (t.dataset.anggota) return dialogAnggota(k);
        return sembunyikanKelas(k);
      }
      const b = rekap && rekap.baris.find((x) => x.id === (t.dataset.koreksi || t.dataset.sembunyi));
      if (!b) return;
      if (t.dataset.koreksi) koreksiAbsen(b); else sembunyikan(b);
    });

    let digambar = '';
    return {
      tampil(sisa = []) {
        tab = TAB[sisa[0]] ? sisa[0] : 'pengurus';
        const rentang = tab === 'absen' || tab === 'catatan';
        bagian('saringan').hidden = !rentang;
        bagian('cari-biasa').hidden = rentang || tab === 'sambungan';
        if (digambar !== tab) {
          digambar = tab;
          cari = '';
          saring.hal = 1;
          App.pasang(el.querySelector('.tab-bar'), Object.entries(TAB).map(([k, x]) => html`
            <a href="${ALAMAT}/${k}" class="tab" ${k === tab ? App.mentah('aria-current="page"') : ''}>${x.label}</a>`));
          const kolomCari = rentang ? bagian('wadah-cari') : bagian('wadah-cari-biasa');
          App.pasang(kolomCari, isianCari('', tab === 'pengurus' ? 'Cari nama, nomor, atau username' : tab === 'kelas' ? 'Cari kelas atau pengajar' : tab === 'absen' ? 'Cari kelas atau materi' : 'Cari santri atau isi'));
          App.pasang(bagian('tombol-tambah'), tab === 'pengurus' || tab === 'kelas'
            ? html`<button type="button" class="tombol tombol-utama" data-tambah="${tab}">${ui.ikon('plus')}<span>Tambah ${tab === 'pengurus' ? 'Pengurus' : 'Kelas'}</span></button>` : '');
          const aktif = el.querySelector('.tab[aria-current]');
          requestAnimationFrame(() => { if (aktif) aktif.parentElement.scrollLeft = aktif.offsetLeft - 16; });
        }
        // Data yang masih segar tidak memanggil server; yang lebih lama digambar dulu lalu diperbarui di latar.
        if (rentang) {
          if (rekap && rekap.jenis === tab) gambar();
          muatRekap(false);
        } else {
          if (data) gambar();
          muatData(false);
        }
      }
    };
  };
})();
