<!-- LayoutHeroFull.svelte
     Full-bleed background image/video with a two-column content grid
     and a configurable gradient scrim rendered between the background
     and the content.

     Good for: full-screen chapter headers, cinematic text-over-photo
     intros, or any section where you need photo-behind + columns-above.

     ─── Props ────────────────────────────────────────────────────────
       imageSrc      {string}   shorthand: raw <img> background
       scrim         {string}   'none'|'bottom'|'top'|'both'|
                                'left'|'right'|'full'
       scrimStrength {number}   0–1, multiplies every scrim stop
       columns       {string}   CSS widths for the two content columns,
                                e.g. '40% 60%' or '1fr 1fr'
       minHeight     {string}   CSS min-height of the section
       colAlign      {string}   vertical alignment of column content
                                within the section: 'start'|'center'|'end'

     ─── Slots ────────────────────────────────────────────────────────
       bg     MediaPhoto, MediaLoop, raw <img>/<video>, etc.
              Fills the background absolutely.
              (If omitted, imageSrc is used instead.)
       left   Free HTML content — left column, rendered above the scrim.
       right  Free HTML content — right column, rendered above the scrim.
-->
<script>
  /** @type {string} shorthand background image URL */
  export let imageSrc = "";
  /**
   * @type {'none'|'bottom'|'top'|'both'|'left'|'right'|'full'}
   * Which gradient scrim to apply between the background and content.
   */
  export let scrim = "bottom";
  /** @type {number} 0–1 opacity multiplier applied to every scrim colour stop */
  export let scrimStrength = 0.75;
  /**
   * CSS column widths for the two content columns, substituted directly
   * into grid-template-columns after the 1/16 left margin.
   * e.g. '45% 45%', '1fr 1fr', '55% 35%'
   */
  export let columns = "1fr 1fr";
  /** @type {string} CSS min-height of the section */
  export let minHeight = "80svh";
  /**
   * @type {'start'|'center'|'end'}
   * Vertical alignment of the column content inside the section grid.
   */
  export let colAlign = "end";

  // ── Reframing the `bg` slot ─────────────────────────────────────────────
  // These heroes are composed around LANDSCAPE photographs. `object-fit: cover`
  // fills the section and crops whatever does not fit, keeping the MIDDLE of the
  // photo — which is rarely where the subject is. The props below re-aim that
  // crop, per instance.
  //
  // The model: a cover-cropped backdrop with a FOCAL POINT.
  //   bgX / bgY    where the focal point sits in the photo, as `object-position`
  //                percentages (0% = left/top, 100% = right/bottom). Default 50%.
  //   bgScale      zoom around that same point. Unset = plain cover (no
  //                transform at all); 1.3 = 30% closer. The section is
  //                overflow:hidden, so the excess is clipped cleanly.
  //
  // `transform-origin` is tied to the same X/Y, so the focal point stays put
  // while you scale — pick the point first, then zoom.
  //
  // ── Two tiers, and how they interact ──
  // `bgX/bgY/bgScale` are the BASE: they apply at every width. The `mobile*`
  // twins override them below 768px, and fall back to the base when unset — so
  // a mobile-only value behaves exactly as before, and a base-only value also
  // governs the phone unless you deliberately override it.
  //
  //   <LayoutHeroFull bgY="70%"                              <!-- all widths -->
  //                   mobileBgX="78%" mobileBgY="85%" mobileBgScale="1.3" />
  //
  // Every one of them defaults to the pre-existing behaviour (`50% 50%`, no
  // transform), so a hero that sets none renders byte-for-byte as before.
  // The mobile four emit `--m-*` properties read ONLY inside the ≤768px query
  // (guide §8); the base three emit `--bg-*` read only by the base rule.

  /** @type {string} focal point, horizontal, all widths — default '50%' */
  export let bgX = "";
  /** @type {string} focal point, vertical, all widths — default '50%' */
  export let bgY = "";
  /** @type {string|number} zoom around the focal point, all widths — default: none */
  export let bgScale = "";

  /** @type {string} mobile `min-height` of the section — default: `minHeight` */
  export let mobileMinHeight = "";
  /** @type {string|number} mobile zoom — default: `bgScale`, else none */
  export let mobileBgScale = "";
  /** @type {string} mobile focal point, horizontal — default: `bgX`, else '50%' */
  export let mobileBgX = "";
  /** @type {string} mobile focal point, vertical — default: `bgY`, else '50%' */
  export let mobileBgY = "";

  // Built in JS rather than as `scale(var(--bg-scale, 1))` so that an unset
  // scale emits NO transform at all. `scale(1)` is visually identity but still
  // promotes the image to its own compositing layer, which is a cost worth not
  // paying on every hero that never asked to be zoomed.
  $: bgTransform = bgScale ? `scale(${bgScale})` : "";
  $: mobileBgTransform = mobileBgScale ? `scale(${mobileBgScale})` : "";
