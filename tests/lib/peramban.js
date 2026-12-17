'use strict';
/** Pembantu uji browser: simulator, Chrome, login, menu, dan pemeriksaan tampilan. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { muat } = require('../../tools/lib/resolve');
const { mulai } = require('../../tools/sim/server');
const { bangun } = require('../../tools/build');
const { buatServer, dataContoh } = require('./bantu');

const { chromium } = muat('playwright');
const HASIL = path.join(__dirname, '..', '..', '.hasil-uji');
const LAYAR = { hp: { width: 360, height: 800 }, desktop: { width: 1366, height: 768 } };
const SANDI = 'rahasia123';
const SANDI_ADMIN = 'admin-rahasia';

/** Satu simulator dan satu Chrome untuk satu berkas uji. */
async function siapkan() {
  await bangun();
  fs.mkdirSync(HASIL, { recursive: true });
  const sim = await mulai(0);
  const chrome = process.env.CHROME_PATH || '/usr/bin/google-chrome';
  const browser = await chromium.launch(fs.existsSync(chrome) ? { executablePath: chrome } : {});
  const terbuka = new Set();

  /** Server Unit Putra yang baru berisi data contoh; akun yang diminta sudah diaktifkan. */
  const dataBaru = (aktif = []) => {
    const s = buatServer('Putra', { jaringan: sim.jaringan });
    const d = dataContoh(s);
    sim.unit.putra = s;
    sim.hubungkan();
    d.admin = { username: 'admin', password: SANDI_ADMIN };
    for (const k of aktif) {
      s.aktifkan(d[k], SANDI);
      d[k] = { ...d[k], password: SANDI };
    }
    return { s, d };
  };

  /** Server Supreme yang baru berisi satu akun Mudir dan satu akun Taklim yang sudah aktif. */
  const supremeBaru = () => {
    const s = buatServer('Supreme', { jaringan: sim.jaringan });
    sim.unit.supreme = s;
    sim.hubungkan();
    const aktif = (akun) => { s.aktifkan(akun, SANDI); return { ...akun, password: SANDI }; };
    return { s, mudir: aktif(s.akunLangsung(['mudir'], 'Haji Mudir Utama')), taklim: aktif(s.akunLangsung(['ustadz_taklim'], 'Ust. Luqman Hakim')) };
  };

  /** Server Unit Putri yang baru, bisa diisi lewat pembungkus uji (santri, admin, dan seterusnya). */
  const putriBaru = () => {
    const s = buatServer('Putri', { jaringan: sim.jaringan });
    sim.unit.putri = s;
    sim.hubungkan();
    return s;
  };

  async function buka(layar = 'hp', jalur = '/#/masuk') {
    const konteks = await browser.newContext({ viewport: LAYAR[layar], hasTouch: layar === 'hp', isMobile: layar === 'hp', locale: 'id-ID' });
    terbuka.add(konteks);
    // Huruf dari Google tidak diunduh saat uji.
    await konteks.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    const hal = await konteks.newPage();
    hal.setDefaultTimeout(12000);
    const masalah = [];
    hal.on('console', (m) => { if (['error', 'warning'].includes(m.type())) masalah.push(m.text()); });
    hal.on('pageerror', (e) => masalah.push(e.message));
    await hal.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => console.error('CSP ' + e.violatedDirective + ' ' + e.blockedURI)));
    await hal.goto(sim.url + jalur);
    return { hal, konteks, masalah, tutup: () => { terbuka.delete(konteks); return konteks.close(); } };
  }

  const selesai = async () => {
    await Promise.all([...terbuka].map((k) => k.close()));
    await browser.close();
    await sim.tutup();
  };
  return { sim, buka, dataBaru, supremeBaru, putriBaru, selesai };
}

/** Isi formulir masuk lalu tekan Masuk (hasilnya diperiksa pemanggil). */
async function isiMasuk(hal, akun, unit = 'Putra') {
  await hal.getByRole('heading', { name: 'Masuk ke Portal' }).waitFor();
  await hal.getByText('Unit ' + unit, { exact: true }).click();
  await hal.locator('#username').fill(akun.username);
  await hal.locator('#password').fill(akun.password);
  await hal.getByRole('button', { name: 'Masuk', exact: true }).click();
}

/** Masuk dengan akun yang sudah aktif sampai layar pertamanya tampil. */
async function masuk(hal, akun, unit) {
  await isiMasuk(hal, akun, unit);
  await hal.locator('#form-masuk').waitFor({ state: 'detached' });
  await hal.locator('h1:visible').first().waitFor();
  await tenang(hal);
}

/** Tunggu sampai tidak ada kerangka muat yang terlihat. */
const tenang = (hal) => hal.waitForFunction(() => ![...document.querySelectorAll('.rangka')].some((e) => e.checkVisibility()));

const pergi = async (hal, alamat) => {
  await hal.evaluate((a) => { location.hash = a; }, alamat);
  await hal.waitForFunction((a) => location.hash === a, alamat);
  await hal.locator('h1:visible').first().waitFor();
  await tenang(hal);
};

const tunggu = async (hal, portal, menu) => {
  await hal.waitForFunction(([p, m]) => location.hash === '#/' + p + '/' + m &&
    document.querySelector('.halaman:not([hidden])')?.dataset.halaman === m && !!document.querySelector('.halaman:not([hidden]) h1'), [portal, menu]);
  await tenang(hal);
};

