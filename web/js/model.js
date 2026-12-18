// Hydrofoil corridor model: one module used by every page and by tests/model.test.mjs.
// Pure functions; no DOM. All money in rupees (₹), energy in kWh, time in minutes unless named otherwise.
// Every default below is listed with its source or marked as our assumption on the Methods page,
// which is generated from PARAMS and VESSELS so the text cannot drift from the code.

export const KN = 1.852; // km per nautical mile

// ---------------------------------------------------------------- vessels
// src: 'maker' = manufacturer spec; 'reported' = press / officials; 'ours' = our assumption or scaling
export const VESSELS = {
  p12: {
    id: 'p12', name: 'P-12 class · 30 seats', short: '30-seat', seats: 30,
    status: 'In service (Stockholm since 2024; Mumbai trial "Devyaan", Dec 2026)',
    speed_kn: 25, hull_speed_kn: 12, batt_kwh: 336, e_kwh_km: 4.5, max_charge_kw: 400,
    foil_hs: 1.0, hull_hs: 2.0, capex_cr: 22, crew: 2, length_m: 12,
    notes: {
      speed_kn: ['maker', 'Candela P-12 Shuttle: 25 kn service speed'],
      batt_kwh: ['maker', '336 kWh usable (378 kWh nominal)'],
      e_kwh_km: ['ours', 'usable battery ÷ rated range: 336 kWh ÷ 74 km (40 nm at 25 kn) = 4.5 kWh/km. Conservative: press reports of 3–4 kWh/nm would give 1.6–2.2 kWh/km'],
      max_charge_kw: ['ours', '≈ 336 kWh in "about 50 min" (Candela regional CEO, reported) → ≈ 400 kW'],
      foil_hs: ['maker', 'foils in Hs up to 1 m; hull-borne up to Hs 2 m'],
      capex_cr: ['reported', 'Ports Minister: MMB to buy 12 boats at about ₹22 crore each (Nov 2026). Maker list price €1.7–2.5 M'],
      hull_speed_kn: ['ours', 'displacement-mode speed in waves above the foiling limit'],
      crew: ['ours', 'captain + deckhand'],
    },
  },
  f100: {
    id: 'f100', name: '100-seat foiling ferry (concept)', short: '100-seat', seats: 100,
    status: 'Concept: our scaling between the P-12 and the 150-seat class',
    speed_kn: 30, hull_speed_kn: 14, batt_kwh: 1100, e_kwh_km: 10, max_charge_kw: 1500,
    foil_hs: 1.5, hull_hs: 3.0, capex_cr: 55, crew: 3, length_m: 20,
    notes: {
      e_kwh_km: ['ours', '0.10 kWh per seat-km (P-12: 0.15; larger foils are more efficient per seat)'],
      batt_kwh: ['ours', 'sized for ≈ 110 km per charge at 10 kWh/km'],
      capex_cr: ['ours', '≈ ₹0.55 crore per seat (P-12 ≈ ₹0.73 crore per seat)'],
      foil_hs: ['ours', 'between the P-12 (1 m) and the 24 m class (2.5 m)'],
    },
  },
  ef150: {
    id: 'ef150', name: '150-seat class (24 m, EF-24 type)', short: '150-seat', seats: 150,
    status: 'Three 24 m, 150-seat electric foiling ferries delivered in Belfast (Jan 2026, maker); not yet in Indian service',
    speed_kn: 34, hull_speed_kn: 15, batt_kwh: 2000, e_kwh_km: 13.5, max_charge_kw: 2000,
    foil_hs: 2.5, hull_hs: 4.0, capex_cr: 75, crew: 3, length_m: 24,
    notes: {
      speed_kn: ['maker', 'Artemis EF-24 Passenger: 34 kn cruise, 36 kn top; foiling range 70 nm (current maker page)'],
      foil_hs: ['maker', 'designed to foil in Hs 2.5 m, displacement mode to 4 m (towards DNV class)'],
      e_kwh_km: ['ours', 'no public figure: 0.09 kWh per seat-km assumed'],
      batt_kwh: ['ours', 'no public figure: sized so 70 nm (130 km) × 13.5 kWh/km fits with a reserve'],
      capex_cr: ['ours', 'no public price: ₹0.5 crore per seat assumed'],
    },
  },
  f200: {
    id: 'f200', name: '200-seat foiling ferry (extrapolation)', short: '200-seat', seats: 200,
    status: 'Extrapolation: no 200-seat electric foiling ferry exists yet',
    speed_kn: 32, hull_speed_kn: 15, batt_kwh: 2500, e_kwh_km: 17, max_charge_kw: 2500,
    foil_hs: 2.5, hull_hs: 4.0, capex_cr: 95, crew: 4, length_m: 28,
    notes: {
      e_kwh_km: ['ours', '0.085 kWh per seat-km'],
      capex_cr: ['ours', '≈ ₹0.48 crore per seat'],
      batt_kwh: ['ours', '≈ 125 km per charge with reserve'],
    },
  },
};

