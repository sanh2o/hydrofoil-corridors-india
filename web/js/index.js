import { loadData, fmt, svg, text, scale, ticks, clear, COL, hover, miniMap, indiaMap, chrome, verdict, refVessel, defaults, evaluate, VESSELS } from './common.js';
import { schedule, demandCurve, DEMAND_LEVELS } from './model.js';

chrome('index');
const data = await loadData();
const india = await (await fetch('data/india.json')).json();
const P = defaults();
const Pc = (c) => ({ ...P, headway_min: c.headway });
const results = data.corridors.map((c) => ({ c, best: refVessel(c, Pc(c)) }));

indiaMap(document.getElementById('india'), india, data, (c) => document.getElementById('card-' + c.id).scrollIntoView({ behavior: 'smooth', block: 'center' }));

// ---------- detour dumbbell
(function detour() {
  const host = document.getElementById('detour');
  const rows = data.corridors.filter((c) => c.road).sort((a, b) => b.road.km / b.water_km - a.road.km / a.water_km);
  const W = 560, rowH = 46, top = 16, left = 150, right = 70, H = top + rows.length * rowH + 30;
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' });
  const max = Math.max(...rows.map((c) => c.road.km));
  const x = scale(0, max * 1.05, left, W - right);
  const g = svg('g', { class: 'grid' }, s);
  for (const t of ticks(max, 5)) { svg('line', { x1: x(t), x2: x(t), y1: top - 4, y2: H - 26 }, g); text(s, x(t), H - 10, t + ' km', { 'text-anchor': 'middle' }); }
  rows.forEach((c, i) => {
    const y = top + i * rowH + rowH / 2;
    text(s, left - 10, y + 4, c.short, { 'text-anchor': 'end', style: 'font-weight:600' });
    svg('line', { x1: x(c.water_km), x2: x(c.road.km), y1: y, y2: y, stroke: COL.line2, 'stroke-width': 3 }, s);
    svg('circle', { cx: x(c.water_km), cy: y, r: 7, fill: COL.teal }, s);
    svg('circle', { cx: x(c.road.km), cy: y, r: 7, fill: COL.terra }, s);
    text(s, x(c.road.km) + 12, y + 4, (c.road.km / c.water_km).toFixed(1) + '×', { class: 'lbl', style: 'font-weight:700' });
    const hit = svg('rect', { x: left, y: y - rowH / 2, width: W - left, height: rowH, fill: 'transparent' }, s);
    hover(hit, `<b>${c.name}</b><br>Water ${c.water_km} km (${c.water_src})<br>Road ${c.road.km} km, OSRM free-flow ${c.road.freeflow_min} min`);
  });
  host.appendChild(s);
  const nr = data.corridors.filter((c) => !c.road);
  if (nr.length) { const p = document.createElement('p'); p.className = 'small'; p.textContent = `Not shown: ${nr.map((c) => c.short).join(', ')} (no road; the comparison is with today's ferry).`; host.appendChild(p); }
})();

// ---------- cards
const cards = document.getElementById('cards');
for (const { c, best } of results) {
  const el = document.createElement('article');
  el.className = 'card cor'; el.id = 'card-' + c.id;
  const r = best, t = r.trav;
  const [cls, word] = verdict(r);
  const fly = r.monthly.filter((m) => m.foil >= 0.75).length;
  el.innerHTML = `
    <div><h3>${c.name}</h3><div class="where">${c.state} · ${c.water_km} km by water${c.road ? ` · ${c.road.km} km by road` : ' · no road'}</div></div>
    <div class="map"></div>
    <div class="stats">
      <div class="stat"><b>${fmt.min(t.hydro)}</b><span>door to door, hydrofoil</span></div>
      <div class="stat"><b>${t.road != null ? fmt.min(t.road) : t.ferry != null ? fmt.min(t.ferry) : '—'}</b><span>${t.road != null ? 'by road' : 'today\'s ferry'}</span></div>
      ${(() => { const sv = t.savedVsRoad != null ? t.savedVsRoad : t.savedVsFerry; return sv == null ? '<div class="stat"><b>—</b><span>saved per trip</span></div>' : sv >= 0 ? `<div class="stat"><b>${fmt.min(sv)}</b><span>saved per trip</span></div>` : `<div class="stat"><b style="color:#C0553A">+${fmt.min(-sv)}</b><span>slower than ${t.savedVsRoad != null ? 'road' : 'today'} (off-peak)</span></div>`; })()}
      <div class="stat"><b>${fmt.rs(r.breakevenFare)}</b><span>break-even fare (${r.v.short})</span></div>
      <div class="stat"><b>${fmt.rs(c.fare)}</b><span>scenario fare</span></div>
      <div class="stat"><b>${fly} mo</b><span>≥ 75 % of hours foilable</span></div>
    </div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="chip ${cls}">${word}</span>
      <span class="small">${r.boats} boats · ${fmt.n(r.paxDay)} passengers/day</span>
      <a class="btn" style="margin-left:auto" href="calculator.html?c=${c.id}&v=${r.v.id}">Open in calculator →</a></div>
    <p class="small" style="margin:0">${c.note}</p>`;
  miniMap(el.querySelector('.map'), data, c, { W: 420 });
  cards.appendChild(el);
}

