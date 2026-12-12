# ATHENAEUM — GitHub Pages 分割構成ガイド

単一HTML版（`index (14).html`）を、**ビルド不要のまま GitHub Pages で動く機能別ファイル構成**に分割したリポジトリです。
各ファイルは先頭に `@role / @depends / @provides / @do-not-break` コメントを持ち、`GEMINI.md` と組み合わせて Gemini へ部分改修を依頼しても一貫性を保てます。

## GitHub Pages 公開・移行手順

1. **既存データを念のためバックアップ**
   - 現在の公開サイトで `V. 書庫・探索 → 手動収蔵・ARCHIVUM → ↓ 蔵書台帳 JSON を書き出す` を実行し、手元に保存してください。
   - （同じ GitHub Pages URL のまま差し替える限り、IndexedDB・`localStorage` はブラウザ側にそのまま保持されます。）
2. **リポジトリ直下へ配置**
   - 展開した `athenaeum/` の**中身**（`index.html`, `sw.js`, `css/`, `js/`, `GEMINI.md`, `ARCHITECTURE.md`, `README.md`）を、GitHub リポジトリのルートへ配置してコミット／プッシュします。
   - **既存の `manifest.webmanifest` / `icon.svg` / `icon-192.png` が既にある場合はそのまま残してください。** まだない場合のみ `pwa-templates/` の中身をルートへコピーしてください。
   - リポジトリ直下に古い単一版 `index.html` がある場合は上書きします（心配なら別ブランチまたは `backup/index-single.html` に退避）。
3. **GitHub Pages の設定確認**
   - GitHub リポジトリ → `Settings` → `Pages` → `Build and deployment` で `Deploy from a branch`、`main` / `/ (root)` が選ばれていることを確認します。
4. **反映後の確認（重要）**
   - 公開URLを開き、古い Service Worker がキャッシュを握っている場合は **スーパーリロード（`Ctrl+Shift+R` / `Cmd+Shift+R`）**、または DevTools → `Application` → `Service Workers` → `Unregister` 後に再読み込みしてください。
   - 5部屋（抜粋抄・問い・写本室・導きの回廊・書庫探索）の表示、地図の平面/断面/鳥瞰360°、意匠モーダル、マルチAI設定が開けば完了です。
5. **今後の更新ルール**
   - コードを更新したあとは、`sw.js` の `CACHE_NAME`（例: `athenaeum-split-v1` → `athenaeum-split-v2`）を上げてプッシュすると、利用者端末へ新しいキャッシュが反映されます。

## Gemini による継続改修の進め方

1. `GEMINI.md` の「早見表」で修正対象の 1〜2 ファイルを特定する。
2. Gemini チャットに **`GEMINI.md` ＋ 対象ファイル** を添付する。
3. `GEMINI.md` 内のテンプレートに沿って依頼する。
4. 返ってきた修正コードで該当ファイルのみ差し替え、`sw.js` の `CACHE_NAME` を更新してプッシュする。
