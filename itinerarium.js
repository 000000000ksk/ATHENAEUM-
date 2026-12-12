/**
 * @file js/ui/itinerarium.js
 * @role Room IV (ITINERARIUM) 導きの回廊（4段階登攀ルート編成・相談反映再編成・一括収蔵）
 * @depends state-utils.js, ornaments.js, search.js, ai-router.js, discovery.js, porticus-folio.js
 * @provides buildStudyRoutePlan, renderItinerarium
 * @do-not-break #itinerariumRoot, STATE.itinerarium
 */
"use strict";

/* === 12. ROOM IV: ITINERARIUM === */
async function buildStudyRoutePlan(extraRequest = "") {
  const it = STATE.itinerarium;
  const isRebuild = Boolean(extraRequest && it.plan);
  it.round = isRebuild ? (Number(it.round) || 1) + 1 : 1;
  it.loading = true;
  it.statusMsg = isRebuild
    ? `❖ 第${it.round}回 再編成 — 前回ルートを除外し「${extraRequest}」を反映しています……`
    : `❖ 「${it.topic}」の4段階登攀ルート（麓〜主峰）を編成しています……`;
  renderItinerarium();

  try {
    const prevWorks = isRebuild ? (it.plan?.stages || []).flatMap(s => s.works || []) : [];
    const excl = buildExclusionSets(prevWorks);
    const norm = normalizeAcademicQuery(`${it.topic} ${extraRequest || ""}`);
    const stages = [
      { name:"第一段 麓", altLabel:"150–450 m", note:"YouTube講義・名作漫画・入門書で直感を養う", works:[] },
      { name:"第二段 中腹", altLabel:"500–950 m", note:"新書・文庫・古典で思想的骨格を固める", works:[] },
      { name:"第三段 高地", altLabel:"1,000–1,750 m", note:"大学講義・専門書・原典で体系化する", works:[] },
      { name:"第四段 主峰", altLabel:"1,800–2,450 m", note:"OpenAlex 実在原論文・最先端の議論へ挑む", works:[] }
    ];
    const localSeen = new Set(prevWorks.map(w => normKey(w.title, w.author)));
    let summary = "", enQueries = [], usedGemini = false;

    const pushToStage = (idx, c) => {
      if (!c?.title) return false;
      if (JUNK_RE.test(`${c.title} ${c.author || ""} ${c.imprint || ""} ${c.hook3 || ""}`)) return false;
      const k = normKey(c.title, c.author);
      if (localSeen.has(k)) return false;
      localSeen.add(k);
      const ranges = [[150,450],[500,950],[1000,1750],[1850,2400]];
      const [lo, hi] = ranges[idx];
      const alt = Math.min(hi, Math.max(lo, Math.round((Number(c.altitude) || ((lo+hi)/2)) / 50) * 50));
      stages[idx].works.push({
        title: String(c.title).trim(), author: String(c.author || "不詳").trim(), year: String(c.year || "").trim(),
        altitude: alt, media: MEDIA_TYPES.includes(c.media) ? c.media : (idx===0?"学問漫画":idx===1?"文庫・一般書":idx===2?"専門書・教科書":"論文・一次資料"),
        imprint: String(c.imprint || "推薦ルート").trim(),
        domain: PARNASSUS_PEAKS.some(p => p.id === c.domain) ? c.domain : norm.primaryDomain,
        hook3: stripCharCounts(c.hook3 || `「${it.topic}」の登攀ルート文献。`),
        prereqs: Array.isArray(c.prereqs) ? c.prereqs.slice(0, 3) : [],
        url: c.url || "", oaUrl: c.oaUrl || "", doi: c.doi || "", openalexId: c.openalexId || "", youtubeId: c.youtubeId || ""
      });
      return true;
    };

    // 1. Multi-AI Hybrid Route Planning (Stages 1-3 + Summary + English Queries)
    if (hasAI()) {
      it.statusMsg = `❖ ① AI で登攀方針と第1〜3段（漫画・YouTube・書籍・専門書）を選定中……`;
      renderItinerarium();
      try {
        const prompt = `あなたは学際的図書館「ATHENAEUM」の指導司書です。
主題：「${it.topic}」
現在到達度：「${it.level}」 / 望む媒体構成：「${it.mediaPref}」 / 学びの姿勢：「${it.stance}」
${extraRequest ? `【最優先・追加相談】「${extraRequest}」（この要望を最優先で反映し、前回とは異なるラインナップに刷新すること）` : ""}
探索ラウンド：第${it.round}回

以下の除外リスト（前回ルートおよび既収蔵）と重複しない実在作品のみを選定し、純粋なJSONのみで出力してください。架空URLは書かないこと。文字数表記・絵文字禁止。
【除外リスト】${excl.titles.slice(0, 100).join(" / ")}

{
  "summary": "4段階（麓→中腹→高地→主峰）の学び方と前提知識の乗り越え方（格調ある日本語）",
  "enQueries": ["OpenAlex用英語学術クエリ1", "英語学術クエリ2", "英語学術クエリ3"],
  "works": [
    {"stage":1,"title":"実在書名・漫画名・YouTube講義名","author":"著者・運営者","year":"刊行年","media":"学問漫画|学問系YouTube|高校良書","imprint":"出版社・媒体","altitude":200,"domain":"math|lang|phil|life|hist|art","jaSubtitle":"外国語原題の場合の日本語副題","hook3":"日本語3行要約","quote":"核心を射抜く一言（実在名言または核心命題）","quoteType":"excerpt|thesis","prereqs":["前提知識1","前提知識2"]}
  ]
}
【件数条件】
- stage 1（麓 150-450m）を2件（名作漫画・学問系YouTube・図解入門書から文脈接続して選定）
- stage 2（中腹 500-950m）を2件（新書・文庫・科学啓蒙書・古典）
- stage 3（高地 1000-1750m）を2件（大学教科書・専門書・古典的原典）
${AI_QUALITY_GUARD}`;
        const parsed = extractJsonObject(await callAI(prompt, { expectJson: true, useSearch: true }));
        if (parsed) {
          usedGemini = true;
          if (parsed.summary) summary = stripCharCounts(parsed.summary);
          if (Array.isArray(parsed.enQueries)) enQueries = parsed.enQueries.filter(Boolean).slice(0, 3);
          for (const w of (parsed.works || [])) {
            const sIdx = Math.max(0, Math.min(2, (Number(w.stage) || 1) - 1));
            if (stages[sIdx].works.length < 2) pushToStage(sIdx, { ...w, url: "" });
          }
        }
      } catch (e) {
        it.statusMsg = `※ Gemini 接続を見送りました（${e.message}）。公開APIフォールバックで4段階ルートを編成します……`;
        renderItinerarium();
      }
    } else {
      it.statusMsg = `※ Gemini APIキー未設定のため、Google Books＋Wikipedia＋OpenAlex で第${it.round}回ルートを編成中……`;
      renderItinerarium();
    }

    // 2. Fallback / Supplement for Stages 1-3 via Google Books with round-based startIndex
    if (stages[0].works.length < 2 || stages[1].works.length < 2 || stages[2].works.length < 2) {
      const jaBase = [norm.jaTokens.slice(0, 2).join(" ") || norm.cleaned, extraRequest ? normalizeAcademicQuery(extraRequest).jaTokens.slice(0, 1).join(" ") : ""].filter(Boolean).join(" ");
      const offset = (it.round - 1) * 8;
      const [b1, b2, b3] = await Promise.all([
        stages[0].works.length < 2 ? searchGoogleBooksPaged(`${jaBase} 漫画 入門`, { lang: "ja", startIndex: offset, limit: 8 }) : [],
        stages[1].works.length < 2 ? searchGoogleBooksPaged(`${jaBase} 新書 文庫`, { lang: "ja", startIndex: offset, limit: 8 }) : [],
        stages[2].works.length < 2 ? searchGoogleBooksPaged(`${jaBase} 教科書 概論`, { lang: "ja", startIndex: offset, limit: 8 }) : []
      ]);
      for (const c of b1) { if (stages[0].works.length >= 2) break; if (isCandidateCleanAndRelevant(c, norm, enQueries)) pushToStage(0, { ...c, altitude: 200 + stages[0].works.length * 100, media: /漫画|コミック/.test(c.title) ? "学問漫画" : "高校良書" }); }
      if (stages[0].works.length < 2) {
        for (const f of searchFoothillsDirectory(`${it.topic} ${extraRequest || ""}`, norm)) { if (stages[0].works.length >= 2) break; pushToStage(0, f); }
      }
      for (const c of b2) { if (stages[1].works.length >= 2) break; if (isCandidateCleanAndRelevant(c, norm, enQueries)) pushToStage(1, { ...c, altitude: 550 + stages[1].works.length * 150, media: "文庫・一般書" }); }
      for (const c of b3) { if (stages[2].works.length >= 2) break; if (isCandidateCleanAndRelevant(c, norm, enQueries)) pushToStage(2, { ...c, altitude: 1150 + stages[2].works.length * 200, media: "専門書・教科書" }); }
    }

    // 3. Stage 4 (Summit): Real Papers from OpenAlex with page offset + optional AI summary
    it.statusMsg = `❖ ② OpenAlex から第4段（主峰）の実在公開論文を取得中（page ${it.round}）……`;
    renderItinerarium();
    if (!enQueries.length) {
      const exp = await expandEnglishAcademicQueries(it.topic, extraRequest);
      enQueries = exp.queries;
    }
    const oaPapers = await fetchOpenAlexMultiQuery(enQueries, { page: it.round, limit: 8, sort: "citations", excludeKeys: localSeen, excludeDois: excl.dois, maxCount: 2 });
    for (const p of oaPapers) {
      let item = { ...p };
      const enr = await enrichWorkSummaryWithAI(p, p.rawAbs);
      if (enr) { item.jaSubtitle = enr.jaSubtitle || ""; item.hook3 = enr.hook3; item.quote = enr.quote || ""; item.quoteType = enr.quoteType || "thesis"; item.prereqs = enr.prereqs.length ? enr.prereqs : item.prereqs; item.altitude = Math.max(1850, enr.altitude); item.domain = enr.domain; }
      pushToStage(3, item);
    }

    if (!summary) {
      summary = `【登攀方針（第${it.round}回編成）】「${it.topic}」${extraRequest ? `（反映要望：${extraRequest}）` : ""}を、${it.level}から「${it.stance}」姿勢で登る4段階ルートを編成しました（英語学術クエリ：${enQueries.join(" / ")}）。麓の漫画・講義動画から中腹の文庫、高地の専門書、そして主峰のOpenAlex実在原論文へと段階的に登攀します。`;
    }

    it.plan = { summary, stages, followUps: it.plan?.followUps || [], round: it.round, extraRequest };
    it.statusMsg = "";
    const total = stages.reduce((a, s) => a + s.works.length, 0);
    toast(isRebuild ? `相談を反映してルートを再編成しました（計 ${total} 文献）` : `4段階登攀ルートを編成しました（計 ${total} 文献）`);
  } catch (e) {
    it.statusMsg = `※ ルート編成に失敗しました（${e.message || "通信エラー"}）。通信環境をご確認ください。`;
    toast("ルート編成中にエラーが発生しました");
  } finally {
    it.loading = false;
    renderItinerarium();
  }
}

