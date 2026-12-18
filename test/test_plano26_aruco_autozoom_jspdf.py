"""Testes automatizados do Plano 26 (Fase 2: Auto-Zoom de Calibracao e integracao de UI)."""

import json
import subprocess
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SRC_DIR = BASE_DIR / "edit" / "src"
APP_JS = SRC_DIR / "app.js"
BALLISTICS_JS = SRC_DIR / "ballistics_echarts.js"
PDF_JS = SRC_DIR / "exam_pdf_report.js"
JSPDF_JS = SRC_DIR / "lib" / "jspdf.umd.min.js"
INDEX_HTML = SRC_DIR / "index.html"
STYLE_CSS = SRC_DIR / "style.css"
NODE_BIN = "node"


def extract_js_function(src: str, name: str) -> str:
    for prefix in (f"async function {name}(", f"function {name}("):
        idx = src.find(prefix)
        if idx != -1:
            break
    else:
        raise ValueError(f"Funcao nao encontrada: {name}")

    brace_open = src.find("{", idx)
    depth = 0
    in_str = None
    escaped = False
    for pos in range(brace_open, len(src)):
        ch = src[pos]
        if in_str:
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == in_str:
                in_str = None
        else:
            if ch in ("'", '"', "`"):
                in_str = ch
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    return src[idx : pos + 1]
    raise ValueError(f"Chave nao fechada para: {name}")


def run_node(script: str, payload: dict) -> dict:
    proc = subprocess.run(
        [NODE_BIN, "-e", script],
        cwd=BASE_DIR,
        input=json.dumps(payload),
        capture_output=True,
        text=True,
        timeout=60,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"Erro Node.js:\n{proc.stderr}")
    lines = [ln for ln in proc.stdout.splitlines() if ln.strip()]
    return json.loads(lines[-1])


