# WebGIS Fasilitas Kesehatan Pekanbaru

WebGIS untuk memetakan sebaran Rumah Sakit, Klinik, dan Apotek di Kota Pekanbaru beserta jaringan jalan dan Zona Kecamatan. Proyek ini dibuat dengan JavaScript (Vite + OpenLayers) dan terhubung ke database Supabase (PostgreSQL/PostGIS).

## Apa saja yang ada di web ini?

### 1. Halaman Peta (`#map`)
- **Ikon berbeda per kategori**: Rumah Sakit (merah), Klinik (biru), dan Apotek (hijau).
- **Filter & jumlah data**: setiap checkbox layer dan kategori langsung menampilkan jumlah data yang aktif. Bisa juga difilter per Kecamatan, rating minimal, jam layanan, atau dicari lewat kolom pencarian.
- **Kartu detail lokasi**: klik titik mana saja di peta untuk langsung zoom dan melihat rating bintang (`★`), kelas/tipe, alamat, telepon, penjelasan singkat, foto lokasi, serta tombol **Buka Google Maps** dan **Petunjuk Arah**.
- **Zona Kecamatan**: poligon area diberi warna otomatis sesuai skor layanannya (Tinggi, Sedang, Rendah) dan menampilkan rincian 5 parameter penilaian saat diklik.

### 2. Analisis Spasial (di sidebar Peta)
- **Clustering**: menggabungkan titik-titik yang berdekatan jadi satu lingkaran angka. Radius pengelompokan bisa diatur lewat slider.
- **Klasifikasi Zona Kecamatan**: menghitung skor wilayah (0–100) dari jumlah & keragaman faskes, ketersediaan RS 24 jam, rata-rata rating, kelengkapan layanan, dan akses jalan.
- **Rekomendasi Faskes**: klik tombol **Pilih Titik di Peta** (atau **Lokasi Saya**), lalu web akan mencarikan 5 fasilitas terdekat dengan skor gabungan terbaik (jarak, rating, kelengkapan layanan, dan jam buka).

### 3. Halaman Dashboard (`#dashboard`)
- Menampilkan ringkasan angka total faskes, rata-rata rating RS, grafik komposisi kategori, dan grafik sebaran per kecamatan.
- Klik salah satu batang kecamatan untuk langsung melompat ke wilayah tersebut di peta.
- Ada tabel peringkat RS/fasilitas rating tertinggi (dengan tombol **Peta** dan **Maps**) serta daftar kecamatan yang masih perlu penambahan fasilitas.

### 4. Halaman Kelola Data (`#manage`)
- Tambah, edit, cari, dan hapus data untuk tabel **Fasilitas**, **Jalan**, dan **Zona Kecamatan**.
- Bisa menggambar titik, garis, atau poligon langsung di peta sampingnya, lalu disimpan ke Supabase.

---

## Struktur File

| File / Folder | Isinya |
| --- | --- |
| `index.html` | Struktur halaman Beranda, Peta, Dashboard, Kelola Data, dan Tentang |
| `main.js` | Pengaturan peta OpenLayers, ambil data dari Supabase, filter, pencarian, dan kartu detail |
| `dashboard.js` | Pengolahan angka, grafik, tabel peringkat, dan rekomendasi wilayah di halaman Dashboard |
| `analysis.js` | Perhitungan klasifikasi Zona Kecamatan, ringkasan per wilayah, dan rekomendasi fasilitas terdekat |
| `icons.js` | Desain ikon pin Rumah Sakit/Klinik/Apotek, gaya klaster, dan pewarnaan zona |
| `management.js` | Logika tabel CRUD, form edit/tambah, gambar geometri di peta, dan upload foto |
| `style.css` | Tampilan halaman dan layout responsif untuk desktop maupun HP |
| `public/images/` | 37 foto fasilitas hasil survei lapangan |
| `supabase_migration.sql` | Script SQL untuk menambah kolom baru (`kecamatan`, `rating`, `alamat`, `deskripsi`, `link_gmaps`, dll.) |
| `.env.example` | Contoh file konfigurasi Supabase |

---

## Cara Menjalankan di Laptop Sendiri

Pastikan sudah menginstal **Node.js** terlebih dahulu.

1. **Clone repository dan install library**
   ```sh
   git clone https://github.com/syahlla28/project-gis.git
   cd project-gis
   npm install
   ```

2. **Buat file `.env.local`**
   Salin `.env.example` lalu ubah namanya menjadi `.env.local`, kemudian isi dengan URL dan key dari dashboard Supabase project kelompok:
   ```env
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=sb_publishable_xxxx
   VITE_SUPABASE_STORAGE_BUCKET=facility-photos
   VITE_SPATIAL_POINT_GEOMETRY_COLUMN=geom
   VITE_SPATIAL_POLYLINE_GEOMETRY_COLUMN=geom
   VITE_SPATIAL_POLYGON_GEOMETRY_COLUMN=geom
   ```
   > File `.env.local` sengaja tidak di-upload ke GitHub (diabaikan oleh `.gitignore`) supaya key project tidak tersebar ke publik. Minta isi key-nya ke pemilik project Supabase jika belum punya.

3. **Jalankan server lokal**
   ```sh
   npm start
   ```
   Setelah itu buka browser ke `http://localhost:5173`. (Setiap kali mengubah isi `.env.local`, matikan lalu jalankan ulang `npm start`.)

---

## Catatan Setup Supabase (Kalau Pindah ke Project Baru)

Jika memakai project Supabase yang sudah berjalan sekarang, database dan isinya sudah siap dipakai. Namun jika suatu saat membuat project Supabase baru dari awal:

1. **Migrasi kolom tabel**  
   Buka **SQL Editor** di Supabase, lalu jalankan isi file [supabase_migration.sql](./supabase_migration.sql) untuk menambahkan kolom `kecamatan`, `alamat`, `deskripsi`, `telepon`, `rating`, `jumlah_ulasan`, `kelas_rs`, dan `link_gmaps`.

2. **Bucket Storage untuk upload foto baru**  
   37 foto survei awal sudah langsung terbaca dari folder `public/images/`. Supaya fitur upload foto baru di halaman **Kelola Data** juga jalan:
   - Buka menu **Storage** di Supabase → klik **+ New bucket**.
   - Beri nama **`facility-photos`** dan centang **Public bucket**.
   - Jalankan query berikut di **SQL Editor** agar aplikasi bisa membaca dan mengunggah gambar ke bucket tersebut:
     ```sql
     CREATE POLICY "Public read facility-photos"
     ON storage.objects FOR SELECT
     TO anon, authenticated
     USING (bucket_id = 'facility-photos');

     CREATE POLICY "Allow upload facility-photos"
     ON storage.objects FOR INSERT
     TO anon, authenticated
     WITH CHECK (bucket_id = 'facility-photos');
     ```

---

## Build untuk Hosting / Deploy

```sh
npm run build
npm run serve
```
Hasil build siap pakai akan masuk ke folder `dist/`.
