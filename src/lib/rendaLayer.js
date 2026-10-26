// src/lib/rendaLayer.js
// ─────────────────────────────────────────────────────────────────────────────
// Income (renda) layer for the neighbourhood close-ups — the income counterpart
// of densityLayer.js. It joins the same census-section polygons with a per-section
// income value, and is shown as a 3-D extrusion exactly like density.
//
//   bcn_seccions_censals-trimmed.json  census-section polygons (geometry as WKT)
//   bcn_ine_renda_seccio_censal.csv    renda per section — see UNITS below
//
// ── UNITS ────────────────────────────────────────────────────────────────────
// The indicator is the INE's *mediana de la renta por unidad de consumo*: the
// household's net income divided by its consumption units (modified OECD scale
// — 1 for the first adult, 0.5 for other members aged 14+, 0.3 for under-14s),
// in EUROS PER YEAR. Barcelona's 2023 range is 10.850 – 44.450 €, median 24.150.
//
// The CSV, however, holds THOUSANDS: the INE publishes "16.450" with a dot as
// the thousands separator, and the export that produced this file read that dot
// as a decimal point and dropped the trailing zero, leaving "16.45". Verified
// against the source for all 1.068 sections — every row is exactly 1/1000 of
// its published value. parseRendaCsv() rescales once, so EVERY consumer below
// (colour ramp, extrusion height, legend, tooltip) works in real euros.
//
// Join key — IMPORTANT (same district-vs-barri trap as density, plus a padding
// quirk of this CSV):
//   census `codi_districte` + `codi_seccio_censal`  ==  renda `codi_curt`
//   e.g. census "01" + "001" = "01001". The CSV stores codi_curt as a *number*
//   with no leading zero ("1001", "10237"), so we LEFT-PAD it to 5 digits before
//   matching. As with density we key on the DISTRICT code, never codi_barri, so
//   Besòs (barri 70 / district 10) joins correctly. Matches all 1,068 sections.
//
// Built for the WHOLE city; each feature is tagged with a `barri` id
// ("raval"/"besos" for those two, else the numeric code) so LayoutD can mask the
// layer to one barri (rv9/bs7) or show every section on a `rendaAllCity` step
// (rv8/bs6) — mirroring density's `densityAllCity`.
//
// This module only JOINS — it does not fetch. +page.svelte loads the census once
// and passes it to buildRendaFeatureCollection() and buildDensityFeatureCollection()
// alike, so the file is parsed a single time.
// ─────────────────────────────────────────────────────────────────────────────

// The census geometry is identical to the density input, so we reuse
// densityLayer's WKT→GeoJSON parser rather than duplicating it.
import { wktToGeoJsonGeometry } from "./densityLayer.js";

// ── Income colour ramp. Standard choropleth direction (pale = low income →
//    deep blue = high income); like the IVAC/density colours these are SOURCE
//    colours that the map's `difference` blend inverts. Stops are EUROS per
//    year, matching the rescaled values parseRendaCsv() emits. ──
const RENDA_STOPS = [
  [10000, "rgb(153, 212, 217)"], // very low income — pale blue
  [18000, "rgb(123, 179, 204)"],
  [25000, "rgb(94, 139, 191)"],
  [33000, "rgb(65, 92, 176)"],
  [45000, "rgb(55, 58, 156)"], // high income — deep blue
];

// Buckets for the on-screen legend (shown by LayoutD's narrative slot on the
// renda steps). Colours are sampled from the ramp above; ranges are EUROS per
// year, written out in full with the thousands separator so a reader cannot
// mistake "18" for eighteen euros.
//
// The bucket boundaries are the ones this article has always used (18/25/33/40)
// and every one of them is populated: the 2023 data runs 10.850–44.450 €, so
// "> 40.000" holds the top sections. Note they are an editorial grouping, not
// the ramp's stops — RENDA_STOPS ends at 45.000, where the colour saturates.
export const RENDA_LEGEND = [
  { range: "< 18.000",      label: "Molt baixa", color: "rgb(153, 212, 217)" },
  { range: "18.000–25.000", label: "Baixa",      color: "rgb(123, 179, 204)" },
  { range: "25.000–33.000", label: "Mitjana",    color: "rgb(94, 139, 191)" },
  { range: "33.000–40.000", label: "Alta",       color: "rgb(65, 92, 176)" },
  { range: "> 40.000",      label: "Molt alta",  color: "rgb(55, 58, 156)" },
];

