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

// Before / After compare & Social Aspect Crop & Smooth Crossfade
uniform float u_compare;          // 0 or 1
uniform float u_splitX;           // 0..1
uniform vec2 u_cropScale;         // cover-crop UV scale for social aspect ratios
uniform float u_crossfade;        // 0..1 (outgoing frame blend for smooth cuts)
uniform int u_transType;          // 0: Dissolve, 1: DipBlack, 2: DipWhite, 3: SlideLeft, 4: WipeRight, 5: ZoomIn, 6: Crossover

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

vec2 hash2(float n) {
  return fract(sin(vec2(n, n + 1.2345)) * vec2(43758.5453, 22578.1459)) * 2.0 - 1.0;
}

vec3 sampleBilateral(sampler2D tex, vec2 uv, float strength, out vec3 outSoftMean) {
  vec3 center = texture(tex, uv).rgb;
  outSoftMean = center;
  if (strength <= 0.01) return center;

  float centerLuma = luma(center);
  float sigmaS = 0.95 + strength * 1.25;
  float sigmaL = 0.025 + strength * 0.065; // Ultra-tight luma edge preservation
  float sigmaC = 0.028 + strength * 0.065; // Tight chroma edge preservation (prevents red/color bleed)
  float invTwoSigmaS2 = 1.0 / (2.0 * sigmaS * sigmaS);
  float invTwoSigmaL2 = 1.0 / (2.0 * sigmaL * sigmaL);
  float invTwoSigmaC2 = 1.0 / (2.0 * sigmaC * sigmaC);

  vec3 sum = vec3(0.0);
  float weightSum = 0.0;
  vec3 softSum = vec3(0.0);
  float softWeightSum = 0.0;

  float stepScale = 0.72 + strength * 0.28;

  for (int x = -2; x <= 2; x++) {
    for (int y = -2; y <= 2; y++) {
      vec2 offset = vec2(float(x), float(y)) * u_texelSize * stepScale;
      vec3 sampleCol = texture(tex, clamp(uv + offset, 0.0, 1.0)).rgb;
      float dist2 = float(x * x + y * y);

      float sLuma = luma(sampleCol);
      float dL = sLuma - centerLuma;
      vec3 dC = (sampleCol - vec3(sLuma)) - (center - vec3(centerLuma));
      vec3 dRGB = sampleCol - center;
      float chromaDist2 = dot(dC, dC) + dot(dRGB, dRGB) * 0.65;

      float w = exp(-dist2 * invTwoSigmaS2 - (dL * dL) * invTwoSigmaL2 - chromaDist2 * invTwoSigmaC2);
      sum += sampleCol * w;
      weightSum += w;

      float sw = exp(-dist2 * 0.18);
      softSum += sampleCol * sw;
      softWeightSum += sw;
    }
  }
  outSoftMean = softSum / max(softWeightSum, 0.0001);
  return sum / max(weightSum, 0.0001);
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

  // 4. Crisp Fresh Edge-Aware Clarity & Sharpen (uses denoised detail, never re-adds noise)
  if (u_sharpen > 0.01 || u_spatialDenoise > 0.05) {
    vec3 detail = col - softMean;
    float edgeMask = smoothstep(0.006, 0.045, length(detail));
    float clarityAmt = (u_spatialDenoise * 0.55) + (u_sharpen * 1.4);
    col = clamp(col + detail * edgeMask * clarityAmt, 0.0, 1.0);
  }

  // 5. Temporal Denoise (blend with previous frame if motion isn't huge)
  if (u_temporalDenoise > 0.01 && u_hasPrevFrame > 0.5 && u_impulse < 0.15) {
    vec2 prevUv = vec2(v_uv.x, 1.0 - v_uv.y);
    vec3 prev = texture(u_prevTex, prevUv).rgb;
    float diff = length(col - prev);
    // Adaptive weight: avoid ghosting on fast motion
    float motionMask = smoothstep(0.22, 0.03, diff);
    col = mix(col, prev, u_temporalDenoise * motionMask);
  }

  // 6. Skin-Tone-Safe Color Pop & Emotion Contrast
  col = (col - 0.5) * u_contrast + 0.5;
  float l = luma(col);
  float maxCh = max(col.r, max(col.g, col.b));
  float minCh = min(col.r, min(col.g, col.b));
  float curSat = maxCh - minCh;
  // Protect already-saturated skin/reds from oversaturating when boosting colors
  float satBoost = mix(u_saturation, 1.0 + (u_saturation - 1.0) * 0.45, smoothstep(0.18, 0.55, curSat));
  col = mix(vec3(l), col, satBoost);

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

  // 9. Pro LumaFusion-style Transitions (c = 1.0 outgoing -> 0.0 incoming)
  if (u_crossfade > 0.005 && u_hasPrevFrame > 0.5) {
    float c = clamp(u_crossfade, 0.0, 1.0);
    float prog = clamp(1.0 - c, 0.0, 1.0); // 0 -> 1
    // Quartic ease-in-out for snappy, silky-smooth glide
    float ease = prog < 0.5
      ? 8.0 * prog * prog * prog * prog
      : 1.0 - pow(-2.0 * prog + 2.0, 4.0) * 0.5;
    float mid = sin(ease * 3.14159265); // 0 -> 1 -> 0 velocity peak
    vec2 prevBase = vec2(v_uv.x, 1.0 - v_uv.y);

    if (u_transType == 1) {
      // Dip to Black (snappy curve)
      vec3 prev = texture(u_prevTex, prevBase).rgb;
      if (ease < 0.5) {
        col = prev * (1.0 - ease * 2.0);
      } else {
        col = col * ((ease - 0.5) * 2.0);
      }
    } else if (u_transType == 2) {
      // Dip to White / Flash
      vec3 prev = texture(u_prevTex, prevBase).rgb;
      if (ease < 0.5) {
        col = mix(prev, vec3(1.0), ease * 2.0);
      } else {
        col = mix(vec3(1.0), col, (ease - 0.5) * 2.0);
      }
    } else if (u_transType == 3) {
      // Slide Left with directional motion blur
      float blurAmt = mid * 0.022;
      if (v_uv.x < 1.0 - ease) {
        vec2 pUv = vec2(v_uv.x + ease, prevBase.y);
        col = (
          texture(u_prevTex, clamp(pUv - vec2(blurAmt, 0.0), 0.001, 0.999)).rgb +
          texture(u_prevTex, clamp(pUv, 0.001, 0.999)).rgb +
          texture(u_prevTex, clamp(pUv + vec2(blurAmt, 0.0), 0.001, 0.999)).rgb
        ) / 3.0;
      } else {
        vec2 sUv = (vec2(v_uv.x - (1.0 - ease), v_uv.y) - 0.5) * u_cropScale + 0.5;
        col = (
          texture(u_videoTex, clamp(sUv - vec2(blurAmt, 0.0), 0.001, 0.999)).rgb +
          texture(u_videoTex, clamp(sUv, 0.001, 0.999)).rgb +
          texture(u_videoTex, clamp(sUv + vec2(blurAmt, 0.0), 0.001, 0.999)).rgb
        ) / 3.0;
      }
    } else if (u_transType == 4) {
      // Wipe Right (crisp feathered edge)
      float mask = smoothstep(ease - 0.025, ease + 0.025, v_uv.x);
      vec3 prev = texture(u_prevTex, prevBase).rgb;
      col = mix(col, prev, mask);
    } else if (u_transType == 5) {
      // Zoom In Whip (radial motion blur + fast glide)
      float zOut = 1.0 + ease * 0.55;
      float zIn = mix(0.75, 1.0, ease);
      vec2 prevUv = (prevBase - 0.5) / zOut + 0.5;
      vec2 inUv = (baseUv - 0.5) / zIn + 0.5;
      vec2 dirOut = (prevBase - 0.5) * (mid * 0.03);
      vec2 dirIn = (baseUv - 0.5) * (mid * 0.03);
      vec3 prev = (
        texture(u_prevTex, clamp(prevUv - dirOut, 0.001, 0.999)).rgb +
        texture(u_prevTex, clamp(prevUv, 0.001, 0.999)).rgb +
        texture(u_prevTex, clamp(prevUv + dirOut, 0.001, 0.999)).rgb
      ) / 3.0;
      vec3 nextCol = (
        texture(u_videoTex, clamp(inUv - dirIn, 0.001, 0.999)).rgb +
        texture(u_videoTex, clamp(inUv, 0.001, 0.999)).rgb +
        texture(u_videoTex, clamp(inUv + dirIn, 0.001, 0.999)).rgb
      ) / 3.0;
      col = mix(prev, nextCol, ease);
    } else if (u_transType == 6) {
      // 6: LumaFusion Crossover (silky whip-glide + depth scale + directional motion blur)
      float scaleOut = mix(1.0, 0.86, ease);
      float scaleIn = mix(0.86, 1.0, ease);
      float shift = 0.65;
      vec2 prevUv = (prevBase - 0.5) / scaleOut + 0.5 + vec2(ease * shift, 0.0);
      vec2 inUv = (baseUv - 0.5) / scaleIn + 0.5 - vec2((1.0 - ease) * shift, 0.0);

      float blur = mid * 0.026;
      vec3 prev = (
        texture(u_prevTex, clamp(prevUv - vec2(blur, 0.0), 0.001, 0.999)).rgb +
        texture(u_prevTex, clamp(prevUv, 0.001, 0.999)).rgb +
        texture(u_prevTex, clamp(prevUv + vec2(blur, 0.0), 0.001, 0.999)).rgb
      ) / 3.0;
      vec3 nextCol = (
        texture(u_videoTex, clamp(inUv - vec2(blur, 0.0), 0.001, 0.999)).rgb +
        texture(u_videoTex, clamp(inUv, 0.001, 0.999)).rgb +
        texture(u_videoTex, clamp(inUv + vec2(blur, 0.0), 0.001, 0.999)).rgb
      ) / 3.0;

      // Softly fade out-of-bounds edges instead of smearing border pixels
      float prevInBounds = step(0.0, prevUv.x) * step(prevUv.x, 1.0);
      float nextInBounds = step(0.0, inUv.x) * step(inUv.x, 1.0);
      prev *= mix(0.25, 1.0, prevInBounds);
      nextCol *= mix(0.25, 1.0, nextInBounds);

      col = mix(prev, nextCol, ease) + vec3(mid * 0.07);
    } else {
      // 0: Silky Cross Dissolve
      float glideScale = 1.0 + ease * 0.05;
      vec2 prevUv = (prevBase - 0.5) / glideScale + 0.5;
      vec3 prev = texture(u_prevTex, clamp(prevUv, 0.001, 0.999)).rgb;
      col = mix(prev, col, ease);
    }
  }

  // 10. CapCut Social Overlay (Captions + Progress Bar)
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
      'u_compare', 'u_splitX', 'u_cropScale', 'u_crossfade', 'u_transType'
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

    gl.uniform1f(this.uniforms.u_compare, params.compare ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.u_splitX, params.splitX);
    const crop = params.cropScale || [1.0, 1.0];
    gl.uniform2f(this.uniforms.u_cropScale, crop[0], crop[1]);
    gl.uniform1f(this.uniforms.u_crossfade, crossfade);
    gl.uniform1i(this.uniforms.u_transType, params.transType || 0);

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
