<!-- LayoutHeroMagazine.svelte
     Editorial magazine hero: free-form two-zone layout with a portrait
     photo top-left, a large flush headline bottom-left, a cityscape photo
     filling the right column, two small tagline blocks, a freely-placed
     decorative PNG glow that drifts with parallax, and a swappable
     full-bleed background layer (transparent street-map PNG by default).

     ─── Reveal animation sequence ───────────────────────────────────────
       The hero is always in the viewport on load, so all ScrollReveal
       IntersectionObservers fire immediately — stagger is controlled
       entirely by the `delay` props:
         1. h1 headline words   — AnimTitle stagger,         delay   0 ms
         2. right / cityscape   — ScrollReveal slide-left,   delay 400 ms
         3. left / portrait     — ScrollReveal fade,         delay 700 ms
         4. small tagline texts — ScrollReveal fade,         delay 1000 ms
         5. decorative glow PNG — ScrollReveal scale,        delay 1200 ms

     ─── Parallax depth model ────────────────────────────────────────────
       Formula (identical to LayoutHeroParallax):
         progress = sectionEl.getBoundingClientRect().top / window.innerHeight
         offset   = progress * 0.5
         element.style.transform = `translateY(${offset * rate}px)`

       Higher rate → element moves MORE → perceived as CLOSER to viewer
       Lower  rate → element barely moves → perceived as DEEPER / farther

       Default depth stack (back → front):
         decor glow    rate 1000 — distant sky glow, drifts the most* (deepest)
         cityscape     rate  900 — background landscape, slow drift
         tagline-bottom rate 700 — mid-ground floating annotation
         headline      rate 640 — billboard text
         tagline-top   rate 320 — mid-ground floating annotation
         portrait      rate 280 — foreground character
       (*the displacement is `offset * rate`; the offset is tiny, so even
        the "deepest" element needs a large rate to drift visibly.)

       Special case — decor glow: its free placement (top/right/bottom/left
       props) is composed with an optional base translate nudge and the
       parallax Y displacement in JS, so the anchor is maintained at all
       scroll states:
         decorRef.style.transform =
           `translate(${decorTranslate}) translateY(${offset * rateDecor}px)`

     ─── Slots ────────────────────────────────────────────────────────────
       background      OPTIONAL full-bleed backdrop behind everything. Leave
                       empty to fall back to the `bgImage` PNG; drop in an
                       inline <svg> (or anything) here to swap backgrounds —
                       e.g. an SVG street map instead of the PNG.
       headline        AnimTitle (or plain h1) goes here; no wrapper needed
       photo-left      Portrait image (MediaPhoto with ratio="2/3" or "3/4")
       photo-right     Cityscape / right photo — fills the full column height
       tagline-top     Small text, appears to the right of the portrait
       tagline-bottom  Small text, appears below the cityscape on the right

     ─── Props ────────────────────────────────────────────────────────────
       bg                Section background colour
       minHeight         CSS min-height
       parallax          Enable/disable the rAF scroll parallax

       Background layer (used only when the `background` slot is empty):
       bgImage           URL of the backdrop PNG (transparent street map)
       bgOpacity         0–1 opacity of the backdrop          (default 0.6)
       bgSize            CSS background-size for the <img>     (default cover)
       bgPosition        CSS object-position for the <img>     (default center)

       Decorative glow PNG (the configurable parallax element):
       decorSrc          URL of the glow graphic (grafics_portada_02.webp)
       decorWidth        CSS width of the glow                (default 34rem)
       decorOpacity      0–1 opacity of the glow              (default 1)
       decorTop/Right/Bottom/Left  CSS offsets to anchor the glow freely
                         (each defaults to 'auto' — set the two you need)
       decorTranslate    base translate nudge string, e.g. '-50%, 0', that
                         the parallax Y is added on top of (default '0, 0')

       Per-element parallax rates (px of drift per unit of scroll offset):
       rateDecor         glow PNG                             (default 1000)
       rateCityscape     cityscape photo                      (default  900)
       rateTaglineTop    top tagline text                     (default  320)
       rateTaglineBottom bottom tagline                       (default  700)
       ratePortrait      portrait photo                       (default  280)
       rateHeadline      h1 headline                          (default  640)
