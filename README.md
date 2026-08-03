# SIMASET Sembalun — Sistem Informasi Aset Desa

Website inventaris aset untuk Pemerintah Desa Sembalun. Data awal diambil dari
`Data_Inventarisasi_Desa_Sembalun.xlsx` (149 aset).

## Struktur folder

```
simaset-sembalun/
├── index.html          ← halaman utama
├── css/style.css        ← semua styling
├── js/data.js            ← data awal aset (hasil import Excel)
├── js/app.js             ← logika dashboard, filter, chart, form
└── assets/logo.png        ← logo resmi Sembalun
```

## Cara menjalankan (lokal / VS Code)

1. Buka folder ini di VS Code.
2. Install extension **Live Server** (kalau belum ada).
3. Klik kanan `index.html` → **Open with Live Server**.
   (Jangan buka langsung lewat double-click file, karena beberapa browser
   membatasi fitur tertentu saat dibuka lewat `file://`.)
4. Butuh koneksi internet aktif — chart pakai Chart.js dari CDN (cdnjs).

Kata sandi admin default (demo): **sembalun2026** — ganti di `js/app.js`
baris `ADMIN_PASSWORD` sebelum dipakai beneran.

## Status data saat ini (PENTING dibaca)

Versi ini menyimpan aset baru (yang ditambah lewat form Admin) di
**localStorage** — artinya data tersimpan di browser tempat kamu
menambahkannya, tapi:
- Tidak otomatis muncul di browser/perangkat lain.
- Kalau localStorage browser dibersihkan, data baru hilang (data awal dari
  `data.js` aman, tidak hilang).

Ini cukup untuk demo ke pemerintah desa atau testing sendiri. Untuk dipakai
beneran oleh banyak orang (kades, admin, warga dari HP masing-masing), perlu
1 dari 2 opsi di bawah.

## Menuju produksi — pilih salah satu

### Opsi A — Google Sheets sebagai "Excel" (paling direkomendasikan)

Paling mirip alur kerja Excel yang sudah biasa dipakai, dan admin desa tidak
perlu belajar sistem baru:

1. Pindahkan isi `Data_Inventarisasi_Desa_Sembalun.xlsx` ke Google Sheets.
2. Buat **Google Apps Script** di Sheets itu (Extensions → Apps Script),
   tulis fungsi `doGet()` yang mengembalikan seluruh baris sebagai JSON, dan
   `doPost()` untuk menambah baris baru.
3. Deploy sebagai **Web App** (akses: siapa saja dengan link).
4. Di `js/app.js`, isi fungsi `loadFromRemoteSource()` untuk `fetch()` ke URL
   Web App itu, dan ubah `addAsset()` supaya juga `POST` ke URL yang sama.
5. Sekarang: admin desa edit langsung di Google Sheets (persis kayak Excel)
   ATAU pakai form di website — dua-duanya otomatis sinkron.

Aku bisa bantu tulis script Apps Script-nya kalau kamu mau lanjut opsi ini —
tinggal bilang aja di chat.

### Opsi B — Backend + database asli

Kalau butuh fitur lebih kompleks (login berlapis, riwayat perubahan, banyak
role), pakai backend sungguhan (mis. Node.js + SQLite/PostgreSQL), lalu form
di website `POST` ke backend itu. Lebih kuat tapi butuh hosting server
terpisah, bukan cuma hosting statis.

## Deploy ke domain sendiri

1. Push folder ini ke GitHub (repo baru).
2. Hubungkan repo ke **Vercel** atau **Netlify** (gratis, tinggal connect
   akun GitHub).
3. Di pengaturan domain Vercel/Netlify, tambahkan domain berbayar yang sudah
   kamu beli, ikuti instruksi DNS yang mereka kasih (biasanya cuma tambah
   CNAME/A record di provider domain kamu).
4. Selesai — website langsung online di domain sendiri, gratis hosting-nya,
   yang berbayar cuma domainnya.

## Fitur yang sudah ada

- Dashboard: scorecard total aset, total nilai, kondisi baik/kurang baik.
- Chart: kondisi (donut), kategori KIB (pie), perolehan per tahun (bar),
  cara perolehan vs nilai (bar horizontal).
- Filter: nama/kode, kategori KIB, tahun perolehan, cara perolehan, kondisi.
- Unduh data terfilter sebagai CSV.
- Mode Admin (password) untuk tambah & hapus aset.
- Mode Warga untuk lihat-lihat saja (read-only).

## Update terbaru

- **Daftar Aset** sekarang berupa kartu kategori (Tanah, Peralatan & Mesin, Gedung
  & Bangunan, Jalan/Irigasi/Jaringan, Aset Tetap Lainnya) — klik kartu untuk
  masuk ke tabel rincian kategori itu.
