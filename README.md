# SuperApp LPTQ Mutiara Shirotol Mustaqim

Backend Google Apps Script sebagai REST API, tampilan statis (HTML, JavaScript, Tailwind) untuk GitHub Pages.
Dua unit (Putra dan Putri) memakai kode backend yang sama dengan akun Google, Sheets, dan Drive terpisah.

## Status

Delapan tahap awal ditambah revisi Supreme (tahap 9A sampai 9C) selesai dikode. Diuji otomatis di simulator dan Chrome, **belum diuji di server Google asli**.

- Tahap 1–3: login, hak akses, data induk, Aktivasi Akun dan Lupa Password lewat kode OTP WhatsApp
  (Fonnte), Info Akun, kartu akun PDF, dan paket pasang online.
- Tahap 4 (akademik): Ustadz Tahfizh mengisi setoran dan catatan, Ustadz Taklim mengisi absen dan
  catatan, wali melihat hafalan, absen, dan catatan anaknya, Admin mengoreksi atau menyembunyikan
  data dengan alasan. Ustadz boleh mengubah isiannya selama 24 jam.
- Tahap 5 (kesantrian): Musyrif mengisi laporan kegiatan beserta absen asrama, pelanggaran, buku tamu, dan
  catatan. Pelanggaran berat baru terlihat wali, dan baru dikirim lewat WhatsApp, setelah disetujui Mudir. Admin mengatur jenis pelanggaran, mengoreksi, dan menyembunyikan data.
- Tahap 6 (keuangan): jenis tagihan, tagihan satuan dan massal dengan potongan, pembayaran Tunai atau
  Transfer beserta bukti, popup tunggakan dan halaman Tagihan wali, pesan WhatsApp tagihan, pengingat
  H-3, H, H+7, dan konfirmasi lunas.
- Tahap 7 (rangkuman dan laporan): dasbor Admin, laporan berfilter dengan grafik serta unduhan Excel dan
  PDF di semua portal, rangkuman harian WhatsApp, arsip media bulanan (unduh, konfirmasi, hapus setelah
  7 hari), cadangan database harian, dan arsip tahun ajaran.
- Tahap 8 (publik): landing page, dan Pengaturan Global (identitas, konten landing, struktur pengurus,
  alumni) yang dikelola Admin unit putra.

- Tahap 9A–9C (Supreme, Taklim gabungan, dan portal Mudir): server ketiga untuk Mudir serta Ustadz/Ustadzah Taklim, kanal aman
  antar server, satu absen Taklim untuk santri putra dan putri yang disalin ke unit masing-masing (dengan antrean
  ulang bila unit tidak terjangkau), dan menu **Admin Putra > Supreme** untuk mengelola pengurus, kelas kitab,
  absen, dan catatan Taklim. Tahap 9C menambah portal Mudir (dasbor, laporan, dan data induk dua unit, baca saja)
  dan keputusan pelanggaran berat oleh Mudir; peran Kabid dihapus.

Pemasangan online: ikuti [docs/PANDUAN-PASANG.md](docs/PANDUAN-PASANG.md).

## Mencoba di komputer

Perlu Node.js versi 20 atau lebih baru, tanpa `npm install`:

    node tools/sim/server.js

Buka http://localhost:8787. Layar terminal menampilkan password sementara untuk username `admin`
di tiap unit, juga isi pesan WhatsApp tiruan (termasuk kode OTP). Untuk mencoba WhatsApp, buka menu
Notifikasi WA, isi token apa saja (misalnya `simulasi`), nyalakan, lalu simpan. Masuk, ganti password, lalu isi data lewat menu Data Induk. Data simulator hilang
saat server dimatikan, dan kecepatannya bukan gambaran kecepatan server Google.

Membuka `frontend/index.html` langsung hanya menampilkan halaman masuk dengan status "belum dipasang".

## Isi folder

| Folder | Isi |
|---|---|
| `backend/` | Kode Apps Script (`.gs` dan `appsscript.json`) |
| `frontend/` | Situs siap tayang. Hanya `js/config.js` yang perlu diisi saat deploy |
| `src/app.css` | Sumber gaya Tailwind |
| `tools/` | Pembangun CSS, ikon, dan berkas siap pasang, serta simulator |
| `docs/` | Panduan pasang |
| `dist/` | Berkas siap pasang, dibuat oleh `npm run dist` |
| `tests/` | Uji otomatis |

