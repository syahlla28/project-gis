import { Circle as CircleStyle, Fill, Icon, Stroke, Style, Text } from 'ol/style.js';

function svgToDataUri(svg) {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg.trim())}`;
}

function createPinSvg(fillColor, strokeColor, innerPath) {
  return svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" width="38" height="46" viewBox="0 0 38 46">
      <defs>
        <filter id="s" x="-20%" y="-10%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="1.8" flood-color="#0f172a" flood-opacity="0.28"/>
        </filter>
      </defs>
      <path filter="url(#s)" d="M19 2C9.6 2 2 9.4 2 18.6C2 29.8 16.5 42.3 18.2 43.7C18.7 44.1 19.3 44.1 19.8 43.7C21.5 42.3 36 29.8 36 18.6C36 9.4 28.4 2 19 2Z" fill="${fillColor}" stroke="${strokeColor}" stroke-width="2"/>
      <circle cx="19" cy="18" r="11" fill="#ffffff" fill-opacity="0.16"/>
      ${innerPath}
    </svg>
  `);
}

// Rumah Sakit: Red pin with crisp bold hospital cross + building base
const HOSPITAL_ICON = createPinSvg(
  '#dc2626',
  '#991b1b',
  `<path d="M16 11H22V15H26V21H22V25H16V21H12V15H16V11Z" fill="#ffffff"/>`,
);

// Klinik: Blue/sky pin with medical shield / stethoscope cross
const CLINIC_ICON = createPinSvg(
  '#0284c7',
  '#075985',
  `<circle cx="19" cy="18" r="8.2" fill="none" stroke="#ffffff" stroke-width="2.2"/>
   <path d="M17.5 13.5H20.5V16.5H23.5V19.5H20.5V22.5H17.5V19.5H14.5V16.5H17.5V13.5Z" fill="#ffffff"/>`,
);

// Apotek: Emerald green pin with capsule / pharmacy emblem
const PHARMACY_ICON = createPinSvg(
  '#059669',
  '#065f46',
  `<g transform="rotate(-38 19 18)">
     <rect x="14.5" y="10.5" width="9" height="15" rx="4.5" fill="none" stroke="#ffffff" stroke-width="2.2"/>
     <path d="M14.5 18H23.5V21C23.5 23.5 21.5 25.5 19 25.5C16.5 25.5 14.5 23.5 14.5 21V18Z" fill="#ffffff"/>
   </g>`,
);

// Fallback / lainnya: Indigo pin
const OTHER_ICON = createPinSvg(
  '#4f46e5',
  '#3730a3',
  `<circle cx="19" cy="18" r="5" fill="#ffffff"/>`,
);

// Recommendation Origin pin: Amber/violet target pin
export const ORIGIN_PIN_ICON = createPinSvg(
  '#7c3aed',
  '#4c1d95',
  `<circle cx="19" cy="18" r="5.5" fill="#ffffff"/>
   <circle cx="19" cy="18" r="2.4" fill="#7c3aed"/>`,
);

export const FACILITY_META = {
  'rumah sakit': {
    key: 'rumah sakit',
    label: 'Rumah Sakit',
    shortLabel: 'RS',
    color: '#dc2626',
    softBg: '#fef2f2',
    borderColor: '#fecaca',
    iconUrl: HOSPITAL_ICON,
  },
  klinik: {
    key: 'klinik',
    label: 'Klinik',
    shortLabel: 'Klinik',
    color: '#0284c7',
    softBg: '#f0f9ff',
    borderColor: '#bae6fd',
    iconUrl: CLINIC_ICON,
  },
  apotek: {
    key: 'apotek',
    label: 'Apotek',
    shortLabel: 'Apotek',
    color: '#059669',
    softBg: '#ecfdf5',
    borderColor: '#a7f3d0',
    iconUrl: PHARMACY_ICON,
  },
  lainnya: {
    key: 'lainnya',
    label: 'Lainnya',
    shortLabel: 'Lainnya',
    color: '#4f46e5',
    softBg: '#eef2ff',
    borderColor: '#c7d2fe',
    iconUrl: OTHER_ICON,
  },
};

export const CLASSIFICATION_META = {
  Tinggi: {
    label: 'Tinggi (≥ 70)',
    fill: 'rgba(22, 163, 74, 0.24)',
    stroke: '#15803d',
    badgeBg: '#dcfce7',
    badgeText: '#166534',
    barColor: '#16a34a',
  },
  Sedang: {
    label: 'Sedang (50–69)',
    fill: 'rgba(245, 158, 11, 0.24)',
    stroke: '#d97706',
    badgeBg: '#fef3c7',
    badgeText: '#92400e',
    barColor: '#f59e0b',
  },
  Rendah: {
    label: 'Rendah (< 50)',
    fill: 'rgba(220, 38, 38, 0.22)',
    stroke: '#dc2626',
    badgeBg: '#fee2e2',
    badgeText: '#991b1b',
    barColor: '#dc2626',
  },
};

