"""Coastline, ferry ways and named places for the four study regions, from the local OSM India extract (read-only).

Input : ~/hydrodata/raw/osm/india-261115.osm.pbf (Geofabrik India extract, 2026-11-15, ODbL)
Output: raw/osm_regions.json  {region: {box, coast: [[[lat,lon],...],...], ferries: [{id,name,pts}], places: [...]}}
        (raw/ is not published; 03_build_data.py turns it into the small simplified files under web/data/)
"""
import json
from pathlib import Path

import osmium

PBF = Path.home() / 'hydrodata/raw/osm/india-261115.osm.pbf'
OUT = Path(__file__).resolve().parents[1] / 'raw' / 'osm_regions.json'

# (lat0, lat1, lon0, lon1)
BOXES = {
    'mumbai':   (18.70, 19.12, 72.74, 73.16),
    'khambhat': (20.90, 21.90, 72.00, 72.90),
    'kutch':    (22.25, 23.10, 69.45, 70.55),
    'andaman':  (11.45, 12.20, 92.55, 93.15),
}
PLACE_KINDS = ('city', 'town', 'village', 'island', 'suburb')


def inside(la, lo, b):
    return b[0] <= la <= b[1] and b[2] <= lo <= b[3]


class H(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.r = {k: dict(box=b, coast=[], ferries=[], places=[]) for k, b in BOXES.items()}

    def node(self, n):
        p = n.tags.get('place')
        if p in PLACE_KINDS and n.tags.get('name'):
            la, lo = n.location.lat, n.location.lon
            for k, b in BOXES.items():
                if inside(la, lo, b):
                    self.r[k]['places'].append(dict(name=n.tags.get('name:en') or n.tags['name'], place=p,
                                                    pop=n.tags.get('population', ''), ll=[round(la, 5), round(lo, 5)]))

    def way(self, w):
        coast = w.tags.get('natural') == 'coastline'
        ferry = w.tags.get('route') == 'ferry'
        if not (coast or ferry):
            return
        try:
            pts = [(n.location.lat, n.location.lon) for n in w.nodes]
        except osmium.InvalidLocationError:
            return
        for k, b in BOXES.items():
            if any(inside(a, o, b) for a, o in pts):
                q = [[round(a, 5), round(o, 5)] for a, o in pts]
                if coast:
                    self.r[k]['coast'].append(q)
                else:
                    self.r[k]['ferries'].append(dict(id=w.id, name=w.tags.get('name', ''), pts=q))


h = H()
h.apply_file(str(PBF), locations=True, idx='flex_mem')
OUT.write_text(json.dumps(h.r, ensure_ascii=False))
for k, v in h.r.items():
    print(k, len(v['coast']), 'coast ways', sum(map(len, v['coast'])), 'pts;', len(v['ferries']), 'ferries;', len(v['places']), 'places')
