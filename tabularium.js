/**
 * @file js/ui/tabularium.js
 * @role Room V (TABULARIUM) 書庫・高精度探索・蔵書一覧・手動収蔵(INSCRIPTIO)・ARCHIVUM・JSONバックアップ
 * @depends state-utils.js, data-starter.js, ornaments.js, search.js, ai-router.js, exlibris-share.js, porticus-folio.js
 * @provides renderTabularium, renderTabSearch, renderTabCatalog, renderTabManual, importBackupFile
 * @do-not-break #tabulariumSubtabs, #tabulariumBody, JSONバックアップ互換(version:3)
 */
"use strict";

/* === 14. ROOM V: TABULARIUM (SEARCH / CATALOG / INSCRIPTIO + ARCHIVUM) === */
function renderTabularium() {
  $("tabulariumSubtabs").querySelectorAll("[data-tview]").forEach(b => b.classList.toggle("active", b.dataset.tview === STATE.tabulariumView));
  if (["all","foothills","books","oa"].includes(STATE.tabulariumView)) renderTabSearch(STATE.tabulariumView);
  else if (STATE.tabulariumView === "catalog") renderTabCatalog();
  else renderTabManual();
}
function renderTabSearch(mode) {
  const labels = { all:"総合探索（麓の講義＋書籍＋公開論文）", foothills:"麓の精選探索（名作漫画・YouTube講義・図解入門書・公的アーカイブ）", books:"書籍・文庫・古典（Google Books + Open Library）", oa:"ネット公開論文特化（OpenAlex + Semantic Scholar + Crossref + Europe PMC）" };
  if (STATE.lastSearchMode && STATE.lastSearchMode !== mode) { STATE.lastSearchResults = []; STATE.lastSearchPage = 1; STATE.lastSearchMeta = ""; }
  STATE.lastSearchMode = mode;
  $("tabulariumBody").innerHTML = `
    <div class="codex-folio" style="margin-bottom:16px">
      <div class="running-head"><span>QUAESTIO SCIENTIAE — ${labels[mode]}</span><span>HYBRID ENGINE</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
        <input type="text" id="tSearchQ" value="${esc(STATE.lastSearchQ)}" placeholder="日本語または英語で主題・書名・概念を入力（例：建築 / 経済 / 宇宙 / 動物 / 統計数学）" style="flex:1;min-width:190px">
        <button class="btn btn-accent" id="btnTSearchGo" type="button">探索する</button>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;font-size:12px;color:var(--ink-soft)">
        ${(mode==="all"||mode==="oa") ? `<label class="ath-check-label"><input type="checkbox" id="tOaOnly" class="ath-check" ${mode==="oa"?"checked":""}><span>公開PDF / OAのみ</span></label>
        <select id="tSort" style="width:auto;padding:4px 8px;font-size:12px"><option value="relevance">関連度順</option><option value="citations">被引用数順</option><option value="recent">新着順</option></select>
        <select id="tMinYear" style="width:auto;padding:4px 8px;font-size:12px"><option value="0">全年代</option><option value="2020">2020年以降</option><option value="2015">2015年以降</option><option value="2000">2000年以降</option></select>` : ""}
      </div><div id="tSearchMeta" style="font-size:12px;color:var(--accent);margin-top:9px">${esc(STATE.lastSearchMeta)}</div>
    </div><div id="tSearchResults"></div><div id="tSearchMoreSlot" style="margin-top:12px;text-align:center"></div>`;

  const paintResults = rows => {
    $("tSearchResults").innerHTML = rows.length ? rows.map((it, i) => {
      const ex = findExistingWork(it.title, it.author, it.doi);
      return `<div class="ledger-row" style="cursor:default">
        <div class="numeral" style="font-size:12px;color:var(--gold)">${fmtAlt(it.altitude)}<br><span style="font-size:10px;color:var(--ink-faint)">${esc(it.sourceApi||"")}</span></div>
        <div style="min-width:0">
          <div style="font-family:var(--font-title);font-weight:600;font-size:15.5px">${esc(it.title)} ${it.oaUrl?`<span class="oa-badge">OA</span>`:""}</div>
          <div style="font-size:12px;color:var(--ink-soft)">${esc(it.author)} · ${esc(it.media || "")} / ${esc(it.imprint)} ${it.year?`(${esc(it.year)})`:""}</div>
          <div style="font-size:12.5px;color:var(--ink);margin:4px 0 6px">${esc(stripCharCounts(it.hook3).slice(0,175))}</div>
          ${renderExternalLinksHtml(it)}
        </div>
        ${ex ? `<button class="btn btn-sm btn-ghost" data-open-sr="${esc(ex.id)}" type="button">収蔵済（写本室へ）</button>`
             : `<button class="btn btn-sm btn-accent" data-add-sr="${i}" type="button">書庫へ収蔵</button>`}
      </div>`;
    }).join("") : `<div style="padding:20px;text-align:center;color:var(--ink-faint)">検索語を入力して「探索する」を押してください。</div>`;

    $("tSearchResults").querySelectorAll("[data-open-sr]").forEach(btn => {
      btn.onclick = () => openInScriptorium(btn.dataset.openSr, "signum");
    });
    $("tSearchResults").querySelectorAll("[data-add-sr]").forEach(btn => {
      btn.onclick = async () => {
        const it = rows[Number(btn.dataset.addSr)];
        btn.disabled = true; btn.textContent = "収蔵中……";
        const edIt = applyOfflineEditorialToCandidate(it);
        const nw = { id:"w-"+Date.now()+"-"+Math.random().toString(36).slice(2,5), title:it.title, jaSubtitle:it.jaSubtitle||edIt.jaSubtitle||"", author:it.author||"不詳", year:it.year||"", altitude:it.altitude||550, media:it.media||"文庫・一般書", imprint:it.imprint||"学術探索", domain:it.domain||"phil", hook3:stripCharCounts(edIt.hook3||it.hook3||`${it.title} の蔵書記録。`), quote:stripCharCounts(it.quote||edIt.quote||""), quoteType:it.quote?(it.quoteType||"excerpt"):(edIt.quoteType||"thesis"), rawAbs:it.rawAbs||"", url:it.url||"", oaUrl:it.oaUrl||"", doi:it.doi||"", openalexId:it.openalexId||"", youtubeId:it.youtubeId||"", status:"未踏", pinned:false, questionIds:[], prereqs:Array.isArray(edIt.prereqs)?edIt.prereqs:[], checkedPrereqs:[], marginalia:[], aporias:[], progress:{chapter:"",cur:0,total:100,unit:"頁",pct:0,pauseNote:""} };
        await saveWork(nw);
        btn.disabled = false; btn.textContent = "収蔵済（写本室へ）"; btn.classList.replace("btn-accent", "btn-ghost");
        btn.onclick = () => openInScriptorium(nw.id, "signum");
        toast(`蔵書台帳へ収めました：${nw.title}`, 5200, { label:"地図でこの標高を見る", onClick:() => jumpToWorkOnMap(nw) });

        // Background AI editorial enrichment for all newly added works & English papers
        if (hasAI()) {
          enrichWorkSummaryWithAI(nw, it.rawAbs || it.hook3).then(async enr => {
            if (!enr || !enr.usedAI) return;
            if (enr.jaSubtitle) nw.jaSubtitle = enr.jaSubtitle;
            nw.hook3 = enr.hook3;
            if (enr.quote) { nw.quote = enr.quote; nw.quoteType = enr.quoteType || "thesis"; }
            if (enr.prereqs.length) nw.prereqs = enr.prereqs;
            if (nw.media === "論文・一次資料") nw.altitude = Math.max(1800, enr.altitude);
            nw.domain = enr.domain;
            await saveWork(nw, false);
            toast(`✦ 『${nw.title}』の格調要約・一言を自動編纂しました`);
            if (STATE.room === "porticus") renderPorticus();
            else if (STATE.room === "scriptorium" && STATE.activeWorkId === nw.id) renderScriptorium();
          });
        }
      };
    });

    $("tSearchMoreSlot").innerHTML = (STATE.lastSearchQ && rows.length)
      ? `<button class="btn btn-sm" id="btnTSearchMore" type="button">✦ さらに別角度・次ページを探索（現在 ${rows.length} 件）</button>`
      : "";
    if ($("btnTSearchMore")) $("btnTSearchMore").onclick = () => run(true);
  };

  if (mode === "foothills" && !STATE.lastSearchQ) paintResults(FOOTHILLS_DIRECTORY.map(x => ({ ...x, sourceApi:"麓の精選目録" })));
  else if (STATE.lastSearchResults.length) paintResults(STATE.lastSearchResults);

  const run = async (append = false) => {
    const q = $("tSearchQ").value.trim(); if (!q) return;
    STATE.lastSearchQ = q;
    if (!append) { STATE.lastSearchPage = 1; STATE.lastSearchResults = []; }
    else { STATE.lastSearchPage = (Number(STATE.lastSearchPage) || 1) + 1; }
    $("btnTSearchGo").disabled = true;
    if ($("btnTSearchMore")) { $("btnTSearchMore").disabled = true; $("btnTSearchMore").textContent = "別角度・次ページを探索中……"; }
    $("tSearchMeta").textContent = append
      ? `第${STATE.lastSearchPage}ページ・別角度の候補を並列照会中……`
      : "多角クエリ展開を行い、各データベースを並列照会中……";
    try {
      const shownKeys = new Set(append ? STATE.lastSearchResults.map(r => normKey(r.title, r.author)) : []);
      const shownTitles = append ? STATE.lastSearchResults.map(r => r.title) : [];
      const { results, note } = await unifiedScholarlySearch(q, {
        mode, oaOnly: $("tOaOnly")?.checked || false, sort: $("tSort")?.value || "relevance",
        minYear: Number($("tMinYear")?.value || 0), page: STATE.lastSearchPage,
        excludeKeys: shownKeys, excludeTitles: shownTitles
      });
      if (append) {
        STATE.lastSearchResults = [...STATE.lastSearchResults, ...results];
        STATE.lastSearchMeta = `追加照会完了（+${results.length} 件 / 計 ${STATE.lastSearchResults.length} 件） — ${note}`;
        if (!results.length) toast("この角度では新規候補が見つかりませんでした");
      } else {
        STATE.lastSearchResults = results;
        STATE.lastSearchMeta = `照会完了（${results.length} 件） — ${note}`;
      }
      $("tSearchMeta").textContent = STATE.lastSearchMeta;
      paintResults(STATE.lastSearchResults);
    } catch (e) {
      $("tSearchMeta").textContent = `照会中にエラーが発生しました（${e.message || "通信エラー"}）。`;
    } finally {
      $("btnTSearchGo").disabled = false;
    }
  };
  $("btnTSearchGo").onclick = () => run(false);
  $("tSearchQ").onkeydown = e => { if (e.key === "Enter") run(false); };
}

