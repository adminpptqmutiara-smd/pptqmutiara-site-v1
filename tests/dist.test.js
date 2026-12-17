'use strict';
/** Berkas siap pasang: backend utuh, folder situs bersih dari kode server dan rahasia. */
const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { siapkan, gabungBackend } = require('../tools/dist');

const semua = (dir) => fs.readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? semua(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const baca = (...p) => fs.readFileSync(path.join(...p), 'utf8');

describe('Berkas siap pasang', () => {
  let r;
  before(async () => { r = await siapkan(); });

  test('Kode.gs memuat seluruh backend dengan sintaks yang sah', () => {
    const kode = baca(r.gas, 'Kode.gs');
    new vm.Script(kode, { filename: 'Kode.gs' });
    assert.ok(kode.includes(gabungBackend()));
    for (const f of ['setupPutra', 'setupPutri', 'resetPasswordAdmin', 'ukurKecepatan', 'tugasLimaMenit', 'doGet', 'doPost']) {
      assert.match(kode, new RegExp('^function ' + f + '\\(', 'm'), f);
    }
  });

  test('manifest: web app dijalankan pemilik dan bisa diakses tanpa login Google', () => {
    const m = JSON.parse(baca(r.gas, 'appsscript.json'));
    assert.deepEqual(m.webapp, { executeAs: 'USER_DEPLOYING', access: 'ANYONE_ANONYMOUS' });
    assert.equal(m.timeZone, 'Asia/Jakarta');
  });

  test('folder situs tidak memuat kode server, dan semua rujukan index.html tersedia', () => {
    const berkas = semua(r.situs).map((f) => path.relative(r.situs, f));
    assert.ok(berkas.includes('.nojekyll'));
    // Satu-satunya .md yang ikut adalah lisensi pustaka pihak ketiga.
    assert.deepEqual(berkas.filter((f) => /\.(gs|md|json|env)$/.test(f) && !f.endsWith('.LICENSE.md')), []);
    const html = baca(r.situs, 'index.html');
    for (const [, alamat] of html.matchAll(/(?:src|href)="((?!https:)[^"#]+)"/g)) {
      assert.ok(fs.existsSync(path.join(r.situs, alamat.split('?')[0])), alamat);
    }
    for (const f of berkas.filter((x) => x.endsWith('.js') && !x.startsWith(path.join('js', 'vendor')))) {
      const isi = baca(r.situs, f);
      assert.ok(!/api\.fonnte\.com|PropertiesService|SpreadsheetApp/.test(isi), f);
    }
  });

  test('config.js yang dikirim masih kosong', () => {
    const ctx = { window: {} };
    vm.runInNewContext(baca(r.situs, 'js', 'config.js'), ctx);
    assert.deepEqual({ ...ctx.window.APP_CONFIG.API }, { putra: '', putri: '', supreme: '' });
  });
});
