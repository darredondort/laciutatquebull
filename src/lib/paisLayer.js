// src/lib/paisLayer.js
// ─────────────────────────────────────────────────────────────────────────────
// Country-of-birth (país de naixement) CATEGORICAL choropleth for the barri
// close-ups. Each census section is coloured by its single most common country
// of birth (`top_pais_naix`), with that country's share (`top_pais_pct_seccio`)
// surfaced in a hover tooltip.
//
//   bcn_seccions_top_pais_raval_besos.geojson  per-section top country of birth,
//                                              with geometry (34 sections)
//
// IMPORTANT — this is *country of birth* (lloc de naixement), NOT nationality.
// Label it accordingly in the UI.
//
// Join key — same as renda: census `codi_districte + codi_seccio_censal`
// ("01001") == CSV `seccio_censal` left-padded to 5 ("1001" → "01001").
//
// COLOURS — unlike the other map layers, these are TRUE display colours, not
// difference-blend source colours: LayoutD switches the map canvas to `normal`
// blend on the país step so a colour-blind-safe categorical palette stays
// faithful in both the polygons and the legend. 25 distinct top countries ↔ 25
// palette colours, assigned 1:1 in a fixed (alphabetical) order so a given
// country always reads the same colour across barris / legend / polygons.
// ─────────────────────────────────────────────────────────────────────────────

import { wktToGeoJsonGeometry } from "./densityLayer.js";

// 25 colour-blind-friendly categorical colours.
const PAIS_PALETTE = [
  "rgb(127,118,38)", "rgb(106,112,215)", "rgb(182,182,56)", "rgb(79,55,134)",
  "rgb(126,182,80)", "rgb(172,75,169)", "rgb(89,191,122)", "rgb(210,66,131)",
  "rgb(67,200,172)", "rgb(218,78,85)",  "rgb(63,118,42)",  "rgb(190,131,214)",
  "rgb(203,139,49)", "rgb(97,143,216)", "rgb(203,103,57)", "rgb(214,114,185)",
  "rgb(202,180,98)", "rgb(134,41,104)", "rgb(214,118,96)", "rgb(149,46,86)",
  "rgb(134,49,22)",  "rgb(216,115,160)", "rgb(164,57,64)", "rgb(220,98,123)",
  "rgb(152,45,71)",
];

// The 25 distinct top countries (alphabetical — matches the dataset).
const PAIS_COUNTRIES = [
  "Argentina", "Bangladesh", "Bolívia", "Brasil", "Colòmbia", "Equador",
  "Espanya", "Estats Units, els", "Filipines", "França", "Hondures", "Iran",
  "Israel", "Itàlia", "Japó", "Mali", "Marroc, el", "Pakistan", "Perú",
  "República Dominicana", "Rússia", "Ucraïna", "Veneçuela", "Xina", "Índia",
];

const PAIS_FALLBACK_COLOR = "rgb(140,140,140)"; // any unexpected country

// Every country that appears as a TOP country inside the mapped sections gets a
// pinned hue, so a barri's set reads clearly apart. Colours are REUSED across
// barris on purpose — the two close-ups are never on screen together, so only
// within-barri distinctness matters:
//   el Raval    Pakistan · Filipines · Índia · Bangladesh · Espanya
//   el Besòs    Pakistan · Perú · Colòmbia · Xina · Rússia · Argentina
//
// The extent of el Besòs i el Maresme needs explaining, because the raw data
// disagrees with common usage. Three of the sections reaching down to the beach
// carry `nom_barri` = "Provençals del Poblenou" in the padró, while most public
// references and maps show them as part of el Besòs i el Maresme. This article
// follows the latter reading, so those sections are included in the 34-section
// subset deliberately and the barri mask works by OUTLINE CONTAINMENT rather
// than by `nom_barri` (see the note further down). Filtering on `nom_barri`
// instead would crop the barri short of the sea.
const PAIS_PINNED = {
  Pakistan:   "rgb(91,59,144)",  // violet  (Raval + Besòs — the shared one)
  Filipines:  "rgb(65,92,176)",  // blue    (Raval)
  "Índia":    "rgb(238,93,34)",  // orange  (Raval)
  Bangladesh: "rgb(232,50,63)",  // red     (Raval)
  Espanya:    "rgb(238,196,0)",  // yellow  (Raval)
  "Perú":     "rgb(238,72,126)", // pink    (Besòs)
  "Colòmbia": "rgb(238,196,0)",  // yellow  (Besòs)
  Xina:       "rgb(232,50,63)",  // red     (Besòs)
  "Rússia":   "rgb(238,93,34)",  // orange  (Besòs)
  Argentina:  "rgb(65,92,176)",  // blue    (Besòs — the beach sections)
};

