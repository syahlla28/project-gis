import './style.css';
import { Feature, Map as OlMap, View } from 'ol';
import TileLayer from 'ol/layer/Tile';
import OSM from 'ol/source/OSM';
import { Cluster, Vector as VectorSource } from 'ol/source.js';
import VectorLayer from 'ol/layer/Vector';
import GeoJSON from 'ol/format/GeoJSON.js';
import { Circle as CircleGeom, LineString, Point } from 'ol/geom.js';
import { fromLonLat, toLonLat } from 'ol/proj.js';
import { Circle as CircleStyle, Fill, Stroke, Style } from 'ol/style.js';
import {
  CLASSIFICATION_META,
  FACILITY_META,
  createRatingBadge,
  getClusterStyle,
  getFacilityPointStyle,
  getRecommendationLineStyle,
  getRecommendationOriginStyle,
  getRecommendationRadiusStyle,
  getRecommendationRankStyle,
  getRoadStyle,
  getZonePolygonStyle,
  normalizeFacilityType,
} from './icons.js';
import {
  classifyZones,
  enrichFeatures,
  getFeatureLonLat,
  getGoogleMapsDirectionsUrl,
  getGoogleMapsUrl,
  recommendFacilities,
  summarizeByKecamatan,
} from './analysis.js';

export const tableConfigs = [
  {
    table: 'spatial_point',
    idColumn: 'gid',
    geometryColumn: import.meta.env.VITE_SPATIAL_POINT_GEOMETRY_COLUMN || 'geom',
    fields: [
      'gid',
      'source_id',
      'nama',
      'jenis_fasilitas',
      'kecamatan',
      'kelas_rs',
      'rating',
      'jumlah_ulasan',
      'kapasitas_pelayanan',
      'jam_operasional',
      'kelengkapan_layanan',
      'jarak_jalan_utama',
      'alamat',
      'telepon',
      'deskripsi',
      'link_gmaps',
      'foto',
    ],
    titleField: 'nama',
  },
  {
    table: 'spatial_polyline',
    idColumn: 'id',
    geometryColumn: import.meta.env.VITE_SPATIAL_POLYLINE_GEOMETRY_COLUMN || 'geom',
    fields: [
      'id',
      'source_id',
      'nama',
      'nama_jalan',
      'kecamatan',
      'kelas_jalan',
      'kondisi',
      'panjang_km_survei',
      'aksesibilitas',
    ],
    titleField: 'nama_jalan',
  },
  {
    table: 'spatial_polygon',
    idColumn: 'gid',
    geometryColumn: import.meta.env.VITE_SPATIAL_POLYGON_GEOMETRY_COLUMN || 'geom',
    fields: [
      'gid',
      'source_id',
      'nama',
      'nama_area',
      'kecamatan',
      'zona',
      'radius_m_survei',
      'luas_ha_survei',
      'rentang_jarak',
      'jumlah_fasilitas_survei',
      'deskripsi',
    ],
    titleField: 'nama_area',
  },
];

// Tracks actual DB columns observed from Supabase `select=*` so CRUD never fails before migration
export const tableColumnsDetected = new Map();

// Filter & analysis state
const filterState = {
  facilityTypes: new Set(['rumah sakit', 'klinik', 'apotek', 'lainnya']),
  kecamatan: '',
  minRating: 0,
  jamOperasional: '',
  searchQuery: '',
  clusteringEnabled: false,
  clusterDistance: 48,
  classificationEnabled: true,
  pickRecommendMode: false,
  recommendOrigin: null,
  recommendTargetType: 'all',
  recommendedIds: new Set(),
};

let selectedPointGid = null;

const dataListeners = new Set();
export function onDataUpdated(listener) {
  dataListeners.add(listener);
  return () => dataListeners.delete(listener);
}

// Raw Supabase data sources (kept intact for CRUD, Dashboard, and filtering)
const rawPointSource = new VectorSource();
const rawPolylineSource = new VectorSource();
const rawPolygonSource = new VectorSource();

// Filtered point source (feeds Cluster source when clustering is ON)
const filteredPointSource = new VectorSource();
const clusterSource = new Cluster({
  distance: filterState.clusterDistance,
  minDistance: 20,
  source: filteredPointSource,
});

const polygonLayer = new VectorLayer({
  source: rawPolygonSource,
  style: (feature) => getZonePolygonStyle(feature, {
    classificationEnabled: filterState.classificationEnabled,
    selectedKecamatan: filterState.kecamatan,
  }),
  zIndex: 4,
});

const polylineLayer = new VectorLayer({
  source: rawPolylineSource,
  style: (feature) => {
    if (filterState.kecamatan) {
      const kec = String(feature.get('_kecamatan') ?? '').toLowerCase();
      if (kec !== filterState.kecamatan.toLowerCase()) return undefined;
    }
    return getRoadStyle(feature);
  },
  zIndex: 6,
});

const pointLayer = new VectorLayer({
  source: rawPointSource,
  style: (feature) => {
    if (!matchesPointFilter(feature)) return undefined;
    const isSelected = selectedPointGid != null && String(feature.get('gid')) === String(selectedPointGid);
    const isHighlighted = filterState.recommendedIds.has(String(feature.get('gid')));
    return getFacilityPointStyle(feature, {
      highlighted: isSelected || isHighlighted,
      label: isSelected ? (feature.get('nama') || '') : '',
    });
  },
  zIndex: 12,
});

const clusterLayer = new VectorLayer({
  source: clusterSource,
  style: (feature) => getClusterStyle(feature),
  visible: false,
  zIndex: 15,
});

const recommendationSource = new VectorSource();
const recommendationLayer = new VectorLayer({
  source: recommendationSource,
  zIndex: 18,
});

const selectedHighlightSource = new VectorSource();
const selectedHighlightLayer = new VectorLayer({
  source: selectedHighlightSource,
  style: (feature) => {
    const geomType = feature.getGeometry()?.getType();
    if (geomType === 'Point') {
      return [
        new Style({
          image: new CircleStyle({
            radius: 22,
            fill: new Fill({ color: 'rgba(8, 126, 117, 0.16)' }),
          }),
        }),
        new Style({
          image: new CircleStyle({
            radius: 12,
            fill: new Fill({ color: 'rgba(8, 126, 117, 0.24)' }),
            stroke: new Stroke({ color: '#087e75', width: 2.5 }),
          }),
        }),
      ];
    }
    if (geomType === 'LineString' || geomType === 'MultiLineString') {
      return [
        new Style({
          stroke: new Stroke({ color: '#ffffff', width: 9, lineCap: 'round' }),
        }),
        new Style({
          stroke: new Stroke({ color: '#087e75', width: 5, lineCap: 'round' }),
        }),
      ];
    }
    return [
      new Style({
        stroke: new Stroke({ color: '#ffffff', width: 6 }),
      }),
      new Style({
        fill: new Fill({ color: 'rgba(8, 126, 117, 0.10)' }),
        stroke: new Stroke({ color: '#087e75', width: 3.5 }),
      }),
    ];
  },
  zIndex: 11,
});

