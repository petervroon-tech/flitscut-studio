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

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 1.0;

    this.exportDest = this.ctx.createMediaStreamDestination();

    // Connect chain: source -> highpass -> lowpass -> analyser -> gateGain -> compressor -> transitionGain -> masterGain
    this.source.connect(this.highpass);
    this.highpass.connect(this.lowpass);
    this.lowpass.connect(this.analyser);
    this.analyser.connect(this.gateGain);
    this.gateGain.connect(this.compressor);
    this.compressor.connect(this.transitionGain);
    this.transitionGain.connect(this.masterGain);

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

  getExportAudioTrack() {
    this.ensureInit();
    const tracks = this.exportDest.stream.getAudioTracks();
    return tracks.length > 0 ? tracks[0] : null;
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
