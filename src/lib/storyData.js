// src/lib/storyData.js
// ─────────────────────────────────────────────────────────────────────────────
// EDITORIAL CONTENT for the scrollytelling steps — the text and camera moves the
// reader scrolls through. Kept out of +page.svelte so copy is easy to edit in
// one place without touching markup.
//
// Each annotation object is one scrollama step. The fields:
//   id              unique key
//   label           card heading
//   labelClass      colour class for the heading (mirrors an IVAC bucket)
//   text            card body copy
//   center          [lng, lat] the map flies to
//   zoom/pitch/bearing  camera framing (pitch 0 = flat, 75 = steep 3-D)
//   highlight       which IVAC_BUCKETS indices light up in the legend (0–4)
//   mapFilter       which polygons stay bright (null = all); built with the
//                   ivacAtMost / ivacAtLeast helpers for readability
//   neighborhoodLabel  barri pin id, or an array of ids, to show on the map
//                   e.g. "raval" or ["besos","raval","barceloneta"] (or null)  [barri steps]
//   poiData         FeatureCollection of point markers (or null)   [barri steps]
//   layer           'ivac' (default), 'density', 'renda' or 'pais' — which layer
//                   to show. 'pais' = country-of-birth categorical choropleth
//                   (always barri-masked + zoomed; map drops to `normal` blend
//                   and a hover tooltip reads each section's country + %)
//   barriOutline    barri NOM to draw as a dashed outline (or null), e.g. "el Raval"
//   barriOutlineOpacity  line opacity of the dashed outline (0–1, default 0.9)
//   barriOutlineMask  true → mask the IVAC layer to the polygons inside the
//                     outlined barri (the geographic inference); false → no mask
//   densityAllCity  on a `layer: 'density'` step, true → show ALL 1,068 city
//                   sections; otherwise the density layer is masked to the
//                   step's barriOutline barri
//   rendaAllCity    same as densityAllCity but for a `layer: 'renda'` step:
//                   true → all 1,068 income sections; otherwise masked to barri
//   ── point-layer (Respostes) steps ──
//   layer: 'green'  no 3-D extrusion shown; used by the point-layer section
//   showTrees       true → show the tree-coverage points
//   showRefugis     true → show the climate-shelter (refugis) points
//   treesAllCity    on a showTrees step, true → all city trees; otherwise the
//                   trees are masked to the step's barriOutline barri
//   tooltipsEnabled true → hovering shows a tooltip. On ivac/density/renda/pais
//                   steps it reads the section's value (and, on `pais`, the top
//                   country). On a `green` step with showRefugis, hovering a
//                   refugi dot shows its name, barri and year created.
//   showIds         true → also show the section id in that tooltip. Keep false
//                   for IVAC (no per-section id in its data); true for
//                   density / renda / pais (which carry `codi`).
//   zoomToSpeed     flyTo transition duration in ms (default 900)
// ─────────────────────────────────────────────────────────────────────────────

import { ivacAtMost, ivacAtLeast } from "./ivacScale.js";

