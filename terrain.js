/**
 * @file js/core/terrain.js
 * @role パルナッソス統一標高モデル H(x,y)・衛星DEM取得/キャッシュ・等高線抽出・3D高解像度DEM生成・書籍座標配置
 * @depends なし（最先に読込）。非同期更新時のみ STATE / renderPorticus / renderExpandedMap を参照
 * @provides GRID_W, GRID_H, MAP_W, MAP_H, PARNASSUS_PEAKS, normToMap, getElevation, sampleBirdElevation, HEIGHT_GRID, PROFILE_MAX, PROFILE_FRONT, BIRD_MESH_N, BIRD_MESH_Z, BIRD_DEM_N, BIRD_DEM_Z, BIRD_DEM_VERSION, CONTOUR_LEVELS, HYPSO_BANDS, computeBookCoord, findContourCoord, loadParnassusDemAsync
 * @do-not-break DEM_CACHE_KEY(athenaeum_parnassus_dem_v1)
 */
"use strict";

/* === 1. PARNASSUS UNIFIED ELEVATION MODEL H(x,y), REAL SATELLITE DEM & 3D CACHE === */
const GRID_W = 88, GRID_H = 60, MAP_W = 552, MAP_H = 360, MAP_PAD_X = 36, MAP_PAD_Y = 26;
const DEM_CACHE_KEY = "athenaeum_parnassus_dem_v1";
const DEM_N = 88;
const PARNASSUS_BOUNDS = { lonMin: 22.495, lonMax: 22.715, latMin: 38.455, latMax: 38.605, z: 10 };

const PARNASSUS_PEAKS = [
  { id:"math", name:"リアクラ主峰",     short:"リアクラ",         disc:"数理・物理", maxAlt:2457, nx: 0.02, ny:-0.16, sx:0.32, sy:0.23, rot:-0.32, sec:[-0.22, 0.28, -0.32, 0.16] },
  { id:"phil", name:"ゲロントヴラホス", short:"ゲロントヴラホス", disc:"哲学・倫理", maxAlt:2350, nx: 0.44, ny:-0.10, sx:0.28, sy:0.21, rot: 0.48, sec:[ 0.20, 0.68, -0.35, 0.22] },
  { id:"life", name:"カロギロス峰",     short:"カロギロス",       disc:"生命・認知", maxAlt:2200, nx: 0.22, ny:-0.48, sx:0.26, sy:0.19, rot:-0.58, sec:[-0.18, 0.45, -0.72,-0.28] },
  { id:"lang", name:"ツァルコス峰",     short:"ツァルコス",       disc:"言語・情報", maxAlt:2000, nx:-0.42, ny:-0.20, sx:0.27, sy:0.20, rot: 0.36, sec:[-0.68,-0.18, -0.55, 0.02] },
  { id:"hist", name:"デルフォイ南稜",   short:"デルフォイ",       disc:"歴史・文明", maxAlt:1850, nx:-0.08, ny: 0.34, sx:0.33, sy:0.22, rot:-0.22, sec:[-0.32, 0.35,  0.16, 0.66] },
  { id:"art",  name:"コリュキオン西稜", short:"コリュキオン",     disc:"建築・芸術", maxAlt:1650, nx:-0.50, ny: 0.22, sx:0.27, sy:0.20, rot: 0.62, sec:[-0.74,-0.24,  0.04, 0.56] }
];

