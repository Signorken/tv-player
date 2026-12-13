// Prove 2.12: Aspetti C (Cinema), D (Pannelli), E (Guida) come nei mockup: disposizione delle schermate Home e TV in diretta,
// navigazione col telecomando, finestrella grande agganciata nella Home di E, Guida con anteprima.
const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const res = []; const ok = (n, c, x) => { res.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  — ' + x : '')); };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', env: Object.assign({}, process.env, { LANG: 'it_IT.UTF-8', LANGUAGE: 'it' }), args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1920, height: 1080 } });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const key = async (k, n) => { for (let i = 0; i < (n || 1); i++) { await p.keyboard.press(k); await sleep(170); } };
  const wait = (fn, ms) => p.waitForFunction(fn, { timeout: ms || 12000, polling: 100 }).then(() => true).catch(() => false);
  const foc = () => p.evaluate(() => { const f = document.querySelector('.focused'); if (!f) return ''; return f.className.split(' ').slice(0, 2).join('.') + '|' + (f.textContent || '').trim().slice(0, 24); });
  const R = sel => p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; }, sel);
  await p.goto('http://localhost:8787/app/'); await sleep(300);
  const setLay = async (l, theme) => {
    await p.evaluate(() => localStorage.clear());
    await p.evaluate((l, t) => {
      const s = window.__app.store, st = s.settings(); st.sounds = false; st.layout = l; st.theme = t || 'dark';
      s.addSource({ id: 'x1', type: 'xtream', name: 'Xtream', url: 'http://localhost:9100', user: 'u', pass: 'p', epgMode: 'short' }); s.setActive('x1');
      const d = s.get(), now = Date.now();
      d.recents = [1, 2, 3, 4].map(i => ({ key: 'x1|movie|80' + i, kind: 'movie', src: 'x1', id: '80' + i, name: 'Film numero ' + i, sub: 'Film', poster: 'http://localhost:9100/img/p' + i + '.jpg', t: now - i * 1000 }));
      d.recents.forEach(r => { d.progress[r.key] = { pos: 600, dur: 6000, t: now }; });
      [1, 2, 3].forEach(i => d.recents.push({ key: 'x1|live|' + i, kind: 'live', src: 'x1', id: String(i), name: 'Canale ' + i, logo: '', t: now - 9000 - i }));
      [1, 2, 3, 4, 5].forEach(i => { d.favorites['x1|live|' + i] = { kind: 'live', src: 'x1', id: String(i), name: 'Canale ' + i, logo: '', t: now + i }; });
      s.save(true);
    }, l, theme);
    await p.reload(); await sleep(1000);
  };

  // ================= C · Cinema
  await setLay('C');
  const pills = await p.evaluate(() => [...document.querySelectorAll('.home .cnav .cpill')].map(e => e.textContent));
  ok('C Home: menu a pillole Home, TV in diretta, Film, Serie TV, File accanto al nome', pills.join('|') === 'Home|TV in diretta|Film|Serie TV|File' && !!(await R('.home .cbrand')), pills.join('|'));
  ok('C Home: niente barra laterale né orologio centrale', await p.evaluate(() => getComputedStyle(document.getElementById('rail')).display === 'none' && getComputedStyle(document.getElementById('gclock')).display === 'none'));
  const bg = await R('.home .chero .hbg'), tl = await R('.home .chero .hn');
  ok('C Home: copertina a destra nei 2/3 superiori, titolo grande a sinistra', bg && bg.x > 600 && bg.x < 700 && bg.y === 0 && bg.h > 680 && tl && tl.x < 120 && tl.y > 180 && tl.y < 300, JSON.stringify({ bg, tl }));
  ok('C Home: pulsanti Riprendi e Dettagli', await p.evaluate(() => [...document.querySelectorAll('.home .hbtns .btn')].map(e => e.textContent.trim()).join('|') === 'Riprendi|Dettagli'));
  const cc = await R('.home .hd-cont + .contbox .ccard .cthumb');
  ok('C Home: "Continua a guardare" con riquadri 16:9 sotto al titolo', cc && Math.abs(cc.w / cc.h - 16 / 9) < 0.05 && cc.y > 680 && cc.y < 820, JSON.stringify(cc));
  ok('C Home: si parte da Riprendi', /Riprendi/.test(await foc()), await foc());
  await key('ArrowRight'); ok('C Home: accanto Dettagli', /Dettagli/.test(await foc()), await foc());
  await key('ArrowUp'); const cu = await foc();
  ok('C Home: Su porta al menu a pillole', /cpill/.test(cu), cu);
  await key('ArrowDown'); await key('ArrowDown'); const cd = await foc();
  ok('C Home: Giù scende alle locandine', /ccard/.test(cd), cd);
  await key('ArrowUp', 2); await key('ArrowLeft', 6); await key('ArrowRight'); const cp = await foc();
  ok('C Home: Destra sulle pillole porta a TV in diretta', /TV in diretta/.test(cp), cp);
  await key('Enter');
  ok('C TV in diretta: si apre', await wait(() => window.__app.router.current.loaded, 20000)); await sleep(1500);
  const pb = await R('.live.skin-c .cbg .pbox');
  ok('C TV in diretta: anteprima a tutto schermo', pb && pb.w === 1920 && pb.h === 1080, JSON.stringify(pb));
  const cards = await p.evaluate(() => [...document.querySelectorAll('.live .hcard')].filter(e => e.style.display !== 'none').map(e => Math.round(e.getBoundingClientRect().left)));
  ok('C TV in diretta: striscia orizzontale di canali in basso', cards.length >= 6 && cards.every((x, i) => !i || x > cards[i - 1]) && (await R('.live .hcard')).y > 740, cards.join(','));
  ok('C TV in diretta: programma in onda grande con IN ONDA', await wait(() => /Programma/.test(document.querySelector('.live .cptitle').textContent) && document.querySelector('.cbadge2').style.display !== 'none', 8000), await p.evaluate(() => document.querySelector('.live .cptitle').textContent));
  const s0 = await p.evaluate(() => window.__app.router.current.chs.sel);
  await key('ArrowRight', 3);
  ok('C TV in diretta: Destra scorre i canali', await p.evaluate(s0 => window.__app.router.current.chs.sel === s0 + 3, s0));
  await key('ArrowDown'); ok('C TV in diretta: Giù apre le categorie', await p.evaluate(() => document.querySelector('.live').classList.contains('catsopen')));
  await key('Escape'); await key('ArrowUp'); ok('C TV in diretta: Su porta al menu in alto', /cpill/.test(await foc()), await foc());
  await key('ArrowDown'); await key('Enter');
  ok('C TV in diretta: OK guarda il canale', await wait(() => window.__app.router.current.isPlayer, 10000));
  await p.evaluate(() => window.__app.router.current._exit()); await sleep(400);

  // ================= D · Pannelli
  await setLay('D', 'light');
  const hero = await R('.home .dhero'), t = await p.evaluate(() => [...document.querySelectorAll('.home .dtile')].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), e.querySelector('.dtn').textContent]; })), fav = await R('.home .dfav');
  ok('D Home: riquadro "Continua a guardare" grande a sinistra, 4 sezioni 2×2 a destra, preferiti sotto', hero && hero.w > 840 && hero.h > 540 && t.length === 4 && t[0][0] > hero.x + hero.w && t[1][1] === t[0][1] && t[2][1] > t[0][1] && fav.y > hero.y + hero.h && fav.w > 1700,
    JSON.stringify({ hero, t, fav }));
  ok('D Home: sezioni TV in diretta, Film, Serie TV, File di rete', t.map(x => x[2]).join('|') === 'TV in diretta|Film|Serie TV|File di rete');
  ok('D Home: saluto con l\'ora e casella di ricerca', await p.evaluate(() => /^(Buongiorno|Buon pomeriggio|Buonasera) · \d/.test(document.querySelector('.dgreet').textContent) && !!document.querySelector('.dsearch')));
  ok('D Home: tema chiaro', await p.evaluate(() => getComputedStyle(document.body).backgroundColor === 'rgb(242, 238, 243)'));
  ok('D Home: preferiti come schede con il numero del canale', await wait(() => document.querySelectorAll('.home .dchip .dcn').length === 5, 9000), await p.evaluate(() => document.querySelector('.dchips').textContent));
  ok('D Home: si parte dal riquadro grande', /dhero/.test(await foc()), await foc());
  await key('ArrowRight'); ok('D Home: Destra porta a TV in diretta', /TV in diretta/.test(await foc()), await foc());
  await key('ArrowDown'); ok('D Home: Giù a Serie TV', /Serie TV/.test(await foc()), await foc());
  await key('ArrowDown'); ok('D Home: poi ai preferiti', /dchip/.test(await foc()), await foc());
  await key('ArrowUp', 3); ok('D Home: Su fino alla ricerca', /dsearch|xround/.test(await foc()), await foc());
  await p.evaluate(() => window.__app.router.current.openLive());
  await wait(() => window.__app.router.current.loaded, 20000); await sleep(1200);
  const chips = await p.evaluate(() => [...document.querySelectorAll('.live .dchipc')].filter(e => e.style.display !== 'none').map(e => e.textContent));
  const lst = await R('.live .dlist'), pv = await R('.live .dprev'), inf = await R('.live .dinfo');
  ok('D TV in diretta: categorie a schede in alto', chips.length >= 4 && (await R('.live .dchipc')).y < 120, chips.join('|'));
  ok('D TV in diretta: elenco a sinistra, anteprima grande e ORA/DOPO a destra', lst.w < 680 && pv.x > lst.x + lst.w && pv.w > 1000 && inf.y > pv.y + pv.h - 2, JSON.stringify({ lst, pv, inf }));
  ok('D TV in diretta: righe con programma in onda', await wait(() => /Ora: /.test(document.querySelector('.live .chrow.focused .cnw').textContent), 8000));
  ok('D TV in diretta: ORA e DOPO compilati', await wait(() => /ORA · \d/.test(document.querySelector('.dil').textContent) && /DOPO · \d/.test(document.querySelectorAll('.dil')[1].textContent), 8000));
  await key('ArrowUp'); ok('D TV in diretta: Su dal primo canale va alle categorie', await p.evaluate(() => window.__app.router.current.zone === 'cats' && !!document.querySelector('.dchipc.focused')));
  const c0 = await p.evaluate(() => window.__app.router.current.catId);
  await key('ArrowRight'); ok('D TV in diretta: Destra cambia subito categoria', await p.evaluate(c0 => window.__app.router.current.catId !== c0, c0));
  await key('ArrowDown'); await key('ArrowRight'); ok('D TV in diretta: Destra dall\'elenco ai pulsanti Guida/Preferito', /Guida/.test(await foc()), await foc());
  await key('ArrowLeft'); ok('D TV in diretta: Sinistra torna ai canali', await p.evaluate(() => window.__app.router.current.zone === 'chs'));

  // ================= E · Guida
  await setLay('E');
  const rl = await p.evaluate(() => [...document.querySelectorAll('#rail .ri')].filter(e => e.style.display !== 'none').map(e => e.textContent));
  ok('E: barra stretta con MX e voci Home, Diretta, Guida, Film, Serie, File…', (await R('#rail')).w < 130 && rl.slice(0, 6).join('|') === 'Home|Diretta|Guida|Film|Serie|File' && /MX/.test(await p.evaluate(() => document.querySelector('.rname').textContent)), rl.join('|'));
  const tv = await R('.home .etv'), ef = await R('.home .efav');
  ok('E Home: riquadro TV grande in alto a sinistra, preferiti in colonna a destra', tv.w > 900 && tv.h > 500 && ef.x > tv.x + tv.w && ef.y <= tv.y + 20, JSON.stringify({ tv, ef }));
  ok('E Home: preferiti con numero e programma in onda', await wait(() => document.querySelectorAll('.home .erow .ern').length === 5 && /Ora: /.test(document.querySelector('.home .erow .ers').textContent), 10000));
  ok('E Home: riquadro con ultimo canale e programma in onda', await wait(() => /Programma/.test(document.querySelector('.home .et2').textContent), 10000), await p.evaluate(() => document.querySelector('.home .et2').textContent));
  ok('E Home: si parte dal riquadro TV', /etv/.test(await foc()), await foc());
  await key('Enter');
  ok('E Home: OK sul riquadro guarda il canale', await wait(() => { const c = window.__app.router.current; return c.isPlayer && c.video.currentTime > 0.2; }, 15000));
  await key('Escape'); await sleep(900);
  const dm = await R('.screen.player.mini'), tv2 = await R('.home .etv');
  ok('E Home: Indietro dal player = finestrella GRANDE agganciata al riquadro TV', dm && Math.abs(dm.x - tv2.x) < 3 && Math.abs(dm.w - tv2.w) < 3 && Math.abs(dm.h - tv2.h) < 3 && await p.evaluate(() => document.querySelector('.screen.player.mini').classList.contains('docked')), JSON.stringify({ dm, tv2 }));
  ok('E Home: la finestrella agganciata mostra canale e programma', await p.evaluate(() => /OK per schermo intero/.test(document.querySelector('.docki').textContent)));
  ok('E Home: il cursore è sul riquadro TV', /etv/.test(await foc()), await foc());
  await p.evaluate(() => window.__app.router.current.openFavs()); await sleep(600);
  const dm2 = await R('.screen.player.mini');
  ok('E: fuori dalla Home la finestrella torna piccola nell\'angolo', dm2.w < 700 && dm2.x > 1200 && await p.evaluate(() => !document.querySelector('.screen.player.mini').classList.contains('docked')), JSON.stringify(dm2));
  await key('Escape'); await sleep(600);
  ok('E: tornando alla Home si riaggancia', await p.evaluate(() => document.querySelector('.screen.player.mini').classList.contains('docked')));
  await p.evaluate(() => window.__app.router.current.focus && 0); await key('Enter'); await sleep(600);
  ok('E Home: OK sulla finestrella agganciata = schermo intero', await p.evaluate(() => window.__app.router.current.isPlayer && !window.__app.router.current.mini));
  await p.evaluate(() => window.__app.router.current._exit()); await sleep(400);
  await p.evaluate(() => window.__app.router.home()); await sleep(300);
  await key('ArrowLeft');
  for (let i = 0; i < 10; i++) { const tx = await p.evaluate(() => (document.querySelector('#rail .ri.focused') || {}).textContent || ''); if (tx === 'Guida') break; await key('ArrowDown'); }
  await key('Enter');
  ok('E: "Guida" apre la guida con anteprima e dettaglio in alto', await wait(() => document.querySelector('.screen.guide.skin-e') && document.querySelectorAll('.guide .grow').length > 3, 20000));
  const gp = await R('.guide .gpv'), gt = await R('.guide .gdt'), gg = await R('.guide .ggrid');
  ok('E Guida: anteprima a sinistra, titolo a destra, griglia sotto', gp.w > 640 && gt.x > gp.x + gp.w && gg.y > gp.y + gp.h, JSON.stringify({ gp, gt, gg }));
  ok('E Guida: voce Guida evidenziata nella barra', await p.evaluate(() => document.querySelector('#rail .ri.cur').textContent === 'Guida'));
  await key('Escape'); await sleep(400);
  ok('E: Indietro dalla guida torna alla Home', await p.evaluate(() => !!document.querySelector('.screen.home') && window.__app.router.depth === 1));

  // ================= 720p
  await p.setViewport({ width: 1280, height: 720 });
  await setLay('C');
  const n7 = await p.evaluate(() => { const a = [...document.querySelectorAll('.home .cnav > *')].map(e => e.getBoundingClientRect()); return a.every((r, i) => !i || r.left >= a[i - 1].right - 1) && a[a.length - 1].right <= innerWidth; });
  ok('C a 720p: menu in una riga dentro lo schermo', n7);
  await setLay('E');
  ok('E a 720p: tutte le voci della barra nello schermo', await p.evaluate(() => [...document.querySelectorAll('#rail .ri')].filter(e => e.style.display !== 'none').every(e => e.getBoundingClientRect().bottom <= innerHeight)));
  await setLay('D', 'light');
  ok('D a 720p: riquadri e preferiti dentro lo schermo', await p.evaluate(() => document.querySelector('.home .dfav').getBoundingClientRect().bottom <= innerHeight && document.querySelector('.home .dtile:last-child').getBoundingClientRect().right <= innerWidth));
  console.log('Errori JS: ' + errs.length, errs.slice(0, 4));
  const f = res.filter(x => !x).length; console.log('RISULTATO: ' + (res.length - f) + '/' + res.length);
  await b.close(); process.exit(f ? 1 : 0);
})().catch(e => { console.error('ERRORE TEST', e); process.exit(1); });
