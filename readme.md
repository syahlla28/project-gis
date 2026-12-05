# WebGIS Fasilitas Kesehatan Kota Pekanbaru

Aplikasi WebGIS interaktif berbasis **OpenLayers + Vite + Supabase (PostgreSQL/PostGIS)** untuk pemetaan, monitoring dashboard per wilayah, manajemen data spasial, dan analisis spasial fasilitas kesehatan (Rumah Sakit, Klinik, dan Apotek) di Kota Pekanbaru.

## Fitur Utama

1. **Peta Interaktif & Simbologi Berbeda per Kategori**
   - Ikon pin kustom berbeda untuk **Rumah Sakit** (merah), **Klinik** (biru), dan **Apotek** (hijau).
   - **Jumlah live pada setiap checkbox** (layer data dan kategori fasilitas) yang menyesuaikan filter aktif.
   - **Filter Pencarian & Per Wilayah**: cari berdasarkan nama/alamat/kecamatan, filter per Kecamatan, filter rating bintang minimal, dan jam operasional.
   - **Popup Detail Lengkap**: rating bintang (`★`) & jumlah ulasan, kelas RS, penjelasan tempat, alamat, telepon, kapasitas, kelengkapan, jarak jalan utama, foto, serta tombol **Buka Google Maps** & **Petunjuk Arah**.
   - **Zona Kecamatan** (`spatial_polygon`) menggantikan istilah Zona Layanan dengan popup skor komposit dan 5 bar parameter (skala 1–5).

2. **Analisis Spasial**
   - **Clustering Spasial** (`ol/source/Cluster`): pengelompokan dinamis titik fasilitas dengan slider radius klaster dan popup rincian anggota klaster.
   - **Klasifikasi Zona Kecamatan**: pewarnaan koroplet otomatis (Tinggi ≥ 70, Sedang 50–69, Rendah < 50) berdasarkan 5 parameter layanan kesehatan dan aksesibilitas jalan.
   - **Rekomendasi Spasial**:
     - Klik titik mana saja di peta (atau gunakan GPS perangkat) untuk menemukan **Top 5 fasilitas terdekat & terbaik** berdasarkan pembobotan jarak Haversine (45%), rating bintang (25%), kelengkapan/kapasitas (20%), dan layanan 24 jam (10%).
     - Analisis otomatis **Prioritas Pengembangan Wilayah** bagi kecamatan yang minim fasilitas atau belum memiliki RS 24 jam.

3. **Dashboard Per Wilayah (`#dashboard`)**
   - Kartu KPI total fasilitas, RS (+ rata-rata bintang), Klinik, Apotek, Zona Kecamatan, dan panjang ruas jalan.
   - Grafik donat proporsi kategori & grafik batang bertumpuk per kecamatan (klik batang kecamatan untuk langsung memusatkan peta).
   - Kartu klasifikasi Zona Kecamatan, tabel peringkat RS/fasilitas terbaik, rekomendasi prioritas wilayah, dan ringkasan kondisi jalan.

4. **Kelola Data (`#manage`)**
   - CRUD penuh untuk `spatial_point` (Fasilitas), `spatial_polyline` (Jalan), dan `spatial_polygon` (Zona Kecamatan), termasuk input rating, kecamatan, alamat, deskripsi, link Google Maps, upload foto ke Supabase Storage, dan gambar geometri langsung di peta (EWKT `SRID=4326`).

---

## Konfigurasi Supabase & Migrasi Skema

1. Salin `.env.example` menjadi `.env.local` lalu isi:
   - `VITE_SUPABASE_URL` — Project URL Supabase (`https://<project-ref>.supabase.co`)
   - `VITE_SUPABASE_ANON_KEY` — Publishable key (`sb_publishable_...`) atau anon key
   - `VITE_SUPABASE_STORAGE_BUCKET` — Nama bucket Storage publik untuk unggah foto (mis. `facility-photos`)
2. Jalankan skrip migrasi [supabase_migration.sql](./supabase_migration.sql) di **Supabase SQL Editor** untuk menambahkan kolom baru:
   - `spatial_point`: `kecamatan`, `alamat`, `deskripsi`, `telepon`, `rating`, `jumlah_ulasan`, `kelas_rs`, `link_gmaps`
   - `spatial_polygon`: `kecamatan`, `deskripsi` (serta mengisi `nama_area` & label `Zona Kecamatan`)
   - `spatial_polyline`: `kecamatan`
   - Index B-tree & GIST untuk performa query.
3. *(Opsional untuk unggah foto)* Di menu **Storage** Supabase, buat bucket baru bernama `facility-photos` dan aktifkan **Public bucket**.

---

## Menjalankan Aplikasi

```sh
npm install
npm start
```

Build produksi:

```sh
npm run build
npm run serve
```
