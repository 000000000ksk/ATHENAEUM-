/**
 * @file js/engines/ai-engine.js
 * @role マルチAI優先フォールバックルーター（OpenRouter/OpenAI/Local/Gemini/Claude）＋NDL/arXiv/Perplexity/Tavily＋装丁編纂UI
 * @isolated true（独立IIFE）
 * @provides window.ATH_AI
 * @storage athenaeum_ai_cfg_v1, athenaeum_gkey_v5, athenaeum_gmodel_v5
 * @do-not-break window.ATH_AI の公開メソッド名（callAI, hasAnyProvider, enrichWorkEditorial, renderSettingsPanel 等）
 */
/* ============================================================================
   ATHENAEUM MULTI-AI & STABLE SEARCH ENGINE (athenaeum-ai.js)
   - Multi-provider LLM router with priority fallback:
     OpenRouter / OpenAI (+Compatible) / Local LLM (Ollama/LM Studio) / Gemini / Claude
   - Stable timeout (AbortController), exponential backoff retry (429/500/503),
     strict error classification, diagnostic log & connection tester
   - Mobile resilience: API key sanitization, adaptive timeouts, auto-save on blur/change
   - Additional scholarly & web search adapters: NDL Search, arXiv (via OpenAlex),
     Perplexity Sonar, Tavily Search
   - Editorial Enricher for Japanese summaries, jaSubtitle & iconic quote / core thesis
   ============================================================================ */
