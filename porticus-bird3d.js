/**
 * @file js/ui/porticus-bird3d.js
 * @role 鳥瞰360° Canvas 3D地形レンダラー（テーマキャッシュ・オクルージョン判定）・拡大モーダル制御
 * @depends terrain.js, state-utils.js, porticus-map.js
 * @provides BIRD_CONTROLLERS, invalidateBirdThemeCache, getBirdThemePalette, renderBird3dMap, scheduleBirdDraw, drawBird3dCanvas, openMapExpand, closeMapExpand, renderExpandedMap
 * @do-not-break #birdSvgWrap, #mapExpandModal, #expCanvasWrap, #expLoupeSlot
 */
"use strict";

const BIRD_CONTROLLERS = new Map();
let BIRD_THEME_CACHE = null;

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
  const isLight = rgbLum(bgRgb) > 0.55;
  const isLone3d = STATE.style === "lone-trail";
  const hiBaseRgb = isLight ? mixRgb(bgRgb, accentRgb, 0.24) : mixRgb(folioRgb, goldRgb, 0.26);
  const loBaseRgb = isLight ? mixRgb(bgRgb, inkRgb, 0.05) : mixRgb(bgRgb, folioRgb, 0.65);
  const shadowRgb = isLight ? mixRgb(bgRgb, inkRgb, 0.22) : mixRgb(bgRgb, [0, 0, 0], 0.52);
  const sunlitRgb = isLight ? mixRgb(bgRgb, [255, 255, 255], 0.55) : mixRgb(hiBaseRgb, goldRgb, 0.34);
  const minorCol = isLone3d ? "rgba(17,19,18,0.40)" : (isLight ? rgbCss(mixRgb(inkRgb, bgRgb, 0.45), 0.32) : rgbCss(parseColorRgb(ruleStrong), 0.36));
  const majorCol = isLone3d ? "rgba(17,19,18,0.86)" : (isLight ? rgbCss(mixRgb(inkRgb, goldRgb, 0.45), 0.72) : rgbCss(goldRgb, 0.72));
  const activeRingCol = isLone3d ? "#f29100" : (isLight ? accentDeep : accent);
  BIRD_THEME_CACHE = {
    mapBg, folio, ruleStrong, gold, accent, accentDeep, seal, ink,
    bgRgb, folioRgb, inkRgb, goldRgb, accentRgb, isLight, isLone3d,
    hiBaseRgb, loBaseRgb, shadowRgb, sunlitRgb, minorCol, majorCol, activeRingCol
  };
  return BIRD_THEME_CACHE;
}

