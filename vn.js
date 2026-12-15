// VN Light-Probe Studio — Lean WebGL2 2D Light Probe + Multi-Sprite + Spot Lights + Soft Bloom

const MAX_LIGHTS = 6;
const SCENE_ASPECT = 16 / 9;
const STORAGE_KEY = 'vn_light_probe_state_v2';

const BG_PRESETS = {
  room: 'room/original.jpg',
  back1: 'back/Gemini_Generated_Image_z1gf0cz1gf0cz1gf.jpeg',
  back2: 'back2/original.jpg',
  back3: 'back3/original.jpeg',
};

const SPRITE_SETS = {
  sprite: {
    albedo: 'sprite/albedo.png',
    original: 'sprite/original.png',
    normal: 'sprite/normal.png',
    n1: 'sprite/original_n.png',
    n2: 'sprite/original_n1.png',
    roughness: 'sprite/roughness.png',
    specular: 'sprite/specular.png',
    depth: 'sprite/depth.png',
  },
  sprite2: {
    albedo: 'sprite2/albedo.png',
    original: 'sprite2/original.png',
    normal: 'sprite2/normal.png',
    n1: 'sprite2/original_n.png',
    n2: 'sprite2/original_n1.png',
    roughness: 'sprite2/roughness.png',
    specular: 'sprite2/specular.png',
    depth: 'sprite2/depth.png',
  },
};

function createDefaultState() {
  return {
    bgKey: 'room',
    showGizmos: true,
    dragSpriteMode: true,
    probe: { strength: 1.0, dir: 1.15, exposure: 1.10, bloom: 0.25, aces: false, lutMode: 0, lutStr: 0.50, particles: 'off', ptAmt: 0.70, ptSize: 1.0, ptSpeed: 1.0, ptWind: 0.0, ptAlpha: 1.0, ptColor: '#ebf0fa', ptLit: true },
    lights: [
      { id: 1, enabled: true, type: 'point', x: 0.78, y: 0.56, z: 0.55, color: '#ffaa55', intensity: 1.8, bgGlow: 0.35, radius: 0.55, bgRadius: 0.35, angle: 90, cone: 55, flicker: 0.12, diffusion: 0.0 },
    ],
    selectedLightId: 1,
    nextLightId: 2,
    sprites: [
      { id: 1, setKey: 'sprite', x: 0.44, y: 0.60, scale: 0.84, z: 0.52, flipX: false },
    ],
    selectedSpriteId: 1,
    activeSpeakerId: null,
    nextSpriteId: 2,
    style: { origBlend: 0.85, toon: 0.55, rim: 0.65, lightWrap: 0.45, shadowTint: 0.35, lineTint: 0.55, spec: 1.0, sss: 0.40, normalStr: 1.00, normalSoft: 2.5, breathing: 0.40, shadow: 0.45, unfocusBlur: 1.8, unfocusDim: 0.20, focusClearsDiff: true },
  };
}

function hydrateState(parsed) {
  const def = createDefaultState();
  const next = Object.assign(def, parsed || {});
  next.probe = Object.assign(def.probe, parsed?.probe || {});
  next.style = Object.assign(def.style, parsed?.style || {});
  if (next.activeSpeakerId === undefined) next.activeSpeakerId = null;
  if (!Array.isArray(next.sprites) || next.sprites.length === 0) next.sprites = def.sprites;
  if (!Array.isArray(next.lights)) next.lights = def.lights;
  return next;
}

let state = createDefaultState();
try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) state = hydrateState(JSON.parse(saved));
} catch (_) {}

let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {}
  }, 250);
}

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
  gl_Position = vec4(sceneUv.x * 2.0 - 1.0, 1.0 - sceneUv.y * 2.0, 0.0, 1.0);
}
`;

const POST_VERT_SRC = `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUv;
void main() { vUv = aPos; gl_Position = vec4(aPos * 2.0 - 1.0, 0.0, 1.0); }
`;

const BG_FRAG_SRC = `#version 300 es
precision highp float;
#define MAX_LIGHTS ${MAX_LIGHTS}

in vec2 vTexUv;
in vec2 vSceneUv;

uniform sampler2D uBgTex;
uniform float uAspect;
uniform int uLightCount;
uniform vec3 uLightPos[MAX_LIGHTS];
uniform vec3 uLightColor[MAX_LIGHTS];
uniform float uLightBg[MAX_LIGHTS];
uniform float uLightRad[MAX_LIGHTS];
uniform float uLightDiff[MAX_LIGHTS];
uniform int uLightType[MAX_LIGHTS];
uniform vec2 uLightDir[MAX_LIGHTS];
uniform float uLightCone[MAX_LIGHTS];

uniform float uContactShadow;
uniform int uFootCount;
uniform vec2 uSpriteFeet[4];
uniform int uRawMode;

out vec4 fragColor;

void main() {
  vec3 col = pow(max(texture(uBgTex, vTexUv).rgb, vec3(0.0)), vec3(2.2));
  if (uRawMode == 1) { fragColor = vec4(col, 1.0); return; }

  if (uContactShadow > 0.01) {
    float gMask = smoothstep(0.50, 0.72, vSceneUv.y);
    for (int f = 0; f < 4; f++) {
      if (f >= uFootCount) break;
      vec2 dFoot = (vSceneUv - uSpriteFeet[f]) * vec2(uAspect, 3.2);
      col *= 1.0 - exp(-dot(dFoot, dFoot) * 28.0) * (uContactShadow * 0.65 * gMask);
    }
  }

  vec2 pos2D = vec2(vSceneUv.x * uAspect, 1.0 - vSceneUv.y);
  for (int i = 0; i < MAX_LIGHTS; i++) {
    if (i >= uLightCount) break;
    if (uLightBg[i] <= 0.005) continue;
    vec2 d = pos2D - uLightPos[i].xy;
    float r = max(uLightRad[i], 0.05);
    float n2 = dot(d, d) / (r * r);
    if (n2 > 4.0) continue;
    float spot = 1.0;
    if (uLightType[i] == 1) {
      vec2 dir2D = normalize(vec2(d.x, -d.y) + vec2(0.00001));
      spot = smoothstep(uLightCone[i] - 0.14, uLightCone[i] + 0.06, dot(dir2D, uLightDir[i]));
      if (spot <= 0.001) continue;
    }
    float atten = exp(-n2 * 1.8) * uLightBg[i] * spot;
    col += uLightColor[i] * atten * (0.35 + col * 0.85);
  }

  fragColor = vec4(col, 1.0);
}
`;

const SPRITE_FRAG_SRC = `#version 300 es
precision highp float;
#define MAX_LIGHTS ${MAX_LIGHTS}
#define PI 3.14159265359

in vec2 vTexUv;
in vec2 vSceneUv;

uniform sampler2D uAlbedo;
uniform sampler2D uOriginal;
uniform sampler2D uNormal;
uniform sampler2D uPacked;   // R=Roughness, G=Specular, B=Depth
uniform sampler2D uProbeTex;

uniform float uAspect;
uniform float uSpriteZ;
uniform float uTime;
uniform int uFlipX;
uniform float uBreathing;
uniform float uOrigBlend;
uniform float uNormalStrength;
uniform float uNormalSoft;
uniform float uSpecStrength;
uniform float uSss;
uniform float uToon;
uniform float uRim;
uniform float uLightWrap;
uniform float uShadowTint;
uniform float uLineTint;

uniform float uProbeStrength;
uniform float uProbeDir;
uniform float uProbeExposure;

uniform int uLightCount;
uniform vec3 uLightPos[MAX_LIGHTS];
uniform vec3 uLightColor[MAX_LIGHTS];
uniform float uLightInt[MAX_LIGHTS];
uniform float uLightRad[MAX_LIGHTS];
uniform float uLightDiff[MAX_LIGHTS];
uniform int uLightType[MAX_LIGHTS];
uniform vec2 uLightDir[MAX_LIGHTS];
uniform float uLightCone[MAX_LIGHTS];
uniform float uSpriteBlur;
uniform float uSpriteDim;
uniform float uDiffScale;
uniform float uBaseLod;
uniform int uRawMode;
uniform int uUseNormal;
uniform int uUseAlbedo;
uniform vec3 uMapMask;

out vec4 fragColor;

vec3 toLinear(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }

vec4 sampleSoft(sampler2D tex, vec2 uv, float amt) {
  float lod = uBaseLod + amt * 0.55;
  if (amt <= 0.005) return textureLod(tex, uv, uBaseLod);
  vec2 r = vec2(amt * 0.0026, amt * 0.0018);
  vec4 c = textureLod(tex, uv, lod) * 0.32;
  c += textureLod(tex, clamp(uv + vec2( r.x,  r.y), 0.0, 1.0), lod) * 0.17;
  c += textureLod(tex, clamp(uv + vec2(-r.x,  r.y), 0.0, 1.0), lod) * 0.17;
  c += textureLod(tex, clamp(uv + vec2( r.x, -r.y), 0.0, 1.0), lod) * 0.17;
  c += textureLod(tex, clamp(uv + vec2(-r.x, -r.y), 0.0, 1.0), lod) * 0.17;
  return c;
}

float sampleSilhouetteRim(vec2 uv, vec2 dir) {
  float a1 = texture(uAlbedo, clamp(uv + dir * 0.0035, 0.0, 1.0)).a;
  float a2 = texture(uAlbedo, clamp(uv + dir * 0.0085, 0.0, 1.0)).a;
  float a3 = texture(uAlbedo, clamp(uv + dir * 0.0155, 0.0, 1.0)).a;
  float rim = (1.0 - a1) * 0.50 + (1.0 - a2) * 0.33 + (1.0 - a3) * 0.17;
  return smoothstep(0.06, 0.82, rim);
}

