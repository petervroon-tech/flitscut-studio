/**
 * FlitsCut Studio — Frame-voor-frame WebCodecs MP4-export
 * Rendert elk frame exact op vaste 30fps tijdstempels (geen real-time opname),
 * zodat export op iPad/iPhone en desktop nooit stroperig wordt.
 */
import { Muxer, StreamTarget } from './mp4-muxer.js?v=2.10.0';
import { openDiskExportStream } from './opfs-writer.js?v=2.10.0';

function seekTo(video, t, timeoutMs = 2500) {
  return new Promise((resolve) => {
    const target = Math.min(Math.max(0, t), Math.max(0, (video.duration || 1) - 0.02));
    if (Math.abs(video.currentTime - target) < 0.001) { resolve(); return; }
    let done = false;
    const fin = () => {
      if (done) return;
      done = true;
      video.removeEventListener('seeked', fin);
      clearTimeout(to);
      resolve();
    };
    const to = setTimeout(fin, timeoutMs);
    video.addEventListener('seeked', fin);
    video.currentTime = target;
  });
}

async function pickVideoCodec(w, h, bitrate, fps) {
  const list = (w * h > 1920 * 1080)
    ? ['avc1.640033', 'avc1.4d0033', 'avc1.420033', 'avc1.64002a', 'avc1.42001f']
    : ['avc1.64002a', 'avc1.4d002a', 'avc1.42001f'];
  for (const codec of list) {
    try {
      const cfg = { codec, width: w, height: h, bitrate, framerate: fps };
      const r = await VideoEncoder.isConfigSupported(cfg);
      if (r && r.supported) return cfg;
    } catch (e) { /* probeer volgende */ }
  }
  return null;
}

async function renderFilteredAudio(srcUrl, segments, state, playbackSpeed) {
  const resp = await fetch(srcUrl);
  const buf = await resp.arrayBuffer();
  if (buf.byteLength > 50 * 1024 * 1024) return null; // voorkom RAM-crash op iPad/iPhone bij grote bestanden
  const tmpCtx = new (window.AudioContext || window.webkitAudioContext)();
  let decoded;
  try { decoded = await tmpCtx.decodeAudioData(buf); } finally { tmpCtx.close().catch(() => {}); }

  const sr = 48000;
  const spd = playbackSpeed || 1;
  const totalSec = Math.max(0.1, segments.reduce((a, s) => a + (s.end - s.start) / spd, 0));
  const off = new OfflineAudioContext(2, Math.ceil(totalSec * sr), sr);

  let outNode = off.destination;
  const vol = off.createGain();
  vol.gain.value = state.volume != null ? state.volume : 1;
  vol.connect(outNode);
  outNode = vol;

  if (state.audioDenoiseEnabled) {
    const hp = off.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = state.audioHighpass || 80;
    const lp = off.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = state.audioLowpass || 12000;
    hp.connect(lp);
    lp.connect(outNode);
    outNode = hp;
  }

  let cursor = 0;
  for (const seg of segments) {
    const segDur = Math.max(0.05, seg.end - seg.start);
    const playDur = segDur / spd;
    const src = off.createBufferSource();
    src.buffer = decoded;
    src.playbackRate.value = spd;
    const g = off.createGain();
    g.gain.setValueAtTime(0, cursor);
    g.gain.linearRampToValueAtTime(1, cursor + Math.min(0.03, playDur * 0.25));
    g.gain.setValueAtTime(1, Math.max(cursor, cursor + playDur - Math.min(0.03, playDur * 0.25)));
    g.gain.linearRampToValueAtTime(0, cursor + playDur);
    src.connect(g);
    g.connect(outNode);
    src.start(cursor, seg.start, segDur);
    cursor += playDur;
  }
  return off.startRendering();
}

export async function canUseWebCodecsExport() {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return false;
  const cfg = await pickVideoCodec(1280, 720, 6_000_000, 30);
  return !!cfg;
}

/**
 * Exporteert segments frame-voor-frame via WebCodecs naar een vloeiende 30fps MP4.
 * Geeft { blob, mime, cancelled } terug, of null als moet worden teruggevallen op MediaRecorder.
 */
