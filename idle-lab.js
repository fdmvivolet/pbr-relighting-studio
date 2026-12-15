// VN Idle Lab — 2.5D Single-PNG Idle Animation (RGB Zone Mask + Depth Head Turn)

const STORAGE_KEY = 'vn_idle_lab_v1';
const PRESETS = {
  sprite:  { orig: 'sprite/original.png',  depth: 'sprite/depth.png',  norm: 'sprite/normal.png' },
  sprite2: { orig: 'sprite2/original.png', depth: 'sprite2/depth.png', norm: 'sprite2/normal.png' },
};

let state = {
  spriteKey: 'sprite',
  breath: 0.55,
  speed: 1.00,
  hair: 0.65,
  head: 0.45,
  stab: 0.65,
  sigh: 0.55,
  saccades: 0.60,
  depthTurn: 0.55,
  spring: 0.80,
  litMode: true,
  followMouse: true,
  autoSway: true,
};

try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) state = Object.assign(state, JSON.parse(saved));
} catch (_) {}
function saveState() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {} }

// ---------------- Shaders ----------------
const VS = `#version 300 es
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

const FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec2 vSceneUv;
uniform sampler2D uOrig;
uniform sampler2D uDepth;
uniform sampler2D uNorm;
uniform sampler2D uMask; // R=chest(breath), G=hair/cloth(sway), B=head(nod/tilt)
uniform sampler2D uFlow; // RG=brush stroke direction (-1..1), B=flow strength
uniform float uTime;
uniform float uBreath;
uniform float uBreathVal; // bio-rhythm chest breath (with occasional deep sighs)
uniform float uHeadLag;   // delayed bio-rhythm for head
uniform float uHairLag;   // delayed bio-rhythm for hair
uniform float uHair;
uniform float uHead;
uniform float uStab;
uniform float uDepthTurn;
uniform vec2 uLook;       // -1..1 smooth look direction
uniform vec2 uHairSpring; // spring physics lag from head/mouse motion
uniform vec4 uBbox;       // u0, v0, uw, vh
uniform int uShowMask;
uniform int uLitMode;
uniform float uAspect;
uniform vec3 uLightPos;
out vec4 fragColor;

vec3 toLin(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }

// Natural asymmetric human breathing (quicker inhale, longer soft exhale)
float breathCurve(float phase) {
  float s = sin(phase) * 0.5 + 0.5;
  return pow(s, 1.55) * 2.0 - 1.0;
}

// 9-tap circular smooth sampler for silky, kink-free UV displacement
vec3 sampleSmoothMask(vec2 uv) {
  vec2 r = vec2(0.014, 0.011);
  vec3 s = texture(uMask, uv).rgb * 0.28;
  s += texture(uMask, clamp(uv + vec2( r.x,  0.0), 0.0, 1.0)).rgb * 0.10;
  s += texture(uMask, clamp(uv + vec2(-r.x,  0.0), 0.0, 1.0)).rgb * 0.10;
  s += texture(uMask, clamp(uv + vec2( 0.0,  r.y), 0.0, 1.0)).rgb * 0.10;
  s += texture(uMask, clamp(uv + vec2( 0.0, -r.y), 0.0, 1.0)).rgb * 0.10;
  s += texture(uMask, clamp(uv + vec2( r.x,  r.y) * 0.72, 0.0, 1.0)).rgb * 0.08;
  s += texture(uMask, clamp(uv + vec2(-r.x,  r.y) * 0.72, 0.0, 1.0)).rgb * 0.08;
  s += texture(uMask, clamp(uv + vec2( r.x, -r.y) * 0.72, 0.0, 1.0)).rgb * 0.08;
  s += texture(uMask, clamp(uv + vec2(-r.x, -r.y) * 0.72, 0.0, 1.0)).rgb * 0.08;
  return s;
}

float sampleSmoothDepth(vec2 uv) {
  vec2 r = vec2(0.008, 0.006);
  float d = texture(uDepth, uv).r * 0.36;
  d += texture(uDepth, clamp(uv + vec2( r.x,  r.y), 0.0, 1.0)).r * 0.16;
  d += texture(uDepth, clamp(uv + vec2(-r.x,  r.y), 0.0, 1.0)).r * 0.16;
  d += texture(uDepth, clamp(uv + vec2( r.x, -r.y), 0.0, 1.0)).r * 0.16;
  d += texture(uDepth, clamp(uv + vec2(-r.x, -r.y), 0.0, 1.0)).r * 0.16;
  return d;
}

void main() {
  vec2 uv = vUv;

  // 0. Grounded Weight Shift (Parent: pendulum sway anchored at bottom of sprite)
  float footAnchor = clamp((uBbox.y + uBbox.w - uv.y) / max(uBbox.w, 0.1), 0.0, 1.0);
  float bodySway = sin(uTime * 0.78) * 0.0024 * uBreath;
  uv.x += bodySway * footAnchor * footAnchor;

  vec3 m = sampleSmoothMask(uv);
  float chestM = m.r;
  float hairM  = m.g;
  float headM  = m.b;

  // 1. Hierarchical Parent->Child Chain (Chest -> Head with lag -> Hair with lag + Flow Map)
  float bChest = uBreathVal;
  float bHead  = uHeadLag;
  float bHair  = uHairLag;

  // Chest expands & lifts; head inherits chest lift seamlessly so neck never tears
  vec2 chestCenter = vec2(uBbox.x + uBbox.z * 0.5, uBbox.y + uBbox.w * 0.36);
  vec2 fromChest = uv - chestCenter;
  uv -= fromChest * (bChest * 0.0072 * uBreath * chestM);
  float chestLift = bChest * 0.0030 * uBreath;
  uv.y += chestLift * max(chestM, headM * 0.75) + bHead * 0.0018 * uBreath * headM;

  // 2. Hair & cloth wave along Flow Map direction (if painted) + 2D spring inertia
  vec3 flowSamp = texture(uFlow, clamp(uv, 0.0, 1.0)).rgb;
  vec2 flowDir = flowSamp.rg * 2.0 - 1.0;
  float flowStr = flowSamp.b;
  if (flowStr > 0.02 && length(flowDir) > 0.05) {
    vec2 fd = normalize(flowDir);
    vec2 perp = vec2(-fd.y, fd.x);
    float proj = dot(uv, fd);
    float fWave = (sin(uTime * 1.8 - proj * 16.0) * 0.0042 + bHair * 0.0020) * uHair;
    uv += (perp * fWave + fd * (fWave * 0.35) + uHairSpring * 0.018) * flowStr;
  }
  float swayX = (sin(uTime * 1.45 + uv.y * 8.5) * 0.0036 + bHair * 0.0020) * uHair + uHairSpring.x * 0.020;
  float swayY = (cos(uTime * 1.20 + uv.x * 6.5) * 0.0015) * uHair + uHairSpring.y * 0.011;
  uv.x += swayX * hairM * (1.0 - flowStr * 0.5);
  uv.y += swayY * hairM * (1.0 - flowStr * 0.5);

  // 3. Head micro-tilt + Vestibular Stabilization (compensates body sway like a real human!)
  vec2 neckPivot = vec2(uBbox.x + uBbox.z * 0.5, uBbox.y + uBbox.w * 0.25);
  float stabComp = -bodySway * 3.8 * uStab;
  float headAng = (bHead * 0.009 + uLook.x * 0.013 + stabComp) * uHead * headM;
  if (abs(headAng) > 0.00001) {
    vec2 p = uv - neckPivot;
    float ca = cos(headAng), sa = sin(headAng);
    uv = neckPivot + vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca);
  }

  // 4. 6-step Parallax Occlusion Marching (DepthFlow-style clean 2.5D turn)
  if (uDepthTurn > 0.005) {
    vec2 maxShift = uLook * (0.020 * uDepthTurn);
    vec2 curUv = uv;
    float layerD = 1.0;
    const float stepD = 1.0 / 6.0;
    for (int i = 0; i < 6; i++) {
      float mapD = sampleSmoothDepth(clamp(curUv, 0.0, 1.0));
      if (mapD >= layerD) break;
      curUv -= maxShift * stepD;
      layerD -= stepD;
    }
    // Recenter around neutral depth 0.5 so sprite stays centered
    uv = curUv + maxShift * 0.48;
  }

  vec2 fuv = clamp(uv, 0.0, 1.0);
  vec4 col = texture(uOrig, fuv);
  if (col.a < 0.02) discard;

  // 5. Dynamic Normal-Map Relighting: rotate N with breathing, head tilt & 2.5D gaze!
  if (uLitMode == 1) {
    vec3 N = textureLod(uNorm, fuv, 2.2).rgb * 2.0 - 1.0;
    // Rotate normal with 2.5D gaze turn (makes highlights glide across cheeks & hair!)
    float yaw = uLook.x * 0.28 * uDepthTurn;
    float pitch = -uLook.y * 0.20 * uDepthTurn + bChest * 0.10 * uBreath * chestM;
    float cy = cos(yaw), sy = sin(yaw);
    N = vec3(N.x * cy + N.z * sy, N.y, -N.x * sy + N.z * cy);
    float cp = cos(pitch), sp = sin(pitch);
    N = vec3(N.x, N.y * cp - N.z * sp, N.y * sp + N.z * cp);
    if (abs(headAng) > 0.0001) {
      float ca = cos(-headAng), sa = sin(-headAng);
      N.xy = vec2(N.x * ca - N.y * sa, N.x * sa + N.y * ca);
    }
    N = normalize(N);

    vec3 albedo = toLin(col.rgb);
    vec3 fragPos = vec3(vSceneUv.x * uAspect, 1.0 - vSceneUv.y, 0.52);
    vec3 toL = uLightPos - fragPos;
    float dist = length(toL);
    vec3 L = toL / max(dist, 0.0001);
    float atten = 1.0 / (1.0 + 1.8 * dist * dist);
    float NdotL = clamp((dot(N, L) + 0.28) / 1.28, 0.0, 1.0);
    float toon = smoothstep(0.08, 0.24, NdotL) * 0.60 + smoothstep(0.42, 0.58, NdotL) * 0.40;
    float diff = mix(NdotL, toon, 0.45);
    vec3 lit = albedo * (vec3(0.42, 0.45, 0.52) + vec3(1.0, 0.68, 0.36) * (2.2 * atten * diff));
    col.rgb = pow(clamp(lit, 0.0, 1.0), vec3(1.0 / 2.2));
  }

  if (uShowMask == 1) {
    vec3 mVis = texture(uMask, fuv).rgb;
    float mAmt = clamp(max(mVis.r, max(mVis.g, mVis.b)), 0.0, 1.0);
    col.rgb = mix(col.rgb, mVis, mAmt * 0.55);
  }
  fragColor = col;
}
`;