void main() {
  vec2 uv = vTexUv;
  if (uFlipX == 1) uv.x = 1.0 - uv.x;
  if (uRawMode == 1) {
    vec4 orig = textureLod(uOriginal, uv, uBaseLod);
    if (orig.a < 0.03) discard;
    fragColor = vec4(toLinear(orig.rgb), orig.a);
    return;
  }
  if (uBreathing > 0.005) {
    uv.y += sin(uTime * 2.1) * 0.0055 * uBreathing * smoothstep(0.95, 0.25, uv.y);
    uv.x += sin(uTime * 1.4 + uv.y * 5.0) * 0.0028 * uBreathing * smoothstep(0.2, 0.85, uv.y);
  }

  vec4 albedoSamp = sampleSoft(uAlbedo, uv, uSpriteBlur);
  if (albedoSamp.a < 0.03) discard;
  float alpha = albedoSamp.a;
  float edgeMask = smoothstep(0.18, 0.88, alpha);

  vec3 rsd = mix(vec3(0.62, 0.15, 0.5), texture(uPacked, uv).rgb, uMapMask);
  float roughness = clamp(rsd.r, 0.08, 1.0);
  float specSamp = rsd.g;
  float depthSamp = rsd.b;

  float zPos = uSpriteZ + (depthSamp - 0.5) * 0.22;
  vec3 fragPos = vec3(vSceneUv.x * uAspect, 1.0 - vSceneUv.y, zPos);

  float diffBlur = 0.0;
  vec3 veilGlare = vec3(0.0);
  if (uDiffScale > 0.005) {
    for (int i = 0; i < MAX_LIGHTS; i++) {
      if (i >= uLightCount) break;
      if (uLightDiff[i] <= 0.005) continue;
      vec3 tl = uLightPos[i] - fragPos;
      float d2 = dot(tl, tl);
      float r = max(uLightRad[i], 0.05);
      if (d2 > r * r * 4.84) continue;
      float sp = 1.0;
      if (uLightType[i] == 1) {
        vec2 d2D = normalize(vec2(-tl.x, tl.y) + vec2(0.00001));
        sp = smoothstep(uLightCone[i] - 0.14, uLightCone[i] + 0.06, dot(d2D, uLightDir[i]));
        if (sp <= 0.001) continue;
      }
      float dist = sqrt(d2);
      float nd = dist / r;
      float at = (1.0 / (1.0 + 3.5 * nd * nd)) * sp;
      float w = clamp(1.0 - pow(nd * 0.454545, 4.0), 0.0, 1.0);
      float wAt = at * w * w * uLightDiff[i] * uDiffScale;
      vec3 Ldir = tl / max(dist, 0.0001);
      vec2 lDir2D = normalize(vec2(uFlipX == 1 ? -Ldir.x : Ldir.x, -Ldir.y) + vec2(0.0001));
      float dirEdge = sampleSilhouetteRim(uv, lDir2D);
      diffBlur += wAt * (0.75 + dirEdge * 2.2);
      veilGlare += uLightColor[i] * (wAt * (0.04 + dirEdge * 0.10));
    }
  }
  float totalLod = clamp(uSpriteBlur + diffBlur * 3.8, 0.0, 4.8);
  vec4 blurredAlb = (totalLod > uSpriteBlur + 0.05) ? sampleSoft(uAlbedo, uv, totalLod) : albedoSamp;
  alpha = mix(alpha, blurredAlb.a, clamp(diffBlur * 1.4, 0.0, 1.0));
  vec3 origRgb = (uUseAlbedo == 0) ? blurredAlb.rgb : ((uOrigBlend > 0.005) ? sampleSoft(uOriginal, uv, totalLod).rgb : blurredAlb.rgb);
  vec3 baseRgb = (uUseAlbedo == 0) ? blurredAlb.rgb : ((uOrigBlend > 0.005) ? mix(blurredAlb.rgb, origRgb, uOrigBlend) : blurredAlb.rgb);

  vec3 N = textureLod(uNormal, uv, uUseNormal == 1 ? uNormalSoft : 0.0).rgb * 2.0 - 1.0;
  if (uFlipX == 1) N.x = -N.x;
  N.xy *= uNormalStrength * edgeMask;
  N = normalize(N);

  vec3 albedo = toLinear(baseRgb);
  vec3 F0 = vec3(0.04 + specSamp * 0.45 * uSpecStrength);

  // 1. 2D Light Probe from current background
  vec3 cCenter = toLinear(texture(uProbeTex, clamp(vSceneUv, 0.02, 0.98)).rgb);
  vec3 cLeft   = toLinear(texture(uProbeTex, clamp(vSceneUv - vec2(0.16, 0.0), 0.02, 0.98)).rgb);
  vec3 cRight  = toLinear(texture(uProbeTex, clamp(vSceneUv + vec2(0.16, 0.0), 0.02, 0.98)).rgb);
  vec3 cTop    = toLinear(texture(uProbeTex, clamp(vSceneUv - vec2(0.0, 0.18), 0.02, 0.98)).rgb);
  vec3 cBot    = toLinear(texture(uProbeTex, clamp(vSceneUv + vec2(0.0, 0.18), 0.02, 0.98)).rgb);

  float nx = clamp(N.x * uProbeDir, -1.0, 1.0) * 0.5 + 0.5;
  float ny = clamp(N.y * uProbeDir, -1.0, 1.0) * 0.5 + 0.5;
  vec3 dirProbe = (mix(cLeft, cRight, nx) + mix(cBot, cTop, ny)) * 0.5;
  vec3 probeIrrad = mix(vec3(1.0), mix(cCenter, dirProbe, 0.72) * uProbeExposure * 1.45, uProbeStrength);
  if (uShadowTint > 0.005) {
    float pLum = dot(probeIrrad, vec3(0.299, 0.587, 0.114));
    float shMask = smoothstep(0.65, 0.12, pLum);
    vec3 coolShift = vec3(0.84, 0.88, 1.18);
    probeIrrad = mix(probeIrrad, probeIrrad * coolShift, shMask * uShadowTint * 0.85);
  }
  vec3 color = albedo * probeIrrad;

  // Light Wrap: bright background gently bleeds over sprite silhouette edges
  if (uLightWrap > 0.005) {
    float aL = texture(uAlbedo, clamp(uv - vec2(0.012, 0.0), 0.0, 1.0)).a;
    float aR = texture(uAlbedo, clamp(uv + vec2(0.012, 0.0), 0.0, 1.0)).a;
    float aU = texture(uAlbedo, clamp(uv - vec2(0.0, 0.010), 0.0, 1.0)).a;
    float aD = texture(uAlbedo, clamp(uv + vec2(0.0, 0.010), 0.0, 1.0)).a;
    float edgeProx = clamp(1.0 - (aL + aR + aU + aD) * 0.25, 0.0, 1.0);
    float bgBright = smoothstep(0.12, 0.85, dot(cCenter, vec3(0.299, 0.587, 0.114)));
    color += cCenter * (edgeProx * edgeProx * bgBright * uLightWrap * 0.75 * edgeMask);
  }

  if (uRim > 0.01 && uProbeStrength > 0.01) {
    float lL = dot(cLeft, vec3(0.299, 0.587, 0.114));
    float lR = dot(cRight, vec3(0.299, 0.587, 0.114));
    float lT = dot(cTop, vec3(0.299, 0.587, 0.114));
    float lB = dot(cBot, vec3(0.299, 0.587, 0.114));
    vec2 pDir = vec2(lR - lL, lB - lT);
    float pLen = length(pDir);
    if (pLen > 0.01) {
      pDir /= pLen;
      if (uFlipX == 1) pDir.x = -pDir.x;
      float pRim = sampleSilhouetteRim(uv, pDir) * edgeMask;
      vec3 rimCol = mix(cLeft, cRight, step(0.0, lR - lL));
      color += rimCol * pRim * smoothstep(0.05, 0.45, pLen) * uRim * uProbeStrength * 0.85;
    }
  }

  // 2. Additive Dynamic Lights (Point & Spot)
  float a = roughness * roughness;
  float a2 = a * a;
  vec3 albedoOverPi = albedo * 0.318309886;
  vec3 dynLightAccum = vec3(0.0);

  for (int i = 0; i < MAX_LIGHTS; i++) {
    if (i >= uLightCount) break;
    vec3 toLight = uLightPos[i] - fragPos;
    float distSq = dot(toLight, toLight);
    float rad = max(uLightRad[i], 0.05);
    if (distSq > rad * rad * 4.84) continue;
    float spot = 1.0;
    if (uLightType[i] == 1) {
      vec2 dir2D = normalize(vec2(-toLight.x, toLight.y) + vec2(0.00001));
      spot = smoothstep(uLightCone[i] - 0.14, uLightCone[i] + 0.06, dot(dir2D, uLightDir[i]));
      if (spot <= 0.001) continue;
    }
    float dist = sqrt(distSq);
    float normDist = dist / rad;
    float atten = 1.0 / (1.0 + 3.5 * normDist * normDist);
    float nd = normDist * 0.454545;
    float nd2 = nd * nd;
    float win = clamp(1.0 - nd2 * nd2, 0.0, 1.0);
    atten *= win * win * spot;

    vec3 L = toLight / max(dist, 0.0001);
    vec3 lCol = uLightColor[i] * (uLightInt[i] * atten);
    float rawDot = dot(N, L);
    float wrapAmt = clamp(uNormalSoft / 6.0, 0.0, 1.0) * 0.55;
    float rawNdotL = clamp((rawDot + wrapAmt) / (1.0 + wrapAmt), 0.0, 1.0);
    if (rawNdotL > 0.0) {
      float toonRamp = smoothstep(0.06, 0.18, rawNdotL) * 0.62 + smoothstep(0.42, 0.56, rawNdotL) * 0.38;
      float NdotL = mix(rawNdotL, toonRamp, uToon);
      vec3 H = normalize(vec3(L.x, L.y, L.z + 1.0));
      float NdotH = max(dot(N, H), 0.0);
      float denom = NdotH * NdotH * (a2 - 1.0) + 1.0;
      float D = a2 / max(PI * denom * denom, 0.0001);
      vec3 spec = F0 * (D * 0.25) * edgeMask;
      color += (albedoOverPi * NdotL + spec * rawNdotL) * lCol * PI;
      dynLightAccum += lCol * NdotL;
    }
    if (uRim > 0.01) {
      float behind = clamp(0.65 - L.z, 0.0, 1.0);
      if (behind > 0.01) {
        vec2 lDir2D = normalize(vec2(uFlipX == 1 ? -L.x : L.x, -L.y) + vec2(0.0001));
        float sRim = sampleSilhouetteRim(uv, lDir2D) * edgeMask;
        color += lCol * (sRim * behind * uRim * 1.15);
      }
    }
    if (uSss > 0.005) {
      float backScatter = pow(clamp(-L.z * 0.5 + 0.5, 0.0, 1.0), 2.2) * (1.0 - rawNdotL * 0.7);
      color += (vec3(1.0, 0.32, 0.28) * albedo) * lCol * (backScatter * uSss * 0.55);
    }
  }

  // Colored Lineart: softly tints dark anime outlines in lit areas (KyoAni / Shinkai look)
  if (uLineTint > 0.005) {
    float origLum = dot(baseRgb, vec3(0.299, 0.587, 0.114));
    float lineMask = smoothstep(0.24, 0.04, origLum) * edgeMask;
    vec3 tintLight = probeIrrad * 0.45 + dynLightAccum * 0.9;
    color += tintLight * (lineMask * uLineTint * 0.18);
  }
  // Subtle shadow-only atmospheric haze (never blows out highlights)
  float cLum = dot(color, vec3(0.299, 0.587, 0.114));
  color += veilGlare * clamp(1.0 - cLum * 1.2, 0.0, 1.0);
  color *= (1.0 - uSpriteDim);
  float outAlpha = smoothstep(0.03, 0.20, alpha) * alpha;
  fragColor = vec4(color, outAlpha);
}
`;

// Silky 9-tap Separable Gaussian Bloom
const BRIGHT_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSrc;
uniform float uBloom;
out vec4 fragColor;
void main() {
  vec3 c = texture(uSrc, vUv).rgb;
  float b = max(c.r, max(c.g, c.b));
  fragColor = vec4(c * smoothstep(0.65, 1.45, b) * uBloom, 1.0);
}
`;

