import { WebGLVideoProcessor } from './webgl-processor.js';
import { AudioNoiseProcessor } from './audio-processor.js';
import { generateDemoVideoBlob } from './demo-generator.js';

const PRESETS = {
  flitsend: {
    spatialDenoise: 0.25,
    temporalDenoise: 0.15,
    sharpen: 0.45,
    flashIntensity: 0.85,
    zoomPunch: 0.65,
    rgbSplit: 0.65,
    shake: 0.45,
    effectDecay: 0.24,
    saturation: 1.32,
    contrast: 1.18,
    bloom: 0.35,
    audioDenoiseEnabled: true,
    audioHighpass: 80,
    audioLowpass: 14000,
    audioGate: -52,
    audioCompression: 0.55
  },
  ruisvrij: {
    spatialDenoise: 0.65,
    temporalDenoise: 0.45,
    sharpen: 0.38,
    flashIntensity: 0.0,
    zoomPunch: 0.0,
    rgbSplit: 0.0,
    shake: 0.0,
    effectDecay: 0.28,
    saturation: 1.05,
    contrast: 1.05,
    bloom: 0.0,
    audioDenoiseEnabled: true,
    audioHighpass: 110,
    audioLowpass: 9500,
    audioGate: -44,
    audioCompression: 0.4
  },
  strobe: {
    spatialDenoise: 0.2,
    temporalDenoise: 0.0,
    sharpen: 0.5,
    flashIntensity: 1.25,
    zoomPunch: 0.85,
    rgbSplit: 0.9,
    shake: 0.7,
    effectDecay: 0.16,
    saturation: 1.45,
    contrast: 1.28,
    bloom: 0.55,
    audioDenoiseEnabled: true,
    audioHighpass: 60,
    audioLowpass: 16000,
    audioGate: -58,
    audioCompression: 0.65
  },
  vlog: {
    spatialDenoise: 0.45,
    temporalDenoise: 0.3,
    sharpen: 0.3,
    flashIntensity: 0.3,
    zoomPunch: 0.2,
    rgbSplit: 0.0,
    shake: 0.0,
    effectDecay: 0.25,
    saturation: 1.12,
    contrast: 1.08,
    bloom: 0.12,
    audioDenoiseEnabled: true,
    audioHighpass: 130,
    audioLowpass: 10500,
    audioGate: -42,
    audioCompression: 0.6
  },
  reset: {
    spatialDenoise: 0.0,
    temporalDenoise: 0.0,
    sharpen: 0.0,
    flashIntensity: 0.6,
    zoomPunch: 0.35,
    rgbSplit: 0.4,
    shake: 0.25,
    effectDecay: 0.28,
    saturation: 1.15,
    contrast: 1.08,
    bloom: 0.2,
    audioDenoiseEnabled: true,
    audioHighpass: 80,
    audioLowpass: 12000,
    audioGate: -50,
    audioCompression: 0.3
  }
};

class FlitsCutApp {
  constructor() {
    this.video = document.getElementById('sourceVideo');
    this.canvas = document.getElementById('previewCanvas');
    this.glProcessor = new WebGLVideoProcessor(this.canvas);
    this.audioProcessor = new AudioNoiseProcessor(this.video);

    this.isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    this.needsRender = true;
    this.hasVideo = false;
    this.duration = 0;
    this.flashMarkers = [];
    this.detectedPeaks = [];
    this.waveform = null;
    this.videoUrl = null;
    this.isExporting = false;
    this.exportRecorder = null;
    this.exportCancelled = false;

    this.state = {
      ...PRESETS.reset,
      bpm: 128,
      playbackSpeed: 1.0,
      trimIn: 0.0,
      trimOut: 1.0,
      volume: 1.0,
      compare: false,
      splitX: 0.5,
      loop: true
    };

    this._bindElements();
    this._bindEvents();
    this._syncUI();
    this._startRenderLoop();
  }

