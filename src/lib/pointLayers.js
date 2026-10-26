// src/lib/pointLayers.js
// ─────────────────────────────────────────────────────────────────────────────
// Point layers for the "Respostes polítiques" map section:
//   · refugis  — climate shelters (509 points, plain GeoJSON)
//   · trees    — street/zone/park tree coverage (~223k points, columnar JSON)
//
// Unlike the IVAC / density / renda layers these are POINTS (no census join),
// rendered as MapLibre `circle` layers. The trees source is a compact columnar,
// dictionary-encoded file (see notebooks/build_points_layers.ipynb) that this
// module decodes back into a GeoJSON FeatureCollection at load — keeping every
// property addressable for data-driven styling (e.g. colour by categoria_arbrat).
//
// Barri filtering: each tree carries a `barri` tag ("raval"/"besos") derived in
// the notebook from codi_barri, so a step can mask the layer with the same
// ["==", ["get","barri"], id] expression density/renda use.
// ─────────────────────────────────────────────────────────────────────────────

// ── Tree colours by categoria_arbrat ─────────────────────────────────────────
// On-brand blue-green / teal ramp (hue-adjacent to the renda blue #415CB0),
// deepest → lightest. As with the other map layers these are SOURCE colours that
// the canvas `difference` blend inverts; the legend shows the same source ramp.
export const TREE_CATEGORY_COLORS = {
  EXEMPLAR: "rgb( 31,  95, 122)", // deep teal-blue — notable specimens
  PRIMERA:  "rgb( 45, 138, 150)", // teal
  SEGONA:   "rgb( 70, 179, 157)", // teal-green
  TERCERA:  "rgb(143, 209, 191)", // light green-teal
};
const TREE_FALLBACK_COLOR = "rgb(150, 150, 150)"; // missing categoria_arbrat

// Legend rows (shown by LayoutD's narrative slot on the trees steps).
export const TREE_LEGEND = [
  { key: "EXEMPLAR", label: "Exemplar",          color: TREE_CATEGORY_COLORS.EXEMPLAR },
  { key: "TERCERA",  label: "Tercera magnitud",  color: TREE_CATEGORY_COLORS.TERCERA },
  { key: "SEGONA",   label: "Segona magnitud",   color: TREE_CATEGORY_COLORS.SEGONA },
  { key: "PRIMERA",  label: "Primera magnitud",  color: TREE_CATEGORY_COLORS.PRIMERA },

];

/** MapLibre colour expression: each tree coloured by its categoria_arbrat. */
export function treeColorExpression() {
  return [
    "match",
    ["get", "categoria_arbrat"],
    "EXEMPLAR", TREE_CATEGORY_COLORS.EXEMPLAR,
    "TERCERA",  TREE_CATEGORY_COLORS.TERCERA,
    "SEGONA",   TREE_CATEGORY_COLORS.SEGONA,
    "PRIMERA",  TREE_CATEGORY_COLORS.PRIMERA,
    TREE_FALLBACK_COLOR,
  ];
}

// ── Refugi (climate shelter) styling ─────────────────────────────────────────
// Bigger, high-contrast dots so the sparse shelters stay clearly visible over
// the dense tree field. Warm amber source, white halo.
export const REFUGI_COLOR = "rgba(238, 72, 126, 0.75)";

// ─────────────────────────────────────────────────────────────────────────────
// Loaders
// ─────────────────────────────────────────────────────────────────────────────

/** Fetch the climate-shelter points (already a GeoJSON FeatureCollection). */
export async function loadRefugisFeatureCollection(url = "./bcn_refugis_min.geojson") {
  try {
    const fc = await fetch(url).then((r) => r.json());
    console.log(`Loaded ${fc.features?.length ?? 0} refugis`);
    return fc;
  } catch (e) {
    console.warn("Refugis load failed:", e);
    return { type: "FeatureCollection", features: [] };
  }
}

/**
 * Rebuild a GeoJSON FeatureCollection from the columnar tree file
 * (format "trees-columnar-v1"). Integer codes are decoded back to their string
 * values by REUSING the dictionary's string objects, so the ~223k features
 * share a handful of distinct strings rather than duplicating them.
 */
export function decodeTreesColumnar(data) {
  if (!data || !Array.isArray(data.lon)) return { type: "FeatureCollection", features: [] };
  const { count, dicts, lon, lat } = data;
  const keys = Object.keys(dicts); // nom_catala, categoria_arbrat, data_plantacio, …
  const features = new Array(count);
  for (let i = 0; i < count; i++) {
    const props = {};
    for (const k of keys) {
      const code = data[k][i];
      props[k] = code < 0 ? null : dicts[k][code]; // shared dict string reference
    }
    features[i] = {
      type: "Feature",
      geometry: { type: "Point", coordinates: [lon[i], lat[i]] },
      properties: props,
    };
  }
  return { type: "FeatureCollection", features };
}

/**
 * Fetch + decode the columnar tree file into a GeoJSON FeatureCollection.
 * Defaults to `bcn_trees_raval_besos.json` — the Raval+Besòs subset (7,396 of
 * 222,857 points; the rest are tagged `barri:-1` and never render) produced by
 * notebooks/mapTrimmer.ipynb. Pass `bcn_trees_min.json` for the whole city.
 */
export async function loadTreesFeatureCollection(url = "./bcn_trees_raval_besos.json") {
  try {
    const data = await fetch(url).then((r) => r.json());
    const fc = decodeTreesColumnar(data);
    console.log(`Built trees layer: ${fc.features.length} points`);
    return fc;
  } catch (e) {
    console.warn("Trees data load failed:", e);
    return { type: "FeatureCollection", features: [] };
  }
}
