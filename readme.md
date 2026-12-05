# WebGIS Fasilitas Kesehatan Pekanbaru

Aplikasi WebGIS pemetaan Rumah Sakit, Klinik, Apotek, jaringan jalan, dan Zona Kecamatan di Kota Pekanbaru menggunakan **Vite**, **OpenLayers**, dan **Supabase (PostgreSQL/PostGIS)**.

## Fitur

- **Peta (`#map`)**:
  - Pin berbeda per kategori (Rumah Sakit, Klinik, Apotek) dengan jumlah live pada tiap checkbox filter.
  - Filter Kecamatan, rating minimal, jam layanan, dan pencarian fasilitas.
  - Kartu detail lokasi berisi rating bintang (`★`), kelas fasilitas, alamat, telepon, deskripsi, foto, serta tautan **Google Maps** & **Petunjuk Arah**.
  - Klik titik, ruas jalan, atau poligon Zona Kecamatan langsung zoom dan menyorot objek terkait.
- **Analisis Spasial**:
  - **Clustering**: pengelompokan titik berbasis `ol/source/Cluster` dengan slider radius (px).
  - **Klasifikasi Zona Kecamatan**: skor komposit 0–100 (Tinggi/Sedang/Rendah) berdasarkan keragaman faskes, RS 24 jam, rata-rata rating, kelengkapan layanan, dan akses jalan.
  - **Rekomendasi**: Top 5 fasilitas terdekat & terbaik dari titik pilihan di peta atau GPS (pembobotan jarak Haversine, rating, kelengkapan, dan jam layanan) beserta daftar kecamatan prioritas.
- **Dashboard (`#dashboard`)**: ringkasan KPI, grafik komposisi kategori, grafik sebaran per kecamatan (klik untuk fokus ke peta), klasifikasi zona, peringkat rating tertinggi, dan ringkasan kondisi jalan.
- **Kelola Data (`#manage`)**: CRUD lengkap untuk `spatial_point`, `spatial_polyline`, dan `spatial_polygon` (gambar geometri di peta dalam format EWKT `SRID=4326`) serta upload foto ke Supabase Storage.

## Struktur Proyek

| File / Folder | Fungsi |
| --- | --- |
| `index.html` | Markup halaman Beranda, Peta, Dashboard, Kelola Data, dan Tentang |
| `main.js` | Inisialisasi OpenLayers, fetch PostgREST Supabase, filter, highlight, dan kartu detail |
| `dashboard.js` | Rendering KPI, grafik SVG, tabel peringkat, dan rekomendasi wilayah |
| `analysis.js` | Skor klasifikasi Zona Kecamatan, agregasi per kecamatan, dan ranking rekomendasi |
| `icons.js` | Simbologi pin kategori, gaya cluster, garis jalan, dan poligon zona |
| `management.js` | Tabel CRUD, form dinamis, drawing geometri, dan upload Storage |
| `style.css` | Stylesheet aplikasi dan layout responsif |
| `public/images/` | 37 aset foto survei lapangan |
| `supabase_migration.sql` | Migrasi kolom tambahan & index PostGIS |

## Setup Lokal

1. Clone dan install dependencies:
   ```sh
   git clone https://github.com/syahlla28/project-gis.git
   cd project-gis
   npm install
   ```
2. Salin `.env.example` menjadi `.env.local` dan isi kredensial Supabase project:
   ```env
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<publishable-or-anon-key>
   VITE_SUPABASE_STORAGE_BUCKET=facility-photos
   VITE_SPATIAL_POINT_GEOMETRY_COLUMN=geom
   VITE_SPATIAL_POLYLINE_GEOMETRY_COLUMN=geom
   VITE_SPATIAL_POLYGON_GEOMETRY_COLUMN=geom
   ```
3. Jalankan dev server:
   ```sh
   npm start
   ```

## Supabase (Migrasi & Storage)

- **Migrasi skema**: jalankan [supabase_migration.sql](./supabase_migration.sql) di **SQL Editor** Supabase bila menyiapkan database baru.
- **Upload foto baru**: buat bucket publik bernama `facility-photos` di menu **Storage**, lalu tambahkan policy berikut di **SQL Editor**:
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

## Build

```sh
npm run build
npm run serve
```
