// Parameterized scraper: capture a Ranquing>Seccions>Països map for a given
// sidebar tab + leaflet output id. Used to compare lloc-de-naixement vs nacionalitat.
//   node scrape_generic.js <sidebarTabValue> <outputId> <outFileName>
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const [TAB, OUTPUT, OUTNAME] = process.argv.slice(2);
const OUT = path.join(__dirname, 'out');
const URL = 'https://dades.ajuntament.barcelona.cat/estadistiques-padro/';
const log = (...a) => console.log('[scrape]', ...a);

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1680, height: 1000 } });
  page.setDefaultTimeout(60000);
  log('goto', URL, '| tab', TAB, '| output', OUTPUT);
  await page.goto(URL, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.Shiny && Shiny.shinyapp && Shiny.shinyapp.isConnected && Shiny.shinyapp.isConnected(), { timeout: 120000 });
  await page.waitForTimeout(3000);

  await page.evaluate((tab) => { const a = document.querySelector(`a[data-value="${tab}"]`); if (a) a.click(); }, TAB);
  await page.waitForFunction((tab) => { const t = document.getElementById('shiny-tab-' + tab); return t && getComputedStyle(t).display !== 'none'; }, TAB, { timeout: 60000 });
  await page.waitForTimeout(2000);

  await page.evaluate((tab) => {
    const pane = document.getElementById('shiny-tab-' + tab);
    const link = pane.querySelector('a[data-value="Seccions"]');
    if (link && window.$) { $(link).tab('show'); } else if (link) link.click();
  }, TAB);
  await page.waitForTimeout(2500);

  // Format=% is optional here (winner identical to absolute; popups carry counts anyway)
  try {
    await page.evaluate(() => { try { if (window.$ && $('#Per').bootstrapSwitch) $('#Per').bootstrapSwitch('state', true, false); } catch (e) {} });
    await page.waitForTimeout(2000);
  } catch (e) { log('Per skip:', e.message); }

  // make sure legend shows countries (toggle only if a Països/CCAA switch is visible & on CCAA)
  const legSel = `#${OUTPUT} .legend, #${OUTPUT} .info`;
  const legText = async () => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent : ''; }, legSel);
  let lt = await legText();
  const ccaa = ['Andalusia', 'Galícia', 'Extremadura', 'Castella', 'Aragó'];
  const pais = ['Marroc', 'Xina', 'Pakistan', 'Itàlia', 'Hondures', 'Perú'];
  if (ccaa.some(w => lt.includes(w)) && !pais.some(w => lt.includes(w))) {
    await page.evaluate(() => { const b = document.getElementById('ranking_select'); if (b) b.click(); });
    await page.waitForTimeout(3000); lt = await legText();
  }
  log('legend sample:', JSON.stringify(lt.slice(0, 100)));

  await page.waitForFunction((id) => {
    if (!window.HTMLWidgets) return false;
    const w = HTMLWidgets.find('#' + id); if (!w || !w.getMap) return false;
    let n = 0; w.getMap().eachLayer(l => { if (l.getLatLngs) n++; }); return n > 800;
  }, OUTPUT, { timeout: 90000 });

  const result = await page.evaluate((id) => {
    const map = HTMLWidgets.find('#' + id).getMap();
    const feats = [];
    map.eachLayer(l => {
      if (!l.getLatLngs) return;
      const o = l.options || {};
      let popup = null; try { if (l.getPopup && l.getPopup()) popup = l.getPopup().getContent(); } catch (e) {}
      feats.push({ fillColor: o.fillColor, popup });
    });
    const legendItems = [];
    document.querySelectorAll(`#${id} .legend i, #${id} .info i`).forEach(i => {
      const m = (i.getAttribute('style') || '').match(/background:\s*(#[0-9A-Fa-f]{3,6})/);
      legendItems.push({ color: m ? m[1] : null, label: i.nextSibling ? (i.nextSibling.textContent || '').trim() : '' });
    });
    return { count: feats.length, feats, legendItems };
  }, OUTPUT);

  log('polygons:', result.count, '| colored:', result.feats.filter(f => f.fillColor && f.fillColor !== 'transparent').length);
  log('sample popups:', JSON.stringify(result.feats.filter(f => f.fillColor && f.fillColor !== 'transparent').slice(0, 3).map(f => f.popup)));
  fs.writeFileSync(path.join(OUT, OUTNAME), JSON.stringify(result));
  log('wrote out/' + OUTNAME);
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
