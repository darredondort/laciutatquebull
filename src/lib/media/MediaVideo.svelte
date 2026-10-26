<!-- MediaVideo.svelte — on-demand video player with sound, minimal custom controls.
     The video isn't requested until the first play press; then it STREAMS
     natively (plays as soon as it has buffered enough). A ring shows while it
     buffers to start, and the seek bar shows the "loaded" (buffered) amount. -->
<script>
  import { onDestroy, tick } from "svelte";

  /** @type {string} video URL */
  export let src = "";
  /** @type {string} poster image URL */
  export let poster = "";
  /** @type {string} CSS aspect-ratio, e.g. '16/9' */
  export let ratio = "16/9";
  /** @type {'contain'|'cover'} object-fit */
  export let fit = "contain";
  /** @type {string} figcaption HTML */
  export let caption = "";
  /** @type {string} small label above the player */
  export let label = "";
  /** @type {string} width within the parent column, e.g. '85%', '32rem' */
  export let width = "100%";
  /** @type {'start'|'center'|'end'} horizontal placement when width < 100% */
  export let align = "start";
  /**
   * @type {boolean} does the source clip carry an audio track to expose?
   * true (default) — plays WITH sound (user-gestured, so it's allowed) and shows
   *                  a mute/unmute toggle.
   * false          — silent clip: always muted, no toggle button.
   */
  export let sound = true;

  let className = "";
  export { className as class };

  // width/align → --w / --mi custom props (margin-inline: start end)
  $: alignMargin =
    align === "center" ? "auto" : align === "end" ? "auto 0" : "0 auto";

  let videoEl;
  let started = false; // true once play has been pressed (src assigned)
  let playing = false;
  let buffering = false; // waiting for playback to (re)start
  let errored = false;
  let muted = !sound; // silent clips start (and stay) muted
  let progress = 0; // playback position, %
  let buffered = 0; // buffered / "loaded" amount, %
  let currentTime = 0;
  let duration = 0;
  let controlsVisible = true;
  let hideTimer;
  const RING = 2 * Math.PI * 25; // circumference of the r=25 buffering ring

  // ── On-demand, instant-start streaming ───────────────────────────────────
  // No src until the first press; then the browser streams via range requests
  // and begins playback at `canplay`. `buffered` feeds the ring + the seek bar.
  function updateBuffered() {
    if (!videoEl || !videoEl.duration) {
      buffered = 0;
      return;
    }
    const b = videoEl.buffered;
    buffered = b.length
      ? Math.min(100, (b.end(b.length - 1) / videoEl.duration) * 100)
      : 0;
  }

  async function start() {
    errored = false;
    started = true; // assigns the <video> src + preload (reactive)
    buffering = true;
    await tick(); // let the element pick up the src before play()
    try {
      await videoEl?.play();
    } catch {
      /* play() may reject; controls remain */
    }
  }

  function fmt(s) {
    if (!s || isNaN(s)) return "0:00";
    return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  }

  function togglePlay() {
    if (!started) return start(); // first press → stream + play
    if (!videoEl) return;
    playing ? videoEl.pause() : videoEl.play();
  }

  function seekTo(e) {
    if (!videoEl || !duration) return;
    const r = e.currentTarget.getBoundingClientRect();
    videoEl.currentTime = ((e.clientX - r.left) / r.width) * duration;
  }

  function nudgeControls() {
    controlsVisible = true;
    clearTimeout(hideTimer);
    if (playing)
      hideTimer = setTimeout(() => {
        controlsVisible = false;
      }, 2600);
  }

  onDestroy(() => clearTimeout(hideTimer));
</script>

<!-- svelte-ignore a11y-no-static-element-interactions -->
<figure
  class="media-video {className}"
  style="--ratio:{ratio}; --fit:{fit}; --w:{width}; --mi:{alignMargin}"
  on:pointermove={nudgeControls}
  on:pointerleave={() => {
    if (playing) controlsVisible = false;
  }}
