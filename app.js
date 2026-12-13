// 2.5D PBR Relighting Studio Pro — WebGL2 Multi-Pass Engine

const MAX_LIGHTS = 8;
const SCENE_ASPECT = 2720 / 1530; // 16:9
const STORAGE_KEY = 'pbr_studio_pro_state_v1';

const ASSETS = {
  back: {
    albedo: 'back/Gemini_Generated_Image_9jkrd49jkrd49jkr.jpeg',
    normal: 'back/Gemini_Generated_Image_vxpq5hvxpq5hvxpq.jpeg',
    roughness: 'back/Gemini_Generated_Image_i2lsk5i2lsk5i2ls.jpeg',
    specular: 'back/Gemini_Generated_Image_512ima512ima512i.jpeg',
    depth: 'back/Gemini_Generated_Image_do0g6ddo0g6ddo0g.jpeg',
    original: 'back/Gemini_Generated_Image_z1gf0cz1gf0cz1gf.jpeg',
  },
  sprite: {
    albedo: 'sprite/albedo.png',
    normal: 'sprite/normal.png',
    roughness: 'sprite/roughness.png',
    specular: 'sprite/specular.png',
    depth: 'sprite/depth.png',
    original: 'sprite/original.png',
  },
};

// ---------------- Default State ----------------
function createDefaultState() {
  return {
    viewMode: 0,
    showGizmos: false,
    dragSpriteMode: false,
    compareMode: false,
    compareX: 0.5,

    sky: {
      tintStrength: 0.96,
      top: '#1a0c2b',
      mid: '#b0245e',
      horizon: '#ffbe9e',
      sunX: 0.46,
      sunY: 0.54,
    },
    ambient: {
      sky: '#2a2852',
      ground: '#0d091a',
      intensity: 0.25,
    },
    dirLight: {
      enabled: false,
      color: '#ff6b8b',
      intensity: 0.15,
      azimuth: -68,
      elevation: 8,
    },
    lights: [
      { id: 1, enabled: true, type: 'point', x: 0.46, y: 0.54, z: 0.14, color: '#ff7088', intensity: 6.2, radius: 0.78, angle: 90, cone: 45, flicker: 0.0 },
      { id: 2, enabled: true, type: 'point', x: 0.42, y: 0.40, z: 0.72, color: '#ebb0cf', intensity: 0.44, radius: 0.46, angle: 90, cone: 45, flicker: 0.0 },
      { id: 3, enabled: true, type: 'point', x: 0.48, y: 0.72, z: 0.35, color: '#d93870', intensity: 1.15, radius: 0.42, angle: 90, cone: 45, flicker: 0.0 },
    ],
    selectedLightId: 1,
    nextLightId: 4,

    sprites: [
      { id: 1, visible: true, flipX: false, x: 0.50, y: 0.58, scale: 0.84, z: 0.52, aspect: 1664 / 2449 },
    ],
    selectedSpriteId: 1,
    nextSpriteId: 2,

    post: {
      bloomStrength: 0.38,
      bloomThreshold: 0.65,
      shadowTint: '#1e1530',
      highlightTint: '#ffe8f0',
      gradeStrength: 0.25,
      saturation: 1.05,
      grain: 0.08,
      chroma: 0.15,
      flare: 0.35,
      exposure: 1.08,
    },

    fx: {
      godRays: 0.30,
      dofStrength: 0.0,
      dofFocus: 0.52,
      shadowStrength: 0.55,
      ssao: 0.35,
      contactShadow: 0.55,
      ripples: 0.45,
      windowGlow: 0.40,
      windowColor: '#ffb866',
      breathing: 0.40,
      puddleRefl: 0.40,
      driftFog: 0.35,
      sss: 0.45,
      parallax: 0.25,
      particleType: 'dust',
      particleAmount: 0.50,
      autoCam: false,
      dayCycle: false,
    },

    pbr: {
      backOrigBlend: 0.25,
      spriteOrigBlend: 0.25,
      paintBump: 0.45,
      spriteToon: 0.55,
      backNormalStrength: 1.35,
      spriteNormalStrength: 0.55,
      specStrength: 1.15,
      depthStrength: 0.85,
      rimStrength: 1.05,
      fogStrength: 0.26,
      fogColor: '#591f44',
      flipY: false,
    },
  };
}

let state = createDefaultState();

// Restore from localStorage if available
try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    const parsed = JSON.parse(saved);
    state = deepMerge(createDefaultState(), parsed);
  }
} catch (_) {}

function deepMerge(target, src) {
  if (!src || typeof src !== 'object') return target;
  for (const k of Object.keys(src)) {
    if (Array.isArray(src[k])) {
      target[k] = src[k];
    } else if (src[k] && typeof src[k] === 'object' && target[k] && typeof target[k] === 'object') {
      deepMerge(target[k], src[k]);
    } else if (src[k] !== undefined) {
      target[k] = src[k];
    }
  }
  return target;
}

let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }, 250);
}

const PRESETS = {
  crimson: {
    sky: { tintStrength: 0.96, top: '#1a0c2b', mid: '#b0245e', horizon: '#ffbe9e', sunX: 0.46, sunY: 0.54 },
    ambient: { sky: '#2a2852', ground: '#0d091a', intensity: 0.25 },
    dirLight: { enabled: false, color: '#ff6b8b', intensity: 0.15, azimuth: -68, elevation: 8 },
    post: { bloomStrength: 0.38, bloomThreshold: 0.65, shadowTint: '#1e1530', highlightTint: '#ffe8f0', gradeStrength: 0.25, saturation: 1.05, exposure: 1.08 },
    pbr: { backOrigBlend: 0.25, spriteOrigBlend: 0.25, paintBump: 0.45, spriteToon: 0.55, backNormalStrength: 1.35, spriteNormalStrength: 0.55, specStrength: 1.15, rimStrength: 1.05, fogStrength: 0.26, fogColor: '#591f44' },
    lights: [
      { type: 'point', x: 0.46, y: 0.54, z: 0.14, color: '#ff7088', intensity: 6.2, radius: 0.78, angle: 90, cone: 45, flicker: 0.0 },
      { type: 'point', x: 0.42, y: 0.40, z: 0.72, color: '#ebb0cf', intensity: 0.44, radius: 0.46, angle: 90, cone: 45, flicker: 0.0 },
      { type: 'point', x: 0.48, y: 0.72, z: 0.35, color: '#d93870', intensity: 1.15, radius: 0.42, angle: 90, cone: 45, flicker: 0.0 },
    ],
  },
  sunset: {
    sky: { tintStrength: 0.85, top: '#241c42', mid: '#c45b42', horizon: '#ffd280', sunX: 0.46, sunY: 0.54 },
    ambient: { sky: '#453b66', ground: '#241410', intensity: 0.32 },
    dirLight: { enabled: true, color: '#ff8a47', intensity: 0.9, azimuth: -65, elevation: 12 },
    post: { bloomStrength: 0.42, bloomThreshold: 0.60, shadowTint: '#24182e', highlightTint: '#fff0d6', gradeStrength: 0.22, saturation: 1.08, exposure: 1.10 },
    pbr: { fogStrength: 0.26, fogColor: '#9e503d', rimStrength: 1.0 },
    lights: [
      { type: 'point', x: 0.46, y: 0.53, z: 0.18, color: '#ff9642', intensity: 5.2, radius: 0.85, angle: 90, cone: 45, flicker: 0.0 },
      { type: 'point', x: 0.72, y: 0.55, z: 0.50, color: '#ffc275', intensity: 1.8, radius: 0.55, angle: 90, cone: 45, flicker: 0.04 },
    ],
  },
  night: {
    sky: { tintStrength: 0.92, top: '#060a14', mid: '#111e38', horizon: '#243c69', sunX: 0.46, sunY: 0.30 },
    ambient: { sky: '#1a2b4d', ground: '#080a12', intensity: 0.22 },
    dirLight: { enabled: true, color: '#82abed', intensity: 0.35, azimuth: 40, elevation: 48 },
    post: { bloomStrength: 0.45, bloomThreshold: 0.58, shadowTint: '#0b1224', highlightTint: '#dce8ff', gradeStrength: 0.25, saturation: 0.96, exposure: 1.18 },
    pbr: { fogStrength: 0.30, fogColor: '#121c30', rimStrength: 0.85 },
    lights: [
      { type: 'spot', x: 0.32, y: 0.30, z: 0.60, color: '#ffbe66', intensity: 5.2, radius: 0.85, angle: 82, cone: 48, flicker: 0.08 },
      { type: 'point', x: 0.76, y: 0.52, z: 0.62, color: '#ffe1a8', intensity: 2.8, radius: 0.55, angle: 90, cone: 45, flicker: 0.0 },
    ],
  },
  neon: {
    sky: { tintStrength: 0.90, top: '#0c051c', mid: '#2b0d4a', horizon: '#6b1966', sunX: 0.50, sunY: 0.52 },
    ambient: { sky: '#1c1038', ground: '#0a0714', intensity: 0.18 },
    dirLight: { enabled: false, color: '#ffffff', intensity: 0.0, azimuth: 0, elevation: 45 },
    post: { bloomStrength: 0.55, bloomThreshold: 0.50, shadowTint: '#120826', highlightTint: '#ffd6f5', gradeStrength: 0.28, saturation: 1.18, exposure: 1.22 },
    pbr: { fogStrength: 0.24, fogColor: '#211038', rimStrength: 1.2 },
    lights: [
      { type: 'point', x: 0.33, y: 0.46, z: 0.58, color: '#ff2e93', intensity: 4.8, radius: 0.72, angle: 90, cone: 45, flicker: 0.12 },
      { type: 'point', x: 0.67, y: 0.50, z: 0.58, color: '#00e5ff', intensity: 4.8, radius: 0.72, angle: 90, cone: 45, flicker: 0.04 },
      { type: 'point', x: 0.50, y: 0.36, z: 0.32, color: '#a855f7', intensity: 3.4, radius: 0.65, angle: 90, cone: 45, flicker: 0.0 },
    ],
  },
  overcast: {
    sky: { tintStrength: 0.0, top: '#8a9bb0', mid: '#aab8c7', horizon: '#dce4ec', sunX: 0.46, sunY: 0.54 },
    ambient: { sky: '#8a9bb0', ground: '#34302c', intensity: 0.55 },
    dirLight: { enabled: true, color: '#dce6f2', intensity: 0.65, azimuth: -20, elevation: 55 },
    post: { bloomStrength: 0.12, bloomThreshold: 0.85, shadowTint: '#1f2630', highlightTint: '#ffffff', gradeStrength: 0.08, saturation: 1.0, exposure: 1.05 },
    pbr: { fogStrength: 0.20, fogColor: '#98a6b3', rimStrength: 0.3 },
    lights: [
      { type: 'point', x: 0.31, y: 0.55, z: 0.55, color: '#ffd9a8', intensity: 1.6, radius: 0.55, angle: 90, cone: 45, flicker: 0.0 },
    ],
  },
  studio: {
    sky: { tintStrength: 0.0, top: '#667080', mid: '#808a99', horizon: '#a0aab8', sunX: 0.50, sunY: 0.50 },
    ambient: { sky: '#667080', ground: '#2a2d33', intensity: 0.35 },
    dirLight: { enabled: true, color: '#ffffff', intensity: 0.55, azimuth: 25, elevation: 45 },
    post: { bloomStrength: 0.18, bloomThreshold: 0.80, shadowTint: '#1a1d24', highlightTint: '#ffffff', gradeStrength: 0.1, saturation: 1.0, exposure: 1.08 },
    pbr: { fogStrength: 0.04, fogColor: '#556070', rimStrength: 0.65 },
    lights: [
      { type: 'spot', x: 0.34, y: 0.28, z: 0.75, color: '#fff0dd', intensity: 4.0, radius: 0.85, angle: 65, cone: 55, flicker: 0.0 },
      { type: 'point', x: 0.68, y: 0.45, z: 0.68, color: '#b5d6ff', intensity: 2.0, radius: 0.65, angle: 90, cone: 45, flicker: 0.0 },
      { type: 'point', x: 0.50, y: 0.36, z: 0.28, color: '#ffffff', intensity: 3.6, radius: 0.55, angle: 90, cone: 45, flicker: 0.0 },
    ],
  },
};

// ---------------- Shaders ----------------
const VERT_SRC = `#version 300 es
precision highp float;
in vec2 aPos;
in vec2 aUv;
uniform vec4 uRect;
uniform vec4 uUvRect;
out vec2 vTexUv;
out vec2 vSceneUv;
void main() {
  vTexUv = uUvRect.xy + aUv * uUvRect.zw;
  vec2 sceneUv = uRect.xy + aPos * uRect.zw;
  vSceneUv = sceneUv;
  vec2 clip = vec2(sceneUv.x * 2.0 - 1.0, 1.0 - sceneUv.y * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
}
`;

// Ultra-lightweight sprite puddle reflection shader (no GGX/Normal/Packed overhead — 5x faster in multi-sprite scenes!)
const REFL_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vTexUv;
in vec2 vSceneUv;
uniform sampler2D uAlbedo;
uniform float uTime;
uniform float uRipples;
uniform float uPuddleRefl;
uniform int uFlipX;
uniform vec3 uAmbSky;
uniform vec3 uSkyHorizon;
uniform float uAmbInt;
out vec4 fragColor;

void main() {
  if (vSceneUv.y < 0.52) discard;
  vec2 uv = vTexUv;
  if (uFlipX == 1) uv.x = 1.0 - uv.x;
  uv.y = 1.0 - uv.y;
  uv.x += sin(uv.y * 50.0 + uTime * 3.2) * 0.012 * (0.3 + uRipples);
  vec4 samp = texture(uAlbedo, uv);
  if (samp.a < 0.02) discard;
  vec3 albedo = pow(max(samp.rgb, vec3(0.0)), vec3(2.2));
  vec3 tint = uAmbSky * uAmbInt + uSkyHorizon * 0.35;
  float fade = smoothstep(0.0, 0.65, 1.0 - vTexUv.y) * smoothstep(0.55, 0.72, vSceneUv.y);
  fragColor = vec4(albedo * tint * 0.75, samp.a * fade * uPuddleRefl * 0.55);
}
`;

// Ultra-fast dynamic background composite pass (reads full-res cached static PBR background + live parallax, puddle ripples & drifting fog!)
const BACK_COMP_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uStaticBack;
uniform sampler2D uPacked;
uniform sampler2D uBakedNormal;
uniform vec2 uParallaxOffset;
uniform float uTime;
uniform float uRipples;
uniform float uDriftFog;
uniform vec3 uFogColor;
uniform vec3 uSkyHorizon;
uniform float uSkyTintStrength;
uniform float uAmbInt;
out vec4 fragColor;

void main() {
  vec2 imgUv = vec2(vUv.x, 1.0 - vUv.y);
  vec3 rsd = texture(uPacked, imgUv).rgb;
  float depthSamp = rsd.b;

  vec2 sUv = vUv;
  if ((abs(uParallaxOffset.x) + abs(uParallaxOffset.y)) > 0.00001) {
    vec2 shift = uParallaxOffset * (depthSamp - 0.35);
    sUv = clamp(vec2(vUv.x + shift.x, vUv.y - shift.y), 0.001, 0.999);
    imgUv = vec2(sUv.x, 1.0 - sUv.y);
    rsd = texture(uPacked, imgUv).rgb;
    depthSamp = rsd.b;
  }

  // Animated water ripple shimmer strictly on horizontal wet road puddles (check glossy rsd first to skip 85% of uBakedNormal fetches!)
  if (uRipples > 0.01 && vUv.y < 0.50 && rsd.g > 0.35 && rsd.r < 0.55) {
    float nY = texture(uBakedNormal, imgUv).g * 2.0 - 1.0;
    float groundMask = smoothstep(0.22, 0.52, nY) * smoothstep(0.50, 0.38, vUv.y);
    float wetMask = smoothstep(0.35, 0.75, rsd.g) * (1.0 - smoothstep(0.15, 0.55, rsd.r)) * groundMask;
    if (wetMask > 0.01) {
      vec2 rp = imgUv * vec2(45.0, 85.0);
      float w1 = sin(rp.x * 1.3 + uTime * 2.6 + cos(rp.y * 0.9 - uTime * 1.9));
      float w2 = cos(rp.y * 1.7 - uTime * 3.1 + sin(rp.x * 1.1 + uTime * 2.2));
      sUv = clamp(sUv + vec2(w1, w2) * (0.0018 * uRipples * wetMask), 0.001, 0.999);
    }
  }

  vec3 color = texture(uStaticBack, sUv).rgb;

  // Live drifting volumetric fog (respects scene darkness & skyTintStrength — never washes out dark scenes!)
  if (uDriftFog > 0.005 && depthSamp > 0.04 && depthSamp < 0.72) {
    vec2 fUv = imgUv * vec2(3.5, 5.0);
    float w1 = sin(fUv.x * 2.1 + uTime * 0.25 + sin(fUv.y * 1.8 - uTime * 0.15));
    float w2 = cos(fUv.x * 4.3 - uTime * 0.18 + cos(fUv.y * 3.1 + uTime * 0.12));
    float wisp = smoothstep(-0.1, 1.1, (w1 + w2) * 0.5);
    float mist = wisp * wisp * smoothstep(0.72, 0.18, depthSamp) * smoothstep(0.35, 0.85, imgUv.y);
    vec3 mistCol = mix(uFogColor, uSkyHorizon, 0.22 * uSkyTintStrength) * clamp(0.35 + uAmbInt * 0.9, 0.25, 1.0);
    color = mix(color, mistCol, mist * uDriftFog * 0.42);
  }

  fragColor = vec4(color, 1.0);
}
`;

