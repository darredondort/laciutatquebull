// Route A: scrape the live Shiny dashboard for the "Ranquing > Seccions > Països"
// map (top country of birth after Barcelona, per census section), Format %, 2026.
// Extracts each Leaflet polygon: geometry (latlngs), fillColor, tooltip/popup, layerId.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'out');
const URL = 'https://dades.ajuntament.barcelona.cat/estadistiques-padro/';

const log = (...a) => console.log('[scrape]', ...a);

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1680, height: 1000 } });
  page.setDefaultTimeout(60000);

  log('goto', URL);
  await page.goto(URL, { waitUntil: 'load', timeout: 120000 });

  log('waiting for Shiny to connect...');
  await page.waitForFunction(
    () => window.Shiny && Shiny.shinyapp && Shiny.shinyapp.isConnected && Shiny.shinyapp.isConnected(),
    { timeout: 120000 });
  await page.waitForTimeout(3000);
  log('Shiny connected.');

  // 1) navigate sidebar -> Ranquing tab (P_lloc_naix_rank)
  log('clicking sidebar Ranquing (P_lloc_naix_rank)...');
  await page.evaluate(() => {
    const a = document.querySelector('a[data-value="P_lloc_naix_rank"]');
    if (a) a.click();
  });
  await page.waitForFunction(
    () => { const t = document.getElementById('shiny-tab-P_lloc_naix_rank');
            return t && getComputedStyle(t).display !== 'none'; }, { timeout: 60000 });
  await page.waitForTimeout(2000);
  log('Ranquing tab active.');

  // 2) activate the "Seccions" sub-tab inside that pane
  log('activating Seccions sub-tab...');
  await page.evaluate(() => {
    const pane = document.getElementById('shiny-tab-P_lloc_naix_rank');
    const link = pane.querySelector('a[data-value="Seccions"]');
    if (link && window.$) { $(link).tab('show'); } else if (link) { link.click(); }
  });
  await page.waitForTimeout(2500);

  // 3) Format -> % (switch input "Per" = true)
  log('setting Format=% (Per=true)...');
  await page.evaluate(() => {
    if (window.$ && $('#Per').bootstrapSwitch) {
      $('#Per').bootstrapSwitch('state', true, false);
    }
    if (window.Shiny) Shiny.setInputValue('Per', true, { priority: 'event' });
  });
  await page.waitForTimeout(2500);

  // 4) ensure ranking = Països (legend should contain countries, not CCAA).
  const ccaaWords = ['Andalusia', 'Galícia', 'Extremadura', 'Castella', 'Aragó'];
  const paisWords = ['Marroc', 'Xina', 'Pakistan', 'Itàlia', 'Hondures', 'Perú'];
  async function legendText() {
    return await page.evaluate(() => {
      const el = document.querySelector('#t_1_lloc_naix_rank_sec .legend, #t_1_lloc_naix_rank_sec .info');
      return el ? el.textContent : '';
    });
  }
  let lt = await legendText();
  const isCCAA = ccaaWords.some(w => lt.includes(w)) && !paisWords.some(w => lt.includes(w));
  log('legend sample:', JSON.stringify(lt.slice(0, 120)), '| looksCCAA=', isCCAA);
  if (isCCAA) {
    log('toggling ranking_select -> Països...');
    await page.evaluate(() => { const b = document.getElementById('ranking_select'); if (b) b.click(); });
    await page.waitForTimeout(3000);
    lt = await legendText();
    log('legend after toggle:', JSON.stringify(lt.slice(0, 120)));
  }

  // 5) wait for polygons to be present on the map
  log('waiting for section polygons to render...');
  await page.waitForFunction(() => {
    if (!window.HTMLWidgets) return false;
    const w = HTMLWidgets.find('#t_1_lloc_naix_rank_sec');
    if (!w || !w.getMap) return false;
    let n = 0; w.getMap().eachLayer(l => { if (l.getLatLngs) n++; });
    return n > 800;
  }, { timeout: 90000 });
  log('polygons present.');

  await page.screenshot({ path: path.join(OUT, 'scrape_state.png'), fullPage: false });

  // 6) extract layers + legend
  const result = await page.evaluate(() => {
    const w = HTMLWidgets.find('#t_1_lloc_naix_rank_sec');
    const map = w.getMap();
    const feats = [];
    map.eachLayer(l => {
      if (!l.getLatLngs) return;
      const o = l.options || {};
      let tooltip = null, popup = null;
      try { if (l.getTooltip && l.getTooltip()) tooltip = l.getTooltip().getContent(); } catch (e) {}
      try { if (l.getPopup && l.getPopup()) popup = l.getPopup().getContent(); } catch (e) {}
      feats.push({
        leaflet_id: l._leaflet_id,
        layerId: o.layerId !== undefined ? o.layerId : (l.layerId !== undefined ? l.layerId : null),
        fillColor: o.fillColor, color: o.color, weight: o.weight, fillOpacity: o.fillOpacity,
        tooltip, popup,
        latlngs: l.getLatLngs()
      });
    });
    // legend swatches: color -> label
    const legendItems = [];
    document.querySelectorAll('#t_1_lloc_naix_rank_sec .legend i, #t_1_lloc_naix_rank_sec .info i').forEach(i => {
      const lab = i.nextSibling ? (i.nextSibling.textContent || '').trim() : '';
      legendItems.push({ style: i.getAttribute('style') || '', label: lab });
    });
    const legendHTML = (document.querySelector('#t_1_lloc_naix_rank_sec .legend, #t_1_lloc_naix_rank_sec .info') || {}).innerHTML || null;
    return { count: feats.length, feats, legendItems, legendHTML };
  });

  log('extracted polygons:', result.count, '| legend items:', result.legendItems.length);
  // sample diagnostics
  const s = result.feats[0];
  log('sample feat keys:', Object.keys(s));
  log('sample layerId:', s.layerId, '| fillColor:', s.fillColor);
  log('sample tooltip:', JSON.stringify(s.tooltip));
  log('sample popup:', JSON.stringify(s.popup));
  const ll = s.latlngs;
  log('sample latlng[0][0]:', JSON.stringify(Array.isArray(ll) ? ll[0][0] : ll));
  log('legend sample items:', JSON.stringify(result.legendItems.slice(0, 4)));

  fs.writeFileSync(path.join(OUT, 'rank_sec_paisos_raw.json'), JSON.stringify(result));
  log('wrote out/rank_sec_paisos_raw.json');
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
