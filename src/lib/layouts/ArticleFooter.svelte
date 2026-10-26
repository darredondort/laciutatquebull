<!-- ArticleFooter.svelte
     Solid --gold background, dark ink text, 1/16 lateral margins, editorial rhythm.

     ─── Slots ────────────────────────────────────────────────────────
       about            2 paragraphs introducing the project
       related publications       <ul> related stories in other outlets
       acknowledgements plain paragraph of acknowledgements
       dades obertes  URL to open repository with code and dataset files
       colophon         bottom copyright line

     ─── Props ────────────────────────────────────────────────────────
       logoSrc          path to the logo SVG/PNG
       logoAlt          alt text for the logo
-->
<script>
  export let logoSrc = "/logo_bcn_ajuntament.svg";
  export let logoAlt = "Ajuntament de Barcelona";
</script>

<footer class="af">
  <!-- ── Sobre aquest projecte ───────────────────────────────────── -->
  <div class="af__section af__about">
    <div class="af__inner">
      <h2 class="af__section-heading">Sobre aquest projecte</h2>
      <div class="af__about-body">
        <slot name="about" />
      </div>
    </div>
  </div>

  <!-- <hr class="af__rule" /> -->
  <div class="af__section af__three-col-section">
    <div class="af__inner af__three-col">
      <div class="af__col af__col--credits">
        <h3 class="af__col-heading">Reportatges publicats</h3>
        <slot name="credits" />
      </div>

      <div class="af__acknowledgements">
        <h3 class="af__col-heading">Agraïments</h3>
        <slot name="acknowledgements" />
      </div>

      <div class="af__acknowledgements">
        <h3 class="af__col-heading">Dades obertes</h3>
        <slot name="dades" />
      </div>
    </div>
  </div>

  <!-- ── Colophon bar ──────────────────────────────────────────── -->
  <div class="af__colophon">
    <div class="af__inner">
      <slot name="colophon">
        <span
          >© Alicia Fàbregas · Amb el suport de Premis Montserrat Roi 2025
          (Ajuntament de Barcelona)</span
        >
      </slot>
    </div>
  </div>
</footer>