function renderTabCatalog() {
  $("tabulariumBody").innerHTML = `
    ${renderBalanceSvgPanel()}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
      <input type="text" id="catSearch" placeholder="書名・著者・傍注を検索..." style="flex:1;min-width:180px">
      <select id="catStatus" style="width:auto"><option value="">すべての踏破状態</option>${STATUSES.map(s => `<option value="${s}">${s}</option>`).join("")}</select>
      <select id="catDomain" style="width:auto"><option value="">すべての峰</option>${PARNASSUS_PEAKS.map(p => `<option value="${p.id}">${p.name} (${p.disc})</option>`).join("")}</select>
      <button class="tab-chip ${STATE.pinnedOnlyCatalog?"active":""}" id="catPinOnly" type="button">✦ 栞のみ表示（重点書庫・${STATE.works.filter(x=>x.pinned).length}）</button>
    </div>
    <div id="catCount" class="numeral" style="font-size:11.5px;color:var(--ink-faint);margin-bottom:10px"></div>
    <div id="ledgerList"></div>`;
  const paint = () => {
    const q = $("catSearch").value.trim().toLowerCase(), st = $("catStatus").value, dm = $("catDomain").value;
    const list = STATE.works.filter(w => (!STATE.pinnedOnlyCatalog || w.pinned) && (!st || w.status===st) && (!dm || w.domain===dm) && (!q || `${w.title} ${w.author} ${w.imprint||""} ${(w.marginalia||[]).map(m=>m.text).join(" ")}`.toLowerCase().includes(q))).sort((a,b) => a.altitude - b.altitude);
    if ($("catPinOnly")) { $("catPinOnly").classList.toggle("active", STATE.pinnedOnlyCatalog); $("catPinOnly").textContent = `✦ 栞のみ表示（重点書庫・${STATE.works.filter(x=>x.pinned).length}）`; }
    $("catCount").textContent = `表示中：${list.length} / 全 ${STATE.works.length} 文献（印章タップで踏破状態を切替）`;
    $("ledgerList").innerHTML = list.length ? list.map(w => `
      <div class="ledger-row" data-led-id="${esc(w.id)}">
        <div class="numeral" style="font-size:12.5px;color:var(--gold);font-weight:500">${fmtAlt(w.altitude)}</div>
        <div style="min-width:0">
          <div style="font-family:var(--font-title);font-size:15.5px;font-weight:600">${esc(w.title)} ${w.oaUrl?`<span class="oa-badge">OA</span>`:""}</div>
          <div style="font-size:12px;color:var(--ink-soft);margin-bottom:6px">${esc(w.author)} · ${esc(w.media)} · ${esc(peakInfo(w.domain).disc)}</div>
          <div onclick="event.stopPropagation()">${renderExternalLinksHtml(w)}</div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px" onclick="event.stopPropagation()">
          <div style="display:flex;gap:5px;align-items:center">
            <button class="btn btn-sm ${w.pinned?"btn-seal":"btn-ghost"}" style="padding:2px 8px;min-height:26px;font-size:11px" data-cat-pin="${esc(w.id)}" type="button" aria-pressed="${w.pinned?"true":"false"}">${w.pinned?"✦ 栞済":"栞"}</button>
            <span class="wax-seal ${waxClass(w.status)} ${STATE.justStampedWorkId===w.id?"is-stamping":""}" data-cat-st="${esc(w.id)}" title="タップで切替">${esc(w.status)} ↻</span>
          </div>
          <button class="btn btn-sm btn-ghost" style="padding:2px 8px;min-height:26px;font-size:11px" data-del-w="${esc(w.id)}" type="button">削除</button>
        </div>
      </div>`).join("") : `<div style="padding:20px;text-align:center;color:var(--ink-faint)">該当する蔵書がありません。</div>`;
    $("ledgerList").querySelectorAll("[data-led-id]").forEach(el => { el.onclick = () => openInScriptorium(el.dataset.ledId, "signum"); });
    $("ledgerList").querySelectorAll("[data-cat-pin]").forEach(el => { el.onclick = async () => { await toggleWorkPin(getWorkById(el.dataset.catPin)); paint(); }; });
    $("ledgerList").querySelectorAll("[data-cat-st]").forEach(el => { el.onclick = async () => { await cycleWorkStatus(getWorkById(el.dataset.catSt)); paint(); }; });
    $("ledgerList").querySelectorAll("[data-del-w]").forEach(b => { b.onclick = async () => { const t = getWorkById(b.dataset.delW); if (!t || !confirm(`『${t.title}』を書庫から削除しますか？`)) return; await deleteWork(t.id); toast("書庫から削除しました"); paint(); }; });
  };
  $("catSearch").oninput = paint; $("catStatus").onchange = paint; $("catDomain").onchange = paint;
  if ($("catPinOnly")) $("catPinOnly").onclick = () => { STATE.pinnedOnlyCatalog = !STATE.pinnedOnlyCatalog; paint(); };
  paint();
}

