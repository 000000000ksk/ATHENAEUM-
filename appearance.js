/**
 * @file js/ui/appearance.js
 * @role 27意匠・5骨格アーキタイプ・日時計/十二節気モード・装丁プレビュー・レイアウト切替・部屋切替・初登攀ガイド
 * @depends state-utils.js, ornaments.js, engines/art-engine.js (ATH_ART), porticus-bird3d.js（実行時参照）
 * @provides VALID_STYLES, STYLE_ARCH_MAP, THEME_META, SOLAR_TERMS, THEME_LABELS, applyStyle, applyTheme, applyViewMode, applyAppearanceBySchedule, renderAppearanceModePanel, renderAppearancePreview, switchRoom, openInScriptorium, openModal, closeModal, GUIDE_STEPS, renderGuideStep, openFirstAscentGuide
 * @do-not-break localStorageキー(athenaeum_style_v6, athenaeum_theme_v6, athenaeum_view_v6, athenaeum_horo_v7, athenaeum_solar_*_v7, athenaeum_hide_guide_v1), data-style/data-theme/data-arch属性
 */
"use strict";

/* === 8. APPEARANCE, FIRST ASCENT GUIDE & NAVIGATION === */
const VALID_STYLES = ["lone-trail","siracusa-carnival","kjerag","sf-edition","boreal-sami","leithanien","laterano","sagrada-gaudi","vangogh-impasto","seurat-pointillism","dune-aeolian","solaris-caustics","specimen-atlas","voyager-golden","impermanence-topo","oculus-optics","aegir-iberia","swiss-grid","astrolabe","hellenic","botanical","incunabula","persian","byzantine","washi","sinosphere","tibetan"];
const LEGACY_STYLE_MAP = {
  "ming-garden":"washi", "venetian":"incunabula", "celtic":"botanical", "mesopotamia":"hellenic",
  "british":"botanical", "german":"swiss-grid", "egypt":"persian", "mongol":"sinosphere",
  "islam":"persian", "india":"tibetan", "israel":"byzantine", "mesoamerica":"byzantine"
};
const STYLE_ARCH_MAP = {
  "lone-trail":"swiss-industrial", "siracusa-carnival":"swiss-industrial", "aegir-iberia":"swiss-industrial", "swiss-grid":"swiss-industrial", "specimen-atlas":"swiss-industrial", "oculus-optics":"swiss-industrial",
  "sf-edition":"drafting-sf", "astrolabe":"drafting-sf", "solaris-caustics":"drafting-sf", "voyager-golden":"drafting-sf",
  "kjerag":"sacred-geo", "boreal-sami":"sacred-geo", "leithanien":"sacred-geo", "laterano":"sacred-geo", "sagrada-gaudi":"sacred-geo", "persian":"sacred-geo", "byzantine":"sacred-geo", "dune-aeolian":"sacred-geo",
  "hellenic":"classical", "botanical":"classical", "incunabula":"classical", "vangogh-impasto":"classical", "seurat-pointillism":"classical", "impermanence-topo":"classical",
  "washi":"washo", "sinosphere":"washo", "tibetan":"washo"
};
const STYLE_DEFAULT_THEME = {
  "lone-trail":"orbital-telemetry", "siracusa-carnival":"siracusa-masquerade", "kjerag":"karlan-sanctuary", "sf-edition":"exhalation",
  "boreal-sami":"tundra-aurora", "leithanien":"leithanien-gilt", "laterano":"laterano-halo", "sagrada-gaudi":"sagrada-prism",
  "aegir-iberia":"aegir-abyss", "astrolabe":"cyanotype", "swiss-grid":"silver-gelatin",
  "vangogh-impasto":"starry-cobalt", "seurat-pointillism":"grande-jatte", "dune-aeolian":"arrakis-ochre", "solaris-caustics":"solaris-twilight",
  "persian":"nox-persica", "byzantine":"tyrian-purple", "sinosphere":"celadon", "tibetan":"konshi-kindei", "hellenic":"marmor",
  "specimen-atlas":"specimen-mono", "voyager-golden":"voyager-1977", "impermanence-topo":"impermanence-ochre", "oculus-optics":"cobalt-chrome"
};
const ARCH_LABELS = {
  "classical":"CLASSICAL · 古典碑文", "washo":"WASHO · 和本天地罫",
  "swiss-industrial":"SWISS-INDUSTRIAL · 軌道計器", "drafting-sf":"DRAFTING-SF · 無枠製図",
  "sacred-geo":"SACRED-GEO · 聖域幾何学"
};
function resolveStyleId(raw) {
  const s = String(raw || "").trim();
  if (VALID_STYLES.includes(s)) return s;
  if (LEGACY_STYLE_MAP[s]) return LEGACY_STYLE_MAP[s];
  return "persian";
}
function circledNum(n) {
  const arr = ["❶","❷","❸","❹","❺","❻","❼","❽","❾","❿","⓫","⓬","⓭","⓮","⓯","⓰","⓱","⓲","⓳","⓴"];
  return arr[Math.max(0, Math.min(arr.length - 1, Math.floor(n) - 1))] || `(${n})`;
}
const THEME_META = {
  "nox-persica":"#0e1726", "ishtar-lapis":"#0c1830", marmor:"#f2eee4", pergamena:"#eee3cc", "kells-vellum":"#ebe3ce",
  "british-green":"#11201a", prussian:"#101a2a", celadon:"#e4ede6", "cinnabar-ink":"#151211", "indigo-washi":"#f1eee6",
  "tyrian-purple":"#1a0f24", "konshi-kindei":"#090e1a", "pompeii-ochre":"#efe2ce", "silver-gelatin":"#121316",
  "cyanotype":"#0f2b46", "kintsugi-raku":"#141312", "candlelight":"#17120e",
  "orbital-telemetry":"#edf0df", "karlan-sanctuary":"#1c3f95", "tundra-aurora":"#081014",
  "leithanien-gilt":"#0d0b0e", "laterano-halo":"#eef2f8", "sagrada-prism":"#f5efe3", "aegir-abyss":"#06101a",
  "three-body":"#07090e", "exhalation":"#f6f7f8", "siracusa-masquerade":"#0f0b14",
  "starry-cobalt":"#0c172b", "grande-jatte":"#ede8da", "arrakis-ochre":"#efe2c8", "solaris-twilight":"#0a0b10",
  "specimen-mono":"#ffffff", "voyager-1977":"#0e100b", "impermanence-ochre":"#f5f3ea", "cobalt-chrome":"#e8ebf0"
};
const SOLAR_TERMS = [
  { id:"risshun",   name:"立春", dateLabel:"2/4頃",  kou:"東風解凍", tone:"雪白×鮮紅×浅葱",     dayMeta:"#f4f8fa", nightMeta:"#081620", dayStyle:"washi",      nightStyle:"washi" },
  { id:"keichitsu", name:"啓蟄", dateLabel:"3/5頃",  kou:"蟄虫啓戸", tone:"翡翠若草×墨×朱砂",   dayMeta:"#f5f7ee", nightMeta:"#09140e", dayStyle:"botanical",  nightStyle:"botanical" },
  { id:"seimei",    name:"清明", dateLabel:"4/5頃",  kou:"玄鳥至",   tone:"紅梅緋×雪白×瑠璃",   dayMeta:"#faf4f6", nightMeta:"#150a12", dayStyle:"laterano",   nightStyle:"persian" },
  { id:"rikka",     name:"立夏", dateLabel:"5/5頃",  kou:"螻蝈鳴",   tone:"鮮翠×白磁×朱印",     dayMeta:"#f2faf6", nightMeta:"#061711", dayStyle:"botanical",  nightStyle:"boreal-sami" },
  { id:"boushu",    name:"芒種", dateLabel:"6/6頃",  kou:"蟷螂生",   tone:"群青藍×黄金×翡翠水流", dayMeta:"#ecf3f8", nightMeta:"#071329", dayStyle:"sinosphere", nightStyle:"leithanien" },
  { id:"shousho",   name:"小暑", dateLabel:"7/7頃",  kou:"温風至",   tone:"瑠璃青×白銀×太陽朱", dayMeta:"#f0f6fd", nightMeta:"#061129", dayStyle:"kjerag",     nightStyle:"aegir-iberia" },
  { id:"risshuu",   name:"立秋", dateLabel:"8/7頃",  kou:"涼風至",   tone:"黒漆×稲穂金×鮮朱",   dayMeta:"#f6f2e8", nightMeta:"#0c0a09", dayStyle:"sinosphere", nightStyle:"leithanien" },
  { id:"hakuro",    name:"白露", dateLabel:"9/7頃",  kou:"草露白",   tone:"月白×濃群青×紅露",   dayMeta:"#f1f6fb", nightMeta:"#081220", dayStyle:"astrolabe",  nightStyle:"boreal-sami" },
  { id:"kanro",     name:"寒露", dateLabel:"10/8頃", kou:"鴻雁来",   tone:"紅楓朱×黒漆×琥珀金", dayMeta:"#faf2e6", nightMeta:"#140b08", dayStyle:"incunabula", nightStyle:"leithanien" },
  { id:"rittou",    name:"立冬", dateLabel:"11/7頃", kou:"水始氷",   tone:"鉄紺×氷蒼×紅椿",     dayMeta:"#eff3f9", nightMeta:"#070f1f", dayStyle:"swiss-grid", nightStyle:"aegir-iberia" },
  { id:"taisetsu",  name:"大雪", dateLabel:"12/7頃", kou:"閉塞成冬", tone:"氷藍×純白×銀箔",     dayMeta:"#f3f7fd", nightMeta:"#060f24", dayStyle:"kjerag",     nightStyle:"boreal-sami" },
  { id:"shoukan",   name:"小寒", dateLabel:"1/5頃",  kou:"芹乃栄",   tone:"漆黒×純金×鮮朱",     dayMeta:"#f9f5eb", nightMeta:"#090808", dayStyle:"tibetan",    nightStyle:"sinosphere" }
];
const THEME_LABELS = {
  "nox-persica":"夜瑠璃", "ishtar-lapis":"イシュタル青釉", marmor:"風化大理石", pergamena:"羊皮紙",
  "kells-vellum":"ケルト苔と古羊皮", "british-green":"大英書斎緑", prussian:"プロイセン藍", celadon:"宋磁青磁",
  "cinnabar-ink":"古墨朱漆", "indigo-washi":"藍染和紙", "tyrian-purple":"ビザンツ帝王紫", "konshi-kindei":"紺紙金泥",
  "pompeii-ochre":"ポンペイ壁画・黄土", "silver-gelatin":"銀塩モノクローム", "cyanotype":"青写真",
  "kintsugi-raku":"黒楽と金継ぎ", "candlelight":"蝋燭の夜灯",
  "orbital-telemetry":"孤星・軌道測量", "karlan-sanctuary":"聖山イェラグ・カランド",
  "tundra-aurora":"極北・氷原と啓示", "leithanien-gilt":"高塔・黒曜と金律",
  "laterano-halo":"白亜・聖堂光輪", "sagrada-prism":"聖家族・ガウディ光彩", "aegir-abyss":"深海・海図ソナー",
  "three-body":"深宇宙と三体", "exhalation":"白紙と息吹", "siracusa-masquerade":"白昼夢と仮面劇",
  "starry-cobalt":"星月夜コバルト", "grande-jatte":"グランド・ジャット点描", "arrakis-ochre":"アラキス昼砂漠", "solaris-twilight":"ソラリス二重太陽",
  "specimen-mono":"標本図譜モノクロ", "voyager-1977":"ボイジャー黄金盤", "impermanence-ochre":"無常黄葉・生成", "cobalt-chrome":"コバルト・クローム"
};
function isDaytimeNow(d = new Date()) {
  const h = d.getHours();
  return h >= 6 && h < 18;
}
function getNaturalSolarTerm(d = new Date()) {
  const md = (d.getMonth() + 1) * 100 + d.getDate();
  if (md >= 1207 || md < 105) return SOLAR_TERMS.find(t => t.id === "taisetsu");
  if (md >= 1107) return SOLAR_TERMS.find(t => t.id === "rittou");
  if (md >= 1008) return SOLAR_TERMS.find(t => t.id === "kanro");
  if (md >= 907)  return SOLAR_TERMS.find(t => t.id === "hakuro");
  if (md >= 807)  return SOLAR_TERMS.find(t => t.id === "risshuu");
  if (md >= 707)  return SOLAR_TERMS.find(t => t.id === "shousho");
  if (md >= 606)  return SOLAR_TERMS.find(t => t.id === "boushu");
  if (md >= 505)  return SOLAR_TERMS.find(t => t.id === "rikka");
  if (md >= 405)  return SOLAR_TERMS.find(t => t.id === "seimei");
  if (md >= 305)  return SOLAR_TERMS.find(t => t.id === "keichitsu");
  if (md >= 204)  return SOLAR_TERMS.find(t => t.id === "risshun");
  return SOLAR_TERMS.find(t => t.id === "shoukan");
}
function getActiveSolarTerm() {
  return (STATE.solarOverride && SOLAR_TERMS.find(t => t.id === STATE.solarOverride)) || getNaturalSolarTerm();
}
function updateSolarBadge() {
  const el = $("solarBadge");
  if (!el) return;
  if (STATE.appearanceMode === "solar") {
    const term = getActiveSolarTerm();
    el.innerHTML = `${solarEmblemSvg(term.id, 12)}<span>${esc(term.name)} · ${esc(term.kou)}</span>`;
    el.classList.remove("is-hidden");
  } else {
    el.classList.add("is-hidden");
  }
}
function applyAppearanceBySchedule(rerender = false) {
  const day = isDaytimeNow();
  if (STATE.appearanceMode === "manual") {
    document.body.removeAttribute("data-solar-palette");
    invalidateBirdThemeCache();
    updateSolarBadge();
    renderAppearancePreview();
    if (STATE.room === "porticus" && STATE.mapMode === "bird3d") BIRD_CONTROLLERS.forEach(c => scheduleBirdDraw(c));
    return;
  }
  if (STATE.appearanceMode === "horologium") {
    document.body.removeAttribute("data-solar-palette");
    const h = STATE.horologium || {};
    const st = resolveStyleId(day ? (h.dayStyle || "hellenic") : (h.nightStyle || "persian"));
    const th = day ? (THEME_META[h.dayTheme] ? h.dayTheme : "marmor") : (THEME_META[h.nightTheme] ? h.nightTheme : "candlelight");
    const changed = st !== STATE.style || th !== STATE.theme;
    applyStyle(st, false);
    applyTheme(th);
    if (rerender && changed) switchRoom(STATE.room, false);
  } else if (STATE.appearanceMode === "solar") {
    const term = getActiveSolarTerm();
    const palKey = `${term.id}-${day ? "day" : "night"}`;
    document.body.setAttribute("data-solar-palette", palKey);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", day ? term.dayMeta : term.nightMeta);
    let styleChanged = false;
    if (STATE.solarSyncStyle) {
      const st = resolveStyleId(day ? term.dayStyle : term.nightStyle);
      styleChanged = st !== STATE.style;
      applyStyle(st, false);
    }
    invalidateBirdThemeCache();
    renderAppearancePreview();
    if (STATE.room === "porticus" && STATE.mapMode === "bird3d") BIRD_CONTROLLERS.forEach(c => scheduleBirdDraw(c));
    if (STATE.mapExpanded && STATE.expMode === "bird3d") BIRD_CONTROLLERS.forEach(c => scheduleBirdDraw(c));
    if (rerender && styleChanged) switchRoom(STATE.room, false);
  }
  updateSolarBadge();
}
function renderAppearanceModePanel() {
  const panel = $("appModePanel");
  if (!panel) return;
  document.querySelectorAll("#appModeBtns [data-appmode]").forEach(b => b.classList.toggle("active", b.dataset.appmode === STATE.appearanceMode));
  const day = isDaytimeNow();
  if (STATE.appearanceMode === "manual") {
    panel.innerHTML = `<div style="font-size:11.5px;color:var(--ink-faint)">現在「手動固定」モードです。下から任意の意匠×色彩を自由に固定できます。</div>`;
    return;
  }
  if (STATE.appearanceMode === "horologium") {
    const h = STATE.horologium;
    panel.innerHTML = `<div class="mode-panel">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px">
        <strong style="color:var(--gold)">HOROLOGIUM — 現在の判定：${day ? "☀ 昼（06:00–17:59）" : "☾ 夜（18:00–05:59）"}</strong>
        <button class="btn btn-sm btn-ghost" id="btnHoroApplyNow" type="button">今すぐ時刻を反映</button>
      </div>
      <div style="font-size:12px;color:var(--ink-soft);line-height:1.6">
        <div>☀ 昼の装丁：<strong>${esc(STYLE_LABELS[h.dayStyle] || h.dayStyle)}</strong> × <strong>${esc(THEME_LABELS[h.dayTheme] || h.dayTheme)}</strong></div>
        <div>☾ 夜の装丁：<strong>${esc(STYLE_LABELS[h.nightStyle] || h.nightStyle)}</strong> × <strong>${esc(THEME_LABELS[h.nightTheme] || h.nightTheme)}</strong></div>
      </div>
      <div style="display:flex;gap:7px;flex-wrap:wrap">
        <button class="btn btn-sm btn-accent" id="btnSaveHoroDay" type="button">☀ 現在の選択を「昼」に記憶</button>
        <button class="btn btn-sm btn-accent" id="btnSaveHoroNight" type="button">☾ 現在の選択を「夜」に記憶</button>
      </div>
    </div>`;
    $("btnSaveHoroDay").onclick = () => {
      STATE.horologium.dayStyle = STATE.style; STATE.horologium.dayTheme = STATE.theme;
      localStorage.setItem("athenaeum_horo_v7", JSON.stringify(STATE.horologium));
      toast(`昼の装丁を「${STYLE_LABELS[STATE.style]} × ${THEME_LABELS[STATE.theme]}」に記憶しました`);
      renderAppearanceModePanel();
    };
    $("btnSaveHoroNight").onclick = () => {
      STATE.horologium.nightStyle = STATE.style; STATE.horologium.nightTheme = STATE.theme;
      localStorage.setItem("athenaeum_horo_v7", JSON.stringify(STATE.horologium));
      toast(`夜の装丁を「${STYLE_LABELS[STATE.style]} × ${THEME_LABELS[STATE.theme]}」に記憶しました`);
      renderAppearanceModePanel();
    };
    $("btnHoroApplyNow").onclick = () => { applyAppearanceBySchedule(true); renderAppearanceModePanel(); toast("現在時刻の装丁を反映しました"); };
    return;
  }
  const nat = getNaturalSolarTerm(), act = getActiveSolarTerm();
  panel.innerHTML = `<div class="mode-panel">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px">
      <strong style="color:var(--gold);display:inline-flex;align-items:center;gap:5px">${solarEmblemSvg(act.id, 14)}<span>${esc(act.name)}（${esc(act.kou)}）— ${esc(act.tone)} · ${day ? "☀昼" : "☾夜"}</span></strong>
      ${STATE.solarOverride ? `<button class="btn btn-sm btn-ghost" id="btnSolarReset" type="button">本日の暦（${esc(nat.name)}）に戻す</button>` : ""}
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:11.5px;color:var(--ink-soft)">
      <span>12節気固有の色彩と紋章が宿ります。</span>
      <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;color:var(--ink)">
        <input type="checkbox" id="chkSolarSyncStyle" ${STATE.solarSyncStyle?"checked":""} style="width:14px;height:14px;accent-color:var(--accent)"> 意匠も季節に任せる（OFFで現在の意匠を維持）
      </label>
    </div>
    <div class="solar-grid">${SOLAR_TERMS.map(t => `<button class="solar-btn ${t.id===act.id?"active":""}" data-solar-id="${t.id}" type="button">
      <div style="display:flex;align-items:center;gap:5px">${solarEmblemSvg(t.id, 13)}<strong>${esc(t.name)}</strong> <span class="numeral" style="font-size:9px;color:var(--ink-faint)">${esc(t.dateLabel)}</span></div>
      <div style="font-size:10px;color:var(--ink-soft);margin-top:2px">${esc(t.kou)} · ${esc(t.tone)}</div>
    </button>`).join("")}</div>
  </div>`;
  if ($("chkSolarSyncStyle")) $("chkSolarSyncStyle").onchange = e => {
    STATE.solarSyncStyle = e.target.checked;
    localStorage.setItem("athenaeum_solar_syncstyle_v7", STATE.solarSyncStyle ? "1" : "0");
    applyAppearanceBySchedule(true);
    toast(STATE.solarSyncStyle ? "意匠も季節の推奨に連動します" : "現在の意匠を維持したまま季節色のみ適用します");
  };
  if ($("btnSolarReset")) $("btnSolarReset").onclick = () => {
    STATE.solarOverride = "";
    localStorage.setItem("athenaeum_solar_override_v7", "");
    applyAppearanceBySchedule(true);
    renderAppearanceModePanel();
    toast(`本日の暦「${nat.name} · ${nat.kou}」に戻しました`);
  };
  panel.querySelectorAll("[data-solar-id]").forEach(b => {
    b.onclick = () => {
      const id = b.dataset.solarId;
      STATE.solarOverride = id === nat.id ? "" : id;
      localStorage.setItem("athenaeum_solar_override_v7", STATE.solarOverride);
      applyAppearanceBySchedule(true);
      renderAppearanceModePanel();
      const t = getActiveSolarTerm();
      toast(`節気「${t.name} · ${t.kou}（${t.tone}）」を試着しました`);
    };
  });
}
const STYLE_HEADER_MOTTO = {
  laterano: "IN PRINCIPIO ERAT VERBUM · LEX",
  "sagrada-gaudi": "NATURA EST LIBER ARCHITECTURAE · GAUDÍ",
  leithanien: "PER ASPERA AD ASTRA · OP.LXXVII",
  hellenic: "ΓΝΩΘΙ ΣΕΑΥΤΟΝ · ΔΕΛΦΟΙ",
  "sf-edition": "PHASE-TRANSITION // ζ(1/2+it)",
  "lone-trail": "ORBITAL TELEMETRY // ∞±",
  washi: "平安書院蔵書 · 手漉楮紙和綴",
  sinosphere: "宋版阿典閣刊本 · 校定秘蔵",
  botanical: "SYSTEMA NATURAE · SPECIMEN",
  incunabula: "EX LIBRIS ATHENAEI · MMXXVI",
  persian: "BAYT AL-HIKMA · ギリー幾何",
  byzantine: "ΣΟΦΙΑ ΘΕΟΥ · SCRIPTORIUM",
  kjerag: "SANCTUM KJERAG · KARLAN 1101",
  "aegir-iberia": "BATHYMETRY // ABYSSAL SONAR",
  "boreal-sami": "SUB AURORA BOREALI",
  "siracusa-carnival": "CASE 00278 // CARNEVALE",
  astrolabe: "PLANISPHAERIUM · AZIMUTH",
  "vangogh-impasto": "SAINT-RÉMY · VORTEX IMPASTO · 1889",
  "seurat-pointillism": "CHROMOLUMINARISME · LA GRANDE JATTE",
  "dune-aeolian": "ARRAKIS · AEOLIAN RIPPLE FIELD",
  "solaris-caustics": "SOLARIS // DUAL-SUN CAUSTICS",
  "specimen-atlas": "SPATIAL STUDIES · PL. 06 / A · N° 282",
  "voyager-golden": "VOYAGER 1 · 1977–2026 · 1 LIGHT DAY",
  "impermanence-topo": "IMPERMANENCE · COLLECTION NO. 02",
  "oculus-optics": "OCULUS PRECISION // AXIAL ANCHOR"
};
function resolveStyleBrand(st) {
  if (["sagrada-gaudi","vangogh-impasto","seurat-pointillism","dune-aeolian","solaris-caustics","specimen-atlas","voyager-golden","impermanence-topo","oculus-optics"].includes(st)) return getStyleBrand(st);
  return getStyleBrand(st);
}
function updateBrandHeader() {
  const b = resolveStyleBrand(STATE.style);
  const nameEl = $("brandName"), subEl = $("brandSub"), tagEl = $("brandLatinTag"), mottoEl = $("brandMottoPill");
  if (nameEl) {
    nameEl.textContent = b.name;
    nameEl.setAttribute("dir", b.dir || "ltr");
  }
  if (tagEl) tagEl.textContent = b.showLatinTag ? "ATHENAEUM" : "";
  if (mottoEl) {
    const m = STYLE_HEADER_MOTTO[STATE.style] || "";
    mottoEl.textContent = m;
    mottoEl.classList.toggle("is-hidden", !m);
  }
  if (subEl) subEl.textContent = "ATHENAEUM — パルナッソス等高線測量書庫";
}
let _previewRaf = 0;
let _styleRerenderRaf = 0;
function _renderAppearancePreviewNow() {
  const slot = $("appearancePreviewSlot");
  if (!slot) return;
  const modal = $("appearanceModal");
  if (modal && !modal.classList.contains("open")) return;
  const b = resolveStyleBrand(STATE.style), g = dividerGlyph();
  const sfMark = STATE.arch === "drafting-sf" ? "A" : "";
  const extraHintMap = {
    kjerag: " · HALO & BELL", "lone-trail": " · ORBITAL ∞±", "siracusa-carnival": " · CASE 00278",
    "sagrada-gaudi": " · SAGRADA", "vangogh-impasto": " · IMPASTO", "seurat-pointillism": " · POINTILLISM",
    "dune-aeolian": " · AEOLIAN", "solaris-caustics": " · CAUSTICS",
    "specimen-atlas": " · SPECIMEN", "voyager-golden": " · VOYAGER 1977",
    "impermanence-topo": " · IMPERMANENCE", "oculus-optics": " · OCULUS"
  };
  const extraHint = extraHintMap[STATE.style] || "";
  slot.innerHTML = `<div class="arch-frieze" style="margin-bottom:6px" aria-hidden="true"></div>
  <div class="codex-folio preview-folio" data-watermark="${sfMark}">
    ${window.ATH_ART ? window.ATH_ART.buildFolioArtLayerHtml(STATE.style, { id: "preview-" + STATE.style, title: "ATHENAEUM", altitude: 500 }) : ""}
    ${cornerRosettesHtml()}
    <span class="sf-vert-label" aria-hidden="true">PARNASSUS // COVENANT</span>
    <span class="silk-ribbon status-hall is-pinned silk-ribbon-sm" style="pointer-events:none">✦</span>
    <div class="running-head"><span>${esc(ARCH_LABELS[STATE.arch] || STATE.arch)} · ${esc(STYLE_LABELS[STATE.style] || STATE.style)}${extraHint}</span><span>${STATE.arch==="drafting-sf" ? "❶ ALT. 500 m" : "ALT. 500 m"}</span></div>
    ${STATE.arch==="drafting-sf" ? `<div class="marginalia-line" style="padding:4px 10px;margin-bottom:8px;font-size:10px"><strong>❶ PHASE-TRANSITION</strong><span>·</span><span>PARNASSUS SURVEY EDITION</span></div>` : ""}
    <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:4px">
      <div class="excerpt-title" dir="${b.dir || "ltr"}" style="margin:0">${esc(b.name)} <span style="font-size:11px;color:var(--ink-faint);font-family:var(--font-mono)">${b.showLatinTag ? "ATHENAEUM" : ""}</span></div>
      <span class="wax-seal hall" style="pointer-events:none;font-size:10px">殿堂</span>
    </div>
    <div class="excerpt-body" style="margin-bottom:4px"><p style="margin:0">時は流転する出来事の河であり、知の等高線は古今の書物を静かに結び合わせる。</p></div>
    ${STATE.arch==="drafting-sf" ? `<div class="sf-scanline is-flash" style="margin:6px 0 5px"></div>` : ""}
    <div style="font-family:var(--font-mono);font-size:10px;color:var(--gold);letter-spacing:.12em;display:inline-flex;align-items:center;gap:5px">${STATE.appearanceMode==="solar" ? `${solarEmblemSvg(getActiveSolarTerm().id, 13)} ${esc(getActiveSolarTerm().name)}（${esc(getActiveSolarTerm().kou)}） · ${esc(getActiveSolarTerm().tone)}` : `${g} ${esc(THEME_LABELS[STATE.theme] || STATE.theme.toUpperCase())} ${g}`}</div>
  </div>`;
}
function renderAppearancePreview() {
  if (_previewRaf) cancelAnimationFrame(_previewRaf);
  _previewRaf = requestAnimationFrame(() => {
    _previewRaf = 0;
    _renderAppearancePreviewNow();
  });
}
function applyStyle(style, rerender = false, syncPalette = false) {
  STATE.style = resolveStyleId(style);
  STATE.arch = STYLE_ARCH_MAP[STATE.style] || "classical";
  document.documentElement.dataset.arch = STATE.arch;
  document.body.setAttribute("data-arch", STATE.arch);
  document.body.setAttribute("data-style", STATE.style);
  localStorage.setItem("athenaeum_style_v6", STATE.style);
  if (syncPalette && STATE.appearanceMode === "manual") {
    const rec = STYLE_DEFAULT_THEME[STATE.style];
    if (rec && !(STATE.style === "sf-edition" && (STATE.theme === "exhalation" || STATE.theme === "three-body"))) {
      applyTheme(rec, true);
    }
  }
  if (window.ATH_ART) window.ATH_ART.applyMaterialTexture(STATE.style, STATE.theme);
  invalidateBirdThemeCache();
  updateBrandHeader();
  document.querySelectorAll("#styleBtns [data-style]").forEach(b => b.classList.toggle("active", b.dataset.style === STATE.style));
  renderAppearancePreview();
  if (rerender) {
    if (_styleRerenderRaf) cancelAnimationFrame(_styleRerenderRaf);
    _styleRerenderRaf = requestAnimationFrame(() => {
      _styleRerenderRaf = 0;
      switchRoom(STATE.room, false);
      if (STATE.mapExpanded) renderExpandedMap();
    });
  } else {
    if (STATE.room === "porticus" && STATE.mapMode === "bird3d") BIRD_CONTROLLERS.forEach(c => scheduleBirdDraw(c));
    if (STATE.mapExpanded && STATE.expMode === "bird3d") BIRD_CONTROLLERS.forEach(c => scheduleBirdDraw(c));
  }
}
function applyTheme(theme, silent = false) {
  STATE.theme = THEME_META[theme] ? theme : "nox-persica";
  document.body.setAttribute("data-theme", STATE.theme);
  localStorage.setItem("athenaeum_theme_v6", STATE.theme);
  const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute("content", THEME_META[STATE.theme]);
  document.querySelectorAll("#themeBtns [data-theme]").forEach(b => b.classList.toggle("active", b.dataset.theme === STATE.theme));
  if (silent) return;
  if (window.ATH_ART) window.ATH_ART.applyMaterialTexture(STATE.style, STATE.theme);
  invalidateBirdThemeCache();
  renderAppearancePreview();
  if (STATE.room === "porticus" && STATE.mapMode === "bird3d") BIRD_CONTROLLERS.forEach(c => scheduleBirdDraw(c));
  if (STATE.mapExpanded && STATE.expMode === "bird3d") BIRD_CONTROLLERS.forEach(c => scheduleBirdDraw(c));
}
function applyViewMode(mode, persist = true) {
  STATE.viewMode = mode === "sp" ? "sp" : "pc";
  document.body.classList.toggle("view-pc", STATE.viewMode === "pc");
  document.body.classList.toggle("view-sp", STATE.viewMode === "sp");
  $("btnViewPc").classList.toggle("active", STATE.viewMode === "pc");
  $("btnViewSp").classList.toggle("active", STATE.viewMode === "sp");
  if (persist) localStorage.setItem("athenaeum_view_v6", STATE.viewMode);
  const savedMm = localStorage.getItem(STATE.viewMode === "sp" ? "athenaeum_mapmode_sp_v6" : "athenaeum_mapmode_v6");
  if (savedMm && ["both","plan","side","bird3d","folded"].includes(savedMm)) STATE.mapMode = savedMm;
  if (STATE.viewMode === "sp" && STATE.mapMode === "both") STATE.mapMode = "plan";
  if (persist && STATE.room === "porticus") renderPorticus();
}
function switchRoom(room, scrollTop = true) {
  STATE.room = room;
  ["porticus","quaestiones","scriptorium","itinerarium","tabularium"].forEach(r => $(`room-${r}`).classList.toggle("is-hidden", r !== room));
  document.querySelectorAll("[data-room]").forEach(b => b.classList.toggle("active", b.dataset.room === room));
  ({ porticus:renderPorticus, quaestiones:renderQuaestiones, scriptorium:renderScriptorium, itinerarium:renderItinerarium, tabularium:renderTabularium }[room] || renderPorticus)();
  if (STATE.arch === "drafting-sf") {
    document.querySelectorAll(`#room-${room} .sf-scanline`).forEach(el => { el.classList.remove("is-flash"); void el.offsetWidth; el.classList.add("is-flash"); });
  }
  if (scrollTop) window.scrollTo({ top:0, behavior:"instant" });
}
const openInScriptorium = (workId, tab = "signum") => { STATE.activeWorkId = workId; STATE.studyTab = tab; switchRoom("scriptorium"); };
const openModal = id => { $(id).classList.add("open"); if (id === "appearanceModal") renderAppearancePreview(); };
const closeModal = id => { $(id).classList.remove("open"); };

