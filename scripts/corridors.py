"""The six study corridors: one definition used by every script.

Coordinates: ferry terminals are OSM ferry-way endpoints where OSM has the route (src says so), otherwise
hand-placed at the named jetty and marked 'approx'. City points are city centres (OSM place nodes, rounded).
Every comparator number carries a source key that resolves in SOURCES (also shown on the Methods page).
"""

PLACES = {
    # Mumbai harbour
    'colaba':     dict(name='South Mumbai (Colaba)', ll=[18.9150, 72.8270], src='city point, approx'),
    'gateway':    dict(name='Gateway of India jetty', ll=[18.9220, 72.8347], src='OSM ferry endpoint (way 490550853)'),
    'mandwa':     dict(name='Mandwa jetty', ll=[18.8080, 72.8832], src='OSM ferry endpoint (way 490550853)'),
    'alibag':     dict(name='Alibag', ll=[18.6414, 72.8722], src='OSM place node, rounded'),
    'mora':       dict(name='Mora jetty (Uran)', ll=[18.9146, 72.9277], src='OSM ferry endpoint (way 49499138)'),
    'uran':       dict(name='Uran', ll=[18.8770, 72.9390], src='OSM place node, rounded'),
    'nmia_jetty': dict(name='Airport jetty (proposed, approx.)', ll=[18.9950, 73.0250], src='approx: creek shore west of the airport; no jetty exists yet'),
    'nmia':       dict(name='Navi Mumbai International Airport', ll=[18.9930, 73.0720], src='terminal area, approx'),
    # Gulf of Khambhat
    'surat':      dict(name='Surat', ll=[21.1702, 72.8311], src='OSM place node, rounded'),
    'hazira':     dict(name='Hazira Ro-Pax terminal', ll=[21.0800, 72.6200], src='approx (no Hazira–Ghogha way in OSM)'),
    'ghogha':     dict(name='Ghogha Ro-Pax terminal', ll=[21.6793, 72.2944], src='OSM ferry endpoint (way 143289491, Ghogha–Dahej)'),
    'bhavnagar':  dict(name='Bhavnagar', ll=[21.7645, 72.1519], src='OSM place node, rounded'),
    # Gulf of Kutch
    'jamnagar':   dict(name='Jamnagar', ll=[22.4707, 70.0577], src='OSM place node, rounded'),
    'bedi':       dict(name='Bedi port (Jamnagar)', ll=[22.5600, 70.0400], src='approx, Bedi port channel'),
    'mundra_jty': dict(name='Mundra old port', ll=[22.7780, 69.7450], src='approx, old Mundra port (not the Adani SEZ berths)'),
    'mundra':     dict(name='Mundra', ll=[22.8390, 69.7220], src='OSM place node, rounded'),
    # Andaman
    'portblair':  dict(name='Port Blair (Aberdeen Bazaar)', ll=[11.6680, 92.7380], src='city point, approx'),
    'phoenix':    dict(name='Haddo / Phoenix Bay jetty', ll=[11.6760, 92.7330], src='approx; replaced by the OSM ferry-way endpoint when matched'),
    'havelock_j': dict(name='Swaraj Dweep (Havelock) jetty', ll=[12.0330, 92.9850], src='approx; replaced by the OSM ferry-way endpoint when matched'),
    'havelock':   dict(name='Swaraj Dweep (Havelock)', ll=[12.0100, 92.9900], src='village centre, approx'),
}

# Offshore ERA5 points (0.5 deg grid; Open-Meteo snaps to the nearest sea cell).
WAVE_POINTS = {
    'mumbai':   (19.0, 72.5),
    'khambhat': (21.0, 72.0),
    'kutch':    (22.5, 69.5),
    'andaman':  (11.5, 93.0),
}

