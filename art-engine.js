/**
 * @file js/engines/art-engine.js
 * @role 手続き型紙質感タイル生成・数理図形SVG（ゼータ/クラドニ/ギリー等）・PD図版・一次史料碑文・視覚設定UI
 * @isolated true（独立IIFE）
 * @provides window.ATH_ART
 * @storage athenaeum_visual_cfg_v1, athenaeum_custom_art_v1
 * @do-not-break window.ATH_ART の公開メソッド名（applyMaterialTexture, buildFolioArtLayerHtml, getStyleInscriptions, renderVisualSettingsPanel）
 */
/* ============================================================================
   ATHENAEUM ART, MATERIAL TEXTURES, MATHEMATICAL GEOMETRY & HISTORICAL ENGINE
   (athenaeum-art.js)
   - Procedural seamless material texture generator (Kozo Washi, Laid Parchment,
     Alabaster, Obsidian Velvet, Matte Paper, Industrial Film, Halftone)
   - Work-seeded mathematical diagrams (Riemann Zeta critical line, Chladni
     resonance figures, Girih decagonal rosettes, Fibonacci phyllotaxis,
     Lorenz attractor, Wasan Sangaku circle chains)
   - Public-domain monochrome/high-key imagery + calculated coordinate block,
     wireframe & deconstructed-serif overlays (with clean offline fallback)
   - Deepened primary-source inscriptions across all 18 architectural styles
   ============================================================================ */