(() => {
"use strict";

const CFG_KEY = "athenaeum_ai_cfg_v1";
const LEGACY_GKEY = "athenaeum_gkey_v5";
const LEGACY_GMODEL = "athenaeum_gmodel_v5";

const DEFAULT_PRIORITY = ["openrouter", "openai", "local", "gemini", "claude"];

const PROVIDER_META = {
  openrouter: {
    name: "OpenRouter（推奨・最安定）",
    badge: "CORS最安定・多社横断",
    hint: "1つのAPIキーで Claude / GPT / Gemini / Perplexity Sonar / DeepSeek をブラウザから安定利用できます。",
    keyPlaceholder: "sk-or-v1-...",
    presets: [
      { id: "anthropic/claude-3.7-sonnet", label: "Claude 3.7 Sonnet（高品質）" },
      { id: "openai/gpt-4.1-mini", label: "GPT-4.1 mini（高速・安定）" },
      { id: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash（バランス）" },
      { id: "perplexity/sonar", label: "Perplexity Sonar（Web検索内蔵）" },
      { id: "deepseek/deepseek-chat-v3-0324", label: "DeepSeek V3（低コスト）" }
    ]
  },
  openai: {
    name: "OpenAI API / 互換エンドポイント",
    badge: "GPT / Groq / DeepSeek等",
    hint: "ベースURLを変更すると Groq・Mistral・DeepSeek・Cloudflareプロキシ等のOpenAI互換APIも利用できます。",
    keyPlaceholder: "sk-...",
    presets: [
      { id: "gpt-4.1-mini", label: "gpt-4.1-mini（推奨）" },
      { id: "gpt-4o-mini", label: "gpt-4o-mini（安定・低コスト）" },
      { id: "gpt-4.1", label: "gpt-4.1（高精度）" }
    ]
  },
  local: {
    name: "Local LLM（Ollama / LM Studio）",
    badge: "完全無料・ローカル完結",
    hint: "接続拒否時は Ollama 起動前に環境変数 OLLAMA_ORIGINS=* を設定して再起動してください（LM StudioはCORS許可をON）。",
    keyPlaceholder: "不要（認証付きローカルプロキシ時のみ入力）",
    presets: [
      { id: "gemma3:12b", label: "gemma3:12b（Ollama）" },
      { id: "qwen2.5:14b", label: "qwen2.5:14b（日本語強・Ollama）" },
      { id: "llama3.1:8b", label: "llama3.1:8b（軽量）" }
    ]
  },
  gemini: {
    name: "Google Gemini API（自動モデル解決対応）",
    badge: "無料枠あり・モデル自動検出",
    hint: "「モデル一覧を取得」でキーから利用可能モデルを直接取得できます。404時も利用可能モデルへ自動切替します。",
    keyPlaceholder: "AIzaSy...",
    presets: [
      { id: "gemini-flash-latest", label: "gemini-flash-latest（推奨・最新自動追従）" },
      { id: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite（高速・省コスト）" },
      { id: "gemini-3.8-flash", label: "gemini-3.8-flash（高精度Flash）" },
      { id: "gemini-2.5-flash-lite", label: "gemini-2.5-flash-lite（互換・軽量）" }
    ]
  },
  claude: {
    name: "Anthropic Claude API（直接接続）",
    badge: "ブラウザ直接ヘッダー対応",
    hint: "ブラウザCORSやアカウント設定で遮断された場合は自動で次順位プロバイダー（OpenRouter等）へフォールバックします。",
    keyPlaceholder: "sk-ant-...",
    presets: [
      { id: "claude-sonnet-4-20250514", label: "Claude Sonnet 4（高精度）" },
      { id: "claude-3-5-haiku-20241022", label: "Claude 3.5 Haiku（高速）" }
    ]
  }
};

function sanitizeApiKey(v) {
  return String(v || "")
    .replace(/[\u0000-\u001F\u007F\u00A0\u200B-\u200D\uFEFF\u3000\s]+/g, "")
    .trim();
}

function hasNonAscii(v) {
  return /[^\x21-\x7E]/.test(String(v || ""));
}

function isMobileEnv() {
  try {
    return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || "") || window.innerWidth <= 640;
  } catch {
    return false;
  }
}

function defaultConfig() {
  const legacyKey = sanitizeApiKey(localStorage.getItem(LEGACY_GKEY) || "");
  let legacyModel = (localStorage.getItem(LEGACY_GMODEL) || "gemini-flash-latest").trim();
  return {
    priority: [...DEFAULT_PRIORITY],
    providers: {
      openrouter: { enabled: true, key: "", model: "openai/gpt-4.1-mini", customModel: "" },
      openai: { enabled: true, key: "", model: "gpt-4.1-mini", customModel: "", baseUrl: "https://api.openai.com/v1/chat/completions" },
      local: { enabled: false, key: "", model: "qwen2.5:14b", customModel: "", baseUrl: "http://localhost:11434/v1/chat/completions" },
      gemini: { enabled: true, key: legacyKey, model: legacyModel, customModel: "", grounding: false },
      claude: { enabled: true, key: "", model: "claude-sonnet-4-20250514", customModel: "" }
    },
    searchApis: {
      perplexityKey: "",
      perplexityModel: "sonar",
      tavilyKey: ""
    }
  };
}

let CONFIG = loadConfig();
const DIAG_LOG = [];
const PROVIDER_STATUS = {};

function pushDiag(level, msg) {
  const ts = new Date().toLocaleTimeString("ja-JP", { hour12: false });
  DIAG_LOG.unshift(`[${ts}] [${level}] ${msg}`);
  if (DIAG_LOG.length > 40) DIAG_LOG.length = 40;
  const el = document.getElementById("aiDiagLog");
  if (el) el.textContent = DIAG_LOG.join("\n");
}

function loadConfig() {
  const base = defaultConfig();
  try {
    const raw = JSON.parse(localStorage.getItem(CFG_KEY) || "null");
    if (raw && typeof raw === "object") {
      if (Array.isArray(raw.priority)) {
        const clean = raw.priority.filter(id => DEFAULT_PRIORITY.includes(id));
        DEFAULT_PRIORITY.forEach(id => { if (!clean.includes(id)) clean.push(id); });
        base.priority = clean;
      }
      if (raw.providers && typeof raw.providers === "object") {
        for (const id of DEFAULT_PRIORITY) {
          if (raw.providers[id]) base.providers[id] = { ...base.providers[id], ...raw.providers[id] };
        }
      }
      if (raw.searchApis && typeof raw.searchApis === "object") {
        base.searchApis = { ...base.searchApis, ...raw.searchApis };
      }
    }
  } catch {}
  // Sanitize all loaded keys
  for (const id of DEFAULT_PRIORITY) {
    if (base.providers[id]) {
      base.providers[id].key = sanitizeApiKey(base.providers[id].key);
      if (base.providers[id].customModel) base.providers[id].customModel = String(base.providers[id].customModel).trim();
      if (base.providers[id].baseUrl) base.providers[id].baseUrl = String(base.providers[id].baseUrl).trim();
    }
  }
  base.searchApis.perplexityKey = sanitizeApiKey(base.searchApis.perplexityKey);
  base.searchApis.tavilyKey = sanitizeApiKey(base.searchApis.tavilyKey);
  // Migrate deprecated 2.0/2.5 defaults only if empty
  if (!base.providers.gemini.model) base.providers.gemini.model = "gemini-flash-latest";
  // Sync legacy key if new gemini key is empty
  const lg = sanitizeApiKey(localStorage.getItem(LEGACY_GKEY) || "");
  if (!base.providers.gemini.key && lg) base.providers.gemini.key = lg;
  return base;
}

function saveConfig(nextCfg = CONFIG) {
  for (const id of DEFAULT_PRIORITY) {
    if (nextCfg.providers?.[id]) {
      nextCfg.providers[id].key = sanitizeApiKey(nextCfg.providers[id].key);
    }
  }
  if (nextCfg.searchApis) {
    nextCfg.searchApis.perplexityKey = sanitizeApiKey(nextCfg.searchApis.perplexityKey);
    nextCfg.searchApis.tavilyKey = sanitizeApiKey(nextCfg.searchApis.tavilyKey);
  }
  CONFIG = nextCfg;
  try { localStorage.setItem(CFG_KEY, JSON.stringify(CONFIG)); } catch {}
  try {
    localStorage.setItem(LEGACY_GKEY, sanitizeApiKey(CONFIG.providers.gemini.key));
    localStorage.setItem(LEGACY_GMODEL, (CONFIG.providers.gemini.customModel || CONFIG.providers.gemini.model || "gemini-2.5-flash").trim());
  } catch {}
}

function isProviderReady(id) {
  const p = CONFIG.providers[id];
  if (!p || !p.enabled) return false;
  if (id === "local") return Boolean((p.baseUrl || "").trim() && (p.customModel || p.model || "").trim());
  return Boolean(sanitizeApiKey(p.key));
}

function getActiveProviders() {
  return CONFIG.priority.filter(isProviderReady);
}

function hasAnyProvider() {
  return getActiveProviders().length > 0;
}

function hasSearchProvider() {
  return Boolean(sanitizeApiKey(CONFIG.searchApis?.perplexityKey) || sanitizeApiKey(CONFIG.searchApis?.tavilyKey));
}

function stripCharCounts(t) {
  return String(t || "")
    .replace(/[（(]\s*(?:約\s*)?\d+\s*(?:文)?字(?:前後|程度|以内)?\s*[）)]/g, "")
    .replace(/\s+$/g, "")
    .trim();
}

function classifyError(err, status = 0, providerId = "") {
  const msg = String(err?.message || err || "");
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { code: "OFFLINE", retryable: false, message: "オフライン状態です。通信環境を確認してください" };
  }
  if (/ISO-8859-1|INVALID_KEY_CHARS/i.test(msg) || err?.code === "INVALID_KEY_CHARS") {
    return { code: "AUTH", retryable: false, message: "APIキーに全角文字や不可視文字が混入しています。キーを再入力してください" };
  }
  if (err?.name === "AbortError" || /timeout|aborted/i.test(msg)) {
    return { code: "TIMEOUT", retryable: true, message: "タイムアウト（応答遅延）— 回線状態を確認し再試行または別プロバイダーへ切替" };
  }
  if (status === 401 || status === 403) {
    return { code: "AUTH", retryable: false, message: `認証エラー（HTTP ${status}）— APIキーまたは利用権限を確認してください` };
  }
  if (status === 404) {
    return { code: "NOT_FOUND", retryable: false, message: "モデル名不正または未提供（HTTP 404）— モデル選択を見直してください" };
  }
  if (status === 429) {
    return { code: "RATE_LIMIT", retryable: true, message: "レート制限（HTTP 429）— 待機後に自動リトライします" };
  }
  if (status === 500 || status === 502 || status === 503 || status === 504) {
    return { code: "SERVER", retryable: true, message: `サーバー一時障害（HTTP ${status}）` };
  }
  if (/Failed to fetch|NetworkError|CORS|Load failed|TypeError/i.test(msg)) {
    if (providerId === "local") {
      const localUrl = String(CONFIG.providers?.local?.baseUrl || "");
      if (typeof location !== "undefined" && location.protocol === "https:" && /^http:\/\//i.test(localUrl)) {
        return { code: "CORS_LOCAL", retryable: false, message: "HTTPSページからローカルHTTPへの接続はスマホ/ブラウザで遮断されます" };
      }
      return { code: "CORS_LOCAL", retryable: false, message: "ローカルLLM接続不可（起動状態と OLLAMA_ORIGINS=* / CORS許可を確認）" };
    }
    if (providerId === "claude") {
      return { code: "CORS", retryable: false, message: "CORS/ネットワーク遮断（Claude直接接続が制限されたため次順位へフォールバック）" };
    }
    if (/Load failed/i.test(msg)) {
      return { code: "NETWORK_CORS", retryable: true, message: "通信が中断されました（Safari/モバイル回線の遮断またはタイムアウト）" };
    }
    return { code: "NETWORK_CORS", retryable: true, message: "通信失敗またはCORS遮断（ネット接続・エンドポイントを確認）" };
  }
  return { code: "UNKNOWN", retryable: false, message: msg || "不明なエラー" };
}

async function fetchWithTimeout(url, options = {}, timeoutMs = (isMobileEnv() ? 40000 : 25000)) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callSingleProviderOnce(providerId, prompt, { expectJson = false, useSearch = false, timeoutMs = (isMobileEnv() ? 40000 : 25000) } = {}) {
  const p = CONFIG.providers[providerId];
  const model = (p.customModel || p.model || "").trim();
  const key = sanitizeApiKey(p.key);
  if (key && hasNonAscii(key)) {
    const e = new Error("INVALID_KEY_CHARS: APIキーに非ASCII文字が含まれています");
    e.code = "INVALID_KEY_CHARS";
    throw e;
  }
  const strictPrompt = `${prompt}\n\n【厳守事項】文字数表記（例：(250字)や(200文字)など）は本文の末尾にも途中にも一切出力しないでください。絵文字も使わないでください。`;
  const searchTimeout = isMobileEnv() ? 50000 : 35000;

  if (providerId === "gemini") {
    const useGrounding = Boolean(p.grounding && useSearch);
    const body = {
      contents: [{ parts: [{ text: strictPrompt }] }],
      generationConfig: { temperature: expectJson ? 0.45 : 0.7 }
    };
    // Gemini API does not allow responseMimeType=application/json together with google_search tool
    if (expectJson && !useGrounding) {
      body.generationConfig.responseMimeType = "application/json";
    }
    if (useGrounding) {
      body.tools = [{ google_search: {} }];
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    const res = await fetchWithTimeout(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }, useGrounding ? Math.max(timeoutMs, searchTimeout) : timeoutMs);
    if (!res.ok) {
      let detail = "";
      try { const j = await res.json(); detail = j?.error?.message || ""; } catch {}
      const e = new Error(detail || `HTTP ${res.status}`);
      e.httpStatus = res.status;
      throw e;
    }
    const data = await res.json();
    const text = (data?.candidates?.[0]?.content?.parts || []).map(pt => pt.text || "").join("").trim();
    if (!text) throw new Error("Gemini から空の応答が返されました");
    return stripCharCounts(text);
  }

  if (providerId === "openrouter" || providerId === "openai" || providerId === "local") {
    const url = providerId === "openrouter"
      ? "https://openrouter.ai/api/v1/chat/completions"
      : (p.baseUrl || (providerId === "local" ? "http://localhost:11434/v1/chat/completions" : "https://api.openai.com/v1/chat/completions")).trim();
    const headers = { "Content-Type": "application/json" };
    if (key) headers["Authorization"] = `Bearer ${key}`;
    if (providerId === "openrouter") {
      headers["HTTP-Referer"] = location.origin && location.origin !== "null" ? location.origin : "https://athenaeum.local";
      headers["X-Title"] = "ATHENAEUM";
    }
    const body = {
      model,
      messages: [
        { role: "system", content: "You are the chief librarian of ATHENAEUM. Respond strictly in refined Japanese unless explicitly asked for English queries. Never output character counts or emojis." },
        { role: "user", content: strictPrompt }
      ],
      temperature: expectJson ? 0.45 : 0.7
    };
    if (expectJson && providerId !== "local" && !/perplexity/i.test(model)) {
      body.response_format = { type: "json_object" };
    }
    const res = await fetchWithTimeout(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body)
    }, timeoutMs);
    if (!res.ok) {
      let detail = "";
      try { const j = await res.json(); detail = j?.error?.message || j?.message || ""; } catch {}
      const e = new Error(detail || `HTTP ${res.status}`);
      e.httpStatus = res.status;
      throw e;
    }
    const data = await res.json();
    const text = (data?.choices?.[0]?.message?.content || "").trim();
    if (!text) throw new Error(`${providerId} から空の応答が返されました`);
    return stripCharCounts(text);
  }

  if (providerId === "claude") {
    const res = await fetchWithTimeout("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true"
      },
      body: JSON.stringify({
        model,
        max_tokens: 2048,
        temperature: expectJson ? 0.45 : 0.7,
        messages: [{ role: "user", content: strictPrompt }]
      })
    }, timeoutMs);
    if (!res.ok) {
      let detail = "";
      try { const j = await res.json(); detail = j?.error?.message || ""; } catch {}
      const e = new Error(detail || `HTTP ${res.status}`);
      e.httpStatus = res.status;
      throw e;
    }
    const data = await res.json();
    const text = (data?.content || []).map(c => c.text || "").join("").trim();
    if (!text) throw new Error("Claude から空の応答が返されました");
    return stripCharCounts(text);
  }

  throw new Error(`未対応プロバイダー: ${providerId}`);
}

