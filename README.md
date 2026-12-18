# Nihongo-bywise — struktur file

Hasil pemecahan dari satu file `index.html` menjadi beberapa file,
ditambah service worker supaya bisa dipakai offline.

```
nihongo-bywise/
├── index.html              <- struktur halaman saja
├── manifest.json           <- manifest PWA (sebelumnya dibuat dinamis via Blob)
├── sw.js                   <- service worker (offline)
├── css/
│   └── style.css           <- semua styling
├── js/
│   ├── app.js              <- logika aplikasi (render, quiz, SRS, auth, tema)
│   ├── data.js             <- data belajar: kana, kanji, grammar, kosakata, angka, percakapan
│   └── firebase-config.js  <- konfigurasi Firebase
└── assets/
    ├── favicon-32.png
    ├── apple-touch-icon-180.png
    ├── logo-96.png
    ├── icon-192.png
    └── icon-512.png
```

## Cara menjalankan di komputer sendiri

Karena `app.js` memakai ES module (`import`), halaman perlu dibuka lewat
server lokal — membuka `index.html` langsung dengan klik dua kali (file://)
akan diblokir browser.

1. Buka terminal di folder `nihongo-bywise`.
2. Jalankan: `python3 -m http.server 8000`
3. Buka browser ke `http://localhost:8000`
4. Untuk berhenti, tekan `Ctrl+C` di terminal.

## Cara deploy (GitHub Pages)

1. Upload **seluruh isi** folder ini ke repo (termasuk folder `css/`, `js/`, `assets/`).
2. Pastikan `index.html` berada di root repo.
3. Aktifkan GitHub Pages seperti biasa; tidak ada langkah build tambahan.

## Offline

Setelah dibuka sekali dalam keadaan online, aplikasi tersimpan di cache
browser (service worker `sw.js`) dan bisa dibuka serta dipakai belajar
tanpa internet: materi, quiz, dan progres lokal tetap jalan.

Yang tetap butuh internet: login dan sinkronisasi cloud Firebase.
Progres yang dibuat saat offline tersimpan di perangkat dan otomatis
terkirim ke cloud begitu online lagi — data lokal tidak akan tertimpa
data cloud yang lebih lama.

Kalau ada versi baru, aplikasi menampilkan tombol
"Versi baru tersedia — ketuk untuk muat ulang" di bagian bawah layar.

## Catatan

- Mau mengubah materi belajar? Edit `js/data.js`.
- Mau mengubah tampilan? Edit `css/style.css`.
- Mau mengubah perilaku/fitur? Edit `js/app.js`.
- Mau memaksa cache offline lama dibuang? Naikkan versi `CACHE_NAME` di `sw.js`.
- `firebase-config.js` berisi konfigurasi client Firebase yang sama seperti
  sebelumnya di dalam HTML — konfigurasi ini memang terkirim ke browser.
