"""Testes automatizados da Fase 1 do Plano 22 (Ganhos Rapidos sem Impacto na Logica de Deteccao)."""

import json
import re
import subprocess
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SRC_DIR = BASE_DIR / "edit" / "src"
APP_JS = SRC_DIR / "app.js"
BALLISTICS_JS = SRC_DIR / "ballistics_echarts.js"
PLOTTER_JS = SRC_DIR / "laser_plotter.js"
PDF_JS = SRC_DIR / "exam_pdf_report.js"
INDEX_HTML = SRC_DIR / "index.html"
LASER_WORKER_JS = SRC_DIR / "workers" / "laser-worker.js"
ARUCO_WORKER_JS = SRC_DIR / "workers" / "aruco-worker.js"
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


class TestFase1Otimizacoes(unittest.TestCase):
    def test_1_tick_chrono_desacoplado_e_escrita_apenas_na_mudanca(self):
        """tickChrono deve atualizar apenas round-chrono (~10 Hz) e manter chronoUiMs <= 10% da linha de base."""
        ballistics_src = BALLISTICS_JS.read_text(encoding="utf-8")
        self.assertIn("function updateChronoOnlyUI()", ballistics_src)
        self.assertIn("function scheduleRoundKpisUpdate()", ballistics_src)

        tick_src = extract_js_function(ballistics_src, "tickChrono")
        self.assertIn("updateChronoOnlyUI()", tick_src)
        self.assertNotIn("updateRoundKpisUI()", tick_src)

        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            let domWrites = 0;
            let kpiLookups = 0;
            let nowMs = 1000;
            let rafQueue = [];

            const chronoEl = {
              _text: "",
              isConnected: true,
              set textContent(v) { domWrites++; this._text = v; },
              get textContent() { return this._text; },
              classList: { toggle() {} }
            };

            const sandbox = {
              Map, Set, Math, Number, String, Array, Object, JSON, Date,
              performance: { now: () => nowMs },
              requestAnimationFrame: (fn) => { rafQueue.push(fn); return rafQueue.length; },
              cancelAnimationFrame: () => {},
              setTimeout: () => 1,
              clearTimeout: () => {},
              document: {
                getElementById(id) {
                  if (id === "round-chrono") return chronoEl;
                  kpiLookups++;
                  return { innerText: "", textContent: "", style: {}, className: "", classList: { toggle() {}, add() {}, remove() {} } };
                },
                body: { classList: { contains: () => false } }
              },
              window: {
                perfRecords: [],
                recordPerfMetric(name, val) { this.perfRecords.push({ name, val }); }
              },
              localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
            };
            sandbox.window.window = sandbox.window;
            sandbox.globalThis = sandbox;
            vm.createContext(sandbox);
            vm.runInContext(input.src, sandbox);

            const TA = sandbox.TargetAnalytics || sandbox.window.TargetAnalytics;
            // Dispara tickChrono usando enrichAndRecordShot em rodada idle
            TA.resetAllRounds();
            kpiLookups = 0;
            domWrites = 0;
            nowMs = 2000;
            TA.enrichAndRecordShot({ id: 1, x: 300, y: 400, split: "0.20" }, [{ id: 1, x: 300, y: 400, split: "0.20" }], { nowMs: 2000 });
            const initialRafs = rafQueue.splice(0);
            for (const fn of initialRafs) fn(); // drena kpisDirty inicial
            kpiLookups = 0;
            domWrites = 0;

            const tBench0 = performance.now();
            for (let f = 1; f <= 120; f++) {
              nowMs = 2000 + f * 16.6667;
              const pending = rafQueue.splice(0);
              for (const fn of pending) fn();
            }
            const benchTotalMs = performance.now() - tBench0;
            const avgChronoUiMs = benchTotalMs / 120;

            assert.ok(domWrites <= 22, "Escrita em round-chrono deve ser ~10 Hz (<=22 em 2s), foi: " + domWrites);
            assert.strictEqual(kpiLookups, 0, "tickChrono nao deve consultar outros KPIs do DOM");
            assert.ok(avgChronoUiMs < 0.056, "chronoUiMs medio esperado <= 10% da linha de base (0.056ms), foi: " + avgChronoUiMs);

            console.log(JSON.stringify({ ok: true, domWrites, kpiLookups, avgChronoUiMs: +avgChronoUiMs.toFixed(4) }));
            """,
            {"src": ballistics_src},
        )
        self.assertTrue(res["ok"], res)

    def test_2_zero_copy_sem_recycled_buffer(self):
        """Workers e app.js nao devem mais usar copyIntoRecycledBuffer nem recycledBuffer."""
        app_src = APP_JS.read_text(encoding="utf-8")
        laser_src = LASER_WORKER_JS.read_text(encoding="utf-8")
        aruco_src = ARUCO_WORKER_JS.read_text(encoding="utf-8")
        self.assertNotIn("copyIntoRecycledBuffer", app_src)
        self.assertNotIn("recycledBuffer", laser_src)
        self.assertNotIn("recycledBuffer", aruco_src)

    def test_3_cache_gpu_alvo_retificado(self):
        """warpTargetView() deve usar drawImage(lockedTargetCanvas, 0, 0) apos captura inicial."""
        app_src = APP_JS.read_text(encoding="utf-8")
        warp_src = extract_js_function(app_src, "warpTargetView")
        self.assertIn("lockedTargetCanvas", warp_src)
        self.assertIn("targetCtx.drawImage(lockedTargetCanvas, 0, 0)", warp_src)

        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            let putCallsMain = 0;
            let putCallsCache = 0;
            let drawImageCalls = 0;
            const cacheCanvas = { width: 0, height: 0 };
            const cacheCtx = {
              putImageData() { putCallsCache++; }
            };
            const ctx = {
              Math, performance: { now: () => 1000 },
              Homography: { invertMatrix: () => [[1,0,0],[0,1,0],[0,0,1]] },
              window: {},
              video: { readyState: 0 },
              cameraCanvas: { width: 100, height: 100 },
              cameraCtx: { getImageData: () => ({ data: new Uint8ClampedArray(100 * 100 * 4) }) },
              lockedTargetCanvas: cacheCanvas,
              lockedTargetCtx: cacheCtx,
              targetCtx: {
                createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
                putImageData() { putCallsMain++; },
                drawImage(c, x, y) { assert.strictEqual(c, cacheCanvas); drawImageCalls++; }
              },
              state: {
                homographyMatrix: [[1,0,0],[0,1,0],[0,0,1]],
                targetWidth: 60, targetHeight: 80,
                lockedTargetImageData: null, lockedTargetCacheValid: false,
                isStreaming: false, targetCorners: null, shots: []
              },
              drawFallbackTarget() {}, drawCameraView() {}, drawBulletHole() {}
            };
            vm.createContext(ctx);
            vm.runInContext(input.warpSrc, ctx);

            ctx.warpTargetView(true);
            assert.strictEqual(putCallsCache, 1);
            assert.strictEqual(putCallsMain, 0);
            assert.strictEqual(drawImageCalls, 1);

            // 5 disparos subsequentes nao podem chamar putImageData nenhuma vez
            for (let i = 0; i < 5; i++) ctx.warpTargetView(false);
            assert.strictEqual(putCallsCache, 1);
            assert.strictEqual(putCallsMain, 0);
            assert.strictEqual(drawImageCalls, 6);

            console.log(JSON.stringify({ ok: true }));
            """,
            {"warpSrc": warp_src},
        )
        self.assertTrue(res["ok"])

    def test_4_serial_plotter_agrupado_dpr_15_zero_alloc_e_cabecalho(self):
        """LaserPlotter: DPR <= 1.5, linhas BLK/HIT em lote, sem snapshot novo por frame e cabecalho com FPS/Worker/AE."""
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            const LP = require(input.plotter);
            const eng = new LP.LaserPlotterEngine(240);
            eng.setDiagnosticsProvider(() => ({
              fps: { current: 15, target: 15, hardware: 15 },
              frameBudget: { laserWorkerMs: { avg: 1.2, samples: 10 } },
              camera: { aeLock: "LOCKED" }
            }));

            let strokeCalls = 0;
            const texts = [];
            const mockCtx = {
              save() {}, restore() {}, scale() {}, fillRect() {},
              beginPath() {}, moveTo() {}, lineTo() {},
              stroke() { strokeCalls++; },
              fillText(t) { texts.push(String(t)); },
              setLineDash() {},
            };
            const mockCanvas = { clientWidth: 640, clientHeight: 260, width: 640, height: 260, getContext: () => mockCtx };
            eng.setCanvas(mockCanvas);

            eng.pushTelemetry({ r: 150, deltaR: 15, deltaG: 14, pureza: 1, limiar: 190, rejectReason: "PROP" }, 1000);
            const refAfterFirst = eng.lastEvent;
            for (let i = 1; i <= 20; i++) {
              eng.pushTelemetry({
                r: 160, deltaR: 20, deltaG: 18, pureza: 2, limiar: 190,
                triggerRule: i === 20 ? "RED" : null,
                rejectReason: i % 2 === 0 && i < 20 ? "PROP" : null
              }, 1000 + i * 70);
            }
            assert.strictEqual(eng.lastEvent, refAfterFirst, "lastEvent deve reutilizar o mesmo objeto pre-alocado");

            strokeCalls = 0;
            texts.length = 0;
            eng.draw();
            // 5 ticks grade + 1 path BLK + 1 path HIT + 2 series ativas (r, deltaR) = 9 strokes (independente de 10 BLKs)
            assert.strictEqual(strokeCalls, 9, "BLK e HIT devem ser desenhados em lote (esperado 9 strokes), foi: " + strokeCalls);
            assert.ok(texts.some(t => t.includes("FPS 15") && t.includes("Worker 1.2ms") && t.includes("AE:LOCKED")), texts);

            console.log(JSON.stringify({ ok: true, strokeCalls }));
            """,
            {"plotter": str(PLOTTER_JS)},
        )
        self.assertTrue(res["ok"])

        plotter_src = PLOTTER_JS.read_text(encoding="utf-8")
        self.assertIn("Math.min(1.5, window.devicePixelRatio)", plotter_src)

    def test_5_render_shots_table_incremental_e_imu_zero_alloc(self):
        """renderShotsTable(shot) insere incrementalmente via insertAdjacentHTML e IMU reutiliza objetos."""
        app_src = APP_JS.read_text(encoding="utf-8")
        render_fn = extract_js_function(app_src, "renderShotsTable")
        self.assertIn("insertAdjacentHTML", render_fn)
        self.assertIn("shotsTableDirty", render_fn)

        motion_fn = extract_js_function(app_src, "handleDeviceMotion")
        orient_fn = extract_js_function(app_src, "handleDeviceOrientation")
        thresh_fn = extract_js_function(app_src, "getImuThresholds")
        self.assertNotIn("event.rotationRate || {}", motion_fn)
        self.assertNotIn("state.imuGravity = {", motion_fn)

        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            const ctx = {
              Math, Number, performance: { now: () => 1000 },
              DEFAULT_IMU_CONFIG: { accelThreshold: 0.7, gyroThreshold: 6.0, orientThreshold: 1.5 },
              _imuThresholdsScratch: { accelLimit: 0.7, gyroLimit: 6.0, orientLimit: 1.5, accelStable: 0.315, gyroStable: 2.7 },
              normalizeAngleDeltaDeg: (a, b) => Math.abs(a - b),
              triggerImuMicroTremorPause() {},
              onCameraMotionOrDriftDetected() {},
              state: {
                imuMonitoringActive: true,
                imuHasData: false,
                isTargetLocked: false,
                isAutoRecalibrating: false,
                imuGravity: { x: 0, y: 0, z: 0, initialized: false },
                imuLatestOrientation: null,
                imuAnchor: null,
                imuMotionStreak: 0,
                imuStableSince: 0,
                imuConfig: { accelThreshold: 0.7, gyroThreshold: 6.0, orientThreshold: 1.5 }
              }
            };
            vm.createContext(ctx);
            vm.runInContext(input.threshFn + "\n" + input.motionFn + "\n" + input.orientFn, ctx);

            const gravRef = ctx.state.imuGravity;
            ctx.handleDeviceMotion({ accelerationIncludingGravity: { x: 0.1, y: 0.2, z: 9.8 }, rotationRate: null });
            ctx.handleDeviceMotion({ accelerationIncludingGravity: { x: 0.15, y: 0.22, z: 9.81 }, rotationRate: { alpha: 0.1, beta: 0.2, gamma: 0.1 } });
            assert.strictEqual(ctx.state.imuGravity, gravRef, "imuGravity deve ser reutilizado sem realocar");

            ctx.handleDeviceOrientation({ alpha: 10, beta: 20, gamma: 5 });
            const orientRef = ctx.state.imuLatestOrientation;
            ctx.handleDeviceOrientation({ alpha: 11, beta: 21, gamma: 6 });
            assert.strictEqual(ctx.state.imuLatestOrientation, orientRef, "imuLatestOrientation deve ser reutilizado sem realocar");

            console.log(JSON.stringify({ ok: true }));
            """,
            {"threshFn": thresh_fn, "motionFn": motion_fn, "orientFn": orient_fn},
        )
        self.assertTrue(res["ok"])

    def test_6_boot_defer_e_lazyload_jspdf(self):
        """Scripts de boot devem usar defer em ordem e jsPDF deve estar inserido com defer antes de exam_pdf_report.js."""
        html = INDEX_HTML.read_text(encoding="utf-8")
        scripts = re.findall(r"<script\b[^>]*>", html)
        self.assertTrue(len(scripts) >= 8)
        for tag in scripts:
            self.assertIn("defer", tag, f"Script sem defer: {tag}")
        jspdf_pos = html.find('<script defer src="lib/jspdf.umd.min.js">')
        report_pos = html.find('<script defer src="exam_pdf_report.js">')
        self.assertNotEqual(jspdf_pos, -1, "jsPDF deve ser carregado diretamente com defer")
        self.assertNotEqual(report_pos, -1)
        self.assertLess(jspdf_pos, report_pos, "jsPDF deve vir antes de exam_pdf_report.js")
        self.assertIn('data-jspdf-src="lib/jspdf.umd.min.js"', html)

        pdf_src = PDF_JS.read_text(encoding="utf-8")
        self.assertIn("ensureJsPdfLoaded", pdf_src)


if __name__ == "__main__":
    unittest.main()