async function callProviderWithRetry(providerId, prompt, opts = {}) {
  const maxRetries = 2;
  let lastClassified = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const t0 = performance.now();
      const out = await callSingleProviderOnce(providerId, prompt, opts);
      const ms = Math.round(performance.now() - t0);
      PROVIDER_STATUS[providerId] = { state: "ok", ms, msg: `正常 (${ms}ms)` };
      pushDiag("OK", `${providerId} 応答成功 (${ms}ms)`);
      return out;
    } catch (err) {
      const status = Number(err?.httpStatus || 0);
      const info = classifyError(err, status, providerId);
      lastClassified = info;
      pushDiag(info.retryable && attempt < maxRetries ? "RETRY" : "ERR", `${providerId} [${info.code}] ${info.message}`);
      if (info.retryable && attempt < maxRetries) {
        const waitMs = 1200 * Math.pow(2, attempt) + Math.floor(Math.random() * 350);
        await new Promise(r => setTimeout(r, waitMs));
        continue;
      }
      PROVIDER_STATUS[providerId] = { state: "err", msg: `${info.code}: ${info.message}` };
      const wrapped = new Error(`[${providerId}/${info.code}] ${info.message}`);
      wrapped.code = info.code;
      throw wrapped;
    }
  }
  throw new Error(lastClassified?.message || `${providerId} 呼び出し失敗`);
}

let _liveGeminiModels = [];

async function fetchAvailableGeminiModels(apiKey) {
  const key = sanitizeApiKey(apiKey || CONFIG.providers.gemini.key || "");
  if (!key) return [];
  if (hasNonAscii(key)) {
    const e = new Error("INVALID_KEY_CHARS: APIキーに非ASCII文字が含まれています");
    e.code = "INVALID_KEY_CHARS";
    throw e;
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(key)}`;
  const res = await fetchWithTimeout(url, {}, isMobileEnv() ? 18000 : 12000);
  if (!res.ok) {
    let detail = "";
    try { const j = await res.json(); detail = j?.error?.message || ""; } catch {}
    const e = new Error(detail || `HTTP ${res.status}`);
    e.httpStatus = res.status;
    throw e;
  }
  const data = await res.json();
  const rows = (data?.models || []).filter(m => {
    const id = String(m.name || "").replace(/^models\//, "");
    const methods = m.supportedGenerationMethods || [];
    if (!methods.includes("generateContent")) return false;
    if (!/^gemini-/i.test(id)) return false;
    if (/(embedding|imagen|veo|tts|audio|image|robotics|computer-use|aqa|bisociat)/i.test(id)) return false;
    return true;
  }).map(m => ({
    id: String(m.name || "").replace(/^models\//, ""),
    label: m.displayName ? `${String(m.name || "").replace(/^models\//, "")}（${m.displayName}）` : String(m.name || "").replace(/^models\//, "")
  }));

  // 使いやすい順（flash-latest / 3.x flash / flash-lite / その他）に並べ替え
  const rank = id => {
    if (/^gemini-flash-latest$/i.test(id)) return 0;
    if (/^gemini-3\..*flash-lite/i.test(id)) return 1;
    if (/^gemini-3\..*flash/i.test(id)) return 2;
    if (/^gemini-2\.5-flash-lite$/i.test(id)) return 3;
    if (/flash/i.test(id) && !/preview|exp/i.test(id)) return 4;
    if (/flash/i.test(id)) return 5;
    if (!/preview|exp/i.test(id)) return 6;
    return 7;
  };
  rows.sort((a, b) => rank(a.id) - rank(b.id) || b.id.localeCompare(a.id));
  _liveGeminiModels = rows;
  return rows;
}

