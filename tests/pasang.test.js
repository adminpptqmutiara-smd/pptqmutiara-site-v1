'use strict';
/**
 * Gladi pemasangan: folder situs hasil `npm run dist` ditayangkan di bawah subfolder seperti GitHub Pages,
 * config.js diisi alamat Apps Script, dan permintaan ke script.google.com dijawab backend tiruan.
 * Aturan keamanan halaman (CSP) berlaku seperti di situs sungguhan.
 */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const P = require('./lib/peramban');
const { buatServer } = require('./lib/bantu');
const { siapkan } = require('../tools/dist');
const { muat } = require('../tools/lib/resolve');

const { chromium } = muat('playwright');
const API = 'https://script.google.com/macros/s/GLADI/exec';
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

let server; let alamat; let browser; let folder;

before(async () => {
  const r = await siapkan();
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'lptq-situs-'));
  const situs = path.join(folder, 'lptq-msm');
  fs.cpSync(r.situs, situs, { recursive: true });
  const config = path.join(situs, 'js', 'config.js');
  fs.writeFileSync(config, fs.readFileSync(config, 'utf8').replace("putra: ''", `putra: '${API}'`));
  server = http.createServer((req, res) => {
    let jalur = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (jalur === '/lptq-msm/') jalur += 'index.html';
    const f = path.join(folder, path.normalize(jalur));
    if (!f.startsWith(folder + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': (MIME[path.extname(f)] || 'application/octet-stream') + '; charset=utf-8' });
    res.end(fs.readFileSync(f));
  });
  await new Promise((s) => server.listen(0, '127.0.0.1', s));
  alamat = 'http://127.0.0.1:' + server.address().port + '/lptq-msm/';
  const chrome = process.env.CHROME_PATH || '/usr/bin/google-chrome';
  browser = await chromium.launch(fs.existsSync(chrome) ? { executablePath: chrome } : {});
});

after(async () => {
  await browser?.close();
  server?.closeAllConnections();
  server?.close();
  if (folder) fs.rmSync(folder, { recursive: true, force: true });
});

describe('Gladi pemasangan', () => {
  test('urutan panduan: Admin pertama, WhatsApp, pegawai uji, aktivasi OTP, kartu akun', async () => {
    const s = buatServer();
    let menit = 600;
    s.ctx.menitSekarang_ = () => menit;
    const konteks = await browser.newContext({ viewport: P.LAYAR.desktop, locale: 'id-ID' });
    await konteks.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    const jenisIsi = [];
    await konteks.route(/script\.google\.com/, (r) => {
      const q = r.request();
      assert.equal(q.url(), API);
      const kepala = { 'Access-Control-Allow-Origin': '*' };
      if (q.method() === 'GET') return r.fulfill({ status: 200, headers: kepala, contentType: 'application/json', body: s.ctx.doGet().getContent() });
      jenisIsi.push(q.headers()['content-type']);
      return r.fulfill({ status: 200, headers: kepala, contentType: 'application/json', body: JSON.stringify(s.api(q.postData())) });
    });
    const hal = await konteks.newPage();
    hal.setDefaultTimeout(12000);
    const masalah = [];
    hal.on('console', (m) => { if (['error', 'warning'].includes(m.type())) masalah.push(m.text()); });
    hal.on('pageerror', (e) => masalah.push(e.message));
    hal.on('response', (b) => { if (b.status() >= 400) masalah.push(b.status() + ' ' + b.url()); });
    await hal.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => console.error('CSP ' + e.violatedDirective + ' ' + e.blockedURI)));
    await hal.goto(alamat);
    // Alamat tanpa tujuan membuka landing; pengelola masuk lewat tombol Masuk.
    await hal.getByRole('link', { name: 'Masuk', exact: true }).first().click();

    // C. Admin pertama.
    await P.isiMasuk(hal, { username: 'admin', password: s.sementara() });
    await hal.getByRole('heading', { name: 'Ganti Password' }).waitFor();
    await hal.locator('#baru').fill(P.SANDI_ADMIN);
    await hal.locator('#ulang').fill(P.SANDI_ADMIN);
    await hal.getByRole('button', { name: 'Simpan', exact: true }).click();
    await hal.waitForFunction(() => ['#/foto', '#/admin/dasbor'].includes(location.hash));
    assert.equal(s.properti.has('ADMIN_PASSWORD_SEMENTARA'), false);

    // D. WhatsApp: alamat web terisi dengan alamat subfolder situs.
    await P.pergi(hal, '#/admin/notifikasi');
    await hal.locator('#token').fill('simulasi-token-1234');
    assert.equal(await hal.locator('#alamatWeb').inputValue(), alamat);
    await hal.locator('[data-atur] [name="aktif"]').check();
    await hal.getByRole('button', { name: 'Simpan', exact: true }).click();
    await hal.getByText('Tersambung').first().waitFor();

    // E. Pegawai uji.
    await P.pergi(hal, '#/admin/data-induk/pegawai');
    await hal.getByRole('link', { name: 'Tambah' }).click();
    await hal.locator('#nama').fill('Uji Coba');
    await hal.locator('#no_wa').fill('081234567890');
    await hal.locator('label.keping', { hasText: 'Musyrif' }).click();
    await hal.getByRole('button', { name: 'Simpan dan Buat Akun' }).click();
    const username = (await hal.locator('[data-kartu-akun] [data-username]').textContent()).trim();
    await hal.locator('dialog [data-aksi="tutup-dialog"]').first().click();

    // Kartu akun: pustaka PDF dimuat dari folder situs.
    await P.pergi(hal, '#/admin/akun');
    await hal.locator('.halaman:not([hidden]) .tabel tbody tr', { hasText: 'Uji Coba' }).locator('[data-pilih]').check();
    await hal.getByRole('button', { name: 'Cetak Kartu Akun' }).click();
    await hal.locator('dialog [data-ya]').click();
    await hal.getByRole('heading', { name: 'Kartu akun siap' }).waitFor({ timeout: 60000 });
    const unduhan = hal.waitForEvent('download');
    await hal.getByRole('button', { name: 'Unduh PDF' }).click();
    assert.equal((await unduhan).suggestedFilename(), 'kartu-akun-putra.pdf');
    await hal.getByRole('button', { name: 'Tutup', exact: true }).click();

    // Aktivasi dengan kode dari pesan WhatsApp.
    await hal.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await hal.goto(alamat + '?unit=putra#/aktivasi');
    await hal.reload();
    await hal.locator('#username').fill(username);
    await hal.getByRole('button', { name: 'Kirim Kode OTP' }).click();
    await hal.locator('#kode').waitFor();
    const pesan = s.wa.permintaan.filter((p) => p.url.endsWith('/send')).at(-1).isi;
    assert.equal(pesan.target, '081234567890');
    await hal.locator('#kode').pressSequentially(/(\d{6})/.exec(pesan.message)[1]);
    await hal.locator('#baru').fill(P.SANDI);
    await hal.locator('#ulang').fill(P.SANDI);
    await hal.getByRole('button', { name: 'Simpan', exact: true }).click();
    await hal.getByRole('link', { name: 'Lanjutkan' }).click();
    await hal.waitForFunction(() => /#\/(foto|musyrif\/)/.test(location.hash));

    assert.ok(jenisIsi.length && jenisIsi.every((j) => /^text\/plain/.test(j)), 'permintaan harus text/plain agar tanpa preflight');
    assert.deepEqual(masalah, []);
    await konteks.close();
  });
});
