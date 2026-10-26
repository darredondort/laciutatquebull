<!-- ScrollReveal.svelte — generic IntersectionObserver wrapper for scroll-triggered reveals -->
<script>
  import { onMount } from "svelte";

  /**
   * @type {'slide-up'|'slide-down'|'slide-left'|'slide-right'|'fade'|'scale'|'blur'}
   * Animation variant
   */
  export let variant = "slide-up";
  /** @type {number} IntersectionObserver threshold (0–1) */
  export let threshold = 0.1;
  /** @type {number} delay in ms before animation starts */
  export let delay = 0;
  /** @type {number} CSS transition duration in ms */
  export let duration = 600;
  /** @type {boolean} trigger only once (stays visible after first reveal) */
  export let once = true;
  /** @type {string} HTML tag to render */
  export let tag = "div";
  /** @type {string} additional CSS classes */
  export let klass = "";

  let el;
  let visible = false;

  onMount(() => {
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          visible = true;
          if (once) io.disconnect();
        } else if (!once) {
          visible = false;
        }
      },
      { threshold },
    );
    if (el) io.observe(el);
    return () => io.disconnect();
  });
</script>

<svelte:element
  this={tag}
  bind:this={el}
  class="scroll-reveal scroll-reveal--{variant} {klass}"
  class:is-visible={visible}
  style="--delay:{delay}ms; --duration:{duration}ms"
>
  <slot />
</svelte:element>

<style>
  /* ── Base: hidden state ── */
  .scroll-reveal {
    transition-property: opacity, transform, filter;
    transition-duration: var(--duration, 600ms);
    transition-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
    transition-delay: var(--delay, 0ms);
  }

  .scroll-reveal--slide-up {
    opacity: 0;
    transform: translateY(28px);
  }
  .scroll-reveal--slide-down {
    opacity: 0;
    transform: translateY(-28px);
  }
  .scroll-reveal--slide-left {
    opacity: 0;
    transform: translateX(28px);
  }
  .scroll-reveal--slide-right {
    opacity: 0;
    transform: translateX(-28px);
  }
  .scroll-reveal--fade {
    opacity: 0;
  }
  .scroll-reveal--scale {
    opacity: 0;
    transform: scale(0.94);
  }
  .scroll-reveal--blur {
    opacity: 0;
    filter: blur(12px);
  }

  /* ── Revealed state ── */
  .scroll-reveal.is-visible {
    opacity: 1;
    transform: none;
    filter: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .scroll-reveal {
      transition: opacity var(--duration) ease !important;
      transform: none !important;
      filter: none !important;
    }
  }
</style>
