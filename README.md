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
│   ├── chapters.js         <- struktur jalur belajar N5: 8 bab, 87 pelajaran
│   ├── data.js             <- data belajar N5: kana, 117 kanji, 55 pola grammar, 828 kosakata, angka, kata bilangan, 12 percakapan, 6 bacaan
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

## Jalur belajar

Menu **Latihan** adalah menu utama: jalur belajar per bab ala aplikasi
kursus bahasa, dengan node pelajaran yang terbuka satu per satu.

Fokusnya khusus **JLPT N5** (tidak ada materi N4):

1. Bab 1 Hiragana — dasar, dakuten, kombinasi
2. Bab 2 Katakana — dasar, dakuten, kombinasi
3. Bab 3 Tata Bahasa — 55 pola kalimat N5 dalam 8 pelajaran
4. Bab 4 Kosakata N5 — 828 kata per tema dalam 35 pelajaran
5. Bab 5 Angka & Kata Bilangan — angka 1–100 dan counters
   (〜つ, 〜にん, 〜まい, 〜ほん, 〜ひき, dll)
6. Bab 6 Percakapan — 12 situasi sehari-hari
7. Bab 7 Membaca & Mendengarkan — 6 bacaan pendek dengan pertanyaan,
   plus latihan dengar kata dan kalimat
8. Bab 8 Kanji — pelatihan terakhir, 117 kanji dasar per tema

Di latihan bebas juga ada ulasan SRS, latihan campuran,
mendengarkan, dan mini test N5 (30 soal).

Ketuk node pelajaran untuk melihat materinya, lalu mulai kuis
(skor minimal 60% untuk menyelesaikan pelajaran dan membuka berikutnya).
Menu Belajar tetap ada sebagai pustaka materi yang bisa dibaca bebas.
Progres lama tetap dihitung: materi yang sudah 80% dikuasai dianggap
pelajarannya selesai.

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
- Tampilan menyesuaikan layar: HP satu kolom dengan navigasi bawah,
  tablet lebih lebar, PC (≥900px) memakai sidebar kiri dan konten
  multi-kolom. Kuis di PC bisa dijawab dengan tombol 1–4 dan Enter.
- Font teks Jepang memakai Zen Maru Gothic agar mudah dibaca pemula.
- Furigana (bacaan kana di atas kanji) tampil di bacaan dan percakapan,
  bisa disembunyikan lewat saklar di halaman tersebut atau di menu
  Progres. Datanya ada di `js/furigana.js`.
- Urutan goresan kana dan kanji: nyalakan "Mode urutan goresan" di
  halaman Hiragana/Katakana, atau ketuk tombol ✎ di daftar Kanji.
  Data goresan berasal dari KanjiVG (CC BY-SA 3.0) dan dimuat dari
  CDN saat pertama dibuka, lalu tersimpan di cache untuk offline.
- Target harian (5/10/15/30 menit) dilacak dari waktu belajar aktif,
  jumlah soal, dan sesi kuis; kartunya tampil di Latihan dan Beranda.
  Pengingat harian diatur di menu Progres — notifikasi tampil sekali
  sehari kalau target belum tercapai saat aplikasi dibuka/berjalan.
- Tes penempatan 26 soal dari semua bab (kartu di menu Latihan, bisa
  diulang dari Progres) untuk melewati bab yang sudah dikuasai.
- Pencarian tata bahasa, penanda "Sudah dibaca" di pustaka Belajar,
  bunyi saat jawaban benar (bisa dimatikan di Progres), dan animasi
  saat memilih jawaban pilihan ganda.
- Menu Latihan memakai konsep peta perjalanan Jepang: tiap bab adalah
  kota pemberhentian dari Naha (Okinawa) sampai Sapporo (Hokkaido),
  lengkap dengan peta rute dan pin posisi saat ini. Isi pelajaran,
  urutan, dan progres tidak berubah.
- Menu Latihan memakai konsep gerbang torii dengan warna logo
  Nihongo-bywise (gradien indigo-biru #2c29be → #5b54ff): tiap bab
  adalah gerbang, pelajaran selesai mendapat stempel. Menggantikan
  konsep peta perjalanan sebelumnya; isi tidak berubah.
- Desain keseluruhan memakai konsep kertas genkouyoushi (kertas kotak
  latihan menulis Jepang) dengan tinta indigo logo: latar grid kertas,
  strip 8 sel bab di menu Latihan, node pelajaran berbentuk sel grid
  bergaris bantu, dan bahasa visual yang sama di semua menu.
  Menggantikan konsep torii/peta sebelumnya; isi tidak berubah.
- Catatan desain: konsep peta perjalanan, torii, dan genkouyoushi
  pernah dicoba pada 2026-12-19 lalu dibatalkan atas keputusan pemilik;
  tampilan kembali ke desain awal tanpa konsep tematik.
- Design system minimal diterapkan 2026-12-19 (kerangka UI UX Pro Max,
  tanpa menginstal skill-nya): banner bab dan kartu lanjutkan jadi
  permukaan datar dengan aksen warna kecil, gradien dekoratif dihapus,
  satu skala radius dan bayangan, target sentuh >=48px, fokus keyboard
  terlihat. Isi dan perilaku tidak berubah.
- Mode urutan goresan kini menandai huruf/kanji sebagai hafal secara
  otomatis (bisa dibatalkan dari dalam modal) dan menyediakan latihan
  menjiplak goresan: gambar dengan sentuhan di HP atau mouse di PC di
  atas contoh samar, lengkap dengan hapus coretan dan sembunyikan
  contoh untuk berlatih dari ingatan.
