<!-- ParallaxDecor.svelte — a free-floating, parallaxing decorative image.

  A small, reusable accent for the growing set of `media/grafics/*.png`
  decorations: drop a transparent PNG anywhere, anchor it with
  top/right/bottom/left, and let it drift on scroll. Use it as a background
  glow/blob behind a section's content, or as a foreground accent (`z` high).

  ─── Anchoring ─────────────────────────────────────────────────────────────
    It is `position: absolute`, so it anchors to the nearest *positioned*
    ancestor. For a clean, section-relative placement, host it inside an
    untransformed, full-size layer — e.g. a layout's `decor` slot (see
    LayoutHeroParallax) — NOT inside a slot whose container is itself
    transformed for parallax (a transformed ancestor becomes the containing
    block and would compound the movement).

  ─── Parallax ──────────────────────────────────────────────────────────────
    Same rAF model as the hero parallax: it measures the nearest <section>
    (stable — never transformed by this component) and drifts by `rate` px per
    unit of scroll offset (offset = (section.top / vh) * 0.5). The drift is
    composed on top of the static `translate` nudge + optional `rotate`, so the
    anchor is preserved at every scroll position:
        transform = translate(<translate>) rotate(<rotate>) translateY(<drift>)

    Higher |rate| → more movement. Positive rate lags the page (reads deeper);
    negative rate leads it (reads closer). Respects prefers-reduced-motion.

  ─── Props ─────────────────────────────────────────────────────────────────
    src        graphic URL (required)
    alt        alt text; empty = decorative (aria-hidden)
    width      CSS width (height follows the image ratio)        default 24rem
    top/right/bottom/left  CSS offsets — set the ones you need   default auto
    translate  base translate nudge, e.g. '-50%, 0'              default '0, 0'
    rotate     static rotation in degrees                        default 0
    opacity    0–1                                               default 1
    z          z-index                                           default 0
    blend      CSS mix-blend-mode (e.g. 'multiply', 'screen')    default normal
    parallax   enable scroll parallax                            default true
    rate       px of drift per unit of scroll offset             default 120
