<!-- SummerTempChart.svelte — revised
  Step 0-1: D5_TM_HIST july line (full history → zoom 1970); 28°C reference line
  Step 2:   Daily TX (Obs. Fabra), every day 2020 → today, at full resolution; 40°C reference line
  Step 3:   Daily TX crossfades to D5-TN; X4/X8 lift up from chart bottom
  Step 4-5: X4 highlighted, others dimmed; 20°C / 25°C reference lines
-->
<script>
  import { onMount, onDestroy } from "svelte";
  import { tweened } from "svelte/motion";
  import { cubicInOut, cubicOut } from "svelte/easing";
  import { scaleLinear, scaleTime } from "d3-scale";
  import { line as d3line, curveCatmullRom, curveLinear } from "d3-shape";
  import { timeFormat } from "d3-time-format";

  export let step = 0;

  const C_D5 = "#D7A50E"; // gold   — Obs. Fabra · MEAN line, every step
  const C_TX = "rgb(232, 50, 64)"; // red    — July MAX temperature (step 2, "hottest")
  const C_X4 = "rgb(238, 94, 33)"; // orange — El Raval (highlighted night station)
  const C_X8 = "rgb(63, 93, 176)"; // blue   — Zona Universitària (comparison)
  const C_MUTED = "var(--text-muted, #8a7a60)";
  const C_GRID = "rgba(0,0,0,0.06)";
  const C_HOT = "rgba(0,0,0,0.55)"; // dark dashed threshold lines (20°/25°)

  // ── Padding ────────────────────────────────────────────────────
  // The chart is an SVG whose viewBox tracks the container (W/H are bound to
  // clientWidth/clientHeight), so viewBox units ARE css pixels and everything
  // below can be reasoned about in real screen space.
  //
  // `narrow` is the chart's own breakpoint. An SVG cannot be restyled by a CSS
  // media query the way a DOM layout can — tick counts, legend anchors and the
  // footer box are all *coordinates*, so they have to be computed in JS. Every
  // narrow value below is an override; the wide branch is the desktop layout
  // exactly as it was.
  const NARROW_AT = 560;
  $: narrow = W > 0 && W < NARROW_AT;

  // Measured heights of the HTML overlays, so the narrow layout can reserve
  // exactly the room they need instead of guessing.
  let titleH = 0;
  let annH = 0;
  // Footer box, and the bottom band that has to contain it.
  //
  // Sized for the WORST case rather than measured per step: `bind:clientHeight`
  // does not react inside a <foreignObject> (verified — the box stayed at its
  // initial value while the content grew to 166px), so an adaptive box would
  // silently clip again. The notes run 59–293 chars; the longest needs 166px
  // once stacked, so 178 clears it with margin.
  //   footer y = H − PAD.bottom + 78  ⇒  bottom edge lands 4px above the chart.
  const FOOT_H_NARROW = 178;

  // Wide follows the SAME rule, for the same reason. `.sc__note` is a fixed
  // 540px column at 15px/1.25, so it wraps at 18.75px per line, and the longest
  // note runs to five lines (93.8px). Because the footer uses
  // `align-items: flex-end`, any overflow travels UPWARD and clips the first
  // line, so the box has to clear the worst case outright.
  //
  // 116 allows six lines (112.5px) with a little margin. Budget when editing a
  // note: 18.75px per line at 540px wide, roughly 68 characters. Exceeding six
  // lines means raising this number and nothing else; PAD.bottom and the
  // foreignObject `y` are both derived from it below.
  const FOOT_H_WIDE = 116;
  $: footBoxH = narrow ? FOOT_H_NARROW : FOOT_H_WIDE;

  // bottom carries the x labels + legend + footer, which stack on a phone.
  //
  // narrow `top` is DERIVED: title + annotation + gaps. On desktop the
  // annotation floats over the plot on purpose (there is width to spare beside
  // the curve), but on a phone it spans most of the width, so the tallest
  // values — which are the point of these steps — were running underneath its
  // translucent panel. Reserving its height pushes the plot below it instead.
  $: PAD = narrow
    ? {
        top: Math.round(titleH + annH + 26),
        right: 44,
        bottom: 82 + footBoxH,
        left: 44,
      }
    : // `bottom` is derived from the footer box on this branch too, so growing
      // FOOT_H_WIDE moves the plot up instead of eating the 34px band that
      // carries the x-axis labels between the plot floor and the footer.
      // 34 + 86 reproduces the previous flat 120 exactly.
      { top: 80, right: 36, bottom: 34 + footBoxH, left: 56 };

  // Annotation anchor: tucked under the title on narrow, over the plot on wide.
  $: annTop = narrow ? Math.round(titleH + 10) : PAD.top;
  $: annLeft = narrow ? PAD.left : PAD.left + 32;

  // Breathing room for the clip mask, in px. Several series END exactly ON a
  // plot edge by design — steps 0-1 finish on the last July of the record,
  // step 2 on the 31 July cutoff — so a stroke centred there would lose half
  // its width plus its round cap to the mask. Widening the mask keeps those
  // end points whole WITHOUT moving any data: the scales are untouched.
  const CLIP_PAD = 10;

  // ── Container dimensions ───────────────────────────────────────
  let W = 900;
  let H = 420;

  // ── Raw data arrays ────────────────────────────────────────────
  let D5_HIST_JULY = [];
  // Daily MAXIMUM (TX) at the Fabra observatory, every day 2020 -> today.
  // Drawn at full daily resolution: aggregating to one point per year flattens
  // the curve until both the seasonal swing and the individual heatwaves
  // disappear, and those are what step 2 is about.
  let D5_TX_D = [];
  // Nightly (TN) series — one point PER DAY, not per month. Steps 3-5 show
  // 2025, step 6 shows 2026 (partial: the narrative closes on 31 July 2026).
  let D5_TN_25 = [],
    X4_TN_25 = [],
    X8_TN_25 = [];
  let D5_TN_26 = [],
    X4_TN_26 = [],
    X8_TN_26 = [];
  let meta = null; // provenance block written by buildTempData.ipynb
  let dataReady = false;

  // Which year's night series the current step plots.
  $: tnD5 = step >= 6 ? D5_TN_26 : D5_TN_25;
  $: tnX4 = step >= 6 ? X4_TN_26 : X4_TN_25;
  $: tnX8 = step >= 6 ? X8_TN_26 : X8_TN_25;

  // ── Domain tweens ──────────────────────────────────────────────
  const xLo = tweened(0, { duration: 900, easing: cubicInOut });
  const xHi = tweened(0, { duration: 900, easing: cubicInOut });
  const yLo = tweened(0, { duration: 700, easing: cubicOut });
  const yHi = tweened(40, { duration: 700, easing: cubicOut });

  // ── Opacity tweens ─────────────────────────────────────────────
  const opHist = tweened(1, { duration: 500, easing: cubicOut });
  const opTX = tweened(0, { duration: 500, easing: cubicOut });
  const opD5tn = tweened(0, { duration: 550, easing: cubicOut });
  const opX4tn = tweened(0, { duration: 600, easing: cubicOut });
  const opX8tn = tweened(0, { duration: 600, easing: cubicOut });
  const opHot = tweened(0, { duration: 500, easing: cubicOut });
  // Separate from opHot: this drives the single per-step reference mark set by
  // a step's `warm` field (28 °C on the July-mean scenes 0-1, 40 °C on the
  // daily-maximum scene 2), whereas opHot drives the fixed 20/25 °C night
  // thresholds of scenes 4-6. `warmRef` holds { at, label } for the mark.
  const opWarm = tweened(0, { duration: 500, easing: cubicOut });
  let warmRef = null;

  // ── Line-width tweens ──────────────────────────────────────────
  const wD5tn = tweened(2.2, { duration: 400 });
  const wX4tn = tweened(2.2, { duration: 400 });
  const wX8tn = tweened(2.2, { duration: 400 });

  // ── Lift tweens for X4/X8 (0 = chart bottom, 1 = true position) ─
  const liftX4 = tweened(0, { duration: 750, easing: cubicOut });
  const liftX8 = tweened(0, { duration: 750, easing: cubicOut });

  // ── Timer management ──────────────────────────────────────────
  let timers = [];
  function clearTimers() {
    timers.forEach(clearTimeout);
    timers = [];
  }

  // ── Step domain config ─────────────────────────────────────────
  // The night steps (3-6) share one y domain so the 20 °C / 25 °C threshold
  // lines sit at the SAME screen height throughout — that is what makes the
  // 2025 → 2026 comparison in the last step honest. The floor is below zero
  // because 2026 recorded a -1.9 °C night at the Fabra observatory.
  const Y_NIGHTS = [-4, 32];

  const STEPS = [
    // Steps 0-1 — the July mean series. Both domains end on the LAST July on
    // record (2026-07-15, added by hand to D5_TM_HIST) and start on a July-15
    // anchor too, so the first and last points sit exactly on the plot edges.
    // `warm` raises the 28 °C reference line that the 2026 peak crosses.
    {
      x: [new Date(1780, 6, 15), new Date(2026, 6, 15)],
      y: [17, 30],
      hot: 0,
      warm: { at: 28, label: "28°C" },
    },
    {
      x: [new Date(1970, 6, 15), new Date(2026, 6, 15)],
      y: [19, 30],
      hot: 0,
      warm: { at: 28, label: "28°C" },
    },
    // Step 2 — every daily maximum from the Fabra observatory. The x domain is
    // the DATA's own span (first record 2020-01-01 → last 2026-07-31, the
    // narrative's cutoff) so the curve fills the plot exactly and the year
    // ticks line up with it; the y floor drops to 0 because daily maxima span
    // the whole year (winter lows near 3 °C), not just July peaks.
    // The 40 °C mark makes the 8 July 2026 record (40,7 °C) explicit.
    {
      x: [new Date(2020, 0, 1), new Date(2026, 6, 31)],
      y: [0, 42],
      hot: 0,
      warm: { at: 40, label: "40°C" },
    },
    { x: [new Date(2025, 0, 1), new Date(2025, 11, 31)], y: Y_NIGHTS, hot: 0 },
    { x: [new Date(2025, 0, 1), new Date(2025, 11, 31)], y: Y_NIGHTS, hot: 1 },
    { x: [new Date(2025, 0, 1), new Date(2025, 11, 31)], y: Y_NIGHTS, hot: 1 },
    // Step 6 — every night of 2026 so far, same framing as step 5 shifted a
    // year right: full-year x domain, so the empty autumn half of the axis
    // itself says "the year is not over yet".
    { x: [new Date(2026, 0, 1), new Date(2026, 11, 31)], y: Y_NIGHTS, hot: 1 },
  ];

  function applyStep(s) {
    if (!dataReady) return;
    clearTimers();

    const cfg = STEPS[s] ?? STEPS[0];
    xLo.set(cfg.x[0].getTime());
    xHi.set(cfg.x[1].getTime());
    yLo.set(cfg.y[0]);
    yHi.set(cfg.y[1]);
    opHot.set(cfg.hot);
    // The reference mark keeps its LAST value while fading out, so leaving a
    // step animates the line away at the height it was drawn at instead of
    // snapping to a new one mid-fade.
    if (cfg.warm) warmRef = cfg.warm;
    opWarm.set(cfg.warm ? 1 : 0);

    if (s === 0) {
      // Full history, single D5 line
      opHist.set(1);
      opTX.set(0);
      opD5tn.set(0);
      opX4tn.set(0);
      opX8tn.set(0);
      liftX4.set(0, { duration: 0 });
      liftX8.set(0, { duration: 0 });
      wD5tn.set(2.2);
      wX4tn.set(2.2);
      wX8tn.set(2.2);
    } else if (s === 1) {
      // Zoom 1970-2025, still single D5 line
      opHist.set(1);
      opTX.set(0);
      opD5tn.set(0);
      opX4tn.set(0);
      opX8tn.set(0);
      liftX4.set(0, { duration: 0 });
      liftX8.set(0, { duration: 0 });
      wD5tn.set(2.2);
      wX4tn.set(2.2);
      wX8tn.set(2.2);
    } else if (s === 2) {
      // Historical means fade out; the daily-maximum record fades in.
      opHist.set(0);
      opTX.set(1);
      opD5tn.set(0);
      opX4tn.set(0);
      opX8tn.set(0);
      liftX4.set(0, { duration: 0 });
      liftX8.set(0, { duration: 0 });
      wD5tn.set(2.2);
      wX4tn.set(2.2);
      wX8tn.set(2.2);
    } else if (s === 3) {
      // Daily TX holds while the domain zooms to 2025, then crossfades to the
      // night series; X4/X8 lift up from the chart bottom with a stagger.
      opHist.set(0);
      opTX.set(1);
      opD5tn.set(0);
      opX4tn.set(0);
      opX8tn.set(0);
      liftX4.set(0, { duration: 0 });
      liftX8.set(0, { duration: 0 });
      wD5tn.set(1.6);
      wX4tn.set(1.6);
      wX8tn.set(1.6);

      // ① daily TX → D5_TN crossfade
      timers.push(
        setTimeout(() => {
          opTX.set(0);
          opD5tn.set(1);
        }, 500),
      );

      // ② X4 lifts in from chart bottom
      timers.push(
        setTimeout(() => {
          liftX4.set(0, { duration: 0 });
          opX4tn.set(1);
          liftX4.set(1);
        }, 900),
      );

      // ③ X8 lifts in slightly later
      timers.push(
        setTimeout(() => {
          liftX8.set(0, { duration: 0 });
          opX8tn.set(1);
          liftX8.set(1);
        }, 1150),
      );
    }
    // Steps 4, 5 and 6 share one visual state: El Raval highlighted, the two
    // comparison stations dimmed. Only the data year and the thresholds differ,
    // and those come from STEPS / the tnX4… selection.
    else if (s >= 4) {
      opHist.set(0);
      opTX.set(0);
      opD5tn.set(0.22);
      opX4tn.set(1);
      opX8tn.set(0.22);
      liftX4.set(1, { duration: 0 });
      liftX8.set(1, { duration: 0 });
      wD5tn.set(1.3);
      wX4tn.set(2.2);
      wX8tn.set(1.3);
    }
  }

  $: if (dataReady) applyStep(step);

  // ── Helpers ────────────────────────────────────────────────────
  function pd(str) {
    const [y, m, d] = str.split("-").map(Number);
    return new Date(y, m - 1, d ?? 15);
  }

  // ── Load data ──────────────────────────────────────────────────
  onMount(async () => {
    try {
      // temp_chart.json, NOT temp_data.json — the latter is the full hand-
      // maintained master (see notebooks/buildTempData.ipynb §8). This is the
      // trimmed artifact holding only the five series read below, already
      // filtered to the rows this component keeps.
      const res = await fetch("./temp_chart.json");
      const json = await res.json();

      // Steps 0-1: historical july TM (one point per year)
      D5_HIST_JULY = json.D5_TM_HIST.filter(
        (r) => r.d.slice(5, 7) === "07",
      ).map((r) => ({ date: pd(r.d), value: r.v }));

      meta = json._meta ?? null;

      // Step 2: every daily maximum on record, unaggregated.
      D5_TX_D = json.D5_TX.map((r) => ({ date: pd(r.d), value: r.v }));

      // Steps 3-6: EVERY night of the year, one point per day. Monthly maxima
      // would give 12 points per station and smooth away the individual
      // tropical and torrid nights these steps are about.
      const daily = (rows, year) =>
        rows
          .filter((r) => r.d.startsWith(year))
          .map((r) => ({ date: pd(r.d), value: r.v }));

      D5_TN_25 = daily(json.D5_TN, "2025");
      X4_TN_25 = daily(json.X4_TN, "2025");
      X8_TN_25 = daily(json.X8_TN, "2025");

      D5_TN_26 = daily(json.D5_TN, "2026");
      X4_TN_26 = daily(json.X4_TN, "2026");
      X8_TN_26 = daily(json.X8_TN, "2026");

      // Initial domains
      const s0 = STEPS[0];
      xLo.set(s0.x[0].getTime(), { duration: 0 });
      xHi.set(s0.x[1].getTime(), { duration: 0 });
      yLo.set(s0.y[0], { duration: 0 });
      yHi.set(s0.y[1], { duration: 0 });

      dataReady = true;
    } catch (e) {
      console.error("SummerTempChart: failed to load temp_chart.json", e);
    }
  });

  onDestroy(() => clearTimers());

  // ── D3 scales ──────────────────────────────────────────────────
  $: xScale = scaleTime()
    .domain([new Date($xLo), new Date($xHi)])
    .range([PAD.left, W - PAD.right]);

  $: yScale = scaleLinear()
    .domain([$yLo, $yHi])
    .range([H - PAD.bottom, PAD.top])
    .nice();

  // ── Base line generator ────────────────────────────────────────
  $: lineGen = d3line()
    .x((d) => xScale(d.date))
    .y((d) => yScale(d.value))
    .defined((d) => d.value != null && !isNaN(d.value))
    .curve(curveCatmullRom.alpha(0.5));

  // ── Clip helper (generous buffer so edges don't snap during tween) ─
  function clip(arr) {
    const lo = new Date($xLo - 864e7); // ~100 day buffer
    const hi = new Date($xHi + 864e7);
    return arr.filter((d) => d.date >= lo && d.date <= hi);
  }

  // ── Hist and D5-TN paths ──────────────────────────────────────
  // The night series is DAILY (365 points/yr). Catmull-Rom smoothing would
  // round off — and overshoot — the single hot nights the story is about, so
  // these use a straight interpolation and report every spike as measured.
  $: dailyLineGen = d3line()
    .x((d) => xScale(d.date))
    .y((d) => yScale(d.value))
    .defined((d) => d.value != null && !isNaN(d.value))
    .curve(curveLinear);

  $: pathHistJuly = dataReady ? (lineGen(clip(D5_HIST_JULY)) ?? "") : "";
  $: pathD5tn = dataReady ? (dailyLineGen(clip(tnD5)) ?? "") : "";
  // Step 2's daily maxima use the same straight interpolation: with ~2,400
  // points a smoothed curve would overshoot and blunt the heatwave spikes.
  $: pathTX = dataReady ? (dailyLineGen(clip(D5_TX_D)) ?? "") : "";

  // ── Lifted paths for X4 / X8 ──────────────────────────────────
  // y starts at chart bottom (liftT=0) and rises to true position (liftT=1)
  $: pathX4tn = (() => {
    if (!dataReady || !tnX4.length) return "";
    const bottom = H - PAD.bottom;
    const lt = $liftX4;
    const gen = d3line()
      .x((d) => xScale(d.date))
      .y((d) => bottom + lt * (yScale(d.value) - bottom))
      .defined((d) => d.value != null && !isNaN(d.value))
      .curve(curveLinear);
    return gen(clip(tnX4)) ?? "";
  })();

  $: pathX8tn = (() => {
    if (!dataReady || !tnX8.length) return "";
    const bottom = H - PAD.bottom;
    const lt = $liftX8;
    const gen = d3line()
      .x((d) => xScale(d.date))
      .y((d) => bottom + lt * (yScale(d.value) - bottom))
      .defined((d) => d.value != null && !isNaN(d.value))
      .curve(curveLinear);
    return gen(clip(tnX8)) ?? "";
  })();

  // ── Axis ticks ─────────────────────────────────────────────────
  // Tick density. At 390px the wide counts put 12 year labels in a 263px plot —
  // every one of the 11 adjacent pairs overlapped. d3 treats the count as a
  // hint and snaps to round intervals, so the narrow numbers land on 50-year
  // steps (1800, 1850, …) and every-other-month (Jan, Mar, May, …).
  $: xTicks = xScale.ticks(
    narrow
      ? step <= 1
        ? 5
        : step === 2
          ? 4
          : 6
      : step <= 1
        ? 12
        : step === 2
          ? 6
          : 16,
  );
  $: yTicks = yScale.ticks(6);
  $: xFmt = step >= 3 ? timeFormat("%b") : timeFormat("%Y");

  // ── Reference lines ────────────────────────────────────────────
  $: y20 = yScale(20);
  $: y25 = yScale(25);
  // Per-step reference mark (28 °C on scenes 0-1, 40 °C on scene 2).
  $: yWarm = warmRef ? yScale(warmRef.at) : 0;

  // ── Legend ─────────────────────────────────────────────────────
  $: showLegend = step >= 3;
  // `short` is used below NARROW_AT: the full labels need ~120px each, so three
  // of them cannot fit a phone's plot width on one row.
  const LEGEND = [
    { label: "Obs. Fabra (D5)", short: "Fabra", color: C_D5 },
    { label: "El Raval (X4)", short: "Raval", color: C_X4 },
    { label: "Zona Univ. (X8)", short: "Z. Univ.", color: C_X8 },
  ];

  // Legend placement. The wide anchor is a hardcoded offset that lands 161px
  // PAST the right edge of a 355px viewBox — which is why the legend was never
  // visible on a phone. On narrow it moves into the bottom band, under the x
  // labels, where there is now room reserved for it in PAD.bottom.
  $: legendX = narrow ? PAD.left : PAD.right + 480;
  $: legendY = narrow ? H - PAD.bottom + 44 : PAD.top + 32;
  $: legendStep = narrow ? 88 : 175; // 3 × 88 = 264 ≤ plot width
  $: legendFont = narrow ? 11 : 13;
  $: legendRule = narrow ? 16 : 24; // length of the colour swatch line

  // ── Source attribution ─────────────────────────────────────────
  // Both datasets are Open Data BCN publications of the Servei Meteorològic de
  // Catalunya (MeteoCat). Building the citation from one helper per dataset
  // means the provenance can't drift between steps: only the description of the
  // slice changes. The series themselves are assembled by
  // `notebooks/buildTempData.ipynb`, which stamps `_meta` into temp_chart.json.
  const URL_HIST =
    "https://opendata-ajuntament.barcelona.cat/data/es/dataset/temperatures-hist-bcn";
  const URL_STATIONS =
    "https://opendata-ajuntament.barcelona.cat/data/es/dataset/mesures-estacions-meteorologiques";
  const CITE = "Servei Meteorològic de Catalunya · Open Data BCN";

  const SRC_HIST = (what) =>
    `${what} (<a href='${URL_HIST}' target='_blank' rel='noopener noreferrer'>${CITE}</a>)`;
  const SRC_STATIONS = (what) =>
    `${what} (<a href='${URL_STATIONS}' target='_blank' rel='noopener noreferrer'>${CITE}</a>)`;

  // ── Text content per step ──────────────────────────────────────
  const TEXTS = [
    {
      title: "1780-2026: Temperatures mitjanes",
      annotation:
        "Així ha evolucionat la <strong>temperatura mitjana del mes de juliol</strong> a Barcelona des del 1780:",
      note: "L'Observatori Fabra registra la temperatura diària a Barcelona des de fa gairebé 250 anys.",
      source: SRC_HIST(
        "Temperatura mitjana de Barcelona al mes de juliol, 1780–2026",
      ),
    },
    {
      title: "1970-2026: Temperatures mitjanes",
      annotation:
        "En els darrers 50 anys l'augment de la temperatura és notable. El mes de juliol de <strong>2026 ha sigut el més càlid registrat</strong> a l'Observatori Fabra.",
      note: "A l'Observatori Fabra de Barcelona, amb dades des del 1914, el juliol de 2026 ha estat el més càlid de tota la seva història: amb una temperatura mitjana de 28,3 °C, ha superat en 4,2 graus el valor habitual per a aquest mes i ha deixat enrere l'anterior rècord, del 2022 (<a hef='https://static-m.meteo.cat/wordpressweb/wp-content/uploads/2026/08/01082854/ABCM_2026_07.pdf' target='_blank'>Avanç del Butlletí Climàtic de juliol del 2026 de Meteocat</a>).",
      source: SRC_HIST(
        "Temperatura mitjana de Barcelona al mes de juliol, 1970–2026",
      ),
    },
    {
      title: "2020-2026: Temperatures màximes",
      annotation:
        "Al juliol del 2026, Barcelona va viure la <strong>temperatura més alta mai registrada, arribant als 40,9 °C</strong>.",
      note: "El rècord anterior (39,5 °C) es va registrar el 30 de juliol del 2024.",
      source: SRC_STATIONS(
        "Temperatura màxima diària a l'Observatori Fabra, cada dia de l'1 de gener del 2020 al 31 de juliol del 2026",
      ),
    },
    {
      title: "2025: Temperatures mínimes per estació (nits)",
      annotation:
        "El 2025, l'últim estiu amb dades completes, la calor va ser insuportable especialment durant les nits.",
      note: "<strong>3 estacions oficials</strong> mantenen el registre diari: Observatori Fabra, Zona Universitària i el Raval.",
      source: SRC_STATIONS(
        "Temperatura mínima diària (nit) per estació del 2025",
      ),
    },
    {
      title: "Hi ha qui viu les nits de manera més asfixiant",
      annotation:
        "<strong>Particularment al Raval</strong>, que va registrar les temperatures més altes del 2025, <strong>amb 74 nits tropicals</strong>.",
      note: "Una <strong>nit tropical</strong> és una nit amb temperatura mínima entre 20 i 24,9 ºC. (<a href='https://www.termcat.cat/oc/diccionaris-en-linia/187/fitxa/NDY3NTA0OQ%3D%3D' target='_blank' rel='noopener noreferrer'>Centre de terminologia de Catalunya</a>)",
      source: SRC_STATIONS(
        "Temperatura mínima diària (nit) per estació del 2025",
      ),
    },
    {
      title: "2025: Temperatures mínimes al Raval (nits)",
      annotation:
        "i <strong>36 nits tòrrides</strong>.",
      note: "Una <strong>nit tòrrida</strong> és una nit amb temperatura mínima entre 25 i 29,9 ºC. (<a href='https://www.termcat.cat/oc/diccionaris-en-linia/187/fitxa/NDY3NTA0OQ%3D%3D' target='_blank' rel='noopener noreferrer'>Centre de terminologia de Catalunya</a>)",
      source: SRC_STATIONS(
        "Temperatura mínima diària (nit) per estació del 2025",
      ),
    },
    {
      title: "2026: Temperatures mínimes al Raval (nits)",
      annotation:
        "El 2026 encara no ha acabat, però amb dades fins el 31 de juliol, s'han registrat <strong>32 nits tòrrides al Raval i 29 nits tropicals</strong>.",
      note: "Concretament en aquest mes de juliol de 2026 s'han registrat <strong>23 nits tòrrides, el màxim en un mes de juliol</strong> des que hi ha dades.",
      source: SRC_STATIONS(
        "Temperatura mínima diària (nit) per estació, fins al 31 de juliol del 2026",
      ),
    },
  ];

  $: txt = TEXTS[step] ?? TEXTS[0];
