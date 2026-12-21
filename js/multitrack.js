/**
 * LumaFusion-style 6-Track Multi-Track Timeline Engine
 * Tracks:
 *  - V3: Overlay / B-Roll Video
 *  - V2: B-Roll / Extra Video
 *  - V1: Hoofdspoor Video (Main)
 *  - A1: Hoofdaudio / Stem
 *  - A2: Muziek Spoor 1
 *  - A3: Muziek / SFX Spoor 2
 */

export const TRACK_DEFS = [
  { id: 'V3', label: 'V3 Overlay', type: 'video', color: '#a855f7' },
  { id: 'V2', label: 'V2 B-Roll', type: 'video', color: '#6366f1' },
  { id: 'V1', label: 'V1 Hoofd', type: 'video', color: '#06b6d4' },
  { id: 'A1', label: 'A1 Audio', type: 'audio', color: '#10b981' },
  { id: 'A2', label: 'A2 Muziek 1', type: 'audio', color: '#f59e0b' },
  { id: 'A3', label: 'A3 Muziek 2', type: 'audio', color: '#ec4899' }
];

let _clipSeq = 1;

export class MultiTrackManager {
  constructor({ containerEl, audioProcessor, onTimeChange, onSelectionChange, onAddMediaRequest, onClipsChanged, onFilesDropped }) {
    this.container = containerEl;
    this.audioProcessor = audioProcessor;
    this.onTimeChange = onTimeChange || (() => {});
    this.onSelectionChange = onSelectionChange || (() => {});
    this.onAddMediaRequest = onAddMediaRequest || (() => {});
    this.onClipsChanged = onClipsChanged || (() => {});
    this.onFilesDropped = onFilesDropped || null;

    this.tracks = TRACK_DEFS.map((t) => ({ ...t, muted: false }));
    this.clips = [];
    this.selectedClipId = null;
    this.activeTrackId = 'V1';
    this.zoomPxPerSec = 24;
    this.currentTime = 0;

    this._dragState = null;
    this._bindContainerEvents();
    this.render();
  }

  getTrack(trackId) {
    return this.tracks.find((t) => t.id === trackId);
  }

  getClip(clipId) {
    return this.clips.find((c) => c.id === clipId);
  }

  getTotalDuration() {
    if (this.clips.length === 0) return 0;
    let maxEnd = 0;
    for (const c of this.clips) {
      const end = c.timelineStart + c.duration;
      if (end > maxEnd) maxEnd = end;
    }
    return Math.max(0.1, maxEnd);
  }

  clearAll() {
    for (const c of this.clips) {
      if (!c.isMainVideo && c.mediaEl) {
        c.mediaEl.pause();
        if (c.mediaUrl) URL.revokeObjectURL(c.mediaUrl);
      }
    }
    this.clips = [];
    this.selectedClipId = null;
    this.currentTime = 0;
    this.render();
    this.onClipsChanged();
  }

  initMainVideoClip(videoEl, duration, name = 'Hoofdvideo') {
    // Remove previous main video clips
    this.clips = this.clips.filter((c) => !c.isMainVideo);
    const clip = {
      id: `clip-${_clipSeq++}`,
      trackId: 'V1',
      type: 'video',
      name,
      timelineStart: 0,
      sourceStart: 0,
      duration: Math.max(0.1, duration),
      mediaDuration: Math.max(0.1, duration),
      mediaEl: videoEl,
      mediaUrl: null,
      isMainVideo: true,
      audioNode: null,
      gainNode: null,
      volume: 1.0
    };
    this.clips.push(clip);
    this.selectedClipId = clip.id;
    this.activeTrackId = 'V1';
    this.render();
    this.onClipsChanged();
    return clip;
  }

