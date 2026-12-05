import {
  CLASSIFICATION_META,
  FACILITY_META,
  createRatingBadge,
  normalizeFacilityType,
} from './icons.js';
import {
  getGoogleMapsUrl,
  getPriorityAreaRecommendations,
  summarizeByKecamatan,
} from './analysis.js';
import {
  databaseLayers,
  focusFeatureOnMap,
  focusKecamatanOnMap,
  initialDataLoad,
  onDataUpdated,
  reloadAllTables,
} from './main.js';

const kecFilterEl = document.getElementById('dashboard-kecamatan-filter');
const refreshBtn = document.getElementById('dashboard-refresh');
const kpisEl = document.getElementById('dashboard-kpis');
const categoryChartEl = document.getElementById('dash-category-chart');
const wilayahChartEl = document.getElementById('dash-wilayah-chart');
const zoneCardsEl = document.getElementById('dash-zone-cards');
const topRatedBodyEl = document.getElementById('dash-top-rated-body');
const recommendationsEl = document.getElementById('dash-recommendations');
const roadSummaryEl = document.getElementById('dash-road-summary');

let selectedKecamatan = '';

function getAllFeatures() {
  return {
    points: databaseLayers.get('spatial_point')?.getSource().getFeatures() || [],
    roads: databaseLayers.get('spatial_polyline')?.getSource().getFeatures() || [],
    polygons: databaseLayers.get('spatial_polygon')?.getSource().getFeatures() || [],
  };
}

function createKpiCard({ label, value, sub, accent }) {
  const card = document.createElement('div');
  card.className = 'kpi-card';
  if (accent) card.style.setProperty('--kpi-accent', accent);

  const lbl = document.createElement('span');
  lbl.className = 'kpi-label';
  lbl.textContent = label;

  const val = document.createElement('strong');
  val.className = 'kpi-value';
  val.textContent = value;

  const detail = document.createElement('small');
  detail.className = 'kpi-sub';
  detail.textContent = sub;

  card.append(lbl, val, detail);
  return card;
}

function renderKpis(points, roads, polygons, wilayahList) {
  const rsList = points.filter((f) => normalizeFacilityType(f.get('jenis_fasilitas')) === 'rumah sakit');
  const klinikList = points.filter((f) => normalizeFacilityType(f.get('jenis_fasilitas')) === 'klinik');
  const apotekList = points.filter((f) => normalizeFacilityType(f.get('jenis_fasilitas')) === 'apotek');

  const rsRatings = rsList.map((f) => f.get('_rating')).filter((r) => Number.isFinite(r) && r > 0);
  const avgRsRating = rsRatings.length
    ? (rsRatings.reduce((s, r) => s + r, 0) / rsRatings.length).toFixed(2)
    : '—';

  const open24Count = points.filter((f) => String(f.get('jam_operasional') ?? '').toLowerCase().includes('24')).length;
  const totalRoadKm = roads.reduce((s, r) => s + (Number(r.get('panjang_km_survei')) || 0), 0);

  kpisEl.replaceChildren(
    createKpiCard({
      label: 'Total Fasilitas',
      value: String(points.length),
      sub: `${open24Count} buka 24 jam • ${wilayahList.length} kecamatan`,
      accent: '#087e75',
    }),
    createKpiCard({
      label: 'Rumah Sakit',
      value: String(rsList.length),
      sub: rsRatings.length ? `Rata-rata ★ ${avgRsRating} dari 5.0` : 'Layanan rujukan utama',
      accent: FACILITY_META['rumah sakit'].color,
    }),
    createKpiCard({
      label: 'Klinik',
      value: String(klinikList.length),
      sub: 'Layanan kesehatan pratama & spesialis',
      accent: FACILITY_META.klinik.color,
    }),
    createKpiCard({
      label: 'Apotek',
      value: String(apotekList.length),
      sub: 'Layanan farmasi & penebusan resep',
      accent: FACILITY_META.apotek.color,
    }),
    createKpiCard({
      label: 'Zona Kecamatan',
      value: String(polygons.length),
      sub: 'Area terpetakan & terklasifikasi',
      accent: '#7c3aed',
    }),
    createKpiCard({
      label: 'Jaringan Jalan Survei',
      value: `${totalRoadKm.toFixed(1)} km`,
      sub: `${roads.length} ruas jalan arteri & kolektor`,
      accent: '#ea580c',
    }),
  );
}