export const databaseLayers = new Map([
  ['spatial_polygon', polygonLayer],
  ['spatial_polyline', polylineLayer],
  ['spatial_point', pointLayer],
]);

// Map & Floating Detail Card setup (always stays in bounds, never clipped at top/edges)
const container = document.getElementById('popup');
const contentElement = document.getElementById('popup-content');
const closer = document.getElementById('popup-closer');
const statusElement = document.getElementById('data-status');

function closeDetailCard() {
  container.hidden = true;
  selectedPointGid = null;
  selectedHighlightSource.clear();
  pointLayer.changed();
}

function openDetailCard({ geometry = null, pointGid = null } = {}) {
  container.hidden = false;
  container.scrollTop = 0;
  selectedPointGid = pointGid;
  selectedHighlightSource.clear();
  if (geometry) {
    selectedHighlightSource.addFeature(new Feature({ geometry: geometry.clone() }));
  }
  pointLayer.changed();
}

export const map = new OlMap({
  target: 'map',
  layers: [
    new TileLayer({ source: new OSM() }),
    polygonLayer,
    polylineLayer,
    selectedHighlightLayer,
    pointLayer,
    clusterLayer,
    recommendationLayer,
  ],
  view: new View({
    center: fromLonLat([101.438309, 0.520440]),
    zoom: 12,
  }),
});

// Set legend & filter pin icons from icons.js
function populateStaticIcons() {
  const iconPairs = [
    ['filter-icon-rs', FACILITY_META['rumah sakit'].iconUrl],
    ['filter-icon-klinik', FACILITY_META.klinik.iconUrl],
    ['filter-icon-apotek', FACILITY_META.apotek.iconUrl],
    ['legend-icon-rs', FACILITY_META['rumah sakit'].iconUrl],
    ['legend-icon-klinik', FACILITY_META.klinik.iconUrl],
    ['legend-icon-apotek', FACILITY_META.apotek.iconUrl],
  ];
  for (const [id, src] of iconPairs) {
    const el = document.getElementById(id);
    if (el) el.src = src;
  }
}
populateStaticIcons();

export function matchesPointFilter(feature) {
  const typeKey = normalizeFacilityType(feature.get('jenis_fasilitas'));
  if (!filterState.facilityTypes.has(typeKey)) return false;

  if (filterState.kecamatan) {
    const kec = String(feature.get('_kecamatan') ?? '').toLowerCase();
    if (kec !== filterState.kecamatan.toLowerCase()) return false;
  }

  if (filterState.minRating > 0) {
    const r = Number(feature.get('_rating') ?? 0);
    if (!Number.isFinite(r) || r < filterState.minRating) return false;
  }

  if (filterState.jamOperasional) {
    const jam = String(feature.get('jam_operasional') ?? '').toLowerCase();
    if (jam !== filterState.jamOperasional.toLowerCase()) return false;
  }

  if (filterState.searchQuery) {
    const q = filterState.searchQuery.toLocaleLowerCase('id');
    const haystack = [
      feature.get('nama'),
      feature.get('jenis_fasilitas'),
      feature.get('_kecamatan'),
      feature.get('_alamat'),
      feature.get('_kelasRs'),
      feature.get('_deskripsi'),
      feature.get('kelengkapan_layanan'),
    ]
      .filter(Boolean)
      .join(' ')
      .toLocaleLowerCase('id');
    if (!haystack.includes(q)) return false;
  }

  return true;
}

function syncFilteredPointSource() {
  const allPoints = rawPointSource.getFeatures();
  const filtered = allPoints.filter(matchesPointFilter);
  filteredPointSource.clear(true);
  filteredPointSource.addFeatures(filtered);
}

function syncPointVisibility() {
  const pointLayerChecked = document.querySelector('input[data-layer="spatial_point"]')?.checked ?? true;
  pointLayer.setVisible(pointLayerChecked && !filterState.clusteringEnabled);
  clusterLayer.setVisible(pointLayerChecked && filterState.clusteringEnabled);
}

function updateSidebarCountsAndFilters() {
  const allPoints = rawPointSource.getFeatures();
  const allLines = rawPolylineSource.getFeatures();
  const allPolys = rawPolygonSource.getFeatures();

  // Base counts scoped by active kecamatan/rating/jam/search (excluding category checkbox so user always sees how many exist in each category!)
  const matchesNonCategory = (feature) => {
    if (filterState.kecamatan) {
      const kec = String(feature.get('_kecamatan') ?? '').toLowerCase();
      if (kec !== filterState.kecamatan.toLowerCase()) return false;
    }
    if (filterState.minRating > 0) {
      const r = Number(feature.get('_rating') ?? 0);
      if (!Number.isFinite(r) || r < filterState.minRating) return false;
    }
    if (filterState.jamOperasional) {
      const jam = String(feature.get('jam_operasional') ?? '').toLowerCase();
      if (jam !== filterState.jamOperasional.toLowerCase()) return false;
    }
    if (filterState.searchQuery) {
      const q = filterState.searchQuery.toLocaleLowerCase('id');
      const text = [feature.get('nama'), feature.get('_alamat'), feature.get('_kecamatan'), feature.get('jenis_fasilitas')]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase('id');
      if (!text.includes(q)) return false;
    }
    return true;
  };

  const scopedPoints = allPoints.filter(matchesNonCategory);
  const visiblePoints = allPoints.filter(matchesPointFilter);

  const rsCount = scopedPoints.filter((f) => normalizeFacilityType(f.get('jenis_fasilitas')) === 'rumah sakit').length;
  const klinikCount = scopedPoints.filter((f) => normalizeFacilityType(f.get('jenis_fasilitas')) === 'klinik').length;
  const apotekCount = scopedPoints.filter((f) => normalizeFacilityType(f.get('jenis_fasilitas')) === 'apotek').length;

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val);
  };

  setText('count-layer-point', visiblePoints.length);
  setText('count-layer-polyline', allLines.length);
  setText('count-layer-polygon', allPolys.length);
  setText('count-cat-rs', rsCount);
  setText('count-cat-klinik', klinikCount);
  setText('count-cat-apotek', apotekCount);

  // Update Home page live summary cards
  setText('home-stat-faskes', `${allPoints.length} Fasilitas Kesehatan (${rsCount} RS, ${klinikCount} Klinik, ${apotekCount} Apotek)`);
  const wilayahList = summarizeByKecamatan(allPoints, allPolys, allLines);
  setText('home-stat-wilayah', `${wilayahList.length} Kecamatan & ${allPolys.length} Zona Terklasifikasi`);

  // Update Kecamatan dropdown options (preserve selection)
  const kecSelect = document.getElementById('filter-kecamatan');
  if (kecSelect) {
    const prev = filterState.kecamatan;
    kecSelect.replaceChildren();
    const allOpt = document.createElement('option');
    allOpt.value = '';
    allOpt.textContent = `Semua kecamatan (${allPoints.length})`;
    kecSelect.append(allOpt);
    for (const w of wilayahList) {
      const opt = document.createElement('option');
      opt.value = w.kecamatan;
      opt.textContent = `${w.kecamatan} (${w.total})`;
      kecSelect.append(opt);
    }
    kecSelect.value = prev;
  }

  // Update Wilayah mini-card if a Kecamatan is selected
  const miniCard = document.getElementById('wilayah-summary-card');
  if (miniCard) {
    if (!filterState.kecamatan) {
      miniCard.hidden = true;
    } else {
      const w = wilayahList.find((item) => item.kecamatan.toLowerCase() === filterState.kecamatan.toLowerCase());
      if (w) {
        const tier = CLASSIFICATION_META[w.kelas] || CLASSIFICATION_META.Sedang;
        miniCard.hidden = false;
        miniCard.replaceChildren();

        const top = document.createElement('div');
        top.className = 'wilayah-mini-top';
        const title = document.createElement('strong');
        title.textContent = `Kec. ${w.kecamatan}`;
        const pill = document.createElement('span');
        pill.className = 'class-pill';
        pill.style.background = tier.badgeBg;
        pill.style.color = tier.badgeText;
        pill.textContent = `Skor ${w.score} • ${w.kelas}`;
        top.append(title, pill);

        const detail = document.createElement('p');
        detail.textContent = `${w.rsCount} RS • ${w.klinikCount} Klinik • ${w.apotekCount} Apotek${w.avgRating ? ` • ★ ${w.avgRating.toFixed(1)}` : ''}`;
        miniCard.append(top, detail);
      } else {
        miniCard.hidden = true;
      }
    }
  }

  // Update Classification Summary pills in sidebar
  const classSummary = document.getElementById('classification-summary');
  if (classSummary) {
    const zoneStats = allPolys.map((p) => p.get('_analysis')).filter(Boolean);
    const high = zoneStats.filter((z) => z.kelas === 'Tinggi').length;
    const mid = zoneStats.filter((z) => z.kelas === 'Sedang').length;
    const low = zoneStats.filter((z) => z.kelas === 'Rendah').length;
    classSummary.replaceChildren();
    [
      { label: `Tinggi: ${high}`, cls: 'Tinggi' },
      { label: `Sedang: ${mid}`, cls: 'Sedang' },
      { label: `Rendah: ${low}`, cls: 'Rendah' },
    ].forEach(({ label, cls }) => {
      const span = document.createElement('span');
      span.className = 'class-pill';
      span.style.background = CLASSIFICATION_META[cls].badgeBg;
      span.style.color = CLASSIFICATION_META[cls].badgeText;
      span.textContent = label;
      classSummary.append(span);
    });
  }
}