// ── First map section: introducing the IVAC index, low → high vulnerability ──
export const D_ANNOTATIONS = [
  {
    id: "a1", // 3-D overview, all polygons visible, full legend introduced
    label: "L'IVAC en perspectiva",
    labelClass: "layout-d__ann-label--all",
    text: "L'IVAC entén la vulnerabilitat com la combinació del grau d’exposició i de sensibilitat al canvi climàtic, tenint també en compte la capacitat d’adaptació de cada zona per esmorteir aquests efectes. Fa una anàlisi per secció censal i crea un índex que va de 0 a 100. No té una precisió a nivell de carrer, s’ha d’entendre com un indicador menys específic, que descriu a nivell d'àrea, com especifica Elena Domene, coordinadora i coautora de l'IVAC.",
    center: [2.18, 41.395],
    zoom: 11.5,
    pitch: 75,
    bearing: -15,
    highlight: [0, 1, 2, 3, 4],
    mapFilter: null, // all polygons bright, dim layer hidden
    tooltipsEnabled: false,

  },
  {
    id: "a2", // three lowest buckets (0–47) highlighted
    label: "IVAC 0–47 — Vulnerabilitat de molt baixa a moderada",
    labelClass: "layout-d__ann-label--bucket-1",
    text: "Dins de la ciutat, destaca amb la mínima vulnerabilitat la zona del parc de la Ciutadella, un espai de verd urbà. Pel que fa a la resta de l’àrea de baixa i moderada vulnerabilitat, una part important es concentra al districte de Sarrià-Sant Gervasi.",
    center: [2.15, 41.4121],
    zoom: 11.7,
    pitch: 8,
    bearing: 0,
    highlight: [0, 1, 2],
    mapFilter: ivacAtMost(47),
  },
  {
    id: "a3", // very high (≥ 61)
    label: "IVAC > 61 — Vulnerabilitat molt alta",
    labelClass: "layout-d__ann-label--bucket-3",
    text: "Les seccions censals amb puntuació superior a 61 són, principalment, àrees d’elevada densitat de població, encara que no totes presenten  les mateixes característiques. Solen tenir un percentatge més elevat d’edificis construïts abans del 1981, quan encara no hi havia marcs normatius amb especificacions tèrmiques, baixa cobertura vegetal, un elevat nombre de població de més de 75 anys que viu sola, rendes baixes, i un alt percentatge de població estrangera, entre d’altres.",
    center: [2.17, 41.3951],
    zoom: 12.3,
    pitch: 48,
    bearing: -10,
    highlight: [4],
    mapFilter: ivacAtLeast(62),
  },
  {
    id: "a4", // the extreme top (≥ 80), not an official IVAC band
    label: "IVAC > 80 — Màxima vulnerabilitat",
    labelClass: "layout-d__ann-label--bucket-4",
    text: "Les seccions censals amb puntuació superior a 80 representen el cim de la injustícia climàtica urbana, en relació a les variables analitzades. Aquest nivell no està present a l’escala oficial de l'IVAC, s’inclou aquí perquè l’escala fins el 61 engloba àrees que, després d’una anàlisi a peu de carrer, mostren realitats molt diferents, difícilment equiparables a un mateix grau de vulnerabilitat. Aquestes àrees amb  puntuació de 80 o més a l'IVAC són les protagonistes de la nostra investigació periodística.",
    center: [2.175, 41.3951],
    zoom: 12.7,
    zoomToSpeed: 2000, // flyTo duration (ms) for this step
    pitch: 75,
    bearing: -14,
    highlight: [4],
    mapFilter: ivacAtLeast(80),
    tooltipsEnabled: true,
    neighborhoodLabel: ["besos","raval","barceloneta", "turo-peira", "sants"]
  },
];

// ── Neighbourhood sections: each is overview (with pin) → close-up ───────────
// `poiData` is null on every step: no individual places are pinned. It accepts
// a FeatureCollection whose features carry a `label` property.