function renderCategoryDonut(points) {
  const rs = points.filter((f) => normalizeFacilityType(f.get('jenis_fasilitas')) === 'rumah sakit').length;
  const klinik = points.filter((f) => normalizeFacilityType(f.get('jenis_fasilitas')) === 'klinik').length;
  const apotek = points.filter((f) => normalizeFacilityType(f.get('jenis_fasilitas')) === 'apotek').length;
  const total = Math.max(points.length, 1);

  const segments = [
    { label: 'Rumah Sakit', count: rs, color: FACILITY_META['rumah sakit'].color },
    { label: 'Klinik', count: klinik, color: FACILITY_META.klinik.color },
    { label: 'Apotek', count: apotek, color: FACILITY_META.apotek.color },
  ];

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 160 160');
  svg.setAttribute('class', 'donut-svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Grafik proporsi jenis fasilitas kesehatan');

  const bgCircle = document.createElementNS(svgNS, 'circle');
  bgCircle.setAttribute('cx', '80');
  bgCircle.setAttribute('cy', '80');
  bgCircle.setAttribute('r', String(radius));
  bgCircle.setAttribute('fill', 'none');
  bgCircle.setAttribute('stroke', '#edf2f1');
  bgCircle.setAttribute('stroke-width', '22');
  svg.append(bgCircle);

  for (const seg of segments) {
    if (seg.count <= 0) continue;
    const len = (seg.count / total) * circumference;
    const circle = document.createElementNS(svgNS, 'circle');
    circle.setAttribute('cx', '80');
    circle.setAttribute('cy', '80');
    circle.setAttribute('r', String(radius));
    circle.setAttribute('fill', 'none');
    circle.setAttribute('stroke', seg.color);
    circle.setAttribute('stroke-width', '22');
    circle.setAttribute('stroke-dasharray', `${len} ${circumference - len}`);
    circle.setAttribute('stroke-dashoffset', String(-offset));
    circle.setAttribute('transform', 'rotate(-90 80 80)');
    svg.append(circle);
    offset += len;
  }

  const centerText = document.createElementNS(svgNS, 'text');
  centerText.setAttribute('x', '80');
  centerText.setAttribute('y', '76');
  centerText.setAttribute('text-anchor', 'middle');
  centerText.setAttribute('class', 'donut-total');
  centerText.textContent = String(points.length);

  const centerSub = document.createElementNS(svgNS, 'text');
  centerSub.setAttribute('x', '80');
  centerSub.setAttribute('y', '95');
  centerSub.setAttribute('text-anchor', 'middle');
  centerSub.setAttribute('class', 'donut-label');
  centerSub.textContent = 'Faskes';

  svg.append(centerText, centerSub);

  const legend = document.createElement('div');
  legend.className = 'donut-legend';
  for (const seg of segments) {
    const pct = points.length ? Math.round((seg.count / points.length) * 100) : 0;
    const row = document.createElement('div');
    row.className = 'donut-legend-row';
    const dot = document.createElement('span');
    dot.className = 'donut-dot';
    dot.style.background = seg.color;
    const name = document.createElement('span');
    name.textContent = seg.label;
    const val = document.createElement('strong');
    val.textContent = `${seg.count} (${pct}%)`;
    row.append(dot, name, val);
    legend.append(row);
  }

  categoryChartEl.replaceChildren(svg, legend);
}

function renderWilayahBars(wilayahList) {
  wilayahChartEl.replaceChildren();
  if (wilayahList.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'dash-empty';
    empty.textContent = 'Belum ada data wilayah.';
    wilayahChartEl.append(empty);
    return;
  }

  const maxTotal = Math.max(...wilayahList.map((w) => w.total), 1);

  for (const w of wilayahList) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'wilayah-bar-row';
    row.title = `Lihat Kecamatan ${w.kecamatan} di peta`;

    const head = document.createElement('div');
    head.className = 'wilayah-bar-head';
    const name = document.createElement('strong');
    name.textContent = `Kec. ${w.kecamatan}`;
    const meta = document.createElement('span');
    meta.textContent = `${w.total} faskes (${w.rsCount} RS • ${w.klinikCount} Klinik • ${w.apotekCount} Apotek)`;
    head.append(name, meta);

    const track = document.createElement('div');
    track.className = 'stacked-track';

    const addSeg = (count, color) => {
      if (count <= 0) return;
      const seg = document.createElement('div');
      seg.className = 'stacked-seg';
      seg.style.width = `${(count / maxTotal) * 100}%`;
      seg.style.background = color;
      track.append(seg);
    };
    addSeg(w.rsCount, FACILITY_META['rumah sakit'].color);
    addSeg(w.klinikCount, FACILITY_META.klinik.color);
    addSeg(w.apotekCount, FACILITY_META.apotek.color);

    row.append(head, track);
    row.addEventListener('click', () => focusKecamatanOnMap(w.kecamatan));
    wilayahChartEl.append(row);
  }
}

