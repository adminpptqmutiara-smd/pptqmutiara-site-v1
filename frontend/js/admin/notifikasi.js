/* Admin: koneksi WhatsApp (Fonnte), pesan tes, rangkuman harian, dan log antrean. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const { daftarBerhalaman, pasangKirim } = App.adminUmum;

  // Fonnte menulis nama bulan dalam bahasa Inggris.
  const BULAN = { January: 'Januari', February: 'Februari', March: 'Maret', May: 'Mei', June: 'Juni', July: 'Juli', August: 'Agustus', October: 'Oktober', December: 'Desember' };
  const bulanIndonesia = (t) => String(t || '').replace(/[A-Z][a-z]+/g, (b) => BULAN[b] || b);

  const JENIS = App.adminUmum.JENIS_PESAN;
  const BAGIAN_RANGKUMAN = [
    ['setoran', 'Setoran hafalan'], ['absen', 'Absensi'], ['pelanggaran', 'Pelanggaran'], ['tamu', 'Tamu'],
    ['kegiatan', 'Kegiatan asrama'], ['keuangan', 'Keuangan'], ['petugas', 'Petugas belum mengisi']
  ];
  const isianHari = (nama, label, nilai) => html`<div><label class="label-isian" for="wa-${nama}">${label}</label>
    <input type="number" id="wa-${nama}" name="${nama}" class="isian" inputmode="numeric" min="0" max="30" value="${nilai}" aria-describedby="wa-${nama}-bantu">
    <p class="mt-1.5 text-sm text-teks-2" id="wa-${nama}-bantu">0 sampai 30 hari; 0 berarti mati.</p></div>`;
  const jam = (t) => (t ? App.tanggal(t) + ', ' + String(t).slice(11, 16).replace(':', '.') : '');
  const { saklar } = ui;

  App.adminNotifikasi = (el) => {
    let atur = null;
    let log = null;
    let alat = null; // hasil cek koneksi terakhir
    let berubah = false; // isian pengaturan belum disimpan
    const saring = { status: '', hal: 1 };
    let rangkuman = null;
    let rangkumanBerubah = false;
    let contohKe = ''; // penerima contoh yang sedang dipilih

    App.pasang(el, html`${ui.judul('Notifikasi WA')}
      <div class="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        <div class="grid grid-cols-1 gap-4">
          <section class="kartu grid grid-cols-1 gap-4" data-koneksi>${ui.memuat(2)}</section>
        </div>
        <div class="grid grid-cols-1 gap-4">
          <section class="kartu grid grid-cols-1 gap-3">
            <h2 class="judul-bagian">Kirim Pesan Tes</h2>
            <form class="grid grid-cols-1 gap-3" novalidate data-tes>
              ${ui.isian({ id: 'nomor', label: 'Nomor WhatsApp tujuan', tipe: 'tel', angka: 'tel', maks: 20, contoh: '08xxxxxxxxxx', autocomplete: 'off' })}
              <div data-pesan></div>
              ${ui.tombol({ label: 'Kirim Tes', ikon: 'send', tipe: 'submit', varian: 'garis' })}
            </form>
          </section>
          <section class="kartu grid grid-cols-1 gap-4" data-rangkuman>${ui.memuat(3)}</section>
        </div>
      </div>
      <section class="mt-6 grid grid-cols-1 gap-3">
        <h2 class="judul-bagian">Log Pesan</h2>
        <p class="text-sm text-teks-2">Antrean dikirim bertahap tiap 5 menit, pukul 07.00–20.00. Kode OTP dikirim langsung kapan saja. Log tidak menyimpan kode OTP atau password.</p>
        <div class="bilah-alat">
          <select class="isian" data-status aria-label="Status pesan"><option value="">Semua status</option><option>Antre</option><option>Terkirim</option><option>Gagal</option></select>
        </div>
        <div data-log>${ui.memuat(3)}</div>
      </section>`);

    const koneksi = el.querySelector('[data-koneksi]');
    const wadahRangkuman = el.querySelector('[data-rangkuman]');
    const wadahLog = el.querySelector('[data-log]');

    const statusAlat = () => {
      if (!atur.tokenAda) return ui.badge('Belum diatur', 'abu', 'circle-dashed');
      if (!alat) return ui.badge('Belum dicek', 'abu', 'circle-dashed');
      if (alat.memeriksa) return ui.badge('Memeriksa…', 'biru', 'clock');
      if (alat.galat) return ui.badge('Gagal dicek', 'merah', 'circle-x');
      return alat.tersambung ? ui.badge('Tersambung', 'hijau', 'circle-check') : ui.badge('Terputus', 'merah', 'circle-x');
    };
    const rincianAlat = () => {
      if (!alat || alat.memeriksa) return '';
      if (alat.galat) return ui.peringatan('merah', alat.galat);
      return ui.rincian([['Nomor bot', alat.nomor], ['Sisa kuota', alat.kuota], ['Paket', alat.paket], ['Berlaku sampai', bulanIndonesia(alat.berlaku)]]);
    };
    const gambarAlat = () => {
      const s = koneksi.querySelector('[data-alat-status]');
      if (!s) return;
      App.pasang(s, statusAlat());
      App.pasang(koneksi.querySelector('[data-alat]'), rincianAlat());
    };

    function gambarKoneksi() {
      const peringatan = [];
      if (!atur.pemicu) peringatan.push(ui.peringatan('merah', 'Pengirim antrean belum terpasang. Jalankan fungsi setup di Apps Script.'));
      if (atur.masalah) peringatan.push(ui.peringatan('kuning', 'Pengiriman terakhir terganggu: ' + atur.masalah, 'triangle-alert'));
      App.pasang(koneksi, html`
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="judul-bagian">Koneksi WhatsApp</h2>
          <span data-alat-status>${statusAlat()}</span>
        </div>
        ${peringatan}
        <div data-alat>${rincianAlat()}</div>
        ${ui.tombol({ label: 'Cek Koneksi', ikon: 'refresh-cw', varian: 'garis', data: 'cek', nonaktif: !atur.tokenAda })}
        <form class="grid grid-cols-1 gap-4 border-t border-garis pt-4" novalidate data-atur>
          ${ui.isian({
            id: 'token', label: 'Token Fonnte', tipe: 'password', maks: 200, autocomplete: 'new-password',
            contoh: atur.tokenAda ? 'Tersimpan ' + atur.tokenSamar : 'Tempel token dari Fonnte',
            bantuan: atur.tokenAda ? 'Kosongkan bila tidak diganti. Token tidak pernah ditampilkan lagi.' : 'Disimpan rahasia di server, tidak pernah ditampilkan lagi.'
          })}
          ${atur.tokenAda ? html`<button type="button" class="tombol tombol-polos tombol-kecil justify-self-start" data-hapus-token>${ui.ikon('trash-2', 'size-4')}<span>Hapus Token</span></button>` : ''}
          ${saklar('aktif', 'Kirim WhatsApp', 'Saklar utama untuk semua pesan.', atur.aktif)}
          ${saklar('otp', 'Kode OTP', 'Untuk Aktivasi Akun dan Lupa Password.', atur.otp)}
          ${saklar('info', 'Info Akun', 'Username dan tautan masuk, tanpa password.', atur.info)}
          ${saklar('pelanggaran', 'Pelanggaran Berat', 'Ke wali setelah disetujui. Kronologi hanya ada di portal.', atur.pelanggaran)}
          ${saklar('tagihan', 'Tagihan', 'Ke wali saat tagihan dibuat dan saat lunas.', atur.tagihan)}
          ${saklar('pengingat', 'Pengingat Tagihan', 'Berhenti sendiri begitu tagihan lunas.', atur.pengingat)}
          <fieldset class="grid gap-3 rounded-xl border border-garis p-3">
            <legend class="px-1 text-sm font-semibold">Jadwal pengingat (pukul 07.00–20.00)</legend>
            <div class="grid gap-3 sm:grid-cols-2">
              ${isianHari('sebelum', 'Hari sebelum jatuh tempo', atur.jadwal.sebelum)}
              ${isianHari('sesudah', 'Hari sesudah jatuh tempo', atur.jadwal.sesudah)}
            </div>
            ${saklar('hariH', 'Pada hari jatuh tempo', 'Satu pengingat di tanggal jatuh tempo.', atur.jadwal.hariH)}
          </fieldset>
          ${ui.isian({
            id: 'alamatWeb', label: 'Alamat Web', tipe: 'url', maks: 200, nilai: atur.alamatWeb || location.origin + location.pathname.replace(/index\.html$/, ''),
            bantuan: 'Alamat situs yang ditulis di pesan Info Akun.'
          })}
          <div data-pesan></div>
          ${ui.tombol({ label: 'Simpan', ikon: 'check', tipe: 'submit' })}
        </form>`);
      berubah = false;
      const form = koneksi.querySelector('[data-atur]');
      form.addEventListener('input', () => { berubah = true; });
      const nilaiSaklar = () => Object.fromEntries(['aktif', 'otp', 'info', 'pelanggaran', 'tagihan', 'pengingat', 'hariH']
        .map((n) => [n, form.querySelector('[name="' + n + '"]').checked]));
      pasangKirim({
        form,
        periksa: (v) => {
          const salah = ['sebelum', 'sesudah'].find((n) => !/^([0-9]|[12][0-9]|30)$/.test(String(v[n] || '').trim()));
          return salah ? [salah, 'Isi angka 0 sampai 30.'] : null;
        },
        kirim: (v, reqId) => App.api.tulis('waSimpan', {
          token: (v.token || '').trim(), alamatWeb: (v.alamatWeb || '').trim(), sebelum: v.sebelum.trim(), sesudah: v.sesudah.trim(), ...nilaiSaklar()
        }, { reqId }),
        sukses: (r) => {
          ui.toast('Pengaturan WhatsApp tersimpan.');
          terapkan(r.data);
        }
      });
    }

    function terapkan(data) {
      const gantiToken = atur && atur.tokenSamar !== data.tokenSamar;
      atur = data;
      App.api.setLokal('waAtur', data);
      if (gantiToken) alat = null;
      gambarKoneksi();
      if (atur.tokenAda && !alat) cek();
      muatRangkuman(true); // saklar utama ikut menentukan rangkuman terkirim atau tidak
    }

    /* ---------- Rangkuman harian ---------- */
    function gambarRangkuman() {
      const r = rangkuman;
      const bernomor = r.calon.filter((p) => p.noWa);
      if (!bernomor.some((p) => p.id === contohKe)) contohKe = (bernomor.find((p) => r.penerima.includes(p.id)) || bernomor[0])?.id || '';
      App.pasang(wadahRangkuman, html`
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="judul-bagian">Rangkuman Harian</h2>
          ${r.aktif ? ui.badge('Aktif', 'hijau', 'circle-check') : ui.badge('Nonaktif', 'abu', 'circle-dashed')}
        </div>
        <p class="text-sm text-teks-2">Ringkasan isian sejak rangkuman terakhir, dikirim ke WhatsApp Admin dan Mudir. Putra dan putri diatur terpisah.</p>
        ${!r.waSiap ? ui.peringatan('kuning', 'WhatsApp belum aktif. Simpan token dan nyalakan Kirim WhatsApp agar rangkuman terkirim.', 'triangle-alert') : ''}
        ${ui.rincian([
          ['Terakhir terkirim', r.terakhir ? jam(r.terakhir) : 'Belum pernah'],
          ['Kirim berikutnya', r.berikutnya ? jam(r.berikutnya) : 'Tidak dijadwalkan']
        ])}
        <form class="grid grid-cols-1 gap-4 border-t border-garis pt-4" novalidate data-atur-rangkuman>
          ${ui.isian({ id: 'rk-jam', nama: 'jam', label: 'Jam kirim', tipe: 'time', nilai: r.jam, wajib: true, bantuan: 'Dikirim paling lambat 10 menit setelah jam ini.' })}
          ${ui.keping({
            nama: 'penerima', label: 'Penerima', terpilih: r.penerima, kosong: 'Belum ada pegawai aktif berperan Admin atau Mudir.',
            opsi: r.calon.map((p) => ({ nilai: p.id, label: p.nama, ket: p.peran.map((x) => App.NAMA_PERAN[x]).join(', ') + ' · ' + (p.noWa || 'belum ada nomor WhatsApp') }))
          })}
          ${ui.keping({ nama: 'isi', label: 'Isi rangkuman', terpilih: r.isi, opsi: BAGIAN_RANGKUMAN.map(([nilai, label]) => ({ nilai, label })) })}
          ${saklar('otomatis', 'Kirim otomatis', 'Setiap hari pada jam kirim.', r.aktif)}
          <div data-pesan></div>
          ${ui.tombol({ label: 'Simpan Rangkuman', ikon: 'check', tipe: 'submit' })}
        </form>
        ${bernomor.length ? html`<form class="grid grid-cols-1 gap-3 border-t border-garis pt-4" novalidate data-contoh>
          ${ui.isian({
            id: 'rk-contoh', nama: 'contoh', label: 'Kirim contoh ke', tipe: 'select', nilai: contohKe,
            opsi: bernomor.map((p) => ({ nilai: p.id, label: p.nama })),
            bantuan: 'Memakai pengaturan yang sudah disimpan dan langsung dikirim.'
          })}
          <div data-pesan></div>
          ${ui.tombol({ label: 'Kirim Contoh', ikon: 'send', tipe: 'submit', varian: 'garis' })}
        </form>` : ''}`);
      rangkumanBerubah = false;
      const form = wadahRangkuman.querySelector('[data-atur-rangkuman]');
      form.addEventListener('input', () => { rangkumanBerubah = true; });
      pasangKirim({
        form,
        periksa: (v) => {
          if (!/^\d{2}:\d{2}/.test(v.jam || '')) return ['jam', 'Jam kirim wajib diisi.'];
          if (!v.isi.length) return ['isi', 'Pilih minimal satu bagian isi rangkuman.'];
          if ((v.penerima || []).some((id) => !r.calon.find((p) => p.id === id)?.noWa)) return ['penerima', 'Penerima harus punya nomor WhatsApp di Data Induk.'];
          if (v.otomatis && !(v.penerima || []).length) return ['penerima', 'Pilih minimal satu penerima.'];
          return null;
        },
        kirim: (v, reqId) => App.api.tulis('rangkumanSimpan', {
          jam: v.jam.slice(0, 5), penerima: v.penerima || [], isi: v.isi, aktif: !!v.otomatis
        }, { reqId }),
        sukses: (x) => {
          ui.toast('Pengaturan rangkuman tersimpan.');
          rangkuman = x.data;
          App.api.setLokal('rangkumanAtur', x.data);
          gambarRangkuman();
        }
      });
      const contoh = wadahRangkuman.querySelector('[data-contoh]');
      if (!contoh) return;
      contoh.addEventListener('change', (e) => { contohKe = e.target.value; });
      pasangKirim({
        form: contoh,
        kirim: (v, reqId) => App.api.tulis('rangkumanContoh', { penerima: v.contoh }, { reqId }),
        sukses: (x) => { ui.toast('Contoh terkirim ke ' + x.data.nama + '.'); muat(true); }
      });
      // Gagal kirim juga tercatat di log.
      contoh.addEventListener('submit', () => setTimeout(() => muat(true), 4000));
    }

    function muatRangkuman(paksa) {
      App.api.segar('rangkumanAtur', 'rangkumanAtur', {}, (d) => {
        const sama = JSON.stringify(d) === JSON.stringify(rangkuman);
        rangkuman = d;
        if (!sama && !rangkumanBerubah) gambarRangkuman();
      }, { paksa, segarMs: 15000, gagal: (r) => { if (!rangkuman) App.pasang(wadahRangkuman, ui.galat({ teks: r.message })); } });
    }

    async function cek() {
      alat = { memeriksa: true };
      gambarAlat();
      const r = await App.api.baca('waCek');
      alat = r.success ? r.data : { galat: r.message };
      if (el.isConnected) gambarAlat();
    }

    function gambarLog() {
      if (!log) return;
      const cocok = log.baris.filter((b) => !saring.status || b.status === saring.status);
      if (!cocok.length) {
        App.pasang(wadahLog, ui.kosong(log.baris.length
          ? { ikon: 'search', judul: 'Tidak ada yang cocok', teks: 'Ubah filter status.' }
          : { ikon: 'message-square', judul: 'Belum ada pesan', teks: 'Pesan yang dikirim atau masuk antrean tampil di sini.' }));
        return;
      }
      App.pasang(wadahLog, daftarBerhalaman({
        label: 'Log pesan WhatsApp', semua: cocok, halaman: saring.hal,
        aksi: (b) => (b.bisaUlang ? html`<button type="button" class="tombol tombol-garis tombol-kecil" data-kirim-ulang="${b.id}">${ui.ikon('refresh-cw', 'size-4')}<span>Kirim Ulang</span></button>` : ''),
        kolom: [
          { judul: 'Waktu', utama: true, isi: (b) => jam(b.waktu) },
          { judul: 'Tujuan', isi: (b) => html`<div>${b.nama ? html`<span class="block font-semibold">${b.nama}</span>` : ''}<span class="text-teks-2">${b.tujuan}</span></div>` },
          { judul: 'Jenis', isi: (b) => JENIS[b.jenis] || b.jenis },
          {
            judul: 'Status', isi: (b) => html`<div class="grid justify-items-start gap-1">${ui.badge(b.status)}
              ${b.keterangan ? html`<span class="text-xs text-teks-2">${b.keterangan}</span>` : ''}</div>`
          }
        ]
      }));
    }

    function muat(paksa) {
      App.api.segar('waAtur', 'waAtur', {}, (d) => {
        // Isian yang sedang diketik tidak ditimpa penyegaran latar.
        if (berubah) { atur = d; return; }
        const pertama = !atur;
        atur = d;
        gambarKoneksi();
        if (pertama && atur.tokenAda) cek();
      }, { paksa, segarMs: 15000, gagal: (r) => { if (!atur) App.pasang(koneksi, ui.galat({ teks: r.message })); } });
      muatRangkuman(paksa);
      App.api.segar('waLog', 'waLog', {}, (d) => { log = d; gambarLog(); }, {
        paksa, segarMs: 15000, gagal: (r) => { if (!log) App.pasang(wadahLog, ui.galat({ teks: r.message })); }
      });
    }

    pasangKirim({
      form: el.querySelector('[data-tes]'),
      periksa: (v) => (!(v.nomor || '').trim() ? ['nomor', 'Nomor WhatsApp wajib diisi.'] : null),
      kirim: (v, reqId) => App.api.tulis('waTes', { nomor: v.nomor.trim() }, { reqId }),
      sukses: () => { ui.toast('Pesan tes terkirim.'); muat(true); }
    });
    // Gagal kirim juga tercatat di log.
    el.querySelector('[data-tes]').addEventListener('submit', () => setTimeout(() => muat(true), 4000));

    el.addEventListener('click', async (e) => {
      const t = e.target.closest('button');
      if (!t || t.disabled) return;
      if (t.dataset.halamanKe) { saring.hal = Number(t.dataset.halamanKe); gambarLog(); return; }
      if (t.dataset.nilai === 'cek') return cek();
      if (t.hasAttribute('data-hapus-token')) {
        return ui.konfirmasi({
          judul: 'Hapus token Fonnte?', teks: 'Semua pengiriman WhatsApp berhenti, termasuk kode OTP.', ya: 'Hapus Token', bahaya: true,
          lanjut: async () => {
            const r = await App.api.tulis('waSimpan', { hapusToken: true, otp: atur.otp, info: atur.info, alamatWeb: atur.alamatWeb });
            if (!r.success) return ui.toast(r.message, 'gagal');
            ui.toast('Token dihapus.');
            terapkan(r.data);
          }
        });
      }
      if (t.dataset.kirimUlang) {
        ui.sibuk(t, 'Mengantre…');
        const r = await App.api.tulis('waKirimUlang', { id: t.dataset.kirimUlang });
        if (r.success) ui.toast('Pesan masuk antrean lagi.');
        else { ui.selesaiSibuk(t); ui.toast(r.message, 'gagal'); }
        muat(true);
      }
    });
    el.querySelector('[data-status]').addEventListener('change', (e) => { saring.status = e.target.value; saring.hal = 1; gambarLog(); });

    return { tampil() { muat(false); } };
  };
})();