/** Klik menu seperti pengguna: sidebar, navigasi bawah, lembar Lainnya, atau laci Admin. */
async function pilihMenu(hal, layar, portal, id) {
  const tautan = `a[href="#/${portal}/${id}"]`;
  if (layar === 'desktop') await hal.locator('aside ' + tautan).click();
  else if (portal === 'admin') {
    await hal.getByRole('button', { name: 'Buka menu' }).click();
    await hal.locator('dialog ' + tautan).click();
  } else if (await hal.locator('.nav-bawah ' + tautan).count()) await hal.locator('.nav-bawah ' + tautan).click();
  else {
    await hal.locator('[data-aksi="menu-lainnya"]').click();
    await hal.locator('dialog ' + tautan).click();
  }
  await tunggu(hal, portal, id);
}

/** Aturan tampilan yang berlaku di semua halaman. */
async function periksaTampilan(hal, nama) {
  const temuan = await hal.evaluate(() => {
    const salah = [];
    const lebar = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > lebar) salah.push('geser ke samping: ' + document.documentElement.scrollWidth + ' > ' + lebar);
    const tampak = (el) => el.checkVisibility() && el.getBoundingClientRect().width > 1;
    for (const el of document.querySelectorAll('a[href], button, input:not(.sr-only), select, textarea, .pilih-unit span, label.keping, label.tombol')) {
      if (!tampak(el) || el.classList.contains('lewati')) continue;
      // Kotak centang di daftar: sasaran sentuhnya label pembungkus.
      const r = (el.closest('.centang-baris') || el).getBoundingClientRect();
      const label = (el.getAttribute('aria-label') || el.labels?.[0]?.textContent || el.textContent || '').trim();
      if (!label) salah.push('tanpa nama: ' + el.outerHTML.slice(0, 120));
      if (r.height < 43.5 || r.width < 43.5) salah.push('sasaran sentuh ' + Math.round(r.width) + 'x' + Math.round(r.height) + ': ' + label);
      // Deretan tab boleh digeser sendiri tanpa menggeser halaman.
      if (!el.closest('.tab-bar') && (r.right > lebar + 0.5 || r.left < -0.5)) salah.push('keluar layar: ' + label);
      // Teks tombol tidak boleh terjepit menjadi susunan huruf ke bawah.
      if (el.matches('.tombol, .tab') && r.height > 90) salah.push('tombol terjepit ' + Math.round(r.width) + 'x' + Math.round(r.height) + ': ' + label);
    }
    // Atribut yang ikut ter-escape di templat berakhir dengan nilai berkutip, misalnya aria-current='"step"'.
    for (const el of document.querySelectorAll('body *')) {
      for (const a of el.attributes) {
        if (/^".*"$/.test(a.value) && /^(aria-|data-|capture$)/.test(a.name)) salah.push('atribut rusak ' + a.name + '=' + a.value);
      }
    }
    const h1 = [...document.querySelectorAll('h1')].filter(tampak);
    if (h1.length !== 1) salah.push('jumlah judul utama: ' + h1.length);
    return salah;
  });
  assert.deepEqual(temuan, [], nama);
}

/** Isi sebuah wadah tidak boleh melebar melewati wadahnya atau layar. */
async function periksaMuat(hal, pemilih, nama) {
  const salah = await hal.locator(pemilih).first().evaluate((w) => {
    const b = w.getBoundingClientRect();
    const hasil = [];
    if (b.left < -0.5 || b.right > document.documentElement.clientWidth + 0.5) hasil.push('wadah keluar layar');
    if (w.scrollWidth > w.clientWidth + 1) hasil.push('isi melebar ' + w.scrollWidth + ' > ' + w.clientWidth);
    return hasil;
  });
  assert.deepEqual(salah, [], nama);
}

/** Potret satu halaman penuh diambil dari atas dan tanpa toast, agar bilah tempel tidak menimpa isi. */
const potret = async (hal, nama, penuh = false) => {
  if (penuh) await hal.evaluate(() => window.scrollTo(0, 0));
  await hal.screenshot({ animations: 'disabled', path: `${HASIL}/${nama}.png`, fullPage: penuh, style: penuh ? '.wadah-toast { visibility: hidden }' : '' });
};

/** Gambar PNG sungguhan yang dibuat di browser, untuk diunggah lewat pemilih berkas. */
async function gambarContoh(hal, lebar = 900, tinggi = 1100) {
  const b64 = await hal.evaluate(([w, h]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    for (let i = 0; i < 40; i++) { g.fillStyle = `hsl(${i * 9},60%,60%)`; g.fillRect(0, i * h / 40, w, h / 40 + 1); }
    g.fillStyle = '#333'; g.beginPath(); g.arc(w / 2, h * 0.42, w / 4, 0, 7); g.fill();
    return c.toDataURL('image/png').split(',')[1];
  }, [lebar, tinggi]);
  return { name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') };
}

/** Galat console yang muncul sendiri saat koneksi sengaja diputus. */
const tanpaJaringan = (masalah) => masalah.filter((m) => !/Failed to load resource|ERR_/.test(m));

module.exports = {
  siapkan, isiMasuk, masuk, tenang, pergi, tunggu, pilihMenu, periksaTampilan, periksaMuat, potret, gambarContoh, tanpaJaringan,
  LAYAR, HASIL, SANDI, SANDI_ADMIN
};
