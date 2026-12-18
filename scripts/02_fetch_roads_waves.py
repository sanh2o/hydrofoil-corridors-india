"""Road distances (OSRM) and sea-state climate (ERA5) for the six study corridors.

Road : OSRM public demo server (router.project-osrm.org, OpenStreetMap data, ODbL). Shortest driving route,
       free-flow time (no traffic). Fetched for (a) city centre -> city centre, the trip a traveller wants, and
       (b) each city centre -> its ferry terminal, the "first / last mile" a boat passenger still drives.
Waves: Open-Meteo Marine API, model era5_ocean (ECMWF ERA5 reanalysis, 0.5 deg; Copernicus, CC BY 4.0).
       Hourly significant wave height Hs, 2015-01-01 .. 2024-12-31, daytime hours 06-21 IST.
       Per month: share of hours with Hs <= 1, 1.5, 2, 2.5, 3, 4, 5 m, median and p90.
Output: raw/roads.json, raw/waves.json (cached: a key already present is not fetched again).
"""
import json
import statistics
import sys
import time
import urllib.request
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from corridors import CORRIDORS, PLACES, WAVE_POINTS  # noqa: E402

UA = {'User-Agent': 'open-data-transport-study/0.1 (offline batch script; low volume)'}
RAW = ROOT / 'raw'


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
        return json.load(r)


def osrm(a, b):
    (la0, lo0), (la1, lo1) = PLACES[a]['ll'], PLACES[b]['ll']
    d = get(f'https://router.project-osrm.org/route/v1/driving/{lo0},{la0};{lo1},{la1}'
            f'?overview=simplified&geometries=geojson')
    r = d['routes'][0]
    return dict(km=round(r['distance'] / 1000, 1), freeflow_min=round(r['duration'] / 60),
                line=[[round(y, 4), round(x, 4)] for x, y in r['geometry']['coordinates']])


def roads():
    p = RAW / 'roads.json'
    out = json.loads(p.read_text()) if p.exists() else {}
    pairs = set()
    for c in CORRIDORS:
        if c.get('city_a') and c.get('city_b') and c.get('road', True):
            pairs.add((c['city_a'], c['city_b']))
        for city, term in ((c.get('city_a'), c['term_a']), (c.get('city_b'), c['term_b'])):
            if city and city != term:
                pairs.add((city, term))
    for a, b in sorted(pairs):
        k = f'{a}>{b}'
        if k in out:
            continue
        out[k] = osrm(a, b)
        print('road', k, out[k]['km'], 'km', out[k]['freeflow_min'], 'min', flush=True)
        time.sleep(1.5)
    p.write_text(json.dumps(out))


def waves():
    p = RAW / 'waves.json'
    out = json.loads(p.read_text()) if p.exists() else {}
    for key, (la, lo) in WAVE_POINTS.items():
        if key in out:
            continue
        d = get(f'https://marine-api.open-meteo.com/v1/marine?latitude={la}&longitude={lo}'
                f'&start_date=2015-01-01&end_date=2024-12-31&hourly=wave_height&models=era5_ocean'
                f'&timezone=Asia%2FKolkata')
        by = defaultdict(list)
        for t, h in zip(d['hourly']['time'], d['hourly']['wave_height']):
            if h is not None and 6 <= int(t[11:13]) <= 21:
                by[int(t[5:7])].append(h)
        if not by:
            print('waves', key, 'NO DATA at', la, lo); continue
        out[key] = dict(asked=[la, lo], grid=[d['latitude'], d['longitude']], n_hours=sum(map(len, by.values())),
                        months={m: dict(**{f'le{t}': round(100 * sum(h <= t for h in v) / len(v), 1)
                                           for t in (1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0)},
                                        median=round(statistics.median(v), 2),
                                        p90=round(sorted(v)[int(.9 * len(v))], 2))
                                for m, v in sorted(by.items())})
        print('waves', key, d['latitude'], d['longitude'],
              [(m, x['le1.0']) for m, x in out[key]['months'].items()], flush=True)
        p.write_text(json.dumps(out))
        time.sleep(3)


if __name__ == '__main__':
    roads()
    waves()
