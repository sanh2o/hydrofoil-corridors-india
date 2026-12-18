// node --test tests/  — checks the model against hand calculations and internal consistency.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VESSELS, PARAMS, defaults, leg, schedule, evaluate, crf, hsShare, irrOf, socTimeline, tornado, KN, forDemand } from '../web/js/model.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (±${tol})`);

// flat calm sea: every month 100 % of hours below every threshold
const calm = { months: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [String(i + 1),
  { 'le1.0': 100, 'le1.5': 100, 'le2.0': 100, 'le2.5': 100, 'le3.0': 100, 'le4.0': 100, 'le5.0': 100 }])) };
const C = { id: 'test', name: 'Test', water_km: 20, shelter: 1, congestion: 1, monsoon_closed: false, fare: 1000,
  waves: calm, road: { km: 100, freeflow_min: 90 }, road_obs_min: null, access_a: null, access_b: null, existing: null };
const P = defaults();
const V = VESSELS.p12;

test('parameter table is well formed', () => {
  for (const [k, v] of Object.entries(PARAMS)) {
    assert.equal(v.length, 9, k);
    assert.ok(v[1] <= v[0] && v[0] <= v[2], `${k} default within range`);
  }
});

test('leg time and energy (hand calculation)', () => {
  const L = leg(C, V, P);
  near(L.kmh, 25 * 1.852, 1e-9, 'speed');
  near(L.minutes, 20 / (25 * KN) * 60 + 4, 1e-9, 'minutes');      // 25.9 + 4
  near(L.kwh, 20 * 4.5 * 1.05, 1e-9, 'kWh');                        // 94.5 kWh
});

test('continuous schedule: dwell long enough to put the leg back', () => {
  const S = schedule(C, V, P);
  const need = 94.5 / (400 * 0.92) * 60; // 15.4 min at 400 kW, 92 %
  near(S.dwellA, need, 1e-9, 'dwell A');
  const cycle = 2 * S.L.minutes + 2 * need;                         // ≈ 90.6 min
  assert.equal(S.boatsRun, Math.ceil(cycle / 30));                  // 4 boats at 30-min headway
  assert.equal(S.deps, 32);                                         // 16 h / 30 min
  assert.ok(S.dwellActual >= need - 1e-9, 'actual dwell covers charging');
});

test('the SOC sawtooth never goes below the reserve in continuous mode', () => {
  const { pts, forced } = socTimeline(C, V, P);
  assert.ok(pts.length > 10);
  for (const [, s] of pts) assert.ok(s >= P.reserve_pct / 100 - 1e-9 && s <= 1 + 1e-9);
  assert.equal(forced, 0);
});

test('overnight-only charging needs more boats than charging at the jetty', () => {
  const a = schedule(C, V, P), b = schedule(C, V, { ...P, opp_charge: 0 });
  // usable 268.8 kWh / 94.5 = 2 legs per boat per day; 64 legs → 32 boats
  assert.equal(b.legsBeforeEmpty, 2);
  assert.equal(b.boatsRun, 32);
  assert.ok(b.boatsRun > a.boatsRun);
});

test('out-of-range legs are flagged, not costed', () => {
  const r = evaluate({ ...C, water_km: 90 }, V, P);
  assert.equal(r.ok, false);
  assert.ok(evaluate({ ...C, water_km: 90 }, VESSELS.ef150, P).ok);
});

test('capital recovery factor', () => {
  near(crf(10, 20), 0.11746, 1e-5, 'crf 10 %/20 y');
  near(crf(0, 20), 0.05, 1e-12, 'crf 0 %');
});

test('wave share interpolation', () => {
  const m = { 'le1.0': 50, 'le1.5': 70, 'le2.0': 90, 'le2.5': 95, 'le3.0': 98, 'le4.0': 99, 'le5.0': 100 };
  near(hsShare(m, 1.0, 1), 0.5, 1e-12, 'at 1 m');
  near(hsShare(m, 1.25, 1), 0.6, 1e-12, 'between 1 and 1.5');
  near(hsShare(m, 1.0, 0.5), 0.9, 1e-12, 'sheltered: local 1 m = offshore 2 m');
  near(hsShare(m, 9, 1), 1.0, 1e-12, 'above table');
});