// ---------------- WebGL2 Setup ----------------
const glCanvas = document.getElementById('gl-canvas');
const overlayCanvas = document.getElementById('overlay-canvas');
const octx = overlayCanvas.getContext('2d');
const gl = glCanvas.getContext('webgl2', { alpha: false, antialias: false });

function compile(t, s) {
  const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
  return sh;
}
const prog = gl.createProgram();
gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
gl.linkProgram(prog);

const vao = gl.createVertexArray();
gl.bindVertexArray(vao);
const buf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, buf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,0, 1,0, 0,1, 0,1, 1,0, 1,1]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

const U = {};
['uRect', 'uOrig', 'uDepth', 'uNorm', 'uMask', 'uFlow', 'uTime', 'uBreath', 'uBreathVal', 'uHeadLag', 'uHairLag', 'uHair', 'uHead', 'uStab', 'uDepthTurn', 'uLook', 'uHairSpring', 'uBbox', 'uShowMask', 'uLitMode', 'uAspect', 'uLightPos']
  .forEach((n) => (U[n] = gl.getUniformLocation(prog, n)));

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

// Auto 2D Depth fallback for any dropped PNG without a depth.png
function buildAutoDepthTex(img) {
  const w = 256, h = 256;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.filter = 'blur(18px)';
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    d[i] = d[i + 1] = d[i + 2] = a;
    d[i + 3] = 255;
  }
  ctx.putImageData(new ImageData(d, w, h), 0, 0);
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return t;
}

