/**
 * @file js/ui/porticus-bird3d.js
 * @role 鳥瞰360° VBO直焼きWebGL2/WebGL1高精度3D地形レンダラー・1本指パン/2本指ズーム回転・点表示密度連携・イェラグ虹色日暈・蔵書票3Dスナップショット・拡大モーダル制御
 * @depends terrain.js, state-utils.js, porticus-map.js
 * @provides BIRD_CONTROLLERS, BIRD_NAV_MODE_LS_KEY, getBirdNavMode, syncAllBirdNavHudButtons, toggleBirdNavMode, invalidateBirdThemeCache, getBirdThemePalette, renderBird3dMap, scheduleBirdDraw, drawBird3dCanvas, renderParnassusSnapshotCanvas, openMapExpand, closeMapExpand, renderExpandedMap
 * @do-not-break #birdSvgWrap, #mapExpandModal, #expCanvasWrap, #expLoupeSlot
 */
"use strict";

const BIRD_CONTROLLERS = new Map();
const BIRD_NAV_MODE_LS_KEY = "athenaeum_bird_nav_v46";
let BIRD_THEME_CACHE = null;
let BIRD_GEO_CACHE = null;
let BIRD_SNAP_GL = null;

function getBirdNavMode() {
  let m = STATE.birdNavMode;
  if (!m) {
    try { m = localStorage.getItem(BIRD_NAV_MODE_LS_KEY) || "pan"; } catch { m = "pan"; }
  }
  if (m !== "pan" && m !== "orbit") m = "pan";
  STATE.birdNavMode = m;
  return m;
}

function syncAllBirdNavHudButtons() {
  const mode = getBirdNavMode();
  const label = mode === "pan" ? "✥移動" : "↻回転";
  const col = mode === "pan" ? "var(--accent)" : "var(--gold)";
  document.querySelectorAll(".mzh-nav-btn").forEach(btn => {
    btn.textContent = label;
    btn.style.color = col;
    btn.setAttribute("aria-label", mode === "pan" ? "1本指：上下左右移動" : "1本指：360度回転");
  });
}

function toggleBirdNavMode() {
  const next = getBirdNavMode() === "pan" ? "orbit" : "pan";
  STATE.birdNavMode = next;
  try { localStorage.setItem(BIRD_NAV_MODE_LS_KEY, next); } catch {}
  syncAllBirdNavHudButtons();
  if (typeof toast === "function") {
    toast(next === "pan" ? "1本指操作：上下左右移動（2本指でズーム・回転）" : "1本指操作：360°回転（2本指でズーム・移動）");
  }
}

function invalidateBirdThemeCache() {
  BIRD_THEME_CACHE = null;
}

function getBirdThemePalette() {
  if (BIRD_THEME_CACHE) return BIRD_THEME_CACHE;
  const cs = getComputedStyle(document.body);
  const C = k => cs.getPropertyValue(k).trim();
  const mapBg = C("--map-bg") || "#0f1a2b";
  const folio = C("--folio") || "#142136";
  const ruleStrong = C("--rule-strong") || "#4f6d91";
  const gold = C("--gold") || "#d5b470";
  const accent = C("--accent") || "#64b5ba";
  const accentDeep = C("--accent-deep") || "#1e4b5c";
  const seal = C("--seal") || "#d47160";
  const ink = C("--ink") || "#ebe5d6";
  const bgRgb = parseColorRgb(mapBg, [15, 26, 43]);
  const folioRgb = parseColorRgb(folio, [20, 33, 54]);
  const inkRgb = parseColorRgb(ink, [235, 229, 214]);
  const goldRgb = parseColorRgb(gold, [213, 180, 112]);
  const accentRgb = parseColorRgb(accent, [100, 181, 186]);
  const accentDeepRgb = parseColorRgb(accentDeep, [30, 75, 92]);
  const isLight = rgbLum(bgRgb) > 0.55;
  const isLone3d = STATE.style === "lone-trail";

  // USGS / GSI 1:25,000 draped cartographic relief palette (white valleys + flat sage-green slopes + sepia contours)
  const loBaseRgb = isLight ? mixRgb(bgRgb, [252, 251, 247], 0.60) : mixRgb(bgRgb, folioRgb, 0.48);
  const meadowRgb = isLone3d
    ? mixRgb(bgRgb, [98, 126, 86], 0.38)
    : (isLight ? mixRgb(bgRgb, [176, 206, 146], 0.72) : mixRgb(bgRgb, [48, 86, 68], 0.56));
  const hiBaseRgb = isLight ? mixRgb(bgRgb, [196, 214, 164], 0.64) : mixRgb(folioRgb, [78, 108, 88], 0.44);
  const shadowRgb = isLight ? mixRgb(bgRgb, [126, 140, 114], 0.42) : mixRgb(bgRgb, [6, 10, 14], 0.54);
  const sunlitRgb = isLight ? mixRgb(bgRgb, [255, 254, 248], 0.62) : mixRgb(goldRgb, inkRgb, 0.28);
  const rockRgb = isLone3d
    ? [44, 48, 46]
    : (isLight ? mixRgb(bgRgb, [168, 158, 142], 0.56) : mixRgb(folioRgb, [104, 114, 118], 0.36));
  const peakSnowRgb = isLight ? mixRgb(bgRgb, [250, 247, 238], 0.86) : mixRgb(goldRgb, [224, 218, 204], 0.38);
  const rimRgb = isLight ? mixRgb(bgRgb, [255, 252, 242], 0.58) : mixRgb(goldRgb, accentRgb, 0.30);

  const minorRgb = isLone3d ? [17, 19, 18] : (isLight ? [146, 114, 76] : mixRgb(goldRgb, folioRgb, 0.46));
  const majorRgb = isLone3d ? [17, 19, 18] : (isLight ? [112, 82, 48] : mixRgb(goldRgb, [236, 214, 168], 0.35));
  const activeRingRgb = isLone3d ? [242, 145, 0] : (isLight ? [132, 84, 52] : [206, 174, 110]);
  const minorCol = rgbCss(minorRgb, isLight ? 0.38 : 0.30);
  const majorCol = rgbCss(majorRgb, isLight ? 0.72 : 0.64);
  const activeRingCol = rgbCss(activeRingRgb, 0.88);
  const trailCol = isLone3d ? "#111312" : (isLight ? "#C44B37" : "#DE6F58");
  const streamCol = isLight ? "#4B8DB8" : "#5DAAD4";

  BIRD_THEME_CACHE = {
    mapBg, folio, ruleStrong, gold, accent, accentDeep, seal, ink,
    bgRgb, folioRgb, inkRgb, goldRgb, accentRgb, isLight, isLone3d,
    hiBaseRgb, loBaseRgb, shadowRgb, sunlitRgb, rockRgb, meadowRgb, peakSnowRgb, rimRgb,
    minorCol, majorCol, activeRingCol, minorRgb, majorRgb, activeRingRgb, trailCol, streamCol
  };
  return BIRD_THEME_CACHE;
}

function getBirdSurfaceAlt(nx, ny) {
  return typeof sampleBirdElevation === "function" ? sampleBirdElevation(nx, ny) : getElevation(nx, ny);
}

/* === KJERAG PRISMATIC SOLAR HALO (RISES BEHIND SUMMIT LIKE PV KEY VISUAL) === */
function buildKjeragSkyBackdropCss(hx, hy, hr, mapBg, bgRgb, accentRgb) {
  const xPx = Math.round(hx), yPx = Math.round(hy * 0.78), rPx = Math.max(64, Math.round(hr * 0.80));
  const skyTop = rgbCss(mixRgb(bgRgb, accentRgb, 0.18), 1);
  const skyMid = rgbCss(mixRgb(bgRgb, accentRgb, 0.07), 1);
  const horizonMask = `linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0) 48%, ${mapBg} 74%, ${mapBg} 100%)`;
  const haloRing = `radial-gradient(circle ${rPx}px at ${xPx}px ${yPx}px,` +
    ` rgba(255,252,244,0.20) 0%,` +
    ` rgba(255,252,244,0.03) 56%,` +
    ` rgba(232,118,84,0.18) 71%,` +
    ` rgba(246,216,138,0.28) 76%,` +
    ` rgba(255,255,255,0.36) 80%,` +
    ` rgba(114,206,248,0.26) 85%,` +
    ` rgba(52,96,210,0.14) 90%,` +
    ` rgba(52,96,210,0) 97%)`;
  const outerGold = `radial-gradient(circle ${Math.round(rPx * 1.08)}px at ${xPx}px ${yPx}px,` +
    ` rgba(198,159,89,0) 86%,` +
    ` rgba(198,159,89,0.18) 89%,` +
    ` rgba(198,159,89,0) 92%)`;
  return `${horizonMask}, ${outerGold}, ${haloRing}, linear-gradient(180deg, ${skyTop} 0%, ${skyMid} 44%, ${mapBg} 78%, ${mapBg} 100%)`;
}

function drawKjeragHaloOnCtx(ctx, hx, hy, hr) {
  const cy = hy * 0.78, rr = hr * 0.80;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, ctx.canvas.width, Math.max(cy + rr * 0.45, ctx.canvas.height * 0.62));
  ctx.clip();
  const hg = ctx.createRadialGradient(hx, cy, rr * 0.42, hx, cy, rr);
  hg.addColorStop(0, "rgba(255,252,244,0.10)");
  hg.addColorStop(0.58, "rgba(255,252,244,0.02)");
  hg.addColorStop(0.71, "rgba(232,118,84,0.18)");
  hg.addColorStop(0.76, "rgba(246,216,138,0.28)");
  hg.addColorStop(0.80, "rgba(255,255,255,0.36)");
  hg.addColorStop(0.85, "rgba(114,206,248,0.26)");
  hg.addColorStop(0.90, "rgba(52,96,210,0.14)");
  hg.addColorStop(1, "rgba(52,96,210,0)");
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.arc(hx, cy, rr, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = "rgba(198,159,89,0.20)";
  ctx.lineWidth = 1.0;
  ctx.beginPath(); ctx.arc(hx, cy, rr * 0.99, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

/* === PRECOMPUTED HIGH-RES (224x224) VBO GEOMETRY (POS + NORMAL + AO + SELF-SHADOW) === */
function getBirdMeshGeometry() {
  const ver = typeof BIRD_DEM_VERSION !== "undefined" ? BIRD_DEM_VERSION : 0;
  if (BIRD_GEO_CACHE && BIRD_GEO_CACHE.version === ver) return BIRD_GEO_CACHE;

  const N = typeof BIRD_DEM_N !== "undefined" ? BIRD_DEM_N : 224;
  const stride = N + 1;
  const src = typeof BIRD_DEM_Z !== "undefined" ? BIRD_DEM_Z : null;
  const grid = new Float32Array(stride * stride);
  for (let j = 0; j <= N; j++) {
    const ny = (j / N) * 2 - 1;
    for (let i = 0; i <= N; i++) {
      const idx = j * stride + i;
      grid[idx] = src ? src[idx] : getElevation((i / N) * 2 - 1, ny);
    }
  }

  const verts = new Float32Array(stride * stride * 8);
  const stepWorld = 2 / N;
  const lx = -0.66, ly = -0.44, lz = 0.60;
  const sunStep = 0.011;
  const sunSlope = lz / Math.hypot(lx, ly);

  const sampleGrid = (fx, fy) => {
    const u = Math.max(0, Math.min(N, (fx + 1) * 0.5 * N));
    const v = Math.max(0, Math.min(N, (fy + 1) * 0.5 * N));
    const x0 = Math.floor(u), y0 = Math.floor(v);
    const x1 = Math.min(N, x0 + 1), y1 = Math.min(N, y0 + 1);
    const tx = u - x0, ty = v - y0;
    const h0 = grid[y0 * stride + x0] + (grid[y0 * stride + x1] - grid[y0 * stride + x0]) * tx;
    const h1 = grid[y1 * stride + x0] + (grid[y1 * stride + x1] - grid[y1 * stride + x0]) * tx;
    return h0 + (h1 - h0) * ty;
  };

  let vi = 0;
  for (let j = 0; j <= N; j++) {
    const ny = (j / N) * 2 - 1;
    const jm = Math.max(0, j - 1), jp = Math.min(N, j + 1);
    const jm4 = Math.max(0, j - 4), jp4 = Math.min(N, j + 4);
    for (let i = 0; i <= N; i++) {
      const nx = (i / N) * 2 - 1;
      const im = Math.max(0, i - 1), ip = Math.min(N, i + 1);
      const im4 = Math.max(0, i - 4), ip4 = Math.min(N, i + 4);
      const h = grid[j * stride + i];
      const nz = Math.max(0, h) / 2457;

      // Smooth central-difference normal
      const hL = grid[j * stride + im], hR = grid[j * stride + ip];
      const hD = grid[jm * stride + i], hU = grid[jp * stride + i];
      const dzx = ((hR - hL) / (2457 * 2 * stepWorld)) * 0.56;
      const dzy = ((hU - hD) / (2457 * 2 * stepWorld)) * 0.56;
      const invLen = 1 / Math.hypot(-dzx, -dzy, 1);
      const normX = -dzx * invLen, normY = -dzy * invLen, normZ = invLen;

      // Multi-scale valley ambient occlusion
      const avg1 = 0.25 * (hL + hR + hD + hU);
      const avg4 = 0.25 * (grid[j * stride + im4] + grid[j * stride + ip4] + grid[jm4 * stride + i] + grid[jp4 * stride + i]);
      const cavity = ((avg1 - h) * 0.45 + (avg4 - h) * 0.55) / 110;
      const ao = Math.max(0.56, Math.min(1.14, 1 - cavity * 0.72));

      // Precomputed directional self-shadow raymarch (16 steps)
      let sunVis = 1.0;
      if (h > 25) {
        const rayH0 = h + 18;
        for (let s = 1; s <= 16; s++) {
          const d = s * sunStep;
          const sx = nx + lx * d, sy = ny + ly * d;
          if (sx < -0.98 || sx > 0.98 || sy < -0.98 || sy > 0.98) break;
          const targetH = rayH0 + d * sunSlope * 2457;
          if (targetH > 2465) break;
          const sh = sampleGrid(sx, sy);
          if (sh > targetH) {
            const occ = 1 - Math.min(0.68, (sh - targetH) / 160);
            if (occ < sunVis) sunVis = occ;
          }
        }
      }

      verts[vi++] = nx;
      verts[vi++] = ny;
      verts[vi++] = nz;
      verts[vi++] = normX;
      verts[vi++] = normY;
      verts[vi++] = normZ;
      verts[vi++] = ao;
      verts[vi++] = sunVis;
    }
  }

  // Uint16Array indices (225*225 = 50625 <= 65535 -> 100% WebGL1 & WebGL2 compatible)
  const indices = new Uint16Array(N * N * 6);
  let ii = 0;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * stride + i;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices[ii++] = a; indices[ii++] = b; indices[ii++] = d;
      indices[ii++] = a; indices[ii++] = d; indices[ii++] = c;
    }
  }

  BIRD_GEO_CACHE = { version: ver, verts, indices, indexCount: indices.length };
  return BIRD_GEO_CACHE;
}

