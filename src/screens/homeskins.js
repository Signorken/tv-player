// Home dei Pannelli (aspetto predefinito, "Aspetto A" nelle impostazioni; valore interno D): stessa logica e stesse righe
// della Home classica (home.js), disposte a riquadri. Tutto in una schermata: riquadro grande da riprendere, quattro sezioni,
// e sotto le righe a schede (Continua a guardare, La mia lista, Canali preferiti, Canali recenti, File di rete).
// Il costruttore riceve la HomeScreen, sostituisce hm.el e restituisce gli agganci: { hero(r, lv), show(first), first() }
import { h, fmtClock } from '../core/util.js';
import * as store from '../core/store.js';
import { icon } from '../ui/icons.js';
import { img, setImg, hints } from '../ui/chrome.js';
import { isReady } from '../core/session.js';
import { createSource } from '../sources/index.js';
import { router } from '../core/router.js';
import { Rail } from '../ui/shell.js';
import { tr } from '../core/i18n.js';
import { Mini } from './player.js';

const pct = r => { const p = r && store.getProgress(r.key); return p && p.dur ? Math.min(100, p.pos / p.dur * 100) : null; };
const left = r => { const p = r && store.getProgress(r.key); return p && p.dur > p.pos ? Math.max(1, Math.round((p.dur - p.pos) / 60)) + tr(' min rimasti') : ''; };
const join = a => a.filter(Boolean).join(' · ');
const round = (ic, title, fn) => h('div', { class: 'xround', 'data-f': 1, title: title, onclick: fn }, icon(ic));

// cosa mettere in primo piano: da riprendere, poi La mia lista, poi l'ultimo canale, altrimenti un invito
function pick(hm, r, lv) {
  if (r) return { kind: 'cont', label: r.upnext ? tr('PROSSIMO EPISODIO') : tr('CONTINUA A GUARDARE'), title: r.name, sub: join([r.sub, left(r)]), pct: pct(r), img: r.poster || r.logo, go: () => hm.playMeta(r), r: r };
  const l = hm.listItems()[0];
  if (l) return { kind: 'list', label: tr('DALLA TUA LISTA'), title: l.name, sub: l.kind === 'series' ? tr('Serie TV') : 'Film', img: l.poster, go: () => hm.openListItem(l) };
  if (lv) return { kind: 'live', label: tr('ULTIMO CANALE'), title: lv.name, sub: tr('TV in diretta'), logo: lv.logo, go: () => hm.playMeta(lv) };
  return { kind: 'none', label: 'MAXENTA', title: tr('Cosa guardiamo stasera?'), sub: tr('TV in diretta'), go: () => hm.openLive() };
}

// numero di canali, solo se la sorgente è già stata aperta in questa sessione (niente scaricamenti dalla Home)
async function chanCount() {
  const act = store.activeSource(); if (!act || !isReady(act.id)) return 0;
  try { return (await createSource(act).live()).items.length; } catch (e) { return 0; }
}

function buildD(hm) {
  const greet = h('div', { class: 'dgreet' });
  const sBox = h('div', { class: 'dsearch', 'data-f': 1, onclick: () => hm.openSearch() }, icon('search'), h('span', { text: tr('Cerca canali, film, serie…') }));
  const top = h('div', { class: 'dhead' }, h('div', { class: 'dbrand', text: 'MAXENTA' }), greet, h('div', { class: 'xfill' }), sBox,
    round('star', tr('Preferiti'), () => hm.openFavs()), round('list', tr('Scegli la sorgente'), () => hm.srcBtn.click()), round('gear', tr('Impostazioni'), () => hm.openSettings()));
  const tile = (cls, ic, t, fn) => { const s = h('div', { class: 'dts' }); const e = h('div', { class: 'dtile ' + cls, 'data-f': 1, onclick: fn }, icon(ic), h('div', { class: 'dtt' }, h('div', { class: 'dtn', text: t }), s)); e._s = s; return e; };
  const tLive = tile('dlive', 'tv', tr('TV in diretta'), () => hm.openLive()), tMov = tile('', 'film', 'Film', () => hm.openVod('movie')),
    tSer = tile('', 'series', tr('Serie TV'), () => hm.openVod('series')), tFil = tile('', 'folder', tr('File di rete'), () => hm.openFiles());
  const heroT = h('div', { class: 'dhero', 'data-f': 1 });
  let go = null;
  heroT.onclick = () => { if (Mini.player) { Mini.unfocus(); Mini.player.expand(); } else if (go) go(); };
  const bento = h('div', { class: 'dbento' }, heroT, h('div', { class: 'dtiles' }, tLive, tMov, tSer, tFil));
  const panel = h('div', { class: 'dpanel drows' }, hm.rtabs, hm.rbox);
  const main = h('div', { class: 'dmain' }, hm.nowBox, hm.empty, bento, panel);
  hm.hmain = main;
  hm.el = h('div', { class: 'screen home skin-d' }, top, main, hints([['ok', tr('Apri')], ['menu', tr('Opzioni')], ['back', tr('Esci')]]));
  const clock = () => { const hh = new Date().getHours(); greet.textContent = (hh < 13 ? tr('Buongiorno') : hh < 18 ? tr('Buon pomeriggio') : tr('Buonasera')) + ' · ' + fmtClock(Date.now()); };
  setInterval(() => { if (document.body.contains(greet)) clock(); }, 30000);
  const subs = (lv, n) => {
    tLive._s.textContent = join([n ? n.toLocaleString() + tr(' canali') : '', lv ? tr('Ultimo: ') + lv.name : (n ? '' : tr('Canali e guida TV'))]);
    tMov._s.textContent = tr('Catalogo film'); tSer._s.textContent = tr('Stagioni ed episodi');
    const nf = hm.fileTargets().length; tFil._s.textContent = nf ? nf + ' · ' + tr('NAS · cartelle · USB') : tr('NAS · cartelle · USB');
  };
  return {
    hero(r, lv) {
      const d = pick(hm, r, lv);
      const foc = heroT.classList.contains('focused');
      heroT.innerHTML = ''; heroT.className = 'dhero' + (d.img ? '' : ' noimg') + (foc ? ' focused' : '');
      if (d.img) { const bg = img(); setImg(bg, d.img); heroT.appendChild(h('div', { class: 'dhimg' }, bg)); }
      else if (d.logo) { const lg = img(); setImg(lg, d.logo); heroT.appendChild(h('div', { class: 'dhlogo' }, lg)); }
      const tx = h('div', { class: 'dhtx' }, h('div', { class: 'hg', text: d.label }), h('div', { class: 'hn', text: d.title }), d.sub ? h('div', { class: 'hs', text: d.sub }) : null);
      if (d.pct != null) tx.appendChild(h('div', { class: 'hbar2' }, h('div', { style: 'width:' + d.pct + '%' })));
      heroT.appendChild(tx);
      go = d.go; heroT._meta = d.r || null;
      if (Mini.player && Mini.player._dock === heroT) heroT.classList.add('docked');
      subs(lv, 0);
    },
    // con la finestrella aperta il riquadro grande la ospita: OK = schermo intero, OK lungo = Schermo intero / Chiudi
    now() { if (router.current === hm && Rail.redock) Rail.redock(); },
    nowFocus() { return heroT; },
    dock() { return Mini.player ? heroT : null; },
    show() {
      clock();
      const lv = store.liveItems(1)[0];
      subs(lv, 0); chanCount().then(n => { if (n) subs(lv, n); });
    },
    first() { return heroT; }
  };
}

export const SKINS = { D: buildD };
