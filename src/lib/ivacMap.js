// src/lib/ivacMap.js
// ─────────────────────────────────────────────────────────────────────────────
// Map infrastructure: the base style, the initial camera, neighbourhood pins,
// data loading, and the function that builds every map layer.
//
// The actual `new maplibregl.Map(...)` call stays in +page.svelte (it needs the
// component's container element and lifecycle), but everything reusable lives
// here so the page component stays short and the map is easy to tweak.
// ─────────────────────────────────────────────────────────────────────────────

import { ivacColorExpression, ivacHeightExpression } from "./ivacScale.js";
import { densityColorExpression, densityHeightExpression } from "./densityLayer.js";
import { rendaColorExpression, rendaHeightExpression } from "./rendaLayer.js";
import { treeColorExpression, REFUGI_COLOR } from "./pointLayers.js";
import { paisColorExpression, paisHeightExpression } from "./paisLayer.js";

// CARTO Positron — a clean, light base map that the IVAC polygons sit on top of.
export const BCN_STYLE =
  "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json";

// Where the camera starts before any scrollytelling step moves it.
export const INITIAL_VIEW = {
  center: [2.1734, 41.3851], // [lng, lat] — central Barcelona
  zoom: 10,
  pitch: 40, // camera tilt: 0 = top-down, 60+ = steep 3-D
  bearing: -10, // camera rotation: 0 = north up
};

// Neighbourhood name pins that float over the map during the barri sections.
// `id` is what an annotation's `neighborhoodLabel` matches: pass a single id to
// show one pin, or an array of ids to show several at once (see LayoutD).
// Coordinates and names are defined here; every id referenced from a step must
// have a matching entry.
export const NEIGHBORHOOD_LABELS_GEOJSON = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [2.168, 41.377] },
      properties: { id: "raval", name: "El Raval" },
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [2.169, 41.433] },
      properties: { id: "nou-barris", name: "Nou Barris" },
    },
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: [2.214, 41.417] },
      properties: { id: "besos", name: "El Besòs i el Maresme" },
    },
    {
      // approximate centre of the Barceloneta peninsula — nudge if needed
      type: "Feature",
      geometry: { type: "Point", coordinates: [2.1892, 41.3797] },
      properties: { id: "barceloneta", name: "La Barceloneta" },
    },
    {
      // centroid of the barri's refugis climàtics (n=6, tight cluster)
      type: "Feature",
      geometry: { type: "Point", coordinates: [2.1713, 41.432] },
      properties: { id: "turo-peira", name: "El Turó de la Peira" },
    },
    {
      // centroid of the barri's refugis climàtics (n=11, tight cluster)
      type: "Feature",
      geometry: { type: "Point", coordinates: [2.1362, 41.3753] },
      properties: { id: "sants", name: "Sants" },
    },
    {
      // Sants-Badal has a single refugi, so this is a rougher approximation —
      // nudge if the label sits off-centre for the barri.
      type: "Feature",
      geometry: { type: "Point", coordinates: [2.1281, 41.3719] },
      properties: { id: "sants-badal", name: "Sants-Badal" },
    },
  ],
};

/**
 * Fetch the IVAC census-section polygons. Returns the parsed FeatureCollection,
 * or null if the request fails. Defaults to `bcn_ivac_bcn-trimmed.json` — the Barcelona-
 * municipality subset (6,203 of 13,303 sections, ~5 MB) produced by
 * notebooks/mapTrimmer.ipynb; pass the full `bcn_ivac_dades_visor_01.json` for
 * the whole metropolitan area.
 */
export async function loadIvacData(url = "./bcn_ivac_bcn-trimmed.json") {
  try {
    const res = await fetch(url);
    const data = await res.json();
    console.log(`Loaded ${data.features?.length ?? 0} IVAC polygons`);
    return data;
  } catch (e) {
    console.warn("IVAC data load failed:", e);
    return null;
  }
}

/**
 * Fetch the two barri outline polygons (El Raval + El Besòs i el Maresme).
 * Returns the parsed FeatureCollection, or null on failure.
 */
export async function loadBarriOutlines(url = "./bcn_barris_raval_besos.geojson") {
  try {
    return await fetch(url).then((r) => r.json());
  } catch (e) {
    console.warn("Barri outline load failed:", e);
    return null;
  }
}