// ---------------- Mask Canvas (R=Chest, G=Hair, B=Head) ----------------
const MASK_SIZE = 512;
const maskCanvas = document.createElement('canvas');
maskCanvas.width = MASK_SIZE; maskCanvas.height = MASK_SIZE;
const mctx = maskCanvas.getContext('2d');
const maskTex = gl.createTexture();

// Flow Map Canvas (R=dirX, G=dirY, B=strength; neutral = 128,128,0)
const flowCanvas = document.createElement('canvas');
flowCanvas.width = MASK_SIZE; flowCanvas.height = MASK_SIZE;
const fctx = flowCanvas.getContext('2d');
const flowTex = gl.createTexture();
function uploadFlow() {
  gl.bindTexture(gl.TEXTURE_2D, flowTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, flowCanvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
}
function clearFlow() {
  fctx.fillStyle = 'rgb(128,128,0)';
  fctx.fillRect(0, 0, MASK_SIZE, MASK_SIZE);
  uploadFlow();
}
clearFlow();
const undoStack = [];

function uploadMask() {
  gl.bindTexture(gl.TEXTURE_2D, maskTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, maskCanvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
}
function pushUndo() {
  undoStack.push(mctx.getImageData(0, 0, MASK_SIZE, MASK_SIZE));
  if (undoStack.length > 20) undoStack.shift();
}
function undoMask() {
  if (!undoStack.length) return;
  mctx.putImageData(undoStack.pop(), 0, 0);
  uploadMask();
}
function clearMask() {
  pushUndo();
  mctx.fillStyle = '#000';
  mctx.fillRect(0, 0, MASK_SIZE, MASK_SIZE);
  uploadMask();
  clearFlow();
}

// Smart Auto-Mask from sprite silhouette bbox:
// Top 0..26% = Head (B), Upper-Mid 22..52% = Chest (R), Sides & Bottom = Hair/Cloth (G)
function buildAutoMask() {
  pushUndo();
  mctx.fillStyle = '#000';
  mctx.fillRect(0, 0, MASK_SIZE, MASK_SIZE);
  const [bx, by, bw, bh] = spriteInfo.bbox;
  const cx = (bx + bw * 0.5) * MASK_SIZE;

  const paintBlob = (x, y, rx, ry, col) => {
    mctx.save();
    mctx.globalCompositeOperation = 'lighter';
    mctx.translate(x, y); mctx.scale(1, ry / Math.max(1, rx));
    const g = mctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    mctx.fillStyle = g;
    mctx.beginPath(); mctx.arc(0, 0, rx, 0, Math.PI * 2); mctx.fill();
    mctx.restore();
  };

  // Blue: Head
  paintBlob(cx, (by + bh * 0.14) * MASK_SIZE, bw * 0.34 * MASK_SIZE, bh * 0.15 * MASK_SIZE, 'rgba(0,0,255,0.95)');
  // Red: Chest / Shoulders
  paintBlob(cx, (by + bh * 0.37) * MASK_SIZE, bw * 0.38 * MASK_SIZE, bh * 0.19 * MASK_SIZE, 'rgba(255,0,0,0.95)');
  // Green: Left/Right Hair & Lower Dress/Coat
  paintBlob((bx + bw * 0.18) * MASK_SIZE, (by + bh * 0.45) * MASK_SIZE, bw * 0.28 * MASK_SIZE, bh * 0.35 * MASK_SIZE, 'rgba(0,255,0,0.85)');
  paintBlob((bx + bw * 0.82) * MASK_SIZE, (by + bh * 0.45) * MASK_SIZE, bw * 0.28 * MASK_SIZE, bh * 0.35 * MASK_SIZE, 'rgba(0,255,0,0.85)');
  paintBlob(cx, (by + bh * 0.78) * MASK_SIZE, bw * 0.48 * MASK_SIZE, bh * 0.26 * MASK_SIZE, 'rgba(0,255,0,0.90)');
  uploadMask();
}

// ---------------- Sprite Loading ----------------
let origTex = null, depthTex = null, normTex = null, ready = false;
let spriteInfo = { aspect: 0.7, bbox: [0.1, 0.05, 0.8, 0.9] };
let lastRect = [0, 0, 1, 1];
const flatNormTex = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, flatNormTex);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 255, 255]));