export async function exportWithWebCodecs(opts) {
  const {
    video, canvas, glProcessor, state, segments, bitrate,
    computeImpulse, computeCrossfade, renderOverlay,
    isCancelled, onProgress, onStatus
  } = opts;

  const w = canvas.width, h = canvas.height, fps = 30;
  const spd = state.playbackSpeed || 1;
  const totalSec = Math.max(0.1, segments.reduce((a, s) => a + (s.end - s.start) / spd, 0));
  const isIOS = /iPad|iPhone|iPod/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const disk = await openDiskExportStream('./js/opfs-worker.js?v=2.10.0', 'export.mp4');
  // Zonder OPFS-schijfopslag (bijv. file://) blijft Safari streng op RAM: beperk dan lengte/resolutie
  const maxSec = (w * h <= 1280 * 720) ? 180 : 90;
  if (!disk && isIOS && (totalSec > maxSec || w * h > 1920 * 1080)) return null;

  const vCfg = await pickVideoCodec(w, h, bitrate, fps);
  if (!vCfg) { if (disk) await disk.cleanup(); return null; }

  let audioBuf = null;
  let aCfg = null;
  if (typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
    try {
      const sup = await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 });
      if (sup && sup.supported) {
        if (onStatus) onStatus('Audio voorbereiden...');
        audioBuf = await renderFilteredAudio(video.src, segments, state, state.playbackSpeed);
        if (audioBuf) aCfg = { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 };
      }
    } catch (e) {
      // Geen audio of te groot bestand -> val terug op MediaRecorder als video audio heeft
      audioBuf = null;
    }
  }
  // Als video audio heeft maar offline audio niet lukte (bijv. >50MB), gebruik MediaRecorder fallback zodat geluid behouden blijft
  const hasAudioTrack = (video.mozHasAudio || video.webkitAudioDecodedByteCount > 0 || (video.audioTracks && video.audioTracks.length > 0));
  if (!audioBuf && hasAudioTrack) { if (disk) await disk.cleanup(); return null; }

  const chunks = [];
  const target = new StreamTarget({
    onData: (data, position) => {
      if (disk) disk.write(data, position);
      else chunks.push({ data: new Uint8Array(data), position });
    },
    chunked: true
  });
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width: w, height: h },
    audio: audioBuf ? { codec: 'aac', numberOfChannels: 2, sampleRate: 48000 } : undefined,
    fastStart: false
  });

  let encErr = null;
  const vEnc = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => { encErr = e; }
  });
  vEnc.configure(vCfg);

  let aEnc = null;
  if (audioBuf && aCfg) {
    aEnc = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (e) => { encErr = e; }
    });
    aEnc.configure(aCfg);
  }

  video.pause();
  glProcessor.resetTemporal();

  const totalFrames = Math.max(1, Math.round(totalSec * fps));
  const frameUs = Math.round(1_000_000 / fps);

  if (onStatus) onStatus('Vloeiend 30fps MP4 renderen (WebCodecs)...');

  let frameIdx = 0;
  let baseOutSec = 0;
  const useRVFC = typeof video.requestVideoFrameCallback === 'function';
  const prevMuted = video.muted;
  const prevRate = video.playbackRate;

  try {
    for (let si = 0; si < segments.length; si++) {
      if (isCancelled() || encErr) break;
      const seg = segments[si];
      const segOutSec = (seg.end - seg.start) / spd;
      glProcessor.resetTemporal();

      if (useRVFC) {
        await seekTo(video, seg.start);
        video.muted = true;
        // Speel sequentieel af (geen trage per-frame seeks op iPad!); uitvoer krijgt exacte mediaTime-stempels
        video.playbackRate = isIOS ? 0.65 : 1.0;
        let lastTs = -1;
        let firstSegSec = null;
        await new Promise((resSeg) => {
          let done = false;
          const finishSeg = () => {
            if (done) return;
            done = true;
            video.pause();
            resSeg();
          };
          const safety = setInterval(() => {
            if (isCancelled() || encErr || video.ended || video.currentTime >= seg.end - 0.015) {
              clearInterval(safety);
              finishSeg();
            }
          }, 80);
          const onFrame = (now, meta) => {
            if (done) return;
            const tSrc = meta && meta.mediaTime != null ? meta.mediaTime : video.currentTime;
            if (isCancelled() || encErr || tSrc >= seg.end - 0.015 || video.ended) {
              clearInterval(safety);
              finishSeg();
              return;
            }
            if (tSrc >= seg.start - 0.02) {
              if (firstSegSec === null) firstSegSec = tSrc;
              const outSec = baseOutSec + Math.max(0, tSrc - firstSegSec) / spd;
              const tsUs = Math.round(outSec * 1_000_000);
              if (tsUs > lastTs) {
                lastTs = tsUs;
                const impulse = computeImpulse(tSrc);
                const crossfade = computeCrossfade(tSrc);
                const overlay = renderOverlay(tSrc);
                glProcessor.render(video, state, tSrc, impulse, crossfade, overlay);
                const vf = new VideoFrame(canvas, { timestamp: tsUs, duration: frameUs });
                vEnc.encode(vf, { keyFrame: frameIdx % (fps * 2) === 0 });
                vf.close();
                frameIdx++;
                if (onProgress) onProgress(Math.min(99, (outSec / totalSec) * 100));
              }
            }
            video.requestVideoFrameCallback(onFrame);
          };
          video.requestVideoFrameCallback(onFrame);
          video.play().catch(() => { clearInterval(safety); finishSeg(); });
        });
      } else {
        const segFrames = Math.max(1, Math.round(segOutSec * fps));
        for (let f = 0; f < segFrames; f++) {
          if (isCancelled() || encErr) break;
          const tSrc = Math.min(seg.end - 0.01, seg.start + (f / fps) * spd);
          await seekTo(video, tSrc);

          const impulse = computeImpulse(tSrc);
          const crossfade = computeCrossfade(tSrc);
          const overlay = renderOverlay(tSrc);
          glProcessor.render(video, state, tSrc, impulse, crossfade, overlay);

          while (vEnc.encodeQueueSize > 6 && !isCancelled()) {
            await new Promise((r) => setTimeout(r, 10));
          }

          const vf = new VideoFrame(canvas, { timestamp: frameIdx * frameUs, duration: frameUs });
          vEnc.encode(vf, { keyFrame: frameIdx % (fps * 2) === 0 });
          vf.close();

          frameIdx++;
          if (onProgress) onProgress(Math.min(99, (frameIdx / totalFrames) * 100));
        }
      }
      baseOutSec += segOutSec;
    }
  } finally {
    video.muted = prevMuted;
    video.playbackRate = prevRate;
  }

  if (isCancelled()) {
    try { vEnc.close(); } catch (e) {}
    try { aEnc && aEnc.close(); } catch (e) {}
    if (disk) await disk.cleanup();
    return { cancelled: true };
  }
  if (encErr) {
    if (disk) await disk.cleanup();
    throw encErr;
  }

  if (aEnc && audioBuf) {
    if (onStatus) onStatus('Audio toevoegen aan MP4...');
    const ch0 = audioBuf.getChannelData(0);
    const ch1 = audioBuf.numberOfChannels > 1 ? audioBuf.getChannelData(1) : ch0;
    const block = 1024;
    for (let off = 0; off < ch0.length; off += block) {
      const len = Math.min(block, ch0.length - off);
      const planar = new Float32Array(len * 2);
      planar.set(ch0.subarray(off, off + len), 0);
      planar.set(ch1.subarray(off, off + len), len);
      const ad = new AudioData({
        format: 'f32-planar',
        sampleRate: 48000,
        numberOfFrames: len,
        numberOfChannels: 2,
        timestamp: Math.round((off / 48000) * 1_000_000),
        data: planar
      });
      aEnc.encode(ad);
      ad.close();
      if (aEnc.encodeQueueSize > 16) await new Promise((r) => setTimeout(r, 5));
    }
    await aEnc.flush();
    aEnc.close();
  }

  await vEnc.flush();
  vEnc.close();
  muxer.finalize();
  if (onProgress) onProgress(100);

  if (disk) {
    const fileBlob = await disk.finalizeFile('export.mp4');
    return { blob: fileBlob, mime: 'video/mp4', cancelled: false, cleanup: () => disk.cleanup() };
  }

  // Combineer chunks zonder dubbele in-memory kopie
  let totalBytes = 0;
  for (const c of chunks) totalBytes = Math.max(totalBytes, c.position + c.data.byteLength);
  const outBuf = new Uint8Array(totalBytes);
  for (const c of chunks) outBuf.set(c.data, c.position);
  chunks.length = 0;

  return {
    blob: new Blob([outBuf], { type: 'video/mp4' }),
    mime: 'video/mp4',
    cancelled: false
  };
}
