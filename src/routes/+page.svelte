<script>
  import { onMount, onDestroy } from "svelte";
  import { fade } from "svelte/transition";
  import { get } from "svelte/store";
  import {
    mapInstance,
    mapReady,
    mapVisible,
    tooltipLayer,
    tooltipShowIds,
  } from "$lib/mapStore.js";

  // ── Map: scale, infrastructure, and the scrollytelling content ──────────────
  import { IVAC_BUCKETS, IVAC_VARIABLES } from "$lib/ivacScale.js";
  import {
    BCN_STYLE,
    INITIAL_VIEW,
    loadIvacData,
    loadBarriOutlines,
    addStoryLayers,
    tagFeaturesByBarri,
  } from "$lib/ivacMap.js";
  import {
    buildDensityFeatureCollection,
    DENSITY_LEGEND,
  } from "$lib/densityLayer.js";
  import {
    buildRendaFeatureCollection,
    parseRendaCsv,
    RENDA_LEGEND,
  } from "$lib/rendaLayer.js";
  import {
    loadRefugisFeatureCollection,
    loadTreesFeatureCollection,
    TREE_LEGEND,
    REFUGI_COLOR,
  } from "$lib/pointLayers.js";
  import {
    buildPaisFeatureCollectionFromGeojson,
    paisLegendForBarri,
  } from "$lib/paisLayer.js";
  import {
    D_ANNOTATIONS,
    RAVAL_ANNOTATIONS,
    BESOS_ANNOTATIONS,
    RESPOSTES_ANNOTATIONS,
    SUMMER_STEPS,
  } from "$lib/storyData.js";
  import LegendSource from "$lib/LegendSource.svelte";

  // ── Layout components ───────────────────────────────────────────────────────
  import LayoutHeroMagazine from "$lib/layouts/LayoutHeroMagazine.svelte";
  import LayoutHeroFull from "$lib/layouts/LayoutHeroFull.svelte";
  import LayoutScatter from "$lib/layouts/LayoutScatter.svelte";
  import ScatterItem from "$lib/layouts/ScatterItem.svelte";
  import ConceptItem from "$lib/media/ConceptItem.svelte";
  import LayoutD from "$lib/layouts/LayoutD.svelte";
  import LayoutF from "$lib/layouts/LayoutF.svelte";
  import LayoutStickyChart from "$lib/layouts/LayoutStickyChart.svelte";
  import ArticleFooter from "$lib/layouts/ArticleFooter.svelte";

  // ── Media + animation primitives ────────────────────────────────────────────
  import MediaLoop from "$lib/media/MediaLoop.svelte";
  import MediaPhoto from "$lib/media/MediaPhoto.svelte";
  import MediaVideo from "$lib/media/MediaVideo.svelte";
  import MediaAudio from "$lib/media/MediaAudio.svelte";
  import AnimQuote from "$lib/anim/AnimQuote.svelte";
  import AnimTitle from "$lib/anim/AnimTitle.svelte";
  import ScrollReveal from "$lib/anim/ScrollReveal.svelte";
  import ParallaxDecor from "$lib/anim/ParallaxDecor.svelte";

  // ── Charts ──────────────────────────────────────────────────────────────────
  import SummerTempChart from "$lib/charts/SummerTempChart.svelte";

  // ────────────────────────────────────────────────────────────────────────────
  // MAP SETUP
  // One shared MapLibre map lives behind the whole article. It is created once
  // here; the layout components (LayoutD) fly its camera and recolour its layers
  // as the reader scrolls. See $lib/ivacMap.js for the layer definitions.
  // ────────────────────────────────────────────────────────────────────────────
  let mapContainer; // the <div> the map renders into

  // Fade the fixed map backdrop in/out — layout components toggle $mapVisible.
  $: mapBackdropOpacity = $mapVisible ? 1 : 0;

  // 0..1 weighted progress of the up-front map-data load (drives the hero loader).
  let mapLoadProgress = 0;
  // Safety net: dismiss the loader if the map's `load` event is unusually slow,
  // so the indicator can never stick. Harmless visually — the backdrop stays
  // hidden until a map section scrolls into view (see revealMapWhileVisible).
  let loaderTimedOut = false;

  // ── País-de-naixement: per-barri legends ───────────────────────────────────
  let ravalPaisLegend = [];
  let besosPaisLegend = [];

  // ── Legend data sources ────────────────────────────────────────────────────
  // One credit per colour legend, rendered as a "Font: <link>" line at the bottom
  // of the legend by <LegendSource> (see the legend blocks below). Edit here only.
  const LEGEND_SOURCES = {
    ivac: {
      label: "Àrea Metropolitana de Barcelona (2022)",
      url: "https://ide.amb.cat/Visor/?title=%C3%8Dndex+de+vulnerabilitat+al+canvi+clim%C3%A0tic+%28IVAC%29&resource=ags%3Ahttps%3A%2F%2Fide.amb.cat%2Fservei%2Fcatalunya%2Findex_vulnerabilitat_canvi_climatic%2Frest&locale=ca",
      note: "",
    },
    densitat: {
      label: "Diputació de Barcelona (2020)",
      url: "https://sitmun.diba.cat/sitmun2/visor.jsp?app=1&ter=49",
      note: "",
    },
    renda: {
      label: "INE (2023)",
      url: "https://www.ine.es/jaxiT3/Tabla.htm?t=30896&L=0",
      note: "",
    },
    pais: {
      label: "Ajuntament de Barcelona (2026).",
      url: "https://dades.ajuntament.barcelona.cat/estadistiques-padro/",
      note: "*Les dades corresponen al rànquing del país de naixement més freqüent per secció censal (excloent Espanya com a categoria principal, segons la definició de la font). No obstant això, una secció censal presenta “Espanya” com a país de naixement principal.",
    },
    refugi: {
      label: "Ajuntament de Barcelona (2026)",
      url: "https://opendata-ajuntament.barcelona.cat/data/ca/dataset/xarxa-refugis-climatics",
      note: "",
    },
    arbrat: {
      label: "Ajuntament de Barcelona (2026)",
      url: "https://opendata-ajuntament.barcelona.cat/data/es/dataset/arbrat-zona",
      note: "La categoria indica la mida de l'arbre pel perímetre del tronc (de 1a magnitud, ≤40 cm, a exemplar, >110 cm). Els arbres més grans fan més capçada i més ombra, i rebaixen la sensació de calor. Aquestes dades inclouen arbrat <a href='https://opendata-ajuntament.barcelona.cat/data/ca/dataset/arbrat-viari' target='_blank'>viari</a>, <a href='https://opendata-ajuntament.barcelona.cat/data/ca/dataset/arbrat-zona' target='_blank'>de zona</a> i <a href='https://opendata-ajuntament.barcelona.cat/data/ca/dataset/arbrat-parcs' target='_blank'>de parcs</a>.",
    },
  };

  // ── Hover tooltip (opt-in per step via ann.tooltipsEnabled) ────────────────
  // One tooltip serving every thematic layer. For the active $tooltipLayer it
  // queries that layer's map layer(s) and formats { title, sub, id }:
  //   value as the title, the section id below, and (país only) the top country.
  let tip = {
    visible: false,
    title: "",
    sub: "",
    id: null,
    meta: null,
    x: 0,
    y: 0,
  };

  const num = (v) => Number(String(v).replace(",", "."));
  // "Barri de {barri}" with the Catalan contraction: de + el → del, de + els →
  // dels (la / les / l' / no-article keep "de"). e.g. "el Coll" → "Barri del Coll".
  const barriDe = (h) =>
    /^els\s/i.test(h)
      ? `Barri dels ${h.slice(4)}`
      : /^el\s/i.test(h)
        ? `Barri del ${h.slice(3)}`
        : `Barri de ${h}`;
  const TOOLTIP_CONFIG = {
    ivac: {
      layers: ["ivac-extrusion", "ivac-extrusion-dim"],
      format: (p) => ({
        title: `IVAC ${Math.round(num(p.IVAC1))}`,
        sub: "",
        id: p.codi ?? null,
      }),
    },
    density: {
      layers: ["density-extrusion"],
      format: (p) => ({
        title: `${Math.round(num(p.density)).toLocaleString("es-ES")} hab/km²`,
        sub: "",
        id: p.codi ?? null,
      }),
    },
    renda: {
      layers: ["renda-extrusion"],
      format: (p) => ({
        // `renda` arrives in euros/year from parseRendaCsv (see UNITS in
        // rendaLayer.js). toLocaleString("es-ES") writes the thousands in
        // full — "16.450" — so it can never be read as sixteen euros.
        title: `${Math.round(num(p.renda)).toLocaleString("es-ES")} €/unitat de consum`,
        sub: "",
        id: p.codi ?? null,
      }),
    },
    pais: {
      // query the flat `pais-hit` footprint, not the 3-D extrusion, so the
      // tooltip reads the section actually under the cursor (no parallax).
      layers: ["pais-hit"],
      format: (p) => ({
        title: p.pais,
        sub: `${p.pais_pct}% de la població`,
        id: p.codi ?? null,
      }),
    },
    refugi: {
      // point layer — one dot per climate shelter. Shows name + barri + the year
      // it was created (`created` is an ISO date string, so the first 4 chars
      // are the year). Uses `meta` for the third line (no section id here).
      layers: ["refugi-circles"],
      format: (p) => {
        const year = p.created ? String(p.created).slice(0, 4) : null;
        return {
          title: p.name ?? "Refugi climàtic",
          sub: p.neighborhood ? `Barri de ${p.neighborhood}` : "",
          meta: year ? `Creat el ${year}` : null,
        };
      },
    },
  };

  // Hide the tooltip as soon as we leave a tooltip-enabled step.
  $: if (!$tooltipLayer && tip.visible) tip = { ...tip, visible: false };

  // The map canvas is pointer-events:none, so we hit-test from a window
  // pointermove via queryRenderedFeatures (only while a tooltip layer is active).
  function setupHoverTooltip(map) {
    let lastX = 0,
      lastY = 0,
      seen = false; // last known cursor position (for scroll re-checks)

    // Hit-test at a viewport point and update `tip`. Shared by pointermove and
    // scroll so both paths stay in perfect sync.
    const evaluate = (clientX, clientY) => {
      // The map is a FIXED backdrop behind every section — so a raw
      // queryRenderedFeatures reports polygons even when they're covered by an
      // opaque content section. Only hit-test when the cursor is actually over a
      // map section (`.layout-d`, where the backdrop is the visible content);
      // anywhere else (white/image backgrounds) the tooltip must stay off, even
      // if a previous step left `tooltipLayer` set. The tooltip is
      // pointer-events:none, so it never blocks this test.
      const overMap = document
        .elementFromPoint(clientX, clientY)
        ?.closest(".layout-d");
      const cfg = overMap ? TOOLTIP_CONFIG[get(tooltipLayer)] : null;
      const layers = cfg?.layers.filter((id) => map.getLayer(id)) ?? [];
      if (!layers.length) {
        if (tip.visible) tip = { ...tip, visible: false };
        return;
      }
      const feats = map.queryRenderedFeatures([clientX, clientY], { layers });
      if (feats.length) {
        const { title, sub, id, meta } = cfg.format(feats[0].properties);
        tip = {
          visible: true,
          title,
          sub: sub || "",
          id: get(tooltipShowIds) ? (id ?? null) : null, // gated by the step's showIds
          meta: meta ?? null, // free third line (e.g. refugi "Creat el …")
          x: clientX,
          y: clientY,
        };
      } else if (tip.visible) {
        tip = { ...tip, visible: false };
      }
    };

    const onMove = (e) => {
      lastX = e.clientX;
      lastY = e.clientY;
      seen = true;
      evaluate(e.clientX, e.clientY);
    };

    // A scroll moves the sections under a stationary cursor but fires no
    // pointermove, so a tooltip could linger "out of place" over whatever
    // scrolled beneath it. Re-run the same hit-test at the last cursor position
    // whenever a tooltip is showing: it hides once that point leaves .layout-d
    // and stays accurate while still over the map.
    const onScroll = () => {
      if (seen && tip.visible) evaluate(lastX, lastY);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    map.on("remove", () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("scroll", onScroll);
    });
  }

  onMount(async () => {
    // Load every dataset the map needs in parallel. Each task carries an
    // approximate weight (≈ MB) so the loader bar tracks real download time
    // rather than task count (IVAC + trees dominate). The census polygons are
    // fetched ONCE here and reused to build both the density and renda layers,
    // so that file is parsed a single time.
    const tasks = [
      { p: loadIvacData(), w: 5 },
      { p: loadBarriOutlines(), w: 0.05 },
      {
        p: fetch("./bcn_seccions_censals-trimmed.json").then((r) => r.json()),
        w: 2.6,
      },
      {
        p: fetch("./bcn_diba_densitat_seccio_censal.json").then((r) =>
          r.json(),
        ),
        w: 0.12,
      },
      {
        p: fetch("./bcn_ine_renda_seccio_censal.csv").then((r) => r.text()),
        w: 0.02,
      },
      {
        // País geometry + top country in ONE 2026 file
        // 2026 padró renumbered 270 sections (districts 10/03/08/09), so 2026 país codes
        // must NOT be joined to the pre-2026 census (bcn_seccions_censals-trimmed.json)
        // — that mis-placed the Besòs polygons. See paisLayer.js. Density/renda
        // predate the renumber and correctly keep the census join.
        // Raval+Besòs subset (34 sections, ~0.1 MB) from mapTrimmer.ipynb — país
        // is only ever a barri close-up; use the full geojson for a city view.
        p: fetch("./bcn_seccions_top_pais_raval_besos.geojson").then((r) =>
          r.json(),
        ),
        w: 0.1,
      },
      { p: loadTreesFeatureCollection(), w: 0.3 },
      { p: loadRefugisFeatureCollection(), w: 0.13 },
    ];
    const totalW = tasks.reduce((s, t) => s + t.w, 0);
    let doneW = 0;
    tasks.forEach((t) =>
      t.p.then(() => {
        doneW += t.w;
        mapLoadProgress = doneW / totalW;
      }),
    );

    const [
      ivacData,
      barriOutlines,
      census,
      densityRaw,
      rendaText,
      paisGeojson,
      treesFC,
      refugisFC,
    ] = await Promise.all(tasks.map((t) => t.p));

    // Data is in; give the map a generous window to fire `load`, then dismiss
    // the loader regardless so it can never get stuck.
    setTimeout(() => {
      loaderTimedOut = true;
    }, 10000);

    // Build the density, renda + país layers from the single shared census load.
    const densityFC = buildDensityFeatureCollection(census, densityRaw);
    const rendaFC = buildRendaFeatureCollection(
      census,
      parseRendaCsv(rendaText),
    );
    const paisFC = buildPaisFeatureCollectionFromGeojson(paisGeojson);
    // Tag "raval"/"besos" by containment in the barri OUTLINE (not codi_barri),
    // so the país mosaic fills the drawn boundary exactly — see paisLayer.js.
    tagFeaturesByBarri(paisFC, barriOutlines);
    ravalPaisLegend = paisLegendForBarri(paisFC, "raval");
    besosPaisLegend = paisLegendForBarri(paisFC, "besos");

    // maplibre-gl is imported dynamically so it never runs during SSR.
    const maplibregl =
      (await import("maplibre-gl")).default ?? (await import("maplibre-gl"));

    const map = new maplibregl.Map({
      container: mapContainer,
      style: BCN_STYLE,
      ...INITIAL_VIEW,
      antialias: true,
      attributionControl: false,
    });

    map.on("load", () => {
      addStoryLayers(map, {
        ivacData,
        barriOutlines,
        densityFC,
        rendaFC,
        treesFC,
        refugisFC,
        paisFC,
      }); // see ivacMap.js
      setupHoverTooltip(map); // shared hover tooltip (opt-in per step)
      mapInstance.set(map); // share the map with the layout components
      mapReady.set(true);
    });
  });

  onDestroy(() => {
    const m = get(mapInstance);
    if (m) {
      m.remove();
      mapInstance.set(null);
    }
  });
