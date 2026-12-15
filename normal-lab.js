// VN Normal Lab — Real-Time WebGL2 Multi-Scale Anime Normal Map Generator

const STORAGE_KEY = 'vn_normal_lab_v1';
const PRESET_SPRITES = {
  sprite:  { orig: 'sprite/original.png',  laigter: 'sprite/original_n.png',  ai: 'sprite/normal.png' },
  sprite2: { orig: 'sprite2/original.png', laigter: 'sprite2/original_n.png', ai: 'sprite2/normal.png' },
};

let state = {
  spriteKey: 'sprite',
  viewMode: 'lit', // 'lit' | 'normal'
  compareSrc: 'gen', // 'gen' | 'laigter' | 'ai'
  gen: { bevel: 0.78, detail: 0.62, lineart: 0.85, smooth: 2.2, nblur: 2.5, strength: 1.35 },
  light: { x: 0.72, y: 0.45, z: 0.72, color: '#ffaa55', intensity: 2.6, ambient: 0.32 },
};

try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    const p = JSON.parse(saved);
    state.gen = Object.assign(state.gen, p.gen || {});
    state.light = Object.assign(state.light, p.light || {});
  }
} catch (_) {}

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ gen: state.gen, light: state.light })); } catch (_) {}
}

// ---------------- Shaders ----------------
const FULL_VS = `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUv;
void main() { vUv = aPos; gl_Position = vec4(aPos * 2.0 - 1.0, 0.0, 1.0); }
`;

const RECT_VS = `#version 300 es
precision highp float;
in vec2 aPos;
uniform vec4 uRect;
out vec2 vUv;
out vec2 vSceneUv;
void main() {
  vUv = aPos;
  vec2 s = uRect.xy + aPos * uRect.zw;
  vSceneUv = s;
  gl_Position = vec4(s.x * 2.0 - 1.0, 1.0 - s.y * 2.0, 0.0, 1.0);
}
`;

// Pass 1: Lineart-suppressed luminance + alpha into mipmapped FBO
const PREP_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uOrig;
uniform vec2 uTexel;
uniform float uLineart;
out vec4 fragColor;

float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

void main() {
  vec4 c0 = texture(uOrig, vUv);
  float l0 = lum(c0.rgb);
  float maxL = l0;
  // Morphological closing (max luminance in 5x5 ring) erases thin dark anime lineart
  if (uLineart > 0.01) {
    vec2 offs[8] = vec2[8](
      vec2( 1.0,  0.0), vec2(-1.0,  0.0), vec2( 0.0,  1.0), vec2( 0.0, -1.0),
      vec2( 2.0,  1.0), vec2(-2.0,  1.0), vec2( 1.0, -2.0), vec2(-1.0, -2.0)
    );
    for (int i = 0; i < 8; i++) {
      vec4 s = texture(uOrig, clamp(vUv + offs[i] * uTexel * 1.4, 0.0, 1.0));
      if (s.a > 0.1) maxL = max(maxL, lum(s.rgb));
    }
  }
  float cleanL = mix(l0, maxL, uLineart * smoothstep(0.45, 0.05, l0));
  fragColor = vec4(cleanL, c0.a, 0.0, 1.0);
}
`;

// Pass 2: True 2D SDF + Multi-Scale Luminance + Sculpt Brush -> Smooth Anime Normal Map
const NORM_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uPrep;   // R = cleanLum, G = alpha
uniform sampler2D uSdf;    // R = exact 2D Euclidean SDF [0..1]
uniform sampler2D uSculpt; // R = user sculpt height (0.5 = neutral)
uniform vec2 uTexel;
uniform vec4 uBbox;
uniform float uBevel;
uniform float uDetail;
uniform float uSmooth;
uniform float uStrength;
out vec4 fragColor;

float sampleHeight(vec2 uv) {
  // 1. Exact 2D SDF dome profile (zero blocky mip artifacts)
  float d = texture(uSdf, uv).r;
  float dome = sqrt(max(0.0, 1.0 - (1.0 - d) * (1.0 - d)));
  float cushion = mix(d, dome, 0.72);

  // 2. Multi-scale luminance relief (clamped to smooth LOD)
  float aMask = smoothstep(0.02, 0.25, texture(uPrep, uv).g);
  float l1 = textureLod(uPrep, uv, min(uSmooth, 3.0)).r;
  float l2 = textureLod(uPrep, uv, min(uSmooth + 1.4, 4.2)).r;
  float relief = (l1 * 0.58 + l2 * 0.42) * aMask;

  // 3. Manual Sculpt Brush layer
  float sculpt = (texture(uSculpt, uv).r - 0.5) * 1.6;

  return cushion * uBevel + relief * uDetail * 0.72 + sculpt;
}

void main() {
  float stepPx = exp2(max(0.5, uSmooth * 0.65));
  vec2 d = uTexel * stepPx;

  // 3x3 Sobel gradient on multi-scale height field
  float hTL = sampleHeight(clamp(vUv + vec2(-d.x, -d.y), 0.0, 1.0));
  float hT  = sampleHeight(clamp(vUv + vec2( 0.0, -d.y), 0.0, 1.0));
  float hTR = sampleHeight(clamp(vUv + vec2( d.x, -d.y), 0.0, 1.0));
  float hL  = sampleHeight(clamp(vUv + vec2(-d.x,  0.0), 0.0, 1.0));
  float hR  = sampleHeight(clamp(vUv + vec2( d.x,  0.0), 0.0, 1.0));
  float hBL = sampleHeight(clamp(vUv + vec2(-d.x,  d.y), 0.0, 1.0));
  float hB  = sampleHeight(clamp(vUv + vec2( 0.0,  d.y), 0.0, 1.0));
  float hBR = sampleHeight(clamp(vUv + vec2( d.x,  d.y), 0.0, 1.0));

  float gx = (hTR + 2.0 * hR + hBR) - (hTL + 2.0 * hL + hBL);
  float gy = (hBL + 2.0 * hB + hBR) - (hTL + 2.0 * hT + hTR);

  // Subtle global cylindrical body curvature (gives left/right macro shadow like 3D/AI)
  vec2 rel = (vUv - (uBbox.xy + uBbox.zw * 0.5)) / max(uBbox.zw * 0.5, vec2(0.05));
  float cylX = clamp(rel.x, -1.0, 1.0) * 0.28 * uBevel;
  float cylY = clamp(-rel.y, -1.0, 1.0) * 0.12 * uBevel;

  vec3 N = normalize(vec3(-gx * uStrength * 1.45 + cylX, gy * uStrength * 1.45 + cylY, 1.0));
  float hCenter = clamp(sampleHeight(vUv) * 0.65, 0.0, 1.0);
  fragColor = vec4(N * 0.5 + 0.5, hCenter);
}
`;