export const RAVAL_ANNOTATIONS = [
  {
    // rv1 — broad view of the city with the IVAC layer, before zooming in.
    id: "rv1",
    label: "",
    labelClass: "layout-d__ann-label--bucket-4",
    text: "Al Raval convergeixen una sèrie de característiques urbanístiques, socioeconòmiques, i de falta de capacitat d'adaptació, que fan que quan pugen les temperatures, el risc sigui especialment elevat per als seus habitants.",
    center: [2.175, 41.377],
    zoom: 12,
    zoomToSpeed: 100, // flyTo duration (ms) for this step
    pitch: 4,
    bearing: 0,
    highlight: [0, 1, 2, 3, 4],
    mapFilter: null,
    layer: "ivac",
    neighborhoodLabel: "raval",
    barriOutline: "el Raval",
    barriOutlineOpacity: 0.7,
    barriOutlineMask: false,
    poiData: null,
    tooltipsEnabled: true
  },
  {
    // rv2 — zoom into El Raval, high-IVAC sections, with the barri outline.
    id: "rv2",
    label: "",
    labelClass: "layout-d__ann-label--bucket-4",
    text: "El barri es converteix així en una trampa de calor.",
    center: [2.172, 41.377],
    zoom: 13.3,
    zoomToSpeed: 2000, // flyTo duration (ms) for this step
    pitch: 45,
    bearing: -20,
    highlight: [3, 4],
    // Isolate El Raval's own IVAC sections (all are ≥48), not every high-IVAC
    // zone city-wide. `barri` is tagged at load by tagFeaturesByBarri().
    mapFilter: null, // geographic mask now via barriOutlineMask below
    layer: "ivac",
    neighborhoodLabel: "raval",
    barriOutline: "el Raval",
    barriOutlineOpacity: 0.0,
    barriOutlineMask: true,
    poiData: null,
    tooltipsEnabled: true
  },
  {
    // rv3 — same view as rv2, no text: a beat to dwell on the IVAC map.
    id: "rv3",
    label: "",
    labelClass: "layout-d__ann-label--bucket-4",
    text: "Una de les principals característiques és la precarietat econòmica. Aquest mapa mostra la renda neta mediana per unitat de consum de cada secció censal de Barcelona. Aquesta variable permet comparar el nivell econòmic de les llars, perquè té en compte tant els ingressos com el nombre de persones que hi viuen. Així, dues famílies amb els mateixos ingressos però amb una mida diferent no es consideren en la mateixa situació econòmica. El contrast entre els barris amb més i menys recursos és clar.",
    center: [2.172, 41.377],
    zoom: 13.1,
    zoomToSpeed: 1600, // flyTo duration (ms) for this step
    pitch: 60,
    bearing: -20,
    highlight: [3, 4],
    mapFilter: null, // geographic mask now via barriOutlineMask below
    layer: "renda",
    neighborhoodLabel: "raval",
    barriOutline: "el Raval",
    barriOutlineOpacity: 0.0,
    barriOutlineMask: false,
    poiData: null,
    rendaAllCity: true, // show ALL 1068 city income sections (skip barri mask)
    poiData: null,
    tooltipsEnabled: true,
    poiData: null
  },
  {
    // rv4 — same camera, but swap IVAC for the population-density layer.
    id: "rv4",
    label: "",
    labelClass: "layout-d__ann-label--bucket-4",
    text: "El Raval és el barri amb la segona renda mediana més baixa de la ciutat (15.050 euros), només per darrere de Ciutat Meridiana (14.350 euros), segons les dades de 2023 de <a href='https://www.ine.es/jaxiT3/Datos.htm?t=30896' target='_blank'>l’Atles de Distribució de Renda de les Llars</a>. Amb menys recursos, adaptar-se a la calor extrema és molt més difícil.",
    center: [2.172, 41.377],
    zoom: 13.9,
    zoomToSpeed: 1400, // flyTo duration (ms) for this step
    pitch: 35,
    bearing: -20,
    highlight: [],
    mapFilter: null,
    layer: "renda",
    neighborhoodLabel: null,
    barriOutline: "el Raval",
    barriOutlineOpacity: 0.0,
    barriOutlineMask: false,
    poiData: null,
    rendaAllCity: false, // show ALL 1068 city income sections (skip barri mask)
    poiData: null,
    tooltipsEnabled: true,
    poiData: null
  },
  {
    // rv5 — country-of-birth (país de naixement) choropleth, masked to El Raval.
    id: "rv5",
    label: "",
    labelClass: "layout-d__ann-label--bucket-4",
    text: "També és el segon barri, per darrere del Gòtic, amb el percentatge més elevat de població nascuda fora d’Espanya. El <a href='https://dades.ajuntament.barcelona.cat/estadistiques-padro/' target='_blank'>67% dels veïns</a> ha nascut a un país estranger, principalment a Filipines, el Pakistan i l'Índia.",
    center: [2.171, 41.379],
    zoom: 13.9,
    zoomToSpeed: 2000, // flyTo duration (ms) for this step
    pitch: 4, // tilted to read the 3-D extrusion heights (share of top country)
    bearing: 0,
    highlight: [],
    mapFilter: null,
    layer: "pais",
    neighborhoodLabel: null,
    barriOutline: "el Raval",
    barriOutlineOpacity: 0.0,
    barriOutlineMask: false,
    tooltipsEnabled: true, // hover → country + %
    showIds: true, // …and the section id (país data has codi; IVAC would be false)
    poiData: null,
  },
  {
    // rv6 — country-of-birth (país de naixement) choropleth, masked to El Raval.
    id: "rv6",
    label: "",
    labelClass: "layout-d__ann-label--bucket-4",
    text: "És per tant aquesta població, majoritària, la que més pateix les temperatures extremes. Molts cops amb unes condicions d’habitatge precari, baix poder adquisitiu i accés limitat als recursos per lluitar contra la calor.",
    center: [2.171, 41.379],
    zoom: 13.8,
    zoomToSpeed: 1200, // flyTo duration (ms) for this step
    pitch: 38, // tilted to read the 3-D extrusion heights (share of top country)
    bearing: 0,
    highlight: [],
    mapFilter: null,
    layer: "pais",
    neighborhoodLabel: null,
    barriOutline: "el Raval",
    barriOutlineOpacity: 0.0,
    barriOutlineMask: false,
    tooltipsEnabled: true, // hover → country + %
    showIds: true, // …and the section id (país data has codi; IVAC would be false)
    poiData: null,
  },

  {
    // rv7 — density view with the closing text of the section.
    id: "rv7",
    label: "",
    labelClass: "layout-d__ann-label--bucket-4",
    text: "A més, el Raval està entre els 15 barris més densament poblats.",
    center: [2.171, 41.382],
    // zoom: 13.4,
    zoom: 13.7,
    zoomToSpeed: 2000, // flyTo duration (ms) for this step
    pitch: 55,
    // pitch: 55,
    // bearing: -20,
    bearing: 0,
    highlight: [],
    mapFilter: null,
    layer: "density",
    neighborhoodLabel: "raval",
    barriOutline: null,
    barriOutlineOpacity: 0.9,
    barriOutlineMask: false,
    densityAllCity: true, 
    poiData: null,
    tooltipsEnabled: false 
  },
  {
    // rv8
    id: "rv8",
    label: "",
    labelClass: "layout-d__ann-label--bucket-4",
    text: "També conté un alt percentatge d’habitatges amb poc potencial de ventilació creuada i sense aïllament tèrmic. Així ho detalla un <a href='https://www.upc.edu/ca/sala-de-premsa/noticies/vulnerabilitat-habitatges-barcelona-calor-extrema' target='_blank'>estudi</a> del grup de recerca en Arquitectura, Energia i Medi Ambient de la UPC. Aquesta combinació redueix molt la capacitat de fer baixar la temperatura i potencia la sensació asfixiant.",
    center: [2.172, 41.390],
    // zoom: 13.4,
    zoom: 13,
    zoomToSpeed: 3000, 
    pitch: 65,
    bearing: -20,
    highlight: [],
    mapFilter: null,
    layer: "density",
    neighborhoodLabel: "raval",
    barriOutline: null,
    barriOutlineOpacity: 0.9,
    barriOutlineMask: false,
    densityAllCity: true,
    poiData: null,
    tooltipsEnabled: false 
  },
  {
    // rv9
    id: "rv9",
    label: "",
    labelClass: "layout-d__ann-label--bucket-4",
    text: "La situació es complica més encara perquè, segons les <a href='https://aspb.shinyapps.io/temob/' target='_blank'>dades</a> de l’Agencia de Salud Pública de Barcelona (ASPB), amb un 0,11 a l'índex de vegetació, la seva quantitat de verd és limitada en comparació amb altres parts de la capital.",
    center: [2.172, 41.390],
    zoom: 13,
    // zoom: 13.4,
    zoomToSpeed: 3000, 
    pitch: 65,
    bearing: -20,
    highlight: [],
    mapFilter: null,
    layer: "density",
    neighborhoodLabel: "raval",
    barriOutline: null,
    barriOutlineOpacity: 0.9,
    barriOutlineMask: false,
    densityAllCity: true, 
    poiData: null,
    tooltipsEnabled: false 
  }
];


