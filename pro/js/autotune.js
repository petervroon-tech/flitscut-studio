/* VroonCut Pro — auto-verbeteren: analyseert ruis, licht, beweging en rood-aandeel en stelt ruisonderdrukking + verscherping in */
(function () {
  'use strict';
  const VC = window.VC = window.VC || {};
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const median = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);

  function seekTo(el, t, timeoutMs) {
    return new Promise((resolve) => {
      let done = false;
      const fin = (ok) => { if (done) return; done = true; el.removeEventListener('seeked', on); clearTimeout(to); resolve(ok); };
      const on = () => fin(true);
      const to = setTimeout(() => fin(false), timeoutMs || 6000);
      el.addEventListener('seeked', on);
      const target = clamp(t, 0, Math.max(0, (el.duration || 1) - 0.05));
      if (Math.abs(el.currentTime - target) < 0.001) { fin(true); return; }
      el.currentTime = target;
    });
  }

  /** Ruisschatting (Immerkaer) op vlakke delen; sigma op 0..255-luma-schaal. */
  VC.estimateNoiseSigma = function (Y, w, h) {
    const hist = new Uint32Array(512); let n = 0;
    for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) {
      const i = y * w + x; const g = Math.abs(Y[i + 1] - Y[i - 1]) + Math.abs(Y[i + w] - Y[i - w]);
      hist[Math.min(511, Math.round(g))]++; n++;
    }
    if (!n) return 0;
    let acc = 0, thr = 0;
    for (let b = 0; b < 512; b++) { acc += hist[b]; if (acc >= n * 0.5) { thr = b; break; } }
    let sum = 0, cnt = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x; const g = Math.abs(Y[i + 1] - Y[i - 1]) + Math.abs(Y[i + w] - Y[i - w]);
      if (g > thr) continue;
      const lap = Y[i - w - 1] - 2 * Y[i - w] + Y[i - w + 1] - 2 * Y[i - 1] + 4 * Y[i] - 2 * Y[i + 1] + Y[i + w - 1] - 2 * Y[i + w] + Y[i + w + 1];
      sum += Math.abs(lap); cnt++;
    }
    return cnt ? Math.sqrt(Math.PI / 2) * (sum / cnt) / 6 : 0;
  };

  function frameStats(el, cv, g) {
    g.drawImage(el, 0, 0, cv.width, cv.height);
    const d = g.getImageData(0, 0, cv.width, cv.height).data, n = cv.width * cv.height;
    const Y = new Float32Array(n), hist = new Uint32Array(256);
    let sumY = 0, red = 0, mx = 0;
    for (let p = 0, q = 0; q < n; p += 4, q++) {
      const r = d[p], gr = d[p + 1], b = d[p + 2], y = 0.299 * r + 0.587 * gr + 0.114 * b;
      Y[q] = y; sumY += y; if (y > mx) mx = y;
      hist[clamp(Math.round(y), 0, 255)]++;
      if (r > 110 && r > gr * 1.6 && r > b * 1.6) red++;
    }
    let acc = 0, p05 = 0, p95 = 255;
    for (let b = 0; b < 256; b++) { acc += hist[b]; if (acc >= n * 0.05) { p05 = b; break; } }
    acc = 0;
    for (let b = 0; b < 256; b++) { acc += hist[b]; if (acc >= n * 0.95) { p95 = b; break; } }
    return { Y, luma: sumY / n, red: red / n, max: mx, range: p95 - p05 };
  }
  function smallLuma(el, cv, g) {
    g.drawImage(el, 0, 0, cv.width, cv.height);
    const d = g.getImageData(0, 0, cv.width, cv.height).data, out = new Float32Array(cv.width * cv.height);
    for (let p = 0, q = 0; q < out.length; p += 4, q++) out[q] = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
    return out;
  }

  /** Analyseert het bronbereik [t0,t1] van een video-asset. Geeft null bij annuleren of onleesbaar beeld. */
  VC.AutoTune = {
    async analyze(asset, t0, t1, opts) {
      opts = opts || {};
      const samples = opts.samples || 5;
      const el = document.createElement('video');
      el.muted = true; el.playsInline = true; el.preload = 'auto';
      el.style.cssText = 'position:absolute;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none';
      (VC.Media && VC.Media.host || document.body).appendChild(el);
      try {
        await new Promise((res, rej) => { el.onloadeddata = res; el.onerror = () => rej(new Error('Video niet te laden')); el.src = asset.url; });
        const vw = el.videoWidth || asset.width, vh = el.videoHeight || asset.height;
        if (!vw || !vh) return null;
        const cw = Math.min(640, vw), ch = Math.max(2, Math.round(cw * vh / vw));
        const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const g = cv.getContext('2d', { willReadFrequently: true });
        const sv = document.createElement('canvas'); sv.width = 80; sv.height = Math.max(2, Math.round(80 * vh / vw)); const sg = sv.getContext('2d', { willReadFrequently: true });
        const sig = [], lum = [], red = [], mot = [], rng = []; let usable = 0;
        const span = Math.max(0.3, t1 - t0);
        for (let i = 0; i < samples; i++) {
          if (opts.shouldCancel && opts.shouldCancel()) return null;
          const t = t0 + span * (0.08 + 0.84 * i / Math.max(1, samples - 1));
          if (!(await seekTo(el, t))) continue;
          const a = smallLuma(el, sv, sg), st = frameStats(el, cv, g);
          if (st.max < 3) continue;
          usable++; sig.push(VC.estimateNoiseSigma(st.Y, cw, ch)); lum.push(st.luma); red.push(st.red); rng.push(st.range);
          if (await seekTo(el, t + 0.2)) { const b = smallLuma(el, sv, sg); let d = 0; for (let k = 0; k < a.length; k++) d += Math.abs(a[k] - b[k]); mot.push(d / a.length); }
          if (opts.onProgress) opts.onProgress((i + 1) / samples);
        }
        if (usable < 2) return null;
        return { sigma: median(sig), luma: mean(lum), red: mean(red), range: mean(rng), motion: mot.length ? median(mot) : 3, width: vw, height: vh };
      } finally { el.remove(); }
    },

    /** Vertaalt analyse naar effect-hoeveelheden (0..100) van VroonCut Pro + leesbare uitleg. */
    recommend(a) {
      const s = a.sigma;
      let sp = clamp(0.12 + (s - 1.0) * 0.05, 0.12, 0.38);
      if (a.luma < 70) sp += 0.03;
      sp = clamp(sp, 0.12, 0.40);
      let den = sp * 100 * 1.05;
      if (a.red > 0.18) den = Math.min(den, 35); // rood blijft strak, nooit plastic
      let sh = 0.24 + (a.width < 1000 ? 0.04 : 0) + (s > 5 ? 0.03 : 0);
      const sharpen = clamp(sh, 0.18, 0.34) * 85;
      const mf = clamp((a.motion - 2.5) / 9, 0, 1);
      const noiseLbl = s < 1.6 ? 'weinig' : s < 3.5 ? 'matig' : s < 6 ? 'veel' : 'erg veel';
      const lightLbl = a.luma < 70 ? 'donker' : a.luma > 170 ? 'licht' : 'normaal licht';
      const moveLbl = mf < 0.25 ? 'rustig' : mf < 0.65 ? 'wat beweging' : 'veel beweging';
      const rng = a.range != null ? a.range : 140;
      const needsSparkle = rng < 125 || a.luma < 85;
      const contrast = needsSparkle ? Math.round(clamp((125 - rng) / 125 * 8 + (a.luma < 85 ? 3 : 0), 3, 8)) : 0;
      const sat = needsSparkle && a.red <= 0.18 ? (rng < 105 ? 6 : 4) : 0;
      const sparkLbl = needsSparkle ? `, lichte sprankeling (+${contrast} contrast${sat ? ', +' + sat + ' kleur' : ''})` : ', sprankeling niet nodig';
      return {
        denoise: Math.round(clamp(den, 8, 42)), sharpen: Math.round(clamp(sharpen, 12, 32)),
        contrast, sat,
        summary: `${noiseLbl} ruis, ${lightLbl}, ${moveLbl}${a.red > 0.18 ? ', veel rood (denoise begrensd)' : ''}${sparkLbl}`
      };
    }
  };
})();
