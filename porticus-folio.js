/**
 * @file js/ui/porticus-folio.js
 * @role Room I (PORTICUS) 抜粋抄カード・測量録(MENSURA)・再訪ボックス・renderPorticus 本体
 * @depends terrain.js, state-utils.js, ornaments.js, search.js, porticus-map.js, porticus-bird3d.js, exlibris-share.js, engines/art-engine.js
 * @provides selectWorkOnAtlas, findCrossPeakWork, findNextAltitudeWork, renderBalanceSvgPanel, jumpToWorkOnMap, renderRevisitBox, renderPorticus
 * @do-not-break #excerptFolio, #revisitSlot, #bandStripRow, localStorageキー(athenaeum_vertical_v6)
 */
"use strict";

function selectWorkOnAtlas(workId, { direct = false } = {}) {
  const w = getWorkById(workId); if (!w) return;
  if (STATE.bandTol < 9000 && Math.abs(w.altitude - STATE.altitude) > STATE.bandTol) STATE.altitude = Math.round(w.altitude/50)*50;
  STATE.porticusIndex = Math.max(0, getBandPool().findIndex(x => x.id === w.id));
  if (!direct) { STATE.loupeWorkId = w.id; STATE.loupeNearby = [w.id]; }
  renderPorticus();
}
function findCrossPeakWork(w) {
  if (!w) return null;
  const alt = Number(w.altitude) || 500;
  const other = STATE.works.filter(x => x.id !== w.id && x.domain !== w.domain);
  if (!other.length) return null;
  const near = other.filter(x => Math.abs((Number(x.altitude) || 500) - alt) <= 150);
  const pool = near.length ? near : other;
  const active = pool.filter(x => x.status === "未踏" || x.status === "登攀中");
  const pickFrom = active.length ? active : pool;
  pickFrom.sort((a, b) => Math.abs((Number(a.altitude) || 500) - alt) - Math.abs((Number(b.altitude) || 500) - alt));
  return pickFrom[0] || null;
}

function findNextAltitudeWork(w) {
  if (!w) return null;
  const alt = Number(w.altitude) || 500;
  const bandOf = a => a <= 450 ? 1 : a <= 950 ? 2 : a <= 1750 ? 3 : 4;
  const curBand = bandOf(alt);
  const qIds = w.questionIds || [];
  const higher = STATE.works.filter(x => x.id !== w.id && (Number(x.altitude) || 500) > alt && x.status !== "踏破済" && x.status !== "殿堂");
  const sameQ = qIds.length ? higher.filter(x => x.questionIds?.some(q => qIds.includes(q))) : [];
  const sameDom = higher.filter(x => x.domain === w.domain);
  const nextBandFirst = arr => {
    const nb = arr.filter(x => bandOf(Number(x.altitude) || 500) === curBand + 1);
    const list = nb.length ? nb : arr;
    return list.slice().sort((a, b) => (Number(a.altitude) || 500) - (Number(b.altitude) || 500))[0] || null;
  };
  return nextBandFirst(sameQ) || nextBandFirst(sameDom) || nextBandFirst(higher);
}

