/**
 * FlitsCut Studio — Auto-instellingen
 * Analyseert een video (ruis, helderheid, beweging, rood-aandeel, resolutie) en
 * adviseert denoise / verscherping / audio-filters en export-bitrate.
 * Alles gebeurt lokaal in de browser.
 */

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const round2 = (v) => Math.round(v * 100) / 100;

function seekTo(video, t, timeoutMs = 6000) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      video.removeEventListener('seeked', onSeeked);
      clearTimeout(timer);
      resolve(ok);
    };
    const onSeeked = () => finish(true);
    const timer = setTimeout(() => finish(false), timeoutMs);
    video.addEventListener('seeked', onSeeked);
    const target = clamp(t, 0, Math.max(0, (video.duration || 1) - 0.05));
    if (Math.abs(video.currentTime - target) < 0.001) { finish(true); return; }
    video.currentTime = target;
  });
}

/** Ruisschatting (Immerkaer) op alleen de vlakke delen van het beeld. Geeft sigma op 0..255 luma-schaal. */
export function estimateNoiseSigma(Y, w, h) {
  const hist = new Uint32Array(512);
  let n = 0;
  for (let y = 1; y < h - 1; y += 2) {
    for (let x = 1; x < w - 1; x += 2) {
      const i = y * w + x;
      const g = Math.abs(Y[i + 1] - Y[i - 1]) + Math.abs(Y[i + w] - Y[i - w]);
      hist[Math.min(511, Math.round(g))]++;
      n++;
    }
  }
  if (!n) return 0;
  let acc = 0, thr = 0;
  for (let b = 0; b < 512; b++) { acc += hist[b]; if (acc >= n * 0.5) { thr = b; break; } }
  let sum = 0, cnt = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const g = Math.abs(Y[i + 1] - Y[i - 1]) + Math.abs(Y[i + w] - Y[i - w]);
      if (g > thr) continue;
      const lap = Y[i - w - 1] - 2 * Y[i - w] + Y[i - w + 1]
        - 2 * Y[i - 1] + 4 * Y[i] - 2 * Y[i + 1]
        + Y[i + w - 1] - 2 * Y[i + w] + Y[i + w + 1];
      sum += Math.abs(lap);
      cnt++;
    }
  }
  if (!cnt) return 0;
  return Math.sqrt(Math.PI / 2) * (sum / cnt) / 6;
}

function frameStats(video, cv, g) {
  g.drawImage(video, 0, 0, cv.width, cv.height);
  const d = g.getImageData(0, 0, cv.width, cv.height).data;
  const n = cv.width * cv.height;
  const Y = new Float32Array(n);
  const hist = new Uint32Array(256);
  let sumY = 0, red = 0;
  for (let p = 0, q = 0; q < n; p += 4, q++) {
    const r = d[p], gr = d[p + 1], b = d[p + 2];
    const y = 0.299 * r + 0.587 * gr + 0.114 * b;
    Y[q] = y; sumY += y;
    hist[clamp(Math.round(y), 0, 255)]++;
    if (r > 110 && r > gr * 1.6 && r > b * 1.6) red++;
  }
  let acc = 0, p05 = 0, p95 = 255;
  for (let b = 0; b < 256; b++) { acc += hist[b]; if (acc >= n * 0.05) { p05 = b; break; } }
  acc = 0;
  for (let b = 0; b < 256; b++) { acc += hist[b]; if (acc >= n * 0.95) { p95 = b; break; } }
  return { Y, luma: sumY / n, red: red / n, range: p95 - p05 };
}

function smallLuma(video, cv, g) {
  g.drawImage(video, 0, 0, cv.width, cv.height);
  const d = g.getImageData(0, 0, cv.width, cv.height).data;
  const out = new Float32Array(cv.width * cv.height);
  for (let p = 0, q = 0; q < out.length; p += 4, q++) out[q] = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
  return out;
}

const median = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);

/**
 * Analyseert de (reeds geladen) video-element. Zet de afspeelpositie daarna terug.
 * opts: { samples, shouldAbort(), onProgress(f) }
 * Geeft null terug bij afbreken of als er geen bruikbaar beeld te lezen is.
 */
export async function analyzeVideo(video, opts = {}) {
  const samples = opts.samples || 6;
  const dur = video.duration || 0;
  const vw = video.videoWidth || 0, vh = video.videoHeight || 0;
  if (!dur || !vw || !vh) return null;
  const startTime = video.currentTime;
  const wasPaused = video.paused;
  const cw = Math.min(640, vw), ch = Math.max(2, Math.round(cw * vh / vw));
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const g = cv.getContext('2d', { willReadFrequently: true });
  const sv = document.createElement('canvas'); sv.width = 80; sv.height = Math.max(2, Math.round(80 * vh / vw));
  const sg = sv.getContext('2d', { willReadFrequently: true });

  const sigmas = [], lumas = [], reds = [], motions = [], ranges = [];
  let usable = 0;
  try {
    for (let i = 0; i < samples; i++) {
      if (opts.shouldAbort && opts.shouldAbort()) return null;
      const t = dur * (0.08 + (0.84 * i) / Math.max(1, samples - 1));
      if (!(await seekTo(video, t))) continue;
      const a = smallLuma(video, sv, sg);
      const st = frameStats(video, cv, g);
      if (st.luma < 1.5 && Math.max(...Y_range(st.Y)) < 3) continue; // zwart/onleesbaar frame
      usable++;
      sigmas.push(estimateNoiseSigma(st.Y, cw, ch));
      lumas.push(st.luma);
      reds.push(st.red);
      ranges.push(st.range);
      if (await seekTo(video, t + 0.2)) {
        const b = smallLuma(video, sv, sg);
        let diff = 0;
        for (let k = 0; k < a.length; k++) diff += Math.abs(a[k] - b[k]);
        motions.push(diff / a.length);
      }
      if (opts.onProgress) opts.onProgress((i + 1) / samples);
    }
  } finally {
    try { await seekTo(video, startTime, 3000); } catch (e) { /* negeren */ }
    if (!wasPaused) video.play().catch(() => { });
  }
  if (usable < 2) return null;
  return {
    sigma: median(sigmas),
    luma: mean(lumas),
    red: mean(reds),
    range: mean(ranges),
    motion: motions.length ? median(motions) : 3,
    width: vw,
    height: vh,
    duration: dur,
    samples: usable
  };
}