-->
<script>
  import { onMount, onDestroy } from "svelte";

  /** @type {string} graphic URL (required) */
  export let src;
  /** @type {string} alt text — empty = purely decorative (aria-hidden) */
  export let alt = "";

  // ── Placement ──────────────────────────────────────────────────────────
  /** @type {string} CSS width (height follows the image ratio) */
  export let width = "24rem";
  /** @type {string} CSS offsets — set the ones you need, leave the rest 'auto' */
  export let top = "auto";
  export let right = "auto";
  export let bottom = "auto";
  export let left = "auto";
  /** @type {string} base translate nudge the parallax Y is composed on top of */
  export let translate = "0, 0";

  // ── Mobile placement overrides (≤768px) ────────────────────────────────
  // Below 768px every decor is re-anchored to one shared spot (top-right,
  // 60vw wide, drift frozen) so it stays on screen once the layout stacks.
  // That single anchor is not right for every composition: a blob parked over
  // a coloured headline can wash it out even though it paints BEHIND the text.
  // These props retune that anchor for one instance only. Leave them empty to
  // keep the shared default. They emit --m-* custom properties which are read
  // ONLY inside the ≤768px media query, so desktop is never affected.
  //
  //   <ParallaxDecor … mobileTop="-12rem" />   ← lift it clear of a headline
  //
  /** @type {string} mobile `top`    — default '-1rem' */
  export let mobileTop = "";
  /** @type {string} mobile `right`  — default '4vw' */
  export let mobileRight = "";
  /** @type {string} mobile `bottom` — default 'auto' */
  export let mobileBottom = "";
  /** @type {string} mobile `left`   — default 'auto' */
  export let mobileLeft = "";
  /** @type {string} mobile `width`  — default 'min(60vw, 22rem)' */
  export let mobileWidth = "";
  /** @type {number} static rotation in degrees */
  export let rotate = 0;

  // ── Appearance ─────────────────────────────────────────────────────────
  /** @type {number} 0–1 opacity */
  export let opacity = 1;
  /** @type {number|string} z-index.
      NOTE ON STACKING: when this decor is a sibling of *in-flow* content in the
      same stacking context — e.g. dropped inside a layout's text slot behind an
      animated title — `z:0` is not enough. A positioned z:0 element paints ABOVE
      in-flow text, and an animating title (AnimTitle / ScrollReveal) only sits on
      top while its words hold a transient stacking context; the moment the reveal
      settles the decor pops in front. Use a NEGATIVE z (e.g. `z={-1}`) to sit
      reliably behind such text — or host it in a dedicated behind-layer slot
      (e.g. LayoutHeroParallax's `decor` slot, which is already lifted below the
      z:1 content columns). */
  export let z = 0;
  /** @type {string} CSS mix-blend-mode */
  export let blend = "normal";

  // ── Parallax ───────────────────────────────────────────────────────────
  /** @type {boolean} enable scroll parallax */
  export let parallax = true;
  /** @type {number} px of drift per unit of scroll offset (offset = progress*0.5).
      Positive → lags the page (deeper); negative → leads (closer). */
  export let rate = 120;

  let el; // the <img>
  let sectionEl; // stable parallax reference (nearest <section>)
  let rafId = 0,
    ticking = false,
    destroyed = false;

  // Static part of the transform (nudge + rotation); the parallax Y is added on
  // top in update(). Kept reactive so prop tweaks re-seed the base correctly.
  $: baseTransform = `translate(${translate})${rotate ? ` rotate(${rotate}deg)` : ""}`;

  function update() {
    if (!el || destroyed) return;
    const drift = sectionEl
      ? (sectionEl.getBoundingClientRect().top / window.innerHeight) *
        0.5 *
        rate
      : 0;
    el.style.transform = `${baseTransform} translateY(${drift}px)`;
    ticking = false;
  }

  function onScroll() {
    if (ticking) return;
    ticking = true;
    rafId = requestAnimationFrame(update);
  }

  onMount(() => {
    // Measure against the nearest section so our own transform never feeds back
    // into the reference (falls back to the parent if there is no section).
    sectionEl = el?.closest("section") ?? el?.parentElement ?? null;

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (!parallax || reduced) {
      update();
      return;
    } // place once, no listener

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    update(); // correct initial position before first user scroll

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

<img
  class="parallax-decor"
  bind:this={el}
  {src}
  {alt}
  aria-hidden={alt ? undefined : "true"}
  style:width
  style:top
  style:right
  style:bottom
  style:left
  style:opacity
  style:z-index={z}
  style:mix-blend-mode={blend}
  style:transform="{baseTransform} translateY(0px)"
  style:--m-top={mobileTop || undefined}
  style:--m-right={mobileRight || undefined}
  style:--m-bottom={mobileBottom || undefined}
  style:--m-left={mobileLeft || undefined}
  style:--m-width={mobileWidth || undefined}
/>

<style>
  .parallax-decor {
    position: absolute;
    height: auto;
    display: block;
    pointer-events: none;
    user-select: none;
    will-change: transform;
    max-width: none; /* never let a global img reset clamp the decoration */
  }

  @media (prefers-reduced-motion: reduce) {
    .parallax-decor {
      will-change: auto;
    }
  }

  /* ── Mobile: keep the decoration ON screen, behind the section text ──
     Call sites anchor with desktop rem offsets (left: 26rem, width: 34rem…)
     that land completely off-canvas on a phone. Below 768px we re-anchor to
     the top-right of the section, sized to the viewport, and freeze the
     drift. `!important` is required — placement + transform are inline
     (style: directives + rAF).                                            */
  @media (max-width: 768px) {
    .parallax-decor {
      /* Each value falls back to the shared mobile anchor unless the instance
         overrode it with a mobileTop/Right/Bottom/Left/Width prop. Those props
         emit --m-* custom properties, which are INERT above this breakpoint —
         nothing outside this block reads them — so desktop cannot be touched. */
      width: var(--m-width, min(60vw, 22rem)) !important;
      left: var(--m-left, auto) !important;
      right: var(--m-right, 4vw) !important;
      top: var(--m-top, -1rem) !important;
      bottom: var(--m-bottom, auto) !important;
      transform: none !important;
    }
  }
</style>
