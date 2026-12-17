/* Admin: daftar akun, reset password, dan aktif/nonaktif. */
(function () {
  'use strict';
  const App = window.App;
  const { html, ui } = App;
  const { daftarBerhalaman, isianCari, tunda, kartuAkun } = App.adminUmum;

  const waktu = (t) => (t ? App.tanggal(t) + ', ' + String(t).slice(11, 16).replace(':', '.') : 'Belum pernah');

  App.adminAkun = (el) => {
    let data = null;
    let generasi = 0;
    const saring = { q: '', status: '', hal: 1 };
    const terpilih = new Set();
    const bolehPilih = (a) => !a.diriSendiri && a.status === 'Aktif';
    let tersaring = [];

    App.pasang(el, html`${ui.judul('Akun')}
      <div class="grid grid-cols-1 gap-3">
        <div class="bilah-alat">
          ${isianCari('', 'Cari nama atau username')}
          <select class="isian" data-status aria-label="Status akun">
            <option value="">Semua status</option><option>Aktif</option><option>Nonaktif</option>
          </select>
        </div>
        <div class="bilah-massal" data-massal hidden>
          <label class="centang-baris gap-2 pr-2"><input type="checkbox" data-pilih-semua><span class="text-sm font-semibold" data-hitung></span></label>
          <div class="grid w-full grid-cols-1 gap-2 min-[26rem]:grid-cols-2 sm:flex sm:w-auto">
            <button type="button" class="tombol tombol-garis tombol-kecil" data-kirim-info>${ui.ikon('send', 'size-4')}<span>Kirim Info Akun</span></button>
            <button type="button" class="tombol tombol-garis tombol-kecil" data-cetak-kartu>${ui.ikon('printer', 'size-4')}<span>Cetak Kartu Akun</span></button>
          </div>
        </div>
        <div data-isi>${ui.memuat(4)}</div>
      </div>`);
    const isi = el.querySelector('[data-isi]');
    const massal = el.querySelector('[data-massal]');
    const semuaKotak = massal.querySelector('[data-pilih-semua]');

    /** Pilihan hanya berisi akun yang tampil menurut pencarian dan filter, agar tidak ada yang terpilih diam-diam. */
    function gambarMassal() {
      const bisa = tersaring.filter(bolehPilih);
      const sah = new Set(bisa.map((a) => a.id));
      terpilih.forEach((id) => { if (!sah.has(id)) terpilih.delete(id); });
      massal.hidden = !data;
      semuaKotak.checked = bisa.length > 0 && terpilih.size === bisa.length;
      semuaKotak.indeterminate = terpilih.size > 0 && terpilih.size < bisa.length;
      semuaKotak.disabled = !bisa.length;
      massal.querySelector('[data-hitung]').textContent = terpilih.size ? terpilih.size + ' akun dipilih' : 'Pilih semua (' + bisa.length + ')';
      massal.querySelectorAll('button').forEach((b) => { b.disabled = !terpilih.size; });
      isi.querySelectorAll('[data-pilih]').forEach((k) => { k.checked = terpilih.has(k.dataset.pilih); });
    }

    const status = (a) => html`<div class="grid justify-items-start gap-1">
      ${ui.badge(a.status, a.status === 'Aktif' ? 'hijau' : 'abu')}
      ${a.alasan ? html`<span class="text-xs text-teks-2">${a.alasan}</span>` : ''}
      ${a.terkunciMenit ? ui.badge('Terkunci ' + a.terkunciMenit + ' menit', 'kuning', 'lock') : ''}
    </div>`;

    const aksi = (a) => (a.diriSendiri ? ui.badge('Akun Anda', 'ungu') : html`
      <button type="button" class="tombol tombol-garis tombol-kecil" data-reset="${a.id}">${ui.ikon('key-round', 'size-4')}<span>Reset Password</span></button>
      <button type="button" class="tombol tombol-polos tombol-kecil" data-ubah-status="${a.id}">${ui.ikon(a.dinonaktifkan ? 'circle-check' : 'ban', 'size-4')}<span>${a.dinonaktifkan ? 'Aktifkan' : 'Nonaktifkan'}</span></button>`);

    function gambar() {
      if (!data) return;
      const q = saring.q.trim().toLowerCase();
      const cocok = data.filter((a) => (!saring.status || a.status === saring.status)
        && (!q || (a.nama + ' ' + a.username).toLowerCase().includes(q)));
      tersaring = cocok;
      gambarMassal();
      if (!cocok.length) {
        App.pasang(isi, ui.kosong({ ikon: 'search', judul: 'Tidak ada yang cocok', teks: 'Ubah kata pencarian atau filter.' }));
        return;
      }
      App.pasang(isi, daftarBerhalaman({
        label: 'Daftar akun', semua: cocok, halaman: saring.hal, aksi,
        pilih: { terpilih, boleh: bolehPilih, nama: (a) => a.nama || a.username },
        kolom: [
          { judul: 'Nama', utama: true, isi: (a) => ui.identitas({ nama: a.nama || a.username, sub: a.username, fotoId: a.fotoId }) },
          { judul: 'Peran', isi: (a) => html`<div class="flex flex-wrap gap-1">${a.peran.map((p) => ui.badge(App.NAMA_PERAN[p] || p, 'ungu'))}</div>` },
          { judul: 'Status', isi: status },
          { judul: 'Wajib ganti', isi: (a) => (a.wajibGanti ? ui.badge('Ya', 'kuning') : 'Tidak') },
          { judul: 'Login terakhir', isi: (a) => waktu(a.loginTerakhir) }
        ]
      }));
    }

    function muat(paksa) {
      const g = generasi;
      App.api.segar('akunDaftar', 'akunDaftar', {}, (d) => { if (g === generasi) { data = d; gambar(); } }, {
        paksa, gagal: (r) => { if (!data) App.pasang(isi, ui.galat({ teks: r.message })); }
      });
    }

    const ubahLokal = (id, perubahan) => {
      generasi++;
      data = data.map((a) => (a.id === id ? { ...a, ...perubahan } : a));
      App.api.setLokal('akunDaftar', data);
      gambar();
    };

    const reset = (a) => ui.konfirmasi({
      judul: 'Reset password ' + a.nama + '?',
      teks: 'Password lama tidak berlaku lagi dan akun ini keluar dari semua perangkat.',
      ya: 'Reset Password',
      lanjut: () => {
        // Percobaan ulang memakai nomor yang sama, sehingga password yang tampil adalah yang berlaku.
        const reqId = App.api.idUnik();
        const kirim = async () => {
          const d = ui.dialog({ judul: 'Membuat password sementara', tahan: true, isi: ui.memuat(1) });
          const r = await App.api.tulis('akunReset', { id: a.id }, { reqId });
          if (!App.sesi.ambil()) return;
          if (r.success) {
            ubahLokal(a.id, { wajibGanti: true, terkunciMenit: 0 });
            kartuAkun(r.data);
            muat(true);
            return;
          }
          if (!d.isConnected) { ui.toast(r.message, 'gagal'); return; }
          const g = ui.dialog({
            judul: 'Reset belum berhasil', tahan: true,
            isi: html`${ui.peringatan('merah', r.message)}
              <div class="grid grid-cols-2 gap-3">
                ${ui.tombol({ label: 'Tutup', varian: 'garis', aksi: 'tutup-dialog' })}
                <button type="button" class="tombol tombol-utama" data-coba>${ui.ikon('refresh-cw')}<span>Coba Lagi</span></button>
              </div>`
          });
          g.querySelector('[data-coba]').addEventListener('click', kirim);
        };
        kirim();
      }
    });

    // Perubahan tampil seketika; dikembalikan bila server menolak.
    const kirimStatus = async (a, aktifkan) => {
      const lama = { dinonaktifkan: a.dinonaktifkan, status: a.status, alasan: a.alasan };
      ubahLokal(a.id, aktifkan
        ? { dinonaktifkan: false, status: 'Aktif', alasan: '' }
        : { dinonaktifkan: true, status: 'Nonaktif', alasan: 'Dinonaktifkan Admin' });
      const r = await App.api.tulis('akunStatus', { id: a.id, status: aktifkan ? 'Aktif' : 'Nonaktif' });
      if (!App.sesi.ambil()) return;
      if (r.success) ui.toast(aktifkan ? 'Akun diaktifkan.' : 'Akun dinonaktifkan.');
      else {
        ubahLokal(a.id, lama);
        ui.toast(r.message, 'gagal');
      }
      muat(true);
    };

    el.addEventListener('change', (e) => {
      const k = e.target;
      if (k.matches('[data-pilih-semua]')) {
        terpilih.clear();
        if (k.checked) tersaring.filter(bolehPilih).forEach((a) => terpilih.add(a.id));
        gambarMassal();
      } else if (k.matches('[data-pilih]')) {
        if (k.checked) terpilih.add(k.dataset.pilih);
        else terpilih.delete(k.dataset.pilih);
        gambarMassal();
      }
    });

    el.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t || t.disabled) return;
      if (t.dataset.halamanKe) { saring.hal = Number(t.dataset.halamanKe); gambar(); return; }
      if (t.hasAttribute('data-kirim-info')) return App.adminMassal.kirimInfo([...terpilih], selesaiMassal);
      if (t.hasAttribute('data-cetak-kartu')) {
        return App.adminMassal.cetakKartu([...terpilih], (ids) => {
          ids.forEach((id) => { data = data.map((a) => (a.id === id ? { ...a, wajibGanti: true, terkunciMenit: 0 } : a)); });
          generasi++;
          App.api.setLokal('akunDaftar', data);
          selesaiMassal();
          muat(true);
        });
      }
      const a = data && data.find((x) => x.id === (t.dataset.reset || t.dataset.ubahStatus));
      if (!a) return;
      if (t.dataset.reset) return reset(a);
      if (a.dinonaktifkan) return kirimStatus(a, true);
      ui.konfirmasi({
        judul: 'Nonaktifkan akun ' + a.nama + '?', teks: 'Pemilik akun langsung keluar dan tidak bisa masuk.',
        ya: 'Nonaktifkan', bahaya: true, lanjut: () => kirimStatus(a, false)
      });
    });
    function selesaiMassal() {
      terpilih.clear();
      gambar();
    }

    const cari = tunda(() => { saring.hal = 1; gambar(); });
    el.querySelector('[data-cari]').addEventListener('input', (e) => { saring.q = e.target.value; cari(); });
    el.querySelector('[data-status]').addEventListener('change', (e) => { saring.status = e.target.value; saring.hal = 1; gambar(); });

    return { tampil() { muat(false); } };
  };
})();
