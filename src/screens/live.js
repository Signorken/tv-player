// TV in diretta: categorie | canali (con "ora in onda") | anteprima con guida programmi
import { h, debounce } from '../core/util.js';
import * as store from '../core/store.js';
import * as nav from '../core/nav.js';
import { router } from '../core/router.js';
import { Epg } from '../core/epg.js';
import { VList } from '../ui/vlist.js';
import { header, hints, remPx, img, setImg } from '../ui/chrome.js';
import { icon } from '../ui/icons.js';
import { promptText } from '../ui/keyboard.js';
import * as Modal from '../ui/modal.js';
import { Engine } from '../ui/engine.js';
import { liveOpts, showLoading, hideLoading } from '../core/session.js';
import { PlayerScreen, Mini } from './player.js';
import { Rail, skin, goSection } from '../ui/shell.js';
import { HStrip } from '../ui/hstrip.js';
import { fmtClock } from '../core/util.js';

import { isSportChannel } from '../core/sport.js';
import { tr } from '../core/i18n.js';
export class LiveScreen {
  constructor(src, opts) {
    this.src = src; this.opts = opts || {};
    this.railId = this.opts.sport ? 'sport' : 'live';
    this.zone = 'chs'; this.query = ''; this.catId = '__all';
    this.hd = header(this.opts.sport ? tr('Sport in diretta') : tr('TV in diretta'), src.name, [
      { icon: 'search', label: tr('Cerca'), onclick: () => this.search() },
      { icon: 'clock', label: tr('Guida TV'), onclick: () => this.openGuide() },
      { icon: 'list', label: tr('Categorie'), onclick: () => this.setZone('cats') },
      { icon: 'cloud', label: tr('Sorgente'), onclick: () => this.switchSource() }
    ]);
    const rh = () => Math.round(remPx() * 3.1);
    if (skin() === 'D') {
      this.cats = new HStrip({
        cardW: () => Math.round(remPx() * 8.6),
        build: () => h('div', { class: 'dchipc' }, h('span')),
        fill: (n, it) => { if (n._it === it) return; n._it = it; n.firstChild.textContent = it.name; },
        onChange: it => this.pickCat(it),
        onSelect: () => this.setZone('chs'),
        onEdge: d => { if (d === 'down') this.setZone('chs'); return true; }
      });
    } else this.cats = new VList({
      rowH: () => Math.round(remPx() * 2.9),
      build: () => h('div', { class: 'row crow' }, h('span', { class: 'rt' }), h('span', { class: 'rc' })),
      fill: (n, it) => { if (n._it === it) return; n._it = it; n.firstChild.textContent = it.name; n.lastChild.textContent = it.count != null ? it.count : ''; },
      onChange: it => this.pickCat(it),
      onSelect: () => this.setZone('chs'),
      onEdge: d => { if (d === 'right') { this.setZone('chs'); return true; } if (d === 'up') { this.setZone(skin() === 'C' ? 'chs' : 'bar'); return true; } if (d === 'left' && skin() !== 'C') Rail.enter(); return true; }
    });
    const SK = this.sk = skin();
    const chOpts = {
      fill: (n, ch) => this.fillChannel(n, ch),
      onChange: ch => this.onChannel(ch),
      onSelect: (ch, i) => this.play(i),
      onMenu: ch => this.channelMenu(ch)
    };
    if (SK === 'C') {
      // Aspetto C: striscia orizzontale in basso; Su = menu, Giù = categorie
      this.chs = new HStrip(Object.assign({
        cardW: () => Math.round(remPx() * 12.5),
        build: () => {
          const im = img(), r = h('div', { class: 'hcard' }, h('div', { class: 'hch' }, h('div', { class: 'lg' }, im), h('span', { class: 'cnum' })), h('div', { class: 'cn' }), h('div', { class: 'cnw' }));
          r._im = im; r._n = r.firstChild.lastChild; r._nm = r.children[1]; r._nw = r.children[2]; return r;
        },
        onEdge: d => { if (d === 'up') { this.setZone('bar'); return true; } if (d === 'down') { this.setZone('cats'); return true; } return true; }
      }, chOpts));
    } else {
      const rich = SK === 'D' || SK === 'E';
      this.chs = new VList(Object.assign({
        rowH: rich ? () => Math.round(remPx() * (SK === 'D' ? 4.1 : 3.6)) : rh,
        build: () => {
          const logo = h('div', { class: 'lg' }); const im = img(); logo.appendChild(im);
          const nm = h('div', { class: 'cn' }), nw = rich ? h('div', { class: 'cnw' }) : null;
          const star = icon('star', 'cstar');
          const r = h('div', { class: 'row chrow' }, h('span', { class: 'cnum' }), logo, h('div', { class: 'cmid' }, nm, nw), star);
          r._n = r.firstChild; r._im = im; r._nm = nm; r._nw = nw; r._star = star;
          return r;
        },
        onEdge: d => {
          if (SK === 'D') { if (d === 'up') { this.setZone('cats'); return true; } if (d === 'right') { this.setZone('bar'); return true; } if (d === 'down') Mini.focusFrom('down'); return true; }
          if (d === 'left') { this.setZone('cats'); return true; } if (d === 'up') { this.setZone('bar'); return true; } if (d === 'down') Mini.focusFrom('down'); return true;
        }
      }, chOpts));
    }
    this.epgV = 0;
    // pannello anteprima
    this.pv = h('video', { class: 'pvideo', muted: true, playsinline: true });
    this.pvLogo = img('pvlogo');
    this.pvBox = h('div', { class: 'pbox' }, this.pvLogo, this.pv);
    this.pvT = h('div', { class: 'pvt' }); this.pvS = h('div', { class: 'pvs' });
    this.prev = h('div', { class: 'pane prev' }, this.pvBox, this.pvT, this.pvS, h('div', { class: 'pvn', text: tr('OK: guarda · la guida programmi compare a canale aperto') }));
    // le categorie non occupano spazio: si aprono sopra l'elenco con Sinistra (o il pulsante Categorie)
    this.catLine = h('div', { class: 'chcat', onclick: () => this.setZone('cats') }, h('span', { class: 'chk', text: '◀' }), h('span', { class: 'chn' }), h('span', { class: 'chc' }));
    this.panes = h('div', { class: 'panes' },
      h('div', { class: 'pane cats' }, h('div', { class: 'cath', text: tr('Categorie') }), this.cats.el),
      h('div', { class: 'pane chs' }, this.catLine, h('div', { class: 'chbox' }, this.chs.el)), this.prev);
    this.status = h('div', { class: 'status' });
    this.barBtns = this.hd.buttons;
    if (SK === 'C') this.buildC(); else if (SK === 'D') this.buildD();
    else this.el = h('div', { class: 'screen live' }, this.hd.el, this.panes, hints([['ok', tr('Guarda')], ['menu', tr('Preferito / opzioni')], ['back', tr('Indietro')]]), this.status);
    this.updPrev = debounce(() => this.renderPreview(), 180);
    this.pvEngine = null; this.pvTimer = null;
    this.loaded = false;
  }

