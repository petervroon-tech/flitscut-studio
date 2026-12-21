/* VroonCut Pro — beeldstabilisatie (bewegingsschatting via blokvergelijking → keyframes) */
(function () {
  'use strict';
  const VC = window.VC = window.VC || {};

  /** Schat hoeveel de inhoud van b t.o.v. a is verschoven: b(x,y) ≈ a(x-dx, y-dy). Geeft [dx,dy] (subpixel). */
  VC.estimateShift = function (a, b, w, h, range) {
    const r = range || 8;
    const n = 2 * r + 1;
    const cost = new Float32Array(n * n);
    let best = Infinity, bi = 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        let sad = 0, cnt = 0;
        for (let y = r; y < h - r; y += 2) {
          const row = y * w, row2 = (y - dy) * w;
          for (let x = r; x < w - r; x += 2) {
            sad += Math.abs(b[row + x] - a[row2 + x - dx]);
            cnt++;
          }
        }
        const v = sad / cnt;
        const idx = (dy + r) * n + (dx + r);
        cost[idx] = v;
        if (v < best) { best = v; bi = idx; }
      }
    }
    const bx = bi % n, by = Math.floor(bi / n);
    const sub = (cm, c0, cp) => { const den = cm - 2 * c0 + cp; return Math.abs(den) < 1e-9 ? 0 : VC.clamp((cm - cp) / (2 * den), -0.5, 0.5); };
    let sx = 0, sy = 0;
    if (bx > 0 && bx < n - 1) sx = sub(cost[by * n + bx - 1], cost[bi], cost[by * n + bx + 1]);
    if (by > 0 && by < n - 1) sy = sub(cost[(by - 1) * n + bx], cost[bi], cost[(by + 1) * n + bx]);
    return [bx - r + sx, by - r + sy];
  };

  /** Gladstrijken van een pad met een voortschrijdend gemiddelde. */
  VC.smoothPath = function (D, half) {
    const S = new Array(D.length);
    for (let i = 0; i < D.length; i++) {
      let sx = 0, sy = 0, n = 0;
      for (let j = Math.max(0, i - half); j <= Math.min(D.length - 1, i + half); j++) { sx += D[j][0]; sy += D[j][1]; n++; }
      S[i] = [sx / n, sy / n];
    }
    return S;
  };

  const seekTo = (el, t) => new Promise((res) => {
    let done = false;
    const f = () => { if (done) return; done = true; el.removeEventListener('seeked', f); res(); };
    el.addEventListener('seeked', f);
    setTimeout(f, 2500);
    try { el.currentTime = t; } catch (e) { f(); }
  });

  VC.Stabilizer = {
    /**
     * Analyseert de clip en schrijft posX/posY-keyframes die de trilling compenseren.
     * opts: {smooth (s), fps, onProgress(f), shouldCancel()}
     */
    async run(clipId, opts) {
      opts = opts || {};
      const P = VC.project, c = P.clip(clipId), a = c && P.assets[c.assetId];
      if (!c || !a || a.kind !== 'video') throw new Error('Selecteer een videoclip.');
      const el = document.createElement('video');
      el.muted = true; el.playsInline = true; el.preload = 'auto';
      el.style.cssText = 'position:absolute;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none';
      (VC.Media.host || document.body).appendChild(el);
      try {
        await new Promise((res, rej) => { el.onloadedmetadata = res; el.onerror = () => rej(new Error('Video niet te laden')); el.src = a.url; });
        const GW = 160, GH = Math.max(40, Math.round(GW * (el.videoHeight || a.height || 9) / (el.videoWidth || a.width || 16)));
        const cv = document.createElement('canvas'); cv.width = GW; cv.height = GH;
        const g = cv.getContext('2d', { willReadFrequently: true });
        const fps = opts.fps || 12, dt = 1 / fps;
        const n = Math.min(900, Math.max(2, Math.floor(c.duration / dt) + 1));
        const times = [], D = [];
        let prev = null, cx = 0, cy = 0;
        for (let i = 0; i < n; i++) {
          if (opts.shouldCancel && opts.shouldCancel()) return null;
          const lt = Math.min(c.duration, i * dt);
          await seekTo(el, VC.srcTime(c, c.start + lt, a));
          g.drawImage(el, 0, 0, GW, GH);
          const d = g.getImageData(0, 0, GW, GH).data;
          const gray = new Float32Array(GW * GH);
          for (let p = 0, q = 0; p < d.length; p += 4, q++) gray[q] = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
          if (prev) { const s = VC.estimateShift(prev, gray, GW, GH, 8); cx += s[0]; cy += s[1]; }
          times.push(lt); D.push([cx, cy]);
          prev = gray;
          if (opts.onProgress) opts.onProgress((i + 1) / n);
        }
        const half = Math.max(2, Math.round((opts.smooth || 0.8) * fps));
        const S = VC.smoothPath(D, half);
        const aspect = (el.videoWidth || a.width) / (el.videoHeight || a.height);
        const pa = P.width / P.height;
        const quadW = (aspect >= pa ? P.width : P.height * aspect) * (c.scale / 100);
        const k = quadW / GW, maxShift = quadW * 0.07;
        const kx = [], ky = [];
        for (let i = 0; i < n; i++) {
          const ox = VC.clamp((S[i][0] - D[i][0]) * k, -maxShift, maxShift);
          const oy = VC.clamp((S[i][1] - D[i][1]) * k, -maxShift, maxShift);
          kx.push({ t: +times[i].toFixed(3), v: Math.round((c.posX + ox) * 10) / 10 });
          ky.push({ t: +times[i].toFixed(3), v: Math.round((c.posY - oy) * 10) / 10 });
        }
        VC.Inspector._self = true;
        P.setProps([c.id], (cc) => {
          cc.keys = cc.keys || {};
          cc.keys.posX = kx; cc.keys.posY = ky;
          if (!cc.stabilized) { cc.scale = Math.round(cc.scale * 1.1 * 10) / 10; cc.stabilized = true; }
        });
        VC.Inspector._self = false;
        return { D, S, times, k };
      } finally {
        el.remove();
      }
    }
  };
})();
