<!-- LayoutScatter.svelte — airy, free-placement editorial canvas.

  A white-background alternative to LayoutC for sections that mix several media
  (vertical / horizontal / square) with paragraphs and subtitles. Instead of two
  rigid columns, it lays a wide N-column grid (default 12) on which each child
  <ScatterItem> claims an arbitrary column span, gets a free vertical/horizontal
  nudge, and drifts at ITS OWN parallax rate — which is what produces the
  "spacious, slightly chaotic, 3-D" feel of the reference layouts.

  ─── How it differs from the neighbours ──────────────────────────────────────
    LayoutC       two fixed tracks, one parallax rate per COLUMN, 1080px wide.
    LayoutMosaic  dense contact-sheet gallery (3px gaps, cropped cells).
    LayoutCanvas  dark full-bleed gallery: forces every primitive to fill an
                  oversized wrapper (cover-cropped), titles are scrimmed overlays.
    LayoutScatter airy white canvas: media keeps its OWN ratio uncropped, text is
                  a first-class cell, parallax is per ITEM.

  ─── Usage ───────────────────────────────────────────────────────────────────
    <LayoutScatter columns={12} air="xl">
      ParallaxDecor in the `decor` slot → section backdrop (optional)
      <ParallaxDecor
        slot="decor"
        src="/media/grafics/grafics_portada_07_min.webp"
        width="38rem" top="4rem" left="8%" rate={220}
      />

      <ScatterItem col="1 / 6" offsetY="4rem" parallax={280}>
        <MediaPhoto src="…" ratio="3/4" />
      </ScatterItem>

      <ScatterItem col="7 / 11" offsetY="-6rem" parallax={90}>
        <p>L'Huma m'explica que…</p>
      </ScatterItem>
    </LayoutScatter>

  ─── Regular grids: drop `col` and let items flow ────────────────────────────
    The scatter props are for hand-placed compositions, but the same canvas
    does clean regular grids — just OMIT `col` so items auto-place:

      2×2, reading ACROSS  →  1 2 / 3 4
      <LayoutScatter columns={2} air="lg">
        <ScatterItem>…</ScatterItem>   ×4

      2×2, reading DOWN each column  →  1 3 / 2 4
      <LayoutScatter columns={2} rows={2} direction="column" air="lg">
        <ScatterItem>…</ScatterItem>   ×4

    Both keep every per-item control (offsetY, parallax, width, alignY…), so a
    "clean" grid can still be nudged off-square wherever you want it to breathe.
    Remember `direction` only moves AUTO-PLACED items: any item that sets `col`
    stays exactly where it is put.

  ─── Decoration (`decor` slot) ───────────────────────────────────────────────
    Drop one or more <ParallaxDecor> into `slot="decor"`. They live on a
    full-section layer at z-index 0, BEHIND every item (the grid is lifted to
    z-index 1), and are anchored with the decor's own top/right/bottom/left —
    percentages resolve against the whole section, not against a grid cell.

    Because the layer is never transformed, each decor keeps its own drift
    (its `rate`) fully independent of the items' `parallax`, which is what
    creates the depth between graphic, media and text.

    A decor can also be placed INSIDE a <ScatterItem> to travel with that item
    — see ScatterItem's notes for the `z={-1}` caveat.

  Items flow into implicit rows in source order; `col` sets the horizontal span
  and `offsetY` slides an item off its row baseline WITHOUT disturbing the flow,
  so overlaps and stagger are purely visual. Use `row` for explicit control.

  ─── Parallax depth model (same formula as the heroes / ParallaxDecor) ───────
    progress = sectionEl.getBoundingClientRect().top / window.innerHeight
    offset   = progress * 0.5
    drift    = offset * rate            → composed on top of the item's offsets

    Higher rate → the item moves MORE → reads as CLOSER to the viewer.
    Give neighbouring items clearly different rates (e.g. 90 vs 280) — that gap
    is what separates the planes. One shared rAF drives every registered child.

  ─── Props ───────────────────────────────────────────────────────────────────
    columns    number → repeat(N, 1fr), or a CSS grid-template-columns string
    direction  'row' (default) | 'column' — fill order for AUTO-PLACED items
    rows       number → repeat(N, auto), or a grid-template-rows string;
               companion to direction="column"
    colWidth   width of the implicit columns direction="column" creates ('1fr')
    air        whitespace preset: 'sm' | 'md' | 'lg' | 'xl'   (default 'lg')
    gap        override the preset's gaps entirely (any CSS length)
    rowGap     override only the vertical gap
    maxWidth   canvas width — wider than LayoutC's 1080px by design
    padY/padX  section padding (padX defaults to the 1/16 lateral rhythm)
    minHeight  section floor, e.g. '90vh'  (default: content decides)
    rowHeight  grid-auto-rows — a fixed vertical beat (default: 'auto')
    bg         section background colour
    parallax   master toggle for the scroll drift

  ─── Heights are opt-in ──────────────────────────────────────────────────────
    Both height props default to auto so WIDTH stays in command: a media sizes
    itself from its `ratio` (a width-driven, resize-proof property), the column
    span sets the width, and the height follows. `rowHeight` / `minHeight` — and
    `height` / `minHeight` / `alignY` on ScatterItem — are manual overrides for
    the cases where a composition needs them, not the normal path.

    They also pair with `offsetY`, which is a transform and reserves no space:
    when items are pushed far off their baseline, a section `minHeight` or a
    per-item `minHeight` is what stops the composition crowding what follows.

    That cuts both ways. Because the transform is not laid out, an item pushed
    UP leaves its whole footprint behind, and those holes pile up as dead space
    at the foot of the section — the gap there is exactly the negative `offsetY`
    of whichever item sits lowest in LAYOUT order. ScatterItem's `trimBottom`
    reclaims it (`trimBottom="offset"` cancels the item's own offset). Note that
    only the STATIC offset can be recovered this way: `parallax` drift is
    scroll-dependent, so a composition that ends in a large moving gap wants a
    lower `parallax` rate on its bottom-most item, not a bigger trim.
-->
<script>
  import { onMount, onDestroy, setContext } from "svelte";
  import { SCATTER_CTX } from "./scatterContext.js";

  /** @type {number|string} 12-col canvas by default — small spans → lots of air */
  export let columns = 12;
  /**
   * @type {'row'|'column'} fill order for AUTO-PLACED items (CSS grid-auto-flow).
   *
   *   'row'    (default) items fill across the columns, then wrap to a new row.
   *   'column' items fill DOWN the rows, then start a new column — parallel
   *            vertical stacks, the grid equivalent of flex-direction: column.
   *
   * NOTE: this governs auto-placement ONLY. An item that sets `col` is placed
   * explicitly and ignores it entirely — so to use `direction` you must OMIT
   * `col` on the items you want flowed. (Mixing is fine: explicitly placed
   * items keep their slot and the rest flow around them.)
   *
   * `direction="column"` also needs a row track to fill down, so set `rows`
   * alongside it; without one every item lands in a single row and the later
   * ones collapse to zero width.
   */
  export let direction = "row";
  /**
   * @type {number|string} explicit row tracks — number → repeat(N, auto), or a
   * CSS grid-template-rows string. Required companion to direction="column"
   * (it defines how many items stack before a new column starts); harmless and
   * occasionally useful with the default row flow.
   */
  export let rows = "";
  /**
   * @type {string} width of the implicit columns created by direction="column"
   * (CSS grid-auto-columns). Defaults to 1fr so parallel stacks share the
   * canvas evenly.
   */
  export let colWidth = "1fr";
  /** @type {'sm'|'md'|'lg'|'xl'} whitespace preset */
  export let air = "lg";
  /** @type {string} explicit gap (overrides the `air` preset) */
  export let gap = "";
  /** @type {string} explicit row gap (overrides both) */
  export let rowGap = "";
  /** @type {string} canvas max-width */
  export let maxWidth = "1440px";
  /**
   * @type {string} minimum height of the whole section, e.g. '90vh'.
   * Empty = the content decides. Useful because `offsetY` on an item is a
   * TRANSFORM: it moves the item visually but reserves no space, so a heavily
   * offset composition can sit tight against the next section. A minHeight (or
   * a larger `padY`) buys that room back.
   */
  export let minHeight = "";
  /**
   * @type {string} section floor for MOBILE only (≤900px), e.g. '22rem'.
   * Empty (default) = the mobile rule releases the floor entirely, because a
   * desktop `minHeight` exists to reserve room for offsetY/parallax drift and
   * both are frozen once the canvas stacks.
   *
   * Set this for the exception: a section whose `decor` graphic still needs
   * somewhere to live. Decor is absolutely positioned, so it adds no height of
   * its own — without a floor the section collapses to its text and the
   * graphic gets clipped by `overflow: clip`. Inert above 900px.
   */
  export let mobileMinHeight = "";
  /**
   * @type {string} vertical padding for MOBILE only (≤900px). Accepts the
   * `padding-block` forms — one value for both edges, or two for
   * `top bottom`, e.g. '4rem 1rem'.
   *
   * Empty (default) = the mobile cap, min(padY, 5rem). Use the two-value form
   * where a section needs air ABOVE but should sit tight to what follows —
   * a standalone section title over a full-bleed image, say. `padY` cannot do
   * this: it is symmetric and would also move desktop. Inert above 900px.
   */
  export let mobilePadY = "";
  /**
   * @type {number|string} how many columns SURVIVE on mobile (≤900px).
   * 1 (default) = today's behaviour: the canvas collapses to a single stacked
   * column, which is right for scatter compositions of text + large media.
   *
   * Set 2 or 3 to keep a deliberate multi-column row intact on a phone — a
   * strip of portraits, say, that reads as a row rather than a pile. Items then
   * AUTO-PLACE across those columns, so any `col` they carry is ignored (it was
   * written for a 12-column desktop canvas and cannot survive the reflow).
   *
   * Accepts a number → repeat(N, 1fr), or a CSS grid-template-columns string.
   */
  export let mobileColumns = 1;
  /**
   * @type {string} height of every implicit grid row (CSS `grid-auto-rows`),
   * e.g. '16rem'. Empty = 'auto', each row as tall as its tallest item.
   * Setting it gives the canvas a regular vertical beat that items can then
   * break out of with `offsetY` — the deliberate-grid-plus-deviation look.
   */
  export let rowHeight = "";
  /** @type {string} section vertical padding */
  export let padY = "9rem";
  /** @type {string} section side padding — matches the other layouts' rhythm */
  export let padX = "calc(100% / 16)";
  /** @type {string} section background */
  export let bg = "var(--bg-light, #F8F8F8)";
  /** @type {boolean} master parallax toggle */
  export let parallax = true;

  let className = "";
  export { className as class };

  // Column gap stays tighter than the row gap: editorial pages breathe more
  // vertically than horizontally, which is what the reference layouts do.
  const AIR = {
    sm: { col: "1.5rem", row: "3rem" },
    md: { col: "2.5rem", row: "5rem" },
    lg: { col: "3.5rem", row: "7rem" },
    xl: { col: "5rem", row: "10rem" },
  };

  $: preset = AIR[air] ?? AIR.lg;
  $: colGapCSS = gap || preset.col;
  $: rowGapCSS = rowGap || gap || preset.row;
  $: colsCSS =
    typeof columns === "number" ? `repeat(${columns}, 1fr)` : columns;
  $: rowsCSS =
    rows === "" || rows == null
      ? "none"
      : typeof rows === "number"
        ? `repeat(${rows}, auto)`
        : rows;
  $: flowCSS = direction === "column" ? "column" : "row";

  // Mobile column track + the grid-column every item gets there. With a single
  // column each item spans the row (today's stack); with 2-3 they auto-place,
  // which is what turns a pile back into a row.
  $: mKeepsColumns = mobileColumns !== 1 && mobileColumns !== "1";
  $: mColsCSS = !mKeepsColumns
    ? "1fr"
    : typeof mobileColumns === "number"
      ? `repeat(${mobileColumns}, 1fr)`
      : mobileColumns;
  $: mItemColCSS = mKeepsColumns ? "auto" : "1 / -1";

  // ── Child registry: one rAF drives every ScatterItem ──────────────────────
  // Children register an `apply(drift)` callback (they compose the drift with
  // their own offsets, so this layer never needs to know their geometry).
  const entries = new Set();
  setContext(SCATTER_CTX, {
    register(entry) {
      entries.add(entry);
      return () => entries.delete(entry);
    },
  });

  let sectionEl;
  let rafId = 0,
    ticking = false,
    destroyed = false;

  function update() {
    if (!sectionEl || destroyed) return;
    const progress = sectionEl.getBoundingClientRect().top / window.innerHeight;
    // CLAMPED to ±1 viewport. The raw ratio is unbounded — a section 30 screens
    // below the fold would yield offset ≈ 19 and fling every item thousands of
    // px away (invisible under `overflow: clip`, and badly displaced on load or
    // whenever rAF is throttled). Clamping bounds the drift to ±rate/2, so a
    // rate of 240 travels ±120px: the full effect while the section is on
    // screen, and nothing silly outside it.
    const offset = Math.max(-1, Math.min(1, progress)) * 0.5;
    for (const e of entries) e.apply(offset * (e.rate ?? 0));
    ticking = false;
  }

  function onScroll() {
    if (ticking) return;
    ticking = true;
    rafId = requestAnimationFrame(update);
  }

  onMount(() => {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    // Stacked mobile layouts freeze the drift (see the media query below), so
    // there is nothing to animate there either.
    if (!parallax || reduced) return;

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    update(); // correct positions before the first user scroll

    return () => {
      destroyed = true;
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(rafId);
    };
  });

  onDestroy(() => {
    destroyed = true;
    cancelAnimationFrame(rafId);
  });
</script>

<section
  bind:this={sectionEl}
  class="layout-scatter {className}"
  style:background={bg || undefined}
  style:--cols={colsCSS}
  style:--col-gap={colGapCSS}
  style:--row-gap={rowGapCSS}
  style:--max-w={maxWidth}
  style:--pad-y={padY}
  style:--pad-x={padX}
  style:--row-h={rowHeight || "auto"}
  style:--rows={rowsCSS}
  style:--flow={flowCSS}
  style:--auto-cols={colWidth}
  style:min-height={minHeight || undefined}
  style:--m-min-h={mobileMinHeight || undefined}
  style:--m-pad-y={mobilePadY || undefined}
  style:--m-cols={mColsCSS}
  style:--m-item-col={mItemColCSS}
>
  <!-- ── Decoration layer ──
       Untransformed, full-section backdrop for <ParallaxDecor> accents. It is
       NOT inside the grid, so a decor graphic can span the whole canvas and
       drift independently of the items. Sits at z-index 0; the grid is lifted
       to z-index 1, so decor always reads as background unless an item opts
       out with a negative `z`. -->
  <div class="layout-scatter__decor" aria-hidden="true">
    <slot name="decor" />
  </div>

  <div class="layout-scatter__grid">
    <slot />
  </div>
</section>

<style>
  /* overflow: clip hides parallax/offset overflow without creating a scroll
     container (which would break position:sticky elsewhere on the page). */
  .layout-scatter {
    position: relative;
    width: 100%;
    overflow: clip;
    padding: var(--pad-y, 9rem) var(--pad-x, calc(100% / 16));
    z-index: 10;
    /* Contain the decor/grid layering locally, so a decor graphic can never
       out-stack (or sink beneath) anything outside this section. */
    isolation: isolate;
  }

  /* ── Decoration layer (behind the grid) ──
     Full-section and untransformed: ParallaxDecor is position:absolute, so it
     anchors here rather than to a moving item, and its own rAF measures the
     nearest <section> — this one — giving drift that is independent of the
     items' drift. pointer-events:none keeps it from eating clicks. */
  .layout-scatter__decor {
    position: absolute;
    inset: 0;
    z-index: 0;
    pointer-events: none;
  }

  .layout-scatter__grid {
    position: relative; /* lift above the decor layer */
    z-index: 1;
    max-width: var(--max-w, 1440px);
    margin: 0 auto;
    display: grid;
    grid-template-columns: var(--cols, repeat(12, 1fr));
    /* Fill order for auto-placed items: 'row' (default) wraps across columns,
       'column' stacks down the row tracks and then starts a new column. */
    grid-auto-flow: var(--flow, row);
    /* Row tracks — 'none' unless the `rows` prop is set. direction="column"
       fills DOWN these, so they are what decides when a new column begins. */
    grid-template-rows: var(--rows, none);
    /* Width of the implicit columns direction="column" generates. */
    grid-auto-columns: var(--auto-cols, 1fr);
    /* auto by default: rows are as tall as their content, so a media item's
       own ratio (a width-driven property) stays in charge of its height.
       Set the `rowHeight` prop only when a composition wants a fixed beat. */
    grid-auto-rows: var(--row-h, auto);
    column-gap: var(--col-gap, 3.5rem);
    row-gap: var(--row-gap, 7rem);
    /* start → cells keep their natural height instead of stretching to the
       tallest sibling, which is what lets ratios and white space survive. */
    align-items: start;
  }

  /* ── Editorial typography for text cells ──
     Mirrors LayoutC so a converted section reads identically. */
  .layout-scatter__grid :global(p) {
    font-family: var(--font-body, "Crimson Pro", serif);
    font-size: clamp(0.95rem, 1.8vw, 1.1rem);
    line-height: 1.75;
    color: var(--text-dark, #1a1812);
    margin: 0 0 1.4em;
  }
  .layout-scatter__grid :global(p:last-child) {
    margin-bottom: 0;
  }

  .layout-scatter__grid :global(h1) {
    font-family: var(--font-display, "Fraunces", serif);
    font-weight: 600;
    font-size: clamp(2.4rem, 4vw, 4rem);
    line-height: 1.2;
    letter-spacing: -0.02em;
    color: var(--text-dark, #1a1812);
    margin: 0;
  }

  .layout-scatter__grid :global(h2) {
    font-family: var(--font-display, "Fraunces", serif);
    font-weight: 600;
    font-size: clamp(1.4rem, 2vw, 2rem);
    line-height: 1.2;
    letter-spacing: -0.02em;
    color: var(--text-dark, #1a1812);
  }
  .layout-scatter__grid :global(h3) {
    font-size: clamp(1.3rem, 1vw, 1.8rem);
    font-weight: 600;
    margin: 0 0 0.6em;
    color: var(--text-dark, #1a1812);
  }
  .layout-scatter__grid :global(h4) {
    font-size: clamp(1rem, 1.2vw, 1.4rem);
    color: var(--text-dark, #1a1812);
    font-weight: 600;
  }

  .layout-scatter__grid :global(h5) {
    font-size: clamp(1.4rem, 2vw, 2rem);
    font-weight: 600;
    line-height: 1.2;
  }

  .layout-scatter__grid :global(.label) {
    font-family: var(--font-body, "Crimson Pro", serif);
    font-size: 0.75rem;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--text-muted, #8a7a60);
  }
  .layout-scatter__grid :global(mark) {
    background: var(--accent-yellow, #f5c842);
    padding: 0.05em 0.15em;
    border-radius: 2px;
  }
  .layout-scatter__grid :global(.accent) {
    color: var(--accent-orange, #e87d3e);
    font-weight: 700;
  }

  /* Captions: unlike LayoutMosaic/LayoutCanvas these are kept — an airy canvas
     has room for them. Left-aligned under their media, not pushed right. */
  .layout-scatter__grid :global(figure) {
    margin: 0;
  }
  .layout-scatter__grid :global(figcaption) {
    margin-top: 0.5rem;
    font-family: var(--font-body, "Crimson Pro", serif);
    font-size: 0.78rem;
    font-style: italic;
    line-height: 1.4;
    color: var(--text-dark, #000);
  }

  /* ══════════════════════════════════════════════════════════════════
     RESPONSIVE — collapse to a single column and freeze the composition.
     The offsets/drift are desktop composition tools: stacked, they slide
     blocks over their neighbours (the same failure LayoutC hit). The
     !important is required because both are inline (style: + rAF).
  ══════════════════════════════════════════════════════════════════ */
  @media (max-width: 900px) {
    .layout-scatter {
      /* Respect an author who asked for a TIGHT section while still capping the
         airy desktop defaults. min() means padY="0rem" really gives 0 here
         (before, this hardcoded 5rem and silently overrode it), while the 9rem
         default still resolves to the same 5rem it always did — so no section
         using the default shifts. */
      /* Split into longhands so `mobilePadY` can address the two edges
         independently (padding-block accepts `top bottom`); the shorthand
         above could only ever set them together.

         TOP — clamped, not just capped. Sections composed for desktop often
         set padY="0rem" and get their air from `minHeight` + `offsetY`
         instead; mobile releases the floor AND freezes the offsets, so every
         source of air vanishes at once and a section title ends up flush
         against whatever precedes it. The 5rem lower bound restores that
         lead-in, marking the break between one section and the next; the 7rem
         upper bound keeps the airy desktop values from ballooning.

         BOTTOM — capped only, so it may still go to 0: a heading should sit
         CLOSE to the thing it introduces.

         `mobilePadY` overrides both edges outright when set. */
      padding-block: var(
        --m-pad-y,
        clamp(5rem, var(--pad-y, 9rem), 7rem) /* top    */
          min(var(--pad-y, 9rem), 5rem)
      ); /* bottom */
      padding-inline: 1.5rem;

      /* Release the section floor. `minHeight` exists to reserve room for
         `offsetY` and parallax drift — and BOTH are frozen when the canvas
         stacks (see the rules below), so the reserve is dead weight by
         construction: a 56vh floor around 47px of title leaves ~270px of
         nothing. Inline `style:min-height` means !important is required.
         `mobileMinHeight` opts a single section back in — used where a `decor`
         graphic needs room, since decor is absolute and adds no height itself. */
      min-height: var(--m-min-h, auto) !important;
    }
    .layout-scatter__grid {
      /* 1fr by default; `mobileColumns` keeps a deliberate row intact instead */
      grid-template-columns: var(--m-cols, 1fr) !important;
      /* A desktop column gap (often 8rem = 112px) would eat a phone's width —
         three columns would be left ~30px each. Cap it so the cells, not the
         gutters, get the room. */
      column-gap: min(var(--col-gap, 3.5rem), 1rem);
      /* a fixed row beat is a wide-canvas device — let stacked rows breathe */
      grid-auto-rows: auto !important;
      /* Parallel columns are a wide-canvas device too: at phone width there is
         only one column, so fall back to plain row flow and drop the explicit
         row tracks — otherwise a direction="column" composition would try to
         stack sideways in a single column and collapse. */
      grid-auto-flow: row !important;
      grid-template-rows: none !important;
      row-gap: min(var(--row-gap, 7rem), 3.5rem);
    }
    /* every item spans the single column, in source order. Explicit heights
       are released too (a 55vh cell composed for a 12-col canvas becomes a
       dead letterbox at phone width); `minHeight` is kept, since it is only a
       floor and is what authors use to reserve deliberate breathing room.
       Both of those blanket rules can be retuned per instance with
       ScatterItem's `mobileWidth` / `mobileMinHeight` props. */
    .layout-scatter__grid :global(.scatter-item) {
      /* spans the row when stacking; `auto` when mobileColumns keeps a row,
         so items place themselves across those columns instead */
      grid-column: var(--m-item-col, 1 / -1) !important;
      grid-row: auto !important;
      transform: none !important;
      /* ScatterItem's `mobileWidth`, defaulting to the full column. When it IS
         set the item is deliberately narrower, so `margin-left` stops pinning
         it left and defers to `align` (ScatterItem emits --m-margin-left only
         in that case). max-width tracks the same value so a mobileWidth wider
         than the column is not silently clamped back to 100%. */
      width: var(--m-width, 100%) !important;
      max-width: var(--m-width, 100%) !important;
      margin-left: var(--m-margin-left, 0) !important;
      height: auto !important;
      /* ScatterItem's `mobileMinHeight`, falling back to the desktop
         `minHeight` (--item-min-h) so the documented "minHeight is kept on
         mobile" behaviour is unchanged when no override is given. With neither
         set the var() is invalid at computed-value time and min-height simply
         resolves to `auto` — i.e. no floor, exactly as before. */
      min-height: var(--m-min-h, var(--item-min-h)) !important;
      align-self: start !important;
      /* ScatterItem's `mobileOffsetY`. The transform above is frozen, so a
         phone-only nudge has to be a margin — which is the better tool anyway,
         since it RESERVES the space it creates instead of sliding the item over
         whatever follows. Default 0 keeps every untouched item where it is. */
      margin-block-start: var(--m-offset-y, 0);
      /* ScatterItem's `trimBottom` is DESKTOP ONLY, and this is what enforces
         it. The rule exists because the transform above is frozen here: with no
         offsetY there is no vacated space to reclaim, so a negative
         margin-block-end would stop removing a hole and start pulling the next
         item into an overlap. `!important` because the trim is an inline style
         on the element. */
      margin-block-end: 0 !important;
    }

    /* Empty items are desktop spacers — a cell reserved to push its neighbours
       into position on a wide canvas. On a phone that cell only steals width
       from the real content, so drop it out of the flow. */
    .layout-scatter__grid :global(.scatter-item:empty) {
      display: none !important;
    }

    /* Media fills its cell. The `width` prop on a media primitive is an
       INTRA-COLUMN device sized for a wide canvas — every use in this article
       is viewport-relative (20vw, 24vw…), which resolves to 75–90px on a
       375px phone and is what makes these photos look like thumbnails. The
       cell is already narrow here, so the media should simply fill it.
       MediaAudio is deliberately excluded: it sets its own mobile width. */
    .layout-scatter__grid :global(.scatter-item .media-photo),
    .layout-scatter__grid :global(.scatter-item .media-loop),
    .layout-scatter__grid :global(.scatter-item .media-video) {
      width: 100% !important;
      margin-inline: 0 !important;
    }
  }
</style>
