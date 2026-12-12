# ARCHITECTURE.md — ATHENAEUM 技術構造台帳

単一ファイル `index (14).html`（全 9439 行）を、挙動を保ったまま GitHub Pages 対応の静的モジュール構成へ分割した台帳です。

## 1. ディレクトリ構成

```text
.
├── index.html                  # HTML骨組み・静的DOM ID・CSS/JS読込順
├── sw.js                       # 分割ファイル全量対応 Service Worker（相対パス）
├── GEMINI.md                   # Gemini改修時の一貫性ルールブック
├── ARCHITECTURE.md             # 本ファイル（依存・キー・DOM ID台帳）
├── README.md                   # GitHub Pages 公開・保守手順
├── pwa-templates/              # 未配置時のみルートへコピーするPWA雛形
│   ├── manifest.webmanifest
│   └── icon.svg
├── css/                        # 7ファイル（カスケード順 01 → 07）
└── js/
    ├── engines/                # 独立IIFE（window.ATH_AI, window.ATH_ART）
    ├── core/                   # 地形・初期データ・IndexedDB・状態・紋章
    ├── services/               # 学術検索・AIルーター・4層自律探索
    ├── ui/                     # 外観・5部屋・蔵書票・共有URL
    └── app-init.js             # イベント結線・PWA登録・起動 init()
```

## 2. JS 読込順とトップレベル宣言一覧（`defer` 記述順実行）

