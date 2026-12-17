/* Bagian bersama halaman Admin: tabel responsif, halaman berhalaman, dan kartu akun. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const PER_HALAMAN = 20;

  const nomorHalaman = (kini, jumlah) => {
    const tampil = new Set([1, jumlah, kini - 1, kini, kini + 1]);
    const urut = [...tampil].filter((n) => n >= 1 && n <= jumlah).sort((a, b) => a - b);
    return urut.flatMap((n, i) => (i && n - urut[i - 1] > 1 ? ['…', n] : [n]));
  };

  /**
   * Satu tabel untuk desktop yang berubah menjadi daftar kartu di HP.
   * kolom = [{ judul, isi(baris), utama, angka }]; aksi(baris) berisi tombol (boleh tidak ada).
   */
  const tabel = ({ label, kolom, baris, aksi, pilih }) => html`
    <div class="bingkai-tabel">
      <table class="tabel ${pilih ? 'tabel-pilih' : ''}" aria-label="${label}">
        <thead><tr>${pilih ? html`<th scope="col"><span class="sr-only">Pilih</span></th>` : ''}${kolom.map((k) => html`<th scope="col" class="${k.angka ? 'angka' : ''}">${k.judul}</th>`)}${aksi ? html`<th scope="col"><span class="sr-only">Tindakan</span></th>` : ''}</tr></thead>
        <tbody>${baris.map((b) => html`<tr data-baris="${b.id}">
          ${pilih ? html`<td class="pilih"><div><label class="centang-baris"><input type="checkbox" data-pilih="${b.id}" ${pilih.terpilih.has(b.id) ? 'checked' : ''} ${pilih.boleh(b) ? '' : 'disabled'}><span class="sr-only">Pilih ${pilih.nama(b)}</span></label></div></td>` : ''}
          ${kolom.map((k) => html`<td class="${k.utama ? 'utama' : ''} ${k.angka ? 'angka' : ''}" data-label="${k.judul}"><div>${k.isi(b)}</div></td>`)}
          ${aksi ? html`<td class="aksi"><div>${aksi(b)}</div></td>` : ''}</tr>`)}</tbody>
      </table>
    </div>`;

  /** Potong daftar sesuai halaman, lalu gambar tabel dan tombol halaman. */
  const daftarBerhalaman = ({ semua, halaman, ...opsi }) => {
    const jumlah = Math.max(1, Math.ceil(semua.length / PER_HALAMAN));
    const kini = Math.min(Math.max(1, halaman), jumlah);
    const awal = (kini - 1) * PER_HALAMAN;
    const bagian = semua.slice(awal, awal + PER_HALAMAN);
    return html`${tabel({ ...opsi, baris: bagian })}
      <nav class="paginasi" aria-label="Halaman">
        <p class="text-sm text-teks-2">${awal + 1}–${awal + bagian.length} dari ${semua.length}</p>
        ${jumlah > 1 ? html`<div class="flex flex-wrap items-center gap-1">
          <button type="button" class="pil" data-halaman-ke="${kini - 1}" aria-label="Halaman sebelumnya" ${kini === 1 ? 'disabled' : ''}>${ui.ikon('chevron-left')}</button>
          ${nomorHalaman(kini, jumlah).map((n) => (n === '…' ? html`<span class="px-1 text-teks-2">…</span>`
            : html`<button type="button" class="pil" data-halaman-ke="${n}" ${n === kini ? App.mentah('aria-current="page"') : ''}>${n}</button>`))}
          <button type="button" class="pil" data-halaman-ke="${kini + 1}" aria-label="Halaman berikutnya" ${kini === jumlah ? 'disabled' : ''}>${ui.ikon('chevron-right')}</button>
        </div>` : ''}
      </nav>`;
  };

  const isianCari = (nilai, contoh) => html`
    <label class="isian-cari">${ui.ikon('search', 'size-5')}<span class="sr-only">${contoh}</span>
      <input type="search" class="isian" data-cari value="${nilai}" placeholder="${contoh}" autocomplete="off"></label>`;

  /** Jalankan fungsi setelah pengetikan berhenti sebentar. */
  const tunda = (fungsi, ms = 150) => {
    let t = 0;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fungsi(...a), ms); };
  };

  /* ---------- Kartu akun berisi password sementara ---------- */
  const kartuAkun = ({ nama, username, password, unit }) => {
    // Akun Supreme masuk lewat pilihan "Supreme", bukan unit tempat Admin bekerja.
    const alamat = location.origin + location.pathname.replace(/index\.html$/, '') + '?unit=' + (unit || App.sesi.ambil().unit) + '#/masuk';
    const d = ui.dialog({
      judul: 'Kartu Akun', tahan: true,
      isi: html`
        <div class="kartu-akun" data-kartu-akun>
          ${ui.lambang(App.identitasPondok.ikon_url, 'size-12')}
          <p class="text-lg font-bold leading-snug">${nama}</p>
          <dl>
            <div><dt>Username</dt><dd data-username>${username}</dd></div>
            <div><dt>Password Sementara</dt><dd class="sandi" data-sandi>${password}</dd></div>
          </dl>
          <p class="text-sm font-semibold">Wajib diganti saat login pertama</p>
          <p class="text-sm wrap-anywhere">${alamat}</p>
        </div>
        <p class="text-sm text-teks-2">Password ini hanya tampil sekali. Cetak atau catat sebelum menutup.</p>
        <div class="grid grid-cols-2 gap-3">
          ${ui.tombol({ label: 'Cetak', ikon: 'printer', aksi: 'cetak-kartu' })}
          ${ui.tombol({ label: 'Tutup', varian: 'garis', aksi: 'tutup-dialog' })}
        </div>`
    });
    return d;
  };

  App.aksi('cetak-kartu', (tombol) => {
    document.getElementById('cetak')?.remove();
    const wadah = document.createElement('div');
    wadah.id = 'cetak';
    wadah.appendChild(tombol.closest('dialog').querySelector('[data-kartu-akun]').cloneNode(true));
    document.body.appendChild(wadah);
    document.body.classList.add('mencetak');
    const beres = () => { wadah.remove(); document.body.classList.remove('mencetak'); };
    window.addEventListener('afterprint', beres, { once: true });
    window.print();
  });

  /**
   * Formulir kecil dalam dialog. periksa(nilai) mengembalikan [isian, pesan] bila salah.
   * kirim(nilai, reqId) mengembalikan balasan server.
   */
  const formDialog = ({ judul, isi, periksa, kirim, sukses, simpan = 'Simpan', ikon = 'check' }) => {
    const d = ui.dialog({
      judul, tahan: true,
      isi: html`<form class="grid grid-cols-1 gap-4" novalidate>
        ${isi}
        <div data-pesan></div>
        <div class="grid grid-cols-2 gap-3">
          ${ui.tombol({ label: 'Batal', varian: 'garis', aksi: 'tutup-dialog' })}
          ${ui.tombol({ label: simpan, ikon, tipe: 'submit' })}
        </div>
      </form>`
    });
    const form = d.querySelector('form');
    pasangKirim({ form, periksa, kirim, sukses: (r, nilai) => { ui.tutupDialog(); sukses(r, nilai); } });
    return d;
  };

  /**
   * Alur kirim formulir: periksa, anti-dobel, galat di bawah isian, dan Kirim Ulang.
   * Formulir boleh punya lebih dari satu tombol kirim; yang ditekan diteruskan ke sukses().
   */
  const pasangKirim = ({ form, periksa, kirim, sukses, lain = [] }) => {
    const pesan = form.querySelector('[data-pesan]');
    const semula = new Map(); // isi tombol sebelum berubah menjadi Kirim Ulang
    let permintaan = { sidik: '', reqId: '' };
    let sedang = false;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const semuaTombol = [...form.querySelectorAll('[type="submit"]')];
      const tombol = e.submitter || semuaTombol[0];
      if (sedang || tombol.disabled) return;
      ui.bersihkanGalat(form);
      pesan.textContent = '';
      const nilai = ui.nilaiForm(form);
      const salah = periksa && periksa(nilai);
      if (salah) {
        if (!ui.galatIsian(form, salah[0], salah[1])) App.pasang(pesan, ui.peringatan('merah', salah[1]));
        return;
      }
      // Isi yang sama dikirim ulang dengan nomor permintaan yang sama, sehingga tidak tersimpan dua kali.
      const sidik = JSON.stringify(nilai);
      if (sidik !== permintaan.sidik) permintaan = { sidik, reqId: App.api.idUnik() };
      const akun = App.sesi.ambil()?.akunId;
      semula.forEach((isi, t) => { if (t !== tombol) { t.innerHTML = isi; semula.delete(t); } });
      if (!semula.has(tombol)) semula.set(tombol, tombol.innerHTML);
      sedang = true;
      ui.sibuk(tombol);
      const ikut = [...lain, ...semuaTombol.filter((t) => t !== tombol)];
      ikut.forEach((x) => { x.disabled = true; });
      const r = await kirim(nilai, permintaan.reqId);
      sedang = false;
      if (App.sesi.ambil()?.akunId !== akun) return;
      ikut.forEach((x) => { x.disabled = false; });
      ui.selesaiSibuk(tombol);
      // Selain gangguan jaringan, tombol kembali ke ikon dan tulisan aslinya.
      const ulang = !r.success && (r.code === 'JARINGAN' || r.retryable) && form.isConnected;
      if (ulang) App.pasang(tombol, html`${ui.ikon('refresh-cw')}<span>Kirim Ulang</span>`);
      else { tombol.innerHTML = semula.get(tombol); semula.delete(tombol); }
      if (r.success) {
        permintaan = { sidik: '', reqId: '' };
        sukses(r, nilai, tombol);
        return;
      }
      if (!form.isConnected) { ui.toast(r.message, 'gagal'); return; }
      if (!ulang) permintaan = { sidik: '', reqId: '' };
      if (r.isian && ui.galatIsian(form, r.isian, r.message)) return;
      App.pasang(pesan, ui.peringatan('merah', r.message));
    });
  };

  /** Nama jenis pesan WhatsApp untuk log dan dasbor. */
  const JENIS_PESAN = {
    otp: 'Kode OTP', info_akun: 'Info Akun', pelanggaran_berat: 'Pelanggaran Berat', tes: 'Pesan Tes',
    tagihan_baru: 'Tagihan Baru', tagihan_pengingat: 'Pengingat Tagihan', tagihan_lunas: 'Tagihan Lunas',
    rangkuman: 'Rangkuman Harian', rangkuman_contoh: 'Contoh Rangkuman', arsip: 'Arsip Media'
  };

  App.adminUmum = { daftarBerhalaman, isianCari, tunda, kartuAkun, formDialog, pasangKirim, JENIS_PESAN };
})();
