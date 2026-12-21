// Home degli Aspetti C (Cinema), D (Pannelli), E (Guida): stessa logica e stesse righe della Home classica
// (home.js), disposte come nei mockup. Ogni costruttore riceve la HomeScreen, sostituisce hm.el e restituisce gli agganci:
// { hero(r, lv), favs(items), show(first), first(), dock(), noNow }
import { h, fmtClock } from '../core/util.js';
import * as store from '../core/store.js';
import * as nav from '../core/nav.js';
import { icon } from '../ui/icons.js';
import { img, setImg, hints } from '../ui/chrome.js';
import { Epg } from '../core/epg.js';
import { isReady } from '../core/session.js';
import { createSource } from '../sources/index.js';
import { Mini } from './player.js';
import { tr } from '../core/i18n.js';

const pct = r => { const p = r && store.getProgress(r.key); return p && p.dur ? Math.min(100, p.pos / p.dur * 100) : null; };
const left = r => { const p = r && store.getProgress(r.key); return p && p.dur > p.pos ? Math.max(1, Math.round((p.dur - p.pos) / 60)) + tr(' min rimasti') : ''; };
const join = a => a.filter(Boolean).join(' · ');
const btn = (ic, txt, fn, cls) => h('div', { class: 'btn' + (cls ? ' ' + cls : ''), 'data-f': 1, onclick: fn }, ic ? icon(ic) : null, h('span', { text: txt }));
const round = (ic, title, fn) => h('div', { class: 'xround', 'data-f': 1, title: title, onclick: fn }, icon(ic));

// cosa mettere in primo piano: da riprendere, poi La mia lista, poi l'ultimo canale, altrimenti un invito
function pick(hm, r, lv) {
  if (r) {
    const b = [['play', (store.getProgress(r.key) || {}).pos > 30 ? tr(' Riprendi').trim() : tr(' Guarda').trim(), () => hm.playMeta(r)]];
    if (r.kind === 'movie' || (r.kind === 'episode' && r.series)) b.push(['info', tr('Dettagli'), () => hm.openDetailOf(r)]);
    if (r.kind === 'episode' && r.series && !r.upnext) b.push(['next', tr('Prossimo episodio'), () => hm.playMeta(r, 1)]);
    return { kind: 'cont', label: r.upnext ? tr('PROSSIMO EPISODIO') : tr('RIPRENDI DA DOVE ERI RIMASTO'), title: r.name, sub: join([r.sub, left(r)]), pct: pct(r), img: r.poster || r.logo, btns: b, r: r };
  }
  const l = hm.listItems()[0];
  if (l) return { kind: 'list', label: tr('DALLA TUA LISTA'), title: l.name, sub: l.kind === 'series' ? tr('Serie TV') : 'Film', img: l.poster, btns: [['play', tr('Apri'), () => hm.openListItem(l)]], go: () => hm.openListItem(l) };
  if (lv) return { kind: 'live', label: tr('ULTIMO CANALE'), title: lv.name, sub: tr('TV in diretta'), logo: lv.logo, btns: [['play', tr(' Guarda').trim(), () => hm.playMeta(lv)], ['tv', tr('TV in diretta'), () => hm.openLive()]], go: () => hm.playMeta(lv) };
  return { kind: 'none', label: 'MAXENTA', title: tr('Cosa guardiamo stasera?'), sub: '', btns: [['tv', tr('TV in diretta'), () => hm.openLive()], ['film', 'Film', () => hm.openVod('movie')], ['series', tr('Serie TV'), () => hm.openVod('series')]], go: () => hm.openLive() };
}

// numero e programma in onda dei canali preferiti. Sorgente già aperta: subito. Xtream: elenco letto (dalla cache, o scaricato)
// qualche secondo dopo l'apertura della Home, poi la guida breve dei soli preferiti visibili, uno alla volta
let CI = null;
function chanInfo() { const act = store.activeSource(); return Promise.resolve(CI && act && CI.id === act.id ? CI : null); }
function warm(done) {
  const act = store.activeSource(); if (!act || (CI && CI.id === act.id) || warm.busy) return;
  if (!isReady(act.id) && act.type !== 'xtream') return;
  warm.busy = 1;
  setTimeout(() => {
    const src = createSource(act);
    src.live().then(live => {
      const by = {}; live.items.forEach(c => { by[c.id] = c; });
      CI = { id: act.id, n: live.items.length, by: by, src: src };
      done();
    }).catch(() => { }).then(() => { warm.busy = 0; });
  }, isReady(act.id) ? 0 : 2500);
}
function epgFor(list, done) {
  if (!CI || !CI.src.shortEpg) return;
  const q = list.map(r => CI.by[r.id]).filter(ch => ch && !Epg.list(ch) && !(ch._epgTry > Date.now() - 60000)).slice(0, 8);
  const next = () => { const ch = q.shift(); if (!ch) return; ch._epgTry = Date.now(); CI.src.shortEpg(ch, 3).then(l => { if (l && l.length) { Epg.setShort(ch, l); done(); } }).catch(() => { }).then(next); };
  next();
}
const nowOf = ch => { const nn = ch ? Epg.nowNext(ch) : null; return nn && nn.now ? nn.now : null; };

