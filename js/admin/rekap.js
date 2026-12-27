/* Rekap Admin: data akademik dan kesantrian; mengoreksi atau menyembunyikan dengan alasan.
   Pelanggaran berat diputuskan Mudir, bukan Admin. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const K = App.kesantrian;
  const { daftarBerhalaman, isianCari, tunda, formDialog } = App.adminUmum;
  const ALAMAT = '#/admin/rekap';
  const MAKS_HARI = 93; // sama dengan batas server

  const TAB = {
    hafalan: { label: 'Hafalan', entitas: 'setoran', ikon: 'book-open', cari: 'Cari santri atau pengisi', kosong: 'Belum ada setoran' },
    absen: { label: 'Absen', entitas: 'sesi', ikon: 'calendar-check', cari: 'Cari kelas atau materi', kosong: 'Belum ada absen' },
    catatan: { label: 'Catatan', entitas: 'catatan', ikon: 'notebook-pen', cari: 'Cari santri atau isi', kosong: 'Belum ada catatan' },
    kegiatan: { label: 'Kegiatan', entitas: 'laporan', ikon: 'clipboard-check', cari: 'Cari kegiatan, asrama, atau pengisi', kosong: 'Belum ada laporan', kesantrian: true },
    pelanggaran: { label: 'Pelanggaran', entitas: 'pelanggaran', ikon: 'triangle-alert', cari: 'Cari santri, jenis, atau tingkat', kosong: 'Belum ada pelanggaran', kesantrian: true },
    tamu: { label: 'Tamu', entitas: 'tamu', ikon: 'door-open', cari: 'Cari tamu, asal, atau santri', kosong: 'Belum ada tamu', kesantrian: true }
  };

  /** Absen dan catatan Taklim berasal dari Supreme; di unit hanya salinan baca-saja, koreksinya lewat menu Supreme. */
  const dikelolaSupreme = (jenis, b) => jenis === 'absen' || (jenis === 'catatan' && b.peran === 'ustadz_taklim');

  const tombolAksi = (b, nama) => html`
    <button type="button" class="tombol tombol-garis tombol-kecil" data-koreksi="${b.id}" aria-label="Koreksi ${nama}">${ui.ikon('pencil', 'size-4')}<span>Koreksi</span></button>
    <button type="button" class="tombol tombol-polos tombol-kecil" data-sembunyi="${b.id}" aria-label="Sembunyikan ${nama}">${ui.ikon('eye-off', 'size-4')}<span>Sembunyikan</span></button>`;

  /** Nama singkat satu baris, dipakai pada tombol dan dialog. */
  const SEBUTAN = {
    hafalan: (b) => 'setoran ' + b.santri,
    absen: (b) => 'absen ' + b.kelas + ' sesi ' + b.sesi,
    catatan: (b) => 'catatan ' + b.santri,
    kegiatan: (b) => 'laporan ' + b.kegiatan + ' ' + b.waktu + ' ' + b.asrama,
    pelanggaran: (b) => 'pelanggaran ' + b.santri,
    tamu: (b) => 'tamu ' + b.nama
  };
  const sebutan = (tab, b) => SEBUTAN[tab](b) + ', ' + A.tanggal(b.tanggal);

  const KOLOM = {
    hafalan: [
      { judul: 'Santri', utama: true, isi: (b) => html`<strong>${b.santri}</strong><span class="block text-teks-2">${b.halaqah}</span>` },
      { judul: 'Tanggal', isi: (b) => A.tanggal(b.tanggal) },
      { judul: 'Hafalan', isi: (b) => html`${A.hafalan(b)}<span class="block text-teks-2">${A.jumlah(b)}</span>` },
      { judul: 'Kelancaran', isi: (b) => A.badgeLancar(b.kelancaran) },
      { judul: 'Pengisi', isi: (b) => b.penulis }],
    absen: [
      { judul: 'Kelas', utama: true, isi: (b) => html`<strong>${b.kelas}</strong><span class="block text-teks-2">${b.materi}</span>` },
      { judul: 'Tanggal', isi: (b) => A.tanggal(b.tanggal) + ' · ' + b.sesi },
      { judul: 'Kehadiran', isi: (b) => A.teksAbsen(A.hitungAbsen(b.absen.map((a) => a[1]))) },
      { judul: 'Pengisi', isi: (b) => b.penulis }],
    catatan: [
      { judul: 'Santri', utama: true, isi: (b) => html`<strong>${b.santri}</strong><span class="line-clamp-2 block text-teks-2">${b.isi}</span>` },
      { judul: 'Tanggal', isi: (b) => A.tanggal(b.tanggal) },
      { judul: 'Sifat', isi: (b) => ui.badge(b.sifat) },
      { judul: 'Penulis', isi: (b) => html`${b.penulis}<span class="block text-teks-2">${A.PERAN_CATATAN[b.peran] || ''}</span>` }],
    kegiatan: [
      { judul: 'Kegiatan', utama: true, isi: (b) => html`<strong>${b.kegiatan} ${b.waktu}</strong><span class="block text-teks-2">${b.asrama}</span>` },
      { judul: 'Tanggal', isi: (b) => A.tanggal(b.tanggal) },
      { judul: 'Kehadiran', isi: (b) => A.teksAbsen(A.hitungAbsen(b.absen.map((a) => a[1]))) },
      { judul: 'Pengisi', isi: (b) => b.penulis }],
    pelanggaran: [
      { judul: 'Santri', utama: true, isi: (b) => html`<strong>${b.santri}</strong><span class="block text-teks-2">${b.jenis}</span>` },
      { judul: 'Tanggal', isi: (b) => A.tanggal(b.tanggal) },
      { judul: 'Tingkat', isi: (b) => ui.badge(b.kategori) },
      { judul: 'Status', isi: (b) => html`<span class="flex flex-wrap gap-1">${K.badgeTampil(b)}</span><span class="block text-teks-2">${b.tindak}</span>` },
      { judul: 'Pencatat', isi: (b) => b.penulis }],
    tamu: [
      { judul: 'Tamu', utama: true, isi: (b) => html`<strong>${b.nama}</strong><span class="block text-teks-2">${b.asal}</span>` },
      { judul: 'Tanggal', isi: (b) => html`${A.tanggal(b.tanggal)}<span class="block text-teks-2">${b.datang} – ${b.pulang ? K.teksPulang(b) : 'belum pulang'}</span>` },
      { judul: 'Keperluan', isi: (b) => html`${b.keperluan}${b.santri ? html`<span class="block text-teks-2">Mengunjungi ${b.santri}</span>` : ''}` },
      { judul: 'Pencatat', isi: (b) => b.penulis }]
  };
  const teksCari = {
    hafalan: (b) => [b.santri, b.halaqah, b.penulis],
    absen: (b) => [b.kelas, b.materi, b.penulis],
    catatan: (b) => [b.santri, b.isi, b.penulis],
    kegiatan: (b) => [b.kegiatan + ' ' + b.waktu, b.asrama, b.uraian, b.penulis],
    pelanggaran: (b) => [b.santri, b.jenis, b.kategori, b.status, b.penulis],
    tamu: (b) => [b.nama, b.asal, b.keperluan, b.santri]
  };

  App.adminRekap = (el) => {
    let tab = 'hafalan';
    const sampai = A.hariIni();
    const saring = { dari: A.geserHari(sampai, -31), sampai, q: '', hal: 1 };

    App.pasang(el, html`${App.segmenRekap('rekap')}${ui.judul('Rekap dan Laporan')}
      <nav class="tab-bar" aria-label="Jenis rekap"></nav>
      <div class="grid grid-cols-1 gap-3">
        <div class="flex flex-wrap items-end gap-3" data-saringan>${A.rentang(saring.dari, saring.sampai)}<div class="grow" data-wadah-cari></div></div>
        <div class="grid grid-cols-1 gap-3" data-hasil></div>
        <p class="text-sm text-teks-2">Grafik serta unduhan Excel dan PDF ada di Laporan. Data keuangan dikoreksi di menu Tagihan.</p>
      </div>`);
    const hasil = el.querySelector('[data-hasil]');
    const wadahCari = el.querySelector('[data-wadah-cari]');
    const bagian = (n) => el.querySelector('[data-' + n + ']');

    const buatPemuat = (action) => A.pemuat({
      action, tampil: gambar,
      gagal: (r) => {
        App.pasang(hasil, ui.galat({ teks: r.message }));
      }
    });
    const akademik = buatPemuat('rekapAkademik');
    const kesantrian = buatPemuat('rekapKesantrian');
    const pemuat = () => (TAB[tab].kesantrian ? kesantrian : akademik);
    const muat = () => {
      const kunci = 'rekap:' + tab + ':' + saring.dari + ':' + saring.sampai;
      if (kunci !== pemuat().kunci) App.pasang(hasil, ui.memuat(3));
      pemuat().buka(kunci, { jenis: tab, dari: saring.dari, sampai: saring.sampai });
    };

    function gambar(d) {
      // Balasan untuk tab yang sudah ditinggalkan diabaikan.
      if (d.jenis !== tab) return;
      const q = saring.q.trim().toLowerCase();
      const daftar = d.baris.filter((b) => !q || teksCari[d.jenis](b).some((x) => String(x).toLowerCase().includes(q)));
      App.pasang(hasil, daftar.length
        ? daftarBerhalaman({
          semua: daftar, halaman: saring.hal, label: 'Rekap ' + TAB[d.jenis].label.toLowerCase(),
          kolom: KOLOM[d.jenis], aksi: (b) => html`${d.jenis === 'kegiatan'
            ? html`<button type="button" class="tombol tombol-garis tombol-kecil" data-lihat="${b.id}" aria-label="Lihat ${sebutan(d.jenis, b)}">Lihat</button>` : ''}
            ${dikelolaSupreme(d.jenis, b) ? html`<span class="text-sm text-teks-2">Dikelola di menu Supreme</span>` : tombolAksi(b, sebutan(d.jenis, b))}`
        })
        : ui.kosong({ ikon: TAB[d.jenis].ikon, judul: q ? 'Tidak ada yang cocok' : TAB[d.jenis].kosong, teks: q ? 'Ubah kata pencarian.' : 'Tidak ada isian pada rentang tanggal ini.' }));
    }

    /** Buang atau ganti satu baris lalu ambil ulang dari server. */
    const buang = (id) => pemuat().ubah((d) => ({ ...d, baris: d.baris.filter((b) => b.id !== id) }));
    /** Pengganti baris untuk satu tab; data tab lain tidak disentuh walau Admin sudah berpindah. */
    const gantiDi = (jenis) => (entri) => pemuat().ubah((d) => (d.jenis === jenis ? { ...d, baris: A.taruh(d.baris, entri) } : d));

    const namaHadir = (d, b) => b.absen.map(([id, status, ket]) => ({ id, nama: d.namaSantri[id] || 'Santri', status, ket }))
      .sort((x, y) => x.nama.localeCompare(y.nama, 'id'));

    function lihatLaporan(d, b) {
      const dialog = ui.dialog({
        judul: b.kegiatan + ' ' + b.waktu, jenis: 'bawah',
        isi: html`<p class="text-sm text-teks-2">${A.tanggalHari(b.tanggal)} · ${b.asrama} · diisi ${b.penulis}</p>
          ${b.uraian ? html`<p class="kutipan">${b.uraian}</p>` : ''}
          ${b.fotoId ? html`<div data-foto-laporan></div>` : ''}
          <ul class="grid gap-2">${namaHadir(d, b).map((a) => html`<li class="flex items-start justify-between gap-3 border-b border-garis pb-2">
            <span class="min-w-0">${ui.identitas({ nama: a.nama, sub: a.ket, ukuran: 32 })}</span>${ui.badge(a.status)}</li>`)}</ul>`
      });
      if (b.fotoId) K.tampilFoto(dialog.querySelector('[data-foto-laporan]'), b.fotoId);
    }

    function koreksiLaporan(d, b) {
      let foto = null;
      const dialog = formDialog({
        judul: 'Koreksi Laporan Kegiatan', simpan: 'Simpan Koreksi',
        isi: html`<div class="tercatat">${ui.ikon('history')}<span><small>Data tercatat saat ini</small>${b.asrama} · ${b.kegiatan} ${b.waktu} · ${A.tanggal(b.tanggal)} · ${A.teksAbsen(A.hitungAbsen(b.absen.map((a) => a[1])))}</span></div>
          <div><label class="label-isian" for="koreksi-tanggal">Tanggal</label>
            <input type="date" id="koreksi-tanggal" name="tanggal" class="isian" value="${b.tanggal}" max="${b.dibuat.slice(0, 10)}"></div>
          <div class="grid grid-cols-2 gap-3">
            <div><label class="label-isian" for="koreksi-kegiatan">Kegiatan</label>
              <select id="koreksi-kegiatan" name="kegiatan" class="isian">${A.opsi(d.kegiatan.map((x) => [x, x]), b.kegiatan)}</select></div>
            <div><label class="label-isian" for="koreksi-waktu">Waktu</label>
              <select id="koreksi-waktu" name="waktu" class="isian">${A.opsi(d.waktu.map((x) => [x, x]), b.waktu)}</select></div>
          </div>
          <div><label class="label-isian" for="koreksi-uraian">Uraian (opsional)</label>
            <textarea id="koreksi-uraian" name="uraian" class="isian" rows="2" maxlength="1000">${b.uraian}</textarea></div>
          <div class="grid gap-2"><div data-pratinjau></div>
            <label class="tombol tombol-garis tombol-berkas justify-self-start">${ui.ikon('camera')}<span>${b.fotoId ? 'Ganti Foto' : 'Tambah Foto'}</span>
              <input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp" data-berkas aria-label="Foto dokumentasi kegiatan"></label></div>
          ${A.isianKehadiran(namaHadir(d, b), '')}
          ${A.isianAlasan('koreksi')}`,
        periksa: A.periksaAlasan,
        kirim: (n, reqId) => App.api.tulis('laporanSimpan', {
          id: b.id, asrama_id: b.asramaId, tanggal: n.tanggal, kegiatan: n.kegiatan, waktu: n.waktu, uraian: n.uraian, alasan: n.alasan,
          absen: A.bacaKehadiran(dialog)
        }, { reqId }),
        sukses: async (r, n) => {
          const absen = A.bacaKehadiran(dialog);
          ui.toast('Koreksi tersimpan.');
          gantiDi('kegiatan')({
            ...b, tanggal: n.tanggal, kegiatan: n.kegiatan, waktu: n.waktu, uraian: n.uraian.trim(),
            absen: absen.map((a) => [a.santri_id, a.status, a.status === 'Hadir' ? '' : a.keterangan.trim()])
          });
          if (!foto) return;
          const unggah = await K.unggahFoto(b.id, foto, { alasan: n.alasan, reqId: App.api.idUnik() });
          if (unggah.success) {
            ui.toast('Foto tersimpan.');
            pemuat().ubah((v) => ({ ...v, baris: v.baris.map((x) => (x.id === b.id ? { ...x, fotoId: unggah.data.fotoId } : x)) }));
          } else ui.toast('Foto belum terunggah: ' + unggah.message, 'gagal');
        }
      });
      const form = dialog.querySelector('form');
      A.pasangKehadiran(form, () => {});
      if (b.fotoId) K.tampilFoto(form.querySelector('[data-pratinjau]'), b.fotoId);
      form.querySelector('[data-berkas]').addEventListener('change', async (e) => {
        const berkas = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!berkas) return;
        try {
          foto = await K.kompresFoto(berkas);
          App.pasang(form.querySelector('[data-pratinjau]'), html`<img src="${foto.url}" alt="Pratinjau foto kegiatan" class="foto-kegiatan">`);
        } catch (galat) { ui.toast(galat.message, 'gagal'); }
      });
    }

    function koreksiAbsen(d, b) {
      const baris = b.absen.map(([id, status, ket]) => ({ id, nama: d.namaSantri[id] || 'Santri', status, ket }))
        .sort((x, y) => x.nama.localeCompare(y.nama, 'id'));
      const dialog = formDialog({
        judul: 'Koreksi Absen ' + b.kelas, simpan: 'Simpan Koreksi',
        isi: html`<div class="tercatat">${ui.ikon('history')}<span><small>Data tercatat saat ini</small>${A.tanggal(b.tanggal)} · ${b.sesi} · ${A.teksAbsen(A.hitungAbsen(b.absen.map((a) => a[1])))}</span></div>
          ${A.isianSesi('koreksi', b, { kelas: '', admin: true })}
          ${A.isianKehadiran(baris, '')}
          ${A.isianAlasan('koreksi')}`,
        periksa: (n) => A.periksaSesi(n) || A.periksaAlasan(n),
        kirim: (n, reqId) => App.api.tulis('absenSimpan', {
          id: b.id, tanggal: n.tanggal, sesi: n.sesi, materi: n.materi, alasan: n.alasan, absen: A.bacaKehadiran(dialog)
        }, { reqId }),
        sukses: (r, n) => {
          ui.toast('Koreksi tersimpan.');
          gantiDi('absen')({ ...b, tanggal: n.tanggal, sesi: n.sesi, materi: n.materi.trim() });
        }
      });
      A.pasangKehadiran(dialog.querySelector('form'), () => {});
    }

    function koreksi(d, b) {
      if (d.jenis === 'absen') return koreksiAbsen(d, b);
      if (d.jenis === 'kegiatan') return koreksiLaporan(d, b);
      if (d.jenis === 'tamu') return K.dialogTamu({ baris: b, santri: d.santri, admin: true, sukses: gantiDi('tamu') });
      if (d.jenis === 'pelanggaran') {
        return K.dialogPelanggaran({
          baris: b, santri: d.santri, jenis: d.jenisPelanggaran, admin: true, basi: () => pemuat().ubah((v) => v), sukses: gantiDi('pelanggaran')
        });
      }
      const nama = (id) => (d.santri.find((s) => s.id === id) || {}).nama || b.santri;
      const sukses = (entri) => gantiDi(d.jenis)({ ...entri, santri: nama(entri.santriId) });
      if (d.jenis === 'hafalan') return A.dialogSetoran({ baris: b, santri: d.santri, admin: true, sukses });
      return A.dialogCatatan({ baris: b, santri: d.santri, admin: true, sukses });
    }

    function sembunyikan(d, b) {
      formDialog({
        judul: 'Sembunyikan Data', simpan: 'Sembunyikan', ikon: '', // tanpa ikon agar kata tidak terpotong di HP
        isi: html`<p class="text-teks-2">${sebutan(d.jenis, b).replace(/^./, (c) => c.toUpperCase())} tidak lagi tampil di portal mana pun, termasuk portal wali.${d.jenis === 'kegiatan' ? ' Absennya ikut disembunyikan.' : ''}${d.jenis === 'pelanggaran' ? ' Pesan WhatsApp yang belum terkirim dibatalkan.' : ''}</p>
          <div><label class="label-isian" for="sembunyi-alasan">Alasan <span class="text-bahaya" aria-hidden="true">*</span></label>
            <textarea id="sembunyi-alasan" name="alasan" class="isian" rows="2" maxlength="200"></textarea>
            <p class="mt-1.5 text-sm text-teks-2">Dicatat di Log Audit.</p></div>`,
        periksa: A.periksaAlasan,
        kirim: (n, reqId) => App.api.tulis(TAB[d.jenis].kesantrian ? 'kesantrianSembunyikan' : 'akademikSembunyikan',
          { entitas: TAB[d.jenis].entitas, id: b.id, alasan: n.alasan }, { reqId }),
        sukses: () => {
          ui.toast('Data disembunyikan.');
          buang(b.id);
        }
      });
    }

    A.pasangRentang(el, MAKS_HARI, (dari, akhir) => {
      Object.assign(saring, { dari, sampai: akhir, hal: 1 });
      muat();
    });
    wadahCari.addEventListener('input', tunda((e) => {
      saring.q = e.target.value;
      saring.hal = 1;
      if (pemuat().data) gambar(pemuat().data);
    }));
    hasil.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      const d = pemuat().data;
      if (!t || !d) return;
      if (t.dataset.halamanKe) { saring.hal = Number(t.dataset.halamanKe); return gambar(d); }
      const id = t.dataset.koreksi || t.dataset.sembunyi || t.dataset.lihat;
      const b = id && d.baris.find((x) => x.id === id);
      if (!b) return;
      if (t.dataset.koreksi) koreksi(d, b);
      else if (t.dataset.sembunyi) sembunyikan(d, b);
      else lihatLaporan(d, b);
    });

    let digambar = '';
    return {
      tampil(sisa = []) {
        tab = TAB[sisa[0]] ? sisa[0] : 'hafalan';
        if (digambar !== tab) {
          digambar = tab;
          Object.assign(saring, { q: '', hal: 1 });
          App.pasang(el.querySelector('.tab-bar'), Object.entries(TAB).map(([k, x]) => html`
            <a href="${ALAMAT}/${k}" class="tab" ${k === tab ? App.mentah('aria-current="page"') : ''}>${x.label}</a>`));
          App.pasang(wadahCari, isianCari('', TAB[tab].cari));
          // Tab di layar sempit digeser sendiri agar yang aktif terlihat.
          const aktif = el.querySelector('.tab[aria-current]');
          requestAnimationFrame(() => { if (aktif) aktif.parentElement.scrollLeft = aktif.offsetLeft - 16; });
        }
        muat();
      }
    };
  };
})();
