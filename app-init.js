/**
 * @file js/app-init.js
 * @role グローバルイベント結線・覚書ドロワー・PWAインストール/SW登録・Share Target・起動 init()
 * @depends 全core/services/uiモジュール（必ず最後に読み込む）
 * @provides bindGlobalEvents, updatePwaInstallUI, registerPwaServiceWorker, handleIncomingShareTarget, init
 * @do-not-break 起動順序・SWパス(./sw.js)・全localStorage読込キー
 */
"use strict";

/* === 15. GLOBAL EVENTS & INIT === */
function syncTopQuietBtnLabel() {
  const b = $("btnTopQuiet");
  if (!b) return;
  const on = Boolean(STATE.quietStudy);
  b.textContent = on ? "✦ 彩飾へ" : "☾ 素描";
  b.setAttribute("aria-pressed", on ? "true" : "false");
  b.title = on ? "彩飾（本来の意匠表示）へ戻す" : "素描モード（装飾を抑えた集中表示）へ切替";
}

function bindGlobalEvents() {
  $("brandHome").onclick = () => switchRoom("porticus");
  document.querySelectorAll("[data-room]").forEach(b => { b.onclick = () => switchRoom(b.dataset.room); });
  $("btnViewPc").onclick = () => applyViewMode("pc"); $("btnViewSp").onclick = () => applyViewMode("sp");
  $("btnGuide").onclick = () => openFirstAscentGuide("handbook", "welcome");
  if ($("btnTopQuiet")) $("btnTopQuiet").onclick = () => {
    toggleQuietStudy();
    syncTopQuietBtnLabel();
  };
  if ($("btnGuideModeWelcome")) $("btnGuideModeWelcome").onclick = () => { STATE.guideMode = "welcome"; renderGuideStep(); };
  if ($("btnGuideModeHandbook")) $("btnGuideModeHandbook").onclick = () => { STATE.guideMode = "handbook"; renderGuideStep(); };
  if ($("guideHandbookTabs")) {
    $("guideHandbookTabs").querySelectorAll("[data-gtab]").forEach(b => {
      b.onclick = () => { STATE.guideTab = b.dataset.gtab; renderGuideStep(); };
    });
  }
  if ($("btnGuidePrev")) $("btnGuidePrev").onclick = () => { if (STATE.guideStep > 0) { STATE.guideStep--; renderGuideStep(); } };
  if ($("btnGuideNext")) $("btnGuideNext").onclick = () => { if (STATE.guideStep < 2) { STATE.guideStep++; renderGuideStep(); } else closeModal("firstAscentModal"); };
  if ($("chkHideGuide")) $("chkHideGuide").onchange = e => localStorage.setItem("athenaeum_hide_guide_v1", e.target.checked ? "1" : "0");

  $("mapModeBtns").querySelectorAll("[data-mmode]").forEach(b => {
    b.onclick = () => {
      STATE.mapMode = b.dataset.mmode;
      localStorage.setItem(STATE.viewMode === "sp" ? "athenaeum_mapmode_sp_v6" : "athenaeum_mapmode_v6", STATE.mapMode);
      renderPorticus();
    };
  });
  $("btnAltDown").onclick = () => setAltitude(STATE.altitude - 50, true); $("btnAltUp").onclick = () => setAltitude(STATE.altitude + 50, true);
  $("altBandTol").onchange = e => { STATE.bandTol = Number(e.target.value); STATE.porticusIndex = 0; renderPorticus(); };
  if ($("btnMapZoomIn")) $("btnMapZoomIn").onclick = () => {
    if (typeof smoothPlanZoom === "function" && smoothPlanZoom(1.38, "planSvgWrap")) return;
    STATE.mapZoom = Math.min(4.5, Number((STATE.mapZoom * 1.38).toFixed(2))); renderPorticus();
  };
  if ($("btnMapZoomOut")) $("btnMapZoomOut").onclick = () => {
    if (typeof smoothPlanZoom === "function" && smoothPlanZoom(1 / 1.38, "planSvgWrap")) return;
    STATE.mapZoom = Math.max(1, Number((STATE.mapZoom / 1.38).toFixed(2))); if (STATE.mapZoom<=1.01) { STATE.mapZoom=1; STATE.mapPanX=0; STATE.mapPanY=0; } renderPorticus();
  };
  if ($("btnMapReset")) $("btnMapReset").onclick = () => {
    STATE.ridgeFocus="";
    if (typeof resetPlanViewSmooth === "function" && resetPlanViewSmooth("planSvgWrap")) { renderPorticus(); return; }
    STATE.mapZoom=1; STATE.mapPanX=0; STATE.mapPanY=0; renderPorticus();
  };
  if ($("btnMapSurveyPng")) $("btnMapSurveyPng").onclick = () => {
    if (typeof exportSurveyMapCardPng === "function") exportSurveyMapCardPng();
    else toast("測量図PNG書き出し機能が読み込まれていません");
  };
  if ($("btnBirdReset")) $("btnBirdReset").onclick = () => {
    if (typeof resetBirdViewSmooth === "function" && resetBirdViewSmooth("birdSvgWrap")) return;
    STATE.birdYaw=28; STATE.birdPitch=30; STATE.mapZoom=1; renderPorticus();
  };
  if ($("btnMapExpand")) $("btnMapExpand").onclick = openMapExpand;
  if ($("btnCloseMapExpand")) $("btnCloseMapExpand").onclick = closeMapExpand;
  $("expModeBtns").querySelectorAll("[data-expmode]").forEach(b => { b.onclick = () => { STATE.expMode = b.dataset.expmode; renderExpandedMap(); }; });
  $("btnExpZoomIn").onclick = () => {
    if (STATE.expMode === "plan" && typeof smoothPlanZoom === "function" && smoothPlanZoom(1.38, "expCanvasWrap")) return;
    if (STATE.expMode === "bird3d" && typeof smoothBirdZoom === "function" && smoothBirdZoom(1.32, "expCanvasWrap")) return;
    STATE.mapZoom = Math.min(4.5, Number((STATE.mapZoom * 1.35).toFixed(2))); renderExpandedMap();
  };
  $("btnExpZoomOut").onclick = () => {
    if (STATE.expMode === "plan" && typeof smoothPlanZoom === "function" && smoothPlanZoom(1 / 1.38, "expCanvasWrap")) return;
    if (STATE.expMode === "bird3d" && typeof smoothBirdZoom === "function" && smoothBirdZoom(1 / 1.32, "expCanvasWrap")) return;
    STATE.mapZoom = Math.max(0.65, Number((STATE.mapZoom / 1.35).toFixed(2))); renderExpandedMap();
  };
  $("btnExpReset").onclick = () => {
    if (STATE.expMode === "plan" && typeof resetPlanViewSmooth === "function" && resetPlanViewSmooth("expCanvasWrap")) return;
    if (STATE.expMode === "bird3d" && typeof resetBirdViewSmooth === "function" && resetBirdViewSmooth("expCanvasWrap")) return;
    STATE.mapZoom=1; STATE.mapPanX=0; STATE.mapPanY=0; STATE.birdYaw=28; STATE.birdPitch=30; renderExpandedMap();
  };
  $("btnPrevWork").onclick = () => { const n = getBandPool().length; if (n) { STATE.folioTurnDir = "prev"; STATE.porticusIndex = (STATE.porticusIndex - 1 + n) % n; renderPorticus(); } };
  $("btnNextWork").onclick = () => { const n = getBandPool().length; if (n) { STATE.folioTurnDir = "next"; STATE.porticusIndex = (STATE.porticusIndex + 1) % n; renderPorticus(); } };
  let swipeX = 0, swipeY = 0, swipeActive = false;
  $("excerptFolio").addEventListener("touchstart", e => {
    if (STATE.viewMode !== "sp" || e.touches.length !== 1) return;
    if (e.target.closest("button,a,input,select,textarea,iframe")) return;
    swipeX = e.touches[0].clientX; swipeY = e.touches[0].clientY; swipeActive = true;
  }, { passive: true });
  $("excerptFolio").addEventListener("touchend", e => {
    if (!swipeActive || STATE.viewMode !== "sp") return;
    swipeActive = false;
    if (window.getSelection && window.getSelection().toString()) return;
    const dx = e.changedTouches[0].clientX - swipeX, dy = e.changedTouches[0].clientY - swipeY;
    if (Math.abs(dx) > 58 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) $("btnNextWork").click(); else $("btnPrevWork").click();
    }
  }, { passive: true });
  $("tabulariumSubtabs").querySelectorAll("[data-tview]").forEach(b => { b.onclick = () => { STATE.tabulariumView = b.dataset.tview; renderTabularium(); }; });

  $("btnNewQuestion").onclick = () => { $("newQTitle").value=""; $("newQDesc").value=""; openModal("newQModal"); setTimeout(() => $("newQTitle").focus(), 40); };
  $("btnSaveNewQ").onclick = async () => { const title = $("newQTitle").value.trim(); if (!title) return toast("問いの標題を入力してください"); const q = { id:"q-"+Date.now(), title, desc:$("newQDesc").value.trim() }; await saveQuestion(q); STATE.selectedQId = q.id; closeModal("newQModal"); switchRoom("quaestiones"); discoverWorksForQuestion(q); };
  $("btnAppearance").onclick = () => {
    updatePwaInstallUI();
    if (window.ATH_ART) window.ATH_ART.renderVisualSettingsPanel($("visualSettingsRoot"), {
      onChange: () => { renderAppearancePreview(); switchRoom(STATE.room, false); },
      toast
    });
    if (window.ATH_AI) window.ATH_AI.renderSettingsPanel($("aiSettingsRoot"), {
      onSaved: cfg => { STATE.geminiKey = cfg?.providers?.gemini?.key || ""; STATE.geminiModel = cfg?.providers?.gemini?.customModel || cfg?.providers?.gemini?.model || "gemini-flash-latest"; },
      toast
    });
    renderAppearancePreview();
    renderAppearanceModePanel();
    openModal("appearanceModal");
  };
  document.querySelectorAll("[data-close]").forEach(b => { b.onclick = () => closeModal(b.dataset.close); });
  document.querySelectorAll(".modal").forEach(m => { m.onclick = e => { if (e.target === m) closeModal(m.id); }; });
  $("appModeBtns").querySelectorAll("[data-appmode]").forEach(b => {
    b.onclick = () => {
      STATE.appearanceMode = b.dataset.appmode;
      localStorage.setItem("athenaeum_appmode_v7", STATE.appearanceMode);
      if (STATE.appearanceMode === "manual") { document.body.removeAttribute("data-solar-palette"); applyTheme(STATE.theme); updateSolarBadge(); }
      else applyAppearanceBySchedule(true);
      renderAppearanceModePanel();
      toast(STATE.appearanceMode === "manual" ? "手動固定モードへ切り替えました" : STATE.appearanceMode === "horologium" ? "日時計（昼夜自動）モードを有効にしました" : `十二節気モード（${getActiveSolarTerm().name}）を有効にしました`);
    };
  });
  $("styleBtns").querySelectorAll("[data-style]").forEach(b => { b.onclick = () => applyStyle(b.dataset.style, true, true); });
  if ($("btnQuickSolarMode")) $("btnQuickSolarMode").onclick = () => {
    STATE.appearanceMode = "solar";
    localStorage.setItem("athenaeum_appmode_v7", "solar");
    applyAppearanceBySchedule(true);
    renderAppearanceModePanel();
    $("appModeBtns")?.scrollIntoView({ behavior:"smooth", block:"center" });
    toast(`十二節気モード（${getActiveSolarTerm().name} · ${getActiveSolarTerm().kou}）へ切り替えました`);
  };
  $("themeBtns").querySelectorAll("[data-theme]").forEach(b => {
    b.onclick = () => {
      if (STATE.appearanceMode === "solar") {
        STATE.appearanceMode = "manual";
        localStorage.setItem("athenaeum_appmode_v7", "manual");
        document.body.removeAttribute("data-solar-palette");
        updateSolarBadge();
        renderAppearanceModePanel();
      }
      applyTheme(b.dataset.theme);
    };
  });
  // Responsive ResizeObserver for Altimetrum ruler (prevents horizontal stretch on resize/orientation)
  if (typeof ResizeObserver !== "undefined" && $("altimetrumSvgWrap")) {
    let _altRaf = 0;
    const ro = new ResizeObserver(() => {
      if (STATE.room !== "porticus") return;
      cancelAnimationFrame(_altRaf);
      _altRaf = requestAnimationFrame(() => renderAltimetrum());
    });
    ro.observe($("altimetrumSvgWrap"));
  }

  // Quick Nota (覚書) Drawer
  const openNota = () => {
    const reading = STATE.works.filter(w => w.status === "登攀中");
    const curPorticus = getBandPool()[STATE.porticusIndex];
    const preferredId = (STATE.room === "scriptorium" && STATE.activeWorkId)
      ? STATE.activeWorkId
      : (reading[0]?.id || curPorticus?.id || STATE.activeWorkId || STATE.works[0]?.id || "");
    const sorted = [...STATE.works].sort((a, b) => (a.status === "登攀中" ? -1 : 1) - (b.status === "登攀中" ? -1 : 1) || a.altitude - b.altitude);
    $("notaWorkSel").innerHTML = sorted.map(w => `<option value="${esc(w.id)}" ${w.id === preferredId ? "selected" : ""}>${w.status === "登攀中" ? "◎ " : ""}${esc(w.title)}（${fmtAlt(w.altitude)}）</option>`).join("");
    const selW = getWorkById($("notaWorkSel").value);
    $("notaLoc").value = selW ? formatProgressStr(selW.progress) : "";
    $("notaText").value = "";
    $("notaDrawer").classList.add("open");
    setTimeout(() => $("notaText").focus(), 40);
  };
  const closeNota = () => $("notaDrawer").classList.remove("open");
  $("btnOpenNota").onclick = openNota;
  $("btnCloseNota").onclick = closeNota;
  $("btnCancelNota").onclick = closeNota;
  $("notaDrawer").onclick = e => { if (e.target === $("notaDrawer")) closeNota(); };
  $("notaWorkSel").onchange = () => { const sw = getWorkById($("notaWorkSel").value); if (sw) $("notaLoc").value = formatProgressStr(sw.progress); };
  $("btnSaveNota").onclick = async () => {
    const text = $("notaText").value.trim();
    if (!text) return toast("覚書を入力してください");
    const w = getWorkById($("notaWorkSel").value);
    if (!w) return;
    const today = new Date().toISOString().slice(0, 10);
    w.marginalia = [...(w.marginalia || []), { id:"m-"+Date.now(), loc:$("notaLoc").value.trim() || "覚書", date:today, text }];
    await saveWork(w, true);
    closeNota();
    toast(`『${w.title}』の傍注へ刻みました（灯火暦へ点灯）`);
    if (STATE.room === "scriptorium" && STATE.activeWorkId === w.id) renderScriptorium();
    else if (STATE.room === "tabularium" && STATE.tabulariumView === "catalog") renderTabCatalog();
  };

  window.addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (_qsOpen) closeQuickSearch(); else openQuickSearch();
      return;
    }
    if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "") && !_qsOpen) {
      e.preventDefault();
      openQuickSearch();
      return;
    }
    if (e.key === "Escape") {
      if (_qsOpen) { closeQuickSearch(); return; }
      document.querySelectorAll(".modal.open").forEach(m => closeModal(m.id)); closeNota(); if (STATE.mapExpanded) closeMapExpand();
    }
    if (!_qsOpen && STATE.room === "porticus" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) {
      if (e.key === "ArrowLeft") $("btnPrevWork").click();
      if (e.key === "ArrowRight") $("btnNextWork").click();
    }
  });
  window.addEventListener("hashchange", checkIncomingRouteHash);

  let dragDepth = 0;
  window.addEventListener("dragenter", e => { if (e.dataTransfer?.types?.includes("Files")) { dragDepth++; $("globalDrop").classList.add("active"); } });
  window.addEventListener("dragover", e => { if (e.dataTransfer?.types?.includes("Files")) e.preventDefault(); });
  window.addEventListener("dragleave", () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $("globalDrop").classList.remove("active"); });
  window.addEventListener("drop", e => { dragDepth = 0; $("globalDrop").classList.remove("active"); const f = e.dataTransfer?.files?.[0]; if (f && /\.json$/i.test(f.name)) { e.preventDefault(); importBackupFile(f); } });
}

