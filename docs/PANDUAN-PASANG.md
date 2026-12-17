# Panduan Pasang SuperApp LPTQ MSM

Panduan ini untuk pemula. Kerjakan berurutan. Disarankan pasang **Unit Putra** dulu sampai berhasil,
baru Unit Putri.

Nama tombol di situs Google, GitHub, dan Fonnte bisa sedikit berbeda dari yang tertulis di sini,
karena situs-situs itu sewaktu-waktu mengubah tampilannya.

## Yang disiapkan

- Dua akun Google: satu untuk Unit Putra, satu untuk Unit Putri. Data tiap unit tersimpan di akunnya sendiri.
- Satu akun GitHub (gratis).
- Satu akun Fonnte dan satu nomor WhatsApp untuk bot. Sebaiknya nomor khusus, bukan nomor pribadi.
- Laptop atau komputer.

## Yang tidak boleh dibagikan

Jangan kirim hal berikut lewat chat, grup, atau screenshot: **token Fonnte**, isi **Script Properties**,
password, dan kartu akun. Alamat Web App (`/exec`) boleh dibagikan ke tim teknis.

## A. Memasang server (Apps Script)

1. Masuk ke akun Google unit, buka <https://script.google.com>, lalu klik **New project**.
   Beri nama, misalnya `LPTQ MSM Putra`.
2. Klik ikon gerigi **Project Settings**, lalu centang **Show "appsscript.json" manifest file in editor**.
3. Kembali ke **Editor**.
   - Buka `appsscript.json`, hapus semua isinya, tempel isi `1-apps-script/appsscript.json`.
   - Buka `Code.gs`, hapus semua isinya, tempel isi `1-apps-script/Kode.gs`.
   - Tekan **Ctrl+S**.
4. Di bilah atas, pilih fungsi **setupPutra** (unit putri: **setupPutri**), lalu klik **Run**.
5. Google meminta izin. Klik **Review permissions**, pilih akun unit. Bila muncul
   "Google hasn't verified this app", klik **Advanced**, lalu **Go to LPTQ MSM Putra (unsafe)**, lalu **Allow**.
   Peringatan itu muncul karena aplikasi ini milik Anda sendiri dan tidak didaftarkan ke Google.
6. Tunggu sampai **Execution log** menulis `Setup selesai untuk unit putra.`
   Setup membuat Spreadsheet database, folder Drive, dan pengirim antrean WhatsApp.
7. Buka **Project Settings**, gulir ke **Script Properties**, lalu salin nilai `ADMIN_PASSWORD_SEMENTARA`.
   Jangan mengubah atau menghapus properti lain.
8. Klik **Deploy** > **New deployment**. Klik ikon gerigi di samping "Select type", pilih **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
9. Klik **Deploy**, lalu salin **Web app URL** (berakhiran `/exec`).
10. Buka alamat itu di browser. Bila tampil tulisan berisi `Server aktif.`, server sudah hidup.

> Pondok berada di zona WITA atau WIT? Sebelum langkah 4, ganti `Asia/Jakarta` menjadi `Asia/Makassar`
> atau `Asia/Jayapura` di `appsscript.json` **dan** di `Kode.gs` (cari `ZONA:`).

## B. Memasang situs (GitHub Pages)

### B1. Isi alamat server

1. Salin folder `2-situs-github` ke tempat sendiri, misalnya `Documents/lptq-situs`.
   Folder inilah yang Anda pakai seterusnya.
2. Buka `js/config.js` dengan Notepad, tempel alamat `/exec` di antara tanda kutip, lalu simpan:

   ```js
   putra: 'https://script.google.com/macros/s/XXXX/exec',
   putri: ''
   ```

   Unit yang belum dipasang biarkan kosong.

### B2. Kirim ke GitHub

> Tidak mau memakai terminal? Hubungkan GitHub di claude.ai (**Settings > Connectors**), buat repositori
> kosong, lalu kirim ke Claude nama repositori dan alamat `/exec`. Claude yang mengirim berkasnya.
> Setelah itu lanjut ke B3.

1. Pasang Git dari <https://git-scm.com> (pengaturan bawaan saja).
2. Di GitHub, klik **+** > **New repository**. Beri nama, misalnya `lptq-msm`, pilih **Public**,
   jangan centang README. Klik **Create repository**.
3. Buka folder `lptq-situs`, klik kolom alamat di File Explorer, ketik `powershell`, tekan Enter.
4. Sekali saja per komputer, isi identitas:

   ```
   git config --global user.name "Nama Anda"
   git config --global user.email "email-akun-github@contoh.com"
   ```

5. Jalankan satu per satu (ganti `USERNAME`):

   ```
   git init
   git add .
   git commit -m "Pasang situs"
   git branch -M main
   git remote add origin https://github.com/USERNAME/lptq-msm.git
   git push -u origin main
   ```

   Bila diminta login lewat browser, ikuti saja. Bila diminta password di terminal, yang dimasukkan
   adalah **Personal Access Token**: buat di <https://github.com/settings/tokens> >
   **Generate new token (classic)** > centang **repo**. Saat token ditempel, layar memang tetap kosong.
   Berhasil bila muncul `main -> main`.