// ---------------------------------------------------------------- parameters
// [default, min, max, step, unit, group, label, source-kind, note]
export const PARAMS = {
  service_h:      [16, 6, 24, 1, 'h/day', 'ops', 'Service window', 'ours', '06:00–22:00'],
  headway_min:    [30, 10, 180, 5, 'min', 'ops', 'Headway (each direction)', 'ours', 'each corridor has its own default: 30 min in Mumbai, 60–120 min on the long routes'],
  dwell_min:      [10, 5, 40, 1, 'min', 'ops', 'Minimum dwell at each jetty', 'ours', 'alight + board 30–150 people; charging happens here'],
  transition_min: [4, 0, 10, 1, 'min', 'ops', 'Manoeuvring per leg', 'ours', 'leaving/berthing; maker quotes ≈ 2 min foil take-off/landing'],
  load_factor:    [0.5, 0.1, 1, 0.05, 'share', 'ops', 'Seat load factor', 'ours', 'average share of seats sold over the whole day, peak and off-peak'],
  avail:          [0.95, 0.8, 1, 0.01, 'share', 'ops', 'Technical availability', 'ours', 'share of days a boat is fit to sail'],
  opp_charge:     [1, 0, 1, 1, 'on/off', 'energy', 'Charge at the jetty between trips', 'ours', 'off = overnight charging only'],
  charge_both:    [1, 0, 1, 1, 'on/off', 'energy', 'Chargers at both ends', 'ours', 'off = charger at the city end only'],
  charger_kw:     [0, 0, 4000, 50, 'kW', 'energy', 'Charger power per berth (0 = vessel max)', 'ours', ''],
  charge_eff:     [0.92, 0.8, 0.98, 0.01, 'share', 'energy', 'Grid-to-battery efficiency', 'ours', ''],
  aux_pct:        [5, 0, 20, 1, '%', 'energy', 'Hotel load (AC, lights, pumps)', 'ours', 'on top of propulsion energy'],
  reserve_pct:    [20, 5, 40, 1, '%', 'energy', 'Battery reserve never used', 'ours', 'safety + battery life'],
  hull_ops:       [1, 0, 1, 1, 'on/off', 'weather', 'Sail hull-borne when too rough to foil', 'ours', 'off = cancel instead'],
  hull_e_factor:  [1.6, 1, 3, 0.1, '×', 'weather', 'Energy per km when hull-borne', 'ours', 'relative to foiling'],
  monsoon_rule:   [1, 0, 1, 1, 'on/off', 'weather', 'Apply MMB monsoon closure where it applies', 'reported', 'Gateway–Mandwa passenger boats stop 26 May – 31 Aug'],
  tariff_kwh:     [8.84, 4, 15, 0.1, '₹/kWh', 'money', 'Electricity (energy + wheeling)', 'reported', 'MSEDCL FY26 proposal for HT EV charging: ₹7.40/kVAh + ₹1.44 wheeling'],
  demand_kva:     [80, 0, 500, 5, '₹/kVA/month', 'money', 'Demand charge', 'reported', 'same MSEDCL proposal'],
  diesel_l:       [92, 60, 130, 1, '₹/L', 'money', 'Diesel price (comparator)', 'ours', 'Mumbai retail, approx.'],
  charger_cr_mw:  [3, 1, 8, 0.25, '₹ crore/MW', 'money', 'Charger + grid connection cost', 'ours', 'DC charger, transformer, cabling'],
  terminal_cr:    [8, 0, 40, 1, '₹ crore', 'money', 'Jetty upgrade per end', 'ours', 'floating pontoon, gangway, shelter'],
  captain_month:  [90000, 30000, 200000, 5000, '₹/month', 'money', 'Captain pay', 'ours', ''],
  deck_month:     [35000, 15000, 80000, 1000, '₹/month', 'money', 'Deckhand pay', 'ours', ''],
  relief:         [1.3, 1, 1.6, 0.05, '×', 'money', 'Crew relief factor', 'ours', 'leave, training, sickness'],
  terminal_month: [500000, 0, 2000000, 50000, '₹/month', 'money', 'Staff per jetty', 'ours', 'ticketing, security, berthing'],
  maint_pct:      [4, 1, 10, 0.5, '% of boat cost/yr', 'money', 'Maintenance', 'ours', 'foils, pods, hull, electronics'],
  insur_pct:      [1.5, 0.5, 4, 0.1, '% of boat cost/yr', 'money', 'Insurance', 'ours', ''],
  batt_cost_kwh:  [40000, 10000, 80000, 1000, '₹/kWh', 'money', 'Replacement battery', 'ours', 'marine pack, installed'],
  batt_cycles:    [3000, 1000, 8000, 250, 'cycles', 'money', 'Battery life (full cycles)', 'ours', 'equivalent full cycles to end of life'],
  batt_cal_yr:    [10, 5, 15, 1, 'years', 'money', 'Battery calendar life', 'ours', ''],
  levy_pax:       [15, 0, 100, 1, '₹/passenger', 'money', 'Port / jetty levy', 'ours', ''],
  overhead_pct:   [12, 0, 30, 1, '% of opex', 'money', 'Overheads and marketing', 'ours', ''],
  gst_pct:        [5, 0, 18, 1, '%', 'money', 'GST on fares', 'reported', 'passenger transport by vessel'],
  wacc:           [11, 4, 18, 0.5, '%/yr', 'money', 'Cost of capital', 'ours', 'real-terms, private operator'],
  life_vessel:    [20, 10, 30, 1, 'years', 'money', 'Boat life', 'ours', ''],
  life_charger:   [12, 5, 20, 1, 'years', 'money', 'Charger life', 'ours', ''],
  life_terminal:  [25, 10, 40, 1, 'years', 'money', 'Jetty life', 'ours', ''],
  diesel_capex_x: [0.35, 0.15, 1, 0.05, '×', 'compare', 'Diesel boat cost vs electric foil', 'ours', 'same seats and speed'],
  diesel_l_km30:  [2.5, 1, 6, 0.1, 'L/km', 'compare', 'Diesel fast-boat fuel use at 30 seats', 'ours', 'scaled to other sizes as (seats ÷ 30)^0.7: 150 seats → 7.7 L/km'],
  diesel_maint_pct:[6, 2, 12, 0.5, '% of boat cost/yr', 'compare', 'Diesel boat maintenance', 'ours', 'engines, gearboxes'],
  grid_co2:       [0.71, 0, 1.2, 0.01, 'kg CO₂/kWh', 'compare', 'Grid emission factor', 'reported', 'CEA CO₂ baseline database, approx.'],
  vot_h:          [500, 50, 3000, 50, '₹/hour', 'traveller', 'Value of a traveller\'s time', 'ours', 'premium commuter / airport passenger'],
  taxi_km:        [22, 10, 50, 1, '₹/km', 'traveller', 'Taxi fare (road comparator)', 'ours', 'app-cab sedan, before tolls'],
  buffer_min:     [10, 0, 30, 1, 'min', 'traveller', 'Check-in buffer at the jetty', 'ours', ''],
};