function computeBbox(img) {
  const sw = 128, sh = 128;
  const c = document.createElement('canvas'); c.width = sw; c.height = sh;
  const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, sw, sh);
  const d = ctx.getImageData(0, 0, sw, sh).data;
  let minX = sw, minY = sh, maxX = 0, maxY = 0;
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    if (d[(y * sw + x) * 4 + 3] > 20) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  return maxX > minX ? [minX / sw, minY / sh, (maxX - minX) / sw, (maxY - minY) / sh] : [0, 0, 1, 1];
}

function loadImg(url) {
  return new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => rej(); im.src = url; });
}

async function loadSprite(origUrl, depthUrl = null, normUrl = null) {
  document.getElementById('loading-screen').classList.remove('hidden');
  const [orig, dep, nrm] = await Promise.all([
    loadImg(origUrl),
    depthUrl ? loadImg(depthUrl).catch(() => null) : Promise.resolve(null),
    normUrl ? loadImg(normUrl).catch(() => null) : Promise.resolve(null),
  ]);
  if (origTex) gl.deleteTexture(origTex);
  if (depthTex) gl.deleteTexture(depthTex);
  if (normTex) gl.deleteTexture(normTex);
  origTex = createTex(orig);
  depthTex = dep ? createTex(dep) : buildAutoDepthTex(orig);
  normTex = nrm ? createTex(nrm) : null;
  spriteInfo = { aspect: orig.naturalWidth / orig.naturalHeight, bbox: computeBbox(orig) };
  buildAutoMask();
  ready = true;
  document.getElementById('loading-screen').classList.add('hidden');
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

let animTime = 0, lastMs = 0, paused = false, showMask = false;
let targetLook = { x: 0, y: 0 }, curLook = { x: 0, y: 0 }, prevLook = { x: 0, y: 0 };
let hairSpring = { x: 0, y: 0, vx: 0, vy: 0 };
let testLight = { x: 0.72, y: 0.42, z: 0.74 };
// Bio-rhythm saccades state (eye/head fixates 2-4s then shifts naturally)
let saccTarget = { x: 0, y: 0 }, saccTimer = 2.2;

function evalBioBreath(t) {
  const s = Math.sin(t * 1.65) * 0.5 + 0.5;
  const base = Math.pow(s, 1.55) * 2.0 - 1.0;
  // Occasional deeper sigh every ~14s
  const sighEnv = Math.pow(Math.max(0, Math.sin(t * 0.22)), 6.0);
  return base * (1.0 + sighEnv * 0.48 * (state.sigh ?? 0.55));
}

function render(ms) {
  const dt = lastMs > 0 ? Math.min(0.05, (ms - lastMs) * 0.001) : 0.016;
  lastMs = ms;
  if (!paused) animTime += dt * state.speed;

  if (ready) {
    if (!paused) {
      saccTimer -= dt;
      if (saccTimer <= 0) {
        saccTimer = 2.0 + Math.random() * 2.8;
        const amp = state.saccades ?? 0.60;
        // 40% chance to return to viewer center, 60% slight glance aside
        if (Math.random() < 0.4) { saccTarget.x = 0; saccTarget.y = 0; }
        else { saccTarget.x = (Math.random() * 2 - 1) * 0.55 * amp; saccTarget.y = (Math.random() * 2 - 1) * 0.28 * amp; }
      }
    }
    let tx = (state.followMouse ? targetLook.x : 0) + saccTarget.x;
    let ty = (state.followMouse ? targetLook.y : 0) + saccTarget.y;
    if (state.autoSway && !paused) {
      tx += Math.sin(animTime * 0.62) * 0.18;
      ty += Math.cos(animTime * 0.45) * 0.10;
    }
    prevLook.x = curLook.x; prevLook.y = curLook.y;
    curLook.x += (tx - curLook.x) * Math.min(1, dt * 5.5);
    curLook.y += (ty - curLook.y) * Math.min(1, dt * 5.5);

    // 2D Spring Physics for hair inertia (follows head/look velocity with lag & bounce)
    const impulseX = -(curLook.x - prevLook.x) * 32.0 * (state.spring ?? 0.80);
    const impulseY = -(curLook.y - prevLook.y) * 24.0 * (state.spring ?? 0.80);
    hairSpring.vx += (impulseX - hairSpring.x * 26.0 - hairSpring.vx * 5.2) * dt;
    hairSpring.vy += (impulseY - hairSpring.y * 26.0 - hairSpring.vy * 5.2) * dt;
    hairSpring.x = Math.max(-1.2, Math.min(1.2, hairSpring.x + hairSpring.vx * dt));
    hairSpring.y = Math.max(-1.2, Math.min(1.2, hairSpring.y + hairSpring.vy * dt));

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    gl.clearColor(0.075, 0.09, 0.12, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const viewAspect = cw / Math.max(1, ch);
    const sh = 0.88, sw = (sh * spriteInfo.aspect) / viewAspect;
    const sx = 0.5 - sw * 0.5, sy = 0.5 - sh * 0.5;
    lastRect = [sx, sy, sw, sh];

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(vao);
    gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, origTex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depthTex);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, normTex || flatNormTex);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, maskTex);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, flowTex);
    gl.uniform1i(U.uOrig, 0); gl.uniform1i(U.uDepth, 1); gl.uniform1i(U.uNorm, 2); gl.uniform1i(U.uMask, 3); gl.uniform1i(U.uFlow, 4);
    gl.uniform4f(U.uRect, sx, sy, sw, sh);
    gl.uniform1f(U.uTime, animTime);
    gl.uniform1f(U.uBreath, state.breath);
    gl.uniform1f(U.uBreathVal, evalBioBreath(animTime));
    gl.uniform1f(U.uHeadLag, evalBioBreath(animTime - 0.55));
    gl.uniform1f(U.uHairLag, evalBioBreath(animTime - 1.15));
    gl.uniform1f(U.uHair, state.hair);
    gl.uniform1f(U.uHead, state.head);
    gl.uniform1f(U.uStab, state.stab ?? 0.65);
    gl.uniform1f(U.uDepthTurn, state.depthTurn);
    gl.uniform2f(U.uLook, curLook.x, curLook.y);
    gl.uniform2f(U.uHairSpring, hairSpring.x, hairSpring.y);
    gl.uniform4f(U.uBbox, spriteInfo.bbox[0], spriteInfo.bbox[1], spriteInfo.bbox[2], spriteInfo.bbox[3]);
    gl.uniform1i(U.uShowMask, showMask ? 1 : 0);
    gl.uniform1i(U.uLitMode, state.litMode ? 1 : 0);
    gl.uniform1f(U.uAspect, viewAspect);
    gl.uniform3f(U.uLightPos, testLight.x * viewAspect, 1.0 - testLight.y, testLight.z);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    octx.clearRect(0, 0, cw, ch);
    if (state.litMode) {
      const lx = testLight.x * cw, ly = testLight.y * ch;
      octx.beginPath(); octx.arc(lx, ly, 8, 0, Math.PI * 2);
      octx.fillStyle = '#ffaa55'; octx.fill();
      octx.lineWidth = 2; octx.strokeStyle = '#fff'; octx.stroke();
    }
  }
  requestAnimationFrame(render);
}

