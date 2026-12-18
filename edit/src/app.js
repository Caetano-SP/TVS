/**
 * TARGETS_VIRTU - Motor de Captura ao Vivo, Auto-Lock ArUco e Deteccao de Laser
 * Foco 100% em Camera Fisica ao Vivo, Rastreamento Inteligente de Alvos e Modo PiP.
 */

// ========================================================
// 1. Elementos da Interface (DOM)
// ========================================================
const video = document.getElementById("camera-stream");
const cameraCanvas = document.getElementById("camera-canvas");
const cameraCtx = cameraCanvas.getContext("2d", { willReadFrequently: true });

const targetCanvas = document.getElementById("calibrated-canvas");
const targetCtx = targetCanvas.getContext("2d");

const workspace = document.getElementById("workspace");

const cameraSelect = document.getElementById("camera-select");
const fpsSelect = document.getElementById("fps-select");
const resolutionSelect = document.getElementById("resolution-select");
const perfProfileSelect = null;
const perfProfileStatus = null;
const cameraZoomSlider = document.getElementById("camera-zoom-slider");
const cameraZoomVal = document.getElementById("camera-zoom-val");
const btnZoomAuto = document.getElementById("btn-zoom-auto");
const zoomPresetButtons = document.querySelectorAll(".zoom-preset-btn");
const guideCorners = {
  tl: document.getElementById("guide-corner-tl"),
  tr: document.getElementById("guide-corner-tr"),
  br: document.getElementById("guide-corner-br"),
  bl: document.getElementById("guide-corner-bl")
};
const roiCanvas = document.createElement("canvas");
const roiCtx = roiCanvas.getContext("2d", { willReadFrequently: true });
const watchdogCanvas = document.createElement("canvas");
const watchdogCtx = watchdogCanvas.getContext("2d", { willReadFrequently: true });
const lockedTargetCanvas = document.createElement("canvas");
const lockedTargetCtx = lockedTargetCanvas.getContext("2d");
const sliderThreshold = document.getElementById("slider-threshold");
const thresholdVal = document.getElementById("threshold-val");
const sliderPurity = document.getElementById("slider-purity");
const purityVal = document.getElementById("purity-val");
const sliderExposure = document.getElementById("slider-exposure");
const exposureVal = document.getElementById("exposure-val");
const btnAutoCalibrateLaser = document.getElementById("btn-auto-calibrate-laser");
const autoCalibrateStatus = document.getElementById("auto-calibrate-status");
const chkContinuousAdapt = document.getElementById("chk-continuous-adapt");
const selectAdaptSpeed = document.getElementById("select-adapt-speed");
const chkDarkZone = document.getElementById("chk-dark-zone");
const sliderDarkZoneSens = document.getElementById("slider-dark-zone-sens");
const darkZoneSensVal = document.getElementById("dark-zone-sens-val");
const btnResetLaserAdaptDefaults = document.getElementById("btn-reset-laser-adapt-defaults");
const sliderImuAccel = document.getElementById("slider-imu-accel");
const imuAccelVal = document.getElementById("imu-accel-val");
const sliderImuGyro = document.getElementById("slider-imu-gyro");
const imuGyroVal = document.getElementById("imu-gyro-val");
const sliderImuOrient = document.getElementById("slider-imu-orient");
const imuOrientVal = document.getElementById("imu-orient-val");
const btnResetImuDefaults = document.getElementById("btn-reset-imu-defaults");

const btnAuthorizeCamera = document.getElementById("btn-authorize-camera");
const cameraPermissionGate = document.getElementById("camera-permission-gate");
const cameraLiveArea = document.getElementById("camera-live-area");
const cameraErrorBanner = document.getElementById("camera-error-banner");
const cameraErrorTitle = document.getElementById("camera-error-title");
const cameraErrorMsg = document.getElementById("camera-error-msg");
const statusDot = document.getElementById("status-dot");

const btnStartArucoCalibration = document.getElementById("btn-start-aruco-calibration");
const btnRecalibrate = document.getElementById("btn-recalibrate");
const btnManualCalibrate = document.getElementById("btn-manual-calibrate");
const btnStopCamera = document.getElementById("btn-stop-camera");
const btnMasterStart = document.getElementById("btn-master-start");
const chkFlip = null;
const btnThemeQuick = document.getElementById("btn-theme-quick");
const shotsHistoryBody = document.getElementById("shots-history-body");

const badgeFps = document.getElementById("badge-fps");
const cameraFpsVal = document.getElementById("camera-fps-val");
const cameraArucoState = document.getElementById("camera-aruco-state");
const targetShotsInline = document.getElementById("target-shots-inline");
const badgeTarget = document.getElementById("badge-target");
const badgeShots = document.getElementById("badge-shots");
const badgeStatus = document.getElementById("badge-status");
const cameraResLabel = document.getElementById("camera-res-label");
const targetModelLabel = document.getElementById("target-model-label");
const targetGuide = document.getElementById("target-guide");
const guideInstruction = document.getElementById("guide-instruction");
const lockProgressContainer = document.getElementById("lock-progress-container");
const lockProgressBar = document.getElementById("lock-progress-bar");
const diagnosticsPanel = document.getElementById("diagnostics-panel");
const targetLockNotice = document.getElementById("target-lock-notice");
const targetGuardNotice = document.getElementById("target-guard-notice");
const targetOptionsDetails = document.getElementById("target-options-details");

const statTotalShots = document.getElementById("stat-total-shots");
const statSplitTime = document.getElementById("stat-split-time");
const btnExportPdfModal = document.getElementById("btn-export-pdf-modal");
const btnTargetExportPdf = document.getElementById("btn-target-export-pdf");
const pdfExportModal = document.getElementById("pdf-export-modal");
const btnPdfClose = document.getElementById("btn-pdf-close");
const btnPdfShare = document.getElementById("btn-pdf-share");
const btnPdfDownload = document.getElementById("btn-pdf-download");
const pdfExportStatus = document.getElementById("pdf-export-status");
const pdfShooterName = document.getElementById("pdf-shooter-name");
const pdfShooterDoc = document.getElementById("pdf-shooter-doc");
const pdfWeaponInfo = document.getElementById("pdf-weapon-info");
const pdfInstructorName = document.getElementById("pdf-instructor-name");
const pdfNotes = document.getElementById("pdf-notes");

const btnOpenSerialPlotter = document.getElementById("btn-open-serial-plotter");
const serialPlotterModal = document.getElementById("serial-plotter-modal");
const btnPlotterClose = document.getElementById("btn-plotter-close");
const serialPlotterCanvas = document.getElementById("serial-plotter-canvas");
const plotterStatusSubtitle = document.getElementById("plotter-status-subtitle");
const chkPlotterR = document.getElementById("chk-plotter-r");
const chkPlotterDeltaR = document.getElementById("chk-plotter-deltar");
const chkPlotterLimiar = document.getElementById("chk-plotter-limiar");
const chkPlotterPureza = document.getElementById("chk-plotter-pureza");
const chkPlotterDeltaG = document.getElementById("chk-plotter-deltag");
const btnPlotterFreeze = document.getElementById("btn-plotter-freeze");
const chkPlotterMonitor = document.getElementById("chk-plotter-monitor");
const btnPlotterClear = document.getElementById("btn-plotter-clear");
const btnPlotterExportCsv = document.getElementById("btn-plotter-export-csv");
const btnPlotterExportJson = document.getElementById("btn-plotter-export-json");
const plotterLastEvent = document.getElementById("plotter-last-event");
const plotterEventBadge = document.getElementById("plotter-event-badge");
const plotterBaselineBadge = document.getElementById("plotter-baseline-badge");
const plotterMetricsSummary = document.getElementById("plotter-metrics-summary");

// ========================================================
// 1a. Sistema de Navegacao por 4 Abas (Estilo MASTER_IPSC)
// ========================================================
function switchTab(tabClass) {
  const normalized = String(tabClass || "tab-camera");
  const tabKey = normalized.replace(/^tab-/, "");
  const fullClass = "tab-" + tabKey;

  document.body.classList.remove("tab-camera", "tab-alvo", "tab-estatisticas", "tab-ajustes");
  document.body.classList.add(fullClass);

  const allNavButtons = document.querySelectorAll(".nav-item[data-target], .nav-desktop-btn[data-target]");
  allNavButtons.forEach(btn => {
    const target = btn.getAttribute("data-target");
    btn.classList.toggle("active", target === tabKey || target === fullClass);
  });

  const allTabCards = document.querySelectorAll(".tab-card[data-tab]");
  allTabCards.forEach(card => {
    card.classList.toggle("active-tab", card.getAttribute("data-tab") === tabKey);
  });

  if (window.TargetAnalytics) {
    window.TargetAnalytics.onTabChange(fullClass);
  }
  if (fullClass === "tab-estatisticas" && shotsTableDirty) {
    renderShotsTable();
  }
  if (btnMasterStart && btnMasterStart.style.left && typeof window !== "undefined") {
    const rect = btnMasterStart.getBoundingClientRect();
    const w = btnMasterStart.offsetWidth || 68;
    const h = btnMasterStart.offsetHeight || 68;
    const nav = document.querySelector(".bottom-nav");
    const navVisible = nav && window.getComputedStyle(nav).display !== "none";
    const navH = navVisible ? (nav.getBoundingClientRect().height || nav.offsetHeight || 62) : 0;
    const maxLeft = Math.max(12, window.innerWidth - w - 12);
    const maxTop = Math.max(12, window.innerHeight - h - navH - 12);
    btnMasterStart.style.left = `${Math.min(Math.max(12, rect.left), maxLeft)}px`;
    btnMasterStart.style.top = `${Math.min(Math.max(12, rect.top), maxTop)}px`;
  }
}
window.switchTab = switchTab;

function hexToRgba(hex, alpha) {
  const clean = String(hex || "").replace("#", "");
  if (clean.length !== 6) return `rgba(169, 223, 216, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return `rgba(169, 223, 216, ${alpha})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function syncThemeUI(isDark) {
  const dark = Boolean(isDark);
  document.body.classList.toggle("dark-mode", dark);
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute("content", dark ? "#171821" : "#F4F5F9");
  }
  if (btnThemeQuick) {
    btnThemeQuick.setAttribute("aria-pressed", String(dark));
    btnThemeQuick.setAttribute("title", dark ? "Mudar para modo claro" : "Mudar para modo escuro");
    btnThemeQuick.innerHTML = dark
      ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><line x1="12" y1="2" x2="12" y2="4"></line><line x1="12" y1="20" x2="12" y2="22"></line><line x1="4.93" y1="4.93" x2="6.34" y2="6.34"></line><line x1="17.66" y1="17.66" x2="19.07" y2="19.07"></line><line x1="2" y1="12" x2="4" y2="12"></line><line x1="20" y1="12" x2="22" y2="12"></line><line x1="6.34" y1="17.66" x2="4.93" y2="19.07"></line><line x1="19.07" y1="4.93" x2="17.66" y2="6.34"></line></svg>'
      : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>';
  }
}

let shotsTableRenderedCount = 0;
let shotsTableDirty = false;

function buildShotRowHtml(s, isDark, ta, colorMeta, colorblind) {
  const zone = s.zone || "-";
  const ptsVal = typeof s.points === "number" ? s.points : null;
  let ptsText = ptsVal === null ? "--" : (ptsVal > 0 ? `+${ptsVal}` : String(ptsVal));
  if (s.penaltyReason === "COR_ERRADA") {
    ptsText = `${ptsText} (COR)`;
  } else if (s.penaltyReason === "POS_TEMPO") {
    ptsText = `${ptsText} (PÓS)`;
  }

  let expectedLabel = s.profile || "-";
  if (s.expectedColor && colorMeta && colorMeta[s.expectedColor]) {
    const m = colorMeta[s.expectedColor];
    expectedLabel = colorblind ? `${m.numLabel} (${m.label})` : m.label;
  } else if (s.stageId === "silhueta_5m") {
    expectedLabel = "Silhueta 5m";
  } else if (s.stageId === "silhueta_7m") {
    expectedLabel = "Silhueta 7m";
  }

  const totalT = typeof s.totalTime === "number" ? `${s.totalTime.toFixed(2)}s` : "--";
  let chipColor = (ta && ta.ZONE_COLORS[zone]) || "#87888C";
  if (zone === "ERR" || zone === "PÓS" || zone === "POS") {
    chipColor = "#F66B79";
  } else if (!isDark && (zone === "X" || zone === "10" || zone === "A" || zone === "C5" || zone === "T5")) {
    chipColor = "#008572";
  }
  const chipStyle = `background-color:${hexToRgba(chipColor, 0.14)};border:1px solid ${hexToRgba(chipColor, 0.38)};color:${chipColor};`;
  return `<tr>
        <td>#${s.id}</td>
        <td>${expectedLabel}</td>
        <td><span class="zone-chip" style="${chipStyle}">${zone}</span></td>
        <td>${ptsText}</td>
        <td>${s.split}s</td>
        <td>${totalT}</td>
      </tr>`;
}

function renderShotsTable(newShot = null) {
  if (!shotsHistoryBody) return;
  if (!state.shots || state.shots.length === 0) {
    shotsTableRenderedCount = 0;
    shotsTableDirty = false;
    shotsHistoryBody.innerHTML = '<tr><td colspan="6" class="empty-row">Nenhum disparo registrado</td></tr>';
    return;
  }

  const isStatsTabVisible = typeof document === "undefined" || !document.body || document.body.classList.contains("tab-estatisticas");
  if (!isStatsTabVisible && newShot) {
    shotsTableDirty = true;
    return;
  }

  const isDark = document.body.classList.contains("dark-mode");
  const ta = window.TargetAnalytics;
  const colorMeta = ta && ta.FOUR_COLORS_META;
  const colorblind = Boolean(ta && ta.getExamState && ta.getExamState().colorblindMode);

  if (newShot && state.shots.length === shotsTableRenderedCount + 1 && !shotsTableDirty) {
    const rowHtml = buildShotRowHtml(newShot, isDark, ta, colorMeta, colorblind);
    if (shotsTableRenderedCount === 0) {
      shotsHistoryBody.innerHTML = rowHtml;
    } else if (typeof shotsHistoryBody.insertAdjacentHTML === "function") {
      shotsHistoryBody.insertAdjacentHTML("afterbegin", rowHtml);
    } else {
      shotsHistoryBody.innerHTML = rowHtml + shotsHistoryBody.innerHTML;
    }
    shotsTableRenderedCount = state.shots.length;
    shotsTableDirty = false;
    return;
  }

  const rows = [];
  for (let i = state.shots.length - 1; i >= 0; i--) {
    rows.push(buildShotRowHtml(state.shots[i], isDark, ta, colorMeta, colorblind));
  }
  shotsHistoryBody.innerHTML = rows.join("");
  shotsTableRenderedCount = state.shots.length;
  shotsTableDirty = false;
}

// ========================================================
// 1b. Web Workers para Performance
// ========================================================
let arucoWorker = null;
let laserWorker = null;
let workersSupported = false;

function ensureMainThreadArucoDetector() {
  if (!state.arucoDetector && typeof ArUcoUniversalDetector !== "undefined") {
    state.arucoDetector = new ArUcoUniversalDetector();
  }
  return state.arucoDetector;
}

function initWorkers() {
  if (typeof Worker === "undefined") {
    console.warn("Web Workers não suportados, rodando no main thread");
    ensureMainThreadArucoDetector();
    return;
  }

  try {
    // Classic workers (not modules) since we use importScripts
    // Paths relative to the page origin (index.html is at /)
    arucoWorker = new Worker("workers/aruco-worker.js");
    laserWorker = new Worker("workers/laser-worker.js");

    arucoWorker.onmessage = handleArucoResult;
    arucoWorker.onerror = function(err) {
      console.warn("Erro no arucoWorker, fazendo fallback para main thread:", err);
      state.arucoWorkerBusy = false;
      workersSupported = false;
      ensureMainThreadArucoDetector();
    };

    laserWorker.onmessage = handleLaserResult;
    laserWorker.onerror = function(err) {
      console.warn("Erro no laserWorker, fazendo fallback para main thread:", err);
      if (state.ispLockTimerId) {
    clearTimeout(state.ispLockTimerId);
    state.ispLockTimerId = null;
  }
  if (state.ispVerifyTimerId) {
    clearTimeout(state.ispVerifyTimerId);
    state.ispVerifyTimerId = null;
  }
  state.laserWorkerBusy = false;
    if (state.frameBudget && state.frameBudget.videoFrames) {
      state.frameBudget.videoFrames.lastPresentedFrames = null;
    }
    };

    workersSupported = true;
    console.log("Web Workers inicializados com sucesso");
  } catch (e) {
    console.warn("Falha ao inicializar workers, rodando no main thread:", e);
    workersSupported = false;
    ensureMainThreadArucoDetector();
  }
}

function perfNowMs() {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

function invalidatePendingArucoRequests() {
  state.arucoMinValidRequestId = (state.arucoRequestSeq || 0) + 1;
  state.opticalWatchdogPending = false;
}

function recordArucoPerfMetrics(perf, roundTripMs, mode) {
  if (!state.arucoPerf) return;
  const p = state.arucoPerf;
  if (mode === "watchdog") {
    p.watchdogWorkerLastMs = perf && typeof perf.workerTotalMs === "number" ? +perf.workerTotalMs.toFixed(2) : 0;
    p.watchdogLastMs = +(roundTripMs || (perf && perf.workerTotalMs) || 0).toFixed(2);
    if (typeof recordFrameBudgetMetric === "function") {
      recordFrameBudgetMetric("watchdogMs", p.watchdogLastMs);
    }
    return;
  }
  if (perf) {
    if (typeof perf.detectMs === "number") p.lastWorkerDetectMs = +perf.detectMs.toFixed(2);
    if (typeof perf.identifyMs === "number") p.lastWorkerIdentifyMs = +perf.identifyMs.toFixed(2);
    if (typeof perf.workerTotalMs === "number") p.lastWorkerTotalMs = +perf.workerTotalMs.toFixed(2);
  }
  if (typeof roundTripMs === "number" && Number.isFinite(roundTripMs)) {
    p.lastRoundTripMs = +roundTripMs.toFixed(2);
    p.samples = (p.samples || 0) + 1;
    p.avgRoundTripMs = p.samples === 1
      ? p.lastRoundTripMs
      : +(p.avgRoundTripMs * 0.75 + p.lastRoundTripMs * 0.25).toFixed(2);
  }
}

function handleArucoResult(e) {
  const { type, payload } = e.data || {};
  const requestId = Number(payload && payload.requestId) || 0;
  const mode = (payload && payload.mode) || (state.isTargetLocked ? "watchdog" : "calibration");

  if (!requestId || !state.arucoInFlightId || requestId === state.arucoInFlightId) {
    state.arucoWorkerBusy = false;
    state.arucoInFlightId = 0;
  }

  const sentAt = (payload && payload.sentAt) || state.arucoInFlightAt || 0;
  const roundTripMs = sentAt > 0 ? Math.max(0, perfNowMs() - sentAt) : 0;
  recordArucoPerfMetrics(payload && payload.perf, roundTripMs, mode);

  if (requestId && state.arucoMinValidRequestId && requestId < state.arucoMinValidRequestId) {
    if (state.arucoPerf) state.arucoPerf.staleDiscarded = (state.arucoPerf.staleDiscarded || 0) + 1;
    return;
  }

  if (state.isTargetLocked) {
    if (mode === "watchdog" && state.opticalWatchdogPending && type === "detect-result") {
      state.opticalWatchdogPending = false;
      evaluateOpticalDrift((payload && payload.corners) || null, {
        isAtlas: Boolean(payload && payload.isAtlas)
      });
    }
    return;
  }
  if (mode === "watchdog" || state.manualCalibrationMode || !state.arucoCalibrationArmed) return;
  if (type === "detect-result") {
    state.detectedMarkers = payload.markers || [];
    state.markerCache = new Map(payload.markerCache || []);
    processTargetCorners(state.detectedMarkers, payload.corners || null, payload.rawCount ?? state.detectedMarkers.length);
  } else if (type === "identify-result") {
    if (payload.corners) {
      state.targetCorners = payload.corners;
      checkAutoLock();
    }
  }
}

function isLaserArmedByRound() {
  const analytics = window.TargetAnalytics;
  if (!analytics || typeof analytics.getState !== "function") {
    return false;
  }
  const roundState = analytics.getState()?.roundState;
  const inputBlocked = typeof analytics.isInputBlocked === "function" && analytics.isInputBlocked();
  return roundState === "running" && !inputBlocked;
}

function emitPlotterExternalEvent(eventType, reason, nowMs = perfNowMs()) {
  if (typeof recordPerfEvent === "function") {
    recordPerfEvent(eventType, reason);
  }
  if (!state.laserPlotterOpen) return;
  if (typeof window !== "undefined" && window.LaserPlotter && typeof window.LaserPlotter.recordExternalEvent === "function") {
    window.LaserPlotter.recordExternalEvent(eventType, reason, nowMs);
  }
}

function resetLaserBackground(signalReanchor = true) {
  state.laserBgBuffer = null;
  state.laserAdapt = null;
  state.laserWasActive = false;
  try {
    laserWorker?.postMessage({ type: "reset-bg" });
  } catch (_) {}
  if (signalReanchor) {
    emitPlotterExternalEvent("BLOCKED", "REANCHOR", perfNowMs());
  }
}

function handleLaserResult(e) {
  if (state.ispLockTimerId) {
    clearTimeout(state.ispLockTimerId);
    state.ispLockTimerId = null;
  }
  if (state.ispVerifyTimerId) {
    clearTimeout(state.ispVerifyTimerId);
    state.ispVerifyTimerId = null;
  }
  state.laserWorkerBusy = false;
  const { type, payload } = e.data || {};
  if (payload && payload.offscreenUnsupported) {
    state.offscreenLaserFallback = true;
    return;
  }
  if (payload && payload.droppedStale) {
    return;
  }
  if (payload && typeof payload.workerMs === "number" && typeof recordFrameBudgetMetric === "function") {
    recordFrameBudgetMetric("laserWorkerMs", payload.workerMs);
  }
  const armedByRound = isLaserArmedByRound();
  const monitorOnly = !armedByRound && Boolean(state.laserPlotterOpen && state.laserPlotterMonitor);
  if (state.laserDetectionPaused || state.awaitingWatchdogResume || state.appBackgroundPaused || state.isAutoRecalibrating || (!armedByRound && !monitorOnly)) {
    return;
  }
  if (typeof recordPerfEvent === "function" && payload) {
    if (payload.rejectReason) {
      recordPerfEvent("BLOCKED", payload.rejectReason);
      if (payload.rejectReason === "SHIFT" && state.isTargetLocked) {
        state.opticalWatchdogForceNext = true;
        state.opticalWatchdogLastCheck = 0;
      }
    } else if (monitorOnly && payload.hit) {
      recordPerfEvent("HIT", payload.triggerRule || "MONITOR");
    }
  }
  if (state.laserPlotterOpen && payload && payload.telemetry &&
      typeof window !== "undefined" && window.LaserPlotter && typeof window.LaserPlotter.pushTelemetry === "function") {
    window.LaserPlotter.pushTelemetry(payload.telemetry, performance.now());
  }
  if (armedByRound && type === "detect-result" && payload.hit) {
    registrarDisparo(payload.camX, payload.camY, performance.now());
  }
}

// ========================================================
// 2. Estado Global da Aplicacao
// ========================================================
const state = {
  isStreaming: false,
  isFlipped: false,
  currentStream: null,
  activeDeviceId: null,

  // Perfil e Métricas de Video (Padrao universal: 15 FPS + VGA 640x480)
  targetFps: parseInt(fpsSelect?.value, 10) || 15,
  resolutionKey: resolutionSelect?.value || "640x480",
  hwFrameRate: 0,
  zoomLevel: 1.0,
  hwZoom: 1.0,
  digitalZoom: 1.0,
  maxHwZoom: 1.0,
  maxEffectiveZoom: 4.0,
  autoZoomEnabled: true,
  autoZoom: {
    enabled: true,
    phase: "idle", // "idle" | "exploring" | "framing" | "settled"
    lastAdjustAt: 0,
    settleMs: 380,
    stepCount: 0,
    maxSteps: 6,
    exploreSequence: [1.0, 1.5, 2.0, 2.6, 3.2, 4.0],
    exploreIndex: 0,
    noMarkerSince: 0,
    backedOutToOne: false,
    lastReason: ""
  },
  lastFrameTime: performance.now(),
  frameCount: 0,
  currentFps: 0,
  lastProcessedVideoTime: -1,
  lastRenderTimestamp: 0,
  videoFrameCallbackId: null,
  arucoWorkerBusy: false,
  arucoRequestSeq: 0,
  arucoInFlightId: 0,
  arucoInFlightAt: 0,
  arucoMinValidRequestId: 1,
  laserWorkerBusy: false,
  lockedTargetCacheValid: false,

  // Motor ArUco (instanciado sob demanda apenas se workers falharem/indisponiveis) e Homografia 2D
  arucoDetector: null,
  lastArucoCheckTime: 0,
  arucoIntervalMs: 80, // Busca ArUco ate ~12 FPS sem perder ciclo em 15 FPS
  detectedMarkers: [],
  markerCache: new Map(), // Persistencia temporal de marcadores contra oscilacao de frames
  markerCacheTtlMs: 380,
  homographyMatrix: null,
  targetCorners: null, // { tl, tr, br, bl, outerCorners }

  // Auto-Lock Agil (350ms com tolerancia ao tremor do Zoom e perda de 1 frame)
  arucoCalibrationArmed: false,
  isTargetLocked: false,
  autoLockStartTime: 0,
  autoLockLastValidAt: 0,
  autoLockGraceMs: 240,
  autoLockDurationMs: 350,
  lastTargetCenter: null,
  arucoPerf: {
    lastCaptureMs: 0,
    lastBufferPrepMs: 0,
    lastWorkerDetectMs: 0,
    lastWorkerIdentifyMs: 0,
    lastWorkerTotalMs: 0,
    lastRoundTripMs: 0,
    avgRoundTripMs: 0,
    samples: 0,
    droppedBusy: 0,
    staleDiscarded: 0,
    lockStartAt: 0,
    lastLockLatencyMs: 0,
    watchdogWorkerLastMs: 0,
    watchdogLastMs: 0,
    watchdogDroppedBusy: 0
  },

  // Protecao contra Descalibracao (IMU + Watchdog Optico)
  laserDetectionPaused: false,
  isAutoRecalibrating: false,
  pendingPostMotionRecalibration: false,
  pendingRecalibReason: null,
  autoStartAfterRecalib: false,
  imuAnchor: null,
  imuLatestOrientation: null,
  imuMonitoringActive: false,
  imuHasData: false,
  imuGravity: { x: 0, y: 0, z: 0, initialized: false },
  imuMotionStreak: 0,
  imuFilteredAccel: 0,
  imuFilteredRot: 0,
  imuFilterInitialized: false,
  imuConfirmWindowStart: 0,
  imuConfirmHits: 0,
  imuStableSince: 0,
  imuMicroTremorPaused: false,
  imuMicroTremorTimerId: null,
  imuMicroTremorLastAt: 0,
  ispLockTimerId: null,
  ispVerifyTimerId: null,
  imuConfig: {
    accelThreshold: sliderImuAccel ? (parseFloat(sliderImuAccel.value) || 0.7) : 0.7,
    gyroThreshold: sliderImuGyro ? (parseFloat(sliderImuGyro.value) || 6.0) : 6.0,
    orientThreshold: sliderImuOrient ? (parseFloat(sliderImuOrient.value) || 1.5) : 1.5
  },
  opticalWatchdogLastCheck: 0,
  opticalWatchdogIntervalMs: 800,
  opticalWatchdogEffectiveIntervalMs: 800,
  opticalWatchdogForceNext: false,
  opticalWatchdogLastValidAt: 0,
  opticalWatchdogDriftStreak: 0,
  opticalWatchdogPending: false,
  opticalWatchdogAtlasFailStreak: 0,
  opticalWatchdogAtlasFallback: false,
  opticalWatchdogLastMode: "idle",
  opticalWatchdogLastAtlasSize: null,
  opticalWatchdogAtlasChecks: 0,
  opticalWatchdogFullChecks: 0,
  arucoLossPaused: false,
  arucoLossStreak: 0,
  autoRecalibTimeoutId: null,
  stabilityMonitorId: null,

  // Calibracao Manual por Toque
  manualCalibrationMode: false,
  manualPoints: [],

  // Modo de Visualizacao: "pip", "target", "camera"
  viewMode: "pip",
  prevViewMode: "pip",
  isTransitioning: false,

  // Parametros Exclusivos de Laser Vermelho (650nm) e Filtro Anti-Lampada
  threshold: parseInt(sliderThreshold?.value, 10) || 210,
  colorPurity: parseInt(sliderPurity?.value, 10) || 38,
  exposureDimming: sliderExposure ? (parseInt(sliderExposure.value, 10) || 0) : 0,
  laserAdaptConfig: {
    continuousAdaptEnabled: chkContinuousAdapt ? Boolean(chkContinuousAdapt.checked) : true,
    adaptSpeed: selectAdaptSpeed?.value || "normal",
    darkZoneEnabled: chkDarkZone ? Boolean(chkDarkZone.checked) : true,
    darkZoneSensitivity: sliderDarkZoneSens ? (parseInt(sliderDarkZoneSens.value, 10) || 50) : 50
  },
  laserAdapt: null,
  laserTelemetryEnabled: false,
  laserPlotterOpen: false,
  laserPlotterMonitor: false,
  laserPlotterFrozen: false,
  minHumanSplitMs: 110, // Piso fisiologico minimo (preserva cadencias rapidas de 150ms-220ms+)
  cooldownMs: 110, // Cooldown alinhado ao piso fisiologico minimo
  burstGuardTimerId: null,
  lastShotTimestamp: 0,
  laserWarmupUntil: 0,
  laserWasActive: false,
  lastLaserTriggerX: -9999,
  lastLaserTriggerY: -9999,
  lastLaserCheckTime: 0,
  laserIntervalMs: 16,
  laserDetectionZone: null,

  // Serie de Disparos
  shots: [],

  // Dimensoes do Alvo Retificado Canônico
  targetWidth: 600,
  targetHeight: 800,

  // Identificacao multi-usuario e presenca leve no servidor local
  userId: null,
  userName: "Atirador 1",
  activeUsersCount: 1,
  activeUsers: [],
  serverOnline: false,
  heartbeatTimerId: null,
  heartbeatDebounceId: null,
  heartbeatFailStreak: 0,
  heartbeatIntervalMs: 20000,

  // Ciclo de vida Mobile / Perfis / Offscreen (Fase 6)
  appBackgroundPaused: false,
  wasStreamingBeforeBackground: false,
  awaitingWatchdogResume: false,
  cameraRecoveryInFlight: false,
  autoPerfEvalStartAt: 0,
  autoPerfResolvedProfile: null,
  laserOffscreenSeq: 0,
  lastDispatchedLaserSeq: 0,
  lastDispatchedLaserFrameTs: 0,
  offscreenLaserFallback: false,

  // Ficha da camera, Feature Flags e Frame Budget (Fase 0)
  cameraCapabilities: {
    width: 0,
    height: 0,
    canvasWidth: 0,
    canvasHeight: 0,
    frameRate: 0,
    exposureMode: "unknown",
    whiteBalanceMode: "unknown",
    focusMode: "unknown",
    resizeMode: "unknown",
    exposureTime: null,
    iso: null,
    colorTemperature: null,
    focusDistance: null,
    aeLock: "AUTO",
    updatedAt: null
  },
  perfFlags: null,
  frameBudget: null,
  lastVideoFrameMeta: null,

  // Session persistence
  sessionId: null
};

// ========================================================
// 2b. Armazenamento Volatil em RAM (Descarte ao fechar/recarregar)
// ========================================================
const STORAGE_KEY = "targets_virtu_session";

function clearVolatileStorage() {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem("targets_virtu_rounds_v1");
    }
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.clear();
    }
  } catch (e) {}
}

function loadSession() {
  clearVolatileStorage();
  state.shots = [];
  state.sessionId = typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `sess_${Date.now()}`;
}

function saveSession() {
  // Persistencia desativada: dados mantidos apenas em memoria durante a sessao
  clearVolatileStorage();
}

const LASER_ADAPT_STORAGE_KEY = "targets_virtu_laser_adapt_v1";
const DEFAULT_LASER_ADAPT_CONFIG = {
  continuousAdaptEnabled: true,
  adaptSpeed: "normal",
  darkZoneEnabled: true,
  darkZoneSensitivity: 50
};

function sanitizeLaserAdaptConfig(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const speed = src.adaptSpeed === "slow" || src.adaptSpeed === "fast" ? src.adaptSpeed : "normal";
  const sensRaw = Number(src.darkZoneSensitivity);
  const sens = Number.isFinite(sensRaw) ? Math.max(0, Math.min(100, Math.round(sensRaw))) : DEFAULT_LASER_ADAPT_CONFIG.darkZoneSensitivity;
  return {
    continuousAdaptEnabled: src.continuousAdaptEnabled !== false,
    adaptSpeed: speed,
    darkZoneEnabled: src.darkZoneEnabled !== false,
    darkZoneSensitivity: sens
  };
}

function loadLaserAdaptConfig() {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(LASER_ADAPT_STORAGE_KEY);
      if (raw) {
        state.laserAdaptConfig = sanitizeLaserAdaptConfig(JSON.parse(raw));
        return state.laserAdaptConfig;
      }
    }
  } catch (_) {}
  state.laserAdaptConfig = { ...DEFAULT_LASER_ADAPT_CONFIG };
  return state.laserAdaptConfig;
}

function saveLaserAdaptConfig() {
  state.laserAdaptConfig = sanitizeLaserAdaptConfig(state.laserAdaptConfig);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(LASER_ADAPT_STORAGE_KEY, JSON.stringify(state.laserAdaptConfig));
    }
  } catch (_) {}
}

