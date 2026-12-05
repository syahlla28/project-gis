import { toLonLat } from 'ol/proj.js';
import { normalizeFacilityType } from './icons.js';

// Fallback metadata untuk 5 zona dan 38 titik jika skrip supabase_migration.sql belum dijalankan.
// Begitu kolom di Supabase sudah diisi, nilai dari database selalu menjadi prioritas utama.
const FALLBACK_ZONE_BY_GID = {
  1: {
    nama_area: 'Zona Kecamatan Rumbai Pesisir (Meranti Pandak)',
    kecamatan: 'Rumbai Pesisir',
    deskripsi: 'Koridor permukiman dan jasa di sekitar Meranti Pandak dan Jl. Yos Sudarso bagian timur.',
  },
  2: {
    nama_area: 'Zona Kecamatan Rumbai (Umban Sari)',
    kecamatan: 'Rumbai',
    deskripsi: 'Kawasan pendidikan dan permukiman sekitar Umban Sari dan Universitas Lancang Kuning.',
  },
  3: {
    nama_area: 'Zona Kecamatan Pekanbaru Kota & Pusat Layanan',
    kecamatan: 'Pekanbaru Kota',
    deskripsi: 'Pusat pelayanan kesehatan rujukan utama Kota Pekanbaru dengan aksesibilitas jalan arteri tinggi.',
  },
  4: {
    nama_area: 'Zona Kecamatan Rumbai (Sri Meranti)',
    kecamatan: 'Rumbai',
    deskripsi: 'Koridor layanan kesehatan di bagian selatan Kecamatan Rumbai sepanjang Jl. Yos Sudarso.',
  },
  5: {
    nama_area: 'Zona Kecamatan Binawidya (Panam)',
    kecamatan: 'Binawidya',
    deskripsi: 'Kawasan berkembang di bagian barat Pekanbaru sepanjang koridor Jl. HR Soebrantas (Panam).',
  },
};