>
  {#if label}
    <span class="media-video__label">{label}</span>
  {/if}

  <!-- svelte-ignore a11y-click-events-have-key-events -->
  <div class="media-video__stage" on:click={togglePlay}>
    <video
      bind:this={videoEl}
      src={started ? src : undefined}
      {poster}
      bind:muted
      preload={started ? "auto" : "none"}
      playsinline
      class="media-video__el"
      on:playing={() => {
        playing = true;
        buffering = false;
        nudgeControls();
      }}
      on:play={() => {
        playing = true;
        nudgeControls();
      }}
      on:pause={() => {
        playing = false;
        controlsVisible = true;
      }}
      on:waiting={() => {
        buffering = true;
      }}
      on:ended={() => {
        playing = false;
        controlsVisible = true;
        progress = 0;
        currentTime = 0;
      }}
      on:progress={updateBuffered}
      on:timeupdate={() => {
        currentTime = videoEl.currentTime;
        progress = duration ? (currentTime / duration) * 100 : 0;
        updateBuffered();
      }}
      on:loadedmetadata={() => {
        duration = videoEl.duration;
        updateBuffered();
      }}
      on:error={() => {
        buffering = false;
        errored = true;
      }}
    ></video>

    <!-- Buffering ring (only until playback actually begins) -->
    {#if buffering && !playing}
      <div class="media-video__loader" aria-label="Carregant el vídeo">
        <svg
          class="media-video__loader-svg"
          class:media-video__loader-svg--indeterminate={!duration}
          viewBox="0 0 56 56"
          aria-hidden="true"
        >
          <circle class="media-video__loader-track" cx="28" cy="28" r="25" />
          <circle
            class="media-video__loader-fill"
            cx="28"
            cy="28"
            r="25"
            style={!duration
              ? ""
              : `stroke-dashoffset:${RING * (1 - buffered / 100)}`}
          />
        </svg>
        {#if duration}
          <span class="media-video__loader-pct">{Math.round(buffered)}%</span>
        {/if}
      </div>
    {:else if errored}
      <button
        class="media-video__play-overlay"
        on:click|stopPropagation={start}
        aria-label="Torna a provar"
      >
        <span class="media-video__error"
          >No s'ha pogut carregar · torna-ho a provar</span
        >
      </button>
    {:else if !playing}
      <!-- Big play overlay (shown when paused) -->
      <button
        class="media-video__play-overlay"
        on:click|stopPropagation={togglePlay}
        aria-label="Reprodueix el vídeo"
      >
        <svg
          class="media-video__play-icon"
          viewBox="0 0 56 56"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="28"
            cy="28"
            r="27"
            stroke="currentColor"
            stroke-width="1.5"
            opacity="0.6"
          />
          <path d="M22 19l18 9-18 9V19z" fill="currentColor" />
        </svg>
      </button>
    {/if}

    <!-- Controls bar -->
    <div
      class="media-video__controls"
      class:media-video__controls--hidden={!controlsVisible && playing}
    >
      <!-- Play/pause -->
      <button
        class="ctrl-btn"
        on:click|stopPropagation={togglePlay}
        aria-label={playing ? "Pausa" : "Reprodueix"}
      >
        {#if playing}
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="currentColor"
            aria-hidden="true"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" /></svg
          >
        {:else}
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="currentColor"
            aria-hidden="true"><path d="M8 5v14l11-7z" /></svg
          >
        {/if}
      </button>

      <!-- Progress track -->
      <!-- svelte-ignore a11y-click-events-have-key-events -->
      <!-- svelte-ignore a11y-no-static-element-interactions -->
      <div
        class="ctrl-track"
        on:click|stopPropagation={seekTo}
        role="slider"
        aria-valuenow={Math.round(progress)}
        aria-valuemin="0"
        aria-valuemax="100"
        aria-label="Progrés del vídeo"
        tabindex="0"
      >
        <div class="ctrl-track__buffered" style="width:{buffered}%"></div>
        <div class="ctrl-track__fill" style="width:{progress}%"></div>
        <div class="ctrl-track__thumb" style="left:{progress}%"></div>
      </div>

      <span class="ctrl-time">{fmt(currentTime)} / {fmt(duration)}</span>

      <!-- Mute toggle — only when the clip carries sound -->
      {#if sound}
        <button
          class="ctrl-btn ctrl-btn--mute"
          on:click|stopPropagation={() => (muted = !muted)}
          aria-label={muted ? "Activa el so" : "Silencia"}
          aria-pressed={!muted}
        >
          {#if muted}
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"
              />
            </svg>
          {:else}
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"
              />
            </svg>
          {/if}
        </button>
      {/if}
    </div>
  </div>

  {#if caption}
    <figcaption class="media-video__caption">{@html caption}</figcaption>
  {/if}
</figure>

<style>
  .media-video {
    /* width/align props (default: full column width, start-aligned) */
    width: var(--w, 100%);
    margin-inline: var(--mi, 0 auto);
  }

  .media-video__label {
    display: block;
    margin-bottom: 0.5rem;
    font-family: var(--font-display, "Lato", sans-serif);
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--text-muted, #8a7a60);
  }

  .media-video__stage {
    position: relative;
    aspect-ratio: var(--ratio);
    background: #f8f8f8;
    overflow: hidden;
    cursor: pointer;
  }

  .media-video__el {
    width: 100%;
    height: 100%;
    object-fit: var(--fit);
    display: block;
  }

  /* Big centered play button */
  .media-video__play-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(7, 8, 15, 0.28);
    border: none;
    color: #fff;
    cursor: pointer;
    transition: background 0.2s;
  }
  .media-video__play-overlay:hover {
    background: rgba(7, 8, 15, 0.44);
  }

  .media-video__play-icon {
    width: 56px;
    height: 56px;
    filter: drop-shadow(0 2px 12px rgba(0, 0, 0, 0.5));
    transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .media-video__play-overlay:hover .media-video__play-icon {
    transform: scale(1.08);
  }

  .media-video__error {
    color: #fff;
    font-family: var(--font-display, "Lato", sans-serif);
    font-size: 0.8rem;
    letter-spacing: 0.02em;
  }

  /* ── Loading ring ── */
  .media-video__loader {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(7, 8, 15, 0.42);
    color: #fff;
  }
  .media-video__loader-svg {
    width: 64px;
    height: 64px;
    transform: rotate(-90deg); /* start the ring at 12 o'clock */
  }
  .media-video__loader-track {
    fill: none;
    stroke: rgba(255, 255, 255, 0.22);
    stroke-width: 3;
  }
  .media-video__loader-fill {
    fill: none;
    stroke: var(--gold, #f5c842);
    stroke-width: 3;
    stroke-linecap: round;
    stroke-dasharray: 157.08; /* 2π·25 */
    stroke-dashoffset: 157.08;
    transition: stroke-dashoffset 0.15s linear;
  }
  .media-video__loader-pct {
    position: absolute;
    font-family: var(--font-display, "Lato", sans-serif);
    font-size: 0.82rem;
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  /* Indeterminate: spin a fixed arc when the total size is unknown */
  .media-video__loader-svg--indeterminate {
    animation: media-video-spin 0.9s linear infinite;
  }
  .media-video__loader-svg--indeterminate .media-video__loader-fill {
    stroke-dasharray: 40 200;
    stroke-dashoffset: 0;
    transition: none;
  }
  @keyframes media-video-spin {
    from {
      transform: rotate(-90deg);
    }
    to {
      transform: rotate(270deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .media-video__loader-svg--indeterminate {
      animation-duration: 1.8s;
    }
  }

  /* Controls bar */
  .media-video__controls {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.55rem 0.75rem;
    background: linear-gradient(
      to top,
      rgba(7, 8, 15, 0.75) 0%,
      transparent 100%
    );
    color: #fff;
    transition: opacity 0.3s ease;
  }
  .media-video__controls--hidden {
    opacity: 0;
    pointer-events: none;
  }

  .ctrl-btn {
    background: none;
    border: none;
    color: inherit;
    cursor: pointer;
    padding: 2px;
    display: flex;
    align-items: center;
    flex-shrink: 0;
    opacity: 0.85;
    transition: opacity 0.15s;
  }
  .ctrl-btn:hover {
    opacity: 1;
  }

  /* Mute button: enlarge the click/tap target to the stage's bottom-right corner
     plus a bit of extra range above/left of the 16px icon, mirroring the
     scrubber. Transparent, so nothing changes visually. The button's
     on:click|stopPropagation keeps corner hits off the stage's play/pause. */
  .ctrl-btn--mute {
    position: relative;
  }
  .ctrl-btn--mute::before {
    content: "";
    position: absolute;
    top: -13px;
    left: -13px;
    right: -0.8rem; /* → stage right edge (controls padding is 0.75rem) */
    bottom: -0.65rem; /* → stage bottom edge (controls padding is 0.55rem) */
  }

  .ctrl-track {
    flex: 1;
    height: 3px;
    background: rgba(255, 255, 255, 0.25);
    border-radius: 3px;
    cursor: pointer;
    position: relative;
    transition: height 0.2s;
  }
  .ctrl-track:hover {
    height: 5px;
  }

  /* Expand the clickable/tappable band well beyond the thin visual line so a
     near-miss (cursor or finger) seeks instead of falling through to the
     stage's play/pause. Transparent, so the bar still looks 3px thin. The seek
     math is height-independent (only x matters), so hits anywhere in this band
     map to the right position. Confined to the track's own width, so it never
     covers the neighbouring play/mute buttons. */
  .ctrl-track::before {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    top: -13px;
    bottom: -13px;
  }

  .ctrl-track__buffered {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    background: rgba(
      255,
      255,
      255,
      0.32
    ); /* "loaded" amount behind the playhead */
    border-radius: 3px;
    pointer-events: none;
  }
  .ctrl-track__fill {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    background: var(--gold, #f5c842);
    border-radius: 3px;
    pointer-events: none;
  }
  .ctrl-track__thumb {
    position: absolute;
    top: 50%;
    transform: translate(-50%, -50%);
    width: 10px;
    height: 10px;
    background: var(--gold, #f5c842);
    border-radius: 50%;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.2s;
  }
  .ctrl-track:hover .ctrl-track__thumb {
    opacity: 1;
  }

  .ctrl-time {
    font-family: var(--font-display, "Lato", sans-serif);
    font-size: 0.68rem;
    white-space: nowrap;
    opacity: 0.75;
    letter-spacing: 0.03em;
  }

  .media-video__caption {
    padding: 0.45rem 0 0;
    font-family: var(--font-body, "Bitter", serif);
    font-size: 0.75rem;
    font-style: italic;
    line-height: 1.4;
    color: var(--text-muted, #8a7a60);
  }
</style>
