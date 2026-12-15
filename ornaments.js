/**
 * @file js/core/ornaments.js
 * @role 文化圏隅飾りSVG・ブランド表記・六峰/十二節気紋章（SVG & Canvas）・外部リンク行生成
 * @depends state-utils.js (STATE, esc, peakInfo)
 * @provides cornerRosettesHtml, dividerGlyph, STYLE_LABELS, STYLE_BRAND, getStyleBrand, peakEmblemSvg, solarEmblemSvg, drawSolarEmblemCanvas, renderExternalLinksHtml
 * @do-not-break STYLE_LABELS / STYLE_BRAND のスタイルIDキー
 */
"use strict";

function cornerRosettesHtml() {
  const motifs = {
    persian: `<path d="M2 18V5Q2 2 5 2H18M3 11L11 3M5 5L8 8M7 2L2 7" fill="none" stroke="var(--gold)" stroke-width=".95"/><circle cx="6" cy="6" r="1.4" fill="var(--accent)"/>`,
    hellenic: `<path d="M2 18V2H18M6 14V6H14V10H10" fill="none" stroke="var(--gold)" stroke-width="1.1"/>`,
    sinosphere: `<path d="M2 18V2H18M5 15V5H15M5 10H10V5" fill="none" stroke="var(--gold)" stroke-width="1"/><rect x="2" y="2" width="3" height="3" fill="var(--seal)" opacity=".7"/>`,
    "ming-garden": `<path d="M2 18V8Q2 2 8 2H18M2 12L9 2M6 16L13 6" fill="none" stroke="var(--gold)" stroke-width=".9"/><circle cx="5.5" cy="5.5" r="1.1" fill="var(--accent)"/>`,
    washi: `<path d="M2 16A14 14 0 0 1 16 2M2 11A9 9 0 0 1 11 2M2 6A4 4 0 0 1 6 2" fill="none" stroke="var(--accent)" stroke-width=".85" opacity=".78"/>`,
    venetian: `<path d="M2 18C2 8 8 2 18 2M4 11C7 11 11 7 11 4M6 6C8 4 10 6 8 8C6 10 4 8 6 6Z" fill="none" stroke="var(--gold)" stroke-width=".95"/>`,
    celtic: `<path d="M2 18V6C2 3 5 2 8 4C11 6 8 10 5 8C3 6.5 5 3 9 2H18" fill="none" stroke="var(--gold)" stroke-width="1.15"/><circle cx="6.2" cy="6.2" r="1" fill="var(--seal)"/>`,
    mesopotamia: `<path d="M2 18V11H6V6H11V2H18M4 14H8V9H13V4" fill="none" stroke="var(--gold)" stroke-width="1.05"/>`,
    british: `<path d="M2 18V2H18M2 7L7 2M5 11L11 5" fill="none" stroke="var(--gold)" stroke-width=".95"/><rect x="3.5" y="3.5" width="2.2" height="2.2" fill="var(--gold)"/>`,
    german: ``,
    egypt: `<path d="M2 18V9Q2 2 9 2H18M5 12Q5 5 12 5M6 10L10 6" fill="none" stroke="var(--gold)" stroke-width="1"/><circle cx="7.5" cy="7.5" r="1.6" fill="none" stroke="var(--accent)" stroke-width=".9"/>`,
    mongol: `<path d="M2 18V6H6V2H18M4 12L8 8L12 12L8 16Z" fill="none" stroke="var(--gold)" stroke-width=".95"/><circle cx="8" cy="12" r="1.2" fill="var(--seal)"/>`,
    islam: `<rect x="4" y="4" width="8" height="8" fill="none" stroke="var(--gold)" stroke-width=".95"/><rect x="4" y="4" width="8" height="8" transform="rotate(45 8 8)" fill="none" stroke="var(--gold)" stroke-width=".95"/><circle cx="8" cy="8" r="1.3" fill="var(--accent)"/>`,
    india: `<path d="M2 18V6Q6 6 6 2H18M4 12Q8 10 10 4Q12 8 16 6" fill="none" stroke="var(--gold)" stroke-width=".95"/><circle cx="7" cy="7" r="1.4" fill="var(--seal)"/>`,
    israel: `<path d="M2 18V2H18M9 3.5L13.5 11H4.5ZM9 12.5L13.5 5H4.5Z" fill="none" stroke="var(--gold)" stroke-width=".9"/>`,
    byzantine: `<path d="M2 18V8A6 6 0 0 1 8 2H18M8 5V13M4 9H12" fill="none" stroke="var(--gold)" stroke-width="1"/><circle cx="8" cy="9" r="3.6" fill="none" stroke="var(--accent)" stroke-width=".85"/>`,
    astrolabe: `<circle cx="9" cy="9" r="6.5" fill="none" stroke="var(--gold)" stroke-width=".9"/><circle cx="9" cy="9" r="2.2" fill="none" stroke="var(--accent)" stroke-width=".9"/><path d="M9 1V17M1 9H17" fill="none" stroke="var(--gold)" stroke-width=".75"/>`,
    mesoamerica: `<path d="M2 18V2H18M6 14V6H14M6 10H10V6" fill="none" stroke="var(--gold)" stroke-width="1.2"/><circle cx="13" cy="13" r="1.4" fill="var(--seal)"/>`,
    tibetan: `<path d="M2 18V6H6V2H18M5 10L9 6L13 10L9 14Z" fill="none" stroke="var(--gold)" stroke-width="1"/><circle cx="9" cy="10" r="1.5" fill="var(--seal)"/>`,
    botanical: `<path d="M2 18V4Q2 2 4 2H18M3 14Q7 6 15 3M6 11L9 12M9 7L12 8" fill="none" stroke="var(--gold)" stroke-width=".9"/><circle cx="15" cy="3" r="1.1" fill="var(--accent)"/>`,
    incunabula: `<path d="M2 18V2H18M5 15V5H15" fill="none" stroke="var(--seal)" stroke-width="1.1"/><circle cx="5" cy="5" r="1.6" fill="var(--seal)"/>`,
    "swiss-grid": `<path d="M9 3V15M3 9H15" fill="none" stroke="var(--rule-strong)" stroke-width=".9"/>`,
    "lone-trail": `<path d="M2 13V2H13" fill="none" stroke="var(--ink)" stroke-width="1.5"/><path d="M4.5 11.5C4.5 9.2 7.5 9.2 9.5 11.5C11.5 13.8 14.5 13.8 14.5 11.5C14.5 9.2 11.5 9.2 9.5 11.5C7.5 13.8 4.5 13.8 4.5 11.5Z" fill="none" stroke="var(--accent)" stroke-width="1.15"/><path d="M6.2 11.5H7.6M6.9 10.8V12.2M11.6 11.5H13" stroke="var(--ink)" stroke-width=".85"/><rect x="14" y="2" width="3" height="3" fill="var(--signal,#e5cf2c)"/>`,
    "siracusa-carnival": `<path d="M3 16V4H9A2.2 2.2 0 1 1 13 4H17V10A2.2 2.2 0 1 0 17 14V17H3Z" fill="none" stroke="#f5e625" stroke-width="1.1"/><polygon points="10,7 13,10 10,13 7,10" fill="#e5223c"/><circle cx="15.5" cy="5.5" r="1.2" fill="#f5e625"/>`,
    "kjerag": `<path d="M2 18V2H18M2 10L10 2" fill="none" stroke="var(--gold)" stroke-width="1"/><polygon points="8,5 11,8 8,11 5,8" fill="none" stroke="var(--accent)" stroke-width="1"/><polygon points="8,6.7 9.3,8 8,9.3 6.7,8" fill="var(--seal)"/>`,
    "boreal-sami": `<path d="M2 18L9 2L16 18M4 11L9 5L14 11M9 2V18" fill="none" stroke="var(--accent)" stroke-width=".95"/><circle cx="9" cy="11" r="1.4" fill="var(--seal)"/>`,
    "leithanien": `<path d="M2 18L9 2L16 18M2 12H16M2 8H16" fill="none" stroke="var(--gold)" stroke-width=".95"/><polygon points="9,8 11,10 9,12 7,10" fill="var(--seal)"/>`,
    "laterano": `<circle cx="9" cy="9" r="6" fill="none" stroke="var(--gold)" stroke-width="1.1"/><path d="M9 1V17M1 9H17" fill="none" stroke="var(--accent)" stroke-width=".8"/><circle cx="9" cy="9" r="1.5" fill="var(--seal)"/>`,
    "aegir-iberia": `<path d="M2 14V2H14M6 10A4 4 0 1 1 14 10" fill="none" stroke="var(--accent)" stroke-width="1.05"/><circle cx="10" cy="10" r="1.4" fill="var(--gold)"/>`,
    "sf-edition": `<path d="M9 2V16M2 9H16" fill="none" stroke="var(--ink-soft)" stroke-width=".75"/><circle cx="9" cy="9" r="5.5" fill="none" stroke="var(--accent)" stroke-width=".85" stroke-dasharray="2,2"/><circle cx="14.5" cy="9" r="1.3" fill="var(--seal)"/>`,
    "sagrada-gaudi": ``,
    "vangogh-impasto": ``,
    "seurat-pointillism": ``,
    "dune-aeolian": ``,
    "solaris-caustics": ``
  };
  const inner = motifs[STATE.style] ?? motifs.persian;
  if (!inner) return "";
  const svg = `<svg viewBox="0 0 20 20" width="18" height="18">${inner}</svg>`;
  return `<span class="rosette tl">${svg}</span><span class="rosette tr">${svg}</span><span class="rosette bl">${svg}</span><span class="rosette br">${svg}</span>`;
}
const dividerGlyph = () => ({ persian:"❖", hellenic:"△", sinosphere:"回", "ming-garden":"✿", washi:"〰", venetian:"❦", celtic:"✣", mesopotamia:"◈", british:"❧", german:"§", egypt:"☥", mongol:"❖", islam:"۞", india:"✿", israel:"✡", byzantine:"✥", astrolabe:"⊕", mesoamerica:"❖", tibetan:"◈", botanical:"❧", incunabula:"¶", "swiss-grid":"＋", "lone-trail":"∞", "siracusa-carnival":"♦", "kjerag":"◈", "boreal-sami":"✧", "leithanien":"|:⚜:|", "laterano":"☀", "aegir-iberia":"⌖", "sf-edition":"◎", "sagrada-gaudi":"✦", "vangogh-impasto":"✹", "seurat-pointillism":"◌", "dune-aeolian":"≈", "solaris-caustics":"◈" }[STATE.style] || "❖");
const STYLE_LABELS = { persian:"ペルシア・イスファハン", hellenic:"古典ギリシャ・デルフォイ", sinosphere:"宋版・木版刊本", "ming-garden":"明清・蘇州園林", washi:"平安・和本と書院造", venetian:"ヴェネツィア古典活版", celtic:"中世ケルト・ケルズの書", mesopotamia:"バビロン・王立粘土板", british:"英国・ボドリアン革装本", german:"独逸・ライプツィヒ学術版", egypt:"古代エジプト・アレクサンドリア", mongol:"モンゴル・草原の伝統写本", islam:"イスラム黄金期・知恵の館", india:"古代インド・ナーランダ貝葉経", israel:"古代イスラエル・ソロモンの書庫", byzantine:"ビザンツ帝国・コンスタンティノープル", astrolabe:"天球儀・アストロラーベ測量術", mesoamerica:"マヤ・アステカ絵文書", tibetan:"チベット・雪山の紺紙経典", botanical:"19世紀・博物誌と植物図鑑", incunabula:"初期活版・インキュナブラ", "swiss-grid":"スイス・グリッド", "lone-trail":"孤星・軌道測量", "siracusa-carnival":"シラクーザ・カルネヴァーレ", "kjerag":"聖山イェラグ・カランド", "boreal-sami":"極北・サーミ", "leithanien":"高塔・リターニア", "laterano":"白亜・ラテラーノ", "aegir-iberia":"深海・エーギル", "sf-edition":"ハヤカワSF装丁・相変臨界", "sagrada-gaudi":"聖家族・ガウディの光堂", "vangogh-impasto":"ゴッホ・渦流インパスト", "seurat-pointillism":"スーラ・新印象派光学点描", "dune-aeolian":"デューン・風成砂紋パステル", "solaris-caustics":"ソラリス・二重太陽コースティクス" };
let _mongolSupportCache = null;
function supportsMongolianScript() {
  if (_mongolSupportCache !== null) return _mongolSupportCache;
  try {
    const cv = document.createElement("canvas"); cv.width = 40; cv.height = 40;
    const ctx = cv.getContext("2d");
    const drawSig = ch => {
      ctx.clearRect(0, 0, 40, 40);
      ctx.font = '24px "Mongolian Baiti", "Noto Sans Mongolian", serif';
      ctx.fillStyle = "#000"; ctx.fillText(ch, 4, 28);
      return cv.toDataURL();
    };
    const sigTarget = drawSig("ᠠ"), sigNotdef = drawSig("\uFFFF"), sigBlank = drawSig(" ");
    _mongolSupportCache = sigTarget !== sigNotdef && sigTarget !== sigBlank;
  } catch { _mongolSupportCache = false; }
  return _mongolSupportCache;
}
const STYLE_BRAND = {
  persian: { name:"آتنیوم", dir:"rtl", showLatinTag:true, canvasFont:'"Amiri", "Shippori Mincho", "Noto Serif JP", serif' },
  hellenic: { name:"ΑΘΗΝΑΙΟΝ", dir:"ltr", showLatinTag:true, canvasFont:'"Cinzel", "Zen Old Mincho", "Noto Serif JP", serif' },
  sinosphere: { name:"阿典閣", dir:"ltr", showLatinTag:true, canvasFont:'"Zen Old Mincho", "Shippori Mincho", "Noto Serif JP", serif' },
  "ming-garden": { name:"雅典書院", dir:"ltr", showLatinTag:true, canvasFont:'"Klee One", "Shippori Mincho", "Noto Serif JP", serif' },
  washi: { name:"あてねうむ", dir:"ltr", showLatinTag:true, canvasFont:'"Yuji Syuku", "Shippori Mincho", "Noto Serif JP", serif' },
  venetian: { name:"ATHENAEUM", dir:"ltr", showLatinTag:false, canvasFont:'"IM Fell English", "Cormorant Garamond", serif' },
  celtic: { name:"ATHENAEUM", dir:"ltr", showLatinTag:false, canvasFont:'"Uncial Antiqua", "EB Garamond", serif' },
  mesopotamia: { name:"◂ ATHENAEUM ▸", dir:"ltr", showLatinTag:false, canvasFont:'"Cinzel Decorative", "Cinzel", serif' },
  british: { name:"ATHENAEUM", dir:"ltr", showLatinTag:false, canvasFont:'"Playfair Display", "Shippori Mincho", serif' },
  german: { name:"Athenaeum", dir:"ltr", showLatinTag:false, canvasFont:'"UnifrakturMaguntia", "Cinzel", serif' },
  egypt: { name:"☥ ΑΘΗΝΑΙΟΝ ☥", dir:"ltr", showLatinTag:true, canvasFont:'"Cinzel", "Cormorant Garamond", "Noto Serif JP", serif' },
  mongol: { name:"АТЕНЕУМ", traditional:"ᠠᠲᠧᠨᠧᠦᠮ", dir:"ltr", showLatinTag:true, canvasFont:'"Cormorant Garamond", "Zen Old Mincho", "Noto Serif JP", serif' },
  islam: { name:"أثينيوم", dir:"rtl", showLatinTag:true, canvasFont:'"Amiri", "Shippori Mincho", "Noto Serif JP", serif' },
  india: { name:"अथेनियम", dir:"ltr", showLatinTag:true, canvasFont:'"Noto Serif Devanagari", "Shippori Mincho", "Noto Serif JP", serif' },
  israel: { name:"אתנאום", dir:"rtl", showLatinTag:true, canvasFont:'"Noto Serif Hebrew", "Zen Old Mincho", "Noto Serif JP", serif' },
  byzantine: { name:"ΑΘΗΝΑΙΟΝ", dir:"ltr", showLatinTag:true, canvasFont:'"Cinzel Decorative", "Cinzel", "Noto Serif JP", serif' },
  astrolabe: { name:"ATHENAEUM", dir:"ltr", showLatinTag:false, canvasFont:'"Cinzel", "Cormorant Garamond", "Noto Serif JP", serif' },
  mesoamerica: { name:"ATHENAEUM", dir:"ltr", showLatinTag:false, canvasFont:'"Cinzel", "Zen Old Mincho", "Noto Serif JP", serif' },
  tibetan: { name:"ཨ་ཐེ་ནེ་འུམ", dir:"ltr", showLatinTag:true, canvasFont:'"Noto Serif Tibetan", "Zen Old Mincho", "Noto Serif JP", serif' },
  botanical: { name:"ATHENAEUM", dir:"ltr", showLatinTag:false, canvasFont:'"Cormorant Garamond", "Shippori Mincho", serif' },
  incunabula: { name:"¶ ATHENAEUM", dir:"ltr", showLatinTag:false, canvasFont:'"IM Fell English", "EB Garamond", serif' },
  "swiss-grid": { name:"ATHENAEUM", dir:"ltr", showLatinTag:false, canvasFont:'"IBM Plex Mono", "Noto Sans JP", sans-serif' },
  "lone-trail": { name:"ATHENAEUM // 01", dir:"ltr", showLatinTag:false, canvasFont:'"Noto Sans JP", "IBM Plex Mono", sans-serif' },
  "siracusa-carnival": { name:"ATHENAEUM // ACT", dir:"ltr", showLatinTag:false, canvasFont:'"Playfair Display", "Noto Sans JP", serif' },
  "kjerag": { name:"ATHENAEUM", dir:"ltr", showLatinTag:false, canvasFont:'"Cormorant Garamond", "Cinzel", "Shippori Mincho", serif' },
  "boreal-sami": { name:"ATHENAEUM", dir:"ltr", showLatinTag:false, canvasFont:'"Cinzel", "Shippori Mincho", serif' },
  "leithanien": { name:"ATHENAEUM", dir:"ltr", showLatinTag:false, canvasFont:'"Cinzel Decorative", "Cormorant Garamond", serif' },
  "laterano": { name:"ATHENAEUM", dir:"ltr", showLatinTag:false, canvasFont:'"Cinzel", "Playfair Display", serif' },
  "aegir-iberia": { name:"ATHENAEUM // DEPTH", dir:"ltr", showLatinTag:false, canvasFont:'"IBM Plex Mono", "Noto Sans JP", monospace' },
  "sf-edition": { name:"ATHENAEUM", dir:"ltr", showLatinTag:false, canvasFont:'"Shippori Mincho", "Cormorant Garamond", serif' },
  "sagrada-gaudi": { name:"ATHENAEUM", dir:"ltr", showLatinTag:false, canvasFont:'"Cinzel", "Cormorant Garamond", "Shippori Mincho", serif' },
  "vangogh-impasto": { name:"ATHENAEUM", dir:"ltr", showLatinTag:false, canvasFont:'"Cormorant Garamond", "Shippori Mincho", serif' },
  "seurat-pointillism": { name:"ATHENAEUM", dir:"ltr", showLatinTag:false, canvasFont:'"Cormorant Garamond", "Shippori Mincho", serif' },
  "dune-aeolian": { name:"ATHENAEUM", dir:"ltr", showLatinTag:false, canvasFont:'"Cinzel", "Shippori Mincho", serif' },
  "solaris-caustics": { name:"ATHENAEUM // SOLARIS", dir:"ltr", showLatinTag:false, canvasFont:'"IBM Plex Mono", "Shippori Mincho", monospace' }
};
function getStyleBrand(style) {
  const b = STYLE_BRAND[style] || STYLE_BRAND.persian;
  if (style === "mongol") {
    return supportsMongolianScript()
      ? { ...b, name:b.traditional, canvasFont:'"Mongolian Baiti", "Noto Sans Mongolian", "Cormorant Garamond", serif' }
      : b;
  }
  return b;
}