export const BESOS_ANNOTATIONS = [
    {
      // bs1 — broad view of the city with the IVAC layer, before zooming in.
      id: "bs1",
      label: "",
      labelClass: "layout-d__ann-label--bucket-4",
      text: "El barri del Besòs i el Maresme registra algunes de les puntuacions més altes de l’IVAC a Barcelona, amb secciones que arriben a valors entre 75 i 82.",
      center: [2.214, 41.417],
      zoom: 12,
      zoomToSpeed: 100, // flyTo duration (ms) for this step
      pitch: 4,
      bearing: -10,
      highlight: [0, 1, 2, 3, 4],
      mapFilter: null,
      layer: "ivac",
      neighborhoodLabel: "besos",
      barriOutline: "el Besòs i el Maresme",
      barriOutlineOpacity: 0.7,
      barriOutlineMask: false,
      poiData: null,
      tooltipsEnabled: true
    },
    {
      // bs2 — zoom into El Besòs, its own IVAC sections, with the barri outline.
      id: "bs2",
      label: "",
      labelClass: "layout-d__ann-label--bucket-4",
      text: "",
      // center: [2.214, 41.417],
      center: [2.218, 41.415],
      zoom: 13.3,
      zoomToSpeed: 2000, // flyTo duration (ms) for this step
      pitch: 24,
      bearing: -20,
      highlight: [3, 4],
      mapFilter: null, // geographic mask now via barriOutlineMask below
      layer: "ivac",
      neighborhoodLabel: "besos",
      barriOutline: "el Besòs i el Maresme",
      barriOutlineOpacity: 0.0,
      barriOutlineMask: true,
      poiData: null,
      tooltipsEnabled: true 
    },
    // {
    //   // bs3 — same view as bs2, no text: a beat to dwell on the IVAC map.
    //   id: "bs3",
    //   label: "",
    //   labelClass: "layout-d__ann-label--bucket-4",
    //   text: "",
    //   // center: [2.214, 41.417],
    //   center: [2.218, 41.415],
    //   zoom: 13.5,
    //   zoomToSpeed: 1600, // flyTo duration (ms) for this step
    //   pitch: 24,
    //   bearing: -20,
    //   highlight: [3, 4],
    //   mapFilter: null, // geographic mask now via barriOutlineMask below
    //   layer: "ivac",
    //   neighborhoodLabel: null,
    //   barriOutline: "el Besòs i el Maresme",
    //   barriOutlineOpacity: 0.0,
    //   barriOutlineMask: true,
    //   poiData: null,
    //   tooltipsEnabled: true 
    // },
    {
      // bs3 — renda pull back to the whole city.
      id: "bs3",
      label: "",
      labelClass: "layout-d__ann-label--bucket-4",
      text: "La renda mediana <a href='https://www.ine.es/jaxiT3/Datos.htm?t=30896' target='_blank'>se situa</a> entre les més baixes de la ciutat. Una llar en aquest barri ingressa de mediana 15.050 euros.",
      // center: [2.214, 41.417],
      center: [2.218, 41.415],
      zoom: 13.2,
      zoomToSpeed: 2800, // flyTo duration (ms) for this step
      pitch: 45,
      bearing: -15,
      highlight: [],
      mapFilter: null,
      layer: "renda",
      neighborhoodLabel: "besos",
      barriOutline: null,
      barriOutlineOpacity: 0.9,
      barriOutlineMask: false,
      rendaAllCity: true, // show ALL 1068 city income sections (skip barri mask)
      poiData: null,
      tooltipsEnabled: true
    },
    {
      // bs4 — filter the income layer to El Besòs i el Maresme, with the outline.
      id: "bs4",
      label: "",
      labelClass: "layout-d__ann-label--bucket-4",
      text: "Empata amb el Raval amb la segona renda més baixa de Barcelona, només per darrere de Ciutat Meridiana.",
      // center: [2.214, 41.417],
      center: [2.218, 41.415],
      zoom: 13.7,
      zoomToSpeed: 2600, // flyTo duration (ms) for this step
      pitch: 35,
      bearing: -20,
      highlight: [],
      mapFilter: null,
      layer: "renda",
      neighborhoodLabel: null,
      barriOutline: "el Besòs i el Maresme",
      barriOutlineOpacity: 0.0,
      barriOutlineMask: false,
      rendaAllCity: false, // mask the income layer to El Besòs i el Maresme
      poiData: null,
      tooltipsEnabled: true
    },
    {
      // bs5 — filter the income layer to El Besòs i el Maresme, with the outline.
      id: "bs5",
      label: "",
      labelClass: "layout-d__ann-label--bucket-4",
      text: "",
      // center: [2.214, 41.417],
      center: [2.218, 41.415],
      zoom: 13.7,
      zoomToSpeed: 2600, // flyTo duration (ms) for this step
      pitch: 35,
      bearing: -20,
      highlight: [],
      mapFilter: null,
      layer: "renda",
      neighborhoodLabel: null,
      barriOutline: "el Besòs i el Maresme",
      barriOutlineOpacity: 0.0,
      barriOutlineMask: false,
      rendaAllCity: false, // mask the income layer to El Besòs i el Maresme
      poiData: null,
      tooltipsEnabled: true
    },
    {
      // bs6 — same camera, but swap IVAC for the population-density layer.
      id: "bs6",
      label: "",
      labelClass: "layout-d__ann-label--bucket-4",
      text: "En termes de densitat de població, en aquest barri els grans blocs d'habitatge concentren centenars de persones en poques illes.",
      center: [2.218, 41.415],
      zoom: 13.8,
      zoomToSpeed: 900, // flyTo duration (ms) for this step
      pitch: 24,
      bearing: -20,
      highlight: [],
      mapFilter: null,
      layer: "density",
      neighborhoodLabel: null,
      barriOutline: "el Besòs i el Maresme",
      barriOutlineOpacity: 0.0,
      barriOutlineMask: false,
      poiData: null,
      tooltipsEnabled: true
    },
    {
      // bs7 — density view with the closing text of the section.
      id: "bs7",
      label: "",
      labelClass: "layout-d__ann-label--bucket-4",
      text: "Tot i això, no és dels més densos de la ciutat, es troba en 16a posició, però si que supera la mitjana de Barcelona.",
      // center: [2.214, 41.417],
      center: [2.205, 41.415],
      zoom: 12.8,
      zoomToSpeed: 1600, // flyTo duration (ms) for this step
      pitch: 44,
      bearing: -20,
      highlight: [],
      mapFilter: null,
      layer: "density",
      neighborhoodLabel: null,
      barriOutline: "el Besòs i el Maresme",
      barriOutlineOpacity: 0.0,
      barriOutlineMask: false,
      densityAllCity: true, // show ALL 1068 city density sections (skip barri mask)
      poiData: null,
      tooltipsEnabled: true
    },
    {
      // bs8 — country-of-birth (país de naixement) choropleth, masked to El Besòs.
      id: "bs8",
      label: "",
      labelClass: "layout-d__ann-label--bucket-4",
      text: "Un de cada dos habitants ha nascut fora d’Espanya. És el cinquè barri amb un percentatge més elevat de persones nascudes a l’estranger. El país de naixement més comú és Pakistan, seguit de països llatinoamericans com Argentina, Perú i Colòmbia.",
      // center: [2.218, 41.414],
      center: [2.218, 41.415],
      zoom: 13.7,
      zoomToSpeed: 2000, // flyTo duration (ms) for this step
      pitch: 6, // tilted to read the 3-D extrusion heights (share of top country)
      bearing: 0,
      highlight: [],
      mapFilter: null,
      layer: "pais",
      neighborhoodLabel: null,
      barriOutline: "el Besòs i el Maresme",
      barriOutlineOpacity: 0.0 ,
      barriOutlineMask: false,
      tooltipsEnabled: true, // hover → country + %
      showIds: true, 
      poiData: null,
  },
  {
    // bs9 — country-of-birth (país de naixement) choropleth, masked to El Besòs.
    id: "bs9",
    label: "",
    labelClass: "layout-d__ann-label--bucket-4",
    text: "Però el 33% ha nascut a la ciutat. Són els descendents de l’onada migratòria espanyola de mitjan segle passat, els que van aixecar el barri.",
    // center: [2.218, 41.414],
    center: [2.219, 41.412],
    zoom: 13.8,
    zoomToSpeed: 2000, // flyTo duration (ms) for this step
    pitch: 45, // tilted to read the 3-D extrusion heights (share of top country)
    bearing: 0,
    highlight: [],
    mapFilter: null,
    layer: "pais",
    neighborhoodLabel: null,
    barriOutline: "el Besòs i el Maresme",
    barriOutlineOpacity: 0.0 ,
    barriOutlineMask: false,
    tooltipsEnabled: true, // hover → country + %
    showIds: true, 
    poiData: null,
  },
];


