/**
 * WebGL2 Video Processor
 * Real-time GPU pipeline for:
 * - Spatial Bilateral Denoise (edge-preserving noise reduction)
 * - Temporal Denoise (frame-to-frame noise averaging)
 * - Sharpen / Clarity
 * - Flashy Effects: Flash/Exposure Burst, Zoom Punch, RGB Split, Camera Shake, Color Pop & Bloom
 * - Before/After Split-Screen Comparison
 */

const VERTEX_SHADER = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
float hueWeight(vec3 c, float targetDeg) {
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  float d = mx - mn;
  if (d < 0.02) return 0.0;
  float h = 0.0;
  if (mx == c.r) h = mod((c.g - c.b) / d, 6.0);
  else if (mx == c.g) h = (c.b - c.r) / d + 2.0;
  else h = (c.r - c.g) / d + 4.0;
  float deg = mod(h * 60.0 + 360.0, 360.0);
  float dist = abs(mod(deg - targetDeg + 540.0, 360.0) - 180.0);
  float w = smoothstep(55.0, 12.0, dist);
  return w * smoothstep(0.02, 0.20, d);
}

void main() {
  v_uv = a_pos * 0.5 + 0.5;
  // Flip Y for HTMLVideoElement / Canvas texture coordinates
  v_uv.y = 1.0 - v_uv.y;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_videoTex;
uniform sampler2D u_prevTex;
uniform sampler2D u_overlayTex;
uniform float u_hasOverlay;
uniform vec2 u_texelSize;
uniform float u_time;

// Denoise & Clarity
uniform float u_spatialDenoise;   // 0..1
uniform float u_temporalDenoise;  // 0..0.85
uniform float u_hasPrevFrame;     // 0 or 1
uniform float u_sharpen;          // 0..1

// Flashy effects
uniform float u_impulse;          // 0..1 (decaying flash/beat impulse)
uniform float u_flashIntensity;   // 0..1.5
uniform float u_zoomPunch;        // 0..1
uniform float u_rgbSplit;         // 0..1
uniform float u_shake;            // 0..1

// Color grading
uniform float u_saturation;       // 0.5..2.0
uniform float u_contrast;         // 0.7..1.8
uniform float u_bloom;            // 0..1
uniform float u_exposure;         // -0.5..0.5
uniform float u_shadows;          // -0.5..0.5
uniform float u_highlights;       // -0.5..0.5
uniform float u_temp;             // -0.5..0.5
uniform float u_vibrance;         // -0.5..0.5
uniform float u_hueRed;           // -0.5..0.5
uniform float u_hueYellow;        // -0.5..0.5
uniform float u_hueGreen;         // -0.5..0.5
uniform float u_hueBlue;          // -0.5..0.5
uniform float u_huePurple;        // -0.5..0.5
uniform float u_deband;           // 0..1

// Before / After compare & Social Aspect Crop & Smooth Crossfade
uniform float u_compare;          // 0 or 1
uniform float u_splitX;           // 0..1
uniform vec2 u_cropScale;         // cover-crop UV scale for social aspect ratios

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

vec2 hash2(float n) {
  return fract(sin(vec2(n, n + 1.2345)) * vec2(43758.5453, 22578.1459)) * 2.0 - 1.0;
}

vec3 rgb2ycc(vec3 c) {
  float y = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
  return vec3(y, -0.168736 * c.r - 0.331264 * c.g + 0.5 * c.b, 0.5 * c.r - 0.418688 * c.g - 0.081312 * c.b);
}

vec3 ycc2rgb(vec3 ycc) {
  return clamp(vec3(
    ycc.x + 1.402 * ycc.z,
    ycc.x - 0.344136 * ycc.y - 0.714136 * ycc.z,
    ycc.x + 1.772 * ycc.y
  ), 0.0, 1.0);
}

vec3 sampleBilateral(sampler2D tex, vec2 uv, float strength, out vec3 outCenter) {
  vec3 center = texture(tex, uv).rgb;
  outCenter = center;
  if (strength <= 0.01) return center;

  vec3 cYCC = rgb2ycc(center);
  // Shadow-adaptive noise profile: dark areas have more sensor noise, highlights stay crisp
  float shadowBoost = mix(1.50, 0.85, smoothstep(0.05, 0.65, cYCC.x));
  float sigmaY = (0.032 + strength * 0.080) * shadowBoost;
  float sigmaC = (0.075 + strength * 0.140) * shadowBoost;
  float inv2Y = 1.0 / (2.0 * sigmaY * sigmaY);
  float inv2C = 1.0 / (2.0 * sigmaC * sigmaC);

  float sumY = cYCC.x, wSumY = 1.0;
  vec2 sumC = cYCC.yz;
  float wSumC = 1.0;
  float step1 = 1.0 + strength * 0.45;
  float step2 = step1 * 2.1;

  // Fast 12+1 diamond taps (2x faster on iPad GPU for smooth 30fps, covers both fine & coarse noise)
  vec2 offs[12] = vec2[12](
    vec2(step1, 0.0), vec2(-step1, 0.0), vec2(0.0, step1), vec2(0.0, -step1),
    vec2(step1, step1), vec2(-step1, step1), vec2(step1, -step1), vec2(-step1, -step1),
    vec2(step2, 0.0), vec2(-step2, 0.0), vec2(0.0, step2), vec2(0.0, -step2)
  );
  float spW[12] = float[12](0.85, 0.85, 0.85, 0.85, 0.65, 0.65, 0.65, 0.65, 0.45, 0.45, 0.45, 0.45);

  for (int i = 0; i < 12; i++) {
    vec3 sYCC = rgb2ycc(texture(tex, clamp(uv + offs[i] * u_texelSize, 0.0, 1.0)).rgb);
    float dY = sYCC.x - cYCC.x;
    vec2 dC = sYCC.yz - cYCC.yz;
    float cDist2 = dot(dC, dC);

    float wy = spW[i] * exp(-(dY * dY) * inv2Y - cDist2 * (inv2C * 0.35));
    sumY += sYCC.x * wy;
    wSumY += wy;

    float wc = spW[i] * exp(-(dY * dY) * (inv2Y * 0.08) - cDist2 * inv2C);
    sumC += sYCC.yz * wc;
    wSumC += wc;
  }
  float cleanY = mix(cYCC.x, sumY / wSumY, min(0.84, 0.45 + strength * 0.90));
  vec2 cleanC = mix(cYCC.yz, sumC / wSumC, min(0.98, 0.65 + strength * 0.95));
  return ycc2rgb(vec3(cleanY, cleanC));
}

float hueWeight(vec3 c, float targetDeg) {
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  float d = mx - mn;
  if (d < 0.02) return 0.0;
  float h = 0.0;
  if (mx == c.r) h = mod((c.g - c.b) / d, 6.0);
  else if (mx == c.g) h = (c.b - c.r) / d + 2.0;
  else h = (c.r - c.g) / d + 4.0;
  float deg = mod(h * 60.0 + 360.0, 360.0);
  float dist = abs(mod(deg - targetDeg + 540.0, 360.0) - 180.0);
  float w = smoothstep(55.0, 12.0, dist);
  return w * smoothstep(0.02, 0.20, d);
}

void main() {
  vec2 baseUv = (v_uv - 0.5) * u_cropScale + 0.5;

  // Original side of split-screen comparison
  if (u_compare > 0.5 && v_uv.x < u_splitX) {
    outColor = vec4(texture(u_videoTex, clamp(baseUv, 0.001, 0.999)).rgb, 1.0);
    return;
  }

  // 1. Smooth Zoom Punch & Damped Sinusoidal Camera Shake UV transform
  vec2 uv = baseUv;
  float smoothZoom = smoothstep(0.0, 1.0, u_impulse);
  float zoomFactor = 1.0 + smoothZoom * u_zoomPunch * 0.20;
  uv = (uv - 0.5) / zoomFactor + 0.5;

  if (u_shake > 0.01 && u_impulse > 0.005) {
    vec2 shakeOffset = vec2(sin(u_time * 34.0), cos(u_time * 27.0)) * (u_impulse * u_shake * 0.016);
    uv += shakeOffset;
  }
  uv = clamp(uv, 0.001, 0.999);

  // 2. Spatial Luma/Chroma Bilateral Denoise
  vec3 softMean = vec3(0.0);
  vec3 col = sampleBilateral(u_videoTex, uv, u_spatialDenoise, softMean);

  // 3. RGB Split / Chromatic Aberration (on flash impulse)
  float splitAmount = u_impulse * u_rgbSplit * 0.018;
  if (splitAmount > 0.0005) {
    vec2 dir = (uv - 0.5) * splitAmount * 2.0 + vec2(splitAmount * 0.5, 0.0);
    float r = texture(u_videoTex, clamp(uv + dir, 0.0, 1.0)).r;
    float b = texture(u_videoTex, clamp(uv - dir, 0.0, 1.0)).b;
    col = mix(col, vec3(r, col.g, b), clamp(u_impulse * 1.2, 0.0, 1.0));
  }

  // 4. Crisp Halo-Free Sharpen (tuned edge threshold for real camera footage, never sharpens flat noise)
  if (u_sharpen > 0.01) {
    vec3 nb = (
      texture(u_videoTex, clamp(uv + vec2(u_texelSize.x, 0.0), 0.0, 1.0)).rgb +
      texture(u_videoTex, clamp(uv - vec2(u_texelSize.x, 0.0), 0.0, 1.0)).rgb +
      texture(u_videoTex, clamp(uv + vec2(0.0, u_texelSize.y), 0.0, 1.0)).rgb +
      texture(u_videoTex, clamp(uv - vec2(0.0, u_texelSize.y), 0.0, 1.0)).rgb
    ) * 0.25;
    vec3 diff = col - nb;
    float edgeMask = smoothstep(0.012, 0.045, length(diff));
    vec3 hi = clamp(diff * (u_sharpen * 0.95) * edgeMask, -0.09, 0.09);
    col = clamp(col + hi, 0.0, 1.0);
  }

  // 5. Fast 5-tap Motion-Compensated Temporal Denoise (keeps 30fps smooth on iPad)
  if (u_temporalDenoise > 0.01 && u_hasPrevFrame > 0.5 && u_impulse < 0.15) {
    vec2 prevUv = vec2(v_uv.x, 1.0 - v_uv.y);
    vec3 bestPrev = texture(u_prevTex, prevUv).rgb;
    float bestDiff = length(col - bestPrev);
    vec2 step2 = u_texelSize * 2.0;
    vec2 dirs[4] = vec2[4](vec2(step2.x, 0.0), vec2(-step2.x, 0.0), vec2(0.0, step2.y), vec2(0.0, -step2.y));
    for (int m = 0; m < 4; m++) {
      vec3 cand = texture(u_prevTex, clamp(prevUv + dirs[m], 0.001, 0.999)).rgb;
      float df = length(col - cand);
      if (df < bestDiff) { bestDiff = df; bestPrev = cand; }
    }
    float motionMask = smoothstep(0.14, 0.015, bestDiff);
    vec3 curYCC = rgb2ycc(col);
    vec3 prvYCC = rgb2ycc(bestPrev);
    float ty = mix(curYCC.x, prvYCC.x, min(0.26, u_temporalDenoise * 0.65) * motionMask);
    vec2 tc = mix(curYCC.yz, prvYCC.yz, min(0.42, u_temporalDenoise * 0.95) * motionMask);
    col = ycc2rgb(vec3(ty, tc));
  }

  // 6. CapCut-style Exposure, Shadows/Highlights, White Balance, Vibrance & Contrast
  if (abs(u_exposure) > 0.002) col *= exp2(u_exposure * 1.4);
  if (abs(u_temp) > 0.002) {
    col.r *= 1.0 + u_temp * 0.28;
    col.b *= 1.0 - u_temp * 0.28;
  }
  if (abs(u_shadows) > 0.002 || abs(u_highlights) > 0.002) {
    float lSH = luma(col);
    float wS = smoothstep(0.55, 0.0, lSH);
    float wH = smoothstep(0.45, 1.0, lSH);
    col *= exp2(wS * u_shadows * 1.1 + wH * u_highlights * 0.9);
  }
  col = clamp(col, 0.0, 1.0);
  col = (col - 0.5) * u_contrast + 0.5;
  float l = luma(col);
  float maxCh = max(col.r, max(col.g, col.b));
  float minCh = min(col.r, min(col.g, col.b));
  float curSat = maxCh - minCh;
  // Vibrance boosts muted tones without oversaturating skin/reds
  float vibAmt = u_vibrance * (1.0 - smoothstep(0.15, 0.65, curSat));
  float satBoost = mix(u_saturation, 1.0 + (u_saturation - 1.0) * 0.45, smoothstep(0.18, 0.55, curSat)) + vibAmt;
  col = clamp(mix(vec3(l), col, max(0.0, satBoost)), 0.0, 1.0);

  // 6b. Per-Color Gradient Control (Red, Yellow, Green, Blue, Purple) with soft gamut protection
  if (abs(u_hueRed) + abs(u_hueYellow) + abs(u_hueGreen) + abs(u_hueBlue) + abs(u_huePurple) > 0.005) {
    float adj = u_hueRed * hueWeight(col, 0.0)
              + u_hueYellow * hueWeight(col, 50.0)
              + u_hueGreen * hueWeight(col, 140.0)
              + u_hueBlue * hueWeight(col, 225.0)
              + u_huePurple * hueWeight(col, 290.0);
    float lCol = luma(col);
    // Boost/tame saturation & brightness cleanly without clipping highlights
    vec3 chroma = col - vec3(lCol);
    float headroom = 1.0 - smoothstep(0.75, 1.0, max(col.r, max(col.g, col.b))) * 0.55;
    col = clamp(vec3(lCol * (1.0 + adj * 0.16 * headroom)) + chroma * (1.0 + adj * 0.75 * headroom), 0.0, 1.0);
  }

  // 6c. Smooth Gradient Anti-Banding (removes 8-bit steps in red/blue/purple lighting)
  if (u_deband > 0.01) {
    vec3 dA = texture(u_videoTex, clamp(uv + vec2(u_texelSize.x * 2.5, u_texelSize.y * 1.5), 0.0, 1.0)).rgb;
    vec3 dB = texture(u_videoTex, clamp(uv - vec2(u_texelSize.x * 2.5, u_texelSize.y * 1.5), 0.0, 1.0)).rgb;
    float gradFlat = smoothstep(0.025, 0.003, max(length(col - dA), length(col - dB)));
    float n1 = fract(dot(gl_FragCoord.xy, vec2(0.754877666, 0.56984029)));
    float n2 = fract(dot(gl_FragCoord.xy.yx, vec2(0.618033988, 0.38196601)));
    col = clamp(col + (n1 - n2) * (0.0035 * u_deband * (0.4 + 0.6 * gradFlat)), 0.0, 1.0);
  }

  // 7. Neon Glow / Bloom
  if (u_bloom > 0.01) {
    vec3 glow = vec3(0.0);
    float r = 3.5;
    glow += max(texture(u_videoTex, clamp(uv + vec2(r, 0.0) * u_texelSize, 0.0, 1.0)).rgb - 0.55, 0.0);
    glow += max(texture(u_videoTex, clamp(uv - vec2(r, 0.0) * u_texelSize, 0.0, 1.0)).rgb - 0.55, 0.0);
    glow += max(texture(u_videoTex, clamp(uv + vec2(0.0, r) * u_texelSize, 0.0, 1.0)).rgb - 0.55, 0.0);
    glow += max(texture(u_videoTex, clamp(uv - vec2(0.0, r) * u_texelSize, 0.0, 1.0)).rgb - 0.55, 0.0);
    col += glow * (u_bloom * 0.45);
  }

  // 8. Flash / Exposure Burst
  if (u_impulse > 0.005 && u_flashIntensity > 0.01) {
    float flash = u_impulse * u_flashIntensity;
    col = col + vec3(flash * 0.55);
    col = mix(col, vec3(1.0), clamp(flash * 0.22, 0.0, 0.6));
  }

  // 9. CapCut Social Overlay (Captions + Progress Bar)
  if (u_hasOverlay > 0.5) {
    vec4 ov = texture(u_overlayTex, v_uv);
    col = mix(col, ov.rgb, ov.a);
  }

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export class WebGLVideoProcessor {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      preserveDrawingBuffer: true,
      powerPreference: 'default'
    });

    if (!this.gl) {
      throw new Error('WebGL2 wordt niet ondersteund door deze browser.');
    }

    this.hasPrevFrame = false;
    this._init();
  }

  _compileShader(type, source) {
    const gl = this.gl;
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error('Shader compile error: ' + info);
    }
    return shader;
  }

  _init() {
    const gl = this.gl;
    const vs = this._compileShader(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = this._compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error('Program link error: ' + gl.getProgramInfoLog(prog));
    }
    this.program = prog;
    gl.useProgram(prog);

    // Fullscreen quad
    const quad = new Float32Array([
      -1, -1, 1, -1, -1, 1,
      -1, 1, 1, -1, 1, 1
    ]);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    // Textures
    this.videoTex = this._createTexture();
    this.prevTex = this._createTexture();
    this.overlayTex = this._createTexture();

    // Uniform locations
    const names = [
      'u_videoTex', 'u_prevTex', 'u_overlayTex', 'u_hasOverlay', 'u_texelSize', 'u_time',
      'u_spatialDenoise', 'u_temporalDenoise', 'u_hasPrevFrame', 'u_sharpen',
      'u_impulse', 'u_flashIntensity', 'u_zoomPunch', 'u_rgbSplit', 'u_shake',
      'u_saturation', 'u_contrast', 'u_bloom',
      'u_exposure', 'u_shadows', 'u_highlights', 'u_temp', 'u_vibrance',
      'u_hueRed', 'u_hueYellow', 'u_hueGreen', 'u_hueBlue', 'u_huePurple', 'u_deband',
      'u_compare', 'u_splitX', 'u_cropScale'
    ];
    this.uniforms = {};
    for (const n of names) {
      this.uniforms[n] = gl.getUniformLocation(prog, n);
    }
  }

  _createTexture() {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return tex;
  }

  resize(width, height) {
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.hasPrevFrame = false;
    }
    this.gl.viewport(0, 0, width, height);
  }

  resetTemporal() {
    this.hasPrevFrame = false;
  }

  render(source, params, time, impulse, crossfade = 0, overlayCanvas = null) {
    const gl = this.gl;
    const w = this.canvas.width;
    const h = this.canvas.height;

    gl.viewport(0, 0, w, h);
    gl.useProgram(this.program);

    // Upload current video frame
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.uniform1i(this.uniforms.u_videoTex, 0);

    // Bind previous frame texture
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.prevTex);
    gl.uniform1i(this.uniforms.u_prevTex, 1);

    gl.uniform2f(this.uniforms.u_texelSize, 1.0 / w, 1.0 / h);
    gl.uniform1f(this.uniforms.u_time, time);

    gl.uniform1f(this.uniforms.u_spatialDenoise, params.spatialDenoise);
    gl.uniform1f(this.uniforms.u_temporalDenoise, params.temporalDenoise);
    gl.uniform1f(this.uniforms.u_hasPrevFrame, this.hasPrevFrame ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.u_sharpen, params.sharpen);

    gl.uniform1f(this.uniforms.u_impulse, impulse);
    gl.uniform1f(this.uniforms.u_flashIntensity, params.flashIntensity);
    gl.uniform1f(this.uniforms.u_zoomPunch, params.zoomPunch);
    gl.uniform1f(this.uniforms.u_rgbSplit, params.rgbSplit);
    gl.uniform1f(this.uniforms.u_shake, params.shake);

    gl.uniform1f(this.uniforms.u_saturation, params.saturation);
    gl.uniform1f(this.uniforms.u_contrast, params.contrast);
    gl.uniform1f(this.uniforms.u_bloom, params.bloom);
    gl.uniform1f(this.uniforms.u_exposure, params.exposure || 0);
    gl.uniform1f(this.uniforms.u_shadows, params.shadows || 0);
    gl.uniform1f(this.uniforms.u_highlights, params.highlights || 0);
    gl.uniform1f(this.uniforms.u_temp, params.temp || 0);
    gl.uniform1f(this.uniforms.u_vibrance, params.vibrance || 0);
    gl.uniform1f(this.uniforms.u_hueRed, params.hueRed || 0);
    gl.uniform1f(this.uniforms.u_hueYellow, params.hueYellow || 0);
    gl.uniform1f(this.uniforms.u_hueGreen, params.hueGreen || 0);
    gl.uniform1f(this.uniforms.u_hueBlue, params.hueBlue || 0);
    gl.uniform1f(this.uniforms.u_huePurple, params.huePurple || 0);
    gl.uniform1f(this.uniforms.u_deband, params.deband != null ? params.deband : 0.35);

    gl.uniform1f(this.uniforms.u_compare, params.compare ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.u_splitX, params.splitX);
    const crop = params.cropScale || [1.0, 1.0];
    gl.uniform2f(this.uniforms.u_cropScale, crop[0], crop[1]);

    if (overlayCanvas) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.overlayTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, overlayCanvas);
      gl.uniform1i(this.uniforms.u_overlayTex, 2);
      gl.uniform1f(this.uniforms.u_hasOverlay, 1.0);
    } else {
      gl.uniform1f(this.uniforms.u_hasOverlay, 0.0);
    }

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // Copy rendered framebuffer into prevTex for temporal denoise or smooth crossfade transitions
    if (params.temporalDenoise > 0.01 || params.keepPrevFrame) {
      if (crossfade < 0.05) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.prevTex);
        gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, w, h, 0);
        this.hasPrevFrame = true;
      }
    } else {
      this.hasPrevFrame = false;
    }
  }
}