function peakEmblemSvg(domainId, size = 16) {
  const paths = {
    math: `<polygon points="10,2 18,10 10,18 2,10" fill="none" stroke="currentColor" stroke-width="1.15"/><path d="M10 2V18M2 10H18" fill="none" stroke="currentColor" stroke-width=".75" opacity=".7"/>`,
    lang: `<path d="M10 10m-7 0a7 7 0 1 1 14 0a5 5 0 1 1 -10 0a3 3 0 1 1 6 0" fill="none" stroke="currentColor" stroke-width="1.1"/>`,
    phil: `<path d="M10 3V17M4 6H16M4 6L2 12H6ZM16 6L14 12H18ZM7 17H13" fill="none" stroke="currentColor" stroke-width="1.05"/>`,
    life: `<path d="M10 18V3M10 13L5 9M10 10L15 6M10 7L6 4M10 18Q3 12 10 2Q17 12 10 18Z" fill="none" stroke="currentColor" stroke-width="1.05"/>`,
    hist: `<path d="M2 14A8 8 0 0 1 18 14M2 14H18M10 14L14 6" fill="none" stroke="currentColor" stroke-width="1.1"/><circle cx="10" cy="14" r="1.4" fill="currentColor"/>`,
    art:  `<rect x="2.5" y="4" width="15" height="12" fill="none" stroke="currentColor" stroke-width="1.05"/><path d="M11.8 4V16M11.8 11.4H17.5M2.5 16A9.3 9.3 0 0 1 11.8 6.7" fill="none" stroke="currentColor" stroke-width=".95"/>`
  };
  return `<span class="peak-emblem" title="${esc(peakInfo(domainId).disc)}"><svg width="${size}" height="${size}" viewBox="0 0 20 20" aria-hidden="true">${paths[domainId] || paths.math}</svg></span>`;
}
function solarEmblemSvg(termId, size = 14) {
  const paths = {
    risshun:   `<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width=".9" opacity=".55"/><path d="M12 4.5C13.6 7 13.6 9.5 12 11C10.4 9.5 10.4 7 12 4.5ZM19 9.6C16.2 10.2 14.1 11.2 13 12.5C15.1 13.4 17.4 12.2 19 9.6ZM5 9.6C7.8 10.2 9.9 11.2 11 12.5C8.9 13.4 6.6 12.2 5 9.6ZM7.5 18.2C8.6 15.6 10.2 14.2 11.6 13.4C11.4 15.8 9.8 17.6 7.5 18.2ZM16.5 18.2C15.4 15.6 13.8 14.2 12.4 13.4C12.6 15.8 14.2 17.6 16.5 18.2Z" fill="none" stroke="currentColor" stroke-width="1.05"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/>`,
    keichitsu: `<polygon points="12,2.5 21.5,12 12,21.5 2.5,12" fill="none" stroke="currentColor" stroke-width=".9" opacity=".55"/><path d="M12 19V7M12 13Q7.5 11.5 6.5 7.5Q10.5 8 12 12M12 11.5Q16.5 10 17.5 6.5Q13.5 7 12 11" fill="none" stroke="currentColor" stroke-width="1.15"/><path d="M6 19H18" stroke="currentColor" stroke-width="1"/>`,
    seimei:    `<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width=".85" stroke-dasharray="2,2" opacity=".6"/><path d="M3 9.5Q8 12 12 15.5Q16 12 21 9.5M7 8L12 12L17 8M12 15.5L9.5 19.5M12 15.5L14.5 19.5" fill="none" stroke="currentColor" stroke-width="1.2"/>`,
    rikka:     `<path d="M12 2.5L15.2 10.2L21.5 12L15.2 13.8L12 21.5L8.8 13.8L2.5 12L8.8 10.2Z" fill="none" stroke="currentColor" stroke-width="1.1"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/>`,
    boushu:    `<path d="M2.5 16.5Q7.2 13 12 16.5T21.5 16.5M2.5 19.8Q7.2 16.3 12 19.8T21.5 19.8" fill="none" stroke="currentColor" stroke-width="1" opacity=".75"/><path d="M12 3.5V15M12 6.5L8.5 9.5M12 6.5L15.5 9.5M12 10L8 13M12 10L16 13" fill="none" stroke="currentColor" stroke-width="1.2"/>`,
    shousho:   `<circle cx="12" cy="12" r="4.6" fill="none" stroke="currentColor" stroke-width="1.25"/><circle cx="12" cy="12" r="8.8" fill="none" stroke="currentColor" stroke-width=".8" stroke-dasharray="2.5,2.5"/><path d="M12 2V5M12 19V22M2 12H5M19 12H22M4.9 4.9L7.1 7.1M16.9 16.9L19.1 19.1M19.1 4.9L16.9 7.1M7.1 16.9L4.9 19.1" stroke="currentColor" stroke-width="1.1"/>`,
    risshuu:   `<path d="M12 20.5V12.5M12 12.5L3.5 7Q12 2.5 20.5 7ZM12 4.5V12.5M7.5 6.5L12 12.5L16.5 6.5" fill="none" stroke="currentColor" stroke-width="1.15"/><circle cx="12" cy="3.5" r="1.2" fill="currentColor"/>`,
    hakuro:    `<circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width=".9" opacity=".6"/><path d="M12 5C9.2 9.5 7.5 11.8 7.5 14.3A4.5 4.5 0 0 0 16.5 14.3C16.5 11.8 14.8 9.5 12 5Z" fill="none" stroke="currentColor" stroke-width="1.2"/><circle cx="12" cy="14.2" r="1.5" fill="currentColor"/>`,
    kanro:     `<path d="M12 3L14.2 8.2L19.5 7.5L15.8 11.5L19.2 15.2L14 14.5L12 17.5L10 14.5L4.8 15.2L8.2 11.5L4.5 7.5L9.8 8.2ZM12 17.5V21.5" fill="none" stroke="currentColor" stroke-width="1.15"/>`,
    rittou:    `<polygon points="12,2.5 20.2,7.2 20.2,16.8 12,21.5 3.8,16.8 3.8,7.2" fill="none" stroke="currentColor" stroke-width="1.05"/><path d="M12 2.5V21.5M3.8 7.2L20.2 16.8M20.2 7.2L3.8 16.8" stroke="currentColor" stroke-width=".9"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>`,
    taisetsu:  `<path d="M12 2V22M3.3 7L20.7 17M20.7 7L3.3 17M9.6 4.4L12 6.8L14.4 4.4M9.6 19.6L12 17.2L14.4 19.6M5.2 10.6L7.6 9.5L6.5 7.1M18.8 13.4L16.4 14.5L17.5 16.9M18.8 10.6L16.4 9.5L17.5 7.1M5.2 13.4L7.6 14.5L6.5 16.9" fill="none" stroke="currentColor" stroke-width="1.1"/>`,
    shoukan:   `<polygon points="12,2 14.6,9.4 22,12 14.6,14.6 12,22 9.4,14.6 2,12 9.4,9.4" fill="none" stroke="currentColor" stroke-width="1.15"/><polygon points="12,6.2 17.8,12 12,17.8 6.2,12" fill="none" stroke="currentColor" stroke-width=".95"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>`
  };
  return `<span class="solar-emblem"><svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${paths[termId] || paths.taisetsu}</svg></span>`;
}
function drawSolarEmblemCanvas(ctx, termId, cx, cy, r, goldCol, accentCol, sealCol) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = goldCol; ctx.lineWidth = 1.4;
  // Outer ceremonial ring
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = accentCol; ctx.lineWidth = 1.15;
  if (termId === "risshun") {
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
      ctx.save(); ctx.rotate(a);
      ctx.beginPath(); ctx.ellipse(0, -r * 0.44, r * 0.2, r * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  } else if (termId === "boushu") {
    for (const dy of [r * 0.35, r * 0.56]) {
      ctx.beginPath(); ctx.moveTo(-r * 0.65, dy); ctx.quadraticCurveTo(-r * 0.32, dy - 6, 0, dy); ctx.quadraticCurveTo(r * 0.32, dy + 6, r * 0.65, dy); ctx.stroke();
    }
    ctx.strokeStyle = goldCol;
    ctx.beginPath(); ctx.moveTo(0, -r * 0.68); ctx.lineTo(0, r * 0.25);
    for (const yy of [-r * 0.42, -r * 0.14]) { ctx.moveTo(-r * 0.32, yy + 7); ctx.lineTo(0, yy); ctx.lineTo(r * 0.32, yy + 7); }
    ctx.stroke();
  } else if (termId === "taisetsu" || termId === "rittou") {
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      ctx.save(); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r * 0.78);
      ctx.moveTo(-r * 0.18, -r * 0.52); ctx.lineTo(0, -r * 0.36); ctx.lineTo(r * 0.18, -r * 0.52);
      ctx.stroke(); ctx.restore();
    }
  } else if (termId === "risshuu" || termId === "kanro") {
    ctx.beginPath();
    for (let k = 0; k < 7; k++) {
      const a = -Math.PI + (k * Math.PI) / 6;
      ctx.moveTo(0, r * 0.4); ctx.lineTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
    }
    ctx.stroke();
    ctx.beginPath(); ctx.arc(0, r * 0.4, r * 0.72, Math.PI, 0); ctx.stroke();
  } else if (termId === "shousho" || termId === "hakuro") {
    ctx.beginPath(); ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2); ctx.stroke();
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.52, Math.sin(a) * r * 0.52); ctx.lineTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82); ctx.stroke();
    }
  } else {
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 4;
      const rad = k % 2 === 0 ? r * 0.78 : r * 0.32;
      k === 0 ? ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad) : ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath(); ctx.stroke();
  }
  ctx.fillStyle = sealCol;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function sanitizeHttpUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  try {
    const u = new URL(s);
    return (u.protocol === "http:" || u.protocol === "https:") ? u.href : "";
  } catch {
    return "";
  }
}
function renderExternalLinksHtml(w) {
  const rawTitle = String(w.title || "").trim(), qTitle = encodeURIComponent(rawTitle), qFull = encodeURIComponent(`${rawTitle} ${w.author || ""}`.trim());
  const hasJa = /[぀-ヿ㐀-鿿]/.test(rawTitle);
  const yNum = Number(String(w.year || "").match(/-?\d+/)?.[0] || NaN);
  const isVideo = w.media === "学問系YouTube" || Boolean(w.youtubeId);
  const isPaper = w.media === "論文・一次資料";
  const safeUrl = sanitizeHttpUrl(w.url);
  const safeOaUrl = sanitizeHttpUrl(w.oaUrl);
  const primary = [], spec = [];

  // 1. Primary / Core links tailored to media
  if (isVideo) {
    const ytHref = w.youtubeId ? `https://www.youtube.com/watch?v=${encodeURIComponent(w.youtubeId)}` : (safeUrl || `https://www.youtube.com/results?search_query=${qFull}`);
    primary.push(`<a class="ext-link primary" href="${esc(ytHref)}" target="_blank" rel="noopener noreferrer">YouTube ↗</a>`);
  }
  if (safeOaUrl) primary.push(`<a class="ext-link primary" href="${esc(safeOaUrl)}" target="_blank" rel="noopener noreferrer">公開PDF / OA ↗</a>`);
  else if (w.openalexId) primary.push(`<a class="ext-link primary" href="https://openalex.org/${encodeURIComponent(w.openalexId)}" target="_blank" rel="noopener noreferrer">OpenAlex ↗</a>`);
  else if (!isVideo) primary.push(`<a class="ext-link" href="https://openalex.org/works?page=1&filter=default.search:${qTitle}" target="_blank" rel="noopener noreferrer">OpenAlex ↗</a>`);
  if (w.doi) primary.push(`<a class="ext-link" href="https://doi.org/${encodeURIComponent(w.doi)}" target="_blank" rel="noopener noreferrer">DOI ↗</a>`);
  if (safeUrl && !/youtube\.com|doi\.org|openalex\.org/i.test(safeUrl) && safeUrl !== safeOaUrl) {
    primary.push(`<a class="ext-link primary" href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">公式頁 ↗</a>`);
  }
  primary.push(`<a class="ext-link" href="https://scholar.google.com/scholar?q=${qFull}" target="_blank" rel="noopener">Scholar ↗</a>`);
  if (!isPaper) primary.push(`<a class="ext-link" href="https://www.amazon.co.jp/s?k=${qFull}" target="_blank" rel="noopener">Amazon ↗</a>`);
  if (hasJa || !isPaper) primary.push(`<a class="ext-link" href="https://ndlsearch.ndl.go.jp/search?keyword=${qFull}" target="_blank" rel="noopener">NDL ↗</a>`);

  // 2. Specialized domain & language links (curated up to 2–3)
  if (hasJa && (isPaper || w.media === "専門書・教科書" || w.media === "大学講義・PDF" || Number(w.altitude) >= 600)) {
    spec.push(`<a class="ext-link" href="https://www.jstage.jst.go.jp/result/global/-char/ja?globalSearchKey=${qTitle}" target="_blank" rel="noopener">J-STAGE ↗</a>`);
    spec.push(`<a class="ext-link" href="https://cir.nii.ac.jp/all?q=${qTitle}" target="_blank" rel="noopener">CiNii ↗</a>`);
  }
  if (w.domain === "hist" || w.domain === "art") {
    spec.push(`<a class="ext-link" href="https://jpsearch.go.jp/csearch/jps-cross?csid=jps-cross&keyword=${qTitle}" target="_blank" rel="noopener">ジャパンサーチ ↗</a>`);
    if (spec.length < 2) spec.push(`<a class="ext-link" href="https://bunka.nii.ac.jp/heritages/search?q=${qTitle}" target="_blank" rel="noopener">文化遺産 ↗</a>`);
  }
  if (w.domain === "phil" && (!hasJa || (!isNaN(yNum) && yNum <= 1950) || /(プラトン|アリストテレス|カント|ストア|ソクラテス|アウレリウス|デカルト|スピノザ|ヒューム|ニーチェ|ハイデガー|ウィトゲンシュタイン|哲学|倫理)/.test(`${rawTitle} ${w.author || ""}`))) {
    spec.push(`<a class="ext-link" href="https://plato.stanford.edu/search/searcher.py?query=${qTitle}" target="_blank" rel="noopener">SEP哲学事典 ↗</a>`);
  }
  if (hasJa && !isNaN(yNum) && yNum <= 1960 && !isVideo) {
    spec.push(`<a class="ext-link" href="https://www.google.com/search?q=site:aozora.gr.jp+${qTitle}" target="_blank" rel="noopener">青空文庫検索 ↗</a>`);
  }
  if (["life","math","hist"].includes(w.domain) && /(気象|天気|気候|海洋|地震|火山|地質|地球|宇宙|惑星|天文|環境|災害|地理|地形|大気|weather|climate|ocean|earth|space|astronomy|geology|atmosphere)/i.test(`${rawTitle} ${w.hook3 || ""} ${w.imprint || ""}`)) {
    if (/(気象|天気|気候|海洋|地震|火山|台風|災害|大気|weather|climate)/i.test(`${rawTitle} ${w.hook3 || ""}`)) {
      spec.push(`<a class="ext-link" href="https://www.jma.go.jp/jma/kishou/know/index.html" target="_blank" rel="noopener">気象庁解説 ↗</a>`);
    }
    const nasaOrNoaa = /(宇宙|惑星|天文|衛星|space|astronomy|cosmology)/i.test(`${rawTitle} ${w.hook3 || ""}`)
      ? `<a class="ext-link" href="https://www.nasa.gov/" target="_blank" rel="noopener">NASA ↗</a>`
      : `<a class="ext-link" href="https://www.noaa.gov/education" target="_blank" rel="noopener">NASA / NOAA ↗</a>`;
    spec.push(nasaOrNoaa);
  }

  // Keep total compact (4–7 links) so cards never overflow
  const maxSpec = Math.max(1, Math.min(3, 7 - primary.length));
  const combined = [...primary.slice(0, 5), ...spec.slice(0, maxSpec)].slice(0, 7);
  return `<div class="ext-links-row">${combined.join("")}</div>`;
}