export function defaults() {
  const o = {};
  for (const [k, v] of Object.entries(PARAMS)) o[k] = v[0];
  return o;
}

const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const HS_STEPS = [1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0];

// share (0..1) of daytime hours with local Hs <= limit, from the offshore monthly table and a shelter factor
export function hsShare(month, limit, shelter) {
  const x = limit / shelter; // offshore Hs that corresponds to the local limit
  const val = (t) => month['le' + t.toFixed(1)] / 100;
  if (x >= HS_STEPS[HS_STEPS.length - 1]) return val(5.0);
  if (x <= HS_STEPS[0]) return val(1.0) * Math.max(0, x / HS_STEPS[0]);
  for (let i = 1; i < HS_STEPS.length; i++) {
    const a = HS_STEPS[i - 1], b = HS_STEPS[i];
    if (x <= b) return val(a) + (val(b) - val(a)) * (x - a) / (b - a);
  }
  return 1;
}

// MMB closes Gateway–Mandwa passenger boats 26 May – 31 Aug: closure fraction per month
export function closureByMonth(corr, p) {
  const c = new Array(12).fill(0);
  if (p.monsoon_rule && corr.monsoon_closed) { c[4] = 6 / 31; c[5] = 1; c[6] = 1; c[7] = 1; }
  return c;
}

