/**
 * @file js/services/ai-router.js
 * @role window.ATH_AI へ委譲する統一AIルーター（hasAI / callAI / callGemini）
 * @depends state-utils.js (STATE, stripCharCounts), engines/ai-engine.js (ATH_AI)
 * @provides hasAI, callAI, callGemini
 * @do-not-break 関数名（hasAI, callAI, callGemini）
 */
"use strict";

/* === 6. MULTI-AI UNIFIED ROUTER (OpenRouter / OpenAI / Local LLM / Gemini / Claude) === */
function _sanitizeFallbackKey(v) {
  return String(v || "")
    .replace(/[\u0000-\u001F\u007F\u00A0\u200B-\u200D\uFEFF\u3000\s]+/g, "")
    .trim();
}
function _isMobileFallback() {
  try {
    return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || "") || window.innerWidth <= 640;
  } catch {
    return false;
  }
}

function hasAI() {
  if (window.ATH_AI) return window.ATH_AI.hasAnyProvider();
  return Boolean(_sanitizeFallbackKey(STATE.geminiKey));
}
async function callAI(prompt, opts = {}) {
  if (window.ATH_AI) return await window.ATH_AI.callAI(prompt, opts);
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new Error("オフライン状態です。通信環境を確認してください");
  }
  const key = _sanitizeFallbackKey(STATE.geminiKey);
  if (!key) return null;
  if (/[^\x21-\x7E]/.test(key)) {
    throw new Error("APIキーに全角文字や不可視文字が混入しています。キーを再入力してください");
  }
  const strictPrompt = `${prompt}\n\n【厳守事項】文字数表記（例：(250字)や(200文字)など）は本文の末尾にも途中にも一切出力しないでください。絵文字も使わないでください。`;
  const models = [STATE.geminiModel, "gemini-flash-latest", "gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-2.5-flash-lite"].filter((v, i, a) => v && a.indexOf(v) === i);
  const timeoutMs = _isMobileFallback() ? 38000 : 22000;
  let lastErr = "";
  for (const m of models) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(key)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: strictPrompt }] }], generationConfig: { temperature: 0.7 } }),
        signal: ctrl.signal
      }).finally(() => clearTimeout(timer));
      if (!res.ok) { lastErr = `${m}: HTTP ${res.status}`; continue; }
      const raw = ((await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
      if (raw) return stripCharCounts(raw);
    } catch (e) {
      lastErr = e?.name === "AbortError" ? "タイムアウト（応答遅延）" : (e?.message || "通信エラー");
    }
  }
  throw new Error(lastErr || "AI APIへの接続に失敗しました");
}
async function callGemini(prompt, opts = {}) {
  return await callAI(prompt, opts);
}
