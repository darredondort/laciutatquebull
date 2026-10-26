<!-- LayoutD.svelte — two-column with background map -->
<!-- Left col: narrative text. Right col: annotation panels pointing at map areas -->
<!-- Controls the shared mapInstance to pan/zoom as annotations become active -->
<script>
  import { onMount, onDestroy } from "svelte";
  import { get } from "svelte/store";
  import {
    mapInstance,
    mapReady,
    mapViewport,
    revealMapWhileVisible,
    tooltipLayer,
    tooltipShowIds,
  } from "$lib/mapStore.js";
  import { BARRI_NAME_TO_ID } from "$lib/ivacMap.js";

  /**
   * @typedef {Object} MapAnnotation
   * @property {string}  id
   * @property {string}  label
   * @property {string}  text
   * @property {[number,number]} center  — [lng, lat] to fly to
   * @property {number}  zoom
   * @property {number}  [pitch]
   * @property {number}  [bearing]
   */

  /** @type {MapAnnotation[]} */
  export let annotations = [];

  /** @type {string} heading for the narrative column */
  export let sectionTitle = "";
  /** @type {string} intro paragraph */
  export let sectionIntro = "";
  /**
   * @type {number} scrollama trigger line, as a fraction of viewport height
   * measured from the TOP. A step fires when its midpoint crosses that line, so
   * a LARGER value puts the line lower on screen and the step fires EARLIER —
   * less scrolling before the card, legend and map layer change.
   *
   * 0.5 (the old hardcoded value) meant a card had to reach the middle of the
   * screen first. 0.7 activates it while it is still comfortably low. Past ~0.8
   * a step can fire before its card is properly in view.
   *
   * Matches the `offset` prop LayoutStickyChart already takes, so both
   * scrollytelling layouts are tuned the same way. Note this is scrollama's
   * `offset`: its `threshold` option would do nothing here, because the step
   * observer uses a fixed IntersectionObserver threshold and `threshold` only
   * applies to progress observers, which this layout does not use.
   */
  export let offset = 0.7;

  let el;
  let activeIdx = 0;
  let scroller;

  // Fly map to annotation when it becomes active.
  //
  // Highlight/dim strategy — why two layers:
  //   fill-extrusion-opacity is NOT data-driven in MapLibre (layer-level only),
  //   and fill-extrusion-color alpha is ignored by the WebGL renderer.
  //   The only reliable per-feature approach is setFilter on two sibling layers:
  //     · ivac-extrusion      — highlighted polygons, full opacity
  //     · ivac-extrusion-dim  — dimmed polygons, low opacity (created in page.svelte)
  //   ann.mapFilter drives both: main gets the filter, dim gets its logical inverse.
  //   When mapFilter is null/undefined, all polygons show on the main layer (step a1).
  // The last step whose map state could not be applied because the map did not
  // exist yet. On a fresh load a reader can reach a map section before MapLibre
  // and its layer data have resolved; without this, that step is lost and the
  // map sits unconfigured until the next one fires.
  let pendingAnn = null;

  function flyToAnnotation(ann) {
    const map = get(mapInstance);
    if (!map) {
      pendingAnn = ann;
      return;
    }

    map.easeTo({
      center: ann.center,
      zoom: ann.zoom ?? 13,
      pitch: ann.pitch ?? 40,
      bearing: ann.bearing ?? 0,
      duration: ann.zoomToSpeed ?? 900, // ms of the flyTo transition
    });

    const setVis = (id, v) => {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", v);
    };

    // ── Layer swap: IVAC vs density vs income (renda) vs country (país) ──
    // ann.layer picks exactly one thematic layer; the others are hidden.
    //   'density' → density-*   'renda' → renda-*   'pais' → pais-*   else ivac-*
    const activeLayer = ann.layer ?? "ivac";
    const showIvac = activeLayer === "ivac";
    const showDensity = activeLayer === "density";
    const showRenda = activeLayer === "renda";
    const showPais = activeLayer === "pais";

    setVis("ivac-extrusion", showIvac ? "visible" : "none");
    setVis("ivac-line", showIvac ? "visible" : "none");
    if (!showIvac) setVis("ivac-extrusion-dim", "none");
    setVis("density-extrusion", showDensity ? "visible" : "none");
    setVis("density-line", showDensity ? "visible" : "none");
    setVis("renda-extrusion", showRenda ? "visible" : "none");
    setVis("renda-line", showRenda ? "visible" : "none");
    setVis("pais-extrusion", showPais ? "visible" : "none");
    setVis("pais-line", showPais ? "visible" : "none");
    setVis("pais-hit", showPais ? "visible" : "none"); // invisible hover hit-test

    // (The map canvas now renders with `normal` blend for every step — the old
    // full-canvas `difference` blend was dropped; all layers use true colours.)

    // Hover tooltips (handled in +page.svelte): a step opts in via
    // ann.tooltipsEnabled, and the tooltip queries whichever thematic layer is
    // active (ivac/density/renda/pais). On a `green` point-layer step, the
    // refugi dots opt in via showRefugis → the 'refugi' tooltip. null = off.
    let tooltipFor = ["ivac", "density", "renda", "pais"].includes(activeLayer)
      ? activeLayer
      : null;
    if (activeLayer === "green" && ann.showRefugis) tooltipFor = "refugi";
    tooltipLayer.set(ann.tooltipsEnabled ? tooltipFor : null);
    // ann.showIds gates the section-id line (IVAC has none → keep it false there).
    tooltipShowIds.set(ann.tooltipsEnabled ? !!ann.showIds : false);

    // ── Density / renda scope ──────────────────────────────────────────
    // The density and income layers each hold the whole city. By default a step
    // masks the active one to the barri it's outlining (rv4/rv9, bs4/bs7 stay
    // focused); a step with densityAllCity / rendaAllCity === true shows all
    // 1,068 sections (rv7/rv8, bs5/bs6). The barri tag is the same on both layers.
    const barriMaskFilter = (allCity) => {
      if (allCity || !ann.barriOutline) return null;
      const barriId = BARRI_NAME_TO_ID[ann.barriOutline];
      return barriId ? ["==", ["get", "barri"], barriId] : null;
    };
    if (showDensity) {
      const densityFilter = barriMaskFilter(ann.densityAllCity);
      if (map.getLayer("density-extrusion"))
        map.setFilter("density-extrusion", densityFilter);
      if (map.getLayer("density-line"))
        map.setFilter("density-line", densityFilter);
    }
    if (showRenda) {
      const rendaFilter = barriMaskFilter(ann.rendaAllCity);
      if (map.getLayer("renda-extrusion"))
        map.setFilter("renda-extrusion", rendaFilter);
      if (map.getLayer("renda-line")) map.setFilter("renda-line", rendaFilter);
    }
    if (showPais) {
      // País is always a barri close-up (mask to the outlined barri).
      const paisFilter = barriMaskFilter(ann.paisAllCity);
      if (map.getLayer("pais-extrusion"))
        map.setFilter("pais-extrusion", paisFilter);
      if (map.getLayer("pais-line")) map.setFilter("pais-line", paisFilter);
      if (map.getLayer("pais-hit")) map.setFilter("pais-hit", paisFilter);
    }

    // ── Point layers: tree coverage + climate shelters (refugis) ────────
    // Independent of the single-extrusion swap above (a step can show both, or
    // neither). Steps opt in with ann.showTrees / ann.showRefugis. Trees are
    // masked to the step's barri unless ann.treesAllCity (same `barri` tag /
    // barriMaskFilter the density & renda layers use).
    setVis("tree-circles", ann.showTrees ? "visible" : "none");
    setVis("refugi-circles", ann.showRefugis ? "visible" : "none");
    if (ann.showTrees && map.getLayer("tree-circles")) {
      map.setFilter("tree-circles", barriMaskFilter(ann.treesAllCity));
    }

    // ── IVAC highlight / dim (only while the IVAC layer is the active one) ──
    // Effective filter = attribute filter (ann.mapFilter, e.g. ivacAtLeast)
    // AND, when ann.barriOutlineMask is true, a geographic mask to the polygons
    // inside the outlined barri (the `barri` tag added at load). The two combine
    // so you can mask to a barri and/or constrain by IVAC value independently.
    let ivacFilter = ann.mapFilter ?? null;
    if (ann.barriOutlineMask && ann.barriOutline) {
      const barriId = BARRI_NAME_TO_ID[ann.barriOutline];
      if (barriId) {
        const mask = ["==", ["get", "barri"], barriId];
        ivacFilter = ivacFilter ? ["all", mask, ivacFilter] : mask;
      }
    }

    if (showIvac && map.getLayer("ivac-extrusion")) {
      if (ivacFilter) {
        map.setFilter("ivac-extrusion", ivacFilter);
        if (map.getLayer("ivac-extrusion-dim")) {
          map.setLayoutProperty("ivac-extrusion-dim", "visibility", "visible");
          map.setFilter("ivac-extrusion-dim", ["!", ivacFilter]);
        }
      } else {
        map.setFilter("ivac-extrusion", null);
        if (map.getLayer("ivac-extrusion-dim")) {
          map.setLayoutProperty("ivac-extrusion-dim", "visibility", "none");
        }
      }
    }

    // ── Barri outline ──────────────────────────────────────────────────
    // ann.barriOutline: a barri NOM (e.g. "el Raval") to outline, or null.
    // ann.barriOutlineOpacity: line opacity for the dashed outline (default 0.9).
    if (map.getLayer("barri-outline")) {
      if (ann.barriOutline) {
        map.setFilter("barri-outline", [
          "==",
          ["get", "NOM"],
          ann.barriOutline,
        ]);
        map.setPaintProperty(
          "barri-outline",
          "line-opacity",
          ann.barriOutlineOpacity ?? 0.9,
        );
        // Dark dashed line reads on the light Positron base (map uses `normal` blend).
        map.setPaintProperty("barri-outline", "line-color", "#1a1a1a");
        setVis("barri-outline", "visible");
      } else {
        setVis("barri-outline", "none");
      }
    }

    // ── Neighborhood name label(s) ────────────────────────────────────
    // ann.neighborhoodLabel: a barri pin ID, an ARRAY of IDs, or null.
    //   'raval'                          → show one label
    //   ['besos', 'raval', 'barceloneta'] → show several at once
    //   null / [] / undefined            → hide the layer
    // Each ID must exist in NEIGHBORHOOD_LABELS_GEOJSON (ivacMap.js). The layer's
    // text-field is per-feature `name`, so every matched pin renders its label.
    if (map.getLayer("neighborhood-label")) {
      const raw = ann.neighborhoodLabel;
      const ids = raw == null ? [] : Array.isArray(raw) ? raw : [raw];
      if (ids.length) {
        map.setFilter("neighborhood-label", [
          "in",
          ["get", "id"],
          ["literal", ids],
        ]);
        map.setLayoutProperty("neighborhood-label", "visibility", "visible");
      } else {
        map.setLayoutProperty("neighborhood-label", "visibility", "none");
      }
    }

    // ── POI markers ──────────────────────────────────────────────────
    // ann.poiData: GeoJSON FeatureCollection or null.
    // When provided, updates the poi-markers source and shows circle + label layers.
    // Each feature should have a 'label' property for the text layer.
    if (map.getSource("poi-markers")) {
      if (ann.poiData) {
        map.getSource("poi-markers").setData(ann.poiData);
        if (map.getLayer("poi-circles"))
          map.setLayoutProperty("poi-circles", "visibility", "visible");
        if (map.getLayer("poi-labels"))
          map.setLayoutProperty("poi-labels", "visibility", "visible");
      } else {
        if (map.getLayer("poi-circles"))
          map.setLayoutProperty("poi-circles", "visibility", "none");
        if (map.getLayer("poi-labels"))
          map.setLayoutProperty("poi-labels", "visibility", "none");
      }
    }
  }

  // Is this section currently on screen? The map is a single shared instance,
  // so only the section the reader is actually looking at may configure it.
  function isOnScreen() {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight;
  }

  // Replay the dropped step as soon as the map exists. `mapInstance` is set
  // inside map.on("load") AFTER addStoryLayers(), so a non-null value already
  // guarantees the layers this function touches are present.
  //
  // The isOnScreen() gate is required, not defensive. Every LayoutD instance
  // mounts at once and queues its own first step; without the gate all of them
  // replay here and the last subscriber wins, leaving the map configured for
  // some other section's layer. An off-screen section drops its pending step
  // instead, and scrollama applies the correct one once the reader arrives.
  const unsubMapInstance = mapInstance.subscribe((map) => {
    if (!map || !pendingAnn) return;
    const ann = pendingAnn;
    pendingAnn = null;
    if (!isOnScreen()) return;
    flyToAnnotation(ann);
  });

  onMount(async () => {
    // Map-backdrop visibility is claimed by `use:revealMapWhileVisible` on the
    // section below (only visible while this map section is on screen), not here.

    // Initial fly
    if (annotations[0]) flyToAnnotation(annotations[0]);

    const scrollamaLib = await import("scrollama");
    scroller = scrollamaLib.default();

    scroller
      .setup({
        step: el.querySelectorAll(".layout-d__annotation"),
        offset,
      })
      .onStepEnter(({ index }) => {
        // Order matters. `activeIdx` only SCHEDULES Svelte's DOM update, while
        // flyToAnnotation() runs synchronously and is heavy — an easeTo, ten
        // visibility swaps and several setFilter calls, and a setFilter on
        // ivac-extrusion re-evaluates 6.203 polygons. Called inline it blocks
        // the browser from painting the `is-active` class, so the card's fade
        // started late and a fast scroll carried it off screen mid-transition.
        //
        // One frame of deferral lets the card paint first, then the map works.
        // This does NOT touch the camera timing: easeTo keeps its own
        // `zoomToSpeed ?? 900` duration, it simply begins ~16ms later.
        activeIdx = index;
        const ann = annotations[index];
        if (ann) requestAnimationFrame(() => flyToAnnotation(ann));
      });
  });

  onDestroy(() => {
    scroller?.destroy();
    unsubMapInstance();
    pendingAnn = null;
    // (map-backdrop visibility is released by the action when the section unmounts)
    // Hide neighbourhood-specific layers so they don't bleed into adjacent
    // sections, and restore the IVAC layers as the default for the next section.
    const map = get(mapInstance);
    if (map) {
      const hide = (id) => {
        if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "none");
      };
      const show = (id) => {
        if (map.getLayer(id))
          map.setLayoutProperty(id, "visibility", "visible");
      };
      hide("neighborhood-label");
      hide("poi-circles");
      hide("poi-labels");
      hide("barri-outline");
      hide("density-extrusion");
      hide("density-line");
      hide("renda-extrusion");
      hide("renda-line");
      hide("tree-circles");
      hide("refugi-circles");
      hide("pais-extrusion");
      hide("pais-line");
      hide("pais-hit");
      show("ivac-extrusion");
      show("ivac-line");
    }
    tooltipLayer.set(null);
    tooltipShowIds.set(false);
  });
