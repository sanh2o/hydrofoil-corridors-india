import { loadData, fmt, svg, text, scale, ticks, nice, clear, COL, hover, miniMap, chrome, verdict } from './common.js';
import { VESSELS, PARAMS, defaults, evaluate, socTimeline, tornado, schedule, demandCurve, DEMAND_LEVELS } from './model.js';

chrome('calc');
const data = await loadData();
const GROUPS = { ops: 'Timetable & operations', energy: 'Charging & battery', weather: 'Weather', money: 'Costs & finance', compare: 'Diesel comparator & emissions', traveller: 'Traveller' };
const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------- state (URL-backed)
const q = new URLSearchParams(location.search);
const state = { c: data.byId[q.get('c')] ? q.get('c') : 'alibag', v: VESSELS[q.get('v')] ? q.get('v') : 'p12', fare: null, p: defaults() };
for (const k of Object.keys(PARAMS)) if (q.has(k) && isFinite(+q.get(k))) state.p[k] = +q.get(k);
if (q.has('fare') && isFinite(+q.get('fare'))) state.fare = +q.get('fare');
if (!q.has('headway_min')) state.p.headway_min = data.byId[state.c].headway;
const pDefault = () => ({ ...defaults(), headway_min: data.byId[state.c].headway });

function corridor() { const c = data.byId[state.c]; return { ...c, fare: state.fare ?? c.fare }; }
function syncURL() {
  const d = pDefault(), u = new URLSearchParams({ c: state.c, v: state.v });
  if (state.fare != null) u.set('fare', state.fare);
  for (const [k, val] of Object.entries(state.p)) if (val !== d[k]) u.set(k, val);
  history.replaceState(null, '', '?' + u.toString());
}

// ---------------------------------------------------------------- controls
const showVal = (k, val) => {
  const unit = PARAMS[k][4];
  if (unit === 'share') return fmt.pct(val, 0);
  if (unit === 'on/off') return val ? 'on' : 'off';
  if (unit.startsWith('₹/month')) return fmt.rs(val) + '/mo';
  if (unit === '₹/kWh' && val >= 1000) return fmt.rs(val) + '/kWh';
  if (k === 'charger_kw' && !val) return 'vessel max';
  return `${fmt.n(val, val % 1 ? (val < 1 ? 3 : 2) : 0)} ${unit}`;
};
function buildControls() {
  const cs = $('c'); cs.innerHTML = data.corridors.map((c) => `<option value="${c.id}">${c.name}</option>`).join('');
  const vs = $('v'); vs.innerHTML = Object.values(VESSELS).map((v) => `<option value="${v.id}">${v.name}</option>`).join('');
  const host = $('params'); host.innerHTML = '';
  for (const [g, title] of Object.entries(GROUPS)) {
    const det = document.createElement('details'); det.className = 'grp'; if (g === 'ops' || g === 'energy') det.open = true;
    det.innerHTML = `<summary>${title}</summary>`;
    for (const [k, [def, lo, hi, step, unit, grp, label, kind, note]] of Object.entries(PARAMS)) {
      if (grp !== g) continue;
      const d = document.createElement('div'); d.className = 'ctl' + (unit === 'on/off' ? ' tog' : '');
      if (unit === 'on/off') d.innerHTML = `<label><input type="checkbox" id="p-${k}"> ${label}</label>`;
      else d.innerHTML = `<label for="p-${k}">${label} <span class="v" id="pv-${k}"></span></label><input type="range" id="p-${k}" min="${lo}" max="${hi}" step="${step}">`;
      d.innerHTML += `<div class="src"><span class="kind ${kind}">${kind}</span> ${note || ''}</div>`;
      det.appendChild(d);
    }
    host.appendChild(det);
  }
  cs.onchange = () => { state.c = cs.value; state.fare = null; state.p.headway_min = data.byId[state.c].headway; render(); };
  vs.onchange = () => { state.v = vs.value; render(); };
  $('fare').oninput = (e) => { state.fare = +e.target.value; render(); };
  for (const k of Object.keys(PARAMS)) {
    const el = $('p-' + k);
    el.oninput = () => { state.p[k] = PARAMS[k][4] === 'on/off' ? (el.checked ? 1 : 0) : +el.value; render(); };
  }
  $('reset').onclick = () => { state.p = pDefault(); state.fare = null; render(); };
  $('copy').onclick = async () => { try { await navigator.clipboard.writeText(location.href); $('copy').textContent = 'Copied'; setTimeout(() => ($('copy').textContent = 'Copy link'), 1200); } catch { /* clipboard blocked */ } };
  $('dl').onclick = () => {
    const r = evaluate(corridor(), VESSELS[state.v], state.p);
    const out = { corridor: state.c, vessel: state.v, fare: corridor().fare, params: state.p, results: slim(r) };
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' }));
    a.download = `hydrofoil_${state.c}_${state.v}.json`; a.click();
  };
}
function syncControls() {
  $('c').value = state.c; $('v').value = state.v;
  const c = corridor(); $('fare').value = c.fare; $('fare-v').textContent = fmt.rs(c.fare);
  $('fare-note').textContent = state.fare != null && state.fare !== data.byId[state.c].fare ? `scenario default ${fmt.rs(data.byId[state.c].fare)}` : data.byId[state.c].fare_note;
  $('vstat').textContent = VESSELS[state.v].status;
  for (const k of Object.keys(PARAMS)) {
    const el = $('p-' + k);
    if (PARAMS[k][4] === 'on/off') el.checked = !!state.p[k];
    else { el.value = state.p[k]; $('pv-' + k).textContent = showVal(k, state.p[k]); }
  }
}
function slim(r) {
  const o = {};
  for (const [k, v] of Object.entries(r)) if (!['corr', 'v', 'p', 'S', 'flows'].includes(k)) o[k] = v;
  o.schedule = { ...r.S }; delete o.schedule.L; o.leg = r.S.L; o.cashflows = r.flows;
  return o;
}

