/* Data induk untuk Mudir: baca saja, dua unit, tanpa nomor WhatsApp, alamat, atau data akun. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const A = App.akademik;
  const { daftarBerhalaman, isianCari, tunda } = App.adminUmum;
  const urut = (a, b) => String(a).localeCompare(String(b), 'id');

  const PERAN = {
    ustadz_tahfizh: 'Ustadz Tahfizh', ustadz_taklim: 'Ustadz Taklim', musyrif: 'Musyrif', admin: 'Admin', mudir: 'Mudir'
  };
  const sebut = (peta, ids) => (ids || []).map((i) => peta.get(i)).filter(Boolean).sort(urut).join(', ') || '-';

  /** Tab: kolom dan sumber baris. Nama kelompok dicari lewat peta id → nama dari unit yang sama. */
  const TAB = {
    santri: {
      label: 'Santri', ikon: 'users', cari: 'Cari nama atau NIS',
      baris: (d, p) => d.santri.map((s) => ({ id: s.id, nama: s.nama, nis: s.nis, status: s.status, angkatan: s.angkatan,
        halaqah: p.halaqah.get(s.halaqah_id) || '-', asrama: p.asrama.get(s.asrama_id) || '-', kelas: sebut(p.kelas, s.kelas_ids), juz: s.total_juz })),
      kolom: [{ judul: 'Santri', utama: true, isi: (b) => html`<strong>${b.nama}</strong><span class="block text-teks-2">NIS ${b.nis || '-'}</span>` },
        { judul: 'Halaqah', isi: (b) => b.halaqah }, { judul: 'Asrama', isi: (b) => b.asrama }, { judul: 'Kelas', isi: (b) => b.kelas },
        { judul: 'Hafalan', isi: (b) => (b.juz ? b.juz + ' juz' : '-') }, { judul: 'Status', isi: (b) => ui.badge(b.status) }]
    },
    wali: {
      label: 'Wali', ikon: 'user-round', cari: 'Cari wali atau santri',
      baris: (d, p) => d.wali.map((w) => ({ id: w.id, nama: w.nama, hubungan: w.hubungan, santri: sebut(p.santri, w.santri_ids) })),
      kolom: [{ judul: 'Wali', utama: true, isi: (b) => html`<strong>${b.nama}</strong>` }, { judul: 'Hubungan', isi: (b) => b.hubungan || '-' },
        { judul: 'Santri', isi: (b) => b.santri }]
    },
    pegawai: {
      label: 'Pegawai', ikon: 'briefcase', cari: 'Cari nama pegawai',
      baris: (d, p) => d.pegawai.map((x) => ({ id: x.id, nama: [x.nama, x.gelar].filter(Boolean).join(', '), peran: (x.peran || []).map((r) => PERAN[r] || r).join(', '),
        status: x.status, tugas: [sebut(p.halaqah, x.halaqah_ids), sebut(p.asrama, x.asrama_ids)].filter((t) => t !== '-').join(' · ') || '-' })),
      kolom: [{ judul: 'Pegawai', utama: true, isi: (b) => html`<strong>${b.nama}</strong>` }, { judul: 'Peran', isi: (b) => b.peran },
        { judul: 'Tugas', isi: (b) => b.tugas }, { judul: 'Status', isi: (b) => ui.badge(b.status) }]
    },
    halaqah: {
      label: 'Halaqah', ikon: 'book-open', cari: 'Cari halaqah',
      baris: (d, p) => d.halaqah.map((h) => ({ id: h.id, nama: h.nama, ustadz: p.pegawai.get(h.ustadz_id) || '-', tahun: h.tahun_ajaran,
        jumlah: d.santri.filter((s) => s.halaqah_id === h.id).length })),
      kolom: [{ judul: 'Halaqah', utama: true, isi: (b) => html`<strong>${b.nama}</strong>` }, { judul: 'Ustadz', isi: (b) => b.ustadz },
        { judul: 'Tahun Ajaran', isi: (b) => b.tahun || '-' }, { judul: 'Santri', angka: true, isi: (b) => b.jumlah }]
    },
    asrama: {
      label: 'Asrama', ikon: 'building-2', cari: 'Cari asrama',
      baris: (d, p) => d.asrama.map((a) => ({ id: a.id, nama: a.nama, pembina: sebut(p.pegawai, a.pembina_ids), jumlah: d.santri.filter((s) => s.asrama_id === a.id).length })),
      kolom: [{ judul: 'Asrama', utama: true, isi: (b) => html`<strong>${b.nama}</strong>` }, { judul: 'Musyrif', isi: (b) => b.pembina },
        { judul: 'Santri', angka: true, isi: (b) => b.jumlah }]
    },
    kelas: {
      label: 'Kelas', ikon: 'school', cari: 'Cari kelas',
      baris: (d) => d.kelas.map((k) => ({ id: k.id, nama: k.nama, level: k.level, pengajar: k.pengajar_nama || '-', jumlah: d.santri.filter((s) => (s.kelas_ids || []).includes(k.id)).length })),
      kolom: [{ judul: 'Kelas', utama: true, isi: (b) => html`<strong>${b.nama}</strong>` }, { judul: 'Level', isi: (b) => b.level || '-' },
        { judul: 'Pengajar', isi: (b) => b.pengajar }, { judul: 'Santri', angka: true, isi: (b) => b.jumlah }]
    }
  };

  const peta = (daftar) => new Map(daftar.map((x) => [x.id, x.nama]));
  const petaUnit = (d) => ({
    halaqah: peta(d.halaqah), asrama: peta(d.asrama), kelas: peta(d.kelas), santri: peta(d.santri), pegawai: peta(d.pegawai)
  });

  App.halamanIndukMudir = (el) => {
    const state = { tab: 'santri', unit: 'putra', q: '', hal: 1 };
    App.pasang(el, html`${ui.judul('Data Induk')}
      <div class="grid gap-3">
        <p class="text-sm text-teks-2">Hanya untuk dilihat. Nomor WhatsApp dan alamat tidak ditampilkan. Perubahan dilakukan Admin tiap unit.</p>
        <nav class="tab-bar" aria-label="Jenis data">${Object.entries(TAB).map(([k, x]) => html`
          <button type="button" class="tab gap-2" data-tab="${k}">${ui.ikon(x.ikon, 'size-4')}<span>${x.label}</span></button>`)}</nav>
        <div class="grid gap-3 sm:grid-cols-2 sm:max-w-xl">
          <label><span class="label-isian">Unit</span><select class="isian" data-unit>
            <option value="putra">Unit Putra</option><option value="putri">Unit Putri</option></select></label>
          <div data-wadah-cari></div>
        </div>
        <div data-hasil>${ui.memuat(3)}</div>
      </div>`);
    const bagian = (n) => el.querySelector('[data-' + n + ']');
    let data = null;

    function gambar() {
      const tab = TAB[state.tab];
      bagian('wadah-cari').dataset.untuk = state.tab;
      el.querySelectorAll('[data-tab]').forEach((b) => (b.dataset.tab === state.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
      if (!data) return;
      const s = data[state.unit];
      if (!s.ok) return App.pasang(bagian('hasil'), ui.peringatan('kuning', App.unit.nama(state.unit) + ' belum dapat dimuat: ' + s.pesan, 'triangle-alert'));
      const q = state.q.trim().toLowerCase();
      const semua = tab.baris(s.data, petaUnit(s.data)).filter((b) => !q || Object.values(b).some((v) => String(v).toLowerCase().includes(q)));
      App.pasang(bagian('hasil'), semua.length
        ? daftarBerhalaman({ semua, halaman: state.hal, label: tab.label + ' ' + App.unit.nama(state.unit), kolom: tab.kolom })
        : ui.kosong({ ikon: tab.ikon, judul: q ? 'Tidak ada yang cocok' : 'Belum ada data', teks: q ? 'Ubah kata pencarian.' : 'Belum ada data pada unit ini.' }));
    }

    App.pasang(bagian('wadah-cari'), isianCari('', TAB.santri.cari));
    bagian('wadah-cari').addEventListener('input', tunda((e) => { state.q = e.target.value; state.hal = 1; gambar(); }));
    el.addEventListener('change', (e) => { if (e.target.matches('[data-unit]')) { state.unit = e.target.value; state.hal = 1; gambar(); } });
    el.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.tab) {
        state.tab = t.dataset.tab; state.hal = 1; state.q = '';
        App.pasang(bagian('wadah-cari'), isianCari('', TAB[state.tab].cari));
        gambar();
      }
      if (t.dataset.halamanKe) { state.hal = Number(t.dataset.halamanKe); gambar(); }
    });
    return {
      tampil() {
        App.api.segar('mudirInduk', 'mudirInduk', {}, (d) => { data = d; gambar(); }, {
          segarMs: 60000, gagal: (r) => App.pasang(bagian('hasil'), ui.galat({ teks: r.message }))
        });
        gambar();
      }
    };
  };
})();