async function callAI(prompt, opts = {}) {
  const active = getActiveProviders();
  if (!active.length) return null;
  const mobile = isMobileEnv();
  const timeoutMs = opts.useSearch ? (mobile ? 50000 : 35000) : (mobile ? 40000 : 25000);
  const errors = [];
  for (let i = 0; i < active.length; i++) {
    const pid = active[i];
    // For Gemini, also try safe fallback models if 404/429 occurs on primary model
    try {
      return await callProviderWithRetry(pid, prompt, { ...opts, timeoutMs });
    } catch (e) {
      errors.push(e.message);
      if (pid === "gemini" && (e.code === "NOT_FOUND" || e.code === "RATE_LIMIT")) {
        const orig = CONFIG.providers.gemini.model;
        const savedCustom = CONFIG.providers.gemini.customModel;
        let liveIds = [];
        try {
          const live = await fetchAvailableGeminiModels(CONFIG.providers.gemini.key);
          liveIds = live.map(x => x.id);
          if (liveIds.length) pushDiag("INFO", `Gemini 利用可能モデル取得: ${liveIds.slice(0, 5).join(", ")}`);
        } catch {}
        const staticBackups = ["gemini-flash-latest", "gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-2.5-flash-lite"];
        const backups = [...new Set([...liveIds, ...staticBackups])].filter(m => m && m !== orig && m !== savedCustom).slice(0, 6);
        for (const bm of backups) {
          try {
            pushDiag("FALLBACK", `gemini モデル切替試行 -> ${bm}`);
            CONFIG.providers.gemini.model = bm;
            CONFIG.providers.gemini.customModel = "";
            const res = await callSingleProviderOnce("gemini", prompt, { ...opts, timeoutMs });
            if (e.code === "NOT_FOUND") {
              // 404だった場合は次回以降も安定するよう有効モデルへ自動更新
              CONFIG.providers.gemini.model = bm;
              CONFIG.providers.gemini.customModel = "";
              saveConfig(CONFIG);
              PROVIDER_STATUS.gemini = { state: "ok", msg: `${bm} へ自動切替・成功` };
              pushDiag("OK", `Gemini モデルを ${bm} へ自動更新しました`);
              return res;
            }
            PROVIDER_STATUS.gemini = { state: "warn", msg: `予備モデル ${bm} で成功` };
            return res;
          } catch {
            // 次の予備モデルへ
          } finally {
            if (e.code !== "NOT_FOUND") {
              CONFIG.providers.gemini.model = orig;
              CONFIG.providers.gemini.customModel = savedCustom;
            }
          }
        }
        CONFIG.providers.gemini.model = orig;
        CONFIG.providers.gemini.customModel = savedCustom;
      }
      if (i < active.length - 1) {
        pushDiag("FALLBACK", `${pid} 失敗のため次順位 ${active[i + 1]} へ自動切替`);
      }
    }
  }
  throw new Error(errors.join(" / "));
}

/* --- Additional Stable Search Engines (NDL Search / arXiv via OpenAlex / Perplexity / Tavily) --- */
async function searchNdlBooks(query, { limit = 5 } = {}) {
  try {
    const url = `https://ndlsearch.ndl.go.jp/api/opensearch?title=${encodeURIComponent(query)}&cnt=${limit}`;
    const r = await fetchWithTimeout(url, {}, isMobileEnv() ? 12000 : 7500);
    if (!r.ok) return [];
    const xml = await r.text();
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    const items = Array.from(doc.querySelectorAll("item"));
    return items.map(it => {
      const getT = sel => (it.querySelector(sel)?.textContent || "").trim();
      const title = getT("title");
      if (!title) return null;
      const author = getT("author") || getT("dc\\:creator") || "著者不詳";
      const pub = getT("dc\\:publisher") || "国立国会図書館";
      const link = getT("link") || "";
      const pubDate = getT("pubDate") || getT("dc\\:date") || "";
      const yMatch = pubDate.match(/\d{4}/);
      return {
        title,
        author: author.replace(/,\s*\d{4}-.*$/, "").trim(),
        year: yMatch ? yMatch[0] : "",
        imprint: pub,
        altitude: 600,
        media: "文庫・一般書",
        hook3: `国立国会図書館書誌収録（${pub}${yMatch ? ` / ${yMatch[0]}年` : ""}）。`,
        url: link,
        sourceApi: "NDL Search"
      };
    }).filter(Boolean);
  } catch {
    return [];
  }
}