function renderZoneClassificationCards(polygons) {
  zoneCardsEl.replaceChildren();
  const analyzed = polygons
    .map((p) => p.get('_analysis'))
    .filter(Boolean)
    .sort((a, b) => b.score - a.score);

  if (analyzed.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'dash-empty';
    empty.textContent = 'Belum ada poligon Zona Kecamatan yang sesuai filter.';
    zoneCardsEl.append(empty);
    return;
  }

  for (const z of analyzed) {
    const tier = CLASSIFICATION_META[z.kelas] || CLASSIFICATION_META.Sedang;
    const card = document.createElement('div');
    card.className = 'zone-card';

    const head = document.createElement('div');
    head.className = 'zone-card-head';
    const left = document.createElement('div');
    const ey = document.createElement('span');
    ey.className = 'zone-eyebrow';
    ey.textContent = `KEC. ${z.kecamatan.toUpperCase()}`;
    const title = document.createElement('h3');
    title.textContent = z.nama;
    left.append(ey, title);

    const scoreBox = document.createElement('div');
    scoreBox.className = 'zone-score-box';
    const num = document.createElement('strong');
    num.style.color = tier.stroke;
    num.textContent = String(z.score);
    const pill = document.createElement('span');
    pill.className = 'class-pill';
    pill.style.background = tier.badgeBg;
    pill.style.color = tier.badgeText;
    pill.textContent = z.kelas;
    scoreBox.append(num, pill);
    head.append(left, scoreBox);

    const stats = document.createElement('p');
    stats.className = 'zone-stats-line';
    stats.textContent = `${z.rsCount} RS • ${z.klinikCount} Klinik • ${z.apotekCount} Apotek${z.luasHa ? ` • ${z.luasHa} ha` : ''}${z.avgRating ? ` • ★ ${z.avgRating.toFixed(1)}` : ''}`;

    const paramList = document.createElement('div');
    paramList.className = 'param-bars';
    for (const p of z.parameters) {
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

    const footer = document.createElement('div');
    footer.className = 'zone-card-footer';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'button button-secondary button-small';
    btn.textContent = 'Fokus Zona di Peta';
    btn.addEventListener('click', () => focusFeatureOnMap(z.feature));
    footer.append(btn);

    card.append(head, stats, paramList, footer);
    zoneCardsEl.append(card);
  }
}

function renderTopRatedTable(points) {
  topRatedBodyEl.replaceChildren();
  const sorted = [...points]
    .sort((a, b) => {
      const isRsA = normalizeFacilityType(a.get('jenis_fasilitas')) === 'rumah sakit' ? 1 : 0;
      const isRsB = normalizeFacilityType(b.get('jenis_fasilitas')) === 'rumah sakit' ? 1 : 0;
      if (isRsB !== isRsA) return isRsB - isRsA;
      return (b.get('_rating') ?? 0) - (a.get('_rating') ?? 0);
    })
    .slice(0, 10);

  if (sorted.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 4;
    td.className = 'empty-cell';
    td.textContent = 'Tidak ada data fasilitas pada wilayah ini.';
    tr.append(td);
    topRatedBodyEl.append(tr);
    return;
  }

  for (const feature of sorted) {
    const tr = document.createElement('tr');

    const nameTd = document.createElement('td');
    const nameEl = document.createElement('strong');
    nameEl.textContent = feature.get('nama') || '-';
    const subEl = document.createElement('div');
    subEl.className = 'table-subtext';
    subEl.textContent = `${feature.get('_kelasRs') || feature.get('jenis_fasilitas')} • ${feature.get('jam_operasional') || '-'}`;
    nameTd.append(nameEl, subEl);

    const kecTd = document.createElement('td');
    kecTd.textContent = feature.get('_kecamatan') || '-';

    const ratingTd = document.createElement('td');
    ratingTd.append(createRatingBadge(feature.get('_rating'), feature.get('_jumlahUlasan')));

    const actionTd = document.createElement('td');
    actionTd.className = 'row-actions';
    const mapBtn = document.createElement('button');
    mapBtn.type = 'button';
    mapBtn.className = 'button button-secondary button-small';
    mapBtn.textContent = 'Peta';
    mapBtn.addEventListener('click', () => focusFeatureOnMap(feature));

    const gmaps = document.createElement('a');
    gmaps.href = getGoogleMapsUrl(feature) || '#';
    gmaps.target = '_blank';
    gmaps.rel = 'noopener noreferrer';
    gmaps.className = 'button button-primary button-small';
    gmaps.textContent = 'Maps ↗';

    actionTd.append(mapBtn, gmaps);
    tr.append(nameTd, kecTd, ratingTd, actionTd);
    topRatedBodyEl.append(tr);
  }
}

function renderRecommendationsAndRoads(wilayahList, roads) {
  recommendationsEl.replaceChildren();
  const priorities = getPriorityAreaRecommendations(wilayahList).slice(0, 5);

  for (const item of priorities) {
    const card = document.createElement('div');
    card.className = 'priority-item';

    const head = document.createElement('div');
    head.className = 'priority-item-head';
    const title = document.createElement('strong');
    title.textContent = `Kec. ${item.kecamatan}`;
    const pill = document.createElement('span');
    pill.className = 'class-pill';
    if (item.priority === 'Prioritas Tinggi') {
      pill.style.background = '#fee2e2';
      pill.style.color = '#991b1b';
    } else if (item.priority === 'Prioritas Menengah') {
      pill.style.background = '#fef3c7';
      pill.style.color = '#92400e';
    } else {
      pill.style.background = '#dcfce7';
      pill.style.color = '#166534';
    }
    pill.textContent = `${item.priority} (Skor ${item.score})`;
    head.append(title, pill);

    const issue = document.createElement('p');
    issue.className = 'priority-issue';
    issue.textContent = item.issues[0];

    const rec = document.createElement('small');
    rec.className = 'priority-rec';
    rec.textContent = item.recommendation;

    card.append(head, issue, rec);
    recommendationsEl.append(card);
  }

  // Road summary strip
  const arteri = roads.filter((r) => String(r.get('kelas_jalan') ?? '').toLowerCase() === 'arteri').length;
  const kolektor = roads.filter((r) => String(r.get('kelas_jalan') ?? '').toLowerCase() === 'kolektor').length;
  const baik = roads.filter((r) => String(r.get('kondisi') ?? '').toLowerCase() === 'baik').length;
  const aksesTinggi = roads.filter((r) => String(r.get('aksesibilitas') ?? '').toLowerCase() === 'tinggi').length;

  roadSummaryEl.replaceChildren();
  [
    ['Ruas Arteri', `${arteri} ruas`],
    ['Ruas Kolektor', `${kolektor} ruas`],
    ['Kondisi Baik', `${baik}/${roads.length}`],
    ['Aksesibilitas Tinggi', `${aksesTinggi}/${roads.length}`],
  ].forEach(([label, value]) => {
    const box = document.createElement('div');
    const lbl = document.createElement('span');
    lbl.textContent = label;
    const val = document.createElement('strong');
    val.textContent = value;
    box.append(lbl, val);
    roadSummaryEl.append(box);
  });
}

function renderDashboard() {
  const { points, roads, polygons } = getAllFeatures();
  const allWilayah = summarizeByKecamatan(points, polygons, roads);

  // Sync Kecamatan dropdown
  if (kecFilterEl) {
    kecFilterEl.replaceChildren();
    const allOpt = document.createElement('option');
    allOpt.value = '';
    allOpt.textContent = `Semua Kecamatan (${allWilayah.length})`;
    kecFilterEl.append(allOpt);
    for (const w of allWilayah) {
      const opt = document.createElement('option');
      opt.value = w.kecamatan;
      opt.textContent = `${w.kecamatan} (${w.total})`;
      kecFilterEl.append(opt);
    }
    kecFilterEl.value = selectedKecamatan;
  }

  const filterByKec = (arr) => (
    selectedKecamatan
      ? arr.filter((f) => String(f.get('_kecamatan') ?? '').toLowerCase() === selectedKecamatan.toLowerCase())
      : arr
  );

  const scopedPoints = filterByKec(points);
  const scopedRoads = filterByKec(roads);
  const scopedPolygons = filterByKec(polygons);
  const scopedWilayah = selectedKecamatan
    ? allWilayah.filter((w) => w.kecamatan.toLowerCase() === selectedKecamatan.toLowerCase())
    : allWilayah;

  renderKpis(scopedPoints, scopedRoads, scopedPolygons, scopedWilayah);
  renderCategoryDonut(scopedPoints);
  renderWilayahBars(allWilayah);
  renderZoneClassificationCards(scopedPolygons);
  renderTopRatedTable(scopedPoints);
  renderRecommendationsAndRoads(scopedWilayah, scopedRoads);
}

kecFilterEl?.addEventListener('change', (event) => {
  selectedKecamatan = event.target.value;
  renderDashboard();
});

refreshBtn?.addEventListener('click', async () => {
  refreshBtn.disabled = true;
  try {
    await reloadAllTables();
  } finally {
    refreshBtn.disabled = false;
  }
});

onDataUpdated(renderDashboard);
initialDataLoad.then(renderDashboard);