const BLUR_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec2 uDir;
out vec4 fragColor;
void main() {
  vec3 acc = texture(uSrc, vUv).rgb * 0.1633;
  acc += (texture(uSrc, clamp(vUv + uDir * 1.45, 0.001, 0.999)).rgb + texture(uSrc, clamp(vUv - uDir * 1.45, 0.001, 0.999)).rgb) * 0.2518;
  acc += (texture(uSrc, clamp(vUv + uDir * 3.35, 0.001, 0.999)).rgb + texture(uSrc, clamp(vUv - uDir * 3.35, 0.001, 0.999)).rgb) * 0.1188;
  acc += (texture(uSrc, clamp(vUv + uDir * 5.25, 0.001, 0.999)).rgb + texture(uSrc, clamp(vUv - uDir * 5.25, 0.001, 0.999)).rgb) * 0.0392;
  acc += (texture(uSrc, clamp(vUv + uDir * 7.15, 0.001, 0.999)).rgb + texture(uSrc, clamp(vUv - uDir * 7.15, 0.001, 0.999)).rgb) * 0.0086;
  fragColor = vec4(acc, 1.0);
}
`;

const POST_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloomTex;
uniform int uRawMode;
uniform int uUseAces;
uniform int uLutMode;
uniform float uLutStr;
out vec4 fragColor;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

vec3 applyFilmLut(vec3 c, int mode) {
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  float sh = smoothstep(0.55, 0.05, l);
  float hi = smoothstep(0.45, 0.95, l);
  vec3 g = c;
  if (mode == 1) { // Kodak 2383 (warm golden highlights, cool teal shadows)
    g = mix(g, g * vec3(0.86, 0.96, 1.12), sh * 0.55);
    g = mix(g, g * vec3(1.08, 1.01, 0.90), hi * 0.55);
    g = smoothstep(vec3(0.015), vec3(0.985), g);
  } else if (mode == 2) { // Fuji Eterna (soft pastel anime film)
    g = mix(vec3(l), g, 0.90);
    g = mix(g, g * vec3(0.92, 1.04, 1.06) + vec3(0.01, 0.018, 0.02), sh * 0.65);
    g = mix(g, g * vec3(1.03, 1.01, 0.96), hi * 0.45);
  } else if (mode == 3) { // Nostalgia (warm 19th-century oil)
    g = mix(vec3(l), g, 0.82);
    g = g * vec3(1.06, 0.99, 0.87) + vec3(0.018, 0.010, 0.0);
  } else if (mode == 4) { // Dusk / Cold Noir
    g = mix(vec3(l), g, 0.84);
    g = mix(g, g * vec3(0.82, 0.92, 1.18), sh * 0.70);
    g = mix(g, g * vec3(0.96, 0.98, 1.05), hi * 0.40);
  }
  return clamp(g, 0.0, 1.0);
}

void main() {
  vec3 col = texture(uScene, vUv).rgb;
  if (uRawMode == 1) {
    fragColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
    return;
  }
  col += texture(uBloomTex, vUv).rgb;
  col = (uUseAces == 1) ? aces(col) : clamp(col, 0.0, 1.0);
  col = pow(col, vec3(1.0 / 2.2));
  if (uLutMode > 0 && uLutStr > 0.005) {
    col = mix(col, applyFilmLut(col, uLutMode), uLutStr);
  }
  fragColor = vec4(col, 1.0);
}
`;

// ---------------- WebGL2 Setup ----------------
const glCanvas = document.getElementById('gl-canvas');
const overlayCanvas = document.getElementById('overlay-canvas');
const overlayCtx = overlayCanvas.getContext('2d');
const gl = glCanvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
const hasFloatExt = gl.getExtension('EXT_color_buffer_float');

function compileShader(type, src) {
  const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
  return sh;
}
function createProgram(vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compileShader(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compileShader(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}

const bgProg = createProgram(VERT_SRC, BG_FRAG_SRC);
const spriteProg = createProgram(VERT_SRC, SPRITE_FRAG_SRC);
const brightProg = createProgram(POST_VERT_SRC, BRIGHT_FRAG_SRC);
const blurProg = createProgram(POST_VERT_SRC, BLUR_FRAG_SRC);
const postProg = createProgram(POST_VERT_SRC, POST_FRAG_SRC);

const quadVao = gl.createVertexArray();
gl.bindVertexArray(quadVao);
const quadBuf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,0,0,0, 1,0,1,0, 0,1,0,1, 0,1,0,1, 1,0,1,0, 1,1,1,1]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);

const UB = {};
['uRect', 'uUvRect', 'uBgTex', 'uAspect', 'uLightCount', 'uLightPos', 'uLightColor', 'uLightBg', 'uLightRad', 'uLightType', 'uLightDir', 'uLightCone', 'uContactShadow', 'uFootCount', 'uSpriteFeet', 'uRawMode']
  .forEach((n) => (UB[n] = gl.getUniformLocation(bgProg, n)));
gl.useProgram(bgProg); gl.uniform1i(UB.uBgTex, 0);

const US = {};
['uRect', 'uUvRect', 'uAlbedo', 'uOriginal', 'uNormal', 'uPacked', 'uProbeTex', 'uAspect', 'uSpriteZ', 'uTime', 'uFlipX', 'uBreathing',
  'uOrigBlend', 'uNormalStrength', 'uNormalSoft', 'uSpecStrength', 'uSss', 'uToon', 'uRim', 'uLightWrap', 'uShadowTint', 'uLineTint', 'uProbeStrength', 'uProbeDir', 'uProbeExposure',
  'uLightCount', 'uLightPos', 'uLightColor', 'uLightInt', 'uLightRad', 'uLightDiff', 'uLightType', 'uLightDir', 'uLightCone', 'uSpriteBlur', 'uSpriteDim', 'uDiffScale', 'uBaseLod', 'uRawMode', 'uUseNormal', 'uUseAlbedo', 'uMapMask']
  .forEach((n) => (US[n] = gl.getUniformLocation(spriteProg, n)));
gl.useProgram(spriteProg);
gl.uniform1i(US.uAlbedo, 0); gl.uniform1i(US.uOriginal, 1); gl.uniform1i(US.uNormal, 2); gl.uniform1i(US.uPacked, 3); gl.uniform1i(US.uProbeTex, 4);

const UBr = { uSrc: gl.getUniformLocation(brightProg, 'uSrc'), uBloom: gl.getUniformLocation(brightProg, 'uBloom') };
gl.useProgram(brightProg); gl.uniform1i(UBr.uSrc, 0);

const UBl = { uSrc: gl.getUniformLocation(blurProg, 'uSrc'), uDir: gl.getUniformLocation(blurProg, 'uDir') };
gl.useProgram(blurProg); gl.uniform1i(UBl.uSrc, 0);

const UP = { uScene: gl.getUniformLocation(postProg, 'uScene'), uBloomTex: gl.getUniformLocation(postProg, 'uBloomTex'), uRawMode: gl.getUniformLocation(postProg, 'uRawMode'), uUseAces: gl.getUniformLocation(postProg, 'uUseAces'), uLutMode: gl.getUniformLocation(postProg, 'uLutMode'), uLutStr: gl.getUniformLocation(postProg, 'uLutStr') };
gl.useProgram(postProg); gl.uniform1i(UP.uScene, 0); gl.uniform1i(UP.uBloomTex, 1);

const blackTex = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, blackTex);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));

// FBOs
let sceneFbo = null, sceneTex = null, bloomFbo = null, bloomTex = null, bloomTmpFbo = null, bloomTmpTex = null;
let fboW = 0, fboH = 0;
const BL_W = 640, BL_H = 360;

function makeFbo(w, h) {
  const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  if (hasFloatExt) {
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
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, tex };
}

function ensureFbos(w, h) {
  if (!bloomFbo) {
    const b1 = makeFbo(BL_W, BL_H); bloomFbo = b1.fbo; bloomTex = b1.tex;
    const b2 = makeFbo(BL_W, BL_H); bloomTmpFbo = b2.fbo; bloomTmpTex = b2.tex;
  }
  if (w === fboW && h === fboH && sceneFbo) return;
  if (sceneFbo) { gl.deleteFramebuffer(sceneFbo); gl.deleteTexture(sceneTex); }
  const s = makeFbo(w, h); sceneFbo = s.fbo; sceneTex = s.tex;
  fboW = w; fboH = h;
}

// ---------------- Textures & Light Probe ----------------
let bgTex = null, probeTex = null;
const loadedSprites = {}; // { sprite: { albedo, original, normal, packed, aspect, bbox }, sprite2: ... }
let ready = false;

