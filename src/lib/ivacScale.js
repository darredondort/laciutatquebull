// src/lib/ivacScale.js
// ─────────────────────────────────────────────────────────────────────────────
// SINGLE SOURCE OF TRUTH for the IVAC vulnerability colour scale.
//
// The IVAC score (0–100) is split into 5 buckets. The colours below are reused
// by EVERYTHING that shows the scale:
//   · the 3-D map (both the bright "highlight" layer and the faint "dim" layer)
//   · the on-screen legend in +page.svelte
//   · the annotation label colours in LayoutD
//
// To recolour the whole story, edit ONLY the `color` values in IVAC_BUCKETS.
//    Everything downstream rebuilds from here.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The 5 IVAC buckets, ordered low → high vulnerability.
 *  · range : human-readable score range (shown in the legend)
 *  · label : short Catalan name (shown in the legend)
 *  · color : CSS rgb() string — used for legend swatches AND map polygons
 *  · stop  : the bucket's inclusive UPPER IVAC score (buckets 0–3); the next
 *            bucket's colour kicks in at `stop + 1` (see ivacColorExpression).
 */

export const IVAC_BUCKETS = [  
  { range: "≤ 20",  label: "Molt baixa",  color: "rgb(65,	92,	176	)", stop: 20 }, // deep blue
  // { range: "≤ 20",  label: "Molt baixa",  color: "rgb(55,126,184)", stop: 20 }, // deep blue
  { range: "21–34", label: "Baixa",       color: "rgb(76,178,209)", stop: 34 }, // cyan-blue
  { range: "35–47", label: "Moderada",    color: "rgb(248,221,112)", stop: 47 }, // warm yellow
  { range: "48–61", label: "Alta",        color: "rgb(245,156,64)",  stop: 61 }, // orange
  { range: "> 61",   label: "Molt alta",   color: "rgb(232, 50,	63)",   stop: 62 }, // red
  // { range: "≥ 62",   label: "Molt alta",   color: "rgb(232,67,52)",   stop: 62 }, // red

];

export const IVAC_VARIABLES = [
  { range: "2019",  label: "% d’habitatges amb any d'antiguitat inferior o igual a 1950", color: "rgb(0,0,0)"},
  { range: "2019",  label: "% d’habitatges amb any d'antiguitat entre 1951 i 1980 (ambdós inclosos)", color: "rgb(0,0,0)"},
  { range: "2019",  label: "% d’habitatges amb any d'antiguitat entre 1981 i 2007 (ambdós inclosos)", color: "rgb(0,0,0)"},
  { range: "2019",  label: "% d’habitatges amb any d'antiguitat superior a 2008", color: "rgb(0,0,0)"},
  { range: "2011",  label: "% edificis en estat deficient, mal estat o estat ruïnós", color: "rgb(0,0,0)"},
  { range: "2017",  label: "Mitjana d'hores de desconfort a l'hivern dels habitatges de la secció censal (hores/any)", color: "rgb(0,0,0)"},
  { range: "2017",  label: "Mitjana d'hores de desconfort a l'estiu dels habitatges de la secció censal (hores/any)", color: "rgb(0,0,0)"},
  
  { range: "2020",  label: "% de cobertura vegetal (NDVI > 0,4)", color: "rgb(0,0,0)"},
  { range: "2020",  label: "Mitjana del NDVI (índex)", color: "rgb(0,0,0)"},

  { range: "2017",  label: "Densitat residencial de la població", color: "rgb(0,0,0)"},

  { range: "2018",  label: "% població de més de 75 anys que viu sola", color: "rgb(0,0,0)"},

  { range: "2018",  label: "% dones de més de 65 anys", color: "rgb(0,0,0)"},

  { range: "2017",  label: "Mediana de la renda per unitat de consum (€/any)", color: "rgb(0,0,0)"},

  { range: "2011",  label: "% població amb estudis universitaris", color: "rgb(0,0,0)"},
  
  { range: "2018",  label: "% població estrangera provinent de països en desenvolupament", color: "rgb(0,0,0)"},
  
  { range: "2018",  label: "% llars vulnerables amb informe de serveis socials", color: "rgb(0,0,0)"},
  { range: "2017",  label: "Potencial de producció fotovoltaica de tipus B segons superfície construïda sobre rasant de la secció censal (KWh/m2)", color: "rgb(0,0,0)"},
 

]
// 


// The raw IVAC1 property comes in as a string; this expression turns it into a
// number (defaulting to 0) so MapLibre can compare/interpolate it.
const ivacValue = () => ["to-number", ["get", "IVAC1"], 0];

/**
 * MapLibre "step" expression that colours each polygon by its IVAC bucket,
 * built straight from IVAC_BUCKETS so the map can never drift from the legend.
 * Used by both the highlight and dim extrusion layers.
 *
 * CATEGORICAL, not interpolated: every section renders its bucket's EXACT colour
 * (the same swatch the legend shows), so a score of 25 reads as the "Baixa"
 * green rather than a teal-ish blend toward "Molt baixa". `stop` is each bucket's
 * inclusive upper score (buckets 0–3), so the next bucket kicks in at `stop + 1`
 * — e.g. thresholds 21 / 35 / 48 / 62 for the ≤20 · 21–34 · 35–47 · 48–61 · ≥62
 * ranges. (Scores landing in a gap, e.g. 34.14, fall into the lower bucket.)
 */
export function ivacColorExpression() {
  const args = [IVAC_BUCKETS[0].color]; // colour for scores below the first break
  for (let i = 1; i < IVAC_BUCKETS.length; i++) {
    args.push(IVAC_BUCKETS[i - 1].stop + 1, IVAC_BUCKETS[i].color);
  }
  return ["step", ivacValue(), ...args];
}

/**
 * MapLibre expression for the 3-D extrusion HEIGHT: taller = more vulnerable.
 * Defaults map an IVAC of 20 → 50 px and 65 → 900 px.
 */
export function ivacHeightExpression({
  minScore = 20,
  maxScore = 65,
  minHeight = 50,
  maxHeight = 900,
} = {}) {
  return [
    "interpolate",
    ["linear"],
    ivacValue(),
    minScore, minHeight,
    maxScore, maxHeight,
  ];
}

// ── Filter helpers ───────────────────────────────────────────────────────────
// Readable shortcuts for the MapLibre filter expressions used in the annotation
// steps (storyData.js). e.g. `ivacAtMost(20)` instead of the raw nested array.
// LayoutD applies the result to the highlight layer and ['!', result] to the dim
// layer, so a polygon is always on exactly one of the two.
export const ivacAtMost  = (score) => ["<=", ivacValue(), score];
export const ivacAtLeast = (score) => [">=", ivacValue(), score];

// Geographic filter by barri. Relies on the per-feature `barri` property that
// tagFeaturesByBarri() (in ivacMap.js) writes at load time. e.g. inBarri("raval").
export const inBarri = (id) => ["==", ["get", "barri"], id];
