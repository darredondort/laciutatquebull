# Barcelona padró — top country of birth per census section (2026)

> **Source licence.** The dashboard this pipeline reads states, under
> *Sobre aquest web → Llicències*: «Les dades de l'aplicació estan sota llicència
> Creative Commons CC-BY.» The underlying data is therefore CC-BY and may be
> redistributed with attribution to the Oficina Municipal de Dades, Ajuntament
> de Barcelona. The scripts and documentation in this directory are published
> under the repository's MIT licence; the data they produce remains CC-BY.

Reproduces the data behind *Població a 1 de gener → Lloc de Naixement → Ranquing →
Seccions → Països* on the Oficina Municipal de Dades dashboard
(https://dades.ajuntament.barcelona.cat/estadistiques-padro/), and enriches it with
the authoritative open‑data birthplace breakdown.

**This file** is the operational reference: what the pipeline does, how to run it,
what it produces and what every field means.

| Also here | |
|---|---|
| `METHODOLOGY.md` | The method and the verification record — how the data was extracted, joined and checked |
| `RESUM-ca.md` · `RESUM-curt-ca.md` | Summaries in Catalan, long and short |

The resulting datasets are also copied, with a field-by-field description in
Catalan, to `datasets/padro/` — see `datasets/DICCIONARI-DE-DADES.md`.

## Why scraping was needed
The portal is an **R Shiny** app. The map (`t_1_lloc_naix_rank_sec`) is an empty
`<div>` in the served HTML; its polygons + colors are computed server‑side and
streamed over a **WebSocket (SockJS)**. There is no download button, REST endpoint
or static GeoJSON for this view. The **country/CCAA‑of‑birth at census‑section level
is not published anywhere on the open‑data portal** (finest published: 6 coarse
buckets at section level; 23 world sub‑regions only at neighbourhood level). So the
section‑level country detail exists *only* inside the dashboard.

## How
1. `build_opendata.py` — downloads `pad_mdbas_lloc-naix_sexe` 2026 (open data, CC‑BY),
   sums over sex → 6‑bucket birthplace counts + % per section (**Route B**).
2. `scrape_paisos.js` — Playwright drives the live dashboard to Ranquing→Seccions→
   Països (Format %, 2026), then reads the Leaflet layers in‑page: geometry (WGS84),
   `fillColor`, and each polygon's popup → section id, top country, person count
   (**Route A**).
3. `build_final.py` — joins the two by `Seccio_Censal`, derives the winner's % of the
   section total, and writes the deliverables. Includes a validation cross‑check
   against the open data.

Re-run: `python3 build_opendata.py && node scrape_paisos.js && python3 build_final.py`

## Deliverables (`out/`)
| file | what |
|---|---|
| `bcn_seccions_top_pais_naixement_2026.geojson` | **main** — 1068 sections, geometry + top foreign country + full 6‑bucket breakdown |
| `bcn_seccions_top_pais_naixement_2026.csv` | flat table (no geometry) |
| `bcn_seccions_top_pais_naixement_2026.json` | properties only (no geometry) |
| `bcn_seccions_top_pais_nacionalitat_2026.geojson` | top foreign **nationality** per section + place-of-birth comparison fields (`build_nac.py`) |
| `bcn_seccions_top_pais_nacionalitat_2026.csv` / `.json` | same, flat / no-geometry |

Three further files are produced by a run but are **not committed**, because they
are intermediate build products rather than results:
`sections_birthplace6_2026.json` (the Route B six-bucket breakdown, which is
folded into the deliverables above), `rank_sec_paisos_raw.json` and
`rank_sec_nac_raw.json` (the raw Leaflet extractions, 10 MB combined), and the
`render_*.png` snapshots used for visual QA. Re-running the pipeline regenerates
all of them.

## Field dictionary (GeoJSON `properties`)
- `seccio_censal` — OMD section id (e.g. `1001`). `cusec` — INE code = `08019`+`zfill(5)`.
- `nom_districte`, `nom_barri`, `poblacio_total` — section context (open data).
- `top_pais_naix` — **top country of birth after Spain** (the dashboard "Països"
  ranking; subtitle: *1r lloc de naixement després d'Espanya*). 25 distinct values.
- `top_pais_persones` — people born in that country (absolute, from popup).
- `top_pais_pct_seccio` — `top_pais_persones / poblacio_total * 100` (share of the
  whole section). *Definition note:* the dashboard ranks countries within a section,
  so the winner is the same by count or %; this field is the derived share of the
  section total.
- `naix6_counts` / `naix6_pct` — full breakdown over the 6 official buckets
  (Barcelona ciutat / Resta de Catalunya / Resta d'Espanya / Resta UE / Resta del món /
  No consta). `naix6_top_excl_bcn` — top bucket after Barcelona ciutat.

## Caveats
- **Popup mislabel (verified):** the dashboard popup says `Nacionalitat:` but this
  output (`t_1_lloc_naix_rank_sec`) is **lloc de naixement (place of birth)**, *not*
  nationality. The two are NOT synonyms. This was verified by scraping the
  nationality map as well (`t_1_nac_rank_sec`, `scrape_generic.js` →
  `rank_sec_nac_raw.json`) and comparing the two: the winning country differs in
  **786 / 1068 sections (74%)**. By birth Argentina
  wins 421 sections; by nationality Itàlia wins 635 (Latin-Americans holding Italian/
  EU passports + naturalised immigrants). Where the winner matches, birth counts are
  ~25% higher (naturalisation signature). `top_pais_naix` here is place of birth.
- 1066/1068 geometries are OGC‑valid; 2 have minor self‑intersections (`buffer(0)` fixes).
- Geometry is the dashboard's own rendering of the sections (WGS84). For a fully
  authoritative boundary set, swap in INE *seccionado censal* by `cusec`.

## Licence
Source data © Ajuntament de Barcelona, CC‑BY 4.0. Basemap © OpenStreetMap (CC‑BY‑SA).
Attribute the Oficina Municipal de Dades when redistributing.