function createTex(img, mipmap = true) {
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  if (mipmap) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
  else { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

function buildLightProbe(img) {
  const pw = 32, ph = 18;
  const c = document.createElement('canvas'); c.width = pw; c.height = ph;
  const ctx = c.getContext('2d'); ctx.filter = 'blur(2.5px)'; ctx.drawImage(img, 0, 0, pw, ph);
  const prev = document.getElementById('probe-canvas');
  if (prev) { const pctx = prev.getContext('2d'); pctx.clearRect(0, 0, prev.width, prev.height); pctx.drawImage(c, 0, 0, prev.width, prev.height); }
  if (probeTex) gl.deleteTexture(probeTex);
  probeTex = createTex(c, false);
}

function buildPacked(rImg, gImg, bImg) {
  const w = rImg.naturalWidth || rImg.width, h = rImg.naturalHeight || rImg.height;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const get = (im) => { ctx.clearRect(0, 0, w, h); ctx.drawImage(im, 0, 0, w, h); return ctx.getImageData(0, 0, w, h).data; };
  const rD = get(rImg), gD = get(gImg), bD = get(bImg);
  const out = ctx.createImageData(w, h); const d = out.data;
  for (let i = 0; i < d.length; i += 4) { d[i] = rD[i]; d[i+1] = gD[i]; d[i+2] = bD[i]; d[i+3] = 255; }
  ctx.putImageData(out, 0, 0);
  return createTex(c, true);
}

function computeBbox(img) {
  const sw = 256, sh = 256;
  const c = document.createElement('canvas'); c.width = sw; c.height = sh;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, sw, sh);
  const d = ctx.getImageData(0, 0, sw, sh).data;
  let minX = sw, minY = sh, maxX = -1, maxY = -1;
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    if (d[(y * sw + x) * 4 + 3] > 8) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  if (maxX < minX) return [0, 0, 1, 1];
  const pad = 0.015;
  const u0 = Math.max(0, minX / sw - pad), v0 = Math.max(0, minY / sh - pad);
  const u1 = Math.min(1, (maxX + 1) / sw + pad), v1 = Math.min(1, (maxY + 1) / sh + pad);
  return [u0, v0, u1 - u0, v1 - v0];
}

function loadImg(url) {
  return new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => rej(new Error(url)); im.src = url; });
}

async function loadBackground(url) {
  const img = await loadImg(url);
  if (bgTex) gl.deleteTexture(bgTex);
  bgTex = createTex(img, true);
  buildLightProbe(img);
}

function buildAutoNormalFromAlpha(img) {
  const w = 256, h = 256;
  const c1 = document.createElement('canvas'); c1.width = w; c1.height = h;
  const ctx1 = c1.getContext('2d');
  ctx1.filter = 'blur(16px)';
  ctx1.drawImage(img, 0, 0, w, h);
  const src = ctx1.getImageData(0, 0, w, h).data;

  const out = new Uint8Array(w * h * 4);
  const gain = 3.2;
  for (let y = 0; y < h; y++) {
    const ym = Math.max(0, y - 1), yp = Math.min(h - 1, y + 1);
    for (let x = 0; x < w; x++) {
      const xm = Math.max(0, x - 1), xp = Math.min(w - 1, x + 1);
      const aL = src[(y * w + xm) * 4 + 3] / 255;
      const aR = src[(y * w + xp) * 4 + 3] / 255;
      const aU = src[(ym * w + x) * 4 + 3] / 255;
      const aD = src[(yp * w + x) * 4 + 3] / 255;
      let nx = -(aR - aL) * gain;
      let ny = (aD - aU) * gain;
      let nz = 0.65;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      const o = (y * w + x) * 4;
      out[o]     = Math.round((nx * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[o + 3] = 255;
    }
  }
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, out);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}

async function ensureSpriteSet(key) {
  if (loadedSprites[key]) return loadedSprites[key];
  const s = SPRITE_SETS[key] || SPRITE_SETS.sprite;
  const loadOpt = (url) => (url ? loadImg(url).catch(() => null) : Promise.resolve(null));
  const labData = localStorage.getItem(`vn_lab_normal_${key}`);
  const [alb, orig, norm, labImg, n1, n2, rough, spec, depth] = await Promise.all([
    loadImg(s.albedo), loadImg(s.original), loadImg(s.normal), loadOpt(labData), loadOpt(s.n1), loadOpt(s.n2),
    loadImg(s.roughness), loadImg(s.specular), loadImg(s.depth),
  ]);
  const normTex = createTex(norm, true);
  loadedSprites[key] = {
    albedo: createTex(alb, true),
    original: createTex(orig, true),
    normal: normTex,
    lab: labImg ? createTex(labImg, true) : normTex,
    n1: n1 ? createTex(n1, true) : normTex,
    n2: n2 ? createTex(n2, true) : normTex,
    autoNormal: buildAutoNormalFromAlpha(orig),
    packed: buildPacked(rough, spec, depth),
    aspect: alb.naturalWidth / alb.naturalHeight,
    texH: alb.naturalHeight,
    bbox: computeBbox(alb),
  };
  return loadedSprites[key];
}

// ---------------- Layout & Buffers ----------------
let sceneRect = { x: 0, y: 0, w: 1, h: 1, dpr: 1 };
function resize() {
  const wrap = document.getElementById('viewport-wrap');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = wrap.clientWidth, ch = wrap.clientHeight;
  glCanvas.width = Math.floor(cw * dpr); glCanvas.height = Math.floor(ch * dpr);
  overlayCanvas.width = Math.floor(cw * dpr); overlayCanvas.height = Math.floor(ch * dpr);
  overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  let w = cw, h = w / SCENE_ASPECT;
  if (h > ch) { h = ch; w = h * SCENE_ASPECT; }
  sceneRect = { x: (cw - w) * 0.5, y: (ch - h) * 0.5, w, h, dpr };
}
window.addEventListener('resize', resize);
resize();

const _pos = new Float32Array(MAX_LIGHTS * 3);
const _col = new Float32Array(MAX_LIGHTS * 3);
const _int = new Float32Array(MAX_LIGHTS);
const _bg  = new Float32Array(MAX_LIGHTS);
const _rad = new Float32Array(MAX_LIGHTS);
const _bgRad = new Float32Array(MAX_LIGHTS);
const _diff  = new Float32Array(MAX_LIGHTS);
const _typ = new Int32Array(MAX_LIGHTS);
const _dir = new Float32Array(MAX_LIGHTS * 2);
const _con = new Float32Array(MAX_LIGHTS);
const _feet = new Float32Array(8);
const spriteFocusMap = new Map();
const customSpriteNormals = new Map();
let lastFrameTime = 0;
let rawCompare = false;
const mapsEnabled = { normalSrc: 'normal', albedo: true, rough: true, spec: true, depth: true };

function hexToLin(hex, out, off) {
  const n = parseInt(hex.slice(1), 16);
  out[off]     = Math.pow(((n >> 16) & 255) / 255, 2.2);
  out[off + 1] = Math.pow(((n >> 8) & 255) / 255, 2.2);
  out[off + 2] = Math.pow((n & 255) / 255, 2.2);
}

function getSelSprite() { return state.sprites.find((s) => s.id === state.selectedSpriteId) || state.sprites[0]; }
function getSpriteRect(sp) {
  const asp = loadedSprites[sp.setKey]?.aspect || (1664 / 2449);
  const h = sp.scale, w = (h * asp) / SCENE_ASPECT;
  return [sp.x - w * 0.5, sp.y - h * 0.5, w, h];
}

// ---------------- Render Loop ----------------
function drawFrame(t) {
  const vx = Math.floor(sceneRect.x * sceneRect.dpr);
  const vy = Math.floor((glCanvas.height / sceneRect.dpr - (sceneRect.y + sceneRect.h)) * sceneRect.dpr);
  const vw = Math.max(64, Math.floor(sceneRect.w * sceneRect.dpr));
  const vh = Math.max(64, Math.floor(sceneRect.h * sceneRect.dpr));

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, glCanvas.width, glCanvas.height);
  gl.clearColor(0.03, 0.035, 0.045, 1.0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  if (!ready) return;

  ensureFbos(vw, vh);

  let count = 0;
  for (const l of state.lights) {
    if (!l.enabled || count >= MAX_LIGHTS) continue;
    const flick = l.flicker > 0 ? 1.0 + l.flicker * (Math.sin(t * 17.0 + l.id * 3.1) * 0.5 + Math.sin(t * 31.0 + l.id) * 0.3) : 1.0;
    _pos[count * 3] = l.x * SCENE_ASPECT; _pos[count * 3 + 1] = 1.0 - l.y; _pos[count * 3 + 2] = l.z;
    hexToLin(l.color, _col, count * 3);
    _int[count] = Math.max(0, l.intensity * flick);
    _bg[count]  = Math.max(0, l.bgGlow * flick);
    _rad[count] = l.radius;
    _bgRad[count] = l.bgRadius ?? l.radius;
    _diff[count] = l.diffusion ?? 0.0;
    _typ[count] = l.type === 'spot' ? 1 : 0;
    const ang = ((l.angle ?? 90) * Math.PI) / 180;
    _dir[count * 2] = Math.cos(ang); _dir[count * 2 + 1] = Math.sin(ang);
    _con[count] = Math.cos((((l.cone ?? 55) * 0.5) * Math.PI) / 180);
    count++;
  }

  const sortedSprites = [...state.sprites].sort((a, b) => a.z - b.z);
  for (let i = 0; i < sortedSprites.length && i < 4; i++) {
    _feet[i * 2] = sortedSprites[i].x;
    _feet[i * 2 + 1] = Math.min(0.98, sortedSprites[i].y + sortedSprites[i].scale * 0.45);
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFbo);
  gl.viewport(0, 0, vw, vh);
  gl.bindVertexArray(quadVao);

  // Pass 1: Baked Room Background + Additive Glow + Contact Shadows
  gl.disable(gl.BLEND);
  gl.useProgram(bgProg);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, bgTex);
  gl.uniform4f(UB.uRect, 0, 0, 1, 1); gl.uniform4f(UB.uUvRect, 0, 0, 1, 1);
  gl.uniform1f(UB.uAspect, SCENE_ASPECT);
  gl.uniform1i(UB.uLightCount, count);
  gl.uniform3fv(UB.uLightPos, _pos); gl.uniform3fv(UB.uLightColor, _col);
  gl.uniform1fv(UB.uLightBg, _bg); gl.uniform1fv(UB.uLightRad, _bgRad);
  gl.uniform1iv(UB.uLightType, _typ); gl.uniform2fv(UB.uLightDir, _dir); gl.uniform1fv(UB.uLightCone, _con);
  gl.uniform1f(UB.uContactShadow, state.style.shadow);
  gl.uniform1i(UB.uFootCount, Math.min(sortedSprites.length, 4));
  gl.uniform2fv(UB.uSpriteFeet, _feet);
  gl.uniform1i(UB.uRawMode, rawCompare ? 1 : 0);
  gl.drawArrays(gl.TRIANGLES, 0, 6);

  // Pass 2: Sprites (sorted back-to-front by Z)
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(spriteProg);
  gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, probeTex);
  gl.uniform1f(US.uAspect, SCENE_ASPECT);
  gl.uniform1f(US.uTime, t);
  gl.uniform1f(US.uBreathing, state.style.breathing);
  gl.uniform1f(US.uOrigBlend, state.style.origBlend);
  gl.uniform1f(US.uNormalStrength, state.style.normalStr);
  gl.uniform1f(US.uNormalSoft, state.style.normalSoft ?? 2.5);
  gl.uniform1f(US.uSpecStrength, state.style.spec);
  gl.uniform1f(US.uSss, state.style.sss);
  gl.uniform1f(US.uToon, state.style.toon);
  gl.uniform1f(US.uRim, state.style.rim);
  gl.uniform1f(US.uLightWrap, state.style.lightWrap ?? 0.45);
  gl.uniform1f(US.uShadowTint, state.style.shadowTint ?? 0.35);
  gl.uniform1f(US.uLineTint, state.style.lineTint ?? 0.55);
  gl.uniform1f(US.uProbeStrength, state.probe.strength);
  gl.uniform1f(US.uProbeDir, state.probe.dir);
  gl.uniform1f(US.uProbeExposure, state.probe.exposure);
  gl.uniform1i(US.uLightCount, count);
  gl.uniform3fv(US.uLightPos, _pos); gl.uniform3fv(US.uLightColor, _col);
  gl.uniform1fv(US.uLightInt, _int); gl.uniform1fv(US.uLightRad, _rad); gl.uniform1fv(US.uLightDiff, _diff);
  gl.uniform1iv(US.uLightType, _typ); gl.uniform2fv(US.uLightDir, _dir); gl.uniform1fv(US.uLightCone, _con);
  gl.uniform1i(US.uRawMode, rawCompare ? 1 : 0);
  gl.uniform1i(US.uUseNormal, mapsEnabled.normalSrc !== 'auto' ? 1 : 0);
  gl.uniform1i(US.uUseAlbedo, mapsEnabled.albedo ? 1 : 0);
  gl.uniform3f(US.uMapMask, mapsEnabled.rough ? 1 : 0, mapsEnabled.spec ? 1 : 0, mapsEnabled.depth ? 1 : 0);

  const dt = lastFrameTime > 0 ? Math.min(0.1, Math.max(0.001, t - lastFrameTime)) : 0.016;
  lastFrameTime = t;
  const focusLerp = Math.min(1.0, dt * 10.0);

  for (const sp of sortedSprites) {
    const tex = loadedSprites[sp.setKey];
    if (!tex) continue;
    const targetFocus = (state.activeSpeakerId == null || state.activeSpeakerId === sp.id) ? 1.0 : 0.0;
    const prevFocus = spriteFocusMap.has(sp.id) ? spriteFocusMap.get(sp.id) : targetFocus;
    const curFocus = prevFocus + (targetFocus - prevFocus) * focusLerp;
    spriteFocusMap.set(sp.id, curFocus);
    const unfocus = 1.0 - curFocus;
    const spBlur = unfocus * (state.style.unfocusBlur ?? 1.8);
    const spDim = unfocus * (state.style.unfocusDim ?? 0.20);
    const diffScale = (state.activeSpeakerId != null && (state.style.focusClearsDiff ?? true)) ? unfocus : 1.0;

    const customN = customSpriteNormals.get(sp.id);
    const nTex = customN || (mapsEnabled.normalSrc === 'auto' ? tex.autoNormal
      : (mapsEnabled.normalSrc === 'lab' ? tex.lab
      : (mapsEnabled.normalSrc === 'n1' ? tex.n1
      : (mapsEnabled.normalSrc === 'n2' ? tex.n2 : tex.normal))));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, mapsEnabled.albedo ? tex.albedo : tex.original);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex.original);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, nTex);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tex.packed);
    const sr = getSpriteRect(sp), bb = tex.bbox;
    const u0 = sp.flipX ? (1.0 - bb[0] - bb[2]) : bb[0];
    gl.uniform4f(US.uUvRect, bb[0], bb[1], bb[2], bb[3]);
    gl.uniform4f(US.uRect, sr[0] + u0 * sr[2], sr[1] + bb[1] * sr[3], sr[2] * bb[2], sr[3] * bb[3]);
    gl.uniform1f(US.uSpriteZ, sp.z);
    gl.uniform1i(US.uFlipX, sp.flipX ? 1 : 0);
    gl.uniform1f(US.uSpriteBlur, spBlur);
    gl.uniform1f(US.uSpriteDim, spDim);
    gl.uniform1f(US.uDiffScale, diffScale);
    const spPxH = Math.max(32, sr[3] * vh);
    gl.uniform1f(US.uBaseLod, Math.max(0.0, Math.log2((tex.texH || 2048) / spPxH) - 1.0));
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  // Pass 3: Optional Soft 640x360 Bloom + ACES Post
  gl.disable(gl.BLEND);
  const useBloom = !rawCompare && state.probe.bloom > 0.005;
  if (useBloom) {
    gl.viewport(0, 0, BL_W, BL_H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, bloomFbo);
    gl.useProgram(brightProg);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.uniform1f(UBr.uBloom, state.probe.bloom);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    gl.useProgram(blurProg);
    gl.bindFramebuffer(gl.FRAMEBUFFER, bloomTmpFbo);
    gl.bindTexture(gl.TEXTURE_2D, bloomTex);
    gl.uniform2f(UBl.uDir, 1.5 / BL_W, 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    gl.bindFramebuffer(gl.FRAMEBUFFER, bloomFbo);
    gl.bindTexture(gl.TEXTURE_2D, bloomTmpTex);
    gl.uniform2f(UBl.uDir, 0.0, 1.5 / BL_H);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(vx, vy, vw, vh);
  gl.useProgram(postProg);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneTex);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, useBloom ? bloomTex : blackTex);
  gl.uniform1i(UP.uRawMode, rawCompare ? 1 : 0);
  gl.uniform1i(UP.uUseAces, state.probe.aces ? 1 : 0);
  gl.uniform1i(UP.uLutMode, state.probe.lutMode ?? 0);
  gl.uniform1f(UP.uLutStr, state.probe.lutStr ?? 0.50);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

