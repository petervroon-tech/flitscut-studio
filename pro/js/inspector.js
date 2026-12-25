/* VroonCut Pro — Inspector: Video / Kleur / Audio / Titel / Info + overgang- en media-inspector */
(function () {
  'use strict';
  const VC = window.VC = window.VC || {};
  const el = VC.el, S = VC.state;

  const RANGES = ['Globaal', 'Schaduwen', 'Middentonen', 'Hooglichten'];

  VC.Inspector = {
    _self: false, _colorTab: 'col',

    init() {
      VC.$('#inspectorBody').addEventListener('pointerdown', (e) => { if (e.target.closest('input')) { this._hold = true; window.addEventListener('pointerup', () => { this._hold = false; }, { once: true }); } });
      VC.bus.on('selection', () => this.render());
      VC.bus.on('project', () => { if (!this._self) this.render(); });
      this.render();
    },

    edit(fn, key) {
      this._self = true;
      try { VC.project.setProps(VC.selIds(), fn, key); } finally { this._self = false; }
    },

    sect(title, body, open) {
      const d = el('details', { class: 'sect' }, el('summary', { text: title }), el('div', { class: 'body' }, body));
      if (open !== false) d.open = true;
      return d;
    },

    slider(label, path, min, max, step, def, extra) {
      const c0 = VC.selClips()[0];
      return VC.sliderRow(label, {
        min, max, step, def,
        cls: extra && extra.cls,
        get: () => VC.getPath(c0, path),
        set: (v) => this.edit((c) => VC.setPath(c, path, v), path)
      });
    },

    kfSlider(label, prop, min, max, step, def) {
      const c0 = VC.selClips()[0], E = VC.engine, clamp = VC.clamp;
      const lt0 = () => clamp(E.time - c0.start, 0, c0.duration);
      const animated = () => !!(c0.keys && c0.keys[prop] && c0.keys[prop].length);
      const cur = () => { const k = VC.evalKey(c0, prop, lt0()); return k == null ? c0[prop] : k; };
      return VC.sliderRow(label, {
        min, max, step, def, get: cur,
        set: (v) => {
          if (animated()) this.edit((c) => VC.setKeyAt(c, prop, clamp(E.time - c.start, 0, c.duration), v), 'key' + prop);
          else this.edit((c) => { c[prop] = v; }, prop);
        },
        kf: {
          state: () => (animated() ? (VC.keyAt(c0, prop, lt0()) ? 2 : 1) : 0),
          toggle: () => {
            const v = cur();
            this.edit((c) => {
              const lt = clamp(E.time - c.start, 0, c.duration);
              if (VC.keyAt(c, prop, lt)) { VC.removeKeyAt(c, prop, lt); if (!(c.keys && c.keys[prop])) c[prop] = v; }
              else VC.setKeyAt(c, prop, lt, v);
            });
          },
          reset: () => { this.edit((c) => { if (c.keys) delete c.keys[prop]; c[prop] = def; }); }
        }
      });
    },

    layout(kind) {
      const P = VC.project, W = P.width, H = P.height, sc = 0.32, m = 0.04;
      const ox = W / 2 * (1 - sc) - W * m, oy = H / 2 * (1 - sc) - H * m;
      this.edit((c) => {
        c.cropL = c.cropR = c.cropT = c.cropB = 0; c.conform = 'fit';
        if (c.keys) ['scale', 'posX', 'posY'].forEach((p) => delete c.keys[p]);
        const set = (s, x, y) => { c.scale = s; c.posX = x; c.posY = y; };
        if (kind === 'tl') set(32, -ox, oy); else if (kind === 'tr') set(32, ox, oy);
        else if (kind === 'bl') set(32, -ox, -oy); else if (kind === 'br') set(32, ox, -oy);
        else if (kind === 'splitL') { c.conform = 'fill'; c.cropL = 25; c.cropR = 25; set(100, -W / 4, 0); }
        else if (kind === 'splitR') { c.conform = 'fill'; c.cropL = 25; c.cropR = 25; set(100, W / 4, 0); }
        else set(100, 0, 0);
      });
      this.render();
    },

    tick() {
      const c = VC.selClips()[0];
      if (!c || !c.keys || !Object.keys(c.keys).length || S.inspTab !== 'video' || this._self || this._hold) return;
      const t = Math.round(VC.engine.time * 10);
      if (t === this._lt) return;
      this._lt = t;
      this.render();
    },

    render() {
      const body = VC.$('#inspectorBody'), tabs = VC.$('#inspTabs'), title = VC.$('#inspTitle');
      const scroll = body.scrollTop;
      body.innerHTML = ''; tabs.innerHTML = '';
      const P = VC.project;
      const clips = VC.selClips();

      if (S.selTrans) { title.textContent = 'Overgang'; this.renderTransition(body); return; }
      if (clips.length) { this.renderClip(body, tabs, title, clips); body.scrollTop = scroll; return; }
      if (S.focus === 'browser' && S.selAsset && P.assets[S.selAsset]) { title.textContent = 'Media'; this.renderAsset(body, P.assets[S.selAsset]); return; }
      title.textContent = 'Project';
      this.renderProject(body);
    },

    /* ---------- project ---------- */
    renderProject(body) {
      const P = VC.project;
      const nm = el('input', { type: 'text', value: P.name });
      nm.addEventListener('change', () => { P.snapshot(); P.name = nm.value || 'Project'; P.changed(); });
      const at = el('input', { type: 'checkbox' }); at.checked = VC.cmd.isAutoTuneEnabled();
      at.addEventListener('change', () => VC.cmd.setAutoTuneEnabled(at.checked));
      body.append(
        this.sect('Project', [
          el('div', { class: 'row2' }, el('span', { class: 'lb', text: 'Naam' }), nm),
          el('div', { class: 'row2' }, el('span', { class: 'lb', text: 'Auto-kwaliteit' }), el('label', null, at, ' Ruis & scherpte bij laden')),
          el('dl', { class: 'info-grid' },
            el('dt', { text: 'Formaat' }), el('dd', { text: `${P.width}×${P.height}` }),
            el('dt', { text: 'Framesnelheid' }), el('dd', { text: P.fps + ' fps' }),
            el('dt', { text: 'Duur' }), el('dd', { text: VC.fmtTC(P.duration(), P.fps) }),
            el('dt', { text: 'Clips' }), el('dd', { text: String(P.clips.length) }),
            el('dt', { text: 'Gemaakt door' }), el('dd', { text: 'Peter Vroon · @Vroonphoto' })),
          el('div', { style: { marginTop: '10px', display: 'flex', gap: '6px', flexWrap: 'wrap' } },
            el('button', { class: 'btn', text: 'Projecteigenschappen…', onclick: () => VC.cmd.projectProps() }),
            el('button', { class: 'btn primary', text: 'Delen…', onclick: () => VC.cmd.share() }))
        ]),
        el('div', { class: 'insp-empty', text: 'Selecteer een clip in de tijdlijn om de Inspector te gebruiken.' })
      );
    },

    /* ---------- media ---------- */
    renderAsset(body, a) {
      const info = el('dl', { class: 'info-grid' },
        el('dt', { text: 'Naam' }), el('dd', { text: a.name }),
        el('dt', { text: 'Type' }), el('dd', { text: a.kind }),
        el('dt', { text: 'Duur' }), el('dd', { text: a.kind === 'image' ? '—' : VC.fmtDur(a.duration) }),
        el('dt', { text: 'Afmeting' }), el('dd', { text: a.width ? `${a.width}×${a.height}` : '—' }),
        el('dt', { text: 'Grootte' }), el('dd', { text: (a.size / 1048576).toFixed(1) + ' MB' }),
        el('dt', { text: 'Bereik' }), el('dd', { text: a.markIn != null || a.markOut != null ? `${VC.fmtDur(a.markIn || 0)} – ${VC.fmtDur(a.markOut != null ? a.markOut : a.duration)}` : 'Hele clip' }));
      body.append(this.sect('Media-info', [info,
        el('div', { style: { marginTop: '10px', display: 'flex', gap: '6px', flexWrap: 'wrap' } },
          el('button', { class: 'btn primary', text: 'Voeg toe (E)', onclick: () => VC.cmd.append() }),
          el('button', { class: 'btn', text: 'Verbind (Q)', onclick: () => VC.cmd.connect() }),
          el('button', { class: 'btn', text: 'Wis bereik', onclick: () => VC.cmd.clearRange() }))]));
    },

    /* ---------- overgang ---------- */
    renderTransition(body) {
      const P = VC.project, c = P.clip(S.selTrans);
      if (!c || !c.transIn) { body.append(el('div', { class: 'insp-empty', text: 'Geen overgang geselecteerd.' })); return; }
      const sel = el('select');
      VC.TRANSITIONS.forEach((t) => sel.append(el('option', { value: t.type, text: t.name, selected: t.type === c.transIn.type })));
      sel.addEventListener('change', () => { P.snapshot(); c.transIn.type = sel.value; P.changed(); });
      body.append(this.sect('Overgang', [
        el('div', { class: 'row2' }, el('span', { class: 'lb', text: 'Type' }), sel),
        VC.sliderRow('Duur (s)', {
          min: 0.1, max: 4, step: 0.05, def: 0.6, get: () => c.transIn.duration,
          set: (v) => { this._self = true; P.snapshot('trdur'); c.transIn.duration = v; P.changed(); this._self = false; }
        }),
        el('div', { class: 'hint', text: 'De overgang gebruikt de extra beeldranden (handles) aan weerszijden van de montagepunt.' }),
        el('button', { class: 'btn danger', text: 'Verwijder overgang', onclick: () => { P.setTransition(c.id, null); S.selTrans = null; VC.bus.emit('selection'); } })
      ]));
    },

    /* ---------- clip ---------- */
    renderClip(body, tabs, title, clips) {
      const c = clips[0];
      const visual = ['video', 'image', 'title', 'generator'].includes(c.kind);
      const hasAudio = c.kind === 'video' || c.kind === 'audio';
      title.textContent = clips.length > 1 ? `${clips.length} clips` : c.name;

      const list = [];
      if (visual) list.push(['video', 'Video']);
      if (c.kind === 'title') list.push(['title', 'Titel']);
      if (visual && c.kind !== 'title') list.push(['color', 'Kleur']);
      if (hasAudio) list.push(['audio', 'Audio']);
      list.push(['info', 'Info']);
      if (!list.find((x) => x[0] === S.inspTab)) S.inspTab = list[0][0];
      list.forEach(([k, lb]) => tabs.append(el('button', { class: S.inspTab === k ? 'on' : '', text: lb, onclick: () => { S.inspTab = k; this.render(); } })));

      if (S.inspTab === 'video') this.tabVideo(body, c);
      else if (S.inspTab === 'title') this.tabTitle(body, c);
      else if (S.inspTab === 'color') this.tabColor(body, c);
      else if (S.inspTab === 'audio') this.tabAudio(body, c);
      else this.tabInfo(body, c);
    },

    tabVideo(body, c) {
      const P = VC.project;
      const s = (l, p, a, b, st, d) => this.slider(l, p, a, b, st, d);
      // effecten
      const fxHost = el('div');
      (c.effects || []).forEach((fx) => {
        const def = VC.EFFECTS.find((x) => x.type === fx.type) || { name: fx.type };
        const cb = el('input', { type: 'checkbox' }); cb.checked = fx.enabled !== false;
        cb.addEventListener('change', () => this.edit((cc) => { const e = cc.effects.find((x) => x.type === fx.type); if (e) e.enabled = cb.checked; }));
        fxHost.append(
          el('div', { class: 'fx-row' }, cb, el('span', { class: 'n', text: def.name }),
            el('button', { class: 'btn small danger', text: '✕', onclick: () => { this.edit((cc) => { cc.effects = cc.effects.filter((x) => x.type !== fx.type); }); this.render(); } })),
          VC.sliderRow(fx.type === 'chroma' ? 'Tolerantie' : 'Hoeveelheid', {
            min: 0, max: 100, step: 1, def: def.def || 50, get: () => fx.amount,
            set: (v) => this.edit((cc) => { const e = cc.effects.find((x) => x.type === fx.type); if (e) e.amount = v; }, 'fx' + fx.type)
          }),
          fx.type === 'chroma' ? (() => {
            const ci = el('input', { type: 'color', value: fx.color || '#00ff00' });
            ci.addEventListener('input', () => this.edit((cc) => { const e = cc.effects.find((x) => x.type === 'chroma'); if (e) e.color = ci.value; }, 'fxcolor'));
            return el('div', { class: 'row2' }, el('span', { class: 'lb', text: 'Sleutelkleur' }), ci);
          })() : null);
      });
      const add = el('select');
      add.append(el('option', { value: '', text: '+ Effect toevoegen…' }));
      VC.EFFECTS.forEach((fx) => add.append(el('option', { value: fx.type, text: fx.name })));
      add.addEventListener('change', () => { if (add.value) { VC.cmd.applyEffect(add.value); } });
      fxHost.append(el('div', { class: 'row2', style: { marginTop: '8px' } }, el('span'), add));
      body.append(this.sect('Effecten', fxHost));

      body.append(this.sect('Compositing', [this.kfSlider('Dekking', 'opacity', 0, 100, 1, 100)]));
      const conf = el('select');
      [['fit', 'Passend'], ['fill', 'Vullen'], ['none', 'Geen']].forEach(([v, t]) => conf.append(el('option', { value: v, text: t, selected: c.conform === v })));
      conf.addEventListener('change', () => this.edit((cc) => { cc.conform = conf.value; }));
      const tr = [this.kfSlider('Schaal', 'scale', 5, 400, 1, 100), this.kfSlider('Rotatie', 'rotation', -180, 180, 1, 0), this.kfSlider('Positie X', 'posX', -2000, 2000, 1, 0), this.kfSlider('Positie Y', 'posY', -2000, 2000, 1, 0)];
      const flip = (prop, lb) => { const cb = el('input', { type: 'checkbox' }); cb.checked = !!c[prop]; cb.addEventListener('change', () => this.edit((cc) => { cc[prop] = cb.checked; })); return el('label', { style: { marginRight: '14px' } }, cb, ' ' + lb); };
      if (c.kind !== 'title') tr.push(el('div', { class: 'row2' }, el('span', { class: 'lb', text: 'Spiegelen' }), el('div', null, flip('flipH', 'Horizontaal'), flip('flipV', 'Verticaal'))));
      if (c.kind === 'video' || c.kind === 'image') tr.push(el('div', { class: 'row2' }, el('span', { class: 'lb', text: 'Ruimtelijk' }), conf), s('Ken Burns zoom', 'kenBurns', 0, 100, 1, 0));
      body.append(this.sect('Transformeren', tr));
      if (c.kind !== 'title') {
        const lb = (t, k) => el('button', { class: 'btn small', text: t, onclick: () => this.layout(k) });
        body.append(this.sect('Indeling (PiP & split)', [
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '5px' } },
            lb('↖ PiP', 'tl'), lb('↗ PiP', 'tr'), lb('↙ PiP', 'bl'), lb('↘ PiP', 'br'), lb('◧ Links', 'splitL'), lb('◨ Rechts', 'splitR'), lb('⟲ Vol beeld', 'reset')),
          el('div', { class: 'hint', style: { marginTop: '6px' }, text: 'Plaats deze clip als verbonden clip (Q) boven je hoofdclip voor beeld-in-beeld of split-screen.' })], false));
      }
      if (c.kind === 'video' || c.kind === 'image') {
        body.append(this.sect('Bijsnijden', [s('Links', 'cropL', 0, 90, 1, 0), s('Rechts', 'cropR', 0, 90, 1, 0), s('Boven', 'cropT', 0, 90, 1, 0), s('Onder', 'cropB', 0, 90, 1, 0)], false));
      }
      if (c.kind === 'video' || c.kind === 'audio') {
        const rev = el('input', { type: 'checkbox' }); rev.checked = !!c.reverse;
        rev.addEventListener('change', () => { VC.cmd.setReverse(rev.checked); });
        body.append(this.sect('Snelheid', [VC.sliderRow('Snelheid (×)', {
          min: 0.1, max: 8, step: 0.05, def: 1, get: () => c.speed,
          set: (v) => this.edit((cc) => { P.setSpeed(cc.id, v); }, 'speed')
        }), c.kind === 'video' ? el('div', { class: 'row2' }, el('span', { class: 'lb', text: 'Omgekeerd' }), el('label', null, rev, ' Achterstevoren afspelen')) : null,
        c.kind === 'video' ? el('div', { class: 'hint', text: 'Omgekeerd afspelen is stotteriger dan normaal en heeft geen geluid.' }) : null]));
        if (c.kind === 'video') {
          body.append(this.sect('Stabilisatie', [
            el('div', { class: 'hint', text: c.stabilized ? 'Deze clip is gestabiliseerd (keyframes op Positie X/Y).' : 'Analyseert het beeld en compenseert trillingen van een handcamera.' }),
            el('div', { style: { display: 'flex', gap: '6px', marginTop: '6px' } },
              el('button', { class: 'btn primary', text: c.stabilized ? 'Opnieuw stabiliseren…' : 'Stabiliseer…', onclick: () => VC.cmd.stabilize() }),
              c.stabilized ? el('button', { class: 'btn', text: 'Herstel', onclick: () => VC.cmd.unstabilize() }) : null)
          ], false));
          body.append(this.sect('Auto ruis & scherpte', [
            el('div', { class: 'hint', text: 'Meet ruis, licht, beweging en rood-aandeel en stelt Ruisonderdrukking + Verscherpen in.' }),
            el('div', { style: { marginTop: '6px' } },
              el('button', { class: 'btn primary', text: '🤖 Analyseer & pas toe…', onclick: () => VC.cmd.autoTune() }))
          ], false));
        }
      }
      body.append(this.sect('Beeld-fade', [s('Fade in (s)', 'vFadeIn', 0, 5, 0.1, 0), s('Fade uit (s)', 'vFadeOut', 0, 5, 0.1, 0)], false));
    },

    tabTitle(body, c) {
      const T = c.title;
      const mk = (cb) => (e) => this.edit((cc) => cb(cc, e.target.value), 'title');
      const text = el('textarea'); text.value = T.text; text.addEventListener('input', mk((cc, v) => { cc.title.text = v; cc.name = (v.split('\n')[0] || 'Titel').slice(0, 24); }));
      const text2 = el('input', { type: 'text', value: T.text2 || '' }); text2.addEventListener('input', mk((cc, v) => { cc.title.text2 = v; }));
      const style = el('select');
      [['basic', 'Basis'], ['bold', 'Bold Impact'], ['lower', 'Lower Third'], ['neon', 'Neon Pill'], ['outline', 'Outline'], ['cinema', 'Ondertitel'], ['credit', 'Credit']].forEach(([v, t]) => style.append(el('option', { value: v, text: t, selected: T.style === v })));
      style.addEventListener('change', mk((cc, v) => { cc.title.style = v; }));
      const col = el('input', { type: 'color', value: T.color || '#ffffff' }); col.addEventListener('input', mk((cc, v) => { cc.title.color = v; }));
      const anim = el('select');
      [['none', 'Geen'], ['pop', 'Pop'], ['slideup', 'Omhoog schuiven'], ['zoom', 'Inzoomen'], ['slideleft', 'Van links']].forEach(([v, t]) => anim.append(el('option', { value: v, text: t, selected: (T.anim || 'none') === v })));
      anim.addEventListener('change', mk((cc, v) => { cc.title.anim = v; }));
      body.append(this.sect('Tekst', [
        el('div', { class: 'row2' }, el('span', { class: 'lb', text: 'Tekst' }), text),
        el('div', { class: 'row2' }, el('span', { class: 'lb', text: 'Subtekst' }), text2),
        el('div', { class: 'row2' }, el('span', { class: 'lb', text: 'Stijl' }), style),
        el('div', { class: 'row2' }, el('span', { class: 'lb', text: 'Kleur' }), col),
        el('div', { class: 'row2' }, el('span', { class: 'lb', text: 'Animatie' }), anim),
        this.slider('Grootte (%)', 'title.size', 2, 30, 0.5, 9),
        this.slider('Positie X (%)', 'title.posX', -50, 50, 1, 0),
        this.slider('Positie Y (%)', 'title.posY', -50, 50, 1, 0)
      ]));
      body.append(this.sect('Animatie', [this.slider('Fade in (s)', 'vFadeIn', 0, 5, 0.1, 0), this.slider('Fade uit (s)', 'vFadeOut', 0, 5, 0.1, 0), this.slider('Dekking', 'opacity', 0, 100, 1, 100)]));
    },

    tabColor(body, c) {
      const P = VC.project;
      const tabs = el('div', { class: 'sub-tabs' });
      [['col', 'Kleur'], ['sat', 'Verzadiging'], ['exp', 'Belichting']].forEach(([k, lb]) =>
        tabs.append(el('button', { class: this._colorTab === k ? 'on' : '', text: lb, onclick: () => { this._colorTab = k; this.render(); } })));
      const rows = [tabs];
      const s = (l, p, a, b, st, d, ex) => this.slider(l, p, a, b, st, d, ex);
      if (this._colorTab === 'col') {
        RANGES.forEach((r, i) => { rows.push(s(r + ' tint', 'color.hue.' + i, 0, 360, 1, 0, { cls: 'hue' }), s(r + ' sterkte', 'color.amt.' + i, 0, 100, 1, 0)); });
      } else if (this._colorTab === 'sat') {
        RANGES.forEach((r, i) => rows.push(s(r, 'color.sat.' + i, -100, 100, 1, 0)));
      } else {
        RANGES.forEach((r, i) => rows.push(s(r, 'color.exp.' + i, -100, 100, 1, 0)));
      }
      body.append(this.sect('Kleurenbord', rows));
      body.append(this.sect('Verloop-kleuren & HD-strak', [
        s('🔴 Rood', 'color.ch.0', -50, 50, 1, 0),
        s('🟡 Geel / Oranje', 'color.ch.1', -50, 50, 1, 0),
        s('🟢 Groen / Cyaan', 'color.ch.2', -50, 50, 1, 0),
        s('🔵 Blauw', 'color.ch.3', -50, 50, 1, 0),
        s('🟣 Paars / Magenta', 'color.ch.4', -50, 50, 1, 0),
        s('✨ Strak verloop', 'color.deband', 0, 100, 1, 35)
      ]));
      body.append(this.sect('Witbalans, Contrast & Intensiteit', [
        s('Levendigheid', 'color.vibrance', -100, 100, 1, 0),
        s('Temperatuur', 'color.temp', -100, 100, 1, 0),
        s('Tint', 'color.tint', -100, 100, 1, 0),
        s('Contrast', 'color.contrast', -100, 100, 1, 0)
      ]));
      const lk = el('select');
      lk.append(el('option', { value: '', text: 'Kies een look…' }));
      VC.LOOKS.forEach((l, i) => lk.append(el('option', { value: i, text: l.name })));
      lk.addEventListener('change', () => { if (lk.value !== '') VC.cmd.applyLook(parseInt(lk.value, 10)); });
      body.append(el('div', { style: { padding: '8px 12px 0', display: 'flex', gap: '6px', flexWrap: 'wrap' } },
        el('button', { class: 'btn primary', text: '✨ Verbeter HD', onclick: () => VC.cmd.enhanceQuality(false) }),
        el('button', { class: 'btn', text: '🌙 Donker / Ruis', onclick: () => VC.cmd.enhanceQuality(true) }),
        el('button', { class: 'btn', text: '⚖️ Kleurbalans', onclick: () => VC.cmd.autoColor() })));
      body.append(this.sect('Looks', [el('div', { class: 'row2' }, el('span', { class: 'lb', text: 'Look' }), lk),
        el('button', { class: 'btn', text: 'Herstel kleur', onclick: () => { this.edit((cc) => { cc.color = VC.defaultColor(); }); this.render(); } })]));
    },

    tabAudio(body, c) {
      const s = (l, p, a, b, st, d) => this.slider(l, p, a, b, st, d);
      const mute = el('input', { type: 'checkbox' }); mute.checked = !!c.audioMuted;
      mute.addEventListener('change', () => this.edit((cc) => { cc.audioMuted = mute.checked; }));
      body.append(this.sect('Audio', [
        s('Volume (dB)', 'volume', -60, 12, 0.5, 0), s('Panorama', 'pan', -100, 100, 1, 0),
        el('div', { class: 'row2' }, el('span', { class: 'lb', text: 'Dempen' }), mute)
      ]));
      body.append(this.sect('Fades', [s('Fade in (s)', 'fadeIn', 0, 10, 0.1, 0), s('Fade uit (s)', 'fadeOut', 0, 10, 0.1, 0)]));
      const eqSel = el('select');
      eqSel.append(el('option', { value: '', text: 'Kies een preset…' }));
      [['Spraak (helder)', [-3, 2, 4]], ['Warm', [4, 1, -3]], ['Bas-boost', [8, 0, 0]], ['Telefoon', [-12, 6, -8]], ['Vlak', [0, 0, 0]]].forEach(([n, v]) => eqSel.append(el('option', { value: v.join(','), text: n })));
      eqSel.addEventListener('change', () => { if (!eqSel.value) return; const v = eqSel.value.split(',').map(Number); this.edit((cc) => { cc.eq = v.slice(); }); this.render(); });
      body.append(this.sect('Equalizer', [
        el('div', { class: 'row2' }, el('span', { class: 'lb', text: 'Preset' }), eqSel),
        s('Bas (dB)', 'eq.0', -12, 12, 0.5, 0), s('Midden (dB)', 'eq.1', -12, 12, 0.5, 0), s('Hoog (dB)', 'eq.2', -12, 12, 0.5, 0)
      ]));
      body.append(this.sect('Audioverbetering', [
        s('Ruisverwijdering', 'noiseRemoval', 0, 100, 1, 0),
        el('div', { class: 'hint', text: 'Filtert bromgeluid (laag) en sis (hoog). Hoger = sterkere filtering.' })
      ]));
      if (c.kind === 'video') body.append(el('div', { style: { padding: '8px 12px' } }, el('button', { class: 'btn', text: 'Scheid audio los (⇧⌘S)', onclick: () => VC.cmd.detachAudio() })));
    },

    tabInfo(body, c) {
      const P = VC.project, a = P.assets[c.assetId];
      body.append(this.sect('Clip-info', [el('dl', { class: 'info-grid' },
        el('dt', { text: 'Naam' }), el('dd', { text: c.name }),
        el('dt', { text: 'Type' }), el('dd', { text: c.kind }),
        el('dt', { text: 'Start' }), el('dd', { text: VC.fmtTC(c.start, P.fps) }),
        el('dt', { text: 'Duur' }), el('dd', { text: VC.fmtTC(c.duration, P.fps) }),
        el('dt', { text: 'Baan' }), el('dd', { text: c.lane === 0 ? 'Primaire storyline' : (c.lane > 0 ? 'Verbonden video ' + c.lane : 'Verbonden audio ' + (-c.lane)) }),
        a ? [el('dt', { text: 'Bron' }), el('dd', { text: `${a.name} (${a.width ? a.width + '×' + a.height : a.kind})` })] : null)]));
    }
  };
})();