/* === UNIVERSAL WebGL2 / WebGL1 SHADERS (ZERO VERTEX TEXTURE FETCH) === */
function buildBirdShaders(isGl2, hasDeriv) {
  const vs = isGl2 ? `#version 300 es
precision highp float;
in vec3 aPos;
in vec3 aNorm;
in vec2 aShade;
uniform float uCosY, uSinY, uCosP, uSinP;
uniform float uCx, uCy, uBaseScale, uW, uH;
out vec2 vUv;
out vec3 vNorm;
out float vElev;
out float vDist;
out vec2 vShade;
void main() {
  vUv = aPos.xy * 0.5 + 0.5;
  vNorm = aNorm;
  vElev = aPos.z * 2457.0;
  vShade = aShade;
  float rx = aPos.x * uCosY - aPos.y * uSinY;
  float ry = aPos.x * uSinY + aPos.y * uCosY;
  float sy = ry * uSinP - aPos.z * 0.48 * uCosP;
  float dist = -ry * uCosP - aPos.z * 0.48 * uSinP;
  vDist = dist;
  float persp = 1.0 / (1.0 + dist * 0.24);
  float sx = uCx + rx * uBaseScale * persp;
  float syPx = uCy + sy * uBaseScale * persp;
  float ndcX = (sx / uW) * 2.0 - 1.0;
  float ndcY = 1.0 - (syPx / uH) * 2.0;
  float ndcZ = clamp(dist * 0.36, -0.98, 0.98);
  gl_Position = vec4(ndcX, ndcY, ndcZ, 1.0);
}` : `
precision highp float;
attribute vec3 aPos;
attribute vec3 aNorm;
attribute vec2 aShade;
uniform float uCosY, uSinY, uCosP, uSinP;
uniform float uCx, uCy, uBaseScale, uW, uH;
varying vec2 vUv;
varying vec3 vNorm;
varying float vElev;
varying float vDist;
varying vec2 vShade;
void main() {
  vUv = aPos.xy * 0.5 + 0.5;
  vNorm = aNorm;
  vElev = aPos.z * 2457.0;
  vShade = aShade;
  float rx = aPos.x * uCosY - aPos.y * uSinY;
  float ry = aPos.x * uSinY + aPos.y * uCosY;
  float sy = ry * uSinP - aPos.z * 0.48 * uCosP;
  float dist = -ry * uCosP - aPos.z * 0.48 * uSinP;
  vDist = dist;
  float persp = 1.0 / (1.0 + dist * 0.24);
  float sx = uCx + rx * uBaseScale * persp;
  float syPx = uCy + sy * uBaseScale * persp;
  float ndcX = (sx / uW) * 2.0 - 1.0;
  float ndcY = 1.0 - (syPx / uH) * 2.0;
  float ndcZ = clamp(dist * 0.36, -0.98, 0.98);
  gl_Position = vec4(ndcX, ndcY, ndcZ, 1.0);
}`;

  const fsHead = isGl2
    ? `#version 300 es\nprecision highp float;\nin vec2 vUv;\nin vec3 vNorm;\nin float vElev;\nin float vDist;\nin vec2 vShade;\nout vec4 fragColor;\n`
    : `${hasDeriv ? "#extension GL_OES_standard_derivatives : enable\n" : ""}precision highp float;\nvarying vec2 vUv;\nvarying vec3 vNorm;\nvarying float vElev;\nvarying float vDist;\nvarying vec2 vShade;\n`;

  const fwExpr = (isGl2 || hasDeriv) ? "max(fwidth(h), 1.0)" : "9.0";
  const outExpr = isGl2 ? "fragColor" : "gl_FragColor";

  const fs = `${fsHead}
uniform vec3 uBgCol, uLoCol, uHiCol, uShadowCol, uSunCol;
uniform vec3 uRockCol, uMeadowCol, uSnowCol, uRimCol;
uniform vec3 uMinorCol, uMajorCol, uActiveCol, uViewDir;
uniform float uIsLight, uSnapAlt, uLod, uShowContours;

// Exact analytic 2-octave ridged relief (val, d/dx, d/dy): ZERO 2x2 dFdx/dFdy square artifacts & fast 60fps
vec3 ridgedMicroGrad(vec2 p) {
  float u1 = p.x * 34.0 + p.y * 15.0;
  float v1 = p.y * 31.0 - p.x * 13.0;
  float su1 = sin(u1), cu1 = cos(u1), sv1 = sin(v1), cv1 = cos(v1);
  float w1 = su1 * cv1;
  float a1 = sqrt(w1 * w1 + 0.015);
  float r1 = 1.0 - a1;
  float k1 = -2.0 * r1 * (w1 / a1);
  vec2 dw1 = vec2(cu1 * cv1 * 34.0 + su1 * sv1 * 13.0, cu1 * cv1 * 15.0 - su1 * sv1 * 31.0);

  float u2 = p.x * 72.0 - p.y * 62.0 + 1.1;
  float v2 = p.x * 58.0 + p.y * 68.0;
  float su2 = sin(u2), cu2 = cos(u2), sv2 = sin(v2), cv2 = cos(v2);
  float w2 = su2 * cv2;
  float a2 = sqrt(w2 * w2 + 0.02);
  float r2 = 1.0 - a2;
  float k2 = -2.0 * r2 * (w2 / a2);
  vec2 dw2 = vec2(cu2 * cv2 * 72.0 - su2 * sv2 * 58.0, -cu2 * cv2 * 62.0 - su2 * sv2 * 68.0);

  float val = r1 * r1 * 0.66 + r2 * r2 * 0.34;
  vec2 grad = (k1 * dw1 * 0.66 + k2 * dw2 * 0.34) * 0.0042;
  return vec3(val, grad);
}

void main() {
  float h = vElev;

  vec3 baseN = normalize(vNorm);
  float slopeRaw = clamp(1.0 - baseN.z, 0.0, 1.0);
  vec3 rg = ridgedMicroGrad(vUv);
  float g0 = rg.x;
  vec3 N = uLod > 0.1 ? baseN : normalize(baseN + vec3(-rg.y, -rg.z, 0.0) * (0.28 + slopeRaw * 0.65));

  vec3 L = normalize(vec3(-0.72, -0.38, 0.58));
  vec3 V = normalize(uViewDir);
  float ndl = max(dot(N, L), 0.0);
  float ao = vShade.x;
  float sunVis = vShade.y;

  // USGS / GSI 1:25,000 cartographic relief stratification:
  // White valley floors & flat plains -> flat sage-green forested mountain slopes -> subtle limestone scree on steep high ridges
  float elevT = clamp(h / 2457.0, 0.0, 1.0);
  float slope = clamp(1.0 - N.z, 0.0, 1.0);
  // White valley floors & gorges (<520m flat/basin) vs. flat USGS sage-green mountain slopes
  float woodMask = smoothstep(0.18, 0.34, elevT + slope * 0.32) * (1.0 - smoothstep(0.80, 0.96, elevT));
  vec3 matCol = mix(uLoCol, uMeadowCol, woodMask * 0.92);
  matCol = mix(matCol, uHiCol, smoothstep(0.46, 0.86, elevT) * 0.62);

  // Subtle pale limestone scree only on genuinely steep high rock faces
  float rockMask = smoothstep(0.24, 0.48, slope + (g0 - 0.5) * 0.10) * smoothstep(0.32, 0.70, elevT);
  matCol = mix(matCol, uRockCol, rockMask * 0.48);

  // Clean pale limestone crest highlight near the highest summits (no harsh snowcap blobs)
  float crestMask = smoothstep(0.76, 0.96, elevT) * (1.0 - smoothstep(0.26, 0.50, slope));
  matCol = mix(matCol, uSnowCol, crestMask * (uIsLight > 0.5 ? 0.54 : 0.34));
  matCol *= (0.96 + 0.08 * g0);

  // Gentle, clean cartographic hillshade so V-valleys and ridges read crisply without muddy dark shadows
  float hemi = 0.5 + 0.5 * N.z;
  float lit = clamp((ndl * sunVis * 0.68 + hemi * 0.38) * (0.58 + 0.42 * ao), 0.0, 1.15);
  vec3 softShadow = mix(uShadowCol * 0.36 + matCol * 0.64, matCol, 0.32);
  vec3 col = mix(softShadow, matCol, smoothstep(0.18, 0.64, lit));
  col = mix(col, uSunCol, smoothstep(0.64, 1.08, lit) * (uIsLight > 0.5 ? 0.26 : 0.22));

  float rim = pow(clamp(1.0 - max(dot(N, V), 0.0), 0.0, 1.0), 2.6) * smoothstep(0.22, 0.92, elevT) * (0.45 + 0.55 * sunVis);
  col = mix(col, uRimCol, rim * (uIsLight > 0.5 ? 0.14 : 0.22));

  // Crisp anti-aliased draped USGS contours (100m fine minor + 500m index) & delicate dashed active altitude line
  if (uShowContours > 0.5) {
    float fw = ${fwExpr};
    if (uLod < 0.5) {
      float cMin = abs(fract(h / 100.0 + 0.5) - 0.5) * 100.0;
      float aMin = 1.0 - smoothstep(fw * 0.34, fw * 1.10, cMin);
      col = mix(col, uMinorCol, aMin * (uIsLight > 0.5 ? 0.34 : 0.28));
    }
    float cMaj = abs(fract(h / 500.0 + 0.5) - 0.5) * 500.0;
    float aMaj = 1.0 - smoothstep(fw * 0.46, fw * 1.38, cMaj);
    col = mix(col, uMajorCol, aMaj * (uIsLight > 0.5 ? 0.68 : 0.62));
    if (uSnapAlt >= 150.0) {
      float dAct = abs(h - uSnapAlt);
      float aBand = 1.0 - smoothstep(fw * 0.8, fw * 5.2, dAct);
      float dash = smoothstep(-0.15, 0.15, sin((vUv.x * 78.0 + vUv.y * 62.0)));
      float aAct = (1.0 - smoothstep(fw * 0.45, fw * 1.35, dAct)) * dash;
      col = mix(col, uActiveCol, aBand * 0.12);
      col = mix(col, uActiveCol, aAct * 0.78);
    }
  }

  // Atmospheric perspective haze
  float fog = smoothstep(0.32, 1.65, vDist) * (uIsLight > 0.5 ? 0.18 : 0.22);
  col = mix(col, uBgCol, clamp(fog, 0.0, 0.46));

  // Clean rectangular USGS printed relief-block border fade (keeps white valleys 100% visible, zero circular cake!)
  float edgeD = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  float rectAlpha = smoothstep(0.0, 0.028, edgeD);
  float borderInk = smoothstep(0.008, 0.015, edgeD) * (1.0 - smoothstep(0.015, 0.023, edgeD));
  col = mix(col, uMajorCol, borderInk * 0.38);
  col = mix(uBgCol, col, rectAlpha);
  ${outExpr} = vec4(col, rectAlpha);
}`;

  return { vs, fs };
}