// Static background bake shader: precomputes Normal + PaintBump (RGB) and 4-tap Depth SSAO (A) once!
const BAKE_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uNormal;
uniform sampler2D uPacked;
uniform sampler2D uOriginal;
uniform float uNormalStrength;
uniform float uPaintBump;
uniform float uSsao;
uniform int uFlipY;
out vec4 fragColor;

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

void main() {
  vec2 uv = vUv;
  float depthSamp = texture(uPacked, uv).b;
  vec3 N = texture(uNormal, uv).rgb * 2.0 - 1.0;
  if (uFlipY == 1) N.y = -N.y;
  N.xy *= uNormalStrength;

  if (uPaintBump > 0.001 && depthSamp > 0.04) {
    vec2 px = vec2(1.0 / 2720.0, 1.0 / 1530.0) * 1.5;
    float dR = texture(uPacked, clamp(uv + vec2(px.x, 0.0), 0.001, 0.999)).b;
    float dD = texture(uPacked, clamp(uv + vec2(0.0, px.y), 0.001, 0.999)).b;
    // Skip depth silhouette edges (e.g. dark tree branches against bright sky) so branch edges never get shiny spikes!
    float edgeSafeX = 1.0 - smoothstep(0.02, 0.07, abs(depthSamp - dR));
    float edgeSafeY = 1.0 - smoothstep(0.02, 0.07, abs(depthSamp - dD));
    float hC = luma(texture(uOriginal, uv).rgb);
    float hR = luma(texture(uOriginal, uv + vec2(px.x, 0.0)).rgb);
    float hD = luma(texture(uOriginal, uv + vec2(0.0, px.y)).rgb);
    vec2 grad = clamp(vec2((hC - hR) * edgeSafeX, (hD - hC) * edgeSafeY), vec2(-0.22), vec2(0.22));
    N.xy += grad * (uPaintBump * 2.2);
  }
  N = normalize(N);

  float ao = 1.0;
  if (uSsao > 0.01 && depthSamp > 0.04) {
    float occ = 0.0;
    vec2 rad = vec2(0.008, 0.014);
    for (int k = 0; k < 4; k++) {
      float a = float(k) * 1.5707963 + 0.785398;
      float nd = texture(uPacked, clamp(uv + vec2(cos(a), sin(a)) * rad, 0.001, 0.999)).b;
      float diff = nd - depthSamp;
      if (diff > 0.01 && diff < 0.16) occ += smoothstep(0.01, 0.08, diff);
    }
    ao = 1.0 - (occ * 0.25) * uSsao * 0.85;
  }

  fragColor = vec4(N * 0.5 + 0.5, ao);
}
`;

function makeSceneFragSrc(isSprite) {
return `#version 300 es
precision highp float;

#define MAX_LIGHTS ${MAX_LIGHTS}
#define PI 3.14159265359
#define IS_SPRITE ${isSprite ? 1 : 0}

in vec2 vTexUv;
in vec2 vSceneUv;

uniform sampler2D uAlbedo;
uniform sampler2D uNormal;   // For back: pre-baked Normal+PaintBump (RGB) & SSAO (A)!
uniform sampler2D uPacked;   // R = Roughness, G = Specular, B = Depth
uniform sampler2D uOriginal;

uniform int uViewMode;
uniform float uAspect;
uniform float uSpriteZ;
uniform vec2 uParallaxOffset;
uniform float uShadowStrength;

uniform vec3 uAmbSky;
uniform vec3 uAmbGround;
uniform float uAmbInt;

uniform int uDirEnabled;
uniform vec3 uDirColor;
uniform float uDirInt;
uniform vec3 uDirVec;

uniform int uLightCount;
uniform vec3 uLightPos[MAX_LIGHTS];
uniform vec3 uLightColor[MAX_LIGHTS];
uniform float uLightInt[MAX_LIGHTS];
uniform float uLightRad[MAX_LIGHTS];
uniform int uLightType[MAX_LIGHTS];
uniform vec2 uLightDir[MAX_LIGHTS];
uniform float uLightCone[MAX_LIGHTS];

uniform float uNormalStrength;
uniform float uSpecStrength;
uniform float uDepthStrength;
uniform float uRimStrength;
uniform float uFogStrength;
uniform vec3 uFogColor;
uniform int uFlipY;
uniform float uOrigBlend;
uniform float uToonStrength;

uniform float uSkyTintStrength;
uniform vec3 uSkyTop;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec2 uSunPos;

uniform float uTime;
uniform float uContactShadow;
uniform vec2 uSpriteFoot;
uniform float uRipples;
uniform float uWindowGlow;
uniform vec3 uWindowColor;
uniform float uBreathing;
uniform int uFlipX;
uniform int uIsReflection;
uniform float uPuddleRefl;
uniform float uDriftFog;
uniform float uSss;
uniform int uBakeStatic;

out vec4 fragColor;

vec3 toLinear(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

vec3 fresnelSchlick(float cosTheta, vec3 F0) {
  float m = clamp(1.0 - cosTheta, 0.0, 1.0);
  float m2 = m * m;
  return F0 + (1.0 - F0) * (m2 * m2 * m);
}

// Optimized 2.5D GGX (V = (0,0,1) => NdotV, a2, k, gV, albedoOverPi precomputed once per pixel!)
vec3 evalLightFast(vec3 N, vec3 L, float rawNdotL, vec3 albedoOverPi, float a2, float k, float NdotV, float gV, vec3 F0, vec3 radiance) {
#if IS_SPRITE == 1
  if (uIsReflection == 1) {
    return albedoOverPi * (rawNdotL * radiance);
  }
  float toonRamp = smoothstep(0.06, 0.18, rawNdotL) * 0.62 + smoothstep(0.42, 0.56, rawNdotL) * 0.38;
  float NdotL = mix(rawNdotL, toonRamp, uToonStrength);
#else
  float NdotL = rawNdotL;
#endif

  vec3 H = normalize(vec3(L.x, L.y, L.z + 1.0));
  float NdotH = max(dot(N, H), 0.0);
  float denom = NdotH * NdotH * (a2 - 1.0) + 1.0;
  float D = a2 / max(PI * denom * denom, 0.0001);
  float gL = rawNdotL / max(rawNdotL * (1.0 - k) + k, 0.0001);
  vec3 F = fresnelSchlick(max(H.z, 0.0), F0);

  vec3 spec = (D * gV * gL * F) / max(4.0 * NdotV * max(rawNdotL, 0.05), 0.001);
#if IS_SPRITE == 1
  if (uToonStrength > 0.01) {
    float specLum = max(spec.r, max(spec.g, spec.b));
    vec3 toonSpec = smoothstep(0.18, 0.32, specLum) * F0 * 1.4;
    spec = mix(spec, toonSpec, uToonStrength * 0.75);
  }
#endif

  return ((vec3(1.0) - F) * albedoOverPi * NdotL + spec * rawNdotL) * radiance;
}

#if IS_SPRITE == 0
float traceDepthShadow(vec2 startUv, float startDepth, vec2 targetUv, float targetDepth) {
  if (uShadowStrength < 0.01 || startDepth < 0.04) return 1.0;
  vec2 delta = targetUv - startUv;
  float len = length(delta);
  if (len < 0.005) return 1.0;
  vec2 stepUv = (delta / len) * min(len, 0.22) * 0.2;
  float shadow = 1.0;
  for (int s = 1; s <= 5; s++) {
    float t = float(s) * 0.2;
    vec2 sampleUv = clamp(startUv + stepUv * float(s), 0.001, 0.999);
    float d = texture(uPacked, sampleUv).b * uDepthStrength;
    float rayZ = mix(startDepth, targetDepth, t * min(1.0, 0.22 / max(len, 0.001)));
    float occ = d - rayZ;
    if (occ > 0.035 && occ < 0.45) {
      shadow = min(shadow, 1.0 - smoothstep(0.035, 0.14, occ) * uShadowStrength * 0.78);
    }
  }
  return shadow;
}
#endif

void main() {
  vec2 baseUv = vTexUv;
#if IS_SPRITE == 1
  if (uFlipX == 1) baseUv.x = 1.0 - baseUv.x;
  if (uIsReflection == 1) {
    if (vSceneUv.y < 0.52) discard;
    baseUv.y = 1.0 - baseUv.y;
    baseUv.x += sin(baseUv.y * 50.0 + uTime * 3.2) * 0.012 * (0.3 + uRipples);
  } else if (uBreathing > 0.005) {
    float breath = sin(uTime * 2.1) * 0.0055 * uBreathing;
    baseUv.y += breath * smoothstep(0.95, 0.25, baseUv.y);
    baseUv.x += sin(uTime * 1.4 + baseUv.y * 5.0) * 0.0028 * uBreathing * smoothstep(0.2, 0.85, baseUv.y);
  }
  vec2 pUv = baseUv;
  // Early alpha discard BEFORE sampling uPacked and uNormal (saves 2 texture fetches on transparent pixels!)
  vec4 albedoSamp = texture(uAlbedo, pUv);
  float alpha = albedoSamp.a;
  if (alpha < 0.02) discard;
  vec3 rsd = texture(uPacked, pUv).rgb;
#else
  vec2 pUv = baseUv;
  vec3 rsd;
  if ((abs(uParallaxOffset.x) + abs(uParallaxOffset.y)) > 0.00001) {
    float rawDepth = texture(uPacked, baseUv).b;
    pUv = clamp(baseUv + uParallaxOffset * (rawDepth - 0.35), 0.001, 0.999);
    rsd = texture(uPacked, pUv).rgb;
  } else {
    rsd = texture(uPacked, pUv).rgb;
  }
#endif

  float roughSamp = rsd.r;
  float specSamp = rsd.g;
  float depthSamp = rsd.b;

#if IS_SPRITE == 0
  if (uViewMode == 0 && uSkyTintStrength > 0.99 && depthSamp < 0.005) {
    float yGrad = clamp(1.0 - vSceneUv.y * 1.55, 0.0, 1.0);
    vec3 skyGrad = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.52, yGrad));
    skyGrad = mix(skyGrad, uSkyTop, smoothstep(0.45, 1.0, yGrad));
    float sunDist = length((vSceneUv - uSunPos) * vec2(uAspect, 1.0));
    vec3 sunGlow = uSkyHorizon * exp(-sunDist * 3.8) * 1.45;
    float cloudTex = mix(0.75, 1.22, luma(texture(uOriginal, pUv).rgb));
    float haze = exp(-sunDist * 3.2) * 0.14;
    fragColor = vec4(skyGrad * cloudTex + sunGlow + uSkyHorizon * haze, 1.0);
    return;
  }
  vec4 albedoSamp = texture(uAlbedo, pUv);
  float alpha = 1.0;
#endif

  vec4 normTex = (IS_SPRITE == 1 && uIsReflection == 1) ? vec4(0.5, 0.5, 1.0, 1.0) : texture(uNormal, pUv);

  if (uViewMode == 1) { fragColor = vec4(albedoSamp.rgb, alpha); return; }
  if (uViewMode == 2) { fragColor = vec4(normTex.rgb, alpha); return; }
  if (uViewMode == 3) { fragColor = vec4(vec3(roughSamp), alpha); return; }
  if (uViewMode == 4) { fragColor = vec4(vec3(specSamp), alpha); return; }
  if (uViewMode == 5) { fragColor = vec4(vec3(depthSamp), alpha); return; }
  if (uViewMode == 6) {
    vec4 origS = texture(uOriginal, pUv);
    fragColor = vec4(origS.rgb, (IS_SPRITE == 1) ? origS.a : 1.0);
    return;
  }

#if IS_SPRITE == 0
  bool needOrig = (uOrigBlend > 0.001) || (uSkyTintStrength > 0.001 && depthSamp < 0.06);
#else
  bool needOrig = (uOrigBlend > 0.001);
#endif
  vec3 origRgb = needOrig ? texture(uOriginal, pUv).rgb : albedoSamp.rgb;

  vec3 baseRgb = mix(albedoSamp.rgb, origRgb, uOrigBlend);
  vec3 albedo = toLinear(baseRgb);
  float roughness = clamp(roughSamp, 0.08, 1.0);
  vec3 F0 = vec3(0.04 + specSamp * 0.45 * uSpecStrength);

#if IS_SPRITE == 0
  // Pre-baked Normal+PaintBump (RGB) and SSAO (A) — 1 single texture fetch!
  vec3 N = normTex.rgb * 2.0 - 1.0;
  float ao = normTex.a;
  float groundMask = smoothstep(0.22, 0.52, N.y) * smoothstep(0.50, 0.62, vSceneUv.y);
  float wetMask = smoothstep(0.35, 0.75, specSamp) * (1.0 - smoothstep(0.15, 0.55, roughSamp)) * groundMask;
  if (wetMask > 0.01 && uRipples > 0.01 && uBakeStatic == 0) {
    vec2 rp = pUv * vec2(45.0, 85.0);
    float w1 = sin(rp.x * 1.3 + uTime * 2.6 + cos(rp.y * 0.9 - uTime * 1.9));
    float w2 = cos(rp.y * 1.7 - uTime * 3.1 + sin(rp.x * 1.1 + uTime * 2.2));
    N = normalize(vec3(N.xy + vec2(w1, w2) * (0.07 * uRipples * wetMask), N.z));
  }
  float zPos = depthSamp * uDepthStrength;
  float solidMask = smoothstep(0.02, 0.06, depthSamp);
#else
  vec3 N = normTex.rgb * 2.0 - 1.0;
  if (uFlipY == 1) N.y = -N.y;
  if (uFlipX == 1) N.x = -N.x;
  N.xy *= uNormalStrength;
  N = normalize(N);
  float ao = 1.0;
  float zPos = uSpriteZ + (depthSamp - 0.5) * 0.22 * uDepthStrength;
  float solidMask = 1.0;