Selalu kirim lewat Git. Unggah lewat tombol "Upload files" mudah merusak susunan folder.

### B3. Nyalakan Pages

1. Di repositori, buka **Settings** > **Pages**.
2. Source: **Deploy from a branch**. Branch: **main**, folder **/ (root)**. Klik **Save**.
3. Tunggu 1–2 menit. Alamat situs muncul, bentuknya `https://USERNAME.github.io/lptq-msm/`.

Repositori publik aman untuk folder ini: isinya hanya tampilan. Kode server dan data tidak ikut,
dan setiap permintaan data diperiksa hak aksesnya oleh server.

## C. Masuk pertama sebagai Admin

1. Buka alamat situs, pilih unit, username `admin`, password sementara dari langkah A7.
2. Ganti password. Password sementara di Script Properties terhapus sendiri.

## D. Menyambungkan WhatsApp (Fonnte)

1. Daftar atau masuk di <https://fonnte.com>, lalu buka dashboard.
2. Tambah **device** dengan nomor bot, klik **Connect**, lalu pindai QR dari WhatsApp nomor bot
   (menu **Perangkat tertaut**).
3. Salin **token** milik device itu.
4. Di situs: **Admin > Notifikasi WA**.
   - Tempel token.
   - Nyalakan **Kirim WhatsApp**, pastikan **Kode OTP**, **Info Akun**, **Pelanggaran Berat**, **Tagihan**,
     dan **Pengingat Tagihan** menyala.
   - Alamat Web: isi alamat GitHub Pages dari langkah B3.
   - Klik **Simpan**. Status koneksi harus **Tersambung**.
5. Di **Kirim Pesan Tes**, masukkan nomor pribadi Anda. Pastikan pesan masuk.

Perhatikan sisa kuota di kartu Koneksi. Bila kuota habis atau device terputus, kode OTP tidak terkirim.

## E. Uji akhir tahap 3

1. **Admin > Data Induk > Pegawai > Tambah.** Nama `Uji Coba`, nomor WhatsApp pribadi Anda,
   peran **Musyrif**. Klik **Simpan dan Buat Akun**, catat username-nya.
2. Keluar. Di halaman masuk pilih **Aktivasi Akun**, pilih unit, isi username, klik **Kirim Kode OTP**.
3. Masukkan kode yang masuk ke WhatsApp, buat password. Anda langsung masuk.
4. Keluar, lalu coba **Lupa Password** dengan akun yang sama.
5. Masuk sebagai Admin, buka **Akun**, centang akun uji, klik **Kirim Info Akun**. Antrean dikirim tiap
   5 menit antara pukul 07.00–20.00. Lihat statusnya di **Notifikasi WA > Log Pesan**.
6. Di **Akun**, coba **Cetak Kartu Akun**. Password lama akun yang dicetak tidak berlaku lagi.
7. Selesai menguji, ubah status pegawai `Uji Coba` menjadi **Nonaktif**.

Opsional: di editor Apps Script jalankan `ukurKecepatan`, lalu catat angka di Execution log.

## F. Uji akhir tahap 4

Pakai data uji. Setiap kali muncul username dan password sementara, catat dulu.

**Menyiapkan data** (Admin > Data Induk):

1. **Pegawai > Tambah**: `Uji Tahfizh`, peran **Ustadz Tahfizh**, nomor WhatsApp pribadi Anda.
   Klik **Simpan dan Buat Akun**.
2. **Halaqah > Tambah**: `Halaqah Uji`, pengampu `Uji Tahfizh`.
3. **Santri > Tambah**: `Santri Uji`, pilih `Halaqah Uji`, isi data wajib dan wali baru,
   lalu simpan. Akun wali dibuat dari sini.

Sejak tahap 9B, Ustadz Taklim, Kelas Kitab, dan absen Taklim ada di server Supreme. Ujinya ada di bagian **K3**.

**Menguji.** Supaya wali bisa dilihat bersamaan, buka akun wali di HP atau jendela Incognito.

| Masuk sebagai | Lakukan | Hasil yang benar |
|---|---|---|
| Uji Tahfizh | **Setoran**: isi satu setoran. **Catatan**: tambah satu catatan. | Muncul di daftar, ada tombol Ubah. |
| Wali `Santri Uji` | Buka **Beranda**, **Hafalan**, **Absen**, **Catatan**. | Isian ustadz tampil. Isian baru menyusul sekitar 1 menit tanpa muat ulang. Tidak ada tombol ubah. |
| Admin | **Rekap**: **Koreksi** satu data, **Sembunyikan** satu data. | Alasan wajib diisi. Tampilan wali ikut berubah. |
| Uji Tahfizh, lebih dari 24 jam kemudian | Buka isian kemarin. | Tidak bisa diubah. Hanya Admin yang bisa. |

Selesai menguji: sembunyikan data uji di **Admin > Rekap**, ubah status `Santri Uji` menjadi **Keluar**,
dan kedua pegawai uji menjadi **Nonaktif**.

## G. Uji akhir tahap 5

Pakai data uji. Setiap kali muncul username dan password sementara, catat dulu.

