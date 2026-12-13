// Striscia orizzontale virtualizzata (canali in Aspetto C, categorie a chip in Aspetto D): solo i riquadri visibili nel DOM.
// Stessa interfaccia di VList per quello che serve alla TV in diretta: setItems, select, current, sel, render, relayout, setActive, handleKey.
import { h } from '../core/util.js';
import { Sel } from './sound.js';

export class HStrip {
  /** opts: { cardW(): px (riquadro + spazio), build(): node, fill(node,item,i), onChange, onSelect, onMenu, onEdge(dir) } */
  constructor(opts) {
    this.o = opts; this.items = []; this.sel = 0; this.start = 0; this.active = false; this.pool = [];
    this.inner = h('div', { class: 'hs-in' });
    this.el = h('div', { class: 'hs' }, this.inner);
  }
  measure() {
    const W = this.el.clientWidth; if (!W) return false;
    const cw = this.o.cardW();
    if (W === this._W && cw === this.cw && this.pool.length) return true;
    this._W = W; this.cw = cw;
    this.vis = Math.max(1, Math.floor((W + 4) / cw));
    while (this.pool.length < this.vis + 1) {
      const n = this.o.build(); n.style.position = 'absolute'; n.style.left = '0'; n.style.top = '0';
      n.addEventListener('click', () => { if (n._idx == null) return; this.select(n._idx); if (this.o.onSelect) this.o.onSelect(this.items[n._idx], n._idx); });
      this.inner.appendChild(n); this.pool.push(n);
    }
    return true;
  }
  setItems(items, keep) {
    this.items = items || [];
    if (!keep) { this.sel = 0; this.start = 0; } else if (this.sel >= this.items.length) this.sel = Math.max(0, this.items.length - 1);
    this.render();
  }
  setActive(a) { this.active = a; this.render(); }
  current() { return this.items[this.sel]; }
  select(i, silent) {
    if (!this.items.length) return;
    const ns = Math.max(0, Math.min(this.items.length - 1, i));
    if (ns !== this.sel) Sel.v++;
    this.sel = ns; this.render();
    if (!silent && this.o.onChange) this.o.onChange(this.items[this.sel], this.sel);
  }
  relayout() { this.render(); }
  render() {
    if (!this.measure()) return;
    const n = this.items.length, vis = this.vis;
    // la selezione resta in seconda posizione mentre si scorre (si vede il canale precedente)
    let st = this.start;
    if (this.sel < st + 1) st = this.sel - 1;
    if (this.sel > st + vis - 2) st = this.sel - vis + 2;
    st = Math.max(0, Math.min(st, Math.max(0, n - vis)));
    this.start = st;
    for (let i = 0; i < this.pool.length; i++) {
      const node = this.pool[i], idx = st + i;
      if (i >= vis || idx >= n) { if (!node._hid) { node._hid = true; node.style.display = 'none'; } node._idx = null; continue; }
      if (node._hid !== false) { node._hid = false; node.style.display = ''; }
      const tx = 'translateX(' + (i * this.cw) + 'px)';
      if (node._tx !== tx) { node._tx = tx; node.style.transform = tx; }
      this.o.fill(node, this.items[idx], idx);
      const on = this.active && idx === this.sel, isSel = idx === this.sel;
      if (node._on !== on) { node._on = on; node.classList.toggle('focused', on); }
      if (node._sel !== isSel) { node._sel = isSel; node.classList.toggle('sel', isSel); }
      node._idx = idx;
    }
  }
  handleKey(a, held) {
    const n = this.items.length, k = held > 2500 && n > 200 ? 4 : held > 1200 && n > 40 ? 2 : 1;
    if (a === 'right') { if (this.sel < n - 1) this.select(this.sel + k); else if (this.o.onEdge) this.o.onEdge('right'); return true; }
    if (a === 'left') { if (this.sel > 0) { this.select(this.sel - k); return true; } return this.o.onEdge ? !!this.o.onEdge('left') : false; }
    if (a === 'up' || a === 'down') return this.o.onEdge ? !!this.o.onEdge(a) : false;
    if (a === 'chdown' || a === 'pagedown') { this.select(this.sel + (this.vis || 5)); return true; }
    if (a === 'chup' || a === 'pageup') { this.select(this.sel - (this.vis || 5)); return true; }
    if (a === 'ok') { if (n && this.o.onSelect) this.o.onSelect(this.items[this.sel], this.sel); return true; }
    if (a === 'menu') { if (n && this.o.onMenu) this.o.onMenu(this.items[this.sel], this.sel); return true; }
    return false;
  }
}
