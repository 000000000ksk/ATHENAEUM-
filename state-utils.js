/**
 * @file js/core/state-utils.js
 * @role アプリ全体状態 STATE・共通ヘルパー（$, esc, toast, copyTextSafe）・正規化・登攀印・蔵書/問いCRUD
 * @depends terrain.js, data-starter.js, storage.js
 * @provides STATE, $, esc, stripCharCounts, fmtAlt, parseYearNum, formatYearLabel, findContemporaryWorks, findLocalPrereqWorks, toRoman, toast, copyTextSafe, peakInfo, extractYouTubeId, saveLS, normalizeWork, recordActivityDate, computeAscentSeals, saveWork, cycleWorkStatus, toggleWorkPin, ribbonBtnHtml, deleteWork, saveQuestion, deleteQuestion
 * @do-not-break STATE 主要プロパティ名、localStorageキー(athenaeum_activity_v6)
 */
"use strict";

/* === 4. STATE & UTILITIES === */
const STATE = {
  db:null, works:[], questions:[], room:"porticus", altitude:300, bandTol:150,
  mapMode:"both", mapZoom:1, mapPanX:0, mapPanY:0, birdYaw:28, birdPitch:30, mapExpanded:false, expMode:"plan", loupeWorkId:"", loupeNearby:[], ridgeFocus:"", porticusIndex:0,
  selectedQId:"q-time", activeWorkId:"w-3b1b", studyTab:"signum", tabulariumView:"all",
  disputatioLens:"interdisciplinary", disputatioMode:"single", colloquiumTargetId:"", qSortMode:"altitude", style:"persian", arch:"sacred-geo", theme:"nox-persica", viewMode:"pc",
  geminiKey:"", geminiModel:"gemini-2.5-flash", discoveringQId:null, discoveryLog:[],
  guideStep:0, revisitOffset:0, pinnedOnlyPorticus:false, pinnedOnlyCatalog:false, quietStudy:false, justStampedWorkId:"", folioTurnDir:"", activityDates:[], verticalText:false, deferredInstallPrompt:null, isStandalone:false, appearanceMode:"manual", horologium:{dayStyle:"hellenic",dayTheme:"marmor",nightStyle:"persian",nightTheme:"candlelight"}, solarOverride:"", solarSyncStyle:false, 
  itinerarium:{ topic:"", level:"入門・高校水準", mediaPref:"漫画・講義動画から緩やかに", stance:"学際的に広く繋げる", plan:null, loading:false, round:0, statusMsg:"" },
  lastSearchQ:"", lastSearchMode:"", lastSearchPage:1, lastSearchMeta:"", lastSearchResults:[]
};