// Pass 2b: True 2D 5x5 (25-tap) Isotropic Edge-Preserving Bilateral Filter + Alpha/Z Protection
const NBLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSrc;
uniform sampler2D uOrig;
uniform vec2 uStep;
out vec4 fragColor;
void main() {
  vec4 c0 = texture(uOrig, vUv);
  vec3 n0 = texture(uSrc, vUv).rgb * 2.0 - 1.0;
  if (c0.a < 0.05) { fragColor = vec4(n0 * 0.5 + 0.5, 1.0); return; }

  vec3 nSum = vec3(0.0);
  float hSum = 0.0;
  float wSum = 0.0;
  for (int dy = -2; dy <= 2; dy++) {
    for (int dx = -2; dx <= 2; dx++) {
      vec2 off = vec2(float(dx), float(dy));
      vec2 uv = clamp(vUv + off * uStep, 0.0, 1.0);
      vec4 sc = texture(uOrig, uv);
      if (sc.a < 0.5) continue; // prevent edge/background bleed inward
      float gSpace = exp(-dot(off, off) * 0.28);
      vec3 dc = sc.rgb - c0.rgb;
      float gColor = exp(-dot(dc, dc) * 14.0);
      vec4 sn = texture(uSrc, uv);
      float w = gSpace * gColor * sc.a;
      nSum += (sn.rgb * 2.0 - 1.0) * w;
      hSum += sn.a * w;
      wSum += w;
    }
  }
  vec3 nOut = (wSum > 0.0001) ? normalize(nSum / wSum) : n0;
  float hOut = (wSum > 0.0001) ? (hSum / wSum) : texture(uSrc, vUv).a;
  // Z-protection: never let smoothing pull front-facing Z downward
  nOut.z = max(nOut.z, n0.z * 0.92);
  nOut = normalize(nOut);
  fragColor = vec4(nOut * 0.5 + 0.5, hOut);
}
`;

// Pass 3: Interactive Preview (Lit or Raw Normal Map)
const PREVIEW_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec2 vSceneUv;
uniform sampler2D uOrig;
uniform sampler2D uNorm;
uniform int uViewNormal;
uniform float uAspect;
uniform vec3 uLightPos;
uniform vec3 uLightCol;
uniform float uLightInt;
uniform float uAmbient;
out vec4 fragColor;

vec3 toLin(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }

void main() {
  vec4 orig = texture(uOrig, vUv);
  if (orig.a < 0.03) discard;
  vec4 nSamp = texture(uNorm, vUv);
  if (uViewNormal == 1) {
    fragColor = vec4(nSamp.rgb, orig.a);
    return;
  }
  if (uViewNormal == 2) {
    fragColor = vec4(vec3(nSamp.a), orig.a);
    return;
  }
  vec3 N = normalize(nSamp.rgb * 2.0 - 1.0);
  vec3 albedo = toLin(orig.rgb);
  vec3 fragPos = vec3(vSceneUv.x * uAspect, 1.0 - vSceneUv.y, 0.52);
  vec3 toL = uLightPos - fragPos;
  float dist = length(toL);
  vec3 L = toL / max(dist, 0.0001);
  float atten = 1.0 / (1.0 + 2.2 * dist * dist);
  float rawDot = dot(N, L);
  float NdotL = clamp((rawDot + 0.22) / 1.22, 0.0, 1.0);
  float toon = smoothstep(0.06, 0.22, NdotL) * 0.62 + smoothstep(0.42, 0.58, NdotL) * 0.38;
  float diff = mix(NdotL, toon, 0.45);
  vec3 col = albedo * (vec3(uAmbient) + uLightCol * (uLightInt * atten * diff));
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  fragColor = vec4(col, orig.a);
}
`;