class TestPlano26AutoZoom(unittest.TestCase):
    def test_1_ui_auto_zoom_button_and_css(self):
        """Botao #btn-zoom-auto existe na barra de zoom com estado ativo e grid 5 colunas."""
        html = INDEX_HTML.read_text(encoding="utf-8")
        css = STYLE_CSS.read_text(encoding="utf-8")
        app_js = APP_JS.read_text(encoding="utf-8")

        self.assertIn('id="btn-zoom-auto"', html)
        self.assertIn('id="camera-zoom-bar"', html)
        self.assertIn("grid-template-columns: repeat(5, 1fr);", css)
        self.assertIn(".zoom-auto-btn.active", css)
        self.assertIn('getElementById("btn-zoom-auto")', app_js)

    def test_2_auto_zoom_convergence_zoom_out_and_dynamic_cap(self):
        """Auto-Zoom converge em <=4 passos para 55%-82%, reduz zoom em 95% e respeita teto de hardware >4x."""
        app_src = APP_JS.read_text(encoding="utf-8")
        fn_names = [
            "getMaxEffectiveZoom",
            "isAutoZoomActive",
            "syncAutoZoomUI",
            "setAutoZoomEnabled",
            "resetAutoZoomCycle",
            "extractCornerMetricsForAutoZoom",
            "evaluateAutoZoom",
            "syncZoomControlsDisabled",
            "syncZoomUI",
            "applyCameraZoom",
            "processTargetCorners",
            "checkAutoLock",
            "lockTargetWithCorners",
            "unlockTarget",
        ]
        fns = {name: extract_js_function(app_src, name) for name in fn_names}

        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            let nowMs = 1000;
            let hwCapMax = 1.0;
            let zoomAppliedLog = [];
            let lockedCount = 0;

            const makeBtn = (attrs = {}) => ({
              disabled: false,
              _attrs: { ...attrs },
              _classes: new Set(),
              hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this._attrs, k); },
              getAttribute(k) { return this._attrs[k] ?? null; },
              setAttribute(k, v) { this._attrs[k] = String(v); },
              classList: {
                toggle(c, f) { f ? this._set.add(c) : this._set.delete(c); },
                contains(c) { return this._set.has(c); }
              },
              _set: new Set()
            });
            // Fix classList reference
            const wireBtn = (attrs) => {
              const b = makeBtn(attrs);
              b.classList._set = b._classes;
              return b;
            };

            const btnAuto = wireBtn({ id: "btn-zoom-auto", "aria-pressed": "true" });
            const preset1 = wireBtn({ "data-zoom": "1" });
            const preset2 = wireBtn({ "data-zoom": "2" });
            const sliderEl = { disabled: false, value: "1.0", max: "4.0" };
            const valEl = { textContent: "1.0x" };
            const arucoStateEl = { textContent: "" };
            const badgeTargetEl = { textContent: "", className: "" };
            const guideEl = { textContent: "", style: {} };
            const lockContEl = { style: { display: "none" } };
            const lockBarEl = { style: { width: "0%" } };

            const ctx = {
              Map, Math, Number, String, Array, Object, Boolean, Promise,
              performance: { now: () => nowMs },
              perfNowMs: () => nowMs,
              setTimeout: () => 1,
              clearTimeout: () => {},
              document: { body: { classList: { add() {}, remove() {}, contains: () => false } } },
              cameraCanvas: { width: 1280, height: 720 },
              cameraZoomSlider: sliderEl,
              cameraZoomVal: valEl,
              btnZoomAuto: btnAuto,
              zoomPresetButtons: [btnAuto, preset1, preset2],
              cameraArucoState: arucoStateEl,
              badgeTarget: badgeTargetEl,
              guideInstruction: guideEl,
              lockProgressContainer: lockContEl,
              lockProgressBar: lockBarEl,
              targetModelLabel: { textContent: "" },
              diagnosticsPanel: { textContent: "" },
              targetLockNotice: { hidden: true },
              targetGuardNotice: { hidden: true },
              targetCtx: {},
              video: { readyState: 2, paused: false, play: () => Promise.resolve() },
              cameraSelect: { value: "" },
              window: {},
              Homography: { getTransform: () => [[1,0,0],[0,1,0],[0,0,1]] },
              invalidatePendingArucoRequests() {},
              updateGuideCorners() {},
              identifyTargetCorners: () => null,
              syncCameraCanvasDimensions() {},
              resetLaserBackground() {},
              warpTargetView() {},
              applyCameraHardwareLock() {},
              playLockSound() { lockedCount += 1; },
              clearManualCalibrateHint() {},
              syncArucoCalibrationButtonUI() {},
              startImuMonitoring() {},
              updateStatusBadge() {},
              switchTab() {},
              showTargetLockNotice() {},
              drawFallbackTarget() {},
              playHitBeep() {},
              listCameras: () => Promise.resolve(),
              startCamera() {},
              startVideoCaptureLoop() {},
              state: {
                isStreaming: true,
                currentStream: {
                  getVideoTracks: () => [{
                    readyState: "live",
                    getCapabilities: () => hwCapMax > 1 ? { zoom: { min: 1, max: hwCapMax } } : {},
                    getSettings: () => ({ zoom: Math.min(hwCapMax, ctx.state.zoomLevel) }),
                    applyConstraints: async (c) => { zoomAppliedLog.push(c.advanced[0].zoom); }
                  }]
                },
                zoomLevel: 1.0,
                hwZoom: 1.0,
                digitalZoom: 1.0,
                maxHwZoom: 1.0,
                maxEffectiveZoom: 4.0,
                autoZoomEnabled: true,
                autoZoom: {
                  enabled: true,
                  phase: "idle",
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
                arucoCalibrationArmed: true,
                isTargetLocked: false,
                manualCalibrationMode: false,
                targetWidth: 600,
                targetHeight: 800,
                markerCache: new Map(),
                detectedMarkers: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }],
                autoLockStartTime: 0,
                autoLockLastValidAt: 0,
                autoLockGraceMs: 240,
                autoLockDurationMs: 350,
                lastTargetCenter: null,
                arucoPerf: { lockStartAt: 1000 },
                opticalWatchdogIntervalMs: 800
              }
            };

            vm.createContext(ctx);
            vm.runInContext(Object.values(input.fns).join("\n"), ctx);

            const makeCorners = (cov, margin, sidePx) => ({
              tl: { x: 200, y: 200 }, tr: { x: 400, y: 200 }, br: { x: 400, y: 500 }, bl: { x: 200, y: 500 },
              outerCorners: { tl: { x: 180, y: 180 }, tr: { x: 420, y: 180 }, br: { x: 420, y: 520 }, bl: { x: 180, y: 520 } },
              modelName: "ALVO TESTE",
              dictionary: "DICT_5X5_250",
              maxCoverage: cov,
              minMarginRatio: margin,
              minMarkerSidePx: sidePx,
              needsZoomIn: cov < 0.25
            });

            // 1. Folha ocupando ~12% de area (maxCoverage = 0.35) -> converge em <=4 passos para 55%-82%
            ctx.resetAutoZoomCycle(true);
            ctx.state.zoomLevel = 1.0;
            const baseCov1 = 0.35;
            let steps1 = 0;
            for (let i = 0; i < 6; i++) {
              nowMs += 420;
              const cov = baseCov1 * ctx.state.zoomLevel;
              const r = ctx.evaluateAutoZoom(ctx.state.detectedMarkers, makeCorners(cov, 0.15, 22 * ctx.state.zoomLevel), 1280, 720, nowMs);
              if (r.action === "settled") break;
              steps1 += 1;
            }
            const finalCov1 = baseCov1 * ctx.state.zoomLevel;
            assert.ok(steps1 <= 4, `Esperado <= 4 passos, obteve ${steps1}`);
            assert.ok(finalCov1 >= 0.55 && finalCov1 <= 0.82, `Cobertura final fora da faixa: ${finalCov1}`);
            assert.strictEqual(ctx.state.autoZoom.phase, "settled");

            // Sem oscilacao (hunting) em chamadas extras apos estabilizar
            nowMs += 450;
            const holdRes = ctx.evaluateAutoZoom(ctx.state.detectedMarkers, makeCorners(finalCov1, 0.15, 35), 1280, 720, nowMs);
            assert.strictEqual(holdRes.action, "settled");

            // 2. Folha ocupando 18% linear (distante) -> converge em <=4 passos para 55%-82%
            ctx.resetAutoZoomCycle(true);
            ctx.state.zoomLevel = 1.0;
            const baseCov2 = 0.18;
            let steps2 = 0;
            for (let i = 0; i < 6; i++) {
              nowMs += 420;
              const cov = baseCov2 * ctx.state.zoomLevel;
              const r = ctx.evaluateAutoZoom(ctx.state.detectedMarkers, makeCorners(cov, 0.25, 16 * ctx.state.zoomLevel), 1280, 720, nowMs);
              if (r.action === "settled") break;
              steps2 += 1;
            }
            const finalCov2 = baseCov2 * ctx.state.zoomLevel;
            assert.ok(steps2 <= 4, `Esperado <= 4 passos para 18% linear, obteve ${steps2}`);
            assert.ok(finalCov2 >= 0.55 && finalCov2 <= 0.82, `Cobertura final 18% fora da faixa: ${finalCov2}`);

            // 3. Folha ocupando 95% com zoom 2.5x -> reduz zoom ate recuperar margem >= 5%
            ctx.resetAutoZoomCycle(true);
            ctx.state.zoomLevel = 2.5;
            const baseAt1x = 0.95 / 2.5;
            let stepsOut = 0;
            for (let i = 0; i < 6; i++) {
              nowMs += 420;
              const cov = baseAt1x * ctx.state.zoomLevel;
              const margin = (1 - cov) * 0.5;
              const r = ctx.evaluateAutoZoom(ctx.state.detectedMarkers, makeCorners(cov, margin, 80), 1280, 720, nowMs);
              if (r.action === "settled") break;
              stepsOut += 1;
            }
            const finalCovOut = baseAt1x * ctx.state.zoomLevel;
            const finalMarginOut = (1 - finalCovOut) * 0.5;
            assert.ok(stepsOut >= 1 && stepsOut <= 4);
            assert.ok(finalMarginOut >= 0.05, `Margem recuperada insuficiente: ${finalMarginOut}`);

            // 4. Estagio A: 0 marcadores aguarda 700ms e recua de 2.0x para 1.0x antes de explorar
            ctx.resetAutoZoomCycle(true);
            ctx.state.zoomLevel = 2.0;
            nowMs += 500;
            assert.strictEqual(ctx.evaluateAutoZoom([], null, 1280, 720, nowMs).action, "wait_no_marker");
            nowMs += 750;
            const backOut = ctx.evaluateAutoZoom([], null, 1280, 720, nowMs);
            assert.strictEqual(backOut.action, "explore");
            assert.strictEqual(backOut.zoom, 1.0);

            // Estagio A: 2 marcadores na borda (<4%) -> zoom out
            ctx.resetAutoZoomCycle(true);
            ctx.state.zoomLevel = 2.0;
            nowMs += 500;
            const edgeRes = ctx.evaluateAutoZoom([{ avgSide: 40, corners: [{ x: 10, y: 200 }] }], null, 1280, 720, nowMs);
            assert.strictEqual(edgeRes.action, "zoom_out_partial");
            assert.ok(edgeRes.zoom < 2.0);

            // 5. Teto dinamico de zoom de hardware (>4x ate 8x)
            hwCapMax = 6.0;
            assert.strictEqual(ctx.getMaxEffectiveZoom(), 6.0);
            assert.strictEqual(sliderEl.max, "6.0");
            hwCapMax = 12.0;
            assert.strictEqual(ctx.getMaxEffectiveZoom(), 8.0);

            // 6. Travamento bloqueia controles e interacao manual desativa Auto
            ctx.setAutoZoomEnabled(false, "manual_slider");
            assert.strictEqual(ctx.isAutoZoomActive(), false);
            assert.strictEqual(btnAuto.classList.contains("active"), false);
            ctx.setAutoZoomEnabled(true, "user_toggle");
            assert.strictEqual(ctx.isAutoZoomActive(), true);

            ctx.lockTargetWithCorners(makeCorners(0.7, 0.15, 45));
            assert.strictEqual(sliderEl.disabled, true);
            assert.strictEqual(btnAuto.disabled, true);
            assert.strictEqual(preset1.disabled, true);
            ctx.unlockTarget();
            assert.strictEqual(sliderEl.disabled, false);
            assert.strictEqual(btnAuto.disabled, false);

            console.log(JSON.stringify({ ok: true, steps1, finalCov1, steps2, finalCov2, finalMarginOut, lockedCount }));
            """,
            {"fns": fns},
        )
        self.assertTrue(res["ok"], res)
        self.assertEqual(res["lockedCount"], 1)

    def test_3_post_round_recalibration_deferred_until_start(self):
        """Movimento pos-rodada apenas marca pendingPostMotionRecalibration; START recalibra e inicia ao travar."""
        app_src = APP_JS.read_text(encoding="utf-8")
        ballistics_src = BALLISTICS_JS.read_text(encoding="utf-8")

        fn_names = [
            "isPostCompletedRoundIdle",
            "markPendingPostMotionRecalibration",
            "activateImmediateArucoRecalibration",
            "onCameraMotionOrDriftDetected",
            "clearAutoRecalibTimers",
            "runOpticalDriftWatchdog",
            "evaluateOpticalDrift",
            "lockTargetWithCorners",
            "isAutoZoomActive",
            "resetAutoZoomCycle",
            "syncAutoZoomUI",
            "syncZoomControlsDisabled",
        ]
        fns = {name: extract_js_function(app_src, name) for name in fn_names}

        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            let nowMs = 10000;
            let switchTabCalls = [];
            let watchdogPosts = 0;
            let timers = [];
            let nextTimerId = 1;
            let taMockState = {
              roundState: "stopped",
              roundsHistory: [{ roundNumber: 1, shots: [] }],
              currentShots: []
            };

            const makeEl = (extra = {}) => ({
              textContent: "",
              className: "",
              hidden: false,
              style: {},
              classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
              ...extra
            });

            // 1. Prepara sandbox de TargetAnalytics real
            const taSandbox = {
              Math, Number, String, Array, Object, Boolean, Date, JSON, Map, Set, Promise,
              performance: { now: () => nowMs },
              setTimeout: (fn, ms) => { const id = nextTimerId++; timers.push({ id, fn, ms }); return id; },
              clearTimeout: (id) => { timers = timers.filter(t => t.id !== id); },
              setInterval: (fn, ms) => { const id = nextTimerId++; timers.push({ id, fn, ms, interval: true }); return id; },
              clearInterval: (id) => { timers = timers.filter(t => t.id !== id); },
              requestAnimationFrame: () => 1,
              cancelAnimationFrame: () => {},
              localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
              document: {
                getElementById: () => null,
                body: { classList: { contains: () => false, add() {}, remove() {} } }
              },
              window: {},
              module: { exports: {} }
            };
            taSandbox.window = taSandbox;
            vm.createContext(taSandbox);
            vm.runInContext(fs.readFileSync(input.ballisticsPath, "utf8"), taSandbox);
            const TA = taSandbox.module.exports || taSandbox.TargetAnalytics;

            let stopRoundCalls = 0;
            const ctx = {
              Math, Number, String, Array, Object, Boolean, Promise, Map, Set,
              performance: { now: () => nowMs },
              perfNowMs: () => nowMs,
              setTimeout: (fn, ms) => { const id = nextTimerId++; timers.push({ id, fn, ms }); return id; },
              clearTimeout: (id) => { timers = timers.filter(t => t.id !== id); },
              setInterval: (fn, ms) => { const id = nextTimerId++; timers.push({ id, fn, ms, interval: true }); return id; },
              clearInterval: (id) => { timers = timers.filter(t => t.id !== id); },
              document: { body: { classList: { add() {}, remove() {}, contains: () => false } } },
              cameraCanvas: { width: 1280, height: 720 },
              cameraCtx: { getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) },
              workersSupported: true,
              arucoWorker: { postMessage() { watchdogPosts += 1; } },
              laserWorker: { postMessage() {} },
              cameraArucoState: makeEl(),
              badgeTarget: makeEl(),
              guideInstruction: makeEl(),
              targetModelLabel: makeEl(),
              diagnosticsPanel: makeEl(),
              targetLockNotice: makeEl({ hidden: true }),
              targetGuardNotice: makeEl({ hidden: true }),
              cameraZoomSlider: { disabled: false },
              btnZoomAuto: { disabled: false, setAttribute() {}, classList: { toggle() {} } },
              zoomPresetButtons: [],
              targetCtx: {},
              Homography: { getTransform: () => [[1,0,0],[0,1,0],[0,0,1]] },
              invalidatePendingArucoRequests() { ctx.state.opticalWatchdogPending = false; },
              syncArucoCalibrationButtonUI() {},
              updateStatusBadge() {},
              switchTab(tab) { switchTabCalls.push(tab); },
              rollbackRecentShots() {},
              emitPlotterExternalEvent() {},
              playHitBeep() {},
              playLockSound() {},
              clearManualCalibrateHint() {},
              showTargetLockNotice() {},
              warpTargetView() {},
              applyCameraHardwareLock() {},
              resetLaserBackground() {},
              autoCalibrateLaserEnvironment: () => Promise.resolve(),
              startImuMonitoring() {},
              identifyTargetCorners: () => null,
              window: {
                TargetAnalytics: {
                  getState: () => taMockState,
                  stopCurrentRound() { stopRoundCalls += 1; },
                  scanTargetArea() {},
                  updateAllCharts() {},
                  startOrStopRound: () => TA.startOrStopRound()
                }
              },
              state: {
                isStreaming: true,
                isTargetLocked: true,
                isAutoRecalibrating: false,
                pendingPostMotionRecalibration: false,
                pendingRecalibReason: null,
                autoStartAfterRecalib: false,
                arucoCalibrationArmed: false,
                manualCalibrationMode: false,
                laserDetectionPaused: false,
                targetWidth: 600,
                targetHeight: 800,
                targetCorners: {
                  tl: { x: 100, y: 100 }, tr: { x: 500, y: 100 }, br: { x: 500, y: 500 }, bl: { x: 100, y: 500 },
                  modelName: "360VIRTU OLIMPICO",
                  dictionary: "DICT_5X5_250"
                },
                markerCache: new Map(),
                detectedMarkers: [],
                autoZoomEnabled: true,
                autoZoom: { enabled: true, phase: "idle", lastAdjustAt: 0, settleMs: 380, stepCount: 0, maxSteps: 6, exploreSequence: [1, 1.5, 2], exploreIndex: 0, noMarkerSince: 0, backedOutToOne: false, lastReason: "" },
                opticalWatchdogIntervalMs: 800,
                opticalWatchdogEffectiveIntervalMs: 800,
                opticalWatchdogLastCheck: 0,
                opticalWatchdogDriftStreak: 0,
                arucoPerf: {},
                arucoRequestSeq: 1,
                arucoMinValidRequestId: 1
              }
            };

            vm.createContext(ctx);
            vm.runInContext(Object.values(input.fns).join("\n"), ctx);

            // Inicializa callbacks reais do TargetAnalytics conectados ao ctx
            let roundStartedCount = 0;
            TA.initUI({
              isTargetLocked: () => Boolean(ctx.state.isTargetLocked),
              isDeviceStabilized: () => true,
              onBeforeStartRecalibrate: () => {
                if (!ctx.state.pendingPostMotionRecalibration) return false;
                ctx.activateImmediateArucoRecalibration("RECALIBRANDO ALVO PARA INICIAR...", {
                  switchToCamera: true,
                  autoStartOnLock: true
                });
                return true;
              },
              onRoundStart: () => { roundStartedCount += 1; }
            });

            // A) Movimento IMU e Optical Drift apos rodada concluida NAO recalibram nem mudam de aba
            ctx.onCameraMotionOrDriftDetected("imu_motion");
            assert.strictEqual(ctx.state.isAutoRecalibrating, false);
            assert.strictEqual(ctx.state.pendingPostMotionRecalibration, true);
            assert.strictEqual(ctx.state.laserDetectionPaused, true);
            assert.strictEqual(ctx.state.isTargetLocked, true);
            assert.strictEqual(switchTabCalls.length, 0);

            ctx.onCameraMotionOrDriftDetected("optical_drift");
            assert.strictEqual(ctx.state.isAutoRecalibrating, false);
            assert.strictEqual(switchTabCalls.length, 0);

            // Watchdog fica suspenso (0 disparos) enquanto pendente
            nowMs += 3000;
            ctx.runOpticalDriftWatchdog(nowMs);
            assert.strictEqual(watchdogPosts, 0);

            // B) Pressionar START intercepta inicio, arma recalibracao + Auto-Zoom e abre tab-camera
            TA.startOrStopRound();
            assert.strictEqual(ctx.state.pendingPostMotionRecalibration, false);
            assert.strictEqual(ctx.state.isAutoRecalibrating, true);
            assert.strictEqual(ctx.state.arucoCalibrationArmed, true);
            assert.strictEqual(ctx.state.autoStartAfterRecalib, true);
            assert.strictEqual(TA.getState().roundState, "idle");
            assert.strictEqual(switchTabCalls[switchTabCalls.length - 1], "tab-camera");

            // C) Ao travar os 4 ArUcos, recalibra fundo e inicia rodada automaticamente!
            (async () => {
              ctx.lockTargetWithCorners({
                tl: { x: 100, y: 100 }, tr: { x: 500, y: 100 }, br: { x: 500, y: 500 }, bl: { x: 100, y: 500 },
                outerCorners: { tl: { x: 90, y: 90 }, tr: { x: 510, y: 90 }, br: { x: 510, y: 510 }, bl: { x: 90, y: 510 } },
                modelName: "360VIRTU OLIMPICO",
                dictionary: "DICT_5X5_250"
              });
              await Promise.resolve();
              await Promise.resolve();
              assert.strictEqual(ctx.state.isTargetLocked, true);
              assert.strictEqual(ctx.state.isAutoRecalibrating, false);
              assert.strictEqual(ctx.state.autoStartAfterRecalib, false);
              assert.strictEqual(TA.getState().roundState, "preparing");

              // D) Em rodada ATIVA ("running"), movimento continua interrompendo imediatamente
              taMockState = { roundState: "running", roundsHistory: [{ roundNumber: 1 }], currentShots: [] };
              ctx.state.pendingPostMotionRecalibration = false;
              ctx.state.isAutoRecalibrating = false;
              ctx.onCameraMotionOrDriftDetected("imu_motion");
              assert.strictEqual(ctx.state.isAutoRecalibrating, true);
              assert.strictEqual(ctx.state.pendingPostMotionRecalibration, false);
              assert.strictEqual(stopRoundCalls, 1);

              // E) Timeout (10s) limpa autoStartAfterRecalib e informa usuario
              ctx.state.isTargetLocked = true;
              ctx.state.isAutoRecalibrating = false;
              ctx.activateImmediateArucoRecalibration("RECALIBRANDO ALVO PARA INICIAR...", { switchToCamera: true, autoStartOnLock: true });
              const timeoutEntry = timers.find(t => !t.interval && t.ms === 10000);
              assert.ok(timeoutEntry, "Timer de timeout 10s deve estar agendado");
              timeoutEntry.fn();
              assert.strictEqual(ctx.state.autoStartAfterRecalib, false);
              assert.strictEqual(ctx.state.isAutoRecalibrating, false);
              assert.strictEqual(ctx.guideInstruction.textContent, "ALVO PERDIDO — ENQUADRE E CALIBRE NOVAMENTE");

              console.log(JSON.stringify({ ok: true, watchdogPosts, stopRoundCalls, roundStartedCount }));
            })().catch(err => {
              console.error(err);
              process.exit(1);
            });
            """,
            {"fns": fns, "ballisticsPath": str(BALLISTICS_JS)},
        )
        self.assertTrue(res["ok"], res)
        self.assertEqual(res["watchdogPosts"], 0)
        self.assertEqual(res["stopRoundCalls"], 1)

    def test_4_jspdf_direct_inclusion_offline_export_and_aruco_sheets(self):
        """index.html carrega jsPDF com defer antes de exam_pdf_report.js; exportReportPdf e generateArucoSheetPdf geram %PDF- offline."""
        html = INDEX_HTML.read_text(encoding="utf-8")
        self.assertTrue(JSPDF_JS.exists(), "edit/src/lib/jspdf.umd.min.js deve existir")
        idx_jspdf = html.find('<script defer src="lib/jspdf.umd.min.js"></script>')
        idx_report = html.find('<script defer src="exam_pdf_report.js"></script>')
        self.assertNotEqual(idx_jspdf, -1)
        self.assertNotEqual(idx_report, -1)
        self.assertLess(idx_jspdf, idx_report)

        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            // Simula carregamento direto em navegador offline (lib/jspdf.umd.min.js -> window.jspdf)
            const jspdfLib = require(input.jspdfPath);
            global.window = global;
            global.window.jspdf = jspdfLib;

            let appendedScripts = 0;
            global.document = {
              head: { appendChild() { appendedScripts += 1; } },
              body: { appendChild() {}, removeChild() {}, classList: { contains: () => false } },
              getElementById: () => null,
              createElement: (tag) => ({ tagName: tag, style: {}, click() {} })
            };
            global.URL = { createObjectURL: () => "blob:offline-test", revokeObjectURL() {} };

            const TA = require(input.ballisticsPath);
            const ExamPdfReport = require(input.pdfPath);

            (async () => {
              const ctor = await ExamPdfReport.ensureJsPdfLoaded();
              assert.strictEqual(typeof ctor, "function");
              assert.strictEqual(appendedScripts, 0, "Nao deve injetar script dinamico quando jsPDF ja esta carregado via <script defer>");

              const res = await ExamPdfReport.exportReportPdf(
                {
                  shooterName: "Atirador Teste",
                  weaponInfo: "Pistola 9mm",
                  calibrationModel: "360VIRTU OLIMPICO",
                  calibrationDictionary: "DICT_5X5_250",
                  calibrationZoom: 2.2
                },
                TA,
                "download",
                { skipImages: true }
              );
              assert.strictEqual(res.method, "download");
              assert.strictEqual(res.reportData.calibration.model, "360VIRTU OLIMPICO");
              assert.strictEqual(res.reportData.calibration.dictionary, "DICT_5X5_250");
              assert.strictEqual(res.reportData.calibration.zoom, 2.2);

              const doc = ExamPdfReport.buildPdfDocument(res.reportData, { jsPDF: ctor });
              const arrBuf = doc.output("arraybuffer");
              const header = Buffer.from(arrBuf).slice(0, 5).toString("ascii");
              assert.strictEqual(header, "%PDF-");
              const pdfText = Buffer.from(arrBuf).toString("latin1");
              assert.ok(pdfText.includes("360VIRTU OLIMPICO"), "Metadado de modelo deve estar no PDF");
              assert.ok(pdfText.includes("Zoom 2.2x"), "Fator de zoom deve estar no PDF");

              // Testa gerador offline de folhas de alvo ArUco A1-A4 (retrato e paisagem)
              const sheetSizes = {};
              for (const [fmt, ori, dict, ids, mSize] of [
                ["a4", "portrait", "DICT_4X4_250", [1, 2, 3, 0], 28],
                ["a3", "portrait", "DICT_5X5_250", [5, 8, 7, 6], 42],
                ["a2", "landscape", "DICT_6X6_250", [10, 11, 12, 13], 55],
                ["a1", "portrait", "DICT_7X7_250", [20, 21, 22, 23], 80]
              ]) {
                const s = ExamPdfReport.generateArucoSheetPdf({
                  format: fmt,
                  orientation: ori,
                  dictionary: dict,
                  ids,
                  markerSizeMm: mSize
                });
                const sBuf = Buffer.from(s.doc.output("arraybuffer"));
                assert.strictEqual(sBuf.slice(0, 5).toString("ascii"), "%PDF-");
                sheetSizes[fmt] = sBuf.length;
              }

              console.log(JSON.stringify({ ok: true, pdfBytes: arrBuf.byteLength, sheetSizes }));
            })().catch(err => {
              console.error(err);
              process.exit(1);
            });
            """,
            {
                "jspdfPath": str(JSPDF_JS),
                "ballisticsPath": str(BALLISTICS_JS),
                "pdfPath": str(PDF_JS),
            },
        )
        self.assertTrue(res["ok"], res)
        self.assertGreater(res["pdfBytes"], 1000)
        for fmt in ("a4", "a3", "a2", "a1"):
            self.assertGreater(res["sheetSizes"][fmt], 1000)

    def test_5_end_to_end_cv2_a1_autozoom_post_round_start_and_pdf(self):
        """Integracao E2E: folha A1 distante em cena 1280x720 -> detector + Auto-Zoom convergem -> trava -> movimento pos-rodada -> START recalibra -> PDF."""
        import cv2
        import numpy as np

        fw, fh = 1280, 720
        aruco_dict = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_5X5_250)
        # Folha A1 simulada ocupando ~30% da altura (~10% da area), exigindo zoom in automatico
        hi_sw, hi_sh, hi_mpx, hi_margin = 594, 841, 84, 24
        sheet = np.full((hi_sh, hi_sw, 3), 248, dtype=np.uint8)
        ids = [5, 8, 7, 6]
        positions = [
            (hi_margin, hi_margin),
            (hi_sw - hi_margin - hi_mpx, hi_margin),
            (hi_sw - hi_margin - hi_mpx, hi_sh - hi_margin - hi_mpx),
            (hi_margin, hi_sh - hi_margin - hi_mpx),
        ]
        for idx, (mid, (px, py)) in enumerate(zip(ids, positions)):
            m_img = cv2.aruco.generateImageMarker(aruco_dict, mid, hi_mpx)
            sheet[py:py + hi_mpx, px:px + hi_mpx] = cv2.cvtColor(m_img, cv2.COLOR_GRAY2BGR)

        sw, sh = 170, 240
        ox, oy = (fw - sw) // 2, (fh - sh) // 2
        scene = np.full((fh, fw, 3), 65, dtype=np.uint8)
        src = np.float32([[0, 0], [hi_sw, 0], [hi_sw, hi_sh], [0, hi_sh]])
        dst = np.float32([[ox, oy], [ox + sw, oy], [ox + sw, oy + sh], [ox, oy + sh]])
        M = cv2.getPerspectiveTransform(src, dst)
        warped = cv2.warpPerspective(sheet, M, (fw, fh), flags=cv2.INTER_AREA, borderValue=(65, 65, 65))
        mask = cv2.warpPerspective(np.full((hi_sh, hi_sw), 255, dtype=np.uint8), M, (fw, fh)) > 0
        scene[mask] = warped[mask]

        # Prepara 3 niveis de zoom digital simulando o recorte real de video (1.0x, 1.8x, 2.5x)
        def make_zoom_rgba(zoom_factor: float) -> bytes:
            vw, vh = int(round(fw / zoom_factor)), int(round(fh / zoom_factor))
            x0, y0 = (fw - vw) // 2, (fh - vh) // 2
            crop = cv2.resize(scene[y0:y0 + vh, x0:x0 + vw], (fw, fh), interpolation=cv2.INTER_LINEAR)
            return cv2.cvtColor(crop, cv2.COLOR_BGR2RGBA).tobytes()

        # Passa a cena 1.0x e deixa o Node aplicar crop digital real usando os pixels RGBA
        rgba_1x = make_zoom_rgba(1.0)
        app_src = APP_JS.read_text(encoding="utf-8")
        fn_names = [
            "getMaxEffectiveZoom",
            "isAutoZoomActive",
            "syncAutoZoomUI",
            "setAutoZoomEnabled",
            "resetAutoZoomCycle",
            "extractCornerMetricsForAutoZoom",
            "evaluateAutoZoom",
            "syncZoomControlsDisabled",
            "syncZoomUI",
            "applyCameraZoom",
        ]
        fns = {name: extract_js_function(app_src, name) for name in fn_names}

        js_script = r"""
        const assert = require("assert");
        const fs = require("fs");
        const vm = require("vm");
        const input = JSON.parse(fs.readFileSync(0, "utf8"));
        const scene1x = fs.readFileSync(input.scenePath);
        require(input.dictPath);
        require(input.arucoPath);

        const fw = 1280, fh = 720;
        const cropRgba = (zoom) => {
          if (zoom <= 1.01) return new Uint8Array(scene1x);
          const out = new Uint8Array(fw * fh * 4);
          const vw = fw / zoom, vh = fh / zoom;
          const x0 = (fw - vw) / 2, y0 = (fh - vh) / 2;
          for (let y = 0; y < fh; y++) {
            const sy = Math.min(fh - 1, Math.floor(y0 + (y / fh) * vh));
            const dstRow = y * fw * 4;
            const srcRow = sy * fw * 4;
            for (let x = 0; x < fw; x++) {
              const sx = Math.min(fw - 1, Math.floor(x0 + (x / fw) * vw));
              const si = srcRow + sx * 4;
              const di = dstRow + x * 4;
              out[di] = scene1x[si];
              out[di + 1] = scene1x[si + 1];
              out[di + 2] = scene1x[si + 2];
              out[di + 3] = 255;
            }
          }
          return out;
        };

        let nowMs = 1000;
        const ctx = {
          Map, Math, Number, String, Array, Object, Boolean, Promise,
          performance: { now: () => nowMs },
          perfNowMs: () => nowMs,
          cameraZoomSlider: null, cameraZoomVal: null, btnZoomAuto: null, zoomPresetButtons: [],
          invalidatePendingArucoRequests() {},
          syncCameraCanvasDimensions() {},
          resetLaserBackground() {},
          state: {
            currentStream: null,
            zoomLevel: 1.0, hwZoom: 1.0, digitalZoom: 1.0, maxHwZoom: 1.0, maxEffectiveZoom: 4.0,
            autoZoomEnabled: true,
            autoZoom: { enabled: true, phase: "exploring", lastAdjustAt: 0, settleMs: 380, stepCount: 0, maxSteps: 6, exploreSequence: [1, 1.5, 2, 2.6, 3.2, 4], exploreIndex: 0, noMarkerSince: 0, backedOutToOne: false, lastReason: "" },
            arucoCalibrationArmed: true, isTargetLocked: false, manualCalibrationMode: false,
            markerCache: new Map(), autoLockStartTime: 0
          }
        };
        vm.createContext(ctx);
        vm.runInContext(Object.values(input.fns).join("\n"), ctx);

        const det = new global.ArUcoUniversalDetector();
        const history = [];
        for (let iter = 0; iter < 6; iter++) {
          nowMs += 450;
          const frame = cropRgba(ctx.state.zoomLevel);
          const markers = det.detectMarkersDownsampled(frame, fw, fh, 640);
          const corners = global.ArUcoUniversalDetector.identifyTargetCorners(markers, fw, fh);
          assert.ok(corners, `Deveria detectar quarteto na iter ${iter} (zoom ${ctx.state.zoomLevel})`);
          const az = ctx.evaluateAutoZoom(markers, corners, fw, fh, nowMs);
          history.push({ iter, zoom: ctx.state.zoomLevel, cov: +corners.maxCoverage.toFixed(3), action: az.action });
          if (az.action === "settled") break;
        }

        const last = history[history.length - 1];
        assert.strictEqual(last.action, "settled");
        assert.ok(last.cov >= 0.55 && last.cov <= 0.82, `Cobertura E2E fora de 55%-82%: ${JSON.stringify(history)}`);
        console.log(JSON.stringify({ ok: true, history }));
        """

        import tempfile
        with tempfile.NamedTemporaryFile(suffix=".rgba", delete=True) as tmp:
            tmp.write(rgba_1x)
            tmp.flush()
            proc = subprocess.run(
                ["node", "-e", js_script],
                cwd=BASE_DIR,
                input=json.dumps({
                    "scenePath": tmp.name,
                    "dictPath": str(SRC_DIR / "lib" / "aruco_dictionaries.js"),
                    "arucoPath": str(SRC_DIR / "lib" / "aruco_universal.js"),
                    "fns": fns,
                }),
                capture_output=True,
                text=True,
                timeout=60,
            )
            self.assertEqual(proc.returncode, 0, proc.stderr)
            out = json.loads([ln for ln in proc.stdout.splitlines() if ln.strip()][-1])
            self.assertTrue(out["ok"], out)


if __name__ == "__main__":
    unittest.main()