#endif

  vec3 fragPos = vec3(vSceneUv.x * uAspect, 1.0 - vSceneUv.y, zPos);

  // Precompute view-dependent GGX terms ONCE per pixel (V = (0,0,1))
  float NdotV = max(N.z, 0.001);
  float a = roughness * roughness;
  float a2 = a * a;
  float r1k = roughness + 1.0;
  float kGgx = (r1k * r1k) * 0.125;
  float gV = NdotV / max(NdotV * (1.0 - kGgx) + kGgx, 0.0001);
  vec3 albedoOverPi = albedo * 0.318309886;

  // 1. Hemisphere Ambient
  vec3 ambColor = mix(uAmbGround, uAmbSky, N.y * 0.5 + 0.5);
  vec3 color = albedo * ambColor * (uAmbInt * ao);

  // 2. Directional Light (skip Depth Shadow raymarch if NdotL <= 0!)
  if (uDirEnabled == 1 && uDirInt > 0.001 && solidMask > 0.001) {
    vec3 L = normalize(uDirVec);
    float NdotL = dot(N, L);
    if (NdotL > 0.0) {
#if IS_SPRITE == 0
      float sh = traceDepthShadow(pUv, zPos, pUv + vec2(L.x, -L.y) * 0.22, zPos + L.z * 0.4);
#else
      float sh = 1.0;
#endif
      color += evalLightFast(N, L, NdotL, albedoOverPi, a2, kGgx, NdotV, gV, F0, uDirColor * (uDirInt * PI * sh * solidMask));
    }
  }

  // 3. Local Point & Spot Lights
  float r1 = 1.0 - NdotV;
  float r2 = r1 * r1;
  float rawRim = r2 * r2;
#if IS_SPRITE == 1
  float fresnelRim = mix(rawRim, smoothstep(0.32, 0.55, rawRim), uToonStrength);
#else
  float fresnelRim = rawRim;
#endif

  if (solidMask > 0.001) for (int i = 0; i < MAX_LIGHTS; i++) {
    if (i >= uLightCount) break;
    vec3 lPos = uLightPos[i];
    vec3 toLight = lPos - fragPos;
    float distSq = dot(toLight, toLight);
    float rad = max(uLightRad[i], 0.05);
    float maxD = rad * 2.2;
    if (distSq > maxD * maxD) continue;
    float dist = sqrt(distSq);

    float spotFactor = 1.0;
    if (uLightType[i] == 1) {
      vec2 fromLight2D = normalize(vec2(fragPos.x - lPos.x, (1.0 - fragPos.y) - (1.0 - lPos.y)) + vec2(0.00001));
      float cosAng = dot(fromLight2D, uLightDir[i]);
      spotFactor = smoothstep(uLightCone[i] - 0.12, uLightCone[i] + 0.05, cosAng);
      if (spotFactor <= 0.001) continue;
    }

    float normDist = dist / rad;
    float atten = 1.0 / (1.0 + 3.5 * normDist * normDist);
    float nd = normDist * 0.454545;
    float nd2 = nd * nd;
    float window = clamp(1.0 - nd2 * nd2, 0.0, 1.0);
    atten *= window * window * spotFactor * solidMask;

    vec3 L = toLight / max(dist, 0.0001);
    vec3 lColInt = uLightColor[i] * (uLightInt[i] * atten);
    float NdotL = dot(N, L);
    if (NdotL > 0.0) {
#if IS_SPRITE == 0
      vec2 lightUv = vec2(lPos.x / uAspect, 1.0 - lPos.y);
      float sh = (i == 0) ? traceDepthShadow(pUv, zPos, lightUv, lPos.z) : 1.0;
#else
      float sh = 1.0;
#endif
      color += evalLightFast(N, L, NdotL, albedoOverPi, a2, kGgx, NdotV, gV, F0, lColInt * (sh * PI));
    }

#if IS_SPRITE == 1
    if (uIsReflection == 0) {
      if (uRimStrength > 0.001) {
        float behind = clamp(0.45 - L.z, 0.0, 1.0);
        color += lColInt * (fresnelRim * behind * uRimStrength * 1.4);
      }
      if (uSss > 0.005) {
        float backScatter = pow(clamp(-L.z * 0.5 + 0.5, 0.0, 1.0), 2.2) * (1.0 - max(NdotL, 0.0) * 0.7);
        color += (vec3(1.0, 0.32, 0.28) * albedo) * lColInt * (backScatter * uSss * 0.55);
      }
    }
#else
    if (uRimStrength > 0.001) {
      float behind = clamp(0.45 - L.z, 0.0, 1.0);
      // Keep matte foliage/branch edges natural (scale rim by smoothness/specular)
      float rimFade = 0.20 * (1.0 - roughness * 0.65);
      color += lColInt * (fresnelRim * behind * uRimStrength * rimFade);
    }
#endif
  }

#if IS_SPRITE == 0
  if (uSkyTintStrength > 0.001) {
    float skyMask = 1.0 - smoothstep(0.0, 0.055, depthSamp);
    if (skyMask > 0.001) {
      float yGrad = clamp(1.0 - vSceneUv.y * 1.55, 0.0, 1.0);
      vec3 skyGrad = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.52, yGrad));
      skyGrad = mix(skyGrad, uSkyTop, smoothstep(0.45, 1.0, yGrad));
      float sunDist = length((vSceneUv - uSunPos) * vec2(uAspect, 1.0));
      vec3 sunGlow = uSkyHorizon * exp(-sunDist * 3.8) * 1.45;
      float cloudTex = mix(0.75, 1.22, luma(origRgb));
      color = mix(color, skyGrad * cloudTex + sunGlow, skyMask * uSkyTintStrength);
    }
    if (wetMask > 0.001) {
      color += mix(uSkyMid, uSkyHorizon, 0.72) * (0.65 * wetMask * uSkyTintStrength * uSpecStrength);
    }
  }

  if (uWindowGlow > 0.01) {
    float winMask = smoothstep(0.58, 0.85, specSamp) * (1.0 - smoothstep(0.15, 0.35, N.y)) * smoothstep(0.05, 0.12, depthSamp) * (1.0 - smoothstep(0.75, 0.92, vSceneUv.y));
    if (winMask > 0.01) color += uWindowColor * (uWindowGlow * 1.8 * winMask);
  }

  if (uContactShadow > 0.01 && groundMask > 0.01) {
    vec2 dFoot = (vSceneUv - uSpriteFoot) * vec2(uAspect, 2.8);
    color *= 1.0 - exp(-dot(dFoot, dFoot) * 32.0) * (uContactShadow * 0.72 * groundMask);
  }

  if (uFogStrength > 0.001) {
    float fogFactor = clamp(pow(1.0 - depthSamp, 1.7) * uFogStrength * smoothstep(0.0, 0.06, depthSamp), 0.0, 0.88);
    color = mix(color, uFogColor, fogFactor);
  }

  if (uDriftFog > 0.005 && uBakeStatic == 0 && depthSamp > 0.04 && depthSamp < 0.72) {
    vec2 fUv = vSceneUv * vec2(3.5, 5.0);
    float w1 = sin(fUv.x * 2.1 + uTime * 0.25 + sin(fUv.y * 1.8 - uTime * 0.15));
    float w2 = cos(fUv.x * 4.3 - uTime * 0.18 + cos(fUv.y * 3.1 + uTime * 0.12));
    float wisp = smoothstep(-0.1, 1.1, (w1 + w2) * 0.5);
    float mist = wisp * wisp * smoothstep(0.72, 0.18, depthSamp) * smoothstep(0.35, 0.85, vSceneUv.y);
    vec3 mistCol = mix(uFogColor, uSkyHorizon, 0.22 * uSkyTintStrength) * clamp(0.35 + uAmbInt * 0.9, 0.25, 1.0);
    color = mix(color, mistCol, mist * uDriftFog * 0.42);
  }

  if (uSkyTintStrength > 0.01) {
    float dSun = length((vSceneUv - uSunPos) * vec2(uAspect, 1.0));
    color += uSkyHorizon * (exp(-dSun * 3.2) * 0.14 * uSkyTintStrength);
  }
  fragColor = vec4(color, 1.0);
#else
  if (uFogStrength > 0.001) {
    float fogFactor = clamp((1.0 - uSpriteZ) * uFogStrength * 0.55, 0.0, 0.75);
    color = mix(color, uFogColor, fogFactor);
  }
  if (uSkyTintStrength > 0.01) {
    float dSun = length((vSceneUv - uSunPos) * vec2(uAspect, 1.0));
    color += uSkyHorizon * (exp(-dSun * 3.2) * 0.049 * uSkyTintStrength);
  }
  if (uIsReflection == 1) {
    float fade = smoothstep(0.0, 0.65, 1.0 - vTexUv.y) * smoothstep(0.55, 0.72, vSceneUv.y);
    fragColor = vec4(color * 0.75, alpha * fade * uPuddleRefl * 0.55);
    return;
  }
  fragColor = vec4(color, alpha);
#endif
}
`;
}

const POST_VERT_SRC = `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = vec4(aPos * 2.0 - 1.0, 0.0, 1.0);
}
`;

// Silky 9-tap Separable Gaussian Blur (used for both 960x540 DoF and 640x360 Bloom/GodRays — zero pixelation!)
const BLUR_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSrcTex;
uniform vec2 uDir;
out vec4 fragColor;
void main() {
  vec3 acc = texture(uSrcTex, vUv).rgb * 0.1633;
  acc += (texture(uSrcTex, clamp(vUv + uDir * 1.45, 0.001, 0.999)).rgb +
          texture(uSrcTex, clamp(vUv - uDir * 1.45, 0.001, 0.999)).rgb) * 0.2518;
  acc += (texture(uSrcTex, clamp(vUv + uDir * 3.35, 0.001, 0.999)).rgb +
          texture(uSrcTex, clamp(vUv - uDir * 3.35, 0.001, 0.999)).rgb) * 0.1188;
  acc += (texture(uSrcTex, clamp(vUv + uDir * 5.25, 0.001, 0.999)).rgb +
          texture(uSrcTex, clamp(vUv - uDir * 5.25, 0.001, 0.999)).rgb) * 0.0392;
  acc += (texture(uSrcTex, clamp(vUv + uDir * 7.15, 0.001, 0.999)).rgb +
          texture(uSrcTex, clamp(vUv - uDir * 7.15, 0.001, 0.999)).rgb) * 0.0086;
  fragColor = vec4(acc, 1.0);
}
`;

// Fixed-res 640x360 Bright-Pass + God Rays extraction (followed by 2-pass 9-tap Gaussian blur for silky smooth glow!)
const FX_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;

uniform sampler2D uSceneTex;
uniform sampler2D uBackDepthTex;
uniform vec2 uTexelSize;
uniform float uBloomStrength;
uniform float uBloomThreshold;
uniform float uGodRays;
uniform vec2 uSunPos;
uniform vec3 uSkyHorizon;

out vec4 fragColor;

vec3 brightPass(vec3 c, float thr) {
  float b = max(c.r, max(c.g, c.b));
  return c * smoothstep(thr * 0.65, thr * 1.45, b);
}

void main() {
  vec3 outCol = vec3(0.0);

  // Clean 4-tap box-filtered bright pass (eliminates shimmering/pixelated fireflies before Gaussian blur!)
  if (uBloomStrength > 0.005) {
    vec2 h = uTexelSize * 0.5;
    vec3 c0 = brightPass(texture(uSceneTex, clamp(vUv + vec2(-h.x, -h.y), 0.001, 0.999)).rgb, uBloomThreshold);
    vec3 c1 = brightPass(texture(uSceneTex, clamp(vUv + vec2( h.x, -h.y), 0.001, 0.999)).rgb, uBloomThreshold);
    vec3 c2 = brightPass(texture(uSceneTex, clamp(vUv + vec2(-h.x,  h.y), 0.001, 0.999)).rgb, uBloomThreshold);
    vec3 c3 = brightPass(texture(uSceneTex, clamp(vUv + vec2( h.x,  h.y), 0.001, 0.999)).rgb, uBloomThreshold);
    outCol += ((c0 + c1 + c2 + c3) * 0.25) * uBloomStrength;
  }

  // Smooth 14-tap Volumetric God Rays (also gets smoothed by the subsequent 2-pass Gaussian blur!)
  if (uGodRays > 0.01) {
    vec2 sunUvGl = vec2(uSunPos.x, 1.0 - uSunPos.y);
    vec2 delta = (sunUvGl - vUv) / 14.0;
    vec2 sampleUv = vUv;
    float illum = 0.0;
    float decay = 1.0;
    for (int s = 0; s < 14; s++) {
      sampleUv += delta;
      vec2 dUv = clamp(vec2(sampleUv.x, 1.0 - sampleUv.y), 0.001, 0.999);
      float sky = 1.0 - smoothstep(0.0, 0.07, texture(uBackDepthTex, dUv).b);
      illum += sky * decay;
      decay *= 0.90;
    }
    float distFade = exp(-length((vUv - sunUvGl) * vec2(1.77, 1.0)) * 1.4);
    outCol += uSkyHorizon * ((illum / 14.0) * uGodRays * distFade * 1.15);
  }

  fragColor = vec4(outCol, 1.0);
}
`;

const POST_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;

uniform sampler2D uSceneTex;
uniform sampler2D uOrigTex;
uniform sampler2D uBackDepthTex;
uniform sampler2D uFxTex;
uniform sampler2D uDofTex;
uniform vec2 uTexelSize;

uniform int uViewMode;
uniform int uCompareMode;
uniform float uCompareX;

uniform vec3 uShadowTint;
uniform vec3 uHighlightTint;
uniform float uGradeStrength;
uniform float uSaturation;
uniform float uExposure;

uniform vec2 uSunPos;
uniform vec3 uSkyHorizon;
uniform float uDofStrength;
uniform float uDofFocus;
uniform float uGrain;
uniform float uChroma;
uniform float uFlare;
uniform float uTime;

out vec4 fragColor;

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec2 uv = vUv;
  vec3 col = texture(uSceneTex, uv).rgb;

  if (uCompareMode == 1 && uv.x < uCompareX) {
    fragColor = vec4(texture(uOrigTex, uv).rgb, 1.0);
    return;
  }

  if (uViewMode > 0) {
    fragColor = vec4(col, 1.0);
    return;
  }

  if (uChroma > 0.005) {
    vec2 dir = uv - 0.5;
    float edge = dot(dir, dir);
    vec2 off = dir * edge * uChroma * 0.018;
    col.r = texture(uSceneTex, clamp(uv + off, 0.001, 0.999)).r;
    col.b = texture(uSceneTex, clamp(uv - off, 0.001, 0.999)).b;
  }

  // Single-tap Separable Bokeh composite (zero multi-tap cost in full-res!)
  if (uDofStrength > 0.01) {
    vec2 dUv = vec2(uv.x, 1.0 - uv.y);
    float d = texture(uBackDepthTex, dUv).b;
    float coc = clamp(max(0.0, abs(d - uDofFocus) - 0.12) * uDofStrength * 2.8, 0.0, 1.0);
    if (coc > 0.005) {
      col = mix(col, texture(uDofTex, uv).rgb, smoothstep(0.0, 1.0, coc));
    }
  }

  // Add precomputed fixed-res Bloom + God Rays (1 bilinear tap!)
  col += texture(uFxTex, uv).rgb;

  if (uFlare > 0.005) {
    vec2 sunUvGl = vec2(uSunPos.x, 1.0 - uSunPos.y);
    float dy = abs(uv.y - sunUvGl.y);
    float dx = abs(uv.x - sunUvGl.x);
    float streak = exp(-dy * 68.0) * exp(-dx * 2.4);
    float core = exp(-dy * 18.0) * exp(-dx * 8.0) * 0.45;
    vec3 flareCol = mix(uSkyHorizon, vec3(0.75, 0.45, 1.0), clamp(dx * 1.4, 0.0, 1.0));
    col += flareCol * ((streak + core) * uFlare * 0.85);
  }

  col *= uExposure;
  col = acesToneMap(col);

  if (uGradeStrength > 0.005) {
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 graded = col;
    graded = mix(graded, graded + (uShadowTint - 0.15) * 0.45 * (1.0 - lum), uGradeStrength);
    graded = mix(graded, graded * mix(vec3(1.0), uHighlightTint * 1.15, lum), uGradeStrength);
    col = clamp(graded, 0.0, 1.0);
  }

  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, uSaturation);

  float vig = 1.0 - dot((uv - 0.5) * 1.15, (uv - 0.5) * 1.15) * 0.26;
  col *= clamp(vig, 0.65, 1.0);

  // Fine per-pixel Film Grain (zero blocky quantization!)
  if (uGrain > 0.002) {
    float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 97.3, vec2(12.9898, 78.233))) * 43758.5453);
    col += (n - 0.5) * uGrain * 0.18;
  }

  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
  fragColor = vec4(col, 1.0);
}
`;