function updatePwaInstallUI() {
  const boxes = [$("pwaInstallBox"), $("pwaInstallBoxModal")].filter(Boolean);
  if (!boxes.length) return;
  const standalone = STATE.isStandalone || window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
  const isFile = location.protocol === "file:";
  const isIos = /iPad|iPhone|iPod/i.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  boxes.forEach((box, idx) => {
    if (standalone) {
      box.innerHTML = `<span style="font-size:12px;color:var(--accent)">✦ この端末にアプリとして収蔵済みです（オフラインでも蔵書の閲覧・傍注・覚書が可能です）。</span>`;
      return;
    }
    if (isFile) {
      box.innerHTML = `<span style="font-size:12px;color:var(--ink-soft)">現在はローカルファイル表示です。GitHub Pages 等のHTTPS環境へ配置するとアプリとしてインストールできます。</span>`;
      return;
    }
    if (STATE.deferredInstallPrompt) {
      const btnId = idx === 0 ? "btnPwaInstall" : "btnPwaInstallModal";
      box.innerHTML = `<button class="btn btn-sm btn-accent" id="${btnId}" type="button">✦ アプリをインストール</button><span style="font-size:11.5px;color:var(--ink-soft)">ホーム画面・デスクトップから単体アプリとして起動できます</span>`;
      const btn = $(btnId);
      if (btn) btn.onclick = async () => {
        const promptEv = STATE.deferredInstallPrompt;
        if (!promptEv) return;
        try {
          promptEv.prompt();
          const choice = await promptEv.userChoice;
          if (choice?.outcome === "accepted") {
            STATE.deferredInstallPrompt = null;
            toast("ATHENAEUM をアプリとして追加しています……");
          } else {
            toast("インストールをキャンセルしました");
          }
        } catch { toast("インストール案内を表示できませんでした"); }
        updatePwaInstallUI();
      };
      return;
    }
    box.innerHTML = `<span style="font-size:12px;color:var(--ink-soft)">${isIos ? "Safari下部の共有ボタン →「ホーム画面に追加」でアプリ化できます。" : "ブラウザのアドレスバー右端のインストールアイコン、またはメニューから「アプリをインストール」で収蔵できます。"}</span>`;
  });
}

