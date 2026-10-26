<!-- MediaLoop.svelte — small silent (default) video loop with configurable play flow -->
<script>
  import { onMount, onDestroy } from "svelte";

  /** @type {string} video URL */
  export let src = "";
  /** @type {string} poster image shown while loading */
  export let poster = "";
  /** @type {string} CSS aspect-ratio value, e.g. '16/9', '4/3', '1/1' */
  export let ratio = "16/9";
  /** @type {'cover'|'contain'} object-fit */
  export let fit = "cover";
  /** @type {string} border-radius */
  export let radius = "0px";
  /** @type {string} figcaption HTML */
  export let caption = "";
  /** @type {number} IntersectionObserver threshold for play trigger */
  export let threshold = 0.15;
  /** @type {string} alt attribute for poster */
  export let alt = "";

  /**
   * @type {'loop'|'once'|'ping-pong'|'on-click'}
   * loop      — continuous autoplay, plays forever (default)
   * once      — plays once, freezes on last frame
   * ping-pong — plays forward, reverses, repeats indefinitely
   * on-click  — manual play/pause by user click; auto-pauses when out of view
   */
  export let flow = "loop";
  /** @type {string} width within the parent column, e.g. '85%', '32rem' */
  export let width = "100%";
  /** @type {'start'|'center'|'end'} horizontal placement when width < 100% */
  export let align = "start";
  /**
   * @type {boolean} does the source clip carry an audio track to expose?
   * false (default) — silent loop: always muted, no button (the usual case).
   * true            — show a small, discrete mute/unmute toggle. The loop still
   *                   STARTS muted so it can autoplay under browser policy; the
   *                   viewer opts into sound via the button.
   */
  export let sound = false;

  let className = "";
  export { className as class };

  // width/align → --w / --mi custom props (margin-inline: start end)
  $: alignMargin =
    align === "center" ? "auto" : align === "end" ? "auto 0" : "0 auto";

  let wrapEl;
  let videoEl;
  let visible = false;
  let loaded = false;
  // ui state exposed for the click-mode overlay
  let playing = false;
  // Loops always START muted (browser autoplay policy). The toggle only exists
  // when `sound` is true; unmuting happens on the click gesture, so it's allowed.
  let muted = true;

  // ping-pong reverse state
  let reversing = false;
  let reverseRaf = 0;
  let reverseLastTs = null;

  $: isAutoPlay = flow !== "on-click";
  $: hasLoop = flow === "loop";

  /** Try to play if conditions allow */
  function tryPlay() {
    if (!videoEl || !loaded) return;
    if (flow === "on-click") return; // user-gated
    if (!visible) return;
    videoEl.play().catch(() => {});
  }

  /** Called on `ended` event (ping-pong and once modes) */
  function handleEnded() {
    if (flow === "ping-pong") startReverse();
    // 'once': just stays on last frame — do nothing
  }

  /** rAF-based reverse playback for ping-pong */
  function startReverse() {
    if (!videoEl || reversing) return;
    reversing = true;
    reverseLastTs = null;
    videoEl.pause();

    function step(ts) {
      if (!reversing || !visible) {
        reversing = false;
        return;
      }
      if (reverseLastTs !== null) {
        const elapsed = (ts - reverseLastTs) / 1000; // seconds
        // Pre-check newTime BEFORE setting so floating-point never traps at ~0
        const newTime = Math.max(0, videoEl.currentTime - elapsed);
        if (newTime <= 0.05) {
          // reached start
          reversing = false;
          reverseLastTs = null;
          videoEl.currentTime = 0;
          videoEl.play().catch(() => {}); // restart forward
          return;
        }
        videoEl.currentTime = newTime;
      }
      reverseLastTs = ts;
      reverseRaf = requestAnimationFrame(step);
    }

    reverseRaf = requestAnimationFrame(step);
  }

  function stopReverse() {
    reversing = false;
    cancelAnimationFrame(reverseRaf);
    reverseLastTs = null;
  }

  /** Toggle play/pause for on-click mode */
  function handleClick() {
    if (flow !== "on-click" || !videoEl || !loaded) return;
    if (videoEl.paused) videoEl.play().catch(() => {});
    else videoEl.pause();
  }

  function handleCanPlay() {
    loaded = true;
    tryPlay();
  }

  onMount(() => {
    // Proximity observer: preload video when 400px away
    const loadObs = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && videoEl) {
          videoEl.load();
          loadObs.disconnect();
        }
      },
      { rootMargin: "400px 0px", threshold: 0 },
    );

    // Visibility observer: play / pause with viewport entry
    const playObs = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        if (!visible) {
          stopReverse();
          videoEl?.pause();
        } else {
          tryPlay();
        }
      },
      { threshold },
    );

    if (wrapEl) {
      loadObs.observe(wrapEl);
      playObs.observe(wrapEl);
    }

    return () => {
      loadObs.disconnect();
      playObs.disconnect();
    };
  });

  onDestroy(() => stopReverse());
</script>

<!-- svelte-ignore a11y-no-noninteractive-element-interactions -->
<figure
  class="media-loop {className}"
  style="--ratio:{ratio}; --fit:{fit}; --radius:{radius}; --w:{width}; --mi:{alignMargin}"
  class:media-loop--clickable={flow === "on-click"}
  bind:this={wrapEl}
  on:click={handleClick}
