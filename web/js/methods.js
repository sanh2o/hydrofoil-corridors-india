import { loadData, fmt, chrome, REPO } from './common.js';
import { VESSELS, PARAMS, KN } from './model.js';

chrome('methods');
document.getElementById('modellink').href = `${REPO}/blob/main/web/js/model.js`;
const data = await loadData();
const kind = (k) => `<span class="kind ${k}">${k}</span>`;

// corridors
document.getElementById('cortab').innerHTML = '<thead><tr><th>Corridor</th><th class="n">Water km</th><th>Water source</th><th class="n">Road km</th><th class="n">Road free-flow</th><th class="n">Access km</th><th class="n">Headway</th><th class="n">Shelter</th><th class="n">Fare</th></tr></thead><tbody>' +
  data.corridors.map((c) => `<tr><td>${c.name}</td><td class="n">${c.water_km}</td><td class="small">${c.water_src}</td>
    <td class="n">${c.road ? c.road.km : '—'}</td><td class="n">${c.road ? fmt.min(c.road.freeflow_min) : '—'}</td>
    <td class="n">${(c.access_a?.km ?? 0)} + ${(c.access_b?.km ?? 0)}</td><td class="n">${c.headway} min</td><td class="n">${c.shelter}</td>
    <td class="n">${fmt.rs(c.fare)}</td></tr>`).join('') + '</tbody>';

// vessels
const vs = Object.values(VESSELS);
const rows = [
  ['Seats', (v) => v.seats], ['Length', (v) => v.length_m + ' m'], ['Service speed', (v) => `${v.speed_kn} kn (${Math.round(v.speed_kn * KN)} km/h)`],
  ['Hull-borne speed', (v) => v.hull_speed_kn + ' kn'], ['Battery (usable)', (v) => fmt.n(v.batt_kwh) + ' kWh'],
  ['Energy, foiling', (v) => v.e_kwh_km + ' kWh/km'], ['per seat-km', (v) => (v.e_kwh_km / v.seats).toFixed(3) + ' kWh'],
  ['Range at 20 % reserve', (v) => Math.round(v.batt_kwh * 0.8 / (v.e_kwh_km * 1.05)) + ' km'],
  ['Max charging power', (v) => fmt.n(v.max_charge_kw) + ' kW'], ['Foils up to Hs', (v) => v.foil_hs + ' m'], ['Hull-borne up to Hs', (v) => v.hull_hs + ' m'],
  ['Price', (v) => `₹${v.capex_cr} crore`], ['Crew', (v) => v.crew], ['Status', (v) => `<span class="small">${v.status}</span>`],
];
document.getElementById('vtab').innerHTML = `<thead><tr><th></th>${vs.map((v) => `<th>${v.name}</th>`).join('')}</tr></thead><tbody>` +
  rows.map(([l, f]) => `<tr><td>${l}</td>${vs.map((v) => `<td class="${typeof f(v) === 'number' || /^\d|₹/.test(String(f(v))) ? 'n' : ''}">${f(v)}</td>`).join('')}</tr>`).join('') + '</tbody>';
document.getElementById('vnotes').innerHTML = vs.map((v) => `<p><b>${v.name}.</b> ` + Object.entries(v.notes).map(([k, [kd, txt]]) => `${kind(kd)} <i>${k}</i>: ${txt}.`).join(' ') + '</p>').join('');

// waves
const M = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const regs = [...new Set(data.corridors.map((c) => c.region))];
document.getElementById('wavetab').innerHTML = '<table><thead><tr><th>Offshore cell · % of hours with Hs ≤ 1 m</th>' + M.map((m) => `<th class="n">${m}</th>`).join('') + '</tr></thead><tbody>' +
  regs.map((r) => { const c = data.corridors.find((x) => x.region === r); return `<tr><td>${r} (${c.waves.grid[0]}° N, ${c.waves.grid[1]}° E)</td>` + M.map((_, i) => `<td class="n">${Math.round(c.waves.months[String(i + 1)]['le1.0'])}</td>`).join('') + '</tr>'; }).join('') + '</tbody></table>';

// parameters
const G = { ops: 'Timetable & operations', energy: 'Charging & battery', weather: 'Weather', money: 'Costs & finance', compare: 'Diesel comparator & emissions', traveller: 'Traveller' };
document.getElementById('ptab').innerHTML = '<thead><tr><th>Group</th><th>Input</th><th class="n">Reference</th><th class="n">Range</th><th>Kind</th><th>Note</th></tr></thead><tbody>' +
  Object.entries(PARAMS).map(([k, [d, lo, hi, , u, g, label, kd, note]]) => {
    const show = (x) => u === 'share' ? fmt.pct(x) : u === 'on/off' ? (x ? 'on' : 'off') : `${fmt.n(x, x % 1 ? 2 : 0)}`;
    return `<tr><td class="small">${G[g]}</td><td>${label} <code>${k}</code></td><td class="n">${show(d)} ${u === 'share' || u === 'on/off' ? '' : u}</td><td class="n">${show(lo)} – ${show(hi)}</td><td>${kind(kd)}</td><td class="small">${note}</td></tr>`;
  }).join('') + '</tbody>';

document.getElementById('srclist').innerHTML = '<p class="small">Corridor comparators:</p><ul class="small">' +
  Object.entries(data.sources).map(([k, s]) => `<li><code>${k}</code> · <a href="${s.url}">${s.title}</a></li>`).join('') + '</ul>';
