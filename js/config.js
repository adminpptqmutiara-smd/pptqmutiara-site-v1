/**
 * Satu-satunya berkas yang perlu diubah setelah backend di-deploy.
 * Isi alamat Web App (berakhiran /exec) untuk tiap server.
 * supreme: server Mudir dan Taklim gabungan putra dan putri.
 */
window.APP_CONFIG = Object.freeze({
  API: Object.freeze({
    putra:
      "https://script.google.com/macros/s/AKfycbwG7XYGeQFLIZd9nBUF-G3VXZmtgOZXOlw2pVTLXuZKPwOcdKdVK9iDRzHdDU_pQ3AttQ/exec",
    putri:
      "https://script.google.com/macros/s/AKfycbyEcnD2i8jy-ydVHTk4ZbAO5qvANvkLXgcGhQ3F59GLOcY4-drNZgh6s9vZNDpvD3LK2g/exec",
    supreme:
      "https://script.google.com/macros/s/AKfycbyzGqmM9tBo0m2ieGj9ruJ9L971V7-PCSyr5ziCX-fJ-030FgBt-JIr6pB4ozFbDpMNQg/exec",
  }),
});
