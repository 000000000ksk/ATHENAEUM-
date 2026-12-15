/**
 * @file art-engine.js
 * @role 手続き型紙質感タイル生成・高密度数理図版エンジン（16種・3種版画仕上げ）・PD図版・一次史料碑文・視覚設定UI
 * @isolated true（独立IIFE）
 * @provides window.ATH_ART
 * @storage athenaeum_visual_cfg_v1, athenaeum_custom_art_v1
 * @do-not-break window.ATH_ART の公開メソッド名（applyMaterialTexture, buildFolioArtLayerHtml, getStyleInscriptions, renderVisualSettingsPanel）
 */
/* ============================================================================
   ATHENAEUM ART, MATERIAL TEXTURES, MATHEMATICAL MONOGRAPH PLATES & INSCRIPTIONS
   - Procedural seamless material texture generator (Kozo Washi, Laid Parchment,
     Alabaster, Obsidian Velvet, Matte Paper, Industrial Film, Halftone, Stone)
   - 16 High-Density Monograph-Grade Mathematical Plates (2x HiDPI):
     1. Lorenz Strange Attractor (24k-step log-density + divergent x(t) inset)
     2. Kerr Black Hole & Null Geodesics (Binet RK4 + V_eff(r) inset)
     3. Flamm's Paraboloid (Schwarzschild spatial curvature embedding)
     4. Feigenbaum Bifurcation Cascade + synchronized Lyapunov exponent λ(r)
     5. Clifford Invariant Measure (75k-step stipple + marginal histograms)
     6. Nonlinear Phase Portrait (Duffing / Van der Pol + nullclines)
     7. Riemann Zeta Critical Strip Contours & Critical Line Trajectory
     8. Chladni Acoustic Nodal Resonance with Sand Stippling
     9. Hopf Fibration (S³ → S² Stereographic Villarceau Tori)
    10. Poincaré Hyperbolic Disk & Orthogonal Geodesics
    11. Multi-Source Quantum Wave Interference & 1D Intensity Profile
    12. Julia Set Equipotentials & Fractal Escape Frontier
    13. Restricted Three-Body Roche Potential & Lagrange Points L1..L5
    14. Wasan Sangaku Apollonian Gasket (Descartes Circle Theorem)
    15. Turing Reaction-Diffusion Morphogenesis (Gray-Scott Mezzotint)
    16. Hydrogen Quantum Orbital Cloud (|ψ_nlm|² Stipple + Radial P(r) inset)
   - 3 Print Finishes: Copperplate Etching, Coarse Lithograph/Mezzotint, Washi Ink
   - Theme-synchronized ink rendering with LRU cache & paper-bite micro-grain
   - Public-domain monochrome/high-key imagery + coordinate overlays
   - Deepened primary-source inscriptions across all 18 architectural styles
   ============================================================================ */
(() => {
"use strict";

const VIS_CFG_KEY = "athenaeum_visual_cfg_v1";
const CUSTOM_IMG_KEY = "athenaeum_custom_art_v1";

const MATH_MODEL_CATALOG = [
  { id: "auto",         label: "意匠・分野に調和（自動・全22種）" },
  { id: "all-cycle",    label: "全22種を多様に巡回" },
  { id: "lorenz",       label: "カオス理論：ローレンツ・アトラクタと時系列乖離" },
  { id: "blackhole",    label: "相対論：カー・ブラックホールと重力レンズ" },
  { id: "flamm",        label: "一般相対論：フラムの回転放物面（時空曲率）" },
  { id: "bifurcation",  label: "カオス分岐：ファイゲンバウム分岐図とリアプノフ指数" },
  { id: "clifford",     label: "カオス点描：クリフォード不変測度と周辺分布" },
  { id: "snowflake",    label: "自然結晶：雪の樹枝状六花（ケプラー六角雪）" },
  { id: "zeta",         label: "解析数論：リーマンゼータ臨界帯と非自明零点" },
  { id: "galaxy",       label: "天体自然：渦巻銀河と対数螺旋星雲" },
  { id: "hopf",         label: "位相幾何：ホプフ束（S³ → S²）立体射影" },
  { id: "poincare",     label: "双曲幾何：ポアンカレ円板と直交測地線" },
  { id: "interference", label: "波動量子：多波源干渉縞と強度断面" },
  { id: "phyllotaxis",  label: "植物幾何：黄金角葉序螺旋（137.5°・21×34）" },
  { id: "nautilus",     label: "生物幾何：オウムガイの等角螺旋と隔壁" },
  { id: "apollonian",   label: "和算算額：アポロニウスの接円群" },
  { id: "radiolaria",   label: "自然博物：ヘッケル放散虫の珪酸骨格" },
  { id: "orbital",      label: "量子力学：水素原子軌道確率密度雲" },
  { id: "venus",        label: "天体共鳴：金星と地球の会合周期五芒星ロゼット" },
  { id: "gumowski",     label: "離散力学：グモウスキー・ミラの写像（五翼アトラクタ）" },
  { id: "chladni",      label: "音響幾何：クラドニ固有振動ノード図形" },
  { id: "harmonograph", label: "調和振動：減衰二軸ハーモノグラフ銅版網" },
  { id: "astrolabe_rete", label: "古天球儀：立体射影アストロラーベ星盤と黄道圏" },
  { id: "portolan",     label: "大航海海図：ポルトラノ32方位風配図と航程線網" }
];
const MATH_MODEL_IDS = MATH_MODEL_CATALOG.slice(2).map(m => m.id);

const MATH_FINISH_CATALOG = [
  { id: "etching",   label: "銅版細密（専門書エッチング・標準）" },
  { id: "litho",     label: "粗目石版（ドライポイント・メゾチント粒子）" },
  { id: "woodblock", label: "和紙墨摺（楮繊維抜け・古版画風）" }
];

function escAttr(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function loadVisCfg() {
  const def = { photoOverlay: true, intensity: 1.0, mathOverlay: true, mathModel: "auto", mathFinish: "etching" };
  try {
    const raw = JSON.parse(localStorage.getItem(VIS_CFG_KEY) || "null");
    if (raw && typeof raw === "object") {
      const m = typeof raw.mathModel === "string" && MATH_MODEL_CATALOG.some(x => x.id === raw.mathModel)
        ? raw.mathModel : "auto";
      const f = typeof raw.mathFinish === "string" && MATH_FINISH_CATALOG.some(x => x.id === raw.mathFinish)
        ? raw.mathFinish : "etching";
      return {
        photoOverlay: raw.photoOverlay !== false,
        mathOverlay: raw.mathOverlay !== false,
        intensity: Math.max(0.35, Math.min(2.2, Number(raw.intensity) || 1.0)),
        mathModel: m,
        mathFinish: f
      };
    }
  } catch {}
  return def;
}
let VIS_CFG = loadVisCfg();
function saveVisCfg() {
  try { localStorage.setItem(VIS_CFG_KEY, JSON.stringify(VIS_CFG)); } catch {}
  document.documentElement.style.setProperty("--ath-intensity-scale", String(VIS_CFG.intensity));
}
document.documentElement.style.setProperty("--ath-intensity-scale", String(VIS_CFG.intensity));

function getCustomArtDataUrl() {
  try { return localStorage.getItem(CUSTOM_IMG_KEY) || ""; } catch { return ""; }
}

function hashSeed(str) {
  let h = 2166136261;
  const s = String(str || "athenaeum");
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0);
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return function() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ============================================================================
   0. THEME-AWARE INK PALETTE EXTRACTION
   ============================================================================ */
function parseColorRgb(raw, fb) {
  const s = String(raw || "").trim();
  if (!s) return fb;
  if (s.startsWith("#")) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      return [parseInt(hex[0] + hex[0], 16), parseInt(hex[1] + hex[1], 16), parseInt(hex[2] + hex[2], 16)];
    }
    if (hex.length >= 6) {
      return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
    }
  }
  const m = s.match(/rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)/i);
  if (m) return [Math.round(Number(m[1])), Math.round(Number(m[2])), Math.round(Number(m[3]))];
  return fb;
}
function rgba(rgb, a) {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}
function getThemeInkPalette() {
  const cs = document.body ? getComputedStyle(document.body) : null;
  const g = name => cs ? cs.getPropertyValue(name) : "";
  const folio = parseColorRgb(g("--folio"), [244, 240, 230]);
  const lum = (0.299 * folio[0] + 0.587 * folio[1] + 0.114 * folio[2]) / 255;
  const isDark = lum < 0.45;
  const ink = parseColorRgb(g("--ink"), isDark ? [235, 229, 214] : [30, 28, 25]);
  const inkSoft = parseColorRgb(g("--ink-soft"), isDark ? [195, 186, 165] : [82, 75, 64]);
  const inkFaint = parseColorRgb(g("--ink-faint"), isDark ? [133, 149, 169] : [130, 121, 106]);
  const accent = parseColorRgb(g("--accent"), isDark ? [100, 181, 186] : [30, 58, 95]);
  const gold = parseColorRgb(g("--gold"), isDark ? [213, 180, 112] : [164, 127, 66]);
  const seal = parseColorRgb(g("--seal"), isDark ? [212, 113, 96] : [140, 45, 35]);
  const sig = `${isDark ? "D" : "L"}_${ink.join(",")}_${accent.join(",")}_${gold.join(",")}_${seal.join(",")}`;
  return { isDark, folio, ink, inkSoft, inkFaint, accent, gold, seal, sig };
}

/* ============================================================================
   1. PROCEDURAL SEAMLESS MATERIAL TEXTURE TILES (Generated once & cached)
   ============================================================================ */
const TEX_CACHE = new Map();

function resolveMaterialKind(style, theme) {
  if (style === "washi" || style === "sinosphere" || theme === "indigo-washi") return "washi";
  if (style === "laterano" || theme === "laterano-halo") return "alabaster";
  if (style === "leithanien" || theme === "leithanien-gilt") return "velvet";
  if (style === "siracusa-carnival" || theme === "siracusa-masquerade") return "halftone";
  if (style === "lone-trail" || style === "aegir-iberia" || style === "swiss-grid") return "industrial";
  if (style === "sf-edition" || style === "astrolabe") return "matte";
  if (style === "hellenic" || theme === "marmor") return "stone";
  return "parchment";
}

function buildTextureTile(kind) {
  if (TEX_CACHE.has(kind)) return TEX_CACHE.get(kind);
  const size = 256;
  const cv = document.createElement("canvas");
  cv.width = size; cv.height = size;
  const ctx = cv.getContext("2d");
  const rng = mulberry32(hashSeed("tex-" + kind));

  const img = ctx.createImageData(size, size);
  const d = img.data;
  const grainAmp = kind === "alabaster" ? 15 : kind === "matte" ? 24 : kind === "stone" ? 38 : 30;
  for (let i = 0; i < d.length; i += 4) {
    const v = 128 + Math.round((rng() - 0.5) * grainAmp * 2);
    d[i] = v; d[i + 1] = v; d[i + 2] = v;
    d[i + 3] = kind === "alabaster" ? 26 : kind === "velvet" ? 42 : 36;
  }
  ctx.putImageData(img, 0, 0);

  if (kind === "washi") {
    ctx.lineCap = "round";
    for (let i = 0; i < 290; i++) {
      const x = rng() * size, y = rng() * size;
      const len = 14 + rng() * 34;
      const ang = (rng() - 0.5) * 1.1 + (i % 5 === 0 ? Math.PI * 0.5 : 0);
      const cx = x + Math.cos(ang + 0.4) * len * 0.55;
      const cy = y + Math.sin(ang + 0.4) * len * 0.55;
      const ex = x + Math.cos(ang) * len;
      const ey = y + Math.sin(ang) * len;
      ctx.strokeStyle = i % 3 === 0 ? "rgba(255,252,244,0.52)" : "rgba(116,96,68,0.34)";
      ctx.lineWidth = 0.45 + rng() * 0.85;
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          if (x + ox < -40 || x + ox > size + 40 || y + oy < -40 || y + oy > size + 40) continue;
          ctx.beginPath();
          ctx.moveTo(x + ox, y + oy);
          ctx.quadraticCurveTo(cx + ox, cy + oy, ex + ox, ey + oy);
          ctx.stroke();
        }
      }
    }
    for (let i = 0; i < 68; i++) {
      ctx.fillStyle = "rgba(92,72,46,0.36)";
      ctx.fillRect(rng() * size, rng() * size, 1 + rng() * 1.8, 0.8 + rng() * 1.2);
    }
  } else if (kind === "parchment") {
    // Clean minimal paper tooth without distracting grid lines
  } else if (kind === "stone") {
    for (let i = 0; i < 140; i++) {
      ctx.fillStyle = i % 2 === 0 ? "rgba(95,88,76,0.12)" : "rgba(255,255,255,0.14)";
      ctx.beginPath(); ctx.arc(rng() * size, rng() * size, 0.5 + rng() * 1.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = "rgba(120,112,98,0.12)";
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 6; i++) {
      let x = rng() * size, y = rng() * size;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0; s < 6; s++) { x += 18 + rng() * 22; y += (rng() - 0.5) * 26; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  } else if (kind === "alabaster") {
    for (let i = 0; i < 45; i++) {
      const cols = ["rgba(36,132,240,0.11)", "rgba(212,164,56,0.12)", "rgba(255,255,255,0.35)"];
      ctx.fillStyle = cols[i % cols.length];
      ctx.beginPath(); ctx.arc(rng() * size, rng() * size, 0.6 + rng() * 1.2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === "velvet") {
    ctx.strokeStyle = "rgba(229,190,94,0.08)";
    ctx.lineWidth = 0.5;
    for (let base = 24; base < size; base += 64) {
      for (let k = 0; k < 5; k++) {
        ctx.beginPath(); ctx.moveTo(0, base + k * 4.5); ctx.lineTo(size, base + k * 4.5); ctx.stroke();
      }
    }
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = "rgba(229,190,94,0.16)";
      ctx.fillRect(rng() * size, rng() * size, 1.1, 1.1);
    }
  } else if (kind === "industrial") {
    // Clean matte film grain without grid artifacts
  } else if (kind === "halftone") {
    ctx.fillStyle = "rgba(245,230,37,0.11)";
    for (let y = 4; y < size; y += 8) {
      for (let x = 4; x < size; x += 8) {
        const off = ((y / 8) % 2) * 4;
        ctx.beginPath(); ctx.arc((x + off) % size, y, 1.0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  const url = `url("${cv.toDataURL("image/png")}")`;
  TEX_CACHE.set(kind, url);
  return url;
}

function applyMaterialTexture(style, theme) {
  const kind = resolveMaterialKind(style, theme);
  const url = buildTextureTile(kind);
  document.documentElement.style.setProperty("--ath-paper-tex", url);
  const op = kind === "washi" ? 0.78 : kind === "parchment" ? 0.68 : kind === "alabaster" ? 0.52 : kind === "velvet" ? 0.64 : 0.56;
  document.documentElement.style.setProperty("--ath-tex-opacity", String(op));
}

/* ============================================================================
   2. HIGH-DENSITY MONOGRAPH MATHEMATICAL PLATE ENGINE (16 Models × 5 Variants)
   ============================================================================ */
const MATH_PLATE_CACHE = new Map();
const MATH_CACHE_MAX = 48;
const PW = 680, PH = 420;
const PLATE_DPR = 2;

const _grainTileCache = {};
function getPaperBitePattern(ctx, finish) {
  const key = finish || "etching";
  if (!_grainTileCache[key]) {
    const s = 128;
    const c = document.createElement("canvas");
    c.width = s; c.height = s;
    const g = c.getContext("2d");
    const img = g.createImageData(s, s);
    const d = img.data;
    const rng = mulberry32(hashSeed("bite-" + key));
    const thresh = key === "litho" ? 0.58 : key === "woodblock" ? 0.66 : 0.78;
    const strength = key === "litho" ? 310 : key === "woodblock" ? 260 : 210;
    for (let i = 0; i < d.length; i += 4) {
      const r = rng();
      d[i] = 0; d[i + 1] = 0; d[i + 2] = 0;
      d[i + 3] = r > thresh ? Math.min(255, Math.round((r - thresh) * strength)) : 0;
    }
    g.putImageData(img, 0, 0);
    if (key === "woodblock") {
      // Kozo paper fiber bite streaks
      g.strokeStyle = "rgba(0,0,0,0.42)";
      g.lineWidth = 0.85;
      for (let k = 0; k < 42; k++) {
        const x = rng() * s, y = rng() * s, len = 10 + rng() * 24;
        const a = (rng() - 0.5) * 0.45;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
      }
    }
    _grainTileCache[key] = c;
  }
  return ctx.createPattern(_grainTileCache[key], "repeat");
}

function applyPlatePrintFinish(ctx, pal, finish, seed) {
  const fin = finish || "etching";
  const rng = mulberry32((seed || 1337) ^ 0x9E3779B9);

  // 1. Subtle monograph plate-mark border (right-hand engraving bay)
  ctx.save();
  ctx.strokeStyle = rgba(pal.inkFaint, fin === "woodblock" ? 0.28 : 0.18);
  ctx.lineWidth = fin === "woodblock" ? 1.1 : 0.55;
  ctx.strokeRect(242.5, 14.5, PW - 256, PH - 28);
  if (fin === "etching") {
    ctx.strokeStyle = rgba(pal.gold, 0.16);
    ctx.lineWidth = 0.45;
    ctx.strokeRect(245.5, 17.5, PW - 262, PH - 34);
  }
  ctx.restore();

  // 2. Deliberately coarse mezzotint / drypoint grain when litho or woodblock is chosen
  if (fin === "litho" || fin === "woodblock") {
    ctx.save();
    const count = fin === "litho" ? 1500 : 850;
    for (let i = 0; i < count; i++) {
      const px = 244 + rng() * (PW - 258);
      const py = 16 + rng() * (PH - 32);
      ctx.fillStyle = rgba(i % 5 === 0 ? pal.gold : pal.inkSoft, fin === "litho" ? 0.14 : 0.10);
      const sz = fin === "litho" ? (0.7 + rng() * 0.9) : (0.9 + rng() * 1.1);
      ctx.fillRect(px, py, sz, sz);
    }
    ctx.restore();
  }

  // 3. Paper-fiber micro-bite knockout so ink looks pressed into paper tooth
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = getPaperBitePattern(ctx, fin);
  ctx.globalAlpha = fin === "litho" ? 0.42 : fin === "woodblock" ? 0.36 : 0.22;
  ctx.fillRect(0, 0, PW, PH);
  ctx.restore();
}

function drawArrow(ctx, x1, y1, x2, y2, headLen = 6) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  const ang = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headLen * Math.cos(ang - 0.36), y2 - headLen * Math.sin(ang - 0.36));
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headLen * Math.cos(ang + 0.36), y2 - headLen * Math.sin(ang + 0.36));
  ctx.stroke();
}

function drawInsetFrame(ctx, pal, x, y, w, h, label) {
  ctx.save();
  ctx.fillStyle = rgba(pal.folio, pal.isDark ? 0.62 : 0.72);
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = rgba(pal.inkSoft, 0.44);
  ctx.lineWidth = 0.65;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (label) {
    ctx.font = '600 7.5px "IBM Plex Mono", monospace';
    ctx.fillStyle = rgba(pal.inkSoft, 0.78);
    ctx.fillText(label, x + 5, y + 10.5);
  }
  ctx.restore();
}

function drawPlateCaption(ctx, pal, figCode, title, formula) {
  ctx.save();
  ctx.textAlign = "right";
  ctx.font = '600 8.8px "IBM Plex Mono", monospace';
  ctx.fillStyle = rgba(pal.inkSoft, 0.70);
  ctx.fillText(`${figCode} · ${title}`, PW - 20, PH - 25);
  ctx.font = 'italic 9.5px "Cormorant Garamond", "EB Garamond", Georgia, serif';
  ctx.fillStyle = rgba(pal.inkFaint, 0.80);
  ctx.fillText(formula, PW - 20, PH - 13);
  ctx.restore();
}

function drawSubtleSurveyGrid(ctx, pal, x0, y0, w, h, step = 36) {
  ctx.save();
  ctx.strokeStyle = rgba(pal.inkFaint, pal.isDark ? 0.09 : 0.10);
  ctx.lineWidth = 0.48;
  ctx.setLineDash([2, 4]);
  for (let x = x0; x <= x0 + w; x += step) {
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y0 + h); ctx.stroke();
  }
  for (let y = y0; y <= y0 + h; y += step) {
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + w, y); ctx.stroke();
  }
  ctx.restore();
}

function traceMarchingSquares(ctx, grid, nx, ny, level, bx, by, bw, bh) {
  const dx = bw / nx, dy = bh / ny;
  ctx.beginPath();
  for (let j = 0; j < ny; j++) {
    const row0 = j * (nx + 1), row1 = (j + 1) * (nx + 1);
    const y0 = by + j * dy, y1 = y0 + dy;
    for (let i = 0; i < nx; i++) {
      const v0 = grid[row0 + i] - level;
      const v1 = grid[row0 + i + 1] - level;
      const v2 = grid[row1 + i + 1] - level;
      const v3 = grid[row1 + i] - level;
      const code = (v0 >= 0 ? 8 : 0) | (v1 >= 0 ? 4 : 0) | (v2 >= 0 ? 2 : 0) | (v3 >= 0 ? 1 : 0);
      if (code === 0 || code === 15) continue;
      const x0 = bx + i * dx, x1 = x0 + dx;
      const ip = (a, b) => Math.abs(b - a) < 1e-7 ? 0.5 : Math.max(0.02, Math.min(0.98, -a / (b - a)));
      const T = [x0 + ip(v0, v1) * dx, y0];
      const R = [x1, y0 + ip(v1, v2) * dy];
      const B = [x0 + ip(v3, v2) * dx, y1];
      const L = [x0, y0 + ip(v0, v3) * dy];
      const add = (p, q) => { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); };
      if (code === 1 || code === 14) add(L, B);
      else if (code === 2 || code === 13) add(B, R);
      else if (code === 3 || code === 12) add(L, R);
      else if (code === 4 || code === 11) add(T, R);
      else if (code === 5) { add(L, T); add(B, R); }
      else if (code === 6 || code === 9) add(T, B);
      else if (code === 7 || code === 8) add(L, T);
      else if (code === 10) { add(L, B); add(T, R); }
    }
  }
  ctx.stroke();
}