const $ = id => document.getElementById(id);
const esc = s => String(s || "").replace(/[&<>"']/g, m => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));
const stripCharCounts = t => String(t || "").replace(/[（(]\s*(?:約\s*)?\d+\s*(?:文)?字(?:前後|程度|以内)?\s*[）)]/g, "").replace(/\s+$/g, "").trim();
const fmtAlt = a => `${Number(a || 500).toLocaleString("en-US")} m`;
function parseYearNum(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  const isBce = /(紀元前|前\d|bce|b\.c\.|bc\b)/i.test(s) || /^-\d+/.test(s);
  const m = s.match(/\d{1,4}/);
  if (!m) return null;
  const n = parseInt(m[0], 10);
  if (isNaN(n)) return null;
  return isBce ? -Math.abs(n) : n;
}
function formatYearLabel(yNum, raw = "") {
  if (yNum === null || isNaN(yNum)) return raw ? String(raw) : "年代不詳";
  return yNum < 0 ? `紀元前${Math.abs(yNum)}年` : `${yNum}年`;
}
function findContemporaryWorks(w) {
  const y = parseYearNum(w?.year);
  if (y === null) return [];
  const tol = y < 500 ? 150 : 50;
  return STATE.works
    .filter(x => x.id !== w.id && x.domain !== w.domain)
    .map(x => ({ work: x, y2: parseYearNum(x.year) }))
    .filter(o => o.y2 !== null && Math.abs(o.y2 - y) <= tol)
    .sort((a, b) => Math.abs(a.y2 - y) - Math.abs(b.y2 - y))
    .slice(0, 2);
}
function findLocalPrereqWorks(w, prereqText) {
  const curAlt = Number(w?.altitude) || 500;
  const raw = String(prereqText || "").trim();
  const quoted = [...raw.matchAll(/[『「]([^』」]+)[』」]/g)].map(m => m[1].trim()).filter(Boolean);
  const norm = normalizeAcademicQuery(raw);
  const tokens = [...new Set([
    ...quoted,
    ...norm.jaTokens,
    ...raw.replace(/[『』「」（）()・、,。]/g, " ").split(/\s+/).filter(t => t.length >= 2 && !/(前提|知識|不要|基礎|基本|初歩|レベル|概観|親しみ)/.test(t))
  ])];
  if (!tokens.length) return [];
  return STATE.works
    .filter(x => x.id !== w.id && (Number(x.altitude) || 500) < curAlt)
    .map(x => {
      const hay = `${x.title} ${x.author} ${x.hook3 || ""} ${x.imprint || ""}`.toLowerCase();
      let sc = 0;
      for (const q of quoted) if (x.title.toLowerCase().includes(q.toLowerCase())) sc += 60;
      for (const t of tokens) {
        const tl = t.toLowerCase();
        if (x.title.toLowerCase().includes(tl)) sc += 28;
        else if (hay.includes(tl)) sc += 14;
      }
      if (x.domain === w.domain) sc += 6;
      if ((Number(x.altitude) || 500) <= 450) sc += 5;
      return { work: x, sc };
    })
    .filter(o => o.sc >= 14)
    .sort((a, b) => b.sc - a.sc || a.work.altitude - b.work.altitude)
    .slice(0, 3)
    .map(o => o.work);
}
const toRoman = n => {
  let v = Math.max(1, Math.floor(n)), o = "";
  for (const [k, s] of [[1000,"M"],[900,"CM"],[500,"D"],[400,"CD"],[100,"C"],[90,"XC"],[50,"L"],[40,"XL"],[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]]) while (v >= k) { o += s; v -= k; }
  return o;
};
function toast(msg, ms = 2800, action = null) {
  const el = $("toast");
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button class="btn btn-sm btn-accent" style="padding:2px 10px;min-height:28px" id="toastActBtn" type="button">${esc(action.label)}</button>` : ""}`;
  el.classList.add("show");
  if (action && $("toastActBtn")) $("toastActBtn").onclick = () => { el.classList.remove("show"); action.onClick(); };
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), action ? Math.max(ms, 6200) : ms);
}
function copyTextSafe(text, msg = "クリップボードへ複写しました") {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text).then(() => toast(msg)).catch(() => fallbackCopy(text, msg));
  fallbackCopy(text, msg);
}
function fallbackCopy(text, msg) {
  const ta = document.createElement("textarea"); ta.value = text; ta.style.cssText = "position:fixed;opacity:0";
  document.body.appendChild(ta); ta.select();
  try { document.execCommand("copy"); toast(msg); } catch { toast("複写に失敗しました"); }
  ta.remove();
}
const peakInfo = id => PARNASSUS_PEAKS.find(p => p.id === id) || PARNASSUS_PEAKS[0];
const extractYouTubeId = u => (String(u || "").match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i) || [])[1] || "";
const saveLS = () => { try { localStorage.setItem(LS_FALLBACK, JSON.stringify({ works:STATE.works, questions:STATE.questions })); } catch {} };
const normalizeWork = w => {
  w.status = normalizeStatus(w.status);
  w.pinned = Boolean(w.pinned);
  if (!w.progress) w.progress = { chapter:"", cur:0, total:100, unit:"頁", pct:0, pauseNote:"" };
  if (w.progress.location && !w.progress.chapter) w.progress.chapter = w.progress.location;
  if (!w.updatedAt) w.updatedAt = "2026-11-15";
  if (!Array.isArray(w.marginalia)) w.marginalia = [];
  if (!Array.isArray(w.aporias)) w.aporias = [];
  if (!Array.isArray(w.prereqs)) w.prereqs = [];
  if (!Array.isArray(w.checkedPrereqs)) w.checkedPrereqs = [];
  if (!Array.isArray(w.questionIds)) w.questionIds = [];
  if (w.hook3) w.hook3 = stripCharCounts(w.hook3);
  if (w.aiBridge) w.aiBridge = stripCharCounts(w.aiBridge);
  if (w.jaSubtitle) w.jaSubtitle = stripCharCounts(w.jaSubtitle);
  if (w.quote) w.quote = stripCharCounts(w.quote);
  if (!w.quoteType) w.quoteType = "";
  const c = computeBookCoord(w);
  w.nx = c.nx; w.ny = c.ny; w.z = c.z; w.x = c.x; w.y = c.y;
  return w;
};
const formatProgressStr = pr => !pr ? "" : [pr.chapter, (pr.cur > 0 && pr.total > 0) ? `${pr.cur} / ${pr.total}${pr.unit || "頁"}` : ""].filter(Boolean).join(" · ");
const getWorkById = id => STATE.works.find(w => w.id === id) || STATE.works[0];
const ribbonClass = s => s==="登攀中"?"status-reading":s==="踏破済"?"status-done":s==="殿堂"?"status-hall":"";
const waxClass = s => s==="踏破済"?"done":s==="殿堂"?"hall":s==="登攀中"?"":"unread";
const normKey = (t, a) => `${String(t||"").toLowerCase().replace(/[\s ・：:（）()「」『』\-—]/g,"").slice(0,28)}::${String(a||"").toLowerCase().replace(/[\s ]/g,"").slice(0,10)}`;