**Menyiapkan data** (Admin > Data Induk):

1. **Asrama > Tambah**: `Asrama Uji`.
2. **Pegawai > Tambah**: `Uji Musyrif`, peran **Musyrif**, asrama `Asrama Uji`. Klik **Simpan dan Buat Akun**.
3. (Mulai tahap 9C tidak ada lagi peran Kabid; keputusan atas pelanggaran berat ada pada Mudir, lihat bagian **K4**.)
4. **Santri**: buka `Santri Uji` (atau tambah baru), status **Aktif**, asrama `Asrama Uji`. Isi nomor WhatsApp
   walinya dengan nomor pribadi Anda (diubah di tab **Wali**).
5. **Jenis Pelanggaran > Tambah**: `Uji Ringan` (tingkat Ringan) dan `Uji Berat` (tingkat Berat).

**Menguji**, antara pukul 07.00–20.00 agar pesan WhatsApp langsung diantrekan keluar.

| Masuk sebagai | Lakukan | Hasil yang benar |
|---|---|---|
| Uji Musyrif | **Kegiatan**: isi detail, presensi, satu foto, lalu **Simpan Laporan**. | Muncul di Riwayat beserta fotonya. Kegiatan dan waktu yang sama tidak bisa diisi dua kali pada hari itu. |
| Uji Musyrif | **Pelanggaran**: catat `Uji Ringan` dan `Uji Berat` untuk `Santri Uji`. | Yang berat bertanda **Menunggu keputusan Mudir**. |
| Wali `Santri Uji` | Buka **Pelanggaran** (di HP ada di **Lainnya**) dan **Absen**. | **Hanya yang ringan tampil. Yang berat tidak ada, dan belum ada pesan WhatsApp.** Absen kegiatan bertanda **Asrama**. |
| Mudir (Unit Supreme) | **Beranda**: tekan pemberitahuan, baca pratinjau pesan, **Setujui**. Perlu bagian **K4** selesai. | Dalam ±5 menit pesan masuk ke nomor wali, tanpa kronologi dan tanpa tautan. |
| Wali `Santri Uji` | Biarkan halaman **Pelanggaran** terbuka sekitar 1 menit. | Pelanggaran berat sekarang tampil. |
| Uji Musyrif | **Tamu**: tambah tamu, lalu **Tandai Pulang**. **Catatan**: tambah satu catatan. | Catatan tampil di portal wali. |
| Admin | **Rekap**: tab **Kegiatan**, **Pelanggaran**, **Tamu**. Coba **Koreksi** dan **Sembunyikan**. | Alasan wajib diisi. |

Penolakan juga perlu dicoba sekali: catat satu `Uji Berat` lagi, lalu **Tolak** sebagai Mudir dengan alasan. Wali tidak
melihatnya, dan Musyrif melihat alasannya.

Selesai menguji: sembunyikan data uji di **Admin > Rekap** dan jenis uji di **Data Induk**, ubah status
`Santri Uji` menjadi **Keluar**, dan pegawai uji menjadi **Nonaktif**.

## H. Uji akhir tahap 6

Pakai data uji. Pastikan saklar **Tagihan** dan **Pengingat Tagihan** menyala di **Notifikasi WA**,
dan `Santri Uji` berstatus **Aktif** dengan nomor WhatsApp wali memakai nomor pribadi Anda.

**Menyiapkan** (masuk sebagai Admin):

1. **Pengaturan > Unit**: isi nama bank, nomor rekening, nama pemilik, dan petunjuk bayar.
2. **Tagihan > Jenis Tagihan > Tambah Jenis**: `Uji Syahriah`, nominal `10000`, periode **Bulanan**.

**Menguji**, antara pukul 07.00–20.00.

| Masuk sebagai | Lakukan | Hasil yang benar |
|---|---|---|
| Admin | **Tagihan Satuan** untuk `Santri Uji`, jatuh tempo **3 hari lagi**. | Dalam ±5 menit wali menerima pesan tagihan berisi nama, jenis, periode, nominal, jatuh tempo, dan cara bayar. |
| Admin | Buat tagihan yang sama sekali lagi. | Ditolak: sudah ada. |
| Wali `Santri Uji` | Masuk. | Popup **Tunggakan Pembayaran** muncul. **Lihat & Bayar Tagihan** membuka rekening, dan tombol **Salin** berfungsi. |
| Admin | **Bayar**: catat sebagian (misal `4000`) dengan gambar bukti. | Status **Sebagian**, bukti bisa dibuka oleh Admin dan wali. |
| Admin | **Bayar Sisa Pelunasan**, simpan. | Status **Lunas**, wali menerima pesan konfirmasi lunas. |
| Admin, esok hari | Buat satu tagihan baru berjatuh tempo **3 hari lagi**, lalu tunggu hari berikutnya. | Pengingat tidak dikirim di hari tagihan dibuat. Jadwalnya terlihat di **Rincian Tagihan**. |
| Admin | **Tagihan Massal** untuk beberapa santri uji, beri satu potongan. | Total di layar konfirmasi benar, santri yang sudah ditagih tidak bisa dipilih. |

