"""Build the web data files from raw/ (OSM extract, OSRM roads, ERA5 waves) and corridors.py.

Output (all small, published):
  web/data/corridors.json  corridor geometry, distances, comparators, wave tables, sources
  web/data/maps/<region>.png  land mask (OSM coastline; land = left of each way), one per region
  web/data/india.json      India outline (Survey-of-India state boundaries via datameet, decimated) for the overview map
Water distance: the OSM ferry way between the two terminals when OSM has one (endpoints within 3 km),
otherwise the hand-placed waypoints in corridors.py (kept off the coastline; these km are approximate).
"""
import json
import math
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from corridors import CORRIDORS, PLACES, SOURCES  # noqa: E402

RAW, WEB = ROOT / 'raw', ROOT / 'web' / 'data'
(WEB / 'maps').mkdir(parents=True, exist_ok=True)
RAIL = ROOT.parents[1] / 'rail' / 'india_rail_coo_data.js'


def hav(a, b):
    R = 6371.0
    la0, lo0, la1, lo1 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la1 - la0) / 2) ** 2 + math.cos(la0) * math.cos(la1) * math.sin((lo1 - lo0) / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


def plen(p):
    return sum(hav(a, b) for a, b in zip(p, p[1:]))


def best_ferry(ferries, a, b, tol=3.0):
    best = None
    for f in ferries:
        p = f['pts']
        for q, rev in ((p, False), (p[::-1], True)):
            d = hav(q[0], a) + hav(q[-1], b)
            if hav(q[0], a) <= tol and hav(q[-1], b) <= tol and (best is None or d < best[0]):
                best = (d, f, q)
    return best


def mask(coast, box, W, off=2.0):
    la0, la1, lo0, lo1 = box
    kx = math.cos(math.radians((la0 + la1) / 2))
    sc = W / ((lo1 - lo0) * kx)
    H = round((la1 - la0) * sc)
    land = np.zeros((H, W), bool)
    sea = np.zeros((H, W), bool)
    for c in coast:
        q = [((lo - lo0) * kx * sc, (la1 - la) * sc) for la, lo in c]
        for (x0, y0), (x1, y1) in zip(q, q[1:]):
            L = math.hypot(x1 - x0, y1 - y0)
            if L == 0 or max(x0, x1) < -50 or min(x0, x1) > W + 50 or max(y0, y1) < -50 or min(y0, y1) > H + 50:
                continue
            nx, ny = (y1 - y0) / L, -(x1 - x0) / L  # left of travel direction in screen coords (y down)
            for t in np.linspace(0, 1, max(2, int(L) + 1)):
                x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
                for arr, s in ((land, 1), (sea, -1)):
                    xi, yi = int(round(x + s * nx * off)), int(round(y + s * ny * off))
                    if 0 <= xi < W and 0 <= yi < H:
                        arr[yi, xi] = True
    dl = ndimage.distance_transform_edt(~land)
    ds = ndimage.distance_transform_edt(~sea)
    m = dl < ds
    # far from any coastline the nearest-marker rule draws thin rays; each far area takes its majority label
    far = np.minimum(dl, ds) > 25
    lab, n = ndimage.label(far)
    if n:
        maj = np.asarray(ndimage.mean(m, lab, np.arange(1, n + 1))) > .5
        m[far] = maj[lab[far] - 1]
    st = np.ones((3, 3), bool)
    m = ndimage.binary_opening(m, st, iterations=2)
    m = ~ndimage.binary_opening(~m, st, iterations=2)
    return m, H


def save_png(m, path, land=(221, 214, 198), sea=(196, 213, 211)):
    a = np.zeros(m.shape + (3,), np.uint8)
    a[m] = land
    a[~m] = sea
    Image.fromarray(a, 'RGB').convert('P', palette=Image.ADAPTIVE, colors=2).save(path, optimize=True)


def india_outline():
    js = subprocess.run(['node', '-e', f"global.window={{}};require('{RAIL}');"
                         "process.stdout.write(JSON.stringify(window.IRC_DATA.geo.outline))"],
                        capture_output=True, text=True, check=True).stdout
    rings = []
    for flat in json.loads(js):
        pts = [[round(flat[i] / 1000, 2), round(flat[i + 1] / 1000, 2)] for i in range(0, len(flat), 2)]
        if len(pts) >= 8:
            rings.append(pts[::2] if len(pts) > 200 else pts)
    (WEB / 'india.json').write_text(json.dumps(dict(src='datameet/maps Survey-of-India boundaries (via IndiaRailSim), lon/lat, decimated', rings=rings)))
    return len(rings)


def main():
    osm = json.loads((RAW / 'osm_regions.json').read_text())
    roads = json.loads((RAW / 'roads.json').read_text())
    waves = json.loads((RAW / 'waves.json').read_text())
    places = {k: dict(v) for k, v in PLACES.items()}
    out = []
    for c in CORRIDORS:
        reg = osm[c['region']]
        a, b = places[c['term_a']]['ll'], places[c['term_b']]['ll']
        bf = best_ferry(reg['ferries'], a, b)
        if bf:
            _, f, path = bf
            places[c['term_a']]['ll'], places[c['term_b']]['ll'] = path[0], path[-1]
            src = f"OSM ferry way {f['id']}" + (f" ({f['name']})" if f['name'] else '')
        else:
            path = [a] + c['via'] + [b]
            src = 'hand-placed waypoints (approximate)'
        geo_km = round(plen(path), 1)
        if c.get('sail_km'):  # a reported sailing distance beats our schematic line
            src = f"reported sailing distance ≈ {c['sail_km']} km ({c['sail_src']}); line drawn is schematic, {geo_km} km"
        r = dict(id=c['id'], name=c['name'], short=c['short'], state=c['state'], region=c['region'], note=c['note'],
                 headway=c['headway'], shelter=c['shelter'], congestion=c['congestion'], monsoon_closed=c['monsoon_closed'],
                 fare=c['fare'], fare_note=c['fare_note'], existing=c['existing'],
                 road_obs_min=c.get('road_obs_min'), road_obs_src=c.get('road_obs_src'),
                 water_km=c.get('sail_km') or geo_km, water_km_drawn=geo_km, water_src=src, water_path=[[round(x, 4) for x in p] for p in path],
                 places={k: places[c[k]] | dict(id=c[k]) for k in ('city_a', 'term_a', 'term_b', 'city_b')})
        key = f"{c['city_a']}>{c['city_b']}"
        r['road'] = roads.get(key) if c.get('road', True) else None
        for side, (city, term) in (('access_a', (c['city_a'], c['term_a'])), ('access_b', (c['city_b'], c['term_b']))):
            rr = roads.get(f'{city}>{term}')
            r[side] = dict(km=rr['km'], freeflow_min=rr['freeflow_min'], line=rr['line']) if rr else None
        w = waves[c['region']]
        r['waves'] = dict(grid=w['grid'], months=w['months'])
        out.append(r)
        print(f"{c['id']:9s} water {r['water_km']:6.1f} km ({src}); road "
              f"{r['road']['km'] if r['road'] else '—'} km; access {r['access_a'] and r['access_a']['km']} + {r['access_b'] and r['access_b']['km']} km")

    regions = {}
    for k, reg in osm.items():
        la0, la1, lo0, lo1 = reg['box']
        W = 900
        m, H = mask(reg['coast'], reg['box'], W)
        save_png(m, WEB / 'maps' / f'{k}.png')
        pl = sorted(reg['places'], key=lambda p: ({'city': 0, 'town': 1, 'island': 2, 'suburb': 3, 'village': 4}[p['place']], -int(p['pop'] or 0) if str(p['pop']).isdigit() else 0))
        regions[k] = dict(box=reg['box'], W=W, H=H, land_share=round(float(m.mean()), 3),
                          places=[p for p in pl if p['place'] in ('city', 'town', 'island')][:14])
        print(f'map {k}: {W}x{H}, land {m.mean():.2f}, {len(reg["coast"])} coast ways')
    doc = dict(built='by scripts/03_build_data.py', corridors=out, regions=regions,
               sources={k: dict(title=t, url=u) for k, (t, u) in SOURCES.items()})
    (WEB / 'corridors.json').write_text(json.dumps(doc, ensure_ascii=False, indent=1))
    print('india outline rings:', india_outline())


if __name__ == '__main__':
    main()
