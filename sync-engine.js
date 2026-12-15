/**
 * @file js/engines/sync-engine.js
 * @role GitHub Gist を使った蔵書JSON（athenaeum-library.json）端末間クラウド同期エンジン
 * @isolated true（独立IIFE）
 * @provides window.ATH_SYNC
 * @storage athenaeum_gist_sync_v1
 * @do-not-break window.ATH_SYNC の公開API（pushToGist, pullFromGist, renderSyncPanel, checkRemoteUpdate）
 */
(() => {
"use strict";

const SYNC_LS_KEY = "athenaeum_gist_sync_v1";
const GIST_FILENAME = "athenaeum-library.json";

let _autoTimer = null;
let _isBusy = false;
let _isPulling = false;
let _statusMsg = "";

function genDeviceId() {
  return "dev-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
}

function loadSyncCfg() {
  const def = {
    token: "",
    gistId: "",
    autoSync: false,
    lastSyncedAt: "",
    lastRemoteUpdatedAt: "",
    deviceId: genDeviceId()
  };
  try {
    const raw = JSON.parse(localStorage.getItem(SYNC_LS_KEY) || "null");
    if (raw && typeof raw === "object") {
      return { ...def, ...raw, deviceId: raw.deviceId || def.deviceId };
    }
  } catch {}
  return def;
}

let CFG = loadSyncCfg();

function saveSyncCfg(next = CFG) {
  CFG = next;
  try { localStorage.setItem(SYNC_LS_KEY, JSON.stringify(CFG)); } catch {}
}

function escHtml(s) {
  return String(s || "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
}

function fmtSyncTime(iso) {
  if (!iso) return "未同期";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "記録あり";
    return d.toLocaleString("ja-JP", { month:"numeric", day:"numeric", hour:"2-digit", minute:"2-digit" });
  } catch {
    return "記録あり";
  }
}

function gistHeaders(token) {
  return {
    "Accept": "application/vnd.github+json",
    "Authorization": `Bearer ${token}`,
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": "2022-11-28"
  };
}

async function fetchWithTimeout(url, opts = {}, ms = 18000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

function buildLibraryPayload() {
  return JSON.stringify({
    app: "ATHENAEUM",
    version: 3,
    exportedAt: new Date().toISOString(),
    deviceId: CFG.deviceId,
    questions: (typeof STATE !== "undefined" && Array.isArray(STATE.questions)) ? STATE.questions : [],
    works: (typeof STATE !== "undefined" && Array.isArray(STATE.works)) ? STATE.works : [],
    activityDates: (typeof STATE !== "undefined" && Array.isArray(STATE.activityDates)) ? STATE.activityDates : []
  }, null, 2);
}

async function mergeIncomingLibrary(data) {
  if (typeof STATE === "undefined" || typeof saveWork !== "function" || typeof saveQuestion !== "function") {
    throw new Error("書庫モジュールの初期化が完了していません");
  }
  const inQ = Array.isArray(data.questions) ? data.questions : [];
  const inW = Array.isArray(data.works) ? data.works : (Array.isArray(data) ? data : []);
  let aq = 0, aw = 0, uw = 0;
  const qSet = new Set(STATE.questions.map(q => q.id));

  _isPulling = true;
  try {
    for (const q of inQ) {
      if (q?.id && q.title && !qSet.has(q.id)) {
        await saveQuestion(q);
        qSet.add(q.id);
        aq++;
      }
    }
    for (const rawW of inW) {
      if (!rawW?.title) continue;
      const w = typeof normalizeWork === "function" ? normalizeWork({ ...rawW }) : { ...rawW };
      const ex = STATE.works.find(x => x.id === w.id || (typeof normKey === "function" && normKey(x.title, x.author) === normKey(w.title, w.author)));
      if (ex) {
        const mergedMarg = [...(ex.marginalia || [])];
        for (const m of (w.marginalia || [])) {
          if (!mergedMarg.some(em => em.id === m.id || (em.text === m.text && em.loc === m.loc))) mergedMarg.push(m);
        }
        const mergedAp = [...(ex.aporias || [])];
        for (const a of (w.aporias || [])) {
          if (!mergedAp.some(ea => ea.id === a.id || ea.text === a.text)) mergedAp.push(a);
        }
        const exTime = String(ex.updatedAt || "");
        const inTime = String(w.updatedAt || "");
        const base = inTime >= exTime ? { ...ex, ...w, id: ex.id } : { ...w, ...ex, id: ex.id };
        base.marginalia = mergedMarg;
        base.aporias = mergedAp;
        base.questionIds = [...new Set([...(ex.questionIds || []), ...(w.questionIds || [])])];
        await saveWork(base, false);
        uw++;
      } else {
        await saveWork({ ...w, id: w.id || ("w-" + Date.now() + "-" + Math.random().toString(36).slice(2, 5)) }, false);
        aw++;
      }
    }
    if (Array.isArray(data.activityDates) && typeof recordActivityDate === "function") {
      data.activityDates.forEach(d => recordActivityDate(String(d || "")));
    }
  } finally {
    _isPulling = false;
  }
  return { aq, aw, uw };
}

async function pushToGist({ silent = false } = {}) {
  if (_isBusy) return false;
  const token = (CFG.token || "").trim();
  if (!token) {
    if (!silent && typeof toast === "function") toast("先に GitHub Token（gist権限）を入力して保存してください");
    return false;
  }
  _isBusy = true;
  _statusMsg = "クラウドへ保存中……";
  refreshPanelIfMounted();
  try {
    const content = buildLibraryPayload();
    const isCreate = !(CFG.gistId || "").trim();
    const url = isCreate
      ? "https://api.github.com/gists"
      : `https://api.github.com/gists/${encodeURIComponent(CFG.gistId.trim())}`;
    const body = isCreate
      ? { description: "ATHENAEUM Library Sync (Private)", public: false, files: { [GIST_FILENAME]: { content } } }
      : { files: { [GIST_FILENAME]: { content } } };

    const res = await fetchWithTimeout(url, {
      method: isCreate ? "POST" : "PATCH",
      headers: gistHeaders(token),
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try { const j = await res.json(); if (j?.message) msg += ` (${j.message})`; } catch {}
      throw new Error(msg);
    }
    const data = await res.json();
    if (data?.id) CFG.gistId = data.id;
    CFG.lastSyncedAt = new Date().toISOString();
    CFG.lastRemoteUpdatedAt = data?.updated_at || CFG.lastSyncedAt;
    saveSyncCfg(CFG);
    if (typeof markBackupExported === "function") markBackupExported();
    _statusMsg = isCreate ? "非公開 Gist を作成し同期しました" : "クラウドへ保存しました";
    if (!silent && typeof toast === "function") {
      toast(isCreate ? `☁ 非公開 Gist を作成して同期しました（ID: ${CFG.gistId.slice(0, 8)}…）` : "☁ 蔵書台帳を GitHub Gist へ保存しました");
    }
    return true;
  } catch (e) {
    _statusMsg = `保存エラー: ${e.message || "通信失敗"}`;
    if (!silent && typeof toast === "function") toast(`クラウド保存に失敗しました：${e.message || "通信エラー"}`);
    return false;
  } finally {
    _isBusy = false;
    refreshPanelIfMounted();
  }
}

async function pullFromGist({ silent = false } = {}) {
  if (_isBusy) return false;
  const token = (CFG.token || "").trim();
  const gistId = (CFG.gistId || "").trim();
  if (!token || !gistId) {
    if (!silent && typeof toast === "function") toast("GitHub Token と Gist ID を入力してください");
    return false;
  }
  _isBusy = true;
  _statusMsg = "クラウドから取得中……";
  refreshPanelIfMounted();
  try {
    const res = await fetchWithTimeout(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
      method: "GET",
      headers: gistHeaders(token)
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try { const j = await res.json(); if (j?.message) msg += ` (${j.message})`; } catch {}
      throw new Error(msg);
    }
    const gist = await res.json();
    const fileObj = gist?.files?.[GIST_FILENAME] || Object.values(gist?.files || {}).find(f => /\.json$/i.test(f?.filename || ""));
    if (!fileObj) throw new Error("Gist 内に蔵書 JSON ファイルが見つかりません");

    let text = fileObj.content || "";
    if (fileObj.truncated && fileObj.raw_url) {
      const rRaw = await fetchWithTimeout(fileObj.raw_url, {}, 18000);
      if (!rRaw.ok) throw new Error(`RAW 取得失敗 (HTTP ${rRaw.status})`);
      text = await rRaw.text();
    }
    const parsed = JSON.parse(text);
    const { aq, aw, uw } = await mergeIncomingLibrary(parsed);
    CFG.lastSyncedAt = new Date().toISOString();
    CFG.lastRemoteUpdatedAt = gist?.updated_at || CFG.lastSyncedAt;
    saveSyncCfg(CFG);
    _statusMsg = `統合完了（新規+${aw} / 更新${uw} / 問い+${aq}）`;
    if (!silent && typeof toast === "function") {
      toast(`☁ クラウド統合完了：新規 +${aw} 件 / 更新 ${uw} 件 / 問い +${aq} 件`, 4200);
    }
    if (typeof switchRoom === "function" && typeof STATE !== "undefined") {
      switchRoom(STATE.room, false);
    }
    return true;
  } catch (e) {
    _statusMsg = `取得エラー: ${e.message || "通信失敗"}`;
    if (!silent && typeof toast === "function") toast(`クラウド取得に失敗しました：${e.message || "通信エラー"}`);
    return false;
  } finally {
    _isBusy = false;
    refreshPanelIfMounted();
  }
}

async function checkRemoteUpdate() {
  const token = (CFG.token || "").trim();
  const gistId = (CFG.gistId || "").trim();
  if (!token || !gistId || !navigator.onLine) return;
  try {
    const res = await fetchWithTimeout(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
      method: "GET",
      headers: gistHeaders(token)
    }, 10000);
    if (!res.ok) return;
    const gist = await res.json();
    const remoteAt = gist?.updated_at || "";
    if (remoteAt && (!CFG.lastRemoteUpdatedAt || new Date(remoteAt).getTime() > new Date(CFG.lastRemoteUpdatedAt).getTime() + 2000)) {
      if (typeof toast === "function") {
        toast("☁ クラウド（GitHub Gist）に新しい蔵書データがあります", 15000, {
          label: "今すぐ取り込む",
          onClick: () => pullFromGist()
        });
      }
    }
  } catch {}
}

function scheduleAutoPush() {
  if (_isPulling || !CFG.autoSync || !(CFG.token || "").trim() || !navigator.onLine) return;
  clearTimeout(_autoTimer);
  _autoTimer = setTimeout(() => {
    pushToGist({ silent: true });
  }, 30000);
}

let _mountedContainer = null;
function refreshPanelIfMounted() {
  if (_mountedContainer && document.body.contains(_mountedContainer)) {
    renderSyncPanel(_mountedContainer);
  }
}

function renderSyncPanel(container) {
  if (!container) return;
  _mountedContainer = container;
  const hasToken = Boolean((CFG.token || "").trim());
  const hasGist = Boolean((CFG.gistId || "").trim());
  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:8px;padding:11px 13px;border:1px solid var(--rule-strong);border-radius:var(--radius-sm,4px);background:var(--desk)">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:11.5px;color:var(--ink-soft)">
        <span>非公開 Gist（<code>${GIST_FILENAME}</code>）で PC・スマホ間の蔵書 JSON を同期します。</span>
        <span class="numeral" style="color:var(--gold)">最終同期: ${escHtml(fmtSyncTime(CFG.lastSyncedAt))}</span>
      </div>
      <div class="split-2" style="gap:8px">
        <div>
          <div style="font-size:11px;color:var(--gold);margin-bottom:3px">GitHub Personal Access Token（<code>gist</code> 権限のみ）</div>
          <input type="password" id="syncGistToken" value="${escHtml(CFG.token)}" placeholder="ghp_... または github_pat_..." autocomplete="off" style="font-size:12px;padding:6px 9px">
        </div>
        <div>
          <div style="font-size:11px;color:var(--gold);margin-bottom:3px">Gist ID（空欄なら初回保存時に非公開Gistを自動作成）</div>
          <div class="input-row">
            <input type="text" id="syncGistId" value="${escHtml(CFG.gistId)}" placeholder="自動作成 または 既存Gist IDを貼付" style="font-size:12px;padding:6px 9px">
            ${hasGist ? `<button class="btn btn-sm btn-ghost" id="btnCopyGistId" type="button" style="padding:4px 8px;font-size:11px">複写</button>` : ""}
          </div>
        </div>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:12px">
        <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;color:var(--ink-soft)">
          <input type="checkbox" id="syncAutoChk" ${CFG.autoSync ? "checked" : ""} style="width:14px;height:14px;accent-color:var(--accent)">
          <span>蔵書・傍注の変更から30秒後に自動保存（Auto-Push）</span>
        </label>
        <a class="ext-link" href="https://github.com/settings/tokens/new?scopes=gist&description=ATHENAEUM%20Sync" target="_blank" rel="noopener noreferrer">Token発行頁 ↗</a>
      </div>
      <div style="display:flex;gap:7px;flex-wrap:wrap;align-items:center">
        <button class="btn btn-sm" id="btnSaveSyncCfg" type="button">設定を保存</button>
        <button class="btn btn-sm btn-accent" id="btnSyncPush" type="button" ${_isBusy ? "disabled" : ""}>${hasGist ? "↑ クラウドへ保存 (Push)" : "↑ 非公開Gistを作成して保存"}</button>
        <button class="btn btn-sm btn-ghost" id="btnSyncPull" type="button" ${(!hasToken || !hasGist || _isBusy) ? "disabled" : ""}>↓ クラウドから安全統合 (Pull)</button>
        ${_statusMsg ? `<span style="font-size:11.5px;color:var(--accent)">${escHtml(_statusMsg)}</span>` : ""}
      </div>
    </div>`;

  const readInputs = () => {
    CFG.token = (container.querySelector("#syncGistToken")?.value || "").trim();
    CFG.gistId = (container.querySelector("#syncGistId")?.value || "").trim();
    CFG.autoSync = Boolean(container.querySelector("#syncAutoChk")?.checked);
    saveSyncCfg(CFG);
  };

  const btnSave = container.querySelector("#btnSaveSyncCfg");
  if (btnSave) btnSave.onclick = () => {
    readInputs();
    _statusMsg = "同期設定を保存しました";
    renderSyncPanel(container);
    if (typeof toast === "function") toast("GitHub Gist 同期設定を保存しました");
  };
  const btnCopy = container.querySelector("#btnCopyGistId");
  if (btnCopy) btnCopy.onclick = () => {
    if (typeof copyTextSafe === "function") copyTextSafe(CFG.gistId, "Gist ID をコピーしました（2台目の端末へ貼り付けてください）");
  };
  const btnPush = container.querySelector("#btnSyncPush");
  if (btnPush) btnPush.onclick = () => { readInputs(); pushToGist(); };
  const btnPull = container.querySelector("#btnSyncPull");
  if (btnPull) btnPull.onclick = () => { readInputs(); pullFromGist(); };
}

// 既存の saveWork / saveQuestion / deleteWork を非破壊ラップして自動同期トリガーを接続
function hookPersistenceForAutoSync() {
  ["saveWork", "saveQuestion", "deleteWork"].forEach(fnName => {
    const orig = window[fnName];
    if (typeof orig !== "function" || orig.__athSyncWrapped) return;
    const wrapped = async function (...args) {
      const res = await orig.apply(this, args);
      scheduleAutoPush();
      return res;
    };
    wrapped.__athSyncWrapped = true;
    window[fnName] = wrapped;
  });
}

window.addEventListener("DOMContentLoaded", () => {
  setTimeout(() => {
    hookPersistenceForAutoSync();
    checkRemoteUpdate();
  }, 2600);
});

window.ATH_SYNC = {
  getConfig: () => CFG,
  saveConfig: saveSyncCfg,
  pushToGist,
  pullFromGist,
  checkRemoteUpdate,
  scheduleAutoPush,
  renderSyncPanel
};
})();