(() => {
"use strict";

const VIS_CFG_KEY = "athenaeum_visual_cfg_v1";
const CUSTOM_IMG_KEY = "athenaeum_custom_art_v1";

function loadVisCfg() {
  const def = { photoOverlay: true, intensity: 1.0, mathOverlay: true };
  try {
    const raw = JSON.parse(localStorage.getItem(VIS_CFG_KEY) || "null");
    if (raw && typeof raw === "object") {
      return {
        photoOverlay: raw.photoOverlay !== false,
        mathOverlay: raw.mathOverlay !== false,
        intensity: Math.max(0.35, Math.min(1.5, Number(raw.intensity) || 1.0))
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

  // Fine organic grain base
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
    // Handmade Kozo Washi fibers (curved translucent fiber strands + subtle bark flecks)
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
    // Natural kozo bark specks (chiri)
    for (let i = 0; i < 68; i++) {
      ctx.fillStyle = "rgba(92,72,46,0.36)";
      ctx.fillRect(rng() * size, rng() * size, 1 + rng() * 1.8, 0.8 + rng() * 1.2);
    }
  } else if (kind === "parchment") {
    // Laid paper horizontal wire lines + vertical chain lines + gentle foxing spots
    ctx.strokeStyle = "rgba(124,102,70,0.22)";
    ctx.lineWidth = 0.6;
    for (let y = 0; y < size; y += 5) {
      ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(size, y + 0.5); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(115,92,62,0.28)";
    for (let x = 24; x < size; x += 64) {
      ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, size); ctx.stroke();
    }
    for (let i = 0; i < 18; i++) {
      const x = rng() * size, y = rng() * size, r = 6 + rng() * 20;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(138,104,60,0.09)");
      g.addColorStop(1, "rgba(138,104,60,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === "stone") {
    // Weathered limestone / marble mineral speckles & faint fissures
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
    // Pure luminous micro-grain + subtle prism dust
    for (let i = 0; i < 45; i++) {
      const cols = ["rgba(36,132,240,0.11)", "rgba(212,164,56,0.12)", "rgba(255,255,255,0.35)"];
      ctx.fillStyle = cols[i % cols.length];
      ctx.beginPath(); ctx.arc(rng() * size, rng() * size, 0.6 + rng() * 1.2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === "velvet") {
    // Obsidian velvet grain + faint aged staff ruling + fine gold leaf dust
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
    // Precision drafting matte + micro scanline grid
    ctx.strokeStyle = "rgba(120,130,140,0.11)";
    ctx.lineWidth = 0.5;
    for (let y = 0; y < size; y += 8) {
      ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(size, y + 0.5); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(120,130,140,0.08)";
    for (let x = 0; x < size; x += 32) {
      ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, size); ctx.stroke();
    }
  } else if (kind === "halftone") {
    // Pop-noir newsprint halftone dots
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
   2. ADVANCED MATHEMATICAL DIAGRAM GENERATORS (Seeded by work ID & altitude)
   ============================================================================ */

/* 2-1. Riemann Zeta Critical Line Trajectory: zeta(1/2 + i*t) via Euler-accelerated Eta */
function evalZetaCritical(t) {
  // Compute Dirichlet eta(1/2 + i*t) = sum_{n=1}^N (-1)^(n-1) n^(-1/2 - i*t) with smooth cosine tail window
  const N = 42;
  let er = 0, ei = 0;
  for (let n = 1; n <= N; n++) {
    const sign = (n & 1) ? 1 : -1;
    // Smooth Lanczos/Hann window on last 14 terms suppresses Gibbs oscillation
    const w = n > N - 14 ? 0.5 * (1 + Math.cos(Math.PI * (n - (N - 14)) / 14)) : 1;
    const amp = (sign * w) / Math.sqrt(n);
    const ang = -t * Math.log(n);
    er += amp * Math.cos(ang);
    ei += amp * Math.sin(ang);
  }
  // 1 - 2^(1 - s) = 1 - sqrt(2) * e^(-i*t*ln(2))
  const s2 = Math.SQRT2;
  const a2 = -t * Math.LN2;
  const dr = 1 - s2 * Math.cos(a2);
  const di = -s2 * Math.sin(a2);
  const den = dr * dr + di * di + 1e-9;
  return {
    re: (er * dr + ei * di) / den,
    im: (ei * dr - er * di) / den
  };
}

function buildZetaSvg(seed, alt) {
  const cx = 420, cy = 195, scale = 54;
  const tStart = 0.6 + (seed % 7) * 0.2;
  const tEnd = 34.5 + Math.min(10, (alt / 2450) * 10);
  const steps = 360;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = tStart + (i / steps) * (tEnd - tStart);
    const z = evalZetaCritical(t);
    const x = cx + z.re * scale;
    const y = cy - z.im * scale;
    if (isFinite(x) && isFinite(y) && Math.abs(x - cx) < 280 && Math.abs(y - cy) < 200) {
      pts.push(`${pts.length ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`);
    }
  }
  // Conformal grid circles + critical zeros axis
  return `<svg class="art-math-svg" viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <g fill="none" stroke="var(--accent)" opacity="0.22">
      <line x1="${cx}" y1="18" x2="${cx}" y2="362" stroke-width="0.6" stroke-dasharray="3,4"/>
      <line x1="170" y1="${cy}" x2="585" y2="${cy}" stroke-width="0.6" stroke-dasharray="3,4"/>
      <circle cx="${cx}" cy="${cy}" r="${scale}" stroke-width="0.5" opacity="0.5"/>
      <circle cx="${cx}" cy="${cy}" r="${scale * 2}" stroke-width="0.45" stroke-dasharray="2,5" opacity="0.4"/>
    </g>
    <path d="${pts.join("")}" fill="none" stroke="var(--accent)" stroke-width="1.35" opacity="0.62"/>
    <circle cx="${cx}" cy="${cy}" r="3.4" fill="none" stroke="var(--seal)" stroke-width="1.2" opacity="0.72"/>
    <circle cx="${cx}" cy="${cy}" r="1.2" fill="var(--seal)" opacity="0.85"/>
    <text x="${cx + 8}" y="${cy - 8}" fill="var(--ink-faint)" font-size="8" font-family="var(--font-mono)" opacity="0.68">ζ(1/2 + it) · ZERO LOCUS</text>
  </svg>`;
}

/* 2-2. Chladni Acoustic Resonance Nodal Lines (Leithanien) */
function buildChladniSvg(seed, alt) {
  const pairs = [[2, 5], [3, 7], [4, 7], [3, 8], [5, 8], [2, 7], [5, 9]];
  const [n, m] = pairs[(seed + Math.floor(alt / 350)) % pairs.length];
  const N = 46, bx = 355, by = 32, sz = 225;
  const f = (u, v) => Math.cos(n * Math.PI * u) * Math.cos(m * Math.PI * v) - Math.cos(m * Math.PI * u) * Math.cos(n * Math.PI * v);
  const segs = [];
  for (let j = 0; j < N; j++) {
    const v0 = j / N, v1 = (j + 1) / N;
    for (let i = 0; i < N; i++) {
      const u0 = i / N, u1 = (i + 1) / N;
      const f0 = f(u0, v0), f1 = f(u1, v0), f2 = f(u1, v1), f3 = f(u0, v1);
      const code = (f0 >= 0 ? 8 : 0) | (f1 >= 0 ? 4 : 0) | (f2 >= 0 ? 2 : 0) | (f3 >= 0 ? 1 : 0);
      if (code === 0 || code === 15) continue;
      const ip = (a, b) => Math.abs(b - a) < 1e-6 ? 0.5 : Math.max(0.02, Math.min(0.98, -a / (b - a)));
      const T = [bx + (u0 + ip(f0, f1) / N) * sz, by + v0 * sz];
      const R = [bx + u1 * sz, by + (v0 + ip(f1, f2) / N) * sz];
      const B = [bx + (u0 + ip(f3, f2) / N) * sz, by + v1 * sz];
      const L = [bx + u0 * sz, by + (v0 + ip(f0, f3) / N) * sz];
      const ps = [];
      if (code === 1 || code === 14) ps.push([L, B]);
      else if (code === 2 || code === 13) ps.push([B, R]);
      else if (code === 3 || code === 12) ps.push([L, R]);
      else if (code === 4 || code === 11) ps.push([T, R]);
      else if (code === 5) ps.push([L, T], [B, R]);
      else if (code === 6 || code === 9) ps.push([T, B]);
      else if (code === 7 || code === 8) ps.push([L, T]);
      else if (code === 10) ps.push([L, B], [T, R]);
      for (const [a, b] of ps) segs.push(`M${a[0].toFixed(1)},${a[1].toFixed(1)}L${b[0].toFixed(1)},${b[1].toFixed(1)}`);
    }
  }
  return `<svg class="art-math-svg" viewBox="0 0 600 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect x="${bx}" y="${by}" width="${sz}" height="${sz}" fill="none" stroke="var(--gold)" stroke-width="0.7" opacity="0.22"/>
    <path d="${segs.join("")}" fill="none" stroke="var(--gold)" stroke-width="1.2" opacity="0.54"/>
    <circle cx="${bx + sz / 2}" cy="${by + sz / 2}" r="3.2" fill="var(--seal)" opacity="0.65"/>
    <text x="${bx + sz}" y="${by + sz + 14}" text-anchor="end" fill="var(--gold)" font-size="8" font-family="var(--font-mono)" opacity="0.65">CHLADNI MODE (${n}, ${m}) · RESONANZ</text>
  </svg>`;
}

/* 2-3. Girih Decagonal Star Rosette (Persian / Byzantine / Kjerag) */
function buildGirihSvg(seed) {
  const cx = 470, cy = 185, R = 132, kSym = (seed % 2 === 0) ? 10 : 12;
  let paths = "";
  for (let ring = 0; ring < 3; ring++) {
    const rOut = R * (1 - ring * 0.26), rIn = rOut * (ring === 0 ? 0.62 : 0.54);
    const pts = [];
    for (let i = 0; i < kSym * 2; i++) {
      const a = (i * Math.PI) / kSym + ring * (Math.PI / kSym);
      const rad = i % 2 === 0 ? rOut : rIn;
      pts.push(`${(cx + Math.cos(a) * rad).toFixed(1)},${(cy + Math.sin(a) * rad).toFixed(1)}`);
    }
    paths += `<polygon points="${pts.join(" ")}" fill="none" stroke="${ring === 1 ? "var(--accent)" : "var(--gold)"}" stroke-width="${ring === 0 ? 0.9 : 0.7}" opacity="${0.52 - ring * 0.06}"/>`;
  }
  for (let i = 0; i < kSym; i++) {
    const a1 = (i * 2 * Math.PI) / kSym, a2 = ((i + 3) * 2 * Math.PI) / kSym;
    paths += `<line x1="${(cx + Math.cos(a1) * R).toFixed(1)}" y1="${(cy + Math.sin(a1) * R).toFixed(1)}" x2="${(cx + Math.cos(a2) * R).toFixed(1)}" y2="${(cy + Math.sin(a2) * R).toFixed(1)}" stroke="var(--gold)" stroke-width="0.45" opacity="0.24"/>`;
  }
  return `<svg class="art-math-svg" viewBox="0 0 600 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <circle cx="${cx}" cy="${cy}" r="${R + 12}" fill="none" stroke="var(--gold)" stroke-width="0.6" stroke-dasharray="3,4" opacity="0.28"/>
    ${paths}
  </svg>`;
}

/* 2-4. Fibonacci Phyllotaxis & Golden Spiral (Botanical / Hellenic / Incunabula) */
function buildPhyllotaxisSvg(seed) {
  const cx = 472, cy = 186, goldenAng = 2.399963229728653;
  const phase = (seed % 360) * Math.PI / 180;
  let dots = "";
  for (let n = 1; n <= 160; n++) {
    const r = 8.4 * Math.sqrt(n);
    const a = n * goldenAng + phase;
    const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
    const rad = 0.7 + (n / 160) * 1.4;
    dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad.toFixed(2)}" fill="${n % 13 === 0 ? "var(--seal)" : "var(--gold)"}" opacity="${(0.18 + (n / 160) * 0.26).toFixed(2)}"/>`;
  }
  // Logarithmic golden spiral
  const sp = [];
  for (let i = 0; i <= 140; i++) {
    const th = i * 0.11;
    const r = 2.6 * Math.exp(0.30635 * th * 0.75);
    if (r > 155) break;
    sp.push(`${i === 0 ? "M" : "L"}${(cx + r * Math.cos(th + phase)).toFixed(1)},${(cy + r * Math.sin(th + phase)).toFixed(1)}`);
  }
  return `<svg class="art-math-svg" viewBox="0 0 600 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    ${dots}
    <path d="${sp.join("")}" fill="none" stroke="var(--accent)" stroke-width="0.9" opacity="0.32"/>
  </svg>`;
}

/* 2-5. Lorenz Attractor Orbit (Lone Trail / Aegir / Swiss Grid / Boreal Sami / Siracusa) */
function buildLorenzSvg(seed) {
  let x = 0.1 + (seed % 9) * 0.12, y = 0.2, z = 1.05;
  const sigma = 10, rho = 28, beta = 8 / 3, dt = 0.009;
  const pts = [];
  for (let i = 0; i < 950; i++) {
    const dx = sigma * (y - x), dy = x * (rho - z) - y, dz = x * y - beta * z;
    x += dx * dt; y += dy * dt; z += dz * dt;
    if (i > 120 && i % 2 === 0) {
      const px = 458 + x * 5.2, py = 300 - z * 4.9;
      pts.push(`${pts.length ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`);
    }
  }
  return `<svg class="art-math-svg" viewBox="0 0 600 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path d="${pts.join("")}" fill="none" stroke="var(--accent)" stroke-width="0.85" opacity="0.34"/>
  </svg>`;
}

/* 2-6. Wasan Sangaku Inscribed Circle Chain (Washi / Sinosphere / Tibetan) */
function buildSangakuSvg(seed) {
  const cx = 480, cy = 192, R = 108, n = 6 + (seed % 4);
  const sinT = Math.sin(Math.PI / n);
  const rInner = R * (1 - sinT) / (1 + sinT);
  const rChain = (R - rInner) * 0.5;
  const rMid = rInner + rChain;
  let circles = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="var(--ink-soft)" stroke-width="0.9" opacity="0.22"/>`;
  circles += `<circle cx="${cx}" cy="${cy}" r="${rInner.toFixed(1)}" fill="none" stroke="var(--seal)" stroke-width="0.8" opacity="0.26"/>`;
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n + (seed % 7) * 0.2;
    circles += `<circle cx="${(cx + Math.cos(a) * rMid).toFixed(1)}" cy="${(cy + Math.sin(a) * rMid).toFixed(1)}" r="${rChain.toFixed(1)}" fill="none" stroke="var(--ink-soft)" stroke-width="0.7" opacity="0.22"/>`;
  }
  return `<svg class="art-math-svg" viewBox="0 0 600 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${circles}</svg>`;
}

function buildMathOverlayHtml(style, work) {
  if (!VIS_CFG.mathOverlay) return "";
  const seed = hashSeed(work?.id || work?.title || style);
  const alt = Number(work?.altitude) || 500;
  if (style === "sf-edition" || style === "astrolabe") return buildZetaSvg(seed, alt);
  if (style === "leithanien") return buildChladniSvg(seed, alt);
  if (style === "persian" || style === "byzantine" || style === "kjerag") return buildGirihSvg(seed);
  if (style === "botanical" || style === "hellenic" || style === "incunabula") return buildPhyllotaxisSvg(seed);
  if (style === "washi" || style === "sinosphere" || style === "tibetan") return buildSangakuSvg(seed);
  return buildLorenzSvg(seed);
}

/* ============================================================================
   3. PUBLIC DOMAIN CURATED IMAGERY & CALCULATED COORDINATE / WIREFRAME OVERLAYS
   ============================================================================ */
// Established Public Domain (PD / CC0) works via Wikimedia Commons Special:FilePath
const PD_ART_BY_STYLE = {
  "sf-edition": [
    "https://commons.wikimedia.org/wiki/Special:FilePath/Vesalius_Fabrica_p559.jpg?width=900",
    "https://commons.wikimedia.org/wiki/Special:FilePath/Gray972.png?width=900"
  ],
  "laterano": [
    "https://commons.wikimedia.org/wiki/Special:FilePath/Albrecht_D%C3%BCrer_-_Praying_Hands,_1508_-_Google_Art_Project.jpg?width=900",
    "https://commons.wikimedia.org/wiki/Special:FilePath/Sainte-Chapelle_Upper_Chapel_Vault.jpg?width=900"
  ],
  "botanical": [
    "https://commons.wikimedia.org/wiki/Special:FilePath/Haeckel_Filicinae.jpg?width=900",
    "https://commons.wikimedia.org/wiki/Special:FilePath/Lilium_candidum_Redout%C3%A9.jpg?width=900"
  ],
  "leithanien": [
    "https://commons.wikimedia.org/wiki/Special:FilePath/Bach_BWV_1001_Adagio.jpg?width=900",
    "https://commons.wikimedia.org/wiki/Special:FilePath/Stephansdom_Wien_S%C3%BCdturm.jpg?width=900"
  ],
  "hellenic": [
    "https://commons.wikimedia.org/wiki/Special:FilePath/Delphi_Tholos_2005.jpg?width=900"
  ],
  "washi": [
    "https://commons.wikimedia.org/wiki/Special:FilePath/Great_Wave_off_Kanagawa2.jpg?width=900"
  ],
  "sinosphere": [
    "https://commons.wikimedia.org/wiki/Special:FilePath/Fan_Kuan_-_Travelers_Among_Mountains_and_Streams_-_Google_Art_Project.jpg?width=900"
  ],
  "lone-trail": [
    "https://commons.wikimedia.org/wiki/Special:FilePath/AS11-44-6551.jpg?width=900"
  ],
  "aegir-iberia": [
    "https://commons.wikimedia.org/wiki/Special:FilePath/Haeckel_Cephalopoda.jpg?width=900"
  ],
  "astrolabe": [
    "https://commons.wikimedia.org/wiki/Special:FilePath/Cellarius_Harmonia_Macrocosmica_-_Planisphaerium_Ptolemaicum.jpg?width=900"
  ],
  "incunabula": [
    "https://commons.wikimedia.org/wiki/Special:FilePath/Gutenberg_Bible,_Lenox_Copy,_New_York_Public_Library,_2009._Pic_01.jpg?width=900"
  ],
  "persian": [
    "https://commons.wikimedia.org/wiki/Special:FilePath/Shah_Mosque_Isfahan_dome_interior.jpg?width=900"
  ],
  "byzantine": [
    "https://commons.wikimedia.org/wiki/Special:FilePath/Hagia_Sophia_dome.jpg?width=900"
  ],
  "kjerag": [
    "https://commons.wikimedia.org/wiki/Special:FilePath/Matterhorn_from_Domh%C3%BCtte_-_2.jpg?width=900"
  ]
};

function buildCoordOverlaySvg(style, work) {
  const seed = hashSeed((work?.id || "") + style);
  const rng = mulberry32(seed);
  const alt = Number(work?.altitude) || 500;

  if (style === "laterano") {
    // Cybernetic Sanctuary: Radiant rays + skeletal wireframe nodes + cobalt diagonals + deconstructed serifs + circled indices
    const nodes = [
      [410 + (rng() - 0.5) * 30, 82 + (rng() - 0.5) * 20],
      [455 + (rng() - 0.5) * 28, 128 + (rng() - 0.5) * 20],
      [512 + (rng() - 0.5) * 24, 96 + (rng() - 0.5) * 20],
      [468 + (rng() - 0.5) * 25, 206 + (rng() - 0.5) * 24],
      [536 + (rng() - 0.5) * 24, 248 + (rng() - 0.5) * 24],
      [388 + (rng() - 0.5) * 26, 266 + (rng() - 0.5) * 24]
    ];
    const edges = [[0,1],[1,2],[1,3],[3,4],[3,5],[0,5]];
    const glyphs = ["L", "E", "X", "V", "R", "A"];
    const g1 = glyphs[seed % glyphs.length], g2 = glyphs[(seed + 2) % glyphs.length];
    return `<svg class="art-coord-svg" viewBox="0 0 600 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g stroke="rgba(212,164,56,0.22)" stroke-width="0.65">
        ${Array.from({ length: 11 }, (_, i) => {
          const ang = (-0.55 + i * 0.14);
          return `<line x1="120" y1="180" x2="${(120 + Math.cos(ang) * 520).toFixed(1)}" y2="${(180 + Math.sin(ang) * 520).toFixed(1)}"/>`;
        }).join("")}
      </g>
      <line x1="470" y1="0" x2="600" y2="96" stroke="#2484f0" stroke-width="1.4" opacity="0.65"/>
      <line x1="528" y1="0" x2="600" y2="52" stroke="#2484f0" stroke-width="0.7" opacity="0.45"/>
      <line x1="360" y1="360" x2="438" y2="210" stroke="#2484f0" stroke-width="0.75" opacity="0.38"/>
      <g stroke="rgba(21,24,33,0.34)" stroke-width="0.75" fill="none">
        ${edges.map(([a, b]) => `<line x1="${nodes[a][0].toFixed(1)}" y1="${nodes[a][1].toFixed(1)}" x2="${nodes[b][0].toFixed(1)}" y2="${nodes[b][1].toFixed(1)}"/>`).join("")}
        ${nodes.map((n, idx) => `<circle cx="${n[0].toFixed(1)}" cy="${n[1].toFixed(1)}" r="${idx === 1 || idx === 3 ? 8.5 : 4.2}"/>`).join("")}
      </g>
      <circle cx="${nodes[1][0].toFixed(1)}" cy="${nodes[1][1].toFixed(1)}" r="26" fill="none" stroke="rgba(212,164,56,0.45)" stroke-width="0.8" stroke-dasharray="2,3"/>
      <text x="536" y="74" fill="rgba(21,24,33,0.26)" font-family="'Cinzel','Playfair Display',serif" font-size="42" font-weight="700" transform="rotate(180 536 62)">${g1}</text>
      <text x="506" y="318" fill="rgba(36,132,240,0.22)" font-family="'Cinzel','Playfair Display',serif" font-size="38" font-weight="700" transform="scale(-1,1) translate(-1030,0)">${g2}</text>
      <text x="${(nodes[0][0] - 18).toFixed(1)}" y="${(nodes[0][1] - 8).toFixed(1)}" fill="rgba(21,24,33,0.58)" font-size="9" font-family="var(--font-mono)">❶</text>
      <text x="${(nodes[3][0] + 12).toFixed(1)}" y="${(nodes[3][1] + 4).toFixed(1)}" fill="rgba(21,24,33,0.58)" font-size="9" font-family="var(--font-mono)">❷</text>
      <text x="${(nodes[4][0] - 10).toFixed(1)}" y="${(nodes[4][1] + 18).toFixed(1)}" fill="#2484f0" font-size="8" font-family="var(--font-mono)" opacity="0.72">LEX // VERIFY.${alt}</text>
    </svg>`;
  }

  if (["botanical", "lone-trail", "aegir-iberia", "swiss-grid", "sf-edition"].includes(style)) {
    // Calculated bounding boxes + diagonal leader lines + micro monospace indices (A, C, F, I, R, Z)
    const letters = ["A", "C", "F", "I", "L", "R", "Z", "O"];
    const boxes = [
      { x: 356 + rng() * 34, y: 42 + rng() * 30, w: 86 + rng() * 38, h: 74 + rng() * 36 },
      { x: 432 + rng() * 36, y: 122 + rng() * 38, w: 94 + rng() * 44, h: 86 + rng() * 40 },
      { x: 382 + rng() * 42, y: 214 + rng() * 28, w: 78 + rng() * 40, h: 68 + rng() * 32 }
    ];
    let svg = `<svg class="art-coord-svg" viewBox="0 0 600 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">`;
    boxes.forEach((b, i) => {
      const lx = b.x + b.w, ly = b.y + b.h * (0.25 + i * 0.22);
      const ex = Math.min(586, lx + 42 + rng() * 36), ey = ly + (i % 2 === 0 ? -14 : 16);
      const lbl = letters[(seed + i * 3) % letters.length];
      svg += `<rect x="${b.x.toFixed(1)}" y="${b.y.toFixed(1)}" width="${b.w.toFixed(1)}" height="${b.h.toFixed(1)}" fill="none" stroke="var(--ink-soft)" stroke-width="0.85" opacity="0.58"/>`;
      svg += `<line x1="${lx.toFixed(1)}" y1="${ly.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="var(--ink-soft)" stroke-width="0.7" opacity="0.62"/>`;
      svg += `<circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="1.6" fill="var(--accent)" opacity="0.72"/>`;
      svg += `<text x="${(ex + 3).toFixed(1)}" y="${(ey + 3).toFixed(1)}" fill="var(--ink-soft)" font-size="8.5" font-family="var(--font-mono)" opacity="0.62">${lbl}</text>`;
    });
    // Crosshair & telemetry footer
    svg += `<text x="584" y="346" text-anchor="end" fill="var(--ink-faint)" font-size="8" font-family="var(--font-mono)" opacity="0.55">N38.53° E22.62° // ALT:${alt}M // IDX:${String(seed % 997).padStart(3, "0")}</text>`;
    svg += `</svg>`;
    return svg;
  }

  return "";
}

function buildProceduralEngravingFallback(style) {
  if (style === "sf-edition") {
    // Detailed anatomical lung / bronchial engraving lines for offline/fallback
    return `<svg class="art-photo" viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g fill="none" stroke="var(--ink-soft)" opacity="0.38">
        <path d="M475 36V138M467 36V134M483 36V134" stroke-width="1.6"/>
        <path d="M475 138L435 178M475 138L515 178" stroke-width="1.4"/>
        <path d="M465 92C412 104 378 164 384 246C388 294 422 316 458 308C466 266 468 186 465 92Z" stroke-width="1.2"/>
        <path d="M485 92C538 104 572 164 566 246C562 294 528 316 492 308C484 266 482 186 485 92Z" stroke-width="1.2"/>
        ${Array.from({length: 14}, (_, i) => {
          const y = 115 + i * 13;
          return `<path d="M392 ${y}Q428 ${y-8} 462 ${y+4}M558 ${y}Q522 ${y-8} 488 ${y+4}" stroke-width="0.65" stroke-dasharray="3,2"/>`;
        }).join("")}
        <path d="M435 178L406 212M435 178L426 232M418 198L398 242M515 178L544 212M515 178L524 232M532 198L552 242" stroke-width="0.9"/>
      </g>
    </svg>`;
  }
  if (style === "laterano") {
    // Gothic rose window + dove wing geometry fallback
    return `<svg class="art-photo" viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g fill="none" stroke="var(--gold)" opacity="0.36">
        <circle cx="468" cy="168" r="118" stroke-width="1.2"/>
        <circle cx="468" cy="168" r="88" stroke-width="0.9"/>
        <circle cx="468" cy="168" r="42" stroke-width="1.1"/>
        ${Array.from({length: 16}, (_, i) => {
          const a = (i * Math.PI) / 8;
          return `<line x1="${(468 + Math.cos(a)*42).toFixed(1)}" y1="${(168 + Math.sin(a)*42).toFixed(1)}" x2="${(468 + Math.cos(a)*118).toFixed(1)}" y2="${(168 + Math.sin(a)*118).toFixed(1)}" stroke-width="0.75"/>`;
        }).join("")}
      </g>
    </svg>`;
  }
  return "";
}

function buildFolioArtLayerHtml(style, work) {
  const customUrl = getCustomArtDataUrl();
  const list = PD_ART_BY_STYLE[style] || [];
  const seed = hashSeed(work?.id || work?.title || style);
  const pdUrl = customUrl || (list.length ? list[seed % list.length] : "");
  const fallbackUrl = (!customUrl && list.length > 1) ? list[(seed + 1) % list.length] : "";
  const showPhoto = VIS_CFG.photoOverlay && (Boolean(pdUrl) || style === "sf-edition" || style === "laterano");
  const onErrAttr = fallbackUrl
    ? `onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='${fallbackUrl}';}else{this.classList.add('is-failed');}"`
    : `onerror="this.classList.add('is-failed')"`;

  return `<div class="folio-art-layer" aria-hidden="true">
    <div class="art-tex-overlay"></div>
    ${showPhoto ? `<div class="art-photo-wrap">${buildProceduralEngravingFallback(style)}${pdUrl ? `<img class="art-photo" src="${pdUrl}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" ${onErrAttr}>` : ""}</div>` : ""}
    <div class="art-readability-veil"></div>
    ${buildMathOverlayHtml(style, work)}
    ${buildCoordOverlaySvg(style, work)}
  </div>`;
}

/* ============================================================================
   4. SPECIFICATION 4: PRIMARY-SOURCE INSCRIPTIONS & HISTORICAL MOTIFS
   ============================================================================ */
function getStyleInscriptions(style, work, idx = 0) {
  const alt = Number(work?.altitude) || 500;
  const seed = hashSeed((work?.id || "") + style);
  const rom = n => {
    let v = Math.max(1, Math.floor(n)), o = "";
    for (const [k, s] of [[1000,"M"],[900,"CM"],[500,"D"],[400,"CD"],[100,"C"],[90,"XC"],[50,"L"],[40,"XL"],[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]]) while (v >= k) { o += s; v -= k; }
    return o;
  };
  const shortTitle = String(work?.title || "阿典閣").replace(/[―—：:（(].*$/, "").slice(0, 7);

  if (style === "laterano") {
    const verses = [
      { lat: "IN PRINCIPIO ERAT VERBUM · ET VERBUM ERAT LEX", jp: "ヨハネ 1:1 / 前文明演算聖典" },
      { lat: "OMNIA IN MENSURA ET NUMERO ET PONDERE DISPOSUISTI", jp: "知恵の書 11:20 / 尺度と数の秩序" },
      { lat: "FIAT LUX // LEX SANCTA · CANON CALCULATIONIS", jp: "創世記 1:3 / 聖律演算照合" },
      { lat: "GLORIA IN EXCELSIS // PROTOCOL VII · ECCLESIA", jp: "公証人役場・第七聖堂議定書" }
    ];
    const v = verses[(seed + idx) % verses.length];
    return {
      runningLeft: `NOTARIUS PONTIFICIUS // CODEX CALCULATIONIS · FOL.${rom(idx + 1)}`,
      flavorBadge: `☀ LEX VERIFIED · ${alt}M`,
      theologyBar: `<div class="laterano-theology-bar"><strong>☩ ${v.lat}</strong><span>${v.jp}</span></div>`,
      epigraph: "",
      colophon: "SANCTUARIUM LATERANENSE · SUB LEGE PRIMA ET LUMINE PERPETUO",
      hanshinHtml: ""
    };
  }

  if (style === "leithanien") {
    const mottos = [
      { de: "PER ASPERA AD ASTRA", note: "苦難を経て星々へ" },
      { de: "SOLI DEO GLORIA · ZWINGLINGS-TURM", note: "バッハ自筆譜終止標語" },
      { de: "AUS DER TIEFE RUFE ICH", note: "詩篇130・深き淵より" },
      { de: "DER KLANG IST DAS GESETZ", note: "響きこそ律法なり" }
    ];
    const m = mottos[(seed + idx) % mottos.length];
    const dyn = alt <= 350 ? "pp · Adagio sostenuto"
      : alt <= 750 ? "mp · Andante cantabile"
      : alt <= 1300 ? "mf · Moderato espressivo"
      : alt <= 1850 ? "f · Allegro risoluto"
      : "ff · Maestoso";
    return {
      runningLeft: `ZWILLINGSTÜRME · OP. ${rom(40 + (seed % 50))} · TAKT ${idx + 1}`,
      flavorBadge: `|: ${dyn} :|`,
      theologyBar: "",
      epigraph: `<div class="folio-epigraph"><span>⚜ ${m.de}</span><span class="epi-note">${m.note} · ${dyn}</span></div>`,
      colophon: "KAISERLICHES ARCHIV ZU LEITHANIEN · FINE",
      hanshinHtml: ""
    };
  }

  if (style === "hellenic") {
    const maxims = [
      { gr: "ΓΝΩΘΙ ΣΕΑΥΤΟΝ", note: "汝自身を知れ（デルフォイ神殿碑文）" },
      { gr: "ΜΗΔΕΝ ΑΓΑΝ", note: "何事も度を過ごすな（デルフォイ神殿碑文）" },
      { gr: "ΠΑΝΤΑ ΡΕΙ ΚΑΙ ΟΥΔΕΝ ΜΕΝΕΙ", note: "万物は流転す（ヘラクレイトス断片）" }
    ];
    const mx = maxims[(seed + idx) % maxims.length];
    return {
      runningLeft: `ΑΘΗΝΑΙΟΝ · ΔΕΛΦΙΚΟΝ ΑΡΧΕΙΟΝ · ${rom(idx + 1)}`,
      flavorBadge: `△ ΠΑΡΝΑΣΣΟΣ ${alt}M`,
      theologyBar: "",
      epigraph: `<div class="folio-epigraph"><span>${mx.gr}</span><span class="epi-note">${mx.note}</span></div>`,
      colophon: "ΕΝ ΔΕΛΦΟΙΣ · ΜΟΥΣΕΙΟΝ ΚΑΙ ΒΙΒΛΙΟΘΗΚΗ",
      hanshinHtml: ""
    };
  }

  if (style === "washi" || style === "sinosphere") {
    const isWashi = style === "washi";
    const leafNum = idx + 1;
    const kanjiNums = ["一","二","三","四","五","六","七","八","九","十","十一","十二","十三","十四","十五","十六","十七","十八","十九","二十"];
    const cho = kanjiNums[idx] || String(leafNum);
    const hanshinHtml = `<div class="washo-hanshin" aria-hidden="true">
      <span class="gyobi">▼</span>
      <span>${shortTitle}</span>
      <span>第${cho}丁</span>
      <span class="gyobi">▲</span>
    </div>`;
    return {
      runningLeft: isWashi ? `阿典閣和本蔵書 · 四周双辺 第${cho}丁` : `宋版阿典閣刊本 · 巻之${cho}`,
      flavorBadge: isWashi ? `綴 第${cho}丁` : `版心 巻${cho}`,
      theologyBar: "",
      epigraph: "",
      colophon: isWashi ? "平安書院秘蔵 · 手漉楮紙和綴本" : "阿典閣校定木版刊行 · 宋藏書林",
      hanshinHtml
    };
  }

  if (style === "incunabula") {
    return {
      runningLeft: `INCIPIT EXCERPTUM · FOLIUM ${rom(idx + 1)}`,
      flavorBadge: `¶ RUBRICA · ${alt}M`,
      theologyBar: "",
      epigraph: `<div class="folio-epigraph"><span>¶ EX LIBRIS ATHENAEI · LITERIS ANTIQUIS</span><span class="epi-note">初期活版・赤黒二色摺</span></div>`,
      colophon: "EXPLICIT CODEX · IMPRESSUM IN ATHENAEUM · ANNO MMXXVI",
      hanshinHtml: ""
    };
  }

  if (style === "botanical") {
    return {
      runningLeft: `TABULA BOTANICA ${rom(idx + 1)} · SPECIMEN NO.${alt}`,
      flavorBadge: `❧ SYSTEMA NATURAE`,
      theologyBar: "",
      epigraph: `<div class="folio-epigraph"><span>CLASSIS PARNASSIA · ORDO SCIENTIARUM</span><span class="epi-note">銅版博物図譜・標本番号 ${alt}</span></div>`,
      colophon: "HERBARIUM ET ARCHIVUM HISTORIAE NATURALIS",
      hanshinHtml: ""
    };
  }

  if (style === "sf-edition") {
    return {
      runningLeft: `EXHALATION // PHASE-TRANSITION ARCHIVE`,
      flavorBadge: `◎ ζ(1/2+it) · ${alt}M`,
      theologyBar: "",
      epigraph: "",
      colophon: "ATHENAEUM SF EDITION · CRITICAL LINE SURVEY",
      hanshinHtml: ""
    };
  }

  if (style === "lone-trail") {
    const layer = alt <= 450 ? "TROPOSPHERE" : alt <= 1000 ? "STRATOSPHERE" : alt <= 1750 ? "MESOSPHERE" : "EXOSPHERE // APOGEE";
    return {
      runningLeft: `FLIGHT DATA FILE // PARNASSUS-01`,
      flavorBadge: `∞± ${layer}`,
      theologyBar: "",
      epigraph: `<div class="folio-epigraph"><span>TELEMETRY LOG // APOGEE ${alt}M · TRAJECTORY NOMINAL</span><span class="epi-note">ORBITAL MANUAL</span></div>`,
      colophon: "MISSION CONTROL // ALL SYSTEMS NOMINAL",
      hanshinHtml: ""
    };
  }

  if (style === "persian") {
    return {
      runningLeft: `BAYT AL-HIKMA — 知恵の館抄録 · ${rom(idx + 1)}`,
      flavorBadge: `❖ ギリー星文`,
      theologyBar: "",
      epigraph: `<div class="folio-epigraph"><span>طلب العلم فريضة — 知の探究は灯火なり</span><span class="epi-note">イスファハン幾何学書庫</span></div>`,
      colophon: "DAR AL-ILM · PARNASSUS OBSERVATORY",
      hanshinHtml: ""
    };
  }

  if (style === "byzantine") {
    return {
      runningLeft: `ΒΙΒΛΙΟΘΗΚΗ ΚΩΝΣΤΑΝΤΙΝΟΥΠΟΛΕΩΣ · ${rom(idx + 1)}`,
      flavorBadge: `✥ BASILEIA · ${alt}M`,
      theologyBar: "",
      epigraph: `<div class="folio-epigraph"><span>ΕΝ ΤΟΥΤΩ ΝΙΚΑ · ΣΟΦΙΑ ΘΕΟΥ</span><span class="epi-note">帝国書庫・金地聖堂写本</span></div>`,
      colophon: "SCRIPTORIUM IMPERIALE · CONSTANTINOPOLIS",
      hanshinHtml: ""
    };
  }

  if (style === "tibetan") {
    return {
      runningLeft: `貝葉経書庫 · 第${idx + 1}葉`,
      flavorBadge: `◈ 紺紙金泥`,
      theologyBar: "",
      epigraph: "",
      colophon: "雪山紺紙金泥経典 · 護持伝承",
      hanshinHtml: ""
    };
  }

  if (style === "aegir-iberia") {
    return {
      runningLeft: `AEGIR HYDRO-ARCHIVE // SECTOR ${rom(idx + 1)}`,
      flavorBadge: `DEPTH -${alt}M / ${Math.max(1, Math.round(alt / 10))} ATM`,
      theologyBar: "",
      epigraph: "",
      colophon: "ABYSSAL BATHYMETRY · SONAR LOCKED",
      hanshinHtml: ""
    };
  }

  if (style === "boreal-sami") {
    const runePairs = ["⟐ ᛉ + ᛟ ⟐", "⟐ ᚨ + ᚱ ⟐", "⟐ ᛏ + ᛚ ⟐", "⟐ ᛊ + ᛞ ⟐"];
    return {
      runningLeft: `BOREALIS OBSERVATIO // ${rom(idx + 1)}`,
      flavorBadge: runePairs[idx % runePairs.length],
      theologyBar: "",
      epigraph: "",
      colophon: "SUB AURORA BOREALI · TUNDRA FOLIO",
      hanshinHtml: ""
    };
  }

  if (style === "siracusa-carnival") {
    return {
      runningLeft: `CASE // 00278 · ACT ${rom(idx + 1)}`,
      flavorBadge: `♦ CARNEVALE · ACT ${rom(idx + 1)}`,
      theologyBar: "",
      epigraph: "",
      colophon: "NUOVA VOLSINII // ARCHIVIO TEATRALE",
      hanshinHtml: ""
    };
  }

  if (style === "kjerag") {
    return {
      runningLeft: `KARLAN SANCTUARY // SILVERHEART PASS ${rom(idx + 1)}`,
      flavorBadge: `◈ SANCTUM ${alt}M`,
      theologyBar: "",
      epigraph: "",
      colophon: "SUB MONTE KJERAG · EX LIBRIS KARLAN",
      hanshinHtml: ""
    };
  }

  if (style === "astrolabe") {
    return {
      runningLeft: `TABULA ASTROLABII · AZIMUTH ${(alt * 17) % 360}°`,
      flavorBadge: `⊕ ζ-MAP · ${alt}M`,
      theologyBar: "",
      epigraph: "",
      colophon: "HARMONIA MACROCOSMICA · PLANISPHAERIUM",
      hanshinHtml: ""
    };
  }

  return {
    runningLeft: `ATHENAEUM — EXCERPTA · ${rom(idx + 1)}`,
    flavorBadge: "",
    theologyBar: "",
    epigraph: "",
    colophon: "",
    hanshinHtml: ""
  };
}

/* ============================================================================
   5. SETTINGS MODAL VISUALS PANEL (Photo Toggle / Intensity / Custom Upload)
   ============================================================================ */
function renderVisualSettingsPanel(container, { onChange, toast }) {
  if (!container) return;
  const hasCustom = Boolean(getCustomArtDataUrl());
  const pctLabel = VIS_CFG.intensity <= 0.65 ? "控えめ" : VIS_CFG.intensity >= 1.25 ? "濃密" : "標準";

  container.innerHTML = `<div class="ai-cfg-box">
    <div style="font-size:12px;color:var(--gold);font-weight:600">§ 質感・数理図形・実図版オーバーレイ設定</div>
    <div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center;font-size:12px">
      <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer">
        <input type="checkbox" id="cfgPhotoOverlay" ${VIS_CFG.photoOverlay ? "checked" : ""} style="width:14px;height:14px;accent-color:var(--accent)">
        実図版（PD銅版画・聖堂・博物画）を重ねる
      </label>
      <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer">
        <input type="checkbox" id="cfgMathOverlay" ${VIS_CFG.mathOverlay ? "checked" : ""} style="width:14px;height:14px;accent-color:var(--accent)">
        数理図形（ゼータ関数・クラドニ・ギリー等）
      </label>
    </div>
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:12px">
      <span style="color:var(--ink-soft)">質感・装飾の濃さ：</span>
      <input type="range" id="cfgArtIntensity" min="0.4" max="1.45" step="0.15" value="${VIS_CFG.intensity}" style="flex:1;min-width:130px;accent-color:var(--accent)">
      <span class="numeral" id="cfgArtIntensityLbl" style="color:var(--gold);min-width:44px">${pctLabel}</span>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:11.5px">
      <button class="btn btn-sm btn-ghost" id="btnUploadCustomArt" type="button">↑ 任意の実図版をアップロード（モノクロ解析適用）</button>
      ${hasCustom ? `<button class="btn btn-sm btn-ghost" id="btnClearCustomArt" type="button">× 既定のPD図版に戻す</button>` : ""}
      <input type="file" id="inpCustomArt" accept="image/*" class="is-hidden">
    </div>
  </div>`;

  const pChk = container.querySelector("#cfgPhotoOverlay");
  const mChk = container.querySelector("#cfgMathOverlay");
  const rEl = container.querySelector("#cfgArtIntensity");
  const lbl = container.querySelector("#cfgArtIntensityLbl");

  if (pChk) pChk.onchange = () => { VIS_CFG.photoOverlay = pChk.checked; saveVisCfg(); if (onChange) onChange(); };
  if (mChk) mChk.onchange = () => { VIS_CFG.mathOverlay = mChk.checked; saveVisCfg(); if (onChange) onChange(); };
  if (rEl) rEl.oninput = () => {
    VIS_CFG.intensity = Number(rEl.value);
    if (lbl) lbl.textContent = VIS_CFG.intensity <= 0.65 ? "控えめ" : VIS_CFG.intensity >= 1.25 ? "濃密" : "標準";
    saveVisCfg();
  };
  const btnUp = container.querySelector("#btnUploadCustomArt");
  const inp = container.querySelector("#inpCustomArt");
  if (btnUp && inp) {
    btnUp.onclick = () => inp.click();
    inp.onchange = () => {
      const f = inp.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        const im = new Image();
        im.onload = () => {
          const maxSide = 960;
          const sc = Math.min(1, maxSide / Math.max(im.width, im.height));
          const cv = document.createElement("canvas");
          cv.width = Math.max(1, Math.round(im.width * sc));
          cv.height = Math.max(1, Math.round(im.height * sc));
          cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
          try {
            localStorage.setItem(CUSTOM_IMG_KEY, cv.toDataURL("image/jpeg", 0.78));
            VIS_CFG.photoOverlay = true;
            saveVisCfg();
            renderVisualSettingsPanel(container, { onChange, toast });
            if (onChange) onChange();
            if (toast) toast("カスタム図版を適用しました（端末内のみ保存）");
          } catch {
            if (toast) toast("画像サイズが大きすぎるため保存できませんでした");
          }
        };
        im.src = reader.result;
      };
      reader.readAsDataURL(f);
    };
  }
  const btnClr = container.querySelector("#btnClearCustomArt");
  if (btnClr) btnClr.onclick = () => {
    localStorage.removeItem(CUSTOM_IMG_KEY);
    renderVisualSettingsPanel(container, { onChange, toast });
    if (onChange) onChange();
    if (toast) toast("既定のパブリックドメイン図版へ戻しました");
  };
}

window.ATH_ART = {
  applyMaterialTexture,
  buildFolioArtLayerHtml,
  getStyleInscriptions,
  renderVisualSettingsPanel,
  getConfig: () => VIS_CFG
};
})();
