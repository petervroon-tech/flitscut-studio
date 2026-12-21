/* VroonCut Pro — datamodel (DOM-vrij). Magnetische storyline + verbonden clips. */
(function (root) {
  'use strict';
  const VC = root.VC = root.VC || {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

  VC.defaultColor = () => ({
    temp: 0, tint: 0, contrast: 0,
    exp: [0, 0, 0, 0], sat: [0, 0, 0, 0], hue: [0, 0, 0, 0], amt: [0, 0, 0, 0]
  });

  VC.TRANSITIONS = [
    { type: 'dissolve', name: 'Cross Dissolve', icon: '◐' },
    { type: 'dipblack', name: 'Fade naar Zwart', icon: '■' },
    { type: 'dipwhite', name: 'Flash Wit', icon: '□' },
    { type: 'slide', name: 'Slide', icon: '⇤' },
    { type: 'push', name: 'Push', icon: '⇥' },
    { type: 'wipe', name: 'Wipe', icon: '▷' },
    { type: 'zoom', name: 'Zoom', icon: '⌕' }
  ];

  VC.EFFECTS = [
    { type: 'blur', name: 'Gaussian Blur', icon: '◌', def: 30 },
    { type: 'sharpen', name: 'Verscherpen', icon: '◈', def: 40 },
    { type: 'denoise', name: 'Ruisonderdrukking', icon: '✧', def: 60 },
    { type: 'vignette', name: 'Vignet', icon: '◎', def: 45 },
    { type: 'grain', name: 'Filmkorrel', icon: '∷', def: 35 },
    { type: 'bw', name: 'Zwart-wit', icon: '◐', def: 100 },
    { type: 'sepia', name: 'Sepia', icon: '▤', def: 80 },
    { type: 'glow', name: 'Gloed', icon: '✺', def: 40 },
    { type: 'pixel', name: 'Mozaïek', icon: '▦', def: 30 },
    { type: 'rgb', name: 'RGB Split', icon: '≋', def: 35 }
  ];

  VC.LOOKS = [
    { name: 'Cinematic Teal & Orange', color: { temp: 12, tint: -4, contrast: 14, exp: [0, -8, 0, 6], sat: [10, 0, 0, 0], hue: [0, 195, 0, 28], amt: [0, 22, 0, 18] }, fx: [['vignette', 30]] },
    { name: 'Warm Golden Hour', color: { temp: 28, tint: 3, contrast: 8, exp: [4, 0, 0, 0], sat: [12, 0, 0, 0], hue: [0, 0, 35, 40], amt: [0, 0, 12, 16] }, fx: [['glow', 25]] },
    { name: 'Cool Blue Night', color: { temp: -26, tint: -2, contrast: 10, exp: [-6, 0, 0, 0], sat: [-4, 0, 0, 0], hue: [0, 215, 0, 0], amt: [0, 24, 0, 0] }, fx: [['vignette', 35]] },
    { name: 'Vivid Pop', color: { temp: 0, tint: 0, contrast: 16, exp: [0, 0, 0, 0], sat: [34, 0, 0, 0], hue: [0, 0, 0, 0], amt: [0, 0, 0, 0] }, fx: [['sharpen', 35]] },
    { name: 'Noir', color: { temp: 0, tint: 0, contrast: 30, exp: [-4, 0, 0, 0], sat: [-100, 0, 0, 0], hue: [0, 0, 0, 0], amt: [0, 0, 0, 0] }, fx: [['grain', 40], ['vignette', 45]] },
    { name: 'Faded Film', color: { temp: 6, tint: 2, contrast: -12, exp: [8, 12, 0, -8], sat: [-18, 0, 0, 0], hue: [0, 40, 0, 0], amt: [0, 10, 0, 0] }, fx: [['grain', 45]] },
    { name: 'Neon Concert', color: { temp: -4, tint: 6, contrast: 18, exp: [0, -6, 0, 4], sat: [28, 0, 0, 0], hue: [0, 280, 0, 320], amt: [0, 24, 0, 14] }, fx: [['glow', 55], ['denoise', 40]] },
    { name: 'Clean & Fris', color: { temp: -2, tint: 0, contrast: 6, exp: [6, 0, 0, 0], sat: [6, 0, 0, 0], hue: [0, 0, 0, 0], amt: [0, 0, 0, 0] }, fx: [['denoise', 55], ['sharpen', 30]] }
  ];

  VC.TITLE_PRESETS = [
    { id: 'basic', name: 'Basic Title', style: 'basic', text: 'Titel', text2: '', size: 9, color: '#ffffff', posX: 0, posY: 0 },
    { id: 'bold', name: 'Bold Impact', style: 'bold', text: 'KIJK MEE', text2: '', size: 12, color: '#facc15', posX: 0, posY: 22 },
    { id: 'lower', name: 'Lower Third', style: 'lower', text: 'Naam Persoon', text2: 'Functie of locatie', size: 6, color: '#ffffff', posX: 0, posY: -32 },
    { id: 'neon', name: 'Neon Pill', style: 'neon', text: 'NEON', text2: '', size: 9, color: '#ffffff', posX: 0, posY: 0 },
    { id: 'outline', name: 'Outline', style: 'outline', text: 'OUTLINE', text2: '', size: 14, color: '#ffffff', posX: 0, posY: 0 },
    { id: 'cinema', name: 'Ondertitel', style: 'cinema', text: 'Ondertitel hier', text2: '', size: 5, color: '#ffffff', posX: 0, posY: -38 },
    { id: 'credit', name: '@Vroonphoto Credit', style: 'credit', text: '@Vroonphoto', text2: 'Peter Vroon', size: 5, color: '#ffffff', posX: 30, posY: -38 }
  ];

  VC.GENERATOR_PRESETS = [
    { id: 'black', name: 'Zwart', type: 'solid', c1: '#000000', c2: '#000000' },
    { id: 'white', name: 'Wit', type: 'solid', c1: '#ffffff', c2: '#ffffff' },
    { id: 'dark', name: 'Donker Verloop', type: 'gradient', c1: '#1b1b2f', c2: '#0a0a0f' },
    { id: 'sunset', name: 'Zonsondergang', type: 'gradient', c1: '#ff7a18', c2: '#7b2ff7' },
    { id: 'ocean', name: 'Oceaan', type: 'gradient', c1: '#00c6ff', c2: '#0b2a6f' },
    { id: 'bars', name: 'Kleurbalken', type: 'bars', c1: '#ffffff', c2: '#000000' }
  ];

  VC.makeClip = function (o) {
    return Object.assign({
      id: null, kind: 'video', assetId: null, name: 'Clip', lane: 0,
      start: 0, anchorId: null, anchorOffset: 0,
      srcIn: 0, duration: 5, speed: 1, enabled: true, transIn: null,
      opacity: 100, posX: 0, posY: 0, rotation: 0, scale: 100, kenBurns: 0,
      cropL: 0, cropR: 0, cropT: 0, cropB: 0, conform: 'fit',
      vFadeIn: 0, vFadeOut: 0,
      color: VC.defaultColor(), effects: [],
      volume: 0, pan: 0, fadeIn: 0, fadeOut: 0, noiseRemoval: 0, audioMuted: false,
      title: null, gen: null
    }, o);
  };

  VC.clipFromAsset = function (asset) {
    const isImg = asset.kind === 'image';
    const inP = asset.markIn != null ? asset.markIn : 0;
    const out = asset.markOut != null ? asset.markOut : (asset.duration || 5);
    return VC.makeClip({
      kind: asset.kind === 'audio' ? 'audio' : (isImg ? 'image' : 'video'),
      assetId: asset.id, name: asset.name,
      srcIn: isImg ? 0 : inP,
      duration: isImg ? (asset.duration || 5) : Math.max(0.2, out - inP)
    });
  };

  VC.effectUniforms = function (effects) {
    const u = { blur: 0, sharpen: 0, denoise: 0, vignette: 0, grain: 0, bw: 0, sepia: 0, glow: 0, pixel: 0, rgb: 0 };
    (effects || []).forEach((e) => { if (e.enabled !== false && e.type in u) u[e.type] = clamp(e.amount / 100, 0, 1); });
    return u;
  };

  /** Bron-tijd van een clip op tijdlijntijd t (geklemd). */
  VC.srcTime = function (c, t, asset) {
    let s = c.srcIn + (t - c.start) * c.speed;
    const d = asset && asset.duration ? asset.duration : Infinity;
    return clamp(s, 0, Math.max(0, d - 0.001));
  };

  /** Overgangseffect op een laag. role: 'in' | 'out', p: 0..1 */
  VC.applyTransition = function (L, type, role, p, W, H, ctx) {
    p = clamp(p, 0, 1);
    const e = ease(p);
    switch (type) {
      case 'dipblack':
        if (role === 'out') L.alpha *= 1 - ease(Math.min(1, p * 2));
        else L.alpha *= ease(Math.max(0, p * 2 - 1));
        break;
      case 'dipwhite':
        if (role === 'out') { if (p >= 0.5) L.alpha = 0; } else if (p < 0.5) L.alpha = 0;
        ctx.white = Math.max(ctx.white, 1 - Math.abs(2 * p - 1));
        break;
      case 'slide':
        if (role === 'in') L.offX += (1 - e) * W;
        break;
      case 'push':
        if (role === 'in') L.offX += (1 - e) * W; else L.offX -= e * W;
        break;
      case 'wipe':
        if (role === 'in') L.wipe = [e, 0];
        break;
      case 'zoom':
        if (role === 'in') { L.alpha *= e; L.scaleMul *= 1 + (1 - e) * 0.55; } else { L.scaleMul *= 1 + e * 0.35; }
        break;
      default: // dissolve
        if (role === 'in') L.alpha *= e;
    }
  };

  VC.Project = class Project {
    constructor() {
      this._aseq = 1;
      this.assets = {};
      this.onChange = null;
      this.reset();
    }

    reset(keepAssets) {
      this.name = '@Vroonphoto Project';
      this.width = 1920; this.height = 1080; this.fps = 30;
      this.watermark = false;
      if (!keepAssets) this.assets = {};
      this.clips = []; this.storyline = []; this.markers = [];
      this._cseq = 1;
      this.undoStack = []; this.redoStack = [];
      this._snapKey = null; this._snapT = 0;
    }

    uid(p) { return p + (this._cseq++); }
    addAsset(a) { a.id = a.id || ('a' + (this._aseq++)); this.assets[a.id] = a; return a; }
    removeAsset(id) { delete this.assets[id]; }
    changed() { this.relayout(); if (this.onChange) this.onChange(); }

    /* ---------- queries ---------- */
    clip(id) { return id ? this.clips.find((c) => c.id === id) : undefined; }
    primaryClips() { return this.storyline.map((id) => this.clip(id)).filter(Boolean); }
    primaryDuration() { return this.primaryClips().reduce((a, c) => a + c.duration, 0); }
    duration() { return this.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0); }
    end(c) { return c.start + c.duration; }

    layoutPrimary() {
      let t = 0;
      for (const c of this.primaryClips()) { c.start = t; t += c.duration; }
    }

    relayout() {
      this.layoutPrimary();
      for (const c of this.clips) {
        if (c.lane === 0) continue;
        const a = c.anchorId ? this.clip(c.anchorId) : null;
        if (a && a.lane === 0) c.start = a.start + c.anchorOffset;
        else { c.start = Math.max(0, c.start); this.anchorTo(c); }
        if (c.start < 0) { c.anchorOffset -= c.start; c.start = 0; }
      }
    }

    anchorTo(ch) {
      const prim = this.primaryClips();
      if (!prim.length) { ch.anchorId = null; ch.anchorOffset = ch.start; return; }
      let a = prim.find((p) => ch.start >= p.start && ch.start < p.start + p.duration);
      if (!a) a = ch.start < 0 ? prim[0] : prim[prim.length - 1];
      ch.anchorId = a.id; ch.anchorOffset = ch.start - a.start;
    }

    transitionInfo(c) {
      if (!c || c.lane !== 0 || !c.transIn) return null;
      const i = this.storyline.indexOf(c.id);
      if (i <= 0) return null;
      const prev = this.clip(this.storyline[i - 1]);
      if (!prev) return null;
      const d = Math.min(c.transIn.duration, 2 * Math.min(prev.duration, c.duration) * 0.98);
      if (d < 0.05) return null;
      return { prev, d, half: d / 2, start: c.start - d / 2, end: c.start + d / 2, type: c.transIn.type };
    }

    /** Zichtbaar/hoorbaar interval [s,e) incl. overgangs-handles. */
    extInterval(c) {
      let s = c.start, e = c.start + c.duration;
      if (c.lane === 0) {
        const ti = this.transitionInfo(c);
        if (ti) s -= ti.half;
        const i = this.storyline.indexOf(c.id);
        const nx = this.clip(this.storyline[i + 1]);
        const tn = nx ? this.transitionInfo(nx) : null;
        if (tn) e += tn.half;
      }
      return [s, e];
    }

    snapPoints() {
      const s = new Set([0]);
      this.clips.forEach((c) => { s.add(+c.start.toFixed(4)); s.add(+(c.start + c.duration).toFixed(4)); });
      this.markers.forEach((m) => s.add(m.t));
      return Array.from(s).sort((a, b) => a - b);
    }

    prevEdit(t) { const p = this.snapPoints().filter((x) => x < t - 0.001); return p.length ? p[p.length - 1] : 0; }
    nextEdit(t) { const p = this.snapPoints().filter((x) => x > t + 0.001); return p.length ? p[0] : this.duration(); }

    freeLane(isAudio, s, e, ignoreId) {
      for (let n = 1; n <= 3; n++) {
        const lane = isAudio ? -n : n;
        const clash = this.clips.some((o) => o.id !== ignoreId && o.lane === lane && o.start < e - 0.001 && o.start + o.duration > s + 0.001);
        if (!clash) return lane;
      }
      return isAudio ? -3 : 3;
    }

    /* ---------- undo ---------- */
    _ser() {
      return JSON.stringify({
        clips: this.clips, storyline: this.storyline, markers: this.markers,
        name: this.name, width: this.width, height: this.height, fps: this.fps,
        watermark: this.watermark, cseq: this._cseq
      });
    }
    _load(s) {
      const d = JSON.parse(s);
      this.clips = d.clips; this.storyline = d.storyline; this.markers = d.markers;
      this.name = d.name; this.width = d.width; this.height = d.height; this.fps = d.fps;
      this.watermark = d.watermark; this._cseq = Math.max(this._cseq, d.cseq);
      this._snapKey = null;
    }
    snapshot(key) {
      const now = Date.now();
      if (key && key === this._snapKey && now - this._snapT < 1200) { this._snapT = now; return; }
      this._snapKey = key || null; this._snapT = now;
      this.undoStack.push(this._ser());
      if (this.undoStack.length > 100) this.undoStack.shift();
      this.redoStack.length = 0;
    }
    undo() {
      if (!this.undoStack.length) return false;
      this.redoStack.push(this._ser()); this._load(this.undoStack.pop()); this.changed(); return true;
    }
    redo() {
      if (!this.redoStack.length) return false;
      this.undoStack.push(this._ser()); this._load(this.redoStack.pop()); this.changed(); return true;
    }

    /* ---------- bewerkingen ---------- */
    appendClip(c) { this.snapshot(); this._append(c); this.changed(); return c; }
    _append(c) {
      c.id = c.id || this.uid('c'); c.lane = 0; c.transIn = null;
      this.clips.push(c); this.storyline.push(c.id); this.layoutPrimary();
    }

    insertAt(c, t) { this.snapshot(); this._insertAt(c, t); this.changed(); return c; }
    _insertAt(c, t) {
      c.id = c.id || this.uid('c'); c.lane = 0; c.transIn = null;
      this.layoutPrimary();
      const prim = this.primaryClips();
      const total = this.primaryDuration();
      let idx = prim.length;
      if (t <= 0.02) idx = 0;
      else if (t < total - 0.02) {
        for (let i = 0; i < prim.length; i++) {
          const p = prim[i];
          if (t >= p.start && t < p.start + p.duration) {
            if (t - p.start < 0.04) idx = i;
            else if (p.start + p.duration - t < 0.04) idx = i + 1;
            else { this._splitClip(p, t); idx = i + 1; }
            break;
          }
        }
      }
      this.clips.push(c);
      this.storyline.splice(idx, 0, c.id);
      const nxt = this.clip(this.storyline[idx + 1]);
      if (nxt) nxt.transIn = null;
      this.layoutPrimary();
    }

    overwriteAt(c, t) {
      this.snapshot();
      this._deleteRange(t, t + c.duration);
      this._insertAt(c, t);
      this.changed();
      return c;
    }

    connect(c, t, lane) { this.snapshot(); this._connect(c, t, lane); this.changed(); return c; }
    _connect(c, t, lane) {
      c.id = c.id || this.uid('c');
      this.layoutPrimary();
      c.start = Math.max(0, t);
      c.transIn = null;
      c.lane = lane || this.freeLane(c.kind === 'audio', c.start, c.start + c.duration, c.id);
      this.clips.push(c);
      this.anchorTo(c);
    }

    _splitClip(c, t) {
      if (t <= c.start + 0.01 || t >= c.start + c.duration - 0.01) return null;
      const right = VC.deepClone(c);
      right.id = this.uid('c');
      const off = t - c.start;
      right.srcIn = c.srcIn + off * c.speed;
      right.duration = c.duration - off;
      right.transIn = null; right.start = t;
      right.fadeIn = 0; right.vFadeIn = 0;
      c.fadeOut = 0; c.vFadeOut = 0;
      c.duration = off;
      this.clips.push(right);
      if (c.lane === 0) {
        const i = this.storyline.indexOf(c.id);
        this.storyline.splice(i + 1, 0, right.id);
        right.anchorId = null; right.anchorOffset = 0;
        this.clips.forEach((x) => {
          if (x.lane !== 0 && x.anchorId === c.id && x.start >= t - 1e-6) {
            x.anchorId = right.id; x.anchorOffset = x.start - t;
          }
        });
        this.layoutPrimary();
      } else {
        right.anchorId = c.anchorId; right.anchorOffset = c.anchorOffset + off;
      }
      return right;
    }

    split(t, ids) {
      this.snapshot();
      const targets = (ids && ids.length) ? ids.map((i) => this.clip(i)).filter(Boolean) : this.clips.slice();
      let n = 0;
      for (const c of targets) if (this._splitClip(c, t)) n++;
      if (n) this.changed(); else this.undoStack.pop();
      return n;
    }

    deleteClips(ids) { this.snapshot(); this._delete(ids); this.changed(); }
    _delete(ids) {
      const set = new Set(ids);
      this.layoutPrimary();
      const orphans = [];
      for (const id of ids) {
        const c = this.clip(id);
        if (!c || c.lane !== 0) continue;
        const i = this.storyline.indexOf(id);
        const nxt = this.clip(this.storyline[i + 1]);
        if (nxt) nxt.transIn = null;
        this.storyline.splice(i, 1);
        this.clips.forEach((x) => { if (x.anchorId === id && !set.has(x.id)) orphans.push(x); });
      }
      this.clips = this.clips.filter((c) => !set.has(c.id));
      this.layoutPrimary();
      orphans.forEach((x) => this.anchorTo(x));
    }

    deleteRange(a, b) { this.snapshot(); this._deleteRange(a, b); this.changed(); }
    _deleteRange(a, b) {
      for (const t of [b, a]) for (const c of this.clips.slice()) this._splitClip(c, t);
      const ids = this.clips.filter((c) => c.start >= a - 0.005 && c.start + c.duration <= b + 0.005).map((c) => c.id);
      this._delete(ids);
    }

    /** Rafelt het begin of einde van een clip; geeft de werkelijk toegepaste delta terug. */
    _trimEdge(id, edge, delta) {
      const c = this.clip(id);
      if (!c) return 0;
      const a = this.assets[c.assetId];
      const limited = a && (a.kind === 'video' || a.kind === 'audio');
      const maxSrc = limited ? a.duration : Infinity;
      let d = delta;
      if (edge === 'L') {
        if (limited) d = Math.max(d, -c.srcIn / c.speed);
        d = Math.min(d, c.duration - 0.1);
        if (c.lane !== 0) d = Math.max(d, -c.start);
        c.srcIn += d * c.speed; c.duration -= d;
        if (c.lane !== 0) { c.start += d; c.anchorOffset += d; }
        else if (c.transIn && d > 0) { /* behoud overgang */ }
      } else {
        d = Math.max(d, -(c.duration - 0.1));
        const room = (maxSrc - (c.srcIn + c.duration * c.speed)) / c.speed;
        d = Math.min(d, room);
        c.duration += d;
      }
      return d;
    }
    trimEdge(id, edge, delta) { this.snapshot(); const d = this._trimEdge(id, edge, delta); this.changed(); return d; }

    trimToTime(id, edge, t) {
      const c = this.clip(id);
      if (!c) return;
      this.snapshot();
      if (edge === 'L') this._trimEdge(id, 'L', t - c.start);
      else this._trimEdge(id, 'R', t - (c.start + c.duration));
      this.changed();
    }

    _moveConnected(id, newStart, newLane) {
      const c = this.clip(id);
      if (!c || c.lane === 0) return;
      this.layoutPrimary();
      c.start = Math.max(0, newStart);
      if (newLane) c.lane = newLane;
      this.anchorTo(c);
    }
    moveConnected(id, s, l) { this.snapshot(); this._moveConnected(id, s, l); this.changed(); }

    reorderPrimary(id, newIndex) {
      const i = this.storyline.indexOf(id);
      if (i < 0) return;
      const c = this.clip(id);
      this.snapshot();
      const nxtOld = this.clip(this.storyline[i + 1]);
      if (nxtOld) nxtOld.transIn = null;
      c.transIn = null;
      this.storyline.splice(i, 1);
      const j = clamp(newIndex, 0, this.storyline.length);
      this.storyline.splice(j, 0, id);
      const nx = this.clip(this.storyline[j + 1]);
      if (nx) nx.transIn = null;
      this.changed();
    }

    setTransition(id, tr) {
      const c = this.clip(id);
      if (!c || c.lane !== 0) return false;
      if (tr && this.storyline.indexOf(id) <= 0) return false;
      this.snapshot();
      c.transIn = tr ? { type: tr.type, duration: tr.duration } : null;
      this.changed();
      return true;
    }

    detachAudio(id) {
      const c = this.clip(id);
      const a = c && this.assets[c.assetId];
      if (!c || !a || a.kind !== 'video' || c.kind !== 'video') return null;
      this.snapshot();
      const au = VC.makeClip({
        kind: 'audio', assetId: c.assetId, name: c.name + ' (audio)',
        srcIn: c.srcIn, duration: c.duration, speed: c.speed,
        volume: c.volume, fadeIn: c.fadeIn, fadeOut: c.fadeOut, noiseRemoval: c.noiseRemoval
      });
      c.audioMuted = true;
      this._connect(au, c.start, 0);
      this.changed();
      return au;
    }

    setSpeed(id, speed) {
      const c = this.clip(id);
      if (!c) return;
      const a = this.assets[c.assetId];
      speed = clamp(speed, 0.1, 8);
      let nd = c.duration * c.speed / speed;
      if (a && (a.kind === 'video' || a.kind === 'audio')) {
        nd = Math.min(nd, (a.duration - c.srcIn) / speed);
      }
      c.speed = speed; c.duration = Math.max(0.1, nd);
    }

    setProps(ids, fn, key) {
      this.snapshot(key);
      ids.forEach((id) => { const c = this.clip(id); if (c) fn(c); });
      this.changed();
    }

    addMarker(t, name) {
      this.snapshot();
      this.markers.push({ t: +t.toFixed(3), name: name || 'Marker' });
      this.markers.sort((a, b) => a.t - b.t);
      this.changed();
    }
    removeMarker(i) { this.snapshot(); this.markers.splice(i, 1); this.changed(); }

    setFormat(w, h, fps) {
      this.snapshot();
      this.width = w; this.height = h; this.fps = fps;
      this.changed();
    }

    clipsAt(t) { return this.clips.filter((c) => t >= c.start && t < c.start + c.duration); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
