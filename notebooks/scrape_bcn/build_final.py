#!/usr/bin/env python3
"""Merge scraped dashboard data (top country of birth per section) with the
authoritative open-data 6-bucket breakdown -> single GeoJSON + JSON + CSV.

Geometry comes from the scraped Leaflet polygons (WGS84). The open data supplies
the section totals (to turn the winner's person-count into a %) and the full
6-category birthplace breakdown.
"""
import json, re, csv, pathlib
from collections import Counter

HERE = pathlib.Path(__file__).parent
OUT = HERE / "out"
raw = json.load(open(OUT / "rank_sec_paisos_raw.json"))
od_list = json.load(open(OUT / "sections_birthplace6_2026.json"))
od = {r["seccio_censal"]: r for r in od_list}

# legend color -> country
leg = {}
for it in raw["legendItems"]:
    m = re.search(r"background:\s*(#[0-9A-Fa-f]{3,6})", it["style"])
    if m:
        leg[m.group(1).lower()] = it["label"]

POP = re.compile(r"<strong>\s*([0-9]+)\s*</strong>.*?:\s*(.*?)\s*Persones:\s*([0-9]+)", re.S)

def close_ring(ring):
    if ring and ring[0] != ring[-1]:
        ring = ring + [ring[0]]
    return ring

def latlngs_to_coords(latlngs):
    """Leaflet latlngs -> (geom_type, coordinates). depth2=Polygon, depth3=MultiPolygon."""
    def is_point(x):
        return isinstance(x, dict) and "lat" in x
    # depth: simple polygon -> [ring=[pt,...], ...rings];  multipolygon -> [ [ring,...], ...]
    first = latlngs[0]
    if is_point(first[0]):  # latlngs = list of rings  -> Polygon
        rings = [close_ring([[p["lng"], p["lat"]] for p in ring]) for ring in latlngs]
        return "Polygon", rings
    else:  # list of polygons -> MultiPolygon
        polys = []
        for poly in latlngs:
            polys.append([close_ring([[p["lng"], p["lat"]] for p in ring]) for ring in poly])
        return "MultiPolygon", polys

features = []
rows = []
crosscheck = Counter()  # (scraped_is_spain, od_top_excl_bcn)
missing_od = []
for f in raw["feats"]:
    if f["fillColor"] in (None, "transparent"):
        continue
    m = POP.search(f["popup"] or "")
    if not m:
        continue
    sid, country, cnt = m.group(1), m.group(2).strip(), int(m.group(3))
    o = od.get(sid)
    if not o:
        missing_od.append(sid); continue
    gtype, coords = latlngs_to_coords(f["latlngs"])
    pct_seccio = round(100 * cnt / o["total"], 2) if o["total"] else None
    props = {
        "seccio_censal": sid,
        "cusec": o["cusec"],
        "codi_districte": o["codi_districte"],
        "nom_districte": o["nom_districte"],
        "codi_barri": o["codi_barri"],
        "nom_barri": o["nom_barri"],
        "poblacio_total": o["total"],
        # --- scraped: top country of birth after Barcelona ciutat (dashboard "Països") ---
        "top_pais_naix": country,
        "top_pais_persones": cnt,
        "top_pais_pct_seccio": pct_seccio,
        "top_pais_color": f["fillColor"],
        # --- open data: full 6-bucket birthplace breakdown ---
        "naix6_counts": o["counts"],
        "naix6_pct": o["pct"],
        "naix6_top_excl_bcn": o["top_category_excl_bcn"],
    }
    features.append({"type": "Feature",
                     "properties": props,
                     "geometry": {"type": gtype, "coordinates": coords}})
    rows.append(props)
    crosscheck[(country == "Espanya", o["top_category_excl_bcn"])] += 1

fc = {"type": "FeatureCollection",
      "name": "bcn_seccions_top_pais_naixement_2026",
      "crs": {"type": "name", "properties": {"name": "urn:ogc:def:crs:OGC:1.3:CRS84"}},
      "features": features}

(OUT / "bcn_seccions_top_pais_naixement_2026.geojson").write_text(
    json.dumps(fc, ensure_ascii=False))
(OUT / "bcn_seccions_top_pais_naixement_2026.json").write_text(
    json.dumps(rows, ensure_ascii=False, indent=1))

# flat CSV (no geometry)
with open(OUT / "bcn_seccions_top_pais_naixement_2026.csv", "w", newline="") as fh:
    w = csv.writer(fh)
    w.writerow(["seccio_censal", "cusec", "districte", "barri", "poblacio_total",
                "top_pais_naix", "top_pais_persones", "top_pais_pct_seccio",
                "naix6_top_excl_bcn"])
    for p in rows:
        w.writerow([p["seccio_censal"], p["cusec"], p["nom_districte"], p["nom_barri"],
                    p["poblacio_total"], p["top_pais_naix"], p["top_pais_persones"],
                    p["top_pais_pct_seccio"], p["naix6_top_excl_bcn"]])

print("features written:", len(features), "| missing in open data:", len(missing_od))
print("geometry types:", Counter(ft["geometry"]["type"] for ft in features))
# coordinate sanity
xs = [features[0]["geometry"]["coordinates"][0][0][0], features[0]["geometry"]["coordinates"][0][0][1]]
print("sample coord [lng,lat]:", xs)

print("\n=== VALIDATION: scraped winner vs authoritative open-data 6-bucket winner-after-Barcelona ===")
n_spain = sum(1 for p in rows if p["top_pais_naix"] == "Espanya")
print("sections whose top country-of-birth (scraped) == 'Espanya':", n_spain)
print("cross-tab (scraped_is_Espanya, open_data_top_after_BCN) -> count:")
for (is_sp, odtop), c in sorted(crosscheck.items(), key=lambda x: -x[1]):
    print("   scraped_Espanya=%-5s  OD_top=%-18s  %4d" % (is_sp, odtop, c))
# Logic check: where scraped winner is a FOREIGN country, OD top-after-BCN should be 'Resta del món'
foreign = [p for p in rows if p["top_pais_naix"] not in ("Espanya",)]
agree = sum(1 for p in foreign if p["naix6_top_excl_bcn"] == "Resta del món")
print("\nforeign-country winners: %d ; of those OD top-after-BCN=='Resta del món': %d (%.1f%%)"
      % (len(foreign), agree, 100*agree/len(foreign)))
spain = [p for p in rows if p["top_pais_naix"] == "Espanya"]
agree_sp = sum(1 for p in spain if p["naix6_top_excl_bcn"] == "Resta d'Espanya")
print("'Espanya' winners: %d ; of those OD top-after-BCN==\"Resta d'Espanya\": %d"
      % (len(spain), agree_sp))
