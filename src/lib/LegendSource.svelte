<!--
  LegendSource — the small "Font: <source>" credit line shown at the bottom of a
  colour legend. Drop one in as the LAST child of any `.ivac-legend` (a flex
  column, so it stacks at the bottom). Renders nothing when no source is given.

  `source` is { label, url?, note? } — see LEGEND_SOURCES in +page.svelte:
    label  the credit text; becomes the anchor when `url` is present
    url    optional link for the label
    note   optional caveat/explanation under the credit. Rendered with
           {@html}, so it may carry inline markup — <a>, <strong>, <em>.
           Use single quotes for attributes inside the double-quoted string:
             note: "Inclou arbrat <a href='https://…'>viari</a>, de zona…"
           Like every other {@html} in this repo it is static editorial copy;
           never feed it user input.
-->
<script>
  /** @type {{ label: string, url?: string, note?: string } | null} */
  export let source = null;
</script>

{#if source?.label}
  <!-- a <div>, not a <p>, so prose-paragraph rules (e.g. LayoutD's
       `.layout-d__narrative :global(p)`) don't override the small credit size. -->
  <div class="legend-source">
    Font:
    {#if source.url}
      <a href={source.url} target="_blank" rel="noopener noreferrer"
        >{source.label}</a
      >
    {:else}
      {source.label}
    {/if}
    {#if source.note}
      <p class="legend-note">{@html source.note}</p>
    {/if}
  </div>
{/if}

<style>
  .legend-source {
    /* Was 2rem — a 28px gap above a 0.62rem credit line. That was the single
       loosest value in the legend stack, and the two-block "arbrat i refugis"
       legend renders it twice, so it alone cost 56px on a 720px viewport. */
    margin: 0.75rem 0 0;
    padding-top: 0.3rem;
    border-top: 1px solid rgba(0, 0, 0, 0.12);
    font-family: var(--font-body, serif);
    font-size: 0.62rem;
    line-height: 1.35;
    color: var(--text-muted, rgba(0, 0, 0, 0.5));
  }
  .legend-source a {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 2px;
    transition: color 0.15s ease;
  }

  .legend-source p {
    color: inherit;
    /* was `text-size: inherit` — not a real property, so it never applied.
       The size comes from .legend-note below. */
    font-size: inherit;
    transition: color 0.15s ease;
  }
  .legend-source a:hover,
  .legend-source a:focus-visible {
    color: var(--gold, #d7a50e);
  }

  .legend-note {
    font-family: var(--font-body, serif);
    font-size: 0.62rem !important;
    line-height: 1.35;
    color: var(--text-muted, rgba(0, 0, 0, 0.5)) !important;
    margin: 0.5em 0 0 0;
  }

  /* The note is rendered with {@html}, and Svelte's scoped CSS cannot reach
     injected content — its elements carry no scoping class. These :global()
     rules are what make inline markup in a `note` actually look right.
     Scoped to `.legend-note` so nothing leaks past this component. */
  .legend-note :global(a) {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 2px;
    transition: color 0.15s ease;
  }
  .legend-note :global(a:hover),
  .legend-note :global(a:focus-visible) {
    color: var(--gold, #d7a50e);
  }
  .legend-note :global(strong) {
    font-weight: 700;
    color: inherit;
  }
  .legend-note :global(em) {
    font-style: italic;
  }
</style>
