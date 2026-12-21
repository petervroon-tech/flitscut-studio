/**
 * Web Audio Noise Suppression Engine & Peak Detector
 * - High-pass filter (wind/rumble removal)
 * - Low-pass filter (hiss/static removal)
 * - Dynamic Noise Gate (silences background noise below dB threshold)
 * - Compressor (clarity & punch)
 * - Export stream routing + Waveform & Audio Peak detection
 */

export class AudioNoiseProcessor {
  constructor(videoEl) {
    this.videoEl = videoEl;
    this.ctx = null;
    this.source = null;
    this.exportDest = null;

    this.enabled = true;
    this.gateThresholdDb = -50;
    this.isGateOpen = true;

    // Background Music state ('none' | 'house' | 'trap' | 'concert' | 'lofi' | 'custom')
    this.musicMode = 'none';
    this.musicVolume = 0.55;
    this.musicEl = null;
    this.musicSource = null;
    this.musicGain = null;
    this.musicUrl = null;
    this._musicTimer = null;
    this._musicStep = 0;
    this._musicPlaying = false;

    this._timeData = new Float32Array(1024);
  }

  ensureInit() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();
    this.source = this.ctx.createMediaElementSource(this.videoEl);

    this.highpass = this.ctx.createBiquadFilter();
    this.highpass.type = 'highpass';
    this.highpass.frequency.value = 80;
    this.highpass.Q.value = 0.707;

    this.lowpass = this.ctx.createBiquadFilter();
    this.lowpass.type = 'lowpass';
    this.lowpass.frequency.value = 12000;
    this.lowpass.Q.value = 0.707;

    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -24;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.15;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;

    this.gateGain = this.ctx.createGain();
    this.gateGain.gain.value = 1.0;

    this.transitionGain = this.ctx.createGain();
    this.transitionGain.gain.value = 1.0;

    this.clipAudioGain = this.ctx.createGain();
    this.clipAudioGain.gain.value = 1.0;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 1.0;

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicVolume;
    this.musicGain.connect(this.masterGain);

    this.exportDest = this.ctx.createMediaStreamDestination();

    // Connect chain: source -> highpass -> lowpass -> analyser -> gateGain -> compressor -> transitionGain -> masterGain
    this.source.connect(this.highpass);
    this.highpass.connect(this.lowpass);
    this.lowpass.connect(this.analyser);
    this.analyser.connect(this.gateGain);
    this.gateGain.connect(this.compressor);
    this.compressor.connect(this.transitionGain);
    this.transitionGain.connect(this.clipAudioGain);
    this.clipAudioGain.connect(this.masterGain);