export function crf(ratePct, years) {
  const r = ratePct / 100;
  if (r === 0) return 1 / years;
  return r / (1 - Math.pow(1 + r, -years));
}

// ---------------------------------------------------------------- one boat, one day
export function leg(corr, v, p, mode = 'foil') {
  const km = corr.water_km;
  const kn = mode === 'foil' ? v.speed_kn : v.hull_speed_kn;
  const kmh = kn * KN;
  const minutes = (km / kmh) * 60 + p.transition_min;
  const ef = mode === 'foil' ? 1 : p.hull_e_factor;
  const kwh = km * v.e_kwh_km * ef * (1 + p.aux_pct / 100);
  return { km, kmh, minutes, kwh };
}

export function chargerKw(v, p) {
  return p.charger_kw > 0 ? Math.min(p.charger_kw, v.max_charge_kw) : v.max_charge_kw;
}

// Steady-state schedule: dwell needed so that each leg's energy is put back during stops.
export function schedule(corr, v, p) {
  const L = leg(corr, v, p);
  const usable = v.batt_kwh * (1 - p.reserve_pct / 100);
  const rangeOk = L.kwh <= usable;
  const kw = chargerKw(v, p);
  const kwIn = kw * p.charge_eff; // kW into the battery (charger kW is grid side)
  let dwellA = p.dwell_min, dwellB = p.dwell_min, mode = 'continuous';
  let boatsRun, legsPerBoat, legsPerDay, deps;
  deps = Math.floor((p.service_h * 60) / p.headway_min); // departures per direction per day
  legsPerDay = 2 * deps;
  if (!rangeOk) {
    return { L, usable, rangeOk, kw, mode: 'out of range', boatsRun: 0, deps: 0, legsPerDay: 0, legsPerBoat: 0,
      dwellA, dwellB, cycle: 0, dwellActual: 0, legsBeforeEmpty: 0 };
  }
  const legsBeforeEmpty = Math.floor(usable / L.kwh); // from full, without any top-up
  if (p.opp_charge) {
    if (p.charge_both) {
      const need = (L.kwh / kwIn) * 60; // minutes to replace one leg at each end
      dwellA = dwellB = Math.max(p.dwell_min, need);
    } else {
      dwellA = Math.max(p.dwell_min, (2 * L.kwh / kwIn) * 60); // city end replaces the round trip
      dwellB = p.dwell_min;
    }
    const cycleMin = 2 * L.minutes + dwellA + dwellB;
    boatsRun = Math.max(1, Math.ceil(cycleMin / p.headway_min));
    legsPerBoat = legsPerDay / boatsRun;
  } else {
    mode = 'overnight only';
    const cycleMin = 2 * (L.minutes + p.dwell_min);
    const byTime = Math.max(1, Math.ceil(cycleMin / p.headway_min));
    // each boat can fly at most legsBeforeEmpty legs a day (even number so it ends at home)
    const maxLegs = Math.max(0, legsBeforeEmpty - (legsBeforeEmpty % 2));
    const byEnergy = maxLegs > 0 ? Math.ceil(legsPerDay / maxLegs) : Infinity;
    boatsRun = Math.max(byTime, byEnergy);
    legsPerBoat = boatsRun ? legsPerDay / boatsRun : 0;
  }
  // with a regular headway a charging-at-jetty boat repeats every boats × headway; an overnight-only boat just sails back and forth
  const cycle = mode === 'continuous' ? boatsRun * p.headway_min : 2 * (L.minutes + p.dwell_min);
  const dwellActual = mode === 'continuous' ? Math.max(0, cycle / 2 - L.minutes) : p.dwell_min;
  return { L, usable, rangeOk, kw, mode, boatsRun, deps, legsPerDay, legsPerBoat, dwellA, dwellB, cycle,
    dwellActual, legsBeforeEmpty, rangeKm: usable / (v.e_kwh_km * (1 + p.aux_pct / 100)) };
}

