<!-- ConceptItem.svelte — a filled "concept window" for pedagogical asides.

  A delimited, tinted box that explains a term inside an otherwise text-and-image section. 
  It borrows the visual language of the text boxes that float over the map in LayoutD — soft radius,
  generous padding, a low diffuse drop shadow — but is built to sit on a CLEAR
  light background instead of over imagery, so the fill is an opaque on-brand
  tint rather than a translucent scrim.

  Designed to be dropped into a <ScatterItem> on a LayoutScatter canvas:

    <ScatterItem col="7 / 12" offsetY="3rem" parallax={120}>
      <ConceptItem title="Onades de calor" label="Concepte">
        <p>En el cas de Barcelona es considera onada de calor quan…</p>
      </ConceptItem>
    </ScatterItem>

  It also works stand-alone in a LayoutC text slot.

  ─── Props ───────────────────────────────────────────────────────────────────
    title         heading text (omit for an untitled box)
    label         small uppercase eyebrow above the title, e.g. 'Concepte'
    bg            fill colour                        (default warm sand)
    borderColor   border colour                      (default transparent)
    borderWidth   border width, any CSS length       (default '0px')
    shadowOpacity 0–1 opacity of the drop shadow     (default 0.14, as LayoutD)
    shadowY       vertical offset of the shadow      (default '2px')
    shadowBlur    blur radius of the shadow          (default '16px')
    radius        border radius                      (default '3px')
    padding       inner padding                      (default '1.5rem 1.75rem')
    accentColor   colour of the label + title rule   (default '#7A2E0C', a
                  darkened brand orange — see the note on the prop below)
    maxWidth      optional cap on the box width
    blur          backdrop blur, e.g. '10px', for the rare case this is placed
                  over imagery like the LayoutD boxes  (default: none)
-->
<script>
  /** @type {string} heading text; empty = no heading */
  export let title = "";
  /** @type {string} small uppercase eyebrow above the title */
  export let label = "";

  // ── Box surface ─────────────────────────────────────────────────────────
  /** @type {string} fill colour — see the tint list above */
  export let bg = "#F3EEE2";
  /** @type {string} border colour */
  export let borderColor = "transparent";
  /** @type {string} border width */
  export let borderWidth = "0px";
  /** @type {number} 0–1 drop-shadow opacity */
  export let shadowOpacity = 0.0;
  /** @type {string} drop-shadow vertical offset */
  export let shadowY = "2px";
  /** @type {string} drop-shadow blur radius */
  export let shadowBlur = "16px";
  /** @type {string} corner radius */
  export let radius = "25px";
  /** @type {string} inner padding */
  export let padding = "1.5rem 1.75rem";
  /**
   * @type {string} accent colour for the eyebrow label and the title rule.
   * Default is a DARKENED brand orange, not --accent-orange #e87d3e: the label
   * is small text sitting on a tinted fill, and the bright orange only reaches
   * 1.5–2.5:1 there (well below AA). #7A2E0C keeps the same warm hue and clears
   * 4.5:1 against every tint in the list above (worst case 5.1:1 on '#EDB478').
   * Override freely for the rule-only look, but check the label if you do.
   */
  export let accentColor = "var(--dark-gold, #EEC400)";
  /** @type {string} optional width cap */
  export let maxWidth = "";
  /** @type {string} backdrop blur — only needed when placed over imagery */
  export let blur = "";

  let className = "";
  export { className as class };

  // Composed once so the shadow can be tuned by opacity alone, which is the
  // knob authors actually reach for.
  $: shadow = `0 ${shadowY} ${shadowBlur} rgba(0,0,0,${shadowOpacity})`;
</script>

<aside
  class="concept-item {className}"
  style:--ci-bg={bg}
  style:--ci-border-color={borderColor}
  style:--ci-border-width={borderWidth}
  style:--ci-shadow={shadow}
  style:--ci-radius={radius}
  style:--ci-padding={padding}
  style:--ci-accent={accentColor}
  style:max-width={maxWidth || undefined}
  style:backdrop-filter={blur ? `blur(${blur})` : undefined}
  style:-webkit-backdrop-filter={blur ? `blur(${blur})` : undefined}
>
  {#if label}
    <span class="concept-item__label">{label}</span>
  {/if}

  {#if title}
    <h3 class="concept-item__title">{title}</h3>
  {/if}

  <div class="concept-item__body">
    <slot />
  </div>
</aside>

<style>
  .concept-item {
    display: block;
    background: var(--ci-bg, #f3eee2);
    border: var(--ci-border-width, 0px) solid
      var(--ci-border-color, transparent);
    border-radius: var(--ci-radius, 3px);
    padding: var(--ci-padding, 1.5rem 1.75rem);
    box-shadow: var(--ci-shadow, 0 2px 16px rgba(0, 0, 0, 0.14));
  }

  /* ── Eyebrow ── */
  .concept-item__label {
    display: block;
    margin-bottom: 0.5rem;
    font-family: var(--font-display, "Inter", sans-serif);
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--ci-accent, #e87d3e);
  }

  /* ── Title ── */
  .concept-item__title {
    margin: 0 0 0.75rem;
    padding-bottom: 0.6rem;
    font-family: var(--font-display, "Inter", sans-serif);
    font-weight: 600 !important;
    font-size: clamp(1.15rem, 1.7vw, 1.5rem);
    line-height: 1.2;
    letter-spacing: -0.02em;
    color: #f8f8f8 !important;
    /* hairline rule in the accent colour — the only chrome the box carries */
    border-bottom: 0px solid
      color-mix(in srgb, var(--ci-accent, #e87d3e) 45%, transparent);
  }

  /* ── Body copy ──
     Two class levels (0,2,1) so these win over the single-class :global(p)
     rules that host layouts (LayoutScatter, LayoutC) forward into their slots,
     regardless of which component's CSS is emitted first. */
  .concept-item .concept-item__body :global(p) {
    font-family: var(--font-body, "Inter", sans-serif);
    font-size: clamp(0.9rem, 1.6vw, 1rem);
    line-height: 1.65;
    color: #f8f8f8;
    margin: 0 0 0.9em;
  }
  .concept-item .concept-item__body :global(p:last-child) {
    margin-bottom: 0;
  }

  .concept-item .concept-item__body :global(strong) {
    font-weight: 700;
  }

  .concept-item .concept-item__body :global(a) {
    color: #f8f8f8;
    text-decoration: underline;
  }
  .concept-item .concept-item__body :global(a:hover) {
    text-decoration: none;
  }

  .concept-item .concept-item__body :global(.accent) {
    color: var(--ci-accent, #e87d3e);
    font-weight: 700;
  }

  /* mark/highlight keeps working inside a tinted box */
  .concept-item .concept-item__body :global(mark) {
    background: var(--accent-yellow, #eec400);
    padding: 0.05em 0.15em;
    border-radius: 2px;
  }

  .concept-item .concept-item__body :global(ul),
  .concept-item .concept-item__body :global(ol) {
    margin: 0 0 0.9em 1.1em;
    font-family: var(--font-body, "Inter", sans-serif);
    font-size: clamp(0.9rem, 1.6vw, 1rem);
    line-height: 1.65;
    color: #f8f8f8;
  }

  @media (max-width: 680px) {
    .concept-item {
      padding: 1.25rem 1.25rem;
    }
  }
</style>