// ---------------------------------------------------------------- render
function render() {
  syncControls(); syncURL();
  const c = corridor(), v = VESSELS[state.v], p = state.p;
  const r = evaluate(c, v, p);
  $('kick').textContent = `${c.state} · ${v.name}`;
  $('title').textContent = c.name;
  $('lede').textContent = c.note;
  const flags = $('flags'); flags.innerHTML = '';
  if (!r.ok) {
    flags.innerHTML = `<div class="flag"><b>Out of range.</b> One ${c.water_km} km leg needs ≈ ${Math.round(r.S.L.kwh)} kWh, but this boat can use only ${Math.round(r.S.usable)} kWh above its ${p.reserve_pct} % reserve (≈ ${Math.round(r.S.usable / (v.e_kwh_km * (1 + p.aux_pct / 100)))} km). Choose a bigger boat, or a shorter corridor.</div>`;
    for (const id of ['kpis', 'trav', 'soc', 'socnums', 'cf', 'months', 'cost', 'cash', 'tornado', 'all', 'costleg']) clear($(id));
    clear($('map')); miniMap($('map'), data, c, { W: 520 });
    sizes(c, p, r);
    return;
  }
  if (!r.hullOk && p.hull_ops) flags.innerHTML += `<div class="flag" style="background:#F2E7CF;color:#8a6115;border-color:#e0c98f">A hull-borne leg would need ≈ ${Math.round(r.S.L.kwh * p.hull_e_factor)} kWh, more than the usable battery: rough-sea hours are cancelled, not sailed slowly.</div>`;
  if (r.S.mode !== 'continuous') flags.innerHTML += `<div class="flag" style="background:#DCE2EC;color:#445B7E;border-color:#b9c5d8">Overnight charging only: each boat flies ${r.S.legsBeforeEmpty} legs a day, so the timetable needs ${r.S.boatsRun} boats.</div>`;
  kpis(r); routeMap(c, r); trav(r); soc(c, v, p, r); cf(r); months(c, v, r); cost(r); cash(r); torn(c, v, p); sizes(c, p, r); table(r);
}