function recordActivityDate(dateStr = new Date().toISOString().slice(0, 10)) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return;
  if (!Array.isArray(STATE.activityDates)) STATE.activityDates = [];
  if (!STATE.activityDates.includes(dateStr)) {
    STATE.activityDates.push(dateStr);
    STATE.activityDates.sort();
    try { localStorage.setItem("athenaeum_activity_v6", JSON.stringify(STATE.activityDates)); } catch {}
  }
}

function computeAscentSeals() {
  const done = STATE.works.filter(w => w.status === "踏破済" || w.status === "殿堂");
  // 1. 等高線の旅人: same altitude band (or within ±150m of a done work) with >=3 distinct domains
  let contourTraveler = false;
  for (const w of done) {
    const doms = new Set(done.filter(x => Math.abs((Number(x.altitude)||500) - (Number(w.altitude)||500)) <= 150).map(x => x.domain));
    if (doms.size >= 3) { contourTraveler = true; break; }
  }
  // 2. 四層登頂: all 4 altitude tiers have >=1 done work
  const tiers = [[0,450],[451,950],[951,1750],[1751,3000]];
  const fourTiers = tiers.every(([lo, hi]) => done.some(w => w.altitude >= lo && w.altitude <= hi));
  // 3. 越境者: all 6 peaks have >=1 work in library
  const allPeaks = PARNASSUS_PEAKS.every(p => STATE.works.some(w => w.domain === p.id));
  // 4. 多読の司書: >=10 done/hall works
  const tenDone = done.length >= 10;
  return [
    { id:"contour", name:"等高線の旅人", glyph:"⇄", desc:"同標高帯で3峰以上を踏破", earned: contourTraveler },
    { id:"fourtier", name:"四層登頂", glyph:"△", desc:"麓〜主峰の全4層で各1冊以上踏破", earned: fourTiers },
    { id:"crosser", name:"越境者", glyph:"❖", desc:"全6峰に各1冊以上を収蔵", earned: allPeaks },
    { id:"librarian", name:"多読の司書", glyph:"✦", desc:"踏破・殿堂が10冊以上", earned: tenDone }
  ];
}