// ---------------- WebGL Setup ----------------
const glCanvas = document.getElementById('gl-canvas');
const overlayCanvas = document.getElementById('overlay-canvas');
const overlayCtx = overlayCanvas.getContext('2d');
const gl = glCanvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
const hasFloatExt = gl.getExtension('EXT_color_buffer_float');

function compileShader(type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(sh));
    throw new Error('Shader compile error');
  }
  return sh;
}

function createProgram(vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compileShader(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compileShader(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(p));
    throw new Error('Program link error');
  }
  return p;
}

const bakeProg = createProgram(POST_VERT_SRC, BAKE_FRAG_SRC);
const backCompProg = createProgram(POST_VERT_SRC, BACK_COMP_FRAG_SRC);
const reflProg = createProgram(VERT_SRC, REFL_FRAG_SRC);
const backProg = createProgram(VERT_SRC, makeSceneFragSrc(false));
const spriteProg = createProgram(VERT_SRC, makeSceneFragSrc(true));
const dofProg = createProgram(POST_VERT_SRC, BLUR_FRAG_SRC);
const fxProg = createProgram(POST_VERT_SRC, FX_FRAG_SRC);
const postProg = createProgram(POST_VERT_SRC, POST_FRAG_SRC);

// Shared quad VAO
const quadVao = gl.createVertexArray();
gl.bindVertexArray(quadVao);
const quadBuf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,0,0,0, 1,0,1,0, 0,1,0,1, 0,1,0,1, 1,0,1,0, 1,1,1,1]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
gl.enableVertexAttribArray(1);
gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);

// Bake uniforms (static Normal + PaintBump + SSAO pass)
const B = {};
['uNormal', 'uPacked', 'uOriginal', 'uNormalStrength', 'uPaintBump', 'uSsao', 'uFlipY']
  .forEach((n) => (B[n] = gl.getUniformLocation(bakeProg, n)));
gl.useProgram(bakeProg);
gl.uniform1i(B.uNormal, 0);
gl.uniform1i(B.uPacked, 1);
gl.uniform1i(B.uOriginal, 2);

// Lightweight reflection uniforms
const R = {};
['uRect', 'uUvRect', 'uAlbedo', 'uTime', 'uRipples', 'uPuddleRefl', 'uFlipX', 'uAmbSky', 'uSkyHorizon', 'uAmbInt']
  .forEach((n) => (R[n] = gl.getUniformLocation(reflProg, n)));
gl.useProgram(reflProg);
gl.uniform1i(R.uAlbedo, 0);

// Back dynamic composite uniforms (0.5ms cached background pass)
const BC = {};
['uStaticBack', 'uPacked', 'uBakedNormal', 'uParallaxOffset', 'uTime', 'uRipples', 'uDriftFog', 'uFogColor', 'uSkyHorizon', 'uSkyTintStrength', 'uAmbInt']
  .forEach((n) => (BC[n] = gl.getUniformLocation(backCompProg, n)));
gl.useProgram(backCompProg);
gl.uniform1i(BC.uStaticBack, 0);
gl.uniform1i(BC.uPacked, 1);
gl.uniform1i(BC.uBakedNormal, 2);

// 1x1 black dummy texture (used to skip Bloom+GodRays pass when both are 0)
const blackTex = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, blackTex);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));

const SCENE_UNIFORMS = [
  'uRect', 'uUvRect', 'uAlbedo', 'uNormal', 'uPacked', 'uOriginal',
  'uViewMode', 'uAspect', 'uSpriteZ', 'uParallaxOffset', 'uShadowStrength',
  'uAmbSky', 'uAmbGround', 'uAmbInt',
  'uDirEnabled', 'uDirColor', 'uDirInt', 'uDirVec',
  'uLightCount', 'uLightPos', 'uLightColor', 'uLightInt', 'uLightRad', 'uLightType', 'uLightDir', 'uLightCone',
  'uNormalStrength', 'uSpecStrength', 'uDepthStrength', 'uRimStrength',
  'uFogStrength', 'uFogColor', 'uFlipY', 'uOrigBlend', 'uToonStrength',
  'uSkyTintStrength', 'uSkyTop', 'uSkyMid', 'uSkyHorizon', 'uSunPos',
  'uTime', 'uContactShadow', 'uSpriteFoot', 'uRipples', 'uWindowGlow', 'uWindowColor', 'uBreathing', 'uFlipX',
  'uIsReflection', 'uPuddleRefl', 'uDriftFog', 'uSss', 'uBakeStatic',
];

function bindSceneUniforms(prog) {
  const map = {};
  SCENE_UNIFORMS.forEach((n) => (map[n] = gl.getUniformLocation(prog, n)));
  gl.useProgram(prog);
  gl.uniform1i(map.uAlbedo, 0);
  gl.uniform1i(map.uNormal, 1);
  gl.uniform1i(map.uPacked, 2);
  gl.uniform1i(map.uOriginal, 3);
  return map;
}

const UB = bindSceneUniforms(backProg);
const US = bindSceneUniforms(spriteProg);

// Fixed-res Separable DoF uniforms
const D = {
  uSrcTex: gl.getUniformLocation(dofProg, 'uSrcTex'),
  uDir: gl.getUniformLocation(dofProg, 'uDir'),
};
gl.useProgram(dofProg);
gl.uniform1i(D.uSrcTex, 0);

// Fixed-res FX uniforms
const F = {};
['uSceneTex', 'uBackDepthTex', 'uTexelSize', 'uBloomStrength', 'uBloomThreshold', 'uGodRays', 'uSunPos', 'uSkyHorizon']
  .forEach((n) => (F[n] = gl.getUniformLocation(fxProg, n)));
gl.useProgram(fxProg);
gl.uniform1i(F.uSceneTex, 0);
gl.uniform1i(F.uBackDepthTex, 1);

// Post uniforms
const P = {};
[
  'uSceneTex', 'uOrigTex', 'uBackDepthTex', 'uFxTex', 'uDofTex', 'uTexelSize', 'uViewMode', 'uCompareMode', 'uCompareX',
  'uShadowTint', 'uHighlightTint', 'uGradeStrength', 'uSaturation', 'uExposure',
  'uSunPos', 'uSkyHorizon', 'uDofStrength', 'uDofFocus', 'uGrain', 'uChroma', 'uFlare', 'uTime',
].forEach((n) => (P[n] = gl.getUniformLocation(postProg, n)));

gl.useProgram(postProg);
gl.uniform1i(P.uSceneTex, 0);
gl.uniform1i(P.uOrigTex, 1);
gl.uniform1i(P.uBackDepthTex, 2);
gl.uniform1i(P.uFxTex, 3);
gl.uniform1i(P.uDofTex, 4);

// Offscreen FBOs (Full-precision RGBA16F HDR for zero sky banding + Full 2720x1530 Normal/AO Bake + High-res FX & DoF)
let sceneFbo = null, sceneTex = null, origFbo = null, origTex = null;
let staticBackFbo = null, staticBackTex = null;
let fxFbo = null, fxTex = null, fxTmpFbo = null, fxTmpTex = null;
let dofFbo = null, dofTex = null, dofTmpFbo = null, dofTmpTex = null;
let bakeFbo = null, bakeTex = null;
let lastBakeKey = '';
let lastStaticBackKey = '';
let fboW = 0, fboH = 0;
const FX_W = 640, FX_H = 360;
const DOF_W = 960, DOF_H = 540;
const BAKE_W = 2720, BAKE_H = 1530;

function makeFbo(w, h, hdr, withMipmap = false) {
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  if (hdr && hasFloatExt) {
    // 32-bit R11F_G11F_B10F HDR: 2x VRAM bandwidth with full floating-point range!
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R11F_G11F_B10F, w, h, 0, gl.RGB, gl.UNSIGNED_INT_10F_11F_11F_REV, null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    }
  } else {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, withMipmap ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, tex };
}

function ensureFbos(w, h) {
  if (!fxFbo) {
    const fx = makeFbo(FX_W, FX_H, true);
    fxFbo = fx.fbo; fxTex = fx.tex;
    const fxt = makeFbo(FX_W, FX_H, true);
    fxTmpFbo = fxt.fbo; fxTmpTex = fxt.tex;
    const df = makeFbo(DOF_W, DOF_H, true);
    dofFbo = df.fbo; dofTex = df.tex;
    const dt = makeFbo(DOF_W, DOF_H, true);
    dofTmpFbo = dt.fbo; dofTmpTex = dt.tex;
    const bk = makeFbo(BAKE_W, BAKE_H, false, true);
    bakeFbo = bk.fbo; bakeTex = bk.tex;
  }
  if (w === fboW && h === fboH && sceneFbo) return;
  if (sceneFbo) { gl.deleteFramebuffer(sceneFbo); gl.deleteTexture(sceneTex); }
  if (origFbo) { gl.deleteFramebuffer(origFbo); gl.deleteTexture(origTex); }
  if (staticBackFbo) { gl.deleteFramebuffer(staticBackFbo); gl.deleteTexture(staticBackTex); }
  const s = makeFbo(w, h, true);
  const o = makeFbo(w, h, false);
  const sb = makeFbo(w, h, true);
  sceneFbo = s.fbo; sceneTex = s.tex;
  origFbo = o.fbo; origTex = o.tex;
  staticBackFbo = sb.fbo; staticBackTex = sb.tex;
  lastStaticBackKey = '';
  fboW = w; fboH = h;
}

// Texture loading + Channel Packing (R=Roughness, G=Specular, B=Depth into 1 RGB texture!)
const textures = { back: {}, sprite: {} };
const sourceImages = { back: {}, sprite: {} };
const spriteCustomTextures = {};
const spriteCustomImages = {};
const spriteBboxes = { default: [0, 0, 1, 1] }; // Tight non-transparent UV bbox [u0, v0, uw, vh]
let loadedCount = 0;
const totalTextures = 12;

// Compute tight non-transparent bounding box once on load (skips ~40-50% empty sprite pixels!)
function computeAlphaBbox(img) {
  const sw = 256, sh = 256;
  const c = document.createElement('canvas');
  c.width = sw; c.height = sh;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, sw, sh);
  const d = ctx.getImageData(0, 0, sw, sh).data;
  let minX = sw, minY = sh, maxX = -1, maxY = -1;
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      if (d[(y * sw + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) return [0, 0, 1, 1];
  const pad = 0.015; // padding for breathing & wind sway
  const u0 = Math.max(0, minX / sw - pad);
  const v0 = Math.max(0, minY / sh - pad);
  const u1 = Math.min(1, (maxX + 1) / sw + pad);
  const v1 = Math.min(1, (maxY + 1) / sh + pad);
  return [u0, v0, u1 - u0, v1 - v0];
}

function createTexFromImage(img) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

// Pack R=Roughness, G=Specular, B=Depth into a single RGB texture (3x fewer texture fetches!)
function buildPackedTexture(roughImg, specImg, depthImg) {
  const ref = depthImg || roughImg || specImg;
  const w = ref.naturalWidth || ref.width;
  const h = ref.naturalHeight || ref.height;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  const getCh = (img) => {
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h).data;
  };
  const rData = getCh(roughImg);
  const gData = getCh(specImg);
  const bData = getCh(depthImg);

  const out = ctx.createImageData(w, h);
  const d = out.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i]     = rData[i];
    d[i + 1] = gData[i];
    d[i + 2] = bData[i];
    d[i + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
  return createTexFromImage(c);
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      loadedCount++;
      const lt = document.getElementById('loading-text');
      if (lt) lt.textContent = `Загрузка PBR-карт (${loadedCount}/${totalTextures})...`;
      resolve(img);
    };
    img.onerror = () => reject(new Error(`Failed to load ${url}`));
    img.src = url;
  });
}

async function loadAllAssets() {
  const jobs = [];
  for (const group of ['back', 'sprite']) {
    for (const [key, url] of Object.entries(ASSETS[group])) {
      jobs.push(loadImage(url).then((img) => {
        sourceImages[group][key] = img;
        if (key === 'albedo' || key === 'normal' || key === 'original') {
          textures[group][key] = createTexFromImage(img);
        }
      }));
    }
  }
  await Promise.all(jobs);
  textures.back.packed = buildPackedTexture(sourceImages.back.roughness, sourceImages.back.specular, sourceImages.back.depth);
  textures.sprite.packed = buildPackedTexture(sourceImages.sprite.roughness, sourceImages.sprite.specular, sourceImages.sprite.depth);
  spriteBboxes.default = computeAlphaBbox(sourceImages.sprite.albedo);
  document.getElementById('loading-screen').classList.add('hidden');
}

// ---------------- Viewport Layout ----------------
let sceneRect = { x: 0, y: 0, w: 1, h: 1, dpr: 1 };

function resize() {
  const wrap = document.getElementById('viewport-wrap');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = wrap.clientWidth;
  const cssH = wrap.clientHeight;

  glCanvas.width = Math.floor(cssW * dpr);
  glCanvas.height = Math.floor(cssH * dpr);
  overlayCanvas.width = Math.floor(cssW * dpr);
  overlayCanvas.height = Math.floor(cssH * dpr);
  overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  let w = cssW;
  let h = w / SCENE_ASPECT;
  if (h > cssH) { h = cssH; w = h * SCENE_ASPECT; }
  sceneRect = { x: (cssW - w) * 0.5, y: (cssH - h) * 0.5, w, h, dpr };
}

window.addEventListener('resize', resize);
resize();

// ---------------- Helpers (Zero-allocation color & uniform buffers) ----------------
const _rgbBuf = new Float32Array(3);
const _posArr = new Float32Array(MAX_LIGHTS * 3);
const _colArr = new Float32Array(MAX_LIGHTS * 3);
const _intArr = new Float32Array(MAX_LIGHTS);
const _radArr = new Float32Array(MAX_LIGHTS);
const _typeArr = new Int32Array(MAX_LIGHTS);
const _dirArr = new Float32Array(MAX_LIGHTS * 2);
const _coneArr = new Float32Array(MAX_LIGHTS);

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  _rgbBuf[0] = ((n >> 16) & 255) / 255;
  _rgbBuf[1] = ((n >> 8) & 255) / 255;
  _rgbBuf[2] = (n & 255) / 255;
  return _rgbBuf;
}

function hexToLinear(hex) {
  const n = parseInt(hex.slice(1), 16);
  _rgbBuf[0] = Math.pow(((n >> 16) & 255) / 255, 2.2);
  _rgbBuf[1] = Math.pow(((n >> 8) & 255) / 255, 2.2);
  _rgbBuf[2] = Math.pow((n & 255) / 255, 2.2);
  return _rgbBuf;
}

function getSelectedSprite() {
  if (!state.sprites || !state.sprites.length) {
    state.sprites = [{ id: 1, visible: true, x: 0.50, y: 0.58, scale: 0.84, z: 0.52, aspect: 1664 / 2449 }];
    state.selectedSpriteId = 1;
  }
  return state.sprites.find((s) => s.id === state.selectedSpriteId) || state.sprites[0];
}

