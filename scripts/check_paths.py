"""QA: share of each water path that falls on land in the region mask (ignoring 0.8 km at each terminal).
Usage: check_paths.py [region lat,lon;lat,lon;...]  (second form tests a candidate path)"""
import json, math, sys
from pathlib import Path
from PIL import Image
ROOT = Path(__file__).resolve().parents[1]
d = json.loads((ROOT / 'web/data/corridors.json').read_text())

def hav(a, b):
    la0, lo0, la1, lo1 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la1 - la0) / 2) ** 2 + math.cos(la0) * math.cos(la1) * math.sin((lo1 - lo0) / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))

def land_share(region, path):
    reg = d['regions'][region]; la0, la1, lo0, lo1 = reg['box']
    kx = math.cos(math.radians((la0 + la1) / 2)); sc = reg['W'] / ((lo1 - lo0) * kx)
    im = Image.open(ROOT / f'web/data/maps/{region}.png').convert('RGB'); px = im.load()
    landc = px[0, 0] if False else None
    tot = bad = 0; bads = []
    L = sum(hav(a, b) for a, b in zip(path, path[1:])); s0 = 0
    for a, b in zip(path, path[1:]):
        seg = hav(a, b); n = max(2, int(seg / 0.1))
        for i in range(n):
            t = i / n; p = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); s = s0 + seg * t
            if s < 0.8 or s > L - 0.8: continue
            x, y = int((p[1] - lo0) * kx * sc), int((la1 - p[0]) * sc)
            r, g, bb = px[min(x, im.width - 1), min(y, im.height - 1)]
            tot += 1
            if r > g + 5: bad += 1; bads.append((round(p[0], 3), round(p[1], 3)))  # land is warm (r > g), sea is cool
        s0 += seg
    return bad / max(tot, 1), L, bads[:: max(1, len(bads) // 6)]

if len(sys.argv) > 2:
    path = [list(map(float, q.split(','))) for q in sys.argv[2].split(';')]
    sh, L, b = land_share(sys.argv[1], path); print(f'candidate {L:.1f} km, land {sh:.1%}', b)
else:
    for c in d['corridors']:
        sh, L, b = land_share(c['region'], c['water_path']); print(f"{c['id']:9s} {L:6.1f} km  on land {sh:6.1%}", b)
