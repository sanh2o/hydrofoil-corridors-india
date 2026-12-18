// Shared page helpers: data loading, number formatting, small SVG chart kit, corridor mini-maps, tooltip.
import { VESSELS, defaults, evaluate } from './model.js';

export const REPO = 'https://github.com/sanh2o/hydrofoil-corridors-india';

export async function loadData() {
  const r = await fetch('data/corridors.json');
  const d = await r.json();
  d.byId = Object.fromEntries(d.corridors.map((c) => [c.id, c]));
  return d;
}

// ---------- formatting (Indian conventions: lakh / crore)
export const fmt = {
  n: (x, d = 0) => (x == null || !isFinite(x)) ? '—' : x.toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: d }),
  rs: (x) => (x == null || !isFinite(x)) ? '—' : '₹' + Math.round(x).toLocaleString('en-IN'),
  cr: (x, d = 1) => (x == null || !isFinite(x)) ? '—' : (x < 0 ? '−₹' : '₹') + (Math.abs(x) / 1e7).toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: d }) + ' cr',
  lakh: (x, d = 1) => (x == null || !isFinite(x)) ? '—' : (x / 1e5).toLocaleString('en-IN', { maximumFractionDigits: d }) + ' lakh',
  pct: (x, d = 0) => (x == null || !isFinite(x)) ? '—' : (x * 100).toFixed(d) + '%',
  min: (x) => {
    if (x == null || !isFinite(x)) return '—';
    const m = Math.round(x); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
  },
  big: (x) => (x == null || !isFinite(x)) ? '—' : x >= 1e7 ? fmt.cr(x) : x >= 1e5 ? '₹' + fmt.lakh(x) : fmt.rs(x),
};

// ---------- tooltip
let tipEl;
export function tip(html, ev) {
  if (!tipEl) { tipEl = document.createElement('div'); tipEl.id = 'tip'; document.body.appendChild(tipEl); }
  if (!html) { tipEl.style.display = 'none'; return; }
  tipEl.innerHTML = html; tipEl.style.display = 'block';
  const x = Math.min(ev.clientX + 14, innerWidth - tipEl.offsetWidth - 8);
  const y = Math.min(ev.clientY + 14, innerHeight - tipEl.offsetHeight - 8);
  tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px';
}
export function hover(el, html) {
  el.addEventListener('mousemove', (e) => tip(typeof html === 'function' ? html() : html, e));
  el.addEventListener('mouseleave', () => tip(null));
}

// ---------- SVG kit
const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}
export function text(parent, x, y, s, attrs = {}) { const t = svg('text', { x, y, ...attrs }, parent); t.textContent = s; return t; }
export function scale(d0, d1, r0, r1) { const f = (x) => r0 + ((x - d0) / (d1 - d0 || 1)) * (r1 - r0); f.inv = (y) => d0 + ((y - r0) / (r1 - r0)) * (d1 - d0); return f; }
export function nice(max) {
  if (!(max > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(max))), m = max / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}
export function ticks(max, n = 5) { const t = nice(max / n); const out = []; for (let v = 0; v <= max + 1e-9; v += t) out.push(v); return out; }
export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

export const COL = {
  teal: '#1A6B6D', terra: '#C0553A', ochre: '#B58129', sage: '#4B7957', indigo: '#445B7E',
  tealS: '#D6E7E6', terraS: '#F2DDD6', ochreS: '#F2E7CF', sageS: '#DCE8DE', indigoS: '#DCE2EC',
  ink: '#1F272D', ink2: '#4C5760', muted: '#6C767E', line: '#D3CEC2', line2: '#B8B2A4', slate: '#2A343B',
};