// ===================== C · Cinema =====================
function buildC(hm) {
  const pill = (txt, fn, cur) => h('div', { class: 'cpill' + (cur ? ' cur' : ''), 'data-f': 1, onclick: fn }, h('span', { text: txt }));
  const top = h('div', { class: 'cnav' }, h('div', { class: 'cbrand', text: 'MAXENTA' }),
    pill('Home', () => { }, true), pill(tr('TV in diretta'), () => hm.openLive()), pill('Film', () => hm.openVod('movie')), pill(tr('Serie TV'), () => hm.openVod('series')), pill('File', () => hm.openFiles()),
    h('div', { class: 'xfill' }),
    round('list', tr('Scegli la sorgente'), () => hm.srcBtn.click()), round('star', tr('Preferiti'), () => hm.openFavs()), round('search', tr('Cerca'), () => hm.openSearch()), round('gear', tr('Impostazioni'), () => hm.openSettings()));
  const main = h('div', { class: 'cmain', 'data-scroll': 1 }, hm.hero, hm.empty, hm.nowBox, hm.contHd, hm.cont, hm.listHd, hm.listRow, hm.favHd, hm.favRow, hm.liveHd, hm.liveRow, hm.fileHd, hm.fileRow);
  hm.el = h('div', { class: 'screen home skin-c' }, main, top, hints([['ok', tr('Apri')], ['menu', tr('Opzioni')], ['back', tr('Esci')]]));
  return {
    hero(r, lv) {
      const H = hm.hero, d = pick(hm, r, lv);
      H.innerHTML = ''; H.className = 'hero chero'; H.style.display = '';
      if (d.img) { const bg = img('hbgi'); setImg(bg, d.img); H.appendChild(h('div', { class: 'hbg' }, bg)); }
      else if (d.logo) { const lg = img('hlogoi'); setImg(lg, d.logo); H.appendChild(h('div', { class: 'hbg hbglogo' }, lg)); }
      H.appendChild(h('div', { class: 'hg', text: d.label }));
      H.appendChild(h('div', { class: 'hn', text: d.title }));
      if (d.sub) H.appendChild(h('div', { class: 'hs', text: d.sub }));
      if (d.pct != null) H.appendChild(h('div', { class: 'hbar2' }, h('div', { style: 'width:' + d.pct + '%' })));
      const bx = h('div', { class: 'hbtns' });
      d.btns.forEach((b, i) => bx.appendChild(btn(b[0], b[1], b[2], i ? '' : 'primary')));
      H.appendChild(bx);
      [].forEach.call(bx.children, b => { b.onfocusnav = () => { main.scrollTop = 0; }; });
    },
    first() { return hm.hero.querySelector('[data-f]'); }
  };
}