function renderSearchResultsDropdown() {
  const resultsEl = document.getElementById('map-search-results');
  if (!resultsEl) return;

  const q = filterState.searchQuery.trim();
  if (!q) {
    resultsEl.hidden = true;
    resultsEl.replaceChildren();
    return;
  }

  const matches = rawPointSource.getFeatures().filter(matchesPointFilter).slice(0, 8);
  resultsEl.hidden = false;
  resultsEl.replaceChildren();

  if (matches.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'search-empty';
    empty.textContent = 'Tidak ditemukan fasilitas yang cocok.';
    resultsEl.append(empty);
    return;
  }

  for (const feature of matches) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'search-result-item';
    const meta = FACILITY_META[normalizeFacilityType(feature.get('jenis_fasilitas'))] || FACILITY_META.lainnya;

    const icon = document.createElement('img');
    icon.src = meta.iconUrl;
    icon.alt = '';
    icon.className = 'mini-pin-icon';

    const info = document.createElement('div');
    info.className = 'search-result-info';
    const name = document.createElement('strong');
    name.textContent = feature.get('nama') || 'Tanpa nama';
    const sub = document.createElement('span');
    const rating = feature.get('_rating');
    sub.textContent = `${meta.label} • Kec. ${feature.get('_kecamatan') || '-'}${rating ? ` • ★ ${rating.toFixed(1)}` : ''}`;
    info.append(name, sub);

    btn.append(icon, info);
    btn.addEventListener('click', () => {
      focusFeatureOnMap(feature);
      closeMobileSidebar();
    });
    resultsEl.append(btn);
  }
}

export function applyMapFilters({ fitToKecamatan = false } = {}) {
  syncFilteredPointSource();
  syncPointVisibility();
  pointLayer.changed();
  polylineLayer.changed();
  polygonLayer.changed();
  updateSidebarCountsAndFilters();
  renderSearchResultsDropdown();

  if (fitToKecamatan && filterState.kecamatan) {
    fitViewToKecamatan(filterState.kecamatan);
  }
}

function fitViewToKecamatan(kecamatan) {
  const matching = [
    ...rawPointSource.getFeatures(),
    ...rawPolygonSource.getFeatures(),
  ].filter((f) => String(f.get('_kecamatan') ?? '').toLowerCase() === kecamatan.toLowerCase());

  if (matching.length === 0) return;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const f of matching) {
    const ext = f.getGeometry()?.getExtent();
    if (!ext) continue;
    minX = Math.min(minX, ext[0]);
    minY = Math.min(minY, ext[1]);
    maxX = Math.max(maxX, ext[2]);
    maxY = Math.max(maxY, ext[3]);
  }
  if (!Number.isFinite(minX)) return;
  const size = map.getSize();
  if (!size) return;
  map.getView().fit([minX, minY, maxX, maxY], {
    size,
    padding: [56, 56, 56, 56],
    maxZoom: 15,
    duration: 450,
  });
}

export function refreshAllDerivedViews() {
  const points = rawPointSource.getFeatures();
  const polygons = rawPolygonSource.getFeatures();
  const roads = rawPolylineSource.getFeatures();

  enrichFeatures(points, polygons, roads);
  classifyZones(polygons, points, roads);
  applyMapFilters();

  if (filterState.recommendOrigin) {
    runSpatialRecommendation(filterState.recommendOrigin, { panToOrigin: false });
  }

  for (const listener of dataListeners) {
    try {
      listener();
    } catch (error) {
      console.error('Error pada data listener:', error);
    }
  }
}

// ============================================================================
// POPUP RENDERING (Point, Zona Kecamatan, Jalan, dan Cluster)
// ============================================================================
export function getSafeImageUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value, window.location.href);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function createInfoRow(label, value) {
  const row = document.createElement('div');
  row.className = 'popup-info-row';
  const dt = document.createElement('span');
  dt.className = 'popup-info-label';
  dt.textContent = label;
  const dd = document.createElement('strong');
  dd.className = 'popup-info-value';
  dd.textContent = String(value ?? '-');
  row.append(dt, dd);
  return row;
}

