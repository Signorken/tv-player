// Elementi comuni a tutte le schermate: barra laterale (Aspetto A), orologio centrale, versione.
import { h, fmtClock, clockOpt } from '../core/util.js';
import * as store from '../core/store.js';
import * as nav from '../core/nav.js';
import { router } from '../core/router.js';
import { icon } from './icons.js';
import { Sel } from './sound.js';
import { tr } from '../core/i18n.js';
import { pruneLists } from './vlist.js';

export const VERSION = typeof __VERSION__ !== 'undefined' ? __VERSION__ : 'dev';

// voci della barra: id, icona, etichetta, azione (chiamata sulla Home)
const ITEMS = [
  ['home', 'home', 'Home', hm => { }],
  ['live', 'tv', tr('TV in diretta'), hm => hm.openLive()],
  ['ondemand', 'film', 'On Demand', hm => hm.openVod('movie', 'all')],
  ['files', 'folder', tr('File di rete'), hm => hm.openFiles()],
  ['favs', 'star', tr('Preferiti'), hm => hm.openFavs()],
  ['search', 'search', tr('Cerca'), hm => hm.openSearch()],
  ['set', 'gear', tr('Impostazioni'), hm => hm.openSettings()]
];
export const MENU = ITEMS.map(x => ({ id: x[0], icon: x[1], label: x[2], go: x[3] }));
// sezioni raggiungibili (anche come schermata all'avvio) senza una voce propria nel menu
const EXTRA = { movie: hm => hm.openVod('movie'), series: hm => hm.openVod('series'), sport: hm => hm.openSport(), guide: hm => hm.openGuideTV() };

// apre una sezione partendo sempre dalla Home (così Indietro riporta lì)
export function goSection(id) {
  router.home();
  const hm = router.current, it = MENU.find(m => m.id === id);
  if (hm && it) it.go(hm); else if (hm && EXTRA[id]) EXTRA[id](hm);
}

// aspetto scelto: A, B (classici), C Cinema, D Pannelli, E Guida. Si legge all'avvio: cambiarlo riavvia l'app
let SKIN = null;
export function skin() { if (SKIN) return SKIN; const l = store.settings().layout; return (SKIN = l && 'ABCDE'.indexOf(l) >= 0 ? l : 'A'); }
// barra di Aspetto E: voci brevi sotto le icone, Film e Serie separati, Guida con voce propria
const RAIL_E = [['home', 'home', 'Home'], ['live', 'tv', tr('Diretta')], ['guide', 'clock', tr('Guida')], ['movie', 'film', 'Film'], ['series', 'film', tr('Serie')],
  ['files', 'folder', 'File'], ['favs', 'star', tr('Preferiti')], ['search', 'search', tr('Cerca')], ['set', 'gear', tr('Impostazioni')]];

let rail = null, items = [], sel = 0, prev = null, clockEl = null;