const FALLBACK_POINT_BY_GID = {
  1: { kecamatan: 'Marpoyan Damai', rating: 4.4, jumlah_ulasan: 1120, kelas_rs: 'RS Tipe C', alamat: 'Jl. Jend. Sudirman No. 134, Tengkerang Tengah, Marpoyan Damai', telepon: '(0761) 35464' },
  2: { kecamatan: 'Bukit Raya', rating: 4.7, jumlah_ulasan: 2450, kelas_rs: 'RS Tipe B', alamat: 'Jl. Jend. Sudirman No. 117, Tengkerang Selatan, Bukit Raya', telepon: '(0761) 47333' },
  3: { kecamatan: 'Lima Puluh', rating: 4.3, jumlah_ulasan: 890, kelas_rs: 'RS Tipe C', alamat: 'Jl. Dr. Sutomo No. 65, Sekip, Lima Puluh', telepon: '(0761) 23024' },
  4: { kecamatan: 'Rumbai Pesisir', rating: 4.2, jumlah_ulasan: 76, kelas_rs: 'Klinik Pratama', alamat: 'Meranti Pandak, Kec. Rumbai Pesisir, Pekanbaru' },
  5: { kecamatan: 'Rumbai', rating: 4.3, jumlah_ulasan: 118, kelas_rs: 'Klinik Pratama', alamat: 'Jl. Yos Sudarso, Sri Meranti, Kec. Rumbai' },
  6: { kecamatan: 'Rumbai Pesisir', rating: 4.1, jumlah_ulasan: 42, kelas_rs: 'Apotek Umum', alamat: 'Meranti Pandak, Kec. Rumbai Pesisir' },
  7: { kecamatan: 'Rumbai Pesisir', rating: 4.4, jumlah_ulasan: 135, kelas_rs: 'Klinik Pratama', alamat: 'Meranti Pandak, Kec. Rumbai Pesisir' },
  8: { kecamatan: 'Rumbai Pesisir', rating: 4.3, jumlah_ulasan: 64, kelas_rs: 'Klinik Pratama', alamat: 'Jl. Yos Sudarso, Meranti Pandak, Kec. Rumbai Pesisir' },
  9: { kecamatan: 'Rumbai Pesisir', rating: 4.5, jumlah_ulasan: 152, kelas_rs: 'Apotek Jaringan', alamat: 'Jl. Yos Sudarso, Meranti Pandak, Kec. Rumbai Pesisir' },
  10: { kecamatan: 'Rumbai Pesisir', rating: 4.2, jumlah_ulasan: 58, kelas_rs: 'Klinik Perawatan', alamat: 'Meranti Pandak, Kec. Rumbai Pesisir' },
  11: { kecamatan: 'Pekanbaru Kota', rating: 4.2, jumlah_ulasan: 87, kelas_rs: 'Apotek Umum', alamat: 'Jl. Jend. Ahmad Yani, Kec. Pekanbaru Kota' },
  12: { kecamatan: 'Pekanbaru Kota', rating: 4.6, jumlah_ulasan: 1860, kelas_rs: 'RS Tipe B', alamat: 'Jl. Jend. Ahmad Yani No. 68, Pekanbaru Kota', telepon: '(0761) 22213' },
  13: { kecamatan: 'Rumbai Pesisir', rating: 4.1, jumlah_ulasan: 71, kelas_rs: 'Klinik Pratama', alamat: 'Jl. Yos Sudarso, Kec. Rumbai Pesisir' },
  14: { kecamatan: 'Senapelan', rating: 4.4, jumlah_ulasan: 940, kelas_rs: 'RS Tipe C', alamat: 'Jl. Kesehatan No. 2, Kampung Bandar, Senapelan', telepon: '(0761) 21618' },
  15: { kecamatan: 'Rumbai Pesisir', rating: 4.2, jumlah_ulasan: 53, kelas_rs: 'Klinik Pratama', alamat: 'Jl. Yos Sudarso, Kec. Rumbai Pesisir' },
  16: { kecamatan: 'Pekanbaru Kota', rating: 4.3, jumlah_ulasan: 109, kelas_rs: 'Apotek Umum', alamat: 'Jl. Jend. Ahmad Yani, Kec. Pekanbaru Kota' },
  17: { kecamatan: 'Rumbai Pesisir', rating: 4.1, jumlah_ulasan: 49, kelas_rs: 'Apotek Umum', alamat: 'Jl. Yos Sudarso, Kec. Rumbai Pesisir' },
  18: { kecamatan: 'Sail', rating: 4.5, jumlah_ulasan: 1340, kelas_rs: 'RS Ibu & Anak', alamat: 'Jl. Ronggowarsito No. 1, Suka Maju, Kec. Sail', telepon: '(0761) 24000' },
  19: { kecamatan: 'Sail', rating: 4.4, jumlah_ulasan: 1150, kelas_rs: 'RS Tipe C', alamat: 'Jl. R.A. Kartini No. 14, Kec. Sail', telepon: '(0761) 36566' },
  20: { kecamatan: 'Pekanbaru Kota', rating: 4.6, jumlah_ulasan: 1980, kelas_rs: 'RS Tipe B', alamat: 'Jl. Jend. Ahmad Yani No. 73, Tanah Datar, Pekanbaru Kota', telepon: '(0761) 21000' },
  21: { kecamatan: 'Pekanbaru Kota', rating: 4.5, jumlah_ulasan: 3120, kelas_rs: 'RS Tipe B Pendidikan', alamat: 'Jl. Diponegoro No. 2, Sumahilang, Pekanbaru Kota', telepon: '(0761) 21618' },
  22: { kecamatan: 'Pekanbaru Kota', rating: 4.2, jumlah_ulasan: 95, kelas_rs: 'Apotek Umum', alamat: 'Jl. Jend. Ahmad Yani, Kec. Pekanbaru Kota' },
  23: { kecamatan: 'Rumbai', rating: 4.6, jumlah_ulasan: 88, kelas_rs: 'Klinik Gigi', alamat: 'Jl. Yos Sudarso, Umban Sari, Kec. Rumbai' },
  24: { kecamatan: 'Rumbai', rating: 4.2, jumlah_ulasan: 54, kelas_rs: 'Apotek Umum', alamat: 'Jl. Yos Sudarso, Umban Sari, Kec. Rumbai' },
  25: { kecamatan: 'Rumbai', rating: 4.5, jumlah_ulasan: 141, kelas_rs: 'Apotek Jaringan', alamat: 'Jl. Yos Sudarso, Umban Sari, Kec. Rumbai' },
  26: { kecamatan: 'Rumbai', rating: 4.3, jumlah_ulasan: 92, kelas_rs: 'Klinik Pratama', alamat: 'Kawasan Kampus Unilak, Umban Sari, Kec. Rumbai' },
  27: { kecamatan: 'Rumbai', rating: 4.1, jumlah_ulasan: 39, kelas_rs: 'Apotek Umum', alamat: 'Umban Sari, Kec. Rumbai' },
  28: { kecamatan: 'Rumbai', rating: 4.2, jumlah_ulasan: 61, kelas_rs: 'Klinik Pratama', alamat: 'Jl. Yos Sudarso, Umban Sari, Kec. Rumbai' },
  29: { kecamatan: 'Rumbai', rating: 4.1, jumlah_ulasan: 47, kelas_rs: 'Apotek Umum', alamat: 'Jl. Yos Sudarso, Sri Meranti, Kec. Rumbai' },
  30: { kecamatan: 'Rumbai', rating: 4.2, jumlah_ulasan: 66, kelas_rs: 'Apotek Umum', alamat: 'Jl. Yos Sudarso, Sri Meranti, Kec. Rumbai' },
  31: { kecamatan: 'Rumbai', rating: 4.6, jumlah_ulasan: 1750, kelas_rs: 'RS Tipe B', alamat: 'Koridor Jl. Yos Sudarso, Sri Meranti, Kec. Rumbai', telepon: '(0761) 8412020' },
  32: { kecamatan: 'Rumbai', rating: 4.2, jumlah_ulasan: 51, kelas_rs: 'Apotek Umum', alamat: 'Jl. Yos Sudarso, Sri Meranti, Kec. Rumbai' },
  33: { kecamatan: 'Binawidya', rating: 4.6, jumlah_ulasan: 2140, kelas_rs: 'RS Tipe C', alamat: 'Jl. HR Soebrantas No. 63, Binawidya / Panam', telepon: '(0761) 6700000' },
  34: { kecamatan: 'Binawidya', rating: 4.3, jumlah_ulasan: 62, kelas_rs: 'Apotek Umum', alamat: 'Jl. HR Soebrantas, Panam, Kec. Binawidya' },
  35: { kecamatan: 'Binawidya', rating: 4.4, jumlah_ulasan: 780, kelas_rs: 'RS Khusus Jiwa Tipe A', alamat: 'Jl. HR Soebrantas KM 12,5, Simpang Baru, Binawidya', telepon: '(0761) 63240' },
  36: { kecamatan: 'Binawidya', rating: 4.5, jumlah_ulasan: 215, kelas_rs: 'Apotek Jaringan', alamat: 'Jl. HR Soebrantas, Panam, Kec. Binawidya', telepon: '(0761) 564393' },
  37: { kecamatan: 'Binawidya', rating: 4.4, jumlah_ulasan: 128, kelas_rs: 'Klinik Pratama', alamat: 'Jl. HR Soebrantas, Simpang Baru, Kec. Binawidya' },
  38: { kecamatan: 'Binawidya', rating: 4.5, jumlah_ulasan: 690, kelas_rs: 'RS Pendidikan Tipe C', alamat: 'Kampus Bina Widya KM 12,5, Simpang Baru, Binawidya', telepon: '(0761) 63266' },
};