function renderPointPopup(feature) {
  const typeKey = normalizeFacilityType(feature.get('jenis_fasilitas'));
  const meta = FACILITY_META[typeKey] || FACILITY_META.lainnya;

  const badgeRow = document.createElement('div');
  badgeRow.className = 'popup-badges';
  const catBadge = document.createElement('span');
  catBadge.className = 'popup-pill';
  catBadge.style.background = meta.softBg;
  catBadge.style.color = meta.color;
  catBadge.style.borderColor = meta.borderColor;
  catBadge.textContent = feature.get('jenis_fasilitas') || meta.label;
  badgeRow.append(catBadge);

  const kec = feature.get('_kecamatan');
  if (kec) {
    const kecBadge = document.createElement('span');
    kecBadge.className = 'popup-pill popup-pill-neutral';
    kecBadge.textContent = `Kec. ${kec}`;
    badgeRow.append(kecBadge);
  }

  const kelasRs = feature.get('_kelasRs');
  if (kelasRs && kelasRs.toLowerCase() !== (feature.get('jenis_fasilitas') || '').toLowerCase()) {
    const kelasBadge = document.createElement('span');
    kelasBadge.className = 'popup-pill popup-pill-neutral';
    kelasBadge.textContent = kelasRs;
    badgeRow.append(kelasBadge);
  }
  contentElement.append(badgeRow);

  const title = document.createElement('h3');
  title.textContent = feature.get('nama') || 'Fasilitas Kesehatan';
  contentElement.append(title);

  // Star Rating row
  const ratingWrap = document.createElement('div');
  ratingWrap.className = 'popup-rating-row';
  ratingWrap.append(createRatingBadge(feature.get('_rating'), feature.get('_jumlahUlasan')));
  contentElement.append(ratingWrap);

  // Photo (supports both Supabase Storage URLs and local public/images/... paths)
  const rawFoto = feature.get('foto');
  if (rawFoto && String(rawFoto).trim().toLowerCase() !== 'images/default.jpg') {
    const imageUrl = getSafeImageUrl(rawFoto);
    if (imageUrl) {
      const photoLink = document.createElement('a');
      photoLink.href = imageUrl;
      photoLink.target = '_blank';
      photoLink.rel = 'noopener noreferrer';
      photoLink.title = 'Buka foto ukuran penuh';

      const image = document.createElement('img');
      image.src = imageUrl;
      image.alt = feature.get('nama') || 'Foto fasilitas';
      image.loading = 'lazy';
      image.className = 'popup-photo';
      image.addEventListener('error', () => photoLink.remove());
      photoLink.append(image);
      contentElement.append(photoLink);
    }
  }

  // Rich description box
  const desc = feature.get('_deskripsi');
  if (desc) {
    const descBox = document.createElement('p');
    descBox.className = 'popup-description';
    descBox.textContent = desc;
    contentElement.append(descBox);
  }

  // Structured details
  const detailsGrid = document.createElement('div');
  detailsGrid.className = 'popup-info-grid';
  detailsGrid.append(
    createInfoRow('Alamat', feature.get('_alamat') || '-'),
    createInfoRow('Jam Operasional', feature.get('jam_operasional') || '-'),
    createInfoRow('Kapasitas', feature.get('kapasitas_pelayanan') || '-'),
    createInfoRow('Kelengkapan', feature.get('kelengkapan_layanan') || '-'),
    createInfoRow(
      'Jarak Jalan Utama',
      feature.get('jarak_jalan_utama') != null ? `${feature.get('jarak_jalan_utama')} m` : '-',
    ),
    createInfoRow('Telepon', feature.get('_telepon') || '-'),
  );
  contentElement.append(detailsGrid);

  // Action buttons: Google Maps + Directions
  const gmapsUrl = feature.get('_gmapsUrl') || getGoogleMapsUrl(feature);
  const dirUrl = feature.get('_gmapsDirUrl') || getGoogleMapsDirectionsUrl(feature);
  if (gmapsUrl || dirUrl) {
    const actions = document.createElement('div');
    actions.className = 'popup-actions';
    if (gmapsUrl) {
      const link = document.createElement('a');
      link.href = gmapsUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.className = 'button button-primary button-small';
      link.textContent = 'Buka Google Maps ↗';
      actions.append(link);
    }
    if (dirUrl) {
      const dirLink = document.createElement('a');
      dirLink.href = dirUrl;
      dirLink.target = '_blank';
      dirLink.rel = 'noopener noreferrer';
      dirLink.className = 'button button-secondary button-small';
      dirLink.textContent = 'Petunjuk Arah';
      actions.append(dirLink);
    }
    contentElement.append(actions);
  }
}

function renderPolygonPopup(feature) {
  const analysis = feature.get('_analysis');
  const tier = CLASSIFICATION_META[analysis?.kelas || 'Sedang'];

  const eyebrow = document.createElement('p');
  eyebrow.className = 'popup-eyebrow';
  eyebrow.textContent = `ZONA KECAMATAN • ${(feature.get('_kecamatan') || '').toUpperCase()}`;
  contentElement.append(eyebrow);

  const title = document.createElement('h3');
  title.textContent = feature.get('_displayName') || feature.get('nama') || 'Zona Kecamatan';
  contentElement.append(title);

  if (analysis) {
    const scoreBanner = document.createElement('div');
    scoreBanner.className = 'popup-score-banner';

    const scoreNum = document.createElement('span');
    scoreNum.className = 'popup-score-number';
    scoreNum.style.color = tier.stroke;
    scoreNum.textContent = String(analysis.score);

    const scoreMeta = document.createElement('div');
    const pill = document.createElement('span');
    pill.className = 'class-pill';
    pill.style.background = tier.badgeBg;
    pill.style.color = tier.badgeText;
    pill.textContent = analysis.kelas;
    const sub = document.createElement('small');
    sub.textContent = 'Indeks Layanan Kesehatan (0–100)';
    scoreMeta.append(pill, sub);
    scoreBanner.append(scoreNum, scoreMeta);
    contentElement.append(scoreBanner);

    const grid = document.createElement('div');
    grid.className = 'popup-info-grid';
    grid.append(
      createInfoRow('Fasilitas di Zona', `${analysis.rsCount} RS, ${analysis.klinikCount} Klinik, ${analysis.apotekCount} Apotek`),
      createInfoRow('Rata-rata Rating', analysis.avgRating ? `★ ${analysis.avgRating.toFixed(1)}` : '-'),
      createInfoRow('Radius Survei', feature.get('radius_m_survei') ? `${feature.get('radius_m_survei')} m` : '-'),
      createInfoRow('Luas Zona', feature.get('luas_ha_survei') ? `${feature.get('luas_ha_survei')} ha` : '-'),
    );
    contentElement.append(grid);

    // Parameter bars (1 - 5) inspired by WebGIS index card
    const paramHeading = document.createElement('p');
    paramHeading.className = 'popup-param-heading';
    paramHeading.textContent = 'Skor Parameter (1–5)';
    contentElement.append(paramHeading);

    const paramList = document.createElement('div');
    paramList.className = 'param-bars';
    for (const p of analysis.parameters) {
      const row = document.createElement('div');
      row.className = 'param-row';
      const lbl = document.createElement('span');
      lbl.textContent = p.label;
      const track = document.createElement('div');
      track.className = 'param-track';
      const fill = document.createElement('div');
      fill.className = 'param-fill';
      fill.style.width = `${(p.score / 5) * 100}%`;
      fill.style.background = tier.barColor;
      track.append(fill);
      const val = document.createElement('strong');
      val.textContent = p.score.toFixed(1);
      row.append(lbl, track, val);
      paramList.append(row);
    }
    contentElement.append(paramList);
  }

  const desc = feature.get('_deskripsi');
  if (desc) {
    const descBox = document.createElement('p');
    descBox.className = 'popup-description';
    descBox.textContent = desc;
    contentElement.append(descBox);
  }
}

