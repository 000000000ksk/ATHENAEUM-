/**
 * @file js/services/ai-router.js
 * @role window.ATH_AI へ委譲する統一AIルーター（hasAI / callAI / callGemini）
 * @depends state-utils.js (STATE, stripCharCounts), engines/ai-engine.js (ATH_AI)
 * @provides hasAI, callAI, callGemini
 * @do-not-break 関数名（hasAI, callAI, callGemini）
 */
"use strict";

/* === 6. MULTI-AI UNIFIED ROUTER (OpenRouter / OpenAI / Local LLM / Gemini / Claude) === */
function hasAI() {
  if (window.ATH_AI) return window.ATH_AI.hasAnyProvider();
  return Boolean(STATE.geminiKey && STATE.geminiKey.trim());
}
async function callAI(prompt, opts = {}) {
  if (window.ATH_AI) return await window.ATH_AI.callAI(prompt, opts);
  const key = STATE.geminiKey.trim(); if (!key) return null;
  const strictPrompt = `${prompt}\n\n【厳守事項】文字数表記（例：(250字)や(200文字)など）は本文の末尾にも途中にも一切出力しないでください。絵文字も使わないでください。`;
  const models = [STATE.geminiModel,"gemini-2.5-flash","gemini-2.5-flash-lite","gemini-2.0-flash"].filter((v,i,a) => v && !/3\.5/.test(v) && a.indexOf(v)===i);
  let lastErr = "";
  for (const m of models) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(key)}`, {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({ contents:[{ parts:[{ text:strictPrompt }] }], generationConfig:{ temperature:0.7 } })
      });
      if (!res.ok) { lastErr = `${m}: HTTP ${res.status}`; continue; }
      const raw = ((await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
      if (raw) return stripCharCounts(raw);
    } catch (e) { lastErr = e.message; }
  }
  throw new Error(lastErr || "AI APIへの接続に失敗しました");
}
async function callGemini(prompt, opts = {}) {
  return await callAI(prompt, opts);
}