function kpis(r) {
  const [cls, word] = verdict(r);
  const k = [
    [fmt.rs(r.costPax), 'full cost per passenger', ''],
    [fmt.rs(r.breakevenFare), 'break-even fare incl. GST', r.breakevenFare <= r.corr.fare ? 'good' : 'bad'],
    [r.breakevenLF == null ? '> 100 %' : fmt.pct(r.breakevenLF), 'break-even load factor', r.breakevenLF != null && r.breakevenLF <= r.p.load_factor ? 'good' : 'bad'],
    [`${r.boats}`, `boats (${r.S.boatsRun} running${r.spare ? ' + 1 spare' : ''})`, ''],
    [fmt.n(r.paxDay), 'passengers a day (year average)', ''],
    [fmt.pct(r.cf.time_cf, 1), 'capacity factor (sailing hours)', ''],
    [fmt.cr(r.capex.total, 0), 'capital cost', ''],
    [fmt.cr(r.npv, 0), `NPV at ${r.p.wacc} %${r.irr != null ? ` · IRR ${(r.irr * 100).toFixed(1)} %` : ''}`, r.npv >= 0 ? 'good' : 'bad'],
    [r.trav.savedVsRoad != null ? fmt.min(r.trav.savedVsRoad) : fmt.min(r.trav.savedVsFerry), r.trav.savedVsRoad != null ? 'saved vs road, door to door' : 'saved vs today\'s ferry', ''],
  ];
  $('kpis').innerHTML = k.map(([b, s, c]) => `<div class="kpi ${c}"><b>${b}</b><span>${s}</span></div>`).join('') +
    `<div class="kpi"><b><span class="chip ${cls}" style="font-size:12px">${word}</span></b><span>at ${fmt.rs(r.corr.fare)} and ${fmt.pct(r.p.load_factor)} seats sold</span></div>`;
}

function routeMap(c, r) {
  clear($('map')); miniMap($('map'), data, c, { W: 520 });
  $('mapsub').innerHTML = `${c.water_km} km by water (${c.water_src})${c.road ? `; ${c.road.km} km by road (OSRM)` : '; no road'}. Leg: ${fmt.min(r.S.L.minutes)} at ${Math.round(r.S.L.kmh)} km/h incl. ${r.p.transition_min} min manoeuvring.`;
}

function bars(host, rows, { W = 440, unit = (x) => fmt.min(x), max } = {}) {
  const rowH = 30, left = W > 500 ? 190 : 150, H = rows.length * rowH + 8;
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' });
  const mx = max ?? Math.max(...rows.map((r) => r[1] || 0));
  const x = scale(0, mx * 1.18, left, W - 10);
  rows.forEach(([label, val, col, tipText], i) => {
    const y = 4 + i * rowH;
    text(s, left - 8, y + 18, label, { 'text-anchor': 'end' });
    if (val == null) { text(s, left + 4, y + 18, 'n/a', { class: 'lbl', fill: COL.muted }); return; }
    const b = svg('rect', { x: left, y: y + 5, width: Math.max(1, x(val) - left), height: rowH - 10, rx: 3, fill: col }, s);
    text(s, x(val) + 6, y + 19, unit(val), { class: 'lbl' });
    if (tipText) hover(b, tipText);
  });
  host.appendChild(s);
}

function trav(r) {
  const t = r.trav, h = clear($('trav'));
  bars(h, [
    ['Road' + (t.roadNote === 'reported' ? ' (reported)' : ''), t.road, COL.terra, t.roadNote ? `Road: ${t.roadNote}` : null],
    ["Today's boat", t.ferry, COL.ochre, r.corr.existing?.name],
    ['Electric hydrofoil', t.hydro, COL.teal, `Drive to jetty ${fmt.min(t.accA)} + check-in ${r.p.buffer_min} min + wait ${fmt.min(t.wait)} + sail ${fmt.min(r.S.L.minutes)} + 5 min + drive from jetty ${fmt.min(t.accB)}`],
  ]);
  const p = document.createElement('p'); p.className = 'small'; p.style.marginTop = '6px';
  const g = [['taxi', t.gcRoad], ["today's boat", t.gcFerry], ['hydrofoil', t.gcHydro]].filter((x) => x[1] != null);
  p.innerHTML = `Fare + time at ${fmt.rs(r.p.vot_h)}/h: ` + g.map(([n, v]) => `${n} <b class="mono">${fmt.rs(v)}</b>`).join(' · ') +
    (t.taxi ? `. Taxi fare alone ≈ ${fmt.rs(t.taxi)} for ${t.roadKm} km.` : '.') + (t.accessTaxi ? ` Hydrofoil figure includes ≈ ${fmt.rs(t.accessTaxi)} of taxi to and from the jetties.` : '');
  h.appendChild(p);
}