function initBirdWebGL(glCanvas, preserveBuffer = false) {
  try {
    const attrs = {
      alpha: true,
      antialias: true,
      depth: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: preserveBuffer
    };
    let isGl2 = true;
    let gl = glCanvas.getContext("webgl2", attrs);
    if (!gl) {
      isGl2 = false;
      gl = glCanvas.getContext("webgl", attrs) || glCanvas.getContext("experimental-webgl", attrs);
    }
    if (!gl) return null;

    const hasDeriv = isGl2 || Boolean(gl.getExtension("OES_standard_derivatives"));
    const { vs: vsSrc, fs: fsSrc } = buildBirdShaders(isGl2, hasDeriv);

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return null;
    }

    const vbo = gl.createBuffer();
    const ibo = gl.createBuffer();
    const loc = name => gl.getUniformLocation(prog, name);
    const attribs = {
      aPos: gl.getAttribLocation(prog, "aPos"),
      aNorm: gl.getAttribLocation(prog, "aNorm"),
      aShade: gl.getAttribLocation(prog, "aShade")
    };
    const uniforms = {
      uCosY: loc("uCosY"), uSinY: loc("uSinY"), uCosP: loc("uCosP"), uSinP: loc("uSinP"),
      uCx: loc("uCx"), uCy: loc("uCy"), uBaseScale: loc("uBaseScale"), uW: loc("uW"), uH: loc("uH"),
      uBgCol: loc("uBgCol"), uLoCol: loc("uLoCol"), uHiCol: loc("uHiCol"),
      uShadowCol: loc("uShadowCol"), uSunCol: loc("uSunCol"),
      uRockCol: loc("uRockCol"), uMeadowCol: loc("uMeadowCol"), uSnowCol: loc("uSnowCol"), uRimCol: loc("uRimCol"),
      uMinorCol: loc("uMinorCol"), uMajorCol: loc("uMajorCol"), uActiveCol: loc("uActiveCol"),
      uViewDir: loc("uViewDir"), uIsLight: loc("uIsLight"), uSnapAlt: loc("uSnapAlt"),
      uLod: loc("uLod"), uShowContours: loc("uShowContours")
    };

    const state = {
      gl, isGl2, prog, vbo, ibo, attribs, uniforms,
      uploadedVersion: -1,
      indexCount: 0,
      lost: false
    };
    glCanvas.addEventListener("webglcontextlost", e => {
      e.preventDefault();
      state.lost = true;
    }, false);
    return state;
  } catch {
    return null;
  }
}

function uploadBirdGeoToGl(glState) {
  const geo = getBirdMeshGeometry();
  const { gl, vbo, ibo } = glState;
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, geo.verts, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.indices, gl.STATIC_DRAW);
  glState.indexCount = geo.indexCount;
  glState.uploadedVersion = geo.version;
}

function drawBirdTerrainWebGL(glState, glCanvas, W, H, dpr, pal, projParams) {
  if (!glState || glState.lost) return false;
  const { gl, prog, vbo, ibo, attribs, uniforms } = glState;
  if (gl.isContextLost && gl.isContextLost()) { glState.lost = true; return false; }

  const tw = Math.round(W * dpr), th = Math.round(H * dpr);
  if (glCanvas.width !== tw || glCanvas.height !== th) {
    glCanvas.width = tw;
    glCanvas.height = th;
  }

  const curVer = typeof BIRD_DEM_VERSION !== "undefined" ? BIRD_DEM_VERSION : 0;
  if (glState.uploadedVersion !== curVer) uploadBirdGeoToGl(glState);

  const v3 = rgb => [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255];
  gl.viewport(0, 0, tw, th);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LESS);
  gl.disable(gl.CULL_FACE);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);

  const strideBytes = 8 * 4;
  if (attribs.aPos >= 0) {
    gl.enableVertexAttribArray(attribs.aPos);
    gl.vertexAttribPointer(attribs.aPos, 3, gl.FLOAT, false, strideBytes, 0);
  }
  if (attribs.aNorm >= 0) {
    gl.enableVertexAttribArray(attribs.aNorm);
    gl.vertexAttribPointer(attribs.aNorm, 3, gl.FLOAT, false, strideBytes, 12);
  }
  if (attribs.aShade >= 0) {
    gl.enableVertexAttribArray(attribs.aShade);
    gl.vertexAttribPointer(attribs.aShade, 2, gl.FLOAT, false, strideBytes, 24);
  }

  gl.uniform1f(uniforms.uCosY, projParams.cosY);
  gl.uniform1f(uniforms.uSinY, projParams.sinY);
  gl.uniform1f(uniforms.uCosP, projParams.cosP);
  gl.uniform1f(uniforms.uSinP, projParams.sinP);
  gl.uniform1f(uniforms.uCx, projParams.cx);
  gl.uniform1f(uniforms.uCy, projParams.cy);
  gl.uniform1f(uniforms.uBaseScale, projParams.baseScale);
  gl.uniform1f(uniforms.uW, W);
  gl.uniform1f(uniforms.uH, H);

  // World-space camera direction for rim light
  const vx = projParams.sinY * projParams.cosP;
  const vy = projParams.cosY * projParams.cosP;
  const vz = projParams.sinP;
  gl.uniform3f(uniforms.uViewDir, vx, vy, vz);

  gl.uniform3fv(uniforms.uBgCol, v3(pal.bgRgb));
  gl.uniform3fv(uniforms.uLoCol, v3(pal.loBaseRgb));
  gl.uniform3fv(uniforms.uHiCol, v3(pal.hiBaseRgb));
  gl.uniform3fv(uniforms.uShadowCol, v3(pal.shadowRgb));
  gl.uniform3fv(uniforms.uSunCol, v3(pal.sunlitRgb));
  gl.uniform3fv(uniforms.uRockCol, v3(pal.rockRgb));
  gl.uniform3fv(uniforms.uMeadowCol, v3(pal.meadowRgb));
  gl.uniform3fv(uniforms.uSnowCol, v3(pal.peakSnowRgb));
  gl.uniform3fv(uniforms.uRimCol, v3(pal.rimRgb));
  gl.uniform3fv(uniforms.uMinorCol, v3(pal.minorRgb));
  gl.uniform3fv(uniforms.uMajorCol, v3(pal.majorRgb));
  gl.uniform3fv(uniforms.uActiveCol, v3(pal.activeRingRgb));
  gl.uniform1f(uniforms.uIsLight, pal.isLight ? 1.0 : 0.0);
  gl.uniform1f(uniforms.uSnapAlt, projParams.snapAlt);
  gl.uniform1f(uniforms.uLod, projParams.lod ? 0.35 : 0.0);
  gl.uniform1f(uniforms.uShowContours, projParams.showContours === false ? 0.0 : 1.0);

  gl.drawElements(gl.TRIANGLES, glState.indexCount, gl.UNSIGNED_SHORT, 0);
  return true;
}

/* === SHARED 3D SNAPSHOT RENDERER (USED BY EX-LIBRIS PNG GENERATOR) === */
function renderParnassusSnapshotCanvas(W, H, opts = {}) {
  const pal = Object.assign({}, getBirdThemePalette(), opts.palOverride || {});
  const yawDeg = opts.yaw !== undefined ? opts.yaw : -22;
  const pitchDeg = opts.pitch !== undefined ? opts.pitch : 25;
  const zoom = opts.zoom !== undefined ? opts.zoom : 0.72;
  const cyRatio = opts.cyRatio !== undefined ? opts.cyRatio : 0.80;
  const snapAlt = opts.snapAlt !== undefined ? opts.snapAlt : -1;
  const showContours = opts.showContours !== false;
  const dpr = Math.max(1, Math.min(2, opts.dpr !== undefined ? opts.dpr : 2));

  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
  const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
  const cx = W * 0.5, cy = H * cyRatio;
  const baseScale = Math.min(W * 0.48, H * 0.86) * zoom;

  const project = (nx, ny, alt) => {
    const nz = Math.max(0, alt) / 2457;
    const rx = nx * cosY - ny * sinY;
    const ry = nx * sinY + ny * cosY;
    const sy = ry * sinP - nz * 0.48 * cosP;
    const dist = -ry * cosP - nz * 0.48 * sinP;
    const p = 1 / (1 + dist * 0.24);
    return { x: cx + rx * baseScale * p, y: cy + sy * baseScale * p, z: dist, p };
  };

  // Reuse single offscreen WebGL canvas to stay well under browser WebGL context limits
  if (!BIRD_SNAP_GL || BIRD_SNAP_GL.state?.lost) {
    const glCv = document.createElement("canvas");
    const st = initBirdWebGL(glCv, true);
    BIRD_SNAP_GL = st ? { canvas: glCv, state: st } : null;
  }

  const outCv = document.createElement("canvas");
  outCv.width = Math.round(W * dpr);
  outCv.height = Math.round(H * dpr);
  const octx = outCv.getContext("2d");

  // Paint Kjerag prismatic halo BEHIND the mountain silhouette when active
  if (STATE.style === "kjerag") {
    octx.save();
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const liak = PARNASSUS_PEAKS[0];
    const lp = project(liak.nx, liak.ny, getBirdSurfaceAlt(liak.nx, liak.ny));
    const hr = Math.min(W * 0.34, H * 0.62);
    drawKjeragHaloOnCtx(octx, lp.x, Math.min(H * 0.52, lp.y + hr * 0.28), hr);
    octx.restore();
  }

  if (BIRD_SNAP_GL) {
    const ok = drawBirdTerrainWebGL(BIRD_SNAP_GL.state, BIRD_SNAP_GL.canvas, W, H, dpr, pal, {
      cosY, sinY, cosP, sinP, cx, cy, baseScale, snapAlt, lod: false, showContours
    });
    if (ok) {
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = "high";
      octx.drawImage(BIRD_SNAP_GL.canvas, 0, 0, outCv.width, outCv.height);
      return { canvas: outCv, project, isWebGL: true };
    }
  }

  // High-quality Canvas 2D fallback if WebGL is disabled
  octx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const N = BIRD_MESH_N, stride = N + 1;
  const P = new Array(stride * stride);
  for (let j = 0; j <= N; j++) {
    const ny = (j / N) * 2 - 1;
    for (let i = 0; i <= N; i++) {
      const nx = (i / N) * 2 - 1;
      P[j * stride + i] = project(nx, ny, BIRD_MESH_Z[j * stride + i]);
    }
  }
  const lx = -0.66, ly = -0.44, lz = 0.60;
  const cellStep = 2 / N;
  const iStart = sinY >= 0 ? 0 : N - 1, iEnd = sinY >= 0 ? N : -1, iStep = sinY >= 0 ? 1 : -1;
  const jStart = cosY >= 0 ? 0 : N - 1, jEnd = cosY >= 0 ? N : -1, jStep = cosY >= 0 ? 1 : -1;
  const drawTri = (a, b, c, col) => {
    octx.fillStyle = col; octx.strokeStyle = col; octx.lineWidth = 0.7;
    octx.beginPath(); octx.moveTo(a.x, a.y); octx.lineTo(b.x, b.y); octx.lineTo(c.x, c.y);
    octx.closePath(); octx.fill(); octx.stroke();
  };
  for (let j = jStart; j !== jEnd; j += jStep) {
    for (let i = iStart; i !== iEnd; i += iStep) {
      const idx00 = j * stride + i, idx10 = idx00 + 1, idx01 = idx00 + stride, idx11 = idx01 + 1;
      const h00 = BIRD_MESH_Z[idx00], h10 = BIRD_MESH_Z[idx10], h11 = BIRD_MESH_Z[idx11], h01 = BIRD_MESH_Z[idx01];
      if (Math.max(h00, h10, h11, h01) <= 2) continue;
      const shade = (ha, hb, hc, dzx, dzy) => {
        const hTri = (ha + hb + hc) / 3;
        const inv = 1 / Math.hypot(-dzx, -dzy, 1);
        const dot = Math.max(-1, Math.min(1, (-dzx * lx - dzy * ly + lz) * inv));
        const sh = Math.max(0, Math.min(1, (dot + 0.35) / 1.35));
        const elevT = Math.pow(Math.max(0, Math.min(1, hTri / 2457)), 0.85);
        let fill = mixRgb(pal.loBaseRgb, pal.hiBaseRgb, elevT);
        fill = sh < 0.5 ? mixRgb(pal.shadowRgb, fill, sh * 2) : mixRgb(fill, pal.sunlitRgb, (sh - 0.5) * 0.75);
        const alpha = hTri < 240 ? Math.max(0, Math.min(1, hTri / 240)) : 1;
        return rgbCss(fill, alpha);
      };
      const cA = shade(h00, h10, h11, (h10 - h00) / (2457 * cellStep), (h11 - h10) / (2457 * cellStep));
      const cB = shade(h00, h11, h01, (h11 - h01) / (2457 * cellStep), (h01 - h00) / (2457 * cellStep));
      drawTri(P[idx00], P[idx10], P[idx11], cA);
      drawTri(P[idx00], P[idx11], P[idx01], cB);
    }
  }
  return { canvas: outCv, project, isWebGL: false };
}

