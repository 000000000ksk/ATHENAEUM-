/**
 * @file js/ui/porticus-map.js
 * @role 静音書斎切替・測高尺(ALTIMETRUM)・60fps多層Canvas平面地形図(A*合理的トレイル/4色相パレット/YAMAP記号/レイヤーHUD)・東西断面SVG・ピンルーペ・色変換ヘルパー・点表示密度制御
 * @depends terrain.js, state-utils.js, porticus-bird3d.js/porticus-folio.js（実行時参照）
 * @provides MAP_PIN_MODE_LS_KEY, MAP_PIN_MODES, MAP_LAYERS_LS_KEY, getMapPinMode, getMapPinModeLabel, filterWorksForPinMode, syncAllMapPinHudButtons, setMapPinMode, cycleMapPinMode, getMapLayers, setMapLayer, toggleMapLayer, getPlanLod, syncQuietStudyUI, toggleQuietStudy, setAltitude, getBandPool, renderAltimetrum, renderPlotDot, renderMapLoupe, handleMapPinTap, parseColorRgb, mixRgb, rgbCss, rgbLum, getPlanThemePalette, PLAN_CONTROLLERS, smoothPlanZoom, resetPlanViewSmooth, renderPlanMap, renderSideProfile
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

/* === MAP LAYER VISIBILITY (localStorage: athenaeum_map_layers_v1) === */
const MAP_LAYERS_LS_KEY = "athenaeum_map_layers_v1";
const DEFAULT_MAP_LAYERS = { trails: true, streams: true, symbols: true, hazard: true, labels: true };

function getMapLayers() {
  if (STATE.mapLayers && typeof STATE.mapLayers === "object") return STATE.mapLayers;
  let parsed = null;
  try { parsed = JSON.parse(localStorage.getItem(MAP_LAYERS_LS_KEY) || "null"); } catch {}
  STATE.mapLayers = Object.assign({}, DEFAULT_MAP_LAYERS, parsed && typeof parsed === "object" ? parsed : {});
  return STATE.mapLayers;
}

function setMapLayer(key, val) {
  const layers = getMapLayers();
  if (!(key in DEFAULT_MAP_LAYERS)) return;
  layers[key] = Boolean(val);
  try { localStorage.setItem(MAP_LAYERS_LS_KEY, JSON.stringify(layers)); } catch {}
  syncAllMapLayerHuds();
  PLAN_CONTROLLERS.forEach(c => {
    if (c && c.canvas && document.body.contains(c.canvas)) c.scheduleDraw(true);
  });
  if (typeof BIRD_CONTROLLERS !== "undefined" && typeof scheduleBirdDraw === "function") {
    BIRD_CONTROLLERS.forEach(bc => {
      if (bc && bc.canvas && document.body.contains(bc.canvas)) scheduleBirdDraw(bc);
    });
  }
}

function toggleMapLayer(key) {
  const layers = getMapLayers();
  setMapLayer(key, !layers[key]);
}

function syncAllMapLayerHuds() {
  const layers = getMapLayers();
  document.querySelectorAll(".mlh-switch[data-mlh-key]").forEach(btn => {
    const k = btn.dataset.mlhKey;
    const on = Boolean(layers[k]);
    btn.classList.toggle("is-on", on);
    btn.setAttribute("aria-checked", on ? "true" : "false");
  });
}