  async onShow(first) {
    if (first) {
      showLoading(tr('Caricamento canali…'), this.src.name);
      let live;
      try { live = await this.src.live(); } catch (e) { hideLoading(); Modal.toast(tr('Errore: ') + e.message, 5000); router.back(); return; }
      hideLoading();
      if (Epg.srcId !== this.src.id) Epg.reset();
      this.all = live.items; this.baseCats = live.cats;
      if (this.opts.sport) { this.all = this.all.filter(isSportChannel); const g = {}; this.all.forEach(c => { g[c.group] = (g[c.group] || 0) + 1; }); this.baseCats = this.baseCats.filter(c => g[c.id]).map(c => Object.assign({}, c, { count: g[c.id] })); }
      this.byGroup = {};
      this.all.forEach(c => { (this.byGroup[c.group] = this.byGroup[c.group] || []).push(c); c._k = c.name.toLowerCase(); });
      this.rebuildCats();
      this.loaded = true;
      this.setZone('chs');
      // posizione iniziale: ultimo canale visto
      const last = store.get().recents.filter(r => r.kind === 'live' && r.src === this.src.id)[0];
      const want = this.opts.playId || (last && last.id);
      if (want) { const idx = this.list.findIndex(c => c.id === want); if (idx >= 0) this.chs.select(idx, true); }
      this.chs.render(); this.cats.render();
      this.onChannel(this.chs.current());
      if (this.opts.playId) { const idx = this.list.findIndex(c => c.id === this.opts.playId); if (idx >= 0) this.play(idx); }
      // aperta dalla voce "Guida TV": si va subito alla guida (Indietro torna all'elenco dei canali)
      else if (this.opts.guide && this.all.length) this.openGuide();
    } else {
      this.chs.relayout(); this.cats.relayout();
      this.setZone(this.zone === 'bar' ? 'chs' : this.zone);
      this.chs.render();
    }
  }
  // Aspetto C: anteprima a tutto schermo, menu a pillole in alto, programma in onda, striscia dei canali in basso
  buildC() {
    const pill = (t, fn, cur) => h('div', { class: 'cpill' + (cur ? ' cur' : ''), 'data-f': 1, onclick: fn }, h('span', { text: t }));
    const rnd = (ic, t, fn) => h('div', { class: 'xround', 'data-f': 1, title: t, onclick: fn }, icon(ic));
    const bar = [pill('Home', () => router.home()), pill(this.opts.sport ? tr('Sport in diretta') : tr('TV in diretta'), () => this.setZone('chs'), true), pill('Film', () => goSection('movie')), pill(tr('Serie TV'), () => goSection('series')),
      rnd('search', tr('Cerca'), () => this.search()), rnd('clock', tr('Guida TV'), () => this.openGuide()), rnd('list', tr('Categorie'), () => this.setZone('cats')), rnd('cloud', tr('Sorgente'), () => this.switchSource())];
    this.barBtns = bar; this.barFirst = bar[1];
    const nav0 = h('div', { class: 'cnav' }, h('div', { class: 'cbrand', text: 'MAXENTA' }), bar[0], bar[1], bar[2], bar[3], h('div', { class: 'xfill' }), bar[4], bar[5], bar[6], bar[7]);
    this.ci = { badge: h('span', { class: 'cbadge2', text: tr('IN ONDA') }), meta: h('span', { class: 'cmeta' }), title: h('div', { class: 'cptitle' }), bar: h('div', { class: 'xbar' }, h('div')) };
    const info = h('div', { class: 'cinfo' }, h('div', { class: 'cil' }, this.ci.badge, this.ci.meta), this.ci.title, this.ci.bar);
    const strip = h('div', { class: 'cstrip' }, h('div', { class: 'csh' }, this.catLine, h('span', { class: 'chint', text: tr('◀▶ canali · ▼ categorie · OK guarda') })), this.chs.el);
    const cats = h('div', { class: 'pane cats' }, h('div', { class: 'cath', text: tr('Categorie') }), this.cats.el);
    this.el = h('div', { class: 'screen live skin-c' }, h('div', { class: 'cbg' }, this.pvBox), h('div', { class: 'cshade' }), nav0, info, strip, cats, this.status);
  }
  // Aspetto D: titolo e categorie a chip in alto, elenco a pannello a sinistra, anteprima grande e ORA/DOPO a destra
  buildD() {
    const b = (ic, t, fn) => h('div', { class: 'btn', 'data-f': 1, onclick: fn }, icon(ic), h('span', { text: t }));
    this.favBtn = b('star', tr('Preferito'), () => this.toggleFav());
    const btns = [b('clock', tr('Guida'), () => this.openGuide()), this.favBtn];
    this.barBtns = btns; this.barFirst = btns[0];
    this.di = { nowL: h('div', { class: 'dil' }), nowT: h('div', { class: 'dit' }), bar: h('div', { class: 'xbar' }, h('div')), nextL: h('div', { class: 'dil dim' }), nextT: h('div', { class: 'dit' }) };
    const info = h('div', { class: 'dinfo' }, h('div', { class: 'dib' }, this.di.nowL, this.di.nowT, this.di.bar), h('div', { class: 'dib' }, this.di.nextL, this.di.nextT), h('div', { class: 'dibtns' }, btns));
    const head = h('div', { class: 'dlhead' }, h('div', { class: 'xround dback', title: tr('Indietro'), onclick: () => router.back() }, icon('back')), h('div', { class: 'dlt', text: this.opts.sport ? tr('Sport in diretta') : tr('TV in diretta') }), h('div', { class: 'xfill' }), this.cats.el,
      h('div', { class: 'xround', title: tr('Cerca'), onclick: () => this.search() }, icon('search')), h('div', { class: 'xround', title: tr('Sorgente'), onclick: () => this.switchSource() }, icon('cloud')));
    this.el = h('div', { class: 'screen live skin-d' }, head,
      h('div', { class: 'dlbody' }, h('div', { class: 'dlist' }, this.catLine, h('div', { class: 'chbox' }, this.chs.el)), h('div', { class: 'drt' }, h('div', { class: 'dprev' }, this.pvBox), info)),
      hints([['ok', tr('Guarda')], ['menu', tr('Preferito / opzioni')], ['back', tr('Indietro')]]), this.status);
  }
  // programma in onda / successivo del canale scelto (C e D)
  renderInfo(ch) {
    const nn = ch ? Epg.nowNext(ch) : null, now = nn && nn.now, next = nn && nn.next;
    const prog = p => Math.max(0, Math.min(100, (Date.now() - p[0]) / (p[1] - p[0]) * 100)) + '%';
    if (this.ci) {
      this.ci.badge.style.display = now ? '' : 'none';
      this.ci.meta.textContent = ch ? [ch.num, ch.name, now ? fmtClock(now[0]) + ' – ' + fmtClock(now[1]) : ch.group].filter(Boolean).join(' · ') : '';
      this.ci.title.textContent = now ? now[2] : ch ? ch.name : '';
      this.ci.bar.style.display = now ? '' : 'none'; if (now) this.ci.bar.firstChild.style.width = prog(now);
    }
    if (this.di) {
      this.di.nowL.textContent = tr('ORA') + (now ? ' · ' + fmtClock(now[0]) : '');
      this.di.nowT.textContent = now ? now[2] : ch ? ch.name + (ch.group ? ' · ' + ch.group : '') : '';
      this.di.bar.style.display = now ? '' : 'none'; if (now) this.di.bar.firstChild.style.width = prog(now);
      this.di.nextL.textContent = tr('DOPO') + (next ? ' · ' + fmtClock(next[0]) : '');
      this.di.nextT.textContent = next ? next[2] : '—';
      if (ch) this.favBtn.lastChild.textContent = store.isFav(store.favKey(this.src.id, 'live', ch.id)) ? tr('Preferito ✓') : tr('Preferito');
    }
  }
  // guida breve del canale selezionato (Xtream), scaricata solo quando ci si ferma sul canale
  fetchEpg(ch) {
    if (!ch || Epg.list(ch) || !this.src.shortEpg || ch._epgTry > Date.now() - 60000) return;
    ch._epgTry = Date.now();
    this.src.shortEpg(ch, 4).then(l => {
      if (!l || !l.length) return;
      Epg.setShort(ch, l); this.epgV++;
      if (router.current === this && this.chs.current() === ch) { this.renderPreview(); this.chs.render(); }
    }).catch(() => { });
  }