## Setelah mengubah tampilan

`frontend/css/app.css`, `frontend/js/icons.js`, dan penanda `?v=` dibuat otomatis. Jangan diedit langsung.

    npm install
    npm run build
    npm test

Uji berkas: `backend`, `akses`, dan `wa` (server, OTP, antrean WhatsApp), `dist` (berkas siap pasang),
`e2e` (tampilan semua menu), `pasang` (gladi pemasangan di subfolder), `alur` (login, foto, data induk, akun), `aktivasi` (OTP, Notifikasi WA, kartu akun),
`hak` (isolasi wali, pemisahan peran dan unit), `akademik` dan `akademik-ui` (setoran, absen,
catatan, batas 24 jam, tampilan wali, koreksi Admin), `kesantrian` dan `kesantrian-ui` (kegiatan asrama,
pelanggaran dan konfirmasi, tamu, tampilan wali, koreksi Admin), `keuangan` dan `keuangan-ui` (tagihan,
pembayaran, bukti, pengingat, popup wali), `laporan` dan `laporan-ui` (rangkuman, laporan, dasbor, arsip,
cadangan), `situs` dan `situs-ui` (landing dan Pengaturan Global). Uji tampilan memakai Google Chrome. Lokasinya bisa diatur lewat variabel `CHROME_PATH`.

## Backend

Fungsi `setupPutra` dan `setupPutri` membuat database, folder Drive, rahasia di Script Properties,
dan pemicu antrean WhatsApp. Aman dijalankan ulang.

Setup juga memasang pemicu cadangan harian (`tugasHarian`) dan daftar arsip bulanan (`tugasBulanan`).
Dari editor tersedia `cadanganSekarang`, `pulihkanKeSalinanUji`, dan `daftarArsipSekarang`.

Akun Admin pertama dibuat oleh setup: username `admin`, password sementara ada di Script Property
`ADMIN_PASSWORD_SEMENTARA`. Bila password Admin hilang, jalankan `resetPasswordAdmin` dari editor.

Aturan yang dijaga:

- Setiap rute dinyatakan hak aksesnya di `backend/Router.gs`; selain `publik` ditolak tanpa sesi sah.
- Permintaan tulis wajib membawa `reqId`, dijalankan di dalam lock, dan tidak tersimpan dua kali.
- Perubahan skema hanya menambah kolom di akhir (`backend/Skema.gs`), lalu jalankan setup lagi.
- Tidak ada rahasia atau ID di dalam kode.
- Password disimpan sebagai hash PBKDF2 dengan salt per akun dan pepper; teks aslinya tidak masuk Sheet atau log.
  Password sementara disimpan 10 menit di cache server, hanya agar kiriman ulang Admin menampilkan password yang sama.
- Hak akses dan kepemilikan data diperiksa di server pada setiap permintaan.
- Isian akademik dan kesantrian tidak dihapus permanen. Koreksi Admin dan penyembunyian dicatat di `LogAudit` beserta alasannya.
- Gambar landing dan struktur adalah satu-satunya berkas yang dibagikan lewat tautan, dan hanya selama tampil.
  Foto lain tetap privat dan diambil lewat API setelah pemeriksaan hak.
- Token Fonnte hanya disimpan di Script Properties. Pesan WhatsApp tidak memuat password.
- Pelanggaran berat yang belum disetujui tidak pernah dikirim server ke portal wali. Kronologi tidak masuk
  pesan WhatsApp. Foto kegiatan tidak bisa diambil akun wali.
- Kode OTP tidak disimpan sebagai teks dan tidak masuk log.
- Hanya Admin yang menulis data keuangan. Wali hanya menerima tagihan anaknya, dan bukti bayar hanya bisa
  diambil Admin serta wali pemilik tagihan.

## Dukungan browser

Dirancang untuk Chrome/Edge 99+, Safari/iOS 15.4+, dan Firefox 97+. Diuji otomatis hanya di Chrome terbaru.

## Lisensi pihak ketiga

Ikon dari Lucide (ISC). PDF dibuat dengan pdf-lib (MIT). CSS dibangun dengan Tailwind CSS (MIT). Huruf Plus Jakarta Sans (OFL) dimuat dari Google Fonts.