function Y_range(Y) {
  let mn = 255, mx = 0;
  for (let i = 0; i < Y.length; i += 7) { if (Y[i] < mn) mn = Y[i]; if (Y[i] > mx) mx = Y[i]; }
  return [mn, mx];
}

/** Rustigste niveau van de waveform (240 pieken, 0..1) → dB. */
export function audioFloorDb(waveform) {
  if (!waveform || !waveform.length) return null;
  const s = Array.from(waveform).filter((v) => v > 0).sort((a, b) => a - b);
  if (s.length < 10) return null;
  const f = s[Math.floor(s.length * 0.1)];
  return 20 * Math.log10(Math.max(1e-5, f));
}

/** Vertaalt de analyse naar instellingen + leesbare uitleg. */
export function recommend(a, waveform) {
  const s = a.sigma;
  let spatial = clamp(0.24 + (s - 1.0) * 0.07, 0.24, 0.52);
  if (a.luma < 75) spatial += 0.04;
  if (a.red > 0.18) spatial = Math.min(spatial, 0.42); // rood blijft strak i.p.v. wollig
  spatial = clamp(spatial, 0.24, 0.55);

  const mf = clamp((a.motion - 2.5) / 9, 0, 1); // 0 = rustig, 1 = veel beweging
  const tbase = clamp(0.08 + (s - 1.0) * 0.035, 0.06, 0.20);
  const temporal = tbase * (1 - 0.90 * mf);

  let sharpen = 0.30;
  if (a.width < 1000) sharpen += 0.06;
  if (s > 4) sharpen += 0.05;
  sharpen = clamp(sharpen, 0.28, 0.45);

  const rng = a.range != null ? a.range : 140;
  const needsSparkle = rng < 125 || a.luma < 85;
  const contrast = needsSparkle ? round2(1.06 + clamp((125 - rng) / 125 * 0.06 + (a.luma < 85 ? 0.02 : 0), 0.02, 0.06)) : 1.06;
  const saturation = needsSparkle && a.red <= 0.18 ? round2(1.0 + (rng < 105 ? 0.06 : 0.04)) : 1.02;

  const st = {
    spatialDenoise: round2(spatial),
    temporalDenoise: round2(temporal),
    sharpen: round2(sharpen),
    saturation,
    contrast,
    bloom: 0.0,
    audioDenoiseEnabled: true,
    audioHighpass: 80,
    audioLowpass: 12000,
    audioGate: -50,
    audioCompression: 0.3
  };

  const floor = audioFloorDb(waveform);
  let audioTxt = 'geluid: standaardfilters';
  if (floor !== null) {
    st.audioGate = Math.round(clamp(floor + 4, -58, -42));
    if (floor > -38) st.audioHighpass = 110;
    audioTxt = `geluid: achtergrond ${Math.round(floor)} dB → gate ${st.audioGate} dB`;
  }

  const noiseLbl = s < 1.6 ? 'weinig' : s < 3.5 ? 'matig' : s < 6 ? 'veel' : 'erg veel';
  const lightLbl = a.luma < 70 ? 'donker' : a.luma > 170 ? 'licht' : 'normaal licht';
  const moveLbl = mf < 0.25 ? 'rustig' : mf < 0.65 ? 'wat beweging' : 'veel beweging';
  const redLbl = a.red > 0.18 ? ', veel rood (denoise begrensd)' : '';
  const sparkLbl = needsSparkle
    ? `lichte sprankeling (+${Math.round((contrast - 1) * 100)}% contrast${saturation > 1 ? ', +' + Math.round((saturation - 1) * 100) + '% kleur' : ''})`
    : 'sprankeling niet nodig';
  const summary = `Beeld: ${noiseLbl} ruis, ${lightLbl}, ${moveLbl}${redLbl} → denoise ${Math.round(st.spatialDenoise * 100)}% / ${Math.round(st.temporalDenoise * 100)}% • scherpte ${Math.round(st.sharpen * 100)}% • ${sparkLbl} • ${audioTxt}`;
  return { state: st, summary, motionFactor: mf };
}

/** Export-bitrate (bits/s) op basis van uitvoer-resolutie en beweging. */
export function exportBitrate(w, h, motionFactor = 0.3) {
  // Gebalanceerde bitrate (~5 Mbps voor 720p, ~7.5 Mbps voor 1080p, ~18-22 Mbps voor 4K) zodat iPad-opslag & RAM niet vollopen
  const bps = w * h * 30 * 0.08 * (1 + 0.20 * motionFactor);
  return Math.round(clamp(bps, 3_500_000, 22_000_000));
}