function renderBalanceSvgPanel() {
  const counts = PARNASSUS_PEAKS.map(p => {
    const all = STATE.works.filter(w => w.domain === p.id);
    const done = all.filter(w => w.status === "踏破済" || w.status === "殿堂");
    return { disc: p.disc, total: all.length, done: done.length };
  });
  const maxC = Math.max(4, ...counts.map(c => c.total));
  const cx = 150, cy = 122, R = 78;
  const pt = (i, ratio) => {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / 6;
    return [cx + Math.cos(ang) * R * ratio, cy + Math.sin(ang) * R * ratio];
  };
  let radar = `<svg viewBox="0 0 300 245" style="width:100%;max-width:300px;height:auto;display:block;margin:0 auto">`;
  [0.33, 0.66, 1].forEach(r => {
    const pts = Array.from({ length: 6 }, (_, i) => pt(i, r).map(v => v.toFixed(1)).join(",")).join(" ");
    radar += `<polygon points="${pts}" fill="none" stroke="var(--rule-strong)" stroke-width="${r===1?1:.6}" opacity="${r===1?.75:.45}"/>`;
  });
  for (let i = 0; i < 6; i++) {
    const [x, y] = pt(i, 1), [lx, ly] = pt(i, 1.24);
    radar += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--rule)" stroke-width=".7"/>`;
    radar += `<text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="middle" fill="var(--ink-soft)" font-size="9.5" font-family="var(--font-body)">${esc(counts[i].disc)}</text>`;
    radar += `<text x="${lx.toFixed(1)}" y="${(ly + 14).toFixed(1)}" text-anchor="middle" fill="var(--gold)" font-size="8.5" font-family="var(--font-mono)">${counts[i].done}/${counts[i].total}</text>`;
  }
  const polyAll = counts.map((c, i) => pt(i, Math.max(0.12, c.total / maxC)).map(v => v.toFixed(1)).join(",")).join(" ");
  const polyDone = counts.map((c, i) => pt(i, Math.max(0.08, c.done / maxC)).map(v => v.toFixed(1)).join(",")).join(" ");
  radar += `<polygon points="${polyAll}" fill="var(--accent-wash)" stroke="var(--accent)" stroke-width="1.6"/>`;
  radar += `<polygon points="${polyDone}" fill="var(--gold-wash)" stroke="var(--gold)" stroke-width="1.5"/>`;
  radar += `<text x="150" y="238" text-anchor="middle" fill="var(--ink-faint)" font-size="9" font-family="var(--font-mono)">■ 蔵書数（青緑）  ■ 踏破済・殿堂（金）</text></svg>`;

  const tiers = [
    { lbl: "第4層 主峰 (1800–2450m)", min: 1751, max: 3000, wTop: 22, wBot: 68 },
    { lbl: "第3層 高地 (1000–1750m)", min: 951, max: 1750, wTop: 72, wBot: 122 },
    { lbl: "第2層 中腹 (500–950m)",   min: 451, max: 950,  wTop: 126, wBot: 178 },
    { lbl: "第1層 麓 (150–450m)",     min: 0,   max: 450,  wTop: 182, wBot: 236 }
  ];
  let pyr = `<svg viewBox="0 0 320 245" style="width:100%;max-width:320px;height:auto;display:block;margin:0 auto">`;
  tiers.forEach((t, idx) => {
    const all = STATE.works.filter(w => w.altitude >= t.min && w.altitude <= t.max);
    const done = all.filter(w => w.status === "踏破済" || w.status === "殿堂");
    const y1 = 18 + idx * 50, y2 = y1 + 43, pcx = 132;
    const pts = `${pcx - t.wTop/2},${y1} ${pcx + t.wTop/2},${y1} ${pcx + t.wBot/2},${y2} ${pcx - t.wBot/2},${y2}`;
    const ratio = all.length ? done.length / all.length : 0;
    pyr += `<polygon points="${pts}" fill="var(--desk)" stroke="var(--gold)" stroke-width="1.1"/>`;
    if (ratio > 0) {
      const fillW = t.wTop + (t.wBot - t.wTop) * 0.5;
      pyr += `<rect x="${(pcx - fillW/2).toFixed(1)}" y="${(y2 - 5).toFixed(1)}" width="${(fillW * ratio).toFixed(1)}" height="3.5" fill="var(--accent)" opacity=".9"/>`;
    }
    pyr += `<text x="${pcx}" y="${y1 + 26}" text-anchor="middle" fill="var(--ink)" font-size="11" font-family="var(--font-mono)" font-weight="600">${all.length} 冊</text>`;
    pyr += `<text x="256" y="${y1 + 19}" text-anchor="start" fill="var(--ink-soft)" font-size="8.8" font-family="var(--font-body)">${t.lbl.split(" ")[0]} ${t.lbl.split(" ")[1]}</text>`;
    pyr += `<text x="256" y="${y1 + 32}" text-anchor="start" fill="var(--gold)" font-size="8.5" font-family="var(--font-mono)">踏破 ${done.length}/${all.length}</text>`;
  });
  pyr += `<text x="160" y="238" text-anchor="middle" fill="var(--ink-faint)" font-size="9" font-family="var(--font-mono)">PARNASSUS 4-TIER PYRAMID</text></svg>`;

  const seals = computeAscentSeals();
  const earnedCnt = seals.filter(s => s.earned).length;
  const sealsHtml = `<div class="mensura-sub">
    <div class="mensura-head"><span>SIGILLA — 静かな登攀印</span><span>${earnedCnt} / ${seals.length} 点灯</span></div>
    <div class="seal-grid">${seals.map(s => `<div class="ascent-seal ${s.earned?"earned":""}">
      <div class="ascent-seal-mark">${s.glyph}</div>
      <div style="min-width:0"><div style="font-size:12.5px;font-weight:600;color:${s.earned?"var(--ink)":"var(--ink-soft)"}">${esc(s.name)}</div><div style="font-size:10.5px;color:var(--ink-faint);line-height:1.35">${esc(s.desc)}</div></div>
    </div>`).join("")}</div>
  </div>`;

  const now = new Date(), yr = now.getFullYear(), mo = now.getMonth(), todayStr = now.toISOString().slice(0, 10);
  const firstDow = new Date(yr, mo, 1).getDay(), daysInMo = new Date(yr, mo + 1, 0).getDate();
  const litSet = new Set(STATE.activityDates || []);
  const moPrefix = `${yr}-${String(mo + 1).padStart(2, "0")}-`;
  const litThisMonth = [...litSet].filter(d => d.startsWith(moPrefix)).length;
  let calCells = ["日","月","火","水","木","金","土"].map(d => `<div class="diarium-dow">${d}</div>`).join("");
  for (let i = 0; i < firstDow; i++) calCells += `<div class="diarium-cell empty"></div>`;
  for (let day = 1; day <= daysInMo; day++) {
    const ds = `${moPrefix}${String(day).padStart(2, "0")}`;
    calCells += `<div class="diarium-cell ${litSet.has(ds)?"lit":""} ${ds===todayStr?"today":""}">${day}</div>`;
  }
  const diariumHtml = `<div class="mensura-sub">
    <div class="mensura-head"><span>DIARIUM — 灯火暦（${yr}年${mo + 1}月）</span><span>今月の灯 ${litThisMonth} 日</span></div>
    <div class="diarium-grid">${calCells}</div>
  </div>`;

  return `<details class="balance-panel">
    <summary><span>△ 測量録（MENSURA）— 六峰・四層・登攀印・灯火暦</span><span>開く / 閉じる ▾</span></summary>
    <div class="balance-grid"><div>${radar}</div><div>${pyr}</div></div>
    ${sealsHtml}
    ${diariumHtml}
  </details>`;
}