// ---------- door to door
(function d2d() {
  const host = document.getElementById('d2d');
  const rows = results.map(({ c, best }) => ({ c, t: best.trav }));
  const W = 1180, rowH = 40, top = 10, left = 170, H = top + rows.length * rowH + 30;
  const max = Math.max(...rows.flatMap(({ t }) => [t.road || 0, t.ferry || 0, t.hydro]));
  const x = scale(0, max * 1.04, left, W - 40);
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' });
  const g = svg('g', { class: 'grid' }, s);
  for (let m = 0; m <= max; m += 60) { svg('line', { x1: x(m), x2: x(m), y1: top, y2: H - 26 }, g); text(s, x(m), H - 10, m / 60 + ' h', { 'text-anchor': 'middle' }); }
  rows.forEach(({ c, t }, i) => {
    const y = top + i * rowH + rowH / 2;
    text(s, left - 10, y + 4, c.short, { 'text-anchor': 'end', style: 'font-weight:600' });
    const vals = [[t.road, COL.terra, 'road' + (t.roadNote ? ` (${t.roadNote})` : '')], [t.ferry, COL.ochre, c.existing?.name || 'today\'s boat'], [t.hydro, COL.teal, 'electric hydrofoil']].filter((v) => v[0] != null);
    const lo = Math.min(...vals.map((v) => v[0])), hi = Math.max(...vals.map((v) => v[0]));
    svg('line', { x1: x(lo), x2: x(hi), y1: y, y2: y, stroke: COL.line2, 'stroke-width': 3 }, s);
    for (const [v, col, name] of vals) {
      const dot = svg('circle', { cx: x(v), cy: y, r: 7.5, fill: col, stroke: '#fff', 'stroke-width': 1.5 }, s);
      hover(dot, `<b>${c.short}</b> · ${name}<br><b>${fmt.min(v)}</b> door to door`);
    }
    const ref = t.road != null ? t.road : t.ferry, dd = ref - t.hydro;
    text(s, x(hi) + 12, y + 4, `${dd >= 0 ? '−' : '+'}${fmt.min(Math.abs(dd))} vs ${t.road != null ? 'road' : 'today\'s boat'}`, { class: 'lbl', fill: dd >= 0 ? COL.ink : COL.terra });
  });
  host.appendChild(s);
})();

// ---------- demand curves (small multiples)
const VCOL = { p12: COL.teal, f100: COL.sage, ef150: COL.indigo, f200: COL.ochre };
document.getElementById('dleg').innerHTML = Object.values(VESSELS).map((v) => `<span><i style="background:${VCOL[v.id]}"></i>${v.name}</span>`).join('');
const curves = {};
(function demand() {
  const host = document.getElementById('demand');
  for (const c of data.corridors) {
    const cv = curves[c.id] = Object.fromEntries(Object.values(VESSELS).map((v) => [v.id, demandCurve(c, v, Pc(c), DEMAND_LEVELS)]));
    const card = document.createElement('div'); card.className = 'card';
    card.innerHTML = `<h3 style="font-size:16px">${c.name}</h3>`;
    const W = 380, H = 220, l = 52, r = 10, t = 10, b = 30;
    const all = Object.values(cv).flat().filter(Boolean).map((d) => d.costPax);
    const ymax = Math.min(Math.max(...all), Math.max(c.fare * 2.2, 800));
    const lx = (d) => l + (Math.log10(d) - 2) / 2 * (W - l - r);
    const y = scale(0, ymax, H - b, t);
    const s2 = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' });
    const g = svg('g', { class: 'grid' }, s2);
    for (const tk of ticks(ymax, 4)) { svg('line', { x1: l, x2: W - r, y1: y(tk), y2: y(tk) }, g); text(s2, l - 5, y(tk) + 4, fmt.rs(tk), { 'text-anchor': 'end' }); }
    for (const d of [100, 300, 1000, 3000, 10000]) text(s2, lx(d), H - 10, d >= 1000 ? d / 1000 + 'k' : d, { 'text-anchor': 'middle' });
    svg('line', { x1: l, x2: W - r, y1: y(c.fare), y2: y(c.fare), stroke: COL.ink, 'stroke-dasharray': '4 3' }, s2);
    text(s2, W - r, y(c.fare) - 4, `scenario fare ${fmt.rs(c.fare)}`, { 'text-anchor': 'end', class: 'lbl' });
    for (const [vid, pts] of Object.entries(cv)) {
      const ok = pts.filter((d) => d && d.costPax <= ymax * 1.4);
      if (!ok.length) { continue; }
      svg('polyline', { points: ok.map((d) => `${lx(d.paxDay)},${y(Math.min(d.costPax, ymax))}`).join(' '), fill: 'none', stroke: VCOL[vid], 'stroke-width': 2.2 }, s2);
      for (const d of ok) {
        const dot = svg('circle', { cx: lx(d.paxDay), cy: y(Math.min(d.costPax, ymax)), r: 3, fill: VCOL[vid] }, s2);
        hover(dot, `<b>${VESSELS[vid].short}</b> · ${fmt.n(d.paxDay)} passengers/day<br>${fmt.rs(d.costPax)} per passenger<br>every ${d.headway} min · ${d.boats} boats · ${fmt.pct(d.lf)} full`);
      }
    }
    const none = Object.entries(cv).filter(([, pts]) => pts.every((d) => !d)).map(([vid]) => VESSELS[vid].short);
    card.appendChild(s2);
    const note = document.createElement('p'); note.className = 'small'; note.style.margin = '0';
    note.textContent = 'Year-average passengers a day (log scale).' + (none.length ? ` Cannot fly the route on one charge: ${none.join(', ')}.` : '');
    card.appendChild(note);
    host.appendChild(card);
  }
})();

