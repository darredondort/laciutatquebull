#!/usr/bin/env python3
"""Route B: build per census-section birthplace breakdown (6 buckets) from
Barcelona open data (pad_mdbas_lloc-naix_sexe, 2026), summed over sex.

Output: out/sections_birthplace6_2026.json  (one record per census section)
Join key to geometry: CUSEC = '08019' + Seccio_Censal.zfill(5)
"""
import json, pandas as pd, pathlib

HERE = pathlib.Path(__file__).parent
SRC = HERE / "data" / "pad_2026_llocnaix6_sec.csv"

LABELS = {
    "1": "Barcelona ciutat",
    "2": "Resta de Catalunya",
    "3": "Resta d'Espanya",
    "4": "Resta de la Unió Europea",
    "5": "Resta del món",
    "6": "No consta",
}

df = pd.read_csv(SRC, dtype=str)
df["Valor"] = pd.to_numeric(df["Valor"], errors="coerce").fillna(0).astype(int)

# sum over SEXE -> value per (section, LLOC_NAIX)
g = (df.groupby(["Codi_Districte", "Nom_Districte", "Codi_Barri", "Nom_Barri",
                 "Seccio_Censal", "LLOC_NAIX"], as_index=False)["Valor"].sum())

records = {}
for _, r in g.iterrows():
    sec = r["Seccio_Censal"]
    rec = records.setdefault(sec, {
        "seccio_censal": sec,
        "cusec": "08019" + sec.zfill(5),
        "codi_districte": r["Codi_Districte"],
        "nom_districte": r["Nom_Districte"],
        "codi_barri": r["Codi_Barri"],
        "nom_barri": r["Nom_Barri"],
        "counts": {},
    })
    rec["counts"][LABELS[r["LLOC_NAIX"]]] = rec["counts"].get(LABELS[r["LLOC_NAIX"]], 0) + int(r["Valor"])

out = []
for sec, rec in records.items():
    counts = {lbl: rec["counts"].get(lbl, 0) for lbl in LABELS.values()}
    total = sum(counts.values())
    pct = {k: round(100 * v / total, 2) if total else 0 for k, v in counts.items()}
    # winner overall
    win_all = max(counts, key=counts.get)
    # winner excluding "Barcelona ciutat" (dashboard ranks "després de Barcelona ciutat")
    excl = {k: v for k, v in counts.items() if k not in ("Barcelona ciutat", "No consta")}
    win_excl = max(excl, key=excl.get) if excl and max(excl.values()) > 0 else None
    rec.update({
        "total": total,
        "counts": counts,
        "pct": pct,
        "top_category_overall": win_all,
        "top_category_overall_pct": pct[win_all],
        "top_category_excl_bcn": win_excl,
        "top_category_excl_bcn_pct": pct[win_excl] if win_excl else None,
    })
    out.append(rec)

out.sort(key=lambda r: r["cusec"])
dst = HERE / "out" / "sections_birthplace6_2026.json"
dst.write_text(json.dumps(out, ensure_ascii=False, indent=1))

print("sections:", len(out))
print("total padro population summed:", sum(r["total"] for r in out))
ex = out[0]
print("\nexample record (CUSEC %s):" % ex["cusec"])
print(json.dumps(ex, ensure_ascii=False, indent=1))
# distribution of winners (excl. Barcelona)
from collections import Counter
c = Counter(r["top_category_excl_bcn"] for r in out)
print("\ntop-category-after-Barcelona distribution across sections:")
for k, v in c.most_common():
    print("  %4d  %s" % (v, k))
