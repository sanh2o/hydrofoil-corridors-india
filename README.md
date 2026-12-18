# Hydrofoil Corridors · India

**Where would a flying electric ferry save Indians the most time, and what would a premium daily service cost?**

An open calculation study of electric hydrofoil ferries on six Indian corridors, with an interactive three-page site:

- **Corridors**: maps, water-versus-road distances, door-to-door times and a verdict for each corridor.
- **Calculator**: capital and running costs, capacity factor, a continuous-charging timetable, break-even fare and load factor, 20-year NPV and IRR, sensitivity, a diesel comparator, and cost-versus-demand curves for boats of 30 to 200 seats. Every input can be changed, and any scenario can be shared as a link.
- **Methods & sources**: every equation, assumption and source. The tables on that page are generated from the model file itself.

Site: https://sanh2o.github.io/hydrofoil-corridors-india/

| Corridor | Water km | Road km | Why it is here |
|---|---|---|---|
| Mumbai (Gateway) ⇄ Alibag (Mandwa) | 13.9 | 92 | Long road detour; Candela P-12 "Devyaan" trial route (Dec 2026) |
| Mumbai (Gateway) ⇄ Uran (Mora) | 10.4 | 44 | Short route; the road was shortened by the Atal Setu bridge (2024) |
| Mumbai (Gateway) ⇄ Navi Mumbai Airport | ≈ 22 | 40 | A planned water link to the new airport |
| Surat (Hazira) ⇄ Bhavnagar (Ghogha) | ≈ 90 | 344 | Open-gulf crossing; today a Ro-Pax ferry takes about 4 h |
| Jamnagar (Bedi) ⇄ Mundra, Kutch | ≈ 42 | 273 | The road goes round the head of the Gulf of Kutch |
| Port Blair ⇄ Swaraj Dweep (Havelock) | 52 | no road | Island route; the comparator is today's fast catamaran |

## What the reference scenario says

Reference scenario: a boat every 30 minutes in Mumbai and every 60–120 minutes on the long routes, 06:00–22:00 daily, half the seats sold on average, charging at both jetties, 11 % real cost of capital. Full table: [`results/RESULTS.md`](results/RESULTS.md); machine-readable: [`results/results.csv`](results/results.csv).

- **Geometry decides first.** Alibag is 6.6× farther by road than by water and Jamnagar–Mundra 6.5×; there the hydrofoil saves 1½–2¾ hours door to door. To Uran, and to the airport since the Atal Setu opened, the time saving is small or negative off-peak once the drive to the jetty and check-in are counted.
- **Charging at the jetty is the business model.** A 30-seat P-12 on Gateway–Mandwa uses ≈ 66 kWh a leg and can fly 4 legs on one charge. A 30-minute timetable with overnight charging only would need 16 boats. With a 400 kW charger at each jetty it needs 3 running boats plus a spare.
- **The battery is a consumable.** In all-day service each boat cycles its battery about 1,100–1,800 times a year. At 3,000 cycles of life that means a new pack every 2–3 years, which is 16–29 % of running costs.
- **Capacity factor is low even when it works.** With the smallest boat that can fly each route, a boat sails for 22–34 % of the year's hours. The rest goes to night, monsoon closure, rough seas and time at the charger.
- **Bigger boats open the gulfs, and pay only when people come.** Surat–Bhavnagar is out of range for the 30- and 100-seat boats; the 150-seat class can fly it. On Mumbai–Alibag the 150-seat boat becomes cheaper per passenger than the P-12 at about 1,000 passengers a day. Below that, small boats running often are cheaper.
- **Cost.** Full cost per passenger with the smallest boat that can fly each route ranges from ≈ ₹530 (Uran) to ≈ ₹2,300–2,400 (Jamnagar, Port Blair). On cost alone, a diesel fast boat of the same size comes out 17–32 % cheaper per passenger. The case for electric rests on energy-price risk, noise, wake, air quality and CO₂.

These numbers come from stated assumptions, not ridership forecasts. The Methods page lists each assumption with its source or the label *ours*.

## Repository

```
web/                    the site (static; served by GitHub Pages)
  js/model.js           the whole model: one file, used by the site, tests and results script
  data/corridors.json   corridor geometry, distances, comparators, wave climate (built)
  data/maps/*.png       land masks from the OSM coastline
scripts/
  corridors.py          the six corridors: points, comparators, sources
  01_osm_extract.py     coastline, ferry routes and places from the OSM India extract
  02_fetch_roads_waves.py  OSRM roads + ERA5 waves (results cached in raw/)
  03_build_data.py      builds web/data/
  check_paths.py        QA: share of each water path that crosses land (expect 0 %)
  browser_check.py      QA: headless browser run, fails on any console or HTTP error
  results.mjs           results/results.csv and results/RESULTS.md
tests/model.test.mjs    hand-calculation and consistency tests
raw/roads.json, raw/waves.json   cached OSRM and ERA5 extracts
```

Run it:

```bash
node --test tests/*.test.mjs  # 16 tests
node scripts/results.mjs      # regenerate results/
python3 -m http.server -d web 8000   # open http://localhost:8000
```

Rebuilding `web/data/` needs Python 3.12 with `osmium`, `numpy`, `scipy` and `pillow`, plus the Geofabrik India extract (`india-261115.osm.pbf`) for step 01.

## Data and credits

- OpenStreetMap contributors (ODbL): coastline, ferry routes, places; India extract by Geofabrik, 15 Nov 2026.
- OSRM public routing server on OpenStreetMap data: road distances and times.
- ERA5 reanalysis (Copernicus Climate Change Service) via the Open-Meteo Marine API, CC BY 4.0: wave heights 2015–2024.
- Survey-of-India state boundaries packaged by datameet/maps: India outline.
- Boat specifications from Candela (P-12 Shuttle) and Artemis Technologies (EF-24 Passenger). Fares, trial details and official statements are from press reports cited on the Methods page.
- Fonts: Newsreader and JetBrains Mono, SIL Open Font License 1.1 (`web/fonts/OFL.txt`).

This is an independent study. It is not affiliated with Candela, Artemis Technologies, the Maharashtra Maritime Board, the Gujarat Maritime Board or any operator.

## Licence

Code: MIT. Text, figures and derived data: CC BY 4.0. Map data derived from OpenStreetMap remain under the ODbL. See [`LICENSE`](LICENSE).

## History

Built in December 2026 as part of the TeraIndia water-transport theme. It follows a Marathi explainer video on where electric hydrofoils could help in Maharashtra. Model, data pipeline, tests and site were first published together in this repository; see the commit history for changes.
