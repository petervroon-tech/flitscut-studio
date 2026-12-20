/**
 * Generates a synthetic 6-second demo video (WebM) with:
 * - Animated neon visuals + heavy synthetic sensor grain/noise (great for testing Denoise!)
 * - Synthesized audio with background hum/hiss + 120 BPM beat hits (great for testing Noise Gate & Beat Detection!)
 */
export async function generateDemoVideoBlob(onProgress) {
  const width = 960;
  const height = 540;
  const fps = 30;
  const durationSec = 6;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Setup Web Audio for demo beat + background noise
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const dest = audioCtx.createMediaStreamDestination();

  // Background hiss/hum noise
  const noiseLen = audioCtx.sampleRate * durationSec;
  const noiseBuf = audioCtx.createBuffer(1, noiseLen, audioCtx.sampleRate);
  const noiseData = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseLen; i++) {
    const t = i / audioCtx.sampleRate;
    const white = (Math.random() * 2 - 1) * 0.045;
    const hum = Math.sin(2 * Math.PI * 60 * t) * 0.04;
    noiseData[i] = white + hum;
  }
  const noiseSrc = audioCtx.createBufferSource();
  noiseSrc.buffer = noiseBuf;
  noiseSrc.connect(dest);

  // Beat hits every 0.5s (120 BPM)
  const beatTimes = [];
  for (let t = 0.5; t < durationSec; t += 0.5) {
    beatTimes.push(t);
  }

  const stream = canvas.captureStream(fps);
  const audioTrack = dest.stream.getAudioTracks()[0];
  if (audioTrack) stream.addTrack(audioTrack);

  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4'
  ];
  const mimeType = candidates.find((t) => MediaRecorder.isTypeSupported(t)) || '';
  const recorderOptions = { videoBitsPerSecond: 3_500_000 };
  if (mimeType) recorderOptions.mimeType = mimeType;

  const recorder = new MediaRecorder(stream, recorderOptions);

  const chunks = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise((resolve) => {
    recorder.onstop = () => {
      audioCtx.close();
      resolve(new Blob(chunks, { type: mimeType || recorder.mimeType || 'video/mp4' }));
    };
  });

  // Schedule beats
  const startAudioTime = audioCtx.currentTime + 0.05;
  noiseSrc.start(startAudioTime);

  for (const bt of beatTimes) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, startAudioTime + bt);
    osc.frequency.exponentialRampToValueAtTime(42, startAudioTime + bt + 0.14);

    gain.gain.setValueAtTime(0.85, startAudioTime + bt);
    gain.gain.exponentialRampToValueAtTime(0.001, startAudioTime + bt + 0.22);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(startAudioTime + bt);
    osc.stop(startAudioTime + bt + 0.24);
  }

  recorder.start();

  // Pre-generate a small noise pattern canvas for fast grain overlay
  const grainCanvas = document.createElement('canvas');
  grainCanvas.width = 240;
  grainCanvas.height = 135;
  const grainCtx = grainCanvas.getContext('2d');
  const grainImg = grainCtx.createImageData(240, 135);

  const startTime = performance.now();
  const totalMs = durationSec * 1000;

  await new Promise((resolve) => {
    function drawFrame() {
      const elapsed = performance.now() - startTime;
      const t = elapsed / 1000;
      if (onProgress) onProgress(Math.min(1, elapsed / totalMs));

      // Background gradient
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, `hsl(${(t * 45) % 360}, 55%, 14%)`);
      grad.addColorStop(1, `hsl(${(t * 45 + 140) % 360}, 60%, 10%)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Moving geometric neon shapes
      for (let i = 0; i < 5; i++) {
        const angle = t * (1.2 + i * 0.25) + i * 1.3;
        const cx = width * 0.5 + Math.cos(angle) * (180 + i * 35);
        const cy = height * 0.5 + Math.sin(angle * 1.3) * (110 + i * 18);
        const radius = 38 + Math.sin(t * 4 + i) * 12;

        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${(i * 65 + t * 80) % 360}, 85%, 58%, 0.85)`;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }

      // Crisp text target to judge denoise sharpness
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FLITSCUT DEMO', width / 2, height / 2 - 10);
      ctx.font = '18px monospace';
      ctx.fillStyle = '#a5b4fc';
      ctx.fillText('Test Ruisonderdrukking & Flits-Effecten', width / 2, height / 2 + 26);

      // Heavy synthetic sensor grain (for testing Denoise!)
      const d = grainImg.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = (Math.random() * 255) | 0;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 52; // ~20% grain opacity
      }
      grainCtx.putImageData(grainImg, 0, 0);
      ctx.drawImage(grainCanvas, 0, 0, width, height);

      if (elapsed < totalMs) {
        requestAnimationFrame(drawFrame);
      } else {
        recorder.stop();
        resolve();
      }
    }
    requestAnimationFrame(drawFrame);
  });

  return donePromise;
}
