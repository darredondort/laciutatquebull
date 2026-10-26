<!-- LayoutStickyChart.svelte -->
<!--
  STICKY PATTERN:

  section  (position: relative)
  ├── .sticky   (position: sticky; top: 0; HEIGHT: 100vh in normal flow)
  │     ├── chart area (flex: 1)
  │     └── text card  (fixed height at bottom)
  └── .steps    (margin-top: -100vh  ← pulled back to y=0, overlaps sticky)
        ├── .step  (height: 100vh; transparent; pointer-events: none)
        ├── .step
        └── .step
        └── .spacer

  WHY THIS WORKS:
  ─────────────────────────────────────────────────────────────────
  The sticky panel takes 100vh of REAL flow space, which gives the
  browser a valid sticking range = section_height - 100vh.

  The steps container is pulled back up with margin-top: -100vh so
  steps start at y=0 of the section, overlapping the sticky panel.
  Steps are fully transparent (pointer-events: none; no background)
  so the chart is always visible beneath them.

  Section total height:
    100vh (sticky) + (-100vh + N×100vh + 50vh spacer) = N×100vh + 50vh

  Sticking window (how long sticky stays locked):
    section_height - sticky_height = (N×100vh + 50vh) - 100vh = (N-1)×100vh + 50vh

  For 3 steps: section = 350vh, sticking window = 250vh.
  Steps fire at: 0, 100vh, 200vh scroll offsets → all 3 trigger
  while the panel is stuck. At 250vh, section ends, panel releases.

  NOTE from Scrollama docs:
  "Avoid using viewport height (vh) in your CSS because scrolling up
  and down constantly triggers vh to change, which will also trigger
  a window resize." — this applies to STEP heights on mobile. For a
  desktop-first data journalism piece this is acceptable; switch to
  window.innerHeight in px if mobile jank becomes an issue.
-->

<script>
  import { onMount, onDestroy } from "svelte";
  import { fade } from "svelte/transition";

  export let steps = [];
  export let offset = 0.55;
  export let bg = "";

  let sectionEl;
  let activeStep = 0;
  let textVisible = true;
  let scroller;

  function setStep(i) {
    if (i === activeStep) return;
    textVisible = false;
    setTimeout(() => {
      activeStep = i;
      textVisible = true;
    }, 130);
  }

  onMount(async () => {
    const scrollamaLib = await import("scrollama");
    scroller = scrollamaLib.default();

    // Small delay lets browser finish layout before measuring
    await new Promise((r) => setTimeout(r, 80));

    scroller
      .setup({
        step: sectionEl.querySelectorAll(".layout-sticky-chart__step"),
        offset,
        debug: false,
      })
      .onStepEnter(({ index }) => setStep(index))
      .onStepExit(({ index, direction }) => {
        if (direction === "up" && index > 0) setStep(index - 1);
      });

    // Scrollama v3 has built-in resize observer, but explicit call
    // is still useful after dynamic content loads
    window.addEventListener("resize", scroller.resize);
  });

  onDestroy(() => {
    window.removeEventListener("resize", scroller?.resize);
    scroller?.destroy();
  });
</script>

<section
  class="layout-sticky-chart"
  bind:this={sectionEl}
  style:--section-bg={bg || "var(--bg-light, #F8F8F8)"}