</script>

<div class="sc" bind:clientWidth={W} bind:clientHeight={H}>
  {#if !dataReady}
    <div class="sc__loading">Carregant dades…</div>
  {:else}
    <!-- Chart title -->
    <p class="sc__title" bind:clientHeight={titleH}>{txt.title}</p>

    <!-- Main annotation (aligned to chart left edge, just above data area).
         Rendered with {@html}, like `note` and `source`, so the TEXTS strings
         can carry inline markup (<strong>, <em>, <span class='accent'>, <a>). -->

    <p
      class="sc__annotation"
      bind:clientHeight={annH}
      style:top="{annTop}px"
      style:left="{annLeft}px"
    >
      {@html txt.annotation}
    </p>

    <svg
      width={W}
      height={H}
      viewBox="0 0 {W} {H}"
      role="img"
      aria-label={txt.title}
    >
      <defs>
        <clipPath id="sc-clip">
          <rect
            x={PAD.left - CLIP_PAD}
            y={PAD.top - CLIP_PAD}
            width={W - PAD.left - PAD.right + CLIP_PAD * 2}
            height={H - PAD.top - PAD.bottom + CLIP_PAD * 2}
          />
        </clipPath>
        <linearGradient id="sc-grad-d5" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color={C_D5} stop-opacity="0.15" />
          <stop offset="100%" stop-color={C_D5} stop-opacity="0.01" />
        </linearGradient>
        <linearGradient id="sc-grad-x4" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color={C_X4} stop-opacity="0.15" />
          <stop offset="100%" stop-color={C_X4} stop-opacity="0.01" />
        </linearGradient>
      </defs>

      <!-- ── Y gridlines + labels ── -->
      {#each yTicks as tick}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={yScale(tick)}
          y2={yScale(tick)}
          stroke={C_GRID}
          stroke-width="1"
          stroke-dasharray="4 3"
        />
        <text
          x={PAD.left - 8}
          y={yScale(tick)}
          text-anchor="end"
          dominant-baseline="middle"
          fill={C_MUTED}
          font-size="13"
          font-family="var(--font-body)">{tick}°C</text
        >
      {/each}

      <!-- ── X axis baseline ── -->
      <line
        x1={PAD.left}
        x2={W - PAD.right}
        y1={H - PAD.bottom}
        y2={H - PAD.bottom}
        // stroke="rgba(0,0,0,0.1)" stroke-width="1"
        stroke="rgba(0,0,0,0.75)"
        stroke-width="1"
      />

      <!-- ── X axis tick labels ── -->
      {#each xTicks as tick}
        <text
          x={xScale(tick)}
          y={H - PAD.bottom + 20}
          text-anchor="middle"
          fill={C_MUTED}
          font-size="13"
          font-family="var(--font-body)">{xFmt(tick)}</text
        >
      {/each}

      <!-- ── Per-step reference mark ──
           Same scaffolding and styling as the 25 °C night threshold below:
           dashed C_HOT rule across the plot, label hung just past the right
           edge. Its height and caption come from the step's `warm` field:
             scenes 0-1  28 °C — the July 2026 mean (28,1 °C) is the first on
                                 record to cross it
             scene 2     40 °C — the 8 July 2026 maximum (40,7 °C) is the first
                                 reading in the series above it -->
      {#if $opWarm > 0.01 && warmRef}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={yWarm}
          y2={yWarm}
          stroke={C_HOT}
          stroke-width="1.5"
          stroke-dasharray="6 4"
          opacity={$opWarm * 0.8}
        />
        <text
          x={W - PAD.right + 6}
          y={yWarm}
          dominant-baseline="middle"
          fill={C_HOT}
          font-size="13"
          font-family="var(--font-body)"
          opacity={$opWarm * 0.8}>{warmRef.label}</text
        >
      {/if}

      <!-- ── Hot reference lines ── -->
      {#if $opHot > 0.01}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={y20}
          y2={y20}
          stroke={C_HOT}
          stroke-width="1.5"
          stroke-dasharray="6 4"
          opacity={$opHot * 0.65}
        />
        <text
          x={W - PAD.right + 6}
          y={y20}
          dominant-baseline="middle"
          fill={C_HOT}
          font-size="12"
          font-family="var(--font-body)"
          opacity={$opHot * 0.65}>20°C</text
        >

        {#if step >= 5}
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={y25}
            y2={y25}
            stroke={C_HOT}
            stroke-width="1.5"
            stroke-dasharray="6 4"
            opacity={$opHot * 0.8}
          />
          <text
            x={W - PAD.right + 6}
            y={y25}
            dominant-baseline="middle"
            fill={C_HOT}
            font-size="13"
            font-family="var(--font-body)"
            opacity={$opHot * 0.8}>25°C</text
          >
        {/if}
      {/if}

      <!-- ── Data lines (clipped) ── -->
      <g clip-path="url(#sc-clip)">
        <!-- Historical D5 TM july line (steps 0-1) -->
        {#if $opHist > 0.01}
          {#if pathHistJuly}
            <path
              d="{pathHistJuly} L{xScale(D5_HIST_JULY.at(-1)?.date)},{H -
                PAD.bottom} L{xScale(D5_HIST_JULY[0]?.date)},{H - PAD.bottom} Z"
              fill="url(#sc-grad-d5)"
              opacity={$opHist * 0.5}
            />
          {/if}
          <path
            d={pathHistJuly}
            fill="none"
            stroke={C_D5}
            stroke-width="2.5"
            stroke-linecap="round"
            opacity={$opHist}
          />
        {/if}

        <!-- Daily maxima, Obs. Fabra (step 2). Thin stroke, matching the
             night lines: ~2,400 points need a light line to stay readable. -->
        {#if $opTX > 0.01}
          <path
            d={pathTX}
            fill="none"
            stroke={C_TX}
            stroke-width="1.4"
            stroke-linecap="round"
            stroke-linejoin="round"
            opacity={$opTX}
          />
        {/if}

        <!-- D5 TN daily (steps 3-6) — crossfades in from the TX line -->
        {#if $opD5tn > 0.01}
          <path
            d={pathD5tn}
            fill="none"
            stroke={C_D5}
            stroke-width={$wD5tn}
            stroke-linecap="round"
            opacity={$opD5tn}
          />
        {/if}

        <!-- X8 TN — lifts up from chart bottom -->
        {#if $opX8tn > 0.01}
          <path
            d={pathX8tn}
            fill="none"
            stroke={C_X8}
            stroke-width={$wX8tn}
            stroke-linecap="round"
            opacity={$opX8tn}
          />
        {/if}

        <!-- X4 TN — lifts up from chart bottom (on top, with area fill) -->
        {#if $opX4tn > 0.01}
          {#if pathX4tn && tnX4.length}
            <path
              d="{pathX4tn} L{xScale(tnX4.at(-1)?.date)},{H -
                PAD.bottom} L{xScale(tnX4[0]?.date)},{H - PAD.bottom} Z"
              fill="url(#sc-grad-x4)"
              opacity={$opX4tn * 0.4}
            />
          {/if}
          <path
            d={pathX4tn}
            fill="none"
            stroke={C_X4}
            stroke-width={$wX4tn}
            stroke-linecap="round"
            opacity={$opX4tn}
          />
        {/if}
      </g>

      <!-- ── Legend (steps 3-5) ── -->
      {#if showLegend}
        <g transform="translate({legendX}, {legendY})">
          {#each LEGEND as leg, i}
            {@const dimmed = step >= 4 && i !== 1}
            <g
              transform="translate({i * legendStep}, 0)"
              opacity={dimmed ? 0.25 : 1}
              style="transition: opacity 0.5s ease"
            >
              <line
                x1="0"
                x2={legendRule}
                y1="8"
                y2="8"
                stroke={leg.color}
                stroke-width={!dimmed && step >= 4 ? 3.5 : 2.2}
              />
              <text
                x={legendRule + 6}
                y="12"
                font-family="var(--font-body)"
                font-size={legendFont}
                fill={C_MUTED}>{narrow ? leg.short : leg.label}</text
              >
            </g>
          {/each}
        </g>
      {/if}

      <!-- ── Footer: note (left) + source (right), bottom-aligned ──
           One foreignObject so the two blocks share a baseline
           (align-items: flex-end). The source uses {@html} so its string can
           carry an <a> link to the dataset URL. -->
      <foreignObject
        x={PAD.left}
        y={narrow ? H - PAD.bottom + 78 : H - footBoxH - 4}
        width={W - PAD.left - PAD.right}
        height={footBoxH}
      >
        <div
          xmlns="http://www.w3.org/1999/xhtml"
          class="sc__footer"
          class:sc__footer--narrow={narrow}
          style="width:{W - PAD.left - PAD.right}px"
        >
          <div class="sc__note">{@html txt.note}</div>
          <div class="sc__source">Font: {@html txt.source}</div>
        </div>
      </foreignObject>
    </svg>
  {/if}
</div>

<style>
  .sc {
    width: 100%;
    height: calc(100vh - 180px);
    min-height: 300px;
    position: relative;
    margin: 4em 0;
  }

  .sc svg {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  /* Chart title: upper-left, above the SVG chart area */
  .sc__title {
    position: absolute;
    top: 0;
    left: 0;
    font-family: var(--font-display);
    font-weight: 600;
    font-size: clamp(1rem, 1.8vw, 1.8rem);
    color: var(--text-dark, #1a1812);
    line-height: 1.2;
    letter-spacing: -0.02em;
    max-width: 660px;
    pointer-events: none;
    z-index: 4;
  }

  /* Main annotation: appears just above the chart data area */
  .sc__annotation {
    position: absolute;
    font-family: var(--font-body);
    font-size: clamp(1rem, 1.15vw, 1.25rem);
    color: var(--text-dark, #1a1812);
    line-height: 1.45;
    max-width: 360px;
    background: rgba(248, 248, 248, 0.8);
    padding: 0.25rem 0.25rem;
    border-radius: 2px;
    pointer-events: none;
    z-index: 4;
  }

  /* The annotation uses {@html}, like the note below, so inline markup inside
     the TEXTS strings is styled here. Use <strong>…</strong>, <em>…</em>, or a
     classed span such as <span class='accent'>…</span> (single quotes, since
     the string itself is double-quoted). Add further :global() rules for any
     other class you want to use. */
  .sc__annotation :global(strong) {
    font-weight: 700;
  }
  .sc__annotation :global(em) {
    font-style: italic;
  }
  .sc__annotation :global(.accent) {
    color: var(--accent-orange, #e87d3e);
    font-weight: 600;
  }
  .sc__annotation :global(a) {
    color: var(--text-dark, #000000);
    text-decoration: underline;
    /* the block itself is pointer-events:none so it never blocks the chart —
       re-enable it on links only, otherwise they would not be clickable */
    pointer-events: auto;
  }
  .sc__annotation :global(a:hover) {
    text-decoration: none;
  }

  /* Footer: note (left) + source (right), bottom-aligned in one row. */
  /* The foreignObject gets an explicit px width inline (percentages resolve to
     0 inside SVG foreignObject), so the flex children can use px sizes. */
  .sc__footer {
    display: flex;
    align-items: flex-end; /* line up the note & source bottoms */
    justify-content: space-between;
    gap: 2rem;
    height: 100%;
    box-sizing: border-box;
  }
  .sc__note {
    margin: 0;
    flex: 0 0 540px; /* explicit px (auto collapses in foreignObject) */
    font-family: var(--font-body);
    font-size: 15px;
    line-height: 1.25;
    color: var(--text-dark, #1a1812);
  }
  /* The note uses {@html}, so emphasis inside the note string is styled here.
     Use <strong>…</strong>, or a classed span like <span class='accent'>…</span>
     (single quotes inside the double-quoted note string). Add more :global()
     rules below for any other class you want to use. */
  .sc__note :global(strong) {
    font-weight: 700;
  }
  .sc__note :global(.accent) {
    color: var(--accent-orange, #e87d3e);
    font-weight: 600;
  }
  .sc__note :global(a) {
    color: var(--text-dark, #000000);
    text-decoration: underline;
  }
  .sc__note :global(a:hover) {
    text-decoration: none;
  }
  /* Source citation. Uses {@html}, so the <a> link is styled via :global(). */
  .sc__source {
    margin: 0;
    flex: 0 0 240px; /* fixed short column → wraps within it */
    font-family: var(--font-body);
    font-size: 12px;
    line-height: 1.4;
    color: var(--text-muted, #8a7a60);
    text-align: right;
  }
  .sc__source :global(a) {
    color: var(--text-muted, #8a7a60);
    text-decoration: underline;
  }
  .sc__source :global(a:hover) {
    text-decoration: none;
  }

  .sc__loading {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    font-family: var(--font-body);
    color: var(--text-muted, #8a7a60);
    font-size: 0.9rem;
  }

  /* ══════════════════════════════════════════════════════════════════
     NARROW LAYOUT (must stay in step with NARROW_AT = 560 in the script)

     The SVG parts of this breakpoint — tick counts, legend anchor, footer
     box — are computed in JS, because they are coordinates rather than
     styles. What is left here is the HTML that rides on top: the title,
     the annotation, and the footer inside the foreignObject.
  ══════════════════════════════════════════════════════════════════ */
  @media (max-width: 560px) {
    /* Borrow the vertical room the two fixes need from OUTSIDE the plot: a
       taller box and tighter outer margins. The 4em bottom margin was dead
       space between the chart and the step counter — most of it is better
       spent on the footer, which was clipping the source line whenever a step
       carried a long note. min-height guards short phones so the fixed chrome
       (≈128 top + 220 bottom) can never squeeze the plot to nothing. */
    .sc {
      height: calc(100vh - 110px);
      min-height: 560px;
      margin: 2.5em 0 1.5em;
    }

    /* Restore the type hierarchy. Both the title and the annotation clamp on a
       vw term, and at 390px both bottomed out at their 1rem floor — rendering
       at an identical 14px, so the step title read as just more body copy. */
    .sc__title {
      font-size: 1.32rem;
      line-height: 1.18;
      max-width: 100%;
    }
    /* Now a block ABOVE the plot rather than an overlay on it, so it can use
       the full plot width and needs no translucent panel to stay readable. */
    .sc__annotation {
      font-size: 0.92rem;
      line-height: 1.4;
      max-width: calc(100% - 88px);
      padding: 0;
      background: none;
    }

    /* Stack the footer. As a row it demanded 540 + 240 + 32 = 812px inside a
       263px foreignObject and — with `flex-shrink: 0` — simply overflowed by
       549px: the note was truncated and the source sat 545px outside the box,
       where the foreignObject clipped it away entirely. Column direction plus
       auto basis lets both wrap to the real width. */
    .sc__footer--narrow {
      flex-direction: column;
      align-items: flex-start;
      justify-content: flex-start;
      gap: 0.45rem;
      /* auto, not the base rule's 100%: the stacked content decides its own
         height inside the (generously sized) foreignObject. */
      height: auto;
    }
    .sc__footer--narrow .sc__note,
    .sc__footer--narrow .sc__source {
      flex: 0 1 auto;
      width: 100%;
      text-align: left;
    }
    .sc__footer--narrow .sc__note {
      font-size: 13px;
      line-height: 1.3;
    }
    .sc__footer--narrow .sc__source {
      font-size: 10.5px;
      line-height: 1.32;
    }
  }
</style>