// ---------------- WebGL2 Setup ----------------
const glCanvas = document.getElementById('gl-canvas');
const overlayCanvas = document.getElementById('overlay-canvas');
const octx = overlayCanvas.getContext('2d');
const gl = glCanvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: false });

function compile(type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function mkProg(vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}

const prepProg = mkProg(FULL_VS, PREP_FS);
const normProg = mkProg(FULL_VS, NORM_FS);
const nblurProg = mkProg(FULL_VS, NBLUR_FS);
const prevProg = mkProg(RECT_VS, PREVIEW_FS);

const vao = gl.createVertexArray();
gl.bindVertexArray(vao);
const buf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, buf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,0, 1,0, 0,1, 0,1, 1,0, 1,1]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

const UPrep = { uOrig: gl.getUniformLocation(prepProg, 'uOrig'), uTexel: gl.getUniformLocation(prepProg, 'uTexel'), uLineart: gl.getUniformLocation(prepProg, 'uLineart') };
const UNorm = {
  uPrep: gl.getUniformLocation(normProg, 'uPrep'), uSdf: gl.getUniformLocation(normProg, 'uSdf'),
  uSculpt: gl.getUniformLocation(normProg, 'uSculpt'), uTexel: gl.getUniformLocation(normProg, 'uTexel'),
  uBbox: gl.getUniformLocation(normProg, 'uBbox'), uBevel: gl.getUniformLocation(normProg, 'uBevel'),
  uDetail: gl.getUniformLocation(normProg, 'uDetail'), uSmooth: gl.getUniformLocation(normProg, 'uSmooth'),
  uStrength: gl.getUniformLocation(normProg, 'uStrength'),
};
const UNBlur = { uSrc: gl.getUniformLocation(nblurProg, 'uSrc'), uOrig: gl.getUniformLocation(nblurProg, 'uOrig'), uStep: gl.getUniformLocation(nblurProg, 'uStep') };
const UPrev = {
  uRect: gl.getUniformLocation(prevProg, 'uRect'), uOrig: gl.getUniformLocation(prevProg, 'uOrig'),
  uNorm: gl.getUniformLocation(prevProg, 'uNorm'), uViewNormal: gl.getUniformLocation(prevProg, 'uViewNormal'),
  uAspect: gl.getUniformLocation(prevProg, 'uAspect'), uLightPos: gl.getUniformLocation(prevProg, 'uLightPos'),
  uLightCol: gl.getUniformLocation(prevProg, 'uLightCol'), uLightInt: gl.getUniformLocation(prevProg, 'uLightInt'),
  uAmbient: gl.getUniformLocation(prevProg, 'uAmbient'),
};

function createTex(img) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}

function createFbo(w, h, mipmap) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmap ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, tex, w, h };
}

let origTex = null, laigterTex = null, aiTex = null, sdfTex = null;
let prepTarget = null, normTarget = null, blurTmpTarget = null;
let spriteInfo = { w: 1024, h: 1024, aspect: 0.7, bbox: [0, 0, 1, 1], meanLum: 0.5, contrast: 0.25 };
let dirty = true, ready = false;
let lastSpriteRect = [0, 0, 1, 1];
let activeTool = 'light', brushSize = 36, brushStr = 0.35;

