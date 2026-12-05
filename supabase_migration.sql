-- ============================================================================
-- Migrasi Skema & Pengayaan Data WebGIS Fasilitas Kesehatan Pekanbaru
-- Jalankan script ini sekali di Supabase SQL Editor (Project: nadjmif's Project)
-- Script bersifat idempotent (aman dijalankan ulang).
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Tambah kolom baru pada public.spatial_point (Fasilitas Kesehatan)
-- ----------------------------------------------------------------------------
ALTER TABLE public.spatial_point
  ADD COLUMN IF NOT EXISTS kecamatan text,
  ADD COLUMN IF NOT EXISTS alamat text,
  ADD COLUMN IF NOT EXISTS deskripsi text,
  ADD COLUMN IF NOT EXISTS telepon text,
  ADD COLUMN IF NOT EXISTS rating numeric(2,1),
  ADD COLUMN IF NOT EXISTS jumlah_ulasan integer,
  ADD COLUMN IF NOT EXISTS kelas_rs text,
  ADD COLUMN IF NOT EXISTS link_gmaps text;

-- Constraint validasi rating (0.0 - 5.0) & jumlah_ulasan (>= 0)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'spatial_point_rating_range_chk'
  ) THEN
    ALTER TABLE public.spatial_point
      ADD CONSTRAINT spatial_point_rating_range_chk
      CHECK (rating IS NULL OR (rating >= 0 AND rating <= 5));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'spatial_point_ulasan_nonneg_chk'
  ) THEN
    ALTER TABLE public.spatial_point
      ADD CONSTRAINT spatial_point_ulasan_nonneg_chk
      CHECK (jumlah_ulasan IS NULL OR jumlah_ulasan >= 0);
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Tambah kolom baru pada public.spatial_polygon (Zona Kecamatan)
-- ----------------------------------------------------------------------------
ALTER TABLE public.spatial_polygon
  ADD COLUMN IF NOT EXISTS kecamatan text,
  ADD COLUMN IF NOT EXISTS deskripsi text;

-- ----------------------------------------------------------------------------
-- 3. Tambah kolom kecamatan pada public.spatial_polyline (Jaringan Jalan)
-- ----------------------------------------------------------------------------
ALTER TABLE public.spatial_polyline
  ADD COLUMN IF NOT EXISTS kecamatan text;