// ---------- findings, computed from the same model
(function findings() {
  const host = document.getElementById('findings');
  const box = (title, body) => { const d = document.createElement('div'); d.className = 'card'; d.innerHTML = `<h3>${title}</h3><p>${body}</p>`; host.appendChild(d); };
  const rd = data.corridors.filter((c) => c.road);
  const top = rd.reduce((a, b) => (b.road.km / b.water_km > a.road.km / a.water_km ? b : a));
  box('Geometry first', `The road is ${(top.road.km / top.water_km).toFixed(1)}× longer than the water for ${top.name}. Where the detour is small, a fast boat cannot beat a car door to door once the drive to the jetty and the check-in are counted.`);

  const ali = data.byId.alibag, v = VESSELS.p12;
  const on = schedule(ali, v, Pc(ali)), off = schedule(ali, v, { ...Pc(ali), opp_charge: 0 });
  box('Charging at the jetty is the business model', `A P-12 on Gateway–Mandwa uses ≈ ${Math.round(on.L.kwh)} kWh a leg and can fly ${off.legsBeforeEmpty} legs on one overnight charge. A 30-minute timetable with overnight charging only would need ${off.boatsRun} boats; with a ${on.kw} kW charger at each jetty it needs ${on.boatsRun} running boats.`);

  const ra = evaluate(ali, v, Pc(ali));
  box('The battery is a consumable', `In all-day service each Mandwa boat cycles its battery ≈ ${fmt.n(ra.efcPerBoat)} times a year. At ${fmt.n(P.batt_cycles)} cycles of life that is a new pack every ${(P.batt_cycles / ra.efcPerBoat).toFixed(1)} years: about ${fmt.pct(ra.opex.battery / ra.opex.total)} of running costs.`);

  const cfs = results.map(({ c, best }) => [c, best.cf.time_cf]).sort((a, b) => b[1] - a[1]);
  box('Weather and timetables set the capacity factor', `Even the best corridor (${cfs[0][0].short}) keeps a boat sailing only ${fmt.pct(cfs[0][1])} of the year's hours; the rest is night, rough seas, monsoon closure and time at the charger. Costs are paid every day; revenue only arrives in those hours.`);

  const hz = data.byId.hazira, rp = evaluate(hz, VESSELS.p12, Pc(hz)), rb = evaluate(hz, VESSELS.ef150, Pc(hz));
  box('Bigger boats open the gulfs', `Hazira–Ghogha is ≈ ${hz.water_km} km of open gulf. ${rp.ok ? 'A P-12 can just fly it' : 'A P-12 cannot fly it on one charge'}; a 150-seat boat with a ≈ 2 MWh battery ${rb.ok ? `can, at ≈ ${fmt.rs(rb.costPax)} per passenger on a two-hourly timetable` : 'also cannot'}. Range, not seats, is what the bigger class adds first.`);

  const cross = (cid) => { const cv = curves[cid]; const i = DEMAND_LEVELS.findIndex((d, k) => cv.ef150[k] && (!cv.p12[k] || cv.ef150[k].costPax < cv.p12[k].costPax)); return i < 0 ? null : DEMAND_LEVELS[i]; };
  const xa = cross('alibag');
  box('Seats pay only when people come', `On Mumbai–Alibag the 150-seat boat becomes cheaper per passenger than the 30-seat P-12 from about ${xa ? fmt.n(xa) : '—'} passengers a day. Below that, small boats running often give a better service for less: a pilot should start small and add size, not the other way round.`);

  const cheaper = results.filter(({ best }) => best.trav.taxi && best.breakevenFare < best.trav.taxi);
  const withRoad = results.filter(({ best }) => best.trav.taxi);
  box('Premium, not luxury', `The break-even fare in the reference scenario is below a one-way taxi fare on ${cheaper.length} of ${withRoad.length} road corridors (${cheaper.map(({ c }) => c.short).join(', ') || 'none'}). It ranges from ${fmt.rs(Math.min(...results.map((x) => x.best.breakevenFare)))} to ${fmt.rs(Math.max(...results.map((x) => x.best.breakevenFare)))} a seat.`);
})();
