/* Berkas unduhan dibuat di perangkat: Excel (.xlsx) dengan JSZip dan PDF dengan pdf-lib.
   Isinya hanya data yang sudah diterima akun ini dari server. */
(function () {
  'use strict';
  const App = window.App;

  const unduh = (blob, nama) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nama;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  /** 'Laporan Hafalan' menjadi 'laporan-hafalan'. */
  const namaBerkas = (teks) => String(teks).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'berkas';

  /* ---------- Excel ---------- */
  const MAKS_SEL = 32000;
  /** Karakter yang tidak boleh ada di XML dibuang. */
  const bersihXml = (t) => String(t).replace(/[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu, '');
  const xml = (t) => bersihXml(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const KEPALA_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const NS_PAKET = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const GAYA = { biasa: 0, judul: 1, bulat: 2, tanggal: 3, teksAman: 4 };

  const STYLES = KEPALA_XML + '<styleSheet xmlns="' + NS + '">' +
    '<numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts>' +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFEDE9FE"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="5">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top"/></xf>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="top"/></xf>' +
    '<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>' +
    '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1" quotePrefix="1"><alignment vertical="top"/></xf>' +
    '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  const huruf = (n) => (n >= 26 ? huruf(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + (n % 26));
  const seriTanggal = (t) => (Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 86400000;

  function sel(alamat, nilai, jenis) {
    if (nilai === '' || nilai === null || nilai === undefined) return '';
    if (typeof nilai === 'number' && Number.isFinite(nilai)) {
      return '<c r="' + alamat + '"' + (Number.isInteger(nilai) ? ' s="' + GAYA.bulat + '"' : '') + '><v>' + nilai + '</v></c>';
    }
    if (typeof nilai === 'boolean') nilai = nilai ? 'Ya' : 'Tidak';
    if (jenis === 'tanggal' && /^\d{4}-\d{2}-\d{2}$/.test(nilai)) return '<c r="' + alamat + '" s="' + GAYA.tanggal + '"><v>' + seriTanggal(nilai) + '</v></c>';
    const teks = String(typeof nilai === 'object' ? JSON.stringify(nilai) : nilai).slice(0, MAKS_SEL);
    // Teks yang diawali tanda rumus tetap teks, juga setelah sel diedit.
    const gaya = /^[=+\-@\t\r]/.test(teks) ? ' s="' + GAYA.teksAman + '"' : '';
    return '<c r="' + alamat + '" t="inlineStr"' + gaya + '><is><t xml:space="preserve">' + xml(teks) + '</t></is></c>';
  }

  function lembarXml({ kolom, baris }) {
    const daftar = kolom.map((k) => (typeof k === 'string' ? { judul: k } : k));
    const lebar = daftar.map((k) => String(k.judul).length);
    const isi = baris.map((b, i) => '<row r="' + (i + 2) + '">' + daftar.map((k, j) => {
      const v = b[j];
      const panjang = k.jenis === 'tanggal' ? 10 : String(v ?? '').length;
      if (panjang > lebar[j]) lebar[j] = panjang;
      return sel(huruf(j) + (i + 2), v, k.jenis);
    }).join('') + '</row>').join('');
    const akhir = huruf(Math.max(0, daftar.length - 1)) + (baris.length + 1);
    return KEPALA_XML + '<worksheet xmlns="' + NS + '"><dimension ref="A1:' + akhir + '"/>' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="15"/><cols>' + lebar.map((n, j) =>
        '<col min="' + (j + 1) + '" max="' + (j + 1) + '" width="' + Math.min(60, Math.max(8, n + 2)) + '" customWidth="1"/>').join('') + '</cols>' +
      '<sheetData><row r="1">' + daftar.map((k, j) => '<c r="' + huruf(j) + '1" t="inlineStr" s="' + GAYA.judul + '"><is><t xml:space="preserve">' + xml(k.judul) + '</t></is></c>').join('') + '</row>' +
      isi + '</sheetData>' + (baris.length ? '<autoFilter ref="A1:' + akhir + '"/>' : '') + '</worksheet>';
  }

  /** Nama lembar: paling panjang 31 huruf, tanpa tanda terlarang, dan tidak kembar. */
  const namaLembar = (daftar) => {
    const pakai = new Set();
    return daftar.map((x, i) => {
      const dasar = bersihXml(x.nama || 'Lembar ' + (i + 1)).replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Lembar ' + (i + 1);
      let nama = dasar;
      for (let n = 2; pakai.has(nama.toLowerCase()); n++) nama = dasar.slice(0, 28) + ' ' + n;
      pakai.add(nama.toLowerCase());
      return nama;
    });
  };

  /** lembar = [{ nama, kolom: [judul | { judul, jenis }], baris: [[nilai]] }]. Mengembalikan Blob .xlsx. */
  async function excel(lembar) {
    await App.muatSkrip('js/vendor/jszip.min.js');
    const zip = new window.JSZip();
    const nama = namaLembar(lembar);
    zip.file('[Content_Types].xml', KEPALA_XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      lembar.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') +
      '</Types>');
    zip.file('_rels/.rels', KEPALA_XML + '<Relationships xmlns="' + NS_PAKET + '"><Relationship Id="rId1" Type="' + NS_R + '/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    zip.file('xl/workbook.xml', KEPALA_XML + '<workbook xmlns="' + NS + '" xmlns:r="' + NS_R + '"><sheets>' +
      nama.map((n, i) => '<sheet name="' + xml(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>');
    zip.file('xl/_rels/workbook.xml.rels', KEPALA_XML + '<Relationships xmlns="' + NS_PAKET + '">' +
      lembar.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + NS_R + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') +
      '<Relationship Id="rId' + (lembar.length + 1) + '" Type="' + NS_R + '/styles" Target="styles.xml"/></Relationships>');
    zip.file('xl/styles.xml', STYLES);
    lembar.forEach((x, i) => zip.file('xl/worksheets/sheet' + (i + 1) + '.xml', lembarXml(x)));
    return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  /* ---------- PDF ---------- */
  const A4_REBAH = [841.89, 595.28];
  const TEPI = 32;
  const BINTANG = 'M24 3 L30.2 9.2 L38.8 9.2 L38.8 17.8 L45 24 L38.8 30.2 L38.8 38.8 L30.2 38.8 L24 45 L17.8 38.8 L9.2 38.8 L9.2 30.2 L3 24 L9.2 17.8 L9.2 9.2 L17.8 9.2 Z';
  const jeda = () => new Promise((r) => setTimeout(r, 0));

  /** Ikon website dari Pengaturan Global untuk kepala berkas; null bila belum ada atau tidak bisa dipakai. */
  async function ikonPondok(dokumen) {
    const url = String(App.identitasPondok.ikon_url || '');
    const m = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(url);
    if (!m) return null;
    try {
      const biner = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
      return m[1].toLowerCase() === 'png' ? await dokumen.embedPng(biner) : await dokumen.embedJpg(biner);
    } catch (e) { return null; }
  }

  /**
   * judul, keterangan (daftar baris), ringkasan ([label, nilai]), kolom ([{ judul, lebar, angka }]),
   * baris (daftar teks). Tabel berlanjut ke halaman berikutnya dengan kepala tabel diulang.
   */
  async function pdf({ judul, keterangan = [], ringkasan = [], kolom, baris }) {
    await App.muatSkrip('js/vendor/pdf-lib.min.js');
    const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
    const dokumen = await PDFDocument.create();
    dokumen.setTitle(judul);
    const biasa = await dokumen.embedFont(StandardFonts.Helvetica);
    const tebal = await dokumen.embedFont(StandardFonts.HelveticaBold);
    const ikon = await ikonPondok(dokumen);
    const ungu = rgb(0.298, 0.114, 0.584);
    const lembut = rgb(0.929, 0.914, 0.996);
    const hitam = rgb(0.118, 0.106, 0.18);
    const abu = rgb(0.357, 0.337, 0.459);
    const garis = rgb(0.894, 0.878, 0.949);

    // Font bawaan PDF hanya mengenal huruf Latin; huruf lain disederhanakan agar berkas tetap bisa dibuat.
    const dikenal = new Set(biasa.getCharacterSet());
    const bersih = (teks) => Array.from(String(teks ?? '').replace(/\s+/g, ' ')).map((h) => {
      if (dikenal.has(h.codePointAt(0))) return h;
      const dasar = h.normalize('NFKD').replace(/[̀-ͯ]/g, '');
      return Array.from(dasar).every((x) => dikenal.has(x.codePointAt(0))) ? dasar : '?';
    }).join('');

    const lebarKata = new Map();
    const ukur = (teks, font, ukuran) => {
      const k = (font === tebal ? 't' : 'b') + ukuran + teks;
      let n = lebarKata.get(k);
      if (n === undefined) { n = font.widthOfTextAtSize(teks, ukuran); lebarKata.set(k, n); }
      return n;
    };
    /** Pecah menjadi baris selebar kolom; kata yang terlalu panjang dipotong per huruf. */
    const bungkus = (teks, font, ukuran, lebar, maks = 12) => {
      const hasil = [''];
      for (const kata of bersih(teks).split(/(?<=[\s/\-])/)) {
        const kini = hasil[hasil.length - 1];
        if (ukur((kini + kata).trimEnd(), font, ukuran) <= lebar) { hasil[hasil.length - 1] = kini + kata; continue; }
        if (ukur(kata.trimEnd(), font, ukuran) <= lebar) { hasil.push(kata); continue; }
        if (kini) hasil.push('');
        for (const h of kata) {
          if (ukur(hasil[hasil.length - 1] + h, font, ukuran) > lebar) hasil.push('');
          hasil[hasil.length - 1] += h;
        }
      }
      const rapi = hasil.map((b) => b.trimEnd()).filter(Boolean);
      if (rapi.length <= maks) return rapi;
      return [...rapi.slice(0, maks - 1), rapi[maks - 1].slice(0, -3) + '...'];
    };

    const lebarIsi = A4_REBAH[0] - TEPI * 2;
    const bobot = kolom.reduce((n, k) => n + (k.lebar || 1), 0);
    const lebar = kolom.map((k) => (lebarIsi * (k.lebar || 1)) / bobot);
    const UKURAN = 8.5;
    const TINGGI_BARIS = 11;
    let halaman = null;
    let y = 0;
    const tulis = (teks, x, atas, { font = biasa, ukuran = UKURAN, warna = hitam } = {}) =>
      halaman.drawText(teks, { x, y: atas - ukuran, size: ukuran, font, color: warna });

    const barisTabel = (sel, font, latar) => {
      const pecah = sel.map((t, j) => bungkus(t, font, UKURAN, lebar[j] - 8));
      const tinggi = Math.max(1, ...pecah.map((p) => p.length)) * TINGGI_BARIS + 6;
      return {
        tinggi,
        gambar() {
          if (latar) halaman.drawRectangle({ x: TEPI, y: y - tinggi, width: lebarIsi, height: tinggi, color: latar });
          let x = TEPI;
          pecah.forEach((p, j) => {
            p.forEach((b, i) => {
              const geser = kolom[j].angka ? lebar[j] - 4 - ukur(b, font, UKURAN) : 4;
              tulis(b, x + geser, y - 3 - i * TINGGI_BARIS, { font });
            });
            x += lebar[j];
          });
          y -= tinggi;
          halaman.drawLine({ start: { x: TEPI, y }, end: { x: TEPI + lebarIsi, y }, thickness: 0.5, color: garis });
        }
      };
    };
    const kepalaTabel = () => barisTabel(kolom.map((k) => k.judul), tebal, lembut).gambar();
    const halamanBaru = () => {
      halaman = dokumen.addPage(A4_REBAH);
      y = A4_REBAH[1] - TEPI;
    };

    halamanBaru();
    // Kepala berkas: ikon, nama pondok, unit, judul, saringan, dan ringkasan.
    if (ikon) {
      const skala = Math.min(36 / ikon.width, 36 / ikon.height);
      halaman.drawImage(ikon, { x: TEPI, y: y - 36, width: ikon.width * skala, height: ikon.height * skala });
    } else {
      halaman.drawSvgPath(BINTANG, { x: TEPI, y, scale: 36 / 48, color: ungu });
      halaman.drawCircle({ x: TEPI + 18, y: y - 18, size: 4.5, color: rgb(0.961, 0.62, 0.043) });
    }
    const sesi = App.sesi.ambil();
    tulis(bersih(App.identitasPondok.nama_pondok), TEPI + 46, y - 2, { font: tebal, ukuran: 14, warna: ungu });
    tulis(bersih(App.unit.nama(sesi.unit) + ' · Dicetak ' + App.tanggal(App.akademik.hariIni()) + ' ' + App.akademik.sekarangIso().slice(11, 16) + ' oleh ' + sesi.nama), TEPI + 46, y - 22, { ukuran: 9, warna: abu });
    y -= 50;
    tulis(bersih(judul), TEPI, y, { font: tebal, ukuran: 13 });
    y -= 19;
    keterangan.forEach((k) => bungkus(k, biasa, 9, lebarIsi).forEach((b) => { tulis(b, TEPI, y, { ukuran: 9, warna: abu }); y -= 12; }));
    if (ringkasan.length) {
      bungkus(ringkasan.map(([l, v]) => l + ': ' + v).join('   |   '), tebal, 9, lebarIsi).forEach((b) => { tulis(b, TEPI, y - 2, { font: tebal, ukuran: 9 }); y -= 13; });
    }
    y -= 8;
    kepalaTabel();
    for (let i = 0; i < baris.length; i++) {
      const r = barisTabel(baris[i], biasa);
      if (y - r.tinggi < TEPI + 14) { halamanBaru(); kepalaTabel(); }
      r.gambar();
      // Layar tetap bisa dipakai saat berkas besar sedang disusun.
      if (i % 150 === 149) await jeda();
    }
    if (!baris.length) tulis('Tidak ada data pada saringan ini.', TEPI + 4, y - 6, { warna: abu });
    const semua = dokumen.getPages();
    semua.forEach((h, i) => {
      const teks = 'Halaman ' + (i + 1) + ' dari ' + semua.length;
      h.drawText(teks, { x: A4_REBAH[0] - TEPI - biasa.widthOfTextAtSize(teks, 8), y: TEPI - 14, size: 8, font: biasa, color: abu });
    });
    return new Blob([await dokumen.save()], { type: 'application/pdf' });
  }

  App.ekspor = { excel, pdf, unduh, namaBerkas };
})();
