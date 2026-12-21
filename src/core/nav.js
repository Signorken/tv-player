// Navigazione spaziale leggera: sceglie l'elemento [data-f] più vicino nella direzione premuta.
import { Sel } from '../ui/sound.js';
let scope = document.body;
let current = null;

export function setScope(el) { scope = el || document.body; }
export function getScope() { return scope; }
export function getFocus() { return current; }

function visible(el) {
  if (el.hasAttribute('data-off')) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

export function focusables(root) {
  const list = (root || scope).querySelectorAll('[data-f]');
  const out = [];
  for (let i = 0; i < list.length; i++) if (visible(list[i])) out.push(list[i]);
  return out;
}

export function focus(el, noScroll) {
  if (current !== el) Sel.v++;
  if (!moving && current !== el) { memX = null; memY = null; last = null; }
  if (current && current !== el) current.classList.remove('focused');
  current = el || null;
  if (!el) return;
  el.classList.add('focused');
  if (!noScroll) ensureVisible(el);
  if (el.onfocusnav) el.onfocusnav();
}

// scorri il contenitore [data-scroll] più vicino per rendere visibile l'elemento
function ensureVisible(el) {
  const box = el.closest('[data-scroll]');
  if (!box) return;
  const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
  // margine: si lascia intravedere la riga/il riquadro successivo, così si capisce che c'è altro
  const my = Math.min(96, b.height * 0.12), mx = Math.min(80, b.width * 0.06);
  if (r.top < b.top + my) box.scrollTop -= (b.top + my - r.top);
  else if (r.bottom > b.bottom - my) box.scrollTop += (r.bottom - b.bottom + my);
  if (r.left < b.left + mx) box.scrollLeft -= (b.left + mx - r.left);
  else if (r.right > b.right - mx) box.scrollLeft += (r.right - b.right + mx);
}

export function focusFirst(root) {
  const f = focusables(root);
  if (f.length) { focus(f[0]); return f[0]; }
  return null;
}

// Memoria per una navigazione "prevedibile" col telecomando:
//  - colonna/riga di riferimento: scendendo fra righe con riquadri di larghezze diverse si resta sulla stessa verticale
//    (e lo stesso per destra/sinistra), invece di finire sull'elemento più vicino al bordo
//  - passo indietro: Su dopo Giù (o Sinistra dopo Destra) torna esattamente dove si era
let memX = null, memY = null, last = null, moving = false; // last = { dir, from, to }
const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };

export function move(dir) {
  const list = focusables();
  if (!list.length) return false;
  if (!current || list.indexOf(current) < 0) { focus(list[0]); return true; }
  // passo indietro verso l'elemento da cui si è appena arrivati
  if (last && last.to === current && last.dir === OPP[dir] && list.indexOf(last.from) >= 0) {
    const back = last.from; last = { dir: dir, from: current, to: back };
    keepMem(dir, back); moving = true; focus(back); moving = false; return true;
  }
  // uscite fisse di un gruppo (Su da una riga della Home = la sua scheda)
  const pg = current.parentNode;
  if (pg && pg._navOut && pg._navOut[dir]) { const e = pg._navOut[dir](); if (e && e !== current && list.indexOf(e) >= 0) { last = { dir: dir, from: current, to: e }; keepMem(dir, e); moving = true; focus(e); moving = false; return true; } }
  const c = current.getBoundingClientRect();
  const vert = dir === 'up' || dir === 'down';
  const cx = c.left + c.width / 2, cy = c.top + c.height / 2;
  // da un elemento molto largo (campo di un modulo, barra) si parte dal suo lato sinistro, come si legge
  if (vert && memX == null) memX = c.width > window.innerWidth * 0.3 ? c.left + 40 : cx;
  // da un elemento molto alto (riquadro grande dei Pannelli) si parte dalla sua parte alta
  if (!vert && memY == null) memY = c.height > window.innerHeight * 0.3 ? c.top + Math.min(c.height / 4, 80) : cy;
  const cand = [];
  let minPrim = Infinity;
  for (let i = 0; i < list.length; i++) {
    const el = list[i];
    if (el === current) continue;
    const r = el.getBoundingClientRect();
    let prim, sec;
    if (dir === 'right') { prim = r.left - c.right; if (r.left + r.width / 2 <= cx) continue; sec = gap(c.top, c.bottom, r.top, r.bottom); }
    else if (dir === 'left') { prim = c.left - r.right; if (r.left + r.width / 2 >= cx) continue; sec = gap(c.top, c.bottom, r.top, r.bottom); }
    else if (dir === 'down') { prim = r.top - c.bottom; if (r.top + r.height / 2 <= cy) continue; sec = gap(c.left, c.right, r.left, r.right); }
    else { prim = c.top - r.bottom; if (r.top + r.height / 2 >= cy) continue; sec = gap(c.left, c.right, r.left, r.right); }
    // Sinistra/Destra restano sulla stessa riga: dal primo elemento a sinistra si passa alla barra laterale
    if (!vert && sec > 0) continue;
    if (prim < -2) prim = 0; // sovrapposti
    cand.push({ el: el, r: r, prim: prim, sec: sec });
    if (prim < minPrim) minPrim = prim;
  }
  if (!cand.length) return false;
  let best = null, bestScore = Infinity;
  if (vert) {
    // la riga più vicina nella direzione premuta (tolleranza: metà altezza dell'elemento attuale),
    // e in quella riga l'elemento più vicino alla colonna di riferimento
    const tol = Math.max(8, c.height * 0.5);
    for (let i = 0; i < cand.length; i++) {
      const k = cand[i];
      if (k.prim > minPrim + tol) continue;
      const kx = k.r.left + k.r.width / 2;
      const inside = memX >= k.r.left && memX <= k.r.right ? 0 : 1;
      const score = k.prim * 0.5 + inside * 1000 + Math.abs(kx - memX);
      if (score < bestScore) { bestScore = score; best = k.el; }
    }
  } else {
    for (let i = 0; i < cand.length; i++) {
      const k = cand[i];
      const score = k.prim + Math.abs(k.r.top + k.r.height / 2 - memY) * 0.2;
      if (score < bestScore) { bestScore = score; best = k.el; }
    }
  }
  if (!best) return false;
  // gruppi con un punto d'ingresso (barra delle schede, riga della Home): entrandoci da fuori si arriva lì
  const grp = best.parentNode;
  if (grp && grp._navEnter && !grp.contains(current)) { const e = grp._navEnter(dir); if (e && e !== current && list.indexOf(e) >= 0) best = e; }
  last = { dir: dir, from: current, to: best };
  keepMem(dir, best);
  moving = true; focus(best); moving = false;
  return true;
}
// spostandosi in orizzontale cambia la colonna di riferimento (e viceversa)
function keepMem(dir, el) {
  const r = el.getBoundingClientRect();
  if (dir === 'left' || dir === 'right') { memX = r.left + r.width / 2; memY = null; }
  else { memY = r.top + r.height / 2; }
}

function gap(a1, a2, b1, b2) {
  if (b1 >= a2) return b1 - a2;
  if (a1 >= b2) return a1 - b2;
  return 0;
}

export function activate() {
  if (current && document.body.contains(current)) { current.click(); return true; }
  return false;
}