function soc(c, v, p, r) {
  const host = clear($('soc'));
  const A = socTimeline(c, v, p), B = socTimeline(c, v, { ...p, opp_charge: 0 });
  const W = 1000, H = 230, l = 44, rgt = 12, t = 10, b = 28;
  const x = scale(0, p.service_h * 60, l, W - rgt), y = scale(0, 1, H - b, t);
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' });
  svg('rect', { x: l, y: y(p.reserve_pct / 100), width: W - l - rgt, height: y(0) - y(p.reserve_pct / 100), fill: '#B8B2A4', opacity: 0.35 }, s);
  const g = svg('g', { class: 'grid' }, s);
  for (let v2 = 0; v2 <= 1.001; v2 += 0.25) { svg('line', { x1: l, x2: W - rgt, y1: y(v2), y2: y(v2) }, g); text(s, l - 6, y(v2) + 4, Math.round(v2 * 100) + '%', { 'text-anchor': 'end' }); }
  for (let hh = 0; hh <= p.service_h; hh += 2) text(s, x(hh * 60), H - 8, `${String(6 + hh).padStart(2, '0')}:00`, { 'text-anchor': 'middle' });
  const path = (pts, attrs) => svg('polyline', { points: pts.map(([a, bb]) => `${x(a)},${y(bb)}`).join(' '), fill: 'none', 'stroke-linejoin': 'round', ...attrs }, s);
  if (B.pts.length) path(B.pts, { stroke: COL.terra, 'stroke-width': 2, 'stroke-dasharray': '6 4' });
  if (A.pts.length && r.S.mode === 'continuous') path(A.pts, { stroke: COL.teal, 'stroke-width': 2.4 });
  if (B.pts.length) { const last = B.pts[B.pts.length - 1]; text(s, x(last[0]) + 6, y(last[1]) - 6, `spent after ${B.legs} legs`, { class: 'lbl', fill: COL.terra }); }
  host.appendChild(s);
  const S = r.S;
  $('socsub').textContent = S.mode === 'continuous'
    ? `Each leg uses ≈ ${Math.round(S.L.kwh)} kWh (${Math.round(S.L.kwh / v.batt_kwh * 100)} % of the battery). At ${S.kw} kW${p.charge_both ? ' at each jetty' : ' at the city jetty'}, a stop of ${fmt.min(p.charge_both ? S.dwellA : S.dwellA)} puts it back, so the boat can run all day on the timetable.`
    : 'Overnight charging only: the boat flies until the battery reaches its reserve, then waits for the night charge.';
  const nums = [
    [`${Math.round(S.L.kwh)} kWh`, 'energy per leg'], [`${S.kw} kW`, 'charger per berth'],
    [`${fmt.n(r.chargerKwTotal / 1000, 2)} MW`, `grid connection (${r.chargeEnds} end${r.chargeEnds > 1 ? 's' : ''} × ${r.berthsPerEnd} berth)`],
    [fmt.min(S.dwellActual), 'dwell per stop on this timetable'], [`${S.legsBeforeEmpty}`, 'legs on one full charge'],
    [fmt.n(r.efcPerBoat), 'battery cycles per boat-year'], [`${fmt.n(r.gridKwh / 1e6, 2)} GWh`, 'electricity a year'],
    [`${fmt.n(r.whPaxKm)} Wh`, 'per passenger-km'],
  ];
  $('socnums').innerHTML = nums.map(([b2, s2]) => `<div class="stat"><b>${b2}</b><span>${s2}</span></div>`).join('');
}

function cf(r) {
  const host = clear($('cf')), h = r.cf, n = r.S.boatsRun;
  const rows = [
    ['Night (outside service)', h.night / n, COL.line2],
    ['Monsoon closure', h.closed / n, COL.indigo],
    ['Too rough to sail', h.weather / n, COL.terra],
    ['Boat unavailable', h.down / n, COL.ochre],
    ['At the jetty / idle', h.docked / n, COL.tealS],
    ['Sailing', h.sailing / n, COL.teal],
  ];
  const W = 440, rowH = 28, left = 170, H = rows.length * rowH + 44;
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' });
  const x = scale(0, 8760, left, W - 56);
  let acc = 0;
  rows.forEach(([label, val, col], i) => {
    const y = 4 + i * rowH;
    text(s, left - 8, y + 18, label, { 'text-anchor': 'end' });
    svg('rect', { x: x(acc), y: y + 5, width: Math.max(1, x(acc + val) - x(acc)), height: rowH - 10, rx: 2, fill: col }, s);
    text(s, x(acc + val) + 5, y + 19, `${fmt.n(val)} h`, { class: 'lbl' });
    acc += val;
  });
  text(s, 0, H - 24, `Capacity factor: sailing ${fmt.pct(h.time_cf, 1)} of the year's hours`, { class: 'lbl', style: 'font-weight:700' });
  text(s, 0, H - 8, `Seat-km capacity factor ${fmt.pct(h.seat_cf, 1)} (passenger-km ÷ seats × speed × 8,760 h)`, { class: 'lbl' });
  host.appendChild(s);
}