// ── Spatial tagging: which barri does each IVAC polygon belong to? ──────────
// The IVAC dataset has no section/barri codes, so we infer the barri by testing
// each polygon's representative point against the barri outline polygons. This
// runs once at load (~tens of ms thanks to the bounding-box gate) and writes a
// `barri` property ("raval" | "besos") that steps can then filter on cheaply.

/** Average-of-vertices point of a feature's first exterior ring. */
function representativePoint(geom) {
  const ring =
    geom?.type === "Polygon" ? geom.coordinates[0]
    : geom?.type === "MultiPolygon" ? geom.coordinates[0][0]
    : null;
  if (!ring || !ring.length) return null;
  let sx = 0, sy = 0;
  for (const [x, y] of ring) { sx += x; sy += y; }
  return [sx / ring.length, sy / ring.length];
}

/** Ray-casting point-in-ring test. */
function pointInRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      inside = !inside;
  }
  return inside;
}

/**
 * Tag each feature in an IVAC FeatureCollection with `properties.barri`
 * ("raval" | "besos") based on which barri outline contains its centroid.
 * Mutates and returns `fc`. Features outside every barri are left untagged.
 *
 * @param {object} fc            IVAC FeatureCollection (mutated in place)
 * @param {object} barriOutlines barri outline FeatureCollection (Raval/Besòs)
 * @param {Object<string,string>} nameToId  barri NOM → tag id
 */
// barri NOM (as it appears in the outline geojson) → short tag id used in the
// per-feature `barri` property and in filters (inBarri / barriOutlineMask).
export const BARRI_NAME_TO_ID = {
  "el Raval": "raval",
  "el Besòs i el Maresme": "besos",
};

export function tagFeaturesByBarri(fc, barriOutlines, nameToId = BARRI_NAME_TO_ID) {
  if (!fc?.features || !barriOutlines?.features) return fc;

  // Pre-compute each barri's exterior ring(s) + bounding box (the cheap gate).
  const barris = [];
  for (const f of barriOutlines.features) {
    const id = nameToId[f.properties?.NOM];
    if (!id) continue;
    const g = f.geometry;
    const rings =
      g.type === "Polygon" ? [g.coordinates[0]]
      : g.type === "MultiPolygon" ? g.coordinates.map((p) => p[0])
      : [];
    if (!rings.length) continue;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const r of rings)
      for (const [x, y] of r) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    barris.push({ id, rings, bbox: [minX, minY, maxX, maxY] });
  }

  for (const feat of fc.features) {
    const pt = representativePoint(feat.geometry);
    if (!pt) continue;
    for (const b of barris) {
      const [minX, minY, maxX, maxY] = b.bbox;
      if (pt[0] < minX || pt[0] > maxX || pt[1] < minY || pt[1] > maxY) continue;
      if (b.rings.some((r) => pointInRing(pt, r))) {
        (feat.properties ??= {}).barri = b.id;
        break;
      }
    }
  }
  return fc;
}

/**
 * Hide the CARTO Positron base map's own text labels (street, place, water and
 * POI names) while keeping every other base layer — roads, water, buildings,
 * boundaries, land — fully intact.
 *
 * IMPORTANT: must run BEFORE the app adds any of its own layers. It hides every
 * `symbol` layer currently on the map, and at that point those are exclusively
 * CARTO's base labels. The app's own symbol layers (`neighborhood-label`, `poi-labels`)
 * are added afterwards, so they are never touched — the barri labels invoked via
 * an annotation's `neighborhoodLabel` keep working exactly as before.
 *
 * In Positron every symbol layer is a text label (each carries a `text-field`),
 * so this removes all base-map names and nothing else.
 *
 * @param {maplibregl.Map} map
 */
export function hideBaseMapLabels(map) {
  for (const layer of map.getStyle().layers) {
    if (layer.type === "symbol") {
      map.setLayoutProperty(layer.id, "visibility", "none");
    }
  }
}

