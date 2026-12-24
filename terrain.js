/**
 * @file js/core/terrain.js
 * @role パルナッソス統一標高モデル H(x,y)・全面連続2D地形(広麓)・D8水系抽出・尾根セクター配置・A*合理的トレイル網・衛星DEMキャッシュ・3D高解像度DEM生成
 * @depends なし（最先に読込）。非同期更新時のみ STATE / renderPorticus / renderExpandedMap を参照
 * @provides GRID_W, GRID_H, MAP_W, MAP_H, MAP_PAD_X, MAP_PAD_Y, PARNASSUS_PEAKS, normToMap, mapToNorm, getElevation, getPlanElevation, samplePlanElevation, sampleBirdElevation, HEIGHT_GRID, PLAN_GRID_W, PLAN_GRID_H, PLAN_HEIGHT_GRID, PLAN_CONTOURS, PLAN_STREAMS, PLAN_VERSION, PROFILE_MAX, PROFILE_FRONT, BIRD_MESH_N, BIRD_MESH_Z, BIRD_DEM_N, BIRD_DEM_Z, BIRD_DEM_VERSION, CONTOUR_LEVELS, HYPSO_BANDS, CONTOUR_3D_MAP, computeBookCoord, findContourCoord, buildRationalTrails, loadParnassusDemAsync
 * @do-not-break DEM_CACHE_KEY(athenaeum_parnassus_dem_v1)
 */
"use strict";

/* === 1. PARNASSUS UNIFIED ELEVATION MODEL H(x,y), FULL-BLEED 2D TOPOGRAPHY & 3D CACHE === */
const GRID_W = 88, GRID_H = 60, MAP_W = 552, MAP_H = 360, MAP_PAD_X = 36, MAP_PAD_Y = 26;
const PLAN_GRID_W = 128, PLAN_GRID_H = 84;
const DEM_CACHE_KEY = "athenaeum_parnassus_dem_v1";
const DEM_N = 88;
const PARNASSUS_BOUNDS = { lonMin: 22.495, lonMax: 22.715, latMin: 38.455, latMax: 38.605, z: 10 };

// Each peak has a canonical outward ridge-sector azimuth (ridgeAng) and angular spread (ridgeSpan)
// so works form coherent mountain ridge routes rather than 360-degree random scatter.
const PARNASSUS_PEAKS = [
  { id:"math", name:"リアクラ主峰",     short:"リアクラ",         disc:"数理・物理", maxAlt:2457, nx: 0.02, ny:-0.14, sx:0.24, sy:0.18, rot:-0.32, ridgeAng:-1.72, ridgeSpan:0.52, sec:[-0.22, 0.28, -0.32, 0.16] },
  { id:"phil", name:"ゲロントヴラホス", short:"ゲロントヴラホス", disc:"哲学・倫理", maxAlt:2350, nx: 0.42, ny:-0.08, sx:0.22, sy:0.17, rot: 0.48, ridgeAng: 0.08, ridgeSpan:0.56, sec:[ 0.20, 0.68, -0.35, 0.22] },
  { id:"life", name:"カロギロス峰",     short:"カロギロス",       disc:"生命・認知", maxAlt:2200, nx: 0.22, ny:-0.44, sx:0.20, sy:0.16, rot:-0.58, ridgeAng:-0.92, ridgeSpan:0.54, sec:[-0.18, 0.45, -0.72,-0.28] },
  { id:"lang", name:"ツァルコス峰",     short:"ツァルコス",       disc:"言語・情報", maxAlt:2000, nx:-0.40, ny:-0.20, sx:0.21, sy:0.16, rot: 0.36, ridgeAng:-2.56, ridgeSpan:0.56, sec:[-0.68,-0.18, -0.55, 0.02] },
  { id:"hist", name:"デルフォイ南稜",   short:"デルフォイ",       disc:"歴史・文明", maxAlt:1850, nx:-0.06, ny: 0.30, sx:0.24, sy:0.17, rot:-0.22, ridgeAng: 1.48, ridgeSpan:0.58, sec:[-0.32, 0.35,  0.16, 0.66] },
  { id:"art",  name:"コリュキオン西稜", short:"コリュキオン",     disc:"建築・芸術", maxAlt:1650, nx:-0.46, ny: 0.20, sx:0.21, sy:0.16, rot: 0.62, ridgeAng: 2.52, ridgeSpan:0.56, sec:[-0.74,-0.24,  0.04, 0.56] }
];

const normToMap = (nx, ny) => ({
  x: MAP_PAD_X + ((nx + 1) * 0.5) * (MAP_W - MAP_PAD_X * 2),
  y: MAP_PAD_Y + ((ny + 1) * 0.5) * (MAP_H - MAP_PAD_Y * 2)
});

const mapToNorm = (x, y) => ({
  nx: ((x - MAP_PAD_X) / (MAP_W - MAP_PAD_X * 2)) * 2 - 1,
  ny: ((y - MAP_PAD_Y) / (MAP_H - MAP_PAD_Y * 2)) * 2 - 1
});

let ACTIVE_DEM_GRID = null;
let DEM_SOURCE = "SYNTH";

function smoothEdgeMask(nx, ny) {
  const r = Math.hypot(nx * 0.98, ny * 0.98);
  if (r <= 0.68) return 1;
  if (r >= 0.96) return 0;
  const t = (r - 0.68) / 0.28;
  return 1 - t * t * (3 - 2 * t);
}

// Organic flaring foothill apron for 3D floating massif
function smoothBirdSkirtMask(nx, ny) {
  const ang = Math.atan2(ny, nx);
  const spur = 0.036 * Math.cos(ang * 3 + 0.5) + 0.024 * Math.sin(ang * 5 - 0.9);
  const r = Math.hypot(nx * 0.98, ny * 0.98) - spur;
  if (r <= 0.62) return 1;
  if (r >= 0.98) return 0;
  const t = (r - 0.62) / 0.36;
  const s = 1 - t * t * (3 - 2 * t);
  return s * (0.22 + 0.78 * s);
}

function terrainFbm(x, y) {
  const n1 = Math.sin(x * 4.7 + y * 3.1 + 0.6) * Math.cos(y * 4.3 - x * 2.5 + 1.1);
  const n2 = Math.sin(x * 9.3 - y * 7.8 + 2.2) * Math.cos(x * 6.4 + y * 8.9 - 0.5);
  const n3 = Math.sin(x * 18.1 + y * 15.7 - 1.4) * Math.cos(y * 16.9 - x * 12.3 + 0.8);
  const n4 = Math.sin(x * 33.0 - y * 29.5 + 0.3);
  return n1 * 0.52 + n2 * 0.28 + n3 * 0.14 + n4 * 0.06;
}

function terrainRidgedMf(x, y) {
  // Band-limited multi-octave domain-warped ridged noise for crisp alpine aretes without aliasing
  const wx = x + 0.10 * Math.sin(y * 4.4 + 0.7);
  const wy = y + 0.10 * Math.cos(x * 4.0 - 0.5);
  const r1 = 1 - Math.abs(Math.sin(wx * 5.2 + Math.cos(wy * 4.6) * 1.1) * Math.cos(wy * 4.9 - Math.sin(wx * 4.1) * 1.05));
  const r2 = 1 - Math.abs(Math.sin(wx * 10.8 - wy * 9.4 + 1.4) * Math.cos(wx * 8.6 + wy * 10.2 - 0.6));
  const r3 = 1 - Math.abs(Math.sin(wx * 19.5 + wy * 17.2 - 0.9) * Math.cos(wy * 18.4 - wx * 15.6 + 0.5));
  const s1 = r1 * r1 * r1;
  const s2 = r2 * r2 * (0.45 + 0.55 * s1);
  const s3 = r3 * r3;
  return (s1 * 0.54 + s2 * 0.32 + s3 * 0.14) * 2 - 1;
}

