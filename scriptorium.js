/**
 * @file js/ui/scriptorium.js
 * @role Room III (SCRIPTORIUM) 写本室（I.栞 II.校註/RADIX III.弁証問答/対論 IV.引用脈絡 V.問い）
 * @depends state-utils.js, ornaments.js, search.js, ai-router.js, discovery.js, exlibris-share.js, porticus-folio.js, engines/art-engine.js
 * @provides renderScriptorium, renderStudySignum, renderStudyPontifex, renderStudyDisputatio, renderStudyNexus, renderStudyAporia
 * @do-not-break #scriptoriumRoot, #scPanelBody
 */
"use strict";

/* === 11. ROOM III: SCRIPTORIUM === */
function renderScriptorium() {
  const w = getWorkById(STATE.activeWorkId); if (!w) return; normalizeWork(w);
  const pk = peakInfo(w.domain), pct = Number(w.progress?.pct || (w.status==="踏破済"||w.status==="殿堂"?100:0)), g = dividerGlyph();
  const scInsc = window.ATH_ART ? window.ATH_ART.getStyleInscriptions(STATE.style, w, 0) : { theologyBar:"", hanshinHtml:"" };
  const scArtLayer = window.ATH_ART ? window.ATH_ART.buildFolioArtLayerHtml(STATE.style, w) : "";
  $("scriptoriumRoot").innerHTML = `
    <div class="codex-folio" style="margin-bottom:16px" data-watermark="${STATE.arch==="drafting-sf"?"S":""}">
      ${scArtLayer}${scInsc.hanshinHtml || ""}${cornerRosettesHtml()}<span class="sf-vert-label" aria-hidden="true">SCRIPTORIUM // COVENANT</span>${ribbonBtnHtml(w, 'id="scPinRibbon"')}
      <div class="running-head"><span>EX LIBRIS — 蔵書票</span><span>${STATE.arch==="drafting-sf"?`${circledNum(1)} `:""}ALT. ${fmtAlt(w.altitude)} · ${esc(pk.name)}</span></div>
      ${scInsc.theologyBar || ""}
      <div class="marginalia-line">
        <strong class="numeral" style="color:var(--gold)">標高 ${fmtAlt(w.altitude)}</strong>
        <span class="marginalia-sep">${g}</span><span style="display:inline-flex;align-items:center;gap:4px">${peakEmblemSvg(w.domain, 15)}${esc(pk.disc)}</span>
        <span class="marginalia-sep">${g}</span><span>${esc(w.media)} / ${esc(w.imprint||"蔵書")}</span>
        <span class="marginalia-sep">${g}</span><span class="wax-seal ${waxClass(w.status)} ${STATE.justStampedWorkId===w.id?"is-stamping":""}" id="scStatusSeal" title="タップで切替">${esc(w.status)} ↻</span>
      </div>
      <h2 class="section-title" style="margin-bottom:4px">${esc(w.title)}</h2>
      ${w.jaSubtitle ? `<div class="excerpt-ja-sub">— ${esc(w.jaSubtitle)}</div>` : ""}
      <div style="font-size:14px;color:var(--ink-soft);margin-bottom:9px">${esc(w.author)} ${w.year?`（${esc(formatYearLabel(parseYearNum(w.year), w.year))}）`:""}</div>
      ${(() => {
        const contemps = findContemporaryWorks(w);
        if (!contemps.length) return "";
        return `<div class="contemp-bar"><span>§ 同時代の隣書：</span>${contemps.map(c => `<button type="button" class="contemp-chip" data-contemp-id="${esc(c.work.id)}">『${esc(c.work.title)}』（${esc(formatYearLabel(c.y2, c.work.year))}・${esc(peakInfo(c.work.domain).disc)}）</button>`).join("")}</div>`;
      })()}
      <div class="brass-bar" style="margin-bottom:12px"><div class="brass-bar-fill" style="width:${pct}%"></div></div>
      ${renderExternalLinksHtml(w)}
      <div style="display:flex;flex-wrap:wrap;gap:7px;align-items:center">
        <select id="scStatus" style="width:auto;padding:5px 9px;font-size:12px">${STATUSES.map(s => `<option value="${s}" ${w.status===s?"selected":""}>踏破状態：${s}</option>`).join("")}</select>
        <select id="scQuestion" style="width:auto;padding:5px 9px;font-size:12px"><option value="">問い：未設定</option>${STATE.questions.map(q => `<option value="${esc(q.id)}" ${(w.questionIds?.[0]||"")===q.id?"selected":""}>問い：${esc(q.title)}</option>`).join("")}</select>
        <button class="btn btn-sm btn-ghost" id="btnScJumpMap" type="button">△ 地図でこの標高を見る</button>
        <button class="btn btn-sm btn-ghost" id="btnScCross" type="button">⇄ 同標高へ</button>
        <button class="btn btn-sm btn-ghost" id="btnScAscend" type="button">▲ 次の段へ</button>
        <button class="btn btn-sm btn-ghost" id="btnScReformat" type="button">✦ 司書による要約・一言を再編</button>
        <button class="btn btn-sm ${STATE.quietStudy?"btn-accent":"btn-ghost"}" id="btnQuietStudy" type="button" aria-pressed="${STATE.quietStudy?"true":"false"}">${STATE.quietStudy?"✦ 静音書斎：ON":"静音書斎"}</button>
        ${w.youtubeId ? `<button class="btn btn-sm btn-accent" id="btnToggleYt" type="button">講義映像を再生</button>` : ""}
      </div><div id="ytSlot" class="is-hidden"></div>
    </div>
    <div class="subtabs" id="scSubtabs">${[["signum","I. 栞・途中メモ"],["pontifex","II. 校註・架け橋"],["disputatio","III. 弁証問答"],["nexus","IV. 引用の脈絡"],["aporia","V. 生まれた問い"]].map(([k,l]) => `<button class="subtab ${STATE.studyTab===k?"active":""}" data-stab="${k}" type="button">${l}</button>`).join("")}</div>
    <div class="codex-folio" id="scPanelBody"></div>`;
  if ($("scPinRibbon")) $("scPinRibbon").onclick = async () => { await toggleWorkPin(w); renderScriptorium(); };
  $("scStatusSeal").onclick = async () => { await cycleWorkStatus(w); renderScriptorium(); };
  $("scStatus").onchange = async e => { w.status = e.target.value; if (w.status==="踏破済"||w.status==="殿堂") { if (w.progress) w.progress.pct=100; STATE.justStampedWorkId = w.id; setTimeout(() => { STATE.justStampedWorkId = ""; }, 600); } await saveWork(w); toast(`踏破状態を「${w.status}」へ更新しました`); renderScriptorium(); };
  if ($("btnQuietStudy")) $("btnQuietStudy").onclick = () => { toggleQuietStudy(); renderScriptorium(); };
  if ($("btnScReformat")) $("btnScReformat").onclick = async () => { const b = $("btnScReformat"); b.disabled = true; b.textContent = "編纂中……"; try { await reformatWorkEditorial(w, () => renderScriptorium()); } finally { if ($("btnScReformat")) $("btnScReformat").disabled = false; } };
  $("scQuestion").onchange = async e => { w.questionIds = e.target.value ? [e.target.value] : []; await saveWork(w); toast("問いの紐づけを更新しました"); };
  $("scriptoriumRoot").querySelectorAll("[data-contemp-id]").forEach(b => {
    b.onclick = () => { const t = getWorkById(b.dataset.contempId); if (t) { openInScriptorium(t.id, "signum"); toast(`同時代の隣書へ移動：『${t.title}』`); } };
  });
  $("btnScJumpMap").onclick = () => jumpToWorkOnMap(w);
  if ($("btnScCross")) $("btnScCross").onclick = () => {
    const nx = findCrossPeakWork(w);
    if (!nx) return toast("別峰の候補が見つかりませんでした");
    openInScriptorium(nx.id, "signum");
    toast(`別峰「${peakInfo(nx.domain).disc}」へ横断：『${nx.title}』（${fmtAlt(nx.altitude)}）`);
  };
  if ($("btnScAscend")) $("btnScAscend").onclick = () => {
    const up = findNextAltitudeWork(w);
    if (!up) return toast("この峰の頂に達しています");
    openInScriptorium(up.id, "pontifex");
    toast(`次の標高へ登攀：『${up.title}』（${fmtAlt(up.altitude)}）`);
  };
  if ($("btnToggleYt")) $("btnToggleYt").onclick = () => {
    const sl = $("ytSlot");
    if (sl.classList.contains("is-hidden")) { sl.classList.remove("is-hidden"); sl.innerHTML = `<div class="yt-frame"><iframe src="https://www.youtube.com/embed/${esc(w.youtubeId)}?rel=0" allowfullscreen></iframe></div>`; $("btnToggleYt").textContent = "映像を閉じる"; }
    else { sl.classList.add("is-hidden"); sl.innerHTML = ""; $("btnToggleYt").textContent = "講義映像を再生"; }
  };
  $("scSubtabs").querySelectorAll("[data-stab]").forEach(b => { b.onclick = () => { STATE.studyTab = b.dataset.stab; renderScriptorium(); }; });
  ({ signum:renderStudySignum, pontifex:renderStudyPontifex, disputatio:renderStudyDisputatio, nexus:renderStudyNexus, aporia:renderStudyAporia }[STATE.studyTab])(w);
}