export function normalizeFacilityType(value) {
  const type = String(value ?? '')
    .trim()
    .toLocaleLowerCase('id')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');

  if (type.includes('apotek')) return 'apotek';
  if (type.includes('rumah sakit') || type === 'rs' || type.startsWith('rs ')) return 'rumah sakit';
  if (type.includes('klinik') || type.includes('puskesmas')) return 'klinik';
  return 'lainnya';
}

const pointStyleCache = new Map();

export function getFacilityPointStyle(feature, { highlighted = false, label = '' } = {}) {
  const typeKey = normalizeFacilityType(feature.get('jenis_fasilitas'));
  const cacheKey = label ? `${typeKey}:sel:${label}` : `${typeKey}:${highlighted ? 'hi' : 'std'}`;
  if (pointStyleCache.has(cacheKey)) {
    return pointStyleCache.get(cacheKey);
  }

  const meta = FACILITY_META[typeKey] || FACILITY_META.lainnya;
  const style = new Style({
    image: new Icon({
      src: meta.iconUrl,
      anchor: [0.5, 1],
      anchorXUnits: 'fraction',
      anchorYUnits: 'fraction',
      scale: label ? 1.22 : (highlighted ? 1.12 : 0.88),
    }),
    text: label
      ? new Text({
        text: label,
        offsetY: 10,
        textBaseline: 'top',
        font: '700 12px Inter, system-ui, sans-serif',
        fill: new Fill({ color: '#0f172a' }),
        stroke: new Stroke({ color: 'rgba(255,255,255,0.95)', width: 4 }),
        overflow: true,
      })
      : undefined,
    zIndex: label ? 40 : (highlighted ? 30 : typeKey === 'rumah sakit' ? 20 : 12),
  });
  if (!label) {
    pointStyleCache.set(cacheKey, style);
  }
  return style;
}

const clusterStyleCache = new Map();

export function getClusterStyle(clusterFeature) {
  const members = clusterFeature.get('features') || [];
  const size = members.length;

  if (size === 1) {
    return getFacilityPointStyle(members[0]);
  }

  let fillColor = '#087e75';
  let ringColor = 'rgba(8, 126, 117, 0.24)';
  let radius = 17;
  if (size >= 10) {
    fillColor = '#dc2626';
    ringColor = 'rgba(220, 38, 38, 0.24)';
    radius = 23;
  } else if (size >= 5) {
    fillColor = '#d97706';
    ringColor = 'rgba(217, 119, 6, 0.24)';
    radius = 20;
  }

  const cacheKey = `${size}:${fillColor}`;
  if (clusterStyleCache.has(cacheKey)) {
    return clusterStyleCache.get(cacheKey);
  }

  const style = [
    new Style({
      image: new CircleStyle({
        radius: radius + 6,
        fill: new Fill({ color: ringColor }),
      }),
      zIndex: 25,
    }),
    new Style({
      image: new CircleStyle({
        radius,
        fill: new Fill({ color: fillColor }),
        stroke: new Stroke({ color: '#ffffff', width: 2.5 }),
      }),
      text: new Text({
        text: String(size),
        font: '700 13px Inter, system-ui, sans-serif',
        fill: new Fill({ color: '#ffffff' }),
      }),
      zIndex: 26,
    }),
  ];
  clusterStyleCache.set(cacheKey, style);
  return style;
}

export function getRoadStyle(feature) {
  const kelas = String(feature.get('kelas_jalan') ?? '').toLowerCase();
  const akses = String(feature.get('aksesibilitas') ?? '').toLowerCase();

  let color = '#f59e0b';
  let width = 3.5;
  let lineDash;

  if (kelas.includes('arteri') || akses === 'tinggi') {
    color = '#ea580c';
    width = 4.5;
  } else if (akses === 'rendah') {
    color = '#94a3b8';
    width = 3;
    lineDash = [8, 5];
  }

  return new Style({
    stroke: new Stroke({
      color,
      width,
      lineDash,
      lineCap: 'round',
    }),
    zIndex: 6,
  });
}

