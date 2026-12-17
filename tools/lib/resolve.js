'use strict';
/** Cari modul di node_modules proyek dulu, lalu di NODE_TOOLS (bila diisi). */
const path = require('node:path');
const fs = require('node:fs');

const AKAR = path.resolve(__dirname, '..', '..');
const KANDIDAT = [path.join(AKAR, 'node_modules'), process.env.NODE_TOOLS, '/opt/npm-tools/node_modules'].filter(Boolean);

function folderModul(nama) {
  for (const k of KANDIDAT) {
    const p = path.join(k, nama);
    if (fs.existsSync(path.join(p, 'package.json'))) return p;
  }
  throw new Error('Modul "' + nama + '" tidak ditemukan. Jalankan: npm install');
}
module.exports = { AKAR, folderModul, muat: (nama) => require(folderModul(nama)) };