function months(c, v, r) {
  const host = clear($('months'));
  $('wsub').textContent = `Share of 06–21 h hours a ${v.short} boat can foil (local Hs ≤ ${v.foil_hs} m), must sail hull-borne (≤ ${v.hull_hs} m) or stays in port. ERA5 2015–2024 at ${c.waves.grid[0]}° N, ${c.waves.grid[1]}° E (open sea), scaled by a shelter factor of ${c.shelter} for this route.`;
  const W = 440, H = 190, l = 34, b = 24, t = 8;
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' });
  const bw = (W - l - 6) / 12, y = scale(0, 1, H - b, t);
  const M = 'JFMAMJJASOND';
  for (let v2 = 0; v2 <= 1.001; v2 += 0.5) text(s, l - 5, y(v2) + 4, Math.round(v2 * 100) + '%', { 'text-anchor': 'end' });
  r.monthly.forEach((m, i) => {
    let acc = 0; const x0 = l + i * bw + 3;
    for (const [k, col, name] of [['foil', COL.teal, 'foiling'], ['hull', COL.ochre, 'hull-borne'], ['cancel', COL.terra, 'too rough'], ['closed', COL.indigo, 'monsoon closure']]) {
      const val = m[k]; if (val <= 0) continue;
      const rc = svg('rect', { x: x0, y: y(acc + val), width: bw - 6, height: y(acc) - y(acc + val), fill: col }, s);
      hover(rc, `<b>${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[i]}</b> · ${name} ${fmt.pct(val)}`);
      acc += val;
    }
    text(s, x0 + (bw - 6) / 2, H - 8, M[i], { 'text-anchor': 'middle' });
  });
  host.appendChild(s);
  const lg = document.createElement('div'); lg.className = 'legend';
  lg.innerHTML = '<span><i style="background:#1A6B6D"></i>foiling</span><span><i style="background:#B58129"></i>hull-borne</span><span><i style="background:#C0553A"></i>too rough</span><span><i style="background:#445B7E"></i>monsoon closure</span>';
  host.appendChild(lg);
}

