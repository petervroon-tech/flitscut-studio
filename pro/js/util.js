(function () {
  'use strict';
  const VC = window.VC = window.VC || {};

  VC.isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  VC.isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

  VC.$ = (s, r) => (r || document).querySelector(s);
  VC.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  VC.el = function (tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
        else if (k === 'text') e.textContent = v;
        else if (k === 'html') e.innerHTML = v;
        else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
        else if (v === true) e.setAttribute(k, '');
        else e.setAttribute(k, v);
      }
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return e;
  };

  VC.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  VC.lerp = (a, b, t) => a + (b - a) * t;
  VC.ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  VC.dbToLin = (db) => (db <= -96 ? 0 : Math.pow(10, db / 20));
  VC.deepClone = (o) => JSON.parse(JSON.stringify(o));

  VC.getPath = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  VC.setPath = (o, path, val) => {
    const ks = path.split('.');
    const last = ks.pop();
    const t = ks.reduce((a, k) => a[k], o);
    t[last] = val;
  };

  VC.fmtTC = (sec, fps) => {
    fps = Math.round(fps) || 30;
    const total = Math.max(0, Math.floor(sec * fps + 1e-4));
    const ff = total % fps;
    const s = Math.floor(total / fps);
    const p = (n) => String(n).padStart(2, '0');
    return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}:${p(ff)}`;
  };
  VC.fmtDur = (sec) => {
    sec = Math.max(0, sec);
    const m = Math.floor(sec / 60);
    const s = sec - m * 60;
    return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
  };

  VC.bus = (function () {
    const m = {};
    return {
      on(e, f) { (m[e] = m[e] || []).push(f); return f; },
      off(e, f) { if (m[e]) m[e] = m[e].filter((x) => x !== f); },
      emit(e, d) {
        (m[e] || []).slice().forEach((f) => {
          try { f(d); } catch (err) { console.error('[bus ' + e + ']', err); }
        });
      }
    };
  })();

  VC.toast = (msg, ms) => {
    const root = document.getElementById('toast');
    if (!root) return;
    const t = VC.el('div', { class: 'toast-item', text: msg });
    root.appendChild(t);
    setTimeout(() => t.classList.add('out'), ms || 2400);
    setTimeout(() => t.remove(), (ms || 2400) + 400);
  };

  VC.download = (blob, name) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 8000);
  };

  const _mimeOf = (n) => n.endsWith('.png') ? 'image/png' : (n.endsWith('.jpg') || n.endsWith('.jpeg')) ? 'image/jpeg' : (n.endsWith('.tif') || n.endsWith('.tiff')) ? 'image/tiff' : n.endsWith('.webm') ? 'video/webm' : 'video/mp4';

  VC.canvasToTiffBlob = (srcCanvas) => {
    const w = srcCanvas.width, h = srcCanvas.height;
    const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h;
    const g = tmp.getContext('2d');
    g.drawImage(srcCanvas, 0, 0);
    const rgba = g.getImageData(0, 0, w, h).data;
    const nTags = 9, ifdOff = 8, bpsOff = ifdOff + 2 + nTags * 12 + 4, pixOff = bpsOff + 6;
    const imgBytes = w * h * 3;
    const buf = new ArrayBuffer(pixOff + imgBytes);
    const dv = new DataView(buf), u8 = new Uint8Array(buf);
    dv.setUint16(0, 0x4949, true); dv.setUint16(2, 42, true); dv.setUint32(4, ifdOff, true);
    dv.setUint16(ifdOff, nTags, true);
    let p = ifdOff + 2;
    const tag = (id, tp, cnt, val) => { dv.setUint16(p, id, true); dv.setUint16(p + 2, tp, true); dv.setUint32(p + 4, cnt, true); dv.setUint32(p + 8, val, true); p += 12; };
    tag(256, 4, 1, w); tag(257, 4, 1, h); tag(258, 3, 3, bpsOff); tag(259, 3, 1, 1);
    tag(262, 3, 1, 2); tag(273, 4, 1, pixOff); tag(277, 3, 1, 3); tag(278, 4, 1, h); tag(279, 4, 1, imgBytes);
    dv.setUint32(p, 0, true);
    dv.setUint16(bpsOff, 8, true); dv.setUint16(bpsOff + 2, 8, true); dv.setUint16(bpsOff + 4, 8, true);
    for (let s = 0, d = pixOff; s < rgba.length; s += 4, d += 3) { u8[d] = rgba[s]; u8[d + 1] = rgba[s + 1]; u8[d + 2] = rgba[s + 2]; }
    return new Blob([buf], { type: 'image/tiff' });
  };

  VC.saveWithPicker = async (blob, name) => {
    const ext = name.endsWith('.png') ? '.png' : (name.endsWith('.jpg') || name.endsWith('.jpeg')) ? '.jpg' : (name.endsWith('.tif') || name.endsWith('.tiff')) ? '.tif' : name.endsWith('.webm') ? '.webm' : '.mp4';
    const mime = _mimeOf(name);
    const handle = await window.showSaveFilePicker({
      suggestedName: name,
      types: [{ description: mime.startsWith('image/') ? 'Afbeelding' : 'Videobestand', accept: { [mime]: [ext] } }]
    });
    const w = await handle.createWritable();
    await w.write(blob);
    await w.close();
  };

  VC.shareFileObj = (blob, name) => {
    try {
      const cleanMime = _mimeOf(name);
      const f = new File([blob], name, { type: cleanMime });
      const isApple = /iPad|iPhone|iPod|Macintosh/i.test(navigator.userAgent) && (navigator.maxTouchPoints > 1 || /iPad|iPhone|iPod/i.test(navigator.userAgent));
      return typeof navigator.share === 'function' && (isApple || !navigator.canShare || navigator.canShare({ files: [f] })) ? f : null;
    } catch (e) { return null; }
  };

  VC.wait = (ms) => new Promise((r) => setTimeout(r, ms));
})();