/**
 * Add every source and layer the story needs to an already-loaded map.
 * Call this inside `map.on('load', …)`.
 *
 * @param {maplibregl.Map} map
 * @param {object} data
 * @param {object}  data.ivacData       IVAC polygons FeatureCollection
 * @param {object} [data.barriOutlines] barri outline FeatureCollection (Raval/Besòs)
 * @param {object} [data.densityFC]     joined density FeatureCollection
 * @param {object} [data.rendaFC]       joined income (renda) FeatureCollection
 * @param {object} [data.treesFC]       tree-coverage point FeatureCollection
 * @param {object} [data.refugisFC]     climate-shelter point FeatureCollection
 *
 * Layers created (back to front):
 *   ivac-extrusion       — bright 3-D IVAC polygons (the "highlighted" set)
 *   ivac-extrusion-dim   — faint 3-D IVAC polygons (the rest), hidden
 *   ivac-line            — thin white IVAC polygon outlines
 *   density-extrusion    — 3-D population-density polygons (yellow), hidden
 *   density-line         — thin outlines for the density polygons, hidden
 *   renda-extrusion      — 3-D income polygons (blue), hidden
 *   renda-line           — thin outlines for the income polygons, hidden
 *   tree-circles         — tree coverage points (teal by categoria), hidden
 *   refugi-circles       — climate-shelter points (amber, larger), hidden
 *   neighborhood-label   — floating barri name, hidden until a step shows it
 *   poi-circles/poi-labels — point markers, hidden until a step injects data
 *   barri-outline        — dashed barri boundary, on top, hidden until shown
 *
 * Everything except the IVAC layers starts hidden; LayoutD's flyToAnnotation
 * toggles visibility / filters per scrollytelling step.
 *
 * Why two IVAC extrusion layers? MapLibre can't vary fill-extrusion opacity per
 * polygon, so we keep a bright layer and a faint layer and use setFilter to send
 * each polygon to exactly one of them (see LayoutD's flyToAnnotation).
 */