function renderRoadPopup(feature) {
  const eyebrow = document.createElement('p');
  eyebrow.className = 'popup-eyebrow';
  eyebrow.textContent = `JARINGAN JALAN • KEC. ${(feature.get('_kecamatan') || '-').toUpperCase()}`;
  contentElement.append(eyebrow);

  const title = document.createElement('h3');
  title.textContent = feature.get('nama_jalan') || feature.get('nama') || 'Ruas Jalan';
  contentElement.append(title);

  const grid = document.createElement('div');
  grid.className = 'popup-info-grid';
  grid.append(
    createInfoRow('Kode / Nama Survei', feature.get('nama') || '-'),
    createInfoRow('Kelas Jalan', feature.get('kelas_jalan') || '-'),
    createInfoRow('Kondisi Jalan', feature.get('kondisi') || '-'),
    createInfoRow('Panjang Survei', feature.get('panjang_km_survei') != null ? `${feature.get('panjang_km_survei')} km` : '-'),
    createInfoRow('Aksesibilitas', feature.get('aksesibilitas') || '-'),
  );
  contentElement.append(grid);
}

function renderClusterPopup(members, coordinate) {
  const eyebrow = document.createElement('p');
  eyebrow.className = 'popup-eyebrow';
  eyebrow.textContent = `CLUSTERING SPASIAL • ${members.length} FASILITAS`;
  contentElement.append(eyebrow);

  const rs = members.filter((f) => normalizeFacilityType(f.get('jenis_fasilitas')) === 'rumah sakit').length;
  const klinik = members.filter((f) => normalizeFacilityType(f.get('jenis_fasilitas')) === 'klinik').length;
  const apotek = members.filter((f) => normalizeFacilityType(f.get('jenis_fasilitas')) === 'apotek').length;

  const title = document.createElement('h3');
  title.textContent = `Klaster ${members.length} Fasilitas Kesehatan`;
  contentElement.append(title);

  const summary = document.createElement('p');
  summary.className = 'popup-description';
  summary.textContent = `Terdiri dari ${rs} Rumah Sakit, ${klinik} Klinik, dan ${apotek} Apotek. Klik salah satu lokasi untuk membuka detailnya.`;
  contentElement.append(summary);

  const list = document.createElement('div');
  list.className = 'cluster-popup-list';
  for (const item of members.slice(0, 8)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cluster-member-btn';
    const meta = FACILITY_META[normalizeFacilityType(item.get('jenis_fasilitas'))] || FACILITY_META.lainnya;
    const icon = document.createElement('img');
    icon.src = meta.iconUrl;
    icon.alt = '';
    icon.className = 'mini-pin-icon';
    const label = document.createElement('span');
    const r = item.get('_rating');
    label.textContent = `${item.get('nama')}${r ? ` (★ ${r.toFixed(1)})` : ''}`;
    btn.append(icon, label);
    btn.addEventListener('click', () => {
      const targetCoord = item.getGeometry()?.getCoordinates();
      if (targetCoord) {
        zoomToGeometry(item.getGeometry());
        showFeature(item, targetCoord);
      }
    });
    list.append(btn);
  }
  if (members.length > 8) {
    const more = document.createElement('small');
    more.textContent = `+ ${members.length - 8} fasilitas lainnya — zoom untuk memecah klaster.`;
    list.append(more);
  }
  contentElement.append(list);

  const zoomBtn = document.createElement('button');
  zoomBtn.type = 'button';
  zoomBtn.className = 'button button-primary button-small';
  zoomBtn.style.marginTop = '10px';
  zoomBtn.textContent = 'Perbesar Area Klaster';
  zoomBtn.addEventListener('click', () => {
    closeDetailCard();
    map.getView().animate({
      center: coordinate,
      zoom: Math.min((map.getView().getZoom() || 12) + 2, 17),
      duration: 400,
    });
  });
  contentElement.append(zoomBtn);
}

export function showFeature(feature, coordinate) {
  contentElement.replaceChildren();

  const clusterMembers = feature.get('features');
  if (Array.isArray(clusterMembers)) {
    if (clusterMembers.length === 1) {
      const target = clusterMembers[0];
      renderPointPopup(target);
      openDetailCard({ geometry: target.getGeometry(), pointGid: target.get('gid') });
    } else {
      renderClusterPopup(clusterMembers, coordinate);
      openDetailCard({ geometry: new Point(coordinate), pointGid: null });
    }
    return;
  }

  const sourceTable = feature.get('_sourceTable');
  if (sourceTable === 'spatial_point') {
    renderPointPopup(feature);
    openDetailCard({ geometry: feature.getGeometry(), pointGid: feature.get('gid') });
  } else if (sourceTable === 'spatial_polygon') {
    renderPolygonPopup(feature);
    openDetailCard({ geometry: feature.getGeometry(), pointGid: null });
  } else if (sourceTable === 'spatial_polyline') {
    renderRoadPopup(feature);
    openDetailCard({ geometry: feature.getGeometry(), pointGid: null });
  } else {
    closeDetailCard();
  }
}

function ensureFeatureVisibleOnMap(feature) {
  const sourceTable = feature.get('_sourceTable');
  if (!sourceTable) return;

  const layerCheckbox = document.querySelector(`#map-sidebar input[data-layer="${sourceTable}"]`);
  if (layerCheckbox && !layerCheckbox.checked) {
    layerCheckbox.checked = true;
  }
  if (sourceTable === 'spatial_point') {
    syncPointVisibility();
  } else {
    databaseLayers.get(sourceTable)?.setVisible(true);
  }

  if (sourceTable === 'spatial_point' && !matchesPointFilter(feature)) {
    const typeKey = normalizeFacilityType(feature.get('jenis_fasilitas'));
    filterState.facilityTypes.add(typeKey);
    const typeCheckbox = document.querySelector(`#map-sidebar input[data-facility-type="${typeKey}"]`);
    if (typeCheckbox) typeCheckbox.checked = true;

    filterState.searchQuery = '';
    filterState.kecamatan = '';
    filterState.minRating = 0;
    filterState.jamOperasional = '';

    const searchEl = document.getElementById('map-search');
    if (searchEl) searchEl.value = '';
    const kecEl = document.getElementById('filter-kecamatan');
    if (kecEl) kecEl.value = '';
    const ratingEl = document.getElementById('filter-rating');
    if (ratingEl) ratingEl.value = '0';
    const jamEl = document.getElementById('filter-jam');
    if (jamEl) jamEl.value = '';

    applyMapFilters();
  } else if (
    (sourceTable === 'spatial_polygon' || sourceTable === 'spatial_polyline') &&
    filterState.kecamatan &&
    String(feature.get('_kecamatan') ?? '').toLowerCase() !== filterState.kecamatan.toLowerCase()
  ) {
    filterState.kecamatan = '';
    const kecEl = document.getElementById('filter-kecamatan');
    if (kecEl) kecEl.value = '';
    applyMapFilters();
  }
}