  onHide() { this.stopPreview(); }
  destroy() { clearInterval(this._iv); clearTimeout(this.epT); this.stopPreview(); if (this.pvEngine) { this.pvEngine.destroy(); this.pvEngine = null; } }

  rebuildCats() {
    const favCount = this.all.filter(c => store.isFav(store.favKey(this.src.id, 'live', c.id))).length;
    if (this.sportN === undefined) this.sportN = this.opts.sport ? 0 : this.all.filter(isSportChannel).length;
    const cats = [{ id: '__fav', name: tr('Preferiti'), count: favCount }, { id: '__all', name: tr('Tutti i canali'), count: this.all.length }].concat(this.sportN ? [{ id: '__sport', name: 'Sport', count: this.sportN }] : [], this.baseCats);
    if (this.query) cats.unshift({ id: '__q', name: tr('Ricerca: ') + this.query, count: 0 });
    this.catList = cats;
    const keepIdx = Math.max(0, cats.findIndex(c => c.id === this.catId));
    this.cats.setItems(cats); this.cats.sel = keepIdx; this.cats.render();
    this.pickCat(cats[keepIdx], true);
  }

  pickCat(c, keepSel) {
    if (!c) return;
    this.catId = c.id;
    if (c.id === '__all') this.list = this.all;
    else if (c.id === '__sport') this.list = this.all.filter(isSportChannel);
    else if (c.id === '__fav') this.list = this.all.filter(ch => store.isFav(store.favKey(this.src.id, 'live', ch.id)));
    else if (c.id === '__q') { const q = this.query.toLowerCase(); this.list = this.all.filter(ch => ch._k.indexOf(q) >= 0); c.count = this.list.length; }
    else this.list = this.byGroup[c.id] || [];
    this.chs.setItems(this.list, false);
    this.catLine.children[1].textContent = c.name; this.catLine.children[2].textContent = this.list.length;
    this.onChannel(this.chs.current());
  }

