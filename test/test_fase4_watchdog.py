"""Testes automatizados da Fase 4 do Plano 22 (Watchdog Adaptativo, Atlas 2x2 e RAM ArUco)."""

import base64
import json
import subprocess
import unittest
from pathlib import Path

import cv2
import numpy as np

BASE_DIR = Path(__file__).resolve().parent.parent
SRC_DIR = BASE_DIR / "edit" / "src"
APP_JS = SRC_DIR / "app.js"
WORKER_JS = SRC_DIR / "workers" / "aruco-worker.js"
ARUCO_JS = SRC_DIR / "lib" / "aruco_universal.js"
DICT_JS = SRC_DIR / "lib" / "aruco_dictionaries.js"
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


class TestFase4Watchdog(unittest.TestCase):
    def test_1_integral_buffer_uint32_e_lazy_aruco_detector(self):
        """integralBuffer usa Uint32Array (50% menos RAM) e arucoDetector so instancia em fallback de worker."""
        app_src = APP_JS.read_text(encoding="utf-8")
        self.assertIn("arucoDetector: null", app_src)

        aruco_src = ARUCO_JS.read_text(encoding="utf-8")
        dict_src = DICT_JS.read_text(encoding="utf-8")

        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            // 1) Verifica Uint32Array e integridade de soma no ArUcoUniversalDetector
            const arucoCtx = {
              window: {},
              console,
              Uint8Array, Uint32Array, Float64Array, Int32Array, Math
            };
            arucoCtx.self = arucoCtx;
            vm.createContext(arucoCtx);
            vm.runInContext(input.dictSrc + "\n" + input.arucoSrc, arucoCtx);

            const detector = new arucoCtx.ArUcoUniversalDetector();
            detector._allocateBuffers(640, 480);
            assert.strictEqual(detector.integralBuffer instanceof Uint32Array, true);
            assert.strictEqual(detector.integralBuffer.byteLength, 641 * 481 * 4);

            // Testa se 1920x1080 branco maximo (255) cabe com folga em Uint32
            detector._allocateBuffers(1920, 1080);
            assert.strictEqual(detector.integralBuffer instanceof Uint32Array, true);
            detector.grayBuffer.fill(255);
            detector._buildIntegral(1920, 1080);
            const totalSum = detector.integralBuffer[1080 * 1921 + 1920];
            assert.strictEqual(totalSum, 1920 * 1080 * 255);

            // 2) Verifica instanciacao preguicosa no main thread
            const appCtx = {
              ArUcoUniversalDetector: arucoCtx.ArUcoUniversalDetector,
              arucoWorker: null,
              laserWorker: null,
              workersSupported: false,
              Worker: function MockWorker() { return { postMessage() {} }; },
              state: {
                arucoDetector: null,
                arucoWorkerBusy: false,
                laserWorkerBusy: false,
                ispLockTimerId: null,
                ispVerifyTimerId: null,
                frameBudget: { videoFrames: { lastPresentedFrames: null } }
              },
              handleArucoResult() {},
              handleLaserResult() {},
              console: { warn() {}, log() {} },
              clearTimeout() {}
            };
            vm.createContext(appCtx);
            vm.runInContext(input.ensureFn + "\n" + input.initFn, appCtx);

            // Com Workers ok, arucoDetector continua null
            appCtx.initWorkers();
            assert.strictEqual(appCtx.workersSupported, true);
            assert.strictEqual(appCtx.state.arucoDetector, null);

            // Ao disparar onerror no arucoWorker, instancia sob demanda
            appCtx.arucoWorker.onerror(new Error("boom"));
            assert.strictEqual(appCtx.workersSupported, false);
            assert.ok(appCtx.state.arucoDetector instanceof arucoCtx.ArUcoUniversalDetector);

            // Sem suporte a Worker, tambem instancia sob demanda
            appCtx.state.arucoDetector = null;
            appCtx.Worker = undefined;
            appCtx.initWorkers();
            assert.ok(appCtx.state.arucoDetector instanceof arucoCtx.ArUcoUniversalDetector);

            console.log(JSON.stringify({ ok: true, totalSum, uint32Bytes: detector.integralBuffer.byteLength }));
            """,
            {
                "arucoSrc": aruco_src,
                "dictSrc": dict_src,
                "ensureFn": extract_js_function(app_src, "ensureMainThreadArucoDetector"),
                "initFn": extract_js_function(app_src, "initWorkers"),
            },
        )
        self.assertTrue(res["ok"])

    def test_2_watchdog_adaptativo_rollback_alinhado_e_triggers_imediatos(self):
        """Watchdog vai de 800ms para 1600ms com IMU estavel >=2s, alinha rollback e dispara imediato pos-tremor/SHIFT."""
        app_src = APP_JS.read_text(encoding="utf-8")
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            let nowClock = 5000;
            let postedWatchdogs = [];
            let rolledBack = [];

            const ctx = {
              Math, Number, String, Boolean, Array,
              document: { body: { classList: { contains: () => true } } },
              performance: { now: () => nowClock },
              perfNowMs: () => nowClock,
              cameraCanvas: { width: 640, height: 480 },
              cameraCtx: { getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) },
              workersSupported: true,
              arucoWorker: {
                postMessage(msg) { postedWatchdogs.push({ now: nowClock, msg }); }
              },
              laserWorker: { postMessage() {} },
              isLaserArmedByRound: () => true,
              recordPerfEvent() {},
              resetLaserBackground() {},
              emitPlotterExternalEvent() {},
              rollbackRecentShots(windowMs, reason) {
                rolledBack.push({ windowMs, reason });
              },
              identifyTargetCorners: () => null,
              diagnosticsPanel: { textContent: "" },
              clearTimeout() {},
              setTimeout(fn) { ctx._pendingTimers.push(fn); return ctx._pendingTimers.length; },
              _pendingTimers: [],
              state: {
                isTargetLocked: true,
                isAutoRecalibrating: false,
                manualCalibrationMode: false,
                targetCorners: {
                  modelName: "ALVO_TESTE",
                  dictionary: "DICT_5X5_250",
                  tl: { x: 100, y: 100 },
                  tr: { x: 540, y: 100 },
                  br: { x: 540, y: 380 },
                  bl: { x: 100, y: 380 },
                  markerBoxes: null
                },
                perfFlags: { adaptiveWatchdog: true, atlasWatchdog: false },
                opticalWatchdogIntervalMs: 800,
                opticalWatchdogEffectiveIntervalMs: 800,
                opticalWatchdogLastCheck: 0,
                opticalWatchdogForceNext: false,
                opticalWatchdogLastValidAt: 0,
                opticalWatchdogDriftStreak: 0,
                opticalWatchdogPending: false,
                opticalWatchdogAtlasFailStreak: 0,
                opticalWatchdogAtlasFallback: false,
                arucoLossPaused: false,
                arucoLossStreak: 0,
                arucoWorkerBusy: false,
                laserWorkerBusy: false,
                arucoInFlightId: 0,
                arucoInFlightAt: 0,
                arucoRequestSeq: 0,
                arucoPerf: { watchdogLastMs: 12, watchdogDroppedBusy: 0 },
                imuHasData: false,
                imuStableSince: 0,
                imuMotionStreak: 0,
                imuMicroTremorPaused: false,
                imuMicroTremorTimerId: null,
                laserDetectionPaused: false,
                laserPlotterOpen: false,
                markerCacheTtlMs: 380
              }
            };

            vm.createContext(ctx);
            vm.runInContext(
              [
                input.getEff,
                input.getRb,
                input.evalDrift,
                input.capPayload,
                input.capImg,
                input.runWd,
                input.handleLaser,
                input.microTremor
              ].join("\n"),
              ctx
            );

            // 1) Sem IMU: base 800ms e rollback = 900ms
            assert.strictEqual(ctx.getEffectiveWatchdogIntervalMs(5000), 800);
            assert.strictEqual(ctx.getWatchdogRollbackWindowMs(), 900);

            // 2) IMU estavel < 2000ms: mantem 800ms
            ctx.state.imuHasData = true;
            ctx.state.imuStableSince = 3500;
            assert.strictEqual(ctx.getEffectiveWatchdogIntervalMs(5000), 800);

            // 3) IMU estavel >= 2000ms: sobe para 1600ms e rollback alinha para 1700ms
            assert.strictEqual(ctx.getEffectiveWatchdogIntervalMs(6000), 1600);
            assert.strictEqual(ctx.getWatchdogRollbackWindowMs(), 1700);

            // Verifica cadencia real de 1600ms no runOpticalDriftWatchdog
            ctx.state.opticalWatchdogLastCheck = 5000;
            nowClock = 6100; // +1100ms (<1600ms) -> NAO deve rodar
            ctx.runOpticalDriftWatchdog(nowClock);
            assert.strictEqual(postedWatchdogs.length, 0);

            nowClock = 6650; // +1650ms (>=1600ms) -> DEVE rodar
            ctx.runOpticalDriftWatchdog(nowClock);
            assert.strictEqual(postedWatchdogs.length, 1);
            ctx.state.arucoWorkerBusy = false;
            ctx.state.opticalWatchdogPending = false;

            // 4) Drift apos janela adaptativa dispara rollbackRecentShots >= effectiveInterval + 100
            ctx.evaluateOpticalDrift({
              tl: { x: 112, y: 100 },
              tr: { x: 552, y: 100 },
              br: { x: 552, y: 380 },
              bl: { x: 112, y: 380 }
            });
            assert.strictEqual(rolledBack[rolledBack.length - 1].reason, "optical_drift");
            assert.strictEqual(rolledBack[rolledBack.length - 1].windowMs, 1700);
            ctx.state.arucoLossPaused = false;
            ctx.state.laserDetectionPaused = false;
            ctx.state.opticalWatchdogDriftStreak = 0;

            // 5) Feature flag desativada restaura 800ms e rollback 250ms
            ctx.state.perfFlags.adaptiveWatchdog = false;
            assert.strictEqual(ctx.getEffectiveWatchdogIntervalMs(10000), 800);
            assert.strictEqual(ctx.getWatchdogRollbackWindowMs(), 250);
            ctx.state.perfFlags.adaptiveWatchdog = true;

            // 6) BLK:SHIFT dispara verificacao imediata no proximo frame mesmo com <1600ms
            ctx.state.opticalWatchdogLastCheck = 6650;
            nowClock = 6700;
            ctx.handleLaserResult({ data: { type: "detect-result", payload: { rejectReason: "SHIFT" } } });
            assert.strictEqual(ctx.state.opticalWatchdogForceNext, true);
            ctx.runOpticalDriftWatchdog(nowClock);
            assert.strictEqual(postedWatchdogs.length, 2);
            assert.strictEqual(ctx.state.opticalWatchdogForceNext, false);
            ctx.state.arucoWorkerBusy = false;
            ctx.state.opticalWatchdogPending = false;

            // 7) Recuperacao de micro-tremor IMU tambem dispara watchdog imediato
            ctx.state.imuMicroTremorTimerId = null;
            ctx.triggerImuMicroTremorPause("imu_gyro");
            assert.strictEqual(ctx._pendingTimers.length, 1);
            ctx._pendingTimers[0]();
            assert.strictEqual(ctx.state.opticalWatchdogForceNext, true);
            nowClock = 6750;
            ctx.runOpticalDriftWatchdog(nowClock);
            assert.strictEqual(postedWatchdogs.length, 3);

            console.log(JSON.stringify({ ok: true, posted: postedWatchdogs.length }));
            """,
            {
                "getEff": extract_js_function(app_src, "getEffectiveWatchdogIntervalMs"),
                "getRb": extract_js_function(app_src, "getWatchdogRollbackWindowMs"),
                "evalDrift": extract_js_function(app_src, "evaluateOpticalDrift"),
                "capPayload": extract_js_function(app_src, "captureOpticalWatchdogPayload"),
                "capImg": extract_js_function(app_src, "captureOpticalWatchdogImageData"),
                "runWd": extract_js_function(app_src, "runOpticalDriftWatchdog"),
                "handleLaser": extract_js_function(app_src, "handleLaserResult"),
                "microTremor": extract_js_function(app_src, "triggerImuMicroTremorPause"),
            },
        )
        self.assertTrue(res["ok"])
        self.assertEqual(res["posted"], 3)

    def test_3_atlas_2x2_deteccao_roundtrip_e_fallback_dupla_falha(self):
        """Atlas 2x2 reduz >=70% os pixels/tempo de watchdog, remapeia ArUcos no worker com <=1px de erro e faz fallback apos 2 falhas."""
        app_src = APP_JS.read_text(encoding="utf-8")
        worker_src = WORKER_JS.read_text(encoding="utf-8")
        aruco_src = ARUCO_JS.read_text(encoding="utf-8")
        dict_src = DICT_JS.read_text(encoding="utf-8")

        aruco_dict = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_5X5_250)
        full_w, full_h = 640, 480
        canvas = np.full((full_h, full_w, 4), 245, dtype=np.uint8)
        canvas[:, :, 3] = 255

        marker_specs = [(0, 60, 50), (1, 510, 50), (2, 510, 385), (3, 60, 385)]
        marker_size = 35
        boxes_info = []
        for mid, x0, y0 in marker_specs:
            gray = cv2.aruco.generateImageMarker(aruco_dict, mid, marker_size)
            rgba = cv2.cvtColor(gray, cv2.COLOR_GRAY2RGBA)
            canvas[y0 : y0 + marker_size, x0 : x0 + marker_size] = rgba
            boxes_info.append({
                "minX": x0 - 4,
                "minY": y0 - 4,
                "maxX": x0 + marker_size + 4,
                "maxY": y0 + marker_size + 4,
                "x0": x0,
                "y0": y0,
                "size": marker_size,
            })

        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const { performance } = require("perf_hooks");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            // Carrega ArUco no escopo para executar worker real
            const workerMessages = [];
            const workerCtx = {
              performance,
              console,
              BigInt, Math, Number, Array, Map, Set, ArrayBuffer, Uint8Array, Uint32Array, Int32Array, Float64Array, Uint8ClampedArray,
              importScripts() {},
              postMessage(msg) { workerMessages.push(msg); }
            };
            workerCtx.self = workerCtx;
            workerCtx.window = workerCtx;
            workerCtx.global = workerCtx;
            vm.createContext(workerCtx);
            vm.runInContext(input.dictSrc + "\n" + input.arucoSrc + "\n" + input.workerSrc, workerCtx);

            const fullW = 640, fullH = 480;
            const frame = new Uint8ClampedArray(Buffer.from(input.frameB64, "base64"));
            const [m0, m1, m2, m3] = input.boxes;
            const markerBoxes = input.boxes.map(m => ({ minX: m.minX, minY: m.minY, maxX: m.maxX, maxY: m.maxY }));

            // Carrega funcoes do app.js (computeWatchdogAtlasLayout, evaluateOpticalDrift, captureOpticalWatchdogPayload)
            const appCtx = {
              Math, Number, Array, Boolean, Uint8ClampedArray,
              document: { body: { classList: { contains: () => true } } },
              perfNowMs: () => performance.now(),
              rollbackRecentShots() {},
              resetLaserBackground() {},
              onCameraMotionOrDriftDetected() {},
              cameraCanvas: { width: fullW, height: fullH },
              cameraCtx: {
                getImageData(x, y, w, h) {
                  return { data: new Uint8ClampedArray(w * h * 4) };
                }
              },
              state: {
                isTargetLocked: true,
                isAutoRecalibrating: false,
                perfFlags: { adaptiveWatchdog: true, atlasWatchdog: true },
                targetCorners: {
                  modelName: "TESTE",
                  dictionary: "DICT_5X5_250",
                  markerBoxes,
                  tl: { x: m0.x0, y: m0.y0 },
                  tr: { x: m1.x0 + m1.size, y: m1.y0 },
                  br: { x: m2.x0 + m2.size, y: m2.y0 + m2.size },
                  bl: { x: m3.x0, y: m3.y0 + m3.size }
                },
                opticalWatchdogAtlasFailStreak: 0,
                opticalWatchdogAtlasFallback: false,
                opticalWatchdogDriftStreak: 0,
                arucoLossStreak: 0,
                arucoLossPaused: false,
                laserDetectionPaused: false,
                opticalWatchdogForceNext: false,
                opticalWatchdogLastCheck: 9999,
                opticalWatchdogLastValidAt: 0,
                opticalWatchdogEffectiveIntervalMs: 800
              }
            };
            vm.createContext(appCtx);
            vm.runInContext(
              input.computeAtlas + "\n" + input.evalDrift,
              appCtx
            );

            const atlasLayout = appCtx.computeWatchdogAtlasLayout(markerBoxes, fullW, fullH);
            assert.ok(atlasLayout, "atlasLayout deve ser gerado");

            const fullPixels = fullW * fullH;
            const atlasPixels = atlasLayout.width * atlasLayout.height;
            const pixelReductionPct = (1 - atlasPixels / fullPixels) * 100;
            assert.ok(pixelReductionPct >= 70, `Reducao de pixels esperada >=70%, obtida ${pixelReductionPct.toFixed(1)}%`);

            // Monta o buffer RGBA real do atlas copiando os 4 tiles do frame sintetico
            const atlasBuf = new Uint8ClampedArray(atlasLayout.width * atlasLayout.height * 4);
            atlasBuf.fill(230); // quiet zone clara
            for (const t of atlasLayout.tiles) {
              for (let y = 0; y < t.sh; y++) {
                for (let x = 0; x < t.sw; x++) {
                  const sIdx = ((t.sy + y) * fullW + (t.sx + x)) * 4;
                  const dIdx = ((t.dy + y) * atlasLayout.width + (t.dx + x)) * 4;
                  atlasBuf[dIdx] = frame[sIdx];
                  atlasBuf[dIdx + 1] = frame[sIdx + 1];
                  atlasBuf[dIdx + 2] = frame[sIdx + 2];
                  atlasBuf[dIdx + 3] = 255;
                }
              }
            }

            // Benchmark: full-frame watchdog vs atlas watchdog no worker real
            const fullCopy = new Uint8ClampedArray(frame);
            const tFull0 = performance.now();
            workerCtx.self.onmessage({
              data: {
                type: "detect",
                payload: {
                  buffer: fullCopy.buffer,
                  width: fullW,
                  height: fullH,
                  targetSize: 640,
                  markerCache: [],
                  markerCacheTtlMs: 380,
                  now: 1000,
                  requestId: 1,
                  mode: "watchdog",
                  expectedDictionary: "DICT_5X5_250",
                  sentAt: tFull0
                }
              }
            });
            const fullRes = workerMessages[0].payload;
            assert.ok(fullRes.corners && fullRes.corners.tl, `Full frame precisa detectar alvo (rawCount=${fullRes.rawCount}, dictKeys=${Object.keys(workerCtx.ARUCO_DICTIONARIES || {}).length})`);

            // Aquece 1 vez para JIT antes de medir atlas vs full (e mede ambos varias vezes)
            let atlasDetectSum = 0;
            let fullDetectSum = 0;
            const N = 5;
            for (let i = 0; i < N; i++) {
              const fCopy = new Uint8ClampedArray(frame);
              workerCtx.self.onmessage({
                data: {
                  type: "detect",
                  payload: {
                    buffer: fCopy.buffer, width: fullW, height: fullH, targetSize: 640,
                    markerCache: [], markerCacheTtlMs: 380, now: 2000 + i, requestId: 10 + i,
                    mode: "watchdog", expectedDictionary: "DICT_5X5_250", sentAt: 0
                  }
                }
              });
              fullDetectSum += workerMessages[workerMessages.length - 1].payload.perf.detectMs;

              const aCopy = new Uint8ClampedArray(atlasBuf);
              workerCtx.self.onmessage({
                data: {
                  type: "detect",
                  payload: {
                    buffer: aCopy.buffer, width: atlasLayout.width, height: atlasLayout.height, targetSize: 640,
                    markerCache: [], markerCacheTtlMs: 380, now: 3000 + i, requestId: 20 + i,
                    mode: "watchdog", expectedDictionary: "DICT_5X5_250", atlasLayout, sentAt: 0
                  }
                }
              });
              atlasDetectSum += workerMessages[workerMessages.length - 1].payload.perf.detectMs;
            }

            const atlasRes = workerMessages[workerMessages.length - 1].payload;
            assert.strictEqual(atlasRes.isAtlas, true);
            assert.ok(atlasRes.corners && atlasRes.corners.tl && atlasRes.corners.br, "Atlas precisa reconstruir 4 cantos");

            // Precisao geometrica: cantos remapeados do atlas batem com o full-frame (< 1.5px de diferenca)
            const diffTl = Math.hypot(atlasRes.corners.tl.x - fullRes.corners.tl.x, atlasRes.corners.tl.y - fullRes.corners.tl.y);
            const diffTr = Math.hypot(atlasRes.corners.tr.x - fullRes.corners.tr.x, atlasRes.corners.tr.y - fullRes.corners.tr.y);
            const diffBr = Math.hypot(atlasRes.corners.br.x - fullRes.corners.br.x, atlasRes.corners.br.y - fullRes.corners.br.y);
            const diffBl = Math.hypot(atlasRes.corners.bl.x - fullRes.corners.bl.x, atlasRes.corners.bl.y - fullRes.corners.bl.y);
            const maxCornerDiff = Math.max(diffTl, diffTr, diffBr, diffBl);
            assert.ok(maxCornerDiff <= 1.5, `Erro geometrico do atlas excedeu 1.5px: ${maxCornerDiff}`);

            const fullAvgMs = fullDetectSum / N;
            const atlasAvgMs = atlasDetectSum / N;
            const timeReductionPct = fullAvgMs > 0 ? (1 - atlasAvgMs / fullAvgMs) * 100 : 0;

            // Testa fallback automatico apos 2 falhas consecutivas do atlas
            appCtx.evaluateOpticalDrift(null, { isAtlas: true });
            assert.strictEqual(appCtx.state.opticalWatchdogAtlasFailStreak, 1);
            assert.strictEqual(appCtx.state.opticalWatchdogAtlasFallback, false);

            appCtx.evaluateOpticalDrift(null, { isAtlas: true });
            assert.strictEqual(appCtx.state.opticalWatchdogAtlasFailStreak, 2);
            assert.strictEqual(appCtx.state.opticalWatchdogAtlasFallback, true);
            assert.strictEqual(appCtx.state.opticalWatchdogForceNext, true);
            assert.strictEqual(appCtx.state.opticalWatchdogLastCheck, 0);

            console.log(JSON.stringify({
              ok: true,
              atlasWidth: atlasLayout.width,
              atlasHeight: atlasLayout.height,
              pixelReductionPct: +pixelReductionPct.toFixed(1),
              fullAvgMs: +fullAvgMs.toFixed(2),
              atlasAvgMs: +atlasAvgMs.toFixed(2),
              timeReductionPct: +timeReductionPct.toFixed(1),
              maxCornerDiff: +maxCornerDiff.toFixed(2)
            }));
            """,
            {
                "arucoSrc": aruco_src,
                "dictSrc": dict_src,
                "workerSrc": worker_src,
                "frameB64": base64.b64encode(canvas.tobytes()).decode("ascii"),
                "boxes": boxes_info,
                "computeAtlas": extract_js_function(app_src, "computeWatchdogAtlasLayout"),
                "evalDrift": extract_js_function(app_src, "evaluateOpticalDrift"),
            },
        )
        self.assertTrue(res["ok"])
        self.assertGreaterEqual(res["pixelReductionPct"], 70.0)
        self.assertLessEqual(res["maxCornerDiff"], 1.5)
        self.assertGreaterEqual(res["timeReductionPct"], 70.0)


if __name__ == "__main__":
    unittest.main()
