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
const cameraZoomSlider = document.getElementById("camera-zoom-slider");
const cameraZoomVal = document.getElementById("camera-zoom-val");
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
const chkFlip = document.getElementById("chk-flip");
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

function renderShotsTable() {
  if (!shotsHistoryBody) return;
  if (!state.shots || state.shots.length === 0) {
    shotsHistoryBody.innerHTML = '<tr><td colspan="6" class="empty-row">Nenhum disparo registrado</td></tr>';
    return;
  }

  const isDark = document.body.classList.contains("dark-mode");
  const ta = window.TargetAnalytics;
  const colorMeta = ta && ta.FOUR_COLORS_META;
  const colorblind = Boolean(ta && ta.getExamState && ta.getExamState().colorblindMode);
  const rowsHtml = state.shots
    .slice()
    .reverse()
    .map(s => {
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
    })
    .join("");
  shotsHistoryBody.innerHTML = rowsHtml;
}

// ========================================================
// 1b. Web Workers para Performance
// ========================================================
let arucoWorker = null;
let laserWorker = null;
let workersSupported = false;

function initWorkers() {
  if (typeof Worker === "undefined") {
    console.warn("Web Workers não suportados, rodando no main thread");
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
    };

    laserWorker.onmessage = handleLaserResult;
    laserWorker.onerror = function(err) {
      console.warn("Erro no laserWorker, fazendo fallback para main thread:", err);
      state.laserWorkerBusy = false;
    };

    workersSupported = true;
    console.log("Web Workers inicializados com sucesso");
  } catch (e) {
    console.warn("Falha ao inicializar workers, rodando no main thread:", e);
    workersSupported = false;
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
    p.watchdogLastMs = +(roundTripMs || (perf && perf.workerTotalMs) || 0).toFixed(2);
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
  if (payload && payload.recycledBuffer instanceof ArrayBuffer) {
    state.recycledArucoBuffer = payload.recycledBuffer;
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
      evaluateOpticalDrift((payload && payload.corners) || null);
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
  state.laserWorkerBusy = false;
  const { type, payload } = e.data || {};
  if (payload && payload.recycledBuffer instanceof ArrayBuffer) {
    state.recycledLaserBuffer = payload.recycledBuffer;
  }
  const armedByRound = isLaserArmedByRound();
  const monitorOnly = !armedByRound && Boolean(state.laserPlotterOpen && state.laserPlotterMonitor);
  if (state.laserDetectionPaused || state.isAutoRecalibrating || (!armedByRound && !monitorOnly)) {
    return;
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
  recycledArucoBuffer: null,
  recycledLaserBuffer: null,

  // Motor ArUco (prioridade DICT_5X5_250) e Homografia 2D
  arucoDetector: typeof ArUcoUniversalDetector !== "undefined" ? new ArUcoUniversalDetector() : null,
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
    watchdogLastMs: 0,
    watchdogDroppedBusy: 0
  },

  // Protecao contra Descalibracao (IMU + Watchdog Optico)
  laserDetectionPaused: false,
  isAutoRecalibrating: false,
  imuAnchor: null,
  imuLatestOrientation: null,
  imuMonitoringActive: false,
  imuHasData: false,
  imuGravity: { x: 0, y: 0, z: 0, initialized: false },
  imuMotionStreak: 0,
  imuStableSince: 0,
  imuMicroTremorPaused: false,
  imuMicroTremorTimerId: null,
  imuMicroTremorLastAt: 0,
  imuConfig: {
    accelThreshold: sliderImuAccel ? (parseFloat(sliderImuAccel.value) || 0.7) : 0.7,
    gyroThreshold: sliderImuGyro ? (parseFloat(sliderImuGyro.value) || 6.0) : 6.0,
    orientThreshold: sliderImuOrient ? (parseFloat(sliderImuOrient.value) || 1.5) : 1.5
  },
  opticalWatchdogLastCheck: 0,
  opticalWatchdogIntervalMs: 800,
  opticalWatchdogDriftStreak: 0,
  opticalWatchdogPending: false,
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

window.addEventListener("beforeunload", () => {
  if (state.heartbeatTimerId) {
    clearInterval(state.heartbeatTimerId);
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

async function sendUserHeartbeat() {
  if (typeof fetch !== "function" || (typeof window !== "undefined" && window.location && window.location.protocol === "file:")) {
    state.serverOnline = false;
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
      syncUserPresenceUI();
      return false;
    }
    const data = await resp.json();
    state.serverOnline = true;
    state.activeUsersCount = Math.max(1, Number(data?.count) || 1);
    await refreshActiveUsersList();
    syncUserPresenceUI();
    return true;
  } catch (_) {
    state.serverOnline = false;
    syncUserPresenceUI();
    return false;
  }
}

function startUserPresenceSync() {
  sendUserHeartbeat();
  if (state.heartbeatTimerId) {
    clearInterval(state.heartbeatTimerId);
  }
  state.heartbeatTimerId = setInterval(() => {
    if (typeof document === "undefined" || document.visibilityState !== "hidden") {
      sendUserHeartbeat();
    }
  }, 20000);
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      sendUserHeartbeat();
    }
  });
}

// ========================================================
// 3. Sintetizador de Audio Web Audio API
// ========================================================
let audioCtx = null;

function playHitBeep(freq = 1600, durationMs = 70) {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = "sine";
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
function copyIntoRecycledBuffer(recycledBuffer, srcData) {
  if (recycledBuffer instanceof ArrayBuffer && recycledBuffer.byteLength === srcData.byteLength) {
    new Uint8ClampedArray(recycledBuffer).set(srcData);
    return recycledBuffer;
  }
  return null;
}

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
      const reusedBuf = copyIntoRecycledBuffer(state.recycledArucoBuffer, imgData.data);
      const tPrep1 = typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : tCap1;
      if (state.arucoPerf) {
        state.arucoPerf.lastCaptureMs = +(tCap1 - tCap0).toFixed(2);
        state.arucoPerf.lastBufferPrepMs = +(tPrep1 - tCap1).toFixed(2);
      }
      state.recycledArucoBuffer = null;
      const buf = reusedBuf || imgData.data.buffer;
      const requestId = (state.arucoRequestSeq || 0) + 1;
      state.arucoRequestSeq = requestId;
      state.arucoInFlightId = requestId;
      state.arucoInFlightAt = tPrep1;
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
          sentAt: tPrep1
        }
      }, [buf]);
    } catch (err) {
      console.warn("Fallback ArUco para main thread:", err);
      state.arucoWorkerBusy = false;
      state.arucoInFlightId = 0;
      workersSupported = false;
    }
  } else if (state.arucoDetector) {
    // Fallback: roda no main thread com mesma regra estrita
    const tCap0 = tsNow;
    const imgData = cameraCtx.getImageData(0, 0, w, h);
    const tDet0 = typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : tsNow;
    const rawMarkers = state.arucoDetector.detectMarkersDownsampled(imgData.data, w, h, 640);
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

  const statusTxt = markers.length > 0
    ? `${markers.length}/4 ARUCOS (${markers[0].dictionary.replace("DICT_", "")})`
    : "BUSCANDO 4 ARUCOS";
  if (cameraArucoState) cameraArucoState.textContent = statusTxt;
  badgeTarget.textContent = markers.length > 0
    ? `ALVO: ${markers.length}/4 MARCADORES`
    : "ALVO: BUSCANDO...";
  badgeTarget.className = "badge status-waiting";
  guideInstruction.textContent = markers.length > 0
    ? `ENCONTRADOS ${markers.length}/4 (ENQUADRE A FOLHA TODA)`
    : "APONTE PARA O ALVO (4 MARCADORES)";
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
      guideInstruction.textContent = `ESTABILIZANDO... ${progress}%`;
      guideInstruction.style.color = "#A9DFD8";

      if (elapsed >= state.autoLockDurationMs) {
        lockTargetWithCorners(corners);
        return;
      }
    } else {
      state.autoLockStartTime = now;
      lockProgressBar.style.width = "0%";
      guideInstruction.textContent = "ALINHE E MANTENHA FIRME";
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
  state.lastLaserTriggerX = -9999;
  state.lastLaserTriggerY = -9999;
  state.lastShotTimestamp = 0;
  state.laserWarmupUntil = performance.now() + 350;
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

    // Retifica o alvo canônico direto de frame limpo (sem contornos verdes/IDs do ArUco)
    warpTargetView(true);

    // Trava foco e balanco de branco quando suportados pelo hardware para evitar oscilacao de fundo/FPS
    applyCameraHardwareLock(true);

    // Feedback sonoro e visual imediato
    playLockSound();
    syncArucoCalibrationButtonUI();
    state.opticalWatchdogDriftStreak = 0;
    state.opticalWatchdogPending = false;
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

    // Muda automaticamente para a Aba 2 [Alvo Retificado]
    switchTab("tab-alvo");

    if (state.isAutoRecalibrating) {
      if (state.autoRecalibTimeoutId) {
        clearTimeout(state.autoRecalibTimeoutId);
        state.autoRecalibTimeoutId = null;
      }
      state.isAutoRecalibrating = false;
      updateStatusBadge(true, "RECALIBRANDO AMBIENTE...");
      Promise.resolve(autoCalibrateLaserEnvironment()).finally(() => {
        resetLaserBackground(true);
        state.laserDetectionPaused = false;
        if (state.isTargetLocked) {
          updateStatusBadge(true, "RECALIBRADO — PRONTO");
          diagnosticsPanel.textContent = "Alvo e ambiente recalibrados automaticamente após movimento.";
        }
      });
    } else {
      state.laserDetectionPaused = false;
    }
  } else {
    state.isTargetLocked = false;
    syncZoomControlsDisabled(false);
  }
}

