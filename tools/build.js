'use strict';
/**
 * Membangun berkas siap pakai di folder frontend/:
 *  1. js/icons.js  : hanya ikon Lucide yang dipakai
 *  2. css/app.css  : Tailwind dari src/app.css, diperkecil
 *  3. index.html   : penanda versi ?v= agar perangkat tidak memakai berkas lama
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { AKAR, folderModul, muat } = require('./lib/resolve');

const FRONT = path.join(AKAR, 'frontend');
const baca = (p) => fs.readFileSync(p, 'utf8');
const semuaBerkas = (dir) => fs.readdirSync(dir, { withFileTypes: true })
  .flatMap((d) => (d.isDirectory() ? semuaBerkas(path.join(dir, d.name)) : [path.join(dir, d.name)]));

const sumberJs = () => semuaBerkas(path.join(FRONT, 'js')).filter((f) => f.endsWith('.js') && !f.endsWith('icons.js') && !f.includes(path.sep + 'vendor' + path.sep));
const sumberTampilan = () => [path.join(FRONT, 'index.html'), ...sumberJs(),
  ...[path.join(AKAR, 'tests', 'komponen.js')].filter((f) => fs.existsSync(f))];

function bangunIkon() {
  const teks = baca(path.join(folderModul('react-icons'), 'lu', 'index.js'));
  const tersedia = new Map();
  const pola = /function (Lu\w+)\s*\(props\)\s*\{\s*return GenIcon\((\{.*?\})\)\(props\)/gs;
  let m;
  while ((m = pola.exec(teks))) {
    const nama = m[1].slice(2).replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
      .replace(/([a-zA-Z])(\d)/g, '$1-$2').toLowerCase();
    tersedia.set(nama, JSON.parse(m[2]));
  }
  if (tersedia.size < 500) throw new Error('Format paket ikon tidak dikenali.');

  const dipakai = new Set();
  const wajib = new Set();
  for (const f of sumberTampilan()) {
    const isi = baca(f);
    for (const x of isi.matchAll(/(?:ikon\(|ikon:\s*)'([a-z0-9-]+)'/g)) wajib.add(x[1]);
    for (const x of isi.matchAll(/'([a-z][a-z0-9-]*)'/g)) if (tersedia.has(x[1])) dipakai.add(x[1]);
  }
  const hilang = [...wajib].filter((n) => !tersedia.has(n));
  if (hilang.length) throw new Error('Ikon tidak ada di Lucide: ' + hilang.join(', '));
  wajib.forEach((n) => dipakai.add(n));

  const escAtr = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const kebab = (k) => k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
  const jadiSvg = (simpul) => (simpul || []).map((s) =>
    '<' + s.tag + Object.entries(s.attr || {}).map(([k, v]) => ' ' + kebab(k) + '="' + escAtr(v) + '"').join('') +
    (s.child && s.child.length ? '>' + jadiSvg(s.child) + '</' + s.tag + '>' : '/>')).join('');

  const peta = Object.fromEntries([...dipakai].sort().map((n) => [n, jadiSvg(tersedia.get(n).child)]));
  fs.writeFileSync(path.join(FRONT, 'js', 'icons.js'),
    '/* Dibuat otomatis oleh tools/build.js dari ikon Lucide (lisensi ISC). Jangan diedit. */\n' +
    'window.IKON = Object.freeze(' + JSON.stringify(peta) + ');\n');
  return Object.keys(peta).length;
}

/** Ubah color-mix berwarna tetap menjadi hex transparan, agar HP lama tetap menampilkannya. */
function warnaLama(css) {
  return css.replace(/color-mix\(in srgb,#([0-9a-f]{3}|[0-9a-f]{6}) ([\d.]+)%,transparent\)/g, (_, hex, persen) => {
    const penuh = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
    return '#' + penuh + Math.round(Number(persen) * 2.55).toString(16).padStart(2, '0');
  });
}

async function bangunCss() {
  const tw = require(path.join(folderModul('tailwindcss'), 'dist', 'lib.js'));
  const dirTw = folderModul('tailwindcss');
  const kompiler = await tw.compile(baca(path.join(AKAR, 'src', 'app.css')), {
    base: path.join(AKAR, 'src'),
    loadStylesheet: async (id, base) => {
      if (id !== 'tailwindcss') throw new Error('Impor tidak dikenal: ' + id);
      return { path: path.join(dirTw, 'index.css'), base: dirTw, content: baca(path.join(dirTw, 'index.css')) };
    }
  });
  const kandidat = new Set();
  for (const f of sumberTampilan()) {
    for (const kata of baca(f).split(/[\s"'`<>{}]+/)) {
      if (!kata || kata.length > 80) continue;
      kandidat.add(kata);
      kandidat.add(kata.replace(/^[^!\-\[a-z0-9]+|[,;:.)=?]+$/g, ''));
    }
  }
  const mentah = kompiler.build([...kandidat]);
  const esbuild = muat('esbuild');
  const hasil = await esbuild.transform(mentah, { loader: 'css', minify: true, target: ['chrome99', 'safari15.4', 'firefox97'] });
  fs.mkdirSync(path.join(FRONT, 'css'), { recursive: true });
  const css = warnaLama(hasil.code);
  fs.writeFileSync(path.join(FRONT, 'css', 'app.css'), css);
  return css.length;
}

function capVersi() {
  const berkas = [path.join(FRONT, 'css', 'app.css'), ...semuaBerkas(path.join(FRONT, 'js'))].sort();
  const sidik = crypto.createHash('sha256');
  berkas.forEach((f) => sidik.update(baca(f)));
  const versi = sidik.digest('hex').slice(0, 10);
  const html = path.join(FRONT, 'index.html');
  fs.writeFileSync(html, baca(html).replace(/\?v=[a-z0-9]+/g, '?v=' + versi));
  return versi;
}

async function bangun() {
  const ikon = bangunIkon();
  const css = await bangunCss();
  const versi = capVersi();
  return { ikon, css, versi };
}

if (require.main === module) {
  bangun().then((r) => console.log(`Selesai: ${r.ikon} ikon, CSS ${(r.css / 1024).toFixed(1)} KB, versi ${r.versi}`))
    .catch((e) => { console.error(e.message); process.exit(1); });
}
module.exports = { bangun };