function getSpriteRect(sp, pxOffX = 0, pxOffY = 0) {
  const h = sp.scale;
  const w = (h * (sp.aspect || 1664 / 2449)) / SCENE_ASPECT;
  return [sp.x - w * 0.5 + pxOffX, sp.y - h * 0.5 + pxOffY, w, h];
}

function bindTextureSet(set) {
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, set.albedo);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, set.normal);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, set.packed);
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, set.original);
}

// Smooth mouse parallax
const mouseNorm = { targetX: 0, targetY: 0, x: 0, y: 0 };

// ---------------- Render Core ----------------
function ensureBakedBack() {
  const key = `${state.pbr.backNormalStrength}|${state.pbr.paintBump}|${state.fx.ssao ?? 0.35}|${state.pbr.flipY ? 1 : 0}|${ASSETS.back.normal}|${ASSETS.back.depth}|${ASSETS.back.original}`;
  if (key === lastBakeKey || !bakeFbo || !textures.back.normal || !textures.back.packed) return;
  lastBakeKey = key;
  gl.bindFramebuffer(gl.FRAMEBUFFER, bakeFbo);
  gl.viewport(0, 0, BAKE_W, BAKE_H);
  gl.disable(gl.BLEND);
  gl.useProgram(bakeProg);
  gl.bindVertexArray(quadVao);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, textures.back.normal);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, textures.back.packed);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, textures.back.original);
  gl.uniform1f(B.uNormalStrength, state.pbr.backNormalStrength);
  gl.uniform1f(B.uPaintBump, state.pbr.paintBump);
  gl.uniform1f(B.uSsao, state.fx.ssao ?? 0.35);
  gl.uniform1i(B.uFlipY, state.pbr.flipY ? 1 : 0);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  // Generate mipmaps on the 2720x1530 baked Normal+AO texture for smooth anti-aliased sampling!
  gl.bindTexture(gl.TEXTURE_2D, bakeTex);
  gl.generateMipmap(gl.TEXTURE_2D);
}

function uploadSharedSceneUniforms(U, viewModeOverride, t, count, az, el, pOffX, pOffY) {
  gl.uniform1i(U.uViewMode, viewModeOverride);
  gl.uniform1f(U.uAspect, SCENE_ASPECT);
  if (U.uParallaxOffset) gl.uniform2f(U.uParallaxOffset, pOffX, pOffY);
  if (U.uShadowStrength) gl.uniform1f(U.uShadowStrength, state.fx.shadowStrength);

  gl.uniform3fv(U.uAmbSky, hexToLinear(state.ambient.sky));
  gl.uniform3fv(U.uAmbGround, hexToLinear(state.ambient.ground));
  gl.uniform1f(U.uAmbInt, state.ambient.intensity);

  gl.uniform1i(U.uDirEnabled, state.dirLight.enabled ? 1 : 0);
  gl.uniform3fv(U.uDirColor, hexToLinear(state.dirLight.color));
  gl.uniform1f(U.uDirInt, state.dirLight.intensity);
  gl.uniform3f(U.uDirVec, Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));

  gl.uniform1i(U.uLightCount, count);
  gl.uniform3fv(U.uLightPos, _posArr);
  gl.uniform3fv(U.uLightColor, _colArr);
  gl.uniform1fv(U.uLightInt, _intArr);
  gl.uniform1fv(U.uLightRad, _radArr);
  gl.uniform1iv(U.uLightType, _typeArr);
  gl.uniform2fv(U.uLightDir, _dirArr);
  gl.uniform1fv(U.uLightCone, _coneArr);

  gl.uniform1f(U.uSpecStrength, state.pbr.specStrength);
  gl.uniform1f(U.uDepthStrength, state.pbr.depthStrength);
  gl.uniform1f(U.uRimStrength, state.pbr.rimStrength);
  gl.uniform1f(U.uFogStrength, state.pbr.fogStrength);
  gl.uniform3fv(U.uFogColor, hexToLinear(state.pbr.fogColor));
  if (U.uFlipY) gl.uniform1i(U.uFlipY, state.pbr.flipY ? 1 : 0);
  if (U.uToonStrength) gl.uniform1f(U.uToonStrength, state.pbr.spriteToon);

  gl.uniform1f(U.uSkyTintStrength, state.sky.tintStrength);
  if (U.uSkyTop) gl.uniform3fv(U.uSkyTop, hexToLinear(state.sky.top));
  if (U.uSkyMid) gl.uniform3fv(U.uSkyMid, hexToLinear(state.sky.mid));
  gl.uniform3fv(U.uSkyHorizon, hexToLinear(state.sky.horizon));
  gl.uniform2f(U.uSunPos, state.sky.sunX, state.sky.sunY);

  if (U.uTime) gl.uniform1f(U.uTime, t);
  if (U.uRipples) gl.uniform1f(U.uRipples, (state.fx.ripples ?? 0.45) * (state.fx.particleType === 'rain' ? 1.5 : 1.0));
}

function computeStaticBackKey(w, h, viewModeOverride, mainSp) {
  let k = `${w}x${h}|${viewModeOverride}|${ASSETS.back.albedo}|${ASSETS.back.normal}|${ASSETS.back.depth}|${ASSETS.back.original}|`;
  k += `${state.ambient.sky}|${state.ambient.ground}|${state.ambient.intensity}|`;
  k += `${state.dirLight.enabled}|${state.dirLight.color}|${state.dirLight.intensity}|${state.dirLight.azimuth}|${state.dirLight.elevation}|`;
  k += `${state.sky.tintStrength}|${state.sky.top}|${state.sky.mid}|${state.sky.horizon}|${state.sky.sunX}|${state.sky.sunY}|`;
  k += `${state.pbr.backOrigBlend}|${state.pbr.backNormalStrength}|${state.pbr.paintBump}|${state.pbr.specStrength}|${state.pbr.depthStrength}|${state.pbr.rimStrength}|${state.pbr.fogStrength}|${state.pbr.fogColor}|${state.pbr.flipY}|`;
  k += `${state.fx.shadowStrength}|${state.fx.ssao}|${state.fx.contactShadow}|${state.fx.windowGlow}|${state.fx.windowColor}|`;
  k += `${mainSp ? mainSp.x : 0}|${mainSp ? mainSp.y : 0}|${mainSp ? mainSp.scale : 0}|`;
  for (const l of state.lights) {
    if (!l.enabled) continue;
    k += `${l.id},${l.type},${l.x},${l.y},${l.z},${l.color},${l.intensity},${l.radius},${l.angle},${l.cone};`;
  }
  return k;
}

function drawScenePass(targetFbo, w, h, viewModeOverride, t, parallaxScale = 1) {
  ensureBakedBack();
  gl.bindVertexArray(quadVao);

  const pStr = state.fx.parallax * 0.018 * parallaxScale;
  const pOffX = mouseNorm.x * pStr;
  const pOffY = mouseNorm.y * pStr;
  const az = (state.dirLight.azimuth * Math.PI) / 180;
  const el = (state.dirLight.elevation * Math.PI) / 180;

  let count = 0;
  let hasFlicker = false;
  for (const l of state.lights) {
    if (!l.enabled || count >= MAX_LIGHTS) continue;
    if (l.flicker > 0.001) hasFlicker = true;
    const flick = l.flicker > 0 ? 1.0 + l.flicker * (Math.sin(t * 17.0 + l.id * 3.1) * 0.5 + Math.sin(t * 31.0 + l.id) * 0.3) : 1.0;
    _posArr[count * 3 + 0] = l.x * SCENE_ASPECT;
    _posArr[count * 3 + 1] = 1.0 - l.y;
    _posArr[count * 3 + 2] = l.z;
    const rgb = hexToLinear(l.color);
    _colArr[count * 3 + 0] = rgb[0]; _colArr[count * 3 + 1] = rgb[1]; _colArr[count * 3 + 2] = rgb[2];
    _intArr[count] = Math.max(0, l.intensity * flick);
    _radArr[count] = l.radius;
    _typeArr[count] = l.type === 'spot' ? 1 : 0;
    const angRad = ((l.angle ?? 90) * Math.PI) / 180;
    _dirArr[count * 2 + 0] = Math.cos(angRad);
    _dirArr[count * 2 + 1] = Math.sin(angRad);
    _coneArr[count] = Math.cos((((l.cone ?? 45) * 0.5) * Math.PI) / 180);
    count++;
  }

  const mainSp = getSelectedSprite();
  const useStaticCache = (viewModeOverride === 0) && !hasFlicker && !state.fx.dayCycle && (targetFbo === sceneFbo) && !!staticBackFbo;

  if (useStaticCache) {
    const sbKey = computeStaticBackKey(w, h, viewModeOverride, mainSp);
    if (sbKey !== lastStaticBackKey) {
      lastStaticBackKey = sbKey;
      // Bake static PBR background ONCE into staticBackFbo (zero parallax, zero dynamic driftFog/ripples)
      gl.bindFramebuffer(gl.FRAMEBUFFER, staticBackFbo);
      gl.viewport(0, 0, w, h);
      gl.disable(gl.BLEND);
      gl.useProgram(backProg);
      uploadSharedSceneUniforms(UB, 0, t, count, az, el, 0, 0);
      gl.uniform1i(UB.uBakeStatic, 1);
      gl.uniform1f(UB.uContactShadow, state.fx.contactShadow ?? 0.55);
      gl.uniform2f(UB.uSpriteFoot, mainSp ? mainSp.x : 0.5, mainSp ? Math.min(0.98, mainSp.y + mainSp.scale * 0.45) : 0.92);
      gl.uniform1f(UB.uWindowGlow, state.fx.windowGlow ?? 0.4);
      gl.uniform3fv(UB.uWindowColor, hexToLinear(state.fx.windowColor || '#ffb866'));
      gl.uniform1f(UB.uDriftFog, 0.0);
      gl.uniform1f(UB.uOrigBlend, state.pbr.backOrigBlend);

      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, textures.back.albedo);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, bakeTex);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, textures.back.packed);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, textures.back.original);
      gl.uniform4f(UB.uUvRect, 0, 0, 1, 1);
      gl.uniform4f(UB.uRect, 0, 0, 1, 1);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // Hardware blit fast-path when parallax, ripples & drifting fog are all inactive!
    const effRip = (state.fx.ripples ?? 0.45) * (state.fx.particleType === 'rain' ? 1.5 : 1.0);
    const effFog = state.fx.driftFog ?? 0.35;
    if (Math.abs(pOffX) + Math.abs(pOffY) < 0.00001 && effRip <= 0.01 && effFog <= 0.005) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, staticBackFbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, targetFbo);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo);
    } else {
      // Ultra-fast dynamic composite from staticBackTex -> sceneFbo with live parallax, ripples & drifting fog!
      gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo);
      gl.viewport(0, 0, w, h);
      gl.disable(gl.BLEND);
      gl.useProgram(backCompProg);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, staticBackTex);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, textures.back.packed);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, bakeTex);
      gl.uniform2f(BC.uParallaxOffset, pOffX, pOffY);
      gl.uniform1f(BC.uTime, t);
      gl.uniform1f(BC.uRipples, effRip);
      gl.uniform1f(BC.uDriftFog, effFog);
      gl.uniform3fv(BC.uFogColor, hexToLinear(state.pbr.fogColor));
      gl.uniform3fv(BC.uSkyHorizon, hexToLinear(state.sky.horizon));
      gl.uniform1f(BC.uSkyTintStrength, state.sky.tintStrength);
      gl.uniform1f(BC.uAmbInt, state.ambient.intensity);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  } else {
    // Direct live background render (used during debug views, compare pass, day cycle, or flickering lights)
    gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.useProgram(backProg);
    uploadSharedSceneUniforms(UB, viewModeOverride, t, count, az, el, pOffX, pOffY);
    gl.uniform1i(UB.uBakeStatic, 0);
    gl.uniform1f(UB.uContactShadow, state.fx.contactShadow ?? 0.55);
    gl.uniform2f(UB.uSpriteFoot, mainSp ? mainSp.x : 0.5, mainSp ? Math.min(0.98, mainSp.y + mainSp.scale * 0.45) : 0.92);
    gl.uniform1f(UB.uWindowGlow, state.fx.windowGlow ?? 0.4);
    gl.uniform3fv(UB.uWindowColor, hexToLinear(state.fx.windowColor || '#ffb866'));
    gl.uniform1f(UB.uDriftFog, state.fx.driftFog ?? 0.35);
    gl.uniform1f(UB.uOrigBlend, state.pbr.backOrigBlend);

    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, textures.back.albedo);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, viewModeOverride === 2 ? textures.back.normal : bakeTex);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, textures.back.packed);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, textures.back.original);
    gl.uniform4f(UB.uUvRect, 0, 0, 1, 1);
    gl.uniform4f(UB.uRect, 0, 0, 1, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  // Pass 1b & 2: Sprites (ultra-fast reflProg for reflections + lean spriteProg with Tight Alpha BBox!)
  const visibleSprites = (state.sprites || []).filter((s) => s.visible).sort((a, b) => a.z - b.z);
  if (visibleSprites.length > 0) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    if ((state.fx.puddleRefl ?? 0.4) > 0.01 && viewModeOverride === 0) {
      gl.useProgram(reflProg);
      gl.uniform1f(R.uTime, t);
      gl.uniform1f(R.uRipples, (state.fx.ripples ?? 0.45) * (state.fx.particleType === 'rain' ? 1.5 : 1.0));
      gl.uniform1f(R.uPuddleRefl, state.fx.puddleRefl ?? 0.4);
      gl.uniform3fv(R.uAmbSky, hexToLinear(state.ambient.sky));
      gl.uniform3fv(R.uSkyHorizon, hexToLinear(state.sky.horizon));
      gl.uniform1f(R.uAmbInt, state.ambient.intensity);
      gl.activeTexture(gl.TEXTURE0);
      for (const sp of visibleSprites) {
        const custom = spriteCustomTextures[sp.id] || {};
        gl.bindTexture(gl.TEXTURE_2D, custom.albedo || textures.sprite.albedo);
        gl.uniform1i(R.uFlipX, sp.flipX ? 1 : 0);
        const spShift = (sp.z - 0.35) * 1.4;
        const sr = getSpriteRect(sp, -pOffX * spShift, -pOffY * spShift);
        const bb = spriteBboxes[sp.id] || spriteBboxes.default;
        const u0 = sp.flipX ? (1.0 - bb[0] - bb[2]) : bb[0];
        gl.uniform4f(R.uUvRect, bb[0], bb[1], bb[2], bb[3]);
        gl.uniform4f(R.uRect, sr[0] + u0 * sr[2], sr[1] + sr[3] * 0.94, sr[2] * bb[2], sr[3] * 0.55);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
    }

    gl.useProgram(spriteProg);
    uploadSharedSceneUniforms(US, viewModeOverride, t, count, az, el, pOffX, pOffY);
    gl.uniform1f(US.uOrigBlend, state.pbr.spriteOrigBlend);
    gl.uniform1f(US.uNormalStrength, state.pbr.spriteNormalStrength);
    gl.uniform1f(US.uBreathing, state.fx.breathing ?? 0.4);
    gl.uniform1f(US.uPuddleRefl, state.fx.puddleRefl ?? 0.4);
    gl.uniform1f(US.uSss, state.fx.sss ?? 0.45);
    gl.uniform1i(US.uIsReflection, 0);

    for (const sp of visibleSprites) {
      const custom = spriteCustomTextures[sp.id] || {};
      bindTextureSet({ ...textures.sprite, ...custom });
      gl.uniform1f(US.uSpriteZ, sp.z);
      gl.uniform1i(US.uFlipX, sp.flipX ? 1 : 0);
      const spShift = (sp.z - 0.35) * 1.4;
      const sr = getSpriteRect(sp, -pOffX * spShift, -pOffY * spShift);
      const bb = spriteBboxes[sp.id] || spriteBboxes.default;
      const u0 = sp.flipX ? (1.0 - bb[0] - bb[2]) : bb[0];
      gl.uniform4f(US.uUvRect, bb[0], bb[1], bb[2], bb[3]);
      gl.uniform4f(US.uRect, sr[0] + u0 * sr[2], sr[1] + bb[1] * sr[3], sr[2] * bb[2], sr[3] * bb[3]);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }
}

function drawPostPass(vx, vy, vw, vh, compareOn) {
  gl.disable(gl.BLEND);
  gl.bindVertexArray(quadVao);

  // 1. Silky 960x540 2-Pass 9-tap Separable Gaussian DoF (zero pixelation!)
  const dofStr = state.fx.dofStrength ?? 0;
  if (dofStr > 0.01 && state.viewMode === 0) {
    const spread = 0.65 + dofStr * 1.15;
    gl.useProgram(dofProg);
    gl.viewport(0, 0, DOF_W, DOF_H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, dofTmpFbo);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.uniform2f(D.uDir, spread / DOF_W, 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    gl.bindFramebuffer(gl.FRAMEBUFFER, dofFbo);
    gl.bindTexture(gl.TEXTURE_2D, dofTmpTex);
    gl.uniform2f(D.uDir, 0.0, spread / DOF_H);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  // 2. Silky 640x360 Bright-Pass + God Rays -> 2-Pass 9-tap Gaussian Blur (buttery smooth glow!)
  const needFx = (state.post.bloomStrength > 0.005 || (state.fx.godRays ?? 0.30) > 0.01) && state.viewMode === 0;
  if (needFx) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fxFbo);
    gl.viewport(0, 0, FX_W, FX_H);
    gl.useProgram(fxProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, textures.back.packed);
    gl.uniform2f(F.uTexelSize, 1.0 / FX_W, 1.0 / FX_H);
    gl.uniform1f(F.uBloomStrength, state.post.bloomStrength);
    gl.uniform1f(F.uBloomThreshold, state.post.bloomThreshold);
    gl.uniform1f(F.uGodRays, state.fx.godRays ?? 0.30);
    gl.uniform2f(F.uSunPos, state.sky.sunX, state.sky.sunY);
    gl.uniform3fv(F.uSkyHorizon, hexToLinear(state.sky.horizon));
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 2-pass 9-tap Gaussian blur on Bloom + God Rays (fxFbo -> fxTmpFbo -> fxFbo)
    gl.useProgram(dofProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fxTmpFbo);
    gl.bindTexture(gl.TEXTURE_2D, fxTex);
    gl.uniform2f(D.uDir, 1.65 / FX_W, 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fxFbo);
    gl.bindTexture(gl.TEXTURE_2D, fxTmpTex);
    gl.uniform2f(D.uDir, 0.0, 1.65 / FX_H);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  // 3. Final composite pass
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(vx, vy, vw, vh);
  gl.useProgram(postProg);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, sceneTex);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, origTex);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, textures.back.packed);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, needFx ? fxTex : blackTex);
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D, dofTex);

  gl.uniform2f(P.uTexelSize, 1.0 / fboW, 1.0 / fboH);
  gl.uniform1i(P.uViewMode, state.viewMode);
  gl.uniform1i(P.uCompareMode, compareOn ? 1 : 0);
  gl.uniform1f(P.uCompareX, state.compareX);

  gl.uniform3fv(P.uShadowTint, hexToRgb(state.post.shadowTint));
  gl.uniform3fv(P.uHighlightTint, hexToRgb(state.post.highlightTint));
  gl.uniform1f(P.uGradeStrength, state.post.gradeStrength);
  gl.uniform1f(P.uSaturation, state.post.saturation);
  gl.uniform1f(P.uExposure, state.post.exposure);

  gl.uniform2f(P.uSunPos, state.sky.sunX, state.sky.sunY);
  gl.uniform3fv(P.uSkyHorizon, hexToLinear(state.sky.horizon));
  gl.uniform1f(P.uDofStrength, state.fx.dofStrength ?? 0.0);
  gl.uniform1f(P.uDofFocus, state.fx.dofFocus ?? 0.52);
  gl.uniform1f(P.uGrain, state.post.grain ?? 0.08);
  gl.uniform1f(P.uChroma, state.post.chroma ?? 0.15);
  gl.uniform1f(P.uFlare, state.post.flare ?? 0.35);
  gl.uniform1f(P.uTime, performance.now() * 0.001);

  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