function smoothBirdZoom(factor, targetWrapId) {
  const keys = targetWrapId ? [targetWrapId] : Array.from(BIRD_CONTROLLERS.keys());
  let handled = false;
  keys.forEach(k => {
    const c = BIRD_CONTROLLERS.get(k);
    if (c && c.canvas && document.body.contains(c.canvas) && typeof c.zoomBy === "function") {
      c.zoomBy(factor);
      handled = true;
    }
  });
  return handled;
}

function resetBirdViewSmooth(targetWrapId) {
  const keys = targetWrapId ? [targetWrapId] : Array.from(BIRD_CONTROLLERS.keys());
  let handled = false;
  keys.forEach(k => {
    const c = BIRD_CONTROLLERS.get(k);
    if (c && c.canvas && document.body.contains(c.canvas) && typeof c.resetView === "function") {
      c.resetView();
      handled = true;
    }
  });
  return handled;
}

function renderBird3dMap(pool, activeWork, targetWrapId = "birdSvgWrap", canvasId = "bird3dCanvas") {
  const wrap = $(targetWrapId); if (!wrap) return;
  STATE.birdPanX = Number(STATE.birdPanX) || 0;
  STATE.birdPanY = Number(STATE.birdPanY) || 0;

  let ctrl = BIRD_CONTROLLERS.get(targetWrapId);
  if (!ctrl || !wrap.contains(ctrl.canvas)) {
    if (ctrl?.ro) { try { ctrl.ro.disconnect(); } catch {} }
    wrap.innerHTML =
      `<canvas id="${canvasId}Gl" class="bird-gl-canvas" style="position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;z-index:1"></canvas>` +
      `<canvas id="${canvasId}" class="bird-canvas" style="position:relative;z-index:2;touch-action:none;user-select:none;cursor:grab"></canvas>`;
    const glCanvas = $(`${canvasId}Gl`);
    const canvas = $(canvasId);
    const glState = initBirdWebGL(glCanvas, false);
    if (!glState && glCanvas) glCanvas.style.display = "none";

    const r0 = canvas.getBoundingClientRect();
    ctrl = {
      canvas, glCanvas, glState, raf: 0, pts: [], pool, activeWork,
      isDragging: false,
      w: Math.max(260, Math.round(r0.width || 552)),
      h: Math.max(200, Math.round(r0.height || 360)),
      ro: null
    };
    BIRD_CONTROLLERS.set(targetWrapId, ctrl);

    if (typeof ResizeObserver !== "undefined") {
      ctrl.ro = new ResizeObserver(entries => {
        const cr = entries[0]?.contentRect;
        if (!cr || cr.width < 40 || cr.height < 40) return;
        const nw = Math.round(cr.width), nh = Math.round(cr.height);
        if (Math.abs(nw - ctrl.w) >= 2 || Math.abs(nh - ctrl.h) >= 2) {
          ctrl.w = nw; ctrl.h = nh;
          scheduleBirdDraw(ctrl);
        }
      });
      ctrl.ro.observe(wrap);
    }

    // Compact archival vernier HUD (Pin density + 1-finger mode + Zoom)
    const pinLbl = typeof getMapPinModeLabel === "function" ? getMapPinModeLabel() : "標準";
    const navLbl = getBirdNavMode() === "pan" ? "✥移動" : "↻回転";
    const hud = document.createElement("div");
    hud.className = "map-zoom-hud";
    hud.setAttribute("aria-label", "鳥瞰図ズーム・表示操作");
    hud.innerHTML =
      `<button type="button" class="mzh-readout mzh-pin-btn" data-mzh="pins" style="border-left:0;padding:0 7px;white-space:nowrap" title="点の表示数切替（非表示 / 少 / 標準 / 全表示）">点:${pinLbl}</button>` +
      `<button type="button" class="mzh-readout mzh-nav-btn" data-mzh="navmode" style="border-left:0;padding:0 7px;white-space:nowrap" title="1本指操作切替（上下左右移動 / 360°回転）">${navLbl}</button>` +
      `<button type="button" class="mzh-btn" data-mzh="out" aria-label="ズームアウト" title="縮小">−</button>` +
      `<button type="button" class="mzh-readout" data-mzh="reset" title="タップで標準倍率・位置へ">${STATE.mapZoom.toFixed(1)}×</button>` +
      `<button type="button" class="mzh-btn" data-mzh="in" aria-label="ズームイン" title="拡大">＋</button>`;
    wrap.appendChild(hud);
    const readoutEl = hud.querySelector('[data-mzh="reset"]');
    const syncReadout = () => { if (readoutEl) readoutEl.textContent = `${STATE.mapZoom.toFixed(1)}×`; };
    ctrl.syncReadout = syncReadout;
    if (typeof syncAllMapPinHudButtons === "function") syncAllMapPinHudButtons();
    syncAllBirdNavHudButtons();

    // v60: Synced archival ▤ 層 HUD (shared state with 2D map!)
    if (typeof getMapLayers === "function" && typeof toggleMapLayer === "function") {
      const bl = getMapLayers();
      const layerHud = document.createElement("div");
      layerHud.className = "map-layer-hud";
      layerHud.innerHTML =
        `<button type="button" class="mlh-toggle" data-mlh="toggle" aria-expanded="false" title="地図レイヤー表示切替（2D・3D同期）">▤ 層</button>` +
        `<div class="mlh-panel" role="group" aria-label="3D鳥瞰図レイヤー設定">` +
          `<button type="button" class="mlh-switch ${bl.trails ? "is-on" : ""}" role="switch" aria-checked="${bl.trails}" data-mlh-key="trails"><span class="mlh-box"></span><span>登山道・軌跡</span></button>` +
          `<button type="button" class="mlh-switch ${bl.streams ? "is-on" : ""}" role="switch" aria-checked="${bl.streams}" data-mlh-key="streams"><span class="mlh-box"></span><span>水系・沢</span></button>` +
          `<button type="button" class="mlh-switch ${bl.symbols ? "is-on" : ""}" role="switch" aria-checked="${bl.symbols}" data-mlh-key="symbols"><span class="mlh-box"></span><span>登山口・水場</span></button>` +
          `<button type="button" class="mlh-switch ${bl.hazard ? "is-on" : ""}" role="switch" aria-checked="${bl.hazard}" data-mlh-key="hazard"><span class="mlh-box"></span><span>急登警戒標</span></button>` +
          `<button type="button" class="mlh-switch ${bl.labels ? "is-on" : ""}" role="switch" aria-checked="${bl.labels}" data-mlh-key="labels"><span class="mlh-box"></span><span>拡大ラベル</span></button>` +
        `</div>`;
      wrap.appendChild(layerHud);
      layerHud.addEventListener("pointerdown", e => e.stopPropagation());
      layerHud.addEventListener("click", e => {
        e.stopPropagation();
        if (e.target.closest('[data-mlh="toggle"]')) {
          const open = layerHud.classList.toggle("is-open");
          const tg = layerHud.querySelector('[data-mlh="toggle"]');
          if (tg) tg.setAttribute("aria-expanded", open ? "true" : "false");
          return;
        }
        const sw = e.target.closest(".mlh-switch[data-mlh-key]");
        if (sw) toggleMapLayer(sw.dataset.mlhKey);
      });
      if (typeof syncAllMapLayerHuds === "function") syncAllMapLayerHuds();
    }

    const MIN_BZ = 0.65, MAX_BZ = 3.2;
    ctrl.animRaf = 0;
    ctrl.targetZoom = STATE.mapZoom;
    ctrl.targetYaw = STATE.birdYaw;
    ctrl.targetPitch = STATE.birdPitch;
    ctrl.targetPanX = STATE.birdPanX;
    ctrl.targetPanY = STATE.birdPanY;
    ctrl.zoomAnim = false;
    ctrl.poseAnim = false;
    ctrl.panAnim = false;
    ctrl.velYaw = 0;
    ctrl.velPitch = 0;
    ctrl.velPanX = 0;
    ctrl.velPanY = 0;
    ctrl.inertia = false;

    const getMaxPan = () => Math.max(0.55, 0.45 + 0.55 * Math.max(MIN_BZ, STATE.mapZoom || 1));

    const startBirdAnim = () => {
      if (ctrl.animRaf) return;
      let lastT = performance.now();
      const tick = (now) => {
        ctrl.animRaf = 0;
        const dt = Math.min(34, Math.max(8, now - lastT));
        lastT = now;
        const step = dt / 16.67;
        let cont = false;

        if (ctrl.zoomAnim) {
          const ease = 1 - Math.pow(0.75, step);
          STATE.mapZoom += (ctrl.targetZoom - STATE.mapZoom) * ease;
          if (Math.abs(ctrl.targetZoom - STATE.mapZoom) < 0.004) {
            STATE.mapZoom = ctrl.targetZoom;
            ctrl.zoomAnim = false;
          } else cont = true;
        }
        if (ctrl.poseAnim) {
          const ease = 1 - Math.pow(0.76, step);
          STATE.birdYaw += (ctrl.targetYaw - STATE.birdYaw) * ease;
          STATE.birdPitch += (ctrl.targetPitch - STATE.birdPitch) * ease;
          if (Math.abs(ctrl.targetYaw - STATE.birdYaw) < 0.08 && Math.abs(ctrl.targetPitch - STATE.birdPitch) < 0.08) {
            STATE.birdYaw = ctrl.targetYaw;
            STATE.birdPitch = ctrl.targetPitch;
            ctrl.poseAnim = false;
          } else cont = true;
        }
        if (ctrl.panAnim) {
          const ease = 1 - Math.pow(0.75, step);
          STATE.birdPanX += (ctrl.targetPanX - STATE.birdPanX) * ease;
          STATE.birdPanY += (ctrl.targetPanY - STATE.birdPanY) * ease;
          if (Math.abs(ctrl.targetPanX - STATE.birdPanX) < 0.003 && Math.abs(ctrl.targetPanY - STATE.birdPanY) < 0.003) {
            STATE.birdPanX = ctrl.targetPanX;
            STATE.birdPanY = ctrl.targetPanY;
            ctrl.panAnim = false;
          } else cont = true;
        }
        if (ctrl.inertia) {
          const maxPan = getMaxPan();
          STATE.birdYaw += ctrl.velYaw * step;
          STATE.birdPitch = Math.max(15, Math.min(70, STATE.birdPitch + ctrl.velPitch * step));
          STATE.birdPanX = Math.max(-maxPan, Math.min(maxPan, STATE.birdPanX + ctrl.velPanX * step));
          STATE.birdPanY = Math.max(-maxPan, Math.min(maxPan, STATE.birdPanY + ctrl.velPanY * step));
          const decay = Math.pow(0.91, step);
          ctrl.velYaw *= decay;
          ctrl.velPitch *= decay;
          ctrl.velPanX *= decay;
          ctrl.velPanY *= decay;
          if (Math.hypot(ctrl.velYaw, ctrl.velPitch) > 0.06 || Math.hypot(ctrl.velPanX, ctrl.velPanY) > 0.0015) {
            cont = true;
          } else {
            ctrl.inertia = false;
            ctrl.velYaw = 0; ctrl.velPitch = 0;
            ctrl.velPanX = 0; ctrl.velPanY = 0;
          }
        }
        syncReadout();
        scheduleBirdDraw(ctrl);
        if (cont) ctrl.animRaf = requestAnimationFrame(tick);
      };
      ctrl.animRaf = requestAnimationFrame(tick);
    };

    ctrl.zoomTo = (nz, animate = true) => {
      const clamped = Math.max(MIN_BZ, Math.min(MAX_BZ, nz));
      if (animate) {
        ctrl.targetZoom = clamped;
        ctrl.zoomAnim = true;
        startBirdAnim();
      } else {
        ctrl.zoomAnim = false;
        STATE.mapZoom = clamped;
        ctrl.targetZoom = clamped;
        syncReadout();
        scheduleBirdDraw(ctrl);
      }
    };
    ctrl.zoomBy = (factor) => {
      const base = ctrl.zoomAnim ? ctrl.targetZoom : STATE.mapZoom;
      ctrl.zoomTo(base * factor, true);
    };
    ctrl.resetView = () => {
      ctrl.inertia = false;
      ctrl.velYaw = 0; ctrl.velPitch = 0; ctrl.velPanX = 0; ctrl.velPanY = 0;
      ctrl.targetZoom = 1.0; ctrl.zoomAnim = true;
      ctrl.targetPanX = 0; ctrl.targetPanY = 0; ctrl.panAnim = true;
      ctrl.targetYaw = 28; ctrl.targetPitch = 30; ctrl.poseAnim = true;
      startBirdAnim();
    };

    hud.addEventListener("pointerdown", e => e.stopPropagation());
    hud.addEventListener("click", e => {
      e.stopPropagation();
      const act = e.target.closest("[data-mzh]")?.dataset.mzh;
      if (act === "pins" && typeof cycleMapPinMode === "function") cycleMapPinMode();
      else if (act === "navmode") toggleBirdNavMode();
      else if (act === "in") ctrl.zoomBy(1.32);
      else if (act === "out") ctrl.zoomBy(1 / 1.32);
      else if (act === "reset") ctrl.resetView();
    });

    // Prevent context menu so desktop right-drag orbit works cleanly
    canvas.addEventListener("contextmenu", e => e.preventDefault());

    // Native map-app pointer engine:
    // 1-finger = Pan (default) or Orbit (toggled / Shift / Right-click), NO single-finger double-tap zoom
    // 2-finger = Pinch Zoom + Twist 360° Rotation + Midpoint Tilt/Pan
    const pointers = new Map();
    let mode = "none"; // "pan" | "orbit" | "pinch"
    let moved = false, downX = 0, downY = 0, downTime = 0;
    let lastX = 0, lastY = 0, lastMoveTime = 0;
    let prevDist = 0, prevMidX = 0, prevMidY = 0, prevAngle = 0;

    const getPinch = () => {
      const arr = Array.from(pointers.values());
      return {
        dist: Math.max(12, Math.hypot(arr[1].x - arr[0].x, arr[1].y - arr[0].y)),
        midX: (arr[0].x + arr[1].x) * 0.5,
        midY: (arr[0].y + arr[1].y) * 0.5,
        angle: Math.atan2(arr[1].y - arr[0].y, arr[1].x - arr[0].x)
      };
    };

    canvas.addEventListener("pointerdown", e => {
      if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 2) return;
      ctrl.inertia = false; ctrl.poseAnim = false; ctrl.zoomAnim = false; ctrl.panAnim = false;
      ctrl.velYaw = 0; ctrl.velPitch = 0; ctrl.velPanX = 0; ctrl.velPanY = 0;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      canvas.classList.add("is-dragging");
      try { canvas.setPointerCapture(e.pointerId); } catch {}

      if (pointers.size === 1) {
        const forceOrbit = e.button === 2 || e.shiftKey;
        mode = (forceOrbit || getBirdNavMode() === "orbit") ? "orbit" : "pan";
        moved = false;
        downX = lastX = e.clientX;
        downY = lastY = e.clientY;
        downTime = lastMoveTime = performance.now();
      } else if (pointers.size >= 2) {
        mode = "pinch";
        moved = true;
        ctrl.isDragging = true;
        const m = getPinch();
        prevDist = m.dist; prevMidX = m.midX; prevMidY = m.midY; prevAngle = m.angle;
      }
    });

    canvas.addEventListener("pointermove", e => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const now = performance.now();
      const panUnit = Math.max(120, Math.min(ctrl.w, ctrl.h) * 0.5);
      const maxPan = getMaxPan();

      if (pointers.size >= 2 && mode === "pinch") {
        const m = getPinch();
        const ratio = m.dist / Math.max(12, prevDist);
        if (Math.abs(ratio - 1) > 0.002) {
          STATE.mapZoom = Math.max(MIN_BZ, Math.min(MAX_BZ, STATE.mapZoom * ratio));
          syncReadout();
        }
        // Two-finger twist -> 360° horizontal rotation
        let dAngle = m.angle - prevAngle;
        if (dAngle > Math.PI) dAngle -= Math.PI * 2;
        if (dAngle < -Math.PI) dAngle += Math.PI * 2;
        STATE.birdYaw += (dAngle * 180) / Math.PI;

        // Two-finger midpoint slide -> vertical tilt in pan mode, or pan in orbit mode
        const midDx = m.midX - prevMidX;
        const midDy = m.midY - prevMidY;
        if (getBirdNavMode() === "pan") {
          STATE.birdPitch = Math.max(15, Math.min(70, STATE.birdPitch + midDy * 0.24));
        } else {
          STATE.birdPanX = Math.max(-maxPan, Math.min(maxPan, STATE.birdPanX + midDx / panUnit));
          STATE.birdPanY = Math.max(-maxPan, Math.min(maxPan, STATE.birdPanY + midDy / panUnit));
        }
        prevDist = m.dist; prevMidX = m.midX; prevMidY = m.midY; prevAngle = m.angle;
        scheduleBirdDraw(ctrl);
      } else if (pointers.size === 1 && (mode === "pan" || mode === "orbit")) {
        const dx = e.clientX - lastX, dy = e.clientY - lastY;
        if (!moved && Math.hypot(e.clientX - downX, e.clientY - downY) >= 5) {
          moved = true;
          ctrl.isDragging = true;
        }
        if (moved) {
          const dt = Math.max(8, now - lastMoveTime);
          if (mode === "pan") {
            const dpx = dx / panUnit;
            const dpy = dy / panUnit;
            STATE.birdPanX = Math.max(-maxPan, Math.min(maxPan, STATE.birdPanX + dpx));
            STATE.birdPanY = Math.max(-maxPan, Math.min(maxPan, STATE.birdPanY + dpy));
            ctrl.velPanX = ctrl.velPanX * 0.55 + ((dpx / dt) * 16.67) * 0.45;
            ctrl.velPanY = ctrl.velPanY * 0.55 + ((dpy / dt) * 16.67) * 0.45;
          } else {
            const sensYaw = ctrl.w < 460 ? 0.56 : 0.52;
            const sensPitch = ctrl.w < 460 ? 0.34 : 0.30;
            const dYaw = dx * sensYaw;
            const dPitch = dy * sensPitch;
            STATE.birdYaw += dYaw;
            STATE.birdPitch = Math.max(15, Math.min(70, STATE.birdPitch + dPitch));
            ctrl.velYaw = ctrl.velYaw * 0.55 + ((dYaw / dt) * 16.67) * 0.45;
            ctrl.velPitch = ctrl.velPitch * 0.55 + ((dPitch / dt) * 16.67) * 0.45;
          }
          scheduleBirdDraw(ctrl);
        }
        lastX = e.clientX; lastY = e.clientY;
        lastMoveTime = now;
      }
    }, { passive: true });

    const endDrag = e => {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      try { canvas.releasePointerCapture(e.pointerId); } catch {}

      if (pointers.size === 1) {
        // Seamless pinch -> single-finger handoff
        const rem = Array.from(pointers.values())[0];
        mode = getBirdNavMode() === "orbit" ? "orbit" : "pan";
        lastX = rem.x; lastY = rem.y;
        lastMoveTime = performance.now();
        ctrl.velYaw = 0; ctrl.velPitch = 0; ctrl.velPanX = 0; ctrl.velPanY = 0;
        return;
      }

      if (pointers.size === 0) {
        const wasMoved = moved;
        ctrl.isDragging = false;
        canvas.classList.remove("is-dragging");
        const now = performance.now();
        mode = "none";

        if (wasMoved) {
          const hasOrbitVel = Math.hypot(ctrl.velYaw, ctrl.velPitch) > 0.25;
          const hasPanVel = Math.hypot(ctrl.velPanX, ctrl.velPanY) > 0.004;
          if (now - lastMoveTime < 90 && (hasOrbitVel || hasPanVel)) {
            ctrl.inertia = true;
            startBirdAnim();
          } else {
            scheduleBirdDraw(ctrl);
          }
        } else if (e.type === "pointerup" && (now - downTime) < 380) {
          const rect = canvas.getBoundingClientRect();
          const cx = e.clientX - rect.left, cy = e.clientY - rect.top;
          const hits = ctrl.pts
            .map(o => ({ id: o.id, ids: o.ids, isCluster: Boolean(o.isCluster), x: o.x, y: o.y, d: Math.hypot(o.x - cx, o.y - cy), z: o.z, hidden: o.hidden }))
            .filter(o => o.d <= 26)
            .sort((a, b) => (a.hidden ? 1 : 0) - (b.hidden ? 1 : 0) || (a.d + a.z * 5) - (b.d + b.z * 5));
          if (hits.length) {
            const topHit = hits[0];
            const tw = typeof getWorkById === "function" ? getWorkById(topHit.id) : null;
            window.ATH_SOUND?.play("pin", { alt: tw?.altitude || 750 });
            const rip = document.createElement("span");
            rip.className = "map-tap-ripple";
            rip.style.left = `${topHit.x.toFixed(1)}px`;
            rip.style.top = `${topHit.y.toFixed(1)}px`;
            wrap.appendChild(rip);
            setTimeout(() => rip.remove(), 560);
            if (topHit.isCluster && Array.isArray(topHit.ids) && topHit.ids.length) {
              if (STATE.mapZoom < 2.05) ctrl.zoomTo(Math.min(MAX_BZ, Math.max(STATE.mapZoom * 1.55, 1.95)), true);
              handleMapPinTap(topHit.ids[0], topHit.ids.slice(0, 6));
            } else {
              handleMapPinTap(topHit.id, hits.flatMap(h => h.ids || [h.id]));
            }
          }
        }
      }
    };
    canvas.addEventListener("pointerup", endDrag, { passive: true });
    canvas.addEventListener("pointercancel", endDrag, { passive: true });

    canvas.addEventListener("wheel", e => {
      e.preventDefault();
      const mult = e.ctrlKey ? 0.0085 : 0.0018;
      const clampedDelta = Math.max(-180, Math.min(180, e.deltaY));
      ctrl.zoomBy(Math.exp(-clampedDelta * mult));
    }, { passive: false });
  } else {
    const r = ctrl.canvas.getBoundingClientRect();
    if (r.width >= 40 && r.height >= 40) { ctrl.w = Math.round(r.width); ctrl.h = Math.round(r.height); }
  }
  ctrl.pool = pool;
  ctrl.activeWork = activeWork;
  if (ctrl.syncReadout) ctrl.syncReadout();
  if (typeof syncAllMapPinHudButtons === "function") syncAllMapPinHudButtons();
  syncAllBirdNavHudButtons();
  scheduleBirdDraw(ctrl);
}