function unlockTarget() {
  invalidatePendingArucoRequests();
  state.isTargetLocked = false;
  state.targetCorners = null;
  state.homographyMatrix = null;
  state.lockedTargetImageData = null;
  state.autoLockStartTime = 0;
  state.autoLockLastValidAt = 0;
  state.lastArucoCheckTime = 0;
  state.lastTargetCenter = null;
  state.manualCalibrationMode = false;
  state.manualPoints = [];
  state.detectedMarkers = [];
  state.markerCache.clear();
  if (state.imuMicroTremorTimerId) {
    clearTimeout(state.imuMicroTremorTimerId);
    state.imuMicroTremorTimerId = null;
  }
  state.imuMicroTremorPaused = false;
  state.imuMotionStreak = 0;
  state.arucoLossPaused = false;
  state.arucoLossStreak = 0;
  if (!state.arucoInFlightId) {
    state.arucoWorkerBusy = false;
  }
  if (state.arucoCalibrationArmed && state.arucoPerf) {
    state.arucoPerf.lockStartAt = perfNowMs();
  }
  state.laserWorkerBusy = false;
  state.recycledLaserBuffer = null;
  state.lastLaserTriggerX = -9999;
  state.lastLaserTriggerY = -9999;
  updateGuideCorners([], false);
  syncZoomControlsDisabled(false);
  resetLaserBackground(false);
  applyCameraHardwareLock(false);

  if (lockProgressContainer) lockProgressContainer.style.display = "none";
  if (lockProgressBar) lockProgressBar.style.width = "0%";
  if (guideInstruction) {
    guideInstruction.textContent = state.arucoCalibrationArmed
      ? "APONTE PARA OS 4 MARCADORES"
      : "ENQUADRE O ALVO E INICIE A CALIBRAÇÃO";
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

  if (forceCapture || !state.lockedTargetImageData) {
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
  }

  targetCtx.putImageData(state.lockedTargetImageData, 0, 0);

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

function detectLaserImpulse(now) {
  const armedByRound = isLaserArmedByRound();
  const monitorOnly = !armedByRound && Boolean(state.laserPlotterOpen && state.laserPlotterMonitor);
  if (state.laserDetectionPaused || state.isAutoRecalibrating || (!armedByRound && !monitorOnly)) {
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
    try {
      const imgData = extractLaserRoiImageData(startX, startY, roiW, roiH, w, h);
      const reusedBuf = copyIntoRecycledBuffer(state.recycledLaserBuffer, imgData.data);
      state.recycledLaserBuffer = null;
      const buf = reusedBuf || imgData.data.buffer;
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
          telemetryEnabled: Boolean(state.laserTelemetryEnabled)
        }
      }, [buf]);
      return;
    } catch (err) {
      console.warn("Fallback Laser para main thread:", err);
      state.laserWorkerBusy = false;
    }
  }

  // Fallback no main thread com as mesmas formulas do laser-worker.js (TCS34725 + Dark Zone)
  const clampVal = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));
  const isProp = (a, b, tol) => {
    if (a <= 0 && b <= 0) return true;
    if ((a > 0 && b <= 0) || (b > 0 && a <= 0)) return false;
    const mx = a > b ? a : b;
    const mn = a > b ? b : a;
    return mx <= 0 ? true : (mn / mx) >= (1.0 - tol);
  };

  const imgData = extractLaserRoiImageData(startX, startY, roiW, roiH, w, h);
  const data = imgData.data;
  const gridW = Math.ceil(roiW / 2);
  const gridH = Math.ceil(roiH / 2);
  const gridLen = gridW * gridH * 3;
  const rowStride = roiW * 4;

  const initOrCopyBg = (bgArr, adaptObj) => {
    let gI = 0;
    let sR = 0, sG = 0, sB = 0, cnt = 0;
    for (let y = 0; y < roiH; y += 2) {
      const rowOff = y * rowStride;
      const absY = startY + y;
      for (let x = 0; x < roiW; x += 2) {
        let inEx = false;
        if (boxes) {
          const absX = startX + x;
          for (let b = 0; b < boxes.length; b++) {
            const box = boxes[b];
            if (absX >= box.minX && absX <= box.maxX && absY >= box.minY && absY <= box.maxY) {
              inEx = true;
              break;
            }
          }
        }
        const idx = rowOff + (x * 4);
        const r = data[idx], g = data[idx + 1], b = data[idx + 2];
        bgArr[gI] = r;
        bgArr[gI + 1] = g;
        bgArr[gI + 2] = b;
        if (!inEx) {
          sR += r; sG += g; sB += b; cnt++;
        }
        gI += 3;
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
  const effThreshSlider = clampVal(rawThresh - 25, 105, 230);
  const effPuritySlider = clampVal(rawPurity * 0.45, 6, 35);
  const minDeltaRSlider = clampVal((rawThresh - 120) * 0.16, 10, 24);

  const sensNorm = clampVal(((Number.isFinite(darkSens) ? darkSens : 50) - 50) / 50, -1, 1);
  const darkBaseDelta = 22 - sensNorm * 5;
  const darkBasePurity = 14 - sensNorm * 3;
  const darkMinRDyn = clampVal(95 - sensNorm * 10, 78, 120);

  let effThreshDyn = effThreshSlider;
  let minDeltaRDyn = minDeltaRSlider;
  let effPurityDyn = effPuritySlider;
  let darkMinDeltaRDyn = darkBaseDelta;
  let darkMinPurityDyn = darkBasePurity;

  if (adaptOn && adapt.ambientInitialized) {
    effThreshDyn = clampVal(Math.max(effThreshSlider, adapt.ambientMeanR + 15), 105, 245);
    minDeltaRDyn = clampVal(Math.max(minDeltaRSlider, adapt.noiseFloorDeltaR * 2.2 + 6), 10, 48);
    effPurityDyn = clampVal(Math.max(effPuritySlider, adapt.noiseFloorPurity + 6), 8, 60);
    darkMinDeltaRDyn = clampVal(Math.max(darkBaseDelta, adapt.noiseFloorDarkDeltaR * 2.2 + 8), 16, 55);
    darkMinPurityDyn = clampVal(Math.max(darkBasePurity, adapt.noiseFloorDarkPurity + 6), 11, 45);
  }

  const effPurity075 = effPurityDyn * 0.75;
  const fastEarlySkipR = darkOn ? Math.min(90, darkMinRDyn) : effThreshDyn;
  const fastEarlySkipDelta = Math.min(10, minDeltaRDyn);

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
  let gIdx = 0;

  const emitFallbackTelemetry = (sample) => {
    if (!state.laserTelemetryEnabled) return;
    if (typeof window !== "undefined" && window.LaserPlotter && typeof window.LaserPlotter.pushTelemetry === "function") {
      window.LaserPlotter.pushTelemetry(sample, now);
    }
  };

  for (let y = 0; y < roiH; y += 2) {
    const rowOffset = y * rowStride;
    const absY = startY + y;
    for (let x = 0; x < roiW; x += 2) {
      if (boxes) {
        const absX = startX + x;
        let inExcluded = false;
        for (let b = 0; b < boxes.length; b++) {
          const box = boxes[b];
          if (absX >= box.minX && absX <= box.maxX && absY >= box.minY && absY <= box.maxY) {
            inExcluded = true;
            break;
          }
        }
        if (inExcluded) {
          gIdx += 3;
          continue;
        }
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

      if (deltaR > peakScore) {
        peakScore = deltaR;
        peakR = r;
        peakDeltaR = deltaR;
        peakDeltaG = deltaG;
        peakPurity = minPurity;
      }

      if (r < fastEarlySkipR || deltaR < fastEarlySkipDelta) {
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
        const alpha = adapt.continuousLight ? 0.50 : ((deltaR > 8 && rgDiff > 8) ? 0.05 : 0.18);
        const keep = 1 - alpha;
        bg[gIdx] = prevR * keep + r * alpha;
        bg[gIdx + 1] = prevG * keep + g * alpha;
        bg[gIdx + 2] = prevB * keep + b * alpha;
        gIdx += 3;
        continue;
      }

      const nonPropRed = !isProp(deltaR, deltaG, 0.38) &&
                         !isProp(deltaR, deltaB, 0.38) &&
                         deltaR > (deltaG > 0 ? deltaG : 0) * 1.30 &&
                         deltaR > (deltaB > 0 ? deltaB : 0) * 1.20;

      const isRedLaser = (
        r >= effThreshDyn &&
        rgDiff >= effPurityDyn &&
        rbDiff >= effPurity075 &&
        deltaR >= minDeltaRDyn &&
        (deltaR - deltaG) >= 3 &&
        nonPropRed
      );

      const darkMaxOtherDelta = deltaG > deltaB ? (deltaG > 0 ? deltaG : 0) : (deltaB > 0 ? deltaB : 0);
      const nonPropDark = !isProp(deltaR, deltaG, 0.42) &&
                          !isProp(deltaR, deltaB, 0.42) &&
                          deltaR > darkMaxOtherDelta * 1.40;

      const isDarkZoneLaser = darkOn && (
        prevR < 135 &&
        r >= darkMinRDyn &&
        deltaR >= darkMinDeltaRDyn &&
        rgDiff >= darkMinPurityDyn &&
        rbDiff >= darkMinPurityDyn &&
        (deltaR - deltaG) >= 10 &&
        (deltaR - deltaB) >= 10 &&
        nonPropDark
      );

      const nonPropSat = !isProp(deltaR, deltaG, 0.30) &&
                         !isProp(deltaR, deltaB, 0.30) &&
                         deltaR > (deltaG > 0 ? deltaG : 0) * 1.25 &&
                         deltaR > (deltaB > 0 ? deltaB : 0) * 1.25;

      const isSaturatedCore = (
        r >= 235 &&
        deltaR >= 14 &&
        rgDiff >= 14 &&
        rbDiff >= 16 &&
        (deltaR - deltaG) >= 14 &&
        (deltaR - deltaB) >= 14 &&
        nonPropSat
      );

      if (isRedLaser || isDarkZoneLaser || isSaturatedCore) {
        highDeltaSeen = true;
        const weight = Math.max(1, deltaR + rgDiff);
        weightedX += (startX + x) * weight;
        weightedY += (startY + y) * weight;
        totalWeight += weight;
        hitCount++;
        if (isRedLaser) redHitCount++;
        if (isSaturatedCore) satHitCount++;
        if (isDarkZoneLaser) {
          darkHitCount++;
          if (deltaR > peakDarkDeltaR) peakDarkDeltaR = deltaR;
        }
        if (deltaR >= peakScore - 1e-6) {
          peakR = r;
          peakDeltaR = deltaR;
          peakDeltaG = deltaG;
          peakPurity = minPurity;
        }
      } else {
        if (deltaR >= minDeltaRDyn && (isProp(deltaR, deltaG, 0.38) || isProp(deltaR, deltaB, 0.38))) {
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
        const alpha = adapt.continuousLight ? 0.50 : ((deltaR > 8 && rgDiff > 8) ? 0.05 : 0.18);
        const keep = 1 - alpha;
        bg[gIdx] = prevR * keep + r * alpha;
        bg[gIdx + 1] = prevG * keep + g * alpha;
        bg[gIdx + 2] = prevB * keep + b * alpha;
      }

      gIdx += 3;
    }
  }

  const frameMeanR = framePixels > 0 ? (frameSumR / framePixels) : adapt.ambientMeanR;
  const frameMeanG = framePixels > 0 ? (frameSumG / framePixels) : adapt.ambientMeanG;
  const frameMeanB = framePixels > 0 ? (frameSumB / framePixels) : adapt.ambientMeanB;

  const meanShiftR = adapt.ambientInitialized ? (frameMeanR - adapt.ambientMeanR) : 0;
  const meanShiftG = adapt.ambientInitialized ? (frameMeanG - adapt.ambientMeanG) : 0;
  const meanShiftB = adapt.ambientInitialized ? (frameMeanB - adapt.ambientMeanB) : 0;
  const absGlobalShift = Math.max(Math.abs(meanShiftR), Math.abs(meanShiftG), Math.abs(meanShiftB));

  const isAbruptGlobalJump = adaptOn && adapt.ambientInitialized && (absGlobalShift >= 26 || hitCount > 1500);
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
      limiar: +effThreshDyn.toFixed(1),
      minDeltaR: +minDeltaRDyn.toFixed(1),
      baselineState: "REANCHORING",
      triggerRule: null,
      rejectReason: "SHIFT"
    });
    return;
  }

  if (adaptOn && highDeltaSeen && hitCount >= 1 && hitCount <= 1500) {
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
    const cKeep = 0.55;
    const cAlpha = 0.45;
    let cIdx = 0;
    for (let y = 0; y < roiH; y += 2) {
      const rowOff = y * rowStride;
      for (let x = 0; x < roiW; x += 2) {
        const idx = rowOff + (x * 4);
        bg[cIdx] = bg[cIdx] * cKeep + data[idx] * cAlpha;
        bg[cIdx + 1] = bg[cIdx + 1] * cKeep + data[idx + 1] * cAlpha;
        bg[cIdx + 2] = bg[cIdx + 2] * cKeep + data[idx + 2] * cAlpha;
        cIdx += 3;
      }
    }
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
      limiar: +effThreshDyn.toFixed(1),
      minDeltaR: +minDeltaRDyn.toFixed(1),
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
      limiar: +effThreshDyn.toFixed(1),
      minDeltaR: +minDeltaRDyn.toFixed(1),
      baselineState: "TRACKING",
      triggerRule: null,
      rejectReason: "CONT"
    });
    return;
  }

  if (hitCount >= 1 && hitCount <= 1500 && totalWeight > 0) {
    const isDarkOnly = (redHitCount === 0 && satHitCount === 0);
    const darkCoherenceOk = !isDarkOnly || darkHitCount >= 2 || peakDarkDeltaR >= (darkMinDeltaRDyn * 1.45);
    if (!darkCoherenceOk) {
      state.laserWasActive = false;
      emitFallbackTelemetry({
        r: Math.round(peakR || frameMeanR),
        deltaR: +peakDeltaR.toFixed(1),
        deltaG: +peakDeltaG.toFixed(1),
        pureza: +peakPurity.toFixed(1),
        limiar: +darkMinDeltaRDyn.toFixed(1),
        minDeltaR: +darkMinDeltaRDyn.toFixed(1),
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
        limiar: +(fbRule === "DARK" ? darkMinDeltaRDyn : effThreshDyn).toFixed(1),
        minDeltaR: +(fbRule === "DARK" ? darkMinDeltaRDyn : minDeltaRDyn).toFixed(1),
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
    if (hitCount > 1500) fbRejectReason = "SHIFT";
    else if (propRejectedCount > 0) fbRejectReason = "PROP";
  }

  const frozen = now <= adapt.baselineFreezeUntil || hitCount > 0;
  emitFallbackTelemetry({
    r: Math.round(peakR || frameMeanR),
    deltaR: +peakDeltaR.toFixed(1),
    deltaG: +peakDeltaG.toFixed(1),
    pureza: +peakPurity.toFixed(1),
    limiar: +effThreshDyn.toFixed(1),
    minDeltaR: +minDeltaRDyn.toFixed(1),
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

  if (typeof syncSimpleShotUI === "function") syncSimpleShotUI(lastShot);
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
  playHitBeep(shot.penaltyReason ? 950 : 1800, shot.penaltyReason ? 120 : 70);

  syncSimpleShotUI(shot);
  renderShotsTable();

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

function syncZoomControlsDisabled(disabled) {
  if (cameraZoomSlider) cameraZoomSlider.disabled = Boolean(disabled);
  zoomPresetButtons.forEach(btn => {
    btn.disabled = Boolean(disabled);
  });
}

function syncZoomUI(zoomValue) {
  const z = Number(zoomValue) || 1.0;
  if (cameraZoomVal) cameraZoomVal.textContent = `${z.toFixed(1)}x`;
  if (cameraZoomSlider) cameraZoomSlider.value = z.toFixed(1);
  zoomPresetButtons.forEach(btn => {
    const btnZ = parseFloat(btn.getAttribute("data-zoom"));
    btn.classList.toggle("active", Math.abs(btnZ - z) < 0.08);
  });
}

async function applyCameraZoom(requestedZoom) {
  if (state.isTargetLocked) return;
  const z = Math.max(1.0, Math.min(4.0, Math.round((Number(requestedZoom) || 1.0) * 10) / 10));
  state.zoomLevel = z;
  syncZoomUI(z);

  let hwZoom = 1.0;
  if (state.currentStream) {
    try {
      const track = state.currentStream.getVideoTracks()[0];
      const caps = track && typeof track.getCapabilities === "function" ? track.getCapabilities() : null;
      if (caps && caps.zoom && typeof caps.zoom.max === "number" && caps.zoom.max > (caps.zoom.min || 1)) {
        const minZ = Math.max(1.0, Number(caps.zoom.min) || 1.0);
        const maxZ = Number(caps.zoom.max);
        const hwTarget = Math.min(maxZ, Math.max(minZ, z));
        await track.applyConstraints({ advanced: [{ zoom: hwTarget }] });
        const applied = typeof track.getSettings === "function" ? track.getSettings().zoom : hwTarget;
        hwZoom = applied && applied >= minZ ? applied : hwTarget;
      }
    } catch (_) {
      hwZoom = 1.0;
    }
  }

  state.hwZoom = hwZoom;
  state.digitalZoom = Math.max(1.0, z / Math.max(1.0, hwZoom));
  state.markerCache.clear();
  state.autoLockStartTime = 0;
}

async function applyCameraHardwareLock(locked) {
  if (!state.currentStream) return;
  try {
    const track = state.currentStream.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== "function") return;
    const caps = track.getCapabilities();
    const adv = {};

    if (Array.isArray(caps.focusMode)) {
      if (locked && caps.focusMode.includes("manual")) {
        adv.focusMode = "manual";
      } else if (!locked && caps.focusMode.includes("continuous")) {
        adv.focusMode = "continuous";
      }
    }
    if (Array.isArray(caps.whiteBalanceMode)) {
      if (locked && caps.whiteBalanceMode.includes("manual")) {
        adv.whiteBalanceMode = "manual";
      } else if (!locked && caps.whiteBalanceMode.includes("continuous")) {
        adv.whiteBalanceMode = "continuous";
      }
    }
    if (Array.isArray(caps.exposureMode) && state.exposureDimming > 0) {
      if (locked && caps.exposureMode.includes("manual")) {
        adv.exposureMode = "manual";
      } else if (!locked && caps.exposureMode.includes("continuous")) {
        adv.exposureMode = "continuous";
      }
    }

    if (Object.keys(adv).length > 0) {
      await track.applyConstraints({ advanced: [adv] });
    }
  } catch (_) {}

  await applyHardwareExposure(locked ? state.exposureDimming : 0);
}

async function _openCameraStream(deviceId, res, targetFps) {
  const buildConstraints = (strictMinFps) => {
    const videoCfg = {
      width: { ideal: res.width },
      height: { ideal: res.height },
      frameRate: strictMinFps
        ? { ideal: targetFps, min: targetFps >= 30 ? 24 : 10 }
        : { ideal: targetFps }
    };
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

function updateHardwareTelemetry(stream, targetFps) {
  const track = stream && stream.getVideoTracks ? stream.getVideoTracks()[0] : null;
  const settings = track && typeof track.getSettings === "function" ? track.getSettings() : {};
  const hwFps = settings.frameRate ? Math.round(settings.frameRate) : 0;
  state.hwFrameRate = hwFps;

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
      videoTrack.onended = () => {
        if (!state.isStreaming) return;
        stopCamera();
        if (state.isTargetLocked) {
          state.isTargetLocked = false;
          state.homographyMatrix = null;
          state.targetCorners = null;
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
    state.laserWorkerBusy = false;

    if (cameraPermissionGate) cameraPermissionGate.style.display = "none";
    if (cameraLiveArea) cameraLiveArea.style.display = "flex";

    updateStatusBadge(true, "CAMERA ATIVA");

    cameraCanvas.width = video.videoWidth || desiredRes.width;
    cameraCanvas.height = video.videoHeight || desiredRes.height;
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
        await track.applyConstraints({
          frameRate: newFps >= 30
            ? { ideal: newFps, min: Math.min(newFps, 24) }
            : { ideal: newFps, max: newFps }
        });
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
  state.renderLoopRunning = false;
  state.currentFps = 0;
  state.hwFrameRate = 0;
  state.recycledArucoBuffer = null;
  state.recycledLaserBuffer = null;
  if (badgeFps) badgeFps.textContent = "0 FPS";
  if (cameraFpsVal) cameraFpsVal.textContent = `0 FPS (Alvo: ${state.targetFps || 15} FPS)`;
  updateStatusBadge(false, "AGUARDANDO");
}

function updateStatusBadge(active, text) {
  badgeStatus.textContent = text;
  if (statusDot) {
    statusDot.classList.toggle("online", Boolean(active));
  }
}

function applyViewMode(mode) {
  if (mode === "target") {
    switchTab("tab-alvo");
  } else if (mode === "camera" || mode === "searching") {
    switchTab("tab-camera");
  }
}

function processCameraFrame(now, forceNewFrame = false) {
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
  }

  // So copia o frame completo quando buscando ArUcos ou com aba Camera aberta
  const needsFullCameraDraw = !state.isTargetLocked || document.body.classList.contains("tab-camera");
  if (needsFullCameraDraw) {
    drawCameraView(cameraCtx, cameraCanvas.width, cameraCanvas.height);
  }

  if (!state.isTargetLocked) {
    if (state.arucoCalibrationArmed && !state.manualCalibrationMode && now - state.lastArucoCheckTime >= state.arucoIntervalMs) {
      state.lastArucoCheckTime = now;
      processTargetDetection(now);
    }
    drawTargetTrackingOverlay();
  } else {
    runOpticalDriftWatchdog(now);
    detectLaserImpulse(now);
  }
}

function startVideoCaptureLoop() {
  state.renderLoopRunning = true;
  const supportsRvfc = typeof video.requestVideoFrameCallback === "function";

  if (supportsRvfc) {
    const onVideoFrame = (now) => {
      if (!state.isStreaming) {
        state.renderLoopRunning = false;
        state.videoFrameCallbackId = null;
        return;
      }
      try {
        processCameraFrame(now, true);
      } catch (err) {
        console.error("Erro recuperado no videoFrameCallback:", err);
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

function getImuThresholds() {
  const cfg = state.imuConfig || DEFAULT_IMU_CONFIG;
  const accelLimit = Math.max(0.2, Math.min(3.0, Number(cfg.accelThreshold) || DEFAULT_IMU_CONFIG.accelThreshold));
  const gyroLimit = Math.max(1.5, Math.min(25.0, Number(cfg.gyroThreshold) || DEFAULT_IMU_CONFIG.gyroThreshold));
  const orientLimit = Math.max(0.5, Math.min(8.0, Number(cfg.orientThreshold) || DEFAULT_IMU_CONFIG.orientThreshold));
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
  if (!state.isTargetLocked || state.isAutoRecalibrating) return;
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
    if (!state.isTargetLocked || state.isAutoRecalibrating) {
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
    state.imuMicroTremorPaused = false;
    state.laserDetectionPaused = false;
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
      state.imuGravity = { x: rx, y: ry, z: rz, initialized: true };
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
  const rot = event.rotationRate || {};
  const rotRate = Math.max(
    Math.abs(Number(rot.alpha) || 0),
    Math.abs(Number(rot.beta) || 0),
    Math.abs(Number(rot.gamma) || 0)
  );

  const { accelLimit, gyroLimit, accelStable, gyroStable } = getImuThresholds();

  const now = performance.now();
  if (linearAccelMag < accelStable && rotRate < gyroStable) {
    if (state.imuStableSince === 0) state.imuStableSince = now;
  } else {
    state.imuStableSince = 0;
  }

  if (state.isTargetLocked && !state.isAutoRecalibrating) {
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

function handleDeviceOrientation(event) {
  if (!state.imuMonitoringActive || !event) return;
  if (event.alpha === null && event.beta === null && event.gamma === null) return;
  state.imuHasData = true;
  state.imuLatestOrientation = {
    alpha: Number(event.alpha) || 0,
    beta: Number(event.beta) || 0,
    gamma: Number(event.gamma) || 0
  };

  if (state.isTargetLocked && !state.isAutoRecalibrating && state.imuAnchor) {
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

function evaluateOpticalDrift(detectedCorners) {
  if (!state.isTargetLocked || state.isAutoRecalibrating || !state.targetCorners) return;
  if (state.targetCorners.modelName === "CALIBRACAO MANUAL") return;

  if (!detectedCorners || !detectedCorners.tl || !detectedCorners.tr || !detectedCorners.br || !detectedCorners.bl) {
    // Menos de 4 ArUcos visíveis: ignora silenciosamente (sem pausar laser nem recalibrar)
    state.opticalWatchdogDriftStreak = 0;
    state.arucoLossStreak = 0;
    return;
  }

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
    state.arucoLossPaused = true;
    state.laserDetectionPaused = true;
    if (typeof rollbackRecentShots === "function") {
      rollbackRecentShots(250, "optical_drift");
    }
    if (state.opticalWatchdogDriftStreak >= 2) {
      state.opticalWatchdogDriftStreak = 0;
      state.arucoLossStreak = 0;
      onCameraMotionOrDriftDetected("optical_drift");
    }
    return;
  }

  state.opticalWatchdogDriftStreak = 0;
  state.arucoLossStreak = 0;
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
      rollbackRecentShots(250, "aruco_lost");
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
  if (!state.isTargetLocked || state.isAutoRecalibrating || state.manualCalibrationMode) return;
  if (state.targetCorners?.modelName === "CALIBRACAO MANUAL") return;

  const baseInterval = state.opticalWatchdogIntervalMs || 800;
  const adaptiveMin = (state.arucoPerf && state.arucoPerf.watchdogLastMs > 120)
    ? Math.min(1600, Math.round(state.arucoPerf.watchdogLastMs * 6))
    : 0;
  const effectiveInterval = Math.max(baseInterval, adaptiveMin);
  if (now - state.opticalWatchdogLastCheck < effectiveInterval) return;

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
    state.opticalWatchdogLastCheck = now;
    state.arucoWorkerBusy = true;
    state.opticalWatchdogPending = true;
    try {
      const tCap0 = tsNow;
      const imgData = captureOpticalWatchdogImageData(w, h);
      const tCap1 = perfNowMs();
      const reusedBuf = copyIntoRecycledBuffer(state.recycledArucoBuffer, imgData.data);
      const tPrep1 = perfNowMs();
      if (state.arucoPerf) {
        state.arucoPerf.lastCaptureMs = +(tCap1 - tCap0).toFixed(2);
        state.arucoPerf.lastBufferPrepMs = +(tPrep1 - tCap1).toFixed(2);
      }
      state.recycledArucoBuffer = null;
      const buf = reusedBuf || imgData.data.buffer;
      const requestId = (state.arucoRequestSeq || 0) + 1;
      state.arucoRequestSeq = requestId;
      state.arucoInFlightId = requestId;
      state.arucoInFlightAt = tPrep1;
      arucoWorker.postMessage({
        type: "detect",
        payload: {
          buffer: buf,
          width: w,
          height: h,
          targetSize: 640,
          markerCache: [],
          markerCacheTtlMs: state.markerCacheTtlMs,
          now: tsNow,
          requestId,
          mode: "watchdog",
          expectedDictionary: state.targetCorners ? state.targetCorners.dictionary : null,
          sentAt: tPrep1
        }
      }, [buf]);
    } catch (_) {
      state.arucoWorkerBusy = false;
      state.arucoInFlightId = 0;
      state.opticalWatchdogPending = false;
    }
  } else if (state.arucoDetector) {
    state.opticalWatchdogLastCheck = now;
    const tCap0 = tsNow;
    const imgData = captureOpticalWatchdogImageData(w, h);
    const tDet0 = perfNowMs();
    const rawMarkers = state.arucoDetector.detectMarkersDownsampled(imgData.data, w, h, 640);
    const detectedCorners = identifyTargetCorners(rawMarkers);
    const tDet1 = perfNowMs();
    if (state.arucoPerf) {
      state.arucoPerf.lastCaptureMs = +(tDet0 - tCap0).toFixed(2);
      state.arucoPerf.watchdogLastMs = +(tDet1 - tCap0).toFixed(2);
    }
    evaluateOpticalDrift(detectedCorners);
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
  state.imuMicroTremorPaused = false;
}

function onCameraMotionOrDriftDetected(reason = "motion") {
  if (!state.isTargetLocked || state.isAutoRecalibrating) return;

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

  if (typeof rollbackRecentShots === "function") {
    rollbackRecentShots(250, reason);
  }
  const extReason = String(reason || "").startsWith("imu") ? "IMU" : "OPTICAL_DRIFT";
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

    // Destrava homografia antiga e inicia recalibracao automatica ArUco
    state.isTargetLocked = false;
    state.targetCorners = null;
    state.homographyMatrix = null;
    state.lockedTargetImageData = null;
    state.detectedMarkers = [];
    state.markerCache.clear();
    state.autoLockStartTime = 0;
    state.autoLockLastValidAt = 0;
    state.lastArucoCheckTime = 0;
    state.arucoCalibrationArmed = true;
    if (state.arucoPerf) {
      state.arucoPerf.lockStartAt = typeof perfNowMs === "function" ? perfNowMs() : performance.now();
    }
    syncZoomControlsDisabled(false);
    syncArucoCalibrationButtonUI();
    updateStatusBadge(true, "RECALIBRANDO ARUCO...");
    if (cameraArucoState) cameraArucoState.textContent = "RECALIBRANDO 4 ARUCOS...";

    // Guarda de Timeout (10s) se o alvo foi removido do campo de visao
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
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && (ScreenKeepAwake.keepAwakeDesired || state.isStreaming)) {
      ScreenKeepAwake.requestWakeLock();
    }
  });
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
  invalidatePendingArucoRequests();
  state.arucoCalibrationArmed = false;
  state.isTargetLocked = false;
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
  state.imuMicroTremorPaused = false;
  state.imuMotionStreak = 0;
  state.arucoLossPaused = false;
  state.arucoLossStreak = 0;
  state.autoLockStartTime = 0;
  syncZoomControlsDisabled(false);
  stopCamera();
  ScreenKeepAwake.releaseWakeLock();
  if (cameraLiveArea) cameraLiveArea.style.display = "none";
  if (cameraPermissionGate) cameraPermissionGate.style.display = "flex";
  if (cameraArucoState) cameraArucoState.textContent = "CÂMERA DESLIGADA";
  if (guideInstruction) {
    guideInstruction.textContent = "ENQUADRE O ALVO E INICIE A CALIBRAÇÃO";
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
    unlockTarget();
    if (cameraArucoState) cameraArucoState.textContent = "BUSCANDO 4 ARUCOS";
  } else if (state.arucoCalibrationArmed) {
    invalidatePendingArucoRequests();
    state.arucoCalibrationArmed = false;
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
      guideInstruction.textContent = "ENQUADRE O ALVO E INICIE A CALIBRAÇÃO";
      guideInstruction.style.color = "#F8F8F8";
    }
  } else {
    state.manualCalibrationMode = false;
    state.arucoCalibrationArmed = true;
    state.autoLockStartTime = 0;
    state.autoLockLastValidAt = 0;
    state.lastArucoCheckTime = 0;
    state.markerCache.clear();
    if (state.arucoPerf) {
      state.arucoPerf.lockStartAt = typeof perfNowMs === "function" ? perfNowMs() : performance.now();
    }
    if (cameraArucoState) cameraArucoState.textContent = "BUSCANDO 4 ARUCOS";
    if (guideInstruction) {
      guideInstruction.textContent = "APONTE PARA OS 4 MARCADORES";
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
    return (navVisible ? nav.offsetHeight : 0) + 12;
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

cameraZoomSlider?.addEventListener("input", (e) => {
  applyCameraZoom(parseFloat(e.target.value));
});

zoomPresetButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const z = parseFloat(btn.getAttribute("data-zoom"));
    if (!Number.isNaN(z)) {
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
  };

  const closeModal = () => {
    if (pdfExportModal) pdfExportModal.hidden = true;
  };

  const readMeta = () => ({
    shooterName: pdfShooterName ? pdfShooterName.value : "",
    documentId: pdfShooterDoc ? pdfShooterDoc.value : "",
    weaponInfo: pdfWeaponInfo ? pdfWeaponInfo.value : "",
    instructorName: pdfInstructorName ? pdfInstructorName.value : "",
    notes: pdfNotes ? pdfNotes.value : ""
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
      diagnosticsPanel.textContent = `Candidato ELIMINADO: ${evalRes.reason || "Infração de segurança"}.`;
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
syncArucoCalibrationButtonUI();
syncImuConfigUI();
syncLaserAdaptConfigUI();
switchTab(document.body.classList.contains("tab-alvo") ? "tab-alvo" : "tab-camera");

if (typeof window !== "undefined") {
  window.getArucoPerfStats = () => ({ ...(state.arucoPerf || {}) });
  window.isDeviceStabilized = isDeviceStabilized;
}
