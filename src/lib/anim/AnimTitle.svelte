<!-- AnimTitle.svelte — animated heading: word-stagger, slide-up, fade, or blur reveal -->
<script>
  import { onMount } from "svelte";

  /**
   * @type {string} heading content for the word-stagger split.
   * Plain text is split word-by-word. It may ALSO contain inline markup
   * (<a>, <br/>, <span class>, &entities;…): the tags are preserved while each
   * word still staggers in. Rendered as HTML, so pass static/trusted copy only.
   */
  export let text = "";
  /** @type {string} HTML content — block animation only, no splitting */
  export let html = "";
  /** @type {string} heading element: h1 | h2 | h3 | h4 | p | span */
  export let tag = "h2";
  /**
   * @type {'stagger'|'slide-up'|'fade'|'blur'}
   * stagger: splits `text` by word, each animates in sequentially
   * slide-up / fade / blur: animate the whole element as a block
   */
  export let variant = "stagger";
  /** @type {number} stagger delay between words in ms */
  export let staggerMs = 38;
  /** @type {number} initial delay in ms before animation starts */
  export let delay = 0;
  /** @type {number} per-word or block transition duration in ms */
  export let duration = 560;
  /**
   * @type {number} IntersectionObserver threshold (0–1)
   * 0 fires as soon as any pixel is visible — safe default for clipped contexts.
   */
  export let threshold = 0;

  let className = "";
  export { className as class };

  let el;
  let visible = false;

  // Does `text` carry inline markup (a tag or an HTML entity)? If so we keep
  // the tags and only wrap the *words* for the stagger reveal (see below).
  const MARKUP_RE = /<[a-z/!]|&[#\w]+;/i;

  $: words = text ? text.trim().split(/\s+/) : [];
  $: hasMarkup = MARKUP_RE.test(text);
  // Plain text keeps the original, well-tested {#each} path (aria-label + hidden
  // word spans). Marked-up text goes through buildStaggeredWords() instead.
  $: useWordsPlain = variant === "stagger" && words.length > 0 && !hasMarkup;
  $: useWordsHtml = variant === "stagger" && hasMarkup;
  $: staggeredHtml = useWordsHtml
    ? buildStaggeredWords(text, delay, staggerMs)
    : "";

  /**
   * Wrap each word of `src` (which may contain inline elements such as <a>,
   * <br/> or <span class>) in an animated `.anim-title__word` span, leaving the
   * markup itself intact, and return the resulting HTML string.
   *
   * It walks only text nodes, so inline tags survive the split:
   *   <a href="…">dues paraules</a>
   *   → <a href="…"><span>dues</span> <span>paraules</span></a>
   * — the link still works and each word still staggers in independently.
   *
   * Browser-only (the project is client-rendered); parsing happens inside an
   * inert <template>, so no scripts run and no resources load.
   */
  function buildStaggeredWords(src, delayMs, stepMs) {
    if (typeof document === "undefined" || !src) return src;
    const tpl = document.createElement("template");
    tpl.innerHTML = src;

    const walker = document.createTreeWalker(tpl.content, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);

    let i = 0;
    for (const node of textNodes) {
      if (!node.textContent.trim()) continue; // pure-whitespace node — leave as-is
      const frag = document.createDocumentFragment();
      // Split on whitespace but KEEP the separators, so spacing is preserved.
      for (const part of node.textContent.split(/(\s+)/)) {
        if (part === "") continue;
        if (/^\s+$/.test(part)) {
          frag.appendChild(document.createTextNode(part));
        } else {
          const span = document.createElement("span");
          span.className = "anim-title__word";
          span.style.transitionDelay = `${delayMs + i * stepMs}ms`;
          span.textContent = part; // textContent escapes the word — no injection
          frag.appendChild(span);
          i++;
        }
      }
      node.replaceWith(frag);
    }
    return tpl.innerHTML;
  }

  onMount(() => {
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          visible = true;
          io.disconnect();
        }
      },
      {
        threshold,
        // Small negative bottom margin: avoids firing for barely-entering elements
        // while still firing well before the element exits upward.
        rootMargin: "0px 0px -10px 0px",
      },
    );
    if (el) io.observe(el);
    return () => io.disconnect();
  });