test('annual totals add up', () => {
  const r = evaluate(C, V, P);
  // calm sea, no closure, 4 boats → 1 spare, so availability is covered
  assert.equal(r.spare, 1);
  near(r.legsYr, 64 * 365, 1e-6, 'legs per year');
  near(r.pax, 64 * 365 * 30 * P.load_factor, 1e-6, 'passengers');
  near(r.gridKwh, 64 * 365 * 94.5 / 0.92, 1e-3, 'grid kWh');
  near(r.costPax * r.pax, r.annCapex + r.opex.total, 1e-3, 'cost per passenger × passengers');
  const h = r.cf;
  near(h.calendar, h.night + h.closed + h.weather + h.down + h.docked + h.sailing, 1e-6, 'hour waterfall closes');
});

test('break-even fare: margin is zero there', () => {
  const r = evaluate(C, V, P);
  const at = evaluate({ ...C, fare: r.breakevenFare }, V, P, true);
  near(at.revenue - at.opex.total - at.annCapex, 0, 1, 'annual margin at break-even fare');
});

test('break-even load factor is consistent with the fare', () => {
  const r = evaluate({ ...C, fare: 1500 }, V, P);
  assert.ok(r.breakevenLF > 0 && r.breakevenLF < 1);
  const at = evaluate({ ...C, fare: 1500 }, V, { ...P, load_factor: r.breakevenLF }, true);
  near(at.revenue - at.opex.total - at.annCapex, 0, Math.abs(at.revenue) * 1e-6 + 10, 'margin at break-even LF');
});

test('IRR solves NPV = 0', () => {
  const flows = [-100, 30, 30, 30, 30, 30];
  const r = irrOf(flows);
  near(flows.reduce((a, f, t) => a + f / Math.pow(1 + r, t), 0), 0, 1e-6, 'npv at irr');
});

test('monsoon closure removes Jun–Aug where the rule applies', () => {
  const a = evaluate({ ...C, monsoon_closed: true }, V, P);
  const b = evaluate({ ...C, monsoon_closed: true }, V, { ...P, monsoon_rule: 0 });
  near(a.legsYr / b.legsYr, (365 - 6 - 30 - 31 - 31) / 365, 1e-9, 'open share');
});

test('tornado runs and sorts', () => {
  const t = tornado(C, V, P);
  for (let i = 1; i < t.rows.length; i++) assert.ok(t.rows[i - 1].span >= t.rows[i].span);
});

test('real corridors: data file present and every corridor evaluates', () => {
  const d = JSON.parse(readFileSync(new URL('../web/data/corridors.json', import.meta.url)));
  assert.equal(d.corridors.length, 6);
  for (const c of d.corridors) {
    assert.ok(c.water_km > 3 && c.water_km < 150, c.id);
    for (const v of Object.values(VESSELS)) {
      const r = evaluate(c, v, P);
      if (r.ok) { assert.ok(isFinite(r.costPax) && r.costPax > 0, `${c.id}/${v.id}`); assert.ok(r.cf.time_cf > 0 && r.cf.time_cf < 1); }
    }
  }
});

test('demand curve: bigger boats lose at low demand, win at high demand', () => {
  const lo = (v) => forDemand(C, VESSELS[v], P, 300), hi = (v) => forDemand(C, VESSELS[v], P, 6000);
  assert.ok(lo('p12').costPax < lo('ef150').costPax, 'at 300/day the 30-seat boat is cheaper');
  assert.ok(hi('ef150').costPax < (hi('p12')?.costPax ?? Infinity), 'at 6,000/day the 150-seat boat is cheaper');
  const r = forDemand(C, VESSELS.p12, P, 800);
  assert.ok(r.lf <= 0.85 + 1e-9);
  const check = evaluate(C, VESSELS.p12, { ...P, headway_min: r.headway, load_factor: r.lf });
  near(check.pax / 365, 800, 1e-6, 'demand met');
});
