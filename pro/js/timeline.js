/* VroonCut Pro — magnetische tijdlijn (DOM-gebaseerd, muis + touch) */
(function () {
  'use strict';
  const VC = window.VC = window.VC || {};
  const el = VC.el, S = VC.state, clamp = VC.clamp;
  const RULER = 22, HP = 78, HV = 40, HA = 38, PADR = 420;

  const ICON = { video: '▶︎', image: '▣', audio: '♪', title: 'T', generator: '▦' };

  VC.Timeline = {
    top: {}, h: {}, _drag: null,

    init() {
      this.scroll = VC.$('#tlScroll');
      this.content = VC.$('#tlContent');
      const c = this.content;
      this.rulerEl = el('div', { class: 'tl-ruler' });
      this.lanesEl = el('div', { style: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 } });
      this.clipsEl = el('div', { style: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 } });
      this.rangeEl = el('div', { class: 'tl-range' });
      this.insEl = el('div', { class: 'tl-ins' });
      this.snapEl = el('div', { class: 'tl-snapline' });
      this.skimEl = el('div', { class: 'tl-skim' });
      this.phEl = el('div', { class: 'tl-playhead' });
      c.append(this.rulerEl, this.lanesEl, this.clipsEl, this.rangeEl, this.insEl, this.snapEl, this.skimEl, this.phEl);

      VC.bus.on('project', () => this.render());
      VC.bus.on('selection', () => this.render());
      VC.bus.on('asset', () => this.render());
      VC.bus.on('layout', () => this.render());
      VC.bus.on('dnd-move', (d) => this.dndMove(d));
      VC.bus.on('dnd-drop', (d) => this.dndDrop(d));
      VC.bus.on('dnd-end', () => this.clearDrop());
      VC.bus.on('range', () => this.updateRange());
      VC.bus.on('zoom', () => this.render());

      c.addEventListener('pointerdown', (e) => this.onDown(e));
      this.scroll.addEventListener('pointermove', (e) => this.onHover(e));
      this.scroll.addEventListener('pointerleave', () => this.endSkim());
      this.scroll.addEventListener('wheel', (e) => {
        if (e.ctrlKey || e.metaKey) { e.preventDefault(); this.zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX); }
      }, { passive: false });
      c.addEventListener('dblclick', (e) => this.onDbl(e));
      this.render();
    },

    /* ---------- hulpfuncties ---------- */
    timeAtX(cx) { return Math.max(0, (cx - this.content.getBoundingClientRect().left) / S.pps); },
    laneAtY(cy) {
      const y = cy - this.content.getBoundingClientRect().top;
      for (const k in this.top) if (y >= this.top[k] && y < this.top[k] + this.h[k]) return +k;
      return null;
    },
    inView(x, y) {
      const r = this.scroll.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    },
    snap(t, exclude) {
      if (!S.snap) { this.snapEl.style.display = 'none'; return t; }
      const P = VC.project, ex = new Set(exclude || []);
      const pts = [0, VC.engine.time];
      P.clips.forEach((c) => { if (!ex.has(c.id)) { pts.push(c.start, c.start + c.duration); } });
      P.markers.forEach((m) => pts.push(m.t));
      let best = null, bd = 9 / S.pps;
      for (const p of pts) { const d = Math.abs(p - t); if (d < bd) { bd = d; best = p; } }
      if (best != null) { this.snapEl.style.display = 'block'; this.snapEl.style.left = best * S.pps + 'px'; return best; }
      this.snapEl.style.display = 'none';
      return t;
    },
    hideSnap() { this.snapEl.style.display = 'none'; },

    setPps(v, anchorClientX) {
      const old = S.pps;
      S.pps = clamp(v, 2, 600);
      const r = this.scroll.getBoundingClientRect();
      const ax = anchorClientX != null ? anchorClientX - r.left : r.width / 2;
      const tAnchor = (this.scroll.scrollLeft + ax) / old;
      this._pendingScroll = tAnchor * S.pps - ax;
      const slider = VC.$('#zoomSlider');
      slider.value = Math.round(Math.log(S.pps / 2) / Math.log(300) * 100);
      this._render();
      this.scroll.scrollLeft = Math.max(0, this._pendingScroll);
    },
    zoomBy(f, ax) { this.setPps(S.pps * f, ax); },
    zoomFit() {
      const dur = Math.max(1, VC.project.duration());
      this.setPps((this.scroll.clientWidth - 80) / dur);
      this.scroll.scrollLeft = 0;
    },

    /* ---------- render ---------- */
    render() {
      if (this._raf) return;
      this._raf = requestAnimationFrame(() => { this._raf = 0; this._render(); });
    },

    _render() {
      const P = VC.project, pps = S.pps;
      let maxV = 0, maxA = 0;
      P.clips.forEach((c) => { if (c.lane > 0) maxV = Math.max(maxV, c.lane); else if (c.lane < 0) maxA = Math.max(maxA, -c.lane); });
      const nV = clamp(maxV + 1, 1, 3), nA = clamp(maxA + 1, 1, 3);
      const top = {}, h = {};
      let y = RULER;
      for (let n = nV; n >= 1; n--) { top[n] = y; h[n] = HV; y += HV; }
      top[0] = y; h[0] = HP; y += HP;
      for (let n = 1; n <= nA; n++) { top[-n] = y; h[-n] = HA; y += HA; }
      this.top = top; this.h = h;
      const dur = P.duration();
      const W = Math.max(this.scroll.clientWidth, Math.ceil(dur * pps + PADR));
      this.content.style.width = W + 'px';
      this.content.style.height = Math.max(y + 20, this.scroll.clientHeight) + 'px';
      this.rulerEl.style.width = W + 'px';

      this.renderRuler(W, dur);

      this.lanesEl.innerHTML = '';
      Object.keys(top).map(Number).sort((a, b) => b - a).forEach((k) => {
        const lab = k === 0 ? '' : (k > 0 ? 'V' + k : 'A' + (-k));
        const ln = el('div', { class: 'lane' + (k === 0 ? ' p' : ''), 'data-lane': k, style: { top: top[k] + 'px', height: h[k] + 'px' } },
          lab ? el('span', { class: 'lane-label', text: lab }) : null);
        this.lanesEl.append(ln);
      });

      this.clipsEl.innerHTML = '';
      P.clips.slice().sort((a, b) => a.lane - b.lane).forEach((c) => this.clipsEl.append(this.buildClip(c)));
      P.storyline.forEach((id) => {
        const c = P.clip(id), ti = P.transitionInfo(c);
        if (!ti) return;
        const tdef = VC.TRANSITIONS.find((t) => t.type === ti.type) || {};
        const b = el('div', {
          class: 'trans' + (S.selTrans === c.id ? ' sel' : ''), 'data-id': c.id, title: (tdef.name || 'Overgang') + ' — klik om te selecteren',
          style: { left: ti.start * pps + 'px', width: Math.max(18, ti.d * pps) + 'px', top: top[0] + 2 + 'px', height: HP - 4 + 'px' }
        }, tdef.icon || '◐');
        this.clipsEl.append(b);
      });

      this.updateRange();
      this.updatePlayhead();
      VC.$('#tlDur').textContent = VC.fmtTC(dur, P.fps);
    },

    renderRuler(W, dur) {
      const pps = S.pps, P = VC.project;
      this.rulerEl.innerHTML = '';
      const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200];
      const step = steps.find((s) => s * pps >= 84) || 1200;
      const minor = step / (step >= 10 ? 5 : (step >= 1 ? 4 : 2));
      const total = W / pps;
      const frag = document.createDocumentFragment();
      for (let t = 0; t <= total; t += minor) {
        const major = Math.abs(t / step - Math.round(t / step)) < 1e-6;
        const tick = el('div', { class: 'tl-tick' + (major ? '' : ' minor'), style: { left: t * pps + 'px' } });
        if (major) {
          const s = Math.round(t * 100) / 100;
          const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, sec = s % 60;
          tick.textContent = (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + (step < 1 ? sec.toFixed(1).padStart(4, '0') : String(Math.floor(sec)).padStart(2, '0'));
        }
        frag.appendChild(tick);
      }
      P.markers.forEach((m, i) => {
        const mk = el('div', { class: 'tl-marker', title: m.name + ' (dubbelklik = verwijderen)', 'data-i': i, style: { left: m.t * pps + 'px' } });
        frag.appendChild(mk);
      });
      this.rulerEl.appendChild(frag);
    },

    buildClip(c) {
      const P = VC.project, a = P.assets[c.assetId], pps = S.pps;
      const lane = c.lane;
      const top = this.top[lane] + 2, hh = this.h[lane] - 4;
      const x = c.start * pps, w = Math.max(4, c.duration * pps);
      const d = el('div', {
        class: `clip ${c.kind}` + (S.sel.has(c.id) ? ' sel' : '') + (c.enabled ? '' : ' disabled'),
        'data-id': c.id, style: { left: x + 'px', top: top + 'px', width: w + 'px', height: hh + 'px' }
      });
      const spd = c.speed !== 1 ? `  ${Math.round(c.speed * 100)}%` : '';
      d.append(el('div', { class: 'nm', text: `${ICON[c.kind] || ''} ${c.name}${spd}` }));

      const visualMedia = (c.kind === 'video' || c.kind === 'image') && a;
      const wantWave = a && a.peaks && ((c.kind === 'audio') || (c.kind === 'video' && !c.audioMuted && lane === 0));
      const waveH = c.kind === 'audio' ? hh - 15 : 20;
      if (visualMedia) {
        const filmH = hh - 15 - (wantWave ? waveH : 0);
        const film = el('div', { class: 'film', style: { height: filmH + 'px' } });
        const n = a.thumbs.length;
        if (n) {
          let tw = Math.max(24, Math.round(filmH * ((a.thumbW || 160) / (a.thumbH || 90))));
          let count = Math.ceil(w / tw);
          if (count > 260) { tw = w / 260; count = 260; }
          for (let i = 0; i < count; i++) {
            const ts = c.srcIn + ((i + 0.5) * tw / pps) * c.speed;
            const ti = a.kind === 'image' ? 0 : Math.min(n - 1, Math.max(0, Math.floor(ts / (a.duration || 1) * n)));
            const src = a.thumbs[ti] || a.thumbs.find(Boolean);
            film.appendChild(el('i', { style: { width: tw + 'px', height: filmH + 'px', backgroundImage: src ? `url(${src})` : 'none' } }));
          }
        }
        d.append(film);
      }
      if (wantWave) {
        const cv = el('canvas', { class: 'wave', style: { height: waveH + 'px' } });
        cv.width = Math.min(2400, Math.max(8, Math.ceil(w))); cv.height = waveH;
        this.drawWave(cv, c, a);
        d.append(cv);
      }
      // fades
      const useV = c.kind === 'title' || c.kind === 'generator' || c.kind === 'image';
      const fin = useV ? c.vFadeIn : c.fadeIn, fout = useV ? c.vFadeOut : c.fadeOut;
      if (fin > 0) d.append(el('div', { class: 'fadeshape', style: { left: 0, width: fin * pps + 'px' } }));
      if (fout > 0) d.append(el('div', { class: 'fadeshape o', style: { right: 0, width: fout * pps + 'px' } }));
      if (w > 60) {
        d.append(el('div', { class: 'fh in', 'data-which': 'in', style: { left: clamp(fin * pps - 5, 2, w - 20) + 'px' } }));
        d.append(el('div', { class: 'fh out', 'data-which': 'out', style: { left: clamp(w - fout * pps - 5, 10, w - 14) + 'px' } }));
      }
      if (c.keys) {
        const ts = new Set();
        for (const p in c.keys) c.keys[p].forEach((k) => ts.add(+k.t.toFixed(3)));
        if (ts.size <= 80) ts.forEach((kt) => d.append(el('div', { class: 'kfdot', style: { left: kt * pps + 'px' } })));
      }
      if (c.reverse) d.append(el('div', { style: { position: 'absolute', right: c.freeze ? '18px' : '4px', top: '16px', fontSize: '10px', zIndex: 5, color: '#fff', fontWeight: 700 }, text: '◀◀' }));
      if (c.freeze) d.append(el('div', { style: { position: 'absolute', right: '4px', top: '16px', fontSize: '10px', zIndex: 5, color: '#fff' }, text: '❄' }));
      d.append(el('div', { class: 'edge l' }), el('div', { class: 'edge r' }));
      return d;
    },

    drawWave(cv, c, a) {
      const g = cv.getContext('2d'), W = cv.width, H = cv.height, N = a.peaks.length;
      g.clearRect(0, 0, W, H);
      g.fillStyle = c.kind === 'audio' ? 'rgba(210,255,225,.85)' : 'rgba(255,255,255,.55)';
      const mid = H / 2, dur = a.duration || 1;
      for (let x = 0; x < W; x++) {
        const t0 = c.srcIn + (x / W) * c.duration * c.speed, t1 = c.srcIn + ((x + 1) / W) * c.duration * c.speed;
        const i0 = clamp(Math.floor(t0 / dur * N), 0, N - 1), i1 = clamp(Math.ceil(t1 / dur * N), i0 + 1, N);
        let m = 0;
        for (let i = i0; i < i1; i++) if (a.peaks[i] > m) m = a.peaks[i];
        const hh = Math.max(1, m * (H - 2) * Math.pow(10, c.volume / 20 / 2));
        g.fillRect(x, mid - hh / 2, 1, Math.min(H, hh));
      }
    },

    /* ---------- speelkop ---------- */
    updatePlayhead() {
      const e = VC.engine, pps = S.pps;
      const show = e.mode === 'timeline';
      this.phEl.style.display = show ? '' : 'none';
      const x = e.time * pps;
      this.phEl.style.left = x + 'px';
      if (e.playing && show && !this._drag) {
        const vx = x - this.scroll.scrollLeft;
        if (vx > this.scroll.clientWidth - 70 || vx < 0) this.scroll.scrollLeft = Math.max(0, x - 90);
      }
    },

    updateRange() {
      const r = S.range;
      if (!r) { this.rangeEl.style.display = 'none'; return; }
      const a = Math.min(r.a, r.b), b = Math.max(r.a, r.b);
      this.rangeEl.style.display = 'block';
      this.rangeEl.style.left = a * S.pps + 'px';
      this.rangeEl.style.width = Math.max(1, (b - a) * S.pps) + 'px';
    },

    /* ---------- skimmen ---------- */
    onHover(e) {
      if (e.pointerType !== 'mouse' || this._drag || S.dragging) return;
      if (VC.engine.playing || VC.engine.exporting) { this.skimEl.style.display = 'none'; return; }
      const t = this.timeAtX(e.clientX);
      this.skimEl.style.display = 'block';
      this.skimEl.style.left = t * S.pps + 'px';
      if (S.skim && VC.engine.mode === 'timeline') VC.engine.setSkim(t);
      VC.Viewer.frame(t);
    },
    endSkim() {
      this.skimEl.style.display = 'none';
      if (VC.engine.viewTime != null) { VC.engine.setSkim(null); VC.Viewer.frame(VC.engine.time); }
    },

    /* ---------- pointer router ---------- */
    onDown(e) {
      if (e.button > 0) return;
      const t = e.target;
      this.endSkim();
      if (t.closest('.tl-marker')) { VC.engine.seek(VC.project.markers[+t.closest('.tl-marker').dataset.i].t); this.updatePlayhead(); return; }
      if (t.closest('.tl-ruler')) { this.startScrub(e); return; }
      if (S.tool === 'hand') { this.startHand(e); return; }
      if (S.tool === 'zoom') { this.zoomBy((e.shiftKey || e.altKey) ? 1 / 1.7 : 1.7, e.clientX); return; }
      if (S.tool === 'range') { this.startRange(e); return; }
      const tr = t.closest('.trans');
      if (tr) { S.sel = new Set(); S.selTrans = tr.dataset.id; S.focus = 'timeline'; VC.bus.emit('selection'); return; }
      const ce = t.closest('.clip');
      if (ce) {
        const id = ce.dataset.id;
        if (t.classList.contains('fh')) { this.startFade(e, id, t.dataset.which); return; }
        if (t.classList.contains('edge')) { this.startTrim(e, id, t.classList.contains('l') ? 'L' : 'R'); return; }
        if (S.tool === 'blade') { this.blade(e, id); return; }
        this.startClipDrag(e, id, ce);
        return;
      }
      if (S.tool === 'blade') return;
      VC.setSel([]);
      this.startScrub(e);
    },

    onDbl(e) {
      const mk = e.target.closest('.tl-marker');
      if (mk) { VC.project.removeMarker(+mk.dataset.i); return; }
      const ce = e.target.closest('.clip');
      if (ce && window.innerWidth <= 900) { document.body.classList.add('open-insp'); }
    },

    /* ---------- scrub ---------- */
    startScrub(e) {
      const eng = VC.engine;
      if (eng.mode !== 'timeline') { VC.cmd.setContextTimeline(); }
      eng.pause();
      this._drag = { type: 'scrub' };
      const set = (ev) => {
        let t = this.timeAtX(ev.clientX);
        t = this.snap(t, []);
        eng.seek(t); this.updatePlayhead(); VC.Viewer.frame(eng.time);
      };
      set(e);
      const mv = (ev) => set(ev);
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); this._drag = null; this.hideSnap(); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
      e.preventDefault();
    },

    startHand(e) {
      const x0 = e.clientX, sl = this.scroll.scrollLeft, y0 = e.clientY, st = this.scroll.scrollTop;
      const mv = (ev) => { this.scroll.scrollLeft = sl - (ev.clientX - x0); this.scroll.scrollTop = st - (ev.clientY - y0); };
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
      e.preventDefault();
    },

    startRange(e) {
      if (S.sel.size || S.selTrans) { S.sel = new Set(); S.selTrans = null; VC.bus.emit('selection'); }
      const t0 = this.snap(this.timeAtX(e.clientX), []);
      let moved = false;
      this._drag = { type: 'range' };
      const mv = (ev) => {
        const t = this.snap(this.timeAtX(ev.clientX), []);
        if (Math.abs(t - t0) * S.pps > 3) moved = true;
        if (moved) { S.range = { a: t0, b: t }; this.updateRange(); }
      };
      const up = () => {
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
        this._drag = null; this.hideSnap();
        if (!moved) { S.range = null; this.updateRange(); }
        VC.bus.emit('range');
      };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
      e.preventDefault();
    },

    /* ---------- mes ---------- */
    blade(e, id) {
      const P = VC.project;
      let t = this.timeAtX(e.clientX);
      if (Math.abs(t - VC.engine.time) * S.pps < 8) t = VC.engine.time;
      const all = e.shiftKey || e.altKey;
      const n = P.split(t, all ? null : [id]);
      if (!n) VC.toast('Zet het mes binnen de clip.');
      e.preventDefault();
    },

    /* ---------- trimmen ---------- */
    startTrim(e, id, edge) {
      const P = VC.project, c = P.clip(id);
      if (!c) return;
      if (!S.sel.has(id)) VC.setSel([id]);
      P.snapshot();
      const x0 = e.clientX;
      const edgeT0 = edge === 'L' ? c.start : c.start + c.duration;
      let applied = 0;
      this._drag = { type: 'trim' };
      const mv = (ev) => {
        let target = edgeT0 + (ev.clientX - x0) / S.pps;
        target = this.snap(target, [id]);
        const want = target - edgeT0;
        const actual = P._trimEdge(id, edge, want - applied);
        applied += actual;
        P.changed();
        VC.Viewer.frame(VC.engine.time);
      };
      const up = () => {
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
        this._drag = null; this.hideSnap();
        VC.engine.dirty = true; VC.bus.emit('selection');
      };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
      e.preventDefault(); e.stopPropagation();
    },

    startFade(e, id, which) {
      const P = VC.project, c = P.clip(id);
      if (!c) return;
      VC.setSel([id]);
      P.snapshot();
      const ce = e.target.closest('.clip');
      const useV = c.kind === 'title' || c.kind === 'generator' || c.kind === 'image';
      const prop = (which === 'in' ? 'Fade' : 'Fade');
      this._drag = { type: 'fade' };
      const mv = (ev) => {
        const r = ce.getBoundingClientRect();
        let sec = which === 'in' ? (ev.clientX - r.left) / S.pps : (r.right - ev.clientX) / S.pps;
        sec = clamp(sec, 0, c.duration * 0.9);
        sec = Math.round(sec * 20) / 20;
        const key = (useV ? 'v' : '') + (useV ? 'Fade' : 'fade') + (which === 'in' ? 'In' : 'Out');
        c[key] = sec; P.changed();
      };
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); this._drag = null; VC.bus.emit('selection'); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
      e.preventDefault(); e.stopPropagation();
    },

    /* ---------- slip: verschuif de bronbeelden binnen de clip ---------- */
    startSlip(e, id) {
      const P = VC.project, x0 = e.clientX;
      let applied = 0, started = false;
      this._drag = { type: 'slip' };
      VC.toast('Slip: sleep om andere beelden in dezelfde clip te kiezen', 1800);
      const mv = (ev) => {
        if (!started) { if (Math.abs(ev.clientX - x0) < 3) return; started = true; P.snapshot(); }
        const want = -(ev.clientX - x0) / S.pps;
        applied += P._slip(id, want - applied);
        P.changed();
      };
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); this._drag = null; VC.engine.dirty = true; };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
      e.preventDefault();
    },

    /* ---------- clip verplaatsen / herordenen ---------- */
    startClipDrag(e, id, ce) {
      const P = VC.project, c = P.clip(id);
      if (!c) return;
      const additive = e.shiftKey || e.metaKey || e.ctrlKey;
      if (additive) { S.sel.has(id) ? S.sel.delete(id) : S.sel.add(id); S.selTrans = null; S.focus = 'timeline'; VC.bus.emit('selection'); }
      else if (!S.sel.has(id)) VC.setSel([id]);
      else if (S.focus !== 'timeline') VC.setSel(Array.from(S.sel));
      if (S.tool === 'trim' && (c.kind === 'video' || c.kind === 'audio') && !c.freeze && !additive) { this.startSlip(e, id); return; }
      const sx = e.clientX, sy = e.clientY;
      const origStart = c.start, origLane = c.lane;
      let moved = false, snapped = false;
      const prim = c.lane === 0 ? P.primaryClips() : null;
      let targetIdx = prim ? prim.findIndex((p) => p.id === id) : 0;
      let newStart = origStart, newLane = origLane;
      const mv = (ev) => {
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (!moved && Math.hypot(dx, dy) < 6) return;
        if (!moved) { moved = true; this._drag = { type: 'move' }; ce.classList.add('dragging'); if (c.lane !== 0) P.snapshot(); }
        ev.preventDefault();
        if (c.lane === 0) {
          ce.style.transform = `translate(${dx}px, ${clamp(dy, -12, 12)}px)`;
          const t = this.timeAtX(ev.clientX);
          const others = prim.filter((p) => p.id !== id);
          let pos = 0, idx = 0;
          for (const o of others) { if (t > pos + o.duration / 2) idx++; pos += o.duration; }
          targetIdx = idx;
          let insT = 0; for (let i = 0; i < idx; i++) insT += others[i].duration;
          this.insEl.style.display = 'block'; this.insEl.style.left = insT * S.pps - 1 + 'px';
        } else {
          let ns = origStart + dx / S.pps;
          ns = this.snap(ns, [id]);
          const endSn = this.snap(ns + c.duration, [id]);
          if (S.snap && Math.abs(endSn - (ns + c.duration)) > 1e-6 && this.snapEl.style.display === 'block') ns = endSn - c.duration;
          newStart = Math.max(0, ns);
          const ln = this.laneAtY(ev.clientY);
          if (ln != null && ((c.kind === 'audio' && ln < 0) || (c.kind !== 'audio' && ln > 0))) newLane = ln;
          ce.style.left = newStart * S.pps + 'px';
          ce.style.top = this.top[newLane] + 2 + 'px';
          ce.style.height = this.h[newLane] - 4 + 'px';
        }
      };
      const up = () => {
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        this.insEl.style.display = 'none'; this.hideSnap();
        const wasMoved = moved;
        this._drag = null;
        if (wasMoved) {
          if (c.lane === 0) {
            const cur = P.storyline.indexOf(id);
            if (targetIdx !== cur) P.reorderPrimary(id, targetIdx); else { ce.classList.remove('dragging'); ce.style.transform = ''; }
          } else {
            P._moveConnected(id, newStart, newLane); P.changed();
          }
        } else {
          ce.classList.remove('dragging');
        }
        VC.engine.dirty = true;
      };
      window.addEventListener('pointermove', mv, { passive: false });
      window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    },

    /* ---------- drag & drop vanuit browser ---------- */
    laneEl(lane) { return this.lanesEl.querySelector(`.lane[data-lane="${lane}"]`); },
    clearDrop() {
      this.lanesEl.querySelectorAll('.lane.drop').forEach((l) => l.classList.remove('drop'));
      this.insEl.style.display = 'none'; this.hideSnap();
      VC.$('#canvasWrap').style.outline = '';
    },
    nearestBoundary(t) {
      const P = VC.project, prim = P.primaryClips();
      let best = 0, bd = Infinity, pos = 0;
      const pts = [0]; prim.forEach((p) => { pos += p.duration; pts.push(pos); });
      pts.forEach((b) => { const d = Math.abs(b - t); if (d < bd) { bd = d; best = b; } });
      return best;
    },
    nearestEdit(t) {
      const P = VC.project, prim = P.primaryClips();
      let best = null, bd = Infinity;
      prim.forEach((p, i) => { if (i === 0) return; const d = Math.abs(p.start - t); if (d < bd) { bd = d; best = p; } });
      return best;
    },
    dndMove({ payload, x, y }) {
      this.lanesEl.querySelectorAll('.lane.drop').forEach((l) => l.classList.remove('drop'));
      this.insEl.style.display = 'none';
      const vr = VC.$('#canvasWrap').getBoundingClientRect();
      const overViewer = x >= vr.left && x <= vr.right && y >= vr.top && y <= vr.bottom;
      VC.$('#canvasWrap').style.outline = overViewer && (payload.type === 'effect' || payload.type === 'look') ? '2px solid #4d8dff' : '';
      if (!this.inView(x, y)) return;
      const lane = this.laneAtY(y);
      const t = this.timeAtX(x);
      if (payload.type === 'transition') {
        const c = this.nearestEdit(t);
        if (c) { this.insEl.style.display = 'block'; this.insEl.style.left = c.start * S.pps - 1 + 'px'; }
        return;
      }
      if (payload.type === 'effect' || payload.type === 'look') return;
      if (lane != null) { const le = this.laneEl(lane); if (le) le.classList.add('drop'); }
      if (lane === 0 || lane == null) {
        const b = this.nearestBoundary(t);
        this.insEl.style.display = 'block'; this.insEl.style.left = b * S.pps - 1 + 'px';
      }
    },
    dndDrop({ payload, x, y }) {
      const P = VC.project;
      const vr = VC.$('#canvasWrap').getBoundingClientRect();
      const overViewer = x >= vr.left && x <= vr.right && y >= vr.top && y <= vr.bottom;
      if (overViewer) {
        if (payload.type === 'effect') VC.cmd.applyEffect(payload.fx);
        else if (payload.type === 'look') VC.cmd.applyLook(payload.index);
        return;
      }
      if (!this.inView(x, y)) return;
      const lane = this.laneAtY(y);
      const t = this.timeAtX(x);
      const under = document.elementFromPoint(x, y);
      const ce = under && under.closest ? under.closest('.clip') : null;

      if (payload.type === 'asset') {
        const a = P.assets[payload.id];
        if (!a) return;
        VC.cmd.placeAsset(a, lane, t);
      } else if (payload.type === 'title') {
        VC.cmd.addTitle(payload.preset, t, lane > 0 ? lane : 0);
      } else if (payload.type === 'generator') {
        VC.cmd.addGenerator(payload.preset, t, lane > 0 ? lane : 0);
      } else if (payload.type === 'transition') {
        const c = this.nearestEdit(t);
        if (!c) { VC.toast('Plaats minimaal twee clips in de primaire storyline.'); return; }
        VC.cmd.setTransitionOn(c.id, payload.tr);
      } else if (payload.type === 'effect' || payload.type === 'look') {
        const id = ce ? ce.dataset.id : null;
        if (id && !S.sel.has(id)) VC.setSel([id]);
        if (payload.type === 'effect') VC.cmd.applyEffect(payload.fx); else VC.cmd.applyLook(payload.index);
      }
    }
  };
})();
