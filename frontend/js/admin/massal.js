/* Admin: tindakan untuk banyak akun sekaligus (Kirim Info Akun dan Cetak Kartu Akun). */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const PER_KARTU = 5; // akun per permintaan, agar tiap permintaan tetap cepat
  const PER_INFO = 200;

  const potong = (daftar, n) => Array.from({ length: Math.ceil(daftar.length / n) }, (_, i) => daftar.slice(i * n, (i + 1) * n));
  const masihMasuk = (akunId) => App.sesi.ambil()?.akunId === akunId;

  /* ---------- Kirim Info Akun ---------- */
  function kirimInfo(ids, selesai) {
    ui.konfirmasi({
      judul: 'Kirim info akun ke ' + ids.length + ' akun?',
      teks: 'Username dan tautan halaman masuk dikirim lewat WhatsApp, tanpa password. Pesan dikirim bertahap pukul 07.00–20.00.',
      ya: 'Kirim Info Akun',
      lanjut: () => {
        const bagian = potong(ids, PER_INFO).map((x) => ({ ids: x, reqId: App.api.idUnik() }));
        const total = { antre: 0, sudahAntre: 0, nonaktif: 0, tanpaNomor: [], diLuarJam: false };
        const akunId = App.sesi.ambil().akunId;
        let ke = 0;
        const jalan = async () => {
          const d = ui.dialog({ judul: 'Memasukkan ke antrean', tahan: true, isi: ui.memuat(1) });
          while (ke < bagian.length) {
            const r = await App.api.tulis('akunKirimInfo', { ids: bagian[ke].ids }, { reqId: bagian[ke].reqId });
            if (!masihMasuk(akunId)) return;
            if (!r.success) return gagal(r, d);
            ['antre', 'sudahAntre', 'nonaktif'].forEach((k) => { total[k] += r.data[k]; });
            total.tanpaNomor.push(...r.data.tanpaNomor);
            total.diLuarJam = r.data.diLuarJam;
            ke++;
          }
          App.api.basi();
          selesai();
          ui.dialog({
            judul: 'Info akun masuk antrean', tahan: true,
            isi: html`<div class="grid gap-2" data-hasil-info>
              <p><strong>${total.antre}</strong> pesan masuk antrean.</p>
              ${total.sudahAntre ? html`<p>${total.sudahAntre} akun sudah ada di antrean.</p>` : ''}
              ${total.nonaktif ? html`<p>${total.nonaktif} akun tidak aktif dilewati.</p>` : ''}
              ${total.tanpaNomor.length ? ui.peringatan('kuning', 'Belum punya nomor WhatsApp: ' + total.tanpaNomor.join(', '), 'triangle-alert') : ''}
              ${total.antre && total.diLuarJam ? ui.peringatan('biru', 'Di luar jam kirim. Pesan dikirim mulai pukul 07.00.', 'clock') : ''}
            </div>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              ${ui.tombol({ label: 'Tutup', varian: 'garis', aksi: 'tutup-dialog' })}
              <a href="#/admin/notifikasi" class="tombol tombol-utama">Lihat Log</a>
            </div>`
          });
        };
        const gagal = (r, d) => {
          if (!d.isConnected) return ui.toast(r.message, 'gagal');
          const perluAtur = r.code === 'WA_NONAKTIF';
          const g = ui.dialog({
            judul: 'Belum terkirim', tahan: true,
            isi: html`${ui.peringatan(perluAtur ? 'kuning' : 'merah', r.message, perluAtur ? 'info' : undefined)}
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                ${ui.tombol({ label: 'Tutup', varian: 'garis', aksi: 'tutup-dialog' })}
                ${perluAtur ? html`<a href="#/admin/notifikasi" class="tombol tombol-utama">Buka Notifikasi WA</a>`
                  : html`<button type="button" class="tombol tombol-utama" data-coba>${ui.ikon('refresh-cw')}<span>Coba Lagi</span></button>`}
              </div>`
          });
          g.querySelector('[data-coba]')?.addEventListener('click', jalan);
        };
        jalan();
      }
    });
  }

  /* ---------- Cetak Kartu Akun ---------- */
  /** selesai(ids) dipanggil dengan akun yang passwordnya sudah diganti. */
  function cetakKartu(ids, selesai) {
    ui.konfirmasi({
      judul: 'Buat kartu untuk ' + ids.length + ' akun?',
      teks: 'Tiap akun mendapat password sementara baru. Password lama tidak berlaku, termasuk yang dibuat sendiri oleh pemiliknya, dan akun itu keluar dari semua perangkat.',
      ya: 'Buat Kartu',
      lanjut: () => {
        // Nomor permintaan tetap per bagian: percobaan ulang menghasilkan password yang sama dengan yang berlaku.
        const bagian = potong(ids, PER_KARTU).map((x) => ({ ids: x, reqId: App.api.idUnik() }));
        const kartu = [];
        const dilewati = [];
        const akunId = App.sesi.ambil().akunId;
        let ke = 0;
        // Muat pembuat PDF sejak awal agar unduhan langsung siap.
        App.muatSkrip('js/vendor/pdf-lib.min.js').catch(() => {});

        const jalan = async () => {
          const d = ui.dialog({
            judul: 'Membuat password sementara', tahan: true,
            isi: html`<p role="status" data-kemajuan></p><progress class="kemajuan" max="${ids.length}" value="0"></progress>
              <p class="text-sm text-teks-2">Jangan tutup halaman ini.</p>`
          });
          d.querySelector('[data-aksi="tutup-dialog"]').remove();
          const gambar = () => {
            const n = Math.min(ke * PER_KARTU, ids.length);
            d.querySelector('[data-kemajuan]').textContent = n + ' dari ' + ids.length + ' akun';
            d.querySelector('progress').value = n;
          };
          while (ke < bagian.length) {
            gambar();
            const r = await App.api.tulis('akunKartu', { ids: bagian[ke].ids }, { reqId: bagian[ke].reqId });
            if (!masihMasuk(akunId)) return;
            if (!r.success) return hasil(r.message);
            kartu.push(...r.data.kartu);
            dilewati.push(...r.data.dilewati);
            ke++;
          }
          hasil('');
        };

        /** Ringkasan akhir. Bila berhenti di tengah, kartu yang sudah jadi tetap bisa diunduh. */
        function hasil(galat) {
          let diunduh = false;
          let siapTutup = false;
          const d = ui.dialog({
            judul: galat ? 'Berhenti di tengah jalan' : 'Kartu akun siap', tahan: true,
            isi: html`${galat ? ui.peringatan('merah', galat) : ''}
              <p data-hasil-kartu><strong>${kartu.length}</strong> kartu siap diunduh.</p>
              ${dilewati.length ? ui.peringatan('kuning', 'Dilewati: ' + dilewati.map((x) => (x.nama || 'akun') + ' (' + x.alasan.replace(/\.$/, '') + ')').join(', '), 'triangle-alert') : ''}
              ${kartu.length ? html`<p class="text-sm text-teks-2">Password hanya ada di berkas ini. Unduh sebelum menutup.</p>` : ''}
              <div data-pesan></div>
              ${galat ? html`<button type="button" class="tombol tombol-garis" data-coba>${ui.ikon('refresh-cw')}<span>Lanjutkan Membuat</span></button>` : ''}
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button type="button" class="tombol tombol-utama" data-unduh ${kartu.length ? '' : 'disabled'}>${ui.ikon('download')}<span>Unduh PDF</span></button>
                <button type="button" class="tombol tombol-garis" data-tutup>Tutup</button>
              </div>`
          });
          const pesan = d.querySelector('[data-pesan]');
          const akhiri = () => { ui.tutupDialog(); selesai(kartu.map((k) => k.id)); };
          d.querySelector('[data-aksi="tutup-dialog"]').remove();
          d.querySelector('[data-coba]')?.addEventListener('click', jalan);
          d.querySelector('[data-unduh]').addEventListener('click', async (e) => {
            const t = e.currentTarget;
            ui.sibuk(t, 'Menyiapkan…');
            try {
              const blob = await App.kartuPdf.buat(kartu);
              App.kartuPdf.unduh(blob, 'kartu-akun-' + App.sesi.ambil().unit + '.pdf');
              diunduh = true;
              App.pasang(pesan, ui.peringatan('biru', 'PDF diunduh. Cek folder unduhan.', 'circle-check'));
            } catch (x) {
              console.error(x);
              App.pasang(pesan, ui.peringatan('merah', 'PDF belum bisa dibuat. Periksa koneksi lalu coba lagi.'));
            }
            ui.selesaiSibuk(t);
          });
          d.querySelector('[data-tutup]').addEventListener('click', () => {
            if (!kartu.length || diunduh || siapTutup) return akhiri();
            siapTutup = true;
            App.pasang(pesan, ui.peringatan('kuning', 'PDF belum diunduh. Tekan Tutup sekali lagi untuk membuangnya.', 'triangle-alert'));
          });
        }
        jalan();
      }
    });
  }

  App.adminMassal = { kirimInfo, cetakKartu };
})();