export function getZonePolygonStyle(feature, { classificationEnabled = true, selectedKecamatan = '' } = {}) {
  const analysis = feature.get('_analysis');
  const kecName = feature.get('_kecamatan') || feature.get('kecamatan') || feature.get('nama_area') || feature.get('nama') || 'Zona Kecamatan';
  const isDimmed = Boolean(selectedKecamatan) && kecName.toLowerCase() !== selectedKecamatan.toLowerCase();

  let fill = 'rgba(8, 126, 117, 0.14)';
  let stroke = '#087e75';
  let lineDash = [6, 4];

  if (classificationEnabled && analysis) {
    const tier = CLASSIFICATION_META[analysis.kelas] || CLASSIFICATION_META.Sedang;
    fill = tier.fill;
    stroke = tier.stroke;
    lineDash = undefined;
  }

  if (isDimmed) {
    fill = 'rgba(148, 163, 184, 0.08)';
    stroke = 'rgba(148, 163, 184, 0.55)';
  }

  const labelText = classificationEnabled && analysis
    ? `${kecName}\nSkor ${analysis.score} (${analysis.kelas})`
    : kecName;

  return new Style({
    fill: new Fill({ color: fill }),
    stroke: new Stroke({
      color: stroke,
      width: isDimmed ? 1.5 : 2.5,
      lineDash,
    }),
    text: new Text({
      text: labelText,
      font: '700 11px Inter, system-ui, sans-serif',
      fill: new Fill({ color: isDimmed ? '#64748b' : '#183137' }),
      stroke: new Stroke({ color: 'rgba(255,255,255,0.92)', width: 3.5 }),
      overflow: true,
    }),
    zIndex: isDimmed ? 2 : 4,
  });
}

export function getRecommendationOriginStyle() {
  return new Style({
    image: new Icon({
      src: ORIGIN_PIN_ICON,
      anchor: [0.5, 1],
      anchorXUnits: 'fraction',
      anchorYUnits: 'fraction',
      scale: 1,
    }),
    zIndex: 40,
  });
}

export function getRecommendationLineStyle() {
  return new Style({
    stroke: new Stroke({
      color: '#7c3aed',
      width: 2.5,
      lineDash: [6, 6],
    }),
    zIndex: 18,
  });
}

export function getRecommendationRadiusStyle() {
  return new Style({
    fill: new Fill({ color: 'rgba(124, 58, 237, 0.07)' }),
    stroke: new Stroke({
      color: 'rgba(124, 58, 237, 0.45)',
      width: 1.8,
      lineDash: [8, 6],
    }),
    zIndex: 15,
  });
}

export function getRecommendationRankStyle(rank) {
  return new Style({
    image: new CircleStyle({
      radius: 12,
      fill: new Fill({ color: '#7c3aed' }),
      stroke: new Stroke({ color: '#ffffff', width: 2 }),
    }),
    text: new Text({
      text: `#${rank}`,
      font: '700 10px Inter, system-ui, sans-serif',
      fill: new Fill({ color: '#ffffff' }),
    }),
    zIndex: 35,
  });
}

export function formatStarString(rating) {
  const num = Number(rating);
  if (!Number.isFinite(num) || num <= 0) return 'Belum ada rating';
  const full = Math.floor(num);
  const hasHalf = num - full >= 0.4;
  const empty = Math.max(0, 5 - full - (hasHalf ? 1 : 0));
  return `${'★'.repeat(full)}${hasHalf ? '★' : ''}${'☆'.repeat(empty)}`;
}

export function createRatingBadge(rating, reviewCount = null) {
  const wrapper = document.createElement('span');
  wrapper.className = 'rating-badge';

  const num = Number(rating);
  if (!Number.isFinite(num) || num <= 0) {
    wrapper.classList.add('is-empty');
    wrapper.textContent = 'Belum ada rating';
    return wrapper;
  }

  const stars = document.createElement('span');
  stars.className = 'rating-stars';
  stars.setAttribute('aria-label', `Rating ${num.toFixed(1)} dari 5`);
  const rounded = Math.round(num);
  stars.textContent = `${'★'.repeat(Math.min(5, Math.max(0, rounded)))}${'☆'.repeat(Math.max(0, 5 - rounded))}`;

  const value = document.createElement('strong');
  value.className = 'rating-value';
  value.textContent = num.toFixed(1);

  wrapper.append(stars, value);

  const count = Number(reviewCount);
  if (Number.isFinite(count) && count > 0) {
    const reviews = document.createElement('span');
    reviews.className = 'rating-reviews';
    reviews.textContent = `(${count.toLocaleString('id-ID')})`;
    wrapper.append(reviews);
  }

  return wrapper;
}