function renderItinerarium() {
  const it = STATE.itinerarium;
  let html = `<div class="codex-folio" style="margin-bottom:18px">${cornerRosettesHtml()}
    <div class="running-head"><span>CONSILIUM — 登攀計画の相談</span><span>4 STAGES</span></div>
    <div style="display:flex;flex-direction:column;gap:11px">
      <div><div style="font-size:12px;color:var(--gold);margin-bottom:4px">学びたい主題・問い</div><input type="text" id="itTopic" value="${esc(it.topic)}" placeholder="例：統計数学 / 古代ペルシアとギリシャ哲学の交点"></div>
      <div class="split-2">
        <div><div style="font-size:12px;color:var(--gold);margin-bottom:4px">現在の到達度</div><select id="itLevel">${["入門・高校水準","学部教養","専門基礎","研究・先端"].map(v => `<option value="${v}" ${it.level===v?"selected":""}>${v}</option>`).join("")}</select></div>
        <div><div style="font-size:12px;color:var(--gold);margin-bottom:4px">望む媒体構成</div><select id="itMedia">${["漫画・講義動画から緩やかに","文庫・古典中心","大学講義・専門書で体系的に","原論文まで一気に"].map(v => `<option value="${v}" ${it.mediaPref===v?"selected":""}>${v}</option>`).join("")}</select></div>
      </div>
      <div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap">
        <div style="flex:1;min-width:180px"><div style="font-size:12px;color:var(--gold);margin-bottom:4px">学びの姿勢</div><select id="itStance">${["学際的に広く繋げる","一分野を深く掘る","歴史的文脈から辿る"].map(v => `<option value="${v}" ${it.stance===v?"selected":""}>${v}</option>`).join("")}</select></div>
        <button class="btn btn-accent" id="btnBuildRoute" ${it.loading?"disabled":""} type="button">${it.loading?"登攀ルートを編成中……":"✦ 4段階の学習ルートを編成する"}</button>
      </div>
      ${it.statusMsg ? `<div class="discovery-banner" style="margin-top:4px">${esc(it.statusMsg)}</div>` : ""}
    </div></div>`;
  if (it.plan) {
    html += `<div class="codex-folio">${cornerRosettesHtml()}
      <div class="running-head"><span>ITINERARIUM — 提案された4段階登攀ルート${it.plan.round > 1 ? `（第${it.plan.round}回再編成）` : ""}</span><span>${esc(it.topic)}</span></div>
      <div class="disputatio-box" style="margin-top:0;margin-bottom:18px;border-left-color:var(--accent)">${esc(stripCharCounts(it.plan.summary))}</div>
      ${it.plan.stages.map(st => `<div style="margin-bottom:16px"><div class="numeral" style="font-size:12.5px;color:var(--gold);border-bottom:1px solid var(--rule);padding-bottom:3px;margin-bottom:9px">△ ${esc(st.name)}（${esc(st.altLabel)}） — ${esc(st.note)}</div>
        ${st.works.length ? st.works.map(w => `<div class="roadmap-row" style="cursor:default"><span class="numeral" style="font-size:12px;color:var(--accent);min-width:56px">${fmtAlt(w.altitude)}</span><div style="flex:1;min-width:0"><div style="font-weight:600;font-size:14.5px">${esc(w.title)} ${w.oaUrl ? `<span class="oa-badge">OA</span>` : ""}</div><div style="font-size:12px;color:var(--ink-soft)">${esc(w.author)} · ${esc(w.media)} / ${esc(w.imprint||"推薦")} ${w.year?`(${esc(w.year)})`:""}</div><div style="font-size:12.5px;color:var(--ink);margin:4px 0 6px">${esc(stripCharCounts(w.hook3).slice(0,170))}</div>${w.prereqs?.length ? `<div style="font-size:11px;color:var(--ink-faint);margin-bottom:5px">前提：${esc(w.prereqs.join(" / "))}</div>` : ""}${renderExternalLinksHtml(w)}</div></div>`).join("") : `<div style="font-size:12.5px;color:var(--ink-faint)">この段の該当候補が取得できませんでした。</div>`}</div>`).join("")}
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px;padding-top:14px;border-top:1px solid var(--rule)"><button class="btn btn-accent" id="btnAdoptRoute" type="button">✦ この学習ルートを『問い』と『蔵書』へ一括収蔵</button></div>
      <div class="arch-divider">${dividerGlyph()}</div>
      <div style="font-size:12px;color:var(--gold);margin-bottom:6px">§ 続けて相談する（要望を反映してルートを再編成）</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><input type="text" id="itFollowQ" placeholder="例：もっと数学が優しいのからがいい / 歴史背景も足して" style="flex:1;min-width:180px"><button class="btn btn-sm" id="btnFollowRoute" ${it.loading?"disabled":""} type="button">相談を送る</button><button class="btn btn-sm btn-accent" id="btnRebuildWithFollow" ${it.loading?"disabled":""} type="button">この相談を反映してルートを再編成</button></div>
      <div id="itFollowOut">${(it.plan.followUps||[]).map(f => `<div class="frag-card" style="margin-top:10px"><div class="frag-head"><span>相談：${esc(f.q)}</span></div><div style="font-size:13.5px;white-space:pre-wrap">${esc(stripCharCounts(f.a))}</div></div>`).join("")}</div></div>`;
  }
  $("itinerariumRoot").innerHTML = html;
  $("btnBuildRoute").onclick = () => { const topic = $("itTopic").value.trim(); if (!topic) return toast("学びたい主題・問いを入力してください"); it.topic=topic; it.level=$("itLevel").value; it.mediaPref=$("itMedia").value; it.stance=$("itStance").value; buildStudyRoutePlan(""); };
  if ($("btnAdoptRoute")) $("btnAdoptRoute").onclick = async () => {
    const newQ = { id:"q-"+Date.now(), title:it.topic, desc:`導きの回廊より編成（${it.level} / ${it.stance}）` }; await saveQuestion(newQ);
    let added = 0, firstSaved = null;
    for (const st of it.plan.stages) for (const c of st.works) {
      const ex = findExistingWork(c.title, c.author, c.doi);
      if (ex) {
        ex.questionIds = [...new Set([...(ex.questionIds||[]), newQ.id])];
        await saveWork(ex);
        if (!firstSaved) firstSaved = ex;
      } else {
        const edC = applyOfflineEditorialToCandidate(c);
        const nw = { id:"w-"+Date.now()+"-"+Math.random().toString(36).slice(2,6), title:c.title, jaSubtitle:c.jaSubtitle||edC.jaSubtitle||"", author:c.author||"不詳", year:c.year||"", altitude:c.altitude||550, media:c.media||"文庫・一般書", imprint:c.imprint||"導きの回廊", domain:c.domain||"phil", hook3:stripCharCounts(edC.hook3||c.hook3||`${c.title} の蔵書記録。`), quote:stripCharCounts(c.quote||edC.quote||""), quoteType:c.quote?(c.quoteType||"excerpt"):(edC.quoteType||"thesis"), rawAbs:c.rawAbs||"", url:c.url||"", oaUrl:c.oaUrl||"", doi:c.doi||"", openalexId:c.openalexId||"", youtubeId:c.youtubeId||"", status:"未踏", pinned:false, questionIds:[newQ.id], prereqs:Array.isArray(edC.prereqs)?edC.prereqs:[], checkedPrereqs:[], marginalia:[], aporias:[], progress:{chapter:"",cur:0,total:100,unit:"頁",pct:0,pauseNote:""} };
        await saveWork(nw); added++;
        if (!firstSaved) firstSaved = nw;
      }
    }
    STATE.selectedQId = newQ.id;
    toast(`問いと新規文献 +${added} 件を一括収蔵しました`, 5800, firstSaved ? { label:"地図で見る", onClick:() => jumpToWorkOnMap(firstSaved) } : null);
    switchRoom("quaestiones");
  };
  if ($("btnFollowRoute")) $("btnFollowRoute").onclick = async () => {
    const fq = $("itFollowQ").value.trim(); if (!fq) return; $("btnFollowRoute").disabled = true;
    let ans = `「${fq}」のご要望を踏まえると、まず第一段（150–450 m）のYouTube講義や図解入門書で直感を固め、数式の厳密な導出は後回しにして全体像を掴んでから中腹の文庫へ進む構成が無理なく続けられます。`;
    if (hasAI()) { try { const r = await callAI(`主題「${it.topic}」の学習ルート相談の続きです。学習者の追加要望：「${fq}」。具体的な代替アプローチや補助文献の方向性を日本語で簡潔に助言してください。`); if (r) ans = stripCharCounts(r); } catch {} }
    it.plan.followUps.push({ q:fq, a:ans }); renderItinerarium();
  };
  if ($("btnRebuildWithFollow")) $("btnRebuildWithFollow").onclick = () => { const fq = $("itFollowQ").value.trim() || (it.plan.followUps.at(-1)?.q || "前回とは別の視点で"); buildStudyRoutePlan(fq); };
}