| ファイル | 元行範囲 | 行数 | 主なトップレベル宣言 |
| :--- | :--- | ---: | :--- |
| `js/engines/ai-engine.js` | 1761–2595 | 835L | `window.ATH_AI`（独立IIFE） |
| `js/engines/art-engine.js` | 2598–3507 | 910L | `window.ATH_ART`（独立IIFE） |
| `js/core/terrain.js` | 3513–4052 | 540L | `GRID_W`, `DEM_CACHE_KEY`, `DEM_N`, `PARNASSUS_BOUNDS`, `PARNASSUS_PEAKS`, `normToMap`, `ACTIVE_DEM_GRID`, `DEM_SOURCE`, `smoothEdgeMask`, `terrainFbm`, `evalSyntheticElevation`, `getElevation` … |
| `js/core/data-starter.js` | 4053–4160 | 108L | `MEDIA_TYPES`, `STATUSES`, `normalizeStatus`, `STARTER_QUESTIONS`, `RAW_STARTER_WORKS`, `STARTER_WORKS`, `FOOTHILLS_DIRECTORY` |
| `js/core/storage.js` | 4161–4186 | 26L | `DB_NAME`, `openNamedDB`, `idbTx`, `idbGetAll`, `idbPut`, `idbDelete`, `idbPutMany` |
| `js/core/state-utils.js` | 4187–4384 | 198L | `STATE`, `$`, `esc`, `stripCharCounts`, `fmtAlt`, `parseYearNum`, `formatYearLabel`, `findContemporaryWorks`, `findLocalPrereqWorks`, `toRoman`, `toast`, `copyTextSafe` … |
| `js/core/ornaments.js` | 4385–4623 | 239L | `cornerRosettesHtml`, `dividerGlyph`, `STYLE_LABELS`, `_mongolSupportCache`, `supportsMongolianScript`, `STYLE_BRAND`, `getStyleBrand`, `peakEmblemSvg`, `solarEmblemSvg`, `drawSolarEmblemCanvas`, `renderExternalLinksHtml` |
| `js/services/search.js` | 4624–5205 | 582L | `JP_EN_DICT`, `PRESTIGE_LOW_RE`, `PRESTIGE_MID_RE`, `PRESTIGE_HIGH_RE`, `PRESTIGE_RE`, `JUNK_RE`, `EN_STOPWORDS`, `AI_QUALITY_GUARD`, `isCandidateCleanAndRelevant`, `inferDomainFromText`, `inferBookAltitude`, `normalizeAcademicQuery` … |
| `js/services/ai-router.js` | 5206–5233 | 28L | `hasAI`, `callAI`, `callGemini` |
| `js/services/discovery.js` | 5234–5510 | 277L | `extractJsonObject`, `searchOpenAlexPaged`, `searchGoogleBooksPaged`, `discoverWorksForQuestion` |
| `js/ui/appearance.js` | 5511–5865 | 355L | `VALID_STYLES`, `LEGACY_STYLE_MAP`, `STYLE_ARCH_MAP`, `STYLE_DEFAULT_THEME`, `ARCH_LABELS`, `resolveStyleId`, `circledNum`, `THEME_META`, `SOLAR_TERMS`, `THEME_LABELS`, `isDaytimeNow`, `getNaturalSolarTerm` … |
| `js/ui/porticus-map.js` | 5866–6307 | 442L | `syncQuietStudyUI`, `toggleQuietStudy`, `setAltitude`, `getBandPool`, `renderAltimetrum`, `renderPlotDot`, `renderMapLoupe`, `handleMapPinTap`, `parseColorRgb`, `mixRgb`, `rgbCss`, `rgbLum` … |
| `js/ui/porticus-bird3d.js` | 6308–6862 | 555L | `BIRD_CONTROLLERS`, `BIRD_THEME_CACHE`, `invalidateBirdThemeCache`, `getBirdThemePalette`, `renderBird3dMap`, `scheduleBirdDraw`, `drawQuadContourSeg`, `isBirdPinOccluded`, `drawBird3dCanvas`, `openMapExpand`, `closeMapExpand`, `renderExpandedMap` |
| `js/ui/porticus-folio.js` | 6863–7181 | 319L | `selectWorkOnAtlas`, `findCrossPeakWork`, `findNextAltitudeWork`, `renderBalanceSvgPanel`, `jumpToWorkOnMap`, `renderRevisitBox`, `renderPorticus` |
| `js/ui/quaestiones.js` | 7182–7254 | 73L | `renderQuaestiones` |
| `js/ui/scriptorium.js` | 7255–7786 | 532L | `renderScriptorium`, `renderStudySignum`, `renderStudyPontifex`, `renderStudyDisputatio`, `renderStudyNexus`, `renderStudyAporia` |
| `js/ui/itinerarium.js` | 7787–7984 | 198L | `buildStudyRoutePlan`, `renderItinerarium` |
| `js/ui/exlibris-share.js` | 7985–8678 | 694L | `drawExLibrisCanvas`, `drawQuoteCardCanvas`, `exportQuoteCardPng`, `b64uEnc`, `b64uDec`, `encodeMiniRoute`, `decodeMiniRoute`, `checkIncomingRouteHash` |
| `js/ui/tabularium.js` | 8679–9120 | 442L | `renderTabularium`, `renderTabSearch`, `renderTabCatalog`, `renderTabManual`, `importBackupFile` |
| `js/app-init.js` | 9121–9435 | 315L | `bindGlobalEvents`, `updatePwaInstallUI`, `registerPwaServiceWorker`, `handleIncomingShareTarget`, `init` |

## 3. 永続化ストレージ台帳

- **IndexedDB**: `athenaeum_db_v3`（version `1`）
  - Object Store `works`（`keyPath: "id"`）
  - Object Store `questions`（`keyPath: "id"`）
- **localStorage キー（計21種）**
  - データ予備・DEM: `athenaeum_v3_ls`, `athenaeum_parnassus_dem_v1`
  - AI・検索設定: `athenaeum_ai_cfg_v1`, `athenaeum_gkey_v5`, `athenaeum_gmodel_v5`
  - 質感・図版設定: `athenaeum_visual_cfg_v1`, `athenaeum_custom_art_v1`
  - 外観・意匠・歳時: `athenaeum_style_v6`, `athenaeum_theme_v6`, `athenaeum_appmode_v7`, `athenaeum_horo_v7`, `athenaeum_solar_override_v7`, `athenaeum_solar_syncstyle_v7`
  - 表示・読書状態: `athenaeum_view_v6`, `athenaeum_mapmode_v6`, `athenaeum_mapmode_sp_v6`, `athenaeum_quiet_v6`, `athenaeum_vertical_v6`, `athenaeum_activity_v6`, `athenaeum_hide_guide_v1`