function syncLaserAdaptConfigUI() {
  const cfg = sanitizeLaserAdaptConfig(state.laserAdaptConfig);
  state.laserAdaptConfig = cfg;
  if (chkContinuousAdapt) chkContinuousAdapt.checked = cfg.continuousAdaptEnabled;
  if (selectAdaptSpeed) {
    selectAdaptSpeed.value = cfg.adaptSpeed;
    selectAdaptSpeed.disabled = !cfg.continuousAdaptEnabled;
  }
  if (chkDarkZone) chkDarkZone.checked = cfg.darkZoneEnabled;
  if (sliderDarkZoneSens) {
    sliderDarkZoneSens.value = String(cfg.darkZoneSensitivity);
    sliderDarkZoneSens.disabled = !cfg.darkZoneEnabled;
  }
  if (darkZoneSensVal) darkZoneSensVal.textContent = `${cfg.darkZoneSensitivity}%`;
}

// ========================================================
// 2c. Feature Flags, Frame Budget e Ficha da Camera (Fase 0)
// ========================================================
const PERF_FLAGS_STORAGE_KEY = "targets_virtu_perf_flags_v6";
const DEFAULT_PERF_FLAGS = {
  // Fase 2
  capCameraCanvas: true,
  procMaxSide: 640,
  cropAndScale: true,
  relativeShiftThreshold: true,
  // Fase 3
  safeIspLock: true,
  dtNormalizedEma: true,
  aeAutoProfile: true,
  imuConfirmFilter: true,
  // Fase 4
  adaptiveWatchdog: true,
  atlasWatchdog: true,
  // Fase 5
  laserWorkerOpt: true,
  // Fase 6
  offscreenLaserWorker: false,
  perfProfile: "auto"
};

const PERF_PROFILES_CONFIG = {
  eco: { label: "Eco", targetFps: 15, procMaxSide: 480, watchdogMaxMs: 1600, plotterHz: 10 },
  balanced: { label: "Balanceado", targetFps: 15, procMaxSide: 640, watchdogMaxMs: 1600, plotterHz: 15 },
  high: { label: "Alta Cadência", targetFps: 30, procMaxSide: 960, watchdogMaxMs: 1200, plotterHz: 15 }
};

function getResolvedPerfProfileKey() {
  const flags = state.perfFlags || loadPerfFlags();
  const requested = flags.perfProfile || "auto";
  if (requested === "baseline") return "balanced";
  if (requested === "auto") {
    return state.autoPerfResolvedProfile || "balanced";
  }
  return PERF_PROFILES_CONFIG[requested] ? requested : "balanced";
}

function getResolvedPerfProfileConfig() {
  return PERF_PROFILES_CONFIG[getResolvedPerfProfileKey()] || PERF_PROFILES_CONFIG.balanced;
}

function syncPerfProfileUI() {
  const flags = state.perfFlags || loadPerfFlags();
  const requested = flags.perfProfile || "auto";
  if (typeof perfProfileSelect !== "undefined" && perfProfileSelect) {
    if (Array.from(perfProfileSelect.options || []).some((opt) => opt.value === requested)) {
      perfProfileSelect.value = requested;
    }
  }
  if (typeof perfProfileStatus !== "undefined" && perfProfileStatus) {
    const resolvedKey = getResolvedPerfProfileKey();
    const cfg = PERF_PROFILES_CONFIG[resolvedKey] || PERF_PROFILES_CONFIG.balanced;
    if (requested === "auto") {
      perfProfileStatus.textContent = state.autoPerfResolvedProfile
        ? `Automático → ${cfg.label} (${cfg.procMaxSide}px · Watchdog ≤${cfg.watchdogMaxMs}ms · Plotter ${cfg.plotterHz}Hz)`
        : "Automático: medindo frameBudget nos primeiros 10s (inicia em Balanceado 640px).";
    } else if (resolvedKey === "eco") {
      perfProfileStatus.textContent = "Eco ativo (480px · 15 FPS · Plotter 10Hz). Atenção: valide na Dark Zone.";
    } else {
      perfProfileStatus.textContent = `${cfg.label} ativo (${cfg.targetFps} FPS · ${cfg.procMaxSide}px · Plotter ${cfg.plotterHz}Hz).`;
    }
  }
}

function applyPerfProfile(profileKey, options = null) {
  const opts = options || {};
  if (!state.perfFlags) loadPerfFlags();
  const requested = (profileKey === "auto" || PERF_PROFILES_CONFIG[profileKey] || profileKey === "baseline")
    ? profileKey
    : "auto";
  const resolvedKey = requested === "auto"
    ? (opts.resolvedKey || state.autoPerfResolvedProfile || "balanced")
    : (PERF_PROFILES_CONFIG[requested] ? requested : "balanced");
  const cfg = PERF_PROFILES_CONFIG[resolvedKey] || PERF_PROFILES_CONFIG.balanced;

  state.perfFlags = sanitizePerfFlags({
    ...state.perfFlags,
    perfProfile: requested,
    procMaxSide: cfg.procMaxSide
  });
  if (!opts.skipSave) {
    savePerfFlags();
  }
  if (requested !== "auto") {
    state.autoPerfResolvedProfile = null;
  } else {
    if (opts.resolvedKey) {
      state.autoPerfResolvedProfile = opts.resolvedKey;
    } else if (!opts.preserveEvalTimer) {
      state.autoPerfResolvedProfile = null;
      state.autoPerfEvalStartAt = perfNowMs();
    }
  }

  if (typeof window !== "undefined" && window.LaserPlotter && typeof window.LaserPlotter.setDrawHz === "function") {
    window.LaserPlotter.setDrawHz(cfg.plotterHz);
  }
  if (!state.isTargetLocked && state.isStreaming && typeof syncCameraCanvasDimensions === "function") {
    syncCameraCanvasDimensions(typeof getDesiredResolution === "function" ? getDesiredResolution() : { width: 640, height: 480 });
  }
  if (!opts.skipFpsChange && (requested !== "auto" || opts.resolvedKey)) {
    const desiredFps = cfg.targetFps;
    if (desiredFps && desiredFps !== state.targetFps && (!state.isTargetLocked || !opts.isAuto)) {
      if (typeof fpsSelect !== "undefined" && fpsSelect) {
        fpsSelect.value = String(desiredFps);
      }
      if (typeof applyCameraFpsProfile === "function") {
        applyCameraFpsProfile(desiredFps);
      }
    }
  }
  syncPerfProfileUI();
  return { requested, resolved: resolvedKey, config: { ...cfg } };
}

function evaluateAutoPerfProfile(now = perfNowMs()) {
  const flags = state.perfFlags || loadPerfFlags();
  if (flags.perfProfile !== "auto" || state.autoPerfResolvedProfile) return null;
  if (!state.autoPerfEvalStartAt) {
    state.autoPerfEvalStartAt = now;
    return null;
  }
  if ((now - state.autoPerfEvalStartAt) < 10000) return null;

  const fb = typeof ensureFrameBudgetState === "function" ? ensureFrameBudgetState() : state.frameBudget;
  const metrics = fb && fb.metrics ? fb.metrics : {};
  const capSummary = typeof computeSlotSummary === "function" ? computeSlotSummary(metrics.captureMs) : { avg: 0, samples: 0 };
  const lwSummary = typeof computeSlotSummary === "function" ? computeSlotSummary(metrics.laserWorkerMs) : { avg: 0, samples: 0 };
  const drawSummary = typeof computeSlotSummary === "function" ? computeSlotSummary(metrics.drawMs) : { avg: 0, samples: 0 };
  if ((capSummary.samples || 0) < 15 && (drawSummary.samples || 0) < 15) return null;

  const vf = fb && fb.videoFrames ? fb.videoFrames : { presentedTotal: 0, droppedTotal: 0 };
  const totalFrames = (vf.presentedTotal || 0) + (vf.droppedTotal || 0);
  const dropPct = totalFrames > 0 ? ((vf.droppedTotal || 0) / totalFrames) * 100 : 0;
  const avgFrameCostMs = (drawSummary.avg || 0) + (capSummary.avg || 0) + (lwSummary.avg || 0);
  const curFps = state.currentFps || 0;
  const targetFps = state.targetFps || 15;

  let chosen = "balanced";
  if (dropPct > 8 || avgFrameCostMs > 30 || (curFps > 0 && curFps < Math.max(10, targetFps * 0.72))) {
    chosen = "eco";
  } else if (avgFrameCostMs <= 12 && dropPct <= 2 && (state.hwFrameRate === 0 || state.hwFrameRate >= 28)) {
    chosen = "high";
  }

  applyPerfProfile("auto", { resolvedKey: chosen, isAuto: true, skipSave: true });
  return chosen;
}

function sanitizePerfFlags(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const maxSideRaw = Number(src.procMaxSide);
  const procMaxSide = Number.isFinite(maxSideRaw)
    ? Math.max(320, Math.min(1920, Math.round(maxSideRaw)))
    : DEFAULT_PERF_FLAGS.procMaxSide;
  const allowedProfiles = ["baseline", "auto", "eco", "balanced", "high"];
  const perfProfile = allowedProfiles.includes(src.perfProfile)
    ? src.perfProfile
    : DEFAULT_PERF_FLAGS.perfProfile;

  return {
    capCameraCanvas: Boolean(src.capCameraCanvas),
    procMaxSide,
    cropAndScale: Boolean(src.cropAndScale),
    relativeShiftThreshold: Boolean(src.relativeShiftThreshold),
    safeIspLock: Boolean(src.safeIspLock),
    dtNormalizedEma: Boolean(src.dtNormalizedEma),
    aeAutoProfile: Boolean(src.aeAutoProfile),
    imuConfirmFilter: Boolean(src.imuConfirmFilter),
    adaptiveWatchdog: Boolean(src.adaptiveWatchdog),
    atlasWatchdog: Boolean(src.atlasWatchdog),
    laserWorkerOpt: Boolean(src.laserWorkerOpt),
    offscreenLaserWorker: Boolean(src.offscreenLaserWorker),
    perfProfile
  };
}

function loadPerfFlags() {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(PERF_FLAGS_STORAGE_KEY);
      if (raw) {
        state.perfFlags = sanitizePerfFlags(JSON.parse(raw));
        return state.perfFlags;
      }
    }
  } catch (_) {}
  state.perfFlags = { ...DEFAULT_PERF_FLAGS };
  return state.perfFlags;
}

function savePerfFlags() {
  state.perfFlags = sanitizePerfFlags(state.perfFlags);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(PERF_FLAGS_STORAGE_KEY, JSON.stringify(state.perfFlags));
    }
  } catch (_) {}
}

function setPerfFlag(key, value) {
  if (!state.perfFlags) loadPerfFlags();
  if (!Object.prototype.hasOwnProperty.call(DEFAULT_PERF_FLAGS, key)) {
    return { ...state.perfFlags };
  }
  state.perfFlags = sanitizePerfFlags({ ...state.perfFlags, [key]: value });
  savePerfFlags();
  return { ...state.perfFlags };
}

function resetPerfFlags() {
  state.perfFlags = { ...DEFAULT_PERF_FLAGS };
  savePerfFlags();
  return { ...state.perfFlags };
}

const FRAME_BUDGET_CAPACITY = 120;
const FRAME_BUDGET_METRICS = ["drawMs", "captureMs", "laserWorkerMs", "watchdogMs", "chronoUiMs"];
const _frameBudgetSortScratch = new Array(FRAME_BUDGET_CAPACITY);

function createFrameBudgetSlot() {
  return {
    samples: new Float32Array(FRAME_BUDGET_CAPACITY),
    head: 0,
    count: 0,
    ema: 0,
    last: 0,
    max: 0
  };
}

function createPerfEventsBucket(nowMs = perfNowMs()) {
  return {
    startedAt: nowMs,
    hits: 0,
    blocks: {
      SHIFT: 0,
      PROP: 0,
      CONT: 0,
      DARK_1PX: 0,
      IMU: 0,
      REANCHOR: 0,
      COOL: 0,
      BURST_GUARD: 0,
      OPTICAL_DRIFT: 0,
      OTHER: 0
    }
  };
}

function createFrameBudgetState() {
  const metrics = {};
  for (let i = 0; i < FRAME_BUDGET_METRICS.length; i++) {
    metrics[FRAME_BUDGET_METRICS[i]] = createFrameBudgetSlot();
  }
  return {
    metrics,
    videoFrames: {
      presentedTotal: 0,
      droppedTotal: 0,
      lastPresentedFrames: null
    },
    events: createPerfEventsBucket(perfNowMs())
  };
}

function ensureFrameBudgetState() {
  if (!state.frameBudget || !state.frameBudget.metrics) {
    state.frameBudget = createFrameBudgetState();
  }
  return state.frameBudget;
}

function recordFrameBudgetMetric(metricName, valueMs) {
  const val = Number(valueMs);
  if (!Number.isFinite(val) || val < 0) return;
  const fb = ensureFrameBudgetState();
  const slot = fb.metrics[metricName];
  if (!slot) return;

  slot.samples[slot.head] = val;
  slot.head = (slot.head + 1) % FRAME_BUDGET_CAPACITY;
  if (slot.count < FRAME_BUDGET_CAPACITY) {
    slot.count++;
  }
  slot.ema = slot.count === 1 ? val : (slot.ema * 0.9 + val * 0.1);
  slot.last = val;
  if (val > slot.max) slot.max = val;
}

function computeSlotSummary(slot) {
  if (!slot || slot.count === 0) {
    return { last: 0, avg: 0, ema: 0, p95: 0, max: 0, samples: 0 };
  }
  const n = slot.count;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = slot.samples[i];
    _frameBudgetSortScratch[i] = v;
    sum += v;
  }
  const sorted = _frameBudgetSortScratch.slice(0, n).sort((a, b) => a - b);
  const p95Idx = Math.min(n - 1, Math.max(0, Math.ceil(0.95 * n) - 1));
  return {
    last: +slot.last.toFixed(3),
    avg: +(sum / n).toFixed(3),
    ema: +slot.ema.toFixed(3),
    p95: +sorted[p95Idx].toFixed(3),
    max: +slot.max.toFixed(3),
    samples: n
  };
}

function recordPerfEvent(eventType, reason) {
  const fb = ensureFrameBudgetState();
  const ev = fb.events;
  if (!ev.startedAt) ev.startedAt = perfNowMs();
  if (eventType === "HIT") {
    ev.hits++;
    return;
  }
  const raw = String(reason || "OTHER").toUpperCase();
  const key = raw === "COOLDOWN" ? "COOL" : raw;
  if (Object.prototype.hasOwnProperty.call(ev.blocks, key)) {
    ev.blocks[key]++;
  } else {
    ev.blocks.OTHER++;
  }
}

function getFrameBudgetStats() {
  const fb = ensureFrameBudgetState();
  const nowMs = perfNowMs();
  const elapsedMs = Math.max(0, nowMs - (fb.events.startedAt || nowMs));
  const durationSec = +(elapsedMs / 1000).toFixed(2);
  const minutes = elapsedMs / 60000;
  const toPerMin = (cnt) => (minutes >= (1 / 60) ? +(cnt / minutes).toFixed(2) : 0);

  const metricsSummary = {};
  for (let i = 0; i < FRAME_BUDGET_METRICS.length; i++) {
    const k = FRAME_BUDGET_METRICS[i];
    metricsSummary[k] = computeSlotSummary(fb.metrics[k]);
  }

  const vf = fb.videoFrames;
  const totalObserved = vf.presentedTotal + vf.droppedTotal;
  const dropPct = totalObserved > 0 ? +((vf.droppedTotal / totalObserved) * 100).toFixed(2) : 0;

  const blocks = { ...fb.events.blocks };
  const blocksPerMin = {};
  const blockKeys = Object.keys(blocks);
  for (let i = 0; i < blockKeys.length; i++) {
    const bk = blockKeys[i];
    blocksPerMin[bk] = toPerMin(blocks[bk]);
  }

  return {
    camera: { ...(state.cameraCapabilities || {}) },
    fps: {
      current: state.currentFps || 0,
      target: state.targetFps || 15,
      hardware: state.hwFrameRate || 0
    },
    frameBudget: metricsSummary,
    videoFrames: {
      presented: vf.presentedTotal,
      dropped: vf.droppedTotal,
      dropPct
    },
    events: {
      durationSec,
      hits: fb.events.hits,
      hitsPerMin: toPerMin(fb.events.hits),
      blocks,
      blocksPerMin
    },
    watchdog: {
      mode: state.opticalWatchdogLastMode || "idle",
      atlasWidth: state.opticalWatchdogLastAtlasSize ? state.opticalWatchdogLastAtlasSize.width : 0,
      atlasHeight: state.opticalWatchdogLastAtlasSize ? state.opticalWatchdogLastAtlasSize.height : 0,
      atlasChecks: state.opticalWatchdogAtlasChecks || 0,
      fullChecks: state.opticalWatchdogFullChecks || 0,
      fallbackActive: Boolean(state.opticalWatchdogAtlasFallback),
      effectiveIntervalMs: state.opticalWatchdogEffectiveIntervalMs || state.opticalWatchdogIntervalMs || 800,
      workerLastMs: (state.arucoPerf && state.arucoPerf.watchdogWorkerLastMs) || 0,
      roundTripLastMs: (state.arucoPerf && state.arucoPerf.watchdogLastMs) || 0
    },
    resolvedProfile: typeof getResolvedPerfProfileKey === "function" ? getResolvedPerfProfileKey() : "balanced",
    perfFlags: { ...(state.perfFlags || loadPerfFlags()) }
  };
}

function resetFrameBudgetStats() {
  state.frameBudget = createFrameBudgetState();
  state.opticalWatchdogAtlasChecks = 0;
  state.opticalWatchdogFullChecks = 0;
  return getFrameBudgetStats();
}

function updateCameraCapabilitiesSnapshot(stream, lockedOverride) {
  const track = stream && stream.getVideoTracks ? stream.getVideoTracks()[0] : null;
  let settings = {};
  let caps = {};
  try {
    if (track && typeof track.getSettings === "function") {
      settings = track.getSettings() || {};
    }
    if (track && typeof track.getCapabilities === "function") {
      caps = track.getCapabilities() || {};
    }
  } catch (_) {}

  const exposureMode = settings.exposureMode || "unknown";
  let aeLock = "AUTO";
  if (typeof lockedOverride === "boolean") {
    aeLock = (lockedOverride && exposureMode === "manual") ? "LOCKED" : "AUTO";
  } else if (state.isTargetLocked && exposureMode === "manual") {
    aeLock = "LOCKED";
  }

  state.cameraCapabilities = {
    width: Number(settings.width) || (typeof video !== "undefined" && video?.videoWidth) || 0,
    height: Number(settings.height) || (typeof video !== "undefined" && video?.videoHeight) || 0,
    canvasWidth: (typeof cameraCanvas !== "undefined" && cameraCanvas?.width) || 0,
    canvasHeight: (typeof cameraCanvas !== "undefined" && cameraCanvas?.height) || 0,
    frameRate: settings.frameRate ? +Number(settings.frameRate).toFixed(2) : (state.hwFrameRate || 0),
    exposureMode,
    whiteBalanceMode: settings.whiteBalanceMode || "unknown",
    focusMode: settings.focusMode || "unknown",
    resizeMode: settings.resizeMode || "unknown",
    exposureTime: settings.exposureTime !== undefined ? settings.exposureTime : null,
    iso: settings.iso !== undefined ? settings.iso : null,
    colorTemperature: settings.colorTemperature !== undefined ? settings.colorTemperature : null,
    focusDistance: settings.focusDistance !== undefined ? settings.focusDistance : null,
    aeLock,
    supportedModes: {
      exposure: Array.isArray(caps.exposureMode) ? caps.exposureMode.slice() : [],
      whiteBalance: Array.isArray(caps.whiteBalanceMode) ? caps.whiteBalanceMode.slice() : [],
      focus: Array.isArray(caps.focusMode) ? caps.focusMode.slice() : []
    },
    updatedAt: new Date().toISOString()
  };
  return state.cameraCapabilities;
}

loadPerfFlags();
state.frameBudget = createFrameBudgetState();

window.addEventListener("beforeunload", () => {
  if (state.heartbeatTimerId) {
    clearTimeout(state.heartbeatTimerId);
    state.heartbeatTimerId = null;
  }
  clearVolatileStorage();
  stopCamera();
});
window.addEventListener("pagehide", clearVolatileStorage);

// ========================================================
// 2c. Identificação Multi-Usuário e Heartbeat Leve (Fallback 100% Offline)
// ========================================================
const USER_ID_STORAGE_KEY = "targets_virtu_user_id";
const USER_NAME_STORAGE_KEY = "targets_virtu_user_name";

function getUserIdentity() {
  const cleanName = String(state.userName || "").trim().slice(0, 40) || "Atirador 1";
  const cleanId = String(state.userId || "").trim().slice(0, 64) || "usr-local";
  return { userId: cleanId, userName: cleanName };
}

function syncUserPresenceUI() {
  // Elementos visuais de presença removidos na Etapa 1; identidade mantida em state para /api/sessions.
}

