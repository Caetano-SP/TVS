"""Testes automatizados da Fase 0 do Plano 22 (Instrumentacao, Frame Budget, Ficha da Camera e Feature Flags)."""

import json
import subprocess
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SRC_DIR = BASE_DIR / "edit" / "src"
APP_JS = SRC_DIR / "app.js"
WORKER_JS = SRC_DIR / "workers" / "laser-worker.js"
PLOTTER_JS = SRC_DIR / "laser_plotter.js"
BALLISTICS_JS = SRC_DIR / "ballistics_echarts.js"
NODE_BIN = "node"


def extract_js_function(src: str, name: str) -> str:
    """Extrai o codigo de uma function declaration (sincrona ou async) por contagem de chaves."""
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


class TestFase0Instrumentacao(unittest.TestCase):
    def test_laser_worker_retorna_worker_ms_em_todos_caminhos(self):
        worker_src = WORKER_JS.read_text(encoding="utf-8")
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            const posted = [];
            const selfCtx = {
              Array, ArrayBuffer, Uint8ClampedArray, Float32Array, Math, Number, String, Date, performance,
              postMessage(msg) { posted.push(msg); },
              onmessage: null,
            };
            selfCtx.self = selfCtx;
            vm.createContext(selfCtx);
            vm.runInContext(input.workerSrc, selfCtx);

            function makeFrame(w, h, r, g, b, spot) {
              const data = new Uint8ClampedArray(w * h * 4);
              for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                  const i = (y * w + x) * 4;
                  data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
                }
              }
              if (spot) {
                for (let y = spot.y - 2; y <= spot.y + 2; y++) {
                  for (let x = spot.x - 2; x <= spot.x + 2; x++) {
                    if (x >= 0 && x < w && y >= 0 && y < h) {
                      const i = (y * w + x) * 4;
                      data[i] = spot.r; data[i + 1] = spot.g; data[i + 2] = spot.b;
                    }
                  }
                }
              }
              return data.buffer;
            }

            const basePayload = {
              startX: 0, endX: 60, startY: 0, endY: 60,
              threshold: 200, purity: 35, lastShotTimestamp: 0, cooldownMs: 110,
              continuousAdaptEnabled: true, adaptSpeed: "normal",
              darkZoneEnabled: true, darkZoneSensitivity: 50, telemetryEnabled: true
            };

            // 1) ROI invalida
            selfCtx.onmessage({ data: { type: "detect", payload: { ...basePayload, endX: 0, now: 100 } } });
            // 2) Primeiro frame (REANCHOR)
            selfCtx.onmessage({ data: { type: "detect", payload: { ...basePayload, buffer: makeFrame(60, 60, 120, 120, 120), now: 150 } } });
            // 3) Frame normal
            selfCtx.onmessage({ data: { type: "detect", payload: { ...basePayload, buffer: makeFrame(60, 60, 120, 120, 120), now: 220 } } });
            // 4) Tiro vermelho valido
            selfCtx.onmessage({ data: { type: "detect", payload: { ...basePayload, buffer: makeFrame(60, 60, 120, 120, 120, { x: 30, y: 30, r: 255, g: 120, b: 120 }), now: 400 } } });
            // 5) Salto global abrupto (SHIFT)
            selfCtx.onmessage({ data: { type: "detect", payload: { ...basePayload, buffer: makeFrame(60, 60, 190, 190, 190), now: 470 } } });

            assert.strictEqual(posted.length, 5);
            for (const msg of posted) {
              assert.strictEqual(typeof msg.payload.workerMs, "number");
              assert.ok(Number.isFinite(msg.payload.workerMs) && msg.payload.workerMs >= 0);
            }
            assert.strictEqual(posted[1].payload.rejectReason, "REANCHOR");
            assert.strictEqual(posted[3].payload.hit, true);
            assert.strictEqual(posted[4].payload.rejectReason, "SHIFT");

            console.log(JSON.stringify({ ok: true, workerMsList: posted.map(m => m.payload.workerMs) }));
            """,
            {"workerSrc": worker_src},
        )
        self.assertTrue(res["ok"])

    def test_frame_budget_feature_flags_camera_sheet_e_export_csv_json(self):
        app_src = APP_JS.read_text(encoding="utf-8")
        plotter_path = PLOTTER_JS

        # Extrai o bloco 2c completo + helpers necessarios
        start_marker = "// 2c. Feature Flags, Frame Budget e Ficha da Camera (Fase 0)"
        end_marker = "loadPerfFlags();\nstate.frameBudget = createFrameBudgetState();"
        i0 = app_src.index(start_marker)
        i1 = app_src.index(end_marker, i0) + len(end_marker)
        fase0_block = app_src[i0:i1]

        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            const LP = require(input.plotter);
            const store = new Map();
            let nowVal = 10000;

            const ctx = {
              Array, ArrayBuffer, Boolean, Date, Float32Array, JSON, Math, Number, Object, String,
              perfNowMs: () => nowVal,
              localStorage: {
                getItem: (k) => (store.has(k) ? store.get(k) : null),
                setItem: (k, v) => store.set(k, String(v)),
                removeItem: (k) => store.delete(k),
              },
              video: { videoWidth: 1280, videoHeight: 720 },
              cameraCanvas: { width: 1280, height: 720 },
              state: {
                isTargetLocked: true,
                currentFps: 30,
                targetFps: 30,
                hwFrameRate: 30,
                cameraCapabilities: {},
                perfFlags: null,
                frameBudget: null,
              },
            };
            vm.createContext(ctx);
            vm.runInContext(input.fase0Block, ctx);

            // 1) Feature flags defaults + localStorage persistence + sanitize
            const flags = ctx.state.perfFlags;
            assert.strictEqual(flags.capCameraCanvas, true);
            assert.strictEqual(flags.safeIspLock, true);
            assert.strictEqual(flags.adaptiveWatchdog, true);
            assert.strictEqual(flags.laserWorkerOpt, true);
            assert.strictEqual(flags.procMaxSide, 640);
            ctx.setPerfFlag("capCameraCanvas", false);
            ctx.setPerfFlag("procMaxSide", 960);
            const reloaded = ctx.loadPerfFlags();
            assert.strictEqual(reloaded.capCameraCanvas, false);
            assert.strictEqual(reloaded.procMaxSide, 960);
            ctx.resetPerfFlags();
            assert.strictEqual(ctx.state.perfFlags.capCameraCanvas, true);

            // 2) Frame budget moving avg + p95 across wraparound (> 120 samples)
            for (let i = 1; i <= 150; i++) {
              ctx.recordFrameBudgetMetric("drawMs", i <= 140 ? 1.0 : 10.0);
            }
            ctx.recordFrameBudgetMetric("captureMs", 2.5);
            ctx.recordFrameBudgetMetric("laserWorkerMs", 1.2);
            ctx.recordFrameBudgetMetric("watchdogMs", 5.4);
            ctx.recordFrameBudgetMetric("chronoUiMs", 0.4);

            // Simula videoFrames e droppedFrames
            ctx.state.frameBudget.videoFrames.presentedTotal = 100;
            ctx.state.frameBudget.videoFrames.droppedTotal = 5;

            // 3) Ficha da camera + AE:LOCKED / AE:AUTO
            const mockStreamLocked = {
              getVideoTracks: () => [{
                getSettings: () => ({
                  width: 1280, height: 720, frameRate: 30,
                  exposureMode: "manual", whiteBalanceMode: "manual",
                  focusMode: "manual", resizeMode: "none",
                  exposureTime: 100, iso: 200
                }),
                getCapabilities: () => ({
                  exposureMode: ["continuous", "manual"],
                  whiteBalanceMode: ["continuous", "manual"],
                  focusMode: ["continuous", "manual"]
                })
              }]
            };
            ctx.updateCameraCapabilitiesSnapshot(mockStreamLocked, true);
            assert.strictEqual(ctx.state.cameraCapabilities.aeLock, "LOCKED");
            assert.strictEqual(ctx.state.cameraCapabilities.width, 1280);

            // 4) Eventos por minuto sobre 60s
            nowVal = 70000; // +60s desde startedAt=10000
            for (let i = 0; i < 6; i++) ctx.recordPerfEvent("HIT", "SHOT");
            ctx.recordPerfEvent("BLOCKED", "SHIFT");
            ctx.recordPerfEvent("BLOCKED", "PROP");
            ctx.recordPerfEvent("BLOCKED", "CONT");
            ctx.recordPerfEvent("BLOCKED", "DARK_1PX");
            ctx.recordPerfEvent("BLOCKED", "IMU");
            ctx.recordPerfEvent("BLOCKED", "REANCHOR");
            ctx.recordPerfEvent("BLOCKED", "COOLDOWN");

            const stats = ctx.getFrameBudgetStats();
            assert.strictEqual(stats.frameBudget.drawMs.samples, 120);
            assert.ok(stats.frameBudget.drawMs.p95 >= 10.0);
            assert.strictEqual(stats.events.hits, 6);
            assert.strictEqual(stats.events.hitsPerMin, 6);
            assert.strictEqual(stats.events.blocks.COOL, 1);
            assert.strictEqual(stats.events.blocksPerMin.SHIFT, 1);

            // 5) Export CSV & JSON no LaserPlotter com diagnosticsProvider
            const eng = new LP.LaserPlotterEngine(240);
            eng.setDiagnosticsProvider(() => ctx.getFrameBudgetStats());
            eng.pushTelemetry({
              r: 220, deltaR: 45, deltaG: 3, pureza: 50, limiar: 190,
              baselineState: "FROZEN", triggerRule: "RED", rejectReason: null
            }, 15000);

            const csv = eng.exportCsv();
            assert.ok(csv.startsWith("timestamp_ms,r,deltaR,deltaG,pureza,limiar,baselineState,eventType,eventReason"));
            assert.ok(csv.includes("# --- DIAGNOSTICO FASE 0 ---"));
            assert.ok(csv.includes("aeLock=AE:LOCKED"));
            assert.ok(csv.includes("# frame_budget_ms,drawMs,"));
            assert.ok(csv.includes("# frame_budget_ms,chronoUiMs,"));
            assert.ok(csv.includes("# video_frames,presented=100,dropped=5,"));
            assert.ok(csv.includes("BLK:SHIFT=1,BLK:SHIFT_per_min=1"));
            assert.ok(csv.includes("BLK:COOL=1,BLK:COOL_per_min=1"));
            assert.ok(csv.includes("# perf_flags,"));

            const parsed = JSON.parse(eng.exportJson());
            assert.strictEqual(parsed.diagnostics.camera.aeLock, "LOCKED");
            assert.strictEqual(parsed.diagnostics.events.hitsPerMin, 6);

            console.log(JSON.stringify({ ok: true, drawP95: stats.frameBudget.drawMs.p95 }));
            """,
            {"fase0Block": fase0_block, "plotter": str(plotter_path)},
        )
        self.assertTrue(res["ok"])

    def test_ballistics_tick_chrono_reporta_chrono_ui_ms(self):
        ballistics_src = BALLISTICS_JS.read_text(encoding="utf-8")
        self.assertIn("recordPerfMetric('chronoUiMs'", ballistics_src)
        self.assertIn("analyticsState.lastChronoUiMs", ballistics_src)

    def test_rvfc_registra_dropped_frames_via_presented_frames(self):
        app_src = APP_JS.read_text(encoding="utf-8")
        loop_src = extract_js_function(app_src, "startVideoCaptureLoop")
        self.assertIn("metadata.presentedFrames", loop_src)
        self.assertIn("droppedTotal", loop_src)


if __name__ == "__main__":
    unittest.main()