- Tabel aset (mode Admin) punya 2 ikon aksi:
  - ✏️ **Edit** — buka popup, field-nya mengikuti kolom Kartu Inventaris Barang
    (kode, nama, kategori, merk, cara perolehan, tahun, ukuran, satuan, jumlah,
    nilai, kondisi, keterangan).
  - 🗑 **Ajukan Penghapusan** — bukan hapus langsung, tapi diarahkan ke halaman
    **Pengajuan Hapus** untuk isi alasan (rusak berat/hilang/dijual/dll) +
    tanggal + catatan. Aset baru benar-benar terhapus setelah admin menekan
    **Setujui** di daftar pengajuan (kalau **Tolak**, aset tetap ada).
- Menu baru di sidebar: **Pengajuan Hapus**, dengan badge jumlah pengajuan
  yang masih menunggu persetujuan.

## Fitur baru: Peta Sebaran Aset

- Menu **Peta Sebaran** di sidebar — nampilin titik lokasi tiap aset yang sudah
  diberi koordinat, pakai **OpenStreetMap** (gratis, tanpa API key/billing,
  beda dari Google Maps).
- Titik hijau = kondisi Baik, titik merah = Kurang Baik. Klik titik buat lihat
  detail asetnya.
- Filter kategori (KIB) & kondisi tersedia di atas peta.
- Form **Tambah Aset** dan popup **Edit Aset** sekarang punya field Latitude &
  Longitude (opsional) — bisa diisi manual, atau klik tombol
  **Ambil dari Peta** untuk pilih titik langsung di peta interaktif kecil.
- 22 aset (tanah & bangunan) sudah diisi contoh koordinat di sekitar Sembalun
  supaya peta nggak kosong waktu demo — sisanya (127 aset) belum ada
  koordinat, tinggal diisi manual lewat Edit satu-satu.
- Sama seperti Chart.js, peta ini butuh koneksi internet aktif (loading
  Leaflet.js + gambar peta dari OpenStreetMap). Kalau kotak peta kosong
  dengan tulisan merah, itu tandanya internet/CDN bermasalah saat dibuka,
  bukan bug kode.

## Fitur baru: Login Admin (bukan lagi toggle Warga/Admin)

- Saat pertama dibuka, website tampil sebagai portal publik - warga bisa
  lihat Dashboard, Daftar Aset, dan Peta Sebaran tanpa perlu login apa-apa.
- Menu "Tambah Aset" dan "Pengajuan Hapus" tersembunyi dari tampilan publik,
  baru muncul di sidebar setelah admin login.
- Tombol Login Admin di kiri bawah sidebar membuka form Username + Password.
  Kalau salah, muncul pesan error di form itu sendiri.
- Setelah login berhasil, ada penanda jelas kalau sedang di mode Admin:
  garis aksen oranye di sisi sidebar, banner oranye di atas halaman, badge
  hijau "Mode Admin Aktif", dan tombol Logout.
- Kredensial default (demo): username admin, password sembalun2026 - ganti
  di js/app.js (ADMIN_USERNAME dan ADMIN_PASSWORD) sebelum dipakai beneran.
  Ini masih password sederhana yang bisa dilihat kalau orang buka source
  code - bukan sistem login production-grade.

## Fitur baru: Kode Barang 5 Segmen + Role Kepala Desa

### Kode Barang jadi 5 kotak
Form Tambah Aset dan popup Edit Aset sekarang punya 5 kotak kecil (2 digit
per kotak) untuk Kode Barang, bukan satu kotak teks panjang. Ketik 2 angka,
otomatis pindah ke kotak berikutnya. Contoh: isi 02, 05, 07, 06, 03 akan
tersimpan sebagai 02.05.07.06.03.

### Role kedua: Kepala Desa
Sekarang ada 2 jenis akun admin:

- Admin - username admin, password sembalun2026
  Bisa tambah aset, edit aset, dan mengajukan penghapusan aset.
  Tidak bisa menyetujui pengajuan penghapusannya sendiri.

- Kepala Desa - username kepaladesa, password sembalun2026kades
  Bisa semua yang bisa dilakukan Admin, ditambah kewenangan menyetujui
  atau menolak pengajuan penghapusan aset. Aset baru benar-benar terhapus
  setelah Kepala Desa menekan Setujui.

Keduanya login lewat tombol Login Admin yang sama - sistem otomatis
mendeteksi username/password mana yang cocok dan menyesuaikan hak aksesnya.
Mode Kepala Desa punya aksen warna emas (beda dari aksen oranye Admin biasa)
supaya gampang dibedakan siapa yang sedang login.

Ganti kedua pasang username/password ini di js/app.js (ADMIN_USERNAME,
ADMIN_PASSWORD, KADES_USERNAME, KADES_PASSWORD) sebelum dipakai beneran.

## Fitur baru: Foto latar belakang

Background halaman yang tadinya putih polos sekarang pakai foto Sembalun
(assets/bg-sembalun.jpg) dengan overlay krem transparan supaya teks dan
kartu tetap gampang dibaca. Untuk ganti fotonya, tinggal timpa file
assets/bg-sembalun.jpg dengan foto lain (nama file harus sama), atau ubah
path-nya di css/style.css bagian body { background-image: ... }.