// State of charge of one boat through the service day (for the sawtooth chart).
export function socTimeline(corr, v, p) {
  const S = schedule(corr, v, p);
  if (!S.rangeOk) return { S, pts: [], forced: 0 };
  const kwIn = S.kw * p.charge_eff;
  const cap = v.batt_kwh, floor = cap * p.reserve_pct / 100;
  let t = 0, soc = cap, end = 'A', forced = 0, legs = 0;
  const pts = [[0, soc / cap]];
  const H = p.service_h * 60;
  const dwell = S.mode === 'continuous' ? S.dwellActual : p.dwell_min;
  while (t + S.L.minutes <= H + 1e-9) {
    if (S.mode !== 'continuous' && soc - S.L.kwh < floor - 1e-9) break; // overnight-only boat is spent
    if (soc - S.L.kwh < floor - 1e-9) { // must wait longer on the charger
      const need = floor + S.L.kwh - soc, w = (need / kwIn) * 60;
      forced += w; t += w; soc += need; pts.push([t, soc / cap]);
    }
    t += S.L.minutes; soc -= S.L.kwh; legs++; pts.push([t, soc / cap]);
    end = end === 'A' ? 'B' : 'A';
    const charging = S.mode === 'continuous' && (p.charge_both || end === 'A');
    const add = charging ? Math.min((kwIn * dwell) / 60, cap - soc) : 0;
    if (t + dwell > H) break;
    // charge at the start of the dwell, then idle
    if (add > 0) { const tc = (add / kwIn) * 60; pts.push([t + tc, (soc + add) / cap]); soc += add; }
    t += dwell; pts.push([t, soc / cap]);
  }
  return { S, pts, forced, legs };
}