const FALLBACK_ROAD_KECAMATAN = {
  1: 'Marpoyan Damai',
  2: 'Bukit Raya',
  3: 'Pekanbaru Kota',
  4: 'Pekanbaru Kota',
  5: 'Marpoyan Damai',
  6: 'Rumbai',
  7: 'Pekanbaru Kota',
  8: 'Rumbai Pesisir',
  9: 'Binawidya',
  10: 'Marpoyan Damai',
};

export function getFeatureLonLat(feature) {
  const geom = feature?.getGeometry?.();
  if (!geom) return null;
  const type = geom.getType();
  if (type === 'Point') {
    return toLonLat(geom.getCoordinates());
  }
  const extent = geom.getExtent();
  const center = [(extent[0] + extent[2]) / 2, (extent[1] + extent[3]) / 2];
  return toLonLat(center);
}

export function inferKecamatanFromCoords(lonLat) {
  if (!lonLat) return 'Pekanbaru';
  const [lon, lat] = lonLat;
  if (lat >= 0.555) return lon >= 101.441 ? 'Rumbai Pesisir' : 'Rumbai';
  if (lon <= 101.412) return 'Binawidya';
  if (lat <= 0.505) return lon >= 101.4555 ? 'Bukit Raya' : 'Marpoyan Damai';
  if (lat >= 0.533) return 'Senapelan';
  if (lon >= 101.454 && lat >= 0.525) return 'Lima Puluh';
  if (lon >= 101.448 && lat < 0.521) return 'Sail';
  return 'Pekanbaru Kota';
}