/**
 * country (top_pais_naix) → its consistent palette colour. The 9 focus-barri
 * countries keep their pinned hue; the rest take the remaining palette colours
 * (so every one of the 25 countries still has a distinct, stable colour).
 */
export const PAIS_COLORS = (() => {
  const pinnedColors = new Set(Object.values(PAIS_PINNED));
  const leftover = PAIS_PALETTE.filter((c) => !pinnedColors.has(c));
  let li = 0;
  const out = {};
  for (const c of PAIS_COUNTRIES) out[c] = PAIS_PINNED[c] ?? leftover[li++];
  return out;
})();

/**
 * MapLibre fill-extrusion colour expression: each section by its top country of
 * birth. True display colours (see header) — the país step uses `normal` blend.
 */
export function paisColorExpression() {
  const stops = [];
  for (const c of PAIS_COUNTRIES) stops.push(c, PAIS_COLORS[c]);
  return ["match", ["get", "pais"], ...stops, PAIS_FALLBACK_COLOR];
}

/**
 * MapLibre 3-D height expression: taller = larger share of the top country.
 * Height (metres) = top_pais_pct_seccio × `heightPerPct`.
 *
 * Keep this MODEST. The percentages reach ~28, so a big multiplier makes
 * skyscraper-tall blocks that, at pitch, visually occlude and parallax over
 * their neighbours — which is what made the wrong section appear (and read in
 * the tooltip) under the cursor. At zoom ~14.5, ~280 m max reads clearly.
 */
export function paisHeightExpression({ heightPerPct = 10 } = {}) {
  return ["*", ["to-number", ["get", "pais_pct"], 0], heightPerPct];
}

// ─────────────────────────────────────────────────────────────────────────────
// CSV parsing — header:
//   seccio_censal,barri,poblacio_total,top_pais_naix,top_pais_persones,top_pais_pct_seccio
// Some country/barri names contain commas, so fields are double-quoted; this is
// a small quote-aware splitter (handles "" escapes; no embedded newlines).
// ─────────────────────────────────────────────────────────────────────────────
function splitCsvLine(line) {
  const out = [];
  let cur = "", inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; } else inQ = false;
      } else cur += ch;
    } else if (ch === '"') {
      inQ = true;
    } else if (ch === ",") {
      out.push(cur); cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

/** Parse the país CSV → [{ seccio, pais, pct }]. */
export function parsePaisCsv(text) {
  const rows = [];
  if (!text) return rows;
  const lines = text.trim().split(/\r?\n/);
  const header = splitCsvLine(lines[0]);
  const iSec = header.indexOf("seccio_censal");
  const iPais = header.indexOf("top_pais_naix");
  const iPct = header.indexOf("top_pais_pct_seccio");
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i]) continue;
    const cols = splitCsvLine(lines[i]);
    rows.push({
      seccio: cols[iSec]?.trim(),
      pais: cols[iPais]?.trim(),
      pct: Number(cols[iPct]),
    });
  }
  return rows;
}

// codi_barri → short barri id used for masking (same as density/renda/trees).
const CODI_TO_BARRI_ID = { "01": "raval", "70": "besos" };

/**
 * Pure join: build a GeoJSON FeatureCollection of país-de-naixement sections.
 * @param {Array} census   parsed bcn_seccions_censals-trimmed.json
 * @param {Array} paisRows parsed rows from parsePaisCsv()
 * @param {string[]|null} barris  codi_barri codes to include, or null = WHOLE CITY
 */
