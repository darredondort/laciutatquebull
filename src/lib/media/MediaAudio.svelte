<!-- MediaAudio.svelte — on-demand audio player with animated bars and
     transcript accordion. The audio isn't requested until the first play press;
     then it STREAMS natively (plays as soon as it has buffered enough), with a
     small ring on the button while it buffers to start. -->
<script>
  import { onDestroy, tick } from "svelte";
  import { slide } from "svelte/transition";

  /** @type {string} audio URL */
  export let src = "";
  /** @type {string} speaker / person name */
  export let speaker = "";
  /** @type {string} short label/title for this testimony */
  export let label = "";
  /** @type {string} HTML transcript (optional) */
  export let transcript = "";
  /** @type {string} duration hint shown before load, e.g. '1:24' */
  export let durationHint = "";
  /** @type {'dark'|'light'} visual theme */
  export let theme = "dark";

  let className = "";
  export { className as class };

  let audioEl;
  let started = false; // true once play has been pressed (src assigned)
  let playing = false;
  let buffering = false; // waiting for playback to (re)start
  let progress = 0;
  let buffered = 0; // buffered / "loaded" amount, %
  let currentTime = 0;
  let duration = 0;
  let transcriptOpen = false;
  const RING = 2 * Math.PI * 9; // circumference of the r=9 button ring

  // ── On-demand, instant-start streaming ───────────────────────────────────
  function updateBuffered() {
    if (!audioEl || !audioEl.duration) {
      buffered = 0;
      return;
    }
    const b = audioEl.buffered;
    buffered = b.length
      ? Math.min(100, (b.end(b.length - 1) / audioEl.duration) * 100)
      : 0;
  }

  async function start() {
    started = true; // assigns the <audio> src (reactive)
    buffering = true;
    await tick();
    try {
      await audioEl?.play();
    } catch {
      /* play() may reject */
    }
  }

  function fmt(s) {
    if (!s || isNaN(s)) return durationHint || "--:--";
    return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  }

  function togglePlay() {
    if (!started) return start(); // first press → stream + play
    if (!audioEl) return;
    playing ? audioEl.pause() : audioEl.play();
  }

  function seekTo(e) {
    if (!audioEl || !duration) return;
    const r = e.currentTarget.getBoundingClientRect();
    audioEl.currentTime = ((e.clientX - r.left) / r.width) * duration;
  }

  onDestroy(() => audioEl?.pause());
</script>