  _bindElements() {
    this.el = {
      emptyState: document.getElementById('emptyState'),
      canvasStage: document.getElementById('canvasStage'),
      compareDivider: document.getElementById('compareDivider'),
      toggleCompare: document.getElementById('toggleCompare'),
      toggleLoop: document.getElementById('toggleLoop'),
      masterVolume: document.getElementById('masterVolume'),

      badgeResolution: document.getElementById('badgeResolution'),
      badgeDenoise: document.getElementById('badgeDenoise'),
      badgeFlash: document.getElementById('badgeFlash'),
      gateStatus: document.getElementById('gateStatus'),

      btnPlayPause: document.getElementById('btnPlayPause'),
      btnStop: document.getElementById('btnStop'),
      btnAddMarker: document.getElementById('btnAddMarker'),
      btnExport: document.getElementById('btnExport'),
      btnDemo: document.getElementById('btnDemo'),
      btnDemoEmpty: document.getElementById('btnDemoEmpty'),
      fileInput: document.getElementById('fileInput'),
      timecode: document.getElementById('timecode'),

      btnAutoBpm: document.getElementById('btnAutoBpm'),
      btnDetectBeats: document.getElementById('btnDetectBeats'),
      btnClearMarkers: document.getElementById('btnClearMarkers'),
      markerCount: document.getElementById('markerCount'),

      timelineWrapper: document.getElementById('timelineWrapper'),
      waveformCanvas: document.getElementById('waveformCanvas'),
      markersLayer: document.getElementById('markersLayer'),
      playhead: document.getElementById('playhead'),
      trimOverlayLeft: document.getElementById('trimOverlayLeft'),
      trimOverlayRight: document.getElementById('trimOverlayRight'),

      exportOverlay: document.getElementById('exportOverlay'),
      exportProgressBar: document.getElementById('exportProgressBar'),
      exportStatusText: document.getElementById('exportStatusText'),
      btnCancelExport: document.getElementById('btnCancelExport')
    };
  }