function jumpToWorkOnMap(w) {
  STATE.ridgeFocus = w.domain || "";
  STATE.altitude = Math.max(50, Math.min(2450, Math.round((w.altitude || 500) / 50) * 50));
  if (STATE.mapMode === "folded") STATE.mapMode = "both";
  STATE.mapZoom = 1.4; STATE.mapPanX = (w.x - MAP_W/2) * 0.6; STATE.mapPanY = (w.y - MAP_H/2) * 0.6;
  const pool = getBandPool();
  STATE.porticusIndex = Math.max(0, pool.findIndex(x => x.id === w.id));
  switchRoom("porticus");
}

function dailySeedHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickDailyHodie(offset = 0) {
  const now = new Date();
  const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const dateLabel = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, "0")}.${String(now.getDate()).padStart(2, "0")}`;

  const qList = STATE.questions || [];
  const qIdx = qList.length ? (dailySeedHash(`Q:${dateKey}`) + offset) % qList.length : -1;
  const dailyQ = qIdx >= 0 ? qList[qIdx] : null;

  const works = STATE.works || [];
  const richPool = works.filter(w => (w.marginalia && w.marginalia.length > 0) || (w.aporias && w.aporias.length > 0) || w.quote || w.status === "登攀中");
  const wPool = richPool.length ? richPool : works;
  const wIdx = wPool.length ? (dailySeedHash(`W:${dateKey}`) + offset) % wPool.length : -1;
  const dailyW = wIdx >= 0 ? wPool[wIdx] : null;

  return { dateLabel, dailyQ, dailyW };
}

function renderRevisitBox() {
  const slot = $("revisitSlot");
  if (!slot) return;
  const hodieOffset = Number(STATE.hodieOffset || 0);
  const { dateLabel, dailyQ, dailyW } = pickDailyHodie(hodieOffset);

  let hodieHtml = "";
  if (dailyQ || dailyW) {
    const qWorksCnt = dailyQ ? STATE.works.filter(w => w.questionIds?.includes(dailyQ.id)).length : 0;
    const wNote = dailyW
      ? (dailyW.marginalia?.length
          ? `あなたの傍注：${dailyW.marginalia[dailyW.marginalia.length - 1].text}`
          : dailyW.quote
            ? `「${dailyW.quote}」`
            : stripCharCounts(dailyW.hook3 || ""))
      : "";
    hodieHtml = `
      <div class="hodie-box">
        <div class="hodie-head">
          <span class="numeral" style="font-size:10.5px;color:var(--gold)">HODIE · ${esc(dateLabel)} — 今日の問いと再訪の一冊</span>
          <button class="btn btn-sm btn-ghost" style="padding:2px 8px;min-height:24px;font-size:10.5px" id="btnShuffleHodie" type="button">別の組み合わせ ↻</button>
        </div>
        <div class="hodie-grid">
          ${dailyQ ? `<div class="hodie-card is-question" id="hodieQCard">
            <div class="hodie-kicker"><span>QUAESTIO HODIERNA · 今日の問い</span><span class="numeral">蔵書 ${qWorksCnt} 件</span></div>
            <div class="hodie-title">${esc(dailyQ.title)}</div>
            <div class="hodie-excerpt">${esc((dailyQ.desc || "問いの柱廊を開き、標高ごとの文献から思索を深める。").slice(0, 88))}${(dailyQ.desc || "").length > 88 ? "…" : ""}</div>
            <div class="hodie-actions"><span style="font-size:11px;color:var(--gold)">問いの柱廊へ →</span></div>
          </div>` : ""}
          ${dailyW ? `<div class="hodie-card" id="hodieWCard">
            <div class="hodie-kicker"><span>CODEX HODIERNUS · 本日の再訪</span><span class="numeral">${fmtAlt(dailyW.altitude)} · ${esc(dailyW.status)}</span></div>
            <div class="hodie-title">${esc(dailyW.title)}</div>
            <div class="hodie-excerpt">${esc(wNote.slice(0, 88))}${wNote.length > 88 ? "…" : ""}</div>
            <div class="hodie-actions">
              <button class="btn btn-sm btn-ghost" style="padding:2px 8px;min-height:24px;font-size:11px" id="btnHodieMap" type="button">地図で見る</button>
              <button class="btn btn-sm btn-accent" style="padding:2px 9px;min-height:24px;font-size:11px" id="btnHodieStudy" type="button">写本室へ →</button>
            </div>
          </div>` : ""}
        </div>
      </div>`;
  }

  const candidates = STATE.works
    .filter(w => w.status === "登攀中" || (w.aporias && w.aporias.length > 0))
    .sort((a, b) => String(a.updatedAt || "").localeCompare(String(b.updatedAt || "")));

  let revisitHtml = "";
  if (candidates.length) {
    const start = STATE.revisitOffset % candidates.length;
    const picks = [candidates[start], candidates[(start + 1) % candidates.length]].filter((v, i, a) => v && a.indexOf(v) === i);
    revisitHtml = `
      <div class="revisit-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <span class="numeral" style="font-size:10.5px;color:var(--gold)">REVISITATIO — 再訪のすすめ（登攀中・未解決の問い）</span>
          ${candidates.length > 2 ? `<button class="btn btn-sm btn-ghost" style="padding:2px 8px;min-height:26px;font-size:11px" id="btnNextRevisit" type="button">他の候補 ↻</button>` : ""}
        </div>
        <div class="revisit-grid">${picks.map(w => {
          const reason = w.aporias?.length ? `残された問い：${w.aporias[w.aporias.length-1].text}` : (w.progress?.pauseNote ? `中断箇所：${w.progress.pauseNote}` : `登攀中（${w.progress?.pct||0}%）`);
          return `<div class="revisit-item" data-rev-id="${esc(w.id)}">
            <div style="display:flex;justify-content:space-between;gap:6px;font-size:11px;color:var(--ink-faint);margin-bottom:3px"><span class="numeral">${fmtAlt(w.altitude)} · ${esc(w.status)}</span><span class="numeral">${esc(w.updatedAt||"")}</span></div>
            <div style="font-family:var(--font-title);font-weight:600;font-size:14.5px;margin-bottom:3px">${esc(w.title)}</div>
            <div style="font-size:12px;color:var(--ink-soft);line-height:1.5">${esc(reason.slice(0, 72))}${reason.length>72?"…":""}</div>
          </div>`;
        }).join("")}</div>
      </div>`;
  }

  const summaryParts = [];
  if (dailyQ) summaryParts.push(`問い「${dailyQ.title.slice(0, 18)}${dailyQ.title.length > 18 ? "…" : ""}」`);
  if (dailyW) summaryParts.push(`再訪『${dailyW.title.slice(0, 16)}${dailyW.title.length > 16 ? "…" : ""}』`);
  const hodieOpen = localStorage.getItem("athenaeum_hodie_open_v1") === "1";
  if (hodieHtml || revisitHtml) {
    slot.innerHTML = `
      <details class="balance-panel hodie-details" id="hodieDetails" ${hodieOpen ? "open" : ""}>
        <summary>
          <span>✦ 今日の問い・再訪（HODIE）${summaryParts.length ? `— ${esc(summaryParts.join(" / "))}` : ""}</span>
          <span>開く / 閉じる ▾</span>
        </summary>
        <div class="hodie-details-body">${hodieHtml}${revisitHtml}</div>
      </details>`;
    if ($("hodieDetails")) {
      $("hodieDetails").addEventListener("toggle", e => {
        localStorage.setItem("athenaeum_hodie_open_v1", e.target.open ? "1" : "0");
      });
    }
  } else {
    slot.innerHTML = "";
  }

  if ($("btnShuffleHodie")) $("btnShuffleHodie").onclick = () => {
    STATE.hodieOffset = hodieOffset + 1;
    renderRevisitBox();
  };
  if ($("hodieQCard") && dailyQ) $("hodieQCard").onclick = () => {
    STATE.selectedQId = dailyQ.id;
    switchRoom("quaestiones");
  };
  if ($("hodieWCard") && dailyW) $("hodieWCard").onclick = () => {
    openInScriptorium(dailyW.id, dailyW.aporias?.length ? "aporia" : "signum");
  };
  if ($("btnHodieMap") && dailyW) $("btnHodieMap").onclick = e => {
    e.stopPropagation();
    jumpToWorkOnMap(dailyW);
  };
  if ($("btnHodieStudy") && dailyW) $("btnHodieStudy").onclick = e => {
    e.stopPropagation();
    openInScriptorium(dailyW.id, dailyW.aporias?.length ? "aporia" : "signum");
  };
  if ($("btnNextRevisit")) $("btnNextRevisit").onclick = () => { STATE.revisitOffset = (STATE.revisitOffset + 2) % candidates.length; renderRevisitBox(); };
  slot.querySelectorAll("[data-rev-id]").forEach(el => {
    el.onclick = () => { const w = getWorkById(el.dataset.revId); openInScriptorium(w.id, w.aporias?.length ? "aporia" : "signum"); };
  });
}


/* === v59: LIGHTWEIGHT 60FPS ALTITUDE DIFFERENTIAL UPDATE === */
let _porticusHeavyDebouncer = null;
function _getPorticusHeavyDebouncer() {
  if (!_porticusHeavyDebouncer) {
    _porticusHeavyDebouncer = typeof createRafDebouncer === "function"
      ? createRafDebouncer(() => { renderPorticus(); }, 120)
      : { schedule: () => renderPorticus(), flush: () => renderPorticus(), cancel: () => {} };
  }
  return _porticusHeavyDebouncer;
}
function flushPorticusHeavyUpdate() {
  if (_porticusHeavyDebouncer) _porticusHeavyDebouncer.flush();
}
function updatePorticusAltitudeFast() {
  if ($("altReadout")) $("altReadout").textContent = STATE.bandTol >= 9000 ? "全標高" : fmtAlt(STATE.altitude);
  if (typeof updateAltimetrumFast === "function") updateAltimetrumFast();
  else if (typeof renderAltimetrum === "function") renderAltimetrum();

  const pool = getBandPool();
  if (STATE.porticusIndex >= pool.length) STATE.porticusIndex = 0;
  if (STATE.porticusIndex < 0) STATE.porticusIndex = Math.max(0, pool.length - 1);
  const w = pool[STATE.porticusIndex];

  if ($("planCount")) $("planCount").textContent = `${pool.length} 件`;
  if ($("bandStripCount")) $("bandStripCount").textContent = `${pool.length} 件`;
  if ($("sideFocusLabel")) $("sideFocusLabel").textContent = w ? `${w.title}（${fmtAlt(w.altitude)}）` : "—";
  if ($("traversePos")) $("traversePos").textContent = `FOLIO ${toRoman(STATE.porticusIndex + 1)} / ${toRoman(Math.max(1, pool.length))}`;

  if (STATE.mapMode !== "folded") {
    if ((STATE.mapMode === "both" || STATE.mapMode === "plan") && typeof PLAN_CONTROLLERS !== "undefined") {
      PLAN_CONTROLLERS.forEach(c => {
        c.pool = pool;
        c.activeWork = w || null;
        if (c.scheduleDraw) c.scheduleDraw(false);
      });
    }
    if ((STATE.mapMode === "both" || STATE.mapMode === "side") && typeof renderSideProfile === "function") {
      renderSideProfile(pool, w, "sideSvgWrap", "sideProfileSvg", { fast: true });
    }
  }
  _getPorticusHeavyDebouncer().schedule();
}

function renderPorticus() {
  $("altBandTol").value = String(STATE.bandTol);
  $("altReadout").textContent = STATE.bandTol >= 9000 ? "全標高" : fmtAlt(STATE.altitude);
  renderAltimetrum();
  const pinCnt = STATE.works.filter(x => x.pinned).length;
  $("ridgeChips").innerHTML = `<button class="tab-chip ${!STATE.ridgeFocus?"active":""}" data-ridge="" type="button">全域</button>` + PARNASSUS_PEAKS.map(p => `<button class="tab-chip ${STATE.ridgeFocus===p.id?"active":""}" data-ridge="${p.id}" type="button">△ ${p.disc}</button>`).join("") + `<button class="tab-chip ${STATE.pinnedOnlyPorticus?"active":""}" id="btnPorticusPinFilter" type="button">✦ 栞のみ表示（${pinCnt}）</button>`;
  $("ridgeChips").querySelectorAll("[data-ridge]").forEach(b => { b.onclick = () => { STATE.ridgeFocus = b.dataset.ridge; STATE.porticusIndex = 0; renderPorticus(); }; });
  if ($("btnPorticusPinFilter")) $("btnPorticusPinFilter").onclick = () => { STATE.pinnedOnlyPorticus = !STATE.pinnedOnlyPorticus; STATE.porticusIndex = 0; renderPorticus(); };

  const mg = $("mapsGrid"); mg.classList.remove("mode-plan","mode-side","is-hidden");
  if (STATE.viewMode === "sp" && STATE.mapMode === "both") STATE.mapMode = "plan";
  $("panePlan").classList.toggle("is-hidden", STATE.mapMode === "side" || STATE.mapMode === "bird3d");
  $("paneSide").classList.toggle("is-hidden", STATE.mapMode === "plan" || STATE.mapMode === "bird3d");
  if ($("paneBird3d")) $("paneBird3d").classList.toggle("is-hidden", STATE.mapMode !== "bird3d");
  if (STATE.mapMode === "plan" || STATE.mapMode === "bird3d") mg.classList.add("mode-plan");
  if (STATE.mapMode === "side") mg.classList.add("mode-side");
  if (STATE.mapMode === "folded") mg.classList.add("is-hidden");
  $("mapModeBtns").querySelectorAll("[data-mmode]").forEach(b => b.classList.toggle("active", b.dataset.mmode === STATE.mapMode));

  const pool = getBandPool();
  if (STATE.porticusIndex >= pool.length) STATE.porticusIndex = 0;
  if (STATE.porticusIndex < 0) STATE.porticusIndex = Math.max(0, pool.length - 1);
  const w = pool[STATE.porticusIndex];
  $("planCount").textContent = `${pool.length} 件`; $("bandStripCount").textContent = `${pool.length} 件`;
  $("sideFocusLabel").textContent = w ? `${w.title}（${fmtAlt(w.altitude)}）` : "—";
  $("traversePos").textContent = `FOLIO ${toRoman(STATE.porticusIndex + 1)} / ${toRoman(Math.max(1, pool.length))}`;

  if (STATE.mapMode !== "folded") {
    if (STATE.mapMode === "both" || STATE.mapMode === "plan") renderPlanMap(pool, w);
    if (STATE.mapMode === "both" || STATE.mapMode === "side") renderSideProfile(pool, w);
    if (STATE.mapMode === "bird3d") renderBird3dMap(pool, w);
  }
  renderMapLoupe("mapLoupeSlot");
  $("bandStripRow").innerHTML = pool.map((it, idx) => `<button class="band-item ${w && it.id===w.id?"active":""}" data-bidx="${idx}" type="button">${esc(peakInfo(it.domain).disc)} · ${esc(it.title)}（${fmtAlt(it.altitude)}）</button>`).join("");
  $("bandStripRow").querySelectorAll("[data-bidx]").forEach(b => { b.onclick = () => { STATE.porticusIndex = Number(b.dataset.bidx); renderPorticus(); }; });

  const folio = $("excerptFolio");
  if (STATE.folioTurnDir) {
    folio.classList.remove("turn-next", "turn-prev");
    void folio.offsetWidth;
    folio.classList.add(STATE.folioTurnDir === "prev" ? "turn-prev" : "turn-next");
    STATE.folioTurnDir = "";
  }
  if (!w) { folio.innerHTML = `<div style="color:var(--ink-soft)">${STATE.pinnedOnlyPorticus ? "栞を挟んだ（重点保存）文献がまだありません。各文献右上の絹の栞リボンをタップして重点保存してください。" : "この標高帯に文献がありません。測高尺で標高を動かしてください。"}</div>`; renderRevisitBox(); return; }
  const pk = peakInfo(w.domain), pct = Number(w.progress?.pct || (w.status==="踏破済"||w.status==="殿堂"?100:0)), pStr = formatProgressStr(w.progress), qObj = STATE.questions.find(q => w.questionIds?.includes(q.id));
  const paras = stripCharCounts(w.hook3).split(/\n+/).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join(""), g = dividerGlyph();
  const isOriental = ["washi","sinosphere","ming-garden","mongol"].includes(STATE.style);
  const useVert = isOriental && STATE.verticalText;

  const sfLetters = ["E","P","A","S","C","Φ","Ω","Δ"];
  folio.setAttribute("data-watermark", STATE.arch === "drafting-sf" ? sfLetters[STATE.porticusIndex % sfLetters.length] : "");
  const altNum = Number(w.altitude) || 500;
  const insc = window.ATH_ART ? window.ATH_ART.getStyleInscriptions(STATE.style, w, STATE.porticusIndex) : {
    runningLeft: "ATHENAEUM — EXCERPTA", flavorBadge: "", theologyBar: "", epigraph: "", colophon: "", hanshinHtml: ""
  };
  const runningLeft = insc.runningLeft || "ATHENAEUM — EXCERPTA";
  const flavorHtml = insc.flavorBadge ? `<span class="flavor-badge">${esc(insc.flavorBadge)}</span>` : "";
  const artLayerHtml = window.ATH_ART ? window.ATH_ART.buildFolioArtLayerHtml(STATE.style, w) : "";

  const isOmikuji = STATE.appearanceMode === "solar" && !STATE.quietStudy;
  const sortesBtnLabel = isOmikuji ? "⛩ 龍門おみくじ" : "✦ 偶然の一冊";
  const sortesBtnCls = isOmikuji ? "btn btn-sm is-omikuji" : "btn btn-sm btn-ghost";
  const authorFirst = Array.from(String(w.author || "A").trim())[0] || "A";
  const colophonText = insc.colophon || "";
  const astroRingSvg = STATE.style === "astrolabe" ? `<svg class="astro-ring-bg" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" fill="none" stroke="var(--gold)" stroke-width="1"/><circle cx="60" cy="60" r="42" fill="none" stroke="var(--accent)" stroke-width=".9" stroke-dasharray="3,4"/><circle cx="60" cy="60" r="24" fill="none" stroke="var(--seal)" stroke-width=".8"/><path d="M60 4V116M4 60H116M22 22L98 98M98 22L22 98" stroke="var(--gold)" stroke-width=".6" opacity=".75"/><text x="60" y="13" text-anchor="middle" fill="var(--gold)" font-size="7" font-family="var(--font-mono)">0°</text><text x="109" y="62" text-anchor="middle" fill="var(--gold)" font-size="7" font-family="var(--font-mono)">90°</text><text x="60" y="113" text-anchor="middle" fill="var(--gold)" font-size="7" font-family="var(--font-mono)">180°</text><text x="12" y="62" text-anchor="middle" fill="var(--gold)" font-size="7" font-family="var(--font-mono)">270°</text></svg>` : "";

  const folioMark = STATE.arch === "drafting-sf" ? `${circledNum(STATE.porticusIndex+1)} · ${fmtAlt(w.altitude)}` : `FOLIO ${toRoman(STATE.porticusIndex+1)} · ALT. ${fmtAlt(w.altitude)}`;
  const needsEditorial = !w.quote || !/[ぁ-んァ-ヶ]/.test(String(w.hook3 || "")) || /……$/.test(String(w.hook3 || ""));
  const quoteTagHtml = (w.quote && w.quoteType === "thesis") ? `<div><span class="quote-kind-tag">核心命題 · CORE THESIS</span></div>` : "";

  folio.innerHTML = `
    ${artLayerHtml}${insc.hanshinHtml || ""}${cornerRosettesHtml()}${astroRingSvg}<span class="kjerag-notch nl" aria-hidden="true"></span><span class="kjerag-notch nr" aria-hidden="true"></span><div class="sf-silver-spine" aria-hidden="true"><span class="sf-spine-code">SF-${String(STATE.porticusIndex+1).padStart(4,"0")}</span><span class="sf-spine-star">★</span></div><span class="sf-vert-label" aria-hidden="true">PARNASSUS // COVENANT // ${fmtAlt(w.altitude)}</span>${ribbonBtnHtml(w, 'id="exPinRibbon"')}
    <div class="running-head">
      <span style="display:inline-flex;align-items:center;gap:7px;flex-wrap:wrap"><span>${esc(runningLeft)}</span>${flavorHtml}</span>
      <span style="display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap">
        <span>${folioMark}</span>
        <button class="${sortesBtnCls}" style="padding:1px 8px;min-height:24px;font-size:10.5px;letter-spacing:.03em" id="btnSortes" type="button" title="SORTES — 未踏の書や過去の覚書から一冊を差し出す">${sortesBtnLabel}</button>
      </span>
    </div>
    ${insc.theologyBar || ""}${insc.epigraph || ""}
    <div class="marginalia-line">
      <strong class="numeral" style="color:var(--gold)">標高 ${fmtAlt(w.altitude)}</strong>
      <span class="marginalia-sep">${g}</span><span style="display:inline-flex;align-items:center;gap:4px">${peakEmblemSvg(w.domain, 15)}${esc(pk.name)}（${esc(pk.disc)}）</span>
      <span class="marginalia-sep">${g}</span><span>${esc(w.media)} / ${esc(w.imprint||"蔵書")}</span>
      <span class="marginalia-sep">${g}</span><span class="wax-seal ${waxClass(w.status)} ${STATE.justStampedWorkId===w.id?"is-stamping":""}" id="exStatusSeal" title="タップで踏破状態を切替">${esc(w.status)} ↻</span>
      ${qObj ? `<span class="marginalia-sep">${g}</span><span style="color:var(--accent);cursor:pointer" id="exQLink">問い：${esc(qObj.title)}</span>` : ""}
    </div>
    <h3 class="excerpt-title">${esc(w.title)}</h3>
    ${w.jaSubtitle ? `<div class="excerpt-ja-sub">— ${esc(w.jaSubtitle)}</div>` : ""}
    <div class="excerpt-author"><span class="sf-author-mark" aria-hidden="true">${esc(authorFirst)}</span>${esc(w.author)} ${w.year?`（${esc(w.year)}）`:""}</div>
    ${(pStr||w.progress?.pauseNote) && w.status!=="踏破済" && w.status!=="殿堂" ? `<div class="resume-banner"><div><strong style="color:var(--seal)">栞・前回の続き：</strong><span>${esc(pStr||"登攀中")}${w.progress?.pauseNote?` — ${esc(w.progress.pauseNote)}`:""}</span></div><span class="numeral" style="font-size:12px;color:var(--seal)">${pct}%</span></div>` : ""}
    ${isOriental ? `<div style="display:flex;justify-content:flex-end;margin-bottom:6px"><button class="btn btn-sm ${useVert?"btn-accent":"btn-ghost"}" style="padding:2px 9px;min-height:26px;font-size:11px" id="btnToggleVertical" type="button" aria-pressed="${useVert?"true":"false"}">${useVert?"縦組：ON":"縦組"}</button></div>` : ""}
    <div class="excerpt-vertical-wrap ${useVert?"is-vertical":""}">
      <div class="excerpt-body">${paras || "<p>書誌要諦がまだ記されていません。</p>"}</div>
      ${w.quote ? `<div class="excerpt-quote">${quoteTagHtml}<div>「${esc(w.quote)}」</div>${useVert?"":`<div style="margin-top:5px"><button class="btn btn-sm btn-ghost" style="padding:2px 9px;min-height:26px;font-size:11px;font-style:normal" id="btnPorticusQuoteCard" type="button">✦ この一節を装丁カードにする</button></div>`}</div>` : ""}
    </div>
    ${(w.quote && useVert) ? `<div style="margin:-6px 0 12px"><button class="btn btn-sm btn-ghost" style="padding:2px 9px;min-height:26px;font-size:11px" id="btnPorticusQuoteCard" type="button">✦ この一節を装丁カードにする</button></div>` : ""}
    ${pct > 0 ? `<div class="brass-bar" style="margin-bottom:14px"><div class="brass-bar-fill" style="width:${pct}%"></div></div>` : ""}
    ${renderExternalLinksHtml(w)}
    ${w.youtubeId ? `<div style="margin-bottom:14px"><button class="btn btn-sm btn-accent" id="btnPorticusYt" type="button">講義映像をこの場で再生</button><div id="porticusYtSlot" class="is-hidden"></div></div>` : ""}
    <div class="sf-scanline is-flash" style="margin:6px 0 10px"></div>
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-top:11px;border-top:1px dotted var(--rule-strong)">
      <div style="display:flex;gap:7px;flex-wrap:wrap">
        <button class="btn btn-sm" id="btnQuickStatus" type="button">踏破状態：${esc(w.status)} ↻</button>
        <button class="btn btn-sm btn-ghost" id="btnQuickSignum" type="button">栞・余白メモ</button>
        <button class="btn btn-sm ${needsEditorial?"btn-accent":"btn-ghost"}" id="btnReformatEditorial" type="button" title="英語論文や簡素な要約を格調ある和文要約と象徴的な一言へ再編">✦ 司書による要約・一言を再編</button>
        <button class="btn btn-sm btn-ghost" id="btnPorticusCross" type="button">⇄ 同標高へ</button>
        <button class="btn btn-sm btn-ghost" id="btnPorticusAscend" type="button">▲ 次の段へ</button>
      </div>
      <button class="btn btn-accent" id="btnOpenStudy" type="button">写本室で開く →</button>
    </div>
    ${colophonText ? `<div class="folio-colophon" aria-hidden="true">${esc(colophonText)}</div>` : ""}`;

  if ($("exQLink") && qObj) $("exQLink").onclick = () => { STATE.selectedQId = qObj.id; switchRoom("quaestiones"); };
  if ($("btnPorticusYt")) $("btnPorticusYt").onclick = () => {
    const sl = $("porticusYtSlot");
    if (sl.classList.contains("is-hidden")) { sl.classList.remove("is-hidden"); sl.innerHTML = `<div class="yt-frame"><iframe src="https://www.youtube.com/embed/${esc(w.youtubeId)}?rel=0" allowfullscreen></iframe></div>`; $("btnPorticusYt").textContent = "映像を閉じる"; }
    else { sl.classList.add("is-hidden"); sl.innerHTML = ""; $("btnPorticusYt").textContent = "講義映像をこの場で再生"; }
  };
  if ($("exPinRibbon")) $("exPinRibbon").onclick = async () => { await toggleWorkPin(w); renderPorticus(); };
  const toggleSt = async () => { await cycleWorkStatus(w); renderPorticus(); };
  $("btnQuickStatus").onclick = toggleSt; $("exStatusSeal").onclick = toggleSt;
  $("btnQuickSignum").onclick = () => openInScriptorium(w.id, "signum");
  if ($("btnReformatEditorial")) $("btnReformatEditorial").onclick = async () => { const b = $("btnReformatEditorial"); b.disabled = true; b.textContent = "編纂中……"; try { await reformatWorkEditorial(w, () => renderPorticus()); } finally { if ($("btnReformatEditorial")) $("btnReformatEditorial").disabled = false; } };
  $("btnOpenStudy").onclick = () => openInScriptorium(w.id, "pontifex");
  if ($("btnPorticusQuoteCard")) $("btnPorticusQuoteCard").onclick = () => exportQuoteCardPng(w, w.quote);
  if ($("btnToggleVertical")) $("btnToggleVertical").onclick = () => {
    STATE.verticalText = !STATE.verticalText;
    localStorage.setItem("athenaeum_vertical_v6", STATE.verticalText ? "1" : "0");
    renderPorticus();
  };
  if ($("btnSortes")) $("btnSortes").onclick = () => {
    const cands = STATE.works.filter(x => x.id !== w.id && (x.status === "未踏" || (x.marginalia && x.marginalia.length > 0)));
    const poolS = cands.length ? cands : STATE.works.filter(x => x.id !== w.id);
    if (!poolS.length) return toast("他に差し出す蔵書がありません");
    const pick = poolS[Math.floor(Math.random() * poolS.length)];
    STATE.ridgeFocus = ""; STATE.pinnedOnlyPorticus = false; STATE.folioTurnDir = "next";
    selectWorkOnAtlas(pick.id);
    const fortunes = ["大吉","上吉","中吉"]; const fTxt = fortunes[Math.floor(Math.random()*fortunes.length)]; toast(STATE.appearanceMode === "solar" && !STATE.quietStudy ? `⛩ ${fTxt}・縁の一冊を授かりました：『${pick.title}』（${fmtAlt(pick.altitude)}）` : `✦ 偶然の一冊：『${pick.title}』（${fmtAlt(pick.altitude)}）`);
  };
  if ($("btnPorticusCross")) $("btnPorticusCross").onclick = () => {
    const nx = findCrossPeakWork(w);
    if (!nx) return toast("別峰の候補が見つかりませんでした");
    STATE.ridgeFocus = "";
    selectWorkOnAtlas(nx.id);
    toast(`別峰「${peakInfo(nx.domain).disc}」へ横断：『${nx.title}』（${fmtAlt(nx.altitude)}）`);
  };
  if ($("btnPorticusAscend")) $("btnPorticusAscend").onclick = () => {
    const up = findNextAltitudeWork(w);
    if (!up) return toast("この峰の頂に達しています");
    STATE.ridgeFocus = "";
    selectWorkOnAtlas(up.id);
    toast(`次の標高へ登攀：『${up.title}』（${fmtAlt(up.altitude)}）`);
  };
  renderRevisitBox();
}