Pengingat dikirim pada H-3, hari jatuh tempo, dan H+7 (bisa diubah di **Notifikasi WA**), paling cepat
pukul 07.00. Untuk melihat pengingat berhenti: lunasi tagihan sebelum tanggal pengingat berikutnya.

Antrean WhatsApp mengirim paling banyak 15 pesan tiap 5 menit. Tagihan massal 200 santri butuh sekitar
70 menit sampai semua terkirim.

Selesai menguji: batalkan pembayaran uji, **Sembunyikan** tagihan uji, lalu ubah status `Santri Uji`
menjadi **Keluar**. Santri yang masih punya tagihan belum lunas tidak bisa disembunyikan.

## I. Uji akhir tahap 7

Pakai data uji. Nyalakan **Kirim WhatsApp**, dan isi nomor WhatsApp akun **Admin** (dan **Mudir** bila
ada) di **Data Induk** dengan nomor pribadi Anda.

Datang dari tahap sebelumnya? Kerjakan dulu bagian **L**. Lalu di editor Apps Script pastikan:

- di panel **Services** ada **Drive** (ikut dari `appsscript.json`);
- di menu **Triggers** (ikon jam) ada `tugasLimaMenit`, `tugasHarian`, dan `tugasBulanan`.

**Rangkuman harian** (menu **Notifikasi WA**):

| Lakukan | Hasil yang benar |
|---|---|
| Di **Rangkuman Harian** pilih penerima, isi jam **15 menit dari sekarang**, nyalakan **Kirim otomatis**, **Simpan Rangkuman**. | **Kirim berikutnya** menampilkan jam tersebut. |
| Tekan **Kirim Contoh**. | Pesan berawalan "(Contoh)" langsung masuk. |
| Tunggu jam kirim. | Rangkuman masuk paling lambat 10 menit setelah jam itu, hanya satu kali. |
| Sesudah pesan masuk, minta Ustadz uji menambah satu setoran. | Setoran itu baru muncul di rangkuman **berikutnya** (besok). |

**Laporan dan dasbor:**

| Masuk sebagai | Lakukan | Hasil yang benar |
|---|---|---|
| Admin | Buka **Dasbor**. | Angka hari ini cocok dengan data uji yang baru diisi. |
| Admin | **Rekap dan Laporan > Laporan**: buka tiap jenis, ubah tanggal dan saringan, unduh **Excel** dan **PDF**. | Berkas bisa dibuka, isinya sama dengan tabel di layar. |
| Musyrif, Ustadz | Buka laporan dari menu masing-masing. | Hanya data kelompoknya sendiri. |
| Wali | **Grafik dan Unduhan**. | Hanya data anaknya. |

**Cadangan** (di editor Apps Script):

1. Jalankan `cadanganSekarang`. Di Drive, folder **Cadangan** berisi salinan bertanggal hari ini.
2. Jalankan `pulihkanKeSalinanUji`. **Execution log** menulis jumlah baris tiap lembar dan alamat salinan uji.
3. Buka salinan uji, cocokkan beberapa baris dengan data asli, lalu hapus salinan itu.

**Arsip media:**

1. Masuk sebagai Admin, buka **Arsip Media**, tekan **Unduh Media Aktif**. ZIP harus bisa dibuka dan fotonya tampil.
2. Daftar arsip hanya berisi media berumur lebih dari **30 hari**, jadi pada pasangan baru masih kosong.
   Sebulan kemudian daftar dibuat sendiri tiap tanggal 1 (atau jalankan `daftarArsipSekarang`).
3. Saat daftar pertama muncul: **Unduh**, buka ZIP-nya, simpan di komputer pondok, baru **Konfirmasi**.
   Penghapusan baru berjalan 7 hari sesudah konfirmasi, dan selama itu masih bisa dibatalkan.
   Tanpa konfirmasi tidak ada berkas yang terhapus.

## J. Uji akhir tahap 8

Landing page dan Pengaturan Global dikelola **Admin Unit Putra**. Dikerjakan setelah server dan situs
unit putra hidup.

| Lakukan | Hasil yang benar |
|---|---|
| Buka alamat situs di jendela Incognito (belum masuk). | Landing tampil. Isi awalnya hanya **Beranda** dan **Visi Misi** dari blueprint. Tidak ada tombol Daftar. |
| Admin > **Pengaturan > Identitas**: ganti ikon dan favicon, **Simpan Identitas**, muat ulang landing. | Ikon di bagian atas halaman dan ikon tab browser berganti. |
| **Pengaturan > Konten Landing**: isi satu bagian, nyalakan **Tampilkan bagian ini**, **Simpan Bagian**. | Bagian itu muncul di landing setelah dimuat ulang. |
| Pasang satu foto di **Galeri & Berita**. Pernyataan izin harus dicentang. | Foto tampil di landing, juga di jendela Incognito dan di HP lain. |
| Matikan saklar bagian Galeri. | Bagian dan fotonya hilang dari landing. Di Drive, folder **Publik**, berkasnya kembali **Dibatasi**. |
| **Pengaturan > Struktur Pengurus**: tambah atasan dan bawahan, pasang foto, lalu nyalakan bagian Struktur di Konten Landing. | Bagan tampil. Atasan yang masih punya bawahan tidak bisa disembunyikan. |
| Tambah satu alumni tanpa saklar persetujuan. | Namanya tidak muncul di landing. |
| Tekan **Masuk** di landing. | Halaman masuk terbuka. |