async function searchArxivViaOpenAlex(enQuery, { limit = 4, minYear = 0 } = {}) {
  try {
    const filters = ["primary_location.source.id:S4306400194"];
    if (minYear > 0) filters.push(`publication_year:>${minYear - 1}`);
    const url = `https://api.openalex.org/works?search=${encodeURIComponent(enQuery)}&filter=${encodeURIComponent(filters.join(","))}&sort=cited_by_count:desc&per-page=${limit}`;
    const r = await fetchWithTimeout(url, {}, isMobileEnv() ? 14000 : 9000);
    if (!r.ok) return [];
    const rows = (await r.json()).results || [];
    return rows.filter(i => i.display_name).map(i => {
      const cites = Number(i.cited_by_count || 0);
      const oaUrl = i.best_oa_location?.pdf_url || i.best_oa_location?.landing_page_url || i.open_access?.oa_url || "";
      const doi = i.doi ? i.doi.replace(/^https?:\/\/doi\.org\//i, "") : "";
      const inv = i.abstract_inverted_index;
      let abs = "";
      if (inv && typeof inv === "object") {
        const w = [];
        for (const [k, pos] of Object.entries(inv)) for (const p of pos) if (p < 85) w[p] = k;
        abs = w.filter(Boolean).join(" ").trim();
      }
      return {
        title: i.display_name,
        author: (i.authorships || []).slice(0, 3).map(a => a.author?.display_name).filter(Boolean).join(", ") || "Researcher",
        year: String(i.publication_year || ""),
        altitude: cites > 500 ? 2250 : cites > 80 ? 2050 : 1900,
        media: "論文・一次資料",
        imprint: `arXiv · 被引用 ${cites.toLocaleString("en-US")}`,
        rawAbs: abs,
        hook3: abs ? `${abs.slice(0, 210)}……` : `arXiv 公開プレプリント（${i.publication_year || ""}年）。`,
        url: oaUrl || i.doi || i.id || "",
        doi,
        openalexId: i.id ? i.id.split("/").pop() : "",
        oaUrl,
        citations: cites,
        sourceApi: "arXiv (OpenAlex)"
      };
    });
  } catch {
    return [];
  }
}

async function searchWebWithDedicatedApi(query) {
  const pplxKey = sanitizeApiKey(CONFIG.searchApis?.perplexityKey);
  const tavilyKey = sanitizeApiKey(CONFIG.searchApis?.tavilyKey);
  const mobile = isMobileEnv();

  if (pplxKey && !hasNonAscii(pplxKey)) {
    try {
      const res = await fetchWithTimeout("https://api.perplexity.ai/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${pplxKey}` },
        body: JSON.stringify({
          model: CONFIG.searchApis.perplexityModel || "sonar",
          messages: [{
            role: "user",
            content: `主題「${query}」に関して実在する名著・学術論文・良質な講義動画/公的アーカイブを5件挙げ、純粋なJSONのみ返してください：{"results":[{"title":"書名・論文名","author":"著者","year":"刊行年","media":"文庫・一般書|専門書・教科書|論文・一次資料|学問系YouTube|学問漫画","imprint":"出版社・誌名","altitude":600,"hook3":"日本語2〜3文の格調要約","quote":"核心を示す一言","url":"実在URLまたは空文字"}]}`
          }],
          temperature: 0.2
        })
      }, mobile ? 42000 : 28000);
      if (res.ok) {
        const data = await res.json();
        const txt = data?.choices?.[0]?.message?.content || "";
        const i0 = txt.indexOf("{"), i1 = txt.lastIndexOf("}");
        if (i0 >= 0 && i1 > i0) {
          const parsed = JSON.parse(txt.slice(i0, i1 + 1));
          if (Array.isArray(parsed?.results)) {
            pushDiag("OK", `Perplexity Sonar 検索取得 (${parsed.results.length}件)`);
            return parsed.results.map(x => ({ ...x, sourceApi: "Perplexity Sonar", _score: 96 }));
          }
        }
      }
    } catch (e) {
      pushDiag("WARN", `Perplexity Sonar 検索スキップ: ${e.message}`);
    }
  }

  if (tavilyKey && !hasNonAscii(tavilyKey)) {
    try {
      const res = await fetchWithTimeout("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: tavilyKey,
          query: `${query} book OR paper OR lecture`,
          search_depth: "basic",
          max_results: 5
        })
      }, mobile ? 32000 : 20000);
      if (res.ok) {
        const data = await res.json();
        const rows = (data?.results || []).filter(r => r.title).map(r => ({
          title: r.title,
          author: (new URL(r.url).hostname || "Web Archive").replace(/^www\./, ""),
          year: "",
          media: /arxiv|doi|scholar|jstor|springer|nature|science/i.test(r.url) ? "論文・一次資料" : "大学講義・PDF",
          imprint: "Tavily Web Research",
          altitude: /arxiv|doi|nature|science/i.test(r.url) ? 1900 : 500,
          rawAbs: r.content || "",
          hook3: r.content ? stripCharCounts(r.content).slice(0, 200) : `Web学術資料（${r.title}）。`,
          url: r.url || "",
          oaUrl: /pdf|arxiv/i.test(r.url) ? r.url : "",
          sourceApi: "Tavily Search",
          _score: 82
        }));
        pushDiag("OK", `Tavily 検索取得 (${rows.length}件)`);
        return rows;
      }
    } catch (e) {
      pushDiag("WARN", `Tavily 検索スキップ: ${e.message}`);
    }
  }

  return [];
}

/* --- Specification 2: Editorial Enricher (AI + High-Grade Offline Fallback) --- */
function extractThesisSentence(rawText) {
  const cleaned = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  const sentences = cleaned.split(/(?<=[.!?。！？])\s+/).map(s => s.trim()).filter(s => s.length >= 24 && s.length <= 240);
  if (!sentences.length) return cleaned.slice(0, 140);
  const claimRe = /\b(we (show|demonstrate|propose|prove|conclude|argue|find|reveal|establish|introduce|present)|our (results|findings|analysis|model|framework)|this (paper|study|work) (shows|demonstrates|argues|proposes)|in conclusion|therefore|thus)\b|(明らか|示し|提案|論証|結論|解明|本質)/i;
  const hit = sentences.find(s => claimRe.test(s));
  if (hit) return hit;
  return sentences.length >= 2 ? sentences[sentences.length - 1] : sentences[0];
}

function buildOfflineEditorial(work, rawText, peakDisc = "学際知") {
  const isForeign = !/[ぁ-んァ-ヶ一-龠]/.test(String(work.title || ""));
  const yearStr = work.year ? `${work.year}年` : "刊行年不詳";
  const venue = work.imprint || work.media || "学術書庫";
  const oaNote = work.oaUrl ? "オープンアクセスで本文へ直接到達できる一次資料であり、" : "";
  const thesis = extractThesisSentence(rawText || work.rawAbs || work.hook3 || "");
  const isAlreadyJaHook = /[ぁ-んァ-ヶ]/.test(String(work.hook3 || "")) && String(work.hook3 || "").length >= 48 && !/……$/.test(String(work.hook3 || ""));

  let hook3 = isAlreadyJaHook ? stripCharCounts(work.hook3) : "";
  if (!hook3) {
    if (work.media === "論文・一次資料" || isForeign) {
      hook3 = `${yearStr}に「${venue}」で発表された、${peakDisc}領域の重要文献。\n${oaNote}原題『${work.title}』のもと、当該分野の理論的枠組みと実証的基盤を掘り下げている。`;
      if (thesis && /[ぁ-んァ-ヶ]/.test(thesis)) {
        hook3 += `\n核心では「${thesis.slice(0, 90)}」という視座を提示し、後続研究への座標を与える。`;
      } else {
        hook3 += `\nAI連携を設定すると、英語抄録から格調高い和文要諦と日本語副題を自動編纂できます。`;
      }
    } else {
      hook3 = `${yearStr}刊行（${venue}）の${peakDisc}文献。\n主題の骨格を明快に捉え、同標高の異分野文献と横断的に響き合う知の足掛かりとなる一冊。`;
    }
  }

  let quote = String(work.quote || "").trim();
  let quoteType = work.quoteType || "";
  if (!quote) {
    if (thesis) {
      quote = thesis.replace(/^["「『]+|["」』]+$/g, "").trim();
      quoteType = "thesis";
    } else {
      quote = `${peakDisc}の視座から『${work.title}』が切り拓く問いの核心。`;
      quoteType = "thesis";
    }
  }

  return {
    jaSubtitle: work.jaSubtitle || "",
    hook3: stripCharCounts(hook3),
    quote: stripCharCounts(quote),
    quoteType: quoteType || "thesis",
    prereqs: Array.isArray(work.prereqs) && work.prereqs.length ? work.prereqs : [`${peakDisc}の基礎概念`],
    domain: work.domain || "phil",
    altitude: Number(work.altitude) || 550,
    usedAI: false
  };
}

