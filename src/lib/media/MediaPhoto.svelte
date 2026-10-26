<!-- MediaPhoto.svelte — annotated photo with numbered hotspot pins -->
<script>
  import { onMount } from "svelte";

  /** @type {string} image URL */
  export let src = "";
  /** @type {string} alt text */
  export let alt = "";
  /** @type {string} CSS aspect-ratio (optional; if empty, uses natural image size) */
  export let ratio = "";
  /** @type {'cover'|'contain'} object-fit (only relevant when ratio is set) */
  export let fit = "cover";
  /** @type {string} figcaption HTML */
  export let caption = "";
  /**
   * @type {Array<{x:number, y:number, label:string, text?:string}>}
   * x/y are percentages (0–100) from top-left
   */
  export let annotations = [];
  /** @type {string} width within the parent column, e.g. '85%', '32rem' */
  export let width = "100%";
  /** @type {'start'|'center'|'end'} horizontal placement when width < 100% */
  export let align = "start";

  let className = "";
  export { className as class };

  // width/align → --w / --mi custom props (margin-inline: start end)
  $: alignMargin =
    align === "center" ? "auto" : align === "end" ? "auto 0" : "0 auto";
  $: figStyle = `${ratio ? `--ratio:${ratio};` : ""}--w:${width};--mi:${alignMargin}`;

  let figEl;
  let visible = false;
  let openPin = -1;

  onMount(() => {
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          visible = true;
          io.disconnect();
        }
      },
      { threshold: 0.1 },
    );
    if (figEl) io.observe(figEl);
    return () => io.disconnect();
  });

  function togglePin(i) {
    openPin = openPin === i ? -1 : i;
  }

  /** Auto-flip tooltip to avoid going off-screen */
  function tooltipSide(x) {
    return x > 55 ? "left" : "right";
  }
</script>

<figure
  class="media-photo {className}"
  style={figStyle}
  bind:this={figEl}
  class:has-ratio={!!ratio}
>
  <div class="media-photo__stage">
    <img
      {src}
      {alt}
      class="media-photo__img"
      style={ratio ? `object-fit:${fit}` : ""}
      loading="lazy"
    />

    <!-- Annotation pins -->
    {#each annotations as ann, i}
      <button
        class="media-photo__pin"
        class:media-photo__pin--open={openPin === i}
        class:media-photo__pin--visible={visible}
        style="left:{ann.x}%; top:{ann.y}%; transition-delay:{i * 0.1 + 0.2}s"
        on:click={() => togglePin(i)}
        aria-label="Anotació {i + 1}: {ann.label}"
        aria-expanded={openPin === i}
      >
        <span class="media-photo__pin-num">{i + 1}</span>

        {#if openPin === i && (ann.label || ann.text)}
          <div
            class="media-photo__tooltip media-photo__tooltip--{tooltipSide(
              ann.x,
            )}"
          >
            {#if ann.label}<strong class="media-photo__tooltip-label"
                >{ann.label}</strong
              >{/if}
            {#if ann.text}<p class="media-photo__tooltip-text">
                {ann.text}
              </p>{/if}
          </div>
        {/if}
      </button>
    {/each}
  </div>

  {#if caption}
    <figcaption class="media-photo__caption">{@html caption}</figcaption>
  {/if}
</figure>

<style>
  .media-photo {
    margin: 0;
    /* width/align props (default: full column width, start-aligned) */
    width: var(--w, 100%);
    margin-inline: var(--mi, 0 auto);
  }

  .media-photo__stage {
    position: relative;
    overflow: hidden;
    display: block;
  }

  .has-ratio .media-photo__stage {
    aspect-ratio: var(--ratio);
  }

  .media-photo__img {
    display: block;
    width: 100%;
    height: 100%;
  }

  .has-ratio .media-photo__img {
    position: absolute;
    inset: 0;
  }

  /* ── Annotation pins ── */
  .media-photo__pin {
    position: absolute;
    transform: translate(-50%, -50%);
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: 2px solid #fff;
    background: var(--gold, #f5c842);
    color: var(--bg, #07080f);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
    z-index: 4;

    /* entrance animation */
    opacity: 0;
    scale: 0.5;
    transition:
      opacity 0.4s ease,
      scale 0.4s cubic-bezier(0.16, 1, 0.3, 1),
      background 0.2s;
  }

  .media-photo__pin--visible {
    opacity: 1;
    scale: 1;
  }

  .media-photo__pin--open,
  .media-photo__pin:hover {
    background: #fff;
    color: var(--bg, #07080f);
    scale: 1.15;
  }

  /* Pulse ring */
  .media-photo__pin::after {
    content: "";
    position: absolute;
    inset: -4px;
    border-radius: 50%;
    border: 2px solid var(--gold, #f5c842);
    opacity: 0;
    animation: pin-pulse 2.2s ease-out infinite;
  }

  @keyframes pin-pulse {
    0% {
      opacity: 0.7;
      transform: scale(1);
    }
    80% {
      opacity: 0;
      transform: scale(1.8);
    }
    100% {
      opacity: 0;
      transform: scale(1.8);
    }
  }

  .media-photo__pin-num {
    font-family: var(--font-display, "Lato", sans-serif);
    font-size: 0.68rem;
    font-weight: 700;
    line-height: 1;
    pointer-events: none;
  }

  /* ── Tooltip ── */
  .media-photo__tooltip {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    width: 180px;
    background: rgba(7, 8, 15, 0.92);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 4px;
    padding: 0.65rem 0.8rem;
    pointer-events: none;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
    z-index: 10;
    animation: tooltip-in 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  }

  @keyframes tooltip-in {
    from {
      opacity: 0;
      transform: translateY(-50%) scale(0.95);
    }
    to {
      opacity: 1;
      transform: translateY(-50%) scale(1);
    }
  }

  .media-photo__tooltip--right {
    left: calc(100% + 8px);
  }
  .media-photo__tooltip--left {
    right: calc(100% + 8px);
  }

  .media-photo__tooltip-label {
    display: block;
    font-family: var(--font-display, "Lato", sans-serif);
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: var(--gold, #f5c842);
    margin-bottom: 0.2rem;
  }

  .media-photo__tooltip-text {
    margin: 0;
    font-family: var(--font-body, "Bitter", serif);
    font-size: 0.78rem;
    line-height: 1.45;
    color: rgba(248, 248, 248, 0.85);
  }

  /* ── Caption ── */
  .media-photo__caption {
    padding: 0.45rem 0 0;
    font-family: var(--font-body, "Bitter", serif);
    font-size: 0.75rem;
    font-style: italic;
    line-height: 1.4;
    color: var(--text-muted, #8a7a60);
  }

  @media (prefers-reduced-motion: reduce) {
    .media-photo__pin {
      transition: none;
      opacity: 1;
      scale: 1;
    }
    .media-photo__pin::after {
      animation: none;
    }
  }
</style>