function initUserIdentity() {
  let storedId = "";
  let storedName = "";
  try {
    if (typeof localStorage !== "undefined") {
      storedId = localStorage.getItem(USER_ID_STORAGE_KEY) || "";
      storedName = localStorage.getItem(USER_NAME_STORAGE_KEY) || "";
    }
  } catch (_) {}

  if (!storedId) {
    storedId = (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function")
      ? `usr_${crypto.randomUUID().slice(0, 8)}`
      : `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(USER_ID_STORAGE_KEY, storedId);
      }
    } catch (_) {}
  }

  state.userId = storedId;
  state.userName = storedName.trim().slice(0, 40) || "Atirador 1";
}

async function refreshActiveUsersList() {
  if (typeof fetch !== "function") return;
  if (typeof window !== "undefined" && window.location && window.location.protocol === "file:") return;
  try {
    const resp = await fetch("/api/users", { cache: "no-store" });
    if (!resp || !resp.ok) return;
    const data = await resp.json();
    if (data && Array.isArray(data.active_users)) {
      state.activeUsers = data.active_users;
      state.activeUsersCount = Math.max(1, Number(data.count) || data.active_users.length || 1);
      state.serverOnline = true;
      syncUserPresenceUI();
    }
  } catch (_) {
    // Silent fallback para modo offline / APK
  }
}

const HEARTBEAT_BACKOFF_SCHEDULE_MS = [20000, 60000, 120000, 300000];

function getNextHeartbeatIntervalMs(failStreak) {
  const fails = Math.max(0, Number(failStreak) || 0);
  if (fails < 2) return HEARTBEAT_BACKOFF_SCHEDULE_MS[0];
  if (fails === 2) return HEARTBEAT_BACKOFF_SCHEDULE_MS[1];
  if (fails === 3) return HEARTBEAT_BACKOFF_SCHEDULE_MS[2];
  return HEARTBEAT_BACKOFF_SCHEDULE_MS[3];
}

function scheduleNextHeartbeat() {
  if (state.heartbeatTimerId) {
    clearTimeout(state.heartbeatTimerId);
    state.heartbeatTimerId = null;
  }
  const delayMs = getNextHeartbeatIntervalMs(state.heartbeatFailStreak || 0);
  state.heartbeatIntervalMs = delayMs;
  state.heartbeatTimerId = setTimeout(async () => {
    state.heartbeatTimerId = null;
    if (typeof document === "undefined" || document.visibilityState !== "hidden") {
      await sendUserHeartbeat();
    }
    if (typeof scheduleNextHeartbeat === "function") {
      scheduleNextHeartbeat();
    }
  }, delayMs);
}

async function sendUserHeartbeat() {
  if (typeof fetch !== "function" || (typeof window !== "undefined" && window.location && window.location.protocol === "file:")) {
    state.serverOnline = false;
    state.heartbeatFailStreak = (state.heartbeatFailStreak || 0) + 1;
    state.heartbeatIntervalMs = getNextHeartbeatIntervalMs(state.heartbeatFailStreak);
    syncUserPresenceUI();
    return false;
  }

  const identity = getUserIdentity();
  const analyticsSt = window.TargetAnalytics?.getState?.();
  const payload = {
    user_id: identity.userId,
    user_name: identity.userName,
    target: analyticsSt?.recognizedArea?.profile || analyticsSt?.profileOverride || "OLIMPICO_360",
    last_round: analyticsSt?.roundNumber || 1,
    shot_count: state.shots.length
  };

  try {
    const resp = await fetch("/api/users/heartbeat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true
    });
    if (!resp || !resp.ok) {
      state.serverOnline = false;
      state.heartbeatFailStreak = (state.heartbeatFailStreak || 0) + 1;
      state.heartbeatIntervalMs = getNextHeartbeatIntervalMs(state.heartbeatFailStreak);
      syncUserPresenceUI();
      return false;
    }
    const data = await resp.json();
    state.serverOnline = true;
    state.heartbeatFailStreak = 0;
    state.heartbeatIntervalMs = HEARTBEAT_BACKOFF_SCHEDULE_MS[0];
    state.activeUsersCount = Math.max(1, Number(data?.count) || 1);
    await refreshActiveUsersList();
    syncUserPresenceUI();
    return true;
  } catch (_) {
    state.serverOnline = false;
    state.heartbeatFailStreak = (state.heartbeatFailStreak || 0) + 1;
    state.heartbeatIntervalMs = getNextHeartbeatIntervalMs(state.heartbeatFailStreak);
    syncUserPresenceUI();
    return false;
  }
}

function startUserPresenceSync() {
  Promise.resolve(sendUserHeartbeat()).finally(() => {
    scheduleNextHeartbeat();
  });
}

// ========================================================
// 3. Sintetizador de Audio Web Audio API
// ========================================================
let audioCtx = null;

function playHitBeep(freq = 1050, durationMs = 50, oscType = "sine") {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = oscType || "sine";
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);

    gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (durationMs / 1000));

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime + (durationMs / 1000));
  } catch (err) {
    console.error("Audio error:", err);
  }
}

function playLockSound() {
  playHitBeep(1800, 80);
  setTimeout(() => playHitBeep(2400, 120), 100);
}

// ========================================================
// 4. Mapeamento Estrito de Alvos (4x4 a 7x7, Folhas A4 a A2)
// ========================================================
function identifyTargetCorners(markers) {
  if (typeof ArUcoUniversalDetector === "undefined") return null;
  return ArUcoUniversalDetector.identifyTargetCorners(
    markers,
    cameraCanvas.width,
    cameraCanvas.height
  );
}

// ========================================================
// 5. Motor de Processamento de Visao Computacional
// ========================================================
function processTargetDetection(now) {
  // Se o alvo ja esta travado, nao gasta CPU procurando marcadores
  if (state.isTargetLocked || state.manualCalibrationMode) {
    return;
  }

  const w = cameraCanvas.width;
  const h = cameraCanvas.height;
  if (w === 0 || h === 0) return;

  const tsNow = typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : (now || Date.now());

  if (workersSupported && arucoWorker) {
    if (state.arucoWorkerBusy) {
      if ((tsNow - (state.arucoInFlightAt || 0)) < 2500) {
        if (state.arucoPerf) state.arucoPerf.droppedBusy = (state.arucoPerf.droppedBusy || 0) + 1;
        return;
      }
    }
    state.arucoWorkerBusy = true;
    try {
      const tCap0 = tsNow;
      const imgData = cameraCtx.getImageData(0, 0, w, h);
      const tCap1 = typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : tsNow;
      if (state.arucoPerf) {
        state.arucoPerf.lastCaptureMs = +(tCap1 - tCap0).toFixed(2);
        state.arucoPerf.lastBufferPrepMs = 0;
      }
      const buf = imgData.data.buffer;
      const requestId = (state.arucoRequestSeq || 0) + 1;
      state.arucoRequestSeq = requestId;
      state.arucoInFlightId = requestId;
      state.arucoInFlightAt = tCap1;
      arucoWorker.postMessage({
        type: "detect",
        payload: {
          buffer: buf,
          width: w,
          height: h,
          targetSize: 640,
          markerCache: Array.from(state.markerCache.entries()),
          markerCacheTtlMs: state.markerCacheTtlMs,
          now: tsNow,
          requestId,
          mode: "calibration",
          sentAt: tCap1
        }
      }, [buf]);
    } catch (err) {
      console.warn("Fallback ArUco para main thread:", err);
      state.arucoWorkerBusy = false;
      state.arucoInFlightId = 0;
      workersSupported = false;
      if (typeof ensureMainThreadArucoDetector === "function") {
        ensureMainThreadArucoDetector();
      }
    }
  } else {
    const detector = typeof ensureMainThreadArucoDetector === "function"
      ? ensureMainThreadArucoDetector()
      : state.arucoDetector;
    if (!detector) return;
    // Fallback: roda no main thread com mesma regra estrita
    const tCap0 = tsNow;
    const imgData = cameraCtx.getImageData(0, 0, w, h);
    const tDet0 = typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : tsNow;
    const rawMarkers = detector.detectMarkersDownsampled(imgData.data, w, h, 640);
    const tDet1 = typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : tDet0;
    const directCorners = identifyTargetCorners(rawMarkers);
    if (state.arucoPerf) {
      state.arucoPerf.lastCaptureMs = +(tDet0 - tCap0).toFixed(2);
      state.arucoPerf.lastBufferPrepMs = 0;
      state.arucoPerf.lastWorkerDetectMs = +(tDet1 - tDet0).toFixed(2);
      state.arucoPerf.lastWorkerTotalMs = +(tDet1 - tCap0).toFixed(2);
      state.arucoPerf.lastRoundTripMs = +(tDet1 - tCap0).toFixed(2);
    }
    if (directCorners) {
      state.markerCache.clear();
      rawMarkers.forEach(m => state.markerCache.set(`${m.dictionary}:${m.id}`, { marker: m, lastSeen: tsNow }));
      state.detectedMarkers = rawMarkers;
      processTargetCorners(rawMarkers, directCorners, rawMarkers.length);
      return;
    }

    if (rawMarkers.length > 0) {
      const counts = new Map();
      rawMarkers.forEach(m => counts.set(m.dictionary, (counts.get(m.dictionary) || 0) + 1));
      let dominantDict = rawMarkers[0].dictionary;
      let bestScore = -1;
      for (const [dict, cnt] of counts.entries()) {
        let bonus = 0;
        for (const entry of state.markerCache.values()) {
          if (entry && entry.marker && entry.marker.dictionary === dict) bonus += 0.25;
        }
        if (cnt + bonus > bestScore) {
          bestScore = cnt + bonus;
          dominantDict = dict;
        }
      }
      for (const [key, entry] of state.markerCache.entries()) {
        if (!entry || !entry.marker || entry.marker.dictionary !== dominantDict || (tsNow - entry.lastSeen > state.markerCacheTtlMs)) {
          state.markerCache.delete(key);
        }
      }
      rawMarkers.forEach(m => {
        if (m.dictionary === dominantDict) {
          state.markerCache.set(`${m.dictionary}:${m.id}`, { marker: m, lastSeen: tsNow });
        }
      });
    } else {
      for (const [key, entry] of state.markerCache.entries()) {
        if (!entry || !entry.marker || (tsNow - entry.lastSeen > state.markerCacheTtlMs)) {
          state.markerCache.delete(key);
        }
      }
    }

    const markers = Array.from(state.markerCache.values()).map(e => e.marker);
    state.detectedMarkers = markers;
    processTargetCorners(markers, identifyTargetCorners(markers), rawMarkers.length);
  }
}

function updateGuideCorners(markers, hasFullQuartet = false) {
  if (!guideCorners.tl) return;
  if (hasFullQuartet) {
    Object.values(guideCorners).forEach(el => el?.classList.add("detected"));
    return;
  }
  const cw = cameraCanvas.width || 640;
  const ch = cameraCanvas.height || 480;
  const halfW = cw / 2;
  const halfH = ch / 2;
  const hit = { tl: false, tr: false, br: false, bl: false };

  if (Array.isArray(markers)) {
    for (const m of markers) {
      if (!m || !m.center) continue;
      if (m.center.x < halfW && m.center.y < halfH) hit.tl = true;
      else if (m.center.x >= halfW && m.center.y < halfH) hit.tr = true;
      else if (m.center.x >= halfW && m.center.y >= halfH) hit.br = true;
      else hit.bl = true;
    }
  }
  Object.entries(hit).forEach(([k, val]) => {
    guideCorners[k]?.classList.toggle("detected", val);
  });
}

function processTargetCorners(markers, validatedCorners = null, rawCount = null) {
  const liveCount = rawCount !== null ? rawCount : markers.length;
  const corners = validatedCorners || (markers.length >= 4 ? identifyTargetCorners(markers) : null);
  const now = perfNowMs();

  if (corners && liveCount >= 1) {
    updateGuideCorners(markers, true);
    state.targetCorners = corners;
    state.autoLockLastValidAt = now;

    if (typeof evaluateAutoZoom === "function" && state.arucoCalibrationArmed && !state.isTargetLocked && !state.manualCalibrationMode) {
      const frameW = typeof cameraCanvas !== "undefined" && cameraCanvas ? cameraCanvas.width : 0;
      const frameH = typeof cameraCanvas !== "undefined" && cameraCanvas ? cameraCanvas.height : 0;
      const azResult = evaluateAutoZoom(markers, corners, frameW, frameH, now);
      if (azResult && (azResult.action === "zoom_in" || azResult.action === "zoom_out" || azResult.action === "settling")) {
        state.autoLockStartTime = 0;
        if (lockProgressContainer) lockProgressContainer.style.display = "none";
        if (lockProgressBar) lockProgressBar.style.width = "0%";
        if (cameraArucoState) {
          cameraArucoState.textContent = `AUTO-ZOOM ${(Number(state.zoomLevel) || 1.0).toFixed(1)}x · ENQUADRANDO`;
        }
        if (guideInstruction) {
          guideInstruction.textContent = "Ajustando zoom automático…";
          guideInstruction.style.color = "#A9DFD8";
        }
        return;
      }
    }

    checkAutoLock();
    return;
  }

  // Tolera oscilacao de 1 frame sem zerar imediatamente o progresso de auto-lock
  const withinGrace = state.autoLockStartTime > 0 &&
    state.autoLockLastValidAt > 0 &&
    (now - state.autoLockLastValidAt) <= (state.autoLockGraceMs || 240);
  if (withinGrace) {
    updateGuideCorners(markers, false);
    return;
  }

  // Se perdeu marcadores ou nao forma quarteto geometricamente valido
  updateGuideCorners(markers, false);
  state.targetCorners = null;
  state.autoLockStartTime = 0;
  state.autoLockLastValidAt = 0;
  lockProgressContainer.style.display = "none";
  state.lastTargetCenter = null;

  let azExploreStatus = null;
  if (typeof evaluateAutoZoom === "function" && state.arucoCalibrationArmed && !state.isTargetLocked && !state.manualCalibrationMode) {
    const frameW = typeof cameraCanvas !== "undefined" && cameraCanvas ? cameraCanvas.width : 0;
    const frameH = typeof cameraCanvas !== "undefined" && cameraCanvas ? cameraCanvas.height : 0;
    const azResult = evaluateAutoZoom(markers, null, frameW, frameH, now);
    if (azResult && (azResult.action === "explore" || azResult.action === "zoom_out_partial" || azResult.action === "zoom_in_partial" || azResult.action === "settling")) {
      azExploreStatus = `AUTO-ZOOM ${(Number(state.zoomLevel) || 1.0).toFixed(1)}x · BUSCANDO`;
    }
  }

  const statusTxt = azExploreStatus || (markers.length > 0
    ? `${markers.length}/4 ARUCOS (${markers[0].dictionary.replace("DICT_", "")})`
    : "BUSCANDO 4 ARUCOS");
  if (cameraArucoState) cameraArucoState.textContent = statusTxt;
  badgeTarget.textContent = markers.length > 0
    ? `ALVO: ${markers.length}/4 MARCADORES`
    : "ALVO: BUSCANDO...";
  badgeTarget.className = "badge status-waiting";
  guideInstruction.textContent = markers.length > 0
    ? `${markers.length} de 4 cantos encontrados`
    : "Aponte para o alvo (4 cantos)";
  guideInstruction.style.color = "#a0aab8";
}

function checkAutoLock() {
  const corners = state.targetCorners;
  if (!corners) return;

  const now = performance.now();
  const currentCenter = {
    x: (corners.tl.x + corners.tr.x + corners.br.x + corners.bl.x) / 4,
    y: (corners.tl.y + corners.tr.y + corners.br.y + corners.bl.y) / 4
  };

  if (state.lastTargetCenter) {
    const distMovement = Math.hypot(
      currentCenter.x - state.lastTargetCenter.x,
      currentCenter.y - state.lastTargetCenter.y
    );

    if (distMovement < 28) {
      if (state.autoLockStartTime === 0) {
        state.autoLockStartTime = now;
      }

      const elapsed = now - state.autoLockStartTime;
      const progress = Math.min(100, Math.round((elapsed / state.autoLockDurationMs) * 100));

      lockProgressContainer.style.display = "block";
      lockProgressBar.style.width = `${progress}%`;
      guideInstruction.textContent = `Segure firme… ${progress}%`;
      guideInstruction.style.color = "#A9DFD8";

      if (elapsed >= state.autoLockDurationMs) {
        lockTargetWithCorners(corners);
        return;
      }
    } else {
      state.autoLockStartTime = now;
      lockProgressBar.style.width = "0%";
      guideInstruction.textContent = "Alinhe e mantenha firme";
      guideInstruction.style.color = "#FCB859";
    }
  } else {
    state.autoLockStartTime = now;
  }

  state.lastTargetCenter = currentCenter;
  if (cameraArucoState) {
    cameraArucoState.textContent = `4/4 ${corners.modelName}`;
  }
  badgeTarget.textContent = `ALVO: ${corners.modelName} (${state.detectedMarkers.length}/4)`;
  badgeTarget.className = "badge status-active";
}

function lockTargetWithCorners(corners) {
  invalidatePendingArucoRequests();
  state.isTargetLocked = true;
  state.targetCorners = corners;
  state.autoLockLastValidAt = 0;
  if (state.arucoPerf) {
    const startAt = state.arucoPerf.lockStartAt || 0;
    state.arucoPerf.lastLockLatencyMs = startAt > 0 ? +(perfNowMs() - startAt).toFixed(1) : 0;
    state.arucoPerf.lockStartAt = 0;
  }
  state.lockedTargetImageData = null;
  state.lockedTargetCacheValid = false;
  state.lastLaserTriggerX = -9999;
  state.lastLaserTriggerY = -9999;
  state.lastShotTimestamp = 0;
  state.laserWarmupUntil = performance.now() + 350;
  if (state.autoZoom) {
    state.autoZoom.phase = "idle";
  }
  syncZoomControlsDisabled(true);
  resetLaserBackground(true);

  const tw = state.targetWidth;
  const th = state.targetHeight;
  const dstPts = [
    { x: 0, y: 0 },
    { x: tw - 1, y: 0 },
    { x: tw - 1, y: th - 1 },
    { x: 0, y: th - 1 }
  ];

  // Usa os cantos externos dos 4 ArUcos para manter a folha inteira no snapshot 600x800
  const mapCorners = corners.outerCorners || corners;
  const srcPts = [mapCorners.tl, mapCorners.tr, mapCorners.br, mapCorners.bl];
  const H = Homography.getTransform(srcPts, dstPts);

  if (H) {
    state.homographyMatrix = H;
    if (typeof document !== "undefined") {
      document.body?.classList?.add?.("is-target-locked");
    }

    // Retifica o alvo canônico direto de frame limpo (sem contornos verdes/IDs do ArUco)
    warpTargetView(true);

    // Trava segura de ISP: apos o warmup (AE convergir na cena) quando safeIspLock esta ativo
    if (state.ispLockTimerId) {
      clearTimeout(state.ispLockTimerId);
      state.ispLockTimerId = null;
    }
    if (state.perfFlags && state.perfFlags.safeIspLock && typeof setTimeout === "function") {
      state.ispLockTimerId = setTimeout(() => {
        state.ispLockTimerId = null;
        if (state.isTargetLocked) {
          applyCameraHardwareLock(true);
        }
      }, 360);
    } else {
      applyCameraHardwareLock(true);
    }

    // Feedback sonoro e visual imediato
    playLockSound();
    clearManualCalibrateHint();
    if (targetGuardNotice) {
      targetGuardNotice.hidden = true;
    }
    syncArucoCalibrationButtonUI();
    state.opticalWatchdogDriftStreak = 0;
    state.opticalWatchdogPending = false;
    state.opticalWatchdogForceNext = false;
    state.opticalWatchdogAtlasFailStreak = 0;
    state.opticalWatchdogAtlasFallback = false;
    state.opticalWatchdogLastMode = "idle";
    state.opticalWatchdogLastAtlasSize = null;
    state.opticalWatchdogAtlasChecks = 0;
    state.opticalWatchdogFullChecks = 0;
    state.opticalWatchdogLastValidAt = perfNowMs();
    state.opticalWatchdogEffectiveIntervalMs = state.opticalWatchdogIntervalMs || 800;
    state.arucoLossPaused = false;
    state.arucoLossStreak = 0;
    state.imuMotionStreak = 0;
    state.imuAnchor = state.imuLatestOrientation ? { ...state.imuLatestOrientation } : null;
    startImuMonitoring();
    badgeTarget.textContent = `TRAVADO: ${corners.modelName}`;
    badgeTarget.className = "badge status-active";
    updateStatusBadge(true, "ALVO TRAVADO");
    targetModelLabel.textContent = `${corners.modelName} (600x800)`;
    diagnosticsPanel.textContent = `Alvo ${corners.modelName} travado com sucesso! Pronto para disparos.`;
    window.TargetAnalytics?.scanTargetArea(targetCtx, state.targetWidth, state.targetHeight, corners.modelName, true);
    window.TargetAnalytics?.updateAllCharts();
    window.TargetAnalytics?.refreshExamBriefingModal?.();

    // Muda automaticamente para a Aba 2 [Alvo Retificado]
    switchTab("tab-alvo");
    showTargetLockNotice();

    if (state.isAutoRecalibrating) {
      if (state.autoRecalibTimeoutId) {
        clearTimeout(state.autoRecalibTimeoutId);
        state.autoRecalibTimeoutId = null;
      }
      state.isAutoRecalibrating = false;
      const shouldAutoStart = Boolean(state.autoStartAfterRecalib);
      state.autoStartAfterRecalib = false;
      updateStatusBadge(true, "RECALIBRANDO AMBIENTE...");
      Promise.resolve(autoCalibrateLaserEnvironment()).finally(() => {
        resetLaserBackground(true);
        state.laserDetectionPaused = false;
        if (state.isTargetLocked) {
          updateStatusBadge(true, "RECALIBRADO — PRONTO");
          diagnosticsPanel.textContent = shouldAutoStart
            ? "Alvo recalibrado automaticamente. Iniciando rodada..."
            : "Alvo e ambiente recalibrados automaticamente após movimento.";
          if (shouldAutoStart && typeof window !== "undefined") {
            window.TargetAnalytics?.startOrStopRound?.({ visualCountdown: true });
          }
        }
      });
    } else {
      state.autoStartAfterRecalib = false;
      state.laserDetectionPaused = false;
    }
  } else {
    state.isTargetLocked = false;
    if (typeof document !== "undefined") {
      document.body?.classList?.remove?.("is-target-locked");
    }
    syncZoomControlsDisabled(false);
  }
}

function unlockTarget() {
  invalidatePendingArucoRequests();
  clearManualCalibrateHint();
  if (targetLockNotice) {
    targetLockNotice.hidden = true;
  }
  state.isTargetLocked = false;
  if (typeof document !== "undefined") {
    document.body?.classList?.remove?.("is-target-locked");
  }
  state.targetCorners = null;
  state.homographyMatrix = null;
  state.lockedTargetImageData = null;
  state.lockedTargetCacheValid = false;
  state.autoLockStartTime = 0;
  state.autoLockLastValidAt = 0;
  state.lastArucoCheckTime = 0;
  state.lastTargetCenter = null;
  state.opticalWatchdogForceNext = false;
  state.opticalWatchdogLastValidAt = 0;
  state.opticalWatchdogAtlasFailStreak = 0;
  state.opticalWatchdogAtlasFallback = false;
  state.opticalWatchdogLastMode = "idle";
  state.opticalWatchdogLastAtlasSize = null;
  state.opticalWatchdogAtlasChecks = 0;
  state.opticalWatchdogFullChecks = 0;
  state.opticalWatchdogEffectiveIntervalMs = state.opticalWatchdogIntervalMs || 800;
  state.manualCalibrationMode = false;
  state.manualPoints = [];
  state.detectedMarkers = [];
  state.markerCache.clear();
  if (state.imuMicroTremorTimerId) {
    clearTimeout(state.imuMicroTremorTimerId);
    state.imuMicroTremorTimerId = null;
  }
  if (state.ispLockTimerId) {
    clearTimeout(state.ispLockTimerId);
    state.ispLockTimerId = null;
  }
  if (state.ispVerifyTimerId) {
    clearTimeout(state.ispVerifyTimerId);
    state.ispVerifyTimerId = null;
  }
  state.imuMicroTremorPaused = false;
  state.imuMotionStreak = 0;
  state.arucoLossPaused = false;
  state.arucoLossStreak = 0;
  state.pendingPostMotionRecalibration = false;
  state.pendingRecalibReason = null;
  state.autoStartAfterRecalib = false;
  if (!state.arucoInFlightId) {
    state.arucoWorkerBusy = false;
  }
  if (state.arucoCalibrationArmed && state.arucoPerf) {
    state.arucoPerf.lockStartAt = perfNowMs();
  }
  if (state.ispLockTimerId) {
    clearTimeout(state.ispLockTimerId);
    state.ispLockTimerId = null;
  }
  if (state.ispVerifyTimerId) {
    clearTimeout(state.ispVerifyTimerId);
    state.ispVerifyTimerId = null;
  }
  state.laserWorkerBusy = false;
  state.lastLaserTriggerX = -9999;
  state.lastLaserTriggerY = -9999;
  updateGuideCorners([], false);
  if (typeof resetAutoZoomCycle === "function") {
    resetAutoZoomCycle(false);
  }
  syncZoomControlsDisabled(false);
  resetLaserBackground(false);
  applyCameraHardwareLock(false);

  if (lockProgressContainer) lockProgressContainer.style.display = "none";
  if (lockProgressBar) lockProgressBar.style.width = "0%";
  if (guideInstruction) {
    guideInstruction.textContent = state.arucoCalibrationArmed
      ? "Aponte para os 4 marcadores"
      : "Enquadre o alvo e inicie a calibração";
    guideInstruction.style.color = "#F8F8F8";
  }
  syncArucoCalibrationButtonUI();

  switchTab("tab-camera");

  const activeTrack = state.currentStream && state.currentStream.getVideoTracks
    ? state.currentStream.getVideoTracks()[0]
    : null;

  if (!state.isStreaming || !activeTrack || activeTrack.readyState === "ended" || video.readyState < 2) {
    startCamera(cameraSelect.value || state.activeDeviceId);
  } else {
    if (video.paused) {
      video.play().catch(() => {});
    }
    updateStatusBadge(true, "CAMERA ATIVA");
    if (!state.renderLoopRunning) {
      startVideoCaptureLoop();
    }
  }

  if (cameraArucoState) cameraArucoState.textContent = "BUSCANDO 4 ARUCOS";
  badgeTarget.textContent = "ALVO: BUSCANDO...";
  badgeTarget.className = "badge status-waiting";
  targetModelLabel.textContent = "Aguardando calibração...";
  diagnosticsPanel.textContent = "Alvo destravado. Aponte a câmera para os 4 marcadores ArUco.";
  playHitBeep(800, 100);
  window.TargetAnalytics?.refreshExamBriefingModal?.();

  drawFallbackTarget();
}

// ========================================================
// 6. Retificacao de Perspectiva (Warp) e Plotagem Balistica
// ========================================================
function warpTargetView(forceCapture = false) {
  const H = state.homographyMatrix;
  if (!H) {
    drawFallbackTarget();
    return;
  }

  const tw = state.targetWidth;
  const th = state.targetHeight;
  const cw = cameraCanvas.width;
  const ch = cameraCanvas.height;

  const hasGpuCache = typeof lockedTargetCtx !== "undefined" && lockedTargetCtx && typeof targetCtx.drawImage === "function";
  const cacheReady = hasGpuCache ? state.lockedTargetCacheValid : Boolean(state.lockedTargetImageData);

  if (forceCapture || !cacheReady) {
    const H_inv = Homography.invertMatrix(H);
    if (!H_inv || cw === 0 || ch === 0) {
      drawFallbackTarget();
      return;
    }

    // Garante snapshot limpo direto do <video> sem as marcacoes verdes/IDs do ArUco
    if (forceCapture && state.isStreaming && video.readyState >= 2) {
      drawCameraView(cameraCtx, cw, ch);
    }

    const camImg = cameraCtx.getImageData(0, 0, cw, ch);
    const camData = camImg.data;
    const targetImg = (state.lockedTargetImageData &&
      state.lockedTargetImageData.width === tw &&
      state.lockedTargetImageData.height === th)
      ? state.lockedTargetImageData
      : targetCtx.createImageData(tw, th);
    const targetData = targetImg.data;

    // Warp Zero-GC inline (sem alocacao de objetos {x, y} no loop 600x800)
    const h00 = H_inv[0][0], h01 = H_inv[0][1], h02 = H_inv[0][2];
    const h10 = H_inv[1][0], h11 = H_inv[1][1], h12 = H_inv[1][2];
    const h20 = H_inv[2][0], h21 = H_inv[2][1], h22 = H_inv[2][2];

    for (let ty = 0; ty < th; ty++) {
      let u = h01 * ty + h02;
      let v = h11 * ty + h12;
      let w = h21 * ty + h22;
      let tidx = ty * tw * 4;
      for (let tx = 0; tx < tw; tx++, u += h00, v += h10, w += h20, tidx += 4) {
        let sx = 0;
        let sy = 0;
        if (w > 1e-8 || w < -1e-8) {
          sx = Math.round(u / w);
          sy = Math.round(v / w);
        }
        if (sx >= 0 && sx < cw && sy >= 0 && sy < ch) {
          const sidx = (sy * cw + sx) * 4;
          targetData[tidx] = camData[sidx];
          targetData[tidx + 1] = camData[sidx + 1];
          targetData[tidx + 2] = camData[sidx + 2];
        } else {
          targetData[tidx] = 20;
          targetData[tidx + 1] = 22;
          targetData[tidx + 2] = 26;
        }
        targetData[tidx + 3] = 255;
      }
    }
    state.lockedTargetImageData = targetImg;
    if (hasGpuCache) {
      if (lockedTargetCanvas.width !== tw || lockedTargetCanvas.height !== th) {
        lockedTargetCanvas.width = tw;
        lockedTargetCanvas.height = th;
      }
      lockedTargetCtx.putImageData(targetImg, 0, 0);
      state.lockedTargetCacheValid = true;
    }
  }

  if (hasGpuCache && state.lockedTargetCacheValid) {
    targetCtx.drawImage(lockedTargetCanvas, 0, 0);
  } else if (state.lockedTargetImageData) {
    targetCtx.putImageData(state.lockedTargetImageData, 0, 0);
  }

  if (window.TargetAnalytics) {
    const modelName = state.targetCorners ? state.targetCorners.modelName : null;
    if (forceCapture) {
      window.TargetAnalytics.scanTargetArea(targetCtx, tw, th, modelName, true);
    }
    window.TargetAnalytics.drawTargetZonesOverlay(targetCtx, tw, th);
  }

  // Redesenha os impactos e centro médio (MPI) com o mesmo padrão visual de Estatísticas
  const now = performance.now();
  if (window.TargetAnalytics && typeof window.TargetAnalytics.drawCanonicalShotsAndMpi === "function") {
    window.TargetAnalytics.drawCanonicalShotsAndMpi(targetCtx, state.shots, now);
  } else {
    state.shots.forEach((shot, index) => {
      const isRecent = (now - (shot.timestamp || now)) < 2000;
      drawBulletHole(targetCtx, shot.x, shot.y, index + 1, isRecent);
    });
  }
}

function drawFallbackTarget() {
  const w = state.targetWidth;
  const h = state.targetHeight;
  if (window.TargetAnalytics && typeof window.TargetAnalytics.drawCanonicalTarget === "function") {
    const modelName = state.targetCorners ? state.targetCorners.modelName : null;
    window.TargetAnalytics.scanTargetArea(targetCtx, w, h, modelName, false);
    window.TargetAnalytics.drawCanonicalTarget(targetCtx, w, h, { drawBackground: true, drawGrid: true });
    return;
  }

  const isDark = document.body.classList.contains("dark-mode");
  targetCtx.fillStyle = isDark ? "#171821" : "#F8F8F8";
  targetCtx.fillRect(0, 0, w, h);
}

function drawTargetTrackingOverlay() {
  // Se estiver travado, nao polui a tela da camera com linhas verdes
  if (state.isTargetLocked) return;

  const markers = state.detectedMarkers;

  // 1. Marcadores individuais detectados
  markers.forEach(m => {
    cameraCtx.strokeStyle = "#A9DFD8";
    cameraCtx.lineWidth = 2;
    cameraCtx.beginPath();
    cameraCtx.moveTo(m.corners[0].x, m.corners[0].y);
    cameraCtx.lineTo(m.corners[1].x, m.corners[1].y);
    cameraCtx.lineTo(m.corners[2].x, m.corners[2].y);
    cameraCtx.lineTo(m.corners[3].x, m.corners[3].y);
    cameraCtx.closePath();
    cameraCtx.stroke();

    cameraCtx.fillStyle = "#A9DFD8";
    cameraCtx.font = "bold 11px 'Courier New', monospace";
    cameraCtx.fillText(`ID:${m.id}`, m.center.x - 12, m.center.y - 12);
  });

  // 2. Polígono dos 4 cantos
  if (state.targetCorners) {
    const c = state.targetCorners;
    cameraCtx.strokeStyle = "rgba(169, 223, 216, 0.88)";
    cameraCtx.lineWidth = 2.5;
    cameraCtx.beginPath();
    cameraCtx.moveTo(c.tl.x, c.tl.y);
    cameraCtx.lineTo(c.tr.x, c.tr.y);
    cameraCtx.lineTo(c.br.x, c.br.y);
    cameraCtx.lineTo(c.bl.x, c.bl.y);
    cameraCtx.closePath();
    cameraCtx.stroke();
  }

  // 3. Pontos de Calibracao Manual se ativo
  if (state.manualCalibrationMode) {
    state.manualPoints.forEach((p, idx) => {
      cameraCtx.fillStyle = "#FCB859";
      cameraCtx.beginPath();
      cameraCtx.arc(p.x, p.y, 6, 0, Math.PI * 2);
      cameraCtx.fill();
      cameraCtx.fillStyle = "#171821";
      cameraCtx.font = "bold 11px monospace";
      cameraCtx.fillText(`P${idx + 1}`, p.x + 8, p.y + 4);
    });
  }
}

function drawBulletHole(ctx, x, y, num, isRecent = false) {
  // Outer ring (bullet hole)
  ctx.beginPath();
  ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.fillStyle = isRecent ? "#171821" : "#1D1E26";
  ctx.fill();

  // Ring color by recency: mint #A9DFD8 for recent, neutral grey for older
  ctx.lineWidth = isRecent ? 2 : 1.5;
  ctx.strokeStyle = isRecent ? "#A9DFD8" : "#6D6D7A";
  ctx.stroke();

  // Inner dot
  ctx.beginPath();
  ctx.arc(x, y, 2, 0, Math.PI * 2);
  ctx.fillStyle = isRecent ? "#A9DFD8" : "#87888C";
  ctx.fill();

  // Shot number
  ctx.fillStyle = isRecent ? "#FFFFFF" : "#E8E8E8";
  ctx.font = "bold 9px 'Courier New', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(num, x, y);
}

function drawGroupingOverlay(ctx, shots) {
  if (shots.length < 2) return;

  let maxDist = 0;
  let p1 = null, p2 = null;
  let sumX = 0, sumY = 0;

  for (let i = 0; i < shots.length; i++) {
    sumX += shots[i].x;
    sumY += shots[i].y;
    for (let j = i + 1; j < shots.length; j++) {
      const d = Math.hypot(shots[i].x - shots[j].x, shots[i].y - shots[j].y);
      if (d > maxDist) {
        maxDist = d;
        p1 = shots[i];
        p2 = shots[j];
      }
    }
  }

  const mpiX = sumX / shots.length;
  const mpiY = sumY / shots.length;

  // Calculate standard deviation for grouping ellipse
  let sumSqX = 0, sumSqY = 0, sumXY = 0;
  for (let i = 0; i < shots.length; i++) {
    const dx = shots[i].x - mpiX;
    const dy = shots[i].y - mpiY;
    sumSqX += dx * dx;
    sumSqY += dy * dy;
    sumXY += dx * dy;
  }
  const varX = sumSqX / shots.length;
  const varY = sumSqY / shots.length;
  const covXY = sumXY / shots.length;

  // Ellipse angle and radii (1-sigma)
  const theta = 0.5 * Math.atan2(2 * covXY, varX - varY);
  const a = Math.sqrt(Math.max(0, (varX + varY) / 2 + Math.sqrt(Math.pow((varX - varY) / 2, 2) + covXY * covXY)));
  const b = Math.sqrt(Math.max(0, (varX + varY) / 2 - Math.sqrt(Math.pow((varX - varY) / 2, 2) + covXY * covXY)));

  // Draw grouping ellipse (1-sigma)
  if (a > 1 && b > 1) {
    ctx.save();
    ctx.translate(mpiX, mpiY);
    ctx.rotate(theta);
    ctx.strokeStyle = "rgba(169, 223, 216, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.ellipse(0, 0, a, b, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Extreme spread line
  if (p1 && p2) {
    ctx.save();
    ctx.strokeStyle = "rgba(252, 184, 89, 0.65)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.restore();

    // ES labels at endpoints
    ctx.save();
    ctx.fillStyle = "#FCB859";
    ctx.font = "bold 8px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillText("ES", (p1.x + p2.x) / 2, (p1.y + p2.y) / 2 - 8);
    ctx.restore();
  }

  // MPI crosshair
  ctx.save();
  ctx.strokeStyle = "#A9DFD8";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(mpiX, mpiY, 5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(mpiX - 10, mpiY);
  ctx.lineTo(mpiX + 10, mpiY);
  ctx.moveTo(mpiX, mpiY - 10);
  ctx.lineTo(mpiX, mpiY + 10);
  ctx.stroke();

  ctx.fillStyle = "#A9DFD8";
  ctx.font = "bold 9px 'Courier New', monospace";
  ctx.textAlign = "left";
  ctx.fillText("MPI", mpiX + 7, mpiY - 5);
  ctx.restore();
}

// ========================================================
// 7. Deteccao Optica Eficiente de Laser Vermelho (Economia de Bateria + Alta Sensibilidade)
// ========================================================
function getDigitalZoomSourceRect() {
  const vw = video.videoWidth || cameraCanvas.width || 640;
  const vh = video.videoHeight || cameraCanvas.height || 480;
  const dz = Math.max(1.0, Number(state.digitalZoom) || 1.0);
  const visW = vw / dz;
  const visH = vh / dz;
  const visX = (vw - visW) / 2;
  const visY = (vh - visH) / 2;
  return { vw, vh, visX, visY, visW, visH };
}

function drawCameraView(ctx, dstW, dstH) {
  const { visX, visY, visW, visH } = getDigitalZoomSourceRect();
  ctx.save();
  if (state.isFlipped) {
    ctx.translate(dstW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, visX, visY, visW, visH, 0, 0, dstW, dstH);
  ctx.restore();
}

function extractLaserRoiImageData(startX, startY, roiW, roiH, cw, ch) {
  // Quando travado e fora da aba Camera, recorta apenas a ROI direto do <video> (ja com Zoom/Espelho)
  const needsFullCanvas = !state.isTargetLocked || document.body.classList.contains("tab-camera");
  if (!needsFullCanvas && video.readyState >= 2) {
    if (roiCanvas.width !== roiW || roiCanvas.height !== roiH) {
      roiCanvas.width = roiW;
      roiCanvas.height = roiH;
    }
    const { visX, visY, visW, visH } = getDigitalZoomSourceRect();
    const safeCh = ch || cameraCanvas.height || 480;
    const srcY = visY + (startY / safeCh) * visH;
    const srcW = (roiW / cw) * visW;
    const srcH = (roiH / safeCh) * visH;

    if (state.isFlipped) {
      const srcX = visX + ((cw - (startX + roiW)) / cw) * visW;
      roiCtx.save();
      roiCtx.translate(roiW, 0);
      roiCtx.scale(-1, 1);
      roiCtx.drawImage(video, srcX, srcY, srcW, srcH, 0, 0, roiW, roiH);
      roiCtx.restore();
    } else {
      const srcX = visX + (startX / cw) * visW;
      roiCtx.drawImage(video, srcX, srcY, srcW, srcH, 0, 0, roiW, roiH);
    }
    return roiCtx.getImageData(0, 0, roiW, roiH);
  }
  return cameraCtx.getImageData(startX, startY, roiW, roiH);
}

function getLaserRoiBounds(w, h) {
  let startX = 0, endX = w, startY = 0, endY = h;
  if (state.targetCorners) {
    const c = state.targetCorners.outerCorners || state.targetCorners;
    const minX = Math.min(c.tl.x, c.bl.x, c.tr.x, c.br.x) - 24;
    const maxX = Math.max(c.tl.x, c.bl.x, c.tr.x, c.br.x) + 24;
    const minY = Math.min(c.tl.y, c.tr.y, c.bl.y, c.br.y) - 24;
    const maxY = Math.max(c.tl.y, c.tr.y, c.bl.y, c.br.y) + 24;
    startX = Math.max(0, Math.floor(minX));
    endX = Math.min(w, Math.ceil(maxX));
    startY = Math.max(0, Math.floor(minY));
    endY = Math.min(h, Math.ceil(maxY));
  }
  return { startX, endX, startY, endY, roiW: endX - startX, roiH: endY - startY };
}

function measureAmbientNoiseFrame(rgbaData, roiW, roiH) {
  let maxR = 0;
  let maxRedDiff = 0;
  for (let y = 0; y < roiH; y += 2) {
    const rowOffset = y * roiW * 4;
    for (let x = 0; x < roiW; x += 2) {
      const idx = rowOffset + (x * 4);
      const r = rgbaData[idx];
      const g = rgbaData[idx + 1];
      const b = rgbaData[idx + 2];
      if (r > maxR) maxR = r;
      if (r >= 100) {
        const rg = r - g;
        const rb = r - b;
        const redPurity = Math.min(rg, rb);
        if (redPurity > maxRedDiff) maxRedDiff = redPurity;
      }
    }
  }
  return { maxR, maxRedDiff };
}

function computeAutoCalibrationFromPeaks(peakR, peakRedDiff) {
  const safeThreshold = Math.max(165, Math.min(248, Math.round(peakR + 15)));
  const safePurity = Math.max(18, Math.min(85, Math.round(peakRedDiff + 14)));
  return { threshold: safeThreshold, colorPurity: safePurity };
}

let isAutoCalibratingLaser = false;

async function autoCalibrateLaserEnvironment() {
  if (isAutoCalibratingLaser) return null;
  if (!state.isStreaming || cameraCanvas.width === 0 || cameraCanvas.height === 0) {
    const msg = "Ative a câmera antes de executar a auto-calibração.";
    if (autoCalibrateStatus) autoCalibrateStatus.textContent = msg;
    if (diagnosticsPanel) diagnosticsPanel.textContent = msg;
    return null;
  }

  isAutoCalibratingLaser = true;
  if (btnAutoCalibrateLaser) {
    btnAutoCalibrateLaser.disabled = true;
    btnAutoCalibrateLaser.textContent = "CALIBRANDO AMBIENTE...";
  }
  if (autoCalibrateStatus) {
    autoCalibrateStatus.textContent = "Calibrando brilho e pureza ao ambiente...";
  }

  let peakR = 0;
  let peakRedDiff = 0;
  const sampleCount = 16;
  const intervalMs = 50; // 16 * 50ms = 800ms

  try {
    for (let i = 0; i < sampleCount; i++) {
      const w = cameraCanvas.width;
      const h = cameraCanvas.height;
      const { startX, startY, roiW, roiH } = getLaserRoiBounds(w, h);
      if (roiW > 0 && roiH > 0) {
        const imgData = extractLaserRoiImageData(startX, startY, roiW, roiH, w, h);
        const frameStats = measureAmbientNoiseFrame(imgData.data, roiW, roiH);
        if (frameStats.maxR > peakR) peakR = frameStats.maxR;
        if (frameStats.maxRedDiff > peakRedDiff) peakRedDiff = frameStats.maxRedDiff;
      }
      if (i < sampleCount - 1) {
        await new Promise(resolve => setTimeout(resolve, intervalMs));
      }
    }

    const result = computeAutoCalibrationFromPeaks(peakR, peakRedDiff);
    state.threshold = result.threshold;
    state.colorPurity = result.colorPurity;

    if (sliderThreshold) sliderThreshold.value = String(result.threshold);
    if (thresholdVal) thresholdVal.textContent = String(result.threshold);
    if (sliderPurity) sliderPurity.value = String(result.colorPurity);
    if (purityVal) purityVal.textContent = String(result.colorPurity);

    state.laserWarmupUntil = performance.now() + 200;
    resetLaserBackground(true);
    saveSession();

    const okMsg = `Calibrado: Brilho=${result.threshold} | Pureza=${result.colorPurity} (pico R=${peakR})`;
    if (autoCalibrateStatus) autoCalibrateStatus.textContent = okMsg;
    if (diagnosticsPanel) diagnosticsPanel.textContent = okMsg;
    playHitBeep(1550, 90);
    return result;
  } finally {
    isAutoCalibratingLaser = false;
    if (btnAutoCalibrateLaser) {
      btnAutoCalibrateLaser.disabled = false;
      btnAutoCalibrateLaser.textContent = "AUTO-CALIBRAR AMBIENTE (1s)";
    }
  }
}

window.autoCalibrateLaserEnvironment = autoCalibrateLaserEnvironment;
window.computeAutoCalibrationFromPeaks = computeAutoCalibrationFromPeaks;

function detectLaserImpulse(now, frameTs = now) {
  const armedByRound = isLaserArmedByRound();
  const monitorOnly = !armedByRound && Boolean(state.laserPlotterOpen && state.laserPlotterMonitor);
  if (state.appBackgroundPaused || state.awaitingWatchdogResume || state.laserDetectionPaused || state.isAutoRecalibrating || (!armedByRound && !monitorOnly)) {
    return;
  }
  state.lastLaserCheckTime = now;

  // Aguarda estabilizacao da trava de exposicao/foco apos o lock para evitar disparo fantasma inicial
  if (state.laserWarmupUntil && now < state.laserWarmupUntil) {
    return;
  }

  const w = cameraCanvas.width;
  const h = cameraCanvas.height;
  if (w === 0 || h === 0) return;

  // Delimita a regiao de interesse (ROI) pelos cantos externos da folha (+ margem de 24px ou 4px com ArUco)
  let startX = 0, endX = w, startY = 0, endY = h;
  if (state.targetCorners) {
    const c = state.targetCorners.outerCorners || state.targetCorners;
    const pad = Array.isArray(state.targetCorners.markerBoxes) && state.targetCorners.markerBoxes.length > 0 ? 4 : 24;
    const minX = Math.min(c.tl.x, c.bl.x, c.tr.x, c.br.x) - pad;
    const maxX = Math.max(c.tl.x, c.bl.x, c.tr.x, c.br.x) + pad;
    const minY = Math.min(c.tl.y, c.tr.y, c.bl.y, c.br.y) - pad;
    const maxY = Math.max(c.tl.y, c.tr.y, c.bl.y, c.br.y) + pad;
    startX = Math.max(0, Math.floor(minX));
    endX = Math.min(w, Math.ceil(maxX));
    startY = Math.max(0, Math.floor(minY));
    endY = Math.min(h, Math.ceil(maxY));
  }

  const roiW = endX - startX;
  const roiH = endY - startY;
  if (roiW <= 0 || roiH <= 0) return;

  const adaptCfg = state.laserAdaptConfig || {};
  const adaptOn = adaptCfg.continuousAdaptEnabled !== false;
  const adaptSpeed = adaptCfg.adaptSpeed || "normal";
  const darkOn = adaptCfg.darkZoneEnabled !== false;
  const darkSens = adaptCfg.darkZoneSensitivity !== undefined ? Number(adaptCfg.darkZoneSensitivity) : 50;
  const boxes = (state.targetCorners && Array.isArray(state.targetCorners.markerBoxes) && state.targetCorners.markerBoxes.length > 0)
    ? state.targetCorners.markerBoxes
    : null;

  if (workersSupported && laserWorker) {
    if (state.laserWorkerBusy) return;
    state.laserWorkerBusy = true;
    const effectiveFrameTs = Number(frameTs) || now;
    const hasFreshCameraCanvas = !state.isTargetLocked || (typeof document !== "undefined" && document.body && document.body.classList.contains("tab-camera"));
    const canOffscreenBitmap = (
      Boolean(state.perfFlags && state.perfFlags.offscreenLaserWorker) &&
      !state.offscreenLaserFallback &&
      !hasFreshCameraCanvas &&
      typeof createImageBitmap === "function" &&
      typeof OffscreenCanvas !== "undefined" &&
      typeof video !== "undefined" && video && video.readyState >= 2 &&
      typeof getDigitalZoomSourceRect === "function"
    );

    if (canOffscreenBitmap) {
      const seq = (state.laserOffscreenSeq || 0) + 1;
      state.laserOffscreenSeq = seq;
      const { visX, visY, visW, visH } = getDigitalZoomSourceRect();
      const srcW = Math.max(2, Math.round((roiW / w) * visW));
      const srcH = Math.max(2, Math.round((roiH / h) * visH));
      const rawSrcX = state.isFlipped
        ? visX + ((w - (startX + roiW)) / w) * visW
        : visX + (startX / w) * visW;
      const srcX = Math.max(0, Math.round(rawSrcX));
      const srcY = Math.max(0, Math.round(visY + (startY / h) * visH));
      const tBmp0 = typeof perfNowMs === "function" ? perfNowMs() : performance.now();
      Promise.resolve(createImageBitmap(video, srcX, srcY, srcW, srcH))
        .then((bitmap) => {
          const staleOrder = effectiveFrameTs < (state.lastDispatchedLaserFrameTs || 0) || seq < (state.lastDispatchedLaserSeq || 0);
          if (staleOrder || !state.isTargetLocked || state.appBackgroundPaused || state.awaitingWatchdogResume || state.laserDetectionPaused || state.isAutoRecalibrating) {
            if (bitmap && typeof bitmap.close === "function") bitmap.close();
            state.laserWorkerBusy = false;
            return;
          }
          state.lastDispatchedLaserFrameTs = effectiveFrameTs;
          state.lastDispatchedLaserSeq = seq;
          if (typeof recordFrameBudgetMetric === "function") {
            const tBmp1 = typeof perfNowMs === "function" ? perfNowMs() : performance.now();
            recordFrameBudgetMetric("captureMs", tBmp1 - tBmp0);
          }
          laserWorker.postMessage({
            type: "detect",
            payload: {
              bitmap,
              isFlipped: Boolean(state.isFlipped),
              startX, endX, startY, endY,
              threshold: state.threshold,
              purity: state.colorPurity,
              lastShotTimestamp: state.lastShotTimestamp,
              cooldownMs: Math.max(state.minHumanSplitMs || 110, state.cooldownMs || 110),
              now: now,
              excludeBoxes: boxes,
              continuousAdaptEnabled: adaptOn,
              adaptSpeed: adaptSpeed,
              darkZoneEnabled: darkOn,
              darkZoneSensitivity: darkSens,
              telemetryEnabled: Boolean(state.laserTelemetryEnabled),
              relativeShiftThreshold: state.perfFlags ? (state.perfFlags.relativeShiftThreshold !== false) : true,
              laserWorkerOpt: state.perfFlags ? (state.perfFlags.laserWorkerOpt !== false) : true,
              frameTs: effectiveFrameTs,
              dtNormalizedEma: state.perfFlags ? (state.perfFlags.dtNormalizedEma !== false) : true,
              aeAutoMode: (state.perfFlags ? (state.perfFlags.aeAutoProfile !== false) : true) &&
                !(state.cameraCapabilities && state.cameraCapabilities.aeLock === "LOCKED")
            }
          }, [bitmap]);
        })
        .catch(() => {
          state.offscreenLaserFallback = true;
          state.laserWorkerBusy = false;
        });
      return;
    }

    try {
      const canMeasurePerf = typeof recordFrameBudgetMetric === "function";
      const tCap0 = canMeasurePerf ? (typeof perfNowMs === "function" ? perfNowMs() : performance.now()) : 0;
      const imgData = extractLaserRoiImageData(startX, startY, roiW, roiH, w, h);
      if (canMeasurePerf) {
        const tCap1 = typeof perfNowMs === "function" ? perfNowMs() : performance.now();
        recordFrameBudgetMetric("captureMs", tCap1 - tCap0);
      }
      const buf = imgData.data.buffer;
      laserWorker.postMessage({
        type: "detect",
        payload: {
          buffer: buf,
          startX, endX, startY, endY,
          threshold: state.threshold,
          purity: state.colorPurity,
          lastShotTimestamp: state.lastShotTimestamp,
          cooldownMs: Math.max(state.minHumanSplitMs || 110, state.cooldownMs || 110),
          now: now,
          excludeBoxes: boxes,
          continuousAdaptEnabled: adaptOn,
          adaptSpeed: adaptSpeed,
          darkZoneEnabled: darkOn,
          darkZoneSensitivity: darkSens,
          telemetryEnabled: Boolean(state.laserTelemetryEnabled),
          relativeShiftThreshold: state.perfFlags ? (state.perfFlags.relativeShiftThreshold !== false) : true,
          laserWorkerOpt: state.perfFlags ? (state.perfFlags.laserWorkerOpt !== false) : true,
          frameTs: effectiveFrameTs,
          dtNormalizedEma: state.perfFlags ? (state.perfFlags.dtNormalizedEma !== false) : true,
          aeAutoMode: (state.perfFlags ? (state.perfFlags.aeAutoProfile !== false) : true) &&
            !(state.cameraCapabilities && state.cameraCapabilities.aeLock === "LOCKED")
        }
      }, [buf]);
      return;
    } catch (err) {
      console.warn("Fallback Laser para main thread:", err);
      if (state.ispLockTimerId) {
    clearTimeout(state.ispLockTimerId);
    state.ispLockTimerId = null;
  }
  if (state.ispVerifyTimerId) {
    clearTimeout(state.ispVerifyTimerId);
    state.ispVerifyTimerId = null;
  }
  state.laserWorkerBusy = false;
    if (state.frameBudget && state.frameBudget.videoFrames) {
      state.frameBudget.videoFrames.lastPresentedFrames = null;
    }
    }
  }

  // Fallback no main thread com as mesmas formulas e micro-otimizacoes do laser-worker.js (TCS34725 + Dark Zone)
  const clampVal = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));

  const canMeasureFbPerf = typeof recordFrameBudgetMetric === "function";
  const tCapFb0 = canMeasureFbPerf ? (typeof perfNowMs === "function" ? perfNowMs() : performance.now()) : 0;
  const imgData = extractLaserRoiImageData(startX, startY, roiW, roiH, w, h);
  const tFb0 = canMeasureFbPerf ? (typeof perfNowMs === "function" ? perfNowMs() : performance.now()) : 0;
  if (canMeasureFbPerf) {
    recordFrameBudgetMetric("captureMs", tFb0 - tCapFb0);
  }
  const data = imgData.data;
  const gridW = Math.ceil(roiW / 2);
  const gridH = Math.ceil(roiH / 2);
  const gridLen = gridW * gridH * 3;
  const maskLen = gridW * gridH;
  const rowStride = roiW * 4;
  const useRelShiftFb = !state.perfFlags || state.perfFlags.relativeShiftThreshold !== false;
  const shiftMaxHitsFb = useRelShiftFb ? Math.max(250, Math.round(gridW * gridH * 0.025)) : 1500;

  let fbExMask = state.laserExcludeMask;
  let fbExHasHits = false;
  if (boxes && boxes.length > 0) {
    const meta = state.laserExcludeMaskMeta;
    let sameMask = Boolean(
      fbExMask && fbExMask.length === maskLen && meta &&
      meta.startX === startX && meta.startY === startY &&
      meta.gridW === gridW && meta.gridH === gridH &&
      meta.coords && meta.coords.length === boxes.length * 4
    );
    if (sameMask) {
      for (let b = 0, c = 0; b < boxes.length; b++, c += 4) {
        const box = boxes[b];
        if (meta.coords[c] !== box.minX || meta.coords[c + 1] !== box.maxX ||
            meta.coords[c + 2] !== box.minY || meta.coords[c + 3] !== box.maxY) {
          sameMask = false;
          break;
        }
      }
      if (sameMask) fbExHasHits = Boolean(meta.hasHits);
    }
    if (!sameMask) {
      const MaskArr = typeof Uint8Array !== "undefined" ? Uint8Array : Array;
      if (!fbExMask || fbExMask.length !== maskLen) {
        fbExMask = new MaskArr(maskLen);
        state.laserExcludeMask = fbExMask;
      }
      if (typeof fbExMask.fill === "function") {
        fbExMask.fill(0);
      } else {
        for (let k = 0; k < maskLen; k++) fbExMask[k] = 0;
      }
      const coords = [];
      for (let b = 0; b < boxes.length; b++) {
        const box = boxes[b];
        coords.push(box.minX, box.maxX, box.minY, box.maxY);
        const gxStart = Math.max(0, Math.ceil((box.minX - startX) * 0.5));
        const gxEnd = Math.min(gridW - 1, Math.floor((box.maxX - startX) * 0.5));
        const gyStart = Math.max(0, Math.ceil((box.minY - startY) * 0.5));
        const gyEnd = Math.min(gridH - 1, Math.floor((box.maxY - startY) * 0.5));
        if (gxEnd < gxStart || gyEnd < gyStart) continue;
        fbExHasHits = true;
        for (let gy = gyStart; gy <= gyEnd; gy++) {
          const rowBase = gy * gridW;
          for (let gx = gxStart; gx <= gxEnd; gx++) fbExMask[rowBase + gx] = 1;
        }
      }
      state.laserExcludeMaskMeta = { startX, startY, gridW, gridH, coords, hasHits: fbExHasHits };
    }
  } else {
    state.laserExcludeMaskMeta = null;
  }

  const initOrCopyBg = (bgArr, adaptObj) => {
    let gI = 0;
    let pI = 0;
    let sR = 0, sG = 0, sB = 0, cnt = 0;
    for (let y = 0; y < roiH; y += 2) {
      const rowOff = y * rowStride;
      for (let x = 0; x < roiW; x += 2, gI += 3, pI++) {
        const idx = rowOff + (x * 4);
        const r = data[idx], g = data[idx + 1], b = data[idx + 2];
        bgArr[gI] = r;
        bgArr[gI + 1] = g;
        bgArr[gI + 2] = b;
        if (!fbExHasHits || !fbExMask[pI]) {
          sR += r; sG += g; sB += b; cnt++;
        }
      }
    }
    if (cnt > 0) {
      adaptObj.ambientMeanR = sR / cnt;
      adaptObj.ambientMeanG = sG / cnt;
      adaptObj.ambientMeanB = sB / cnt;
      adaptObj.ambientInitialized = true;
    }
  };

  if (!state.laserBgBuffer || state.laserBgW !== gridW || state.laserBgH !== gridH || state.laserBgBuffer.length !== gridLen) {
    state.laserBgBuffer = new Float32Array(gridLen);
    state.laserBgW = gridW;
    state.laserBgH = gridH;
    state.laserWasActive = false;
    state.laserAdapt = {
      ambientInitialized: false,
      ambientMeanR: 0, ambientMeanG: 0, ambientMeanB: 0,
      noiseFloorDeltaR: 0, noiseFloorPurity: 0,
      noiseFloorDarkDeltaR: 0, noiseFloorDarkPurity: 0,
      baselineFreezeUntil: 0, drHighStart: 0, continuousLight: false, reanchorFrames: 0
    };
    initOrCopyBg(state.laserBgBuffer, state.laserAdapt);
    return;
  }

  if (!state.laserAdapt) {
    state.laserAdapt = {
      ambientInitialized: false,
      ambientMeanR: 0, ambientMeanG: 0, ambientMeanB: 0,
      noiseFloorDeltaR: 0, noiseFloorPurity: 0,
      noiseFloorDarkDeltaR: 0, noiseFloorDarkPurity: 0,
      baselineFreezeUntil: 0, drHighStart: 0, continuousLight: false, reanchorFrames: 0
    };
  }
  const adapt = state.laserAdapt;
  const bg = state.laserBgBuffer;

  if (adapt.reanchorFrames > 0) {
    adapt.reanchorFrames--;
    initOrCopyBg(bg, adapt);
    state.laserWasActive = false;
    adapt.drHighStart = 0;
    adapt.continuousLight = false;
    adapt.baselineFreezeUntil = 0;
    return;
  }

  const rawThresh = Number(state.threshold) || 210;
  const rawPurity = Number(state.colorPurity) || 38;
  const redThresholdFromSlider = clampVal(rawThresh - 25, 105, 230);
  const redPurityFromSlider = clampVal(rawPurity * 0.45, 6, 35);
  const redMinJumpFromSlider = clampVal((rawThresh - 120) * 0.16, 10, 24);

  const sensNorm = clampVal(((Number.isFinite(darkSens) ? darkSens : 50) - 50) / 50, -1, 1);
  const darkMinJumpFromSlider = 22 - sensNorm * 5;
  const darkPurityFromSlider = 14 - sensNorm * 3;
  const darkMinRedDynamic = clampVal(95 - sensNorm * 10, 78, 120);

  let redThresholdDynamic = redThresholdFromSlider;
  let redMinJumpDynamic = redMinJumpFromSlider;
  let redPurityDynamic = redPurityFromSlider;
  let darkMinJumpDynamic = darkMinJumpFromSlider;
  let darkPurityDynamic = darkPurityFromSlider;

  if (adaptOn && adapt.ambientInitialized) {
    redThresholdDynamic = clampVal(Math.max(redThresholdFromSlider, adapt.ambientMeanR + 15), 105, 245);
    redMinJumpDynamic = clampVal(Math.max(redMinJumpFromSlider, adapt.noiseFloorDeltaR * 2.2 + 6), 10, 48);
    redPurityDynamic = clampVal(Math.max(redPurityFromSlider, adapt.noiseFloorPurity + 6), 8, 60);
    darkMinJumpDynamic = clampVal(Math.max(darkMinJumpFromSlider, adapt.noiseFloorDarkDeltaR * 2.2 + 8), 16, 55);
    darkPurityDynamic = clampVal(Math.max(darkPurityFromSlider, adapt.noiseFloorDarkPurity + 6), 11, 45);
  }

  const redPurityBlueDynamic = redPurityDynamic * 0.75;
  const earlySkipMinRed = darkOn ? Math.min(90, darkMinRedDynamic) : redThresholdDynamic;
  const earlySkipMinJump = Math.min(10, redMinJumpDynamic);

  let weightedX = 0;
  let weightedY = 0;
  let totalWeight = 0;
  let hitCount = 0;
  let redHitCount = 0;
  let darkHitCount = 0;
  let satHitCount = 0;
  let peakDarkDeltaR = 0;
  let frameSumR = 0, frameSumG = 0, frameSumB = 0, framePixels = 0;
  let lightSampleCount = 0, lightSumDeltaR = 0, lightSumPurity = 0;
  let darkSampleCount = 0, darkSumDeltaR = 0, darkSumPurity = 0;
  let highDeltaSeen = false;
  let propRejectedCount = 0;
  let peakScore = -1, peakR = 0, peakDeltaR = 0, peakDeltaG = 0, peakPurity = 0;
  const wantTelemetryFb = Boolean(state.laserTelemetryEnabled);
  const useAccelFb = Boolean(adapt.accelNextFrame);
  adapt.accelNextFrame = false;
  const forceSteadyFb = useAccelFb || adapt.continuousLight;
  const steadyAlphaFb = useAccelFb ? 0.45 : (adapt.continuousLight ? 0.50 : 0.18);
  const steadyKeepFb = 1 - steadyAlphaFb;
  const ONE_MINUS_RED_FB = 0.62;
  const ONE_MINUS_DARK_FB = 0.58;
  const ONE_MINUS_SAT_FB = 0.70;
  let gIdx = 0;
  let pIdx = 0;

  const emitFallbackTelemetry = (sample) => {
    if (sample && sample.rejectReason && typeof recordPerfEvent === "function") {
      recordPerfEvent("BLOCKED", sample.rejectReason);
    }
    if (!wantTelemetryFb) return;
    if (typeof window !== "undefined" && window.LaserPlotter && typeof window.LaserPlotter.pushTelemetry === "function") {
      window.LaserPlotter.pushTelemetry(sample, now);
    }
  };

  for (let y = 0; y < roiH; y += 2) {
    const rowOffset = y * rowStride;
    const absY = startY + y;
    for (let x = 0; x < roiW; x += 2, gIdx += 3, pIdx++) {
      if (fbExHasHits && fbExMask[pIdx]) {
        continue;
      }

      const idx = rowOffset + (x * 4);
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      frameSumR += r;
      frameSumG += g;
      frameSumB += b;
      framePixels++;

      const prevR = bg[gIdx];
      const prevG = bg[gIdx + 1];
      const prevB = bg[gIdx + 2];

      const deltaR = r - prevR;
      const deltaG = g - prevG;
      const deltaB = b - prevB;
      const rgDiff = r - g;
      const rbDiff = r - b;
      const minPurity = rgDiff < rbDiff ? rgDiff : rbDiff;

      if (wantTelemetryFb && deltaR > peakScore) {
        peakScore = deltaR;
        peakR = r;
        peakDeltaR = deltaR;
        peakDeltaG = deltaG;
        peakPurity = minPurity;
      }

      if (r < earlySkipMinRed || deltaR < earlySkipMinJump) {
        const posDr = deltaR > 0 ? deltaR : 0;
        const posPur = minPurity > 0 ? minPurity : 0;
        if (prevR < 135) {
          darkSampleCount++;
          darkSumDeltaR += posDr;
          darkSumPurity += posPur;
        } else {
          lightSampleCount++;
          lightSumDeltaR += posDr;
          lightSumPurity += posPur;
        }
        if (!forceSteadyFb && deltaR > 8 && rgDiff > 8) {
          bg[gIdx] = prevR * 0.95 + r * 0.05;
          bg[gIdx + 1] = prevG * 0.95 + g * 0.05;
          bg[gIdx + 2] = prevB * 0.95 + b * 0.05;
        } else {
          bg[gIdx] = prevR * steadyKeepFb + r * steadyAlphaFb;
          bg[gIdx + 1] = prevG * steadyKeepFb + g * steadyAlphaFb;
          bg[gIdx + 2] = prevB * steadyKeepFb + b * steadyAlphaFb;
        }
        continue;
      }

      const posDgFb = deltaG > 0 ? deltaG : 0;
      const posDbFb = deltaB > 0 ? deltaB : 0;
      const propRedGFb = deltaG > 0 && (deltaG < deltaR ? (deltaG >= deltaR * ONE_MINUS_RED_FB) : (deltaR >= deltaG * ONE_MINUS_RED_FB));
      const propRedBFb = deltaB > 0 && (deltaB < deltaR ? (deltaB >= deltaR * ONE_MINUS_RED_FB) : (deltaR >= deltaB * ONE_MINUS_RED_FB));
      const propRedAnyFb = propRedGFb || propRedBFb;

      const isRedLaser = (
        !propRedAnyFb &&
        r >= redThresholdDynamic &&
        rgDiff >= redPurityDynamic &&
        rbDiff >= redPurityBlueDynamic &&
        deltaR >= redMinJumpDynamic &&
        (deltaR - deltaG) >= 3 &&
        deltaR > posDgFb * 1.30 &&
        deltaR > posDbFb * 1.20
      );

      let isDarkZoneLaser = false;
      if (darkOn && prevR < 135 && r >= darkMinRedDynamic && deltaR >= darkMinJumpDynamic &&
          rgDiff >= darkPurityDynamic && rbDiff >= darkPurityDynamic &&
          (deltaR - deltaG) >= 10 && (deltaR - deltaB) >= 10) {
        const darkMaxOtherDelta = posDgFb > posDbFb ? posDgFb : posDbFb;
        if (deltaR > darkMaxOtherDelta * 1.40) {
          const propDarkGFb = deltaG > 0 && (deltaG < deltaR ? (deltaG >= deltaR * ONE_MINUS_DARK_FB) : (deltaR >= deltaG * ONE_MINUS_DARK_FB));
          const propDarkBFb = deltaB > 0 && (deltaB < deltaR ? (deltaB >= deltaR * ONE_MINUS_DARK_FB) : (deltaR >= deltaB * ONE_MINUS_DARK_FB));
          isDarkZoneLaser = !propDarkGFb && !propDarkBFb;
        }
      }

      let isSaturatedCore = false;
      if (r >= 235 && deltaR >= 14 && rgDiff >= 14 && rbDiff >= 16 &&
          (deltaR - deltaG) >= 14 && (deltaR - deltaB) >= 14 &&
          deltaR > posDgFb * 1.25 && deltaR > posDbFb * 1.25) {
        const propSatGFb = deltaG > 0 && (deltaG < deltaR ? (deltaG >= deltaR * ONE_MINUS_SAT_FB) : (deltaR >= deltaG * ONE_MINUS_SAT_FB));
        const propSatBFb = deltaB > 0 && (deltaB < deltaR ? (deltaB >= deltaR * ONE_MINUS_SAT_FB) : (deltaR >= deltaB * ONE_MINUS_SAT_FB));
        isSaturatedCore = !propSatGFb && !propSatBFb;
      }

      if (isRedLaser || isDarkZoneLaser || isSaturatedCore) {
        highDeltaSeen = true;
        const weight = Math.max(1, deltaR + rgDiff);
        weightedX += (startX + x) * weight;
        weightedY += absY * weight;
        totalWeight += weight;
        hitCount++;
        if (isRedLaser) redHitCount++;
        if (isSaturatedCore) satHitCount++;
        if (isDarkZoneLaser) {
          darkHitCount++;
          if (deltaR > peakDarkDeltaR) peakDarkDeltaR = deltaR;
        }
        if (wantTelemetryFb && deltaR >= peakScore - 1e-6) {
          peakR = r;
          peakDeltaR = deltaR;
          peakDeltaG = deltaG;
          peakPurity = minPurity;
        }
      } else {
        if (deltaR >= redMinJumpDynamic && propRedAnyFb) {
          propRejectedCount++;
        }
        const posDr = deltaR > 0 ? deltaR : 0;
        const posPur = minPurity > 0 ? minPurity : 0;
        if (prevR < 135) {
          darkSampleCount++;
          darkSumDeltaR += posDr;
          darkSumPurity += posPur;
        } else {
          lightSampleCount++;
          lightSumDeltaR += posDr;
          lightSumPurity += posPur;
        }
        if (!forceSteadyFb && deltaR > 8 && rgDiff > 8) {
          bg[gIdx] = prevR * 0.95 + r * 0.05;
          bg[gIdx + 1] = prevG * 0.95 + g * 0.05;
          bg[gIdx + 2] = prevB * 0.95 + b * 0.05;
        } else {
          bg[gIdx] = prevR * steadyKeepFb + r * steadyAlphaFb;
          bg[gIdx + 1] = prevG * steadyKeepFb + g * steadyAlphaFb;
          bg[gIdx + 2] = prevB * steadyKeepFb + b * steadyAlphaFb;
        }
      }
    }
  }

  const frameMeanR = framePixels > 0 ? (frameSumR / framePixels) : adapt.ambientMeanR;
  const frameMeanG = framePixels > 0 ? (frameSumG / framePixels) : adapt.ambientMeanG;
  const frameMeanB = framePixels > 0 ? (frameSumB / framePixels) : adapt.ambientMeanB;

  const meanShiftR = adapt.ambientInitialized ? (frameMeanR - adapt.ambientMeanR) : 0;
  const meanShiftG = adapt.ambientInitialized ? (frameMeanG - adapt.ambientMeanG) : 0;
  const meanShiftB = adapt.ambientInitialized ? (frameMeanB - adapt.ambientMeanB) : 0;
  const absGlobalShift = Math.max(Math.abs(meanShiftR), Math.abs(meanShiftG), Math.abs(meanShiftB));

  const isAbruptGlobalJump = adaptOn && adapt.ambientInitialized && (absGlobalShift >= 26 || hitCount > shiftMaxHitsFb);
  const isModerateGlobalShift = adaptOn && adapt.ambientInitialized && !isAbruptGlobalJump && (absGlobalShift >= 11 && Math.abs(meanShiftR - meanShiftG) < 12);

  if (isAbruptGlobalJump) {
    adapt.reanchorFrames = 0;
    initOrCopyBg(bg, adapt);
    state.laserWasActive = false;
    adapt.drHighStart = 0;
    adapt.continuousLight = false;
    adapt.baselineFreezeUntil = 0;
    emitFallbackTelemetry({
      r: Math.round(peakR || frameMeanR),
      deltaR: +peakDeltaR.toFixed(1),
      deltaG: +peakDeltaG.toFixed(1),
      pureza: +peakPurity.toFixed(1),
      limiar: +redThresholdDynamic.toFixed(1),
      minDeltaR: +redMinJumpDynamic.toFixed(1),
      baselineState: "REANCHORING",
      triggerRule: null,
      rejectReason: "SHIFT"
    });
    return;
  }

  if (adaptOn && highDeltaSeen && hitCount >= 1 && hitCount <= shiftMaxHitsFb) {
    if (adapt.drHighStart === 0) {
      adapt.drHighStart = now;
    } else if (now - adapt.drHighStart > 220) {
      adapt.continuousLight = true;
    }
  } else if (hitCount === 0) {
    adapt.drHighStart = 0;
    adapt.continuousLight = false;
  }

  if (adapt.continuousLight || isModerateGlobalShift) {
    adapt.accelNextFrame = true;
    if (isModerateGlobalShift && adapt.ambientInitialized) {
      adapt.ambientMeanR = adapt.ambientMeanR * 0.55 + frameMeanR * 0.45;
      adapt.ambientMeanG = adapt.ambientMeanG * 0.55 + frameMeanG * 0.45;
      adapt.ambientMeanB = adapt.ambientMeanB * 0.55 + frameMeanB * 0.45;
    }
  }

  let fbRejectReason = null;
  if (isModerateGlobalShift) {
    state.laserWasActive = false;
    emitFallbackTelemetry({
      r: Math.round(peakR || frameMeanR),
      deltaR: +peakDeltaR.toFixed(1),
      deltaG: +peakDeltaG.toFixed(1),
      pureza: +peakPurity.toFixed(1),
      limiar: +redThresholdDynamic.toFixed(1),
      minDeltaR: +redMinJumpDynamic.toFixed(1),
      baselineState: "REANCHORING",
      triggerRule: null,
      rejectReason: "SHIFT"
    });
    return;
  }
  if (adapt.continuousLight) {
    state.laserWasActive = false;
    emitFallbackTelemetry({
      r: Math.round(peakR || frameMeanR),
      deltaR: +peakDeltaR.toFixed(1),
      deltaG: +peakDeltaG.toFixed(1),
      pureza: +peakPurity.toFixed(1),
      limiar: +redThresholdDynamic.toFixed(1),
      minDeltaR: +redMinJumpDynamic.toFixed(1),
      baselineState: "TRACKING",
      triggerRule: null,
      rejectReason: "CONT"
    });
    return;
  }

  if (hitCount >= 1 && hitCount <= shiftMaxHitsFb && totalWeight > 0) {
    const isDarkOnly = (redHitCount === 0 && satHitCount === 0);
    const darkCoherenceOk = !isDarkOnly || darkHitCount >= 2 || peakDarkDeltaR >= (darkMinJumpDynamic * 1.45);
    if (!darkCoherenceOk) {
      state.laserWasActive = false;
      emitFallbackTelemetry({
        r: Math.round(peakR || frameMeanR),
        deltaR: +peakDeltaR.toFixed(1),
        deltaG: +peakDeltaG.toFixed(1),
        pureza: +peakPurity.toFixed(1),
        limiar: +darkMinJumpDynamic.toFixed(1),
        minDeltaR: +darkMinJumpDynamic.toFixed(1),
        baselineState: "TRACKING",
        triggerRule: null,
        rejectReason: "DARK_1PX"
      });
      return;
    }

    const rawCamX = Math.round(weightedX / totalWeight);
    const rawCamY = Math.round(weightedY / totalWeight);
    const minSpotDist = Math.max(14, Math.round(roiW * 0.045));
    const dt = state.lastShotTimestamp > 0 ? (now - state.lastShotTimestamp) : 9999;
    const dist = Math.hypot(rawCamX - state.lastLaserTriggerX, rawCamY - state.lastLaserTriggerY);
    const isSameSpotPulse = state.laserWasActive && dist < minSpotDist && dt < 200;
    const isNewRapidDifferentSpot = dist >= minSpotDist && dt >= 120;
    const minCooldown = Math.max(state.minHumanSplitMs || 110, state.cooldownMs || 110);
    const shouldFire = (dt >= minCooldown && !isSameSpotPulse) || isNewRapidDifferentSpot;

    state.laserWasActive = true;
    adapt.baselineFreezeUntil = Math.max(adapt.baselineFreezeUntil, now + 150);
    if (isNewRapidDifferentSpot) {
      adapt.drHighStart = now;
    }
    if (shouldFire) {
      const fbRule = redHitCount > 0 ? "RED" : (satHitCount > 0 ? "SAT" : "DARK");
      state.lastLaserTriggerX = rawCamX;
      state.lastLaserTriggerY = rawCamY;
      emitFallbackTelemetry({
        r: Math.round(peakR || frameMeanR),
        deltaR: +peakDeltaR.toFixed(1),
        deltaG: +peakDeltaG.toFixed(1),
        pureza: +peakPurity.toFixed(1),
        limiar: +(fbRule === "DARK" ? darkMinJumpDynamic : redThresholdDynamic).toFixed(1),
        minDeltaR: +(fbRule === "DARK" ? darkMinJumpDynamic : redMinJumpDynamic).toFixed(1),
        baselineState: "FROZEN",
        triggerRule: fbRule,
        rejectReason: null
      });
      if (armedByRound) {
        registrarDisparo(rawCamX, rawCamY, now);
      }
      return;
    }
    fbRejectReason = "COOL";
  } else {
    state.laserWasActive = false;
    if (hitCount > shiftMaxHitsFb) fbRejectReason = "SHIFT";
    else if (propRejectedCount > 0) fbRejectReason = "PROP";
  }

  const frozen = now <= adapt.baselineFreezeUntil || hitCount > 0;
  emitFallbackTelemetry({
    r: Math.round(peakR || frameMeanR),
    deltaR: +peakDeltaR.toFixed(1),
    deltaG: +peakDeltaG.toFixed(1),
    pureza: +peakPurity.toFixed(1),
    limiar: +redThresholdDynamic.toFixed(1),
    minDeltaR: +redMinJumpDynamic.toFixed(1),
    baselineState: frozen ? "FROZEN" : "TRACKING",
    triggerRule: null,
    rejectReason: fbRejectReason
  });
  if (adaptOn && !frozen && !adapt.continuousLight && !isModerateGlobalShift) {
    const a = adaptSpeed === "fast" ? 0.10 : (adaptSpeed === "slow" ? 0.02 : 0.05);
    const k = 1 - a;
    if (!adapt.ambientInitialized) {
      adapt.ambientMeanR = frameMeanR;
      adapt.ambientMeanG = frameMeanG;
      adapt.ambientMeanB = frameMeanB;
      adapt.ambientInitialized = true;
    } else {
      adapt.ambientMeanR = adapt.ambientMeanR * k + frameMeanR * a;
      adapt.ambientMeanG = adapt.ambientMeanG * k + frameMeanG * a;
      adapt.ambientMeanB = adapt.ambientMeanB * k + frameMeanB * a;
    }
    if (lightSampleCount > 0) {
      adapt.noiseFloorDeltaR = adapt.noiseFloorDeltaR * k + (lightSumDeltaR / lightSampleCount) * a;
      adapt.noiseFloorPurity = adapt.noiseFloorPurity * k + (lightSumPurity / lightSampleCount) * a;
    }
    if (darkSampleCount > 0) {
      adapt.noiseFloorDarkDeltaR = adapt.noiseFloorDarkDeltaR * k + (darkSumDeltaR / darkSampleCount) * a;
      adapt.noiseFloorDarkPurity = adapt.noiseFloorDarkPurity * k + (darkSumPurity / darkSampleCount) * a;
    }
  }
  if (canMeasureFbPerf) {
    const tFb1 = typeof perfNowMs === "function" ? perfNowMs() : performance.now();
    recordFrameBudgetMetric("laserWorkerMs", tFb1 - tFb0);
  }
}

function registrarDisparo(camX, camY, now) {
  let targetX, targetY;

  if (state.homographyMatrix) {
    const projected = Homography.projectPoint(state.homographyMatrix, { x: camX, y: camY });
    targetX = Math.round(projected.x);
    targetY = Math.round(projected.y);

    if (targetX < -20 || targetX > state.targetWidth + 20 || targetY < -20 || targetY > state.targetHeight + 20) {
      return;
    }
  } else {
    const cw = cameraCanvas.width;
    const ch = cameraCanvas.height;
    const normX = Math.max(0, Math.min(1, (camX - cw * 0.14) / (cw * 0.72)));
    const normY = Math.max(0, Math.min(1, (camY - ch * 0.12) / (ch * 0.76)));
    targetX = Math.round(normX * state.targetWidth);
    targetY = Math.round(normY * state.targetHeight);
  }

  recordTargetPlaneShot(targetX, targetY, camX, camY, now);
}

function syncSimpleShotUI(lastShot = null) {
  const count = state.shots.length;
  const activeStage = window.TargetAnalytics?.getCurrentExamStage?.();
  const label = activeStage ? `${count}/${activeStage.totalShots} TIROS` : `${count} DISPAROS`;
  if (badgeShots) badgeShots.textContent = label;
  if (targetShotsInline) targetShotsInline.textContent = label;
  if (!window.TargetAnalytics) {
    if (statTotalShots) statTotalShots.textContent = count;
    if (statSplitTime) statSplitTime.textContent = lastShot ? `${lastShot.split} s` : "-- s";
  }
}

function rollbackRecentShots(windowMs = 250, reason = "rollback", refNow = performance.now()) {
  if (!Array.isArray(state.shots) || state.shots.length === 0) return 0;
  const cutoff = refNow - Math.max(0, Number(windowMs) || 0);
  let removeCount = 0;
  for (let i = state.shots.length - 1; i >= 0; i--) {
    if ((Number(state.shots[i].timestamp) || 0) >= cutoff) {
      removeCount += 1;
    } else {
      break;
    }
  }
  if (removeCount === 0) return 0;

  if (typeof window !== "undefined" && window.TargetAnalytics && typeof window.TargetAnalytics.removeLastShots === "function") {
    const taState = typeof window.TargetAnalytics.getState === "function" ? window.TargetAnalytics.getState() : null;
    const sameRef = taState && taState.currentShots === state.shots;
    window.TargetAnalytics.removeLastShots(removeCount);
    if (!sameRef) {
      state.shots.splice(state.shots.length - removeCount, removeCount);
    }
  } else {
    state.shots.splice(state.shots.length - removeCount, removeCount);
  }

  const lastShot = state.shots.length > 0 ? state.shots[state.shots.length - 1] : null;
  state.lastShotTimestamp = lastShot ? (Number(lastShot.timestamp) || 0) : 0;
  if (state.frameBudget && state.frameBudget.events && removeCount > 0) {
    state.frameBudget.events.hits = Math.max(0, (state.frameBudget.events.hits || 0) - removeCount);
  }

  if (typeof syncSimpleShotUI === "function") syncSimpleShotUI(lastShot);
  if (!window.TargetAnalytics && typeof document !== "undefined") {
    document.body?.classList?.toggle?.("has-shots", state.shots.length > 0);
  }
  if (typeof renderShotsTable === "function") renderShotsTable();
  if (typeof redrawTargetView === "function") redrawTargetView();
  if (typeof diagnosticsPanel !== "undefined" && diagnosticsPanel) {
    diagnosticsPanel.textContent = `Estorno (${reason}): ${removeCount} disparo(s) recente(s) descontado(s).`;
  }
  return removeCount;
}

function triggerBurstGuardPause() {
  state.laserDetectionPaused = true;
  if (typeof resetLaserBackground === "function") {
    resetLaserBackground(false);
  } else {
    state.laserBgBuffer = null;
    state.laserAdapt = null;
    state.laserWasActive = false;
    try {
      laserWorker?.postMessage({ type: "reset-bg" });
    } catch (_) {}
  }
  if (typeof emitPlotterExternalEvent === "function") {
    emitPlotterExternalEvent("BLOCKED", "BURST_GUARD", typeof perfNowMs === "function" ? perfNowMs() : performance.now());
  } else if (state.laserPlotterOpen && typeof window !== "undefined" && window.LaserPlotter?.recordExternalEvent) {
    window.LaserPlotter.recordExternalEvent("BLOCKED", "BURST_GUARD", performance.now());
  }

  if (typeof diagnosticsPanel !== "undefined" && diagnosticsPanel) {
    diagnosticsPanel.textContent = "Rajada impossível detectada (< 360ms). Disparos descontados e laser pausado.";
  }

  if (state.burstGuardTimerId) {
    clearTimeout(state.burstGuardTimerId);
  }
  state.burstGuardTimerId = setTimeout(() => {
    state.burstGuardTimerId = null;
    if (!state.isTargetLocked || state.isAutoRecalibrating || state.arucoLossPaused || state.imuMicroTremorPaused) {
      return;
    }
    if (typeof resetLaserBackground === "function") {
      resetLaserBackground(true);
    } else {
      state.laserBgBuffer = null;
      state.laserAdapt = null;
      state.laserWasActive = false;
      try {
        laserWorker?.postMessage({ type: "reset-bg" });
      } catch (_) {}
    }
    state.laserDetectionPaused = false;
  }, 450);
}

/**
 * Registra e projeta um impacto no plano canônico 600x800 do alvo.
 */
function recordTargetPlaneShot(targetX, targetY, camX = targetX, camY = targetY, now = performance.now()) {
  if (!isLaserArmedByRound()) {
    return;
  }
  const minSplit = Number(state.minHumanSplitMs) || 110;
  if (state.shots.length > 0 && state.lastShotTimestamp > 0 && (now - state.lastShotTimestamp) < minSplit) {
    if (typeof emitPlotterExternalEvent === "function") {
      emitPlotterExternalEvent("BLOCKED", "COOLDOWN", now);
    } else if (state.laserPlotterOpen && typeof window !== "undefined" && window.LaserPlotter?.recordExternalEvent) {
      window.LaserPlotter.recordExternalEvent("BLOCKED", "COOLDOWN", now);
    }
    return;
  }
  // Guarda de Rajada: >= 3 disparos em < 360ms
  if (state.shots.length >= 2) {
    const thirdShotRef = Number(state.shots[state.shots.length - 2].timestamp) || 0;
    if (thirdShotRef > 0 && (now - thirdShotRef) < 360) {
      rollbackRecentShots(360, "burst_guard", now);
      triggerBurstGuardPause();
      return;
    }
  }
  const clampedX = Math.max(0, Math.min(state.targetWidth, Math.round(targetX)));
  const clampedY = Math.max(0, Math.min(state.targetHeight, Math.round(targetY)));

  const splitTime = state.shots.length > 0
    ? ((now - state.lastShotTimestamp) / 1000).toFixed(2)
    : "0.00";

  state.lastShotTimestamp = now;

  const shot = {
    id: state.shots.length + 1,
    x: clampedX,
    y: clampedY,
    camX: camX,
    camY: camY,
    split: splitTime,
    timestamp: now
  };

  state.shots.push(shot);
  if (window.TargetAnalytics) {
    const enriched = window.TargetAnalytics.enrichAndRecordShot(shot, state.shots);
    if (enriched === null) {
      state.shots.pop();
      return;
    }
  }
  const isErrorOrMiss = Boolean(shot.penaltyReason || shot.zone === "M");
  playHitBeep(isErrorOrMiss ? 420 : 1050, isErrorOrMiss ? 90 : 50, isErrorOrMiss ? "triangle" : "sine");
  if (typeof recordPerfEvent === "function") {
    recordPerfEvent("HIT", "SHOT");
  }

  syncSimpleShotUI(shot);
  if (!window.TargetAnalytics && typeof document !== "undefined") {
    document.body?.classList?.toggle?.("has-shots", state.shots.length > 0);
  }
  renderShotsTable(shot);

  const penaltySuffix = shot.penaltyReason
    ? ` | ${shot.penaltyReason === "POS_TEMPO" ? "PÓS-TEMPO" : "COR ERRADA"} (${shot.points} pts)`
    : "";
  diagnosticsPanel.textContent = `Tiro #${shot.id} | Zona ${shot.zone || "-"} | Split: ${splitTime}s${penaltySuffix}`;

  redrawTargetView();
}

// ========================================================
// 8. Gerenciamento de Camera e Loop Principal
// ========================================================
async function listCameras() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoDevices = devices.filter(d => d.kind === "videoinput");

    cameraSelect.innerHTML = "";
    if (videoDevices.length === 0) {
      const opt = document.createElement("option");
      opt.text = "Camera Traseira (Padrao)";
      opt.value = "";
      cameraSelect.appendChild(opt);
      return;
    }

    videoDevices.forEach((device, index) => {
      const opt = document.createElement("option");
      opt.value = device.deviceId;
      const label = device.label || `Camera ${index + 1}`;
      opt.text = label;
      if (state.activeDeviceId && device.deviceId === state.activeDeviceId) {
        opt.selected = true;
      } else if (/back|traseira|environment/i.test(label) && !state.activeDeviceId) {
        opt.selected = true;
        state.activeDeviceId = device.deviceId;
      }
      cameraSelect.appendChild(opt);
    });

    if (!state.activeDeviceId && videoDevices.length > 0) {
      state.activeDeviceId = videoDevices[0].deviceId;
    }
  } catch (err) {
    console.error("Erro ao listar cameras:", err);
  }
}

