/**
 * @file js/ui/porticus-map.js
 * @role 静音書斎切替・測高尺(ALTIMETRUM)・平面等高線SVG・東西断面SVG・ピンルーペ・色変換ヘルパー・点表示密度制御
 * @depends terrain.js, state-utils.js, porticus-bird3d.js/porticus-folio.js（実行時参照）
 * @provides MAP_PIN_MODE_LS_KEY, MAP_PIN_MODES, getMapPinMode, getMapPinModeLabel, filterWorksForPinMode, syncAllMapPinHudButtons, setMapPinMode, cycleMapPinMode, syncQuietStudyUI, toggleQuietStudy, setAltitude, getBandPool, renderAltimetrum, renderPlotDot, renderMapLoupe, handleMapPinTap, parseColorRgb, mixRgb, rgbCss, rgbLum, renderPlanMap, renderSideProfile
 * @do-not-break #altimetrumSvgWrap, #planSvgWrap, #sideSvgWrap, #mapLoupeSlot, localStorageキー(athenaeum_quiet_v6, athenaeum_pin_density_v46)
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

  // Refresh active 2D plan controllers without rebuilding contours
  PLAN_CONTROLLERS.forEach(c => {
    if (c && c.svg && document.body.contains(c.svg) && typeof c.refreshPins === "function") {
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
    // Drone-altimeter progressive horizontal + vertical hatching scale with bold sans numerals & 1 orbital-orange line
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

/* Feature 3: Status-Differentiated Map Dots */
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
    out += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--accent-wash)" stroke="${isAct?'var(--seal)':'var(--seal)'}" stroke-width="1.6" pointer-events="none"/>`;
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

const PLAN_CONTROLLERS = new Map();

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