export const RESPOSTES_ANNOTATIONS = [
  {
    // rsp1 — city overview with ONLY the climate-shelter (refugis) dots.
    id: "rsp1",
    label: "",
    labelClass: "layout-d__ann-label--bucket-4",
    text: "Blanca Arellano Ramos, arquitecta experta en urbanisme i sostenibilitat, és coautora d'un <a href='https://www.sciencedirect.com/science/article/pii/S2667091725000779' target='_blank'>estudi</a> de 2023 sobre l'efectivitat d'aquesta xarxa de refugis. Les conclusions mostren que l'accessibilitat a Barcelona, en concret per a la població de més de 65 anys, cau al 15% de nit, quan molts dels llocs tanquen, i, pel mateix motiu, també és més limitada en mesos de vacances escolars i d'altes temperatures, com l’agost. La seva investigació destaca, a més, que “l'accés no és universal, ja que certs grups —com els migrants indocumentats— podrien quedar exclosos de l'ús complet de les instal·lacions”.",
    center: [2.15, 41.42],
    zoom: 11.4,
    zoomToSpeed: 1200, // flyTo duration (ms) for this step
    pitch: 0,
    bearing: 0,
    highlight: [],
    mapFilter: null,
    layer: "green", // no extrusion — point layers only
    neighborhoodLabel: null,
    barriOutline: null,
    barriOutlineOpacity: 0.9,
    barriOutlineMask: false,
    showRefugis: true,
    showTrees: false,
    poiData: null,
    tooltipsEnabled: true
  },
  {
    // rsp2 — same city view, now adding the whole-city tree coverage.
    id: "rsp2",
    label: "",
    labelClass: "layout-d__ann-label--bucket-4",
    text: "L'experta en urbanisme i sostenibilitat conclou que, encara que Barcelona és pionera en aquesta mena d'iniciatives, “cal buscar que siguin de qualitat, no qualsevol cosa pot ser un refugi”.",
    center: [2.172, 41.377],
    zoom: 13,
    zoomToSpeed: 1000, // flyTo duration (ms) for this step
    pitch: 0,
    bearing: 0,
    highlight: [],
    mapFilter: null,
    layer: "green",
    neighborhoodLabel: null,
    barriOutline: "el Raval",
    barriOutlineOpacity: 0.9,
    barriOutlineMask: false,
    showRefugis: true,
    showTrees: false,
    treesAllCity: false, // all city trees
    tooltipsEnabled: true, // refugi dots → name / barri / year
    poiData: null,
  },
  {
    // rsp3 — zoom into El Raval; trees masked to the barri, with its outline.
    id: "rsp3",
    label: "",
    labelClass: "layout-d__ann-label--bucket-4",
    text: "Arellano Ramos afegeix que el verd és un dels factors clau, “el disseny urbà hauria d'estar enfocat a la renaturalització de la ciutat”. Però això requereix recursos hídrics significatius i un espai adequat perquè els arbres creixin.",
    center: [2.171, 41.380],
    zoom: 14,
    zoomToSpeed: 1200, // flyTo duration (ms) for this step
    pitch: 0,
    bearing: 0,
    highlight: [],
    mapFilter: null,
    layer: "green",
    neighborhoodLabel: null,
    barriOutline: "el Raval",
    barriOutlineOpacity: 0.9,
    barriOutlineMask: false,
    showRefugis: true,
    showTrees: true,
    treesAllCity: false, // mask trees to El Raval
    tooltipsEnabled: true, // refugi dots → name / barri / year
    poiData: null,
  },
  {
    // rsp4 — zoom into El Besòs i el Maresme; trees masked to the barri.
    id: "rsp4",
    label: "",
    labelClass: "layout-d__ann-label--bucket-4",
    text: "Al Raval, l'arbrat és escàs: carrers estrets i places amb molt d’asfalt. La poca ombra fa que la calor es concentri encara més en un dels barris més vulnerables.",
    center: [2.169, 41.380],
    zoom: 14.56,
    zoomToSpeed: 1200, // flyTo duration (ms) for this step
    pitch: 0,
    bearing: 0,
    highlight: [],
    mapFilter: null,
    layer: "green",
    neighborhoodLabel: null,
    barriOutline: "el Raval",
    barriOutlineOpacity: 0.9,
    barriOutlineMask: false,
    showRefugis: true,
    showTrees: true,
    treesAllCity: false, // mask trees to El Besòs i el Maresme
    tooltipsEnabled: true, // refugi dots → name / barri / year
    poiData: null,
  },
    {
    // rsp5 — zoom into El Besòs i el Maresme; trees masked to the barri.
    id: "rsp5",
    label: "",
    labelClass: "layout-d__ann-label--bucket-4",
    text: "La diferència entre la cobertura verda del Raval i la del Besòs i el Maresme és clara.  Els blocs amb places al mig i carrers amples deixen més espai per a l'arbrat i perquè el vent pugui córrer, però són el tipus d’habitatges i la baixa capacitat econòmica del veïnat els principals problemes davant d'una exposició a la calor que és, també aquí, de les més altes de la ciutat.",
    center: [2.214, 41.413],
    zoom: 14.25,
    zoomToSpeed: 1200, // flyTo duration (ms) for this step
    pitch: 0,
    bearing: 0,
    highlight: [],
    mapFilter: null,
    layer: "green",
    neighborhoodLabel: null,
    barriOutline: "el Besòs i el Maresme",
    barriOutlineOpacity: 0.9,
    barriOutlineMask: false,
    showRefugis: true,
    showTrees: true,
    treesAllCity: false, // mask trees to El Besòs i el Maresme
    tooltipsEnabled: true, // refugi dots → name / barri / year
    poiData: null,
  }
];

// ── Sticky temperature chart: 6 steps, one per phase of SummerTempChart ──────
// The chart reads only the step INDEX, so these just need to be 6 entries. Add
// `text` / `subtext` here if you want a caption card under the chart.
// Scroll steps for the temperature chart. The copy for each step lives in
// SummerTempChart's own TEXTS array (title / annotation / note / source);
// these entries only drive the scrollama step count, so one blank object per
// chart step is all that is needed.
//   0-1 July means (1780→ / 1970→)   2 July maxima 2020-2026
//   3-5 every night of 2025           6 every night of 2026 (to 29 July)
export const SUMMER_STEPS = [
  { text: "", subtext: "" },
  { text: "", subtext: "" },
  { text: "", subtext: "" },
  { text: "", subtext: "" },
  { text: "", subtext: "" },
  { text: "", subtext: "" },
  { text: "", subtext: "" },
];