  fillChannel(n, ch) {
    if (n._ch === ch && n._fv === store.favVer() && n._ev === this.epgV) return;
    n._ch = ch; n._fv = store.favVer(); n._ev = this.epgV;
    n._n.textContent = ch.num;
    n._nm.textContent = ch.name;
    setImg(n._im, ch.logo);
    if (n._nw) { const nn = Epg.nowNext(ch); n._nw.textContent = nn && nn.now ? tr('Ora: ') + nn.now[2] : (ch.group || ''); }
    if (n._star) n._star.style.display = store.isFav(store.favKey(this.src.id, 'live', ch.id)) ? '' : 'none';
  }

  // ---- zone / focus
  setZone(z) {
    const was = this.el.classList.contains('catsopen');
    this.zone = z;
    this.el.classList.toggle('catsopen', z === 'cats');
    if (z === 'cats' && !was) { this.cats.relayout(); this.cats.render(); }
    this.cats.setActive(z === 'cats'); this.chs.setActive(z === 'chs');
    if (z === 'bar') nav.focus(this.barFirst || this.barBtns[0]);
    else if (nav.getFocus() && this.hd.el.contains(nav.getFocus())) { nav.getFocus().classList.remove('focused'); }
  }

  onRailEnter() { this.cats.setActive(false); this.chs.setActive(false); }
  onRailExit() { this.setZone(this.zone === 'bar' ? 'chs' : this.zone); }
  onKey(a) {
    if (!this.loaded) return a.a === 'back' ? false : true;
    const k = a.a;
    if (this.zone === 'bar') {
      if (k === 'down' || (this.sk === 'D' && k === 'up')) { this.setZone('chs'); return true; }
      if (k === 'left' || k === 'right') { if (!nav.move(k) && this.sk === 'D' && k === 'left') this.setZone('chs'); return true; }
      if (k === 'ok') { nav.activate(); return true; }
    } else {
      if (k === 'guide') { this.openGuide(); return true; }
      if (k === 'red') { this.toggleFav(); return true; }
      if (k === 'green') { this.search(); return true; }
      if (k === 'yellow') { this.switchSource(); return true; }
      const vl = this.zone === 'cats' ? this.cats : this.chs;
      if (vl.handleKey(k, a.held)) return true;
    }
    if (k === 'back' && this.zone === 'cats') { this.setZone('chs'); return true; }
    if (k === 'back') { if (this.query) { this.query = ''; this.catId = '__all'; this.rebuildCats(); return true; } }
    return false;
  }

