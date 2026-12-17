/* Semua komponen bersama, dengan data yang sengaja berbahaya atau sangat panjang. */
(function () {
  const App = window.App;
  const { html, ui } = App;
  const jahat = '<img src=x onerror="window.__xss=1">"\'`</span><script>window.__xss=1</script>';
  const panjang = 'Muhammad Abdurrahman Al-Hafizh Putra Kusumawardhana Tanpa Jeda Sangat Panjang Sekali';
  App.pasang(document.getElementById('app'), html`
    ${ui.judul('Galeri komponen')}
    <section class="kartu grid gap-3" data-uji="identitas">
      ${ui.identitas({ nama: jahat, sub: jahat, foto: 'javascript:window.__xss=1', ukuran: 32 })}
      ${ui.identitas({ nama: panjang, sub: panjang, ukuran: 44 })}
      ${ui.identitas({ nama: 'Ust. Contoh Nama', sub: 'Foto rusak', foto: 'data:image/png;base64,AAAA', ukuran: 72 })}
      ${ui.identitas({ nama: 'Tamu', sub: 'Pengunjung', jenis: 'tamu' })}
    </section>
    <section class="kartu flex flex-wrap gap-2" data-uji="badge">${ui.daftarStatus.map((s) => ui.badge(s))}</section>
    <section class="kartu grid gap-3">
      ${ui.isian({ id: 'a', label: 'Nama', nilai: jahat, bantuan: 'Teks bantuan' })}
      ${ui.isian({ id: 'b', label: 'Isian salah', galat: 'Wajib diisi.', wajib: true })}
      ${ui.isian({ id: 'c', label: 'Pilihan', tipe: 'select', opsi: [{ nilai: '1', label: jahat }] })}
      ${ui.isian({ id: 'd', label: 'Uraian', tipe: 'textarea', nilai: '</textarea><script>window.__xss=1</script>' })}
      ${ui.isian({ id: 'e', label: 'Password', tipe: 'password', nilai: 'rahasia' })}
    </section>
    <section class="grid gap-2 sm:grid-cols-4">
      ${['utama', 'garis', 'polos', 'bahaya'].map((v) => ui.tombol({ label: 'Tombol ' + v, varian: v }))}
    </section>
    ${ui.kosong({ judul: 'Belum ada data', teks: jahat })}
    ${ui.galat({ teks: 'Koneksi terputus.' })}
    ${ui.memuat(2)}
    ${ui.tombol({ label: 'Buka dialog', aksi: 'uji-dialog' })}
  `);
  App.aksi('uji-dialog', () => ui.konfirmasi({ judul: jahat, teks: jahat, ya: 'Lanjut', lanjut: () => ui.toast(jahat) }));
})();