    this.masterGain.connect(this.ctx.destination);
    this.masterGain.connect(this.exportDest);
  }

  updateParams({ enabled, highpassHz, lowpassHz, gateDb, compression, volume }) {
    this.enabled = enabled;
    this.gateThresholdDb = gateDb;

    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    if (enabled) {
      this.highpass.frequency.setTargetAtTime(highpassHz, now, 0.02);
      this.lowpass.frequency.setTargetAtTime(lowpassHz, now, 0.02);
      const ratio = 1 + compression * 11; // 1:1 to 12:1
      this.compressor.ratio.setTargetAtTime(ratio, now, 0.02);
      this.compressor.threshold.setTargetAtTime(-10 - compression * 26, now, 0.02);
    } else {
      // Bypass filters
      this.highpass.frequency.setTargetAtTime(10, now, 0.02);
      this.lowpass.frequency.setTargetAtTime(22000, now, 0.02);
      this.compressor.ratio.setTargetAtTime(1, now, 0.02);
      this.gateGain.gain.setTargetAtTime(1.0, now, 0.02);
      this.isGateOpen = true;
    }

    this.masterGain.gain.setTargetAtTime(volume, now, 0.02);
  }

  /**
   * Call once per animation frame to update the dynamic noise gate
   * Returns true if gate is open, false if closed (muting background noise)
   */
  tickGate() {
    if (!this.ctx || !this.enabled) {
      this.isGateOpen = true;
      return true;
    }

    this.analyser.getFloatTimeDomainData(this._timeData);
    let sumSq = 0;
    for (let i = 0; i < this._timeData.length; i++) {
      const s = this._timeData[i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / this._timeData.length);
    const db = 20 * Math.log10(Math.max(rms, 1e-6));

    const now = this.ctx.currentTime;
    if (db >= this.gateThresholdDb) {
      this.gateGain.gain.setTargetAtTime(1.0, now, 0.012); // Smooth click-free attack
      this.isGateOpen = true;
    } else {
      this.gateGain.gain.setTargetAtTime(0.04, now, 0.08); // Smooth release
      this.isGateOpen = false;
    }
    return this.isGateOpen;
  }

  /**
   * Micro-fade out/in around seeks & clip transitions to eliminate audio clicks/pops
   */
  fadeOut(durationSec = 0.03) {
    if (!this.ctx || !this.transitionGain) return;
    const now = this.ctx.currentTime;
    this.transitionGain.gain.cancelScheduledValues(now);
    this.transitionGain.gain.setValueAtTime(this.transitionGain.gain.value, now);
    this.transitionGain.gain.linearRampToValueAtTime(0.0, now + durationSec);
  }

  fadeIn(durationSec = 0.045) {
    if (!this.ctx || !this.transitionGain) return;
    const now = this.ctx.currentTime;
    this.transitionGain.gain.cancelScheduledValues(now);
    this.transitionGain.gain.setValueAtTime(0.0, now);
    this.transitionGain.gain.linearRampToValueAtTime(1.0, now + durationSec);
  }

  /**
   * Per-segment timeline mute / fade-out control
   */
  setClipAudioGain(targetGain = 1.0) {
    if (!this.ctx || !this.clipAudioGain) return;
    const now = this.ctx.currentTime;
    this.clipAudioGain.gain.setTargetAtTime(Math.max(0, Math.min(1, targetGain)), now, 0.018);
  }

  getExportAudioTrack() {
    this.ensureInit();
    const tracks = this.exportDest.stream.getAudioTracks();
    return tracks.length > 0 ? tracks[0] : null;
  }

  setMusicFile(file) {
    this.ensureInit();
    if (!this.musicEl) {
      this.musicEl = document.createElement('audio');
      this.musicEl.loop = true;
      this.musicEl.crossOrigin = 'anonymous';
      this.musicSource = this.ctx.createMediaElementSource(this.musicEl);
      this.musicSource.connect(this.musicGain);
    }
    if (this.musicUrl) URL.revokeObjectURL(this.musicUrl);
    this.musicUrl = URL.createObjectURL(file);
    this.musicEl.src = this.musicUrl;
    this.musicEl.load();
    this.musicMode = 'custom';
  }

  setMusicConfig({ mode, volume }) {
    if (mode !== undefined) {
      const changed = this.musicMode !== mode;
      this.musicMode = mode;
      if (changed && this._musicPlaying) {
        this.stopMusic();
        this.startMusic();
      }
    }
    if (volume !== undefined) {
      this.musicVolume = volume;
      if (this.ctx && this.musicGain) {
        this.musicGain.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.03);
      }
    }
  }

  startMusic() {
    if (this.musicMode === 'none') {
      this.stopMusic();
      return;
    }
    this.ensureInit();
    this._musicPlaying = true;

    if (this.musicMode === 'custom') {
      if (this._musicTimer) {
        clearInterval(this._musicTimer);
        this._musicTimer = null;
      }
      if (this.musicEl && this.musicEl.src) {
        this.musicEl.play().catch(() => {});
      }
      return;
    }

    if (this.musicEl && !this.musicEl.paused) {
      this.musicEl.pause();
    }
    if (this._musicTimer) return;

    const bpms = { house: 126, trap: 138, concert: 120, lofi: 85 };
    const bpm = bpms[this.musicMode] || 124;
    const stepMs = (60 / bpm / 2) * 1000; // 8th-note grid

    this._triggerMusicStep();
    this._musicTimer = setInterval(() => this._triggerMusicStep(), stepMs);
  }

  stopMusic() {
    this._musicPlaying = false;
    if (this._musicTimer) {
      clearInterval(this._musicTimer);
      this._musicTimer = null;
    }
    if (this.musicEl && !this.musicEl.paused) {
      this.musicEl.pause();
    }
  }

  _triggerMusicStep() {
    if (!this.ctx || !this.musicGain || this.musicMode === 'none' || this.musicMode === 'custom') return;
    const t = this.ctx.currentTime + 0.01;
    const step = this._musicStep % 16;
    this._musicStep++;

    const mode = this.musicMode;
    // Kick patterns
    const kickSteps = mode === 'house' ? [0, 2, 4, 6, 8, 10, 12, 14]
      : mode === 'trap' ? [0, 3, 6, 10, 12]
      : mode === 'concert' ? [0, 2, 4, 6, 8, 10, 12, 14]
      : [0, 6, 8, 14];
    if (kickSteps.includes(step)) {
      this._playKick(t, mode === 'trap' ? 115 : 135, mode === 'lofi' ? 0.35 : 0.65);
    }

    // Snare / Clap
    const snareSteps = mode === 'trap' ? [4, 12] : [2, 6, 10, 14];
    if (mode !== 'house' && snareSteps.includes(step)) {
      this._playSnare(t, mode === 'lofi' ? 0.14 : 0.28);
    } else if (mode === 'house' && (step === 2 || step === 6 || step === 10 || step === 14)) {
      this._playSnare(t, 0.2);
    }

    // Hi-hat
    if (mode === 'house' && step % 2 === 1) {
      this._playHat(t, 0.12);
    } else if (mode === 'trap') {
      this._playHat(t, step % 2 === 0 ? 0.11 : 0.07);
    } else if (mode === 'concert' && step % 2 === 1) {
      this._playHat(t, 0.1);
    } else if (mode === 'lofi' && step % 2 === 0) {
      this._playHat(t, 0.05);
    }

    // Bass & Chord stabs
    const roots = mode === 'trap' ? [55, 55, 65.41, 49] : mode === 'lofi' ? [110, 98, 87.31, 98] : [65.41, 73.42, 82.41, 73.42];
    const barIdx = Math.floor(this._musicStep / 16) % roots.length;
    const root = roots[barIdx];

    if (step === 0 || step === 4 || step === 8 || step === 12) {
      this._playBass(t, root, mode === 'trap' ? 0.28 : 0.22);
    }
    if (step === 0 || step === 6 || step === 12) {
      const chordFreqs = [root * 4, root * 5, root * 6];
      this._playChord(t, chordFreqs, mode === 'lofi' ? 0.08 : 0.1, mode === 'lofi' ? 0.45 : 0.2);
    }
  }

  _playKick(t, startFreq, vol) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  _playSnare(t, vol) {
    const len = Math.floor(this.ctx.sampleRate * 0.12);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1100;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.musicGain);
    src.start(t);
  }

  _playHat(t, vol) {
    const len = Math.floor(this.ctx.sampleRate * 0.04);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6500;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.musicGain);
    src.start(t);
  }

  _playBass(t, freq, vol) {
    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(280, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + 0.27);
  }

  _playChord(t, freqs, vol, dur) {
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1600, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    lp.connect(g);
    g.connect(this.musicGain);
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.connect(lp);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }
  }

  /**
   * Decode audio from a video File/Blob to compute waveform bars & beat peaks
   */
  async analyzeAudioBuffer(blob) {
    // Prevent OOM on mobile/iPad/iPhone for large 5-min+ video files
    const MAX_DECODE_BYTES = 50 * 1024 * 1024;
    if (blob.size > MAX_DECODE_BYTES) {
      return { waveform: null, peaks: [], duration: 0, skippedLargeFile: true };
    }
    try {
      const arrayBuf = await blob.arrayBuffer();
      const tempCtx = new (window.AudioContext || window.webkitAudioContext)();
      const audioBuf = await tempCtx.decodeAudioData(arrayBuf);
      const data = audioBuf.getChannelData(0);
      const duration = audioBuf.duration;

      // 1. Waveform peaks (240 buckets)
      const buckets = 240;
      const step = Math.max(1, Math.floor(data.length / buckets));
      const waveform = new Float32Array(buckets);
      for (let i = 0; i < buckets; i++) {
        let max = 0;
        const start = i * step;
        const end = Math.min(data.length, start + step);
        for (let j = start; j < end; j++) {
          const v = Math.abs(data[j]);
          if (v > max) max = v;
        }
        waveform[i] = max;
      }

      // 2. Beat / Peak detection (20ms windows)
      const winSize = Math.floor(audioBuf.sampleRate * 0.02);
      const energies = [];
      for (let i = 0; i < data.length; i += winSize) {
        let e = 0;
        const end = Math.min(data.length, i + winSize);
        for (let j = i; j < end; j++) {
          e += data[j] * data[j];
        }
        energies.push(Math.sqrt(e / (end - i)));
      }

      // Local average energy comparison
      const peaks = [];
      const minGapSec = 0.25;
      let lastPeak = -1;
      for (let i = 4; i < energies.length - 4; i++) {
        let localAvg = 0;
        for (let k = -4; k <= 4; k++) localAvg += energies[i + k];
        localAvg /= 9;

        if (energies[i] > localAvg * 1.65 && energies[i] > 0.06) {
          const t = (i * winSize) / audioBuf.sampleRate;
          if (t - lastPeak >= minGapSec) {
            peaks.push(Number(t.toFixed(2)));
            lastPeak = t;
          }
        }
      }

      await tempCtx.close();
      return { waveform, peaks, duration };
    } catch (err) {
      console.warn('Audio analyse niet beschikbaar voor dit bestand:', err);
      return { waveform: null, peaks: [], duration: 0 };
    }
  }
}