// ===================== D · Pannelli =====================
function buildD(hm) {
  const greet = h('div', { class: 'dgreet' });
  const sBox = h('div', { class: 'dsearch', 'data-f': 1, onclick: () => hm.openSearch() }, icon('search'), h('span', { text: tr('Cerca canali, film, serie…') }));
  const top = h('div', { class: 'dhead' }, h('div', { class: 'dbrand', text: 'MAXENTA' }), greet, h('div', { class: 'xfill' }), sBox,
    round('star', tr('Preferiti'), () => hm.openFavs()), round('list', tr('Scegli la sorgente'), () => hm.srcBtn.click()), round('gear', tr('Impostazioni'), () => hm.openSettings()));
  const tile = (cls, ic, t, fn) => { const s = h('div', { class: 'dts' }); const e = h('div', { class: 'dtile ' + cls, 'data-f': 1, onclick: fn }, icon(ic), h('div', { class: 'dtt' }, h('div', { class: 'dtn', text: t }), s)); e._s = s; return e; };
  const tLive = tile('dlive', 'tv', tr('TV in diretta'), () => hm.openLive()), tMov = tile('', 'film', 'Film', () => hm.openVod('movie')),
    tSer = tile('', 'series', tr('Serie TV'), () => hm.openVod('series')), tFil = tile('', 'folder', tr('File di rete'), () => hm.openFiles());
  const heroT = h('div', { class: 'dhero', 'data-f': 1 });
  const favT = h('div', { class: 'dpt' }), favBox = h('div', { class: 'dchips' });
  const favP = h('div', { class: 'dpanel dfav' }, favT, favBox);
  const bento = h('div', { class: 'dbento' }, heroT, h('div', { class: 'dtiles' }, tLive, tMov, tSer, tFil), favP);
  const main = h('div', { class: 'dmain', 'data-scroll': 1 }, bento, hm.empty, hm.nowBox,
    h('div', { class: 'dpanel dpr' }, hm.contHd, hm.cont), h('div', { class: 'dpanel dpr' }, hm.listHd, hm.listRow),
    h('div', { class: 'dpanel dpr' }, hm.liveHd, hm.liveRow), h('div', { class: 'dpanel dpr' }, hm.fileHd, hm.fileRow));
  hm.el = h('div', { class: 'screen home skin-d' }, top, main, hints([['ok', tr('Apri')], ['menu', tr('Opzioni')], ['back', tr('Esci')]]));
  // le righe vuote nascondono anche il loro pannello
  const panels = [].slice.call(main.querySelectorAll('.dpr'));
  const syncPanels = () => panels.forEach(p => { p.style.display = p.lastChild.style.display === 'none' || !p.lastChild.children.length ? 'none' : ''; });
  const clock = () => { const hh = new Date().getHours(); greet.textContent = (hh < 13 ? tr('Buongiorno') : hh < 18 ? tr('Buon pomeriggio') : tr('Buonasera')) + ' · ' + fmtClock(Date.now()); };
  setInterval(() => { if (document.body.contains(greet)) clock(); }, 30000);
  let favItems = [];
  const chips = async () => {
    const info = await chanInfo();
    favBox.innerHTML = '';
    let list = favItems, title = tr('Canali preferiti');
    if (!list.length) { list = store.liveItems(8); title = tr('Canali visti di recente'); }
    favT.textContent = title;
    if (!list.length) { favBox.appendChild(h('div', { class: 'dnone', text: tr('Aggiungi canali ai preferiti: OK lungo su un canale in TV in diretta') })); return; }
    list.slice(0, 12).forEach(r => {
      const ch = info && info.by[r.id], lg = img(); setImg(lg, r.logo);
      const c = h('div', { class: 'dchip', 'data-f': 1, onclick: () => (favItems.length ? hm.playFav(r) : hm.playMeta(r)) },
        ch && ch.num ? h('div', { class: 'dcn', text: String(ch.num) }) : h('div', { class: 'dcl' }, lg), h('div', { class: 'dcm', text: r.name }));
      if (favItems.length) c._fav = r; else c._meta = r;
      favBox.appendChild(c);
    });
  };
  return {
    hero(r, lv) {
      const d = pick(hm, r, lv);
      heroT.innerHTML = ''; heroT.className = 'dhero' + (d.img ? '' : ' noimg');
      if (d.img) { const bg = img(); setImg(bg, d.img); heroT.appendChild(h('div', { class: 'dhimg' }, bg)); }
      else if (d.logo) { const lg = img(); setImg(lg, d.logo); heroT.appendChild(h('div', { class: 'dhlogo' }, lg)); }
      const tx = h('div', { class: 'dhtx' }, h('div', { class: 'hg', text: d.kind === 'cont' ? tr('CONTINUA A GUARDARE') : d.label }), h('div', { class: 'hn', text: d.title }), d.sub ? h('div', { class: 'hs', text: d.sub }) : null);
      if (d.pct != null) tx.appendChild(h('div', { class: 'hbar2' }, h('div', { style: 'width:' + d.pct + '%' })));
      heroT.appendChild(tx);
      heroT.onclick = d.kind === 'cont' ? d.btns[0][2] : d.go;
      heroT._meta = d.r || null;
      // sottotitoli dei riquadri
      tLive._s.textContent = lv ? tr('Ultimo: ') + lv.name : tr('Canali e guida TV');
      tMov._s.textContent = tr('Catalogo film'); tSer._s.textContent = tr('Stagioni ed episodi');
      const nf = hm.fileTargets().length; tFil._s.textContent = nf ? nf + ' · ' + tr('NAS · cartelle · USB') : tr('NAS · cartelle · USB');
      syncPanels();
    },
    favs(items) { favItems = items; chips(); },
    show() {
      clock(); chips(); syncPanels();
      const sub = () => chanInfo().then(i => { if (i) tLive._s.textContent = i.n.toLocaleString() + tr(' canali') + (store.liveItems(1)[0] ? ' · ' + tr('Ultimo: ') + store.liveItems(1)[0].name : ''); });
      sub(); warm(() => { sub(); chips(); });
    },
    first() { return heroT; }
  };
}