async function saveWork(w, touchDate = true) {
  normalizeWork(w);
  if (touchDate) {
    const today = new Date().toISOString().slice(0, 10);
    w.updatedAt = today;
    recordActivityDate(today);
  }
  if (typeof w.x !== "number" || typeof w.y !== "number") {
    const pos = findContourCoord(w.domain || "phil", w.altitude || 500, STATE.works.length + 1);
    w.x = pos.x; w.y = pos.y;
  }
  const idx = STATE.works.findIndex(x => x.id === w.id);
  if (idx >= 0) STATE.works[idx] = w; else STATE.works.unshift(w);
  await idbPut(STATE.db, "works", w); saveLS();
}
async function cycleWorkStatus(w) {
  w.status = STATUSES[(STATUSES.indexOf(normalizeStatus(w.status)) + 1) % STATUSES.length];
  if (w.status === "踏破済" || w.status === "殿堂") {
    if (w.progress) w.progress.pct = 100;
    STATE.justStampedWorkId = w.id;
    clearTimeout(cycleWorkStatus._st);
    cycleWorkStatus._st = setTimeout(() => { STATE.justStampedWorkId = ""; }, 600);
  }
  await saveWork(w);
  toast(`『${w.title}』を「${w.status}」へ更新しました`);
}
async function toggleWorkPin(w) {
  if (!w) return;
  w.pinned = !w.pinned;
  await saveWork(w);
  toast(w.pinned ? `『${w.title}』に栞を挟みました（重点保存）` : `『${w.title}』の栞を外しました`);
}
const ribbonBtnHtml = (w, idAttr, extraClass = "") => `<button type="button" class="silk-ribbon ${ribbonClass(w.status)} ${w.pinned?"is-pinned":""} ${extraClass}" ${idAttr} aria-pressed="${w.pinned?"true":"false"}" title="${w.pinned?"重点保存中（タップで栞を外す）":"タップで栞を挟む（重点保存）"}">${w.pinned?"✦":""}</button>`;
async function deleteWork(id) { STATE.works = STATE.works.filter(w => w.id !== id); await idbDelete(STATE.db, "works", id); saveLS(); }
async function saveQuestion(q) { const i = STATE.questions.findIndex(x => x.id === q.id); if (i >= 0) STATE.questions[i] = q; else STATE.questions.push(q); await idbPut(STATE.db, "questions", q); saveLS(); }
async function deleteQuestion(qid) {
  STATE.questions = STATE.questions.filter(q => q.id !== qid); await idbDelete(STATE.db, "questions", qid);
  for (const w of STATE.works) if (w.questionIds?.includes(qid)) { w.questionIds = w.questionIds.filter(id => id !== qid); await idbPut(STATE.db, "works", w); }
  saveLS();
}

/* === v59: FAST ALTITUDE DEBOUNCER & ALONG-TRAIL ELEVATION PROFILE === */
function createRafDebouncer(fn, delayMs = 120) {
  let tid = 0, raf = 0;
  return {
    schedule() {
      if (tid) clearTimeout(tid);
      tid = setTimeout(() => {
        tid = 0;
        if (raf) cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => { raf = 0; fn(); });
      }, delayMs);
    },
    flush() {
      if (tid) { clearTimeout(tid); tid = 0; }
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      fn();
    },
    cancel() {
      if (tid) { clearTimeout(tid); tid = 0; }
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }
  };
}