function getPlanLod(zoom) {
  const z = Number(zoom) || 1.0;
  return z >= 1.95 ? 2 : (z >= 1.35 ? 1 : 0);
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
    if (w.id === activeId || w.id === loupeId || w.pinned) {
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

  // Refresh active 2D plan controllers without rebuilding terrain
  PLAN_CONTROLLERS.forEach(c => {
    if (c && c.canvas && document.body.contains(c.canvas) && typeof c.refreshPins === "function") {
      c.refreshPins();
    }
  });

  // Refresh side profile if mounted
  const pool = getBandPool();
  const activeWork = pool[STATE.porticusIndex];
  if ($("sideSvgWrap") && $("sideProfileSvg")) {
    renderSideProfile(pool, activeWork, "sideSvgWrap", "sideProfileSvg");
  }

  // Refresh all active 3D bird controllers
  if (typeof BIRD_CONTROLLERS !== "undefined" && typeof scheduleBirdDraw === "function") {
    BIRD_CONTROLLERS.forEach(c => {
      if (c && c.canvas && document.body.contains(c.canvas)) {
        scheduleBirdDraw(c);
      }
    });
  }

  // Refresh expanded modal if open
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
function setAltitude(newAlt, resetIdx = true, opts = {}) {
  const snapped = Math.max(50, Math.min(2450, Math.round(newAlt / 50) * 50));
  if (snapped === STATE.altitude && !resetIdx) return;
  const changed = snapped !== STATE.altitude;
  STATE.altitude = snapped;
  document.documentElement.style.setProperty("--astro-deg", `${((STATE.altitude / 2450) * 180).toFixed(1)}deg`);
  if (resetIdx) STATE.porticusIndex = 0;
  if (opts && opts.fast && typeof updatePorticusAltitudeFast === "function") {
    updatePorticusAltitudeFast();
  } else {
    renderPorticus();
  }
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
  const pick = (cx, fast = true) => { const r = cachedRect || el.getBoundingClientRect(); setAltitude(minA + Math.max(0, Math.min(1, (cx-r.left-(padL/W)*r.width)/(((W-padL-padR)/W)*r.width)))*(maxA-minA), true, { fast }); };
  el.addEventListener("pointerdown", e => { drag=true; cachedRect = el.getBoundingClientRect(); try{el.setPointerCapture(e.pointerId);}catch{} pick(e.clientX, true); });
  el.addEventListener("pointermove", e => { if (drag) pick(e.clientX, true); }, { passive: true });
  const endDrag = () => { if (!drag) return; drag=false; cachedRect = null; if (typeof flushPorticusHeavyUpdate === "function") flushPorticusHeavyUpdate(); };
  el.addEventListener("pointerup", endDrag, { passive: true });
  el.addEventListener("pointercancel", endDrag, { passive: true });
}

/* Feature 3: Status-Differentiated Map Dots (SVG helper used by Side Profile) */
function renderPlotDot(cx, cy, w, isAct, inPool, dataAttr) {
  const focusRidge = STATE.ridgeFocus || "";
  const ridgeMatch = !focusRidge || w.domain === focusRidge;
  const dimmed = !ridgeMatch && !isAct;
  const st = normalizeStatus(w.status);
  const r = (isAct ? 5.8 : (inPool ? 4.3 : 2.6)) * (dimmed ? 0.72 : 1);
  let out = dimmed ? `<g opacity="0.22">` : "";
  if (w.pinned) out += `<circle cx="${cx}" cy="${cy}" r="${(r+4.2).toFixed(1)}" fill="none" stroke="var(--gold)" stroke-width="1.15" stroke-dasharray="2.2,1.6" opacity=".92" pointer-events="none"/><circle cx="${cx}" cy="${cy}" r="${(r+6.4).toFixed(1)}" fill="none" stroke="var(--gold)" stroke-width=".65" opacity=".55" pointer-events="none"/>`;
  if (isAct) out += `<circle cx="${cx}" cy="${cy}" r="11" fill="var(--seal-wash)" stroke="var(--seal)" stroke-width="1"/>`;
  if (st === "登攀中") {
    out += `<circle cx="${cx}" cy="${cy}" r="${(r+2.6).toFixed(1)}" fill="var(--seal-wash)" opacity=".85" pointer-events="none"/>`;
    out += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--accent-wash)" stroke="var(--seal)" stroke-width="1.6" pointer-events="none"/>`;
  } else if (st === "踏破済" || st === "殿堂") {
    const fill = isAct ? "var(--seal)" : (st === "殿堂" ? "var(--gold)" : (inPool ? "var(--accent)" : "var(--rule-strong)"));
    out += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="var(--folio)" stroke-width="1.2" pointer-events="none"/>`;
  } else {
    const stroke = isAct ? "var(--seal)" : (inPool ? "var(--accent)" : "var(--rule-strong)");
    out += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--map-bg)" stroke="${stroke}" stroke-width="1.5" pointer-events="none"/>`;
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
  slot.innerHTML = `<div class="map-loupe">
    <div class="map-loupe-top">
      <div style="min-width:0;flex:1">
        <div class="numeral" style="font-size:10.5px;color:var(--gold)">${fmtAlt(w.altitude)} · ${esc(pk.disc)}（${esc(pk.name)}） · ${esc(w.status)}</div>
        <div style="font-family:var(--font-title);font-weight:600;font-size:14.5px;line-height:1.35">${esc(w.title)} <span style="font-size:11.5px;font-weight:400;color:var(--ink-soft)">/ ${esc(w.author)}</span></div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn btn-sm btn-accent" data-loupe-folio="${esc(w.id)}" type="button">抜粋抄を開く</button>
        <button class="btn btn-sm btn-ghost" data-loupe-study="${esc(w.id)}" type="button">写本室</button>
        <button class="btn btn-sm btn-ghost" style="padding:2px 7px;min-height:26px" data-loupe-close="1" type="button">×</button>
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

/* === 4-HUE CARTOGRAPHIC THEME PALETTE (GUARANTEES CRISP SEPARATION ACROSS ALL 55 THEMES) === */
function getPlanThemePalette() {
  const cs = getComputedStyle(document.body);
  const paper = parseColorRgb(cs.getPropertyValue("--map-bg") || cs.getPropertyValue("--folio"), [243, 239, 228]);
  const ink = parseColorRgb(cs.getPropertyValue("--ink"), [28, 30, 34]);
  const inkSoft = parseColorRgb(cs.getPropertyValue("--ink-soft"), [82, 86, 94]);
  const accent = parseColorRgb(cs.getPropertyValue("--accent"), [44, 108, 128]);
  const gold = parseColorRgb(cs.getPropertyValue("--gold"), [166, 130, 62]);
  const seal = parseColorRgb(cs.getPropertyValue("--seal"), [176, 62, 48]);
  const rule = parseColorRgb(cs.getPropertyValue("--rule-strong"), [150, 142, 126]);
  const isDark = rgbLum(paper) < 0.42;

  // 1. USGS / GSI 1:25,000 flat printed topographic sheet palette:
  // Crisp paper-white open valleys + soft flat sage-green woodland mountain slopes
  const foothillTint  = isDark ? mixRgb(paper, [28, 56, 44], 0.34)  : mixRgb(paper, [202, 228, 166], 0.62);
  const midTint       = paper;
  const subAlpineTint = paper;
  const alpineTint    = paper;
  const shadowTint    = paper;
  const sunTint       = paper;

  // 2. Delicate engraved USGS warm sepia-brown contour ink
  const contourMinor  = isDark ? mixRgb(gold, paper, 0.36) : [164, 122, 76];
  const contourIndex  = isDark ? mixRgb(gold, [244, 226, 180], 0.36) : [126, 84, 42];

  // 3. Crisp USGS cerulean-cyan valley rivers & streams
  const stream = isDark ? [92, 188, 234] : [34, 146, 198];

  // 4. Crisp YAMAP vermilion-red mountain trails
  const trail = isDark ? [242, 102, 74] : [208, 44, 28];
  const distTrailAcc = Math.hypot(accent[0] - trail[0], accent[1] - trail[1], accent[2] - trail[2]);
  const altLine = distTrailAcc < 105 ? (isDark ? [244, 194, 72] : [20, 114, 142]) : accent;

  return {
    isDark,
    paper, ink, inkSoft, accent, gold, seal, rule,
    foothillTint, midTint, subAlpineTint, alpineTint, shadowTint, sunTint,
    contourMinor, contourIndex, stream, trail, altLine,
    fontMono: (cs.getPropertyValue("--font-mono") || "ui-monospace,monospace").trim(),
    fontBody: (cs.getPropertyValue("--font-body") || "sans-serif").trim()
  };
}

/* === OFFSCREEN HILLSHADE & HYPSOMETRIC RELIEF CACHE (SMOOTH RASTER ONLY — VECTORS STAY RAZOR-SHARP AT 4.5X) === */
const PLAN_STATIC_CACHE = { key: "", canvas: null };

function getPlanStaticTerrainCanvas(pal) {
  const key = `${PLAN_VERSION}|${STATE.theme || ""}|${STATE.style || ""}|${STATE.quietStudy ? 1 : 0}`;
  if (PLAN_STATIC_CACHE.key === key && PLAN_STATIC_CACHE.canvas) return PLAN_STATIC_CACHE.canvas;

  const rw = MAP_W * 2, rh = MAP_H * 2;
  const cv = PLAN_STATIC_CACHE.canvas || document.createElement("canvas");
  if (cv.width !== rw || cv.height !== rh) { cv.width = rw; cv.height = rh; }
  const ctx = cv.getContext("2d");
  const img = ctx.createImageData(rw, rh);
  const data = img.data;
  const hasWood = typeof samplePlanWoodland === "function";

  // Pure flat USGS / GSI printed topographic sheet: clean paper + crisp flat woodland canopy patches (zero 3D shadow blur!)
  for (let py = 0; py < rh; py++) {
    const my = (py + 0.5) * 0.5;
    for (let px = 0; px < rw; px++) {
      const mx = (px + 0.5) * 0.5;
      const wAmt = hasWood ? samplePlanWoodland(mx, my) : 0;
      const col = wAmt > 0.01 ? mixRgb(pal.paper, pal.foothillTint, wAmt) : pal.paper;
      const off = (py * rw + px) * 4;
      data[off] = col[0];
      data[off + 1] = col[1];
      data[off + 2] = col[2];
      data[off + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  PLAN_STATIC_CACHE.key = key;
  PLAN_STATIC_CACHE.canvas = cv;
  return cv;
}

/* === PEAK LABEL ANCHOR OFFSETS (PREVENTS CENTRAL LIAKOURA / DELPHI OVERLAP) === */
const PEAK_LABEL_ANCHORS = {
  math: { dyName: -10.5, dySub: -20.5, align: "center" },
  hist: { dyName: 14.5,  dySub: 24.5,  align: "center" },
  phil: { dyName: -10.5, dySub: 14.5,  align: "center" },
  life: { dyName: -10.5, dySub: 14.5,  align: "center" },
  lang: { dyName: -10.5, dySub: 14.5,  align: "center" },
  art:  { dyName: -10.5, dySub: 14.5,  align: "center" }
};

const PLAN_CONTROLLERS = new Map();

function smoothPlanZoom(factor, targetWrapId) {
  const keys = targetWrapId ? [targetWrapId] : Array.from(PLAN_CONTROLLERS.keys());
  let handled = false;
  keys.forEach(k => {
    const c = PLAN_CONTROLLERS.get(k);
    if (c && c.canvas && document.body.contains(c.canvas)) {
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
    if (c && c.canvas && document.body.contains(c.canvas)) {
      c.resetView();
      handled = true;
    }
  });
  return handled;
}

/* === 2D PLAN MAP: 60FPS MULTI-LAYER CANVAS ENGINE (CONTROLLER-REUSED) === */
function renderPlanMap(pool, activeWork, targetWrapId = "planSvgWrap", canvasId = "planMapSvg") {
  const wrap = $(targetWrapId);
  if (!wrap) return;

  // Reuse existing controller & canvas if already mounted (zero DOM teardown on altitude/pin updates!)
  const existing = PLAN_CONTROLLERS.get(targetWrapId);
  if (existing && existing.canvas && existing.canvas.id === canvasId && wrap.contains(existing.canvas)) {
    existing.pool = pool || [];
    existing.activeWork = activeWork || null;
    syncAllMapPinHudButtons();
    syncAllMapLayerHuds();
    existing.scheduleDraw(true);
    return;
  }

  // Clean up any stale controller for this wrap
  if (existing) {
    if (existing.raf) cancelAnimationFrame(existing.raf);
    if (existing.drawRaf) cancelAnimationFrame(existing.drawRaf);
    if (existing.ro) try { existing.ro.disconnect(); } catch {}
  }

  wrap.innerHTML = "";
  wrap.style.position = "relative";

  const canvas = document.createElement("canvas");
  canvas.id = canvasId;
  canvas.className = "map-canvas plan-canvas";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "パルナッソス2D測量地形図");
  wrap.appendChild(canvas);

  // Bottom-right archival vernier zoom & pin density HUD
  const hud = document.createElement("div");
  hud.className = "map-zoom-hud";
  hud.setAttribute("aria-label", "地図ズーム・点表示操作");
  hud.innerHTML =
    `<button type="button" class="mzh-readout mzh-pin-btn" data-mzh="pins" style="border-left:0;padding:0 8px;white-space:nowrap" title="点の表示数切替（非表示 / 少 / 標準 / 全表示）">点:${getMapPinModeLabel()}</button>` +
    `<button type="button" class="mzh-btn" data-mzh="out" aria-label="ズームアウト" title="縮小">−</button>` +
    `<button type="button" class="mzh-readout" data-mzh="reset" title="タップで全景リセット">${(STATE.mapZoom || 1).toFixed(1)}×</button>` +
    `<button type="button" class="mzh-btn" data-mzh="in" aria-label="ズームイン" title="拡大">＋</button>`;
  wrap.appendChild(hud);

  // Top-right archival Layer HUD (zero native blue checkboxes — custom ink/gold switches)
  const layers = getMapLayers();
  const layerHud = document.createElement("div");
  layerHud.className = "map-layer-hud";
  layerHud.innerHTML =
    `<button type="button" class="mlh-toggle" data-mlh="toggle" aria-expanded="false" title="地図レイヤー表示切替">▤ 層</button>` +
    `<div class="mlh-panel" role="group" aria-label="地図レイヤー設定">` +
      `<button type="button" class="mlh-switch ${layers.trails ? "is-on" : ""}" role="switch" aria-checked="${layers.trails}" data-mlh-key="trails"><span class="mlh-box"></span><span>登山道・軌跡</span></button>` +
      `<button type="button" class="mlh-switch ${layers.streams ? "is-on" : ""}" role="switch" aria-checked="${layers.streams}" data-mlh-key="streams"><span class="mlh-box"></span><span>水系・沢</span></button>` +
      `<button type="button" class="mlh-switch ${layers.symbols ? "is-on" : ""}" role="switch" aria-checked="${layers.symbols}" data-mlh-key="symbols"><span class="mlh-box"></span><span>登山口・水場</span></button>` +
      `<button type="button" class="mlh-switch ${layers.hazard ? "is-on" : ""}" role="switch" aria-checked="${layers.hazard}" data-mlh-key="hazard"><span class="mlh-box"></span><span>急登警戒標</span></button>` +
      `<button type="button" class="mlh-switch ${layers.labels ? "is-on" : ""}" role="switch" aria-checked="${layers.labels}" data-mlh-key="labels"><span class="mlh-box"></span><span>拡大ラベル</span></button>` +
    `</div>`;
  wrap.appendChild(layerHud);

  // Bottom-left compact compass & contour scale badge
  const scaleHud = document.createElement("div");
  scaleHud.className = "map-scale-hud";
  scaleHud.setAttribute("aria-hidden", "true");
  scaleHud.innerHTML = `<span class="msh-north">N▲</span><span class="msh-sep"></span><span class="msh-txt">等高線 50m / 250m</span>`;
  wrap.appendChild(scaleHud);

  // Top-left quiet dismissible Ghost Trail badge (visible only when STATE.ghostRoute is active)
  const ghostHud = document.createElement("div");
  ghostHud.className = "map-ghost-hud";
  ghostHud.style.cssText = "position:absolute;top:8px;left:8px;z-index:12;display:none;align-items:center;gap:6px;padding:3px 8px;border:1px solid var(--rule-strong);background:color-mix(in srgb,var(--folio) 92%,transparent);color:var(--ink);font:600 10.5px var(--font-mono,monospace);letter-spacing:0.03em;backdrop-filter:blur(4px);max-width:calc(100% - 96px)";
  ghostHud.innerHTML = `<span style="color:var(--accent)">◇</span><span class="mgh-title" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span><button type="button" class="mgh-close" aria-label="ゴーストトレイルを解除" title="ゴーストトレイルを解除" style="border:0;background:transparent;color:var(--ink-soft);cursor:pointer;padding:0 2px;font:600 12px var(--font-mono,monospace);line-height:1">×</button>`;
  wrap.appendChild(ghostHud);
  ghostHud.querySelector(".mgh-close").onclick = (ev) => {
    ev.stopPropagation();
    if (typeof clearGhostRoute === "function") clearGhostRoute();
    else { STATE.ghostRoute = null; PLAN_CONTROLLERS.forEach(c => c.scheduleDraw(true)); }
  };

  syncAllMapPinHudButtons();
  syncAllMapLayerHuds();

  const tip = targetWrapId === "planSvgWrap" ? $("mapTooltip") : null;
  const readoutEl = hud.querySelector('[data-mzh="reset"]');
  const scaleTxtEl = scaleHud.querySelector(".msh-txt");
  const MIN_Z = 1.0, MAX_Z = 4.5;

  const getBounds = (z) => {
    const cw = MAP_W / z, ch = MAP_H / z;
    const mnX = 0, mxX = Math.max(0, MAP_W - cw);
    const mnY = 0, mxY = Math.max(0, MAP_H - ch);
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

  const ctrl = {
    canvas,
    svg: canvas, // backward-compatible alias for any external callers checking c.svg
    pool: pool || [],
    activeWork: activeWork || null,
    raf: 0,
    drawRaf: 0,
    ro: null,
    cssW: MAP_W,
    cssH: MAP_H,
    dpr: 1,
    hitTargets: [],
    hoveredId: "",
    targetZoom: STATE.mapZoom || 1.0,
    targetPanX: STATE.mapPanX || 0,
    targetPanY: STATE.mapPanY || 0,
    animating: false,
    velX: 0,
    velY: 0,
    inertiaActive: false,

    resizeCanvas() {
      const rect = wrap.getBoundingClientRect();
      const isExp = targetWrapId === "expCanvasWrap";
      const w = Math.max(240, Math.round(rect.width || MAP_W));
      const h = isExp
        ? Math.max(220, Math.round(rect.height || (w * MAP_H / MAP_W)))
        : Math.max(180, Math.round(w * (MAP_H / MAP_W)));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (this.cssW !== w || this.cssH !== h || this.dpr !== dpr || canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        this.cssW = w;
        this.cssH = h;
        this.dpr = dpr;
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
    },

    getViewportTransform() {
      const c = clampPan(STATE.mapZoom, STATE.mapPanX, STATE.mapPanY);
      STATE.mapPanX = c.panX;
      STATE.mapPanY = c.panY;
      const scale = Math.min(this.cssW / c.cw, this.cssH / c.ch);
      const drawW = c.cw * scale, drawH = c.ch * scale;
      const offX = (this.cssW - drawW) * 0.5;
      const offY = (this.cssH - drawH) * 0.5;
      return { ...c, scale, drawW, drawH, offX, offY };
    },

    clientToMap(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      const vt = this.getViewportTransform();
      const lx = clientX - r.left, ly = clientY - r.top;
      const ux = (lx - vt.offX) / Math.max(1, vt.drawW);
      const uy = (ly - vt.offY) / Math.max(1, vt.drawH);
      return {
        x: vt.vx + ux * vt.cw,
        y: vt.vy + uy * vt.ch,
        lx, ly, ux, uy, scale: vt.scale
      };
    },

    hitTest(lx, ly) {
      let best = null, bestD = 1e9;
      for (let i = this.hitTargets.length - 1; i >= 0; i--) {
        const t = this.hitTargets[i];
        const d = Math.hypot(lx - t.sx, ly - t.sy);
        if (d <= t.hitR && d < bestD) { bestD = d; best = t; }
      }
      return best;
    },

    drawFrame() {
      this.resizeCanvas();
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const pal = getPlanThemePalette();
      const curLayers = getMapLayers();
      const vt = this.getViewportTransform();
      const z = STATE.mapZoom || 1.0;
      const lod = getPlanLod(z);
      if (readoutEl) readoutEl.textContent = `${z.toFixed(1)}×`;
      if (scaleTxtEl) scaleTxtEl.textContent = z >= 2.35 ? "等高線 25m / 50m" : (z >= 1.45 ? "等高線 50m / 250m" : "等高線 100m / 500m");

      const toSx = mx => vt.offX + (mx - vt.vx) * vt.scale;
      const toSy = my => vt.offY + (my - vt.vy) * vt.scale;

      ctx.save();
      ctx.scale(this.dpr, this.dpr);
      ctx.fillStyle = rgbCss(pal.paper, 1);
      ctx.fillRect(0, 0, this.cssW, this.cssH);

      // Clip to map sheet viewport
      ctx.save();
      ctx.beginPath();
      ctx.rect(vt.offX, vt.offY, vt.drawW, vt.drawH);
      ctx.clip();

      // LAYER 1A: GPU-blitted smooth hypsometric relief & NW hillshade (552x360)
      const staticCv = getPlanStaticTerrainCanvas(pal);
      const sx0 = (vt.vx / MAP_W) * staticCv.width;
      const sy0 = (vt.vy / MAP_H) * staticCv.height;
      const sw0 = (vt.cw / MAP_W) * staticCv.width;
      const sh0 = (vt.ch / MAP_H) * staticCv.height;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(staticCv, sx0, sy0, sw0, sh0, vt.offX, vt.offY, vt.drawW, vt.drawH);

      // Viewport culling bounds in map coordinates
      const padM = 12;
      const vMinX = vt.vx - padM, vMaxX = vt.vx + vt.cw + padM;
      const vMinY = vt.vy - padM, vMaxY = vt.vy + vt.ch + padM;

      // LAYER 1A-2: Quiet USGS/GSI Survey Graticule, Crosshair Ticks & Dash-Dot Sector Boundaries
      {
        ctx.save();
        // Faint survey graticule hairlines + neatline ticks
        const gCol = rgbCss(pal.inkSoft, pal.isDark ? 0.14 : 0.11);
        ctx.strokeStyle = gCol;
        ctx.lineWidth = 0.55;
        ctx.beginPath();
        for (let gx = 92; gx < MAP_W; gx += 92) {
          const sx = toSx(gx);
          ctx.moveTo(sx, vt.offY); ctx.lineTo(sx, vt.offY + vt.drawH);
        }
        for (let gy = 90; gy < MAP_H; gy += 90) {
          const sy = toSy(gy);
          ctx.moveTo(vt.offX, sy); ctx.lineTo(vt.offX + vt.drawW, sy);
        }
        ctx.stroke();

        // Crisp + survey registration crosses at grid intersections
        ctx.strokeStyle = rgbCss(pal.inkSoft, pal.isDark ? 0.32 : 0.28);
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        for (let gx = 92; gx < MAP_W; gx += 92) {
          for (let gy = 90; gy < MAP_H; gy += 90) {
            const sx = toSx(gx), sy = toSy(gy);
            ctx.moveTo(sx - 4, sy); ctx.lineTo(sx + 4, sy);
            ctx.moveTo(sx, sy - 4); ctx.lineTo(sx, sy + 4);
          }
        }
        ctx.stroke();

        // USGS-style dash-dot regional study boundary lines radiating from central col
        ctx.setLineDash([9, 3.5, 2, 3.5]);
        ctx.strokeStyle = rgbCss(pal.ink, pal.isDark ? 0.22 : 0.20);
        ctx.lineWidth = 0.75;
        const cPt = normToMap(0.05, -0.02);
        const bAngles = [-2.55, -1.35, -0.35, 0.72, 1.95, 2.95];
        ctx.beginPath();
        for (let bi = 0; bi < bAngles.length; bi++) {
          const ang = bAngles[bi];
          const ex = cPt.x + Math.cos(ang) * 360;
          const ey = cPt.y + Math.sin(ang) * 260;
          ctx.moveTo(toSx(cPt.x), toSy(cPt.y));
          ctx.lineTo(toSx(ex), toSy(ey));
        }
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // LAYER 1B: Razor-sharp live vector Valley Streams (D8 hydrological network)
      if (curLayers.streams && Array.isArray(PLAN_STREAMS)) {
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (let i = 0; i < PLAN_STREAMS.length; i++) {
          const st = PLAN_STREAMS[i];
          if (!st.pts || st.pts.length < 2) continue;
          if (z < 1.45 && st.order < 2) continue;
          ctx.beginPath();
          ctx.moveTo(toSx(st.pts[0][0]), toSy(st.pts[0][1]));
          for (let k = 1; k < st.pts.length - 1; k++) {
            const cx = toSx(st.pts[k][0]), cy = toSy(st.pts[k][1]);
            const nx = (cx + toSx(st.pts[k + 1][0])) * 0.5;
            const ny = (cy + toSy(st.pts[k + 1][1])) * 0.5;
            ctx.quadraticCurveTo(cx, cy, nx, ny);
          }
          const last = st.pts[st.pts.length - 1];
          ctx.lineTo(toSx(last[0]), toSy(last[1]));
          ctx.strokeStyle = rgbCss(pal.stream, st.order === 2 ? (pal.isDark ? 0.80 : 0.86) : (pal.isDark ? 0.56 : 0.62));
          ctx.lineWidth = st.order === 2 ? 1.55 : 0.95;
          ctx.stroke();
        }
        ctx.restore();
      }

      // LAYER 1C: Razor-sharp live vector Topographic Contours (50m minor / 250m index / 500m major + crisp numerals)
      if (Array.isArray(PLAN_CONTOURS)) {
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        // Batch minor, index, and major into just 3 crisp strokes (60fps even at 4.5x zoom!)
        const traceSmoothPath = (p, closed) => {
          const n = p.length / 2;
          if (n < 2) return;
          if (closed && n >= 3) {
            const sx0 = (toSx(p[(n - 1) * 2]) + toSx(p[0])) * 0.5;
            const sy0 = (toSy(p[(n - 1) * 2 + 1]) + toSy(p[1])) * 0.5;
            ctx.moveTo(sx0, sy0);
            for (let k = 0; k < n; k++) {
              const nk = (k + 1) % n;
              const cx = toSx(p[k * 2]), cy = toSy(p[k * 2 + 1]);
              const mx = (cx + toSx(p[nk * 2])) * 0.5;
              const my = (cy + toSy(p[nk * 2 + 1])) * 0.5;
              ctx.quadraticCurveTo(cx, cy, mx, my);
            }
            ctx.closePath();
          } else {
            ctx.moveTo(toSx(p[0]), toSy(p[1]));
            for (let k = 1; k < n - 1; k++) {
              const cx = toSx(p[k * 2]), cy = toSy(p[k * 2 + 1]);
              const mx = (cx + toSx(p[(k + 1) * 2])) * 0.5;
              const my = (cy + toSy(p[(k + 1) * 2 + 1])) * 0.5;
              ctx.quadraticCurveTo(cx, cy, mx, my);
            }
            ctx.lineTo(toSx(p[(n - 1) * 2]), toSy(p[(n - 1) * 2 + 1]));
          }
        };
        const drawContourTier = (tier, strokeCol, lineW, dash = null) => {
          ctx.beginPath();
          for (let i = 0; i < PLAN_CONTOURS.length; i++) {
            const c = PLAN_CONTOURS[i];
            if (tier === -1 && !c.isAux) continue;
            if (tier === 2 && !c.isMajor) continue;
            if (tier === 1 && (c.isMajor || !c.isIndex)) continue;
            if (tier === 0 && (c.isAux || c.isMajor || c.isIndex)) continue;
            if (c.paths && c.paths.length) {
              for (let pi = 0; pi < c.paths.length; pi++) {
                const pa = c.paths[pi];
                if (pa.maxX < vMinX || pa.minX > vMaxX || pa.maxY < vMinY || pa.minY > vMaxY) continue;
                traceSmoothPath(pa.pts, pa.closed);
              }
            }
          }
          ctx.setLineDash(dash || []);
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = lineW;
          ctx.stroke();
        };
        // Zoom-adaptive USGS/GSI contour LOD: airy at 1.0x, progressively revealing 50m & 25m detail as you zoom in
        if (z < 1.45) {
          // Overview: clean 100m minor + 500m major (zero visual crowding on steep slopes)
          const drawOverview100 = () => {
            ctx.beginPath();
            for (let i = 0; i < PLAN_CONTOURS.length; i++) {
              const c = PLAN_CONTOURS[i];
              if (c.isMajor || !c.is100) continue;
              if (c.paths) for (let pi = 0; pi < c.paths.length; pi++) {
                const pa = c.paths[pi];
                if (pa.maxX < vMinX || pa.minX > vMaxX || pa.maxY < vMinY || pa.minY > vMaxY) continue;
                traceSmoothPath(pa.pts, pa.closed);
              }
            }
            ctx.setLineDash([]);
            ctx.strokeStyle = rgbCss(pal.contourMinor, pal.isDark ? 0.44 : 0.64);
            ctx.lineWidth = 0.48;
            ctx.stroke();
          };
          drawOverview100();
          drawContourTier(2, rgbCss(pal.contourIndex, pal.isDark ? 0.84 : 0.92), 0.96);
        } else if (z < 2.35) {
          // Standard zoom: 50m minor + 250m index + 500m major (crisp copperplate hairlines)
          drawContourTier(0, rgbCss(pal.contourMinor, pal.isDark ? 0.42 : 0.60), 0.48);
          drawContourTier(1, rgbCss(pal.contourIndex, pal.isDark ? 0.64 : 0.78), 0.76);
          drawContourTier(2, rgbCss(pal.contourIndex, pal.isDark ? 0.86 : 0.94), 1.05);
        } else {
          // Detail zoom: 25m fine contours + 50m minor + 250m index + 500m major
          drawContourTier(-1, rgbCss(pal.contourMinor, pal.isDark ? 0.32 : 0.46), 0.42);
          drawContourTier(0, rgbCss(pal.contourMinor, pal.isDark ? 0.46 : 0.64), 0.54);
          drawContourTier(1, rgbCss(pal.contourIndex, pal.isDark ? 0.68 : 0.82), 0.82);
          drawContourTier(2, rgbCss(pal.contourIndex, pal.isDark ? 0.88 : 0.96), 1.12);
        }
        ctx.setLineDash([]);

        // Crisp screen-scaled 500m elevation numerals (never blurry at any zoom!)
        ctx.font = `700 ${z >= 2.0 ? 9.5 : 8.2}px ${pal.fontMono}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (let i = 0; i < PLAN_CONTOURS.length; i++) {
          const c = PLAN_CONTOURS[i];
          if (!c.isMajor || !c.labels || !c.labels.length) continue;
          const lblTxt = String(c.alt);
          for (let li = 0; li < c.labels.length; li++) {
            const lb = c.labels[li];
            if (lb.x < vMinX || lb.x > vMaxX || lb.y < vMinY || lb.y > vMaxY) continue;
            const sx = toSx(lb.x), sy = toSy(lb.y);
            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(lb.ang);
            ctx.lineWidth = 3.2;
            ctx.strokeStyle = rgbCss(pal.paper, 0.90);
            ctx.strokeText(lblTxt, 0, 0);
            ctx.fillStyle = rgbCss(pal.contourIndex, pal.isDark ? 0.92 : 0.96);
            ctx.fillText(lblTxt, 0, 0);
            ctx.restore();
          }
        }
        // Spot elevation benchmarks (× 1842) revealed at mid/detail zoom (like USGS quad maps)
        if (z >= 1.35 && typeof PLAN_SPOT_HEIGHTS !== "undefined" && PLAN_SPOT_HEIGHTS.length) {
          ctx.font = `italic 600 ${z >= 2.2 ? 8.5 : 7.5}px ${pal.fontMono}`;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          for (let si = 0; si < PLAN_SPOT_HEIGHTS.length; si++) {
            const sp = PLAN_SPOT_HEIGHTS[si];
            if (sp.x < vMinX || sp.x > vMaxX || sp.y < vMinY || sp.y > vMaxY) continue;
            const sx = toSx(sp.x), sy = toSy(sp.y);
            ctx.strokeStyle = rgbCss(pal.inkSoft, 0.72);
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(sx - 2, sy - 2); ctx.lineTo(sx + 2, sy + 2);
            ctx.moveTo(sx + 2, sy - 2); ctx.lineTo(sx - 2, sy + 2);
            ctx.stroke();
            const txt = String(sp.alt);
            ctx.lineWidth = 2.6;
            ctx.strokeStyle = rgbCss(pal.paper, 0.88);
            ctx.strokeText(txt, sx + 4, sy);
            ctx.fillStyle = rgbCss(pal.inkSoft, 0.86);
            ctx.fillText(txt, sx + 4, sy);
          }
        }

        // Italic cartographic valley & river labels (USGS serif italic hydrography)
        const hydroLabels = [
          { name: "Pleistos Valley", nx: -0.34, ny: 0.74, ang: -0.22 },
          { name: "Kastalia Gorge",  nx:  0.04, ny: 0.62, ang:  0.18 },
          { name: "Livadi Plateau",  nx: -0.58, ny: 0.38, ang: -0.30 },
          { name: "Kephissos Basin", nx:  0.66, ny:-0.62, ang:  0.26 }
        ];
        ctx.font = `italic 600 ${z >= 1.8 ? 10.5 : 9.0}px Georgia, "Times New Roman", serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (let hi = 0; hi < hydroLabels.length; hi++) {
          const hl = hydroLabels[hi];
          const mp = normToMap(hl.nx, hl.ny);
          if (mp.x < vMinX || mp.x > vMaxX || mp.y < vMinY || mp.y > vMaxY) continue;
          const sx = toSx(mp.x), sy = toSy(mp.y);
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(hl.ang);
          ctx.lineWidth = 3.0;
          ctx.strokeStyle = rgbCss(pal.paper, 0.88);
          ctx.strokeText(hl.name, 0, 0);
          ctx.fillStyle = rgbCss(pal.stream, pal.isDark ? 0.85 : 0.90);
          ctx.fillText(hl.name, 0, 0);
          ctx.restore();
        }
        ctx.restore();
      }

      // LAYER 2: Subtle Active Altitude Survey Indicator (replaces heavy dark-blue ring so map stays natural)
      const tol = STATE.bandTol, targetAlt = STATE.altitude;
      if (tol < 9000 && Array.isArray(PLAN_CONTOURS)) {
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        const traceAltPath = (p, closed) => {
          const n = p.length / 2;
          if (n < 2) return;
          if (closed && n >= 3) {
            ctx.moveTo((toSx(p[(n - 1) * 2]) + toSx(p[0])) * 0.5, (toSy(p[(n - 1) * 2 + 1]) + toSy(p[1])) * 0.5);
            for (let k = 0; k < n; k++) {
              const nk = (k + 1) % n;
              const cx = toSx(p[k * 2]), cy = toSy(p[k * 2 + 1]);
              ctx.quadraticCurveTo(cx, cy, (cx + toSx(p[nk * 2])) * 0.5, (cy + toSy(p[nk * 2 + 1])) * 0.5);
            }
            ctx.closePath();
          } else {
            ctx.moveTo(toSx(p[0]), toSy(p[1]));
            for (let k = 1; k < n - 1; k++) {
              const cx = toSx(p[k * 2]), cy = toSy(p[k * 2 + 1]);
              ctx.quadraticCurveTo(cx, cy, (cx + toSx(p[(k + 1) * 2])) * 0.5, (cy + toSy(p[(k + 1) * 2 + 1])) * 0.5);
            }
            ctx.lineTo(toSx(p[(n - 1) * 2]), toSy(p[(n - 1) * 2 + 1]));
          }
        };
        // Band contours (subtle accent highlight)
        ctx.beginPath();
        for (let i = 0; i < PLAN_CONTOURS.length; i++) {
          const c = PLAN_CONTOURS[i];
          if (c.isAux || Math.abs(c.alt - targetAlt) > tol || Math.abs(c.alt - targetAlt) <= 25) continue;
          if (c.paths) for (let pi = 0; pi < c.paths.length; pi++) traceAltPath(c.paths[pi].pts, c.paths[pi].closed);
        }
        ctx.strokeStyle = rgbCss(pal.altLine, pal.isDark ? 0.16 : 0.13);
        ctx.lineWidth = 0.72;
        ctx.stroke();

        // Exact target altitude contour: understated delicate dashed survey line (never an artificial thick island ring)
        ctx.beginPath();
        for (let i = 0; i < PLAN_CONTOURS.length; i++) {
          const c = PLAN_CONTOURS[i];
          if (c.isAux || Math.abs(c.alt - targetAlt) > 25) continue;
          if (c.paths) for (let pi = 0; pi < c.paths.length; pi++) traceAltPath(c.paths[pi].pts, c.paths[pi].closed);
        }
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = rgbCss(pal.altLine, pal.isDark ? 0.68 : 0.62);
        ctx.lineWidth = 1.15;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Compute rational A* trail network (memoized in terrain.js -> 0ms during pan/zoom!)
      const trailData = typeof buildRationalTrails === "function"
        ? buildRationalTrails(STATE.works || [], STATE.questions || [], { ridgeFocus: STATE.ridgeFocus || "" })
        : { segments: [], junctions: [], symbols: [] };
      const focusRidge = STATE.ridgeFocus || "";

      // LAYER 3: Rational A* Trail Network (YAMAP paper casing + vermilion route + double-ring junctions)
      if (curLayers.trails && trailData.segments.length) {
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        const drawTrailPass = (isCasing) => {
          for (let i = 0; i < trailData.segments.length; i++) {
            const seg = trailData.segments[i];
            if (!seg.pts || seg.pts.length < 2) continue;
            const matchesRidge = !focusRidge || seg.domain === focusRidge || seg.domainB === focusRidge;
            const alphaMult = matchesRidge ? 1.0 : 0.16;

            ctx.beginPath();
            ctx.moveTo(toSx(seg.pts[0].x), toSy(seg.pts[0].y));
            for (let k = 1; k < seg.pts.length; k++) {
              ctx.lineTo(toSx(seg.pts[k].x), toSy(seg.pts[k].y));
            }

            const rv = Math.max(0, Math.min(5, Number(seg.revisitCount) || 0));
            if (isCasing) {
              ctx.setLineDash([]);
              ctx.strokeStyle = rgbCss(pal.paper, 0.84 * alphaMult);
              ctx.lineWidth = seg.isDetour ? 3.5 : (seg.completed ? (3.7 + rv * 0.28) : 3.3);
              ctx.stroke();
            } else {
              if (seg.isDetour) {
                ctx.setLineDash([5.5, 2.5, 1.4, 2.5]);
                ctx.lineWidth = 1.55;
                ctx.strokeStyle = rgbCss(pal.gold, 0.94 * alphaMult);
              } else if (seg.completed) {
                ctx.setLineDash([]);
                ctx.lineWidth = 1.45 + rv * 0.22;
                ctx.strokeStyle = rgbCss(pal.trail, Math.min(1.0, (0.88 + rv * 0.025)) * alphaMult);
              } else if (seg.active) {
                ctx.setLineDash([7, 3.5]);
                ctx.lineWidth = 1.65;
                ctx.strokeStyle = rgbCss(pal.trail, 0.90 * alphaMult);
              } else {
                ctx.setLineDash([3.6, 3.2]);
                ctx.lineWidth = 1.38;
                ctx.strokeStyle = rgbCss(pal.trail, (seg.kind === "saddle" ? 0.72 : 0.82) * alphaMult);
              }
              ctx.stroke();
            }
          }
        };
        drawTrailPass(true);
        drawTrailPass(false);
        ctx.setLineDash([]);

        // LOD 2 Route Elevation Gain Callouts (+Δzm ›) along prominent segments
        if (lod >= 2) {
          ctx.font = `600 8.5px ${pal.fontMono}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          const deltaPlaced = [];
          for (let i = 0; i < trailData.segments.length; i++) {
            const seg = trailData.segments[i];
            if (seg.dAlt < 120 || seg.pts.length < 3) continue;
            if (focusRidge && seg.domain !== focusRidge && seg.domainB !== focusRidge) continue;
            const midIdx = Math.floor(seg.pts.length * 0.5);
            const sx = toSx(seg.pts[midIdx].x), sy = toSy(seg.pts[midIdx].y);
            if (sx < 18 || sx > this.cssW - 18 || sy < 18 || sy > this.cssH - 18) continue;
            if (deltaPlaced.some(p => Math.hypot(sx - p[0], sy - p[1]) < 48)) continue;
            deltaPlaced.push([sx, sy]);
            const dirRight = seg.pts[seg.pts.length - 1].x >= seg.pts[0].x;
            const txt = dirRight ? `+${seg.dAlt}m ›` : `‹ +${seg.dAlt}m`;
            ctx.lineWidth = 3.2;
            ctx.strokeStyle = rgbCss(pal.paper, 0.92);
            ctx.strokeText(txt, sx, sy - 6);
            ctx.fillStyle = rgbCss(pal.trail, 0.95);
            ctx.fillText(txt, sx, sy - 6);
          }
        }

        // Double-ring Junction Nodes (分岐点)
        for (let i = 0; i < trailData.junctions.length; i++) {
          const j = trailData.junctions[i];
          const sx = toSx(j.x), sy = toSy(j.y);
          ctx.beginPath();
          ctx.arc(sx, sy, 4.4, 0, Math.PI * 2);
          ctx.fillStyle = rgbCss(pal.paper, 0.95);
          ctx.fill();
          ctx.lineWidth = 1.25;
          ctx.strokeStyle = rgbCss(pal.trail, 0.88);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
          ctx.fillStyle = rgbCss(pal.trail, 0.92);
          ctx.fill();
        }
        ctx.restore();
      }

      // LAYER 3.5: Ghost Trail Overlay (Shared Mini-Route translucent comparison layer)
      if (ghostHud) {
        if (STATE.ghostRoute && STATE.ghostRoute.works && STATE.ghostRoute.works.length) {
          ghostHud.style.display = "inline-flex";
          const gtEl = ghostHud.querySelector(".mgh-title");
          if (gtEl) gtEl.textContent = `GHOST: ${STATE.ghostRoute.title || "共有ルート"} (${STATE.ghostRoute.works.length})`;
        } else {
          ghostHud.style.display = "none";
        }
      }
      if (STATE.ghostRoute && Array.isArray(STATE.ghostRoute.works) && STATE.ghostRoute.works.length) {
        const gWorks = STATE.ghostRoute.works
          .filter(gw => Number.isFinite(gw.x) && Number.isFinite(gw.y))
          .slice()
          .sort((a, b) => (Number(a.altitude) || 0) - (Number(b.altitude) || 0));
        if (gWorks.length >= 1) {
          ctx.save();
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          const ghostCol = pal.stream;
          if (gWorks.length >= 2) {
            // Soft paper casing
            ctx.beginPath();
            ctx.moveTo(toSx(gWorks[0].x), toSy(gWorks[0].y));
            for (let k = 1; k < gWorks.length; k++) {
              const p0 = gWorks[k - 1], p1 = gWorks[k];
              const mx = (toSx(p0.x) + toSx(p1.x)) * 0.5 + (k % 2 ? 7 : -7);
              const my = (toSy(p0.y) + toSy(p1.y)) * 0.5 - 5;
              ctx.quadraticCurveTo(mx, my, toSx(p1.x), toSy(p1.y));
            }
            ctx.setLineDash([]);
            ctx.lineWidth = 4.2;
            ctx.strokeStyle = rgbCss(pal.paper, 0.72);
            ctx.stroke();
            ctx.setLineDash([6.5, 4.2]);
            ctx.lineWidth = 1.9;
            ctx.strokeStyle = rgbCss(ghostCol, 0.84);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          // Hollow diamond waypoints
          for (let k = 0; k < gWorks.length; k++) {
            const gw = gWorks[k];
            const sx = toSx(gw.x), sy = toSy(gw.y);
            ctx.beginPath();
            ctx.moveTo(sx, sy - 5.2);
            ctx.lineTo(sx + 5.2, sy);
            ctx.lineTo(sx, sy + 5.2);
            ctx.lineTo(sx - 5.2, sy);
            ctx.closePath();
            ctx.fillStyle = rgbCss(pal.paper, 0.94);
            ctx.fill();
            ctx.lineWidth = 1.45;
            ctx.strokeStyle = rgbCss(ghostCol, 0.92);
            ctx.stroke();
            if (lod >= 1 && gw.title) {
              const glbl = String(gw.title).slice(0, 11) + (String(gw.title).length > 11 ? "…" : "");
              ctx.font = `600 8.5px ${pal.fontBody}`;
              ctx.textAlign = "left";
              ctx.textBaseline = "middle";
              ctx.lineWidth = 2.8;
              ctx.strokeStyle = rgbCss(pal.paper, 0.92);
              ctx.strokeText(glbl, sx + 7, sy - 4);
              ctx.fillStyle = rgbCss(ghostCol, 0.96);
              ctx.fillText(glbl, sx + 7, sy - 4);
            }
          }
          ctx.restore();
        }
      }

      // LAYER 4: Cartographic Symbols (BC Tent, Spring/Refuge, Steep Hazard — zero emoji!)
      if ((curLayers.symbols || curLayers.hazard) && trailData.symbols.length) {
        ctx.save();
        for (let i = 0; i < trailData.symbols.length; i++) {
          const sym = trailData.symbols[i];
          if (sym.kind === "hazard" && !curLayers.hazard) continue;
          if (sym.kind !== "hazard" && !curLayers.symbols) continue;
          const dim = focusRidge && sym.domain !== focusRidge;
          const sx = toSx(sym.x), sy = toSy(sym.y);
          ctx.globalAlpha = dim ? 0.22 : 0.96;

          if (sym.kind === "bc") {
            // Geometric Base Camp / Trailhead tent icon offset slightly below pin
            const ox = sx + 8, oy = sy + 7;
            ctx.beginPath();
            ctx.arc(ox, oy, sym.userSet ? 6.8 : 6.0, 0, Math.PI * 2);
            ctx.fillStyle = rgbCss(pal.paper, 0.95);
            ctx.fill();
            ctx.lineWidth = sym.userSet ? 1.35 : 0.9;
            ctx.strokeStyle = rgbCss(sym.userSet ? pal.seal : pal.gold, 0.92);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(ox, oy - 3.6);
            ctx.lineTo(ox - 3.7, oy + 2.8);
            ctx.lineTo(ox + 3.7, oy + 2.8);
            ctx.closePath();
            ctx.strokeStyle = rgbCss(pal.ink, 0.92);
            ctx.lineWidth = 1.05;
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(ox, oy - 0.5);
            ctx.lineTo(ox, oy + 2.8);
            ctx.stroke();
            if (sym.userSet) {
              // Tiny cartographic BC pennant at apex
              ctx.beginPath();
              ctx.moveTo(ox, oy - 3.6);
              ctx.lineTo(ox, oy - 6.6);
              ctx.lineTo(ox + 3.6, oy - 5.4);
              ctx.lineTo(ox, oy - 4.3);
              ctx.fillStyle = rgbCss(pal.seal, 0.94);
              ctx.fill();
              ctx.lineWidth = 0.85;
              ctx.strokeStyle = rgbCss(pal.seal, 0.94);
              ctx.stroke();
              // LOD 2 BC retreat micro-tag (e.g. "BC p.84")
              if (lod >= 2 && (sym.spot || sym.note)) {
                const tag = sym.spot ? `BC ${sym.spot.slice(0, 10)}` : `BC ${sym.note.slice(0, 8)}`;
                ctx.font = `600 8.2px ${pal.fontMono}`;
                ctx.textAlign = "left";
                ctx.textBaseline = "middle";
                ctx.lineWidth = 3.0;
                ctx.strokeStyle = rgbCss(pal.paper, 0.95);
                ctx.strokeText(tag, ox + 8, oy + 1);
                ctx.fillStyle = rgbCss(pal.seal, 0.96);
                ctx.fillText(tag, ox + 8, oy + 1);
              }
            }
          } else if (sym.kind === "refuge") {
            // Double-circle spring/water refuge emblem
            const ox = sx - 8, oy = sy - 7;
            ctx.beginPath();
            ctx.arc(ox, oy, sym.userSet ? 5.8 : 5.1, 0, Math.PI * 2);
            ctx.fillStyle = rgbCss(pal.paper, 0.95);
            ctx.fill();
            ctx.lineWidth = sym.userSet ? 1.35 : 1.05;
            ctx.strokeStyle = rgbCss(pal.stream, 0.94);
            ctx.stroke();
            if (sym.userSet) {
              ctx.beginPath();
              ctx.arc(ox, oy, 3.6, 0, Math.PI * 2);
              ctx.lineWidth = 0.7;
              ctx.strokeStyle = rgbCss(pal.stream, 0.72);
              ctx.stroke();
            }
            ctx.beginPath();
            ctx.arc(ox, oy, 1.9, 0, Math.PI * 2);
            ctx.fillStyle = rgbCss(pal.stream, 0.96);
            ctx.fill();
          } else if (sym.kind === "hazard") {
            // Precision warning triangle (steep ascent)
            ctx.beginPath();
            ctx.moveTo(sx, sy - 5.8);
            ctx.lineTo(sx - 5.2, sy + 3.6);
            ctx.lineTo(sx + 5.2, sy + 3.6);
            ctx.closePath();
            ctx.fillStyle = rgbCss(pal.paper, 0.94);
            ctx.fill();
            ctx.lineWidth = 1.25;
            ctx.strokeStyle = rgbCss(pal.trail, 0.94);
            ctx.stroke();
            ctx.fillStyle = rgbCss(pal.trail, 0.96);
            ctx.fillRect(sx - 0.65, sy - 2.6, 1.3, 3.4);
            ctx.fillRect(sx - 0.65, sy + 1.5, 1.3, 1.2);
          }
        }
        ctx.restore();
      }

      // LAYER 5: Book Pins & Zoom-Adaptive Clusters (with screen-space hitTargets)
      this.hitTargets = [];
      const pinMode = getMapPinMode();
      const activeId = this.activeWork?.id || "";
      const loupeId = STATE.loupeWorkId || "";
      const poolSet = new Set((this.pool || []).map(x => x.id));
      const drawnPinsForLabels = [];

      if (pinMode !== "none") {
        const works = filterWorksForPinMode(STATE.works || [], this.pool, this.activeWork);
        const useCluster = pinMode === "std" && works.length >= 26 && z < 2.25;
        const clusterR = Math.max(10, 21 / z);

        const drawSinglePin = (w, isAct) => {
          const sx = toSx(w.x || 0), sy = toSy(w.y || 0);
          if (sx < -24 || sx > this.cssW + 24 || sy < -24 || sy > this.cssH + 24) return;
          const inPool = poolSet.has(w.id);
          const ridgeMatch = !focusRidge || w.domain === focusRidge;
          const dimmed = !ridgeMatch && !isAct;
          const st = normalizeStatus(w.status);
          const baseR = (isAct ? 6.0 : (inPool ? 4.4 : 2.9)) * (dimmed ? 0.78 : 1);

          ctx.save();
          if (dimmed) ctx.globalAlpha = 0.24;

          // Pinned (bookmark) dashed gold halo
          if (w.pinned) {
            ctx.beginPath();
            ctx.arc(sx, sy, baseR + 4.2, 0, Math.PI * 2);
            ctx.setLineDash([2.4, 1.8]);
            ctx.strokeStyle = rgbCss(pal.gold, 0.95);
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.setLineDash([]);
          }

          // Active work concentric survey reticle
          if (isAct) {
            ctx.beginPath();
            ctx.arc(sx, sy, 11.5, 0, Math.PI * 2);
            ctx.fillStyle = rgbCss(pal.seal, 0.16);
            ctx.fill();
            ctx.lineWidth = 1.2;
            ctx.strokeStyle = rgbCss(pal.seal, 0.92);
            ctx.stroke();
          }

          // Paper halo behind pin so it pops off contours & trails
          ctx.beginPath();
          ctx.arc(sx, sy, baseR + 1.5, 0, Math.PI * 2);
          ctx.fillStyle = rgbCss(pal.paper, 0.92);
          ctx.fill();

          if (st === "登攀中") {
            ctx.beginPath();
            ctx.arc(sx, sy, baseR + 2.4, 0, Math.PI * 2);
            ctx.fillStyle = rgbCss(pal.seal, 0.20);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(sx, sy, baseR, 0, Math.PI * 2);
            ctx.fillStyle = rgbCss(pal.paper, 1);
            ctx.fill();
            ctx.lineWidth = 1.8;
            ctx.strokeStyle = rgbCss(pal.seal, 0.96);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(sx, sy, baseR * 0.44, 0, Math.PI * 2);
            ctx.fillStyle = rgbCss(pal.seal, 0.96);
            ctx.fill();
          } else if (st === "踏破済" || st === "殿堂") {
            const fillCol = isAct ? pal.seal : (st === "殿堂" ? pal.gold : (inPool ? pal.accent : pal.inkSoft));
            ctx.beginPath();
            ctx.arc(sx, sy, baseR, 0, Math.PI * 2);
            ctx.fillStyle = rgbCss(fillCol, 0.96);
            ctx.fill();
            ctx.lineWidth = 1.25;
            ctx.strokeStyle = rgbCss(pal.paper, 0.95);
            ctx.stroke();
          } else {
            const strokeCol = isAct ? pal.seal : (inPool ? pal.accent : pal.inkSoft);
            ctx.beginPath();
            ctx.arc(sx, sy, baseR, 0, Math.PI * 2);
            ctx.fillStyle = rgbCss(pal.paper, 0.98);
            ctx.fill();
            ctx.lineWidth = 1.6;
            ctx.strokeStyle = rgbCss(strokeCol, 0.94);
            ctx.stroke();
          }
          ctx.restore();

          this.hitTargets.push({ kind: "work", work: w, sx, sy, hitR: dimmed ? 12 : 17 });
          if (!dimmed) drawnPinsForLabels.push({ w, sx, sy, isAct });
        };

        if (!useCluster) {
          const activeList = [];
          for (let i = 0; i < works.length; i++) {
            const w = works[i];
            const isAct = activeId === w.id || loupeId === w.id;
            if (isAct) activeList.push(w);
            else drawSinglePin(w, false);
          }
          for (let i = 0; i < activeList.length; i++) drawSinglePin(activeList[i], true);
        } else {
          const standalone = [];
          const candidates = [];
          for (let i = 0; i < works.length; i++) {
            const w = works[i];
            const isAct = activeId === w.id || loupeId === w.id;
            if (isAct || w.pinned) standalone.push({ w, isAct });
            else candidates.push(w);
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
              drawSinglePin(cl.items[0], false);
              continue;
            }
            const sx = toSx(cl.cx), sy = toSy(cl.cy);
            if (sx < -24 || sx > this.cssW + 24 || sy < -24 || sy > this.cssH + 24) continue;
            const dimmed = !cl.ridgeMatch;
            const count = cl.items.length;
            const r = 8.0 + Math.min(4.5, Math.log2(count) * 1.8);
            const ringCol = cl.inPoolCount > 0 ? pal.accent : pal.gold;

            ctx.save();
            ctx.globalAlpha = dimmed ? 0.24 : 0.96;
            ctx.beginPath();
            ctx.arc(sx, sy, r + 2.6, 0, Math.PI * 2);
            ctx.setLineDash([2.4, 1.8]);
            ctx.strokeStyle = rgbCss(ringCol, 0.78);
            ctx.lineWidth = 0.95;
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.beginPath();
            ctx.arc(sx, sy, r, 0, Math.PI * 2);
            ctx.fillStyle = rgbCss(pal.paper, 0.96);
            ctx.fill();
            ctx.lineWidth = 1.65;
            ctx.strokeStyle = rgbCss(ringCol, 0.95);
            ctx.stroke();

            ctx.font = `700 ${count >= 10 ? 8.5 : 9.2}px ${pal.fontMono}`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = rgbCss(pal.ink, 0.96);
            ctx.fillText(String(count), sx, sy + 0.5);
            ctx.restore();

            const minAlt = Math.min(...cl.items.map(x => Number(x.altitude) || 0));
            const maxAlt = Math.max(...cl.items.map(x => Number(x.altitude) || 0));
            this.hitTargets.push({ kind: "cluster", items: cl.items, minAlt, maxAlt, sx, sy, hitR: Math.max(16, r + 6) });
          }

          for (let i = 0; i < standalone.length; i++) {
            drawSinglePin(standalone[i].w, standalone[i].isAct);
          }
        }
      }

      // LAYER 6: 6 Peak Triangulation Marks & Collision-Avoided Labels
      const peakBoxes = [];
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let i = 0; i < PARNASSUS_PEAKS.length; i++) {
        const p = PARNASSUS_PEAKS[i];
        const mp = normToMap(p.nx, p.ny);
        const sx = toSx(mp.x), sy = toSy(mp.y);
        const dim = focusRidge && focusRidge !== p.id;
        const anc = PEAK_LABEL_ANCHORS[p.id] || { dyName: -10.5, dySub: 14.5 };
        ctx.globalAlpha = dim ? 0.38 : 1;

        // Triangulation triangle
        ctx.beginPath();
        ctx.moveTo(sx, sy - 6.0);
        ctx.lineTo(sx - 5.4, sy + 3.8);
        ctx.lineTo(sx + 5.4, sy + 3.8);
        ctx.closePath();
        ctx.fillStyle = rgbCss(pal.paper, 0.96);
        ctx.fill();
        ctx.lineWidth = 1.35;
        ctx.strokeStyle = rgbCss(pal.gold, 0.96);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sx, sy + 0.6, 1.4, 0, Math.PI * 2);
        ctx.fillStyle = rgbCss(pal.gold, 0.96);
        ctx.fill();

        // Peak name with crisp paper halo
        const ny = sy + anc.dyName;
        ctx.font = `700 10.8px ${pal.fontBody}`;
        ctx.lineWidth = 3.8;
        ctx.strokeStyle = rgbCss(pal.paper, 0.94);
        ctx.strokeText(p.name, sx, ny);
        ctx.fillStyle = rgbCss(pal.ink, 0.96);
        ctx.fillText(p.name, sx, ny);
        peakBoxes.push({ x: sx - 44, y: ny - 8, w: 88, h: 16 });

        // Subtitle shown on LOD 1+ (keeps LOD 0 panorama uncluttered)
        if (lod >= 1) {
          const subY = sy + anc.dySub;
          const subTxt = `${p.disc} · ${p.maxAlt}m`;
          ctx.font = `500 8.5px ${pal.fontMono}`;
          ctx.lineWidth = 3.2;
          ctx.strokeStyle = rgbCss(pal.paper, 0.92);
          ctx.strokeText(subTxt, sx, subY);
          ctx.fillStyle = rgbCss(pal.inkSoft, 0.94);
          ctx.fillText(subTxt, sx, subY);
          peakBoxes.push({ x: sx - 48, y: subY - 7, w: 96, h: 14 });
        }
      }
      ctx.restore();

      // LAYER 7: LOD 2 Book Title Labels (collision-avoided, always shows active work when zoomed)
      if (curLayers.labels && (lod >= 2 || drawnPinsForLabels.some(d => d.isAct))) {
        ctx.save();
        ctx.font = `600 9.2px ${pal.fontBody}`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        const boxes = peakBoxes.slice();
        const overlap = (a, b) => !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
        const sorted = drawnPinsForLabels
          .filter(d => d.isAct || lod >= 2)
          .sort((a, b) => (b.isAct ? 1 : 0) - (a.isAct ? 1 : 0));

        for (let i = 0; i < sorted.length; i++) {
          const { w, sx, sy, isAct } = sorted[i];
          const label = String(w.title || "").slice(0, 14) + (String(w.title || "").length > 14 ? "…" : "");
          const tw = ctx.measureText(label).width + 6;
          const bx = sx + 9, by = sy - 7;
          if (bx + tw > this.cssW - 6 || by < 6 || by + 14 > this.cssH - 6) continue;
          const box = { x: bx, y: by, w: tw, h: 14 };
          if (!isAct && boxes.some(b => overlap(b, box))) continue;
          boxes.push(box);
          ctx.lineWidth = 3.2;
          ctx.strokeStyle = rgbCss(pal.paper, 0.94);
          ctx.strokeText(label, bx, sy);
          ctx.fillStyle = rgbCss(isAct ? pal.seal : pal.ink, 0.94);
          ctx.fillText(label, bx, sy);
        }
        ctx.restore();
      }

      ctx.restore(); // end clip
      ctx.restore(); // end dpr scale
    },

    scheduleDraw(immediate = false) {
      if (immediate) {
        if (this.drawRaf) { cancelAnimationFrame(this.drawRaf); this.drawRaf = 0; }
        this.drawFrame();
        return;
      }
      if (this.drawRaf) return;
      this.drawRaf = requestAnimationFrame(() => {
        this.drawRaf = 0;
        this.drawFrame();
      });
    },

    refreshPins() {
      this.scheduleDraw(true);
    },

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
          this.drawFrame();
        } else if (this.inertiaActive) {
          STATE.mapPanX += this.velX * step;
          STATE.mapPanY += this.velY * step;
          const decay = Math.pow(0.90, step);
          this.velX *= decay;
          this.velY *= decay;
          this.drawFrame();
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
        const pt = this.clientToMap(anchorClientX, anchorClientY);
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
        this.scheduleDraw();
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

  // ResizeObserver keeps canvas razor-sharp on window/layout resizes
  if (typeof ResizeObserver !== "undefined") {
    ctrl.ro = new ResizeObserver(() => ctrl.scheduleDraw());
    ctrl.ro.observe(wrap);
  }

  // Initial paint
  ctrl.drawFrame();

  // HUD button handlers
  hud.addEventListener("pointerdown", e => e.stopPropagation());
  hud.addEventListener("click", e => {
    e.stopPropagation();
    const act = e.target.closest("[data-mzh]")?.dataset.mzh;
    if (act === "pins") cycleMapPinMode();
    else if (act === "in") ctrl.zoomBy(1.38);
    else if (act === "out") ctrl.zoomBy(1 / 1.38);
    else if (act === "reset") ctrl.resetView();
  });

  // Layer HUD handlers
  layerHud.addEventListener("pointerdown", e => e.stopPropagation());
  layerHud.addEventListener("click", e => {
    e.stopPropagation();
    const tog = e.target.closest('[data-mlh="toggle"]');
    if (tog) {
      const open = layerHud.classList.toggle("is-open");
      tog.setAttribute("aria-expanded", open ? "true" : "false");
      return;
    }
    const sw = e.target.closest(".mlh-switch[data-mlh-key]");
    if (sw) toggleMapLayer(sw.dataset.mlhKey);
  });

  // Pointer engine: 1-finger pan + inertia, 2-finger pinch-zoom + pan, coordinate hit-test tap & desktop hover tooltip
  const pointers = new Map();
  let gestureMode = "none";
  let downX = 0, downY = 0, downTime = 0, downHit = null;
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

  canvas.addEventListener("pointerdown", e => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
    layerHud.classList.remove("is-open");
    ctrl.inertiaActive = false;
    ctrl.animating = false;
    ctrl.velX = 0; ctrl.velY = 0;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch {}

    if (pointers.size === 1) {
      gestureMode = "single";
      downX = lastSingleX = e.clientX;
      downY = lastSingleY = e.clientY;
      downTime = lastMoveTime = performance.now();
      totalMoved = 0;
      const r = canvas.getBoundingClientRect();
      downHit = ctrl.hitTest(e.clientX - r.left, e.clientY - r.top);
      canvas.classList.add("is-dragging");
    } else if (pointers.size >= 2) {
      gestureMode = "pinch";
      downHit = null;
      totalMoved = 999;
      const m = getPinchMetrics();
      prevPinchDist = m.dist;
      prevMidX = m.midX;
      prevMidY = m.midY;
    }
  });

  canvas.addEventListener("pointermove", e => {
    const now = performance.now();
    if (!pointers.has(e.pointerId)) {
      // Desktop hover hit-testing for tooltip & cursor
      if (e.pointerType === "mouse") {
        const r = canvas.getBoundingClientRect();
        const hit = ctrl.hitTest(e.clientX - r.left, e.clientY - r.top);
        canvas.style.cursor = hit ? "pointer" : "";
        if (tip) {
          if (hit && hit.kind === "work") {
            const w = hit.work;
            tip.innerHTML = `<span><strong>${esc(w.title)}</strong>（${esc(w.status)}）</span><span class="numeral" style="color:var(--gold)">${fmtAlt(w.altitude)}</span>`;
            tip.classList.add("show");
          } else if (hit && hit.kind === "cluster") {
            tip.innerHTML = `<span><strong>${hit.items.length} 件の蔵書クラスター</strong>（タップで展開）</span><span class="numeral" style="color:var(--gold)">${hit.minAlt}-${hit.maxAlt}m</span>`;
            tip.classList.add("show");
          } else {
            tip.classList.remove("show");
          }
        }
      }
      return;
    }

    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size >= 2 && gestureMode === "pinch") {
      const m = getPinchMetrics();
      const ratio = m.dist / Math.max(12, prevPinchDist);
      const vt = ctrl.getViewportTransform();
      STATE.mapPanX -= (m.midX - prevMidX) / Math.max(0.2, vt.scale);
      STATE.mapPanY -= (m.midY - prevMidY) / Math.max(0.2, vt.scale);
      if (Math.abs(ratio - 1) > 0.002) {
        ctrl.zoomTo(STATE.mapZoom * ratio, m.midX, m.midY, false);
      } else {
        ctrl.scheduleDraw();
      }
      prevPinchDist = m.dist;
      prevMidX = m.midX;
      prevMidY = m.midY;
    } else if (pointers.size === 1 && gestureMode === "single") {
      const dx = e.clientX - lastSingleX;
      const dy = e.clientY - lastSingleY;
      totalMoved = Math.max(totalMoved, Math.hypot(e.clientX - downX, e.clientY - downY));
      if (totalMoved >= 6) {
        const vt = ctrl.getViewportTransform();
        const stepX = -dx / Math.max(0.2, vt.scale);
        const stepY = -dy / Math.max(0.2, vt.scale);
        STATE.mapPanX += stepX;
        STATE.mapPanY += stepY;
        ctrl.scheduleDraw();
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

  canvas.addEventListener("pointerleave", () => {
    if (tip) tip.classList.remove("show");
  }, { passive: true });

  const endPointer = e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    try { canvas.releasePointerCapture(e.pointerId); } catch {}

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
      canvas.classList.remove("is-dragging");
      const now = performance.now();
      const wasTap = gestureMode === "single" && totalMoved < 8 && (now - downTime) < 380 && e.type === "pointerup";
      gestureMode = "none";

      if (wasTap && downHit) {
        const spawnRipple = () => {
          const rWrap = wrap.getBoundingClientRect();
          const rip = document.createElement("span");
          rip.className = "map-tap-ripple";
          rip.style.left = `${(e.clientX - rWrap.left).toFixed(1)}px`;
          rip.style.top = `${(e.clientY - rWrap.top).toFixed(1)}px`;
          wrap.appendChild(rip);
          setTimeout(() => rip.remove(), 560);
        };
        if (downHit.kind === "cluster") {
          const ids = downHit.items.map(x => x.id);
          window.ATH_SOUND?.play("pin", { alt: 900 });
          spawnRipple();
          if (STATE.mapZoom < 2.25) {
            ctrl.zoomTo(Math.min(MAX_Z, Math.max(STATE.mapZoom * 1.65, 2.35)), e.clientX, e.clientY, true);
          }
          if (ids.length) handleMapPinTap(ids[0], ids.slice(0, 6));
        } else if (downHit.kind === "work") {
          const w = downHit.work;
          const nearby = (STATE.works || [])
            .map(x => ({ id: x.id, d: Math.hypot((x.x || 0) - (w.x || 0), (x.y || 0) - (w.y || 0)) }))
            .filter(o => o.d <= 24 / STATE.mapZoom)
            .sort((a, b) => a.d - b.d)
            .map(o => o.id);
          window.ATH_SOUND?.play("pin", { alt: w.altitude || 600 });
          spawnRipple();
          handleMapPinTap(w.id, nearby);
        }
      } else if (now - lastMoveTime < 90 && Math.hypot(ctrl.velX, ctrl.velY) > 0.35) {
        ctrl.inertiaActive = true;
        ctrl.startLoop();
      }
    }
  };
  canvas.addEventListener("pointerup", endPointer, { passive: true });
  canvas.addEventListener("pointercancel", endPointer, { passive: true });

  // Cursor-anchored smooth wheel & trackpad-pinch zoom (60fps Canvas GPU blit!)
  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    const mult = e.ctrlKey ? 0.0085 : 0.0019;
    const clampedDelta = Math.max(-180, Math.min(180, e.deltaY));
    const factor = Math.exp(-clampedDelta * mult);
    ctrl.zoomBy(factor, e.clientX, e.clientY);
  }, { passive: false });
}

