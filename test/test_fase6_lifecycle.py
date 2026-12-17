"""Testes automatizados da Fase 6 do Plano 22 (Lifecycle background/foreground, Backoff heartbeat, Perfis 10s, OffscreenCanvas e AndroidManifest)."""

import json
import subprocess
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SRC_DIR = BASE_DIR / "edit" / "src"
APP_JS = SRC_DIR / "app.js"
INDEX_HTML = SRC_DIR / "index.html"
PLOTTER_JS = SRC_DIR / "laser_plotter.js"
WORKER_JS = SRC_DIR / "workers" / "laser-worker.js"
MANIFEST_XML = BASE_DIR / "android_app" / "android" / "app" / "src" / "main" / "AndroidManifest.xml"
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


class TestFase6Lifecycle(unittest.TestCase):
    def test_1_background_resume_reopen_track_e_watchdog_gate(self):
        """Hidden pausa IMU/watchdog; visible reabre track ended/muted, reseta fundo e bloqueia laser ate watchdog OK."""
        app_src = APP_JS.read_text(encoding="utf-8")
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            let imuStopped = 0, imuStarted = 0, wakeCalls = 0, hbCalls = 0;
            let resetBgCalls = 0, openCalls = [], loopStarts = 0;
            let laserWorkerPosts = 0;
            let trackState = "live";
            let trackMuted = false;

            const fakeTrack = {
              get readyState() { return trackState; },
              get muted() { return trackMuted; },
              getSettings: () => ({ deviceId: "cam-rear-1", width: 1280, height: 720, frameRate: 30 }),
              stop() {}
            };
            const reopenedTrack = {
              readyState: "live",
              muted: false,
              getSettings: () => ({ deviceId: "cam-rear-1", width: 1280, height: 720, frameRate: 30 }),
              stop() {}
            };

            const ctx = {
              Math, Number, String, Boolean, Array, Promise, console,
              document: { visibilityState: "visible" },
              video: { srcObject: null, paused: false, readyState: 4, play: () => Promise.resolve() },
              cameraCanvas: { width: 640, height: 360 },
              cameraCtx: { getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) },
              workersSupported: true,
              laserWorker: { postMessage() { laserWorkerPosts++; } },
              isLaserArmedByRound: () => true,
              extractLaserRoiImageData: (sx, sy, rw, rh) => ({ data: new Uint8ClampedArray(rw * rh * 4) }),
              perfNowMs: () => 10000,
              ScreenKeepAwake: { keepAwakeDesired: true, requestWakeLock() { wakeCalls++; } },
              sendUserHeartbeat() { hbCalls++; },
              startImuMonitoring() { imuStarted++; },
              stopImuMonitoring() { imuStopped++; },
              invalidatePendingArucoRequests() { ctx.state.opticalWatchdogPending = false; },
              resetLaserBackground() { resetBgCalls++; },
              getDesiredResolution: () => ({ width: 1280, height: 720 }),
              _openCameraStream: async (devId, resObj, fps) => {
                openCalls.push({ devId, resObj, fps });
                return { getVideoTracks: () => [reopenedTrack], getTracks: () => [reopenedTrack] };
              },
              verifyAndAdjustCropAndScale: async () => {},
              syncCameraCanvasDimensions() {},
              updateHardwareTelemetry() {},
              startVideoCaptureLoop() { loopStarts++; ctx.state.renderLoopRunning = true; },
              diagnosticsPanel: { textContent: "" },
              cameraSelect: { value: "cam-rear-1" },
              state: {
                isStreaming: true,
                isTargetLocked: true,
                isAutoRecalibrating: false,
                manualCalibrationMode: false,
                laserDetectionPaused: false,
                imuMicroTremorPaused: false,
                arucoLossPaused: false,
                arucoLossStreak: 0,
                laserPlotterOpen: false,
                laserPlotterMonitor: false,
                laserWarmupUntil: 0,
                laserWorkerBusy: false,
                renderLoopRunning: true,
                activeDeviceId: "cam-rear-1",
                targetFps: 30,
                currentStream: { getVideoTracks: () => [fakeTrack], getTracks: () => [fakeTrack] },
                appBackgroundPaused: false,
                wasStreamingBeforeBackground: false,
                awaitingWatchdogResume: false,
                cameraRecoveryInFlight: false,
                cameraEndedInBackground: false,
                cameraMutedInBackground: false,
                opticalWatchdogForceNext: false,
                opticalWatchdogLastCheck: 9500,
                opticalWatchdogIntervalMs: 800,
                opticalWatchdogEffectiveIntervalMs: 800,
                opticalWatchdogDriftStreak: 0,
                targetCorners: {
                  modelName: "ALVO_TESTE",
                  tl: { x: 100, y: 100 }, tr: { x: 500, y: 100 },
                  br: { x: 500, y: 300 }, bl: { x: 100, y: 300 }
                }
              }
            };
            vm.createContext(ctx);
            vm.runInContext(
              [
                input.reopenFn,
                input.visFn,
                input.detectFn,
                input.evalFn
              ].join("\n"),
              ctx
            );

            (async () => {
              // 1) App vai para background (hidden) e track morre
              ctx.document.visibilityState = "hidden";
              await ctx.handleAppVisibilityChange();
              assert.strictEqual(ctx.state.appBackgroundPaused, true);
              assert.strictEqual(imuStopped, 1);
              trackState = "ended";
              ctx.state.renderLoopRunning = false;

              // 2) Volta para visible: reabre stream com mesmo deviceId, reseta fundo e exige watchdog antes do laser
              ctx.document.visibilityState = "visible";
              await ctx.handleAppVisibilityChange();
              assert.strictEqual(ctx.state.appBackgroundPaused, false);
              assert.strictEqual(imuStarted, 1);
              assert.strictEqual(wakeCalls, 1);
              assert.strictEqual(hbCalls, 1);
              assert.strictEqual(openCalls.length, 1);
              assert.strictEqual(openCalls[0].devId, "cam-rear-1");
              assert.strictEqual(resetBgCalls, 1);
              assert.strictEqual(ctx.state.awaitingWatchdogResume, true);
              assert.strictEqual(ctx.state.opticalWatchdogForceNext, true);
              assert.strictEqual(ctx.state.opticalWatchdogLastCheck, 0);

              // Laser ainda bloqueado enquanto watchdog nao confirmar
              ctx.detectLaserImpulse(10100);
              assert.strictEqual(laserWorkerPosts, 0);

              // Watchdog confirma 4 cantos integros -> libera laser
              ctx.evaluateOpticalDrift(ctx.state.targetCorners);
              assert.strictEqual(ctx.state.awaitingWatchdogResume, false);
              ctx.detectLaserImpulse(10200);
              assert.strictEqual(laserWorkerPosts, 1);

              console.log(JSON.stringify({ ok: true, openCalls: openCalls.length, resetBgCalls }));
            })().catch(err => {
              console.error(err);
              process.exit(1);
            });
            """,
            {
                "reopenFn": extract_js_function(app_src, "reopenCameraAfterBackground"),
                "visFn": extract_js_function(app_src, "handleAppVisibilityChange"),
                "detectFn": extract_js_function(app_src, "detectLaserImpulse"),
                "evalFn": extract_js_function(app_src, "evaluateOpticalDrift"),
            },
        )
        self.assertTrue(res["ok"])

    def test_2_heartbeat_backoff_exponencial(self):
        """Apos 2 falhas consecutivas, backoff vai de 20s -> 60s -> 120s -> 300s e volta a 20s no sucesso."""
        app_src = APP_JS.read_text(encoding="utf-8")
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            let fetchShouldSucceed = false;
            const ctx = {
              Math, Number, String, Promise, JSON,
              HEARTBEAT_BACKOFF_SCHEDULE_MS: [20000, 60000, 120000, 300000],
              window: { location: { protocol: "https:" }, TargetAnalytics: { getState: () => ({ roundNumber: 1 }) } },
              fetch: async (url) => {
                if (url === "/api/users") return { ok: true, json: async () => ({ active_users: [], count: 1 }) };
                if (!fetchShouldSucceed) throw new Error("offline");
                return { ok: true, json: async () => ({ count: 2 }) };
              },
              getUserIdentity: () => ({ userId: "u1", userName: "Teste" }),
              refreshActiveUsersList: async () => {},
              syncUserPresenceUI() {},
              state: {
                shots: [],
                serverOnline: false,
                heartbeatFailStreak: 0,
                heartbeatIntervalMs: 20000,
                activeUsersCount: 1
              }
            };
            vm.createContext(ctx);
            vm.runInContext(input.backoffFn + "\n" + input.hbFn, ctx);

            (async () => {
              assert.strictEqual(ctx.getNextHeartbeatIntervalMs(0), 20000);
              assert.strictEqual(ctx.getNextHeartbeatIntervalMs(1), 20000);
              assert.strictEqual(ctx.getNextHeartbeatIntervalMs(2), 60000);
              assert.strictEqual(ctx.getNextHeartbeatIntervalMs(3), 120000);
              assert.strictEqual(ctx.getNextHeartbeatIntervalMs(4), 300000);
              assert.strictEqual(ctx.getNextHeartbeatIntervalMs(8), 300000);

              await ctx.sendUserHeartbeat(); // falha 1 -> continua 20s
              assert.strictEqual(ctx.state.heartbeatFailStreak, 1);
              assert.strictEqual(ctx.state.heartbeatIntervalMs, 20000);

              await ctx.sendUserHeartbeat(); // falha 2 -> 60s
              assert.strictEqual(ctx.state.heartbeatIntervalMs, 60000);

              await ctx.sendUserHeartbeat(); // falha 3 -> 120s
              assert.strictEqual(ctx.state.heartbeatIntervalMs, 120000);

              await ctx.sendUserHeartbeat(); // falha 4 -> 300s
              assert.strictEqual(ctx.state.heartbeatIntervalMs, 300000);

              fetchShouldSucceed = true;
              const ok = await ctx.sendUserHeartbeat(); // primeiro sucesso -> 20s
              assert.strictEqual(ok, true);
              assert.strictEqual(ctx.state.heartbeatFailStreak, 0);
              assert.strictEqual(ctx.state.heartbeatIntervalMs, 20000);

              console.log(JSON.stringify({ ok: true }));
            })().catch(err => {
              console.error(err);
              process.exit(1);
            });
            """,
            {
                "backoffFn": extract_js_function(app_src, "getNextHeartbeatIntervalMs"),
                "hbFn": extract_js_function(app_src, "sendUserHeartbeat"),
            },
        )
        self.assertTrue(res["ok"])

    def test_3_perfis_e_auto_seletor_10s_e_manifest(self):
        """Perfis Eco/Balanceado/Alta Cadencia + seletor automatico 10s + AndroidManifest hardwareAccelerated."""
        manifest = MANIFEST_XML.read_text(encoding="utf-8")
        app_src = APP_JS.read_text(encoding="utf-8")

        self.assertIn("PERF_PROFILES", app_src)
        self.assertIn('perfProfile: "auto"', app_src)
        self.assertIn('android:hardwareAccelerated="true"', manifest)

        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            let nowClock = 1000;
            let drawHzSet = null;
            let fpsChanged = [];
            const metricsState = {
              captureMs: { avg: 6, samples: 30 },
              laserWorkerMs: { avg: 2, samples: 30 },
              drawMs: { avg: 3, samples: 30 }
            };

            const ctx = {
              Math, Number, String, Boolean, Array, Object,
              perfNowMs: () => nowClock,
              DEFAULT_PERF_FLAGS: {
                capCameraCanvas: true, procMaxSide: 640, cropAndScale: true, relativeShiftThreshold: true,
                safeIspLock: true, dtNormalizedEma: true, aeAutoProfile: true, imuConfirmFilter: true,
                adaptiveWatchdog: true, atlasWatchdog: true, laserWorkerOpt: true, offscreenLaserWorker: false,
                perfProfile: "auto"
              },
              PERF_PROFILES_CONFIG: {
                eco: { label: "Eco", targetFps: 15, procMaxSide: 480, watchdogMaxMs: 1600, plotterHz: 10 },
                balanced: { label: "Balanceado", targetFps: 15, procMaxSide: 640, watchdogMaxMs: 1600, plotterHz: 15 },
                high: { label: "Alta Cadência", targetFps: 30, procMaxSide: 960, watchdogMaxMs: 1200, plotterHz: 15 }
              },
              sanitizePerfFlags: (raw) => ({ ...ctx.DEFAULT_PERF_FLAGS, ...raw }),
              savePerfFlags() {},
              loadPerfFlags: () => ctx.state.perfFlags,
              ensureFrameBudgetState: () => ctx.state.frameBudget,
              computeSlotSummary: (slot) => slot || { avg: 0, samples: 0 },
              syncCameraCanvasDimensions() {},
              getDesiredResolution: () => ({ width: 1280, height: 720 }),
              applyCameraFpsProfile: (fps) => { fpsChanged.push(fps); ctx.state.targetFps = fps; },
              fpsSelect: { value: "15" },
              perfProfileSelect: { value: "auto", options: [{ value: "auto" }, { value: "eco" }, { value: "balanced" }, { value: "high" }] },
              perfProfileStatus: { textContent: "" },
              window: { LaserPlotter: { setDrawHz(hz) { drawHzSet = hz; } } },
              state: {
                isStreaming: true,
                isTargetLocked: false,
                targetFps: 15,
                currentFps: 30,
                hwFrameRate: 30,
                imuHasData: true,
                imuStableSince: 1000,
                opticalWatchdogIntervalMs: 800,
                opticalWatchdogEffectiveIntervalMs: 800,
                arucoPerf: { watchdogLastMs: 15 },
                autoPerfEvalStartAt: 1000,
                autoPerfResolvedProfile: null,
                frameBudget: { metrics: metricsState, videoFrames: { presentedTotal: 300, droppedTotal: 2 } },
                perfFlags: { adaptiveWatchdog: true, procMaxSide: 640, perfProfile: "auto" }
              }
            };
            ctx.state.perfFlags = { ...ctx.DEFAULT_PERF_FLAGS };
            vm.createContext(ctx);
            vm.runInContext(
              [
                input.getKey,
                input.getCfg,
                input.syncUi,
                input.applyProf,
                input.evalAuto,
                input.effWd
              ].join("\n"),
              ctx
            );

            // 1) Antes dos 10s, nao resolve ainda
            nowClock = 8000;
            assert.strictEqual(ctx.evaluateAutoPerfProfile(nowClock), null);

            // 2) Com custo leve (11ms total, 0.6% drop, 30Hz hw) aos 11s -> resolve "high"
            nowClock = 11500;
            const chosenHigh = ctx.evaluateAutoPerfProfile(nowClock);
            assert.strictEqual(chosenHigh, "high");
            assert.strictEqual(ctx.state.perfFlags.procMaxSide, 960);
            assert.strictEqual(ctx.getEffectiveWatchdogIntervalMs(14000), 1200);
            assert.strictEqual(drawHzSet, 15);

            // 3) Sob carga pesada (35ms frame, 12% drop) -> resolve "eco" (480px, 10Hz plotter, 1600ms watchdog)
            ctx.state.autoPerfResolvedProfile = null;
            ctx.state.autoPerfEvalStartAt = 20000;
            metricsState.drawMs = { avg: 18, samples: 30 };
            metricsState.captureMs = { avg: 12, samples: 30 };
            metricsState.laserWorkerMs = { avg: 5, samples: 30 };
            ctx.state.frameBudget.videoFrames = { presentedTotal: 100, droppedTotal: 14 };
            nowClock = 30500;
            const chosenEco = ctx.evaluateAutoPerfProfile(nowClock);
            assert.strictEqual(chosenEco, "eco");
            assert.strictEqual(ctx.state.perfFlags.procMaxSide, 480);
            assert.strictEqual(drawHzSet, 10);
            assert.strictEqual(ctx.getEffectiveWatchdogIntervalMs(30500), 1600);

            console.log(JSON.stringify({ ok: true, chosenHigh, chosenEco }));
            """,
            {
                "getKey": extract_js_function(app_src, "getResolvedPerfProfileKey"),
                "getCfg": extract_js_function(app_src, "getResolvedPerfProfileConfig"),
                "syncUi": extract_js_function(app_src, "syncPerfProfileUI"),
                "applyProf": extract_js_function(app_src, "applyPerfProfile"),
                "evalAuto": extract_js_function(app_src, "evaluateAutoPerfProfile"),
                "effWd": extract_js_function(app_src, "getEffectiveWatchdogIntervalMs"),
            },
        )
        self.assertTrue(res["ok"])

    def test_4_offscreen_canvas_worker_e_descarte_fora_de_ordem(self):
        """OffscreenCanvas no laser-worker detecta a partir de ImageBitmap, descarta frameTs fora de ordem e sinaliza fallback."""
        worker_src = WORKER_JS.read_text(encoding="utf-8")
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            const W = 120, H = 80;
            const posted = [];
            class FakeOffscreenCanvas {
              constructor(w, h) {
                this.width = w;
                this.height = h;
                this._data = new Uint8ClampedArray(w * h * 4);
              }
              getContext() {
                const selfCanvas = this;
                return {
                  save() {}, restore() {}, translate() {}, scale() {},
                  drawImage(bmp) { selfCanvas._data.set(bmp._data); },
                  getImageData() { return { data: selfCanvas._data }; }
                };
              }
            }
            const makeBitmap = (r, g, b, spot = null) => {
              const u8 = new Uint8ClampedArray(W * H * 4);
              for (let i = 0; i < u8.length; i += 4) { u8[i] = r; u8[i+1] = g; u8[i+2] = b; u8[i+3] = 255; }
              if (spot) {
                for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
                  const idx = ((spot.y + dy) * W + (spot.x + dx)) * 4;
                  u8[idx] = spot.r; u8[idx+1] = spot.g; u8[idx+2] = spot.b;
                }
              }
              let closed = false;
              return { _data: u8, get closed() { return closed; }, close() { closed = true; } };
            };

            const sandbox = {
              performance: { now: () => 1000 }, Float32Array, Uint8Array, Uint16Array, Uint8ClampedArray, ArrayBuffer, Math, Number, Array, Object,
              OffscreenCanvas: FakeOffscreenCanvas,
              self: { postMessage(m) { posted.push(m.payload); } }
            };
            vm.createContext(sandbox);
            vm.runInContext(input.workerSrc, sandbox);

            const sendBmp = (bmp, frameTs) => {
              sandbox.self.onmessage({ data: { type: "detect", payload: {
                bitmap: bmp, startX: 0, endX: W, startY: 0, endY: H,
                threshold: 210, purity: 38, lastShotTimestamp: 0, cooldownMs: 110, now: frameTs, frameTs,
                continuousAdaptEnabled: true, adaptSpeed: "normal", darkZoneEnabled: true, darkZoneSensitivity: 50
              }}});
              return posted[posted.length - 1];
            };

            // 1) Frame 100ms inicializa BG
            const b1 = makeBitmap(160, 160, 160);
            const r1 = sendBmp(b1, 100);
            assert.strictEqual(b1.closed, true);
            assert.strictEqual(r1.rejectReason, "REANCHOR");

            // 2) Frame 300ms adianta o clock
            const b2 = makeBitmap(160, 160, 160);
            sendBmp(b2, 300);

            // 3) Frame 200ms fora de ordem -> descartado e bitmap fechado
            const bStale = makeBitmap(160, 160, 160, { x: 60, y: 40, r: 255, g: 30, b: 30 });
            const rStale = sendBmp(bStale, 200);
            assert.strictEqual(bStale.closed, true);
            assert.strictEqual(rStale.droppedStale, true);
            assert.strictEqual(rStale.hit, false);

            // 4) Frame 400ms com laser -> detectado via OffscreenCanvas!
            const bHit = makeBitmap(160, 160, 160, { x: 60, y: 40, r: 255, g: 30, b: 30 });
            const rHit = sendBmp(bHit, 400);
            assert.strictEqual(bHit.closed, true);
            assert.strictEqual(rHit.hit, true);
            assert.strictEqual(rHit.triggerRule, "RED");

            // 5) Fallback automatico se OffscreenCanvas indisponivel no worker
            sandbox.OffscreenCanvas = undefined;
            const bNoOff = makeBitmap(160, 160, 160);
            const rNoOff = sendBmp(bNoOff, 500);
            assert.strictEqual(bNoOff.closed, true);
            assert.strictEqual(rNoOff.offscreenUnsupported, true);

            console.log(JSON.stringify({ ok: true }));
            """,
            {"workerSrc": worker_src},
        )
        self.assertTrue(res["ok"])

    def test_5_laser_plotter_repassa_watchdog_e_set_draw_hz(self):
        """LaserPlotter.setDrawHz e getDiagnosticsSnapshot repassam watchdog corretamente."""
        plotter_src = PLOTTER_JS.read_text(encoding="utf-8")
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            const ctx = {
              Float32Array, Float64Array, Array, Math, Number, String, Boolean, Object, Date, JSON,
              window: {},
              module: { exports: {} }
            };
            ctx.globalThis = ctx;
            vm.createContext(ctx);
            vm.runInContext(input.plotterSrc, ctx);

            const api = ctx.LaserPlotter;
            assert.strictEqual(api.setDrawHz(10), 100);
            assert.strictEqual(api.setDrawHz(15), 67);
            api.setDiagnosticsProvider(() => ({
              camera: { width: 640 },
              fps: { current: 30 },
              watchdog: { mode: "atlas", atlasWidth: 212, atlasHeight: 212, atlasChecks: 5 }
            }));
            const snap = api.getDiagnosticsSnapshot();
            assert.ok(snap.watchdog);
            assert.strictEqual(snap.watchdog.mode, "atlas");
            assert.strictEqual(snap.watchdog.atlasChecks, 5);

            console.log(JSON.stringify({ ok: true }));
            """,
            {"plotterSrc": plotter_src},
        )
        self.assertTrue(res["ok"])


if __name__ == "__main__":
    unittest.main()
