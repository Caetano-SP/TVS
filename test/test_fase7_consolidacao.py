"""Testes consolidados da Fase 7 do Plano 22 (Matriz de cameras heterogeneas, 10/15/30 FPS, flicker 100/120Hz, cadencia 150-220ms, Dark Zone e rollback do watchdog)."""

import json
import subprocess
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SRC_DIR = BASE_DIR / "edit" / "src"
APP_JS = SRC_DIR / "app.js"
WORKER_JS = SRC_DIR / "workers" / "laser-worker.js"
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


class TestFase7Consolidacao(unittest.TestCase):
    def test_1_cameras_heterogeneas_480p_1080p_flicker_cadencia_e_dark_zone(self):
        """Simula 480p vs 1080p apos teto 640px, 10/15/30 FPS com frameTs, flicker 100/120Hz em AE:AUTO, cadencia 150-220ms e Dark Zone < 2ms."""
        app_src = APP_JS.read_text(encoding="utf-8")
        worker_src = WORKER_JS.read_text(encoding="utf-8")
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const { performance } = require("perf_hooks");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            // 1) Teto em cameras heterogeneas: 480p (640x480) e 1080p (1920x1080 -> 640x360)
            const capCtx = {
              Math, Number,
              state: { perfFlags: { capCameraCanvas: true, procMaxSide: 640 } }
            };
            vm.createContext(capCtx);
            vm.runInContext(input.capFn, capCtx);

            const dim480 = capCtx.computeCappedCanvasSize(640, 480, 640);
            const dim1080 = capCtx.computeCappedCanvasSize(1920, 1080, 640);
            assert.strictEqual(dim480.width, 640);
            assert.strictEqual(dim480.height, 480);
            assert.strictEqual(dim1080.width, 640);
            assert.strictEqual(dim1080.height, 360);

            // 2) Simula laser-worker nos 2 perfis de canvas, em 10/15/30 FPS com flicker 100/120Hz + cadencia 150-220ms + Dark Zone
            const scenarios = [
              { name: "480p_10fps_100hz", w: dim480.width, h: dim480.height, dtMs: 100.0, flickerHz: 100 },
              { name: "1080pCap_15fps_120hz", w: dim1080.width, h: dim1080.height, dtMs: 66.67, flickerHz: 120 },
              { name: "1080pCap_30fps_120hz", w: dim1080.width, h: dim1080.height, dtMs: 33.33, flickerHz: 120 }
            ];

            const summary = [];
            for (const sc of scenarios) {
              const posted = [];
              const sandbox = {
                performance, Float32Array, Uint8Array, Uint16Array, Uint8ClampedArray, ArrayBuffer, Math, Number, Array, Object,
                self: { postMessage(m) { posted.push(m.payload); } }
              };
              vm.createContext(sandbox);
              vm.runInContext(input.workerSrc, sandbox);

              const roiW = sc.w - 80, roiH = sc.h - 60;
              const startX = 40, endX = startX + roiW, startY = 30, endY = startY + roiH;
              const boxes = [
                { minX: 44, minY: 34, maxX: 90, maxY: 80 },
                { minX: endX - 50, minY: 34, maxX: endX - 4, maxY: 80 },
                { minX: endX - 50, minY: endY - 50, maxX: endX - 4, maxY: endY - 4 },
                { minX: 44, minY: endY - 50, maxX: endY - 4 }
              ];
              // Corrige ultima box
              boxes[3] = { minX: 44, minY: endY - 50, maxX: 90, maxY: endY - 4 };

              const scratchU8 = new Uint8ClampedArray(roiW * roiH * 4);
              const makeFrame = (baseGray, flickerOffset, spot = null) => {
                const val = Math.max(20, Math.min(240, Math.round(baseGray + flickerOffset)));
                for (let i = 0; i < scratchU8.length; i += 4) {
                  scratchU8[i] = val; scratchU8[i+1] = val; scratchU8[i+2] = val; scratchU8[i+3] = 255;
                }
                if (spot) {
                  for (let dy = -3; dy <= 3; dy++) {
                    for (let dx = -3; dx <= 3; dx++) {
                      const rx = spot.x - startX + dx;
                      const ry = spot.y - startY + dy;
                      if (rx < 0 || rx >= roiW || ry < 0 || ry >= roiH) continue;
                      const idx = (ry * roiW + rx) * 4;
                      scratchU8[idx] = spot.r; scratchU8[idx+1] = spot.g; scratchU8[idx+2] = spot.b;
                    }
                  }
                }
                return new Uint8ClampedArray(scratchU8);
              };

              let lastShotTs = 0;
              let spuriousBlocks = 0;
              let falsePositives = 0;
              const workerTimes = [];
              let collectPerf = false;

              const send = (u8, ts) => {
                const buf = u8.buffer;
                sandbox.self.onmessage({ data: { type: "detect", payload: {
                  buffer: buf, startX, endX, startY, endY,
                  threshold: 210, purity: 38, lastShotTimestamp: lastShotTs, cooldownMs: 110, now: ts,
                  excludeBoxes: boxes, continuousAdaptEnabled: true, adaptSpeed: "normal",
                  darkZoneEnabled: true, darkZoneSensitivity: 50, telemetryEnabled: false,
                  relativeShiftThreshold: true, laserWorkerOpt: true, frameTs: ts, dtNormalizedEma: true, aeAutoMode: true
                }}});
                const res = posted[posted.length - 1];
                if (collectPerf && res.rejectReason !== "REANCHOR" && typeof res.workerMs === "number") {
                  workerTimes.push(res.workerMs);
                }
                return res;
              };

              // Warmup JIT (65 frames + 1 tiro + reset) antes de coletar metricas de regime permanente
              let t = 100;
              for (let wIdx = 0; wIdx < 65; wIdx++, t += sc.dtMs) {
                send(makeFrame(155, 0), t);
              }
              t += sc.dtMs;
              send(makeFrame(155, 0, { x: 200, y: 150, r: 255, g: 35, b: 35 }), t);
              sandbox.self.onmessage({ data: { type: "reset-bg" } });
              t += 500;
              send(makeFrame(155, 0), t);
              collectPerf = true;

              // 150 frames com flicker 100/120Hz (oscilacao neutra +/-6)
              for (let i = 0; i < 150; i++, t += sc.dtMs) {
                const flick = Math.sin(2 * Math.PI * sc.flickerHz * (t / 1000)) * 6;
                const r = send(makeFrame(155, flick), t);
                if (r.hit) falsePositives++;
                if (i > 1 && (r.rejectReason === "SHIFT" || r.rejectReason === "PROP" || r.rejectReason === "CONT")) {
                  spuriousBlocks++;
                }
              }

              // 5 disparos reais em cadencia rapida (160, 180, 200, 155 ms) em pontos distintos
              const rapidCadence = [0, 160, 180, 200, 155];
              let rapidHits = 0;
              for (let s = 0; s < rapidCadence.length; s++) {
                const gap = rapidCadence[s];
                const steps = Math.max(1, Math.round(gap / sc.dtMs));
                for (let k = 0; k < steps - 1; k++) {
                  t += sc.dtMs;
                  const flick = Math.sin(2 * Math.PI * sc.flickerHz * (t / 1000)) * 6;
                  const rIdle = send(makeFrame(155, flick), t);
                  if (rIdle.hit) falsePositives++;
                }
                t += sc.dtMs;
                const spot = { x: 160 + s * 45, y: 120 + (s % 2) * 50, r: 255, g: 35, b: 35 };
                const rShot = send(makeFrame(155, 0, spot), t);
                if (rShot.hit) {
                  rapidHits++;
                  lastShotTs = t;
                }
              }

              // Reset para Dark Zone (base escura 68)
              sandbox.self.onmessage({ data: { type: "reset-bg" } });
              lastShotTs = 0;
              t += 500;
              for (let i = 0; i < 10; i++, t += sc.dtMs) {
                send(makeFrame(68, 0), t);
              }
              t += sc.dtMs;
              const rDark = send(makeFrame(68, 0, { x: 220, y: 150, r: 128, g: 54, b: 50 }), t);

              workerTimes.sort((a, b) => a - b);
              const avgMs = workerTimes.reduce((a, b) => a + b, 0) / workerTimes.length;
              const p50Ms = workerTimes[Math.floor(workerTimes.length * 0.50)];

              assert.strictEqual(falsePositives, 0, `${sc.name}: 0 falsos positivos sob flicker`);
              assert.strictEqual(spuriousBlocks, 0, `${sc.name}: 0 BLK:SHIFT/PROP/CONT espurios sob flicker`);
              assert.strictEqual(rapidHits, 5, `${sc.name}: 5/5 disparos rapidos (155-200ms) preservados`);
              assert.strictEqual(rDark.hit, true, `${sc.name}: disparo Dark Zone preservado`);
              assert.ok(p50Ms < 2.0, `${sc.name}: laserWorkerMs mediano esperado < 2.0ms, obtido ${p50Ms}`);

              summary.push({ name: sc.name, avgMs: +avgMs.toFixed(3), p50Ms: +p50Ms.toFixed(3) });
            }

            console.log(JSON.stringify({ ok: true, summary }));
            """,
            {
                "capFn": extract_js_function(app_src, "computeCappedCanvasSize"),
                "workerSrc": worker_src,
            },
        )
        self.assertTrue(res["ok"])

    def test_2_mems_ruido_imu_e_watchdog_rollback_cobre_intervalo_efetivo(self):
        """Ruido MEMS isolado e ignorado; tremor real dispara watchdog imediato e rollback cobre todo o intervalo efetivo."""
        app_src = APP_JS.read_text(encoding="utf-8")
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            let nowClock = 10000;
            let microPauseCalls = 0;

            const ctx = {
              Math, Number, String, Boolean, Array,
              performance: { now: () => nowClock },
              perfNowMs: () => nowClock,
              diagnosticsPanel: { textContent: "" },
              window: { TargetAnalytics: null },
              resetLaserBackground() {},
              emitPlotterExternalEvent() {},
              onCameraMotionOrDriftDetected() {},
              clearTimeout() {},
              setTimeout(fn) { ctx._timers.push(fn); return ctx._timers.length; },
              _timers: [],
              state: {
                isTargetLocked: true,
                isAutoRecalibrating: false,
                imuMonitoringActive: true,
                imuHasData: false,
                imuGravity: { x: 0, y: 0, z: 9.8, initialized: true },
                imuMotionStreak: 0,
                imuFilteredAccel: 0,
                imuFilteredRot: 0,
                imuFilterInitialized: false,
                imuConfirmWindowStart: 0,
                imuConfirmHits: 0,
                imuStableSince: 1000,
                imuMicroTremorPaused: false,
                imuMicroTremorTimerId: null,
                imuMicroTremorLastAt: 0,
                imuConfig: { accelThreshold: 0.7, gyroThreshold: 6.0, orientThreshold: 1.5 },
                perfFlags: { imuConfirmFilter: true, adaptiveWatchdog: true },
                opticalWatchdogIntervalMs: 800,
                opticalWatchdogEffectiveIntervalMs: 800,
                opticalWatchdogLastCheck: 9000,
                opticalWatchdogForceNext: false,
                opticalWatchdogLastValidAt: 9000,
                opticalWatchdogDriftStreak: 0,
                arucoLossPaused: false,
                arucoLossStreak: 0,
                laserDetectionPaused: false,
                shots: [],
                lastShotTimestamp: 0,
                frameBudget: { events: { hits: 5 } },
                targetCorners: {
                  modelName: "ALVO",
                  tl: { x: 100, y: 100 }, tr: { x: 500, y: 100 },
                  br: { x: 500, y: 300 }, bl: { x: 100, y: 300 }
                }
              }
            };
            ctx.triggerImuMicroTremorPause = (reason) => {
              microPauseCalls++;
              ctx.state.imuMicroTremorPaused = true;
            };
            vm.createContext(ctx);
            vm.runInContext(
              [
                input.getThresh,
                input.motionFn,
                input.effWd,
                input.rbWinFn,
                input.rbShotsFn,
                input.evalDriftFn
              ].join("\n"),
              ctx
            );

            // 1) Pico MEMS isolado (1 amostra de +1.8 m/s2 -> filtrada para 0.9, mas apenas 1 hit < 2x limiar=1.4 -> NAO pausa)
            ctx.handleDeviceMotion({
              acceleration: { x: 1.1, y: 0, z: 0 },
              rotationRate: { alpha: 0, beta: 0, gamma: 0 }
            });
            assert.strictEqual(microPauseCalls, 0, "Pico MEMS isolado nao deve pausar");

            // 2) Segunda amostra em 30ms (<= 80ms) confirma tremor real
            nowClock = 10030;
            ctx.handleDeviceMotion({
              acceleration: { x: 1.2, y: 0, z: 0 },
              rotationRate: { alpha: 0, beta: 0, gamma: 0 }
            });
            assert.strictEqual(microPauseCalls, 1, "Tremor real com 2 amostras em <=80ms deve acionar pausa");

            // 3) Com IMU estavel >= 2s, intervalo efetivo vai a 1600ms e rollback cobre 1700ms
            nowClock = 15000;
            ctx.state.imuHasData = true;
            ctx.state.imuStableSince = 10000;
            const eff = ctx.getEffectiveWatchdogIntervalMs(nowClock);
            assert.strictEqual(eff, 1600);
            assert.strictEqual(ctx.getWatchdogRollbackWindowMs(), 1700);

            // Tiro antigo (t=12000, >1700ms atras) mantido; tiro pendente (t=14200, 800ms atras) estornado!
            ctx.state.shots = [
              { id: 1, timestamp: 12000 },
              { id: 2, timestamp: 14200 }
            ];
            ctx.evaluateOpticalDrift({
              tl: { x: 112, y: 100 }, tr: { x: 512, y: 100 },
              br: { x: 512, y: 300 }, bl: { x: 112, y: 300 }
            });
            assert.strictEqual(ctx.state.shots.length, 1);
            assert.strictEqual(ctx.state.shots[0].id, 1);

            console.log(JSON.stringify({ ok: true }));
            """,
            {
                "getThresh": extract_js_function(app_src, "getImuThresholds"),
                "motionFn": extract_js_function(app_src, "handleDeviceMotion"),
                "effWd": extract_js_function(app_src, "getEffectiveWatchdogIntervalMs"),
                "rbWinFn": extract_js_function(app_src, "getWatchdogRollbackWindowMs"),
                "rbShotsFn": extract_js_function(app_src, "rollbackRecentShots"),
                "evalDriftFn": extract_js_function(app_src, "evaluateOpticalDrift"),
            },
        )
        self.assertTrue(res["ok"])


if __name__ == "__main__":
    unittest.main()
