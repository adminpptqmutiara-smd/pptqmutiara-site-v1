/* Admin: berkas PDF kartu akun, 8 kartu per halaman A4. Dibuat di perangkat; password tidak dikirim ke mana pun. */
(function () {
  'use strict';
  const App = window.App;
  const A4 = [595.28, 841.89];
  const TEPI = 28;
  const KOLOM = 2;
  const BARIS = 4;
  // Lambang bawaan (bintang delapan), sama dengan yang tampil di layar. Ukuran kanvas 48×48.
  const BINTANG = 'M24 3 L30.2 9.2 L38.8 9.2 L38.8 17.8 L45 24 L38.8 30.2 L38.8 38.8 L30.2 38.8 L24 45 L17.8 38.8 L9.2 38.8 L9.2 30.2 L3 24 L9.2 17.8 L9.2 9.2 L17.8 9.2 Z';

  /** Alamat halaman masuk situs ini, dengan unit sudah terpilih. */
  const alamatMasuk = () => location.origin + location.pathname.replace(/index\.html$/, '') + '?unit=' + App.sesi.ambil().unit;

  async function buat(kartu, alamat = alamatMasuk()) {
    await App.muatSkrip('js/vendor/pdf-lib.min.js');
    const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
    const dokumen = await PDFDocument.create();
    dokumen.setTitle('Kartu Akun');
    const [biasa, tebal, sandi] = await Promise.all(
      [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.CourierBold].map((f) => dokumen.embedFont(f)));
    const ungu = rgb(0.298, 0.114, 0.584);
    const hitam = rgb(0.118, 0.106, 0.18);
    const abu = rgb(0.357, 0.337, 0.459);
    const kuning = rgb(0.961, 0.62, 0.043);

    // Font bawaan PDF hanya mengenal huruf Latin; huruf lain disederhanakan agar berkas tetap bisa dibuat.
    const dikenal = new Set(biasa.getCharacterSet());
    const bersih = (teks) => Array.from(String(teks || '')).map((h) => {
      if (dikenal.has(h.codePointAt(0))) return h;
      const dasar = h.normalize('NFKD').replace(/[̀-ͯ]/g, '');
      return Array.from(dasar).every((x) => dikenal.has(x.codePointAt(0))) ? dasar : '?';
    }).join('');

    /** Pecah menjadi beberapa baris selebar kartu; kata yang terlalu panjang dipotong per huruf. */
    const bungkus = (teks, font, ukuran, lebar) => {
      const baris = [''];
      for (const kata of bersih(teks).split(/(?<=[\s\/?=])/)) {
        const kini = baris[baris.length - 1];
        if (font.widthOfTextAtSize((kini + kata).trimEnd(), ukuran) <= lebar) { baris[baris.length - 1] = kini + kata; continue; }
        let sisa = kata;
        if (kini) baris.push('');
        for (const h of sisa) {
          if (font.widthOfTextAtSize(baris[baris.length - 1] + h, ukuran) > lebar) baris.push('');
          baris[baris.length - 1] += h;
        }
      }
      return baris.map((b) => b.trimEnd()).filter(Boolean);
    };

    const lebar = (A4[0] - TEPI * 2) / KOLOM;
    const tinggi = (A4[1] - TEPI * 2) / BARIS;
    let halaman = null;
    kartu.forEach((k, i) => {
      const posisi = i % (KOLOM * BARIS);
      if (!posisi) halaman = dokumen.addPage(A4);
      const x = TEPI + (posisi % KOLOM) * lebar;
      const atas = A4[1] - TEPI - Math.floor(posisi / KOLOM) * tinggi;
      const tengah = x + lebar / 2;
      const isi = lebar - 28;
      let y = atas - 12;
      // Garis potong.
      halaman.drawRectangle({ x, y: atas - tinggi, width: lebar, height: tinggi, borderColor: abu, borderWidth: 0.5, borderDashArray: [3, 3], borderOpacity: 0.6 });
      halaman.drawSvgPath(BINTANG, { x: tengah - 13.5, y, scale: 27 / 48, color: ungu });
      halaman.drawCircle({ x: tengah, y: y - 13.5, size: 3.4, color: kuning });
      y -= 30;

      const tulis = (teks, font, ukuran, warna, jarak) => {
        y -= jarak;
        halaman.drawText(teks, { x: tengah - font.widthOfTextAtSize(teks, ukuran) / 2, y, size: ukuran, font, color: warna });
      };
      /** Satu baris yang dikecilkan bila terlalu panjang. */
      const pas = (teks, font, ukuran, warna, jarak) => {
        const t = bersih(teks);
        let u = ukuran;
        while (u > 6 && font.widthOfTextAtSize(t, u) > isi) u -= 0.5;
        tulis(t, font, u, warna, jarak);
      };

      let ukuranNama = 12;
      let nama = bungkus(k.nama, tebal, ukuranNama, isi);
      if (nama.length > 2) { ukuranNama = 9.5; nama = bungkus(k.nama, tebal, ukuranNama, isi).slice(0, 2); }
      nama.forEach((b, n) => tulis(b, tebal, ukuranNama, hitam, n ? ukuranNama + 2 : 17));
      tulis('Username', biasa, 7.5, abu, 17);
      pas(k.username, tebal, 11, hitam, 12);
      tulis('Password Sementara', biasa, 7.5, abu, 16);
      pas(k.password, sandi, 16, ungu, 17);
      tulis('Wajib diganti saat login pertama', tebal, 8, hitam, 17);
      bungkus(alamat, biasa, 7.5, isi).slice(0, 3).forEach((b, n) => tulis(b, biasa, 7.5, abu, n ? 9.5 : 13));
    });
    return new Blob([await dokumen.save()], { type: 'application/pdf' });
  }

  function unduh(blob, nama) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nama;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  App.kartuPdf = { buat, unduh, alamatMasuk };
})();
