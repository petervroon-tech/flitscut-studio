/* VroonCut Pro — audio-engine (WebAudio) */
(function () {
  'use strict';
  const VC = window.VC = window.VC || {};

  VC.Audio = {
    ctx: null, master: null, comp: null, analyser: null, dest: null, _buf: null,

    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        const ctx = this.ctx = new AC();
        this.master = ctx.createGain();
        this.comp = ctx.createDynamicsCompressor();
        this.comp.threshold.value = -4; this.comp.knee.value = 6; this.comp.ratio.value = 14;
        this.comp.attack.value = 0.003; this.comp.release.value = 0.12;
        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 1024;
        this.dest = ctx.createMediaStreamDestination();
        this.master.connect(this.comp);
        this.comp.connect(ctx.destination);
        this.comp.connect(this.dest);
        this.comp.connect(this.analyser);
        this._buf = new Float32Array(this.analyser.fftSize);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    },

    /** Maakt de keten voor een mediaelement: src → highpass → lowpass → gain → pan → master */
    chain(el) {
      const ctx = this.ensure();
      if (!ctx) return null;
      const src = ctx.createMediaElementSource(el);
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 10; hp.Q.value = 0.7;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 22000; lp.Q.value = 0.7;
      const eqLow = ctx.createBiquadFilter(); eqLow.type = 'lowshelf'; eqLow.frequency.value = 120; eqLow.gain.value = 0;
      const eqMid = ctx.createBiquadFilter(); eqMid.type = 'peaking'; eqMid.frequency.value = 1200; eqMid.Q.value = 0.9; eqMid.gain.value = 0;
      const eqHigh = ctx.createBiquadFilter(); eqHigh.type = 'highshelf'; eqHigh.frequency.value = 6000; eqHigh.gain.value = 0;
      const gain = ctx.createGain(); gain.gain.value = 0;
      let pan = null;
      if (ctx.createStereoPanner) pan = ctx.createStereoPanner();
      src.connect(hp); hp.connect(lp); lp.connect(eqLow); eqLow.connect(eqMid); eqMid.connect(eqHigh); eqHigh.connect(gain);
      if (pan) { gain.connect(pan); pan.connect(this.master); } else gain.connect(this.master);
      return { src, hp, lp, eqLow, eqMid, eqHigh, gain, pan };
    },

    /** Niveau 0..1 (RMS) voor de meter. */
    level() {
      if (!this.analyser) return 0;
      this.analyser.getFloatTimeDomainData(this._buf);
      let s = 0;
      for (let i = 0; i < this._buf.length; i++) s += this._buf[i] * this._buf[i];
      const rms = Math.sqrt(s / this._buf.length);
      const db = 20 * Math.log10(Math.max(rms, 1e-5));
      return VC.clamp((db + 60) / 60, 0, 1);
    }
  };
})();