</script>

<!-- `--hero-min-h` mirrors the inline min-height: the mobile rule can only beat an
     inline style with !important, which leaves it no way to read what it is
     overriding, so it needs the same value available as a custom property. Same
     two-level fallback ScatterItem uses for `mobileMinHeight`. -->
<section
  class="layout-hero-full"
  style:min-height={minHeight}
  style:--hero-min-h={minHeight}
  style:--m-min-h={mobileMinHeight || undefined}
  style:--bg-x={bgX || undefined}
  style:--bg-y={bgY || undefined}
  style:--bg-transform={bgTransform || undefined}
  style:--m-bg-x={mobileBgX || undefined}
  style:--m-bg-y={mobileBgY || undefined}
  style:--m-bg-transform={mobileBgTransform || undefined}
  style:--cols={columns}
  style:--col-align={colAlign === "start"
    ? "flex-start"
    : colAlign === "center"
      ? "center"
      : "flex-end"}
>
  <!-- ── Background ── -->
  <div class="layout-hero-full__bg" aria-hidden="true">
    <slot name="bg">
      {#if imageSrc}
        <img src={imageSrc} alt="" class="layout-hero-full__bg-img" />
      {/if}
    </slot>
  </div>

  <!-- ── Scrim ── -->
  {#if scrim !== "none"}
    <div
      class="layout-hero-full__scrim layout-hero-full__scrim--{scrim}"
      style="--scrim-alpha:{scrimStrength}"
      aria-hidden="true"
    ></div>
  {/if}

  <!-- ── Content grid ── -->
  <div class="layout-hero-full__grid">
    <div class="layout-hero-full__left">
      <slot name="left" />
    </div>

    <div class="layout-hero-full__right">
      <slot name="right" />
    </div>
  </div>
</section>

<style>
  /* ─── Section shell ─────────────────────────────────────────────
     position:relative contains the absolute background layers.
     overflow:hidden clips parallax overflow cleanly.           */
  .layout-hero-full {
    position: relative;
    width: 100%;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    justify-content: var(--col-align, flex-end);
  }

  /* ─── Background ────────────────────────────────────────────── */
  .layout-hero-full__bg {
    position: absolute;
    inset: 0;
    z-index: 0;
  }

  /* Raw <img> shorthand */
  .layout-hero-full__bg-img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  /* MediaPhoto / MediaLoop slotted into bg */
  .layout-hero-full__bg :global(.media-photo),
  .layout-hero-full__bg :global(.media-loop),
  .layout-hero-full__bg :global(figure) {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
  }
  .layout-hero-full__bg :global(.media-photo__stage),
  .layout-hero-full__bg :global(.media-loop__stage) {
    height: 100%;
    aspect-ratio: unset;
  }
  /* The framing rule, for the raw <img> shorthand AND anything slotted into
     `bg`. Every var falls back to the original behaviour — `50% 50%` (which is
     what `center` meant) and no transform — so a hero that sets no bg props
     renders exactly as it did before these existed. */
  .layout-hero-full__bg-img,
  .layout-hero-full__bg :global(.media-photo__img),
  .layout-hero-full__bg :global(.media-loop__video),
  .layout-hero-full__bg :global(.media-loop__poster),
  .layout-hero-full__bg :global(img) {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;

    object-position: var(--bg-x, 50%) var(--bg-y, 50%);
    transform: var(--bg-transform, none);
    transform-origin: var(--bg-x, 50%) var(--bg-y, 50%);
  }

  /* ─── Scrim gradients ────────────────────────────────────────── */
  .layout-hero-full__scrim {
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
  }

  .layout-hero-full__scrim--bottom {
    background: linear-gradient(
      to bottom,
      rgba(7, 8, 15, 0) 0%,
      rgba(7, 8, 15, calc(0.25 * var(--scrim-alpha, 1))) 45%,
      rgba(7, 8, 15, calc(0.8 * var(--scrim-alpha, 1))) 80%,
      rgba(7, 8, 15, calc(0.92 * var(--scrim-alpha, 1))) 100%
    );
  }
  .layout-hero-full__scrim--top {
    background: linear-gradient(
      to top,
      rgba(7, 8, 15, 0) 0%,
      rgba(7, 8, 15, calc(0.8 * var(--scrim-alpha, 1))) 100%
    );
  }
  .layout-hero-full__scrim--both {
    background: linear-gradient(
      to bottom,
      rgba(7, 8, 15, calc(0.6 * var(--scrim-alpha, 1))) 0%,
      rgba(7, 8, 15, 0) 40%,
      rgba(7, 8, 15, 0) 60%,
      rgba(7, 8, 15, calc(0.6 * var(--scrim-alpha, 1))) 100%
    );
  }
  .layout-hero-full__scrim--left {
    background: linear-gradient(
      to right,
      rgba(7, 8, 15, calc(0.88 * var(--scrim-alpha, 1))) 0%,
      rgba(7, 8, 15, calc(0.28 * var(--scrim-alpha, 1))) 55%,
      rgba(7, 8, 15, 0) 100%
    );
  }
  .layout-hero-full__scrim--right {
    background: linear-gradient(
      to left,
      rgba(7, 8, 15, calc(0.88 * var(--scrim-alpha, 1))) 0%,
      rgba(7, 8, 15, calc(0.28 * var(--scrim-alpha, 1))) 55%,
      rgba(7, 8, 15, 0) 100%
    );
  }
  .layout-hero-full__scrim--full {
    background: rgba(7, 8, 15, calc(0.55 * var(--scrim-alpha, 1)));
  }

  /* ─── Content grid ───────────────────────────────────────────
     Sits above the scrim (z-index: 2).
     Uses the same 1/16-margin + two-col rhythm as other layouts.
     --cols is substituted directly, supporting '40% 60%' or 'fr' units. */
  .layout-hero-full__grid {
    position: relative;
    z-index: 2;
    width: 100%;
    display: grid;
    grid-template-columns:
      calc(100% / 16) /* left margin  */
      var(--cols, 1fr 1fr) /* content cols */
      calc(100% / 16); /* right margin */
    column-gap: 0;
    align-items: var(--col-align, center);
    /* min-height so the grid fills the section when content is short */
    min-height: inherit;
  }

  /* ─── Left column ─── */
  .layout-hero-full__left {
    grid-column: 2;
    padding: 4rem 4rem 8rem 0;
  }

  /* ─── Right column ─── */
  .layout-hero-full__right {
    grid-column: 3;
    padding: 4rem 0 4rem 2.5rem;
  }

  /* ─── Typography for content rendered above the scrim ──────────
     These rules target slotted content in left/right columns.
     All sizes use clamp() so they scale between mobile and wide.
     Colours default to light (for dark scrims); override per-use
     with a class on the slotted element.                        */

  /* h1 — large display / chapter title */
  .layout-hero-full__left :global(h1),
  .layout-hero-full__right :global(h1) {
    font-family: var(--font-display, "Lato", sans-serif);
    font-weight: 800;
    font-size: clamp(2.8rem, 8vw, 8rem);
    line-height: 1.02;
    letter-spacing: -0.035em;
    color: #f0ebe0;
  }

  /* h2 — section heading */
  .layout-hero-full__left :global(h2),
  .layout-hero-full__right :global(h2) {
    font-family: var(--font-display, "Lato", sans-serif);
    font-weight: 480;
    font-size: clamp(1.8rem, 4vw, 3.6rem);
    line-height: 1.08;
    letter-spacing: -0.025em;
    color: #f0ebe0;
    margin: 0 0 0.5em;
  }

  /* h3 — sub-heading / label */
  .layout-hero-full__left :global(h3),
  .layout-hero-full__right :global(h3) {
    font-family: var(--font-display, "Lato", sans-serif);
    font-weight: 700;
    font-size: clamp(1.1rem, 2vw, 1.6rem);
    line-height: 1.25;
    letter-spacing: -0.01em;
    color: #f0ebe0;
    margin: 0 0 0.6em;
  }

  /* h4/h5 — eyebrow or supporting label */
  .layout-hero-full__left :global(h4),
  .layout-hero-full__left :global(h5),
  .layout-hero-full__right :global(h4),
  .layout-hero-full__right :global(h5) {
    font-family: var(--font-display, "Lato", sans-serif);
    font-weight: 400;
    font-size: clamp(1.4rem, 3vw, 2.6rem);
    line-height: 1.15;
    letter-spacing: -0.015em;
    color: #f0ebe0;
  }

  /* Body copy */
  .layout-hero-full__left :global(p),
  .layout-hero-full__right :global(p) {
    font-family: var(--font-body, "Bitter", serif);
    font-size: clamp(0.95rem, 1.6vw, 1.15rem);
    line-height: 1.68;
    color: rgba(240, 235, 224, 0.85);
    max-width: 52ch;
    margin: 0 0 1em;
  }

  /* Strong / highlight inside headings */
  .layout-hero-full__left :global(strong),
  .layout-hero-full__right :global(strong) {
    color: var(--dark-gold, #d7a50e);
    font-weight: inherit;
  }

  /* ─── Responsive: stack single column below 768 px ───────── */
  @media (max-width: 768px) {
    /* ── Mobile reframing of the bg photo (see the prop block up top) ──
       Every var falls back to the desktop behaviour, so a hero that sets none
       of the four props renders exactly as before: full `minHeight`, centred
       crop, no zoom. These are the ONLY rules that read --m-bg-* / --m-min-h,
       which is what keeps desktop untouchable. */
    .layout-hero-full {
      min-height: var(--m-min-h, var(--hero-min-h)) !important;
    }

    /* Covers the raw <img> shorthand AND anything slotted into `bg`
       (MediaPhoto / MediaLoop poster / video), matching the base rule group. */
    .layout-hero-full__bg-img,
    .layout-hero-full__bg :global(.media-photo__img),
    .layout-hero-full__bg :global(.media-loop__video),
    .layout-hero-full__bg :global(.media-loop__poster),
    .layout-hero-full__bg :global(img) {
      /* Two-level fallback: the mobile value if given, else the base `bg*`
         value, else the original default. So a base-only setting still governs
         the phone, and a mobile-only setting behaves exactly as it did before
         the base tier existed. */
      object-position: var(--m-bg-x, var(--bg-x, 50%))
        var(--m-bg-y, var(--bg-y, 50%));
      /* origin tied to the same focal point, so scaling zooms AROUND it
         instead of drifting away from it */
      transform: var(--m-bg-transform, var(--bg-transform, none));
      transform-origin: var(--m-bg-x, var(--bg-x, 50%))
        var(--m-bg-y, var(--bg-y, 50%));
    }

    .layout-hero-full__grid {
      grid-template-columns: calc(100% / 16) 1fr calc(100% / 16);
    }

    .layout-hero-full__left,
    .layout-hero-full__right {
      grid-column: 2;
      padding: 2.5rem 0;
    }

    .layout-hero-full__right {
      padding-top: 0;
    }
  }
</style>
