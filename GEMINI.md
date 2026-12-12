# GEMINI.md — ATHENAEUM 改修ルールブック（一貫性維持用）

このファイルは、Gemini にコード改修や機能追加を依頼するときに**対象ファイルと一緒に渡す**仕様契約書です。
単一ファイル版の挙動・意匠・データ互換性を壊さず、部分改修を安全に繰り返すことを目的としています。

## 1. 絶対に守るべき設計原則

1. **原則 1〜2 ファイルだけ編集する**
   - 関係のないファイルや既存機能を勝手に書き換えない・削除しない・`// ...省略...` で中略しない。
2. **ビルド不要の静的構成を維持する**
   - npm / Vite / bundler / TypeScript / 外部CDN依存（既存 Google Fonts 以外）を追加しない。
   - `index.html` の `<link rel="stylesheet">` と `<script defer>` は**記述順が依存順**。勝手に `async` 化したり順番を入れ替えたりしない。
   - ES Modules (`import`/`export`) へ勝手に変換しない（ローカル `file://` 動作確認を保つため）。
3. **グローバル契約と公開名前空間を壊さない**
   - 独立エンジン：`window.ATH_AI`（`js/engines/ai-engine.js`）、`window.ATH_ART`（`js/engines/art-engine.js`）
   - 共有スコープ：`js/core/*`・`js/services/*`・`js/ui/*`・`js/app-init.js` は `"use strict"` 付きクラシック `<script defer>` でトップレベル宣言を共有している。
   - 既存トップレベル識別子（`STATE`, `$`, `esc`, `saveWork`, `toast`, `peakInfo` 等）を別ファイルで `const`/`let` **再宣言しない**（`SyntaxError` の原因になる）。
4. **永続化キーとデータスキーマを絶対に改名しない**
   - IndexedDB: `athenaeum_db_v3`（stores: `works`, `questions`）
   - 主要 `localStorage`: `athenaeum_v3_ls`, `athenaeum_ai_cfg_v1`, `athenaeum_gkey_v5`, `athenaeum_gmodel_v5`, `athenaeum_visual_cfg_v1`, `athenaeum_custom_art_v1`, `athenaeum_parnassus_dem_v1`, `athenaeum_activity_v6`, `athenaeum_appmode_v7`, `athenaeum_horo_v7`, `athenaeum_solar_override_v7`, `athenaeum_solar_syncstyle_v7`, `athenaeum_style_v6`, `athenaeum_theme_v6`, `athenaeum_view_v6`, `athenaeum_mapmode_v6`, `athenaeum_mapmode_sp_v6`, `athenaeum_quiet_v6`, `athenaeum_vertical_v6`, `athenaeum_hide_guide_v1`
   - 書籍オブジェクト（`works`）の必須互換項目: `id, title, author, year, altitude, media, imprint, domain, status, pinned, questionIds, hook3, quote, quoteType, prereqs, checkedPrereqs, progress, marginalia, aporias, updatedAt, url, oaUrl, doi, openalexId, youtubeId`
5. **UI・意匠・レスポンシブの一貫性を維持する**
   - 色はハードコードせず CSS 変数（`--desk`, `--folio`, `--folio-alt`, `--rule`, `--rule-strong`, `--ink`, `--ink-soft`, `--ink-faint`, `--accent`, `--accent-wash`, `--gold`, `--seal`）を使う。
   - `body.quiet-study`（静音書斎モード）で装飾が適切に抑えられること、`body.view-sp` と `@media (max-width: 640px)` の両方で崩れないことを保つ。
   - AI応答や要約文に文字数表記・絵文字を出さない方針を保つ。
6. **ファイル構成やキャッシュを変えたら必ず同時更新する**
   - ファイルを追加・リネーム・削除したとき: `index.html` と `sw.js` の `PRECACHE_URLS` を更新。
   - デプロイする変更をしたとき: `sw.js` の `CACHE_NAME`（例: `athenaeum-split-v1` → `v2`）をインクリメント。
   - **重要**: ユーザーへの出力時は、変更のあるファイル全文（または明確な差分ブロック）のみ返す。