<div class="media-audio media-audio--{theme} {className}">
  <audio
    bind:this={audioEl}
    src={started ? src : undefined}
    preload={started ? "auto" : "none"}
    on:playing={() => {
      playing = true;
      buffering = false;
    }}
    on:play={() => (playing = true)}
    on:pause={() => (playing = false)}
    on:waiting={() => (buffering = true)}
    on:ended={() => {
      playing = false;
      progress = 0;
      currentTime = 0;
    }}
    on:progress={updateBuffered}
    on:timeupdate={() => {
      currentTime = audioEl.currentTime;
      progress = duration ? (currentTime / duration) * 100 : 0;
      updateBuffered();
    }}
    on:loadedmetadata={() => {
      duration = audioEl.duration;
      updateBuffered();
    }}
  ></audio>

  <div class="media-audio__card">
    <!-- Play / pause button with animated bars -->
    <button
      class="media-audio__btn"
      on:click={togglePlay}
      aria-label={playing ? "Pausa" : "Reprodueix testimoni"}
    >
      {#if buffering && !playing}
        <svg
          class="media-audio__loader-svg"
          class:media-audio__loader-svg--indeterminate={!duration}
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <circle class="media-audio__loader-track" cx="12" cy="12" r="9" />
          <circle
            class="media-audio__loader-fill"
            cx="12"
            cy="12"
            r="9"
            style={!duration
              ? ""
              : `stroke-dashoffset:${RING * (1 - buffered / 100)}`}
          />
        </svg>
      {:else if playing}
        <span class="media-audio__bars" aria-hidden="true">
          <span class="bar"></span><span class="bar"></span><span class="bar"
          ></span><span class="bar"></span>
        </span>
      {:else}
        <svg
          class="media-audio__play-svg"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M8 5v14l11-7z" />
        </svg>
      {/if}
    </button>

    <div class="media-audio__body">
      {#if speaker}
        <span class="media-audio__speaker">{speaker}</span>
      {/if}
      {#if label}
        <span class="media-audio__label">{label}</span>
      {/if}

      <!-- Seek bar row -->
      <div class="media-audio__track-row">
        <!-- svelte-ignore a11y-click-events-have-key-events -->
        <!-- svelte-ignore a11y-no-static-element-interactions -->
        <div
          class="media-audio__track"
          on:click={seekTo}
          role="slider"
          tabindex="0"
          aria-valuenow={Math.round(progress)}
          aria-valuemin="0"
          aria-valuemax="100"
          aria-label="Progrés de l'àudio"
        >
          <div class="media-audio__buffered" style="width:{buffered}%"></div>
          <div class="media-audio__fill" style="width:{progress}%"></div>
        </div>
        <span class="media-audio__time"
          >{fmt(currentTime)} / {fmt(duration)}</span
        >
      </div>
    </div>
  </div>

  {#if transcript}
    <div class="media-audio__transcript-wrap">
      <button
        class="media-audio__transcript-toggle"
        on:click={() => (transcriptOpen = !transcriptOpen)}
        aria-expanded={transcriptOpen}
      >
        <span
          >{transcriptOpen ? "Amaga transcripció" : "Mostra transcripció"}</span
        >
        <svg
          class="media-audio__chevron"
          class:media-audio__chevron--open={transcriptOpen}
          viewBox="0 0 24 24"
          width="14"
          height="14"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M7 10l5 5 5-5z" />
        </svg>
      </button>
      {#if transcriptOpen}
        <div
          class="media-audio__transcript"
          transition:slide={{ duration: 220 }}
        >
          {@html transcript}
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .media-audio {
    font-family: var(--font-body, "Bitter", serif);
  }

  /* ── Card ── */
  .media-audio__card {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 1rem 1.25rem;
    border-radius: 4px;
  }

  .media-audio--dark .media-audio__card {
    background: rgba(255, 255, 255, 0.00);
    border: 1px solid rgba(255, 255, 255, 0.1);
  }

  .media-audio--light .media-audio__card {
    background: rgba(26, 24, 18, 0.00);
    border: 1px solid rgba(26, 24, 18, 0.1);
  }

  /* ── Play button ── */
  .media-audio__btn {
    flex-shrink: 0;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    border: none;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition:
      transform 0.2s cubic-bezier(0.16, 1, 0.3, 1),
      background 0.2s;
  }

  .media-audio--dark .media-audio__btn {
    background: var(--gold, #f5c842);
    color: var(--bg, #07080f);
  }
  .media-audio--light .media-audio__btn {
    background: var(--text-dark, #1a1812);
    color: #fff;
  }
  .media-audio__btn:hover {
    transform: scale(1.08);
  }

  .media-audio__play-svg {
    width: 20px;
    height: 20px;
  }

  /* ── Loading ring (inside the play button) ── */
  .media-audio__loader-svg {
    width: 24px;
    height: 24px;
    transform: rotate(-90deg); /* start at 12 o'clock */
    color: inherit;
  }
  .media-audio__loader-track {
    fill: none;
    stroke: currentColor;
    stroke-width: 2.5;
    opacity: 0.25;
  }
  .media-audio__loader-fill {
    fill: none;
    stroke: currentColor;
    stroke-width: 2.5;
    stroke-linecap: round;
    stroke-dasharray: 56.55; /* 2π·9 */
    stroke-dashoffset: 56.55;
    transition: stroke-dashoffset 0.15s linear;
  }
  .media-audio__loader-svg--indeterminate {
    animation: media-audio-spin 0.9s linear infinite;
  }
  .media-audio__loader-svg--indeterminate .media-audio__loader-fill {
    stroke-dasharray: 16 80;
    stroke-dashoffset: 0;
    transition: none;
  }
  @keyframes media-audio-spin {
    from {
      transform: rotate(-90deg);
    }
    to {
      transform: rotate(270deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .media-audio__loader-svg--indeterminate {
      animation-duration: 1.8s;
    }
  }

  /* Animated bars */
  .media-audio__bars {
    display: flex;
    align-items: flex-end;
    gap: 2px;
    height: 16px;
  }
  .bar {
    width: 3px;
    border-radius: 2px;
    background: currentColor;
    animation: bar-bounce 0.9s ease-in-out infinite;
  }
  .bar:nth-child(1) {
    animation-delay: 0s;
    height: 60%;
  }
  .bar:nth-child(2) {
    animation-delay: 0.18s;
    height: 100%;
  }
  .bar:nth-child(3) {
    animation-delay: 0.36s;
    height: 45%;
  }
  .bar:nth-child(4) {
    animation-delay: 0.54s;
    height: 80%;
  }

  @keyframes bar-bounce {
    0%,
    100% {
      transform: scaleY(0.4);
    }
    50% {
      transform: scaleY(1);
    }
  }

  /* ── Text body ── */
  .media-audio__body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  .media-audio__speaker {
    display: block;
    font-size: 0.82rem;
    font-weight: 700;
    letter-spacing: 0.04em;
  }
  .media-audio--dark .media-audio__speaker {
    color: var(--text, #f8f8f8);
  }
  .media-audio--light .media-audio__speaker {
    color: var(--text-dark, #1a1812);
  }

  .media-audio__label {
    display: block;
    font-size: 0.78rem;
    font-style: italic;
    line-height: 1.3;
  }
  .media-audio--dark .media-audio__label {
    color: var(--text-muted, #8a7a60);
  }
  .media-audio--light .media-audio__label {
    color: var(--text-muted, #8a7a60);
  }

  /* ── Seek bar ── */
  .media-audio__track-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-top: 0.15rem;
  }

  .media-audio__track {
    flex: 1;
    height: 3px;
    border-radius: 3px;
    cursor: pointer;
    position: relative;
    transition: height 0.15s;
  }
  .media-audio__track:hover {
    height: 5px;
  }
  .media-audio--dark .media-audio__track {
    background: rgba(255, 255, 255, 0.2);
  }
  .media-audio--light .media-audio__track {
    background: rgba(26, 24, 18, 0.15);
  }

  .media-audio__buffered {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    border-radius: 3px;
    pointer-events: none;
  }
  .media-audio--dark .media-audio__buffered {
    background: rgba(255, 255, 255, 0.3);
  }
  .media-audio--light .media-audio__buffered {
    background: rgba(26, 24, 18, 0.28);
  }

  .media-audio__fill {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    background: var(--gold, #f5c842);
    border-radius: 3px;
    pointer-events: none;
    transition: width 0.1s linear;
  }

  .media-audio__time {
    font-size: 0.68rem;
    font-family: var(--font-display, "Lato", sans-serif);
    white-space: nowrap;
    letter-spacing: 0.03em;
    flex-shrink: 0;
  }
  .media-audio--dark .media-audio__time {
    color: var(--text-muted, #8a7a60);
  }
  .media-audio--light .media-audio__time {
    color: var(--text-muted, #8a7a60);
  }

  /* ── Transcript ── */
  .media-audio__transcript-wrap {
    margin-top: 0.5rem;
    border-radius: 4px;
    overflow: hidden;
  }
  .media-audio--dark .media-audio__transcript-wrap {
    border: 1px solid rgba(255, 255, 255, 0.08);
  }
  .media-audio--light .media-audio__transcript-wrap {
    border: 1px solid rgba(26, 24, 18, 0.08);
  }

  .media-audio__transcript-toggle {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.6rem 0.9rem;
    background: none;
    border: none;
    cursor: pointer;
    font-family: var(--font-display, "Lato", sans-serif);
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .media-audio--dark .media-audio__transcript-toggle {
    color: var(--text-muted, #8a7a60);
  }
  .media-audio--light .media-audio__transcript-toggle {
    color: var(--text-muted, #8a7a60);
  }
  .media-audio__transcript-toggle:hover {
    opacity: 0.8;
  }

  .media-audio__chevron {
    transition: transform 0.2s ease;
  }
  .media-audio__chevron--open {
    transform: rotate(180deg);
  }

  .media-audio__transcript {
    padding: 0.75rem 0.9rem 1rem;
    font-size: 0.88rem;
    line-height: 1.65;
  }
  .media-audio--dark .media-audio__transcript {
    color: var(--text, #f8f8f8);
    background: rgba(255, 255, 255, 0.00);
  }
  .media-audio--light .media-audio__transcript {
    color: var(--text-dark, #1a1812);
    background: rgba(26, 24, 18, 0.00);
  }

  /* ── Mobile: inset the player so it reads as an aside, not a full-bleed block ──
     The card is a flex row of `padding 35 + button 44 + gap 14 + body`, so the
     usable body is (width − 93px). That budget is what sets the floor:

       60% of 375px → body 132 → scrubber only 71px, every speaker name wraps
       70%          → body 169 → scrubber 108px, tight but draggable
       80%          → body 207 → scrubber 146px, names fit on one line
       (was 89%)    → body 238 → scrubber 178px

     80% is the point where the block is visibly narrower than the text column
     while the timeline stays comfortably touch-draggable and the speaker names
     still sit on a single line. The play button is NOT reduced: it is already
     44×44px, the minimum recommended touch target.

     Left-aligned (margin-inline: 0 auto) so it hangs off the same left edge as
     the surrounding paragraphs. Desktop is untouched — this block only exists
     below 680px, matching LayoutC/ConceptItem's breakpoint. */
  @media (max-width: 680px) {
    .media-audio {
      width: 80%;
      margin-inline: 0 auto;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .bar {
      animation: none;
      height: 60%;
    }
  }
</style>
