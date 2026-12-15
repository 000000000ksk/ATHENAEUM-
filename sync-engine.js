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
const TOMBSTONE_LS_KEY = "athenaeum_sync_tombstones_v1";
const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const GIST_FILENAME = "athenaeum-library.json";

function pruneTombstones(tb) {
  const cutoff = Date.now() - TOMBSTONE_TTL_MS;
  const clean = { works: {}, questions: {} };
  for (const kind of ["works", "questions"]) {
    const src = (tb && tb[kind] && typeof tb[kind] === "object") ? tb[kind] : {};
    for (const [id, iso] of Object.entries(src)) {
      const ts = Date.parse(String(iso || ""));
      if (id && !isNaN(ts) && ts >= cutoff) clean[kind][id] = new Date(ts).toISOString();
    }
  }
  return clean;
}

function loadTombstones() {
  try {
    const raw = JSON.parse(localStorage.getItem(TOMBSTONE_LS_KEY) || "null");
    return pruneTombstones(raw);
  } catch {
    return { works: {}, questions: {} };
  }
}

let TOMBSTONES = loadTombstones();

function saveTombstones(next = TOMBSTONES) {
  TOMBSTONES = pruneTombstones(next);
  try { localStorage.setItem(TOMBSTONE_LS_KEY, JSON.stringify(TOMBSTONES)); } catch {}
}

function recordTombstone(kind, id) {
  if (!id || (kind !== "works" && kind !== "questions")) return;
  TOMBSTONES[kind][String(id)] = new Date().toISOString();
  saveTombstones(TOMBSTONES);
}

function clearTombstone(kind, id) {
  if (!id || !TOMBSTONES[kind] || !TOMBSTONES[kind][String(id)]) return;
  delete TOMBSTONES[kind][String(id)];
  saveTombstones(TOMBSTONES);
}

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
  TOMBSTONES = pruneTombstones(TOMBSTONES);
  return JSON.stringify({
    app: "ATHENAEUM",
    version: 3,
    exportedAt: new Date().toISOString(),
    deviceId: CFG.deviceId,
    questions: (typeof STATE !== "undefined" && Array.isArray(STATE.questions)) ? STATE.questions : [],
    works: (typeof STATE !== "undefined" && Array.isArray(STATE.works)) ? STATE.works : [],
    activityDates: (typeof STATE !== "undefined" && Array.isArray(STATE.activityDates)) ? STATE.activityDates : [],
    deletedWorks: TOMBSTONES.works,
    deletedQuestions: TOMBSTONES.questions
  }, null, 2);
}

async function fetchRemoteGistPayload(token, gistId) {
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
  return { gist, parsed: JSON.parse(text) };
}

function isoToMs(iso) {
  const t = Date.parse(String(iso || ""));
  return isNaN(t) ? 0 : t;
}