// Sculpt Brush Canvas + Texture (0.5 = neutral)
const SCULPT_SIZE = 512;
const sculptCanvas = document.createElement('canvas');
sculptCanvas.width = SCULPT_SIZE; sculptCanvas.height = SCULPT_SIZE;
const sculptCtx = sculptCanvas.getContext('2d');
const sculptTex = gl.createTexture();
const sculptUndoStack = [];
function pushSculptUndo() {
  sculptUndoStack.push(sculptCtx.getImageData(0, 0, SCULPT_SIZE, SCULPT_SIZE));
  if (sculptUndoStack.length > 20) sculptUndoStack.shift();
}
function undoSculpt() {
  if (!sculptUndoStack.length) return;
  sculptCtx.putImageData(sculptUndoStack.pop(), 0, 0);
  uploadSculpt();
}
function clearSculpt() {
  sculptUndoStack.length = 0;
  sculptCtx.fillStyle = '#808080';
  sculptCtx.fillRect(0, 0, SCULPT_SIZE, SCULPT_SIZE);
  uploadSculpt();
}
function uploadSculpt() {
  gl.bindTexture(gl.TEXTURE_2D, sculptTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sculptCanvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  dirty = true;
}
clearSculpt();

// Fast O(N) 2D Euclidean Distance Transform (Felzenszwalb-Huttenlocher) for silky SDF
function edt1d(f, n, out, v, z) {
  let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const d = q - v[k];
    out[q] = d * d + f[v[k]];
  }
}

function buildSdfTexture(img) {
  const w = 512, h = 512;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, w, h);
  const src = ctx.getImageData(0, 0, w, h).data;
  const INF = 1e10;
  const grid = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) grid[i] = src[i * 4 + 3] > 32 ? INF : 0;

  const f = new Float32Array(Math.max(w, h));
  const out = new Float32Array(Math.max(w, h));
  const v = new Int32Array(Math.max(w, h));
  const z = new Float32Array(Math.max(w, h) + 1);

  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    edt1d(f, h, out, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = out[y];
  }
  let maxD = 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x];
    edt1d(f, w, out, v, z);
    for (let x = 0; x < w; x++) {
      const d = Math.sqrt(out[x]);
      grid[y * w + x] = d;
      if (d > maxD) maxD = d;
    }
  }
  const normMax = Math.max(12, Math.min(maxD, 72));
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const val = Math.round(Math.min(1, grid[i] / normMax) * 255);
    rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = val;
    rgba[i * 4 + 3] = 255;
  }
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return t;
}

function analyzeImage(img) {
  const sw = 128, sh = 128;
  const c = document.createElement('canvas'); c.width = sw; c.height = sh;
  const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, sw, sh);
  const d = ctx.getImageData(0, 0, sw, sh).data;
  let minX = sw, minY = sh, maxX = 0, maxY = 0, sumL = 0, sumL2 = 0, cnt = 0;
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    const i = (y * sw + x) * 4;
    if (d[i + 3] > 20) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      const l = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
      sumL += l; sumL2 += l * l; cnt++;
    }
  }
  const meanLum = cnt ? sumL / cnt : 0.5;
  const stdL = cnt ? Math.sqrt(Math.max(0, sumL2 / cnt - meanLum * meanLum)) : 0.2;
  const bbox = maxX > minX ? [minX / sw, minY / sh, (maxX - minX) / sw, (maxY - minY) / sh] : [0, 0, 1, 1];
  return { w: img.naturalWidth, h: img.naturalHeight, aspect: img.naturalWidth / img.naturalHeight, bbox, meanLum, contrast: stdL };
}

function autoTuneParams() {
  // Darker sprites (like sprite2 black jacket) need stronger bevel + slightly higher detail;
  // Brighter anime sprites (like Takashima) shine with balanced bevel + strong lineart suppression.
  const darkFactor = Math.max(0, Math.min(1, (0.55 - spriteInfo.meanLum) * 2.2));
  const lowContrast = Math.max(0, Math.min(1, (0.26 - spriteInfo.contrast) * 3.0));
  state.gen.bevel = +(0.82 + darkFactor * 0.28).toFixed(2);
  state.gen.detail = +(0.64 + lowContrast * 0.25 - darkFactor * 0.08).toFixed(2);
  state.gen.lineart = +(0.86 - darkFactor * 0.10).toFixed(2);
  state.gen.smooth = +(2.1 + darkFactor * 0.3).toFixed(1);
  state.gen.nblur = 2.6;
  state.gen.strength = +(1.40 + darkFactor * 0.25).toFixed(2);
  dirty = true;
  syncUI();
  saveState();
}

function loadImg(url) {
  return new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => rej(); im.src = url; });
}