  // ---- azioni
  play(i) {
    this.stopPreview();
    router.push(new PlayerScreen(liveOpts(this.src, this.list, i, { onIndex: ix => { this.chs.select(ix, true); } })));
  }

  toggleFav() {
    const ch = this.chs.current(); if (!ch) return;
    const key = store.favKey(this.src.id, 'live', ch.id);
    const on = store.toggleFav(key, { kind: 'live', src: this.src.id, id: ch.id, name: ch.name, logo: ch.logo });
    Modal.toast(on ? '★ ' + ch.name + tr(' aggiunto ai preferiti') : ch.name + tr(' rimosso dai preferiti'), 1800);
    const fav = this.catList.find(c => c.id === '__fav'); if (fav) { fav.count += on ? 1 : -1; }
    if (this.catId === '__fav') this.pickCat(this.catList.find(c => c.id === '__fav'));
    this.cats.render(); this.chs.render();
  }

  async channelMenu(ch) {
    const key = store.favKey(this.src.id, 'live', ch.id);
    const r = await Modal.menu(ch.name, [
      { label: tr('Guarda ora'), value: 'play', icon: 'play' },
      { label: store.isFav(key) ? tr('Rimuovi dai preferiti') : tr('Aggiungi ai preferiti'), value: 'fav', icon: 'star' }]);
    if (r === 'play') this.play(this.chs.sel); else if (r === 'fav') this.toggleFav();
  }