  _bindEvents() {
    // Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
      });
    });

    // Presets
    document.querySelectorAll('.chip[data-preset]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const key = chip.dataset.preset;
        Object.assign(this.state, PRESETS[key]);
        document.querySelectorAll('.chip[data-preset]').forEach((c) => c.classList.remove('active'));
        if (key !== 'reset') chip.classList.add('active');
        this._syncUI();
        this._updateAudioParams();
      });
    });

    // Sliders mapping
    const sliders = [
      ['spatialDenoise', 'valSpatialDenoise', (v) => `${Math.round(v * 100)}%`],
      ['temporalDenoise', 'valTemporalDenoise', (v) => `${Math.round(v * 100)}%`],
      ['sharpen', 'valSharpen', (v) => `${Math.round(v * 100)}%`],
      ['audioHighpass', 'valHighpass', (v) => `${Math.round(v)} Hz`],
      ['audioLowpass', 'valLowpass', (v) => `${Math.round(v)} Hz`],
      ['audioGate', 'valNoiseGate', (v) => `${Math.round(v)} dB`],
      ['audioCompression', 'valCompression', (v) => `${Math.round(v * 100)}%`],
      ['flashIntensity', 'valFlashIntensity', (v) => `${Math.round(v * 100)}%`],
      ['zoomPunch', 'valZoomPunch', (v) => `${Math.round(v * 100)}%`],
      ['rgbSplit', 'valRgbSplit', (v) => `${Math.round(v * 100)}%`],
      ['shake', 'valShake', (v) => `${Math.round(v * 100)}%`],
      ['effectDecay', 'valDecay', (v) => `${v.toFixed(2)}s`],
      ['saturation', 'valSaturation', (v) => `${Math.round(v * 100)}%`],
      ['contrast', 'valContrast', (v) => `${Math.round(v * 100)}%`],
      ['bloom', 'valBloom', (v) => `${Math.round(v * 100)}%`],
      ['bpmInput', 'valBpm', (v) => `${Math.round(v)} BPM`, 'bpm'],
      ['playbackSpeed', 'valSpeed', (v) => `${v.toFixed(2)}x`],
      ['trimIn', 'valTrimIn', (v) => `${(v * this.duration).toFixed(2)}s`],
      ['trimOut', 'valTrimOut', (v) => `${Math.round(v * 100)}%`]
    ];

    for (const [id, labelId, fmt, stateKey] of sliders) {
      const input = document.getElementById(id);
      const label = document.getElementById(labelId);
      const key = stateKey || id;
      input.addEventListener('input', () => {
        let val = parseFloat(input.value);
        if (key === 'trimIn' && val >= this.state.trimOut - 0.02) {
          val = Math.max(0, this.state.trimOut - 0.02);
          input.value = val;
        }
        if (key === 'trimOut' && val <= this.state.trimIn + 0.02) {
          val = Math.min(1, this.state.trimIn + 0.02);
          input.value = val;
        }
        this.state[key] = val;
        label.textContent = fmt(val);

        if (key === 'playbackSpeed') {
          this.video.playbackRate = val;
        }
        if (key === 'trimIn' || key === 'trimOut') {
          this._updateTrimOverlays();
        }
        this._updateAudioParams();
        this._updateBadges();
        this.needsRender = true;
      });
    }

    document.getElementById('audioDenoiseEnabled').addEventListener('change', (e) => {
      this.state.audioDenoiseEnabled = e.target.checked;
      this._updateAudioParams();
      this._updateBadges();
    });

    this.el.masterVolume.addEventListener('input', (e) => {
      this.state.volume = parseFloat(e.target.value);
      this._updateAudioParams();
    });

    this.el.toggleLoop.addEventListener('change', (e) => {
      this.state.loop = e.target.checked;
    });

    // Compare split-screen
    this.el.toggleCompare.addEventListener('change', (e) => {
      this.state.compare = e.target.checked;
      this.el.compareDivider.style.display = this.state.compare ? 'block' : 'none';
      this.needsRender = true;
    });

    let draggingSplit = false;
    this.el.compareDivider.addEventListener('pointerdown', (e) => {
      draggingSplit = true;
      e.preventDefault();
    });
    window.addEventListener('pointermove', (e) => {
      if (!draggingSplit) return;
      const rect = this.el.canvasStage.getBoundingClientRect();
      const x = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
      this.state.splitX = x;
      this.el.compareDivider.style.left = `${x * 100}%`;
      this.needsRender = true;
    });
    window.addEventListener('pointerup', () => {
      draggingSplit = false;
    });
    window.addEventListener('pointercancel', () => {
      draggingSplit = false;
    });

    // File open & Drag/Drop
    this.el.fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        this.loadVideoBlob(e.target.files[0]);
        e.target.value = '';
      }
    });

    this.el.canvasStage.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.el.canvasStage.style.borderColor = '#6366f1';
    });
    this.el.canvasStage.addEventListener('dragleave', () => {
      this.el.canvasStage.style.borderColor = '';
    });
    this.el.canvasStage.addEventListener('drop', (e) => {
      e.preventDefault();
      this.el.canvasStage.style.borderColor = '';
      const file = e.dataTransfer.files?.[0];
      if (file && file.type.startsWith('video/')) {
        this.loadVideoBlob(file);
      }
    });

    // Demo Clip
    const runDemo = async () => {
      this.el.btnDemo.disabled = true;
      this.el.btnDemoEmpty.disabled = true;
      this.el.btnDemo.textContent = '⏳ Demo maken...';
      try {
        const blob = await generateDemoVideoBlob();
        await this.loadVideoBlob(blob);
        // Auto-place beat markers & apply Flitsend preset for instant wow
        this._generateBpmMarkers(120);
      } finally {
        this.el.btnDemo.disabled = false;
        this.el.btnDemoEmpty.disabled = false;
        this.el.btnDemo.textContent = '🎬 Demo Clip';
      }
    };
    this.el.btnDemo.addEventListener('click', runDemo);
    this.el.btnDemoEmpty.addEventListener('click', runDemo);

    // Playback controls
    this.el.btnPlayPause.addEventListener('click', () => this.togglePlay());
    this.el.btnStop.addEventListener('click', () => {
      this.video.pause();
      this.video.currentTime = this.state.trimIn * this.duration;
      this.glProcessor.resetTemporal();
      this._updatePlayhead();
    });

    this.el.btnAddMarker.addEventListener('click', () => {
      if (!this.hasVideo) return;
      this.addFlashMarker(this.video.currentTime);
    });

    // Marker generators
    this.el.btnAutoBpm.addEventListener('click', () => {
      this._generateBpmMarkers(this.state.bpm);
    });

    this.el.btnDetectBeats.addEventListener('click', () => {
      if (this.detectedPeaks.length > 0) {
        this.flashMarkers = [...this.detectedPeaks];
        this._renderMarkers();
      } else {
        this._generateBpmMarkers(this.state.bpm);
      }
    });

    this.el.btnClearMarkers.addEventListener('click', () => {
      this.flashMarkers = [];
      this._renderMarkers();
    });

    // Timeline click & double-click
    this.el.timelineWrapper.addEventListener('click', (e) => {
      if (!this.hasVideo || e.target.classList.contains('flash-marker')) return;
      const rect = this.el.timelineWrapper.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      this.video.currentTime = ratio * this.duration;
      this.glProcessor.resetTemporal();
      this._updatePlayhead();
    });

    this.el.timelineWrapper.addEventListener('dblclick', (e) => {
      if (!this.hasVideo) return;
      const rect = this.el.timelineWrapper.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      this.addFlashMarker(ratio * this.duration);
    });

    // Video events
    this.video.addEventListener('play', () => {
      this.audioProcessor.ensureInit();
      this.el.btnPlayPause.textContent = '⏸';
    });
    this.video.addEventListener('pause', () => {
      this.el.btnPlayPause.textContent = '▶';
    });

    // Export
    this.el.btnExport.addEventListener('click', () => this.exportVideo());
    this.el.btnCancelExport.addEventListener('click', () => {
      this.exportCancelled = true;
      if (this.exportRecorder && this.exportRecorder.state !== 'inactive') {
        this.exportRecorder.stop();
      }
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (!this.hasVideo || e.target.tagName === 'INPUT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        this.togglePlay();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        this.addFlashMarker(this.video.currentTime);
      } else if (e.key.toLowerCase() === 'c') {
        this.el.toggleCompare.checked = !this.el.toggleCompare.checked;
        this.el.toggleCompare.dispatchEvent(new Event('change'));
      } else if (e.code === 'ArrowLeft') {
        this.video.currentTime = Math.max(0, this.video.currentTime - 0.5);
      } else if (e.code === 'ArrowRight') {
        this.video.currentTime = Math.min(this.duration, this.video.currentTime + 0.5);
      }
    });

    window.addEventListener('resize', () => this._drawWaveform());
  }

  async loadVideoBlob(blob) {
    try {
      this.el.badgeResolution.textContent = 'Video laden...';
      if (this.videoUrl) URL.revokeObjectURL(this.videoUrl);
      this.videoUrl = URL.createObjectURL(blob);
      this.video.src = this.videoUrl;
      this.video.load();

      await new Promise((resolve, reject) => {
        const onMeta = () => {
          cleanup();
          resolve();
        };
        const onErr = () => {
          cleanup();
          reject(new Error('Videoformaat of codec wordt niet ondersteund door deze browser.'));
        };
        const cleanup = () => {
          this.video.removeEventListener('loadedmetadata', onMeta);
          this.video.removeEventListener('error', onErr);
        };
        this.video.addEventListener('loadedmetadata', onMeta);
        this.video.addEventListener('error', onErr);
      });

      this.hasVideo = true;
      this.duration = this.video.duration || 1;
      this.state.trimIn = 0;
      this.state.trimOut = 1;
      this.flashMarkers = [];

      const applyResolution = () => {
        let vw = this.video.videoWidth || 1280;
        let vh = this.video.videoHeight || 720;
        // iOS/iPadOS Safari has strict GPU/Jetsam memory limits: cap to 960px on iOS, 1920px on desktop
        const maxDim = this.isIOS ? 960 : 1920;
        if (vw > maxDim || vh > maxDim) {
          const scale = maxDim / Math.max(vw, vh);
          vw = Math.round(vw * scale);
          vh = Math.round(vh * scale);
        }
        this.glProcessor.resize(vw, vh);
        this.el.badgeResolution.textContent = `${vw}×${vh} • ${this.duration.toFixed(1)}s`;
        this.needsRender = true;
      };

      applyResolution();
      this.video.addEventListener('loadeddata', applyResolution, { once: true });
      this.video.addEventListener('seeked', () => { this.needsRender = true; });

      this.el.emptyState.style.display = 'none';
      this.el.btnPlayPause.disabled = false;
      this.el.btnStop.disabled = false;
      this.el.btnAddMarker.disabled = false;
      this.el.btnExport.disabled = false;
      this.el.btnAutoBpm.disabled = false;
      this.el.btnDetectBeats.disabled = false;
      this.el.btnClearMarkers.disabled = false;

      this._syncUI();
      this._updateTrimOverlays();
      this._renderMarkers();
      this._updateBadges();

      // Decode waveform & peaks in background (skipped automatically if >50 MB to prevent OOM)
      this.waveform = null;
      this.detectedPeaks = [];
      this._drawWaveform();

      const analysis = await this.audioProcessor.analyzeAudioBuffer(blob);
      this.waveform = analysis.waveform;
      this.detectedPeaks = analysis.peaks;
      this._drawWaveform();

      if (!this.isIOS) {
        this.video.currentTime = 0.01;
      }
      this.needsRender = true;
    } catch (err) {
      console.error(err);
      this.el.badgeResolution.textContent = 'Fout bij laden';
      alert('Kon deze video niet openen: ' + (err.message || 'onbekende fout'));
    }
  }

  togglePlay() {
    if (!this.hasVideo) return;
    this.audioProcessor.ensureInit();
    if (this.video.paused) {
      const startSec = this.state.trimIn * this.duration;
      const endSec = this.state.trimOut * this.duration;
      if (this.video.currentTime < startSec || this.video.currentTime >= endSec - 0.05) {
        this.video.currentTime = startSec;
      }
      this.video.playbackRate = this.state.playbackSpeed;
      this.video.play();
    } else {
      this.video.pause();
    }
  }

  addFlashMarker(timeSec) {
    const t = Number(timeSec.toFixed(2));
    // Avoid duplicates within 80ms
    if (!this.flashMarkers.some((m) => Math.abs(m - t) < 0.08)) {
      this.flashMarkers.push(t);
      this.flashMarkers.sort((a, b) => a - b);
      this._renderMarkers();
    }
  }

  _generateBpmMarkers(bpm) {
    if (!this.hasVideo) return;
    const interval = 60 / bpm;
    const markers = [];
    for (let t = interval; t < this.duration - 0.05; t += interval) {
      markers.push(Number(t.toFixed(2)));
    }
    this.flashMarkers = markers;
    this._renderMarkers();
  }

  _renderMarkers() {
    this.el.markersLayer.innerHTML = '';
    for (const t of this.flashMarkers) {
      const el = document.createElement('div');
      el.className = 'flash-marker';
      el.style.left = `${(t / this.duration) * 100}%`;
      el.title = `Flits marker op ${t.toFixed(2)}s (klik om te verwijderen)`;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.flashMarkers = this.flashMarkers.filter((m) => m !== t);
        this._renderMarkers();
      });
      this.el.markersLayer.appendChild(el);
    }
    this.el.markerCount.textContent = `${this.flashMarkers.length} markers`;
    this._updateBadges();
    this.needsRender = true;
  }

  _drawWaveform() {
    const canvas = this.el.waveformCanvas;
    const rect = this.el.timelineWrapper.getBoundingClientRect();
    canvas.width = Math.max(100, Math.floor(rect.width));
    canvas.height = Math.max(40, Math.floor(rect.height));

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 10; i++) {
      const x = (canvas.width / 10) * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }

    if (!this.waveform) {
      if (this.hasVideo) {
        ctx.fillStyle = 'rgba(145, 153, 176, 0.55)';
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Directe streaming-modus actief (tik/klik op tijdlijn om te springen)', canvas.width / 2, canvas.height / 2 + 4);
      }
      return;
    }

    const midY = canvas.height / 2;
    const barW = canvas.width / this.waveform.length;
    ctx.fillStyle = 'rgba(99, 102, 241, 0.55)';

    for (let i = 0; i < this.waveform.length; i++) {
      const amp = Math.max(0.04, this.waveform[i]);
      const h = amp * (canvas.height * 0.82);
      ctx.fillRect(i * barW, midY - h / 2, Math.max(1, barW - 1), h);
    }
  }

  _computeImpulse(time) {
    let impulse = 0;
    const decay = this.state.effectDecay;
    for (let i = 0; i < this.flashMarkers.length; i++) {
      const dt = time - this.flashMarkers[i];
      if (dt >= 0 && dt < decay * 3.5) {
        const val = Math.exp(-dt / (decay * 0.42));
        if (val > impulse) impulse = val;
      }
    }
    return impulse;
  }

  _syncUI() {
    const setVal = (id, val, labelId, text) => {
      const el = document.getElementById(id);
      if (el) el.value = val;
      const lbl = document.getElementById(labelId);
      if (lbl) lbl.textContent = text;
    };

    setVal('spatialDenoise', this.state.spatialDenoise, 'valSpatialDenoise', `${Math.round(this.state.spatialDenoise * 100)}%`);
    setVal('temporalDenoise', this.state.temporalDenoise, 'valTemporalDenoise', `${Math.round(this.state.temporalDenoise * 100)}%`);
    setVal('sharpen', this.state.sharpen, 'valSharpen', `${Math.round(this.state.sharpen * 100)}%`);

    document.getElementById('audioDenoiseEnabled').checked = this.state.audioDenoiseEnabled;
    setVal('audioHighpass', this.state.audioHighpass, 'valHighpass', `${Math.round(this.state.audioHighpass)} Hz`);
    setVal('audioLowpass', this.state.audioLowpass, 'valLowpass', `${Math.round(this.state.audioLowpass)} Hz`);
    setVal('audioGate', this.state.audioGate, 'valNoiseGate', `${Math.round(this.state.audioGate)} dB`);
    setVal('audioCompression', this.state.audioCompression, 'valCompression', `${Math.round(this.state.audioCompression * 100)}%`);

    setVal('flashIntensity', this.state.flashIntensity, 'valFlashIntensity', `${Math.round(this.state.flashIntensity * 100)}%`);
    setVal('zoomPunch', this.state.zoomPunch, 'valZoomPunch', `${Math.round(this.state.zoomPunch * 100)}%`);
    setVal('rgbSplit', this.state.rgbSplit, 'valRgbSplit', `${Math.round(this.state.rgbSplit * 100)}%`);
    setVal('shake', this.state.shake, 'valShake', `${Math.round(this.state.shake * 100)}%`);
    setVal('effectDecay', this.state.effectDecay, 'valDecay', `${this.state.effectDecay.toFixed(2)}s`);

    setVal('saturation', this.state.saturation, 'valSaturation', `${Math.round(this.state.saturation * 100)}%`);
    setVal('contrast', this.state.contrast, 'valContrast', `${Math.round(this.state.contrast * 100)}%`);
    setVal('bloom', this.state.bloom, 'valBloom', `${Math.round(this.state.bloom * 100)}%`);

    setVal('playbackSpeed', this.state.playbackSpeed, 'valSpeed', `${this.state.playbackSpeed.toFixed(2)}x`);
    setVal('trimIn', this.state.trimIn, 'valTrimIn', `${(this.state.trimIn * this.duration).toFixed(2)}s`);
    setVal('trimOut', this.state.trimOut, 'valTrimOut', `${Math.round(this.state.trimOut * 100)}%`);

    this._updateBadges();
    this.needsRender = true;
  }

  _updateAudioParams() {
    this.audioProcessor.updateParams({
      enabled: this.state.audioDenoiseEnabled,
      highpassHz: this.state.audioHighpass,
      lowpassHz: this.state.audioLowpass,
      gateDb: this.state.audioGate,
      compression: this.state.audioCompression,
      volume: this.state.volume
    });
  }

  _updateTrimOverlays() {
    this.el.trimOverlayLeft.style.width = `${this.state.trimIn * 100}%`;
    this.el.trimOverlayRight.style.width = `${(1 - this.state.trimOut) * 100}%`;
  }

  _updateBadges() {
    const denoiseOn =
      this.state.spatialDenoise > 0.02 ||
      this.state.temporalDenoise > 0.02 ||
      this.state.audioDenoiseEnabled;
    this.el.badgeDenoise.style.display = denoiseOn ? 'inline-block' : 'none';

    const flashOn =
      this.flashMarkers.length > 0 &&
      (this.state.flashIntensity > 0.02 || this.state.zoomPunch > 0.02 || this.state.rgbSplit > 0.02);
    this.el.badgeFlash.style.display = flashOn ? 'inline-block' : 'none';
  }

  _updatePlayhead() {
    if (!this.hasVideo) return;
    const t = this.video.currentTime;
    const pct = Math.max(0, Math.min(100, (t / this.duration) * 100));
    this.el.playhead.style.left = `${pct}%`;
    this.el.timecode.textContent = `${this._fmtTime(t)} / ${this._fmtTime(this.duration)}`;
  }

  _fmtTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const cs = Math.floor((sec % 1) * 100);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
  }

  _startRenderLoop() {
    const tick = () => {
      if (this.hasVideo && this.video.readyState >= 2) {
        const t = this.video.currentTime;
        const startSec = this.state.trimIn * this.duration;
        const endSec = this.state.trimOut * this.duration;

        // Enforce trim bounds during playback
        if (!this.video.paused && !this.isExporting) {
          if (t >= endSec) {
            if (this.state.loop) {
              this.video.currentTime = startSec;
              this.glProcessor.resetTemporal();
            } else {
              this.video.pause();
            }
          }
        }

        if (!this.video.paused || this.needsRender) {
          const impulse = this._computeImpulse(t);
          this.glProcessor.render(this.video, this.state, t, impulse);
          this._updatePlayhead();
          this.needsRender = false;
        }

        if (!this.video.paused) {
          // Update audio noise gate
          const open = this.audioProcessor.tickGate();
          this.el.gateStatus.textContent = open ? 'OPEN' : 'GESLOTEN (RUIS GEDEMPT)';
          this.el.gateStatus.className = 'gate-badge ' + (open ? 'open' : 'closed');
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  async exportVideo() {
    if (!this.hasVideo || this.isExporting) return;

    this.isExporting = true;
    this.exportCancelled = false;
    const prevCompare = this.state.compare;
    this.state.compare = false; // Never bake split-screen line into export
    this.el.compareDivider.style.display = 'none';

    this.el.exportOverlay.style.display = 'flex';
    this.el.exportProgressBar.style.width = '0%';
    this.el.exportStatusText.textContent = 'Opname voorbereiden...';

    const startSec = this.state.trimIn * this.duration;
    const endSec = this.state.trimOut * this.duration;
    const span = Math.max(0.1, endSec - startSec);

    this.video.pause();
    this.video.currentTime = startSec;
    this.glProcessor.resetTemporal();
    await new Promise((r) => {
      this.video.onseeked = r;
    });

    this.audioProcessor.ensureInit();
    const videoStream = this.canvas.captureStream(30);
    const audioTrack = this.audioProcessor.getExportAudioTrack();
    if (audioTrack) videoStream.addTrack(audioTrack);

    const candidates = [
      'video/mp4;codecs=avc1,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm'
    ];
    const mimeType = candidates.find((t) => MediaRecorder.isTypeSupported(t)) || '';
    const recorderOptions = { videoBitsPerSecond: 6_000_000 };
    if (mimeType) recorderOptions.mimeType = mimeType;

    const recorder = new MediaRecorder(videoStream, recorderOptions);
    this.exportRecorder = recorder;

    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const finished = new Promise((resolve) => {
      recorder.onstop = () => resolve();
    });

    recorder.start(100);
    this.video.playbackRate = this.state.playbackSpeed;
    this.video.play();
    this.el.exportStatusText.textContent = 'Beelden & audio ruisonderdrukking worden opgenomen...';

    const monitor = setInterval(() => {
      const pct = Math.min(100, Math.max(0, ((this.video.currentTime - startSec) / span) * 100));
      this.el.exportProgressBar.style.width = `${pct.toFixed(1)}%`;

      if (this.video.currentTime >= endSec - 0.03 || this.video.ended || this.exportCancelled) {
        clearInterval(monitor);
        this.video.pause();
        if (recorder.state !== 'inactive') recorder.stop();
      }
    }, 50);

    await finished;

    this.state.compare = prevCompare;
    this.el.compareDivider.style.display = prevCompare ? 'block' : 'none';
    this.el.exportOverlay.style.display = 'none';
    this.isExporting = false;

    if (!this.exportCancelled && chunks.length > 0) {
      const actualMime = mimeType || recorder.mimeType || 'video/mp4';
      const ext = actualMime.includes('mp4') ? 'mp4' : 'webm';
      const outBlob = new Blob(chunks, { type: actualMime });
      const url = URL.createObjectURL(outBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `flitscut-export-${Date.now()}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new FlitsCutApp();
});