/* Feature 2: First Ascent Guide */
const GUIDE_STEPS = [
  { kicker:"STEP I / III — ALTIMETRUM", title:"標高（50–2,450 m）＝ 理解の深さ", body:"パルナッソス山の麓（150–450 m）には学問系YouTube・漫画・入門書が、中腹（500–950 m）には文庫・古典が、高地には大学講義と専門書が、そして主峰（1,800–2,450 m）には歴史的原論文が配されています。今の自分の標高から、階段を登るように無理なく学べます。" },
  { kicker:"STEP II / III — CONTOUR TRAVERSE", title:"等高線の水平横断で、異分野を繋ぐ", body:"測高尺（ALTIMETRUM）で標高を固定し、同じ高さの等高線を横に辿ってみてください。数理・哲学・歴史・生命・建築など、一見無関係な学問が「同じ理解深度」で響き合う瞬間に立ち会えます。地図上のピンは踏破状態（○未踏／◎登攀中／●踏破済）も示します。" },
  { kicker:"STEP III / III — QUAESTIO ET APORIA", title:"問いの循環で、知の山脈を広げる", body:"「II. 問いの柱廊」に自分の問い（QUAESTIO）を建てると、麓の講義から公開論文まで自律探索して棚を編みます。読書中に残った未解決の疑問は「写本室」の APORIA に刻み、次の問いへ昇格させることで、知の探究が途切れず循環します。" }
];
function renderGuideStep() {
  const s = GUIDE_STEPS[STATE.guideStep];
  $("guideDots").innerHTML = GUIDE_STEPS.map((_, i) => `<span class="guide-dot ${i===STATE.guideStep?"active":""}"></span>`).join("");
  $("guideStepBody").innerHTML = `<div class="section-kicker">${s.kicker}</div><h3 style="font-family:var(--font-title);font-size:19px;margin:2px 0 8px">${s.title}</h3><p style="margin:0;line-height:1.95;color:var(--ink-soft)">${s.body}</p>`;
  $("btnGuidePrev").style.visibility = STATE.guideStep === 0 ? "hidden" : "visible";
  $("btnGuideNext").textContent = STATE.guideStep === GUIDE_STEPS.length - 1 ? "書庫へ入る →" : "次へ →";
  $("chkHideGuide").checked = localStorage.getItem("athenaeum_hide_guide_v1") === "1";
}
function openFirstAscentGuide() { STATE.guideStep = 0; renderGuideStep(); openModal("firstAscentModal"); }