/* --- MODEL 1: LORENZ STRANGE ATTRACTOR (24k RK4 + Log-Density Core + Divergent x(t) Inset) --- */
function drawLorenzPlate(ctx, pal, variant) {
  const presets = [
    { rho: 28, sigma: 10, beta: 8 / 3, yaw: 0.62, pitch: 0.24 },
    { rho: 28, sigma: 10, beta: 8 / 3, yaw: 1.05, pitch: 0.32 },
    { rho: 32, sigma: 10, beta: 8 / 3, yaw: 0.44, pitch: 0.18 },
    { rho: 28, sigma: 12, beta: 2.8,   yaw: 0.82, pitch: 0.28 },
    { rho: 26, sigma: 10, beta: 8 / 3, yaw: 1.24, pitch: 0.22 }
  ];
  const P = presets[variant % presets.length];
  const cx = 456, cy = 336, sc = 6.85;
  const cyaw = Math.cos(P.yaw), syaw = Math.sin(P.yaw);
  const cp = Math.cos(P.pitch), sp = Math.sin(P.pitch);

  const proj = (x, y, z) => {
    const rx = x * cyaw - y * syaw;
    const ry = x * syaw + y * cyaw;
    const sx = cx + rx * sc;
    const sy = cy - (z * cp - ry * sp) * sc;
    return [sx, sy, ry];
  };

  drawSubtleSurveyGrid(ctx, pal, 246, 20, 418, 366, 44);

  ctx.save();
  // 3D Monograph Coordinate Axes (x, y, z, Origin O)
  ctx.strokeStyle = rgba(pal.inkSoft, 0.62);
  ctx.lineWidth = 0.85;
  const o = proj(0, 0, 0);
  const ax = proj(23, 0, 0), ay = proj(0, 33, 0), az = proj(0, 0, 49);
  const nx = proj(-11, 0, 0), ny = proj(0, -11, 0);
  ctx.beginPath(); ctx.moveTo(nx[0], nx[1]); ctx.lineTo(o[0], o[1]); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ny[0], ny[1]); ctx.lineTo(o[0], o[1]); ctx.stroke();
  drawArrow(ctx, o[0], o[1], ax[0], ax[1], 6);
  drawArrow(ctx, o[0], o[1], ay[0], ay[1], 6);
  drawArrow(ctx, o[0], o[1], az[0], az[1], 6);

  for (let t = 10; t <= 40; t += 10) {
    const pt = proj(0, 0, t);
    ctx.beginPath(); ctx.moveTo(pt[0] - 2.6, pt[1]); ctx.lineTo(pt[0] + 2.6, pt[1]); ctx.stroke();
  }
  ctx.font = 'italic 12px "Cormorant Garamond", "EB Garamond", Georgia, serif';
  ctx.fillStyle = rgba(pal.ink, 0.84);
  ctx.fillText("x", ax[0] + 4, ax[1] + 9);
  ctx.fillText("y", ay[0] + 5, ay[1] + 4);
  ctx.fillText("z", az[0] - 11, az[1] + 6);
  ctx.fillText("O", o[0] - 4, o[1] + 13);

  // Equilibrium points C+ and C-
  const eq = Math.sqrt(P.beta * (P.rho - 1));
  for (const sgn of [-1, 1]) {
    const ep = proj(sgn * eq, sgn * eq, P.rho - 1);
    ctx.strokeStyle = rgba(pal.seal, 0.72);
    ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.arc(ep[0], ep[1], 3.4, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = rgba(pal.seal, 0.82);
    ctx.beginPath(); ctx.arc(ep[0], ep[1], 1.2, 0, Math.PI * 2); ctx.fill();
  }

  // High-density RK4 integration + offscreen density accumulation for engraving richness
  const deriv = (x, y, z) => [P.sigma * (y - x), x * (P.rho - z) - y, x * y - P.beta * z];
  const traceA = [];
  const traceB = [];

  const integrate = (x0, y0, z0, steps, dt, primary, recordArr) => {
    let x = x0, y = y0, z = z0;
    let prev = proj(x, y, z);
    for (let i = 0; i < steps; i++) {
      const k1 = deriv(x, y, z);
      const k2 = deriv(x + 0.5 * dt * k1[0], y + 0.5 * dt * k1[1], z + 0.5 * dt * k1[2]);
      const k3 = deriv(x + 0.5 * dt * k2[0], y + 0.5 * dt * k2[1], z + 0.5 * dt * k2[2]);
      const k4 = deriv(x + dt * k3[0], y + dt * k3[1], z + dt * k3[2]);
      x += (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
      y += (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
      z += (dt / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
      if (recordArr && i >= 120 && i < 2400 && i % 12 === 0) recordArr.push(x);
      const cur = proj(x, y, z);
      if (i > 120) {
        const depth = Math.max(0, Math.min(1, (cur[2] + 28) / 56));
        const speed = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
        const alpha = primary
          ? (0.12 + depth * 0.34) * (1 / (1 + speed * 0.07))
          : (0.14 + depth * 0.24);
        ctx.strokeStyle = primary
          ? rgba(depth > 0.52 ? pal.ink : pal.inkSoft, alpha)
          : rgba(pal.accent, alpha);
        ctx.lineWidth = primary ? (0.36 + depth * 0.52) : 0.44;
        ctx.beginPath();
        ctx.moveTo(prev[0], prev[1]);
        ctx.lineTo(cur[0], cur[1]);
        ctx.stroke();
      }
      prev = cur;
    }
  };

  integrate(0.1, 0.0, 0.0, 21000, 0.0052, true, traceA);
  integrate(0.105, 0.0, 0.0, 4200, 0.0052, false, traceB);

  // Auxiliary Monograph Inset: Sensitive Dependence Time Series x(t)
  const ix = 250, iy = 318, iw = 142, ih = 64;
  drawInsetFrame(ctx, pal, ix, iy, iw, ih, "SENSITIVE DEPENDENCE x(t)");
  const midY = iy + ih * 0.58;
  ctx.strokeStyle = rgba(pal.inkFaint, 0.35);
  ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(ix + 6, midY); ctx.lineTo(ix + iw - 6, midY); ctx.stroke();

  const plotTrace = (arr, col, lw) => {
    if (!arr.length) return;
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    arr.forEach((v, idx) => {
      const px = ix + 7 + (idx / Math.max(1, arr.length - 1)) * (iw - 14);
      const py = midY - (v / 22) * (ih * 0.34);
      idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    });
    ctx.stroke();
  };
  plotTrace(traceA, rgba(pal.ink, 0.72), 0.75);
  plotTrace(traceB, rgba(pal.seal, 0.72), 0.75);
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE I", "LORENZ STRANGE ATTRACTOR", `dx/dt = σ(y−x),  σ=${P.sigma}, ρ=${P.rho}, β=${P.beta.toFixed(2)}`);
}

/* --- MODEL 2: KERR BLACK HOLE & RELATIVISTIC NULL GEODESICS + V_eff(r) INSET --- */
function drawBlackHolePlate(ctx, pal, variant) {
  const cx = 472, cy = 198;
  const M = 18.5 + (variant % 3) * 1.6;
  const rHor = 2 * M;
  const rPh = 3 * M;
  const tilt = 0.24 + (variant % 4) * 0.06;
  const spin = (0.78 + (variant % 3) * 0.09).toFixed(2);
  const rng = mulberry32(hashSeed("bh-" + variant));

  drawSubtleSurveyGrid(ctx, pal, 248, 20, 416, 366, 44);

  ctx.save();
  ctx.strokeStyle = rgba(pal.inkFaint, 0.24);
  ctx.lineWidth = 0.55;
  for (const mult of [3, 5, 7.5, 10]) {
    ctx.setLineDash(mult === 3 ? [3, 3] : [1.5, 5]);
    ctx.beginPath(); ctx.arc(cx, cy, mult * M, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.setLineDash([]);

  const bCrit = 3 * Math.sqrt(3) * M;
  ctx.strokeStyle = rgba(pal.gold, 0.48);
  ctx.lineWidth = 0.8;
  ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.arc(cx, cy, bCrit, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);

  // Ergosphere outer boundary
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-tilt * 0.55);
  ctx.strokeStyle = rgba(pal.accent, 0.50);
  ctx.lineWidth = 0.85;
  ctx.setLineDash([2, 3]);
  ctx.beginPath(); ctx.ellipse(0, 0, rHor * 1.38, rHor * 1.04, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Relativistic Accretion Disk (back/front halves with Doppler beaming & stipple plasma)
  const drawDiskHalf = front => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-tilt);
    for (let ring = 0; ring < 36; ring++) {
      const frac = ring / 35;
      const rx = rPh * (1.02 + frac * 2.55);
      const ry = rx * 0.26;
      const a0 = front ? 0 : Math.PI, a1 = front ? Math.PI : Math.PI * 2;
      const segs = 48;
      for (let s = 0; s < segs; s++) {
        const t0 = a0 + (s / segs) * (a1 - a0);
        const t1 = a0 + ((s + 1) / segs) * (a1 - a0);
        const doppler = 0.55 + 0.45 * Math.cos(t0 + 0.5);
        const fade = Math.sin(frac * Math.PI) * 0.85 + 0.15;
        ctx.strokeStyle = rgba(frac < 0.28 ? pal.gold : pal.inkSoft, (0.08 + doppler * 0.27) * fade);
        ctx.lineWidth = 0.48 + doppler * 0.58;
        ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, t0, t1); ctx.stroke();
      }
    }
    for (let p = 0; p < 1900; p++) {
      const ang = (front ? 0 : Math.PI) + rng() * Math.PI;
      const rad = rPh * (1.03 + Math.pow(rng(), 1.35) * 2.48);
      const x = Math.cos(ang) * rad;
      const y = Math.sin(ang) * rad * 0.26 + (rng() - 0.5) * 3.8;
      const doppler = 0.42 + 0.58 * Math.cos(ang + 0.5);
      ctx.fillStyle = rgba(rng() < 0.26 ? pal.gold : pal.ink, 0.14 + doppler * 0.44);
      ctx.fillRect(x, y, 0.9, 0.9);
    }
    ctx.restore();
  };

  drawDiskHalf(false);

  // Null Geodesics via exact Schwarzschild Binet equation: d²u/dφ² = 3Mu² - u (RK4)
  const impactParams = [];
  for (let k = -13; k <= 13; k++) {
    if (k === 0) continue;
    const sign = k > 0 ? 1 : -1;
    const mag = 1.65 + Math.abs(k) * 0.42 + (Math.abs(k) === 8 ? 0.08 : 0);
    impactParams.push(sign * mag * M);
  }
  const incAng = -0.18 + (variant % 3) * 0.09;
  for (const b of impactParams) {
    const sgn = b >= 0 ? 1 : -1;
    const absB = Math.abs(b);
    const rStart = 265;
    let u = 1 / rStart;
    let du = Math.sqrt(Math.max(1e-9, 1 / (absB * absB) - u * u * (1 - 2 * M * u)));
    let phi = Math.PI - Math.asin(Math.min(0.99, absB / rStart)) * sgn;
    const dphi = 0.022 * sgn;
    const isNearCrit = Math.abs(absB - bCrit) < M * 0.85;
    ctx.strokeStyle = isNearCrit
      ? rgba(pal.seal, 0.68)
      : absB < bCrit ? rgba(pal.inkSoft, 0.36) : rgba(pal.accent, 0.46);
    ctx.lineWidth = isNearCrit ? 1.05 : 0.62;
    ctx.beginPath();
    let started = false;
    for (let step = 0; step < 360; step++) {
      const r = 1 / Math.max(1e-6, u);
      if (r < rHor * 1.01 || r > 320) break;
      const a = phi + incAng;
      const px = cx + r * Math.cos(a), py = cy + r * Math.sin(a);
      if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
      const f = uu => 3 * M * uu * uu - uu;
      const k1u = du, k1v = f(u);
      const k2u = du + 0.5 * dphi * k1v, k2v = f(u + 0.5 * dphi * k1u);
      const k3u = du + 0.5 * dphi * k2v, k3v = f(u + 0.5 * dphi * k2u);
      const k4u = du + dphi * k3v, k4v = f(u + dphi * k3u);
      u += (dphi / 6) * (k1u + 2 * k2u + 2 * k3u + k4u);
      du += (dphi / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
      phi += dphi;
    }
    ctx.stroke();
  }

  // Event Horizon Core (Engraved double cross-hatching inside Schwarzschild radius)
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, rHor, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = rgba(pal.ink, pal.isDark ? 0.18 : 0.82);
  ctx.fillRect(cx - rHor, cy - rHor, rHor * 2, rHor * 2);
  ctx.strokeStyle = rgba(pal.isDark ? pal.ink : pal.folio, 0.36);
  ctx.lineWidth = 0.6;
  for (let d = -rHor * 2; d <= rHor * 2; d += 3.2) {
    ctx.beginPath(); ctx.moveTo(cx + d, cy - rHor); ctx.lineTo(cx + d - rHor, cy + rHor); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + d, cy - rHor); ctx.lineTo(cx + d + rHor, cy + rHor); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = rgba(pal.ink, 0.88);
  ctx.lineWidth = 1.35;
  ctx.beginPath(); ctx.arc(cx, cy, rHor, 0, Math.PI * 2); ctx.stroke();

  // Gravitational lensed upper & lower photon ring arcs
  ctx.strokeStyle = rgba(pal.gold, 0.76);
  ctx.lineWidth = 1.15;
  ctx.beginPath(); ctx.arc(cx, cy, rPh * 1.01, -Math.PI * 0.92, -Math.PI * 0.08); ctx.stroke();
  ctx.strokeStyle = rgba(pal.gold, 0.42);
  ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.arc(cx, cy, rPh * 1.03, Math.PI * 0.12, Math.PI * 0.88); ctx.stroke();

  drawDiskHalf(true);

  ctx.font = '8.8px "IBM Plex Mono", monospace';
  ctx.fillStyle = rgba(pal.inkSoft, 0.76);
  ctx.fillText("r_ph = 3M", cx + rPh * 0.72, cy - rPh * 0.74);
  ctx.fillStyle = rgba(pal.gold, 0.86);
  ctx.fillText("b_c = 3√3M", cx + bCrit * 0.66, cy - bCrit * 0.76);

  // Auxiliary Monograph Inset: Photon Effective Potential V_eff(r) = (1 - 2M/r) / r^2
  const ix = 252, iy = 318, iw = 136, ih = 64;
  drawInsetFrame(ctx, pal, ix, iy, iw, ih, "V_eff(r) = (1−2M/r)/r²");
  const vMax = 1 / 27;
  ctx.strokeStyle = rgba(pal.accent, 0.78);
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  for (let s = 0; s <= 90; s++) {
    const rr = 2.0 + (s / 90) * 8.5;
    const v = (1 - 2 / rr) / (rr * rr);
    const px = ix + 8 + ((rr - 2) / 8.5) * (iw - 16);
    const py = iy + ih - 8 - (v / vMax) * (ih - 24);
    s === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.stroke();
  const peakX = ix + 8 + ((3 - 2) / 8.5) * (iw - 16);
  const peakY = iy + ih - 8 - (ih - 24);
  ctx.strokeStyle = rgba(pal.seal, 0.65);
  ctx.setLineDash([2, 2]);
  ctx.beginPath(); ctx.moveTo(peakX, peakY); ctx.lineTo(peakX, iy + ih - 6); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = rgba(pal.seal, 0.88);
  ctx.beginPath(); ctx.arc(peakX, peakY, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE II", "KERR SPACETIME · NULL GEODESICS", `d²u/dφ² + u = 3Mu²,  a/M = ${spin},  r_s = 2GM/c²`);
}

/* --- MODEL 3: FLAMM'S PARABOLOID (Schwarzschild Spatial Curvature Embedding) --- */
function drawFlammPlate(ctx, pal, variant) {
  const cx = 468, cy = 112;
  const rs = 26 + (variant % 3) * 3;
  const tilt = 0.44 + (variant % 4) * 0.05;
  const yaw = (variant % 5) * 0.22;
  const rMax = rs * 6.8;
  const rng = mulberry32(hashSeed("flamm-" + variant));

  drawSubtleSurveyGrid(ctx, pal, 248, 18, 418, 368, 42);

  const proj = (r, phi) => {
    const a = phi + yaw;
    const x = r * Math.cos(a);
    const y = r * Math.sin(a);
    const z = 2.0 * Math.sqrt(rs * Math.max(0, r - rs));
    const sx = cx + x * 1.06;
    const sy = cy + (2.0 * Math.sqrt(rs * (rMax - rs)) - z) * 1.28 + y * Math.sin(tilt) * 0.56;
    return [sx, sy, y];
  };

  ctx.save();
  for (let p = 0; p < 2400; p++) {
    const r = rs + Math.pow(rng(), 1.65) * (rMax - rs);
    const phi = rng() * Math.PI * 2;
    const pt = proj(r, phi);
    const curv = Math.sqrt(rs / r);
    if (rng() < curv * 0.92) {
      ctx.fillStyle = rgba(r < rs * 1.8 ? pal.gold : pal.inkSoft, 0.14 + curv * 0.36);
      ctx.fillRect(pt[0], pt[1], 0.9, 0.9);
    }
  }

  const rings = 18;
  for (let k = 0; k <= rings; k++) {
    const t = k / rings;
    const r = rs + Math.pow(t, 1.55) * (rMax - rs);
    const isHorizon = k === 0;
    const isPhoton = Math.abs(r - rs * 1.5) < rs * 0.24;
    const segs = 96;
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * Math.PI * 2;
      const a1 = ((s + 1) / segs) * Math.PI * 2;
      const p0 = proj(r, a0), p1 = proj(r, a1);
      const front = p0[2] > 0;
      ctx.strokeStyle = isHorizon
        ? rgba(pal.seal, front ? 0.88 : 0.45)
        : isPhoton ? rgba(pal.gold, front ? 0.78 : 0.36)
        : rgba(front ? pal.ink : pal.inkFaint, front ? (0.48 - t * 0.18) : 0.18);
      ctx.lineWidth = isHorizon ? 1.35 : isPhoton ? 1.0 : (front ? 0.72 : 0.45);
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
    }
  }

  const meridians = 24;
  for (let m = 0; m < meridians; m++) {
    const phi = (m / meridians) * Math.PI * 2;
    const isAccent = m % 6 === 0;
    ctx.strokeStyle = rgba(isAccent ? pal.accent : pal.inkSoft, isAccent ? 0.62 : 0.32);
    ctx.lineWidth = isAccent ? 0.9 : 0.55;
    ctx.beginPath();
    for (let s = 0; s <= 44; s++) {
      const r = rs + Math.pow(s / 44, 1.45) * (rMax - rs);
      const pt = proj(r, phi);
      s === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1]);
    }
    ctx.stroke();
  }

  const thPt = proj(rs, 0);
  ctx.strokeStyle = rgba(pal.seal, 0.72);
  ctx.lineWidth = 0.75;
  ctx.beginPath(); ctx.moveTo(thPt[0] + 6, thPt[1]); ctx.lineTo(thPt[0] + 46, thPt[1] + 10); ctx.stroke();
  ctx.font = '9px "IBM Plex Mono", monospace';
  ctx.fillStyle = rgba(pal.seal, 0.88);
  ctx.fillText("r = r_s (HORIZON THROAT)", thPt[0] + 50, thPt[1] + 13);
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE III", "FLAMM'S PARABOLOID · EMBEDDING", `z(r) = 2√(r_s(r − r_s)),  ds² = (1−r_s/r)⁻¹dr² + r²dφ²`);
}

/* --- MODEL 4: FEIGENBAUM BIFURCATION CASCADE + LYAPUNOV EXPONENT --- */
function drawBifurcationPlate(ctx, pal, variant) {
  const ranges = [
    [2.85, 4.0], [3.42, 4.0], [2.95, 3.98], [3.50, 3.99], [3.10, 4.0]
  ];
  const [rMin, rMax] = ranges[variant % ranges.length];
  const bx = 258, by = 26, bw = 402, bh = 248;
  const acc = new Uint16Array(bw * bh);
  let maxAcc = 1;
  const lyap = new Float32Array(bw);

  for (let ix = 0; ix < bw; ix++) {
    const r = rMin + (ix / (bw - 1)) * (rMax - rMin);
    let x = 0.371 + (variant % 5) * 0.03;
    for (let t = 0; t < 220; t++) x = r * x * (1 - x);
    let lSum = 0;
    const samples = 210;
    for (let t = 0; t < samples; t++) {
      x = r * x * (1 - x);
      const d = Math.abs(r * (1 - 2 * x));
      lSum += Math.log(Math.max(1e-6, d));
      const py = Math.floor((1 - x) * (bh - 1));
      if (py >= 0 && py < bh) {
        const idx = py * bw + ix;
        const c = ++acc[idx];
        if (c > maxAcc) maxAcc = c;
      }
    }
    lyap[ix] = lSum / samples;
  }

  drawSubtleSurveyGrid(ctx, pal, bx, by, bw, bh, 44);

  const tmp = document.createElement("canvas");
  tmp.width = bw; tmp.height = bh;
  const tctx = tmp.getContext("2d");
  const img = tctx.createImageData(bw, bh);
  const data = img.data;
  const invLog = 1 / Math.log1p(maxAcc);
  for (let i = 0; i < acc.length; i++) {
    const c = acc[i];
    if (!c) continue;
    const t = Math.pow(Math.log1p(c) * invLog, 0.58);
    const col = t > 0.52 ? pal.ink : (t > 0.28 ? pal.accent : pal.inkSoft);
    const o = i * 4;
    data[o] = col[0]; data[o + 1] = col[1]; data[o + 2] = col[2];
    data[o + 3] = Math.min(232, Math.round(35 + t * 195));
  }
  tctx.putImageData(img, 0, 0);
  ctx.drawImage(tmp, bx, by);

  ctx.save();
  ctx.strokeStyle = rgba(pal.inkSoft, 0.48);
  ctx.lineWidth = 0.72;
  ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

  const rInf = 3.56995;
  if (rInf > rMin && rInf < rMax) {
    const rx = bx + ((rInf - rMin) / (rMax - rMin)) * bw;
    ctx.strokeStyle = rgba(pal.seal, 0.56);
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(rx, by); ctx.lineTo(rx, by + bh); ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '8.5px "IBM Plex Mono", monospace';
    ctx.fillStyle = rgba(pal.seal, 0.85);
    ctx.fillText("r_∞ ≈ 3.5699", rx + 4, by + 13);
  }

  const lyY = by + bh + 16, lyH = 88;
  drawInsetFrame(ctx, pal, bx, lyY, bw, lyH, "LYAPUNOV EXPONENT λ(r) · CHAOS > 0");
  const zeroY = lyY + lyH * 0.42;
  ctx.strokeStyle = rgba(pal.seal, 0.58);
  ctx.lineWidth = 0.65;
  ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(bx + 2, zeroY); ctx.lineTo(bx + bw - 2, zeroY); ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = rgba(pal.accent, 0.76);
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  for (let ix = 0; ix < bw; ix++) {
    const lv = Math.max(-1.6, Math.min(0.85, lyap[ix]));
    const py = zeroY - (lv / 1.45) * (lyH * 0.52);
    ix === 0 ? ctx.moveTo(bx + ix, py) : ctx.lineTo(bx + ix, py);
  }
  ctx.stroke();
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE IV", "FEIGENBAUM BIFURCATION · LYAPUNOV", `x_{n+1} = rx_n(1−x_n),  r ∈ [${rMin.toFixed(2)}, ${rMax.toFixed(2)}] · δ ≈ 4.6692`);
}

/* --- MODEL 5: CLIFFORD STRANGE ATTRACTOR (75,000-step Stipple + Marginal Density) --- */
function drawCliffordPlate(ctx, pal, variant) {
  const presets = [
    { a: -1.7, b: 1.8,  c: -0.9, d: -0.4 },
    { a: -1.4, b: 1.6,  c:  1.0, d:  0.7 },
    { a:  1.7, b: 1.7,  c:  0.6, d:  1.2 },
    { a: -1.8, b: -2.0, c: -0.5, d: -0.9 },
    { a:  1.5, b: -1.8, c:  1.6, d:  0.9 }
  ];
  const P = presets[variant % presets.length];
  const bw = 356, bh = 334, bx = 298, by = 34;
  const grid = new Uint32Array(bw * bh);
  const margX = new Uint32Array(bw);
  const margY = new Uint32Array(bh);
  let x = 0.1, y = 0.1, maxC = 1, maxMX = 1, maxMY = 1;
  const N = 75000;
  for (let i = 0; i < N; i++) {
    const nx = Math.sin(P.a * y) + P.c * Math.cos(P.a * x);
    const ny = Math.sin(P.b * x) + P.d * Math.cos(P.b * y);
    x = nx; y = ny;
    if (i > 40) {
      const px = Math.floor(((x + 2.65) / 5.3) * bw);
      const py = Math.floor(((y + 2.65) / 5.3) * bh);
      if (px >= 0 && px < bw && py >= 0 && py < bh) {
        const c = ++grid[py * bw + px];
        if (c > maxC) maxC = c;
        if (++margX[px] > maxMX) maxMX = margX[px];
        if (++margY[py] > maxMY) maxMY = margY[py];
      }
    }
  }

  drawSubtleSurveyGrid(ctx, pal, bx, by, bw, bh, 42);

  const img = ctx.createImageData(bw, bh);
  const data = img.data;
  const invLog = 1 / Math.log1p(maxC);
  for (let i = 0; i < grid.length; i++) {
    const c = grid[i];
    if (!c) continue;
    const t = Math.pow(Math.log1p(c) * invLog, 0.68);
    const col = t > 0.60 ? pal.ink : (t > 0.34 ? pal.accent : pal.inkSoft);
    const o = i * 4;
    data[o] = col[0]; data[o + 1] = col[1]; data[o + 2] = col[2];
    data[o + 3] = Math.min(230, Math.round(t * 224));
  }
  const tmp = document.createElement("canvas");
  tmp.width = bw; tmp.height = bh;
  tmp.getContext("2d").putImageData(img, 0, 0);
  ctx.drawImage(tmp, bx, by);

  ctx.save();
  ctx.strokeStyle = rgba(pal.inkSoft, 0.45);
  ctx.lineWidth = 0.72;
  ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  ctx.strokeStyle = rgba(pal.gold, 0.58);
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (let i = 0; i < bw; i++) {
    const h = (margX[i] / maxMX) * 18;
    i === 0 ? ctx.moveTo(bx + i, by - h) : ctx.lineTo(bx + i, by - h);
  }
  ctx.stroke();
  ctx.beginPath();
  for (let j = 0; j < bh; j++) {
    const w = (margY[j] / maxMY) * 18;
    j === 0 ? ctx.moveTo(bx - w, by + j) : ctx.lineTo(bx - w, by + j);
  }
  ctx.stroke();
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE V", "CLIFFORD INVARIANT MEASURE", `a=${P.a}, b=${P.b}, c=${P.c}, d=${P.d} · N=${N.toLocaleString()}`);
}

/* --- MODEL 7: RIEMANN ZETA CRITICAL STRIP & POLAR TRAJECTORY --- */
function evalZeta(re, im) {
  const N = 34;
  let er = 0, ei = 0;
  for (let n = 1; n <= N; n++) {
    const sgn = (n & 1) ? 1 : -1;
    const w = n > N - 10 ? 0.5 * (1 + Math.cos(Math.PI * (n - (N - 10)) / 10)) : 1;
    const mag = (sgn * w) * Math.pow(n, -re);
    const ang = -im * Math.log(n);
    er += mag * Math.cos(ang);
    ei += mag * Math.sin(ang);
  }
  const p2 = Math.pow(2, 1 - re);
  const a2 = -im * Math.LN2;
  const dr = 1 - p2 * Math.cos(a2);
  const di = -p2 * Math.sin(a2);
  const den = dr * dr + di * di + 1e-8;
  return [(er * dr + ei * di) / den, (ei * dr - er * di) / den];
}

function drawZetaPlate(ctx, pal, variant) {
  const by = 28, bh = 348, cx = 488, cy = 202, scale = 60;
  const sx0 = 280, sy0 = 32, sw = 108, sh = 336;
  const nx = 26, ny = 64;
  const grid = new Float32Array((nx + 1) * (ny + 1));
  const tMin = 2 + (variant % 3) * 2.5, tMax = tMin + 30;
  for (let j = 0; j <= ny; j++) {
    const im = tMax - (j / ny) * (tMax - tMin);
    for (let i = 0; i <= nx; i++) {
      const re = 0.05 + (i / nx) * 0.9;
      const [zr, zi] = evalZeta(re, im);
      grid[j * (nx + 1) + i] = Math.hypot(zr, zi);
    }
  }
  ctx.save();
  ctx.strokeStyle = rgba(pal.inkFaint, 0.38);
  ctx.lineWidth = 0.65;
  ctx.strokeRect(sx0, sy0, sw, sh);
  ctx.strokeStyle = rgba(pal.seal, 0.58);
  ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(sx0 + sw / 2, sy0); ctx.lineTo(sx0 + sw / 2, sy0 + sh); ctx.stroke();
  ctx.setLineDash([]);

  for (const [lvl, col, alpha] of [[0.25, pal.seal, 0.68], [0.6, pal.accent, 0.54], [1.0, pal.inkSoft, 0.44], [1.6, pal.inkFaint, 0.34], [2.4, pal.inkFaint, 0.25]]) {
    ctx.strokeStyle = rgba(col, alpha);
    ctx.lineWidth = lvl < 0.7 ? 0.9 : 0.6;
    traceMarchingSquares(ctx, grid, nx, ny, lvl, sx0, sy0, sw, sh);
  }
  const zeros = [14.1347, 21.0220, 25.0108, 30.4249, 32.9351];
  for (const zt of zeros) {
    if (zt < tMin || zt > tMax) continue;
    const py = sy0 + ((tMax - zt) / (tMax - tMin)) * sh;
    ctx.fillStyle = rgba(pal.seal, 0.88);
    ctx.beginPath(); ctx.arc(sx0 + sw / 2, py, 2.5, 0, Math.PI * 2); ctx.fill();
  }

  ctx.strokeStyle = rgba(pal.inkFaint, 0.28);
  ctx.lineWidth = 0.6;
  ctx.setLineDash([2, 4]);
  ctx.beginPath(); ctx.moveTo(cx, by); ctx.lineTo(cx, by + bh); ctx.moveTo(405, cy); ctx.lineTo(PW - 14, cy); ctx.stroke();
  ctx.setLineDash([]);
  for (const r of [scale, scale * 2]) {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  }

  const steps = 720, tEnd = 38 + (variant % 5) * 4.5;
  let prev = null;
  for (let i = 0; i <= steps; i++) {
    const t = 0.6 + (i / steps) * tEnd;
    const [zr, zi] = evalZeta(0.5, t);
    const px = cx + zr * scale, py = cy - zi * scale;
    if (isFinite(px) && isFinite(py) && Math.abs(px - cx) < 220 && Math.abs(py - cy) < 190) {
      if (prev) {
        const frac = i / steps;
        ctx.strokeStyle = rgba(frac > 0.5 ? pal.accent : pal.ink, 0.22 + frac * 0.32);
        ctx.lineWidth = 0.50 + frac * 0.32;
        ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(px, py); ctx.stroke();
      }
      prev = [px, py];
    } else prev = null;
  }
  ctx.strokeStyle = rgba(pal.seal, 0.84);
  ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE VII", "RIEMANN ZETA · CRITICAL STRIP", `ζ(1/2 + it),  0 ≤ t ≤ ${tEnd.toFixed(1)} · Re(s) = 1/2`);
}

/* --- MODEL 9: HOPF FIBRATION (S³ → S² Stereographic Villarceau Tori) --- */
function drawHopfPlate(ctx, pal, variant) {
  const cx = 468, cy = 204, sc = 112;
  const rxAng = 0.52 + (variant % 3) * 0.14;
  const ryAng = 0.38 + (variant % 4) * 0.18;
  const cxr = Math.cos(rxAng), sxr = Math.sin(rxAng);
  const cyr = Math.cos(ryAng), syr = Math.sin(ryAng);

  drawSubtleSurveyGrid(ctx, pal, 260, 24, 400, 360, 48);

  const proj3 = (x, y, z) => {
    const x1 = x * cyr + z * syr;
    const z1 = -x * syr + z * cyr;
    const y2 = y * cxr - z1 * sxr;
    const z2 = y * sxr + z1 * cxr;
    const persp = 3.6 / (3.6 - z2 * 0.55);
    return [cx + x1 * sc * persp, cy - y2 * sc * persp, z2];
  };

  ctx.save();
  const latitudes = [0.46, 0.76, 1.08, 1.38];
  latitudes.forEach((eta, lIdx) => {
    const fibers = 18 + lIdx * 6;
    const cEta = Math.cos(eta * 0.5), sEta = Math.sin(eta * 0.5);
    for (let k = 0; k < fibers; k++) {
      const phi = (k / fibers) * Math.PI * 2;
      const segs = 80;
      let prev = null;
      for (let s = 0; s <= segs; s++) {
        const xi = (s / segs) * Math.PI * 2;
        const a = xi + phi * 0.5, b = xi - phi * 0.5;
        const x1 = cEta * Math.cos(a), x2 = cEta * Math.sin(a);
        const x3 = sEta * Math.cos(b), x4 = sEta * Math.sin(b);
        const denom = Math.max(0.28, 1 - x4);
        const p = proj3(x1 / denom, x2 / denom, x3 / denom);
        if (Math.hypot(p[0] - cx, p[1] - cy) < 235) {
          if (prev) {
            const depth = Math.max(0, Math.min(1, (p[2] + 2.2) / 4.4));
            const col = lIdx === 1 ? pal.accent : (lIdx === 2 ? pal.gold : pal.inkSoft);
            ctx.strokeStyle = rgba(col, 0.11 + depth * 0.44);
            ctx.lineWidth = 0.4 + depth * 0.68;
            ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();
          }
          prev = p;
        } else prev = null;
      }
    }
  });
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE IX", "HOPF FIBRATION · S¹ ↪ S³ → S²", "π(z₀, z₁) = (2z₀z̄₁, |z₀|² − |z₁|²) · Stereographic");
}

/* --- MODEL 10: POINCARE HYPERBOLIC DISK & ORTHOGONAL GEODESICS --- */
function drawPoincarePlate(ctx, pal, variant) {
  const cx = 472, cy = 200, R = 162;
  const pSym = [6, 7, 8, 5, 6][variant % 5];
  const rot0 = (variant % 5) * 0.17;

  ctx.save();
  ctx.strokeStyle = rgba(pal.ink, 0.76);
  ctx.lineWidth = 1.25;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = rgba(pal.gold, 0.46);
  ctx.lineWidth = 0.65;
  ctx.beginPath(); ctx.arc(cx, cy, R + 7, 0, Math.PI * 2); ctx.stroke();
  for (let d = 0; d < 72; d++) {
    const a = (d / 72) * Math.PI * 2;
    const len = d % 6 === 0 ? 6 : 2.8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    ctx.lineTo(cx + Math.cos(a) * (R + len), cy + Math.sin(a) * (R + len));
    ctx.stroke();
  }

  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R - 0.5, 0, Math.PI * 2); ctx.clip();

  const drawGeodesic = (a1, a2, col, alpha, lw) => {
    let da = Math.abs(a2 - a1) % (Math.PI * 2);
    if (da > Math.PI) da = Math.PI * 2 - da;
    if (da < 0.04) return;
    ctx.strokeStyle = rgba(col, alpha);
    ctx.lineWidth = lw;
    ctx.beginPath();
    if (Math.abs(da - Math.PI) < 0.02) {
      ctx.moveTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R);
      ctx.lineTo(cx + Math.cos(a2) * R, cy + Math.sin(a2) * R);
    } else {
      const mid = Math.atan2(Math.sin(a1) + Math.sin(a2), Math.cos(a1) + Math.cos(a2));
      const d = R / Math.cos(da * 0.5);
      const rArc = R * Math.tan(da * 0.5);
      ctx.arc(cx + Math.cos(mid) * d, cy + Math.sin(mid) * d, rArc, 0, Math.PI * 2);
    }
    ctx.stroke();
  };

  const layers = [
    { n: pSym,     span: Math.PI * 2 / pSym * 1.42, col: pal.ink,     a: 0.58, lw: 1.0 },
    { n: pSym * 2, span: Math.PI * 2 / (pSym * 1.65), col: pal.gold,  a: 0.54, lw: 0.8 },
    { n: pSym * 4, span: Math.PI * 2 / (pSym * 3.1),  col: pal.accent,a: 0.46, lw: 0.65 },
    { n: pSym * 8, span: Math.PI * 2 / (pSym * 6.2),  col: pal.inkSoft,a: 0.34, lw: 0.5 }
  ];
  for (let i = 0; i < pSym; i++) {
    const a = rot0 + (i / pSym) * Math.PI;
    drawGeodesic(a, a + Math.PI, pal.inkFaint, 0.25, 0.55);
  }
  layers.forEach((L, idx) => {
    for (let i = 0; i < L.n; i++) {
      const a0 = rot0 + (i / L.n) * Math.PI * 2 + idx * 0.08;
      drawGeodesic(a0, a0 + L.span, L.col, L.a, L.lw);
    }
  });
  for (let k = 0; k < pSym; k++) {
    const a = rot0 + (k / pSym) * Math.PI * 2;
    const hr = R * 0.36;
    ctx.strokeStyle = rgba(pal.seal, 0.36);
    ctx.lineWidth = 0.7;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * (R - hr), cy + Math.sin(a) * (R - hr), hr, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE X", "POINCARÉ HYPERBOLIC DISK", `ds² = 4|dz|² / (1 − |z|²)² · K = −1,  {${pSym}, 3}`);
}

/* --- MODEL 11: MULTI-SOURCE QUANTUM WAVE INTERFERENCE & 1D PROFILE --- */
function drawInterferencePlate(ctx, pal, variant) {
  const bx = 278, by = 30, bw = 314, bh = 336;
  const nx = 80, ny = 84;
  const kWave = 0.145 + (variant % 3) * 0.022;
  const sources = variant % 2 === 0
    ? [[bx + 42, by + bh * 0.34, 0], [bx + 42, by + bh * 0.66, 0], [bx + 110, by + bh * 0.5, Math.PI * 0.5]]
    : [[bx + 90, by + bh * 0.28, 0], [bx + 90, by + bh * 0.72, Math.PI * 0.3], [bx + 215, by + bh * 0.5, 0]];

  const grid = new Float32Array((nx + 1) * (ny + 1));
  for (let j = 0; j <= ny; j++) {
    const y = by + (j / ny) * bh;
    for (let i = 0; i <= nx; i++) {
      const x = bx + (i / nx) * bw;
      let re = 0, im = 0;
      for (const [sx, sy, ph] of sources) {
        const r = Math.hypot(x - sx, y - sy) + 12;
        const amp = 14 / Math.sqrt(r);
        re += amp * Math.cos(kWave * r + ph);
        im += amp * Math.sin(kWave * r + ph);
      }
      grid[j * (nx + 1) + i] = re * re + im * im;
    }
  }

  ctx.save();
  ctx.strokeStyle = rgba(pal.inkFaint, 0.38);
  ctx.lineWidth = 0.7;
  ctx.strokeRect(bx, by, bw, bh);

  const rng = mulberry32(hashSeed("wave-" + variant));
  for (let p = 0; p < 3800; p++) {
    const i = Math.floor(rng() * nx), j = Math.floor(rng() * ny);
    const val = grid[j * (nx + 1) + i];
    if (val > 2.2 && rng() < Math.min(0.85, (val - 1.8) * 0.18)) {
      ctx.fillStyle = rgba(val > 4.2 ? pal.accent : pal.inkSoft, 0.30);
      ctx.fillRect(bx + (i / nx) * bw, by + (j / ny) * bh, 0.9, 0.9);
    }
  }

  const levels = [
    [0.55, pal.inkFaint, 0.34, 0.55],
    [1.45, pal.inkSoft,  0.44, 0.65],
    [2.65, pal.accent,   0.58, 0.80],
    [4.10, pal.ink,      0.66, 0.95],
    [5.80, pal.gold,     0.74, 1.05]
  ];
  for (const [lvl, col, alpha, lw] of levels) {
    ctx.strokeStyle = rgba(col, alpha);
    ctx.lineWidth = lw;
    traceMarchingSquares(ctx, grid, nx, ny, lvl, bx, by, bw, bh);
  }
  for (const [sx, sy] of sources) {
    ctx.strokeStyle = rgba(pal.seal, 0.84);
    ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.arc(sx, sy, 3.8, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx - 6, sy); ctx.lineTo(sx + 6, sy); ctx.moveTo(sx, sy - 6); ctx.lineTo(sx, sy + 6); ctx.stroke();
  }

  const px0 = bx + bw + 12, pw = 56;
  ctx.strokeStyle = rgba(pal.inkFaint, 0.45);
  ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.moveTo(px0, by); ctx.lineTo(px0, by + bh); ctx.stroke();
  ctx.strokeStyle = rgba(pal.seal, 0.76);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (let j = 0; j <= ny; j++) {
    const val = grid[j * (nx + 1) + nx];
    const x = px0 + Math.min(pw, val * 8.5);
    const y = by + (j / ny) * bh;
    j === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE XI", "MULTI-SOURCE WAVE INTERFERENCE", `I(r) = |Σ A_k e^(i(kr_k+φ_k))|²,  k = ${kWave.toFixed(3)}`);
}

/* --- MODEL 14: WASAN SANGAKU APOLLONIAN GASKET --- */
function drawApollonianPlate(ctx, pal, variant) {
  const cx = 472, cy = 200, R = 160;
  const rot = (variant % 5) * 0.42;

  const cMul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  const cAdd = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const cSub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const cScale = (a, s) => [a[0] * s, a[1] * s];
  const cSqrt = a => {
    const r = Math.hypot(a[0], a[1]);
    const th = Math.atan2(a[1], a[0]) * 0.5;
    const sr = Math.sqrt(r);
    return [sr * Math.cos(th), sr * Math.sin(th)];
  };

  const ratios = [[0.5, 0.5], [0.56, 0.44], [0.62, 0.38], [0.52, 0.48], [0.66, 0.34]];
  const [r1, r2] = ratios[variant % ratios.length];
  const c0 = { k: -1, z: [0, 0] };
  const c1 = { k: 1 / r1, z: [-(1 - r1), 0] };
  const c2 = { k: 1 / r2, z: [1 - r2, 0] };

  const kSum = c0.k + c1.k + c2.k;
  const kDisc = 2 * Math.sqrt(Math.max(0, c0.k * c1.k + c1.k * c2.k + c2.k * c0.k));
  const k3 = kSum + kDisc;
  const kz0 = cScale(c0.z, c0.k), kz1 = cScale(c1.z, c1.k), kz2 = cScale(c2.z, c2.k);
  const sSum = cAdd(cAdd(kz0, kz1), kz2);
  const sDisc = cScale(cSqrt(cAdd(cAdd(cMul(kz0, kz1), cMul(kz1, kz2)), cMul(kz2, kz0))), 2);
  const c3a = { k: k3, z: cScale(cAdd(sSum, sDisc), 1 / k3) };
  const c3b = { k: k3, z: cScale(cSub(sSum, sDisc), 1 / k3) };

  const circles = [c0, c1, c2, c3a, c3b];
  const queue = [
    [c0, c1, c2, c3a], [c0, c1, c2, c3b],
    [c0, c1, c3a, c2], [c0, c2, c3a, c1], [c1, c2, c3a, c0],
    [c0, c1, c3b, c2], [c0, c2, c3b, c1], [c1, c2, c3b, c0]
  ];

  let head = 0;
  while (head < queue.length && circles.length < 340) {
    const [a, b, c, old] = queue[head++];
    const kn = 2 * (a.k + b.k + c.k) - old.k;
    if (!isFinite(kn) || kn <= 0 || R / kn < 2.1) continue;
    const kzn = cSub(cScale(cAdd(cAdd(cScale(a.z, a.k), cScale(b.z, b.k)), cScale(c.z, c.k)), 2), cScale(old.z, old.k));
    const zn = cScale(kzn, 1 / kn);
    if (!isFinite(zn[0]) || !isFinite(zn[1])) continue;
    const nc = { k: kn, z: zn };
    circles.push(nc);
    queue.push([a, b, nc, c], [a, c, nc, b], [b, c, nc, a]);
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.strokeStyle = rgba(pal.inkFaint, 0.25);
  ctx.lineWidth = 0.6;
  ctx.setLineDash([3, 4]);
  ctx.beginPath(); ctx.moveTo(-R - 14, 0); ctx.lineTo(R + 14, 0); ctx.moveTo(0, -R - 14); ctx.lineTo(0, R + 14); ctx.stroke();
  ctx.setLineDash([]);

  circles.forEach((c, idx) => {
    const rad = Math.abs(R / c.k);
    const px = c.z[0] * R, py = c.z[1] * R;
    if (idx === 0) {
      ctx.strokeStyle = rgba(pal.ink, 0.76);
      ctx.lineWidth = 1.3;
    } else if (rad > 32) {
      ctx.strokeStyle = rgba(idx === 1 ? pal.seal : pal.gold, 0.68);
      ctx.lineWidth = 1.05;
    } else if (rad > 10) {
      ctx.strokeStyle = rgba(pal.inkSoft, 0.58);
      ctx.lineWidth = 0.75;
    } else {
      ctx.strokeStyle = rgba(pal.accent, 0.50);
      ctx.lineWidth = 0.55;
    }
    ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2); ctx.stroke();
    if (idx > 0 && rad > 22) {
      ctx.fillStyle = rgba(pal.seal, 0.68);
      ctx.beginPath(); ctx.arc(px, py, 1.4, 0, Math.PI * 2); ctx.fill();
    }
  });
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE XIV", "WASAN APOLLONIAN GASKET", `(k₁+k₂+k₃+k₄)² = 2(k₁²+k₂²+k₃²+k₄²) · N = ${circles.length}`);
}

/* --- MODEL 16: HYDROGEN QUANTUM ORBITAL PROBABILITY CLOUD (|ψ_nlm|² Stipple + Radial Inset) --- */
function drawOrbitalPlate(ctx, pal, variant) {
  const states = [
    { label: "3d_z² (n=3, l=2, m=0)", n: 3, l: 2, m: 0, maxR: 22 },
    { label: "4f_z³ (n=4, l=3, m=0)", n: 4, l: 3, m: 0, maxR: 34 },
    { label: "3d_xz (n=3, l=2, m=1)", n: 3, l: 2, m: 1, maxR: 22 },
    { label: "4d_z² (n=4, l=2, m=0)", n: 4, l: 2, m: 0, maxR: 34 },
    { label: "2p_z  (n=2, l=1, m=0)", n: 2, l: 1, m: 0, maxR: 13 }
  ];
  const S = states[variant % states.length];
  const cx = 478, cy = 198, R = 160;
  const rng = mulberry32(hashSeed(`orb-${variant}-${S.label}`));

  const radial = r => {
    const rho = (2 * r) / S.n;
    const e = Math.exp(-rho * 0.5);
    if (S.n === 2 && S.l === 1) return rho * e;
    if (S.n === 3 && S.l === 2) return rho * rho * e * 0.25;
    if (S.n === 4 && S.l === 2) return (6 - rho) * rho * rho * e * 0.045;
    return rho * rho * rho * e * 0.03;
  };
  const angular = ct => {
    const st = Math.sqrt(Math.max(0, 1 - ct * ct));
    if (S.l === 1) return ct;
    if (S.l === 2 && S.m === 0) return 0.5 * (3 * ct * ct - 1);
    if (S.l === 2 && S.m === 1) return 1.5 * st * ct;
    return 0.5 * (5 * ct * ct * ct - 3 * ct);
  };

  let maxP = 1e-6;
  for (let i = 0; i < 60; i++) {
    const rr = (i / 60) * S.maxR;
    for (let j = 0; j <= 30; j++) {
      const ct = -1 + (j / 30) * 2;
      const psi = radial(rr) * angular(ct);
      const p = psi * psi;
      if (p > maxP) maxP = p;
    }
  }

  ctx.save();
  ctx.strokeStyle = rgba(pal.inkFaint, 0.24);
  ctx.lineWidth = 0.55;
  ctx.setLineDash([2, 4]);
  for (const frac of [0.33, 0.66, 1.0]) {
    ctx.beginPath(); ctx.arc(cx, cy, R * frac, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(cx - R - 10, cy); ctx.lineTo(cx + R + 10, cy); ctx.moveTo(cx, cy - R - 10); ctx.lineTo(cx, cy + R + 10); ctx.stroke();
  ctx.setLineDash([]);

  if (S.l === 2 && S.m === 0) {
    const ang = Math.acos(1 / Math.sqrt(3));
    ctx.strokeStyle = rgba(pal.seal, 0.42);
    ctx.setLineDash([3, 3]);
    for (const sgn of [-1, 1]) {
      const dx = Math.sin(ang) * R, dy = Math.cos(ang) * R * sgn;
      ctx.beginPath(); ctx.moveTo(cx - dx, cy - dy); ctx.lineTo(cx + dx, cy + dy); ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  for (let k = 0; k < 26000; k++) {
    const x = (rng() * 2 - 1) * S.maxR;
    const z = (rng() * 2 - 1) * S.maxR;
    const r = Math.hypot(x, z);
    if (r < 0.08 || r > S.maxR) continue;
    const ct = z / r;
    const psi = radial(r) * angular(ct);
    const prob = (psi * psi) / maxP;
    if (rng() < Math.pow(prob, 0.62) * 0.92) {
      const px = cx + (x / S.maxR) * R;
      const py = cy - (z / S.maxR) * R;
      const posPhase = psi >= 0;
      const col = posPhase ? pal.ink : pal.accent;
      ctx.fillStyle = rgba(col, 0.22 + Math.min(0.62, prob * 0.9));
      const dot = prob > 0.35 ? 1.15 : 0.85;
      ctx.fillRect(px, py, dot, dot);
    }
  }

  ctx.fillStyle = rgba(pal.seal, 0.9);
  ctx.beginPath(); ctx.arc(cx, cy, 2.3, 0, Math.PI * 2); ctx.fill();

  const ix = 250, iy = 318, iw = 134, ih = 64;
  drawInsetFrame(ctx, pal, ix, iy, iw, ih, "P(r) = r²|R_{nl}(r)|²");
  let maxRadP = 1e-6;
  const radVals = [];
  for (let s = 0; s <= 80; s++) {
    const rr = (s / 80) * S.maxR;
    const rv = radial(rr);
    const pr = rr * rr * rv * rv;
    radVals.push(pr);
    if (pr > maxRadP) maxRadP = pr;
  }
  ctx.strokeStyle = rgba(pal.gold, 0.84);
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  radVals.forEach((pr, s) => {
    const px = ix + 8 + (s / 80) * (iw - 16);
    const py = iy + ih - 8 - (pr / maxRadP) * (ih - 24);
    s === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE XVI", "HYDROGEN QUANTUM ORBITAL", `|ψ_{nlm}(r,θ,φ)|² · ${S.label}`);
}


/* --- MODEL 6: KEPLER DENDRITIC SNOW CRYSTAL (6-Fold Faceted Ice Engraving) --- */
function drawSnowflakePlate(ctx, pal, variant) {
  const cx = 468, cy = 200, R = 156;
  const rot0 = (variant % 6) * (Math.PI / 18);
  const stylePreset = variant % 4;
  const rng = mulberry32(hashSeed("snow-" + variant));

  ctx.save();
  // Subtle crystal symmetry axes & frost halo rings
  ctx.strokeStyle = rgba(pal.inkFaint, 0.22);
  ctx.lineWidth = 0.5;
  ctx.setLineDash([2, 4]);
  for (const frac of [0.22, 0.54, 0.86, 1.04]) {
    ctx.beginPath(); ctx.arc(cx, cy, R * frac, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.setLineDash([]);

  // Delicate hexagonal frost stipple halo
  for (let i = 0; i < 2400; i++) {
    const a = rng() * Math.PI * 2;
    const rad = R * (0.14 + Math.pow(rng(), 0.72) * 0.94);
    const hexMod = 0.72 + 0.28 * Math.cos(6 * (a - rot0));
    if (rng() < hexMod * 0.55) {
      ctx.fillStyle = rgba(i % 5 === 0 ? pal.accent : pal.inkSoft, 0.14 + (1 - rad / R) * 0.24);
      ctx.fillRect(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, 0.85, 0.85);
    }
  }

  // Concentric hexagonal core plates
  const drawHex = (rad, col, lw, rot = rot0) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (let k = 0; k <= 6; k++) {
      const a = rot + (k * Math.PI) / 3;
      const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
      k === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.stroke();
  };
  drawHex(R * 0.10, rgba(pal.gold, 0.52), 0.68);
  drawHex(R * 0.18, rgba(pal.ink, 0.48), 0.74);
  drawHex(R * 0.27, rgba(pal.accent, 0.44), 0.60);
  drawHex(R * 0.34, rgba(pal.inkSoft, 0.45), 0.6, rot0 + Math.PI / 6);

  // 6 Main dendritic arms with secondary & tertiary branches + ice crystal facets
  const drawBranch = (x, y, ang, len, depth) => {
    const ex = x + Math.cos(ang) * len;
    const ey = y + Math.sin(ang) * len;
    ctx.strokeStyle = depth === 0 ? rgba(pal.ink, 0.54) : (depth === 1 ? rgba(pal.accent, 0.44) : rgba(pal.inkSoft, 0.36));
    ctx.lineWidth = depth === 0 ? 0.76 : (depth === 1 ? 0.52 : 0.38);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();

    if (depth >= 2 || len < 7) return;
    const nodes = depth === 0 ? (stylePreset % 2 === 0 ? [0.26, 0.42, 0.56, 0.70, 0.83, 0.92] : [0.24, 0.38, 0.52, 0.66, 0.79, 0.90]) : [0.34, 0.62, 0.84];
    for (let i = 0; i < nodes.length; i++) {
      const t = nodes[i];
      const bx = x + Math.cos(ang) * len * t;
      const by = y + Math.sin(ang) * len * t;
      const env = Math.sin(t * Math.PI * 0.92) * (1 - t * 0.22);
      const subLen = len * (depth === 0 ? 0.44 : 0.48) * env;
      drawBranch(bx, by, ang + Math.PI / 3, subLen, depth + 1);
      drawBranch(bx, by, ang - Math.PI / 3, subLen, depth + 1);
      if (depth === 0 && (i === 1 || i === 3)) {
        // Faceted diamond ice plate on main rib
        const pr = 4.2 + (1 - t) * 4.5;
        ctx.strokeStyle = rgba(pal.gold, 0.62);
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        ctx.moveTo(bx + Math.cos(ang) * pr, by + Math.sin(ang) * pr);
        ctx.lineTo(bx + Math.cos(ang + Math.PI / 2) * pr * 0.55, by + Math.sin(ang + Math.PI / 2) * pr * 0.55);
        ctx.lineTo(bx - Math.cos(ang) * pr * 0.7, by - Math.sin(ang) * pr * 0.7);
        ctx.lineTo(bx - Math.cos(ang + Math.PI / 2) * pr * 0.55, by - Math.sin(ang + Math.PI / 2) * pr * 0.55);
        ctx.closePath(); ctx.stroke();
      }
    }
  };

  for (let k = 0; k < 6; k++) {
    const a = rot0 + (k * Math.PI) / 3;
    drawBranch(cx, cy, a, R, 0);
    // Short bisecting stellar needles
    const ba = a + Math.PI / 6;
    ctx.strokeStyle = rgba(pal.gold, 0.52);
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ba) * R * 0.18, cy + Math.sin(ba) * R * 0.18);
    ctx.lineTo(cx + Math.cos(ba) * R * 0.48, cy + Math.sin(ba) * R * 0.48);
    ctx.stroke();
  }

  ctx.fillStyle = rgba(pal.seal, 0.85);
  ctx.beginPath(); ctx.arc(cx, cy, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE VI", "DENDRITIC SNOW CRYSTAL · D₆", "Strena seu de Nive Sexangula · 6-Fold Dendritic Lattice");
}

/* --- MODEL 8: LOGARITHMIC SPIRAL GALAXY (18,000-Star Stipple + Celestial Graticule) --- */
function drawGalaxyPlate(ctx, pal, variant) {
  const cx = 472, cy = 200, R = 166;
  const arms = [2, 2, 3, 4, 2][variant % 5];
  const twist = 2.65 + (variant % 3) * 0.48;
  const tilt = 0.54 + (variant % 4) * 0.08;
  const rot = -0.35 + (variant % 5) * 0.24;
  const cRot = Math.cos(rot), sRot = Math.sin(rot);
  const rng = mulberry32(hashSeed("galaxy-" + variant));

  ctx.save();
  // Antique celestial coordinate graticule (RA/Dec ticks)
  ctx.strokeStyle = rgba(pal.inkFaint, 0.24);
  ctx.lineWidth = 0.55;
  ctx.setLineDash([2, 4]);
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.64, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - R - 10, cy); ctx.lineTo(cx + R + 10, cy); ctx.moveTo(cx, cy - R - 10); ctx.lineTo(cx, cy + R + 10); ctx.stroke();
  ctx.setLineDash([]);
  for (let d = 0; d < 72; d++) {
    const a = (d / 72) * Math.PI * 2;
    const len = d % 6 === 0 ? 6 : 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    ctx.lineTo(cx + Math.cos(a) * (R + len), cy + Math.sin(a) * (R + len));
    ctx.stroke();
  }

  const mapPt = (gx, gy) => {
    const ty = gy * tilt;
    return [cx + gx * cRot - ty * sRot, cy + gx * sRot + ty * cRot];
  };

  // Faint logarithmic spiral arm skeleton curves
  for (let a = 0; a < arms; a++) {
    const baseAng = (a / arms) * Math.PI * 2;
    ctx.strokeStyle = rgba(pal.gold, 0.34);
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    for (let s = 0; s <= 120; s++) {
      const t = s / 120;
      const rad = 8 + Math.pow(t, 1.15) * (R * 0.92);
      const ang = baseAng + twist * Math.log(1 + rad * 0.085);
      const [px, py] = mapPt(Math.cos(ang) * rad, Math.sin(ang) * rad);
      s === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // 18,000 star & nebula stipple particles following logarithmic spiral density waves
  for (let i = 0; i < 18000; i++) {
    const isCore = i < 3400;
    let rad, ang;
    if (isCore) {
      rad = Math.pow(rng(), 2.2) * (R * 0.36);
      ang = rng() * Math.PI * 2;
    } else {
      const arm = i % arms;
      const u = Math.pow(rng(), 0.82);
      rad = 10 + u * (R * 0.94);
      const spread = (rng() + rng() + rng() - 1.5) * (0.30 + u * 0.38);
      ang = (arm / arms) * Math.PI * 2 + twist * Math.log(1 + rad * 0.085) + spread;
    }
    const [px, py] = mapPt(Math.cos(ang) * rad, Math.sin(ang) * rad);
    const bright = isCore || rng() < 0.07;
    const col = isCore ? (rng() < 0.4 ? pal.gold : pal.ink) : (bright ? pal.accent : pal.inkSoft);
    const alpha = isCore ? (0.24 + rng() * 0.52) : (bright ? 0.62 : (0.14 + (1 - rad / R) * 0.34));
    ctx.fillStyle = rgba(col, alpha);
    const sz = bright ? (1.05 + rng() * 0.55) : 0.78;
    ctx.fillRect(px, py, sz, sz);
  }

  // Bright field stars with copperplate 4-point diffraction spikes
  for (let k = 0; k < 14; k++) {
    const a = rng() * Math.PI * 2;
    const rad = R * (0.25 + rng() * 0.74);
    const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
    const sp = 2.5 + rng() * 3.2;
    ctx.strokeStyle = rgba(k % 3 === 0 ? pal.gold : pal.ink, 0.72);
    ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(px - sp, py); ctx.lineTo(px + sp, py); ctx.moveTo(px, py - sp); ctx.lineTo(px, py + sp); ctx.stroke();
  }
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE VIII", "LOGARITHMIC SPIRAL GALAXY", `r(θ) = a·e^(bθ),  m = ${arms} arms · N = 18,000 stars`);
}

/* --- MODEL 12: FIBONACCI PHYLLOTAXIS (137.5° Golden Angle + 21×34 Parastichy Spirals) --- */
function drawPhyllotaxisPlate(ctx, pal, variant) {
  const cx = 470, cy = 200, R = 158;
  const goldenAng = Math.PI * (3 - Math.sqrt(5));
  const N = 1280;
  const c = R / Math.sqrt(N);
  const rot0 = (variant % 5) * 0.31;

  ctx.save();
  ctx.strokeStyle = rgba(pal.inkFaint, 0.30);
  ctx.lineWidth = 0.65;
  ctx.beginPath(); ctx.arc(cx, cy, R + 5, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = rgba(pal.gold, 0.42);
  ctx.lineWidth = 0.5;
  ctx.setLineDash([2, 3]);
  ctx.beginPath(); ctx.arc(cx, cy, R + 12, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);

  const pt = n => {
    const r = c * Math.sqrt(n);
    const a = rot0 + n * goldenAng;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  };

  // Explicit 21-spiral & 34-spiral counter-rotating parastichy curves
  for (let start = 0; start < 21; start++) {
    ctx.strokeStyle = rgba(pal.accent, 0.36);
    ctx.lineWidth = 0.58;
    ctx.beginPath();
    let first = true;
    for (let n = start; n < N; n += 21) {
      const [x, y] = pt(n);
      first ? (ctx.moveTo(x, y), first = false) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let start = 0; start < 34; start++) {
    ctx.strokeStyle = rgba(pal.gold, 0.34);
    ctx.lineWidth = 0.52;
    ctx.beginPath();
    let first = true;
    for (let n = start; n < N; n += 34) {
      const [x, y] = pt(n);
      first ? (ctx.moveTo(x, y), first = false) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Golden-angle florets (graduated seed rings)
  for (let n = 1; n < N; n++) {
    const [x, y] = pt(n);
    const frac = Math.sqrt(n / N);
    const rad = 0.95 + frac * 1.65;
    if (n % 13 === 0) {
      ctx.fillStyle = rgba(pal.seal, 0.72);
      ctx.beginPath(); ctx.arc(x, y, rad * 0.95, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = rgba(frac > 0.55 ? pal.ink : pal.inkSoft, 0.42 + frac * 0.38);
      ctx.lineWidth = 0.65;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE XII", "GOLDEN-ANGLE PHYLLOTAXIS", "θ_n = n · 137.508°,  r_n = c√n · Parastichy (21, 34)");
}

/* --- MODEL 13: CHAMBERED NAUTILUS EQUIANGULAR SPIRAL (Septa + Growth Hatching) --- */
function drawNautilusPlate(ctx, pal, variant) {
  const cx = 486, cy = 210;
  const b = 0.175 + (variant % 3) * 0.008;
  const a0 = 3.2;
  const rot0 = -0.5 + (variant % 5) * 0.25;
  const thMax = Math.PI * 6.55;

  ctx.save();
  // Polar coordinate axes & golden construction crosshairs
  ctx.strokeStyle = rgba(pal.inkFaint, 0.24);
  ctx.lineWidth = 0.55;
  ctx.setLineDash([3, 4]);
  ctx.beginPath(); ctx.moveTo(260, cy); ctx.lineTo(656, cy); ctx.moveTo(cx, 28); ctx.lineTo(cx, 376); ctx.stroke();
  ctx.setLineDash([]);

  const spiralPt = (th, scale = 1) => {
    const r = a0 * Math.exp(b * th) * scale;
    const ang = th + rot0;
    return [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, r];
  };

  // Fine transverse shell growth-line hatching between outer and inner whorls
  const hatchSteps = 210;
  for (let i = 36; i <= hatchSteps; i++) {
    const th = (i / hatchSteps) * thMax;
    const pOut = spiralPt(th, 1.0);
    const pIn = spiralPt(Math.max(0, th - Math.PI * 2), 1.0);
    if (pOut[2] < 4 || pOut[2] > 186) continue;
    ctx.strokeStyle = rgba(pal.inkFaint, 0.22);
    ctx.lineWidth = 0.42;
    ctx.beginPath(); ctx.moveTo(pIn[0], pIn[1]); ctx.lineTo(pOut[0], pOut[1]); ctx.stroke();
  }

  // Curved chamber septa (44 precision chambers)
  const septaStep = 0.21;
  for (let th = Math.PI * 1.4; th <= thMax - 0.12; th += septaStep) {
    const pOut = spiralPt(th, 1.0);
    const pIn = spiralPt(th - Math.PI * 2, 1.0);
    if (pOut[2] > 186) break;
    const midTh = th - 0.16;
    const midR = (pIn[2] + pOut[2]) * 0.48;
    const mx = cx + Math.cos(midTh + rot0) * midR;
    const my = cy + Math.sin(midTh + rot0) * midR;
    ctx.strokeStyle = rgba(pal.inkSoft, 0.68);
    ctx.lineWidth = 0.78;
    ctx.beginPath();
    ctx.moveTo(pIn[0], pIn[1]);
    ctx.quadraticCurveTo(mx, my, pOut[0], pOut[1]);
    ctx.stroke();

    // Siphuncle bead at chamber midpoint
    const sPt = spiralPt(th - 0.08, 0.72);
    ctx.fillStyle = rgba(pal.gold, 0.72);
    ctx.beginPath(); ctx.arc(sPt[0], sPt[1], 1.15, 0, Math.PI * 2); ctx.fill();
  }

  // Siphuncle continuous dashed trace
  ctx.strokeStyle = rgba(pal.seal, 0.56);
  ctx.lineWidth = 0.75;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  for (let s = 20; s <= 360; s++) {
    const th = (s / 360) * (thMax - 0.2);
    const p = spiralPt(th, 0.72);
    if (p[2] > 140) break;
    s === 20 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Primary outer & inner logarithmic spiral walls
  for (const [sc, col, lw] of [[1.0, pal.ink, 1.35], [0.96, pal.gold, 0.65]]) {
    ctx.strokeStyle = rgba(col, 0.85);
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (let s = 0; s <= 460; s++) {
      const th = (s / 460) * thMax;
      const p = spiralPt(th, sc);
      if (p[2] > 188) break;
      s === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]);
    }
    ctx.stroke();
  }

  ctx.fillStyle = rgba(pal.seal, 0.9);
  ctx.beginPath(); ctx.arc(cx, cy, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE XIII", "NAUTILUS EQUIANGULAR SPIRAL", `r(θ) = a·e^(bθ),  b = ${b.toFixed(3)} · Spira Mirabilis`);
}

/* --- MODEL 15: HAECKEL RADIOLARIA SILICEOUS SKELETON (Kunstformen der Natur) --- */
function drawRadiolariaPlate(ctx, pal, variant) {
  const cx = 472, cy = 200, R = 112;
  const sym = [12, 16, 10, 14, 12][variant % 5];
  const rot0 = (variant % 5) * 0.16;
  const rng = mulberry32(hashSeed("radio-" + variant));

  ctx.save();
  // Fine radial silicate spines with secondary micro-barbs
  for (let k = 0; k < sym; k++) {
    const a = rot0 + (k / sym) * Math.PI * 2;
    const isMajor = k % 2 === 0;
    const len = isMajor ? R * 1.48 : R * 1.24;
    const sx = cx + Math.cos(a) * R * 0.24, sy = cy + Math.sin(a) * R * 0.24;
    const ex = cx + Math.cos(a) * len, ey = cy + Math.sin(a) * len;
    ctx.strokeStyle = rgba(isMajor ? pal.ink : pal.accent, isMajor ? 0.78 : 0.56);
    ctx.lineWidth = isMajor ? 1.15 : 0.7;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();

    // Spine base collar + tapering barbs
    for (let b = 1; b <= 3; b++) {
      const br = R + b * (len - R) * 0.26;
      const bx = cx + Math.cos(a) * br, by = cy + Math.sin(a) * br;
      const bl = (4 - b) * 3.4;
      ctx.strokeStyle = rgba(pal.gold, 0.58);
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a + 0.75) * bl, by + Math.sin(a + 0.75) * bl);
      ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a - 0.75) * bl, by + Math.sin(a - 0.75) * bl);
      ctx.stroke();
    }
  }

  // Concentric spherical lattice shells
  const shells = [0.22, 0.44, 0.68, 0.88, 1.0];
  shells.forEach((f, idx) => {
    ctx.strokeStyle = rgba(idx === 4 ? pal.ink : (idx === 2 ? pal.gold : pal.inkSoft), idx === 4 ? 0.82 : 0.52);
    ctx.lineWidth = idx === 4 ? 1.2 : 0.7;
    ctx.beginPath(); ctx.arc(cx, cy, R * f, 0, Math.PI * 2); ctx.stroke();
  });

  // Geodesic pore matrix (Haeckel silica pores arranged in concentric rings)
  const poreRings = [
    { rf: 0.33, count: sym,     pr: 4.6 },
    { rf: 0.56, count: sym * 2, pr: 4.8 },
    { rf: 0.78, count: sym * 3, pr: 4.2 },
    { rf: 0.94, count: sym * 4, pr: 2.8 }
  ];
  poreRings.forEach((ring, rIdx) => {
    for (let i = 0; i < ring.count; i++) {
      const a = rot0 + ((i + (rIdx % 2) * 0.5) / ring.count) * Math.PI * 2;
      const px = cx + Math.cos(a) * R * ring.rf;
      const py = cy + Math.sin(a) * R * ring.rf;
      ctx.strokeStyle = rgba(rIdx % 2 === 0 ? pal.ink : pal.accent, 0.66);
      ctx.lineWidth = 0.72;
      ctx.beginPath(); ctx.arc(px, py, ring.pr, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = rgba(pal.gold, 0.35);
      ctx.lineWidth = 0.45;
      ctx.beginPath(); ctx.arc(px, py, ring.pr * 0.45, 0, Math.PI * 2); ctx.stroke();
    }
  });

  // Delicate spherical depth stippling
  for (let p = 0; p < 2200; p++) {
    const a = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * R;
    const edgeShade = Math.pow(rad / R, 1.6);
    if (rng() < 0.25 + edgeShade * 0.65) {
      ctx.fillStyle = rgba(pal.inkSoft, 0.16 + edgeShade * 0.28);
      ctx.fillRect(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, 0.85, 0.85);
    }
  }
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE XV", "HAECKEL RADIOLARIA · SILICA", `Kunstformen der Natur · Sym = ${sym}, Concentric Geodesic Shell`);
}

/* --- MODEL 17: PENTAGRAM OF VENUS (8-Year Earth-Venus Synodic Conjunction Rosette) --- */
function drawVenusPlate(ctx, pal, variant) {
  const cx = 472, cy = 200, R1 = 158;
  const ratioR = [0.723, 0.68, 0.74, 0.64, 0.723][variant % 5];
  const R2 = R1 * ratioR;
  const freqRatio = [13 / 8, 8 / 5, 13 / 8, 11 / 7, 13 / 8][variant % 5];
  const chords = 260;
  const rot0 = (variant % 5) * 0.22;

  ctx.save();
  // Ecliptic outer degree ring & orbital tracks
  ctx.strokeStyle = rgba(pal.ink, 0.72);
  ctx.lineWidth = 1.05;
  ctx.beginPath(); ctx.arc(cx, cy, R1, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = rgba(pal.gold, 0.64);
  ctx.lineWidth = 0.85;
  ctx.beginPath(); ctx.arc(cx, cy, R2, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = rgba(pal.inkFaint, 0.34);
  ctx.lineWidth = 0.55;
  ctx.beginPath(); ctx.arc(cx, cy, R1 + 7, 0, Math.PI * 2); ctx.stroke();

  for (let d = 0; d < 72; d++) {
    const a = (d / 72) * Math.PI * 2;
    const len = d % 6 === 0 ? 6.5 : 2.8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * R1, cy + Math.sin(a) * R1);
    ctx.lineTo(cx + Math.cos(a) * (R1 + len), cy + Math.sin(a) * (R1 + len));
    ctx.stroke();
  }

  // 260 Earth-Venus synodic chord lines forming the luminous 5-petal cardioid rosette
  const turns = 8;
  for (let i = 0; i < chords; i++) {
    const t = (i / chords) * turns * Math.PI * 2;
    const a1 = rot0 + t;
    const a2 = rot0 + t * freqRatio;
    const x1 = cx + Math.cos(a1) * R1, y1 = cy + Math.sin(a1) * R1;
    const x2 = cx + Math.cos(a2) * R2, y2 = cy + Math.sin(a2) * R2;
    const dist = Math.hypot(x2 - x1, y2 - y1) / (R1 + R2);
    const isNear = dist < 0.34;
    ctx.strokeStyle = rgba(isNear ? pal.gold : (i % 4 === 0 ? pal.accent : pal.inkSoft), isNear ? 0.50 : 0.24);
    ctx.lineWidth = isNear ? 0.72 : 0.46;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }

  // Heliocentric Sun core + 5 conjunction nodes
  ctx.fillStyle = rgba(pal.seal, 0.88);
  ctx.beginPath(); ctx.arc(cx, cy, 3.0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = rgba(pal.gold, 0.72);
  ctx.lineWidth = 0.75;
  ctx.beginPath(); ctx.arc(cx, cy, 7.5, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE XVII", "PENTAGRAM OF VENUS · 8:13", `r_V / r_E = ${ratioR.toFixed(3)},  T_E / T_V ≈ 13:8 · N = ${chords} chords`);
}


/* === V14 NEW PLATES START === */
function drawGumowskiPlate(ctx, pal, variant) {
  // 5 mathematically verified dramatic strange attractors (40x40 grid occupancy 388..868 cells)
  const presets = [
    { mu: -0.496, alpha: 0.008, sigma: 0.05, x0: 0.1, y0: 0.1, tx: 14.5, ty: -11.5, name: "5-WING STAR" },
    { mu: -0.770, alpha: 0.008, sigma: 0.05, x0: 0.1, y0: 0.1, tx: 13.5, ty: -10.0, name: "MYTHIC BIRD" },
    { mu: -0.800, alpha: 0.009, sigma: 0.05, x0: 0.0, y0: 1.0, tx: 14.0, ty: -9.5,  name: "FEATHERED CROSS" },
    { mu: -0.480, alpha: 0.008, sigma: 0.05, x0: 0.1, y0: 0.5, tx: 12.0, ty: -9.0,  name: "STAR BLOSSOM" },
    { mu: -0.620, alpha: 0.008, sigma: 0.05, x0: 0.1, y0: 0.1, tx: 12.5, ty: -9.5,  name: "WINGED ROSETTE" }
  ];
  const P = presets[variant % presets.length];
  const g = x => P.mu * x + (2 * (1 - P.mu) * x * x) / (1 + x * x);

  const N = 26000;
  const xs = new Float32Array(N);
  const ys = new Float32Array(N);
  let x = P.x0, y = P.y0;
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;

  for (let i = 0; i < N; i++) {
    const nx = y + P.alpha * (1 - P.sigma * y * y) * y + g(x);
    const ny = -x + g(nx);
    x = Number.isFinite(nx) ? Math.max(-45, Math.min(45, nx)) : P.x0;
    y = Number.isFinite(ny) ? Math.max(-45, Math.min(45, ny)) : P.y0;
    xs[i] = x; ys[i] = y;
    if (i > 40) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }

  const bx = 264, by = 32, bw = 388, bh = 322;
  const spanX = Math.max(4, maxX - minX);
  const spanY = Math.max(4, maxY - minY);
  const sc = Math.min((bw - 42) / spanX, (bh - 42) / spanY);
  const midX = (minX + maxX) * 0.5;
  const midY = (minY + maxY) * 0.5;
  const cx = bx + bw * 0.52;
  const cy = by + bh * 0.50;
  const toSX = vx => cx + (vx - midX) * sc;
  const toSY = vy => cy - (vy - midY) * sc;

  drawSubtleSurveyGrid(ctx, pal, bx, by, bw, bh, 48);

  ctx.save();
  // Engraved phase-plane axes with coordinate ticks (x_n, y_n)
  ctx.strokeStyle = rgba(pal.inkFaint, 0.44);
  ctx.lineWidth = 0.65;
  ctx.beginPath();
  ctx.moveTo(bx, by); ctx.lineTo(bx + bw, by);
  ctx.moveTo(bx + bw, by); ctx.lineTo(bx + bw, by + bh);
  ctx.stroke();

  ctx.fillStyle = rgba(pal.inkFaint, 0.62);
  ctx.font = '8px "IBM Plex Mono", monospace';
  for (let t = -30; t <= 30; t += 10) {
    const sx = toSX(t);
    if (sx > bx + 14 && sx < bx + bw - 14) {
      ctx.beginPath(); ctx.moveTo(sx, by); ctx.lineTo(sx, by + 5); ctx.stroke();
      ctx.fillText(String(t), sx - 6, by + 13);
    }
    const sy = toSY(t);
    if (sy > by + 14 && sy < by + bh - 14) {
      ctx.beginPath(); ctx.moveTo(bx + bw, sy); ctx.lineTo(bx + bw - 5, sy); ctx.stroke();
      ctx.fillText(String(t), bx + bw - 18, sy + 3);
    }
  }

  // Layer 1: Accent/seal transient trajectory spiraling cleanly into the strange attractor basin
  const tSteps = 30;
  let tx = P.tx, ty = P.ty;
  ctx.strokeStyle = rgba(pal.seal || pal.accent, 0.56);
  ctx.lineWidth = 0.78;
  ctx.beginPath();
  let prevX = Math.max(bx + 10, Math.min(bx + bw - 10, toSX(tx)));
  let prevY = Math.max(by + 10, Math.min(by + bh - 10, toSY(ty)));
  ctx.moveTo(prevX, prevY);
  for (let k = 0; k < tSteps; k++) {
    const nx = ty + P.alpha * (1 - P.sigma * ty * ty) * ty + g(tx);
    const ny = -tx + g(nx);
    tx = Number.isFinite(nx) ? Math.max(-35, Math.min(35, nx)) : P.x0;
    ty = Number.isFinite(ny) ? Math.max(-35, Math.min(35, ny)) : P.y0;
    const curX = Math.max(bx + 10, Math.min(bx + bw - 10, toSX(tx)));
    const curY = Math.max(by + 10, Math.min(by + bh - 10, toSY(ty)));
    ctx.lineTo(curX, curY);
    if (k < 15 && Math.hypot(curX - prevX, curY - prevY) > 12) {
      const ang = Math.atan2(curY - prevY, curX - prevX);
      ctx.moveTo(curX, curY);
      ctx.lineTo(curX - Math.cos(ang - 0.36) * 5.4, curY - Math.sin(ang - 0.36) * 5.4);
      ctx.moveTo(curX, curY);
      ctx.lineTo(curX - Math.cos(ang + 0.36) * 5.4, curY - Math.sin(ang + 0.36) * 5.4);
      ctx.moveTo(curX, curY);
    }
    prevX = curX; prevY = curY;
  }
  ctx.stroke();

  // Layer 2: High-density copperplate stippled strange attractor
  for (let i = 45; i < N; i++) {
    const px = toSX(xs[i]);
    const py = toSY(ys[i]);
    if (px < bx + 4 || px > bx + bw - 4 || py < by + 4 || py > by + bh - 4) continue;
    const isCore = i % 10 === 0;
    ctx.fillStyle = isCore ? rgba(pal.gold, 0.56) : rgba(pal.ink, 0.46);
    ctx.fillRect(px, py, isCore ? 1.12 : 0.90, isCore ? 1.12 : 0.90);
  }
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE XVIII", `GUMOWSKI–MIRA ATTRACTOR · ${P.name}`, `μ = ${P.mu.toFixed(3)},  α = ${P.alpha},  σ = ${P.sigma} · N = ${N.toLocaleString()} pts`);
}
function drawChladniPlate(ctx, pal, variant) {
  const modes = [
    { n: 3, m: 5, s: -1 },
    { n: 2, m: 5, s:  1 },
    { n: 3, m: 7, s: -1 },
    { n: 4, m: 7, s:  1 },
    { n: 5, m: 8, s: -1 }
  ];
  const M = modes[variant % modes.length];
  const cx = 468, cy = 198, R = 148;
  const grid = 96;
  const step = (R * 2) / grid;
  const f = (u, v) =>
    Math.cos(M.n * Math.PI * u) * Math.cos(M.m * Math.PI * v) +
    M.s * Math.cos(M.m * Math.PI * u) * Math.cos(M.n * Math.PI * v);

  ctx.save();
  // Engraved resonant brass plate frame (outer circle + inner square resonator)
  ctx.strokeStyle = rgba(pal.ink, 0.62);
  ctx.lineWidth = 1.05;
  ctx.strokeRect(cx - R, cy - R, R * 2, R * 2);
  ctx.strokeStyle = rgba(pal.gold, 0.48);
  ctx.lineWidth = 0.55;
  ctx.strokeRect(cx - R - 5, cy - R - 5, (R + 5) * 2, (R + 5) * 2);
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.98, 0, Math.PI * 2); ctx.stroke();

  // Marching-squares zero-contour nodal lines + sand-grain stippling
  ctx.strokeStyle = rgba(pal.ink, 0.72);
  ctx.lineWidth = 0.82;
  ctx.beginPath();
  for (let j = 0; j < grid; j++) {
    for (let i = 0; i < grid; i++) {
      const u0 = -1 + (2 * i) / grid, u1 = -1 + (2 * (i + 1)) / grid;
      const v0 = -1 + (2 * j) / grid, v1 = -1 + (2 * (j + 1)) / grid;
      const a = f(u0, v0), b = f(u1, v0), c = f(u1, v1), d = f(u0, v1);
      const pts = [];
      const interp = (p0, p1, vA, vB) => p0 + (p1 - p0) * (vA / (vA - vB));
      if ((a < 0) !== (b < 0)) pts.push([interp(cx - R + i * step, cx - R + (i + 1) * step, a, b), cy - R + j * step]);
      if ((b < 0) !== (c < 0)) pts.push([cx - R + (i + 1) * step, interp(cy - R + j * step, cy - R + (j + 1) * step, b, c)]);
      if ((c < 0) !== (d < 0)) pts.push([interp(cx - R + (i + 1) * step, cx - R + i * step, c, d), cy - R + (j + 1) * step]);
      if ((d < 0) !== (a < 0)) pts.push([cx - R + i * step, interp(cy - R + (j + 1) * step, cy - R + j * step, d, a)]);
      if (pts.length >= 2) {
        ctx.moveTo(pts[0][0], pts[0][1]);
        ctx.lineTo(pts[1][0], pts[1][1]);
        if (pts.length === 4) {
          ctx.moveTo(pts[2][0], pts[2][1]);
          ctx.lineTo(pts[3][0], pts[3][1]);
        }
      }
      if (Math.abs(a) < 0.085) {
        ctx.fillStyle = rgba(pal.accent, 0.34);
        ctx.fillRect(cx - R + i * step, cy - R + j * step, 1.0, 1.0);
      }
    }
  }
  ctx.stroke();

  // Central nodal anchor node
  ctx.fillStyle = rgba(pal.seal || pal.gold, 0.82);
  ctx.beginPath(); ctx.arc(cx, cy, 3.0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE XIX", `CHLADNI ACOUSTIC NODAL PLATE`, `cos(${M.n}πx)cos(${M.m}πy) ${M.s > 0 ? "+" : "−"} cos(${M.m}πx)cos(${M.n}πy) = 0`);
}

function drawHarmonographPlate(ctx, pal, variant) {
  const presets = [
    { f1: 2.002, f2: 3.000, f3: 3.001, f4: 2.000, p1: 0.4, p2: 1.1, p3: 0.0, p4: 1.57, label: "2:3 FIFTH" },
    { f1: 3.002, f2: 4.000, f3: 4.003, f4: 3.000, p1: 0.2, p2: 1.57, p3: 0.7, p4: 0.0, label: "3:4 FOURTH" },
    { f1: 4.001, f2: 5.000, f3: 5.002, f4: 4.000, p1: 0.6, p2: 0.9, p3: 1.4, p4: 0.2, label: "4:5 THIRD" },
    { f1: 3.001, f2: 5.000, f3: 5.002, f4: 3.000, p1: 0.0, p2: 1.2, p3: 0.5, p4: 1.57, label: "3:5 SIXTH" },
    { f1: 2.001, f2: 5.000, f3: 3.002, f4: 4.000, p1: 0.8, p2: 0.3, p3: 1.1, p4: 0.6, label: "POLY-RATIO" }
  ];
  const P = presets[variant % presets.length];
  const cx = 468, cy = 200, A = 84;
  drawSubtleSurveyGrid(ctx, pal, 260, 26, 400, 340, 50);

  ctx.save();
  // Outer calibration circle & pendulum axes
  ctx.strokeStyle = rgba(pal.inkFaint, 0.34);
  ctx.lineWidth = 0.55;
  ctx.beginPath(); ctx.arc(cx, cy, 158, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 166, cy); ctx.lineTo(cx + 166, cy);
  ctx.moveTo(cx, cy - 166); ctx.lineTo(cx, cy + 166);
  ctx.stroke();

  const steps = 4200, dt = 0.022;
  const d1 = 0.012, d2 = 0.011;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const t = i * dt;
    const e1 = Math.exp(-d1 * t), e2 = Math.exp(-d2 * t);
    const x = cx + A * (Math.sin(P.f1 * t + P.p1) * e1 + Math.sin(P.f2 * t + P.p2) * e2);
    const y = cy + A * (Math.sin(P.f3 * t + P.p3) * e1 + Math.sin(P.f4 * t + P.p4) * e2);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = rgba(pal.ink, 0.54);
  ctx.lineWidth = 0.52;
  ctx.stroke();

  // Secondary luminous gold trace (first 900 steps)
  ctx.beginPath();
  for (let i = 0; i <= 900; i++) {
    const t = i * dt;
    const e1 = Math.exp(-d1 * t), e2 = Math.exp(-d2 * t);
    const x = cx + A * (Math.sin(P.f1 * t + P.p1) * e1 + Math.sin(P.f2 * t + P.p2) * e2);
    const y = cy + A * (Math.sin(P.f3 * t + P.p3) * e1 + Math.sin(P.f4 * t + P.p4) * e2);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = rgba(pal.gold, 0.58);
  ctx.lineWidth = 0.65;
  ctx.stroke();
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE XX", `DAMPED HARMONOGRAPH · ${P.label}`, `x(t)=Σ Aᵢ sin(fᵢt+φᵢ)e^(−dᵢt) · ${steps} steps`);
}

function drawAstrolabeRetePlate(ctx, pal, variant) {
  const cx = 470, cy = 200, R = 152;
  const latDeg = [35, 38, 41, 45, 51][variant % 5];
  const rot = (variant % 5) * 0.42;

  ctx.save();
  // Mater outer degree bezel (360° in 5° ticks)
  ctx.strokeStyle = rgba(pal.ink, 0.72);
  ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = rgba(pal.gold, 0.62);
  ctx.lineWidth = 0.75;
  ctx.beginPath(); ctx.arc(cx, cy, R - 11, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.62, 0, Math.PI * 2); ctx.stroke(); // Equator
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.36, 0, Math.PI * 2); ctx.stroke(); // Tropic of Cancer

  for (let d = 0; d < 72; d++) {
    const a = (d / 72) * Math.PI * 2;
    const len = d % 6 === 0 ? 11 : (d % 3 === 0 ? 6.5 : 3.5);
    ctx.strokeStyle = rgba(pal.ink, d % 6 === 0 ? 0.65 : 0.34);
    ctx.lineWidth = d % 6 === 0 ? 0.75 : 0.45;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    ctx.lineTo(cx + Math.cos(a) * (R - len), cy + Math.sin(a) * (R - len));
    ctx.stroke();
  }

  // Clipped interior stereographic tympan (almucantars & azimuths)
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R - 12, 0, Math.PI * 2); ctx.clip();
  ctx.strokeStyle = rgba(pal.inkFaint, 0.34);
  ctx.lineWidth = 0.48;
  for (let k = 1; k <= 9; k++) {
    const rad = 18 + k * 19;
    const oy = cy - 42 + k * 6.5;
    ctx.beginPath(); ctx.arc(cx, oy, rad, 0, Math.PI * 2); ctx.stroke();
  }
  // Meridian & prime vertical
  ctx.beginPath();
  ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R);
  ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy);
  ctx.stroke();
  ctx.restore();

  // Eccentric Ecliptic Zodiac Ring (Rete)
  const ecR = R * 0.56;
  const ecX = cx + Math.cos(rot - 0.8) * 26;
  const ecY = cy + Math.sin(rot - 0.8) * 26;
  ctx.strokeStyle = rgba(pal.gold, 0.82);
  ctx.lineWidth = 1.15;
  ctx.beginPath(); ctx.arc(ecX, ecY, ecR, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = rgba(pal.ink, 0.58);
  ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.arc(ecX, ecY, ecR - 9, 0, Math.PI * 2); ctx.stroke();
  for (let z = 0; z < 12; z++) {
    const a = rot + (z / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(ecX + Math.cos(a) * (ecR - 9), ecY + Math.sin(a) * (ecR - 9));
    ctx.lineTo(ecX + Math.cos(a) * ecR, ecY + Math.sin(a) * ecR);
    ctx.stroke();
  }

  // 8 Fixed-Star Rete Pointers (curved flame daggers)
  const stars = [0.2, 0.95, 1.75, 2.5, 3.3, 4.1, 4.9, 5.65];
  stars.forEach((ang, i) => {
    const a = ang + rot;
    const baseR = i % 2 === 0 ? ecR : R - 16;
    const bx = (i % 2 === 0 ? ecX : cx) + Math.cos(a) * baseR;
    const by = (i % 2 === 0 ? ecY : cy) + Math.sin(a) * baseR;
    const tipR = baseR * 0.72;
    const tx = cx + Math.cos(a + 0.14) * tipR;
    const ty = cy + Math.sin(a + 0.14) * tipR;
    ctx.strokeStyle = rgba(pal.accent, 0.72);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo((bx + tx) * 0.5 + 6, (by + ty) * 0.5 - 6, tx, ty);
    ctx.stroke();
    ctx.fillStyle = rgba(pal.seal || pal.gold, 0.86);
    ctx.beginPath(); ctx.arc(tx, ty, 2.2, 0, Math.PI * 2); ctx.fill();
  });

  // Alidade rule & central pivot pin
  ctx.strokeStyle = rgba(pal.ink, 0.72);
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(rot + 0.4) * (R - 4), cy - Math.sin(rot + 0.4) * (R - 4));
  ctx.lineTo(cx + Math.cos(rot + 0.4) * (R - 4), cy + Math.sin(rot + 0.4) * (R - 4));
  ctx.stroke();
  ctx.fillStyle = rgba(pal.gold, 0.9);
  ctx.beginPath(); ctx.arc(cx, cy, 4.0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE XXI", `PLANISPHERIC ASTROLABE · φ = ${latDeg}°N`, `Stereographic Tympan, Ecliptic Rete & 8 Fixed Stars`);
}

function drawPortolanPlate(ctx, pal, variant) {
  const cx = 470, cy = 200, R = 150;
  const rot = (variant % 5) * (Math.PI / 16);

  ctx.save();
  // 16 Satellite Wind-Rose Rhumb Web (authentic Mediterranean Portolan chart)
  const satPts = [];
  for (let i = 0; i < 16; i++) {
    const a = rot + (i / 16) * Math.PI * 2;
    satPts.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]);
  }
  for (let i = 0; i < 16; i++) {
    for (let j = i + 2; j < 16; j++) {
      if ((j - i) % 3 !== 0 && (j - i) !== 8) continue;
      const isCard = i % 4 === 0 && j % 4 === 0;
      ctx.strokeStyle = rgba(isCard ? pal.accent : (i % 2 === 0 ? pal.gold : pal.inkFaint), isCard ? 0.34 : 0.18);
      ctx.lineWidth = isCard ? 0.65 : 0.38;
      ctx.beginPath();
      ctx.moveTo(satPts[i][0], satPts[i][1]);
      ctx.lineTo(satPts[j][0], satPts[j][1]);
      ctx.stroke();
    }
  }

  // Outer perimeter circle + 16 satellite compass pips
  ctx.strokeStyle = rgba(pal.ink, 0.56);
  ctx.lineWidth = 0.85;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = rgba(pal.gold, 0.45);
  ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.arc(cx, cy, R + 6, 0, Math.PI * 2); ctx.stroke();
  satPts.forEach(([sx, sy], idx) => {
    ctx.fillStyle = rgba(idx % 4 === 0 ? pal.seal || pal.accent : pal.gold, 0.72);
    ctx.beginPath(); ctx.arc(sx, sy, idx % 4 === 0 ? 2.6 : 1.5, 0, Math.PI * 2); ctx.fill();
  });

  // Central 32-Point Analog Copperplate Hatched Compass Rose (zero flat digital fills!)
  const drawStarTier = (n, outerR, innerR, offset, hatchCol, hatchCount, outlineOp) => {
    for (let i = 0; i < n; i++) {
      const a = rot + offset + (i / n) * Math.PI * 2;
      const aL = a - Math.PI / n, aR = a + Math.PI / n;
      const tx = cx + Math.cos(a) * outerR, ty = cy + Math.sin(a) * outerR;
      const lx = cx + Math.cos(aL) * innerR, ly = cy + Math.sin(aL) * innerR;
      const rx = cx + Math.cos(aR) * innerR, ry = cy + Math.sin(aR) * innerR;

      // Left shaded facet: fine parallel copperplate engraving hatch lines
      ctx.strokeStyle = hatchCol;
      ctx.lineWidth = 0.44;
      ctx.beginPath();
      for (let h = 1; h < hatchCount; h++) {
        const t = h / hatchCount;
        const p1x = cx + (tx - cx) * t, p1y = cy + (ty - cy) * t;
        const p2x = lx + (tx - lx) * t, p2y = ly + (ty - ly) * t;
        ctx.moveTo(p1x, p1y); ctx.lineTo(p2x, p2y);
      }
      ctx.stroke();

      // Delicate etched outline of both left & right facets
      ctx.strokeStyle = rgba(pal.ink, outlineOp);
      ctx.lineWidth = 0.56;
      ctx.beginPath();
      ctx.moveTo(cx, cy); ctx.lineTo(tx, ty); ctx.lineTo(lx, ly); ctx.closePath();
      ctx.moveTo(cx, cy); ctx.lineTo(tx, ty); ctx.lineTo(rx, ry); ctx.closePath();
      ctx.stroke();
    }
  };
  drawStarTier(16, 66, 16, Math.PI / 16, rgba(pal.inkFaint, 0.34), 6,  0.34);
  drawStarTier(8,  96, 22, Math.PI / 8,  rgba(pal.gold, 0.46),     10, 0.44);
  drawStarTier(4, 126, 24, -Math.PI / 2, rgba(pal.ink, 0.48),      14, 0.56);

  // Center jewel
  ctx.fillStyle = rgba(pal.seal || pal.accent, 0.88);
  ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = rgba(pal.gold, 0.85);
  ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.arc(cx, cy, 9.5, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  drawPlateCaption(ctx, pal, "PLATE XXII", "PORTOLAN 32-WIND COMPASS & RHUMBS", `16-Node Mediterranean Rhumb Network · 32 Cardinal & Half-Winds`);
}
/* === V14 NEW PLATES END === */

const MATH_DRAWERS = {
  lorenz: drawLorenzPlate,
  blackhole: drawBlackHolePlate,
  flamm: drawFlammPlate,
  bifurcation: drawBifurcationPlate,
  clifford: drawCliffordPlate,
  snowflake: drawSnowflakePlate,
  zeta: drawZetaPlate,
  galaxy: drawGalaxyPlate,
  hopf: drawHopfPlate,
  poincare: drawPoincarePlate,
  interference: drawInterferencePlate,
  phyllotaxis: drawPhyllotaxisPlate,
  nautilus: drawNautilusPlate,
  apollonian: drawApollonianPlate,
  radiolaria: drawRadiolariaPlate,
  orbital: drawOrbitalPlate,
  venus: drawVenusPlate,
  gumowski: drawGumowskiPlate,
  chladni: drawChladniPlate,
  harmonograph: drawHarmonographPlate,
  astrolabe_rete: drawAstrolabeRetePlate,
  portolan: drawPortolanPlate
};

const STYLE_MODEL_POOLS = {
  "sf-edition":        ["blackhole", "galaxy", "flamm", "orbital", "gumowski", "harmonograph"],
  "astrolabe":         ["astrolabe_rete", "venus", "portolan", "galaxy", "poincare"],
  "lone-trail":        ["gumowski", "galaxy", "venus", "flamm", "harmonograph", "lorenz"],
  "swiss-grid":        ["harmonograph", "gumowski", "bifurcation", "lorenz", "chladni", "zeta"],
  "aegir-iberia":      ["portolan", "nautilus", "radiolaria", "gumowski", "interference"],
  "boreal-sami":       ["snowflake", "galaxy", "clifford", "orbital", "hopf"],
  "siracusa-carnival": ["gumowski", "harmonograph", "chladni", "lorenz", "clifford"],
  "leithanien":        ["chladni", "harmonograph", "interference", "hopf", "venus"],
  "sagrada-gaudi":     ["chladni", "gumowski", "harmonograph", "phyllotaxis", "astrolabe_rete"],
  "laterano":          ["chladni", "astrolabe_rete", "venus", "poincare", "hopf"],
  "kjerag":            ["snowflake", "poincare", "hopf", "flamm", "galaxy"],
  "persian":           ["astrolabe_rete", "poincare", "apollonian", "chladni", "venus"],
  "byzantine":         ["poincare", "apollonian", "venus", "hopf"],
  "hellenic":          ["apollonian", "nautilus", "poincare", "venus", "flamm"],
  "botanical":         ["phyllotaxis", "radiolaria", "nautilus", "snowflake", "apollonian"],
  "incunabula":        ["portolan", "astrolabe_rete", "venus", "apollonian", "harmonograph"],
  "washi":             ["apollonian", "snowflake", "nautilus", "phyllotaxis", "interference"],
  "sinosphere":        ["apollonian", "snowflake", "lorenz", "interference", "venus"],
  "tibetan":           ["snowflake", "poincare", "apollonian", "hopf", "venus"]
};

const DOMAIN_MODEL_BIAS = {
  math: ["gumowski", "chladni", "harmonograph", "zeta", "poincare", "hopf", "apollonian"],
  phil: ["poincare", "hopf", "lorenz", "blackhole", "flamm", "galaxy"],
  life: ["phyllotaxis", "radiolaria", "nautilus", "snowflake", "clifford", "orbital"],
  hist: ["portolan", "astrolabe_rete", "venus", "nautilus", "apollonian", "poincare"],
  lang: ["interference", "clifford", "zeta", "phyllotaxis", "hopf"],
  art:  ["chladni", "harmonograph", "gumowski", "snowflake", "nautilus", "phyllotaxis"]
};

function selectMathModelId(style, work, seed) {
  if (VIS_CFG.mathModel && VIS_CFG.mathModel !== "auto") {
    if (VIS_CFG.mathModel === "all-cycle") {
      return MATH_MODEL_IDS[seed % MATH_MODEL_IDS.length];
    }
    if (MATH_DRAWERS[VIS_CFG.mathModel]) return VIS_CFG.mathModel;
  }
  const stylePool = STYLE_MODEL_POOLS[style] || MATH_MODEL_IDS;
  const domPool = work && work.domain && DOMAIN_MODEL_BIAS[work.domain] ? DOMAIN_MODEL_BIAS[work.domain] : null;
  if (domPool) {
    const overlap = stylePool.filter(id => domPool.includes(id));
    if (overlap.length > 0) return overlap[seed % overlap.length];
    const merged = stylePool.concat(domPool);
    return merged[seed % merged.length];
  }
  return stylePool[seed % stylePool.length];
}

function renderMathPlateDataUrl(modelId, variant, pal, finish, seed) {
  const drawer = MATH_DRAWERS[modelId] || drawLorenzPlate;
  const fin = finish || VIS_CFG.mathFinish || "etching";
  const iStep = Math.round(Math.max(0.35, Math.min(2.2, Number(VIS_CFG.intensity) || 1.0)) * 10);
  const iScale = iStep / 10;
  const cacheKey = `${modelId}|${variant}|${fin}|${pal.sig}|i${iStep}`;
  if (MATH_PLATE_CACHE.has(cacheKey)) {
    const hit = MATH_PLATE_CACHE.get(cacheKey);
    MATH_PLATE_CACHE.delete(cacheKey);
    MATH_PLATE_CACHE.set(cacheKey, hit);
    return hit;
  }

  const cv = document.createElement("canvas");
  cv.width = PW * PLATE_DPR;
  cv.height = PH * PLATE_DPR;
  const ctx = cv.getContext("2d");
  ctx.scale(PLATE_DPR, PLATE_DPR);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  try {
    drawer(ctx, pal, variant);
    applyPlatePrintFinish(ctx, pal, fin, seed);
    /* V18_INTENSITY_AWARE_INTAGLIO_INK */
    const imgData = ctx.getImageData(0, 0, cv.width, cv.height);
    const d = imgData.data;
    const cw = cv.width;
    const boost = Math.max(0, (iScale - 1.0) / 1.2);
    const fade = Math.min(1.0, iScale);
    const gamma = iScale >= 1.0 ? (0.68 - boost * 0.26) : (0.68 + (1.0 - fade) * 0.22);
    const mult  = iScale >= 1.0 ? (0.96 + boost * 0.48) : (0.96 * (0.42 + fade * 0.58));
    const cap   = iScale >= 1.0 ? (0.86 + boost * 0.14) : (0.86 * (0.46 + fade * 0.54));
    const maxA  = Math.round(cap * 255);
    const grainBase = 0.84 + boost * 0.08;
    const grainSpan = 0.20 - boost * 0.06;
    for (let i = 3, p = 0; i < d.length; i += 4, p++) {
      const a = d[i];
      if (a > 0) {
        const u = a / 255;
        const lifted = Math.min(cap, Math.pow(u, gamma) * mult);
        // Subtle analog copperplate cotton-paper tooth & drypoint fiber modulation on ink
        const px = p % cw, py = (p / cw) | 0;
        const h = ((px * 374761393 + py * 668265263) ^ (px * 1274126177)) >>> 0;
        const grain = grainBase + ((h & 255) / 255) * grainSpan;
        const outA = lifted * grain * 255;
        d[i] = outA > maxA ? maxA : (outA | 0);
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } catch (err) {
    console.warn("[ATH_ART] math plate render error:", modelId, err);
  }

  const url = cv.toDataURL("image/png");
  MATH_PLATE_CACHE.set(cacheKey, url);
  if (MATH_PLATE_CACHE.size > MATH_CACHE_MAX) {
    const firstKey = MATH_PLATE_CACHE.keys().next().value;
    MATH_PLATE_CACHE.delete(firstKey);
  }
  return url;
}

function buildCoordOverlaySvg(style, seed) {
  const deg = 12 + (seed % 78);
  const code = `SEC.${String((seed % 94) + 6).padStart(2, "0")}`;
  const isTech = style === "sf-edition" || style === "lone-trail" || style === "swiss-grid" || style === "laterano" || style === "aegir-iberia";
  const op = isTech ? "0.24" : "0.14";
  return `<svg class="art-coord-svg" viewBox="0 0 680 420" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
    <g stroke="currentColor" fill="none" opacity="${op}" stroke-width="0.6">
      <line x1="652" y1="14" x2="668" y2="14"/><line x1="668" y1="14" x2="668" y2="30"/>
      <line x1="660" y1="36" x2="668" y2="36"/><line x1="664" y1="48" x2="668" y2="48"/>
      <line x1="664" y1="60" x2="668" y2="60"/><line x1="660" y1="72" x2="668" y2="72"/>
      ${isTech ? `<circle cx="654" cy="40" r="6" stroke-dasharray="2 2"/><line x1="644" y1="40" x2="664" y2="40"/>` : ""}
    </g>
    <text x="664" y="26" text-anchor="end" fill="currentColor" opacity="${op}" font-family="IBM Plex Mono, monospace" font-size="7.5" letter-spacing="1.2">${code} · ${deg}°N</text>
  </svg>`;
}

/* ============================================================================
   3. PUBLIC-DOMAIN ARCHIVAL ARTWORK CATALOG (Optional Photo Overlay)
   ============================================================================ */
const PD_ART_CATALOG = {
  "sf-edition": [
    "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e1/FullMoon2010.jpg/640px-FullMoon2010.jpg",
    "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3f/Hubble_Ultra_Deep_Field_part_d_STScI-PRC2004-07d.jpg/640px-Hubble_Ultra_Deep_Field_part_d_STScI-PRC2004-07d.jpg"
  ],
  "astrolabe": [
    "https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/Cellarius_ptolemaic_system.jpg/640px-Cellarius_ptolemaic_system.jpg"
  ],
  "botanical": [
    "https://upload.wikimedia.org/wikipedia/commons/thumb/7/73/Haeckel_Radiolaria.jpg/640px-Haeckel_Radiolaria.jpg",
    "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3e/Haeckel_Discomedusae_8.jpg/640px-Haeckel_Discomedusae_8.jpg"
  ],
  "hellenic": [
    "https://upload.wikimedia.org/wikipedia/commons/thumb/d/da/The_Parthenon_in_Athens.jpg/640px-The_Parthenon_in_Athens.jpg"
  ],
  "laterano": [
    "https://upload.wikimedia.org/wikipedia/commons/thumb/9/9e/Pantheon_Rome_dome.jpg/640px-Pantheon_Rome_dome.jpg"
  ],
  "leithanien": [
    "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a3/Bach_autograph_BWV1001.jpg/640px-Bach_autograph_BWV1001.jpg"
  ],
  "washi": [
    "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0a/The_Great_Wave_off_Kanagawa.jpg/640px-The_Great_Wave_off_Kanagawa.jpg"
  ],
  "default": [
    "https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/Cellarius_ptolemaic_system.jpg/640px-Cellarius_ptolemaic_system.jpg"
  ]
};

function pickPdPhotoUrl(style, seed) {
  const custom = getCustomArtDataUrl();
  if (custom) return custom;
  const pool = PD_ART_CATALOG[style] || PD_ART_CATALOG.default;
  return pool[seed % pool.length];
}

/* ============================================================================
   4. PRIMARY-SOURCE INSCRIPTIONS ACROSS ALL 18 ARCHITECTURAL STYLES
   ============================================================================ */
const STYLE_INSCRIPTIONS = {
  "hellenic": {
    motto: "ΜΗΔΕΙΣ ΑΓΕΩΜΕΤΡΗΤΟΣ ΕΙΣΙΤΩ",
    epigraph: "Μηδεὶς ἀγεωμέτρητος εἰσίτω μοῦ τὴν στέγην.",
    epiNote: "PLATO · ACADEMIA",
    colophon: "ΑΘΗΝΑΙΟΝ · ΠΑΡΝΑΣΣΟΣ · CODEX HELLENICUS"
  },
  "incunabula": {
    motto: "VERBA VOLANT, SCRIPTA MANENT",
    epigraph: "Littera scripta manet; in lumine tuo videbimus lumen.",
    epiNote: "INCUNABULA · XV SAEC.",
    colophon: "IMPRESSUM IN OFFICINA ATHENAEI · FOLIO"
  },
  "botanical": {
    motto: "NATURA NON FACIT SALTUS",
    epigraph: "Nomina si nescis, perit et cognitio rerum.",
    epiNote: "CAROLUS LINNAEUS · 1751",
    colophon: "HERBARIUM ET ATLAS NATURALIS · TABULA"
  },
  "astrolabe": {
    motto: "AD ASTRA PER ASPERA",
    epigraph: "Sphaera cuius centrum ubique, circumferentia nusquam.",
    epiNote: "ALMAGESTUM · PLANISPHAERIUM",
    colophon: "EPHEMERIDES COELESTES · MERIDIANUS"
  },
  "persian": {
    motto: "بایزید · حکمت و هندسه",
    epigraph: "Knowledge is a light cast into the geometry of being.",
    epiNote: "BAYT AL-HIKMA · BAGHDAD",
    colophon: "DIWAN AL-ATHENAEUM · MUQARNAS FOLIO"
  },
  "byzantine": {
    motto: "ΕΝ ΤΟΥΤΩ ΝΙΚΑ · ΣΟΦΙΑ",
    epigraph: "Φῶς Χριστοῦ φαίνει πᾶσιν — Ἡ Σοφία ᾠκοδόμησεν ἑαυτῇ οἶκον.",
    epiNote: "CONSTANTINOPOLIS · CODEX",
    colophon: "SCRIPTORIUM IMPERIALE · CHRYSOGRAPHIA"
  },
  "washi": {
    motto: "温故知新・和紙袋綴",
    epigraph: "道可道非常道 — 典籍を繙き、理の脈を辿る。",
    epiNote: "和装本・版心魚尾",
    colophon: "雅典書院蔵版・楮紙摺"
  },
  "sinosphere": {
    motto: "格物致知・宋版刻本",
    epigraph: "博學之、審問之、慎思之、明辨之、篤行之。",
    epiNote: "中庸・宋槧本體例",
    colophon: "四庫書目・雅典書院刊"
  },
  "tibetan": {
    motto: "ཤེས་རབ་ · PECHA FOLIO",
    epigraph: "Form is emptiness, emptiness is form; clarity abides in method.",
    epiNote: "NALANDA · PECHA TRADITION",
    colophon: "DHARMA-ARCHIVE · WOODBLOCK EDITION"
  },
  "swiss-grid": {
    motto: "TYPOGRAPHISCHE ORDNUNG",
    epigraph: "Grid systems are an aid, not a guarantee — clarity reveals structure.",
    epiNote: "JOSEF MÜLLER-BROCKMANN",
    colophon: "MODULAR EDITION · RASTER 12/8 · CH"
  },
  "sf-edition": {
    motto: "SPECULATIVE MONOGRAPH SERIES",
    epigraph: "The universe began as an enormous breath being held.",
    epiNote: "MONOGRAPH · SPECULATIVE ARCHIVE",
    colophon: "ATHENAEUM SF EDITION · SILVER SPINE"
  },
  "lone-trail": {
    motto: "GOODNIGHT, TERRA · ORBITAL LOG",
    epigraph: "Beyond the false sky lies the silent arithmetic of the stars.",
    epiNote: "RHINE LAB · TRAJECTORY RECORD",
    colophon: "TRIMOUNT ARCHIVE · ALTITUDE TELEMETRY"
  },
  "aegir-iberia": {
    motto: "ABYSSUS ABYSSUM INVOCAT",
    epigraph: "Across the silent bathymetry, the lighthouse keeps its bearing.",
    epiNote: "AEGIR HYDROGRAPHY · PHAROS",
    colophon: "IBERIAN NAUTICAL CHART · DEEP SOUNDING"
  },
  "laterano": {
    motto: "LEX · SANCTUM ET CALCULUS",
    epigraph: "Ordo, lux, et consonantia — omnis numerus est lex.",
    epiNote: "LATERANO · CODEX THEOLOGICUS",
    colophon: "ARCHIVUM APOSTOLICUM · ALABASTER EDITION"
  },
  "leithanien": {
    motto: "HARMONIA MUNDI · PARTITUR",
    epigraph: "Die Musik ist eine verborgene arithmetische Übung der Seele.",
    epiNote: "G. W. LEIBNIZ · LEITHANIEN",
    colophon: "ZWILLINGSTÜRME · PARTITUR-AUSGABE"
  },
  "kjerag": {
    motto: "KARLAN · ALTUM SILENTIUM",
    epigraph: "Where snow seals the ridge, every line stands bare against the sky.",
    epiNote: "MOUNT KARLAN · MONASTERY",
    colophon: "KJERAG ALPINE CHRONICLE · STONE PRESS"
  },
  "boreal-sami": {
    motto: "BOREALIS · AURORA ET RUNA",
    epigraph: "Under the polar arc, the snowfield remembers every crossing.",
    epiNote: "INFY ICEFIELD · BOREAL LOG",
    colophon: "SAMI EXPEDITION FOLIO · NORTH LATITUDE"
  },
  "siracusa-carnival": {
    motto: "NOTTE DI SIRACUSA · ATTO I",
    epigraph: "Ogni maschera nasconde una legge; ogni legge scrive un dramma.",
    epiNote: "TEATRO DI SIRACUSA",
    colophon: "EDIZIONE NOTTURNA · STAMPA D'OMBRA"
  }
};

function getStyleInscriptions(style) {
  return STYLE_INSCRIPTIONS[style] || STYLE_INSCRIPTIONS.hellenic;
}

/* ============================================================================
   5. FOLIO ART LAYER HTML BUILDER
   ============================================================================ */
function buildFolioArtLayerHtml(style, work, opts) {
  let st = style, wk = work;
  if (style && typeof style === "object" && typeof work === "string") {
    wk = style; st = work;
  }
  st = String(st || (document.body && document.body.dataset.style) || "hellenic");
  const keyStr = wk ? `${wk.id || ""}|${wk.title || ""}|${wk.author || ""}|${wk.year || ""}` : st;
  const seed = hashSeed(`${st}::${keyStr}`);
  const pal = getThemeInkPalette();

  let photoHtml = "";
  if (VIS_CFG.photoOverlay) {
    const src = pickPdPhotoUrl(st, seed);
    if (src) {
      photoHtml = `<div class="art-photo-wrap"><img class="art-photo" src="${escAttr(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.classList.add('is-failed')"></div>`;
    }
  }

  let mathHtml = "";
  if (VIS_CFG.mathOverlay) {
    const modelId = selectMathModelId(st, wk, seed);
    const variant = (seed >>> 4) % 5;
    const finish = (opts && opts.finish) || VIS_CFG.mathFinish || "etching";
    const plateUrl = renderMathPlateDataUrl(modelId, variant, pal, finish, seed);
    mathHtml = `<img class="art-math-plate" data-model="${escAttr(modelId)}" data-finish="${escAttr(finish)}" src="${plateUrl}" alt="" decoding="async">`;
  }

  const coordHtml = buildCoordOverlaySvg(st, seed);
  return `<div class="folio-art-layer" aria-hidden="true">
    <div class="art-tex-overlay"></div>
    ${photoHtml}
    ${mathHtml}
    ${coordHtml}
    <div class="art-readability-veil"></div>
  </div>`;
}

/* ============================================================================
   6. VISUAL SETTINGS PANEL UI
   ============================================================================ */
function renderVisualSettingsPanel(container, onChange) {
  const el = typeof container === "string" ? document.querySelector(container) : container;
  if (!el) return;

  const modelOpts = MATH_MODEL_CATALOG.map(m =>
    `<option value="${escAttr(m.id)}"${VIS_CFG.mathModel === m.id ? " selected" : ""}>${escAttr(m.label)}</option>`
  ).join("");
  const finishOpts = MATH_FINISH_CATALOG.map(f =>
    `<option value="${escAttr(f.id)}"${VIS_CFG.mathFinish === f.id ? " selected" : ""}>${escAttr(f.label)}</option>`
  ).join("");
  const hasCustom = !!getCustomArtDataUrl();
  const pct = Math.round(VIS_CFG.intensity * 100);

  el.innerHTML = `<div class="ai-cfg-box ath-archival-panel">
    <div class="ai-prov-card">
      <div class="ai-prov-head">
        <strong style="font-size:12px;letter-spacing:0.06em;">数理図版・版画質感（全22種）</strong>
        <label style="display:inline-flex;align-items:center;gap:6px;font-size:11.5px;cursor:pointer;">
          <input type="checkbox" data-vis="mathOverlay"${VIS_CFG.mathOverlay ? " checked" : ""}> 表示する
        </label>
      </div>
      <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:var(--ink-soft);">
        <span>数理モデル選択</span>
        <select data-vis="mathModel" style="width:100%;padding:6px 8px;background:var(--desk);color:var(--ink);border:1px solid var(--rule-strong);font-family:var(--font-body);font-size:12px;">${modelOpts}</select>
      </label>
      <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:var(--ink-soft);">
        <span>版画の質感・粗さ仕上げ</span>
        <select data-vis="mathFinish" style="width:100%;padding:6px 8px;background:var(--desk);color:var(--ink);border:1px solid var(--rule-strong);font-family:var(--font-body);font-size:12px;">${finishOpts}</select>
      </label>
    </div>

    <div class="ai-prov-card">
      <div class="ai-prov-head">
        <strong style="font-size:12px;letter-spacing:0.06em;">背景アーカイブ図版（PD図版）</strong>
        <label style="display:inline-flex;align-items:center;gap:6px;font-size:11.5px;cursor:pointer;">
          <input type="checkbox" data-vis="photoOverlay"${VIS_CFG.photoOverlay ? " checked" : ""}> 重ねる
        </label>
      </div>
      <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:var(--ink-soft);">
        <span>質感・図版の濃さ：<strong class="numeral" data-vis-pct style="color:var(--ink)">${pct}%</strong></span>
        <input type="range" data-vis="intensity" min="0.35" max="2.2" step="0.05" value="${VIS_CFG.intensity}">
      </label>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:2px;">
        <label style="display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border:1px solid var(--rule-strong);background:var(--desk);color:var(--ink);font-size:11px;cursor:pointer;">
          <span>任意画像を背景に設定</span>
          <input type="file" data-vis="customFile" accept="image/*" style="display:none;">
        </label>
        ${hasCustom ? `<button type="button" data-vis="clearCustom" style="padding:4px 9px;border:1px solid var(--rule-strong);background:var(--folio);color:var(--seal);font-size:11px;cursor:pointer;">カスタム画像を解除</button>` : ""}
      </div>
      <div data-vis-msg style="font-size:10.5px;color:var(--ink-faint);min-height:14px;"></div>
    </div>
  </div>`;

  const notify = (msg) => {
    const mEl = el.querySelector("[data-vis-msg]");
    if (mEl && msg) mEl.textContent = msg;
    if (typeof onChange === "function") onChange({ ...VIS_CFG });
  };

  el.querySelector('[data-vis="mathOverlay"]')?.addEventListener("change", e => {
    VIS_CFG.mathOverlay = !!e.target.checked;
    saveVisCfg();
    notify("数理図版の表示設定を更新しました。");
  });
  el.querySelector('[data-vis="photoOverlay"]')?.addEventListener("change", e => {
    VIS_CFG.photoOverlay = !!e.target.checked;
    saveVisCfg();
    notify("背景図版の表示設定を更新しました。");
  });
  el.querySelector('[data-vis="mathModel"]')?.addEventListener("change", e => {
    VIS_CFG.mathModel = e.target.value;
    saveVisCfg();
    notify("数理モデルを切り替えました。");
  });
  el.querySelector('[data-vis="mathFinish"]')?.addEventListener("change", e => {
    VIS_CFG.mathFinish = e.target.value;
    MATH_PLATE_CACHE.clear();
    saveVisCfg();
    notify("版画の質感仕上げを更新しました。");
  });
  let intensityTimer = 0;
  el.querySelector('[data-vis="intensity"]')?.addEventListener("input", e => {
    VIS_CFG.intensity = Math.max(0.35, Math.min(2.2, Number(e.target.value) || 1.0));
    const pEl = el.querySelector("[data-vis-pct]");
    if (pEl) pEl.textContent = `${Math.round(VIS_CFG.intensity * 100)}%`;
    saveVisCfg();
    clearTimeout(intensityTimer);
    intensityTimer = setTimeout(() => {
      if (typeof onChange === "function") onChange({ ...VIS_CFG });
    }, 140);
  });
  el.querySelector('[data-vis="intensity"]')?.addEventListener("change", () => {
    notify("濃さ設定を保存しました。");
  });
  el.querySelector('[data-vis="customFile"]')?.addEventListener("change", e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 2.5 * 1024 * 1024) {
      notify("画像サイズは 2.5MB 以下にしてください。");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        localStorage.setItem(CUSTOM_IMG_KEY, String(reader.result || ""));
        renderVisualSettingsPanel(el, onChange);
        notify("カスタム背景画像を保存しました。");
      } catch {
        notify("保存容量の上限を超えたため保存できませんでした。");
      }
    };
    reader.onerror = () => notify("画像の読み込みに失敗しました。");
    reader.readAsDataURL(file);
  });
  el.querySelector('[data-vis="clearCustom"]')?.addEventListener("click", () => {
    try { localStorage.removeItem(CUSTOM_IMG_KEY); } catch {}
    renderVisualSettingsPanel(el, onChange);
    notify("カスタム背景画像を解除しました。");
  });
}

window.ATH_ART = {
  applyMaterialTexture,
  buildFolioArtLayerHtml,
  getStyleInscriptions,
  renderVisualSettingsPanel,
  clearMathPlateCache: () => MATH_PLATE_CACHE.clear(),
  getVisualConfig: () => ({ ...VIS_CFG })
};
})();