export function getGoogleMapsUrl(feature) {
  const stored = feature?.get?.('link_gmaps');
  if (stored) {
    try {
      const parsed = new URL(stored);
      if (['http:', 'https:'].includes(parsed.protocol)) return parsed.href;
    } catch {
      // Fallback ke koordinat di bawah
    }
  }
  const lonLat = getFeatureLonLat(feature);
  if (!lonLat) return null;
  const [lon, lat] = lonLat;
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lon.toFixed(6)}`;
}

export function getGoogleMapsDirectionsUrl(feature) {
  const lonLat = getFeatureLonLat(feature);
  if (!lonLat) return null;
  const [lon, lat] = lonLat;
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lon.toFixed(6)}`;
}

export function generateFallbackDescription(feature) {
  const nama = feature.get('nama') || 'Fasilitas Kesehatan';
  const jenis = feature.get('jenis_fasilitas') || 'Fasilitas Kesehatan';
  const kec = feature.get('_kecamatan') || 'Kota Pekanbaru';
  const jam = feature.get('jam_operasional') || 'Normal';
  const kapasitas = feature.get('kapasitas_pelayanan') || 'Sedang';
  const kelengkapan = feature.get('kelengkapan_layanan') || 'Dasar';
  const jarak = feature.get('jarak_jalan_utama');
  const jarakText = jarak != null && jarak !== '' ? ` berjarak sekitar ${jarak} meter dari jalan utama` : '';
  return `${nama} merupakan fasilitas ${jenis.toLowerCase()} di Kecamatan ${kec} dengan jam operasional ${jam}, kapasitas pelayanan ${kapasitas.toLowerCase()}, dan kelengkapan layanan ${kelengkapan.toLowerCase()}${jarakText}.`;
}

export function enrichFeatures(pointFeatures, polygonFeatures, roadFeatures) {
  for (const poly of polygonFeatures) {
    const gid = Number(poly.get('gid'));
    const fb = FALLBACK_ZONE_BY_GID[gid] || {};
    const kec = poly.get('kecamatan') || fb.kecamatan || inferKecamatanFromCoords(getFeatureLonLat(poly));
    const namaArea = poly.get('nama_area') || fb.nama_area || `Zona Kecamatan ${kec}`;
    const deskripsi = poly.get('deskripsi') || fb.deskripsi || `Zona pemetaan layanan kesehatan pada wilayah Kecamatan ${kec}.`;
    poly.set('_kecamatan', kec);
    poly.set('_displayName', namaArea);
    poly.set('_deskripsi', deskripsi);
  }

  for (const road of roadFeatures) {
    const id = Number(road.get('id') ?? road.get('gid'));
    const kec = road.get('kecamatan') || FALLBACK_ROAD_KECAMATAN[id] || inferKecamatanFromCoords(getFeatureLonLat(road));
    road.set('_kecamatan', kec);
  }

  for (const pt of pointFeatures) {
    const gid = Number(pt.get('gid'));
    const fb = FALLBACK_POINT_BY_GID[gid] || {};
    const lonLat = getFeatureLonLat(pt);

    let kec = pt.get('kecamatan');
    if (!kec && fb.kecamatan) kec = fb.kecamatan;
    if (!kec) {
      const coord = pt.getGeometry()?.getCoordinates();
      const containingPoly = coord
        ? polygonFeatures.find((poly) => poly.getGeometry()?.intersectsCoordinate(coord))
        : null;
      kec = containingPoly?.get('_kecamatan') || inferKecamatanFromCoords(lonLat);
    }

    const rawRating = pt.get('rating');
    const rating = rawRating != null && rawRating !== '' ? Number(rawRating) : (fb.rating ?? null);
    const rawUlasan = pt.get('jumlah_ulasan');
    const ulasan = rawUlasan != null && rawUlasan !== '' ? Number(rawUlasan) : (fb.jumlah_ulasan ?? null);

    pt.set('_kecamatan', kec);
    pt.set('_rating', Number.isFinite(rating) ? rating : null);
    pt.set('_jumlahUlasan', Number.isFinite(ulasan) ? ulasan : null);
    pt.set('_kelasRs', pt.get('kelas_rs') || fb.kelas_rs || pt.get('jenis_fasilitas') || '');
    pt.set('_alamat', pt.get('alamat') || fb.alamat || `Kecamatan ${kec}, Kota Pekanbaru`);
    pt.set('_telepon', pt.get('telepon') || fb.telepon || '-');
    pt.set('_deskripsi', pt.get('deskripsi') || generateFallbackDescription(pt));
    pt.set('_gmapsUrl', getGoogleMapsUrl(pt));
    pt.set('_gmapsDirUrl', getGoogleMapsDirectionsUrl(pt));
  }
}

