/* Komponen tampilan bersama. Semua teks dari data otomatis di-escape oleh App.html. */
(function () {
  'use strict';
  const App = window.App;
  const { html, mentah } = App;
  const ui = (App.ui = {});

  ui.ikon = (nama, kelas = 'size-5') => {
    const isi = window.IKON && window.IKON[nama];
    if (!isi) { console.warn('Ikon tidak ditemukan: ' + nama); return ''; }
    return mentah('<svg class="shrink-0 ' + App.esc(kelas) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + isi + '</svg>');
  };

  /** Lambang bawaan: bintang delapan. Diganti ikon dari Pengaturan Global bila ada. */
  ui.lambang = (url, kelas = 'size-11') => {
    const gambar = App.urlGambar(url);
    if (gambar) return html`<img data-lambang="${kelas}" src="${gambar}" alt="" class="${kelas} shrink-0 rounded-xl bg-white object-contain p-1">`;
    return html`<span data-lambang="${kelas}" class="${kelas} lambang-bawaan" aria-hidden="true">${mentah('<svg viewBox="0 0 48 48" class="size-3/4"><path fill="currentColor" d="M24.0 3.0 L30.2 9.2 L38.8 9.2 L38.8 17.8 L45.0 24.0 L38.8 30.2 L38.8 38.8 L30.2 38.8 L24.0 45.0 L17.8 38.8 L9.2 38.8 L9.2 30.2 L3.0 24.0 L9.2 17.8 L9.2 9.2 L17.8 9.2Z"/><circle cx="24" cy="24" r="6" fill="#f59e0b"/></svg>')}</span>`;
  };

  /* ---------- Identitas orang: foto selalu berpasangan dengan nama ---------- */
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  /** '2012-03-05' menjadi '5 Maret 2012'. */
  App.tanggal = (t) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(t || ''));
    return m ? Number(m[3]) + ' ' + BULAN[Number(m[2]) - 1] + ' ' + m[1] : '';
  };

  ui.inisial = (nama) => {
    const kata = String(nama || '').replace(/^(ust\.?|ustadz|ustadzah|bpk\.?|ibu)\s+/i, '').match(/[\p{L}\p{N}]+/gu) || [];
    return ((kata[0]?.[0] || '?') + (kata[1]?.[0] || '')).toUpperCase();
  };
  const UKURAN = { 32: 'size-8 text-xs', 44: 'size-11 text-sm', 72: 'size-18 text-xl' };
  ui.avatar = ({ nama, foto, fotoId, ukuran = 44, jenis = 'orang' }) => {
    const kelas = 'avatar ' + (UKURAN[ukuran] || UKURAN[44]);
    if (jenis === 'tamu') return html`<span class="${kelas}" aria-hidden="true">${ui.ikon('user-round', 'size-1/2')}</span>`;
    const url = App.urlGambar(foto);
    // Bila foto gagal dimuat, inisial di belakangnya tetap terlihat.
    return html`<span class="${kelas}" aria-hidden="true" ${fotoId ? html`data-foto-id="${fotoId}"` : ''}>${ui.inisial(nama)}${url ? html`<img src="${url}" alt="" loading="lazy" decoding="async" data-foto>` : ''}</span>`;
  };
  ui.identitas = ({ nama, sub, foto, fotoId, ukuran = 44, jenis, terang = false }) => html`
    <span class="identitas ${terang ? 'identitas-terang' : ''}">
      ${ui.avatar({ nama, foto, fotoId, ukuran, jenis })}
      <span class="min-w-0">
        <span class="identitas-nama ${ukuran === 72 ? 'text-lg' : ukuran === 32 ? 'text-sm' : ''}">${nama}</span>
        ${sub ? html`<span class="identitas-sub">${sub}</span>` : ''}
      </span>
    </span>`;
  document.addEventListener('error', (e) => {
    if (e.target.matches && e.target.matches('img[data-foto]')) e.target.remove();
  }, true);

  /* ---------- Status: selalu ikon dan teks ---------- */
  const STATUS = {
    'Hadir': ['hijau', 'circle-check'], 'Lunas': ['hijau', 'circle-check'], 'Tampil': ['hijau', 'eye'],
    'Terkirim': ['hijau', 'circle-check'], 'Aktif': ['hijau', 'circle-check'],
    'Izin': ['biru', 'info'], 'Antre': ['biru', 'clock'],
    'Sakit': ['kuning', 'thermometer'], 'Sebagian': ['kuning', 'circle-dashed'], 'Menunggu Konfirmasi': ['kuning', 'hourglass'],
    'Perhatian': ['kuning', 'circle-alert'], 'Ringan': ['kuning', 'flag'],
    'Sedang': ['jingga', 'flag'],
    'Alpa': ['merah', 'circle-x'], 'Belum Lunas': ['merah', 'circle-alert'], 'Gagal': ['merah', 'circle-x'],
    'Berat': ['pekat', 'triangle-alert'],
    'Apresiasi': ['toska', 'thumbs-up'],
    'Keluar': ['abu', 'log-out'], 'Ditolak': ['abu', 'circle-x'], 'Nonaktif': ['abu', 'circle-minus'],
    'Lulus': ['ungu', 'graduation-cap']
  };
  ui.daftarStatus = Object.keys(STATUS);
  ui.badge = (teks, warna, ikon) => {
    const [w, i] = STATUS[teks] || [warna || 'abu', ikon];
    return html`<span class="badge badge-${w}">${i ? ui.ikon(i, 'size-3.5') : ''}${teks}</span>`;
  };

  /* ---------- Tombol dan isian ---------- */
  ui.tombol = ({ label, varian = 'utama', ikon, aksi, tipe = 'button', penuh = false, nonaktif = false, data }) => html`
    <button type="${tipe}" class="tombol tombol-${varian} ${penuh ? 'w-full' : ''}"
      ${aksi ? html`data-aksi="${aksi}"` : ''} ${data ? html`data-nilai="${data}"` : ''} ${nonaktif ? 'disabled' : ''}>
      ${ikon ? ui.ikon(ikon) : ''}<span>${label}</span>
    </button>`;

  ui.isian = ({ id, label, tipe = 'text', nilai = '', bantuan, galat, wajib, nonaktif, autocomplete, opsi, maks, angka, contoh, nama }) => {
    const idBantu = (galat || bantuan) ? id + '-bantu' : '';
    const atribut = html`id="${id}" name="${nama || id}" class="isian" ${wajib ? 'required' : ''} ${nonaktif ? 'disabled' : ''}
      ${maks ? html`maxlength="${maks}"` : ''} ${angka ? html`inputmode="${angka}"` : ''} ${contoh ? html`placeholder="${contoh}"` : ''}
      ${galat ? mentah('aria-invalid="true"') : ''} ${idBantu ? html`aria-describedby="${idBantu}"` : ''}
      ${autocomplete ? html`autocomplete="${autocomplete}"` : ''}`;
    let kontrol;
    if (tipe === 'select') {
      kontrol = html`<select ${atribut}>${(opsi || []).map((o) => html`<option value="${o.nilai}" ${o.nilai === nilai ? 'selected' : ''}>${o.label}</option>`)}</select>`;
    } else if (tipe === 'textarea') {
      kontrol = html`<textarea ${atribut} rows="3">${nilai}</textarea>`;
    } else if (tipe === 'password') {
      kontrol = html`<span class="relative block"><input type="password" ${atribut} value="${nilai}">
        <button type="button" class="tombol-intip" data-aksi="intip-password" data-nilai="${id}" aria-label="Tampilkan password" aria-pressed="false" ${nonaktif ? 'disabled' : ''}>${ui.ikon('eye')}</button></span>`;
    } else {
      kontrol = html`<input type="${tipe}" ${atribut} value="${nilai}">`;
    }
    return html`<div>
      <label class="label-isian" for="${id}">${label}${wajib ? html` <span class="text-bahaya" aria-hidden="true">*</span>` : ''}</label>
      ${kontrol}
      ${galat ? html`<p class="pesan-galat" id="${idBantu}">${ui.ikon('circle-alert', 'size-4')}<span>${galat}</span></p>`
        : bantuan ? html`<p class="mt-1.5 text-sm text-teks-2" id="${idBantu}">${bantuan}</p>` : ''}
    </div>`;
  };
  App.aksi('intip-password', (tombol) => {
    const input = document.getElementById(tombol.dataset.nilai);
    const buka = input.type === 'password';
    input.type = buka ? 'text' : 'password';
    tombol.setAttribute('aria-pressed', String(buka));
    tombol.setAttribute('aria-label', buka ? 'Sembunyikan password' : 'Tampilkan password');
    App.pasang(tombol, ui.ikon(buka ? 'eye-off' : 'eye'));
  });

  /* ---------- Keadaan: kosong, galat, memuat ---------- */
  ui.kosong = ({ ikon = 'inbox', judul, teks, aksi }) => html`
    <div class="kartu keadaan">
      <span class="keadaan-ikon">${ui.ikon(ikon, 'size-8')}</span>
      <h2 class="text-lg font-semibold">${judul}</h2>
      ${teks ? html`<p class="max-w-md text-teks-2">${teks}</p>` : ''}
      ${aksi || ''}
    </div>`;
  ui.galat = ({ teks, aksi = 'muat-ulang' }) => html`
    <div class="kartu keadaan" role="alert">
      <span class="keadaan-ikon !bg-red-100 !text-red-800">${ui.ikon('wifi-off', 'size-8')}</span>
      <h2 class="text-lg font-semibold">Belum bisa dimuat</h2>
      <p class="max-w-md text-teks-2">${teks}</p>
      ${aksi ? ui.tombol({ label: 'Coba lagi', ikon: 'refresh-cw', aksi }) : ''}
    </div>`;
  ui.memuat = (baris = 3) => html`
    <div class="grid gap-3" role="status" aria-label="Memuat">
      ${Array.from({ length: baris }, () => html`<div class="rangka h-20"></div>`)}
    </div>`;

  /* ---------- Pesan singkat ---------- */
  ui.toast = (pesan, jenis = 'sukses') => {
    const wadah = document.getElementById('toast');
    const el = document.createElement('div');
    el.className = 'toast toast-' + jenis;
    if (jenis === 'gagal') el.setAttribute('role', 'alert');
    App.pasang(el, html`${ui.ikon(jenis === 'gagal' ? 'circle-x' : jenis === 'info' ? 'info' : 'circle-check')}<span>${pesan}</span>`);
    wadah.appendChild(el);
    setTimeout(() => el.remove(), jenis === 'gagal' ? 6000 : 3500);
  };

  /* ---------- Dialog dan lembar bawah memakai <dialog> bawaan (fokus terjaga, Esc menutup) ---------- */
  /** tahan: hanya ditutup lewat tombol, agar isian atau password tidak hilang tak sengaja. */
  ui.dialog = ({ judul, isi, jenis = 'tengah', tahan = false }) => {
    ui.tutupDialog();
    const d = document.createElement('dialog');
    d.className = 'dialog dialog-' + jenis;
    d.setAttribute('aria-labelledby', 'judul-dialog');
    App.pasang(d, html`
      <div class="dialog-isi">
        <div class="flex items-center justify-between gap-3">
          <h2 id="judul-dialog" class="text-lg font-semibold">${judul}</h2>
          <button type="button" class="tombol-ikon" data-aksi="tutup-dialog" aria-label="Tutup">${ui.ikon('x')}</button>
        </div>
        ${isi}
      </div>`);
    d.addEventListener('click', (e) => { if (e.target === d && !tahan) ui.tutupDialog(); });
    if (tahan) d.addEventListener('cancel', (e) => e.preventDefault());
    d.addEventListener('close', () => d.remove());
    document.body.appendChild(d);
    d.showModal();
    return d;
  };
  ui.tutupDialog = () => document.querySelectorAll('dialog.dialog').forEach((d) => { d.close(); d.remove(); });
  App.aksi('tutup-dialog', ui.tutupDialog);

  ui.konfirmasi = ({ judul, teks, ya, bahaya = false, lanjut }) => {
    const d = ui.dialog({
      judul,
      isi: html`<p class="text-teks-2">${teks}</p>
        <div class="grid grid-cols-2 gap-3">
          ${ui.tombol({ label: 'Batal', varian: 'garis', aksi: 'tutup-dialog' })}
          <button type="button" class="tombol ${bahaya ? 'tombol-bahaya' : 'tombol-utama'}" data-ya>${ya}</button>
        </div>`
    });
    d.querySelector('[data-ya]').addEventListener('click', () => { ui.tutupDialog(); lanjut(); });
  };

  /* ---------- Rincian label dan nilai ---------- */
  ui.rincian = (baris) => html`<dl class="rincian">${baris.map(([label, nilai]) => html`
    <div><dt>${label}</dt><dd>${nilai === '' || nilai == null ? '-' : nilai}</dd></div>`)}</dl>`;

  /* ---------- Bingkai foto 3:4 ---------- */
  const SILUET = '<svg class="siluet" viewBox="0 0 60 80" aria-hidden="true" fill="currentColor"><circle cx="30" cy="30" r="13"/><path d="M8 74c0-14 9.800-23 22-23s22 9 22 23z"/></svg>';
  ui.fotoKotak = ({ nama, fotoId, kelas = '' }) => html`
    <span class="foto-34 ${kelas}" role="img" aria-label="${fotoId ? 'Foto ' : 'Belum ada foto '}${nama}" ${fotoId ? html`data-foto-id="${fotoId}" data-foto-besar` : ''}>${App.mentah(SILUET)}</span>`;

  /* ---------- Peringatan dalam halaman ---------- */
  const IKON_PERINGATAN = { merah: 'circle-x', kuning: 'lock', biru: 'info' };
  ui.peringatan = (warna, teks, ikon) => html`
    <p class="peringatan peringatan-${warna}" ${warna === 'merah' ? html`role="alert"` : html`role="status"`}>${ui.ikon(ikon || IKON_PERINGATAN[warna], 'size-5')}<span>${teks}</span></p>`;

  /* ---------- Tombol sedang bekerja ---------- */
  ui.sibuk = (tombol, teks = 'Menyimpan…') => {
    if (!tombol.dataset.asli) tombol.dataset.asli = tombol.innerHTML;
    tombol.disabled = true;
    tombol.setAttribute('aria-busy', 'true');
    App.pasang(tombol, html`${ui.ikon('loader-circle', 'size-5 animate-spin')}<span>${teks}</span>`);
  };
  ui.selesaiSibuk = (tombol) => {
    if (tombol.dataset.asli) tombol.innerHTML = tombol.dataset.asli;
    delete tombol.dataset.asli;
    tombol.disabled = false;
    tombol.removeAttribute('aria-busy');
  };

  /* ---------- Pilihan berbentuk keping (boleh banyak) ---------- */
  ui.keping = ({ nama, label, opsi, terpilih = [], wajib, kosong }) => html`
    <fieldset data-kelompok="${nama}">
      <legend class="label-isian">${label}${wajib ? html` <span class="text-bahaya" aria-hidden="true">*</span>` : ''}</legend>
      ${opsi.length ? html`<div class="flex flex-wrap gap-2">${opsi.map((o) => html`
        <label class="keping"><input type="checkbox" class="sr-only" name="${nama}" data-daftar value="${o.nilai}" ${terpilih.includes(o.nilai) ? 'checked' : ''}>
          <span>${ui.ikon('check', 'size-4 centang')}<span class="min-w-0">${o.label}${o.ket ? html`<small>${o.ket}</small>` : ''}</span></span></label>`)}</div>`
        : html`<p class="text-sm text-teks-2">${kosong}</p>`}
    </fieldset>`;

  /* ---------- Saklar hidup atau mati ---------- */
  ui.saklar = (nama, label, ket, aktif) => html`
    <label class="saklar">
      <span class="min-w-0"><span class="block font-semibold">${label}</span>${ket ? html`<span class="block text-sm text-teks-2">${ket}</span>` : ''}</span>
      <input type="checkbox" role="switch" name="${nama}" ${aktif ? 'checked' : ''}><span class="saklar-rel" aria-hidden="true"></span>
    </label>`;

  /* ---------- Formulir ---------- */
  /** Nilai formulir sebagai objek; kelompok keping menjadi daftar. */
  ui.nilaiForm = (form) => {
    const hasil = {};
    form.querySelectorAll('[data-kelompok]').forEach((k) => { hasil[k.dataset.kelompok] = []; });
    form.querySelectorAll('input[name], select[name], textarea[name]').forEach((el) => {
      if (el.type === 'file' || el.closest('[hidden]')) return;
      if (el.hasAttribute('data-daftar')) { if (el.checked) hasil[el.name].push(el.value); return; }
      if ((el.type === 'radio' || el.type === 'checkbox') && !el.checked) return;
      hasil[el.name] = el.value;
    });
    return hasil;
  };
  const bersihkanGalat = (wadah) => {
    wadah.querySelectorAll('[data-galat]').forEach((p) => p.remove());
    wadah.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  };
  ui.bersihkanGalat = bersihkanGalat;
  /** Tampilkan pesan di bawah isian yang salah. Mengembalikan false bila isiannya tidak ditemukan. */
  ui.galatIsian = (form, nama, pesan) => {
    bersihkanGalat(form);
    const kelompok = form.querySelector('[data-kelompok="' + nama + '"]');
    const el = kelompok ? null : form.querySelector('[name="' + nama + '"]');
    if (!kelompok && !el) return false;
    const p = document.createElement('p');
    p.className = 'pesan-galat';
    p.dataset.galat = '';
    p.id = 'galat-' + nama;
    p.setAttribute('role', 'alert');
    App.pasang(p, html`${ui.ikon('circle-alert', 'size-4')}<span>${pesan}</span>`);
    if (kelompok) kelompok.appendChild(p);
    else {
      el.setAttribute('aria-invalid', 'true');
      el.setAttribute('aria-describedby', p.id);
      el.closest('div').appendChild(p);
    }
    (kelompok ? kelompok.querySelector('input') : el)?.focus();
    p.scrollIntoView({ block: 'nearest' });
    return true;
  };
  /** Hapus tanda galat begitu isian diubah. */
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (el.getAttribute?.('aria-invalid') !== 'true') return;
    el.removeAttribute('aria-invalid');
    el.closest('div')?.querySelector('[data-galat]')?.remove();
  });

  /** Judul halaman. */
  ui.judul = (judul, keterangan) => html`
    <header class="mb-4">
      <h1 class="text-2xl font-bold tracking-tight" tabindex="-1">${judul}</h1>
      ${keterangan ? html`<p class="mt-1 text-teks-2">${keterangan}</p>` : ''}
    </header>`;
})();