>
  <!-- ── Sticky panel: real 100vh height in normal flow ── -->
  <!-- This is what actually sticks. Height must be real (not 0). -->
  <div class="layout-sticky-chart__sticky">
    <!-- Chart: fills most of the panel vertically -->
    <div class="layout-sticky-chart__chart">
      <slot name="chart" {activeStep} />
    </div>

    <!-- Text card: sits at the bottom, updates on each step -->
    <div class="layout-sticky-chart__text">
      {#if textVisible && steps[activeStep]}
        <div class="step-text__inner" in:fade={{ duration: 180 }}>
          <span class="step-text__counter">
            {activeStep + 1}&thinsp;/&thinsp;{steps.length}
          </span>
          <p class="step-text__main">{steps[activeStep].text}</p>
          {#if steps[activeStep].subtext}
            <p class="step-text__sub">{steps[activeStep].subtext}</p>
          {/if}
        </div>
      {/if}
    </div>
  </div>
  <!-- /sticky panel -->

  <!-- ── Invisible step triggers ──
       margin-top: -100vh pulls this container back up so steps
       begin at y=0, overlapping the sticky panel above.
       pointer-events: none keeps the chart interactive. -->
  <div class="layout-sticky-chart__steps">
    {#each steps as _, i}
      <div
        class="layout-sticky-chart__step"
        data-index={i}
        aria-hidden="true"
      ></div>
    {/each}

    <!-- Spacer: lets last step fire cleanly before panel unsticks -->
    <div class="layout-sticky-chart__spacer" aria-hidden="true"></div>
  </div>
</section>

<style>
  /* ── Section: scroll context ──
     No overflow:hidden — that silently kills position:sticky       */
  .layout-sticky-chart {
    position: relative;
    background: var(--section-bg);
  }

  /* ── Sticky panel ──
     Takes REAL 100vh in normal flow — this is essential.
     The sticking range = section_height − this height.             */
  .layout-sticky-chart__sticky {
    position: sticky;
    top: 0;
    height: 100vh;

    max-width: 1440px;
    margin: 0 auto;
    padding: 2rem 2.5rem 0;

    display: flex;
    flex-direction: column;

    background: var(--section-bg);

    /* Ensure it paints above the transparent step overlays below  */
    z-index: 1;
  }

  /* ── Chart: fills remaining space above the text card ──         */
  .layout-sticky-chart__chart {
    flex: 1;
    min-height: 0; /* required for flex shrink               */
    overflow: hidden;
    position: relative;
  }

  /* ── Text card: pinned to bottom of panel ──                     */
  .layout-sticky-chart__text {
    flex-shrink: 0;
    padding: 0.75rem 0 1.25rem;
    min-height: 72px;
    display: flex;
    align-items: center;
    border-top: 1px solid rgba(0, 0, 0, 0.07);
  }

  .step-text__inner {
    border-left: 3px solid var(--accent-yellow, #f5c842);
    padding-left: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    max-width: 760px;
  }

  .step-text__counter {
    font-family: var(--font-body);
    font-size: 1rem;
    font-weight: 700;
    letter-spacing: 0.13em;
    text-transform: uppercase;
    color: var(--text-muted, #8a7a60);
  }

  .step-text__main {
    font-family: var(--font-display);
    font-size: clamp(0.95rem, 1.8vw, 1.2rem);
    font-weight: 700;
    line-height: 1.3;
    color: var(--text-dark, #1a1812);
    letter-spacing: -0.01em;
  }

  .step-text__sub {
    font-family: var(--font-body);
    font-size: 0.82rem;
    line-height: 1.5;
    color: var(--text-muted, #8a7a60);
  }

  /* ── Steps container ──
     margin-top: -100vh is the key: pulls container back up to y=0
     of the section, so steps overlay the sticky panel.
     pointer-events: none makes steps invisible to mouse/touch.      */
  .layout-sticky-chart__steps {
    position: relative;
    margin-top: -100vh; /* ← THE CRITICAL LINE                 */
    z-index: 2;
    pointer-events: none;
  }

  /* ── Individual step triggers ──
     Each is 100vh tall and fully transparent.
     Scrollama fires when each crosses the offset threshold.         */
  .layout-sticky-chart__step {
    height: 100vh;
    width: 100%;
    /* no background, no pointer-events: transparent triggers only  */
  }

  /* ── Bottom spacer ──
     Gives the last step time to complete before panel unsticks.    */
  .layout-sticky-chart__spacer {
    height: 50vh;
  }

  /* ── Responsive ──                                                */
  @media (max-width: 768px) {
    .layout-sticky-chart__sticky {
      padding: 1rem 1.25rem 0;
    }

    .step-text__main {
      font-size: 0.95rem;
    }
  }
</style>
