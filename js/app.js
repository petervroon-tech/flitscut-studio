import { WebGLVideoProcessor } from './webgl-processor.js?v=2.10.0';
import { AudioNoiseProcessor } from './audio-processor.js?v=2.10.0';
import { generateDemoVideoBlob } from './demo-generator.js?v=2.10.0';
import { MultiTrackManager } from './multitrack.js?v=2.10.0';
import { analyzeVideo, recommend, exportBitrate } from './autotune.js?v=2.10.0';
import { exportWithWebCodecs } from './webcodecs-export.js?v=2.10.0';

const PRESETS = {
  flitsend: {
    spatialDenoise: 0.22,
    temporalDenoise: 0.08,
    sharpen: 0.25,
    flashIntensity: 0.85,
    zoomPunch: 0.65,
    rgbSplit: 0.65,
    shake: 0.45,
    effectDecay: 0.24,
    saturation: 1.0,
    contrast: 1.0,
    bloom: 0.0,
    exposure: 0.0,
    shadows: 0.0,
    highlights: 0.0,
    temp: 0.0,
    vibrance: 0.0,
    hueRed: 0.0,
    hueYellow: 0.0,
    hueGreen: 0.0,
    hueBlue: 0.0,
    huePurple: 0.0,
    deband: 0.35,
    audioDenoiseEnabled: true,
    audioHighpass: 80,
    audioLowpass: 14000,
    audioGate: -52,
    audioCompression: 0.55
  },
  ruisvrij: {
    spatialDenoise: 0.40,
    temporalDenoise: 0.15,
    sharpen: 0.32,
    flashIntensity: 0.0,
    zoomPunch: 0.0,
    rgbSplit: 0.0,
    shake: 0.0,
    effectDecay: 0.28,
    saturation: 1.08,
    contrast: 1.07,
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
  concert: {
    spatialDenoise: 0.42,
    temporalDenoise: 0.22,
    sharpen: 0.48,
    flashIntensity: 0.55,
    zoomPunch: 0.45,
    rgbSplit: 0.15,
    shake: 0.1,
    effectDecay: 0.24,
    saturation: 1.30,
    contrast: 1.16,
    bloom: 0.48,
    audioDenoiseEnabled: true,
    audioHighpass: 65,
    audioLowpass: 16500,
    audioGate: -56,
    audioCompression: 0.5
  },
  cinema: {
    spatialDenoise: 0.38,
    temporalDenoise: 0.2,
    sharpen: 0.42,
    flashIntensity: 0.22,
    zoomPunch: 0.25,
    rgbSplit: 0.0,
    shake: 0.0,
    effectDecay: 0.32,
    saturation: 1.22,
    contrast: 1.18,
    bloom: 0.18,
    audioDenoiseEnabled: true,
    audioHighpass: 85,
    audioLowpass: 14000,
    audioGate: -50,
    audioCompression: 0.45
  },
  golden: {
    spatialDenoise: 0.35,
    temporalDenoise: 0.18,
    sharpen: 0.36,
    flashIntensity: 0.25,
    zoomPunch: 0.2,
    rgbSplit: 0.0,
    shake: 0.0,
    effectDecay: 0.30,
    saturation: 1.20,
    contrast: 1.08,
    bloom: 0.28,
    audioDenoiseEnabled: true,
    audioHighpass: 90,
    audioLowpass: 13500,
    audioGate: -48,
    audioCompression: 0.4
  },
  bassdrop: {
    spatialDenoise: 0.22,
    temporalDenoise: 0.0,
    sharpen: 0.55,
    flashIntensity: 1.1,
    zoomPunch: 0.8,
    rgbSplit: 0.75,
    shake: 0.6,
    effectDecay: 0.18,
    saturation: 1.32,
    contrast: 1.24,
    bloom: 0.35,
    audioDenoiseEnabled: true,
    audioHighpass: 55,
    audioLowpass: 17000,
    audioGate: -60,
    audioCompression: 0.7
  },
  retro: {
    spatialDenoise: 0.1,
    temporalDenoise: 0.0,
    sharpen: 0.2,
    flashIntensity: 0.4,
    zoomPunch: 0.25,
    rgbSplit: 0.65,
    shake: 0.22,
    effectDecay: 0.28,
    saturation: 0.88,
    contrast: 1.12,
    bloom: 0.35,
    audioDenoiseEnabled: true,
    audioHighpass: 120,
    audioLowpass: 8500,
    audioGate: -46,
    audioCompression: 0.55
  },
  bw: {
    spatialDenoise: 0.4,
    temporalDenoise: 0.2,
    sharpen: 0.55,
    flashIntensity: 0.35,
    zoomPunch: 0.3,
    rgbSplit: 0.0,
    shake: 0.05,
    effectDecay: 0.26,
    saturation: 0.0,
    contrast: 1.38,
    bloom: 0.15,
    audioDenoiseEnabled: true,
    audioHighpass: 85,
    audioLowpass: 14000,
    audioGate: -50,
    audioCompression: 0.5
  },
  moody: {
    spatialDenoise: 0.45,
    temporalDenoise: 0.22,
    sharpen: 0.5,
    flashIntensity: 0.28,
    zoomPunch: 0.32,
    rgbSplit: 0.0,
    shake: 0.0,
    effectDecay: 0.32,
    saturation: 0.78,
    contrast: 1.28,
    bloom: 0.25,
    audioDenoiseEnabled: true,
    audioHighpass: 80,
    audioLowpass: 13000,
    audioGate: -52,
    audioCompression: 0.48
  },
  cleanaesthetic: {
    spatialDenoise: 0.55,
    temporalDenoise: 0.25,
    sharpen: 0.45,
    flashIntensity: 0.15,
    zoomPunch: 0.18,
    rgbSplit: 0.0,
    shake: 0.0,
    effectDecay: 0.3,
    saturation: 0.94,
    contrast: 1.04,
    bloom: 0.16,
    audioDenoiseEnabled: true,
    audioHighpass: 100,
    audioLowpass: 12500,
    audioGate: -46,
    audioCompression: 0.52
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
    saturation: 1.0,
    contrast: 1.0,
    bloom: 0.0,
    exposure: 0.0,
    shadows: 0.0,
    highlights: 0.0,
    temp: 0.0,
    vibrance: 0.0,
    hueRed: 0.0,
    hueYellow: 0.0,
    hueGreen: 0.0,
    hueBlue: 0.0,
    huePurple: 0.0,
    deband: 0.35,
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
    this.highlightSegments = [];
    this.audioZones = [];
    this._editingAudioTarget = null;
    this.activeSegmentIndex = 0;
    this.timelineTime = 0;
    this.mtPlaying = false;
    this._lastTickTime = performance.now();
    this._lastRenderedClipId = null;
    this._mtCrossfadeStart = 0;
    this.pendingTrackTarget = 'V2';
    this.srcWidth = 1280;
    this.srcHeight = 720;
    this.detectedPeaks = [];
    this.waveform = null;
    this.videoUrl = null;
    this.isExporting = false;
    this.exportRecorder = null;
    this.exportCancelled = false;

    this.overlayCanvas = document.createElement('canvas');
    this.overlayCanvas.width = 720;
    this.overlayCanvas.height = 720;
    this.overlayCtx = this.overlayCanvas.getContext('2d');

    this.state = {
      ...PRESETS.reset,
      bpm: 128,
      playbackSpeed: 1.0,
      trimIn: 0.0,
      trimOut: 1.0,
      volume: 1.0,
      compare: false,
      splitX: 0.5,
      loop: true,
      aspectMode: 'original',
      cropScale: [1, 1],
      highlightTargetSec: 30,
      highlightClipSec: 2.2,
      highlightStyle: 'vroonphoto',
      transType: 0,
      rhythmicCuts: true,
      hookFirst: true,
      hookText: '',
      captionStyle: 'capcut',
      showProgressBar: true,
      musicMode: 'none',
      musicVolume: 0.55,
      musicFileName: ''
    };

    this._bindElements();
    this.multiTrack = new MultiTrackManager({
      containerEl: this.el.multiTrackContainer,
      audioProcessor: this.audioProcessor,
      onTimeChange: (t) => {
        this.timelineTime = t;
        const activeClip = this.multiTrack.getActiveVideoClipAt(t);
        if (activeClip && activeClip.mediaEl) {
          const offset = activeClip.sourceStart + (t - activeClip.timelineStart);
          activeClip.mediaEl.currentTime = Math.max(0, Math.min(activeClip.mediaDuration - 0.05, offset));
        } else if (this.hasVideo) {
          this.video.currentTime = Math.min(this.duration, t);
        }
        this.needsRender = true;
      },
      onAddMediaRequest: (trackId) => {
        this.pendingTrackTarget = trackId;
        if (trackId.startsWith('A')) {
          this.el.extraAudioInput.click();
        } else {
          this.el.extraVideoInput.click();
        }
      },
      onClipsChanged: () => {
        const hasAny = this.multiTrack.clips.length > 0;
        if (hasAny) {
          this.el.btnPlayPause.disabled = false;
          this.el.btnStop.disabled = false;
          this.el.btnExport.disabled = false;
        }
      },
      onFilesDropped: async (files, requestedTrack, dropTime) => {
        let cursor = dropTime;
        for (const file of files) {
          const isAudio = file.type.startsWith('audio/');
          if (!isAudio && !this.hasVideo) {
            await this.loadVideoBlob(file);
            cursor = this.duration;
            continue;
          }
          let targetTrack = requestedTrack;
          if (!targetTrack || (isAudio && targetTrack.startsWith('V')) || (!isAudio && targetTrack.startsWith('A'))) {
            targetTrack = isAudio ? 'A2' : 'V2';
          }
          const added = await this.multiTrack.addMediaFile(file, targetTrack, cursor);
          if (added) cursor += added.duration;
        }
        this.needsRender = true;
      }
    });
    this._bindEvents();
    this._loadSavedStyle(false);
    this._syncUI();
    this._startRenderLoop();
  }

  _loadSavedStyle(showFeedback) {
    try {
      const raw = localStorage.getItem('flitscut_vroonphoto_style');
      if (!raw) return;
      const saved = JSON.parse(raw);
      Object.assign(this.state, saved);
      this.el.highlightTotalNumber.value = this.state.highlightTargetSec;
      this.el.valHighlightDuration.textContent = `${this.state.highlightTargetSec}s`;
      this.el.highlightClipSlider.value = this.state.highlightClipSec;
      this.el.valHighlightClipLen.textContent = `${Number(this.state.highlightClipSec).toFixed(1)}s`;
      this.el.toggleRhythmicCuts.checked = Boolean(this.state.rhythmicCuts);
      this.el.toggleHookFirst.checked = Boolean(this.state.hookFirst);
      this.el.hookTextInput.value = this.state.hookText || '';
      this.el.toggleProgressBar.checked = Boolean(this.state.showProgressBar);
      document.querySelectorAll('.chip[data-hlstyle]').forEach((c) => {
        c.classList.toggle('active', c.dataset.hlstyle === this.state.highlightStyle);
      });
      document.querySelectorAll('.chip[data-captionstyle]').forEach((c) => {
        c.classList.toggle('active', c.dataset.captionstyle === this.state.captionStyle);
      });
      this._syncUI();
      this._updateAudioParams();
      if (showFeedback) {
        this.el.btnLoadMyStyle.textContent = '✅ Stijl Geladen!';
        setTimeout(() => { this.el.btnLoadMyStyle.textContent = '↺ Laad Mijn Stijl'; }, 1600);
      }
    } catch (_) {
      // ignore storage errors
    }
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
      btnSnapshotPhoto: document.getElementById('btnSnapshotPhoto'),
      btnExport: document.getElementById('btnExport'),
      btnDemo: document.getElementById('btnDemo'),
      fileInput: document.getElementById('fileInput'),
      timecode: document.getElementById('timecode'),

      btnAutoBpm: document.getElementById('btnAutoBpm'),
      btnDetectBeats: document.getElementById('btnDetectBeats'),
      btnClearMarkers: document.getElementById('btnClearMarkers'),
      markerCount: document.getElementById('markerCount'),

      timelineWrapper: document.getElementById('timelineWrapper'),
      waveformCanvas: document.getElementById('waveformCanvas'),
      highlightsLayer: document.getElementById('highlightsLayer'),
      markersLayer: document.getElementById('markersLayer'),
      playhead: document.getElementById('playhead'),
      trimOverlayLeft: document.getElementById('trimOverlayLeft'),
      trimOverlayRight: document.getElementById('trimOverlayRight'),

      btnAutoHighlights: document.getElementById('btnAutoHighlights'),
      btnAutoFullTop: document.getElementById('btnAutoFullTop'),
      btnAutoFullPanel: document.getElementById('btnAutoFullPanel'),
      musicFileLabel: document.getElementById('musicFileLabel'),
      musicFileInput: document.getElementById('musicFileInput'),
      musicVolumeSlider: document.getElementById('musicVolumeSlider'),
      valMusicVolume: document.getElementById('valMusicVolume'),
      approvalMusicSelect: document.getElementById('approvalMusicSelect'),
      approvalMusicFileBtn: document.getElementById('approvalMusicFileBtn'),
      approvalMusicVolumeSlider: document.getElementById('approvalMusicVolumeSlider'),
      valApprovalMusicVolume: document.getElementById('valApprovalMusicVolume'),
      publishApprovalModal: document.getElementById('publishApprovalModal'),
      approvalSummary: document.getElementById('approvalSummary'),
      btnApprovalPreview: document.getElementById('btnApprovalPreview'),
      btnApprovalPublish: document.getElementById('btnApprovalPublish'),
      btnApprovalReject: document.getElementById('btnApprovalReject'),
      btnCloseApproval: document.getElementById('btnCloseApproval'),
      segmentAudioModal: document.getElementById('segmentAudioModal'),
      segmentAudioRange: document.getElementById('segmentAudioRange'),
      btnSegAudioNormal: document.getElementById('btnSegAudioNormal'),
      btnSegAudioMute: document.getElementById('btnSegAudioMute'),
      btnSegAudioFade: document.getElementById('btnSegAudioFade'),
      btnSegAudioDelete: document.getElementById('btnSegAudioDelete'),
      btnCloseSegAudio: document.getElementById('btnCloseSegAudio'),
      btnClearHighlights: document.getElementById('btnClearHighlights'),
      multiTrackContainer: document.getElementById('multiTrackContainer'),
      btnSplitClip: document.getElementById('btnSplitClip'),
      btnDeleteClip: document.getElementById('btnDeleteClip'),
      btnAddVideoClip: document.getElementById('btnAddVideoClip'),
      btnAddAudioClip: document.getElementById('btnAddAudioClip'),
      timelineTransitionSelect: document.getElementById('timelineTransitionSelect'),
      extraVideoInput: document.getElementById('extraVideoInput'),
      extraAudioInput: document.getElementById('extraAudioInput'),
      btnTimelineZoomIn: document.getElementById('btnTimelineZoomIn'),
      btnTimelineZoomOut: document.getElementById('btnTimelineZoomOut'),
      highlightStatus: document.getElementById('highlightStatus'),
      valHighlightDuration: document.getElementById('valHighlightDuration'),
      highlightTotalSlider: document.getElementById('highlightTotalSlider'),
      highlightTotalNumber: document.getElementById('highlightTotalNumber'),
      highlightClipSlider: document.getElementById('highlightClipSlider'),
      valHighlightClipLen: document.getElementById('valHighlightClipLen'),
      toggleRhythmicCuts: document.getElementById('toggleRhythmicCuts'),
      toggleHookFirst: document.getElementById('toggleHookFirst'),
      hookTextInput: document.getElementById('hookTextInput'),
      toggleProgressBar: document.getElementById('toggleProgressBar'),
      btnSaveMyStyle: document.getElementById('btnSaveMyStyle'),
      btnLoadMyStyle: document.getElementById('btnLoadMyStyle'),

      exportOverlay: document.getElementById('exportOverlay'),
      exportProgressBar: document.getElementById('exportProgressBar'),
      exportStatusText: document.getElementById('exportStatusText'),
      btnCancelExport: document.getElementById('btnCancelExport'),
      btnHelp: document.getElementById('btnHelp'),
      btnRefresh: document.getElementById('btnRefresh'),
      btnCloseHelp: document.getElementById('btnCloseHelp'),
      helpModal: document.getElementById('helpModal'),
      exportNameModal: document.getElementById('exportNameModal'),
      exportFilenameInput: document.getElementById('exportFilenameInput'),
      btnConfirmExportName: document.getElementById('btnConfirmExportName'),
      btnCancelExportName: document.getElementById('btnCancelExportName'),
      btnCloseExportName: document.getElementById('btnCloseExportName')
    };
  }

  _bindEvents() {
    // Refresh button (cache-busting reload for iPhone/iPad Safari & PWA)
    this.el.btnRefresh.addEventListener('click', async () => {
      this.el.btnRefresh.disabled = true;
      this.el.btnRefresh.textContent = '⏳...';
      try {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        await fetch(window.location.pathname + '?nocache=' + Date.now(), { cache: 'reload' });
      } catch (_) {
        // ignore fetch errors
      }
      window.location.replace(window.location.pathname + '?v=' + Date.now());
    });

    // Help Modal
    this.el.btnHelp.addEventListener('click', () => {
      this.el.helpModal.style.display = 'flex';
    });
    this.el.btnCloseHelp.addEventListener('click', () => {
      this.el.helpModal.style.display = 'none';
    });
    this.el.helpModal.addEventListener('click', (e) => {
      if (e.target === this.el.helpModal) {
        this.el.helpModal.style.display = 'none';
      }
    });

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

    // Social Aspect Ratio chips
    document.querySelectorAll('.chip[data-aspect]').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('.chip[data-aspect]').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        this.setAspectRatio(chip.dataset.aspect);
      });
    });

    // LumaFusion Transition Type chips & timeline dropdown (kept in sync)
    const setTransType = (val) => {
      const t = parseInt(val, 10) || 0;
      this.state.transType = t;
      document.querySelectorAll('.chip[data-transtype]').forEach((c) => {
        c.classList.toggle('active', parseInt(c.dataset.transtype, 10) === t);
      });
      if (this.el.timelineTransitionSelect) {
        this.el.timelineTransitionSelect.value = String(t);
      }
      this.needsRender = true;
    };

    document.querySelectorAll('.chip[data-transtype]').forEach((chip) => {
      chip.addEventListener('click', () => setTransType(chip.dataset.transtype));

      // Pointer drag-and-drop from transition button onto timeline cut (Desktop + iPhone/iPad)
      chip.addEventListener('pointerdown', (e) => {
        const transType = parseInt(chip.dataset.transtype, 10) || 0;
        const startX = e.clientX;
        const startY = e.clientY;
        let ghost = null;

        const onMove = (ev) => {
          const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
          if (!ghost && dist > 8) {
            ghost = document.createElement('div');
            ghost.className = 'drag-ghost';
            ghost.textContent = chip.textContent.trim();
            document.body.appendChild(ghost);
            document.body.classList.add('dragging-transition');
          }
          if (ghost) {
            ghost.style.left = `${ev.clientX}px`;
            ghost.style.top = `${ev.clientY}px`;
          }
        };

        const onUp = (ev) => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          document.body.classList.remove('dragging-transition');
          if (ghost) {
            ghost.remove();
            const overMt = this.el.multiTrackContainer?.contains(document.elementFromPoint(ev.clientX, ev.clientY));
            const overSimple = this.el.timelineWrapper?.contains(document.elementFromPoint(ev.clientX, ev.clientY));
            if (overMt) {
              this.multiTrack.applyTransitionAt(ev.clientX, transType);
              setTransType(transType);
            } else if (overSimple) {
              setTransType(transType);
            }
          }
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });
    });

    this.el.timelineTransitionSelect?.addEventListener('change', (e) => {
      setTransType(e.target.value);
    });

    // Segment Audio Modal (Double-click on timeline segment)
    const closeSegAudio = () => {
      this.el.segmentAudioModal.style.display = 'none';
      this._editingAudioTarget = null;
    };
    this.el.btnCloseSegAudio?.addEventListener('click', closeSegAudio);
    this.el.segmentAudioModal?.addEventListener('click', (e) => {
      if (e.target === this.el.segmentAudioModal) closeSegAudio();
    });
    const applySegAudioMode = (mode) => {
      if (this._editingAudioTarget) {
        this._editingAudioTarget.audioMode = mode;
        this._renderHighlights();
      }
      closeSegAudio();
    };
    this.el.btnSegAudioNormal?.addEventListener('click', () => applySegAudioMode('normal'));
    this.el.btnSegAudioMute?.addEventListener('click', () => applySegAudioMode('mute'));
    this.el.btnSegAudioFade?.addEventListener('click', () => applySegAudioMode('fade'));
    this.el.btnSegAudioDelete?.addEventListener('click', () => {
      if (this._editingAudioTarget?.isZone) {
        this.audioZones = this.audioZones.filter((z) => z !== this._editingAudioTarget);
        this._renderHighlights();
      }
      closeSegAudio();
    });

    // CapCut Montage Style chips
    document.querySelectorAll('.chip[data-hlstyle]').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('.chip[data-hlstyle]').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        const st = chip.dataset.hlstyle;
        this.state.highlightStyle = st;
        if (st === 'vroonphoto') {
          // Tuned for live concert, stage lighting & event aftermovies (@Vroonphoto)
          this.state.highlightClipSec = 2.2;
          this.state.spatialDenoise = 0.28;
          this.state.temporalDenoise = 0.10;
          this.state.sharpen = 0.25;
          this.state.flashIntensity = 0.42;
          this.state.zoomPunch = 0.38;
          this.state.rgbSplit = 0.08;
          this.state.shake = 0.05;
          this.state.contrast = 1.0;
          this.state.saturation = 1.0;
          this.state.bloom = 0.0;
          this.state.rhythmicCuts = true;
          this.state.hookFirst = true;
          this.el.toggleRhythmicCuts.checked = true;
          this.el.toggleHookFirst.checked = true;
        } else if (st === 'viral') {
          this.state.highlightClipSec = 1.5;
          this.state.flashIntensity = 0.75;
          this.state.zoomPunch = 0.55;
          this.state.rgbSplit = 0.45;
          this.state.shake = 0.25;
        } else if (st === 'dynamic') {
          this.state.highlightClipSec = 2.5;
          this.state.flashIntensity = 0.45;
          this.state.zoomPunch = 0.35;
          this.state.rgbSplit = 0.2;
          this.state.shake = 0.1;
        } else {
          this.state.highlightClipSec = 4.5;
          this.state.flashIntensity = 0.15;
          this.state.zoomPunch = 0.15;
          this.state.rgbSplit = 0.0;
          this.state.shake = 0.0;
        }
        this.el.highlightClipSlider.value = this.state.highlightClipSec;
        this.el.valHighlightClipLen.textContent = `${this.state.highlightClipSec.toFixed(1)}s`;
        this._syncUI();
      });
    });

    // Highlight target duration slider, free numeric input & quick chips
    const setTotalDur = (sec) => {
      const clamped = Math.max(3, Math.min(3600, Math.round(sec || 30)));
      this.state.highlightTargetSec = clamped;
      this.el.highlightTotalSlider.value = Math.min(Number(this.el.highlightTotalSlider.max), clamped);
      this.el.highlightTotalNumber.value = clamped;
      this.el.valHighlightDuration.textContent = `${clamped}s`;
      document.querySelectorAll('.chip[data-hldur]').forEach((c) => {
        c.classList.toggle('active', parseInt(c.dataset.hldur, 10) === clamped);
      });
    };

    this.el.highlightTotalSlider.addEventListener('input', (e) => {
      setTotalDur(parseInt(e.target.value, 10));
    });

    this.el.highlightTotalNumber.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      if (!Number.isNaN(val) && val >= 3) setTotalDur(val);
    });

    document.querySelectorAll('.chip[data-hldur]').forEach((chip) => {
      chip.addEventListener('click', () => {
        setTotalDur(parseInt(chip.dataset.hldur, 10));
      });
    });

    this.el.highlightClipSlider.addEventListener('input', (e) => {
      this.state.highlightClipSec = parseFloat(e.target.value);
      this.el.valHighlightClipLen.textContent = `${this.state.highlightClipSec.toFixed(1)}s`;
    });

    this.el.toggleRhythmicCuts.addEventListener('change', (e) => {
      this.state.rhythmicCuts = e.target.checked;
    });

    this.el.toggleHookFirst.addEventListener('change', (e) => {
      this.state.hookFirst = e.target.checked;
    });

    // Social Overlay (CapCut Hook Caption + Progress Bar)
    this.el.hookTextInput.addEventListener('input', (e) => {
      this.state.hookText = e.target.value;
      this.needsRender = true;
    });

    document.querySelectorAll('.chip[data-captionstyle]').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('.chip[data-captionstyle]').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        this.state.captionStyle = chip.dataset.captionstyle;
        this.needsRender = true;
      });
    });

    this.el.toggleProgressBar.addEventListener('change', (e) => {
      this.state.showProgressBar = e.target.checked;
      this.needsRender = true;
    });

    // Save / Load Personal @Vroonphoto Style in localStorage
    this.el.btnSaveMyStyle.addEventListener('click', () => {
      const styleKeys = [
        'spatialDenoise', 'temporalDenoise', 'sharpen',
        'flashIntensity', 'zoomPunch', 'rgbSplit', 'shake', 'effectDecay',
        'saturation', 'contrast', 'bloom',
        'audioDenoiseEnabled', 'audioHighpass', 'audioLowpass', 'audioGate', 'audioCompression',
        'highlightTargetSec', 'highlightClipSec', 'highlightStyle',
        'rhythmicCuts', 'hookFirst', 'hookText', 'captionStyle', 'showProgressBar'
      ];
      const saved = {};
      for (const k of styleKeys) saved[k] = this.state[k];
      localStorage.setItem('flitscut_vroonphoto_style', JSON.stringify(saved));
      this.el.btnSaveMyStyle.textContent = '✅ Stijl Bewaard!';
      setTimeout(() => { this.el.btnSaveMyStyle.textContent = '💾 Bewaar Mijn Stijl'; }, 1800);
    });

    this.el.btnLoadMyStyle.addEventListener('click', () => {
      this._loadSavedStyle(true);
    });

    this.el.btnAutoHighlights.addEventListener('click', () => this.generateAutoHighlights());
    this.el.btnAutoFullTop.addEventListener('click', () => this.runAutonomousVroonphotoClip());
    this.el.btnAutoFullPanel.addEventListener('click', () => this.runAutonomousVroonphotoClip());

    // LumaFusion-style 6-track timeline controls
    this.el.btnSplitClip?.addEventListener('click', () => {
      this.multiTrack.splitAtTime(this.timelineTime);
    });
    this.el.btnDeleteClip?.addEventListener('click', () => {
      this.multiTrack.deleteSelectedClip();
    });
    this.el.btnAddVideoClip?.addEventListener('click', () => {
      const tr = this.multiTrack.activeTrackId;
      this.pendingTrackTarget = tr.startsWith('V') ? tr : 'V1';
      this.el.extraVideoInput.click();
    });
    this.el.btnAddAudioClip?.addEventListener('click', () => {
      const tr = this.multiTrack.activeTrackId;
      this.pendingTrackTarget = tr.startsWith('A') ? (tr === 'A1' ? 'A2' : tr) : 'A2';
      this.el.extraAudioInput.click();
    });
    this.el.extraVideoInput?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (!this.hasVideo) {
        await this.loadVideoBlob(file);
        return;
      }
      await this._appendVideoClip(file, this.pendingTrackTarget);
    });
    this.el.extraAudioInput?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      await this.multiTrack.addMediaFile(file, this.pendingTrackTarget, this.timelineTime);
    });
    this.el.btnTimelineZoomIn?.addEventListener('click', () => {
      this.multiTrack.setZoom(this.multiTrack.zoomPxPerSec * 1.3);
    });
    this.el.btnTimelineZoomOut?.addEventListener('click', () => {
      this.multiTrack.setZoom(this.multiTrack.zoomPxPerSec / 1.3);
    });

    // Music selection & volume (panel + approval modal)
    document.querySelectorAll('.chip[data-music]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const mode = chip.dataset.music;
        if (mode === 'custom') {
          this.el.musicFileInput.click();
        } else {
          this._setMusicMode(mode);
        }
      });
    });

    this.el.musicFileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) {
        this.audioProcessor.setMusicFile(file);
        this._setMusicMode('custom', file.name);
        e.target.value = '';
      }
    });

    const onMusicVolChange = (pct) => {
      const vol = Math.max(0, Math.min(1, Number(pct) / 100));
      this.state.musicVolume = vol;
      this.el.musicVolumeSlider.value = pct;
      this.el.approvalMusicVolumeSlider.value = pct;
      this.el.valMusicVolume.textContent = `${pct}%`;
      this.el.valApprovalMusicVolume.textContent = `${pct}%`;
      this.audioProcessor.setMusicConfig({ volume: vol });
    };
    this.el.musicVolumeSlider.addEventListener('input', (e) => onMusicVolChange(e.target.value));
    this.el.approvalMusicVolumeSlider.addEventListener('input', (e) => onMusicVolChange(e.target.value));

    this.el.approvalMusicSelect.addEventListener('change', (e) => {
      const mode = e.target.value;
      if (mode === 'custom') {
        this.el.approvalMusicFileBtn.style.display = 'inline-flex';
        if (!this.state.musicFileName) this.el.musicFileInput.click();
        else this._setMusicMode('custom', this.state.musicFileName);
      } else {
        this.el.approvalMusicFileBtn.style.display = 'none';
        this._setMusicMode(mode);
      }
    });
    this.el.approvalMusicFileBtn.addEventListener('click', () => this.el.musicFileInput.click());

    this.el.btnApprovalPreview.addEventListener('click', () => {
      this.el.publishApprovalModal.style.display = 'none';
      if (this.highlightSegments.length > 0) {
        this.activeSegmentIndex = 0;
        this.video.currentTime = this.highlightSegments[0].start;
      }
      this.togglePlay();
    });
    this.el.btnApprovalPublish.addEventListener('click', () => {
      this.el.publishApprovalModal.style.display = 'none';
      this.promptExport();
    });
    const closeApproval = () => {
      this.el.publishApprovalModal.style.display = 'none';
    };
    this.el.btnApprovalReject.addEventListener('click', closeApproval);
    this.el.btnCloseApproval.addEventListener('click', closeApproval);
    this.el.btnClearHighlights.addEventListener('click', () => this.clearHighlights());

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
      ['vibrance', 'valVibrance', (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`],
      ['exposure', 'valExposure', (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`],
      ['shadows', 'valShadows', (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`],
      ['highlights', 'valHighlights', (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`],
      ['temp', 'valTemp', (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`],
      ['hueRed', 'valHueRed', (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`],
      ['hueYellow', 'valHueYellow', (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`],
      ['hueGreen', 'valHueGreen', (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`],
      ['hueBlue', 'valHueBlue', (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`],
      ['huePurple', 'valHuePurple', (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`],
      ['deband', 'valDeband', (v) => `${Math.round(v * 100)}%`],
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

    const atChk = document.getElementById('autoTuneEnabled');
    if (atChk) {
      atChk.checked = localStorage.getItem('flitscut_autotune') !== '0';
      atChk.addEventListener('change', (e) => {
        localStorage.setItem('flitscut_autotune', e.target.checked ? '1' : '0');
        if (e.target.checked && this.hasVideo) this._autoTune(true);
      });
    }
    const atBtn = document.getElementById('btnAutoTune');
    if (atBtn) atBtn.addEventListener('click', () => this._autoTune(true));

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
    this.el.fileInput.addEventListener('change', async (e) => {
      if (e.target.files && e.target.files[0]) {
        const file = e.target.files[0];
        e.target.value = '';
        if (this.hasVideo && !this.pendingAutoClip) {
          const append = confirm('Wil je dit nieuwe stukje achter de huidige video toevoegen?\n\nOK = Toevoegen (behoudt huidige video)\nAnnuleren = Huidige video vervangen');
          if (append) {
            await this._appendVideoClip(file, 'V1');
            return;
          }
        }
        await this.loadVideoBlob(file);
        if (this.pendingAutoClip && this.hasVideo) {
          this.pendingAutoClip = false;
          this.runAutonomousVroonphotoClip();
        }
      }
    });

    this.el.canvasStage.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.el.canvasStage.style.borderColor = '#6366f1';
    });
    this.el.canvasStage.addEventListener('dragleave', () => {
      this.el.canvasStage.style.borderColor = '';
    });
    this.el.canvasStage.addEventListener('drop', async (e) => {
      e.preventDefault();
      this.el.canvasStage.style.borderColor = '';
      const files = Array.from(e.dataTransfer?.files || []).filter(
        (f) => f.type.startsWith('video/') || f.type.startsWith('audio/')
      );
      if (files.length === 0) return;
      let cursor = this.timelineTime;
      for (const file of files) {
        if (file.type.startsWith('video/') && !this.hasVideo) {
          await this.loadVideoBlob(file);
          cursor = this.duration;
        } else {
          const targetTrack = file.type.startsWith('audio/') ? 'A2' : 'V2';
          const added = await this.multiTrack.addMediaFile(file, targetTrack, cursor);
          if (added) cursor += added.duration;
        }
      }
      this.needsRender = true;
    });

    // Demo Clip (inside Help modal)
    const runDemo = async () => {
      this.el.btnDemo.disabled = true;
      this.el.btnDemo.textContent = '⏳ Demo maken...';
      try {
        const blob = await generateDemoVideoBlob();
        this.el.helpModal.style.display = 'none';
        await this.loadVideoBlob(blob);
        this._generateBpmMarkers(120);
      } finally {
        this.el.btnDemo.disabled = false;
        this.el.btnDemo.textContent = '🎬 Demo Clip Laden';
      }
    };
    this.el.btnDemo.addEventListener('click', runDemo);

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
    if (this.el.btnSnapshotPhoto) {
      this.el.btnSnapshotPhoto.addEventListener('click', () => this.promptPhotoSnapshot());
    }
    const applyEnhance = (dark) => {
      Object.assign(this.state, dark ? {
        spatialDenoise: 0.50, temporalDenoise: 0.16, sharpen: 0.36,
        contrast: 1.08, vibrance: 0.22, shadows: 0.18, highlights: -0.10, deband: 0.45
      } : {
        spatialDenoise: 0.32, temporalDenoise: 0.10, sharpen: 0.32,
        contrast: 1.06, vibrance: 0.18, shadows: 0.08, highlights: -0.06, deband: 0.35
      });
      this._syncUI();
      this.needsRender = true;
    };
    document.getElementById('btnEnhanceHD')?.addEventListener('click', () => applyEnhance(false));
    document.getElementById('btnEnhanceDark')?.addEventListener('click', () => applyEnhance(true));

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
      if (!this.hasVideo || e.target.classList.contains('highlight-block')) return;
      const rect = this.el.timelineWrapper.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const clickT = ratio * this.duration;

      const hitSeg = this.highlightSegments.find((s) => clickT >= s.start && clickT <= s.end);
      if (hitSeg) {
        this._openSegmentAudioModal(hitSeg);
        return;
      }
      const hitZone = this.audioZones.find((z) => clickT >= z.start && clickT <= z.end);
      if (hitZone) {
        this._openSegmentAudioModal(hitZone);
        return;
      }
      const start = Math.max(0, Number((clickT - 1.5).toFixed(2)));
      const end = Math.min(this.duration, Number((start + 3.0).toFixed(2)));
      const zone = { start, end, audioMode: 'mute', isZone: true };
      this.audioZones.push(zone);
      this._renderHighlights();
      this._openSegmentAudioModal(zone);
    });

    // Video events
    this.video.addEventListener('play', () => {
      this.audioProcessor.ensureInit();
      this.audioProcessor.startMusic();
      this.el.btnPlayPause.textContent = '⏸';
    });
    this.video.addEventListener('pause', () => {
      if (!this.isExporting) this.audioProcessor.stopMusic();
      this.el.btnPlayPause.textContent = '▶';
    });

    // Export (always ask filename with @Vroonphoto pre-filled)
    this.el.btnExport.addEventListener('click', () => this.promptExport());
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
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        this.multiTrack.splitAtTime(this.timelineTime);
      } else if (e.code === 'Delete' || e.code === 'Backspace') {
        e.preventDefault();
        this.multiTrack.deleteSelectedClip();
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

  async _appendVideoClip(file, trackId = 'V1') {
    const wasPlaying = !this.video.paused || this.mtPlaying;
    const targetTrack = (trackId === 'V2' || trackId === 'V3') ? trackId : 'V1';
    const clipsOnTrack = this.multiTrack.clips.filter((c) => c.trackId === targetTrack);
    const lastEnd = clipsOnTrack.reduce((max, c) => Math.max(max, c.timelineStart + c.duration), 0);
    // Always stitch seamlessly right after the last clip on the track (never leave a black gap!)
    const insertAt = clipsOnTrack.length > 0
      ? lastEnd
      : (targetTrack === 'V1' ? 0 : (this.timelineTime > 0 ? this.timelineTime : 0));
    const added = await this.multiTrack.addMediaFile(file, targetTrack, insertAt);
    if (added && added.mediaEl && added.type === 'video') {
      try {
        added.mediaEl.currentTime = 0.01;
      } catch (_) { }
    }
    if (wasPlaying) {
      this.mtPlaying = true;
      this._lastTickTime = performance.now();
      this.el.btnPlayPause.textContent = '⏸';
    }
    this.needsRender = true;
  }

  async _autoTune(force = false) {
    if (!this.hasVideo) return;
    const chk = document.getElementById('autoTuneEnabled');
    const on = chk ? chk.checked : true;
    if (!force && !on) return;
    const box = document.getElementById('autoTuneStatus');
    const say = (t) => { if (box) box.textContent = t; };
    const token = (this._autoToken = (this._autoToken || 0) + 1);
    if (this.isExporting) return;
    say('🤖 Video analyseren voor beste instellingen…');
    let a = null;
    try {
      a = await analyzeVideo(this.video, {
        shouldAbort: () => token !== this._autoToken || this.isExporting,
        onProgress: (f) => say(`🤖 Video analyseren… ${Math.round(f * 100)}%`)
      });
    } catch (err) {
      console.error(err);
    }
    if (token !== this._autoToken) return;
    if (!a) { say('Auto-analyse niet gelukt op dit apparaat; je kunt de schuiven zelf instellen.'); this.needsRender = true; return; }
    const r = recommend(a, this.waveform);
    Object.assign(this.state, r.state);
    this.autoInfo = { motionFactor: r.motionFactor };
    this._syncUI();
    this._updateAudioParams();
    if (this.glProcessor.resetTemporal) this.glProcessor.resetTemporal();
    this.needsRender = true;
    say('✅ ' + r.summary);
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
      this.el.highlightTotalSlider.max = Math.max(30, Math.round(this.duration));
      this.el.highlightTotalNumber.max = Math.max(30, Math.round(this.duration));
      this.state.trimIn = 0;
      this.state.trimOut = 1;
      this.flashMarkers = [];
      this.highlightSegments = [];
      this.activeSegmentIndex = 0;
      this.timelineTime = 0;
      this.multiTrack.initMainVideoClip(this.video, this.duration, blob.name || 'Hoofdvideo');

      const applyResolution = () => {
        this.srcWidth = this.video.videoWidth || 1280;
        this.srcHeight = this.video.videoHeight || 720;
        this.setAspectRatio(this.state.aspectMode);
      };

      applyResolution();
      this.video.addEventListener('loadeddata', () => { applyResolution(); this.needsRender = true; }, { once: true });
      this.video.addEventListener('canplay', () => { this.needsRender = true; });
      this.video.addEventListener('resize', applyResolution);
      this.video.addEventListener('seeked', () => { this.needsRender = true; });

      this.el.emptyState.style.display = 'none';
      this.el.btnPlayPause.disabled = false;
      this.el.btnStop.disabled = false;
      this.el.btnAddMarker.disabled = false;
      if (this.el.btnSnapshotPhoto) this.el.btnSnapshotPhoto.disabled = false;
      this.el.btnExport.disabled = false;
      this.el.btnAutoBpm.disabled = false;
      this.el.btnDetectBeats.disabled = false;
      this.el.btnClearMarkers.disabled = false;
      this.el.btnAutoHighlights.disabled = false;
      this.el.btnAutoFullTop.disabled = false;
      this.el.btnAutoFullPanel.disabled = false;
      this.el.btnClearHighlights.style.display = 'none';
      this.el.highlightStatus.style.display = 'none';
      this._renderHighlights();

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
      this._autoTune().catch((e) => console.error(e));
    } catch (err) {
      console.error(err);
      this.el.badgeResolution.textContent = 'Fout bij laden';
      alert('Kon deze video niet openen: ' + (err.message || 'onbekende fout'));
    }
  }

  _isMultiTrackActive() {
    if (!this.multiTrack) return false;
    return this.multiTrack.clips.length > 1 || this.multiTrack.clips.some((c) => !c.isMainVideo || c.timelineStart > 0.01);
  }

  togglePlay() {
    if (!this.hasVideo && (!this.multiTrack || this.multiTrack.clips.length === 0)) return;
    this.audioProcessor.ensureInit();

    if (this._isMultiTrackActive()) {
      if (!this.mtPlaying) {
        const totalDur = this.multiTrack.getTotalDuration();
        if (this.timelineTime >= totalDur - 0.05) this.timelineTime = 0;
        // Unlock all extra video/audio elements inside user gesture for iOS Safari
        const activeNow = this.multiTrack.getActiveVideoClipAt(this.timelineTime);
        for (const c of this.multiTrack.clips) {
          if (!c.isMainVideo && c.mediaEl && c !== activeNow) {
            c.mediaEl.play().then(() => { c.mediaEl.pause(); }).catch(() => { });
          }
        }
        this.mtPlaying = true;
        this._lastTickTime = performance.now();
        this.el.btnPlayPause.textContent = '⏸';
        this.audioProcessor.startMusic();
      } else {
        this.mtPlaying = false;
        this.video.pause();
        this.multiTrack.pauseAllExtraMedia();
        this.audioProcessor.stopMusic();
        this.el.btnPlayPause.textContent = '▶';
      }
      return;
    }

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
    const maxWindow = decay * 4.0;
    for (let i = 0; i < this.flashMarkers.length; i++) {
      const dt = time - this.flashMarkers[i];
      if (dt >= 0 && dt < maxWindow) {
        // Smooth ease-in (35ms) + smooth exponential ease-out + tail fade
        const attack = Math.min(1, dt / 0.035);
        const tailFade = 1 - Math.pow(dt / maxWindow, 2);
        const val = attack * Math.exp(-dt / (decay * 0.55)) * tailFade;
        if (val > impulse) impulse = val;
      }
    }
    return impulse;
  }

  _computeCrossfade(time) {
    if (this.highlightSegments.length <= 1) return 0;
    const seg = this.highlightSegments[this.activeSegmentIndex];
    if (!seg || this.activeSegmentIndex === 0) return 0;
    // Hold outgoing frame while seeking so there is zero jump or black/stale frame
    if (this.video.seeking) return 1.0;
    const dt = time - seg.start;
    const fadeDur = 0.30;
    if (dt >= 0 && dt < fadeDur) {
      const p = dt / fadeDur;
      return 1.0 - p;
    }
    return 0;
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
    const fmtPct = (v) => `${v > 0 ? '+' : ''}${Math.round((v || 0) * 100)}%`;
    setVal('vibrance', this.state.vibrance || 0, 'valVibrance', fmtPct(this.state.vibrance));
    setVal('exposure', this.state.exposure || 0, 'valExposure', fmtPct(this.state.exposure));
    setVal('shadows', this.state.shadows || 0, 'valShadows', fmtPct(this.state.shadows));
    setVal('highlights', this.state.highlights || 0, 'valHighlights', fmtPct(this.state.highlights));
    setVal('temp', this.state.temp || 0, 'valTemp', fmtPct(this.state.temp));
    setVal('hueRed', this.state.hueRed || 0, 'valHueRed', fmtPct(this.state.hueRed));
    setVal('hueYellow', this.state.hueYellow || 0, 'valHueYellow', fmtPct(this.state.hueYellow));
    setVal('hueGreen', this.state.hueGreen || 0, 'valHueGreen', fmtPct(this.state.hueGreen));
    setVal('hueBlue', this.state.hueBlue || 0, 'valHueBlue', fmtPct(this.state.hueBlue));
    setVal('huePurple', this.state.huePurple || 0, 'valHuePurple', fmtPct(this.state.huePurple));
    setVal('deband', this.state.deband != null ? this.state.deband : 0.35, 'valDeband', `${Math.round((this.state.deband != null ? this.state.deband : 0.35) * 100)}%`);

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

  setAspectRatio(mode) {
    this.state.aspectMode = mode;
    if (!this.hasVideo) return;

    const srcAspect = this.srcWidth / Math.max(1, this.srcHeight);
    let dstAspect = srcAspect;
    if (mode === '9:16') dstAspect = 9 / 16;
    else if (mode === '4:5') dstAspect = 4 / 5;
    else if (mode === '1:1') dstAspect = 1;
    else if (mode === '16:9') dstAspect = 16 / 9;

    const maxDim = this.isIOS ? 960 : 1280;
    let w, h;
    if (dstAspect >= 1) {
      w = mode === 'original' ? Math.min(this.srcWidth, this.isIOS ? 960 : 1920) : maxDim;
      h = Math.round(w / dstAspect);
    } else {
      h = maxDim;
      w = Math.round(h * dstAspect);
    }
    // Keep even dimensions for video encoders
    w = w % 2 === 0 ? w : w - 1;
    h = h % 2 === 0 ? h : h - 1;

    if (srcAspect > dstAspect) {
      this.state.cropScale = [dstAspect / srcAspect, 1.0];
    } else {
      this.state.cropScale = [1.0, srcAspect / dstAspect];
    }

    this.glProcessor.resize(w, h);
    this.el.badgeResolution.textContent = `${w}×${h} (${mode === 'original' ? 'Origineel' : mode}) • ${this.duration.toFixed(1)}s`;
    this.needsRender = true;
  }

  _setMusicMode(mode, fileName = '') {
    this.state.musicMode = mode;
    if (fileName) this.state.musicFileName = fileName;
    const labels = {
      none: 'Geen muziek',
      house: '🎧 Festival House',
      trap: '🔥 Dark Trap',
      concert: '🎸 Live Energy',
      lofi: '🌅 Chill Lo-Fi',
      custom: this.state.musicFileName ? `📁 ${this.state.musicFileName}` : '📁 Eigen Muziek'
    };
    this.el.musicFileLabel.textContent = labels[mode] || 'Geen muziek';
    document.querySelectorAll('.chip[data-music]').forEach((c) => {
      c.classList.toggle('active', c.dataset.music === mode);
    });
    this.el.approvalMusicSelect.value = mode;
    this.el.approvalMusicFileBtn.style.display = mode === 'custom' ? 'inline-flex' : 'none';
    this.audioProcessor.setMusicConfig({ mode, volume: this.state.musicVolume });
  }

  async runAutonomousVroonphotoClip() {
    if (!this.hasVideo) {
      this.pendingAutoClip = true;
      this.el.fileInput.click();
      return;
    }
    document.querySelector('.tab-btn[data-tab="socials"]')?.click();
    this.el.btnAutoFullTop.disabled = true;
    this.el.btnAutoFullPanel.disabled = true;
    this.el.btnAutoFullTop.textContent = '⏳ Bezig...';
    this.el.btnAutoFullPanel.textContent = '⏳ Maakt spetterende clip...';

    try {
      // 1. Apply @Vroonphoto Aftermovie settings (or saved personal style)
      const savedRaw = localStorage.getItem('flitscut_vroonphoto_style');
      if (savedRaw) {
        this._loadSavedStyle(false);
      } else {
        this.state.highlightStyle = 'vroonphoto';
        this.state.spatialDenoise = 0.28;
        this.state.temporalDenoise = 0.10;
        this.state.sharpen = 0.25;
        this.state.flashIntensity = 0.25;
        this.state.zoomPunch = 0.14;
        this.state.rgbSplit = 0.0;
        this.state.shake = 0.0;
        this.state.contrast = 1.0;
        this.state.saturation = 1.0;
        this.state.bloom = 0.0;
        this.state.audioDenoiseEnabled = true;
        this.state.rhythmicCuts = true;
        this.state.hookFirst = true;
        this.state.showProgressBar = true;
        // Auto-pick optimal social duration (30s for <=90s source, 45s for longer)
        this.state.highlightTargetSec = this.duration > 90 ? 45 : Math.min(30, Math.max(10, Math.round(this.duration * 0.6)));
        this.state.highlightClipSec = 2.2;
        this._syncUI();
        this._updateAudioParams();
      }

      // 2. Run AI scan focused on people, colors & emotion
      await this.generateAutoHighlights();

      // 3. Show Publication Approval Modal
      const totalSec = this.highlightSegments.reduce((acc, s) => acc + (s.end - s.start), 0);
      const fmt = this.state.aspectMode === 'original' ? 'Origineel' : this.state.aspectMode;
      this.el.approvalSummary.innerHTML =
        `Er is zelfstandig een clip samengesteld van <strong>${totalSec.toFixed(1)}s</strong> (${this.highlightSegments.length} scènes op basis van mensen, kleuren &amp; emotie) in formaat <strong>${fmt}</strong>, met frisse ruisonderdrukking en vloeiende overgangen.<br><br>Geef je toestemming om deze clip te exporteren als <strong>@Vroonphoto</strong> voor publicatie?`;
      this.el.publishApprovalModal.style.display = 'flex';
    } finally {
      this.el.btnAutoFullTop.disabled = false;
      this.el.btnAutoFullPanel.disabled = false;
      this.el.btnAutoFullTop.textContent = '✨ Auto Spetterende Clip';
      this.el.btnAutoFullPanel.textContent = '✨ Auto: Maak Spetterende Clip';
    }
  }

  async generateAutoHighlights() {
    if (!this.hasVideo) return;
    this.video.pause();
    this.el.btnAutoHighlights.disabled = true;
    this.el.btnAutoHighlights.textContent = '⏳ Slimme scan bezig...';
    this.el.highlightStatus.style.display = 'block';
    this.el.highlightStatus.textContent = 'Scannen op mensen, kleuren, expressie & emotie...';

    try {
      const targetTotal = Math.min(this.duration, Math.max(3, this.state.highlightTargetSec));
      const segLen = Math.min(this.duration, Math.max(0.5, this.state.highlightClipSec));
      const numSegs = Math.max(1, Math.round(targetTotal / segLen));

      // Sample up to 32 distributed frames on a tiny 64x36 canvas (zero OOM on iOS!)
      const sampleCount = Math.min(32, Math.max(numSegs + 4, Math.floor(this.duration / 2.5)));
      const scanCanvas = document.createElement('canvas');
      scanCanvas.width = 64;
      scanCanvas.height = 36;
      const scanCtx = scanCanvas.getContext('2d', { willReadFrequently: true });

      const scores = [];
      let prevData = null;

      for (let i = 0; i < sampleCount; i++) {
        const t = ((i + 0.5) / sampleCount) * Math.max(0.5, this.duration - segLen);
        this.video.currentTime = t;
        await new Promise((r) => {
          const done = () => {
            this.video.removeEventListener('seeked', done);
            r();
          };
          this.video.addEventListener('seeked', done);
          setTimeout(done, 450);
        });

        scanCtx.drawImage(this.video, 0, 0, 64, 36);
        const img = scanCtx.getImageData(0, 0, 64, 36).data;

        // Scoring: People (skin tones in center), Rich Colors, Emotion (sharp expression + audio)
        let vibrancy = 0;
        let sharpness = 0;
        let peopleScore = 0;
        let lumaSum = 0;
        let motion = 0;
        let samples = 0;

        for (let py = 0; py < 36; py += 2) {
          for (let px = 0; px < 64; px += 2) {
            const p = (py * 64 + px) * 4;
            const r = img[p], g = img[p + 1], b = img[p + 2];
            const nr = img[p + 4] ?? r, ng = img[p + 5] ?? g, nb = img[p + 6] ?? b;
            const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;

            // Center-weighted subject focus (where faces/people/performers appear)
            const inCenter = px >= 14 && px <= 50 && py >= 6 && py <= 30;
            const wCenter = inCenter ? 1.6 : 0.8;

            // Natural skin-tone heuristic (detects people/faces in warm & neutral lighting)
            const isSkin = r > 75 && g > 40 && b > 20 && r > g && r > b && (r - g) > 10 && (maxC - minC) > 12;
            if (isSkin) {
              peopleScore += inCenter ? 95 : 35;
            }

            vibrancy += (maxC - minC) * wCenter;
            sharpness += (Math.abs(r - nr) + Math.abs(g - ng) + Math.abs(b - nb)) * wCenter;
            lumaSum += lum;
            if (prevData) {
              motion += Math.abs(r - prevData[p]) + Math.abs(g - prevData[p + 1]) + Math.abs(b - prevData[p + 2]);
            }
            samples++;
          }
        }
        prevData = new Uint8ClampedArray(img);

        // Penalize pitch-black or blown-out white frames
        const avgLuma = lumaSum / Math.max(1, samples);
        const exposureFactor = (avgLuma > 25 && avgLuma < 230) ? 1.0 : 0.45;

        let audioBonus = 0;
        for (const pk of this.detectedPeaks) {
          if (Math.abs(pk - t) < segLen) audioBonus += 6000;
        }

        const totalScore = (peopleScore * 1.4 + vibrancy * 0.75 + sharpness * 0.95 + motion * 1.1 + audioBonus) * exposureFactor;
        scores.push({ time: t, score: totalScore });
      }

      // Pick top non-overlapping segments
      scores.sort((a, b) => b.score - a.score);
      const chosen = [];
      for (const item of scores) {
        if (chosen.length >= numSegs) break;
        const overlaps = chosen.some((c) => Math.abs(c.start - item.time) < segLen * 0.95);
        if (!overlaps) {
          const start = Math.max(0, Number(item.time.toFixed(2)));
          const end = Math.min(this.duration, Number((start + segLen).toFixed(2)));
          chosen.push({ start, end, score: item.score });
        }
      }

      if (this.state.hookFirst && chosen.length > 2) {
        // 3-Act Story Arc (Hook -> Afwisselend Sfeer/Actie -> Climax Finale)
        const hook = chosen.shift();
        const finale = chosen.shift();
        chosen.sort((a, b) => a.start - b.start);
        chosen.unshift(hook);
        chosen.push(finale);
      } else if (this.state.hookFirst && chosen.length === 2) {
        // Strongest first
      } else {
        chosen.sort((a, b) => a.start - b.start);
      }

      // Apply CapCut Rhythmic Tempo (alternating snappy short cuts & breathing shots)
      if (this.state.rhythmicCuts && chosen.length > 2) {
        const rhythmPattern = [0.68, 1.15, 0.82, 1.38];
        for (let i = 0; i < chosen.length; i++) {
          const mult = rhythmPattern[i % rhythmPattern.length];
          const dur = Math.max(0.5, segLen * mult);
          chosen[i].end = Math.min(this.duration, Number((chosen[i].start + dur).toFixed(2)));
        }
      }

      // Trim the final segment slightly so total duration matches targetTotal accurately
      let running = 0;
      for (let i = 0; i < chosen.length; i++) {
        const dur = chosen[i].end - chosen[i].start;
        if (running + dur > targetTotal && i > 0) {
          chosen[i].end = Number((chosen[i].start + Math.max(0.5, targetTotal - running)).toFixed(2));
          chosen.length = i + 1;
          break;
        }
        running += dur;
      }

      this.highlightSegments = chosen;
      this.activeSegmentIndex = 0;
      this.timelineTime = 0;
      this.multiTrack.setAISegmentsOnV1(chosen, this.video, this.duration, 'Auto Scène');

      // Place a flashy impact marker at each highlight cut!
      this.flashMarkers = chosen.map((s) => s.start);
      this._renderMarkers();
      this._renderHighlights();

      const totalSec = chosen.reduce((acc, s) => acc + (s.end - s.start), 0);
      const styleLabel = this.state.highlightStyle === 'vroonphoto' ? '🎸 @Vroonphoto Aftermovie' : '✨ Social Clip';
      this.el.highlightStatus.textContent = `${styleLabel}: ${chosen.length} clips (${totalSec.toFixed(1)}s) • Hook → Opbouw → Finale`;
      this.el.btnClearHighlights.style.display = 'inline-flex';
      this.el.btnClearHighlights.disabled = false;

      if (chosen.length > 0) {
        this.video.currentTime = chosen[0].start;
        this.glProcessor.resetTemporal();
        this.needsRender = true;
      }
    } finally {
      this.el.btnAutoHighlights.disabled = false;
      this.el.btnAutoFullTop.disabled = false;
      this.el.btnAutoFullPanel.disabled = false;
      this.el.btnAutoHighlights.textContent = '✨ Genereer Social Clip';
    }
  }

  clearHighlights() {
    this.highlightSegments = [];
    this.audioZones = [];
    this._editingAudioTarget = null;
    this.activeSegmentIndex = 0;
    this.timelineTime = 0;
    this.mtPlaying = false;
    this._lastTickTime = performance.now();
    this._lastRenderedClipId = null;
    this._mtCrossfadeStart = 0;
    this.pendingTrackTarget = 'V2';
    this.el.btnClearHighlights.style.display = 'none';
    this.el.highlightStatus.style.display = 'none';
    this._renderHighlights();
  }

  _openSegmentAudioModal(seg) {
    this._editingAudioTarget = seg;
    this.el.segmentAudioRange.textContent = `${seg.start.toFixed(1)}s – ${seg.end.toFixed(1)}s`;
    this.el.btnSegAudioDelete.style.display = seg.isZone ? 'block' : 'none';
    this.el.segmentAudioModal.style.display = 'flex';
  }

  _renderHighlights() {
    this.el.highlightsLayer.innerHTML = '';
    if (!this.hasVideo) return;
    const allBlocks = [...this.highlightSegments, ...this.audioZones];
    for (const seg of allBlocks) {
      const el = document.createElement('div');
      el.className = 'highlight-block';
      if (seg.isZone) el.classList.add('audio-zone');
      if (seg.audioMode === 'mute') {
        el.classList.add('muted');
        el.textContent = '🔇';
      } else if (seg.audioMode === 'fade') {
        el.classList.add('fade');
        el.textContent = '📉';
      }
      el.style.left = `${(seg.start / this.duration) * 100}%`;
      el.style.width = `${((seg.end - seg.start) / this.duration) * 100}%`;
      el.title = `Stukje ${seg.start.toFixed(1)}s – ${seg.end.toFixed(1)}s (dubbelklik voor geluid uit / wegfaden)`;
      el.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        this._openSegmentAudioModal(seg);
      });
      this.el.highlightsLayer.appendChild(el);
    }
  }

  _renderSocialOverlay(t) {
    const hasHook = Boolean(this.state.hookText && this.state.hookText.trim());
    const hasBar = this.state.showProgressBar;
    if (!hasHook && !hasBar) return null;

    const w = this.canvas.width || 720;
    const h = this.canvas.height || 720;
    if (this.overlayCanvas.width !== w || this.overlayCanvas.height !== h) {
      this.overlayCanvas.width = w;
      this.overlayCanvas.height = h;
    }

    const ctx = this.overlayCtx;
    ctx.clearRect(0, 0, w, h);

    // Compute progress ratio across either highlight reel or trimmed clip
    let progress = 0;
    let elapsed = 0;
    if (this.highlightSegments.length > 0) {
      const total = Math.max(0.1, this.highlightSegments.reduce((a, s) => a + (s.end - s.start), 0));
      let before = 0;
      for (let i = 0; i < this.activeSegmentIndex && i < this.highlightSegments.length; i++) {
        before += (this.highlightSegments[i].end - this.highlightSegments[i].start);
      }
      const curSeg = this.highlightSegments[this.activeSegmentIndex];
      const cur = curSeg ? Math.max(0, t - curSeg.start) : 0;
      elapsed = before + cur;
      progress = Math.min(1, Math.max(0, elapsed / total));
    } else {
      const s = this.state.trimIn * this.duration;
      const e = this.state.trimOut * this.duration;
      elapsed = Math.max(0, t - s);
      progress = Math.min(1, Math.max(0, elapsed / Math.max(0.1, e - s)));
    }

    // 1. Catchy Progress Bar (bottom edge)
    if (hasBar) {
      const barH = Math.max(5, Math.round(h * 0.008));
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(0, h - barH, w, barH);
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#6366f1');
      grad.addColorStop(0.5, '#06b6d4');
      grad.addColorStop(1, '#f59e0b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, h - barH, w * progress, barH);
    }

    // 2. CapCut Hook Caption (bouncy pop-in during first 4 seconds, or visible in pause)
    if (hasHook && (this.video.paused || elapsed < 4.0)) {
      const text = this.state.hookText.trim().toUpperCase();
      const pop = this.video.paused ? 1 : Math.min(1, elapsed / 0.18);
      const scale = 0.8 + 0.2 * Math.sin(pop * Math.PI * 0.5);
      const fontSize = Math.max(22, Math.round(w * 0.055));
      const yPos = Math.round(h * 0.18);

      ctx.save();
      ctx.translate(w / 2, yPos);
      ctx.scale(scale, scale);
      ctx.font = `900 ${fontSize}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (this.state.captionStyle === 'neon') {
        const metrics = ctx.measureText(text);
        const padX = fontSize * 0.55;
        const boxW = Math.min(w * 0.9, metrics.width + padX * 2);
        const boxH = fontSize * 1.55;
        const g = ctx.createLinearGradient(-boxW / 2, 0, boxW / 2, 0);
        g.addColorStop(0, 'rgba(99, 102, 241, 0.92)');
        g.addColorStop(1, 'rgba(236, 72, 153, 0.92)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, boxH * 0.35);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(text, 0, 1, w * 0.85);
      } else if (this.state.captionStyle === 'clean') {
        ctx.shadowColor = 'rgba(0,0,0,0.75)';
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(text, 0, 0, w * 0.88);
      } else {
        // CapCut Bold: bright yellow/white with thick black stroke
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(4, fontSize * 0.18);
        ctx.strokeStyle = '#000000';
        ctx.strokeText(text, 0, 0, w * 0.88);
        ctx.fillStyle = '#facc15';
        ctx.fillText(text, 0, 0, w * 0.88);
      }
      ctx.restore();
    }

    return this.overlayCanvas;
  }

  _startRenderLoop() {
    const tick = (now = performance.now()) => {
      const dtSec = Math.min(0.1, Math.max(0, (now - this._lastTickTime) / 1000));
      this._lastTickTime = now;

      if (this._isMultiTrackActive() && !this.isExporting) {
        const totalDur = this.multiTrack.getTotalDuration();
        if (this.mtPlaying) {
          this.timelineTime += dtSec * this.state.playbackSpeed;
          if (this.timelineTime >= totalDur) {
            if (this.state.loop) {
              this.timelineTime = 0;
            } else {
              this.timelineTime = totalDur;
              this.mtPlaying = false;
              this.video.pause();
              this.multiTrack.pauseAllExtraMedia();
              this.audioProcessor.stopMusic();
              this.el.btnPlayPause.textContent = '▶';
            }
          }
        }
        this.multiTrack.setCurrentTime(this.timelineTime);
        this.multiTrack.syncAudioClipsAt(this.timelineTime, this.mtPlaying);

        const activeClip = this.multiTrack.getActiveVideoClipAt(this.timelineTime);
        if (!activeClip && this.mtPlaying) {
          // Skip any black gap automatically by jumping to the next video clip
          const nextClip = this.multiTrack.clips
            .filter((c) => c.type === 'video' && c.timelineStart > this.timelineTime)
            .sort((a, b) => a.timelineStart - b.timelineStart)[0];
          if (nextClip) {
            this.timelineTime = nextClip.timelineStart;
          } else if (this.state.loop) {
            this.timelineTime = 0;
          } else {
            this.mtPlaying = false;
            this.el.btnPlayPause.textContent = '▶';
          }
        }
        if (activeClip && activeClip.mediaEl && activeClip.mediaEl.readyState >= 2) {
          const targetOffset = activeClip.sourceStart + (this.timelineTime - activeClip.timelineStart);
          if (this.mtPlaying) {
            activeClip.mediaEl.playbackRate = this.state.playbackSpeed;
            if (activeClip.mediaEl.paused) {
              activeClip.mediaEl.play().catch(() => { });
            } else if (Math.abs(activeClip.mediaEl.currentTime - targetOffset) > 0.85 && !activeClip.mediaEl.seeking) {
              // Only resync if drift is large (>0.85s) so we never cause micro-seeks/blinking
              activeClip.mediaEl.currentTime = Math.max(0, Math.min(activeClip.mediaDuration - 0.05, targetOffset));
            }
          } else if (!activeClip.mediaEl.paused) {
            activeClip.mediaEl.pause();
          }

          for (const c of this.multiTrack.clips) {
            if (c.type === 'video' && c.mediaEl !== activeClip.mediaEl && !c.mediaEl.paused) {
              c.mediaEl.pause();
            }
          }

          if (activeClip.id !== this._lastRenderedClipId) {
            if (this._lastRenderedClipId !== null) {
              this._mtCrossfadeStart = now;
              this._activeTransitionType = activeClip.transitionIn ?? this.state.transType;
            }
            this._lastRenderedClipId = activeClip.id;
          }

          let crossfade = 0;
          if (this._mtCrossfadeStart > 0) {
            const elapsed = (now - this._mtCrossfadeStart) / 1000;
            if (elapsed < 0.30) {
              crossfade = 1.0 - (elapsed / 0.30);
            } else {
              this._mtCrossfadeStart = 0;
            }
          }

          // Skip rendering while actively seeking so preserveDrawingBuffer holds the crisp frame without blinking
          if (!activeClip.mediaEl.seeking) {
            const cw = this.canvas.width || 1280;
            const ch = this.canvas.height || 720;
            const vw = activeClip.mediaEl.videoWidth || cw;
            const vh = activeClip.mediaEl.videoHeight || ch;
            const srcAspect = vw / Math.max(1, vh);
            const dstAspect = cw / Math.max(1, ch);
            this.state.cropScale = srcAspect > dstAspect
              ? [dstAspect / srcAspect, 1.0]
              : [1.0, srcAspect / dstAspect];

            this.state.keepPrevFrame = true;
            const impulse = this._computeImpulse(this.timelineTime);
            const overlay = this._renderSocialOverlay(this.timelineTime);
            const renderParams = (crossfade > 0.005 && this._activeTransitionType !== undefined)
              ? { ...this.state, transType: this._activeTransitionType }
              : this.state;
            this.glProcessor.render(activeClip.mediaEl, renderParams, this.timelineTime, impulse, crossfade, overlay);
          }
        }
        requestAnimationFrame(tick);
        return;
      }

      if (this.hasVideo && this.video.readyState >= 2) {
        const t = this.video.currentTime;
        this.timelineTime = t;
        this.multiTrack.setCurrentTime(t);
        const startSec = this.state.trimIn * this.duration;
        const endSec = this.state.trimOut * this.duration;

        // Enforce highlight segments or trim bounds during playback
        if (!this.video.paused && !this.isExporting) {
          if (this.highlightSegments.length > 0) {
            const seg = this.highlightSegments[this.activeSegmentIndex];
            // Pre-fade audio 90ms before cut for a smooth glide without clicks
            if (seg && t >= seg.end - 0.09 && !this._isTransitionFading) {
              this._isTransitionFading = true;
              this.audioProcessor.fadeOut(0.08);
            }
            if (!seg || t >= seg.end) {
              this._isTransitionFading = false;
              this.activeSegmentIndex++;
              if (this.activeSegmentIndex >= this.highlightSegments.length) {
                if (this.state.loop) {
                  this.activeSegmentIndex = 0;
                  this.video.currentTime = this.highlightSegments[0].start;
                  this.video.addEventListener('seeked', () => this.audioProcessor.fadeIn(0.12), { once: true });
                } else {
                  this.activeSegmentIndex = 0;
                  this.video.pause();
                  this.audioProcessor.fadeIn(0.05);
                }
              } else {
                this.video.currentTime = this.highlightSegments[this.activeSegmentIndex].start;
                this.video.addEventListener('seeked', () => this.audioProcessor.fadeIn(0.12), { once: true });
              }
            }
          } else if (t >= endSec) {
            if (this.state.loop) {
              this.audioProcessor.fadeOut(0.025);
              this.video.currentTime = startSec;
              this.video.addEventListener('seeked', () => this.audioProcessor.fadeIn(0.045), { once: true });
              this.glProcessor.resetTemporal();
            } else {
              this.video.pause();
            }
          }
        }

        if (!this.video.paused || this.needsRender) {
          this._lastPausedRender = now;
          const impulse = this._computeImpulse(t);
          const crossfade = this._computeCrossfade(t);
          this.state.keepPrevFrame = this.highlightSegments.length > 1;
          const overlay = this._renderSocialOverlay(t);
          this.glProcessor.render(this.video, this.state, t, impulse, crossfade, overlay);
          this._updatePlayhead();
          this.needsRender = false;
        }

        if (!this.video.paused) {
          // Per-segment / audio-zone mute or fade-out
          let segGain = 1.0;
          const activeSeg = this.highlightSegments.length > 0
            ? this.highlightSegments[this.activeSegmentIndex]
            : null;
          const activeZone = this.audioZones.find((z) => t >= z.start && t <= z.end);
          const audioTarget = (activeSeg && activeSeg.audioMode && activeSeg.audioMode !== 'normal')
            ? activeSeg
            : activeZone;

          if (audioTarget) {
            if (audioTarget.audioMode === 'mute') {
              segGain = 0.0;
            } else if (audioTarget.audioMode === 'fade') {
              const span = Math.max(0.1, audioTarget.end - audioTarget.start);
              const p = Math.max(0, Math.min(1, (t - audioTarget.start) / span));
              segGain = Math.max(0, 1.0 - p * 1.05);
            }
          }
          this.audioProcessor.setClipAudioGain(segGain);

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

  _calcExportSize(choice) {
    const cw = this.canvas.width || 1280, ch = this.canvas.height || 720;
    const aspect = cw / Math.max(1, ch);
    const even = (v) => { const r = Math.max(2, Math.round(v)); return r % 2 === 0 ? r : r - 1; };
    if (choice === 'original') {
      const sw = this.srcWidth || cw, sh = this.srcHeight || ch;
      if (this.state.aspectMode === 'original') return [even(sw), even(sh)];
      return aspect >= 1 ? [even(sw), even(sw / aspect)] : [even(sh * aspect), even(sh)];
    }
    const shortSide = parseInt(choice, 10);
    if (!shortSide) return [cw, ch];
    return aspect >= 1
      ? [even(shortSide * aspect), even(shortSide)]
      : [even(shortSide), even(shortSide / aspect)];
  }

  promptExport() {
    if (!this.hasVideo || this.isExporting) return;
    const input = this.el.exportFilenameInput;
    const resSel = document.getElementById('exportResolutionSelect');
    const resInfo = document.getElementById('exportResolutionInfo');
    if (!input.value.trim()) input.value = '@Vroonphoto';
    if (resSel) {
      const saved = localStorage.getItem('flitscut_export_res');
      if (saved && Array.from(resSel.options).some((o) => o.value === saved)) resSel.value = saved;
      else resSel.value = this.isIOS ? '720' : '1080';
    }
    const updateInfo = () => {
      if (!resSel || !resInfo) return;
      const [w, h] = this._calcExportSize(resSel.value);
      const warn = (this.isIOS && Math.max(w, h) > 1920) ? ' • Let op: 2K/4K gebruikt veel geheugen op iPad/iPhone.' : '';
      resInfo.textContent = `Uitvoer: ${w}×${h} px${warn}`;
    };
    updateInfo();
    if (resSel) resSel.addEventListener('change', updateInfo);
    this.el.exportNameModal.style.display = 'flex';
    setTimeout(() => {
      input.focus();
      input.select();
    }, 50);

    const cleanup = () => {
      this.el.exportNameModal.style.display = 'none';
      this.el.btnConfirmExportName.removeEventListener('click', onConfirm);
      this.el.btnCancelExportName.removeEventListener('click', onCancel);
      this.el.btnCloseExportName.removeEventListener('click', onCancel);
      input.removeEventListener('keydown', onKey);
      if (resSel) resSel.removeEventListener('change', updateInfo);
    };

    const onConfirm = () => {
      const raw = input.value.trim() || '@Vroonphoto';
      const safeName = raw.replace(/[\\/:*?"<>|]/g, '-');
      const choice = resSel ? resSel.value : 'auto';
      if (resSel) localStorage.setItem('flitscut_export_res', choice);
      const size = this._calcExportSize(choice);
      cleanup();
      this.exportVideo(safeName, size);
    };

    const onCancel = () => cleanup();
    const onKey = (e) => {
      if (e.key === 'Enter') onConfirm();
      if (e.key === 'Escape') onCancel();
    };

    this.el.btnConfirmExportName.addEventListener('click', onConfirm);
    this.el.btnCancelExportName.addEventListener('click', onCancel);
    this.el.btnCloseExportName.addEventListener('click', onCancel);
    input.addEventListener('keydown', onKey);
  }

  async exportVideo(customName = '@Vroonphoto', targetSize = null) {
    if (!this.hasVideo || this.isExporting) return;

    this.isExporting = true;
    this.exportCancelled = false;
    const prevCompare = this.state.compare;
    const prevW = this.canvas.width, prevH = this.canvas.height;
    if (targetSize && targetSize[0] && targetSize[1] && (targetSize[0] !== prevW || targetSize[1] !== prevH)) {
      this.glProcessor.resize(targetSize[0], targetSize[1]);
      this.glProcessor.resetTemporal();
      this.needsRender = true;
    }
    this.state.compare = false; // Never bake split-screen line into export
    this.el.compareDivider.style.display = 'none';

    this.el.exportOverlay.style.display = 'flex';
    this.el.exportProgressBar.style.width = '0%';
    this.el.exportStatusText.textContent = 'Opname voorbereiden...';

    const segments = this.highlightSegments.length > 0
      ? this.highlightSegments
      : [{ start: this.state.trimIn * this.duration, end: this.state.trimOut * this.duration }];
    const totalSpan = Math.max(0.1, segments.reduce((a, s) => a + (s.end - s.start), 0));
    const targetBitrate = exportBitrate(this.canvas.width, this.canvas.height, this.autoInfo ? this.autoInfo.motionFactor : 0.3);

    this.video.pause();

    if (!this._isMultiTrackActive() && this.state.musicMode === 'none') {
      try {
        const wcRes = await exportWithWebCodecs({
          video: this.video,
          canvas: this.canvas,
          glProcessor: this.glProcessor,
          state: this.state,
          segments,
          bitrate: targetBitrate,
          computeImpulse: (t) => this._computeImpulse(t),
          computeCrossfade: (t) => this._computeCrossfade(t),
          renderOverlay: (t) => this._renderSocialOverlay(t),
          isCancelled: () => this.exportCancelled,
          onProgress: (pct) => { this.el.exportProgressBar.style.width = `${pct.toFixed(1)}%`; },
          onStatus: (txt) => { this.el.exportStatusText.textContent = txt; }
        });
        if (wcRes) {
          this.state.compare = prevCompare;
          this.el.compareDivider.style.display = prevCompare ? 'block' : 'none';
          if (this.canvas.width !== prevW || this.canvas.height !== prevH) {
            this.glProcessor.resize(prevW, prevH);
            this.glProcessor.resetTemporal();
            this.needsRender = true;
          }
          this.el.exportOverlay.style.display = 'none';
          this.isExporting = false;
          if (!wcRes.cancelled && wcRes.blob) {
            const baseName = customName.replace(/\.(mp4|webm)$/i, '');
            this._openSaveDialog(wcRes.blob, `${baseName}.mp4`);
          }
          return;
        }
      } catch (wcErr) {
        console.warn('WebCodecs export viel terug op MediaRecorder:', wcErr);
      }
    }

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
    const recorderOptions = {
      videoBitsPerSecond: targetBitrate
    };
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

    recorder.start(500);
    let recordedBefore = 0;

    for (let i = 0; i < segments.length; i++) {
      if (this.exportCancelled) break;
      const seg = segments[i];
      this.activeSegmentIndex = i;
      this.el.exportStatusText.textContent = segments.length > 1
        ? `Highlight clip ${i + 1}/${segments.length} opnemen...`
        : 'Beelden & audio ruisonderdrukking worden opgenomen...';

      if (i > 0) {
        this.audioProcessor.fadeOut(0.035);
        await new Promise((r) => setTimeout(r, 40));
        if (recorder.state === 'recording') recorder.pause();
      }
      this.video.currentTime = seg.start;
      if (segments.length <= 1) this.glProcessor.resetTemporal();
      await new Promise((r) => {
        const onSeek = () => {
          this.video.removeEventListener('seeked', onSeek);
          r();
        };
        this.video.addEventListener('seeked', onSeek);
        setTimeout(onSeek, 500);
      });
      if (i > 0 && recorder.state === 'paused') {
        recorder.resume();
      }
      this.audioProcessor.fadeIn(0.045);

      this.video.playbackRate = this.state.playbackSpeed;
      await this.video.play();

      await new Promise((resolveSeg) => {
        const monitor = setInterval(() => {
          const cur = Math.max(0, this.video.currentTime - seg.start);
          const pct = Math.min(100, ((recordedBefore + cur) / totalSpan) * 100);
          this.el.exportProgressBar.style.width = `${pct.toFixed(1)}%`;

          if (this.video.currentTime >= seg.end - 0.03 || this.video.ended || this.exportCancelled) {
            clearInterval(monitor);
            this.video.pause();
            recordedBefore += (seg.end - seg.start);
            resolveSeg();
          }
        }, 40);
      });
    }

    if (recorder.state !== 'inactive') recorder.stop();

    await finished;

    this.state.compare = prevCompare;
    this.el.compareDivider.style.display = prevCompare ? 'block' : 'none';
    if (this.canvas.width !== prevW || this.canvas.height !== prevH) {
      this.glProcessor.resize(prevW, prevH);
      this.glProcessor.resetTemporal();
      this.needsRender = true;
    }
    this.el.exportOverlay.style.display = 'none';
    this.isExporting = false;
    this.audioProcessor.stopMusic();

    if (!this.exportCancelled && chunks.length > 0) {
      const actualMime = mimeType || recorder.mimeType || 'video/mp4';
      const ext = actualMime.includes('mp4') ? 'mp4' : 'webm';
      const outBlob = new Blob(chunks, { type: actualMime });
      const baseName = customName.replace(/\.(mp4|webm)$/i, '');
      const filename = `${baseName}.${ext}`;
      this._openSaveDialog(outBlob, filename);
    }
  }

  _openSaveDialog(blob, filename) {
    const modal = document.getElementById('saveExportModal');
    const sub = document.getElementById('saveExportSubtitle');
    const btnPick = document.getElementById('btnSavePickFolder');
    const btnShare = document.getElementById('btnSaveShareSheet');
    const btnOpen = document.getElementById('btnSaveOpenTab');
    const btnDl = document.getElementById('btnSaveDirectDownload');
    const msgEl = document.getElementById('saveExportMsg');
    const btnClose = document.getElementById('btnCloseSaveExport');
    if (!modal) return;

    const mb = (blob.size / 1048576).toFixed(1);
    if (sub) sub.textContent = `${filename} • ${mb} MB`;
    if (msgEl) { msgEl.style.display = 'none'; msgEl.textContent = ''; }

    const blobUrl = URL.createObjectURL(blob);
    if (btnOpen) btnOpen.href = blobUrl;

    const cleanMime = filename.endsWith('.png') ? 'image/png'
      : (filename.endsWith('.jpg') || filename.endsWith('.jpeg')) ? 'image/jpeg'
      : (filename.endsWith('.tif') || filename.endsWith('.tiff')) ? 'image/tiff'
      : filename.endsWith('.webm') ? 'video/webm' : 'video/mp4';
    const canPick = typeof window.showSaveFilePicker === 'function';
    const isApple = /iPad|iPhone|iPod|Macintosh/i.test(navigator.userAgent) && (navigator.maxTouchPoints > 1 || /iPad|iPhone|iPod/i.test(navigator.userAgent));
    const canShare = typeof navigator.share === 'function' && (isApple || !navigator.canShare || navigator.canShare({ files: [new File([new Uint8Array(1)], filename, { type: cleanMime })] }));

    btnPick.style.display = canPick ? 'block' : 'none';
    btnShare.style.display = canShare ? 'block' : 'none';

    const close = () => {
      modal.style.display = 'none';
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    };
    btnClose.onclick = close;
    modal.onclick = (e) => { if (e.target === modal) close(); };

    btnPick.onclick = async () => {
      try {
        const ext = filename.endsWith('.png') ? '.png' : (filename.endsWith('.jpg') || filename.endsWith('.jpeg')) ? '.jpg' : (filename.endsWith('.tif') || filename.endsWith('.tiff')) ? '.tif' : filename.endsWith('.webm') ? '.webm' : '.mp4';
        const desc = cleanMime.startsWith('image/') ? 'Afbeelding' : 'Videobestand';
        const handle = await window.showSaveFilePicker({
          suggestedName: filename,
          types: [{ description: desc, accept: { [cleanMime]: [ext] } }]
        });
        const w = await handle.createWritable();
        await w.write(blob);
        await w.close();
        close();
      } catch (err) {
        if (err && err.name !== 'AbortError' && msgEl) {
          msgEl.style.display = 'block';
          msgEl.textContent = 'Opslaan mislukt: ' + err.message;
        }
      }
    };

    btnShare.onclick = async () => {
      try {
        const file = new File([blob], filename, { type: cleanMime });
        await navigator.share({ files: [file] });
        close();
      } catch (err) {
        if (err && err.name !== 'AbortError' && msgEl) {
          msgEl.style.display = 'block';
          msgEl.textContent = 'Safari Deel-menu kon het bestand niet direct openen (' + err.message + '). Gebruik "Open video (Safari Deel-knop [↑])" en tik daarna rechtsboven op [↑] → Bewaar in Bestanden.';
        }
      }
    };

    btnDl.onclick = () => {
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      a.click();
      close();
    };

    modal.style.display = 'flex';
  }

  promptPhotoSnapshot() {
    if (!this.hasVideo) return;
    if (!this.video.paused) this.video.pause();
    if (this.mtPlaying) this.togglePlay();

    const modal = document.getElementById('photoExportModal');
    const nameIn = document.getElementById('photoFilenameInput');
    const resSel = document.getElementById('photoResSelect');
    const customRow = document.getElementById('photoCustomRow');
    const cwIn = document.getElementById('photoCustomW');
    const chIn = document.getElementById('photoCustomH');
    const fmtSel = document.getElementById('photoFormatSelect');
    const infoEl = document.getElementById('photoResInfo');
    const btnOk = document.getElementById('btnConfirmPhotoModal');
    const btnNo = document.getElementById('btnCancelPhotoModal');
    const btnX = document.getElementById('btnClosePhotoModal');
    if (!modal) return;

    const getSize = () => {
      if (resSel.value === 'custom') {
        const w = Math.max(64, Math.min(8192, parseInt(cwIn.value, 10) || 1920));
        const h = Math.max(64, Math.min(8192, parseInt(chIn.value, 10) || 1080));
        return [w % 2 === 0 ? w : w - 1, h % 2 === 0 ? h : h - 1];
      }
      return this._calcExportSize(resSel.value);
    };
    const updateInfo = () => {
      customRow.style.display = resSel.value === 'custom' ? 'flex' : 'none';
      const [w, h] = getSize();
      infoEl.textContent = `Foto-uitvoer: ${w}×${h} px (inclusief ruisonderdrukking & scherpte)`;
    };
    updateInfo();

    const onRes = () => {
      if (resSel.value === 'custom') {
        const [dw, dh] = this._calcExportSize('2160');
        cwIn.value = dw; chIn.value = dh;
      }
      updateInfo();
    };
    const cleanup = () => {
      modal.style.display = 'none';
      resSel.removeEventListener('change', onRes);
      cwIn.removeEventListener('input', updateInfo);
      chIn.removeEventListener('input', updateInfo);
      btnOk.removeEventListener('click', onConfirm);
      btnNo.removeEventListener('click', cleanup);
      btnX.removeEventListener('click', cleanup);
    };
    const onConfirm = () => {
      const [pw, ph] = getSize();
      const mime = fmtSel.value || 'image/png';
      const raw = (nameIn.value || '@Vroonphoto-foto').trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\.(png|jpe?g|tiff?)$/i, '');
      const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/tiff' ? 'tif' : 'png';
      cleanup();
      this._captureHighResPhoto(`${raw}.${ext}`, pw, ph, mime);
    };

    resSel.addEventListener('change', onRes);
    cwIn.addEventListener('input', updateInfo);
    chIn.addEventListener('input', updateInfo);
    btnOk.addEventListener('click', onConfirm);
    btnNo.addEventListener('click', cleanup);
    btnX.addEventListener('click', cleanup);
    modal.style.display = 'flex';
  }

  _captureHighResPhoto(filename, pw, ph, mime = 'image/png') {
    const prevW = this.canvas.width, prevH = this.canvas.height;
    const prevCompare = this.state.compare;
    this.state.compare = false;
    try {
      this.glProcessor.resize(pw, ph);
      this.glProcessor.resetTemporal();
      const activeClip = this._isMultiTrackActive() ? this.multiTrack.getActiveVideoClipAt(this.timelineTime) : null;
      const srcEl = (activeClip && activeClip.mediaEl) ? activeClip.mediaEl : this.video;
      const t = this._isMultiTrackActive() ? this.timelineTime : (this.video.currentTime || 0);
      const overlay = this._renderSocialOverlay(t);
      this.glProcessor.render(srcEl, this.state, t, 0, 0, overlay);
      const finish = (blob) => {
        this.state.compare = prevCompare;
        this.glProcessor.resize(prevW, prevH);
        this.glProcessor.resetTemporal();
        this.needsRender = true;
        if (blob) this._openSaveDialog(blob, filename);
      };
      if (mime === 'image/tiff') {
        finish(this._canvasToTiffBlob(this.canvas));
      } else {
        this.canvas.toBlob(finish, mime, 1.0);
      }
    } catch (err) {
      this.state.compare = prevCompare;
      this.glProcessor.resize(prevW, prevH);
      this.needsRender = true;
      alert('Foto maken mislukt: ' + err.message);
    }
  }

  _canvasToTiffBlob(srcCanvas) {
    const w = srcCanvas.width, h = srcCanvas.height;
    const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h;
    const g = tmp.getContext('2d');
    g.drawImage(srcCanvas, 0, 0);
    const rgba = g.getImageData(0, 0, w, h).data;
    const nTags = 9, ifdOff = 8, bpsOff = ifdOff + 2 + nTags * 12 + 4, pixOff = bpsOff + 6;
    const imgBytes = w * h * 3;
    const buf = new ArrayBuffer(pixOff + imgBytes);
    const dv = new DataView(buf), u8 = new Uint8Array(buf);
    dv.setUint16(0, 0x4949, true); dv.setUint16(2, 42, true); dv.setUint32(4, ifdOff, true);
    dv.setUint16(ifdOff, nTags, true);
    let p = ifdOff + 2;
    const tag = (id, tp, cnt, val) => { dv.setUint16(p, id, true); dv.setUint16(p + 2, tp, true); dv.setUint32(p + 4, cnt, true); dv.setUint32(p + 8, val, true); p += 12; };
    tag(256, 4, 1, w);
    tag(257, 4, 1, h);
    tag(258, 3, 3, bpsOff);
    tag(259, 3, 1, 1);
    tag(262, 3, 1, 2);
    tag(273, 4, 1, pixOff);
    tag(277, 3, 1, 3);
    tag(278, 4, 1, h);
    tag(279, 4, 1, imgBytes);
    dv.setUint32(p, 0, true);
    dv.setUint16(bpsOff, 8, true); dv.setUint16(bpsOff + 2, 8, true); dv.setUint16(bpsOff + 4, 8, true);
    for (let s = 0, d = pixOff; s < rgba.length; s += 4, d += 3) {
      u8[d] = rgba[s]; u8[d + 1] = rgba[s + 1]; u8[d + 2] = rgba[s + 2];
    }
    return new Blob([buf], { type: 'image/tiff' });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new FlitsCutApp();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js?v=2.4.1').then((reg) => {
      reg.update().catch(() => { });
    }).catch(() => { });
  }
});