Foto landing dibuka lewat tautan Drive hanya selama tampil. Bila akun Google unit melarang berbagi tautan
(biasanya akun sekolah atau Workspace), foto tetap tampil lewat server, hanya lebih lambat.

Menyalakan atau mematikan bagian yang fotonya banyak butuh beberapa detik per foto. Tunggu sampai muncul
tanda tersimpan.

## K. Unit Putri

1. Ulangi bagian A dengan akun Google unit putri, jalankan **setupPutri**.
2. Supaya nama pondok di pesan WhatsApp putri mengikuti unit putra: di proyek **putri**, buka
   **Project Settings > Script Properties > Add script property**. Nama `URL_SERVER_PUTRA`, nilai alamat
   `/exec` unit putra. Simpan, lalu jalankan `samakanNamaPondok` di editor. Setelah itu nama disalin
   sendiri paling lambat sekitar 1 jam setelah diganti.
3. Isi `putri:` di `js/config.js` pada folder `lptq-situs`, lalu:

   ```
   git add .
   git commit -m "Tambah server putri"
   git push
   ```

4. Ulangi bagian C dan D di Unit Putri. Bila memakai nomor bot yang sama, tokennya juga sama.

## K2. Server Supreme (tahap 9A)

Server ketiga untuk Mudir dan Ustadz/Ustadzah Taklim. Pakai akun Google sendiri (boleh sama dengan akun
unit putra, tetapi proyek Apps Script dan Spreadsheet-nya terpisah). Tahap 9A baru menyiapkan fondasinya:
masuk sebagai Mudir, status sambungan antar server, dan kanal aman antar server. Taklim gabungan ada di
tahap 9B (bagian **K3**), menu Mudir lainnya menyusul di tahap 9C.

1. Ulangi bagian A: proyek baru bernama `LPTQ MSM Supreme`, tempel `appsscript.json` dan `Kode.gs`,
   lalu jalankan **setupSupreme**. Server ini tidak membuat akun Admin. Deploy sebagai **Web app**
   (Execute as **Me**, Who has access **Anyone**), lalu salin alamat `/exec`.
2. Di **Project Settings > Script Properties** proyek **Supreme**, salin nilai `RAHASIA_ANTAR_SERVER`
   ke tempat sementara yang aman. Nilai ini seperti kunci pintu antar server. **Jangan dikirim lewat chat.**
3. Di proyek **putra** dan **putri**, tambahkan Script Properties berikut (**Add script property**):

   | Nama | Nilai |
   |---|---|
   | `RAHASIA_ANTAR_SERVER` | nilai yang disalin dari Supreme (sama persis, di putra dan putri) |
   | `URL_SERVER_SUPREME` | alamat `/exec` Supreme |
   | `URL_SERVER_PUTRA` (hanya di putri) | alamat `/exec` putra |

   Di proyek **Supreme** tambahkan juga `URL_SERVER_PUTRA` dan `URL_SERVER_PUTRI` (alamat `/exec` masing-masing).
4. Perbarui proyek putra dan putri ke versi ini (bagian L: tempel kode, jalankan setup lagi, **New version**).
5. Di editor proyek Supreme, jalankan fungsi **periksaKanal**. Log harus menulis `OK` untuk putra dan putri.
   Bila muncul `tidak terjangkau`, periksa alamat `/exec` dan pastikan putra/putri sudah **New version**.
   Bila muncul `ditolak`, rahasia di dua sisi tidak sama.
6. Isi `supreme:` di `js/config.js` pada folder `lptq-situs`, lalu `git add .`, `git commit`, `git push`.
7. Buat akun Mudir dan Ustadz/Ustadzah Taklim dari **Admin Putra > Supreme > Pengurus** (bagian **K3**).
8. Token Fonnte Supreme diisi langsung di **Script Properties** proyek Supreme dengan nama `FONNTE_TOKEN`,
   bukan lewat chat. Saklar WhatsApp Supreme memakai pengaturan bawaan sampai tahap 9C.

Setelah masuk, pilih **Unit Supreme** di halaman masuk. Beranda Mudir menampilkan status sambungan ke unit
putra dan putri.

## K3. Taklim gabungan (tahap 9B)

Mulai tahap ini satu kelas kitab dan satu absen Taklim mencakup santri putra dan putri sekaligus (sekitar 40
santri). Akun Ustadz/Ustadzah Taklim, Kelas Kitab, anggota kelas, absen, dan catatan Taklim disimpan di **Supreme**.
Putra dan putri hanya menerima salinan baca-saja milik santrinya sendiri, jadi wali hanya melihat absen dan
catatan anaknya.

**Yang berubah di unit putra dan putri**

- Tab **Kelas Kitab** di Data Induk dan peran **Ustadz Taklim** di formulir pegawai hilang. Akun Ustadz Taklim
  lama di unit otomatis nonaktif; data uji Taklim lama boleh dibuang.
