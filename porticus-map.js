/**
 * @file js/ui/porticus-map.js
 * @role 静音書斎切替・測高尺(ALTIMETRUM)・平面等高線SVG（YAMAP式ケーシングトレイル・3段階LOD・レイヤーHUD・測量記号）・東西断面SVG・ピンルーペ・色変換ヘルパー・点表示密度制御
 * @depends terrain.js, state-utils.js, porticus-bird3d.js/porticus-folio.js（実行時参照）
 * @provides MAP_PIN_MODE_LS_KEY, MAP_PIN_MODES, getMapPinMode, getMapPinModeLabel, filterWorksForPinMode, syncAllMapPinHudButtons, setMapPinMode, cycleMapPinMode, MAP_LAYERS_LS_KEY, getMapLayers, setMapLayer, toggleMapLayer, getPlanLod, syncQuietStudyUI, toggleQuietStudy, setAltitude, getBandPool, renderAltimetrum, renderPlotDot, renderMapLoupe, handleMapPinTap, parseColorRgb, mixRgb, rgbCss, rgbLum, renderPlanMap, renderSideProfile
 * @do-not-break #altimetrumSvgWrap, #planSvgWrap, #sideSvgWrap, #mapLoupeSlot, localStorageキー(athenaeum_quiet_v6, athenaeum_pin_density_v46, athenaeum_map_layers_v1)
 */
"use strict";

/* === PIN DISPLAY DENSITY MODE (非表示 / 少 / 標準 / 全表示) === */
const MAP_PIN_MODE_LS_KEY = "athenaeum_pin_density_v46";
const MAP_PIN_MODES = [
  { id: "none", label: "非表示" },
  { id: "few", label: "少" },
  { id: "std", label: "標準" },
  { id: "all", label: "全表示" }
];

/* === MAP LAYER TOGGLES & 3-LEVEL LOD (v48) === */
const MAP_LAYERS_LS_KEY = "athenaeum_map_layers_v1";
const DEFAULT_MAP_LAYERS = {
  contours: true,
  trails: true,
  camps: true,
  hazards: true,
  labels: true
};

function getMapLayers() {
  if (!STATE.mapLayers || typeof STATE.mapLayers !== "object") {
    let parsed = null;
    try {
      const raw = localStorage.getItem(MAP_LAYERS_LS_KEY);
      if (raw) parsed = JSON.parse(raw);
    } catch {}
    STATE.mapLayers = {
      contours: parsed && typeof parsed.contours === "boolean" ? parsed.contours : DEFAULT_MAP_LAYERS.contours,
      trails: parsed && typeof parsed.trails === "boolean" ? parsed.trails : DEFAULT_MAP_LAYERS.trails,
      camps: parsed && typeof parsed.camps === "boolean" ? parsed.camps : DEFAULT_MAP_LAYERS.camps,
      hazards: parsed && typeof parsed.hazards === "boolean" ? parsed.hazards : DEFAULT_MAP_LAYERS.hazards,
      labels: parsed && typeof parsed.labels === "boolean" ? parsed.labels : DEFAULT_MAP_LAYERS.labels
    };
  }
  return STATE.mapLayers;
}

function saveMapLayers(layers) {
  try { localStorage.setItem(MAP_LAYERS_LS_KEY, JSON.stringify(layers)); } catch {}
}

function getPlanLod(zoom) {
  const z = Math.max(1.0, Number(zoom) || 1.0);
  if (z < 1.55) return 0; // LOD 0: 広域俯瞰（主幹トレイルのみ・ラベル非表示）
  if (z < 2.35) return 1; // LOD 1: 中域計画（v35クラスタ境界 2.35x に整合）
  return 2;               // LOD 2: 詳細測量（クラスタ解除・短縮タイトル・BCタグ・方向付き標高差）
}

function getPlanLodLabel(lod) {
  if (lod === 0) return "LOD 0 広域";
  if (lod === 1) return "LOD 1 中域";
  return "LOD 2 詳細";
}

function syncAllMapLayerHuds() {
  const layers = getMapLayers();
  const activeCount = Object.keys(DEFAULT_MAP_LAYERS).filter(k => layers[k]).length;
  const totalCount = Object.keys(DEFAULT_MAP_LAYERS).length;
  const lod = getPlanLod(STATE.mapZoom);

  document.querySelectorAll(".map-layer-hud").forEach(hud => {
    const toggleBtn = hud.querySelector("[data-mlh-toggle]");
    if (toggleBtn) {
      toggleBtn.classList.toggle("has-filtered", activeCount < totalCount);
      toggleBtn.setAttribute("aria-label", `地図レイヤー切替（${activeCount}/${totalCount} 表示中）`);
    }
    const lodBadge = hud.querySelector("[data-mlh-lod]");
    if (lodBadge) lodBadge.textContent = getPlanLodLabel(lod);

    hud.querySelectorAll("input[data-layer-key]").forEach(cb => {
      const k = cb.dataset.layerKey;
      if (k in layers) cb.checked = !!layers[k];
    });
  });
}

function setMapLayer(key, val) {
  const layers = getMapLayers();
  if (!(key in DEFAULT_MAP_LAYERS)) return;
  layers[key] = !!val;
  saveMapLayers(layers);
  syncAllMapLayerHuds();

  PLAN_CONTROLLERS.forEach(c => {
    if (c && c.svg && document.body.contains(c.svg) && typeof c.refreshLayers === "function") {
      c.refreshLayers();
    }
  });
}

function toggleMapLayer(key) {
  const layers = getMapLayers();
  if (!(key in DEFAULT_MAP_LAYERS)) return;
  setMapLayer(key, !layers[key]);
}

function getMapPinMode() {
  let m = STATE.mapPinMode;
  if (!m) {
    try { m = localStorage.getItem(MAP_PIN_MODE_LS_KEY) || "std"; } catch { m = "std"; }
  }
  if (!["none", "few", "std", "all"].includes(m)) m = "std";
  STATE.mapPinMode = m;
  return m;
}

function getMapPinModeLabel(mode = getMapPinMode()) {
  const hit = MAP_PIN_MODES.find(x => x.id === mode);
  return hit ? hit.label : "標準";
}

function filterWorksForPinMode(works, pool, activeWork) {
  const mode = getMapPinMode();
  const list = Array.isArray(works) ? works : [];
  if (mode === "none") return [];
  if (mode !== "few") return list;

  const poolSet = new Set((pool || []).map(x => x.id));
  const activeId = activeWork?.id || "";
  const loupeId = STATE.loupeWorkId || "";
  const focusRidge = STATE.ridgeFocus || "";
  const targetAlt = Number(STATE.altitude) || 600;

  const mustKeep = [];
  const rest = [];
  for (let i = 0; i < list.length; i++) {
    const w = list[i];
    if (w.id === activeId || w.id === loupeId || w.pinned || (w.camp && w.camp.active) || w.nodeRole === "ref") {
      mustKeep.push(w);
    } else {
      rest.push(w);
    }
  }

  rest.sort((a, b) => {
    const ap = poolSet.has(a.id) ? 0 : 1;
    const bp = poolSet.has(b.id) ? 0 : 1;
    if (ap !== bp) return ap - bp;
    if (focusRidge) {
      const ar = a.domain === focusRidge ? 0 : 1;
      const br = b.domain === focusRidge ? 0 : 1;
      if (ar !== br) return ar - br;
    }
    const ad = Math.abs((Number(a.altitude) || 0) - targetAlt);
    const bd = Math.abs((Number(b.altitude) || 0) - targetAlt);
    return ad - bd;
  });

  return mustKeep.concat(rest.slice(0, 14));
}

function syncAllMapPinHudButtons() {
  const mode = getMapPinMode();
  const label = getMapPinModeLabel(mode);
  const col = mode === "none" ? "var(--seal)"
    : mode === "few" ? "var(--gold)"
    : mode === "all" ? "var(--accent)"
    : "var(--ink-soft)";
  document.querySelectorAll(".mzh-pin-btn").forEach(btn => {
    btn.textContent = `点:${label}`;
    btn.style.color = col;
    btn.setAttribute("aria-label", `点の表示数：${label}`);
  });
}

function setMapPinMode(nextMode) {
  const valid = ["none", "few", "std", "all"].includes(nextMode) ? nextMode : "std";
  STATE.mapPinMode = valid;
  try { localStorage.setItem(MAP_PIN_MODE_LS_KEY, valid); } catch {}
  syncAllMapPinHudButtons();

  PLAN_CONTROLLERS.forEach(c => {
    if (c && c.svg && document.body.contains(c.svg)) {
      if (typeof c.refreshLayers === "function") c.refreshLayers();
      else if (typeof c.refreshPins === "function") c.refreshPins();
    }
  });

  const pool = getBandPool();
  const activeWork = pool[STATE.porticusIndex];
  if ($("sideSvgWrap") && $("sideProfileSvg")) {
    renderSideProfile(pool, activeWork, "sideSvgWrap", "sideProfileSvg");
  }

  if (typeof BIRD_CONTROLLERS !== "undefined" && typeof scheduleBirdDraw === "function") {
    BIRD_CONTROLLERS.forEach(c => {
      if (c && c.canvas && document.body.contains(c.canvas)) {
        scheduleBirdDraw(c);
      }
    });
  }

  if (STATE.mapExpanded && typeof renderExpandedMap === "function") {
    renderExpandedMap();
  }

  if (typeof toast === "function") {
    toast(`地図の点表示：${getMapPinModeLabel(valid)}`);
  }
}

function cycleMapPinMode() {
  const cur = getMapPinMode();
  const idx = MAP_PIN_MODES.findIndex(x => x.id === cur);
  const next = MAP_PIN_MODES[(idx + 1) % MAP_PIN_MODES.length].id;
  setMapPinMode(next);
}

