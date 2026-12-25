/* VroonCut Pro — commando's, sneltoetsen, menu-definities en dialogen */
(function () {
  'use strict';
  const VC = window.VC = window.VC || {};
  const el = VC.el, S = VC.state;
  const P = () => VC.project;
  const E = () => VC.engine;

  const isVisualKind = (k) => k === 'video' || k === 'image' || k === 'title' || k === 'generator';

  VC.cmd = {
    /* ---------- import ---------- */
    import() { VC.$('#fileInput').click(); },
    async importFiles(files) {
      const list = Array.from(files || []);
      if (!list.length) return;
      VC.engine.unlock();
      let ok = 0, first = null;
      VC.toast('Importeren… ' + list.length + ' bestand(en)');
      for (const f of list) {
        try {
          const a = await VC.Media.importFile(f, VC.project);
          if (!first) first = a;
          ok++;
          VC.bus.emit('assets');
        } catch (err) { VC.toast(err.message || String(err), 5000); }
      }
      if (ok) {
        VC.toast(ok + ' bestand(en) geïmporteerd');
        S.tab = 'media'; VC.Panels.setTab('media');
        if (first) this.selectAsset(first.id);
      }
    },

    selectAsset(id) {
      const a = P().assets[id];
      if (!a) return;
      S.selAsset = id; S.focus = 'browser'; S.sel = new Set(); S.selTrans = null;
      E().setContext('asset', a);
      VC.bus.emit('selection');
      VC.Viewer.updateMeta();
      VC.Viewer.frame(0);
    },
    setContextTimeline() {
      S.focus = 'timeline';
      E().setContext('timeline');
      VC.bus.emit('selection');
      VC.Viewer.updateMeta();
    },

    /* ---------- transport ---------- */
    playPause() { E().toggle(); },
    stepFrames(n) { const e = E(); e.pause(); e.seek(e.time + n / (e.project.fps || 30)); },
    stepSec(s) { const e = E(); e.pause(); e.seek(e.time + s); },
    goStart() { E().pause(); E().seek(0); },
    goEnd() { E().pause(); E().seek(E().duration()); },
    prevEdit() { const e = E(); e.pause(); e.seek(e.project.prevEdit(e.time)); },
    nextEdit() { const e = E(); e.pause(); e.seek(e.project.nextEdit(e.time)); },
    shuttle(d) { E().shuttle(d); },
    pause() { E().pause(); },
    toggleLoop() { const e = E(); e.loop = !e.loop; VC.bus.emit('transport'); VC.toast(e.loop ? 'Herhalen aan' : 'Herhalen uit'); },

    /* ---------- bronselectie en plaatsing ---------- */
    srcAsset() { const a = S.selAsset && P().assets[S.selAsset]; if (!a) VC.toast('Selecteer eerst een clip in de browser.'); return a; },
    _place(c, mode, t, lane) {
      const p = P();
      if (E().mode !== 'timeline') this.setContextTimeline();
      const tt = t != null ? t : E().time;
      if (c.kind === 'audio' && mode !== 'connect') mode = 'connect';
      if (mode === 'append') p.appendClip(c);
      else if (mode === 'insert') p.insertAt(c, tt);
      else if (mode === 'overwrite') p.overwriteAt(c, tt);
      else p.connect(c, tt, lane || 0);
      S.focus = 'timeline';
      VC.setSel([c.id]);
      E().dirty = true;
      if (c.kind === 'video' && this.isAutoTuneEnabled()) this._autoTuneClipBg(c.id);
    },
    isAutoTuneEnabled() { try { return localStorage.getItem('vc_autotune') !== '0'; } catch (e) { return true; } },
    setAutoTuneEnabled(on) { try { localStorage.setItem('vc_autotune', on ? '1' : '0'); } catch (e) {} },
    _applyAutoRec(clipId, rec, silent) {
      const p = P(), c = p.clip(clipId);
      if (!c) return;
      VC.Inspector._self = true;
      p.setProps([clipId], (cc) => {
        [['denoise', rec.denoise], ['sharpen', rec.sharpen]].forEach(([type, amt]) => {
          const e = cc.effects.find((x) => x.type === type);
          if (e) { e.amount = amt; e.enabled = true; } else cc.effects.push({ id: p.uid('f'), type, amount: amt, enabled: true });
        });
        if (rec.contrast || rec.sat) {
          cc.color = Object.assign(VC.defaultColor(), cc.color);
          if (!cc.color.contrast) cc.color.contrast = rec.contrast || 0;
          if (!cc.color.sat[0]) cc.color.sat[0] = rec.sat || 0;
        }
      });
      VC.Inspector._self = false;
      VC.Inspector.render();
      if (!silent) VC.toast(`Auto: ${rec.summary} → ruis ${rec.denoise}%, scherpte ${rec.sharpen}%`, 5000);
    },
    async _autoTuneClipBg(clipId) {
      const p = P(), c = p.clip(clipId), a = c && p.assets[c.assetId];
      if (!c || !a || a.kind !== 'video' || !a.url) return;
      if (a.autoTune) { this._applyAutoRec(clipId, a.autoTune, false); return; }
      if (a._tuning) return;
      a._tuning = true;
      try {
        const res = await VC.AutoTune.analyze(a, 0, Math.max(0.5, a.duration || 1), { samples: 5 });
        if (!res) return;
        a.autoTune = VC.AutoTune.recommend(res);
        this._applyAutoRec(clipId, a.autoTune, false);
      } catch (e) { /* negeren op achtergrond */ }
      finally { a._tuning = false; }
    },
    append() { const a = this.srcAsset(); if (a) this._place(VC.clipFromAsset(a), 'append'); },
    insert() { const a = this.srcAsset(); if (a) this._place(VC.clipFromAsset(a), 'insert'); },
    connect() { const a = this.srcAsset(); if (a) this._place(VC.clipFromAsset(a), 'connect'); },
    overwrite() { const a = this.srcAsset(); if (a) this._place(VC.clipFromAsset(a), 'overwrite'); },

    placeAsset(a, lane, t) {
      const p = P(), c = VC.clipFromAsset(a);
      if (a.kind === 'audio') { this._place(c, 'connect', t, lane < 0 ? lane : 0); return; }
      if (lane == null || lane === 0) {
        if (t >= p.primaryDuration() - 0.02) this._place(c, 'append');
        else this._place(c, 'insert', VC.Timeline.nearestBoundary(t));
      } else if (lane > 0) this._place(c, 'connect', t, lane);
      else { c.kind = 'audio'; this._place(c, 'connect', t, lane); }
    },

    addTitle(preset, t, lane) {
      const c = VC.makeClip({
        kind: 'title', name: preset.name, duration: 4, vFadeIn: 0.35, vFadeOut: 0.35,
        title: { text: preset.text, text2: preset.text2 || '', anim: preset.anim || 'none', style: preset.style, size: preset.size, color: preset.color, posX: preset.posX, posY: preset.posY }
      });
      this._place(c, 'connect', t, lane || 0);
    },
    addGenerator(preset, t, lane) {
      const c = VC.makeClip({ kind: 'generator', name: preset.name, duration: 5, gen: { type: preset.type, c1: preset.c1, c2: preset.c2 } });
      if (lane > 0) this._place(c, 'connect', t, lane);
      else if (P().storyline.length === 0) this._place(c, 'append');
      else this._place(c, 'insert', t != null ? VC.Timeline.nearestBoundary(t) : undefined);
    },

    /* ---------- bewerken ---------- */
    split() {
      const p = P(), t = E().time;
      const sel = VC.selIds().filter((id) => { const c = p.clip(id); return t > c.start + 0.02 && t < c.start + c.duration - 0.02; });
      if (!p.split(t, sel.length ? sel : null)) VC.toast('Geen clip onder de afspeelkop.');
    },
    deleteSel() {
      const p = P();
      if (S.selTrans) { p.setTransition(S.selTrans, null); S.selTrans = null; VC.bus.emit('selection'); return; }
      const ids = VC.selIds();
      if (ids.length) { p.deleteClips(ids); S.sel = new Set(); VC.bus.emit('selection'); }
      else if (S.range) {
        const a = Math.min(S.range.a, S.range.b), b = Math.max(S.range.a, S.range.b);
        if (b - a > 0.05) p.deleteRange(a, b);
        S.range = null; VC.bus.emit('range');
      }
    },
    undo() { if (!P().undo()) VC.toast('Niets om ongedaan te maken'); VC.bus.emit('selection'); E().applySize(); VC.Viewer.fit(); },
    redo() { if (!P().redo()) VC.toast('Niets om opnieuw te doen'); VC.bus.emit('selection'); E().applySize(); VC.Viewer.fit(); },
    selectAll() { VC.setSel(P().clips.map((c) => c.id)); },
    deselect() { S.range = null; VC.setSel([]); VC.bus.emit('range'); },
    copy() { S.clipboard = VC.selClips().map((c) => VC.deepClone(c)); if (S.clipboard.length) VC.toast(S.clipboard.length + ' clip(s) gekopieerd'); },
    cut() { this.copy(); this.deleteSel(); },
    paste() {
      if (!S.clipboard || !S.clipboard.length) return;
      const p = P(), t = E().time;
      const items = S.clipboard.slice().sort((a, b) => a.start - b.start);
      const base = items[0].start;
      let last = null;
      items.forEach((src) => {
        const c = VC.deepClone(src);
        c.id = null; c.anchorId = null; c.transIn = null;
        if (src.lane === 0) { p.insertAt(c, t + (src.start - base)); }
        else p.connect(c, t + (src.start - base), src.lane);
        last = c;
      });
      if (last) VC.setSel([last.id]);
    },
    detachAudio() { VC.selIds().forEach((id) => P().detachAudio(id)); },
    toggleEnable() {
      const ids = VC.selIds(); if (!ids.length) return;
      P().setProps(ids, (c) => { c.enabled = !c.enabled; });
    },
    setSpeed(x) {
      const ids = VC.selIds(); if (!ids.length) { VC.toast('Selecteer eerst een clip.'); return; }
      P().setProps(ids, (c) => P().setSpeed(c.id, x));
    },
    trimToPlayhead(edge) {
      const p = P(), t = E().time;
      let ids = VC.selIds();
      if (!ids.length) ids = p.clipsAt(t).filter((c) => c.lane === 0).map((c) => c.id);
      ids.forEach((id) => p.trimToTime(id, edge, t));
    },
    resetTransform() {
      const ids = VC.selIds(); if (!ids.length) return;
      P().setProps(ids, (c) => { c.posX = 0; c.posY = 0; c.scale = 100; c.rotation = 0; c.cropL = c.cropR = c.cropT = c.cropB = 0; });
    },
    resetColor() { const ids = VC.selIds(); if (ids.length) P().setProps(ids, (c) => { c.color = VC.defaultColor(); c.effects = []; }); },

    /* ---------- omgekeerd, stabilisatie, ondertitels ---------- */
    setReverse(on) {
      const ids = VC.selIds().filter((id) => P().clip(id).kind === 'video');
      if (!ids.length) return;
      VC.Inspector._self = true;
      P().setProps(ids, (c) => { c.reverse = on; if (on) c.audioMuted = c.audioMuted; });
      VC.Inspector._self = false;
      VC.toast(on ? 'Omgekeerd afspelen aan (zonder geluid)' : 'Omgekeerd afspelen uit');
    },
    toggleReverse() {
      const c = VC.selClips().find((x) => x.kind === 'video');
      if (!c) { VC.toast('Selecteer eerst een videoclip.'); return; }
      this.setReverse(!c.reverse); VC.Inspector.render();
    },

    stabilize() {
      const c = VC.selClips().find((x) => x.kind === 'video' && P().assets[x.assetId]);
      if (!c) { VC.toast('Selecteer eerst een videoclip.'); return; }
      if (c.duration > 75) { VC.toast('Stabiliseren kan tot 75 seconden per clip. Splits de clip eerst.'); return; }
      E().pause();
      let cancel = false;
      const bar = el('i');
      const st = el('p', { text: 'Beeld wordt geanalyseerd…' });
      const mod = VC.modal({
        title: 'Stabiliseren', sticky: true,
        body: [st, el('div', { class: 'progress' }, bar), el('p', { class: 'hint', text: 'De clip wordt iets ingezoomd (10%) om randen te verbergen. Dit kan even duren.' })],
        buttons: [{ label: 'Annuleer', action: () => { cancel = true; } }]
      });
      VC.Stabilizer.run(c.id, {
        smooth: 0.8,
        onProgress: (f) => { bar.style.width = Math.round(f * 100) + '%'; st.textContent = `Beeld wordt geanalyseerd… ${Math.round(f * 100)}%`; },
        shouldCancel: () => cancel
      }).then((r) => {
        mod.close();
        if (r) { VC.toast('Stabilisatie toegepast'); VC.Inspector.render(); VC.Timeline.render(); } else VC.toast('Stabiliseren geannuleerd');
      }).catch((err) => { mod.close(); VC.toast('Stabiliseren mislukt: ' + err.message, 5000); });
    },
    unstabilize() {
      const ids = VC.selIds();
      P().setProps(ids, (c) => { if (c.keys) { delete c.keys.posX; delete c.keys.posY; } if (c.stabilized) { c.scale = Math.round(c.scale / 1.1 * 10) / 10; c.stabilized = false; } });
      VC.Inspector.render();
    },

    autoTune() {
      const c = VC.selClips().find((x) => x.kind === 'video' && P().assets[x.assetId]);
      if (!c) { VC.toast('Selecteer eerst een videoclip.'); return; }
      const a = P().assets[c.assetId];
      if (!a || !a.url) { VC.toast('Videobron niet beschikbaar.'); return; }
      E().pause();
      let cancel = false;
      const bar = el('i'), st = el('p', { text: 'Beeld wordt geanalyseerd…' });
      const mod = VC.modal({
        title: 'Auto ruis & scherpte', sticky: true,
        body: [st, el('div', { class: 'progress' }, bar), el('p', { class: 'hint', text: 'Meet ruis, licht, beweging en rood-aandeel voor de optimale ruisonderdrukking en verscherping.' })],
        buttons: [{ label: 'Annuleer', action: () => { cancel = true; } }]
      });
      VC.AutoTune.analyze(a, c.srcIn, c.srcIn + Math.max(0.5, c.duration), {
        samples: 5,
        onProgress: (f) => { bar.style.width = Math.round(f * 100) + '%'; st.textContent = `Beeld wordt geanalyseerd… ${Math.round(f * 100)}%`; },
        shouldCancel: () => cancel
      }).then((res) => {
        mod.close();
        if (cancel) { VC.toast('Analyse geannuleerd'); return; }
        if (!res) { VC.toast('Kon deze clip niet automatisch analyseren.'); return; }
        const rec = VC.AutoTune.recommend(res);
        a.autoTune = rec;
        this._applyAutoRec(c.id, rec, false);
      }).catch((err) => { mod.close(); VC.toast('Analyse mislukt: ' + err.message, 5000); });
    },

    addSubtitle() {
      const t = el('input', { type: 'text', placeholder: 'Typ de ondertitel…' });
      const dur = el('input', { type: 'number', value: 2.5, min: 0.5, max: 20, step: 0.5 });
      const start = E().time;
      VC.modal({
        title: 'Ondertitel toevoegen',
        body: [el('p', { class: 'hint', text: 'Wordt geplaatst op de afspeelkop (' + VC.fmtTC(start, P().fps) + ').' }),
          el('div', { class: 'mrow' }, el('span', { text: 'Tekst' }), t), el('div', { class: 'mrow' }, el('span', { text: 'Duur (s)' }), dur)],
        buttons: [{ label: 'Annuleer' }, {
          label: 'Toevoegen', primary: true,
          action: () => { const txt = t.value.trim(); if (!txt) return false; const cl = P().addCaptions([{ start, end: start + (+dur.value || 2.5), text: txt }]); VC.setSel(cl.map((c) => c.id)); }
        }]
      });
      setTimeout(() => t.focus(), 60);
    },
    importSRT() { VC.$('#srtInput').click(); },
    async importSRTFile(file) {
      const items = VC.parseSRT(await file.text());
      if (!items.length) { VC.toast('Geen ondertitels gevonden in dit bestand.'); return; }
      const cl = P().addCaptions(items);
      VC.toast(cl.length + ' ondertitels geïmporteerd');
      S.sel = new Set(); VC.bus.emit('selection');
    },
    exportSRT() {
      const caps = P().clips.filter((c) => c.kind === 'title' && c.title && c.title.style === 'cinema');
      if (!caps.length) { VC.toast('Er zijn geen ondertitels (titels in de stijl "Ondertitel").'); return; }
      VC.download(new Blob([VC.toSRT(caps)], { type: 'text/plain' }), '@Vroonphoto-ondertitels.srt');
      VC.toast(caps.length + ' ondertitels geëxporteerd (.srt)');
    },
    autoSubtitles() {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { VC.toast('Spraakherkenning wordt niet ondersteund in deze browser (probeer Safari of Chrome).', 4500); return; }
      const lang = el('select');
      [['nl-NL', 'Nederlands'], ['en-US', 'English'], ['de-DE', 'Deutsch'], ['fr-FR', 'Français'], ['es-ES', 'Español']].forEach(([v, t]) => lang.append(el('option', { value: v, text: t })));
      const st = el('p', { class: 'hint', text: 'Experimenteel: de clip wordt hardop afgespeeld en je microfoon luistert mee. Zet het volume hoger en houd het stil in de ruimte. Tijden zijn bij benadering — pas ze daarna zo nodig aan.' });
      let rec = null, running = false, lastEnd = 0, count = 0;
      const stop = () => { running = false; try { rec && rec.stop(); } catch (e) { /* */ } E().pause(); };
      const mod = VC.modal({
        title: 'Auto-ondertitels (experimenteel)', sticky: true,
        body: [st, el('div', { class: 'mrow' }, el('span', { text: 'Taal' }), lang)],
        buttons: [{ label: 'Sluit', action: () => { stop(); } }, {
          label: 'Start', primary: true, keep: true,
          action: (api) => {
            if (running) return false;
            running = true; lastEnd = E().time; count = 0;
            rec = new SR(); rec.lang = lang.value; rec.continuous = true; rec.interimResults = false;
            const batch = [];
            rec.onresult = (ev) => {
              for (let i = ev.resultIndex; i < ev.results.length; i++) {
                if (!ev.results[i].isFinal) continue;
                const txt = ev.results[i][0].transcript.trim();
                if (!txt) continue;
                const now = E().time, words = txt.split(/\s+/).length;
                const d = VC.clamp(words * 0.42, 1.2, 6);
                const start = Math.max(lastEnd, now - d - 0.3), end = Math.max(start + 1, now);
                P().addCaptions([{ start, end, text: txt }]);
                lastEnd = end; count++;
                st.textContent = `Herkend: ${count} ondertitels… "${txt.slice(0, 40)}"`;
              }
            };
            rec.onerror = (ev) => { st.textContent = 'Fout: ' + (ev.error || 'onbekend') + (ev.error === 'not-allowed' ? ' — geef toegang tot de microfoon.' : ''); stop(); };
            rec.onend = () => { if (running) { try { rec.start(); } catch (e) { /* */ } } };
            try { rec.start(); E().play(); st.textContent = 'Luistert… (afspelen is gestart)'; } catch (e) { st.textContent = 'Kon niet starten: ' + e.message; running = false; }
            return false;
          }
        }]
      });
    },

    /* ---------- extra bewerkingstools ---------- */
    freezeFrame() {
      const p = P(), t = E().time;
      const c = VC.selClips().find((x) => x.lane === 0 && x.kind === 'video' && t > x.start + 0.05 && t < x.start + x.duration - 0.05)
        || p.clipsAt(t).find((x) => x.lane === 0 && x.kind === 'video');
      if (!c) { VC.toast('Zet de afspeelkop midden in een videoclip op de hoofdlijn.'); return; }
      const f = p.freezeAt(c.id, t, 3);
      if (f) { VC.setSel([f.id]); VC.toast('Stilstaand beeld van 3 s toegevoegd — sleep de rand om langer te maken'); }
      else VC.toast('Stilstaand beeld kan hier niet.');
    },

    duplicate() {
      const p = P(), clips = VC.selClips();
      if (!clips.length) { VC.toast('Selecteer eerst een clip.'); return; }
      let last = null;
      clips.slice().sort((a, b) => a.start - b.start).forEach((src) => {
        const c = VC.deepClone(src);
        c.id = null; c.anchorId = null; c.transIn = null;
        if (src.lane === 0) p.insertAt(c, src.start + src.duration);
        else p.connect(c, src.start + src.duration, src.lane);
        last = c;
      });
      if (last) VC.setSel([last.id]);
    },

    removeSilence() {
      const p = P(), c = VC.selClips()[0];
      const a = c && p.assets[c.assetId];
      if (!c || !a) { VC.toast('Selecteer eerst een clip met geluid (video of audio).'); return; }
      if (!a.peaks) { VC.toast('Geen geluidsanalyse beschikbaar (bestand te groot of zonder audio).'); return; }
      const mkR = (min, max, step, val) => el('input', { type: 'range', min, max, step, value: val });
      const thr = mkR(-50, -12, 1, -32), mn = mkR(0.2, 2, 0.05, 0.5), pad = mkR(0, 0.4, 0.01, 0.12);
      const info = el('p', { style: { margin: '10px 0', color: '#cfe0ff', fontWeight: '600' } });
      const lbl = (t, r) => el('div', { class: 'mrow' }, el('span', { text: t }), r);
      let ranges = [];
      const upd = () => {
        ranges = VC.silenceRanges(c, a, +thr.value, +mn.value, +pad.value);
        const tot = ranges.reduce((s2, r) => s2 + (r[1] - r[0]), 0);
        info.textContent = ranges.length ? `${ranges.length} stiltes gevonden · ${tot.toFixed(1)} s wordt verwijderd` : 'Geen stiltes gevonden met deze instellingen';
      };
      [thr, mn, pad].forEach((r) => r.addEventListener('input', upd));
      upd();
      VC.modal({
        title: 'Verwijder stiltes',
        body: [el('p', { class: 'hint', text: 'Knipt automatisch pauzes uit de geselecteerde clip en sluit het gat (ideaal voor praatvideo\'s).' }),
          lbl('Drempel (dB t.o.v. piek)', thr), lbl('Minimale stilte (s)', mn), lbl('Marge rondom (s)', pad), info],
        buttons: [{ label: 'Annuleer' }, {
          label: 'Verwijder stiltes', primary: true,
          action: () => { if (!ranges.length) return false; const n = p.removeRanges(c.id, ranges); VC.setSel([]); VC.toast(n + ' stiltes verwijderd'); }
        }]
      });
    },

    beatMarkers() {
      const p = P(), c = VC.selClips().find((x) => { const a = p.assets[x.assetId]; return a && a.peaks; });
      if (!c) { VC.toast('Selecteer een clip met muziek/geluid (met golfvorm).'); return; }
      const times = VC.beatTimes(c, p.assets[c.assetId]).slice(0, 300);
      if (!times.length) { VC.toast('Geen duidelijke beats gevonden.'); return; }
      p.snapshot();
      times.forEach((t) => p.markers.push({ t: +t.toFixed(3), name: 'Beat' }));
      p.markers.sort((x, y) => x.t - y.t);
      p.changed();
      VC.toast(times.length + ' beat-markers geplaatst — gebruik "Splits op markers" om op de beat te knippen');
    },

    splitAtMarkers() {
      const p = P();
      if (!p.markers.length) { VC.toast('Er zijn geen markers. Plaats ze met M of via "Markers op beats".'); return; }
      const ids = VC.selIds();
      p.snapshot();
      let n = 0;
      p.markers.slice().sort((a, b) => b.t - a.t).forEach((m) => {
        const targets = ids.length ? ids : null;
        const cl = (targets ? targets.map((i) => p.clip(i)) : p.clips.slice()).filter((c) => c && m.t > c.start + 0.02 && m.t < c.start + c.duration - 0.02);
        cl.forEach((c) => { if (p._splitClip(c, m.t)) n++; });
      });
      p.changed();
      VC.toast(n + ' knippen gemaakt op markers');
    },

    clearMarkers() { const p = P(); if (!p.markers.length) return; p.snapshot(); p.markers = []; p.changed(); },

    autoColor() {
      const p = P();
      const ids = this._fxTargets().filter((id) => { const k = p.clip(id).kind; return k === 'video' || k === 'image'; });
      if (!ids.length) { VC.toast('Selecteer eerst een video- of fotoclip.'); return; }
      const smp = E().sampleClip(p.clip(ids[0]));
      if (!smp) { VC.toast('Zet de afspeelkop op de clip zodat hij geanalyseerd kan worden.'); return; }
      const n = smp.length / 4, L = new Float32Array(n);
      let mr = 0, mg = 0, mb = 0, ml = 0;
      for (let i = 0; i < n; i++) {
        const r = smp[i * 4] / 255, g = smp[i * 4 + 1] / 255, b = smp[i * 4 + 2] / 255;
        L[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b; mr += r; mg += g; mb += b; ml += L[i];
      }
      mr /= n; mg /= n; mb /= n; ml /= n;
      const so = Array.from(L).sort((a, b) => a - b);
      const lo = so[Math.floor(n * 0.02)], hi = so[Math.floor(n * 0.98)];
      const cl = VC.clamp;
      const exp = cl(Math.log2(0.45 / Math.max(0.03, ml)) / 1.4 * 100 * 0.8, -70, 70);
      const rng = hi - lo;
      const contrast = rng < 0.85 ? cl((0.85 / Math.max(rng, 0.2) - 1) * 100 * 0.7, 0, 40) : 0;
      const temp = cl((mb - mr) / (0.28 * (mb + mr + 1e-4)) * 100 * 0.5, -50, 50);
      const tint = cl((mg - (mr + mb) / 2) / (0.18 * (mg + 1e-4)) * 100 * 0.4, -40, 40);
      VC.Inspector._self = true;
      p.setProps(ids, (c) => {
        c.color = Object.assign(VC.defaultColor(), c.color);
        c.color.exp[0] = Math.round(exp); c.color.contrast = Math.round(contrast);
        c.color.temp = Math.round(temp); c.color.tint = Math.round(tint);
      });
      VC.Inspector._self = false;
      VC.Inspector.render();
      VC.toast(`Kleurbalans: belichting ${Math.round(exp)}, contrast ${Math.round(contrast)}, temperatuur ${Math.round(temp)}`);
    },

    enhanceQuality(dark) {
      const p = P();
      const ids = this._fxTargets().filter((id) => { const k = p.clip(id).kind; return k === 'video' || k === 'image'; });
      if (!ids.length) { VC.toast('Selecteer eerst een video- of fotoclip.'); return; }
      const fx = dark ? [['denoise', 50], ['sharpen', 36]] : [['denoise', 32], ['sharpen', 32]];
      VC.Inspector._self = true;
      p.setProps(ids, (c) => {
        c.color = Object.assign(VC.defaultColor(), c.color);
        c.color.contrast = dark ? 8 : 6;
        c.color.vibrance = dark ? 22 : 18;
        c.color.exp[1] = dark ? 14 : 6;
        c.color.exp[3] = dark ? -8 : -4;
        c.color.deband = dark ? 45 : 35;
        fx.forEach(([type, amt]) => {
          const e = c.effects.find((x) => x.type === type);
          if (e) { e.amount = amt; e.enabled = true; } else c.effects.push({ id: p.uid('f'), type, amount: amt, enabled: true });
        });
      });
      VC.Inspector._self = false;
      VC.Inspector.render();
      VC.toast(dark ? '🌙 Donker / Ruis beeldverbetering toegepast' : '✨ HD-beeldverbetering toegepast');
    },

    snapshotPhoto() {
      const e = E();
      e.pause();
      const tc = VC.fmtTC(e.viewTime != null ? e.viewTime : e.time, e.project.fps).replace(/:/g, '-');
      const name = el('input', { type: 'text', value: `@Vroonphoto-foto-${tc}` });
      const resSel = el('select');
      [
        ['480', '480p (SD — laag)'],
        ['720', '720p (HD)'],
        ['1080', '1080p (Full HD)'],
        ['1440', '1440p (2K QHD)'],
        ['2160', '4K UHD (2160p — hoog)'],
        ['4320', '8K UHD (4320p — ultrahoog)'],
        ['auto', `Projectresolutie (${P().width}×${P().height})`],
        ['custom', 'Zelf invoeren (breedte × hoogte)…']
      ].forEach(([v, t]) => resSel.append(el('option', { value: v, text: t })));
      resSel.value = '2160';
      const cw = el('input', { type: 'number', value: 3840, min: 64, max: 8192, step: 2 });
      const ch = el('input', { type: 'number', value: 2160, min: 64, max: 8192, step: 2 });
      const customRow = el('div', { class: 'mrow', style: { display: 'none' } }, el('span', { text: 'Breedte × Hoogte' }), el('div', { style: { display: 'flex', gap: '6px', alignItems: 'center' } }, cw, el('span', { text: '×' }), ch));
      const fmtSel = el('select');
      [['image/png', 'PNG (maximale scherpte)'], ['image/jpeg', 'JPEG (100% kwaliteit)'], ['image/tiff', 'TIFF (ongecomprimeerd 24-bit RGB)']].forEach(([v, t]) => fmtSel.append(el('option', { value: v, text: t })));
      const info = el('p', { class: 'hint' });
      const getSize = () => {
        if (resSel.value === 'custom') {
          const w = Math.max(64, Math.min(8192, parseInt(cw.value, 10) || 1920));
          const h = Math.max(64, Math.min(8192, parseInt(ch.value, 10) || 1080));
          return [w % 2 === 0 ? w : w - 1, h % 2 === 0 ? h : h - 1];
        }
        return this._calcExportSize(resSel.value);
      };
      const upd = () => {
        customRow.style.display = resSel.value === 'custom' ? 'flex' : 'none';
        const [w, h] = getSize();
        info.textContent = `Foto-uitvoer: ${w}×${h} px (inclusief kleur & ruisonderdrukking)`;
      };
      upd();
      resSel.addEventListener('change', () => { if (resSel.value === 'custom') { const [dw, dh] = this._calcExportSize('2160'); cw.value = dw; ch.value = dh; } upd(); });
      cw.addEventListener('input', upd); ch.addEventListener('input', upd);
      VC.modal({
        title: 'Foto maken van stilstaand beeld',
        body: [
          el('div', { class: 'mrow' }, el('span', { text: 'Bestandsnaam' }), name),
          el('div', { class: 'mrow' }, el('span', { text: 'Resolutie' }), resSel),
          customRow,
          el('div', { class: 'mrow' }, el('span', { text: 'Formaat' }), fmtSel),
          info
        ],
        buttons: [{ label: 'Annuleer' }, {
          label: '📷 Maak Foto', primary: true,
          action: () => {
            const [pw, ph] = getSize();
            const mime = fmtSel.value || 'image/png';
            const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/tiff' ? 'tif' : 'png';
            const safe = (name.value || `@Vroonphoto-foto-${tc}`).replace(/[\\/:*?"<>|]/g, '-').replace(/\.(png|jpe?g|tiff?)$/i, '');
            const prevW = e.canvas.width, prevH = e.canvas.height;
            e.gl.resize(pw, ph);
            e._render(e.viewTime != null ? e.viewTime : e.time);
            const fin = (b) => {
              e.gl.resize(prevW, prevH);
              e.dirty = true;
              if (!b) { VC.toast('Kon het beeld niet opslaan.'); return; }
              this._openSaveModal(b, `${safe}.${ext}`);
            };
            if (mime === 'image/tiff') fin(VC.canvasToTiffBlob(e.canvas));
            else e.canvas.toBlob(fin, mime, 1.0);
          }
        }]
      });
    },

    /* ---------- bereik en markers ---------- */
    markIn() {
      const e = E(), t = e.time;
      if (e.mode === 'asset') { const a = P().assets[S.selAsset]; if (a) { a.markIn = t; if (a.markOut != null && a.markOut <= t) a.markOut = null; VC.bus.emit('asset', a); VC.Inspector.render(); } return; }
      S.range = { a: t, b: (S.range && S.range.b > t) ? S.range.b : e.duration() }; VC.bus.emit('range');
    },
    markOut() {
      const e = E(), t = e.time;
      if (e.mode === 'asset') { const a = P().assets[S.selAsset]; if (a) { a.markOut = t; if (a.markIn != null && a.markIn >= t) a.markIn = null; VC.bus.emit('asset', a); VC.Inspector.render(); } return; }
      S.range = { a: S.range ? Math.min(S.range.a, t) : 0, b: t }; VC.bus.emit('range');
    },
    clearRange() {
      if (E().mode === 'asset') { const a = P().assets[S.selAsset]; if (a) { a.markIn = a.markOut = null; VC.bus.emit('asset', a); VC.Inspector.render(); } }
      S.range = null; VC.bus.emit('range');
    },
    selectClipRange() {
      const p = P(), t = E().time;
      const c = VC.selClips()[0] || p.clipsAt(t).filter((x) => x.lane === 0)[0];
      if (c) { S.range = { a: c.start, b: c.start + c.duration }; VC.bus.emit('range'); }
    },
    addMarker() { P().addMarker(E().time); VC.toast('Marker toegevoegd'); },

    /* ---------- gereedschappen en schakelaars ---------- */
    setTool(t) {
      S.tool = t;
      VC.$$('#tools button').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
      document.body.dataset.tool = t;
      VC.$('#tlScroll').style.cursor = { select: 'default', trim: 'ew-resize', range: 'crosshair', blade: 'crosshair', zoom: 'zoom-in', hand: 'grab' }[t] || 'default';
    },
    toggleSkim() { S.skim = !S.skim; VC.$('#oSkim').classList.toggle('on', S.skim); if (!S.skim) VC.engine.setSkim(null); VC.toast('Skimmen ' + (S.skim ? 'aan' : 'uit')); },
    toggleSnap() { S.snap = !S.snap; VC.$('#oSnap').classList.toggle('on', S.snap); VC.toast('Uitlijnen ' + (S.snap ? 'aan' : 'uit')); },
    zoomIn() { VC.Timeline.zoomBy(1.4); },
    zoomOut() { VC.Timeline.zoomBy(1 / 1.4); },
    zoomFit() { VC.Timeline.zoomFit(); },
    toggleInspector() { VC.Panels.toggle('insp'); },
    toggleBrowser() { VC.Panels.toggle('browser'); },
    toggleSafe() { const c = VC.$('#optSafe'); c.checked = !c.checked; c.dispatchEvent(new Event('change')); },
    showTab(t) { VC.Panels.setTab(t); },

    /* ---------- overgangen en effecten ---------- */
    _edgeTargets() {
      const p = P();
      let ids = VC.selIds().filter((id) => p.storyline.indexOf(id) > 0);
      if (!ids.length) {
        const t = E().time, prim = p.primaryClips();
        let best = null, bd = Infinity;
        prim.forEach((c, i) => { if (i === 0) return; const d = Math.abs(c.start - t); if (d < bd) { bd = d; best = c; } });
        if (best) ids = [best.id];
      }
      return ids;
    },
    applyTransition(type) {
      const ids = this._edgeTargets();
      if (!ids.length) { VC.toast('Er zijn minstens twee clips in de primaire storyline nodig.'); return; }
      ids.forEach((id) => this.setTransitionOn(id, type, true));
      S.sel = new Set(); S.selTrans = ids[0]; S.focus = 'timeline';
      VC.bus.emit('selection');
    },
    setTransitionOn(id, type, quiet) {
      const p = P(), c = p.clip(id);
      const dur = c && c.transIn ? c.transIn.duration : 0.6;
      if (!p.setTransition(id, { type, duration: dur })) { VC.toast('Overgang kan hier niet.'); return; }
      if (!quiet) { S.sel = new Set(); S.selTrans = id; VC.bus.emit('selection'); }
    },
    addTransition() { this.applyTransition('dissolve'); },

    _fxTargets() {
      const p = P();
      let ids = VC.selIds().filter((id) => isVisualKind(p.clip(id).kind));
      if (!ids.length) {
        const t = E().time;
        const under = p.clips.filter((c) => isVisualKind(c.kind) && t >= c.start && t < c.start + c.duration).sort((a, b) => b.lane - a.lane);
        if (under.length) ids = [under[0].id];
      }
      return ids;
    },
    applyEffect(type) {
      const ids = this._fxTargets();
      if (!ids.length) { VC.toast('Selecteer eerst een clip in de tijdlijn.'); return; }
      const def = VC.EFFECTS.find((x) => x.type === type);
      VC.Inspector._self = true;
      P().setProps(ids, (c) => {
        const e = c.effects.find((x) => x.type === type);
        if (e) e.enabled = true; else c.effects.push({ id: P().uid('f'), type, amount: def.def, enabled: true });
      });
      VC.Inspector._self = false;
      if (!ids.every((id) => S.sel.has(id))) VC.setSel(ids);
      else VC.Inspector.render();
      VC.toast('Effect toegepast: ' + def.name);
    },
    applyLook(i) {
      const lk = VC.LOOKS[i];
      const ids = this._fxTargets().filter((id) => P().clip(id).kind !== 'title');
      if (!ids.length) { VC.toast('Selecteer eerst een clip in de tijdlijn.'); return; }
      VC.Inspector._self = true;
      P().setProps(ids, (c) => {
        c.color = VC.deepClone(lk.color);
        (lk.fx || []).forEach(([type, amt]) => {
          const e = c.effects.find((x) => x.type === type);
          if (e) { e.amount = amt; e.enabled = true; } else c.effects.push({ id: P().uid('f'), type, amount: amt, enabled: true });
        });
      });
      VC.Inspector._self = false;
      if (!ids.every((id) => S.sel.has(id))) VC.setSel(ids); else VC.Inspector.render();
      VC.toast('Look: ' + lk.name);
    },

    /* ---------- project ---------- */
    newProject() {
      VC.confirm('Nieuw project', 'Alle clips op de tijdlijn worden gewist (je media blijft bewaard). Doorgaan?', 'Nieuw project', () => {
        E().pause(); P().reset(true); E().seek(0); S.sel = new Set(); S.selTrans = null; S.range = null;
        P().changed(); E().applySize(); VC.bus.emit('selection'); VC.bus.emit('range');
      });
    },

    projectProps() {
      const p = P();
      const FORM = [['1920x1080', 'HD 1080p (16:9)'], ['1280x720', 'HD 720p (16:9)'], ['3840x2160', '4K UHD (16:9)'], ['1080x1920', 'Verticaal 9:16 (TikTok / Reels)'], ['1080x1350', 'Instagram 4:5'], ['1080x1080', 'Vierkant 1:1']];
      const name = el('input', { type: 'text', value: p.name });
      const fmt = el('select');
      const cur = p.width + 'x' + p.height;
      if (!FORM.find((f) => f[0] === cur)) FORM.unshift([cur, `Aangepast ${p.width}×${p.height}`]);
      FORM.forEach(([v, t]) => fmt.append(el('option', { value: v, text: t, selected: v === cur })));
      const fps = el('select');
      [24, 25, 30, 50, 60].forEach((f) => fps.append(el('option', { value: f, text: f + ' fps', selected: f === p.fps })));
      VC.modal({
        title: 'Projecteigenschappen',
        body: [
          el('div', { class: 'mrow' }, el('span', { text: 'Naam' }), name),
          el('div', { class: 'mrow' }, el('span', { text: 'Formaat' }), fmt),
          el('div', { class: 'mrow' }, el('span', { text: 'Framesnelheid' }), fps),
          el('p', { class: 'hint', text: VC.isIOS ? 'Op iPhone/iPad wordt de voorvertoning begrensd op 1280px voor stabiliteit.' : 'Tip: gebruik Verticaal 9:16 voor TikTok, Reels en Shorts.' })
        ],
        buttons: [{ label: 'Annuleer' }, {
          label: 'OK', primary: true, action: () => {
            const [w, h] = fmt.value.split('x').map(Number);
            p.snapshot(); p.name = name.value || 'Project';
            p.width = w; p.height = h; p.fps = parseInt(fps.value, 10);
            p.changed(); E().applySize(); VC.Viewer.fit(); VC.Viewer.updateMeta();
          }
        }]
      });
    },

    /* ---------- delen / export ---------- */
    _calcExportSize(choice) {
      const p = P(), aspect = p.width / Math.max(1, p.height);
      const even = (v) => { const r = Math.max(2, Math.round(v)); return r % 2 === 0 ? r : r - 1; };
      const shortSide = parseInt(choice, 10);
      if (!shortSide) return [p.width, p.height];
      return aspect >= 1 ? [even(shortSide * aspect), even(shortSide)] : [even(shortSide), even(shortSide / aspect)];
    },

    share() {
      const p = P();
      if (p.duration() <= 0) { VC.toast('De tijdlijn is leeg — voeg eerst clips toe.'); return; }
      E().pause();
      const name = el('input', { type: 'text', value: '@Vroonphoto' });
      const resSel = el('select');
      [
        ['auto', `Projectresolutie (${p.width}×${p.height})`],
        ['480', '480p (SD — klein & snel)'],
        ['540', '540p (qHD — licht voor socials)'],
        ['720', '720p (HD)'],
        ['1080', '1080p (Full HD)'],
        ['1440', '1440p (2K QHD)'],
        ['2160', '4K UHD (2160p)']
      ].forEach(([v, t]) => resSel.append(el('option', { value: v, text: t })));
      try { const sv = localStorage.getItem('vc_export_res'); if (sv && Array.from(resSel.options).some((o) => o.value === sv)) resSel.value = sv; else if (VC.isIOS) resSel.value = '720'; } catch (e) {}
      const fmtSpan = el('span');
      const updFmt = () => {
        const [w, h] = this._calcExportSize(resSel.value);
        const warn = VC.isIOS && Math.max(w, h) > 1920 ? ' · Let op: 2K/4K vraagt veel geheugen op iPad/iPhone' : '';
        fmtSpan.textContent = `${w}×${h} · ${p.fps} fps · ${VC.fmtDur(p.duration())}${warn}`;
      };
      updFmt();
      resSel.addEventListener('change', updFmt);
      const wm = el('input', { type: 'checkbox' }); wm.checked = !!p.watermark;
      const bodyEl = el('div', null,
        el('div', { class: 'mrow' }, el('span', { text: 'Bestandsnaam' }), name),
        el('div', { class: 'mrow' }, el('span', { text: 'Resolutie' }), resSel),
        el('div', { class: 'mrow' }, el('span', { text: 'Uitvoer' }), fmtSpan),
        el('div', { class: 'mrow' }, el('span', { text: 'Watermerk' }), el('label', null, wm, ' @Vroonphoto (rechtsonder)')),
        el('p', { class: 'hint', style: { marginTop: '8px' }, text: 'Het exporteren gebeurt in real-time: houd dit tabblad open tot het klaar is.' }));
      const mod = VC.modal({
        title: 'Deel — Hoofdbestand', body: bodyEl, sticky: true,
        buttons: [{ label: 'Annuleer' }, {
          label: 'Exporteer', primary: true, keep: true,
          action: (api) => {
            p.watermark = wm.checked; E().dirty = true;
            try { localStorage.setItem('vc_export_res', resSel.value); } catch (e) {}
            const [ew, eh] = this._calcExportSize(resSel.value);
            this._runExport(api, name.value || '@Vroonphoto', bodyEl, ew, eh);
            return false;
          }
        }]
      });
    },

    async _runExport(api, nameRaw, bodyEl, ew, eh) {
      const safe = nameRaw.replace(/[\\/:*?"<>|]/g, '-').replace(/\.(mp4|webm|mov)$/i, '');
      let cancel = false;
      const bar = el('i');
      bodyEl.innerHTML = '';
      const st = el('p', { text: 'Bezig met exporteren…' });
      bodyEl.append(st, el('div', { class: 'progress' }, bar));
      const mf = api.el.querySelector('.mf');
      mf.innerHTML = '';
      mf.append(el('button', { class: 'btn danger', text: 'Stop', onclick: () => { cancel = true; } }));
      try {
        const res = await E().exportMain({
          width: ew, height: eh,
          onProgress: (f) => { bar.style.width = Math.round(f * 100) + '%'; st.textContent = `Bezig met exporteren… ${Math.round(f * 100)}%`; },
          shouldCancel: () => cancel
        });
        api.close();
        if (res.cancelled) { VC.toast('Export gestopt'); return; }
        const ext = /mp4/.test(res.mime) ? 'mp4' : 'webm';
        this._openSaveModal(res.blob, `${safe}.${ext}`);
      } catch (err) {
        api.close();
        VC.toast('Export mislukt: ' + (err.message || err), 6000);
        E().exporting = false;
      }
    },

    _openSaveModal(blob, filename) {
      const mb = (blob.size / 1048576).toFixed(1);
      const shareFile = VC.shareFileObj(blob, filename);
      const canPick = typeof window.showSaveFilePicker === 'function';
      const btns = [];
      let mod = null;
      if (canPick) btns.push(el('button', {
        class: 'btn primary', text: '📁 Kies map & opslaan…',
        onclick: async () => {
          try { await VC.saveWithPicker(blob, filename); mod && mod.close(); VC.toast(`Opgeslagen: ${filename}`); }
          catch (err) { if (err && err.name !== 'AbortError') VC.toast('Opslaan mislukt: ' + err.message, 5000); }
        }
      }));
      if (shareFile) btns.push(el('button', {
        class: 'btn primary', text: '📤 Kies locatie (Bestanden / Foto\'s)…',
        onclick: async () => {
          try { await navigator.share({ files: [shareFile] }); mod && mod.close(); VC.toast(`Gedeeld/opgeslagen: ${filename}`); }
          catch (err) { if (err && err.name !== 'AbortError') VC.toast('Gebruik "Open video" en tik op [↑] → Bewaar in Bestanden (' + err.message + ')', 6000); }
        }
      }));
      const openUrl = URL.createObjectURL(blob);
      btns.push(el('a', {
        class: 'btn', text: '🎬 Open video (Safari Deel-knop [↑])',
        href: openUrl, target: '_blank', rel: 'noopener',
        style: { textAlign: 'center', textDecoration: 'none' }
      }));
      btns.push(el('button', {
        class: canPick || shareFile ? 'btn' : 'btn primary', text: '⬇️ Direct naar Downloads',
        onclick: () => { VC.download(blob, filename); mod && mod.close(); VC.toast(`Gedownload: ${filename} (${mb} MB)`, 4500); }
      }));
      mod = VC.modal({
        title: 'Waar wil je de video opslaan?',
        body: [
          el('p', { text: `${filename} (${mb} MB)` }),
          el('p', { class: 'hint', text: 'Kies zelf een map op je Mac/pc, of bewaar in Bestanden/Foto\'s op iPad of iPhone.' }),
          el('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px' } }, ...btns)
        ],
        buttons: [{ label: 'Sluit' }]
      });
    },

    /* ---------- help & over ---------- */
    help() {
      const rows = [
        ['Afspelen / pauze', 'Spatie'], ['Vooruit / terug spoelen', 'L / J'], ['Stop', 'K'], ['Frame vooruit / terug', '→ / ←'],
        ['1 seconde vooruit / terug', '⇧→ / ⇧←'], ['Vorige / volgende montagepunt', '↑ / ↓'], ['Begin / einde', 'Home / End'],
        ['Toevoegen aan einde', 'E'], ['Invoegen', 'W'], ['Verbinden', 'Q'], ['Overschrijven', 'D'],
        ['Splitsen op afspeelkop', '⌘B'], ['Mes-gereedschap', 'B'], ['Selecteer-gereedschap', 'A'], ['Trim-gereedschap', 'T'],
        ['Bereik-gereedschap', 'R'], ['Zoom-gereedschap', 'Z'], ['Hand-gereedschap', 'H'], ['Verwijderen (ripple)', '⌫'],
        ['Ongedaan / opnieuw', '⌘Z / ⇧⌘Z'], ['Kopiëren / plakken / knippen', '⌘C / ⌘V / ⌘X'], ['Alles selecteren', '⌘A'],
        ['Bereik begin / einde', 'I / O'], ['Clip als bereik', 'X'], ['Marker toevoegen', 'M'], ['Clip aan/uit', 'V'],
        ['Skimmen aan/uit', 'S'], ['Uitlijnen aan/uit', 'N'], ['Overgang toevoegen', '⌘T'], ['Audio losmaken', '⇧⌘S'],
        ['Stilstaand beeld', '⌥F'], ['Omgekeerd / Stabiliseer / Ondertitels', 'menu Clip'], ['Dupliceer clip', '⌘D'], ['Slip (bronbeelden verschuiven)', 'T + sleep'], ['Inzoomen / uitzoomen', '⌘+ / ⌘−'], ['Tijdlijn passend', '⇧Z'], ['Importeren', '⌘I'], ['Delen', '⌘E']
      ];
      VC.modal({
        title: 'Sneltoetsen', wide: true,
        body: [el('div', { class: 'kbd-grid' }, rows.map(([a, b]) => el('div', null, el('span', { text: a }), el('kbd', { text: b })))),
          el('p', { class: 'hint', style: { marginTop: '12px' }, text: 'Op iPad/iPhone: tik op een clip om te selecteren, sleep de randen om te trimmen, dubbeltik voor de Inspector. Sleep media vanuit de browser naar de tijdlijn.' })]
      });
    },
    about() {
      VC.modal({
        title: 'Over VroonCut Pro',
        body: [el('div', { style: { textAlign: 'center', padding: '8px 0' } },
          el('div', { class: 'splash-logo', style: { width: '64px', height: '64px', fontSize: '26px', borderRadius: '16px' }, text: '▶︎' }),
          el('div', { style: { fontSize: '20px', fontWeight: '800' }, text: 'VroonCut Pro' }),
          el('div', { style: { color: '#cfd3ff', margin: '6px 0' }, text: 'Versie 1.0 — Magnetische tijdlijn-editor' }),
          el('p', { html: 'Ontworpen en gebouwd voor <b>Peter Vroon</b> · <b>@Vroonphoto</b>' }),
          el('p', { class: 'hint', text: 'Alles draait lokaal in je browser (WebGL2 + WebAudio). Je video\'s worden nooit geüpload.' }))]
      });
    }
  };

  /* ---------- sneltoetsen ---------- */
  VC.Keys = {
    init() { window.addEventListener('keydown', (e) => this.onKey(e)); },
    onKey(e) {
      if (VC.$('#splash') && !VC.$('#splash').classList.contains('gone')) return;
      const tg = e.target;
      if (tg && tg.closest && tg.closest('input,textarea,select')) { if (e.key === 'Escape') tg.blur(); return; }
      const C = VC.cmd, mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), sh = e.shiftKey, alt = e.altKey;
      const go = (f) => { e.preventDefault(); f(); };
      if (alt && e.code === 'KeyF') return go(() => C.freezeFrame());
      if (mod) {
        switch (k) {
          case 'z': return go(() => (sh ? C.redo() : C.undo()));
          case 'b': return go(() => C.split());
          case 'a': return go(() => C.selectAll());
          case 'c': return go(() => C.copy());
          case 'v': return go(() => C.paste());
          case 'x': return go(() => C.cut());
          case 'i': return go(() => C.import());
          case 'e': return go(() => C.share());
          case 't': return go(() => C.addTransition());
          case 's': return go(() => { if (sh) C.detachAudio(); });
          case 'l': return go(() => C.toggleLoop());
          case 'd': return go(() => C.duplicate());
          case '=': case '+': return go(() => C.zoomIn());
          case '-': return go(() => C.zoomOut());
          case '4': return go(() => C.toggleInspector());
          case '1': return go(() => C.toggleBrowser());
          default: return;
        }
      }
      switch (e.key) {
        case ' ': return go(() => C.playPause());
        case 'ArrowLeft': return go(() => (sh ? C.stepSec(-1) : C.stepFrames(-1)));
        case 'ArrowRight': return go(() => (sh ? C.stepSec(1) : C.stepFrames(1)));
        case 'ArrowUp': return go(() => C.prevEdit());
        case 'ArrowDown': return go(() => C.nextEdit());
        case 'Home': return go(() => C.goStart());
        case 'End': return go(() => C.goEnd());
        case 'Delete': case 'Backspace': return go(() => C.deleteSel());
        case 'Escape': return go(() => { C.deselect(); VC.Menu.close(); });
        case '/': return go(() => { const t = E().time; C.stepSec(-2); E().seek(Math.max(0, t - 2)); E().play(); });
        default:
      }
      switch (k) {
        case 'j': return go(() => C.shuttle(-1));
        case 'k': return go(() => C.pause());
        case 'l': return go(() => C.shuttle(1));
        case 'i': return go(() => C.markIn());
        case 'o': return go(() => C.markOut());
        case 'x': return go(() => (alt ? C.clearRange() : C.selectClipRange()));
        case 'q': return go(() => C.connect());
        case 'w': return go(() => C.insert());
        case 'e': return go(() => C.append());
        case 'd': return go(() => C.overwrite());
        case 'a': return go(() => C.setTool('select'));
        case 't': return go(() => C.setTool('trim'));
        case 'r': return go(() => C.setTool('range'));
        case 'b': return go(() => C.setTool('blade'));
        case 'z': return go(() => (sh ? C.zoomFit() : C.setTool('zoom')));
        case 'h': return go(() => C.setTool('hand'));
        case 's': return go(() => C.toggleSkim());
        case 'n': return go(() => C.toggleSnap());
        case 'm': return go(() => C.addMarker());
        case 'v': return go(() => C.toggleEnable());
        default:
      }
    }
  };

  /* ---------- menu-definities ---------- */
  VC.menuDefs = () => {
    const C = VC.cmd;
    const hasSel = () => VC.selIds().length > 0;
    return [
      { label: 'Bestand', items: [
        { label: 'Nieuw project…', cmd: 'newProject' }, { label: 'Importeer media…', sc: '⌘I', cmd: 'import' }, { label: 'Bewaar huidig beeld als foto…', cmd: 'snapshotPhoto' }, 'sep',
        { label: 'Projecteigenschappen…', cmd: 'projectProps' }, 'sep', { label: 'Deel (exporteer)…', sc: '⌘E', cmd: 'share' }] },
      { label: 'Wijzig', items: [
        { label: 'Ongedaan maken', sc: '⌘Z', cmd: 'undo' }, { label: 'Opnieuw', sc: '⇧⌘Z', cmd: 'redo' }, 'sep',
        { label: 'Knip', sc: '⌘X', cmd: 'cut', enabled: hasSel }, { label: 'Kopieer', sc: '⌘C', cmd: 'copy', enabled: hasSel }, { label: 'Plak', sc: '⌘V', cmd: 'paste' }, 'sep',
        { label: 'Selecteer alles', sc: '⌘A', cmd: 'selectAll' }, { label: 'Deselecteer', sc: 'Esc', cmd: 'deselect' }, 'sep',
        { label: 'Verwijder (ripple)', sc: '⌫', cmd: 'deleteSel' }] },
      { label: 'Trim', items: [
        { label: 'Splits op afspeelkop', sc: '⌘B', cmd: 'split' }, 'sep',
        { label: 'Trim begin tot afspeelkop', cmd: 'trimToPlayhead', args: ['L'] }, { label: 'Trim einde tot afspeelkop', cmd: 'trimToPlayhead', args: ['R'] }] },
      { label: 'Markeer', items: [
        { label: 'Bereik begin', sc: 'I', cmd: 'markIn' }, { label: 'Bereik einde', sc: 'O', cmd: 'markOut' }, { label: 'Selecteer clip als bereik', sc: 'X', cmd: 'selectClipRange' },
        { label: 'Wis bereik', sc: '⌥X', cmd: 'clearRange' }, 'sep', { label: 'Voeg marker toe', sc: 'M', cmd: 'addMarker' }] },
      { label: 'Clip', items: [
        { label: 'Voeg toe aan einde', sc: 'E', cmd: 'append' }, { label: 'Voeg in', sc: 'W', cmd: 'insert' }, { label: 'Verbind met storyline', sc: 'Q', cmd: 'connect' }, { label: 'Overschrijf', sc: 'D', cmd: 'overwrite' }, 'sep',
        { label: 'Voeg Cross Dissolve toe', sc: '⌘T', cmd: 'addTransition' }, { label: 'Basis-titel toevoegen', cmd: 'addTitle', args: [VC.TITLE_PRESETS[0]] }, { label: '@Vroonphoto-credit toevoegen', cmd: 'addTitle', args: [VC.TITLE_PRESETS[6]] }, 'sep',
        { label: 'Stilstaand beeld (freeze frame)', sc: '⌥F', cmd: 'freezeFrame' }, { label: 'Omgekeerd afspelen aan/uit', cmd: 'toggleReverse', enabled: hasSel }, { label: 'Stabiliseer…', cmd: 'stabilize', enabled: hasSel }, { label: 'Auto ruis & scherpte…', cmd: 'autoTune', enabled: hasSel }, { label: 'Dupliceer', sc: '⌘D', cmd: 'duplicate', enabled: hasSel }, 'sep',
        { label: 'Verwijder stiltes…', cmd: 'removeSilence', enabled: hasSel }, { label: 'Markers op beats', cmd: 'beatMarkers', enabled: hasSel }, { label: 'Splits op markers', cmd: 'splitAtMarkers' }, { label: 'Wis alle markers', cmd: 'clearMarkers' }, 'sep',
        { label: 'Ondertitel toevoegen…', cmd: 'addSubtitle' }, { label: 'Importeer ondertitels (.srt)…', cmd: 'importSRT' }, { label: 'Exporteer ondertitels (.srt)', cmd: 'exportSRT' }, { label: 'Auto-ondertitels (experimenteel)…', cmd: 'autoSubtitles' }, 'sep',
        { label: 'Audio losmaken', sc: '⇧⌘S', cmd: 'detachAudio', enabled: hasSel }, { label: 'Clip aan/uit', sc: 'V', cmd: 'toggleEnable', enabled: hasSel }, 'sep',
        { label: 'Snelheid 50% (slow-mo)', cmd: 'setSpeed', args: [0.5] }, { label: 'Snelheid normaal', cmd: 'setSpeed', args: [1] }, { label: 'Snelheid 200%', cmd: 'setSpeed', args: [2] }, { label: 'Snelheid 400%', cmd: 'setSpeed', args: [4] }] },
      { label: 'Wijzig clip', items: [
        { label: 'Automatische kleurbalans', cmd: 'autoColor', enabled: hasSel }, { label: 'Herstel transformatie', cmd: 'resetTransform', enabled: hasSel }, { label: 'Herstel kleur & effecten', cmd: 'resetColor', enabled: hasSel }] },
      { label: 'Weergave', items: [
        { label: 'Skimmen', sc: 'S', cmd: 'toggleSkim' }, { label: 'Uitlijnen', sc: 'N', cmd: 'toggleSnap' }, { label: 'Veilig kader', cmd: 'toggleSafe' }, 'sep',
        { label: 'Zoom in', sc: '⌘+', cmd: 'zoomIn' }, { label: 'Zoom uit', sc: '⌘−', cmd: 'zoomOut' }, { label: 'Tijdlijn passend', sc: '⇧Z', cmd: 'zoomFit' }, 'sep',
        { label: 'Herhalen', sc: '⌘L', cmd: 'toggleLoop' }] },
      { label: 'Venster', items: [
        { label: 'Browser tonen/verbergen', sc: '⌘1', cmd: 'toggleBrowser' }, { label: 'Inspector tonen/verbergen', sc: '⌘4', cmd: 'toggleInspector' }, 'sep',
        { label: 'Media', cmd: 'showTab', args: ['media'] }, { label: 'Titels', cmd: 'showTab', args: ['titles'] }, { label: 'Generators', cmd: 'showTab', args: ['gens'] },
        { label: 'Effecten', cmd: 'showTab', args: ['effects'] }, { label: 'Overgangen', cmd: 'showTab', args: ['trans'] }] },
      { label: 'Help', items: [{ label: 'Sneltoetsen', cmd: 'help' }, { label: 'Over VroonCut Pro', cmd: 'about' }] }
    ];
  };
})();