## 2. 目的別：開くべきファイル早見表

| やりたい変更 | まず見るファイル |
| :--- | :--- |
| 配色パレット・十二節気の色 | `css/01-themes.css` + `js/ui/appearance.js` |
| 意匠（骨格/枠/飾り帯/フォント） | `css/02-typography-styles.css`, `css/04-folio-frames.css`, `css/06-archetypes.css`, `js/core/ornaments.js` |
| 紙質感・数理図形SVG・PD図版・碑文 | `js/engines/art-engine.js`, `css/07-visuals-responsive.css` |
| マルチAI接続・検索API（NDL/arXiv/Perplexity/Tavily） | `js/engines/ai-engine.js`, `js/services/ai-router.js` |
| 検索精度・書誌自動取得（DOI/URL/ISBN） | `js/services/search.js` |
| 問いの4層自律探索 | `js/services/discovery.js` |
| パルナッソス標高モデル・衛星DEM・座標計算 | `js/core/terrain.js` |
| 初期の問い・初期蔵書・麓目録 | `js/core/data-starter.js` |
| 平面図・断面図・測高尺・ルーペ | `js/ui/porticus-map.js` |
| 鳥瞰360° Canvas 3D・拡大モーダル | `js/ui/porticus-bird3d.js` |
| 抜粋抄カード・測量録(MENSURA)・再訪ボックス | `js/ui/porticus-folio.js` |
| 問いの柱廊（標高順/年代記） | `js/ui/quaestiones.js` |
| 写本室（栞/校註/RADIX/弁証問答/対論/引用脈絡） | `js/ui/scriptorium.js` |
| 導きの回廊（4段階ルート編成） | `js/ui/itinerarium.js` |
| 蔵書票PNG・引用カードPNG・ミニルートURL共有 | `js/ui/exlibris-share.js` |
| 書庫探索・蔵書一覧・手動収蔵・JSONバックアップ | `js/ui/tabularium.js` |
| イベント結線・覚書ドロワー・PWA・起動時処理 | `js/app-init.js` |
| HTML枠・静的DOM ID・読込順 | `index.html` |

## 3. Gemini へ改修依頼するときのテンプレ（コピー用）

```text
あなたは ATHENAEUM の保守担当です。添付の GEMINI.md のルールを厳守して改修してください。

【対象ファイル】js/ui/〇〇.js（必要なら関連CSSも添付）
【変更したい内容】（1〜2点に絞って具体的に）
【制約】
- 既存機能・DOM ID・localStorageキー・IndexedDBスキーマを変更しない
- 変更不要なファイルやコードは省略せず、対象ファイルの修正版（または該当関数の完全な差し替えコード）を出力する
- sw.js の CACHE_NAME 更新が必要なら末尾で一言添える
```

## 4. 分割時点で確認されている改善候補（別タスクで順次実施推奨）

- **`js/engines/ai-engine.js`**: `callAI` の `gemini` 予備モデル切替時、`catch` 節で `customModel` を復元し忘れる経路がある。
- **`js/core/ornaments.js`**: `renderExternalLinksHtml` が `w.url` / `w.oaUrl` のスキーム（`http:` / `https:`）を検証せずに `href` へ展開している。
- **UI表記の統一**: `search.js` / `discovery.js` / `scriptorium.js` / `itinerarium.js` に一部「Gemini」固定文言が残っている（マルチAI化に合わせた文言整理余地）。
- **旧意匠定義の整理**: CSS と `ornaments.js`（`STYLE_BRAND` / `cornerRosettesHtml`）に旧12意匠の残骸がある。
- **APIキー管理注意**: `ai-engine.js` は APIキーを `localStorage` に平文保存し、Claude 直接経路では `anthropic-dangerous-direct-browser-access: true` を送信する。公開サイト（GitHub Pages）運用時はユーザー自身のキー管理注意書きをUI上で維持する。
