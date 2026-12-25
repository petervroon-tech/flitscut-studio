/* Zelftest (alleen met ?selftest=img|video) */
(async function () {
  const log = (...a) => console.log('ST', ...a);
  const mode = (location.search.match(/selftest=(\w+)/) || [])[1] || 'img';
  const P = VC.project, E = VC.engine, C = VC.cmd;
  let fails = 0;
  const ok = (c, m) => { if (!c) { fails++; log('FAIL', m); } else log('ok  ', m); };

  async function pngFile(color, label, w, h, name) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, color); gr.addColorStop(1, '#101018');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.9)'; g.font = `bold ${h * 0.25}px sans-serif`; g.textAlign = 'center'; g.fillText(label, w / 2, h * 0.6);
    g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(20, 20, w - 40, h - 40);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    return new File([blob], name, { type: 'image/png' });
  }

  async function makeVideo(color, label, secs) {
    const cv = document.createElement('canvas'); cv.width = 640; cv.height = 360; const g = cv.getContext('2d');
    const stream = cv.captureStream(30);
    const ac = new AudioContext(); const dest = ac.createMediaStreamDestination(); const osc = ac.createOscillator();
    osc.frequency.value = label === 'A' ? 330 : 550; const gn = ac.createGain(); gn.gain.value = 0.2; osc.connect(gn); gn.connect(dest); osc.start();
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8,opus' }); const ch = [];
    rec.ondataavailable = (e) => e.data.size && ch.push(e.data);
    const done = new Promise((r) => { rec.onstop = r; }); rec.start(100);
    const t0 = performance.now();
    await new Promise((res) => { (function f() { const t = (performance.now() - t0) / 1000; g.fillStyle = color; g.fillRect(0, 0, 640, 360); g.fillStyle = '#fff'; g.font = 'bold 140px sans-serif'; g.fillText(label, 40, 210); g.fillRect(40 + t * 180, 290, 60, 40); if (t < secs) setTimeout(f, 16); else res(); })(); });
    rec.stop(); await done; osc.stop(); ac.close();
    return new File([new Blob(ch, { type: 'video/webm' })], label + '.webm', { type: 'video/webm' });
  }

  try {
    if (mode === 'img') {
      const files = [await pngFile('#c0392b', 'EEN', 1280, 720, 'Foto Een.png'), await pngFile('#2980b9', 'TWEE', 1280, 720, 'Foto Twee.png'), await pngFile('#27ae60', 'DRIE', 1080, 1080, 'Foto Drie.png')];
      await C.importFiles(files);
      const ids = Object.keys(P.assets);
      ok(ids.length === 3, 'drie assets geimporteerd');
      ids.forEach((id) => { C.selectAsset(id); C.append(); });
      ok(P.storyline.length === 3, 'drie clips op storyline');
      const c2 = P.clip(P.storyline[1]); C.setTransitionOn(c2.id, 'dissolve');
      ok(!!P.clip(P.storyline[1]).transIn, 'overgang gezet');
      E.seek(2.0);
      C.addTitle(VC.TITLE_PRESETS[1]);
      C.addTitle(VC.TITLE_PRESETS[2], 7);
      C.addTitle(VC.TITLE_PRESETS[6], 3, 0);
      ok(P.clips.filter((c) => c.kind === 'title').length === 3, 'drie titels');
      C.selectAsset(ids[2]); E.seek(1); C.connect();
      ok(P.clips.some((c) => c.lane >= 1 && c.kind === 'image'), 'verbonden foto op lane>=1');
      // effect + look op clip 2
      VC.setSel([P.storyline[1]]); C.applyLook(0); C.applyEffect('vignette');
      ok(P.clip(P.storyline[1]).effects.length >= 1, 'look+effect toegepast');
      // splitsen
      E.seek(P.clip(P.storyline[0]).duration / 2); VC.setSel([P.storyline[0]]); C.split();
      ok(P.storyline.length === 4, 'split -> 4 clips');
      C.setSpeed(2);
      C.undo(); C.redo();
      VC.setSel([P.storyline[1]]);
      E.seek(P.clip(P.storyline[2]).start + 0.2);
      VC.Timeline.zoomFit();
      await VC.wait(600); E.dirty = true; await VC.wait(300);
      // layers check op overgangsmoment
      const c3 = P.clip(P.storyline[2]); const ti = P.transitionInfo(c3);
      const L = E.layersAt(c3.start);
      log('layers@c3.start', L.length, 'transitie', ti ? ti.type : '-');
      VC.Inspector.render();
      const show = (location.search.match(/show=(\w+)/) || [])[1];
      if (show === 'effects' || show === 'titles' || show === 'trans' || show === 'gens') VC.Panels.setTab(show);
      if (show === 'color' || show === 'audio') { VC.state.inspTab = show; VC.Inspector.render(); }
      if (show === 'title') { VC.setSel([P.clips.find((c) => c.kind === 'title').id]); VC.state.inspTab = 'title'; VC.Inspector.render(); }
      if (show === 'trsel') { VC.state.sel = new Set(); VC.state.selTrans = P.storyline[1]; VC.bus.emit('selection'); }
      if (show === 'share') C.share();
      if (show === 'help') C.help();
      if (show === 'menu') { VC.Menu.open(4, VC.$$('.menu-item')[4]); }
      if (show !== 'drawer' && show !== 'drawer2') VC.Panels.closeDrawers();
      if (show === 'drawer') { document.body.classList.add('open-browser'); }
      if (show === 'drawer2') { document.body.classList.add('open-insp'); }
      if (show === 'vertical') { P.width = 1080; P.height = 1920; P.changed(); E.applySize(); VC.Viewer.fit(); }
      await VC.wait(400); E.dirty = true;
      log(fails ? 'FAILED ' + fails : 'ALL PASSED');
    } else if (mode === 'interact') {
      // --- UI-interactietest met gesimuleerde pointer-/toetsenbordevents ---
      const files = [await pngFile('#c0392b', 'EEN', 1280, 720, 'Een.png'), await pngFile('#2980b9', 'TWEE', 1280, 720, 'Twee.png'), await pngFile('#27ae60', 'DRIE', 1280, 720, 'Drie.png')];
      await C.importFiles(files);
      const ids = Object.keys(P.assets);
      ids.forEach((id) => { C.selectAsset(id); C.append(); });
      VC.Timeline._render();
      const S = VC.state, T = VC.Timeline;
      const pe = (type, x, y, extra) => new PointerEvent(type, Object.assign({ bubbles: true, cancelable: true, clientX: x, clientY: y, pointerType: 'mouse', button: 0, isPrimary: true }, extra || {}));
      const clipEl = (id) => document.querySelector(`.clip[data-id="${id}"]`);
      const rect = (e) => e.getBoundingClientRect();
      const drag = async (target, x0, y0, x1, y1, steps) => {
        target.dispatchEvent(pe('pointerdown', x0, y0));
        for (let i = 1; i <= (steps || 6); i++) { window.dispatchEvent(pe('pointermove', x0 + (x1 - x0) * i / (steps || 6), y0 + (y1 - y0) * i / (steps || 6))); await VC.wait(20); }
        window.dispatchEvent(pe('pointerup', x1, y1)); await VC.wait(80); T._render();
      };
      const key = (k, o) => window.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {})));

      // 1) trim: rechterrand van clip 1 met -1s naar links
      const c1 = P.clip(P.storyline[0]); const d1 = c1.duration;
      let r = rect(clipEl(c1.id).querySelector('.edge.r'));
      await drag(clipEl(c1.id).querySelector('.edge.r'), r.left + 3, r.top + 20, r.left + 3 - S.pps * 1, r.top + 20);
      ok(Math.abs(c1.duration - (d1 - 1)) < 0.35, `trim rechts: ${d1} -> ${c1.duration.toFixed(2)}`);
      ok(Math.abs(P.clip(P.storyline[1]).start - c1.duration) < 1e-6, 'ripple: clip 2 sluit aan');

      // 2) herordenen: sleep clip 1 over clip 3
      const before = P.storyline.slice();
      const e1 = clipEl(before[0]); r = rect(e1);
      const e3 = clipEl(before[2]); const r3 = rect(e3);
      await drag(e1, r.left + r.width / 2, r.top + 40, r3.left + r3.width * 0.8, r.top + 40, 10);
      ok(P.storyline[2] === before[0] && P.storyline[0] === before[1], 'herordenen: clip 1 staat nu laatst');

      // 3) mes: toets B + klik op clip
      key('b'); ok(S.tool === 'blade', 'B = mes-gereedschap');
      const mid = P.clip(P.storyline[0]); const em = clipEl(mid.id); r = rect(em);
      em.dispatchEvent(pe('pointerdown', r.left + r.width / 2, r.top + 30)); await VC.wait(60);
      ok(P.storyline.length === 4, 'mes splitst clip (4 clips)');
      key('a'); ok(S.tool === 'select', 'A = selecteer'); T._render();

      // 4) klik selecteert; Delete = ripple delete
      const sel = P.clip(P.storyline[1]); const es = clipEl(sel.id); r = rect(es);
      const dur0 = P.duration();
      es.dispatchEvent(pe('pointerdown', r.left + 20, r.top + 30)); window.dispatchEvent(pe('pointerup', r.left + 20, r.top + 30)); await VC.wait(50);
      ok(S.sel.has(sel.id), 'klik selecteert clip');
      key('Delete'); await VC.wait(50);
      ok(Math.abs(P.duration() - (dur0 - sel.duration)) < 1e-6 && P.storyline.length === 3, 'Delete = ripple delete');
      key('z', { metaKey: true }); await VC.wait(50);
      ok(P.storyline.length === 4, 'Cmd-Z herstelt');

      // 5) drag&drop: Titel uit browser op lane V1, asset op tijdlijn
      VC.Panels.setTab('titles'); await VC.wait(80);
      const item = document.querySelector('.fx-item');
      const itemR = rect(item); T._render();
      const laneV = T.top[1] + 10; const cr = T.content.getBoundingClientRect(); const scr = T.scroll.getBoundingClientRect();
      const nBefore = P.clips.length;
      item.dispatchEvent(pe('pointerdown', itemR.left + 20, itemR.top + 20));
      for (let i = 1; i <= 8; i++) { window.dispatchEvent(pe('pointermove', itemR.left + 20 + i * 30, itemR.top + 20 + i * 15)); await VC.wait(10); }
      window.dispatchEvent(pe('pointermove', cr.left + 200, cr.top + laneV));
      window.dispatchEvent(pe('pointerup', cr.left + 200, cr.top + laneV)); await VC.wait(100);
      ok(P.clips.length === nBefore + 1 && P.clips[P.clips.length - 1].kind === 'title', 'titel gesleept naar tijdlijn');

      VC.Panels.setTab('trans'); await VC.wait(80);
      const trItem = document.querySelectorAll('.fx-item')[3]; const trR = rect(trItem); T._render();
      const edit = P.clip(P.storyline[1]);
      trItem.dispatchEvent(pe('pointerdown', trR.left + 20, trR.top + 20));
      for (let i = 1; i <= 8; i++) { window.dispatchEvent(pe('pointermove', trR.left + 20 + i * 20, trR.top + 20 + i * 20)); await VC.wait(10); }
      const px = cr.left + edit.start * S.pps, py = cr.top + T.top[0] + 20;
      window.dispatchEvent(pe('pointermove', px, py)); window.dispatchEvent(pe('pointerup', px, py)); await VC.wait(100);
      ok(P.clip(P.storyline[1]).transIn && P.clip(P.storyline[1]).transIn.type === 'slide', 'overgang (slide) gesleept op montagepunt');

      // 6) bereik: toets R, sleep, Delete
      key('r'); const ra = cr.left + 1 * S.pps, rb = cr.left + 2 * S.pps;
      const len0 = P.duration();
      document.querySelector('.lane[data-lane="0"]').dispatchEvent(pe('pointerdown', ra, cr.top + T.top[0] + 30));
      window.dispatchEvent(pe('pointermove', (ra + rb) / 2, cr.top + T.top[0] + 30)); window.dispatchEvent(pe('pointermove', rb, cr.top + T.top[0] + 30)); window.dispatchEvent(pe('pointerup', rb, cr.top + T.top[0] + 30)); await VC.wait(60);
      ok(S.range && Math.abs(Math.abs(S.range.b - S.range.a) - 1) < 0.4, 'bereik opgespannen ~1s');
      key('a'); key('Delete'); await VC.wait(60);
      ok(P.duration() < len0 - 0.5, `bereik gewist (ripple): ${len0.toFixed(1)} -> ${P.duration().toFixed(1)}`);

      // 7) toetsen: spatie/afspelen op fotoproject, marker, zoom
      key(' '); await VC.wait(500); ok(E.playing, 'spatie speelt af'); const tpl = E.time; await VC.wait(500); log('tijd loopt (virtuele klok in test):', (E.time - tpl).toFixed(2)); key(' '); ok(!E.playing, 'spatie pauzeert');
      key('m'); ok(P.markers.length === 1, 'M = marker');
      const pps0 = S.pps; key('=', { metaKey: true }); ok(S.pps > pps0, 'Cmd-+ zoomt in');
      key('ArrowRight'); key('ArrowDown');
      ok(true, 'pijltjes zonder fout');
      VC.Timeline._render(); await VC.wait(300);
      log(fails ? 'FAILED ' + fails : 'ALL PASSED');
    } else if (mode === 'tools') {
      const drawFile = async (name, w, h, fn) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; fn(cv.getContext('2d'), w, h); const b = await new Promise((r) => cv.toBlob(r, 'image/png')); return new File([b], name, { type: 'image/png' }); };
      const px = (x, y) => { const gl = E.gl.gl, b = new Uint8Array(4); gl.readPixels(Math.round(x), Math.round(y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); return Array.from(b.slice(0, 3)); };
      const near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= (tol || 40));
      const render = async (t) => { E.seek(t); await VC.wait(350); E._render(E.time); };

      // --- 1. keyframes (model) ---
      const A = P.addAsset({ kind: 'video', name: 'fake', duration: 10, width: 1280, height: 720, url: 'x', thumbs: [], hasAudio: true });
      const k1 = P.appendClip(VC.clipFromAsset(A)); k1.duration = 4;
      P.setProps([k1.id], (c) => { VC.setKeyAt(c, 'opacity', 0, 100); VC.setKeyAt(c, 'opacity', 2, 0); });
      ok(Math.abs(VC.evalKey(k1, 'opacity', 1) - 50) < 0.5, 'keyframe-interpolatie midden = 50');
      ok(Math.abs(E.layersAt(1)[0].alpha - 0.5) < 0.02, 'engine gebruikt keyframes (alpha 0.5)');
      P.split(1, [k1.id]);
      const kR = P.clip(P.storyline[1]);
      ok(kR.keys.opacity && Math.abs(kR.keys.opacity[0].v - 50) < 0.5 && kR.keys.opacity[0].t === 0, 'split verdeelt keyframes (rechts start op 50)');
      P.undo();
      // --- 2. freeze frame ---
      const total0 = P.duration();
      const f = P.freezeAt(k1.id, 2, 3);
      ok(f && f.freeze && P.storyline.length === 3, 'freeze: 3 clips');
      ok(Math.abs(P.duration() - (total0 + 3)) < 1e-6, 'freeze: duur +3s');
      ok(Math.abs(f.srcIn - 2) < 1e-6, 'freeze: srcIn = beeld op afspeelkop');
      P.undo();
      // --- 3. slip ---
      const K = () => P.clip(k1.id);
      K().srcIn = 2; const ap = P._slip(k1.id, 1.5); ok(Math.abs(K().srcIn - 3.5) < 1e-6 && Math.abs(ap - 1.5) < 1e-6, 'slip +1.5s');
      P._slip(k1.id, 100); ok(K().srcIn <= 10 - K().duration + 1e-6, 'slip begrensd door bron (' + K().srcIn + ')');
      K().srcIn = 0;
      // --- 4. stiltes + beats ---
      const pk = new Float32Array(300);
      for (let i = 0; i < 300; i++) { const t = i / 30; pk[i] = (t < 2 || t > 5) ? 0.8 : 0.02; }
      A.peaks = pk;
      K().duration = 10; P.changed();
      const rg = VC.silenceRanges(K(), A, -32, 0.5, 0.1);
      log('stilte-bereiken', JSON.stringify(rg.map((r) => r.map((x) => +x.toFixed(2)))));
      ok(rg.length === 1 && Math.abs(rg[0][0] - 2.1) < 0.2 && Math.abs(rg[0][1] - 4.9) < 0.2, 'stilte 2-5s gevonden');
      const before = P.duration(); const n = P.removeRanges(k1.id, rg);
      ok(n === 1 && Math.abs(P.duration() - (before - (rg[0][1] - rg[0][0]))) < 1e-6, 'stilte verwijderd + ripple (' + P.duration().toFixed(2) + ')');
      P.undo();
      const pk2 = new Float32Array(300); for (let i = 0; i < 300; i++) pk2[i] = (i % 15 === 0) ? 0.9 : 0.05;
      A.peaks = pk2; const bt = VC.beatTimes(K(), A);
      ok(bt.length >= 15 && bt.length <= 22, 'beats gedetecteerd: ' + bt.length);
      P.reset(true);
      // --- 5. chroma key, flip, anim, autoColor, duplicate (met echte beelden) ---
      const green = await drawFile('green.png', 1280, 720, (g, w, h) => { g.fillStyle = '#00ff00'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff0000'; g.fillRect(w * 0.3, h * 0.3, w * 0.4, h * 0.4); });
      const split = await drawFile('split.png', 1280, 720, (g, w, h) => { g.fillStyle = '#ff0000'; g.fillRect(0, 0, w / 2, h); g.fillStyle = '#0000ff'; g.fillRect(w / 2, 0, w / 2, h); });
      const dark = await drawFile('dark.png', 640, 360, (g, w, h) => { g.fillStyle = '#1c2030'; g.fillRect(0, 0, w, h); g.fillStyle = '#303848'; g.fillRect(w * 0.2, h * 0.2, w * 0.3, h * 0.3); });
      await C.importFiles([green, split, dark]);
      const ids = Object.keys(P.assets).filter((i) => P.assets[i].kind === 'image');
      const idOf = (nm) => ids.find((i) => P.assets[i].name === nm);
      C.addGenerator({ name: 'Blauw', type: 'solid', c1: '#0000ff', c2: '#0000ff' });
      const gen = P.clips[0]; gen.duration = 4; P.changed();
      C.selectAsset(idOf('green')); C.connect();
      const gc = P.clips.find((c) => c.kind === 'image'); gc.start = 0; P.changed();
      VC.setSel([gc.id]); C.applyEffect('chroma');
      ok(gc.effects.some((e) => e.type === 'chroma'), 'chroma-effect toegevoegd');
      await render(1);
      const W = E.canvas.width, H = E.canvas.height;
      const pc = px(W * 0.5, H * 0.5), pg = px(W * 0.1, H * 0.9);
      log('chroma pixels midden/hoek', JSON.stringify(pc), JSON.stringify(pg));
      ok(near(pc, [255, 0, 0], 60), 'chroma: rood vierkant blijft zichtbaar');
      ok(near(pg, [0, 0, 255], 60), 'chroma: groene achtergrond is wegmgesleuteld (blauw eronder)');
      // flip
      P.setProps([gc.id], (c) => { c.effects = []; });
      const sp = P.clip(gc.id); sp.assetId = idOf('split'); sp.name = 'split'; P.changed();
      await render(1);
      const l0 = px(W * 0.25, H * 0.5); ok(near(l0, [255, 0, 0], 40), 'zonder spiegel: links rood');
      P.setProps([gc.id], (c) => { c.flipH = true; });
      await render(1);
      const l1 = px(W * 0.25, H * 0.5); log('flip pixels voor/na', JSON.stringify(l0), JSON.stringify(l1), 'flipH=', P.clip(gc.id).flipH, 'layerFlip=', JSON.stringify(E.layersAt(1).map((l) => l.clip ? l.flipX : null))); ok(near(l1, [0, 0, 255], 40), 'horizontaal gespiegeld: links blauw');
      // titel-animatie
      C.addTitle(VC.TITLE_PRESETS[1], 0, 2);
      const tt = P.clips.find((c) => c.kind === 'title');
      const La = E.layersAt(tt.start + 0.05).find((l) => l.clip && l.clip.id === tt.id);
      const Lb = E.layersAt(tt.start + 1.5).find((l) => l.clip && l.clip.id === tt.id);
      ok(La && Lb && La.scaleMul < Lb.scaleMul, 'titel-animatie pop: begint kleiner (' + (La && La.scaleMul.toFixed(2)) + ' < ' + (Lb && Lb.scaleMul.toFixed(2)) + ')');
      // auto kleurbalans
      P.setProps([gc.id], (c) => { c.flipH = false; c.assetId = idOf('dark'); c.name = 'dark'; });
      VC.setSel([gc.id]); C.autoColor();
      log('auto kleur', JSON.stringify(P.clip(gc.id).color.exp), P.clip(gc.id).color.contrast);
      ok(P.clip(gc.id).color.exp[0] > 10, 'automatische kleurbalans verhoogt belichting op donker beeld');
      // dupliceren
      const n0 = P.clips.length; VC.setSel([gc.id]); C.duplicate(); ok(P.clips.length === n0 + 1, 'dupliceren voegt clip toe');
      // inspector keyframe-knoppen
      VC.setSel([gc.id]); VC.state.inspTab = 'video'; VC.Inspector.render();
      ok(document.querySelectorAll('#inspectorBody .kf').length >= 5, 'inspector heeft keyframe-knoppen (' + document.querySelectorAll('#inspectorBody .kf').length + ')');
      document.querySelector('#inspectorBody .kf').click();
      ok(P.clip(gc.id).keys && Object.keys(P.clip(gc.id).keys).length === 1, 'klik op ◇ plaatst keyframe');
      VC.Timeline._render();
      ok(document.querySelectorAll('.kfdot').length >= 1, 'keyframe-stip op de tijdlijn');
      log(fails ? 'FAILED ' + fails : 'ALL PASSED');
    } else if (mode === 'tools2') {
      // --- reverse (model) ---
      const A = P.addAsset({ kind: 'video', name: 'fake', duration: 10, width: 1280, height: 720, url: 'x', thumbs: [], hasAudio: true });
      const r1 = P.appendClip(VC.clipFromAsset(A)); r1.duration = 4; r1.srcIn = 1;
      ok(r1.reverse === false && r1.stabilized === false && r1.eq.length === 3, 'nieuwe clip-defaults (reverse/stabilized/eq)');
      P.setProps([r1.id], (c) => { c.reverse = true; });
      const as = P.assets[A.id || A];
      const aid = r1.assetId, aa = P.assets[aid];
      ok(Math.abs(VC.srcTime(P.clip(r1.id), 0, aa) - 5) < 1e-6, 'reverse: begin clip = einde bron (5)');
      ok(Math.abs(VC.srcTime(P.clip(r1.id), 4, aa) - 1) < 1e-6, 'reverse: einde clip = begin bron (1)');
      ok(Math.abs(VC.srcTime(P.clip(r1.id), 1, aa) - 4) < 1e-6, 'reverse: t=1 -> bron 4');
      P.split(1, [r1.id]);
      const L = P.clip(P.storyline[0]), R = P.clip(P.storyline[1]);
      log('split reverse', 'L', L.srcIn, L.duration, 'R', R.srcIn, R.duration);
      ok(Math.abs(VC.srcTime(L, 0, aa) - 5) < 1e-6 && Math.abs(VC.srcTime(L, 1, aa) - 4) < 1e-6, 'reverse split: links loopt 5 -> 4');
      ok(Math.abs(VC.srcTime(R, 1, aa) - 4) < 1e-6 && Math.abs(VC.srcTime(R, 4, aa) - 1) < 1e-6, 'reverse split: rechts loopt 4 -> 1 (naadloos)');
      P.undo(); P.undo();
      // --- SRT ---
      const srt = '1\r\n00:00:01,000 --> 00:00:03,500\r\nHallo wereld\r\n\r\n2\r\n00:00:04,000 --> 00:00:06,000\r\nRegel een\r\nRegel twee\r\n';
      const items = VC.parseSRT(srt);
      ok(items.length === 2 && Math.abs(items[0].end - 3.5) < 1e-6 && items[1].text === 'Regel een\nRegel twee', 'parseSRT');
      const cl = P.addCaptions(items);
      const back = VC.parseSRT(VC.toSRT(cl));
      ok(back.length === 2 && Math.abs(back[1].start - 4) < 1e-6 && back[1].text === items[1].text, 'toSRT roundtrip');
      ok(cl.length === 2 && cl.every((c) => c.kind === 'title' && c.titleStyle === 'cinema' || c.style === 'cinema' || (c.title && c.title.style === 'cinema')), 'addCaptions maakt ondertitel-clips');
      log('caption clip sample', JSON.stringify(cl[0]).slice(0, 300));
      ok(cl.length === 2 && cl[0].start === 1 && Math.abs(cl[0].duration - 2.5) < 1e-6, 'ondertitel op juiste tijd/duur');
      // --- estimateShift ---
      let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      const W = 160, H = 90; const big = new Float32Array((W + 40) * (H + 40));
      for (let y = 0; y < H + 40; y++) for (let x = 0; x < W + 40; x++) big[y * (W + 40) + x] = 128 + 60 * Math.sin(x * 0.3 + Math.sin(y * 0.11) * 2) * Math.cos(y * 0.23) + rnd() * 20;
      const crop = (ox, oy) => { const o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o[y * W + x] = big[(y + oy) * (W + 40) + x + ox]; return o; };
      const s0 = crop(20, 20), s1 = crop(17, 23); // inhoud verschuift +3 in x, -3 in y
      const sh = VC.estimateShift(s0, s1, W, H, 8);
      log('estimateShift', sh[0].toFixed(2), sh[1].toFixed(2));
      ok(Math.abs(sh[0] - 3) < 0.6 && Math.abs(sh[1] + 3) < 0.6, 'estimateShift vindt bekende verschuiving');
      const sm = VC.smoothPath([[0, 0], [10, 0], [0, 0], [10, 0], [0, 0], [10, 0], [0, 0]], 2);
      ok(sm.length === 7 && Math.abs(sm[3][0] - 5) < 3, 'smoothPath dempt trilling');
      // --- video: stabilisatie, EQ, afspelen ---
      P.assets = {}; P.clips = []; P.storyline = [];
      const mkJit = async (secs) => {
        const cv = document.createElement('canvas'); cv.width = 640; cv.height = 360; const g = cv.getContext('2d');
        const stream = cv.captureStream(30); const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' }); const ch = [];
        rec.ondataavailable = (e) => e.data.size && ch.push(e.data); const done = new Promise((r) => { rec.onstop = r; }); rec.start(100);
        let s2 = 777; const rn = () => { s2 = (s2 * 1664525 + 1013904223) >>> 0; return s2 / 4294967296; };
        const dots = []; for (let i = 0; i < 260; i++) dots.push([rn() * 900 - 130, rn() * 600 - 120, 6 + rn() * 26, Math.floor(rn() * 360)]);
        const jit = (t) => [Math.round(14 * Math.sin(t * 6.3) + 6 * Math.sin(t * 15)), Math.round(10 * Math.cos(t * 5.1))];
        const t0 = performance.now(); const trace = [];
        await new Promise((res) => { (function f() { const t = (performance.now() - t0) / 1000; const j = jit(t); g.fillStyle = '#222'; g.fillRect(0, 0, 640, 360);
          dots.forEach((d) => { g.fillStyle = 'hsl(' + d[3] + ',70%,55%)'; g.fillRect(d[0] + j[0], d[1] + j[1], d[2], d[2]); }); trace.push([t, j[0], j[1]]);
          if (t < secs) setTimeout(f, 16); else res(); })(); });
        rec.stop(); await done;
        return { file: new File([new Blob(ch, { type: 'video/webm' })], 'jit.webm', { type: 'video/webm' }), trace };
      };
      const jv = await mkJit(3.0);
      await C.importFiles([jv.file]); await VC.wait(500);
      const id0 = Object.keys(P.assets)[0]; C.selectAsset(id0); C.append(); await VC.wait(1200);
      const clipId = P.storyline[0]; const ca = P.clip(clipId);
      log('clip duur', ca.duration.toFixed(2));
      ok(ca.duration > 1.5, 'trillende testvideo geladen');
      const res = await VC.Stabilizer.run(clipId, { smooth: 0.8, onProgress: () => {} });
      ok(res && res.D.length > 10, 'Stabilizer.run levert pad');
      const cs = P.clip(clipId);
      ok(cs.stabilized === true && cs.keys.posX && cs.keys.posX.length === res.D.length, 'stabilizer schreef keyframes + zoom');
      log('scale na stab', cs.scale);
      // correlatie met echte trilling (video-tijd ~ opname-tijd)
      const tr = jv.trace; const at = (t) => { let b = tr[0]; for (const q of tr) if (Math.abs(q[0] - t) < Math.abs(b[0] - t)) b = q; return b; };
      const xs = [], ds = [];
      res.times.forEach((t, i) => { const q = at(t); xs.push(q[1]); ds.push(res.D[i][0]); });
      const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
      const mx = mean(xs), md = mean(ds); let nu = 0, dx2 = 0, dd2 = 0;
      xs.forEach((v, i) => { nu += (v - mx) * (ds[i] - md); dx2 += (v - mx) ** 2; dd2 += (ds[i] - md) ** 2; });
      const corr = nu / Math.sqrt(dx2 * dd2 + 1e-9);
      log('correlatie trilling x', corr.toFixed(3));
      ok(Math.abs(corr) > 0.7, 'gemeten pad correleert met echte trilling');
      const sdev = (a) => Math.sqrt(mean(a.map((v) => (v - mean(a)) ** 2)));
      const resid = res.D.map((d, i) => d[0] - res.S[i][0]);
      log('std ruw', sdev(ds).toFixed(2), 'std rest', sdev(res.S.map((s) => s[0])).toFixed(2));
      ok(sdev(res.S.map((s) => s[0])) < sdev(ds) * 0.7, 'gladde baan is rustiger dan ruwe baan');
      C.unstabilize && C.unstabilize();
      // EQ + audio-keten
      P.setProps([clipId], (c) => { c.eq = [6, -3, 4]; });
      E.unlock(); E.seek(0.2); E.play(); await VC.wait(1200);
      const sl = E.slots.find((s) => s.clipId === clipId && s.chain);
      ok(!!sl, 'audio-keten aanwezig voor clip');
      if (sl) {
        log('eq gains', sl.chain.eqLow.gain.value.toFixed(2), sl.chain.eqMid.gain.value.toFixed(2), sl.chain.eqHigh.gain.value.toFixed(2));
        ok(Math.abs(sl.chain.eqLow.gain.value - 6) < 0.5 && Math.abs(sl.chain.eqMid.gain.value + 3) < 0.5 && Math.abs(sl.chain.eqHigh.gain.value - 4) < 0.5, 'EQ-waardes bereiken audio-keten');
      }
      E.pause();
      // omgekeerd: beeld klopt (geen crash, laag aanwezig)
      P.setProps([clipId], (c) => { c.reverse = true; });
      E.seek(0.5); await VC.wait(900); E._render(E.time);
      ok(E.layersAt(0.5).length >= 1, 'omgekeerde clip geeft beeldlaag');
      // inspector
      VC.setSel([clipId]); VC.Inspector.render();
      const html = document.getElementById('inspector') ? document.getElementById('inspector').innerHTML : document.body.innerHTML;
      ok(/Omgekeerd/.test(html), 'inspector toont Omgekeerd');
      ok(/Stabilisatie/.test(html), 'inspector toont Stabilisatie');
      ok(/Auto ruis/.test(html), 'inspector toont Auto ruis & scherpte');
      // AutoTune: unit + automatische toepassing bij append
      const rClean = VC.AutoTune.recommend({ sigma: 0.5, luma: 120, red: 0, range: 180, motion: 1, width: 1920, height: 1080 });
      const rFlat = VC.AutoTune.recommend({ sigma: 2, luma: 75, red: 0, range: 70, motion: 1, width: 1280, height: 720 });
      const rNoisy = VC.AutoTune.recommend({ sigma: 6, luma: 50, red: 0, range: 140, motion: 1, width: 960, height: 540 });
      const rRed = VC.AutoTune.recommend({ sigma: 8, luma: 120, red: 0.35, range: 160, motion: 1, width: 1280, height: 720 });
      ok(rNoisy.denoise > rClean.denoise, 'AutoTune: meer ruis geeft sterkere denoise');
      ok(rRed.denoise <= 42, 'AutoTune: veel rood begrenst denoise');
      ok(rClean.contrast === 6 && rFlat.contrast > rClean.contrast, 'AutoTune: natuurlijke diepte + extra bij vlak beeld');
      ok(rFlat.contrast <= 12 && rFlat.sat > 0 && rFlat.sat <= 6, 'AutoTune: vlak beeld krijgt subtiele sprankeling');
      await VC.wait(2200);
      const ac = P.clip(clipId);
      const hasDen = ac.effects.some((x) => x.type === 'denoise' && x.enabled);
      const hasShp = ac.effects.some((x) => x.type === 'sharpen' && x.enabled);
      log('autotune effects na append', JSON.stringify(ac.effects));
      ok(hasDen && hasShp, 'AutoTune past denoise + sharpen automatisch toe bij plaatsen');
      // Opslagkiezer-modal
      VC.cmd._openSaveModal(new Blob([new Uint8Array(1024)], { type: 'video/mp4' }), '@Vroonphoto.mp4');
      const mText = document.body.innerText || '';
      ok(/Waar wil je de video opslaan\?/.test(mText) && /Direct naar Downloads/.test(mText), 'VroonCut Pro opslagkiezer-modal opent');
      const closeBtn = Array.from(document.querySelectorAll('.modal button')).find((b) => b.textContent === 'Sluit');
      if (closeBtn) closeBtn.click();
      // Exportresoluties
      const r720 = VC.cmd._calcExportSize('720');
      const r4k = VC.cmd._calcExportSize('2160');
      ok(r720[0] === 1280 && r720[1] === 720, 'resolutie 720p = 1280x720');
      ok(r4k[0] === 3840 && r4k[1] === 2160, 'resolutie 4K = 3840x2160');
      // Foto van stilstaand beeld met resolutiekeuze
      VC.cmd.snapshotPhoto();
      const phTxt = document.body.innerText || '';
      ok(/Foto maken van stilstaand beeld/.test(phTxt), 'foto-modal opent met resolutiekeuze');
      const phCancel = Array.from(document.querySelectorAll('.modal button')).find((b) => b.textContent === 'Annuleer');
      if (phCancel) phCancel.click();
      // TIFF encoder check
      const tcv = document.createElement('canvas'); tcv.width = 10; tcv.height = 10;
      const tg = tcv.getContext('2d'); tg.fillStyle = '#e02030'; tg.fillRect(0, 0, 10, 10);
      const tblob = VC.canvasToTiffBlob(tcv);
      const tbuf = new DataView(await tblob.arrayBuffer());
      ok(tblob.type === 'image/tiff' && tblob.size === 128 + 300 && tbuf.getUint16(0, true) === 0x4949 && tbuf.getUint16(2, true) === 42, 'TIFF encoder levert geldig 24-bit RGB TIFF');
      // enhanceQuality
      VC.cmd.enhanceQuality(true);
      const ec = P.clip(clipId);
      ok(ec.color.vibrance === 22 && ec.effects.some((x) => x.type === 'denoise' && x.amount === 50), 'enhanceQuality stelt vibrance + denoise in');
      log(fails ? 'FAILED ' + fails : 'ALL PASSED');
    } else if (mode === 'video') {
      log('maak video A/B (real-time)…');
      const fa = await makeVideo('#d02020', 'A', 2.2), fb = await makeVideo('#2040d0', 'B', 2.2);
      await C.importFiles([fa, fb]);
      await VC.wait(400);
      const ids = Object.keys(P.assets); ok(ids.length === 2, 'twee video-assets');
      ids.forEach((id) => { C.selectAsset(id); C.append(); });
      C.setTransitionOn(P.storyline[1], 'dissolve');
      await VC.wait(2500); // thumbs + peaks
      const a0 = P.assets[ids[0]];
      log('thumbs', a0.thumbs.length, 'peaks', a0.peaks ? a0.peaks.length : 'geen', 'dur', a0.duration.toFixed(2));
      ok(a0.thumbs.length > 0, 'thumbnails gemaakt');
      E.unlock();
      E.seek(0.3); await VC.wait(800); E.dirty = true; await VC.wait(300);
      const px = (x, y) => { const gl = E.gl.gl, b = new Uint8Array(4); gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); return Array.from(b.slice(0, 3)); };
      const mid = (t) => { E.seek(t); return VC.wait(900).then(() => { E.dirty = true; return VC.wait(250); }).then(() => px(E.canvas.width / 2, E.canvas.height * 0.2)); };
      const p1 = await mid(0.4); log('t=0.4', JSON.stringify(p1)); ok(p1[0] > 150 && p1[2] < 80, 'rood op 0.4s');
      const p2 = await mid(a0.duration + 1.2); log('t=B', JSON.stringify(p2)); ok(p2[2] > 150 && p2[0] < 80, 'blauw in clip B');
      E.seek(0.2); E.play(); const t0 = E.time; await VC.wait(1800);
      log('afspelen +', (E.time - t0).toFixed(2), 's'); ok(E.time - t0 > 1.2, 'afspeelklok loopt');
      E.pause();
      log(fails ? 'FAILED ' + fails : 'ALL PASSED');
    } else if (mode === 'export') {
      const fa = await makeVideo('#d02020', 'A', 2.0); const fb = await makeVideo('#2040d0', 'B', 2.0);
      await C.importFiles([fa, fb]); await VC.wait(300);
      Object.keys(P.assets).forEach((id) => { C.selectAsset(id); C.append(); });
      C.setTransitionOn(P.storyline[1], 'dissolve');
      await VC.wait(1500);
      const res = await E.exportMain({ onProgress: (f) => { if (Math.random() < 0.05) log('export', Math.round(f * 100) + '%'); } });
      log('export klaar', res.mime, res.blob.size, 'bytes', 'cancelled', res.cancelled);
      ok(res.blob.size > 10000, 'export-bestand heeft inhoud');
      log(fails ? 'FAILED ' + fails : 'ALL PASSED');
    }
  } catch (e) { log('FATAL', e.message, e.stack); }
})();