</script>

<svelte:element
  this={tag}
  bind:this={el}
  class="anim-title anim-title--{variant} {className}"
  class:is-visible={visible}
  style="--dur:{duration}ms; --ease:cubic-bezier(0.16,1,0.3,1); --delay:{delay}ms"
  aria-label={useWordsPlain ? text : undefined}
>
  {#if useWordsPlain}
    <!--
      Each word is a separately-animated inline-block span.
      The parent element (h2/h3/…) has opacity:1 and correct block height —
      only the word spans themselves are initially invisible.
      aria-label on the parent ensures screen readers read the whole text.
    -->
    {#each words as word, i}
      <span
        class="anim-title__word"
        style="transition-delay:{delay + i * staggerMs}ms"
        aria-hidden="true">{word}</span
      >{" "}
    {/each}
  {:else if useWordsHtml}
    <!--
      Same word-stagger, but `text` carried inline markup (<a>, <br/>,
      <span class>…). buildStaggeredWords() wrapped each word in an
      `.anim-title__word` span while preserving the tags, so links and styled
      spans stay intact AND animate. No aria-label here: the real content
      (including any links) is read as-is.
    -->
    {@html staggeredHtml}
  {:else if html}
    {@html html}
  {:else}
    <!--
      Slot fallback: allows using AnimTitle like a regular element:
        <AnimTitle tag="h2">Title text here</AnimTitle>
      Content passed this way gets the block animation (slide-up/fade/blur)
      but NOT word-by-word stagger (use the `text` prop for that).
    -->
    <slot>{text}</slot>
  {/if}
</svelte:element>

<style>
  /* ── Base: block variants animate the whole element ── */

  /* slide-up */
  .anim-title--slide-up {
    display: block;
    opacity: 0;
    transform: translateY(20px);
    transition:
      opacity var(--dur, 560ms) var(--ease, ease) var(--delay, 0ms),
      transform var(--dur, 560ms) var(--ease, ease) var(--delay, 0ms);
  }
  .anim-title--slide-up.is-visible {
    opacity: 1;
    transform: translateY(0);
  }

  /* fade */
  .anim-title--fade {
    display: block;
    opacity: 0;
    transition: opacity var(--dur, 560ms) ease var(--delay, 0ms);
  }
  .anim-title--fade.is-visible {
    opacity: 1;
  }

  /* blur-in */
  .anim-title--blur {
    display: block;
    opacity: 0;
    filter: blur(10px);
    transition:
      opacity var(--dur, 560ms) ease var(--delay, 0ms),
      filter var(--dur, 560ms) ease var(--delay, 0ms);
  }
  .anim-title--blur.is-visible {
    opacity: 1;
    filter: blur(0);
  }

  /* ── Stagger: word spans animate, parent element stays at opacity:1 ──
     The parent (h2/h3/…) holds its full block height at all times.
     Only the individual word spans start invisible.              */

  /* :global() on the word so these rules also reach the spans injected via
     {@html} on the markup path (Svelte scoping doesn't tag {@html} content).
     The parent (.anim-title*) stays scoped, so this can't leak elsewhere.
     --dur / --ease are inherited from the inline style on the parent;
     transition-delay is set inline per word. */
  .anim-title :global(.anim-title__word) {
    display: inline-block;
    /* Hidden state */
    opacity: 0;
    transform: translateY(0.3em);
    transition-property: opacity, transform;
    transition-duration: var(--dur, 560ms);
    transition-timing-function: var(--ease, cubic-bezier(0.16, 1, 0.3, 1));
    /* transition-delay set via inline style per word */
  }

  .anim-title--stagger.is-visible :global(.anim-title__word) {
    opacity: 1;
    transform: translateY(0);
  }

  /* ── Reduced motion: collapse to simple fade ── */
  @media (prefers-reduced-motion: reduce) {
    .anim-title--slide-up,
    .anim-title--blur {
      transition: opacity var(--dur, 560ms) ease var(--delay, 0ms) !important;
      transform: none !important;
      filter: none !important;
    }
    .anim-title :global(.anim-title__word) {
      transition: opacity var(--dur, 560ms) ease !important;
      transform: none !important;
    }
  }
</style>