// ===================== E · Guida =====================
function buildE(hm) {
  const tvLogo = img(), tvT1 = h('div', { class: 'et1' }), tvT2 = h('div', { class: 'et2' }), tvBar = h('div', { class: 'etbar' }, h('div'));
  const tv = h('div', { class: 'etv', 'data-f': 1 }, h('div', { class: 'etlogo' }, tvLogo), h('div', { class: 'etinfo' }, tvT1, tvT2, tvBar));
  const favT = h('div', { class: 'eft' }), favList = h('div', { class: 'eflist', 'data-scroll': 1 });
  const top = h('div', { class: 'etop' }, tv, h('div', { class: 'efav' }, favT, favList));
  const main = h('div', { class: 'emain', 'data-scroll': 1 }, hm.empty, hm.contHd, hm.cont, hm.listHd, hm.listRow, hm.liveHd, hm.liveRow, hm.fileHd, hm.fileRow);
  hm.el = h('div', { class: 'screen home skin-e' }, top, main, hints([['ok', tr('Apri')], ['menu', tr('Opzioni')], ['back', tr('Esci')]]));
  hm.nowBox.style.display = 'none';
  let lastLv = null, favItems = [];
  const paintTv = async () => {
    const m = Mini.player;
    tv.classList.toggle('playing', !!m);
    if (m) return; // la finestrella agganciata mostra da sé canale e programma
    const lv = lastLv, info = await chanInfo(), ch = lv && info && info.by[lv.id], now = nowOf(ch);
    setImg(tvLogo, lv ? lv.logo : '');
    const num = ch && ch.num ? String(ch.num) : '';
    tvT1.textContent = !lv ? tr('TV in diretta') + ' · ' + tr('OK per guardare') : now ? join([num, lv.name, tr('OK per guardare')]) : join([num, tr('ULTIMO CANALE VISTO').toLowerCase().replace(/^./, c => c.toUpperCase()), tr('OK per guardare')]);
    tvT2.textContent = now ? now[2] : lv ? lv.name : tr('Cosa guardiamo stasera?');
    tvBar.style.display = now ? '' : 'none';
    if (now) tvBar.firstChild.style.width = Math.max(0, Math.min(100, (Date.now() - now[0]) / (now[1] - now[0]) * 100)) + '%';
  };
  tv.onclick = () => { if (Mini.player) { Mini.unfocus(); Mini.player.expand(); } else if (lastLv) hm.playMeta(lastLv); else hm.openLive(); };
  const rows = async () => {
    const info = await chanInfo();
    let list = favItems, t = tr('Canali preferiti');
    if (!list.length) { list = store.liveItems(8); t = tr('Canali visti di recente'); }
    favT.textContent = t; favList.innerHTML = '';
    if (!list.length) { favList.appendChild(h('div', { class: 'dnone', text: tr('Aggiungi canali ai preferiti: OK lungo su un canale in TV in diretta') })); return; }
    list.forEach(r => {
      const ch = info && info.by[r.id], now = nowOf(ch), lg = img(); setImg(lg, r.logo);
      const e = h('div', { class: 'erow', 'data-f': 1, onclick: () => (favItems.length ? hm.playFav(r) : hm.playMeta(r)) },
        ch && ch.num ? h('div', { class: 'ern', text: String(ch.num) }) : h('div', { class: 'erl' }, lg),
        h('div', { class: 'ert' }, h('div', { class: 'ern2', text: r.name }), h('div', { class: 'ers', text: now ? tr('Ora: ') + now[2] : (ch && ch.group) || '' })));
      if (favItems.length) e._fav = r; else e._meta = r;
      favList.appendChild(e);
    });
  };
  return {
    noNow: true,
    hero(r, lv) { lastLv = lv || null; hm.hero.style.display = 'none'; paintTv(); },
    favs(items) { favItems = items; rows(); },
    show() {
      paintTv(); rows();
      const again = () => { paintTv(); rows(); };
      warm(() => { again(); epgFor((favItems.length ? favItems : store.liveItems(8)).concat(lastLv ? [lastLv] : []), again); });
      if (CI) epgFor((favItems.length ? favItems : store.liveItems(8)).concat(lastLv ? [lastLv] : []), again);
    },
    first() { return tv; },
    nowFocus() { return tv; },
    dock() { return tv; }
  };
}

export const SKINS = { C: buildC, D: buildD, E: buildE };