function scheduleBirdDraw(ctrl) {
  if (!ctrl || ctrl.raf) return;
  ctrl.raf = requestAnimationFrame(() => {
    ctrl.raf = 0;
    drawBird3dCanvas(ctrl);
  });
}

function drawQuadContourSeg(ctx, level, h00, h10, h11, h01, p00, p10, p11, p01, yOff = 0) {
  const code = (h00 >= level ? 8 : 0) | (h10 >= level ? 4 : 0) | (h11 >= level ? 2 : 0) | (h01 >= level ? 1 : 0);
  if (!code || code === 15) return;
  const ip = (a, b, pa, pb) => {
    const t = Math.abs(b - a) < 1e-5 ? 0.5 : Math.max(0.02, Math.min(0.98, (level - a) / (b - a)));
    return [pa.x + (pb.x - pa.x) * t, pa.y + (pb.y - pa.y) * t + yOff];
  };
  const T = () => ip(h00, h10, p00, p10);
  const R = () => ip(h10, h11, p10, p11);
  const B = () => ip(h01, h11, p01, p11);
  const L = () => ip(h00, h01, p00, p01);
  const seg = (a, b) => { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); };
  if (code === 1 || code === 14) seg(L(), B());
  else if (code === 2 || code === 13) seg(B(), R());
  else if (code === 3 || code === 12) seg(L(), R());
  else if (code === 4 || code === 11) seg(T(), R());
  else if (code === 5) { seg(L(), T()); seg(B(), R()); }
  else if (code === 6 || code === 9) seg(T(), B());
  else if (code === 7 || code === 8) seg(L(), T());
  else if (code === 10) { seg(L(), B()); seg(T(), R()); }
}