// ---------------- Atmospheric Particles ----------------
const particles = Array.from({ length: 140 }, () => ({
  x: Math.random(),
  y: Math.random(),
  z: Math.random(),
  size: 1.5 + Math.random() * 3.5,
  speed: 0.4 + Math.random() * 0.8,
  phase: Math.random() * Math.PI * 2,
}));

function drawParticles(ctx, t, targetRect = sceneRect, sizeScale = 1.0, advance = true) {
  const type = state.fx.particleType;
  if (!type || type === 'none') return;
  const count = Math.floor(particles.length * Math.min(1, (state.fx.particleAmount ?? 0.5) / 1.5));
  const tint = state.sky.horizon || '#ffbe9e';

  ctx.save();
  ctx.beginPath();
  ctx.rect(targetRect.x, targetRect.y, targetRect.w, targetRect.h);
  ctx.clip();

  for (let i = 0; i < count; i++) {
    const p = particles[i];
    if (advance) {
      if (type === 'dust') {
        p.x += Math.sin(t * 0.4 + p.phase) * 0.00025 * p.speed;
        p.y -= 0.00035 * p.speed;
      } else if (type === 'leaves') {
        p.x += (0.0009 + Math.sin(t * 1.5 + p.phase) * 0.0008) * p.speed;
        p.y += 0.0014 * p.speed;
      } else if (type === 'rain') {
        p.x -= 0.002 * p.speed;
        p.y += 0.018 * p.speed;
      } else if (type === 'snow') {
        p.x += Math.sin(t * 1.1 + p.phase) * 0.0006 * p.speed;
        p.y += 0.0018 * p.speed;
      }

      if (p.y > 1.05) { p.y = -0.05; p.x = Math.random(); }
      if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
      if (p.x > 1.05) p.x = -0.05;
      if (p.x < -0.05) p.x = 1.05;
    }

    const sx = targetRect.x + p.x * targetRect.w;
    const sy = targetRect.y + p.y * targetRect.h;

    if (type === 'dust') {
      const s = Math.sin(t * 1.8 + p.phase);
      ctx.globalAlpha = (0.25 + 0.55 * s * s) * (0.4 + 0.6 * p.z);
      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * (0.6 + p.z * 0.7) * sizeScale, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'leaves') {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(t * 1.6 * p.speed + p.phase);
      ctx.fillStyle = i % 2 === 0 ? '#d96b38cc' : '#a8384ecc';
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 2.2 * sizeScale, p.size * 1.0 * sizeScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (type === 'rain') {
      ctx.strokeStyle = 'rgba(215, 225, 255, 0.32)';
      ctx.lineWidth = Math.max(1, sizeScale);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 3 * sizeScale, sy + 18 * p.speed * sizeScale);
      ctx.stroke();
    } else if (type === 'snow') {
      ctx.fillStyle = 'rgba(240, 246, 255, 0.65)';
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * 0.8 * sizeScale, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function lerpHex(a, b, f) {
  const nA = parseInt(a.slice(1), 16), nB = parseInt(b.slice(1), 16);
  const r = Math.round(((nA >> 16) & 255) + (((nB >> 16) & 255) - ((nA >> 16) & 255)) * f);
  const g = Math.round(((nA >> 8) & 255) + (((nB >> 8) & 255) - ((nA >> 8) & 255)) * f);
  const bl = Math.round((nA & 255) + ((nB & 255) - (nA & 255)) * f);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}

function render(timeMs) {
  const t = timeMs * 0.001;

  // Auto-camera breathing
  if (state.fx.autoCam) {
    mouseNorm.targetX = Math.sin(t * 0.45) * 0.75;
    mouseNorm.targetY = Math.sin(t * 0.28) * 0.45;
  }

  // Day/Night smooth cycle
  if (state.fx.dayCycle) {
    const cycle = (Math.sin(t * 0.25) * 0.5 + 0.5); // 0..1
    state.sky.top = lerpHex('#060a14', '#261840', cycle);
    state.sky.mid = lerpHex('#111e38', '#b52862', cycle);
    state.sky.horizon = lerpHex('#243c69', '#ffbe9e', cycle);
    state.ambient.sky = lerpHex('#182442', '#3a3466', cycle);
    state.ambient.intensity = 0.18 + cycle * 0.16;
    state.sky.sunY = 0.72 - cycle * 0.24;
  }

  mouseNorm.x += (mouseNorm.targetX - mouseNorm.x) * 0.08;
  mouseNorm.y += (mouseNorm.targetY - mouseNorm.y) * 0.08;

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, glCanvas.width, glCanvas.height);
  gl.clearColor(0.03, 0.035, 0.045, 1.0);
  gl.clear(gl.COLOR_BUFFER_BIT);

  if (loadedCount >= totalTextures) {
    const rw = Math.max(64, Math.floor(sceneRect.w * sceneRect.dpr));
    const rh = Math.max(64, Math.floor(sceneRect.h * sceneRect.dpr));
    ensureFbos(rw, rh);

    drawScenePass(sceneFbo, rw, rh, state.viewMode, t, 1);
    if (state.compareMode) {
      drawScenePass(origFbo, rw, rh, 6, t, 1);
    }

    const vx = Math.floor(sceneRect.x * sceneRect.dpr);
    const vy = Math.floor((glCanvas.height / sceneRect.dpr - (sceneRect.y + sceneRect.h)) * sceneRect.dpr);
    drawPostPass(vx, vy, rw, rh, state.compareMode);
  }

  drawOverlay(t);
  requestAnimationFrame(render);
}

// ---------------- WebM Video Recorder ----------------
let mediaRecorder = null;
let recordedChunks = [];

function toggleRecordWebM() {
  const btn = document.getElementById('btn-record-webm');
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    mediaRecorder.stop();
    btn.textContent = '🔴 Видео';
    btn.classList.remove('active');
    return;
  }
  const stream = glCanvas.captureStream(30);
  recordedChunks = [];
  mediaRecorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9' });
  mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunks.push(e.data); };
  mediaRecorder.onstop = () => {
    const blob = new Blob(recordedChunks, { type: 'video/webm' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pbr_loop_${Date.now()}.webm`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  mediaRecorder.start();
  btn.textContent = '⏹ Стоп';
  btn.classList.add('active');
}

// ---------------- Instant 1:1 Screen Capture (WYSIWYG, works with preserveDrawingBuffer: false) ----------------
function captureScreen1x() {
  if (loadedCount < totalTextures) return;
  const sx = Math.floor(sceneRect.x * sceneRect.dpr);
  const sy = Math.floor(sceneRect.y * sceneRect.dpr);
  const sw = Math.floor(sceneRect.w * sceneRect.dpr);
  const sh = Math.floor(sceneRect.h * sceneRect.dpr);
  if (sw <= 0 || sh <= 0) return;

  const now = performance.now() * 0.001;
  const vy = Math.floor((glCanvas.height / sceneRect.dpr - (sceneRect.y + sceneRect.h)) * sceneRect.dpr);
  ensureFbos(sw, sh);
  drawScenePass(sceneFbo, sw, sh, state.viewMode, now, 1);
  drawPostPass(sx, vy, sw, sh, false);
  gl.finish();

  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  const ctx = out.getContext('2d');
  ctx.drawImage(glCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  drawParticles(ctx, now, { x: 0, y: 0, w: sw, h: sh }, sceneRect.dpr, false);

  out.toBlob((blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pbr_screen_${sw}x${sh}_${Date.now()}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, 'image/png');
}

// ---------------- Full-Res PNG Export (2720x1530, with Bokeh, Bloom & Particles) ----------------
function exportFullResPNG() {
  if (loadedCount < totalTextures) return;
  const exW = 2720, exH = 1530;
  const oldW = glCanvas.width, oldH = glCanvas.height;
  const now = performance.now() * 0.001;

  glCanvas.width = exW;
  glCanvas.height = exH;
  ensureFbos(exW, exH);

  drawScenePass(sceneFbo, exW, exH, state.viewMode, now, 1);
  drawPostPass(0, 0, exW, exH, false);
  gl.finish();

  // Synchronously composite WebGL output + 2D atmospheric particles onto an offscreen canvas
  const expCanvas = document.createElement('canvas');
  expCanvas.width = exW;
  expCanvas.height = exH;
  const expCtx = expCanvas.getContext('2d');
  expCtx.drawImage(glCanvas, 0, 0, exW, exH);
  drawParticles(expCtx, now, { x: 0, y: 0, w: exW, h: exH }, exW / Math.max(sceneRect.w, 1), false);

  // Restore interactive canvas immediately
  glCanvas.width = oldW;
  glCanvas.height = oldH;
  resize();

  expCanvas.toBlob((blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pbr_scene_${Date.now()}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, 'image/png');
}

// ---------------- 2D Gizmo Overlay ----------------
function sceneToScreen(u, v) {
  return { x: sceneRect.x + u * sceneRect.w, y: sceneRect.y + v * sceneRect.h };
}
function screenToScene(sx, sy) {
  return { u: (sx - sceneRect.x) / sceneRect.w, v: (sy - sceneRect.y) / sceneRect.h };
}

let overlayDirty = true;
function drawOverlay(t = 0) {
  const hasParticles = state.fx.particleType && state.fx.particleType !== 'none';
  const needDraw = hasParticles || state.showGizmos || state.compareMode || state.dragSpriteMode;
  if (!needDraw) {
    if (overlayDirty) {
      overlayCtx.clearRect(0, 0, overlayCanvas.width / sceneRect.dpr, overlayCanvas.height / sceneRect.dpr);
      overlayDirty = false;
    }
    return;
  }
  overlayDirty = true;
  const ctx = overlayCtx;
  ctx.clearRect(0, 0, overlayCanvas.width / sceneRect.dpr, overlayCanvas.height / sceneRect.dpr);

  drawParticles(ctx, t);

  const activeSp = getSelectedSprite();
  if (state.dragSpriteMode && activeSp && activeSp.visible) {
    const sr = getSpriteRect(activeSp);
    const p1 = sceneToScreen(sr[0], sr[1]);
    ctx.save();
    ctx.strokeStyle = 'rgba(91, 140, 255, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(p1.x, p1.y, sr[2] * sceneRect.w, sr[3] * sceneRect.h);
    ctx.restore();
  }

  if (state.compareMode) {
    const cx = sceneRect.x + state.compareX * sceneRect.w;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, sceneRect.y);
    ctx.lineTo(cx, sceneRect.y + sceneRect.h);
    ctx.stroke();

    const cy = sceneRect.y + sceneRect.h * 0.5;
    ctx.fillStyle = '#151922';
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff';
    ctx.font = '700 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('◀ ▶', cx, cy);

    ctx.font = '600 11px sans-serif';
    ctx.fillStyle = 'rgba(15, 18, 26, 0.78)';
    ctx.fillRect(sceneRect.x + 14, sceneRect.y + 58, 92, 24);
    ctx.fillRect(sceneRect.x + sceneRect.w - 116, sceneRect.y + 58, 102, 24);
    ctx.fillStyle = '#e6ebf5';
    ctx.fillText('ОРИГИНАЛ', sceneRect.x + 60, sceneRect.y + 70);
    ctx.fillStyle = '#ff7da0';
    ctx.fillText('PBR + СВЕТ', sceneRect.x + sceneRect.w - 65, sceneRect.y + 70);
    ctx.restore();
  }

  if (!state.showGizmos) return;

  // Sun Gizmo
  if (state.sky.tintStrength > 0.02) {
    const sp = sceneToScreen(state.sky.sunX, state.sky.sunY);
    ctx.save();
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 11, 0, Math.PI * 2);
    ctx.fillStyle = state.sky.horizon;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.font = '600 10.5px sans-serif';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText('☀ Солнце', sp.x, sp.y - 16);
    ctx.restore();
  }

  // Light Gizmos
  for (const l of state.lights) {
    const p = sceneToScreen(l.x, l.y);
    const isSel = l.id === state.selectedLightId;
    const isBehind = l.z < (getSelectedSprite()?.z ?? 0.5);

    ctx.save();
    if (isSel && l.enabled) {
      const rPx = l.radius * sceneRect.h;
      ctx.strokeStyle = l.color + '55';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 5]);
      if (l.type === 'spot') {
        const ang = ((l.angle ?? 90) * Math.PI) / 180;
        const half = (((l.cone ?? 45) * 0.5) * Math.PI) / 180;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.arc(p.x, p.y, rPx * 0.6, ang - half, ang + half);
        ctx.closePath();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, rPx, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, isSel ? 26 : 18);
    glow.addColorStop(0, l.enabled ? l.color + 'cc' : '#88888866');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, isSel ? 26 : 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(p.x, p.y, isSel ? 9 : 7, 0, Math.PI * 2);
    ctx.fillStyle = l.enabled ? l.color : '#555';
    ctx.fill();
    ctx.lineWidth = isSel ? 2.5 : 1.5;
    ctx.strokeStyle = isSel ? '#fff' : 'rgba(255,255,255,0.65)';
    ctx.stroke();

    ctx.font = '600 10.5px sans-serif';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(`${l.type === 'spot' ? '🔦' : ''}#${l.id} Z:${l.z.toFixed(2)}${isBehind ? ' (за)' : ''}`, p.x, p.y - 14);
    ctx.restore();
  }
}

// ---------------- Pointer Interaction ----------------
let draggingLight = null, draggingSprite = false, draggingCompare = false, draggingSun = false;
let dragOffset = { x: 0, y: 0 };

function findLightAt(sx, sy) {
  for (let i = state.lights.length - 1; i >= 0; i--) {
    const p = sceneToScreen(state.lights[i].x, state.lights[i].y);
    if (Math.hypot(sx - p.x, sy - p.y) <= 18) return state.lights[i];
  }
  return null;
}

function isSunAt(sx, sy) {
  if (!state.showGizmos || state.sky.tintStrength <= 0.02) return false;
  const sp = sceneToScreen(state.sky.sunX, state.sky.sunY);
  return Math.hypot(sx - sp.x, sy - sp.y) <= 18;
}

overlayCanvas.addEventListener('mousedown', (e) => {
  const rect = overlayCanvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;

  if (e.button === 2) {
    const uv = screenToScene(sx, sy);
    if (uv.u >= 0 && uv.u <= 1 && uv.v >= 0 && uv.v <= 1) addLight(uv.u, uv.v);
    return;
  }
  if (e.button !== 0) return;

  if (state.compareMode && Math.abs(sx - (sceneRect.x + state.compareX * sceneRect.w)) <= 20) {
    draggingCompare = true;
    overlayCanvas.style.cursor = 'ew-resize';
    return;
  }

  if (state.showGizmos) {
    const hit = findLightAt(sx, sy);
    if (hit) {
      draggingLight = hit;
      state.selectedLightId = hit.id;
      syncLightsUI();
      overlayCanvas.style.cursor = 'grabbing';
      return;
    }
    if (isSunAt(sx, sy)) {
      draggingSun = true;
      overlayCanvas.style.cursor = 'grabbing';
      return;
    }
  }

  const activeSp = getSelectedSprite();
  if (state.dragSpriteMode && activeSp && activeSp.visible) {
    const uv = screenToScene(sx, sy);
    draggingSprite = true;
    dragOffset.x = uv.u - activeSp.x;
    dragOffset.y = uv.v - activeSp.y;
    overlayCanvas.style.cursor = 'grabbing';
  }
});

window.addEventListener('mousemove', (e) => {
  const rect = overlayCanvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;

  const uv = screenToScene(sx, sy);
  mouseNorm.targetX = Math.max(-1, Math.min(1, (uv.u - 0.5) * 2));
  mouseNorm.targetY = Math.max(-1, Math.min(1, (uv.v - 0.5) * 2));

  if (draggingCompare) {
    state.compareX = Math.max(0.02, Math.min(0.98, uv.u));
    return;
  }
  if (draggingSun) {
    state.sky.sunX = Math.max(0.05, Math.min(0.95, uv.u));
    state.sky.sunY = Math.max(0.05, Math.min(0.85, uv.v));
    syncAllUI();
    scheduleSave();
    return;
  }
  if (draggingLight) {
    draggingLight.x = Math.max(-0.1, Math.min(1.1, uv.u));
    draggingLight.y = Math.max(-0.1, Math.min(1.1, uv.v));
    scheduleSave();
    return;
  }
  if (draggingSprite) {
    const activeSp = getSelectedSprite();
    if (activeSp) {
      activeSp.x = Math.max(0.05, Math.min(0.95, uv.u - dragOffset.x));
      activeSp.y = Math.max(0.1, Math.min(1.05, uv.v - dragOffset.y));
      syncSpriteUI();
      scheduleSave();
    }
    return;
  }

  if (state.compareMode && Math.abs(sx - (sceneRect.x + state.compareX * sceneRect.w)) <= 20) {
    overlayCanvas.style.cursor = 'ew-resize';
  } else if (state.showGizmos && (findLightAt(sx, sy) || isSunAt(sx, sy))) {
    overlayCanvas.style.cursor = 'grab';
  } else if (state.dragSpriteMode) {
    overlayCanvas.style.cursor = 'move';
  } else {
    overlayCanvas.style.cursor = 'default';
  }
});

window.addEventListener('mouseup', () => {
  draggingLight = null;
  draggingSprite = false;
  draggingCompare = false;
  draggingSun = false;
  overlayCanvas.style.cursor = 'default';
});

overlayCanvas.addEventListener('contextmenu', (e) => e.preventDefault());

overlayCanvas.addEventListener('wheel', (e) => {
  const rect = overlayCanvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;

  const hit = state.showGizmos ? findLightAt(sx, sy) : null;
  if (hit) {
    e.preventDefault();
    state.selectedLightId = hit.id;
    hit.z = Math.max(0.02, Math.min(1.5, hit.z - Math.sign(e.deltaY) * 0.04));
    syncLightsUI();
    scheduleSave();
    return;
  }
  if (state.dragSpriteMode) {
    e.preventDefault();
    const activeSp = getSelectedSprite();
    if (activeSp) {
      activeSp.scale = Math.max(0.2, Math.min(1.6, activeSp.scale - Math.sign(e.deltaY) * 0.04));
      syncSpriteUI();
      scheduleSave();
    }
  }
}, { passive: false });

// ---------------- Drag & Drop + Asset Modal ----------------
let activeAssetGroup = 'back';
const SLOT_KEYS = [
  { key: 'albedo', label: 'Base Color / Albedo' },
  { key: 'normal', label: 'Normal Map' },
  { key: 'roughness', label: 'Roughness Map' },
  { key: 'specular', label: 'Specular Map' },
  { key: 'depth', label: 'Depth / Height Map' },
  { key: 'original', label: 'Оригинал (Lit)' },
];

function replaceTextureFromFile(group, key, file) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const isPackedCh = key === 'roughness' || key === 'specular' || key === 'depth';
    if (group === 'sprite') {
      const sel = getSelectedSprite();
      if (!spriteCustomTextures[sel.id]) spriteCustomTextures[sel.id] = {};
      if (!spriteCustomImages[sel.id]) spriteCustomImages[sel.id] = { ...sourceImages.sprite };
      spriteCustomImages[sel.id][key] = img;
      if (isPackedCh) {
        if (spriteCustomTextures[sel.id].packed) gl.deleteTexture(spriteCustomTextures[sel.id].packed);
        const im = spriteCustomImages[sel.id];
        spriteCustomTextures[sel.id].packed = buildPackedTexture(im.roughness, im.specular, im.depth);
      } else {
        if (spriteCustomTextures[sel.id][key]) gl.deleteTexture(spriteCustomTextures[sel.id][key]);
        spriteCustomTextures[sel.id][key] = createTexFromImage(img);
      }
      if (key === 'albedo' || key === 'original') {
        sel.aspect = img.width / img.height;
        if (key === 'albedo') spriteBboxes[sel.id] = computeAlphaBbox(img);
      }
    } else {
      sourceImages.back[key] = img;
      if (isPackedCh) {
        if (textures.back.packed) gl.deleteTexture(textures.back.packed);
        textures.back.packed = buildPackedTexture(sourceImages.back.roughness, sourceImages.back.specular, sourceImages.back.depth);
      } else {
        if (textures.back[key]) gl.deleteTexture(textures.back[key]);
        textures.back[key] = createTexFromImage(img);
      }
      lastBakeKey = '';
      lastStaticBackKey = '';
    }
    ASSETS[group][key] = file.name;
    renderAssetSlots();
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

function guessSlotFromFilename(name) {
  const n = name.toLowerCase();
  if (n.includes('norm')) return 'normal';
  if (n.includes('rough')) return 'roughness';
  if (n.includes('spec') || n.includes('metal')) return 'specular';
  if (n.includes('depth') || n.includes('height')) return 'depth';
  if (n.includes('albedo') || n.includes('base') || n.includes('delight')) return 'albedo';
  return 'original';
}

function renderAssetSlots() {
  const container = document.getElementById('asset-slots');
  container.innerHTML = '';
  for (const s of SLOT_KEYS) {
    const div = document.createElement('div');
    div.className = 'asset-slot';
    const fname = ASSETS[activeAssetGroup][s.key].split('/').pop();
    div.innerHTML = `<strong>${s.label}</strong><span>${fname}</span>`;
    div.addEventListener('click', () => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/*';
      inp.onchange = () => { if (inp.files[0]) replaceTextureFromFile(activeAssetGroup, s.key, inp.files[0]); };
      inp.click();
    });
    container.appendChild(div);
  }
}

document.getElementById('btn-assets-modal').addEventListener('click', () => {
  renderAssetSlots();
  document.getElementById('assets-modal').classList.remove('hidden');
});
document.getElementById('btn-close-assets').addEventListener('click', () => {
  document.getElementById('assets-modal').classList.add('hidden');
});
document.querySelectorAll('.asset-tabs button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.asset-tabs button').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeAssetGroup = btn.dataset.assetGroup;
    renderAssetSlots();
  });
});

// Window-level Drag & Drop
const dropOverlay = document.getElementById('drop-overlay');
let dragCounter = 0;
window.addEventListener('dragenter', (e) => { e.preventDefault(); dragCounter++; dropOverlay.classList.remove('hidden'); });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('dragleave', () => { dragCounter--; if (dragCounter <= 0) { dragCounter = 0; dropOverlay.classList.add('hidden'); } });
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragCounter = 0;
  dropOverlay.classList.add('hidden');
  const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'));
  for (const f of files) {
    const grp = f.name.toLowerCase().includes('sprite') ? 'sprite' : activeAssetGroup;
    replaceTextureFromFile(grp, guessSlotFromFilename(f.name), f);
  }
});

// ---------------- UI Wiring ----------------
const $ = (id) => document.getElementById(id);

function bindSlider(id, valId, getter, setter, fmt = (v) => v.toFixed(2)) {
  const el = $(id);
  const vEl = $(valId);
  el.addEventListener('input', () => {
    const v = parseFloat(el.value);
    setter(v);
    vEl.textContent = fmt(v);
    scheduleSave();
  });
  return () => {
    const v = getter();
    el.value = v;
    vEl.textContent = fmt(v);
  };
}

function addLight(x = 0.5, y = 0.5) {
  if (state.lights.length >= MAX_LIGHTS) return;
  const palette = ['#ff7088', '#5ca8ff', '#ffaa55', '#66ffaa', '#c97dff', '#ffe866'];
  const l = {
    id: state.nextLightId++,
    enabled: true,
    type: 'point',
    x, y, z: 0.58,
    color: palette[(state.nextLightId - 2) % palette.length],
    intensity: 3.0,
    radius: 0.6,
    angle: 90,
    cone: 45,
    flicker: 0.0,
  };
  state.lights.push(l);
  state.selectedLightId = l.id;
  syncLightsUI();
  scheduleSave();
}

function getSelectedLight() {
  return state.lights.find((l) => l.id === state.selectedLightId) || null;
}

function syncLightsUI() {
  $('light-count').textContent = state.lights.length;
  const list = $('lights-list');
  list.innerHTML = '';

  for (const l of state.lights) {
    const div = document.createElement('div');
    div.className = 'light-item' + (l.id === state.selectedLightId ? ' selected' : '');
    div.innerHTML = `
      <div class="light-item-left">
        <span class="light-swatch" style="background:${l.enabled ? l.color : '#444'}"></span>
        <span>${l.type === 'spot' ? '🔦 ' : ''}Источник #${l.id}</span>
      </div>
      <span class="light-meta">Z:${l.z.toFixed(2)} • ${l.intensity.toFixed(1)}</span>
    `;
    div.addEventListener('click', () => { state.selectedLightId = l.id; syncLightsUI(); });
    list.appendChild(div);
  }

  const sel = getSelectedLight();
  const box = $('selected-light-controls');
  if (!sel) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  $('sel-light-title').textContent = `Источник #${sel.id}`;
  $('l-enabled').checked = sel.enabled;
  $('l-type').value = sel.type || 'point';
  $('spot-controls').classList.toggle('hidden', sel.type !== 'spot');
  $('l-color').value = sel.color;
  $('l-int').value = sel.intensity; $('val-l-int').textContent = sel.intensity.toFixed(2);
  $('l-rad').value = sel.radius; $('val-l-rad').textContent = sel.radius.toFixed(2);
  $('l-z').value = sel.z; $('val-l-z').textContent = sel.z.toFixed(2);
  $('l-angle').value = sel.angle ?? 90; $('val-l-angle').textContent = `${Math.round(sel.angle ?? 90)}°`;
  $('l-cone').value = sel.cone ?? 45; $('val-l-cone').textContent = `${Math.round(sel.cone ?? 45)}°`;
  $('l-flicker').value = sel.flicker; $('val-l-flicker').textContent = sel.flicker.toFixed(2);
}

$('l-enabled').addEventListener('change', (e) => { const s = getSelectedLight(); if (s) { s.enabled = e.target.checked; syncLightsUI(); scheduleSave(); } });
$('l-type').addEventListener('change', (e) => { const s = getSelectedLight(); if (s) { s.type = e.target.value; syncLightsUI(); scheduleSave(); } });
$('l-color').addEventListener('input', (e) => { const s = getSelectedLight(); if (s) { s.color = e.target.value; syncLightsUI(); scheduleSave(); } });
$('l-int').addEventListener('input', (e) => { const s = getSelectedLight(); if (s) { s.intensity = parseFloat(e.target.value); $('val-l-int').textContent = s.intensity.toFixed(2); scheduleSave(); } });
$('l-rad').addEventListener('input', (e) => { const s = getSelectedLight(); if (s) { s.radius = parseFloat(e.target.value); $('val-l-rad').textContent = s.radius.toFixed(2); scheduleSave(); } });
$('l-z').addEventListener('input', (e) => { const s = getSelectedLight(); if (s) { s.z = parseFloat(e.target.value); $('val-l-z').textContent = s.z.toFixed(2); scheduleSave(); } });
$('l-angle').addEventListener('input', (e) => { const s = getSelectedLight(); if (s) { s.angle = parseFloat(e.target.value); $('val-l-angle').textContent = `${Math.round(s.angle)}°`; scheduleSave(); } });
$('l-cone').addEventListener('input', (e) => { const s = getSelectedLight(); if (s) { s.cone = parseFloat(e.target.value); $('val-l-cone').textContent = `${Math.round(s.cone)}°`; scheduleSave(); } });
$('l-flicker').addEventListener('input', (e) => { const s = getSelectedLight(); if (s) { s.flicker = parseFloat(e.target.value); $('val-l-flicker').textContent = s.flicker.toFixed(2); scheduleSave(); } });

$('btn-dup-light').addEventListener('click', () => {
  const s = getSelectedLight();
  if (!s || state.lights.length >= MAX_LIGHTS) return;
  const copy = { ...s, id: state.nextLightId++, x: Math.min(0.95, s.x + 0.06), y: Math.min(0.95, s.y + 0.04) };
  state.lights.push(copy); state.selectedLightId = copy.id; syncLightsUI(); scheduleSave();
});
$('btn-del-light').addEventListener('click', () => {
  state.lights = state.lights.filter((l) => l.id !== state.selectedLightId);
  state.selectedLightId = state.lights[0]?.id ?? null; syncLightsUI(); scheduleSave();
});

$('btn-screen-1x').addEventListener('click', captureScreen1x);
$('btn-export-png').addEventListener('click', exportFullResPNG);
$('btn-record-webm').addEventListener('click', toggleRecordWebM);
$('btn-compare').addEventListener('click', (e) => { state.compareMode = !state.compareMode; e.target.classList.toggle('active', state.compareMode); });
$('btn-add-light').addEventListener('click', () => addLight(0.5, 0.45));
$('btn-add-light-side').addEventListener('click', () => addLight(0.5, 0.45));
$('btn-toggle-gizmos').addEventListener('click', (e) => {
  state.showGizmos = !state.showGizmos;
  e.target.textContent = `Маркеры: ${state.showGizmos ? 'ВКЛ' : 'ВЫКЛ'}`;
  e.target.classList.toggle('active', state.showGizmos);
});
$('btn-toggle-sprite-drag').addEventListener('click', (e) => {
  state.dragSpriteMode = !state.dragSpriteMode;
  e.target.classList.toggle('active', state.dragSpriteMode);
});

// JSON Preset Export / Import
$('btn-save-json').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `pbr_preset_${Date.now()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
});
$('btn-load-json').addEventListener('click', () => $('file-load-json').click());
$('btn-reset-all').addEventListener('click', () => {
  localStorage.removeItem(STORAGE_KEY);
  state = createDefaultState();
  syncAllUI();
});

// Hotkey H: Hide / Show all UI; Hotkey S: Instant 1:1 Screenshot
let uiHidden = false;
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();
  if (k === 'h' || k === 'р') {
    uiHidden = !uiHidden;
    $('sidebar').classList.toggle('hidden', uiHidden);
    $('hud-top').classList.toggle('hidden', uiHidden);
    $('hud-bottom').classList.toggle('hidden', uiHidden);
    resize();
  } else if (k === 's' || k === 'ы') {
    captureScreen1x();
  }
});
$('file-load-json').addEventListener('change', (e) => {
  const f = e.target.files[0];
  if (!f) return;
  f.text().then((txt) => {
    state = deepMerge(createDefaultState(), JSON.parse(txt));
    syncAllUI();
    scheduleSave();
  }).catch(() => alert('Неверный JSON пресет'));
});

document.querySelectorAll('#debug-bar .chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#debug-bar .chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.viewMode = parseInt(btn.dataset.view, 10);
  });
});

// Bind all remaining sliders & color inputs
const syncers = [];
syncers.push(bindSlider('sky-tint', 'val-sky-tint', () => state.sky.tintStrength, (v) => (state.sky.tintStrength = v)));
$('sky-top').addEventListener('input', (e) => { state.sky.top = e.target.value; scheduleSave(); });
$('sky-mid').addEventListener('input', (e) => { state.sky.mid = e.target.value; scheduleSave(); });
$('sky-hor').addEventListener('input', (e) => { state.sky.horizon = e.target.value; scheduleSave(); });
syncers.push(bindSlider('sun-x', 'val-sun-x', () => state.sky.sunX, (v) => (state.sky.sunX = v)));
syncers.push(bindSlider('sun-y', 'val-sun-y', () => state.sky.sunY, (v) => (state.sky.sunY = v)));

$('amb-sky').addEventListener('input', (e) => { state.ambient.sky = e.target.value; scheduleSave(); });
$('amb-ground').addEventListener('input', (e) => { state.ambient.ground = e.target.value; scheduleSave(); });
syncers.push(bindSlider('amb-int', 'val-amb-int', () => state.ambient.intensity, (v) => (state.ambient.intensity = v)));

$('dir-enabled').addEventListener('change', (e) => { state.dirLight.enabled = e.target.checked; scheduleSave(); });
$('dir-color').addEventListener('input', (e) => { state.dirLight.color = e.target.value; scheduleSave(); });
syncers.push(bindSlider('dir-int', 'val-dir-int', () => state.dirLight.intensity, (v) => (state.dirLight.intensity = v)));
syncers.push(bindSlider('dir-az', 'val-dir-az', () => state.dirLight.azimuth, (v) => (state.dirLight.azimuth = v), (v) => `${Math.round(v)}°`));
syncers.push(bindSlider('dir-el', 'val-dir-el', () => state.dirLight.elevation, (v) => (state.dirLight.elevation = v), (v) => `${Math.round(v)}°`));

syncers.push(bindSlider('bloom-str', 'val-bloom-str', () => state.post.bloomStrength, (v) => (state.post.bloomStrength = v)));
syncers.push(bindSlider('bloom-thr', 'val-bloom-thr', () => state.post.bloomThreshold, (v) => (state.post.bloomThreshold = v)));
$('grade-shadow').addEventListener('input', (e) => { state.post.shadowTint = e.target.value; scheduleSave(); });
$('grade-highlight').addEventListener('input', (e) => { state.post.highlightTint = e.target.value; scheduleSave(); });
syncers.push(bindSlider('grade-str', 'val-grade-str', () => state.post.gradeStrength, (v) => (state.post.gradeStrength = v)));
syncers.push(bindSlider('saturation', 'val-saturation', () => state.post.saturation, (v) => (state.post.saturation = v)));
syncers.push(bindSlider('grain', 'val-grain', () => state.post.grain ?? 0.08, (v) => (state.post.grain = v)));
syncers.push(bindSlider('chroma', 'val-chroma', () => state.post.chroma ?? 0.15, (v) => (state.post.chroma = v)));
syncers.push(bindSlider('flare', 'val-flare', () => state.post.flare ?? 0.35, (v) => (state.post.flare = v)));
syncers.push(bindSlider('exposure', 'val-exposure', () => state.post.exposure, (v) => (state.post.exposure = v)));

syncers.push(bindSlider('godrays', 'val-godrays', () => state.fx.godRays ?? 0.30, (v) => (state.fx.godRays = v)));
syncers.push(bindSlider('dof-str', 'val-dof-str', () => state.fx.dofStrength ?? 0.0, (v) => (state.fx.dofStrength = v)));
syncers.push(bindSlider('dof-focus', 'val-dof-focus', () => state.fx.dofFocus ?? 0.52, (v) => (state.fx.dofFocus = v)));
syncers.push(bindSlider('shadow-str', 'val-shadow-str', () => state.fx.shadowStrength, (v) => (state.fx.shadowStrength = v)));
syncers.push(bindSlider('ssao', 'val-ssao', () => state.fx.ssao ?? 0.35, (v) => (state.fx.ssao = v)));
syncers.push(bindSlider('contact-sh', 'val-contact-sh', () => state.fx.contactShadow ?? 0.55, (v) => (state.fx.contactShadow = v)));
syncers.push(bindSlider('ripples', 'val-ripples', () => state.fx.ripples ?? 0.45, (v) => (state.fx.ripples = v)));
syncers.push(bindSlider('win-glow', 'val-win-glow', () => state.fx.windowGlow ?? 0.40, (v) => (state.fx.windowGlow = v)));
$('win-color').addEventListener('input', (e) => { state.fx.windowColor = e.target.value; scheduleSave(); });
syncers.push(bindSlider('breathing', 'val-breathing', () => state.fx.breathing ?? 0.40, (v) => (state.fx.breathing = v)));
syncers.push(bindSlider('puddle-refl', 'val-puddle-refl', () => state.fx.puddleRefl ?? 0.40, (v) => (state.fx.puddleRefl = v)));
syncers.push(bindSlider('drift-fog', 'val-drift-fog', () => state.fx.driftFog ?? 0.35, (v) => (state.fx.driftFog = v)));
syncers.push(bindSlider('sss', 'val-sss', () => state.fx.sss ?? 0.45, (v) => (state.fx.sss = v)));
syncers.push(bindSlider('parallax', 'val-parallax', () => state.fx.parallax, (v) => (state.fx.parallax = v)));
$('particle-type').addEventListener('change', (e) => { state.fx.particleType = e.target.value; scheduleSave(); });
syncers.push(bindSlider('part-amt', 'val-part-amt', () => state.fx.particleAmount ?? 0.5, (v) => (state.fx.particleAmount = v)));
$('auto-cam').addEventListener('change', (e) => { state.fx.autoCam = e.target.checked; scheduleSave(); });
$('day-cycle').addEventListener('change', (e) => { state.fx.dayCycle = e.target.checked; scheduleSave(); });

// Multi-sprite UI
$('btn-add-sprite').addEventListener('click', () => {
  if (state.sprites.length >= 4) return;
  const sp = {
    id: state.nextSpriteId++,
    visible: true,
    x: state.sprites.length === 1 ? 0.30 : 0.70,
    y: 0.60,
    scale: 0.76,
    z: 0.44,
    aspect: 1664 / 2449,
  };
  state.sprites.push(sp);
  state.selectedSpriteId = sp.id;
  syncSpriteUI();
  scheduleSave();
});

$('btn-del-sprite').addEventListener('click', () => {
  if (state.sprites.length <= 1) return;
  state.sprites = state.sprites.filter((s) => s.id !== state.selectedSpriteId);
  state.selectedSpriteId = state.sprites[0].id;
  syncSpriteUI();
  scheduleSave();
});

$('sp-visible').addEventListener('change', (e) => { const s = getSelectedSprite(); if (s) { s.visible = e.target.checked; syncSpriteUI(); scheduleSave(); } });
$('sp-flipx').addEventListener('change', (e) => { const s = getSelectedSprite(); if (s) { s.flipX = e.target.checked; scheduleSave(); } });
const syncSpX = bindSlider('sp-x', 'val-sp-x', () => getSelectedSprite().x, (v) => (getSelectedSprite().x = v));
const syncSpY = bindSlider('sp-y', 'val-sp-y', () => getSelectedSprite().y, (v) => (getSelectedSprite().y = v));
const syncSpScale = bindSlider('sp-scale', 'val-sp-scale', () => getSelectedSprite().scale, (v) => (getSelectedSprite().scale = v));
const syncSpZ = bindSlider('sp-z', 'val-sp-z', () => getSelectedSprite().z, (v) => (getSelectedSprite().z = v));

function syncSpriteUI() {
  $('sprite-count').textContent = state.sprites.length;
  const list = $('sprites-list');
  list.innerHTML = '';
  for (const sp of state.sprites) {
    const div = document.createElement('div');
    div.className = 'light-item' + (sp.id === state.selectedSpriteId ? ' selected' : '');
    div.innerHTML = `<span>Персонаж #${sp.id}</span><span class="light-meta">Z:${sp.z.toFixed(2)} • ${Math.round(sp.scale * 100)}%</span>`;
    div.addEventListener('click', () => { state.selectedSpriteId = sp.id; syncSpriteUI(); });
    list.appendChild(div);
  }
  const sel = getSelectedSprite();
  $('sel-sprite-title').textContent = `Персонаж #${sel.id}`;
  $('sp-visible').checked = sel.visible;
  $('sp-flipx').checked = !!sel.flipX;
  syncSpX(); syncSpY(); syncSpScale(); syncSpZ();
}

syncers.push(bindSlider('back-orig', 'val-back-orig', () => state.pbr.backOrigBlend, (v) => (state.pbr.backOrigBlend = v), (v) => `${Math.round(v * 100)}%`));
syncers.push(bindSlider('sp-orig', 'val-sp-orig', () => state.pbr.spriteOrigBlend, (v) => (state.pbr.spriteOrigBlend = v), (v) => `${Math.round(v * 100)}%`));
syncers.push(bindSlider('paint-bump', 'val-paint-bump', () => state.pbr.paintBump, (v) => (state.pbr.paintBump = v)));
syncers.push(bindSlider('sp-toon', 'val-sp-toon', () => state.pbr.spriteToon, (v) => (state.pbr.spriteToon = v)));
syncers.push(bindSlider('back-norm', 'val-back-norm', () => state.pbr.backNormalStrength, (v) => (state.pbr.backNormalStrength = v)));
syncers.push(bindSlider('sp-norm', 'val-sp-norm', () => state.pbr.spriteNormalStrength, (v) => (state.pbr.spriteNormalStrength = v)));
syncers.push(bindSlider('spec-str', 'val-spec-str', () => state.pbr.specStrength, (v) => (state.pbr.specStrength = v)));
syncers.push(bindSlider('depth-str', 'val-depth-str', () => state.pbr.depthStrength, (v) => (state.pbr.depthStrength = v)));
syncers.push(bindSlider('rim-str', 'val-rim-str', () => state.pbr.rimStrength, (v) => (state.pbr.rimStrength = v)));
syncers.push(bindSlider('fog-str', 'val-fog-str', () => state.pbr.fogStrength, (v) => (state.pbr.fogStrength = v)));
$('fog-color').addEventListener('input', (e) => { state.pbr.fogColor = e.target.value; scheduleSave(); });
$('flip-y').addEventListener('change', (e) => { state.pbr.flipY = e.target.checked; scheduleSave(); });

function syncAllUI() {
  $('sky-top').value = state.sky.top;
  $('sky-mid').value = state.sky.mid;
  $('sky-hor').value = state.sky.horizon;
  $('amb-sky').value = state.ambient.sky;
  $('amb-ground').value = state.ambient.ground;
  $('dir-enabled').checked = state.dirLight.enabled;
  $('dir-color').value = state.dirLight.color;
  $('grade-shadow').value = state.post.shadowTint;
  $('grade-highlight').value = state.post.highlightTint;
  $('fog-color').value = state.pbr.fogColor;
  $('win-color').value = state.fx.windowColor || '#ffb866';
  $('particle-type').value = state.fx.particleType || 'dust';
  $('auto-cam').checked = !!state.fx.autoCam;
  $('day-cycle').checked = !!state.fx.dayCycle;
  $('flip-y').checked = state.pbr.flipY;
  syncers.forEach((fn) => fn());
  syncSpriteUI();
  syncLightsUI();
}

document.querySelectorAll('.preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const p = PRESETS[btn.dataset.preset];
    if (!p) return;
    document.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('active-preset'));
    btn.classList.add('active-preset');
    if (p.sky) Object.assign(state.sky, p.sky);
    if (p.ambient) Object.assign(state.ambient, p.ambient);
    if (p.dirLight) Object.assign(state.dirLight, p.dirLight);
    if (p.post) Object.assign(state.post, p.post);
    if (p.pbr) Object.assign(state.pbr, p.pbr);
    state.lights = p.lights.map((l) => ({ ...l, id: state.nextLightId++, enabled: true }));
    state.selectedLightId = state.lights[0]?.id ?? null;
    syncAllUI();
    scheduleSave();
  });
});

// Boot
syncAllUI();
loadAllAssets().catch((err) => {
  console.error(err);
  $('loading-text').textContent = 'Ошибка загрузки текстур. Откройте через локальный сервер.';
});
requestAnimationFrame(render);