function getDesiredResolution() {
  const raw = state.resolutionKey || resolutionSelect?.value || "640x480";
  const parts = raw.split("x");
  const w = parseInt(parts[0], 10) || 640;
  const h = parseInt(parts[1], 10) || 480;
  return { width: w, height: h };
}

function computeCappedCanvasSize(srcW, srcH, maxSide = 640) {
  const w = Math.max(1, Math.round(Number(srcW) || 640));
  const h = Math.max(1, Math.round(Number(srcH) || 480));
  const cap = Math.max(320, Math.round(Number(maxSide) || 640));
  const longest = Math.max(w, h);
  if (longest <= cap) {
    return { width: w, height: h };
  }
  const scale = cap / longest;
  return {
    width: Math.max(2, Math.round(w * scale)),
    height: Math.max(2, Math.round(h * scale))
  };
}

function syncCameraCanvasDimensions(desiredRes) {
  if (typeof cameraCanvas === "undefined" || !cameraCanvas) return false;
  const fallbackRes = desiredRes || (typeof getDesiredResolution === "function" ? getDesiredResolution() : { width: 640, height: 480 });
  const rawW = (typeof video !== "undefined" && video?.videoWidth) || fallbackRes.width || 640;
  const rawH = (typeof video !== "undefined" && video?.videoHeight) || fallbackRes.height || 480;
  const flags = state.perfFlags || {};
  const capEnabled = flags.capCameraCanvas !== false;
  const maxSide = flags.procMaxSide || 640;
  const target = capEnabled ? computeCappedCanvasSize(rawW, rawH, maxSide) : { width: rawW, height: rawH };

  if (cameraCanvas.width !== target.width || cameraCanvas.height !== target.height) {
    cameraCanvas.width = target.width;
    cameraCanvas.height = target.height;
    if (state.markerCache) state.markerCache.clear();
    state.lockedTargetImageData = null;
    state.lockedTargetCacheValid = false;
    if (typeof resetLaserBackground === "function") {
      resetLaserBackground(false);
    }
    return true;
  }
  return false;
}