// Continuous full-bleed elevation model (no oval cutout) with wide, readable foothills (150m-500m)
// and distinct upper ridge cores for the 6 Parnassus peaks.
const _PEAK_VALS = new Float32Array(8);
const _PEAK_COS = PARNASSUS_PEAKS.map(p => Math.cos(p.rot));
const _PEAK_SIN = PARNASSUS_PEAKS.map(p => Math.sin(p.rot));

function evalContinuousPlanElevation(nx, ny) {
  const wx = nx + 0.040 * Math.sin(ny * 4.6 + 0.4) + 0.016 * Math.cos(nx * 7.2 - ny * 5.1);
  const wy = ny + 0.040 * Math.cos(nx * 4.2 - 0.7) + 0.016 * Math.sin(ny * 6.8 + nx * 4.5);

  // Broad, gently sloping foothill piedmont descending smoothly from ~540m down to ~95m at sheet edges
  const r2 = wx * wx * 0.68 + wy * wy * 0.84;
  const piedmont = 540 * Math.exp(-Math.pow(r2, 0.82) * 1.18) + 42;

  // 6 distinct peak massifs with clear radiating ridge spurs
  const k = 225;
  const nPeaks = PARNASSUS_PEAKS.length;
  let sumExp = 0, maxVal = 0;
  for (let i = 0; i < nPeaks; i++) {
    const p = PARNASSUS_PEAKS[i];
    const dx = wx - p.nx, dy = wy - p.ny;
    const c = _PEAK_COS[i], s = _PEAK_SIN[i];
    const rx = dx * c - dy * s, ry = dx * s + dy * c;
    const sx = p.sx * 1.12, sy = p.sy * 1.12;
    const d2 = (rx * rx) / (2 * sx * sx) + (ry * ry) / (2 * sy * sy);
    const ang = Math.atan2(dy, dx);
    const dAng = Math.atan2(Math.sin(ang - p.ridgeAng), Math.cos(ang - p.ridgeAng));
    const spurBoost = 1 + 0.24 * Math.exp(-(dAng * dAng) / 0.36) * Math.exp(-d2 * 0.48);
    const v = Math.max(0, (p.maxAlt - piedmont * 0.72)) * Math.exp(-Math.pow(d2, 0.86) * 1.08) * spurBoost;
    _PEAK_VALS[i] = v;
    if (v > maxVal) maxVal = v;
  }
  for (let i = 0; i < nPeaks; i++) sumExp += Math.exp((_PEAK_VALS[i] - maxVal) / k);
  const smoothPeak = maxVal + k * Math.log(sumExp / nPeaks + 0.78);

  // Subtle surrounding foothill valleys near sheet borders
  const outerUndulation = (terrainFbm(nx * 0.88, ny * 0.88) * 38) * Math.min(1, r2 * 0.85);
  const rawH = Math.max(55, piedmont * 0.72 + smoothPeak + outerUndulation);

  // Organic topographic micro-relief (stronger on mid/upper slopes, gentle in valleys)
  const slopeMask = Math.min(1, Math.max(0.16, rawH / 420)) * (1 - 0.30 * Math.pow(Math.min(1, rawH / 2457), 3));
  const fbm = terrainFbm(nx * 1.05, ny * 1.05);
  const ridged = terrainRidgedMf(nx * 0.92, ny * 0.92);
  const noise = (fbm * 0.048 + ridged * 0.076) * rawH * slopeMask;

  return Math.max(55, Math.min(2457, rawH + noise));
}

function evalSyntheticElevation(nx, ny) {
  const mask = smoothEdgeMask(nx, ny);
  if (mask <= 0) return 0;
  return Math.max(0, Math.min(2457, evalContinuousPlanElevation(nx, ny) * mask));
}

function cubicCatmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

function sampleActiveDemBicubic(nx, ny) {
  const u = Math.max(0, Math.min(DEM_N, ((nx + 1) * 0.5) * DEM_N));
  const v = Math.max(0, Math.min(DEM_N, ((ny + 1) * 0.5) * DEM_N));
  const x1 = Math.floor(u), y1 = Math.floor(v);
  const tx = u - x1, ty = v - y1, stride = DEM_N + 1;
  const clampIdx = k => (k < 0 ? 0 : (k > DEM_N ? DEM_N : k));
  const ix0 = clampIdx(x1 - 1), ix1 = clampIdx(x1), ix2 = clampIdx(x1 + 1), ix3 = clampIdx(x1 + 2);
  const iy0 = clampIdx(y1 - 1), iy1 = clampIdx(y1), iy2 = clampIdx(y1 + 1), iy3 = clampIdx(y1 + 2);
  const row = iy => {
    const off = iy * stride;
    return cubicCatmullRom(
      ACTIVE_DEM_GRID[off + ix0],
      ACTIVE_DEM_GRID[off + ix1],
      ACTIVE_DEM_GRID[off + ix2],
      ACTIVE_DEM_GRID[off + ix3],
      tx
    );
  };
  const val = cubicCatmullRom(row(iy0), row(iy1), row(iy2), row(iy3), ty);
  return Math.max(0, Math.min(2457, val));
}

function getElevation(nx, ny) {
  if (ACTIVE_DEM_GRID) return sampleActiveDemBicubic(nx, ny);
  return evalSyntheticElevation(nx, ny);
}

// Full-bleed 2D topographic elevation: blends satellite DEM core seamlessly into continuous
// wide foothills so there is never an artificial oval cutout or compressed foothill cliff.
function getPlanElevation(nx, ny) {
  const synth = evalContinuousPlanElevation(nx, ny);
  if (!ACTIVE_DEM_GRID) return synth;
  const r = Math.hypot(nx * 0.98, ny * 0.98);
  if (r >= 0.72) return synth;
  const sat = sampleActiveDemBicubic(nx, ny);
  // Apply gentle foothill expansion curve to satellite DEM so 150-500m stays spacious
  const satExpanded = sat > 0 ? Math.pow(sat / 2457, 1.18) * 2457 : 0;
  if (r <= 0.48) return Math.max(60, satExpanded * 0.72 + synth * 0.28);
  const t = (r - 0.48) / 0.24;
  const w = 1 - t * t * (3 - 2 * t);
  return Math.max(40, (satExpanded * 0.72 + synth * 0.28) * w + synth * (1 - w));
}

const HEIGHT_GRID = new Float32Array((GRID_W + 1) * (GRID_H + 1));
const PLAN_HEIGHT_GRID = new Float32Array((PLAN_GRID_W + 1) * (PLAN_GRID_H + 1));
const PROFILE_MAX = new Float32Array(GRID_W + 1);
const PROFILE_FRONT = new Float32Array(GRID_W + 1);
const BIRD_MESH_N = 48;
const BIRD_MESH_Z = new Float32Array((BIRD_MESH_N + 1) * (BIRD_MESH_N + 1));
// 160x160 = 25,921 vertices (crisp Alpine ridges with 2x faster startup & 60fps WebGL rendering)
const BIRD_DEM_N = 160;
const BIRD_DEM_Z = new Float32Array((BIRD_DEM_N + 1) * (BIRD_DEM_N + 1));
let BIRD_DEM_VERSION = 0;
let PLAN_VERSION = 0;
let CONTOUR_LEVELS = [];
let HYPSO_BANDS = [];
let PLAN_CONTOURS = [];
let PLAN_STREAMS = [];
const CONTOUR_3D_MAP = new Map();
const getGridH = (gx, gy) => HEIGHT_GRID[gy * (GRID_W + 1) + gx];
const getPlanGridH = (gx, gy) => PLAN_HEIGHT_GRID[gy * (PLAN_GRID_W + 1) + gx];

