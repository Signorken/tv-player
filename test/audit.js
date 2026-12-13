// Analisi complessiva: tempi di caricamento, reattività ai tasti, memoria e precisione della navigazione,
// con un catalogo grande (utente "big" del mock: 8000 canali, 25000 film, 4000 serie) e CPU rallentata
// (predefinito 12x ≈ Thomson Streaming Stick 140). Uso: node test/audit.js [rallentamento]
// Servono companion (8787) e test/mock.js (9100).
const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const RATE = +process.argv[2] || 12;
const out = { tempi: {}, tasti: {}, memoria: {}, nodi: {}, nav: {}, lunghi: [] };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', env: Object.assign({}, process.env, { LANG: 'it_IT.UTF-8', LANGUAGE: 'it' }), args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'], defaultViewport: { width: 1920, height: 1080 }, protocolTimeout: 600000 });
  const p = await b.newPage(); const c = await p.target().createCDPSession();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const until = (fn, ms) => p.waitForFunction(fn, { timeout: ms || 120000, polling: 50 }).then(() => true).catch(() => false);
  const timed = async (name, act, cond, ms) => { const t0 = Date.now(); await p.evaluate(act); const ok = await until(cond, ms); out.tempi[name] = ok ? Date.now() - t0 : 'TIMEOUT'; await sleep(300); };
  const heap = async name => { out.memoria[name] = await p.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + ' MB' : '?'); out.nodi[name] = await p.evaluate(() => document.getElementsByTagName('*').length); };
  // tasto -> secondo fotogramma (quanto si aspetta prima di vedere la risposta)
  const keys = async (name, k, n, code) => {
    const r = [];
    for (let i = 0; i < n; i++) {
      r.push(await p.evaluate((k, code) => new Promise(res => { const s = performance.now(); window.dispatchEvent(new KeyboardEvent('keydown', { key: k, keyCode: code, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { key: k, keyCode: code, bubbles: true })); requestAnimationFrame(() => requestAnimationFrame(() => res(performance.now() - s))); }), k, code));
      await sleep(80);
    }
    r.sort((a, b) => a - b);
    out.tasti[name] = 'mediana ' + Math.round(r[r.length >> 1]) + ' ms, peggiore ' + Math.round(r[r.length - 1]) + ' ms';
  };
  const D = ['ArrowDown', 40], U = ['ArrowUp', 38], R = ['ArrowRight', 39];

  await p.goto('http://localhost:8787/app/'); await sleep(300);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await sleep(400);
  await p.evaluate(() => { const s = window.__app.store; s.settings().sounds = false; s.settings().proxyMedia = true; s.settings().odCollOpen = true; s.addSource({ id: 'big', type: 'xtream', name: 'Grande', url: 'http://localhost:9100', user: 'big', pass: 'p', epgMode: 'short' }); s.setActive('big');
    for (let i = 0; i < 10; i++) { const k = s.favKey('big', 'movie', String(100000 + i)); s.addRecent(k, { kind: 'movie', src: 'big', id: String(100000 + i), name: 'Film ' + i, poster: 'http://localhost:9100/img/p1.jpg' }); s.setProgress(k, 600, 6000); }
    s.save(true); });
  await c.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  await p.evaluate(() => { try { indexedDB.deleteDatabase('tvapp'); } catch (e) { } });
  // avvio a freddo
  { const t0 = Date.now(); await p.reload({ waitUntil: 'load' }); await until(() => window.__app && document.querySelector('.focused')); out.tempi['avvio fino alla Home pronta'] = Date.now() - t0; }
  await p.evaluate(() => { window.__lt = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(Math.round(e.duration)))).observe({ entryTypes: ['longtask'] }); } catch (e) { } });
  await sleep(1500); await heap('Home');
  await keys('Home: frecce', D[0], 6, D[1]); await keys('Home: frecce su', U[0], 6, U[1]);
  // TV in diretta
  await timed('TV in diretta: 8000 canali (primo caricamento)', () => window.__app.router.current.openLive(), () => window.__app.router.current.all && document.querySelectorAll('.chrow').length > 5);
  await heap('TV in diretta');
  await keys('TV in diretta: Giù sull\'elenco', D[0], 25, D[1]);
  await timed('TV in diretta: cambio categoria', () => { const l = window.__app.router.current; l.setZone('cats'); l.cats.select(l.catList.findIndex(x => /Categoria 7/.test(x.name)), true); l.pickCat(l.catList[l.cats.sel]); l.setZone('chs'); }, () => /Categoria 7/.test(document.querySelector('.chcat').textContent));
  await timed('Guida TV (apertura)', () => window.__app.router.current.openGuide(), () => document.querySelectorAll('.guide .gprog:not(.empty)').length > 3, 60000);
  await keys('Guida TV: Giù', D[0], 10, D[1]); await keys('Guida TV: Destra', R[0], 6, R[1]);
  await heap('Guida TV');
  await p.evaluate(() => window.__app.router.home()); await sleep(500);
  await timed('ritorno alla Home', () => { window.__app.router.current.openFavs(); }, () => !document.querySelector('.screen.home:not([style*="none"]) .focused') || window.__app.router.depth > 1);
  await timed('ritorno alla Home (Indietro)', () => window.__app.router.back(), () => window.__app.router.depth === 1 && document.querySelector('.home .focused'));
  // On Demand
  await timed('On Demand film: prima categoria', () => window.__app.router.current.openVod('movie'), () => document.querySelectorAll('.cell').length > 3, 60000);
  await keys('On Demand: Destra nella griglia', R[0], 12, R[1]); await keys('On Demand: Giù nella griglia', D[0], 12, D[1]);
  await p.evaluate(() => window.__app.router.home()); await sleep(400);
  await p.evaluate(() => { window.__app.router.current.openVod('movie', 'all'); }); await until(() => document.querySelectorAll('.cell').length > 3);
  await timed('On Demand Tutto: 25000 film + 4000 serie (primo caricamento)', () => { const v = window.__app.router.current; const i = v.catList.findIndex(x => x.kind === 'coll' && x.id === ''); v.cats.select(i, true); v.catOk(v.catList[i]); }, () => window.__app.router.current.items && window.__app.router.current.items.length > 25000, 240000);
  await heap('On Demand Tutto');
  await keys('On Demand Tutto: Giù nella griglia', D[0], 12, D[1]);
  await timed('Ordina A-Z su 29000 titoli', () => { window.__app.store.settings().odSort = 'az'; const v = window.__app.router.current; v.catId = 'x'; v.pickCat(v.catList[v.cats.sel]); }, () => { const v = window.__app.router.current; return v.items && v.items.length > 20000 && /^Film Alfa 1 /.test(v.items[0].name); });
  await p.evaluate(() => { window.__app.store.settings().odSort = ''; });
  await timed('Scheda di un film', () => { const v = window.__app.router.current; v.setZone && v.setZone('grid'); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', keyCode: 13, bubbles: true })); }, () => document.querySelector('.screen.detail .dbtns .btn'), 60000);
  await p.evaluate(() => window.__app.router.home()); await sleep(400);
  // Ricerca
  await p.evaluate(() => window.__app.router.current.openSearch()); await sleep(1500);
  await p.keyboard.type('alfa 12'); const t0 = Date.now(); await p.keyboard.press('Enter');
  out.tempi['Ricerca "alfa 12"'] = (await until(() => document.querySelectorAll('.screen.search .ccard').length > 0, 120000)) ? Date.now() - t0 : 'TIMEOUT';
  await heap('Ricerca');
  await p.evaluate(() => window.__app.router.home()); await sleep(400);
  // Impostazioni
  await timed('Impostazioni', () => window.__app.router.push(new window.__app.SettingsScreen()), () => document.querySelectorAll('.screen.sets .srow').length > 1);
  await keys('Impostazioni: Giù', D[0], 8, D[1]);
  out.lunghi = await p.evaluate(() => { const l = window.__lt.slice().sort((a, b) => b - a); return { quanti: l.length, oltre_200ms: l.filter(x => x > 200).length, peggiori: l.slice(0, 8) }; });
  await c.send('Emulation.setCPUThrottlingRate', { rate: 1 });

  // ---- precisione: da ogni elemento selezionabile, si raggiungono tutti gli altri con le frecce?
  const reach = async name => {
    out.nav[name] = await p.evaluate(() => {
      const nav = window.__app.nav, all = nav.focusables(), start = nav.getFocus() && all.indexOf(nav.getFocus()) >= 0 ? nav.getFocus() : all[0];
      const seen = new Set([start]), q = [start];
      while (q.length) {
        const el = q.shift();
        for (const d of ['up', 'down', 'left', 'right']) {
          if (!document.body.contains(el)) break;
          nav.focus(el, true); nav.move(d); const t = nav.getFocus();
          if (t && !seen.has(t) && document.body.contains(t)) { seen.add(t); q.push(t); }
        }
      }
      const now = nav.focusables(), miss = now.filter(e => !seen.has(e)).map(e => (e.textContent || e.className).trim().slice(0, 30));
      nav.focus(start);
      return now.length + ' elementi, irraggiungibili: ' + (miss.length ? miss.join(' · ') : 'nessuno');
    });
  };
  await p.evaluate(() => window.__app.router.home()); await sleep(600); await reach('Home (Aspetto A)');
  await p.evaluate(() => { window.__app.store.settings().layout = 'B'; window.__app.applyUi(); }); await sleep(500); await reach('Home (Aspetto B)');
  await p.evaluate(() => { window.__app.store.settings().layout = 'A'; window.__app.applyUi(); }); await sleep(300);
  await p.evaluate(() => window.__app.router.push(new window.__app.SettingsScreen())); await sleep(500);
  for (let i = 0; i < 8; i++) {
    const r = await p.evaluate(i => { const s = window.__app.router.current; if (!s.cats[i]) return null; s.show(i); const rows = [...s.panel.querySelectorAll('[data-f]')]; window.__app.nav.focus(rows[0]); return { name: s.cats[i].label || s.cats[i].id, n: rows.length }; }, i);
    if (!r) break;
    const seen = new Set(); for (let k = 0; k < r.n + 1; k++) { seen.add(await p.evaluate(() => document.querySelector('.focused').textContent)); await p.keyboard.press('ArrowDown'); await sleep(40); }
    out.nav['Impostazioni › ' + r.name] = r.n + ' voci, raggiunte con Giù: ' + seen.size;
  }
  await p.evaluate(() => window.__app.router.home()); await sleep(300);
  await p.evaluate(() => window.__app.router.current.openVod('movie')); await until(() => document.querySelectorAll('.cell').length > 3); await sleep(300);
  await p.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', keyCode: 13, bubbles: true })); });
  await until(() => document.querySelector('.screen.detail .dbtns .btn')); await sleep(400); await reach('Scheda film');
  console.log(JSON.stringify(out, null, 1));
  console.log('Errori JS:', errs.length, errs.slice(0, 5));
  await b.close();
})().catch(e => { console.error('ERRORE', e); console.log(JSON.stringify(out, null, 1)); process.exit(1); });