function sceneToScreen(u, v) { return { x: sceneRect.x + u * sceneRect.w, y: sceneRect.y + v * sceneRect.h }; }
function screenToScene(sx, sy) { return { u: (sx - sceneRect.x) / sceneRect.w, v: (sy - sceneRect.y) / sceneRect.h }; }

// ---------------- Atmospheric Particles (2-layer depth + light-reactive) ----------------
const MAX_PT = 200;
const particles = Array.from({ length: MAX_PT }, (_, i) => ({
  x: Math.random(), y: Math.random(),
  z: (i < 44) ? (0.75 + Math.random() * 0.25) : (0.15 + Math.random() * 0.55),
  phase: Math.random() * Math.PI * 2,
  speed: 0.6 + Math.random() * 0.8,
  size: 0.7 + Math.random() * 0.7,
}));

function drawParticles(ctx, ox, oy, rw, rh, dt, t) {
  const mode = state.probe.particles || 'off';
  if (mode === 'off' || rawCompare) return;
  const count = Math.min(MAX_PT, Math.round(MAX_PT * (state.probe.ptAmt ?? 0.70) / 2.0));
  const szMul = state.probe.ptSize ?? 1.0;
  const spMul = state.probe.ptSpeed ?? 1.0;
  const wind = state.probe.ptWind ?? 0.0;
  const alMul = state.probe.ptAlpha ?? 1.0;
  const useLit = state.probe.ptLit ?? true;
  const baseHex = state.probe.ptColor || '#ebf0fa';
  const bn = parseInt(baseHex.slice(1), 16);
  const br0 = (bn >> 16) & 255, bg0 = (bn >> 8) & 255, bb0 = bn & 255;

  ctx.save();
  ctx.beginPath(); ctx.rect(ox, oy, rw, rh); ctx.clip();

  for (let i = 0; i < count; i++) {
    const p = particles[i];
    const sp = p.speed * (0.45 + p.z * 0.85) * spMul;
    const wPush = wind * 0.14 * dt * sp;
    if (mode === 'dust') {
      p.x += Math.sin(t * 0.35 + p.phase) * 0.008 * dt * sp + wPush * 0.4;
      p.y += (Math.cos(t * 0.28 + p.phase) * 0.006 - 0.004) * dt * sp;
    } else if (mode === 'snow') {
      p.x += (Math.sin(t * 0.9 + p.phase) * 0.025 + 0.012) * dt * sp + wPush;
      p.y += 0.085 * dt * sp;
    } else if (mode === 'rain') {
      p.x += (-0.10 + wind * 0.22) * dt * sp;
      p.y += 1.15 * dt * sp;
    } else if (mode === 'embers') {
      p.x += Math.sin(t * 1.4 + p.phase) * 0.03 * dt * sp + wPush * 0.6;
      p.y -= 0.09 * dt * sp;
    }
    if (p.x < -0.05) p.x += 1.10; else if (p.x > 1.05) p.x -= 1.10;
    if (p.y < -0.05) p.y += 1.10; else if (p.y > 1.05) p.y -= 1.10;

    const sx = ox + p.x * rw, sy = oy + p.y * rh;
    let lr = br0, lg = bg0, lb = bb0, lBoost = 0;
    if (mode === 'embers' && baseHex === '#ebf0fa') { lr = 255; lg = 145; lb = 55; lBoost = 0.6; }
    if (useLit) {
      for (const l of state.lights) {
        if (!l.enabled) continue;
        const d = Math.hypot((p.x - l.x) * SCENE_ASPECT, p.y - l.y, (p.z - l.z) * 0.9);
        const w = Math.max(0, 1.0 - d / Math.max(0.15, l.radius * 1.35));
        if (w > 0.01) {
          const n = parseInt(l.color.slice(1), 16);
          const cr = (n >> 16) & 255, cg = (n >> 8) & 255, cb = n & 255;
          const k = Math.min(1, w * w * 0.85);
          lr = lr * (1 - k) + cr * k; lg = lg * (1 - k) + cg * k; lb = lb * (1 - k) + cb * k;
          lBoost = Math.min(1, lBoost + w * 0.7);
        }
      }
    }

    const r = Math.round(lr), g = Math.round(lg), b = Math.round(lb);
    if (mode === 'rain') {
      const len = (14 + p.z * 24) * p.size * szMul;
      const tilt = (-0.10 + wind * 0.22) * 0.9;
      ctx.strokeStyle = `rgba(${r},${g},${b},${Math.min(1, (0.16 + p.z * 0.24) * alMul).toFixed(3)})`;
      ctx.lineWidth = (0.8 + p.z * 0.8) * Math.min(1.8, szMul);
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + len * tilt, sy + len); ctx.stroke();
    } else {
      const isFront = p.z > 0.72;
      const rad = (mode === 'dust' ? (1.4 + p.z * 3.8) : (mode === 'snow' ? (1.6 + p.z * 5.2) : (1.5 + p.z * 3.5))) * p.size * szMul;
      const baseAlpha = Math.min(1, (mode === 'dust' ? (0.14 + lBoost * 0.42) : (mode === 'embers' ? (0.45 + 0.35 * Math.sin(t * 5.0 + p.phase)) : (0.28 + p.z * 0.35))) * (isFront ? 0.65 : 1.0) * alMul);
      const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad);
      grad.addColorStop(0, `rgba(${r},${g},${b},${baseAlpha.toFixed(3)})`);
      grad.addColorStop(isFront ? 0.45 : 0.6, `rgba(${r},${g},${b},${(baseAlpha * 0.45).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(sx, sy, rad, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

let lastOverlayTime = 0;
function drawOverlay(t = 0) {
  const ctx = overlayCtx;
  const dt = lastOverlayTime > 0 ? Math.min(0.05, Math.max(0.001, t - lastOverlayTime)) : 0.016;
  lastOverlayTime = t;
  ctx.clearRect(0, 0, overlayCanvas.width / sceneRect.dpr, overlayCanvas.height / sceneRect.dpr);
  drawParticles(ctx, sceneRect.x, sceneRect.y, sceneRect.w, sceneRect.h, dt, t);
  if (!state.showGizmos) return;
  for (const l of state.lights) {
    const p = sceneToScreen(l.x, l.y);
    const sel = l.id === state.selectedLightId;
    ctx.save();
    if (sel && l.enabled) {
      ctx.strokeStyle = l.color + '55'; ctx.lineWidth = 1.2; ctx.setLineDash([5, 5]);
      if (l.type === 'spot') {
        const ang = ((l.angle ?? 90) * Math.PI) / 180, half = (((l.cone ?? 55) * 0.5) * Math.PI) / 180;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.arc(p.x, p.y, l.radius * sceneRect.h * 0.65, ang - half, ang + half); ctx.closePath(); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, l.radius * sceneRect.h, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    ctx.beginPath(); ctx.arc(p.x, p.y, sel ? 9 : 7, 0, Math.PI * 2);
    ctx.fillStyle = l.enabled ? l.color : '#555'; ctx.fill();
    ctx.lineWidth = sel ? 2.5 : 1.5; ctx.strokeStyle = sel ? '#fff' : 'rgba(255,255,255,0.65)'; ctx.stroke();
    ctx.font = '600 10.5px sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.fillText(`${l.type === 'spot' ? '🔦' : ''}#${l.id} Z:${l.z.toFixed(2)}`, p.x, p.y - 14);
    ctx.restore();
  }
}