export function haversineKm(lon1, lat1, lon2, lat2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function scoreKapasitas(val) {
  const s = String(val ?? '').toLowerCase();
  if (s === 'tinggi') return 5;
  if (s === 'sedang') return 3.5;
  return 2;
}

function scoreKelengkapan(val) {
  const s = String(val ?? '').toLowerCase();
  if (s === 'lengkap') return 5;
  if (s === 'sedang') return 3.5;
  return 2;
}

function scoreAksesibilitasJalan(val) {
  const s = String(val ?? '').toLowerCase();
  if (s === 'tinggi') return 5;
  if (s === 'sedang') return 3.5;
  return 2;
}

export function getClassFromScore(score) {
  if (score >= 70) return 'Tinggi';
  if (score >= 50) return 'Sedang';
  return 'Rendah';
}

function computeParameterScore(points, roads, luasHa) {
  const total = points.length;
  const rsCount = points.filter((f) => normalizeFacilityType(f.get('jenis_fasilitas')) === 'rumah sakit').length;
  const klinikCount = points.filter((f) => normalizeFacilityType(f.get('jenis_fasilitas')) === 'klinik').length;
  const apotekCount = points.filter((f) => normalizeFacilityType(f.get('jenis_fasilitas')) === 'apotek').length;
  const open24Count = points.filter((f) => String(f.get('jam_operasional') ?? '').toLowerCase().includes('24')).length;

  const rated = points.map((f) => f.get('_rating')).filter((r) => Number.isFinite(r) && r > 0);
  const avgRating = rated.length ? rated.reduce((s, r) => s + r, 0) / rated.length : 0;

  const distances = points
    .map((f) => Number(f.get('jarak_jalan_utama')))
    .filter((d) => Number.isFinite(d) && d >= 0);
  const avgJarakJalan = distances.length ? distances.reduce((s, d) => s + d, 0) / distances.length : 50;

  // Parameter 1: Jumlah & Keragaman Fasilitas (1-5)
  const categoryDiversity = (rsCount > 0 ? 1 : 0) + (klinikCount > 0 ? 1 : 0) + (apotekCount > 0 ? 1 : 0);
  const p1 = Math.min(5, Math.max(1, Number((Math.min(total / 8, 1) * 3.2 + (categoryDiversity / 3) * 1.8).toFixed(1))));

  // Parameter 2: Ketersediaan RS & Layanan 24 Jam (1-5)
  const p2 = rsCount === 0
    ? 1.5
    : Math.min(5, Number((2.2 + Math.min(rsCount, 4) * 0.55 + Math.min(open24Count, 3) * 0.2).toFixed(1)));

  // Parameter 3: Kualitas / Rata-rata Rating (1-5)
  const p3 = avgRating > 0
    ? Math.min(5, Math.max(1, Number((((avgRating - 3.5) / 1.5) * 4 + 1).toFixed(1))))
    : 2.5;

  // Parameter 4: Kelengkapan & Kapasitas Layanan (1-5)
  const avgCap = total
    ? points.reduce((s, f) => s + (scoreKapasitas(f.get('kapasitas_pelayanan')) + scoreKelengkapan(f.get('kelengkapan_layanan'))) / 2, 0) / total
    : 1.5;
  const p4 = Math.min(5, Math.max(1, Number(avgCap.toFixed(1))));

  // Parameter 5: Aksesibilitas Jalan & Kedekatan Jalur Utama (1-5)
  const roadScore = roads.length
    ? roads.reduce((s, r) => s + scoreAksesibilitasJalan(r.get('aksesibilitas')), 0) / roads.length
    : 3;
  const proxScore = avgJarakJalan <= 25 ? 5 : avgJarakJalan <= 60 ? 4 : avgJarakJalan <= 120 ? 3 : 2;
  const p5 = Math.min(5, Math.max(1, Number((roadScore * 0.55 + proxScore * 0.45).toFixed(1))));

  const weighted = (p1 * 0.25 + p2 * 0.25 + p3 * 0.15 + p4 * 0.2 + p5 * 0.15) * 20;
  const score = Math.round(Math.min(100, Math.max(0, weighted)));
  const kelas = getClassFromScore(score);

  return {
    total,
    rsCount,
    klinikCount,
    apotekCount,
    open24Count,
    avgRating: avgRating ? Number(avgRating.toFixed(2)) : null,
    avgJarakJalan: Math.round(avgJarakJalan),
    luasHa: Number(luasHa) || null,
    kepadatanPerKm2: luasHa ? Number(((total / (luasHa / 100))).toFixed(1)) : null,
    score,
    kelas,
    parameters: [
      { label: 'Jumlah & keragaman fasilitas', score: p1 },
      { label: 'Ketersediaan RS & layanan 24 jam', score: p2 },
      { label: 'Rata-rata rating fasilitas', score: p3 },
      { label: 'Kelengkapan & kapasitas layanan', score: p4 },
      { label: 'Aksesibilitas & kedekatan jalan utama', score: p5 },
    ],
  };
}

export function classifyZones(polygonFeatures, pointFeatures, roadFeatures) {
  const results = [];

  for (const poly of polygonFeatures) {
    const geom = poly.getGeometry();
    const kec = poly.get('_kecamatan') || poly.get('kecamatan') || '';

    const insidePoints = pointFeatures.filter((pt) => {
      const coord = pt.getGeometry()?.getCoordinates();
      return Boolean(coord && geom?.intersectsCoordinate(coord));
    });

    const relatedRoads = roadFeatures.filter((road) => (
      String(road.get('_kecamatan') ?? '').toLowerCase() === kec.toLowerCase()
    ));

    const stats = computeParameterScore(insidePoints, relatedRoads, poly.get('luas_ha_survei'));
    const analysis = {
      ...stats,
      gid: poly.get('gid'),
      nama: poly.get('_displayName') || poly.get('nama'),
      kecamatan: kec,
      radiusM: poly.get('radius_m_survei'),
      rentangJarak: poly.get('rentang_jarak'),
      jumlahSurvei: poly.get('jumlah_fasilitas_survei'),
      deskripsi: poly.get('_deskripsi'),
      feature: poly,
    };

    poly.set('_analysis', analysis);
    results.push(analysis);
  }

  return results.sort((a, b) => b.score - a.score);
}

export function summarizeByKecamatan(pointFeatures, polygonFeatures, roadFeatures) {
  const kecMap = new Map();

  const ensure = (name) => {
    const key = name || 'Lainnya';
    if (!kecMap.has(key)) {
      kecMap.set(key, { kecamatan: key, points: [], polygons: [], roads: [] });
    }
    return kecMap.get(key);
  };

  for (const pt of pointFeatures) ensure(pt.get('_kecamatan')).points.push(pt);
  for (const poly of polygonFeatures) ensure(poly.get('_kecamatan')).polygons.push(poly);
  for (const road of roadFeatures) ensure(road.get('_kecamatan')).roads.push(road);

  const summaries = [];
  for (const entry of kecMap.values()) {
    const totalLuas = entry.polygons.reduce((s, p) => s + (Number(p.get('luas_ha_survei')) || 0), 0);
    const totalRoadKm = entry.roads.reduce((s, r) => s + (Number(r.get('panjang_km_survei')) || 0), 0);
    const stats = computeParameterScore(entry.points, entry.roads, totalLuas || null);
    const rsRated = entry.points
      .filter((f) => normalizeFacilityType(f.get('jenis_fasilitas')) === 'rumah sakit')
      .map((f) => f.get('_rating'))
      .filter((r) => Number.isFinite(r) && r > 0);
    const avgRsRating = rsRated.length ? Number((rsRated.reduce((s, r) => s + r, 0) / rsRated.length).toFixed(2)) : null;

    summaries.push({
      kecamatan: entry.kecamatan,
      ...stats,
      avgRsRating,
      polygonCount: entry.polygons.length,
      roadCount: entry.roads.length,
      totalRoadKm: Number(totalRoadKm.toFixed(2)),
    });
  }

  return summaries.sort((a, b) => b.total - a.total || b.score - a.score);
}

export function recommendFacilities(originLonLat, pointFeatures, { facilityType = 'all', maxResults = 5 } = {}) {
  if (!originLonLat) return [];
  const [oLon, oLat] = originLonLat;

  const candidates = pointFeatures.filter((feature) => {
    if (!facilityType || facilityType === 'all') return true;
    return normalizeFacilityType(feature.get('jenis_fasilitas')) === facilityType;
  });

  const ranked = candidates
    .map((feature) => {
      const lonLat = getFeatureLonLat(feature);
      if (!lonLat) return null;
      const [lon, lat] = lonLat;
      const distanceKm = haversineKm(oLon, oLat, lon, lat);

      // Weighted spatial suitability score (0 - 100)
      const distScore = Math.max(0, 100 * Math.exp(-distanceKm / 4.2));
      const rating = feature.get('_rating') ?? 4.0;
      const ratingScore = Math.min(100, Math.max(0, (rating / 5) * 100));
      const serviceScore =
        ((scoreKapasitas(feature.get('kapasitas_pelayanan')) +
          scoreKelengkapan(feature.get('kelengkapan_layanan'))) / 10) * 100;
      const is24h = String(feature.get('jam_operasional') ?? '').toLowerCase().includes('24');
      const openScore = is24h ? 100 : String(feature.get('jam_operasional') ?? '').toLowerCase() === 'normal' ? 65 : 35;

      const totalScore = Math.round(
        distScore * 0.45 + ratingScore * 0.25 + serviceScore * 0.20 + openScore * 0.10,
      );

      const reasons = [];
      if (distanceKm <= 1.5) reasons.push('Sangat dekat');
      else if (distanceKm <= 3.5) reasons.push('Jarak terjangkau');
      if (rating >= 4.5) reasons.push(`Rating ★ ${rating.toFixed(1)}`);
      if (is24h) reasons.push('Buka 24 Jam');
      if (String(feature.get('kelengkapan_layanan') ?? '').toLowerCase() === 'lengkap') {
        reasons.push('Layanan Lengkap');
      }

      return {
        feature,
        lonLat,
        distanceKm,
        rating,
        totalScore,
        reasonText: reasons.slice(0, 3).join(' • ') || 'Opsi terdekat di area ini',
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.totalScore - a.totalScore || a.distanceKm - b.distanceKm)
    .slice(0, maxResults);

  return ranked;
}

export function getPriorityAreaRecommendations(wilayahSummaries) {
  return wilayahSummaries
    .map((w) => {
      const issues = [];
      if (w.rsCount === 0) issues.push('Belum terdapat Rumah Sakit 24 jam di wilayah ini');
      if (w.klinikCount === 0) issues.push('Belum tercatat Klinik Pratama pendukung');
      if (w.apotekCount === 0) issues.push('Belum tercatat Apotek mandiri di data survei');
      if (w.total <= 2) issues.push(`Jumlah fasilitas terdata masih sangat minim (${w.total} lokasi)`);
      if (w.avgJarakJalan > 80) issues.push(`Rata-rata jarak ke jalan utama relatif jauh (${w.avgJarakJalan} m)`);

      let priority = 'Optimal';
      let recommendation = 'Pertahankan mutu layanan dan perbarui data kapasitas secara berkala.';
      if (w.kelas === 'Rendah' || (w.rsCount === 0 && w.total <= 6)) {
        priority = 'Prioritas Tinggi';
        recommendation = w.rsCount === 0
          ? 'Disarankan penambahan Rumah Sakit atau Klinik Rawat Inap 24 Jam untuk memperpendek waktu rujukan.'
          : 'Disarankan penambahan klinik pratama & apotek untuk memeratakan layanan primer.';
      } else if (w.kelas === 'Sedang' || w.rsCount === 0) {
        priority = 'Prioritas Menengah';
        recommendation = w.rsCount === 0
          ? 'Sudah cukup banyak klinik/apotek, namun perlu akses rujukan RS terdekat atau peningkatan klinik menjadi 24 jam.'
          : 'Perkuat konektivitas jalan akses dan tambah fasilitas primer di area permukiman padat.';
      }

      return {
        ...w,
        priority,
        issues: issues.length ? issues : ['Sebaran fasilitas dan akses jalan sudah cukup baik'],
        recommendation,
      };
    })
    .sort((a, b) => a.score - b.score || a.rsCount - b.rsCount);
}
