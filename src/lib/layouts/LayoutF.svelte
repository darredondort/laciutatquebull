<!-- LayoutF.svelte — two-column: text + image/graphic, solid light background -->
<!-- On mobile collapses to single column (image below text by default) -->
<script>
  import { onMount } from "svelte";

  /** @type {'text-left'|'text-right'} — which side gets the text slot */
  export let textSide = "left";
  /** @type {'1-1'|'1-2'|'2-1'} — column width ratio */
  export let ratio = "1-1";
  /** @type {boolean} sticky image (image stays in view while text scrolls) */
  export let stickyMedia = false;
  /** @type {string} optional bg color */
  export let bg = "";

  let el;
  let visible = false;

  onMount(() => {
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) visible = true;
      },
      { threshold: 0.08 },
    );
    if (el) io.observe(el);
    return () => io.disconnect();
  });

  const ratioMap = {
    "1-1": "1fr 1fr",
    "1-2": "1fr 2fr",
    "1-3": "1fr 3fr",
    "2-1": "2fr 1fr",
  };
</script>

<section
  bind:this={el}
  class="layout-f"
  class:is-visible={visible}
  class:layout-f--text-right={textSide === "right"}
  style:background={bg || undefined}
  style:--grid-cols={ratioMap[ratio] ?? "1fr 1fr"}
>
  <div class="layout-f__inner">
    <!-- Text column -->
    <div class="layout-f__text">
      <slot name="text_left" />
    </div>

    <!-- Media column -->
    <div class="layout-f__text" class:layout-f__media--sticky={stickyMedia}>
      <slot name="text_right" />
    </div>
  </div>
</section>

<style>
  .layout-f {
    background: var(--bg-light, #faf9f4);
    padding: 10rem 2rem;
    position: relative;
    z-index: 10;
  }

  .layout-f__inner {
    max-width: 1440px;
    margin: 0 auto;
    display: grid;
    grid-template-columns: var(--grid-cols, 1fr 1fr);
    gap: 20rem;
    align-items: start;

    opacity: 0;
    transform: translateY(18px);
    transition:
      opacity 0.7s ease,
      transform 0.7s ease;
  }

  .is-visible .layout-f__inner {
    opacity: 1;
    transform: translateY(0);
  }

  /* Flip column order when text-right */
  .layout-f--text-right .layout-f__text {
    order: 2;
  }

  .layout-f--text-right .layout-f__media {
    order: 1;
  }

  /* ── text column ── */
  .layout-f__text {
    display: flex;
    flex-direction: column;
    gap: 1.4rem;
  }

  .layout-f__text :global(h2),
  .layout-f__text :global(h3) {
    font-family: var(--font-display, "Fraunces", serif);
    font-weight: 700;
    font-size: clamp(1.6rem, 4vw, 2rem);
    line-height: 1.2;
    color: var(--text-dark, #1a1812);
    letter-spacing: -0.02em;
  }

  .layout-f__text :global(h4) {
    font-size: clamp(1rem, 1.2vw, 1.4rem);
    color: var(--text-dark, #1a1812);
    font-weight: 600;
  }

  .layout-f__text :global(p) {
    font-family: var(--font-body, "Crimson Pro", serif);
    font-size: clamp(0.95rem, 1.8vw, 1.1rem);
    line-height: 1.75;
    color: var(--text-dark, #1a1812);
  }

  .layout-f__text :global(.label) {
    font-family: var(--font-body, "Crimson Pro", serif);
    font-size: 0.75rem;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--text-muted, #8a7a60);
  }

  .layout-f__text :global(mark) {
    background: var(--accent-yellow, #f5c842);
    padding: 0.05em 0.15em;
    border-radius: 2px;
  }

  .layout-f__text :global(.accent) {
    color: var(--accent-orange, #e87d3e);
    font-weight: 700;
  }

  /* ── media column ── */
  .layout-f__media {
    position: relative;
  }

  .layout-f__media--sticky {
    position: sticky;
    top: 2rem;
  }

  .layout-f__media :global(img) {
    width: 100%;
    display: block;
    border-radius: 2px;
  }

  .layout-f__media :global(figcaption) {
    margin-top: 0.5rem;
    font-family: var(--font-body, "Crimson Pro", serif);
    font-size: 0.8rem;
    color: var(--text-muted, #8a7a60);
    font-style: italic;
    text-align: center;
  }

  /* Pull-quote */
  .layout-f :global(blockquote) {
    border-left: 3px solid var(--accent-yellow);
    margin: 0.5rem 0 0.5rem 0;
    padding: 0.5rem 0 0.5rem 1.5rem;
    font-family: var(--font-body, serif);
    font-size: clamp(1.1rem, 2.5vw, 1.5rem);
    font-style: italic;
    color: var(--text-dark, #1a1812);
    line-height: 1.45;
  }

  .layout-f :global(blockquote cite) {
    display: block;
    margin-top: 0.75rem;
    font-style: normal;
    font-family: var(--font-body, serif);
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--text-muted, #8a7a60);
    letter-spacing: 0.04em;
  }

  .layout-f :global(cite) {
    display: block;
    margin-top: 0.75rem;
    font-style: normal;
    font-family: var(--font-body, serif);
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--dark-gold, #d7a50e);
    letter-spacing: 0.04em;
  }

  /* ── responsive: stack to single column ── */
  @media (max-width: 680px) {
    .layout-f__inner {
      grid-template-columns: 1fr;
      gap: 2rem;
    }

    /* always put media after text on mobile */
    .layout-f__text {
      order: 1 !important;
    }
    .layout-f__media {
      order: 2 !important;
    }

    .layout-f__media--sticky {
      position: static;
    }
  }
</style>