- **Rekap > Absen** dan catatan Taklim di unit menjadi baca-saja ("Dikelola di menu Supreme").
- Santri tidak lagi dipilihkan kelas dari formulir santri.

**Menu baru: Admin Putra > Supreme** (tidak ada di Admin Putri)

| Tab | Isi |
|---|---|
| Pengurus | Tambah Mudir atau Ustadz/Ustadzah Taklim, kartu akun dan password sementara, reset password. |
| Kelas Kitab | Buat kelas, pilih pengajar, atur anggota dari santri **Putra dan Putri** sekaligus. |
| Absen Taklim | Lihat absen, **Koreksi** (alasan wajib), **Sembunyikan**. |
| Catatan Taklim | Lihat catatan dan **Sembunyikan**. |
| Sambungan | Berapa kiriman ke unit yang masih menunggu, dan tombol **Kirim Sekarang**. |

Menu ini memakai izin sementara 15 menit dari server putra, jadi Admin Putra cukup masuk seperti biasa.

**Cara memasang**

1. Pastikan bagian **K2** selesai (tiga server, `RAHASIA_ANTAR_SERVER` sama, alamat `/exec` terisi, `periksaKanal` OK).
2. Perbarui ketiga server ke versi ini (bagian **L**: tempel kode, jalankan setup lagi, **New version**).
   Skema naik ke versi 8: lembar sinkron Taklim dibuat otomatis. Perubahan ini tidak menghapus data.
3. Perbarui situs (`git push`) dan muat ulang dengan **Ctrl+Shift+R**.
4. Masuk sebagai Admin Putra, buka **Supreme > Pengurus**, buat akun Mudir dan Ustadz/Ustadzah Taklim.
   Catat password sementaranya dari kartu akun. Pilih **Unit Supreme** saat guru masuk.
5. **Supreme > Kelas Kitab**: buat ulang kelas, pilih pengajar, lalu pilih anggota dari daftar santri Putra dan Putri.

**Uji akhir tahap 9B**

| Lakukan | Hasil yang benar |
|---|---|
| Guru Taklim masuk di **Unit Supreme**, buka **Absen**, pilih kelas, isi kehadiran santri putra dan putri, simpan. | Satu sesi tersimpan untuk kelas itu. Sesi yang sama tidak bisa disimpan dua kali. |
| Tunggu sampai 5 menit atau tekan **Kirim Sekarang** di Supreme > Sambungan. | Menunggu menjadi 0. |
| Wali santri putra masuk di Unit Putra, wali santri putri di Unit Putri, buka **Absen**. | Masing-masing hanya melihat anaknya sendiri. |
| Matikan sementara server putri (atau minta tim teknis memutus alamatnya), simpan absen lagi. | Absen tetap tersimpan, Sambungan menulis ada yang menunggu. Setelah putri pulih, terkirim sekali tanpa ganda. |
| Admin Putra: **Supreme > Absen Taklim > Koreksi**. | Alasan wajib. Tampilan wali ikut berubah setelah tersinkron. |

**Batasan yang perlu diketahui**

- Kiriman ke unit dicoba segera. Bila gagal, dicoba lagi tiap 5 menit, jadi bisa tertunda sampai sekitar 5 menit.
- Izin sementara Admin Putra berlaku 15 menit dan hanya berakhir karena waktu. Mencabutnya lebih cepat belum ada.
- Di log audit Supreme, tindakan Admin Putra tercatat sebagai `putra:<id akun>`.
- Rangkuman Harian di unit tidak lagi mengingatkan guru Taklim yang belum mengisi absen.
- Koreksi dan penyembunyian absen/catatan Taklim hanya dari menu Supreme, bukan dari rekap unit.
- Seluruh pengiriman antar server sudah diuji dengan simulasi. Uji di server Google yang sesungguhnya
  (redirect, kuota, kecepatan) hanya bisa dilakukan Anda; kerjakan tabel uji di atas.

## K4. Portal Mudir (tahap 9C)

Mudir sekarang punya portal sendiri di **Unit Supreme**. Mudir hanya melihat dan memutuskan; tidak ada tombol
untuk mengisi atau mengubah data.

| Menu | Isi |
|---|---|
| Beranda | Angka hari ini dari Putra dan Putri (santri aktif, setoran, alpa, pelanggaran, tamu, tunggakan), pemberitahuan pelanggaran berat yang menunggu, dan status sambungan ke unit. |
| Pelanggaran | Antrean pelanggaran berat dari kedua unit. Baca kronologi dan pratinjau pesan wali, lalu **Setujui** atau **Tolak** (alasan wajib, minimal 5 karakter). |
| Laporan | Hafalan, Absensi, Pelanggaran, Tagihan, dan Tamu dari dua unit dengan pilihan **Putra dan Putri**, **Hanya Putra**, atau **Hanya Putri**. Unduhan Excel dan PDF seperti di portal lain. |
| Data Induk | Santri, Wali, Pegawai, Halaqah, Asrama, dan Kelas, baca saja. Nomor WhatsApp dan alamat tidak ditampilkan. |

**Yang berubah di unit**