## 4. `index.html` 内の静的 DOM ID 一覧（96 件）

`#aiSettingsRoot`, `#altBandTol`, `#altReadout`, `#altimetrumSvgWrap`, `#appModeBtns`, `#appModePanel`, `#appearanceModal`, `#appearancePreviewSlot`, `#bandStripCount`, `#bandStripRow`, `#birdAngleLabel`, `#birdSvgWrap`, `#brandHome`, `#brandLatinTag`, `#brandMottoPill`, `#brandName`, `#brandSub`, `#btnAltDown`, `#btnAltUp`, `#btnAppearance`, `#btnBirdReset`, `#btnCancelNota`, `#btnCloseMapExpand`, `#btnCloseNota`, `#btnExpReset`, `#btnExpZoomIn`, `#btnExpZoomOut`, `#btnGuide`, `#btnGuideNext`, `#btnGuidePrev`, `#btnMapExpand`, `#btnMapReset`, `#btnMapZoomIn`, `#btnMapZoomOut`, `#btnNewQuestion`, `#btnNextWork`, `#btnOpenNota`, `#btnPrevWork`, `#btnQuickSolarMode`, `#btnSaveNewQ`, `#btnSaveNota`, `#btnTopQuiet`, `#btnViewPc`, `#btnViewSp`, `#chkHideGuide`, `#excerptFolio`, `#expCanvasWrap`, `#expLoupeSlot`, `#expModeBtns`, `#firstAscentModal`, `#globalDrop`, `#guideDots`, `#guideStepBody`, `#itinerariumRoot`, `#mapExpandModal`, `#mapLoupeSlot`, `#mapModeBtns`, `#mapTooltip`, `#mapsGrid`, `#navMobile`, `#navPc`, `#newQDesc`, `#newQModal`, `#newQTitle`, `#notaDrawer`, `#notaLoc`, `#notaText`, `#notaWorkSel`, `#paneBird3d`, `#panePlan`, `#paneSide`, `#planCount`, `#planSvgWrap`, `#pwaInstallBoxModal`, `#qContent`, `#qTabsRow`, `#revisitSlot`, `#ridgeChips`, `#room-itinerarium`, `#room-porticus`, `#room-quaestiones`, `#room-scriptorium`, `#room-tabularium`, `#routeImportBody`, `#routeImportModal`, `#scriptoriumRoot`, `#sideFocusLabel`, `#sideSvgWrap`, `#solarBadge`, `#styleBtns`, `#tabulariumBody`, `#tabulariumSubtabs`, `#themeBtns`, `#toast`, `#traversePos`, `#visualSettingsRoot`

## 5. 外部通信先（Service Worker はクロスオリジンをキャッシュ対象外に設定）

- AI / 検索API: `openrouter.ai`, `api.openai.com`, `api.anthropic.com`, `generativelanguage.googleapis.com`, `api.perplexity.ai`, `api.tavily.com`, `localhost:11434`（Local LLM）
- 学術・書誌API: `api.openalex.org`, `api.crossref.org`, `api.semanticscholar.org`, `www.ebi.ac.uk`, `www.googleapis.com`, `openlibrary.org`, `ndlsearch.ndl.go.jp`, `ja.wikipedia.org`, `noembed.com`
- 地図DEM・図版・フォント: `s3.amazonaws.com`（Terrarium DEM）, `commons.wikimedia.org`, `fonts.googleapis.com`, `fonts.gstatic.com`