export const Rail = {
  active: false,
  mini: null,      // funzione per tornare al player in finestrella (impostata dal player)
  // A ed E hanno la barra laterale; B, C e D i pulsanti in alto
  // A e B si scambiano anche senza riavvio (come prima); C, D ed E sono fissati all'avvio
  enabled() { const k = skin(); if (k === 'C' || k === 'D' || k === 'E') return k === 'E'; return store.settings().layout !== 'B'; },
  // entra nella barra (Sinistra dal primo elemento di una schermata)
  enter() {
    const s = router.current;
    if (!this.enabled() || !rail || !s || s.isPlayer) return false;
    prev = nav.getFocus(); if (prev) prev.classList.remove('focused');
    if (s.onRailEnter) s.onRailEnter();
    this.active = true;
    sel = Math.max(0, items.findIndex(e => e._id === (s.railId || 'home')));
    rail.classList.add('open');
    Sel.v++;
    this._paint();
    return true;
  },
  exit() {
    if (!this.active) return;
    this.active = false; rail.classList.remove('open'); this._paint();
    const s = router.current;
    if (s && s.onRailExit) s.onRailExit();
    else if (prev && document.body.contains(prev)) nav.focus(prev, true);
    else nav.focusFirst();
  },
  _paint() { items.forEach((e, i) => e.classList.toggle('focused', this.active && i === sel)); },
  onKey(a) {
    const k = a.a;
    if (k === 'up' || k === 'down') {
      let n = sel;
      do { n += k === 'down' ? 1 : -1; } while (n >= 0 && n < items.length && items[n].style.display === 'none');
      if (n >= 0 && n < items.length) { sel = n; Sel.v++; this._paint(); }
      return true;
    }
    if (k === 'right' || k === 'back') { this.exit(); return true; }
    if (k === 'ok') { const id = items[sel]._id; this.exit(); if (id === 'now') { if (this.miniMenu) this.miniMenu(); } else goSection(id); return true; }
    return true;
  },
  // evidenzia la sezione in cui ci si trova
  sync() {
    const s = router.current;
    // cambio schermata: la barra si richiude e la finestrella perde la selezione
    if (this.active) { this.active = false; if (rail) rail.classList.remove('open'); this._paint(); }
    if (this.onRoute) this.onRoute();
    document.body.classList.toggle('playing', !!(s && s.isPlayer));
    document.body.classList.toggle('athome', !!(s && s.el && s.el.classList.contains('home')));
    // schermate disegnate dagli Aspetti C/D/E: niente orologio centrale (non c'è spazio nei loro titoli)
    document.body.classList.toggle('noclock', !!(s && s.el && /\bskin-/.test(s.el.className)));
    if (this.redock) this.redock();
    if (!rail) return;
    const id = s && s.railId || 'home';
    items.forEach(e => e.classList.toggle('cur', e._id === id));
    const m = this.mini && this.mini();
    items[0].style.display = m ? '' : 'none';
    document.body.classList.toggle('athome', !!(s && s.el && s.el.classList.contains('home')));
    if (this.redock) this.redock();
    if (m) { const sp = items[0].lastChild; sp.innerHTML = ''; sp.appendChild(h('span', { class: 'mq' + (m.length > 13 ? ' run' : ''), text: m })); }
  }
};

function tick() { if (clockEl) clockEl.textContent = fmtClock(Date.now()); }

export function applyShell() {
  const s = store.settings();
  clockOpt.h12 = s.clock === '12';
  const k = skin();
  document.body.classList.toggle('layA', Rail.enabled());
  document.body.classList.toggle('layB', !Rail.enabled());
  ['C', 'D', 'E'].forEach(x => document.body.classList.toggle('sk' + x, k === x));
  if (rail) Rail.sync();
  tick();
}

export function initShell() {
  const list = h('div', { class: 'rlist' });
  const E = skin() === 'E';
  rail = h('div', { id: 'rail' }, h('div', { class: 'rhead' }, h('div', { class: 'rtx' }, h('div', { class: 'rname', text: E ? 'MX' : 'MAXENTA' }), h('div', { class: 'rver', text: 'v' + VERSION }))), list);
  const menu = E ? RAIL_E.map(x => ({ id: x[0], icon: x[1], label: x[2] })) : MENU;
  items = [{ id: 'now', icon: 'play', label: tr('In riproduzione') }].concat(menu).map(m => {
    const e = h('div', { class: 'ri' + (m.id === 'set' ? ' last' : '') + (m.id === 'now' ? ' now' : ''), onclick: () => { if (Rail.active) Rail.exit(); if (m.id === 'now') { if (Rail.expandMini) Rail.expandMini(); } else goSection(m.id); } }, icon(m.icon), h('span', { text: m.label }));
    e._id = m.id; list.appendChild(e); return e;
  });
  rail.addEventListener('mouseenter', () => { if (document.body.classList.contains('mouse')) rail.classList.add('open'); });
  rail.addEventListener('mouseleave', () => { if (!Rail.active) rail.classList.remove('open'); });
  clockEl = h('div', { id: 'gclock' });
  const ver = h('div', { id: 'ver', text: 'v' + VERSION });
  document.body.appendChild(rail); document.body.appendChild(clockEl); document.body.appendChild(ver);
  // aggiorna allo scoccare del minuto, poi ogni minuto
  const now = new Date();
  setTimeout(() => { tick(); setInterval(tick, 60000); }, (60 - now.getSeconds()) * 1000 + 50);
  applyShell();
  router.onChange = () => { Rail.sync(); pruneLists(); };
  Rail.sync();
}