function samplePlanElevation(x, y) {
  const u = Math.max(0, Math.min(PLAN_GRID_W, (x / MAP_W) * PLAN_GRID_W));
  const v = Math.max(0, Math.min(PLAN_GRID_H, (y / MAP_H) * PLAN_GRID_H));
  const x0 = Math.floor(u), y0 = Math.floor(v);
  const x1 = Math.min(PLAN_GRID_W, x0 + 1), y1 = Math.min(PLAN_GRID_H, y0 + 1);
  const tx = u - x0, ty = v - y0, stride = PLAN_GRID_W + 1;
  const h0 = PLAN_HEIGHT_GRID[y0 * stride + x0] + (PLAN_HEIGHT_GRID[y0 * stride + x1] - PLAN_HEIGHT_GRID[y0 * stride + x0]) * tx;
  const h1 = PLAN_HEIGHT_GRID[y1 * stride + x0] + (PLAN_HEIGHT_GRID[y1 * stride + x1] - PLAN_HEIGHT_GRID[y1 * stride + x0]) * tx;
  return h0 + (h1 - h0) * ty;
}

function sampleBirdElevation(nx, ny) {
  const u = Math.max(0, Math.min(BIRD_DEM_N, ((nx + 1) * 0.5) * BIRD_DEM_N));
  const v = Math.max(0, Math.min(BIRD_DEM_N, ((ny + 1) * 0.5) * BIRD_DEM_N));
  const x0 = Math.floor(u), y0 = Math.floor(v);
  const x1 = Math.min(BIRD_DEM_N, x0 + 1), y1 = Math.min(BIRD_DEM_N, y0 + 1);
  const tx = u - x0, ty = v - y0, stride = BIRD_DEM_N + 1;
  const h0 = BIRD_DEM_Z[y0 * stride + x0] + (BIRD_DEM_Z[y0 * stride + x1] - BIRD_DEM_Z[y0 * stride + x0]) * tx;
  const h1 = BIRD_DEM_Z[y1 * stride + x0] + (BIRD_DEM_Z[y1 * stride + x1] - BIRD_DEM_Z[y1 * stride + x0]) * tx;
  return h0 + (h1 - h0) * ty;
}

function extractPlanContourSegments(level) {
  const segs = [];
  const sx = MAP_W / PLAN_GRID_W;
  const sy = MAP_H / PLAN_GRID_H;
  for (let gy = 0; gy < PLAN_GRID_H; gy++) {
    for (let gx = 0; gx < PLAN_GRID_W; gx++) {
      const h0 = getPlanGridH(gx, gy);
      const h1 = getPlanGridH(gx + 1, gy);
      const h2 = getPlanGridH(gx + 1, gy + 1);
      const h3 = getPlanGridH(gx, gy + 1);
      const code = (h0 >= level ? 8 : 0) | (h1 >= level ? 4 : 0) | (h2 >= level ? 2 : 0) | (h3 >= level ? 1 : 0);
      if (!code || code === 15) continue;
      const ip = (a, b) => Math.abs(b - a) < 1e-6 ? 0.5 : Math.max(0.02, Math.min(0.98, (level - a) / (b - a)));
      const T = [(gx + ip(h0, h1)) * sx, gy * sy];
      const R = [(gx + 1) * sx, (gy + ip(h1, h2)) * sy];
      const B = [(gx + ip(h3, h2)) * sx, (gy + 1) * sy];
      const L = [gx * sx, (gy + ip(h0, h3)) * sy];
      if (code === 1 || code === 14) segs.push(L[0], L[1], B[0], B[1]);
      else if (code === 2 || code === 13) segs.push(B[0], B[1], R[0], R[1]);
      else if (code === 3 || code === 12) segs.push(L[0], L[1], R[0], R[1]);
      else if (code === 4 || code === 11) segs.push(T[0], T[1], R[0], R[1]);
      else if (code === 5) { segs.push(L[0], L[1], T[0], T[1], B[0], B[1], R[0], R[1]); }
      else if (code === 6 || code === 9) segs.push(T[0], T[1], B[0], B[1]);
      else if (code === 7 || code === 8) segs.push(L[0], L[1], T[0], T[1]);
      else if (code === 10) { segs.push(L[0], L[1], B[0], B[1], T[0], T[1], R[0], R[1]); }
    }
  }
  return new Float32Array(segs);
}

// D8 Hydrological Valley & Stream Extraction for realistic topographic map character
function extractPlanStreams() {
  const W = PLAN_GRID_W + 1, H = PLAN_GRID_H + 1, N = W * H;
  const down = new Int32Array(N).fill(-1);
  const accum = new Float32Array(N).fill(1);
  const order = new Int32Array(N);
  const dx8 = [-1, 0, 1, -1, 1, -1, 0, 1];
  const dy8 = [-1, -1, -1, 0, 0, 1, 1, 1];
  const dLen = [1.414, 1, 1.414, 1, 1, 1.414, 1, 1.414];

  for (let i = 0; i < N; i++) order[i] = i;
  order.sort((a, b) => PLAN_HEIGHT_GRID[b] - PLAN_HEIGHT_GRID[a]);

  for (let k = 0; k < N; k++) {
    const idx = order[k];
    const gx = idx % W, gy = (idx - gx) / W;
    const h0 = PLAN_HEIGHT_GRID[idx];
    let bestDrop = 0, bestIdx = -1;
    for (let d = 0; d < 8; d++) {
      const nx = gx + dx8[d], ny = gy + dy8[d];
      if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
      const nIdx = ny * W + nx;
      const drop = (h0 - PLAN_HEIGHT_GRID[nIdx]) / dLen[d];
      if (drop > bestDrop) { bestDrop = drop; bestIdx = nIdx; }
    }
    down[idx] = bestIdx;
    if (bestIdx >= 0) accum[bestIdx] += accum[idx];
  }

  const THRESH = 56;
  const visited = new Uint8Array(N);
  const streams = [];
  const sx = MAP_W / PLAN_GRID_W, sy = MAP_H / PLAN_GRID_H;

  // Trace from highest-elevation stream heads downward so streams merge cleanly into main valleys
  for (let k = 0; k < N; k++) {
    const start = order[k];
    if (accum[start] < THRESH || visited[start]) continue;
    const hStart = PLAN_HEIGHT_GRID[start];
    if (hStart > 1450) continue; // streams originate below alpine summits
    const pts = [];
    let cur = start, maxAcc = accum[start];
    for (let step = 0; step < 120 && cur >= 0; step++) {
      const gx = cur % W, gy = (cur - gx) / W;
      pts.push([gx * sx, gy * sy]);
      if (accum[cur] > maxAcc) maxAcc = accum[cur];
      if (visited[cur]) break;
      visited[cur] = 1;
      cur = down[cur];
    }
    if (pts.length >= 6) {
      // Smooth stream polyline lightly
      const sm = [pts[0]];
      for (let i = 1; i < pts.length - 1; i++) {
        sm.push([
          pts[i - 1][0] * 0.25 + pts[i][0] * 0.5 + pts[i + 1][0] * 0.25,
          pts[i - 1][1] * 0.25 + pts[i][1] * 0.5 + pts[i + 1][1] * 0.25
        ]);
      }
      sm.push(pts[pts.length - 1]);
      streams.push({ pts: sm, order: maxAcc >= 130 ? 2 : 1 });
    }
  }
  return streams;
}