/* === SIDE PROFILE (Phase 1 preserves existing SVG cleanly; Phase 2 upgrades to Canvas + Route Profile) === */
function renderSideProfile(pool, activeWork, targetWrapId = "sideSvgWrap", svgId = "sideProfileSvg", opts = {}) {
  const wrap = $(targetWrapId); if (!wrap) return;
  wrap.style.position = "relative";
  const W = 520, H = 360, L = 54, R = W - 46, T = 24, B = H - 34, maxAlt = 2780;
  const altToY = a => B - (Math.max(0, Math.min(maxAlt, a)) / maxAlt) * (B - T);
  const nxToX = nx => L + ((nx + 1) * 0.5) * (R - L);

  // v59 Fast 60fps Altitude-Only DOM Diff Path (zero SVG teardown while dragging!)
  if (opts && opts.fast) {
    const existingSvg = $(svgId);
    const lineEl = existingSvg && $(`${svgId}_altLine`);
    if (lineEl) {
      const yD = altToY(STATE.altitude);
      lineEl.setAttribute("y1", yD.toFixed(1));
      lineEl.setAttribute("y2", yD.toFixed(1));
      const bRect = $(`${svgId}_altBadgeRect`);
      const bTxt = $(`${svgId}_altBadgeText`);
      if (bRect) bRect.setAttribute("y", (yD - 7).toFixed(1));
      if (bTxt) { bTxt.setAttribute("y", (yD + 3).toFixed(1)); bTxt.textContent = `${STATE.altitude}m`; }
      const bandEl = $(`${svgId}_altBand`);
      if (bandEl) {
        if (STATE.bandTol < 9000) {
          const yH = altToY(Math.min(maxAlt, STATE.altitude + STATE.bandTol));
          const yL = altToY(Math.max(0, STATE.altitude - STATE.bandTol));
          bandEl.setAttribute("y", yH.toFixed(1));
          bandEl.setAttribute("height", Math.max(4, yL - yH).toFixed(1));
          bandEl.style.display = "";
        } else {
          bandEl.style.display = "none";
        }
      }
      return;
    }
  }
  const sideMode = STATE.sideProfileMode === "trail" ? "trail" : "panoramic";

  const cs = getComputedStyle(document.body);
  const C = k => cs.getPropertyValue(k).trim();
  const mapBg = C("--map-bg") || "#FAF7F1";
  const isLight = (() => {
    const m = mapBg.match(/^#([0-9a-f]{6})$/i);
    if (m) {
      const n = parseInt(m[1], 16);
      const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
      return lum > 0.55;
    }
    return !document.body.getAttribute("data-theme")?.includes("nox");
  })();
  const isLone = STATE.style === "lone-trail";

  // USGS / Swiss Alpine panoramic elevation plate palette
  const farFill = isLight ? "#E6EFE0" : "#152120";
  const midFill = isLight ? "#D2E4BC" : "#1D302A";
  const subAlpineFill = isLight ? "#DDE5C7" : "#243731";
  const crestFill = isLight ? "#EFECE2" : "#2D3B38";
  const spurFill = isLight ? "#C5DBAA" : "#192A25";
  const valleyFill = mapBg;

  const farStroke = isLone ? "#111312" : (isLight ? "#9A8466" : "#60756D");
  const midStroke = isLone ? "#111312" : (isLight ? "#6E5235" : "#A6B8A4");
  const spurStroke = isLone ? "#111312" : (isLight ? "#7E6446" : "#7D9488");
  const foreStroke = isLone ? "#222422" : (isLight ? "#988266" : "#5D746D");
  const hachureCol = isLight ? "rgba(104,84,56,0.22)" : "rgba(184,198,176,0.16)";
  const contourMinor = isLight ? "rgba(136,104,68,0.24)" : "rgba(198,176,130,0.14)";
  const contourMajor = isLight ? "rgba(112,82,48,0.48)" : "rgba(213,180,112,0.32)";
  const gridCol = isLight ? "rgba(92,76,56,0.13)" : "rgba(180,196,210,0.11)";
  const crossCol = isLight ? "rgba(92,76,56,0.32)" : "rgba(180,196,210,0.26)";
  const trailCol = isLone ? "#111312" : (isLight ? "#C44B37" : "#DE6F58");
  const hydroCol = isLight ? "#4B8DB8" : "#5DAAD4";
  const actLineCol = isLone ? "#f29100" : (isLight ? "#7A5234" : "#C9A86A");
  const actBandCol = isLight ? "rgba(156,122,60,0.09)" : "rgba(201,168,106,0.11)";
  const haloStyle = 'paint-order:stroke;stroke:var(--map-bg);stroke-width:3.2px;stroke-linejoin:round';

  // v59 Mode: Along-Trail Elevation Profile (累積獲得標高・勾配・BC/水場/急登マーカー)
  if (sideMode === "trail" && typeof computeTrailElevationProfile === "function") {
    const prof = computeTrailElevationProfile(STATE.works || [], STATE.questions || [], {
      ridgeFocus: STATE.ridgeFocus || "",
      activeWork
    });
    const maxD = Math.max(0.5, prof.totalDistKm || 1);
    const distToX = d => L + (Math.max(0, Math.min(maxD, d)) / maxD) * (R - L);

    let areaD = `M${L.toFixed(1)},${B.toFixed(1)} `;
    let crestD = "";
    prof.samples.forEach((pt, idx) => {
      const px = distToX(pt.distKm).toFixed(1), py = altToY(pt.alt).toFixed(1);
      areaD += `L${px},${py} `;
      crestD += `${idx === 0 ? "M" : "L"}${px},${py} `;
    });
    areaD += `L${R.toFixed(1)},${B.toFixed(1)} Z`;

    let tsvg = `<svg class="map-svg side-svg" id="${svgId}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
      <defs>
        <clipPath id="${svgId}_clipTrail"><path d="${areaD}"/></clipPath>
        <linearGradient id="${svgId}_trailFill" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stop-color="${midFill}"/>
          <stop offset="65%" stop-color="${midFill}"/>
          <stop offset="82%" stop-color="${subAlpineFill}"/>
          <stop offset="100%" stop-color="${crestFill}"/>
        </linearGradient>
      </defs>
      <rect x="${L}" y="${T}" width="${R - L}" height="${B - T}" fill="${mapBg}"/>`;

    // Horizontal elevation grid
    for (let alt = 0; alt <= 2500; alt += 250) {
      const y = altToY(alt);
      const isMaj = alt % 500 === 0;
      tsvg += `<line x1="${L}" y1="${y.toFixed(1)}" x2="${R}" y2="${y.toFixed(1)}" stroke="${gridCol}" stroke-width="${isMaj ? 0.65 : 0.4}" ${isMaj ? "" : 'stroke-dasharray="2.5,3.5"'}/>`;
      if (isMaj) tsvg += `<text x="${L - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--ink-soft)" font-size="8.6" font-family="var(--font-mono)">${alt}m</text>`;
    }
    // Vertical distance grid
    const dStep = maxD <= 4 ? 1 : maxD <= 10 ? 2 : 3;
    for (let dk = 0; dk <= maxD + 0.01; dk += dStep) {
      const x = distToX(dk);
      tsvg += `<line x1="${x.toFixed(1)}" y1="${T}" x2="${x.toFixed(1)}" y2="${B}" stroke="${gridCol}" stroke-width="0.5"/>`;
      tsvg += `<text x="${x.toFixed(1)}" y="${(B + 14).toFixed(1)}" text-anchor="middle" fill="var(--ink-soft)" font-size="8.0" font-family="var(--font-mono)">${dk.toFixed(0)}km</text>`;
    }

    // Terrain area + clipped 100m/500m contour lines
    if (prof.samples.length >= 2) {
      tsvg += `<path d="${areaD}" fill="url(#${svgId}_trailFill)"/>`;
      tsvg += `<g clip-path="url(#${svgId}_clipTrail)" pointer-events="none">`;
      for (let alt = 100; alt <= 2400; alt += 100) {
        const y = altToY(alt), is500 = alt % 500 === 0;
        tsvg += `<line x1="${L}" y1="${y.toFixed(1)}" x2="${R}" y2="${y.toFixed(1)}" stroke="${is500 ? contourMajor : contourMinor}" stroke-width="${is500 ? 0.8 : 0.42}"/>`;
      }
      tsvg += `</g>`;
      // Trail crest line (paper casing + vermilion trail stroke)
      tsvg += `<path d="${crestD}" fill="none" stroke="${mapBg}" stroke-width="3.0" stroke-linejoin="round" pointer-events="none"/>`;
      tsvg += `<path d="${crestD}" fill="none" stroke="${trailCol}" stroke-width="1.45" stroke-linejoin="round" pointer-events="none"/>`;
    }

    // Active altitude band & line (fast-update IDs)
    const yH0 = STATE.bandTol < 9000 ? altToY(Math.min(maxAlt, STATE.altitude + STATE.bandTol)) : T;
    const yL0 = STATE.bandTol < 9000 ? altToY(Math.max(0, STATE.altitude - STATE.bandTol)) : B;
    tsvg += `<rect id="${svgId}_altBand" x="${L}" y="${yH0.toFixed(1)}" width="${R - L}" height="${Math.max(4, yL0 - yH0).toFixed(1)}" fill="${actBandCol}" style="${STATE.bandTol < 9000 ? "" : "display:none"}" pointer-events="none"/>`;
    const yD = altToY(STATE.altitude);
    tsvg += `<line id="${svgId}_altLine" x1="${L}" y1="${yD.toFixed(1)}" x2="${R}" y2="${yD.toFixed(1)}" stroke="${actLineCol}" stroke-width="1.15" stroke-dasharray="6,4" opacity="0.92" pointer-events="none"/>`;
    tsvg += `<rect id="${svgId}_altBadgeRect" x="${(R + 3).toFixed(1)}" y="${(yD - 7).toFixed(1)}" width="38" height="14" rx="2" fill="${mapBg}" stroke="${actLineCol}" stroke-width="0.7" opacity="0.92" pointer-events="none"/>`;
    tsvg += `<text id="${svgId}_altBadgeText" x="${(R + 22).toFixed(1)}" y="${(yD + 3).toFixed(1)}" text-anchor="middle" fill="${actLineCol}" font-size="8.2" font-family="var(--font-mono)" font-weight="600" pointer-events="none">${STATE.altitude}m</text>`;

    // Steep hazard markers along trail
    for (const hz of (prof.hazards || []).slice(0, 4)) {
      const hx = distToX(hz.distKm), hy = altToY(hz.alt) - 7;
      tsvg += `<polygon points="${hx.toFixed(1)},${(hy - 4.5).toFixed(1)} ${(hx - 4.2).toFixed(1)},${(hy + 3.2).toFixed(1)} ${(hx + 4.2).toFixed(1)},${(hy + 3.2).toFixed(1)}" fill="${mapBg}" stroke="${trailCol}" stroke-width="1.1" pointer-events="none"/>`;
      tsvg += `<text x="${hx.toFixed(1)}" y="${(hy + 2.0).toFixed(1)}" text-anchor="middle" fill="${trailCol}" font-size="6.2" font-weight="700" pointer-events="none">!</text>`;
    }

    // Waypoint work pins + BC tent & Water-Source symbols
    const trailCoords = [];
    for (const nd of (prof.nodes || [])) {
      const sx = distToX(nd.distKm), sy = altToY(nd.alt);
      trailCoords.push({ w: nd.work, sx, sy });
      tsvg += renderPlotDot(sx.toFixed(1), sy.toFixed(1), nd.work, activeWork?.id === nd.work.id || STATE.loupeWorkId === nd.work.id, pool.some(x => x.id === nd.work.id), "data-side-work");
      if (nd.isBc) {
        const bx = sx + 8, by = sy - 7;
        tsvg += `<polygon points="${bx.toFixed(1)},${(by - 3.6).toFixed(1)} ${(bx - 3.6).toFixed(1)},${(by + 2.8).toFixed(1)} ${(bx + 3.6).toFixed(1)},${(by + 2.8).toFixed(1)}" fill="${mapBg}" stroke="${trailCol}" stroke-width="1.05" pointer-events="none"/>`;
        if (nd.bcSpot) tsvg += `<text x="${(bx + 5).toFixed(1)}" y="${(by + 2).toFixed(1)}" fill="${trailCol}" font-size="7.4" font-family="var(--font-mono)" font-weight="600" style="${haloStyle}" pointer-events="none">BC ${esc(nd.bcSpot.slice(0, 8))}</text>`;
      }
      if (nd.isRef) {
        const rx = sx - 8, ry = sy - 7;
        tsvg += `<circle cx="${rx.toFixed(1)}" cy="${ry.toFixed(1)}" r="4.2" fill="${mapBg}" stroke="${hydroCol}" stroke-width="1.1" pointer-events="none"/><circle cx="${rx.toFixed(1)}" cy="${ry.toFixed(1)}" r="1.6" fill="${hydroCol}" pointer-events="none"/>`;
      }
      const lbl = String(nd.work.title || "").slice(0, 9) + (String(nd.work.title || "").length > 9 ? "…" : "");
      tsvg += `<text x="${sx.toFixed(1)}" y="${(sy - 10).toFixed(1)}" text-anchor="middle" fill="var(--ink)" font-size="7.3" style="${haloStyle}" pointer-events="none">${esc(lbl)}</text>`;
    }

    // Top archival route metrics strip
    tsvg += `<text x="${R - 4}" y="${(T + 11).toFixed(1)}" text-anchor="end" fill="var(--ink-soft)" font-size="8.0" font-family="var(--font-mono)" style="${haloStyle}" pointer-events="none">${esc(prof.routeLabel)} · 獲得 +${prof.totalGainM}m · 距離 ${prof.totalDistKm}km · 最大勾配 ${prof.maxGradePct}%</text>`;
    tsvg += `<rect x="${L}" y="${T}" width="${R - L}" height="${B - T}" fill="none" stroke="${foreStroke}" stroke-width="0.7" opacity="0.58" pointer-events="none"/>`;
    tsvg += `<line x1="${L}" y1="${B}" x2="${R}" y2="${B}" stroke="var(--ink-soft)" stroke-width="1" pointer-events="none"/>`;
    tsvg += `</svg>`;
    wrap.innerHTML = tsvg;

    // Mount mode toggle HUD + pin HUD + fast drag
    const modeHud = document.createElement("div");
    modeHud.className = "map-zoom-hud side-mode-hud";
    modeHud.style.cssText = "right:auto;left:6px;bottom:auto;top:4px";
    modeHud.innerHTML =
      `<button type="button" class="mzh-readout" data-smode="panoramic" style="border-left:0;padding:0 8px;opacity:.72">全域パノラマ</button>` +
      `<button type="button" class="mzh-readout" data-smode="trail" style="padding:0 8px;font-weight:700;color:var(--seal)">沿線プロファイル</button>`;
    wrap.appendChild(modeHud);
    modeHud.addEventListener("pointerdown", e => e.stopPropagation());
    modeHud.querySelectorAll("[data-smode]").forEach(b => {
      b.onclick = e => { e.stopPropagation(); STATE.sideProfileMode = b.dataset.smode; renderSideProfile(pool, activeWork, targetWrapId, svgId); };
    });

    const sideHud = document.createElement("div");
    sideHud.className = "map-zoom-hud side-pin-hud";
    sideHud.innerHTML = `<button type="button" class="mzh-readout mzh-pin-btn" data-mzh="pins" style="border-left:0;border-right:0;padding:0 8px;white-space:nowrap">点:${getMapPinModeLabel()}</button>`;
    wrap.appendChild(sideHud);
    syncAllMapPinHudButtons();
    sideHud.addEventListener("pointerdown", e => e.stopPropagation());
    sideHud.addEventListener("click", e => { e.stopPropagation(); if (e.target.closest('[data-mzh="pins"]')) cycleMapPinMode(); });

    wrap.querySelectorAll("[data-side-work]").forEach(el => {
      el.addEventListener("pointerdown", e => e.stopPropagation());
      el.onclick = e => { e.stopPropagation(); handleMapPinTap(el.dataset.sideWork, [el.dataset.sideWork]); };
    });
    const sideEl = $(svgId); let drag = false, sideRect = null;
    const pickY = (cy, fast = true) => { const r = sideRect || sideEl.getBoundingClientRect(); setAltitude(Math.max(0, Math.min(1, (B - ((cy - r.top) / r.height) * H) / (B - T))) * maxAlt, true, { fast }); };
    sideEl.addEventListener("pointerdown", e => { if (e.target.hasAttribute("data-side-work")) return; drag = true; sideRect = sideEl.getBoundingClientRect(); try { sideEl.setPointerCapture(e.pointerId); } catch {} pickY(e.clientY, true); });
    sideEl.addEventListener("pointermove", e => { if (drag) pickY(e.clientY, true); }, { passive: true });
    const endSideDrag = () => { if (!drag) return; drag = false; sideRect = null; if (typeof flushPorticusHeavyUpdate === "function") flushPorticusHeavyUpdate(); };
    sideEl.addEventListener("pointerup", endSideDrag, { passive: true });
    sideEl.addEventListener("pointercancel", endSideDrag, { passive: true });
    return;
  }

  // Sample 4 real North-to-South Mount Parnassus depth horizons from the embedded wide-area DEM
  const S = 156;
  const profFar = new Float32Array(S + 1);
  const profMain = new Float32Array(S + 1);
  const profSpur = new Float32Array(S + 1);
  const profFore = new Float32Array(S + 1);
  const sampleFn = typeof getPlanElevation === "function" ? getPlanElevation : getElevation;
  for (let i = 0; i <= S; i++) {
    const nx = -0.96 + (i / S) * 1.92;
    let fMax = 0, mMax = 0, sMax = 0, vMin = 2600, vAvg = 0;
    for (let s = 0; s <= 8; s++) {
      const t = s / 8;
      const hF = sampleFn(nx, -0.92 + t * 0.44);
      if (hF > fMax) fMax = hF;
      const hM = sampleFn(nx, -0.44 + t * 0.64);
      if (hM > mMax) mMax = hM;
      const hS = sampleFn(nx, 0.16 + t * 0.36);
      if (hS > sMax) sMax = hS;
      const hV = sampleFn(nx, 0.50 + t * 0.42);
      if (hV < vMin) vMin = hV;
      vAvg += hV;
    }
    vAvg /= 9;
    profFar[i] = Math.max(fMax, mMax * 0.90);
    profMain[i] = mMax;
    profSpur[i] = Math.min(mMax * 0.92, sMax);
    profFore[i] = Math.min(profSpur[i] * 0.78, vMin * 0.65 + vAvg * 0.35);
  }

  const buildPath = (arr) => {
    let d = `M${L.toFixed(1)},${B.toFixed(1)} `;
    for (let i = 0; i <= S; i++) {
      const x = L + (i / S) * (R - L);
      d += `L${x.toFixed(1)},${altToY(arr[i]).toFixed(1)} `;
    }
    return d + `L${R.toFixed(1)},${B.toFixed(1)} Z`;
  };
  const buildCrest = (arr) => {
    let d = "";
    for (let i = 0; i <= S; i++) {
      const x = L + (i / S) * (R - L);
      d += `${i === 0 ? "M" : "L"}${x.toFixed(1)},${altToY(arr[i]).toFixed(1)} `;
    }
    return d;
  };
  const buildSlopeHachures = (arr, maxDropPx) => {
    let d = "";
    for (let i = 2; i < S - 2; i += 2) {
      const slope = arr[i - 1] - arr[i + 1];
      if (slope < 22) continue;
      const x0 = L + (i / S) * (R - L);
      const y0 = altToY(arr[i]);
      const len = Math.min(maxDropPx, 5 + slope * 0.14);
      const dx = len * 0.34, dy = len * 0.94;
      if (y0 + dy < B - 4) {
        d += `M${x0.toFixed(1)},${(y0 + 1.2).toFixed(1)}L${(x0 + dx).toFixed(1)},${(y0 + dy).toFixed(1)}`;
      }
    }
    return d;
  };

  const dFar = buildPath(profFar);
  const dMain = buildPath(profMain);
  const dSpur = buildPath(profSpur);
  const dFore = buildPath(profFore);

  let svg = `<svg class="map-svg side-svg" id="${svgId}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
    <defs>
      <clipPath id="${svgId}_clipMain"><path d="${dMain}"/></clipPath>
      <clipPath id="${svgId}_clipSpur"><path d="${dSpur}"/></clipPath>
      <linearGradient id="${svgId}_mainZones" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0%" stop-color="${midFill}"/>
        <stop offset="62%" stop-color="${midFill}"/>
        <stop offset="76%" stop-color="${subAlpineFill}"/>
        <stop offset="92%" stop-color="${crestFill}"/>
        <stop offset="100%" stop-color="${crestFill}"/>
      </linearGradient>
    </defs>
    <rect x="${L}" y="${T}" width="${R - L}" height="${B - T}" fill="${mapBg}"/>`;

  for (let gx = 1; gx <= 5; gx++) {
    const x = L + (gx / 6) * (R - L);
    svg += `<line x1="${x.toFixed(1)}" y1="${T}" x2="${x.toFixed(1)}" y2="${B}" stroke="${gridCol}" stroke-width="0.5"/>`;
  }
  for (let alt = 0; alt <= 2500; alt += 250) {
    const y = altToY(alt);
    const isMaj = alt % 500 === 0;
    svg += `<line x1="${L}" y1="${y.toFixed(1)}" x2="${R}" y2="${y.toFixed(1)}" stroke="${gridCol}" stroke-width="${isMaj ? 0.65 : 0.4}" ${isMaj ? "" : 'stroke-dasharray="2.5,3.5"'}/>`;
    if (isMaj) {
      svg += `<text x="${L - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--ink-soft)" font-size="8.6" font-family="var(--font-mono)">${alt}m</text>`;
      for (let gx = 1; gx <= 5; gx++) {
        const x = L + (gx / 6) * (R - L);
        svg += `<path d="M${(x - 2.6).toFixed(1)},${y.toFixed(1)}h5.2M${x.toFixed(1)},${(y - 2.6).toFixed(1)}v5.2" stroke="${crossCol}" stroke-width="0.5" fill="none"/>`;
      }
    }
  }
  const zoneLbls = [
    { alt: 2250, txt: "稜線" },
    { alt: 1650, txt: "亜高山" },
    { alt: 1000, txt: "山腹" },
    { alt: 350, txt: "麓・谷" }
  ];
  for (const zl of zoneLbls) {
    svg += `<text x="${R + 5}" y="${(altToY(zl.alt) + 3).toFixed(1)}" text-anchor="start" fill="var(--ink-soft)" font-size="7.4" opacity="0.68" pointer-events="none">${zl.txt}</text>`;
  }

  if (STATE.style === "kjerag") {
    const liak = PARNASSUS_PEAKS[0];
    const hx = nxToX(liak.nx), hy = altToY(Math.max(sampleFn(liak.nx, liak.ny), 2200)) + 16;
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
      </defs>
      <circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="120" fill="url(#${svgId}_halo)"/>
    </g>`;
  }

  svg += `<path d="${dFar}" fill="${farFill}"/>`;
  svg += `<path d="${buildCrest(profFar)}" fill="none" stroke="${farStroke}" stroke-width="0.7" opacity="0.72"/>`;

  svg += `<path d="${dMain}" fill="url(#${svgId}_mainZones)"/>`;
  svg += `<g clip-path="url(#${svgId}_clipMain)" pointer-events="none">`;
  for (let alt = 100; alt <= 2400; alt += 100) {
    const y = altToY(alt);
    const is500 = alt % 500 === 0;
    svg += `<line x1="${L}" y1="${y.toFixed(1)}" x2="${R}" y2="${y.toFixed(1)}" stroke="${is500 ? contourMajor : contourMinor}" stroke-width="${is500 ? 0.8 : 0.42}"/>`;
  }
  const hachMain = buildSlopeHachures(profMain, 26);
  if (hachMain) svg += `<path d="${hachMain}" fill="none" stroke="${hachureCol}" stroke-width="0.65" stroke-linecap="round"/>`;
  svg += `</g>`;
  svg += `<path d="${buildCrest(profMain)}" fill="none" stroke="${midStroke}" stroke-width="${isLone ? 1.5 : 1.05}"/>`;

  svg += `<path d="${dSpur}" fill="${spurFill}" opacity="0.88"/>`;
  svg += `<g clip-path="url(#${svgId}_clipSpur)" pointer-events="none">`;
  for (let alt = 250; alt <= 2000; alt += 250) {
    const y = altToY(alt);
    const is500 = alt % 500 === 0;
    svg += `<line x1="${L}" y1="${y.toFixed(1)}" x2="${R}" y2="${y.toFixed(1)}" stroke="${is500 ? contourMajor : contourMinor}" stroke-width="${is500 ? 0.7 : 0.38}" opacity="0.75"/>`;
  }
  const hachSpur = buildSlopeHachures(profSpur, 18);
  if (hachSpur) svg += `<path d="${hachSpur}" fill="none" stroke="${hachureCol}" stroke-width="0.6" stroke-linecap="round"/>`;
  svg += `</g>`;
  svg += `<path d="${buildCrest(profSpur)}" fill="none" stroke="${spurStroke}" stroke-width="0.85" opacity="0.88"/>`;

  svg += `<path d="${dFore}" fill="${valleyFill}" opacity="0.94"/>`;
  svg += `<path d="${buildCrest(profFore)}" fill="none" stroke="${foreStroke}" stroke-width="0.75" opacity="0.78"/>`;

  const showTrails = !STATE.mapLayers || STATE.mapLayers.trails !== false;
  if (showTrails && typeof buildRationalTrails === "function" && STATE.works.length > 1) {
    const trailData = buildRationalTrails(STATE.works || [], STATE.questions || [], { ridgeFocus: STATE.ridgeFocus || "" });
    const allSegs = Array.isArray(trailData?.segments) ? trailData.segments : [];
    const focusDomain = STATE.ridgeFocus || (activeWork && activeWork.domain) || "";
    const segs = allSegs.filter(t => !focusDomain || t.domain === focusDomain || t.domainB === focusDomain).slice(0, 14);
    for (const seg of segs) {
      if (!seg.pts || seg.pts.length < 2) continue;
      let td = "";
      const step = Math.max(1, Math.floor(seg.pts.length / 26));
      for (let k = 0; k < seg.pts.length; k += step) {
        const pt = seg.pts[k];
        const px = pt.x != null ? pt.x : pt[0], py = pt.y != null ? pt.y : pt[1];
        const { nx: tnx, ny: tny } = mapToNorm(px, py);
        const tz = sampleFn(tnx, tny);
        td += `${k === 0 ? "M" : "L"}${nxToX(tnx).toFixed(1)},${altToY(tz).toFixed(1)} `;
      }
      const last = seg.pts[seg.pts.length - 1];
      const lpx = last.x != null ? last.x : last[0], lpy = last.y != null ? last.y : last[1];
      const { nx: lnx, ny: lny } = mapToNorm(lpx, lpy);
      td += `L${nxToX(lnx).toFixed(1)},${altToY(sampleFn(lnx, lny)).toFixed(1)}`;
      svg += `<path d="${td}" fill="none" stroke="${mapBg}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" opacity="0.74" pointer-events="none"/>`;
      svg += `<path d="${td}" fill="none" stroke="${trailCol}" stroke-width="0.92" stroke-dasharray="3.2,2.4" stroke-linecap="round" opacity="0.80" pointer-events="none"/>`;
    }
  }

  const yH0 = STATE.bandTol < 9000 ? altToY(Math.min(maxAlt, STATE.altitude + STATE.bandTol)) : T;
  const yL0 = STATE.bandTol < 9000 ? altToY(Math.max(0, STATE.altitude - STATE.bandTol)) : B;
  svg += `<rect id="${svgId}_altBand" x="${L}" y="${yH0.toFixed(1)}" width="${R - L}" height="${Math.max(4, yL0 - yH0).toFixed(1)}" fill="${actBandCol}" style="${STATE.bandTol < 9000 ? "" : "display:none"}" pointer-events="none"/>`;
  const yD = altToY(STATE.altitude);
  svg += `<line id="${svgId}_altLine" x1="${L}" y1="${yD.toFixed(1)}" x2="${R}" y2="${yD.toFixed(1)}" stroke="${actLineCol}" stroke-width="1.15" stroke-dasharray="6,4" opacity="0.92" pointer-events="none"/>`;
  svg += `<rect id="${svgId}_altBadgeRect" x="${(R + 3).toFixed(1)}" y="${(yD - 7).toFixed(1)}" width="38" height="14" rx="2" fill="${mapBg}" stroke="${actLineCol}" stroke-width="0.7" opacity="0.92" pointer-events="none"/>`;
  svg += `<text id="${svgId}_altBadgeText" x="${(R + 22).toFixed(1)}" y="${(yD + 3).toFixed(1)}" text-anchor="middle" fill="${actLineCol}" font-size="8.2" font-family="var(--font-mono)" font-weight="600" pointer-events="none">${STATE.altitude}m</text>`;

  // Peak triangulation benchmarks with TRUE 2D AABB collision avoidance
  const peakItems = PARNASSUS_PEAKS.map(p => {
    const sx = nxToX(p.nx);
    const si = Math.max(0, Math.min(S, Math.round(((p.nx + 0.96) / 1.92) * S)));
    const pAlt = Math.max(sampleFn(p.nx, p.ny), profMain[si] * 0.95);
    return { p, sx, sy: altToY(pAlt), pAlt: Math.round(p.maxAlt || pAlt) };
  }).sort((a, b) => b.pAlt - a.pAlt);

  const placedBoxes = [];
  const overlaps = (b) => placedBoxes.some(o => !(b.x2 < o.x1 || b.x1 > o.x2 || b.y2 < o.y1 || b.y1 > o.y2));

  for (const pi of peakItems) {
    const labelTxt = `${pi.p.short || pi.p.name} ${pi.pAlt}`;
    const estW = labelTxt.length * 6.4 + 12;
    const estH = 12.5;
    const candidates = [
      [0, -10], [0, -23], [-36, -15], [36, -15], [-48, -28], [48, -28], [0, -36], [-62, -10], [62, -10]
    ];
    let lx = pi.sx, ly = Math.max(T + 11, pi.sy - 10);
    for (const [ox, oy] of candidates) {
      const cx = Math.max(L + estW * 0.5 + 2, Math.min(R - estW * 0.5 - 2, pi.sx + ox));
      const cy = Math.max(T + 10, Math.min(B - 18, pi.sy + oy));
      const box = { x1: cx - estW * 0.5, y1: cy - estH + 2, x2: cx + estW * 0.5, y2: cy + 3 };
      if (!overlaps(box)) {
        lx = cx; ly = cy;
        placedBoxes.push(box);
        break;
      }
    }
    const tx = pi.sx, ty = pi.sy;
    svg += `<line x1="${tx.toFixed(1)}" y1="${(ty + 3).toFixed(1)}" x2="${tx.toFixed(1)}" y2="${B}" stroke="${midStroke}" stroke-width="0.5" stroke-dasharray="2,3" opacity="0.32" pointer-events="none"/>`;
    if (Math.hypot(lx - tx, ly - (ty - 6)) > 14) {
      svg += `<line x1="${tx.toFixed(1)}" y1="${(ty - 4).toFixed(1)}" x2="${lx.toFixed(1)}" y2="${(ly + 2).toFixed(1)}" stroke="${midStroke}" stroke-width="0.6" opacity="0.58" pointer-events="none"/>`;
    }
    svg += `<polygon points="${tx.toFixed(1)},${(ty - 3.6).toFixed(1)} ${(tx - 3.2).toFixed(1)},${(ty + 2.4).toFixed(1)} ${(tx + 3.2).toFixed(1)},${(ty + 2.4).toFixed(1)}" fill="${mapBg}" stroke="${midStroke}" stroke-width="0.95" pointer-events="none"/>`;
    svg += `<circle cx="${tx.toFixed(1)}" cy="${(ty + 0.5).toFixed(1)}" r="0.85" fill="${midStroke}" pointer-events="none"/>`;
    svg += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" fill="var(--ink)" font-size="8.0" font-weight="600" style="${haloStyle}" pointer-events="none">${esc(pi.p.short || pi.p.name)} <tspan fill="var(--ink-soft)" font-family="var(--font-mono)" font-size="7.2" font-weight="400">${pi.pAlt}</tspan></text>`;
  }

  const maxReached = Math.max(0, ...STATE.works.filter(w => w.status === "踏破済" || w.status === "殿堂").map(w => Number(w.altitude) || 0));
  if (maxReached > 0) {
    const yM = altToY(maxReached);
    svg += `<line x1="${L}" y1="${yM.toFixed(1)}" x2="${R}" y2="${yM.toFixed(1)}" stroke="var(--gold)" stroke-width="0.95" stroke-dasharray="4,3" opacity=".82" pointer-events="none"/>
      <text x="${L + 6}" y="${(yM - 4.5).toFixed(1)}" text-anchor="start" fill="var(--gold)" font-size="8.2" font-family="var(--font-mono)" font-weight="600" style="${haloStyle}" pointer-events="none">▲ 最高到達 ${fmtAlt(maxReached)}</text>`;
  }

  const filteredSideWorks = filterWorksForPinMode(STATE.works, pool, activeWork);
  const sideCoords = filteredSideWorks.map(w => {
    const nx = Math.max(-0.94, Math.min(0.94, Number(w.nx) || 0));
    const si = Math.max(0, Math.min(S, Math.round(((nx + 0.96) / 1.92) * S)));
    const capAlt = Math.max(profFar[si], profMain[si]);
    const safeZ = Math.min(Number(w.z || w.altitude || 500), capAlt);
    return { w, sx: nxToX(nx), sy: altToY(safeZ) };
  });
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < sideCoords.length; i++) {
      for (let j = i + 1; j < sideCoords.length; j++) {
        const a = sideCoords[i], b = sideCoords[j];
        const dx = b.sx - a.sx, dy = b.sy - a.sy;
        const d = Math.hypot(dx, dy);
        if (d < 10.5) {
          const push = (10.5 - d) * 0.42;
          const ux = d > 0.1 ? dx / d : ((i % 2 === 0 ? 1 : -1));
          const uy = d > 0.1 ? dy / d : -0.35;
          a.sx = Math.max(L + 8, Math.min(R - 8, a.sx - ux * push));
          b.sx = Math.max(L + 8, Math.min(R - 8, b.sx + ux * push));
          a.sy = Math.max(T + 10, Math.min(B - 8, a.sy - uy * push * 0.4));
          b.sy = Math.max(T + 10, Math.min(B - 8, b.sy + uy * push * 0.4));
        }
      }
    }
  }
  sideCoords.forEach(({ w, sx, sy }) => { svg += renderPlotDot(sx.toFixed(1), sy.toFixed(1), w, activeWork?.id === w.id || STATE.loupeWorkId === w.id, pool.some(x => x.id === w.id), "data-side-work"); });

  svg += `<rect x="${L}" y="${T}" width="${R - L}" height="${B - T}" fill="none" stroke="${foreStroke}" stroke-width="0.7" opacity="0.58" pointer-events="none"/>`;
  svg += `<line x1="${L}" y1="${B}" x2="${R}" y2="${B}" stroke="var(--ink-soft)" stroke-width="1" pointer-events="none"/>`;
  svg += `<text x="${L + 4}" y="${(B + 14).toFixed(1)}" text-anchor="start" fill="var(--ink-soft)" font-size="7.6" font-family="var(--font-mono)" opacity="0.72" pointer-events="none">W（西稜・コリュキオン）</text>`;
  svg += `<text x="${nxToX(-0.22).toFixed(1)}" y="${(B + 14).toFixed(1)}" text-anchor="middle" fill="${hydroCol}" font-size="7.8" font-style="italic" font-family="Georgia,serif" opacity="0.86" pointer-events="none">Pleistos Valley</text>`;
  svg += `<text x="${nxToX(0.32).toFixed(1)}" y="${(B + 14).toFixed(1)}" text-anchor="middle" fill="${hydroCol}" font-size="7.8" font-style="italic" font-family="Georgia,serif" opacity="0.86" pointer-events="none">Kastalia Gorge</text>`;
  svg += `<text x="${R - 4}" y="${(B + 14).toFixed(1)}" text-anchor="end" fill="var(--ink-soft)" font-size="7.6" font-family="var(--font-mono)" opacity="0.72" pointer-events="none">E（東稜・デルフォイ）</text>`;
  svg += `</svg>`;
  wrap.innerHTML = svg;

  const modeHud = document.createElement("div");
  modeHud.className = "map-zoom-hud side-mode-hud";
  modeHud.style.cssText = "right:auto;left:6px;bottom:auto;top:4px";
  modeHud.setAttribute("aria-label", "縦マップ表示切替");
  modeHud.innerHTML =
    `<button type="button" class="mzh-readout" data-smode="panoramic" style="border-left:0;padding:0 8px;font-weight:700;color:var(--seal)">全域パノラマ</button>` +
    `<button type="button" class="mzh-readout" data-smode="trail" style="padding:0 8px;opacity:.72">沿線プロファイル</button>`;
  wrap.appendChild(modeHud);
  modeHud.addEventListener("pointerdown", e => e.stopPropagation());
  modeHud.querySelectorAll("[data-smode]").forEach(b => {
    b.onclick = e => { e.stopPropagation(); STATE.sideProfileMode = b.dataset.smode; renderSideProfile(pool, activeWork, targetWrapId, svgId); };
  });

  const sideHud = document.createElement("div");
  sideHud.className = "map-zoom-hud side-pin-hud";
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
  const pickY = (cy, fast = true) => { const r = sideRect || sideEl.getBoundingClientRect(); setAltitude(Math.max(0, Math.min(1, (B - ((cy - r.top) / r.height) * H) / (B - T))) * maxAlt, true, { fast }); };
  sideEl.addEventListener("pointerdown", e => { if (e.target.hasAttribute("data-side-work")) return; drag = true; sideRect = sideEl.getBoundingClientRect(); try { sideEl.setPointerCapture(e.pointerId); } catch {} pickY(e.clientY, true); });
  sideEl.addEventListener("pointermove", e => { if (drag) pickY(e.clientY, true); }, { passive: true });
  const endSideDrag = () => { if (!drag) return; drag = false; sideRect = null; if (typeof flushPorticusHeavyUpdate === "function") flushPorticusHeavyUpdate(); };
  sideEl.addEventListener("pointerup", endSideDrag, { passive: true });
  sideEl.addEventListener("pointercancel", endSideDrag, { passive: true });
}