function buildPlanPinLayerHtml(pool, activeWork, zoom) {
  const pinMode = getMapPinMode();
  if (pinMode === "none") return "";

  const poolSet = new Set(pool.map(x => x.id));
  const activeId = activeWork?.id || "";
  const loupeId = STATE.loupeWorkId || "";
  const focusRidge = STATE.ridgeFocus || "";
  const works = filterWorksForPinMode(STATE.works || [], pool, activeWork);
  const z = Math.max(1.0, Number(zoom) || 1.0);
  const useCluster = pinMode === "std" && works.length >= 26 && z < 2.35;
  const clusterR = Math.max(10, 22 / z);

  if (!useCluster) {
    let out = "";
    works.forEach(w => {
      out += renderPlotDot(w.x, w.y, w, activeId === w.id || loupeId === w.id, poolSet.has(w.id), "data-map-work");
    });
    return out;
  }

  const standalone = [];
  const candidates = [];
  for (let i = 0; i < works.length; i++) {
    const w = works[i];
    const isAct = activeId === w.id || loupeId === w.id;
    if (isAct || w.pinned) standalone.push({ w, isAct });
    else candidates.push(w);
  }

  // Greedy spatial clustering grouped by ridge focus visibility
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

  let out = "";
  const scaleInv = Math.max(0.58, Math.min(1.0, 1 / Math.sqrt(z)));
  for (let c = 0; c < clusters.length; c++) {
    const cl = clusters[c];
    if (cl.items.length === 1) {
      const w = cl.items[0];
      out += renderPlotDot(w.x, w.y, w, false, poolSet.has(w.id), "data-map-work");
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

  for (let i = 0; i < standalone.length; i++) {
    const { w, isAct } = standalone[i];
    out += renderPlotDot(w.x, w.y, w, isAct, poolSet.has(w.id), "data-map-work");
  }
  return out;
}

function renderPlanMap(pool, activeWork, targetWrapId = "planSvgWrap", svgId = "planMapSvg") {
  const wrap = $(targetWrapId); if (!wrap) return;
  const tol = STATE.bandTol, targetAlt = STATE.altitude;
  // Pull back default panorama viewBox by 18% so outermost contours never clip
  const baseVw = MAP_W * 1.18, baseVh = MAP_H * 1.18;
  const vw = baseVw / STATE.mapZoom, vh = baseVh / STATE.mapZoom;
  const minVx = -(baseVw - MAP_W) * 0.5 - 30, maxVx = MAP_W - vw + (baseVw - MAP_W) * 0.5 + 30;
  const minVy = -(baseVh - MAP_H) * 0.5 - 24, maxVy = MAP_H - vh + (baseVh - MAP_H) * 0.5 + 24;
  const vx = Math.max(minVx, Math.min(maxVx, (MAP_W - vw) * 0.5 + STATE.mapPanX));
  const vy = Math.max(minVy, Math.min(maxVy, (MAP_H - vh) * 0.5 + STATE.mapPanY));

  let svg = `<svg class="map-svg plan-svg" id="${svgId}" viewBox="${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}" preserveAspectRatio="xMidYMid meet">`;
  // 1. Subtle hypsometric tinting layers (merged into 2 combined <path> elements to minimize SVG DOM nodes)
  let hypsoEven = "", hypsoOdd = "";
  for (let i = 0; i < HYPSO_BANDS.length; i++) {
    if (i % 2 === 0) hypsoEven += HYPSO_BANDS[i].d;
    else hypsoOdd += HYPSO_BANDS[i].d;
  }
  if (hypsoEven) svg += `<path d="${hypsoEven}" fill="var(--accent)" fill-rule="nonzero" opacity="0.055" pointer-events="none"/>`;
  if (hypsoOdd) svg += `<path d="${hypsoOdd}" fill="var(--ink)" fill-rule="nonzero" opacity="0.045" pointer-events="none"/>`;
  // 1.5 Style-specific cartographic overlay (compass arc for drafting-sf, survey frame for lone-trail)
  if (STATE.arch === "drafting-sf") {
    svg += `<g pointer-events="none" opacity="0.38"><circle cx="${(MAP_W*0.52).toFixed(1)}" cy="${(MAP_H*0.48).toFixed(1)}" r="142" fill="none" stroke="var(--accent)" stroke-width="0.7" stroke-dasharray="4,4"/><line x1="24" y1="${MAP_H-28}" x2="${MAP_W-24}" y2="28" stroke="var(--accent)" stroke-width="0.55" opacity="0.65"/></g>`;
  } else if (STATE.style === "lone-trail") {
    svg += `<g pointer-events="none" opacity="0.45"><path d="M18 32V18H32M${MAP_W-32} 18H${MAP_W-18}V32M18 ${MAP_H-32}V${MAP_H-18}H32M${MAP_W-32} ${MAP_H-18}H${MAP_W-18}V${MAP_H-32}" fill="none" stroke="#111312" stroke-width="1.6"/></g>`;
  }
  // 2. Contour lines batched by style into at most 5 <path> elements (massive DOM reduction)
  const isLoneMap = STATE.style === "lone-trail";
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
  if (dBaseMinor) svg += `<path d="${dBaseMinor}" fill="none" stroke="${isLoneMap?"#3a3e38":"var(--rule-strong)"}" stroke-width="${isLoneMap?0.48:0.38}" opacity="${isLoneMap?0.44:0.34}" pointer-events="none"/>`;
  if (dBaseIndex) svg += `<path d="${dBaseIndex}" fill="none" stroke="${isLoneMap?"#111312":"var(--gold)"}" stroke-width="${isLoneMap?1.55:1.45}" opacity="${isLoneMap?0.92:0.88}" pointer-events="none"/>`;
  if (dBandMinor) svg += `<path d="${dBandMinor}" fill="none" stroke="${isLoneMap?"#111312":"var(--accent-line)"}" stroke-width="${isLoneMap?0.82:0.72}" opacity="${isLoneMap?0.88:0.80}" pointer-events="none"/>`;
  if (dBandIndex) svg += `<path d="${dBandIndex}" fill="none" stroke="${isLoneMap?"#111312":"var(--accent-line)"}" stroke-width="${isLoneMap?1.75:1.65}" opacity="${isLoneMap?0.92:0.84}" pointer-events="none"/>`;
  if (dExact) svg += `<path d="${dExact}" fill="none" stroke="${isLoneMap?"#f29100":"var(--accent)"}" stroke-width="${isLoneMap?2.9:2.3}" opacity="${isLoneMap?1:0.98}" pointer-events="none"/>`;
  // 3. Book pins & zoom-adaptive clusters (drawn beneath peak halos so peak names always remain readable)
  svg += `<g id="${svgId}_pins">${buildPlanPinLayerHtml(pool, activeWork, STATE.mapZoom)}</g>`;
  // 4. All 6 Peaks with uniform clarity & background halo
  const haloStyle = 'paint-order:stroke;stroke:var(--map-bg);stroke-width:4px;stroke-linejoin:round';
  PARNASSUS_PEAKS.forEach(p => {
    const mp = normToMap(p.nx, p.ny), px = mp.x, py = mp.y, dim = STATE.ridgeFocus && STATE.ridgeFocus !== p.id;
    svg += `<g opacity="${dim ? 0.42 : 1}" pointer-events="none">
      <polygon points="${px.toFixed(1)},${(py-5.5).toFixed(1)} ${(px-5).toFixed(1)},${(py+3.5).toFixed(1)} ${(px+5).toFixed(1)},${(py+3.5).toFixed(1)}" fill="var(--map-bg)" stroke="var(--gold)" stroke-width="1.25"/>
      <circle cx="${px.toFixed(1)}" cy="${(py+0.5).toFixed(1)}" r="1.25" fill="var(--gold)"/>
      <text x="${px.toFixed(1)}" y="${(py-9).toFixed(1)}" text-anchor="middle" fill="var(--ink)" font-size="10.2" font-weight="600" style="${haloStyle}">${esc(p.name)}</text>
      <text x="${px.toFixed(1)}" y="${(py+14.5).toFixed(1)}" text-anchor="middle" fill="var(--ink-soft)" font-size="8.2" font-family="var(--font-mono)" style="${haloStyle}">${esc(p.disc)} · ${p.maxAlt}m</text>
    </g>`;
  });
  svg += `</svg>`;
  wrap.innerHTML = svg;

  // Cancel any prior animation frame for this wrap before replacing controller
  const prevCtrl = PLAN_CONTROLLERS.get(targetWrapId);
  if (prevCtrl?.raf) { cancelAnimationFrame(prevCtrl.raf); prevCtrl.raf = 0; }

  // Compact archival vernier zoom & pin density HUD (bottom-right of 2D plan map)
  const hud = document.createElement("div");
  hud.className = "map-zoom-hud";
  hud.setAttribute("aria-label", "地図ズーム・点表示操作");
  hud.innerHTML =
    `<button type="button" class="mzh-readout mzh-pin-btn" data-mzh="pins" style="border-left:0;padding:0 7px;white-space:nowrap" title="点の表示数切替（非表示 / 少 / 標準 / 全表示）">点:${getMapPinModeLabel()}</button>` +
    `<button type="button" class="mzh-btn" data-mzh="out" aria-label="ズームアウト" title="縮小">−</button>` +
    `<button type="button" class="mzh-readout" data-mzh="reset" title="タップで全景リセット">${STATE.mapZoom.toFixed(1)}×</button>` +
    `<button type="button" class="mzh-btn" data-mzh="in" aria-label="ズームイン" title="拡大">＋</button>`;
  wrap.appendChild(hud);
  syncAllMapPinHudButtons();

  const mapEl = $(svgId);
  const tip = targetWrapId === "planSvgWrap" ? $("mapTooltip") : null;
  const readoutEl = hud.querySelector('[data-mzh="reset"]');
  const MIN_Z = 1.0, MAX_Z = 4.5;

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
    // Account for preserveAspectRatio="xMidYMid meet" letterboxing
    const scale = Math.min(r.width / c.cw, r.height / c.ch);
    const drawW = c.cw * scale, drawH = c.ch * scale;
    const offX = (r.width - drawW) * 0.5, offY = (r.height - drawH) * 0.5;
    const ux = Math.max(0, Math.min(1, (clientX - r.left - offX) / Math.max(1, drawW)));
    const uy = Math.max(0, Math.min(1, (clientY - r.top - offY) / Math.max(1, drawH)));
    return { x: c.vx + ux * c.cw, y: c.vy + uy * c.ch, ux, uy, scale };
  };

  let lastClusterBucket = Math.round(STATE.mapZoom * 4);
  const bindPinTooltips = () => {
    if (!tip) return;
    wrap.querySelectorAll("[data-map-work]").forEach(el => {
      const w = getWorkById(el.dataset.mapWork);
      el.addEventListener("pointerenter", () => {
        if (!w) return;
        tip.innerHTML = `<span><strong>${esc(w.title)}</strong>（${esc(w.status)}）</span><span class="numeral" style="color:var(--gold)">${fmtAlt(w.altitude)}</span>`;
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
  const refreshPinLayer = () => {
    const pinGroup = $(`${svgId}_pins`);
    if (pinGroup) {
      pinGroup.innerHTML = buildPlanPinLayerHtml(pool, activeWork, STATE.mapZoom);
      bindPinTooltips();
    }
  };
  const refreshClusterLayerIfNeeded = () => {
    const bucket = Math.round(STATE.mapZoom * 4);
    if (bucket === lastClusterBucket) return;
    lastClusterBucket = bucket;
    if (getMapPinMode() === "std" && STATE.works.length >= 26) {
      refreshPinLayer();
    }
  };
  const applyViewBox = () => {
    const c = clampPan(STATE.mapZoom, STATE.mapPanX, STATE.mapPanY);
    STATE.mapPanX = c.panX;
    STATE.mapPanY = c.panY;
    mapEl.setAttribute("viewBox", `${c.vx.toFixed(2)} ${c.vy.toFixed(2)} ${c.cw.toFixed(2)} ${c.ch.toFixed(2)}`);
    if (readoutEl) readoutEl.textContent = `${STATE.mapZoom.toFixed(1)}×`;
    refreshClusterLayerIfNeeded();
  };

  const ctrl = {
    svg: mapEl,
    raf: 0,
    targetZoom: STATE.mapZoom,
    targetPanX: STATE.mapPanX,
    targetPanY: STATE.mapPanY,
    animating: false,
    velX: 0,
    velY: 0,
    inertiaActive: false,
    refreshPins: refreshPinLayer,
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

  // Hover tooltips for pins & clusters (desktop)
  bindPinTooltips();

  // HUD button handlers (stop propagation so map pan never triggers)
  hud.addEventListener("pointerdown", e => e.stopPropagation());
  hud.addEventListener("click", e => {
    e.stopPropagation();
    const act = e.target.closest("[data-mzh]")?.dataset.mzh;
    if (act === "pins") cycleMapPinMode();
    else if (act === "in") ctrl.zoomBy(1.38);
    else if (act === "out") ctrl.zoomBy(1 / 1.38);
    else if (act === "reset") ctrl.resetView();
  });

  // Native map-app pointer engine: 1-finger pan + inertia (NO single-finger double-tap zoom), 2-finger pinch-zoom + pan, tap-to-pin
  const pointers = new Map();
  let gestureMode = "none"; // "single" | "pinch"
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
      // Pan by midpoint delta first
      STATE.mapPanX -= (m.midX - prevMidX) / Math.max(0.2, scale);
      STATE.mapPanY -= (m.midY - prevMidY) / Math.max(0.2, scale);
      applyViewBox();
      // Then anchor-zoom around midpoint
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
      // Seamless handoff from 2-finger pinch to 1-finger pan (zero jump)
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

  // Cursor-anchored smooth wheel & trackpad-pinch zoom (zero SVG DOM rebuild!)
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
  // Kjerag (Karlan Sanctuary) Easter Egg: Ethereal Iridescent Solar Halo (日暈・ハロ) behind Liakoura summit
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

  // Vertical survey guide lines & short labels for the 6 peaks (with horizontal collision avoidance)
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

  // Compact vernier pin density HUD on side profile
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