// ---------------------------------------------------------------- one year, one corridor
export function evaluate(corr, v, p, lite = false) {
  const S = schedule(corr, v, p);
  const out = { corr, v, p, S, ok: S.rangeOk };
  if (!S.rangeOk) return out;
  const Lh = leg(corr, v, p, 'hull');
  const hullOk = Lh.kwh <= S.usable; // a hull-borne leg uses more energy; if it does not fit, those hours are cancelled
  const closure = closureByMonth(corr, p);
  const months = corr.waves.months; // offshore table for the corridor's region
  let legsYr = 0, kwhYr = 0, dayEq = 0, hoursClosed = 0, hoursWeather = 0, hoursService = 0, foilLegs = 0;
  const monthly = [];
  for (let m = 0; m < 12; m++) {
    const mt = months[String(m + 1)];
    const fShare = hsShare(mt, v.foil_hs, corr.shelter);
    const hShareAll = hsShare(mt, v.hull_hs, corr.shelter);
    const hShare = p.hull_ops && hullOk ? Math.max(0, hShareAll - fShare) : 0;
    const cancel = 1 - fShare - hShare;
    const open = 1 - closure[m];
    const days = DAYS[m];
    const svcH = days * p.service_h;
    // hull-borne hours carry fewer legs (slower); keep the same headway grid, so legs scale by speed ratio
    const hullCap = Math.min(1, S.L.minutes / Lh.minutes);
    const legsFull = S.legsPerDay * days;
    const lf = legsFull * open * fShare;
    const lh = legsFull * open * hShare * hullCap;
    legsYr += lf + lh; foilLegs += lf;
    kwhYr += lf * S.L.kwh + lh * Lh.kwh;
    hoursClosed += svcH * closure[m];
    hoursWeather += svcH * open * cancel;
    hoursService += svcH * open * (fShare + hShare);
    dayEq += days * open * (fShare + hShare);
    monthly.push({ m: m + 1, foil: fShare * open, hull: hShare * open, cancel: cancel * open, closed: closure[m] });
  }
  // technical availability: with no spare, lost days are lost service; with spares they are covered
  const spare = S.boatsRun >= 3 ? 1 : 0;
  const availFactor = spare ? 1 : p.avail;
  legsYr *= availFactor; kwhYr *= availFactor; foilLegs *= availFactor;
  const hoursDown = hoursService * (1 - availFactor);
  hoursService *= availFactor;
  const boats = S.boatsRun + spare;

  const seats = v.seats;
  const seatLegs = legsYr * seats;
  const pax = seatLegs * p.load_factor;
  const paxKm = pax * corr.water_km;
  const gridKwh = kwhYr / p.charge_eff;

  // capacity factor (per running boat): calendar hours → hours actually sailing
  const cal = 8760 * S.boatsRun;
  const outside = 365 * (24 - p.service_h) * S.boatsRun;
  const sailH = (legsYr * S.L.minutes) / 60; // fleet sailing hours (foil-time basis)
  const dockH = Math.max(0, hoursService * S.boatsRun - sailH);
  const cf = {
    calendar: cal, night: outside, closed: hoursClosed * S.boatsRun, weather: hoursWeather * S.boatsRun,
    down: hoursDown * S.boatsRun, docked: dockH, sailing: sailH,
    time_cf: sailH / cal,
    seat_cf: paxKm / (seats * S.boatsRun * S.L.kmh * 8760),
  };

  // ---- capex
  const terminals = 2;
  const kwPerBerth = S.kw;
  const berthsPerEnd = S.mode === 'continuous' ? Math.max(1, Math.ceil(S.dwellActual / p.headway_min)) : 1;
  const chargeEnds = S.mode === 'continuous' ? (p.charge_both ? 2 : 1) : 1;
  const chargerKwTotal = kwPerBerth * berthsPerEnd * chargeEnds;
  const capex = {
    boats: boats * v.capex_cr * 1e7,
    chargers: (chargerKwTotal / 1000) * p.charger_cr_mw * 1e7,
    jetties: terminals * p.terminal_cr * 1e7,
  };
  capex.total = capex.boats + capex.chargers + capex.jetties;
  const annCapex = capex.boats * crf(p.wacc, p.life_vessel) + capex.chargers * crf(p.wacc, p.life_charger)
    + capex.jetties * crf(p.wacc, p.life_terminal);

  // ---- opex
  const shifts = Math.ceil(p.service_h / 8);
  const crewMonth = p.captain_month + (v.crew - 1) * p.deck_month;
  const efcPerBoat = kwhYr / (v.batt_kwh * S.boatsRun);
  const battRate = Math.max(efcPerBoat / p.batt_cycles, 1 / p.batt_cal_yr); // packs per boat per year
  const opex = {
    energy: gridKwh * p.tariff_kwh,
    demand: (chargerKwTotal / 0.95) * p.demand_kva * 12,
    crew: S.boatsRun * shifts * crewMonth * 12 * p.relief,
    jetty_staff: terminals * p.terminal_month * 12,
    maintenance: capex.boats * p.maint_pct / 100,
    insurance: capex.boats * p.insur_pct / 100,
    battery: battRate * v.batt_kwh * p.batt_cost_kwh * boats,
    levy: pax * p.levy_pax,
  };
  const sub = Object.values(opex).reduce((a, b) => a + b, 0);
  opex.overhead = sub * p.overhead_pct / 100;
  opex.total = sub + opex.overhead;

  const annual = annCapex + opex.total;
  const costPax = pax > 0 ? annual / pax : Infinity;
  const netFare = corr.fare / (1 + p.gst_pct / 100);
  const revenue = pax * netFare;
  const ebitda = revenue - opex.total;

  // ---- 20-year cash flow (real terms): capex at t0, chargers renewed when life ends, jetty residual value
  const H = 20, flows = [-capex.total];
  for (let t = 1; t <= H; t++) {
    let f = ebitda;
    if (t % p.life_charger === 0 && t < H) f -= capex.chargers;
    if (t % p.life_vessel === 0 && t < H) f -= capex.boats;
    if (t === H) f += capex.jetties * Math.max(0, (p.life_terminal - H) / p.life_terminal);
    flows.push(f);
  }
  const npv = flows.reduce((a, f, t) => a + f / Math.pow(1 + p.wacc / 100, t), 0);
  const irr = irrOf(flows);
  const payback = ebitda > 0 ? capex.total / ebitda : Infinity;

  // ---- diesel boat, same seats, same speed, same schedule (comparator)
  const dz = {};
  dz.capexBoats = boats * v.capex_cr * p.diesel_capex_x * 1e7;
  dz.capex = dz.capexBoats + capex.jetties;
  dz.lkm = p.diesel_l_km30 * Math.pow(seats / 30, 0.7);
  dz.fuelL = legsYr * corr.water_km * dz.lkm * (foilLegs / Math.max(legsYr, 1) + (1 - foilLegs / Math.max(legsYr, 1)) * 1.2);
  dz.opex = { fuel: dz.fuelL * p.diesel_l, crew: opex.crew, jetty_staff: opex.jetty_staff,
    maintenance: dz.capexBoats * p.diesel_maint_pct / 100, insurance: dz.capexBoats * p.insur_pct / 100, levy: opex.levy };
  const dsub = Object.values(dz.opex).reduce((a, b) => a + b, 0);
  dz.opex.overhead = dsub * p.overhead_pct / 100;
  dz.opex.total = dsub + dz.opex.overhead;
  dz.annCapex = dz.capexBoats * crf(p.wacc, p.life_vessel) + capex.jetties * crf(p.wacc, p.life_terminal);
  dz.costPax = pax > 0 ? (dz.annCapex + dz.opex.total) / pax : Infinity;
  dz.co2t = dz.fuelL * 2.68 / 1000;

  const co2t = gridKwh * p.grid_co2 / 1000;

  Object.assign(out, {
    hullOk, monthly, legsYr, seatLegs, pax, paxKm, kwhYr, gridKwh, boats, spare, cf, capex, annCapex, opex, annual,
    costPax, costPaxKm: costPax / corr.water_km, netFare, revenue, ebitda, flows, npv, irr, payback,
    chargerKwTotal, berthsPerEnd, chargeEnds, efcPerBoat, battRate, dz, co2t, dayEq,
    paxDay: pax / 365, whPaxKm: paxKm > 0 ? (gridKwh * 1000) / paxKm : 0,
    breakevenFare: costPax * (1 + p.gst_pct / 100),
    vgfPct: npv < 0 ? Math.min(1, -npv / capex.total) : 0,
  });
  if (!lite) { out.breakevenLF = breakevenLF(corr, v, p); out.trav = traveller(corr, v, p, S); }
  return out;
}