async function enrichWorkEditorial(work, rawText = "", { peakDisc = "学際知", extractJsonObject } = {}) {
  const fallback = buildOfflineEditorial(work, rawText, peakDisc);
  if (!hasAnyProvider()) return fallback;

  const srcText = String(rawText || work.rawAbs || work.hook3 || "").trim();
  const isForeign = !/[ぁ-んァ-ヶ一-龠]/.test(String(work.title || ""));
  const prompt = `あなたは古典図書館「ATHENAEUM」の主席司書です。
以下の文献を、既存の名著カードと遜色ない格調高い日本語の装丁テキストへ編纂し、純粋なJSONのみで出力してください（文字数表記・絵文字は一切禁止）。

【対象文献】
原題：${work.title}
著者：${work.author || "不詳"}
媒体：${work.media || "文献"} / 刊行：${work.year || "不詳"} / 掲載・出版：${work.imprint || "不詳"}
元の抄録・メモ：
${srcText || "（なし。書名・著者・学術史上の位置づけから核心を解説してください）"}

【出力JSONスキーマ】
{
  "jaSubtitle": "${isForeign ? "原題に対応する格調高い日本語副題（邦題）" : ""}",
  "hook3": "ドロップキャップに映える格調高い日本語の3行要約（2〜3文を改行で整形。なぜこの文献が知の山脈で重要か、どんな問いを拓くかを凝縮）",
  "quote": "この文献の核心を射抜く象徴的な一言（和文）。著名な古典・書籍で確定した名言がある場合は実在の一節の和訳。英語論文や専門書等で確定名言がない場合は架空の引用を捏造せず、論文の核心命題を警句的な一文に凝縮した和文にすること",
  "quoteType": "excerpt または thesis（実在の一節引用なら excerpt、核心命題の警句要約なら thesis）",
  "prereqs": ["登攀前の前提知識1", "前提知識2", "前提知識3"],
  "domain": "math|lang|phil|life|hist|art のいずれか",
  "altitude": 1950
}`;

  try {
    const raw = await callAI(prompt, { expectJson: true, useSearch: false });
    const parseFn = extractJsonObject || (s => {
      const m = String(s || "").match(/\{[\s\S]*\}/);
      return m ? JSON.parse(m[0]) : null;
    });
    const p = parseFn(raw);
    if (!p || !p.hook3) return fallback;
    const alt = Number(p.altitude);
    const validDomains = ["math", "lang", "phil", "life", "hist", "art"];
    return {
      jaSubtitle: isForeign ? stripCharCounts(p.jaSubtitle || work.jaSubtitle || "") : "",
      hook3: stripCharCounts(p.hook3),
      quote: stripCharCounts(p.quote || fallback.quote),
      quoteType: p.quoteType === "excerpt" ? "excerpt" : "thesis",
      prereqs: Array.isArray(p.prereqs) ? p.prereqs.map(stripCharCounts).filter(Boolean).slice(0, 3) : fallback.prereqs,
      domain: validDomains.includes(p.domain) ? p.domain : (work.domain || "phil"),
      altitude: (!isNaN(alt) && alt >= 150 && alt <= 2450) ? Math.round(alt / 50) * 50 : (Number(work.altitude) || 550),
      usedAI: true
    };
  } catch (e) {
    pushDiag("WARN", `装丁要約のAI編纂を見送りオフライン補完を適用: ${e.message}`);
    return fallback;
  }
}