const rendaValue = () => ["to-number", ["get", "renda"], 0];

/** MapLibre colour expression: each section coloured by its income. */
export function rendaColorExpression() {
  const stops = RENDA_STOPS.flatMap(([v, c]) => [v, c]);
  return ["interpolate", ["linear"], rendaValue(), ...stops];
}

/**
 * MapLibre 3-D height: taller = higher income (10.000 € → 0 px, 45.000 € →
 * maxHeight). Bounds are in euros, matching RENDA_STOPS.
 * This is the literal value→height mirror of density. To instead make the
 * lowest-income (most vulnerable) sections the tallest, swap the height stops:
 *   ["interpolate", ["linear"], rendaValue(), minRenda, maxHeight, maxRenda, 0]
 */
export function rendaHeightExpression({ minRenda = 10000, maxRenda = 45000, maxHeight = 700 } = {}) {
  return ["interpolate", ["linear"], rendaValue(), minRenda, 0, maxRenda, maxHeight];
}

// ─────────────────────────────────────────────────────────────────────────────
// CSV parsing — the renda file is a tiny 2-column CSV ("codi_curt,renda"); no
// quoted fields, so a split is enough. Returns [{ codi_curt, renda }].
// ─────────────────────────────────────────────────────────────────────────────
export function parseRendaCsv(text) {
  const rows = [];
  if (!text) return rows;
  const lines = text.trim().split(/\r?\n/);
  for (let i = 1; i < lines.length; i++) { // skip the header row
    const line = lines[i];
    if (!line) continue;
    const [codi, renda] = line.split(",");
    // ×1000: the CSV holds thousands of euros (see UNITS at the top of the
    // file). This is the single place the rescale happens — everything
    // downstream, including RENDA_STOPS and RENDA_LEGEND below, is in euros.
    rows.push({ codi_curt: codi?.trim(), renda: Number(renda) * 1000 });
  }
  return rows;
}

// codi_barri → short barri id used for masking (same mapping density uses, so the
// renda layer can be filtered with the identical ["==",["get","barri"],id]).
const CODI_TO_BARRI_ID = { "01": "raval", "70": "besos" };

/**
 * Pure join: build a GeoJSON FeatureCollection of income sections.
 * @param {Array} census  parsed bcn_seccions_censals-trimmed.json (array of sections)
 * @param {Array} renda   parsed renda rows ({ codi_curt, renda }) from the CSV
 * @param {string[]|null} barris  codi_barri codes to include, or null = WHOLE CITY
 */
export function buildRendaFeatureCollection(census, renda, barris = null) {
  // renda lookup keyed by the 5-digit padded codi_curt (= district + section)
  const byCodi = new Map(
    renda.map((r) => [String(r.codi_curt).padStart(5, "0"), Number(r.renda)])
  );
  const keep = barris ? new Set(barris.map(String)) : null; // null = no filter

  const features = [];
  for (const c of census) {
    if (keep && !keep.has(String(c.codi_barri))) continue;
    const codi = String(c.codi_districte) + String(c.codi_seccio_censal);
    const renda_val = byCodi.get(codi);
    if (renda_val == null || Number.isNaN(renda_val)) continue;
    const geometry = wktToGeoJsonGeometry(c.geometria_wgs84);
    if (!geometry) continue;
    const codiBarri = String(c.codi_barri);
    features.push({
      type: "Feature",
      geometry,
      properties: {
        codi,
        barri: CODI_TO_BARRI_ID[codiBarri] ?? codiBarri, // "raval"/"besos" or code
        nom_barri: c.nom_barri,
        renda: renda_val,
      },
    });
  }
  return { type: "FeatureCollection", features };
}