function renderTabManual() {
  const defaultQuote = STATE.works.find(w => w.quote && (w.status==="殿堂"||w.status==="踏破済"))?.quote || "時は流転する出来事の河であり、激しい流れである。";
  $("tabulariumBody").innerHTML = `
    <!-- INSCRIPTIO -->
    <div class="codex-folio" style="margin-bottom:18px">${cornerRosettesHtml()}
      <div class="running-head"><span>INSCRIPTIO — 新規文献の手動収蔵</span><span>AUTO-FILL DOI / URL</span></div>
      <div style="display:flex;flex-direction:column;gap:10px">
        <div class="split-2">
          <div>
            <div style="font-size:11.5px;color:var(--gold);margin-bottom:3px">URL / YouTube URL（書誌自動取得対応）</div>
            <div class="input-row"><input type="url" id="mUrl" placeholder="https://www.youtube.com/watch?v=..."><button class="btn btn-sm" id="btnFetchUrl" type="button">書誌情報を自動取得</button></div>
          </div>
          <div>
            <div style="font-size:11.5px;color:var(--gold);margin-bottom:3px">公開PDF URL / DOI（OpenAlex・Crossref自動取得）</div>
            <div class="input-row"><input type="text" id="mOa" placeholder="10.1038/... または https://..."><button class="btn btn-sm" id="btnFetchDoi" type="button">書誌情報を自動取得</button></div>
          </div>
        </div>
        <div id="mFetchStatus" style="font-size:12px;color:var(--accent);min-height:16px"></div>
        <div class="split-2">
          <div>
            <div style="font-size:11.5px;color:var(--gold);margin-bottom:3px">書名・論文題名・ISBN *</div>
            <div class="input-row"><input type="text" id="mTitle" placeholder="例：熱力学の基礎 / 9784130626187"><button class="btn btn-sm" id="btnFetchTitle" type="button">書名・ISBNから書誌を自動取得</button></div>
          </div>
          <div><div style="font-size:11.5px;color:var(--gold);margin-bottom:3px">著者・講義者</div><input type="text" id="mAuthor" placeholder="例：清水明"></div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px">
          <div><div style="font-size:11.5px;color:var(--gold);margin-bottom:3px">刊行年</div><input type="text" id="mYear" placeholder="例：2021"></div>
          <div><div style="font-size:11.5px;color:var(--gold);margin-bottom:3px">標高（50–2450 m）</div><input type="number" id="mAlt" min="50" max="2450" step="50" value="550"></div>
          <div><div style="font-size:11.5px;color:var(--gold);margin-bottom:3px">媒体</div><select id="mMedia">${MEDIA_TYPES.map(m => `<option value="${m}">${m}</option>`).join("")}</select></div>
          <div><div style="font-size:11.5px;color:var(--gold);margin-bottom:3px">峰（分野）</div><select id="mDomain">${PARNASSUS_PEAKS.map(p => `<option value="${p.id}">${p.disc}（${p.name}）</option>`).join("")}</select></div>
        </div>
        <div class="split-2">
          <div><div style="font-size:11.5px;color:var(--gold);margin-bottom:3px">出版社・叢書・誌名</div><input type="text" id="mImprint" placeholder="例：東京大学出版会"></div>
          <div><div style="font-size:11.5px;color:var(--gold);margin-bottom:3px">紐づける問い（任意）</div><select id="mQuestion"><option value="">未設定</option>${STATE.questions.map(q => `<option value="${esc(q.id)}">${esc(q.title)}</option>`).join("")}</select></div>
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:3px">
            <span style="font-size:11.5px;color:var(--gold)">書誌要諦・解説</span>
            <button class="btn btn-sm btn-ghost" style="padding:2px 9px;min-height:26px;font-size:11px" id="btnAiFormatManual" type="button">✦ 要諦と前提知識をAI整形</button>
          </div>
          <textarea id="mHook" rows="3" placeholder="本書の核心や魅力を簡潔に記す（英語抄録や雑なメモからのAI整形も可）..."></textarea>
        </div>
        <div class="split-2">
          <div><div style="font-size:11.5px;color:var(--gold);margin-bottom:3px">印象的な一節（任意）</div><input type="text" id="mQuote" placeholder="引用句..."></div>
          <div><div style="font-size:11.5px;color:var(--gold);margin-bottom:3px">前提知識（読点「、」区切り）</div><input type="text" id="mPrereqs" placeholder="例：高校微積分、ベクトル基礎"></div>
        </div>
        <div style="display:flex;justify-content:flex-end;margin-top:4px"><button class="btn btn-accent" id="btnSaveManual" type="button">✦ 蔵書台帳と地図へ収蔵する</button></div>
      </div>
    </div>

    <!-- ARCHIVUM: EX-LIBRIS & MINI-ROUTE & JSON BACKUP -->
    <div class="codex-folio">${cornerRosettesHtml()}
      <div class="running-head"><span>ARCHIVUM — 蔵書票・ルート共有・バックアップ</span><span class="numeral">蔵書 ${STATE.works.length} 件 / 問い ${STATE.questions.length} 件</span></div>

      <!-- Ex-Libris Image Export -->
      <div style="margin-bottom:16px">
        <div style="font-size:12px;color:var(--gold);margin-bottom:6px">§ 蔵書票（Ex-Libris）PNGカード生成（現在の装丁・配色を反映）</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
          <input type="text" id="exQuoteInput" value="${esc(defaultQuote)}" placeholder="蔵書票に刻む引用句1節" style="flex:1;min-width:190px">
          <select id="exOrient" style="width:auto"><option value="portrait">縦長（900×1200）</option><option value="landscape">横長（1200×675）</option></select>
          <button class="btn btn-sm btn-accent" id="btnGenExLibris" type="button">✦ 蔵書票PNGを保存</button><button class="btn btn-sm btn-ghost" id="btnArchivumSurveyPng" type="button">△ 2D測量図PNG（1200×900）</button>
        </div>
        <div id="exLibrisSlot"></div>
      </div>

      <div class="arch-divider">${dividerGlyph()}</div>

      <!-- Mini-Route URL Sharing -->
      <div style="margin-bottom:16px">
        <div style="font-size:12px;color:var(--gold);margin-bottom:6px">§ ミニルートURL共有（推薦文献 3〜10件を1本のURLで配布・統合）</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
          <input type="text" id="shareRouteTitle" placeholder="推薦ルート名（例：時間論の初登攀ルート）" style="flex:1;min-width:180px">
          <select id="shareByQ" style="width:auto"><option value="">問いから一括選択…</option>${STATE.questions.map(q => `<option value="${esc(q.id)}">${esc(q.title)}</option>`).join("")}</select>
        </div>
        <div class="route-pick-list" id="routePickList">${STATE.works.slice().sort((a,b)=>a.altitude-b.altitude).map(w => `<label class="route-pick-item"><input type="checkbox" data-rp="${esc(w.id)}" class="ath-check"><span class="numeral" style="color:var(--gold);min-width:52px">${fmtAlt(w.altitude)}</span><span>${esc(w.title)} <span style="color:var(--ink-faint)">(${esc(w.author)})</span></span></label>`).join("")}</div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px">
          <button class="btn btn-sm btn-accent" id="btnMakeRouteUrl" type="button">✦ 共有URLを生成して複写</button>
          <span id="routePickCount" class="numeral" style="font-size:11.5px;color:var(--ink-faint)">0 件選択中</span>
        </div>
        <input type="text" id="shareRouteOut" class="is-hidden" readonly style="margin-top:7px;font-family:var(--font-mono);font-size:11.5px">
      </div>

      <div class="arch-divider">${dividerGlyph()}</div>

      <!-- PWA App Install -->
      <div style="margin-bottom:16px">
        <div style="font-size:12px;color:var(--gold);margin-bottom:6px">§ アプリ化・オフライン書斎（PWA）</div>
        <div id="pwaInstallBox" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"></div>
      </div>

      <div class="arch-divider">${dividerGlyph()}</div>

      <!-- GitHub Gist Cloud Sync -->
      <div style="margin-bottom:16px">
        <div style="font-size:12px;color:var(--gold);margin-bottom:6px">§ GitHub Gist クラウド同期（端末間自動同期）</div>
        <div id="gistSyncSlot"></div>
      </div>

      <div class="arch-divider">${dividerGlyph()}</div>

      <!-- JSON Backup -->
      <div style="font-size:12px;color:var(--gold);margin-bottom:6px">§ 蔵書台帳 JSON バックアップ・重複照合統合</div>
      <div id="storageHealthBar" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:8px 10px;margin-bottom:10px;border:1px solid var(--line,rgba(128,128,128,.25));border-radius:var(--radius-sm,4px);background:var(--desk,transparent);font-size:12px;color:var(--ink-soft)">
        <span>書庫保全状態を確認中……</span>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <button class="btn btn-accent" id="btnExportJson" type="button">↓ 蔵書台帳 JSON を書き出す</button>
        <button class="btn btn-ghost" id="btnResetStarter" type="button">初期精選蔵書を再統合する</button>
      </div>
      <div class="drop-zone" id="manualDropZone"><strong>↑ バックアップ JSON をここにドロップ、またはクリックして選択</strong><div style="font-size:11.5px;margin-top:4px">旧バージョンのバックアップJSONも後方互換で安全に統合します</div></div>
      <input type="file" id="importJsonInput" accept=".json,application/json" class="is-hidden">
    </div>`;

  // Auto-fetch DOI
  $("btnFetchDoi").onclick = async () => {
    const val = $("mOa").value.trim(); if (!val) return toast("DOIを入力してください");
    $("btnFetchDoi").disabled = true; $("mFetchStatus").style.color = "var(--accent)";
    $("mFetchStatus").textContent = "❖ 学術書誌（OpenAlex / Crossref）を照会しております……";
    try {
      const m = await fetchMetadataByDoi(val);
      if (m.title) $("mTitle").value = m.title;
      if (m.author) $("mAuthor").value = m.author;
      if (m.year) $("mYear").value = m.year;
      if (m.imprint) $("mImprint").value = m.imprint;
      if (m.media) $("mMedia").value = m.media;
      if (m.altitude) $("mAlt").value = m.altitude;
      if (m.domain) $("mDomain").value = m.domain;
      if (m.hook3 && !$("mHook").value.trim()) $("mHook").value = m.hook3;
      if (m.oaUrl && !$("mUrl").value.trim()) $("mUrl").value = m.oaUrl;
      $("mFetchStatus").textContent = `❖ 書誌情報を補完しました（標高目安 ${fmtAlt(m.altitude)} — 手動で上書き可能）`;
    } catch (e) { $("mFetchStatus").style.color = "var(--seal)"; $("mFetchStatus").textContent = `取得を見送りました：${e.message}`; toast("書誌の自動取得に失敗しました"); }
    finally { $("btnFetchDoi").disabled = false; }
  };

  // Auto-fetch URL / YouTube
  $("btnFetchUrl").onclick = async () => {
    const val = $("mUrl").value.trim(); if (!val) return toast("URLを入力してください");
    $("btnFetchUrl").disabled = true; $("mFetchStatus").style.color = "var(--accent)";
    $("mFetchStatus").textContent = "❖ 公開メタデータ（oEmbed）を照会しております……";
    try {
      const m = await fetchMetadataByUrl(val);
      if (m.title) $("mTitle").value = m.title;
      if (m.author) $("mAuthor").value = m.author;
      if (m.imprint) $("mImprint").value = m.imprint;
      if (m.media) $("mMedia").value = m.media;
      if (m.altitude) $("mAlt").value = m.altitude;
      if (m.domain) $("mDomain").value = m.domain;
      $("mFetchStatus").textContent = `❖ URLから書誌情報を補完しました（標高目安 ${fmtAlt(m.altitude)}）`;
    } catch (e) { $("mFetchStatus").style.color = "var(--seal)"; $("mFetchStatus").textContent = `取得を見送りました：${e.message}`; toast("URLの書誌自動取得に失敗しました"); }
    finally { $("btnFetchUrl").disabled = false; }
  };

  // Auto-fetch by Title or ISBN
  $("btnFetchTitle").onclick = async () => {
    const val = $("mTitle").value.trim(); if (!val) return toast("書名またはISBNを入力してください");
    $("btnFetchTitle").disabled = true; $("mFetchStatus").style.color = "var(--accent)";
    $("mFetchStatus").textContent = "❖ Google Books / OpenAlex から書名・ISBNの書誌を照会しております……";
    try {
      const m = await fetchMetadataByTitleOrIsbn(val);
      if (m.title) $("mTitle").value = m.title;
      if (m.author) $("mAuthor").value = m.author;
      if (m.year) $("mYear").value = m.year;
      if (m.imprint) $("mImprint").value = m.imprint;
      if (m.media) $("mMedia").value = m.media;
      if (m.altitude) $("mAlt").value = m.altitude;
      if (m.domain) $("mDomain").value = m.domain;
      if (m.hook3 && !$("mHook").value.trim()) $("mHook").value = m.hook3;
      if (m.doi && !$("mOa").value.trim()) $("mOa").value = m.doi;
      if (m.url && !$("mUrl").value.trim()) $("mUrl").value = m.url;
      $("mFetchStatus").textContent = `❖ ${m.source} より書誌情報を補完しました（標高目安 ${fmtAlt(m.altitude)}）`;
    } catch (e) { $("mFetchStatus").style.color = "var(--seal)"; $("mFetchStatus").textContent = `取得を見送りました：${e.message}`; toast("書名・ISBNの書誌自動取得に失敗しました"); }
    finally { $("btnFetchTitle").disabled = false; }
  };

  // AI Format Summary & Prerequisites
  $("btnAiFormatManual").onclick = async () => {
    const title = $("mTitle").value.trim();
    if (!title) return toast("先に書名・論文題名を入力してください");
    if (!hasAI()) {
      $("mFetchStatus").style.color = "var(--gold)";
      $("mFetchStatus").textContent = "※ AI整形を使うには右上の「✦ 意匠」から AI連携（OpenRouter / OpenAI / Local LLM / Gemini / Claude）を設定してください。";
      return toast("AIプロバイダー未設定のためAI整形は利用できません");
    }
    $("btnAiFormatManual").disabled = true; $("mFetchStatus").style.color = "var(--accent)";
    $("mFetchStatus").textContent = "❖ 日本語3行要諦・象徴的な一言・前提知識をAI編纂しております……";
    try {
      const enr = await enrichWorkSummaryWithAI({
        title, author: $("mAuthor").value.trim(), media: $("mMedia").value, year: $("mYear").value.trim(),
        altitude: Number($("mAlt").value) || 550, domain: $("mDomain").value
      }, $("mHook").value.trim());
      if (!enr) throw new Error("整形結果を取得できませんでした");
      $("mHook").value = enr.hook3;
      if (enr.quote && !$("mQuote").value.trim()) $("mQuote").value = enr.quote;
      if (enr.prereqs.length) $("mPrereqs").value = enr.prereqs.join("、");
      if (enr.domain) $("mDomain").value = enr.domain;
      $("mFetchStatus").textContent = "❖ 書誌要諦・一言・前提知識を格調高く編纂しました（手動で微調整可能）";
      toast("要諦・一言・前提知識をAI編纂しました");
    } catch (e) { $("mFetchStatus").style.color = "var(--seal)"; $("mFetchStatus").textContent = `AI整形を見送りました：${e.message}`; }
    finally { $("btnAiFormatManual").disabled = false; }
  };

  // Save Manual Entry with "Jump to Map" Toast Action
  $("btnSaveManual").onclick = async () => {
    const title = $("mTitle").value.trim(); if (!title) return toast("書名・論文題名を入力してください");
    const url = $("mUrl").value.trim(), oaRaw = $("mOa").value.trim(), doi = extractDoi(oaRaw);
    const nw = { id:"w-"+Date.now()+"-"+Math.random().toString(36).slice(2,5), title, author:$("mAuthor").value.trim()||"著者不詳", year:$("mYear").value.trim(), altitude:Math.max(50,Math.min(2450,Math.round((Number($("mAlt").value)||550)/50)*50)), media:$("mMedia").value, imprint:$("mImprint").value.trim()||"手動収蔵", domain:$("mDomain").value, questionIds:$("mQuestion").value?[$("mQuestion").value]:[], status:"未踏", url, youtubeId:extractYouTubeId(url), doi, oaUrl:doi?(url.endsWith(".pdf")?url:""):oaRaw, hook3:stripCharCounts($("mHook").value.trim()||`${title} の蔵書記録。`), quote:$("mQuote").value.trim(), prereqs:$("mPrereqs").value.split(/[、,]/).map(s=>s.trim()).filter(Boolean), checkedPrereqs:[], marginalia:[], aporias:[], progress:{chapter:"",cur:0,total:100,unit:"頁",pct:0,pauseNote:""} };
    await saveWork(nw);
    ["mTitle","mAuthor","mYear","mImprint","mUrl","mOa","mHook","mQuote","mPrereqs"].forEach(id => { $(id).value = ""; });
    $("mFetchStatus").textContent = "";
    toast(`『${nw.title}』（${fmtAlt(nw.altitude)}）を収蔵しました`, 6500, { label:"地図でこの標高を見る", onClick:() => jumpToWorkOnMap(nw) });
  };

  // 2D Survey Plate PNG from ARCHIVUM (v62)
  if ($("btnArchivumSurveyPng")) {
    $("btnArchivumSurveyPng").onclick = () => {
      if (typeof exportSurveyMapCardPng === "function") exportSurveyMapCardPng($("exQuoteInput")?.value || "");
      else toast("測量図PNG書き出し機能が読み込まれていません");
    };
  }

  // Ex-Libris PNG Generation
  $("btnGenExLibris").onclick = async () => {
    $("btnGenExLibris").disabled = true;
    try {
      const cv = await drawExLibrisCanvas($("exOrient").value, $("exQuoteInput").value);
      const url = cv.toDataURL("image/png");
    $("exLibrisSlot").innerHTML = `<img class="exlibris-preview" src="${url}" alt="Ex-Libris 蔵書票プレビュー">`;
    const a = document.createElement("a"); a.href = url; a.download = `athenaeum-ex-libris-${STATE.style}-${new Date().toISOString().slice(0,10)}.png`; a.click();
      toast("蔵書票（PNG）を生成して保存しました");
    } catch { toast("蔵書票の生成に失敗しました"); }
    finally { $("btnGenExLibris").disabled = false; }
  };

  // Mini-Route URL Generation
  const updatePickCount = () => {
    const n = $("routePickList").querySelectorAll("input:checked").length;
    $("routePickCount").textContent = `${n} 件選択中（推奨 3〜10 件）`;
  };
  $("routePickList").onchange = updatePickCount;
  $("shareByQ").onchange = e => {
    const qid = e.target.value; if (!qid) return;
    const q = STATE.questions.find(x => x.id === qid);
    if (q && !$("shareRouteTitle").value.trim()) $("shareRouteTitle").value = q.title;
    let cnt = 0;
    $("routePickList").querySelectorAll("input[data-rp]").forEach(cb => {
      const hit = getWorkById(cb.dataset.rp)?.questionIds?.includes(qid);
      cb.checked = hit && cnt < 10; if (cb.checked) cnt++;
    });
    updatePickCount();
  };
  $("btnMakeRouteUrl").onclick = async () => {
    const ids = [...$("routePickList").querySelectorAll("input:checked")].map(c => c.dataset.rp).slice(0, 12);
    if (!ids.length) return toast("共有する文献を1件以上選択してください");
    const token = await encodeMiniRoute($("shareRouteTitle").value.trim() || "推薦登攀ルート", ids.map(getWorkById).filter(Boolean));
    const fullUrl = `${location.origin}${location.pathname}#route=${encodeURIComponent(token)}`;
    $("shareRouteOut").value = fullUrl; $("shareRouteOut").classList.remove("is-hidden");
    copyTextSafe(fullUrl, `推薦ルートURL（${ids.length} 件）を複写しました`);
  };

  // Storage Health & Persistence UI
  const formatBytes = b => {
    if (typeof b !== "number" || !isFinite(b)) return "計測不可";
    if (b < 1024) return `${b} B`;
    if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / 1048576).toFixed(2)} MB`;
  };
  const formatBackupAge = iso => {
    if (!iso) return { text: "未実施", stale: false };
    const diffDays = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    if (isNaN(diffDays) || diffDays < 0) return { text: "記録あり", stale: false };
    if (diffDays === 0) return { text: "本日", stale: false };
    return { text: `${diffDays}日前`, stale: diffDays >= 14 };
  };
  const updateStorageHealthUI = async () => {
    const bar = $("storageHealthBar");
    if (!bar) return;
    if (typeof getStorageHealth !== "function") {
      bar.innerHTML = `<span style="color:var(--ink-faint)">永続保護モジュール未読込</span>`;
      return;
    }
    const h = await getStorageHealth();
    const persistHtml = !h.supported
      ? `<span style="color:var(--ink-faint)">永続保護: 非対応ブラウザ</span>`
      : h.persisted
        ? `<span style="color:var(--accent);font-weight:600">✦ 永続保護: 有効</span>`
        : `<span style="color:var(--seal);font-weight:600">◇ 永続保護: 未保護</span>`;
    const usageText = h.usageBytes !== null ? `使用量: ${formatBytes(h.usageBytes)}` : "使用量: —";
    const age = formatBackupAge(h.lastBackupAt);
    const needWarn = (h.unsavedEdits >= 5) || age.stale;
    const backupHtml = needWarn
      ? `<span style="color:var(--seal)">最終控え: ${esc(age.text)}（未控え更新 ${h.unsavedEdits}件）</span>`
      : `<span>最終控え: ${esc(age.text)}${h.unsavedEdits > 0 ? `（更新 ${h.unsavedEdits}件）` : ""}</span>`;
    const btnHtml = (h.supported && !h.persisted && typeof requestStoragePersist === "function")
      ? `<button class="btn btn-sm btn-ghost" id="btnReqPersist" type="button" style="padding:3px 9px;min-height:26px;font-size:11px">永続保護を要求</button>`
      : "";
    bar.innerHTML = `<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">${persistHtml}<span>·</span><span class="numeral">${esc(usageText)}</span><span>·</span>${backupHtml}</div>${btnHtml}`;
    if ($("btnReqPersist")) {
      $("btnReqPersist").onclick = async () => {
        $("btnReqPersist").disabled = true;
        const res = await requestStoragePersist();
        toast(res.persisted ? "✦ ブラウザの書庫永続保護が有効になりました" : "ブラウザ側で自動許可されませんでした（定期的なJSON控えをおすすめします）");
        updateStorageHealthUI();
      };
    }
  };
  updateStorageHealthUI();

  // JSON Export & Import
  $("btnExportJson").onclick = () => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app:"ATHENAEUM", version:3, exportedAt:new Date().toISOString(), questions:STATE.questions, works:STATE.works, activityDates:STATE.activityDates }, null, 2)], { type:"application/json" }));
    a.download = `athenaeum-backup-${new Date().toISOString().slice(0,10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    if (typeof markBackupExported === "function") markBackupExported();
    updateStorageHealthUI();
    toast("バックアップ JSON を書き出しました");
  };
  $("btnResetStarter").onclick = async () => {
    const exKeys = new Set(STATE.works.map(w => normKey(w.title, w.author))), qIds = new Set(STATE.questions.map(q => q.id)); let aw=0, aq=0;
    for (const q of STARTER_QUESTIONS) if (!qIds.has(q.id)) { await saveQuestion({ ...q }); aq++; }
    for (const w of STARTER_WORKS) if (!exKeys.has(normKey(w.title, w.author))) { await saveWork(structuredClone(w), false); aw++; }
    toast(`初期蔵書を再統合しました（文献 +${aw} / 問い +${aq}）`); renderTabManual();
  };
  const dz = $("manualDropZone"), fi = $("importJsonInput");
  dz.onclick = () => fi.click();
  fi.onchange = e => { if (e.target.files?.[0]) importBackupFile(e.target.files[0]); fi.value = ""; };
  dz.ondragover = e => { e.preventDefault(); dz.classList.add("dragover"); };
  dz.ondragleave = () => dz.classList.remove("dragover");
  dz.ondrop = e => { e.preventDefault(); dz.classList.remove("dragover"); if (e.dataTransfer?.files?.[0]) importBackupFile(e.dataTransfer.files[0]); };
  if (window.ATH_SYNC && $("gistSyncSlot")) window.ATH_SYNC.renderSyncPanel($("gistSyncSlot"));
  updatePwaInstallUI();
}

async function importBackupFile(file) {
  try {
    const data = JSON.parse(await file.text()), inQ = Array.isArray(data.questions)?data.questions:[], inW = Array.isArray(data.works)?data.works:(Array.isArray(data)?data:[]);
    let aq=0, aw=0, uw=0; const qSet = new Set(STATE.questions.map(q => q.id));
    for (const q of inQ) if (q?.id && q.title && !qSet.has(q.id)) { await saveQuestion(q); qSet.add(q.id); aq++; }
    for (const rawW of inW) {
      if (!rawW?.title) continue;
      const w = normalizeWork({ ...rawW });
      const ex = STATE.works.find(x => x.id===w.id || normKey(x.title,x.author)===normKey(w.title,w.author));
      if (ex) { await saveWork({ ...ex, ...w, id:ex.id, marginalia:[...(ex.marginalia||[]), ...(w.marginalia||[]).filter(m=>!(ex.marginalia||[]).some(em=>em.id===m.id))], aporias:[...(ex.aporias||[]), ...(w.aporias||[]).filter(a=>!(ex.aporias||[]).some(ea=>ea.id===a.id))] }, false); uw++; }
      else { await saveWork({ ...w, id:w.id||("w-"+Date.now()+"-"+Math.random().toString(36).slice(2,5)) }, false); aw++; }
    }
    if (Array.isArray(data.activityDates)) {
      data.activityDates.forEach(d => recordActivityDate(String(d || "")));
    }
    toast(`復元完了：新規 +${aw} 件 / 更新 ${uw} 件 / 問い +${aq} 件`, 3600); switchRoom(STATE.room, false);
  } catch { toast("JSON の読み込みに失敗しました。形式をご確認ください"); }
}