function render(ms) {
  const t = ms * 0.001;
  drawFrame(t);
  drawOverlay(t);
  requestAnimationFrame(render);
}

// ---------------- Pointer & Drag-Drop ----------------
let dragLight = null, dragSprite = null, dragOff = { x: 0, y: 0 };

function findLight(sx, sy) {
  for (let i = state.lights.length - 1; i >= 0; i--) {
    const p = sceneToScreen(state.lights[i].x, state.lights[i].y);
    if (Math.hypot(sx - p.x, sy - p.y) <= 18) return state.lights[i];
  }
  return null;
}

function findSprite(uv) {
  const sorted = [...state.sprites].sort((a, b) => b.z - a.z);
  for (const sp of sorted) {
    const r = getSpriteRect(sp);
    if (uv.u >= r[0] && uv.u <= r[0] + r[2] && uv.v >= r[1] && uv.v <= r[1] + r[3]) return sp;
  }
  return getSelSprite();
}

overlayCanvas.addEventListener('mousedown', (e) => {
  const r = overlayCanvas.getBoundingClientRect();
  const sx = e.clientX - r.left, sy = e.clientY - r.top;
  if (e.button === 2) {
    const uv = screenToScene(sx, sy);
    if (uv.u >= 0 && uv.u <= 1 && uv.v >= 0 && uv.v <= 1) addLight(uv.u, uv.v);
    return;
  }
  if (e.button !== 0) return;
  if (state.showGizmos) {
    const hit = findLight(sx, sy);
    if (hit) { dragLight = hit; state.selectedLightId = hit.id; syncLightsUI(); return; }
  }
  if (state.dragSpriteMode) {
    const uv = screenToScene(sx, sy);
    const sp = findSprite(uv);
    if (sp) { state.selectedSpriteId = sp.id; dragSprite = sp; dragOff.x = uv.u - sp.x; dragOff.y = uv.v - sp.y; syncSpritesUI(); }
  }
});

window.addEventListener('mousemove', (e) => {
  const r = overlayCanvas.getBoundingClientRect();
  const uv = screenToScene(e.clientX - r.left, e.clientY - r.top);
  if (dragLight) { dragLight.x = Math.max(-0.1, Math.min(1.1, uv.u)); dragLight.y = Math.max(-0.1, Math.min(1.1, uv.v)); scheduleSave(); }
  else if (dragSprite) {
    dragSprite.x = Math.max(0.0, Math.min(1.0, uv.u - dragOff.x));
    dragSprite.y = Math.max(0.0, Math.min(1.1, uv.v - dragOff.y));
    if (dragSprite.id === state.selectedSpriteId) {
      $('sp-x').value = dragSprite.x; $('val-sp-x').textContent = dragSprite.x.toFixed(2);
      $('sp-y').value = dragSprite.y; $('val-sp-y').textContent = dragSprite.y.toFixed(2);
    }
    scheduleSave();
  }
});
window.addEventListener('mouseup', () => { dragLight = null; dragSprite = null; });
overlayCanvas.addEventListener('contextmenu', (e) => e.preventDefault());

overlayCanvas.addEventListener('wheel', (e) => {
  const r = overlayCanvas.getBoundingClientRect();
  const hit = state.showGizmos ? findLight(e.clientX - r.left, e.clientY - r.top) : null;
  if (hit) {
    e.preventDefault(); hit.z = Math.max(0.05, Math.min(1.2, hit.z - Math.sign(e.deltaY) * 0.04)); syncLightsUI(); scheduleSave();
  } else if (state.dragSpriteMode) {
    e.preventDefault(); const sp = getSelSprite();
    if (sp) { sp.scale = Math.max(0.25, Math.min(1.5, sp.scale - Math.sign(e.deltaY) * 0.04)); syncSpritesUI(); scheduleSave(); }
  }
}, { passive: false });

const dropOverlay = document.getElementById('drop-overlay');
let dragCnt = 0;
window.addEventListener('dragenter', (e) => { e.preventDefault(); dragCnt++; dropOverlay.classList.remove('hidden'); });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('dragleave', () => { dragCnt--; if (dragCnt <= 0) { dragCnt = 0; dropOverlay.classList.add('hidden'); } });
window.addEventListener('drop', (e) => {
  e.preventDefault(); dragCnt = 0; dropOverlay.classList.add('hidden');
  const f = Array.from(e.dataTransfer.files).find((x) => x.type.startsWith('image/'));
  if (!f) return;
  const url = URL.createObjectURL(f);
  loadBackground(url).then(() => URL.revokeObjectURL(url));
});