async function mergeIncomingLibrary(data) {
  if (typeof STATE === "undefined" || typeof saveWork !== "function" || typeof saveQuestion !== "function") {
    throw new Error("書庫モジュールの初期化が完了していません");
  }
  const inQ = Array.isArray(data.questions) ? data.questions : [];
  const inW = Array.isArray(data.works) ? data.works : (Array.isArray(data) ? data : []);
  const remDelW = (data && data.deletedWorks && typeof data.deletedWorks === "object") ? data.deletedWorks : {};
  const remDelQ = (data && data.deletedQuestions && typeof data.deletedQuestions === "object") ? data.deletedQuestions : {};

  // 1. Merge remote tombstones into local tombstones (newest deletion timestamp wins)
  for (const [id, iso] of Object.entries(remDelW)) {
    if (isoToMs(iso) > isoToMs(TOMBSTONES.works[id])) TOMBSTONES.works[id] = iso;
  }
  for (const [id, iso] of Object.entries(remDelQ)) {
    if (isoToMs(iso) > isoToMs(TOMBSTONES.questions[id])) TOMBSTONES.questions[id] = iso;
  }
  saveTombstones(TOMBSTONES);

  let aq = 0, uq = 0, aw = 0, uw = 0, dw = 0, dq = 0;

  _isPulling = true;
  try {
    // 2. Apply work & question tombstones to existing local records
    for (const [id, delIso] of Object.entries(TOMBSTONES.works)) {
      const ex = STATE.works.find(x => x.id === id);
      if (ex && isoToMs(delIso) > Math.max(isoToMs(ex.updatedAt), isoToMs(ex.createdAt))) {
        if (typeof deleteWork === "function") {
          await deleteWork(id);
        } else {
          STATE.works = STATE.works.filter(x => x.id !== id);
        }
        dw++;
      }
    }
    for (const [id, delIso] of Object.entries(TOMBSTONES.questions)) {
      const exQ = STATE.questions.find(x => x.id === id);
      if (exQ && isoToMs(delIso) > Math.max(isoToMs(exQ.updatedAt), isoToMs(exQ.createdAt))) {
        if (typeof deleteQuestion === "function") {
          await deleteQuestion(id);
        } else {
          STATE.questions = STATE.questions.filter(x => x.id !== id);
          if (typeof idbDelete === "function") { try { await idbDelete("questions", id); } catch {} }
        }
        dq++;
      }
    }

    // 3. Merge incoming questions (add new + update existing if newer)
    const qMap = new Map(STATE.questions.map(q => [q.id, q]));
    for (const q of inQ) {
      if (!q?.id || !q.title) continue;
      const qTime = Math.max(isoToMs(q.updatedAt), isoToMs(q.createdAt));
      const delTime = isoToMs(TOMBSTONES.questions[q.id]);
      if (delTime && delTime >= qTime) continue;
      if (delTime && qTime > delTime) clearTombstone("questions", q.id);

      const exQ = qMap.get(q.id);
      if (!exQ) {
        await saveQuestion(q);
        qMap.set(q.id, q);
        aq++;
      } else {
        const exTime = Math.max(isoToMs(exQ.updatedAt), isoToMs(exQ.createdAt));
        const changed = (q.title !== exQ.title) || ((q.desc || "") !== (exQ.desc || "")) || ((q.domain || "") !== (exQ.domain || ""));
        if (changed && qTime > exTime) {
          const mergedQ = { ...exQ, ...q, id: exQ.id };
          await saveQuestion(mergedQ);
          qMap.set(q.id, mergedQ);
          uq++;
        }
      }
    }

    // 4. Merge incoming works (add new + field-level & marginalia/aporia union merge)
    for (const rawW of inW) {
      if (!rawW?.title) continue;
      const w = typeof normalizeWork === "function" ? normalizeWork({ ...rawW }) : { ...rawW };
      const wTime = Math.max(isoToMs(w.updatedAt), isoToMs(w.createdAt));
      const delTime = w.id ? isoToMs(TOMBSTONES.works[w.id]) : 0;
      if (delTime && delTime >= wTime) continue;
      if (delTime && wTime > delTime) clearTombstone("works", w.id);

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
  return { aq, uq, aw, uw, dw, dq };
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
    const isCreate = !(CFG.gistId || "").trim();
    let mergedBeforePush = false;

    // Pull-before-Push ガード: 他端末が先に更新していたら自動で統合してから保存（上書き消失を防止）
    if (!isCreate) {
      try {
        const { gist, parsed } = await fetchRemoteGistPayload(token, CFG.gistId.trim());
        const remoteUpd = gist?.updated_at || "";
        const localRef = CFG.lastRemoteUpdatedAt || CFG.lastSyncedAt || "";
        if (remoteUpd && (!localRef || isoToMs(remoteUpd) > isoToMs(localRef))) {
          _statusMsg = "他端末の更新を検出・自動統合中……";
          refreshPanelIfMounted();
          await mergeIncomingLibrary(parsed);
          CFG.lastRemoteUpdatedAt = remoteUpd;
          mergedBeforePush = true;
          if (typeof switchRoom === "function" && typeof STATE !== "undefined") {
            switchRoom(STATE.room, false);
          }
        }
      } catch (preErr) {
        // 404等の致命エラーのみ伝播し、一時的な解析不可時はそのまま上書き継続
        if (/HTTP (401|403|404)/.test(String(preErr?.message || ""))) throw preErr;
      }
    }

    const content = buildLibraryPayload();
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
    _statusMsg = isCreate
      ? "非公開 Gist を作成し同期しました"
      : (mergedBeforePush ? "他端末の更新を統合してクラウドへ保存しました" : "クラウドへ保存しました");
    if (!silent && typeof toast === "function") {
      toast(isCreate
        ? `☁ 非公開 Gist を作成して同期しました（ID: ${CFG.gistId.slice(0, 8)}…）`
        : (mergedBeforePush ? "☁ 他端末の更新を統合してクラウドへ保存しました" : "☁ 蔵書台帳を GitHub Gist へ保存しました"));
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
    const { gist, parsed } = await fetchRemoteGistPayload(token, gistId);
    const { aq, uq, aw, uw, dw, dq } = await mergeIncomingLibrary(parsed);
    CFG.lastSyncedAt = new Date().toISOString();
    CFG.lastRemoteUpdatedAt = gist?.updated_at || CFG.lastSyncedAt;
    saveSyncCfg(CFG);
    const delPart = (dw + dq) > 0 ? ` / 削除${dw + dq}` : "";
    const qPart = uq > 0 ? ` / 問い+${aq}・更新${uq}` : ` / 問い+${aq}`;
    _statusMsg = `統合完了（新規+${aw} / 更新${uw}${qPart}${delPart}）`;
    if (!silent && typeof toast === "function") {
      toast(`☁ クラウド統合完了：新規 +${aw} 件 / 更新 ${uw} 件${qPart}${delPart}`, 4200);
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


// =========================================================================
// オフライン完結 QR コード生成器 (ISO/IEC 18004 / Byte Mode / EC Level L / V1-V14)
// ※ 外部APIへトークンを一切送信せず、ブラウザ内Canvasのみで描画する
// =========================================================================
const QR_GF_EXP = new Uint8Array(512);
const QR_GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    QR_GF_EXP[i] = x;
    QR_GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) QR_GF_EXP[i] = QR_GF_EXP[i - 255];
})();

function qrGfMul(a, b) {
  return (a === 0 || b === 0) ? 0 : QR_GF_EXP[QR_GF_LOG[a] + QR_GF_LOG[b]];
}

function qrRsPoly(ecLen) {
  let poly = [1];
  for (let i = 0; i < ecLen; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const root = QR_GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= qrGfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function qrRsEncode(data, ecLen) {
  const gen = qrRsPoly(ecLen);
  const res = new Uint8Array(data.length + ecLen);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const factor = res[i];
    if (factor === 0) continue;
    for (let j = 0; j < gen.length; j++) {
      res[i + j] ^= qrGfMul(gen[j], factor);
    }
  }
  return res.slice(data.length);
}

// Level L: [totalDataBytes, ecBytesPerBlock, g1Blocks, g1Data, g2Blocks, g2Data]
const QR_L_TABLE = [
  null,
  [19, 7, 1, 19, 0, 0],
  [34, 10, 1, 34, 0, 0],
  [55, 15, 1, 55, 0, 0],
  [80, 20, 1, 80, 0, 0],
  [108, 26, 1, 108, 0, 0],
  [136, 18, 2, 68, 0, 0],
  [156, 20, 2, 78, 0, 0],
  [194, 24, 2, 97, 0, 0],
  [232, 30, 2, 116, 0, 0],
  [274, 18, 2, 68, 2, 69],
  [324, 20, 4, 81, 0, 0],
  [370, 24, 2, 92, 2, 93],
  [428, 26, 4, 107, 0, 0],
  [461, 30, 3, 115, 1, 116]
];

const QR_ALIGN = [
  null,
  [], [6,18], [6,22], [6,26], [6,30], [6,34],
  [6,22,38], [6,24,42], [6,26,46], [6,28,50],
  [6,30,54], [6,32,58], [6,34,62], [6,26,46,66]
];

function qrFormatBits(mask) {
  // EC Level L = 01
  const data = (0b01 << 3) | mask;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if (rem & (1 << i)) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function qrVersionBits(ver) {
  let rem = ver << 12;
  for (let i = 17; i >= 12; i--) {
    if (rem & (1 << i)) rem ^= 0x1f25 << (i - 12);
  }
  return (ver << 12) | rem;
}

function encodeQrMatrix(text) {
  const bytes = new TextEncoder().encode(text);
  let ver = 0;
  for (let v = 1; v < QR_L_TABLE.length; v++) {
    const ccBits = v <= 9 ? 8 : 16;
    const capBits = QR_L_TABLE[v][0] * 8;
    if (4 + ccBits + bytes.length * 8 <= capBits) { ver = v; break; }
  }
  if (!ver) throw new Error("QRデータ容量の上限を超えました");

  const [totalData, ecLen, g1Count, g1Len, g2Count, g2Len] = QR_L_TABLE[ver];
  const bits = [];
  const pushBits = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };

  // Mode: Byte (0100)
  pushBits(0b0100, 4);
  pushBits(bytes.length, ver <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = totalData * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const pads = [0xec, 0x11];
  let pi = 0;
  while (bits.length < maxBits) { pushBits(pads[pi++ & 1], 8); }

  const dataBytes = new Uint8Array(totalData);
  for (let i = 0; i < totalData; i++) {
    let v = 0;
    for (let b = 0; b < 8; b++) v = (v << 1) | bits[i * 8 + b];
    dataBytes[i] = v;
  }

  // Split blocks & RS encode
  const dBlocks = [];
  const eBlocks = [];
  let off = 0;
  for (let i = 0; i < g1Count; i++) {
    const blk = dataBytes.slice(off, off + g1Len); off += g1Len;
    dBlocks.push(blk); eBlocks.push(qrRsEncode(blk, ecLen));
  }
  for (let i = 0; i < g2Count; i++) {
    const blk = dataBytes.slice(off, off + g2Len); off += g2Len;
    dBlocks.push(blk); eBlocks.push(qrRsEncode(blk, ecLen));
  }

  const codewords = [];
  const maxD = Math.max(g1Len, g2Len);
  for (let i = 0; i < maxD; i++) {
    for (const blk of dBlocks) if (i < blk.length) codewords.push(blk[i]);
  }
  for (let i = 0; i < ecLen; i++) {
    for (const blk of eBlocks) codewords.push(blk[i]);
  }

  const size = ver * 4 + 17;
  const base = Array.from({ length: size }, () => new Uint8Array(size));
  const isFn = Array.from({ length: size }, () => new Uint8Array(size));
  const setFn = (r, c, dark) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    base[r][c] = dark ? 1 : 0;
    isFn[r][c] = 1;
  };

  // Finder patterns + separators
  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr, c = c0 + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inOuter && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFn(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFn(6, i, (i & 1) === 0);
    setFn(i, 6, (i & 1) === 0);
  }

  // Alignment patterns
  const centers = QR_ALIGN[ver];
  for (const r0 of centers) {
    for (const c0 of centers) {
      if ((r0 <= 8 && c0 <= 8) || (r0 <= 8 && c0 >= size - 9) || (r0 >= size - 9 && c0 <= 8)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          setFn(r0 + dr, c0 + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  // Reserve format info + dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) { setFn(8, i, 0); setFn(i, 8, 0); }
  }
  for (let i = 0; i < 8; i++) {
    setFn(8, size - 1 - i, 0);
    setFn(size - 1 - i, 8, 0);
  }
  setFn(size - 8, 8, 1);

  // Version info (V >= 7)
  if (ver >= 7) {
    const vb = qrVersionBits(ver);
    for (let i = 0; i < 18; i++) {
      const bit = (vb >>> i) & 1;
      const r = Math.floor(i / 3), c = size - 11 + (i % 3);
      setFn(r, c, bit);
      setFn(c, r, bit);
    }
  }

  // Place data bits in zigzag
  const bitStream = [];
  for (const cw of codewords) {
    for (let b = 7; b >= 0; b--) bitStream.push((cw >>> b) & 1);
  }
  let bi = 0;
  let up = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const r = up ? (size - 1 - step) : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!isFn[r][c]) {
          base[r][c] = bi < bitStream.length ? bitStream[bi++] : 0;
        }
      }
    }
    up = !up;
  }

  const maskFns = [
    (r, c) => ((r + c) % 2) === 0,
    (r, c) => (r % 2) === 0,
    (r, c) => (c % 3) === 0,
    (r, c) => ((r + c) % 3) === 0,
    (r, c) => ((Math.floor(r / 2) + Math.floor(c / 3)) % 2) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) === 0,
    (r, c) => ((((r * c) % 2) + ((r * c) % 3)) % 2) === 0,
    (r, c) => ((((r + c) % 2) + ((r * c) % 3)) % 2) === 0
  ];

  const applyFormat = (mat, m) => {
    const fb = qrFormatBits(m);
    for (let i = 0; i <= 5; i++) mat[8][i] = (fb >>> (14 - i)) & 1;
    mat[8][7] = (fb >>> 8) & 1;
    mat[8][8] = (fb >>> 7) & 1;
    mat[7][8] = (fb >>> 6) & 1;
    for (let i = 9; i < 15; i++) mat[14 - i][8] = (fb >>> (14 - i)) & 1;
    for (let i = 0; i < 8; i++) mat[8][size - 1 - i] = (fb >>> i) & 1;
    for (let i = 0; i < 7; i++) mat[size - 1 - i][8] = (fb >>> (14 - i)) & 1;
  };

  const penalty = (mat) => {
    let score = 0;
    for (let r = 0; r < size; r++) {
      let run = 1;
      for (let c = 1; c < size; c++) {
        if (mat[r][c] === mat[r][c - 1]) { run++; if (run === 5) score += 3; else if (run > 5) score += 1; }
        else run = 1;
      }
    }
    for (let c = 0; c < size; c++) {
      let run = 1;
      for (let r = 1; r < size; r++) {
        if (mat[r][c] === mat[r - 1][c]) { run++; if (run === 5) score += 3; else if (run > 5) score += 1; }
        else run = 1;
      }
    }
    let darkCount = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (mat[r][c]) darkCount++;
        if (r + 1 < size && c + 1 < size) {
          const v = mat[r][c];
          if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) score += 3;
        }
      }
    }
    const pct = Math.abs(Math.round((darkCount * 100) / (size * size)) - 50);
    score += Math.floor(pct / 5) * 10;
    return score;
  };

  let bestMat = null;
  let bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    const fn = maskFns[m];
    const mat = Array.from({ length: size }, (_, r) => {
      const row = new Uint8Array(size);
      for (let c = 0; c < size; c++) row[c] = isFn[r][c] ? base[r][c] : (base[r][c] ^ (fn(r, c) ? 1 : 0));
      return row;
    });
    applyFormat(mat, m);
    const s = penalty(mat);
    if (s < bestScore) { bestScore = s; bestMat = mat; }
  }
  return bestMat;
}