async function loadSprite(origUrl, laigterUrl = null, aiUrl = null) {
  document.getElementById('loading-screen').classList.remove('hidden');
  const [orig, lg, ai] = await Promise.all([
    loadImg(origUrl),
    laigterUrl ? loadImg(laigterUrl).catch(() => null) : Promise.resolve(null),
    aiUrl ? loadImg(aiUrl).catch(() => null) : Promise.resolve(null),
  ]);
  if (origTex) gl.deleteTexture(origTex);
  if (laigterTex) gl.deleteTexture(laigterTex);
  if (aiTex) gl.deleteTexture(aiTex);
  if (sdfTex) gl.deleteTexture(sdfTex);
  origTex = createTex(orig);
  sdfTex = buildSdfTexture(orig);
  laigterTex = lg ? createTex(lg) : null;
  aiTex = ai ? createTex(ai) : null;
  spriteInfo = analyzeImage(orig);
  clearSculpt();

  const gw = Math.min(1024, spriteInfo.w), gh = Math.min(1024, Math.round(gw / spriteInfo.aspect));
  if (prepTarget) { gl.deleteFramebuffer(prepTarget.fbo); gl.deleteTexture(prepTarget.tex); }
  if (normTarget) { gl.deleteFramebuffer(normTarget.fbo); gl.deleteTexture(normTarget.tex); }
  if (blurTmpTarget) { gl.deleteFramebuffer(blurTmpTarget.fbo); gl.deleteTexture(blurTmpTarget.tex); }
  prepTarget = createFbo(gw, gh, true);
  normTarget = createFbo(gw, gh, false);
  blurTmpTarget = createFbo(gw, gh, false);

  dirty = true;
  ready = true;
  document.getElementById('loading-screen').classList.add('hidden');
}