export function addStoryLayers(map, { ivacData, barriOutlines = null, densityFC = null, rendaFC = null, treesFC = null, refugisFC = null, paisFC = null } = {}) {
  // Strip the base map's text labels first — while only CARTO's layers exist —
  // so the app's own barri/POI symbol layers (added below) are never affected.
  hideBaseMapLabels(map);

  if (ivacData && ivacData.features?.length > 0) {
    // Tag each polygon with its barri ("raval"/"besos") before adding the
    // source, so steps can filter with `["==", ["get", "barri"], "raval"]`.
    if (barriOutlines) tagFeaturesByBarri(ivacData, barriOutlines);
    map.addSource("ivac-polygons", { type: "geojson", data: ivacData });

    // Bright "highlight" layer — full-strength colour + height from the scale.
    map.addLayer({
      id: "ivac-extrusion",
      type: "fill-extrusion",
      source: "ivac-polygons",
      paint: {
        "fill-extrusion-color": ivacColorExpression(),
        "fill-extrusion-height": ivacHeightExpression(),
        "fill-extrusion-base": 0,
        "fill-extrusion-opacity": 0.6,
      },
    });

    // Faint "dim" layer — same colours/heights, very low opacity, starts hidden.
    // LayoutD shows it and gives it the inverse filter of the highlight layer.
    map.addLayer({
      id: "ivac-extrusion-dim",
      type: "fill-extrusion",
      source: "ivac-polygons",
      paint: {
        "fill-extrusion-color": ivacColorExpression(),
        "fill-extrusion-height": ivacHeightExpression(),
        "fill-extrusion-base": 0,
        "fill-extrusion-opacity": 0.08,
      },
      layout: { visibility: "none" },
    });

    // Map renders with `normal` blend over the light Positron base — every layer
    // uses TRUE display colours (matching its legend). The old full-canvas
    // `difference` blend was dropped (per-frame GPU cost + source-colour tax).
    map.getCanvas().style.mixBlendMode = "normal";

    // Thin dark outlines to define polygon edges on the light base.
    map.addLayer({
      id: "ivac-line",
      type: "line",
      source: "ivac-polygons",
      paint: {
        // "line-color": "rgba(0,0,0,0.12)",
        "line-color": "rgba(255,255,255,0.12)",
        "line-width": 0.5,
      },
    });
  }

  // ── Population-density layer (Raval + Besòs sections) ─────────────────────
  // Same 3-D extrusion treatment as IVAC, but coloured/heighted by hab./km².
  // Starts hidden; LayoutD shows it (and hides the IVAC layers) on density steps.
  if (densityFC && densityFC.features?.length > 0) {
    map.addSource("density-sections", { type: "geojson", data: densityFC });
    map.addLayer({
      id: "density-extrusion",
      type: "fill-extrusion",
      source: "density-sections",
      paint: {
        "fill-extrusion-color": densityColorExpression(),
        "fill-extrusion-height": densityHeightExpression(),
        "fill-extrusion-base": 0,
        "fill-extrusion-opacity": 0.7,
      },
      layout: { visibility: "none" },
    });
    map.addLayer({
      id: "density-line",
      type: "line",
      source: "density-sections",
      paint: {
        // "line-color": "rgba(0,0,0,0.15)",
        "line-color": "rgba(255,255,255,0.15)",
        "line-width": 0.5,
      },
      layout: { visibility: "none" },
    });
  }

  // ── Income (renda) layer (whole city) ─────────────────────────────────────
  // Same 3-D extrusion treatment as density, but coloured/heighted by income.
  // Starts hidden; LayoutD shows it (and hides the other layers) on renda steps.
  if (rendaFC && rendaFC.features?.length > 0) {
    map.addSource("renda-sections", { type: "geojson", data: rendaFC });
    map.addLayer({
      id: "renda-extrusion",
      type: "fill-extrusion",
      source: "renda-sections",
      paint: {
        "fill-extrusion-color": rendaColorExpression(),
        "fill-extrusion-height": rendaHeightExpression(),
        "fill-extrusion-base": 0,
        "fill-extrusion-opacity": 0.7,
      },
      layout: { visibility: "none" },
    });
    map.addLayer({
      id: "renda-line",
      type: "line",
      source: "renda-sections",
      paint: {
        // "line-color": "rgba(0,0,0,0.15)",
        "line-color": "rgba(255,255,255,0.15)",
        "line-width": 0.5,
      },
      layout: { visibility: "none" },
    });
  }

  // ── Country-of-birth (país de naixement) categorical choropleth (3-D) ──────
  // A fill-EXTRUSION: each section coloured by its top country of birth and
  // EXTRUDED by that country's share (top_pais_pct_seccio). Hidden until a step
  // shows it; LayoutD masks it to a barri AND switches the canvas to `normal`
  // blend so the palette reads true (see paisLayer.js). A hover tooltip
  // (in +page.svelte) reads `pais` + `pais_pct` + the section id.
  if (paisFC && paisFC.features?.length > 0) {
    map.addSource("pais-sections", { type: "geojson", data: paisFC });
    map.addLayer({
      id: "pais-extrusion",
      type: "fill-extrusion",
      source: "pais-sections",
      paint: {
        "fill-extrusion-color": paisColorExpression(),
        "fill-extrusion-height": paisHeightExpression(),
        "fill-extrusion-base": 0,
        "fill-extrusion-opacity": 0.9,
      },
      layout: { visibility: "none" },
    });
    map.addLayer({
      id: "pais-line",
      type: "line",
      source: "pais-sections",
      paint: {
        "line-color": "rgba(255,255,255,0.28)", // dark hairline footprint — reads on the light base under `normal` blend
        // "line-color": "rgba(0,0,0,0.28)", // dark hairline footprint — reads on the light base under `normal` blend
        "line-width": 0.5,
      },
      layout: { visibility: "none" },
    });
    // Invisible FLAT fill used only for the hover hit-test. queryRenderedFeatures
    // on the 3-D extrusion returns the front/taller block at pitch (parallax),
    // so the tooltip would read the wrong section; querying this flat footprint
    // instead returns the section actually under the cursor on the map plane.
    map.addLayer({
      id: "pais-hit",
      type: "fill",
      source: "pais-sections",
      paint: { "fill-opacity": 0 },
      layout: { visibility: "none" },
    });
  }

  // ── Tree-coverage points ──────────────────────────────────────────────────
  // ~223k circles coloured by categoria_arbrat; small dots that grow with zoom
  // so the city-wide green coverage reads at a glance. Hidden until a step shows
  // it; LayoutD masks it to a barri (rv-style `barri` tag) on the close-up steps.
  if (treesFC && treesFC.features?.length > 0) {
    map.addSource("tree-points", { type: "geojson", data: treesFC });
    map.addLayer({
      id: "tree-circles",
      type: "circle",
      source: "tree-points",
      paint: {
        "circle-color": treeColorExpression(),
        "circle-radius": [
          "interpolate", ["linear"], ["zoom"],
          10, 1.2, 13, 2.4, 15, 4.5, 17, 8,
        ],
        "circle-opacity": 0.85,
      },
      layout: { visibility: "none" },
    });
  }

  // ── Climate-shelter (refugis) points ──────────────────────────────────────
  // Sparse (509) but important — bigger, high-contrast amber dots with a white
  // halo, drawn ON TOP of the tree field. Hidden until a step shows it.
  if (refugisFC && refugisFC.features?.length > 0) {
    map.addSource("refugi-points", { type: "geojson", data: refugisFC });
    map.addLayer({
      id: "refugi-circles",
      type: "circle",
      source: "refugi-points",
      paint: {
        "circle-color": REFUGI_COLOR,
        "circle-radius": [
          "interpolate", ["linear"], ["zoom"],
          10, 5, 13, 8, 15, 12, 17, 16,
        ],
        "circle-opacity": 0.95,
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 2,
      },
      layout: { visibility: "none" },
    });
  }

  // ── Neighbourhood name label ──────────────────────────────────────────────
  // One symbol per barri; LayoutD filters to a single `id` and toggles visibility.
  // Open Sans Bold ships with the CARTO Positron glyphs. White text + a thick
  // dark halo reads as a crisp outlined label on the light base (`normal` blend).
  map.addSource("neighborhood-labels", {
    type: "geojson",
    data: NEIGHBORHOOD_LABELS_GEOJSON,
  });
  map.addLayer({
    id: "neighborhood-label",
    type: "symbol",
    source: "neighborhood-labels",
    layout: {
      "text-field": ["get", "name"],
      "text-font": ["Open Sans Bold"],
      "text-size": 22,
      "text-anchor": "center",
      "text-letter-spacing": 0.06,
      visibility: "none",
    },
    paint: {
      "text-color": "#ffffff",
      "text-halo-color": "rgba(0,0,0,0.9)",
      "text-halo-width": 2,
    },
  });

  // ── POI markers ───────────────────────────────────────────────────────────
  // Empty to start; an annotation's `poiData` (a FeatureCollection with `label`
  // properties) is injected per-step via LayoutD's flyToAnnotation.
  map.addSource("poi-markers", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  });
  map.addLayer({
    id: "poi-circles",
    type: "circle",
    source: "poi-markers",
    paint: {
      "circle-radius": 8,
      "circle-color": "rgba(245, 200, 66, 0.9)",
      "circle-stroke-color": "rgba(255, 255, 255, 0.95)",
      "circle-stroke-width": 2,
    },
    layout: { visibility: "none" },
  });
  map.addLayer({
    id: "poi-labels",
    type: "symbol",
    source: "poi-markers",
    layout: {
      "text-field": ["get", "label"],
      "text-font": ["Noto Sans Regular"],
      "text-size": 12,
      "text-offset": [0, 1.8],
      "text-anchor": "top",
      visibility: "none",
    },
    paint: {
      "text-color": "#ffffff",
      "text-halo-color": "rgba(0,0,0,0.8)",
      "text-halo-width": 1.5,
    },
  });

  // ── Barri outline ─────────────────────────────────────────────────────────
  // Dashed boundary of a single barri, drawn LAST so it sits on top. Dark line
  // reads as a dashed outline on the light Positron base (map uses `normal` blend).
  // LayoutD filters it to one barri (by `NOM`) and toggles visibility per step.
  if (barriOutlines && barriOutlines.features?.length > 0) {
    map.addSource("barri-outlines", { type: "geojson", data: barriOutlines });
    map.addLayer({
      id: "barri-outline",
      type: "line",
      source: "barri-outlines",
      layout: {
        "line-join": "round",
        "line-cap": "round",
        visibility: "none",
      },
      paint: {
        "line-color": "#1a1a1a",
        "line-width": 3,
        "line-dasharray": [2, 1.5],
        "line-opacity": 0.9,
      },
    });
  }
}