function cost(r) {
  const host = clear($('cost'));
  const pax = r.pax, ann = (cap, life) => cap * (r.p.wacc / 100) / (1 - Math.pow(1 + r.p.wacc / 100, -life));
  const e = [
    ['Boats (capital)', ann(r.capex.boats, r.p.life_vessel), COL.slate],
    ['Chargers (capital)', ann(r.capex.chargers, r.p.life_charger), COL.indigo],
    ['Jetties (capital)', ann(r.capex.jetties, r.p.life_terminal), '#7d8a94'],
    ['Crew', r.opex.crew, COL.ochre], ['Jetty staff', r.opex.jetty_staff, '#d4a85a'],
    ['Maintenance + insurance', r.opex.maintenance + r.opex.insurance, COL.sage],
    ['Battery replacement', r.opex.battery, COL.terra], ['Electricity', r.opex.energy + r.opex.demand, COL.teal],
    ['Levy + overheads', r.opex.levy + r.opex.overhead, COL.line2],
  ];
  const dz = r.dz, dann = ann(dz.capexBoats, r.p.life_vessel);
  const d = [
    ['Boats (capital)', dann, COL.slate], ['Chargers (capital)', 0, COL.indigo], ['Jetties (capital)', ann(r.capex.jetties, r.p.life_terminal), '#7d8a94'],
    ['Crew', dz.opex.crew, COL.ochre], ['Jetty staff', dz.opex.jetty_staff, '#d4a85a'],
    ['Maintenance + insurance', dz.opex.maintenance + dz.opex.insurance, COL.sage], ['Battery replacement', 0, COL.terra],
    ['Diesel', dz.opex.fuel, '#8c5a3c'], ['Levy + overheads', dz.opex.levy + dz.opex.overhead, COL.line2],
  ];
  $('costleg').innerHTML = [...e, ['Diesel', 0, '#8c5a3c']].map(([n, , col]) => `<span><i style="background:${col}"></i>${n}</span>`).join('');
  const W = 1000, rowH = 54, left = 190, H = 2 * rowH + 40;
  const totE = e.reduce((a, x) => a + x[1], 0) / pax, totD = d.reduce((a, x) => a + x[1], 0) / pax;
  const max = Math.max(totE, totD, r.corr.fare / (1 + r.p.gst_pct / 100)) * 1.1;
  const x = scale(0, max, left, W - 80);
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' });
  const g = svg('g', { class: 'grid' }, s);
  for (const tk of ticks(max, 6)) { svg('line', { x1: x(tk), x2: x(tk), y1: 6, y2: H - 30 }, g); text(s, x(tk), H - 12, fmt.rs(tk), { 'text-anchor': 'middle' }); }
  [[`Electric hydrofoil`, e, totE], [`Diesel fast boat`, d, totD]].forEach(([label, parts, tot], i) => {
    const y = 8 + i * rowH; let acc = 0;
    text(s, left - 8, y + 24, label, { 'text-anchor': 'end', style: 'font-weight:600' });
    for (const [n, val, col] of parts) {
      if (val <= 0) continue; const w = val / pax;
      const rc = svg('rect', { x: x(acc), y: y + 8, width: Math.max(0.5, x(acc + w) - x(acc)), height: rowH - 22, fill: col }, s);
      hover(rc, `<b>${n}</b><br>${fmt.rs(w)} per passenger · ${fmt.cr(val, 2)} a year`); acc += w;
    }
    text(s, x(acc) + 6, y + 27, fmt.rs(tot), { class: 'lbl', style: 'font-weight:700' });
  });
  const nf = r.corr.fare / (1 + r.p.gst_pct / 100);
  svg('line', { x1: x(nf), x2: x(nf), y1: 2, y2: H - 30, stroke: COL.ink, 'stroke-width': 1.6, 'stroke-dasharray': '4 3' }, s);
  text(s, x(nf) + 4, 12, `fare ex-GST ${fmt.rs(nf)}`, { class: 'lbl' });
  host.appendChild(s);
  const p = document.createElement('p'); p.className = 'small';
  p.innerHTML = `CO₂ a year: electric ≈ <b class="mono">${fmt.n(r.co2t)} t</b> (grid at ${r.p.grid_co2} kg/kWh) vs diesel ≈ <b class="mono">${fmt.n(r.dz.co2t)} t</b> (${fmt.n(r.dz.fuelL / 1000)} kL of fuel). The diesel boat is our comparator with the same seats, speed and timetable; see Methods.`;
  host.appendChild(p);
}

function cash(r) {
  const host = clear($('cash'));
  const f = r.flows, rate = r.p.wacc / 100;
  let cum = 0; const cums = f.map((x, t) => (cum += x / Math.pow(1 + rate, t)));
  const W = 440, H = 220, l = 62, b = 26, t = 10;
  const lo = Math.min(...f, ...cums, 0), hi = Math.max(...f, ...cums, 0);
  const y = scale(lo, hi, H - b, t), x = (i) => l + i * ((W - l - 10) / f.length);
  const bw = (W - l - 10) / f.length - 3;
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' });
  svg('line', { x1: l, x2: W - 10, y1: y(0), y2: y(0), stroke: COL.line2 }, s);
  const span = hi - lo, step = nice(span / 4);
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) text(s, l - 6, y(v) + 4, fmt.cr(v, 0), { 'text-anchor': 'end' });
  f.forEach((val, i) => {
    const rc = svg('rect', { x: x(i), y: Math.min(y(0), y(val)), width: bw, height: Math.abs(y(val) - y(0)), fill: val >= 0 ? COL.sage : COL.terra, opacity: 0.75 }, s);
    hover(rc, `<b>Year ${i}</b><br>cash ${fmt.cr(val, 2)}<br>cumulative discounted ${fmt.cr(cums[i], 2)}`);
    if (i % 5 === 0) text(s, x(i) + bw / 2, H - 8, 'y' + i, { 'text-anchor': 'middle' });
  });
  svg('polyline', { points: cums.map((v, i) => `${x(i) + bw / 2},${y(v)}`).join(' '), fill: 'none', stroke: COL.ink, 'stroke-width': 2 }, s);
  host.appendChild(s);
}

