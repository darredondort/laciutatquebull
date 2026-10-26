// src/lib/densityLayer.js
// ─────────────────────────────────────────────────────────────────────────────
// It joins two raw datasets the app ships in /static:
//
//   bcn_seccions_censals-trimmed.json          census-section polygons (geometry as WKT)
//   bcn_diba_densitat_seccio_censal.json   density (HABITANTS / KM2) per section
//
// Join key — IMPORTANT:
//   density `CODICURT`  ==  census `codi_districte` + `codi_seccio_censal`
//   (e.g. "01001" = district 01 + section 001). This matches all 1068 sections.
//   The census `codi_barri` only coincides with the district for El Raval
//   (barri 01 = district 01); using it would break Besòs (barri 70, district 10),
//   so we always key on the DISTRICT code.
//
// The layer is built for the WHOLE city (all 1,068 sections). Each feature is
// tagged with a `barri` id ("raval"/"besos" for those two, else the numeric
// code) so LayoutD can either mask the layer to one barri or show
// every section on a `densityAllCity` step.
// ─────────────────────────────────────────────────────────────────────────────

// ── Yellow → gold density colour ramp (true hues; the map's difference blend
//    inverts them, like the IVAC colours). Stops are hab./km². ──────────────────
const DENSITY_STOPS = [
  [0,      "rgb(255, 255, 220)"], // pale yellow — almost empty
  [20000,  "rgb(255, 245, 150)"],
  [45000,  "rgb(255, 226,  90)"],
  [70000,  "rgb(250, 200,  50)"],
  [100000, "rgb(235, 170,  20)"],
  [130000, "rgb(214, 145,   0)"], // deep gold — extreme density (Raval tops ~130k)
];

// Buckets for the on-screen legend (shown by LayoutD's narrative slot on the
// density steps). Colours are sampled from the ramp above.
export const DENSITY_LEGEND = [
  { range: "< 20.000",      label: "Molt baixa", color: "rgb(255, 245, 150)" },
  { range: "20–45.000",     label: "Baixa",      color: "rgb(255, 226, 90)" },
  { range: "45–70.000",     label: "Mitjana",    color: "rgb(250, 200, 50)" },
  { range: "70–100.000",    label: "Alta",       color: "rgb(235, 170, 20)" },
  { range: "> 100.000",     label: "Molt alta",  color: "rgb(214, 145, 0)" },
];

const densityValue = () => ["to-number", ["get", "density"], 0];

/** MapLibre colour expression: each section coloured by its density. */
export function densityColorExpression() {
  const stops = DENSITY_STOPS.flatMap(([v, c]) => [v, c]);
  return ["interpolate", ["linear"], densityValue(), ...stops];
}

/** MapLibre 3-D height: taller = denser (0 → 0 px, 130k hab/km² → 900 px). */
export function densityHeightExpression({ maxDensity = 130000, maxHeight = 900 } = {}) {
  return ["interpolate", ["linear"], densityValue(), 0, 0, maxDensity, maxHeight];
}

// ─────────────────────────────────────────────────────────────────────────────
// WKT → GeoJSON geometry
// The census geometry comes as Well-Known Text in WGS84, e.g.
//   "POLYGON ((lng lat, lng lat, …))"  or  "MULTIPOLYGON (((…)),((…)))".
// This recursive-descent parser walks the parentheses and returns a GeoJSON
// geometry with [lng, lat] coordinates (the order MapLibre expects).
// ─────────────────────────────────────────────────────────────────────────────
export function wktToGeoJsonGeometry(wkt) {
  if (!wkt || typeof wkt !== "string") return null;
  const t = wkt.trim();
  const type = t.slice(0, t.indexOf("(")).trim().toUpperCase();
  const s = t.slice(t.indexOf("(")); // start at the first '('
  let i = 0;

  function parseGroup() {
    i++; // consume '('
    if (s[i] === "(") {
      // a group of nested groups (rings, or polygons)
      const arr = [];
      while (true) {
        arr.push(parseGroup());
        while (s[i] === " " || s[i] === ",") i++;
        if (s[i] === ")") { i++; break; }
      }
      return arr;
    }
    // a flat coordinate list: "lng lat, lng lat, …"
    let buf = "";
    while (i < s.length && s[i] !== ")") buf += s[i++];
    i++; // consume ')'
    return buf
      .split(",")
      .map((pair) => pair.trim().split(/\s+/).map(Number).slice(0, 2));
  }

  const coords = parseGroup();
  if (type === "POLYGON") return { type: "Polygon", coordinates: coords };
  if (type === "MULTIPOLYGON") return { type: "MultiPolygon", coordinates: coords };
  return null;
}

// codi_barri → the short barri id used for masking, matching IVAC's `barri` tag
// so the density layer can be filtered the same way (LayoutD's barri mask).
// Sections of other barris keep their numeric code (they never get masked,
// they're only ever shown all-at-once on a densityAllCity step).
const CODI_TO_BARRI_ID = { "01": "raval", "70": "besos" };

/**
 * Pure join: build a GeoJSON FeatureCollection of density sections.
 * @param {Array} census   parsed bcn_seccions_censals-trimmed.json (array of sections)
 * @param {Array} density  parsed bcn_diba_densitat_seccio_censal.json
 * @param {string[]|null} barris  codi_barri codes to include, or null = WHOLE CITY
 */
export function buildDensityFeatureCollection(census, density, barris = null) {
  // density lookup keyed by CODICURT (= district + section)
  const byCodi = new Map(
    density.map((d) => [String(d.CODICURT), Number(d["HABITANTS / KM2"])])
  );
  const keep = barris ? new Set(barris.map(String)) : null; // null = no filter

  const features = [];
  for (const c of census) {
    if (keep && !keep.has(String(c.codi_barri))) continue;
    const codi = String(c.codi_districte) + String(c.codi_seccio_censal);
    const density_hab = byCodi.get(codi);
    if (density_hab == null || Number.isNaN(density_hab)) continue;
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
        density: density_hab,
      },
    });
  }
  return { type: "FeatureCollection", features };
}
