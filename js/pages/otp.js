/* Aktivasi akun dan lupa password: username, kode OTP WhatsApp, lalu password baru. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui, mentah } = App;

  const MODE = {
    aktivasi: { judul: 'Aktivasi Akun', pengantar: 'Buat password untuk akun yang sudah disiapkan Admin.' },
    lupa: { judul: 'Lupa Password', pengantar: 'Buat password baru. Semua perangkat lama akan keluar.' }
  };
  const KUNCI = 'lptq:v1:otp';

  /* Langkah 2 diingat di tab ini, karena HP sering memuat ulang halaman saat pindah ke WhatsApp. */
  const ingatan = {
    ambil() {
      try {
        const v = JSON.parse(sessionStorage.getItem(KUNCI));
        return v && v.habisPada > Date.now() ? v : null;
      } catch (e) { return null; }
    },
    tulis(v) { try { sessionStorage.setItem(KUNCI, JSON.stringify(v)); } catch (e) { /* tetap jalan */ } },
    hapus() { try { sessionStorage.removeItem(KUNCI); } catch (e) { /* abaikan */ } }
  };

  const LANGKAH = ['Username', 'Kode OTP', 'Password'];
  const titik = (aktif) => html`<ol class="titik-langkah" aria-label="Langkah ${Math.min(aktif + 1, 3)} dari 3">
    ${LANGKAH.map((l, i) => html`<li class="${i < aktif ? 'selesai' : ''}" ${i === aktif ? App.mentah('aria-current="step"') : ''}>
      <span>${i < aktif ? ui.ikon('check', 'size-4') : i + 1}</span><span class="sr-only">${l}</span></li>`)}
  </ol>`;

  const menitDetik = (ms) => {
    const d = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(d / 60) + ':' + String(d % 60).padStart(2, '0');
  };

  App.halamanOtp = (akar, mode) => {
    const teks = MODE[mode];
    App.pasang(akar, html`
      <header class="motif px-4 py-5 text-white">
        <div class="mx-auto flex max-w-md items-center gap-3">
          ${ui.lambang(App.identitasPondok.ikon_url)}
          <span class="min-w-0 font-semibold leading-snug" data-nama-pondok>${App.identitasPondok.nama_pondok}</span>
        </div>
      </header>
      <main class="mx-auto grid max-w-md grid-cols-1 gap-3 px-4 py-6">
        <section class="kartu grid grid-cols-1 gap-4 lg:p-8" data-otp></section>
        <a href="#/masuk" class="tombol tombol-polos" data-kembali>${ui.ikon('arrow-left')}<span>Kembali ke Masuk</span></a>
      </main>`);
    const kartu = akar.querySelector('[data-otp]');
    let hitung = 0;
    // Permintaan dengan isi sama diulang memakai nomor yang sama, sehingga kode tidak terkirim dua kali.
    const nomor = new Map();
    const kirim = async (aksi, data, unit) => {
      const sidik = aksi + JSON.stringify(data) + unit;
      if (!nomor.has(sidik)) nomor.set(sidik, App.api.idUnik());
      const r = await App.api.tulis(aksi, data, { unit, reqId: nomor.get(sidik) });
      if (r.success || !(r.retryable || r.code === 'JARINGAN')) nomor.delete(sidik);
      return r;
    };

    const kepala = (aktif) => html`
      ${titik(aktif)}
      <div class="grid gap-1 text-center">
        <h1 class="text-2xl font-bold tracking-tight" tabindex="-1">${teks.judul}</h1>
        <p class="text-sm text-teks-2">${teks.pengantar}</p>
      </div>
      <div data-pesan></div>`;
    const gambar = (isi) => {
      clearInterval(hitung);
      App.pasang(kartu, isi);
    };
    const pesan = (warna, isi, ikon) => {
      const el = kartu.querySelector('[data-pesan]');
      if (el) App.pasang(el, isi ? ui.peringatan(warna, isi, ikon) : '');
    };
    const fokusJudul = () => kartu.querySelector('h1')?.focus({ preventScroll: true });

    /* ---------- Langkah 1: unit dan username ---------- */
    function langkahUsername(awal = '') {
      const unit = App.unit.ambil();
      gambar(html`${kepala(0)}
        <form class="grid grid-cols-1 gap-4" novalidate>
          <fieldset>
            <legend class="label-isian">Pilih Unit</legend>
            <div class="pilih-unit">
              ${['putra', 'putri'].map((u) => html`<label><input type="radio" name="unit" value="${u}" class="sr-only" ${u === unit ? 'checked' : ''}><span>${App.unit.nama(u)}</span></label>`)}
            </div>
          </fieldset>
          ${ui.isian({ id: 'username', label: 'Username', autocomplete: 'username', maks: 60, nilai: awal, contoh: 'wali.namaanak atau nama.depan' })}
          ${ui.tombol({ label: 'Kirim Kode OTP', ikon: 'send', tipe: 'submit', penuh: true })}
          <p class="text-center text-sm text-teks-2">Kode dikirim ke WhatsApp terdaftar.</p>
        </form>`);
      const form = kartu.querySelector('form');
      const nama = form.querySelector('#username');
      nama.autocapitalize = 'none';
      nama.spellcheck = false;
      const tombol = form.querySelector('[type="submit"]');
      const cekUnit = () => {
        const u = App.unit.ambil();
        if (!App.api.terpasang(u)) return pesan('biru', 'Server ' + App.unit.nama(u) + ' belum dipasang.');
        pesan();
        App.api.hangatkan(u);
      };
      form.addEventListener('change', (e) => {
        if (e.target.name !== 'unit') return;
        App.unit.pilih(e.target.value);
        cekUnit();
      });
      cekUnit();
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (tombol.disabled) return;
        ui.bersihkanGalat(form);
        const username = nama.value.trim().toLowerCase();
        if (!username) return ui.galatIsian(form, 'username', 'Username wajib diisi.');
        const u = App.unit.ambil();
        // Kode untuk akun ini baru saja diminta: lanjutkan tanpa meminta lagi.
        const lama = ingatan.ambil();
        if (lama && lama.mode === mode && lama.unit === u && lama.username === username && lama.ulangPada > Date.now()) return langkahKode(lama);
        pesan();
        ui.sibuk(tombol, 'Mengirim…');
        const r = await kirim('otpMinta', { username }, u);
        if (!form.isConnected) return;
        ui.selesaiSibuk(tombol);
        if (r.success) {
          const catatan = { mode, unit: u, username, ulangPada: Date.now() + r.data.tunggu * 1000, habisPada: Date.now() + r.data.berlaku * 1000 };
          ingatan.tulis(catatan);
          langkahKode(catatan);
          return;
        }
        if (r.isian && ui.galatIsian(form, r.isian, r.message)) return;
        pesan(r.code === 'TUNGGU' || r.code === 'WA_NONAKTIF' ? 'kuning' : 'merah', r.message, r.code === 'WA_NONAKTIF' ? 'info' : r.code === 'TUNGGU' ? 'clock' : undefined);
      });
    }

    /* ---------- Langkah 2: kode 6 angka ---------- */
    function langkahKode(catatan) {
      gambar(html`${kepala(1)}
        <form class="grid grid-cols-1 gap-4" novalidate>
          <p class="text-center text-sm">Masukkan 6 angka untuk akun <strong class="wrap-anywhere">${catatan.username}</strong> (${App.unit.nama(catatan.unit)}).</p>
          <div>
            <div class="otp">
              <input id="kode" name="kode" type="text" inputmode="numeric" autocomplete="one-time-code" aria-label="Kode OTP 6 angka">
              <div class="otp-kotak" aria-hidden="true">${Array.from({ length: 6 }, () => mentah('<span></span>'))}</div>
            </div>
          </div>
          <p class="text-center text-sm font-semibold text-deep" data-sisa></p>
          ${ui.tombol({ label: 'Lanjut', ikon: 'arrow-right', tipe: 'submit', penuh: true })}
          <div class="grid justify-items-center gap-1">
            <button type="button" class="tombol tombol-polos" data-ulang></button>
            <button type="button" class="tombol tombol-polos tombol-kecil" data-ganti>Ganti username</button>
          </div>
          <p class="text-center text-sm text-teks-2">Kode tidak masuk? Periksa username, atau minta kartu akun ke Admin.</p>
        </form>`);
      const form = kartu.querySelector('form');
      const input = form.querySelector('#kode');
      const kotak = [...form.querySelectorAll('.otp-kotak span')];
      const tombol = form.querySelector('[type="submit"]');
      const ulang = form.querySelector('[data-ulang]');
      const sisa = form.querySelector('[data-sisa]');
      let memeriksa = false;

      const gambarKotak = () => {
        kotak.forEach((s, i) => {
          s.textContent = input.value[i] || '';
          s.classList.toggle('aktif', document.activeElement === input && i === Math.min(input.value.length, 5));
        });
      };
      const detak = () => {
        if (!form.isConnected) return clearInterval(hitung);
        const habis = catatan.habisPada - Date.now();
        sisa.textContent = habis > 0 ? 'Berlaku ' + menitDetik(habis) : 'Kode sudah kedaluwarsa. Kirim ulang.';
        if (ulang.getAttribute('aria-busy')) return;
        const tunggu = Math.ceil((catatan.ulangPada - Date.now()) / 1000);
        ulang.disabled = tunggu > 0;
        const label = tunggu > 0 ? 'Kirim ulang (' + tunggu + ' detik)' : 'Kirim ulang';
        if (ulang.textContent !== label) ulang.textContent = label;
      };
      detak();
      hitung = setInterval(detak, 500);

      const periksa = async () => {
        if (memeriksa) return;
        ui.bersihkanGalat(form);
        pesan();
        const kode = input.value;
        if (kode.length !== 6) return ui.galatIsian(form, 'kode', 'Isi 6 angka.');
        memeriksa = true;
        ui.sibuk(tombol, 'Memeriksa…');
        const r = await kirim('otpCek', { username: catatan.username, kode }, catatan.unit);
        if (!form.isConnected) return;
        memeriksa = false;
        ui.selesaiSibuk(tombol);
        if (r.success) {
          ingatan.hapus();
          langkahPassword({ ...catatan, username: r.data.username, tiket: r.data.tiket });
          return;
        }
        if (r.code === 'TIDAK_VALID' || r.code === 'HABIS') {
          input.value = '';
          ui.galatIsian(form, 'kode', r.message.replace(/\.$/, ''));
          gambarKotak();
          return;
        }
        pesan('merah', r.message);
      };

      input.addEventListener('input', () => {
        const bersih = input.value.replace(/\D/g, '').slice(0, 6);
        if (bersih !== input.value) input.value = bersih;
        gambarKotak();
        if (bersih.length === 6) periksa();
      });
      input.addEventListener('focus', gambarKotak);
      input.addEventListener('blur', gambarKotak);
      form.addEventListener('submit', (e) => { e.preventDefault(); periksa(); });
      form.querySelector('[data-ganti]').addEventListener('click', () => { langkahUsername(catatan.username); fokusJudul(); });
      ulang.addEventListener('click', async () => {
        pesan();
        ui.bersihkanGalat(form);
        ui.sibuk(ulang, 'Mengirim…');
        const r = await kirim('otpMinta', { username: catatan.username }, catatan.unit);
        if (!form.isConnected) return;
        ui.selesaiSibuk(ulang);
        if (r.success) {
          catatan = { ...catatan, ulangPada: Date.now() + r.data.tunggu * 1000, habisPada: Date.now() + r.data.berlaku * 1000 };
          ingatan.tulis(catatan);
          input.value = '';
          gambarKotak();
          ui.toast('Kode baru dikirim.');
          input.focus();
        } else pesan(r.code === 'TUNGGU' || r.code === 'WA_NONAKTIF' ? 'kuning' : 'merah', r.message, r.code === 'TUNGGU' ? 'clock' : undefined);
        detak();
      });
      input.focus({ preventScroll: true });
    }

    /* ---------- Langkah 3: password baru ---------- */
    function langkahPassword(catatan) {
      gambar(html`${kepala(2)}
        <form class="grid grid-cols-1 gap-4" novalidate>
          <input type="text" class="sr-only" autocomplete="username" value="${catatan.username}" readonly tabindex="-1" aria-hidden="true">
          ${ui.isian({ id: 'baru', label: 'Password Baru', tipe: 'password', autocomplete: 'new-password', maks: 100, bantuan: 'Minimal 6 karakter.' })}
          ${ui.isian({ id: 'ulang', label: 'Ulangi Password', tipe: 'password', autocomplete: 'new-password', maks: 100 })}
          ${ui.tombol({ label: 'Simpan', ikon: 'check', tipe: 'submit', penuh: true })}
        </form>`);
      const form = kartu.querySelector('form');
      const tombol = form.querySelector('[type="submit"]');
      fokusJudul();
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (tombol.disabled) return;
        ui.bersihkanGalat(form);
        pesan();
        const v = ui.nilaiForm(form);
        if ((v.baru || '').length < 6) return ui.galatIsian(form, 'baru', 'Password baru minimal 6 karakter.');
        if (v.baru !== v.ulang) return ui.galatIsian(form, 'ulang', 'Ulangi password dengan isi yang sama.');
        ui.sibuk(tombol);
        const r = await kirim('otpSimpan', { tiket: catatan.tiket, baru: v.baru }, catatan.unit);
        if (!form.isConnected) return;
        ui.selesaiSibuk(tombol);
        if (r.success) {
          App.router.reset();
          App.unit.pilih(catatan.unit);
          App.sesi.mulai(r.data.profil, r.data.token, catatan.unit);
          App.sesi.portal().forEach((p) => App.muatSkrip('js/pages/' + p + '.js').catch(() => {}));
          selesai();
          return;
        }
        if (r.code === 'HABIS') {
          gambar(html`${kepala(2)}
            ${ui.tombol({ label: 'Minta Kode Baru', ikon: 'refresh-cw', penuh: true, data: 'ulang' })}`);
          pesan('kuning', r.message, 'clock');
          kartu.querySelector('button').addEventListener('click', () => { langkahUsername(catatan.username); fokusJudul(); });
          return;
        }
        if (r.isian && ui.galatIsian(form, r.isian, r.message)) return;
        pesan('merah', r.message);
      });
    }

    function selesai() {
      akar.querySelector('[data-kembali]').remove();
      const lanjut = App.butuhFoto(App.sesi.ambil()) ? '#/foto' : '#/';
      gambar(html`${titik(3)}
        <div class="grid justify-items-center gap-3 py-4 text-center">
          <span class="bintang-sukses">${ui.ikon('check', 'size-10')}</span>
          <h1 class="text-2xl font-bold tracking-tight" tabindex="-1">Password tersimpan</h1>
          <p class="text-teks-2">Anda sudah masuk. Gunakan password ini saat masuk berikutnya.</p>
        </div>
        <a href="${lanjut}" class="tombol tombol-utama">${ui.ikon('arrow-right')}<span>Lanjutkan</span></a>`);
      fokusJudul();
    }

    const lama = ingatan.ambil();
    if (lama && lama.mode === mode) {
      App.unit.pilih(lama.unit);
      langkahKode(lama);
    } else langkahUsername();
  };
})();