function torn(c, v, p) {
  const host = clear($('tornado'));
  const T = tornado(c, v, p);
  const rows = T.rows.slice(0, 8);
  const W = 440, rowH = 26, left = 175, H = rows.length * rowH + 30;
  const lo = Math.min(T.base, ...rows.map((r) => Math.min(r.low, r.high))), hi = Math.max(T.base, ...rows.map((r) => Math.max(r.low, r.high)));
  const pad = (hi - lo) * 0.15 || 1;
  const x = scale(lo - pad, hi + pad, left, W - 50);
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' });
  svg('line', { x1: x(T.base), x2: x(T.base), y1: 0, y2: H - 22, stroke: COL.ink, 'stroke-width': 1.2 }, s);
  text(s, x(T.base), H - 6, `${fmt.rs(T.base)} per passenger`, { 'text-anchor': 'middle', class: 'lbl' });
  rows.forEach((r, i) => {
    const y = 2 + i * rowH;
    text(s, left - 8, y + 16, r.label, { 'text-anchor': 'end' });
    for (const [val, col, side] of [[r.low, COL.sage, '−25 %'], [r.high, COL.terra, '+25 %']]) {
      const rc = svg('rect', { x: Math.min(x(T.base), x(val)), y: y + 4, width: Math.max(1, Math.abs(x(val) - x(T.base))), height: rowH - 8, fill: col, opacity: 0.8 }, s);
      hover(rc, `<b>${r.label}</b> ${side}<br>${fmt.rs(val)} per passenger`);
    }
  });
  host.appendChild(s);
}

const VCOL = { p12: COL.teal, f100: COL.sage, ef150: COL.indigo, f200: COL.ochre };
function sizes(c, p, rNow) {
  const host = clear($('sizes'));
  const lg = document.createElement('div'); lg.className = 'legend';
  lg.innerHTML = Object.values(VESSELS).map((v) => `<span><i style="background:${VCOL[v.id]}"></i>${v.name}</span>`).join('') + '<span>● current scenario</span>';
  host.appendChild(lg);
  const cv = Object.fromEntries(Object.values(VESSELS).map((v) => [v.id, demandCurve(c, v, p, DEMAND_LEVELS)]));
  const W = 1000, H = 300, l = 64, r = 14, t = 12, b = 34;
  const all = Object.values(cv).flat().filter(Boolean).map((d) => d.costPax);
  if (!all.length) { host.insertAdjacentHTML('beforeend', '<p class="small">No boat can fly this corridor on one charge with these settings.</p>'); return; }
  const ymax = Math.min(Math.max(...all), Math.max(c.fare * 2.5, 1000));
  const lx = (d) => l + (Math.log10(d) - 2) / 2 * (W - l - r);
  const y = scale(0, ymax, H - b, t);
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' });
  const g = svg('g', { class: 'grid' }, s);
  for (const tk of ticks(ymax, 5)) { svg('line', { x1: l, x2: W - r, y1: y(tk), y2: y(tk) }, g); text(s, l - 6, y(tk) + 4, fmt.rs(tk), { 'text-anchor': 'end' }); }
  for (const d of [100, 200, 500, 1000, 2000, 5000, 10000]) { svg('line', { x1: lx(d), x2: lx(d), y1: t, y2: H - b }, g); text(s, lx(d), H - 14, fmt.n(d), { 'text-anchor': 'middle' }); }
  text(s, (l + W) / 2, H - 1, 'year-average passengers a day (log scale)', { 'text-anchor': 'middle' });
  svg('line', { x1: l, x2: W - r, y1: y(c.fare), y2: y(c.fare), stroke: COL.ink, 'stroke-dasharray': '4 3' }, s);
  text(s, W - r, y(c.fare) - 5, `fare ${fmt.rs(c.fare)}`, { 'text-anchor': 'end', class: 'lbl' });
  for (const [vid, pts] of Object.entries(cv)) {
    const ok = pts.filter((d) => d && d.costPax <= ymax * 1.5);
    if (!ok.length) continue;
    svg('polyline', { points: ok.map((d) => `${lx(d.paxDay)},${y(Math.min(d.costPax, ymax))}`).join(' '), fill: 'none', stroke: VCOL[vid], 'stroke-width': vid === state.v ? 3 : 2 }, s);
    for (const d of ok) {
      const dot = svg('circle', { cx: lx(d.paxDay), cy: y(Math.min(d.costPax, ymax)), r: 3.5, fill: VCOL[vid] }, s);
      hover(dot, `<b>${VESSELS[vid].short}</b> · ${fmt.n(d.paxDay)} passengers/day<br>${fmt.rs(d.costPax)} per passenger<br>a boat every ${d.headway} min · ${d.boats} boats · ${fmt.pct(d.lf)} full · capital ${fmt.cr(d.capex, 0)}`);
    }
  }
  if (rNow.ok && rNow.paxDay >= 100 && rNow.paxDay <= 10000 && rNow.costPax <= ymax) {
    svg('circle', { cx: lx(rNow.paxDay), cy: y(rNow.costPax), r: 7, fill: 'none', stroke: COL.ink, 'stroke-width': 2 }, s);
  }
  host.appendChild(s);
  const none = Object.entries(cv).filter(([, pts]) => pts.every((d) => !d)).map(([vid]) => VESSELS[vid].short);
  if (none.length) host.insertAdjacentHTML('beforeend', `<p class="small">Cannot fly this corridor on one charge: ${none.join(', ')}.</p>`);
}

