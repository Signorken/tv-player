// Prove 2.13 "telecomando": in ogni aspetto (Pannelli, barra laterale, pulsanti in alto) e a 1080p e 720p,
// usando i tasti come li riceve l'app (frecce, OK, Indietro): ogni elemento delle schermate principali si raggiunge
// e OK fa qualcosa. Home a schede: nessuno scorrimento in alto/basso, tutto dentro lo schermo.
const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const res = []; const ok = (n, c, x) => { res.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  — ' + x : '')); };
const NAMES = { D: 'Pannelli', A: 'Barra laterale', B: 'Pulsanti in alto' };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', env: Object.assign({}, process.env, { LANG: 'it_IT.UTF-8', LANGUAGE: 'it' }), args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1920, height: 1080 } });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const wait = (fn, ms, arg) => p.waitForFunction(fn, { timeout: ms || 12000, polling: 100 }, arg).then(() => true).catch(() => false);
  const key = (a, n) => p.evaluate((a, n) => { for (let i = 0; i < (n || 1); i++) window.__app.dispatch({ a: a }); }, a, n);
  const foc = () => p.evaluate(() => { const f = window.__app.nav.getFocus(); return f ? (f.textContent || f.className).trim().slice(0, 30) : ''; });
  await p.goto('http://localhost:8787/app/'); await sleep(300);
  const setup = async (lay, theme) => {
    await p.evaluate(() => localStorage.clear());
    await p.evaluate((l, t) => {
      const s = window.__app.store, st = s.settings(); st.sounds = false; st.layout = l; st.theme = t || 'dark'; st.coverSize = 'L';
      s.addSource({ id: 'x1', type: 'xtream', name: 'Xtream', url: 'http://localhost:9100', user: 'u', pass: 'p', epgMode: 'short' }); s.setActive('x1');
      const d = s.get(), now = Date.now(); d.mylist = {};
      d.recents = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => ({ key: 'x1|movie|80' + i, kind: 'movie', src: 'x1', id: '80' + i, name: 'Film numero ' + i, sub: 'Film', poster: 'http://localhost:9100/img/p' + i + '.jpg', t: now - i * 1000 }));
      d.progress = {}; d.recents.forEach(r => { d.progress[r.key] = { pos: 600, dur: 6000, t: now }; });
      [1, 2, 3].forEach(i => d.recents.push({ key: 'x1|live|' + i, kind: 'live', src: 'x1', id: String(i), name: 'Canale ' + i, logo: '', t: now - 9000 - i }));
      d.favorites = {}; [1, 2, 3, 4, 5, 6, 7, 8].forEach(i => { d.favorites['x1|live|' + i] = { kind: 'live', src: 'x1', id: String(i), name: 'Canale ' + i, logo: i % 2 ? 'http://localhost:9100/img/l' + i + '.png' : '', t: now + i }; });
      [1, 2, 3].forEach(i => { d.mylist['x1|movie|90' + i] = { kind: 'movie', src: 'x1', id: '90' + i, name: 'Lista ' + i, poster: '', t: now - i }; });
      s.save(true);
    }, lay, theme);
    await p.reload(); await sleep(1300);
  };
  // visita in ampiezza con i tasti veri: da ogni elemento raggiunto si provano le quattro frecce
  const bfs = () => p.evaluate(() => {
    const A = window.__app, nav = A.nav, scr = A.router.current, D = a => A.dispatch({ a: a });
    const rowOf = el => scr.rowsDef ? scr.rowsDef.find(x => x.row === el.parentNode) : null;
    const restore = el => { if (A.Rail.active) D('right'); const r = rowOf(el); if (r) scr.showTab(r.id); nav.focus(el); };
    const start = nav.getFocus();
    const seen = new Set([start]), q = [start]; let rail = false;
    while (q.length) {
      const el = q.shift();
      for (const d of ['up', 'down', 'left', 'right']) {
        if (A.router.current !== scr || !document.body.contains(el)) continue;
        restore(el); D(d);
        if (A.Rail.active) { rail = true; D('right'); continue; }
        const t = nav.getFocus();
        if (t && !seen.has(t) && scr.el.contains(t)) { seen.add(t); q.push(t); }
      }
    }
    const all = new Set(nav.focusables(scr.el));
    if (scr.rowsDef) scr.rowsDef.filter(r => r.has).forEach(r => [].forEach.call(r.row.querySelectorAll('[data-f]'), e => all.add(e)));
    const miss = [...all].filter(e => !seen.has(e)).map(e => (e.textContent || e.className).trim().slice(0, 25));
    restore(start);
    return { n: all.size, miss: miss, rail: rail };
  });
  // tutto dentro lo schermo, senza scorrere in alto/basso
  const fits = () => p.evaluate(() => {
    const scr = window.__app.router.current, H = innerHeight, W = innerWidth, out = [];
    const els = [].slice.call(scr.el.querySelectorAll('[data-f]')).filter(e => e.offsetParent && !e.closest('.rbox'));
    scr.rowsDef.filter(r => r.has).forEach(r => { scr.showTab(r.id); [].forEach.call(r.row.children, c => { const q = c.getBoundingClientRect(); if (q.bottom > H + 1) out.push(r.id + ':' + Math.round(q.bottom)); }); });
    els.forEach(e => { const q = e.getBoundingClientRect(); if (q.bottom > H + 1 || q.right > W + 1 || q.top < -1) out.push((e.textContent || e.className).trim().slice(0, 20) + ':' + Math.round(q.bottom)); });
    const sc = [].slice.call(scr.el.querySelectorAll('*')).filter(e => e.scrollTop > 0).map(e => e.className);
    scr.showTab(scr.rowsDef.filter(r => r.has)[0].id);
    return { out: out, scrolled: sc };
  });

  for (const L of ['D', 'A', 'B']) {
    const N = NAMES[L];
    for (const [W, Hh] of [[1920, 1080], [1280, 720]]) {
      await p.setViewport({ width: W, height: Hh });
      await setup(L);
      await wait(() => document.querySelectorAll('.home .rtab').length && [].some.call(document.querySelectorAll('.home .rtab'), t => /lista/i.test(t.textContent) && t.style.display !== 'none'), 8000);
      const tabs = await p.evaluate(() => [...document.querySelectorAll('.home .rtab')].filter(e => e.style.display !== 'none').map(e => e.textContent));
      ok(N + ' ' + Hh + 'p — Home: righe a schede', tabs.length === 4 && tabs.join('|') === 'Continua a guardare|La mia lista|Canali preferiti|Canali visti di recente', tabs.join('|'));
      const f = await fits();
      ok(N + ' ' + Hh + 'p — Home: tutto dentro lo schermo, niente scorrimento in alto/basso', !f.out.length && !f.scrolled.length, JSON.stringify(f));
      const r = await bfs();
      ok(N + ' ' + Hh + 'p — Home: tutti gli elementi raggiungibili col telecomando (' + r.n + ')', !r.miss.length, r.miss.join(' · '));
      if (L === 'A') ok(N + ' ' + Hh + 'p — Home: Sinistra porta nella barra laterale', r.rail);
    }
    await p.setViewport({ width: 1920, height: 1080 });
    await setup(L);
    // schede: Destra cambia riga, Giù entra nella riga, Su torna sulla scheda aperta
    await p.evaluate(() => { const t = [...document.querySelectorAll('.home .rtab')][0]; window.__app.nav.focus(t); });
    await key('right'); await sleep(100);
    ok(N + ' — Schede: Destra apre "La mia lista"', await p.evaluate(() => document.querySelector('.home .rbox .listrow').classList.contains('on')));
    await key('right'); await key('down'); await sleep(100);
    const fc = await p.evaluate(() => { const f = window.__app.nav.getFocus(); return !!f && f.classList.contains('fcard') && f.parentNode.classList.contains('on'); });
    ok(N + ' — Preferiti: Giù entra nei loghi dei canali', fc, await foc());
    ok(N + ' — Preferiti: solo logo grande o, se manca, il nome', await p.evaluate(() => [...document.querySelectorAll('.home .favrow2 .fcard')].every(c => !c.querySelector('.cname') && (c.querySelector('img') || c.querySelector('.fname'))) && document.querySelector('.home .favrow2 .fcard').getBoundingClientRect().width > 250));
    await key('right', 5); await sleep(150);
    ok(N + ' — Preferiti: la riga scorre in orizzontale fino in fondo', await p.evaluate(() => { const f = window.__app.nav.getFocus(), r = f.parentNode.getBoundingClientRect(), q = f.getBoundingClientRect(); return /Canale 6/.test(f.title) && q.right <= r.right + 1 && q.left >= r.left - 1; }), await p.evaluate(() => window.__app.nav.getFocus().title));
    await key('up'); ok(N + ' — Preferiti: Su torna sulla scheda "Canali preferiti"', /Canali preferiti/.test(await foc()), await foc());
    await key('down'); await key('ok');
    ok(N + ' — Preferiti: OK guarda il canale', await wait(() => window.__app.router.current.isPlayer, 12000));
    await p.evaluate(() => { const A = window.__app; if (A.router.current.isPlayer) A.router.current._exit(); if (A.Mini.player) A.Mini.close(); A.router.home(); }); await sleep(400);
    // OK su ogni elemento fisso della Home (riquadri, pulsanti, ricerca...) e su un riquadro di ogni scheda
    const targets = await p.evaluate(() => {
      const scr = window.__app.router.current, out = [];
      [].forEach.call(scr.el.querySelectorAll('[data-f]'), (e, i) => { if (e.offsetParent && !e.closest('.rbox') && !e.classList.contains('rtab')) out.push('f' + i); });
      scr.rowsDef.filter(r => r.has).forEach(r => out.push('r' + r.id));
      return out;
    });
    const bad = [];
    for (const t of targets) {
      const name = await p.evaluate(t => {
        const A = window.__app, scr = A.router.current;
        let el;
        if (t[0] === 'f') el = scr.el.querySelectorAll('[data-f]')[+t.slice(1)];
        else { const r = scr.rowsDef.find(x => x.id === t.slice(1)); scr.showTab(r.id); el = r.row.querySelector('[data-f]:not(.xcard)'); }
        A.nav.focus(el); window.__d0 = A.router.depth; A.dispatch({ a: 'ok' });
        return (el.textContent || el.title || el.className).trim().slice(0, 22);
      }, t);
      const okk = await wait(() => window.__app.router.depth > window.__d0 || !!document.querySelector('.modal-back') || window.__app.router.current.isPlayer, 8000);
      if (!okk) bad.push(name);
      await p.evaluate(() => { const A = window.__app; const m = document.querySelector('.modal-back'); if (m) A.dispatch({ a: 'back' }); if (A.router.current.isPlayer) A.router.current._exit(); if (A.Mini.player) A.Mini.close(); A.router.home(); }); await sleep(350);
      await p.evaluate(() => { if (document.querySelector('.modal-back')) window.__app.dispatch({ a: 'back' }); }); await sleep(150);
    }
    ok(N + ' — Home: OK funziona su ogni elemento (' + targets.length + ')', !bad.length, bad.join(' · '));

    // ---- TV in diretta
    await p.evaluate(() => window.__app.router.current.openLive());
    await wait(() => window.__app.router.current.loaded, 20000); await sleep(500);
    const live = await p.evaluate(L => {
      const A = window.__app, s = A.router.current, D = a => A.dispatch({ a: a }), out = {};
      const s0 = s.chs.sel; D('down'); D('down'); out.giu = s.chs.sel === s0 + 2; D('up'); D('up');
      // pulsanti: ci si arriva e si scorrono tutti
      if (L === 'D') { D('right'); } else { D('up'); }
      const seen = new Set(), F = () => A.nav.getFocus();
      for (let i = 0; i < 12; i++) { if (F()) seen.add(F()); D('right'); }
      for (let i = 0; i < 12; i++) { if (F()) seen.add(F()); D('left'); if (s.zone !== 'bar') break; }
      out.btn = seen.size + '/' + s.barBtns.length;
      out.btnOk = s.barBtns.every(e => seen.has(e));
      if (s.zone === 'bar') D(L === 'D' ? 'left' : 'down');
      out.back = s.zone === 'chs';
      // categorie
      if (L === 'D') { D('up'); out.cats = s.zone === 'cats'; const c0 = s.catId; D('right'); out.catsMove = s.catId !== c0; D('down'); }
      else { D('left'); out.cats = s.zone === 'cats' && s.el.classList.contains('catsopen'); const c0 = s.cats.sel; D('down'); out.catsMove = s.cats.sel !== c0; D('right'); }
      out.backChs = s.zone === 'chs';
      return out;
    }, L);
    ok(N + ' — TV in diretta: Giù/Su scorrono i canali', live.giu);
    ok(N + ' — TV in diretta: tutti i pulsanti raggiungibili (' + live.btn + ') e ritorno ai canali', live.btnOk && live.back, JSON.stringify(live));
    ok(N + ' — TV in diretta: categorie raggiungibili e utilizzabili, ritorno ai canali', live.cats && live.catsMove && live.backChs, JSON.stringify(live));
    await key('ok');
    ok(N + ' — TV in diretta: OK guarda il canale', await wait(() => window.__app.router.current.isPlayer, 12000));
    await p.evaluate(() => { const A = window.__app; if (A.router.current.isPlayer) A.router.current._exit(); if (A.Mini.player) A.Mini.close(); A.router.home(); }); await sleep(400);

    // ---- On Demand e scheda
    await p.evaluate(() => window.__app.router.current.openVod('movie'));
    await wait(() => document.querySelectorAll('.vod .cell').length > 3, 20000); await sleep(400);
    const vod = await p.evaluate(() => {
      const A = window.__app, s = A.router.current, D = a => A.dispatch({ a: a }), out = {};
      out.zone0 = s.zone; D('left'); out.cats = s.zone === 'cats'; D('right'); out.grid = s.zone === 'grid';
      const g0 = s.grid.sel; D('right'); out.gridMove = s.grid.sel === g0 + 1; D('left');
      D('up'); for (let i = 0; i < 3; i++) D('up');
      const seen = new Set(); for (let i = 0; i < 10; i++) { seen.add(A.nav.getFocus()); D('right'); }
      out.bar = s.hd.buttons.every(e => seen.has(e)) + ' ' + seen.size + '/' + s.hd.buttons.length;
      D('down'); out.backGrid = s.zone === 'grid' || s.zone === 'cats';
      return out;
    });
    ok(N + ' — On Demand: categorie, griglia e pulsanti raggiungibili', vod.cats && vod.grid && vod.gridMove && /^true/.test(vod.bar) && vod.backGrid, JSON.stringify(vod));
    await p.evaluate(() => { const s = window.__app.router.current; s.setZone('grid'); });
    await key('ok');
    ok(N + ' — On Demand: OK apre la scheda', await wait(() => !!document.querySelector('.screen.detail .dbtns .btn'), 10000));
    await sleep(400);
    const dr = await bfs();
    ok(N + ' — Scheda: tutti gli elementi raggiungibili (' + dr.n + ')', !dr.miss.length, dr.miss.join(' · '));
    await key('back'); await sleep(300); await key('back'); await sleep(300);
    ok(N + ' — Indietro dalla scheda e da On Demand torna alla Home', await p.evaluate(() => window.__app.router.depth === 1));

    // ---- Preferiti (elenco: Giù scorre tutto, OK apre), Cerca (risultati e "Nuova ricerca"), Impostazioni
    await p.evaluate(() => window.__app.router.current.openFavs()); await sleep(600);
    const fv = await p.evaluate(() => { const A = window.__app, s = A.router.current, n = s.list.items.length; for (let i = 0; i < n + 2; i++) A.dispatch({ a: 'down' }); const last = s.list.sel; for (let i = 0; i < n + 2; i++) A.dispatch({ a: 'up' }); return { n: n, last: last, first: s.list.sel }; });
    ok(N + ' — Preferiti: Giù e Su percorrono tutto l\'elenco (' + fv.n + ')', fv.n > 0 && fv.last === fv.n - 1 && fv.first === 0, JSON.stringify(fv));
    await key('ok');
    ok(N + ' — Preferiti: OK guarda il canale', await wait(() => window.__app.router.current.isPlayer, 12000));
    await p.evaluate(() => { const A = window.__app; if (A.router.current.isPlayer) A.router.current._exit(); if (A.Mini.player) A.Mini.close(); A.router.home(); }); await sleep(400);
    await p.evaluate(() => window.__app.router.current.openSearch());
    await wait(() => !!document.querySelector('.modal-back input'), 8000); await sleep(200);
    await p.keyboard.type('numero'); await p.keyboard.press('Enter');
    await wait(() => document.querySelectorAll('.screen.search .sbody2 [data-f]').length > 3, 15000); await sleep(400);
    const sr = await bfs();
    ok(N + ' — Cerca: risultati e "Nuova ricerca" raggiungibili (' + sr.n + ')', !sr.miss.length && sr.n > 3, sr.miss.join(' · '));
    await p.evaluate(() => window.__app.router.home()); await sleep(300);
    await p.evaluate(() => window.__app.router.current.openSettings()); await sleep(600);
    const sets = await p.evaluate(() => {
      const A = window.__app, s = A.router.current, out = [];
      for (let i = 0; i < s.cats.length; i++) {
        s.show(i); const rows = [...s.panel.querySelectorAll('[data-f]')]; if (!rows.length) continue;
        A.nav.focus(rows[0]); const seen = new Set([rows[0]]);
        for (let k = 0; k < rows.length + 2; k++) { A.dispatch({ a: 'down' }); seen.add(A.nav.getFocus()); }
        const miss = rows.filter(r => !seen.has(r)).length; if (miss) out.push((s.cats[i].label || s.cats[i].id) + ': ' + miss + ' su ' + rows.length);
      }
      return out;
    });
    ok(N + ' — Impostazioni: tutte le voci di tutte le categorie raggiungibili con Giù', !sets.length, sets.join(' · '));
    await p.evaluate(() => window.__app.router.home()); await sleep(300);
  }

  // ---- Pannelli: la finestrella entra nel riquadro grande al posto della barra "In riproduzione"
  await p.setViewport({ width: 1920, height: 1080 });
  await setup('D');
  await p.evaluate(() => { const A = window.__app; A.router.current.playMeta(A.store.liveItems(1)[0]); });
  await wait(() => { const c = window.__app.router.current; return c.isPlayer && c.video.currentTime > 0.3; }, 15000);
  await key('back'); await sleep(900);
  const dk = await p.evaluate(() => { const m = document.querySelector('.screen.player.mini').getBoundingClientRect(), t = document.querySelector('.home .dhero').getBoundingClientRect(); return { same: Math.abs(m.left - t.left) < 2 && Math.abs(m.top - t.top) < 2 && Math.abs(m.width - t.width) < 2 && Math.abs(m.height - t.height) < 2, now: getComputedStyle(document.querySelector('.home .nowbox')).display, foc: window.__app.nav.getFocus() === document.querySelector('.home .dhero'), info: document.querySelector('.docki').textContent }; });
  ok('Pannelli: Indietro dal player = finestrella dentro il riquadro grande, niente barra "In riproduzione"', dk.same && dk.now === 'none' && dk.foc && /IN RIPRODUZIONE/.test(dk.info), JSON.stringify(dk));
  const tiles = await p.evaluate(() => [...document.querySelectorAll('.home .dtile')].map(e => Math.round(e.getBoundingClientRect().top)).join(','));
  await key('right'); ok('Pannelli: con la finestrella aperta si raggiungono le sezioni', /TV in diretta/.test(await foc()), await foc());
  await key('left'); await key('menu'); await sleep(300);
  ok('Pannelli: OK lungo sul riquadro = Schermo intero / Chiudi', await p.evaluate(() => /Chiudi la finestrella/.test((document.querySelector('.modal') || {}).textContent || '')));
  await key('back'); await sleep(200);
  await p.evaluate(() => window.__app.router.current.openVod('movie')); await sleep(1500);
  ok('Pannelli: fuori dalla Home la finestrella torna piccola nell\'angolo', await p.evaluate(() => { const m = document.querySelector('.screen.player.mini'); return !m.classList.contains('docked') && m.getBoundingClientRect().width < 700; }));
  await p.evaluate(() => window.__app.router.home()); await sleep(600);
  ok('Pannelli: tornando alla Home rientra nel riquadro', await p.evaluate(() => document.querySelector('.screen.player.mini').classList.contains('docked')));
  await key('ok'); await sleep(500);
  ok('Pannelli: OK sul riquadro = schermo intero', await p.evaluate(() => window.__app.router.current.isPlayer && !window.__app.router.current.mini));
  await key('back'); await sleep(800);
  await p.evaluate(() => window.__app.Mini.close()); await sleep(500);
  ok('Pannelli: chiusa la finestrella il riquadro torna com\'era', await p.evaluate(() => !document.querySelector('.home .dhero').classList.contains('docked') && !document.querySelector('.screen.player')));
  // copertine: la griglia On Demand cambia colonne
  const cols = {};
  for (const cs of ['M', 'L', 'XL']) {
    await p.evaluate(cs => { window.__app.store.settings().coverSize = cs; window.__app.applyUi(); window.__app.router.current.openVod('movie'); }, cs);
    await wait(() => document.querySelectorAll('.vod .cell').length > 1, 15000); await sleep(300);
    cols[cs] = await p.evaluate(() => window.__app.router.current.cols + ':' + Math.round(document.querySelector('.vod .cell').getBoundingClientRect().width));
    await p.evaluate(() => window.__app.router.home()); await sleep(300);
  }
  ok('Dimensione copertine: On Demand a 4, 3 e 2 colonne', cols.M.startsWith('4:') && cols.L.startsWith('3:') && cols.XL.startsWith('2:'), JSON.stringify(cols));
  // vecchi aspetti C ed E: si passa ai Pannelli
  await p.evaluate(() => { const s = window.__app.store; s.settings().layout = 'E'; s.save(true); });
  await p.reload(); await sleep(1000);
  ok('Chi aveva gli aspetti C o E passa ai Pannelli', await p.evaluate(() => window.__app.store.settings().layout === 'D' && !!document.querySelector('.home.skin-d')));
  console.log('Errori JS: ' + errs.length, errs.slice(0, 4));
  const fl = res.filter(x => !x).length; console.log('RISULTATO: ' + (res.length - fl) + '/' + res.length);
  await b.close(); process.exit(fl ? 1 : 0);
})().catch(e => { console.error('ERRORE TEST', e); process.exit(1); });
