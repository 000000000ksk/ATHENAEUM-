async function drawExLibrisCanvas(orientation, customQuote) {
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
  const blendRgb = (a, b, t) => [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t)
  ];
  const rgbaStr = (rgb, a = 1) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

  const folioRgb = toRgb(folio, [20, 33, 54]);
  const deskRgb = toRgb(desk, [14, 23, 38]);
  const inkRgb = toRgb(ink, [235, 229, 214]);
  const goldRgb = toRgb(gold, [213, 180, 112]);
  const accentRgb = toRgb(accent, [100, 181, 186]);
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
  const wmX = W * 0.5, wmY = isLand ? H * 0.52 : H * 0.54;
  const wmR = isLand ? 165 : 220;
  ctx.strokeStyle = rgbaStr(goldRgb, isLightPaper ? 0.14 : 0.10);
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

  // Washi Seigaiha subtle pattern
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
    const au = ctx.createLinearGradient(0, pad, W, pad + 260);
    au.addColorStop(0, "rgba(62,240,180,0.20)"); au.addColorStop(0.5, "rgba(122,215,240,0.14)"); au.addColorStop(1, "rgba(139,92,246,0.12)");
    ctx.fillStyle = au; ctx.fillRect(pad, pad, W - pad*2, 260);
    const cut = 20;
    const drawBev = (m, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(m+cut,m); ctx.lineTo(W-m-cut,m); ctx.lineTo(W-m,m+cut); ctx.lineTo(W-m,H-m-cut); ctx.lineTo(W-m-cut,H-m); ctx.lineTo(m+cut,H-m); ctx.lineTo(m,H-m-cut); ctx.lineTo(m,m+cut); ctx.closePath(); ctx.stroke(); };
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

  // Compute user stats & quote source
  const doneCount = STATE.works.filter(w => w.status === "踏破済" || w.status === "殿堂").length;
  const climbingCount = STATE.works.filter(w => w.status === "登攀中").length;
  const pinnedCount = STATE.works.filter(w => w.pinned).length;
  const maxAlt = Math.max(0, ...STATE.works.filter(w => w.status !== "未踏").map(w => Number(w.altitude) || 0));
  const autoQuoteWork = STATE.works.find(w => w.quote && (w.status === "殿堂" || w.status === "踏破済")) || STATE.works.find(w => w.quote);
  const quote = (customQuote || autoQuoteWork?.quote || "時は流転する出来事の河であり、激しい流れである。").trim();
  const quoteSource = !customQuote && autoQuoteWork
    ? `— 『${autoQuoteWork.title}』 ${autoQuoteWork.author || ""} · ${fmtAlt(autoQuoteWork.altitude)}`
    : "";

  // 3. Realistic 3-Layer Parnassus Mountain Panorama (Real Elevation + Ridge Shading + Engraved Hatching + Mist)
  const mapX = pad + (st === "lone-trail" || st === "sf-edition" ? 50 : 38);
  const mapW = W - mapX - (pad + 38);
  const mapH = isLand ? 168 : 300;
  const mapBottom = H - pad - (isLand ? 68 : 96);
  const mapTop = mapBottom - mapH;

  ctx.save();
  ctx.beginPath();
  ctx.rect(mapX, mapTop - 16, mapW, mapH + 22);
  ctx.clip();

  // Optional Kjerag halo behind massif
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

  // Sample real Parnassus elevation bands (far / mid / foreground)
  const sampleBand = (nyMin, nyMax, scaleY, cragSeed) => {
    const N = 140;
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const nx = (t * 2 - 1) * 0.92;
      let maxH = 0;
      for (let s = 0; s <= 12; s++) {
        const ny = nyMin + (nyMax - nyMin) * (s / 12);
        const h = typeof getElevation === "function" ? getElevation(nx, ny) : 0;
        if (h > maxH) maxH = h;
      }
      // Subtle rocky crag detail scaled by altitude
      const crag = (1 - Math.abs(Math.sin(t * 38 + cragSeed))) * 58 * Math.min(1, maxH / 900);
      const elev = Math.min(2457, maxH + crag);
      const px = mapX + t * mapW;
      const py = mapBottom - (elev / 2457) * (mapH * scaleY);
      pts.push({ x: px, y: py, elev });
    }
    return pts;
  };

  const ridgeLayers = [
    { ny0: -0.78, ny1: -0.18, sy: 0.94, seed: 1.1, shadeMix: 0.24, mistA: 0.50, strokeA: 0.34, hatch: false },
    { ny0: -0.22, ny1:  0.26, sy: 0.80, seed: 2.7, shadeMix: 0.44, mistA: 0.30, strokeA: 0.56, hatch: true },
    { ny0:  0.20, ny1:  0.76, sy: 0.62, seed: 4.3, shadeMix: 0.68, mistA: 0.14, strokeA: 0.82, hatch: true }
  ];

  const rockDark = isLightPaper ? blendRgb(inkRgb, accentRgb, 0.22) : blendRgb(deskRgb, [0, 0, 0], 0.45);
  const rockMid = isLightPaper ? blendRgb(folioRgb, inkRgb, 0.34) : blendRgb(folioRgb, accentRgb, 0.36);
  const sunlitCrest = isLightPaper ? blendRgb(folioRgb, goldRgb, 0.42) : blendRgb(goldRgb, inkRgb, 0.35);

  ridgeLayers.forEach((L, lIdx) => {
    const pts = sampleBand(L.ny0, L.ny1, L.sy, L.seed);
    // Body fill with atmospheric vertical gradient
    const g = ctx.createLinearGradient(0, mapTop, 0, mapBottom);
    const topCol = blendRgb(folioRgb, rockMid, L.shadeMix);
    const botCol = blendRgb(folioRgb, rockDark, L.shadeMix * 0.72);
    g.addColorStop(0, rgbaStr(topCol, isLightPaper ? 0.78 : 0.86));
    g.addColorStop(0.72, rgbaStr(botCol, isLightPaper ? 0.42 : 0.62));
    g.addColorStop(1, rgbaStr(folioRgb, 0.08));

    ctx.beginPath();
    ctx.moveTo(pts[0].x, mapBottom + 6);
    for (let i = 0; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.lineTo(pts[pts.length - 1].x, mapBottom + 6);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();

    // Engraved directional shading (east-facing shadow slopes & sunlit west ridges)
    if (L.hatch) {
      for (let i = 2; i < pts.length - 2; i += 2) {
        const slope = pts[i + 1].y - pts[i - 1].y; // > 0 means descending to the right (shadow side)
        const hFrac = pts[i].elev / 2457;
        if (hFrac < 0.14) continue;
        const len = Math.min(mapBottom - pts[i].y - 4, (14 + hFrac * 44) * (lIdx === 2 ? 1.0 : 0.75));
        if (len <= 4) continue;
        ctx.beginPath();
        if (slope > 0.35) {
          // Shadow slope engraving stroke
          ctx.strokeStyle = rgbaStr(rockDark, isLightPaper ? 0.24 : 0.38);
          ctx.lineWidth = 1.05;
          ctx.moveTo(pts[i].x, pts[i].y + 1);
          ctx.lineTo(pts[i].x + len * 0.42, pts[i].y + len);
        } else if (slope < -0.35) {
          // Sunlit facet highlight
          ctx.strokeStyle = rgbaStr(sunlitCrest, isLightPaper ? 0.36 : 0.24);
          ctx.lineWidth = 0.9;
          ctx.moveTo(pts[i].x, pts[i].y + 1);
          ctx.lineTo(pts[i].x - len * 0.30, pts[i].y + len * 0.72);
        }
        ctx.stroke();
      }
    }

    // Crisp ridgeline stroke
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) i === 0 ? ctx.moveTo(pts[i].x, pts[i].y) : ctx.lineTo(pts[i].x, pts[i].y);
    ctx.strokeStyle = rgbaStr(lIdx === 2 ? inkRgb : goldRgb, L.strokeA);
    ctx.lineWidth = lIdx === 2 ? 1.55 : 1.05;
    ctx.stroke();

    // Valley mist veil between layers
    const mist = ctx.createLinearGradient(0, mapBottom - mapH * 0.42, 0, mapBottom);
    mist.addColorStop(0, rgbaStr(folioRgb, 0));
    mist.addColorStop(1, rgbaStr(folioRgb, L.mistA));
    ctx.fillStyle = mist;
    ctx.fillRect(mapX, mapBottom - mapH * 0.42, mapW, mapH * 0.42);
  });

  // Current max altitude dashed survey line
  if (maxAlt > 0) {
    const altY = mapBottom - Math.min(0.92, maxAlt / 2457) * (mapH * 0.94);
    ctx.save();
    ctx.strokeStyle = rgbaStr(accentRgb, 0.78);
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(mapX, altY); ctx.lineTo(mapX + mapW, altY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = accent;
    ctx.font = '600 10.5px "IBM Plex Mono", monospace';
    ctx.textAlign = "right";
    ctx.fillText(`REACHED ${maxAlt.toLocaleString("en-US")} m`, mapX + mapW - 4, altY - 5);
    ctx.restore();
  }

  // Summit markers for main Parnassus peaks
  if (typeof PARNASSUS_PEAKS !== "undefined") {
    ctx.save();
    ctx.textAlign = "center";
    ctx.font = '500 10px "Shippori Mincho", "Noto Serif JP", serif';
    PARNASSUS_PEAKS.slice(0, 4).forEach(pk => {
      const px = mapX + ((pk.nx / 0.92 + 1) * 0.5) * mapW;
      const py = mapBottom - (pk.maxAlt / 2457) * (mapH * 0.92);
      ctx.fillStyle = rgbaStr(goldRgb, 0.85);
      ctx.beginPath(); ctx.moveTo(px, py - 5); ctx.lineTo(px - 3.5, py + 2); ctx.lineTo(px + 3.5, py + 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgbaStr(inkRgb, 0.62);
      ctx.fillText(pk.short, px, py - 8);
    });
    ctx.restore();
  }

  // Star-plot of user's traversed / climbing / pinned works
  const plotted = STATE.works.filter(w => w.status !== "未踏" || w.pinned);
  for (const w of plotted) {
    const px = mapX + Math.max(0.04, Math.min(0.96, (w.x || MAP_W / 2) / MAP_W)) * mapW;
    const py = mapBottom - 8 - Math.max(0.04, Math.min(0.90, (Number(w.altitude) || 500) / 2457)) * (mapH * 0.88);
    const col = (w.status === "殿堂" || w.pinned) ? gold : (w.status === "踏破済" ? accent : seal);
    ctx.globalAlpha = 0.34; ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(px, py, w.pinned ? 8.5 : 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.98; ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(px, py, w.pinned ? 3.2 : 2.3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // Baseline rule under mountain panorama
  ctx.strokeStyle = rgbaStr(goldRgb, 0.45);
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(mapX, mapBottom); ctx.lineTo(mapX + mapW, mapBottom); ctx.stroke();

  // 4. Typography & Stats
  const brand = getStyleBrand(st), gGlyph = dividerGlyph();

  ctx.textAlign = "center";
  ctx.fillStyle = gold; ctx.font = `600 ${isLand ? 15 : 17}px "IBM Plex Mono", monospace`;
  ctx.fillText(`EX LIBRIS  ${gGlyph}  MONS PARNASSUS`, W / 2, pad + (isLand ? 54 : 74));

  if (st === "hellenic") {
    ctx.strokeStyle = gold; ctx.lineWidth = 1.4;
    ctx.strokeRect(W / 2 - 230, pad + (isLand ? 70 : 94), 460, isLand ? 56 : 64);
  } else if (st === "washi") {
    ctx.fillStyle = desk; ctx.fillRect(W / 2 - 210, pad + (isLand ? 70 : 94), 420, isLand ? 56 : 64);
    ctx.strokeStyle = seal; ctx.lineWidth = 2; ctx.strokeRect(W / 2 - 210, pad + (isLand ? 70 : 94), 420, isLand ? 56 : 64);
  } else if (st === "lone-trail") {
    const bw = Math.min(W - pad * 2 - 120, 560), bh = isLand ? 58 : 68, by = pad + (isLand ? 68 : 92);
    ctx.fillStyle = "#e5cf2c"; ctx.fillRect(W / 2 - bw / 2 + 6, by + 6, bw, bh);
    ctx.fillStyle = ink; ctx.fillRect(W / 2 - bw / 2, by, bw, bh);
    ctx.fillStyle = accent; ctx.fillRect(W / 2 - bw / 2, by, 10, bh);
  } else if (st === "sf-edition") {
    const by = pad + (isLand ? 130 : 162);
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
  ctx.fillText(brand.name, W / 2, pad + (isLand ? 112 : 144));
  ctx.restore();

  ctx.fillStyle = st === "sf-edition" ? desk : inkSoft;
  ctx.font = `${isLand ? 14 : 15.5}px "IBM Plex Mono", "Shippori Mincho", "Noto Serif JP", serif`;
  ctx.fillText(`${st === "sf-edition" ? "❶  " : ""}ATHENAEUM  ·  ${STYLE_LABELS[st] || st}  ·  ${new Date().toISOString().slice(0, 10)}`, W / 2, pad + (isLand ? 149 : 182));

  // 4-Stat Ruled Bar
  const statY = isLand ? 252 : 344;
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
  const divY = statY + (isLand ? 54 : 66);
  ctx.strokeStyle = gold; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(W / 2 - 220, divY); ctx.lineTo(W / 2 - 24, divY); ctx.moveTo(W / 2 + 24, divY); ctx.lineTo(W / 2 + 220, divY); ctx.stroke();
  ctx.fillStyle = gold; ctx.font = "16px serif"; ctx.fillText(gGlyph, W / 2, divY + 5);

  // Decorative Quote + Source Attribution
  const qFontSize = isLand ? 21 : 25, lineH = isLand ? 34 : 42;
  ctx.fillStyle = gold; ctx.globalAlpha = 0.42; ctx.font = `600 ${isLand ? 52 : 64}px "Cormorant Garamond", serif`;
  ctx.fillText("“", W / 2 - (isLand ? 350 : 270), divY + (isLand ? 46 : 62));
  ctx.globalAlpha = 1;
  ctx.fillStyle = ink; ctx.font = `italic ${qFontSize}px "Shippori Mincho", "Noto Serif JP", serif`;
  const maxW = W - pad * 2 - 168, chars = Array.from(`「${quote}」`), lines = [];
  let cur = "";
  for (const ch of chars) {
    if (ctx.measureText(cur + ch).width > maxW) { lines.push(cur); cur = ch; } else cur += ch;
  }
  if (cur) lines.push(cur);
  const visibleLines = lines.slice(0, isLand ? 2 : 4);
  const qStartY = divY + (isLand ? 48 : 68);
  visibleLines.forEach((ln, i) => ctx.fillText(ln, W / 2, qStartY + i * lineH));

  let afterQuoteY = qStartY + visibleLines.length * lineH;
  if (quoteSource) {
    ctx.fillStyle = inkSoft;
    ctx.font = `400 ${isLand ? 12.5 : 14}px "Shippori Mincho", "Noto Serif JP", serif`;
    ctx.fillText(quoteSource.length > 52 ? quoteSource.slice(0, 51) + "…" : quoteSource, W / 2, afterQuoteY + 4);
    afterQuoteY += 26;
  }

  // 5. Six-Peak Domain Survey Bars (Portrait: fills mid-section with crisp cartographic density)
  if (!isLand && typeof PARNASSUS_PEAKS !== "undefined") {
    const barTop = Math.min(mapTop - 138, Math.max(afterQuoteY + 26, 595));
    const gridW = W - pad * 2 - 110;
    const gridX = (W - gridW) / 2;
    const cellW = (gridW - 36) / 2;
    const maxPeakCount = Math.max(1, ...PARNASSUS_PEAKS.map(pk => STATE.works.filter(w => w.domain === pk.id).length));

    ctx.save();
    ctx.textAlign = "left";
    ctx.fillStyle = inkFaint;
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.fillText("RIDGE SURVEY // 6-PEAK DISTRIBUTION", gridX, barTop - 14);
    ctx.strokeStyle = rgbaStr(toRgb(rule, [79, 109, 145]), 0.45);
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

      ctx.fillStyle = inkSoft;
      ctx.font = '500 12.5px "Shippori Mincho", "Noto Serif JP", serif';
      ctx.textAlign = "left";
      ctx.fillText(`△ ${pk.disc}`, bx, by + 12);

      ctx.fillStyle = inkFaint;
      ctx.font = '500 11px "IBM Plex Mono", monospace';
      ctx.textAlign = "right";
      ctx.fillText(`${doneIn}/${worksIn.length}`, bx + cellW, by + 12);

      // Bar track
      ctx.fillStyle = rgbaStr(inkRgb, 0.10);
      ctx.fillRect(bx, by + 18, cellW, 5);
      // Total collected bar
      ctx.fillStyle = rgbaStr(goldRgb, 0.45);
      ctx.fillRect(bx, by + 18, cellW * ratio, 5);
      // Traversed bar
      if (doneRatio > 0) {
        ctx.fillStyle = accent;
        ctx.fillRect(bx, by + 18, cellW * doneRatio, 5);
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
      ctx.fillStyle = rgbaStr(folioRgb, 0.85);
      ctx.strokeStyle = rgbaStr(goldRgb, 0.72);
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