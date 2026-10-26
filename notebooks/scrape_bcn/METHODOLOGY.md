# How the dataset was built (methodology note)

> **Source licence.** The dashboard this pipeline reads states, under
> *Sobre aquest web → Llicències*: «Les dades de l'aplicació estan sota llicència
> Creative Commons CC-BY.» The data is redistributed here on that basis, with
> attribution to the Oficina Municipal de Dades, Ajuntament de Barcelona.

**Goal.** A per-census-section dataset for Barcelona (2026) giving, for each of the 1,068
sections, the top foreign **country of birth** (and, separately, top foreign **nationality**),
as shown on the city's *Estadístiques del Padró* dashboard — published as JSON / GeoJSON.

**Sources** (both © Ajuntament de Barcelona — Oficina Municipal de Dades, CC-BY 4.0):
1. The interactive dashboard *La població de Barcelona segons el padró municipal d'habitants*
   (`dades.ajuntament.barcelona.cat/estadistiques-padro`), view *Lloc de Naixement → Ranquing →
   Seccions → Països*, 2026.
2. The open-data table `pad_mdbas_lloc-naix_sexe` (2026), population by birthplace and sex per
   census section, from `opendata-ajuntament.barcelona.cat`.

## 1. Why scraping was necessary
The dashboard is an R *Shiny* web app. The map is an empty container in the page HTML; its
section polygons and colours are computed on the server and streamed to the browser over a
WebSocket when the user navigates. There is no download button, file, or API for this view, and
the **country/region detail at census-section level is not published as open data** — only a
coarser 6-category birthplace breakdown is. So the section-level country data exists only inside
the running dashboard.

## 2. How the dashboard data was extracted
A headless browser (Playwright) loaded the dashboard, reproduced the exact user path
(Lloc de Naixement → Ranquing → Seccions → Països, year 2026), waited for the map to finish
loading, and then read the rendered map layers directly. Each of the 1,068 section polygons
carried its geometry (in standard WGS-84 lon/lat), a fill colour, and a tooltip giving the
section id, the winning country, and its number of residents. Geometry and label were recorded
for every section. The same procedure, pointed at the dashboard's *Nationality* ranking, produced
the nationality dataset.

## 3. How it was joined with the open data
Each section has a stable identifier (`Seccio_Censal`, e.g. `1001`), used to join the scraped
winner to the open-data table, which supplies the section's **total population** (so the
winner's headcount can be expressed as a percentage of the section) and the full official
6-category birthplace breakdown. The national statistics code
`CUSEC = 08019 + section` is also derived, so the data can be matched to any official boundary
set (e.g. INE).

## 4. How it was verified
- **Completeness & 1-to-1 join.** Exactly 1,068 sections were scraped and all 1,068 matched the
  open-data section list — no missing or extra sections.
- **Internal consistency.** Each polygon's fill colour matched its tooltip country via the map
  legend in 1,068/1,068 cases; all tooltips parsed cleanly.
- **Cross-check vs authoritative open data.** Sections whose top foreign origin is non-Spanish
  align with sections where the open-data "born abroad" group is largest (93%+), as expected.
- **Birthplace vs nationality are not confused.** The dashboard's tooltip is labelled
  "Nacionalitat" on *both* the birthplace and the nationality maps, so the label was not taken at
  face value. Both maps were scraped and compared: the winning country differs in 786 of 1,068
  sections (74%) —
  by birth, Argentina leads (421 sections); by nationality, Italy leads (635). Where the winner
  agrees, birth counts are ~25% higher than nationality counts, the expected effect of
  naturalisation. This confirms the birthplace file is place of birth, not citizenship.
- **Visual check.** Rendering the GeoJSON reproduces the dashboard map.

## 5. Outputs
Two datasets — top foreign **country of birth** and top foreign **nationality** per section — each
as GeoJSON, JSON and CSV, with the open-data 6-category breakdown carried on every record. The
file list and the full field dictionary are in `README.md`; the same datasets are described field
by field, in Catalan, in `datasets/DICCIONARI-DE-DADES.md`.

Coordinates are WGS-84 (EPSG:4326). 1,066 of the 1,068 geometries are topologically valid; 2 have
minor self-intersections that `buffer(0)` resolves.

## Notes for reuse
- The country rankings are "after Spain" (top *foreign* origin); the underlying numbers are the
  padró at 1 January 2026.
- Percentages are the winner's residents as a share of the section's total population.
- Place of birth and nationality are different measures and are not interchangeable. See the
  verification section above before using either.
- Please credit the *Oficina Municipal de Dades, Ajuntament de Barcelona* (CC-BY 4.0).