-- ----------------------------------------------------------------------------
-- 4. Index untuk performa filter wilayah, kategori, dan spasial (PostGIS GIST)
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_spatial_point_kecamatan ON public.spatial_point (kecamatan);
CREATE INDEX IF NOT EXISTS idx_spatial_point_jenis ON public.spatial_point (jenis_fasilitas);
CREATE INDEX IF NOT EXISTS idx_spatial_point_rating ON public.spatial_point (rating DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_spatial_point_geom ON public.spatial_point USING gist (geom);

CREATE INDEX IF NOT EXISTS idx_spatial_polygon_kecamatan ON public.spatial_polygon (kecamatan);
CREATE INDEX IF NOT EXISTS idx_spatial_polygon_geom ON public.spatial_polygon USING gist (geom);

CREATE INDEX IF NOT EXISTS idx_spatial_polyline_kecamatan ON public.spatial_polyline (kecamatan);
CREATE INDEX IF NOT EXISTS idx_spatial_polyline_geom ON public.spatial_polyline USING gist (geom);

-- ----------------------------------------------------------------------------
-- 5. Perbarui data Zona Kecamatan pada public.spatial_polygon (5 zona)
-- ----------------------------------------------------------------------------
UPDATE public.spatial_polygon
SET
  nama_area = 'Zona Kecamatan Rumbai Pesisir (Meranti Pandak)',
  kecamatan = 'Rumbai Pesisir',
  zona = 'Zona Kecamatan',
  deskripsi = 'Koridor permukiman dan jasa di sekitar Meranti Pandak dan Jl. Yos Sudarso bagian timur. Dilayani terutama oleh klinik pratama dan apotek dengan jarak dekat ke jalan utama.'
WHERE gid = 1;

UPDATE public.spatial_polygon
SET
  nama_area = 'Zona Kecamatan Rumbai (Umban Sari)',
  kecamatan = 'Rumbai',
  zona = 'Zona Kecamatan',
  deskripsi = 'Kawasan pendidikan dan permukiman sekitar Umban Sari dan Universitas Lancang Kuning. Konsentrasi klinik dan apotek cukup rapat di koridor jalan utama, namun belum memiliki rumah sakit besar di dalam zona.'
WHERE gid = 2;

UPDATE public.spatial_polygon
SET
  nama_area = 'Zona Kecamatan Pekanbaru Kota & Pusat Layanan',
  kecamatan = 'Pekanbaru Kota',
  zona = 'Zona Kecamatan',
  deskripsi = 'Pusat pelayanan kesehatan rujukan utama Kota Pekanbaru yang mencakup RSUD Arifin Achmad, RS Santa Maria, RS Awal Bros, RS Bhayangkara, dan RS Petala Bumi dengan aksesibilitas jalan arteri tinggi.'
WHERE gid = 3;

UPDATE public.spatial_polygon
SET
  nama_area = 'Zona Kecamatan Rumbai (Sri Meranti)',
  kecamatan = 'Rumbai',
  zona = 'Zona Kecamatan',
  deskripsi = 'Koridor layanan kesehatan di bagian selatan Kecamatan Rumbai dengan kombinasi rumah sakit, klinik pratama, dan beberapa apotek yang mudah diakses dari ruas Jl. Yos Sudarso.'
WHERE gid = 4;

UPDATE public.spatial_polygon
SET
  nama_area = 'Zona Kecamatan Binawidya (Panam)',
  kecamatan = 'Binawidya',
  zona = 'Zona Kecamatan',
  deskripsi = 'Kawasan berkembang di bagian barat Pekanbaru sepanjang koridor Jl. HR Soebrantas (Panam). Memiliki beberapa rumah sakit rujukan (Aulia Hospital, RSJ Tampan, RS Universitas Riau) beserta klinik dan apotek.'
WHERE gid = 5;

-- ----------------------------------------------------------------------------
-- 6. Perbarui kecamatan pada public.spatial_polyline (10 ruas jalan)
-- ----------------------------------------------------------------------------
UPDATE public.spatial_polyline SET kecamatan = 'Marpoyan Damai' WHERE id = 1;
UPDATE public.spatial_polyline SET kecamatan = 'Bukit Raya' WHERE id = 2;
UPDATE public.spatial_polyline SET kecamatan = 'Pekanbaru Kota' WHERE id = 3;
UPDATE public.spatial_polyline SET kecamatan = 'Pekanbaru Kota' WHERE id = 4;
UPDATE public.spatial_polyline SET kecamatan = 'Marpoyan Damai' WHERE id = 5;
UPDATE public.spatial_polyline SET kecamatan = 'Rumbai' WHERE id = 6;
UPDATE public.spatial_polyline SET kecamatan = 'Pekanbaru Kota' WHERE id = 7;
UPDATE public.spatial_polyline SET kecamatan = 'Rumbai Pesisir' WHERE id = 8;
UPDATE public.spatial_polyline SET kecamatan = 'Binawidya' WHERE id = 9;
UPDATE public.spatial_polyline SET kecamatan = 'Marpoyan Damai' WHERE id = 10;

-- ----------------------------------------------------------------------------
-- 7. Perbarui detail atribut, rating bintang, kecamatan, alamat & deskripsi
--    pada public.spatial_point (38 fasilitas kesehatan)
-- ----------------------------------------------------------------------------
UPDATE public.spatial_point SET
  kecamatan = 'Marpoyan Damai',
  alamat = 'Jl. Jend. Sudirman No. 134, Tengkerang Tengah, Kec. Marpoyan Damai, Pekanbaru',
  kelas_rs = 'RS Tipe C',
  rating = 4.4,
  jumlah_ulasan = 1120,
  telepon = '(0761) 35464',
  deskripsi = 'Rumah sakit swasta dengan layanan IGD 24 jam, rawat inap, poliklinik spesialis (penyakit dalam, anak, kebidanan, bedah), laboratorium, dan farmasi di koridor utama Jl. Jend. Sudirman.'
WHERE gid = 1;

UPDATE public.spatial_point SET
  kecamatan = 'Bukit Raya',
  alamat = 'Jl. Jend. Sudirman No. 117, Tengkerang Selatan, Kec. Bukit Raya, Pekanbaru',
  kelas_rs = 'RS Tipe B',
  rating = 4.7,
  jumlah_ulasan = 2450,
  telepon = '(0761) 47333',
  deskripsi = 'Rumah sakit rujukan swasta unggulan bertipe B dengan layanan IGD 24 jam, pusat jantung & pembuluh darah, radiologi modern (CT-Scan/MRI), ICU/NICU, serta poliklinik spesialis lengkap.'
WHERE gid = 2;

UPDATE public.spatial_point SET
  kecamatan = 'Lima Puluh',
  alamat = 'Jl. Dr. Sutomo No. 65, Sekip, Kec. Lima Puluh, Pekanbaru',
  kelas_rs = 'RS Tipe C',
  rating = 4.3,
  jumlah_ulasan = 890,
  telepon = '(0761) 23024',
  deskripsi = 'RSUD milik Pemerintah Provinsi Riau yang melayani rujukan BPJS dan umum, dilengkapi IGD 24 jam, poliklinik spesialis lengkap, rawat inap, rehabilitasi medik, dan instalasi farmasi.'
WHERE gid = 3;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai Pesisir',
  alamat = 'Jl. Yos Sudarso / Meranti Pandak, Kec. Rumbai Pesisir, Pekanbaru',
  kelas_rs = 'Klinik Pratama',
  rating = 4.2,
  jumlah_ulasan = 76,
  telepon = '-',
  deskripsi = 'Klinik kesehatan tingkat pertama yang menyediakan pemeriksaan dokter umum, konsultasi kesehatan ibu & anak, serta layanan obat dasar bagi warga sekitar Rumbai Pesisir.'
WHERE gid = 4;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai',
  alamat = 'Jl. Yos Sudarso, Sri Meranti, Kec. Rumbai, Pekanbaru',
  kelas_rs = 'Klinik Pratama',
  rating = 4.3,
  jumlah_ulasan = 118,
  telepon = '-',
  deskripsi = 'Klinik pratama dengan layanan dokter umum, pemeriksaan laboratorium dasar, tindakan medis ringan, dan konsultasi kesehatan rutin bagi masyarakat kawasan Rumbai.'
WHERE gid = 5;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai Pesisir',
  alamat = 'Jl. Sekolah / Meranti Pandak, Kec. Rumbai Pesisir, Pekanbaru',
  kelas_rs = 'Apotek Umum',
  rating = 4.1,
  jumlah_ulasan = 42,
  telepon = '-',
  deskripsi = 'Apotek lingkungan yang melayani penebusan resep dokter, obat bebas, vitamin, serta perlengkapan P3K dasar dengan akses mudah dari jalan utama.'
WHERE gid = 6;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai Pesisir',
  alamat = 'Jl. Paus / Meranti Pandak, Kec. Rumbai Pesisir, Pekanbaru',
  kelas_rs = 'Klinik Pratama',
  rating = 4.4,
  jumlah_ulasan = 135,
  telepon = '-',
  deskripsi = 'Klinik layanan kesehatan umum dan pemeriksaan berkala dengan ruang tunggu nyaman, tenaga medis berpengalaman, dan layanan farmasi internal.'
WHERE gid = 7;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai Pesisir',
  alamat = 'Jl. Yos Sudarso, Meranti Pandak, Kec. Rumbai Pesisir, Pekanbaru',
  kelas_rs = 'Klinik Pratama',
  rating = 4.3,
  jumlah_ulasan = 64,
  telepon = '-',
  deskripsi = 'Praktik klinik dokter umum untuk konsultasi keluhan kesehatan sehari-hari, pemeriksaan tekanan darah/gula darah, serta rujukan ke fasilitas tingkat lanjut.'
WHERE gid = 8;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai Pesisir',
  alamat = 'Jl. Yos Sudarso, Meranti Pandak, Kec. Rumbai Pesisir, Pekanbaru',
  kelas_rs = 'Apotek Jaringan',
  rating = 4.5,
  jumlah_ulasan = 152,
  telepon = '-',
  deskripsi = 'Cabang Apotek Keluarga di kawasan Rumbai yang menyediakan obat resep, suplemen, alat kesehatan rumah tangga, serta layanan konsultasi apoteker.'
WHERE gid = 9;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai Pesisir',
  alamat = 'Meranti Pandak, Kec. Rumbai Pesisir, Pekanbaru',
  kelas_rs = 'Klinik Perawatan',
  rating = 4.2,
  jumlah_ulasan = 58,
  telepon = '-',
  deskripsi = 'Klinik perawatan kesehatan dasar dan konsultasi medis ringan yang berada sangat dekat dengan koridor jalan utama kawasan Rumbai Pesisir.'
WHERE gid = 10;

UPDATE public.spatial_point SET
  kecamatan = 'Pekanbaru Kota',
  alamat = 'Jl. Jend. Ahmad Yani, Kec. Pekanbaru Kota, Pekanbaru',
  kelas_rs = 'Apotek Umum',
  rating = 4.2,
  jumlah_ulasan = 87,
  telepon = '-',
  deskripsi = 'Apotek di pusat kota Pekanbaru yang melayani resep dokter rumah sakit sekitar, obat generik maupun paten, serta alat kesehatan.'
WHERE gid = 11;

UPDATE public.spatial_point SET
  kecamatan = 'Pekanbaru Kota',
  alamat = 'Jl. Jend. Ahmad Yani No. 68, Pulau Karam, Kec. Sukajadi / Pekanbaru Kota',
  kelas_rs = 'RS Tipe B',
  rating = 4.6,
  jumlah_ulasan = 1860,
  telepon = '(0761) 22213',
  deskripsi = 'Rumah sakit umum swasta bersejarah dan terkemuka di Pekanbaru dengan layanan IGD 24 jam, poliklinik spesialis & subspesialis lengkap, bedah sentral, radiologi, dan rawat inap.'
WHERE gid = 12;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai Pesisir',
  alamat = 'Jl. Yos Sudarso, Kec. Rumbai Pesisir, Pekanbaru',
  kelas_rs = 'Klinik Pratama',
  rating = 4.1,
  jumlah_ulasan = 71,
  telepon = '-',
  deskripsi = 'Klinik pratama melayani pasien umum dan BPJS dengan layanan pemeriksaan dokter umum, perawatan luka, dan konsultasi kesehatan keluarga.'
WHERE gid = 13;

UPDATE public.spatial_point SET
  kecamatan = 'Senapelan',
  alamat = 'Jl. Kesehatan No. 2, Kampung Bandar, Kec. Senapelan, Pekanbaru',
  kelas_rs = 'RS Tipe C',
  rating = 4.4,
  jumlah_ulasan = 940,
  telepon = '(0761) 21618',
  deskripsi = 'Rumah Sakit Tk. IV Pekanbaru (RS Tentara) yang melayani prajurit TNI, keluarga, serta masyarakat umum & BPJS dengan fasilitas IGD 24 jam, rawat inap, dan poliklinik spesialis.'
WHERE gid = 14;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai Pesisir',
  alamat = 'Jl. Yos Sudarso, Kec. Rumbai Pesisir, Pekanbaru',
  kelas_rs = 'Klinik Pratama',
  rating = 4.2,
  jumlah_ulasan = 53,
  telepon = '-',
  deskripsi = 'Klinik kesehatan dasar dan layanan farmasi yang mudah dijangkau di tepi jalan utama kawasan Rumbai Pesisir.'
WHERE gid = 15;

UPDATE public.spatial_point SET
  kecamatan = 'Pekanbaru Kota',
  alamat = 'Jl. Jend. Ahmad Yani, Kec. Pekanbaru Kota, Pekanbaru',
  kelas_rs = 'Apotek Umum',
  rating = 4.3,
  jumlah_ulasan = 109,
  telepon = '-',
  deskripsi = 'Apotek strategis dekat klaster rumah sakit pusat kota, menyediakan obat resep, obat bebas, vitamin, serta konsultasi penggunaan obat.'
WHERE gid = 16;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai Pesisir',
  alamat = 'Jl. Yos Sudarso, Kec. Rumbai Pesisir, Pekanbaru',
  kelas_rs = 'Apotek Umum',
  rating = 4.1,
  jumlah_ulasan = 49,
  telepon = '-',
  deskripsi = 'Apotek pelayanan obat harian dan resep dokter dengan lokasi strategis tepat di sisi jalan utama.'
WHERE gid = 17;

UPDATE public.spatial_point SET
  kecamatan = 'Sail',
  alamat = 'Jl. Ronggowarsito No. 1, Suka Maju, Kec. Sail, Pekanbaru',
  kelas_rs = 'RS Ibu & Anak',
  rating = 4.5,
  jumlah_ulasan = 1340,
  telepon = '(0761) 24000',
  deskripsi = 'Rumah Sakit Ibu dan Anak (RSIA) Zainab dengan layanan unggulan kebidanan, kandungan, pediatri, persalinan 24 jam, NICU, dan poliklinik tumbuh kembang anak.'
WHERE gid = 18;

UPDATE public.spatial_point SET
  kecamatan = 'Sail',
  alamat = 'Jl. R.A. Kartini No. 14, Simpang Empat, Kec. Pekanbaru Kota / Sail',
  kelas_rs = 'RS Tipe C',
  rating = 4.4,
  jumlah_ulasan = 1150,
  telepon = '(0761) 36566',
  deskripsi = 'Rumah Sakit Bhayangkara Polda Riau yang melayani anggota Polri dan masyarakat umum/BPJS dengan IGD 24 jam, layanan forensik, bedah, rawat inap, dan poliklinik spesialis.'
WHERE gid = 19;

UPDATE public.spatial_point SET
  kecamatan = 'Pekanbaru Kota',
  alamat = 'Jl. Jend. Ahmad Yani No. 73, Tanah Datar, Kec. Pekanbaru Kota, Pekanbaru',
  kelas_rs = 'RS Tipe B',
  rating = 4.6,
  jumlah_ulasan = 1980,
  telepon = '(0761) 21000',
  deskripsi = 'RS Awal Bros Ahmad Yani, rumah sakit swasta modern bertipe B dengan fasilitas IGD 24 jam, layanan spesialis lengkap, hemodialisis, endoskopi, dan medical check-up.'
WHERE gid = 20;

UPDATE public.spatial_point SET
  kecamatan = 'Pekanbaru Kota',
  alamat = 'Jl. Diponegoro No. 2, Sumahilang, Kec. Pekanbaru Kota, Pekanbaru',
  kelas_rs = 'RS Tipe B Pendidikan',
  rating = 4.5,
  jumlah_ulasan = 3120,
  telepon = '(0761) 21618',
  deskripsi = 'RSUD Arifin Achmad Provinsi Riau, rumah sakit rujukan tertinggi dan pendidikan di Provinsi Riau dengan layanan subspesialis lengkap, pusat kanker, jantung, IGD 24 jam, dan ICU terpadu.'
WHERE gid = 21;

UPDATE public.spatial_point SET
  kecamatan = 'Pekanbaru Kota',
  alamat = 'Jl. Jend. Ahmad Yani, Kec. Pekanbaru Kota, Pekanbaru',
  kelas_rs = 'Apotek Umum',
  rating = 4.2,
  jumlah_ulasan = 95,
  telepon = '-',
  deskripsi = 'Apotek pusat kota yang melayani kebutuhan obat resep dan non-resep bagi pasien rumah sakit dan warga sekitar Jl. Ahmad Yani.'
WHERE gid = 22;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai',
  alamat = 'Jl. Yos Sudarso, Umban Sari, Kec. Rumbai, Pekanbaru',
  kelas_rs = 'Klinik Gigi',
  rating = 4.6,
  jumlah_ulasan = 88,
  telepon = '-',
  deskripsi = 'Klinik kesehatan gigi dan mulut yang menawarkan pemeriksaan gigi, pembersihan karang gigi (scaling), penambalan, dan perawatan ortodonti.'
WHERE gid = 23;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai',
  alamat = 'Jl. Yos Sudarso, Umban Sari, Kec. Rumbai, Pekanbaru',
  kelas_rs = 'Apotek Umum',
  rating = 4.2,
  jumlah_ulasan = 54,
  telepon = '-',
  deskripsi = 'Apotek pelayanan masyarakat sekitar Umban Sari yang menyediakan obat resep, obat umum, serta kebutuhan kesehatan harian.'
WHERE gid = 24;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai',
  alamat = 'Jl. Yos Sudarso, Umban Sari, Kec. Rumbai, Pekanbaru',
  kelas_rs = 'Apotek Jaringan',
  rating = 4.5,
  jumlah_ulasan = 141,
  telepon = '-',
  deskripsi = 'Apotek Keluarga cabang Umban Sari dengan stok obat lengkap, vitamin, alat kesehatan, dan pelayanan konseling apoteker.'
WHERE gid = 25;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai',
  alamat = 'Kawasan Kampus Unilak, Jl. Yos Sudarso KM 8, Umban Sari, Kec. Rumbai',
  kelas_rs = 'Klinik Pratama',
  rating = 4.3,
  jumlah_ulasan = 92,
  telepon = '-',
  deskripsi = 'Fasilitas layanan kesehatan Universitas Lancang Kuning yang melayani civitas akademika dan masyarakat umum untuk pemeriksaan dokter umum dan tindakan dasar.'
WHERE gid = 26;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai',
  alamat = 'Umban Sari, Kec. Rumbai, Pekanbaru',
  kelas_rs = 'Apotek Umum',
  rating = 4.1,
  jumlah_ulasan = 39,
  telepon = '-',
  deskripsi = 'Apotek penyedia obat bebas, obat resep, dan perlengkapan kesehatan dasar bagi warga kelurahan Umban Sari.'
WHERE gid = 27;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai',
  alamat = 'Jl. Yos Sudarso, Umban Sari, Kec. Rumbai, Pekanbaru',
  kelas_rs = 'Klinik Pratama',
  rating = 4.2,
  jumlah_ulasan = 61,
  telepon = '-',
  deskripsi = 'Klinik layanan dokter umum yang menyediakan konsultasi medis dasar, pemeriksaan kesehatan ringan, serta pelayanan pengobatan rawat jalan.'
WHERE gid = 28;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai',
  alamat = 'Jl. Yos Sudarso, Sri Meranti, Kec. Rumbai, Pekanbaru',
  kelas_rs = 'Apotek Umum',
  rating = 4.1,
  jumlah_ulasan = 47,
  telepon = '-',
  deskripsi = 'Apotek di kawasan Sri Meranti Rumbai yang melayani penebusan resep dan penjualan obat bebas untuk kebutuhan warga setempat.'
WHERE gid = 29;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai',
  alamat = 'Jl. Yos Sudarso, Sri Meranti, Kec. Rumbai, Pekanbaru',
  kelas_rs = 'Apotek Umum',
  rating = 4.2,
  jumlah_ulasan = 66,
  telepon = '-',
  deskripsi = 'Apotek dengan akses langsung di pinggir jalan utama, menyediakan obat generik, paten, suplemen, dan alat kesehatan dasar.'
WHERE gid = 30;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai',
  alamat = 'Koridor Jl. Yos Sudarso, Sri Meranti, Kec. Rumbai, Pekanbaru',
  kelas_rs = 'RS Tipe B',
  rating = 4.6,
  jumlah_ulasan = 1750,
  telepon = '(0761) 8412020',
  deskripsi = 'Rumah sakit umum jaringan Hermina dengan unggulan layanan ibu & anak, IGD 24 jam, poliklinik spesialis lengkap, NICU/PICU, radiologi, dan rawat inap modern.'
WHERE gid = 31;

UPDATE public.spatial_point SET
  kecamatan = 'Rumbai',
  alamat = 'Jl. Yos Sudarso, Sri Meranti, Kec. Rumbai, Pekanbaru',
  kelas_rs = 'Apotek Umum',
  rating = 4.2,
  jumlah_ulasan = 51,
  telepon = '-',
  deskripsi = 'Apotek pelayanan obat harian di kawasan Sri Meranti dengan jarak sangat dekat ke jalur utama.'
WHERE gid = 32;

UPDATE public.spatial_point SET
  kecamatan = 'Binawidya',
  alamat = 'Jl. HR Soebrantas No. 63, Tuah Madani / Binawidya, Pekanbaru',
  kelas_rs = 'RS Tipe C',
  rating = 4.6,
  jumlah_ulasan = 2140,
  telepon = '(0761) 6700000',
  deskripsi = 'Rumah sakit swasta modern di koridor Panam dengan IGD 24 jam, layanan spesialis kebidanan, anak, penyakit dalam, bedah, radiologi, serta fasilitas rawat inap yang nyaman.'
WHERE gid = 33;

UPDATE public.spatial_point SET
  kecamatan = 'Binawidya',
  alamat = 'Jl. HR Soebrantas, Panam, Kec. Binawidya, Pekanbaru',
  kelas_rs = 'Apotek Umum',
  rating = 4.3,
  jumlah_ulasan = 62,
  telepon = '-',
  deskripsi = 'Apotek di kawasan Panam dekat klaster rumah sakit, melayani resep dokter, vitamin, dan kebutuhan obat keluarga.'
WHERE gid = 34;

UPDATE public.spatial_point SET
  kecamatan = 'Binawidya',
  alamat = 'Jl. HR Soebrantas KM 12,5, Simpang Baru, Kec. Binawidya, Pekanbaru',
  kelas_rs = 'RS Khusus Jiwa Tipe A',
  rating = 4.4,
  jumlah_ulasan = 780,
  telepon = '(0761) 63240',
  deskripsi = 'Rumah Sakit Jiwa Tampan Provinsi Riau, pusat layanan kesehatan jiwa dan rehabilitasi psikiatri rujukan utama dengan IGD 24 jam, poliklinik jiwa, psikologi klinis, dan rawat inap.'
WHERE gid = 35;

UPDATE public.spatial_point SET
  kecamatan = 'Binawidya',
  alamat = 'Jl. HR Soebrantas, Panam, Kec. Binawidya, Pekanbaru',
  kelas_rs = 'Apotek Jaringan',
  rating = 4.5,
  jumlah_ulasan = 215,
  telepon = '(0761) 564393',
  deskripsi = 'Apotek jaringan BUMN Kimia Farma di kawasan Panam dengan ketersediaan obat resep lengkap, layanan cek kesehatan dasar, dan praktik apoteker.'
WHERE gid = 36;

UPDATE public.spatial_point SET
  kecamatan = 'Binawidya',
  alamat = 'Jl. HR Soebrantas, Simpang Baru, Kec. Binawidya, Pekanbaru',
  kelas_rs = 'Klinik Pratama',
  rating = 4.4,
  jumlah_ulasan = 128,
  telepon = '-',
  deskripsi = 'Klinik pratama melayani konsultasi dokter umum, pemeriksaan laboratorium dasar, tindakan medis ringan, dan layanan kesehatan keluarga di kawasan Panam.'
WHERE gid = 37;

UPDATE public.spatial_point SET
  kecamatan = 'Binawidya',
  alamat = 'Kampus Bina Widya KM 12,5, Simpang Baru, Kec. Binawidya, Pekanbaru',
  kelas_rs = 'RS Pendidikan Tipe C',
  rating = 4.5,
  jumlah_ulasan = 690,
  telepon = '(0761) 63266',
  deskripsi = 'Rumah Sakit Pendidikan Universitas Riau yang melayani masyarakat umum dan sivitas akademika dengan layanan IGD 24 jam, poliklinik spesialis, laboratorium, dan rawat inap.'
WHERE gid = 38;

-- Isi otomatis link_gmaps berdasarkan nama & koordinat geom untuk semua baris yang belum memiliki link_gmaps
UPDATE public.spatial_point
SET link_gmaps = 'https://www.google.com/maps/search/?api=1&query='
  || round(ST_Y(geom)::numeric, 6)::text
  || ','
  || round(ST_X(geom)::numeric, 6)::text
WHERE link_gmaps IS NULL AND geom IS NOT NULL;

COMMIT;

-- ============================================================================
-- (OPSIONAL) Buat Storage Bucket publik untuk upload foto fasilitas
-- Bisa dijalankan di sini atau dibuat manual lewat menu Storage -> + New bucket
-- dengan nama: facility-photos (Centang "Public bucket")
-- ============================================================================
-- INSERT INTO storage.buckets (id, name, public)
-- VALUES ('facility-photos', 'facility-photos', true)
-- ON CONFLICT (id) DO NOTHING;