  async search() {
    const q = await promptText({ title: tr('Cerca un canale'), value: this.query, quick: false, hint: tr('Cerca in tutti i canali di questa sorgente') });
    if (q === null) { this.setZone(this.zone === 'bar' ? 'chs' : this.zone); return; }
    this.query = q.trim();
    this.catId = this.query ? '__q' : '__all';
    this.rebuildCats();
    this.setZone('chs');
  }

  async openGuide() {
    const { GuideScreen } = await import('./guide.js');
    router.push(new GuideScreen(this.src, this.list && this.list.length ? this.list : this.all, this.chs.sel, ix => this.chs.select(ix, true)));
  }

  async switchSource() {
    const { chooseSource } = await import('./home.js');
    chooseSource(true);
  }

  // ---- anteprima
  onChannel(ch) {
    this.stopPreview();
    this.updPrev();
    if (this.sk === 'C' || this.sk === 'D' || this.sk === 'E') { clearTimeout(this.epT); this.epT = setTimeout(() => this.fetchEpg(this.chs.current()), 450); }
    const o = store.settings();
    if (o.previewVideo && ch && !document.body.classList.contains('lite')) {
      clearTimeout(this.pvTimer);
      this.pvTimer = setTimeout(() => this.startPreview(ch), 1400);
    }
  }

  renderPreview() {
    const ch = this.chs.current();
    if (!ch) { this.pvT.textContent = this.list && !this.list.length ? tr('Nessun canale') : ''; this.pvS.textContent = ''; setImg(this.pvLogo, ''); return; }
    setImg(this.pvLogo, ch.logo);
    this.pvT.textContent = ch.num + '  ' + ch.name;
    this.pvS.textContent = ch.group || '';
    if (this.ci || this.di) this.renderInfo(ch);
  }

  startPreview(ch) {
    if (router.current !== this) return;
    if (!this.pvEngine) { this.pvEngine = new Engine(this.pv); this.pvEngine.onPlaying = () => this.pv.classList.add('on'); }
    this.pvEngine.load(this.src.urlFor(ch, 'live'), { live: true, muted: true });
  }
  stopPreview() {
    clearTimeout(this.pvTimer);
    if (this.pvEngine) { this.pvEngine.stop(); }
    this.pv.classList.remove('on');
  }
}
