/* VroonCut Pro — media-import, thumbnails, golfvormen, titel-/generator-rendering */
(function () {
  'use strict';
  const VC = window.VC = window.VC || {};

  const seekTo = (el, t) => new Promise((res) => {
    let done = false;
    const f = () => { if (done) return; done = true; el.removeEventListener('seeked', f); res(); };
    el.addEventListener('seeked', f);
    setTimeout(f, 1800);
    try { el.currentTime = t; } catch (e) { f(); }
  });

  VC.Media = {
    host: null,

    kindOf(file) {
      const t = file.type || '';
      if (t.startsWith('video/')) return 'video';
      if (t.startsWith('audio/')) return 'audio';
      if (t.startsWith('image/')) return 'image';
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      if (['mp4', 'mov', 'm4v', 'webm', 'mkv'].includes(ext)) return 'video';
      if (['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac', 'caf'].includes(ext)) return 'audio';
      if (['jpg', 'jpeg', 'png', 'heic', 'webp', 'gif'].includes(ext)) return 'image';
      return null;
    },

    async importFile(file, project) {
      const kind = this.kindOf(file);
      if (!kind) throw new Error('Onbekend bestandstype: ' + file.name);
      const asset = {
        kind, name: file.name.replace(/\.[^.]+$/, ''), url: URL.createObjectURL(file), file, size: file.size,
        duration: 0, width: 0, height: 0, thumbs: [], thumbW: 160, thumbH: 90, peaks: null, hasAudio: kind !== 'image',
        markIn: null, markOut: null, ready: false
      };
      project.addAsset(asset);
      try {
        if (kind === 'image') await this._probeImage(asset);
        else await this._probeMedia(asset);
      } catch (e) {
        project.removeAsset(asset.id);
        URL.revokeObjectURL(asset.url);
        throw e;
      }
      asset.ready = true;
      VC.bus.emit('asset', asset);
      return asset;
    },

    _probeImage(asset) {
      return new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => {
          asset.img = img; asset.width = img.naturalWidth; asset.height = img.naturalHeight; asset.duration = 5;
          const th = 90, tw = Math.max(40, Math.round(th * asset.width / asset.height));
          const cv = document.createElement('canvas'); cv.width = tw; cv.height = th;
          cv.getContext('2d').drawImage(img, 0, 0, tw, th);
          asset.thumbW = tw; asset.thumbH = th; asset.thumbs = [cv.toDataURL('image/jpeg', 0.7)]; asset.thumbsReady = true;
          res();
        };
        img.onerror = () => rej(new Error('Afbeelding niet te openen: ' + asset.name));
        img.src = asset.url;
      });
    },

    _probeMedia(asset) {
      return new Promise((res, rej) => {
        const el = document.createElement(asset.kind === 'video' ? 'video' : 'audio');
        el.preload = 'metadata'; el.muted = true; el.playsInline = true;
        if (asset.kind === 'video') el.style.cssText = 'position:absolute;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none';
        (this.host || document.body).appendChild(el);
        let done = false;
        const fail = (msg) => { if (done) return; done = true; clearTimeout(to); el.remove(); rej(new Error(msg)); };
        const to = setTimeout(() => fail('Time-out bij openen van ' + asset.name), 20000);
        el.onerror = () => fail('Dit bestand kan niet worden geopend (codec niet ondersteund?): ' + asset.name);
        const finish = () => {
          if (done) return; done = true; clearTimeout(to);
          asset.duration = el.duration; asset.width = el.videoWidth || 0; asset.height = el.videoHeight || 0;
          el.ontimeupdate = null;
          res();
          if (asset.kind === 'video') this._genThumbs(asset, el); else el.remove();
          this._peaks(asset);
        };
        el.onloadedmetadata = () => {
          if (!isFinite(el.duration)) {
            el.ontimeupdate = () => { if (isFinite(el.duration)) { el.ontimeupdate = null; el.currentTime = 0; finish(); } };
            el.currentTime = 1e7;
            return;
          }
          finish();
        };
        el.src = asset.url;
      });
    },

    async _genThumbs(asset, el) {
      try {
        const n = VC.clamp(Math.ceil(asset.duration / 2), 6, 60);
        const th = 90, tw = Math.max(40, Math.round(th * (asset.width || 16) / (asset.height || 9)));
        asset.thumbW = tw; asset.thumbH = th;
        const cv = document.createElement('canvas'); cv.width = tw; cv.height = th;
        const g = cv.getContext('2d');
        for (let i = 0; i < n; i++) {
          const t = Math.min(asset.duration - 0.05, ((i + 0.5) / n) * asset.duration);
          await seekTo(el, Math.max(0, t));
          try { g.drawImage(el, 0, 0, tw, th); asset.thumbs[i] = cv.toDataURL('image/jpeg', 0.6); } catch (e) { /* skip */ }
          if (i % 4 === 3) VC.bus.emit('asset', asset);
        }
        asset.thumbsReady = true;
      } catch (e) { console.warn('thumbs', e); }
      el.remove();
      VC.bus.emit('asset', asset);
    },

    async _peaks(asset) {
      const limit = VC.isIOS ? 40e6 : 160e6;
      if (!asset.file || asset.size > limit) return;
      try {
        const buf = await asset.file.arrayBuffer();
        const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        const ac = new OAC(1, 1, 44100);
        const audio = await new Promise((res, rej) => { const p = ac.decodeAudioData(buf, res, rej); if (p && p.catch) p.catch(rej); });
        const ch = audio.getChannelData(0);
        const N = Math.min(6000, Math.max(200, Math.ceil(audio.duration * 30)));
        const step = Math.max(1, Math.floor(ch.length / N));
        const p = new Float32Array(N);
        let mx = 1e-4;
        for (let i = 0; i < N; i++) {
          let m = 0;
          const a = i * step, b = Math.min(ch.length, a + step), inc = Math.max(1, step >> 6);
          for (let j = a; j < b; j += inc) { const v = Math.abs(ch[j]); if (v > m) m = v; }
          p[i] = m; if (m > mx) mx = m;
        }
        for (let i = 0; i < N; i++) p[i] = Math.pow(p[i] / mx, 0.7);
        asset.peaks = p;
      } catch (e) { asset.peaks = null; }
      VC.bus.emit('asset', asset);
    }
  };

  /* ---------- titels ---------- */
  const rrect = (g, x, y, w, h, r) => {
    g.beginPath();
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  };

  VC.renderTitle = function (clip, w, h) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    const T = clip.title || {};
    const fs = Math.max(10, (T.size || 8) / 100 * h);
    const cx = w / 2 + (T.posX || 0) / 100 * w;
    const cy = h / 2 - (T.posY || 0) / 100 * h;
    let lines = String(T.text || '').split('\n');
    const font = (wgt, px) => `${wgt} ${px}px -apple-system, "SF Pro Display", "Helvetica Neue", Arial, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const style = T.style || 'basic';
    if (style === 'cinema') {
      g.font = `500 ${fs}px -apple-system, "Helvetica Neue", Arial, sans-serif`;
      const maxW = w * 0.82, wrapped = [];
      lines.forEach((ln) => {
        let cur = '';
        ln.split(/\s+/).forEach((word) => {
          const test = cur ? cur + ' ' + word : word;
          if (g.measureText(test).width > maxW && cur) { wrapped.push(cur); cur = word; } else cur = test;
        });
        wrapped.push(cur);
      });
      lines = wrapped;
    }
    const color = T.color || '#fff';

    if (style === 'lower') {
      const bx = w * 0.06, bh = fs * 2.4, by = cy - bh / 2;
      const bw = Math.min(w * 0.7, Math.max(w * 0.3, g.measureText(lines[0]).width + fs * 6));
      g.fillStyle = 'rgba(15,15,20,0.78)'; rrect(g, bx, by, bw, bh, fs * 0.25); g.fill();
      g.fillStyle = '#f6c944'; g.fillRect(bx, by, fs * 0.22, bh);
      g.textAlign = 'left';
      g.fillStyle = color; g.font = font(700, fs);
      g.fillText(lines[0], bx + fs * 0.7, by + bh * 0.36);
      g.fillStyle = 'rgba(255,255,255,0.78)'; g.font = font(500, fs * 0.62);
      g.fillText(T.text2 || '', bx + fs * 0.7, by + bh * 0.74);
    } else if (style === 'credit') {
      g.textAlign = 'right';
      const x = cx + w * 0.1;
      g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = fs * 0.4;
      g.fillStyle = color; g.font = font(800, fs);
      g.fillText(lines[0], x, cy);
      g.font = font(500, fs * 0.62); g.fillStyle = 'rgba(255,255,255,0.8)';
      g.fillText(T.text2 || '', x, cy + fs * 0.95);
    } else {
      const px = style === 'bold' ? fs : (style === 'cinema' ? fs : fs);
      g.font = font(style === 'bold' || style === 'outline' ? 900 : (style === 'cinema' ? 500 : 700), px);
      const lh = px * 1.15;
      const y0 = cy - ((lines.length - 1) * lh) / 2;
      lines.forEach((ln, i) => {
        const y = y0 + i * lh;
        if (style === 'bold') {
          g.lineJoin = 'round'; g.lineWidth = px * 0.2; g.strokeStyle = '#000'; g.strokeText(ln.toUpperCase(), cx, y);
          g.fillStyle = color; g.fillText(ln.toUpperCase(), cx, y);
        } else if (style === 'outline') {
          g.lineJoin = 'round'; g.lineWidth = px * 0.06; g.strokeStyle = color; g.strokeText(ln.toUpperCase(), cx, y);
        } else if (style === 'neon') {
          const tw = g.measureText(ln).width, padX = px * 0.7, bh = px * 1.5;
          const gr = g.createLinearGradient(cx - tw / 2, 0, cx + tw / 2, 0);
          gr.addColorStop(0, 'rgba(99,102,241,0.95)'); gr.addColorStop(1, 'rgba(236,72,153,0.95)');
          g.fillStyle = gr; rrect(g, cx - tw / 2 - padX, y - bh / 2, tw + padX * 2, bh, bh * 0.4); g.fill();
          g.fillStyle = color; g.fillText(ln, cx, y + px * 0.03);
        } else if (style === 'cinema') {
          const tw = g.measureText(ln).width;
          g.fillStyle = 'rgba(0,0,0,0.62)'; rrect(g, cx - tw / 2 - px * 0.5, y - px * 0.62, tw + px, px * 1.24, px * 0.18); g.fill();
          g.fillStyle = color; g.fillText(ln, cx, y);
        } else {
          g.shadowColor = 'rgba(0,0,0,0.65)'; g.shadowBlur = px * 0.35; g.shadowOffsetY = px * 0.05;
          g.fillStyle = color; g.fillText(ln, cx, y);
          g.shadowBlur = 0; g.shadowOffsetY = 0;
        }
      });
    }
    return cv;
  };

  VC.renderGenerator = function (clip, w, h) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    const G = clip.gen || { type: 'solid', c1: '#000', c2: '#000' };
    if (G.type === 'gradient') {
      const gr = g.createLinearGradient(0, 0, w * 0.6, h);
      gr.addColorStop(0, G.c1); gr.addColorStop(1, G.c2);
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    } else if (G.type === 'bars') {
      const cols = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'];
      cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * w / 7, 0, w / 7 + 1, h * 0.75); });
      g.fillStyle = '#111'; g.fillRect(0, h * 0.75, w, h * 0.25);
    } else { g.fillStyle = G.c1; g.fillRect(0, 0, w, h); }
    return cv;
  };

  VC.renderWatermark = function (w, h) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    const fs = h * 0.032;
    g.textAlign = 'right'; g.textBaseline = 'alphabetic';
    g.font = `700 ${fs}px -apple-system, "Helvetica Neue", Arial, sans-serif`;
    g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = fs * 0.4;
    g.fillStyle = 'rgba(255,255,255,0.82)';
    g.fillText('@Vroonphoto', w - h * 0.03, h - h * 0.035);
    return cv;
  };
})();
