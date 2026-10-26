<!-- AnimQuote.svelte — animated pull-quote for emphasis over photos, video loops, or colour backgrounds -->
<script>
  import { onMount } from "svelte";

  /** @type {string} the quote body — plain or HTML. Leave empty to use slot content instead. */
  export let quote = "";
  /** @type {string} attribution — speaker / source */
  export let attribution = "";
  /** @type {string} secondary context line (role, place, date…) */
  export let context = "";
  /**
   * @type {'minimal'|'bordered'|'accent'|'full'}
   * minimal  — text only, no decoration
   * bordered — left gold-border accent (default for editorial columns)
   * accent   — large decorative opening quotemark
   * full     — large-type emphasis layout with mark and attribution
   */
  export let variant = "bordered";
  /** @type {'sm'|'md'|'lg'|'xl'} text size */
  export let size = "md";
  /** @type {'left'|'center'} text alignment */
  export let align = "left";
  /** @type {boolean} light text on dark background */
  export let dark = false;
  /** @type {number} animation delay in ms */
  export let delay = 0;
  /** @type {number} IntersectionObserver threshold — 0 fires on first visible pixel */
  export let threshold = 0;

  let className = "";
  export { className as class };

  let el;
  let visible = false;

  onMount(() => {
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          visible = true;
          io.disconnect();
        }
      },
      { threshold, rootMargin: "0px 0px -10px 0px" },
    );
    if (el) io.observe(el);
    return () => io.disconnect();
  });
</script>

<blockquote
  bind:this={el}
  class="anim-quote anim-quote--{variant} anim-quote--{size} anim-quote--{align} {className}"
  class:anim-quote--dark={dark}
  class:is-visible={visible}
  style="--delay:{delay}ms"
>
  {#if variant === "accent" || variant === "full"}
    <span class="anim-quote__mark" aria-hidden="true">&ldquo;</span>
  {/if}

  {#if quote}
    <p class="anim-quote__text">{@html quote}</p>
  {:else}
    <div class="anim-quote__text">
      <slot />
    </div>
  {/if}

  {#if attribution || context}
    <footer class="anim-quote__footer">
      {#if attribution}<cite class="anim-quote__cite">{attribution}</cite>{/if}
      {#if context}<span class="anim-quote__context">{context}</span>{/if}
    </footer>
  {/if}
</blockquote>

<style>
  /* ── Base: blockquote has correct block height at all times.
     The reveal animation uses only opacity + a small translateY that
     stays well within the element's own box to avoid overflow-clipping. ── */
  .anim-quote {
    margin: 0;
    font-style: normal;
    display: block; /* explicit — prevents occasional inline collapse */

    opacity: 0;
    transform: translateY(14px);
    transition:
      opacity 0.7s cubic-bezier(0.16, 1, 0.3, 1) var(--delay, 0ms),
      transform 0.7s cubic-bezier(0.16, 1, 0.3, 1) var(--delay, 0ms);
  }

  .anim-quote.is-visible {
    opacity: 1;
    transform: translateY(0);
  }

  /* ── Alignment ── */
  .anim-quote--center {
    text-align: center;
  }
  .anim-quote--left {
    text-align: left;
  }

  /* ── Quote text container ── */
  .anim-quote__text {
    display: block;
    margin: 0;
    font-family: var(--font-body, "Bitter", Georgia, serif);
    line-height: 1.45;
    font-weight: 400;
  }

  /* Size scale */
  .anim-quote--sm .anim-quote__text {
    font-size: clamp(1rem, 2vw, 1.15rem);
  }
  .anim-quote--md .anim-quote__text {
    font-size: clamp(1.15rem, 2.5vw, 1.55rem);
  }
  .anim-quote--lg .anim-quote__text {
    font-size: clamp(1.4rem, 3vw, 2rem);
  }
  .anim-quote--xl .anim-quote__text {
    font-size: clamp(1.7rem, 4vw, 2.8rem);
  }

  /* Colour: respects both light and dark contexts */
  .anim-quote--dark .anim-quote__text {
    color: var(--text, #f8f8f8);
  }
  .anim-quote:not(.anim-quote--dark) .anim-quote__text {
    color: var(--text-dark, #1a1812);
  }

  /* ── Variants ── */

  /* minimal */
  .anim-quote--minimal {
    padding: 0;
  }

  /* bordered: gold left rule */
  .anim-quote--bordered {
    border-left: 3px solid var(--gold, #eec400);
    padding-left: 1.25rem;
  }

  /* accent: decorative large " mark */
  .anim-quote--accent {
    padding: 0;
  }
  .anim-quote--accent .anim-quote__mark {
    display: block;
    font-family: var(--font-body, "Bitter", Georgia, serif);
    font-size: 5rem;
    line-height: 0.7;
    margin-bottom: 0.3rem;
    color: var(--gold, #eec400);
    opacity: 0.55;
  }

  /* full: large editorial layout */
  .anim-quote--full {
    padding: 0;
  }
  .anim-quote--full .anim-quote__mark {
    display: block;
    font-size: 7rem;
    line-height: 0.6;
    margin-bottom: 0.5rem;
    color: var(--gold, #eec400);
    opacity: 0.35;
    font-family: var(--font-body, "Bitter", serif);
  }
  .anim-quote--full .anim-quote__text {
    font-size: clamp(1.5rem, 3.5vw, 2.4rem) !important;
    font-weight: 600;
    line-height: 1.3;
  }

  /* ── Footer / attribution ── */
  .anim-quote__footer {
    margin-top: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }
  .anim-quote--center .anim-quote__footer {
    align-items: center;
  }

  .anim-quote__cite {
    font-style: normal;
    font-family: var(--font-display, "Lato", sans-serif);
    font-size: 0.8rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .anim-quote--dark .anim-quote__cite {
    color: var(--gold, #eec400);
  }
  .anim-quote:not(.anim-quote--dark) .anim-quote__cite {
    color: var(--dark-gold, #eec400);
  }

  .anim-quote__context {
    font-family: var(--font-body, "Bitter", serif);
    font-size: 0.78rem;
    font-style: italic;
  }
  .anim-quote--dark .anim-quote__context {
    color: rgba(248, 248, 248, 0.5);
  }
  .anim-quote:not(.anim-quote--dark) .anim-quote__context {
    color: var(--text-muted, #8a7a60);
  }

  /* ── Slot-based quote body: inherit the same text styles ── */
  .anim-quote__text :global(p) {
    margin: 0 0 0.5em;
    font-family: inherit;
    font-size: inherit;
    line-height: inherit;
    color: inherit;
  }
  .anim-quote__text :global(p:last-child) {
    margin-bottom: 0;
  }
  .anim-quote__text :global(em) {
    font-style: italic;
  }
  .anim-quote__text :global(strong) {
    font-weight: 700;
  }

  /* ── Reduced motion ── */
  @media (prefers-reduced-motion: reduce) {
    .anim-quote {
      transition: opacity 0.4s ease var(--delay, 0ms) !important;
      transform: none !important;
    }
  }
</style>