function extractContourData(level, traceLoops = false) {
  const segs3d = [];
  const svgParts = [];
  const loopSegs = traceLoops ? [] : null;
  for (let gy = 0; gy < GRID_H; gy++) {
    for (let gx = 0; gx < GRID_W; gx++) {
      const h0 = getGridH(gx, gy), h1 = getGridH(gx + 1, gy), h2 = getGridH(gx + 1, gy + 1), h3 = getGridH(gx, gy + 1);
      const code = (h0 >= level ? 8 : 0) | (h1 >= level ? 4 : 0) | (h2 >= level ? 2 : 0) | (h3 >= level ? 1 : 0);
      if (!code || code === 15) continue;
      const ip = (a, b) => Math.abs(b - a) < 1e-6 ? 0.5 : Math.max(0.02, Math.min(0.98, (level - a) / (b - a)));
      const toN = (x, y) => [(x / GRID_W) * 2 - 1, (y / GRID_H) * 2 - 1];
      const T = toN(gx + ip(h0, h1), gy);
      const R = toN(gx + 1, gy + ip(h1, h2));
      const B = toN(gx + ip(h3, h2), gy + 1);
      const L = toN(gx, gy + ip(h0, h3));
      const pairs = [];
      if (code === 1 || code === 14) pairs.push([L, B]);
      else if (code === 2 || code === 13) pairs.push([B, R]);
      else if (code === 3 || code === 12) pairs.push([L, R]);
      else if (code === 4 || code === 11) pairs.push([T, R]);
      else if (code === 5) pairs.push([L, T], [B, R]);
      else if (code === 6 || code === 9) pairs.push([T, B]);
      else if (code === 7 || code === 8) pairs.push([L, T]);
      else if (code === 10) pairs.push([L, B], [T, R]);
      for (let k = 0; k < pairs.length; k++) {
        const [a, b] = pairs[k];
        segs3d.push(a[0], a[1], b[0], b[1]);
        const ma = normToMap(a[0], a[1]), mb = normToMap(b[0], b[1]);
        svgParts.push(`M${ma.x.toFixed(1)},${ma.y.toFixed(1)}L${mb.x.toFixed(1)},${mb.y.toFixed(1)}`);
        if (loopSegs) loopSegs.push([ma.x, ma.y, mb.x, mb.y]);
      }
    }
  }
  let closedPath = "";
  if (loopSegs && loopSegs.length) {
    const keyOf = (x, y) => `${Math.round(x * 10)},${Math.round(y * 10)}`;
    const adj = new Map();
    const addEdge = (k, idx) => { let a = adj.get(k); if (!a) { a = []; adj.set(k, a); } a.push(idx); };
    for (let i = 0; i < loopSegs.length; i++) {
      const s = loopSegs[i];
      addEdge(keyOf(s[0], s[1]), i);
      addEdge(keyOf(s[2], s[3]), i);
    }
    const used = new Uint8Array(loopSegs.length);
    const loops = [];
    for (let i = 0; i < loopSegs.length; i++) {
      if (used[i]) continue;
      used[i] = 1;
      const s0 = loopSegs[i];
      const pts = [[s0[0], s0[1]], [s0[2], s0[3]]];
      const startKey = keyOf(s0[0], s0[1]);
      let curX = s0[2], curY = s0[3];
      for (let guard = 0; guard < 1200; guard++) {
        const ck = keyOf(curX, curY);
        if (ck === startKey && pts.length > 2) break;
        const list = adj.get(ck);
        if (!list) break;
        let nextIdx = -1;
        for (let m = 0; m < list.length; m++) { if (!used[list[m]]) { nextIdx = list[m]; break; } }
        if (nextIdx < 0) break;
        used[nextIdx] = 1;
        const ns = loopSegs[nextIdx];
        if (keyOf(ns[0], ns[1]) === ck) { curX = ns[2]; curY = ns[3]; }
        else { curX = ns[0]; curY = ns[1]; }
        pts.push([curX, curY]);
      }
      if (pts.length >= 6) {
        loops.push("M" + pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("L") + "Z");
      }
    }
    closedPath = loops.join("");
  }
  return { d: svgParts.join(""), closedPath, segs: new Float32Array(segs3d) };
}

function alignPeaksToActiveDem() {
  if (!ACTIVE_DEM_GRID) return;
  const stride = DEM_N + 1;
  let gxMax = 0, gyMax = 0, hMax = -1;
  for (let j = 6; j < DEM_N - 6; j++) {
    for (let i = 6; i < DEM_N - 6; i++) {
      const h = ACTIVE_DEM_GRID[j * stride + i];
      if (h > hMax) { hMax = h; gxMax = i; gyMax = j; }
    }
  }
  const liak = PARNASSUS_PEAKS[0];
  liak.nx = (gxMax / DEM_N) * 2 - 1;
  liak.ny = (gyMax / DEM_N) * 2 - 1;
  liak.maxAlt = Math.round(hMax);

  for (let pIdx = 1; pIdx < PARNASSUS_PEAKS.length; pIdx++) {
    const p = PARNASSUS_PEAKS[pIdx];
    const [xMin, xMax, yMin, yMax] = p.sec;
    let bestNx = p.nx, bestNy = p.ny, bestH = -1;
    for (let j = 4; j < DEM_N - 4; j++) {
      const ny = (j / DEM_N) * 2 - 1;
      if (ny < yMin || ny > yMax) continue;
      for (let i = 4; i < DEM_N - 4; i++) {
        const nx = (i / DEM_N) * 2 - 1;
        if (nx < xMin || nx > xMax) continue;
        let tooClose = false;
        for (let k = 0; k < pIdx; k++) {
          if (Math.hypot(nx - PARNASSUS_PEAKS[k].nx, ny - PARNASSUS_PEAKS[k].ny) < 0.24) { tooClose = true; break; }
        }
        if (tooClose) continue;
        const h = ACTIVE_DEM_GRID[j * stride + i];
        if (h > bestH) { bestH = h; bestNx = nx; bestNy = ny; }
      }
    }
    if (bestH > 400) {
      p.nx = bestNx;
      p.ny = bestNy;
      p.maxAlt = Math.round(bestH);
    }
  }
}

