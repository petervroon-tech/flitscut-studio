/* VroonCut Pro — gedeelde UI: staat, selectie, drag&drop, modals, menubalk, panelen */
(function () {
  'use strict';
  const VC = window.VC = window.VC || {};
  const el = VC.el;

  VC.state = {
    tool: 'select', skim: true, snap: true, pps: 40,
    sel: new Set(), selTrans: null, selAsset: null,
    focus: 'timeline', range: null, safe: false,
    tab: 'media', inspTab: 'video', clipboard: null, dragging: false, search: ''
  };
  const S = VC.state;

  /* ---------- selectie ---------- */
  VC.selIds = () => Array.from(S.sel).filter((id) => VC.project.clip(id));
  VC.selClips = () => VC.selIds().map((id) => VC.project.clip(id));
  VC.setSel = (ids, keepFocus) => {
    S.sel = new Set(ids || []);
    S.selTrans = null;
    if (!keepFocus) {
      if (S.focus !== 'timeline') { S.focus = 'timeline'; VC.engine && VC.engine.setContext('timeline'); }
    }
    VC.bus.emit('selection');
  };

  /* ---------- drag & drop (pointer-gebaseerd, werkt met muis en touch) ---------- */
  VC.dnd = {
    start(e, payload, label, onClick) {
      if (e.button != null && e.button > 0) return;
      const touch = e.pointerType === 'touch';
      const sx = e.clientX, sy = e.clientY;
      let started = false, dead = false, moved = false, timer = null;
      const ghost = VC.$('#dragGhost');
      const begin = (x, y) => {
        started = true; S.dragging = true;
        ghost.textContent = label; ghost.style.display = 'block';
        ghost.style.left = x + 'px'; ghost.style.top = y + 'px';
        document.body.classList.add('dragging');
        if (navigator.vibrate) { try { navigator.vibrate(12); } catch (err) { /* */ } }
      };
      const tmove = (ev) => { if (started) ev.preventDefault(); };
      const cleanup = () => {
        clearTimeout(timer);
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        window.removeEventListener('touchmove', tmove);
      };
      const move = (ev) => {
        const far = Math.hypot(ev.clientX - sx, ev.clientY - sy) > (touch ? 9 : 7);
        if (far) moved = true;
        if (!started) {
          if (touch) { if (far) { dead = true; cleanup(); } return; } // vinger schuift = scrollen
          if (far) begin(ev.clientX, ev.clientY);
          else return;
        }
        ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px';
        VC.bus.emit('dnd-move', { payload, x: ev.clientX, y: ev.clientY });
        ev.preventDefault();
      };
      const up = (ev) => {
        cleanup();
        if (dead) return;
        if (started) {
          ghost.style.display = 'none'; S.dragging = false;
          document.body.classList.remove('dragging');
          if (ev.type !== 'pointercancel') VC.bus.emit('dnd-drop', { payload, x: ev.clientX, y: ev.clientY });
          VC.bus.emit('dnd-end');
        } else if (onClick && ev.type === 'pointerup' && !moved) onClick(ev);
      };
      if (touch) {
        timer = setTimeout(() => { if (!dead && !moved) begin(sx, sy); }, 280);
        window.addEventListener('touchmove', tmove, { passive: false });
      }
      window.addEventListener('pointermove', move, { passive: false });
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    }
  };

  /* ---------- modal ---------- */
  VC.modal = function (opts) {
    const root = VC.$('#modalRoot');
    const api = {};
    const bg = el('div', { class: 'modal-bg' });
    const btns = (opts.buttons || [{ label: 'Sluit', primary: true }]).map((b) => el('button', {
      class: 'btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : ''), text: b.label,
      onclick: () => { if (b.action && b.action(api) === false) return; if (!b.keep) api.close(); }
    }));
    const m = el('div', { class: 'modal' + (opts.wide ? ' wide' : '') },
      el('h2', { text: opts.title || '' }),
      el('div', { class: 'mb' }, opts.body),
      el('div', { class: 'mf' }, btns));
    bg.appendChild(m);
    bg.addEventListener('pointerdown', (e) => { if (e.target === bg && !opts.sticky) api.close(); });
    api.el = m; api.bg = bg;
    api.close = () => { bg.remove(); if (opts.onClose) opts.onClose(); };
    root.appendChild(bg);
    return api;
  };

  VC.confirm = (title, text, okLabel, onOk) => VC.modal({
    title, body: el('p', { text }),
    buttons: [{ label: 'Annuleer' }, { label: okLabel || 'OK', primary: true, action: () => { onOk(); } }]
  });

  /* ---------- menubalk ---------- */
  VC.Menu = {
    openIdx: -1, dd: null, defs: [],
    build(defs) {
      this.defs = defs;
      const host = VC.$('#menus');
      host.innerHTML = '';
      defs.forEach((d, i) => {
        const it = el('div', { class: 'menu-item', text: d.label });
        it.addEventListener('pointerdown', (e) => { e.preventDefault(); this.openIdx === i ? this.close() : this.open(i, it); });
        it.addEventListener('pointerenter', () => { if (this.openIdx >= 0 && this.openIdx !== i) this.open(i, it); });
        host.appendChild(it);
      });
      window.addEventListener('pointerdown', (e) => {
        if (this.dd && !this.dd.contains(e.target) && !e.target.closest('.menu-item') && !e.target.closest('.brand')) this.close();
      });
      window.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.close(); });
    },
    open(i, anchor) {
      this.close(true);
      this.openIdx = i;
      anchor.classList.add('open');
      const dd = el('div', { class: 'dropdown' });
      this.defs[i].items.forEach((it) => {
        if (it === 'sep') { dd.appendChild(el('div', { class: 'dd-sep' })); return; }
        const dis = it.enabled ? !it.enabled() : false;
        const row = el('div', { class: 'dd-row' + (dis ? ' disabled' : '') }, el('span', { text: it.label }), el('span', { class: 'sc', text: it.sc || '' }));
        row.addEventListener('pointerup', (e) => {
          e.preventDefault(); this.close();
          const f = typeof it.cmd === 'function' ? it.cmd : VC.cmd[it.cmd];
          if (f) f.apply(VC.cmd, it.args || []);
        });
        dd.appendChild(row);
      });
      document.body.appendChild(dd);
      const r = anchor.getBoundingClientRect();
      dd.style.left = Math.min(r.left, window.innerWidth - 250) + 'px';
      dd.style.top = r.bottom + 1 + 'px';
      this.dd = dd;
    },
    close(keepIdx) {
      if (this.dd) { this.dd.remove(); this.dd = null; }
      VC.$$('.menu-item.open').forEach((x) => x.classList.remove('open'));
      if (!keepIdx) this.openIdx = -1;
    }
  };

  /* ---------- panelen: tabs, tonen/verbergen, splitter ---------- */
  VC.Panels = {
    init() {
      VC.$$('#panelTabs button').forEach((b) => b.addEventListener('click', () => this.setTab(b.dataset.tab)));
      VC.$('#btnTogBrowser').addEventListener('click', () => this.toggle('browser'));
      VC.$('#btnTogInspector').addEventListener('click', () => this.toggle('insp'));
      VC.$('#brandBtn').addEventListener('click', () => VC.cmd.about());
      VC.$('#drawerBack').addEventListener('pointerdown', () => this.closeDrawers());
      if ('ontouchstart' in window || navigator.maxTouchPoints > 0) document.body.classList.add('touch');

      // splitter
      const sp = VC.$('#splitter');
      sp.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const y0 = e.clientY, h0 = VC.$('#timelinePanel').getBoundingClientRect().height;
        const mv = (ev) => {
          const h = VC.clamp(h0 + (y0 - ev.clientY), 130, window.innerHeight - 300);
          document.documentElement.style.setProperty('--tlh', h + 'px');
          VC.bus.emit('layout');
        };
        const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
      });
      window.addEventListener('resize', () => VC.bus.emit('layout'));
    },
    setTab(tab) {
      S.tab = tab;
      VC.$$('#panelTabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
      document.body.classList.remove('hide-browser');
      if (window.innerWidth <= 900) document.body.classList.add('open-browser');
      VC.bus.emit('tab');
    },
    toggle(which) {
      const mobile = window.innerWidth <= 900;
      if (mobile) {
        const cls = which === 'browser' ? 'open-browser' : 'open-insp';
        const other = which === 'browser' ? 'open-insp' : 'open-browser';
        document.body.classList.remove(other);
        document.body.classList.toggle(cls);
      } else {
        document.body.classList.toggle(which === 'browser' ? 'hide-browser' : 'hide-insp');
      }
      VC.bus.emit('layout');
    },
    closeDrawers() { document.body.classList.remove('open-browser', 'open-insp'); }
  };

  /* ---------- generieke slider-rij voor inspector ---------- */
  VC.sliderRow = function (label, opts) {
    // opts: {get, set(v), min, max, step, def, cls, kf:{state(),toggle(),reset()}}
    const cur = opts.get();
    const rng = el('input', { type: 'range', min: opts.min, max: opts.max, step: opts.step || 1, value: cur, class: opts.cls || '' });
    const num = el('input', { type: 'number', min: opts.min, max: opts.max, step: opts.step || 1, value: +(+cur).toFixed(2) });
    const rs = el('span', { class: 'rs', title: 'Herstel', text: '↺' });
    let kfBtn = null;
    const refreshKf = () => {
      if (!kfBtn) return;
      const s = opts.kf.state();
      kfBtn.textContent = s === 2 ? '◆' : '◇';
      kfBtn.className = 'kf' + (s === 2 ? ' on' : (s === 1 ? ' anim' : ''));
    };
    if (opts.kf) {
      kfBtn = el('button', { class: 'kf', title: 'Keyframe op de afspeelkop plaatsen/verwijderen' });
      kfBtn.addEventListener('click', () => { opts.kf.toggle(); refreshKf(); });
      refreshKf();
    }
    const apply = (v, fromNum) => {
      v = parseFloat(v);
      if (isNaN(v)) return;
      v = VC.clamp(v, opts.min, opts.max);
      opts.set(v);
      if (fromNum) rng.value = v; else num.value = +v.toFixed(2);
      refreshKf();
    };
    rng.addEventListener('input', () => apply(rng.value, false));
    num.addEventListener('change', () => apply(num.value, true));
    rs.addEventListener('click', () => {
      if (opts.kf && opts.kf.reset) opts.kf.reset(); else apply(opts.def, true);
      rng.value = opts.def; num.value = opts.def; refreshKf();
    });
    return el('div', { class: 'row' }, el('span', { class: 'lb' }, kfBtn, label), rng, num, rs);
  };
})();
