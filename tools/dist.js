'use strict';
/**
 * Menyiapkan berkas siap pasang di folder dist/:
 *   dist/1-apps-script/   Kode.gs (semua backend/*.gs digabung) dan appsscript.json
 *   dist/2-situs-github/  isi frontend/ untuk repositori GitHub Pages
 * Backend tidak ikut ke folder situs, sehingga tidak masuk repositori publik.
 */
const fs = require('node:fs');
const path = require('node:path');

const AKAR = path.resolve(__dirname, '..');
const DIR_BACKEND = path.join(AKAR, 'backend');

/** Urutan gabungan yang sama dipakai simulator dan uji, sehingga yang diuji sama dengan yang dipasang. */
function gabungBackend() {
  return fs.readdirSync(DIR_BACKEND).filter((f) => f.endsWith('.gs')).sort()
    .map((f) => '// ===== ' + f + ' =====\n' + fs.readFileSync(path.join(DIR_BACKEND, f), 'utf8').trimEnd() + '\n')
    .join('\n;\n');
}

async function siapkan() {
  await require('./build').bangun();
  const dist = path.join(AKAR, 'dist');
  const gas = path.join(dist, '1-apps-script');
  const situs = path.join(dist, '2-situs-github');
  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(gas, { recursive: true });
  fs.writeFileSync(path.join(gas, 'Kode.gs'),
    '// SuperApp LPTQ Mutiara Shirotol Mustaqim. Dibuat otomatis dari folder backend/.\n' +
    '// Tempel seluruh isi berkas ini ke Code.gs. Isinya sama untuk Unit Putra dan Unit Putri.\n\n' + gabungBackend());
  fs.copyFileSync(path.join(DIR_BACKEND, 'appsscript.json'), path.join(gas, 'appsscript.json'));
  fs.cpSync(path.join(AKAR, 'frontend'), situs, { recursive: true });
  // Tanpa Jekyll, GitHub Pages menayangkan berkas apa adanya.
  fs.writeFileSync(path.join(situs, '.nojekyll'), '');
  return { dist, gas, situs };
}

if (require.main === module) {
  siapkan().then((r) => console.log('Berkas siap pasang ada di ' + path.relative(AKAR, r.dist) + '/'))
    .catch((e) => { console.error(e.message); process.exit(1); });
}
module.exports = { gabungBackend, siapkan };