function drawQrToCanvas(canvas, text, targetPx = 220) {
  const mat = encodeQrMatrix(text);
  const n = mat.length;
  const quiet = 4;
  const total = n + quiet * 2;
  const scale = Math.max(3, Math.floor(targetPx / total));
  const px = total * scale;
  canvas.width = px;
  canvas.height = px;
  canvas.style.width = `${Math.min(240, px)}px`;
  canvas.style.height = `${Math.min(240, px)}px`;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, px, px);
  ctx.fillStyle = "#111111";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (mat[r][c]) ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
    }
  }
}

// =========================================================================
// スマホ連携 QR URL 生成・受信（#athsync= フラグメント経由でサーバー非送信）
// =========================================================================
function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(b64u) {
  const pad = b64u.length % 4 === 0 ? "" : "=".repeat(4 - (b64u.length % 4));
  const bin = atob(b64u.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function buildPairingUrl() {
  const token = (CFG.token || "").trim();
  const gistId = (CFG.gistId || "").trim();
  if (!token || !gistId) return "";
  const payload = toBase64Url(`${token}|${gistId}|${CFG.autoSync ? "1" : "0"}`);
  const base = `${location.origin}${location.pathname}`;
  return `${base}#athsync=${payload}`;
}

let _pendingPairedPull = false;
function consumePairingHash() {
  try {
    const hash = location.hash || "";
    const m = hash.match(/athsync=([A-Za-z0-9_-]+)/);
    if (!m) return false;
    // トークンを含むフラグメントをアドレスバー・履歴から即座に消去
    try { history.replaceState(null, "", location.pathname + location.search); } catch {}
    const decoded = fromBase64Url(m[1]);
    const parts = decoded.split("|");
    if (parts.length < 2 || !parts[0] || !parts[1]) return false;
    CFG.token = parts[0].trim();
    CFG.gistId = parts[1].trim();
    if (parts[2] === "1") CFG.autoSync = true;
    else if (parts[2] === "0") CFG.autoSync = false;
    saveSyncCfg(CFG);
    _statusMsg = "スマホ連携を受信しました";
    _pendingPairedPull = true;
    return true;
  } catch {
    return false;
  }
}

// スクリプト読込直後にURLフラグメントを回収・消去
consumePairingHash();

let _qrVisible = false;
let _qrHideTimer = null;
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
        ${(hasToken && hasGist) ? `<button class="btn btn-sm btn-ghost" id="btnToggleSyncQr" type="button">${_qrVisible ? "✕ 連携QRを閉じる" : "⊞ スマホ連携QRを表示"}</button>` : ""}
        ${_statusMsg ? `<span style="font-size:11.5px;color:var(--accent)">${escHtml(_statusMsg)}</span>` : ""}
      </div>
      ${(_qrVisible && hasToken && hasGist) ? `
      <div id="syncQrBox" style="margin-top:4px;padding:12px;border:1px dashed var(--rule-strong);border-radius:var(--radius-sm,4px);background:var(--folio);display:flex;gap:14px;align-items:center;flex-wrap:wrap">
        <div style="padding:6px;background:#ffffff;border-radius:4px;line-height:0;box-shadow:0 1px 4px rgba(0,0,0,.15)">
          <canvas id="syncQrCanvas" aria-label="スマホ連携用QRコード"></canvas>
        </div>
        <div style="flex:1;min-width:200px;display:flex;flex-direction:column;gap:6px;font-size:11.5px;color:var(--ink-soft);line-height:1.6">
          <div style="color:var(--ink);font-weight:600">スマホのカメラで読み取ると自動連携します</div>
          <div>URL の <code>#athsync=</code> 経由でブラウザ内完結処理し、読み取り直後にアドレスバーから自動消去されます。外部サーバーには送信されません。</div>
          <div style="color:var(--seal)">※ Token を含むため画面共有やスクショにご注意ください（60秒後に自動で閉じます）。</div>
          <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:2px">
            <button class="btn btn-sm btn-ghost" id="btnCopyPairingUrl" type="button">連携URLを複写</button>
            <button class="btn btn-sm btn-ghost" id="btnCloseSyncQr" type="button">閉じる</button>
          </div>
        </div>
      </div>` : ""}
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

  const btnQr = container.querySelector("#btnToggleSyncQr");
  if (btnQr) btnQr.onclick = () => {
    readInputs();
    _qrVisible = !_qrVisible;
    clearTimeout(_qrHideTimer);
    if (_qrVisible) {
      _qrHideTimer = setTimeout(() => { _qrVisible = false; refreshPanelIfMounted(); }, 60000);
    }
    renderSyncPanel(container);
  };
  const btnCloseQr = container.querySelector("#btnCloseSyncQr");
  if (btnCloseQr) btnCloseQr.onclick = () => {
    _qrVisible = false;
    clearTimeout(_qrHideTimer);
    renderSyncPanel(container);
  };
  const btnCopyUrl = container.querySelector("#btnCopyPairingUrl");
  if (btnCopyUrl) btnCopyUrl.onclick = () => {
    const url = buildPairingUrl();
    if (url && typeof copyTextSafe === "function") copyTextSafe(url, "スマホ連携URLをコピーしました（取扱注意）");
  };
  const qrCanvas = container.querySelector("#syncQrCanvas");
  if (_qrVisible && qrCanvas) {
    try {
      const url = buildPairingUrl();
      if (url) drawQrToCanvas(qrCanvas, url, 220);
    } catch (e) {
      _statusMsg = "QR生成エラー: " + (e?.message || "URLが長すぎます");
    }
  }
}

// 既存の saveWork / saveQuestion / deleteWork / deleteQuestion を非破壊ラップして自動同期＆削除記録を接続
function hookPersistenceForAutoSync() {
  ["saveWork", "saveQuestion", "deleteWork", "deleteQuestion"].forEach(fnName => {
    const orig = window[fnName];
    if (typeof orig !== "function" || orig.__athSyncWrapped) return;
    const wrapped = async function (...args) {
      const res = await orig.apply(this, args);
      if (!_isPulling) {
        if (fnName === "deleteWork" && args[0]) recordTombstone("works", typeof args[0] === "object" ? args[0].id : args[0]);
        else if (fnName === "deleteQuestion" && args[0]) recordTombstone("questions", typeof args[0] === "object" ? args[0].id : args[0]);
        else if (fnName === "saveWork" && args[0]?.id) clearTombstone("works", args[0].id);
        else if (fnName === "saveQuestion" && args[0]?.id) clearTombstone("questions", args[0].id);
      }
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
    if (_pendingPairedPull) {
      _pendingPairedPull = false;
      refreshPanelIfMounted();
      if (typeof toast === "function") toast("☁ スマホ連携を受信しました。クラウドから蔵書を取り込みます……", 4500);
      pullFromGist();
    } else {
      checkRemoteUpdate();
    }
  }, 2000);
});

window.ATH_SYNC = {
  getConfig: () => CFG,
  saveConfig: saveSyncCfg,
  pushToGist,
  pullFromGist,
  checkRemoteUpdate,
  scheduleAutoPush,
  renderSyncPanel,
  buildPairingUrl,
  consumePairingHash
};
})();
