<!-- ScatterItem.svelte — one cell on a LayoutScatter canvas.

  Wraps any content (a media primitive, a <figure> with caption, paragraphs, a
  subtitle) and gives it three independent controls:

    · WHERE   `col` / `row`     — the grid span it claims on the canvas
    · NUDGE   `offsetX/offsetY` — a free visual shift off its row baseline;
                                  purely transform-based, so it never disturbs
                                  the flow of its siblings (that is what makes
                                  overlaps and stagger safe)
    · DEPTH   `parallax`        — px of scroll drift; different rates between
                                  neighbours is what separates the planes

  Unlike LayoutCanvas cells, the content here is NOT forced to fill a wrapper:
  a MediaPhoto/MediaLoop/MediaVideo keeps its own `ratio`, `fit`, `width` and
  `align` props, uncropped. Set the size with `width` here (or the media's own
  `width`) and the shape with the media's `ratio`.

  ─── Usage ──────────────────────────────────────────────────────────────────
    <ScatterItem col="1 / 6" offsetY="4rem" parallax={280}>
      <MediaPhoto src="…" ratio="3/4" />
    </ScatterItem>

    <ScatterItem col="8 / 12" offsetY="-5rem" parallax={90} reveal="fade">
      <p>A paragraph is just another cell…</p>
    </ScatterItem>

  ─── Decoration inside an item ──────────────────────────────────────────────
    A <ParallaxDecor> can live inside a ScatterItem so it travels WITH that
    item instead of sitting on the section backdrop (for the backdrop, use
    LayoutScatter's `decor` slot instead). Two rules:

      1. Give the decor a NEGATIVE z — `z={-1}`. This item is a positioned box,
         so a decor at z:0 would paint ON TOP of the item's own text the moment
         a reveal/AnimTitle transition finishes and the text's temporary
         stacking context disappears. A negative z keeps it behind for good.

      2. This item is transformed (offsets + parallax drift), so it becomes the
         decor's containing block AND its movement COMPOUNDS with the decor's
         own `rate`. For a single clean drift set `parallax={0}` here and let
         the decor's `rate` do the moving; otherwise treat the sum as intended.

    <ScatterItem col="1 / 7" parallax={0}>
      <ParallaxDecor src="…" width="30rem" top="-4rem" left="-6rem"
                     rate={260} z={-1} />
      <h2>A title the graphic sits behind</h2>
    </ScatterItem>

  ─── Props ──────────────────────────────────────────────────────────────────
    col       CSS grid-column, e.g. '1 / 6', 'span 4', '3'
    row       CSS grid-row (optional; items auto-flow in source order)
    offsetX   horizontal nudge, any CSS length (negative allowed)
    offsetY   vertical nudge   (negative = up, pulls the item off its baseline)
    parallax  drift in px per unit of scroll offset. 0 = pinned.
              Higher → moves more → reads as closer to the viewer.
    z         CSS z-index for deliberate overlaps between items. Items paint
              above the section's decor layer by default; a negative value
              drops this item BEHIND that layer.
    width     width WITHIN the claimed span (e.g. '80%') — extra intra-cell air
    align     'start' | 'center' | 'end' — placement when width < 100%
    height    explicit box height. Empty (default) = AUTO — see below
    minHeight height floor; reserves room without capping growth
    alignY    'start' | 'center' | 'end' | 'stretch' — vertical counterpart of
              `align`; where the item sits inside its grid row
    reveal    'fade' | 'slide-up' | 'scale' | 'none'   (default 'slide-up')
    delay     reveal delay in ms

  ─── Sizing model: width leads, height follows ──────────────────────────────
    `height` defaults to auto ON PURPOSE. A media primitive sizes itself from
    its `ratio`, which is width-driven and therefore resize-proof — so the
    column span (`col`) and `width` decide how big an item is, and the height
    falls out of that. Reach for `height`/`minHeight` only to override a single
    cell (a text block you want to fill a tall row, a media you want cropped to
    a fixed band). Setting `height` does NOT stretch a slotted media: it keeps
    its ratio and is placed inside the taller box per `alignY`.

    `offsetY` is a TRANSFORM: it moves an item visually but reserves no space,
    so neighbours do not reflow around it and heavy offsets can crowd the next
    row. `minHeight` here (or `rowHeight` / `minHeight` on LayoutScatter) is how
    you buy that space back.

    reveal    'fade' | 'slide-up' | 'scale' | 'none'   (default 'slide-up')
    delay     reveal delay in ms
-->
<script>
  import { onMount, getContext } from "svelte";
  import { SCATTER_CTX } from "./scatterContext.js";

  /** @type {string} CSS grid-column, e.g. '1 / 6' */
  export let col = "";
  /** @type {string} CSS grid-row (optional) */
  export let row = "";
  /** @type {string} horizontal nudge */
  export let offsetX = "0px";
  /** @type {string} vertical nudge (negative = up) */
  export let offsetY = "0px";
  /**
   * @type {string} trailing space to RECLAIM from the section, any CSS length,
   * or the keyword 'offset'. Empty (default) = none. DESKTOP ONLY (>900px).
   *
   * Why this exists: `offsetY` and `parallax` are transforms, so they are
   * painted but not laid out — the grid still sizes this item's row from its
   * untransformed box. Push an item up and it leaves its whole footprint
   * behind, which is why an offset-heavy composition ends in dead space. The
   * hole at the foot of a section is exactly the negative `offsetY` of whatever
   * item sits lowest in LAYOUT order.
   *
   * This emits a negative `margin-block-end`, which removes that space from the
   * flow without moving anything on screen:
   *
   *   trimBottom="offset"   cancel my own offsetY — the usual case, and it
   *                         cannot fall out of sync when the offset is retuned
   *   trimBottom="16rem"    reclaim a specific amount (positive = remove)
   *
   * Safe limit: trim no more than the item was offset up by. Beyond that the
   * item's visual box drops below the shortened flow box, and the section is
   * `overflow: clip`, so it would start cutting content rather than space.
   *
   * 'offset' is ignored when `offsetY` is positive (the item was pushed DOWN,
   * so there is nothing to reclaim).
   *
   * Does NOT recover parallax drift — that is scroll-dependent and changes
   * every frame, so no static margin can absorb it. Lower the item's `parallax`
   * rate instead.
   */
  export let trimBottom = "";
  /**
   * @type {string} extra vertical room for this item on MOBILE only (≤900px),
   * any CSS length; negative pulls it up. Empty (default) = none.
   *
   * NOTE: applied as a MARGIN, not as a transform. That is deliberate, and is why
   * this is a separate prop rather than a `mobileOffsetY` that feeds `offsetY`.
   * `offsetX/offsetY` are transforms, and the mobile rules kill them
   * (`transform: none !important`) precisely because a transform reserves no
   * space: stacked in one column it slides a block over its neighbour instead
   * of moving it. A margin reserves what it creates, so it is the correct tool
   * for hand-tuning vertical rhythm on a phone — and it composes with the
   * section-level `mobilePadY` rather than fighting it.
   *
   * Inert above 900px: it emits `--m-offset-y`, read only in LayoutScatter's
   * mobile block, so desktop `offsetY` is untouched.
   */
  export let mobileOffsetY = "";
  /** @type {number} parallax drift in px; 0 = pinned */
  export let parallax = 0;
  /** @type {number|string} z-index for deliberate overlaps */
  export let z = "";
  /** @type {string} width within the claimed span */
  export let width = "100%";
  /**
   * @type {string} width on MOBILE only (≤900px), any CSS width.
   * Empty (default) = the shared mobile behaviour: the item fills the single
   * column (100%).
   *
   * Needed because the mobile block forces `width: 100% !important` on every
   * item — the desktop `width` is an intra-column device sized for a 12-column
   * canvas, so it is deliberately released when the grid collapses. This prop
   * re-opens that one value for a single instance, e.g. a logo or a pull-quote
   * that should not run the full width of a phone.
   *
   * The `align` prop is honoured again whenever this is set (the mobile block
   * otherwise pins every item left), so `align="center"` + `mobileWidth="60%"`
   * gives a centred 60% cell.
   *
   * Inert above 900px: it emits `--m-width`, read only in LayoutScatter's
   * mobile block, so the desktop `width` is untouched.
   */
  export let mobileWidth = "";
  /** @type {'start'|'center'|'end'} placement when width < 100% */
  export let align = "start";
  /**
   * @type {string} explicit box height, e.g. '32rem', '55vh'.
   * Empty (the default) = AUTO: the item is as tall as its content, so a
   * media's own `ratio` — a width-driven property — keeps deciding the height.
   * Set this only to override that for a particular cell.
   */
  export let height = "";
  /** @type {string} height floor, e.g. '20rem'. Empty = none. Handy to reserve
   *  room for a short text cell so its neighbours' `offsetY` has space to move
   *  into without colliding. */
  export let minHeight = "";
  /**
   * @type {string} height floor on MOBILE only (≤900px), any CSS length.
   * Empty (default) = whatever `minHeight` says, which the mobile block keeps.
   *
   * Unlike `width`, `minHeight` is NOT released when the grid collapses — it is
   * only a floor, and reserving deliberate breathing room usually still reads
   * correctly in one column. But a floor composed against a wide canvas can be
   * far too tall on a phone (or too short, once a neighbour's `mobileOffsetY`
   * moves into it), so this overrides it for a single instance. Use '0' to drop
   * the desktop floor entirely on mobile.
   *
   * Inert above 900px: it emits `--m-min-h`, read only in LayoutScatter's
   * mobile block, so the desktop `minHeight` is untouched.
   */
  export let mobileMinHeight = "";
  /**
   * @type {'start'|'center'|'end'|'stretch'} vertical placement of this item
   * inside its grid row — the counterpart of `align` on the horizontal axis.
   * The canvas aligns items to the top by default; 'center'/'end' float a short
   * item against a taller neighbour, 'stretch' fills the row.
   */
  export let alignY = "start";
  /** @type {'fade'|'slide-up'|'scale'|'none'} entrance animation */
  export let reveal = "none";
  /** @type {number} reveal delay in ms */
  export let delay = 0;

  let className = "";
  export { className as class };

  // width/align → margin-inline (same model as the media primitives' `align`)
  $: alignMargin =
    align === "center" ? "auto" : align === "end" ? "auto 0" : "0 auto";

  // `trimBottom` → a negative margin-block-end, which shrinks what this item
  // contributes to the grid's row height without moving it on screen.
  //
  // 'offset' reuses `offsetY` verbatim: it is already the negative length we
  // want, so the trim and the offset can never disagree. A positive `offsetY`
  // means the item was pushed DOWN and left no hole, so it trims nothing.
  // Any other value is treated as an amount to REMOVE, hence the -1.
  $: trimBottomCSS =
    trimBottom === ""
      ? ""
      : trimBottom === "offset"
        ? String(offsetY).trim().startsWith("-")
          ? offsetY
          : ""
        : `calc(-1 * (${trimBottom}))`;

  // Mobile `margin-left`, emitted ONLY when `mobileWidth` is set. The mobile
  // block pins every item left (`margin-left: 0 !important`) to undo the
  // desktop alignMargin, which is right while items are full-width. Once an
  // item is deliberately narrower than its column that pin is wrong, so hand
  // the left margin back to `align`. The right margin needs no help: the
  // mobile block never touches it, so alignMargin's own value still applies.
  $: mobileMarginLeft = mobileWidth
    ? align === "start"
      ? "0"
      : "auto"
    : "";

  let el;
  let visible = false;

  // The drift LayoutScatter pushes in; composed with the static offsets so the
  // item's anchor survives at every scroll position.
  let drift = 0;
  $: transform = `translate(${offsetX}, ${offsetY}) translateY(${drift}px)`;

  const ctx = getContext(SCATTER_CTX);

  onMount(() => {
    // Register for the parent's shared rAF loop. `entry.rate` is read live, so
    // changing the `parallax` prop retunes the drift without re-registering.
    const entry = {
      get rate() {
        return parallax;
      },
      apply(px) {
        drift = px;
      },
    };
    const unregister = ctx?.register?.(entry);

    // Entrance reveal — one observer per item, disconnected after firing.
    let io;
    if (reveal === "none") {
      visible = true;
    } else {
      io = new IntersectionObserver(
        ([e]) => {
          if (e.isIntersecting) {
            visible = true;
            io.disconnect();
          }
        },
        { threshold: 0.08, rootMargin: "0px 0px -5% 0px" },
      );
      if (el) io.observe(el);
    }

    return () => {
      unregister?.();
      io?.disconnect();
    };
  });
</script>

<!-- The --m-* custom properties below are the mobile overrides. They are INERT
     above 900px — nothing outside LayoutScatter's mobile block reads them — so
     the desktop values on the same element are never affected.

     `--item-min-h` mirrors the inline `min-height`: the inline value serves
     desktop, and the mobile block needs the same number available as a custom
     property because it can only beat an inline style with !important, which
     leaves it no way to read what it is overriding. -->
<div
  bind:this={el}
  class="scatter-item scatter-item--{reveal} {className}"
  class:is-visible={visible}
  style:grid-column={col || undefined}
  style:grid-row={row || undefined}
  style:z-index={z === "" ? undefined : z}
  style:width
  style:height={height || undefined}
  style:min-height={minHeight || undefined}
  style:align-self={alignY || undefined}
  style:margin-inline={alignMargin}
  style:margin-block-end={trimBottomCSS || undefined}
  style:transform
  style:--m-offset-y={mobileOffsetY || undefined}
  style:--m-width={mobileWidth || undefined}
  style:--m-margin-left={mobileMarginLeft || undefined}
  style:--m-min-h={mobileMinHeight || undefined}
  style:--item-min-h={minHeight || undefined}
  style:--rd="{delay}ms"
>
  <slot />
</div>

<style>
  .scatter-item {
    position: relative;
    /* min-width:0 stops long words / wide media from blowing out the grid track */
    min-width: 0;
    will-change: transform;
  }

  /* ── Entrance reveals ──
     Only opacity/filter animate here: `transform` is owned by the parallax
     drift + offsets, so animating it too would fight the rAF loop. */
  .scatter-item--fade,
  .scatter-item--slide-up,
  .scatter-item--scale {
    opacity: 0;
    transition: opacity 0.8s cubic-bezier(0.16, 1, 0.3, 1) var(--rd, 0ms);
  }
  .scatter-item.is-visible {
    opacity: 1;
  }

  /* slide-up / scale add their motion on an inner wrapper-free basis via
     clip-path & filter, which do not collide with the transform above. */
  .scatter-item--slide-up > :global(*) {
    transition: translate 0.8s cubic-bezier(0.16, 1, 0.3, 1) var(--rd, 0ms);
    translate: 0 22px;
  }
  .scatter-item--slide-up.is-visible > :global(*) {
    translate: 0 0;
  }

  .scatter-item--scale > :global(*) {
    transition: scale 0.9s cubic-bezier(0.16, 1, 0.3, 1) var(--rd, 0ms);
    scale: 0.97;
  }
  .scatter-item--scale.is-visible > :global(*) {
    scale: 1;
  }

  @media (prefers-reduced-motion: reduce) {
    .scatter-item {
      will-change: auto;
    }
    .scatter-item > :global(*) {
      translate: none !important;
      scale: none !important;
      transition: opacity 0.4s ease !important;
    }
  }
</style>