function captureScreen() {
  if (!ready) return;
  const sx = Math.floor(sceneRect.x * sceneRect.dpr), sy = Math.floor(sceneRect.y * sceneRect.dpr);
  const sw = Math.floor(sceneRect.w * sceneRect.dpr), sh = Math.floor(sceneRect.h * sceneRect.dpr);
  drawFrame(performance.now() * 0.001); gl.finish();
  const out = document.createElement('canvas'); out.width = sw; out.height = sh;
  const octx = out.getContext('2d');
  octx.drawImage(glCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  drawParticles(octx, 0, 0, sw, sh, 0, performance.now() * 0.001);
  out.toBlob((b) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(b);
    a.download = `vn_scene_${Date.now()}.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, 'image/png');
}

// ---------------- UI Wiring ----------------
const $ = (id) => document.getElementById(id);
const syncers = [];
function bindSlider(id, valId, get, set, fmt = (v) => v.toFixed(2)) {
  const el = $(id), vEl = $(valId);
  el.addEventListener('input', () => { const v = parseFloat(el.value); set(v); vEl.textContent = fmt(v); scheduleSave(); });
  syncers.push(() => { const v = get(); el.value = v; vEl.textContent = fmt(v); });
}

function addLight(x = 0.5, y = 0.5) {
  if (state.lights.length >= MAX_LIGHTS) return;
  const l = { id: state.nextLightId++, enabled: true, type: 'point', x, y, z: 0.55, color: '#ffaa55', intensity: 1.8, bgGlow: 0.35, radius: 0.55, bgRadius: 0.35, angle: 90, cone: 55, flicker: 0.08, diffusion: 0.0 };
  state.lights.push(l); state.selectedLightId = l.id; syncLightsUI(); scheduleSave();
}
function getSelLight() { return state.lights.find((l) => l.id === state.selectedLightId) || null; }

function syncLightsUI() {
  $('light-count').textContent = state.lights.length;
  const list = $('lights-list'); list.innerHTML = '';
  for (const l of state.lights) {
    const div = document.createElement('div');
    div.className = 'light-item' + (l.id === state.selectedLightId ? ' selected' : '');
    div.innerHTML = `<div class="light-item-left"><span class="light-swatch" style="background:${l.enabled ? l.color : '#444'}"></span><span>${l.type === 'spot' ? '🔦 ' : ''}Свет #${l.id}</span></div><span class="light-meta">Z:${l.z.toFixed(2)}</span>`;
    div.addEventListener('click', () => { state.selectedLightId = l.id; syncLightsUI(); });
    list.appendChild(div);
  }
  const s = getSelLight();
  $('sel-light-box').classList.toggle('hidden', !s);
  if (!s) return;
  $('sel-light-title').textContent = `Свет #${s.id}`;
  $('l-enabled').checked = s.enabled; $('l-type').value = s.type || 'point';
  $('spot-box').classList.toggle('hidden', s.type !== 'spot');
  $('l-color').value = s.color;
  $('l-int').value = s.intensity; $('val-l-int').textContent = s.intensity.toFixed(2);
  $('l-bg').value = s.bgGlow; $('val-l-bg').textContent = s.bgGlow.toFixed(2);
  $('l-rad').value = s.radius; $('val-l-rad').textContent = s.radius.toFixed(2);
  const bgr = s.bgRadius ?? s.radius;
  $('l-bgrad').value = bgr; $('val-l-bgrad').textContent = bgr.toFixed(2);
  $('l-z').value = s.z; $('val-l-z').textContent = s.z.toFixed(2);
  $('l-angle').value = s.angle ?? 90; $('val-l-angle').textContent = `${Math.round(s.angle ?? 90)}°`;
  $('l-cone').value = s.cone ?? 55; $('val-l-cone').textContent = `${Math.round(s.cone ?? 55)}°`;
  $('l-flicker').value = s.flicker; $('val-l-flicker').textContent = s.flicker.toFixed(2);
  const diff = s.diffusion ?? 0.0;
  $('l-diff').value = diff; $('val-l-diff').textContent = diff.toFixed(2);
}

function syncSpritesUI() {
  $('sp-count').textContent = state.sprites.length;
  const list = $('sprites-list'); list.innerHTML = '';
  for (const sp of state.sprites) {
    const div = document.createElement('div');
    const isSpk = state.activeSpeakerId === sp.id;
    div.className = 'light-item' + (sp.id === state.selectedSpriteId ? ' selected' : '');
    div.innerHTML = `<span>Персонаж #${sp.id} (${sp.setKey})</span><div style="display:flex;align-items:center;gap:6px"><button class="btn small ${isSpk ? 'active' : ''}" data-spk="${sp.id}" title="Фокус говорящего">🎙</button><span class="light-meta">Z:${sp.z.toFixed(2)}</span></div>`;
    div.addEventListener('click', (e) => {
      if (e.target.closest('[data-spk]')) {
        state.activeSpeakerId = (state.activeSpeakerId === sp.id) ? null : sp.id;
        syncSpritesUI(); scheduleSave();
        return;
      }
      state.selectedSpriteId = sp.id; syncSpritesUI();
    });
    list.appendChild(div);
  }
  const s = getSelSprite();
  if (!s) return;
  $('sel-sp-title').textContent = `Персонаж #${s.id}`;
  $('btn-sp-speak').classList.toggle('active', state.activeSpeakerId === s.id);
  $('btn-focus-all').classList.toggle('active', state.activeSpeakerId == null);
  $('sp-focus-clears').checked = state.style.focusClearsDiff ?? true;
  $('sprite-select').value = s.setKey;
  const hasCustN = customSpriteNormals.has(s.id);
  $('btn-sp-load-norm').textContent = hasCustN ? '📁 Своя ✓' : '📁 Загрузить';
  $('btn-sp-load-norm').classList.toggle('active', hasCustN);
  $('btn-sp-clear-norm').classList.toggle('hidden', !hasCustN);
  $('sp-flipx').checked = !!s.flipX;
  $('sp-x').value = s.x; $('val-sp-x').textContent = s.x.toFixed(2);
  $('sp-y').value = s.y; $('val-sp-y').textContent = s.y.toFixed(2);
  $('sp-scale').value = s.scale; $('val-sp-scale').textContent = s.scale.toFixed(2);
  $('sp-z').value = s.z; $('val-sp-z').textContent = s.z.toFixed(2);
}

$('btn-add-sprite').addEventListener('click', () => {
  if (state.sprites.length >= 4) return;
  const nextSet = state.sprites.length === 1 ? 'sprite2' : 'sprite';
  const sp = { id: state.nextSpriteId++, setKey: nextSet, x: state.sprites.length === 1 ? 0.68 : 0.30, y: 0.62, scale: 0.80, z: 0.48, flipX: false };
  state.sprites.push(sp); state.selectedSpriteId = sp.id;
  ensureSpriteSet(sp.setKey).then(() => { syncSpritesUI(); scheduleSave(); });
});
$('btn-del-sprite').addEventListener('click', () => {
  if (state.sprites.length <= 1) return;
  if (state.activeSpeakerId === state.selectedSpriteId) state.activeSpeakerId = null;
  spriteFocusMap.delete(state.selectedSpriteId);
  if (customSpriteNormals.has(state.selectedSpriteId)) {
    gl.deleteTexture(customSpriteNormals.get(state.selectedSpriteId));
    customSpriteNormals.delete(state.selectedSpriteId);
  }
  state.sprites = state.sprites.filter((s) => s.id !== state.selectedSpriteId);
  state.selectedSpriteId = state.sprites[0].id; syncSpritesUI(); scheduleSave();
});
$('btn-sp-load-norm').addEventListener('click', () => $('file-sp-norm').click());
$('file-sp-norm').addEventListener('change', (e) => {
  const f = e.target.files[0], s = getSelSprite();
  e.target.value = '';
  if (!f || !s) return;
  const url = URL.createObjectURL(f);
  loadImg(url).then((img) => {
    URL.revokeObjectURL(url);
    if (customSpriteNormals.has(s.id)) gl.deleteTexture(customSpriteNormals.get(s.id));
    customSpriteNormals.set(s.id, createTex(img, true));
    syncSpritesUI();
  });
});
$('btn-sp-clear-norm').addEventListener('click', () => {
  const s = getSelSprite(); if (!s) return;
  if (customSpriteNormals.has(s.id)) { gl.deleteTexture(customSpriteNormals.get(s.id)); customSpriteNormals.delete(s.id); }
  syncSpritesUI();
});
$('btn-sp-speak').addEventListener('click', () => {
  const s = getSelSprite(); if (!s) return;
  state.activeSpeakerId = (state.activeSpeakerId === s.id) ? null : s.id;
  syncSpritesUI(); scheduleSave();
});
$('btn-focus-all').addEventListener('click', () => { state.activeSpeakerId = null; syncSpritesUI(); scheduleSave(); });
$('sp-focus-clears').addEventListener('change', (e) => { state.style.focusClearsDiff = e.target.checked; scheduleSave(); });

$('sprite-select').addEventListener('change', (e) => { const s = getSelSprite(); if (s) { s.setKey = e.target.value; ensureSpriteSet(s.setKey).then(() => { syncSpritesUI(); scheduleSave(); }); } });
$('sp-flipx').addEventListener('change', (e) => { const s = getSelSprite(); if (s) { s.flipX = e.target.checked; scheduleSave(); } });
$('sp-x').addEventListener('input', (e) => { const s = getSelSprite(); if (s) { s.x = +e.target.value; $('val-sp-x').textContent = s.x.toFixed(2); scheduleSave(); } });
$('sp-y').addEventListener('input', (e) => { const s = getSelSprite(); if (s) { s.y = +e.target.value; $('val-sp-y').textContent = s.y.toFixed(2); scheduleSave(); } });
$('sp-scale').addEventListener('input', (e) => { const s = getSelSprite(); if (s) { s.scale = +e.target.value; $('val-sp-scale').textContent = s.scale.toFixed(2); scheduleSave(); } });
$('sp-z').addEventListener('input', (e) => { const s = getSelSprite(); if (s) { s.z = +e.target.value; $('val-sp-z').textContent = s.z.toFixed(2); syncSpritesUI(); scheduleSave(); } });

$('l-enabled').addEventListener('change', (e) => { const s = getSelLight(); if (s) { s.enabled = e.target.checked; syncLightsUI(); scheduleSave(); } });
$('l-type').addEventListener('change', (e) => { const s = getSelLight(); if (s) { s.type = e.target.value; syncLightsUI(); scheduleSave(); } });
$('l-color').addEventListener('input', (e) => { const s = getSelLight(); if (s) { s.color = e.target.value; syncLightsUI(); scheduleSave(); } });
$('l-int').addEventListener('input', (e) => { const s = getSelLight(); if (s) { s.intensity = +e.target.value; $('val-l-int').textContent = s.intensity.toFixed(2); scheduleSave(); } });
$('l-bg').addEventListener('input', (e) => { const s = getSelLight(); if (s) { s.bgGlow = +e.target.value; $('val-l-bg').textContent = s.bgGlow.toFixed(2); scheduleSave(); } });
$('l-rad').addEventListener('input', (e) => { const s = getSelLight(); if (s) { s.radius = +e.target.value; $('val-l-rad').textContent = s.radius.toFixed(2); scheduleSave(); } });
$('l-bgrad').addEventListener('input', (e) => { const s = getSelLight(); if (s) { s.bgRadius = +e.target.value; $('val-l-bgrad').textContent = s.bgRadius.toFixed(2); scheduleSave(); } });
$('l-z').addEventListener('input', (e) => { const s = getSelLight(); if (s) { s.z = +e.target.value; $('val-l-z').textContent = s.z.toFixed(2); syncLightsUI(); scheduleSave(); } });
$('l-angle').addEventListener('input', (e) => { const s = getSelLight(); if (s) { s.angle = +e.target.value; $('val-l-angle').textContent = `${Math.round(s.angle)}°`; scheduleSave(); } });
$('l-cone').addEventListener('input', (e) => { const s = getSelLight(); if (s) { s.cone = +e.target.value; $('val-l-cone').textContent = `${Math.round(s.cone)}°`; scheduleSave(); } });
$('l-flicker').addEventListener('input', (e) => { const s = getSelLight(); if (s) { s.flicker = +e.target.value; $('val-l-flicker').textContent = s.flicker.toFixed(2); scheduleSave(); } });
$('l-diff').addEventListener('input', (e) => { const s = getSelLight(); if (s) { s.diffusion = +e.target.value; $('val-l-diff').textContent = s.diffusion.toFixed(2); scheduleSave(); } });
$('btn-del-light').addEventListener('click', () => { state.lights = state.lights.filter((l) => l.id !== state.selectedLightId); state.selectedLightId = state.lights[0]?.id ?? null; syncLightsUI(); scheduleSave(); });

$('use-aces').addEventListener('change', (e) => { state.probe.aces = e.target.checked; scheduleSave(); });
$('lut-mode').addEventListener('change', (e) => { state.probe.lutMode = parseInt(e.target.value, 10) || 0; scheduleSave(); });
$('pt-mode').addEventListener('change', (e) => {
  state.probe.particles = e.target.value;
  $('pt-box').classList.toggle('hidden', state.probe.particles === 'off');
  scheduleSave();
});
$('pt-color').addEventListener('input', (e) => { state.probe.ptColor = e.target.value; scheduleSave(); });
$('pt-lit').addEventListener('change', (e) => { state.probe.ptLit = e.target.checked; scheduleSave(); });
function syncMapsUI() {
  $('map-normal-src').value = mapsEnabled.normalSrc;
  $('map-albedo').checked = mapsEnabled.albedo;
  $('map-rough').checked = mapsEnabled.rough;
  $('map-spec').checked = mapsEnabled.spec;
  $('map-depth').checked = mapsEnabled.depth;
  const allOff = mapsEnabled.normalSrc === 'auto' && !mapsEnabled.albedo && !mapsEnabled.rough && !mapsEnabled.spec && !mapsEnabled.depth;
  $('btn-nomaps').classList.toggle('active', allOff);
}
$('map-normal-src').addEventListener('change', (e) => { mapsEnabled.normalSrc = e.target.value; syncMapsUI(); });
['albedo', 'rough', 'spec', 'depth'].forEach((k) => {
  $(`map-${k}`).addEventListener('change', (e) => { mapsEnabled[k] = e.target.checked; syncMapsUI(); });
});
$('btn-nomaps').addEventListener('click', () => {
  const anyOn = mapsEnabled.normalSrc !== 'auto' || mapsEnabled.albedo || mapsEnabled.rough || mapsEnabled.spec || mapsEnabled.depth;
  const next = !anyOn;
  mapsEnabled.normalSrc = next ? 'normal' : 'auto';
  mapsEnabled.albedo = mapsEnabled.rough = mapsEnabled.spec = mapsEnabled.depth = next;
  syncMapsUI();
});
$('btn-raw').addEventListener('click', (e) => { rawCompare = !rawCompare; e.target.classList.toggle('active', rawCompare); });
$('btn-screen').addEventListener('click', captureScreen);
$('btn-add-light').addEventListener('click', () => addLight(0.5, 0.5));
$('btn-add-light-side').addEventListener('click', () => addLight(0.5, 0.5));
$('btn-gizmos').addEventListener('click', (e) => { state.showGizmos = !state.showGizmos; e.target.textContent = `Маркеры: ${state.showGizmos ? 'ВКЛ' : 'ВЫКЛ'}`; e.target.classList.toggle('active', state.showGizmos); });
$('btn-drag-sprite').addEventListener('click', (e) => { state.dragSpriteMode = !state.dragSpriteMode; e.target.classList.toggle('active', state.dragSpriteMode); });
$('btn-reset').addEventListener('click', () => { localStorage.removeItem(STORAGE_KEY); spriteFocusMap.clear(); state = createDefaultState(); syncAllUI(); Promise.all([loadBackground(BG_PRESETS[state.bgKey]), ...state.sprites.map((s) => ensureSpriteSet(s.setKey))]); });

$('btn-export-json').addEventListener('click', () => {
  const b = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `vn_preset_${Date.now()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
});
$('btn-import-json').addEventListener('click', () => $('file-import-json').click());
$('file-import-json').addEventListener('change', (e) => {
  const f = e.target.files[0]; if (!f) return;
  e.target.value = '';
  f.text().then(async (txt) => {
    spriteFocusMap.clear();
    state = hydrateState(JSON.parse(txt));
    await Promise.all([loadBackground(BG_PRESETS[state.bgKey] || BG_PRESETS.room), ...state.sprites.map((s) => ensureSpriteSet(s.setKey))]);
    syncAllUI(); scheduleSave();
  });
});

document.querySelectorAll('#bg-bar .chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#bg-bar .chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active'); state.bgKey = btn.dataset.bg;
    loadBackground(BG_PRESETS[state.bgKey]); scheduleSave();
  });
});

bindSlider('probe-str', 'val-probe-str', () => state.probe.strength, (v) => (state.probe.strength = v));
bindSlider('probe-dir', 'val-probe-dir', () => state.probe.dir, (v) => (state.probe.dir = v));
bindSlider('probe-exp', 'val-probe-exp', () => state.probe.exposure, (v) => (state.probe.exposure = v));
bindSlider('bloom', 'val-bloom', () => state.probe.bloom, (v) => (state.probe.bloom = v));
bindSlider('lut-str', 'val-lut-str', () => state.probe.lutStr ?? 0.50, (v) => (state.probe.lutStr = v));
bindSlider('pt-amt', 'val-pt-amt', () => state.probe.ptAmt ?? 0.70, (v) => (state.probe.ptAmt = v));
bindSlider('pt-size', 'val-pt-size', () => state.probe.ptSize ?? 1.0, (v) => (state.probe.ptSize = v));
bindSlider('pt-speed', 'val-pt-speed', () => state.probe.ptSpeed ?? 1.0, (v) => (state.probe.ptSpeed = v));
bindSlider('pt-wind', 'val-pt-wind', () => state.probe.ptWind ?? 0.0, (v) => (state.probe.ptWind = v));
bindSlider('pt-alpha', 'val-pt-alpha', () => state.probe.ptAlpha ?? 1.0, (v) => (state.probe.ptAlpha = v));
bindSlider('sp-orig', 'val-sp-orig', () => state.style.origBlend, (v) => (state.style.origBlend = v), (v) => `${Math.round(v * 100)}%`);
bindSlider('sp-toon', 'val-sp-toon', () => state.style.toon, (v) => (state.style.toon = v));
bindSlider('sp-rim', 'val-sp-rim', () => state.style.rim, (v) => (state.style.rim = v));
bindSlider('sp-wrap', 'val-sp-wrap', () => state.style.lightWrap ?? 0.45, (v) => (state.style.lightWrap = v));
bindSlider('sp-tint', 'val-sp-tint', () => state.style.shadowTint ?? 0.35, (v) => (state.style.shadowTint = v));
bindSlider('sp-line', 'val-sp-line', () => state.style.lineTint ?? 0.55, (v) => (state.style.lineTint = v));
bindSlider('sp-spec', 'val-sp-spec', () => state.style.spec, (v) => (state.style.spec = v));
bindSlider('sp-sss', 'val-sp-sss', () => state.style.sss, (v) => (state.style.sss = v));
bindSlider('sp-norm', 'val-sp-norm', () => state.style.normalStr, (v) => (state.style.normalStr = v));
bindSlider('sp-nsoft', 'val-sp-nsoft', () => state.style.normalSoft ?? 2.5, (v) => (state.style.normalSoft = v), (v) => v.toFixed(1));
bindSlider('sp-breath', 'val-sp-breath', () => state.style.breathing, (v) => (state.style.breathing = v));
bindSlider('sp-shadow', 'val-sp-shadow', () => state.style.shadow, (v) => (state.style.shadow = v));
bindSlider('sp-unfocus-blur', 'val-sp-unfocus-blur', () => state.style.unfocusBlur ?? 1.8, (v) => (state.style.unfocusBlur = v), (v) => v.toFixed(1));
bindSlider('sp-unfocus-dim', 'val-sp-unfocus-dim', () => state.style.unfocusDim ?? 0.20, (v) => (state.style.unfocusDim = v));

function syncAllUI() {
  syncers.forEach((fn) => fn());
  syncLightsUI();
  syncSpritesUI();
  document.querySelectorAll('#bg-bar .chip').forEach((b) => b.classList.toggle('active', b.dataset.bg === state.bgKey));
  $('btn-gizmos').textContent = `Маркеры: ${state.showGizmos ? 'ВКЛ' : 'ВЫКЛ'}`;
  $('btn-gizmos').classList.toggle('active', state.showGizmos);
  $('btn-drag-sprite').classList.toggle('active', state.dragSpriteMode);
  $('use-aces').checked = !!state.probe.aces;
  $('lut-mode').value = String(state.probe.lutMode ?? 0);
  $('pt-mode').value = state.probe.particles || 'off';
  $('pt-box').classList.toggle('hidden', (state.probe.particles || 'off') === 'off');
  $('pt-color').value = state.probe.ptColor || '#ebf0fa';
  $('pt-lit').checked = state.probe.ptLit ?? true;
}

let uiHidden = false;
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space') { e.preventDefault(); if (!rawCompare) { rawCompare = true; $('btn-raw').classList.add('active'); } return; }
  const k = e.key.toLowerCase();
  if (k === 'h' || k === 'р') {
    uiHidden = !uiHidden;
    $('sidebar').classList.toggle('hidden', uiHidden);
    $('hud-top').classList.toggle('hidden', uiHidden);
    $('hud-bottom').classList.toggle('hidden', uiHidden);
    resize();
  } else if (k === 's' || k === 'ы') captureScreen();
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'SELECT') {
    rawCompare = false; $('btn-raw').classList.remove('active');
  }
});

// Boot
syncAllUI();
Promise.all([loadBackground(BG_PRESETS[state.bgKey] || BG_PRESETS.room), ...state.sprites.map((s) => ensureSpriteSet(s.setKey))])
  .then(() => { ready = true; $('loading-screen').classList.add('hidden'); })
  .catch((err) => { console.error(err); $('loading-text').textContent = 'Ошибка загрузки ассетов.'; });
requestAnimationFrame(render);
