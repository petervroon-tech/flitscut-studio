/* VroonCut Pro — viewer (voorbeeld, transport, timecode, drag-transform) */
(function () {
  'use strict';
  const VC = window.VC = window.VC || {};
  const S = VC.state;

  VC.Viewer = {
    init() {
      this.canvas = VC.$('#glCanvas');
      this.wrap = VC.$('#canvasWrap');
      this.stage = VC.$('#viewerStage');
      this.tc = VC.$('#timecode');
      const z = VC.$('#viewerZoom');
      z.addEventListener('change', () => this.fit());
      VC.$('#optSafe').addEventListener('change', (e) => { S.safe = e.target.checked; document.body.classList.toggle('safe', S.safe); });
      VC.$('#tPlay').addEventListener('click', () => VC.cmd.playPause());
      VC.$('#tPrev').addEventListener('click', () => VC.cmd.stepFrames(-1));
      VC.$('#tNext').addEventListener('click', () => VC.cmd.stepFrames(1));
      VC.$('#tGoStart').addEventListener('click', () => VC.cmd.goStart());
      VC.$('#tGoEnd').addEventListener('click', () => VC.cmd.goEnd());
      VC.$('#tLoop').addEventListener('click', () => VC.cmd.toggleLoop());
      VC.$('#tSnap').addEventListener('click', () => VC.cmd.snapshotPhoto());
      if (window.ResizeObserver) new ResizeObserver(() => this.fit()).observe(this.stage);
      VC.bus.on('layout', () => this.fit());
      VC.bus.on('transport', () => this.updateTransport());
      VC.bus.on('selection', () => this.updateMeta());
      VC.bus.on('project', () => { this.updateMeta(); this.fit(); });
      VC.bus.on('assets', () => this.updateMeta());
      this._bindDrag();
      this.updateMeta(); this.fit();
    },

    fit() {
      const P = VC.project;
      const r = this.stage.getBoundingClientRect();
      const aw = Math.max(40, r.width - 22), ah = Math.max(40, r.height - 22);
      const mode = VC.$('#viewerZoom').value;
      let s = Math.min(aw / P.width, ah / P.height);
      if (mode !== 'fit') s = parseFloat(mode) / 100 * Math.min(1, 1);
      this.wrap.style.width = Math.round(P.width * s) + 'px';
      this.wrap.style.height = Math.round(P.height * s) + 'px';
    },

    updateTransport() {
      const e = VC.engine;
      VC.$('#tPlay').textContent = e.playing ? '❚❚' : '▶';
      VC.$('#tLoop').classList.toggle('on', e.loop);
    },

    updateMeta() {
      const P = VC.project, e = VC.engine;
      const has = Object.keys(P.assets).length > 0 || P.clips.length > 0;
      document.body.classList.toggle('has-media', has);
      if (e && e.mode === 'asset') {
        const a = P.assets[S.selAsset];
        VC.$('#viewerCtx').textContent = 'Media';
        VC.$('#viewerName').textContent = a ? a.name : '';
      } else {
        VC.$('#viewerCtx').textContent = 'Project';
        VC.$('#viewerName').textContent = P.name;
      }
      VC.$('#vfFormat').textContent = `${P.width}×${P.height} · ${P.fps}p`;
      VC.$('#projTitle').textContent = P.name;
    },

    frame(vt) {
      const P = VC.engine.project;
      this.tc.textContent = VC.fmtTC(vt, P.fps);
    },

    /** Sleep in het voorbeeld om de geselecteerde clip te verplaatsen. */
    _bindDrag() {
      this.canvas.addEventListener('pointerdown', (e) => {
        if (S.tool !== 'select' && S.tool !== 'trim') return;
        const clips = VC.selClips().filter((c) => c.kind !== 'audio');
        if (clips.length !== 1 || VC.engine.mode !== 'timeline') return;
        const c = clips[0];
        const r = this.canvas.getBoundingClientRect();
        const k = VC.project.width / r.width;
        const x0 = e.clientX, y0 = e.clientY, px = c.posX, py = c.posY;
        const mv = (ev) => {
          const nx = px + (ev.clientX - x0) * k, ny = py - (ev.clientY - y0) * k;
          VC.Inspector._self = true;
          VC.project.setProps([c.id], (cc) => { cc.posX = Math.round(nx); cc.posY = Math.round(ny); }, 'vdrag' + c.id);
          VC.Inspector._self = false;
        };
        const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); VC.Inspector.render(); };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
        e.preventDefault();
      });
    }
  };
})();