function getMaxEffectiveZoom(stream = state.currentStream) {
  let maxHwZoom = 1.0;
  if (stream) {
    try {
      const track = stream.getVideoTracks ? stream.getVideoTracks()[0] : null;
      const caps = track && typeof track.getCapabilities === "function" ? track.getCapabilities() : null;
      if (caps && caps.zoom && typeof caps.zoom.max === "number" && caps.zoom.max > 1.0) {
        maxHwZoom = Number(caps.zoom.max);
      }
    } catch (_) {
      maxHwZoom = 1.0;
    }
  }
  const maxEffective = Math.max(4.0, Math.min(8.0, maxHwZoom));
  state.maxHwZoom = maxHwZoom;
  state.maxEffectiveZoom = maxEffective;
  if (typeof cameraZoomSlider !== "undefined" && cameraZoomSlider) {
    cameraZoomSlider.max = maxEffective.toFixed(1);
  }
  return maxEffective;
}

function isAutoZoomActive() {
  return Boolean(state.autoZoomEnabled && state.autoZoom && state.autoZoom.enabled);
}

function syncAutoZoomUI() {
  if (typeof btnZoomAuto === "undefined" || !btnZoomAuto) return;
  const active = isAutoZoomActive();
  btnZoomAuto.classList.toggle("active", active);
  btnZoomAuto.setAttribute("aria-pressed", active ? "true" : "false");
}

function setAutoZoomEnabled(enabled, reason = "") {
  const flag = Boolean(enabled);
  state.autoZoomEnabled = flag;
  if (state.autoZoom) {
    state.autoZoom.enabled = flag;
    state.autoZoom.lastReason = reason;
    if (!flag) {
      state.autoZoom.phase = "idle";
    } else if (state.autoZoom.phase === "idle") {
      state.autoZoom.phase = "exploring";
    }
  }
  syncAutoZoomUI();
}

function resetAutoZoomCycle(reEnable = false) {
  if (reEnable) {
    state.autoZoomEnabled = true;
  }
  if (state.autoZoom) {
    if (reEnable) state.autoZoom.enabled = true;
    state.autoZoom.phase = isAutoZoomActive() ? "exploring" : "idle";
    state.autoZoom.lastAdjustAt = 0;
    state.autoZoom.stepCount = 0;
    state.autoZoom.exploreIndex = 0;
    state.autoZoom.noMarkerSince = 0;
    state.autoZoom.backedOutToOne = false;
    state.autoZoom.lastReason = "";
  }
  syncAutoZoomUI();
}

function extractCornerMetricsForAutoZoom(corners, frameWidth, frameHeight) {
  if (!corners) return null;
  if (
    typeof corners.maxCoverage === "number" &&
    typeof corners.minMarginRatio === "number" &&
    typeof corners.minMarkerSidePx === "number"
  ) {
    return {
      maxCoverage: corners.maxCoverage,
      minMarginRatio: corners.minMarginRatio,
      minMarkerSidePx: corners.minMarkerSidePx,
      needsZoomIn: Boolean(corners.needsZoomIn)
    };
  }
  const oc = corners.outerCorners || corners;
  const pts = [oc.tl, oc.tr, oc.br, oc.bl].filter(Boolean);
  if (pts.length < 4 || frameWidth <= 0 || frameHeight <= 0) {
    return { maxCoverage: 0.7, minMarginRatio: 0.1, minMarkerSidePx: 30, needsZoomIn: false };
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let minMargin = Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
    const m = Math.min(p.x / frameWidth, (frameWidth - p.x) / frameWidth, p.y / frameHeight, (frameHeight - p.y) / frameHeight);
    if (m < minMargin) minMargin = m;
  }
  const maxCoverage = Math.max((maxX - minX) / frameWidth, (maxY - minY) / frameHeight);
  return {
    maxCoverage,
    minMarginRatio: minMargin,
    minMarkerSidePx: typeof corners.minMarkerSidePx === "number" ? corners.minMarkerSidePx : 32,
    needsZoomIn: Boolean(corners.needsZoomIn)
  };
}

function evaluateAutoZoom(markers, corners, frameWidth, frameHeight, now = perfNowMs()) {
  if (!isAutoZoomActive() || !state.arucoCalibrationArmed || state.isTargetLocked || state.manualCalibrationMode) {
    return { action: "disabled", zoom: Number(state.zoomLevel) || 1.0 };
  }

  const az = state.autoZoom;
  const settleMs = az.settleMs || 380;
  const currentZ = Math.max(1.0, Number(state.zoomLevel) || 1.0);
  const maxZ = getMaxEffectiveZoom();
  const round1 = v => Math.round(v * 10) / 10;

  if (az.lastAdjustAt > 0 && (now - az.lastAdjustAt) < settleMs) {
    return { action: "settling", phase: az.phase, zoom: currentZ };
  }

  // Estagio B: 4/4 ArUcos detectados -> enquadramento fino com histerese
  if (corners) {
    az.noMarkerSince = 0;
    const metrics = extractCornerMetricsForAutoZoom(corners, frameWidth, frameHeight);
    const { maxCoverage, minMarginRatio, minMarkerSidePx, needsZoomIn } = metrics;

    // 1. Muito proximo / quase cortando bordas -> zoom out primeiro
    if (maxCoverage > 0.86 || minMarginRatio < 0.04) {
      if (currentZ <= 1.05 || az.stepCount >= az.maxSteps) {
        az.phase = "settled";
        return { action: "settled", zoom: currentZ };
      }
      let nextZ = round1(Math.max(1.0, currentZ * 0.84));
      if (Math.abs(nextZ - currentZ) < 0.1) {
        nextZ = round1(Math.max(1.0, currentZ - 0.1));
      }
      az.phase = "framing";
      az.stepCount += 1;
      az.lastAdjustAt = now;
      applyCameraZoom(nextZ);
      return { action: "zoom_out", zoom: nextZ };
    }

    // 2. Zona morta + banda de histerese (55%-82% alvo, tolerando ate 86% sem oscilar)
    const inTargetBand = maxCoverage >= 0.55 && maxCoverage <= 0.82 && minMarginRatio >= 0.05 && minMarkerSidePx >= 20 && !needsZoomIn;
    const inHysteresisBand = maxCoverage >= 0.55 && maxCoverage <= 0.86 && minMarginRatio >= 0.04 && minMarkerSidePx >= 20 && !needsZoomIn;
    if (inTargetBand || inHysteresisBand) {
      az.phase = "settled";
      return { action: "settled", zoom: currentZ };
    }

    // 3. Muito distante ou marcador muito pequeno -> zoom in proporcional amortecido
    if (currentZ >= maxZ - 0.05 || az.stepCount >= az.maxSteps) {
      az.phase = "settled";
      return { action: "settled", zoom: currentZ };
    }

    const safeCov = Math.max(maxCoverage, 0.15);
    let desiredZ = currentZ * (1 + 0.7 * (0.70 / safeCov - 1));
    if (minMarkerSidePx > 0 && minMarkerSidePx < 20 && maxCoverage >= 0.55) {
      desiredZ = Math.max(desiredZ, currentZ * (22 / Math.max(8, minMarkerSidePx)));
    }
    desiredZ = Math.min(desiredZ, currentZ + 0.8);
    if (maxCoverage >= 0.35) {
      const maxSafeByCov = currentZ * (0.80 / Math.max(maxCoverage, 0.08));
      desiredZ = Math.min(desiredZ, Math.max(currentZ, maxSafeByCov));
    }

    let nextZ = round1(Math.min(maxZ, Math.max(1.0, desiredZ)));
    if (nextZ <= currentZ) {
      nextZ = round1(Math.min(maxZ, currentZ + 0.1));
    }
    if (Math.abs(nextZ - currentZ) < 0.05) {
      az.phase = "settled";
      return { action: "settled", zoom: currentZ };
    }

    az.phase = "framing";
    az.stepCount += 1;
    az.lastAdjustAt = now;
    applyCameraZoom(nextZ);
    return { action: "zoom_in", zoom: nextZ };
  }

  // Estagio A: Busca exploratoria (< 4 ArUcos)
  if (az.stepCount >= az.maxSteps) {
    return { action: "max_steps", zoom: currentZ };
  }

  const list = Array.isArray(markers) ? markers : [];
  if (list.length === 0) {
    if (az.noMarkerSince === 0) {
      az.noMarkerSince = now;
      return { action: "wait_no_marker", zoom: currentZ };
    }
    if (now - az.noMarkerSince < 700) {
      return { action: "wait_no_marker", zoom: currentZ };
    }
    if (currentZ > 1.05 && !az.backedOutToOne) {
      az.backedOutToOne = true;
      az.exploreIndex = 0;
      az.phase = "exploring";
      az.stepCount += 1;
      az.lastAdjustAt = now;
      az.noMarkerSince = now;
      applyCameraZoom(1.0);
      return { action: "explore", zoom: 1.0 };
    }

    const seq = (az.exploreSequence || [1.0, 1.5, 2.0, 2.6, 3.2, 4.0]).filter(z => z <= maxZ + 0.01);
    while (az.exploreIndex < seq.length && Math.abs(seq[az.exploreIndex] - currentZ) < 0.15) {
      az.exploreIndex += 1;
    }
    if (az.exploreIndex < seq.length) {
      const nextZ = round1(seq[az.exploreIndex]);
      az.exploreIndex += 1;
      az.phase = "exploring";
      az.stepCount += 1;
      az.lastAdjustAt = now;
      az.noMarkerSince = now;
      applyCameraZoom(nextZ);
      return { action: "explore", zoom: nextZ };
    }
    az.noMarkerSince = now;
    return { action: "explore_done", zoom: currentZ };
  }

  // 1 <= markers.length <= 3
  az.noMarkerSince = 0;
  let edgeClipped = false;
  let sideSum = 0;
  let sideCount = 0;
  for (const m of list) {
    if (!m) continue;
    if (typeof m.avgSide === "number" && m.avgSide > 0) {
      sideSum += m.avgSide;
      sideCount += 1;
    }
    if (frameWidth > 0 && frameHeight > 0) {
      const pts = Array.isArray(m.corners) && m.corners.length > 0 ? m.corners : (m.center ? [m.center] : []);
      for (const p of pts) {
        if (
          p.x < frameWidth * 0.04 || p.x > frameWidth * 0.96 ||
          p.y < frameHeight * 0.04 || p.y > frameHeight * 0.96
        ) {
          edgeClipped = true;
          break;
        }
      }
    }
    if (edgeClipped) break;
  }

  if (edgeClipped && currentZ > 1.05) {
    const nextZ = round1(Math.min(currentZ - 0.1, Math.max(1.0, currentZ * 0.80)));
    az.phase = "exploring";
    az.stepCount += 1;
    az.lastAdjustAt = now;
    applyCameraZoom(nextZ);
    return { action: "zoom_out_partial", zoom: nextZ };
  }

  const avgMarkerSidePx = sideCount > 0 ? sideSum / sideCount : 0;
  if (avgMarkerSidePx > 0 && avgMarkerSidePx < 22 && currentZ < maxZ - 0.05) {
    const nextZ = round1(Math.min(maxZ, currentZ + 0.5));
    az.phase = "exploring";
    az.stepCount += 1;
    az.lastAdjustAt = now;
    applyCameraZoom(nextZ);
    return { action: "zoom_in_partial", zoom: nextZ };
  }

  return { action: "hold_partial", zoom: currentZ };
}

function syncZoomControlsDisabled(disabled) {
  const flag = Boolean(disabled);
  if (typeof cameraZoomSlider !== "undefined" && cameraZoomSlider) cameraZoomSlider.disabled = flag;
  if (typeof btnZoomAuto !== "undefined" && btnZoomAuto) btnZoomAuto.disabled = flag;
  if (typeof zoomPresetButtons !== "undefined" && zoomPresetButtons) {
    zoomPresetButtons.forEach(btn => {
      btn.disabled = flag;
    });
  }
}

function syncZoomUI(zoomValue) {
  const z = Number(zoomValue) || 1.0;
  if (typeof cameraZoomVal !== "undefined" && cameraZoomVal) cameraZoomVal.textContent = `${z.toFixed(1)}x`;
  if (typeof cameraZoomSlider !== "undefined" && cameraZoomSlider) cameraZoomSlider.value = z.toFixed(1);
  if (typeof zoomPresetButtons !== "undefined" && zoomPresetButtons) {
    zoomPresetButtons.forEach(btn => {
      if (!btn.hasAttribute("data-zoom")) return;
      const btnZ = parseFloat(btn.getAttribute("data-zoom"));
      btn.classList.toggle("active", Math.abs(btnZ - z) < 0.08);
    });
  }
  syncAutoZoomUI();
}

async function applyCameraZoom(requestedZoom) {
  if (state.isTargetLocked) return;
  const maxZ = getMaxEffectiveZoom();
  const z = Math.max(1.0, Math.min(maxZ, Math.round((Number(requestedZoom) || 1.0) * 10) / 10));
  state.zoomLevel = z;
  if (typeof invalidatePendingArucoRequests === "function") {
    invalidatePendingArucoRequests();
  }
  if (state.markerCache && typeof state.markerCache.clear === "function") {
    state.markerCache.clear();
  }
  state.autoLockStartTime = 0;
  syncZoomUI(z);

  let hwZoom = 1.0;
  if (state.currentStream) {
    try {
      const track = state.currentStream.getVideoTracks()[0];
      const caps = track && typeof track.getCapabilities === "function" ? track.getCapabilities() : null;
      if (caps && caps.zoom && typeof caps.zoom.max === "number" && caps.zoom.max > (caps.zoom.min || 1)) {
        const minZ = Math.max(1.0, Number(caps.zoom.min) || 1.0);
        const capMaxZ = Number(caps.zoom.max);
        const hwTarget = Math.min(capMaxZ, Math.max(minZ, z));
        await track.applyConstraints({ advanced: [{ zoom: hwTarget }] });
        const applied = typeof track.getSettings === "function" ? track.getSettings().zoom : hwTarget;
        hwZoom = applied && applied >= minZ ? applied : hwTarget;
      }
    } catch (_) {
      hwZoom = 1.0;
    }
  }

  state.hwZoom = hwZoom;
  state.digitalZoom = Math.min(4.0, Math.max(1.0, z / Math.max(1.0, hwZoom)));
  if (state.markerCache && typeof state.markerCache.clear === "function") {
    state.markerCache.clear();
  }
  state.autoLockStartTime = 0;
  state.lockedTargetImageData = null;
  state.lockedTargetCacheValid = false;
  if (typeof syncCameraCanvasDimensions === "function") {
    syncCameraCanvasDimensions();
  }
  if (typeof resetLaserBackground === "function") {
    resetLaserBackground(false);
  }
}

function measureRoiMeanLuminance() {
  try {
    if (typeof cameraCanvas === "undefined" || !cameraCanvas || !cameraCanvas.width || !cameraCanvas.height) {
      return null;
    }
    const w = cameraCanvas.width;
    const h = cameraCanvas.height;
    const bounds = typeof getLaserRoiBounds === "function"
      ? getLaserRoiBounds(w, h)
      : { startX: 0, startY: 0, roiW: w, roiH: h };
    if (!bounds || bounds.roiW <= 0 || bounds.roiH <= 0) return null;
    const imgData = typeof extractLaserRoiImageData === "function"
      ? extractLaserRoiImageData(bounds.startX, bounds.startY, bounds.roiW, bounds.roiH, w, h)
      : null;
    if (!imgData || !imgData.data) return null;
    const data = imgData.data;
    let sum = 0;
    let count = 0;
    const stride = bounds.roiW * 4;
    for (let y = 0; y < bounds.roiH; y += 4) {
      const rowOff = y * stride;
      for (let x = 0; x < bounds.roiW; x += 4) {
        const idx = rowOff + (x * 4);
        sum += 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        count++;
      }
    }
    return count > 0 ? (sum / count) : null;
  } catch (_) {
    return null;
  }
}

async function applyCameraHardwareLock(locked) {
  if (state.ispVerifyTimerId) {
    clearTimeout(state.ispVerifyTimerId);
    state.ispVerifyTimerId = null;
  }
  if (!state.currentStream) return;
  const safeMode = Boolean(state.perfFlags && state.perfFlags.safeIspLock);
  let aeLockedOk = false;

  try {
    const track = state.currentStream.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== "function") return;
    const caps = track.getCapabilities() || {};
    const settingsBefore = typeof track.getSettings === "function" ? (track.getSettings() || {}) : {};
    const adv = {};

    if (locked) {
      const lumBefore = safeMode ? measureRoiMeanLuminance() : null;

      if (Array.isArray(caps.focusMode) && caps.focusMode.includes("manual")) {
        adv.focusMode = "manual";
        if (safeMode && typeof settingsBefore.focusDistance === "number") {
          adv.focusDistance = settingsBefore.focusDistance;
        }
      }
      if (Array.isArray(caps.whiteBalanceMode) && caps.whiteBalanceMode.includes("manual")) {
        adv.whiteBalanceMode = "manual";
        if (safeMode && typeof settingsBefore.colorTemperature === "number") {
          adv.colorTemperature = settingsBefore.colorTemperature;
        }
      }
      if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes("manual")) {
        if (safeMode) {
          // Nunca trava exposureMode em manual sem exposureTime valido
          if (typeof settingsBefore.exposureTime === "number") {
            adv.exposureMode = "manual";
            adv.exposureTime = settingsBefore.exposureTime;
            if (typeof settingsBefore.iso === "number") {
              adv.iso = settingsBefore.iso;
            }
          }
        } else if (state.exposureDimming > 0) {
          adv.exposureMode = "manual";
        }
      }

      if (Object.keys(adv).length > 0) {
        await track.applyConstraints({ advanced: [adv] });
      }

      if (safeMode && adv.exposureMode === "manual") {
        if (typeof setTimeout === "function" && typeof video !== "undefined" && video && video.readyState >= 2) {
          await new Promise((resolve) => {
            state.ispVerifyTimerId = setTimeout(() => {
              state.ispVerifyTimerId = null;
              resolve();
            }, 120);
          });
        }
        const settingsAfter = typeof track.getSettings === "function" ? (track.getSettings() || {}) : {};
        const lumAfter = measureRoiMeanLuminance();
        const lumaOk = lumBefore === null || lumAfter === null || Math.abs(lumAfter - lumBefore) <= 12;
        if (settingsAfter.exposureMode === "manual" && lumaOk && state.isTargetLocked) {
          aeLockedOk = true;
        } else {
          // Reverte para continuous se divergir ou driver ignorar
          const revertAdv = {};
          if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes("continuous")) {
            revertAdv.exposureMode = "continuous";
          }
          if (Array.isArray(caps.whiteBalanceMode) && caps.whiteBalanceMode.includes("continuous")) {
            revertAdv.whiteBalanceMode = "continuous";
          }
          if (Array.isArray(caps.focusMode) && caps.focusMode.includes("continuous")) {
            revertAdv.focusMode = "continuous";
          }
          if (Object.keys(revertAdv).length > 0) {
            await track.applyConstraints({ advanced: [revertAdv] }).catch(() => {});
          }
          aeLockedOk = false;
        }
      } else if (!safeMode) {
        const settingsAfter = typeof track.getSettings === "function" ? (track.getSettings() || {}) : {};
        aeLockedOk = settingsAfter.exposureMode === "manual";
      }
    } else {
      if (Array.isArray(caps.focusMode) && caps.focusMode.includes("continuous")) {
        adv.focusMode = "continuous";
      }
      if (Array.isArray(caps.whiteBalanceMode) && caps.whiteBalanceMode.includes("continuous")) {
        adv.whiteBalanceMode = "continuous";
      }
      if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes("continuous")) {
        adv.exposureMode = "continuous";
      }
      if (Object.keys(adv).length > 0) {
        await track.applyConstraints({ advanced: [adv] });
      }
    }
  } catch (_) {}

  await applyHardwareExposure(locked ? state.exposureDimming : 0);
  if (typeof updateCameraCapabilitiesSnapshot === "function") {
    updateCameraCapabilitiesSnapshot(state.currentStream, Boolean(locked) && aeLockedOk);
  }
  if (locked && typeof resetLaserBackground === "function") {
    resetLaserBackground(false);
  }
}

async function _openCameraStream(deviceId, res, targetFps) {
  const useCropAndScale = (!state.perfFlags || state.perfFlags.cropAndScale !== false) && !state.cropAndScaleFallbackNone;
  const buildConstraints = (strictMode) => {
    const videoCfg = {
      width: { ideal: res.width },
      height: { ideal: res.height },
      frameRate: strictMode
        ? { ideal: targetFps, min: targetFps >= 30 ? 24 : 10 }
        : { ideal: targetFps }
    };
    if (strictMode && useCropAndScale) {
      videoCfg.resizeMode = { ideal: "crop-and-scale" };
    }
    if (deviceId) {
      videoCfg.deviceId = { exact: deviceId };
    } else {
      videoCfg.facingMode = { ideal: "environment" };
    }
    return { audio: false, video: videoCfg };
  };

  try {
    return await navigator.mediaDevices.getUserMedia(buildConstraints(true));
  } catch (err) {
    if (err && (err.name === "OverconstrainedError" || err.name === "ConstraintNotSatisfiedError")) {
      return await navigator.mediaDevices.getUserMedia(buildConstraints(false));
    }
    throw err;
  }
}

async function verifyAndAdjustCropAndScale(stream, desiredRes) {
  try {
    const track = stream && stream.getVideoTracks ? stream.getVideoTracks()[0] : null;
    if (!track || typeof track.getSettings !== "function" || typeof track.applyConstraints !== "function") return;
    const settings = track.getSettings() || {};
    if (settings.resizeMode !== "crop-and-scale" || !settings.width || !settings.height || !desiredRes?.width || !desiredRes?.height) {
      return;
    }
    const reqRatio = desiredRes.width / desiredRes.height;
    const gotRatio = settings.width / settings.height;
    const severelyCropped = Math.abs(gotRatio - reqRatio) > 0.45 || settings.width < Math.min(320, desiredRes.width * 0.5);
    if (severelyCropped) {
      state.cropAndScaleFallbackNone = true;
      await track.applyConstraints({ resizeMode: "none" });
    }
  } catch (_) {}
}

function updateHardwareTelemetry(stream, targetFps) {
  const track = stream && stream.getVideoTracks ? stream.getVideoTracks()[0] : null;
  const settings = track && typeof track.getSettings === "function" ? track.getSettings() : {};
  const hwFps = settings.frameRate ? Math.round(settings.frameRate) : 0;
  state.hwFrameRate = hwFps;
  if (typeof updateCameraCapabilitiesSnapshot === "function") {
    updateCameraCapabilitiesSnapshot(stream);
  }

  const w = cameraCanvas.width || settings.width || 640;
  const h = cameraCanvas.height || settings.height || 480;
  cameraResLabel.textContent = hwFps > 0
    ? `${w}x${h} @ ${hwFps}Hz`
    : `${w}x${h} @ ${targetFps}p`;

  if (hwFps > 0 && hwFps < 22 && targetFps >= 30 && w >= 1280) {
    diagnosticsPanel.textContent = `Câmera entregando ${hwFps} FPS em ${w}x${h}. Dica: selecione 960x540 ou 640x480 em Ajustes para liberar mais FPS.`;
  } else {
    diagnosticsPanel.textContent = `Camera ativa: ${w}x${h}${hwFps ? ` (${hwFps} FPS hardware)` : ""}. Aponte para o alvo.`;
  }
}

function clearCameraError() {
  if (cameraErrorBanner) cameraErrorBanner.hidden = true;
  if (cameraErrorTitle) cameraErrorTitle.textContent = "";
  if (cameraErrorMsg) cameraErrorMsg.textContent = "";
}

function showCameraError(title, message) {
  if (!cameraErrorBanner) return;
  if (cameraErrorTitle) cameraErrorTitle.textContent = title || "Falha ao acessar a câmera";
  if (cameraErrorMsg) cameraErrorMsg.textContent = message || "";
  cameraErrorBanner.hidden = false;
}

