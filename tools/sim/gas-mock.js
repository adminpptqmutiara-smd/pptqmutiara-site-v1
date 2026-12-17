'use strict';
/**
 * Tiruan layanan Google Apps Script untuk menjalankan backend di komputer.
 * Perilaku Sheets yang rawan ditiru: batas ukuran lembar, konversi otomatis di sel
 * non-teks, apostrof pembuka yang hilang saat dibaca, dan teks "=" yang menjadi formula.
 */
const vm = require('node:vm');
const crypto = require('node:crypto');
const { gabungBackend } = require('../dist');

/**
 * opsi.jaringan: Map alamat /exec -> lingkungan lain. Dipakai untuk meniru panggilan antar server Apps Script
 * (UrlFetchApp ke Web App yang lain). Tanpa itu, UrlFetchApp hanya meniru Fonnte.
 */
function buatLingkungan(opsi = {}) {
  const jaringan = opsi.jaringan || null;
  const hitung = { baca: 0, tulis: 0, drive: 0 };
  const log = [];
  let nomor = 0;
  const idBaru = (awal) => awal + '-' + (++nomor) + '-' + crypto.randomBytes(4).toString('hex');

  class Range {
    constructor(lembar, r, c, nr, nc) {
      if (r < 1 || c < 1 || nr < 1 || nc < 1 || r + nr - 1 > lembar.maksBaris || c + nc - 1 > lembar.maksKolom) {
        throw new Error(`Rentang di luar lembar ${lembar.nama}: ${r},${c},${nr},${nc}`);
      }
      Object.assign(this, { lembar, r, c, nr, nc });
    }
    peta(fn) {
      return Array.from({ length: this.nr }, (_, i) => Array.from({ length: this.nc }, (_, j) => fn(this.r + i, this.c + j, i, j)));
    }
    getValues() {
      hitung.baca++;
      return this.peta((r, c) => this.lembar.nilai(r, c));
    }
    setValues(v) {
      hitung.tulis++;
      if (v.length !== this.nr || v.some((x) => x.length !== this.nc)) throw new Error('Ukuran data tidak sama dengan rentang');
      this.peta((r, c, i, j) => this.lembar.isi(r, c, v[i][j]));
      return this;
    }
    setNumberFormat(f) { this.peta((r, c) => this.lembar.format.set(r + ':' + c, f)); return this; }
    setFontWeight() { return this; }
    setBackground() { return this; }
    setFontColor() { return this; }
  }

  class Sheet {
    constructor(nama) {
      Object.assign(this, { nama, maksBaris: 1000, maksKolom: 26, sel: new Map(), format: new Map(), formula: [], beku: 0 });
    }
    getName() { return this.nama; }
    nilai(r, c) { const v = this.sel.get(r + ':' + c); return v === undefined ? '' : v; }
    isi(r, c, v) {
      const k = r + ':' + c;
      if (v === '' || v === null || v === undefined) { this.sel.delete(k); return; }
      if (typeof v === 'string') {
        if (v.startsWith("'")) v = v.slice(1);
        else if (v.startsWith('=')) { this.formula.push({ r, c, v }); v = '#FORMULA'; }
        else if (this.format.get(k) !== '@') {
          if (/^-?\d+(\.\d+)?$/.test(v)) v = Number(v);
          else if (/^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(Date.parse(v))) v = new Date(v);
          else if (/^(true|false)$/i.test(v)) v = v.toLowerCase() === 'true';
        }
      }
      this.sel.set(k, v);
    }
    batas() {
      let r = 0; let c = 0;
      for (const k of this.sel.keys()) { const [a, b] = k.split(':').map(Number); r = Math.max(r, a); c = Math.max(c, b); }
      return { r, c };
    }
    getLastRow() { return this.batas().r; }
    getLastColumn() { return this.batas().c; }
    getMaxRows() { return this.maksBaris; }
    getMaxColumns() { return this.maksKolom; }
    getRange(r, c, nr = 1, nc = 1) { return new Range(this, r, c, nr, nc); }
    getDataRange() { const { r, c } = this.batas(); return new Range(this, 1, 1, Math.max(r, 1), Math.max(c, 1)); }
    insertRowsAfter(_, n) { this.maksBaris += n; }
    insertColumnsAfter(_, n) { this.maksKolom += n; }
    setFrozenRows(n) { this.beku = n; }
  }

  const berkas = new Map();
  class Spreadsheet {
    constructor(nama) { this.id = idBaru('ss'); this.nama = nama; this.lembar = [new Sheet('Sheet1')]; berkas.set(this.id, this); }
    getId() { return this.id; }
    getUrl() { return 'https://contoh.invalid/' + this.id; }
    getSheetByName(n) { return this.lembar.find((x) => x.nama === n) || null; }
    insertSheet(n) {
      if (this.getSheetByName(n)) throw new Error('Sheet sudah ada: ' + n);
      const s = new Sheet(n); this.lembar.push(s); return s;
    }
    getSheets() { return [...this.lembar]; }
    deleteSheet(s) { this.lembar = this.lembar.filter((x) => x !== s); }
    setSpreadsheetTimeZone(z) { this.zona = z; }
    salin(nama) {
      const baru = new Spreadsheet(nama);
      baru.lembar = this.lembar.map((l) => {
        const s = new Sheet(l.nama);
        Object.assign(s, { maksBaris: l.maksBaris, maksKolom: l.maksKolom, sel: new Map(l.sel), format: new Map(l.format), beku: l.beku });
        return s;
      });
      return baru;
    }
  }
  class Folder {
    constructor(nama, induk) { this.id = idBaru('folder'); this.nama = nama; this.induk = induk; berkas.set(this.id, this); }
    getId() { return this.id; }
    getName() { return this.nama; }
    getUrl() { return 'https://contoh.invalid/' + this.id; }
    createFolder(n) { return new Folder(n, this.id); }
    createFile(blob) { return new File(blob, this.id); }
  }
  /** Seperti di Apps Script, byte berkas bernilai -128 sampai 127. */
  const bertanda = (buf) => Array.from(new Int8Array(buf.buffer, buf.byteOffset, buf.length));
  class Blob {
    constructor(data, jenis = null, nama = null) {
      this.data = typeof data === 'string' ? Buffer.from(data, 'utf8') : Buffer.from(Uint8Array.from(data, (x) => x & 255));
      Object.assign(this, { jenis, nama });
    }
    getBytes() { return bertanda(this.data); }
    getDataAsString() { return this.data.toString('utf8'); }
    getContentType() { return this.jenis; }
    getName() { return this.nama; }
  }
  class File {
    constructor(blob, induk) { Object.assign(this, { id: idBaru('file'), blob, induk, sampah: false }); berkas.set(this.id, this); }
    getId() { return this.id; }
    getBlob() { hitung.drive++; return this.blob; }
    getSize() { return this.blob.data.length; }
    setTrashed(x) { this.sampah = !!x; }
    setSharing(akses, izin) {
      if (drive.gagalBagikan) throw new Error('Sharing tidak diizinkan oleh administrator');
      this.akses = akses; this.izin = izin;
    }
  }
  const ambilBerkas = (id) => { const f = berkas.get(id); if (!f) throw new Error('Berkas tidak ditemukan'); return f; };

  const drive = { gagalHapus: false, gagalBagikan: false };
  const properti = new Map();
  const cache = new Map();
  // sebelum: dijalankan sekali tepat sebelum kunci didapat, meniru permintaan lain yang selesai lebih dulu.
  const kunci = { sibuk: false, dipegang: false, sebelum: null };
  const cacheLayanan = {
    get(k) {
      const x = cache.get(k);
      if (!x) return null;
      if (x.habis < Date.now()) { cache.delete(k); return null; }
      return x.v;
    },
    put(k, v, detik = 600) {
      if (k.length > 250) throw new Error('Kunci cache terlalu panjang');
      if (Buffer.byteLength(String(v)) > 100 * 1024) throw new Error('Argument too large: value');
      cache.set(k, { v: String(v), habis: Date.now() + detik * 1000 });
    },
    getAll(ks) { const o = {}; ks.forEach((k) => { const v = this.get(k); if (v !== null) o[k] = v; }); return o; },
    putAll(o, d) { Object.entries(o).forEach(([k, v]) => this.put(k, v, d)); },
    remove(k) { cache.delete(k); }
  };

  const formatDate = (tanggal, zona, pola) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
      timeZone: zona, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).formatToParts(tanggal).map((x) => [x.type, x.value]));
    const selisih = Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(tanggal.getTime() / 1000) * 1000) / 60000);
    const z = (n) => String(n).padStart(2, '0');
    const offset = (selisih < 0 ? '-' : '+') + z(Math.floor(Math.abs(selisih) / 60)) + ':' + z(Math.abs(selisih) % 60);
    return pola.replace("'T'", '\u0001').replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day)
      .replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second).replace('XXX', offset).replace('\u0001', 'T');
  };

  // Tiruan Fonnte: pesan dicatat, tidak dikirim ke mana pun. balas(url, isi) boleh diganti dari uji.
  const wa = { permintaan: [], jeda: [], balas: null, saatKirim: null };
  const balasanFonnte = (url) => (url.endsWith('/device')
    ? { status: true, device: '6281200009999', device_status: 'connect', name: 'Bot Simulasi', package: 'Free', quota: '1000', expired: '31 December 2027' }
    : { status: true, detail: 'success! message in queue', id: ['1'], process: 'pending' });
  const pemicu = [];

  // Panggilan antar server: lawan memproses permintaan seperti Web App sungguhan (POST text/plain).
  const antar = { permintaan: [], putus: new Set(), halamanGalat: new Set(), balas: null };
  function ambilUrl(url, opsi = {}) {
    const tujuan = jaringan && jaringan.get(url);
    if (tujuan) {
      antar.permintaan.push({ url, dalamKunci: kunci.dipegang, isi: opsi.payload });
      if (antar.putus.has(url)) throw new Error('Address unavailable: ' + url);
      if (antar.halamanGalat.has(url)) return { getResponseCode: () => 200, getContentText: () => '<html>Error Google</html>' };
      if (antar.balas) { const b = antar.balas(url, opsi); if (b) return b; }
      const teks = JSON.stringify(tujuan.api(opsi.payload));
      return { getResponseCode: () => 200, getContentText: () => teks };
    }
    const isi = { ...(opsi.payload || {}) };
    const token = (opsi.headers || {}).Authorization;
    wa.permintaan.push({ url, token, isi, dalamKunci: kunci.dipegang });
    const balas = wa.balas ? wa.balas(url, isi) : null;
    if (balas === 'putus') throw new Error('Address unavailable');
    const hasil = balas || (token === 'token-salah' ? { status: false, reason: 'token invalid' } : balasanFonnte(url));
    if (hasil.status && url.endsWith('/send') && wa.saatKirim) wa.saatKirim(isi);
    const teks = typeof hasil === 'string' ? hasil : JSON.stringify(hasil);
    return { getResponseCode: () => 200, getContentText: () => teks };
  }

  const global = {
    UrlFetchApp: {
      fetch(url, opsi = {}) { return ambilUrl(url, opsi); },
      // Seperti di Apps Script, satu galat jaringan menggagalkan seluruh fetchAll.
      fetchAll(daftar) { return daftar.map((r) => ambilUrl(r.url, r)); }
    },
    ScriptApp: {
      getProjectTriggers: () => pemicu.map((p) => ({ getHandlerFunction: () => p.fungsi })),
      newTrigger: (fungsi) => ({
        timeBased: () => {
          const jadwal = {};
          const rantai = {
            everyMinutes: (menit) => { jadwal.menit = menit; return rantai; },
            everyDays: (hari) => { jadwal.hari = hari; return rantai; },
            onMonthDay: (tanggal) => { jadwal.tanggal = tanggal; return rantai; },
            atHour: (jam) => { jadwal.jam = jam; return rantai; },
            create: () => { pemicu.push({ fungsi, ...jadwal }); }
          };
          return rantai;
        }
      })
    },
    SpreadsheetApp: { create: (n) => new Spreadsheet(n), openById: ambilBerkas, flush() {} },
    DriveApp: {
      Access: { PRIVATE: 'PRIVATE', ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' },
      Permission: { VIEW: 'VIEW', NONE: 'NONE' },
      createFolder: (n) => new Folder(n, null),
      getFolderById: ambilBerkas,
      getFileById: (id) => {
        const f = ambilBerkas(id);
        if (f instanceof File) return f;
        return {
          getId: () => f.getId(),
          moveTo: (folder) => { f.induk = folder.getId(); },
          makeCopy: (nama, folder) => {
            const salinan = f.salin(nama);
            salinan.induk = folder.getId();
            return { getId: () => salinan.getId() };
          }
        };
      }
    },
    // Layanan lanjutan Drive API: hapus permanen.
    Drive: {
      Files: {
        remove: (id) => {
          if (drive.gagalHapus) throw new Error('Internal error');
          if (!berkas.has(id)) throw new Error('API call to drive.files.delete failed with error: File not found: ' + id);
          berkas.delete(id);
        }
      }
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (properti.has(k) ? properti.get(k) : null),
        setProperty: (k, v) => { properti.set(k, String(v)); },
        deleteProperty: (k) => { properti.delete(k); }
      })
    },
    CacheService: { getScriptCache: () => cacheLayanan },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => {
          if (kunci.sibuk || kunci.dipegang) return false;
          const lain = kunci.sebelum; kunci.sebelum = null;
          if (lain) lain();
          kunci.dipegang = true; return true;
        },
        releaseLock: () => { kunci.dipegang = false; }
      })
    },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      sleep: (ms) => { wa.jeda.push(ms); },
      formatDate,
      base64Encode: (x) => new Blob(x).data.toString('base64'),
      base64EncodeWebSafe: (x) => new Blob(x).data.toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      base64Decode: (t) => {
        if (!/^[A-Za-z0-9+/]*={0,2}$/.test(t) || t.length % 4) throw new Error('Could not decode string');
        return bertanda(Buffer.from(t, 'base64'));
      },
      base64DecodeWebSafe: (t) => {
        if (!/^[A-Za-z0-9_-]*={0,2}$/.test(t) || t.length % 4) throw new Error('Could not decode string');
        return bertanda(Buffer.from(t, 'base64url'));
      },
      newBlob: (data, jenis, nama) => new Blob(data, jenis, nama)
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (teks) => ({ teks, setMimeType(m) { this.mime = m; return this; }, getContent() { return this.teks; } })
    },
    Logger: { log: (x) => log.push(String(x)) },
    console: { log: (x) => log.push(String(x)), warn: (x) => log.push('WARN ' + x), error: (x) => log.push('ERROR ' + x) }
  };

  const ctx = vm.createContext(global);
  vm.runInContext(gabungBackend(), ctx, { filename: 'Kode.gs' });

  const env = {
    ctx, log, hitung, properti, cache, kunci, berkas, wa, pemicu, drive, antar,
    jalankan: (kode) => vm.runInContext(kode, ctx),
    /** Panggil API seperti dari browser. */
    api(body) {
      const teks = typeof body === 'string' ? body : JSON.stringify(body);
      return JSON.parse(ctx.doPost({ postData: { contents: teks } }).getContent());
    },
    ss: () => ambilBerkas(properti.get('SPREADSHEET_ID'))
  };
  return env;
}

module.exports = { buatLingkungan };
