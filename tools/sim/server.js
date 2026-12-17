'use strict';
/**
 * Server lokal untuk mencoba aplikasi tanpa akun Google:
 *   npm run sim   lalu buka http://localhost:8787
 * Backend dijalankan di tiruan Apps Script; datanya hilang saat server dimatikan.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { buatLingkungan } = require('./gas-mock');

const AKAR = path.resolve(__dirname, '..', '..');
const FRONT = path.join(AKAR, 'frontend');
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png' };

function mulai(port = 8787) {
  // Ketiga server saling menelepon lewat jaringan tiruan, seperti UrlFetchApp antar Web App.
  const jaringan = new Map();
  const unit = { putra: buatLingkungan({ jaringan }), putri: buatLingkungan({ jaringan }), supreme: buatLingkungan({ jaringan }) };
  unit.putra.ctx.setupPutra();
  unit.putri.ctx.setupPutri();
  unit.supreme.ctx.setupSupreme();
  const alamat = (u) => 'https://script.google.com/macros/s/sim-' + u + '/exec';
  const hubungkan = () => {
    for (const u of Object.keys(unit)) jaringan.set(alamat(u), unit[u]);
    const rahasia = unit.supreme.properti.get('RAHASIA_ANTAR_SERVER');
    for (const u of ['putra', 'putri']) {
      unit[u].properti.set('RAHASIA_ANTAR_SERVER', rahasia);
      unit[u].properti.set('URL_SERVER_SUPREME', alamat('supreme'));
    }
    unit.putri.properti.set('URL_SERVER_PUTRA', alamat('putra'));
    unit.supreme.properti.set('URL_SERVER_PUTRA', alamat('putra'));
    unit.supreme.properti.set('URL_SERVER_PUTRI', alamat('putri'));
  };
  hubungkan();

  // Pengatur gangguan untuk uji: { jenis: 'putus' | 'html' | 'auth', sisa: n }
  // unit boleh diganti dari uji, misalnya dengan server berisi data contoh.
  // hubungkan() dipanggil lagi bila uji mengganti server di sim.unit.
  const sim = { unit, jaringan, hubungkan, gangguan: null, permintaan: [], terpasang: true };

  const kirim = (res, kode, jenis, isi) => {
    res.writeHead(kode, { 'Content-Type': jenis + '; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(isi);
  };

  const server = http.createServer((req, res) => {
    const jalur = new URL(req.url, 'http://x').pathname;
    const api = jalur.match(/^\/exec\/(putra|putri|supreme)$/);
    if (api) {
      const env = unit[api[1]];
      if (req.method === 'GET') return kirim(res, 200, MIME['.js'], env.ctx.doGet().getContent());
      let isi = '';
      req.on('data', (d) => { isi += d; });
      req.on('end', () => {
        let body = {};
        try { body = JSON.parse(isi); } catch (e) { /* diuji oleh backend */ }
        sim.permintaan.push({ unit: api[1], action: body.action, reqId: body.reqId, tipe: req.headers['content-type'], token: body.token });
        const g = sim.gangguan;
        if (g && g.sisa > 0 && (!g.action || g.action === body.action)) {
          g.sisa--;
          if (g.jenis === 'putus') return req.socket.destroy();
          if (g.jenis === 'html') return kirim(res, 200, 'text/html', '<html>Error Google</html>');
          if (g.jenis === 'hilang') { env.api(isi); return req.socket.destroy(); } // tersimpan, balasan hilang
        }
        kirim(res, 200, 'application/json', JSON.stringify(env.api(isi)));
      });
      return;
    }
    if (jalur === '/js/config.js') {
      const api = sim.terpasang ? { putra: '/exec/putra', putri: '/exec/putri', supreme: '/exec/supreme' } : { putra: '', putri: '', supreme: '' };
      return kirim(res, 200, MIME['.js'], `window.APP_CONFIG = Object.freeze({ API: Object.freeze(${JSON.stringify(api)}) });`);
    }
    if (jalur === '/_komponen' || jalur === '/_komponen.js') {
      const f = path.join(AKAR, 'tests', jalur === '/_komponen' ? 'komponen.html' : 'komponen.js');
      return kirim(res, 200, MIME[path.extname(f)], fs.readFileSync(f));
    }
    const berkas = path.join(FRONT, path.normalize(jalur === '/' ? 'index.html' : jalur));
    if (!berkas.startsWith(FRONT + path.sep) || !fs.existsSync(berkas) || !fs.statSync(berkas).isFile()) {
      return kirim(res, 404, 'text/plain', 'Tidak ditemukan');
    }
    kirim(res, 200, MIME[path.extname(berkas)] || 'application/octet-stream', fs.readFileSync(berkas));
  });

  return new Promise((selesai) => server.listen(port, '127.0.0.1', () => {
    sim.url = 'http://127.0.0.1:' + server.address().port;
    sim.tutup = () => new Promise((r) => { server.closeAllConnections(); server.close(r); });
    selesai(sim);
  }));
}

if (require.main === module) {
  mulai(Number(process.env.PORT) || 8787).then((s) => {
    console.log('Simulator berjalan di ' + s.url);
    for (const [nama, env] of Object.entries(s.unit)) {
      console.log('Unit ' + nama + ' → username admin, password sementara: ' + env.properti.get('ADMIN_PASSWORD_SEMENTARA').split(': ').pop());
      // Pesan WhatsApp tidak dikirim sungguhan; isinya ditampilkan di sini.
      env.wa.saatKirim = (isi) => console.log('\n[WhatsApp simulasi, unit ' + nama + '] ke ' + isi.target + ':\n' + isi.message + '\n');
      // Di Google pemicu berjalan tiap 5 menit; di simulator dipercepat.
      setInterval(() => env.ctx.tugasLimaMenit(), 15000);
    }
    console.log('Untuk mencoba WhatsApp: di menu Notifikasi WA isi token apa saja (misalnya "simulasi"), aktifkan, lalu simpan.');
  });
}
module.exports = { mulai };
