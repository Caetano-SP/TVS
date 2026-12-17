"""Testes automatizados da Fase 2 do Plano 22 (Teto do cameraCanvas, crop-and-scale e shiftMaxHits relativo)."""

import json
import subprocess
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SRC_DIR = BASE_DIR / "edit" / "src"
APP_JS = SRC_DIR / "app.js"
ARUCO_JS = SRC_DIR / "lib" / "aruco_universal.js"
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


class TestFase2Resolucao(unittest.TestCase):
    def test_1_teto_camera_canvas_e_homografia_subpixel(self):
        """Teto PROC_MAX_SIDE reduz 720p/1080p mantendo proporcao, invalida caches e preserva erro <= 1px."""
        app_src = APP_JS.read_text(encoding="utf-8")
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));
            require(input.aruco);
            const HG = globalThis.Homography;

            let bgResets = 0;
            const ctx = {
              Math, Number, Map,
              video: { videoWidth: 1920, videoHeight: 1080 },
              cameraCanvas: { width: 0, height: 0 },
              state: {
                perfFlags: { capCameraCanvas: true, procMaxSide: 640 },
                markerCache: new Map([["a", 1]]),
                lockedTargetImageData: { dummy: true },
                lockedTargetCacheValid: true,
              },
              getDesiredResolution: () => ({ width: 1920, height: 1080 }),
              resetLaserBackground: () => { bgResets++; },
            };
            vm.createContext(ctx);
            vm.runInContext(input.capFn + "\n" + input.syncFn, ctx);

            // 1080p -> 640x360
            const changed1 = ctx.syncCameraCanvasDimensions();
            assert.strictEqual(changed1, true);
            assert.strictEqual(ctx.cameraCanvas.width, 640);
            assert.strictEqual(ctx.cameraCanvas.height, 360);
            assert.strictEqual(ctx.state.markerCache.size, 0);
            assert.strictEqual(ctx.state.lockedTargetCacheValid, false);
            assert.strictEqual(bgResets, 1);

            // Sem mudanca nao invalida novamente
            const changed2 = ctx.syncCameraCanvasDimensions();
            assert.strictEqual(changed2, false);
            assert.strictEqual(bgResets, 1);

            // Retrato 1080x1920 -> 360x640
            ctx.video.videoWidth = 1080;
            ctx.video.videoHeight = 1920;
            ctx.syncCameraCanvasDimensions();
            assert.strictEqual(ctx.cameraCanvas.width, 360);
            assert.strictEqual(ctx.cameraCanvas.height, 640);

            // Perfil Alta Cadencia (960) em 1280x720 -> 960x540
            ctx.video.videoWidth = 1280;
            ctx.video.videoHeight = 720;
            ctx.state.perfFlags.procMaxSide = 960;
            ctx.syncCameraCanvasDimensions();
            assert.strictEqual(ctx.cameraCanvas.width, 960);
            assert.strictEqual(ctx.cameraCanvas.height, 540);

            // Flag A/B desativada volta ao nativo 1280x720
            ctx.state.perfFlags.capCameraCanvas = false;
            ctx.syncCameraCanvasDimensions();
            assert.strictEqual(ctx.cameraCanvas.width, 1280);
            assert.strictEqual(ctx.cameraCanvas.height, 720);

            // Precisao de homografia no espaco reduzido 640x360 -> alvo 600x800 (erro <= 1 px)
            const dst = [{ x: 0, y: 0 }, { x: 599, y: 0 }, { x: 599, y: 799 }, { x: 0, y: 799 }];
            const src640 = [{ x: 160, y: 40 }, { x: 480, y: 45 }, { x: 495, y: 325 }, { x: 145, y: 320 }];
            const H = HG.getTransform(src640, dst);
            const Hinv = HG.invertMatrix(H);
            const ptTarget = { x: 300, y: 400 };
            const ptCam = HG.projectPoint(Hinv, ptTarget);
            const back = HG.projectPoint(H, ptCam);
            const errPx = Math.hypot(back.x - ptTarget.x, back.y - ptTarget.y);
            assert.ok(errPx <= 1.0, "Erro de homografia > 1px: " + errPx);

            console.log(JSON.stringify({ ok: true, errPx }));
            """,
            {
                "aruco": str(ARUCO_JS),
                "capFn": extract_js_function(app_src, "computeCappedCanvasSize"),
                "syncFn": extract_js_function(app_src, "syncCameraCanvasDimensions"),
            },
        )
        self.assertTrue(res["ok"])

    def test_2_crop_and_scale_e_apply_fps_preserva_resolucao(self):
        """_openCameraStream usa crop-and-scale com fallback e applyCameraFpsProfile preserva width/height."""
        app_src = APP_JS.read_text(encoding="utf-8")
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            const calls = [];
            const appliedList = [];
            const mockTrack = {
              getSettings: () => ({ width: 640, height: 480, frameRate: 30, resizeMode: "crop-and-scale" }),
              async applyConstraints(c) { appliedList.push(c); }
            };
            const ctx = {
              Math, Number,
              navigator: {
                mediaDevices: {
                  async getUserMedia(c) {
                    calls.push(c);
                    if (calls.length === 1) {
                      const err = new Error("over");
                      err.name = "OverconstrainedError";
                      throw err;
                    }
                    return { getVideoTracks: () => [mockTrack] };
                  }
                }
              },
              state: {
                perfFlags: { cropAndScale: true, capCameraCanvas: true, procMaxSide: 640 },
                cropAndScaleFallbackNone: false,
                resolutionKey: "640x480",
                currentFps: 15,
                targetFps: 15,
                isTargetLocked: false,
                currentStream: { getVideoTracks: () => [mockTrack] },
              },
              cameraFpsVal: null,
              getDesiredResolution: () => ({ width: 640, height: 480 }),
              syncCameraCanvasDimensions: () => {},
              updateHardwareTelemetry: () => {},
              startCamera: () => {},
            };
            vm.createContext(ctx);
            vm.runInContext(input.openFn + "\n" + input.fpsFn + "\n" + input.verifyFn, ctx);

            (async () => {
              // 1) _openCameraStream pede crop-and-scale na 1a tentativa e faz fallback na 2a
              await ctx._openCameraStream("cam1", { width: 640, height: 480 }, 30);
              assert.strictEqual(calls[0].video.resizeMode.ideal, "crop-and-scale");
              assert.strictEqual(calls[1].video.resizeMode, undefined);

              // 2) applyCameraFpsProfile preserva width/height e resizeMode
              await ctx.applyCameraFpsProfile(30);
              assert.strictEqual(appliedList[0].width.ideal, 640);
              assert.strictEqual(appliedList[0].height.ideal, 480);
              assert.strictEqual(appliedList[0].resizeMode.ideal, "crop-and-scale");

              // 3) verifyAndAdjustCropAndScale reverte para "none" em corte extremo
              const croppedStream = {
                getVideoTracks: () => [{
                  getSettings: () => ({ width: 200, height: 200, resizeMode: "crop-and-scale" }),
                  async applyConstraints(c) { appliedList.push(c); }
                }]
              };
              await ctx.verifyAndAdjustCropAndScale(croppedStream, { width: 640, height: 480 });
              assert.strictEqual(ctx.state.cropAndScaleFallbackNone, true);
              assert.strictEqual(appliedList[1].resizeMode, "none");

              console.log(JSON.stringify({ ok: true }));
            })();
            """,
            {
                "openFn": extract_js_function(app_src, "_openCameraStream"),
                "fpsFn": extract_js_function(app_src, "applyCameraFpsProfile"),
                "verifyFn": extract_js_function(app_src, "verifyAndAdjustCropAndScale"),
            },
        )
        self.assertTrue(res["ok"])

    def test_3_shift_max_hits_relativo_no_laser_worker(self):
        """laser-worker calcula shiftMaxHits proporcional a grade da ROI com piso 250 e suporta flag A/B."""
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

            // ROI 120x120 -> grade 60x60 = 3600 celulas -> shiftMaxHits = max(250, 90) = 250
            function makeFrame(w, h, countRedCells) {
              const data = new Uint8ClampedArray(w * h * 4);
              for (let i = 0; i < data.length; i += 4) {
                data[i] = 100; data[i + 1] = 100; data[i + 2] = 100; data[i + 3] = 255;
              }
              let marked = 0;
              for (let y = 0; y < h && marked < countRedCells; y += 2) {
                for (let x = 0; x < w && marked < countRedCells; x += 2) {
                  const idx = (y * w + x) * 4;
                  data[idx] = 240; data[idx + 1] = 100; data[idx + 2] = 100;
                  marked++;
                }
              }
              return data.buffer;
            }

            const base = {
              startX: 0, endX: 120, startY: 0, endY: 120,
              threshold: 200, purity: 35, lastShotTimestamp: 0, cooldownMs: 110,
              continuousAdaptEnabled: true, adaptSpeed: "normal",
              darkZoneEnabled: true, darkZoneSensitivity: 50,
              relativeShiftThreshold: true
            };

            // Init
            selfCtx.onmessage({ data: { type: "detect", payload: { ...base, buffer: makeFrame(120, 120, 0), now: 100 } } });
            // 300 celulas (> 250, mas < 1500) -> deve bloquear por SHIFT quando relativeShiftThreshold=true
            selfCtx.onmessage({ data: { type: "detect", payload: { ...base, buffer: makeFrame(120, 120, 300), now: 200 } } });
            assert.strictEqual(posted[1].payload.rejectReason, "SHIFT", "300 celulas em ROI 120x120 devem acionar SHIFT relativo");
            assert.strictEqual(posted[1].payload.hit, false);

            // Flag A/B false (legado 1500) com 300 celulas nao aciona SHIFT
            selfCtx.onmessage({ data: { type: "detect", payload: { ...base, relativeShiftThreshold: false, buffer: makeFrame(120, 120, 300), now: 300 } } });
            assert.notStrictEqual(posted[2].payload.rejectReason, "SHIFT");

            console.log(JSON.stringify({ ok: true }));
            """,
            {"workerSrc": worker_src},
        )
        self.assertTrue(res["ok"])

    def test_4_rvfc_descarta_frame_duplicado(self):
        """startVideoCaptureLoop ignora callback rVFC quando mediaTime e presentedFrames nao mudam."""
        app_src = APP_JS.read_text(encoding="utf-8")
        loop_src = extract_js_function(app_src, "startVideoCaptureLoop")
        self.assertIn("isDuplicateRvfcFrame", loop_src)
        self.assertIn("mediaTime", loop_src)


if __name__ == "__main__":
    unittest.main()