/* === 9. ROOM I: PORTICUS (MAP + STATUS VISUALS + REVISIT HOOK) === */
function syncQuietStudyUI() {
  document.body.classList.toggle("quiet-study", STATE.quietStudy);
  const topBtn = $("btnTopQuiet");
  if (topBtn) {
    topBtn.textContent = STATE.quietStudy ? "✦ 彩飾へ" : "☾ 素描";
    topBtn.setAttribute("aria-pressed", STATE.quietStudy ? "true" : "false");
    topBtn.classList.toggle("is-quiet-on", STATE.quietStudy);
  }
  const scBtn = $("btnQuietStudy");
  if (scBtn) {
    scBtn.textContent = STATE.quietStudy ? "✦ 素描モード：ON" : "素描モード";
    scBtn.setAttribute("aria-pressed", STATE.quietStudy ? "true" : "false");
    scBtn.classList.toggle("btn-accent", STATE.quietStudy);
    scBtn.classList.toggle("btn-ghost", !STATE.quietStudy);
  }
}
function toggleQuietStudy() {
  STATE.quietStudy = !STATE.quietStudy;
  localStorage.setItem("athenaeum_quiet_v6", STATE.quietStudy ? "1" : "0");
  syncQuietStudyUI();
  if (STATE.room === "porticus") renderPorticus();
  toast(STATE.quietStudy ? "素描モード（装飾を抑えた集中表示）にしました" : "彩飾表示へ戻しました");
}
function setAltitude(newAlt, resetIdx = true) {
  const snapped = Math.max(50, Math.min(2450, Math.round(newAlt / 50) * 50));
  if (snapped === STATE.altitude && !resetIdx) return;
  const changed = snapped !== STATE.altitude;
  STATE.altitude = snapped;
  document.documentElement.style.setProperty("--astro-deg", `${((STATE.altitude / 2450) * 180).toFixed(1)}deg`);
  if (resetIdx) STATE.porticusIndex = 0;
  renderPorticus();
  if (changed && STATE.arch === "swiss-industrial") {
    const ar = $("altReadout");
    if (ar) { ar.classList.remove("is-rolling"); void ar.offsetWidth; ar.classList.add("is-rolling"); }
  }
}
function getBandPool() {
  const base = STATE.pinnedOnlyPorticus ? STATE.works.filter(w => w.pinned) : STATE.works;
  if (STATE.pinnedOnlyPorticus && !base.length) return [];
  let list = base.filter(w => (!STATE.ridgeFocus || w.domain === STATE.ridgeFocus) && (STATE.bandTol >= 9000 || Math.abs(Number(w.altitude) - STATE.altitude) <= STATE.bandTol));
  if (!list.length && STATE.ridgeFocus) list = base.filter(w => w.domain === STATE.ridgeFocus);
  return list.length ? list : base;
}
function renderAltimetrum() {
  const wrap = $("altimetrumSvgWrap");
  if (!wrap) return;
  const rectW = Math.round(wrap.getBoundingClientRect().width || 0);
  const W = Math.max(240, rectW > 60 ? rectW : (STATE.viewMode === "sp" ? 320 : 680));
  const H = 32, padL = 16, padR = 16, minA = 50, maxA = 2450;
  const altToX = a => padL + ((a - minA) / (maxA - minA)) * (W - padL - padR);
  const nx = altToX(STATE.altitude), arch = STATE.arch || "classical";
  let svg = `<svg class="alt-ruler-svg" id="altRulerSvg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">`;
  if (STATE.bandTol < 9000) {
    const x1=altToX(Math.max(minA,STATE.altitude-STATE.bandTol)), x2=altToX(Math.min(maxA,STATE.altitude+STATE.bandTol));
    svg += `<rect x="${x1.toFixed(1)}" y="5" width="${Math.max(6,x2-x1).toFixed(1)}" height="15" fill="var(--accent-wash)" stroke="var(--accent)" stroke-width="${arch==="swiss-industrial"?1.2:0.7}"/>`;
  }
  if (arch === "swiss-industrial") {
    const isLone = STATE.style === "lone-trail";
    svg += `<line x1="${padL}" y1="18" x2="${W-padR}" y2="18" stroke="var(--ink)" stroke-width="1.8"/>`;
    svg += `<line x1="${padL}" y1="4" x2="${W-padR}" y2="4" stroke="var(--rule-strong)" stroke-width="0.6" stroke-dasharray="14,6,3,6"/>`;
    for (let hy = 7; hy <= 15; hy += 4) {
      svg += `<line x1="${Math.max(padL, nx - 110).toFixed(1)}" y1="${hy}" x2="${Math.min(W - padR, nx + 110).toFixed(1)}" y2="${hy}" stroke="var(--ink)" stroke-width="0.45" opacity=".28"/>`;
    }
    for (let a = minA; a <= maxA; a += 12.5) {
      const dist = Math.abs(a - STATE.altitude);
      if (dist > 140 && a % 25 !== 0) continue;
      if (dist > 420 && a % 50 !== 0) continue;
      const x = altToX(a), maj = a % 500 === 0, mid = a % 250 === 0, near = dist <= 120;
      const topY = maj ? 2 : mid ? 6 : near ? 8 : 12.5;
      svg += `<line x1="${x.toFixed(1)}" y1="${topY}" x2="${x.toFixed(1)}" y2="18" stroke="${maj ? "var(--ink)" : near ? "var(--ink)" : "var(--rule-strong)"}" stroke-width="${maj ? 2.1 : mid ? 1.2 : near ? 0.9 : 0.6}" opacity="${maj ? 1 : near ? 0.85 : 0.55}"/>`;
      if (maj) svg += `<text x="${x.toFixed(1)}" y="28.5" text-anchor="middle" fill="var(--ink)" font-size="9" font-weight="800" font-family="'Noto Sans JP','IBM Plex Mono',sans-serif">${a}</text>`;
    }
    if (isLone) svg += `<rect x="${(nx + 4).toFixed(1)}" y="4" width="14" height="4" fill="var(--signal,#e5cf2c)"/>`;
    svg += `<line x1="${nx.toFixed(1)}" y1="1" x2="${nx.toFixed(1)}" y2="23" stroke="var(--accent)" stroke-width="2.8"/>`;
    svg += `<rect x="${(nx - 3).toFixed(1)}" y="1" width="6" height="4.5" fill="var(--accent)"/>`;
  } else if (arch === "drafting-sf") {
    svg += `<line x1="${padL}" y1="15" x2="${W-padR}" y2="15" stroke="var(--rule-strong)" stroke-width="0.8"/>`;
    for (let a = minA; a <= maxA; a += 50) {
      const x = altToX(a), maj = a % 500 === 0;
      svg += `<line x1="${x.toFixed(1)}" y1="${maj?7:12}" x2="${x.toFixed(1)}" y2="${maj?18:15}" stroke="${maj?'var(--ink-soft)':'var(--rule-strong)'}" stroke-width="${maj?0.9:0.5}"/>`;
      if (maj) svg += `<text x="${x.toFixed(1)}" y="28" text-anchor="middle" fill="var(--ink-faint)" font-size="8" font-family="var(--font-mono)">${a}</text>`;
    }
    svg += `<line x1="${(nx-7).toFixed(1)}" y1="15" x2="${(nx+7).toFixed(1)}" y2="15" stroke="var(--seal)" stroke-width="1.3"/><line x1="${nx.toFixed(1)}" y1="4" x2="${nx.toFixed(1)}" y2="23" stroke="var(--seal)" stroke-width="1.3"/>`;
  } else if (arch === "sacred-geo") {
    svg += `<line x1="${padL}" y1="14" x2="${W-padR}" y2="14" stroke="var(--gold)" stroke-width="0.9"/><line x1="${padL}" y1="18" x2="${W-padR}" y2="18" stroke="var(--rule-strong)" stroke-width="0.6"/>`;
    for (let a = minA; a <= maxA; a += 50) {
      const x = altToX(a), maj = a % 500 === 0;
      if (maj) svg += `<polygon points="${x.toFixed(1)},11 ${(x+3).toFixed(1)},14 ${x.toFixed(1)},17 ${(x-3).toFixed(1)},14" fill="var(--gold)"/><text x="${x.toFixed(1)}" y="28" text-anchor="middle" fill="var(--ink-faint)" font-size="8.5" font-family="var(--font-mono)">${a}</text>`;
      else svg += `<line x1="${x.toFixed(1)}" y1="12" x2="${x.toFixed(1)}" y2="16" stroke="var(--rule-strong)" stroke-width="0.6"/>`;
    }
    svg += `<polygon points="${nx.toFixed(1)},4 ${(nx+6).toFixed(1)},14 ${nx.toFixed(1)},22 ${(nx-6).toFixed(1)},14" fill="var(--seal)" stroke="var(--folio)" stroke-width="1"/>`;
  } else {
    svg += `<line x1="${padL}" y1="17" x2="${W-padR}" y2="17" stroke="var(--gold)" stroke-width="1.1"/>`;
    for (let a = minA; a <= maxA; a += 50) {
      const x = altToX(a), maj = a%500===0, mid = a%250===0;
      svg += `<line x1="${x.toFixed(1)}" y1="${maj?5:mid?10:13}" x2="${x.toFixed(1)}" y2="17" stroke="${maj?'var(--ink-soft)':'var(--rule-strong)'}" stroke-width="${maj?1.1:.6}"/>`;
      if (maj) svg += `<text x="${x.toFixed(1)}" y="27" text-anchor="middle" fill="var(--ink-faint)" font-size="8.5" font-family="var(--font-mono)">${a}</text>`;
    }
    svg += `<polygon points="${nx.toFixed(1)},16 ${(nx-5).toFixed(1)},6 ${(nx+5).toFixed(1)},6" fill="var(--accent)" stroke="var(--folio)" stroke-width="0.8"/><line x1="${nx.toFixed(1)}" y1="4" x2="${nx.toFixed(1)}" y2="21" stroke="var(--accent)" stroke-width="1.4"/>`;
  }
  svg += `</svg>`;
  $("altimetrumSvgWrap").innerHTML = svg;
  const el = $("altRulerSvg"); let drag = false, cachedRect = null;
  const pick = cx => { const r = cachedRect || el.getBoundingClientRect(); setAltitude(minA + Math.max(0, Math.min(1, (cx-r.left-(padL/W)*r.width)/(((W-padL-padR)/W)*r.width)))*(maxA-minA), true); };
  el.addEventListener("pointerdown", e => { drag=true; cachedRect = el.getBoundingClientRect(); try{el.setPointerCapture(e.pointerId);}catch{} pick(e.clientX); });
  el.addEventListener("pointermove", e => { if (drag) pick(e.clientX); }, { passive: true });
  el.addEventListener("pointerup", () => { drag=false; cachedRect = null; }, { passive: true });
  el.addEventListener("pointercancel", () => { drag=false; cachedRect = null; }, { passive: true });
}

/* Cartographic Symbols (YAMAP-inspired figure-ground badge medallions with map-bg halo, zero emoji) */
function renderCartoSymbolOverlay(cx, cy, w, scaleInv, showSymbols) {
  if (!showSymbols || !w) return "";
  const x = Number(cx) || 0, y = Number(cy) || 0;
  const s = Math.max(0.58, Math.min(1.05, scaleInv || 1));
  let out = "";

  // Base Camp (BC): paper-backed circular badge + geometric tent & ridge pennant
  if (w.camp && w.camp.active) {
    const ty = y - 12.2 * s;
    const hw = 4.4 * s, hh = 4.6 * s;
    out += `<g class="carto-sym carto-bc" pointer-events="none">` +
      `<circle cx="${x.toFixed(1)}" cy="${(ty - 1.4 * s).toFixed(1)}" r="${(6.8 * s).toFixed(2)}" fill="var(--map-bg)" stroke="var(--seal)" stroke-width="${(0.85 * s).toFixed(2)}" opacity=".95"/>` +
      `<line x1="${x.toFixed(1)}" y1="${(ty - hh - 2.0 * s).toFixed(1)}" x2="${x.toFixed(1)}" y2="${(ty + 1.8 * s).toFixed(1)}" stroke="var(--seal)" stroke-width="${(0.95 * s).toFixed(2)}"/>` +
      `<polygon points="${x.toFixed(1)},${(ty - hh - 2.0 * s).toFixed(1)} ${(x + 3.8 * s).toFixed(1)},${(ty - hh - 0.8 * s).toFixed(1)} ${x.toFixed(1)},${(ty - hh + 0.4 * s).toFixed(1)}" fill="var(--seal)"/>` +
      `<polygon points="${x.toFixed(1)},${(ty - hh + 0.6 * s).toFixed(1)} ${(x - hw).toFixed(1)},${(ty + 2.0 * s).toFixed(1)} ${(x + hw).toFixed(1)},${(ty + 2.0 * s).toFixed(1)}" fill="var(--map-bg)" stroke="var(--seal)" stroke-width="${(1.1 * s).toFixed(2)}" stroke-linejoin="round"/>` +
      `<line x1="${x.toFixed(1)}" y1="${(ty - hh + 2.4 * s).toFixed(1)}" x2="${x.toFixed(1)}" y2="${(ty + 2.0 * s).toFixed(1)}" stroke="var(--seal)" stroke-width="${(0.8 * s).toFixed(2)}"/>` +
      `</g>`;
  }

  // Watering / Mountain Hut (常備リファレンス): paper-backed spring double-ring medallion
  if (w.nodeRole === "ref") {
    const ry = (w.camp && w.camp.active) ? (y + 10.6 * s) : (y - 10.4 * s);
    out += `<g class="carto-sym carto-ref" pointer-events="none">` +
      `<circle cx="${x.toFixed(1)}" cy="${ry.toFixed(1)}" r="${(5.4 * s).toFixed(2)}" fill="var(--map-bg)" stroke="var(--accent)" stroke-width="${(1.05 * s).toFixed(2)}" opacity=".96"/>` +
      `<circle cx="${x.toFixed(1)}" cy="${ry.toFixed(1)}" r="${(2.9 * s).toFixed(2)}" fill="none" stroke="var(--accent)" stroke-width="${(0.75 * s).toFixed(2)}"/>` +
      `<circle cx="${x.toFixed(1)}" cy="${ry.toFixed(1)}" r="${(1.3 * s).toFixed(2)}" fill="var(--accent)"/>` +
      `</g>`;
  }
  return out;
}

/* Feature 3: Status-Differentiated Map Dots (+ YAMAP-style junction ring & cartographic BC/Ref overlay) */
function renderPlotDot(cx, cy, w, isAct, inPool, dataAttr, opts = null) {
  const focusRidge = STATE.ridgeFocus || "";
  const ridgeMatch = !focusRidge || w.domain === focusRidge;
  const dimmed = !ridgeMatch && !isAct;
  const st = normalizeStatus(w.status);
  const scaleInv = opts && opts.scaleInv ? opts.scaleInv : 1;
  const showSymbols = opts && typeof opts.showSymbols === "boolean" ? opts.showSymbols : false;
  const isJunction = !!(opts && opts.isJunction);
  const r = (isAct ? 5.8 : (inPool ? 4.3 : 2.8)) * (dimmed ? 0.72 : 1) * (opts && opts.scaleInv ? Math.max(0.76, scaleInv) : 1);
  let out = dimmed ? `<g opacity="0.22">` : "";
  if (w.pinned) out += `<circle cx="${cx}" cy="${cy}" r="${(r+4.2).toFixed(1)}" fill="none" stroke="var(--gold)" stroke-width="1.15" stroke-dasharray="2.2,1.6" opacity=".92" pointer-events="none"/><circle cx="${cx}" cy="${cy}" r="${(r+6.4).toFixed(1)}" fill="none" stroke="var(--gold)" stroke-width=".65" opacity=".55" pointer-events="none"/>`;
  if (isAct) out += `<circle cx="${cx}" cy="${cy}" r="${(11 * Math.max(0.78, scaleInv)).toFixed(1)}" fill="var(--seal-wash)" stroke="var(--seal)" stroke-width="1" pointer-events="none"/>`;

  // YAMAP-style trail junction: paper-filled outer ring + core dot for high contrast over dense contours
  if (isJunction && !isAct && !dimmed) {
    const jr = Math.max(r + 1.1, 4.4 * Math.max(0.78, scaleInv));
    const jCol = st === "登攀中" ? "var(--seal)" : (st === "殿堂" ? "var(--gold)" : "var(--accent)");
    out += `<circle cx="${cx}" cy="${cy}" r="${jr.toFixed(2)}" fill="var(--map-bg)" stroke="${jCol}" stroke-width="${(1.35 * Math.max(0.78, scaleInv)).toFixed(2)}" pointer-events="none"/>`;
    out += `<circle cx="${cx}" cy="${cy}" r="${(jr * 0.44).toFixed(2)}" fill="${jCol}" pointer-events="none"/>`;
  } else if (st === "登攀中") {
    out += `<circle cx="${cx}" cy="${cy}" r="${(r+2.6).toFixed(1)}" fill="var(--seal-wash)" opacity=".85" pointer-events="none"/>`;
    out += `<circle cx="${cx}" cy="${cy}" r="${r.toFixed(2)}" fill="var(--map-bg)" stroke="var(--seal)" stroke-width="1.65" pointer-events="none"/>`;
    out += `<circle cx="${cx}" cy="${cy}" r="${(r * 0.44).toFixed(2)}" fill="var(--seal)" pointer-events="none"/>`;
  } else if (st === "踏破済" || st === "殿堂") {
    const fill = isAct ? "var(--seal)" : (st === "殿堂" ? "var(--gold)" : (inPool ? "var(--accent)" : "var(--rule-strong)"));
    out += `<circle cx="${cx}" cy="${cy}" r="${r.toFixed(2)}" fill="${fill}" stroke="var(--map-bg)" stroke-width="1.35" pointer-events="none"/>`;
  } else {
    const stroke = isAct ? "var(--seal)" : (inPool ? "var(--accent)" : "var(--rule-strong)");
    out += `<circle cx="${cx}" cy="${cy}" r="${r.toFixed(2)}" fill="var(--map-bg)" stroke="${stroke}" stroke-width="1.5" pointer-events="none"/>`;
  }
  if (showSymbols) {
    out += renderCartoSymbolOverlay(cx, cy, w, scaleInv, true);
  }
  out += `<circle cx="${cx}" cy="${cy}" r="${dimmed ? 10 : 17}" fill="transparent" style="cursor:pointer" ${dataAttr}="${esc(w.id)}"/>`;
  if (dimmed) out += `</g>`;
  return out;
}

