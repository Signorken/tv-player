// Prove 2.11: aspetti C (Cinema), D (Pannelli), E (Guida): disposizione, raggiungibilità col telecomando, voce Guida TV, cambio aspetto.
const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const res = []; const ok = (n, c, x) => { res.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  — ' + x : '')); };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', env: Object.assign({}, process.env, { LANG: 'it_IT.UTF-8', LANGUAGE: 'it' }), args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1920, height: 1080 } });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const key = async (k, n) => { for (let i = 0; i < (n || 1); i++) { await p.keyboard.press(k); await sleep(160); } };
  const wait = (fn, ms) => p.waitForFunction(fn, { timeout: ms || 12000, polling: 100 }).then(() => true).catch(() => false);
  const foc = () => p.evaluate(() => { const f = document.querySelector('.focused'); if (!f) return ''; const r = f.getBoundingClientRect(); return f.className.split(' ').slice(0, 3).join('.') + '|' + Math.round(r.left) + ',' + Math.round(r.top) + '|' + (f.textContent || '').trim().slice(0, 20); });
  await p.goto('http://localhost:8787/app/'); await sleep(300);
  await p.evaluate(() => localStorage.clear());
  await p.evaluate(() => {
    const s = window.__app.store; s.settings().sounds = false;
    s.addSource({ id: 'x1', type: 'xtream', name: 'Xtream', url: 'http://localhost:9100', user: 'u', pass: 'p', epgMode: 'short' }); s.setActive('x1');
    const d = s.get(), now = Date.now();
    d.recents = [1, 2, 3, 4].map(i => ({ key: 'x1|movie|80' + i, kind: 'movie', src: 'x1', id: '80' + i, name: 'Film numero ' + i, sub: 'Film', poster: 'http://localhost:9100/img/p' + i + '.jpg', t: now - i * 1000 }));
    d.recents.forEach(r => { d.progress[r.key] = { pos: 600, dur: 6000, t: now }; });
    [1, 2, 3].forEach(i => d.recents.push({ key: 'x1|live|' + i, kind: 'live', src: 'x1', id: String(i), name: 'Canale ' + i, logo: '', t: now - 9000 - i }));
    [1, 2, 3, 4, 5].forEach(i => { d.favorites['x1|live|' + i] = { kind: 'live', src: 'x1', id: String(i), name: 'Canale ' + i, logo: '', t: now }; });
    s.save(true);
  });
  const setLay = async (l, theme) => { await p.evaluate((l, t) => { const s = window.__app.store; s.settings().layout = l; s.settings().theme = t || 'dark'; s.save(true); }, l, theme); await p.reload(); await sleep(900); };

  // ---- C · Cinema
  await setLay('C');
  ok('C: pulsanti in alto, niente barra laterale, classe skC', await p.evaluate(() => document.body.classList.contains('skC') && document.body.classList.contains('layB') && getComputedStyle(document.getElementById('rail')).display === 'none'));
  const cGeo = await p.evaluate(() => { const t = [...document.querySelectorAll('.home .tile')].map(e => e.getBoundingClientRect()), sb = document.querySelector('.home .hbr').getBoundingClientRect(), br = document.querySelector('.home .brand').getBoundingClientRect(); return { n: t.length, top: Math.round(t[0].top), right: Math.round(t[t.length - 1].right), sbl: Math.round(sb.left), brr: Math.round(br.right), l0: Math.round(t[0].left) }; });
  ok('C: menu a pillole sulla riga del nome, senza sovrapporsi a nome e sorgente', cGeo.n === 6 && cGeo.top < 60 && cGeo.right < cGeo.sbl && cGeo.l0 > cGeo.brr, JSON.stringify(cGeo));
  ok('C: "Riprendi" in primo piano con copertina, sopra alle righe', await p.evaluate(() => { const h = document.querySelector('.home .hero'), c = document.querySelector('.home .hd-cont'), f = document.querySelector('.home .hd-fav'); return h.classList.contains('hasbg') && h.querySelector('.hbg img') && h.getBoundingClientRect().top < c.getBoundingClientRect().top && c.getBoundingClientRect().top < f.getBoundingClientRect().top; }));
  ok('C: si parte da "Riprendi"', /btn\.primary/.test(await foc()), await foc());
  await key('ArrowUp'); const cu = await foc();
  ok('C: Su porta al menu in alto', /tile/.test(cu), cu);
  await key('ArrowRight', 3); const cr = await foc();
  ok('C: Destra scorre le voci del menu', /tile/.test(cr) && /Preferiti/.test(cr), cr);
  await key('ArrowDown'); await key('ArrowDown'); const cd = await foc();
  ok('C: Giù dal menu scende al contenuto', /ccard/.test(cd), cd);
  const seen = {}; for (let i = 0; i < 6; i++) { await key('ArrowDown'); seen[(await foc()).split('|')[0]] = 1; }
  ok('C: Giù raggiunge le righe dei canali', Object.keys(seen).some(k => /lcard/.test(k)), Object.keys(seen).join(' '));
  ok('C: la riga raggiunta è visibile', await p.evaluate(() => { const r = document.querySelector('.focused').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));

  // ---- D · Pannelli
  await setLay('D');
  const dGeo = await p.evaluate(() => [...document.querySelectorAll('.home .tile')].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.height)]; }));
  ok('D: sei riquadri grandi affiancati dentro lo schermo', dGeo.length === 6 && dGeo[5][1] <= 1920 && dGeo.every(x => x[2] > 120), JSON.stringify(dGeo));
  ok('D: etichette dei riquadri sempre visibili', await p.evaluate(() => [...document.querySelectorAll('.home .tile .t1')].every(e => getComputedStyle(e).opacity === '1')));
  ok('D: si parte da TV in diretta', /TV in diretta/.test(await foc()), await foc());
  await key('ArrowDown'); const dd = await foc();
  ok('D: Giù porta a "Riprendi" nel pannello', /btn/.test(dd) && /Riprendi/.test(dd), dd);
  await key('ArrowDown'); ok('D: poi alle locandine', /ccard/.test(await foc()), await foc());
  await key('ArrowUp', 2); await key('ArrowRight', 5); const dl = await foc();
  ok('D: Destra arriva a Impostazioni', /Impostazioni/.test(dl), dl);
  await setLay('D', 'light');
  ok('D con tema chiaro: pannelli chiari, nessun errore', await p.evaluate(() => getComputedStyle(document.querySelector('.home .hero')).backgroundColor.indexOf('255, 255, 255') >= 0), await p.evaluate(() => getComputedStyle(document.querySelector('.home .hero')).backgroundColor));

  // ---- E · Guida
  await setLay('E');
  ok('E: barra laterale fissa con etichette', await p.evaluate(() => { const r = document.getElementById('rail'); return document.body.classList.contains('skE') && document.body.classList.contains('layA') && getComputedStyle(r).display === 'flex' && getComputedStyle(r.querySelector('.ri span')).opacity === '1'; }));
  ok('E: voce "Guida TV" presente solo in questo aspetto', await p.evaluate(() => [...document.querySelectorAll('#rail .ri')].some(e => /Guida TV/.test(e.textContent) && e.style.display !== 'none')));
  ok('E: in primo piano l\'ultimo canale visto, poi i preferiti', await p.evaluate(() => { const h = document.querySelector('.home .hero'); return h.classList.contains('hlive') && /Canale 1/.test(h.textContent) && h.getBoundingClientRect().top < document.querySelector('.home .hd-fav').getBoundingClientRect().top && document.querySelector('.home .hd-fav').getBoundingClientRect().top < document.querySelector('.home .hd-cont').getBoundingClientRect().top; }));
  ok('E: si parte da "Guarda"', /Guarda/.test(await foc()), await foc());
  await key('ArrowRight'); ok('E: accanto c\'è "Guida TV"', /Guida TV/.test(await foc()), await foc());
  await key('ArrowDown'); ok('E: Giù porta ai canali preferiti', /lcard/.test(await foc()), await foc());
  await key('ArrowLeft', 8); const el = await p.evaluate(() => document.querySelector('#rail .ri.focused') ? document.querySelector('#rail .ri.focused').textContent : '');
  ok('E: Sinistra entra nella barra', !!el, el);
  for (let i = 0; i < 8; i++) { const t = await p.evaluate(() => (document.querySelector('#rail .ri.focused') || {}).textContent || ''); if (/Guida TV/.test(t)) break; await key('ArrowDown'); }
  await key('Enter');
  ok('E: "Guida TV" dalla barra apre subito la guida a griglia', await wait(() => document.querySelector('.screen.guide') && document.querySelectorAll('.guide .grow').length > 3, 20000));
  await key('Escape'); await sleep(400);
  ok('E: Indietro dalla guida torna all\'elenco dei canali', await p.evaluate(() => !!document.querySelector('.screen.live') && !document.querySelector('.screen.guide')));
  await p.evaluate(() => window.__app.router.home()); await sleep(300);
  await key('Enter');
  ok('E: OK su "Guarda" apre l\'ultimo canale', await wait(() => window.__app.router.current.isPlayer, 10000));
  await p.evaluate(() => window.__app.router.current._exit()); await sleep(400);

  // ---- cambio aspetto senza ricaricare
  await p.evaluate(() => { window.__app.router.home(); window.__app.store.settings().layout = 'C'; window.__app.applyUi(); window.__app.router.current.refresh(); }); await sleep(300);
  ok('Cambio E→C senza ricaricare: barra nascosta, titolo con copertina', await p.evaluate(() => document.body.classList.contains('skC') && !document.body.classList.contains('skE') && getComputedStyle(document.getElementById('rail')).display === 'none' && document.querySelector('.home .hero').classList.contains('hasbg')));
  await p.evaluate(() => { window.__app.store.settings().layout = 'A'; window.__app.applyUi(); window.__app.router.current.refresh(); }); await sleep(300);
  ok('Ritorno ad A: aspetto classico (niente copertina, niente Guida TV nella barra)', await p.evaluate(() => !document.body.className.match(/\bsk[CDE]\b/) && !document.querySelector('.home .hero').classList.contains('hasbg') && [...document.querySelectorAll('#rail .ri')].every(e => !/Guida TV/.test(e.textContent) || e.style.display === 'none')));
  // 720p
  await p.setViewport({ width: 1280, height: 720 }); await setLay('C');
  const c7 = await p.evaluate(() => { const t = [...document.querySelectorAll('.home .tile')], sb = document.querySelector('.home .hbr').getBoundingClientRect(); return [Math.round(t[t.length - 1].getBoundingClientRect().right), Math.round(sb.left)]; });
  ok('C a 720p: il menu non tocca il pulsante della sorgente', c7[0] < c7[1], c7.join(' < '));
  await setLay('E');
  ok('E a 720p: nessuna voce della barra fuori schermo', await p.evaluate(() => [...document.querySelectorAll('#rail .ri')].filter(e => e.style.display !== 'none').every(e => e.getBoundingClientRect().bottom <= innerHeight)));
  console.log('Errori JS: ' + errs.length, errs.slice(0, 4));
  const f = res.filter(x => !x).length; console.log('RISULTATO: ' + (res.length - f) + '/' + res.length);
  await b.close(); process.exit(f ? 1 : 0);
})().catch(e => { console.error('ERRORE TEST', e); process.exit(1); });