function formatCameraError(err) {
  const name = err && err.name ? String(err.name) : "";
  const host = typeof location !== "undefined" ? location.hostname : "";
  const isLocalHost = host === "localhost" || host === "127.0.0.1";
  const insecureCtx = typeof window !== "undefined" && window.isSecureContext === false && !isLocalHost;

  if (insecureCtx || name === "SecurityError" || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    return {
      title: "Contexto HTTPS obrigatório",
      message: "O navegador bloqueia a câmera em HTTP inseguro. Acesse via HTTPS ou localhost.",
      statusText: "ERRO HTTPS"
    };
  }
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return {
      title: "Permissão de câmera negada",
      message: "Autorize o acesso à câmera nas permissões do navegador e tente novamente.",
      statusText: "PERMISSAO NEGADA"
    };
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return {
      title: "Nenhuma câmera encontrada",
      message: "Nenhum dispositivo de vídeo foi detectado. Conecte uma câmera e tente novamente.",
      statusText: "SEM CAMERA"
    };
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return {
      title: "Câmera em uso ou indisponível",
      message: "O sensor está bloqueado por outro aplicativo ou aba. Feche-o e tente novamente.",
      statusText: "CAMERA OCUPADA"
    };
  }
  if (name === "OverconstrainedError" || name === "ConstraintNotSatisfiedError") {
    return {
      title: "Configuração incompatível",
      message: "A lente selecionada não suporta esta resolução/FPS. Tente outra lente ou reduza em Ajustes.",
      statusText: "CONFIG INCOMPATIVEL"
    };
  }
  return {
    title: "Falha ao iniciar câmera",
    message: (err && err.message) ? err.message : "Erro desconhecido ao abrir o sensor de vídeo.",
    statusText: "ERRO CAMERA"
  };
}

async function startCamera(deviceId = null) {
  stopCamera();
  clearCameraError();

  const cameraWrapper = document.querySelector("#panel-camera .canvas-wrapper");
  if (cameraWrapper) cameraWrapper.classList.add("loading");
  updateStatusBadge(false, "CONECTANDO...");

  state.arucoCalibrationArmed = false;
  const targetFps = state.targetFps || 15;
  const desiredRes = getDesiredResolution();
  state.laserIntervalMs = targetFps >= 60 ? 0 : Math.max(15, Math.round(1000 / targetFps) - 4);
  state.arucoIntervalMs = Math.max(80, Math.round(1000 / Math.min(targetFps, 12)));
  if (cameraFpsVal) cameraFpsVal.textContent = `0 FPS (Alvo: ${targetFps} FPS)`;
  if (cameraArucoState) cameraArucoState.textContent = "ENQUADRAMENTO (AGUARDANDO CALIBRAÇÃO)";
  syncArucoCalibrationButtonUI();

  try {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
      const apiErr = new Error("API navigator.mediaDevices.getUserMedia indisponível neste contexto.");
      apiErr.name = "SecurityError";
      throw apiErr;
    }

    diagnosticsPanel.textContent = `Conectando sensor ${desiredRes.width}x${desiredRes.height} (${targetFps} FPS)...`;
    const stream = await _openCameraStream(deviceId, desiredRes, targetFps);
    state.currentStream = stream;

    const videoTrack = stream.getVideoTracks ? stream.getVideoTracks()[0] : null;
    if (videoTrack) {
      const trackSettings = typeof videoTrack.getSettings === "function" ? videoTrack.getSettings() : {};
      state.activeDeviceId = trackSettings.deviceId || deviceId || state.activeDeviceId;
      videoTrack.onmute = () => {
        if (!state.isStreaming) return;
        state.cameraMutedInBackground = true;
        if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
        if (typeof reopenCameraAfterBackground === "function") {
          reopenCameraAfterBackground();
        }
      };
      videoTrack.onunmute = () => {
        state.cameraMutedInBackground = false;
      };
      videoTrack.onended = () => {
        if (!state.isStreaming) return;
        if (typeof document !== "undefined" && document.visibilityState === "hidden") {
          state.cameraEndedInBackground = true;
          return;
        }
        stopCamera();
        if (state.isTargetLocked) {
          state.isTargetLocked = false;
          state.homographyMatrix = null;
          state.targetCorners = null;
          if (typeof document !== "undefined") {
            document.body?.classList?.remove?.("is-target-locked");
          }
          syncZoomControlsDisabled(false);
        }
        if (cameraPermissionGate) cameraPermissionGate.style.display = "flex";
        if (cameraLiveArea) cameraLiveArea.style.display = "none";
        showCameraError(
          "Sinal de câmera interrompido",
          "A conexão com o sensor de vídeo foi encerrada pelo sistema. Clique para reativar."
        );
        updateStatusBadge(false, "SINAL PERDIDO");
        diagnosticsPanel.textContent = "Sinal de câmera interrompido pelo sistema.";
        switchTab("tab-camera");
      };
    }

    await new Promise((resolve) => {
      let resolved = false;
      const done = () => {
        if (resolved) return;
        resolved = true;
        resolve();
      };
      video.onloadedmetadata = done;
      video.srcObject = stream;
      if (video.readyState >= 1) done();
      setTimeout(done, 1500);
    });
    await video.play().catch(() => {});

    state.isStreaming = true;
    state.appBackgroundPaused = false;
    state.cameraMutedInBackground = false;
    state.cameraEndedInBackground = false;
    state.autoPerfEvalStartAt = perfNowMs();
    state.autoPerfResolvedProfile = null;
    state.lastProcessedVideoTime = -1;
    state.lastRenderTimestamp = 0;
    state.lastFrameTime = performance.now();
    state.frameCount = 0;
    state.arucoWorkerBusy = false;
    state.arucoInFlightId = 0;
    state.arucoInFlightAt = 0;
    if (typeof invalidatePendingArucoRequests === "function") {
      invalidatePendingArucoRequests();
    } else {
      state.arucoMinValidRequestId = (state.arucoRequestSeq || 0) + 1;
      state.opticalWatchdogPending = false;
    }
    if (state.ispLockTimerId) {
    clearTimeout(state.ispLockTimerId);
    state.ispLockTimerId = null;
  }
  if (state.ispVerifyTimerId) {
    clearTimeout(state.ispVerifyTimerId);
    state.ispVerifyTimerId = null;
  }
  state.laserWorkerBusy = false;
    if (state.frameBudget && state.frameBudget.videoFrames) {
      state.frameBudget.videoFrames.lastPresentedFrames = null;
    }

    if (cameraPermissionGate) cameraPermissionGate.style.display = "none";
    if (cameraLiveArea) cameraLiveArea.style.display = "flex";
    if (typeof document !== "undefined") {
      document.body?.classList?.add?.("is-camera-on");
    }

    updateStatusBadge(true, "CAMERA ATIVA");

    if (typeof verifyAndAdjustCropAndScale === "function") {
      await verifyAndAdjustCropAndScale(stream, desiredRes);
    }
    if (typeof syncCameraCanvasDimensions === "function") {
      syncCameraCanvasDimensions(desiredRes);
    } else {
      cameraCanvas.width = video.videoWidth || desiredRes.width;
      cameraCanvas.height = video.videoHeight || desiredRes.height;
    }
    updateHardwareTelemetry(stream, targetFps);
    await applyCameraZoom(state.zoomLevel || 1.0);
    syncZoomControlsDisabled(false);

    if (cameraWrapper) cameraWrapper.classList.remove("loading");
    await listCameras();

    if (!workersSupported) {
      initWorkers();
    }

    ScreenKeepAwake.requestWakeLock();
    startVideoCaptureLoop();
  } catch (err) {
    console.error("Erro camera:", err);
    if (cameraWrapper) cameraWrapper.classList.remove("loading");
    const info = formatCameraError(err);
    updateStatusBadge(false, info.statusText);
    if (cameraPermissionGate) cameraPermissionGate.style.display = "flex";
    if (cameraLiveArea) cameraLiveArea.style.display = "none";
    if (cameraErrorBanner) {
      showCameraError(info.title, info.message);
    }
    diagnosticsPanel.textContent = `${info.title}: ${info.message}`;
  }
}

async function applyCameraFpsProfile(newFps) {
  state.targetFps = newFps;
  state.laserIntervalMs = newFps >= 60 ? 0 : Math.max(15, Math.round(1000 / newFps) - 4);
  state.arucoIntervalMs = Math.max(80, Math.round(1000 / Math.min(newFps, 12)));
  if (cameraFpsVal) cameraFpsVal.textContent = `${state.currentFps} FPS (Alvo: ${newFps} FPS)`;

  if (state.currentStream) {
    try {
      const track = state.currentStream.getVideoTracks()[0];
      if (track && typeof track.applyConstraints === "function") {
        const desiredRes = getDesiredResolution();
        const constraints = {
          width: { ideal: desiredRes.width },
          height: { ideal: desiredRes.height },
          frameRate: newFps >= 30
            ? { ideal: newFps, min: Math.min(newFps, 24) }
            : { ideal: newFps, max: newFps }
        };
        if ((!state.perfFlags || state.perfFlags.cropAndScale !== false) && !state.cropAndScaleFallbackNone) {
          constraints.resizeMode = { ideal: "crop-and-scale" };
        }
        await track.applyConstraints(constraints);
        if (!state.isTargetLocked && typeof syncCameraCanvasDimensions === "function") {
          syncCameraCanvasDimensions(desiredRes);
        }
        updateHardwareTelemetry(state.currentStream, newFps);
        return;
      }
    } catch (_) {
      startCamera(cameraSelect.value || state.activeDeviceId);
    }
  }
}

async function applyCameraResolution(resKey) {
  state.resolutionKey = resKey || "640x480";
  if (state.isTargetLocked) {
    unlockTarget();
  }
  if (state.isStreaming) {
    await startCamera(cameraSelect.value || state.activeDeviceId);
  }
}

async function applyHardwareExposure(dimmingPercent) {
  if (!state.currentStream) return;
  try {
    const track = state.currentStream.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== "function") return;
    const caps = track.getCapabilities();
    const advanced = {};

    if (caps.exposureCompensation) {
      const minExp = typeof caps.exposureCompensation.min === "number" ? caps.exposureCompensation.min : -2;
      const maxExp = typeof caps.exposureCompensation.max === "number" ? caps.exposureCompensation.max : 0;
      const neutralExp = Math.max(minExp, Math.min(maxExp, 0));
      const clampedDim = Math.max(0, Math.min(100, Number(dimmingPercent) || 0));
      const targetExp = neutralExp - (clampedDim / 100) * (neutralExp - minExp);
      advanced.exposureCompensation = Math.max(minExp, Math.min(maxExp, targetExp));
    }
    if (Object.keys(advanced).length > 0) {
      await track.applyConstraints({ advanced: [advanced] });
    }
  } catch (_) {}
}

function stopCamera() {
  if (state.videoFrameCallbackId && typeof video.cancelVideoFrameCallback === "function") {
    try {
      video.cancelVideoFrameCallback(state.videoFrameCallbackId);
    } catch (_) {}
    state.videoFrameCallbackId = null;
  }
  if (state.currentStream) {
    state.currentStream.getTracks().forEach(t => {
      t.onended = null;
      t.stop();
    });
    state.currentStream = null;
  }
  state.isStreaming = false;
  if (typeof document !== "undefined") {
    document.body?.classList?.remove?.("is-camera-on");
  }
  state.renderLoopRunning = false;
  state.currentFps = 0;
  state.hwFrameRate = 0;
  if (state.frameBudget && state.frameBudget.videoFrames) {
    state.frameBudget.videoFrames.lastPresentedFrames = null;
  }
  if (badgeFps) badgeFps.textContent = "0 FPS";
  if (cameraFpsVal) cameraFpsVal.textContent = `0 FPS (Alvo: ${state.targetFps || 15} FPS)`;
  updateStatusBadge(false, "AGUARDANDO");
}

const STATUS_BADGE_MAP = {
  "AGUARDANDO": "DESLIGADA",
  "CAMERA ATIVA": "ENQUADRAR",
  "CÂMERA ATIVA": "ENQUADRAR",
  "ALVO TRAVADO": "PRONTO",
  "RECALIBRADO — PRONTO": "PRONTO",
  "EM RODADA": "EM RODADA",
  "RODADA EM CURSO": "EM RODADA"
};

function updateStatusBadge(active, text) {
  if (!badgeStatus) return;
  const raw = String(text || "").trim();
  const isRoundActive = typeof document !== "undefined" && Boolean(document.body?.classList?.contains?.("is-round-active"));
  let mapped = STATUS_BADGE_MAP[raw] || raw;
  if (isRoundActive && active && (raw === "ALVO TRAVADO" || raw === "RECALIBRADO — PRONTO" || raw === "CAMERA ATIVA" || raw === "CÂMERA ATIVA")) {
    mapped = "EM RODADA";
  }
  badgeStatus.textContent = mapped;
  if (statusDot) {
    statusDot.classList.toggle("online", Boolean(active));
  }
}
if (typeof window !== "undefined") {
  window.updateStatusBadge = updateStatusBadge;
}

function applyViewMode(mode) {
  if (mode === "target") {
    switchTab("tab-alvo");
  } else if (mode === "camera" || mode === "searching") {
    switchTab("tab-camera");
  }
}

function processCameraFrame(now, forceNewFrame = false, frameTs = now) {
  if (state.appBackgroundPaused) return;
  if (video.paused && state.currentStream) {
    video.play().catch(() => {});
  }

  const targetFps = state.targetFps || 15;
  const slackMs = targetFps <= 15 ? 10 : 5;
  const minFrameInterval = targetFps >= 60 ? 0 : Math.max(0, (1000 / targetFps) - slackMs);
  if (minFrameInterval > 0 && (now - state.lastRenderTimestamp) < minFrameInterval) {
    return;
  }

  const currentVideoTime = video.currentTime;
  const hasNewVideoFrame = forceNewFrame || (currentVideoTime !== state.lastProcessedVideoTime) || (now - state.lastRenderTimestamp > Math.max(30, minFrameInterval));
  if (!hasNewVideoFrame || video.readyState < 2) {
    return;
  }

  state.lastProcessedVideoTime = currentVideoTime;
  state.lastRenderTimestamp = now;

  // Calculo de FPS Real Processado
  state.frameCount++;
  const elapsed = now - state.lastFrameTime;
  if (elapsed >= 1000) {
    state.currentFps = Math.round((state.frameCount * 1000) / elapsed);
    if (badgeFps) badgeFps.textContent = `${state.currentFps} FPS`;
    if (cameraFpsVal) cameraFpsVal.textContent = `${state.currentFps} FPS (Alvo: ${targetFps} FPS)`;
    state.frameCount = 0;
    state.lastFrameTime = now;
    if (typeof evaluateAutoPerfProfile === "function") {
      evaluateAutoPerfProfile(now);
    }
  }

  // So copia o frame completo quando buscando ArUcos ou com aba Camera aberta
  if (!state.isTargetLocked && typeof syncCameraCanvasDimensions === "function") {
    syncCameraCanvasDimensions();
  }
  const needsFullCameraDraw = !state.isTargetLocked || document.body.classList.contains("tab-camera");
  if (needsFullCameraDraw) {
    const canMeasureDraw = typeof recordFrameBudgetMetric === "function";
    const tDraw0 = canMeasureDraw ? (typeof perfNowMs === "function" ? perfNowMs() : performance.now()) : 0;
    drawCameraView(cameraCtx, cameraCanvas.width, cameraCanvas.height);
    if (canMeasureDraw) {
      const tDraw1 = typeof perfNowMs === "function" ? perfNowMs() : performance.now();
      recordFrameBudgetMetric("drawMs", tDraw1 - tDraw0);
    }
  }

  if (!state.isTargetLocked) {
    if (state.arucoCalibrationArmed && !state.manualCalibrationMode && now - state.lastArucoCheckTime >= state.arucoIntervalMs) {
      state.lastArucoCheckTime = now;
      processTargetDetection(now);
    }
    drawTargetTrackingOverlay();
  } else {
    runOpticalDriftWatchdog(now);
    detectLaserImpulse(now, frameTs);
  }
}

function startVideoCaptureLoop() {
  state.renderLoopRunning = true;
  const supportsRvfc = typeof video.requestVideoFrameCallback === "function";

  if (supportsRvfc) {
    const onVideoFrame = (now, metadata) => {
      if (!state.isStreaming) {
        state.renderLoopRunning = false;
        state.videoFrameCallbackId = null;
        return;
      }
      let isDuplicateRvfcFrame = false;
      if (metadata && typeof metadata.presentedFrames === "number") {
        if (state.lastVideoFrameMeta &&
            state.lastVideoFrameMeta.presentedFrames === metadata.presentedFrames &&
            state.lastVideoFrameMeta.mediaTime === metadata.mediaTime) {
          isDuplicateRvfcFrame = true;
        } else {
          const fb = typeof ensureFrameBudgetState === "function" ? ensureFrameBudgetState() : state.frameBudget;
          if (fb && fb.videoFrames) {
            const vf = fb.videoFrames;
            if (vf.lastPresentedFrames !== null && metadata.presentedFrames > vf.lastPresentedFrames) {
              const delta = metadata.presentedFrames - vf.lastPresentedFrames;
              vf.presentedTotal += 1;
              if (delta > 1) {
                vf.droppedTotal += (delta - 1);
              }
            } else if (vf.lastPresentedFrames === null) {
              vf.presentedTotal += 1;
            }
            vf.lastPresentedFrames = metadata.presentedFrames;
          }
          state.lastVideoFrameMeta = {
            presentedFrames: metadata.presentedFrames,
            captureTime: metadata.captureTime,
            expectedDisplayTime: metadata.expectedDisplayTime,
            mediaTime: metadata.mediaTime
          };
        }
      }
      if (!isDuplicateRvfcFrame) {
        const frameTs = (metadata && (typeof metadata.captureTime === "number"
          ? metadata.captureTime
          : (typeof metadata.expectedDisplayTime === "number" ? metadata.expectedDisplayTime : null))) || now;
        state.lastVideoFrameTs = frameTs;
        try {
          processCameraFrame(now, true, frameTs);
        } catch (err) {
          console.error("Erro recuperado no videoFrameCallback:", err);
        }
      }
      state.videoFrameCallbackId = video.requestVideoFrameCallback(onVideoFrame);
    };
    state.videoFrameCallbackId = video.requestVideoFrameCallback(onVideoFrame);
    return;
  }

  requestAnimationFrame(renderLoop);
}

// Loop Fallback rAF (navegadores sem requestVideoFrameCallback)
function renderLoop(now) {
  if (!state.isStreaming) {
    state.renderLoopRunning = false;
    return;
  }
  state.renderLoopRunning = true;

  try {
    processCameraFrame(now, false);
  } catch (err) {
    console.error("Erro recuperado no renderLoop:", err);
  }

  requestAnimationFrame(renderLoop);
}

// ========================================================
// 9. Eventos de Interface e Calibracao Manual
// ========================================================
cameraCanvas.addEventListener("pointerdown", (e) => {
  if (!state.manualCalibrationMode) return;

  const rect = cameraCanvas.getBoundingClientRect();
  const canvasRatio = cameraCanvas.width / (cameraCanvas.height || 1);
  const rectRatio = rect.width / (rect.height || 1);
  let renderW = rect.width;
  let renderH = rect.height;
  let offsetX = 0;
  let offsetY = 0;
  if (Math.abs(canvasRatio - rectRatio) > 0.01) {
    if (canvasRatio > rectRatio) {
      renderH = rect.width / canvasRatio;
      offsetY = (rect.height - renderH) / 2;
    } else {
      renderW = rect.height * canvasRatio;
      offsetX = (rect.width - renderW) / 2;
    }
  }
  const clickX = Math.max(0, Math.min(cameraCanvas.width - 1, Math.round(((e.clientX - rect.left - offsetX) / renderW) * cameraCanvas.width)));
  const clickY = Math.max(0, Math.min(cameraCanvas.height - 1, Math.round(((e.clientY - rect.top - offsetY) / renderH) * cameraCanvas.height)));

  state.manualPoints.push({ x: clickX, y: clickY });
  playHitBeep(1400, 50);

  const labels = ["Superior Esquerdo (TL)", "Superior Direito (TR)", "Inferior Direito (BR)", "Inferior Esquerdo (BL)"];
  if (state.manualPoints.length < 4) {
    const nextIdx = state.manualPoints.length;
    if (guideInstruction) {
      guideInstruction.textContent = `MANUAL ${nextIdx + 1}/4: ${labels[nextIdx]}`;
      guideInstruction.style.color = "#ffb300";
    }
    if (cameraArucoState) cameraArucoState.textContent = `MANUAL: ${nextIdx}/4 PONTOS`;
    diagnosticsPanel.textContent = `Ponto ${nextIdx}/4 marcado. Clique no canto: ${labels[nextIdx]}`;
  } else {
    // 4 pontos clicados -> Trava o alvo!
    const corners = {
      tl: state.manualPoints[0],
      tr: state.manualPoints[1],
      br: state.manualPoints[2],
      bl: state.manualPoints[3],
      modelName: "CALIBRACAO MANUAL"
    };
    state.manualCalibrationMode = false;
    lockTargetWithCorners(corners);
    diagnosticsPanel.textContent = "Alvo calibrado manualmente com sucesso!";
  }
});

function normalizeAngleDeltaDeg(a, b) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

async function requestImuPermissions() {
  try {
    if (typeof DeviceMotionEvent !== "undefined" && typeof DeviceMotionEvent.requestPermission === "function") {
      await DeviceMotionEvent.requestPermission();
    }
  } catch (_) {}
  try {
    if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
      await DeviceOrientationEvent.requestPermission();
    }
  } catch (_) {}
}

const DEFAULT_IMU_CONFIG = {
  accelThreshold: 0.7,
  gyroThreshold: 6.0,
  orientThreshold: 1.5
};

const _imuThresholdsScratch = {
  accelLimit: 0.7,
  gyroLimit: 6.0,
  orientLimit: 1.5,
  accelStable: 0.315,
  gyroStable: 2.7
};

function getImuThresholds() {
  const cfg = state.imuConfig || DEFAULT_IMU_CONFIG;
  const accelLimit = Math.max(0.2, Math.min(3.0, Number(cfg.accelThreshold) || DEFAULT_IMU_CONFIG.accelThreshold));
  const gyroLimit = Math.max(1.5, Math.min(25.0, Number(cfg.gyroThreshold) || DEFAULT_IMU_CONFIG.gyroThreshold));
  const orientLimit = Math.max(0.5, Math.min(8.0, Number(cfg.orientThreshold) || DEFAULT_IMU_CONFIG.orientThreshold));
  if (typeof _imuThresholdsScratch !== "undefined") {
    _imuThresholdsScratch.accelLimit = accelLimit;
    _imuThresholdsScratch.gyroLimit = gyroLimit;
    _imuThresholdsScratch.orientLimit = orientLimit;
    _imuThresholdsScratch.accelStable = Math.max(0.1, accelLimit * 0.45);
    _imuThresholdsScratch.gyroStable = Math.max(0.8, gyroLimit * 0.45);
    return _imuThresholdsScratch;
  }
  return {
    accelLimit,
    gyroLimit,
    orientLimit,
    accelStable: Math.max(0.1, accelLimit * 0.45),
    gyroStable: Math.max(0.8, gyroLimit * 0.45)
  };
}

function syncImuConfigUI() {
  const cfg = state.imuConfig || DEFAULT_IMU_CONFIG;
  if (sliderImuAccel) sliderImuAccel.value = String(cfg.accelThreshold);
  if (imuAccelVal) imuAccelVal.textContent = `${Number(cfg.accelThreshold).toFixed(1)} m/s²`;
  if (sliderImuGyro) sliderImuGyro.value = String(cfg.gyroThreshold);
  if (imuGyroVal) imuGyroVal.textContent = `${Number(cfg.gyroThreshold).toFixed(1)} °/s`;
  if (sliderImuOrient) sliderImuOrient.value = String(cfg.orientThreshold);
  if (imuOrientVal) imuOrientVal.textContent = `${Number(cfg.orientThreshold).toFixed(1)}°`;
}

function triggerImuMicroTremorPause(reason = "imu_micro_tremor") {
  if (!state.isTargetLocked || state.isAutoRecalibrating || state.pendingPostMotionRecalibration) return;
  if (typeof isPostCompletedRoundIdle === "function" && isPostCompletedRoundIdle()) return;
  state.laserDetectionPaused = true;
  state.imuMicroTremorPaused = true;
  state.imuMicroTremorLastAt = performance.now();
  if (typeof resetLaserBackground === "function") {
    resetLaserBackground(false);
  } else {
    state.laserBgBuffer = null;
    state.laserAdapt = null;
    state.laserWasActive = false;
    try {
      laserWorker?.postMessage({ type: "reset-bg" });
    } catch (_) {}
  }
  if (typeof emitPlotterExternalEvent === "function") {
    emitPlotterExternalEvent("BLOCKED", "IMU", state.imuMicroTremorLastAt);
  } else if (state.laserPlotterOpen && typeof window !== "undefined" && window.LaserPlotter?.recordExternalEvent) {
    window.LaserPlotter.recordExternalEvent("BLOCKED", "IMU", state.imuMicroTremorLastAt);
  }
  if (typeof rollbackRecentShots === "function") {
    rollbackRecentShots(250, reason);
  }

  if (typeof diagnosticsPanel !== "undefined" && diagnosticsPanel) {
    diagnosticsPanel.textContent = `Micro-tremor detectado (${reason}). Laser pausado brevemente...`;
  }

  if (state.imuMicroTremorTimerId) {
    clearTimeout(state.imuMicroTremorTimerId);
  }
  state.imuMicroTremorTimerId = setTimeout(() => {
    state.imuMicroTremorTimerId = null;
    if (!state.isTargetLocked || state.isAutoRecalibrating || state.pendingPostMotionRecalibration) {
      if (state.ispLockTimerId) {
    clearTimeout(state.ispLockTimerId);
    state.ispLockTimerId = null;
  }
  if (state.ispVerifyTimerId) {
    clearTimeout(state.ispVerifyTimerId);
    state.ispVerifyTimerId = null;
  }
  state.imuMicroTremorPaused = false;
      return;
    }
    if (state.imuMotionStreak > 0 || state.arucoLossPaused) {
      return;
    }
    if (typeof resetLaserBackground === "function") {
      resetLaserBackground(true);
    } else {
      state.laserBgBuffer = null;
      state.laserAdapt = null;
      state.laserWasActive = false;
      try {
        laserWorker?.postMessage({ type: "reset-bg" });
      } catch (_) {}
    }
    if (typeof rollbackRecentShots === "function") {
      rollbackRecentShots(250, "aruco_lost");
    }
    if (state.ispLockTimerId) {
    clearTimeout(state.ispLockTimerId);
    state.ispLockTimerId = null;
  }
  if (state.ispVerifyTimerId) {
    clearTimeout(state.ispVerifyTimerId);
    state.ispVerifyTimerId = null;
  }
  state.imuMicroTremorPaused = false;
    state.laserDetectionPaused = false;
    state.opticalWatchdogForceNext = true;
    state.opticalWatchdogLastCheck = 0;
    if (typeof diagnosticsPanel !== "undefined" && diagnosticsPanel) {
      diagnosticsPanel.textContent = "Estabilizado após micro-tremor. Detecção retomada.";
    }
  }, 400);
}

function handleDeviceMotion(event) {
  if (!state.imuMonitoringActive || !event) return;
  state.imuHasData = true;

  let ax = 0;
  let ay = 0;
  let az = 0;
  const acc = event.acceleration;
  const accG = event.accelerationIncludingGravity;

  if (acc && (acc.x !== null || acc.y !== null || acc.z !== null)) {
    ax = Number(acc.x) || 0;
    ay = Number(acc.y) || 0;
    az = Number(acc.z) || 0;
  } else if (accG && (accG.x !== null || accG.y !== null || accG.z !== null)) {
    const rx = Number(accG.x) || 0;
    const ry = Number(accG.y) || 0;
    const rz = Number(accG.z) || 0;
    if (!state.imuGravity.initialized) {
      state.imuGravity.x = rx;
      state.imuGravity.y = ry;
      state.imuGravity.z = rz;
      state.imuGravity.initialized = true;
    } else {
      state.imuGravity.x = 0.85 * state.imuGravity.x + 0.15 * rx;
      state.imuGravity.y = 0.85 * state.imuGravity.y + 0.15 * ry;
      state.imuGravity.z = 0.85 * state.imuGravity.z + 0.15 * rz;
    }
    ax = rx - state.imuGravity.x;
    ay = ry - state.imuGravity.y;
    az = rz - state.imuGravity.z;
  }

  const linearAccelMag = Math.hypot(ax, ay, az);
  const rot = event.rotationRate;
  const rotRate = rot
    ? Math.max(
        Math.abs(Number(rot.alpha) || 0),
        Math.abs(Number(rot.beta) || 0),
        Math.abs(Number(rot.gamma) || 0)
      )
    : 0;

  const { accelLimit, gyroLimit, accelStable, gyroStable } = getImuThresholds();

  const now = performance.now();
  const useConfirm = Boolean(state.perfFlags && state.perfFlags.imuConfirmFilter);
  let evalAccel = linearAccelMag;
  let evalRot = rotRate;

  if (useConfirm) {
    if (!state.imuFilterInitialized) {
      state.imuFilteredAccel = linearAccelMag;
      state.imuFilteredRot = rotRate;
      state.imuFilterInitialized = true;
    } else {
      state.imuFilteredAccel = 0.5 * state.imuFilteredAccel + 0.5 * linearAccelMag;
      state.imuFilteredRot = 0.5 * state.imuFilteredRot + 0.5 * rotRate;
    }
    evalAccel = state.imuFilteredAccel;
    evalRot = state.imuFilteredRot;
  }

  if (evalAccel < accelStable && evalRot < gyroStable) {
    if (state.imuStableSince === 0) state.imuStableSince = now;
  } else {
    state.imuStableSince = 0;
  }

  if (state.isTargetLocked && !state.isAutoRecalibrating && !state.pendingPostMotionRecalibration) {
    if (useConfirm) {
      const strongBump = linearAccelMag >= (accelLimit * 2.0) || rotRate >= (gyroLimit * 2.0);
      const aboveThresh = evalAccel > accelLimit || evalRot > gyroLimit;
      let confirmed = strongBump;

      if (!confirmed && aboveThresh) {
        if (!state.imuConfirmWindowStart || (now - state.imuConfirmWindowStart) > 80) {
          state.imuConfirmWindowStart = now;
          state.imuConfirmHits = 1;
        } else {
          state.imuConfirmHits = (state.imuConfirmHits || 0) + 1;
        }
        if (state.imuConfirmHits >= 2) {
          confirmed = true;
          state.imuConfirmHits = 0;
          state.imuConfirmWindowStart = 0;
        }
      } else if (!aboveThresh && state.imuConfirmWindowStart && (now - state.imuConfirmWindowStart) > 80) {
        state.imuConfirmHits = 0;
        state.imuConfirmWindowStart = 0;
      }

      if (confirmed) {
        state.imuMotionStreak += 1;
        if (state.imuMotionStreak === 1) {
          triggerImuMicroTremorPause("imu_micro_tremor");
        } else if (state.imuMotionStreak >= 2) {
          state.imuMotionStreak = 0;
          onCameraMotionOrDriftDetected("imu_motion");
        }
      } else if (!aboveThresh && (!state.imuConfirmWindowStart || (now - state.imuConfirmWindowStart) > 80)) {
        state.imuMotionStreak = 0;
      }
    } else {
      if (linearAccelMag > accelLimit || rotRate > gyroLimit) {
        state.imuMotionStreak += 1;
        if (state.imuMotionStreak === 1) {
          triggerImuMicroTremorPause("imu_micro_tremor");
        } else if (state.imuMotionStreak >= 2) {
          state.imuMotionStreak = 0;
          onCameraMotionOrDriftDetected("imu_motion");
        }
      } else {
        state.imuMotionStreak = 0;
      }
    }
  }
}

function handleDeviceOrientation(event) {
  if (!state.imuMonitoringActive || !event) return;
  if (event.alpha === null && event.beta === null && event.gamma === null) return;
  state.imuHasData = true;
  const alpha = Number(event.alpha) || 0;
  const beta = Number(event.beta) || 0;
  const gamma = Number(event.gamma) || 0;
  if (!state.imuLatestOrientation) {
    state.imuLatestOrientation = { alpha, beta, gamma };
  } else {
    state.imuLatestOrientation.alpha = alpha;
    state.imuLatestOrientation.beta = beta;
    state.imuLatestOrientation.gamma = gamma;
  }

  if (state.isTargetLocked && !state.isAutoRecalibrating && !state.pendingPostMotionRecalibration && state.imuAnchor) {
    const dAlpha = normalizeAngleDeltaDeg(state.imuLatestOrientation.alpha, state.imuAnchor.alpha);
    const dBeta = Math.abs(state.imuLatestOrientation.beta - state.imuAnchor.beta);
    const dGamma = Math.abs(state.imuLatestOrientation.gamma - state.imuAnchor.gamma);
    const { orientLimit } = getImuThresholds();
    if (Math.max(dAlpha, dBeta, dGamma) > orientLimit) {
      onCameraMotionOrDriftDetected("imu_orientation");
    }
  }
}

function startImuMonitoring() {
  if (state.imuMonitoringActive || typeof window === "undefined") return;
  state.imuMonitoringActive = true;
  state.imuMotionStreak = 0;
  state.imuStableSince = 0;
  window.addEventListener("devicemotion", handleDeviceMotion);
  window.addEventListener("deviceorientation", handleDeviceOrientation);
}

function stopImuMonitoring() {
  if (!state.imuMonitoringActive || typeof window === "undefined") return;
  state.imuMonitoringActive = false;
  window.removeEventListener("devicemotion", handleDeviceMotion);
  window.removeEventListener("deviceorientation", handleDeviceOrientation);
}

function getEffectiveWatchdogIntervalMs(now = perfNowMs()) {
  const baseInterval = state.opticalWatchdogIntervalMs || 800;
  const adaptiveEnabled = !(state.perfFlags && state.perfFlags.adaptiveWatchdog === false);
  const profileCfg = typeof getResolvedPerfProfileConfig === "function"
    ? getResolvedPerfProfileConfig()
    : { watchdogMaxMs: 1600 };
  const maxAdaptiveMs = Math.max(baseInterval, Number(profileCfg.watchdogMaxMs) || 1600);
  const imuStableMs = (state.imuHasData && state.imuStableSince > 0)
    ? Math.max(0, now - state.imuStableSince)
    : 0;
  const imuAdaptiveInterval = (adaptiveEnabled && imuStableMs >= 2000) ? maxAdaptiveMs : baseInterval;
  const adaptiveMin = (state.arucoPerf && state.arucoPerf.watchdogLastMs > 120)
    ? Math.min(maxAdaptiveMs, Math.round(state.arucoPerf.watchdogLastMs * 6))
    : 0;
  const effectiveInterval = Math.max(baseInterval, imuAdaptiveInterval, adaptiveMin);
  state.opticalWatchdogEffectiveIntervalMs = effectiveInterval;
  return effectiveInterval;
}