  setAISegmentsOnV1(segments, videoEl, mediaDuration, name = 'AI Scène') {
    // Replace V1 main video clips with the AI-chosen segments laid out sequentially
    this.clips = this.clips.filter((c) => !(c.trackId === 'V1' && c.isMainVideo));
    let cursor = 0;
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const dur = Math.max(0.2, seg.end - seg.start);
      this.clips.push({
        id: `clip-${_clipSeq++}`,
        trackId: 'V1',
        type: 'video',
        name: `${name} ${i + 1}`,
        timelineStart: cursor,
        sourceStart: seg.start,
        duration: dur,
        mediaDuration,
        mediaEl: videoEl,
        mediaUrl: null,
        isMainVideo: true,
        audioNode: null,
        gainNode: null,
        volume: 1.0
      });
      cursor += dur;
    }
    this.currentTime = 0;
    this.render();
    this.onClipsChanged();
  }

  async addMediaFile(file, trackId = null, atTime = null) {
    const isAudio = file.type.startsWith('audio/');
    const targetTrackId = trackId || (isAudio ? 'A2' : 'V2');
    const track = this.getTrack(targetTrackId);
    if (!track) return null;

    const mediaUrl = URL.createObjectURL(file);
    const mediaEl = document.createElement(isAudio ? 'audio' : 'video');
    mediaEl.src = mediaUrl;
    mediaEl.preload = 'auto';
    mediaEl.playsInline = true;
    mediaEl.setAttribute('webkit-playsinline', '');
    if (!isAudio) {
      mediaEl.muted = false;
      // Attach off-screen (not display:none) so iOS Safari decodes frames for WebGL texImage2D
      mediaEl.style.cssText = 'position:fixed; left:0; top:0; width:2px; height:2px; opacity:0.001; pointer-events:none; z-index:-1;';
      document.body.appendChild(mediaEl);
    }

    const mediaDuration = await new Promise((resolve) => {
      let resolved = false;
      const done = () => {
        if (resolved) return;
        resolved = true;
        resolve(Math.max(0.5, mediaEl.duration || 5));
      };
      mediaEl.addEventListener('loadeddata', done, { once: true });
      mediaEl.addEventListener('loadedmetadata', () => {
        setTimeout(done, 400);
      }, { once: true });
      mediaEl.addEventListener('error', done, { once: true });
      mediaEl.load();
    });

    // Connect audio to Web Audio masterGain so it plays & exports cleanly
    let audioNode = null;
    let gainNode = null;
    try {
      this.audioProcessor.ensureInit();
      const ctx = this.audioProcessor.ctx;
      audioNode = ctx.createMediaElementSource(mediaEl);
      gainNode = ctx.createGain();
      gainNode.gain.value = isAudio ? 0.75 : 0.85;
      audioNode.connect(gainNode);
      gainNode.connect(this.audioProcessor.masterGain);
    } catch (_) {
      // Fallback: native element playback
    }

    const startPos = atTime !== null ? Math.max(0, atTime) : this.currentTime;
    const clip = {
      id: `clip-${_clipSeq++}`,
      trackId: targetTrackId,
      type: track.type,
      name: file.name.replace(/\.[^.]+$/, ''),
      timelineStart: startPos,
      sourceStart: 0,
      duration: mediaDuration,
      mediaDuration,
      mediaEl,
      mediaUrl,
      isMainVideo: false,
      audioNode,
      gainNode,
      volume: isAudio ? 0.75 : 0.85
    };

    this.clips.push(clip);
    this.selectedClipId = clip.id;
    this.activeTrackId = targetTrackId;
    this.render();
    this.onClipsChanged();
    return clip;
  }

  splitAtTime(time = this.currentTime) {
    // Prefer selected clip if time falls inside it; otherwise any clip on activeTrackId; otherwise any clip under playhead
    let target = this.getClip(this.selectedClipId);
    const contains = (c, t) => t > c.timelineStart + 0.08 && t < c.timelineStart + c.duration - 0.08;

    if (!target || !contains(target, time)) {
      target = this.clips.find((c) => c.trackId === this.activeTrackId && contains(c, time))
        || this.clips.find((c) => contains(c, time));
    }
    if (!target) return null;

    const splitOffset = time - target.timelineStart;
    const rightDur = target.duration - splitOffset;
    target.duration = splitOffset;

    const rightClip = {
      ...target,
      id: `clip-${_clipSeq++}`,
      timelineStart: time,
      sourceStart: target.sourceStart + splitOffset,
      duration: rightDur
    };
    this.clips.push(rightClip);
    this.selectedClipId = rightClip.id;
    this.render();
    this.onSelectionChange(rightClip);
    this.onClipsChanged();
    return rightClip;
  }

  deleteSelectedClip() {
    if (!this.selectedClipId) return false;
    const idx = this.clips.findIndex((c) => c.id === this.selectedClipId);
    if (idx === -1) return false;
    const [removed] = this.clips.splice(idx, 1);
    // Only revoke URL if no other split sibling shares it
    if (!removed.isMainVideo && removed.mediaEl && !this.clips.some((c) => c.mediaEl === removed.mediaEl)) {
      removed.mediaEl.pause();
      if (removed.mediaUrl) URL.revokeObjectURL(removed.mediaUrl);
    }
    this.selectedClipId = null;
    this.render();
    this.onSelectionChange(null);
    this.onClipsChanged();
    return true;
  }

  toggleTrackMute(trackId) {
    const tr = this.getTrack(trackId);
    if (!tr) return;
    tr.muted = !tr.muted;
    for (const c of this.clips) {
      if (c.trackId === trackId && c.gainNode && this.audioProcessor.ctx) {
        c.gainNode.gain.setTargetAtTime(tr.muted ? 0 : c.volume, this.audioProcessor.ctx.currentTime, 0.02);
      }
      if (c.trackId === trackId && !c.isMainVideo && c.mediaEl && tr.muted) {
        c.mediaEl.pause();
      }
    }
    this.render();
  }

  getActiveVideoClipAt(time) {
    // Priority: V3 -> V2 -> V1
    for (const tid of ['V3', 'V2', 'V1']) {
      const tr = this.getTrack(tid);
      if (!tr || tr.muted) continue;
      const clip = this.clips.find(
        (c) => c.trackId === tid && time >= c.timelineStart && time < c.timelineStart + c.duration
      );
      if (clip) return clip;
    }
    return null;
  }

  syncAudioClipsAt(time, isPlaying) {
    for (const c of this.clips) {
      if (c.isMainVideo) continue; // Main video audio handled by main video element
      const tr = this.getTrack(c.trackId);
      const isMuted = tr ? tr.muted : false;
      const active = isPlaying && !isMuted && time >= c.timelineStart && time < c.timelineStart + c.duration;

      if (active) {
        const targetOffset = c.sourceStart + (time - c.timelineStart);
        if (Math.abs(c.mediaEl.currentTime - targetOffset) > 0.25 && !c.mediaEl.seeking) {
          c.mediaEl.currentTime = Math.min(c.mediaDuration - 0.05, Math.max(0, targetOffset));
        }
        if (c.mediaEl.paused) {
          c.mediaEl.play().catch(() => {});
        }
      } else if (!c.mediaEl.paused) {
        c.mediaEl.pause();
      }
    }
  }

  pauseAllExtraMedia() {
    for (const c of this.clips) {
      if (!c.isMainVideo && c.mediaEl && !c.mediaEl.paused) {
        c.mediaEl.pause();
      }
    }
  }

  setCurrentTime(time) {
    this.currentTime = Math.max(0, time);
    const ph = this.container.querySelector('#mtPlayhead');
    if (ph) {
      ph.style.left = `${this.currentTime * this.zoomPxPerSec}px`;
    }
  }

  setZoom(pxPerSec) {
    this.zoomPxPerSec = Math.max(8, Math.min(120, pxPerSec));
    this.render();
  }

  applyTransitionAt(clientX, transType) {
    const lanesInner = this.container.querySelector('.mt-lanes-inner');
    if (!lanesInner) return null;
    const rect = lanesInner.getBoundingClientRect();
    const dropTime = Math.max(0, (clientX - rect.left) / this.zoomPxPerSec);
    const candidates = this.clips.filter((c) => c.type === 'video' && c.timelineStart > 0.05);
    if (candidates.length === 0) return null;

    let best = candidates[0];
    let bestDist = Math.abs(best.timelineStart - dropTime);
    for (const c of candidates) {
      const d = Math.abs(c.timelineStart - dropTime);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    best.transitionIn = transType;
    this.selectedClipId = best.id;
    this.render();
    return best;
  }

  render() {
    if (!this.container) return;
    const totalDur = Math.max(15, this.getTotalDuration() + 5);
    const lanesWidth = Math.max(600, Math.round(totalDur * this.zoomPxPerSec));

    let html = '<div class="mt-grid">';

    // Headers column
    html += '<div class="mt-headers">';
    html += '<div class="mt-ruler-spacer">Sporen</div>';
    for (const tr of this.tracks) {
      const isActive = tr.id === this.activeTrackId;
      html += `
        <div class="mt-track-header ${isActive ? 'active' : ''}" data-track="${tr.id}">
          <span class="mt-track-badge" style="background:${tr.color}">${tr.id}</span>
          <span class="mt-track-name">${tr.label.replace(tr.id + ' ', '')}</span>
          <button class="mt-btn-mini" data-action="add" data-track="${tr.id}" title="Clip/muziek toevoegen op ${tr.id}">＋</button>
          <button class="mt-btn-mini ${tr.muted ? 'muted' : ''}" data-action="mute" data-track="${tr.id}" title="Dempen/Activeren">${tr.muted ? '🔇' : '🔊'}</button>
        </div>`;
    }
    html += '</div>';

    // Scrollable lanes column
    html += `<div class="mt-lanes-scroll" id="mtLanesScroll"><div class="mt-lanes-inner" style="width:${lanesWidth}px">`;

    // Ruler
    html += '<div class="mt-ruler" id="mtRuler">';
    const stepSec = this.zoomPxPerSec >= 40 ? 1 : this.zoomPxPerSec >= 18 ? 5 : 10;
    for (let s = 0; s <= totalDur; s += stepSec) {
      const x = s * this.zoomPxPerSec;
      html += `<span class="mt-tick" style="left:${x}px">${s}s</span>`;
    }
    html += '</div>';

    const transIcons = ['✨', '⬛', '⬜', '⬅️', '➡️', '🔍', '🔀'];
    // 6 Track Lanes
    for (const tr of this.tracks) {
      const trackClips = this.clips.filter((c) => c.trackId === tr.id);
      html += `<div class="mt-lane ${tr.muted ? 'muted' : ''}" data-track="${tr.id}">`;
      for (const c of trackClips) {
        const left = c.timelineStart * this.zoomPxPerSec;
        const width = Math.max(18, c.duration * this.zoomPxPerSec);
        const sel = c.id === this.selectedClipId ? 'selected' : '';
        html += `
          <div class="mt-clip ${sel}" data-clip-id="${c.id}" style="left:${left}px; width:${width}px; border-color:${tr.color}; background:${tr.color}33">
            <div class="mt-trim-handle left" data-trim="left" data-clip-id="${c.id}"></div>
            <span class="mt-clip-label">${c.name} (${c.duration.toFixed(1)}s)</span>
            <div class="mt-trim-handle right" data-trim="right" data-clip-id="${c.id}"></div>
          </div>`;
        if (tr.type === 'video' && c.timelineStart > 0.05) {
          const icon = transIcons[c.transitionIn ?? 0] || '✨';
          html += `<div class="mt-trans-badge" data-clip-id="${c.id}" style="left:${left}px" title="Overgang naar deze clip">${icon}</div>`;
        }
      }
      html += '</div>';
    }

    // Playhead
    const phLeft = this.currentTime * this.zoomPxPerSec;
    html += `<div class="mt-playhead" id="mtPlayhead" style="left:${phLeft}px"><div class="mt-playhead-head"></div></div>`;
    html += '</div></div></div>';

    this.container.innerHTML = html;
  }

  _bindContainerEvents() {
    this.container.addEventListener('pointerdown', (e) => {
      // Track header buttons
      const miniBtn = e.target.closest('.mt-btn-mini');
      if (miniBtn) {
        const trackId = miniBtn.dataset.track;
        if (miniBtn.dataset.action === 'mute') {
          this.toggleTrackMute(trackId);
        } else if (miniBtn.dataset.action === 'add') {
          this.activeTrackId = trackId;
          this.onAddMediaRequest(trackId);
        }
        return;
      }

      const header = e.target.closest('.mt-track-header');
      if (header) {
        this.activeTrackId = header.dataset.track;
        this.render();
        return;
      }

      // Trim handle
      const trimHandle = e.target.closest('.mt-trim-handle');
      if (trimHandle) {
        e.stopPropagation();
        const clip = this.getClip(trimHandle.dataset.clipId);
        if (!clip) return;
        this.selectedClipId = clip.id;
        this._dragState = {
          mode: trimHandle.dataset.trim === 'left' ? 'trim-left' : 'trim-right',
          clip,
          startX: e.clientX,
          origStart: clip.timelineStart,
          origSourceStart: clip.sourceStart,
          origDur: clip.duration
        };
        return;
      }

      // Clip drag (horizontal move + vertical track switch)
      const clipEl = e.target.closest('.mt-clip');
      if (clipEl) {
        e.stopPropagation();
        const clip = this.getClip(clipEl.dataset.clipId);
        if (!clip) return;
        this.selectedClipId = clip.id;
        this.activeTrackId = clip.trackId;
        this.onSelectionChange(clip);
        this._dragState = {
          mode: 'move',
          clip,
          startX: e.clientX,
          origStart: clip.timelineStart
        };
        this.render();
        return;
      }

      // Scrubbing on ruler or empty lane
      const lanesInner = e.target.closest('.mt-lanes-inner');
      if (lanesInner) {
        const rect = lanesInner.getBoundingClientRect();
        const t = Math.max(0, (e.clientX - rect.left) / this.zoomPxPerSec);
        this.setCurrentTime(t);
        this.onTimeChange(t);
        this._dragState = { mode: 'scrub', lanesInner };
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this._dragState) return;
      const st = this._dragState;

      if (st.mode === 'scrub') {
        const rect = st.lanesInner.getBoundingClientRect();
        const t = Math.max(0, (e.clientX - rect.left) / this.zoomPxPerSec);
        this.setCurrentTime(t);
        this.onTimeChange(t);
        return;
      }

      const dxSec = (e.clientX - st.startX) / this.zoomPxPerSec;
      const c = st.clip;

      if (st.mode === 'move') {
        let nextStart = Math.max(0, st.origStart + dxSec);
        // Snap to 0 or other clip edges within 0.15s
        if (nextStart < 0.15) nextStart = 0;
        for (const other of this.clips) {
          if (other.id === c.id) continue;
          const end = other.timelineStart + other.duration;
          if (Math.abs(nextStart - end) < 0.15) nextStart = end;
        }
        c.timelineStart = nextStart;

        // Vertical track switch between compatible tracks (video <-> video, audio <-> audio)
        const elUnder = document.elementFromPoint(e.clientX, e.clientY);
        const lane = elUnder?.closest('.mt-lane');
        if (lane) {
          const targetTrack = this.getTrack(lane.dataset.track);
          if (targetTrack && targetTrack.type === c.type) {
            c.trackId = targetTrack.id;
            this.activeTrackId = targetTrack.id;
          }
        }
        this.render();
      } else if (st.mode === 'trim-left') {
        const maxDelta = st.origDur - 0.25;
        const delta = Math.max(-st.origSourceStart, Math.min(maxDelta, dxSec));
        c.timelineStart = Math.max(0, st.origStart + delta);
        c.sourceStart = Math.max(0, st.origSourceStart + delta);
        c.duration = Math.max(0.25, st.origDur - delta);
        this.render();
      } else if (st.mode === 'trim-right') {
        const maxDur = c.mediaDuration - c.sourceStart;
        c.duration = Math.max(0.25, Math.min(maxDur, st.origDur + dxSec));
        this.render();
      }
    });

    window.addEventListener('pointerup', () => {
      if (this._dragState) {
        if (this._dragState.mode !== 'scrub') {
          this.onClipsChanged();
        }
        this._dragState = null;
      }
    });

    // External file Drag & Drop directly onto any of the 6 timeline tracks
    this.container.addEventListener('dragover', (e) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      const lane = e.target.closest('.mt-lane');
      this.container.querySelectorAll('.mt-lane.drag-over').forEach((el) => {
        if (el !== lane) el.classList.remove('drag-over');
      });
      if (lane) lane.classList.add('drag-over');
    });

    this.container.addEventListener('dragleave', (e) => {
      const lane = e.target.closest('.mt-lane');
      if (lane && !lane.contains(e.relatedTarget)) {
        lane.classList.remove('drag-over');
      }
    });

    this.container.addEventListener('drop', async (e) => {
      const files = Array.from(e.dataTransfer?.files || []).filter(
        (f) => f.type.startsWith('video/') || f.type.startsWith('audio/')
      );
      this.container.querySelectorAll('.mt-lane.drag-over').forEach((el) => el.classList.remove('drag-over'));
      if (files.length === 0) return;
      e.preventDefault();

      const lane = e.target.closest('.mt-lane');
      const lanesInner = this.container.querySelector('.mt-lanes-inner');
      let dropTime = this.currentTime;
      if (lanesInner) {
        const rect = lanesInner.getBoundingClientRect();
        dropTime = Math.max(0, (e.clientX - rect.left) / this.zoomPxPerSec);
      }

      const requestedTrack = lane?.dataset.track || null;
      if (this.onFilesDropped) {
        await this.onFilesDropped(files, requestedTrack, dropTime);
      } else {
        let cursor = dropTime;
        for (const file of files) {
          const isAudio = file.type.startsWith('audio/');
          let targetTrack = requestedTrack;
          if (!targetTrack || (isAudio && targetTrack.startsWith('V')) || (!isAudio && targetTrack.startsWith('A'))) {
            targetTrack = isAudio ? 'A2' : 'V2';
          }
          const added = await this.addMediaFile(file, targetTrack, cursor);
          if (added) cursor += added.duration;
        }
      }
    });
  }
}