function computeTrailElevationProfile(works, questions, opts = {}) {
  const list = Array.isArray(works) ? works : [];
  const qList = Array.isArray(questions) ? questions : [];
  const focusDomain = opts.ridgeFocus || (opts.activeWork && opts.activeWork.domain) || "";
  const trailData = typeof buildRationalTrails === "function"
    ? buildRationalTrails(list, qList, { ridgeFocus: opts.ridgeFocus || "" })
    : { segments: [], junctions: [], symbols: [] };

  let segs = (trailData.segments || []).filter(s => s && Array.isArray(s.pts) && s.pts.length >= 2);
  if (focusDomain) {
    const domSegs = segs.filter(s => s.domain === focusDomain || s.domainB === focusDomain);
    if (domSegs.length) segs = domSegs;
  }
  segs = segs.slice().sort((a, b) =>
    Math.min(Number(a.from?.altitude) || 0, Number(a.to?.altitude) || 0) -
    Math.min(Number(b.from?.altitude) || 0, Number(b.to?.altitude) || 0)
  ).slice(0, 10);

  const sampleEl = typeof samplePlanElevation === "function"
    ? (x, y) => samplePlanElevation(x, y)
    : (x, y) => 600;

  const samples = [];
  const nodes = [];
  const hazards = [];
  const seenWorkIds = new Set();
  const KM_PER_PX = 0.016; // Parnassus map scale (~14km across full width)
  let cumDist = 0, totalGain = 0, totalLoss = 0, maxGradePct = 0;
  let maxAltM = 0, minAltM = 3000;

  const pushSample = (x, y, altOverride, isDetour) => {
    const alt = Math.max(0, Math.min(2650, Number.isFinite(altOverride) ? altOverride : sampleEl(x, y)));
    if (samples.length) {
      const prev = samples[samples.length - 1];
      const dPx = Math.hypot(x - prev.x, y - prev.y);
      const dKm = dPx * KM_PER_PX;
      if (dKm < 0.01) return;
      cumDist += dKm;
      const da = alt - prev.alt;
      if (da > 0) totalGain += da; else totalLoss += -da;
      if (dKm >= 0.04) {
        const grade = Math.abs(da) / (dKm * 1000) * 100;
        if (grade > maxGradePct && grade < 140) maxGradePct = grade;
      }
    }
    if (alt > maxAltM) maxAltM = alt;
    if (alt < minAltM) minAltM = alt;
    samples.push({ distKm: cumDist, alt, x, y, isDetour: Boolean(isDetour) });
  };

  if (segs.length) {
    for (let sIdx = 0; sIdx < segs.length; sIdx++) {
      const seg = segs[sIdx];
      const pts = seg.pts;
      if (sIdx > 0 && samples.length) {
        // Gentle bridge gap between disconnected trail segments
        cumDist += 0.25;
      }
      const startDist = cumDist;
      const step = Math.max(1, Math.floor(pts.length / 22));
      for (let k = 0; k < pts.length; k += step) {
        const p = pts[k];
        pushSample(p.x, p.y, p.alt, seg.isDetour);
      }
      const last = pts[pts.length - 1];
      pushSample(last.x, last.y, last.alt, seg.isDetour);
      const endDist = cumDist;

      if (seg.isSteep) {
        const midPt = pts[Math.floor(pts.length * 0.5)];
        hazards.push({
          distKm: (startDist + endDist) * 0.5,
          alt: Number.isFinite(midPt.alt) ? midPt.alt : sampleEl(midPt.x, midPt.y),
          dAlt: seg.dAlt || 0,
          label: "急登"
        });
      }
      for (const [wObj, dAt] of [[seg.from, startDist], [seg.to, endDist]]) {
        if (!wObj || !wObj.id || seenWorkIds.has(wObj.id)) continue;
        seenWorkIds.add(wObj.id);
        nodes.push({
          work: wObj,
          distKm: dAt,
          alt: Math.max(40, Math.min(2550, Number(wObj.altitude) || sampleEl(wObj.x || 0, wObj.y || 0))),
          isBc: Boolean(wObj.camp && wObj.camp.active),
          bcSpot: String(wObj.camp?.spot || "").trim(),
          isRef: wObj.nodeRole === "ref",
          isDetour: Boolean(wObj.detourOf)
        });
      }
    }
  } else {
    // Fallback when fewer than 2 connected works exist: plot works sorted by altitude
    const sorted = (focusDomain ? list.filter(w => w.domain === focusDomain) : list)
      .slice()
      .sort((a, b) => (Number(a.altitude) || 0) - (Number(b.altitude) || 0));
    sorted.forEach((w, idx) => {
      const alt = Math.max(40, Math.min(2550, Number(w.altitude) || 500));
      const d = idx * 1.1;
      cumDist = d;
      if (idx > 0) {
        const da = alt - samples[samples.length - 1].alt;
        if (da > 0) totalGain += da; else totalLoss += -da;
      }
      if (alt > maxAltM) maxAltM = alt;
      if (alt < minAltM) minAltM = alt;
      samples.push({ distKm: d, alt, x: w.x || 0, y: w.y || 0, isDetour: Boolean(w.detourOf) });
      nodes.push({
        work: w, distKm: d, alt,
        isBc: Boolean(w.camp && w.camp.active),
        bcSpot: String(w.camp?.spot || "").trim(),
        isRef: w.nodeRole === "ref",
        isDetour: Boolean(w.detourOf)
      });
    });
  }

  const pk = focusDomain && typeof PARNASSUS_PEAKS !== "undefined"
    ? PARNASSUS_PEAKS.find(p => p.id === focusDomain)
    : null;
  return {
    samples,
    nodes,
    hazards,
    totalDistKm: Math.max(0.5, Math.round(cumDist * 10) / 10),
    totalGainM: Math.round(totalGain),
    totalLossM: Math.round(totalLoss),
    maxAltM: maxAltM > 0 ? Math.round(maxAltM) : 2457,
    minAltM: minAltM < 3000 ? Math.round(minAltM) : 0,
    maxGradePct: Math.round(maxGradePct),
    routeLabel: pk ? `${pk.short || pk.name} 縦走ルート` : "パルナッソス主幹ルート"
  };
}