function renderBird3dMap(pool, activeWork, targetWrapId = "birdSvgWrap", canvasId = "bird3dCanvas") {
  const wrap = $(targetWrapId); if (!wrap) return;
  let ctrl = BIRD_CONTROLLERS.get(targetWrapId);
  if (!ctrl || !wrap.contains(ctrl.canvas)) {
    if (ctrl?.ro) { try { ctrl.ro.disconnect(); } catch {} }
    wrap.innerHTML = `<canvas id="${canvasId}" class="bird-canvas" style="touch-action:none;user-select:none;cursor:grab"></canvas>`;
    const canvas = $(canvasId);
    const r0 = canvas.getBoundingClientRect();
    ctrl = {
      canvas, raf: 0, pts: [], pool, activeWork,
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

    let dragging = false, moved = false, pid = null, sx0 = 0, sy0 = 0, y0 = 0, p0 = 0;
    canvas.addEventListener("pointerdown", e => {
      dragging = true; moved = false; pid = e.pointerId;
      sx0 = e.clientX; sy0 = e.clientY; y0 = STATE.birdYaw; p0 = STATE.birdPitch;
      canvas.classList.add("is-dragging");
      try { canvas.setPointerCapture(e.pointerId); } catch {}
    });
    canvas.addEventListener("pointermove", e => {
      if (!dragging || e.pointerId !== pid) return;
      const dx = e.clientX - sx0, dy = e.clientY - sy0;
      if (!moved && Math.hypot(dx, dy) >= 5) { moved = true; ctrl.isDragging = true; }
      if (moved) {
        STATE.birdYaw = y0 + dx * 0.6;
        STATE.birdPitch = Math.max(15, Math.min(70, p0 + dy * 0.3));
        scheduleBirdDraw(ctrl);
      }
    }, { passive: true });
    const endDrag = e => {
      if (!dragging) return;
      const wasMoved = moved;
      dragging = false;
      ctrl.isDragging = false;
      canvas.classList.remove("is-dragging");
      try { if (pid !== null) canvas.releasePointerCapture(pid); } catch {}
      if (wasMoved) {
        // Trigger 1 full-quality redraw after drag release (LOD restore)
        scheduleBirdDraw(ctrl);
      } else if (e.type === "pointerup") {
        const rect = canvas.getBoundingClientRect();
        const cx = e.clientX - rect.left, cy = e.clientY - rect.top;
        // Prefer front-side visible pins when tapping near a cluster
        const hits = ctrl.pts
          .map(o => ({ id: o.id, d: Math.hypot(o.x - cx, o.y - cy), z: o.z, hidden: o.hidden }))
          .filter(o => o.d <= 24)
          .sort((a, b) => (a.hidden ? 1 : 0) - (b.hidden ? 1 : 0) || (a.d + a.z * 5) - (b.d + b.z * 5));
        if (hits.length) handleMapPinTap(hits[0].id, hits.map(h => h.id));
      }
      pid = null;
    };
    canvas.addEventListener("pointerup", endDrag, { passive: true });
    canvas.addEventListener("pointercancel", endDrag, { passive: true });
    canvas.addEventListener("wheel", e => {
      e.preventDefault();
      STATE.mapZoom = Math.max(0.7, Math.min(2.2, Number((STATE.mapZoom + (e.deltaY < 0 ? 0.15 : -0.15)).toFixed(2))));
      scheduleBirdDraw(ctrl);
    }, { passive: false });
  } else {
    const r = ctrl.canvas.getBoundingClientRect();
    if (r.width >= 40 && r.height >= 40) { ctrl.w = Math.round(r.width); ctrl.h = Math.round(r.height); }
  }
  ctrl.pool = pool;
  ctrl.activeWork = activeWork;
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
  // Ray-march horizontally toward camera (+dirX = sinY, +dirY = cosY) checking if foreground terrain rises above sightline
  const steps = 18;
  const maxD = 1.45;
  const z0 = Math.max(0, alt) + 34; // slight height tolerance so pins sitting on gentle ridges remain crisp
  for (let s = 1; s <= steps; s++) {
    const d = (s / steps) * maxD;
    const sx = nx + sinY * d;
    const sy = ny + cosY * d;
    if (sx < -0.98 || sx > 0.98 || sy < -0.98 || sy > 0.98) break;
    const rayAlt = z0 + d * tanPitch * 2457;
    if (rayAlt > 2465) break;
    if (getElevation(sx, sy) > rayAlt + 28) return true;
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

  ctx.fillStyle = mapBg;
  ctx.fillRect(0, 0, W, H);

  const cx = W * 0.5, cy = H * 0.64;
  const yaw = (STATE.birdYaw * Math.PI) / 180;
  const pitch = (STATE.birdPitch * Math.PI) / 180;
  const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
  const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
  const tanP = sinP / Math.max(0.15, cosP);
  const baseScale = Math.min(W * 0.40, H * 0.57) * Math.max(0.7, Math.min(2.2, STATE.mapZoom));

  // Right-handed projection: smaller dist (z) = closer to camera
  const proj = (nx, ny, alt) => {
    const nz = Math.max(0, alt) / 2457;
    const rx = nx * cosY - ny * sinY;
    const ry = nx * sinY + ny * cosY;
    const sy = ry * sinP - nz * 0.98 * cosP;
    const dist = -ry * cosP - nz * 0.98 * sinP;
    const p = 1 / (1 + dist * 0.24);
    return { x: cx + rx * baseScale * p, y: cy + sy * baseScale * p, z: dist, p };
  };

  // Pre-project all (N+1)x(N+1) vertices once per frame
  const N = BIRD_MESH_N, stride = N + 1;
  const P = new Array(stride * stride);
  for (let j = 0; j <= N; j++) {
    const ny = (j / N) * 2 - 1;
    for (let i = 0; i <= N; i++) {
      const nx = (i / N) * 2 - 1;
      P[j * stride + i] = proj(nx, ny, BIRD_MESH_Z[j * stride + i]);
    }
  }

  // Kjerag (Karlan Sanctuary) Easter Egg: Ethereal Iridescent Solar Halo (日暈・ハロ) behind Liakoura summit in sky layer
  if (STATE.style === "kjerag") {
    const liak = PARNASSUS_PEAKS[0];
    const lp = proj(liak.nx, liak.ny, getElevation(liak.nx, liak.ny) + 120);
    const hx = lp.x, hy = Math.min(H * 0.44, lp.y + 8);
    const hr = Math.min(W, H) * 0.37;
    ctx.save();
    const haloGrad = ctx.createRadialGradient(hx, hy, hr * 0.48, hx, hy, hr * 1.08);
    haloGrad.addColorStop(0, "rgba(255,255,255,0)");
    haloGrad.addColorStop(0.55, "rgba(232,111,92,0.13)");
    haloGrad.addColorStop(0.70, "rgba(245,217,142,0.22)");
    haloGrad.addColorStop(0.82, "rgba(127,214,245,0.24)");
    haloGrad.addColorStop(0.93, "rgba(78,127,224,0.12)");
    haloGrad.addColorStop(1, "rgba(28,63,149,0)");
    ctx.fillStyle = haloGrad;
    ctx.beginPath(); ctx.arc(hx, hy, hr * 1.08, 0, Math.PI * 2); ctx.fill();

    const sunGrad = ctx.createRadialGradient(hx, hy, 2, hx, hy, hr * 0.45);
    sunGrad.addColorStop(0, "rgba(255,255,255,0.48)");
    sunGrad.addColorStop(0.5, "rgba(220,238,255,0.14)");
    sunGrad.addColorStop(1, "rgba(198,159,89,0)");
    ctx.fillStyle = sunGrad;
    ctx.beginPath(); ctx.arc(hx, hy, hr * 0.45, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = "rgba(198,159,89,0.36)"; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(hx, hy, hr * 0.78, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(127,214,245,0.30)"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(hx, hy, hr * 0.83, 0, Math.PI * 2); ctx.stroke();
    for (const dir of [-1, 1]) {
      const px = hx + dir * hr * 0.80;
      const pg = ctx.createRadialGradient(px, hy, 1, px, hy, 14);
      pg.addColorStop(0, "rgba(255,248,225,0.52)"); pg.addColorStop(1, "rgba(255,248,225,0)");
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.arc(px, hy, 14, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // LAYER 1: Full terrain mesh (2-triangle split + strict 4-quadrant painter's order + seamless skirt fade + lifted contours)
  const lx = -0.58, ly = -0.52, lz = 0.63;
  const snapAlt = STATE.bandTol < 9000 ? Math.max(150, Math.min(2400, Math.round(STATE.altitude / 50) * 50)) : -1;
  const minorLevels = [250, 750, 1250, 1750, 2250];
  const majorLevels = [500, 1000, 1500, 2000];
  const cellStep = 2 / N;

  const iStart = sinY >= 0 ? 0 : N - 1, iEnd = sinY >= 0 ? N : -1, iStep = sinY >= 0 ? 1 : -1;
  const jStart = cosY >= 0 ? 0 : N - 1, jEnd = cosY >= 0 ? N : -1, jStep = cosY >= 0 ? 1 : -1;
  const jOuter = Math.abs(cosY) >= Math.abs(sinY);

  const drawTri = (a, b, c, fillStr) => {
    ctx.fillStyle = fillStr;
    ctx.strokeStyle = fillStr;
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };

  const renderCell = (i, j) => {
    const idx00 = j * stride + i, idx10 = idx00 + 1, idx01 = idx00 + stride, idx11 = idx01 + 1;
    const h00 = BIRD_MESH_Z[idx00], h10 = BIRD_MESH_Z[idx10], h11 = BIRD_MESH_Z[idx11], h01 = BIRD_MESH_Z[idx01];
    const hMax = Math.max(h00, h10, h11, h01);
    if (hMax <= 1.5) return;

    const p00 = P[idx00], p10 = P[idx10], p11 = P[idx11], p01 = P[idx01];
    const hMin = Math.min(h00, h10, h11, h01);

    // Split quad into 2 non-self-intersecting triangles along diagonal (p00-p11) and draw back-to-front
    // Tri A: (p00, p10, p11), Tri B: (p00, p11, p01)
    const shadeTri = (ha, hb, hc, dzx, dzy) => {
      const hTri = (ha + hb + hc) / 3;
      const invLen = 1 / Math.hypot(-dzx, -dzy, 1);
      const dot = Math.max(-1, Math.min(1, (-dzx * lx - dzy * ly + lz) * invLen));
      const shade = Math.max(0, Math.min(1, (dot + 0.35) / 1.35));
      const elevT = Math.pow(Math.max(0, Math.min(1, hTri / 2457)), 0.85);
      let fill = mixRgb(loBaseRgb, hiBaseRgb, elevT);
      fill = shade < 0.5 ? mixRgb(shadowRgb, fill, shade * 2) : mixRgb(fill, sunlitRgb, (shade - 0.5) * 0.72);
      // Smooth foothill skirt blend into map background (eliminates sawtooth boundary completely)
      if (hTri < 190) {
        const u = Math.max(0, Math.min(1, hTri / 190));
        const skirtFade = u * u * (3 - 2 * u);
        fill = mixRgb(bgRgb, fill, skirtFade);
      }
      return rgbCss(fill, 1);
    };

    const dzxA = (h10 - h00) / (2457 * cellStep), dzyA = (h11 - h10) / (2457 * cellStep);
    const dzxB = (h11 - h01) / (2457 * cellStep), dzyB = (h01 - h00) / (2457 * cellStep);
    const zA = p00.z + p10.z + p11.z;
    const zB = p00.z + p11.z + p01.z;
    const colA = shadeTri(h00, h10, h11, dzxA, dzyA);
    const colB = shadeTri(h00, h11, h01, dzxB, dzyB);

    if (zA >= zB) {
      drawTri(p00, p10, p11, colA);
      drawTri(p00, p11, p01, colB);
    } else {
      drawTri(p00, p11, p01, colB);
      drawTri(p00, p10, p11, colA);
    }

    // Draped contours lifted slightly above surface (yOff) to prevent half-clipping / breakups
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
      ctx.strokeStyle = activeRingCol;
      ctx.lineWidth = isLight ? 2.6 : 2.25;
      ctx.stroke();
    }
  };

  if (jOuter) {
    for (let j = jStart; j !== jEnd; j += jStep) {
      for (let i = iStart; i !== iEnd; i += iStep) renderCell(i, j);
    }
  } else {
    for (let i = iStart; i !== iEnd; i += iStep) {
      for (let j = jStart; j !== jEnd; j += jStep) renderCell(i, j);
    }
  }

  // LAYER 2 & 3: Book pins completely decoupled from terrain cells (zero half-buried clipping!)
  const poolIds = new Set(pool.map(x => x.id));
  const pinList = [];
  for (let wi = 0; wi < STATE.works.length; wi++) {
    const w = STATE.works[wi];
    const nx = w.nx || 0, ny = w.ny || 0;
    const alt = Math.max(getElevation(nx, ny), Number(w.z || w.altitude || 500));
    const pt = proj(nx, ny, alt + 26);
    const hidden = isBirdPinOccluded(nx, ny, alt, sinY, cosY, tanP);
    pinList.push({ w, pt, hidden });
  }
  // Sort back-to-front (larger z first) so closer pins overlap farther ones cleanly
  pinList.sort((a, b) => b.pt.z - a.pt.z);

  ctrl.pts = [];
  let activePinObj = null;

  // Layer 2: Far-slope (occluded) pins drawn subtly so ridge topology stays intuitive
  for (let k = 0; k < pinList.length; k++) {
    const { w, pt, hidden } = pinList[k];
    if (!hidden) continue;
    const isAct = activeWork?.id === w.id || STATE.loupeWorkId === w.id;
    if (isAct) activePinObj = { w, pt, hidden: true };
    ctrl.pts.push({ id: w.id, x: pt.x, y: pt.y, z: pt.z, hidden: true });
    ctx.save();
    ctx.globalAlpha = isAct ? 0.52 : 0.22;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, isAct ? 4.4 : 2.6, 0, Math.PI * 2);
    ctx.fillStyle = isAct ? seal : ruleStrong;
    ctx.fill();
    if (isAct) {
      ctx.strokeStyle = seal; ctx.lineWidth = 1.2; ctx.setLineDash([2.5, 2.5]);
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 8.5, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  // Layer 3: Visible front-side pins rendered crisp & whole on top of the terrain
  for (let k = 0; k < pinList.length; k++) {
    const { w, pt, hidden } = pinList[k];
    if (hidden) continue;
    ctrl.pts.push({ id: w.id, x: pt.x, y: pt.y, z: pt.z, hidden: false });
    const isAct = activeWork?.id === w.id || STATE.loupeWorkId === w.id;
    if (isAct) activePinObj = { w, pt, hidden: false };
    const inPool = poolIds.has(w.id);
    const st = normalizeStatus(w.status);
    const r = (isAct ? 6.2 : (inPool ? 4.6 : 3.0)) * Math.max(0.84, Math.min(1.22, pt.p));

    ctx.save();
    if (w.pinned) {
      ctx.strokeStyle = gold; ctx.lineWidth = 1.3; ctx.setLineDash([2.5, 2]);
      ctx.beginPath(); ctx.arc(pt.x, pt.y, r + 4.2, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (isAct) {
      ctx.strokeStyle = seal; ctx.lineWidth = 1.7;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, r + 5.2, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    if (st === "踏破済" || st === "殿堂") {
      ctx.fillStyle = isAct ? seal : (st === "殿堂" ? gold : (inPool ? activeRingCol : ruleStrong));
      ctx.fill();
      ctx.strokeStyle = isLight ? "#ffffff" : folio; ctx.lineWidth = 1.4; ctx.stroke();
    } else if (st === "登攀中") {
      ctx.fillStyle = mapBg; ctx.fill();
      ctx.strokeStyle = seal; ctx.lineWidth = 2.0; ctx.stroke();
    } else {
      ctx.fillStyle = mapBg; ctx.fill();
      ctx.strokeStyle = isAct ? seal : (inPool ? activeRingCol : ruleStrong);
      ctx.lineWidth = isLight ? 1.8 : 1.5; ctx.stroke();
    }
    ctx.restore();
  }

  // LAYER 4: Peak markers & collision-avoided haloed labels (sorted front-to-back for priority)
  const peakItems = PARNASSUS_PEAKS.map(p => {
    const pt = proj(p.nx, p.ny, getElevation(p.nx, p.ny) + 46);
    return { p, pt };
  }).sort((a, b) => a.pt.z - b.pt.z);

  const placedRects = [];
  const labelDraws = [];
  const offsets = [0, -16, 18, -32, 34, -48, 50];

  for (let k = 0; k < peakItems.length; k++) {
    const { p, pt } = peakItems[k];
    const lbl = p.short || p.name;
    const fSize = Math.max(9.5, Math.round(10.5 * pt.p));
    ctx.font = `600 ${fSize}px "Shippori Mincho", "Noto Serif JP", serif`;
    const lw = ctx.measureText(lbl).width + 10;
    const lh = fSize + 5;
    const baseY = pt.y - 9;
    let chosenY = baseY;

    for (let oi = 0; oi < offsets.length; oi++) {
      const cyTest = Math.max(14, Math.min(H - 8, baseY + offsets[oi]));
      const x1 = pt.x - lw * 0.5, x2 = pt.x + lw * 0.5;
      const y1 = cyTest - lh, y2 = cyTest + 2;
      let hit = false;
      for (let rIdx = 0; rIdx < placedRects.length; rIdx++) {
        const pr = placedRects[rIdx];
        if (x1 < pr.x2 && x2 > pr.x1 && y1 < pr.y2 && y2 > pr.y1) { hit = true; break; }
      }
      if (!hit) { chosenY = cyTest; break; }
    }
    placedRects.push({ x1: pt.x - lw * 0.5, x2: pt.x + lw * 0.5, y1: chosenY - lh, y2: chosenY + 2 });
    labelDraws.push({ p, pt, lbl, fSize, chosenY, baseY });
  }

  // Draw triangles & labels back-to-front so closer peaks always read cleanly on top
  for (let k = labelDraws.length - 1; k >= 0; k--) {
    const { p, pt, lbl, fSize, chosenY, baseY } = labelDraws[k];
    const dim = STATE.ridgeFocus && STATE.ridgeFocus !== p.id;
    const alpha = Math.max(0.58, Math.min(1, 0.90 - pt.z * 0.22)) * (dim ? 0.45 : 1);
    ctx.save();
    ctx.globalAlpha = alpha;

    // Leader line when label was nudged to avoid overlap
    if (Math.abs(chosenY - baseY) > 6) {
      ctx.save();
      ctx.globalAlpha = alpha * 0.58;
      ctx.strokeStyle = isLight ? accentDeep : gold;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      const targetEndY = chosenY < pt.y ? chosenY + 2 : chosenY - fSize;
      ctx.moveTo(pt.x, pt.y - 5.5);
      ctx.lineTo(pt.x, targetEndY);
      ctx.stroke();
      ctx.restore();
    }

    // Summit triangle marker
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

    ctx.font = `600 ${fSize}px "Shippori Mincho", "Noto Serif JP", serif`;
    ctx.textAlign = "center";
    if (!lod) {
      ctx.lineJoin = "round";
      ctx.strokeStyle = mapBg;
      ctx.lineWidth = 3.6;
      ctx.strokeText(lbl, pt.x, chosenY);
    }
    ctx.fillStyle = ink;
    ctx.fillText(lbl, pt.x, chosenY);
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

