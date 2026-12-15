/**
 * @file js/services/discovery.js
 * @role JSON抽出・ページングAPI取得・問いから4層自律探索して収蔵するエンジン
 * @depends state-utils.js, search.js, ai-router.js, quaestiones.js/porticus-folio.js（実行時参照）
 * @provides extractJsonObject, searchOpenAlexPaged, searchGoogleBooksPaged, discoverWorksForQuestion
 * @do-not-break STATE.discoveringQId, STATE.discoveryLog
 */
"use strict";

/* === 7. AUTONOMOUS 4-TIER DISCOVERY ENGINE === */
function extractJsonObject(raw) {
  const s = String(raw || "").trim();
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1].trim() : s;
  const i0 = body.indexOf("{"), i1 = body.lastIndexOf("}");
  if (i0 < 0 || i1 <= i0) return null;
  try { return JSON.parse(body.slice(i0, i1 + 1)); } catch { return null; }
}

async function fetchDiscoveryWithTimeout(url, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function searchOpenAlexPaged(query, { page = 1, limit = 8 } = {}) {
  try {
    const r = await fetchDiscoveryWithTimeout(`https://api.openalex.org/works?search=${encodeURIComponent(query)}&sort=cited_by_count:desc&per-page=${limit}&page=${page}`, 10000);
    if (!r.ok) return [];
    return ((await r.json()).results || []).filter(i => i.display_name).map(i => {
      const cites = Number(i.cited_by_count || 0), venue = i.primary_location?.source?.display_name || "OpenAlex";
      const oaUrl = i.best_oa_location?.pdf_url || i.best_oa_location?.landing_page_url || i.open_access?.oa_url || "";
      const abs = reconstructAbstract(i.abstract_inverted_index);
      const doi = i.doi ? i.doi.replace(/^https?:\/\/doi\.org\//i, "") : "";
      return {
        title: i.display_name,
        author: (i.authorships || []).slice(0, 3).map(a => a.author?.display_name).filter(Boolean).join(", ") || "Researcher",
        year: String(i.publication_year || ""),
        media: "論文・一次資料",
        imprint: `${venue} · 被引用 ${cites.toLocaleString("en-US")}`,
        domain: inferDomainFromText(`${i.display_name} ${abs}`),
        rawAbs: abs,
        hook3: abs ? `${abs.slice(0, 210)}……` : `公開学術論文（${i.publication_year || ""}年 / ${venue}）。`,
        url: i.doi || i.id || "", doi, openalexId: i.id ? i.id.split("/").pop() : "", oaUrl, citations: cites
      };
    });
  } catch { return []; }
}

async function searchGoogleBooksPaged(query, { lang = "ja", startIndex = 0, limit = 8 } = {}) {
  try {
    const r = await fetchDiscoveryWithTimeout(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&langRestrict=${lang}&startIndex=${startIndex}&maxResults=${limit}`, 10000);
    if (!r.ok) return [];
    return ((await r.json()).items || []).filter(i => i.volumeInfo?.title).map(i => {
      const vi = i.volumeInfo, desc = String(vi.description || "").replace(/\s+/g, " ").trim();
      const imp = vi.publisher || (lang === "ja" ? "一般書・文庫" : "Academic Book");
      return {
        title: vi.title,
        author: (vi.authors || []).join("・") || "著者不詳",
        year: (vi.publishedDate || "").slice(0, 4),
        imprint: imp,
        domain: inferDomainFromText(`${vi.title} ${desc} ${(vi.categories || []).join(" ")}`),
        hook3: desc ? `${desc.slice(0, 175)}……` : `${imp} より刊行された文献。`,
        url: vi.infoLink || ""
      };
    });
  } catch { return []; }
}

async function discoverWorksForQuestion(qObj) {
  if (STATE.discoveringQId) return;
  STATE.discoveringQId = qObj.id;
  const pushLog = msg => {
    STATE.discoveryLog.push(msg);
    if (STATE.room === "quaestiones") renderQuaestiones();
  };
  const tierCounts = { t1: 0, t2: 0, t3: 0, t4: 0 };
  const newlySaved = [];
  const bgEnrichQueue = [];
  try {
  qObj.discoveryRound = (Number(qObj.discoveryRound) || 0) + 1;
  await Promise.race([saveQuestion(qObj), new Promise(r => setTimeout(r, 2500))]);
  const round = qObj.discoveryRound;

  STATE.discoveryLog = [`❖ 第${round}回 自律探索を開始 — ①「${qObj.title}」を多角分解しています……`];
  if (STATE.room === "quaestiones") renderQuaestiones();

  const existingKeys = new Set(STATE.works.map(w => normKey(w.title, w.author)));
  const existingDois = new Set(STATE.works.map(w => (w.doi || "").toLowerCase()).filter(Boolean));
  const norm = normalizeAcademicQuery(`${qObj.title} ${qObj.desc || ""}`);


  // Count current linked works per altitude tier to prioritize thin tiers
  const linked = STATE.works.filter(w => w.questionIds?.includes(qObj.id));
  const curT = [
    linked.filter(w => w.altitude <= 450).length,
    linked.filter(w => w.altitude > 450 && w.altitude <= 950).length,
    linked.filter(w => w.altitude > 950 && w.altitude <= 1750).length,
    linked.filter(w => w.altitude > 1750).length
  ];
  const targets = { t1: curT[0] <= curT[1] ? 2 : 1, t2: curT[1] <= curT[2] ? 2 : 1, t3: 1, t4: curT[3] < 2 ? 2 : 1 };

  const addCandidate = async (c, tierKey) => {
    if (!c?.title) return false;
    if (JUNK_RE.test(`${c.title} ${c.author || ""} ${c.imprint || ""} ${c.hook3 || ""}`)) return false;
    const k = normKey(c.title, c.author);
    const dLow = (c.doi || "").toLowerCase();
    if (existingKeys.has(k) || (dLow && existingDois.has(dLow))) return false;
    existingKeys.add(k);
    if (dLow) existingDois.add(dLow);
    const edCand = applyOfflineEditorialToCandidate({ ...c, domain: PARNASSUS_PEAKS.some(p => p.id === c.domain) ? c.domain : norm.primaryDomain });
    const nw = {
      id: "w-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      title: String(c.title).trim(),
      jaSubtitle: stripCharCounts(c.jaSubtitle || edCand.jaSubtitle || ""),
      author: String(c.author || "不詳").trim(),
      year: String(c.year || "").trim(),
      altitude: Math.max(150, Math.min(2450, Math.round((Number(c.altitude) || 550) / 50) * 50)),
      media: MEDIA_TYPES.includes(c.media) ? c.media : "文庫・一般書",
      imprint: String(c.imprint || "自律収蔵").trim(),
      domain: PARNASSUS_PEAKS.some(p => p.id === c.domain) ? c.domain : norm.primaryDomain,
      hook3: stripCharCounts(edCand.hook3 || c.hook3 || `「${qObj.title}」の探究にあたり自律収蔵された文献。`),
      quote: stripCharCounts(c.quote || edCand.quote || ""),
      quoteType: c.quote ? (c.quoteType === "excerpt" ? "excerpt" : "thesis") : (edCand.quoteType || "thesis"),
      rawAbs: c.rawAbs || "",
      url: c.url || "", oaUrl: c.oaUrl || "", doi: c.doi || "", openalexId: c.openalexId || "", youtubeId: c.youtubeId || "",
      status: "未踏", pinned: false, questionIds: [qObj.id],
      prereqs: Array.isArray(edCand.prereqs) ? edCand.prereqs.slice(0, 3) : [],
      checkedPrereqs: [], marginalia: [], aporias: [],
      progress: { chapter: "", cur: 0, total: 100, unit: "頁", pct: 0, pauseNote: "" }
    };
    await Promise.race([
      saveWork(nw),
      new Promise(r => setTimeout(r, 3000))
    ]);
    tierCounts[tierKey]++;
    newlySaved.push(nw);
    return nw;
  };

  let enQueries = [];
  let usedGemini = false;

  // Step 2: Tier 1-3 via Multi-AI Hybrid (if any provider is active)
  if (hasAI()) {
    pushLog(`❖ ② 麓の漫画・中腹・高地の新規文献をAIで多角選定中（第${round}回の切り口）……`);
    try {
      const exclTitles = STATE.works.slice(0, 100).map(w => w.title).join(" / ");
      const prompt = `あなたは学際的図書館「ATHENAEUM」の司書です。
問い：「${qObj.title}」${qObj.desc ? `（解題：${qObj.desc}）` : ""}
探索回数：第${round}回（2回目以降は前回と異なる学問的切り口・異分野視点で選定すること）

以下の既存蔵書とは絶対に重複しない実在作品のみを選定し、必ず純粋なJSONのみを出力してください。
【除外リスト（既収蔵）】${exclTitles}

【出力JSONスキーマ】
{
  "enQueries": ["OpenAlex論文検索用の英語学術クエリ1", "英語学術クエリ2", "英語学術クエリ3"],
  "works": [
    {
      "tier": 1,
      "title": "実在する書名・漫画名・講義名",
      "author": "著者名",
      "year": "刊行年(4桁)",
      "media": "学問漫画 または 学問系YouTube または 高校良書",
      "imprint": "出版社・媒体名",
      "altitude": 200,
      "domain": "math|lang|phil|life|hist|art のいずれか",
      "jaSubtitle": "原題が外国語の場合の格調ある日本語副題（日本語題なら空文字）",
      "hook3": "格調ある日本語の3行要約（文字数表記禁止）",
      "quote": "この文献の核心を射抜く象徴的な一言（実在名言または核心命題の警句和文）",
      "quoteType": "excerpt または thesis",
      "prereqs": ["前提知識1", "前提知識2"]
    }
  ]
}
【選定条件】
- tier 1（麓 150-450m）を${targets.t1}件：必ず1件は「マンガでわかる〇〇」に偏らず、問いの本質を鋭く描いた実在の名作漫画・一般漫画（例：寄生獣、BEASTARS、ヒストリエ等のように文脈接続した作品）を含めること。
- tier 2（中腹 500-950m）を${targets.t2}件：新書・科学啓蒙書・文庫・名作小説/SF。
- tier 3（高地 1000-1750m）を${targets.t3}件：古典的名著・大学レベルの定評ある教科書・概説書。
- 架空URLは書かないこと。
${AI_QUALITY_GUARD}`;
      const raw = await callAI(prompt, { expectJson: true, useSearch: true });
      const parsed = extractJsonObject(raw);
      if (parsed) {
        usedGemini = true;
        if (Array.isArray(parsed.enQueries)) enQueries = parsed.enQueries.filter(Boolean).slice(0, 4);
        if (Array.isArray(parsed.works)) {
          for (const w of parsed.works) {
            const t = Number(w.tier) || (w.altitude <= 450 ? 1 : w.altitude <= 950 ? 2 : 3);
            const tk = t === 1 ? "t1" : t === 2 ? "t2" : "t3";
            const alt = t === 1 ? Math.min(450, Math.max(150, Number(w.altitude) || 200))
              : t === 2 ? Math.min(950, Math.max(500, Number(w.altitude) || 650))
              : Math.min(1750, Math.max(1000, Number(w.altitude) || 1250));
            await addCandidate({ ...w, altitude: alt, url: "" }, tk);
          }
        }
      }
    } catch (e) {
      pushLog(`※ AI 接続を見送りました（${e.message}）。公開APIフォールバックへ切り替えます。`);
    }
  } else {
    pushLog("※ AIプロバイダー未設定のため、公開学術API（Google Books＋Wikipedia＋OpenAlex）による4層探索を実行します。");
  }

  // Fallback / Supplement for Tier 1-3 via Google Books with startIndex offset
  if (tierCounts.t1 < targets.t1 || tierCounts.t2 < targets.t2 || tierCounts.t3 < targets.t3) {
    if (!usedGemini) pushLog("❖ ② 麓の漫画・中腹の新書・高地の概論書を Google Books から多角探索中……");
    const jaTopic = norm.jaTokens.slice(0, 2).join(" ") || norm.cleaned;
    const offset = (round - 1) * 8;
    const [bManga, bMid, bHigh] = await Promise.all([
      tierCounts.t1 < targets.t1 ? searchGoogleBooksPaged(`${jaTopic} 漫画 コミック`, { lang: "ja", startIndex: offset, limit: 8 }) : [],
      tierCounts.t2 < targets.t2 ? searchGoogleBooksPaged(`${jaTopic} 入門 新書`, { lang: "ja", startIndex: offset, limit: 8 }) : [],
      tierCounts.t3 < targets.t3 ? searchGoogleBooksPaged(`${jaTopic} 概論 古典`, { lang: "ja", startIndex: offset, limit: 8 }) : []
    ]);
    for (const c of bManga) {
      if (tierCounts.t1 >= targets.t1) break;
      if (!isCandidateCleanAndRelevant(c, norm, enQueries)) continue;
      await addCandidate({ ...c, altitude: 150 + ((round + tierCounts.t1) % 3) * 50, media: "学問漫画" }, "t1");
    }
    if (tierCounts.t1 < targets.t1) {
      for (const f of searchFoothillsDirectory(`${qObj.title} ${qObj.desc || ""}`, norm)) {
        if (tierCounts.t1 >= targets.t1) break;
        await addCandidate(f, "t1");
      }
    }
    for (const c of bMid) {
      if (tierCounts.t2 >= targets.t2) break;
      if (!isCandidateCleanAndRelevant(c, norm, enQueries)) continue;
      await addCandidate({ ...c, altitude: 550 + ((round + tierCounts.t2) % 4) * 100, media: "文庫・一般書" }, "t2");
    }
    for (const c of bHigh) {
      if (tierCounts.t3 >= targets.t3) break;
      if (!isCandidateCleanAndRelevant(c, norm, enQueries)) continue;
      await addCandidate({ ...c, altitude: 1100 + ((round + tierCounts.t3) % 4) * 150, media: "専門書・教科書" }, "t3");
    }
  }

  // Step 3: Tier 4 (OpenAlex Real Papers with automatic page advancement & distributed altitudes)
  pushLog("❖ ③ OpenAlex から実在する公開学術論文を照合中（既収蔵を除外しページ繰り上げ）……");
  if (!enQueries.length) {
    const baseEn = await translateToCanonicalEnglish(`${qObj.title} ${qObj.desc || ""}`);
    enQueries = [baseEn];
    if (norm.enFromDict && norm.enFromDict !== baseEn) enQueries.push(norm.enFromDict);
    enQueries.push(`${baseEn} philosophy history`);
  }
  const oaCandidates = [];
  for (let qi = 0; qi < enQueries.length && oaCandidates.length < targets.t4 + 2; qi++) {
    for (let pg = round; pg <= round + 1 && oaCandidates.length < targets.t4 + 2; pg++) {
      const rows = await searchOpenAlexPaged(enQueries[qi], { page: pg, limit: 8 });
      for (const r of rows) {
        const k = normKey(r.title, r.author), dLow = (r.doi || "").toLowerCase();
        if (existingKeys.has(k) || (dLow && existingDois.has(dLow))) continue;
        if (oaCandidates.some(x => normKey(x.title, x.author) === k)) continue;
        oaCandidates.push(r);
        if (oaCandidates.length >= targets.t4 + 2) break;
      }
    }
  }

  // Step 4: Save Tier 4 Papers immediately (AI editorial enrichment runs in background so discovery never hangs)
  pushLog("❖ ④ 蔵書台帳とパルナッソス等高線地図へ収蔵しています……");
  const spreadAlts = [1850, 2050, 2250, 2400];
  const pickedOa = oaCandidates.slice(0, targets.t4);
  for (let i = 0; i < pickedOa.length; i++) {
    const p = pickedOa[i];
    const citeBoost = p.citations > 1000 ? 150 : p.citations > 200 ? 100 : 0;
    const alt = Math.min(2400, spreadAlts[(i + round - 1) % spreadAlts.length] + citeBoost);
    const saved = await addCandidate({ ...p, altitude: alt, prereqs: ["この分野の基礎概念への親しみ"] }, "t4");
    if (saved && hasAI()) bgEnrichQueue.push({ nw: saved, rawAbs: p.rawAbs || p.hook3 || "" });
  }
  } catch (e) {
    pushLog(`※ 自律探索中にエラーが発生しました（${e?.message || "通信エラー"}）。`);
  } finally {
    STATE.discoveringQId = null;
  }

  const totalNew = newlySaved.length;
  if (totalNew > 0) {
    STATE.discoveryLog = [
      `✦ 探索完了：新規 ${totalNew} 件を収蔵しました（麓 ${tierCounts.t1} / 中腹 ${tierCounts.t2} / 高地 ${tierCounts.t3} / 主峰 ${tierCounts.t4}）。${bgEnrichQueue.length ? "主峰論文の和文要諦は裏側で順次編纂します。" : ""}`
    ];
    toast(
      `新規収蔵：${totalNew}件（麓 ${tierCounts.t1} / 中腹 ${tierCounts.t2} / 高地 ${tierCounts.t3} / 主峰 ${tierCounts.t4}）`,
      5600,
      { label: "地図で見る", onClick: () => jumpToWorkOnMap(newlySaved[0]) }
    );
    // 主峰論文の和文要諦・一言は探索完了後にバックグラウンドで静かに編纂（UIを止めない）
    if (bgEnrichQueue.length && typeof enrichWorkSummaryWithAI === "function") {
      (async () => {
        let enrichedCnt = 0;
        for (const item of bgEnrichQueue) {
          try {
            const enr = await enrichWorkSummaryWithAI(item.nw, item.rawAbs);
            if (enr && enr.usedAI) {
              if (enr.jaSubtitle) item.nw.jaSubtitle = enr.jaSubtitle;
              if (enr.hook3) item.nw.hook3 = enr.hook3;
              if (enr.quote) { item.nw.quote = enr.quote; item.nw.quoteType = enr.quoteType || "thesis"; }
              if (enr.prereqs?.length) item.nw.prereqs = enr.prereqs;
              if (enr.domain) item.nw.domain = enr.domain;
              await saveWork(item.nw, false);
              enrichedCnt++;
            }
          } catch {}
        }
        if (enrichedCnt > 0) {
          toast(`✦ 主峰論文 ${enrichedCnt} 件の和文要諦・一言を自動編纂しました`);
          if (STATE.room === "quaestiones") renderQuaestiones();
          else if (STATE.room === "porticus") renderPorticus();
          else if (STATE.room === "scriptorium") renderScriptorium();
        }
      })();
    }
  } else {
    STATE.discoveryLog = ["※ 新規文献を収蔵できませんでした。ネットワーク接続またはAPI応答を確認し、時間をおいて再試行してください。"];
    toast("新規文献を取得できませんでした（通信状況をご確認ください）", 4200);
  }
  if (STATE.room === "quaestiones") renderQuaestiones();
  if (STATE.room === "porticus") renderPorticus();
}