function rebuildTerrainCaches() {
  // 1. Full-bleed high-resolution 2D plan heightmap (aligned directly with MAP_W x MAP_H)
  for (let gy = 0; gy <= PLAN_GRID_H; gy++) {
    const y = (gy / PLAN_GRID_H) * MAP_H;
    for (let gx = 0; gx <= PLAN_GRID_W; gx++) {
      const x = (gx / PLAN_GRID_W) * MAP_W;
      const n = mapToNorm(x, y);
      PLAN_HEIGHT_GRID[gy * (PLAN_GRID_W + 1) + gx] = getPlanElevation(n.nx, n.ny);
    }
  }
  PLAN_CONTOURS = [];
  for (let alt = 100; alt <= 2400; alt += 50) {
    const segs = extractPlanContourSegments(alt);
    if (segs.length) {
      PLAN_CONTOURS.push({
        alt,
        isMajor: alt % 500 === 0,
        isIndex: alt % 250 === 0,
        segs
      });
    }
  }
  PLAN_STREAMS = extractPlanStreams();
  PLAN_VERSION++;
  _TRAIL_CACHE.key = "";

  // 2. Legacy 88x60 grid + profiles + 3D contour segments
  for (let gy = 0; gy <= GRID_H; gy++) {
    const ny = (gy / GRID_H) * 2 - 1;
    for (let gx = 0; gx <= GRID_W; gx++) {
      const nx = (gx / GRID_W) * 2 - 1;
      HEIGHT_GRID[gy * (GRID_W + 1) + gx] = getElevation(nx, ny);
    }
  }
  for (let gx = 0; gx <= GRID_W; gx++) {
    let mx = 0, mf = 0;
    for (let gy = 0; gy <= GRID_H; gy++) {
      const h = getGridH(gx, gy);
      if (h > mx) mx = h;
      if (gy >= Math.floor(GRID_H * 0.52) && h > mf) mf = h;
    }
    PROFILE_MAX[gx] = mx;
    PROFILE_FRONT[gx] = mf;
  }
  CONTOUR_LEVELS = [];
  HYPSO_BANDS = [];
  CONTOUR_3D_MAP.clear();
  const hypsoSet = new Set([200, 500, 800, 1100, 1400, 1700, 2000, 2250]);
  for (let alt = 150; alt <= 2400; alt += 50) {
    const wantLoop = hypsoSet.has(alt);
    const cd = extractContourData(alt, wantLoop);
    CONTOUR_LEVELS.push({ alt, isIndex: alt % 500 === 0, d: cd.d });
    CONTOUR_3D_MAP.set(alt, cd.segs);
    if (wantLoop && cd.closedPath) HYPSO_BANDS.push({ alt, d: cd.closedPath });
  }
  for (let j = 0; j <= BIRD_MESH_N; j++) {
    const ny = (j / BIRD_MESH_N) * 2 - 1;
    for (let i = 0; i <= BIRD_MESH_N; i++) {
      const nx = (i / BIRD_MESH_N) * 2 - 1;
      BIRD_MESH_Z[j * (BIRD_MESH_N + 1) + i] = getElevation(nx, ny) * smoothBirdSkirtMask(nx, ny);
    }
  }
  // High-resolution 160x160 Alpine massif heightmap aligned with 2D elevation & book coordinates
  const stride = BIRD_DEM_N + 1;
  const rawDem = new Float32Array(stride * stride);
  let maxRaw = 1;
  for (let j = 0; j <= BIRD_DEM_N; j++) {
    const ny = (j / BIRD_DEM_N) * 2 - 1;
    for (let i = 0; i <= BIRD_DEM_N; i++) {
      const nx = (i / BIRD_DEM_N) * 2 - 1;
      let h = getElevation(nx, ny);
      const skirt = smoothBirdSkirtMask(nx, ny);
      if (h > 6 && skirt > 0.002) {
        const norm = Math.max(0, Math.min(1, h / 2457));
        const alpineProfile = Math.pow(norm, 1.07) * 2457;
        const elevFactor = Math.pow(norm, 0.75);
        const ridge = terrainRidgedMf(nx * 1.45, ny * 1.45);
        const sculpt = ridge * 105 * elevFactor * (0.4 + 0.6 * skirt);
        const foothill = (1 - skirt) * skirt * 150 * (0.5 + 0.5 * ridge);
        h = Math.max(0, (alpineProfile + sculpt) * skirt + foothill);
        if (h > maxRaw) maxRaw = h;
      } else {
        h = 0;
      }
      rawDem[j * stride + i] = h;
    }
  }
  const normScale = maxRaw > 200 ? (2457 / maxRaw) : 1;
  for (let j = 0; j <= BIRD_DEM_N; j++) {
    const jm = Math.max(0, j - 1), jp = Math.min(BIRD_DEM_N, j + 1);
    for (let i = 0; i <= BIRD_DEM_N; i++) {
      const im = Math.max(0, i - 1), ip = Math.min(BIRD_DEM_N, i + 1);
      const c = rawDem[j * stride + i];
      if (c <= 0.1) { BIRD_DEM_Z[j * stride + i] = 0; continue; }
      const cross = rawDem[j * stride + im] + rawDem[j * stride + ip] + rawDem[jm * stride + i] + rawDem[jp * stride + i];
      const diag = rawDem[jm * stride + im] + rawDem[jm * stride + ip] + rawDem[jp * stride + im] + rawDem[jp * stride + ip];
      BIRD_DEM_Z[j * stride + i] = Math.min(2457, ((c * 12 + cross * 2 + diag) / 24) * normScale);
    }
  }
  BIRD_DEM_VERSION++;
}

function encodeDemCache(grid) {
  const u16 = new Uint16Array(grid.length);
  for (let i = 0; i < grid.length; i++) u16[i] = Math.max(0, Math.min(3000, Math.round(grid[i])));
  const bytes = new Uint8Array(u16.buffer);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 4096) bin += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return JSON.stringify({ n: DEM_N, b64: btoa(bin) });
}
function decodeDemCache(raw) {
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw);
    if (!obj || obj.n !== DEM_N || !obj.b64) return null;
    const bin = atob(obj.b64);
    const expectedLen = (DEM_N + 1) * (DEM_N + 1) * 2;
    if (bin.length !== expectedLen) return null;
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const u16 = new Uint16Array(bytes.buffer);
    const out = new Float32Array(u16.length);
    for (let i = 0; i < u16.length; i++) out[i] = u16[i];
    return out;
  } catch { return null; }
}

function sanitizeDemGrid(grid, n, { minValid = -500, maxValid = 9000, spikeThresh = 240, smooth = true } = {}) {
  const stride = n + 1;
  const work = new Float32Array(grid.length);
  for (let i = 0; i < grid.length; i++) {
    const v = grid[i];
    work[i] = (Number.isFinite(v) && v >= minValid && v <= maxValid) ? v : NaN;
  }
  for (let pass = 0; pass < 2; pass++) {
    let anyNaN = false;
    const next = new Float32Array(work);
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const idx = j * stride + i;
        if (Number.isFinite(work[idx])) continue;
        let sum = 0, cnt = 0;
        for (let dj = -1; dj <= 1; dj++) {
          const jj = j + dj; if (jj < 0 || jj > n) continue;
          for (let di = -1; di <= 1; di++) {
            const ii = i + di; if (ii < 0 || ii > n) continue;
            const nv = work[jj * stride + ii];
            if (Number.isFinite(nv)) { sum += nv; cnt++; }
          }
        }
        if (cnt > 0) next[idx] = sum / cnt;
        else { next[idx] = 0; anyNaN = true; }
      }
    }
    work.set(next);
    if (!anyNaN) break;
  }
  const despiked = new Float32Array(work.length);
  const win = new Float32Array(9);
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const idx = j * stride + i;
      let k = 0;
      for (let dj = -1; dj <= 1; dj++) {
        const jj = Math.max(0, Math.min(n, j + dj));
        for (let di = -1; di <= 1; di++) {
          const ii = Math.max(0, Math.min(n, i + di));
          win[k++] = work[jj * stride + ii];
        }
      }
      for (let a = 1; a < 9; a++) {
        const key = win[a]; let b = a - 1;
        while (b >= 0 && win[b] > key) { win[b + 1] = win[b]; b--; }
        win[b + 1] = key;
      }
      const med = win[4], cur = work[idx];
      despiked[idx] = Math.abs(cur - med) > spikeThresh ? med : cur;
    }
  }
  if (!smooth) return despiked;
  const out = new Float32Array(despiked.length);
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      let acc = 0, wSum = 0;
      for (let dj = -1; dj <= 1; dj++) {
        const jj = Math.max(0, Math.min(n, j + dj));
        for (let di = -1; di <= 1; di++) {
          const ii = Math.max(0, Math.min(n, i + di));
          const w = (di === 0 && dj === 0) ? 4 : (di === 0 || dj === 0 ? 2 : 1);
          acc += despiked[jj * stride + ii] * w; wSum += w;
        }
      }
      out[j * stride + i] = acc / wSum;
    }
  }
  return out;
}

function tryLoadCachedDem() {
  try {
    const cached = decodeDemCache(localStorage.getItem(DEM_CACHE_KEY));
    if (cached) {
      const clean = sanitizeDemGrid(cached, DEM_N, { minValid: 0, maxValid: 2600, spikeThresh: 200, smooth: false });
      const stride = DEM_N + 1;
      for (let j = 0; j <= DEM_N; j++) {
        const ny = (j / DEM_N) * 2 - 1;
        for (let i = 0; i <= DEM_N; i++) {
          const nx = (i / DEM_N) * 2 - 1;
          const m = smoothEdgeMask(nx, ny);
          clean[j * stride + i] = m <= 0 ? 0 : Math.max(0, Math.min(2457, clean[j * stride + i]));
        }
      }
      ACTIVE_DEM_GRID = clean;
      DEM_SOURCE = "SAT";
      alignPeaksToActiveDem();
      return true;
    }
  } catch {}
  return false;
}