function isBirdPinOccluded(nx, ny, alt, sinY, cosY, tanPitch) {
  const steps = 18;
  const maxD = 1.45;
  const z0 = Math.max(0, alt) + 34;
  for (let s = 1; s <= steps; s++) {
    const d = (s / steps) * maxD;
    const sx = nx + sinY * d;
    const sy = ny + cosY * d;
    if (sx < -0.98 || sx > 0.98 || sy < -0.98 || sy > 0.98) break;
    const rayAlt = z0 + d * tanPitch * 2457;
    if (rayAlt > 2465) break;
    if (getBirdSurfaceAlt(sx, sy) > rayAlt + 28) return true;
  }
  return false;
}

function drawBird3dCanvas(ctrl) {
  const { canvas, pool, activeWork } = ctrl;
  const W = Math.max(260, ctrl.w || 552);
  const H = Math.max(200, ctrl.h || 360);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const tw = Math.round(W * dpr), th = Math.round(H * dpr);
  if (canvas.width !== tw || canvas.height !== th) {
    canvas.width = tw;
    canvas.height = th;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const pal = getBirdThemePalette();
  const {
    mapBg, folio, ruleStrong, gold, accent, accentDeep, seal, ink,
    bgRgb, isLight, hiBaseRgb, loBaseRgb, shadowRgb, sunlitRgb,
    minorCol, majorCol, activeRingCol
  } = pal;
  const lod = Boolean(ctrl.isDragging);

  // Adaptive framing + 3D Pan offset (shared identically by WebGL, Canvas2D, pins & labels)
  const isCompact = W < 420;
  const isTall = H > W * 1.15;
  const curZoom = Math.max(0.65, Math.min(3.2, Number(STATE.mapZoom) || 1));
  const panUnit = Math.min(W, H) * 0.5;
  const maxPan = Math.max(0.55, 0.45 + 0.55 * curZoom);
  STATE.birdPanX = Math.max(-maxPan, Math.min(maxPan, Number(STATE.birdPanX) || 0));
  STATE.birdPanY = Math.max(-maxPan, Math.min(maxPan, Number(STATE.birdPanY) || 0));

  const cx = W * 0.5 + STATE.birdPanX * panUnit;
  const cy = H * (isTall ? 0.54 : (isCompact ? 0.56 : 0.57)) + STATE.birdPanY * panUnit;
  const yaw = (STATE.birdYaw * Math.PI) / 180;
  const pitch = (STATE.birdPitch * Math.PI) / 180;
  const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
  const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
  const tanP = sinP / Math.max(0.15, cosP);
  const baseScale = (isTall ? Math.min(W * 0.44, H * 0.39) : (isCompact ? Math.min(W * 0.40, H * 0.48) : Math.min(W * 0.38, H * 0.49))) * curZoom;
  const snapAlt = STATE.bandTol < 9000 ? Math.max(150, Math.min(2400, Math.round(STATE.altitude / 50) * 50)) : -1;

  // Mathematically identical to WebGL vertex shader
  const proj = (nx, ny, alt) => {
    const nz = Math.max(0, alt) / 2457;
    const rx = nx * cosY - ny * sinY;
    const ry = nx * sinY + ny * cosY;
    const sy = ry * sinP - nz * 0.48 * cosP;
    const dist = -ry * cosP - nz * 0.48 * sinP;
    const p = 1 / (1 + dist * 0.24);
    return { x: cx + rx * baseScale * p, y: cy + sy * baseScale * p, z: dist, p };
  };

  // Compute Kjerag halo center anchored behind the highest visible crest
  let kjeragHalo = null;
  if (STATE.style === "kjerag") {
    const liak = PARNASSUS_PEAKS[0];
    const lp = proj(liak.nx, liak.ny, getBirdSurfaceAlt(liak.nx, liak.ny));
    const hr = Math.min(W * 0.36, H * 0.52);
    kjeragHalo = { hx: lp.x, hy: Math.max(hr * 0.46, Math.min(H * 0.48, lp.y + hr * 0.16)), hr };
  }

  // LAYER 1: Render 224x224 WebGL terrain (adaptive drag DPR for silky 60fps rotation/pan)
  const glDpr = lod ? Math.min(dpr, 1.25) : dpr;
  const usedWebGL = drawBirdTerrainWebGL(ctrl.glState, ctrl.glCanvas, W, H, glDpr, pal, {
    cosY, sinY, cosP, sinP, cx, cy, baseScale, snapAlt, lod, showContours: true
  });

  if (usedWebGL) {
    ctx.clearRect(0, 0, W, H);
    if (ctrl.glCanvas) {
      ctrl.glCanvas.style.display = "block";
      if (kjeragHalo) {
        ctrl.glCanvas.style.background = buildKjeragSkyBackdropCss(kjeragHalo.hx, kjeragHalo.hy, kjeragHalo.hr, mapBg, bgRgb, pal.accentRgb);
      } else {
        ctrl.glCanvas.style.background = isLight
          ? `linear-gradient(180deg, ${rgbCss(mixRgb(bgRgb, pal.loBaseRgb, 0.45), 1)} 0%, ${mapBg} 52%, ${mapBg} 100%)`
          : `linear-gradient(180deg, ${rgbCss(mixRgb(bgRgb, pal.folioRgb, 0.65), 1)} 0%, ${mapBg} 54%, ${mapBg} 100%)`;
      }
    }
  } else {
    if (ctrl.glCanvas) ctrl.glCanvas.style.display = "none";
    ctx.fillStyle = mapBg;
    ctx.fillRect(0, 0, W, H);
    if (kjeragHalo) drawKjeragHaloOnCtx(ctx, kjeragHalo.hx, kjeragHalo.hy, kjeragHalo.hr);

    const N = BIRD_MESH_N, stride = N + 1;
    const P = new Array(stride * stride);
    for (let j = 0; j <= N; j++) {
      const ny = (j / N) * 2 - 1;
      for (let i = 0; i <= N; i++) {
        const nx = (i / N) * 2 - 1;
        P[j * stride + i] = proj(nx, ny, BIRD_MESH_Z[j * stride + i]);
      }
    }

    const lx = -0.66, ly = -0.44, lz = 0.60;
    const minorLevels = [250, 750, 1250, 1750, 2250];
    const majorLevels = [500, 1000, 1500, 2000];
    const cellStep = 2 / N;
    const iStart = sinY >= 0 ? 0 : N - 1, iEnd = sinY >= 0 ? N : -1, iStep = sinY >= 0 ? 1 : -1;
    const jStart = cosY >= 0 ? 0 : N - 1, jEnd = cosY >= 0 ? N : -1, jStep = cosY >= 0 ? 1 : -1;
    const jOuter = Math.abs(cosY) >= Math.abs(sinY);

    const drawTri = (a, b, c, fillStr) => {
      ctx.fillStyle = fillStr; ctx.strokeStyle = fillStr; ctx.lineWidth = 0.65;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    };

    const renderCell = (i, j) => {
      const idx00 = j * stride + i, idx10 = idx00 + 1, idx01 = idx00 + stride, idx11 = idx01 + 1;
      const h00 = BIRD_MESH_Z[idx00], h10 = BIRD_MESH_Z[idx10], h11 = BIRD_MESH_Z[idx11], h01 = BIRD_MESH_Z[idx01];
      const hMax = Math.max(h00, h10, h11, h01);
      if (hMax <= 1.5) return;
      const p00 = P[idx00], p10 = P[idx10], p11 = P[idx11], p01 = P[idx01];
      const hMin = Math.min(h00, h10, h11, h01);
      const shadeTri = (ha, hb, hc, dzx, dzy) => {
        const hTri = (ha + hb + hc) / 3;
        const invLen = 1 / Math.hypot(-dzx, -dzy, 1);
        const dot = Math.max(-1, Math.min(1, (-dzx * lx - dzy * ly + lz) * invLen));
        const shade = Math.max(0, Math.min(1, (dot + 0.35) / 1.35));
        const elevT = Math.pow(Math.max(0, Math.min(1, hTri / 2457)), 0.85);
        let fill = mixRgb(loBaseRgb, hiBaseRgb, elevT);
        fill = shade < 0.5 ? mixRgb(shadowRgb, fill, shade * 2) : mixRgb(fill, sunlitRgb, (shade - 0.5) * 0.72);
        if (hTri < 240) {
          const u = Math.max(0, Math.min(1, hTri / 240));
          fill = mixRgb(bgRgb, fill, u * u * (3 - 2 * u));
        }
        return rgbCss(fill, 1);
      };
      const dzxA = (h10 - h00) / (2457 * cellStep), dzyA = (h11 - h10) / (2457 * cellStep);
      const dzxB = (h11 - h01) / (2457 * cellStep), dzyB = (h01 - h00) / (2457 * cellStep);
      const zA = p00.z + p10.z + p11.z, zB = p00.z + p11.z + p01.z;
      const colA = shadeTri(h00, h10, h11, dzxA, dzyA);
      const colB = shadeTri(h00, h11, h01, dzxB, dzyB);
      if (zA >= zB) { drawTri(p00, p10, p11, colA); drawTri(p00, p11, p01, colB); }
      else { drawTri(p00, p11, p01, colB); drawTri(p00, p10, p11, colA); }

      if (!lod) {
        let hasMinor = false;
        ctx.beginPath();
        for (let m = 0; m < minorLevels.length; m++) {
          const lv = minorLevels[m];
          if (lv > hMin && lv < hMax) { drawQuadContourSeg(ctx, lv, h00, h10, h11, h01, p00, p10, p11, p01, -0.55); hasMinor = true; }
        }
        if (hasMinor) { ctx.strokeStyle = minorCol; ctx.lineWidth = 0.65; ctx.stroke(); }
      }
      let hasMajor = false;
      ctx.beginPath();
      for (let m = 0; m < majorLevels.length; m++) {
        const lv = majorLevels[m];
        if (lv > hMin && lv < hMax) { drawQuadContourSeg(ctx, lv, h00, h10, h11, h01, p00, p10, p11, p01, -0.8); hasMajor = true; }
      }
      if (hasMajor) { ctx.strokeStyle = majorCol; ctx.lineWidth = 1.25; ctx.stroke(); }
      if (snapAlt >= 150 && snapAlt > hMin && snapAlt < hMax) {
        ctx.beginPath();
        drawQuadContourSeg(ctx, snapAlt, h00, h10, h11, h01, p00, p10, p11, p01, -1.25);
        ctx.strokeStyle = activeRingCol; ctx.lineWidth = isLight ? 2.6 : 2.25; ctx.stroke();
      }
    };

    if (jOuter) {
      for (let j = jStart; j !== jEnd; j += jStep) for (let i = iStart; i !== iEnd; i += iStep) renderCell(i, j);
    } else {
      for (let i = iStart; i !== iEnd; i += iStep) for (let j = jStart; j !== jEnd; j += jStep) renderCell(i, j);
    }
  }

  // LAYER 1.5: Draped USGS valley streams & real A* mountain trails hugging the 3D Mount Parnassus surface
  const showStreams3d = !STATE.mapLayers || STATE.mapLayers.streams !== false;
  if (showStreams3d && typeof PLAN_STREAMS !== "undefined" && Array.isArray(PLAN_STREAMS) && typeof mapToNorm === "function") {
    ctx.save();
    ctx.strokeStyle = pal.streamCol || "#4B8DB8";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let si = 0; si < PLAN_STREAMS.length; si++) {
      const st = PLAN_STREAMS[si];
      if (!st || !st.pts || st.pts.length < 5) continue;
      if (lod && (st.order || 1) < 1.8) continue;
      const isMain = (st.order || 1) >= 1.8;
      ctx.lineWidth = isMain ? (isCompact ? 1.1 : 1.35) : (isCompact ? 0.7 : 0.85);
      ctx.globalAlpha = isMain ? (isLight ? 0.72 : 0.64) : (isLight ? 0.44 : 0.38);
      ctx.beginPath();
      let penDown = false;
      const step = lod ? 2 : 1;
      for (let k = 0; k < st.pts.length; k += step) {
        const pt = st.pts[k];
        const { nx: snx, ny: sny } = mapToNorm(pt.x != null ? pt.x : pt[0], pt.y != null ? pt.y : pt[1]);
        if (Math.abs(snx) > 0.96 || Math.abs(sny) > 0.96) { penDown = false; continue; }
        const salt = getBirdSurfaceAlt(snx, sny);
        if (salt < 5) { penDown = false; continue; }
        if (isBirdPinOccluded(snx, sny, salt + 20, sinY, cosY, tanP)) { penDown = false; continue; }
        const p3 = proj(snx, sny, salt + 10);
        if (!penDown) { ctx.moveTo(p3.x, p3.y); penDown = true; }
        else ctx.lineTo(p3.x, p3.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  const showTrails3d = !STATE.mapLayers || STATE.mapLayers.trails !== false;
  if (showTrails3d && typeof buildRationalTrails === "function" && typeof mapToNorm === "function" && STATE.works.length > 1) {
    const tSig = (typeof PLAN_VERSION !== "undefined" ? PLAN_VERSION : 0) + ":" + STATE.works.length + ":" + (STATE.works[0]?.id || "");
    if (!drawBird3dCanvas._trailCache || drawBird3dCanvas._trailCache.sig !== tSig) {
      const td3d = buildRationalTrails(STATE.works || [], STATE.questions || [], { ridgeFocus: STATE.ridgeFocus || '' });
      drawBird3dCanvas._trailCache = { sig: tSig, segs: Array.isArray(td3d?.segments) ? td3d.segments : [] };
    }
    const segs3d = drawBird3dCanvas._trailCache.segs || [];
    const focusRidge3d = STATE.ridgeFocus || "";
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let ti = 0; ti < segs3d.length; ti++) {
      const seg = segs3d[ti];
      if (!seg || !seg.pts || seg.pts.length < 2) continue;
      const dimmed = focusRidge3d && seg.domain !== focusRidge3d && !seg.isSaddle;
      if (lod && dimmed) continue;
      const step = lod ? 3 : 2;
      const runPts = [];
      let curRun = [];
      for (let k = 0; k < seg.pts.length; k += step) {
        const pt = seg.pts[k];
        const { nx: tnx, ny: tny } = mapToNorm(pt.x != null ? pt.x : pt[0], pt.y != null ? pt.y : pt[1]);
        if (Math.abs(tnx) > 0.95 || Math.abs(tny) > 0.95) {
          if (curRun.length >= 2) runPts.push(curRun);
          curRun = [];
          continue;
        }
        const talt = getBirdSurfaceAlt(tnx, tny);
        if (talt < 5 || isBirdPinOccluded(tnx, tny, talt + 24, sinY, cosY, tanP)) {
          if (curRun.length >= 2) runPts.push(curRun);
          curRun = [];
          continue;
        }
        curRun.push(proj(tnx, tny, talt + 14));
      }
      if (curRun.length >= 2) runPts.push(curRun);
      if (!runPts.length) continue;

      const drawRuns = () => {
        ctx.beginPath();
        for (let r = 0; r < runPts.length; r++) {
          const run = runPts[r];
          ctx.moveTo(run[0].x, run[0].y);
          for (let j = 1; j < run.length; j++) ctx.lineTo(run[j].x, run[j].y);
        }
        ctx.stroke();
      };
      // Paper casing for crisp separation over contours
      ctx.setLineDash([]);
      ctx.strokeStyle = mapBg;
      ctx.lineWidth = seg.isSaddle ? 2.0 : 2.3;
      ctx.globalAlpha = dimmed ? 0.16 : 0.68;
      drawRuns();
      // Vermilion dashed mountain trail
      ctx.setLineDash(seg.isSaddle ? [2.6, 2.6] : [4.2, 2.8]);
      ctx.strokeStyle = pal.trailCol || "#C44B37";
      ctx.lineWidth = seg.isSaddle ? 0.85 : 1.05;
      ctx.globalAlpha = dimmed ? 0.22 : (isLight ? 0.86 : 0.82);
      drawRuns();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  // LAYER 2 & 3: Book pins completely decoupled from terrain cells (respecting Pin Display Mode)
  const pinMode = typeof getMapPinMode === "function" ? getMapPinMode() : "std";
  ctrl.pts = [];
  if (pinMode !== "none") {
    const poolIds = new Set(pool.map(x => x.id));
    const focusRidge = STATE.ridgeFocus || "";
    const worksToShow = typeof filterWorksForPinMode === "function"
      ? filterWorksForPinMode(STATE.works, pool, activeWork)
      : STATE.works;
    const pinList = [];
    for (let wi = 0; wi < worksToShow.length; wi++) {
      const w = worksToShow[wi];
      let nx = w.nx || 0, ny = w.ny || 0;
      let surfAlt = getBirdSurfaceAlt(nx, ny);
      // Keep every pin strictly inside the opaque visible mountain skirt (surfAlt >= 105m)
      if (false && surfAlt < 105) {
        for (let step = 1; step <= 14 && surfAlt < 105; step++) {
          const shrink = 1 - step * 0.032;
          const tx = nx * shrink, ty = ny * shrink;
          const th = getBirdSurfaceAlt(tx, ty);
          if (th > surfAlt) { nx = tx; ny = ty; surfAlt = th; }
        }
      }
      const alt = Math.max(18, surfAlt);
      const pt = proj(nx, ny, alt + 16);
      const basePt = proj(nx, ny, alt);
      const hidden = isBirdPinOccluded(nx, ny, alt, sinY, cosY, tanP);
      const isAct = activeWork?.id === w.id || STATE.loupeWorkId === w.id;
      const ridgeMatch = !focusRidge || w.domain === focusRidge;
      pinList.push({ w, nx, ny, alt, pt, basePt, hidden, isAct, ridgeMatch, dx: pt.x, dy: pt.y });
    }
    pinList.sort((a, b) => b.pt.z - a.pt.z);

    // 2-pass gentle screen-space de-clumping (for moderate counts) & O(N) clustering (for std mode)
    const visPins = pinList.filter(p => !p.hidden && (!focusRidge || p.ridgeMatch || p.isAct));
    const use3dCluster = pinMode === "std" && visPins.length >= 26 && curZoom < 2.15;
    const minPinSep = isCompact ? 7.8 : 8.8;
    const maxDrift = isCompact ? 5.8 : 4.8;
    if (!lod && !use3dCluster && visPins.length > 1 && visPins.length <= 120) {
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < visPins.length; i++) {
          const a = visPins[i];
          for (let j = i + 1; j < visPins.length; j++) {
            const b = visPins[j];
            const vx = b.dx - a.dx;
            const vy = b.dy - a.dy;
            const d2 = vx * vx + vy * vy;
            if (d2 < minPinSep * minPinSep) {
              const d = Math.sqrt(d2) || 0.01;
              const push = (minPinSep - d) * 0.45;
              const ux = d > 0.02 ? vx / d : Math.cos((i * 2.39996) + j);
              const uy = d > 0.02 ? vy / d : Math.sin((i * 2.39996) + j);
              if (!a.isAct && !a.w.pinned) { a.dx -= ux * push; a.dy -= uy * push; }
              if (!b.isAct && !b.w.pinned) { b.dx += ux * push; b.dy += uy * push; }
            }
          }
        }
        for (let i = 0; i < visPins.length; i++) {
          const p = visPins[i];
          const ox = p.dx - p.pt.x, oy = p.dy - p.pt.y;
          const od = Math.hypot(ox, oy);
          if (od > maxDrift) {
            p.dx = p.pt.x + (ox / od) * maxDrift;
            p.dy = p.pt.y + (oy / od) * maxDrift;
          }
        }
      }
    }

    for (let k = 0; k < pinList.length; k++) {
      const { w, pt, hidden, isAct, ridgeMatch } = pinList[k];
      if (!hidden) continue;
      ctrl.pts.push({ id: w.id, x: pt.x, y: pt.y, z: pt.z, hidden: true });
      ctx.save();
      ctx.globalAlpha = isAct ? 0.52 : (ridgeMatch ? (isCompact ? 0.14 : 0.20) : 0.06);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isAct ? 4.2 : (isCompact ? 2.0 : 2.5), 0, Math.PI * 2);
      ctx.fillStyle = isAct ? seal : ruleStrong;
      ctx.fill();
      if (isAct) {
        ctx.strokeStyle = seal; ctx.lineWidth = 1.2; ctx.setLineDash([2.5, 2.5]);
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 8.2, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }

    const drawSinglePin3d = (item) => {
      const { w, pt, basePt, isAct, ridgeMatch, dx, dy } = item;
      ctrl.pts.push({ id: w.id, x: dx, y: dy, z: pt.z, hidden: false });
      const inPool = poolIds.has(w.id);
      const st = normalizeStatus(w.status);
      const baseR = isCompact
        ? (isAct ? 5.2 : (inPool ? 3.5 : 2.15))
        : (isAct ? 6.2 : (inPool ? 4.6 : 3.0));
      const r = baseR * (ridgeMatch || isAct ? 1 : 0.72) * Math.max(0.84, Math.min(1.20, pt.p));
      let depthAlpha = isAct ? 1 : Math.max(0.68, Math.min(1, 0.96 - pt.z * 0.22));
      if (!ridgeMatch && !isAct) depthAlpha *= 0.22;

      ctx.save();
      ctx.globalAlpha = depthAlpha;
      if ((isAct || w.pinned) && Math.hypot(dx - basePt.x, dy - basePt.y) > 4) {
        ctx.strokeStyle = isAct ? seal : gold;
        ctx.lineWidth = 1;
        ctx.globalAlpha = depthAlpha * 0.55;
        ctx.beginPath(); ctx.moveTo(basePt.x, basePt.y); ctx.lineTo(dx, dy); ctx.stroke();
        ctx.globalAlpha = depthAlpha;
      }
      if (w.pinned) {
        ctx.strokeStyle = gold; ctx.lineWidth = 1.25; ctx.setLineDash([2.5, 2]);
        ctx.beginPath(); ctx.arc(dx, dy, r + (isCompact ? 3.4 : 4.2), 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
      if (isAct) {
        ctx.strokeStyle = seal; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(dx, dy, r + (isCompact ? 4.2 : 5.2), 0, Math.PI * 2); ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      const strokeW = isCompact ? 1.3 : (isLight ? 1.8 : 1.5);
      if (st === "踏破済" || st === "殿堂") {
        ctx.fillStyle = isAct ? seal : (st === "殿堂" ? gold : (inPool ? activeRingCol : ruleStrong));
        ctx.fill();
        ctx.strokeStyle = isLight ? "#ffffff" : folio; ctx.lineWidth = isCompact ? 1.15 : 1.4; ctx.stroke();
      } else if (st === "登攀中") {
        ctx.fillStyle = mapBg; ctx.fill();
        ctx.strokeStyle = seal; ctx.lineWidth = isCompact ? 1.6 : 2.0; ctx.stroke();
      } else {
        ctx.fillStyle = mapBg; ctx.fill();
        ctx.strokeStyle = isAct ? seal : (inPool ? activeRingCol : ruleStrong);
        ctx.lineWidth = strokeW; ctx.stroke();
      }
      ctx.restore();
    };

    if (!use3dCluster) {
      for (let k = 0; k < pinList.length; k++) {
        if (!pinList[k].hidden) drawSinglePin3d(pinList[k]);
      }
    } else {
      const clusterPx = Math.max(12, (isCompact ? 19 : 23) / Math.max(0.85, curZoom));
      const cellSize = clusterPx;
      const gridMap = new Map();
      const clusters3d = [];
      const standalone3d = [];

      for (let k = 0; k < pinList.length; k++) {
        const item = pinList[k];
        if (item.hidden) continue;
        if (item.isAct || item.w.pinned) {
          standalone3d.push(item);
          continue;
        }
        const gx = Math.floor(item.dx / cellSize);
        const gy = Math.floor(item.dy / cellSize);
        let joined = null;
        for (let ox = -1; ox <= 1 && !joined; ox++) {
          for (let oy = -1; oy <= 1 && !joined; oy++) {
            const bucket = gridMap.get(`${gx + ox},${gy + oy}`);
            if (!bucket) continue;
            for (let bi = 0; bi < bucket.length; bi++) {
              const cl = bucket[bi];
              if (cl.ridgeMatch !== item.ridgeMatch) continue;
              if (Math.hypot(cl.cx - item.dx, cl.cy - item.dy) <= clusterPx) {
                joined = cl;
                break;
              }
            }
          }
        }
        if (joined) {
          const n = joined.items.length;
          joined.cx = (joined.cx * n + item.dx) / (n + 1);
          joined.cy = (joined.cy * n + item.dy) / (n + 1);
          joined.zSum += item.pt.z;
          joined.items.push(item);
          if (poolIds.has(item.w.id)) joined.inPoolCount++;
        } else {
          const cl = {
            cx: item.dx, cy: item.dy, zSum: item.pt.z,
            ridgeMatch: item.ridgeMatch,
            items: [item],
            inPoolCount: poolIds.has(item.w.id) ? 1 : 0
          };
          clusters3d.push(cl);
          const key = `${gx},${gy}`;
          if (!gridMap.has(key)) gridMap.set(key, []);
          gridMap.get(key).push(cl);
        }
      }

      for (let c = 0; c < clusters3d.length; c++) {
        const cl = clusters3d[c];
        if (cl.items.length === 1) {
          drawSinglePin3d(cl.items[0]);
          continue;
        }
        const count = cl.items.length;
        const avgZ = cl.zSum / count;
        const ids = cl.items.map(it => it.w.id);
        ctrl.pts.push({ id: ids[0], ids, isCluster: true, x: cl.cx, y: cl.cy, z: avgZ, hidden: false });
        const r = (isCompact ? 6.8 : 7.8) + Math.min(4.6, Math.log2(count) * 1.7);
        const ringCol = cl.inPoolCount > 0 ? activeRingCol : gold;
        const alpha = (cl.ridgeMatch ? Math.max(0.74, Math.min(1, 0.96 - avgZ * 0.2)) : 0.24);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = ringCol; ctx.lineWidth = 0.9; ctx.setLineDash([2.4, 1.8]);
        ctx.beginPath(); ctx.arc(cl.cx, cl.cy, r + 2.6, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = mapBg;
        ctx.strokeStyle = ringCol; ctx.lineWidth = 1.65;
        ctx.beginPath(); ctx.arc(cl.cx, cl.cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = ink;
        ctx.font = `700 ${count >= 10 ? (isCompact ? 8.5 : 9.2) : (isCompact ? 9.2 : 10)}px "IBM Plex Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(count), cl.cx, cl.cy + 0.5);
        ctx.restore();
      }

      for (let i = 0; i < standalone3d.length; i++) {
        drawSinglePin3d(standalone3d[i]);
      }
    }
  }

  // LAYER 3.5: Draped 3D BC Tent & Water-Source Cartographic Symbols (synced with ▤ 層)
  const showSymbols3d = !STATE.mapLayers || STATE.mapLayers.symbols !== false;
  if (showSymbols3d) {
    ctx.save();
    for (const w of (STATE.works || [])) {
      if (!w || (!w.camp?.active && w.nodeRole !== "ref")) continue;
      if (!Number.isFinite(w.nx) || !Number.isFinite(w.ny)) continue;
      const pt = proj(w.nx, w.ny, getBirdSurfaceAlt(w.nx, w.ny) + 18);
      if (w.camp && w.camp.active) {
        const ox = pt.x, oy = pt.y - 8;
        ctx.beginPath(); ctx.arc(ox, oy, 5.8, 0, Math.PI * 2);
        ctx.fillStyle = mapBg; ctx.fill();
        ctx.lineWidth = 1.25; ctx.strokeStyle = isLight ? "#a83c2b" : "#de6f58"; ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ox, oy - 3.0); ctx.lineTo(ox - 3.2, oy + 2.4); ctx.lineTo(ox + 3.2, oy + 2.4); ctx.closePath();
        ctx.strokeStyle = ink; ctx.lineWidth = 0.95; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ox, oy - 3.0); ctx.lineTo(ox, oy - 5.6); ctx.lineTo(ox + 3.2, oy - 4.6); ctx.lineTo(ox, oy - 3.6);
        ctx.fillStyle = isLight ? "#a83c2b" : "#de6f58"; ctx.fill();
      }
      if (w.nodeRole === "ref") {
        const rx = pt.x - 8, ry = pt.y - 6;
        ctx.beginPath(); ctx.arc(rx, ry, 4.6, 0, Math.PI * 2);
        ctx.fillStyle = mapBg; ctx.fill();
        ctx.lineWidth = 1.2; ctx.strokeStyle = isLight ? "#4b8db8" : "#5daad4"; ctx.stroke();
        ctx.beginPath(); ctx.arc(rx, ry, 1.7, 0, Math.PI * 2);
        ctx.fillStyle = isLight ? "#4b8db8" : "#5daad4"; ctx.fill();
      }
    }
    ctx.restore();
  }

  // LAYER 4: Peak markers & wide-clearance 2D collision-avoided haloed labels (labels synced with ▤ 層)
  const showLabels3d = !STATE.mapLayers || STATE.mapLayers.labels !== false;
  const peakItems = PARNASSUS_PEAKS.map(p => {
    const pt = proj(p.nx, p.ny, getBirdSurfaceAlt(p.nx, p.ny) + 42);
    return { p, pt };
  }).sort((a, b) => a.pt.z - b.pt.z);

  const placedRects = [];
  const labelDraws = [];
  const dxUnit = isCompact ? 34 : 42;
  const dyUnit = isCompact ? 18 : 20;
  const candidateOffsets = [
    [0, 0],
    [0, -dyUnit],
    [-dxUnit, -dyUnit * 0.65],
    [dxUnit, -dyUnit * 0.65],
    [-dxUnit * 1.45, 0],
    [dxUnit * 1.45, 0],
    [0, dyUnit * 1.35],
    [-dxUnit * 1.6, -dyUnit * 1.4],
    [dxUnit * 1.6, -dyUnit * 1.4],
    [0, -dyUnit * 2.25],
    [-dxUnit * 2.2, -dyUnit * 0.4],
    [dxUnit * 2.2, -dyUnit * 0.4],
    [-dxUnit * 1.4, dyUnit * 1.35],
    [dxUnit * 1.4, dyUnit * 1.35],
    [-dxUnit * 2.3, -dyUnit * 1.7],
    [dxUnit * 2.3, -dyUnit * 1.7],
    [0, -dyUnit * 3.2],
    [-dxUnit * 2.7, dyUnit * 0.9],
    [dxUnit * 2.7, dyUnit * 0.9],
    [0, dyUnit * 2.4]
  ];

  const overlapArea = (a, b) => {
    const ox = Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1));
    const oy = Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
    return ox * oy;
  };

  for (let k = 0; k < peakItems.length; k++) {
    const { p, pt } = peakItems[k];
    const lbl = p.short || p.name;
    const fSize = Math.max(isCompact ? 8.5 : 9.5, Math.round((isCompact ? 9.5 : 10.8) * pt.p));
    ctx.font = `600 ${fSize}px "Shippori Mincho", "Noto Serif JP", serif`;
    const lw = ctx.measureText(lbl).width + 18;
    const lh = fSize + 9;
    const baseX = pt.x;
    const baseY = pt.y - 11;
    const minX = lw * 0.5 + 6, maxX = Math.max(minX, W - lw * 0.5 - 6);
    const minY = lh + 4, maxY = H - 8;

    let chosenX = Math.max(minX, Math.min(maxX, baseX));
    let chosenY = Math.max(minY, Math.min(maxY, baseY));
    let bestScore = Infinity;

    for (let oi = 0; oi < candidateOffsets.length; oi++) {
      const [ox, oy] = candidateOffsets[oi];
      const cxTest = Math.max(minX, Math.min(maxX, baseX + ox));
      const cyTest = Math.max(minY, Math.min(maxY, baseY + oy));
      const rect = { x1: cxTest - lw * 0.5, x2: cxTest + lw * 0.5, y1: cyTest - lh, y2: cyTest + 3 };

      let totalOverlap = 0;
      for (let rIdx = 0; rIdx < placedRects.length; rIdx++) {
        totalOverlap += overlapArea(rect, placedRects[rIdx]);
      }
      if (totalOverlap === 0) {
        chosenX = cxTest;
        chosenY = cyTest;
        bestScore = 0;
        break;
      }
      const distPenalty = Math.hypot(cxTest - baseX, cyTest - baseY) * 0.14;
      const score = totalOverlap + distPenalty;
      if (score < bestScore) {
        bestScore = score;
        chosenX = cxTest;
        chosenY = cyTest;
      }
    }

    placedRects.push({ x1: chosenX - lw * 0.5, x2: chosenX + lw * 0.5, y1: chosenY - lh, y2: chosenY + 3 });
    labelDraws.push({ p, pt, lbl, fSize, chosenX, chosenY, baseY });
  }

  for (let k = labelDraws.length - 1; k >= 0; k--) {
    const { p, pt, lbl, fSize, chosenX, chosenY, baseY } = labelDraws[k];
    const dim = STATE.ridgeFocus && STATE.ridgeFocus !== p.id;
    const alpha = Math.max(0.58, Math.min(1, 0.90 - pt.z * 0.22)) * (dim ? 0.45 : 1);
    ctx.save();
    ctx.globalAlpha = alpha;

    if (Math.hypot(chosenX - pt.x, chosenY - baseY) > 6) {
      ctx.save();
      ctx.globalAlpha = alpha * 0.62;
      ctx.strokeStyle = isLight ? accentDeep : gold;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      const targetEndY = chosenY < pt.y ? chosenY + 2 : chosenY - fSize;
      ctx.moveTo(pt.x, pt.y - 5.5);
      ctx.lineTo(chosenX, targetEndY);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = mapBg;
    ctx.strokeStyle = isLight ? accentDeep : gold;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y - 5.5);
    ctx.lineTo(pt.x - 4.8, pt.y + 3.2);
    ctx.lineTo(pt.x + 4.8, pt.y + 3.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (showLabels3d) {
      ctx.font = `600 ${fSize}px "Shippori Mincho", "Noto Serif JP", serif`;
      ctx.textAlign = "center";
      if (!lod || usedWebGL) {
        ctx.lineJoin = "round";
        ctx.strokeStyle = mapBg;
        ctx.lineWidth = 4.4;
        ctx.strokeText(lbl, chosenX, chosenY);
      }
      ctx.fillStyle = ink;
      ctx.fillText(lbl, chosenX, chosenY);
    }
    ctx.restore();
  }

  if ($("birdAngleLabel")) $("birdAngleLabel").textContent = `${Math.round(((STATE.birdYaw % 360) + 360) % 360)}°`;
}

function openMapExpand() {
  STATE.mapExpanded = true;
  STATE.expMode = ["plan", "side", "bird3d"].includes(STATE.mapMode) ? STATE.mapMode : "plan";
  $("mapExpandModal").classList.add("open");
  renderExpandedMap();
}
function closeMapExpand() {
  STATE.mapExpanded = false;
  $("mapExpandModal").classList.remove("open");
  renderPorticus();
}
function renderExpandedMap() {
  if (!STATE.mapExpanded) return;
  $("expModeBtns").querySelectorAll("[data-expmode]").forEach(b => b.classList.toggle("active", b.dataset.expmode === STATE.expMode));
  const pool = getBandPool();
  const w = pool[STATE.porticusIndex];
  if (STATE.expMode === "plan") renderPlanMap(pool, w, "expCanvasWrap", "expPlanSvg");
  else if (STATE.expMode === "side") renderSideProfile(pool, w, "expCanvasWrap", "expSideSvg");
  else {
    if (!$("expBirdInner")) $("expCanvasWrap").innerHTML = `<div id="expBirdInner" class="bird-canvas-wrap"></div>`;
    renderBird3dMap(pool, w, "expBirdInner", "expBirdCanvas");
  }
  renderMapLoupe("expLoupeSlot");
}