- **Peran Kabid Akademik dan Kabid Kesantrian dihapus.** Pekerjaan mereka (melihat) dialihkan ke Mudir.
- **Hanya Mudir yang dapat melepas pelanggaran berat** ke portal wali dan WhatsApp. Admin tidak lagi menjadi
  cadangan; di dasbor Admin hanya ada pemberitahuan "menunggu keputusan Mudir".
- Musyrif hanya melihat catatan pelanggaran buatannya sendiri.
- Pesan WhatsApp pelanggaran berat tetap hanya ke wali. Mudir tidak menerima pesan itu.
- Log audit mencatat pemutus sebagai `supreme:<id akun Mudir>`, dan Musyrif melihat "Disetujui Mudir".

**Cara memasang**

1. Pastikan bagian **K2** dan **K3** selesai.
2. Perbarui ketiga server (bagian **L**): tempel `Kode.gs` baru, **jalankan setup lagi di putra dan putri**
   (menghapus peran Kabid dari akun lama), lalu **New version**. Akun yang hanya berperan Kabid menjadi
   **Nonaktif**: beri peran lain dari Data Induk bila orangnya masih bertugas.
3. Perbarui situs (`git push`) dan muat ulang dengan **Ctrl+Shift+R**.
4. Pastikan ada akun Mudir aktif (**Admin Putra > Supreme > Pengurus**). **Sebelum itu tidak ada yang dapat
   melepas pelanggaran berat.**

**Uji akhir tahap 9C**

| Lakukan | Hasil yang benar |
|---|---|
| Mudir masuk di **Unit Supreme**, lihat **Beranda**. | Angka Putra dan Putri tampil, kedua unit berstatus Tersambung. |
| Musyrif putra dan musyrif putri masing-masing mencatat satu pelanggaran **Berat**. | Keduanya muncul di Mudir > **Pelanggaran**, dengan keterangan unit. Wali belum melihatnya. |
| Admin Putra membuka **Dasbor**. | Hanya pemberitahuan, tanpa tombol setuju. |
| Mudir **Setujui** satu dan **Tolak** satu (dengan alasan). | Yang disetujui tampil di wali dan pesan WhatsApp antre ±5 menit. Yang ditolak tidak tampil di wali; Musyrif melihat alasannya. |
| Mudir membuka **Laporan** dan mengganti pilihan unit. | Data berganti sesuai unit; tanpa nomor WhatsApp wali. |
| Matikan sementara server putri, buka **Beranda** Mudir. | Putra tetap tampil, Putri bertanda belum dapat dimuat. |

**Batasan yang perlu diketahui**

- Data Mudir (beranda, laporan, data induk) disimpan sementara sampai sekitar 2 menit; antrean pelanggaran
  sekitar 30 detik. Setelah keputusan, antrean langsung diperbarui. Bila isi catatan berubah sesudah Mudir
  membukanya, keputusan ditolak dengan pesan "sudah diubah" dan antrean dimuat ulang.
- Bila server unit tidak terjangkau saat memutuskan, keputusan gagal dan boleh diulang; tidak ada yang berubah
  setengah jalan, dan pengulangan tidak menggandakan pesan WhatsApp.
- Uji di server Google yang sesungguhnya (redirect, kuota, kecepatan antar server) hanya bisa dilakukan Anda.

## L. Memperbarui ke versi baru

Berlaku juga untuk pindah dari paket tahap 3 sampai 8 ke tahap 9A, 9B, dan 9C.

**Server** (di setiap unit yang sudah dipasang):

1. Ganti isi `Code.gs` dengan `Kode.gs` yang baru (dan `appsscript.json` bila berubah), simpan.
2. Jalankan lagi `setupPutra` / `setupPutri`. Aman: data tidak terhapus. **Wajib untuk tahap 5 sampai 8**,
   karena ada lembar, kolom, pengaturan, dan pemicu baru. Google bisa meminta izin sekali lagi.
3. **Deploy > Manage deployments >** ikon pensil **>** Version: **New version > Deploy**.
   Alamat `/exec` tetap sama. Jangan memakai **New deployment**, karena alamatnya akan berganti.

**Situs:** salin berkas baru dari `2-situs-github` ke folder `lptq-situs`, **kecuali `js/config.js`**,
lalu `git add .`, `git commit -m "Perbarui"`, `git push`. Muat ulang situs dengan **Ctrl+Shift+R**.

**Sesudah pindah ke tahap 5:** isi **Admin > Data Induk > Jenis Pelanggaran**. Daftarnya masih kosong,
dan Musyrif belum bisa mencatat pelanggaran sebelum diisi.

**Sesudah pindah ke tahap 6:** isi **Pengaturan > Unit** dan **Tagihan > Jenis Tagihan**,
lalu periksa saklar **Tagihan** dan **Pengingat Tagihan** di **Notifikasi WA**. Keduanya menyala sejak awal,
jadi tagihan pertama langsung masuk antrean bila **Kirim WhatsApp** hidup.

**Sesudah pindah ke tahap 7:** atur **Notifikasi WA > Rangkuman Harian** (mati sejak awal) dan periksa
bulan awal tahun ajaran di **Arsip Media** (bawaan: Juli).