export function buildPaisFeatureCollection(census, paisRows, barris = null) {
  const byCodi = new Map(
    paisRows.map((r) => [String(r.seccio).padStart(5, "0"), r])
  );
  const keep = barris ? new Set(barris.map(String)) : null;

  const features = [];
  for (const c of census) {
    if (keep && !keep.has(String(c.codi_barri))) continue;
    const codi = String(c.codi_districte) + String(c.codi_seccio_censal);
    const row = byCodi.get(codi);
    if (!row || !row.pais) continue;
    const geometry = wktToGeoJsonGeometry(c.geometria_wgs84);
    if (!geometry) continue;
    const codiBarri = String(c.codi_barri);
    features.push({
      type: "Feature",
      geometry,
      properties: {
        codi,
        barri: CODI_TO_BARRI_ID[codiBarri] ?? codiBarri,
        nom_barri: c.nom_barri,
        pais: row.pais,
        pais_pct: row.pct,
      },
    });
  }
  return { type: "FeatureCollection", features };
}

/**
 * Build the país FeatureCollection straight from the bundled
 * `bcn_seccions_top_pais_naixement_2026.geojson`, where geometry AND the top
 * country live in the SAME feature (keyed to the current INE `cusec`). This is
 * the CORRECT source: every section id always lands on its own polygon.
 *
 * The census-join path above (`buildPaisFeatureCollection`) instead bound the
 * 2026 codes onto `bcn_seccions_censals-trimmed.json`. That census file holds the
 * PRE-2026 section numbering (identical to the official Feb-2025 cartography),
 * but the 2026 padró RENUMBERED 270 sections — same polygons, shifted codes —
 * in districts 10/Sant Martí, 03, 08, 09. So joining 2026 país codes onto the
 * census mis-placed every renumbered polygon (e.g. the coastal Besòs section
 * showed 10081/Pakistan 5.4% instead of its true 10084/Pakistan 10.86%).
 * District 01 (el Raval) was not renumbered, so it looked fine. The other map
 * layers (density 2020, renda 2023) predate the renumber and correctly keep the
 * census join — only país (2026) needs this geojson builder.
 */
export function buildPaisFeatureCollectionFromGeojson(geojson) {
  const features = [];
  for (const f of geojson?.features ?? []) {
    const p = f.properties ?? {};
    if (!p.top_pais_naix || !f.geometry) continue;
    features.push({
      type: "Feature",
      geometry: f.geometry,
      properties: {
        codi: String(p.seccio_censal).padStart(5, "0"),
        // Raw codi_barri here; the AUTHORITATIVE "raval"/"besos" tag is applied
        // afterwards by tagFeaturesByBarri() (geometric containment in the barri
        // OUTLINE), NOT by codi_barri. The 2026 padró renumber shifted which
        // codes the barri-70 label covers, so codi_barri 70 (10081-10093) no
        // longer coincides with the El Besòs outline (which covers 10084-10096):
        // 10081-10083 fall just south of it and 10094-10096 inside it. Filtering
        // by the outline makes the país mosaic fill the drawn boundary exactly.
        barri: String(p.codi_barri).padStart(2, "0"),
        nom_barri: p.nom_barri,
        pais: p.top_pais_naix,
        pais_pct: p.top_pais_pct_seccio,
      },
    });
  }
  return { type: "FeatureCollection", features };
}

/**
 * Legend rows for one barri: the distinct top countries present in that barri
 * (each section contributes its top country), most frequent first, each with
 * its consistent palette colour. Keeps the legend short (a barri only has a
 * handful of distinct top countries) instead of listing all 25.
 */
export function paisLegendForBarri(fc, barriId) {
  const counts = new Map();
  for (const f of fc.features) {
    if (f.properties.barri !== barriId) continue;
    counts.set(f.properties.pais, (counts.get(f.properties.pais) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([country, count]) => ({
      country,
      count,
      color: PAIS_COLORS[country] ?? PAIS_FALLBACK_COLOR,
    }));
}
