/**
 * @file js/ui/exlibris-share.js
 * @role 蔵書票PNG生成・引用カードPNG生成・ミニルートURL圧縮/展開/受領モーダル
 * @depends state-utils.js, ornaments.js, appearance.js, terrain.js, porticus-bird3d.js
 * @provides drawExLibrisCanvas, drawQuoteCardCanvas, exportQuoteCardPng, encodeMiniRoute, decodeMiniRoute, checkIncomingRouteHash
 * @do-not-break #routeImportModal, #routeImportBody, #route= ハッシュ形式
 */
"use strict";

/* === 13. FEATURE 4: EX-LIBRIS CANVAS & MINI-ROUTE URL SHARING === */
async function drawExLibrisCanvas(orientation, customQuote, opts = {}) {
  if (document.fonts?.ready) { try { await document.fonts.ready; } catch {} }
  const cs = getComputedStyle(document.body);
  const C = k => cs.getPropertyValue(k).trim();
  const desk = C("--desk") || "#0e1726", deskDeep = C("--desk-deep") || "#080f1a";
  const folio = C("--folio") || "#142136", folioAlt = C("--folio-alt") || "#1b2c46";
  const gold = C("--gold") || "#d5b470", accent = C("--accent") || "#64b5ba";
  const seal = C("--seal") || "#d47160", rule = C("--rule-strong") || "#4f6d91";
  const ink = C("--ink") || "#ebe5d6", inkSoft = C("--ink-soft") || "#c3baa5", inkFaint = C("--ink-faint") || "#8595a9";
  const isLand = orientation === "landscape";
  const W = isLand ? 1200 : 900, H = isLand ? 675 : 1200;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  const st = STATE.style, pad = isLand ? 34 : 42;

  const toRgb = (col, fb) => typeof parseColorRgb === "function" ? parseColorRgb(col, fb) : fb;
  const rgbaStr = (rgb, a = 1) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

  const folioRgb = toRgb(folio, [20, 33, 54]);
  const inkRgb = toRgb(ink, [235, 229, 214]);
  const goldRgb = toRgb(gold, [213, 180, 112]);
  const accentRgb = toRgb(accent, [100, 181, 186]);
  const ruleRgb = toRgb(rule, [79, 109, 145]);
  const isLightPaper = (folioRgb[0] * 0.299 + folioRgb[1] * 0.587 + folioRgb[2] * 0.114) > 140;

  // 1. Paper & Atmosphere Background (Radial Gradient + Grain + Subtle Survey Watermark)
  const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.35, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
  bgGrad.addColorStop(0, folioAlt); bgGrad.addColorStop(0.55, desk); bgGrad.addColorStop(1, deskDeep);
  ctx.fillStyle = bgGrad; ctx.fillRect(0, 0, W, H);

  const fGrad = ctx.createRadialGradient(W * 0.5, H * 0.32, 30, W * 0.5, H * 0.5, Math.max(W, H) * 0.7);
  fGrad.addColorStop(0, folioAlt); fGrad.addColorStop(0.45, folio); fGrad.addColorStop(1, desk);
  ctx.fillStyle = fGrad; ctx.fillRect(pad, pad, W - pad * 2, H - pad * 2);

  // Fine paper grain pattern
  try {
    const ncv = document.createElement("canvas"); ncv.width = 96; ncv.height = 96;
    const nctx = ncv.getContext("2d"), img = nctx.createImageData(96, 96);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const g = v > 0 ? 255 : 0;
      img.data[i] = g; img.data[i+1] = g; img.data[i+2] = g; img.data[i+3] = 11;
    }
    nctx.putImageData(img, 0, 0);
    ctx.fillStyle = ctx.createPattern(ncv, "repeat");
    ctx.fillRect(0, 0, W, H);
  } catch {}

  // Subtle cartographic compass/orbital watermark behind middle area
  ctx.save();
  const wmX = W * 0.5, wmY = isLand ? H * 0.52 : H * 0.52;
  const wmR = isLand ? 165 : 215;
  ctx.strokeStyle = rgbaStr(goldRgb, isLightPaper ? 0.14 : 0.11);
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(wmX, wmY, wmR, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([4, 6]);
  ctx.beginPath(); ctx.arc(wmX, wmY, wmR * 0.74, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(wmX - wmR - 18, wmY); ctx.lineTo(wmX + wmR + 18, wmY);
  ctx.moveTo(wmX, wmY - wmR - 18); ctx.lineTo(wmX, wmY + wmR + 18);
  ctx.stroke();
  ctx.restore();

  if (st === "washi") {
    ctx.save(); ctx.globalAlpha = 0.08; ctx.strokeStyle = accent; ctx.lineWidth = 1;
    for (let y = pad + 40; y < H - pad; y += 34) {
      for (let x = pad + ((y / 34) % 2 ? 0 : 28); x < W - pad; x += 56) {
        for (const r of [12, 20, 28]) { ctx.beginPath(); ctx.arc(x, y, r, Math.PI, 0); ctx.stroke(); }
      }
    }
    ctx.restore();
  }

  // 2. Culture-Specific Architectural Frame & Motifs
  ctx.save();
  if (st === "mesopotamia") {
    const cut = 26;
    const drawOct = (m, col, lw) => {
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
      ctx.moveTo(m+cut, m); ctx.lineTo(W-m-cut, m); ctx.lineTo(W-m, m+cut); ctx.lineTo(W-m, H-m-cut);
      ctx.lineTo(W-m-cut, H-m); ctx.lineTo(m+cut, H-m); ctx.lineTo(m, H-m-cut); ctx.lineTo(m, m+cut); ctx.closePath(); ctx.stroke();
    };
    drawOct(pad, gold, 3); drawOct(pad + 12, rule, 1.5);
  } else if (st === "sinosphere" || st === "ming-garden") {
    ctx.strokeStyle = rule; ctx.lineWidth = 4.5; ctx.strokeRect(pad, pad, W - pad*2, H - pad*2);
    ctx.strokeStyle = gold; ctx.lineWidth = 1.4; ctx.strokeRect(pad + 10, pad + 10, W - (pad+10)*2, H - (pad+10)*2);
    const sx = W - pad - 44, sy = H - pad - 96;
    ctx.fillStyle = seal; ctx.globalAlpha = 0.85;
    if (st === "ming-garden") { ctx.fillRect(sx, sy, 26, 60); ctx.fillStyle = folio; }
    else { ctx.strokeStyle = seal; ctx.lineWidth = 2; ctx.strokeRect(sx, sy, 26, 60); ctx.fillStyle = seal; }
    ctx.font = '600 16px "Zen Old Mincho", "Noto Serif JP", serif'; ctx.textAlign = "center";
    const stampChars = st === "ming-garden" ? ["雅","集"] : ["宋","藏"];
    ctx.fillText(stampChars[0], sx + 13, sy + 24); ctx.fillText(stampChars[1], sx + 13, sy + 48);
  } else if (st === "washi") {
    ctx.strokeStyle = rule; ctx.lineWidth = 2; ctx.strokeRect(pad, pad, W - pad*2, H - pad*2);
    ctx.strokeStyle = gold; ctx.lineWidth = 1; ctx.strokeRect(pad + 10, pad + 10, W - (pad+10)*2, H - (pad+10)*2);
    ctx.strokeStyle = accent; ctx.lineWidth = 3;
    const lx = pad + 24;
    ctx.beginPath(); ctx.moveTo(lx, pad + 12); ctx.lineTo(lx, H - pad - 12); ctx.stroke();
    [0.2, 0.4, 0.6, 0.8].forEach(t => {
      const yy = pad + (H - pad*2) * t;
      ctx.beginPath(); ctx.moveTo(pad, yy); ctx.lineTo(lx, yy); ctx.stroke();
      ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(lx, yy, 3.5, 0, Math.PI*2); ctx.fill();
    });
    ctx.strokeStyle = seal; ctx.lineWidth = 1.8; ctx.strokeRect(W - pad - 46, H - pad - 72, 24, 44);
    ctx.fillStyle = seal; ctx.font = '600 14px "Shippori Mincho", serif'; ctx.textAlign = "center";
    ctx.fillText("和", W - pad - 34, H - pad - 52); ctx.fillText("蔵", W - pad - 34, H - pad - 34);
  } else if (st === "egypt") {
    const r = 32;
    const roundRect = (m, col, lw) => {
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
      ctx.roundRect(m, m, W - m*2, H - m*2, r); ctx.stroke();
    };
    roundRect(pad, gold, 3.2); roundRect(pad + 12, accent, 1.5);
  } else if (st === "israel") {
    ctx.strokeStyle = gold; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(pad, pad); ctx.lineTo(pad, H-pad); ctx.moveTo(pad+10, pad); ctx.lineTo(pad+10, H-pad);
    ctx.moveTo(W-pad, pad); ctx.lineTo(W-pad, H-pad); ctx.moveTo(W-pad-10, pad); ctx.lineTo(W-pad-10, H-pad); ctx.stroke();
    ctx.strokeStyle = accent; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(pad, pad); ctx.lineTo(W-pad, pad); ctx.moveTo(pad, H-pad); ctx.lineTo(W-pad, H-pad); ctx.stroke();
  } else if (st === "byzantine") {
    ctx.strokeStyle = gold; ctx.lineWidth = 4; ctx.strokeRect(pad, pad, W - pad*2, H - pad*2);
    ctx.strokeStyle = accent; ctx.lineWidth = 1.6; ctx.strokeRect(pad + 12, pad + 12, W - (pad+12)*2, H - (pad+12)*2);
    ctx.strokeStyle = gold; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(W/2, pad + 110, Math.min(W - pad*2 - 80, 380)/2, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.arc(W/2, pad + 110, Math.min(W - pad*2 - 104, 356)/2, Math.PI, 0); ctx.stroke();
  } else if (st === "astrolabe") {
    ctx.strokeStyle = gold; ctx.lineWidth = 2; ctx.strokeRect(pad, pad, W - pad*2, H - pad*2);
    ctx.strokeStyle = accent; ctx.lineWidth = 1; ctx.strokeRect(pad + 10, pad + 10, W - (pad+10)*2, H - (pad+10)*2);
    ctx.save(); ctx.globalAlpha = 0.16; ctx.strokeStyle = gold; ctx.lineWidth = 1.2;
    [180, 250, 320].forEach(r => { ctx.beginPath(); ctx.arc(W/2, H/2, r, 0, Math.PI*2); ctx.stroke(); });
    ctx.restore();
  } else if (st === "mesoamerica") {
    ctx.strokeStyle = gold; ctx.lineWidth = 4; ctx.strokeRect(pad, pad, W - pad*2, H - pad*2);
    ctx.strokeStyle = seal; ctx.lineWidth = 2; ctx.strokeRect(pad + 12, pad + 12, W - (pad+12)*2, H - (pad+12)*2);
  } else if (st === "tibetan") {
    ctx.strokeStyle = gold; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(pad, pad); ctx.lineTo(W-pad, pad); ctx.moveTo(pad, H-pad); ctx.lineTo(W-pad, H-pad); ctx.stroke();
    ctx.strokeStyle = seal; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(pad, pad+10); ctx.lineTo(W-pad, pad+10); ctx.moveTo(pad, H-pad-10); ctx.lineTo(W-pad, H-pad-10); ctx.stroke();
    ctx.strokeStyle = rule; ctx.lineWidth = 1.4; ctx.strokeRect(pad + 16, pad + 16, W - (pad+16)*2, H - (pad+16)*2);
  } else if (st === "lone-trail") {
    ctx.strokeStyle = ink; ctx.lineWidth = 2.2; ctx.strokeRect(pad, pad, W - pad*2, H - pad*2);
    ctx.fillStyle = ink;
    ctx.fillRect(pad, pad, (W - pad*2) * 0.56, 14);
    ctx.fillRect(pad + (W - pad*2) * 0.59, pad, (W - pad*2) * 0.18, 14);
    ctx.fillStyle = "#f29100"; ctx.fillRect(pad + (W - pad*2) * 0.79, pad, (W - pad*2) * 0.13, 14);
    ctx.fillStyle = "#e5cf2c"; ctx.fillRect(pad + (W - pad*2) * 0.94, pad, (W - pad*2) * 0.06, 14);
    for (let y = pad + 34; y < H - pad - 34; y += 8) {
      const maj = (y - pad) % 32 === 0;
      ctx.fillStyle = maj ? "#f29100" : ink;
      ctx.fillRect(pad + 10, y, maj ? 14 : 6, maj ? 2.5 : 1.2);
    }
    ctx.strokeStyle = "#f29100"; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(pad + 28, pad + 26); ctx.lineTo(pad + 28, H - pad - 26); ctx.stroke();
  } else if (st === "siracusa-carnival") {
    ctx.save();
    ctx.fillStyle = "rgba(245,230,37,0.08)";
    ctx.beginPath(); ctx.moveTo(W * 0.62, pad); ctx.lineTo(W - pad, pad); ctx.lineTo(W - pad, H * 0.45); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(247,244,236,0.12)";
    for (let y = pad + 18; y < pad + 130; y += 14) for (let x = pad + 18; x < pad + 130; x += 14) { ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = "#f5e625"; ctx.lineWidth = 2.4; ctx.strokeRect(pad, pad, W - pad*2, H - pad*2);
    ctx.fillStyle = "#e5223c"; ctx.fillRect(pad, pad, W - pad*2, 14);
    ctx.fillStyle = "#f5e625"; ctx.fillRect(pad + (W - pad*2) * 0.72, pad, (W - pad*2) * 0.28, 14);
    ctx.fillStyle = "#f5e625"; ctx.font = '700 12px "IBM Plex Mono", monospace'; ctx.textAlign = "left";
    ctx.fillText("CASE // 00278 // CARNEVALE", pad + 16, pad + 34);
    ctx.restore();
  } else if (st === "kjerag") {
    ctx.strokeStyle = "#c69f59"; ctx.lineWidth = 2.8; ctx.strokeRect(pad, pad, W - pad*2, H - pad*2);
    ctx.strokeStyle = "#1c3f95"; ctx.lineWidth = 1.6; ctx.strokeRect(pad + 10, pad + 10, W - (pad+10)*2, H - (pad+10)*2);
    ctx.fillStyle = "#1c3f95"; ctx.fillRect(pad + 24, pad + 18, W - (pad + 24) * 2, 22);
    ctx.strokeStyle = "#c69f59"; ctx.lineWidth = 1.1;
    for (let x = pad + 24; x < W - pad - 24; x += 28) {
      ctx.beginPath(); ctx.moveTo(x, pad + 29); ctx.lineTo(x + 14, pad + 19); ctx.lineTo(x + 28, pad + 29); ctx.lineTo(x + 14, pad + 39); ctx.closePath(); ctx.stroke();
    }
    ctx.fillStyle = "#e04826";
    ctx.beginPath(); ctx.moveTo(W/2, pad + 22); ctx.lineTo(W/2 + 6, pad + 29); ctx.lineTo(W/2, pad + 36); ctx.lineTo(W/2 - 6, pad + 29); ctx.closePath(); ctx.fill();
    ctx.fillStyle = desk; ctx.strokeStyle = "#c69f59"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(pad, H / 2, 16, -Math.PI/2, Math.PI/2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(W - pad, H / 2, 16, Math.PI/2, -Math.PI/2); ctx.fill(); ctx.stroke();
  } else if (st === "boreal-sami") {
    const cut = 20;
    const bevPath = m => {
      ctx.beginPath();
      ctx.moveTo(m+cut,m); ctx.lineTo(W-m-cut,m); ctx.lineTo(W-m,m+cut); ctx.lineTo(W-m,H-m-cut);
      ctx.lineTo(W-m-cut,H-m); ctx.lineTo(m+cut,H-m); ctx.lineTo(m,H-m-cut); ctx.lineTo(m,m+cut);
      ctx.closePath();
    };
    // Soft vertical-fade aurora curtain clipped cleanly inside beveled frame (no hard horizontal seam)
    ctx.save();
    bevPath(pad); ctx.clip();
    const auH = isLand ? 220 : 300;
    const au1 = ctx.createRadialGradient(W * 0.24, pad + 30, 10, W * 0.24, pad + 60, W * 0.52);
    au1.addColorStop(0, "rgba(62,240,180,0.22)");
    au1.addColorStop(0.55, "rgba(122,215,240,0.09)");
    au1.addColorStop(1, "rgba(62,240,180,0)");
    ctx.fillStyle = au1; ctx.fillRect(pad, pad, W - pad*2, auH);
    const au2 = ctx.createRadialGradient(W * 0.78, pad + 40, 10, W * 0.78, pad + 70, W * 0.48);
    au2.addColorStop(0, "rgba(139,92,246,0.16)");
    au2.addColorStop(0.55, "rgba(122,215,240,0.07)");
    au2.addColorStop(1, "rgba(139,92,246,0)");
    ctx.fillStyle = au2; ctx.fillRect(pad, pad, W - pad*2, auH);
    ctx.restore();

    const drawBev = (m, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; bevPath(m); ctx.stroke(); };
    drawBev(pad, "#3ef0b4", 2.2); drawBev(pad + 10, gold, 1.1);
    [[pad+34,pad+34],[W-pad-34,pad+34],[pad+34,H-pad-34],[W-pad-34,H-pad-34]].forEach(([x,y]) => {
      ctx.strokeStyle = "#3ef0b4"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x, y-13); ctx.lineTo(x+9, y); ctx.lineTo(x, y+13); ctx.lineTo(x-9, y); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = seal; ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI*2); ctx.fill();
    });
  } else if (st === "leithanien") {
    const cut = 22;
    const drawBev = (m, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(m+cut,m); ctx.lineTo(W-m-cut,m); ctx.lineTo(W-m,m+cut); ctx.lineTo(W-m,H-m-cut); ctx.lineTo(W-m-cut,H-m); ctx.lineTo(m+cut,H-m); ctx.lineTo(m,H-m-cut); ctx.lineTo(m,m+cut); ctx.closePath(); ctx.stroke(); };
    drawBev(pad, gold, 3); drawBev(pad + 11, seal, 1.3);
    ctx.strokeStyle = gold; ctx.globalAlpha = 0.45; ctx.lineWidth = 1;
    for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(pad + 30, pad + 24 + k * 5); ctx.lineTo(W - pad - 30, pad + 24 + k * 5); ctx.stroke(); }
    ctx.globalAlpha = 1;
  } else if (st === "laterano") {
    const cut = 22;
    const drawBev = (m, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(m+cut,m); ctx.lineTo(W-m-cut,m); ctx.lineTo(W-m,m+cut); ctx.lineTo(W-m,H-m-cut); ctx.lineTo(W-m-cut,H-m); ctx.lineTo(m+cut,H-m); ctx.lineTo(m,H-m-cut); ctx.lineTo(m,m+cut); ctx.closePath(); ctx.stroke(); };
    drawBev(pad, gold, 2.6); drawBev(pad + 10, accent, 1.2);
    ctx.save(); ctx.strokeStyle = gold; ctx.globalAlpha = 0.25; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(W/2, pad + 118, 92, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  } else if (st === "aegir-iberia") {
    ctx.strokeStyle = accent; ctx.lineWidth = 2; ctx.strokeRect(pad, pad, W - pad*2, H - pad*2);
    ctx.strokeStyle = gold; ctx.lineWidth = 1; ctx.strokeRect(pad + 10, pad + 10, W - (pad+10)*2, H - (pad+10)*2);
    ctx.save(); ctx.strokeStyle = accent; ctx.globalAlpha = 0.24; ctx.lineWidth = 1;
    [120, 210, 300].forEach(r => { ctx.beginPath(); ctx.arc(W - pad - 40, pad + 60, r, Math.PI * 0.5, Math.PI); ctx.stroke(); });
    ctx.restore();
  } else if (st === "sf-edition") {
    ctx.save();
    const sg = ctx.createLinearGradient(pad, 0, pad + 30, 0);
    sg.addColorStop(0, "#b8bec8"); sg.addColorStop(0.45, "#e6eaf0"); sg.addColorStop(1, "#a2a9b5");
    ctx.fillStyle = sg; ctx.fillRect(pad, pad, 30, H - pad*2);
    ctx.fillStyle = "#8c5a32"; ctx.fillRect(pad, pad, W - pad*2, 3); ctx.fillRect(pad, H - pad - 3, W - pad*2, 3);
    ctx.fillStyle = "#14171c"; ctx.font = '700 11px "IBM Plex Mono", monospace'; ctx.textAlign = "center";
    ctx.fillText("★", pad + 15, H - pad - 22);
    ctx.strokeStyle = accent; ctx.lineWidth = 1; ctx.globalAlpha = 0.34;
    ctx.beginPath(); ctx.arc(W * 0.78, pad + 110, Math.min(W, H) * 0.44, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.arc(W * 0.78, pad + 110, Math.min(W, H) * 0.30, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = seal; ctx.globalAlpha = 0.75; ctx.lineWidth = 1.2;
    [[pad+54, pad+32],[W-pad-28, H-pad-90],[W*0.26, H*0.52]].forEach(([x,y]) => {
      ctx.beginPath(); ctx.moveTo(x-9,y); ctx.lineTo(x+9,y); ctx.moveTo(x,y-9); ctx.lineTo(x,y+9); ctx.stroke();
    });
    ctx.fillStyle = ink; ctx.globalAlpha = 0.06;
    ctx.font = `400 ${isLand ? 340 : 400}px "Cormorant Garamond", "Playfair Display", serif`;
    ctx.textAlign = "right";
    ctx.fillText("A", W - pad - 14, H - pad - 30);
    ctx.restore();
    const segs = [[0,.14,"#2846a8"],[.14,.22,"#47b5ff"],[.25,.31,"#e03e2d"],[.31,.36,"#f29100"],[.56,.60,"#e5cf2c"],[.60,.74,"#47b5ff"],[.74,.78,"#ff6b2b"],[.83,1,"#2846a8"]];
    segs.forEach(([a,b,col]) => { ctx.fillStyle = col; ctx.fillRect(pad + 32 + (W - pad*2 - 32)*a, pad + 8, (W - pad*2 - 32)*(b-a), 4); });
  } else {
    ctx.strokeStyle = gold; ctx.lineWidth = 3; ctx.strokeRect(pad, pad, W - pad*2, H - pad*2);
    ctx.strokeStyle = rule; ctx.lineWidth = 1.2; ctx.strokeRect(pad + 12, pad + 12, W - (pad+12)*2, H - (pad+12)*2);
  }

  if (st === "persian" || st === "islam") {
    ctx.strokeStyle = gold; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(pad + 26, pad + 92);
    ctx.quadraticCurveTo(pad + 26, pad + 26, W / 2, pad + 18);
    ctx.quadraticCurveTo(W - pad - 26, pad + 26, W - pad - 26, pad + 92);
    ctx.stroke();
    const drawStar8 = (cx, cy, r) => {
      ctx.save(); ctx.translate(cx, cy); ctx.strokeStyle = gold; ctx.lineWidth = 1.2;
      ctx.strokeRect(-r, -r, r*2, r*2); ctx.rotate(Math.PI/4); ctx.strokeRect(-r, -r, r*2, r*2);
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, Math.PI*2); ctx.fill(); ctx.restore();
    };
    [[pad+34,pad+34],[W-pad-34,pad+34],[pad+34,H-pad-34],[W-pad-34,H-pad-34]].forEach(([x,y]) => drawStar8(x, y, 9));
  } else if (st === "hellenic") {
    ctx.strokeStyle = gold; ctx.lineWidth = 1.3; ctx.globalAlpha = 0.75;
    for (const yy of [pad + 22, H - pad - 22]) {
      ctx.beginPath();
      for (let x = pad + 28; x < W - pad - 44; x += 24) {
        ctx.moveTo(x, yy+4); ctx.lineTo(x+14, yy+4); ctx.lineTo(x+14, yy-4); ctx.lineTo(x+6, yy-4); ctx.lineTo(x+6, yy); ctx.lineTo(x+10, yy);
      }
      ctx.stroke();
    }
  } else if (st === "celtic") {
    ctx.strokeStyle = gold; ctx.lineWidth = 1.8;
    [[pad+28,pad+28,0],[W-pad-28,pad+28,Math.PI/2],[W-pad-28,H-pad-28,Math.PI],[pad+28,H-pad-28,Math.PI*1.5]].forEach(([x,y,ang]) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI*1.3); ctx.stroke();
      ctx.beginPath(); ctx.arc(5, 5, 9, 0, Math.PI*1.5); ctx.stroke(); ctx.restore();
    });
  } else if (st === "india") {
    ctx.strokeStyle = gold; ctx.lineWidth = 1.6;
    [pad + 26, W - pad - 26].forEach(cx => {
      ctx.beginPath(); ctx.arc(cx, H/2, 9, 0, Math.PI*2); ctx.stroke();
      ctx.fillStyle = seal; ctx.beginPath(); ctx.arc(cx, H/2, 3.5, 0, Math.PI*2); ctx.fill();
    });
  } else {
    ctx.strokeStyle = gold; ctx.lineWidth = 2; const cl = 26;
    [[pad+22,pad+22,1,1],[W-pad-22,pad+22,-1,1],[pad+22,H-pad-22,1,-1],[W-pad-22,H-pad-22,-1,-1]].forEach(([x,y,dx,dy]) => {
      ctx.beginPath(); ctx.moveTo(x, y+dy*cl); ctx.lineTo(x, y); ctx.lineTo(x+dx*cl, y); ctx.stroke();
    });
  }
  ctx.restore();

  // Compute user stats & quote source (matches customQuote back to work if identical)
  const doneCount = STATE.works.filter(w => w.status === "踏破済" || w.status === "殿堂").length;
  const climbingCount = STATE.works.filter(w => w.status === "登攀中").length;
  const pinnedCount = STATE.works.filter(w => w.pinned).length;
  const maxAlt = Math.max(0, ...STATE.works.filter(w => w.status !== "未踏").map(w => Number(w.altitude) || 0));
  const autoQuoteWork = STATE.works.find(w => w.quote && (w.status === "殿堂" || w.status === "踏破済")) || STATE.works.find(w => w.quote);
  const trimmedCustom = String(customQuote || "").trim();
  const matchedWork = trimmedCustom
    ? STATE.works.find(w => w.quote && w.quote.trim() === trimmedCustom)
    : autoQuoteWork;
  const quote = (trimmedCustom || autoQuoteWork?.quote || "時は流転する出来事の河であり、激しい流れである。").trim();
  const quoteSource = matchedWork
    ? `— 『${matchedWork.title}』 ${matchedWork.author || ""} · ${fmtAlt(matchedWork.altitude)}`
    : "";

  // 3. Realistic 3D Shaded Mount Parnassus Panorama (2x Supersampled, Full Summit Framing)
  const mapX = pad + (st === "lone-trail" || st === "sf-edition" ? 50 : 38);
  const mapW = W - mapX - (pad + 38);
  const mapH = isLand ? 196 : 340;
  const mapBottom = H - pad - (isLand ? 68 : 96);
  const mapTop = mapBottom - mapH;

  ctx.save();
  ctx.beginPath();
  ctx.rect(mapX, mapTop - 10, mapW, mapH + 14);
  ctx.clip();

  if (st === "kjerag") {
    const hx = mapX + mapW * 0.5, hy = mapTop + mapH * 0.34, hr = isLand ? 120 : 175;
    const hg = ctx.createRadialGradient(hx, hy, hr * 0.45, hx, hy, hr);
    hg.addColorStop(0, "rgba(255,255,255,0)");
    hg.addColorStop(0.65, "rgba(232,111,92,0.14)");
    hg.addColorStop(0.76, "rgba(245,217,142,0.22)");
    hg.addColorStop(0.86, "rgba(127,214,245,0.24)");
    hg.addColorStop(1, "rgba(28,63,149,0)");
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.fill();
  }

  // Render 3D shaded mountain with full summit headroom (no top clipping) at 2x supersampling
  const snapAlt = maxAlt >= 150 ? Math.max(150, Math.min(2400, Math.round(maxAlt / 50) * 50)) : -1;
  const use2dMap = opts && opts.mapMode === "2d" && typeof renderPlanMapSnapshotCanvas === "function";
  const snap = use2dMap
    ? { canvas: renderPlanMapSnapshotCanvas(Math.round(mapW), Math.round(mapH), { dpr: 2 }), project: null }
    : (typeof renderParnassusSnapshotCanvas === "function"
      ? renderParnassusSnapshotCanvas(Math.round(mapW), Math.round(mapH), {
          yaw: -22,
          pitch: 25,
          zoom: isLand ? 0.76 : 0.72,
          cyRatio: isLand ? 0.80 : 0.81,
          dpr: 2,
          snapAlt,
          showContours: true,
          palOverride: { bgRgb: folioRgb }
        })
      : null);

  if (snap?.canvas) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(snap.canvas, mapX, mapTop, mapW, mapH);
    // Soft bottom atmospheric fade into paper baseline
    const footFade = ctx.createLinearGradient(0, mapBottom - 44, 0, mapBottom + 4);
    footFade.addColorStop(0, rgbaStr(folioRgb, 0));
    footFade.addColorStop(1, rgbaStr(folioRgb, 0.86));
    ctx.fillStyle = footFade;
    ctx.fillRect(mapX, mapBottom - 44, mapW, 48);
  }

  // Exact 3D-projected ascent constellation pins directly on the mountain slopes
  const surfElev = (nx, ny) => typeof sampleBirdElevation === "function" ? sampleBirdElevation(nx, ny) : getElevation(nx, ny);
  const plotted = STATE.works.filter(w => w.status !== "未踏" || w.pinned);
  for (const w of plotted) {
    const nx = w.nx || 0, ny = w.ny || 0;
    const sAlt = surfElev(nx, ny);
    // Skip pins that fall outside the tapered mountain silhouette
    if (sAlt <= 28) continue;
    let px, py, basePx, basePy;
    if (snap?.project) {
      const alt = Math.max(sAlt, Math.min(2457, Number(w.z || w.altitude || 500)));
      const pt = snap.project(nx, ny, alt + 22);
      const bpt = snap.project(nx, ny, sAlt);
      px = mapX + pt.x;
      py = mapTop + pt.y;
      basePx = mapX + bpt.x;
      basePy = mapTop + bpt.y;
    } else {
      px = mapX + Math.max(0.04, Math.min(0.96, (w.x || MAP_W / 2) / MAP_W)) * mapW;
      py = mapBottom - 8 - Math.max(0.04, Math.min(0.90, (Number(w.altitude) || 500) / 2457)) * (mapH * 0.88);
      basePx = px; basePy = py;
    }
    const col = (w.status === "殿堂" || w.pinned) ? gold : (w.status === "踏破済" ? accent : seal);
    if (w.pinned && Math.hypot(px - basePx, py - basePy) > 3) {
      ctx.globalAlpha = 0.55; ctx.strokeStyle = col; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(basePx, basePy); ctx.lineTo(px, py); ctx.stroke();
    }
    ctx.globalAlpha = 0.34; ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(px, py, w.pinned ? 9.5 : 6, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1; ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(px, py, w.pinned ? 3.5 : 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = isLightPaper ? "#ffffff" : folio;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  // Exact 3D-projected summit markers with collision avoidance
  if (typeof PARNASSUS_PEAKS !== "undefined" && snap?.project) {
    ctx.save();
    const pkItems = PARNASSUS_PEAKS.slice(0, isLand ? 4 : 6).map(pk => {
      const elev = Math.max(surfElev(pk.nx, pk.ny), pk.maxAlt * 0.92);
      const pt = snap.project(pk.nx, pk.ny, elev + 38);
      return { pk, elev: Math.round(elev), x: mapX + pt.x, y: mapTop + pt.y, z: pt.z };
    }).sort((a, b) => a.z - b.z);

    const placed = [];
    const offsets = [[0, -14], [0, -28], [-40, -16], [40, -16], [-56, -28], [56, -28], [0, -42], [-64, -10], [64, -10]];
    pkItems.forEach(item => {
      const lbl = `${item.pk.short}`;
      ctx.font = '600 10.5px "Shippori Mincho", "Noto Serif JP", serif';
      const lw = ctx.measureText(lbl).width + 16;
      let lx = item.x, ly = item.y - 14;
      for (const [ox, oy] of offsets) {
        const tx = Math.max(mapX + lw * 0.5 + 4, Math.min(mapX + mapW - lw * 0.5 - 4, item.x + ox));
        const ty = Math.max(mapTop + 14, Math.min(mapBottom - 20, item.y + oy));
        const rect = { x1: tx - lw * 0.5, x2: tx + lw * 0.5, y1: ty - 14, y2: ty + 6 };
        if (!placed.some(r => rect.x1 < r.x2 && rect.x2 > r.x1 && rect.y1 < r.y2 && rect.y2 > r.y1)) {
          lx = tx; ly = ty; placed.push(rect); break;
        }
      }
      if (Math.hypot(lx - item.x, ly - (item.y - 12)) > 8) {
        ctx.strokeStyle = rgbaStr(goldRgb, 0.55); ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(item.x, item.y - 4); ctx.lineTo(lx, ly + 3); ctx.stroke();
      }
      ctx.fillStyle = gold;
      ctx.beginPath(); ctx.moveTo(item.x, item.y - 5); ctx.lineTo(item.x - 3.6, item.y + 2); ctx.lineTo(item.x + 3.6, item.y + 2); ctx.closePath(); ctx.fill();

      ctx.textAlign = "center";
      ctx.lineJoin = "round"; ctx.strokeStyle = folio; ctx.lineWidth = 3.5;
      ctx.strokeText(lbl, lx, ly);
      ctx.fillStyle = ink;
      ctx.fillText(lbl, lx, ly);
    });
    ctx.restore();
  }

  // Reached Altitude Pill Tag (cleanly anchored on bottom-right above survey rule)
  if (maxAlt > 0) {
    ctx.save();
    const tagTxt = `REACHED  ${maxAlt.toLocaleString("en-US")} m`;
    ctx.font = '600 10.5px "IBM Plex Mono", monospace';
    const tw = ctx.measureText(tagTxt).width + 24;
    const tx = mapX + mapW - tw - 4;
    const ty = mapBottom - 28;
    ctx.fillStyle = rgbaStr(folioRgb, 0.90);
    ctx.strokeStyle = rgbaStr(accentRgb, 0.85);
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.roundRect(tx, ty, tw, 21, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(tx + 9, ty + 10.5, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = "left";
    ctx.fillText(tagTxt, tx + 16, ty + 14);
    ctx.restore();
  }
  ctx.restore();

  // Baseline survey rule under 3D mountain panorama
  ctx.strokeStyle = rgbaStr(goldRgb, 0.45);
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(mapX, mapBottom); ctx.lineTo(mapX + mapW, mapBottom); ctx.stroke();

  // 4. Typography & Stats
  const brand = getStyleBrand(st), gGlyph = dividerGlyph();

  ctx.textAlign = "center";
  ctx.fillStyle = gold; ctx.font = `600 ${isLand ? 14.5 : 16.5}px "IBM Plex Mono", monospace`;
  ctx.fillText(`EX LIBRIS  ${gGlyph}  MONS PARNASSUS  //  NO. ${String(STATE.works.length).padStart(3, "0")}`, W / 2, pad + (isLand ? 52 : 72));

  if (st === "hellenic") {
    ctx.strokeStyle = gold; ctx.lineWidth = 1.4;
    ctx.strokeRect(W / 2 - 230, pad + (isLand ? 68 : 92), 460, isLand ? 56 : 64);
  } else if (st === "washi") {
    ctx.fillStyle = desk; ctx.fillRect(W / 2 - 210, pad + (isLand ? 68 : 92), 420, isLand ? 56 : 64);
    ctx.strokeStyle = seal; ctx.lineWidth = 2; ctx.strokeRect(W / 2 - 210, pad + (isLand ? 68 : 92), 420, isLand ? 56 : 64);
  } else if (st === "lone-trail") {
    const bw = Math.min(W - pad * 2 - 120, 560), bh = isLand ? 58 : 68, by = pad + (isLand ? 66 : 90);
    ctx.fillStyle = "#e5cf2c"; ctx.fillRect(W / 2 - bw / 2 + 6, by + 6, bw, bh);
    ctx.fillStyle = ink; ctx.fillRect(W / 2 - bw / 2, by, bw, bh);
    ctx.fillStyle = accent; ctx.fillRect(W / 2 - bw / 2, by, 10, bh);
  } else if (st === "sf-edition") {
    const by = pad + (isLand ? 128 : 160);
    ctx.fillStyle = ink; ctx.fillRect(pad + 56, by, W - (pad + 56) * 2, 30);
    ctx.fillStyle = seal; ctx.fillRect(pad + 56, by, 9, 30);
  }

  ctx.save();
  ctx.direction = brand.dir || "ltr";
  ctx.fillStyle = st === "lone-trail" ? desk : ink;
  let titleSize = isLand ? 46 : 52;
  ctx.font = `${st === "lone-trail" ? "800" : "600"} ${titleSize}px ${brand.canvasFont}`;
  while (ctx.measureText(brand.name).width > W - pad * 2 - 120 && titleSize > 26) {
    titleSize -= 2; ctx.font = `${st === "lone-trail" ? "800" : "600"} ${titleSize}px ${brand.canvasFont}`;
  }
  ctx.fillText(brand.name, W / 2, pad + (isLand ? 110 : 142));
  ctx.restore();

  // Avoid duplicating "ATHENAEUM" when main title already reads "ATHENAEUM"
  const subLeft = brand.name === "ATHENAEUM" ? "38°32'N 22°37'E" : "ATHENAEUM";
  ctx.fillStyle = st === "sf-edition" ? desk : inkSoft;
  ctx.font = `${isLand ? 14 : 15.5}px "IBM Plex Mono", "Shippori Mincho", "Noto Serif JP", serif`;
  ctx.fillText(`${st === "sf-edition" ? "❶  " : ""}${subLeft}  ·  ${STYLE_LABELS[st] || st}  ·  ${new Date().toISOString().slice(0, 10)}`, W / 2, pad + (isLand ? 147 : 180));

  // 4-Stat Ruled Bar
  const statY = isLand ? 248 : 334;
  const stats = [
    ["蔵書数", `${STATE.works.length} 冊`],
    ["到達標高", `${maxAlt.toLocaleString("en-US")} m`],
    ["踏破 / 登攀", `${doneCount} / ${climbingCount}`],
    ["重点書庫（栞）", `${pinnedCount} 冊`]
  ];
  const statSpan = W - pad * 2 - (isLand ? 120 : 88);
  const colW = statSpan / stats.length, startX = (W - statSpan) / 2;
  ctx.strokeStyle = rule; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(startX, statY - 44); ctx.lineTo(startX + statSpan, statY - 44);
  ctx.moveTo(startX, statY + 32); ctx.lineTo(startX + statSpan, statY + 32); ctx.stroke();

  stats.forEach(([lbl, val], i) => {
    const cx = startX + colW * (i + 0.5);
    if (i > 0) { ctx.strokeStyle = rule; ctx.beginPath(); ctx.moveTo(startX + colW * i, statY - 34); ctx.lineTo(startX + colW * i, statY + 22); ctx.stroke(); }
    ctx.fillStyle = inkFaint; ctx.font = `500 ${isLand ? 13 : 14}px "Shippori Mincho", "Noto Serif JP", serif`; ctx.fillText(lbl, cx, statY - 16);
    ctx.fillStyle = i === 3 ? gold : accent; ctx.font = `600 ${isLand ? 26 : 28}px "IBM Plex Mono", monospace`; ctx.fillText(val, cx, statY + 17);
  });

  // Divider with cultural glyph
  const divY = statY + (isLand ? 50 : 60);
  ctx.strokeStyle = gold; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(W / 2 - 220, divY); ctx.lineTo(W / 2 - 24, divY); ctx.moveTo(W / 2 + 24, divY); ctx.lineTo(W / 2 + 220, divY); ctx.stroke();
  ctx.fillStyle = gold; ctx.font = "16px serif"; ctx.fillText(gGlyph, W / 2, divY + 5);

  // Decorative Quote with Japanese Kinsoku & dynamically aligned opening quotation mark
  const qFontSize = isLand ? 20.5 : 23.5, lineH = isLand ? 32 : 38;
  ctx.fillStyle = ink; ctx.font = `italic ${qFontSize}px "Shippori Mincho", "Noto Serif JP", serif`;

  const maxW = W - pad * 2 - 156;
  const kinsokuNoStart = new Set(["」", "』", "）", ")", "。", "、", "，", "．", "！", "？", "…", "—"]);
  const chars = Array.from(`「${quote}」`);
  const lines = [];
  let cur = "";
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ctx.measureText(cur + ch).width > maxW && cur.length > 0) {
      if (kinsokuNoStart.has(ch)) {
        cur += ch;
        lines.push(cur);
        cur = "";
      } else {
        lines.push(cur);
        cur = ch;
      }
    } else {
      cur += ch;
    }
  }
  if (cur) lines.push(cur);
  // Final orphan guard: if last line has <= 2 punctuation/bracket chars, merge onto previous line
  if (lines.length >= 2 && Array.from(lines[lines.length - 1]).every(c => kinsokuNoStart.has(c))) {
    const tail = lines.pop();
    lines[lines.length - 1] += tail;
  }

  const visibleLines = lines.slice(0, isLand ? 2 : 3);
  const qStartY = divY + (isLand ? 44 : 58);
  const firstLineW = visibleLines.length ? ctx.measureText(visibleLines[0]).width : 200;

  ctx.save();
  ctx.fillStyle = gold; ctx.globalAlpha = 0.36; ctx.font = `600 ${isLand ? 48 : 56}px "Cormorant Garamond", serif`;
  ctx.textAlign = "right";
  const qMarkX = Math.max(pad + 54, W / 2 - firstLineW * 0.5 - 6);
  ctx.fillText("“", qMarkX, qStartY - 4);
  ctx.restore();

  ctx.textAlign = "center";
  ctx.fillStyle = ink; ctx.font = `italic ${qFontSize}px "Shippori Mincho", "Noto Serif JP", serif`;
  visibleLines.forEach((ln, i) => ctx.fillText(ln, W / 2, qStartY + i * lineH));

  let afterQuoteY = qStartY + visibleLines.length * lineH;
  if (quoteSource) {
    ctx.fillStyle = inkSoft;
    ctx.font = `400 ${isLand ? 12.5 : 13.5}px "Shippori Mincho", "Noto Serif JP", serif`;
    ctx.fillText(quoteSource.length > 52 ? quoteSource.slice(0, 51) + "…" : quoteSource, W / 2, afterQuoteY + 2);
    afterQuoteY += 24;
  }

  // 5. Six-Peak Domain Survey Bars (Portrait)
  if (!isLand && typeof PARNASSUS_PEAKS !== "undefined") {
    const barTop = Math.min(mapTop - 134, Math.max(afterQuoteY + 22, 562));
    const gridW = W - pad * 2 - 104;
    const gridX = (W - gridW) / 2;
    const cellW = (gridW - 36) / 2;
    const maxPeakCount = Math.max(1, ...PARNASSUS_PEAKS.map(pk => STATE.works.filter(w => w.domain === pk.id).length));

    ctx.save();
    ctx.textAlign = "left";
    ctx.fillStyle = gold;
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.fillText("RIDGE SURVEY // 6-PEAK DISTRIBUTION", gridX, barTop - 14);

    // Compact legend on right side of survey header
    ctx.font = '500 10px "Shippori Mincho", "Noto Serif JP", serif';
    ctx.textAlign = "right";
    ctx.fillStyle = inkFaint;
    ctx.fillText("蔵書", gridX + gridW, barTop - 14);
    ctx.fillStyle = rgbaStr(goldRgb, 0.58);
    ctx.fillRect(gridX + gridW - 36, barTop - 21, 9, 5.5);
    ctx.fillStyle = inkFaint;
    ctx.fillText("踏破", gridX + gridW - 44, barTop - 14);
    ctx.fillStyle = accent;
    ctx.fillRect(gridX + gridW - 80, barTop - 21, 9, 5.5);

    ctx.strokeStyle = rgbaStr(ruleRgb, 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(gridX, barTop - 7); ctx.lineTo(gridX + gridW, barTop - 7); ctx.stroke();

    PARNASSUS_PEAKS.forEach((pk, idx) => {
      const col = idx % 2, row = Math.floor(idx / 2);
      const bx = gridX + col * (cellW + 36);
      const by = barTop + row * 38;
      const worksIn = STATE.works.filter(w => w.domain === pk.id);
      const doneIn = worksIn.filter(w => w.status === "踏破済" || w.status === "殿堂").length;
      const ratio = worksIn.length / maxPeakCount;
      const doneRatio = worksIn.length ? (doneIn / maxPeakCount) : 0;

      ctx.fillStyle = ink;
      ctx.font = '500 12.5px "Shippori Mincho", "Noto Serif JP", serif';
      ctx.textAlign = "left";
      ctx.fillText(`△ ${pk.disc}`, bx, by + 12);

      ctx.fillStyle = inkSoft;
      ctx.font = '500 11px "IBM Plex Mono", monospace';
      ctx.textAlign = "right";
      ctx.fillText(`${doneIn}/${worksIn.length}`, bx + cellW, by + 12);

      ctx.fillStyle = rgbaStr(inkRgb, 0.14);
      ctx.beginPath(); ctx.roundRect(bx, by + 18, cellW, 5.5, 2.5); ctx.fill();
      if (ratio > 0) {
        ctx.fillStyle = rgbaStr(goldRgb, 0.52);
        ctx.beginPath(); ctx.roundRect(bx, by + 18, Math.max(4, cellW * ratio), 5.5, 2.5); ctx.fill();
      }
      if (doneRatio > 0) {
        ctx.fillStyle = accent;
        ctx.beginPath(); ctx.roundRect(bx, by + 18, Math.max(4, cellW * doneRatio), 5.5, 2.5); ctx.fill();
      }
    });
    ctx.restore();
  }

  // Subtle Vignette
  const vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.36, W / 2, H / 2, Math.max(W, H) * 0.72);
  vig.addColorStop(0, "rgba(0,0,0,0)"); vig.addColorStop(1, "rgba(0,0,0,0.22)");
  ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);

  // 6. Ascent Seal Badges & Footer
  const earnedSeals = computeAscentSeals().filter(s => s.earned);
  if (earnedSeals.length) {
    ctx.save();
    ctx.font = '500 12px "Shippori Mincho", "Noto Serif JP", serif';
    const badges = earnedSeals.slice(0, isLand ? 5 : 4).map(s => `${s.glyph} ${s.name}`);
    const padX = 12, gap = 8;
    const widths = badges.map(b => ctx.measureText(b).width + padX * 2);
    const totalW = widths.reduce((a, b) => a + b, 0) + gap * (badges.length - 1);
    let curX = (W - totalW) / 2;
    const by = H - pad - (isLand ? 54 : 66);
    badges.forEach((b, i) => {
      const bw = widths[i];
      ctx.fillStyle = rgbaStr(folioRgb, 0.88);
      ctx.strokeStyle = rgbaStr(goldRgb, 0.78);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(curX, by, bw, 22, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = gold;
      ctx.textAlign = "center";
      ctx.fillText(b, curX + bw / 2, by + 15);
      curX += bw + gap;
    });
    ctx.restore();
  }

  const solarStamp = STATE.appearanceMode === "solar" ? `  ·  節気：${getActiveSolarTerm().name}「${getActiveSolarTerm().kou}」（${getActiveSolarTerm().tone}）` : "";
  if (STATE.appearanceMode === "solar") {
    const actT = getActiveSolarTerm();
    drawSolarEmblemCanvas(ctx, actT.id, W - pad - 54, pad + 54, 22, gold, accent, seal);
    ctx.save(); ctx.fillStyle = gold; ctx.font = '600 12px "Shippori Mincho", "Noto Serif JP", serif';
    ctx.textAlign = "right";
    ctx.fillText(`${actT.name} · ${actT.kou}`, W - pad - 84, pad + 58);
    ctx.restore();
  }
  ctx.textAlign = "center";
  ctx.fillStyle = inkFaint; ctx.font = '12.5px "IBM Plex Mono", monospace';
  ctx.fillText(`ATHENAEUM — PARNASSUS CONTOUR ARCHIVE${solarStamp}`, W / 2, H - pad - 18);
  return cv;
}

async function drawQuoteCardCanvas(work, quoteText, locLabel = "") {
  if (document.fonts?.ready) { try { await document.fonts.ready; } catch {} }
  const cs = getComputedStyle(document.body);
  const C = k => cs.getPropertyValue(k).trim();
  const desk = C("--desk") || "#0e1726", deskDeep = C("--desk-deep") || "#080f1a";
  const folio = C("--folio") || "#142136", folioAlt = C("--folio-alt") || "#1b2c46";
  const gold = C("--gold") || "#d5b470", accent = C("--accent") || "#64b5ba";
  const seal = C("--seal") || "#d47160", rule = C("--rule-strong") || "#4f6d91";
  const ink = C("--ink") || "#ebe5d6", inkSoft = C("--ink-soft") || "#c3baa5", inkFaint = C("--ink-faint") || "#8595a9";
  const W = 900, H = 1200, pad = 48, st = STATE.style, gGlyph = dividerGlyph(), brand = getStyleBrand(st);
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");

  // Background + Folio gradient + subtle paper grain
  const bg = ctx.createRadialGradient(W*0.5, H*0.3, 40, W*0.5, H*0.5, H*0.78);
  bg.addColorStop(0, folioAlt); bg.addColorStop(0.6, desk); bg.addColorStop(1, deskDeep);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const fg = ctx.createRadialGradient(W*0.5, H*0.35, 30, W*0.5, H*0.5, H*0.65);
  fg.addColorStop(0, folioAlt); fg.addColorStop(0.5, folio); fg.addColorStop(1, desk);
  ctx.fillStyle = fg; ctx.fillRect(pad, pad, W - pad*2, H - pad*2);

  // Cultural frame
  ctx.save();
  if (st === "egypt") {
    ctx.strokeStyle = gold; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.roundRect(pad, pad, W-pad*2, H-pad*2, 32); ctx.stroke();
    ctx.strokeStyle = accent; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.roundRect(pad+12, pad+12, W-(pad+12)*2, H-(pad+12)*2, 24); ctx.stroke();
  } else if (st === "mesopotamia") {
    const cut = 26;
    const oct = (m, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(m+cut,m); ctx.lineTo(W-m-cut,m); ctx.lineTo(W-m,m+cut); ctx.lineTo(W-m,H-m-cut); ctx.lineTo(W-m-cut,H-m); ctx.lineTo(m+cut,H-m); ctx.lineTo(m,H-m-cut); ctx.lineTo(m,m+cut); ctx.closePath(); ctx.stroke(); };
    oct(pad, gold, 3); oct(pad+12, rule, 1.4);
  } else if (st === "tibetan") {
    ctx.strokeStyle = gold; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(pad, pad); ctx.lineTo(W-pad, pad); ctx.moveTo(pad, H-pad); ctx.lineTo(W-pad, H-pad); ctx.stroke();
    ctx.strokeStyle = seal; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(pad, pad+10); ctx.lineTo(W-pad, pad+10); ctx.moveTo(pad, H-pad-10); ctx.lineTo(W-pad, H-pad-10); ctx.stroke();
    ctx.strokeStyle = rule; ctx.lineWidth = 1.2; ctx.strokeRect(pad+16, pad+16, W-(pad+16)*2, H-(pad+16)*2);
  } else if (st === "lone-trail") {
    ctx.strokeStyle = ink; ctx.lineWidth = 2.4; ctx.strokeRect(pad, pad, W - pad*2, H - pad*2);
    ctx.fillStyle = ink; ctx.fillRect(pad, pad, (W - pad*2)*0.55, 16);
    ctx.fillRect(pad + (W - pad*2)*0.58, pad, (W - pad*2)*0.20, 16);
    ctx.fillStyle = accent; ctx.fillRect(pad + (W - pad*2)*0.81, pad, (W - pad*2)*0.12, 16);
    ctx.fillStyle = "#e5cf2c"; ctx.fillRect(pad + (W - pad*2)*0.95, pad, (W - pad*2)*0.05, 16);
    for (let y = pad + 40; y < H - pad - 40; y += 10) {
      const m = (y - pad) % 40 === 0;
      ctx.fillStyle = m ? "#f29100" : ink; ctx.fillRect(pad + 12, y, m ? 16 : 7, m ? 2.5 : 1.2);
    }
  } else if (st === "siracusa-carnival") {
    ctx.strokeStyle = "#f5e625"; ctx.lineWidth = 2.6; ctx.strokeRect(pad, pad, W - pad*2, H - pad*2);
    ctx.fillStyle = "#e5223c"; ctx.fillRect(pad, pad, W - pad*2, 16);
    ctx.fillStyle = "#f5e625"; ctx.fillRect(pad + (W - pad*2)*0.72, pad, (W - pad*2)*0.28, 16);
    ctx.fillStyle = "rgba(247,244,236,0.12)";
    for (let y = pad + 26; y < pad + 140; y += 16) for (let x = pad + 20; x < pad + 140; x += 16) { ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = "#f5e625"; ctx.font = '700 13px "IBM Plex Mono", monospace'; ctx.textAlign = "left";
    ctx.fillText("CASE // 00278 // CARNEVALE", pad + 18, pad + 42);
  } else if (st === "kjerag") {
    const hx = W / 2, hy = pad + 260, hr = 220;
    const hg = ctx.createRadialGradient(hx, hy, hr * 0.48, hx, hy, hr);
    hg.addColorStop(0, "rgba(255,255,255,0)"); hg.addColorStop(0.65, "rgba(232,111,92,0.15)");
    hg.addColorStop(0.76, "rgba(245,217,142,0.24)"); hg.addColorStop(0.86, "rgba(127,214,245,0.24)");
    hg.addColorStop(1, "rgba(28,63,149,0)");
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#c69f59"; ctx.lineWidth = 2.8; ctx.strokeRect(pad, pad, W - pad*2, H - pad*2);
    ctx.strokeStyle = "#1c3f95"; ctx.lineWidth = 1.6; ctx.strokeRect(pad + 11, pad + 11, W - (pad+11)*2, H - (pad+11)*2);
    ctx.fillStyle = "#1c3f95"; ctx.fillRect(pad + 26, pad + 20, W - (pad+26)*2, 20);
    ctx.strokeStyle = "#c69f59"; ctx.lineWidth = 1;
    for (let x = pad + 26; x < W - pad - 26; x += 26) {
      ctx.beginPath(); ctx.moveTo(x, pad+30); ctx.lineTo(x+13, pad+21); ctx.lineTo(x+26, pad+30); ctx.lineTo(x+13, pad+39); ctx.closePath(); ctx.stroke();
    }
    ctx.fillStyle = "#e04826"; ctx.beginPath(); ctx.moveTo(W/2, pad+23); ctx.lineTo(W/2+6, pad+30); ctx.lineTo(W/2, pad+37); ctx.lineTo(W/2-6, pad+30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = desk; ctx.strokeStyle = "#c69f59"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(pad, H / 2, 18, -Math.PI/2, Math.PI/2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(W - pad, H / 2, 18, Math.PI/2, -Math.PI/2); ctx.fill(); ctx.stroke();
  } else if (st === "sf-edition") {
    const sg = ctx.createLinearGradient(pad, 0, pad + 32, 0);
    sg.addColorStop(0, "#b8bec8"); sg.addColorStop(0.45, "#e6eaf0"); sg.addColorStop(1, "#a2a9b5");
    ctx.fillStyle = sg; ctx.fillRect(pad, pad, 32, H - pad*2);
    ctx.fillStyle = "#8c5a32"; ctx.fillRect(pad, pad, W - pad*2, 3); ctx.fillRect(pad, H - pad - 3, W - pad*2, 3);
    ctx.strokeStyle = accent; ctx.lineWidth = 1; ctx.globalAlpha = 0.34;
    ctx.beginPath(); ctx.arc(W * 0.76, pad + 180, 340, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(W * 0.76, pad + 180, 230, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(pad + 36, H - pad - 180); ctx.lineTo(W - pad, pad + 80); ctx.stroke();
    ctx.strokeStyle = seal; ctx.globalAlpha = 0.75; ctx.lineWidth = 1.2;
    [[pad+56,pad+44],[W-pad-28,H-pad-140]].forEach(([x,y]) => { ctx.beginPath(); ctx.moveTo(x-9,y); ctx.lineTo(x+9,y); ctx.moveTo(x,y-9); ctx.lineTo(x,y+9); ctx.stroke(); });
    ctx.fillStyle = ink; ctx.globalAlpha = 0.07; ctx.font = '400 440px "Cormorant Garamond","Playfair Display",serif'; ctx.textAlign = "right";
    ctx.fillText("E", W - pad - 10, H - pad - 40);
    ctx.globalAlpha = 1;
    const segs = [[0,.15,"#2846a8"],[.15,.24,"#47b5ff"],[.28,.34,"#e03e2d"],[.34,.39,"#f29100"],[.58,.62,"#e5cf2c"],[.62,.76,"#47b5ff"],[.76,.80,"#ff6b2b"],[.84,1,"#2846a8"]];
    segs.forEach(([a,b,col]) => { ctx.fillStyle = col; ctx.fillRect(pad + 34 + (W-pad*2-34)*a, pad + 10, (W-pad*2-34)*(b-a), 4); });
    ctx.fillStyle = ink; ctx.fillRect(pad + 44, pad + 62, W - (pad+44)*2, 36);
    ctx.fillStyle = seal; ctx.fillRect(pad + 44, pad + 62, 9, 36);
  } else if (["boreal-sami","leithanien","laterano"].includes(st)) {
    const cut = 22;
    const oct = (m, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(m+cut,m); ctx.lineTo(W-m-cut,m); ctx.lineTo(W-m,m+cut); ctx.lineTo(W-m,H-m-cut); ctx.lineTo(W-m-cut,H-m); ctx.lineTo(m+cut,H-m); ctx.lineTo(m,H-m-cut); ctx.lineTo(m,m+cut); ctx.closePath(); ctx.stroke(); };
    oct(pad, gold, 3); oct(pad+11, accent, 1.3);
  } else {
    ctx.strokeStyle = gold; ctx.lineWidth = 3; ctx.strokeRect(pad, pad, W - pad*2, H - pad*2);
    ctx.strokeStyle = rule; ctx.lineWidth = 1.2; ctx.strokeRect(pad + 12, pad + 12, W - (pad+12)*2, H - (pad+12)*2);
  }
  // Corner ornaments (skip for frameless sf-edition and lone-trail)
  if (st !== "sf-edition" && st !== "lone-trail") {
    ctx.strokeStyle = gold; ctx.lineWidth = 2; const cl = 28;
    [[pad+24,pad+24,1,1],[W-pad-24,pad+24,-1,1],[pad+24,H-pad-24,1,-1],[W-pad-24,H-pad-24,-1,-1]].forEach(([x,y,dx,dy]) => {
      ctx.beginPath(); ctx.moveTo(x, y+dy*cl); ctx.lineTo(x, y); ctx.lineTo(x+dx*cl, y); ctx.stroke();
    });
  }
  if (STATE.appearanceMode === "solar") {
    drawSolarEmblemCanvas(ctx, getActiveSolarTerm().id, W - pad - 54, pad + 62, 20, gold, accent, seal);
  }
  ctx.restore();

  // Top Altitude Badge (syncs with SF book-obi and Lone Trail dark bar)
  ctx.textAlign = "center";
  ctx.fillStyle = st === "sf-edition" ? desk : gold;
  ctx.font = '600 15.5px "IBM Plex Mono", monospace';
  const qPrefix = st === "sf-edition" ? "❶  EXCERPTUM" : `EXCERPTUM  ${gGlyph}`;
  const qSolar = STATE.appearanceMode === "solar" ? `  ·  ${getActiveSolarTerm().name}（${getActiveSolarTerm().kou}）` : "";
  ctx.fillText(`${qPrefix}  ·  ALT. ${fmtAlt(work.altitude)}${locLabel ? `  ·  ${locLabel}` : ""}${qSolar}`, W/2, pad + (st === "sf-edition" ? 86 : 88));

  // Oversized ornamental quotation mark
  ctx.save();
  ctx.fillStyle = gold; ctx.globalAlpha = 0.38;
  ctx.font = '600 120px "Cormorant Garamond", serif';
  ctx.fillText("“", W/2, pad + 230);
  ctx.restore();

  // Auto-wrapped quote body (generous whitespace)
  const cleanQ = stripCharCounts(String(quoteText || work.quote || work.title).trim());
  const chars = Array.from(cleanQ);
  const fontSize = chars.length > 130 ? 25 : chars.length > 70 ? 29 : 34;
  const lineH = Math.round(fontSize * 1.72);
  const maxW = W - pad * 2 - 148;
  ctx.fillStyle = ink;
  ctx.font = `500 ${fontSize}px "Shippori Mincho", "Zen Old Mincho", "Noto Serif JP", serif`;
  const lines = []; let cur = "";
  for (const ch of chars) {
    if (ch === "\n") { if (cur) lines.push(cur); cur = ""; continue; }
    if (ctx.measureText(cur + ch).width > maxW) { lines.push(cur); cur = ch; } else cur += ch;
  }
  if (cur) lines.push(cur);
  const capped = lines.slice(0, 10);
  const blockH = capped.length * lineH;
  const startY = Math.max(pad + 275, (H - 220 - blockH) / 2 + 40);
  capped.forEach((ln, i) => {
    if (i === 0 && ln.length > 1) {
      const firstCh = Array.from(ln)[0], restStr = Array.from(ln).slice(1).join("");
      ctx.font = `600 ${Math.round(fontSize * 1.48)}px "Shippori Mincho", "Zen Old Mincho", "Noto Serif JP", serif`;
      const w1 = ctx.measureText(firstCh).width;
      ctx.font = `500 ${fontSize}px "Shippori Mincho", "Zen Old Mincho", "Noto Serif JP", serif`;
      const w2 = ctx.measureText(restStr).width;
      const sx = W/2 - (w1 + w2 + 4) / 2;
      ctx.textAlign = "left";
      ctx.fillStyle = gold;
      ctx.font = `600 ${Math.round(fontSize * 1.48)}px "Shippori Mincho", "Zen Old Mincho", "Noto Serif JP", serif`;
      ctx.fillText(firstCh, sx, startY);
      ctx.fillStyle = ink;
      ctx.font = `500 ${fontSize}px "Shippori Mincho", "Zen Old Mincho", "Noto Serif JP", serif`;
      ctx.fillText(restStr, sx + w1 + 4, startY);
      ctx.textAlign = "center";
    } else {
      ctx.fillText(ln, W/2, startY + i * lineH);
    }
  });

  // Divider + Book Metadata
  const metaY = H - pad - 245;
  ctx.strokeStyle = gold; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(W/2 - 190, metaY); ctx.lineTo(W/2 - 22, metaY); ctx.moveTo(W/2 + 22, metaY); ctx.lineTo(W/2 + 190, metaY); ctx.stroke();
  ctx.fillStyle = gold; ctx.font = "16px serif"; ctx.fillText(gGlyph, W/2, metaY + 5);

  ctx.fillStyle = ink; ctx.font = '600 24px "Shippori Mincho", "Noto Serif JP", serif';
  const titleTxt = `『${work.title}』`;
  ctx.fillText(titleTxt.length > 28 ? titleTxt.slice(0, 27) + "…』" : titleTxt, W/2, metaY + 56);
  ctx.fillStyle = inkSoft; ctx.font = '400 18px "Shippori Mincho", "Noto Serif JP", serif';
  ctx.fillText(`${work.author || "著者不詳"}${work.year ? `（${work.year}）` : ""}  ·  ${peakInfo(work.domain).disc}`, W/2, metaY + 94);

  // ATHENAEUM Ex-Libris Stamp at bottom
  ctx.strokeStyle = seal; ctx.lineWidth = 1.6;
  ctx.strokeRect(W/2 - 128, H - pad - 96, 256, 42);
  ctx.fillStyle = gold; ctx.font = '600 14px "IBM Plex Mono", monospace';
  ctx.fillText(`ATHENAEUM  ·  ${brand.dir === "ltr" && brand.name !== "ATHENAEUM" ? brand.name : "EX LIBRIS"}`, W/2, H - pad - 70);

  // Subtle vignette
  const vig = ctx.createRadialGradient(W/2, H/2, W*0.36, W/2, H/2, H*0.68);
  vig.addColorStop(0, "rgba(0,0,0,0)"); vig.addColorStop(1, "rgba(0,0,0,0.22)");
  ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
  return cv;
}

async function exportQuoteCardPng(work, quoteText, locLabel = "") {
  try {
    toast("装丁引用カードを生成しています……", 1600);
    const cv = await drawQuoteCardCanvas(work, quoteText, locLabel);
    const url = cv.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `athenaeum-quote-${STATE.style}-${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
    toast("引用カード（PNG）を生成して保存しました");
  } catch {
    toast("引用カードの生成に失敗しました");
  }
}

const b64uEnc = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const b64uDec = str => { const b = atob(str.replace(/-/g,"+").replace(/_/g,"/") + "=".repeat((4 - str.length%4)%4)); return Uint8Array.from(b, c => c.charCodeAt(0)); };

async function encodeMiniRoute(title, works) {
  const payload = { t:title || "推薦登攀ルート", w:works.map(x => ({ t:x.title, a:x.author, y:x.year||"", h:x.altitude||500, m:x.media||"文庫・一般書", i:x.imprint||"", d:x.domain||"phil", k:stripCharCounts(x.hook3||"").slice(0,140), u:x.url||"", o:x.oaUrl||"", doi:x.doi||"", yt:x.youtubeId||"" })) };
  const raw = new TextEncoder().encode(JSON.stringify(payload));
  if (typeof CompressionStream !== "undefined") {
    try {
      const cs = new CompressionStream("deflate-raw"), wr = cs.writable.getWriter();
      wr.write(raw); wr.close();
      const buf = new Uint8Array(await new Response(cs.readable).arrayBuffer());
      return "z." + b64uEnc(buf);
    } catch {}
  }
  return "r." + b64uEnc(raw);
}
async function decodeMiniRoute(token) {
  const isZ = token.startsWith("z."), rawStr = (isZ || token.startsWith("r.")) ? token.slice(2) : token;
  const bytes = b64uDec(rawStr);
  if (isZ && typeof DecompressionStream !== "undefined") {
    const ds = new DecompressionStream("deflate-raw"), wr = ds.writable.getWriter();
    wr.write(bytes); wr.close();
    return JSON.parse(await new Response(ds.readable).text());
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}
async function checkIncomingRouteHash() {
  const m = location.hash.match(/^#route=(.+)$/); if (!m) return;
  try {
    const data = await decodeMiniRoute(decodeURIComponent(m[1]));
    if (!data?.w?.length) return;
    $("routeImportBody").innerHTML = `
      <div style="font-size:13.5px">推薦ルート <strong>「${esc(data.t)}」</strong>（${data.w.length} 文献）を受領しました。既存の蔵書台帳と問いの柱廊へ統合しますか？</div>
      <div class="route-pick-list">${data.w.map(x => `<div class="route-pick-item"><span class="numeral" style="color:var(--gold);min-width:54px">${fmtAlt(x.h)}</span><span><strong>${esc(x.t)}</strong> <span style="color:var(--ink-soft)">（${esc(x.a)}）</span></span></div>`).join("")}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">
        <button class="btn btn-sm btn-ghost" id="btnDeclineRoute" type="button">キャンセル</button>
        <button class="btn btn-sm btn-ghost" id="btnGhostRoute" type="button">◇ ゴーストトレイルとして地図に重ねる</button>
        <button class="btn btn-sm btn-accent" id="btnAcceptRoute" type="button">✦ 既存の蔵書へ統合する</button>
      </div>`;
    openModal("routeImportModal");
    const clearHash = () => history.replaceState(null, "", location.pathname + location.search);
    $("btnDeclineRoute").onclick = () => { clearHash(); closeModal("routeImportModal"); };
    if ($("btnGhostRoute")) $("btnGhostRoute").onclick = () => {
      applyGhostRoute(data);
      clearHash();
      closeModal("routeImportModal");
    };
    $("btnAcceptRoute").onclick = async () => {
      const q = { id:"q-"+Date.now(), title:data.t, desc:`共有URLより受領した推薦ルート（${data.w.length} 文献）` };
      await saveQuestion(q);
      let added = 0, linked = 0;
      for (const c of data.w) {
        const ex = STATE.works.find(w => normKey(w.title, w.author) === normKey(c.t, c.a));
        if (ex) { ex.questionIds = [...new Set([...(ex.questionIds||[]), q.id])]; await saveWork(ex, false); linked++; }
        else {
          await saveWork({ id:"w-"+Date.now()+"-"+Math.random().toString(36).slice(2,6), title:c.t, author:c.a||"著者不詳", year:c.y||"", altitude:c.h||550, media:c.m||"文庫・一般書", imprint:c.i||"推薦ルート", domain:c.d||"phil", hook3:c.k||`${data.t} より統合。`, url:c.u||"", oaUrl:c.o||"", doi:c.doi||"", youtubeId:c.yt||extractYouTubeId(c.u), status:"未踏", questionIds:[q.id], prereqs:[], checkedPrereqs:[], marginalia:[], aporias:[], progress:{chapter:"",cur:0,total:100,unit:"頁",pct:0,pauseNote:""} });
          added++;
        }
      }
      clearHash(); closeModal("routeImportModal");
      STATE.selectedQId = q.id; switchRoom("quaestiones");
      toast(`推薦ルートを統合しました（新規 +${added} / 既存連携 ${linked}）`, 4200);
    };
  } catch { toast("共有ルートURLの解析に失敗しました"); }
}


/* === v58: GHOST TRAIL OVERLAY & USGS 2D SURVEY PLATE PNG === */
function applyGhostRoute(data) {
  if (!data || !Array.isArray(data.w) || !data.w.length) return;
  const placed = data.w.map((c, idx) => {
    const dom = c.d || "phil";
    const alt = Number(c.h) || 550;
    let pos = { x: 450, y: 310, nx: 0, ny: 0 };
    if (typeof computeBookCoord === "function") {
      pos = computeBookCoord({ id: `ghost-${idx}`, title: c.t || "", domain: dom, altitude: alt });
    } else if (typeof PARNASSUS_PEAKS !== "undefined" && typeof normToMap === "function") {
      const pk = PARNASSUS_PEAKS.find(p => p.id === dom) || PARNASSUS_PEAKS[0];
      const ang = (idx * 1.15) % (Math.PI * 2);
      const rad = Math.max(0.03, (1 - Math.min(2400, alt) / 2500) * 0.24);
      const nx = Math.max(-0.92, Math.min(0.92, pk.nx + Math.cos(ang) * rad));
      const ny = Math.max(-0.88, Math.min(0.88, pk.ny + Math.sin(ang) * rad));
      const mp = normToMap(nx, ny);
      pos = { x: mp.x, y: mp.y, nx, ny };
    }
    return {
      title: c.t || "共有文献",
      author: c.a || "",
      altitude: alt,
      domain: dom,
      x: pos.x,
      y: pos.y,
      nx: pos.nx,
      ny: pos.ny
    };
  });
  STATE.ghostRoute = {
    title: data.t || "共有登攀ルート",
    works: placed
  };
  if (typeof switchRoom === "function") switchRoom("porticus");
  if (typeof PLAN_CONTROLLERS !== "undefined" && PLAN_CONTROLLERS?.forEach) {
    PLAN_CONTROLLERS.forEach(c => c.scheduleDraw && c.scheduleDraw(true));
  }
  if (typeof toast === "function") {
    toast(`ゴーストトレイル「${STATE.ghostRoute.title}」を地図へ重ねました（${placed.length} 文献）`, 3600);
  }
}

function clearGhostRoute() {
  STATE.ghostRoute = null;
  if (typeof PLAN_CONTROLLERS !== "undefined" && PLAN_CONTROLLERS?.forEach) {
    PLAN_CONTROLLERS.forEach(c => c.scheduleDraw && c.scheduleDraw(true));
  }
  if (typeof toast === "function") toast("ゴーストトレイルを解除しました");
}

async function drawSurveyMapCardCanvas(customQuote = "") {
  if (document.fonts?.ready) { try { await document.fonts.ready; } catch {} }
  const cs = getComputedStyle(document.body);
  const C = k => cs.getPropertyValue(k).trim();
  const folio = C("--folio") || "#f5f1e6";
  const desk = C("--desk") || "#eae3d3";
  const ink = C("--ink") || "#241d15";
  const inkSoft = C("--ink-soft") || "#5c5243";
  const gold = C("--gold") || "#8f6f32";
  const accent = C("--accent") || "#2f6b6e";
  const seal = C("--seal") || "#a63a2a";
  const rule = C("--rule-strong") || "#a7997f";

  const W = 1200, H = 900, pad = 34;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");

  // Archival paper sheet background
  ctx.fillStyle = desk;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = folio;
  ctx.fillRect(pad, pad, W - pad * 2, H - pad * 2);

  // USGS / Swiss Double Neatline
  ctx.strokeStyle = ink; ctx.lineWidth = 1.8;
  ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
  ctx.strokeStyle = rule; ctx.lineWidth = 0.9;
  ctx.strokeRect(pad + 6, pad + 6, W - (pad + 6) * 2, H - (pad + 6) * 2);

  // Header metadata bar
  const works = STATE.works || [];
  const doneCount = works.filter(w => w.status === "踏破済" || w.status === "殿堂").length;
  const bcCount = works.filter(w => w.camp && w.camp.active).length;
  const refCount = works.filter(w => w.nodeRole === "ref").length;
  const maxAlt = Math.max(0, ...works.filter(w => w.status !== "未踏").map(w => Number(w.altitude) || 0));

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = ink;
  ctx.font = '600 18px "Cormorant Garamond", "Shippori Mincho", serif';
  ctx.fillText("ATHENAEUM  ·  MOUNT PARNASSUS TOPOGRAPHIC SURVEY", pad + 20, pad + 30);

  ctx.textAlign = "right";
  ctx.fillStyle = inkSoft;
  ctx.font = '600 11.5px "IBM Plex Mono", monospace';
  ctx.fillText(`SCALE 1:25,000  ·  WORKS ${works.length} (DONE ${doneCount})  ·  BC ${bcCount}  ·  REF ${refCount}  ·  MAX ${maxAlt}m`, W - pad - 20, pad + 30);

  // Map viewport frame
  const mapX = pad + 20, mapY = pad + 52;
  const mapW = W - (pad + 20) * 2, mapH = 626;
  ctx.save();
  ctx.beginPath();
  ctx.rect(mapX, mapY, mapW, mapH);
  ctx.clip();
  if (typeof renderPlanMapSnapshotCanvas === "function") {
    const snapCv = renderPlanMapSnapshotCanvas(mapW, mapH, { dpr: 2 });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(snapCv, mapX, mapY, mapW, mapH);
  }
  ctx.restore();
  ctx.strokeStyle = ink; ctx.lineWidth = 1.2;
  ctx.strokeRect(mapX, mapY, mapW, mapH);

  // Subtle coordinate ticks around map border
  ctx.fillStyle = inkSoft;
  ctx.font = '500 9.5px "IBM Plex Mono", monospace';
  ctx.textAlign = "left";
  ctx.fillText("38°32'N", mapX + 4, mapY - 6);
  ctx.textAlign = "right";
  ctx.fillText("22°37'E  ·  WGS84 / SRTM", mapX + mapW - 4, mapY - 6);

  // Footer Cartographic Legend (zero emoji — geometric symbols)
  const legY = mapY + mapH + 28;
  ctx.textAlign = "left";
  ctx.font = '600 11px "IBM Plex Mono", monospace';
  let lx = mapX + 4;
  const drawLegendItem = (drawIcon, label) => {
    drawIcon(lx, legY);
    ctx.fillStyle = inkSoft;
    ctx.fillText(label, lx + 26, legY);
    lx += 34 + ctx.measureText(label).width + 18;
  };
  drawLegendItem((x, y) => {
    ctx.strokeStyle = seal; ctx.lineWidth = 2.0; ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 20, y); ctx.stroke();
  }, "踏破トレイル");
  drawLegendItem((x, y) => {
    ctx.strokeStyle = seal; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 20, y); ctx.stroke(); ctx.setLineDash([]);
  }, "未踏ルート");
  drawLegendItem((x, y) => {
    ctx.strokeStyle = gold; ctx.lineWidth = 1.6; ctx.setLineDash([5, 2.5, 1.5, 2.5]);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 20, y); ctx.stroke(); ctx.setLineDash([]);
  }, "迂回ルート");
  drawLegendItem((x, y) => {
    ctx.strokeStyle = ink; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x + 10, y - 5); ctx.lineTo(x + 5, y + 4); ctx.lineTo(x + 15, y + 4); ctx.closePath(); ctx.stroke();
    ctx.fillStyle = seal; ctx.fillRect(x + 10, y - 8, 4, 2.6);
  }, "BC設営");
  drawLegendItem((x, y) => {
    ctx.strokeStyle = accent; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.arc(x + 10, y, 5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(x + 10, y, 2, 0, Math.PI * 2); ctx.fill();
  }, "水場・常備書");
  if (STATE.ghostRoute) {
    drawLegendItem((x, y) => {
      ctx.strokeStyle = accent; ctx.lineWidth = 1.5; ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 20, y); ctx.stroke(); ctx.setLineDash([]);
    }, `GHOST: ${String(STATE.ghostRoute.title || "").slice(0, 14)}`);
  }

  // Bottom Quote / Motto & Metric Scale Bar
  const footY = H - pad - 42;
  ctx.strokeStyle = rule; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(mapX, footY - 24); ctx.lineTo(mapX + mapW, footY - 24); ctx.stroke();

  const qStr = String(customQuote || "").trim() || "PARNASSUS ARCHIVUM · 知の等高線測量図";
  ctx.textAlign = "left";
  ctx.fillStyle = ink;
  ctx.font = '500 15px "Shippori Mincho", "Zen Old Mincho", serif';
  ctx.fillText(qStr.length > 52 ? qStr.slice(0, 51) + "…" : qStr, mapX + 4, footY);

  // Metric Scale Bar (0 - 500 - 1000m) + Date Stamp
  const sbX = mapX + mapW - 190, sbY = footY - 4;
  ctx.strokeStyle = ink; ctx.lineWidth = 1.2;
  ctx.strokeRect(sbX, sbY, 100, 5);
  ctx.fillStyle = ink;
  ctx.fillRect(sbX, sbY, 50, 5);
  ctx.font = '500 9.5px "IBM Plex Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText("0", sbX, sbY + 14);
  ctx.fillText("500m", sbX + 50, sbY + 14);
  ctx.fillText("1km", sbX + 100, sbY + 14);
  ctx.textAlign = "right";
  ctx.fillStyle = inkSoft;
  ctx.fillText(new Date().toISOString().slice(0, 10), mapX + mapW - 4, footY + 3);

  return cv;
}

async function exportSurveyMapCardPng(customQuote = "") {
  try {
    if (typeof toast === "function") toast("2D測量図カード（PNG）を生成しています……", 1600);
    const cv = await drawSurveyMapCardCanvas(customQuote);
    const url = cv.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `athenaeum-survey-2d-${STATE.style || "usgs"}-${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
    if (typeof toast === "function") toast("2D測量図カード（PNG）を保存しました");
  } catch {
    if (typeof toast === "function") toast("2D測量図カードの生成に失敗しました");
  }
}
