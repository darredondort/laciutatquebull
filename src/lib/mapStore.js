// src/lib/mapStore.js — shared map state
import { writable } from 'svelte/store';

export const mapInstance  = writable(null);
export const mapReady     = writable(false);
export const mapVisible   = writable(false);
export const mapViewport  = writable({
  center:  [2.1734, 41.3851],
  zoom:    12,
  pitch:   0,
  bearing: 0
});

// Layer visibility overrides keyed by layer id
export const layerOpacities = writable({});

// Which thematic layer should show a hover tooltip on the current step —
// 'ivac' | 'density' | 'renda' | 'pais', or null when tooltips are off. Set by
// LayoutD.flyToAnnotation from the step's `tooltipsEnabled` flag; the hover
// handler in +page.svelte reads it to query the right layer + format the value.
export const tooltipLayer = writable(null);

// Whether the tooltip should include the section id, from the step's `showIds`
// flag. Kept separate because IVAC has no per-section id (so its steps set
// showIds:false), while density/renda/país do. Set alongside tooltipLayer.
export const tooltipShowIds = writable(false);

// ── Map-backdrop visibility claims ───────────────────────────────────────────
// The fixed map backdrop should only be visible while a *map-driven* section is
// actually on screen — otherwise the heavy canvas shows through during load and
// between map sections. Sections opt in with the `revealMapWhileVisible` action
// below; the backdrop is shown iff at least one claim is currently active.
// Reference counting keeps overlapping/adjacent map sections correct (no flicker
// when one map section scrolls out as the next scrolls in).
let _mapClaims = 0;
function _syncMapVisible() {
  mapVisible.set(_mapClaims > 0);
}

/**
 * Svelte action — keep the shared map backdrop visible while `node` is in the
 * viewport. Put it on a map-driven section's root element:
 *     <section use:revealMapWhileVisible> … </section>
 * Pass `{ enabled: false }` to opt out dynamically.
 *
 * @param {HTMLElement} node
 * @param {{enabled?:boolean, rootMargin?:string, threshold?:number}} [opts]
 */
export function revealMapWhileVisible(node, opts = {}) {
  let { enabled = true, rootMargin = '0px', threshold = 0 } = opts;
  let claimed = false;
  let io = null;

  const setClaim = (on) => {
    if (on === claimed) return;
    claimed = on;
    _mapClaims = Math.max(0, _mapClaims + (on ? 1 : -1));
    _syncMapVisible();
  };
  const start = () => {
    if (io || !enabled) return;
    io = new IntersectionObserver(([e]) => setClaim(e.isIntersecting), { rootMargin, threshold });
    io.observe(node);
  };
  const stop = () => {
    if (io) { io.disconnect(); io = null; }
    setClaim(false); // release this section's claim
  };

  start();

  return {
    update(next = {}) {
      enabled = next.enabled !== false;
      if (enabled) start();
      else stop();
    },
    destroy() { stop(); },
  };
}
