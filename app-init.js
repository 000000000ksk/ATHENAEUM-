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
  $("btnGuide").onclick = openFirstAscentGuide;
  if ($("btnTopQuiet")) $("btnTopQuiet").onclick = () => {
    toggleQuietStudy();
    syncTopQuietBtnLabel();
  };
  $("btnGuidePrev").onclick = () => { if (STATE.guideStep > 0) { STATE.guideStep--; renderGuideStep(); } };
  $("btnGuideNext").onclick = () => { if (STATE.guideStep < GUIDE_STEPS.length - 1) { STATE.guideStep++; renderGuideStep(); } else closeModal("firstAscentModal"); };
  $("chkHideGuide").onchange = e => localStorage.setItem("athenaeum_hide_guide_v1", e.target.checked ? "1" : "0");

  $("mapModeBtns").querySelectorAll("[data-mmode]").forEach(b => {
    b.onclick = () => {
      STATE.mapMode = b.dataset.mmode;
      localStorage.setItem(STATE.viewMode === "sp" ? "athenaeum_mapmode_sp_v6" : "athenaeum_mapmode_v6", STATE.mapMode);
      renderPorticus();
    };
  });
  $("btnAltDown").onclick = () => setAltitude(STATE.altitude - 50, true); $("btnAltUp").onclick = () => setAltitude(STATE.altitude + 50, true);
  $("altBandTol").onchange = e => { STATE.bandTol = Number(e.target.value); STATE.porticusIndex = 0; renderPorticus(); };
  $("btnMapZoomIn").onclick = () => {
    if (typeof smoothPlanZoom === "function" && smoothPlanZoom(1.38, "planSvgWrap")) return;
    STATE.mapZoom = Math.min(4.5, Number((STATE.mapZoom * 1.38).toFixed(2))); renderPorticus();
  };
  $("btnMapZoomOut").onclick = () => {
    if (typeof smoothPlanZoom === "function" && smoothPlanZoom(1 / 1.38, "planSvgWrap")) return;
    STATE.mapZoom = Math.max(1, Number((STATE.mapZoom / 1.38).toFixed(2))); if (STATE.mapZoom<=1.01) { STATE.mapZoom=1; STATE.mapPanX=0; STATE.mapPanY=0; } renderPorticus();
  };
  $("btnMapReset").onclick = () => {
    STATE.ridgeFocus="";
    if (typeof resetPlanViewSmooth === "function" && resetPlanViewSmooth("planSvgWrap")) { renderPorticus(); return; }
    STATE.mapZoom=1; STATE.mapPanX=0; STATE.mapPanY=0; renderPorticus();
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
      onSaved: cfg => { STATE.geminiKey = cfg?.providers?.gemini?.key || ""; STATE.geminiModel = cfg?.providers?.gemini?.model || "gemini-2.5-flash"; },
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
    if (e.key === "Escape") { document.querySelectorAll(".modal.open").forEach(m => closeModal(m.id)); closeNota(); if (STATE.mapExpanded) closeMapExpand(); }
    if (STATE.room === "porticus" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) {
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

async function init() {
  STATE.isStandalone = Boolean(window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true);
  STATE.geminiKey = localStorage.getItem("athenaeum_gkey_v5") || "";
  STATE.geminiModel = (localStorage.getItem("athenaeum_gmodel_v5") || "gemini-2.5-flash").replace(/gemini-3\.5-flash-lite/i, "gemini-2.5-flash");
  STATE.appearanceMode = ["manual","horologium","solar"].includes(localStorage.getItem("athenaeum_appmode_v7")) ? localStorage.getItem("athenaeum_appmode_v7") : "manual";
  try {
    const savedHoro = JSON.parse(localStorage.getItem("athenaeum_horo_v7") || "null");
    if (savedHoro && typeof savedHoro === "object") STATE.horologium = { ...STATE.horologium, ...savedHoro };
  } catch {}
  STATE.solarOverride = localStorage.getItem("athenaeum_solar_override_v7") || "";
  STATE.solarSyncStyle = localStorage.getItem("athenaeum_solar_syncstyle_v7") === "1";
  applyStyle(localStorage.getItem("athenaeum_style_v6") || "persian", false);
  applyTheme(localStorage.getItem("athenaeum_theme_v6") || "nox-persica");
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
  saveLS(); bindGlobalEvents(); switchRoom("porticus");
  loadParnassusDemAsync();
  registerPwaServiceWorker();

  const handledShare = await handleIncomingShareTarget();
  if (!handledShare) {
    if (location.hash.startsWith("#route=")) await checkIncomingRouteHash();
    else if (localStorage.getItem("athenaeum_hide_guide_v1") !== "1") openFirstAscentGuide();
  }
}
init();
