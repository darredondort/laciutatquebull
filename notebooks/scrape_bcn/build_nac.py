#!/usr/bin/env python3
"""Build top-nationality-per-section GeoJSON.

Geometry: reused from the birthplace scrape (identical section polygons), joined by
section id. Nationality winner + count: from the nationality scrape. Section totals &
context: from open data. Also carries the place-of-birth winner as a comparison field.
"""
import json, re, csv, pathlib
from collections import Counter

HERE = pathlib.Path(__file__).parent
OUT = HERE / "out"
POP = re.compile(r"<strong>\s*([0-9]+)\s*</strong>.*?:\s*(.*?)\s*Persones:\s*([0-9]+)", re.S)

def parse(fn):
    """section_id -> {country, count, fill, latlngs(if present)}"""
    d = json.load(open(OUT / fn))
    leg = {}
    for it in d.get("legendItems", []):
        col = it.get("color")
        if col:
            leg[col.lower()] = it["label"]
    out = {}
    for f in d["feats"]:
        if f["fillColor"] in (None, "transparent"):
            continue
        m = POP.search(f["popup"] or "")
        if not m:
            continue
        sid = m.group(1)
        out[sid] = {"country": m.group(2).strip(), "count": int(m.group(3)),
                    "fill": f["fillColor"], "latlngs": f.get("latlngs")}
    return out, leg

nac, nac_leg = parse("rank_sec_nac_raw.json")          # nationality (+ no geometry)
naix, _ = parse("rank_sec_paisos_raw.json")            # birthplace (+ geometry)
od = {r["seccio_censal"]: r for r in json.load(open(OUT / "sections_birthplace6_2026.json"))}

def close_ring(r):
    return r + [r[0]] if r and r[0] != r[-1] else r

def to_coords(latlngs):
    first = latlngs[0]
    if isinstance(first[0], dict) and "lat" in first[0]:
        return "Polygon", [close_ring([[p["lng"], p["lat"]] for p in ring]) for ring in latlngs]
    polys = [[close_ring([[p["lng"], p["lat"]] for p in ring]) for ring in poly] for poly in latlngs]
    return "MultiPolygon", polys

features, rows = [], []
miss_geom = miss_od = 0
for sid, v in nac.items():
    g = naix.get(sid)
    o = od.get(sid)
    if not g or not g.get("latlngs"):
        miss_geom += 1; continue
    if not o:
        miss_od += 1; continue
    gtype, coords = to_coords(g["latlngs"])
    pct = round(100 * v["count"] / o["total"], 2) if o["total"] else None
    props = {
        "seccio_censal": sid, "cusec": o["cusec"],
        "codi_districte": o["codi_districte"], "nom_districte": o["nom_districte"],
        "codi_barri": o["codi_barri"], "nom_barri": o["nom_barri"],
        "poblacio_total": o["total"],
        # --- top foreign nationality (dashboard Nacionalitat > Ranquing > Seccions > Països) ---
        "top_pais_nacionalitat": v["country"],
        "top_pais_nac_persones": v["count"],
        "top_pais_nac_pct_seccio": pct,
        "top_pais_nac_color": v["fill"],
        # --- comparison: top country of BIRTH in the same section ---
        "top_pais_naix": g["country"],
        "top_pais_naix_persones": g["count"],
        "naix_eq_nacionalitat": g["country"] == v["country"],
    }
    features.append({"type": "Feature", "properties": props,
                     "geometry": {"type": gtype, "coordinates": coords}})
    rows.append(props)

fc = {"type": "FeatureCollection",
      "name": "bcn_seccions_top_pais_nacionalitat_2026",
      "crs": {"type": "name", "properties": {"name": "urn:ogc:def:crs:OGC:1.3:CRS84"}},
      "features": features}
(OUT / "bcn_seccions_top_pais_nacionalitat_2026.geojson").write_text(json.dumps(fc, ensure_ascii=False))
(OUT / "bcn_seccions_top_pais_nacionalitat_2026.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1))
with open(OUT / "bcn_seccions_top_pais_nacionalitat_2026.csv", "w", newline="") as fh:
    w = csv.writer(fh)
    w.writerow(["seccio_censal", "cusec", "districte", "barri", "poblacio_total",
                "top_pais_nacionalitat", "top_pais_nac_persones", "top_pais_nac_pct_seccio",
                "top_pais_naix", "naix_eq_nacionalitat"])
    for p in rows:
        w.writerow([p["seccio_censal"], p["cusec"], p["nom_districte"], p["nom_barri"],
                    p["poblacio_total"], p["top_pais_nacionalitat"], p["top_pais_nac_persones"],
                    p["top_pais_nac_pct_seccio"], p["top_pais_naix"], p["naix_eq_nacionalitat"]])

print("features:", len(features), "| missing geometry:", miss_geom, "| missing open-data:", miss_od)
print("distinct top nationalities:", len(set(r["top_pais_nacionalitat"] for r in rows)))
print("top nationality winners:", Counter(r["top_pais_nacionalitat"] for r in rows).most_common(8))
print("sections where birthplace winner == nationality winner:",
      sum(1 for r in rows if r["naix_eq_nacionalitat"]), "/", len(rows))