function zoomToGeometry(geometry, { minPointZoom = 16, maxExtentZoom = 15, duration = 450 } = {}) {
  if (!geometry) return;
  let size = map.getSize();
  if (!size || size[0] === 0 || size[1] === 0) {
    map.updateSize();
    size = map.getSize();
  }
  if (!size || size[0] === 0 || size[1] === 0) return;

  const rightPad = window.innerWidth > 860 ? Math.min(395, Math.round(size[0] * 0.45)) : 48;
  if (geometry.getType() === 'Point') {
    const targetZoom = Math.max(map.getView().getZoom() || 12, minPointZoom);
    map.getView().fit(geometry, {
      size,
      padding: [48, rightPad, 48, 48],
      maxZoom: targetZoom,
      duration,
    });
  } else {
    map.getView().fit(geometry.getExtent(), {
      size,
      padding: [56, rightPad, 56, 56],
      maxZoom: maxExtentZoom,
      duration,
    });
  }
}

export function focusFeatureOnMap(feature) {
  const geometry = feature?.getGeometry?.();
  if (!geometry) return;

  ensureFeatureVisibleOnMap(feature);
  showPage('map');
  if (window.location.hash !== '#map') {
    window.location.hash = '#map';
  }
  map.updateSize();

  requestAnimationFrame(() => {
    map.updateSize();
    zoomToGeometry(geometry);
    if (geometry.getType() === 'Point') {
      showFeature(feature, geometry.getCoordinates());
    } else {
      const extent = geometry.getExtent();
      const center = [(extent[0] + extent[2]) / 2, (extent[1] + extent[3]) / 2];
      showFeature(feature, center);
    }
  });
}

export function focusKecamatanOnMap(kecamatan) {
  filterState.kecamatan = kecamatan || '';
  const select = document.getElementById('filter-kecamatan');
  if (select) select.value = filterState.kecamatan;

  showPage('map');
  if (window.location.hash !== '#map') {
    window.location.hash = '#map';
  }
  map.updateSize();

  requestAnimationFrame(() => {
    map.updateSize();
    applyMapFilters({ fitToKecamatan: Boolean(filterState.kecamatan) });
  });
}

// ============================================================================
// SPATIAL RECOMMENDATION ENGINE UI
// ============================================================================
function setRecommendPickMode(enabled) {
  filterState.pickRecommendMode = enabled;
  const btn = document.getElementById('rec-pick-map');
  const mapEl = document.getElementById('map');
  if (btn) {
    btn.textContent = enabled ? 'Klik Peta Sekarang...' : 'Pilih Titik di Peta';
    btn.classList.toggle('is-active-pick', enabled);
  }
  if (mapEl) {
    mapEl.classList.toggle('is-picking', enabled);
  }
  const recStatus = document.getElementById('rec-status');
  if (recStatus && enabled) {
    recStatus.textContent = 'Klik lokasi mana saja di peta Pekanbaru untuk menghitung 5 rekomendasi faskes terbaik.';
  }
}

function clearRecommendation() {
  filterState.recommendOrigin = null;
  filterState.recommendedIds.clear();
  setRecommendPickMode(false);
  recommendationSource.clear();
  pointLayer.changed();

  const recResults = document.getElementById('rec-results');
  const recStatus = document.getElementById('rec-status');
  const clearBtn = document.getElementById('rec-clear');
  if (recResults) recResults.replaceChildren();
  if (recStatus) recStatus.textContent = '';
  if (clearBtn) clearBtn.hidden = true;
}

function runSpatialRecommendation(originLonLat, { panToOrigin = true } = {}) {
  filterState.recommendOrigin = originLonLat;
  setRecommendPickMode(false);

  const ranked = recommendFacilities(originLonLat, rawPointSource.getFeatures(), {
    facilityType: filterState.recommendTargetType,
    maxResults: 5,
  });

  recommendationSource.clear();
  filterState.recommendedIds.clear();

  const originCoord3857 = fromLonLat(originLonLat);

  // Origin pin
  const originFeature = new Feature({ geometry: new Point(originCoord3857) });
  originFeature.setStyle(getRecommendationOriginStyle());
  recommendationSource.addFeature(originFeature);

  // Dashed search radius circle (3 km)
  const radiusFeature = new Feature({ geometry: new CircleGeom(originCoord3857, 3000) });
  radiusFeature.setStyle(getRecommendationRadiusStyle());
  recommendationSource.addFeature(radiusFeature);

  const recResults = document.getElementById('rec-results');
  const recStatus = document.getElementById('rec-status');
  const clearBtn = document.getElementById('rec-clear');
  if (clearBtn) clearBtn.hidden = false;
  if (recStatus) {
    recStatus.textContent = `Titik acuan: ${originLonLat[1].toFixed(5)}, ${originLonLat[0].toFixed(5)} • Top ${ranked.length} rekomendasi:`;
  }
  if (recResults) recResults.replaceChildren();

  ranked.forEach((item, idx) => {
    const rank = idx + 1;
    filterState.recommendedIds.add(String(item.feature.get('gid')));
    const targetCoord3857 = fromLonLat(item.lonLat);

    // Connecting line
    const lineFeature = new Feature({ geometry: new LineString([originCoord3857, targetCoord3857]) });
    lineFeature.setStyle(getRecommendationLineStyle());
    recommendationSource.addFeature(lineFeature);

    // Rank badge slightly offset at facility
    const rankFeature = new Feature({ geometry: new Point([targetCoord3857[0], targetCoord3857[1]]) });
    rankFeature.setStyle(getRecommendationRankStyle(rank));
    recommendationSource.addFeature(rankFeature);

    if (recResults) {
      const card = document.createElement('div');
      card.className = 'rec-card';

      const head = document.createElement('div');
      head.className = 'rec-card-head';
      const rankBadge = document.createElement('span');
      rankBadge.className = 'rec-rank';
      rankBadge.textContent = `#${rank}`;
      const name = document.createElement('strong');
      name.textContent = item.feature.get('nama') || 'Fasilitas';
      const scoreBadge = document.createElement('span');
      scoreBadge.className = 'rec-score';
      scoreBadge.textContent = `${item.totalScore}/100`;
      head.append(rankBadge, name, scoreBadge);

      const meta = document.createElement('p');
      meta.className = 'rec-meta';
      const distLabel = item.distanceKm < 1
        ? `${Math.round(item.distanceKm * 1000)} m`
        : `${item.distanceKm.toFixed(2)} km`;
      meta.textContent = `${item.feature.get('jenis_fasilitas')} • Kec. ${item.feature.get('_kecamatan')} • ${distLabel} • ★ ${item.rating.toFixed(1)}`;

      const reason = document.createElement('small');
      reason.className = 'rec-reason';
      reason.textContent = item.reasonText;

      const actions = document.createElement('div');
      actions.className = 'rec-card-actions';
      const focusBtn = document.createElement('button');
      focusBtn.type = 'button';
      focusBtn.className = 'button button-secondary button-small';
      focusBtn.textContent = 'Lihat';
      focusBtn.addEventListener('click', () => {
        focusFeatureOnMap(item.feature);
        closeMobileSidebar();
      });

      const mapsLink = document.createElement('a');
      mapsLink.href = getGoogleMapsDirectionsUrl(item.feature) || getGoogleMapsUrl(item.feature);
      mapsLink.target = '_blank';
      mapsLink.rel = 'noopener noreferrer';
      mapsLink.className = 'button button-primary button-small';
      mapsLink.textContent = 'Rute Maps ↗';

      actions.append(focusBtn, mapsLink);
      card.append(head, meta, reason, actions);
      recResults.append(card);
    }
  });

  pointLayer.changed();

  if (panToOrigin && ranked.length > 0) {
    const ext = recommendationSource.getExtent();
    const size = map.getSize();
    if (size && ext && Number.isFinite(ext[0])) {
      map.getView().fit(ext, { size, padding: [56, 56, 56, 56], maxZoom: 14, duration: 450 });
    }
  }
}