**Sesudah pindah ke tahap 9A:** jalankan bagian **K2** (server Supreme). Putra dan putri tetap berjalan seperti
sebelumnya.

**Sesudah pindah ke tahap 9B:** kerjakan bagian **K3**. Ketiga server harus diperbarui bersamaan, lalu buat ulang
akun Ustadz Taklim dan Kelas Kitab dari **Admin Putra > Supreme**.

**Sesudah pindah ke tahap 9C:** kerjakan bagian **K4**. Ketiga server harus diperbarui bersamaan, dan setup putra
dan putri wajib dijalankan lagi.

**Sesudah pindah ke tahap 8:** alamat utama situs sekarang menampilkan landing, dan halaman masuk dibuka
lewat tombol **Masuk**. Isi **Pengaturan** di unit putra, lalu kerjakan bagian **J**. Bila unit putri sudah
dipasang, kerjakan juga langkah 2 di bagian **K**.

## M. Bila ada masalah

| Yang terlihat | Yang diperiksa |
|---|---|
| "Server Unit … belum dipasang." | `js/config.js` masih kosong, atau perubahan belum di-push. |
| "Server sedang bermasalah" atau "Koneksi terputus" terus-menerus | Alamat harus berakhiran `/exec`, akses **Anyone**, dan sudah di-deploy. |
| Setup gagal: "Proyek ini sudah disiapkan untuk unit …" | Salah memilih fungsi. Satu proyek hanya untuk satu unit. |
| Kode OTP tidak masuk | Notifikasi WA: status koneksi, kuota, saklar, dan Log Pesan. Cek nomor WA di data akun. Batas kirim 3 kali per jam. |
| Info Akun tetap "Antre" | Di luar pukul 07.00–20.00, atau ada peringatan merah soal pengirim antrean: jalankan lagi setup. |
| "Pengiriman terakhir terganggu" | Baca alasannya: biasanya token salah, device terputus, atau kuota habis. |
| Admin lupa password | Jalankan `resetPasswordAdmin` di editor, lalu baca Script Properties. |
| Situs masih tampilan lama | **Ctrl+Shift+R**, atau buka di jendela Incognito. |
| Situs 404 atau polos tanpa warna | Settings > Pages harus branch `main` folder root, dan folder `css/` `js/` harus ada di repositori. |
| Ustadz tidak melihat santri | Data Induk: pengampu halaqah atau pengajar kelas, keanggotaan santri, dan status santri **Aktif**. |
| "Tindakan tidak dikenal." setelah pembaruan | Kode.gs baru sudah ditempel, dan sudah dibuat **New version** di Manage deployments. |
| "Daftar jenis pelanggaran masih kosong" | Admin > Data Induk > **Jenis Pelanggaran**. |
| Musyrif tidak melihat santri asrama | Data Induk: asrama binaan pegawai, asrama santri, dan status santri **Aktif**. |
| Pesan pelanggaran berat tidak masuk | Notifikasi WA: saklar **Pelanggaran Berat** dan Log Pesan. Pesan berstatus **Gagal** bisa dikirim ulang. Cek nomor WA wali. |
| Tombol Ubah hilang | Batas 24 jam sudah lewat, atau data itu diisi orang lain. Koreksi lewat Admin > Rekap. |
| Pesan tagihan tidak masuk | Notifikasi WA: saklar **Tagihan**, status koneksi, kuota, dan Log Pesan. Cek nomor WA wali. |
| Pengingat tidak terkirim | Pengingat hanya dibuat pada tanggalnya (pukul 07.00–20.00), bukan di hari tagihan dibuat, dan tidak disusulkan bila terlewat. |
| Wali tidak melihat popup tunggakan | Popup muncul sekali setiap login, selama masih ada tagihan belum lunas. |
| Rangkuman harian tidak masuk | Notifikasi WA: **Kirim otomatis** menyala, **Kirim WhatsApp** hidup, penerima punya nomor, dan Log Pesan. Pemicu `tugasLimaMenit` harus ada. |
| Daftar arsip tidak pernah muncul | Hanya media berumur lebih dari 30 hari. Pemicu `tugasBulanan` harus ada; bisa juga jalankan `daftarArsipSekarang`. |
| Berkas arsip tidak terhapus | Harus sudah **Dikonfirmasi** dan lewat 7 hari. Periksa pemicu `tugasHarian` dan layanan **Drive** di Services. |
| Landing hanya berisi Beranda dan Visi Misi | Bagian lain disembunyikan sejak awal. Nyalakan di **Pengaturan > Konten Landing**; bagian yang belum ada isinya tetap tidak tampil. |
| Menu Pengaturan di unit putri tidak bisa mengubah identitas | Memang dikelola Admin unit putra. |
| Nama pondok lama di pesan WhatsApp unit putri | Script Property `URL_SERVER_PUTRA` di proyek putri, lalu jalankan `samakanNamaPondok`. |
| Foto landing tidak tampil | Muat ulang setelah beberapa detik. Pastikan bagian dan fotonya menyala, dan sudah dibuat **New version** di Manage deployments. |