function renderStudySignum(w) {
  const pr = w.progress, margs = w.marginalia || [];
  const camp = w.camp && typeof w.camp === "object" ? w.camp : { active: false, spot: "", note: "" };
  const isBc = Boolean(camp.active);
  const isRef = w.nodeRole === "ref";
  const revCnt = Math.max(0, Number(w.revisitCount) || 0);
  const detourCandidates = (STATE.works || [])
    .filter(x => x && x.id !== w.id)
    .slice()
    .sort((a, b) => ((b.camp?.active ? 1 : 0) - (a.camp?.active ? 1 : 0)) || ((Number(b.altitude) || 0) - (Number(a.altitude) || 0)));
  $("scPanelBody").innerHTML = `
    <div class="running-head"><span>SIGNUM — 栞・読書進捗と書き出し</span><span class="numeral">進捗 ${pr.pct||0}%</span></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin-bottom:10px">
      <div><div style="font-size:11px;color:var(--ink-faint)">章・節</div><input type="text" id="sgChap" value="${esc(pr.chapter||"")}" placeholder="例：第3章"></div>
      <div><div style="font-size:11px;color:var(--ink-faint)">現在</div><input type="number" id="sgCur" min="0" value="${Number(pr.cur||0)}"></div>
      <div><div style="font-size:11px;color:var(--ink-faint)">総量</div><input type="number" id="sgTot" min="1" value="${Number(pr.total||100)}"></div>
      <div><div style="font-size:11px;color:var(--ink-faint)">単位</div><select id="sgUnit">${["頁","章","分","巻"].map(u => `<option value="${u}" ${(pr.unit||"頁")===u?"selected":""}>${u}</option>`).join("")}</select></div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px"><input type="text" id="sgPause" value="${esc(pr.pauseNote||"")}" placeholder="中断箇所の覚え書き" style="flex:1;min-width:180px"><button class="btn btn-accent" id="btnSaveSignum" type="button">栞を挟む</button></div>
    <div class="sc-export-bar"><button class="btn btn-sm btn-accent" id="btnCopyNoteMd" type="button">✎ note用 Markdown 複写</button><details class="ath-export-menu"><summary class="btn btn-sm btn-ghost">書き出し・共有 ▾</summary><div class="ath-export-pop"><button class="btn btn-sm btn-ghost" id="btnCopyMd" type="button">Markdown 複写</button><button class="btn btn-sm btn-ghost" id="btnCopyBib" type="button">BibTeX 複写</button><button class="btn btn-sm btn-ghost" id="btnSignumQuoteCard" type="button">✦ 装丁引用カードPNG</button><button class="btn btn-sm btn-ghost" id="btnSignumSurveyCard" type="button">△ 2D測量図カードPNG</button></div></details></div>
    <div class="arch-divider">${dividerGlyph()}</div>
    <div class="running-head" style="margin-bottom:10px"><span>CAMPUS &amp; ROUTE — 山行設営（BC・水場・迂回・再読）</span><span class="numeral">${isBc ? "BC設営中" : "通常"} · 再読 ${revCnt} 回</span></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
      <button class="btn btn-sm ${isBc ? "btn-accent" : "btn-ghost"}" id="btnToggleBc" type="button" role="switch" aria-checked="${isBc ? "true" : "false"}">△ ベースキャンプ（BC）：${isBc ? "ON" : "OFF"}</button>
      <button class="btn btn-sm ${isRef ? "btn-accent" : "btn-ghost"}" id="btnToggleRef" type="button" role="switch" aria-checked="${isRef ? "true" : "false"}">◎ 水場・常備リファレンス：${isRef ? "ON" : "OFF"}</button>
      <div style="display:inline-flex;align-items:center;gap:6px;border:1px solid var(--rule);padding:2px 8px;background:var(--folio-alt,var(--folio))">
        <span style="font-size:11.5px;color:var(--ink-soft)">再読回数</span>
        <button class="btn btn-sm btn-ghost" id="btnRevisitDec" type="button" style="min-height:24px;padding:0 7px">−</button>
        <strong class="numeral" id="revisitVal" style="min-width:20px;text-align:center;color:var(--gold)">${revCnt}</strong>
        <button class="btn btn-sm btn-ghost" id="btnRevisitInc" type="button" style="min-height:24px;padding:0 7px">＋</button>
      </div>
    </div>
    <div id="campFieldsWrap" class="${isBc ? "" : "is-hidden"}" style="display:${isBc ? "grid" : "none"};grid-template-columns:minmax(120px,180px) 1fr auto;gap:8px;margin-bottom:10px;align-items:center">
      <input type="text" id="campSpot" value="${esc(camp.spot || "")}" placeholder="撤退地点（例：p.84）">
      <input type="text" id="campNote" value="${esc(camp.note || "")}" placeholder="撤退メモ・補強したい概念（例：固有値の定義で停止）">
      <button class="btn btn-sm btn-accent" id="btnSaveCamp" type="button">BC記録を保存</button>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px">
      <span style="font-size:11.5px;color:var(--ink-soft)">迂回ルート接続（この文献をどのBCからの迂回先にするか）：</span>
      <select id="scDetourOf" style="flex:1;min-width:200px;max-width:380px;padding:5px 9px;font-size:12px">
        <option value="">迂回元なし（通常の主幹トレイル）</option>
        ${detourCandidates.map(x => `<option value="${esc(x.id)}" ${w.detourOf === x.id ? "selected" : ""}>${x.camp?.active ? "[BC] " : ""}『${esc(x.title)}』（${fmtAlt(x.altitude)}）</option>`).join("")}
      </select>
    </div>
    <div class="arch-divider">${dividerGlyph()}</div>
    <div class="running-head" style="margin-bottom:10px"><span>MARGINALIA — 傍注・断片メモ</span><span class="numeral">${margs.length} 件</span></div>
    <div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:10px"><input type="text" id="margLoc" value="${esc(formatProgressStr(pr))}" placeholder="位置（例：第3章 p.92）" style="width:165px"><input type="text" id="margText" placeholder="引用・気づき・疑問を傍注として書き留める..." style="flex:1;min-width:180px"><button class="btn btn-sm" id="btnAddMarg" type="button">傍注を刻む</button></div>
    <div id="margList">${margs.length ? [...margs].reverse().map((m, r) => `<div class="frag-card"><div class="frag-head"><span>¶ [ ${esc(m.loc||"余白")} ] — ${esc(m.date||"")}</span><div style="display:flex;gap:5px"><button class="btn btn-sm btn-ghost" style="padding:1px 8px;min-height:26px;font-size:11px" data-card-m="${margs.length-1-r}" type="button">✦ 装丁カード</button><button class="btn btn-sm btn-ghost" style="padding:1px 7px;min-height:26px;font-size:11px" data-del-m="${margs.length-1-r}" type="button">削除</button></div></div><div style="font-size:14px;white-space:pre-wrap">${esc(m.text)}</div></div>`).join("") : `<div style="font-size:13px;color:var(--ink-faint)">まだ余白メモはありません。</div>`}</div>
    <div class="arch-divider">${dividerGlyph()}</div>
    <div class="running-head" style="margin-bottom:8px"><span>BACKLINKS — 書庫内の双方向リンク</span><span class="numeral">自動照合</span></div>
    <div id="scBacklinksSlot"></div>`;
  $("btnSaveSignum").onclick = async () => {
    const cur = Math.max(0, Number($("sgCur").value)||0), tot = Math.max(1, Number($("sgTot").value)||100), pct = Math.min(100, Math.round(cur/tot*100));
    w.progress = { chapter:$("sgChap").value.trim(), cur, total:tot, unit:$("sgUnit").value, pct, pauseNote:$("sgPause").value.trim() };
    if ((cur>0||w.progress.chapter) && w.status==="未踏") w.status = "登攀中";
    if (pct===100 && w.status==="登攀中") w.status = "踏破済";
    await saveWork(w); toast("栞と進捗を保存しました"); renderScriptorium();
  };
  $("btnCopyMd").onclick = () => copyTextSafe(`# ${w.title}\n- 著者: ${w.author}\n- 標高: ${w.altitude}m / ${peakInfo(w.domain).disc}\n\n${stripCharCounts(w.hook3)}\n\n${margs.map(m => `- [${m.loc}] ${m.text}`).join("\n")}`);
  if ($("btnCopyNoteMd")) $("btnCopyNoteMd").onclick = () => {
    const pkInfo = peakInfo(w.domain);
    const refUrl = w.oaUrl || w.url || (w.doi ? `https://doi.org/${w.doi}` : "");
    const lines = [
      `# 『${w.title}』読書記録${w.jaSubtitle ? ` — ${w.jaSubtitle}` : ""}`,
      "",
      `- **著者**: ${w.author || "不詳"}${w.year ? `（${w.year}）` : ""}`,
      `- **領域・標高**: ${pkInfo.disc}（${pkInfo.name} / ${w.altitude}m）`,
      `- **媒体・出典**: ${w.media || "蔵書"}${w.imprint ? ` / ${w.imprint}` : ""}`,
      ...(refUrl ? [`- **参照リンク**: ${refUrl}`] : []),
      "",
      "## 要諦",
      stripCharCounts(w.hook3 || "（未記入）"),
      ""
    ];
    if (w.quote) {
      lines.push("## 印象的な一節", `> ${stripCharCounts(w.quote)}`, "");
    }
    if (margs.length) {
      lines.push("## 傍注・読書メモ");
      margs.forEach(m => {
        lines.push(`### ${m.loc || "余白"}${m.date ? `（${m.date}）` : ""}`, stripCharCounts(m.text), "");
      });
    }
    if (w.aporias && w.aporias.length) {
      lines.push("## 残された問い（アポリア）");
      w.aporias.forEach(a => lines.push(`- ${a.text}${a.bridge ? `（接続先：${a.bridge}）` : ""}`));
      lines.push("");
    }
    copyTextSafe(lines.join("\n"), "note貼付用 Markdown をコピーしました");
  };

  // 双方向リンク（同問い / 相互言及 / 同標高帯の隣書）
  (() => {
    const slot = $("scBacklinksSlot");
    if (!slot) return;
    const myTitle = String(w.title || "").trim();
    const myNotesAll = `${(w.marginalia || []).map(m => m.text).join(" ")} ${w.hook3 || ""}`;
    const myQIds = new Set(w.questionIds || []);
    const links = [];
    const seenIds = new Set([w.id]);

    for (const other of (STATE.works || [])) {
      if (!other || seenIds.has(other.id)) continue;
      const oTitle = String(other.title || "").trim();
      const oNotesAll = `${(other.marginalia || []).map(m => m.text).join(" ")} ${other.hook3 || ""}`;
      const reasons = [];
      if (myTitle.length >= 3 && oNotesAll.includes(myTitle)) reasons.push("相手が本書に言及");
      if (oTitle.length >= 3 && myNotesAll.includes(oTitle)) reasons.push("本書メモで言及");
      if (myQIds.size && (other.questionIds || []).some(qid => myQIds.has(qid))) reasons.push("同じ問いを共有");
      if (reasons.length) {
        seenIds.add(other.id);
        links.push({ work: other, reason: reasons.join(" · "), prio: reasons.length * 10 });
      }
    }
    if (links.length < 4) {
      for (const other of (STATE.works || [])) {
        if (!other || seenIds.has(other.id)) continue;
        if (other.domain === w.domain && Math.abs((Number(other.altitude) || 500) - (Number(w.altitude) || 500)) <= 200) {
          seenIds.add(other.id);
          links.push({ work: other, reason: "同峰・近接標高", prio: 1 });
          if (links.length >= 6) break;
        }
      }
    }
    links.sort((a, b) => b.prio - a.prio || a.work.altitude - b.work.altitude);
    const shown = links.slice(0, 6);
    if (!shown.length) {
      slot.innerHTML = `<div style="font-size:12.5px;color:var(--ink-faint)">まだ双方向リンク先の蔵書がありません。同じ問いへ紐づけるか、傍注で他書名に触れると自動で繋がります。</div>`;
      return;
    }
    slot.innerHTML = `<div style="display:flex;flex-direction:column;gap:6px">${shown.map(it => `
      <div class="roadmap-row" style="margin-bottom:0;padding:8px 11px" data-bl-id="${esc(it.work.id)}">
        <span class="numeral" style="font-size:11.5px;color:var(--gold);min-width:54px">${fmtAlt(it.work.altitude)}</span>
        <div style="flex:1;min-width:0">
          <div style="font-weight:600;font-size:13.5px">${esc(it.work.title)}</div>
          <div style="font-size:11.5px;color:var(--ink-soft)">${esc(it.work.author || "")} · <span style="color:var(--accent)">${esc(it.reason)}</span></div>
        </div>
        <span style="font-size:11px;color:var(--gold)">開く →</span>
      </div>`).join("")}</div>`;
    slot.querySelectorAll("[data-bl-id]").forEach(el => {
      el.onclick = () => openInScriptorium(el.dataset.blId, "signum");
    });
  })();
  $("btnCopyBib").onclick = () => copyTextSafe(`@misc{${(w.author||"anon").replace(/\s+/g,"").slice(0,8)}${w.year||"nd"},\n  title = {${w.title}},\n  author = {${w.author}},\n  year = {${w.year||""}}\n}`);
  $("btnAddMarg").onclick = async () => { const text = $("margText").value.trim(); if (!text) return; w.marginalia = [...(w.marginalia||[]), { id:"m-"+Date.now(), loc:$("margLoc").value.trim()||"余白", date:new Date().toISOString().slice(0,10), text }]; await saveWork(w); toast("傍注を刻みました"); renderStudySignum(w); };
  const refreshPlanMapsAfterEdit = () => {
    if (typeof PLAN_CONTROLLERS !== "undefined" && PLAN_CONTROLLERS?.forEach) {
      PLAN_CONTROLLERS.forEach(c => c.scheduleDraw && c.scheduleDraw(true));
    }
  };
  if ($("btnToggleBc")) $("btnToggleBc").onclick = async () => {
    const nextActive = !(w.camp && w.camp.active);
    w.camp = {
      active: nextActive,
      spot: (w.camp?.spot || formatProgressStr(w.progress) || "").trim(),
      note: (w.camp?.note || w.progress?.pauseNote || "").trim(),
      updatedAt: Date.now()
    };
    await saveWork(w);
    refreshPlanMapsAfterEdit();
    toast(nextActive ? "ベースキャンプ（BC）を設営しました" : "ベースキャンプ（BC）を撤収しました");
    renderStudySignum(w);
  };
  if ($("btnSaveCamp")) $("btnSaveCamp").onclick = async () => {
    w.camp = {
      active: true,
      spot: ($("campSpot")?.value || "").trim(),
      note: ($("campNote")?.value || "").trim(),
      updatedAt: Date.now()
    };
    await saveWork(w);
    refreshPlanMapsAfterEdit();
    toast("BCの撤退地点・メモを保存しました");
    renderStudySignum(w);
  };
  if ($("btnToggleRef")) $("btnToggleRef").onclick = async () => {
    w.nodeRole = w.nodeRole === "ref" ? "normal" : "ref";
    await saveWork(w);
    refreshPlanMapsAfterEdit();
    toast(w.nodeRole === "ref" ? "水場・常備リファレンスに設定しました" : "水場設定を解除しました");
    renderStudySignum(w);
  };
  if ($("btnRevisitDec")) $("btnRevisitDec").onclick = async () => {
    w.revisitCount = Math.max(0, (Number(w.revisitCount) || 0) - 1);
    await saveWork(w);
    refreshPlanMapsAfterEdit();
    renderStudySignum(w);
  };
  if ($("btnRevisitInc")) $("btnRevisitInc").onclick = async () => {
    w.revisitCount = Math.min(99, (Number(w.revisitCount) || 0) + 1);
    await saveWork(w);
    refreshPlanMapsAfterEdit();
    toast(`再読回数を ${w.revisitCount} 回へ記録しました（踏破トレイルが濃くなります）`);
    renderStudySignum(w);
  };
  if ($("scDetourOf")) $("scDetourOf").onchange = async e => {
    w.detourOf = e.target.value || "";
    await saveWork(w);
    refreshPlanMapsAfterEdit();
    toast(w.detourOf ? "迂回ルートを地図へ接続しました" : "迂回ルート接続を解除しました");
  };
  if ($("btnSignumQuoteCard")) $("btnSignumQuoteCard").onclick = () => exportQuoteCardPng(w, w.quote || (margs.at(-1)?.text) || stripCharCounts(w.hook3 || "").split(/\n/)[0] || w.title);
  if ($("btnSignumSurveyCard")) $("btnSignumSurveyCard").onclick = () => {
    if (typeof exportSurveyMapCardPng === "function") exportSurveyMapCardPng(w.quote || `『${w.title}』 — ${w.author || ""}`);
    else toast("2D測量図カード機能が読み込まれていません");
  };
  $("margList").querySelectorAll("[data-card-m]").forEach(b => { b.onclick = () => { const m = w.marginalia[Number(b.dataset.cardM)]; if (m) exportQuoteCardPng(w, m.text, m.loc); }; });
  $("margList").querySelectorAll("[data-del-m]").forEach(b => { b.onclick = async () => { w.marginalia.splice(Number(b.dataset.delM),1); await saveWork(w); renderStudySignum(w); }; });
}
function renderStudyPontifex(w) {
  const prereqs = w.prereqs?.length ? w.prereqs : ["この分野の基本用語への親しみ"], checked = new Set(w.checkedPrereqs || []), qid = w.questionIds?.[0];
  const steps = [{min:0,max:450},{min:451,max:950},{min:951,max:1750},{min:1751,max:3000}].map(b => w.altitude>=b.min && w.altitude<=b.max ? {work:w,isCurrent:true} : { work: STATE.works.find(x => x.altitude>=b.min && x.altitude<=b.max && qid && x.questionIds?.includes(qid)) || STATE.works.find(x => x.altitude>=b.min && x.altitude<=b.max && x.domain===w.domain) || STATE.works.find(x => x.altitude>=b.min && x.altitude<=b.max), isCurrent:false });
  $("scPanelBody").innerHTML = `
    <div class="running-head"><span>PONTIFEX — 前提知識と登攀の架け橋</span><span class="numeral">${checked.size} / ${prereqs.length} 確認済</span></div>
    <div class="excerpt-body" style="margin-bottom:14px"><p>${esc(stripCharCounts(w.hook3))}</p></div>
    <div style="font-size:12px;color:var(--gold);margin-bottom:7px">§ 前提知識チェッカー（RADIX 逆引き対応）</div>
    <div style="border:1px solid var(--rule);margin-bottom:12px" id="prereqBox">${prereqs.map((p,i) => {
      const noNeed = /前提知識は不要/.test(p);
      return `<div class="prereq-row">
        <label style="display:flex;align-items:center;gap:9px;cursor:pointer;flex:1;min-width:160px"><input type="checkbox" data-pi="${i}" ${checked.has(i)?"checked":""} style="width:15px;height:15px;accent-color:var(--accent)"><span>${esc(p)}</span></label>
        ${noNeed ? "" : `<button class="btn btn-sm btn-ghost" style="padding:2px 9px;min-height:26px;font-size:11px" data-radix="${i}" type="button">▽ 麓へ降りて補う</button>`}
      </div>`;
    }).join("")}</div>
    <div id="radixSlot"></div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px"><div style="font-size:12px;color:var(--gold)">§ 登攀の階段（麓から主峰へ）</div><button class="btn btn-sm btn-accent" id="btnAiPontifex" type="button">校註・架け橋を生成</button></div>
    <div id="aiPontifexOut" class="${w.aiBridge?"":"is-hidden"}" style="margin-bottom:14px">${w.aiBridge?`<div class="disputatio-box" style="border-left-color:var(--accent);margin-top:0">${esc(stripCharCounts(w.aiBridge))}</div>`:""}</div>
    ${steps.map(s => s.work ? `<div class="roadmap-row ${s.isCurrent?"current":""}" data-rm="${esc(s.work.id)}"><span class="numeral" style="font-size:12px;color:var(--gold);min-width:60px">${fmtAlt(s.work.altitude)}</span><div><div style="font-weight:600;font-size:14.5px">${esc(s.work.title)} ${s.isCurrent?"（現在地）":""}</div><div style="font-size:12px;color:var(--ink-soft)">${esc(s.work.author)} · ${esc(s.work.imprint||s.work.media)}</div></div></div>` : "").join("")}`;

  $("prereqBox").querySelectorAll("input").forEach(cb => { cb.onchange = async () => { const i = Number(cb.dataset.pi); cb.checked ? checked.add(i) : checked.delete(i); w.checkedPrereqs = [...checked]; await saveWork(w); renderStudyPontifex(w); }; });
  $("prereqBox").querySelectorAll("[data-radix]").forEach(btn => {
    btn.onclick = async () => {
      const pText = prereqs[Number(btn.dataset.radix)] || "";
      const slot = $("radixSlot");
      const localHits = findLocalPrereqWorks(w, pText);
      slot.innerHTML = `<div class="radix-panel">
        <div class="radix-head"><span>RADIX — 「${esc(pText)}」を麓で補う</span><button class="btn btn-sm btn-ghost" style="padding:1px 7px;min-height:24px;font-size:10.5px" id="btnCloseRadix" type="button">閉じる</button></div>
        <div style="font-size:11.5px;color:var(--gold);margin-bottom:5px">① 書庫内の入門書・関連蔵書（現在地より低標高）</div>
        <div id="radixLocal">${localHits.length ? localHits.map(lw => `<div class="roadmap-row" style="margin-bottom:6px;cursor:default">
          <span class="numeral" style="font-size:11.5px;color:var(--gold);min-width:52px">${fmtAlt(lw.altitude)}</span>
          <div style="flex:1;min-width:0"><div style="font-weight:600;font-size:13.5px">${esc(lw.title)}</div><div style="font-size:11.5px;color:var(--ink-soft)">${esc(lw.author)} · ${esc(lw.media)}</div></div>
          <button class="btn btn-sm btn-accent" data-radix-open="${esc(lw.id)}" type="button">書庫の入門書を開く</button>
        </div>`).join("") : `<div style="font-size:12px;color:var(--ink-faint);margin-bottom:8px">書庫内に直接一致する低標高の入門書は見つかりませんでした。下の外部候補から補えます。</div>`}</div>
        <div style="font-size:11.5px;color:var(--gold);margin:10px 0 5px">② 外部の麓〜中腹（YouTube・漫画・ブルーバックス・新書）から探す</div>
        <div id="radixExt"><div style="font-size:12px;color:var(--ink-soft)">「${esc(pText)}」の入門候補を照会しています……</div></div>
      </div>`;
      $("btnCloseRadix").onclick = () => { slot.innerHTML = ""; };
      slot.querySelectorAll("[data-radix-open]").forEach(b => { b.onclick = () => openInScriptorium(b.dataset.radixOpen, "signum"); });

      try {
        const cleanQ = pText.replace(/[『』「」]/g, " ").trim();
        const normP = normalizeAcademicQuery(cleanQ);
        const excl = buildExclusionSets([w, ...localHits]);
        const [fhRes, gbIntro] = await Promise.all([
          searchFoothillsEnhanced(cleanQ, normP, { page: 1, excludeKeys: excl.keys, excludeTitles: excl.titles }),
          searchGoogleBooksPaged(`${normP.jaTokens.slice(0, 2).join(" ") || normP.cleaned} 入門 新書`, { lang: "ja", startIndex: 0, limit: 6 })
        ]);
        const merged = [], seenR = new Set();
        for (const it of [...(fhRes.results || []), ...gbIntro.filter(c => isCandidateCleanAndRelevant(c, normP, [])).map(c => ({ ...c, altitude: Math.min(650, inferBookAltitude(c.imprint, c.hook3, c.title)), media: inferBookAltitude(c.imprint, c.hook3, c.title) <= 350 ? "高校良書" : "文庫・一般書", sourceApi: "Google Books" }))]) {
          const k = normKey(it.title, it.author);
          if (seenR.has(k) || Number(it.altitude || 300) > 850) continue;
          seenR.add(k); merged.push(it);
          if (merged.length >= 4) break;
        }
        if (!merged.length) {
          $("radixExt").innerHTML = `<div style="font-size:12px;color:var(--ink-faint)">外部候補を取得できませんでした。書庫・探索タブからも検索できます。</div>`;
          return;
        }
        $("radixExt").innerHTML = merged.map((it, idx) => {
          const ex = findExistingWork(it.title, it.author, it.doi);
          return `<div class="roadmap-row" style="margin-bottom:6px;cursor:default">
            <span class="numeral" style="font-size:11.5px;color:var(--accent);min-width:52px">${fmtAlt(it.altitude)}</span>
            <div style="flex:1;min-width:0">
              <div style="font-weight:600;font-size:13.5px">${esc(it.title)}</div>
              <div style="font-size:11.5px;color:var(--ink-soft)">${esc(it.author)} · ${esc(it.media)} / ${esc(it.imprint || "入門")}</div>
              <div style="font-size:12px;color:var(--ink);margin:2px 0 4px">${esc(stripCharCounts(it.hook3 || "").slice(0, 120))}</div>
              ${renderExternalLinksHtml(it)}
            </div>
            ${ex ? `<button class="btn btn-sm btn-ghost" data-radix-open="${esc(ex.id)}" type="button">収蔵済</button>`
                 : `<button class="btn btn-sm btn-accent" data-radix-add="${idx}" type="button">書庫へ収蔵</button>`}
          </div>`;
        }).join("");
        $("radixExt").querySelectorAll("[data-radix-open]").forEach(b => { b.onclick = () => openInScriptorium(b.dataset.radixOpen, "signum"); });
        $("radixExt").querySelectorAll("[data-radix-add]").forEach(b => {
          b.onclick = async () => {
            const it = merged[Number(b.dataset.radixAdd)];
            const nw = { id:"w-"+Date.now()+"-"+Math.random().toString(36).slice(2,5), title:it.title, author:it.author||"不詳", year:it.year||"", altitude:it.altitude||300, media:it.media||"高校良書", imprint:it.imprint||"RADIX収蔵", domain:it.domain||w.domain, hook3:stripCharCounts(it.hook3||`『${w.title}』の前提知識「${pText}」を補う入門文献。`), url:it.url||"", oaUrl:it.oaUrl||"", doi:it.doi||"", youtubeId:it.youtubeId||"", status:"未踏", pinned:false, questionIds:[...(w.questionIds||[])], prereqs:[], checkedPrereqs:[], marginalia:[], aporias:[], progress:{chapter:"",cur:0,total:100,unit:"頁",pct:0,pauseNote:""} };
            await saveWork(nw);
            b.textContent = "収蔵済（開く）"; b.classList.replace("btn-accent", "btn-ghost");
            b.onclick = () => openInScriptorium(nw.id, "signum");
            toast(`前提入門書を収蔵しました：${nw.title}`, 4800, { label: "地図で見る", onClick: () => jumpToWorkOnMap(nw) });
          };
        });
      } catch (e) {
        $("radixExt").innerHTML = `<div style="font-size:12px;color:var(--seal)">外部候補の照会に失敗しました（${esc(e.message || "通信エラー")}）。</div>`;
      }
    };
  });
  $("scPanelBody").querySelectorAll("[data-rm]").forEach(el => { el.onclick = () => { if (el.dataset.rm !== w.id) openInScriptorium(el.dataset.rm, "pontifex"); }; });
  $("btnAiPontifex").onclick = async () => {
    const out = $("aiPontifexOut"); out.classList.remove("is-hidden");
    if (!hasAI()) { out.innerHTML = `<div class="disputatio-box" style="border-left-color:var(--accent);margin-top:0">【校註案内】『${esc(w.title)}』（標高 ${fmtAlt(w.altitude)}）を読み解く際は、まず麓（150–400 m）の講義動画や入門書で全体像を掴み、同標高の異分野文献と並べて比較すると構造が鮮明になります。</div>`; return; }
    $("btnAiPontifex").disabled = true; out.innerHTML = `<div style="font-size:12.5px;color:var(--ink-soft)">校註を編纂しています……</div>`;
    try { w.aiBridge = stripCharCounts(await callGemini(`古典図書館の司書として、『${w.title}』（${w.author} / ${peakInfo(w.domain).disc}）を読み解くための前提知識と、異分野への学際的接続先を格調ある日本語で簡潔に解説してください。`)); await saveWork(w); out.innerHTML = `<div class="disputatio-box" style="border-left-color:var(--accent);margin-top:0">${esc(w.aiBridge)}</div>`; }
    catch (e) { out.innerHTML = `<div style="color:var(--seal)">エラー：${esc(e.message)}</div>`; }
    finally { $("btnAiPontifex").disabled = false; }
  };
}
function renderStudyDisputatio(w) {
  const mode = STATE.disputatioMode === "colloquium" ? "colloquium" : "single";
  const modeBar = `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:13px" id="dispModeTabs">
    <button class="tab-chip ${mode==="single"?"active":""}" data-dmode="single" type="button">I. 弁証問答（1冊）</button>
    <button class="tab-chip ${mode==="colloquium"?"active":""}" data-dmode="colloquium" type="button">II. 対論（COLLOQUIUM・2冊比較）</button>
  </div>`;

  if (mode === "colloquium") {
    const others = STATE.works.filter(x => x.id !== w.id).sort((a, b) => (a.domain !== w.domain ? -1 : 1) - (b.domain !== w.domain ? -1 : 1) || a.altitude - b.altitude);
    const defaultTarget = others.find(x => x.id === STATE.colloquiumTargetId) || others.find(x => x.domain !== w.domain) || others[0];
    if (defaultTarget) STATE.colloquiumTargetId = defaultTarget.id;

    $("scPanelBody").innerHTML = `
      <div class="running-head"><span>COLLOQUIUM — 2冊の比較対照問答</span><span>DIALOGUS</span></div>
      ${modeBar}
      <div style="display:flex;flex-direction:column;gap:9px">
        <div class="split-2">
          <div>
            <div style="font-size:11.5px;color:var(--gold);margin-bottom:3px">第一の書（現在地）</div>
            <input type="text" value="『${esc(w.title)}』（${esc(w.author)} / ${fmtAlt(w.altitude)}）" readonly>
          </div>
          <div>
            <div style="font-size:11.5px;color:var(--gold);margin-bottom:3px">第二の書（対論相手を選ぶ）</div>
            <select id="colTargetSel">${others.map(x => `<option value="${esc(x.id)}" ${x.id===STATE.colloquiumTargetId?"selected":""}>『${esc(x.title)}』（${esc(x.author)} · ${esc(peakInfo(x.domain).disc)} · ${fmtAlt(x.altitude)}）</option>`).join("")}</select>
          </div>
        </div>
        <div>
          <div style="font-size:11.5px;color:var(--gold);margin-bottom:3px">対論の主題・問い（任意・空欄なら両書から自動設定）</div>
          <input type="text" id="colTopic" placeholder="例：秩序と偶然はどちらが世界を形づくるか">
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-seal" id="btnRunColloquium" type="button">✦ 対論を開く</button>
          <button class="btn btn-sm btn-ghost is-hidden" id="btnColToNota" type="button">✎ 覚書へ転記</button>
          <button class="btn btn-sm btn-accent is-hidden" id="btnColPromoteQ" type="button">✦ この論点を新しい問いへ昇格</button>
        </div>
      </div>
      <div id="colResult"></div>`;

    $("dispModeTabs").querySelectorAll("[data-dmode]").forEach(b => { b.onclick = () => { STATE.disputatioMode = b.dataset.dmode; renderStudyDisputatio(w); }; });
    $("colTargetSel").onchange = e => { STATE.colloquiumTargetId = e.target.value; };

    let latestText = "", latestQuestionTitle = "", latestTarget = defaultTarget;
    $("btnRunColloquium").onclick = async () => {
      const w2 = getWorkById($("colTargetSel").value);
      if (!w2 || w2.id === w.id) return toast("対論相手の蔵書を選択してください");
      latestTarget = w2;
      const customTopic = $("colTopic").value.trim();
      $("btnRunColloquium").disabled = true;
      $("colResult").innerHTML = `<div style="margin-top:12px;font-size:13px;color:var(--ink-soft)">『${esc(w.title)}』と『${esc(w2.title)}』の対論を編纂しています……</div>`;

      const y1 = parseYearNum(w.year), y2 = parseYearNum(w2.year);
      const yearDiff = (y1 !== null && y2 !== null) ? `${Math.abs(y1 - y2)} 年差（${formatYearLabel(y1, w.year)} vs ${formatYearLabel(y2, w2.year)}）` : `${w.year || "年不詳"} vs ${w2.year || "年不詳"}`;
      const altDiff = Math.abs((Number(w.altitude) || 500) - (Number(w2.altitude) || 500));

      const renderLocalSheet = (errNote = "") => {
        const autoQ = customTopic || `『${w.title}』と『${w2.title}』が交差する構造原理とは何か`;
        latestQuestionTitle = autoQ;
        latestText = `【構造比較シート】『${w.title}』（${w.author}）×『${w2.title}』（${w2.author}）\n標高差：${altDiff} m / 時代差：${yearDiff}\n交差する核心の問い：${autoQ}`;
        $("colResult").innerHTML = `
          ${errNote ? `<div style="margin-top:10px;font-size:11.5px;color:var(--gold)">※ ${esc(errNote)}</div>` : `<div style="margin-top:10px;font-size:11.5px;color:var(--ink-faint)">※ APIキー未設定のため、2冊の座標と要諦を並列照合した構造比較シートを表示しています。</div>`}
          <div class="colloquium-grid">
            <div class="colloquium-card">
              <div class="numeral" style="font-size:10.5px;color:var(--gold)">${fmtAlt(w.altitude)} · ${esc(peakInfo(w.domain).disc)} · ${esc(formatYearLabel(y1, w.year))}</div>
              <div style="font-weight:600;font-size:14.5px;margin:2px 0">${esc(w.title)}</div>
              <div style="font-size:11.5px;color:var(--ink-soft);margin-bottom:6px">${esc(w.author)}</div>
              <div style="line-height:1.7">${esc(stripCharCounts(w.hook3 || "").slice(0, 160))}</div>
              <div style="margin-top:6px;font-size:11px;color:var(--ink-faint)">前提：${esc((w.prereqs || []).join(" / ") || "特になし")}</div>
            </div>
            <div class="colloquium-card">
              <div class="numeral" style="font-size:10.5px;color:var(--gold)">${fmtAlt(w2.altitude)} · ${esc(peakInfo(w2.domain).disc)} · ${esc(formatYearLabel(y2, w2.year))}</div>
              <div style="font-weight:600;font-size:14.5px;margin:2px 0">${esc(w2.title)}</div>
              <div style="font-size:11.5px;color:var(--ink-soft);margin-bottom:6px">${esc(w2.author)}</div>
              <div style="line-height:1.7">${esc(stripCharCounts(w2.hook3 || "").slice(0, 160))}</div>
              <div style="margin-top:6px;font-size:11px;color:var(--ink-faint)">前提：${esc((w2.prereqs || []).join(" / ") || "特になし")}</div>
            </div>
          </div>
          <div class="colloquium-qbox">
            <div class="numeral" style="font-size:10.5px;color:var(--accent);margin-bottom:4px">INTERSECTIO — 標高差 ${altDiff} m · 時代差 ${esc(yearDiff)}</div>
            <div><strong>交差する核心の問い：</strong>${esc(autoQ)}</div>
            <div style="font-size:12px;color:var(--ink-soft);margin-top:4px">補助問い：${esc(peakInfo(w.domain).disc)}の概念枠組みを${esc(peakInfo(w2.domain).disc)}へ移植したとき、どの前提が最初に崩れ、どの法則が残るか？</div>
          </div>`;
        $("btnColToNota").classList.remove("is-hidden");
        $("btnColPromoteQ").classList.remove("is-hidden");
      };

      if (!hasAI()) {
        renderLocalSheet();
        $("btnRunColloquium").disabled = false;
        return;
      }

      try {
        const prompt = `あなたは古典図書館「ATHENAEUM」の対論記録係です。以下の2冊の著者がひとつの問いをめぐって互いの立場から応答し合う模擬対論（3〜4往復）と、両書が交差する核心の問い（1〜2件）を純粋なJSONのみで出力してください（文字数表記・絵文字は一切禁止）。

第一の書：『${w.title}』（著者：${w.author} / 刊行：${w.year || "不詳"} / 分野：${peakInfo(w.domain).disc} / 標高：${w.altitude}m）
要諦：${stripCharCounts(w.hook3 || "").slice(0, 220)}

第二の書：『${w2.title}』（著者：${w2.author} / 刊行：${w2.year || "不詳"} / 分野：${peakInfo(w2.domain).disc} / 標高：${w2.altitude}m）
要諦：${stripCharCounts(w2.hook3 || "").slice(0, 220)}

対論テーマ：${customTopic || "両書を貫く共通の問いを自動で設定せよ"}

{"topic":"設定された対論テーマ","dialogue":[{"speaker":"著者名A","text":"格調高い日本語の応答"},{"speaker":"著者名B","text":"格調高い日本語の応答"}],"coreQuestions":["両書が交差する核心の問い1","核心の問い2"]}`;
        const raw = await callAI(prompt, { expectJson: true });
        const parsed = extractJsonObject(raw);
        if (parsed && Array.isArray(parsed.dialogue) && parsed.dialogue.length) {
          const topicLbl = stripCharCounts(parsed.topic || customTopic || `『${w.title}』×『${w2.title}』`);
          const qs = Array.isArray(parsed.coreQuestions) ? parsed.coreQuestions.map(q => stripCharCounts(q)).filter(Boolean).slice(0, 2) : [];
          latestQuestionTitle = qs[0] || topicLbl;
          latestText = `【対論：${topicLbl}】\n` + parsed.dialogue.map(d => `${d.speaker}：「${stripCharCounts(d.text)}」`).join("\n") + (qs.length ? `\n\n【交差する核心の問い】\n・${qs.join("\n・")}` : "");
          $("colResult").innerHTML = `
            <div class="disputatio-box" style="border-left-color:var(--gold)">
              <div class="numeral" style="font-size:10.5px;color:var(--gold);margin-bottom:8px">TEMA — ${esc(topicLbl)}（標高差 ${altDiff} m · ${esc(yearDiff)}）</div>
              ${parsed.dialogue.map(d => `<div style="margin-bottom:9px"><strong style="color:var(--accent)">${esc(d.speaker)}：</strong><span>${esc(stripCharCounts(d.text))}</span></div>`).join("")}
            </div>
            ${qs.length ? `<div class="colloquium-qbox"><div class="numeral" style="font-size:10.5px;color:var(--accent);margin-bottom:4px">QUAESTIONES — 両書が交差する核心の問い</div>${qs.map(x => `<div style="font-weight:500">† ${esc(x)}</div>`).join("")}</div>` : ""}`;
          $("btnColToNota").classList.remove("is-hidden");
          $("btnColPromoteQ").classList.remove("is-hidden");
        } else if (raw) {
          latestQuestionTitle = customTopic || `『${w.title}』と『${w2.title}』の交点`;
          latestText = stripCharCounts(raw);
          $("colResult").innerHTML = `<div class="disputatio-box" style="border-left-color:var(--gold)">${esc(latestText)}</div>`;
          $("btnColToNota").classList.remove("is-hidden");
          $("btnColPromoteQ").classList.remove("is-hidden");
        } else {
          renderLocalSheet("AI応答が空だったため構造比較シートを表示しました。");
        }
      } catch (e) {
        renderLocalSheet(`AI接続を見送ったため構造比較シートへ切り替えました（${e.message}）。`);
      } finally {
        $("btnRunColloquium").disabled = false;
      }
    };

    $("btnColToNota").onclick = async () => {
      if (!latestText) return;
      w.marginalia = [...(w.marginalia || []), { id:"m-"+Date.now(), loc:`対論：『${latestTarget?.title || ""}』`, date:new Date().toISOString().slice(0,10), text:latestText }];
      await saveWork(w, true);
      toast("対論の記録を覚書（傍注）へ転記しました");
    };
    $("btnColPromoteQ").onclick = async () => {
      if (!latestQuestionTitle || !latestTarget) return;
      const newQ = { id:"q-"+Date.now(), title:latestQuestionTitle, desc:`『${w.title}』（${w.author}）と『${latestTarget.title}』（${latestTarget.author}）の対論より昇格。` };
      await saveQuestion(newQ);
      w.questionIds = [...new Set([...(w.questionIds || []), newQ.id])];
      latestTarget.questionIds = [...new Set([...(latestTarget.questionIds || []), newQ.id])];
      await saveWork(w, true);
      await saveWork(latestTarget, false);
      STATE.selectedQId = newQ.id;
      toast(`新しい問い「${newQ.title}」を建て、両書を紐づけました`);
      switchRoom("quaestiones");
    };
    return;
  }

  const allNotes = (w.marginalia||[]).map(m => `[${m.loc}] ${m.text}`).join("\n");
  const lenses = [{id:"interdisciplinary",label:"異分野からの補助線"},{id:"aristotle",label:"古代の弁証問答"},{id:"counter",label:"歴史的反論・限界"}];
  $("scPanelBody").innerHTML = `
    <div class="running-head"><span>DISPUTATIO — 弁証問答と反論室</span><span>AGORA</span></div>
    ${modeBar}
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:11px" id="dispLenses">${lenses.map(l => `<button class="tab-chip ${STATE.disputatioLens===l.id?"active":""}" data-dl="${l.id}" type="button">${l.label}</button>`).join("")}</div>
    <textarea id="dispInput" rows="4" placeholder="傍注や仮説を入力（空欄なら保存済みの傍注・書誌要諦をもとに問答します）">${esc(allNotes)}</textarea>
    <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn btn-seal" id="btnAskDisp" type="button">弁証問答を開く</button><button class="btn btn-ghost is-hidden" id="btnSaveDispMarg" type="button">応答を傍注へ収める</button></div><div id="dispResult"></div>`;
  $("dispModeTabs").querySelectorAll("[data-dmode]").forEach(b => { b.onclick = () => { STATE.disputatioMode = b.dataset.dmode; renderStudyDisputatio(w); }; });
  $("dispLenses").querySelectorAll("[data-dl]").forEach(b => { b.onclick = () => { STATE.disputatioLens = b.dataset.dl; renderStudyDisputatio(w); }; });
  let latest = "";
  $("btnAskDisp").onclick = async () => {
    const thought = $("dispInput").value.trim() || w.hook3 || w.title; $("dispResult").innerHTML = `<div style="margin-top:12px;font-size:13px;color:var(--ink-soft)">論点を吟味しています……</div>`; $("btnAskDisp").disabled = true;
    const prompts = { interdisciplinary:"異なる学問分野の立場から意外な構造的共通点と新しい補助線を提示してください。", aristotle:"古代ギリシャの哲学者として相手の前提を吟味し、定義を深める3つの鋭い問いを投げかけてください。", counter:"厳密な批評家としてこの論点に対する歴史上の代表的な反論と適用限界を指摘してください。" };
    try {
      latest = hasAI() ? stripCharCounts(await callAI(`対象文献：『${w.title}』（${w.author}）\n覚え書き：\n${thought}\n\n指示：${prompts[STATE.disputatioLens]}（日本語で簡潔に）`))
        : STATE.disputatioLens==="aristotle" ? `【古代の弁証問答】\n一、本書の中心概念を専門語を用いずに一文で定義するとどう言い表せるか。\n二、この命題の反対が真であった場合、日常のどの現象が説明不能になるか。\n三、この議論が成立する時代・文化・スケールの境界線はどこにあるか。`
        : STATE.disputatioLens==="counter" ? `【歴史的反論と適用限界】\n本書が重視する原理の背後で捨象された変数や反例は存在しないか。異分野の枠組みから照らしたとき、どの前提が最も脆弱になりうるかを検証する価値がある。`
        : `【異分野からの補助線】\n『${w.title}』（${peakInfo(w.domain).disc}）の構造を、同標高（${fmtAlt(w.altitude)}）の別山脈へ写像したとき、どのような共通の法則が浮かび上がるだろうか。`;
      $("dispResult").innerHTML = `<div class="disputatio-box">${esc(latest)}</div>`; $("btnSaveDispMarg").classList.remove("is-hidden");
    } catch (e) { $("dispResult").innerHTML = `<div style="margin-top:12px;color:var(--seal)">エラー：${esc(e.message)}</div>`; }
    finally { $("btnAskDisp").disabled = false; }
  };
  $("btnSaveDispMarg").onclick = async () => { if (!latest) return; w.marginalia = [...(w.marginalia||[]), { id:"m-"+Date.now(), loc:"弁証問答", date:new Date().toISOString().slice(0,10), text:latest }]; await saveWork(w); toast("傍注へ収めました"); };
}
async function renderStudyNexus(w) {
  $("scPanelBody").innerHTML = `<div class="running-head"><span>NEXUS — 引用の脈絡と接続文献 (HYBRID)</span><span>CONNECTED WORKS</span></div><div id="nexusStatus" style="font-size:13px;color:var(--ink-soft)">『${esc(w.title)}』の引用・関連論文および上位・異分野の接続文献を照会しております……</div><div id="nexusList" style="margin-top:12px"></div>`;
  const candidates = [], seen = new Set([normKey(w.title, w.author)]);
  let statusNotes = [];

  try {
    // 1. Try OpenAlex citation/related network first
    let target = null;
    if (w.openalexId) { const r = await fetch(`https://api.openalex.org/works/${encodeURIComponent(w.openalexId)}`); if (r.ok) target = await r.json(); }
    else if (w.doi) { const r = await fetch(`https://api.openalex.org/works/https://doi.org/${encodeURIComponent(w.doi)}`); if (r.ok) target = await r.json(); }
    else if (w.media === "論文・一次資料") { const r = await fetch(`https://api.openalex.org/works?search=${encodeURIComponent(await translateToCanonicalEnglish(w.title))}&per-page=1`); if (r.ok) target = (await r.json()).results?.[0] || null; }

    if (target) {
      const relIds = [...(target.related_works || []).slice(0, 5), ...(target.referenced_works || []).slice(0, 4)].map(u => String(u).split("/").pop()).filter((v, i, a) => v && a.indexOf(v) === i).slice(0, 6);
      if (relIds.length) {
        const r2 = await fetch(`https://api.openalex.org/works?filter=openalex_id:${relIds.join("|")}&per-page=6`);
        if (r2.ok) {
          for (const it of ((await r2.json()).results || [])) {
            const author = (it.authorships || []).slice(0, 3).map(a => a.author?.display_name).filter(Boolean).join(", ") || "Researcher";
            const k = normKey(it.display_name, author); if (seen.has(k)) continue; seen.add(k);
            const cites = Number(it.cited_by_count || 0), oa = it.best_oa_location?.pdf_url || it.open_access?.oa_url || "";
            const abs = reconstructAbstract(it.abstract_inverted_index);
            candidates.push({
              badge: "引用・関連論文", title: it.display_name, author, year: String(it.publication_year || ""),
              altitude: cites > 500 ? 2150 : cites > 100 ? 2000 : 1900, media: "論文・一次資料",
              imprint: `OpenAlex · 被引用 ${cites.toLocaleString("en-US")}`, domain: w.domain,
              rawAbs: abs, hook3: abs ? `${abs.slice(0, 190)}……` : `『${w.title}』の引用ネットワークより抽出。`,
              url: it.doi || it.id || "", doi: it.doi ? it.doi.replace(/^https?:\/\/doi\.org\//i, "") : "",
              openalexId: it.id ? it.id.split("/").pop() : "", oaUrl: oa
            });
          }
        }
      }
      statusNotes.push(`OpenAlex 基準論文「${target.display_name}」より ${candidates.length} 件`);
    }

    // 2. Hybrid expansion for books / manga / YouTube or sparse citation networks
    if (candidates.length < 4) {
      const excl = buildExclusionSets([w]);
      let enQueries = [];
      if (hasAI()) {
        try {
          const prompt = `あなたは学際的図書館「ATHENAEUM」の司書です。
基準文献：「${w.title}」（著者：${w.author} / 媒体：${w.media} / 標高：${w.altitude}m / 分野：${peakInfo(w.domain).disc}）
要諦：${stripCharCounts(w.hook3 || "").slice(0, 180)}

この文献を読み終えた読者へ、①次に登るべき上位の専門書・古典（2〜3件）と、②同標高の異分野接続文献（1〜2件）、③関連するOpenAlex英語論文検索クエリ（2本）を、既収蔵と重複しない実在作品のみで純粋なJSONとして返してください。架空URLは書かないこと。
${AI_QUALITY_GUARD}
【除外リスト】${excl.titles.slice(0, 80).join(" / ")}
{"enQueries":["english query 1","english query 2"],"works":[{"badge":"上位の接続文献 または 異分野の架け橋","title":"実在書名","author":"著者","year":"刊行年","media":"文庫・一般書|専門書・教科書|大学講義・PDF","imprint":"出版社","altitude":900,"domain":"math|lang|phil|life|hist|art","hook3":"格調ある日本語3行要約（文字数表記禁止）","prereqs":["前提知識1"]}]}`;
          const parsed = extractJsonObject(await callAI(prompt, { expectJson: true, useSearch: true }));
          if (parsed) {
            if (Array.isArray(parsed.enQueries)) enQueries = parsed.enQueries.filter(Boolean).slice(0, 2);
            for (const cw of (parsed.works || [])) {
              if (!cw?.title || JUNK_RE.test(`${cw.title} ${cw.author || ""} ${cw.imprint || ""} ${cw.hook3 || ""}`)) continue;
              const k = normKey(cw.title, cw.author); if (seen.has(k)) continue; seen.add(k);
              candidates.push({
                badge: cw.badge || "上位の接続文献", title: String(cw.title).trim(), author: String(cw.author || "不詳").trim(),
                year: String(cw.year || "").trim(), altitude: Math.max(200, Math.min(2400, Math.round((Number(cw.altitude) || (w.altitude + 350)) / 50) * 50)),
                media: MEDIA_TYPES.includes(cw.media) ? cw.media : "専門書・教科書",
                imprint: String(cw.imprint || "接続推薦").trim(),
                domain: PARNASSUS_PEAKS.some(p => p.id === cw.domain) ? cw.domain : w.domain,
                hook3: stripCharCounts(cw.hook3 || `『${w.title}』から接続する推薦文献。`),
                prereqs: Array.isArray(cw.prereqs) ? cw.prereqs.slice(0, 3) : [], url: ""
              });
            }
            statusNotes.push("AI により上位専門書・異分野接続文献を提案");
          }
        } catch (e) {
          statusNotes.push(`AI提案を見送り公開APIへフォールバック（${e.message}）`);
        }
      } else {
        statusNotes.push("APIキー未設定のため Wikipedia英訳＋OpenAlex＋Google Books で上位文献を探索");
      }

      if (!enQueries.length) {
        const exp = await expandEnglishAcademicQueries(`${w.title} ${peakInfo(w.domain).disc}`);
        enQueries = exp.queries.slice(0, 2);
      }
      const [oaExtra, gbExtra] = await Promise.all([
        fetchOpenAlexMultiQuery(enQueries, { page: 1, limit: 5, sort: "citations", excludeKeys: seen, maxCount: 3 }),
        candidates.length < 3 ? searchGoogleBooksPaged(`${normalizeAcademicQuery(w.title).jaTokens.join(" ") || w.title} 概論 専門`, { lang: "ja", startIndex: 0, limit: 5 }) : []
      ]);
      for (const p of oaExtra) {
        const k = normKey(p.title, p.author); if (seen.has(k)) continue; seen.add(k);
        candidates.push({ ...p, badge: "関連原論文 (OA)" });
      }
      const nxNorm = normalizeAcademicQuery(`${w.title} ${peakInfo(w.domain).disc}`);
      for (const b of gbExtra) {
        if (candidates.length >= 8 || !isCandidateCleanAndRelevant(b, nxNorm, enQueries)) continue;
        const k = normKey(b.title, b.author); if (seen.has(k)) continue; seen.add(k);
        candidates.push({ ...b, badge: "上位・関連書籍", altitude: Math.min(1700, Math.max(w.altitude + 250, 750)), media: "専門書・教科書" });
      }
    }

    $("nexusStatus").innerHTML = `❖ ${esc(statusNotes.join(" / "))}（計 ${candidates.length} 件）`;
    if (!candidates.length) {
      $("nexusList").innerHTML = `<div style="font-size:12.5px;color:var(--ink-faint)">接続文献を取得できませんでした。通信状況をご確認のうえ再試行してください。</div>`;
      return;
    }
    $("nexusList").innerHTML = candidates.map((it, idx) => {
      const ex = findExistingWork(it.title, it.author, it.doi);
      return `<div class="ledger-row" style="cursor:default">
        <div class="numeral" style="font-size:12px;color:var(--gold)">${fmtAlt(it.altitude)}<br><span style="font-size:9.5px;color:var(--accent)">${esc(it.badge || "")}</span></div>
        <div style="min-width:0">
          <div style="font-weight:600;font-size:14.5px">${esc(it.title)} ${it.oaUrl ? `<span class="oa-badge">OA</span>` : ""}</div>
          <div style="font-size:12px;color:var(--ink-soft)">${esc(it.author)} · ${esc(it.imprint || it.media)} ${it.year ? `(${esc(it.year)})` : ""}</div>
          <div style="font-size:12.5px;color:var(--ink);margin:3px 0 5px">${esc(stripCharCounts(it.hook3 || "").slice(0, 150))}</div>
          ${renderExternalLinksHtml(it)}
        </div>
        ${ex ? `<button class="btn btn-sm btn-ghost" data-open-nx="${esc(ex.id)}" type="button">収蔵済（写本室へ）</button>`
             : `<button class="btn btn-sm btn-accent" data-add-nx="${idx}" type="button">書庫へ収蔵</button>`}
      </div>`;
    }).join("");

    $("nexusList").querySelectorAll("[data-open-nx]").forEach(btn => {
      btn.onclick = () => openInScriptorium(btn.dataset.openNx, "signum");
    });
    $("nexusList").querySelectorAll("[data-add-nx]").forEach(btn => {
      btn.onclick = async () => {
        const it = candidates[Number(btn.dataset.addNx)];
        btn.disabled = true; btn.textContent = "収蔵中……";
        const ed = (await enrichWorkSummaryWithAI(it, it.rawAbs)) || applyOfflineEditorialToCandidate(it);
        const hook3 = stripCharCounts(ed?.hook3 || it.hook3 || `『${w.title}』の接続文献より収蔵。`);
        const prereqs = (ed?.prereqs?.length ? ed.prereqs : (Array.isArray(it.prereqs) ? it.prereqs : []));
        const alt = it.media === "論文・一次資料" ? Math.max(1800, ed?.altitude || it.altitude || 1900) : (it.altitude || 1200);
        const dom = (ed?.usedAI && ed.domain) ? ed.domain : (it.domain || w.domain);
        const nw = { id:"w-"+Date.now()+"-"+Math.random().toString(36).slice(2,5), title:it.title, jaSubtitle:ed?.jaSubtitle||"", author:it.author||"不詳", year:it.year||"", altitude:alt, media:it.media||"専門書・教科書", imprint:it.imprint||"NEXUS収蔵", domain:dom, hook3, quote:ed?.quote||it.quote||"", quoteType:ed?.quoteType||"thesis", rawAbs:it.rawAbs||"", url:it.url||"", doi:it.doi||"", openalexId:it.openalexId||"", oaUrl:it.oaUrl||"", status:"未踏", pinned:false, questionIds:[...(w.questionIds||[])], prereqs, checkedPrereqs:[], marginalia:[], aporias:[], progress:{chapter:"",cur:0,total:100,unit:"頁",pct:0,pauseNote:""} };
        await saveWork(nw);
        btn.textContent = "収蔵済（写本室へ）"; btn.disabled = false; btn.classList.replace("btn-accent", "btn-ghost");
        btn.onclick = () => openInScriptorium(nw.id, "signum");
        toast(`書庫へ収蔵しました：${nw.title}`, 4800, { label: "地図で見る", onClick: () => jumpToWorkOnMap(nw) });
      };
    });
  } catch (e) {
    $("nexusStatus").textContent = `接続文献の照会に失敗しました（${e.message || "通信エラー"}）。`;
  }
}
function renderStudyAporia(w) {
  const aporias = w.aporias || [];
  $("scPanelBody").innerHTML = `
    <div class="running-head"><span>APORIA — この書物から生まれた未解決の問い</span><span class="numeral">${aporias.length} 件</span></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
      <input type="text" id="apText" placeholder="新たに生まれた問いを記す..." style="flex:1;min-width:180px">
      <select id="apBridge" style="width:auto"><option value="">接続先分野（任意）</option>${PARNASSUS_PEAKS.map(p => `<option value="${esc(p.disc)}">${esc(p.disc)}</option>`).join("")}</select>
      <button class="btn btn-accent btn-sm" id="btnAddAporia" type="button">問いを刻む</button>
    </div>
    <div id="aporiaList">${aporias.length ? [...aporias].reverse().map((a,r) => `<div class="frag-card" style="border-left-color:var(--accent)"><div class="frag-head"><span>${dividerGlyph()} ${a.bridge?`接続先：${esc(a.bridge)} · `:""}${esc(a.date||"")}</span><div style="display:flex;gap:6px"><button class="btn btn-sm btn-accent" style="padding:2px 9px;min-height:26px;font-size:11px" data-promote-a="${aporias.length-1-r}" type="button">† 柱廊へ昇格し自律探索</button><button class="btn btn-sm btn-ghost" style="padding:2px 7px;min-height:26px;font-size:11px" data-del-a="${aporias.length-1-r}" type="button">削除</button></div></div><div style="font-size:15px;font-weight:500">${esc(a.text)}</div></div>`).join("") : `<div style="padding:20px;text-align:center;color:var(--ink-faint);border:1px dashed var(--rule)">この書物から生まれた問いはまだ記されていません。</div>`}</div>`;
  $("btnAddAporia").onclick = async () => { const text = $("apText").value.trim(); if (!text) return; w.aporias = [...(w.aporias||[]), { id:"a-"+Date.now(), text, bridge:$("apBridge").value, date:new Date().toISOString().slice(0,10) }]; await saveWork(w); toast("新たな問いを刻みました"); renderStudyAporia(w); };
  $("aporiaList").querySelectorAll("[data-del-a]").forEach(b => { b.onclick = async () => { w.aporias.splice(Number(b.dataset.delA),1); await saveWork(w); renderStudyAporia(w); }; });
  $("aporiaList").querySelectorAll("[data-promote-a]").forEach(b => { b.onclick = async () => { const ap = w.aporias[Number(b.dataset.promoteA)]; if (!ap) return; const newQ = { id:"q-"+Date.now(), title:ap.text, desc:`『${w.title}』（${w.author}）の読書から生まれた問い。` }; await saveQuestion(newQ); w.questionIds = [...new Set([...(w.questionIds||[]), newQ.id])]; await saveWork(w); STATE.selectedQId = newQ.id; switchRoom("quaestiones"); discoverWorksForQuestion(newQ); }; });
}