export function irrOf(flows) {
  const f = (r) => flows.reduce((a, x, t) => a + x / Math.pow(1 + r, t), 0);
  let lo = -0.99, hi = 1.0;
  if (f(lo) * f(hi) > 0) return null;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (f(lo) * f(mid) <= 0) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
}

// load factor at which the corridor covers all costs including the cost of capital
// (annualised capex + opex = net fare revenue)
function breakevenLF(corr, v, p) {
  const margin = (lf) => { const e = evaluate(corr, v, { ...p, load_factor: lf }, true); return e.revenue - e.opex.total - e.annCapex; };
  if (margin(1) < 0) return null;
  let lo = 0.001, hi = 1;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (margin(m) >= 0) hi = m; else lo = m; }
  return hi;
}

// ---------------------------------------------------------------- traveller's door-to-door view
export function traveller(corr, v, p, S) {
  S = S || schedule(corr, v, p);
  const ac = Math.min(corr.congestion, 1.3); // first/last mile: short urban or rural legs, milder than the main road
  const accA = corr.access_a ? corr.access_a.freeflow_min * ac : 0;
  const accB = corr.access_b ? corr.access_b.freeflow_min * ac : 0;
  const wait = Math.min(p.headway_min / 2, 15);
  const hydro = accA + p.buffer_min + wait + S.L.minutes + 5 + accB;
  let road = null, roadKm = null, roadNote = null;
  if (corr.road) {
    roadKm = corr.road.km;
    if (corr.road_obs_min) { road = (corr.road_obs_min[0] + corr.road_obs_min[1]) / 2; roadNote = 'reported'; }
    else { road = corr.road.freeflow_min * corr.congestion; roadNote = 'OSRM free-flow × congestion'; }
  }
  let ferry = null;
  if (corr.existing && corr.existing.min) {
    ferry = accA + p.buffer_min + wait + (corr.existing.min[0] + corr.existing.min[1]) / 2 + 5 + accB;
  }
  const taxi = roadKm ? roadKm * p.taxi_km : null;
  const accessTaxi = ((corr.access_a?.km || 0) + (corr.access_b?.km || 0)) * p.taxi_km;
  const gc = (fare, min) => (fare == null || min == null) ? null : fare + p.vot_h * min / 60;
  const ferryFare = corr.existing && corr.existing.fare ? (corr.existing.fare[0] + corr.existing.fare[1]) / 2 : null;
  return {
    accA, accB, wait, hydro, road, roadKm, roadNote, ferry, taxi, accessTaxi,
    savedVsRoad: road != null ? road - hydro : null,
    savedVsFerry: ferry != null ? ferry - hydro : null,
    gcHydro: gc(corr.fare + accessTaxi, hydro), gcRoad: gc(taxi, road), gcFerry: gc(ferryFare != null ? ferryFare + accessTaxi : null, ferry),
  };
}

