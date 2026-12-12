/**
 * @file js/ui/quaestiones.js
 * @role Room II (QUAESTIONES) 問いの柱廊（標高順 / 年代記タイムライン表示）
 * @depends state-utils.js, ornaments.js, discovery.js, appearance.js
 * @provides renderQuaestiones
 * @do-not-break #qTabsRow, #qContent
 */
"use strict";

/* === 10. ROOM II: QUAESTIONES === */
function renderQuaestiones() {
  $("qTabsRow").innerHTML = STATE.questions.map((q, i) => `<button class="q-tab ${q.id===STATE.selectedQId?"active":""}" data-qid="${esc(q.id)}" type="button"><span class="ac-num">${toRoman(i+1)}</span><span>${esc(q.title)}</span></button>`).join("");
  $("qTabsRow").querySelectorAll("[data-qid]").forEach(b => { b.onclick = () => { STATE.selectedQId = b.dataset.qid; renderQuaestiones(); }; });
  const q = STATE.questions.find(x => x.id === STATE.selectedQId) || STATE.questions[0]; if (!q) return;
  const linked = STATE.works.filter(w => w.questionIds?.includes(q.id)).sort((a,b) => a.altitude - b.altitude);
  const isCustom = !STARTER_QUESTIONS.some(sq => sq.id === q.id), isDisc = STATE.discoveringQId === q.id;
  const isChron = STATE.qSortMode === "chronica";
  const cardHtml = (w, cIdx = 0) => `
      <div class="work-card" data-open-w="${esc(w.id)}">
        <span class="sf-vert-label" aria-hidden="true">INDEX // ${esc(peakInfo(w.domain).id.toUpperCase())}</span>
        ${ribbonBtnHtml(w, `data-pin-w="${esc(w.id)}"`, "silk-ribbon-sm")}
        <div class="numeral" style="font-size:10.5px;color:var(--ink-faint)">${STATE.arch==="drafting-sf" ? `<strong style="color:var(--ink);margin-right:4px">${circledNum(cIdx+1)}</strong>` : ""}${fmtAlt(w.altitude)} · ${esc(w.media)} · ${esc(peakInfo(w.domain).disc)} ${w.oaUrl?`<span class="oa-badge">OA</span>`:""}</div>
        <div class="work-card-title">${esc(w.title)}</div>
        <div class="work-card-sub">${esc(w.author)} ${w.year?`（${esc(formatYearLabel(parseYearNum(w.year), w.year))}）`:""} · <span class="wax-seal ${waxClass(w.status)} ${STATE.justStampedWorkId===w.id?"is-stamping":""}" style="padding:0 7px;font-size:10px" data-q-st="${esc(w.id)}">${esc(w.status)}</span></div>
        <div style="margin-top:4px" onclick="event.stopPropagation()">${renderExternalLinksHtml(w)}</div>
      </div>`;

  let html = `<div class="iwan-plaque" data-watermark="${STATE.arch==="drafting-sf"?"Q":""}">${cornerRosettesHtml()}<span class="sf-vert-label" aria-hidden="true">QUAESTIO // PHASE-ARCHIVE</span>
    <div class="running-head" style="margin-bottom:10px"><span>QUAESTIO — 問いの柱</span><span class="numeral">${linked.length} 文献</span></div>
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
      <div style="flex:1;min-width:200px"><h3 style="font-family:var(--font-title);font-size:21px;margin:0 0 6px;font-weight:600">${esc(q.title)}</h3><div style="font-size:13.5px;color:var(--ink-soft)">${esc(q.desc||"")}</div></div>
      <div style="display:flex;gap:7px;flex-wrap:wrap;align-items:center">
        <div class="view-switch" role="group" aria-label="並び順">
          <button class="vs-btn ${!isChron?"active":""}" data-qsort="altitude" type="button">標高順</button>
          <button class="vs-btn ${isChron?"active":""}" data-qsort="chronica" type="button">年代順</button>
        </div>
        <button class="btn btn-sm btn-accent" id="btnAutoDiscoverQ" ${isDisc?"disabled":""} type="button">${isDisc?"自律探索中……":"✦ この問いの文献を自律探索・拡充"}</button>
        ${isCustom ? `<button class="btn btn-sm btn-ghost" id="btnDelQ" type="button">この問いを削除</button>` : ""}
      </div>
    </div>
    ${(isDisc || STATE.discoveryLog.length) ? `<div class="discovery-banner">${STATE.discoveryLog.map(l => `<div>${esc(l)}</div>`).join("")}</div>` : ""}</div>`;

  if (linked.length) {
    if (isChron) {
      const sorted = linked.slice().sort((a, b) => {
        const ya = parseYearNum(a.year), yb = parseYearNum(b.year);
        if (ya === null && yb === null) return a.altitude - b.altitude;
        if (ya === null) return 1;
        if (yb === null) return -1;
        return ya - yb || a.altitude - b.altitude;
      });
      const dated = sorted.map(w => parseYearNum(w.year)).filter(y => y !== null);
      const spanTxt = dated.length >= 2 ? `${formatYearLabel(dated[0])} → ${formatYearLabel(dated[dated.length - 1])}` : (dated.length === 1 ? formatYearLabel(dated[0]) : "年代記録");
      html += `<div style="margin-bottom:20px">
        <div class="numeral" style="font-size:12px;color:var(--gold);border-bottom:1px solid var(--rule);padding-bottom:4px;margin-bottom:12px">§ CHRONICA — 思考の年代記（${esc(spanTxt)}）</div>
        <div class="chronica-timeline">${sorted.map(w => {
          const yNum = parseYearNum(w.year);
          return `<div class="chronica-item">
            <span class="chronica-dot" aria-hidden="true"></span>
            <div class="chronica-year">${esc(formatYearLabel(yNum, w.year))} <span style="color:var(--ink-faint);font-weight:400">· ${fmtAlt(w.altitude)} · ${esc(peakInfo(w.domain).disc)}</span></div>
            ${cardHtml(w)}
          </div>`;
        }).join("")}</div>
      </div>`;
    } else {
      [{label:"麓・直感（150 m — 450 m）",min:0,max:450},{label:"中腹・教養（500 m — 950 m）",min:451,max:950},{label:"高地・体系（1,000 m — 1,750 m）",min:951,max:1750},{label:"主峰・一次資料（1,800 m — 2,450 m）",min:1751,max:3000}].forEach((b, bi) => {
        const items = linked.filter(w => w.altitude >= b.min && w.altitude <= b.max); if (!items.length) return;
        const tierPrefix = STATE.arch === "drafting-sf" ? `${circledNum(bi + 1)} ` : "△ ";
        html += `<div style="margin-bottom:20px"><div class="numeral" style="font-size:12px;color:var(--gold);border-bottom:1px solid var(--rule);padding-bottom:4px;margin-bottom:11px">${tierPrefix}${b.label}</div><div class="sf-scanline" style="margin:-9px 0 11px"></div><div class="work-grid">${items.map((it, ii) => cardHtml(it, ii)).join("")}</div></div>`;
      });
    }
  }
  if (!linked.length && !isDisc) html += `<div style="padding:26px;text-align:center;color:var(--ink-faint);border:1px dashed var(--rule)">この問いに紐づく文献はまだありません。右上の「✦ この問いの文献を自律探索・拡充」を押してください。</div>`;
  $("qContent").innerHTML = html;
  $("qContent").querySelectorAll("[data-qsort]").forEach(b => { b.onclick = () => { STATE.qSortMode = b.dataset.qsort; renderQuaestiones(); }; });
  $("qContent").querySelectorAll("[data-open-w]").forEach(el => { el.onclick = () => openInScriptorium(el.dataset.openW, "signum"); });
  $("qContent").querySelectorAll("[data-pin-w]").forEach(el => { el.onclick = async e => { e.stopPropagation(); await toggleWorkPin(getWorkById(el.dataset.pinW)); renderQuaestiones(); }; });
  $("qContent").querySelectorAll("[data-q-st]").forEach(el => { el.onclick = async e => { e.stopPropagation(); await cycleWorkStatus(getWorkById(el.dataset.qSt)); renderQuaestiones(); }; });
  if ($("btnAutoDiscoverQ")) $("btnAutoDiscoverQ").onclick = () => discoverWorksForQuestion(q);
  if ($("btnDelQ")) $("btnDelQ").onclick = async () => { await deleteQuestion(q.id); STATE.selectedQId = STATE.questions[0]?.id || ""; renderQuaestiones(); toast("問いを削除しました"); };
}