</script>

<svelte:head>
  <title>La Barcelona que bull: històries de lluita contra la calor</title>
</svelte:head>

<!-- ══════════════════════════════════════════════════════════
     FIXED MAP BACKDROP (shared across D + E layouts)
══════════════════════════════════════════════════════════ -->
<div class="map-backdrop" style:opacity={mapBackdropOpacity} aria-hidden="true">
  <div bind:this={mapContainer} class="map-container"></div>
</div>

<!-- Map-data loading indicator (hero top-left). Tracks the weighted up-front
     load and fades out once the map is ready. Caps at 96% until mapReady so it
     doesn't read "done" while the style + 223k-point layers finish. -->
{#if !$mapReady && !loaderTimedOut}
  <div class="map-loader" transition:fade={{ duration: 400 }}>
    <div class="map-loader__track">
      <div
        class="map-loader__bar"
        style:width="{Math.min(96, Math.round(mapLoadProgress * 100))}%"
      ></div>
    </div>
    <span class="map-loader__text">Carregant el mapa…</span>
  </div>
{/if}

<!-- Shared map hover tooltip (shown only on tooltip-enabled steps) -->
{#if tip.visible}
  <div
    class="map-tooltip"
    style:left="{tip.x}px"
    style:top="{tip.y}px"
    aria-hidden="true"
  >
    <strong class="map-tooltip__title">{tip.title}</strong>
    {#if tip.sub}<span class="map-tooltip__sub">{tip.sub}</span>{/if}
    {#if tip.id}<span class="map-tooltip__id">Secció {tip.id}</span>{/if}
    {#if tip.meta}<span class="map-tooltip__meta">{tip.meta}</span>{/if}
  </div>
{/if}

<!-- ══════════════════════════════════════════════════════════
     ARTICLE
══════════════════════════════════════════════════════════ -->
<article>
  <!-- ── MAIN HERO: magazine layout ──────────────────────────────────── -->
  <LayoutHeroMagazine
    bg="var(--bg-light, #F8F8F8)"
    minHeight="100svh"
    bgImage="/media/grafics/grafics_portada_03.webp"
    bgOpacity={0.55}
    decorSrc="/media/grafics/grafics_portada_02.webp"
    decorWidth="38rem"
    decorLeft="24%"
    decorBottom="-8%"
    rateDecor={1000}
  >

    <svelte:fragment slot="headline">
      <AnimTitle
        text="La Barcelona que bull: històries de lluita contra la calor"
        tag="h1"
        variant="stagger"
        staggerMs={55}
        duration={800}
        delay={0}
      />
    </svelte:fragment>

    <svelte:fragment slot="photo-right">
      <MediaPhoto
        src="media/grafics/grafics_portada_01.webp"
        alt="Fotografia en blanc i negre dels edificis del Raval des del terrat, intervinguda amb una taca de calor digital."
        ratio="1/1"
      />
    </svelte:fragment>

    <svelte:fragment slot="photo-left">
      <MediaPhoto
        src="media/grafics/retrato_portada_v1_min.webp"
        alt="Veïna al jardí de l’Àgora del Raval mirant el cel."
        ratio="2/3"
      />
    </svelte:fragment>

    <svelte:fragment slot="tagline-top">
      <p>La crisi climàtica<br />no afecta tothom per igual.</p>
    </svelte:fragment>

    <svelte:fragment slot="tagline-bottom">
      <p>
        Pot l’urbanisme discriminar?
      </p>
    </svelte:fragment>
  </LayoutHeroMagazine>

  <!-- ── LAYOUT F: Two-column text_left + text_right ───────────────── -->
  <LayoutF textSide="left" ratio="2-1">
    <svelte:fragment slot="text_left">
      <ScrollReveal variant="slide-up" delay={0} duration={100}>
        <p>
          Una finestra petita en una habitació asfixiant. Parets que cremen de
          dia i de nit. Gotes de suor regalimant sobre uns quants cossos que
          comparteixen pocs metres quadrats. El desig d’un aire condicionat. El
          desig d’arrencar els aires condicionats dels veïns perquè fan que la
          teva temperatura no pari de pujar. El malestar en sentir que la calor
          ja és dins teu, que no marxa. En sentir que no pots dormir. Que t’has
          d’anar mullant o ficant-te sota el raig de la dutxa, encara que
          l’aigua surti mig calenta per unes canonades que el sol ha anat
          escalfant. La por, perquè ets gran, vius sola, i l’única opció és
          sortir al carrer de matinada per agafar encara que sigui una bafarada
          d’aire. La por de demanar forces a unes cames que ja no funcionen
          igual, forces per baixar pisos i pisos d’escales, perquè no hi ha
          ascensor. L’angoixa quan és de dia i has d’avançar per carrers
          desprotegits, sense ni una ombra. Quan els bancs de la plaça són també
          forns. Quan trobes un grapat d’arbres, però l’asfalt continua emetent
          el que sembla quasi radiació.
          <br />
          <br />
        </p>

        <h4>
          <!-- <ScrollReveal variant="blur" delay={100} duration={800}>
            On vius, com vius…
          </ScrollReveal> -->

          <AnimTitle
            text="On vius, com vius… Factors de risc quan la calor ofega. <br/>Quan la calor mata, i no mata tothom
            per igual."
            tag="h4"
            variant="stagger"
            staggerMs={60}
            duration={800}
            delay={0}
          />
        </h4>

        <p>
          <br />

          L’urbanisme pot convertir-se en una trampa quan el canvi climàtic
          amplifica les discriminacions de la ciutat, però afecten, també,
          moltes altres variables.
          <br />
          <br />
        </p>
      </ScrollReveal>
    </svelte:fragment>

    <svelte:fragment slot="text_right">
      <ScrollReveal variant="slide-up" delay={80} duration={600}>
        <div class="credits-wrap">
          <div class="credits-rule" aria-hidden="true"></div>

          <div class="credits-a">
            <div>
              <strong>Investigació, redacció, fotografia i video:</strong>
              <br />
              Alicia Fàbregas
            </div>
            <div>
              <strong>Anàlisi de dades:</strong>
              <br />
              Serena Iordache
            </div>
            <div>
              <strong>Direcció d'art</strong>
              <br />
              Grecia Romanoa
            </div>
            <div>
              <strong>Visualització i desenvolupament web:</strong>
              <br />
              Diego Arredondo
            </div>

            <div class="funding">
              <strong>Un projecte amb el suport econòmic de:</strong>
              <div class="credits-logos">
                <img
                  class="credits-logo credits-logo--roig"
                  src="/media/grafics/grafics_logo_03.webp"
                  alt="Premis Montserrat Roig — Periodisme i Comunicació Social de Barcelona"
                />
                <img
                  class="credits-logo credits-logo--bcn"
                  src="media/grafics/logo_bcn_ajuntament_01.svg"
                  alt="Ajuntament de Barcelona"
                />
              </div>
            </div>
          </div>
        </div>
      </ScrollReveal>
    </svelte:fragment>
  </LayoutF>

  <LayoutScatter
    columns={12}
    air="sm"
    padY="0em"
    rowGap="4em"
    minHeight="48rem"
  >
    <ParallaxDecor
      slot="decor"
      src="/media/grafics/grafics_portada_06_min.webp"
      width="48rem"
      top="-10rem"
      left="18%"
      rate={300}
    />

    <ScatterItem col="1 / 12" offsetY="0rem" parallax={300}>
      <h2>
        <ScrollReveal variant="blur" delay={10} duration={600}>
          <strong class="highlight-text">Solastàlgia:</strong>
        </ScrollReveal>
      </h2>

      <AnimTitle
        text="l’angoixa de veure com el clima <br/> transforma el lloc on vius."
        tag="h3"
        variant="stagger"
        staggerMs={0}
        duration={1000}
        delay={600}
      />
    </ScatterItem>

    <ScatterItem col="8 / 12" offsetY="-2rem" parallax={800}>
      <!-- <MediaPhoto src="…" ratio="3/4" /> -->
      <ScrollReveal variant="fade" delay={0} duration={400}>
        <MediaVideo
          src="/media/vid/calor _vf2_min.mp4"
          alt="Vídeo assaig introductori."
          ratio="1/1"
          fit="cover"
          poster="/media/imgs/calor _vf2_still.webp"
          sound="true"
          width="40vh"
        />
      </ScrollReveal>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter columns={12} air="sm" padY="2em">
    <ParallaxDecor
      slot="decor"
      src="/media/grafics/grafics_portada_08_min.webp"
      width="54rem"
      top="2rem"
      // top="60rem"
      mobileTop="9.5rem"
      mobileLeft="48%"
      left="20%"
      rate={180}
      opacity={0.95}
    />

    <ScatterItem col="1 / 12" offsetY="-2rem" parallax={200} width="40%">
      <AnimQuote
        quote="“Els llocs que m'interessaven no s'estaven “perdent” del tot, sinó que
          s'estaven transformant. Les persones que em preocupaven no estaven
          sent expulsades per la força de les seves llars o indrets; no obstant
          això, el seu patiment vinculat al lloc també estava connectat a la
          impotència i a la sensació que se'ls estava perpetrant una injustícia
          ambiental.”"
        attribution="GLENN ALBRECHT, 2005"
        context="Filòsof ambiental, creador del terme “solastàlgia”"
        variant="bordered"
        size="sm"
      />
    </ScatterItem>

    <ScatterItem col="7 / 12" offsetY="-2rem" parallax={800} width="100%">
      <figure>
        <MediaPhoto
          src="/media/imgs/arxiu_bcn_06_SM1977.webp"
          alt="Fotografia de l’Arxiu Municipal de Barcelona que mostra una mobilització veïnal per la recuperació dels solars del barri de Sant Martí de Provençals el 1977."
          ratio="4/3"
          width="100%"
          fit="contain"
        />
        <div class="figcaption__container">
          <figcaption>
            Mobilització veïnal per la recuperació dels solars del barri de Sant
            Martí de Provençals el 1977, situats entre el carrer del Treball i
            el carrer d’Andrade, amb concentracions setmanals dels residents.
            (Fotografia de Robert Ramos, <a
              href=" https://catalegarxiumunicipal.bcn.cat/ms-opac/permalink/1@1172559"
              target="_blank">Arxiu Municipal de Barcelona</a
            >).
          </figcaption>
        </div>
      </figure>
    </ScatterItem>

    <ScatterItem
      col="2 / 12"
      offsetY="10rem"
      parallax={600}
      width="30%"
      mobileWidth="70%"
    >
      <MediaAudio
        src="media/audio/Emilia_Asun_besos.mp3"
        speaker="EMILIA CONTRERAS I ASUN GARCÍA"
        label="Veïnes del Besòs i el Maresme"
        durationHint="0:00"
        theme="light"
        transcript="(EMILIA) “Ya estamos a un grado de ya que es invivible, es que ya lo ves. Esto... esto si no en unos años se nos viene abajo el bloque, que también podría ser. El nivel de degradación va a ser cada vez peor.”<br/> (ASUN) “Y que las instituciones invirtieran en el barrio... pues dan a que los vecinos de toda la vida abandonen el barrio y a saber qué... serían guetos.” <br/>(EMILIA) “Claro, pero es lo que decimos, no todos podemos ir del... es que no te puedes, y con los precios de la vivienda en Barcelona...” <br/>(ASUN) “Sería la muerte anunciada del barrio, de que los bloques cada vez se degradaran más y que se vinieran abajo, y sería la destrucción del barrio...” <br/>(EMILIA) “Eso no se puede permitir en una ciudad, hay que dar, no sé, hay que dar herramientas a la gente, no sé, a nivel económico.”"
      />
    </ScatterItem>

    <ScatterItem col="8 / 12" offsetY="0rem" parallax={300} width="80%">
      <AnimQuote
        quote="“En poques paraules, la solastàlgia és una forma d'enyorança que se sent quan un encara és a ‘casa’.”"
        attribution="GLENN ALBRECHT, 2005"
        context=""
        variant="bordered"
        size="sm"
      />
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter
    columns={12}
    air="sm"
    minHeight="58svh"
    padY="0rem"
    rowGap="0rem"
    mobileMinHeight="15rem"
  >
    <ParallaxDecor
      slot="decor"
      src="/media/grafics/grafics_portada_07_min.webp"
      width="41rem"
      top="-14rem"
      left="54vw"
      rate={600}
      opacity={0.95}
      mobileTop="0rem"
      mobileWidth="50vw"
    />

    <ScatterItem col="4 / 12" offsetY="8rem" parallax={100} width="100%">
      <h5>
        <AnimTitle
          text="Com es mesura la"
          tag="h5"
          variant="stagger"
          staggerMs={300}
          duration={1200}
          delay={200}
        />
      </h5>

      <h5>
        <ScrollReveal variant="blur" delay={400} duration={600}>
          vulnerabilitat al canvi climàtic?
        </ScrollReveal>
      </h5>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter
    columns={2}
    air="lg"
    gap="12rem"
    padY="6rem"
    minHeight="40svh"
    rowGap="4rem"
  >
    <ScatterItem>
      <ConceptItem
        title="Índex de vulnerabilitat al canvi climàtic (IVAC):"
        label="Indicador"
        bg="#415CB0"
        padding="3em 4em"
        borderColor="#000000"
        borderWidth="0px"
        radius="12px"
        accentColor="#F8F8F8"
      >
        <p>
          <br />
          “Cada vegada hi havia més episodis d'onades de calor” i això potenciava
          la necessitat de saber “on patiria més la gent”, per tal de dissenyar mesures
          coherents. Ho explica Elena Domene, cap de l'àrea de sostenibilitat de
          l’Institut Metròpoli, un consorci públic enfocat en la investigació urbana.
          Per això, al 2022, aquest institut va crear un
          <a
            href="https://www.amb.cat/web/area-metropolitana/dades-espacials/serveis-web/detall/-/serveidigital/index-de-vulnerabilitat-al-canvi-climatic--ivac-/13903812/11692"
            target="_blank">índex de vulnerabilitat al canvi climàtic (IVAC)</a
          >
          per a l’àmbit metropolità, amb Domene com a coordinadora i coautora.
        </p>

        <p>
          Es van analitzar 17 variables i van dissenyar un índex i un mapa per
          visualitzar-ho.
        </p>

        <p>
          <a
            href="https://www.institutmetropoli.cat/wp-content/uploads/2023/03/5.3.1.Lacalorenunfutur_IVAC_set2022.pdf"
            target="_blank">L’estudi</a
          >
          va determinar que, a Barcelona, els districtes amb més població en àrees
          d’alta vulnerabilitat són Ciutat Vella, Sants-Montjuïc i Nou Barris. Estan,
          a més, envoltats d’altres àrees també vulnerables. Aquestes zones tenen
          en comú algunes característiques. Per exemple:
        </p>

        <ul>
          <li>
            Alt percentatge d’habitatges construïts entre el 1951 i el 1980
          </li>
          <li>Molt poca cobertura vegetal</li>
          <li>Alta densitat de població</li>
          <li>Rendes baixes</li>
          <li>Persones de més de 75 anys que viuen soles</li>
          <li>Dones de més de 65 anys</li>
          <li>
            Xifres elevades de persones de països que l’IVAC considera “en
            desenvolupament” (basant-se en un <a
              href="https://unstats.un.org/unsd/methodology/m49/#qa"
              target="_blank"
              >llistat
            </a> de les Nacions Unides amb objectius purament estadístics).
          </li>
        </ul>

        <p>
          Però les zones canvien lleugerament quan l’informe creua els valors de
          l’IVAC amb variables de temperatura. A les nits, on més es pateix la
          calor és a Ciutat Vella i a algunes àrees de Sant Martí, entre
          d’altres.
        </p>
      </ConceptItem>
    </ScatterItem>

    <ScatterItem>
      <ScrollReveal variant="fade" delay={100} duration={1400}>
        <!-- Color legend — each item dims/lights based on the active annotation step -->
        <div class="ivac-legend" aria-label="Llegenda IVAC">
          <p class="ivac-legend__title">
            Escala de l'IVAC (vulnerabilitat al canvi climàtic)
          </p>
          {#each IVAC_BUCKETS as bucket, i}
            <div class="ivac-legend__item_static">
              <span
                class="ivac-legend__swatch active"
                style="background: {bucket.color}"
              ></span>
              <span class="ivac-legend__range">{bucket.range}</span>
              <span class="ivac-legend__label">{bucket.label}</span>
            </div>
          {/each}
          <LegendSource source={LEGEND_SOURCES.ivac} />
        </div>

        <div class="ivac-legend" aria-label="Llegenda IVAC">
          <p class="ivac-legend__title">
            <br /> <br /> <br />
            Variables de l'IVAC:<br />
          </p>
          {#each IVAC_VARIABLES as bucket, i}
            <div class="ivac-legend__item_static">
              <span class="ivac-legend__range">{bucket.range}</span>
              <span class="ivac-legend__label">{bucket.label}</span>
            </div>
          {/each}
        </div>
      </ScrollReveal>
    </ScatterItem>
  </LayoutScatter>

  <!-- ── LAYOUT D: Two-col narrative + map annotations ───── -->
  <LayoutD sectionTitle="" annotations={D_ANNOTATIONS}>
    <!-- activeIdx is exposed by LayoutD so the legend highlights the active bucket -->
    <svelte:fragment slot="narrative" let:activeIdx>
      <!-- Color legend — each item dims/lights based on the active annotation step -->
      <div class="ivac-legend" aria-label="Llegenda IVAC">
        <!-- <p class="ivac-legend__title"></p> -->
        <h3 class="ivac-legend__title">
          Escala de l'IVAC
          <br />
          (vulnerabilitat al canvi climàtic)
        </h3>
        {#each IVAC_BUCKETS as bucket, i}
          <div
            class="ivac-legend__item"
            class:is-active={D_ANNOTATIONS[activeIdx]?.highlight?.includes(i)}
          >
            <span class="ivac-legend__swatch" style="background: {bucket.color}"
            ></span>
            <span class="ivac-legend__range">{bucket.range}</span>
            <span class="ivac-legend__label">{bucket.label}</span>
          </div>
        {/each}
        <LegendSource source={LEGEND_SOURCES.ivac} />
      </div>
    </svelte:fragment>
  </LayoutD>

  <LayoutScatter
    columns={12}
    air="xl"
    minHeight="70svh"
    mobileMinHeight="30rem"
  >
    <ParallaxDecor
      slot="decor"
      src="/media/grafics/grafics_portada_08_min.webp"
      width="54rem"
      top="-4rem"
      left="40rem"
      rate={100}
      opacity={0.95}
      mobileTop="9rem"
      mobileWidth="68vw"
      mobileLeft="16vw"
    />

    <ScatterItem col="2 / 12" offsetY="14rem" parallax={400} width="100%">
      <h5>
        <AnimTitle
          text=" Quin és l'estiu"
          tag="h2"
          variant="stagger"
          staggerMs={200}
          duration={300}
          delay={10}
        />

        <ScrollReveal variant="blur" delay={100} duration={600}>
          <strong class="highlight-text">més calorós que recordes?</strong>
        </ScrollReveal>
      </h5>
    </ScatterItem>
  </LayoutScatter>

  <LayoutStickyChart steps={SUMMER_STEPS} offset={0.55}>
    <svelte:fragment slot="chart" let:activeStep>
      <ScrollReveal variant="slide-up" delay={400} duration={3600}>
        <SummerTempChart step={activeStep} />
      </ScrollReveal>
    </svelte:fragment>
  </LayoutStickyChart>

  <LayoutScatter columns={12} air="xl" minHeight="80svh">
    <ParallaxDecor
      slot="decor"
      src="/media/grafics/grafics_portada_08_min.webp"
      width="60rem"
      top="4rem"
      left="20rem"
      rate={100}
      opacity={0.95}
    />

    <ScatterItem col="1 / 12" offsetY="8rem" parallax={400} width="100%">
      <h2>
        <AnimTitle
          text="A Barcelona,"
          tag="h2"
          variant="stagger"
          staggerMs={200}
          duration={300}
          delay={10}
        />
        <ScrollReveal variant="blur" delay={200} duration={400}>
          qui és més vulnerable
        </ScrollReveal>
      </h2>

      <AnimTitle
        text="a les altes temperatures?"
        tag="h2"
        variant="stagger"
        staggerMs={200}
        duration={400}
        delay={400}
      />
    </ScatterItem>

    <ScatterItem col="7 / 12" offsetY="6rem" parallax={800} width="100%">
      <figure>
        <MediaLoop
          src="/media/vid/clips finales2.mp4"
          poster="/media/imgs/posters/clips_finales2.webp"
          ratio="16/9"
          alt="Vídeo d’una font pública al Raval amb contenidors de plàstic a terra per omplir."
        />
        <div class="figcaption__container"></div>
      </figure>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter
    columns={12}
    air="xl"
    minHeight="18svh"
    // mobile: keep air above the title but sit it close to the photo below
    mobilePadY="5rem 1rem"
  >
    <ScatterItem col="1 / 12" offsetY="6em" parallax={0} width="100%">
      <h1>
        <ScrollReveal variant="blur" delay={10} duration={1600}>
          El Raval
        </ScrollReveal>
      </h1>
    </ScatterItem>
  </LayoutScatter>

  <LayoutHeroFull
    scrim="bottom"
    scrimStrength={0.45}
    columns="45% 45%"
    minHeight="88svh"
    colAlign="center"
    mobileMinHeight="62svh"
    mobileBgX="48%"
    mobileBgY="85%"
    mobileBgScale="1"
  >
    <svelte:fragment slot="bg">
      <MediaPhoto src="/media/imgs/raval_portada_min.webp" alt="Veïnes pakistaneses del Raval assegudes en un sofà a la seu de l’Associació Cultural Educativa i Social de les Dones Pakistaneses, amb fotografies al fons." />
    </svelte:fragment>

    <svelte:fragment slot="left"></svelte:fragment>

    <svelte:fragment slot="right"></svelte:fragment>
  </LayoutHeroFull>

  <!-- ── El Raval: map scrollytelling — overview + zoom-in ──────────────── -->
  <LayoutD sectionTitle="" annotations={RAVAL_ANNOTATIONS}>
    <svelte:fragment slot="narrative" let:activeIdx>
      <p>
        Segons l’IVAC, el Raval és el barri que concentra la màxima
        vulnerabilitat al canvi climàtic a Barcelona.
      </p>
      {#if RAVAL_ANNOTATIONS[activeIdx]?.layer === "density"}
        <!-- Density steps (rv4/rv5): swap the IVAC legend for a density one -->
        <div class="ivac-legend" aria-label="Llegenda densitat">
          <p class="ivac-legend__title">Densitat (hab./km²)</p>
          {#each DENSITY_LEGEND as bucket}
            <div class="ivac-legend__item ivac-legend__item_static">
              <span
                class="ivac-legend__swatch"
                style="background: {bucket.color}"
              ></span>
              <span class="ivac-legend__range">{bucket.range}</span>
              <span class="ivac-legend__label">{bucket.label}</span>
            </div>
          {/each}
          <LegendSource source={LEGEND_SOURCES.densitat} />
        </div>
      {:else if RAVAL_ANNOTATIONS[activeIdx]?.layer === "renda"}
        <!-- Income steps (rv8/rv9): swap the IVAC legend for a renda one -->
        <div class="ivac-legend" aria-label="Llegenda renda">
          <p class="ivac-legend__title">€/Unitat de consum</p>
          {#each RENDA_LEGEND as bucket}
            <div class="ivac-legend__item ivac-legend__item_static">
              <span
                class="ivac-legend__swatch"
                style="background: {bucket.color}"
              ></span>
              <span class="ivac-legend__range">{bucket.range}</span>
              <span class="ivac-legend__label">{bucket.label}</span>
            </div>
          {/each}
          <LegendSource source={LEGEND_SOURCES.renda} />
        </div>
      {:else if RAVAL_ANNOTATIONS[activeIdx]?.layer === "pais"}
        <!-- Country-of-birth step (rv10): the countries present in El Raval -->
        <div class="ivac-legend" aria-label="Llegenda país de naixement">
          <p class="ivac-legend__title">País de naixement més comú</p>
          {#each ravalPaisLegend as item}
            <div class="ivac-legend__item ivac-legend__item_static">
              <span class="ivac-legend__swatch" style="background: {item.color}"
              ></span>
              <span class="ivac-legend__label">{item.country}</span>
            </div>
          {/each}
          <LegendSource source={LEGEND_SOURCES.pais} />
        </div>
      {:else}
        <div class="ivac-legend" aria-label="Llegenda IVAC">
          <p class="ivac-legend__title">Puntuació IVAC</p>
          {#each IVAC_BUCKETS as bucket, i}
            <div
              class="ivac-legend__item"
              class:is-active={RAVAL_ANNOTATIONS[
                activeIdx
              ]?.highlight?.includes(i)}
            >
              <span
                class="ivac-legend__swatch"
                style="background: {bucket.color}"
              ></span>
              <span class="ivac-legend__range">{bucket.range}</span>
              <span class="ivac-legend__label">{bucket.label}</span>
            </div>
          {/each}
          <LegendSource source={LEGEND_SOURCES.ivac} />
        </div>
      {/if}
    </svelte:fragment>
  </LayoutD>

  <LayoutScatter columns={12} air="xl" minHeight="5svh">
    <ParallaxDecor
      slot="decor"
      src="/media/grafics/grafics_portada_10_min.webp"
      width="48rem"
      top="6rem"
      left="24rem"
      rate={100}
      opacity={0.95}
    />

    <ScatterItem col="1 / 12" offsetY="4rem" parallax={600} width="100%">
      <h2>
        <AnimTitle
          text="Sobreviure a dies infernals,"
          tag="h2"
          variant="stagger"
          staggerMs={200}
          duration={400}
          delay={0}
        />
        <ScrollReveal variant="blur" delay={600} duration={900}>
          i nits encara més asfixiants
        </ScrollReveal>
      </h2>
    </ScatterItem>

    <ScatterItem col="7 / 12" offsetY="8rem" parallax={100} width="100%">
      <p>
        Són passades les dotze del migdia i el sol cau amb força a la pista de
        bàsquet i a la resta de la Plaça Josep Maria Folch i Torres. Sembla com
        si la calor vingués de dalt i de baix a la vegada, del cel i del terra.
        Al fons, sota un grapat d’arbres, alguna gent seu a l’ombra. Altres
        aprofiten per rentar roba a la font o es remullen. En aquest racó sota
        el fullatge, l’Adam Halui es toca el nas ple de sang. Diu que li passa
        quan fa molta calor: li sagna el nas. Prem el botó de la font amb la
        força de l’adolescència, l’energia dels 16 anys, es neteja sota el raig
        d’aigua i aguanta una estona amb el cap mirant amunt perquè l’hemorràgia
        pari. És del Raval de sempre. Diu que si li pogués demanar alguna cosa a
        l’Ajuntament, demanaria que per norma a tots els establiments hi hagi
        aire condicionat, per poder refrescar-te quan estàs al carrer.
        <br /><br />
      </p>
    </ScatterItem>

    <ScatterItem
      col="2 / 12"
      offsetY="4rem"
      parallax={400}
      width="30%"
      mobileWidth="70%"
    >
      <MediaAudio
        src="media/audio/Adam_raval.mp3"
        speaker="ADAM HALUI"
        label="Veí del Raval"
        durationHint="0:00"
        theme="light"
        transcript="“La veritat és que no sé per què, però fa molta calor. És que em dona al
          clatell el sol i em sagna el nas. Justament ahir em va passar, anava de
          blanc i em vaig tacar sencer.”"
      />
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter columns={2} air="lg" gap="4rem" padY="4em" minHeight="40svh">
    <ScatterItem width="80%" align="center" parallax={200} offsetY="-5em">
      <MediaPhoto
        src="/media/imgs/raval_25.webp"
        alt="Parc amb pista de bàsquet al Raval sota el sol, completament buit."
        ratio="4/3"
        width="100%"
        fit="contain"
      />
    </ScatterItem>

    <ScatterItem width="80%" align="center" parallax={200} offsetY="-5rem">
      <MediaPhoto
        src="/media/imgs/raval_26.webp"
        alt="Veí del Raval mullant un drap i omplint un contenidor de plàstic amb aigua en una font pública."
        ratio="4/3"
        width="100%"
        fit="contain"
      />
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter columns={12} air="sm" padY="4em" mobilePadY="5rem">
    <ParallaxDecor
      slot="decor"
      src="/media/grafics/grafics_portada_08_min.webp"
      width="48rem"
      top="-6rem"
      mobileTop="-6rem"
      mobileWidth="28rem"
      mobileLeft="25%"
      // left="14rem"
      left="10rem"
      rate={100}
      opacity={0.95}
    />

    <ScatterItem
      col="4 / 12"
      parallax={200}
      reveal="slide-up"
      offsetY="-2.5rem"
      mobileOffsetY="9rem"
      width="30vw"
      padY="2em"
      %
    >
      <ConceptItem
        title="Illes de calor"
        label="Concepte"
        // bg="#F9E0E0">
        bg="#F05D21"
        accentColor="#F8F8F8"
      >
        <p>
          Són zones on les temperatures són més elevades per l’alta densitat de
          població, la gran concentració de contaminació atmosfèrica, el
          paviment d’asfalt, la proximitat entre els edificis, i la manca
          d’espais verds i blaus.
          <br />
        </p>

        <p>
          Materials com l'asfalt, l'acer i el maó solen ser de colors molt
          foscos, com el negre, el marró i el gris. Un objecte fosc absorbeix
          totes les longituds d'ona de l'energia lluminosa i les converteix en
          calor, per això l'objecte s'escalfa.
          <br />
        </p>

        <p>
          A més, molts materials de construcció moderns són superfícies
          impermeables. Això significa que l'aigua no pot fluir a través d’elles
          com ho faria a través d'una planta. Sense un cicle d'aigua que flueixi
          i s'evapori, aquestes superfícies no tenen res que les refredi.
          <br />
        </p>
      </ConceptItem>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter columns={12} air="sm" padY="2rem" rowGap="1rem">
    <ScatterItem
      col="1 / 12"
      offsetY="5rem"
      parallax={100}
      width="50%"
      // minHeight="62svh"
    >
      <p>
        A unes poques passes, just darrere de l’Adam i dels arbres, està el
        Casal Municipal de gent gran Josep Trueta, on sí que hi ha aire
        condicionat. Allà es reuneixen cada dia moltes persones grans, per
        aprofitar el servei de menjador, fer-se companyia o jugar a jocs de
        taula protegides de la calor.
      </p>

      <p>
        La Margarita Medina està en una d’aquestes taules del casal.
        “Antigament, no feia aquesta calor”, em diu, mentre s’aixeca i agafa el
        caminador per sortir fora. Té 70 anys i és del Raval de tota la vida. “A
        l’agost sí que feia calor”, continua, però no la resta de mesos. Li van
        diagnosticar fibromiàlgia i per això explica que encara que té aire
        condicionat a casa, no el pot posar gaire, no li va bé. Quan fa calor
        pateix, a més, perquè li falta oxigen al pulmó. El seu pis no és
        especialment calent, però diu que troba a faltar més “corrent”. És el
        que els experts anomenen ”ventilació creuada”. El grup de recerca en
        Arquitectura, Energia i Medi Ambient (AiEM) de la UPC
        <a
          href="https://www.upc.edu/ca/sala-de-premsa/noticies/vulnerabilitat-habitatges-barcelona-calor-extrema"
          target="_blank">determina</a
        > que la falta d’aquesta “climatització passiva de les construccions” representa
        una desigualtat climàtica. Que sense aquesta característica és molt més difícil
        poder adaptar-se a la calor extrema.
      </p>
    </ScatterItem>

    <ScatterItem
      col="1 / 12"
      offsetY="10rem"
      parallax={200}
      width="30%"
      mobileWidth="70%"
    >
      <MediaAudio
        src="media/audio/Margarita_raval_v2.mp3"
        speaker="MARGARITA MEDINA"
        label="Veïna del Raval"
        durationHint="0:00"
        theme="light"
        transcript="“Jo amb la calor sí que pateixo, perquè no tinc prou oxigen al pulmó.”"
      />
    </ScatterItem>

    <ScatterItem
      col="9 / 12"
      width="100%"
      align="center"
      parallax={200}
      offsetY="-32rem"
      height="40rem"
      trimBottom="offset"
    >
      <MediaPhoto
        src="/media/imgs/margarita_vert_min.webp"
        alt="Retrat de la Margarita, veïna del Raval."
        ratio="9/16"
        width="22vw"
        fit="contain"
      />
    </ScatterItem>

    <ScatterItem
      col="1 / 12"
      offsetY="4rem"
      parallax={100}
      width="50%"
      trimBottom="offset"
    >
      <p>
        A fora, a la porta del casal, la Norberta Torres està a punt de marxar a
        casa. Amb el cabell curt, una samarreta de flors i la mirada trista,
        espera que surti una amiga per caminar juntes, perquè van en la mateixa
        direcció. Tot i que és de Perú, ja fa set anys que va arribar a la
        ciutat i coneix bé el seu barri, el Raval. M’explica que va venir per
        poder rebre tractament mèdic, perquè al seu país és més car. Als seus 75
        anys, conviu amb problemes de bronquis i mal al pulmó. Comparteix pis amb
        el seu fill, la seva nora, i tres nets. Sis en un baix. “Entre tots ens
        ajudem per pagar-ho”. Ella no té ingressos, treballa el seu fill
        esporàdicament, perquè sense la situació regularitzada és més difícil, i
        també la seva filla, que viu en un estudi petit amb la seva parella on
        diu que passen molta calor.
      </p>
    </ScatterItem>

    <ScatterItem
      col="8 / 12"
      offsetY="2rem"
      parallax={200}
      width="32rem"
      mobileWidth="70%"
    >
      <MediaAudio
        src="media/audio/Norberta_raval.mp3"
        speaker="NORBERTA TORRES"
        label=" Veïna del Raval"
        durationHint="0:00"
        theme="light"
        transcript="“El meu pis, dels baixos, té quatre dormitoris. Som varis, el meu fill i la seva dona són cinc, amb mi, sis. Entre tots ens ajudem per pagar l’habitació (...) hem d'aplegar diners entre tots com sigui.”"
      />
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter columns={2} air="xl" padY="3em">
    <ScatterItem offsetY="0rem" parallax={100} width="100%">
      <p>
        IDRA, Institut de Recerca Urbana de Barcelona, acaba de publicar un <a
          href="https://idrabcn.com/wp-content/uploads/2026/07/QuiPotProtegirse_IDRA.pdf"
          target="_blank">estudi</a
        > on analitza les desigualtats a l’hora de lluitar contra la calor. Revela
        que persones amb situacions similars a la de la Margarita o la Norberta són
        les que més risc de morir tenen quan les temperatures pugen. El perfil més
        vulnerable és el d’una dona gran (sobretot si supera els 80 anys), que viu
        sola, en un pis antic i mal aïllat, amb una renda baixa i sense refrigeració.
        A més de patir amb més intensitat la calor extrema, té menys possibilitats
        de poder fer-hi front, de poder protegir-se. Sobretot si està de lloguer,
        que és el tipus d’habitatge “que menys s’arriba a millorar”, que menys s’adapta
        a les conseqüències del canvi climàtic.
      </p>
    </ScatterItem>

    <ScatterItem offsetY="0rem" parallax={100} width="100%">
      <p>
        L’informe detalla, també, que “a Espanya, la prevalença creixent d’aire
        condicionat ha reduït un 28,6% les morts per calor i un 31,5% les morts
        per calor extrema” entre els anys 80 i els 2010. Tot i que l’estudi
        admet les conseqüències negatives i contaminants d’aquest tipus de
        refrigeració. Afegeix que “avui, no poder escalfar la llar quan fa fred
        està institucionalment reconegut com una forma de pobresa energètica”,
        en canvi no passa el mateix quan es dona la situació oposada: no poder
        baixar la temperatura de casa quan aquesta és extremadament elevada. I
        reclama una iniciativa pública que garanteixi el confort tèrmic, que es
        reconegui com un dret per poder combatre la injustícia climàtica.
      </p>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter
    columns={3}
    air="sm"
    padY="1em"
    minHeight="46svh"
    mobileColumns={3}
  >
    <ScatterItem offsetY="6rem" parallax={200} width="54%" trimBottom="offset">
      <figure>
        <MediaPhoto
          src="/media/imgs/raval_28.webp"
          alt="Interior d’un pis en un àtic al Raval."
          ratio="4/3"
          width="24vw"
          fit="contain"
        />
      </figure>
    </ScatterItem>

    <ScatterItem offsetY="6rem" parallax={200} width="54%" trimBottom="offset">
      <figure>
        <MediaPhoto
          src="/media/imgs/raval_29.webp"
          alt="Pati a l’aire lliure al terrat d’un pis en un àtic d’un edifici del Raval."
          ratio="4/3"
          width="24vw"
          fit="contain"
        />
      </figure>
    </ScatterItem>
    <ScatterItem offsetY="6rem" parallax={200} width="54%" trimBottom="offset">
      <figure>
        <MediaPhoto
          src="/media/imgs/raval_24.webp"
          alt="Grup de veïns caminant pel carrer, amb roba i barrets tradicionals, semblants a una kurta i un kufi."
          ratio="4/3"
          width="24vw"
          fit="contain"
        />
      </figure>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter columns={12} air="xl" padY="0em">
    <ScatterItem col="8 / 12" offsetY="0rem" parallax={400} width="100%">
      <ScrollReveal variant="slide-up" delay={200} duration={800}>
        <AnimQuote
          quote="“La justícia ambiental abraça el principi que totes les persones i comunitats tenen dret a una protecció equitativa per part de les lleis i regulacions ambientals, energètiques, de salut, d'ocupació, d'educació, d'habitatge, de transport i de drets civils.”"
          attribution="DR. BULLARD, 1979"
          context="Creador del terme “justícia ambiental”"
          variant="bordered"
          size="sm"
        />
      </ScrollReveal>
    </ScatterItem>

    <ScatterItem
      col="6 / 12"
      offsetY="0rem"
      parallax={400}
      delay={0}
      width="100%"
    >
      <figure>
        <MediaLoop
          src="/media/vid/clips finales_raval1.mp4"
          poster="/media/imgs/posters/clips_finales_raval1.webp"
          alt="Dona pakistanesa davant d’un ventilador de terra a la seu de l’ACESOP."
          ratio="16/9"
        />
      </figure>
    </ScatterItem>

    <ScatterItem col="1 / 12" offsetY="0rem" parallax={100} width="54%">
      <p>
        Des del casal de gent grant, caminant uns centenars de metres pels
        carrerons estrets i densos del Raval s’arriba a l’Associació Cultural
        Educativa i Social de les Dones Pakistaneses (<a
          href="https://www.acesop.es/acerca-de/"
          target="_blank">ACESOP</a
        >). Aquesta organització va néixer el 2005 de la mà de la Dra. Huma
        Jamshed Bashir i treballa per a millorar la qualitat de vida de les
        dones migrades principalment pakistaneses, però també d’altres països.
        Cada divendres s’hi reuneix un grup i dinen juntes i comparteixen les
        seves situacions, es fan companyia, fan xarxa i s’ajuden.
      </p>

      <p>
        Arribo a l’hora de dinar i estan començant a parar taula, amb diferents
        ventiladors encesos perquè bufi l’aire dins d’aquest gran espai que fa
        de menjador i sala de reunions. Hi ha dones de totes les edats, també
        nenes i adolescents. Preparen menjar pakistanès.
      </p>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter columns={12} air="xl" padY="0rem" rowGap="2em">
    <ParallaxDecor
      slot="decor"
      src="/media/grafics/grafics_portada_11_min.webp"
      width="36rem"
      top="2rem"
      mobileTop="-6.5rem"
      mobileWidth="24rem"
      mobileLeft="32%"
      left="70%"
      rate={100}
      opacity={0.9}
    />
    <ScatterItem
      col="7 /12"
      parallax={200}
      reveal="slide-up"
      offsetY="2rem"
      mobileOffsetY="-3rem"
    >
      <p>
        L’Huma m’explica que la comunitat pakistanesa sol anar al Maremagnum o
        al Museu Marítim per escapar de la calor que fa on viuen moltes
        d’aquestes persones, de vegades famílies senceres en una sola habitació.
        Es queden al Maremagnum fins que els venç la son. O van a la platja i es
        mullen a les dutxes i a la vora del mar, vestides amb teixits de cotó,
        lleugers i frescos. Els que tenen dificultats per caminar no poden
        arribar tan lluny, així que es queden a la Rambla del Raval, que és
        l’única infraestructura pública mínimament verda al barri.
      </p>
      <p>
        Al Raval, les nits calentes s'han convertit en una constant: des de 2008
        s'hi registren habitualment entre 80 i 100 nits tropicals l'any, és a
        dir, nits en què el termòmetre no baixa dels 20 °C. Però el canvi més
        acusat s'ha produït en les nits tòrrides (més de 25 °C), que han passat
        de ser un fenomen puntual a multiplicar-se en els últims anys. El 2025
        se’n van registrar 36. Aquest any, en el que portem d’estiu, ja se n'han
        registrat 25 (fins al 20 de juliol), igualant les de tot el 2024.
      </p>
    </ScatterItem>

    <ScatterItem
      col="1 / 12"
      offsetY="-24rem"
      parallax={400}
      delay={2}
      width="30%"
    >
      <figure>
        <MediaLoop
          src="/media/vid/mujeres barceloneta_min.mp4"
          poster="/media/imgs/posters/mujeres_barceloneta_min.webp"
          alt="Vídeo de veïnes del barri del Raval a la platja de la Barceloneta, ballant i refrescant-se a les dutxes públiques."
          ratio="1/1"
          sound="true"
        />
        <div class="figcaption__container">
          <figcaption>
            Veïnes del barri del Raval a la platja de la Barceloneta. Imatges
            cedides per l'Associació Cultural Educativa i Social de les Dones
            Pakistaneses (ACESOP).
          </figcaption>
        </div>
      </figure>
    </ScatterItem>

    <ScatterItem
      col="1 /12"
      parallax={200}
      reveal="slide-up"
      offsetY="-20rem"
      width="40rem"
    >
      <p>
        La Reena Mazhar, ha anat aquest divendres a compartir espai amb la resta
        de dones a l’ACESOP. M’explica que viu en una habitació amb el seu marit
        i comparteix pis amb quatre persones més que dormen a l’altra habitació.
        No tenen ni tan sols ventiladors, així que diu que tot el que pot fer
        quan apreta la calor és anar-se mullant, dutxar-se, o sortir de casa i
        buscar un espai on es pugui respirar millor.
      </p>
    </ScatterItem>

    <ScatterItem
      col="3 /12"
      parallax={40}
      reveal="slide-up"
      offsetY="-12rem"
      width="80%"
      trimBottom="offset"
    >
      <figure>
        <MediaVideo
          src="/media/vid/clip jose_vfbo.mp4"
          alt="Vídeo amb el testimoni d’en José, veí del Raval, sobre com viu la calor al seu pis en un àtic."
          ratio="16/9"
          poster="/media/imgs/clip_jose_vfbo_still.webp"
          sound="true"
        />
      </figure></ScatterItem
    >
  </LayoutScatter>

  <LayoutScatter columns={12} air="xl" minHeight="18svh" mobilePadY="5rem 1rem">
    <ScatterItem col="1 / 12" offsetY="6em" parallax={0} width="100%">
      <h1>
        <ScrollReveal variant="blur" delay={200} duration={400}>
          El Besòs i el Maresme
        </ScrollReveal>
      </h1>
    </ScatterItem>
  </LayoutScatter>

  <LayoutHeroFull
    scrim="left"
    scrimStrength={0.85}
    columns="45% 45%"
    minHeight="88svh"
    colAlign="center"
    mobileMinHeight="62svh"
    mobileBgX="78%"
    mobileBgY="85%"
    mobileBgScale="1.3"
  >
    <svelte:fragment slot="bg">
      <MediaPhoto
        src="/media/imgs/portada_besos_fin_02.webp"
        alt="Blocs de pisos al Besòs i el Maresme, amb una dona caminant davant."
        fit="contain"
      />
    </svelte:fragment>

    <svelte:fragment slot="left"></svelte:fragment>

    <svelte:fragment slot="right"></svelte:fragment>
  </LayoutHeroFull>

  <LayoutScatter columns={2} air="xl" padY="8em">
    <ScatterItem offsetY="0rem" parallax={100} width="100%">
      <p>
        Algunes seccions del Besòs i el Maresme arriben a valors extrems de
        l’IVAC, d’entre 75 i 82, convertint-se així en una de les tres zones més
        vulnerables de la ciutat, només per darrere d'algunes parts del Raval i
        Nou Barris. En aquest cas, tot i tenir certa abundància d’espais verds
        de qualitat, amb vegetació de diferents tipus i alçades, i carrers
        amples, el punt crític és l’habitatge.
      </p>

      <p>
        Com detalla un
        <a
          href="https://www.upc.edu/ca/sala-de-premsa/noticies/vulnerabilitat-habitatges-barcelona-calor-extrema"
          targer="_blank">estudi</a
        > del grup de recerca en Arquitectura, Energia i Medi Ambient (AiEM) de la
        UPC, el barri combina nivells de molt baixa vulnerabilitat i molt alta, però
        tots tenen en comú un aïllament tèrmic precari.
      </p>

      <p>
        <a
          href="https://webs.uab.cat/desincare/equipo-investigador/desincare-1/blanca-valdivia-gutierrez/"
          target="_blank">Blanca Valdivia Gutiérrez</a
        >, cofundadora de la cooperativa
        <a href="https://www.punt6.org/es/es-punt-6/" target="_blank"
          >Col·lectiu Punt 6</a
        >, d’urbanisme amb perspectiva feminista, explica a la seva
        <a
          href="https://upcommons.upc.edu/entities/publication/2c76b1f8-4568-4908-bd2a-b13480d6d350"
          target="_blank">tesi</a
        > que la construcció d’aquest barri va ser “urgent i massiva” per donar resposta
        “al gran dèficit que hi havia als anys cinquanta i seixanta”.
      </p>
    </ScatterItem>

    <ScatterItem offsetY="0rem" parallax={100} width="100%">
      <p>
        De fet, la investigació detalla que més del 89% dels “habitatges van ser
        construïts entre 1951 i 1980” i que “la superfície mitjana dels
        habitatges del barri és de 63,8 m²”.
      </p>

      <p>
        L’estudi de l’IVAC especifica que en aquest període no existia un marc
        normatiu tèrmic. Els edificis són més alts i es fan amb un sistema més
        industrialitzat i econòmic, però més precari a nivell de materials.
      </p>

      <p>
        Aquest és un factor important que incrementa el perill. Com descriu un
        <a
          href="https://idrabcn.com/wp-content/uploads/2026/07/QuiPotProtegirse_IDRA.pdf"
          target="_blank">informe</a
        > d’IDRA, Institut de Recerca Urbana de Barcelona, recentment publicat, que
        investiga les desigualtats a l’hora de poder protegir-se de la calor, “la
        intensitat de l’onada explica per què mor més gent un any que un altre; la
        distribució de la renda, l’habitatge i la cura explica qui mor concretament
        cada any”. També hi ha casos d’habitatges on s’ha instal·lat aire condicionat,
        però no poden fer-lo servir gaire per les dificultats a l’hora de pagar les
        factures.
      </p>
    </ScatterItem>
  </LayoutScatter>

  <!-- ── El Besòs i el Maresme: map scrollytelling ─────────────────────── -->
  <LayoutD sectionTitle="" sectionIntro="" annotations={BESOS_ANNOTATIONS}>
    <svelte:fragment slot="narrative" let:activeIdx>
      {#if BESOS_ANNOTATIONS[activeIdx]?.layer === "density"}
        <!-- Density steps (bs4/bs5): swap the IVAC legend for a density one -->
        <div class="ivac-legend" aria-label="Llegenda densitat">
          <p class="ivac-legend__title">Densitat (hab./km²)</p>
          {#each DENSITY_LEGEND as bucket}
            <div class="ivac-legend__item ivac-legend__item_static">
              <span
                class="ivac-legend__swatch"
                style="background: {bucket.color}"
              ></span>
              <span class="ivac-legend__range">{bucket.range}</span>
              <span class="ivac-legend__label">{bucket.label}</span>
            </div>
          {/each}
          <LegendSource source={LEGEND_SOURCES.densitat} />
        </div>
      {:else if BESOS_ANNOTATIONS[activeIdx]?.layer === "renda"}
        <!-- Income steps (bs6/bs7): swap the IVAC legend for a renda one -->
        <div class="ivac-legend" aria-label="Llegenda renda">
          <p class="ivac-legend__title">€/Unitat de consum</p>
          {#each RENDA_LEGEND as bucket}
            <div class="ivac-legend__item ivac-legend__item_static">
              <span
                class="ivac-legend__swatch"
                style="background: {bucket.color}"
              ></span>
              <span class="ivac-legend__range">{bucket.range}</span>
              <span class="ivac-legend__label">{bucket.label}</span>
            </div>
          {/each}
          <LegendSource source={LEGEND_SOURCES.renda} />
        </div>
      {:else if BESOS_ANNOTATIONS[activeIdx]?.layer === "pais"}
        <!-- Country-of-birth step (bs8): the countries present in El Besòs -->
        <div class="ivac-legend" aria-label="Llegenda país de naixement">
          <p class="ivac-legend__title">País de naixement més comú</p>
          {#each besosPaisLegend as item}
            <div class="ivac-legend__item ivac-legend__item_static">
              <span class="ivac-legend__swatch" style="background: {item.color}"
              ></span>
              <span class="ivac-legend__label">{item.country}</span>
            </div>
          {/each}
          <LegendSource source={LEGEND_SOURCES.pais} />
        </div>
      {:else}
        <div class="ivac-legend" aria-label="Llegenda IVAC">
          <p class="ivac-legend__title">Puntuació IVAC</p>
          {#each IVAC_BUCKETS as bucket, i}
            <div
              class="ivac-legend__item"
              class:is-active={BESOS_ANNOTATIONS[
                activeIdx
              ]?.highlight?.includes(i)}
            >
              <span
                class="ivac-legend__swatch"
                style="background: {bucket.color}"
              ></span>
              <span class="ivac-legend__range">{bucket.range}</span>
              <span class="ivac-legend__label">{bucket.label}</span>
            </div>
          {/each}
          <LegendSource source={LEGEND_SOURCES.ivac} />
        </div>
      {/if}
    </svelte:fragment>
  </LayoutD>

  <LayoutScatter
    columns={12}
    air="xl"
    padY="6rem"
    mobilePadY="1rem"
    rowGap="4rem"
    minHeight="500px"
  >
    <ParallaxDecor
      slot="decor"
      src="/media/grafics/grafics_portada_09_min.webp"
      width="48rem"
      top="2rem"
      mobileTop="2rem"
      left="24rem"
      rate={100}
      opacity={0.95}
    />

    <ScatterItem
      col="1 / 12"
      offsetY="8rem"
      mobileOffsetY="10rem"
      parallax={400}
      width="100%"
    >
      <h2>
        <AnimTitle
          text="Grans blocs de pisos petits i mal aïllats:"
          tag="h2"
          variant="stagger"
          staggerMs={80}
          duration={100}
          delay={0}
        />
        <ScrollReveal variant="blur" delay={300} duration={800}>
          una trampa de calor
        </ScrollReveal>
      </h2>
    </ScatterItem>

    <ScatterItem
      col="7 / 12"
      offsetY="8rem"
      mobileOffsetY="1rem"
      parallax={100}
      width="100%"
    >
      <p>
        “És horrorós. I el meu pis per sort dona al nord. La veïna del cinquè,
        que és orientació sud i que és ja gran, es baixa al carrer de matinada”.
        M’ho escriu per WhatsApp la Teresa Pardo, veïna del Besòs i el Maresme.
        Estem a finals de juny. Ja han començat les onades de calor, però encara
        falta més d’una setmana perquè les temperatures a Barcelona superin el
        rècord dels 40 ºC.
        <br /><br />
      </p>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter columns={12} air="xl" padY="1rem" rowGap="1rem">
    <ScatterItem
      col="2 / 8"
      parallax={300}
      reveal="slide-up"
      offsetY="8rem"
      mobileOffsetY="-2rem"
    >
      <ConceptItem
        title="Onades de calor"
        label="Concepte"
        bg="#F05D21"
        accentColor="#F8F8F8"
      >
        <p>
          En el cas de Barcelona es considera onada de calor quan les
          temperatures màximes superen els 33,1 ºC durant tres dies consecutius
          o més.
        </p>

        <p>
          Segons un <a
            href="https://coneixement-eu.bcn.cat/widget/atles-resiliencia/docs/cap02_onades_de_calor-20180322.pdf"
            >informe del 2017</a
          > que l’Ajuntament va encarregar a Barcelona Regional, l’onada de calor
          més llarga que s’havia registrat fins el 2015 va ser la del 2003, que va
          durar 13 dies. Es considera un dels pitjors desastres climàtics a nivell
          europeu. Va afectar mitja Europa i va contribuir a la mort de 72.210 persones.
        </p>

        <p>
          En el que portem d’any, també s’han <a
            href="https://static-m.meteo.cat/wordpressweb/wp-content/uploads/2026/08/01082854/ABCM_2026_07.pdf"
            blank="_blank">registrat</a
          > vàries onades de calor. La que va tenir lloc a principis de juliol va
          fer que es superés el rècord històric absolut de temperatura màxima diària,
          amb 40,9 ºC el 8 de juliol de 2026, segons les dades de l'Observatori Fabra
          de Barcelona. Es converteix així en el juliol més càlid registrat a Catalunya.
        </p>
      </ConceptItem>
    </ScatterItem>

    <ScatterItem
      col="6 / 12"
      offsetY="20rem"
      mobileOffsetY="4.5rem"
      parallax={100}
      width="80%"
    >
      <p>
        La situació que descriu la Teresa és habitual en aquesta part del Besòs
        i el Maresme, amb grans blocs antics, plens de pisos petits i mal
        aïllats. Infraestructures obsoletes pel que requereix la situació
        climàtica actual.
        <br /><br />
      </p>
    </ScatterItem>

    <ScatterItem
      col="1 / 12"
      offsetY="14rem"
      mobileOffsetY="2rem"
      parallax={300}
      width="30%"
    >
      <figure>
        <MediaPhoto
          src="/media/imgs/besos_13.webp"
          alt="Plaça amb alguns arbres entre blocs de pisos al Besòs i el Maresme, amb alguns veïns caminant amb bosses."
          ratio="6/4"
        />
      </figure>
    </ScatterItem>

    <ScatterItem
      col="7 / 12"
      offsetY="18rem"
      mobileOffsetY="2rem"
      parallax={400}
      width="100%"
    >
      <figure>
        <MediaPhoto src="/media/imgs/besos_14.webp" alt="Blocs de pisos al Besòs i el Maresme." ratio="6/4" />
      </figure>
    </ScatterItem>

    <ScatterItem
      col="2 / 12"
      offsetY="8rem"
      mobileOffsetY="2rem"
      parallax={400}
      width="36%"
    >
      <figure>
        <MediaPhoto src="/media/imgs/besos_06.webp" alt="Roba estesa fora de la finestra d’un baix, en un pis que dona al carrer al Besòs i el Maresme." ratio="4/3" />
      </figure>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter
    columns={2}
    air="sm"
    gap="6em"
    padY="1rem"
    rowGap="0rem"
    minHeight="380px"
  >
    <ScatterItem offsetY="2rem" parallax={200} width="100%">
      <p>
        La germana de la María de los Ángeles Bello té 66 anys i molts problemes
        de salut. Fa uns mesos va caure dins de casa i es va trencar el fèmur.
        S’ha passat un temps a l’hospital. Encara segueix allà, ara fent
        recuperació, però la María de los Ángeles diu que ja no camina, que li
        fa por tornar a caure. Elles viuen soles en un cinquè sense ascensor.
        “Tenim la Creu Roja, que els dimarts la baixa. Però com que ara té excés
        de pes, no sé si la poden baixar”. La María de los Ángeles sí que surt
        més habitualment. “Pujo i baixo de mil maneres diferents. El carro [de
        la compra] el pujo d'esquena i quan arribo al tercer estic rebentada ja,
        ja no puc més, però què hi farem…” Té 70 anys i porta 52 vivint aquí.
        Van morir els seus pares i es van quedar elles dues, les dues germanes.
        “La vida s'ha de viure i la força s'ha de treure d'on sigui”.
        <br /><br />
      </p>
    </ScatterItem>

    <ScatterItem offsetY="2rem" parallax={200} width="100%">
      <p>
        L’Asun García Muñoz, membre de SOS Besòs, una organització de lluita
        veïnal que denuncia principalment els grans problemes d’aluminosi que
        tenen milers d’habitatges d’aquesta zona, explica que hi ha veïns que
        “han passat deu anys sense poder sortir de casa tret que hagi vingut una
        ambulància per a portar-los a l'hospital”. La María de los Ángeles i la
        seva germana es van instal·lar aire condicionat, però hi ha gent en
        situacions similars i sense possibilitat de refrigeració. I d’altres que
        tot i tenir aire, sovint no el poden fer servir perquè no poden fer
        front a les despeses.
        <br /><br />
      </p>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter
    columns={12}
    air="sm"
    padY="4rem"
    rowGap="1rem"
    // minHeight="640px"
  >
    <ParallaxDecor
      slot="decor"
      src=""
      width="42rem"
      top="-2rem"
      left="28%"
      rate={20}
      trimBottom="offset"
    />
    <ScatterItem
      col="8 / 12"
      offsetY="-4rem"
      mobileOffsetY="-3rem"
      parallax={300}
      width="90%"
      trimBottom="offset"
    >
      <figure>
        <MediaPhoto
          src="/media/imgs/besos_04.webp"
          alt="Retrat de l’Emília, veïna del Besòs i el Maresme."
          ratio="3/4"
        />
      </figure>
    </ScatterItem>

    <ScatterItem
      col="8 / 12"
      offsetY="2rem"
      mobileOffsetY="1rem"
      parallax={300}
      width="32rem"
      mobileWidth="70%"
    >
      <MediaAudio
        src="media/audio/Emilia_besos.mp3"
        speaker="EMILIA CONTRERAS"
        label="Veïna del Besòs i el Maresme"
        durationHint="0:00"
        theme="light"
        transcript="En ser un baix, i, mira, li està tocant el sol tant per davant com per darrere, perquè és calor contínua. A més, amb humitat. Com que hi ha tanta humitat, si és calor, és més pronunciada i si és fred, també. El pis té 56 m². Ara som cinc: la meva filla dorm a la meva habitació, els meus germans dormen compartit, els meus pares a la seva habitació. Però són habitacions súper petites, tot petit. Són [pisos] molt vells i és horrible perquè no hi ha suficient espai. Quan hi ha l'onada de calor, per exemple aquesta última que ha vingut, ho hem encès un parell de dies [l'aire condicionat], però sinó tenim ventiladors. És a dir, no és allò de, ens aixequem, pum, i l'encenem. No. L'aire s'encén quan és onada de calor, la temperatura passa els trenta i escaig graus, i llavors s'encén i no tot el dia, quan és que no es pot aguantar. A la nit s'apaga i tirem dels ventiladors. I per a no tenir tota la nit els ventiladors encesos, dormim asfixiats de calor. És que les reformes que et demanen...és que la gent no té aquests diners. I a més són pisos amb molt de grau d'ocupació, també, i gent que no té recursos. És que és impossible, és inviable."
      />
    </ScatterItem>

    <ScatterItem
      col="1 / 12"
      offsetY="-44rem"
      mobileOffsetY="3rem"
      parallax={200}
      width="50%"
      trimBottom="offset"
    >
      <p>
        Mentre passegem pels carrerons de Palerm i baixem fins a Salern, una de
        les zones més vulnerables del barri, amb blocs antics, plens de petites
        finestres amb alguna roba estesa, de vegades places al centre on el
        veïnatge baixa amb les cadires, l’Asun m’explica que gràcies a la lluita
        de SOS Besòs s’ha aconseguit que s’hagin fet de moment deu proves pilot
        de reformes de pisos. Després de “molta lluita veïnal, i sobretot de les
        dones, aquí les que surten al carrer continuen sent les dones”, han
        aconseguit que la Generalitat de Catalunya posi diners. “Ara hi ha un
        pacte de 415 milions” amb un horitzó temporal d’entre 10 i 12 anys “i
        per fi es farà el barri sencer”. Es refereix a tots els edificis amb
        aluminosi. Compta que són prop de 4.800 pisos que s’han de rehabilitar
        per millorar l’estructura, l’accessibilitat i l’eficiència energètica.
        <br /><br />

        El de l’Asun és un dels habitatges de la prova pilot. Diu que a l’hivern
        ja no passa tant de fred, que ja no té les parets podrides com abans.
        Però després de les primeres onades de calor d’aquest any m’explica que
        la seva paret mitgera, “a partir del migdia, quan toca el sol, es
        comença a rostir. Quan dic rostir és que la toques i et cremes i quan
        passes pel costat desprèn foc”. Es pregunta per què encara que ara ja hi
        ha material aïllant en aquesta part, continua sent la més calenta de tot
        l'habitatge.
        <br /><br />
      </p>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter columns={12} air="sm" padY="0rem" rowGap="1rem">
    <ScatterItem
      offsetY="-3rem"
      mobileOffsetY="-6rem"
      parallax={400}
      width="40rem"
      trimBottom="offset"
    >
      <figure>
        <MediaPhoto
          src="/media/imgs/besos_10.webp"
          alt="Retrat de la Manuela, veïna del Besòs i el Maresme, a la finestra de casa seva, estenent roba."
          ratio="6/4"
        />
      </figure>
    </ScatterItem>

    <ScatterItem
      col=" 4/ 12"
      offsetY="0rem"
      mobileOffsetY="4rem"
      parallax={200}
      width="100%"
    >
      <p>
        Durant les onades de calor d’aquest juliol, les veïnes dels pisos antics
        i precaris passen el dia i les nits asfixiant-se. La Manuela Tarrason i
        la seva família no poden dormir. “La casa està a 33ºC, l’aigua freda
        surt calenta perquè les canonades s’escalfen”. A les nits es van dutxant
        per poder refrescar-se una mica, però és una situació “molt estressant”,
        diu.
      </p>
    </ScatterItem>

    <ScatterItem
      col="4 / 12"
      offsetY="-10rem"
      mobileOffsetY="1rem"
      parallax={300}
      width="70%"
      yPad="-2rem"
      mobileWidth="70%"
    >
      <MediaAudio
        src="/media/audio/Manuela_besos.mp3"
        speaker="MANUELA TARRASON"
        label="Veïna del Besòs i el Maresme"
        durationHint="0:00"
        theme="light"
        transcript="“Les nits estan sent horroroses. Si la casa en teoria hauria d'estar a 22 o 23 graus, la temperatura està a 33 tot el dia, amb el termòmetre de la meva habitació. L'aigua freda surt calenta perquè les canonades s'escalfen i surt l'aigua calenta encara que li dones al fred. No podem dormir. Estem tot el dia amb el ventilador les 24 hores. A les nits, entre hores i hores a la dutxa per a poder refrescar-nos i ficar-nos al llit una altra vegada, per la calor. Molt estressant.”"
      />
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter columns={12} air="xl" padY="0rem" rowGap="1rem">
    <ScatterItem
      col="4 / 12"
      offsetY="-2rem"
      parallax={400}
      width="60%"
      trimBottom="offset"
    >
      <figure>
        <MediaPhoto
          src="/media/imgs/besos_11.webp"
          alt="Pati de l'Escola Concepción Arenal, al barri del Besòs i el Maresme."
          ratio="6/4"
        />
      </figure>
    </ScatterItem>

    <ScatterItem
      col="7 / 12"
      offsetY="8rem"
      mobileOffsetY="2rem"
      parallax={200}
      width="100%"
      trimBottom="offset"
    >
      <p>
        Però la calor no només la pateixen a les cases. També a les escoles del
        barri. Han hagut de lluitar per aconseguir una climatització a l’alçada
        de la situació actual, per no morir de fred o de calor. Ho explica
        Begonya Parés, directora de l’escola Concepción Arenal, un centre d’alta
        complexitat que per fi aquest any ha pogut deixar enrere els ventiladors
        de peu i començar a fer classes amb aire condicionat. “El que passa és
        que després els nens i les nenes se’n va a casa i allò ja és un altre
        tema, perquè viuen famílies molt nombroses en espais molt petits sense
        ventilació”.
      </p>
    </ScatterItem>

    <ScatterItem
      col="2 / 12"
      offsetY="4rem"
      mobileOffsetY="2rem"
      parallax={300}
      width="40%"
      trimBottom="offset"
    >
      <figure>
        <MediaPhoto
          src="/media/imgs/besos_12.webp"
          alt="Retrat de la Begonya, directora de l’escola Concepció Arenal, al Besòs i el Maresme."
          ratio="3/4"
        />
      </figure>
    </ScatterItem>

    <ScatterItem
      col="7 / 12"
      offsetY="-20rem"
      mobileOffsetY="2rem"
      parallax={400}
      width="32rem"
      mobileWidth="70%"
      trimBottom="offset"
    >
      <MediaAudio
        src="/media/audio/Begonya_besos.mp3"
        speaker="BEGONYA PARES"
        label="Directora de l’escola Concepción Arenal"
        durationHint="0:00"
        theme="light"
        transcript="A causa del canvi climàtic, hem patit molta calor, moltíssim, fred també. Per la calor, deu fer quatre anys, ens van portar uns ventiladors, d'aquells de peu comprats segurament els més baratos que van trobar, perquè no van durar gran cosa. Però un ventilador no solucionava res [...] Tenim sol tot el dia a les aules. Vam entrar dins del Pla Clima de l'Ajuntament, que el Pla Clima és fred i calent, i van començar les obres, que han durat pràcticament més que la Sagrada Família. I deu fer cosa d'una setmana, quinze dies, els van engegar. O sigui, han trigat un any a funcionar. No funcionen tots, algun perd aigua, un altre no funcionava i estan esperant la garantia perquè el canviïn, un altre s'apaga...Però res a veure. Ara es pot treballar bé. I a més a més estan canviant les finestres. Ara podem dir que estem ben adequats a les temperatures. El que passa és que, clar, després els nens i les nenes se'n van a casa i allò ja és una altra cosa, perquè viuen famílies molt nombroses en espais molt petits, en algunes habitacions sense cap mena de ventilació. Clar, dormir quatre persones o cinc, en una habitació, amb aquestes condicions..."
      />
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter columns={12} air="xl" minHeight="18svh" mobilePadY="5rem 1rem">
    <ScatterItem col="1 / 12" offsetY="6em" parallax={0} width="100%">
      <h1>
        <ScrollReveal variant="blur" delay={10} duration={1600}>
          La calor mata
        </ScrollReveal>
      </h1>
    </ScatterItem>
  </LayoutScatter>

  <LayoutHeroFull
    scrim="bottom"
    scrimStrength={0.45}
    columns="45% 45%"
    minHeight="88svh"
    bgY="86%"
    bgScale="1"
    colAlign="center"
    mobileMinHeight="62svh"
    mobileBgX="38%"
    mobileBgY="85%"
    mobileBgScale="1"
  >
    <svelte:fragment slot="bg">
      <!-- <MediaPhoto src="/media/imgs/besos_15.webp" alt="" /> -->
      <MediaPhoto
        src="/media/imgs/raval_01_crop_min.webp"
        alt=""
        align="end"
        fit="contain"
      />
    </svelte:fragment>

    <svelte:fragment slot="left"></svelte:fragment>

    <svelte:fragment slot="right"></svelte:fragment>
  </LayoutHeroFull>

  <LayoutScatter
    columns={2}
    air="sm"
    gap="6em"
    padY="6rem"
    rowGap="0rem"
    minHeight="360px"
  >
    <ScatterItem offsetY="2rem" parallax={200} width="100%">
      <p>
        Un <a
          href="https://www.nature.com/articles/s41591-024-03452-2"
          target="_blank">estudi</a
        >
        publicat a la revista <em>Nature Medicine</em> a principis de 2025 estima que,
        en el pitjor escenari, sense adaptació al canvi climàtic, les morts relacionades
        amb la temperatura podrien superar els 2,3 milions a Europa entre 2015 i
        2099. Barcelona encapçalaria la llista de ciutats més afectades, amb més
        de 246.000 morts atribuïbles a la calor, per culpa d’una combinació de densitat
        urbana, vulnerabilitat demogràfica i l’efecte acumulatiu de les illes de
        calor urbanes.
      </p>

      <p>
        <a href="https://lab.300000.eu/calor/" target="_blank"
          >L’Atles de vulnerabilitat a la calor</a
        >, elaborat per trescientosmil i el Barcelona Supercomputing Centre,
        analitza unes altres variables i ofereix una visió diferent. Descriu que
        les ciutats que més patiran a Espanya seran les del sud, principalment a
        Andalusia. Tot i això, avisa que la capital catalana experimentarà un
        fort augment de les onades de calor. El 2050 hi haurà gairebé 54 dies
        més d’aquest tipus de situació meteorològica que els que hi havia el
        2000. La investigació destaca, també, que la baixa intensitat de
        vegetació constituirà el principal repte per la Barcelona del futur.
      </p>
    </ScatterItem>

    <ScatterItem offsetY="2rem" parallax={200} width="100%">
      <p>
        Però més enllà de les previsions, la situació actual és ja preocupant.
        L’últim <a
          href="https://www.aspb.cat/wp-content/uploads/2026/02/Mortalitat-atribuible-calor-Barcelona-2025.pdf"
          target="_blank">estudi</a
        >
        de l’Agència de Salut Pública de Barcelona diu que el 2025 “el risc de morir
        es va incrementar un 44% quan les temperatures van arribar al llindar de
        calor intensa, en comparació amb els dies de temperatures més confortables.
        Aquest increment va ser molt superior en dones (74%) que en homes (16%) i
        en persones grans (50%)”. Aquest informe estima que aquell any es van registrar
        370 morts atribuïbles a la calor a la capital catalana.
      </p>

      <p>
        Encara no hi ha dades definitives de tot el 2026, però fins a finals
        d'agost la mortalitat per calor ja s'ha triplicat respecte a l'any
        anterior: més de 1.300 persones han mort a la província de Barcelona
        aquest estiu a causa de les altes temperatures, segons el <a
          href="https://momo.isciii.es/panel_momo/"
          target="_blank"
          >Sistema de Monitoratge de la Mortalitat Diària (MoMo)</a
        > de l'Institut de Salut Carlos III.
      </p>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter
    columns={12}
    air="sm"
    minHeight="80svh"
    padY="0rem"
    mobilePadY="4em"
  >
    <ParallaxDecor
      slot="decor"
      src="/media/grafics/grafics_portada_06_min.webp"
      width="42rem"
      top="-2rem"
      left="28%"
      rate={20}
    />

    <ScatterItem
      col="1 / 12"
      offsetY="2rem"
      mobileOffsetY="-4rem"
      parallax={400}
      width="30%"
      trimBottom="offset"
    >
      <h4>
        <ScrollReveal variant="blur" delay={0} duration={600}>
          La calor mata, però a Barcelona—i a molts altres llocs—, no mata a
          tothom per igual.
          <br /> <br />
        </ScrollReveal>
        <AnimTitle
          text="On vius i com vius poden convertir-se en factors de risc quan el canvi climàtic amplifica les discriminacions de la ciutat."
          tag="h4"
          variant="stagger"
          staggerMs={80}
          duration={200}
          delay={300}
        />
      </h4>
    </ScatterItem>

    <ScatterItem
      col="7 / 12"
      offsetY="2rem"
      mobileOffsetY="2rem"
      parallax={500}
      trimBottom="offset"
    >
      <ScrollReveal variant="fade" delay={300} duration={1200}>
        <figure>
          <MediaLoop
            src="/media/vid/broll_besos_i_maresme_min.mp4"
            poster="/media/imgs/posters/broll_besos_i_maresme_min.webp"
            alt="Carrer interior per a vianants d’un bloc d’edificis sota el sol al Besòs i el Maresme, amb dues veïnes caminant al fons."
            ratio="16/9"
          />
        </figure>
      </ScrollReveal>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter
    columns={12}
    air="xl"
    padY="0rem"
    rowGap="1rem"
    minHeight="70rem"
  >
    <ParallaxDecor
      slot="decor"
      src="/media/grafics/grafics_portada_09_min.webp"
      width="40rem"
      top="4rem"
      left="24rem"
      rate={180}
      opacity={0.95}
      z={-1}
    />

    <ScatterItem col="1 / 12" offsetY="-2rem" parallax={400} width="100%">
      <h1>
        <AnimTitle
          text="Lluita veïnal"
          tag="h1"
          variant="stagger"
          staggerMs={200}
          duration={300}
          delay={10}
        />

        <ScrollReveal variant="blur" delay={100} duration={600}>
          <strong class="highlight-text">contra la calor</strong>
        </ScrollReveal>
      </h1>
    </ScatterItem>

    <ScatterItem col="6 / 12" offsetY="4rem" parallax={200} width="100%">
      <p>
        Dins de l'asfixiant barri del Raval, al casc antic de la ciutat, un oasi
        ofereix un respir. Es tracta d’una zona verda autogestionada, construïda
        i mantinguda pels veïns. El 2014, desenes de residents van ocupar un
        solar abandonat a prop del lloc on la policia havia matat un veí, i hi
        van establir un espai comunitari que porta el seu nom: Àgora Juan Andrés
        Benítez. Sis agents dels Mossos d'Esquadra van ser condemnats per
        homicidi imprudent i sentenciats a dos anys de presó.
      </p>
    </ScatterItem>

    <ScatterItem col="1 / 12" offsetY="16rem" parallax={200} width="30%">
      <p>
        Des d'aleshores s'ha convertit en un espai lliure amb una vegetació
        frondosa que refresca l'ambient, purifica l'aire i nodreix la
        biodiversitat. Un lloc de trobada i de cures.
      </p>
    </ScatterItem>

    <ScatterItem
      col="1 / 12"
      offsetY="22rem"
      parallax={240}
      width="30%"
      mobileWidth="70%"
      trimBottom="offset"
    >
      <MediaAudio
        src="media/audio/Mujeres_Agora_espai.mp3"
        speaker="Veïnes de l'Agora"
        label=""
        durationHint="0:00"
        theme="light"
        transcript="“És molt més fàcil relacionar-te a través de l'Àgora que al carrer o en altres llocs. <br/>O en els bars. <br/>És un espai de trobada que facilita molt la convivència veïnal en tot el barri. <br/> És que és bonic venir a l'Àgora. No és un banc d'un carrer amb la calor. Aquí no hi ha bar, però tu et vens amb una cervesa i amb un entrepà, quedes amb algú, xerres, arregles el que hagis de parlar i passes una estona, i sempre trobaràs gent. O faràs noves relacions.”"
      />
    </ScatterItem>

    <ScatterItem col="6 / 12" offsetY="2rem" parallax={300} width="100%" trimBottom="offset">
      <MediaLoop
        src="/media/vid/mujeres_agora_v2_min.mp4"
        poster="/media/imgs/posters/mujeres_agora_v2_min.webp"
        alt="Vídeo retrat de tres veïnes assegudes a una taula de l’Àgora del Raval, sota l’ombra, envoltades de plantes."
        ratio="16/9"
      />
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter columns={12} air="sm" padY="0rem" rowGap="1rem" minHeight="58svh">
    <ScatterItem col="6 / 12" offsetY="2rem" parallax={200} width="100%" trimBottom="offset">
      <p>
        “És un espai comunitari que fomenta la cohesió social. Necessitem aquest
        tipus d'espais al barri”, diu la Margarita Hernández, asseguda en una
        taula de l’Àgora, rodejada de plantes. Ella és veïna del Raval i membre
        d’aquest espai que cuida tota la comunitat. També n’és membre l’Isa
        Fernández Cruces, asseguda a la mateixa taula. S’uneix a la conversa i,
        mirant a la tercera integrant del grup, l’Ana Maria Bovino, membre de
        Putas Indignadas, li dedica un somriure i afegeix que és gràcies a ella
        que “si mires qualsevol arbre, qualsevol planta, la veus exuberant i
        preciosa”.
      </p>
    </ScatterItem>

    <ScatterItem
      col="6 / 12"
      offsetY="2rem"
      parallax={240}
      width="80%"
      mobileWidth="70%"
      trimBottom="offset"
    >
      <MediaAudio
        src="media/audio/Mujeres_Agora_plantes.mp3"
        speaker="Veïnes de l'Agora"
        label=""
        durationHint="0:00"
        theme="light"
        transcript="Això s'ha convertit, amb el pas del temps, en un jardí espectacular, perquè l'Ana té una mà a més per a les plantes, per a tot, aquí creix tot. Això era una terra que ens deien que estava molt contaminada, i aquí si tu mires qualsevol arbre, qualsevol planta que vegis, la veuràs exuberant i preciosa. Això s'ha convertit en un lloc d'acollida per a molta gent."
      />
    </ScatterItem>

    <ScatterItem
      col="1 / 12"
      offsetY="-28rem"
      parallax={600}
      width="36%"
      align="start"
      trimBottom="offset"
    >
      <figure>
        <MediaPhoto
          src="/media/imgs/raval_19.webp"
          alt="Plantes diverses i testos de l’Àgora del Raval."
          ratio="4/3"
          width="100%"
          fit="contain"
        />
      </figure>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter columns={2} air="lg" gap="8rem" padY="0em" minHeight="70svh">
    <ScatterItem offsetY="-2rem" mobileOffsetY="-4rem" parallax={400} width="80%" trimBottom="offset">
      <figure>
        <MediaPhoto
          src="/media/imgs/raval_20.webp"
          alt="Pati de l’Àgora del Raval amb taules, cadires i plantes sota una malla d’ombra."
          ratio="4/3"
          width="100%"
          fit="contain"
        />
      </figure>

      <p>
        <br/><br/>
        Aquest any, l’Àgora ha preparat al voltant de 16.000 àpats gratuïts o de
        baix cost. Així cobreix les mancances institucionals: combat l'aïllament
        i la desatenció sistèmica, proporciona cura infantil, educació ambiental,
        informació sanitària, i un refugi segur per als residents més discriminats
        del Raval, com ho són els migrants en situació no regularitzada, persones
        en situació de carrer, treballadores sexuals, i famílies de baixos ingressos.
      </p>
    </ScatterItem>

    <ScatterItem offsetY="4rem" parallax={400} width="90%" align="end">
      <figure>
        <MediaPhoto
          src="/media/imgs/raval_09.webp"
          alt="Façana exterior de l’Àgora del Raval, amb murals pintats i branques d’arbres que sobresurten."
          ratio="4/3"
          width="100%"
          fit="contain"
        />
      </figure>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter columns={3} air="lg" gap="8rem" padY="0em">
    <ScatterItem width="100%" align="center" parallax={100} offsetY="0rem" mobileOffsetY="-6rem" >
      <MediaPhoto
        src="/media/imgs/raval_10.webp"
        alt="Veïna al jardí de l’Àgora del Raval, amb un mural pintat a la paret del darrere."
        ratio="9/16"
        width="20vw"
        fit="contain"
      />
    </ScatterItem>

    <ScatterItem width="100%" align="center" parallax={240} offsetY="0rem" mobileOffsetY="-7rem" >
      <MediaPhoto
        src="/media/imgs/raval_03.webp"
        alt="Veïna al jardí de l’Àgora del Raval mirant el cel."
        ratio="9/16"
        width="20vw"
        fit="contain"
      />
    </ScatterItem>
    <ScatterItem width="10vh" align="center" parallax={90}></ScatterItem>
  </LayoutScatter>

  <LayoutScatter
    columns={12}
    air="xl"
    padY="0rem"
    rowGap="2rem"
    minHeight="40svh"
  >
    <ScatterItem col="7 / 12" offsetY="0rem" mobileOffsetY="-4rem" parallax={200} width="100%">
      <p>
        Ara, l'espai es troba sota amenaça de desnonament. El seu propietari és
        la Sareb, l'anomenat «banc dolent» d'Espanya, creat arran de la crisi
        financera per fer-se càrrec dels actius immobiliaris tòxics de les
        entitats rescatades. El veïnat continua lluitant per aquest pulmó verd i
        espai de refugi, però només el temps dirà si aconseguiran sobreviure a
        la pressió urbanística.
      </p>
    </ScatterItem>

    <ScatterItem
      col="7 / 12"
      offsetY="4rem"
      parallax={240}
      width="80%"
      mobileWidth="70%"
    >
      <MediaAudio
        src="media/audio/Mujeres_Agora_influeix.mp3"
        speaker="Veïnes de l'Agora"
        label=""
        durationHint="0:00"
        theme="light"
        transcript="“No entenen per què ens obstinem que l'Àgora continuï. Perquè és com una ocupació, perquè ja heu gaudit bastant, ja està... <br/>I no s'adonen del que significa l'Àgora. Arran de tenir aquest espai, com influeix en tot el que és el barri, en coses molt diferents. <br/>Estem molt mancats d'espais on poder desenvolupar, perquè les institucions estan en contra, aquest barri està súper maltractat.”"
      />
    </ScatterItem>

    <ScatterItem col="2 / 12" offsetY="-10rem" mobileOffsetY="2rem"  parallax={400} width="40%">
      <figure>
        <MediaPhoto
          src="/media/imgs/raval_04.webp"
          alt="Cartells enganxats al mur de l’Àgora del Raval que diuen: “L’Àgora es queda, a Barcelona, a les nostres vides”."
          ratio="4/3"
          width="100%"
          fit="contain"
        />
      </figure>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter
    columns={12}
    air="smxl"
    padY="0rem"
    rowGap="1rem"
    minHeight="84svh"
  >
    <ParallaxDecor
      slot="decor"
      src="/media/grafics/grafics_portada_10_min.webp"
      width="51rem"
      top="-5rem"
      mobileTop="5rem"
      left="68rem"
      rate={180}
      opacity={0.95}
      z={-1}
    />
    <ScatterItem
      col="1 / 12"
      offsetY="2rem"
      mobileOffsetY="8rem"
      parallax={400}
      width="100%"
    >
      <h1>
        <AnimTitle
          text="Respostes polítiques per a afrontar"
          tag="h1"
          variant="stagger"
          staggerMs={100}
          duration={120}
          delay={0}
        />

        <ScrollReveal variant="blur" delay={200} duration={600}>
          <strong class="highlight-text"
            >els reptes urbanístics i climàtics</strong
          >
        </ScrollReveal>
      </h1>
    </ScatterItem>

    <ScatterItem col="1 / 12" offsetY="8rem" parallax={200} width="40%">
      <p>
        La Carmen Rochi Martínez va néixer al Raval fa 89 anys. Ara ve tots els
        dies al Casal Municipal de gent gran Josep Trueta,al barri, per jugar
        amb les amigues al buraco, un joc de taula originari de l’Uruguai. A
        casa seva no té aire condicionat, té ventiladors, i com que viu en un
        àtic, diu que s’escalfa bastant. Aquí al casal, un refugi climàtic amb
        refrigeració, s’està millor, tot i que sempre porta un mocador al coll
        per no agafar fred. “Antigament tanta calor no feia, no teníem ni
        ventiladors ni res a casa”, diu la Carmen mentre col·loca les fitxes del
        joc. Quan es va casar es va mudar al Poblenou i recorda que allà
        s’estava més fresc. “Aquí està tot més tancat”, diu, en referència als
        carrers estrets i les petites places del Raval.
      </p>
    </ScatterItem>

    <ScatterItem
      col="6 / 12"
      offsetY="4rem"
      mobileOffsetY="4rem"
      parallax={400}
      width="100%"
    >
      <figure>
        <MediaLoop
          src="/media/vid/broll_casal_gent_gran_v2_min.mp4"
          poster="/media/imgs/posters/broll_casal_gent_gran_v2_min.webp"
          alt="Dones assegudes a l’interior del casal de barri del Raval, jugant a dòmino."
          ratio="16/9"
        />
      </figure>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter
    columns={2}
    air="sm"
    padY="0rem"
    mobilePadY="0rem"
    rowGap="1em"
  >
    <ScatterItem
      offsetY="-18em"
      mobileOffsetY="-10rem"
      parallax={300}
      width="70%"
    >
      <figure>
        <MediaPhoto
          src="/media/imgs/raval_14.webp"
          alt="Fitxes de dòmino d’una dona a l’interior del casal de barri del Raval."
          ratio="9/16"
          width="100%"
          fit="contain"
        />
      </figure>
    </ScatterItem>

    <ScatterItem offsetY="2rem" mobileOffsetY="-18rem" parallax={200} width="60%">
      <figure>
        <MediaPhoto
          src="/media/imgs/casal_02.webp"
          alt="Dona mirant les seves fitxes de dòmino a l’interior del casal de barri del Raval."
          ratio="9/16"
          width="100%"
          fit="contain"
        />
      </figure>
    </ScatterItem>
  </LayoutScatter>

  <LayoutD sectionTitle="" sectionIntro="" annotations={RESPOSTES_ANNOTATIONS}>
    <svelte:fragment slot="narrative" let:activeIdx>
      <p>
        La ciutat ha desplegat una xarxa de més de 500 refugis climàtics, que
        inclouen equipaments com biblioteques, centres cívics o parcs, on
        protegir-se de la calor extrema. Aquests punts en mostren la distribució
        per tot Barcelona.
      </p>
      <p>
        L'altra gran resposta és l'arbrat. Cada punt és un arbre de la ciutat,
        de carrer, de zona verda o de parc, amb un tipus de color diferent
        segons la seva categoria. La infraestructura verda és desigual: hi ha
        barris amb bona cobertura i d'altres gairebé pelats.
      </p>
      {#if RESPOSTES_ANNOTATIONS[activeIdx]?.layer === "density"}
        <!-- Density steps (bs4/bs5): swap the IVAC legend for a density one -->
        <div class="ivac-legend" aria-label="Llegenda densitat">
          <p class="ivac-legend__title">Densitat (hab./km²)</p>
          {#each DENSITY_LEGEND as bucket}
            <div class="ivac-legend__item ivac-legend__item_static">
              <span
                class="ivac-legend__swatch"
                style="background: {bucket.color}"
              ></span>
              <span class="ivac-legend__range">{bucket.range}</span>
              <span class="ivac-legend__label">{bucket.label}</span>
            </div>
          {/each}
          <LegendSource source={LEGEND_SOURCES.densitat} />
        </div>
      {:else if RESPOSTES_ANNOTATIONS[activeIdx]?.layer === "renda"}
        <!-- Income steps (bs6/bs7): swap the IVAC legend for a renda one -->
        <div class="ivac-legend" aria-label="Llegenda renda">
          <p class="ivac-legend__title">€/Unitat de consum</p>
          {#each RENDA_LEGEND as bucket}
            <div class="ivac-legend__item ivac-legend__item_static">
              <span
                class="ivac-legend__swatch"
                style="background: {bucket.color}"
              ></span>
              <span class="ivac-legend__range">{bucket.range}</span>
              <span class="ivac-legend__label">{bucket.label}</span>
            </div>
          {/each}
          <LegendSource source={LEGEND_SOURCES.renda} />
        </div>
      {:else if RESPOSTES_ANNOTATIONS[activeIdx]?.layer === "green"}
        <!-- Point-layer steps (rsp1–rsp4): refugis marker + trees by category -->
        <div class="ivac-legend" aria-label="Llegenda arbrat i refugis">
          {#if RESPOSTES_ANNOTATIONS[activeIdx]?.showRefugis}
            <div class="ivac-legend__item ivac-legend__item_static">
              <span
                class="ivac-legend__swatch"
                style="background: {REFUGI_COLOR}; border-radius: 50%"
              ></span>
              <span class="ivac-legend__label">Refugi climàtic</span>
            </div>
            <!-- Each block keeps its OWN credit: the two LEGEND_SOURCES entries
                 share a label but point at different datasets (refugis vs
                 arbrat-zona), so collapsing them would drop a real link. -->
            <LegendSource source={LEGEND_SOURCES.refugi} />
          {/if}
          {#if RESPOSTES_ANNOTATIONS[activeIdx]?.showTrees}
            <p class="ivac-legend__title">Arbrat (categoria)</p>
            <!-- Stacked, not columned: the categories are a LINEAR size scale
                 (1a magnitud → exemplar) and read as a ramp only in one column.
                 Client request — do not grid these. -->
            {#each TREE_LEGEND as bucket}
              <div class="ivac-legend__item ivac-legend__item_static">
                <span
                  class="ivac-legend__swatch"
                  style="background: {bucket.color}"
                ></span>
                <span class="ivac-legend__label">{bucket.label}</span>
              </div>
            {/each}
            <LegendSource source={LEGEND_SOURCES.arbrat} />
          {/if}
        </div>
      {:else}
        <div class="ivac-legend" aria-label="Llegenda IVAC">
          <p class="ivac-legend__title">Puntuació IVAC</p>
          {#each IVAC_BUCKETS as bucket, i}
            <div
              class="ivac-legend__item"
              class:is-active={RESPOSTES_ANNOTATIONS[
                activeIdx
              ]?.highlight?.includes(i)}
            >
              <span
                class="ivac-legend__swatch"
                style="background: {bucket.color}"
              ></span>
              <span class="ivac-legend__range">{bucket.range}</span>
              <span class="ivac-legend__label">{bucket.label}</span>
            </div>
          {/each}
          <LegendSource source={LEGEND_SOURCES.ivac} />
        </div>
      {/if}
    </svelte:fragment>
  </LayoutD>

  <LayoutScatter
    columns={12}
    air="sm"
    padY="1rem"
    rowGap="2rem"
    minHeight="80svh"
  >
    <ScatterItem
      col="1 / 12"
      offsetY="10rem"
      mobileOffsetY="8rem"
      parallax={400}
      width="100%"
    >
      <h1>
        <AnimTitle
          text="Una transició complicada"
          tag="h1"
          variant="stagger"
          staggerMs={200}
          duration={300}
          delay={10}
        />
      </h1>
    </ScatterItem>

    <ParallaxDecor
      slot="decor"
      src="/media/grafics/grafics_portada_10_min.webp"
      width="58rem"
      top="-4rem"
      mobileTop="4rem"
      left="72rem"
      rate={180}
      opacity={0.95}
      z={-1}
    />

    <ScatterItem col="1 / 12" offsetY="16rem" parallax={200} width="40%">
      <p>
        El Roberto Alarcón seu en un banc de la Rambla Prim, sota l’ombra dels
        arbres. Aquest és el pulmó verd del Besòs i el Maresme. El Roberto está
        concentrat amb el mòbil, però va aixecant la mirada de tant en tant per
        controlar el seu fill, l’Adrián, de quatre anys, que juga a prop. “És
        intensa la calor perquè no tinc aire condicionat i quan encens els
        ventiladors surt aire calent”, diu. Parla de les dificultats de
        sobreviure a casa seva en aquesta època de l’any. El nen també es passa
        el dia suant, per això quan poden baixen aquí a refrescar-se, o van a la
        platja, a algun parc, o a la piscina municipal del barri. Viu amb la
        seva dona i l’Adrián en un pis petit i ho passen malament: “No es pot
        dormir ni amb ventilador”.
      </p>
    </ScatterItem>

    <ScatterItem col="6 / 12" offsetY="0rem" mobileOffsetY="4rem" parallax={400} width="70%">
      <figure>
        <MediaLoop
          src="/media/vid/verde besos cuadrado_min.mp4"
          poster="/media/imgs/posters/verde_besos_cuadrado_min.webp"
          alt="Veí del Besòs i el Maresme caminant per un passadís d’arbres en un parc, seguint el seu fill petit."
          ratio="1/1"
        />
      </figure>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter
    columns={2}
    air="sm"
    gap="10em"
    padY="0rem"
    rowGap="0rem"
    minHeight="300px"
  >
    <ScatterItem offsetY="2rem" parallax={200} width="100%">
      <p>
        Les temperatures a Barcelona ja han augmentat 1,5 graus respecte a l'era
        preindustrial, segons les <a
          href="https://ajuntament.barcelona.cat/premsa/2025/06/26/pla-calor-lestrategia-de-barcelona-cap-a-la-ciutat-resilient-de-2035/#:~:text=Barcelona%20ja%20ha%20superat%20l%E2%80%99augment%20d%E2%80%991%2C5%20graus%20de%20temperatura%20respecte%20a%20l%E2%80%99era%20preindustrial%20i%20les%20projeccions%20apunten%20que%20aquest%20augment%20continuar%C3%A0%20produint%2Dse%20i%20agreujant%2Dse.%20I%20no%20nom%C3%A9s%20s%E2%80%99associa%20a%20onades%20de%20calor%2C%20sin%C3%B3%20a%20per%C3%ADodes%20amb%20calor%20intensa%20sostinguda%20durant%20dies%20o%20setmanes"
          tarrget="_blank">dades</a
        >
        de l’Ajuntament, i les projeccions a futur no són esperançadores. A finals
        de segle, les màximes podrien incrementar-se 4 °C de mitjana, arribant a
        superar els 42 °C en algunes zones de l'interior de la ciutat. Ho pronostica
        un
        <a
          href="https://www.uab.cat/web/sala-de-premsa-icta-uab/detall-noticia/barcelona-podria-patir-onades-de-calor-fins-a-6-c-mes-intenses-a-finals-de-segle-1345813167532.html?cid=1345813167532&d=Touch&detid=1345960801364&pagename=ICTA%2FPage%2FTemplatePageNoticiaWebDetalle_WAI"
          target="_blank">estudi</a
        > que l’Institut de Ciència i Tecnologia Ambientals de la Universitat Autònoma
        de Barcelona (ICTA-UAB) va publicar el 2025.
      </p>
    </ScatterItem>

    <ScatterItem offsetY="2rem" mobileOffsetY="2rem" parallax={200} width="100%">
      <p>
        En aquest nou escenari climàtic, l'arbrat juga un paper clau, perquè
        mitiga la calor, millora la salut pública (depura l'aire en eliminar
        contaminants atmosfèrics) i augmenta el confort urbà (perquè crea llocs
        saludables d'oci a l'espai públic). Segons una <a
          href="https://link.springer.com/article/10.1186/s13750-021-00226-y"
          target="_blank">revisió sistemàtica</a
        > de 308 estudis científics, les zones verdes urbanes són, de mitjana, 1,6
        °C més fresques que les àrees sense arbres.
      </p>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter columns={12} air="sm" padY="0em" rowGap="1rem" minHeight="50svh">
    <ScatterItem col="1 / 12" offsetY="0rem" parallax={400} width="36%" trimBottom="offset">
      <figure>
        <MediaLoop
          src="/media/vid/poblenou_min.mp4"
          poster="/media/imgs/posters/poblenou_min.webp"
          alt="Dones grans assegudes en un banc al barri del Poblenou."
          ratio="1/1"
        />
      </figure>
    </ScatterItem>

    <ScatterItem col="7 / 12" offsetY="-24rem" mobileOffsetY="4rem" parallax={200} width="100%" trimBottom="offset">
      <p>
        El <a
          href="https://ajuntament.barcelona.cat/espaisverds/sites/default/files/2024-10/Pla-director-arbrat-barcelona-CA_0.pdf"
          target="_blank">Pla Director de l'Arbrat de Barcelona</a
        >, amb vigència fins al 2037, preveu ampliar la superfície verda de la
        ciutat i fer-la més resistent a les plagues i al canvi climàtic. Un dels
        reptes que estableix aquest full de ruta de l’Ajuntament és augmentar un
        5% l'arbrat per a arribar a cobrir gairebé un terç de la superfície
        urbana i aconseguir que el 40% de les espècies estiguin adaptades al
        canvi climàtic, en comptes del 30% actual. També vol un millor equilibri
        entre les diferents espècies. Segons les
        <a
          href="https://portaldades.ajuntament.barcelona.cat/ca/microdades/27b3f8a7-e536-4eea-b025-ce094817b2bd"
          target="_blank">dades</a
        > de l’Ajuntament, actualment hi ha prop de 152.000 arbres a la ciutat, de
        13 espècies principals. Gairebé el 30% són plàtans d'ombra. El consistori
        pretén posar fi a aquest monopoli. No vol que cap espècie superi el 15%.
      </p>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter
    columns={2}
    air="sm"
    gap="6em"
    padY="0rem"
    rowGap="0rem"
    minHeight="320px"
  >
    <ScatterItem offsetY="2rem" mobileOffsetY="-3rem" parallax={200} width="100%">
      <p>
        Però l’eina principal no pot ser la tala massiva, perquè suposaria un
        problema logístic, amb nombrosos talls de carrers, i econòmic, per la
        gran inversió. El que es fa, principalment, és esperar que morin els
        arbres o aprofitar grans projectes de remodelació urbana. Ho explica
        Pere de Mas, coordinador executiu d'arbrat de l'Ajuntament de Barcelona.
        Com a exemple, de Mas diu que en els últims 15 anys el percentatge dels
        plàtans d’ombra només s'ha aconseguit reduir al voltant d'un 3%, lluny
        del 15% necessari.
      </p>
    </ScatterItem>

    <ScatterItem offsetY="2rem" parallax={200} width="100%">
      <p>
        És a dir, complir els objectius del Pla Director no està resultant
        fàcil. El coordinador executiu d'arbrat explica que, a més dels
        obstacles econòmics i logístics, no poden començar a plantar moltes
        espècies de clima molt càlid, “perquè continuem tenint hiverns de tant
        en tant freds”. I encara que volguessin, l'escassetat ho impediria,
        perquè els vivers d'Europa estan molt especialitzats en arbres de clima
        fred, i “productors de clima càlid n’hi ha pocs”, afegeix.
      </p>
    </ScatterItem>
  </LayoutScatter>

  <LayoutScatter
    columns={12}
    air="sm"
    padY="0rem"
    rowGap="1rem"
    minHeight="80svh"
  >
    <ScatterItem col="7 / 12" offsetY="6rem" mobileOffsetY="-3rem" parallax={200} width="100%">
      <p>
        La Marta—que prefereix no donar el seu cognom— seu en un altre banc
        també a la Rambla Prim, una mica més amunt d’on estava jugant l’Adrián.
        “Mira que fresquet aquí, quina brisa”, em diu. “Quan es mouen els
        arbres, et bufen com un ventilador”. Té 73 anys i abans vivia a
        Montjuïc, però fa no gaire es va haver de mudar aquí “perquè és el més
        barat que vaig trobar”, explica. Comparteix un pis petit amb dues
        persones més, cadascú en una habitació. “L'experiència d'haver viscut en
        situacions pitjors t'anima a acomodar-te a aquest tipus de vida el temps
        que et queda”, em diu mirant-me amb una mena de resignació i tristesa.
      </p>
    </ScatterItem>

    <ScatterItem
      col="1 / 12"
      offsetY="-20rem"
      mobileOffsetY="4rem" 
      parallax={400}
      width="36%"
      align="start"
      trimBottom="offset"
    >
      <figure>
        <!-- <MediaLoop src="/media/vid/poblenou_min.mp4" alt="" ratio="1/1" /> -->
        <MediaLoop
          src="/media/vid/broll_cobertura_verde_v2_min.mp4"
          poster="/media/imgs/posters/broll_cobertura_verde_v2_min.webp"
          alt="Vídeo de la llum del sol entrant entre les fulles d’un arbre."
          ratio="1/1"
        />
      </figure>
    </ScatterItem>

      <ScatterItem
      col="1 / 12"
      offsetY="0"
      mobileOffsetY="0" 
      parallax={0}
      width="100%"
      minHeight="20svh"
      
    >
    <p></p>
   
    </ScatterItem>
    
  </LayoutScatter>

  <!-- ══════════════════════════════════════════════════════════
     FOOTER
══════════════════════════════════════════════════════════ -->
  <ArticleFooter logoSrc="" logoAlt="">
    <!-- Sobre aquest projecte ─────────────────────────────────── -->
    <svelte:fragment slot="about">
      <p>
        “La Barcelona que bull: històries de lluita contra la calor“ és una
        investigació periodística sobre la discrimació urbanística que pateix la
        població més vulnerable a la calor extrema provocada pel canvi climàtic.
      </p>
      <p>
        El projecte combina reportatge de camp, entrevistes en profunditat, i
        anàlisis i visualització de dades. Ha estat possible gràcies als <em
          >Premis Montserrat Roig 2025</em
        >, en la categoria de periodisme de recerca en l'àmbit dels drets
        socials i l'acció social, convocats per l'Ajuntament de Barcelona.
      </p>
    </svelte:fragment>

    <!-- Reportatges relacionats ───────────────────────────────────────────────── -->
    <svelte:fragment slot="credits">
      <dl>
        <dt>
          <a
            href="https://www.elperiodico.com/es/barcelona/20260629/raval-barrio-barcelona-vulnerable-altas-131918771"
            target="_blank"
            ><em
              >Por qué el Raval es el barrio de Barcelona más vulnerable a las
              altas temperaturas</em
            ></a
          >
        </dt>
        <dd>El Periódico</dd>

        <dt>
          <a
            href="https://www.elperiodico.com/es/barcelona/20260509/arboles-tendra-barcelona-futuro-129968522"
            target="_blank"
            ><em>¿Qué árboles tendrá la Barcelona del futuro?</em></a
          >
        </dt>
        <dd>El Periódico</dd>

        <dt>
          <a
            href="https://www.aljazeera.com/features/2026/7/31/inside-barcelonas-most-sweltering-neighbourhood-el-raval"
            target="_blank"
            ><em>Inside Barcelona’s most sweltering neighbourhood: El Raval</em
            ></a
          >
        </dt>
        <dd>Al Jazeera</dd>
      </dl>
    </svelte:fragment>

    <!-- Agraïments ────────────────────────────────────────────── -->
    <svelte:fragment slot="acknowledgements">
      <p>
        Volem agrair la col·laboració de les veïnes i veïns del Raval i del
        Besòs i el Maresme, l’assessorament de Col·lectiu Punt 6,
        l’acompanyament i els coneixements de SOS Besòs, de l’Àgora Juan Andrés
        Benítez, i de totes les persones que han volgut compartir les seves
        experiències. També un agraïment a l'Arxiu Municipal de Barcelona per
        facilitar l'accés al fons fotogràfic, i a l’Institut Metròpoli pels
        aclariments sobre la metodologia de l'IVAC.
      </p>
    </svelte:fragment>

    <!-- Dades ────────────────────────────────────────────── -->
    <svelte:fragment slot="dades">
      <p>
        Consulta el codi i els conjunts de dades processades al nostre <a href="https://github.com/darredondort/laciutatquebull" target="_blank">repositori de GitHub</a>.
      </p>
    </svelte:fragment>

    <!-- Colophon (optional override) ──────────────────────────── -->
    <svelte:fragment slot="colophon">
      <span
        >© Alicia Fàbregas · Amb el suport de Premis Montserrat Roig 2025
        (Ajuntament de Barcelona)</span
      >
      <span>Publicat el setembre de 2026</span>
    </svelte:fragment>
  </ArticleFooter>
</article>

<style>
  a {
    color: rgba(0, 0, 0, 1);
  }
  /* ── Map backdrop ── */
  .map-backdrop {
    position: fixed;
    inset: 0;
    z-index: 0;
    transition: opacity 0.6s ease;
    pointer-events: none;
  }

  .map-container {
    width: 100%;
    height: 100%;
  }

  /* ── Map-data loading indicator (hero top-left) ── */
  .map-loader {
    position: fixed;
    top: 1.15rem;
    left: 1.15rem;
    z-index: 50;
    display: flex;
    flex-direction: column;
    gap: 0.42rem;
    pointer-events: none;
  }
  .map-loader__track {
    width: 132px;
    height: 3px;
    background: rgba(0, 0, 0, 0.12);
    border-radius: 3px;
    overflow: hidden;
  }
  .map-loader__bar {
    height: 100%;
    background: var(--gold, #d7a50e);
    border-radius: 3px;
    transition: width 0.35s ease;
  }
  .map-loader__text {
    font-family: var(--font-display, "Lato", sans-serif);
    font-size: 0.6rem;
    font-weight: 700;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    color: var(--text-muted, rgba(0, 0, 0, 0.5));
  }

  /* ── Shared map hover tooltip ── */
  .map-tooltip {
    position: fixed;
    z-index: 60;
    transform: translate(16px, -50%); /* sit to the right of the cursor */
    pointer-events: none;
    background: rgba(20, 18, 14, 0.93);
    color: #fff;
    padding: 0.42rem 0.62rem;
    border-radius: 5px;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.32);
    max-width: 16rem;
  }
  .map-tooltip__title {
    display: block;
    font-family: var(--font-display, "Lato", sans-serif);
    font-size: 0.86rem;
    font-weight: 800;
    letter-spacing: -0.01em;
  }
  .map-tooltip__sub {
    display: block;
    margin-top: 0.1rem;
    font-family: var(--font-body, "Bitter", serif);
    font-size: 0.68rem;
    opacity: 0.82;
  }
  .map-tooltip__id {
    display: block;
    margin-top: 0.18rem;
    font-family: var(--font-display, "Lato", sans-serif);
    font-size: 0.58rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    opacity: 0.55;
  }
  /* free third line (sentence-case, e.g. refugi "Creat el 2024") */
  .map-tooltip__meta {
    display: block;
    margin-top: 0.14rem;
    font-family: var(--font-body, "Bitter", serif);
    font-size: 0.64rem;
    opacity: 0.7;
  }

  /* ── Article ── */
  article {
    position: relative;
    z-index: 1;
  }

  .credits-a {
    font-family: var(--font-body);
    font-size: 1rem;
    line-height: 2;
    color: rgba(0, 0, 0, 1);
    border-top: 0px solid rgba(240, 235, 224, 0.15);
  }

  .credits-a strong {
    font-weight: 900;
    font-family: var(--font-display);
  }

  .funding {
    margin-top: 1.5rem;
  }

  .funding strong {
    color: var(--text-dark, #000);
  }

  /* ── Credits column: decorative rule + funding logos ──────────────────*/
  .credits-wrap {
    display: flex;
    align-items: stretch; /* the rule stretches to the full credits height */
    gap: 1.5rem;
  }

  .credits-wrap .credits-a {
    flex: 1 1 auto;
    min-width: 0;
  }

  .credits-rule {
    flex: 0 0 0.4rem;
    align-self: stretch;
    border-radius: 999px;
    background-image: url("/media/grafics/grafics_portada_04.webp");
    background-repeat: no-repeat;
    background-position: 52% 54%;
    background-size: auto 200%;
  }

  /* Funding logos, stacked under the header */
  .credits-logos {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 1.1rem;
    margin-top: 1rem;
  }

  .credits-logo {
    display: block;
    height: auto;
    max-width: 100%;
  }
  /* `aspect-ratio` matches each logo's intrinsic size, so the box keeps its
     height before the file decodes. Without it these are the only two in-flow
     images on the page with no reserved height (width fixed, height: auto),
     and they collapse the credits block by ~165px until they load. */
  .credits-logo--roig {
    width: 9.2rem;
    aspect-ratio: 245 / 248;
  }
  .credits-logo--bcn {
    width: 9.6rem;
    aspect-ratio: 300 / 77;
  }

  @media (max-width: 680px) {
    .credits-rule {
      flex-basis: 0.35rem;
    }
  }

  .highlight-text {
    color: #eec400;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  .figcaption__container {
    display: flex;
    justify-content: flex-end;
  }

  /* ── IVAC legend (inside LayoutD narrative slot) ── */
  .ivac-legend {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  .ivac-legend__title {
    font-family: var(--font-body, serif);
    font-size: 1rem;
    font-weight: 700;
    color: var(--text-dark, #1a1812);
    margin: 0 0 0.35rem 0;
  }

  .ivac-legend__item {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    opacity: 0.2;
    transition: opacity 0.4s ease;
  }

  .ivac-legend__item_static {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    opacity: 1;
    transition: opacity 0.4s ease;
  }

  /* Active bucket is fully visible; inactive ones stay dimmed */
  .ivac-legend__item.is-active {
    opacity: 1;
  }

  .ivac-legend__swatch {
    width: 0.9rem;
    height: 0.9rem;
    border-radius: 2px;
    flex-shrink: 0;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
  }

  .ivac-legend__range {
    font-family: var(--font-body, serif);
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    min-width: 3.2rem;
    color: var(--text-dark, #1a1812);
  }

  .ivac-legend__label {
    font-family: var(--font-body, serif);
    font-size: 0.8rem;
    color: var(--text-dark, #1a1812);
  }
</style>
