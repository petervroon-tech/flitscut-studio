/* VroonCut Pro — opstarten */
(function () {
  'use strict';
  const VC = window.VC = window.VC || {};
  const S = VC.state;

  function boot() {
    VC.Media.host = VC.$('#vcPool');
    const project = VC.project = new VC.Project();
    project.onChange = () => { if (VC.engine) VC.engine.dirty = true; VC.bus.emit('project'); };
    VC.engine = new VC.Engine(project, VC.$('#glCanvas'), VC.$('#vcPool'));
    const eng = VC.engine;

    VC.$('#verTag').textContent = 'v' + (window.VC_BUILD || '1.0');
    VC.$('#btnReload').addEventListener('click', async () => {
      try { if (window.caches) { (await caches.keys()).forEach((k) => caches.delete(k)); } } catch (e) { /* */ }
      location.replace(location.pathname + '?v=' + Date.now());
    });
    VC.Panels.init();
    VC.Menu.build(VC.menuDefs());
    VC.Browser.init();
    VC.Viewer.init();
    VC.Inspector.init();
    VC.Timeline.init();
    VC.Keys.init();

    // midbalk
    VC.$('#eAppend').addEventListener('click', () => VC.cmd.append());
    VC.$('#eInsert').addEventListener('click', () => VC.cmd.insert());
    VC.$('#eConnect').addEventListener('click', () => VC.cmd.connect());
    VC.$('#eOverwrite').addEventListener('click', () => VC.cmd.overwrite());
    VC.$$('#tools button').forEach((b) => b.addEventListener('click', () => VC.cmd.setTool(b.dataset.tool)));
    VC.$('#oSkim').addEventListener('click', () => VC.cmd.toggleSkim());
    VC.$('#oSnap').addEventListener('click', () => VC.cmd.toggleSnap());
    VC.$('#oUndo').addEventListener('click', () => VC.cmd.undo());
    VC.$('#oRedo').addEventListener('click', () => VC.cmd.redo());
    VC.$('#btnShare').addEventListener('click', () => VC.cmd.share());
    VC.$('#zIn').addEventListener('click', () => VC.cmd.zoomIn());
    VC.$('#zOut').addEventListener('click', () => VC.cmd.zoomOut());
    VC.$('#zFit').addEventListener('click', () => VC.cmd.zoomFit());
    VC.$('#zoomSlider').addEventListener('input', (e) => VC.Timeline.setPps(2 * Math.pow(300, e.target.value / 100)));
    VC.$('#oSkim').classList.add('on');
    VC.$('#oSnap').classList.add('on');
    VC.$('#zoomSlider').value = Math.round(Math.log(S.pps / 2) / Math.log(300) * 100);

    // bestanden
    const si = VC.$('#srtInput');
    si.addEventListener('change', () => { if (si.files[0]) VC.cmd.importSRTFile(si.files[0]); si.value = ''; });
    const fi = VC.$('#fileInput');
    fi.addEventListener('change', () => { VC.cmd.importFiles(fi.files); fi.value = ''; });
    ['dragover', 'drop'].forEach((ev) => window.addEventListener(ev, (e) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
      e.preventDefault();
      if (ev === 'drop') VC.cmd.importFiles(e.dataTransfer.files);
    }));

    // frame-updates
    eng.onFrame = (vt) => {
      VC.Viewer.frame(vt);
      VC.Timeline.updatePlayhead();
      VC.Inspector.tick();
    };
    const meter = VC.$('#meter i');
    (function loop() {
      meter.style.height = (eng.playing ? VC.Audio.level() * 100 : 0) + '%';
      requestAnimationFrame(loop);
    })();
    VC.bus.on('ended', () => { VC.Viewer.updateTransport(); });
    VC.bus.on('transport', () => VC.Timeline.updatePlayhead());

    VC.cmd.setTool('select');
    VC.Viewer.updateTransport();
    VC.Timeline.setPps(S.pps);

    // startscherm = eerste gebruikersgebaar (ontgrendelt audio/video)
    const splash = VC.$('#splash');
    const start = () => {
      eng.unlock();
      splash.classList.add('gone');
      VC.toast('Welkom bij VroonCut Pro, @Vroonphoto — importeer media om te beginnen', 3800);
    };
    VC.$('#splashStart').addEventListener('click', start);
    window.addEventListener('pointerdown', () => { if (VC.Audio.ctx && VC.Audio.ctx.state === 'suspended') VC.Audio.ctx.resume(); }, { passive: true });

    // handige debug/test-hook
    window.addEventListener('error', (e) => console.log('[VC ERROR] ' + e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno));
    window.addEventListener('unhandledrejection', (e) => console.log('[VC REJECT] ' + (e.reason && e.reason.message || e.reason)));

    if (/[?&]selftest/.test(location.search)) { splash.classList.add('gone'); const s = document.createElement('script'); s.src = 'js/selftest.js'; document.body.appendChild(s); }
    if (/[?&]nosplash/.test(location.search)) splash.classList.add('gone');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