/**
 * Offscreen 2D USGS Survey Map Snapshot for Ex-Libris & 2D Survey Plate PNG Cards (v58)
 */
function renderPlanMapSnapshotCanvas(W = 1100, H = 620, opts = {}) {
  const dpr = Math.max(1, Math.min(2, Number(opts.dpr) || 2));
  const cv = document.createElement("canvas");
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  const ctx = cv.getContext("2d");
  if (!ctx) return cv;

  // Prefer copying the live rendered 2D plan canvas if mounted & already drawn (fastest, 100% WYSIWYG)
  const liveCtrl = PLAN_CONTROLLERS.get("planSvgWrap") || PLAN_CONTROLLERS.values().next().value;
  if (liveCtrl && liveCtrl.canvas && liveCtrl.canvas.width > 10 && liveCtrl.canvas.height > 10 && !opts.forceFresh) {
    try {
      ctx.save();
      ctx.scale(dpr, dpr);
      const pal = getPlanThemePalette();
      ctx.fillStyle = rgbCss(pal.paper, 1);
      ctx.fillRect(0, 0, W, H);
      const src = liveCtrl.canvas;
      const srcAspect = src.width / src.height;
      const dstAspect = W / H;
      let sx = 0, sy = 0, sw = src.width, sh = src.height;
      if (srcAspect > dstAspect) {
        sw = src.height * dstAspect;
        sx = (src.width - sw) * 0.5;
      } else {
        sh = src.width / dstAspect;
        sy = (src.height - sh) * 0.5;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(src, sx, sy, sw, sh, 0, 0, W, H);
      ctx.restore();
      return cv;
    } catch {}
  }

  // Fallback: render a fresh full-bleed USGS 2D survey directly offscreen
  const pal = getPlanThemePalette();
  const baseCanvas = buildPlanBaseLayer(pal);
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.fillStyle = rgbCss(pal.paper, 1);
  ctx.fillRect(0, 0, W, H);
  if (baseCanvas) {
    ctx.drawImage(baseCanvas, 0, 0, baseCanvas.width, baseCanvas.height, 0, 0, W, H);
  }
  const toSx = mx => (mx / MAP_W) * W;
  const toSy = my => (my / MAP_H) * H;

  // Trails
  const trailData = typeof buildRationalTrails === "function"
    ? buildRationalTrails(STATE.works || [], STATE.questions || [], { ridgeFocus: STATE.ridgeFocus || "" })
    : { segments: [], junctions: [], symbols: [] };

  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const isCasing of [true, false]) {
    for (const seg of (trailData.segments || [])) {
      if (!seg.pts || seg.pts.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(toSx(seg.pts[0].x), toSy(seg.pts[0].y));
      for (let k = 1; k < seg.pts.length; k++) ctx.lineTo(toSx(seg.pts[k].x), toSy(seg.pts[k].y));
      if (isCasing) {
        ctx.setLineDash([]);
        ctx.lineWidth = seg.completed ? 3.8 : 3.1;
        ctx.strokeStyle = rgbCss(pal.paper, 0.85);
      } else if (seg.isDetour) {
        ctx.setLineDash([5.5, 2.5, 1.4, 2.5]);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = rgbCss(pal.gold, 0.94);
      } else if (seg.completed) {
        ctx.setLineDash([]);
        ctx.lineWidth = 1.6 + Math.min(4, Number(seg.revisitCount) || 0) * 0.2;
        ctx.strokeStyle = rgbCss(pal.trail, 0.94);
      } else {
        ctx.setLineDash([4.2, 3.2]);
        ctx.lineWidth = 1.35;
        ctx.strokeStyle = rgbCss(pal.trail, 0.82);
      }
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);

  // Ghost Trail if active
  if (STATE.ghostRoute && Array.isArray(STATE.ghostRoute.works) && STATE.ghostRoute.works.length) {
    const gw = STATE.ghostRoute.works.filter(x => Number.isFinite(x.x) && Number.isFinite(x.y)).sort((a, b) => (a.altitude || 0) - (b.altitude || 0));
    if (gw.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(toSx(gw[0].x), toSy(gw[0].y));
      for (let k = 1; k < gw.length; k++) ctx.lineTo(toSx(gw[k].x), toSy(gw[k].y));
      ctx.setLineDash([6.5, 4]);
      ctx.lineWidth = 1.9;
      ctx.strokeStyle = rgbCss(pal.stream, 0.88);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    gw.forEach(p => {
      const sx = toSx(p.x), sy = toSy(p.y);
      ctx.beginPath();
      ctx.moveTo(sx, sy - 5); ctx.lineTo(sx + 5, sy); ctx.lineTo(sx, sy + 5); ctx.lineTo(sx - 5, sy); ctx.closePath();
      ctx.fillStyle = rgbCss(pal.paper, 0.95); ctx.fill();
      ctx.lineWidth = 1.4; ctx.strokeStyle = rgbCss(pal.stream, 0.94); ctx.stroke();
    });
  }

  // Book pins
  for (const w of (STATE.works || [])) {
    if (!Number.isFinite(w.x) || !Number.isFinite(w.y)) continue;
    const sx = toSx(w.x), sy = toSy(w.y);
    const isDone = w.status === "踏破済" || w.status === "殿堂";
    ctx.beginPath();
    ctx.arc(sx, sy, isDone ? 4.2 : 3.2, 0, Math.PI * 2);
    ctx.fillStyle = rgbCss(isDone ? pal.gold : pal.paper, 0.96);
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = rgbCss(isDone ? pal.ink : pal.trail, 0.9);
    ctx.stroke();
  }

  // Peak labels
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const p of PARNASSUS_PEAKS) {
    const mp = normToMap(p.nx, p.ny);
    const sx = toSx(mp.x), sy = toSy(mp.y);
    ctx.beginPath();
    ctx.moveTo(sx, sy - 5.5); ctx.lineTo(sx - 5, sy + 4); ctx.lineTo(sx + 5, sy + 4); ctx.closePath();
    ctx.fillStyle = rgbCss(pal.paper, 0.95); ctx.fill();
    ctx.lineWidth = 1.2; ctx.strokeStyle = rgbCss(pal.ink, 0.9); ctx.stroke();
    ctx.font = `600 11px ${pal.fontBody}`;
    ctx.lineWidth = 3.2; ctx.strokeStyle = rgbCss(pal.paper, 0.94);
    ctx.strokeText(p.name, sx, sy - 13);
    ctx.fillStyle = rgbCss(pal.ink, 0.95);
    ctx.fillText(p.name, sx, sy - 13);
  }
  ctx.restore();
  return cv;
}