/* --- Settings Modal UI Builder (Renders inside #aiSettingsRoot) --- */
const escapeHtmlLocal = s => String(s || "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));

function renderSettingsPanel(container, { onSaved, toast }) {
  if (!container) return;
  const activeCount = getActiveProviders().length;
  const searchCount = (CONFIG.searchApis.perplexityKey ? 1 : 0) + (CONFIG.searchApis.tavilyKey ? 1 : 0);

  const provHtml = CONFIG.priority.map((pid, idx) => {
    const meta = PROVIDER_META[pid];
    const p = CONFIG.providers[pid];
    const st = PROVIDER_STATUS[pid];
    const ledCls = st?.state === "ok" ? "ok" : st?.state === "warn" ? "warn" : st?.state === "err" ? "err" : (isProviderReady(pid) ? "warn" : "");
    const statusTxt = st?.msg || (isProviderReady(pid) ? "待機中（未テスト）" : "未設定");
    const isCustomModel = p.model === "__custom__";

    return `<div class="ai-prov-card ${isProviderReady(pid) ? "is-enabled" : ""}" data-pid="${pid}">
      <div class="ai-prov-head">
        <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:12.5px;font-weight:600">
          <input type="checkbox" data-ai-en="${pid}" ${p.enabled ? "checked" : ""} style="width:14px;height:14px;accent-color:var(--accent)">
          <span class="ai-led ${ledCls}" data-ai-led="${pid}"></span>
          <span>${idx + 1}. ${meta.name}</span>
        </label>
        <div style="display:flex;align-items:center;gap:5px">
          <span class="numeral" style="font-size:9.5px;color:var(--gold)">${meta.badge}</span>
          <span class="ai-prio-btns">
            <button type="button" class="btn btn-sm btn-ghost" data-ai-up="${pid}" ${idx === 0 ? "disabled" : ""} title="優先順位を上げる">↑</button>
            <button type="button" class="btn btn-sm btn-ghost" data-ai-down="${pid}" ${idx === CONFIG.priority.length - 1 ? "disabled" : ""} title="優先順位を下げる">↓</button>
          </span>
        </div>
      </div>
      <div style="font-size:11px;color:var(--ink-faint)">${meta.hint}</div>
      ${(pid === "openai" || pid === "local") ? `
        <input type="url" data-ai-url="${pid}" value="${String(p.baseUrl || "").replace(/"/g, "&quot;")}" placeholder="https://.../v1/chat/completions" autocapitalize="off" autocorrect="off" spellcheck="false" style="font-size:12px;padding:6px 9px">
      ` : ""}
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:6px">
        <input type="password" data-ai-key="${pid}" value="${String(p.key || "").replace(/"/g, "&quot;")}" placeholder="${meta.keyPlaceholder}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" style="font-size:12px;padding:6px 9px">
        <select data-ai-model="${pid}" style="font-size:12px;padding:6px 8px">
          ${(() => {
            const list = (pid === "gemini" && _liveGeminiModels.length)
              ? [..._liveGeminiModels, ...meta.presets.filter(pm => !_liveGeminiModels.some(lm => lm.id === pm.id))]
              : meta.presets;
            const hasCur = list.some(m => m.id === p.model);
            const curOpt = (!hasCur && p.model && p.model !== "__custom__")
              ? `<option value="${escapeHtmlLocal(p.model)}" selected>${escapeHtmlLocal(p.model)}（現在の設定）</option>`
              : "";
            return curOpt + list.map(m => `<option value="${escapeHtmlLocal(m.id)}" ${p.model === m.id ? "selected" : ""}>${escapeHtmlLocal(m.label)}</option>`).join("");
          })()}
          <option value="__custom__" ${isCustomModel ? "selected" : ""}>手動モデルIDを入力…</option>
        </select>
      </div>
      <input type="text" data-ai-cmodel="${pid}" value="${String(p.customModel || "").replace(/"/g, "&quot;")}" placeholder="任意モデルID（入力時は上の選択より優先：例 claude-3.7-sonnet / gemini-2.5-flash）" autocapitalize="off" autocorrect="off" spellcheck="false" style="font-size:11.5px;padding:5px 9px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:11px">
        ${pid === "gemini" ? `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;color:var(--ink-soft)"><input type="checkbox" data-ai-ground="gemini" ${p.grounding ? "checked" : ""} style="width:13px;height:13px;accent-color:var(--accent)"> Google Search Grounding</label><button type="button" class="btn btn-sm btn-ghost" id="btnFetchGeminiModels" style="padding:2px 8px;min-height:24px;font-size:10.5px">↻ 利用可能モデルを取得</button></div>` : `<span></span>`}
        <span class="numeral" data-ai-st="${pid}" style="color:var(--ink-faint)">${escapeHtmlLocal(statusTxt)}</span>
      </div>
    </div>`;
  }).join("");

  container.innerHTML = `<div class="ai-cfg-box">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
      <div>
        <div style="font-size:12px;color:var(--gold);font-weight:600">§ マルチAI・安定検索エンジン連携（優先順自動フォールバック）</div>
        <div style="font-size:11px;color:var(--ink-soft)">APIキー未設定でも OpenAlex / Semantic Scholar / Crossref / Open Library / Google Books / NDL / arXiv で無料動作します。</div>
      </div>
      <span class="numeral" style="font-size:10.5px;color:var(--accent)">有効AI: ${activeCount} / 検索API: ${searchCount}</span>
    </div>

    ${provHtml}

    <div class="ai-prov-card">
      <div style="font-size:12px;color:var(--gold);font-weight:600">§ 検索特化API（任意・設定時は実在文献Web確認に最優先利用）</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:6px">
        <input type="password" id="cfgPplxKey" value="${String(CONFIG.searchApis.perplexityKey || "").replace(/"/g, "&quot;")}" placeholder="Perplexity Sonar Key (pplx-...)" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" style="font-size:12px;padding:6px 9px">
        <input type="password" id="cfgTavilyKey" value="${String(CONFIG.searchApis.tavilyKey || "").replace(/"/g, "&quot;")}" placeholder="Tavily Search Key (tvly-...)" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" style="font-size:12px;padding:6px 9px">
      </div>
    </div>

    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <button class="btn btn-accent btn-sm" id="btnSaveMultiAi" type="button">✦ AI・検索設定を保存</button>
      <button class="btn btn-sm" id="btnTestMultiAi" type="button">⚡ 接続テスト（疎通・速度・JSON検証）</button>
    </div>
    <div id="aiDiagLog" class="ai-diag-log">${DIAG_LOG.length ? escapeHtmlLocal(DIAG_LOG.join("\n")) : "診断ログ：未実行（「⚡ 接続テスト」またはAI実行時に結果が表示されます）"}</div>
  </div>`;

  const collectFromDom = () => {
    for (const pid of DEFAULT_PRIORITY) {
      const p = CONFIG.providers[pid];
      const enEl = container.querySelector(`[data-ai-en="${pid}"]`);
      const keyEl = container.querySelector(`[data-ai-key="${pid}"]`);
      const modEl = container.querySelector(`[data-ai-model="${pid}"]`);
      const cmodEl = container.querySelector(`[data-ai-cmodel="${pid}"]`);
      const urlEl = container.querySelector(`[data-ai-url="${pid}"]`);
      const grEl = container.querySelector(`[data-ai-ground="${pid}"]`);
      if (enEl) p.enabled = enEl.checked;
      if (keyEl) {
        const cleanKey = sanitizeApiKey(keyEl.value);
        if (keyEl.value !== cleanKey) keyEl.value = cleanKey;
        p.key = cleanKey;
      }
      if (modEl) p.model = modEl.value;
      if (cmodEl) p.customModel = cmodEl.value.trim();
      if (urlEl) p.baseUrl = urlEl.value.trim();
      if (grEl) p.grounding = grEl.checked;
    }
    const pplxEl = container.querySelector("#cfgPplxKey");
    const tavilyEl = container.querySelector("#cfgTavilyKey");
    if (pplxEl) {
      const cleanPplx = sanitizeApiKey(pplxEl.value);
      if (pplxEl.value !== cleanPplx) pplxEl.value = cleanPplx;
      CONFIG.searchApis.perplexityKey = cleanPplx;
    }
    if (tavilyEl) {
      const cleanTavily = sanitizeApiKey(tavilyEl.value);
      if (tavilyEl.value !== cleanTavily) tavilyEl.value = cleanTavily;
      CONFIG.searchApis.tavilyKey = cleanTavily;
    }
    saveConfig(CONFIG);
    if (onSaved) onSaved(CONFIG);
  };

  // Auto-save on change / blur so mobile users never lose entered keys when closing the modal
  container.querySelectorAll("input, select").forEach(el => {
    el.addEventListener("change", collectFromDom);
    if (el.tagName === "INPUT" && el.type !== "checkbox") {
      el.addEventListener("blur", collectFromDom);
    }
  });

  container.querySelectorAll("[data-ai-up]").forEach(b => {
    b.onclick = () => {
      collectFromDom();
      const pid = b.dataset.aiUp, i = CONFIG.priority.indexOf(pid);
      if (i > 0) {
        [CONFIG.priority[i - 1], CONFIG.priority[i]] = [CONFIG.priority[i], CONFIG.priority[i - 1]];
        saveConfig(CONFIG);
        renderSettingsPanel(container, { onSaved, toast });
      }
    };
  });
  container.querySelectorAll("[data-ai-down]").forEach(b => {
    b.onclick = () => {
      collectFromDom();
      const pid = b.dataset.aiDown, i = CONFIG.priority.indexOf(pid);
      if (i >= 0 && i < CONFIG.priority.length - 1) {
        [CONFIG.priority[i + 1], CONFIG.priority[i]] = [CONFIG.priority[i], CONFIG.priority[i + 1]];
        saveConfig(CONFIG);
        renderSettingsPanel(container, { onSaved, toast });
      }
    };
  });

  const btnSave = container.querySelector("#btnSaveMultiAi");
  if (btnSave) btnSave.onclick = () => {
    collectFromDom();
    renderSettingsPanel(container, { onSaved, toast });
    if (toast) toast(`AI連携設定を保存しました（有効プロバイダー ${getActiveProviders().length} 件）`);
  };

  const btnFetchModels = container.querySelector("#btnFetchGeminiModels");
  if (btnFetchModels) btnFetchModels.onclick = async () => {
    collectFromDom();
    if (!CONFIG.providers.gemini.key) {
      if (toast) toast("先に Gemini API キーを入力してください");
      return;
    }
    btnFetchModels.disabled = true;
    btnFetchModels.textContent = "取得中……";
    try {
      const models = await fetchAvailableGeminiModels(CONFIG.providers.gemini.key);
      if (!models.length) {
        pushDiag("WARN", "利用可能な Gemini テキストモデルが見つかりませんでした");
        if (toast) toast("利用可能なモデルが見つかりませんでした");
      } else {
        if (!models.some(m => m.id === CONFIG.providers.gemini.model)) {
          CONFIG.providers.gemini.model = models[0].id;
          CONFIG.providers.gemini.customModel = "";
          saveConfig(CONFIG);
        }
        pushDiag("OK", `Gemini 利用可能モデル ${models.length} 件を取得（推奨: ${models[0].id}）`);
        if (toast) toast(`✦ 利用可能モデルを ${models.length} 件取得しました（${models[0].id}）`);
        renderSettingsPanel(container, { onSaved, toast });
        return;
      }
    } catch (err) {
      const info = classifyError(err, Number(err?.httpStatus || 0), "gemini");
      pushDiag("FAIL", `モデル一覧取得失敗: ${info.message}`);
      if (toast) toast(`モデル一覧の取得に失敗しました：${info.message}`);
    }
    btnFetchModels.disabled = false;
    btnFetchModels.textContent = "↻ 利用可能モデルを取得";
  };

  const btnTest = container.querySelector("#btnTestMultiAi");
  if (btnTest) btnTest.onclick = async () => {
    collectFromDom();
    const active = getActiveProviders();
    if (!active.length) {
      pushDiag("WARN", "有効なAIプロバイダーが設定されていません（キーを入力しチェックを入れてください）");
      if (toast) toast("テスト対象のAIプロバイダーを設定してください");
      return;
    }
    btnTest.disabled = true;
    btnTest.textContent = "⚡ 接続・JSON検証中……";
    const testTimeoutMs = isMobileEnv() ? 28000 : 18000;
    pushDiag("TEST", `優先順テスト開始：${active.join(" → ")}（timeout=${testTimeoutMs}ms）`);
    let okCnt = 0;
    for (const pid of active) {
      const stEl = container.querySelector(`[data-ai-st="${pid}"]`);
      const ledEl = container.querySelector(`[data-ai-led="${pid}"]`);
      if (stEl) stEl.textContent = "検証中……";
      try {
        const t0 = performance.now();
        const raw = await callSingleProviderOnce(pid, '次のJSONのみ返してください：{"status":"ok","motto":"知は光なり"}', { expectJson: true, timeoutMs: testTimeoutMs });
        const ms = Math.round(performance.now() - t0);
        const hasJson = /"status"\s*:\s*"ok"/i.test(raw);
        PROVIDER_STATUS[pid] = { state: hasJson ? "ok" : "warn", ms, msg: hasJson ? `正常・JSON検証済 (${ms}ms)` : `疎通OK・JSON非厳格 (${ms}ms)` };
        if (ledEl) { ledEl.className = `ai-led ${hasJson ? "ok" : "warn"}`; }
        if (stEl) stEl.textContent = PROVIDER_STATUS[pid].msg;
        pushDiag("PASS", `${pid}: ${PROVIDER_STATUS[pid].msg}`);
        okCnt++;
      } catch (err) {
        let info = classifyError(err, Number(err?.httpStatus || 0), pid);
        if (pid === "gemini" && info.code === "NOT_FOUND") {
          pushDiag("FALLBACK", "Gemini 404検知：APIから利用可能モデルを自動取得して再検証します……");
          try {
            const live = await fetchAvailableGeminiModels(CONFIG.providers.gemini.key);
            const candidates = [...new Set([...live.map(x => x.id), "gemini-flash-latest", "gemini-3.5-flash-lite", "gemini-3.8-flash"])].slice(0, 5);
            let recovered = false;
            for (const cand of candidates) {
              try {
                CONFIG.providers.gemini.model = cand;
                CONFIG.providers.gemini.customModel = "";
                const t1 = performance.now();
                const raw2 = await callSingleProviderOnce("gemini", '次のJSONのみ返してください：{"status":"ok","motto":"知は光なり"}', { expectJson: true, timeoutMs: testTimeoutMs });
                const ms2 = Math.round(performance.now() - t1);
                const hasJson2 = /"status"\s*:\s*"ok"/i.test(raw2);
                saveConfig(CONFIG);
                PROVIDER_STATUS.gemini = { state: hasJson2 ? "ok" : "warn", ms: ms2, msg: `${cand} へ自動切替・疎通OK (${ms2}ms)` };
                if (ledEl) ledEl.className = `ai-led ${hasJson2 ? "ok" : "warn"}`;
                if (stEl) stEl.textContent = PROVIDER_STATUS.gemini.msg;
                pushDiag("PASS", `gemini: ${PROVIDER_STATUS.gemini.msg}`);
                okCnt++;
                recovered = true;
                break;
              } catch {}
            }
            if (recovered) {
              const sel = container.querySelector('[data-ai-model="gemini"]');
              if (sel) {
                if (![...sel.options].some(o => o.value === CONFIG.providers.gemini.model)) {
                  const opt = document.createElement("option");
                  opt.value = CONFIG.providers.gemini.model;
                  opt.textContent = `${CONFIG.providers.gemini.model}（自動検出）`;
                  sel.insertBefore(opt, sel.firstChild);
                }
                sel.value = CONFIG.providers.gemini.model;
              }
              continue;
            }
          } catch {}
        }
        PROVIDER_STATUS[pid] = { state: "err", msg: `${info.code}: ${info.message}` };
        if (ledEl) ledEl.className = "ai-led err";
        if (stEl) stEl.textContent = PROVIDER_STATUS[pid].msg;
        pushDiag("FAIL", `${pid}: ${PROVIDER_STATUS[pid].msg}`);
      }
    }
    btnTest.disabled = false;
    btnTest.textContent = "⚡ 接続テスト（疎通・速度・JSON検証）";
    if (toast) toast(`接続テスト完了：${okCnt} / ${active.length} プロバイダー正常`);
  };
}

window.ATH_AI = {
  getConfig: () => CONFIG,
  saveConfig,
  hasAnyProvider,
  hasSearchProvider,
  getActiveProviders,
  callAI,
  fetchAvailableGeminiModels,
  searchNdlBooks,
  searchArxivViaOpenAlex,
  searchWebWithDedicatedApi,
  enrichWorkEditorial,
  buildOfflineEditorial,
  renderSettingsPanel,
  pushDiag
};
})();