function getWatchdogRollbackWindowMs() {
  const adaptiveEnabled = !(state.perfFlags && state.perfFlags.adaptiveWatchdog === false);
  if (!adaptiveEnabled) return 250;
  const eff = Number(state.opticalWatchdogEffectiveIntervalMs) || Number(state.opticalWatchdogIntervalMs) || 800;
  return Math.max(250, eff + 100);
}

function evaluateOpticalDrift(detectedCorners, options = null) {
  if (!state.isTargetLocked || state.isAutoRecalibrating || state.pendingPostMotionRecalibration || !state.targetCorners) return;
  if (state.targetCorners.modelName === "CALIBRACAO MANUAL") return;

  const isAtlas = Boolean(options && options.isAtlas);
  const rbWindow = typeof getWatchdogRollbackWindowMs === "function" ? getWatchdogRollbackWindowMs() : 250;

  if (!detectedCorners || !detectedCorners.tl || !detectedCorners.tr || !detectedCorners.br || !detectedCorners.bl) {
    if (isAtlas) {
      state.opticalWatchdogAtlasFailStreak = (state.opticalWatchdogAtlasFailStreak || 0) + 1;
      if (state.opticalWatchdogAtlasFailStreak >= 2) {
        state.opticalWatchdogAtlasFallback = true;
        state.opticalWatchdogForceNext = true;
        state.opticalWatchdogLastCheck = 0;
      }
    }
    // Menos de 4 ArUcos visíveis: ignora silenciosamente (sem pausar laser nem recalibrar)
    state.opticalWatchdogDriftStreak = 0;
    state.arucoLossStreak = 0;
    return;
  }

  state.opticalWatchdogAtlasFailStreak = 0;
  const ref = state.targetCorners;
  const keys = ["tl", "tr", "br", "bl"];
  let sumDist = 0;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (!ref[k] || !detectedCorners[k]) return;
    sumDist += Math.hypot(detectedCorners[k].x - ref[k].x, detectedCorners[k].y - ref[k].y);
  }
  const avgDrift = sumDist / 4;
  if (avgDrift > 6) {
    state.opticalWatchdogDriftStreak = (state.opticalWatchdogDriftStreak || 0) + 1;
    if (typeof isPostCompletedRoundIdle === "function" && isPostCompletedRoundIdle()) {
      if (state.opticalWatchdogDriftStreak >= 2) {
        state.opticalWatchdogDriftStreak = 0;
        state.arucoLossStreak = 0;
        onCameraMotionOrDriftDetected("optical_drift");
      }
      return;
    }
    state.arucoLossPaused = true;
    state.laserDetectionPaused = true;
    if (typeof rollbackRecentShots === "function") {
      rollbackRecentShots(rbWindow, "optical_drift");
    }
    if (state.opticalWatchdogDriftStreak >= 2) {
      state.opticalWatchdogDriftStreak = 0;
      state.arucoLossStreak = 0;
      onCameraMotionOrDriftDetected("optical_drift");
    }
    return;
  }

  state.opticalWatchdogLastValidAt = typeof perfNowMs === "function" ? perfNowMs() : Date.now();
  state.opticalWatchdogDriftStreak = 0;
  state.arucoLossStreak = 0;
  if (state.awaitingWatchdogResume) {
    state.awaitingWatchdogResume = false;
    if (!state.imuMicroTremorPaused && !state.arucoLossPaused) {
      state.laserDetectionPaused = false;
    }
    if (typeof diagnosticsPanel !== "undefined" && diagnosticsPanel) {
      diagnosticsPanel.textContent = "Câmera retomada e alvo verificado pelo watchdog. Laser rearmado.";
    }
  }
  if (state.arucoLossPaused) {
    state.arucoLossPaused = false;
    if (typeof resetLaserBackground === "function") {
      resetLaserBackground(true);
    } else {
      state.laserBgBuffer = null;
      state.laserAdapt = null;
      state.laserWasActive = false;
      try {
        laserWorker?.postMessage({ type: "reset-bg" });
      } catch (_) {}
    }
    if (typeof rollbackRecentShots === "function") {
      rollbackRecentShots(rbWindow, "aruco_lost");
    }
    if (!state.imuMicroTremorPaused) {
      state.laserDetectionPaused = false;
    }
    if (typeof updateStatusBadge === "function") {
      updateStatusBadge(true, "ALVO TRAVADO");
    }
    if (typeof cameraArucoState !== "undefined" && cameraArucoState) {
      cameraArucoState.textContent = "4 ARUCOS ÍNTEGROS";
    }
    if (typeof diagnosticsPanel !== "undefined" && diagnosticsPanel) {
      diagnosticsPanel.textContent = "4 ArUcos restaurados. Detecção de laser retomada.";
    }
  }
}

function computeWatchdogAtlasLayout(markerBoxes, fullW, fullH) {
  if (!Array.isArray(markerBoxes) || markerBoxes.length !== 4 || fullW <= 0 || fullH <= 0) {
    return null;
  }
  const gap = 8;
  const rawTiles = [];
  for (const box of markerBoxes) {
    if (!box) return null;
    const bw = Math.max(12, Number(box.maxX) - Number(box.minX));
    const bh = Math.max(12, Number(box.maxY) - Number(box.minY));
    // Desconta o pad=8 de cada lado adicionado por _extractMarkerBoxes (+16px)
    const rawSide = Math.max(12, Math.max(bw - 16, bh - 16));
    const side = Math.max(48, Math.min(rawSide + Math.min(40, Math.round(rawSide * 0.7)), Math.min(fullW, fullH, 200)));
    const sw = Math.max(24, Math.min(fullW, side));
    const sh = Math.max(24, Math.min(fullH, side));
    const cx = (Number(box.minX) + Number(box.maxX)) * 0.5;
    const cy = (Number(box.minY) + Number(box.maxY)) * 0.5;
    const sx = Math.max(0, Math.min(fullW - sw, Math.round(cx - sw * 0.5)));
    const sy = Math.max(0, Math.min(fullH - sh, Math.round(cy - sh * 0.5)));
    rawTiles.push({ sx, sy, sw, sh });
  }
  const col0W = Math.max(rawTiles[0].sw, rawTiles[2].sw);
  const col1W = Math.max(rawTiles[1].sw, rawTiles[3].sw);
  const row0H = Math.max(rawTiles[0].sh, rawTiles[1].sh);
  const row1H = Math.max(rawTiles[2].sh, rawTiles[3].sh);
  const width = col0W + col1W + gap * 3;
  const height = row0H + row1H + gap * 3;
  // Se o atlas exceder 65% da area do frame inteiro, nao vale a pena usar atlas
  if ((width * height) >= (fullW * fullH * 0.65)) {
    return null;
  }
  const positions = [
    { dx: gap, dy: gap },
    { dx: gap * 2 + col0W, dy: gap },
    { dx: gap, dy: gap * 2 + row0H },
    { dx: gap * 2 + col0W, dy: gap * 2 + row0H }
  ];
  const tiles = rawTiles.map((t, idx) => ({
    sx: t.sx,
    sy: t.sy,
    sw: t.sw,
    sh: t.sh,
    dx: positions[idx].dx,
    dy: positions[idx].dy,
    dw: t.sw,
    dh: t.sh
  }));
  return { fullWidth: fullW, fullHeight: fullH, width, height, tiles };
}

function remapWatchdogAtlasMarkers(rawMarkers, atlasLayout) {
  if (!atlasLayout || !Array.isArray(atlasLayout.tiles) || atlasLayout.tiles.length === 0) {
    return rawMarkers;
  }
  const mapped = [];
  for (const m of rawMarkers) {
    if (!m || !m.center) continue;
    const cx = m.center.x;
    const cy = m.center.y;
    const tile = atlasLayout.tiles.find(t =>
      cx >= t.dx && cx <= (t.dx + t.dw) &&
      cy >= t.dy && cy <= (t.dy + t.dh)
    );
    if (!tile) continue;
    const scaleX = tile.dw > 0 ? (tile.sw / tile.dw) : 1;
    const scaleY = tile.dh > 0 ? (tile.sh / tile.dh) : 1;
    const scaleAvg = (scaleX + scaleY) * 0.5;
    mapped.push({
      ...m,
      avgSide: (m.avgSide || 0) * scaleAvg,
      center: {
        x: tile.sx + (cx - tile.dx) * scaleX,
        y: tile.sy + (cy - tile.dy) * scaleY
      },
      corners: Array.isArray(m.corners)
        ? m.corners.map(c => ({
            x: tile.sx + (c.x - tile.dx) * scaleX,
            y: tile.sy + (c.y - tile.dy) * scaleY
          }))
        : []
    });
  }
  return mapped;
}

function captureOpticalWatchdogPayload(w, h) {
  const atlasEnabled = Boolean(state.perfFlags && state.perfFlags.atlasWatchdog) && !state.opticalWatchdogAtlasFallback;
  const boxes = state.targetCorners && Array.isArray(state.targetCorners.markerBoxes)
    ? state.targetCorners.markerBoxes
    : null;
  const atlasLayout = atlasEnabled ? computeWatchdogAtlasLayout(boxes, w, h) : null;

  if (atlasLayout) {
    if (watchdogCanvas.width !== atlasLayout.width || watchdogCanvas.height !== atlasLayout.height) {
      watchdogCanvas.width = atlasLayout.width;
      watchdogCanvas.height = atlasLayout.height;
    }
    watchdogCtx.fillStyle = "#e5e7eb";
    watchdogCtx.fillRect(0, 0, atlasLayout.width, atlasLayout.height);

    const hasFreshCameraCanvas = !state.isTargetLocked || (typeof document !== "undefined" && document.body && document.body.classList.contains("tab-camera"));
    const useVideoDirect = !hasFreshCameraCanvas && typeof video !== "undefined" && video && video.readyState >= 2 && typeof getDigitalZoomSourceRect === "function";

    if (useVideoDirect) {
      const { visX, visY, visW, visH } = getDigitalZoomSourceRect();
      for (const tile of atlasLayout.tiles) {
        const srcY = visY + (tile.sy / h) * visH;
        const srcW = (tile.sw / w) * visW;
        const srcH = (tile.sh / h) * visH;
        if (state.isFlipped) {
          const srcX = visX + ((w - (tile.sx + tile.sw)) / w) * visW;
          watchdogCtx.save();
          watchdogCtx.translate(tile.dx + tile.dw, tile.dy);
          watchdogCtx.scale(-1, 1);
          watchdogCtx.drawImage(video, srcX, srcY, srcW, srcH, 0, 0, tile.dw, tile.dh);
          watchdogCtx.restore();
        } else {
          const srcX = visX + (tile.sx / w) * visW;
          watchdogCtx.drawImage(video, srcX, srcY, srcW, srcH, tile.dx, tile.dy, tile.dw, tile.dh);
        }
      }
    } else {
      for (const tile of atlasLayout.tiles) {
        watchdogCtx.drawImage(cameraCanvas, tile.sx, tile.sy, tile.sw, tile.sh, tile.dx, tile.dy, tile.dw, tile.dh);
      }
    }

    state.opticalWatchdogLastMode = "atlas";
    state.opticalWatchdogLastAtlasSize = { width: atlasLayout.width, height: atlasLayout.height };
    state.opticalWatchdogAtlasChecks = (state.opticalWatchdogAtlasChecks || 0) + 1;
    return {
      imgData: watchdogCtx.getImageData(0, 0, atlasLayout.width, atlasLayout.height),
      width: atlasLayout.width,
      height: atlasLayout.height,
      atlasLayout
    };
  }

  state.opticalWatchdogLastMode = "full";
  state.opticalWatchdogLastAtlasSize = null;
  state.opticalWatchdogFullChecks = (state.opticalWatchdogFullChecks || 0) + 1;
  return {
    imgData: captureOpticalWatchdogImageData(w, h),
    width: w,
    height: h,
    atlasLayout: null
  };
}

function captureOpticalWatchdogImageData(w, h) {
  const hasFreshCameraCanvas = !state.isTargetLocked || document.body.classList.contains("tab-camera");
  if (!hasFreshCameraCanvas && typeof video !== "undefined" && video && video.readyState >= 2) {
    if (watchdogCanvas.width !== w || watchdogCanvas.height !== h) {
      watchdogCanvas.width = w;
      watchdogCanvas.height = h;
    }
    drawCameraView(watchdogCtx, w, h);
    return watchdogCtx.getImageData(0, 0, w, h);
  }
  return cameraCtx.getImageData(0, 0, w, h);
}

function runOpticalDriftWatchdog(now) {
  if (state.appBackgroundPaused || !state.isTargetLocked || state.isAutoRecalibrating || state.pendingPostMotionRecalibration || state.manualCalibrationMode) return;
  if (state.targetCorners?.modelName === "CALIBRACAO MANUAL") return;

  const forceCheck = Boolean(state.opticalWatchdogForceNext);
  const effectiveInterval = typeof getEffectiveWatchdogIntervalMs === "function"
    ? getEffectiveWatchdogIntervalMs(now)
    : Math.max(state.opticalWatchdogIntervalMs || 800, (state.arucoPerf && state.arucoPerf.watchdogLastMs > 120) ? Math.min(1600, Math.round(state.arucoPerf.watchdogLastMs * 6)) : 0);
  if (!forceCheck && (now - state.opticalWatchdogLastCheck < effectiveInterval)) return;

  const w = cameraCanvas.width;
  const h = cameraCanvas.height;
  if (w === 0 || h === 0) return;

  const tsNow = perfNowMs();
  if (workersSupported && arucoWorker) {
    if (state.arucoWorkerBusy || state.laserWorkerBusy) {
      if ((tsNow - (state.arucoInFlightAt || 0)) < 2500) {
        if (state.arucoPerf) state.arucoPerf.watchdogDroppedBusy = (state.arucoPerf.watchdogDroppedBusy || 0) + 1;
        return;
      }
    }
    state.opticalWatchdogForceNext = false;
    state.opticalWatchdogLastCheck = now;
    state.arucoWorkerBusy = true;
    state.opticalWatchdogPending = true;
    try {
      const tCap0 = tsNow;
      const cap = typeof captureOpticalWatchdogPayload === "function"
        ? captureOpticalWatchdogPayload(w, h)
        : { imgData: captureOpticalWatchdogImageData(w, h), width: w, height: h, atlasLayout: null };
      const tCap1 = perfNowMs();
      if (state.arucoPerf) {
        state.arucoPerf.lastCaptureMs = +(tCap1 - tCap0).toFixed(2);
        state.arucoPerf.lastBufferPrepMs = 0;
      }
      const buf = cap.imgData.data.buffer;
      const requestId = (state.arucoRequestSeq || 0) + 1;
      state.arucoRequestSeq = requestId;
      state.arucoInFlightId = requestId;
      state.arucoInFlightAt = tCap1;
      arucoWorker.postMessage({
        type: "detect",
        payload: {
          buffer: buf,
          width: cap.width,
          height: cap.height,
          targetSize: 640,
          markerCache: [],
          markerCacheTtlMs: state.markerCacheTtlMs,
          now: tsNow,
          requestId,
          mode: "watchdog",
          expectedDictionary: state.targetCorners ? state.targetCorners.dictionary : null,
          atlasLayout: cap.atlasLayout,
          sentAt: tCap1
        }
      }, [buf]);
    } catch (_) {
      state.arucoWorkerBusy = false;
      state.arucoInFlightId = 0;
      state.opticalWatchdogPending = false;
    }
  } else {
    const detector = typeof ensureMainThreadArucoDetector === "function"
      ? ensureMainThreadArucoDetector()
      : state.arucoDetector;
    if (!detector) return;
    state.opticalWatchdogForceNext = false;
    state.opticalWatchdogLastCheck = now;
    const tCap0 = tsNow;
    const cap = typeof captureOpticalWatchdogPayload === "function"
      ? captureOpticalWatchdogPayload(w, h)
      : { imgData: captureOpticalWatchdogImageData(w, h), width: w, height: h, atlasLayout: null };
    const tDet0 = perfNowMs();
    let rawMarkers = cap.atlasLayout
      ? detector.detectMarkers(cap.imgData.data, cap.width, cap.height)
      : detector.detectMarkersDownsampled(cap.imgData.data, w, h, 640);
    if (cap.atlasLayout && typeof remapWatchdogAtlasMarkers === "function") {
      rawMarkers = remapWatchdogAtlasMarkers(rawMarkers, cap.atlasLayout);
    }
    const detectedCorners = identifyTargetCorners(rawMarkers);
    const tDet1 = perfNowMs();
    if (state.arucoPerf) {
      state.arucoPerf.lastCaptureMs = +(tDet0 - tCap0).toFixed(2);
      state.arucoPerf.watchdogLastMs = +(tDet1 - tCap0).toFixed(2);
    }
    if (typeof recordFrameBudgetMetric === "function") {
      recordFrameBudgetMetric("watchdogMs", tDet1 - tCap0);
    }
    evaluateOpticalDrift(detectedCorners, { isAtlas: Boolean(cap.atlasLayout) });
  }
}

function clearAutoRecalibTimers() {
  if (state.stabilityMonitorId) {
    clearInterval(state.stabilityMonitorId);
    state.stabilityMonitorId = null;
  }
  if (state.autoRecalibTimeoutId) {
    clearTimeout(state.autoRecalibTimeoutId);
    state.autoRecalibTimeoutId = null;
  }
  if (state.imuMicroTremorTimerId) {
    clearTimeout(state.imuMicroTremorTimerId);
    state.imuMicroTremorTimerId = null;
  }
  if (state.burstGuardTimerId) {
    clearTimeout(state.burstGuardTimerId);
    state.burstGuardTimerId = null;
  }
  if (state.ispLockTimerId) {
    clearTimeout(state.ispLockTimerId);
    state.ispLockTimerId = null;
  }
  if (state.ispVerifyTimerId) {
    clearTimeout(state.ispVerifyTimerId);
    state.ispVerifyTimerId = null;
  }
  state.imuMicroTremorPaused = false;
}

function isPostCompletedRoundIdle() {
  const taState = typeof window !== "undefined" ? window.TargetAnalytics?.getState?.() : null;
  if (!taState) return false;
  if (taState.roundState === "running" || taState.roundState === "preparing") {
    return false;
  }
  return Boolean(
    taState.roundState === "stopped" ||
    (Array.isArray(taState.roundsHistory) && taState.roundsHistory.length > 0) ||
    (Array.isArray(taState.currentShots) && taState.currentShots.length > 0)
  );
}

function markPendingPostMotionRecalibration(reason = "motion") {
  clearAutoRecalibTimers();
  state.pendingPostMotionRecalibration = true;
  state.pendingRecalibReason = reason;
  state.laserDetectionPaused = true;
  state.isAutoRecalibrating = false;
  state.imuMotionStreak = 0;
  state.opticalWatchdogDriftStreak = 0;
  state.arucoLossStreak = 0;
  state.arucoLossPaused = false;

  if (typeof updateStatusBadge === "function") {
    updateStatusBadge(true, "RECALIBRA NO START");
  }
  if (typeof cameraArucoState !== "undefined" && cameraArucoState) {
    cameraArucoState.textContent = "MOVIMENTO — RECALIBRA NO START";
  }
  if (typeof diagnosticsPanel !== "undefined" && diagnosticsPanel) {
    diagnosticsPanel.textContent =
      "Movimento detectado após a rodada. Visualize suas estatísticas normalmente; o alvo será recalibrado ao pressionar START.";
  }
}

function activateImmediateArucoRecalibration(statusText = "RECALIBRANDO ARUCO...", options = null) {
  const switchToCamera = Boolean(options && options.switchToCamera);
  const autoStartOnLock = Boolean(options && options.autoStartOnLock);

  clearAutoRecalibTimers();
  if (typeof invalidatePendingArucoRequests === "function") {
    invalidatePendingArucoRequests();
  } else {
    state.arucoMinValidRequestId = (state.arucoRequestSeq || 0) + 1;
    state.opticalWatchdogPending = false;
  }

  state.pendingPostMotionRecalibration = false;
  state.pendingRecalibReason = null;
  state.autoStartAfterRecalib = autoStartOnLock;
  state.laserDetectionPaused = true;
  state.isAutoRecalibrating = true;
  state.isTargetLocked = false;
  if (typeof document !== "undefined") {
    document.body?.classList?.remove?.("is-target-locked");
  }
  state.targetCorners = null;
  state.homographyMatrix = null;
  state.lockedTargetImageData = null;
  state.lockedTargetCacheValid = false;
  state.detectedMarkers = [];
  if (state.markerCache && typeof state.markerCache.clear === "function") {
    state.markerCache.clear();
  }
  state.autoLockStartTime = 0;
  state.autoLockLastValidAt = 0;
  state.lastArucoCheckTime = 0;
  state.arucoCalibrationArmed = true;
  if (typeof resetAutoZoomCycle === "function") {
    resetAutoZoomCycle(true);
  }
  if (state.arucoPerf) {
    state.arucoPerf.lockStartAt = typeof perfNowMs === "function" ? perfNowMs() : performance.now();
  }
  if (typeof syncZoomControlsDisabled === "function") syncZoomControlsDisabled(false);
  if (typeof syncArucoCalibrationButtonUI === "function") syncArucoCalibrationButtonUI();
  if (typeof updateStatusBadge === "function") updateStatusBadge(true, statusText);
  if (typeof cameraArucoState !== "undefined" && cameraArucoState) {
    cameraArucoState.textContent = statusText;
  }
  if (switchToCamera && typeof switchTab === "function") {
    switchTab("tab-camera");
  }
  if (typeof diagnosticsPanel !== "undefined" && diagnosticsPanel && autoStartOnLock) {
    diagnosticsPanel.textContent = "Recalibrando alvo antes de iniciar a próxima rodada...";
  }

  // Guarda de Timeout (10s) se o alvo foi removido do campo de visao
  state.autoRecalibTimeoutId = setTimeout(() => {
    state.autoRecalibTimeoutId = null;
    if (!state.isAutoRecalibrating || state.isTargetLocked) return;
    state.isAutoRecalibrating = false;
    state.arucoCalibrationArmed = false;
    state.autoStartAfterRecalib = false;
    state.laserDetectionPaused = false;
    if (typeof syncArucoCalibrationButtonUI === "function") syncArucoCalibrationButtonUI();
    if (typeof switchTab === "function") switchTab("tab-camera");
    if (typeof updateStatusBadge === "function") updateStatusBadge(false, "ALVO PERDIDO — CALIBRE NOVAMENTE");
    if (typeof cameraArucoState !== "undefined" && cameraArucoState) {
      cameraArucoState.textContent = "ALVO PERDIDO — CALIBRE NOVAMENTE";
    }
    if (typeof guideInstruction !== "undefined" && guideInstruction) {
      guideInstruction.textContent = "ALVO PERDIDO — ENQUADRE E CALIBRE NOVAMENTE";
      guideInstruction.style.color = "#ffb300";
    }
    if (typeof diagnosticsPanel !== "undefined" && diagnosticsPanel) {
      diagnosticsPanel.textContent = "Timeout (10s): alvo não encontrado após movimento. Calibre novamente.";
    }
  }, 10000);
}

function onCameraMotionOrDriftDetected(reason = "motion") {
  if (!state.isTargetLocked || state.isAutoRecalibrating) return;

  if (state.pendingPostMotionRecalibration) return;
  if (typeof isPostCompletedRoundIdle === "function" && isPostCompletedRoundIdle()) {
    if (typeof markPendingPostMotionRecalibration === "function") {
      markPendingPostMotionRecalibration(reason);
    }
    return;
  }

  clearAutoRecalibTimers();
  if (typeof invalidatePendingArucoRequests === "function") {
    invalidatePendingArucoRequests();
  } else {
    state.arucoMinValidRequestId = (state.arucoRequestSeq || 0) + 1;
    state.opticalWatchdogPending = false;
  }
  state.laserDetectionPaused = true;
  state.isAutoRecalibrating = true;
  state.arucoLossPaused = false;
  state.arucoLossStreak = 0;
  state.imuStableSince = 0;

  const extReason = String(reason || "").startsWith("imu") ? "IMU" : "OPTICAL_DRIFT";
  const rbWindow = extReason === "OPTICAL_DRIFT" && typeof getWatchdogRollbackWindowMs === "function"
    ? getWatchdogRollbackWindowMs()
    : 250;
  if (typeof rollbackRecentShots === "function") {
    rollbackRecentShots(rbWindow, reason);
  }
  if (typeof emitPlotterExternalEvent === "function") {
    emitPlotterExternalEvent("BLOCKED", extReason, typeof perfNowMs === "function" ? perfNowMs() : performance.now());
  } else if (state.laserPlotterOpen && typeof window !== "undefined" && window.LaserPlotter?.recordExternalEvent) {
    window.LaserPlotter.recordExternalEvent("BLOCKED", extReason, performance.now());
  }

  // Para rodada ativa ou cancela preparacao, preservando impactos validos
  window.TargetAnalytics?.stopCurrentRound();

  updateStatusBadge(false, "MOVIMENTO — ESTABILIZANDO");
  if (cameraArucoState) cameraArucoState.textContent = "MOVIMENTO — ESTABILIZANDO";
  diagnosticsPanel.textContent = `Descalibração detectada (${reason}). Laser pausado; aguardando estabilização...`;
  playHitBeep(600, 180);

  const triggeredAt = performance.now();
  state.stabilityMonitorId = setInterval(() => {
    if (!state.isAutoRecalibrating || !state.isStreaming) {
      clearAutoRecalibTimers();
      return;
    }
    const now = performance.now();
    const stabilized = state.imuHasData
      ? (state.imuStableSince > 0 && (now - state.imuStableSince) >= 1000)
      : ((now - triggeredAt) >= 800);

    if (!stabilized) return;

    clearInterval(state.stabilityMonitorId);
    state.stabilityMonitorId = null;

    if (typeof activateImmediateArucoRecalibration === "function") {
      activateImmediateArucoRecalibration("RECALIBRANDO ARUCO...", {
        switchToCamera: false,
        autoStartOnLock: false
      });
      if (cameraArucoState) cameraArucoState.textContent = "RECALIBRANDO 4 ARUCOS...";
      return;
    }

    // Fallback isolado (caso funcao auxiliar nao esteja no contexto de teste)
    state.isTargetLocked = false;
    if (typeof document !== "undefined") {
      document.body?.classList?.remove?.("is-target-locked");
    }
    state.targetCorners = null;
    state.homographyMatrix = null;
    state.lockedTargetImageData = null;
    state.lockedTargetCacheValid = false;
    state.detectedMarkers = [];
    state.markerCache.clear();
    state.autoLockStartTime = 0;
    state.autoLockLastValidAt = 0;
    state.lastArucoCheckTime = 0;
    state.arucoCalibrationArmed = true;
    if (typeof resetAutoZoomCycle === "function") {
      resetAutoZoomCycle(true);
    }
    if (state.arucoPerf) {
      state.arucoPerf.lockStartAt = typeof perfNowMs === "function" ? perfNowMs() : performance.now();
    }
    syncZoomControlsDisabled(false);
    syncArucoCalibrationButtonUI();
    updateStatusBadge(true, "RECALIBRANDO ARUCO...");
    if (cameraArucoState) cameraArucoState.textContent = "RECALIBRANDO 4 ARUCOS...";

    state.autoRecalibTimeoutId = setTimeout(() => {
      state.autoRecalibTimeoutId = null;
      if (!state.isAutoRecalibrating || state.isTargetLocked) return;
      state.isAutoRecalibrating = false;
      state.arucoCalibrationArmed = false;
      state.laserDetectionPaused = false;
      syncArucoCalibrationButtonUI();
      switchTab("tab-camera");
      updateStatusBadge(false, "ALVO PERDIDO — CALIBRE NOVAMENTE");
      if (cameraArucoState) cameraArucoState.textContent = "ALVO PERDIDO — CALIBRE NOVAMENTE";
      if (guideInstruction) {
        guideInstruction.textContent = "ALVO PERDIDO — ENQUADRE E CALIBRE NOVAMENTE";
        guideInstruction.style.color = "#ffb300";
      }
      diagnosticsPanel.textContent = "Timeout (10s): alvo não encontrado após movimento. Calibre novamente.";
    }, 10000);
  }, 100);
}

if (typeof window !== "undefined") {
  window.requestImuPermissions = requestImuPermissions;
  window.onCameraMotionOrDriftDetected = onCameraMotionOrDriftDetected;
}

const ScreenKeepAwake = {
  wakeLockSentinel: null,
  keepAwakeDesired: false,
  async requestWakeLock() {
    this.keepAwakeDesired = true;
    if (typeof navigator === "undefined" || !("wakeLock" in navigator)) return false;
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return false;
    if (this.wakeLockSentinel) return true;
    try {
      this.wakeLockSentinel = await navigator.wakeLock.request("screen");
      this.wakeLockSentinel.addEventListener("release", () => {
        this.wakeLockSentinel = null;
      });
      return true;
    } catch (_) {
      return false;
    }
  },
  async releaseWakeLock() {
    this.keepAwakeDesired = false;
    if (!this.wakeLockSentinel) return;
    try {
      await this.wakeLockSentinel.release();
    } catch (_) {}
    this.wakeLockSentinel = null;
  }
};
if (typeof window !== "undefined") {
  window.ScreenKeepAwake = ScreenKeepAwake;
  window.addEventListener("beforeunload", () => { ScreenKeepAwake.releaseWakeLock(); });
  window.addEventListener("pagehide", () => { ScreenKeepAwake.releaseWakeLock(); });
}
async function reopenCameraAfterBackground() {
  if (state.cameraRecoveryInFlight) return false;
  state.cameraRecoveryInFlight = true;
  const preserveLock = state.isTargetLocked;
  const savedCorners = state.targetCorners;
  const savedH = state.homographyMatrix;
  const targetFps = state.targetFps || 15;
  const desiredRes = typeof getDesiredResolution === "function" ? getDesiredResolution() : { width: 640, height: 480 };
  try {
    if (state.currentStream && typeof state.currentStream.getTracks === "function") {
      state.currentStream.getTracks().forEach((t) => {
        t.onended = null;
        t.onmute = null;
        t.onunmute = null;
        try { t.stop(); } catch (_) {}
      });
    }
    const stream = await _openCameraStream(state.activeDeviceId || cameraSelect?.value || null, desiredRes, targetFps);
    state.currentStream = stream;
    const videoTrack = stream.getVideoTracks ? stream.getVideoTracks()[0] : null;
    if (videoTrack) {
      const settings = typeof videoTrack.getSettings === "function" ? videoTrack.getSettings() : {};
      state.activeDeviceId = settings.deviceId || state.activeDeviceId;
      videoTrack.onmute = () => {
        if (!state.isStreaming) return;
        state.cameraMutedInBackground = true;
        if (typeof document !== "undefined" && document.visibilityState !== "hidden") {
          reopenCameraAfterBackground();
        }
      };
      videoTrack.onended = () => {
        if (!state.isStreaming) return;
        if (typeof document !== "undefined" && document.visibilityState === "hidden") {
          state.cameraEndedInBackground = true;
        }
      };
    }
    if (typeof video !== "undefined" && video) {
      video.srcObject = stream;
      if (typeof video.play === "function") await video.play().catch(() => {});
    }
    state.isStreaming = true;
    if (typeof document !== "undefined") {
      document.body?.classList?.add?.("is-camera-on");
    }
    state.cameraMutedInBackground = false;
    state.cameraEndedInBackground = false;
    if (typeof verifyAndAdjustCropAndScale === "function") {
      await verifyAndAdjustCropAndScale(stream, desiredRes);
    }
    if (typeof syncCameraCanvasDimensions === "function") {
      syncCameraCanvasDimensions(desiredRes);
    }
    if (typeof updateHardwareTelemetry === "function") {
      updateHardwareTelemetry(stream, targetFps);
    }
    if (preserveLock) {
      state.isTargetLocked = true;
      state.targetCorners = savedCorners;
      state.homographyMatrix = savedH;
      if (typeof document !== "undefined") {
        document.body?.classList?.add?.("is-target-locked");
      }
      state.awaitingWatchdogResume = true;
      state.opticalWatchdogForceNext = true;
      state.opticalWatchdogLastCheck = 0;
    }
    if (typeof resetLaserBackground === "function") {
      resetLaserBackground(true);
    }
    if (!state.renderLoopRunning && typeof startVideoCaptureLoop === "function") {
      startVideoCaptureLoop();
    }
    return true;
  } catch (err) {
    console.warn("Falha ao reabrir camera apos background:", err);
    return false;
  } finally {
    state.cameraRecoveryInFlight = false;
  }
}

async function handleAppVisibilityChange() {
  if (typeof document === "undefined") return;
  if (document.visibilityState === "hidden") {
    state.appBackgroundPaused = true;
    state.wasStreamingBeforeBackground = Boolean(state.isStreaming || state.currentStream);
    stopImuMonitoring();
    if (typeof invalidatePendingArucoRequests === "function") {
      invalidatePendingArucoRequests();
    }
    return;
  }

  // Retomada (visibilityState === "visible")
  state.appBackgroundPaused = false;
  if (typeof ScreenKeepAwake !== "undefined" && (ScreenKeepAwake.keepAwakeDesired || state.isStreaming || state.wasStreamingBeforeBackground)) {
    ScreenKeepAwake.requestWakeLock();
  }
  if (typeof sendUserHeartbeat === "function") {
    sendUserHeartbeat();
  }
  if (state.isTargetLocked) {
    startImuMonitoring();
  }

  const stream = state.currentStream;
  const activeTrack = stream && typeof stream.getVideoTracks === "function" ? stream.getVideoTracks()[0] : null;
  const needsReopen = (state.wasStreamingBeforeBackground || state.isStreaming) &&
    (!activeTrack || activeTrack.readyState === "ended" || activeTrack.muted || state.cameraEndedInBackground || state.cameraMutedInBackground);

  if (state.isTargetLocked) {
    state.awaitingWatchdogResume = true;
    state.opticalWatchdogForceNext = true;
    state.opticalWatchdogLastCheck = 0;
  }

  if (needsReopen) {
    await reopenCameraAfterBackground();
  } else if (state.isStreaming || state.wasStreamingBeforeBackground) {
    if (typeof video !== "undefined" && video && video.paused && typeof video.play === "function") {
      await video.play().catch(() => {});
    }
    if (typeof resetLaserBackground === "function") {
      resetLaserBackground(true);
    }
    if (!state.renderLoopRunning && typeof startVideoCaptureLoop === "function") {
      startVideoCaptureLoop();
    }
  }
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    handleAppVisibilityChange();
  });
}