// ---------------- Brush & Pointer ----------------
let activeBrush = 'look', brushSize = 42, brushStr = 0.50, painting = false, draggingLight = false;
let lastFlowPt = null;

overlayCanvas.addEventListener('mousedown', (e) => {
  if (e.button === 2) { draggingLight = true; moveTestLight(e); return; }
  if (e.button !== 0 || activeBrush === 'look') return;
  pushUndo();
  painting = true;
  lastFlowPt = null;
  if (!showMask && activeBrush !== 'flow') { showMask = true; updateShowMaskBtn(); }
  paintMask(e);
});
window.addEventListener('mousemove', (e) => {
  const r = overlayCanvas.getBoundingClientRect();
  if (draggingLight) { moveTestLight(e); return; }
  targetLook.x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
  targetLook.y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
  if (painting) paintMask(e);
});
window.addEventListener('mouseup', () => { painting = false; draggingLight = false; lastFlowPt = null; });
overlayCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
function moveTestLight(e) {
  const r = overlayCanvas.getBoundingClientRect();
  testLight.x = Math.max(0.02, Math.min(0.98, (e.clientX - r.left) / r.width));
  testLight.y = Math.max(0.02, Math.min(0.98, (e.clientY - r.top) / r.height));
}

function paintMask(e) {
  const r = overlayCanvas.getBoundingClientRect();
  const nx = (e.clientX - r.left) / r.width, ny = (e.clientY - r.top) / r.height;
  const [sx, sy, sw, sh] = lastRect;
  const u = (nx - sx) / sw, v = (ny - sy) / sh;
  if (u < 0 || u > 1 || v < 0 || v > 1) return;
  const px = u * MASK_SIZE, py = v * MASK_SIZE;
  if (activeBrush === 'flow') {
    if (lastFlowPt) {
      const dx = px - lastFlowPt.x, dy = py - lastFlowPt.y;
      const len = Math.hypot(dx, dy);
      if (len > 1.5) {
        const rx = Math.round(((dx / len) * 0.5 + 0.5) * 255);
        const gy = Math.round(((dy / len) * 0.5 + 0.5) * 255);
        const g = fctx.createRadialGradient(px, py, 0, px, py, brushSize);
        g.addColorStop(0, `rgba(${rx},${gy},255,${brushStr * 0.5})`);
        g.addColorStop(1, `rgba(${rx},${gy},255,0)`);
        fctx.fillStyle = g;
        fctx.beginPath(); fctx.arc(px, py, brushSize, 0, Math.PI * 2); fctx.fill();
        uploadFlow();
      }
    }
    lastFlowPt = { x: px, y: py };
    return;
  }
  mctx.save();
  const g = mctx.createRadialGradient(px, py, 0, px, py, brushSize);
  if (activeBrush === 'erase') {
    mctx.globalCompositeOperation = 'source-over';
    g.addColorStop(0, `rgba(0,0,0,${brushStr * 0.7})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
  } else {
    mctx.globalCompositeOperation = 'lighter';
    const rgb = activeBrush === 'chest' ? '255,0,0' : (activeBrush === 'hair' ? '0,255,0' : '0,0,255');
    g.addColorStop(0, `rgba(${rgb},${brushStr * 0.35})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
  }
  mctx.fillStyle = g;
  mctx.beginPath(); mctx.arc(px, py, brushSize, 0, Math.PI * 2); mctx.fill();
  mctx.restore();
  uploadMask();
}

// Drag & Drop PNG
const dropOverlay = document.getElementById('drop-overlay');
let dragCnt = 0;
window.addEventListener('dragenter', (e) => { e.preventDefault(); dragCnt++; dropOverlay.classList.remove('hidden'); });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('dragleave', () => { dragCnt--; if (dragCnt <= 0) { dragCnt = 0; dropOverlay.classList.add('hidden'); } });
window.addEventListener('drop', (e) => {
  e.preventDefault(); dragCnt = 0; dropOverlay.classList.add('hidden');
  const f = Array.from(e.dataTransfer.files).find((x) => x.type.startsWith('image/'));
  if (!f) return;
  state.spriteKey = f.name.replace(/\.[^.]+$/, '');
  const url = URL.createObjectURL(f);
  loadSprite(url).then(() => URL.revokeObjectURL(url));
});

// ---------------- UI Wiring ----------------
const $ = (id) => document.getElementById(id);
function bind(id, valId, get, set) {
  $(id).addEventListener('input', (e) => { const v = +e.target.value; set(v); $(valId).textContent = v.toFixed(2); saveState(); });
}
bind('p-breath', 'val-breath', () => state.breath, (v) => (state.breath = v));
bind('p-speed', 'val-speed', () => state.speed, (v) => (state.speed = v));
bind('p-hair', 'val-hair', () => state.hair, (v) => (state.hair = v));
bind('p-head', 'val-head', () => state.head, (v) => (state.head = v));
bind('p-stab', 'val-stab', () => state.stab ?? 0.65, (v) => (state.stab = v));
bind('p-sigh', 'val-sigh', () => state.sigh ?? 0.55, (v) => (state.sigh = v));
bind('p-sacc', 'val-sacc', () => state.saccades ?? 0.60, (v) => (state.saccades = v));
bind('p-depth', 'val-depth', () => state.depthTurn, (v) => (state.depthTurn = v));
bind('p-spring', 'val-spring', () => state.spring ?? 0.80, (v) => (state.spring = v));

$('p-mouse').addEventListener('change', (e) => { state.followMouse = e.target.checked; saveState(); });
$('p-autosway').addEventListener('change', (e) => { state.autoSway = e.target.checked; saveState(); });
$('b-size').addEventListener('input', (e) => { brushSize = +e.target.value; $('val-bsize').textContent = brushSize; });
$('b-str').addEventListener('input', (e) => { brushStr = +e.target.value; $('val-bstr').textContent = brushStr.toFixed(2); });

document.querySelectorAll('[data-brush]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-brush]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeBrush = btn.dataset.brush;
  });
});