// ============================================================================
// MAP CLICK & INTERACTION HANDLERS
// ============================================================================
map.on('singleclick', (event) => {
  if (window.location.hash === '#manage') {
    closeDetailCard();
    return;
  }

  if (filterState.pickRecommendMode) {
    closeDetailCard();
    const lonLat = toLonLat(event.coordinate);
    runSpatialRecommendation(lonLat, { panToOrigin: true });
    return;
  }

  // Prefer point/cluster hits over roads and polygons
  let hitFeature = null;
  map.forEachFeatureAtPixel(
    event.pixel,
    (item, layer) => {
      if (layer === recommendationLayer || layer === selectedHighlightLayer) return false;
      if (layer === pointLayer || layer === clusterLayer) {
        hitFeature = item;
        return true;
      }
      if (!hitFeature && (layer === polylineLayer || layer === polygonLayer)) {
        hitFeature = item;
      }
      return false;
    },
    { hitTolerance: 6 },
  );

  if (!hitFeature) {
    closeDetailCard();
    return;
  }

  showFeature(hitFeature, event.coordinate);

  const clusterMembers = hitFeature.get('features');
  if (Array.isArray(clusterMembers)) {
    if (clusterMembers.length === 1) {
      zoomToGeometry(clusterMembers[0].getGeometry());
    } else {
      zoomToGeometry(new Point(event.coordinate), {
        minPointZoom: Math.min((map.getView().getZoom() || 12) + 1, 16),
      });
    }
  } else if (hitFeature.getGeometry()) {
    zoomToGeometry(hitFeature.getGeometry());
  }
});

map.on('pointermove', (event) => {
  if (filterState.pickRecommendMode || window.location.hash === '#manage') return;
  const hit = map.hasFeatureAtPixel(event.pixel, {
    layerFilter: (layer) => layer === pointLayer || layer === clusterLayer || layer === polylineLayer || layer === polygonLayer,
    hitTolerance: 5,
  });
  const targetEl = map.getTargetElement();
  if (targetEl) targetEl.style.cursor = hit ? 'pointer' : '';
});

closer.onclick = () => {
  closeDetailCard();
  closer.blur();
  return false;
};

// ============================================================================
// SIDEBAR EVENT LISTENERS
// ============================================================================
document.querySelectorAll('#map-sidebar input[data-facility-type]').forEach((checkbox) => {
  checkbox.addEventListener('change', () => {
    if (checkbox.checked) {
      filterState.facilityTypes.add(checkbox.dataset.facilityType);
    } else {
      filterState.facilityTypes.delete(checkbox.dataset.facilityType);
    }
    applyMapFilters();
  });
});

document.querySelectorAll('#map-sidebar input[data-layer]').forEach((checkbox) => {
  checkbox.addEventListener('change', () => {
    const key = checkbox.dataset.layer;
    if (key === 'spatial_point') {
      syncPointVisibility();
    } else {
      databaseLayers.get(key)?.setVisible(checkbox.checked);
    }
  });
});

document.getElementById('map-search')?.addEventListener('input', (event) => {
  filterState.searchQuery = event.target.value.trim();
  applyMapFilters();
});

document.getElementById('filter-kecamatan')?.addEventListener('change', (event) => {
  filterState.kecamatan = event.target.value;
  applyMapFilters({ fitToKecamatan: Boolean(filterState.kecamatan) });
});

document.getElementById('filter-rating')?.addEventListener('change', (event) => {
  filterState.minRating = Number(event.target.value) || 0;
  applyMapFilters();
});

document.getElementById('filter-jam')?.addEventListener('change', (event) => {
  filterState.jamOperasional = event.target.value;
  applyMapFilters();
});

document.getElementById('reset-map-filters')?.addEventListener('click', () => {
  filterState.facilityTypes = new Set(['rumah sakit', 'klinik', 'apotek', 'lainnya']);
  filterState.kecamatan = '';
  filterState.minRating = 0;
  filterState.jamOperasional = '';
  filterState.searchQuery = '';

  document.querySelectorAll('#map-sidebar input[data-facility-type]').forEach((cb) => {
    cb.checked = true;
  });
  const searchEl = document.getElementById('map-search');
  if (searchEl) searchEl.value = '';
  const kecEl = document.getElementById('filter-kecamatan');
  if (kecEl) kecEl.value = '';
  const ratingEl = document.getElementById('filter-rating');
  if (ratingEl) ratingEl.value = '0';
  const jamEl = document.getElementById('filter-jam');
  if (jamEl) jamEl.value = '';

  applyMapFilters();
  map.getView().animate({ center: fromLonLat([101.438309, 0.520440]), zoom: 12, duration: 400 });
});

// Clustering controls
document.getElementById('toggle-clustering')?.addEventListener('change', (event) => {
  filterState.clusteringEnabled = event.target.checked;
  const controls = document.getElementById('cluster-controls');
  if (controls) controls.hidden = !filterState.clusteringEnabled;
  syncPointVisibility();
  closeDetailCard();
});

document.getElementById('cluster-distance')?.addEventListener('input', (event) => {
  const val = Number(event.target.value) || 48;
  filterState.clusterDistance = val;
  clusterSource.setDistance(val);
  const label = document.getElementById('cluster-distance-label');
  if (label) label.textContent = `${val} px`;
});

// Classification toggle
document.getElementById('toggle-classification')?.addEventListener('change', (event) => {
  filterState.classificationEnabled = event.target.checked;
  polygonLayer.changed();
});

// Recommendation controls
document.getElementById('rec-facility-type')?.addEventListener('change', (event) => {
  filterState.recommendTargetType = event.target.value;
  if (filterState.recommendOrigin) {
    runSpatialRecommendation(filterState.recommendOrigin, { panToOrigin: false });
  }
});

document.getElementById('rec-pick-map')?.addEventListener('click', () => {
  setRecommendPickMode(!filterState.pickRecommendMode);
  closeMobileSidebar();
});

document.getElementById('rec-use-gps')?.addEventListener('click', () => {
  const recStatus = document.getElementById('rec-status');
  if (!navigator.geolocation) {
    if (recStatus) recStatus.textContent = 'Browser tidak mendukung GPS. Gunakan tombol Pilih Titik di Peta.';
    return;
  }
  if (recStatus) recStatus.textContent = 'Mencari koordinat GPS perangkat...';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      runSpatialRecommendation([pos.coords.longitude, pos.coords.latitude], { panToOrigin: true });
    },
    () => {
      if (recStatus) {
        recStatus.textContent = 'Izin lokasi ditolak/tidak tersedia. Klik "Pilih Titik di Peta" sebagai gantinya.';
      }
    },
    { enableHighAccuracy: true, timeout: 8000 },
  );
});