<style>
  /* ─── Shell ─────────────────────────────────────────────────── */
  .af {
    /* Flipped scheme: solid gold background + dark ink text, tuned for
       legibility. Hierarchy is carried by weight/size and a few SOLID dark
       ink levels — not low-opacity text, which would let the saturated gold
       bleed through and muddy the small type. Ink levels (contrast on --gold):
         --af-ink        near-black  ~8:1   primary text + headings
         --af-ink-soft   ~7:1               body copy
         --af-ink-muted  ~6:1               secondary (lists, roles, acks)
         --af-ink-faint  ~4.6:1             micro (colophon) */
    --af-ink: #1a1408;
    --af-ink-soft: rgba(26, 20, 8, 0.86);
    --af-ink-muted: rgba(26, 20, 8, 0.78);
    --af-ink-faint: rgba(26, 20, 8, 0.68);
    --af-line: rgba(26, 20, 8, 0.2);
    --af-line-strong: rgba(26, 20, 8, 0.34);

    background: var(--gold, #d7a50e);
    color: var(--af-ink);
    font-family: var(--font-body, "Lato", sans-serif);
    width: 100%;
    z-index: 20;
  }

  /* ─── Inner container — matches 1/16 editorial margins ─────── */
  .af__inner {
    width: 100%;
    padding-left: calc(100% / 16);
    padding-right: calc(100% / 16);
  }

  /* ─── Generic section spacing ──────────────────────────────── */
  .af__section {
    padding-top: clamp(3rem, 6svh, 5rem);
    padding-bottom: clamp(3rem, 6svh, 5rem);
  }

  /* ─── Horizontal rule ───────────────────────────────────────── */
  .af__rule {
    border: none;
    border-top: 1px solid var(--af-line);
    margin: 0;
  }

  /* ─── Section headings (h2 — Sobre) ────────────────────────── */
  .af__section-heading {
    font-family: var(--font-display, "Lato", sans-serif);
    font-weight: 800;
    font-size: 1.2rem;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: var(--af-ink);
    margin-bottom: 1.4rem;
  }

  /* ─── About body ────────────────────────────────────────────── */
  .af__about-body {
    max-width: 68ch;
  }

  .af__about-body :global(p) {
    font-size: clamp(0.95rem, 1.4vw, 1.05rem);
    line-height: 1.72;
    color: var(--af-ink);
    margin-bottom: 1em;
    max-width: 68ch;
  }

  .af__about-body :global(p:last-child) {
    margin-bottom: 0;
  }

  /* ─── Three-column grid ─────────────────────────────────────── */
  .af__three-col {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: clamp(2rem, 4vw, 4rem);
    align-items: start;
  }

  /* ─── Column headings (h3 — Fonts / Refs / Credits) ─────────── */
  .af__col-heading {
    font-family: var(--font-display, "Lato", sans-serif);
    font-weight: 800;
    font-size: 1rem;
    letter-spacing: 0.18em;
    text-transform: uppercase;
    color: var(--af-ink);
    margin-bottom: 1.2rem;
    padding-bottom: 0.6rem;
    border-bottom: 1px solid var(--af-line);
  }

  /* ─── Tiny lists (Fonts / Referencies) ─────────────────────── */
  /* Expects a <ul> or <ol> in the slot */
  .af__col :global(ul),
  .af__col :global(ol) {
    list-style: none;
    padding: 0;
    margin: 0;
  }

  .af__col :global(li) {
    position: relative;
    padding-left: 0.9em;
    font-size: 0.95rem;
    line-height: 1.65;
    color: var(--af-ink);
    margin-bottom: 0.45rem;
  }

  .af__col :global(li::before) {
    content: "·";
    position: absolute;
    left: 0;
    color: var(--af-ink);
    opacity: 0.7;
  }

  .af__col :global(li a) {
    color: inherit;
    text-decoration: none;
    border-bottom: 1px solid var(--af-line-strong);
    transition:
      color 0.2s,
      border-color 0.2s;
  }

  .af__col :global(li a:hover) {
    color: var(--af-ink);
    border-color: var(--af-ink);
  }

  /* ─── Credits column — expects a <dl> ───────────────────────── */
  /* dt = role (small, muted caps) / dd = name (large, prominent) */
  .af__col--credits :global(dl) {
    margin: 0;
    padding: 0;
  }

  .af__col--credits :global(dt) {
    font-size: 1rem;
    font-weight: 400;
    letter-spacing: 0em;
    color: var(--af-ink-muted);
    margin-top: 1.1rem;
  }

  .af__col--credits :global(dt:first-child) {
    margin-top: 0;
  }

  .af__col--credits :global(dd) {
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--af-ink);
    margin: 0.2rem 0 0;
    letter-spacing: 0.01em;
  }

  /* ─── Bottom row: Agraïments + Logo ────────────────────────── */
  .af__bottom-inner {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 4rem;
  }

  .af__acknowledgements {
    flex: 1;
    max-width: 56ch;
  }

  .af__acknowledgements :global(p) {
    font-size: 0.95rem;
    line-height: 1.7;
    color: var(--af-ink);
    margin-top: 0.8rem;
  }

  /* ─── Logo ──────────────────────────────────────────────────── */
  .af__logo-wrap {
    flex-shrink: 0;
    display: flex;
    align-items: flex-end;
    padding-bottom: 0.2rem; /* optical alignment with text baseline */
  }

  .af__logo {
    height: 2.4rem; /* scales proportionally */
    width: auto;
    display: block;
    /* SVG has dark paths → sits directly on the gold background (no invert) */
    opacity: 0.88;
    transition: opacity 0.2s;
  }

  .af__logo:hover {
    opacity: 1;
  }

  /* ─── Colophon bar ──────────────────────────────────────────── */
  .af__colophon {
    border-top: 0px solid var(--af-line);
    padding: 1.4rem 0;
  }

  .af__colophon .af__inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .af__colophon :global(span),
  .af__colophon :global(p) {
    font-size: 0.9rem;
    letter-spacing: 0.08em;
  }

  /* ─── Responsive: stack columns below 768 px ───────────────── */
  @media (max-width: 768px) {
    .af__three-col {
      grid-template-columns: 1fr;
      gap: 2.5rem;
    }

    .af__bottom-inner {
      flex-direction: column;
      align-items: flex-start;
      gap: 2.5rem;
    }

    .af__logo-wrap {
      padding-bottom: 0;
    }
  }
</style>
