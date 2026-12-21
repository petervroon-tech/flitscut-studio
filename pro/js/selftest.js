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