function table(r) {
  const rows = [
    ['Leg: distance', `${r.corr.water_km} km`], ['Leg: time incl. manoeuvring', fmt.min(r.S.L.minutes)], ['Leg: energy (incl. hotel load)', `${fmt.n(r.S.L.kwh, 1)} kWh`],
    ['Range above reserve', `${fmt.n(r.S.rangeKm)} km`], ['Departures per direction per day', r.S.deps], ['Round-trip cycle on timetable', fmt.min(r.S.cycle)],
    ['Boats running / spare', `${r.S.boatsRun} / ${r.spare}`], ['Legs a year (after weather, closure, availability)', fmt.n(r.legsYr)],
    ['Seats offered a year', fmt.n(r.seatLegs)], ['Passengers a year', fmt.n(r.pax)], ['Passenger-km a year', fmt.n(r.paxKm)],
    ['Electricity from grid', `${fmt.n(r.gridKwh)} kWh`], ['Charger capacity installed', `${fmt.n(r.chargerKwTotal)} kW`],
    ['Battery cycles per boat-year', fmt.n(r.efcPerBoat)], ['Battery packs per boat-year', fmt.n(r.battRate, 2)],
    ['Capital: boats', fmt.cr(r.capex.boats, 2)], ['Capital: chargers', fmt.cr(r.capex.chargers, 2)], ['Capital: jetties', fmt.cr(r.capex.jetties, 2)], ['Capital: total', fmt.cr(r.capex.total, 2)],
    ['Annualised capital', fmt.cr(r.annCapex, 2)],
    ...Object.entries(r.opex).filter(([k]) => k !== 'total').map(([k, v]) => ['Running cost: ' + k.replace('_', ' '), fmt.cr(v, 2)]),
    ['Running cost: total', fmt.cr(r.opex.total, 2)], ['Full annual cost', fmt.cr(r.annual, 2)],
    ['Cost per passenger', fmt.rs(r.costPax)], ['Cost per passenger-km', `₹${fmt.n(r.costPaxKm, 1)}`], ['Break-even fare (incl. GST)', fmt.rs(r.breakevenFare)],
    ['Fare ex-GST', fmt.rs(r.netFare)], ['Revenue a year', fmt.cr(r.revenue, 2)], ['Cash after running costs a year', fmt.cr(r.ebitda, 2)],
    ['NPV (20 years)', fmt.cr(r.npv, 2)], ['IRR', r.irr == null ? '—' : (r.irr * 100).toFixed(1) + ' %'], ['Simple payback', isFinite(r.payback) ? r.payback.toFixed(1) + ' years' : 'never'],
    ['Capital grant for NPV = 0', fmt.pct(r.vgfPct)], ['Capacity factor (sailing hours)', fmt.pct(r.cf.time_cf, 1)], ['Seat-km capacity factor', fmt.pct(r.cf.seat_cf, 1)],
    ['Diesel comparator: cost per passenger', fmt.rs(r.dz.costPax)], ['CO₂ a year: electric / diesel', `${fmt.n(r.co2t)} t / ${fmt.n(r.dz.co2t)} t`],
  ];
  $('all').innerHTML = '<tbody>' + rows.map(([a, b]) => `<tr><td>${a}</td><td class="n">${b}</td></tr>`).join('') + '</tbody>';
}

buildControls();
render();