# water: 'osm' = take the OSM ferry way named in osm_way (if found), else the hand waypoints in 'via'
# shelter: local Hs = offshore Hs x shelter (our assumption; harbours and gulfs are calmer than the open-sea cell)
# road_obs_min: a reported door-to-door road time (sourced) where one exists; otherwise the model uses
#               OSRM free-flow x congestion (an assumption, shown as such)
CORRIDORS = [
    dict(id='alibag', headway=30, name='Mumbai ⇄ Alibag', short='Alibag', region='mumbai', state='Maharashtra',
         city_a='colaba', term_a='gateway', term_b='mandwa', city_b='alibag',
         via=[], osm_hint='Mandwa', shelter=0.8, congestion=1.6, monsoon_closed=True,
         road_obs_min=[150, 180], road_obs_src='mymaharashtra',
         existing=dict(name='Catamaran / launch, Gateway–Mandwa', min=[75, 90], fare=[135, 300], src='mymaharashtra'),
         fare=1500, fare_note='≈ ₹1,500 is the fare reported "under discussion" for Devyaan (not official)',
         note='Candela P-12 "Devyaan" trial route (MMB, Dec 2026). Mandwa jetty fare includes a bus to Alibag.'),
    dict(id='uran', headway=30, name='Mumbai ⇄ Uran', short='Uran', region='mumbai', state='Maharashtra',
         city_a='colaba', term_a='gateway', term_b='mora', city_b='uran',
         via=[], osm_hint='Uran', shelter=0.6, congestion=1.6, monsoon_closed=False,
         existing=dict(name='Launch, Ferry Wharf–Mora', min=None, fare=None, src=None),
         fare=600, fare_note='scenario value (our assumption)',
         note='Atal Setu (MTHL, 2024) shortened the road; inner-harbour water is calmer than the open sea.'),
    dict(id='nmia', headway=30, name='Mumbai ⇄ Navi Mumbai Airport', short='NMIA', region='mumbai', state='Maharashtra',
         city_a='colaba', term_a='gateway', term_b='nmia_jetty', city_b='nmia',
         via=[[18.945, 72.880], [18.985, 72.925], [18.990, 72.975], [18.993, 73.010]], osm_hint=None,
         shelter=0.5, congestion=1.6, monsoon_closed=False,
         existing=dict(name='Water taxi, Gateway–Belapur (nearest analogue)', min=[60, 60], fare=[250, 350], src='housing_nayan'),
         fare=1000, fare_note='scenario value (our assumption); airport travellers have a high value of time',
         note='The state plans a Gateway–airport water link ("20–25 min" per the CM; "~40 min" in a 2025 plan). No airport jetty exists yet.'),
    dict(id='hazira', headway=120, name='Surat ⇄ Bhavnagar', short='Hazira–Ghogha', region='khambhat', state='Gujarat',
         city_a='surat', term_a='hazira', term_b='ghogha', city_b='bhavnagar',
         via=[[21.300, 72.480]], osm_hint=None, sail_km=90, sail_src='ropax_hazira', shelter=0.9, congestion=1.25, monsoon_closed=False,
         road_obs_min=None,
         existing=dict(name='Ro-Pax ferry, Hazira–Ghogha (DG Sea Connect)', min=[210, 285], fare=[800, 900], src='ropax_hazira'),
         fare=1800, fare_note='scenario value (our assumption); Ro-Pax executive class is reported at ₹800–900',
         note='Gulf of Khambhat: one of the largest tidal ranges in India and strong currents; ~90 km sea leg.'),
    dict(id='jamnagar', headway=60, name='Jamnagar ⇄ Mundra (Kutch)', short='Jamnagar–Mundra', region='kutch', state='Gujarat',
         city_a='jamnagar', term_a='bedi', term_b='mundra_jty', city_b='mundra',
         via=[[22.620, 70.040], [22.700, 69.850], [22.760, 69.770]], osm_hint=None, shelter=0.8, congestion=1.25, monsoon_closed=False,
         existing=dict(name='none (no passenger ferry)', min=None, fare=None, src=None),
         fare=1200, fare_note='scenario value (our assumption)',
         note='Road goes round the head of the Gulf of Kutch via Morbi. Marine National Park reefs lie off Jamnagar: route must avoid them.'),
    dict(id='andaman', headway=60, name='Port Blair ⇄ Swaraj Dweep', short='Port Blair–Havelock', region='andaman', state='Andaman & Nicobar',
         city_a='portblair', term_a='phoenix', term_b='havelock_j', city_b='havelock',
         via=[], osm_hint='Havelock', shelter=0.8, congestion=1.2, monsoon_closed=False, road=False,
         existing=dict(name='Private catamaran (e.g. Makruzz)', min=[90, 150], fare=[1269, 1800], src='andaman_ferry'),
         fare=2000, fare_note='scenario value (our assumption); private catamarans charge about ₹1,300–1,800',
         note='No road. The comparator is the existing fast catamaran, not a detour.'),
]

SOURCES = {
    'mymaharashtra': ('mymaharashtra.in, "Mumbai–Alibaug electric water taxi Devyaan…", 1 Dec 2026 (upd. 6 Dec), citing Loksatta, HT, Mid-day',
                      'https://mymaharashtra.in/en/maharashtra/mumbai-alibaug-electric-water-taxi-trial-gateway-mandwa-25-minutes-fare-launch-11075'),
    'housing_nayan': ('Housing.com, "Nayan XI water taxi service from Belapur to Gateway of India inaugurated" (2023)',
                      'https://housing.com/news/nayan-xi-water-taxi-service-from-belapur-to-gateway-of-india-inaugurated'),
    'ropax_hazira': ('Gujarat Coastal Guide, "Ghogha–Hazira ferry"; DeshGujarat launch report; Wikipedia, RORO ferries in India',
                     'https://en.wikipedia.org/wiki/RORO_ferries_in_India'),
    'andaman_ferry': ('Go2Andaman, Makruzz Port Blair–Havelock; Ferryhopper route page (1 h 30 – 2 h 35)',
                      'https://ferryhopper.com/en/ferry-routes/direct/port-blair-havelock'),
}