>
  <div class="media-loop__stage">
    {#if poster && !loaded}
      <img
        class="media-loop__poster"
        src={poster}
        alt={alt}
        aria-hidden="true"
        loading="lazy"
      />
    {/if}

    <video
      bind:this={videoEl}
      {src}
      {poster}
      bind:muted
      loop={hasLoop}
      playsinline
      preload="none"
      class="media-loop__video"
      class:media-loop__video--ready={loaded}
      on:canplay={handleCanPlay}
      on:play={() => (playing = true)}
      on:pause={() => (playing = false)}
      on:ended={handleEnded}
      aria-hidden="true"
    ></video>

    <!-- on-click mode: show play/pause indicator -->
    {#if flow === "on-click" && loaded}
      <div
        class="media-loop__click-hint"
        class:media-loop__click-hint--paused={!playing}
        aria-hidden="true"
      >
        {#if !playing}
          <svg viewBox="0 0 24 24" width="36" height="36" fill="currentColor">
            <path d="M8 5v14l11-7z" />
          </svg>
        {:else}
          <svg viewBox="0 0 24 24" width="36" height="36" fill="currentColor">
            <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
          </svg>
        {/if}
      </div>
    {/if}

    <!-- discrete mute/unmute toggle — only when the clip carries sound -->
    {#if sound}
      <button
        class="media-loop__mute"
        type="button"
        on:click|stopPropagation={() => (muted = !muted)}
        aria-label={muted ? "Activa el so" : "Silencia el so"}
        aria-pressed={!muted}
      >
        {#if muted}
          <svg
            viewBox="0 0 24 24"
            width="15"
            height="15"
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
            width="15"
            height="15"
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

  {#if caption}
    <figcaption class="media-loop__caption">{@html caption}</figcaption>
  {/if}
</figure>

<style>
  .media-loop {
    margin: 0;
    border-radius: var(--radius);
    overflow: hidden;
    /* width/align props (default: full column width, start-aligned) */
    width: var(--w, 100%);
    margin-inline: var(--mi, 0 auto);
  }

  .media-loop--clickable {
    cursor: pointer;
  }

  .media-loop__stage {
    position: relative;
    aspect-ratio: var(--ratio);
    background: #f8f8f8;
    overflow: hidden;
    border-radius: var(--radius);
  }

  .media-loop__poster,
  .media-loop__video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: var(--fit);
    display: block;
  }

  .media-loop__poster {
    z-index: 1;
  }

  .media-loop__video {
    z-index: 2;
    opacity: 0;
    transition: opacity 0.7s ease;
  }

  .media-loop__video--ready {
    opacity: 1;
  }

  /* on-click overlay indicator */
  .media-loop__click-hint {
    position: absolute;
    inset: 0;
    z-index: 3;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #fff;
    background: rgba(7, 8, 15, 0.28);
    opacity: 0;
    transition: opacity 0.25s ease;
  }

  .media-loop__click-hint--paused {
    opacity: 1;
  }
  .media-loop--clickable:hover .media-loop__click-hint {
    opacity: 1;
  }

  /* ── discrete mute/unmute toggle ── */
  .media-loop__mute {
    position: absolute;
    right: 0.6rem;
    bottom: 0.6rem;
    z-index: 4; /* above the video and the click-hint overlay */
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: rgba(7, 8, 15, 0.42);
    color: #fff;
    cursor: pointer;
    opacity: 0.6; /* discrete at rest… */
    transition:
      opacity 0.2s ease,
      background 0.2s ease;
    -webkit-backdrop-filter: blur(2px);
    backdrop-filter: blur(2px);
  }
  .media-loop__mute:hover,
  .media-loop__mute:focus-visible {
    opacity: 1; /* …clearer on hover/focus */
    background: rgba(7, 8, 15, 0.62);
    outline: none;
  }
  .media-loop:hover .media-loop__mute {
    opacity: 0.85;
  }

  /* Enlarge the clickable/tappable target to a bottom-right corner square: the
     transparent band reaches the stage's corner (button sits 0.6rem in) and
     extends a bit above and left of the 30px icon, so a near-miss (cursor or
     finger) still toggles sound instead of triggering play/pause. The button's
     own on:click|stopPropagation keeps corner hits off the play/pause flow. */
  .media-loop__mute::before {
    content: "";
    position: absolute;
    top: -15px;
    left: -15px;
    right: -0.6rem; /* → stage right edge */
    bottom: -0.6rem; /* → stage bottom edge */
  }

  .media-loop__caption {
    padding: 0.45rem 0 0;
    font-family: var(--font-body, "Bitter", serif);
    font-size: 0.75rem;
    font-style: italic;
    line-height: 1.4;
    color: var(--text-muted, #8a7a60);
  }

  @media (prefers-reduced-motion: reduce) {
    .media-loop__video {
      display: none;
    }
    .media-loop__poster {
      z-index: 2;
      opacity: 1;
    }
    /* no playing video → nothing to mute */
    .media-loop__mute {
      display: none;
    }
  }
</style>