-->
<script>
  import { onMount, onDestroy } from "svelte";
  import ScrollReveal from "$lib/anim/ScrollReveal.svelte";

  // ── Appearance ────────────────────────────────────────────────────────
  /** @type {string} */
  export let bg = "var(--bg-light, #F8F8F8)";
  /** @type {string} */
  export let minHeight = "90svh";

  // ── Background layer ──────────────────────────────────────────────────
  // A full-bleed backdrop behind every other element. Provide the
  // `background` slot to fully replace it (e.g. an inline <svg> street map);
  // otherwise these props drive a plain <img> fallback. This keeps the
  // backdrop strategy swappable — PNG today, SVG (or anything) tomorrow.
  /** @type {string} URL of the transparent street-map PNG backdrop */
  export let bgImage = "/media/grafics/grafics_portada_03.webp";
  /** @type {number} 0–1 opacity of the backdrop */
  export let bgOpacity = 0.6;
  /** @type {string} CSS object-fit sizing for the backdrop <img> */
  export let bgSize = "cover";
  /** @type {string} CSS object-position for the backdrop <img> */
  export let bgPosition = "center";

  // ── Decorative glow PNG (the configurable parallax element) ───────────
  // Replaces the old SVG gold circle. Freely placeable via the four offset
  // props, fine-nudged with `decorTranslate`, and drifts with `rateDecor`.
  /** @type {string} URL of the glow PNG */
  export let decorSrc = "/media/grafics/grafics_portada_02.webp";
  /** @type {string} CSS width of the glow (height follows the PNG ratio) */
  export let decorWidth = "34rem";
  /** @type {number} 0–1 opacity of the glow */
  export let decorOpacity = 1;
  /** @type {string} CSS offsets — set the two you need, leave the rest 'auto' */
  export let decorTop = "auto";
  export let decorRight = "auto";
  export let decorBottom = "2%";
  export let decorLeft = "10%";
  /** @type {string} base translate nudge the parallax Y is composed on top of */
  export let decorTranslate = "0, 0";

  // ── Parallax ──────────────────────────────────────────────────────────
  /** @type {boolean} set false to disable scroll parallax entirely */
  export let parallax = true;

  /**
   * Per-element parallax rates.
   * Unit: px of displacement per unit of scroll offset (offset = progress * 0.5).
   * Higher rate → more movement → perceived as closer to the viewer.
   */
  export let rateDecor = 1000; // glow PNG — drifts the most (deepest)
  export let rateCityscape = 900; // background landscape
  export let rateTaglineTop = 320; // mid-ground floating text
  export let rateTaglineBottom = 700; // mid-ground, slightly forward
  export let ratePortrait = 280; // foreground character
  export let rateHeadline = 640; // billboard text — maximum movement (closest)

  // ── DOM refs ──────────────────────────────────────────────────────────
  let sectionEl;
  let decorRef;
  let cityRef;
  let taglineTopRef;
  let portraitRef;
  let headlineRef;
  let taglineBottomRef;

  // ── rAF loop (same pattern as LayoutHeroParallax) ─────────────────────
  let rafId = 0;
  let ticking = false;
  let destroyed = false;

  function updateParallax() {
    if (!sectionEl || destroyed) return;

    const rect = sectionEl.getBoundingClientRect();
    const vh = window.innerHeight;
    // 0 = section top at viewport top; positive = section below; negative = above
    const progress = rect.top / vh;
    // Dampen to half: max displacement when section is fully off-screen
    const offset = progress * 0.5;

    // ── Elements ordered farthest → closest ───────────────────────────

    // Decor glow: compose its base translate nudge with the parallax Y so
    // its anchor (top/right/bottom/left) is maintained at any scroll state.
    if (decorRef)
      decorRef.style.transform = `translate(${decorTranslate}) translateY(${offset * rateDecor}px)`;

    // Cityscape: background landscape, slow drift
    if (cityRef)
      cityRef.style.transform = `translateY(${offset * rateCityscape}px)`;

    // Tagline texts: mid-ground floating annotations
    if (taglineTopRef)
      taglineTopRef.style.transform = `translateY(${offset * rateTaglineTop}px)`;
    if (taglineBottomRef)
      taglineBottomRef.style.transform = `translateY(${offset * rateTaglineBottom}px)`;

    // Portrait: foreground character, strong movement
    if (portraitRef)
      portraitRef.style.transform = `translateY(${offset * ratePortrait}px)`;

    // Headline: closest to viewer, maximum displacement for depth
    if (headlineRef)
      headlineRef.style.transform = `translateY(${offset * rateHeadline}px)`;

    ticking = false;
  }

  function onScroll() {
    if (ticking) return;
    ticking = true;
    rafId = requestAnimationFrame(updateParallax);
  }

  onMount(() => {
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (!parallax || prefersReduced) return;

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    updateParallax(); // set correct initial positions before first user scroll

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
  class="hero-mag"
  bind:this={sectionEl}
  style:background={bg}
  style:min-height={minHeight}
  style:--bg-opacity={bgOpacity}
  style:--decor-top={decorTop}
  style:--decor-right={decorRight}
  style:--decor-bottom={decorBottom}
  style:--decor-left={decorLeft}
  style:--decor-width={decorWidth}
  style:--decor-opacity={decorOpacity}
>
  <!-- ── 0. Background layer — full-bleed, behind everything ───────────
       Slot `background` fully replaces the fallback <img>, so the backdrop
       can be swapped (e.g. an inline SVG street map) without touching the
       rest of the hero. Empty slot → the `bgImage` PNG is used. -->
  <div class="hero-mag__bg" aria-hidden="true">
    <slot name="background">
      {#if bgImage}
        <img
          class="hero-mag__bg-img"
          src={bgImage}
          alt=""
          style:object-fit={bgSize}
          style:object-position={bgPosition}
        />
      {/if}
    </slot>
  </div>

  <!-- ── 5. Decorative glow PNG — absolute, freely placed, parallax ──
    Geometry (top/right/bottom/left/width/opacity) is driven by the
    --decor-* custom props set on the section above, so media queries can
    override them. bind:this is on this div — updateParallax overrides its
    transform with `translate(${decorTranslate}) translateY(${parallaxY}px)`.
    The inline transform below keeps the base nudge before JS hydrates (and
    is the final value when parallax is disabled). -->
  <div
    class="hero-mag__decor"
    aria-hidden="true"
    bind:this={decorRef}
    style:transform="translate({decorTranslate})"
  >
    <ScrollReveal variant="scale" delay={1200} duration={1000} threshold={0}>
      <img class="hero-mag__decor-img" src={decorSrc} alt="" />
    </ScrollReveal>
  </div>

  <!-- ══════════════════════════════
       LEFT ZONE
       · portrait + tagline-top (flex row, top)
       · headline (flex bottom, pushed down with margin-top:auto)
  ══════════════════════════════ -->
  <div class="hero-mag__left">
    <!-- Portrait row: portrait photo + tagline text side by side -->
    <div class="hero-mag__portrait-row">
      <!-- 3. Left photo (portrait) — fade, delay 700 ms -->
      <!-- bind:this on the wrapper div, not the ScrollReveal (which is a child) -->
      <div class="hero-mag__portrait" bind:this={portraitRef}>
        <ScrollReveal variant="fade" delay={700} duration={1000} threshold={0}>
          <slot name="photo-left" />
        </ScrollReveal>
      </div>

      <!-- 4a. Tagline top — fade, delay 1000 ms -->
      <div class="hero-mag__tagline-top" bind:this={taglineTopRef}>
        <ScrollReveal variant="fade" delay={1000} duration={800} threshold={0}>
          <slot name="tagline-top" />
        </ScrollReveal>
      </div>
    </div>

    <!-- 1. Headline — AnimTitle stagger is wired inside the slot, delay 0 ms -->
    <div class="hero-mag__headline" bind:this={headlineRef}>
      <slot name="headline" />
    </div>
  </div>

  <!-- ══════════════════════════════
       RIGHT ZONE
       · cityscape fills flex:1
       · tagline-bottom at bottom
  ══════════════════════════════ -->
  <div class="hero-mag__right">
    <!-- 2. Right photo (cityscape) — slide-left, delay 400 ms -->
    <div class="hero-mag__city" bind:this={cityRef}>
      <ScrollReveal
        variant="slide-left"
        delay={400}
        duration={1000}
        threshold={0}
      >
        <slot name="photo-right" />
      </ScrollReveal>
    </div>

    <!-- 4b. Tagline bottom — fade, delay 1050 ms -->
    <div class="hero-mag__tagline-bottom" bind:this={taglineBottomRef}>
      <ScrollReveal variant="fade" delay={1050} duration={800} threshold={0}>
        <slot name="tagline-bottom" />
      </ScrollReveal>
    </div>
  </div>
</section>

<style>
  /* ─── Section shell ──────────────────────────────────────────────────
     overflow:clip hides parallax overflow without creating a new scroll
     container (which would break position:sticky children elsewhere).
     Grid: 1/16 margin | left-zone(55fr) | right-zone(45fr) | 1/16 margin */
  .hero-mag {
    position: relative;
    width: 100%;
    overflow: clip;

    display: grid;
    grid-template-columns:
      calc(100% / 16) /* left margin  — matches other layout components */
      55fr /* left content zone                               */
      45fr /* right content zone                              */
      calc(100% / 16); /* right margin                                   */
    align-items: stretch; /* both zones fill full section height */
  }

  /* ─── Left zone ──────────────────────────────────────────────────────
     Flex column:
       · portrait-row (portrait + tagline-top) sits at the top
       · headline is pushed to the bottom via margin-top: auto          */
  .hero-mag__left {
    grid-column: 2;
    display: flex;
    flex-direction: column;
    padding: 6svh 4.5rem 6svh 0;
  }

  /* Portrait + tagline-top: side-by-side flex row.
     Pushed down (~8em) so the portrait sits lower — closer to the mockup's
     portrait position (~20% from top) and bringing its bottom nearer the
     cityscape square's bottom.

     The offset is capped at 11.2svh because 8em is a FIXED 112px: it costs the
     same on a 1000px-tall canvas (11%) as on a 720px one (16%), where the left
     column has 280px less to spend. min() keeps 8em wherever there is room —
     at 1000svh the two terms are equal, so tall screens are pixel-identical —
     and yields to the viewport only once it gets short. Pinned back to a plain
     8em below 900px, where the layout stacks and min-height goes auto. */
  .hero-mag__portrait-row {
    display: flex;
    align-items: flex-start;
    gap: 1.8rem;
    margin: min(8em, 11.2svh) 0 0 0;
    flex: 0 0 auto;
  }

  /* Portrait photo: 44% of the left zone width
     ≈ 44% × (55/(55+45)) × 87.5% ≈ 21% of section total               */
  .hero-mag__portrait {
    flex: 0 0 44%;
    /* ≈19% of the section — matches the mockup's portrait footprint */
    max-width: 40%;
    will-change: transform; /* GPU layer for smooth parallax             */
  }

  /* MediaPhoto inside portrait: let it size via its own ratio prop */
  .hero-mag__portrait :global(.media-photo),
  .hero-mag__portrait :global(figure) {
    width: 100%;
    margin: 0;
  }
  .hero-mag__portrait :global(.media-photo__stage) {
    width: 100%;
    display: block;
  }
  .hero-mag__portrait :global(.media-photo__img),
  .hero-mag__portrait :global(img) {
    width: 100%;
    display: block;
  }

  /* Tagline top: small muted text right of the portrait */
  .hero-mag__tagline-top {
    flex: 1;
    padding-top: 0;
    will-change: transform;
  }

  /* Headline: near the bottom of the left zone. Gap trimmed to 6vh to offset
     the lower portrait (above) so the hero's total height stays close to what
     it was. */
  .hero-mag__headline {
    margin-top: 6svh;
    padding-top: 0;
    will-change: transform;
    padding-left: 8svh;
  }

  /* Headline typography — Lato Black, tight tracking, large.

     The middle term is a line, not a bare vw, because a bare one cannot pass
     through both ends of the desktop range: 5.8vw is 100px at 1728 and 74px at
     1280, so BOTH clamp to the 4.6rem ceiling and the headline renders at a
     flat 64.4px on every desktop — fluid in syntax only. At 1280 that pinned
     size wraps the title onto a 4th line (+66px) and overflows the hero.

     `2.29rem + 1.875vw` is the line through (1280 → 56px) and (1728 → 64.4px):
     it holds the tuned 16" size exactly, drops ~13% by 1280 to keep the title
     on 3 lines, and still clamps at 4.6rem beyond ~1728. The intercept is rem,
     not px, so the whole curve still responds to browser text zoom (WCAG
     1.4.4). Restored to the original clamp below 900px — the tablet band is
     hand-tuned and a line with an intercept runs large down there. */
  .hero-mag__headline :global(h1),
  .hero-mag__headline :global(.anim-title) {
    font-family: var(--font-display, "Lato", sans-serif);
    font-weight: 800;
    font-size: clamp(2.4rem, calc(2.29rem + 1.875vw), 4.6rem);
    line-height: 1.02;
    letter-spacing: -0.04em;
    color: var(--text-dark, #000000);
    margin: 0;
  }

  /* AnimTitle word spans inherit from h1 */
  .hero-mag__headline :global(.anim-title__word) {
    display: inline-block;
  }

  /* ─── Right zone ─────────────────────────────────────────────────────
     Flex column: city fills flex:1, tagline-bottom stays at bottom      */
  .hero-mag__right {
    grid-column: 3;
    display: flex;
    flex-direction: column;
    padding: 6svh 0 6svh 2.5rem;
  }

  /* Cityscape container: sized by the photo's own ratio (1/1 → a square),
     pinned to the TOP of the right zone rather than stretched to full column
     height. This matches the mockup, where the cityscape is a square sitting
     higher than the portrait with empty space below it. `flex: 0 0 auto` lets
     it take its content (square) height; tagline-bottom then sits just under it. */
  .hero-mag__city {
    flex: 0 0 auto;
    position: relative; /* parallax transform target */
    will-change: transform;
  }

  /* ScrollReveal wrapper: block flow so the square figure drives the height */
  .hero-mag__city :global(.scroll-reveal) {
    display: block;
  }

  /* Let MediaPhoto size itself — full right-zone width, height from its `ratio`
     prop (the stage's aspect-ratio + absolute img are MediaPhoto's own). No
     aspect-ratio override here, unlike LayoutHeroFull/Parallax's fill mode. */
  .hero-mag__city :global(.media-photo),
  .hero-mag__city :global(figure) {
    width: 100%;
    margin: 0;
  }

  /* Tagline bottom: small text under the cityscape, with a little air below the
     square (the mockup shows a clear gap between the photo and this line). */
  .hero-mag__tagline-bottom {
    flex: 0 0 auto;
    padding-top: 1.6rem;
    will-change: transform;
  }

  /* ─── Tagline typography (top & bottom) ──────────────────────────── */
  .hero-mag__tagline-top :global(p),
  .hero-mag__tagline-bottom :global(p) {
    font-family: var(--font-body, "Lato", sans-serif);
    font-size: clamp(1rem, 1.2vw, 1.4rem);
    line-height: 1.6;
    color: rgba(0, 0, 0, 1);
    font-weight: 600;
    margin: 0;
  }

  /* ─── Background layer ───────────────────────────────────────────────
     Full-bleed backdrop behind every other element (z-index 0). Whatever
     fills the `background` slot — the fallback <img>, or an inline <svg> —
     is stretched to cover the section. Sits above the section's solid
     background paint but below the glow (z 1) and content (z 2).          */
  .hero-mag__bg {
    position: absolute;
    inset: 0;
    z-index: 0;
    overflow: hidden;
    pointer-events: none;
  }
  .hero-mag__bg-img,
  .hero-mag__bg :global(svg),
  .hero-mag__bg :global(img) {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover; /* overridden per-instance via the bgSize prop    */
    opacity: var(--bg-opacity, 0.6);
    display: block;
  }

  /* ─── Decorative glow PNG ─────────────────────────────────────────────
     Freely placed via the --decor-* custom props (set inline on the
     section, overridable in media queries). The inline transform
     `translate(decorTranslate)` is the base nudge; JS composes the parallax
     Y on top. Sits above the background (z 0) but below the content zones
     (z 2), so it glows behind the headline and photos.                    */
  .hero-mag__decor {
    position: absolute;
    top: var(--decor-top, auto);
    right: var(--decor-right, auto);
    bottom: var(--decor-bottom, auto);
    left: var(--decor-left, auto);
    width: var(--decor-width, 34rem);
    z-index: 1;
    pointer-events: none;
    will-change: transform;
  }

  /* ScrollReveal scale variant wraps the glow — must fill the box        */
  .hero-mag__decor :global(.scroll-reveal) {
    width: 100%;
    display: block;
  }

  .hero-mag__decor-img {
    width: 100%;
    height: auto;
    /* Reserve the box's height BEFORE the PNG loads (the `auto` keyword still
       defers to the image's true intrinsic ratio once it has). Without a
       definite height at mount, the ScrollReveal box is zero-area and its
       IntersectionObserver never fires, so the glow stays hidden. The
       fallback ratio matches grafics_portada_02.png (701×768).             */
    aspect-ratio: auto 701 / 768;
    opacity: var(--decor-opacity, 1);
    display: block;
  }

  /* ─── z-index: content zones above the glow ──────────────────────── */
  .hero-mag__left,
  .hero-mag__right {
    position: relative;
    z-index: 2;
  }

  /* ══════════════════════════════════════════════════════════════════
     RESPONSIVE
     On narrow viewports the 2-column grid collapses to a single column.
     Parallax continues to run but produces vertical drift on stacked
     elements — still readable and visually interesting.
  ══════════════════════════════════════════════════════════════════ */

  /* ── Short desktop canvases: >=901px wide, <=719px tall ─────────────
     Laptops report these viewports once OS scaling is applied: a 13" 1920x1080
     panel at 150% reports 1280x720, at 166% it reports 1152x648, and a 1280x800
     panel at 125% reports 1024x640. Across that band the left column runs out of
     VERTICAL room well before it runs out of horizontal room. The portrait is
     width-driven and barely shrinks, while the headline gains a fourth line, so
     the hero overflows by up to 55px.

     Measured ceilings for a hero that still fits: 52px at 1152, 46px at 1024.
     `1.37rem + 2.61vw` is the line through (1024 -> 46px) and (1728 -> 64.4px),
     which satisfies both and stays continuous with the base rule at the top of
     the range. The cutoff is 719px because 720 is the first height at which the
     base size already fits on its own.

     This rule adjusts type only. The portrait's height follows its width and its
     aspect ratio, so constraining it here would crop or distort the photograph.
     The remaining uncovered case is a window that is very wide but very short
     (for example 1600x700, which comes from manual resizing rather than any real
     device): there the portrait dominates the column and no type change can
     absorb the overflow. */
  @media (min-width: 901px) and (max-height: 719px) {
    .hero-mag__headline :global(h1),
    .hero-mag__headline :global(.anim-title) {
      font-size: clamp(2.4rem, calc(1.37rem + 2.61vw), 4.6rem);
    }

    /* Tighten the base rule's 11.2svh cap further. Past ~1350px the headline is
       already down to 3 lines, so type has nothing left to give and the
       width-driven portrait (357px at 1366) becomes the dominant term — this
       reclaims the last ~15px. It also buys every viewport in this band ~14px
       of slack, which matters because the ceilings above were measured with
       Inter loaded; a fallback face wraps differently. */
    .hero-mag__portrait-row {
      margin-top: min(8em, 9svh);
    }
  }

  /* ── Tablet: ≤ 900px ───────────────────────────────────────────── */
  @media (max-width: 900px) {
    .hero-mag {
      grid-template-columns:
        calc(100% / 16)
        1fr
        calc(100% / 16);
      /* !important because `minHeight` arrives as an INLINE style
         (style:min-height on the section), which otherwise wins outright and
         leaves this rule as dead code — forcing 100vh of hero even when the
         stacked content is shorter. */
      min-height: auto !important;
    }

    /* ── Freeze the parallax once the layout stacks ──
       updateParallax() writes inline `transform: translateY(…)` to these six
       elements every frame, at rates from 280 (portrait) up to 1000 (decor).
       Side by side on desktop that reads as depth; stacked on a phone the
       elements travel at wildly different speeds and CONVERGE — at 400px of
       scroll the cityscape (rate 900) has climbed 222px while the portrait
       (rate 280) moved only 69px, so it lands on top of the portrait, while
       every layout box stays put and leaves exactly that much dead space below.
       The overlap and the gap are one effect, not two.

       `!important` is required to beat the inline transform. Desktop is
       untouched: this rule simply does not exist above 900px — the same pattern
       LayoutC, LayoutScatter and ParallaxDecor use. */
    .hero-mag__decor,
    .hero-mag__city,
    .hero-mag__tagline-top,
    .hero-mag__tagline-bottom,
    .hero-mag__portrait,
    .hero-mag__headline {
      transform: none !important;
    }

    .hero-mag__left {
      grid-column: 2;
      grid-row: 1;
      padding: 5svh 0 2svh;
    }

    .hero-mag__right {
      grid-column: 2;
      grid-row: 2;
      padding: 0 0 6svh;
      /* Shared width for the cityscape AND the bottom tagline, so the two
         boxes coincide exactly and the right-aligned tagline sits flush with
         the image's right border. Redefined at ≤480px — one place to edit. */
      --city-w: min(100%, 26rem);
    }

    /* Headline moves to top of left zone so it appears first on scroll
       (matches step-1 animation intent on mobile). The desktop indent
       (base padding-left: 8vh + a margin) is dropped: on a narrow screen
       the title should start at the page margin like everything else.   */
    .hero-mag__headline {
      order: -1;
      margin-top: 2svh;
      margin-left: 0;
      padding-left: 0;
      z-index: 12;
    }

    .hero-mag__portrait-row {
      order: 0;
      /* Undo the desktop min(): below 900px the hero is min-height:auto and
         nothing overflows, so keep the hand-tuned 8em exactly as it was. */
      margin-top: 8em;
    }

    /* Undo the desktop line-with-intercept (see the base rule). Across
       481–900px it would render 4–24% larger than the tuned original. */
    .hero-mag__headline :global(h1),
    .hero-mag__headline :global(.anim-title) {
      font-size: clamp(2.4rem, 5.8vw, 4.6rem);
    }

    .hero-mag__portrait {
      flex: 0 0 50%;
      max-width: 50%;
    }

    /* Cityscape stays a ratio-driven square (its `ratio="1/1"` prop governs);
       cap its width so a full-column square doesn't dominate the stacked
       layout, and centre it. Keeps the mockup's square identity on mobile. */
    .hero-mag__city {
      flex: none;
      width: var(--city-w);
      margin-inline: auto;
    }

    /* Bottom tagline shares the cityscape's box and right-aligns inside it,
       so its last line ends exactly on the image's right edge. */
    .hero-mag__tagline-bottom {
      width: var(--city-w);
      margin-inline: auto;
      text-align: right;
    }

    /* Glow: shrink AND re-anchor behind the headline (which moved to the
       top on mobile). NOTE: override the real properties, not the --decor-*
       vars — those are set inline (style:--decor-*) and inline custom
       properties always beat a stylesheet var override.                  */
    .hero-mag__decor {
      width: min(24rem, 70vw);
      top: 3svh;
      bottom: auto;
      left: 50%;
      margin-left: calc(min(24rem, 70vw) / -2);
    }
  }

  /* ── Mobile: ≤ 480px ───────────────────────────────────────────── */
  @media (max-width: 480px) {
    .hero-mag {
      grid-template-columns:
        calc(100% / 20) /* tighter margin on small screens */
        1fr
        calc(100% / 20);
    }

    .hero-mag__headline :global(h1),
    .hero-mag__headline :global(.anim-title) {
      font-size: clamp(2.1rem, 9.5vw, 2.8rem);
      letter-spacing: -0.03em;
    }

    /* Portrait + tagline stack vertically on small phones */
    .hero-mag__portrait-row {
      flex-direction: column;
      gap: 1.5rem;
    }

    .hero-mag__portrait {
      flex: none;
      max-width: 70%;
      width: 70%;
    }

    .hero-mag__tagline-top {
      padding-top: 0;
    }

    .hero-mag__right {
      --city-w: min(100%, 20rem);
    }

    /* Shrink the glow further on small phones (real property — see note
       in the tablet block about inline --decor-* vars) */
    .hero-mag__decor {
      width: min(18rem, 78vw);
      margin-left: calc(min(18rem, 78vw) / -2);
    }
  }

  /* ─── Reduced motion ─────────────────────────────────────────────────
     The rAF loop checks prefers-reduced-motion on mount and skips entirely.
     ScrollReveal handles its own reduced-motion collapse to opacity-only.  */
  @media (prefers-reduced-motion: reduce) {
    .hero-mag__portrait,
    .hero-mag__tagline-top,
    .hero-mag__headline,
    .hero-mag__city,
    .hero-mag__tagline-bottom,
    .hero-mag__decor {
      will-change: auto; /* release GPU layers when motion is off */
    }
  }
</style>