// ---------------------------------------------------------------- sensitivity (tornado)
export const TORNADO_KEYS = ['load_factor', 'headway_min', 'service_h', 'wacc', 'tariff_kwh', 'maint_pct',
  'batt_cost_kwh', 'batt_cycles', 'terminal_cr', 'captain_month'];
export function tornado(corr, v, p, metric = (r) => r.costPax, swing = 0.25) {
  const base = metric(evaluate(corr, v, p, true));
  const rows = [];
  for (const k of TORNADO_KEYS) {
    const [, lo, hi] = PARAMS[k];
    const clamp = (x) => Math.min(hi, Math.max(lo, x));
    const a = metric(evaluate(corr, v, { ...p, [k]: clamp(p[k] * (1 - swing)) }, true));
    const b = metric(evaluate(corr, v, { ...p, [k]: clamp(p[k] * (1 + swing)) }, true));
    rows.push({ k, label: PARAMS[k][6], low: a, high: b, span: Math.abs(b - a) });
  }
  rows.sort((x, y) => y.span - x.span);
  return { base, rows };
}

// ---------------------------------------------------------------- demand curve
// Cost per passenger when the service must carry a given average number of passengers a day:
// for each boat, try every headway in HEADWAYS and keep the cheapest one whose load factor stays <= lfCap.
export const HEADWAYS = [10, 15, 20, 30, 45, 60, 90, 120, 180];
export function forDemand(corr, v, p, paxDay, lfCap = 0.85) {
  let best = null;
  for (const h of HEADWAYS) {
    const full = evaluate(corr, v, { ...p, headway_min: h, load_factor: 1 }, true);
    if (!full.ok || full.pax <= 0) return null;
    const lf = (paxDay * 365) / full.pax;
    if (lf > lfCap) continue;
    const r = evaluate(corr, v, { ...p, headway_min: h, load_factor: Math.max(lf, 0.001) }, true);
    if (!best || r.costPax < best.costPax) best = { paxDay, headway: h, lf, costPax: r.costPax, boats: r.boats, capex: r.capex.total, npvSign: r.revenue - r.opex.total - r.annCapex };
  }
  return best;
}
export function demandCurve(corr, v, p, levels) { return levels.map((d) => forDemand(corr, v, p, d)); }
export const DEMAND_LEVELS = [100, 150, 200, 300, 400, 500, 700, 1000, 1500, 2000, 3000, 4000, 5000, 7000, 10000];