async function loadParnassusDemAsync() {
  if (ACTIVE_DEM_GRID) return;
  try {
    const { lonMin, lonMax, latMin, latMax, z } = PARNASSUS_BOUNDS;
    const nTiles = 1 << z;
    const lon2x = lon => ((lon + 180) / 360) * nTiles;
    const lat2y = lat => {
      const r = (lat * Math.PI) / 180;
      return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) * 0.5) * nTiles;
    };
    const fx0 = lon2x(lonMin), fx1 = lon2x(lonMax);
    const fy0 = lat2y(latMax), fy1 = lat2y(latMin);
    const tx0 = Math.floor(fx0), tx1 = Math.floor(fx1);
    const ty0 = Math.floor(fy0), ty1 = Math.floor(fy1);
    const cols = tx1 - tx0 + 1, rows = ty1 - ty0 + 1;

    const loadTile = (tx, ty) => new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      const timer = setTimeout(() => reject(new Error("timeout")), 8000);
      img.onload = () => { clearTimeout(timer); resolve({ tx, ty, img }); };
      img.onerror = () => { clearTimeout(timer); reject(new Error("tile err")); };
      img.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${tx}/${ty}.png`;
    });

    const jobs = [];
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) jobs.push(loadTile(tx, ty));
    const loaded = await Promise.all(jobs);

    const cv = document.createElement("canvas");
    cv.width = cols * 256;
    cv.height = rows * 256;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    for (const t of loaded) ctx.drawImage(t.img, (t.tx - tx0) * 256, (t.ty - ty0) * 256);
    const imgData = ctx.getImageData(0, 0, cv.width, cv.height).data;

    const rawGrid = new Float32Array((DEM_N + 1) * (DEM_N + 1));
    let hMin = 1e9, hMax = -1e9;
    const pxSpanX = (fx1 - fx0) * 256, pxSpanY = (fy1 - fy0) * 256;
    const pxOffX = (fx0 - tx0) * 256, pxOffY = (fy0 - ty0) * 256;

    for (let j = 0; j <= DEM_N; j++) {
      const py = Math.max(0, Math.min(cv.height - 1, Math.round(pxOffY + (j / DEM_N) * pxSpanY)));
      const ny = (j / DEM_N) * 2 - 1;
      for (let i = 0; i <= DEM_N; i++) {
        const px = Math.max(0, Math.min(cv.width - 1, Math.round(pxOffX + (i / DEM_N) * pxSpanX)));
        const idx = (py * cv.width + px) * 4;
        const h = (imgData[idx] * 256 + imgData[idx + 1] + imgData[idx + 2] / 256) - 32768;
        rawGrid[j * (DEM_N + 1) + i] = h;
        const nx = (i / DEM_N) * 2 - 1;
        if (Math.hypot(nx, ny) <= 0.85) {
          if (h < hMin) hMin = h;
          if (h > hMax) hMax = h;
        }
      }
    }
    const cleanRaw = sanitizeDemGrid(rawGrid, DEM_N, { minValid: -450, maxValid: 6000, spikeThresh: 220, smooth: true });
    hMin = 1e9; hMax = -1e9;
    const stride = DEM_N + 1;
    for (let j = 0; j <= DEM_N; j++) {
      const ny = (j / DEM_N) * 2 - 1;
      for (let i = 0; i <= DEM_N; i++) {
        const nx = (i / DEM_N) * 2 - 1;
        if (Math.hypot(nx, ny) <= 0.85) {
          const h = cleanRaw[j * stride + i];
          if (h < hMin) hMin = h;
          if (h > hMax) hMax = h;
        }
      }
    }
    if (!isFinite(hMax) || hMax - hMin < 300) return;

    const finalGrid = new Float32Array(cleanRaw.length);
    const range = Math.max(1, hMax - hMin);
    for (let j = 0; j <= DEM_N; j++) {
      const ny = (j / DEM_N) * 2 - 1;
      for (let i = 0; i <= DEM_N; i++) {
        const nx = (i / DEM_N) * 2 - 1;
        const mask = smoothEdgeMask(nx, ny);
        if (mask <= 0) { finalGrid[j * stride + i] = 0; continue; }
        const normH = Math.max(0, Math.min(2457, ((cleanRaw[j * stride + i] - hMin) / range) * 2457));
        finalGrid[j * stride + i] = normH * mask;
      }
    }

    ACTIVE_DEM_GRID = finalGrid;
    DEM_SOURCE = "SAT";
    try { localStorage.setItem(DEM_CACHE_KEY, encodeDemCache(finalGrid)); } catch {}
    alignPeaksToActiveDem();
    rebuildTerrainCaches();
    if (typeof STATE !== "undefined" && Array.isArray(STATE.works) && STATE.works.length) {
      for (const w of STATE.works) {
        const c = computeBookCoord(w);
        w.nx = c.nx; w.ny = c.ny; w.z = c.z; w.x = c.x; w.y = c.y;
      }
    }
    if (typeof STATE !== "undefined" && STATE.room === "porticus" && typeof renderPorticus === "function") renderPorticus();
    if (typeof STATE !== "undefined" && STATE.mapExpanded && typeof renderExpandedMap === "function") renderExpandedMap();
  } catch {
    // Offline or CORS fallback: stay cleanly on synthetic elevation model
  }
}

/* === 2. RIDGE-SECTOR BOOK COORDINATE PLACEMENT & TERRAIN-COST A* RATIONAL TRAILS === */
function hashStr32(str) {
  let h = 2166136261;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0);
}

// Places each work along its peak's canonical outward ridge sector (never random 360-degree scatter)
// using the full-bleed continuous plan terrain so foothills (150-500m) spread generously and legibly.
function computeBookCoord(book) {
  const peak = PARNASSUS_PEAKS.find(p => p.id === book?.domain) || PARNASSUS_PEAKS[0];
  const rawAlt = Number(book?.altitude) || 500;
  const peakTop = getPlanElevation(peak.nx, peak.ny);
  const targetZ = Math.max(135, Math.min(Math.max(180, peakTop - 12), rawAlt));
  const seed = hashStr32(book?.id || book?.title || "athenaeum");
  const u = ((seed % 10000) / 10000) * 2 - 1; // [-1, +1]
  // Slight altitude-dependent spread: foothills fan wider across the piedmont, summits stay tight on the arete
  const altFactor = 1 - Math.min(1, Math.max(0, (targetZ - 200) / 1800));
  const span = (peak.ridgeSpan || 0.54) * (0.72 + 0.62 * altFactor);
  const baseAng = (peak.ridgeAng || 0) + u * span;

  // Candidate angles fan gently around the canonical ridge axis first, never jumping to the far side of the massif
  const tryOffsets = [0, 0.24, -0.24, 0.50, -0.50, 0.78, -0.78, 1.12, -1.12];
  let bestNx = peak.nx, bestNy = peak.ny, bestErr = 1e9;

  for (let t = 0; t < tryOffsets.length; t++) {
    const ang = baseAng + tryOffsets[t];
    const dx = Math.cos(ang), dy = Math.sin(ang);
    let rMax = 1.12;
    if (Math.abs(dx) > 1e-4) rMax = Math.min(rMax, ((dx > 0 ? 0.96 : -0.96) - peak.nx) / dx);
    if (Math.abs(dy) > 1e-4) rMax = Math.min(rMax, ((dy > 0 ? 0.94 : -0.94) - peak.ny) / dy);
    rMax = Math.max(0.06, rMax);

    const steps = 40;
    let prevR = 0, prevH = peakTop;
    for (let s = 1; s <= steps; s++) {
      const r = (s / steps) * rMax;
      const nx = peak.nx + dx * r, ny = peak.ny + dy * r;
      const h = getPlanElevation(nx, ny);
      const err = Math.abs(h - targetZ);
      if (err < bestErr) { bestErr = err; bestNx = nx; bestNy = ny; }
      if (prevH >= targetZ && h <= targetZ) {
        let lo = prevR, hi = r;
        for (let b = 0; b < 10; b++) {
          const mid = (lo + hi) * 0.5;
          const hm = getPlanElevation(peak.nx + dx * mid, peak.ny + dy * mid);
          if (hm > targetZ) lo = mid; else hi = mid;
        }
        const rm = (lo + hi) * 0.5;
        const fx = peak.nx + dx * rm, fy = peak.ny + dy * rm;
        const fe = Math.abs(getPlanElevation(fx, fy) - targetZ);
        if (fe < bestErr) { bestErr = fe; bestNx = fx; bestNy = fy; }
        break;
      }
      prevR = r; prevH = h;
    }
    if (bestErr < 22) break;
  }

  bestNx = Math.max(-0.96, Math.min(0.96, bestNx));
  bestNy = Math.max(-0.94, Math.min(0.94, bestNy));
  const z = getPlanElevation(bestNx, bestNy);
  const mp = normToMap(bestNx, bestNy);
  return { nx: bestNx, ny: bestNy, z, x: Math.round(mp.x * 10) / 10, y: Math.round(mp.y * 10) / 10 };
}

function findContourCoord(domainId, targetAlt, salt) {
  return computeBookCoord({ id: `${domainId}-${targetAlt}-${salt}`, domain: domainId, altitude: targetAlt });
}

/* === 3. TERRAIN-COST A* RATIONAL TRAIL GENERATOR (RIDGES, SADDLES & SHARED TRUNKS) === */
const _TRAIL_CACHE = { key: "", data: null };

function smoothTrailPoints(pts, iterations = 2) {
  let cur = pts;
  for (let it = 0; it < iterations; it++) {
    if (cur.length < 3) break;
    const next = [cur[0]];
    for (let i = 0; i < cur.length - 1; i++) {
      const a = cur[i], b = cur[i + 1];
      if (i > 0) next.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
      if (i < cur.length - 2) next.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    next.push(cur[cur.length - 1]);
    cur = next;
  }
  return cur.map(p => ({ x: p.x, y: p.y, alt: samplePlanElevation(p.x, p.y) }));
}

function buildRationalTrails(works, questions, opts = {}) {
  const list = Array.isArray(works) ? works : [];
  const qList = Array.isArray(questions) ? questions : [];
  const focusRidge = opts.ridgeFocus || "";
  const fp = `${PLAN_VERSION}|${focusRidge}|` +
    list.map(w => `${w.id}:${Math.round(w.x || 0)},${Math.round(w.y || 0)}:${w.status || ""}:${w.domain || ""}:${(w.questionIds || []).join(".")}`).join(";");
  if (_TRAIL_CACHE.key === fp && _TRAIL_CACHE.data) return _TRAIL_CACHE.data;

  // Navigation grid (72 x 48) with precomputed elevations
  const NW = 72, NH = 48, NN = NW * NH;
  const cellW = MAP_W / (NW - 1), cellH = MAP_H / (NH - 1);
  const navH = new Float32Array(NN);
  for (let gy = 0; gy < NH; gy++) {
    const y = gy * cellH;
    for (let gx = 0; gx < NW; gx++) {
      navH[gy * NW + gx] = samplePlanElevation(gx * cellW, y);
    }
  }

  // Shared trunk usage grid: when a trail passes through a cell, future trails get a 58% discount,
  // naturally forming shared mountain trunk trails & real junctions instead of parallel spaghetti.
  const usage = new Uint8Array(NN);
  const branchSet = Array.from({ length: NN }, () => new Set());

  const gScore = new Float32Array(NN);
  const cameFrom = new Int32Array(NN);
  const closed = new Uint8Array(NN);
  const dxs = [-1, 0, 1, -1, 1, -1, 0, 1];
  const dys = [-1, -1, -1, 0, 0, 1, 1, 1];
  const dBase = [Math.hypot(cellW, cellH), cellH, Math.hypot(cellW, cellH), cellW, cellW, Math.hypot(cellW, cellH), cellH, Math.hypot(cellW, cellH)];

  // Lightweight binary min-heap for fast A* (<0.4ms per edge)
  const heapIdx = new Int32Array(NN + 4);
  const heapF = new Float32Array(NN + 4);

  const runAStar = (ax, ay, bx, by, branchId) => {
    const sx = Math.max(0, Math.min(NW - 1, Math.round(ax / cellW)));
    const sy = Math.max(0, Math.min(NH - 1, Math.round(ay / cellH)));
    const tx = Math.max(0, Math.min(NW - 1, Math.round(bx / cellW)));
    const ty = Math.max(0, Math.min(NH - 1, Math.round(by / cellH)));
    const sIdx = sy * NW + sx, tIdx = ty * NW + tx;
    if (sIdx === tIdx) {
      return [{ x: ax, y: ay, alt: samplePlanElevation(ax, ay) }, { x: bx, y: by, alt: samplePlanElevation(bx, by) }];
    }

    gScore.fill(1e12);
    cameFrom.fill(-1);
    closed.fill(0);
    gScore[sIdx] = 0;

    let hSize = 0;
    const push = (idx, f) => {
      let i = ++hSize;
      heapIdx[i] = idx; heapF[i] = f;
      while (i > 1) {
        const p = i >> 1;
        if (heapF[p] <= heapF[i]) break;
        const ti = heapIdx[p], tf = heapF[p];
        heapIdx[p] = heapIdx[i]; heapF[p] = heapF[i];
        heapIdx[i] = ti; heapF[i] = tf;
        i = p;
      }
    };
    const pop = () => {
      const top = heapIdx[1];
      const lastI = heapIdx[hSize], lastF = heapF[hSize];
      hSize--;
      if (hSize > 0) {
        let i = 1;
        while (true) {
          let l = i << 1, r = l + 1, sm = i;
          if (l <= hSize && heapF[l] < lastF) sm = l;
          if (r <= hSize && heapF[r] < (sm === i ? lastF : heapF[sm])) sm = r;
          if (sm === i) break;
          heapIdx[i] = heapIdx[sm]; heapF[i] = heapF[sm];
          i = sm;
        }
        heapIdx[i] = lastI; heapF[i] = lastF;
      }
      return top;
    };

    const hGoal = (gx, gy) => Math.hypot((tx - gx) * cellW, (ty - gy) * cellH) * 0.72;
    push(sIdx, hGoal(sx, sy));

    let found = false;
    while (hSize > 0) {
      const cur = pop();
      if (cur === tIdx) { found = true; break; }
      if (closed[cur]) continue;
      closed[cur] = 1;

      const cx = cur % NW, cy = (cur - cx) / NW;
      const hc = navH[cur];
      const gc = gScore[cur];

      for (let d = 0; d < 8; d++) {
        const nx = cx + dxs[d], ny = cy + dys[d];
        if (nx < 0 || nx >= NW || ny < 0 || ny >= NH) continue;
        const nIdx = ny * NW + nx;
        if (closed[nIdx]) continue;

        const hn = navH[nIdx];
        const dist = dBase[d];
        const dh = Math.abs(hn - hc);
        const slope = dh / (dist * 14); // normalized steepness
        // Quadratic steep-slope penalty encourages gentle switchbacks, ridges, and saddle crossings
        let stepCost = dist * (1 + 5.8 * slope * slope);
        // Gentle penalty for climbing far above both endpoints (prefers mountain cols/saddles)
        const maxEnd = Math.max(navH[sIdx], navH[tIdx]);
        if (hn > maxEnd + 120) stepCost *= 1 + Math.min(2.2, (hn - maxEnd - 120) / 360);
        // Shared trunk reuse bonus
        if (usage[nIdx] > 0) stepCost *= 0.44;

        const ng = gc + stepCost;
        if (ng < gScore[nIdx]) {
          gScore[nIdx] = ng;
          cameFrom[nIdx] = cur;
          push(nIdx, ng + hGoal(nx, ny));
        }
      }
    }

    if (!found) {
      return [{ x: ax, y: ay, alt: samplePlanElevation(ax, ay) }, { x: bx, y: by, alt: samplePlanElevation(bx, by) }];
    }
    const raw = [];
    let cur = tIdx;
    while (cur >= 0) {
      const gx = cur % NW, gy = (cur - gx) / NW;
      usage[cur] = Math.min(255, usage[cur] + 1);
      branchSet[cur].add(branchId);
      raw.push({ x: gx * cellW, y: gy * cellH });
      if (cur === sIdx) break;
      cur = cameFrom[cur];
    }
    raw.reverse();
    raw[0] = { x: ax, y: ay };
    raw[raw.length - 1] = { x: bx, y: by };
    return smoothTrailPoints(raw, 2);
  };

  // Build rational topology:
  // 1) Within each peak's ridge: ascending backbone from foothill (BC) -> mid-slope -> summit.
  // 2) For each question spanning multiple peaks: connect adjacent peak ridges via ONE nearest-pair saddle bridge.
  const edges = [];
  const edgeKeys = new Set();
  const addEdge = (a, b, meta) => {
    if (!a || !b || a.id === b.id) return;
    const k = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
    if (edgeKeys.has(k)) return;
    edgeKeys.add(k);
    const low = (Number(a.altitude) || 0) <= (Number(b.altitude) || 0) ? a : b;
    const high = low === a ? b : a;
    edges.push({ from: low, to: high, ...meta });
  };

  // 1) Per-peak ridge ascent trails (ordered by altitude)
  PARNASSUS_PEAKS.forEach(pk => {
    const domWorks = list
      .filter(w => w.domain === pk.id)
      .sort((a, b) => (Number(a.altitude) || 0) - (Number(b.altitude) || 0));
    if (domWorks.length < 2) return;
    // Connect ascending sequence along the ridge, preferring shared-question neighbors when close in altitude
    for (let i = 0; i < domWorks.length - 1; i++) {
      const cur = domWorks[i];
      // Pick closest higher node (by map distance + moderate altitude step) to avoid horizontal zig-zags
      let bestNext = domWorks[i + 1], bestScore = 1e9;
      const limit = Math.min(domWorks.length, i + 4);
      for (let j = i + 1; j < limit; j++) {
        const cand = domWorks[j];
        const dAlt = Math.max(0, (Number(cand.altitude) || 0) - (Number(cur.altitude) || 0));
        const dXY = Math.hypot((cand.x || 0) - (cur.x || 0), (cand.y || 0) - (cur.y || 0));
        const sameQ = (cur.questionIds || []).some(q => (cand.questionIds || []).includes(q));
        const sc = dXY + dAlt * 0.08 - (sameQ ? 18 : 0);
        if (sc < bestScore) { bestScore = sc; bestNext = cand; }
      }
      const qShared = (cur.questionIds || []).find(q => (bestNext.questionIds || []).includes(q)) || "";
      addEdge(cur, bestNext, { kind: "ridge", domain: pk.id, qId: qShared });
    }
  });

  // 2) Cross-peak question saddle bridges (minimum spanning tree over distinct peak groups -> zero spiderweb!)
  qList.forEach(q => {
    const qWorks = list.filter(w => Array.isArray(w.questionIds) && w.questionIds.includes(q.id));
    if (qWorks.length < 2) return;
    const byDom = new Map();
    qWorks.forEach(w => {
      const d = w.domain || "math";
      if (!byDom.has(d)) byDom.set(d, []);
      byDom.get(d).push(w);
    });
    const doms = Array.from(byDom.keys());
    if (doms.length < 2) return;

    // Prim's MST across peak groups using nearest physical book pair
    const connected = new Set([doms[0]]);
    while (connected.size < doms.length) {
      let bestA = null, bestB = null, bestD = 1e9, bestDom = "";
      for (const cd of connected) {
        const groupA = byDom.get(cd);
        for (const td of doms) {
          if (connected.has(td)) continue;
          const groupB = byDom.get(td);
          for (const a of groupA) {
            for (const b of groupB) {
              const d = Math.hypot((a.x || 0) - (b.x || 0), (a.y || 0) - (b.y || 0));
              if (d < bestD) { bestD = d; bestA = a; bestB = b; bestDom = td; }
            }
          }
        }
      }
      if (!bestA || !bestB) break;
      connected.add(bestDom);
      addEdge(bestA, bestB, { kind: "saddle", domain: bestA.domain, domainB: bestB.domain, qId: q.id });
    }
  });

  // Route every edge through terrain-cost A* (ridge edges first so saddles merge cleanly onto trunks)
  const segments = [];
  const nodeDegree = new Map();
  const bumpDeg = id => nodeDegree.set(id, (nodeDegree.get(id) || 0) + 1);

  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    const pts = runAStar(e.from.x, e.from.y, e.to.x, e.to.y, i);
    bumpDeg(e.from.id);
    bumpDeg(e.to.id);

    let gain = 0, loss = 0, maxSlope = 0, totalLen = 0;
    for (let k = 1; k < pts.length; k++) {
      const dx = pts[k].x - pts[k - 1].x, dy = pts[k].y - pts[k - 1].y;
      const segLen = Math.hypot(dx, dy);
      const da = pts[k].alt - pts[k - 1].alt;
      totalLen += segLen;
      if (da > 0) gain += da; else loss += -da;
      if (segLen > 1) {
        const sl = Math.abs(da) / (segLen * 14);
        if (sl > maxSlope) maxSlope = sl;
      }
    }
    const stFrom = e.from.status || "未踏";
    const stTo = e.to.status || "未踏";
    const doneFrom = stFrom === "踏破済" || stFrom === "殿堂";
    const doneTo = stTo === "踏破済" || stTo === "殿堂";
    const activeSeg = doneFrom || doneTo || stFrom === "登攀中" || stTo === "登攀中";
    const dAlt = Math.round((Number(e.to.altitude) || 0) - (Number(e.from.altitude) || 0));
    const isSteep = dAlt >= 520 || maxSlope >= 0.62;

    segments.push({
      id: `tr_${i}`,
      from: e.from,
      to: e.to,
      kind: e.kind,
      domain: e.domain,
      domainB: e.domainB || e.domain,
      qId: e.qId || "",
      pts,
      gain: Math.round(gain),
      loss: Math.round(loss),
      dAlt,
      len: totalLen,
      maxSlope,
      completed: doneFrom && doneTo,
      active: activeSeg,
      isSteep
    });
  }

  // Extract natural double-ring junctions (works with degree >= 3 or multi-peak hubs)
  const junctions = [];
  const jSeen = new Set();
  for (const w of list) {
    if ((nodeDegree.get(w.id) || 0) >= 3) {
      junctions.push({ x: w.x, y: w.y, workId: w.id, alt: Number(w.altitude) || 0, degree: nodeDegree.get(w.id) });
      jSeen.add(w.id);
    }
  }

  // Cartographic waypoints (BC trailheads at lowest foothill per peak, Refuges/Water near saddles/mid-slope)
  const symbols = [];
  PARNASSUS_PEAKS.forEach(pk => {
    const domWorks = list.filter(w => w.domain === pk.id).sort((a, b) => (Number(a.altitude) || 0) - (Number(b.altitude) || 0));
    if (!domWorks.length) return;
    const lowest = domWorks[0];
    if ((Number(lowest.altitude) || 0) <= 500) {
      symbols.push({ kind: "bc", x: lowest.x, y: lowest.y, domain: pk.id, workId: lowest.id, label: `${pk.short}登山口` });
    }
    const mid = domWorks.find(w => { const a = Number(w.altitude) || 0; return a >= 650 && a <= 1350; });
    if (mid && mid.id !== lowest.id) {
      symbols.push({ kind: "refuge", x: mid.x, y: mid.y, domain: pk.id, workId: mid.id, label: "水場・中継" });
    }
  });
  // Steep-ascent hazard triangles at steepest segment midpoints (capped cleanly at 4)
  segments
    .filter(s => s.isSteep && s.pts.length >= 3)
    .sort((a, b) => b.dAlt - a.dAlt)
    .slice(0, 4)
    .forEach(s => {
      const mid = s.pts[Math.floor(s.pts.length * 0.5)];
      symbols.push({ kind: "hazard", x: mid.x, y: mid.y, domain: s.domain, label: "急登" });
    });

  const result = { segments, junctions, symbols };
  _TRAIL_CACHE.key = fp;
  _TRAIL_CACHE.data = result;
  return result;
}

tryLoadCachedDem();
rebuildTerrainCaches();