function registerPwaServiceWorker() {
  // オフライン／オンライン復帰の控えめな通知
  window.addEventListener("offline", () => {
    toast("オフライン書斎モードになりました（蔵書の閲覧・傍注・覚書は利用できます）", 4200);
  });
  window.addEventListener("online", () => {
    toast("オンラインへ復帰しました", 2600);
  });

  if (!("serviceWorker" in navigator)) return;
  const isSecure = location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
  if (!isSecure) return;

  let _swReloading = false;
  let _updatePromptShown = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (_swReloading) return;
    _swReloading = true;
    location.reload();
  });

  const promptUpdate = (worker) => {
    if (!worker || _updatePromptShown) return;
    _updatePromptShown = true;
    toast("✦ 書庫の新しい版が届きました", 20000, {
      label: "今すぐ再読込",
      onClick: () => {
        toast("新しい版へ切り替えています……", 3000);
        try { worker.postMessage({ type: "SKIP_WAITING" }); } catch { location.reload(); }
      }
    });
  };

  navigator.serviceWorker.register("./sw.js", { scope: "./" })
    .then(reg => {
      if (reg.waiting && navigator.serviceWorker.controller) {
        promptUpdate(reg.waiting);
      }
      reg.addEventListener("updatefound", () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener("statechange", () => {
          if (nw.state === "installed" && navigator.serviceWorker.controller) {
            promptUpdate(reg.waiting || nw);
          }
        });
      });

      // PWA復帰時などに新しい版を静かに確認（最短5分間隔）
      let _lastCheck = Date.now();
      const checkForUpdate = () => {
        if (document.hidden || !navigator.onLine) return;
        const now = Date.now();
        if (now - _lastCheck < 300000) return;
        _lastCheck = now;
        reg.update().catch(() => {});
      };
      document.addEventListener("visibilitychange", checkForUpdate);
      window.addEventListener("online", () => { _lastCheck = 0; checkForUpdate(); });
    })
    .catch(() => {});
}