function renderMapLoupe(slotId = "mapLoupeSlot") {
  const slot = $(slotId);
  if (!slot) return;
  const w = STATE.loupeWorkId ? STATE.works.find(x => x.id === STATE.loupeWorkId) : null;
  if (!w) { slot.innerHTML = ""; return; }
  const pk = peakInfo(w.domain);
  const near = (STATE.loupeNearby || []).map(id => STATE.works.find(x => x.id === id)).filter(Boolean);
  const campTag = (w.camp && w.camp.active)
    ? ` · <span style="color:var(--seal);font-weight:600">BC設営中${w.camp.spot ? " (" + esc(w.camp.spot) + ")" : ""}</span>`
    : "";
  const refTag = w.nodeRole === "ref" ? ` · <span style="color:var(--accent);font-weight:600">水場</span>` : "";
  slot.innerHTML = `<div class="map-loupe">
    <div class="map-loupe-top">
      <div style="min-width:0;flex:1">
        <div class="numeral" style="font-size:10.5px;color:var(--gold)">${fmtAlt(w.altitude)} · ${esc(pk.disc)}（${esc(pk.name)}） · ${esc(w.status)}${campTag}${refTag}</div>
        <div style="font-family:var(--font-title);font-weight:600;font-size:14.5px;line-height:1.35">${esc(w.title)} <span style="font-size:11.5px;font-weight:400;color:var(--ink-soft)">/ ${esc(w.author)}</span></div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-sm btn-accent" data-loupe-folio="${esc(w.id)}" type="button">抜粋抄を開く</button>
        <button class="btn btn-sm btn-ghost" data-loupe-study="${esc(w.id)}" type="button">写本室</button>
        <button class="btn btn-sm btn-ghost" style="padding:2px 8px;min-height:28px" data-loupe-close="1" type="button">×</button>
      </div>
    </div>
    ${near.length > 1 ? `<div class="map-loupe-near"><span class="numeral" style="font-size:10px;color:var(--ink-faint)">近接候補：</span>${near.map(nw => `<button class="near-chip ${nw.id===w.id?"active":""}" data-loupe-pick="${esc(nw.id)}" type="button">${esc(nw.title)}（${fmtAlt(nw.altitude)}）</button>`).join("")}</div>` : ""}
  </div>`;
  slot.querySelector("[data-loupe-close]").onclick = () => { STATE.loupeWorkId = ""; STATE.loupeNearby = []; renderMapLoupe("mapLoupeSlot"); renderMapLoupe("expLoupeSlot"); };
  slot.querySelector("[data-loupe-folio]").onclick = () => {
    if (STATE.mapExpanded) closeMapExpand();
    selectWorkOnAtlas(w.id, { direct: true });
    $("excerptFolio")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  slot.querySelector("[data-loupe-study]").onclick = () => {
    if (STATE.mapExpanded) closeMapExpand();
    openInScriptorium(w.id, "signum");
  };
  slot.querySelectorAll("[data-loupe-pick]").forEach(b => {
    b.onclick = () => {
      const id = b.dataset.loupePick;
      STATE.loupeWorkId = id;
      selectWorkOnAtlas(id, { direct: true });
      renderMapLoupe("mapLoupeSlot");
      if (STATE.mapExpanded) renderExpandedMap();
    };
  });
}

function handleMapPinTap(workId, nearbyIds = []) {
  const w = getWorkById(workId); if (!w) return;
  if (STATE.loupeWorkId === w.id) {
    if (STATE.mapExpanded) closeMapExpand();
    selectWorkOnAtlas(w.id, { direct: true });
    $("excerptFolio")?.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  STATE.loupeWorkId = w.id;
  STATE.loupeNearby = nearbyIds.length ? nearbyIds.slice(0, 6) : [w.id];
  selectWorkOnAtlas(w.id, { direct: true });
  renderMapLoupe("mapLoupeSlot");
  if (STATE.mapExpanded) renderExpandedMap();
}

function parseColorRgb(str, fb = [15, 26, 43]) {
  const s = String(str || "").trim();
  if (!s) return fb;
  if (s.startsWith("#")) {
    let h = s.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (h.length >= 6) {
      const n = parseInt(h.slice(0, 6), 16);
      if (!isNaN(n)) return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
  }
  const m = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return fb;
}
function mixRgb(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k)
  ];
}
const rgbCss = (c, a = 1) => a >= 0.999 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(2)})`;
const rgbLum = c => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;

const PLAN_CONTROLLERS = new Map();

/* === 60fps OFFSCREEN 2x HILLSHADE + REFINED CONTOUR RASTER CACHE (v48) === */
const PLAN_TERRAIN_CACHE = { key: "", url: "" };

const PEAK_LABEL_ANCHORS = {
  math: { dx: 0,  dyTitle: -9.5,  dySub: -20.5, anchor: "middle" },
  life: { dx: 0,  dyTitle: -9.5,  dySub: -20.5, anchor: "middle" },
  lang: { dx: 0,  dyTitle: -9.5,  dySub: -20.5, anchor: "middle" },
  hist: { dx: 0,  dyTitle: 14.0,  dySub: 23.5,  anchor: "middle" },
  art:  { dx: -6, dyTitle: 14.0,  dySub: 23.5,  anchor: "middle" },
  phil: { dx: 6,  dyTitle: 14.0,  dySub: 23.5,  anchor: "middle" }
};

function buildPlanTerrainRasterDataUrl(targetAlt, tol) {
  if (typeof document === "undefined" || typeof Path2D === "undefined") return "";
  const demVer = typeof BIRD_DEM_VERSION !== "undefined" ? BIRD_DEM_VERSION : 0;
  const key = `${STATE.style || ""}|${STATE.theme || ""}|${STATE.quietStudy ? 1 : 0}|${demVer}|${tol < 9000 ? targetAlt : -1}|${tol}`;
  if (PLAN_TERRAIN_CACHE.key === key && PLAN_TERRAIN_CACHE.url) return PLAN_TERRAIN_CACHE.url;

  try {
    const cs = getComputedStyle(document.body);
    const getVar = (name, fb) => cs.getPropertyValue(name).trim() || fb;
    const mapBgRgb = parseColorRgb(getVar("--map-bg", "#f4f1e6"), [244, 241, 230]);
    const inkRgb = parseColorRgb(getVar("--ink", "#1e1b18"), [30, 27, 24]);
    const goldRgb = parseColorRgb(getVar("--gold", "#9b7b3e"), [155, 123, 62]);
    const accentRgb = parseColorRgb(getVar("--accent", "#8b3a2b"), [139, 58, 43]);
    const accentLineRgb = parseColorRgb(getVar("--accent-line", getVar("--accent", "#8b3a2b")), accentRgb);
    const ruleRgb = parseColorRgb(getVar("--rule-strong", "#8a8275"), [138, 130, 117]);
    const isDark = rgbLum(mapBgRgb) < 0.45;
    const isLone = STATE.style === "lone-trail";

    const dpr = 2;
    const canvas = document.createElement("canvas");
    canvas.width = MAP_W * dpr;
    canvas.height = MAP_H * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.scale(dpr, dpr);

    // 1. Subtle NW-lit Swisstopo/YAMAP Hillshade + soft hypsometric tint from HEIGHT_GRID
    if (typeof HEIGHT_GRID !== "undefined" && HEIGHT_GRID && HEIGHT_GRID.length >= (GRID_W + 1) * (GRID_H + 1)) {
      const gw = GRID_W + 1, gh = GRID_H + 1;
      const hCan = document.createElement("canvas");
      hCan.width = gw;
      hCan.height = gh;
      const hCtx = hCan.getContext("2d");
      if (hCtx) {
        const img = hCtx.createImageData(gw, gh);
        const data = img.data;
        const Lx = -0.58, Ly = -0.58, Lz = 0.57;
        const hiCol = isDark ? [245, 238, 220] : [255, 253, 246];
        const shCol = isDark ? [4, 7, 12] : inkRgb;

        for (let gy = 0; gy < gh; gy++) {
          const gyU = gy > 0 ? gy - 1 : 0;
          const gyD = gy < GRID_H ? gy + 1 : GRID_H;
          for (let gx = 0; gx < gw; gx++) {
            const idx = gy * gw + gx;
            const h = HEIGHT_GRID[idx];
            const p = idx * 4;
            if (h <= 10) {
              data[p + 3] = 0;
              continue;
            }
            const gxL = gx > 0 ? gx - 1 : 0;
            const gxR = gx < GRID_W ? gx + 1 : GRID_W;
            const hx = (HEIGHT_GRID[gy * gw + gxR] - HEIGHT_GRID[gy * gw + gxL]) * 0.5;
            const hy = (HEIGHT_GRID[gyD * gw + gx] - HEIGHT_GRID[gyU * gw + gx]) * 0.5;
            const zScale = 1 / 128;
            let nx = -hx * zScale, ny = -hy * zScale, nz = 1.0;
            const invLen = 1 / Math.hypot(nx, ny, nz);
            nx *= invLen; ny *= invLen; nz *= invLen;

            const shade = (nx * Lx + ny * Ly + nz * Lz) - 0.57;
            const fade = Math.min(1, (h - 10) / 140);
            const elevT = Math.min(1, h / 2457);

            // Base gentle hypsometric wash blended with NW illumination
            let r = accentRgb[0] * 0.45 + goldRgb[0] * 0.55;
            let g = accentRgb[1] * 0.45 + goldRgb[1] * 0.55;
            let b = accentRgb[2] * 0.45 + goldRgb[2] * 0.55;
            let a = (0.025 + elevT * 0.055) * fade;

            if (shade < -0.01) {
              const st = Math.min(1, (-shade) * 2.1);
              r = r * (1 - st) + shCol[0] * st;
              g = g * (1 - st) + shCol[1] * st;
              b = b * (1 - st) + shCol[2] * st;
              a = Math.min(isDark ? 0.24 : 0.16, a + st * (isDark ? 0.17 : 0.12) * fade);
            } else if (shade > 0.02) {
              const lt = Math.min(1, shade * 1.9);
              r = r * (1 - lt) + hiCol[0] * lt;
              g = g * (1 - lt) + hiCol[1] * lt;
              b = b * (1 - lt) + hiCol[2] * lt;
              a = Math.min(0.14, a + lt * 0.08 * fade);
            }

            data[p] = Math.round(r);
            data[p + 1] = Math.round(g);
            data[p + 2] = Math.round(b);
            data[p + 3] = Math.round(a * 255);
          }
        }
        hCtx.putImageData(img, 0, 0);
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(hCan, MAP_PAD_X, MAP_PAD_Y, MAP_W - MAP_PAD_X * 2, MAP_H - MAP_PAD_Y * 2);
        ctx.restore();
      }
    }

    // 2. Subtle survey grid crosshairs (cartographic registration ticks)
    ctx.save();
    ctx.strokeStyle = rgbCss(ruleRgb, isDark ? 0.24 : 0.28);
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    for (let gx = 92; gx < MAP_W - 40; gx += 92) {
      for (let gy = 90; gy < MAP_H - 40; gy += 90) {
        ctx.moveTo(gx - 3.2, gy); ctx.lineTo(gx + 3.2, gy);
        ctx.moveTo(gx, gy - 3.2); ctx.lineTo(gx, gy + 3.2);
      }
    }
    ctx.stroke();

    // Style-specific subtle architectural frame accents
    if (STATE.arch === "drafting-sf") {
      ctx.strokeStyle = rgbCss(accentRgb, 0.28);
      ctx.lineWidth = 0.65;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(MAP_W * 0.52, MAP_H * 0.48, 142, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (isLone) {
      ctx.strokeStyle = rgbCss(inkRgb, 0.34);
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(16, 28); ctx.lineTo(16, 16); ctx.lineTo(28, 16);
      ctx.moveTo(MAP_W - 28, 16); ctx.lineTo(MAP_W - 16, 16); ctx.lineTo(MAP_W - 16, 28);
      ctx.moveTo(16, MAP_H - 28); ctx.lineTo(16, MAP_H - 16); ctx.lineTo(28, MAP_H - 16);
      ctx.moveTo(MAP_W - 28, MAP_H - 16); ctx.lineTo(MAP_W - 16, MAP_H - 16); ctx.lineTo(MAP_W - 16, MAP_H - 28);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Refined, low-contrast contour lines (Figure-Ground: terrain recedes so trails & pins lead)
    let dBaseMinor = "", dBaseIndex = "", dBandMinor = "", dBandIndex = "", dExact = "";
    for (let i = 0; i < CONTOUR_LEVELS.length; i++) {
      const c = CONTOUR_LEVELS[i];
      if (!c.d) continue;
      const exact = tol < 9000 && Math.abs(c.alt - targetAlt) <= 25;
      const inB = tol < 9000 && Math.abs(c.alt - targetAlt) <= tol;
      if (exact) dExact += c.d;
      else if (inB) { if (c.isIndex) dBandIndex += c.d; else dBandMinor += c.d; }
      else { if (c.isIndex) dBaseIndex += c.d; else dBaseMinor += c.d; }
    }

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const strokePath = (d, color, width) => {
      if (!d) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke(new Path2D(d));
    };

    strokePath(dBaseMinor, rgbCss(ruleRgb, isLone ? 0.28 : 0.24), 0.52);
    strokePath(dBaseIndex, rgbCss(isLone ? inkRgb : goldRgb, isLone ? 0.46 : 0.50), 1.02);
    strokePath(dBandMinor, rgbCss(accentLineRgb, 0.38), 0.72);
    strokePath(dBandIndex, rgbCss(accentLineRgb, 0.56), 1.15);
    if (dExact) {
      strokePath(dExact, rgbCss(accentRgb, 0.16), 3.4);
      strokePath(dExact, rgbCss(accentRgb, 0.86), 1.45);
    }

    const url = canvas.toDataURL("image/png");
    PLAN_TERRAIN_CACHE.key = key;
    PLAN_TERRAIN_CACHE.url = url;
    return url;
  } catch {
    return "";
  }
}

function smoothPlanZoom(factor, targetWrapId) {
  const keys = targetWrapId ? [targetWrapId] : Array.from(PLAN_CONTROLLERS.keys());
  let handled = false;
  keys.forEach(k => {
    const c = PLAN_CONTROLLERS.get(k);
    if (c && c.svg && document.body.contains(c.svg)) {
      c.zoomBy(factor);
      handled = true;
    }
  });
  return handled;
}

function resetPlanViewSmooth(targetWrapId) {
  const keys = targetWrapId ? [targetWrapId] : Array.from(PLAN_CONTROLLERS.keys());
  let handled = false;
  keys.forEach(k => {
    const c = PLAN_CONTROLLERS.get(k);
    if (c && c.svg && document.body.contains(c.svg)) {
      c.resetView();
      handled = true;
    }
  });
  return handled;
}

/* === SHARED CLUSTERING & SNAP COORDINATE RESOLVER (aligns v35 2.35x boundary with trails) === */
function computePlanClusterState(pool, activeWork, zoom) {
  const pinMode = getMapPinMode();
  const poolSet = new Set((pool || []).map(x => x.id));
  const activeId = activeWork?.id || "";
  const loupeId = STATE.loupeWorkId || "";
  const focusRidge = STATE.ridgeFocus || "";
  const works = filterWorksForPinMode(STATE.works || [], pool, activeWork);
  const z = Math.max(1.0, Number(zoom) || 1.0);
  const useCluster = pinMode === "std" && works.length >= 26 && z < 2.35;
  const clusterR = Math.max(10, 22 / z);

  const coordMap = new Map(); // workId -> { x, y, clusterKey }
  if (!useCluster) {
    for (let i = 0; i < works.length; i++) {
      const w = works[i];
      coordMap.set(w.id, { x: Number(w.x) || 0, y: Number(w.y) || 0, clusterKey: `w:${w.id}` });
    }
    return { pinMode, poolSet, activeId, loupeId, focusRidge, works, useCluster: false, clusters: [], standalone: [], coordMap };
  }

  const standalone = [];
  const candidates = [];
  for (let i = 0; i < works.length; i++) {
    const w = works[i];
    const isAct = activeId === w.id || loupeId === w.id;
    const isSpecial = isAct || w.pinned || (w.camp && w.camp.active) || w.nodeRole === "ref";
    if (isSpecial) {
      standalone.push({ w, isAct });
      coordMap.set(w.id, { x: Number(w.x) || 0, y: Number(w.y) || 0, clusterKey: `w:${w.id}` });
    } else {
      candidates.push(w);
    }
  }

  const clusters = [];
  for (let i = 0; i < candidates.length; i++) {
    const w = candidates[i];
    const wx = Number(w.x) || 0, wy = Number(w.y) || 0;
    const ridgeMatch = !focusRidge || w.domain === focusRidge;
    let joined = false;
    for (let c = 0; c < clusters.length; c++) {
      const cl = clusters[c];
      if (cl.ridgeMatch !== ridgeMatch) continue;
      if (Math.hypot(cl.cx - wx, cl.cy - wy) <= clusterR) {
        const n = cl.items.length;
        cl.cx = (cl.cx * n + wx) / (n + 1);
        cl.cy = (cl.cy * n + wy) / (n + 1);
        cl.items.push(w);
        if (poolSet.has(w.id)) cl.inPoolCount++;
        joined = true;
        break;
      }
    }
    if (!joined) {
      clusters.push({ cx: wx, cy: wy, ridgeMatch, items: [w], inPoolCount: poolSet.has(w.id) ? 1 : 0 });
    }
  }

  for (let c = 0; c < clusters.length; c++) {
    const cl = clusters[c];
    if (cl.items.length === 1) {
      const w = cl.items[0];
      coordMap.set(w.id, { x: Number(w.x) || 0, y: Number(w.y) || 0, clusterKey: `w:${w.id}` });
    } else {
      const ck = `c:${c}`;
      for (let j = 0; j < cl.items.length; j++) {
        coordMap.set(cl.items[j].id, { x: cl.cx, y: cl.cy, clusterKey: ck });
      }
    }
  }

  return { pinMode, poolSet, activeId, loupeId, focusRidge, works, useCluster: true, clusters, standalone, coordMap };
}

function isWorkDone(w) {
  const st = normalizeStatus(w?.status);
  return st === "踏破済" || st === "殿堂";
}

function resolvePrereqWorks(w, byId, byTitle) {
  const raw = w?.prereqs;
  if (!raw) return [];
  const arr = Array.isArray(raw) ? raw : String(raw).split(/[,、;\n]/);
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    if (!item) continue;
    const key = typeof item === "object" ? (item.id || item.workId || item.title || "") : String(item).trim();
    if (!key) continue;
    const hit = byId.get(key) || byTitle.get(key.toLowerCase());
    if (hit && hit.id !== w.id) out.push(hit);
  }
  return out;
}

function computeQuadCurve(x1, y1, x2, y2, curveRatio = 0.13) {
  const dx = x2 - x1, dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return { d: `M${x1.toFixed(1)},${y1.toFixed(1)} L${x2.toFixed(1)},${y2.toFixed(1)}`, midX: (x1 + x2) * 0.5, midY: (y1 + y2) * 0.5, dist };
  const mx = (x1 + x2) * 0.5, my = (y1 + y2) * 0.5;
  let nx = -dy / dist, ny = dx / dist;
  const centerX = MAP_W * 0.5, centerY = MAP_H * 0.5;
  const toOutX = mx - centerX, toOutY = my - centerY;
  if (nx * toOutX + ny * toOutY < 0) { nx = -nx; ny = -ny; }
  const offset = Math.min(34, dist * curveRatio);
  const cx = mx + nx * offset, cy = my + ny * offset;
  const qMidX = 0.25 * x1 + 0.5 * cx + 0.25 * x2;
  const qMidY = 0.25 * y1 + 0.5 * cy + 0.25 * y2;
  return {
    d: `M${x1.toFixed(1)},${y1.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`,
    midX: qMidX,
    midY: qMidY,
    dist
  };
}

function buildPlanTrailData(clusterState, zoom) {
  const layers = getMapLayers();
  if (!layers.trails) return { html: "", routeLabels: [], junctionIds: new Set() };

  const allWorks = STATE.works || [];
  if (allWorks.length < 2) return { html: "", routeLabels: [], junctionIds: new Set() };

  const lod = getPlanLod(zoom);
  const z = Math.max(1.0, Number(zoom) || 1.0);
  const scaleInv = Math.max(0.56, Math.min(1.0, 1 / Math.sqrt(z)));
  const focusId = clusterState.loupeId || clusterState.activeId || "";
  const focusRidge = clusterState.focusRidge || "";
  const byId = new Map();
  const byTitle = new Map();
  for (let i = 0; i < allWorks.length; i++) {
    const w = allWorks[i];
    byId.set(w.id, w);
    if (w.title) byTitle.set(String(w.title).trim().toLowerCase(), w);
  }

  const focusWork = focusId ? byId.get(focusId) : null;
  const focusQSet = new Set(Array.isArray(focusWork?.questionIds) ? focusWork.questionIds : []);
  const hasFocus = !!(focusWork || focusRidge);

  const coordFor = w => {
    const snapped = clusterState.coordMap.get(w.id);
    if (snapped) return snapped;
    return { x: Number(w.x) || 0, y: Number(w.y) || 0, clusterKey: `w:${w.id}` };
  };

  const edgeMap = new Map();
  const degreeMap = new Map();
  const bumpDeg = id => degreeMap.set(id, (degreeMap.get(id) || 0) + 1);

  const addEdge = (a, b, meta) => {
    if (!a || !b || a.id === b.id) return;
    const ca = coordFor(a), cb = coordFor(b);
    if (ca.clusterKey === cb.clusterKey) return;
    const dist = Math.hypot(cb.x - ca.x, cb.y - ca.y);
    if (dist < 4) return;
    const k = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
    const prev = edgeMap.get(k);
    const prio = meta.kind === "detour" ? 4 : meta.kind === "prereq" ? 3 : meta.kind === "question" ? 2 : 1;
    if (prev && prev.prio > prio) {
      if (meta.unreadPrereq) prev.unreadPrereq = true;
      return;
    }
    const altA = Number(a.altitude) || 0, altB = Number(b.altitude) || 0;
    const dz = Math.abs(altB - altA);
    const climbsRight = altB >= altA ? (cb.x >= ca.x) : (ca.x >= cb.x);
    const bothDone = isWorkDone(a) && isWorkDone(b);
    const revisit = Math.max(Number(a.revisitCount) || 0, Number(b.revisitCount) || 0);
    const isFocusedEdge = !hasFocus
      || a.id === focusId || b.id === focusId
      || (meta.qId && focusQSet.has(meta.qId))
      || (!focusWork && focusRidge && a.domain === focusRidge && b.domain === focusRidge);

    edgeMap.set(k, {
      a, b, ca, cb, dz, climbsRight, bothDone, revisit,
      kind: meta.kind,
      qId: meta.qId || "",
      unreadPrereq: !!meta.unreadPrereq || (prev ? prev.unreadPrereq : false),
      prio,
      isFocused: isFocusedEdge
    });
  };

  // 1. Explicit Detours (detourOf -> only when parent exists AND parent.camp.active === true)
  for (let i = 0; i < allWorks.length; i++) {
    const w = allWorks[i];
    if (!w.detourOf) continue;
    const parent = byId.get(w.detourOf);
    if (parent && parent.camp && parent.camp.active) {
      addEdge(parent, w, { kind: "detour" });
    }
  }

  // 2. Explicit Prerequisites (prereqs)
  for (let i = 0; i < allWorks.length; i++) {
    const w = allWorks[i];
    const pres = resolvePrereqWorks(w, byId, byTitle);
    for (let j = 0; j < pres.length; j++) {
      const pre = pres[j];
      addEdge(pre, w, { kind: "prereq", unreadPrereq: !isWorkDone(pre) && !isWorkDone(w) });
    }
  }

  // 3. Sparse Question Chains (sorted ascending by altitude; connect adjacent only)
  const qBuckets = new Map();
  const hasQuestionSet = new Set();
  for (let i = 0; i < allWorks.length; i++) {
    const w = allWorks[i];
    const qids = Array.isArray(w.questionIds) ? w.questionIds : [];
    for (let j = 0; j < qids.length; j++) {
      const qid = qids[j];
      if (!qid) continue;
      hasQuestionSet.add(w.id);
      if (!qBuckets.has(qid)) qBuckets.set(qid, []);
      qBuckets.get(qid).push(w);
    }
  }
  qBuckets.forEach((list, qid) => {
    if (list.length < 2) return;
    list.sort((x, y) => (Number(x.altitude) || 0) - (Number(y.altitude) || 0));
    for (let i = 0; i < list.length - 1; i++) {
      addEdge(list[i], list[i + 1], { kind: "question", qId: qid });
    }
  });

  // 4. Domain fallback chains: ONLY for works without a question, or when ridgeFocus is active
  const dBuckets = new Map();
  for (let i = 0; i < allWorks.length; i++) {
    const w = allWorks[i];
    if (!w.domain) continue;
    if (!focusRidge && hasQuestionSet.has(w.id)) continue;
    if (focusRidge && w.domain !== focusRidge) continue;
    if (!dBuckets.has(w.domain)) dBuckets.set(w.domain, []);
    dBuckets.get(w.domain).push(w);
  }
  dBuckets.forEach(list => {
    if (list.length < 2) return;
    list.sort((x, y) => (Number(x.altitude) || 0) - (Number(y.altitude) || 0));
    for (let i = 0; i < list.length - 1; i++) {
      addEdge(list[i], list[i + 1], { kind: "domain" });
    }
  });

  let casingHtml = "";
  let trailHtml = "";
  let markHtml = "";
  const routeLabels = [];
  const edges = Array.from(edgeMap.values());
  edges.sort((x, y) => (x.isFocused ? 1 : 0) - (y.isFocused ? 1 : 0));

  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (lod === 0 && !e.bothDone && e.kind !== "detour" && e.kind !== "question" && e.kind !== "prereq" && !e.isFocused && !e.unreadPrereq) continue;

    bumpDeg(e.a.id);
    bumpDeg(e.b.id);

    const steepHazard = e.dz >= 450 && !e.bothDone && (e.isFocused || (lod === 2 && !hasFocus && edges.length <= 18));
    const isHazard = layers.hazards && (e.unreadPrereq || steepHazard);

    const curveRatio = e.kind === "detour" ? 0.23 : 0.12;
    const q = computeQuadCurve(e.ca.x, e.ca.y, e.cb.x, e.cb.y, curveRatio);
    const dimClass = hasFocus ? (e.isFocused ? " is-focused" : " is-dimmed") : "";

    // YAMAP-style paper-color casing underneath trail for clean Figure-Ground separation over contours
    const caseW = ((e.bothDone ? 3.2 : 2.6) * scaleInv).toFixed(2);
    if (!hasFocus || e.isFocused) {
      casingHtml += `<path class="map-trail trail-casing" d="${q.d}" stroke-width="${caseW}" pointer-events="none"/>`;
    }

    if (e.kind === "detour") {
      const sw = (1.25 * scaleInv).toFixed(2);
      trailHtml += `<path class="map-trail trail-detour${dimClass}" d="${q.d}" stroke-width="${sw}" pointer-events="none"/>`;
      if (lod >= 1) {
        markHtml += `<circle class="trail-detour-dot${dimClass}" cx="${q.midX.toFixed(1)}" cy="${q.midY.toFixed(1)}" r="${(2.1 * scaleInv).toFixed(2)}" pointer-events="none"/>`;
      }
      continue;
    }

    if (isHazard) {
      const sw = (1.3 * scaleInv).toFixed(2);
      trailHtml += `<path class="map-trail trail-hazard${dimClass}" d="${q.d}" stroke-width="${sw}" pointer-events="none"/>`;
      if (lod >= 1) {
        // YAMAP-style triangular hazard badge with map-bg halo + inner dot
        const hs = 4.2 * scaleInv;
        const tx = q.midX, ty = q.midY;
        markHtml += `<g class="trail-hazard-mark${dimClass}" pointer-events="none">` +
          `<polygon points="${tx.toFixed(1)},${(ty - hs).toFixed(1)} ${(tx + hs).toFixed(1)},${(ty + hs * 0.78).toFixed(1)} ${(tx - hs).toFixed(1)},${(ty + hs * 0.78).toFixed(1)}" fill="var(--map-bg)" stroke="var(--seal)" stroke-width="${(1.15 * scaleInv).toFixed(2)}" stroke-linejoin="round"/>` +
          `<circle cx="${tx.toFixed(1)}" cy="${(ty + hs * 0.25).toFixed(1)}" r="${(0.95 * scaleInv).toFixed(2)}" fill="var(--seal)"/>` +
          `</g>`;
      }
      if (lod === 2 && e.dz >= 450) {
        const dirTxt = e.climbsRight ? `+${Math.round(e.dz)}m ›` : `‹ +${Math.round(e.dz)}m`;
        routeLabels.push({ x: q.midX, y: q.midY - 6.2 * scaleInv, text: dirTxt, focused: e.isFocused, hazard: true });
      }
      continue;
    }

    if (e.bothDone) {
      const revBoost = Math.min(1.0, (e.revisit || 0) * 0.25);
      const sw = ((1.25 + revBoost) * scaleInv).toFixed(2);
      const op = hasFocus
        ? (e.isFocused ? Math.min(0.96, 0.80 + revBoost * 0.16) : 0.16)
        : Math.min(0.92, (lod === 0 ? 0.62 : 0.76) + revBoost * 0.18);
      trailHtml += `<path class="map-trail trail-done${dimClass}" d="${q.d}" stroke-width="${sw}" style="opacity:${op.toFixed(2)}" pointer-events="none"/>`;
    } else {
      const sw = (1.15 * scaleInv).toFixed(2);
      trailHtml += `<path class="map-trail trail-plan${dimClass}" d="${q.d}" stroke-width="${sw}" pointer-events="none"/>`;
    }

    // YAMAP-style directional elevation gain label along focused/detailed segments (LOD 2, dist >= 34)
    if (lod === 2 && q.dist >= 34 && e.dz >= 100 && (!hasFocus || e.isFocused)) {
      const dirTxt = e.climbsRight ? `+${Math.round(e.dz)}m ›` : `‹ +${Math.round(e.dz)}m`;
      routeLabels.push({ x: q.midX, y: q.midY - 4.2 * scaleInv, text: dirTxt, focused: e.isFocused, hazard: false });
    }
  }

  // Junction nodes (degree >= 2) get YAMAP-style double-ring clarity at LOD >= 1
  const junctionIds = new Set();
  if (lod >= 1) {
    degreeMap.forEach((deg, id) => { if (deg >= 2) junctionIds.add(id); });
  }

  return { html: casingHtml + trailHtml + markHtml, routeLabels, junctionIds };
}

function buildPlanPinLayerHtml(pool, activeWork, zoom, precomputedState = null, junctionIds = null) {
  const st = precomputedState || computePlanClusterState(pool, activeWork, zoom);
  if (st.pinMode === "none") return "";

  const layers = getMapLayers();
  const lod = getPlanLod(zoom);
  const z = Math.max(1.0, Number(zoom) || 1.0);
  const scaleInv = Math.max(0.58, Math.min(1.0, 1 / Math.sqrt(z)));
  const showSymbols = !!layers.camps && (lod >= 1);
  const jSet = junctionIds || new Set();

  if (!st.useCluster) {
    let out = "";
    for (let i = 0; i < st.works.length; i++) {
      const w = st.works[i];
      const isAct = st.activeId === w.id || st.loupeId === w.id;
      const showSym = showSymbols || (!!layers.camps && (isAct || (w.camp && w.camp.active)));
      out += renderPlotDot(w.x, w.y, w, isAct, st.poolSet.has(w.id), "data-map-work", {
        scaleInv,
        showSymbols: showSym,
        isJunction: jSet.has(w.id)
      });
    }
    return out;
  }

  let out = "";
  for (let c = 0; c < st.clusters.length; c++) {
    const cl = st.clusters[c];
    if (cl.items.length === 1) {
      const w = cl.items[0];
      out += renderPlotDot(w.x, w.y, w, false, st.poolSet.has(w.id), "data-map-work", {
        scaleInv,
        showSymbols,
        isJunction: jSet.has(w.id)
      });
      continue;
    }
    const dimmed = !cl.ridgeMatch;
    const count = cl.items.length;
    const r = (7.2 + Math.min(4.8, Math.log2(count) * 1.9)) * scaleInv;
    const ringCol = cl.inPoolCount > 0 ? "var(--accent)" : "var(--gold)";
    const idsAttr = cl.items.map(x => x.id).join(",");
    const minAlt = Math.min(...cl.items.map(x => Number(x.altitude) || 0));
    const maxAlt = Math.max(...cl.items.map(x => Number(x.altitude) || 0));
    const fSize = (count >= 10 ? 7.6 : 8.4) * scaleInv;
    out += `<g class="map-cluster-pin" opacity="${dimmed ? 0.24 : 0.96}" style="cursor:pointer" data-map-cluster="${esc(idsAttr)}" data-cluster-alt="${minAlt}-${maxAlt}">` +
      `<circle cx="${cl.cx.toFixed(1)}" cy="${cl.cy.toFixed(1)}" r="${(r + 2.4 * scaleInv).toFixed(1)}" fill="none" stroke="${ringCol}" stroke-width="${(0.85 * scaleInv).toFixed(2)}" stroke-dasharray="2.4,1.8" opacity=".75" pointer-events="none"/>` +
      `<circle cx="${cl.cx.toFixed(1)}" cy="${cl.cy.toFixed(1)}" r="${r.toFixed(1)}" fill="var(--map-bg)" stroke="${ringCol}" stroke-width="${(1.55 * scaleInv).toFixed(2)}" pointer-events="none"/>` +
      `<text x="${cl.cx.toFixed(1)}" y="${(cl.cy + fSize * 0.36).toFixed(1)}" text-anchor="middle" fill="var(--ink)" font-size="${fSize.toFixed(1)}" font-weight="700" font-family="var(--font-mono)" pointer-events="none">${count}</text>` +
      `<circle cx="${cl.cx.toFixed(1)}" cy="${cl.cy.toFixed(1)}" r="${Math.max(15, r + 6).toFixed(1)}" fill="transparent" data-map-cluster="${esc(idsAttr)}" data-cluster-alt="${minAlt}-${maxAlt}"/>` +
      `</g>`;
  }

  for (let i = 0; i < st.standalone.length; i++) {
    const { w, isAct } = st.standalone[i];
    const showSym = !!layers.camps && (lod >= 1 || isAct || (w.camp && w.camp.active));
    out += renderPlotDot(w.x, w.y, w, isAct, st.poolSet.has(w.id), "data-map-work", {
      scaleInv,
      showSymbols: showSym,
      isJunction: jSet.has(w.id)
    });
  }
  return out;
}

/* === LOD 2 COLLISION-AVOIDED LABELS (Short titles + BC retreat tags + YAMAP-style directional +Δzm) === */
function buildPlanLabelLayerHtml(clusterState, zoom, routeLabels = []) {
  const layers = getMapLayers();
  const lod = getPlanLod(zoom);
  if (lod < 2 || !layers.labels || clusterState.pinMode === "none") return "";

  const z = Math.max(2.35, Number(zoom) || 2.35);
  const scaleInv = Math.max(0.42, Math.min(0.68, 1.35 / z));
  const fSize = 8.4 * scaleInv;
  const subSize = 7.0 * scaleInv;
  const placed = [];

  const overlaps = (x1, y1, x2, y2) => {
    for (let i = 0; i < placed.length; i++) {
      const b = placed[i];
      if (x1 < b.x2 && x2 > b.x1 && y1 < b.y2 && y2 > b.y1) return true;
    }
    return false;
  };
  const reserve = (x1, y1, x2, y2) => placed.push({ x1, y1, x2, y2 });

  PARNASSUS_PEAKS.forEach(p => {
    const mp = normToMap(p.nx, p.ny);
    reserve(mp.x - 28, mp.y - 16, mp.x + 28, mp.y + 18);
  });

  const ranked = clusterState.works.slice().sort((a, b) => {
    const score = w => {
      let s = 0;
      if (w.id === clusterState.activeId || w.id === clusterState.loupeId) s += 100;
      if (w.camp && w.camp.active) s += 60;
      if (w.pinned) s += 40;
      if (w.nodeRole === "ref") s += 30;
      if (clusterState.poolSet.has(w.id)) s += 15;
      if (!clusterState.focusRidge || w.domain === clusterState.focusRidge) s += 10;
      return s;
    };
    return score(b) - score(a);
  });

  let out = "";
  let count = 0;
  const MAX_LABELS = 30;
  for (let i = 0; i < ranked.length && count < MAX_LABELS; i++) {
    const w = ranked[i];
    const ridgeMatch = !clusterState.focusRidge || w.domain === clusterState.focusRidge;
    const isAct = w.id === clusterState.activeId || w.id === clusterState.loupeId;
    if (!ridgeMatch && !isAct) continue;

    const wx = Number(w.x) || 0, wy = Number(w.y) || 0;
    const rawTitle = String(w.title || "").trim();
    const shortTitle = rawTitle.length > 12 ? rawTitle.slice(0, 11) + "…" : rawTitle;
    const hasBcNote = !!(layers.camps && w.camp && w.camp.active);
    const bcLine = hasBcNote ? (`BC ${w.camp.spot ? String(w.camp.spot).slice(0, 10) : "設営"}`) : "";

    const estW = Math.max(shortTitle.length * fSize * 0.85, bcLine.length * subSize * 0.72) + 4;
    const lx = wx + 7 * scaleInv;
    const ly = wy + 2.5 * scaleInv;
    const bx1 = lx - 2, by1 = ly - fSize, bx2 = lx + estW, by2 = ly + (hasBcNote ? subSize + 3 : 2);

    if (!isAct && overlaps(bx1, by1, bx2, by2)) continue;
    reserve(bx1, by1, bx2, by2);
    count++;

    out += `<g class="map-lod-label${isAct ? " is-active" : ""}" pointer-events="none">` +
      `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="${fSize.toFixed(2)}">${esc(shortTitle)}</text>` +
      (hasBcNote ? `<text class="map-lod-bc-tag" x="${lx.toFixed(1)}" y="${(ly + subSize + 1.8 * scaleInv).toFixed(1)}" font-size="${subSize.toFixed(2)}">${esc(bcLine)}</text>` : "") +
      `</g>`;
  }

  // YAMAP-style directional elevation tags (+Δzm ›) along trail segments
  if (routeLabels.length) {
    for (let i = 0; i < routeLabels.length; i++) {
      const h = routeLabels[i];
      if (h.hazard && !layers.hazards) continue;
      const estW = h.text.length * subSize * 0.72 + 4;
      const bx1 = h.x - estW * 0.5, by1 = h.y - subSize, bx2 = h.x + estW * 0.5, by2 = h.y + 2;
      if (overlaps(bx1, by1, bx2, by2)) continue;
      reserve(bx1, by1, bx2, by2);
      const cls = h.hazard
        ? `map-lod-hazard-tag${h.focused ? " is-focused" : ""}`
        : `map-lod-route-tag${h.focused ? " is-focused" : ""}`;
      out += `<text class="${cls}" x="${h.x.toFixed(1)}" y="${h.y.toFixed(1)}" text-anchor="middle" font-size="${subSize.toFixed(2)}" pointer-events="none">${esc(h.text)}</text>`;
    }
  }

  return out;
}

function renderPlanMap(pool, activeWork, targetWrapId = "planSvgWrap", svgId = "planMapSvg") {
  const wrap = $(targetWrapId); if (!wrap) return;
  const tol = STATE.bandTol, targetAlt = STATE.altitude;
  const layers = getMapLayers();
  const initialLod = getPlanLod(STATE.mapZoom);

  const baseVw = MAP_W * 1.18, baseVh = MAP_H * 1.18;
  const vw = baseVw / STATE.mapZoom, vh = baseVh / STATE.mapZoom;
  const minVx = -(baseVw - MAP_W) * 0.5 - 30, maxVx = MAP_W - vw + (baseVw - MAP_W) * 0.5 + 30;
  const minVy = -(baseVh - MAP_H) * 0.5 - 24, maxVy = MAP_H - vh + (baseVh - MAP_H) * 0.5 + 24;
  const vx = Math.max(minVx, Math.min(maxVx, (MAP_W - vw) * 0.5 + STATE.mapPanX));
  const vy = Math.max(minVy, Math.min(maxVy, (MAP_H - vh) * 0.5 + STATE.mapPanY));

  const clusterState = computePlanClusterState(pool, activeWork, STATE.mapZoom);
  const trailData = buildPlanTrailData(clusterState, STATE.mapZoom);
  const pinHtml = buildPlanPinLayerHtml(pool, activeWork, STATE.mapZoom, clusterState, trailData.junctionIds);
  const labelHtml = buildPlanLabelLayerHtml(clusterState, STATE.mapZoom, trailData.routeLabels);

  let svg = `<svg class="map-svg plan-svg" id="${svgId}" data-lod="${initialLod}" viewBox="${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}" preserveAspectRatio="xMidYMid meet">`;

  // Layer 1: Terrain (60fps 2x offscreen Canvas Hillshade + refined low-contrast contours; SVG fallback if unavailable)
  const terrainRasterUrl = buildPlanTerrainRasterDataUrl(targetAlt, tol);
  svg += `<g id="${svgId}_terrain"${layers.contours ? "" : ' style="display:none"'}>`;
  if (terrainRasterUrl) {
    svg += `<image id="${svgId}_terrain_img" href="${terrainRasterUrl}" x="0" y="0" width="${MAP_W}" height="${MAP_H}" preserveAspectRatio="none" pointer-events="none"/>`;
  } else {
    let hypsoEven = "", hypsoOdd = "";
    for (let i = 0; i < HYPSO_BANDS.length; i++) {
      if (i % 2 === 0) hypsoEven += HYPSO_BANDS[i].d;
      else hypsoOdd += HYPSO_BANDS[i].d;
    }
    if (hypsoEven) svg += `<path d="${hypsoEven}" fill="var(--accent)" fill-rule="nonzero" opacity="0.045" pointer-events="none"/>`;
    if (hypsoOdd) svg += `<path d="${hypsoOdd}" fill="var(--ink)" fill-rule="nonzero" opacity="0.035" pointer-events="none"/>`;
    let dBaseMinor = "", dBaseIndex = "", dBandMinor = "", dBandIndex = "", dExact = "";
    for (let i = 0; i < CONTOUR_LEVELS.length; i++) {
      const c = CONTOUR_LEVELS[i];
      if (!c.d) continue;
      const exact = tol < 9000 && Math.abs(c.alt - targetAlt) <= 25;
      const inB = tol < 9000 && Math.abs(c.alt - targetAlt) <= tol;
      if (exact) dExact += c.d;
      else if (inB) { if (c.isIndex) dBandIndex += c.d; else dBandMinor += c.d; }
      else { if (c.isIndex) dBaseIndex += c.d; else dBaseMinor += c.d; }
    }
    if (dBaseMinor) svg += `<path d="${dBaseMinor}" fill="none" stroke="var(--rule-strong)" stroke-width="0.5" opacity="0.24" pointer-events="none"/>`;
    if (dBaseIndex) svg += `<path d="${dBaseIndex}" fill="none" stroke="var(--gold)" stroke-width="1.0" opacity="0.50" pointer-events="none"/>`;
    if (dBandMinor) svg += `<path d="${dBandMinor}" fill="none" stroke="var(--accent-line)" stroke-width="0.7" opacity="0.38" pointer-events="none"/>`;
    if (dBandIndex) svg += `<path d="${dBandIndex}" fill="none" stroke="var(--accent-line)" stroke-width="1.15" opacity="0.56" pointer-events="none"/>`;
    if (dExact) svg += `<path d="${dExact}" fill="none" stroke="var(--accent)" stroke-width="1.5" opacity="0.86" pointer-events="none"/>`;
  }
  svg += `</g>`;

  // Layer 2: Topographic Trails (paper casing + completed solid, planned dashed, detour curves, steep hazards)
  svg += `<g id="${svgId}_trails">${trailData.html}</g>`;

  // Layer 3: Book Pins, Junction Rings, Cartographic Symbols (BC/Ref) & Zoom-Adaptive Clusters
  svg += `<g id="${svgId}_pins">${pinHtml}</g>`;

  // Layer 4: LOD 2 Collision-Avoided Labels (short titles, BC tags, directional +Δzm)
  svg += `<g id="${svgId}_labels">${labelHtml}</g>`;

  // Layer 5: All 6 Peaks with non-overlapping cartographic anchors & LOD-progressive sublabels
  const haloStyle = 'paint-order:stroke;stroke:var(--map-bg);stroke-width:4px;stroke-linejoin:round';
  svg += `<g id="${svgId}_peaks" pointer-events="none">`;
  PARNASSUS_PEAKS.forEach(p => {
    const mp = normToMap(p.nx, p.ny), px = mp.x, py = mp.y, dim = STATE.ridgeFocus && STATE.ridgeFocus !== p.id;
    const anc = PEAK_LABEL_ANCHORS[p.id] || { dx: 0, dyTitle: -9.5, dySub: 14.5, anchor: "middle" };
    const tx = px + anc.dx;
    svg += `<g opacity="${dim ? 0.42 : 1}">
      <polygon points="${px.toFixed(1)},${(py-5.2).toFixed(1)} ${(px-4.8).toFixed(1)},${(py+3.4).toFixed(1)} ${(px+4.8).toFixed(1)},${(py+3.4).toFixed(1)}" fill="var(--map-bg)" stroke="var(--gold)" stroke-width="1.25"/>
      <circle cx="${px.toFixed(1)}" cy="${(py+0.4).toFixed(1)}" r="1.15" fill="var(--gold)"/>
      <text class="peak-title" x="${tx.toFixed(1)}" y="${(py+anc.dyTitle).toFixed(1)}" text-anchor="${anc.anchor}" fill="var(--ink)" font-size="9.8" font-weight="600" style="${haloStyle}">${esc(p.name)}</text>
      <text class="peak-sub" x="${tx.toFixed(1)}" y="${(py+anc.dySub).toFixed(1)}" text-anchor="${anc.anchor}" fill="var(--ink-soft)" font-size="7.8" font-family="var(--font-mono)" style="${haloStyle}">${esc(p.disc)} · ${p.maxAlt}m</text>
    </g>`;
  });
  svg += `</g></svg>`;
  wrap.innerHTML = svg;

  const prevCtrl = PLAN_CONTROLLERS.get(targetWrapId);
  if (prevCtrl?.raf) { cancelAnimationFrame(prevCtrl.raf); prevCtrl.raf = 0; }
  if (prevCtrl?.refreshTimer) { clearTimeout(prevCtrl.refreshTimer); prevCtrl.refreshTimer = 0; }
  if (prevCtrl?.docCloseHandler) {
    document.removeEventListener("pointerdown", prevCtrl.docCloseHandler);
  }

  // Compact archival vernier layer HUD (top-right of 2D plan map, 8px spacing rhythm, zero native blue inputs)
  const layerHud = document.createElement("div");
  layerHud.className = "map-layer-hud";
  layerHud.setAttribute("aria-label", "地図レイヤー切替");
  layerHud.innerHTML =
    `<button type="button" class="mlh-btn" data-mlh-toggle="1" aria-expanded="false" title="地図レイヤー切替（等高線・軌跡・記号・急登・ラベル）">▤ 層</button>` +
    `<div class="map-layer-popover" role="dialog" aria-label="表示レイヤー設定">` +
      `<div class="mlp-head"><span>測量レイヤー</span><span class="mlp-lod" data-mlh-lod="1">${getPlanLodLabel(initialLod)}</span></div>` +
      `<label class="mlp-row"><span class="mlp-key"><i class="mlp-sym mlp-sym-contour"></i>等高線</span><input type="checkbox" data-layer-key="contours"${layers.contours ? " checked" : ""}></label>` +
      `<label class="mlp-row"><span class="mlp-key"><i class="mlp-sym mlp-sym-trail"></i>軌跡トレイル</span><input type="checkbox" data-layer-key="trails"${layers.trails ? " checked" : ""}></label>` +
      `<label class="mlp-row"><span class="mlp-key"><i class="mlp-sym mlp-sym-camp"></i>BC・水場</span><input type="checkbox" data-layer-key="camps"${layers.camps ? " checked" : ""}></label>` +
      `<label class="mlp-row"><span class="mlp-key"><i class="mlp-sym mlp-sym-hazard"></i>急登警告</span><input type="checkbox" data-layer-key="hazards"${layers.hazards ? " checked" : ""}></label>` +
      `<label class="mlp-row"><span class="mlp-key"><i class="mlp-sym mlp-sym-label"></i>詳細ラベル</span><input type="checkbox" data-layer-key="labels"${layers.labels ? " checked" : ""}></label>` +
    `</div>`;
  wrap.appendChild(layerHud);

  // Compact archival vernier zoom & pin density HUD (bottom-right of 2D plan map)
  const hud = document.createElement("div");
  hud.className = "map-zoom-hud";
  hud.setAttribute("aria-label", "地図ズーム・点表示操作");
  hud.innerHTML =
    `<button type="button" class="mzh-readout mzh-pin-btn" data-mzh="pins" style="border-left:0;padding:0 8px;white-space:nowrap" title="点の表示数切替（非表示 / 少 / 標準 / 全表示）">点:${getMapPinModeLabel()}</button>` +
    `<button type="button" class="mzh-btn" data-mzh="out" aria-label="ズームアウト" title="縮小">−</button>` +
    `<button type="button" class="mzh-readout" data-mzh="reset" title="タップで全景リセット">${STATE.mapZoom.toFixed(1)}×</button>` +
    `<button type="button" class="mzh-btn" data-mzh="in" aria-label="ズームイン" title="拡大">＋</button>`;
  wrap.appendChild(hud);

  // Minimal bottom-left cartographic north & elevation scale legend (pointer-events: none)
  const scaleHud = document.createElement("div");
  scaleHud.className = "map-scale-hud";
  scaleHud.setAttribute("aria-hidden", "true");
  scaleHud.innerHTML =
    `<span class="msh-north"><svg width="8" height="10" viewBox="0 0 8 10" aria-hidden="true"><polygon points="4,0 8,9 4,7 0,9" fill="currentColor"/></svg>N</span>` +
    `<span class="msh-bar"><i></i><span>0–2457m</span></span>`;
  wrap.appendChild(scaleHud);

  syncAllMapPinHudButtons();
  syncAllMapLayerHuds();

  const mapEl = $(svgId);
  const tip = targetWrapId === "planSvgWrap" ? $("mapTooltip") : null;
  const readoutEl = hud.querySelector('[data-mzh="reset"]');
  const layerToggleBtn = layerHud.querySelector("[data-mlh-toggle]");
  const layerPop = layerHud.querySelector(".map-layer-popover");
  const MIN_Z = 1.0, MAX_Z = 4.5;

  const closeLayerPopover = () => {
    layerPop?.classList.remove("open");
    layerToggleBtn?.setAttribute("aria-expanded", "false");
  };
  const docCloseHandler = (ev) => {
    if (!layerHud.contains(ev.target)) closeLayerPopover();
  };
  document.addEventListener("pointerdown", docCloseHandler);

  layerHud.addEventListener("pointerdown", e => e.stopPropagation());
  layerHud.addEventListener("click", e => e.stopPropagation());
  layerToggleBtn.addEventListener("click", () => {
    const willOpen = !layerPop.classList.contains("open");
    layerPop.classList.toggle("open", willOpen);
    layerToggleBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
  });
  layerHud.querySelectorAll("input[data-layer-key]").forEach(cb => {
    cb.addEventListener("change", () => {
      setMapLayer(cb.dataset.layerKey, cb.checked);
    });
  });

  const getBounds = (z) => {
    const cw = baseVw / z, ch = baseVh / z;
    const mnX = -(baseVw - MAP_W) * 0.5 - 30;
    const mxX = MAP_W - cw + (baseVw - MAP_W) * 0.5 + 30;
    const mnY = -(baseVh - MAP_H) * 0.5 - 24;
    const mxY = MAP_H - ch + (baseVh - MAP_H) * 0.5 + 24;
    return { cw, ch, mnX, mxX, mnY, mxY };
  };

  const clampPan = (z, px, py) => {
    const b = getBounds(z);
    const rawVx = (MAP_W - b.cw) * 0.5 + px;
    const rawVy = (MAP_H - b.ch) * 0.5 + py;
    const clampedVx = Math.max(b.mnX, Math.min(b.mxX, rawVx));
    const clampedVy = Math.max(b.mnY, Math.min(b.mxY, rawVy));
    return {
      panX: clampedVx - (MAP_W - b.cw) * 0.5,
      panY: clampedVy - (MAP_H - b.ch) * 0.5,
      vx: clampedVx, vy: clampedVy, cw: b.cw, ch: b.ch
    };
  };

  const clientToSvg = (clientX, clientY) => {
    const r = mapEl.getBoundingClientRect();
    const c = clampPan(STATE.mapZoom, STATE.mapPanX, STATE.mapPanY);
    const scale = Math.min(r.width / c.cw, r.height / c.ch);
    const drawW = c.cw * scale, drawH = c.ch * scale;
    const offX = (r.width - drawW) * 0.5, offY = (r.height - drawH) * 0.5;
    const ux = Math.max(0, Math.min(1, (clientX - r.left - offX) / Math.max(1, drawW)));
    const uy = Math.max(0, Math.min(1, (clientY - r.top - offY) / Math.max(1, drawH)));
    return { x: c.vx + ux * c.cw, y: c.vy + uy * c.ch, ux, uy, scale };
  };

  let lastClusterBucket = Math.round(STATE.mapZoom * 4);
  let lastLod = initialLod;

  const bindPinTooltips = () => {
    if (!tip) return;
    wrap.querySelectorAll("[data-map-work]").forEach(el => {
      const w = getWorkById(el.dataset.mapWork);
      el.addEventListener("pointerenter", () => {
        if (!w) return;
        const extra = (w.camp && w.camp.active) ? ` · BC${w.camp.spot ? " " + esc(w.camp.spot) : ""}` : (w.nodeRole === "ref" ? " · 水場" : "");
        tip.innerHTML = `<span><strong>${esc(w.title)}</strong>（${esc(w.status)}${extra}）</span><span class="numeral" style="color:var(--gold)">${fmtAlt(w.altitude)}</span>`;
        tip.classList.add("show");
      });
      el.addEventListener("pointerleave", () => tip.classList.remove("show"));
    });
    wrap.querySelectorAll("[data-map-cluster]").forEach(el => {
      el.addEventListener("pointerenter", () => {
        const ids = String(el.dataset.mapCluster || "").split(",").filter(Boolean);
        const altRng = el.dataset.clusterAlt || "";
        tip.innerHTML = `<span><strong>${ids.length} 件の蔵書クラスター</strong>（タップで展開）</span><span class="numeral" style="color:var(--gold)">${altRng ? altRng + "m" : ""}</span>`;
        tip.classList.add("show");
      });
      el.addEventListener("pointerleave", () => tip.classList.remove("show"));
    });
  };

  const refreshDynamicLayers = () => {
    const curLayers = getMapLayers();
    const curLod = getPlanLod(STATE.mapZoom);
    mapEl.setAttribute("data-lod", String(curLod));

    const terrainGroup = $(`${svgId}_terrain`);
    if (terrainGroup) terrainGroup.style.display = curLayers.contours ? "" : "none";

    const cs = computePlanClusterState(pool, activeWork, STATE.mapZoom);
    const td = buildPlanTrailData(cs, STATE.mapZoom);

    const trailGroup = $(`${svgId}_trails`);
    if (trailGroup) trailGroup.innerHTML = td.html;

    const pinGroup = $(`${svgId}_pins`);
    if (pinGroup) pinGroup.innerHTML = buildPlanPinLayerHtml(pool, activeWork, STATE.mapZoom, cs, td.junctionIds);

    const labelGroup = $(`${svgId}_labels`);
    if (labelGroup) labelGroup.innerHTML = buildPlanLabelLayerHtml(cs, STATE.mapZoom, td.routeLabels);

    bindPinTooltips();
    syncAllMapLayerHuds();
  };

  const refreshLayersIfNeeded = () => {
    const bucket = Math.round(STATE.mapZoom * 4);
    const curLod = getPlanLod(STATE.mapZoom);
    if (curLod !== lastLod) {
      lastLod = curLod;
      lastClusterBucket = bucket;
      if (ctrl && ctrl.refreshTimer) { clearTimeout(ctrl.refreshTimer); ctrl.refreshTimer = 0; }
      refreshDynamicLayers();
      return;
    }
    if (bucket !== lastClusterBucket && ((getMapPinMode() === "std" && STATE.works.length >= 26) || curLod === 2)) {
      lastClusterBucket = bucket;
      if (ctrl) {
        if (ctrl.refreshTimer) clearTimeout(ctrl.refreshTimer);
        ctrl.refreshTimer = setTimeout(() => {
          ctrl.refreshTimer = 0;
          if (mapEl && document.body.contains(mapEl)) refreshDynamicLayers();
        }, 140);
      }
    }
  };

  const applyViewBox = () => {
    const c = clampPan(STATE.mapZoom, STATE.mapPanX, STATE.mapPanY);
    STATE.mapPanX = c.panX;
    STATE.mapPanY = c.panY;
    mapEl.setAttribute("viewBox", `${c.vx.toFixed(2)} ${c.vy.toFixed(2)} ${c.cw.toFixed(2)} ${c.ch.toFixed(2)}`);
    if (readoutEl) readoutEl.textContent = `${STATE.mapZoom.toFixed(1)}×`;
    refreshLayersIfNeeded();
  };

  const ctrl = {
    svg: mapEl,
    raf: 0,
    refreshTimer: 0,
    docCloseHandler,
    targetZoom: STATE.mapZoom,
    targetPanX: STATE.mapPanX,
    targetPanY: STATE.mapPanY,
    animating: false,
    velX: 0,
    velY: 0,
    inertiaActive: false,
    refreshPins: refreshDynamicLayers,
    refreshLayers: refreshDynamicLayers,
    startLoop() {
      if (this.raf) return;
      let lastT = performance.now();
      const tick = (now) => {
        this.raf = 0;
        const dt = Math.min(34, Math.max(8, now - lastT));
        lastT = now;
        const step = dt / 16.67;
        let cont = false;

        if (this.animating) {
          const ease = 1 - Math.pow(0.74, step);
          STATE.mapZoom += (this.targetZoom - STATE.mapZoom) * ease;
          STATE.mapPanX += (this.targetPanX - STATE.mapPanX) * ease;
          STATE.mapPanY += (this.targetPanY - STATE.mapPanY) * ease;
          if (
            Math.abs(this.targetZoom - STATE.mapZoom) < 0.004 &&
            Math.abs(this.targetPanX - STATE.mapPanX) < 0.25 &&
            Math.abs(this.targetPanY - STATE.mapPanY) < 0.25
          ) {
            STATE.mapZoom = this.targetZoom;
            STATE.mapPanX = this.targetPanX;
            STATE.mapPanY = this.targetPanY;
            this.animating = false;
          } else {
            cont = true;
          }
          applyViewBox();
        } else if (this.inertiaActive) {
          STATE.mapPanX += this.velX * step;
          STATE.mapPanY += this.velY * step;
          const decay = Math.pow(0.90, step);
          this.velX *= decay;
          this.velY *= decay;
          applyViewBox();
          if (Math.hypot(this.velX, this.velY) > 0.14) {
            cont = true;
          } else {
            this.inertiaActive = false;
            this.velX = 0; this.velY = 0;
          }
        }
        if (cont) this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    },
    zoomTo(newZoom, anchorClientX, anchorClientY, animate = true) {
      const nz = Math.max(MIN_Z, Math.min(MAX_Z, newZoom));
      let npX = STATE.mapPanX, npY = STATE.mapPanY;
      if (anchorClientX != null && anchorClientY != null) {
        const pt = clientToSvg(anchorClientX, anchorClientY);
        const nb = getBounds(nz);
        const newVx = pt.x - pt.ux * nb.cw;
        const newVy = pt.y - pt.uy * nb.ch;
        const clamped = clampPan(nz, newVx - (MAP_W - nb.cw) * 0.5, newVy - (MAP_H - nb.ch) * 0.5);
        npX = clamped.panX; npY = clamped.panY;
      } else {
        const clamped = clampPan(nz, npX, npY);
        npX = clamped.panX; npY = clamped.panY;
      }
      this.inertiaActive = false;
      if (animate) {
        this.targetZoom = nz; this.targetPanX = npX; this.targetPanY = npY;
        this.animating = true;
        this.startLoop();
      } else {
        this.animating = false;
        STATE.mapZoom = nz; STATE.mapPanX = npX; STATE.mapPanY = npY;
        this.targetZoom = nz; this.targetPanX = npX; this.targetPanY = npY;
        applyViewBox();
      }
    },
    zoomBy(factor, anchorX, anchorY) {
      const base = this.animating ? this.targetZoom : STATE.mapZoom;
      this.zoomTo(base * factor, anchorX, anchorY, true);
    },
    resetView() {
      this.inertiaActive = false;
      this.targetZoom = 1.0;
      this.targetPanX = 0;
      this.targetPanY = 0;
      this.animating = true;
      this.startLoop();
    }
  };
  PLAN_CONTROLLERS.set(targetWrapId, ctrl);

  bindPinTooltips();

  hud.addEventListener("pointerdown", e => e.stopPropagation());
  hud.addEventListener("click", e => {
    e.stopPropagation();
    const act = e.target.closest("[data-mzh]")?.dataset.mzh;
    if (act === "pins") cycleMapPinMode();
    else if (act === "in") ctrl.zoomBy(1.38);
    else if (act === "out") ctrl.zoomBy(1 / 1.38);
    else if (act === "reset") ctrl.resetView();
  });

  const pointers = new Map();
  let gestureMode = "none";
  let downX = 0, downY = 0, downTime = 0, downPinId = "", downClusterIds = "";
  let totalMoved = 0;
  let lastSingleX = 0, lastSingleY = 0, lastMoveTime = 0;
  let prevPinchDist = 0, prevMidX = 0, prevMidY = 0;

  const getPinchMetrics = () => {
    const arr = Array.from(pointers.values());
    const dx = arr[1].x - arr[0].x, dy = arr[1].y - arr[0].y;
    return {
      dist: Math.max(12, Math.hypot(dx, dy)),
      midX: (arr[0].x + arr[1].x) * 0.5,
      midY: (arr[0].y + arr[1].y) * 0.5
    };
  };

  mapEl.addEventListener("pointerdown", e => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
    closeLayerPopover();
    ctrl.inertiaActive = false;
    ctrl.animating = false;
    ctrl.velX = 0; ctrl.velY = 0;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { mapEl.setPointerCapture(e.pointerId); } catch {}

    if (pointers.size === 1) {
      gestureMode = "single";
      downX = lastSingleX = e.clientX;
      downY = lastSingleY = e.clientY;
      downTime = lastMoveTime = performance.now();
      totalMoved = 0;
      downPinId = e.target?.getAttribute?.("data-map-work") || "";
      downClusterIds = e.target?.getAttribute?.("data-map-cluster") || e.target?.closest?.("[data-map-cluster]")?.getAttribute("data-map-cluster") || "";
      mapEl.classList.add("is-dragging");
    } else if (pointers.size >= 2) {
      gestureMode = "pinch";
      downPinId = "";
      downClusterIds = "";
      totalMoved = 999;
      const m = getPinchMetrics();
      prevPinchDist = m.dist;
      prevMidX = m.midX;
      prevMidY = m.midY;
    }
  });

  mapEl.addEventListener("pointermove", e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const now = performance.now();

    if (pointers.size >= 2 && gestureMode === "pinch") {
      const m = getPinchMetrics();
      const ratio = m.dist / Math.max(12, prevPinchDist);
      const r = mapEl.getBoundingClientRect();
      const c = clampPan(STATE.mapZoom, STATE.mapPanX, STATE.mapPanY);
      const scale = Math.min(r.width / c.cw, r.height / c.ch);
      STATE.mapPanX -= (m.midX - prevMidX) / Math.max(0.2, scale);
      STATE.mapPanY -= (m.midY - prevMidY) / Math.max(0.2, scale);
      applyViewBox();
      if (Math.abs(ratio - 1) > 0.002) {
        ctrl.zoomTo(STATE.mapZoom * ratio, m.midX, m.midY, false);
      }
      prevPinchDist = m.dist;
      prevMidX = m.midX;
      prevMidY = m.midY;
    } else if (pointers.size === 1 && gestureMode === "single") {
      const dx = e.clientX - lastSingleX;
      const dy = e.clientY - lastSingleY;
      totalMoved = Math.max(totalMoved, Math.hypot(e.clientX - downX, e.clientY - downY));
      if (totalMoved >= 6) {
        const r = mapEl.getBoundingClientRect();
        const c = clampPan(STATE.mapZoom, STATE.mapPanX, STATE.mapPanY);
        const scale = Math.min(r.width / c.cw, r.height / c.ch);
        const stepX = -dx / Math.max(0.2, scale);
        const stepY = -dy / Math.max(0.2, scale);
        STATE.mapPanX += stepX;
        STATE.mapPanY += stepY;
        applyViewBox();
        const dt = Math.max(8, now - lastMoveTime);
        const instVx = (stepX / dt) * 16.67;
        const instVy = (stepY / dt) * 16.67;
        ctrl.velX = ctrl.velX * 0.55 + instVx * 0.45;
        ctrl.velY = ctrl.velY * 0.55 + instVy * 0.45;
      }
      lastSingleX = e.clientX;
      lastSingleY = e.clientY;
      lastMoveTime = now;
    }
  }, { passive: true });

  const endPointer = e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    try { mapEl.releasePointerCapture(e.pointerId); } catch {}

    if (pointers.size === 1) {
      const rem = Array.from(pointers.values())[0];
      gestureMode = "single";
      lastSingleX = rem.x;
      lastSingleY = rem.y;
      lastMoveTime = performance.now();
      ctrl.velX = 0; ctrl.velY = 0;
      return;
    }

    if (pointers.size === 0) {
      mapEl.classList.remove("is-dragging");
      const now = performance.now();
      const wasTap = gestureMode === "single" && totalMoved < 8 && (now - downTime) < 380 && e.type === "pointerup";
      gestureMode = "none";

      if (wasTap) {
        if (downClusterIds) {
          const ids = downClusterIds.split(",").filter(Boolean);
          window.ATH_SOUND?.play("pin", { alt: 900 });
          const rWrap = wrap.getBoundingClientRect();
          const rip = document.createElement("span");
          rip.className = "map-tap-ripple";
          rip.style.left = `${(e.clientX - rWrap.left).toFixed(1)}px`;
          rip.style.top = `${(e.clientY - rWrap.top).toFixed(1)}px`;
          wrap.appendChild(rip);
          setTimeout(() => rip.remove(), 560);
          if (STATE.mapZoom < 2.25) {
            ctrl.zoomTo(Math.min(MAX_Z, Math.max(STATE.mapZoom * 1.65, 2.35)), e.clientX, e.clientY, true);
          }
          if (ids.length) handleMapPinTap(ids[0], ids.slice(0, 6));
        } else if (downPinId) {
          const w = getWorkById(downPinId);
          if (w) {
            const nearby = STATE.works
              .map(x => ({ id: x.id, d: Math.hypot((x.x || 0) - (w.x || 0), (x.y || 0) - (w.y || 0)) }))
              .filter(o => o.d <= 24 / STATE.mapZoom)
              .sort((a, b) => a.d - b.d)
              .map(o => o.id);
            window.ATH_SOUND?.play("pin", { alt: w.altitude || 600 });
            const rWrap = wrap.getBoundingClientRect();
            const rip = document.createElement("span");
            rip.className = "map-tap-ripple";
            rip.style.left = `${(e.clientX - rWrap.left).toFixed(1)}px`;
            rip.style.top = `${(e.clientY - rWrap.top).toFixed(1)}px`;
            wrap.appendChild(rip);
            setTimeout(() => rip.remove(), 560);
            handleMapPinTap(w.id, nearby);
          }
        }
      } else if (now - lastMoveTime < 90 && Math.hypot(ctrl.velX, ctrl.velY) > 0.35) {
        ctrl.inertiaActive = true;
        ctrl.startLoop();
      }
    }
  };
  mapEl.addEventListener("pointerup", endPointer, { passive: true });
  mapEl.addEventListener("pointercancel", endPointer, { passive: true });

  mapEl.addEventListener("wheel", e => {
    e.preventDefault();
    const mult = e.ctrlKey ? 0.0085 : 0.0019;
    const clampedDelta = Math.max(-180, Math.min(180, e.deltaY));
    const factor = Math.exp(-clampedDelta * mult);
    ctrl.zoomBy(factor, e.clientX, e.clientY);
  }, { passive: false });
}

function renderSideProfile(pool, activeWork, targetWrapId = "sideSvgWrap", svgId = "sideProfileSvg") {
  const wrap = $(targetWrapId); if (!wrap) return;
  wrap.style.position = "relative";
  const W = 500, H = 360, L = 62, R = W - 36, T = 28, B = H - 30, maxAlt = 2780;
  const altToY = a => B - (Math.max(0, Math.min(maxAlt, a)) / maxAlt) * (B - T);
  const nxToX = nx => L + ((nx + 1) * 0.5) * (R - L);
  const haloStyle = 'paint-order:stroke;stroke:var(--map-bg);stroke-width:3.6px;stroke-linejoin:round';

  let svg = `<svg class="map-svg side-svg" id="${svgId}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
    <defs>
      <linearGradient id="${svgId}_atmos" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--accent)" stop-opacity=".10"/>
        <stop offset="58%" stop-color="var(--gold)" stop-opacity=".03"/>
        <stop offset="100%" stop-color="var(--desk)" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="${svgId}_mtn" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--gold)" stop-opacity=".34"/>
        <stop offset="48%" stop-color="var(--accent)" stop-opacity=".16"/>
        <stop offset="100%" stop-color="var(--desk-deep)" stop-opacity=".06"/>
      </linearGradient>
      <linearGradient id="${svgId}_front" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--ink)" stop-opacity=".16"/>
        <stop offset="100%" stop-color="var(--desk)" stop-opacity=".04"/>
      </linearGradient>
    </defs>
    <rect x="${L}" y="${T}" width="${R - L}" height="${B - T}" fill="url(#${svgId}_atmos)"/>`;

  for (let alt = 0; alt <= 2500; alt += 250) {
    const y = altToY(alt);
    svg += `<line x1="${L}" y1="${y.toFixed(1)}" x2="${R}" y2="${y.toFixed(1)}" stroke="var(--rule-strong)" stroke-width="${alt % 500 === 0 ? 0.7 : 0.45}" stroke-dasharray="3,3" opacity="${alt % 500 === 0 ? 0.65 : 0.42}"/>`;
    if (alt % 500 === 0) svg += `<text x="${L - 8}" y="${(y + 3.2).toFixed(1)}" text-anchor="end" fill="var(--ink-soft)" font-size="9.5" font-family="var(--font-mono)">${alt}m</text>`;
  }
  if (STATE.bandTol < 9000) {
    const yH = altToY(Math.min(maxAlt, STATE.altitude + STATE.bandTol)), yL = altToY(Math.max(0, STATE.altitude - STATE.bandTol));
    svg += `<rect x="${L}" y="${yH.toFixed(1)}" width="${R - L}" height="${Math.max(4, yL - yH).toFixed(1)}" fill="var(--accent-wash)"/>`;
  }

  let dMax = `M${L},${B} `, dFront = `M${L},${B} `;
  for (let gx = 0; gx <= GRID_W; gx++) {
    const x = L + (gx / GRID_W) * (R - L);
    dMax += `L${x.toFixed(1)},${altToY(PROFILE_MAX[gx]).toFixed(1)} `;
    dFront += `L${x.toFixed(1)},${altToY(PROFILE_FRONT[gx]).toFixed(1)} `;
  }
  if (STATE.style === "kjerag") {
    const liak = PARNASSUS_PEAKS[0];
    const hx = nxToX(liak.nx), hy = altToY(Math.max(getElevation(liak.nx, liak.ny), 2200)) + 16;
    svg += `<g class="kjerag-halo-breath" pointer-events="none">
      <defs>
        <radialGradient id="${svgId}_halo" cx="50%" cy="50%" r="50%">
          <stop offset="52%" stop-color="#ffffff" stop-opacity="0"/>
          <stop offset="68%" stop-color="#e86f5c" stop-opacity=".15"/>
          <stop offset="76%" stop-color="#f5d98e" stop-opacity=".24"/>
          <stop offset="84%" stop-color="#7fd6f5" stop-opacity=".25"/>
          <stop offset="92%" stop-color="#4e7fe0" stop-opacity=".14"/>
          <stop offset="100%" stop-color="#1c3f95" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="${svgId}_sun" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity=".52"/>
          <stop offset="45%" stop-color="#e9f2ff" stop-opacity=".18"/>
          <stop offset="100%" stop-color="#c69f59" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="126" fill="url(#${svgId}_halo)"/>
      <circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="58" fill="url(#${svgId}_sun)"/>
      <circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="96" fill="none" stroke="#c69f59" stroke-width="0.9" opacity=".34"/>
      <circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="102" fill="none" stroke="#7fd6f5" stroke-width="1.4" opacity=".28"/>
      <circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="142" fill="none" stroke="#c69f59" stroke-width="0.55" stroke-dasharray="3,4" opacity=".22"/>
      <ellipse cx="${(hx - 98).toFixed(1)}" cy="${hy.toFixed(1)}" rx="7" ry="11" fill="#fff7e2" opacity=".36"/>
      <ellipse cx="${(hx + 98).toFixed(1)}" cy="${hy.toFixed(1)}" rx="7" ry="11" fill="#fff7e2" opacity=".36"/>
    </g>`;
  }
  svg += `<path d="${dMax}L${R},${B} Z" fill="url(#${svgId}_mtn)" stroke="${STATE.style==="lone-trail"?"#111312":"var(--gold)"}" stroke-width="${STATE.style==="lone-trail"?1.8:1.35}" opacity=".95"/>`;
  svg += `<path d="${dFront}L${R},${B} Z" fill="url(#${svgId}_front)" stroke="var(--ink-soft)" stroke-width="0.9" opacity=".72"/>`;

  const peakItems = PARNASSUS_PEAKS.map(p => {
    const sx = nxToX(p.nx);
    const gx = Math.max(0, Math.min(GRID_W, Math.round(((p.nx + 1) * 0.5) * GRID_W)));
    const pAlt = Math.max(getElevation(p.nx, p.ny), PROFILE_MAX[gx] * 0.96);
    return { p, sx, sy: altToY(pAlt), pAlt };
  }).sort((a, b) => a.sx - b.sx);

  let lastLblX = -999, lastLblY = -999;
  for (const pi of peakItems) {
    let ly = Math.max(T + 10, pi.sy - 7);
    if (Math.abs(pi.sx - lastLblX) < 58 && Math.abs(ly - lastLblY) < 14) ly = Math.max(T + 10, ly - 13);
    lastLblX = pi.sx; lastLblY = ly;
    svg += `<line x1="${pi.sx.toFixed(1)}" y1="${pi.sy.toFixed(1)}" x2="${pi.sx.toFixed(1)}" y2="${B}" stroke="var(--gold)" stroke-width="0.7" stroke-dasharray="2,3" opacity="0.48" pointer-events="none"/>`;
    svg += `<circle cx="${pi.sx.toFixed(1)}" cy="${pi.sy.toFixed(1)}" r="2" fill="var(--gold)" pointer-events="none"/>`;
    svg += `<text x="${pi.sx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" fill="var(--ink-soft)" font-size="8.2" font-weight="600" style="${haloStyle}" pointer-events="none">${esc(pi.p.short || pi.p.name)}</text>`;
  }

  const yD = altToY(STATE.altitude);
  svg += `<line x1="${L}" y1="${yD.toFixed(1)}" x2="${R}" y2="${yD.toFixed(1)}" stroke="var(--accent)" stroke-width="1.6"/>`;
  svg += `<text x="${R + 4}" y="${(yD + 3).toFixed(1)}" text-anchor="start" fill="var(--accent)" font-size="9" font-family="var(--font-mono)" font-weight="600" style="${haloStyle}">${STATE.altitude}</text>`;

  const maxReached = Math.max(0, ...STATE.works.filter(w => w.status === "踏破済" || w.status === "殿堂").map(w => Number(w.altitude) || 0));
  if (maxReached > 0) {
    const yM = altToY(maxReached);
    svg += `<line x1="${L}" y1="${yM.toFixed(1)}" x2="${R}" y2="${yM.toFixed(1)}" stroke="var(--gold)" stroke-width="1.2" stroke-dasharray="5,3" opacity=".88"/>
      <text x="${L + 6}" y="${(yM - 5).toFixed(1)}" text-anchor="start" fill="var(--gold)" font-size="8.8" font-family="var(--font-mono)" font-weight="600" style="${haloStyle}">▲ 最高到達 ${fmtAlt(maxReached)}</text>`;
  }

  const filteredSideWorks = filterWorksForPinMode(STATE.works, pool, activeWork);
  const sideCoords = filteredSideWorks.map(w => {
    const gx = Math.max(0, Math.min(GRID_W, Math.round(((w.nx || 0) + 1) * 0.5 * GRID_W)));
    const safeZ = Math.min(Number(w.z || w.altitude || 500), PROFILE_MAX[gx]);
    return { w, sx: nxToX(w.nx || 0), sy: altToY(safeZ) };
  });
  sideCoords.forEach(({ w, sx, sy }) => { svg += renderPlotDot(sx.toFixed(1), sy.toFixed(1), w, activeWork?.id === w.id || STATE.loupeWorkId === w.id, pool.some(x => x.id === w.id), "data-side-work"); });
  svg += `<line x1="${L}" y1="${B}" x2="${R}" y2="${B}" stroke="var(--ink-soft)" stroke-width="1"/></svg>`;
  wrap.innerHTML = svg;

  const sideHud = document.createElement("div");
  sideHud.className = "map-zoom-hud";
  sideHud.setAttribute("aria-label", "断面図の点表示操作");
  sideHud.innerHTML = `<button type="button" class="mzh-readout mzh-pin-btn" data-mzh="pins" style="border-left:0;border-right:0;padding:0 8px;white-space:nowrap" title="点の表示数切替（非表示 / 少 / 標準 / 全表示）">点:${getMapPinModeLabel()}</button>`;
  wrap.appendChild(sideHud);
  syncAllMapPinHudButtons();
  sideHud.addEventListener("pointerdown", e => e.stopPropagation());
  sideHud.addEventListener("click", e => {
    e.stopPropagation();
    if (e.target.closest('[data-mzh="pins"]')) cycleMapPinMode();
  });

  wrap.querySelectorAll("[data-side-work]").forEach(el => {
    el.addEventListener("pointerdown", e => e.stopPropagation());
    el.onclick = e => {
      e.stopPropagation();
      const hit = sideCoords.find(o => o.w.id === el.dataset.sideWork);
      if (!hit) return;
      const nearby = sideCoords
        .map(o => ({ id: o.w.id, d: Math.hypot(o.sx - hit.sx, o.sy - hit.sy) }))
        .filter(o => o.d <= 24)
        .sort((a, b) => a.d - b.d)
        .map(o => o.id);
      handleMapPinTap(hit.w.id, nearby);
    };
  });
  const sideEl = $(svgId); let drag = false, sideRect = null;
  const pickY = cy => { const r = sideRect || sideEl.getBoundingClientRect(); setAltitude(Math.max(0, Math.min(1, (B - ((cy - r.top) / r.height) * H) / (B - T))) * maxAlt, true); };
  sideEl.addEventListener("pointerdown", e => { if (e.target.hasAttribute("data-side-work")) return; drag = true; sideRect = sideEl.getBoundingClientRect(); try { sideEl.setPointerCapture(e.pointerId); } catch {} pickY(e.clientY); });
  sideEl.addEventListener("pointermove", e => { if (drag) pickY(e.clientY); }, { passive: true });
  sideEl.addEventListener("pointerup", () => { drag = false; sideRect = null; }, { passive: true });
  sideEl.addEventListener("pointercancel", () => { drag = false; sideRect = null; }, { passive: true });
}