// ---------- corridor mini-map: land raster + road (terracotta) + access legs + water path (teal)
export function miniMap(host, data, c, { W = 420, pad = 0.18, labels = true } = {}) {
  const reg = data.regions[c.region];
  const [la0, la1, lo0, lo1] = reg.box;
  const kx = Math.cos(((la0 + la1) / 2) * Math.PI / 180);
  const fullW = reg.W, fullH = reg.H, sc = fullW / ((lo1 - lo0) * kx);
  const P = ([la, lo]) => [(lo - lo0) * kx * sc, (la1 - la) * sc];
  // view box: water path + terminals + city points, padded
  const pts = [...c.water_path, ...Object.values(c.places).map((p) => p.ll)];
  if (c.road) pts.push(...c.road.line);
  let xs = pts.map((p) => P(p)[0]), ys = pts.map((p) => P(p)[1]);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const w = x1 - x0, h = y1 - y0, padPx = Math.max(w, h) * pad + 20;
  x0 = Math.max(0, x0 - padPx); x1 = Math.min(fullW, x1 + padPx); y0 = Math.max(0, y0 - padPx); y1 = Math.min(fullH, y1 + padPx);
  // keep a pleasant aspect (≥ 0.62 h/w)
  const asp = (y1 - y0) / (x1 - x0);
  if (asp < 0.62) { const need = (x1 - x0) * 0.62 - (y1 - y0); y0 = Math.max(0, y0 - need / 2); y1 = Math.min(fullH, y1 + need / 2); }
  const vw = x1 - x0, vh = y1 - y0, k = W / vw;
  const s = svg('svg', { viewBox: `${x0} ${y0} ${vw} ${vh}`, role: 'img', 'aria-label': `Map of ${c.name}: water route and road route` });
  svg('image', { href: `data/maps/${c.region}.png`, x: 0, y: 0, width: fullW, height: fullH, preserveAspectRatio: 'none' }, s);
  const line = (p, attrs) => svg('polyline', { points: p.map((q) => P(q).join(',')).join(' '), fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...attrs }, s);
  const sw = (px) => px / k;
  if (c.road) line(c.road.line, { stroke: COL.terra, 'stroke-width': sw(2.6), 'stroke-dasharray': `${sw(6)} ${sw(4)}`, opacity: 0.85 });
  for (const a of [c.access_a, c.access_b]) if (a) line(a.line, { stroke: COL.ink2, 'stroke-width': sw(1.6), 'stroke-dasharray': `${sw(2)} ${sw(3)}` });
  line(c.water_path, { stroke: '#fff', 'stroke-width': sw(6), opacity: 0.7 });
  line(c.water_path, { stroke: COL.teal, 'stroke-width': sw(3.4) });
  for (const key of ['term_a', 'term_b']) {
    const [x, y] = P(c.places[key].ll);
    svg('circle', { cx: x, cy: y, r: sw(5), fill: COL.teal, stroke: '#fff', 'stroke-width': sw(1.6) }, s);
  }
  if (labels) {
    for (const key of ['city_a', 'city_b']) {
      const pl = c.places[key]; const [x, y] = P(pl.ll);
      svg('circle', { cx: x, cy: y, r: sw(3.2), fill: COL.ink, stroke: '#fff', 'stroke-width': sw(1) }, s);
      const t = text(s, x + sw(7), y + sw(4), pl.name.replace(/ \(.*\)/, '').replace('Navi Mumbai International Airport', 'Navi Mumbai Airport'), { 'font-size': sw(12), 'font-family': 'system-ui,sans-serif', fill: COL.ink, 'paint-order': 'stroke', stroke: '#F2EFE8', 'stroke-width': sw(3) });
      if (x > x0 + vw * 0.7) { t.setAttribute('text-anchor', 'end'); t.setAttribute('x', x - sw(7)); }
    }
  }
  // scale bar (10 km or 20 km)
  const kmPx = sc / 111.32 * kx; // px per km (east-west)
  const bar = vw / kmPx > 60 ? 20 : vw / kmPx > 25 ? 10 : 5;
  const bx = x0 + sw(12), by = y1 - sw(12);
  svg('line', { x1: bx, y1: by, x2: bx + bar * kmPx, y2: by, stroke: COL.ink, 'stroke-width': sw(2) }, s);
  text(s, bx, by - sw(5), `${bar} km`, { 'font-size': sw(10.5), 'font-family': 'monospace', fill: COL.ink });
  host.appendChild(s);
  return s;
}

