"""Testes automatizados da Fase 5 do Plano 22 (Micro-otimizacoes do laser-worker.js, golden test, p95 <= 1.5ms e correcao do atlas)."""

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


class TestFase5LaserOpt(unittest.TestCase):
    def test_1_atlas_corrigido_para_640x360_e_telemetria_watchdog(self):
        """Atlas 2x2 desconta pad=8 de _extractMarkerBoxes, funciona com marcadores de 55px em 640x360 e expoe telemetry em getFrameBudgetStats."""
        app_src = APP_JS.read_text(encoding="utf-8")
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            const ctx = {
              Math, Number, Array, Object, Boolean, String, Float32Array,
              perfNowMs: () => 5000,
              DEFAULT_PERF_FLAGS: { laserWorkerOpt: true },
              loadPerfFlags: () => ({ laserWorkerOpt: true }),
              FRAME_BUDGET_METRICS: ["drawMs", "captureMs", "laserWorkerMs", "watchdogMs", "chronoUiMs"],
              FRAME_BUDGET_CAPACITY: 120,
              _frameBudgetSortScratch: new Float32Array(120),
              state: {
                currentFps: 30,
                targetFps: 30,
                hwFrameRate: 30,
                cameraCapabilities: {},
                perfFlags: { laserWorkerOpt: true },
                frameBudget: null,
                opticalWatchdogLastMode: "atlas",
                opticalWatchdogLastAtlasSize: { width: 212, height: 212 },
                opticalWatchdogAtlasChecks: 12,
                opticalWatchdogFullChecks: 1,
                opticalWatchdogAtlasFallback: false,
                opticalWatchdogEffectiveIntervalMs: 800,
                opticalWatchdogIntervalMs: 800
              }
            };
            ctx.createFrameBudgetSlot = () => ({ samples: new Float32Array(120), head: 0, count: 0, ema: 0, last: 0, max: 0 });
            vm.createContext(ctx);
            vm.runInContext(
              [
                input.computeAtlas,
                input.createBucket,
                input.createFb,
                input.ensureFb,
                input.computeSlot,
                input.getStats
              ].join("\n"),
              ctx
            );

            // Marcadores realistas de 55px em 640x360 com pad=8 previo (bw = 55 + 16 = 71)
            const makeBox = (cx, cy, rawSide) => {
              const half = rawSide / 2 + 8;
              return { minX: cx - half, minY: cy - half, maxX: cx + half, maxY: cy + half };
            };
            const boxes55 = [
              makeBox(90, 60, 55),
              makeBox(550, 60, 55),
              makeBox(550, 300, 55),
              makeBox(90, 300, 55)
            ];
            const layout55 = ctx.computeWatchdogAtlasLayout(boxes55, 640, 360);
            assert.ok(layout55, "Atlas deve permanecer ativo para marcadores 55px em 640x360");
            const reduction55 = (1 - (layout55.width * layout55.height) / (640 * 360)) * 100;
            assert.ok(reduction55 >= 70, `Reducao esperada >= 70%, obtida ${reduction55.toFixed(1)}%`);

            // Telemetria em getFrameBudgetStats
            const stats = ctx.getFrameBudgetStats();
            assert.ok(stats.watchdog, "getFrameBudgetStats deve conter objeto watchdog");
            assert.strictEqual(stats.watchdog.mode, "atlas");
            assert.strictEqual(stats.watchdog.atlasWidth, 212);
            assert.strictEqual(stats.watchdog.atlasHeight, 212);
            assert.strictEqual(stats.watchdog.atlasChecks, 12);
            assert.strictEqual(stats.watchdog.fullChecks, 1);

            console.log(JSON.stringify({ ok: true, atlasW: layout55.width, atlasH: layout55.height, reduction55: +reduction55.toFixed(1) }));
            """,
            {
                "computeAtlas": extract_js_function(app_src, "computeWatchdogAtlasLayout"),
                "createBucket": extract_js_function(app_src, "createPerfEventsBucket"),
                "createFb": extract_js_function(app_src, "createFrameBudgetState"),
                "ensureFb": extract_js_function(app_src, "ensureFrameBudgetState"),
                "computeSlot": extract_js_function(app_src, "computeSlotSummary"),
                "getStats": extract_js_function(app_src, "getFrameBudgetStats"),
            },
        )
        self.assertTrue(res["ok"])
        self.assertGreaterEqual(res["reduction55"], 70.0)

    def test_2_golden_parity_e_cont_accel_next_frame(self):
        """Saida em cenarios sinteticos (golden test) identica em hit/camX/camY/triggerRule/rejectReason/baselineState."""
        worker_src = WORKER_JS.read_text(encoding="utf-8")
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            const W = 240, H = 160;
            const makeBase = (r, g, b) => {
              const arr = new Uint8ClampedArray(W * H * 4);
              for (let i = 0; i < arr.length; i += 4) {
                arr[i] = r; arr[i+1] = g; arr[i+2] = b; arr[i+3] = 255;
              }
              return arr;
            };
            const paintRect = (u8, cx, cy, half, r, g, b) => {
              for (let y = cy - half; y <= cy + half; y++) {
                for (let x = cx - half; x <= cx + half; x++) {
                  if (x < 0 || x >= W || y < 0 || y >= H) continue;
                  const i = (y * W + x) * 4;
                  u8[i] = r; u8[i+1] = g; u8[i+2] = b;
                }
              }
            };
            const boxes = [
              { minX: 10, minY: 10, maxX: 40, maxY: 40 },
              { minX: 190, minY: 10, maxX: 220, maxY: 40 },
              { minX: 190, minY: 110, maxX: 220, maxY: 140 },
              { minX: 10, minY: 110, maxX: 40, maxY: 140 }
            ];
            const posted = [];
            const sandbox = {
              performance: { now: () => 1000 }, Float32Array, Uint8Array, Uint16Array, Uint8ClampedArray, ArrayBuffer, Math, Number, Array, Object,
              self: { postMessage(m) { posted.push(m.payload); } }
            };
            sandbox.self.onmessage = null;
            vm.createContext(sandbox);
            vm.runInContext(input.workerSrc, sandbox);

            const send = (u8, ts, opts = {}) => {
              const buf = new Uint8ClampedArray(u8).buffer;
              sandbox.self.onmessage({ data: { type: "detect", payload: {
                buffer: buf, startX: 0, endX: W, startY: 0, endY: H,
                threshold: 210, purity: 38, lastShotTimestamp: opts.lastShot || 0, cooldownMs: 110, now: ts,
                excludeBoxes: boxes, continuousAdaptEnabled: true, adaptSpeed: "normal",
                darkZoneEnabled: true, darkZoneSensitivity: 50, telemetryEnabled: opts.tel !== false,
                relativeShiftThreshold: true, frameTs: ts, dtNormalizedEma: true, aeAutoMode: Boolean(opts.ae),
                laserWorkerOpt: true
              }}});
              return posted[posted.length - 1];
            };

            const expected = [
              { hit: false, triggerRule: null, rejectReason: "REANCHOR", bs: "REANCHORING" },
              { hit: false, triggerRule: null, rejectReason: null, bs: "TRACKING" },
              { hit: false, triggerRule: null, rejectReason: null, bs: "TRACKING" },
              { hit: false, triggerRule: null, rejectReason: null, bs: "TRACKING" },
              { hit: false, triggerRule: null, rejectReason: null, bs: "TRACKING" },
              { hit: false, triggerRule: null, rejectReason: null, bs: "TRACKING" },
              { hit: false, triggerRule: null, rejectReason: null, bs: "TRACKING" },
              { hit: false, triggerRule: null, rejectReason: "SHIFT", bs: "TRACKING" },
              { hit: false, triggerRule: null, rejectReason: null, bs: "TRACKING" },
              { hit: false, triggerRule: null, rejectReason: null, bs: "TRACKING" },
              { hit: true, camX: 100, camY: 80, hitCount: 9, maxR: 255, triggerRule: "RED", rejectReason: null, bs: "FROZEN" },
              { hit: false, triggerRule: null, rejectReason: "COOL", bs: "FROZEN" },
              { hit: false, triggerRule: null, rejectReason: "REANCHOR", bs: "REANCHORING" },
              { hit: false, triggerRule: null, rejectReason: "PROP", bs: "TRACKING" },
              { hit: false, triggerRule: null, rejectReason: "DARK_1PX", bs: "FROZEN" },
              { hit: true, camX: 120, camY: 90, hitCount: 9, maxR: 126, triggerRule: "DARK", rejectReason: null, bs: "FROZEN" },
              { hit: false, triggerRule: null, rejectReason: "REANCHOR", bs: "REANCHORING" },
              { hit: true, camX: 110, camY: 70, hitCount: 9, maxR: 255, triggerRule: "SAT", rejectReason: null, bs: "FROZEN" },
              { hit: false, triggerRule: null, rejectReason: "REANCHOR", bs: "REANCHORING" },
              { hit: false, triggerRule: null, rejectReason: "SHIFT", bs: "TRACKING" },
              { hit: false, triggerRule: null, rejectReason: "REANCHOR", bs: "REANCHORING" },
              { hit: false, triggerRule: null, rejectReason: "SHIFT", bs: "REANCHORING" },
              { hit: true, camX: 120, camY: 80, hitCount: 9, maxR: 255, triggerRule: "RED", rejectReason: null, noTel: true }
            ];

            const results = [];
            results.push(send(makeBase(120, 120, 120), 100));
            for (let i = 1; i <= 8; i++) results.push(send(makeBase(120 + i*2, 120 + i*2, 120 + i*2), 100 + i*50));
            // Laser DENTRO de um markerBox deve ser totalmente mascarado pela excludeMask
            const fInBox = makeBase(136, 136, 136); paintRect(fInBox, 25, 25, 3, 255, 40, 40);
            results.push(send(fInBox, 600));
            const fRed = makeBase(136, 136, 136); paintRect(fRed, 100, 80, 2, 255, 40, 40);
            results.push(send(fRed, 800));
            results.push(send(fRed, 840, { lastShot: 800 }));

            sandbox.self.onmessage({ data: { type: "reset-bg" } });
            results.push(send(makeBase(68, 68, 68), 2000));
            const fWarm = makeBase(68, 68, 68); paintRect(fWarm, 100, 80, 3, 118, 102, 95);
            results.push(send(fWarm, 2060));
            const fDark1 = makeBase(68, 68, 68); paintRect(fDark1, 100, 80, 0, 96, 68, 68);
            results.push(send(fDark1, 2130));
            const fDarkHit = makeBase(68, 68, 68); paintRect(fDarkHit, 120, 90, 2, 126, 54, 50);
            results.push(send(fDarkHit, 2260));

            sandbox.self.onmessage({ data: { type: "reset-bg" } });
            results.push(send(makeBase(205, 205, 205), 3000));
            const fSat = makeBase(205, 205, 205); paintRect(fSat, 110, 70, 2, 255, 239, 235);
            results.push(send(fSat, 3200));

            sandbox.self.onmessage({ data: { type: "reset-bg" } });
            results.push(send(makeBase(140, 140, 140), 4000));
            results.push(send(makeBase(154, 154, 154), 4066));

            sandbox.self.onmessage({ data: { type: "reset-bg" } });
            results.push(send(makeBase(140, 140, 140), 5000));
            results.push(send(makeBase(195, 195, 195), 5066));
            const fAfterAbrupt = makeBase(195, 195, 195); paintRect(fAfterAbrupt, 120, 80, 2, 255, 40, 40);
            results.push(send(fAfterAbrupt, 5200, { tel: false }));

            assert.strictEqual(results.length, expected.length);
            for (let i = 0; i < expected.length; i++) {
              const got = results[i], exp = expected[i];
              assert.strictEqual(got.hit, exp.hit, `frame ${i} hit`);
              assert.strictEqual(got.triggerRule, exp.triggerRule, `frame ${i} triggerRule`);
              assert.strictEqual(got.rejectReason, exp.rejectReason, `frame ${i} rejectReason`);
              if (exp.hit) {
                assert.strictEqual(got.camX, exp.camX, `frame ${i} camX`);
                assert.strictEqual(got.camY, exp.camY, `frame ${i} camY`);
                assert.strictEqual(got.hitCount, exp.hitCount, `frame ${i} hitCount`);
                assert.strictEqual(got.maxR, exp.maxR, `frame ${i} maxR`);
              }
              if (exp.noTel) {
                assert.strictEqual(got.telemetry, undefined, `frame ${i} sem telemetria`);
              } else {
                assert.strictEqual(got.telemetry.baselineState, exp.bs, `frame ${i} baselineState`);
              }
            }

            // Verifica CONT + accelNextFrame absorvendo luz continua em passe unico
            sandbox.self.onmessage({ data: { type: "reset-bg" } });
            send(makeBase(180, 180, 180), 6000);
            const fC = makeBase(180, 180, 180); paintRect(fC, 100, 80, 2, 255, 40, 40);
            assert.strictEqual(send(fC, 6100).hit, true);
            assert.strictEqual(send(fC, 6170, { lastShot: 6100 }).hit, false);
            assert.strictEqual(send(fC, 6250, { lastShot: 6100 }).hit, false);
            const rC4 = send(fC, 6350, { lastShot: 6100 });
            assert.strictEqual(rC4.rejectReason, "CONT");
            for (let k = 1; k <= 6; k++) send(fC, 6350 + k * 66, { lastShot: 6100 });
            const rAbsorbed = send(fC, 6900, { lastShot: 6100 });
            assert.strictEqual(rAbsorbed.hit, false, "CONT absorvido via accelNextFrame sem re-disparar");

            console.log(JSON.stringify({ ok: true, framesChecked: results.length }));
            """,
            {"workerSrc": worker_src},
        )
        self.assertTrue(res["ok"])
        self.assertEqual(res["framesChecked"], 23)

    def test_3_benchmark_laser_worker_p95_abaixo_1_5ms(self):
        """Na ROI padronizada 540x300 (640x360) com excludeBoxes e AE:AUTO, p95 fica <= 1.5 ms."""
        worker_src = WORKER_JS.read_text(encoding="utf-8")
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const { performance } = require("perf_hooks");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            const posted = [];
            const sandbox = {
              performance, Float32Array, Uint8Array, Uint16Array, Uint8ClampedArray, ArrayBuffer, Math, Number, Array, Object,
              self: { postMessage(m) { posted.push(m.payload); } }
            };
            sandbox.self.onmessage = null;
            vm.createContext(sandbox);
            vm.runInContext(input.workerSrc, sandbox);

            const roiW = 540, roiH = 300;
            const frame = new Uint8ClampedArray(roiW * roiH * 4);
            for (let i = 0; i < frame.length; i += 4) {
              frame[i] = 180; frame[i+1] = 180; frame[i+2] = 180; frame[i+3] = 255;
            }
            const boxes = [
              { minX: 40, minY: 40, maxX: 90, maxY: 90 },
              { minX: 500, minY: 40, maxX: 550, maxY: 90 },
              { minX: 500, minY: 280, maxX: 550, maxY: 330 },
              { minX: 40, minY: 280, maxX: 90, maxY: 330 }
            ];
            const run = (ts) => {
              const buf = new Uint8ClampedArray(frame).buffer;
              sandbox.self.onmessage({ data: { type: "detect", payload: {
                buffer: buf, startX: 40, endX: 580, startY: 30, endY: 330,
                threshold: 210, purity: 38, lastShotTimestamp: 0, cooldownMs: 110, now: ts,
                excludeBoxes: boxes, continuousAdaptEnabled: true, adaptSpeed: "normal",
                darkZoneEnabled: true, darkZoneSensitivity: 50, telemetryEnabled: false,
                relativeShiftThreshold: true, frameTs: ts, dtNormalizedEma: true, aeAutoMode: true,
                laserWorkerOpt: true
              }}});
            };
            for (let i = 0; i < 60; i++) run(100 + i * 33);
            posted.length = 0;
            for (let i = 0; i < 200; i++) run(3000 + i * 33);
            const times = posted.map(m => m.workerMs).sort((a, b) => a - b);
            const avg = times.reduce((a, b) => a + b, 0) / times.length;
            const p95 = times[Math.floor(times.length * 0.95)];
            assert.ok(p95 <= 1.5, `p95 esperado <= 1.5ms, obtido ${p95}`);
            console.log(JSON.stringify({ ok: true, avg: +avg.toFixed(3), p95: +p95.toFixed(3) }));
            """,
            {"workerSrc": worker_src},
        )
        self.assertTrue(res["ok"])
        self.assertLessEqual(res["p95"], 1.5)

    def test_4_fallback_detectLaserImpulse_paridade_fase5(self):
        """Fallback em app.js aplica laserExcludeMask, isProp sem divisao e accelNextFrame sem erros."""
        app_src = APP_JS.read_text(encoding="utf-8")
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            const W = 160, H = 120;
            let currentData = null;
            const hits = [];
            const makeFrame = (r, g, b, spot = null) => {
              const u8 = new Uint8ClampedArray(W * H * 4);
              for (let i = 0; i < u8.length; i += 4) {
                u8[i] = r; u8[i+1] = g; u8[i+2] = b; u8[i+3] = 255;
              }
              if (spot) {
                for (let dy = -spot.half; dy <= spot.half; dy++) {
                  for (let dx = -spot.half; dx <= spot.half; dx++) {
                    const idx = ((spot.y + dy) * W + (spot.x + dx)) * 4;
                    u8[idx] = spot.r; u8[idx+1] = spot.g; u8[idx+2] = spot.b;
                  }
                }
              }
              return u8;
            };

            const ctx = {
              Array, Float32Array, Uint8Array, Uint8ClampedArray, Math, Number, Boolean,
              workersSupported: false,
              laserWorker: null,
              cameraCanvas: { width: W, height: H },
              extractLaserRoiImageData: (sx, sy, rw, rh) => {
                const out = new Uint8ClampedArray(rw * rh * 4);
                for (let y = 0; y < rh; y++) {
                  const srcOff = ((sy + y) * W + sx) * 4;
                  out.set(currentData.subarray(srcOff, srcOff + rw * 4), y * rw * 4);
                }
                return { data: out };
              },
              isLaserArmedByRound: () => true,
              registrarDisparo(x, y, t) { hits.push({ x, y, t }); ctx.state.lastShotTimestamp = t; },
              console: { warn() {} },
              state: {
                laserDetectionPaused: false,
                isAutoRecalibrating: false,
                laserWarmupUntil: 0,
                lastLaserCheckTime: 0,
                targetCorners: {
                  tl: { x: 10, y: 10 }, tr: { x: 150, y: 10 },
                  br: { x: 150, y: 110 }, bl: { x: 10, y: 110 },
                  markerBoxes: [
                    { minX: 12, minY: 12, maxX: 36, maxY: 36 },
                    { minX: 120, minY: 12, maxX: 144, maxY: 36 },
                    { minX: 120, minY: 84, maxX: 144, maxY: 108 },
                    { minX: 12, minY: 84, maxX: 36, maxY: 108 }
                  ]
                },
                threshold: 210,
                colorPurity: 38,
                minHumanSplitMs: 110,
                cooldownMs: 110,
                lastShotTimestamp: 0,
                laserBgBuffer: null,
                laserBgW: 0,
                laserBgH: 0,
                laserWasActive: false,
                lastLaserTriggerX: -9999,
                lastLaserTriggerY: -9999,
                laserAdapt: null,
                laserAdaptConfig: { continuousAdaptEnabled: true, adaptSpeed: "normal", darkZoneEnabled: true, darkZoneSensitivity: 50 }
              }
            };
            vm.createContext(ctx);
            vm.runInContext(input.detectFn, ctx);

            // Init BG
            currentData = makeFrame(72, 72, 72);
            ctx.detectLaserImpulse(100);
            assert.ok(ctx.state.laserExcludeMask instanceof Uint8Array);

            // Tiro dentro de box excluido -> ignorado
            currentData = makeFrame(72, 72, 72, { x: 24, y: 24, half: 3, r: 255, g: 30, b: 30 });
            ctx.detectLaserImpulse(250);
            assert.strictEqual(hits.length, 0, "Laser em excludeBox deve ser ignorado no fallback");

            // Tiro fora dos boxes na Dark Zone -> aceito
            currentData = makeFrame(72, 72, 72, { x: 80, y: 60, half: 2, r: 125, g: 55, b: 52 });
            ctx.detectLaserImpulse(450);
            assert.strictEqual(hits.length, 1);

            console.log(JSON.stringify({ ok: true, hits }));
            """,
            {"detectFn": extract_js_function(app_src, "detectLaserImpulse")},
        )
        self.assertTrue(res["ok"])
        self.assertEqual(len(res["hits"]), 1)


if __name__ == "__main__":
    unittest.main()
