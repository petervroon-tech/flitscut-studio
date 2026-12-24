/* VroonCut Pro — afspeel- en render-engine */
(function () {
  'use strict';
  const VC = window.VC = window.VC || {};
  const clamp = VC.clamp;

  function silentWavUrl() {
    const n = 800, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, n * 2, true);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }

  VC.Engine = class Engine {
    constructor(project, canvas, host) {
      this.main = project; this.project = project;
      this.canvas = canvas; this.host = host;
      this.gl = new VC.GL(canvas);
      this.slots = [];
      this.playing = false; this.reverse = false; this.rate = 1;
      this.time = 0; this.viewTime = null; this.savedTime = 0;
      this.dirty = true; this.loop = false; this.mode = 'timeline';
      this.exporting = false; this._unlocked = false;
      this.titleCache = new Map(); this.imgTex = new Map();
      this.last = performance.now();
      this.onFrame = null;
      this._lastEmit = -1;
      const n = VC.isIOS ? 6 : 8;
      for (let i = 0; i < n; i++) this.slots.push(this._makeSlot());
      this.applySize();
      requestAnimationFrame((t) => this._tick(t));
    }

    /* ---------- slots ---------- */
    _makeSlot() {
      const el = document.createElement('video');
      el.playsInline = true; el.preload = 'auto';
      el.setAttribute('playsinline', ''); el.setAttribute('webkit-playsinline', '');
      el.style.cssText = 'position:absolute;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none';
      this.host.appendChild(el);
      const s = { el, clipId: null, url: null, tex: this.gl.createTex(), texFor: null, dirtyTex: true, chain: null, rate: 1 };
      const mark = () => { s.dirtyTex = true; this.dirty = true; };
      el.addEventListener('seeked', mark);
      el.addEventListener('loadeddata', mark);
      el.addEventListener('canplay', mark);
      el.addEventListener('error', () => { console.warn('media-fout', s.url); });
      return s;
    }

    slotFor(clipId) { return this.slots.find((s) => s.clipId === clipId); }

    unlock() {
      if (this._unlocked) return;
      this._unlocked = true;
      VC.Audio.ensure();
      const url = silentWavUrl();
      this.slots.forEach((s) => {
        s.url = null; s.texFor = null;
        s.el.src = url;
        const p = s.el.play();
        if (p && p.then) p.then(() => s.el.pause()).catch(() => {});
      });
    }

    applySize() {
      const P = this.main;
      const cap = VC.isIOS ? 1280 : 1920;
      const sc = Math.min(1, cap / Math.max(P.width, P.height));
      this.canvas.width = Math.max(2, Math.round(P.width * sc / 2) * 2);
      this.canvas.height = Math.max(2, Math.round(P.height * sc / 2) * 2);
      this.titleCache.clear();
      this.wm = null;
      this.dirty = true;
    }

    /* ---------- context: tijdlijn of media-voorbeeld ---------- */
    setContext(mode, asset) {
      if (mode === 'asset' && asset) {
        if (this.mode === 'timeline') this.savedTime = this.time;
        this.pause();
        const p = new VC.Project();
        p.width = this.main.width; p.height = this.main.height; p.fps = this.main.fps;
        p.assets = this.main.assets;
        p._append(VC.clipFromAsset(Object.assign({}, asset, { markIn: null, markOut: null })));
        p.relayout();
        this.project = p; this.mode = 'asset'; this.time = 0; this.viewTime = null;
        this.slots.forEach((s) => { s.clipId = null; s.texFor = null; });
      } else if (this.mode === 'asset') {
        this.pause();
        this.project = this.main; this.mode = 'timeline'; this.time = this.savedTime; this.viewTime = null;
        this.slots.forEach((s) => { s.clipId = null; s.texFor = null; });
      }
      this.dirty = true;
    }

    /* ---------- transport ---------- */
    duration() { return this.project.duration(); }
    play() {
      if (this.playing) return;
      this.unlock();
      VC.Audio.ensure();
      if (this.time >= this.duration() - 0.02 && !this.reverse) this.time = 0;
      this.viewTime = null; this.reverse = false; this.rate = 1; this.playing = true; this.dirty = true;
      VC.bus.emit('transport');
    }
    pause() {
      if (!this.playing && this.rate === 1 && !this.reverse) return;
      this.playing = false; this.reverse = false; this.rate = 1; this.dirty = true;
      this.slots.forEach((s) => { if (!s.el.paused) s.el.pause(); });
      VC.bus.emit('transport');
    }
    toggle() { this.playing ? this.pause() : this.play(); }
    seek(t) {
      this.time = clamp(t, 0, this.duration());
      this.viewTime = null; this.dirty = true;
    }
    setSkim(t) { this.viewTime = t == null ? null : clamp(t, 0, this.duration()); this.dirty = true; }
    shuttle(dir) {
      this.unlock();
      VC.Audio.ensure();
      if (dir > 0) {
        if (this.playing && !this.reverse) this.rate = Math.min(4, this.rate * 2);
        else { this.reverse = false; this.rate = 1; this.playing = true; }
      } else {
        if (this.playing && this.reverse) this.rate = Math.min(4, this.rate * 2);
        else { this.reverse = true; this.rate = 1; this.playing = true; }
      }
      this.viewTime = null; this.dirty = true;
      VC.bus.emit('transport');
    }

    /* ---------- lagen ---------- */
    _isVisual(c) { return c.kind === 'video' || c.kind === 'image' || c.kind === 'title' || c.kind === 'generator'; }

    _newLayer(c, t) {
      const P = this.project;
      const lt0 = t - c.start;
      const ev = (p, base) => { const v = VC.evalKey(c, p, lt0); return v == null ? base : v; };
      const L = {
        clip: c, alpha: ev('opacity', c.opacity) / 100, offX: ev('posX', c.posX), offY: ev('posY', c.posY),
        scaleMul: ev('scale', c.scale) / 100, rot: ev('rotation', c.rotation), wipe: null,
        flipX: c.flipH ? -1 : 1, flipY: c.flipV ? -1 : 1
      };
      if (c.kenBurns) L.scaleMul *= 1 + (c.kenBurns / 100) * clamp((t - c.start) / c.duration, 0, 1);
      const lt = t - c.start, rt = c.start + c.duration - t;
      if (c.vFadeIn > 0 && lt < c.vFadeIn) L.alpha *= clamp(lt / c.vFadeIn, 0, 1);
      if (c.vFadeOut > 0 && rt < c.vFadeOut) L.alpha *= clamp(rt / c.vFadeOut, 0, 1);
      const an = c.kind === 'title' && c.title && c.title.anim;
      if (an && an !== 'none') {
        let p = 1;
        if (lt < 0.5) p = lt / 0.5; else if (rt < 0.35) p = rt / 0.35;
        p = clamp(p, 0, 1);
        const e = VC.ease(p), c1 = 1.70158, c3 = c1 + 1;
        const back = 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
        if (an === 'pop') { L.scaleMul *= 0.55 + 0.45 * back; L.alpha *= Math.min(1, p * 2.2); }
        else if (an === 'slideup') { L.offY -= (1 - e) * P.height * 0.12; L.alpha *= e; }
        else if (an === 'zoom') { L.scaleMul *= 1 + (1 - e) * 0.8; L.alpha *= p; }
        else if (an === 'slideleft') { L.offX -= (1 - e) * P.width * 0.25; L.alpha *= e; }
      }
      return L;
    }

    layersAt(t) {
      const P = this.project, W = P.width, H = P.height;
      const res = [], ctx = { white: 0 };
      const prim = P.primaryClips();
      for (let i = 0; i < prim.length; i++) {
        const c = prim[i];
        if (!c.enabled || !this._isVisual(c)) continue;
        const ti = P.transitionInfo(c);
        const tn = prim[i + 1] ? P.transitionInfo(prim[i + 1]) : null;
        const s = c.start - (ti ? ti.half : 0), e = c.start + c.duration + (tn ? tn.half : 0);
        if (t < s || t >= e) continue;
        const L = this._newLayer(c, t);
        if (ti && t < c.start + ti.half) VC.applyTransition(L, ti.type, 'in', (t - ti.start) / ti.d, W, H, ctx);
        if (tn && t >= c.start + c.duration - tn.half) VC.applyTransition(L, tn.type, 'out', (t - tn.start) / tn.d, W, H, ctx);
        res.push(L);
      }
      if (ctx.white > 0.001) res.push({ solid: [1, 1, 1, ctx.white] });
      for (let n = 1; n <= 3; n++) {
        P.clips.filter((c) => c.lane === n && c.enabled && this._isVisual(c) && t >= c.start && t < c.start + c.duration)
          .sort((a, b) => a.start - b.start)
          .forEach((c) => res.push(this._newLayer(c, t)));
      }
      return res;
    }

    /* ---------- toewijzing aan elementen ---------- */
    _assign(t) {
      const P = this.project;
      const want = new Map();
      const add = (c, pri) => {
        const a = P.assets[c.assetId];
        if (!a || a.kind === 'image') return;
        const cur = want.get(c.id);
        if (!cur || cur.pri > pri) want.set(c.id, { clip: c, pri });
      };
      for (const c of P.clips) {
        if (!c.enabled || c.kind === 'title' || c.kind === 'generator') continue;
        const ext = P.extInterval(c);
        if (t >= ext[0] && t < ext[1]) add(c, 0);
        else if (ext[0] > t && ext[0] < t + 1.6) add(c, 1);
      }
      const list = Array.from(want.values()).sort((a, b) => a.pri - b.pri || a.clip.start - b.clip.start);
      const keep = new Set(list.map((x) => x.clip.id));
      const bound = new Set(this.slots.filter((s) => s.clipId).map((s) => s.clipId));
      for (const { clip } of list) {
        if (bound.has(clip.id)) continue;
        const s = this.slots.find((x) => !x.clipId || !keep.has(x.clipId));
        if (!s) break;
        s.clipId = clip.id; s.texFor = null; s.dirtyTex = true;
        bound.add(clip.id);
      }
      for (const s of this.slots) {
        if (s.clipId && !keep.has(s.clipId)) {
          s.clipId = null; s.texFor = null;
          if (!s.el.paused) s.el.pause();
        }
      }
    }

    _updateSlots(t) {
      const P = this.project, fps = P.fps || 30;
      for (const s of this.slots) {
        if (!s.clipId) continue;
        const c = P.clip(s.clipId);
        const a = c && P.assets[c.assetId];
        if (!c || !a) { s.clipId = null; continue; }
        const el = s.el;
        if (s.url !== a.url) { s.url = a.url; el.src = a.url; s.dirtyTex = true; continue; }
        if (!s.chain && VC.Audio.ctx && !s.noChain) {
          try { s.chain = VC.Audio.chain(el); } catch (e) { s.noChain = true; }
        }
        el.muted = !s.chain;
        if (el.readyState < 1) continue;
        const ext = P.extInterval(c);
        const active = t >= ext[0] && t < ext[1];
        const tt = active ? t : Math.max(t, c.start);
        const target = VC.srcTime(c, tt, a);
        const raw = (c.freeze || c.reverse) ? target : c.srcIn + (tt - c.start) * c.speed;
        const dur = a.duration || el.duration || 1e9;
        const wantPlay = this.playing && !this.reverse && active && !c.freeze && !c.reverse && raw >= 0 && raw < dur - 0.05;
        const pr = clamp(c.speed * this.rate, 0.25, 4);
        if (wantPlay) {
          if (Math.abs(el.playbackRate - pr) > 0.01) el.playbackRate = pr;
          if (el.paused) {
            if (Math.abs(el.currentTime - target) > 0.08 && !el.seeking) el.currentTime = target;
            const pp = el.play(); if (pp && pp.catch) pp.catch(() => {});
          } else if (Math.abs(el.currentTime - target) > 0.4 && !el.seeking) {
            el.currentTime = target;
          }
        } else {
          if (!el.paused) el.pause();
          if (!el.seeking && Math.abs(el.currentTime - target) > 0.5 / fps) el.currentTime = target;
        }
      }
    }

    _updateAudio(t) {
      const ctx = VC.Audio.ctx;
      if (!ctx) return;
      const P = this.project, now = ctx.currentTime;
      for (const s of this.slots) {
        if (!s.chain) continue;
        let g = 0, pan = 0, nr = 0;
        const c = s.clipId ? P.clip(s.clipId) : null;
        if (c && this.playing && !this.reverse && c.enabled && !c.audioMuted && !s.el.paused) {
          const ext = P.extInterval(c);
          if (t >= ext[0] && t < ext[1]) {
            g = VC.dbToLin(c.volume);
            const lt = t - c.start, rt = c.start + c.duration - t;
            if (c.fadeIn > 0 && lt < c.fadeIn) g *= clamp(lt / c.fadeIn, 0, 1);
            if (c.fadeOut > 0 && rt < c.fadeOut) g *= clamp(rt / c.fadeOut, 0, 1);
            if (c.lane === 0) {
              const ti = P.transitionInfo(c);
              if (ti && t < c.start + ti.half) g *= Math.sin(clamp((t - ti.start) / ti.d, 0, 1) * Math.PI / 2);
              const i = P.storyline.indexOf(c.id);
              const nx = P.clip(P.storyline[i + 1]);
              const tn = nx ? P.transitionInfo(nx) : null;
              if (tn && t >= c.start + c.duration - tn.half) g *= Math.cos(clamp((t - tn.start) / tn.d, 0, 1) * Math.PI / 2);
            }
            pan = c.pan / 100; nr = c.noiseRemoval / 100;
          }
        }
        s.chain.gain.gain.setTargetAtTime(g, now, 0.012);
        if (s.chain.pan) s.chain.pan.pan.setTargetAtTime(pan, now, 0.02);
        const eq = (c && c.eq) || [0, 0, 0];
        if (s.chain.eqLow) {
          s.chain.eqLow.gain.setTargetAtTime(eq[0], now, 0.04);
          s.chain.eqMid.gain.setTargetAtTime(eq[1], now, 0.04);
          s.chain.eqHigh.gain.setTargetAtTime(eq[2], now, 0.04);
        }
        s.chain.hp.frequency.setTargetAtTime(10 + nr * 110, now, 0.03);
        s.chain.lp.frequency.setTargetAtTime(22000 - nr * 13000, now, 0.03);
      }
    }

    /** Kleine bemonstering van een clip (voor automatische kleurbalans). */
    sampleClip(c) {
      const a = this.project.assets[c.assetId];
      let src = null;
      if (c.kind === 'image' && a) src = a.img;
      else if (c.kind === 'video') { const s = this.slotFor(c.id); if (s && s.el.readyState >= 2) src = s.el; }
      if (!src) return null;
      const cv = this._sc || (this._sc = document.createElement('canvas'));
      cv.width = 48; cv.height = 27;
      const g = cv.getContext('2d', { willReadFrequently: true });
      g.drawImage(src, 0, 0, 48, 27);
      return g.getImageData(0, 0, 48, 27).data;
    }

    /* ---------- textures ---------- */
    _texFor(L) {
      const c = L.clip, gl = this.gl, P = this.project;
      const cw = this.canvas.width, ch = this.canvas.height;
      if (c.kind === 'title' || c.kind === 'generator') {
        const sig = JSON.stringify(c.kind === 'title' ? c.title : c.gen) + cw + 'x' + ch;
        let e = this.titleCache.get(c.id);
        if (!e || e.sig !== sig) {
          const cv = c.kind === 'title' ? VC.renderTitle(c, cw, ch) : VC.renderGenerator(c, cw, ch);
          if (!e) { e = { tex: gl.createTex() }; this.titleCache.set(c.id, e); }
          e.sig = sig; e.w = cw; e.h = ch; gl.upload(e.tex, cv);
        }
        return { tex: e.tex, w: e.w, h: e.h, full: true };
      }
      const a = P.assets[c.assetId];
      if (!a) return null;
      if (a.kind === 'image') {
        let e = this.imgTex.get(a.id);
        if (!e && a.img) { e = { tex: gl.createTex(), w: a.width, h: a.height }; gl.upload(e.tex, a.img); this.imgTex.set(a.id, e); }
        return e || null;
      }
      const s = this.slotFor(c.id);
      if (!s) return null;
      if (s.el.readyState >= 2 && (this.playing || s.dirtyTex || s.texFor !== c.id)) {
        gl.upload(s.tex, s.el); s.texFor = c.id; s.dirtyTex = false;
      }
      if (s.texFor !== c.id) return null;
      return { tex: s.tex, w: s.el.videoWidth || a.width || 16, h: s.el.videoHeight || a.height || 9 };
    }

    _render(t) {
      const P = this.project, gl = this.gl;
      gl.begin(P.width, P.height);
      const layers = this.layersAt(t);
      for (const L of layers) {
        if (L.solid) { gl.drawSolid(L.solid); continue; }
        const tx = this._texFor(L);
        if (!tx) continue;
        const c = L.clip;
        gl.drawLayer({
          tex: tx.tex, srcW: tx.w, srcH: tx.h, full: tx.full, opacity: L.alpha,
          posX: L.offX, posY: L.offY, scale: L.scaleMul, rot: L.rot, conform: c.conform, flipX: L.flipX, flipY: L.flipY,
          crop: [c.cropL / 100, c.cropR / 100, c.cropT / 100, c.cropB / 100],
          color: c.color, fx: VC.effectUniforms(c.effects), time: t, wipe: L.wipe
        });
      }
      if (this.main.watermark && this.mode === 'timeline') {
        if (!this.wm) { this.wm = { tex: gl.createTex() }; gl.upload(this.wm.tex, VC.renderWatermark(this.canvas.width, this.canvas.height)); }
        gl.drawLayer({ tex: this.wm.tex, srcW: this.canvas.width, srcH: this.canvas.height, full: true, opacity: 1, posX: 0, posY: 0, scale: 1, rot: 0, conform: 'fit', crop: [0, 0, 0, 0], color: VC.defaultColor(), fx: {}, time: 0 });
      }
    }

    /* ---------- hoofdlus ---------- */
    _tick(now) {
      const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      try {
        const P = this.project;
        if (this.playing) {
          this.time += dt * this.rate * (this.reverse ? -1 : 1);
          const dur = P.duration();
          if (this.time >= dur) {
            if (this.loop && !this.exporting) { this.time = 0; } else { this.time = dur; this.pause(); VC.bus.emit('ended'); }
          } else if (this.time < 0) { this.time = 0; this.pause(); }
        }
        const vt = (this.viewTime != null && !this.playing) ? this.viewTime : this.time;
        this._assign(vt);
        this._updateSlots(vt);
        const seeking = this.slots.some((s) => s.clipId && s.el.seeking);
        if (this.playing || this.dirty || seeking) { this._render(vt); this.dirty = false; }
        this._updateAudio(vt);
        if (this.onFrame && (this.playing || vt !== this._lastEmit || seeking)) { this._lastEmit = vt; this.onFrame(vt); }
      } catch (e) {
        console.error('engine tick', e);
      }
      requestAnimationFrame((t) => this._tick(t));
    }

    /* ---------- export ---------- */
    async _pickCodec(w, h, bitrate, fps) {
      const list = (w * h > 1920 * 1080)
        ? ['avc1.640033', 'avc1.4d0033', 'avc1.420033', 'avc1.64002a', 'avc1.42001f']
        : ['avc1.64002a', 'avc1.4d002a', 'avc1.42001f'];
      for (const codec of list) {
        try {
          const cfg = { codec, width: w, height: h, bitrate, framerate: fps };
          const r = await VideoEncoder.isConfigSupported(cfg);
          if (r && r.supported) return cfg;
        } catch (e) {}
      }
      return null;
    }

    async _renderAudioOffline(dur) {
      const P = this.main;
      const aClips = P.clips.filter((c) => {
        if (!c.enabled || c.audioMuted || c.reverse) return false;
        const a = P.assets[c.assetId];
        return a && a.url && (a.kind === 'audio' || (a.kind === 'video' && a.hasAudio !== false));
      });
      if (!aClips.length) return { hasAudio: false, buf: null };
      if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return { hasAudio: true, buf: null };
      const sup = await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 }).catch(() => ({ supported: false }));
      if (!sup || !sup.supported) return { hasAudio: true, buf: null };

      const decodedMap = new Map();
      const tmpCtx = new (window.AudioContext || window.webkitAudioContext)();
      try {
        for (const c of aClips) {
          const a = P.assets[c.assetId];
          if (decodedMap.has(a.id)) continue;
          if (a.size && a.size > 50 * 1024 * 1024) return { hasAudio: true, buf: null };
          const ab = await (await fetch(a.url)).arrayBuffer();
          decodedMap.set(a.id, await tmpCtx.decodeAudioData(ab));
        }
      } catch (e) {
        return { hasAudio: true, buf: null };
      } finally {
        tmpCtx.close().catch(() => {});
      }

      const sr = 48000;
      const off = new OfflineAudioContext(2, Math.max(1, Math.ceil(dur * sr)), sr);
      for (const c of aClips) {
        const db = decodedMap.get(c.assetId);
        if (!db) continue;
        const src = off.createBufferSource();
        src.buffer = db;
        src.playbackRate.value = c.speed || 1;
        const g = off.createGain();
        const volLin = Math.pow(10, (c.volume || 0) / 20);
        const s0 = Math.max(0, c.start), d = Math.max(0.05, c.duration);
        const fi = Math.min(c.fadeIn || 0, d * 0.45), fo = Math.min(c.fadeOut || 0, d * 0.45);
        g.gain.setValueAtTime(fi > 0 ? 0 : volLin, s0);
        if (fi > 0) g.gain.linearRampToValueAtTime(volLin, s0 + fi);
        if (fo > 0) {
          g.gain.setValueAtTime(volLin, Math.max(s0, s0 + d - fo));
          g.gain.linearRampToValueAtTime(0, s0 + d);
        }
        src.connect(g);
        g.connect(off.destination);
        src.start(s0, Math.max(0, c.srcIn || 0), d * (c.speed || 1));
      }
      return { hasAudio: true, buf: await off.startRendering() };
    }

    async _exportWebCodecs(opts, ew, eh, dur, fps, bitrate) {
      if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined' || !window.Mp4Muxer) return null;
      const maxSec = (ew * eh <= 1280 * 720) ? 180 : 90;
      const disk = VC.openDiskExportStream ? await VC.openDiskExportStream('js/opfs-worker.js?v=' + (window.VC_V || '1'), 'export.mp4') : null;
      if (!disk && VC.isIOS && (dur > maxSec || ew * eh > 1920 * 1080)) return null;
      const vCfg = await this._pickCodec(ew, eh, bitrate, fps);
      if (!vCfg) { if (disk) await disk.cleanup(); return null; }
      const au = await this._renderAudioOffline(dur);
      if (au.hasAudio && !au.buf) { if (disk) await disk.cleanup(); return null; } // val terug op MediaRecorder zodat geluid behouden blijft

      const chunks = [];
      const target = new window.Mp4Muxer.StreamTarget({
        onData: (data, position) => {
          if (disk) disk.write(data, position);
          else chunks.push({ data: new Uint8Array(data), position });
        },
        chunked: true
      });
      const muxer = new window.Mp4Muxer.Muxer({
        target,
        video: { codec: 'avc', width: ew, height: eh },
        audio: au.buf ? { codec: 'aac', numberOfChannels: 2, sampleRate: 48000 } : undefined,
        fastStart: false
      });

      let encErr = null;
      const vEnc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { encErr = e; } });
      vEnc.configure(vCfg);
      let aEnc = null;
      if (au.buf) {
        aEnc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => { encErr = e; } });
        aEnc.configure({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 });
      }

      const seekWait = (el, targetT) => new Promise((res) => {
        const tgt = clamp(targetT, 0, Math.max(0, (el.duration || 1) - 0.02));
        if (Math.abs(el.currentTime - tgt) < 0.002 && el.readyState >= 2) { res(); return; }
        let done = false;
        const fin = () => { if (done) return; done = true; el.removeEventListener('seeked', fin); clearTimeout(to); res(); };
        const to = setTimeout(fin, 2500);
        el.addEventListener('seeked', fin);
        el.currentTime = tgt;
      });

      const totalFrames = Math.max(1, Math.round(dur * fps));
      const frameUs = Math.round(1_000_000 / fps);
      for (let f = 0; f < totalFrames; f++) {
        if ((opts.shouldCancel && opts.shouldCancel()) || encErr) break;
        const t = Math.min(dur - 0.001, f / fps);
        this.time = t;
        this._updateSlots(t, false);
        const layers = this.layersAt(t);
        for (const L of layers) {
          if (L.slot && L.slot.el && L.srcT != null) {
            await seekWait(L.slot.el, L.srcT);
            L.slot.dirtyTex = true;
          }
        }
        this._render(t);
        while (vEnc.encodeQueueSize > 6 && !(opts.shouldCancel && opts.shouldCancel())) await VC.wait(10);
        const vf = new VideoFrame(this.canvas, { timestamp: f * frameUs, duration: frameUs });
        vEnc.encode(vf, { keyFrame: f % (fps * 2) === 0 });
        vf.close();
        if (opts.onProgress) opts.onProgress(clamp((f + 1) / totalFrames, 0, 1));
      }

      const cancelled = !!(opts.shouldCancel && opts.shouldCancel());
      if (cancelled) {
        try { vEnc.close(); } catch (e) {}
        try { aEnc && aEnc.close(); } catch (e) {}
        if (disk) await disk.cleanup();
        return { cancelled: true, blob: new Blob(), mime: 'video/mp4' };
      }
      if (encErr) { if (disk) await disk.cleanup(); throw encErr; }

      if (aEnc && au.buf) {
        const ch0 = au.buf.getChannelData(0), ch1 = au.buf.numberOfChannels > 1 ? au.buf.getChannelData(1) : ch0;
        const block = 1024;
        for (let off = 0; off < ch0.length; off += block) {
          const len = Math.min(block, ch0.length - off);
          const planar = new Float32Array(len * 2);
          planar.set(ch0.subarray(off, off + len), 0);
          planar.set(ch1.subarray(off, off + len), len);
          const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: len, numberOfChannels: 2, timestamp: Math.round((off / 48000) * 1e6), data: planar });
          aEnc.encode(ad); ad.close();
          if (aEnc.encodeQueueSize > 16) await VC.wait(5);
        }
        await aEnc.flush(); aEnc.close();
      }
      await vEnc.flush(); vEnc.close();
      muxer.finalize();
      if (disk) {
        const fileBlob = await disk.finalizeFile('export.mp4');
        return { blob: fileBlob, mime: 'video/mp4', cancelled: false, cleanup: () => disk.cleanup() };
      }
      let totalBytes = 0;
      for (const c of chunks) totalBytes = Math.max(totalBytes, c.position + c.data.byteLength);
      const outBuf = new Uint8Array(totalBytes);
      for (const c of chunks) outBuf.set(c.data, c.position);
      chunks.length = 0;
      return { blob: new Blob([outBuf], { type: 'video/mp4' }), mime: 'video/mp4', cancelled: false };
    }

    async exportMain(opts) {
      opts = opts || {};
      this.setContext('timeline');
      this.pause();
      const P = this.main, dur = P.duration();
      if (dur <= 0) throw new Error('De tijdlijn is leeg.');
      this.exporting = true;
      this.unlock();
      VC.Audio.ensure();
      const prevW = this.canvas.width, prevH = this.canvas.height;
      const ew = opts.width || prevW, eh = opts.height || prevH;
      if (ew !== prevW || eh !== prevH) this.gl.resize(ew, eh);
      try {
        const bitrate = Math.round(Math.min(22e6, Math.max(3.5e6, ew * eh * P.fps * 0.055)));
        try {
          const wc = await this._exportWebCodecs(opts, ew, eh, dur, P.fps || 30, bitrate);
          if (wc) return wc;
        } catch (wcErr) { console.warn('WebCodecs fallback naar MediaRecorder:', wcErr); }
        this.time = 0; this.viewTime = null; this.dirty = true;
        await VC.wait(500);
        const stream = this.canvas.captureStream(P.fps);
        const at = VC.Audio.dest && VC.Audio.dest.stream.getAudioTracks()[0];
        if (at) stream.addTrack(at);
        const cands = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
        const mime = cands.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
        const rec = new MediaRecorder(stream, Object.assign({ videoBitsPerSecond: bitrate }, mime ? { mimeType: mime } : {}));
        const chunks = [];
        rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
        const stopped = new Promise((r) => { rec.onstop = r; });
        rec.start(250);
        this.play();
        await new Promise((res) => {
          const iv = setInterval(() => {
            if (opts.onProgress) opts.onProgress(clamp(this.time / dur, 0, 1));
            if (!this.playing || (opts.shouldCancel && opts.shouldCancel())) { clearInterval(iv); res(); }
          }, 100);
        });
        const cancelled = !!(opts.shouldCancel && opts.shouldCancel());
        await VC.wait(350);
        this.pause();
        rec.stop();
        await stopped;
        const type = rec.mimeType || mime || 'video/webm';
        return { blob: new Blob(chunks, { type }), mime: type, cancelled };
      } finally {
        if (this.canvas.width !== prevW || this.canvas.height !== prevH) this.gl.resize(prevW, prevH);
        this.exporting = false;
        this.time = 0; this.dirty = true;
      }
    }
  };
})();