function updateShowMaskBtn() {
  $('btn-show-mask').textContent = `👁 Маска: ${showMask ? 'ВКЛ' : 'ВЫКЛ'}`;
  $('btn-show-mask').classList.toggle('active', showMask);
}
$('btn-lit').addEventListener('click', (e) => { state.litMode = !state.litMode; e.target.classList.toggle('active', state.litMode); saveState(); });
$('btn-load-norm').addEventListener('click', () => $('file-load-norm').click());
$('file-load-norm').addEventListener('change', (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const url = URL.createObjectURL(f);
  loadImg(url).then((img) => { URL.revokeObjectURL(url); if (normTex) gl.deleteTexture(normTex); normTex = createTex(img); });
});
$('btn-show-mask').addEventListener('click', () => { showMask = !showMask; updateShowMaskBtn(); });
$('btn-pause').addEventListener('click', () => { paused = !paused; $('btn-pause').textContent = paused ? '▶ Старт' : '⏸ Пауза'; });
$('btn-auto-mask').addEventListener('click', buildAutoMask);
$('btn-load-mask').addEventListener('click', () => $('file-load-mask').click());
$('file-load-mask').addEventListener('change', (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const url = URL.createObjectURL(f);
  loadImg(url).then((img) => {
    URL.revokeObjectURL(url);
    pushUndo();
    mctx.clearRect(0, 0, MASK_SIZE, MASK_SIZE);
    mctx.drawImage(img, 0, 0, MASK_SIZE, MASK_SIZE);
    uploadMask();
  });
});
$('btn-load-depth').addEventListener('click', () => $('file-load-depth').click());
$('file-load-depth').addEventListener('change', (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const url = URL.createObjectURL(f);
  loadImg(url).then((img) => {
    URL.revokeObjectURL(url);
    if (depthTex) gl.deleteTexture(depthTex);
    depthTex = createTex(img);
  });
});
$('btn-clear-mask').addEventListener('click', clearMask);
$('btn-undo').addEventListener('click', undoMask);