async function handleIncomingShareTarget() {
  const params = new URLSearchParams(location.search);
  const sTitle = (params.get("share_title") || "").trim();
  const sText = (params.get("share_text") || "").trim();
  const sUrl = (params.get("share_url") || "").trim();
  if (!sTitle && !sText && !sUrl) return false;

  const urlMatch = sUrl || (sText.match(/https?:\/\/[^\s<>"'」』）)]+/i) || sTitle.match(/https?:\/\/[^\s<>"'」』）)]+/i) || [])[0] || "";
  const doiFound = extractDoi(`${sUrl} ${sText} ${sTitle}`);

  STATE.tabulariumView = "manual";
  switchRoom("tabularium");

  // Clean query string immediately so reload won't re-trigger
  try { history.replaceState(null, "", location.pathname + location.hash); } catch {}

  if ($("mTitle") && sTitle && !/^https?:\/\//i.test(sTitle)) $("mTitle").value = sTitle;
  if ($("mHook") && sText && sText !== urlMatch) $("mHook").value = sText;

  if (doiFound && !/youtube\.com|youtu\.be/i.test(urlMatch)) {
    if ($("mOa")) $("mOa").value = doiFound;
    if (urlMatch && $("mUrl")) $("mUrl").value = urlMatch;
    toast("共有シートから受領しました（DOI書誌を自動照会中……）", 3800);
    if ($("btnFetchDoi")) $("btnFetchDoi").click();
  } else if (urlMatch) {
    if ($("mUrl")) $("mUrl").value = urlMatch;
    toast("共有シートから受領しました（URL書誌を自動照会中……）", 3800);
    if ($("btnFetchUrl")) $("btnFetchUrl").click();
  } else {
    toast("共有シートから受領しました（手動収蔵フォームへ入力済み）", 3800);
  }
  return true;
}

window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  STATE.deferredInstallPrompt = e;
  updatePwaInstallUI();
});
window.addEventListener("appinstalled", () => {
  STATE.deferredInstallPrompt = null;
  STATE.isStandalone = true;
  updatePwaInstallUI();
  toast("ATHENAEUM をアプリとして追加しました");
});


/* === 15.5 QUICK SEARCH PALETTE (INDEX OMNIUM: Ctrl+K / /) === */
let _qsOpen = false, _qsActiveIdx = 0, _qsItems = [];

function ensureQuickSearchUi() {
  // ヘッダーに控えめな索引ボタンを追加（重複防止）
  if (!$("btnTopQuickSearch")) {
    const anchor = $("btnTopQuiet") || $("btnAppearance");
    if (anchor && anchor.parentNode) {
      const btn = document.createElement("button");
      btn.id = "btnTopQuickSearch";
      btn.type = "button";
      btn.className = anchor.className.replace(/\bis-quiet-on\b/g, "").trim() || "btn btn-sm btn-ghost";
      btn.textContent = "⌕ 索引";
      btn.title = "書庫横断クイック検索（Ctrl+K または /）";
      btn.onclick = openQuickSearch;
      anchor.parentNode.insertBefore(btn, anchor);
    }
  }
  if ($("quickSearchModal")) return;
  const wrap = document.createElement("div");
  wrap.id = "quickSearchModal";
  wrap.className = "qsearch-modal";
  wrap.setAttribute("role", "dialog");
  wrap.setAttribute("aria-modal", "true");
  wrap.setAttribute("aria-label", "書庫横断クイック検索");
  wrap.innerHTML = `
    <div class="qsearch-box">
      <div class="qsearch-head">
        <span style="color:var(--gold);font-size:15px">⌕</span>
        <input type="text" id="qsInput" class="qsearch-input" placeholder="書名・著者・問い・傍注・引用・アポリアを横断検索……" autocomplete="off">
        <span class="qsearch-kbd">ESC</span>
      </div>
      <div id="qsList" class="qsearch-list"></div>
      <div class="qsearch-foot">
        <span>↑↓ 選択 · Enter 開く · Ctrl+K / / で起動</span>
        <span id="qsCount"></span>
      </div>
    </div>`;
  document.body.appendChild(wrap);
  wrap.onclick = e => { if (e.target === wrap) closeQuickSearch(); };
  $("qsInput").oninput = () => { _qsActiveIdx = 0; renderQuickSearchResults(); };
  $("qsInput").onkeydown = e => {
    if (e.key === "ArrowDown") { e.preventDefault(); if (_qsItems.length) { _qsActiveIdx = (_qsActiveIdx + 1) % _qsItems.length; updateQuickSearchActive(); } }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (_qsItems.length) { _qsActiveIdx = (_qsActiveIdx - 1 + _qsItems.length) % _qsItems.length; updateQuickSearchActive(); } }
    else if (e.key === "Enter") { e.preventDefault(); if (_qsItems[_qsActiveIdx]) _qsItems[_qsActiveIdx].run(); }
    else if (e.key === "Escape") { e.preventDefault(); closeQuickSearch(); }
  };
}

function openQuickSearch() {
  ensureQuickSearchUi();
  _qsOpen = true;
  _qsActiveIdx = 0;
  $("quickSearchModal").classList.add("open");
  $("qsInput").value = "";
  renderQuickSearchResults();
  setTimeout(() => $("qsInput")?.focus(), 25);
}

function closeQuickSearch() {
  _qsOpen = false;
  if ($("quickSearchModal")) $("quickSearchModal").classList.remove("open");
}

function updateQuickSearchActive() {
  const list = $("qsList");
  if (!list) return;
  list.querySelectorAll(".qsearch-item").forEach((el, idx) => {
    const on = idx === _qsActiveIdx;
    el.classList.toggle("is-active", on);
    if (on) el.scrollIntoView({ block: "nearest" });
  });
}

function renderQuickSearchResults() {
  const list = $("qsList");
  if (!list) return;
  const q = ($("qsInput")?.value || "").trim().toLowerCase();
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];
  const matchAll = hay => {
    const s = String(hay || "").toLowerCase();
    return terms.every(t => s.includes(t));
  };

  const wHits = [];
  const qHits = [];
  const mHits = [];

  for (const qObj of (STATE.questions || [])) {
    if (!terms.length || matchAll(`${qObj.title} ${qObj.desc || ""}`)) {
      qHits.push(qObj);
    }
  }
  for (const w of (STATE.works || [])) {
    const hay = `${w.title} ${w.jaSubtitle || ""} ${w.author || ""} ${w.imprint || ""} ${w.hook3 || ""} ${w.quote || ""} ${(w.prereqs || []).join(" ")}`;
    if (!terms.length || matchAll(hay)) {
      wHits.push(w);
    }
    if (terms.length) {
      for (const m of (w.marginalia || [])) {
        if (matchAll(`${m.text} ${m.loc || ""} ${w.title}`)) mHits.push({ kind: "傍注", w, text: m.text, loc: m.loc || m.date || "", tab: "signum" });
      }
      for (const ap of (w.aporias || [])) {
        if (matchAll(`${ap.text} ${w.title}`)) mHits.push({ kind: "問い", w, text: ap.text, loc: ap.date || "", tab: "aporia" });
      }
    }
  }

  // 空検索時は登攀中・最近更新を上位に
  if (!terms.length) {
    wHits.sort((a, b) => (a.status === "登攀中" ? -1 : 1) - (b.status === "登攀中" ? -1 : 1) || String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  }

  const maxW = terms.length ? 12 : 6;
  const maxQ = terms.length ? 6 : 4;
  const maxM = 8;

  _qsItems = [];
  let htmlOut = "";

  const wSlice = wHits.slice(0, maxW);
  if (wSlice.length) {
    htmlOut += `<div class="qsearch-sec">${terms.length ? "CODICES — 蔵書" : "RECENTIA — 登攀中・最近の蔵書"}</div>`;
    for (const w of wSlice) {
      const idx = _qsItems.length;
      _qsItems.push({ run: () => { closeQuickSearch(); openInScriptorium(w.id, "signum"); } });
      htmlOut += `<div class="qsearch-item ${idx === _qsActiveIdx ? "is-active" : ""}" data-qs-idx="${idx}">
        <div class="qsearch-item-main">
          <div class="qsearch-item-title">${esc(w.title)}</div>
          <div class="qsearch-item-sub">${fmtAlt(w.altitude)} · ${esc(w.author || "")} · ${esc(peakInfo(w.domain).disc)} · ${esc(w.status)}</div>
        </div>
        <button class="btn btn-sm btn-ghost" style="padding:2px 7px;min-height:24px;font-size:10.5px;flex-shrink:0" data-qs-map="${esc(w.id)}" type="button">地図</button>
      </div>`;
    }
  }

  const qSlice = qHits.slice(0, maxQ);
  if (qSlice.length) {
    htmlOut += `<div class="qsearch-sec">QUAESTIONES — 問いの柱廊</div>`;
    for (const qo of qSlice) {
      const idx = _qsItems.length;
      _qsItems.push({ run: () => { closeQuickSearch(); STATE.selectedQId = qo.id; switchRoom("quaestiones"); } });
      htmlOut += `<div class="qsearch-item ${idx === _qsActiveIdx ? "is-active" : ""}" data-qs-idx="${idx}">
        <div class="qsearch-item-main">
          <div class="qsearch-item-title">❖ ${esc(qo.title)}</div>
          <div class="qsearch-item-sub">${esc((qo.desc || "問いの柱廊で関連文献を開く").slice(0, 72))}</div>
        </div>
      </div>`;
    }
  }

  const mSlice = mHits.slice(0, maxM);
  if (mSlice.length) {
    htmlOut += `<div class="qsearch-sec">MARGINALIA & APORIA — 傍注・覚書・残された問い</div>`;
    for (const m of mSlice) {
      const idx = _qsItems.length;
      _qsItems.push({ run: () => { closeQuickSearch(); openInScriptorium(m.w.id, m.tab); } });
      htmlOut += `<div class="qsearch-item ${idx === _qsActiveIdx ? "is-active" : ""}" data-qs-idx="${idx}">
        <div class="qsearch-item-main">
          <div class="qsearch-item-title">[${esc(m.kind)}] ${esc(m.text.slice(0, 64))}</div>
          <div class="qsearch-item-sub">${esc(m.w.title)}${m.loc ? ` · ${esc(m.loc)}` : ""}</div>
        </div>
      </div>`;
    }
  }

  if (!_qsItems.length) {
    htmlOut = `<div style="padding:20px;text-align:center;font-size:12.5px;color:var(--ink-faint)">一致する蔵書・問い・傍注が見つかりませんでした。</div>`;
  }
  list.innerHTML = htmlOut;
  if ($("qsCount")) $("qsCount").textContent = `${_qsItems.length} 件表示`;

  list.querySelectorAll("[data-qs-idx]").forEach(el => {
    el.onclick = () => { const it = _qsItems[Number(el.dataset.qsIdx)]; if (it) it.run(); };
  });
  list.querySelectorAll("[data-qs-map]").forEach(b => {
    b.onclick = e => {
      e.stopPropagation();
      const w = getWorkById(b.dataset.qsMap);
      closeQuickSearch();
      if (w) jumpToWorkOnMap(w);
    };
  });
}


/* === 15.6 FIRST ASCENT 3-STEP ONBOARDING & 4-TAB HANDBOOK (v61) === */
const GUIDE_LEGEND_ITEMS = [
  {
    name: "踏破トレイル（実線）",
    desc: "読了・踏破した蔵書同士を結ぶ軌跡。再読するほど線が太く濃くなります。",
    svg: '<svg viewBox="0 0 40 24" width="38" height="22"><path d="M3,17 Q18,5 37,11" fill="none" stroke="var(--map-bg,#f6f4ec)" stroke-width="4.2"/><path d="M3,17 Q18,5 37,11" fill="none" stroke="var(--ink,#2a2621)" stroke-width="2" stroke-linecap="round"/><circle cx="37" cy="11" r="2.6" fill="var(--ink,#2a2621)"/></svg>'
  },
  {
    name: "計画・未踏ルート（破線）",
    desc: "これから登る予定の文献や、未踏の前提文献へ向かう登山道です。",
    svg: '<svg viewBox="0 0 40 24" width="38" height="22"><path d="M3,16 Q20,8 37,12" fill="none" stroke="var(--map-bg,#f6f4ec)" stroke-width="3.8"/><path d="M3,16 Q20,8 37,12" fill="none" stroke="var(--accent,#8c3b2b)" stroke-width="1.6" stroke-dasharray="4 3" stroke-linecap="round"/><circle cx="37" cy="12" r="2.4" fill="var(--map-bg,#f6f4ec)" stroke="var(--accent,#8c3b2b)" stroke-width="1.4"/></svg>'
  },
  {
    name: "迂回・巻き道（赭色一点鎖線）",
    desc: "難所で立ち止まった際、麓の入門書へ一時的に降りて戻る迂回ルートです。",
    svg: '<svg viewBox="0 0 40 24" width="38" height="22"><path d="M3,14 Q20,22 37,10" fill="none" stroke="var(--map-bg,#f6f4ec)" stroke-width="3.8"/><path d="M3,14 Q20,22 37,10" fill="none" stroke="var(--gold,#9a7b3c)" stroke-width="1.7" stroke-dasharray="6 2.5 1.5 2.5" stroke-linecap="round"/></svg>'
  },
  {
    name: "ベースキャンプ（BC・天幕と旗）",
    desc: "難解な本で一時撤退した地点（例：p.84）。写本室で設営すると地図に天幕が立ちます。",
    svg: '<svg viewBox="0 0 40 24" width="38" height="22"><path d="M12,19 L20,7 L28,19 Z" fill="var(--map-bg,#f6f4ec)" stroke="var(--ink,#2a2621)" stroke-width="1.4"/><line x1="20" y1="7" x2="20" y2="2.5" stroke="var(--ink,#2a2621)" stroke-width="1.2"/><polygon points="20,2.5 26,4.5 20,6.5" fill="var(--seal,#a43728)"/></svg>'
  },
  {
    name: "水場・山小屋（二重小円）",
    desc: "事典・ハンドブックなど、何度も立ち戻って参照する常備リファレンスです。",
    svg: '<svg viewBox="0 0 40 24" width="38" height="22"><circle cx="20" cy="12" r="7" fill="var(--map-bg,#f6f4ec)" stroke="var(--ink,#2a2621)" stroke-width="1.3"/><circle cx="20" cy="12" r="3.4" fill="none" stroke="var(--gold,#9a7b3c)" stroke-width="1.3"/><circle cx="20" cy="12" r="1.2" fill="var(--ink,#2a2621)"/></svg>'
  },
  {
    name: "急登・鎖場警告（朱紅の三角標）",
    desc: "標高差 450m 以上の急上昇や、未読の前提文献が残っている区間を警告します。",
    svg: '<svg viewBox="0 0 40 24" width="38" height="22"><polygon points="20,4 30,20 10,20" fill="var(--map-bg,#f6f4ec)" stroke="var(--seal,#a43728)" stroke-width="1.5"/><line x1="20" y1="9.5" x2="20" y2="14.5" stroke="var(--seal,#a43728)" stroke-width="1.5"/><circle cx="20" cy="17.2" r="1" fill="var(--seal,#a43728)"/></svg>'
  },
  {
    name: "ゴーストトレイル（透過菱形層）",
    desc: "共有された他者の推薦ルートを、自分の蔵書地図の上に透過レイヤーで重ねます。",
    svg: '<svg viewBox="0 0 40 24" width="38" height="22"><path d="M4,16 Q20,6 36,12" fill="none" stroke="var(--ink-faint,#7a7267)" stroke-width="1.6" stroke-dasharray="2 3" opacity="0.8"/><polygon points="20,6.5 24,10.5 20,14.5 16,10.5" fill="var(--map-bg,#f6f4ec)" stroke="var(--ink-soft,#5a534a)" stroke-width="1.3"/></svg>'
  }
];

function _guideAltitudeSvg() {
  return `<div class="guide-diagram-box">
    <svg viewBox="0 0 560 128" role="img" aria-label="パルナッソス山の標高帯と6峰の概念図">
      <line x1="16" y1="104" x2="544" y2="104" stroke="var(--rule-strong,#b5aa95)" stroke-width="1"/>
      <line x1="16" y1="68" x2="544" y2="68" stroke="var(--rule,#d7ceb9)" stroke-width="0.9" stroke-dasharray="3 3"/>
      <line x1="16" y1="34" x2="544" y2="34" stroke="var(--rule,#d7ceb9)" stroke-width="0.9" stroke-dasharray="3 3"/>
      <path d="M16,104 L92,76 L154,84 L236,42 L292,56 L364,22 L438,64 L496,48 L544,104 Z" fill="var(--folio,#fcfaf3)" stroke="var(--ink,#2a2621)" stroke-width="1.3"/>
      <path d="M64,104 Q158,74 236,42 T364,22" fill="none" stroke="var(--accent,#8c3b2b)" stroke-width="1.6" stroke-dasharray="4 3"/>
      <circle cx="92" cy="76" r="3.2" fill="var(--map-bg,#f6f4ec)" stroke="var(--ink,#2a2621)" stroke-width="1.3"/>
      <circle cx="236" cy="42" r="3.5" fill="var(--ink,#2a2621)"/>
      <polygon points="364,16 369,24 359,24" fill="var(--gold,#9a7b3c)"/>
      <text x="20" y="99" font-size="10" fill="var(--ink-faint,#7a7267)">0–700m 麓（入門・概説・水場）</text>
      <text x="20" y="63" font-size="10" fill="var(--ink-soft,#5a534a)">700–1,600m 中腹（専門書・論文）</text>
      <text x="20" y="28" font-size="10" fill="var(--ink,#2a2621)" font-weight="600">1,600–2,457m 山頂（古典原典・未踏の問い）</text>
      <text x="376" y="24" font-size="10.5" fill="var(--gold,#9a7b3c)" font-weight="600">△ リアクラ主峰 2,457m</text>
    </svg>
    <div class="guide-pill-row">
      <span class="guide-pill">哲学・思想</span>
      <span class="guide-pill">自然科学・数理</span>
      <span class="guide-pill">芸術・文学</span>
      <span class="guide-pill">社会・歴史</span>
      <span class="guide-pill">技術・設計</span>
      <span class="guide-pill">領域横断（峠・コル）</span>
    </div>
  </div>`;
}

function _guideLegendGridHtml() {
  return `<div class="guide-legend-grid">${GUIDE_LEGEND_ITEMS.map(it => `
    <div class="guide-legend-item">
      <div class="guide-legend-swatch">${it.svg}</div>
      <div>
        <div class="guide-legend-name">${esc(it.name)}</div>
        <div class="guide-legend-desc">${esc(it.desc)}</div>
      </div>
    </div>`).join("")}</div>`;
}

function _guideQuickActionsHtml() {
  return `<div class="guide-action-grid">
    <button class="guide-action-card" data-gact="map" type="button">
      <span class="guide-action-num">STEP A</span>
      <span class="guide-action-title">地形図を歩いてみる</span>
      <span class="guide-action-sub">2D等高線図・断面図・3D鳥瞰で蔵書の山脈を眺めます。</span>
    </button>
    <button class="guide-action-card" data-gact="newq" type="button">
      <span class="guide-action-num">STEP B</span>
      <span class="guide-action-title">新しい「問い」を立てる</span>
      <span class="guide-action-sub">探求テーマを刻み、AIの4層自律探索で文献を集めます。</span>
    </button>
    <button class="guide-action-card" data-gact="manual" type="button">
      <span class="guide-action-num">STEP C</span>
      <span class="guide-action-title">最初の1冊を収蔵する</span>
      <span class="guide-action-sub">書名・DOI・URLから手元の本や論文を書庫へ登録します。</span>
    </button>
  </div>`;
}

function _runGuideAction(act) {
  closeModal("firstAscentModal");
  if (act === "map") {
    switchRoom("porticus");
    toast("I. PORTICUS（地形図・抜粋）を開きました");
  } else if (act === "newq") {
    if ($("btnNewQuestion")) $("btnNewQuestion").click();
    else openModal("newQModal");
  } else if (act === "manual") {
    STATE.tabulariumView = "manual";
    switchRoom("tabularium");
    toast("V. 書庫管理の手動収蔵フォームを開きました");
  } else if (act === "scriptorium") {
    switchRoom("scriptorium");
    toast("III. 写本室を開きました（下部の CAMPUS & ROUTE でBC・水場を設定できます）");
  } else if (act === "itinerarium") {
    switchRoom("itinerarium");
    toast("IV. 登攀ルート編成を開きました");
  } else if (act === "quaestiones") {
    switchRoom("quaestiones");
  } else if (act === "tabularium") {
    switchRoom("tabularium");
  } else if (act === "surveyPng") {
    if (typeof exportSurveyMapCardPng === "function") exportSurveyMapCardPng();
    else toast("測量図PNG書き出し機能が読み込まれていません");
  } else if (act === "qsearch") {
    if (typeof openQuickSearch === "function") openQuickSearch();
  }
}

function openFirstAscentGuide(mode = "welcome", tab = "welcome") {
  STATE.guideMode = mode === "handbook" ? "handbook" : "welcome";
  STATE.guideTab = ["welcome", "symbols", "recipes", "rooms"].includes(tab) ? tab : "welcome";
  STATE.guideStep = 0;
  if ($("chkHideGuide")) $("chkHideGuide").checked = localStorage.getItem("athenaeum_hide_guide_v1") === "1";
  renderGuideStep();
  openModal("firstAscentModal");
}

function renderGuideStep() {
  const mode = STATE.guideMode || "welcome";
  const tab = STATE.guideTab || "welcome";
  const body = $("guideStepBody");
  const dots = $("guideDots");
  const tabBar = $("guideHandbookTabs");
  const stepNav = $("guideStepNav");
  const titleEl = $("guideModalTitle");
  if (!body) return;

  if ($("btnGuideModeWelcome")) $("btnGuideModeWelcome").classList.toggle("active", mode === "welcome");
  if ($("btnGuideModeHandbook")) $("btnGuideModeHandbook").classList.toggle("active", mode === "handbook");

  if (mode === "welcome") {
    if (titleEl) titleEl.textContent = "PRIMUS ASCENSUS — 初登攀の栞";
    if (tabBar) tabBar.classList.add("is-hidden");
    if (dots) {
      dots.classList.remove("is-hidden");
      dots.innerHTML = [0, 1, 2].map(i => `<span class="guide-dot ${i <= STATE.guideStep ? "active" : ""}"></span>`).join("");
    }
    if (stepNav) stepNav.classList.remove("is-hidden");
    if ($("btnGuidePrev")) $("btnGuidePrev").disabled = STATE.guideStep === 0;
    if ($("btnGuideNext")) $("btnGuideNext").textContent = STATE.guideStep === 2 ? "書庫へ入る" : "次へ →";

    if (STATE.guideStep === 0) {
      body.innerHTML = `
        <div class="guide-step-kicker">STEP 1 / 3 — 地形図のしくみ</div>
        <h3 class="guide-step-title">読書と研究を、パルナッソス山の「標高」で測量する</h3>
        <p class="guide-lead">ATHENAEUM は、あなたが集めた本・論文・Web資料を「6つの学問の山塊」と「標高（入門 0m 〜 専門・原典 2,457m）」の上に配置する静かな測量書庫です。麓の入門書から山頂の原典へ、等高線とトレイルを辿って登攀します。</p>
        ${_guideAltitudeSvg()}`;
    } else if (STATE.guideStep === 1) {
      body.innerHTML = `
        <div class="guide-step-kicker">STEP 2 / 3 — 測量記号の読み方</div>
        <h3 class="guide-step-title">実地形図の記号で、進捗・難所・迂回を一目で把握</h3>
        <p class="guide-lead">地図上の線種や記号は、あなたの読書記録と連動して自動で描き分けられます。右上の「▤ 層」ボタンで各レイヤーの ON/OFF も切り替えられます。</p>
        ${_guideLegendGridHtml()}`;
    } else {
      body.innerHTML = `
        <div class="guide-step-kicker">STEP 3 / 3 — 最初の一歩を選ぶ</div>
        <h3 class="guide-step-title">どこから始めても構いません</h3>
        <p class="guide-lead">まずは下の3つから気になる入口を選んでみてください。この案内は画面右上の <strong>「? 栞」</strong> からいつでも4タブ手引きとして呼び出せます。</p>
        ${_guideQuickActionsHtml()}`;
    }
  } else {
    if (titleEl) titleEl.textContent = "ENCHIRIDION — 書庫の手引き";
    if (tabBar) {
      tabBar.classList.remove("is-hidden");
      tabBar.querySelectorAll("[data-gtab]").forEach(b => b.classList.toggle("active", b.dataset.gtab === tab));
    }
    if (dots) dots.classList.add("is-hidden");
    if (stepNav) stepNav.classList.add("is-hidden");

    if (tab === "welcome") {
      body.innerHTML = `
        <div class="guide-step-kicker">OVERVIEW — はじめての方へ</div>
        <h3 class="guide-step-title">3つの流れで使う ATHENAEUM</h3>
        <p class="guide-lead">① <strong>V. 書庫管理</strong> や <strong>II. 問いと蔵書群</strong> で本・論文を集める → ② <strong>I. 地形図・抜粋</strong> で標高とトレイルを俯瞰する → ③ <strong>III. 写本室</strong> で傍注・ベースキャンプ（一時撤退）・迂回を記録する、という循環で知の地図が育ちます。</p>
        ${_guideAltitudeSvg()}
        ${_guideQuickActionsHtml()}`;
    } else if (tab === "symbols") {
      body.innerHTML = `
        <div class="guide-step-kicker">CARTOGRAPHY — 測量記号と地図操作</div>
        <h3 class="guide-step-title">地図記号の凡例とショートカット</h3>
        ${_guideLegendGridHtml()}
        <div class="guide-ops-grid">
          <div class="guide-op-item"><strong>2D平面図：</strong>ドラッグ移動・ホイール拡大。倍率に応じて等高線が 100m → 50m → 25m へ精細化します。</div>
          <div class="guide-op-item"><strong>断面図：</strong>上下ドラッグで標高帯を移動。ルート選択時は「全域パノラマ / 沿線プロファイル」を切替可能。</div>
          <div class="guide-op-item"><strong>3D鳥瞰360°：</strong>ドラッグ回転・ホイール拡大。「▤ 層」の切替は 2D 平面図とリアルタイム同期します。</div>
          <div class="guide-op-item"><strong>全体操作：</strong><kbd>Ctrl+K</kbd> または <kbd>/</kbd> で書庫横断クイック検索。右上の「☾ 素描」で装飾を抑えた集中表示。</div>
        </div>`;
    } else if (tab === "recipes") {
      body.innerHTML = `
        <div class="guide-step-kicker">RECIPES — やりたいこと逆引き</div>
        <h3 class="guide-step-title">目的から1クリックで該当機能へ移動</h3>
        <div class="guide-recipe-list">
          <div class="guide-recipe-item">
            <div><div class="guide-recipe-q">手元の本・論文・URLを1冊登録したい</div><div class="guide-recipe-a">DOIやURLを貼るだけで書誌情報を自動照会できます。</div></div>
            <button class="btn btn-sm btn-ghost" data-gact="manual" type="button">手動収蔵へ</button>
          </div>
          <div class="guide-recipe-item">
            <div><div class="guide-recipe-q">難所で一時撤退（BC設営）や迂回ルートを記録したい</div><div class="guide-recipe-a">写本室下部の「CAMPUS & ROUTE」で撤退ページ・水場・迂回先を設定します。</div></div>
            <button class="btn btn-sm btn-ghost" data-gact="scriptorium" type="button">写本室へ</button>
          </div>
          <div class="guide-recipe-item">
            <div><div class="guide-recipe-q">他者のルートを透過レイヤー（ゴーストトレイル）で重ねたい</div><div class="guide-recipe-a">導きの回廊で推薦ルートを編成・共有、または受領ルートを地図へ重ねます。</div></div>
            <button class="btn btn-sm btn-ghost" data-gact="itinerarium" type="button">ルート編成へ</button>
          </div>
          <div class="guide-recipe-item">
            <div><div class="guide-recipe-q">現在の2D測量図を1200×900 PNG画像で保存したい</div><div class="guide-recipe-a">USGS調の白枠・方位記号・標高凡例つき測量図プレートを書き出します。</div></div>
            <button class="btn btn-sm btn-accent" data-gact="surveyPng" type="button">PNG書き出し</button>
          </div>
          <div class="guide-recipe-item">
            <div><div class="guide-recipe-q">新しいテーマ（問い）からAIに文献を4層探索させたい</div><div class="guide-recipe-a">入門・専門・原典・関連の4段階で候補文献を自動収集します。</div></div>
            <button class="btn btn-sm btn-ghost" data-gact="newq" type="button">問いを刻む</button>
          </div>
          <div class="guide-recipe-item">
            <div><div class="guide-recipe-q">書名・著者・傍注・残された問いを一括検索したい</div><div class="guide-recipe-a">キーボードの Ctrl+K（または /）でも同じ索引パレットが開きます。</div></div>
            <button class="btn btn-sm btn-ghost" data-gact="qsearch" type="button">横断検索を開く</button>
          </div>
        </div>`;
    } else {
      body.innerHTML = `
        <div class="guide-step-kicker">ARCHITECTURE — 5部屋の役割</div>
        <h3 class="guide-step-title">上段ナビの5つの部屋は、役割ごとに分かれています</h3>
        <div class="guide-room-grid">
          <div class="guide-room-card">
            <div><span class="guide-room-lat">I. PORTICUS</span><span class="guide-room-jp">地形図・抜粋</span><div class="guide-room-desc">2D平面図・東西断面図・3D鳥瞰図で蔵書全体を眺め、標高スライダーで抜粋カードをめくる拠点。</div></div>
            <button class="btn btn-sm btn-ghost" data-gact="map" type="button">開く</button>
          </div>
          <div class="guide-room-card">
            <div><span class="guide-room-lat">II. QUAESTIONES</span><span class="guide-room-jp">問いと蔵書群</span><div class="guide-room-desc">自分が立てた「問い」ごとに文献を標高順・年代順で整理し、AIによる4層探索を走らせる部屋。</div></div>
            <button class="btn btn-sm btn-ghost" data-gact="quaestiones" type="button">開く</button>
          </div>
          <div class="guide-room-card">
            <div><span class="guide-room-lat">III. SCRIPTORIUM</span><span class="guide-room-jp">写本室</span><div class="guide-room-desc">1冊を深く読む作業机。傍注・引用・BC設営・水場指定・迂回ルート・弁証問答・note用出力を担当。</div></div>
            <button class="btn btn-sm btn-ghost" data-gact="scriptorium" type="button">開く</button>
          </div>
          <div class="guide-room-card">
            <div><span class="guide-room-lat">IV. ITINERARIUM</span><span class="guide-room-jp">登攀ルート編成</span><div class="guide-room-desc">麓から山頂までの4段階学習ルートを組み、URL共有やゴーストトレイル比較を行う部屋。</div></div>
            <button class="btn btn-sm btn-ghost" data-gact="itinerarium" type="button">開く</button>
          </div>
          <div class="guide-room-card">
            <div><span class="guide-room-lat">V. TABULARIUM</span><span class="guide-room-jp">書庫管理・探索</span><div class="guide-room-desc">蔵書一覧・手動収蔵（DOI/URL自動照会）・JSONバックアップ・GitHub Gist同期などの管理室。</div></div>
            <button class="btn btn-sm btn-ghost" data-gact="tabularium" type="button">開く</button>
          </div>
        </div>`;
    }
  }

  body.querySelectorAll("[data-gact]").forEach(btn => {
    btn.onclick = () => _runGuideAction(btn.dataset.gact);
  });
}


/* === v62: SYNC HTML ROOT BACKGROUND TO ACTIVE BODY THEME (PREVENT SHORT-TAB DARK BAND) === */
function syncHtmlThemeBg() {
  try {
    const b = document.body, d = document.documentElement;
    if (!b || !d) return;
    const th = b.getAttribute("data-theme");
    if (th) d.setAttribute("data-theme", th);
    const sp = b.getAttribute("data-solar-palette");
    if (sp) d.setAttribute("data-solar-palette", sp);
    else d.removeAttribute("data-solar-palette");
    if (typeof getComputedStyle === "function") {
      const desk = getComputedStyle(b).getPropertyValue("--desk").trim();
      if (desk) d.style.backgroundColor = desk;
    }
  } catch {}
}

async function init() {
  STATE.isStandalone = Boolean(window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true);
  STATE.geminiKey = localStorage.getItem("athenaeum_gkey_v5") || "";
  STATE.geminiModel = localStorage.getItem("athenaeum_gmodel_v5") || "gemini-flash-latest";
  STATE.appearanceMode = ["manual","horologium","solar"].includes(localStorage.getItem("athenaeum_appmode_v7")) ? localStorage.getItem("athenaeum_appmode_v7") : "manual";
  try {
    const savedHoro = JSON.parse(localStorage.getItem("athenaeum_horo_v7") || "null");
    if (savedHoro && typeof savedHoro === "object") STATE.horologium = { ...STATE.horologium, ...savedHoro };
  } catch {}
  STATE.solarOverride = localStorage.getItem("athenaeum_solar_override_v7") || "";
  STATE.solarSyncStyle = localStorage.getItem("athenaeum_solar_syncstyle_v7") === "1";
  applyStyle(localStorage.getItem("athenaeum_style_v6") || "persian", false);
  applyTheme(localStorage.getItem("athenaeum_theme_v6") || "nox-persica");
  syncHtmlThemeBg();
  if (typeof MutationObserver === "function") { new MutationObserver(syncHtmlThemeBg).observe(document.body, { attributes: true, attributeFilter: ["data-theme", "data-solar-palette", "data-style"] }); }
  if (STATE.appearanceMode !== "manual") applyAppearanceBySchedule(false);
  else updateSolarBadge();
  setInterval(() => { if (STATE.appearanceMode !== "manual") applyAppearanceBySchedule(true); }, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && STATE.appearanceMode !== "manual") applyAppearanceBySchedule(true); });
  const savedView = localStorage.getItem("athenaeum_view_v6");
  applyViewMode(savedView || (window.innerWidth <= 768 ? "sp" : "pc"), false);
  STATE.quietStudy = localStorage.getItem("athenaeum_quiet_v6") === "1";
  syncQuietStudyUI();
  syncTopQuietBtnLabel();
  document.documentElement.style.setProperty("--astro-deg", `${((STATE.altitude / 2450) * 180).toFixed(1)}deg`);
  STATE.verticalText = localStorage.getItem("athenaeum_vertical_v6") === "1";
  try {
    const acts = JSON.parse(localStorage.getItem("athenaeum_activity_v6") || "[]");
    if (Array.isArray(acts)) STATE.activityDates = acts.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d));
  } catch {}

  STATE.db = await openNamedDB();
  let works = await idbGetAll(STATE.db, "works"), questions = await idbGetAll(STATE.db, "questions");
  if (!works.length || !questions.length) {
    try { const ls = JSON.parse(localStorage.getItem(LS_FALLBACK) || "null"); if (!works.length && ls?.works?.length) works = ls.works; if (!questions.length && ls?.questions?.length) questions = ls.questions; } catch {}
  }
  if (!questions.length) { questions = STARTER_QUESTIONS.map(q => ({ ...q })); await idbPutMany(STATE.db, "questions", questions); }
  if (!works.length) { works = STARTER_WORKS.map(w => structuredClone(w)); await idbPutMany(STATE.db, "works", works); }

  STATE.questions = questions; STATE.works = works.map(normalizeWork);
  STATE.selectedQId = STATE.questions[0]?.id || ""; STATE.activeWorkId = STATE.works[0]?.id || "";
  saveLS(); bindGlobalEvents(); ensureQuickSearchUi(); switchRoom("porticus");
  loadParnassusDemAsync();
  registerPwaServiceWorker();

  const handledShare = await handleIncomingShareTarget();
  if (!handledShare) {
    if (location.hash.startsWith("#route=")) await checkIncomingRouteHash();
    else if (localStorage.getItem("athenaeum_hide_guide_v1") !== "1") openFirstAscentGuide("welcome");
  }
}
init();