function generateNormalToTarget(pTgt, nTgt, tmpTgt) {
  gl.disable(gl.BLEND);
  gl.bindVertexArray(vao);

  // Pass 1: Lineart-suppressed luminance + alpha
  gl.bindFramebuffer(gl.FRAMEBUFFER, pTgt.fbo);
  gl.viewport(0, 0, pTgt.w, pTgt.h);
  gl.useProgram(prepProg);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, origTex);
  gl.uniform1i(UPrep.uOrig, 0);
  gl.uniform2f(UPrep.uTexel, 1 / pTgt.w, 1 / pTgt.h);
  gl.uniform1f(UPrep.uLineart, state.gen.lineart);
  gl.drawArrays(gl.TRIANGLES, 0, 6);

  gl.bindTexture(gl.TEXTURE_2D, pTgt.tex);
  gl.generateMipmap(gl.TEXTURE_2D);

  // Pass 2: True 2D SDF + Multi-scale Normal Map
  gl.bindFramebuffer(gl.FRAMEBUFFER, nTgt.fbo);
  gl.viewport(0, 0, nTgt.w, nTgt.h);
  gl.useProgram(normProg);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pTgt.tex);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, sdfTex);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, sculptTex);
  gl.uniform1i(UNorm.uPrep, 0);
  gl.uniform1i(UNorm.uSdf, 1);
  gl.uniform1i(UNorm.uSculpt, 2);
  gl.uniform2f(UNorm.uTexel, 1 / nTgt.w, 1 / nTgt.h);
  gl.uniform4f(UNorm.uBbox, spriteInfo.bbox[0], spriteInfo.bbox[1], spriteInfo.bbox[2], spriteInfo.bbox[3]);
  gl.uniform1f(UNorm.uBevel, state.gen.bevel);
  gl.uniform1f(UNorm.uDetail, state.gen.detail);
  gl.uniform1f(UNorm.uSmooth, state.gen.smooth);
  gl.uniform1f(UNorm.uStrength, state.gen.strength);
  gl.drawArrays(gl.TRIANGLES, 0, 6);

  // Pass 2b: Multi-iteration True 2D 5x5 Isotropic Bilateral Filter (zero striping, preserves edges & Z)
  const nb = state.gen.nblur ?? 2.5;
  if (nb > 0.05 && tmpTgt) {
    const resScale = nTgt.w / 1024;
    const iters = Math.max(1, Math.min(4, Math.ceil(nb * 0.65)));
    gl.useProgram(nblurProg);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, origTex);
    gl.uniform1i(UNBlur.uSrc, 0);
    gl.uniform1i(UNBlur.uOrig, 1);
    gl.activeTexture(gl.TEXTURE0);
    for (let it = 0; it < iters; it++) {
      const stepPx = resScale * (0.9 + (nb / iters) * 0.55 * (1.0 + it * 0.25));
      gl.bindFramebuffer(gl.FRAMEBUFFER, tmpTgt.fbo);
      gl.bindTexture(gl.TEXTURE_2D, nTgt.tex);
      gl.uniform2f(UNBlur.uStep, stepPx / nTgt.w, stepPx / nTgt.h);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      gl.bindFramebuffer(gl.FRAMEBUFFER, nTgt.fbo);
      gl.bindTexture(gl.TEXTURE_2D, tmpTgt.tex);
      gl.uniform2f(UNBlur.uStep, (stepPx * 0.75) / nTgt.w, (stepPx * 0.75) / nTgt.h);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

// ---------------- Render Loop ----------------
let dpr = 1, cw = 1, ch = 1;
function resize() {
  const wrap = document.getElementById('viewport-wrap');
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  cw = wrap.clientWidth; ch = wrap.clientHeight;
  glCanvas.width = Math.floor(cw * dpr); glCanvas.height = Math.floor(ch * dpr);
  overlayCanvas.width = Math.floor(cw * dpr); overlayCanvas.height = Math.floor(ch * dpr);
  octx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function hexToLin(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [Math.pow(((n >> 16) & 255) / 255, 2.2), Math.pow(((n >> 8) & 255) / 255, 2.2), Math.pow((n & 255) / 255, 2.2)];
}

function render() {
  if (ready) {
    if (dirty) { generateNormalToTarget(prepTarget, normTarget, blurTmpTarget); dirty = false; }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    gl.clearColor(0.08, 0.095, 0.125, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const viewAspect = cw / Math.max(1, ch);
    const sh = 0.88, sw = (sh * spriteInfo.aspect) / viewAspect;
    const sx = 0.5 - sw * 0.5, sy = 0.5 - sh * 0.5;
    lastSpriteRect = [sx, sy, sw, sh];

    const activeNorm = state.compareSrc === 'laigter' && laigterTex ? laigterTex
                     : state.compareSrc === 'ai' && aiTex ? aiTex : normTarget.tex;

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(vao);
    gl.useProgram(prevProg);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, origTex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, activeNorm);
    gl.uniform1i(UPrev.uOrig, 0); gl.uniform1i(UPrev.uNorm, 1);
    gl.uniform4f(UPrev.uRect, sx, sy, sw, sh);
    gl.uniform1i(UPrev.uViewNormal, state.viewMode === 'normal' ? 1 : (state.viewMode === 'depth' ? 2 : 0));
    gl.uniform1f(UPrev.uAspect, viewAspect);
    gl.uniform3f(UPrev.uLightPos, state.light.x * viewAspect, 1.0 - state.light.y, state.light.z);
    const lc = hexToLin(state.light.color);
    gl.uniform3f(UPrev.uLightCol, lc[0], lc[1], lc[2]);
    gl.uniform1f(UPrev.uLightInt, state.light.intensity);
    gl.uniform1f(UPrev.uAmbient, state.light.ambient);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    octx.clearRect(0, 0, cw, ch);
    if (state.viewMode === 'lit') {
      const lx = state.light.x * cw, ly = state.light.y * ch;
      octx.beginPath(); octx.arc(lx, ly, 9, 0, Math.PI * 2);
      octx.fillStyle = state.light.color; octx.fill();
      octx.lineWidth = 2; octx.strokeStyle = '#fff'; octx.stroke();
      octx.font = '600 11px sans-serif'; octx.fillStyle = '#fff'; octx.textAlign = 'center';
      octx.fillText(`Z:${state.light.z.toFixed(2)}`, lx, ly - 14);
    }
  }
  requestAnimationFrame(render);
}

// ---------------- Export Full-Res normal.png / depth.png ----------------
function renderExportCanvas(mode = 'normal', maxDim = 0) {
  let fw = spriteInfo.w, fh = spriteInfo.h;
  if (maxDim > 0 && Math.max(fw, fh) > maxDim) {
    const s = maxDim / Math.max(fw, fh);
    fw = Math.round(fw * s); fh = Math.round(fh * s);
  }
  const pFull = createFbo(fw, fh, true);
  const nFull = createFbo(fw, fh, false);
  const tFull = createFbo(fw, fh, false);
  generateNormalToTarget(pFull, nFull, tFull);

  const px = new Uint8Array(fw * fh * 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, nFull.fbo);
  gl.readPixels(0, 0, fw, fh, gl.RGBA, gl.UNSIGNED_BYTE, px);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(pFull.fbo); gl.deleteTexture(pFull.tex);
  gl.deleteFramebuffer(nFull.fbo); gl.deleteTexture(nFull.tex);
  gl.deleteFramebuffer(tFull.fbo); gl.deleteTexture(tFull.tex);

  const out = document.createElement('canvas'); out.width = fw; out.height = fh;
  const ctx = out.getContext('2d');
  const imgData = ctx.createImageData(fw, fh);
  for (let y = 0; y < fh; y++) {
    const srcOff = y * fw * 4;
    const dstOff = y * fw * 4;
    if (mode === 'depth') {
      for (let x = 0; x < fw; x++) {
        const d = px[srcOff + x * 4 + 3];
        imgData.data[dstOff + x * 4] = d;
        imgData.data[dstOff + x * 4 + 1] = d;
        imgData.data[dstOff + x * 4 + 2] = d;
        imgData.data[dstOff + x * 4 + 3] = 255;
      }
    } else {
      for (let x = 0; x < fw; x++) {
        imgData.data[dstOff + x * 4]     = px[srcOff + x * 4];
        imgData.data[dstOff + x * 4 + 1] = px[srcOff + x * 4 + 1];
        imgData.data[dstOff + x * 4 + 2] = px[srcOff + x * 4 + 2];
        imgData.data[dstOff + x * 4 + 3] = 255;
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

function downloadMapPng(mode = 'normal', customName = null) {
  if (!ready) return;
  const out = renderExportCanvas(mode);
  out.toBlob((b) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(b);
    a.download = customName || `${mode}_${state.spriteKey}_${Date.now()}.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, 'image/png');
}

function sendToVnStudio() {
  if (!ready) return;
  const out = renderExportCanvas('normal', 1024);
  try {
    localStorage.setItem(`vn_lab_normal_${state.spriteKey}`, out.toDataURL('image/png'));
    window.location.href = 'vn.html';
  } catch (err) {
    alert('Слишком большой файл для localStorage — используй Скачать Normal.');
  }
}

// ---------------- Interaction & UI ----------------
let draggingLight = false, painting = false;
overlayCanvas.addEventListener('mousedown', (e) => {
  if (e.button === 2) { draggingLight = true; moveLight(e); return; }
  if (e.button !== 0) return;
  if (activeTool === 'light') { draggingLight = true; moveLight(e); }
  else { pushSculptUndo(); painting = true; paintSculpt(e); }
});
window.addEventListener('mousemove', (e) => {
  if (draggingLight) moveLight(e);
  else if (painting) paintSculpt(e);
});
window.addEventListener('mouseup', () => { draggingLight = false; painting = false; });
overlayCanvas.addEventListener('contextmenu', (e) => e.preventDefault());

function paintSculpt(e) {
  const r = overlayCanvas.getBoundingClientRect();
  const nx = (e.clientX - r.left) / r.width, ny = (e.clientY - r.top) / r.height;
  const [sx, sy, sw, sh] = lastSpriteRect;
  const u = (nx - sx) / sw, v = (ny - sy) / sh;
  if (u < 0 || u > 1 || v < 0 || v > 1) return;
  const px = u * SCULPT_SIZE, py = v * SCULPT_SIZE;
  const rad = brushSize;
  const grad = sculptCtx.createRadialGradient(px, py, 0, px, py, rad);
  if (activeTool === 'erase') {
    grad.addColorStop(0, `rgba(128,128,128,${brushStr * 0.6})`);
    grad.addColorStop(1, 'rgba(128,128,128,0)');
  } else {
    const col = activeTool === 'raise' ? 255 : 0;
    grad.addColorStop(0, `rgba(${col},${col},${col},${brushStr * 0.25})`);
    grad.addColorStop(1, `rgba(${col},${col},${col},0)`);
  }
  sculptCtx.fillStyle = grad;
  sculptCtx.beginPath(); sculptCtx.arc(px, py, rad, 0, Math.PI * 2); sculptCtx.fill();
  uploadSculpt();
}
function moveLight(e) {
  const r = overlayCanvas.getBoundingClientRect();
  state.light.x = Math.max(0.02, Math.min(0.98, (e.clientX - r.left) / r.width));
  state.light.y = Math.max(0.02, Math.min(0.98, (e.clientY - r.top) / r.height));
}
overlayCanvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  state.light.z = Math.max(0.15, Math.min(1.2, state.light.z - Math.sign(e.deltaY) * 0.04));
  syncUI();
}, { passive: false });

const dropOverlay = document.getElementById('drop-overlay');
let dragCnt = 0;
window.addEventListener('dragenter', (e) => { e.preventDefault(); dragCnt++; dropOverlay.classList.remove('hidden'); });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('dragleave', () => { dragCnt--; if (dragCnt <= 0) { dragCnt = 0; dropOverlay.classList.add('hidden'); } });
window.addEventListener('drop', async (e) => {
  e.preventDefault(); dragCnt = 0; dropOverlay.classList.add('hidden');
  const files = Array.from(e.dataTransfer.files).filter((x) => x.type.startsWith('image/'));
  if (!files.length) return;
  if (files.length === 1) {
    const url = URL.createObjectURL(files[0]);
    state.spriteKey = files[0].name.replace(/\.[^.]+$/, '');
    state.compareSrc = 'gen';
    loadSprite(url).then(() => { URL.revokeObjectURL(url); autoTuneParams(); });
  } else {
    // Batch mode: process all dropped PNGs and download *_normal.png
    for (const f of files) {
      const url = URL.createObjectURL(f);
      const base = f.name.replace(/\.[^.]+$/, '');
      state.spriteKey = base;
      await loadSprite(url);
      URL.revokeObjectURL(url);
      autoTuneParams();
      downloadMapPng('normal', `${base}_normal.png`);
      await new Promise((r) => setTimeout(r, 250));
    }
  }
});

const $ = (id) => document.getElementById(id);
function bind(id, valId, get, set, isGen = true, fmt = (v) => v.toFixed(2)) {
  $(id).addEventListener('input', (e) => {
    const v = parseFloat(e.target.value); set(v); $(valId).textContent = fmt(v);
    if (isGen) dirty = true;
    saveState();
  });
}
bind('p-bevel', 'val-bevel', () => state.gen.bevel, (v) => (state.gen.bevel = v));
bind('p-detail', 'val-detail', () => state.gen.detail, (v) => (state.gen.detail = v));
bind('p-lineart', 'val-lineart', () => state.gen.lineart, (v) => (state.gen.lineart = v));
bind('p-smooth', 'val-smooth', () => state.gen.smooth, (v) => (state.gen.smooth = v), true, (v) => v.toFixed(1));
bind('p-nblur', 'val-nblur', () => state.gen.nblur ?? 2.5, (v) => (state.gen.nblur = v), true, (v) => v.toFixed(1));
bind('p-strength', 'val-strength', () => state.gen.strength, (v) => (state.gen.strength = v));
bind('l-int', 'val-l-int', () => state.light.intensity, (v) => (state.light.intensity = v), false);
bind('l-z', 'val-l-z', () => state.light.z, (v) => (state.light.z = v), false);
bind('l-amb', 'val-amb', () => state.light.ambient, (v) => (state.light.ambient = v), false);

$('l-color').addEventListener('input', (e) => { state.light.color = e.target.value; saveState(); });
$('compare-src').addEventListener('change', (e) => { state.compareSrc = e.target.value; });
$('btn-auto').addEventListener('click', autoTuneParams);
$('btn-sculpt-undo').addEventListener('click', undoSculpt);
$('btn-sculpt-clear').addEventListener('click', clearSculpt);
$('b-size').addEventListener('input', (e) => { brushSize = +e.target.value; $('val-bsize').textContent = brushSize; });
$('b-str').addEventListener('input', (e) => { brushStr = +e.target.value; $('val-bstr').textContent = brushStr.toFixed(2); });
document.querySelectorAll('[data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-tool]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeTool = btn.dataset.tool;
  });
});
$('btn-send-vn').addEventListener('click', sendToVnStudio);
$('btn-download').addEventListener('click', () => downloadMapPng('normal'));
$('btn-download-depth').addEventListener('click', () => downloadMapPng('depth'));
$('btn-view-mode').addEventListener('click', (e) => {
  state.viewMode = state.viewMode === 'lit' ? 'normal' : (state.viewMode === 'normal' ? 'depth' : 'lit');
  e.target.textContent = state.viewMode === 'lit' ? '💡 Живой свет' : (state.viewMode === 'normal' ? '🗺 Карта Normal' : '🌫 Карта Depth');
});
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undoSculpt(); }
});

$('btn-export-json').addEventListener('click', () => {
  const b = new Blob([JSON.stringify(state.gen, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `normal_preset_${state.spriteKey}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
});
$('btn-import-json').addEventListener('click', () => $('file-import-json').click());
$('file-import-json').addEventListener('change', (e) => {
  const f = e.target.files[0]; if (!f) return; e.target.value = '';
  f.text().then((txt) => { state.gen = Object.assign(state.gen, JSON.parse(txt)); dirty = true; syncUI(); saveState(); });
});

document.querySelectorAll('#bg-bar .chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#bg-bar .chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.spriteKey = btn.dataset.sp;
    const p = PRESET_SPRITES[state.spriteKey];
    loadSprite(p.orig, p.laigter, p.ai).then(() => autoTuneParams());
  });
});

function syncUI() {
  $('p-bevel').value = state.gen.bevel; $('val-bevel').textContent = state.gen.bevel.toFixed(2);
  $('p-detail').value = state.gen.detail; $('val-detail').textContent = state.gen.detail.toFixed(2);
  $('p-lineart').value = state.gen.lineart; $('val-lineart').textContent = state.gen.lineart.toFixed(2);
  $('p-smooth').value = state.gen.smooth; $('val-smooth').textContent = state.gen.smooth.toFixed(1);
  $('p-nblur').value = state.gen.nblur ?? 2.5; $('val-nblur').textContent = (state.gen.nblur ?? 2.5).toFixed(1);
  $('p-strength').value = state.gen.strength; $('val-strength').textContent = state.gen.strength.toFixed(2);
  $('l-color').value = state.light.color;
  $('l-int').value = state.light.intensity; $('val-l-int').textContent = state.light.intensity.toFixed(2);
  $('l-z').value = state.light.z; $('val-l-z').textContent = state.light.z.toFixed(2);
  $('l-amb').value = state.light.ambient; $('val-amb').textContent = state.light.ambient.toFixed(2);
  $('compare-src').value = state.compareSrc;
}

// Boot
syncUI();
const def = PRESET_SPRITES.sprite;
loadSprite(def.orig, def.laigter, def.ai).then(() => autoTuneParams());
requestAnimationFrame(render);