$('btn-dl-mask').addEventListener('click', () => {
  maskCanvas.toBlob((b) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(b);
    a.download = `idle_mask_${state.spriteKey}.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }, 'image/png');
});

$('btn-export-json').addEventListener('click', () => {
  const b = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `idle_preset_${state.spriteKey}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
});
$('btn-import-json').addEventListener('click', () => $('file-import-json').click());
$('file-import-json').addEventListener('change', (e) => {
  const f = e.target.files[0]; if (!f) return; e.target.value = '';
  f.text().then((txt) => { state = Object.assign(state, JSON.parse(txt)); syncUI(); saveState(); });
});

document.querySelectorAll('#bg-bar .chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#bg-bar .chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.spriteKey = btn.dataset.sp;
    const p = PRESETS[state.spriteKey];
    loadSprite(p.orig, p.depth, p.norm);
  });
});

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undoMask(); }
  else if (e.code === 'Space') { e.preventDefault(); paused = !paused; $('btn-pause').textContent = paused ? '▶ Старт' : '⏸ Пауза'; }
});

function syncUI() {
  $('p-breath').value = state.breath; $('val-breath').textContent = state.breath.toFixed(2);
  $('p-speed').value = state.speed; $('val-speed').textContent = state.speed.toFixed(2);
  $('p-hair').value = state.hair; $('val-hair').textContent = state.hair.toFixed(2);
  $('p-head').value = state.head; $('val-head').textContent = state.head.toFixed(2);
  $('p-stab').value = state.stab ?? 0.65; $('val-stab').textContent = (state.stab ?? 0.65).toFixed(2);
  $('p-sigh').value = state.sigh ?? 0.55; $('val-sigh').textContent = (state.sigh ?? 0.55).toFixed(2);
  $('p-sacc').value = state.saccades ?? 0.60; $('val-sacc').textContent = (state.saccades ?? 0.60).toFixed(2);
  $('p-depth').value = state.depthTurn; $('val-depth').textContent = state.depthTurn.toFixed(2);
  $('p-spring').value = state.spring ?? 0.80; $('val-spring').textContent = (state.spring ?? 0.80).toFixed(2);
  $('btn-lit').classList.toggle('active', !!state.litMode);
  $('p-mouse').checked = state.followMouse;
  $('p-autosway').checked = state.autoSway;
}

// Boot
syncUI();
const def = PRESETS.sprite;
loadSprite(def.orig, def.depth, def.norm);
requestAnimationFrame(render);