const normToMap = (nx, ny) => ({
  x: MAP_PAD_X + ((nx + 1) * 0.5) * (MAP_W - MAP_PAD_X * 2),
  y: MAP_PAD_Y + ((ny + 1) * 0.5) * (MAP_H - MAP_PAD_Y * 2)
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

// Organic flaring foothill apron (eliminates circular cylinder cliff-wall drop-off)
function smoothBirdSkirtMask(nx, ny) {
  const ang = Math.atan2(ny, nx);
  const spur = 0.055 * Math.cos(ang * 3 + 0.5) + 0.038 * Math.sin(ang * 5 - 0.9) + 0.022 * Math.cos(ang * 7 + 1.4);
  const r = Math.hypot(nx * 0.98, ny * 0.98) - spur;
  if (r <= 0.36) return 1;
  if (r >= 0.98) return 0;
  const t = (r - 0.36) / 0.62;
  // Soft concave-flaring cosine-quintic tail so foothills spread gracefully
  const q = 1 - t * t * t * (t * (t * 6 - 15) + 10);
  return Math.pow(Math.max(0, q), 1.18);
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

function evalSyntheticElevation(nx, ny) {
  const mask = smoothEdgeMask(nx, ny);
  if (mask <= 0) return 0;
  const wx = nx + 0.036 * Math.sin(ny * 5.2 + 0.4);
  const wy = ny + 0.036 * Math.cos(nx * 4.8 - 0.7);
  const bx = wx * 0.92 + wy * 0.22, by = wy * 1.08 - wx * 0.16;
  const base = 320 * Math.exp(-(bx * bx * 1.28 + by * by * 1.48));
  const k = 270;
  let sumExp = 0, maxVal = 0;
  const vals = new Float32Array(PARNASSUS_PEAKS.length);
  for (let i = 0; i < PARNASSUS_PEAKS.length; i++) {
    const p = PARNASSUS_PEAKS[i];
    const dx = wx - p.nx, dy = wy - p.ny;
    const c = Math.cos(p.rot), s = Math.sin(p.rot);
    const rx = dx * c - dy * s, ry = dx * s + dy * c;
    const d2 = (rx * rx) / (2 * p.sx * p.sx) + (ry * ry) / (2 * p.sy * p.sy);
    const v = (p.maxAlt - base * 0.68) * Math.exp(-Math.pow(d2, 0.84));
    vals[i] = v;
    if (v > maxVal) maxVal = v;
  }
  for (let i = 0; i < vals.length; i++) sumExp += Math.exp((vals[i] - maxVal) / k);
  const smoothPeak = maxVal + k * Math.log(sumExp / PARNASSUS_PEAKS.length + 0.80);
  const rawH = Math.max(0, base * 0.68 + smoothPeak);
  const slopeMask = Math.min(1, rawH / 380) * (1 - 0.36 * Math.pow(Math.min(1, rawH / 2457), 3));
  const fbm = terrainFbm(nx, ny);
  const ridged = terrainRidgedMf(nx, ny);
  const noise = (fbm * 0.055 + ridged * 0.095) * rawH * slopeMask;
  return Math.max(0, Math.min(2457, (rawH + noise) * mask));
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

function getElevation(nx, ny) {
  if (ACTIVE_DEM_GRID) {
    // Bicubic Catmull-Rom interpolation eliminates 88x88 bilinear facet creases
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
  return evalSyntheticElevation(nx, ny);
}

const HEIGHT_GRID = new Float32Array((GRID_W + 1) * (GRID_H + 1));
const PROFILE_MAX = new Float32Array(GRID_W + 1);
const PROFILE_FRONT = new Float32Array(GRID_W + 1);
const BIRD_MESH_N = 48;
const BIRD_MESH_Z = new Float32Array((BIRD_MESH_N + 1) * (BIRD_MESH_N + 1));
// 224x224 = 225*225 = 50,625 vertices <= 65,535 (100% WebGL1/WebGL2 UNSIGNED_SHORT compatible)
const BIRD_DEM_N = 224;
const BIRD_DEM_Z = new Float32Array((BIRD_DEM_N + 1) * (BIRD_DEM_N + 1));
let BIRD_DEM_VERSION = 0;
let CONTOUR_LEVELS = [];
let HYPSO_BANDS = [];
const CONTOUR_3D_MAP = new Map();
const getGridH = (gx, gy) => HEIGHT_GRID[gy * (GRID_W + 1) + gx];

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
      if (pts.length >= 4) {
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
  // High-resolution 224x224 realistic Alpine massif heightmap (sharp pyramidal aretes + carved glacial cirques + flaring foothills)
  const stride = BIRD_DEM_N + 1;
  const rawDem = new Float32Array(stride * stride);
  let maxRaw = 1;
  for (let j = 0; j <= BIRD_DEM_N; j++) {
    const ny = (j / BIRD_DEM_N) * 2 - 1;
    for (let i = 0; i <= BIRD_DEM_N; i++) {
      const nx = (i / BIRD_DEM_N) * 2 - 1;
      let h = getElevation(nx, ny);
      const skirt = smoothBirdSkirtMask(nx, ny);
      if (h > 8 && skirt > 0.002) {
        const norm = Math.max(0, Math.min(1, h / 2457));
        // Concave alpine profile: deeper glacial valleys, dramatic soaring pyramid summits
        const alpineProfile = Math.pow(norm, 1.18) * 2457;
        const elevFactor = Math.pow(norm, 0.72);
        // Multi-scale domain-warped knife-edge aretes & couloir ridges
        const ridgePrimary = terrainRidgedMf(nx * 1.25, ny * 1.25);
        const ridgeFine = terrainRidgedMf(nx * 2.65 + 0.4, ny * 2.65 - 0.3);
        const sculpt = (ridgePrimary * 115 + ridgeFine * 42) * elevFactor * (0.35 + 0.65 * skirt);
        // Gentle foreground foothill ribs so perimeter merges naturally
        const foothill = (1 - skirt) * skirt * 220 * (0.5 + 0.5 * ridgePrimary);
        h = Math.max(0, (alpineProfile + sculpt) * skirt + foothill);
        if (h > maxRaw) maxRaw = h;
      } else {
        h = 0;
      }
      rawDem[j * stride + i] = h;
    }
  }
  const normScale = maxRaw > 200 ? (2457 / maxRaw) : 1;
  // Crisp ridge-preserving 3x3 polish (weighted heavily on center so knife-edge aretes stay sharp)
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
    if (Array.isArray(STATE.works) && STATE.works.length) {
      for (const w of STATE.works) {
        const c = computeBookCoord(w);
        w.nx = c.nx; w.ny = c.ny; w.z = c.z; w.x = c.x; w.y = c.y;
      }
    }
    if (STATE.room === "porticus") renderPorticus();
    if (STATE.mapExpanded) renderExpandedMap();
  } catch {
    // Offline or CORS fallback: stay cleanly on synthetic elevation model
  }
}

tryLoadCachedDem();
rebuildTerrainCaches();

function hashStr32(str) {
  let h = 2166136261;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0);
}

function computeBookCoord(book) {
  const peak = PARNASSUS_PEAKS.find(p => p.id === book?.domain) || PARNASSUS_PEAKS[0];
  const rawAlt = Number(book?.altitude) || 500;
  const peakTop = getElevation(peak.nx, peak.ny);
  const targetZ = Math.max(135, Math.min(Math.max(160, peakTop - 10), rawAlt));
  const seed = hashStr32(book?.id || book?.title || "athenaeum");
  const baseAng = ((seed % 3600) / 3600) * Math.PI * 2;

  let bestNx = peak.nx, bestNy = peak.ny, bestErr = 1e9;
  for (let tryIdx = 0; tryIdx < 8; tryIdx++) {
    const ang = baseAng + tryIdx * 0.7854;
    const dx = Math.cos(ang), dy = Math.sin(ang);
    let rMax = 0.88;
    if (Math.abs(dx) > 1e-4) rMax = Math.min(rMax, ((dx > 0 ? 0.90 : -0.90) - peak.nx) / dx);
    if (Math.abs(dy) > 1e-4) rMax = Math.min(rMax, ((dy > 0 ? 0.90 : -0.90) - peak.ny) / dy);
    rMax = Math.max(0.05, rMax);

    const steps = 32;
    let prevR = 0, prevH = peakTop;
    for (let s = 1; s <= steps; s++) {
      const r = (s / steps) * rMax;
      const nx = peak.nx + dx * r, ny = peak.ny + dy * r;
      const h = getElevation(nx, ny);
      const err = Math.abs(h - targetZ);
      if (err < bestErr) { bestErr = err; bestNx = nx; bestNy = ny; }
      if (prevH >= targetZ && h <= targetZ) {
        let lo = prevR, hi = r;
        for (let b = 0; b < 10; b++) {
          const mid = (lo + hi) * 0.5;
          const hm = getElevation(peak.nx + dx * mid, peak.ny + dy * mid);
          if (hm > targetZ) lo = mid; else hi = mid;
        }
        const rm = (lo + hi) * 0.5;
        const fx = peak.nx + dx * rm, fy = peak.ny + dy * rm;
        const fe = Math.abs(getElevation(fx, fy) - targetZ);
        if (fe < bestErr) { bestErr = fe; bestNx = fx; bestNy = fy; }
        break;
      }
      prevR = r; prevH = h;
    }
    if (bestErr < 25) break;
  }
  const z = getElevation(bestNx, bestNy);
  const mp = normToMap(bestNx, bestNy);
  return { nx: bestNx, ny: bestNy, z, x: Math.round(mp.x * 10) / 10, y: Math.round(mp.y * 10) / 10 };
}

function findContourCoord(domainId, targetAlt, salt) {
  return computeBookCoord({ id: `${domainId}-${targetAlt}-${salt}`, domain: domainId, altitude: targetAlt });
}