document.getElementById('rec-clear')?.addEventListener('click', clearRecommendation);

// Mobile sidebar drawer
const mapSidebar = document.getElementById('map-sidebar');
function closeMobileSidebar() {
  mapSidebar?.classList.remove('is-open');
}
document.getElementById('sidebar-open')?.addEventListener('click', () => {
  mapSidebar?.classList.add('is-open');
});
document.getElementById('sidebar-close')?.addEventListener('click', closeMobileSidebar);

// ============================================================================
// NAVIGATION ROUTER
// ============================================================================
const pageNames = new Set(['home', 'map', 'dashboard', 'manage', 'about']);
const navToggle = document.getElementById('nav-toggle');
const primaryNav = document.getElementById('primary-nav');

function showPage(name) {
  const page = pageNames.has(name) ? name : 'map';
  if (page !== 'map') {
    closeDetailCard();
    if (filterState.pickRecommendMode) setRecommendPickMode(false);
  }
  document.querySelectorAll('.page-view').forEach((section) => {
    section.hidden = section.id !== `${page}-page`;
  });
  document.querySelectorAll('#primary-nav [data-page]').forEach((link) => {
    if (link.dataset.page === page) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });

  const nextTarget = page === 'map' ? 'map' : (page === 'manage' ? 'manage-map' : undefined);
  if (map.getTarget() !== nextTarget) {
    map.setTarget(nextTarget);
  }
  if (page === 'map' || page === 'manage') {
    map.updateSize();
    requestAnimationFrame(() => map.updateSize());
  }

  primaryNav.classList.remove('is-open');
  navToggle.setAttribute('aria-expanded', 'false');
}

function handlePageChange() {
  showPage(window.location.hash.slice(1));
}

window.addEventListener('hashchange', handlePageChange);
handlePageChange();

navToggle.addEventListener('click', () => {
  const isOpen = primaryNav.classList.toggle('is-open');
  navToggle.setAttribute('aria-expanded', String(isOpen));
});

// ============================================================================
// SUPABASE DATA LOADING
// ============================================================================
export function getSupabaseConfig() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !key || url.includes('your-project')) {
    return null;
  }

  const parsedUrl = new URL(url);
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new Error('VITE_SUPABASE_URL harus menggunakan http:// atau https://.');
  }

  return { url: parsedUrl.href.replace(/\/$/, ''), key };
}

function validateColumnName(column) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(column)) {
    throw new Error(`Nama kolom geometri tidak valid: "${column}".`);
  }
  return column;
}

export async function reloadTable(config) {
  const supabase = getSupabaseConfig();
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi. Isi URL dan anon/publishable key di .env.local.');
  }
  const count = await loadTable(config, supabase);
  refreshAllDerivedViews();
  return count;
}

export async function reloadAllTables() {
  return loadSupabaseLayers();
}

async function loadTable(config, supabase) {
  const geometryColumn = validateColumnName(config.geometryColumn);
  const pageSize = 1000;
  const rows = [];

  for (let offset = 0; ; offset += pageSize) {
    const endpoint = new URL(`${supabase.url}/rest/v1/${config.table}`);
    // Gunakan select=* agar aplikasi tetap lancar sebelum maupun sesudah migrasi kolom tambahan
    endpoint.searchParams.set('select', '*');
    endpoint.searchParams.set('limit', String(pageSize));
    endpoint.searchParams.set('offset', String(offset));

    const response = await fetch(endpoint, {
      headers: {
        apikey: supabase.key,
        Authorization: `Bearer ${supabase.key}`,
      },
    });

    if (!response.ok) {
      const message = await response.text();
      throw new Error(`${config.table}: HTTP ${response.status} ${message}`);
    }

    const page = await response.json();
    if (!Array.isArray(page)) {
      throw new Error(`${config.table}: respons API bukan array data.`);
    }
    rows.push(...page);
    if (page.length < pageSize) break;
  }

  if (rows.length > 0) {
    tableColumnsDetected.set(config.table, new Set(Object.keys(rows[0])));
  }

  const geoJson = new GeoJSON();
  const features = rows.map((row, index) => {
    const geometryValue = row[geometryColumn];
    if (geometryValue == null) {
      throw new Error(`${config.table}: baris ke-${index + 1} tidak memiliki geometri "${geometryColumn}".`);
    }

    let geometry = geometryValue;
    if (typeof geometry === 'string') {
      try {
        geometry = JSON.parse(geometry);
      } catch {
        throw new Error(
          `${config.table}: kolom "${geometryColumn}" harus berisi GeoJSON.`,
        );
      }
    }
    if (geometry?.type === 'Feature') {
      geometry = geometry.geometry;
    }
    if (!geometry || typeof geometry.type !== 'string' || !Array.isArray(geometry.coordinates)) {
      throw new Error(
        `${config.table}: kolom "${geometryColumn}" harus berisi geometri GeoJSON.`,
      );
    }

    const { [geometryColumn]: _geometry, ...properties } = row;
    const feature = geoJson.readFeature(
      { type: 'Feature', geometry, properties },
      { dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857' },
    );
    feature.set('_sourceTable', config.table);
    return feature;
  });

  const source = databaseLayers.get(config.table).getSource();
  source.clear();
  source.addFeatures(features);
  return rows.length;
}

async function loadSupabaseLayers() {
  try {
    const supabase = getSupabaseConfig();
    if (!supabase) {
      statusElement.textContent =
        'Supabase belum dikonfigurasi. Salin .env.example menjadi .env.local lalu isi URL dan anon key.';
      return { configured: false, results: [] };
    }

    statusElement.textContent = 'Memuat data spasial dari Supabase...';
    const results = await Promise.all(
      tableConfigs.map(async (config) => {
        try {
          const count = await loadTable(config, supabase);
          return { table: config.table, count };
        } catch (error) {
          console.error(`Gagal memuat tabel ${config.table}:`, error);
          return { table: config.table, error: error.message };
        }
      }),
    );

    refreshAllDerivedViews();

    const succeeded = results.filter((result) => !result.error);
    const failed = results.filter((result) => result.error);
    const friendlyNames = {
      spatial_point: 'Faskes',
      spatial_polyline: 'Jalan',
      spatial_polygon: 'Zona Kecamatan',
    };
    const summary = succeeded.map(({ table, count }) => `${friendlyNames[table] || table}: ${count}`).join(' • ');
    statusElement.textContent = [
      summary && `Data termuat — ${summary}`,
      ...failed.map(({ table, error }) => `Gagal ${table}: ${error}`),
    ]
      .filter(Boolean)
      .join(' — ');
    return { configured: true, results };
  } catch (error) {
    console.error('Konfigurasi Supabase tidak valid:', error);
    statusElement.textContent = `Konfigurasi Supabase tidak valid: ${error.message}`;
    return { configured: false, error: error.message, results: [] };
  }
}

export const initialDataLoad = loadSupabaseLayers();