let manualHintTimerId = null;
let targetLockNoticeTimerId = null;
let targetGuardNoticeTimerId = null;

function clearManualCalibrateHint() {
  if (manualHintTimerId) {
    clearTimeout(manualHintTimerId);
    manualHintTimerId = null;
  }
  btnManualCalibrate?.classList?.remove("btn-hint-highlight");
}

function scheduleManualCalibrateHint() {
  clearManualCalibrateHint();
  if (!state.arucoCalibrationArmed || state.isTargetLocked || state.manualCalibrationMode) return;
  manualHintTimerId = setTimeout(() => {
    manualHintTimerId = null;
    if (state.arucoCalibrationArmed && !state.isTargetLocked && state.isStreaming && !state.manualCalibrationMode) {
      btnManualCalibrate?.classList?.add("btn-hint-highlight");
    }
  }, 8000);
}

function showTargetLockNotice() {
  if (!targetLockNotice) return;
  if (targetLockNoticeTimerId) {
    clearTimeout(targetLockNoticeTimerId);
  }
  targetLockNotice.textContent = "Alvo travado";
  targetLockNotice.hidden = false;
  targetLockNoticeTimerId = setTimeout(() => {
    targetLockNoticeTimerId = null;
    if (targetLockNotice) targetLockNotice.hidden = true;
  }, 2600);
}

function showTargetGuardNotice(msg) {
  const text = msg || "Trave o alvo antes de iniciar";
  if (diagnosticsPanel) diagnosticsPanel.textContent = text;
  if (targetGuardNotice) {
    if (targetGuardNoticeTimerId) {
      clearTimeout(targetGuardNoticeTimerId);
    }
    targetGuardNotice.textContent = text;
    targetGuardNotice.hidden = false;
    targetGuardNoticeTimerId = setTimeout(() => {
      targetGuardNoticeTimerId = null;
      if (targetGuardNotice) targetGuardNotice.hidden = true;
    }, 3500);
  }
}

function syncArucoCalibrationButtonUI() {
  if (!btnStartArucoCalibration) return;
  if (state.isTargetLocked) {
    btnStartArucoCalibration.textContent = "Recalibrar ArUco";
  } else if (state.arucoCalibrationArmed) {
    btnStartArucoCalibration.textContent = "Cancelar Calibração";
  } else {
    btnStartArucoCalibration.textContent = "Iniciar Calibração ArUco";
  }
}

function shutdownCamera() {
  window.TargetAnalytics?.stopCurrentRound();
  stopImuMonitoring();
  clearAutoRecalibTimers();
  clearManualCalibrateHint();
  if (targetLockNoticeTimerId) {
    clearTimeout(targetLockNoticeTimerId);
    targetLockNoticeTimerId = null;
  }
  if (targetLockNotice) targetLockNotice.hidden = true;
  if (targetGuardNoticeTimerId) {
    clearTimeout(targetGuardNoticeTimerId);
    targetGuardNoticeTimerId = null;
  }
  if (targetGuardNotice) targetGuardNotice.hidden = true;
  invalidatePendingArucoRequests();
  state.arucoCalibrationArmed = false;
  state.isTargetLocked = false;
  if (typeof document !== "undefined") {
    document.body?.classList?.remove?.("is-target-locked", "is-camera-on");
  }
  state.isAutoRecalibrating = false;
  state.laserDetectionPaused = false;
  state.imuAnchor = null;
  state.homographyMatrix = null;
  state.targetCorners = null;
  state.manualCalibrationMode = false;
  state.manualPoints = [];
  state.detectedMarkers = [];
  state.markerCache.clear();
  if (state.imuMicroTremorTimerId) {
    clearTimeout(state.imuMicroTremorTimerId);
    state.imuMicroTremorTimerId = null;
  }
  if (state.ispLockTimerId) {
    clearTimeout(state.ispLockTimerId);
    state.ispLockTimerId = null;
  }
  if (state.ispVerifyTimerId) {
    clearTimeout(state.ispVerifyTimerId);
    state.ispVerifyTimerId = null;
  }
  state.imuMicroTremorPaused = false;
  state.imuMotionStreak = 0;
  state.arucoLossPaused = false;
  state.arucoLossStreak = 0;
  state.pendingPostMotionRecalibration = false;
  state.pendingRecalibReason = null;
  state.autoStartAfterRecalib = false;
  state.autoLockStartTime = 0;
  syncZoomControlsDisabled(false);
  stopCamera();
  ScreenKeepAwake.releaseWakeLock();
  if (cameraLiveArea) cameraLiveArea.style.display = "none";
  if (cameraPermissionGate) cameraPermissionGate.style.display = "flex";
  if (cameraArucoState) cameraArucoState.textContent = "CÂMERA DESLIGADA";
  if (guideInstruction) {
    guideInstruction.textContent = "Enquadre o alvo e inicie a calibração";
    guideInstruction.style.color = "#F8F8F8";
  }
  updateStatusBadge(false, "AGUARDANDO");
  syncArucoCalibrationButtonUI();
  diagnosticsPanel.textContent = "Câmera desligada pelo operador.";
}

btnAuthorizeCamera?.addEventListener("click", async () => {
  ScreenKeepAwake.requestWakeLock();
  await requestImuPermissions();
  startCamera(cameraSelect.value);
});

btnStartArucoCalibration?.addEventListener("click", async () => {
  ScreenKeepAwake.requestWakeLock();
  if (typeof requestImuPermissions === "function") {
    await requestImuPermissions();
  }
  if (state.isTargetLocked) {
    state.arucoCalibrationArmed = true;
    if (typeof resetAutoZoomCycle === "function") {
      resetAutoZoomCycle(true);
    }
    unlockTarget();
    scheduleManualCalibrateHint();
    if (cameraArucoState) cameraArucoState.textContent = "BUSCANDO 4 ARUCOS";
  } else if (state.arucoCalibrationArmed) {
    invalidatePendingArucoRequests();
    clearManualCalibrateHint();
    clearAutoRecalibTimers();
    state.arucoCalibrationArmed = false;
    state.isAutoRecalibrating = false;
    state.autoStartAfterRecalib = false;
    state.laserDetectionPaused = false;
    if (typeof resetAutoZoomCycle === "function") {
      resetAutoZoomCycle(false);
    }
    state.autoLockStartTime = 0;
    state.autoLockLastValidAt = 0;
    if (state.arucoPerf) state.arucoPerf.lockStartAt = 0;
    state.detectedMarkers = [];
    state.markerCache.clear();
    updateGuideCorners([], false);
    if (lockProgressContainer) lockProgressContainer.style.display = "none";
    if (lockProgressBar) lockProgressBar.style.width = "0%";
    if (cameraArucoState) cameraArucoState.textContent = "ENQUADRAMENTO (CALIBRAÇÃO PAUSADA)";
    if (guideInstruction) {
      guideInstruction.textContent = "Enquadre o alvo e inicie a calibração";
      guideInstruction.style.color = "#F8F8F8";
    }
  } else {
    state.manualCalibrationMode = false;
    state.arucoCalibrationArmed = true;
    if (typeof resetAutoZoomCycle === "function") {
      resetAutoZoomCycle(true);
    }
    state.autoLockStartTime = 0;
    state.autoLockLastValidAt = 0;
    state.lastArucoCheckTime = 0;
    state.markerCache.clear();
    if (state.arucoPerf) {
      state.arucoPerf.lockStartAt = typeof perfNowMs === "function" ? perfNowMs() : performance.now();
    }
    scheduleManualCalibrateHint();
    if (cameraArucoState) cameraArucoState.textContent = "BUSCANDO 4 ARUCOS";
    if (guideInstruction) {
      guideInstruction.textContent = "Aponte para os 4 marcadores";
      guideInstruction.style.color = "#F8F8F8";
    }
  }
  syncArucoCalibrationButtonUI();
});

btnStopCamera?.addEventListener("click", shutdownCamera);

btnRecalibrate?.addEventListener("click", () => {
  state.arucoCalibrationArmed = false;
  unlockTarget();
});

btnManualCalibrate?.addEventListener("click", () => {
  unlockTarget();
  clearManualCalibrateHint();
  state.manualCalibrationMode = true;
  state.manualPoints = [];
  applyViewMode("camera");
  if (guideInstruction) {
    guideInstruction.textContent = "MANUAL 1/4: Superior Esquerdo (TL)";
    guideInstruction.style.color = "#ffb300";
  }
  if (cameraArucoState) cameraArucoState.textContent = "MANUAL: 0/4 PONTOS";
  diagnosticsPanel.textContent = "MODO MANUAL: Clique nos 4 cantos do papel na tela (1: Top-Left, 2: Top-Right, 3: Bottom-Right, 4: Bottom-Left).";
  playHitBeep(1200, 80);
});

chkFlip?.addEventListener("change", (e) => {
  state.isFlipped = Boolean(e.target.checked);
  if (state.isTargetLocked) {
    unlockTarget();
  }
});

  btnThemeQuick?.addEventListener("click", () => {
    const nextDark = !document.body.classList.contains("dark-mode");
    syncThemeUI(nextDark);
    renderShotsTable();
    redrawTargetView();
    window.TargetAnalytics?.onThemeChange();
    if (state.laserPlotterOpen) {
      window.LaserPlotter?.draw();
    }
    saveSession();
  });

function redrawTargetView() {
  if (state.homographyMatrix) {
    warpTargetView();
  } else {
    drawFallbackTarget();
    if (window.TargetAnalytics && typeof window.TargetAnalytics.drawCanonicalShotsAndMpi === "function") {
      window.TargetAnalytics.drawCanonicalShotsAndMpi(targetCtx, state.shots, performance.now());
    } else {
      const now = performance.now();
      state.shots.forEach((s, idx) => drawBulletHole(targetCtx, s.x, s.y, idx + 1, (now - (s.timestamp || now)) < 2000));
    }
  }
}

function clearAllShots() {
  state.shots = [];
  syncSimpleShotUI(null);
  if (!window.TargetAnalytics && typeof document !== "undefined") {
    document.body?.classList?.toggle?.("has-shots", false);
  }
  diagnosticsPanel.textContent = "Série zerada. Alvo pronto.";
  renderShotsTable();
  redrawTargetView();
  window.TargetAnalytics?.syncShotsFromApp(state.shots);
  saveSession();
  playHitBeep(800, 120);
}

function initMasterStartDraggable() {
  if (!btnMasterStart || typeof window === "undefined") return;
  let dragging = false;
  let moved = false;
  let activePointerId = null;
  let startX = 0;
  let startY = 0;
  let originLeft = 0;
  let originTop = 0;
  let justDraggedTimer = null;

  const getBottomMargin = () => {
    const nav = document.querySelector(".bottom-nav");
    const navVisible = nav && window.getComputedStyle(nav).display !== "none";
    if (navVisible) {
      const rect = typeof nav.getBoundingClientRect === "function" ? nav.getBoundingClientRect() : null;
      const navHeight = rect && rect.height > 0
        ? Math.max(rect.height, window.innerHeight - rect.top)
        : (nav.offsetHeight || 62);
      return navHeight + 12;
    }
    const rootStyle = typeof document.documentElement !== "undefined" && document.documentElement && window.getComputedStyle
      ? window.getComputedStyle(document.documentElement)
      : null;
    const safeBottom = rootStyle ? (parseFloat(rootStyle.getPropertyValue("--safe-bottom")) || 0) : 0;
    return safeBottom + 12;
  };

  const clampPosition = (left, top) => {
    const w = btnMasterStart.offsetWidth || 68;
    const h = btnMasterStart.offsetHeight || 68;
    const maxLeft = Math.max(12, window.innerWidth - w - 12);
    const maxTop = Math.max(12, window.innerHeight - h - getBottomMargin());
    return {
      left: Math.min(Math.max(12, left), maxLeft),
      top: Math.min(Math.max(12, top), maxTop)
    };
  };

  const applyPosition = (left, top) => {
    const clamped = clampPosition(left, top);
    btnMasterStart.style.left = `${clamped.left}px`;
    btnMasterStart.style.top = `${clamped.top}px`;
    btnMasterStart.style.right = "auto";
    btnMasterStart.style.bottom = "auto";
  };

  const onStart = (clientX, clientY, pointerId = null) => {
    const rect = btnMasterStart.getBoundingClientRect();
    dragging = true;
    moved = false;
    activePointerId = pointerId;
    startX = clientX;
    startY = clientY;
    originLeft = rect.left;
    originTop = rect.top;
  };

  const onMove = (clientX, clientY, pointerId = null) => {
    if (!dragging) return;
    if (activePointerId !== null && pointerId !== null && pointerId !== activePointerId) return;
    const dx = clientX - startX;
    const dy = clientY - startY;
    if (!moved && Math.hypot(dx, dy) > 5) {
      moved = true;
      btnMasterStart.classList.add("is-dragging");
      if (activePointerId !== null && typeof btnMasterStart.setPointerCapture === "function") {
        try {
          btnMasterStart.setPointerCapture(activePointerId);
        } catch (_) {}
      }
    }
    if (moved) {
      applyPosition(originLeft + dx, originTop + dy);
    }
  };

  const onEnd = (pointerId = null) => {
    if (!dragging) return;
    if (activePointerId !== null && pointerId !== null && pointerId !== activePointerId) return;
    const wasMoved = moved;
    const capId = activePointerId;
    dragging = false;
    moved = false;
    activePointerId = null;
    btnMasterStart.classList.remove("is-dragging");
    if (capId !== null && typeof btnMasterStart.releasePointerCapture === "function") {
      try {
        if (btnMasterStart.hasPointerCapture?.(capId)) {
          btnMasterStart.releasePointerCapture(capId);
        }
      } catch (_) {}
    }
    if (wasMoved) {
      btnMasterStart.dataset.justDragged = "1";
      if (justDraggedTimer) clearTimeout(justDraggedTimer);
      justDraggedTimer = setTimeout(() => {
        justDraggedTimer = null;
        if (btnMasterStart.dataset.justDragged === "1") {
          btnMasterStart.dataset.justDragged = "0";
        }
      }, 150);
    }
  };

  btnMasterStart.addEventListener("dragstart", (e) => e.preventDefault());
  btnMasterStart.addEventListener("click", (e) => {
    if (btnMasterStart.dataset.justDragged === "1") {
      btnMasterStart.dataset.justDragged = "0";
      if (justDraggedTimer) {
        clearTimeout(justDraggedTimer);
        justDraggedTimer = null;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  if (typeof window.PointerEvent !== "undefined") {
    btnMasterStart.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      onStart(e.clientX, e.clientY, e.pointerId);
    });
    window.addEventListener("pointermove", (e) => onMove(e.clientX, e.clientY, e.pointerId));
    window.addEventListener("pointerup", (e) => onEnd(e.pointerId));
    window.addEventListener("pointercancel", (e) => onEnd(e.pointerId));
  } else {
    btnMasterStart.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      onStart(e.clientX, e.clientY);
    });
    window.addEventListener("mousemove", (e) => onMove(e.clientX, e.clientY));
    window.addEventListener("mouseup", () => onEnd());

    btnMasterStart.addEventListener("touchstart", (e) => {
      if (!e.touches || !e.touches[0]) return;
      onStart(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    window.addEventListener("touchmove", (e) => {
      if (!dragging || !e.touches || !e.touches[0]) return;
      onMove(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    window.addEventListener("touchend", () => onEnd());
    window.addEventListener("touchcancel", () => onEnd());
  }

  window.addEventListener("resize", () => {
    if (btnMasterStart.style.left) {
      const rect = btnMasterStart.getBoundingClientRect();
      applyPosition(rect.left, rect.top);
    }
  });
}

document.querySelectorAll(".nav-item[data-target], .nav-desktop-btn[data-target]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.getAttribute("data-target");
    if (target) switchTab("tab-" + target.replace(/^tab-/, ""));
  });
});

document.getElementById("btn-empty-go-camera")?.addEventListener("click", () => switchTab("tab-camera"));
document.getElementById("btn-empty-go-target")?.addEventListener("click", () => switchTab("tab-alvo"));

cameraSelect?.addEventListener("change", (e) => {
  if (state.isStreaming) {
    startCamera(e.target.value);
  }
});

fpsSelect?.addEventListener("change", (e) => {
  const selectedFps = parseInt(e.target.value, 10) || 15;
  applyCameraFpsProfile(selectedFps);
});

resolutionSelect?.addEventListener("change", (e) => {
  applyCameraResolution(e.target.value);
});

btnZoomAuto?.addEventListener("click", () => {
  if (state.isTargetLocked) return;
  const nextEnabled = !isAutoZoomActive();
  setAutoZoomEnabled(nextEnabled, "user_toggle");
  if (nextEnabled) {
    resetAutoZoomCycle(true);
  }
});

cameraZoomSlider?.addEventListener("input", (e) => {
  setAutoZoomEnabled(false, "manual_slider");
  applyCameraZoom(parseFloat(e.target.value));
});

zoomPresetButtons.forEach((btn) => {
  if (!btn.hasAttribute("data-zoom")) return;
  btn.addEventListener("click", () => {
    const z = parseFloat(btn.getAttribute("data-zoom"));
    if (!Number.isNaN(z)) {
      setAutoZoomEnabled(false, "manual_preset");
      applyCameraZoom(z);
    }
  });
});

sliderThreshold?.addEventListener("input", (e) => {
  state.threshold = parseInt(e.target.value, 10);
  thresholdVal.textContent = state.threshold;
});

sliderPurity?.addEventListener("input", (e) => {
  state.colorPurity = parseInt(e.target.value, 10);
  purityVal.textContent = state.colorPurity;
});

sliderExposure?.addEventListener("input", (e) => {
  state.exposureDimming = parseInt(e.target.value, 10) || 0;
  if (exposureVal) exposureVal.textContent = `${state.exposureDimming}%`;
  if (state.isTargetLocked && state.isStreaming) {
    state.laserWarmupUntil = performance.now() + 250;
    resetLaserBackground(true);
    applyHardwareExposure(state.exposureDimming);
  }
});

btnAutoCalibrateLaser?.addEventListener("click", () => {
  autoCalibrateLaserEnvironment();
});

sliderImuAccel?.addEventListener("input", (e) => {
  const val = Math.max(0.2, Math.min(3.0, parseFloat(e.target.value) || DEFAULT_IMU_CONFIG.accelThreshold));
  state.imuConfig.accelThreshold = val;
  syncImuConfigUI();
});

sliderImuGyro?.addEventListener("input", (e) => {
  const val = Math.max(1.5, Math.min(25.0, parseFloat(e.target.value) || DEFAULT_IMU_CONFIG.gyroThreshold));
  state.imuConfig.gyroThreshold = val;
  syncImuConfigUI();
});

sliderImuOrient?.addEventListener("input", (e) => {
  const val = Math.max(0.5, Math.min(8.0, parseFloat(e.target.value) || DEFAULT_IMU_CONFIG.orientThreshold));
  state.imuConfig.orientThreshold = val;
  syncImuConfigUI();
});

btnResetImuDefaults?.addEventListener("click", () => {
  state.imuConfig = { ...DEFAULT_IMU_CONFIG };
  syncImuConfigUI();
  if (diagnosticsPanel) {
    diagnosticsPanel.textContent = "Sensibilidade IMU restaurada para o padrão (0.7 m/s² | 6.0 °/s | 1.5°).";
  }
});

chkContinuousAdapt?.addEventListener("change", (e) => {
  state.laserAdaptConfig.continuousAdaptEnabled = Boolean(e.target.checked);
  saveLaserAdaptConfig();
  syncLaserAdaptConfigUI();
});

selectAdaptSpeed?.addEventListener("change", (e) => {
  state.laserAdaptConfig.adaptSpeed = e.target.value;
  saveLaserAdaptConfig();
  syncLaserAdaptConfigUI();
});

chkDarkZone?.addEventListener("change", (e) => {
  state.laserAdaptConfig.darkZoneEnabled = Boolean(e.target.checked);
  saveLaserAdaptConfig();
  syncLaserAdaptConfigUI();
});

sliderDarkZoneSens?.addEventListener("input", (e) => {
  const parsed = parseInt(e.target.value, 10);
  state.laserAdaptConfig.darkZoneSensitivity = Number.isNaN(parsed) ? 50 : parsed;
  saveLaserAdaptConfig();
  syncLaserAdaptConfigUI();
});

btnResetLaserAdaptDefaults?.addEventListener("click", () => {
  state.laserAdaptConfig = { ...DEFAULT_LASER_ADAPT_CONFIG };
  saveLaserAdaptConfig();
  syncLaserAdaptConfigUI();
  if (diagnosticsPanel) {
    diagnosticsPanel.textContent = "Adaptação Contínua e Dark Zone restauradas para o padrão.";
  }
});

function initPdfExportModal() {
  const openModal = () => {
    if (!pdfExportModal) return;
    if (pdfShooterName && !pdfShooterName.value && state.userName) {
      pdfShooterName.value = state.userName;
    }
    if (pdfExportStatus) pdfExportStatus.textContent = "";
    pdfExportModal.hidden = false;
    window.ExamPdfReport?.ensureJsPdfLoaded?.().catch(() => {});
  };

  const closeModal = () => {
    if (pdfExportModal) pdfExportModal.hidden = true;
  };

  const readMeta = () => ({
    shooterName: pdfShooterName ? pdfShooterName.value : "",
    documentId: pdfShooterDoc ? pdfShooterDoc.value : "",
    weaponInfo: pdfWeaponInfo ? pdfWeaponInfo.value : "",
    instructorName: pdfInstructorName ? pdfInstructorName.value : "",
    notes: pdfNotes ? pdfNotes.value : "",
    calibrationModel: state.targetCorners?.modelName || "",
    calibrationDictionary: state.targetCorners?.dictionary || "",
    calibrationZoom: Number(state.zoomLevel) || 1.0
  });

  const runExport = async (action) => {
    if (!window.ExamPdfReport || typeof window.ExamPdfReport.exportReportPdf !== "function") {
      if (pdfExportStatus) pdfExportStatus.textContent = "Módulo PDF não carregado.";
      return;
    }
    if (pdfExportStatus) pdfExportStatus.textContent = "Gerando relatório PDF...";
    try {
      const res = await window.ExamPdfReport.exportReportPdf(readMeta(), window.TargetAnalytics, action);
      if (pdfExportStatus) {
        if (res.method === "share") {
          pdfExportStatus.textContent = `Compartilhado: ${res.fileName}`;
        } else if (res.method === "cancelled") {
          pdfExportStatus.textContent = "Compartilhamento cancelado.";
        } else {
          pdfExportStatus.textContent = `PDF gerado: ${res.fileName}`;
        }
      }
    } catch (err) {
      if (pdfExportStatus) {
        pdfExportStatus.textContent = `Erro ao gerar PDF: ${err && err.message ? err.message : "falha"}`;
      }
    }
  };

  btnExportPdfModal?.addEventListener("click", openModal);
  btnTargetExportPdf?.addEventListener("click", openModal);
  btnPdfClose?.addEventListener("click", closeModal);
  pdfExportModal?.addEventListener("click", (e) => {
    if (e.target === pdfExportModal) closeModal();
  });
  btnPdfShare?.addEventListener("click", () => runExport("share"));
  btnPdfDownload?.addEventListener("click", () => runExport("download"));
}

function isDeviceStabilized() {
  if (state.isAutoRecalibrating || state.imuMicroTremorPaused || state.arucoLossPaused) {
    return false;
  }
  if (!state.imuHasData) {
    return true;
  }
  const now = typeof perfNowMs === "function" ? perfNowMs() : performance.now();
  return state.imuMotionStreak === 0 &&
    state.imuStableSince > 0 &&
    (now - state.imuStableSince) >= 600;
}

// Inicializacao sem ligar a camera automaticamente (Aguarda permissao explicita no Card da Aba 1)
loadSession();
loadLaserAdaptConfig();
initUserIdentity();
window.TargetAnalytics?.initUI({
  getSessionId: () => state.sessionId,
  getUserIdentity: () => getUserIdentity(),
  isTargetLocked: () => Boolean(state.isTargetLocked),
  onBeforeStartRecalibrate: () => {
    if (!state.pendingPostMotionRecalibration) return false;
    activateImmediateArucoRecalibration("RECALIBRANDO ALVO PARA INICIAR...", {
      switchToCamera: true,
      autoStartOnLock: true
    });
    return true;
  },
  onStartBlockedNoTarget: (msg) => {
    showTargetGuardNotice(msg || "Trave o alvo antes de iniciar");
    switchTab("tab-camera");
  },
  onNavigateCamera: () => switchTab("tab-camera"),
  isDeviceStabilized: () => isDeviceStabilized(),
  onStabilityWaitChanged: (isWaiting, roundState) => {
    if (!diagnosticsPanel || roundState !== "preparing") return;
    diagnosticsPanel.textContent = isWaiting
      ? "Movimento detectado: aguardando estabilização do aparelho para iniciar a rodada..."
      : "Aparelho estabilizado. Iniciando rodada em instantes...";
  },
  onSessionSynced: () => refreshActiveUsersList(),
  onRoundStart: () => {
    resetLaserBackground(true);
    if (typeof window !== "undefined" && typeof window.syncSerialPlotterSubtitle === "function") {
      window.syncSerialPlotterSubtitle();
    }
    if (typeof rollbackRecentShots === "function") {
      rollbackRecentShots(250, "aruco_lost");
    }
  },
  onClearShots: () => {
    state.shots = [];
    syncSimpleShotUI(null);
    renderShotsTable();
    redrawTargetView();
    saveSession();
  },
  onRedrawTarget: () => redrawTargetView(),
  onRescanArea: () => {
    const modelName = state.targetCorners ? state.targetCorners.modelName : null;
    window.TargetAnalytics?.scanTargetArea(targetCtx, state.targetWidth, state.targetHeight, modelName, true);
    redrawTargetView();
  },
  onExamModeChanged: (modeId) => {
    if (diagnosticsPanel) {
      diagnosticsPanel.textContent = `Modalidade alterada para: ${modeId}.`;
    }
    syncSimpleShotUI(null);
    redrawTargetView();
  },
  onMalfunction: (entry) => {
    if (diagnosticsPanel && entry) {
      diagnosticsPanel.textContent = `Pane registrada (série ${entry.seriesIndex + 1}). Pressione START para repetir ${entry.missingShots} disparo(s) faltante(s).`;
    }
  },
  onSafetyElimination: (evalRes) => {
    if (diagnosticsPanel && evalRes) {
      diagnosticsPanel.textContent = `Atirador ELIMINADO: ${evalRes.reason || "Infração de segurança"}.`;
    }
  }
});
window.TargetAnalytics?.syncShotsFromApp(state.shots);
syncThemeUI(document.body.classList.contains("dark-mode"));
syncSimpleShotUI(null);
renderShotsTable();
redrawTargetView();
startUserPresenceSync();
initMasterStartDraggable();
function initSerialPlotterModal() {
  const plotter = typeof window !== "undefined" ? window.LaserPlotter : null;
  if (!serialPlotterModal) return;

  const updateLastEventCard = (ev) => {
    if (!ev) {
      if (plotterEventBadge) {
        plotterEventBadge.textContent = "AGUARDANDO";
        plotterEventBadge.className = "plotter-badge";
      }
      if (plotterBaselineBadge) plotterBaselineBadge.textContent = "TRACKING";
      if (plotterMetricsSummary) {
        plotterMetricsSummary.textContent = "R: -- | deltaR: -- | deltaG: -- | Pureza: -- | Limiar: --";
      }
      return;
    }
    if (plotterEventBadge) {
      if (ev.eventType === "HIT") {
        plotterEventBadge.textContent = `HIT · ${ev.eventReason || "RED"}`;
        plotterEventBadge.className = "plotter-badge is-hit";
      } else if (ev.eventType === "BLOCKED") {
        plotterEventBadge.textContent = `BLOCKED · ${ev.eventReason || "FILTER"}`;
        plotterEventBadge.className = "plotter-badge is-blocked";
      } else {
        plotterEventBadge.textContent = "MONITORANDO";
        plotterEventBadge.className = "plotter-badge";
      }
    }
    if (plotterBaselineBadge) {
      plotterBaselineBadge.textContent = ev.baselineState || "TRACKING";
    }
    if (plotterMetricsSummary) {
      plotterMetricsSummary.textContent = `R: ${Math.round(ev.r)} | deltaR: ${Number(ev.deltaR).toFixed(1)} | deltaG: ${Number(ev.deltaG).toFixed(1)} | Pureza: ${Number(ev.pureza).toFixed(1)} | Limiar: ${Number(ev.limiar).toFixed(1)}`;
    }
  };

  if (plotter && typeof plotter.setLastEventListener === "function") {
    plotter.setLastEventListener((lastEv) => updateLastEventCard(lastEv));
  }
  if (plotter && typeof plotter.setDiagnosticsProvider === "function") {
    plotter.setDiagnosticsProvider(() => getFrameBudgetStats());
  }

  const syncPlotterStatusSubtitle = () => {
    if (!plotterStatusSubtitle) return;
    const armed = isLaserArmedByRound();
    if (armed) {
      plotterStatusSubtitle.textContent = "Rodada START ativa — capturando picos e disparos sem interromper";
    } else if (state.laserPlotterMonitor) {
      plotterStatusSubtitle.textContent = "Modo Monitoramento ativo (somente-leitura, sem pontuar no alvo)";
    } else {
      plotterStatusSubtitle.textContent = "Rodada parada — pressione START ou ative 'Monitorar sem START'";
    }
  };
  if (typeof window !== "undefined") {
    window.syncSerialPlotterSubtitle = syncPlotterStatusSubtitle;
  }

  const openModal = () => {
    state.laserPlotterOpen = true;
    state.laserTelemetryEnabled = true;
    serialPlotterModal.hidden = false;
    syncPlotterStatusSubtitle();
    if (plotter) {
      if (serialPlotterCanvas) plotter.setCanvas(serialPlotterCanvas);
      plotter.draw();
    }
  };

  const closeModal = () => {
    serialPlotterModal.hidden = true;
    state.laserPlotterOpen = false;
    state.laserTelemetryEnabled = false;
  };

  const downloadBlob = (content, mimeType, ext) => {
    if (typeof Blob === "undefined" || typeof URL === "undefined") return;
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    a.href = url;
    a.download = `serial_plotter_${stamp}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  btnOpenSerialPlotter?.addEventListener("click", openModal);
  btnPlotterClose?.addEventListener("click", closeModal);
  serialPlotterModal.addEventListener("click", (e) => {
    if (e.target === serialPlotterModal) closeModal();
  });

  btnPlotterFreeze?.addEventListener("click", () => {
    state.laserPlotterFrozen = !state.laserPlotterFrozen;
    btnPlotterFreeze.textContent = state.laserPlotterFrozen ? "Retomar" : "Congelar";
    plotter?.setFrozen(state.laserPlotterFrozen);
  });

  chkPlotterMonitor?.addEventListener("change", (e) => {
    state.laserPlotterMonitor = Boolean(e.target.checked);
    syncPlotterStatusSubtitle();
  });

  btnPlotterClear?.addEventListener("click", () => {
    plotter?.clear();
    if (typeof resetFrameBudgetStats === "function") {
      resetFrameBudgetStats();
    }
  });

  btnPlotterExportCsv?.addEventListener("click", () => {
    if (!plotter) return;
    downloadBlob(plotter.exportCsv(), "text/csv;charset=utf-8", "csv");
  });

  btnPlotterExportJson?.addEventListener("click", () => {
    if (!plotter) return;
    downloadBlob(plotter.exportJson(), "application/json;charset=utf-8", "json");
  });

  const seriesBindings = [
    [chkPlotterR, "r"],
    [chkPlotterDeltaR, "deltaR"],
    [chkPlotterLimiar, "limiar"],
    [chkPlotterPureza, "pureza"],
    [chkPlotterDeltaG, "deltaG"]
  ];
  seriesBindings.forEach(([el, key]) => {
    el?.addEventListener("change", (e) => {
      plotter?.setSeriesEnabled(key, Boolean(e.target.checked));
    });
  });

  if (typeof window !== "undefined") {
    window.addEventListener("resize", () => {
      if (state.laserPlotterOpen && plotter) {
        plotter.draw();
      }
    });
  }
}

initPdfExportModal();
initSerialPlotterModal();
if (typeof applyPerfProfile === "function") {
  applyPerfProfile((state.perfFlags || loadPerfFlags()).perfProfile || "auto", {
    skipSave: true,
    skipFpsChange: true,
    preserveEvalTimer: true
  });
}
syncArucoCalibrationButtonUI();
syncImuConfigUI();
syncLaserAdaptConfigUI();
if (targetOptionsDetails && typeof window !== "undefined") {
  let lastWideOptions = window.innerWidth >= 840;
  targetOptionsDetails.open = lastWideOptions;
  window.addEventListener("resize", () => {
    const isWide = window.innerWidth >= 840;
    if (isWide !== lastWideOptions) {
      lastWideOptions = isWide;
      targetOptionsDetails.open = isWide;
    }
  });
}
if (!state.isStreaming) {
  updateStatusBadge(false, "AGUARDANDO");
}
switchTab(document.body.classList.contains("tab-alvo") ? "tab-alvo" : "tab-camera");

if (typeof window !== "undefined") {
  window.getArucoPerfStats = () => ({ ...(state.arucoPerf || {}) });
  window.isDeviceStabilized = isDeviceStabilized;
  window.getPerfFlags = () => ({ ...(state.perfFlags || loadPerfFlags()) });
  window.setPerfFlag = setPerfFlag;
  window.resetPerfFlags = resetPerfFlags;
  window.getFrameBudgetStats = getFrameBudgetStats;
  window.resetFrameBudgetStats = resetFrameBudgetStats;
  window.recordPerfMetric = recordFrameBudgetMetric;
}