// ---------- India overview (outline + corridor markers)
export function indiaMap(host, india, data, onPick) {
  const lo0 = 67.5, lo1 = 97.8, la0 = 6.0, la1 = 36.5;
  const W = 560, kx = Math.cos(21 * Math.PI / 180), sc = W / ((lo1 - lo0) * kx), H = (la1 - la0) * sc;
  const P = ([lo, la]) => [(lo - lo0) * kx * sc, (la1 - la) * sc];
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': 'Map of India with the six study corridors' });
  svg('rect', { x: 0, y: 0, width: W, height: H, fill: '#C4D5D3', rx: 8 }, s);
  for (const ring of india.rings) svg('path', { d: 'M' + ring.map((p) => P(p).join(',')).join('L') + 'Z', fill: '#DDD6C6', stroke: '#B8B2A4', 'stroke-width': 0.7 }, s);
  for (const c of data.corridors) {
    const a = c.water_path[0], b = c.water_path[c.water_path.length - 1];
    const [x, y] = P([(a[1] + b[1]) / 2, (a[0] + b[0]) / 2]);
    const g = svg('g', { style: 'cursor:pointer' }, s);
    svg('circle', { cx: x, cy: y, r: 9, fill: COL.teal, 'fill-opacity': 0.18, stroke: COL.teal, 'stroke-width': 1.5 }, g);
    svg('circle', { cx: x, cy: y, r: 3.2, fill: COL.teal }, g);
    hover(g, `<b>${c.name}</b><br>${c.water_km} km by water` + (c.road ? ` · ${c.road.km} km by road` : ' · no road'));
    if (onPick) g.addEventListener('click', () => onPick(c));
  }
  // labels, de-overlapped by hand-chosen offsets for the clustered Mumbai trio
  const off = { alibag: [-12, 20, 'end'], uran: [-12, 2, 'end'], nmia: [13, -6, 'start'], hazira: [13, 8, 'start'], jamnagar: [13, -4, 'start'], andaman: [-12, -12, 'end'] };
  for (const c of data.corridors) {
    const a = c.water_path[0], b = c.water_path[c.water_path.length - 1];
    const [x, y] = P([(a[1] + b[1]) / 2, (a[0] + b[0]) / 2]);
    const [dx, dy, anc] = off[c.id] || [12, 4, 'start'];
    text(s, x + dx, y + dy, c.short, { 'text-anchor': anc, class: 'lbl', 'paint-order': 'stroke', stroke: '#E6E2D9', 'stroke-width': 3 });
  }
  host.appendChild(s);
}

// ---------- page chrome
export function chrome(active) {
  const mast = document.querySelector('.mast .in');
  if (mast) {
    mast.innerHTML = `<a class="brand" href="index.html">Hydrofoil Corridors <span>· India</span></a>
      <nav class="nav"><a href="index.html" ${active === 'index' ? 'class="on"' : ''}>Corridors</a>
      <a href="calculator.html" ${active === 'calc' ? 'class="on"' : ''}>Calculator</a>
      <a href="methods.html" ${active === 'methods' ? 'class="on"' : ''}>Methods &amp; sources</a></nav>
      <a class="gh" href="${REPO}">Source on GitHub ↗</a>`;
  }
  const f = document.querySelector('footer .in');
  if (f) {
    f.innerHTML = `An independent open study, not affiliated with Candela, Artemis Technologies, the Maharashtra Maritime Board,
      the Gujarat Maritime Board or any operator. Every number on these pages is computed in your browser from
      <a href="${REPO}/blob/main/web/js/model.js">one model file</a> and open data: OpenStreetMap (ODbL), OSRM, ERA5 via
      Open-Meteo (CC BY 4.0), Survey-of-India boundaries via datameet. Assumptions are ours and labelled; see
      <a href="methods.html">Methods</a>. Code MIT, text and data CC BY 4.0.`;
  }
}

// ---------- verdict for a corridor + vessel under default parameters
export function verdict(r) {
  if (!r.ok) return ['bad', 'out of range'];
  if (r.npv >= 0) return ['good', 'pays its way'];
  if (r.breakevenFare <= r.corr.fare * 1.35) return ['warn', 'close'];
  return ['bad', 'needs support'];
}

// the smallest boat that can fly the corridor on one charge (the P-12 where it can)
export function refVessel(c, p) {
  for (const v of Object.values(VESSELS)) { const r = evaluate(c, v, p); if (r.ok) return r; }
  return evaluate(c, VESSELS.p12, p);
}

export { defaults, evaluate, VESSELS };
