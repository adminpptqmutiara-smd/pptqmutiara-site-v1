/* Admin: Struktur Pengurus. Bagan dari atasan langsung, daftar pengurus, dan foto persegi. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const situs = App.situsAdmin;
  const { formDialog, daftarBerhalaman, isianCari, tunda } = App.adminUmum;

  /** Id pengurus beserta semua bawahannya, agar tidak bisa dipilih menjadi atasan sendiri. */
  const keturunan = (semua, id) => {
    const hasil = new Set([id]);
    let bertambah = true;
    while (bertambah) {
      bertambah = false;
      semua.forEach((p) => { if (hasil.has(p.atasan_id) && !hasil.has(p.id)) { hasil.add(p.id); bertambah = true; } });
    }
    return hasil;
  };

  const fotoSimpul = (p) => html`<span class="simpul-foto" aria-hidden="true" ${p.foto_id ? html`data-foto-id="${p.foto_id}"` : ''}>${ui.inisial(p.nama)}</span>`;

  const dialogPengurus = (p) => {
    const d = situs.data();
    const x = p || { nama: '', jabatan: '', atasan_id: '', pegawai_id: '', tampil: false };
    const terlarang = p ? keturunan(d.pengurus, p.id) : new Set();
    const calon = d.pengurus.filter((a) => !terlarang.has(a.id) && (a.tampil || a.id === x.atasan_id));
    const bawahan = p ? d.pengurus.filter((a) => a.atasan_id === p.id) : [];
    const dariPegawai = p ? !!x.pegawai_id : d.pegawai.length > 0;
    const dialog = formDialog({
      judul: p ? 'Ubah pengurus' : 'Tambah pengurus',
      isi: html`
        <fieldset class="grid gap-1"><legend class="label-isian">Sumber data</legend>
          <div class="flex flex-wrap gap-x-5">
            <label class="centang-baris gap-2"><input type="radio" name="sumber" value="pegawai" ${dariPegawai ? 'checked' : ''}><span>Ambil dari Data Pegawai</span></label>
            <label class="centang-baris gap-2"><input type="radio" name="sumber" value="manual" ${dariPegawai ? '' : 'checked'}><span>Input Manual</span></label>
          </div></fieldset>
        <div data-pilih-pegawai ${dariPegawai ? '' : 'hidden'}>${ui.isian({
          id: 'd-pegawai_id', nama: 'pegawai_id', label: 'Pegawai', tipe: 'select', nilai: x.pegawai_id,
          opsi: [{ nilai: '', label: d.pegawai.length ? 'Pilih pegawai' : 'Belum ada pegawai aktif' }, ...d.pegawai.map((g) => ({ nilai: g.id, label: g.nama + (g.gelar ? ', ' + g.gelar : '') }))]
        })}</div>
        ${ui.isian({ id: 'd-nama', nama: 'nama', label: 'Nama yang ditampilkan', nilai: x.nama, maks: 80, wajib: true })}
        ${ui.isian({ id: 'd-jabatan', nama: 'jabatan', label: 'Jabatan', nilai: x.jabatan, maks: 80, wajib: true })}
        ${ui.isian({
          id: 'd-atasan_id', nama: 'atasan_id', label: 'Atasan langsung', tipe: 'select', nilai: x.atasan_id,
          opsi: [{ nilai: '', label: 'Tidak ada (puncak bagan)' }, ...calon.map((a) => ({ nilai: a.id, label: a.jabatan + ' · ' + a.nama }))],
          bantuan: 'Hanya pengurus yang ditampilkan yang bisa menjadi atasan.'
        })}
        ${bawahan.length ? ui.peringatan('jingga', 'Punya ' + bawahan.length + ' bawahan: ' + bawahan.map((a) => a.nama).join(', ') + '. Pindahkan mereka dulu sebelum menyembunyikan.', 'triangle-alert') : ''}
        ${ui.saklar('tampil', 'Tampilkan di landing', 'Pastikan yang bersangkutan sudah setuju.', x.tampil)}`,
      periksa: (v) => {
        if (v.sumber === 'pegawai' && !v.pegawai_id) return ['pegawai_id', 'Pilih pegawai, atau ganti ke Input Manual.'];
        if (!v.nama.trim()) return ['nama', 'Nama wajib diisi.'];
        if (!v.jabatan.trim()) return ['jabatan', 'Jabatan wajib diisi.'];
        return null;
      },
      kirim: (v, reqId) => App.api.tulis('pengurusSimpan', {
        ...(p ? { id: p.id } : {}), pegawai_id: v.sumber === 'pegawai' ? v.pegawai_id : '',
        nama: v.nama, jabatan: v.jabatan, atasan_id: v.atasan_id, tampil: v.tampil === 'on'
      }, { reqId }),
      sukses: () => { ui.toast(p ? 'Perubahan tersimpan.' : 'Pengurus ditambahkan.'); situs.sesudah(); }
    });
    const form = dialog.querySelector('form');
    let terisi = ''; // jabatan yang diisikan otomatis boleh diganti saat pegawai lain dipilih
    form.addEventListener('change', (e) => {
      if (e.target.name === 'sumber') form.querySelector('[data-pilih-pegawai]').hidden = e.target.value !== 'pegawai';
      if (e.target.name === 'pegawai_id') {
        const g = d.pegawai.find((a) => a.id === e.target.value);
        if (!g) return;
        form.elements.nama.value = g.nama + (g.gelar ? ', ' + g.gelar : '');
        // Peran di data pegawai menjadi usulan jabatan; Admin bukan jabatan struktural.
        const usul = String(g.jabatan || '').split(',').filter((kode) => kode !== 'admin').map((kode) => App.NAMA_PERAN[kode] || '').filter(Boolean).join(', ').slice(0, 80);
        const isian = form.elements.jabatan;
        if (!isian.value.trim() || isian.value === terisi) { isian.value = usul; terisi = usul; }
      }
    });
  };

  const aturFoto = async (p, berkas) => {
    try { await App.muatSkrip('js/foto-editor.js'); } catch (e) { ui.toast('Pengatur foto gagal dimuat. Periksa koneksi lalu coba lagi.', 'gagal'); return; }
    App.aturFoto(berkas, {
      nama: p.nama, persegi: 480, tombolSimpan: 'Pasang Foto',
      izin: 'Foto ini dipasang dengan izin yang bersangkutan.',
      simpan: async (hasil, reqId) => {
        const r = await App.api.tulis('situsGambar', { pengurus_id: p.id, foto: hasil.foto, izin: true }, { reqId });
        if (r.success) { ui.toast('Foto terpasang.'); situs.sesudah(); }
        return r;
      },
      ulangi: () => document.querySelector('[data-foto-pengurus="' + p.id + '"]')?.click()
    });
  };

  App.adminStruktur = (wadah) => {
    let cari = '';
    let halaman = 1;
    let terpasang = false;

    const kerangka = () => {
      App.pasang(wadah, html`<div class="grid grid-cols-1 gap-4">
        <section class="kartu grid grid-cols-1 gap-3" aria-labelledby="judul-bagan">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="judul-bagian" id="judul-bagan">Bagan pengurus</h2>
            <span data-status></span>
          </div>
          <div class="overflow-x-auto pb-1" data-bagan></div>
        </section>
        <section class="kartu grid grid-cols-1 gap-3" aria-label="Daftar pengurus">
          <div class="flex flex-wrap items-center gap-2">
            <div class="min-w-0 flex-1 basis-56">${isianCari(cari, 'Cari nama atau jabatan')}</div>
            <button type="button" class="tombol tombol-utama" data-tambah="1">${ui.ikon('user-plus')}<span>Tambah Pengurus</span></button>
          </div>
          <div data-tabel></div>
        </section></div>`);
      terpasang = true;
    };

    const gambarTabel = (d) => {
      const nama = new Map(d.pengurus.map((p) => [p.id, p.nama]));
      const saudara = App.pohonPengurus(d.pengurus);
      const kata = cari.trim().toLowerCase();
      // Urut seperti bagan: atasan diikuti bawahannya.
      const urut = [];
      const telusur = (induk, dalam) => saudara(induk).forEach((p) => { urut.push(p); if (dalam < 8) telusur(p.id, dalam + 1); });
      telusur('', 0);
      const semua = urut.filter((p) => !kata || (p.nama + ' ' + p.jabatan).toLowerCase().includes(kata));
      App.pasang(wadah.querySelector('[data-tabel]'), semua.length ? daftarBerhalaman({
        semua, halaman, label: 'Daftar pengurus',
        kolom: [
          { judul: 'Pengurus', utama: true, isi: (p) => html`<span class="flex min-w-0 items-center gap-3">${fotoSimpul(p)}<span class="font-semibold wrap-anywhere">${p.nama}</span></span>` },
          { judul: 'Jabatan', isi: (p) => p.jabatan },
          { judul: 'Atasan', isi: (p) => nama.get(p.atasan_id) || '-' },
          { judul: 'Publik', isi: (p) => ui.badge(p.tampil ? 'Tampil' : 'Disembunyikan', p.tampil ? 'hijau' : 'abu') },
          {
            judul: 'Urut', isi: (p) => {
              const baris = saudara(d.pengurus.some((a) => a.id === p.atasan_id) ? p.atasan_id : '');
              const i = baris.findIndex((a) => a.id === p.id);
              return html`<span class="flex">
                <button type="button" class="tombol-ikon disabled:opacity-30" data-urut="${p.id}" data-arah="naik" aria-label="Naikkan ${p.nama}" ${i <= 0 ? 'disabled' : ''}>${ui.ikon('chevron-up')}</button>
                <button type="button" class="tombol-ikon disabled:opacity-30" data-urut="${p.id}" data-arah="turun" aria-label="Turunkan ${p.nama}" ${i >= baris.length - 1 ? 'disabled' : ''}>${ui.ikon('chevron-down')}</button></span>`;
            }
          }
        ],
        aksi: (p) => html`<button type="button" class="tombol-ikon" data-ubah="${p.id}" aria-label="Ubah ${p.nama}">${ui.ikon('pencil')}</button>
          <label class="tombol-ikon tombol-berkas" title="${p.foto_id ? 'Ganti foto' : 'Pasang foto'}">${ui.ikon('camera')}
            <input type="file" class="sr-only" accept="image/png,image/jpeg" data-foto-pengurus="${p.id}" aria-label="${p.foto_id ? 'Ganti' : 'Pasang'} foto ${p.nama}"></label>
          ${p.foto_id ? html`<button type="button" class="tombol-ikon" data-lepas="${p.id}" aria-label="Lepas foto ${p.nama}">${ui.ikon('image-off')}</button>` : ''}
          <button type="button" class="tombol-ikon" data-hapus="${p.id}" aria-label="Hapus ${p.nama}">${ui.ikon('trash-2')}</button>`
      }) : ui.kosong({ ikon: 'network', judul: kata ? 'Tidak ditemukan' : 'Belum ada pengurus', teks: kata ? 'Coba nama atau jabatan lain.' : 'Tambahkan pengurus mulai dari pimpinan teratas.' }));
    };

    const gambar = () => {
      const d = situs.data();
      if (!d) return;
      if (!d.kelola) { App.pasang(wadah, situs.khususPutra()); terpasang = false; return; }
      if (!terpasang) kerangka();
      const tampil = d.pengurus.filter((p) => p.tampil).length;
      const bagian = d.bagian.find((b) => b.bagian === 'struktur');
      App.pasang(wadah.querySelector('[data-status]'), html`<span class="flex flex-wrap items-center gap-2">
        <span class="text-sm text-teks-2">${tampil} dari ${d.pengurus.length} ditampilkan</span>
        <a class="inline-flex min-h-11 items-center" href="#/admin/pengaturan/landing/struktur" aria-label="Atur tampil bagian Struktural">${ui.badge(bagian.tampil ? 'Bagian tampil di landing' : 'Bagian disembunyikan', bagian.tampil ? 'hijau' : 'abu')}</a></span>`);
      App.pasang(wadah.querySelector('[data-bagan]'), d.pengurus.length
        ? App.bagan(d.pengurus, {
          foto: fotoSimpul,
          bungkus: (isi, p) => html`<button type="button" class="simpul ${p.tampil ? '' : 'simpul-sembunyi'}" data-ubah="${p.id}" aria-label="Ubah ${p.jabatan}, ${p.nama}${p.tampil ? '' : ', disembunyikan'}">${isi}</button>`
        })
        : html`<p class="text-teks-2">Bagan muncul setelah pengurus ditambahkan.</p>`);
      gambarTabel(d);
    };

    wadah.addEventListener('input', tunda((e) => {
      if (!e.target.matches('[data-cari]')) return;
      cari = e.target.value;
      halaman = 1;
      gambarTabel(situs.data());
    }));

    wadah.addEventListener('change', (e) => {
      const input = e.target.closest('[data-foto-pengurus]');
      const berkas = input?.files?.[0];
      if (!berkas) return;
      const p = situs.data().pengurus.find((a) => a.id === input.dataset.fotoPengurus);
      input.value = '';
      aturFoto(p, berkas);
    });

    wadah.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t || !wadah.contains(t)) return;
      const d = situs.data();
      if (t.dataset.tambah) { dialogPengurus(null); return; }
      if (t.dataset.halamanKe) { halaman = Number(t.dataset.halamanKe); gambarTabel(d); return; }
      if (t.dataset.urut) { situs.aksi(t, 'pengurusUrut', { id: t.dataset.urut, arah: t.dataset.arah }); return; }
      const id = t.dataset.ubah || t.dataset.hapus || t.dataset.lepas;
      const p = id && d.pengurus.find((a) => a.id === id);
      if (!p) return;
      if (t.dataset.ubah) dialogPengurus(p);
      else if (t.dataset.hapus) ui.konfirmasi({ judul: 'Hapus ' + p.nama + '?', teks: 'Pengurus ini hilang dari bagan.', ya: 'Hapus', bahaya: true, lanjut: () => situs.aksi(null, 'pengurusHapus', { id }, 'Pengurus dihapus.') });
      else ui.konfirmasi({ judul: 'Lepas foto ' + p.nama + '?', teks: 'Bagan akan menampilkan inisial.', ya: 'Lepas', bahaya: true, lanjut: () => situs.aksi(null, 'situsGambar', { pengurus_id: id, hapus: true }, 'Foto dilepas.') });
    });

    situs.ikut(gambar, (pesan) => { terpasang = false; App.pasang(wadah, ui.galat({ teks: pesan })); });
    return { tampil: () => { gambar(); situs.muat(); } };
  };
})();