</script>

<section bind:this={el} class="layout-d" use:revealMapWhileVisible>
  <div class="layout-d__inner">
    <!-- Narrative column (left) -->
    <div class="layout-d__narrative">
      {#if sectionTitle}
        <h2 class="layout-d__heading">{@html sectionTitle}</h2>
      {/if}
      {#if sectionIntro}
        <p class="layout-d__intro">{sectionIntro}</p>
      {/if}

      <!-- activeIdx is exposed so the parent can reactively highlight legend items -->
      <slot name="narrative" {activeIdx} />
    </div>

    <!-- Annotation column (right): scrollama steps, each flying the map -->
    <div class="layout-d__annotations-col">
      <!--
        Every annotation is a scrollama step (the div must exist so the camera
        move still fires), but a step with no label AND no text renders as an
        invisible spacer — the `--empty` modifier strips the card styling so no
        empty box appears. This lets a step just "dwell" on the current map view.
      -->
      {#each annotations as ann, i}
        <div
          class="layout-d__annotation"
          class:is-active={i === activeIdx}
          class:layout-d__annotation--empty={!ann.label && !ann.text}
          data-index={i}
        >
          {#if ann.label}
            <span class="layout-d__ann-label {ann.labelClass ?? ''}"
              >{ann.label}</span
            >
          {/if}
          {#if ann.text}
            <!-- {@html} so step `text` can carry inline markup (<a>, <br/>,
                 <span>) — same pattern as the section title above. Editorial
                 copy only; never feed user input here. Style custom <span>
                 classes via :global() (scoped CSS can't reach {@html} content). -->
            <p class="layout-d__ann-text">{@html ann.text}</p>
          {/if}
        </div>
      {/each}

      <!-- Allow extra slot content in annotations col -->
      <slot name="annotations" />
    </div>
  </div>
</section>

<style>
  .layout-d {
    position: relative;
    z-index: 10;
    /* transparent — map shows through the backdrop behind */
    background: transparent;
    padding: 2rem 2rem;
    min-height: 100vh;
  }

  .layout-d__inner {
    max-width: 1440px;
    margin: 0 auto;
    display: grid;
    /* The narrative column is pinned to a fixed width rather than expressed as
       a fraction of the grid. A fractional column makes the sticky card a
       PROPORTION of the viewport, which changes its text measure with the
       window: the prose then reflows into a different number of lines at every
       width, and on short laptop viewports the tallest card (the Respostes
       "arbrat i refugis" step, which carries two swatch blocks and two source
       notes) grows past the bottom of the screen. A fixed column keeps the
       measure identical across desktop widths, so the prose wraps consistently.
       Below 768px the grid collapses to a single column. */
    grid-template-columns: minmax(300px, 350px) 1fr;
    gap: 3rem;
    align-items: start;
  }

  /* ── Narrative column ── */
  .layout-d__narrative {
    position: sticky;
    top: 6vh;
    display: flex;
    flex-direction: column;
    gap: 1.2rem;
    background: rgba(250, 249, 244, 0.92);
    backdrop-filter: blur(8px);
    border-radius: 4px;
    padding: 2rem;
    box-shadow: 0 4px 32px rgba(0, 0, 0, 0.18);
  }

  .layout-d__heading {
    font-family: var(--font-display, sans-serif);
    font-weight: 700;
    font-size: clamp(1.4rem, 3.5vw, 2rem);
    line-height: 1.15;
    color: var(--text-dark, #1a1812);
    letter-spacing: -0.02em;
  }

  .layout-d__intro {
    font-family: var(--font-body, serif);
    font-size: clamp(0.95rem, 2vw, 1.1rem);
    line-height: 1.7;
    color: var(--text-dark, #1a1812);
  }

  .layout-d__narrative :global(p) {
    font-family: var(--font-body, serif);
    font-size: clamp(0.95rem, 2vw, 1.1rem);
    line-height: 1.7;
    color: var(--text-dark, #1a1812);
  }

  .layout-d__narrative :global(.accent) {
    color: var(--accent-orange, #e87d3e);
    font-weight: 700;
  }

  .layout-d__narrative :global(mark) {
    background: var(--accent-yellow, #f5c842);
    padding: 0.05em 0.15em;
    border-radius: 2px;
  }

  /* ── Annotations column ── */
  .layout-d__annotations-col {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 60vh; /* tall gap so each card has screen time */
    padding: 20vh 0 40vh;
  }

  /* NOTE: `backdrop-filter` lives on .is-active ONLY (below), not here. Every
     card blurring at once meant the compositor re-sampled the WebGL map canvas
     behind each one on every frame — and the canvas repaints continuously
     during a camera move, which is exactly when these cards are transitioning.
     The background is already 88% opaque, so an inactive card looks the same
     without it. */
  .layout-d__annotation {
    background: rgba(250, 249, 244, 0.88);
    border-radius: 3px;
    padding: 1.25rem 1.5rem;
    box-shadow: 0 2px 16px rgba(0, 0, 0, 0.14);

    opacity: 0.45;
    transform: translateX(10px);
    /* 0.25s, not 0.4s: a card crossed at speed has to finish its fade before it
       leaves the screen. `backdrop-filter` is deliberately NOT in this list —
       animating a blur is expensive, and it switches instantly instead. */
    transition:
      opacity 0.25s ease,
      transform 0.25s ease,
      border-color 0.25s ease;
    max-width: 30vw;
  }

  .layout-d__annotation.is-active {
    opacity: 1;
    transform: translateX(0);
    backdrop-filter: blur(10px);
  }

  /* Empty step (no label + no text): an invisible scroll spacer that still
     triggers the camera move, but shows no card. */
  /* `.is-active` is the more specific selector, so the blur it sets has to be
     cancelled here explicitly — an empty card is transparent, and a blur over
     nothing would smear the map itself. */
  .layout-d__annotation--empty,
  .layout-d__annotation--empty.is-active {
    background: transparent;
    box-shadow: none;
    backdrop-filter: none;
    padding: 0;

    /* ── Why an invisible spacer still needs a HEIGHT ──────────────────────
       scrollama sizes each step's IntersectionObserver band to that step's own
       height (rootMargin = height/2 - offset, …) and uses threshold 0.5. The
       scroll window in which a step can fire is therefore exactly its own
       height — so a 0-height spacer has a 0px window and can never cross the
       threshold. Its camera move never runs, and `activeIdx` is left pointing
       at a stale step, which is what left two neighbouring cards both dim.

       200px gives the observer a usable window. The negative block margins
       cancel that height again, so the column's length — and the composition —
       is byte-for-byte what it was: verified, section height 6186px before and
       after. Keep the two numbers in sync: margin-block = -(min-height / 2). */
    min-height: 200px;
    margin-block: -100px;
  }

  .layout-d__ann-label {
    display: inline-block;
    font-family: var(--font-body, serif);
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--accent-orange, #e87d3e);
    margin-bottom: 0.5rem;
  }

  /* IVAC bucket colour modifiers — mirror the scale in $lib/ivacScale.js.
     (CSS can't read the JS module, so keep these in sync by hand if you
     recolour the scale.) Yellow is darkened for legibility on the light panel. */
  .layout-d__ann-label--all {
    color: var(--text-dark, #000000);
  }
  .layout-d__ann-label--bucket-0 {
    color: rgb(0, 147, 146);
  } /* purple ≤ 20    */
  .layout-d__ann-label--bucket-1 {
    color: rgb(58, 177, 133);
  } /* blue   21–34   */
  .layout-d__ann-label--bucket-2 {
    color: rgb(233, 226, 156);
  } /* yellow 35–47 (darkened) */
  .layout-d__ann-label--bucket-3 {
    color: rgb(237, 180, 120);
  } /* orange 48–61   */
  .layout-d__ann-label--bucket-4 {
    color: rgb(207, 89, 126);
  } /* red    ≥ 62    */
  .layout-d__ann-label--bucket-5 {
    color: rgb(69, 9, 28);
  } /* deep red > 80 (extreme) */
  .layout-d__ann-label--bucket-5 {
    color: rgb(69, 9, 28);
  } /* pink  ≥ 62 */

  .layout-d__ann-text {
    font-family: var(--font-body, serif);
    font-size: 1rem;
    line-height: 1.65;
    color: var(--text-dark, #1a1812);
  }

  :global(.layout-d__ann-text a) {
    color: var(--text-dark);
  }

  /* ── responsive ── */
  /* ── Short desktop canvases (<=850px tall) ─────────────────────────────
     The card is sticky, so it has to fit the viewport whole: anything past the
     fold cannot be reached by scrolling. The tallest case is the Respostes
     "arbrat i refugis" step, which carries two prose paragraphs plus the only
     legend in the piece with TWO swatch blocks, each with its own source credit,
     one of them holding a long explanatory note.

     Two levers, in order of effect:
       · WIDTH does most of the work. A wider card gives a wider text measure, so
         the prose reflows into fewer lines; 350 -> 400px recovers more height
         than any padding adjustment. The map column yields the space.
       · Vertical spacing is then collapsed slightly (gap and padding). Reducing
         padding also widens the measure, so the two compound.
     The legend's own spacing is set in +page.svelte and LegendSource.svelte. */
  @media (max-height: 850px) {
    .layout-d__inner {
      grid-template-columns: minmax(300px, 400px) 1fr;
    }

    .layout-d__narrative {
      gap: 0.85rem;
      padding: 1.6rem;
    }
  }

  @media (max-width: 768px) {
    .layout-d {
      padding: 2rem 1.25rem;
    }

    .layout-d__inner {
      grid-template-columns: 1fr;
    }

    .layout-d__narrative {
      position: static;
    }

    /* Keep the scrollytelling rhythm: a large viewport-height gap between
       cards (as on desktop) so the map — the fixed backdrop — is fully
       visible between steps and every camera move / polygon change gets
       screen time. The old 2rem gap piled the cards back to back and hid
       the map entirely.                                                  */
    .layout-d__annotations-col {
      gap: 55vh;
      padding: 12vh 0 30vh;
    }

    .layout-d__annotation {
      padding: 1rem 1.15rem;
      max-width: 96vw;
    }
  }
</style>
