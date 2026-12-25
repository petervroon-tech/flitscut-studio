/* VroonCut Pro — WebGL2 compositor (transform, crop, Color Board, effecten, overgang-wipe) */
(function () {
  'use strict';
  const VC = window.VC = window.VC || {};

  const VS = `#version 300 es
in vec2 a_pos;
uniform vec2 u_proj;
uniform vec2 u_quad;
uniform vec2 u_off;
uniform float u_rot;
uniform float u_scale;
uniform vec2 u_flip;
out vec2 v_uv;
out vec2 v_scr;
vec3 rgb2ycc(vec3 c){
  float y = 0.299*c.r + 0.587*c.g + 0.114*c.b;
  return vec3(y, -0.168736*c.r - 0.331264*c.g + 0.5*c.b, 0.5*c.r - 0.418688*c.g - 0.081312*c.b);
}
vec3 ycc2rgb(vec3 ycc){
  return clamp(vec3(ycc.x + 1.402*ycc.z, ycc.x - 0.344136*ycc.y - 0.714136*ycc.z, ycc.x + 1.772*ycc.y), 0.0, 1.0);
}
float hueWeight(vec3 c, float td){
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), d = mx - mn;
  if (d < 0.02) return 0.0;
  float h = mx==c.r ? mod((c.g-c.b)/d, 6.0) : (mx==c.g ? (c.b-c.r)/d+2.0 : (c.r-c.g)/d+4.0);
  float deg = mod(h*60.0 + 360.0, 360.0);
  float dist = abs(mod(deg - td + 540.0, 360.0) - 180.0);
  return smoothstep(55.0, 12.0, dist) * smoothstep(0.02, 0.20, d);
}

void main(){
  v_uv = a_pos*0.5+0.5;
  if (u_flip.x < 0.0) v_uv.x = 1.0 - v_uv.x;
  if (u_flip.y < 0.0) v_uv.y = 1.0 - v_uv.y;
  vec2 p = a_pos*0.5*u_quad*u_scale;
  float c = cos(u_rot), s = sin(u_rot);
  p = vec2(c*p.x - s*p.y, s*p.x + c*p.y) + u_off;
  vec2 ndc = p/(u_proj*0.5);
  v_scr = ndc*0.5+0.5;
  gl_Position = vec4(ndc,0.0,1.0);
}`;

  const FS = `#version 300 es
precision highp float;
in vec2 v_uv;
in vec2 v_scr;
out vec4 o;
uniform sampler2D u_tex;
uniform int u_mode;          // 0 = textuur, 1 = effen kleur
uniform vec4 u_solid;
uniform float u_opacity;
uniform vec4 u_crop;         // l,r,t,b
uniform vec2 u_texel;
uniform float u_aspect;
uniform float u_time;
uniform float u_temp, u_tint, u_contrast, u_vibrance;
uniform vec4 u_exp, u_sat, u_hue, u_amt;
uniform vec4 u_ch1;
uniform vec2 u_ch2;
uniform float u_blur, u_sharpen, u_denoise, u_vignette, u_grain, u_bw, u_sepia, u_glow, u_pixel, u_rgb;
uniform vec2 u_wipe;
uniform float u_key;
uniform vec3 u_keyc;

float luma(vec3 c){ return dot(c, vec3(0.2126,0.7152,0.0722)); }
vec3 tap(vec2 uv){ return texture(u_tex, clamp(uv,0.0005,0.9995)).rgb; }
vec3 hueRGB(float deg){
  float h = deg/60.0;
  return clamp(abs(mod(h+vec3(0.0,4.0,2.0),6.0)-3.0)-1.0, 0.0, 1.0);
}
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }

vec3 rgb2ycc(vec3 c){
  float y = 0.299*c.r + 0.587*c.g + 0.114*c.b;
  return vec3(y, -0.168736*c.r - 0.331264*c.g + 0.5*c.b, 0.5*c.r - 0.418688*c.g - 0.081312*c.b);
}
vec3 ycc2rgb(vec3 ycc){
  return clamp(vec3(ycc.x + 1.402*ycc.z, ycc.x - 0.344136*ycc.y - 0.714136*ycc.z, ycc.x + 1.772*ycc.y), 0.0, 1.0);
}
float hueWeight(vec3 c, float td){
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), d = mx - mn;
  if (d < 0.02) return 0.0;
  float h = mx==c.r ? mod((c.g-c.b)/d, 6.0) : (mx==c.g ? (c.b-c.r)/d+2.0 : (c.r-c.g)/d+4.0);
  float deg = mod(h*60.0 + 360.0, 360.0);
  float dist = abs(mod(deg - td + 540.0, 360.0) - 180.0);
  return smoothstep(55.0, 12.0, dist) * smoothstep(0.02, 0.20, d);
}

void main(){
  if (u_mode == 1) { o = vec4(u_solid.rgb*u_solid.a*u_opacity, u_solid.a*u_opacity); return; }
  vec2 uv = v_uv;
  if (uv.x < u_crop.x || uv.x > 1.0-u_crop.y || uv.y > 1.0-u_crop.z || uv.y < u_crop.w) discard;

  if (u_pixel > 0.001) {
    float cells = mix(600.0, 28.0, u_pixel);
    uv = (floor(uv*vec2(cells, cells/u_aspect))+0.5)/vec2(cells, cells/u_aspect);
  }
  vec4 t = texture(u_tex, clamp(uv,0.0005,0.9995));
  float a = t.a;
  vec3 col = a > 0.001 ? t.rgb/a : t.rgb;

  if (u_key > 0.001) {
    vec3 kc = u_keyc;
    vec2 cc = vec2(-0.169*col.r - 0.331*col.g + 0.5*col.b, 0.5*col.r - 0.419*col.g - 0.081*col.b);
    vec2 kk = vec2(-0.169*kc.r - 0.331*kc.g + 0.5*kc.b, 0.5*kc.r - 0.419*kc.g - 0.081*kc.b);
    float d = distance(cc, kk);
    float tol = u_key*0.40;
    float ka = smoothstep(tol, tol + 0.09, d);
    float spill = 1.0 - smoothstep(tol, tol + 0.35, d);
    col = mix(col, vec3(luma(col)), spill*0.6);
    a *= ka;
  }

  if (u_rgb > 0.001) {
    float s = u_rgb*0.012;
    col.r = tap(uv + vec2(s,0.0)).r;
    col.b = tap(uv - vec2(s,0.0)).b;
  }
  if (u_blur > 0.001) {
    float r = u_blur*0.018;
    vec3 acc = vec3(0.0);
    for (int i=0;i<16;i++){
      float an = float(i)*2.39996;
      float rr = sqrt((float(i)+0.5)/16.0)*r;
      acc += tap(uv + vec2(cos(an), sin(an)*u_aspect)*rr);
    }
    col = mix(col, acc/16.0, 1.0);
  }
  if (u_denoise > 0.001) {
    vec3 cYCC = rgb2ycc(col);
    float sb = mix(1.50, 0.85, smoothstep(0.05, 0.65, cYCC.x));
    float sY = (0.032 + u_denoise*0.080)*sb;
    float sC = (0.075 + u_denoise*0.140)*sb;
    float i2Y = 1.0/(2.0*sY*sY), i2C = 1.0/(2.0*sC*sC);
    float sumY = cYCC.x, wY = 1.0; vec2 sumC = cYCC.yz; float wC = 1.0;
    float st1 = 1.0 + u_denoise*0.45, st2 = st1*2.1;
    vec2 offs[12] = vec2[12](
      vec2(st1,0.0), vec2(-st1,0.0), vec2(0.0,st1), vec2(0.0,-st1),
      vec2(st1,st1), vec2(-st1,st1), vec2(st1,-st1), vec2(-st1,-st1),
      vec2(st2,0.0), vec2(-st2,0.0), vec2(0.0,st2), vec2(0.0,-st2)
    );
    float spW[12] = float[12](0.85,0.85,0.85,0.85, 0.65,0.65,0.65,0.65, 0.45,0.45,0.45,0.45);
    for (int i=0;i<12;i++){
      vec3 sYCC = rgb2ycc(tap(uv + offs[i]*u_texel));
      float dY = sYCC.x - cYCC.x; vec2 dC = sYCC.yz - cYCC.yz;
      float c2 = dot(dC,dC);
      float wy = spW[i]*exp(-dY*dY*i2Y - c2*(i2C*0.35));
      sumY += sYCC.x*wy; wY += wy;
      float wc = spW[i]*exp(-dY*dY*(i2Y*0.08) - c2*i2C);
      sumC += sYCC.yz*wc; wC += wc;
    }
    float cleanY = mix(cYCC.x, sumY/wY, min(0.84, 0.45 + u_denoise*0.90));
    vec2 cleanC = mix(cYCC.yz, sumC/wC, min(0.98, 0.65 + u_denoise*0.95));
    col = ycc2rgb(vec3(cleanY, cleanC));
  }
  if (u_sharpen > 0.01) {
    vec3 b = (tap(uv+vec2(u_texel.x,0.0))+tap(uv-vec2(u_texel.x,0.0))+tap(uv+vec2(0.0,u_texel.y))+tap(uv-vec2(0.0,u_texel.y)))*0.25;
    vec3 df = col - b;
    float em = smoothstep(0.012, 0.045, length(df));
    col = clamp(col + clamp(df*u_sharpen*0.95*em, -0.09, 0.09), 0.0, 1.0);
  }

  // ----- Color Board -----
  col.r *= 1.0 + u_temp*0.28; col.b *= 1.0 - u_temp*0.28;
  col.g *= 1.0 - u_tint*0.18; col.r *= 1.0 + u_tint*0.06; col.b *= 1.0 + u_tint*0.06;
  float l = luma(col);
  float wS = smoothstep(0.5, 0.0, l);
  float wH = smoothstep(0.45, 1.0, l);
  float wM = clamp(1.0 - wS - wH, 0.0, 1.0);
  float e = (u_exp.x + wS*u_exp.y + wM*u_exp.z + wH*u_exp.w)/100.0*1.4;
  col *= exp2(e);
  float sat = 1.0 + (u_sat.x + wS*u_sat.y + wM*u_sat.z + wH*u_sat.w)/100.0;
  float l2 = luma(col);
  float curS = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
  float vib = u_vibrance*(1.0 - smoothstep(0.15, 0.65, curS));
  col = mix(vec3(l2), col, max(sat + vib, 0.0));
  vec3 tint = hueRGB(u_hue.x)*u_amt.x + hueRGB(u_hue.y)*u_amt.y*wS + hueRGB(u_hue.z)*u_amt.z*wM + hueRGB(u_hue.w)*u_amt.w*wH;
  col += (tint - vec3(luma(tint)))/100.0*0.9;
  float ct = 1.0 + u_contrast/100.0;
  col = (col-0.5)*ct+0.5;
  if (abs(u_ch1.x)+abs(u_ch1.y)+abs(u_ch1.z)+abs(u_ch1.w)+abs(u_ch2.x) > 0.005) {
    float adj = u_ch1.x*hueWeight(col,0.0) + u_ch1.y*hueWeight(col,50.0) + u_ch1.z*hueWeight(col,140.0) + u_ch1.w*hueWeight(col,225.0) + u_ch2.x*hueWeight(col,290.0);
    float lc = luma(col), hr = 1.0 - smoothstep(0.75, 1.0, max(col.r, max(col.g, col.b)))*0.55;
    col = clamp(vec3(lc*(1.0+adj*0.16*hr)) + (col-vec3(lc))*(1.0+adj*0.75*hr), 0.0, 1.0);
  }
  if (u_ch2.y > 0.01) {
    vec3 dA = tap(uv + vec2(u_texel.x*2.5, u_texel.y*1.5)), dB = tap(uv - vec2(u_texel.x*2.5, u_texel.y*1.5));
    float gf = smoothstep(0.025, 0.003, max(length(col-dA), length(col-dB)));
    float n1 = fract(dot(gl_FragCoord.xy, vec2(0.754877666, 0.56984029)));
    float n2 = fract(dot(gl_FragCoord.xy.yx, vec2(0.618033988, 0.38196601)));
    col = clamp(col + (n1-n2)*(0.0035*u_ch2.y*(0.4+0.6*gf)), 0.0, 1.0);
  }

  if (u_bw > 0.001) col = mix(col, vec3(luma(col)), u_bw);
  if (u_sepia > 0.001) {
    float g = luma(col);
    vec3 sp = vec3(g*1.07, g*0.88, g*0.66);
    col = mix(col, sp, u_sepia);
  }
  if (u_glow > 0.001) {
    vec3 g = vec3(0.0);
    for (int i=0;i<12;i++){
      float an = float(i)*2.39996;
      float rr = sqrt((float(i)+0.5)/12.0)*0.03;
      g += max(tap(uv + vec2(cos(an), sin(an)*u_aspect)*rr) - 0.62, 0.0);
    }
    col += g/12.0*u_glow*3.2;
  }
  if (u_vignette > 0.001) {
    vec2 q = v_uv-0.5;
    float v = smoothstep(0.78, 0.2, length(q*vec2(1.0,1.0))*1.25);
    col *= mix(1.0, v, u_vignette);
  }
  if (u_grain > 0.001) {
    float n = hash(v_uv*vec2(1920.0,1080.0) + fract(u_time*7.0)*100.0) - 0.5;
    col += n*u_grain*0.22;
  }

  float alpha = a*u_opacity;
  if (u_wipe.y >= 0.0) {
    float edge = u_wipe.x*1.04 - 0.02;
    alpha *= 1.0 - smoothstep(edge-0.02, edge+0.02, v_scr.x);
  }
  col = clamp(col, 0.0, 1.0);
  o = vec4(col*alpha, alpha);
}`;

  VC.GL = class GL {
    constructor(canvas) {
      this.canvas = canvas;
      const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, premultipliedAlpha: true });
      if (!gl) throw new Error('WebGL2 niet beschikbaar');
      this.gl = gl;
      const mk = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(s));
        return s;
      };
      const p = gl.createProgram();
      gl.attachShader(p, mk(gl.VERTEX_SHADER, VS));
      gl.attachShader(p, mk(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Link: ' + gl.getProgramInfoLog(p));
      this.prog = p; gl.useProgram(p);
      const vb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(p, 'a_pos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      this.u = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const info = gl.getActiveUniform(p, i);
        this.u[info.name] = gl.getUniformLocation(p, info.name);
      }
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.projW = 1920; this.projH = 1080;
    }

    createTex() {
      const gl = this.gl;
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return t;
    }

    upload(tex, src) {
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      } catch (e) { /* bron (nog) niet leesbaar */ }
    }

    begin(projW, projH) {
      const gl = this.gl;
      this.projW = projW; this.projH = projH;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(this.prog);
    }

    _geom(L, qw, qh) {
      const gl = this.gl, u = this.u;
      gl.uniform2f(u.u_proj, this.projW, this.projH);
      gl.uniform2f(u.u_quad, qw, qh);
      gl.uniform2f(u.u_off, L.posX || 0, L.posY || 0);
      gl.uniform1f(u.u_rot, -(L.rot || 0) * Math.PI / 180);
      gl.uniform1f(u.u_scale, L.scale == null ? 1 : L.scale);
      gl.uniform2f(u.u_flip, L.flipX || 1, L.flipY || 1);
    }

    drawSolid(rgba) {
      const gl = this.gl, u = this.u;
      gl.uniform1i(u.u_mode, 1);
      gl.uniform4f(u.u_solid, rgba[0], rgba[1], rgba[2], rgba[3]);
      gl.uniform1f(u.u_opacity, 1);
      gl.uniform2f(u.u_wipe, 0, -1);
      this._geom({}, this.projW, this.projH);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    drawLayer(L) {
      const gl = this.gl, u = this.u;
      const pw = this.projW, ph = this.projH;
      let qw, qh;
      const sa = L.srcW / Math.max(1, L.srcH), pa = pw / ph;
      if (L.full) { qw = pw; qh = ph; }
      else if (L.conform === 'none') { qw = L.srcW; qh = L.srcH; }
      else if (L.conform === 'fill') { if (sa > pa) { qh = ph; qw = ph * sa; } else { qw = pw; qh = pw / sa; } }
      else { if (sa > pa) { qw = pw; qh = pw / sa; } else { qh = ph; qw = ph * sa; } }

      gl.uniform1i(u.u_mode, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, L.tex);
      gl.uniform1i(u.u_tex, 0);
      gl.uniform1f(u.u_opacity, L.opacity);
      const cr = L.crop || [0, 0, 0, 0];
      gl.uniform4f(u.u_crop, cr[0], cr[1], cr[2], cr[3]);
      gl.uniform2f(u.u_texel, 1 / Math.max(1, L.srcW), 1 / Math.max(1, L.srcH));
      gl.uniform1f(u.u_aspect, sa);
      gl.uniform1f(u.u_time, L.time || 0);
      const c = L.color || VC.defaultColor();
      gl.uniform1f(u.u_temp, c.temp / 100);
      gl.uniform1f(u.u_tint, c.tint / 100);
      gl.uniform1f(u.u_contrast, c.contrast);
      gl.uniform1f(u.u_vibrance, (c.vibrance || 0) / 100);
      gl.uniform4f(u.u_exp, c.exp[0], c.exp[1], c.exp[2], c.exp[3]);
      gl.uniform4f(u.u_sat, c.sat[0], c.sat[1], c.sat[2], c.sat[3]);
      gl.uniform4f(u.u_hue, c.hue[0], c.hue[1], c.hue[2], c.hue[3]);
      gl.uniform4f(u.u_amt, c.amt[0], c.amt[1], c.amt[2], c.amt[3]);
      const ch = c.ch || [0, 0, 0, 0, 0];
      gl.uniform4f(u.u_ch1, ch[0] / 100, ch[1] / 100, ch[2] / 100, ch[3] / 100);
      gl.uniform2f(u.u_ch2, (ch[4] || 0) / 100, (c.deband != null ? c.deband : 35) / 100);
      const f = L.fx || {};
      gl.uniform1f(u.u_blur, f.blur || 0);
      gl.uniform1f(u.u_sharpen, f.sharpen || 0);
      gl.uniform1f(u.u_denoise, f.denoise || 0);
      gl.uniform1f(u.u_vignette, f.vignette || 0);
      gl.uniform1f(u.u_grain, f.grain || 0);
      gl.uniform1f(u.u_bw, f.bw || 0);
      gl.uniform1f(u.u_sepia, f.sepia || 0);
      gl.uniform1f(u.u_glow, f.glow || 0);
      gl.uniform1f(u.u_pixel, f.pixel || 0);
      gl.uniform1f(u.u_rgb, f.rgb || 0);
      gl.uniform1f(u.u_key, f.key || 0);
      const kc = f.keyColor || [0, 1, 0];
      gl.uniform3f(u.u_keyc, kc[0], kc[1], kc[2]);
      if (L.wipe) gl.uniform2f(u.u_wipe, L.wipe[0], L.wipe[1]); else gl.uniform2f(u.u_wipe, 0, -1);
      this._geom(L, qw, qh);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  };
})();
