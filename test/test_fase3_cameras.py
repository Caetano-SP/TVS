"""Testes automatizados da Fase 3 do Plano 22 (Trava ISP segura, EMA por dt, CONT>=4, perfil AE:AUTO e IMU com confirmacao)."""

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


class TestFase3Cameras(unittest.TestCase):
    def test_1_trava_segura_isp_com_verificacao_e_reversao(self):
        """applyCameraHardwareLock trava com exposureTime/iso atuais mesmo com dimming=0 e reverte se luminancia divergir >12."""
        app_src = APP_JS.read_text(encoding="utf-8")
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            let lumaValue = 130;
            let applied = [];
            let curMode = "continuous";
            let bgResets = 0;
            let lastAeState = null;

            const mockTrack = {
              getCapabilities: () => ({
                focusMode: ["continuous", "manual"],
                whiteBalanceMode: ["continuous", "manual"],
                exposureMode: ["continuous", "manual"],
              }),
              getSettings: () => ({
                exposureMode: curMode,
                exposureTime: 120,
                iso: 200,
                colorTemperature: 4500,
                focusDistance: 1.5,
              }),
              async applyConstraints(c) {
                applied.push(c);
                const adv = c && c.advanced && c.advanced[0];
                if (adv && adv.exposureMode) curMode = adv.exposureMode;
              }
            };

            const ctx = {
              Math, Number, Object, Array, Promise,
              setTimeout: (fn) => { fn(); return 1; },
              clearTimeout: () => {},
              video: { readyState: 0 },
              state: {
                isTargetLocked: true,
                exposureDimming: 0,
                perfFlags: { safeIspLock: true },
                ispVerifyTimerId: null,
                currentStream: { getVideoTracks: () => [mockTrack] },
              },
              measureRoiMeanLuminance: () => lumaValue,
              applyHardwareExposure: async () => {},
              updateCameraCapabilitiesSnapshot: (_s, locked) => { lastAeState = locked ? "LOCKED" : "AUTO"; },
              resetLaserBackground: () => { bgResets++; },
            };
            vm.createContext(ctx);
            vm.runInContext(input.lockFn, ctx);

            (async () => {
              // 1) Trava com dimming=0, exposureTime presente e luminancia estavel -> LOCKED
              await ctx.applyCameraHardwareLock(true);
              assert.strictEqual(applied[0].advanced[0].exposureMode, "manual");
              assert.strictEqual(applied[0].advanced[0].exposureTime, 120);
              assert.strictEqual(applied[0].advanced[0].iso, 200);
              assert.strictEqual(applied[0].advanced[0].colorTemperature, 4500);
              assert.strictEqual(applied[0].advanced[0].focusDistance, 1.5);
              assert.strictEqual(lastAeState, "LOCKED");

              // 2) Se luminancia divergir > 12 niveis apos trava -> reverte para continuous e AE:AUTO
              applied = [];
              curMode = "continuous";
              let callNo = 0;
              ctx.measureRoiMeanLuminance = () => (++callNo === 1 ? 130 : 170);
              await ctx.applyCameraHardwareLock(true);
              assert.strictEqual(lastAeState, "AUTO");
              assert.strictEqual(applied[applied.length - 1].advanced[0].exposureMode, "continuous");

              // 3) Se track nao expoe exposureTime -> nunca envia exposureMode: "manual"
              applied = [];
              curMode = "continuous";
              mockTrack.getSettings = () => ({ exposureMode: "continuous" });
              ctx.measureRoiMeanLuminance = () => 130;
              await ctx.applyCameraHardwareLock(true);
              assert.strictEqual(applied[0].advanced[0].exposureMode, undefined);
              assert.strictEqual(lastAeState, "AUTO");

              console.log(JSON.stringify({ ok: true, bgResets }));
            })();
            """,
            {"lockFn": extract_js_function(app_src, "applyCameraHardwareLock")},
        )
        self.assertTrue(res["ok"])

    def test_2_ema_por_dt_equivalente_15fps_e_cont_robusto_fps_baixo(self):
        """alpha(dt) reproduz constantes a 15 FPS, adapta independente de 10/30 FPS e CONT exige >= 4 frames."""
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
              postMessage(msg) { posted.push(msg.payload); },
              onmessage: null,
            };
            selfCtx.self = selfCtx;
            vm.createContext(selfCtx);
            vm.runInContext(input.workerSrc, selfCtx);

            // Confere valores de alphaFromDt a 15 FPS (dt = 66.6667 ms)
            const aNorm = selfCtx.alphaFromDt(66.6667, 335);
            const aHalo = selfCtx.alphaFromDt(66.6667, 1300);
            const aCont = selfCtx.alphaFromDt(66.6667, 96);
            const aAcc = selfCtx.alphaFromDt(66.6667, 111);
            assert.ok(Math.abs(aNorm - 0.18) < 0.005);
            assert.ok(Math.abs(aHalo - 0.05) < 0.002);
            assert.ok(Math.abs(aCont - 0.50) < 0.005);
            assert.ok(Math.abs(aAcc - 0.45) < 0.005);

            const W = 120, H = 120;
            function makeFrame(r, g, b, spot) {
              const data = new Uint8ClampedArray(W * H * 4);
              for (let i = 0; i < data.length; i += 4) {
                data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
              }
              if (spot) {
                for (let dy = -2; dy <= 2; dy++) {
                  for (let dx = -2; dx <= 2; dx++) {
                    const idx = ((spot.y + dy) * W + (spot.x + dx)) * 4;
                    data[idx] = spot.r; data[idx + 1] = spot.g; data[idx + 2] = spot.b;
                  }
                }
              }
              return data.buffer;
            }

            // Simula 10 FPS (dt=100ms): 3 frames continuos somam 250ms (>220ms) mas < 4 frames -> NAO pode dar CONT antes do 4o
            const base = {
              startX: 0, endX: W, startY: 0, endY: H,
              threshold: 210, purity: 38, lastShotTimestamp: 0, cooldownMs: 110,
              dtNormalizedEma: true, aeAutoMode: false
            };
            selfCtx.onmessage({ data: { type: "detect", payload: { ...base, buffer: makeFrame(150, 150, 150), now: 1000, frameTs: 1000 } } });
            selfCtx.onmessage({ data: { type: "detect", payload: { ...base, buffer: makeFrame(150, 150, 150, { x: 60, y: 60, r: 255, g: 40, b: 40 }), now: 1100, frameTs: 1100 } } });
            selfCtx.onmessage({ data: { type: "detect", payload: { ...base, lastShotTimestamp: 1100, buffer: makeFrame(150, 150, 150, { x: 60, y: 60, r: 255, g: 40, b: 40 }), now: 1200, frameTs: 1200 } } });
            selfCtx.onmessage({ data: { type: "detect", payload: { ...base, lastShotTimestamp: 1100, buffer: makeFrame(150, 150, 150, { x: 60, y: 60, r: 255, g: 40, b: 40 }), now: 1350, frameTs: 1350 } } });
            assert.notStrictEqual(posted[posted.length - 1].rejectReason, "CONT", "3o frame a 10 FPS nao deve disparar CONT");
            // 4o frame continuo -> ai sim aciona CONT
            selfCtx.onmessage({ data: { type: "detect", payload: { ...base, lastShotTimestamp: 1100, buffer: makeFrame(150, 150, 150, { x: 60, y: 60, r: 255, g: 40, b: 40 }), now: 1450, frameTs: 1450 } } });
            assert.strictEqual(posted[posted.length - 1].rejectReason, "CONT");

            console.log(JSON.stringify({ ok: true }));
            """,
            {"workerSrc": worker_src},
        )
        self.assertTrue(res["ok"])

    def test_3_perfil_ae_auto_reduz_blk_prop_sem_perder_tiros(self):
        """Perfil AE:AUTO reduz >=50% dos BLK:PROP sob flicker de ganho mantendo tiros reais 150-220ms e Dark Zone."""
        worker_src = WORKER_JS.read_text(encoding="utf-8")
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            function runScenario(aeAutoMode) {
              const posted = [];
              const selfCtx = {
                Array, ArrayBuffer, Uint8ClampedArray, Float32Array, Math, Number, String, Date, performance,
                postMessage(msg) { posted.push(msg.payload); },
                onmessage: null,
              };
              selfCtx.self = selfCtx;
              vm.createContext(selfCtx);
              vm.runInContext(input.workerSrc, selfCtx);

              const W = 120, H = 120;
              function makeBase(r, g, b, spot) {
                const data = new Uint8ClampedArray(W * H * 4);
                for (let i = 0; i < data.length; i += 4) {
                  data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
                }
                if (spot) {
                  for (let dy = -2; dy <= 2; dy++) {
                    for (let dx = -2; dx <= 2; dx++) {
                      const idx = ((spot.y + dy) * W + (spot.x + dx)) * 4;
                      data[idx] = spot.r; data[idx + 1] = spot.g; data[idx + 2] = spot.b;
                    }
                  }
                }
                return data.buffer;
              }

              const base = {
                startX: 0, endX: W, startY: 0, endY: H,
                threshold: 205, purity: 35, lastShotTimestamp: 0, cooldownMs: 110,
                dtNormalizedEma: true, aeAutoMode
              };

              // Inicializacao com cena media (150, 150, 150)
              selfCtx.onmessage({ data: { type: "detect", payload: { ...base, buffer: makeBase(150, 150, 150), now: 100, frameTs: 100 } } });
              // Oscilacao periodica de ganho/AE (+16/+15/+14 apos frames estaveis)
              let propBlocks = 0;
              let shiftBlocks = 0;
              let tCur = 100;
              for (let cycle = 0; cycle < 5; cycle++) {
                for (let s = 0; s < 3; s++) {
                  tCur += 67;
                  selfCtx.onmessage({
                    data: { type: "detect", payload: { ...base, buffer: makeBase(150, 150, 150), now: tCur, frameTs: tCur } }
                  });
                }
                tCur += 67;
                selfCtx.onmessage({
                  data: {
                    type: "detect",
                    payload: { ...base, buffer: makeBase(166, 165, 164, { x: 60, y: 60, r: 175, g: 170, b: 165 }), now: tCur, frameTs: tCur }
                  }
                });
                const last = posted[posted.length - 1];
                if (last.rejectReason === "PROP") propBlocks++;
                if (last.rejectReason === "SHIFT") shiftBlocks++;
              }

              // Cadencia real 160ms apos estabilizar
              const t0 = tCur + 200;
              selfCtx.onmessage({ data: { type: "detect", payload: { ...base, buffer: makeBase(150, 150, 150), now: t0, frameTs: t0 } } });
              selfCtx.onmessage({ data: { type: "detect", payload: { ...base, buffer: makeBase(150, 150, 150, { x: 40, y: 40, r: 255, g: 50, b: 50 }), now: t0 + 70, frameTs: t0 + 70 } } });
              const hit1 = posted[posted.length - 1].hit;
              selfCtx.onmessage({ data: { type: "detect", payload: { ...base, lastShotTimestamp: t0 + 70, buffer: makeBase(150, 150, 150), now: t0 + 140, frameTs: t0 + 140 } } });
              selfCtx.onmessage({ data: { type: "detect", payload: { ...base, lastShotTimestamp: t0 + 70, buffer: makeBase(150, 150, 150, { x: 40, y: 40, r: 255, g: 50, b: 50 }), now: t0 + 230, frameTs: t0 + 230 } } });
              const hit2 = posted[posted.length - 1].hit;

              return { propBlocks, shiftBlocks, hit1, hit2 };
            }

            const offRes = runScenario(false);
            const onRes = runScenario(true);
            const offTotal = offRes.propBlocks + offRes.shiftBlocks;
            const onTotal = onRes.propBlocks + onRes.shiftBlocks;
            assert.ok(offTotal >= 4, "Sem AE:AUTO deve gerar BLK:PROP/SHIFT sob flicker");
            assert.ok(onTotal <= offTotal * 0.5, "AE:AUTO deve reduzir >=50% dos BLK:PROP+SHIFT");
            assert.strictEqual(onRes.hit1, true);
            assert.strictEqual(onRes.hit2, true);

            console.log(JSON.stringify({ ok: true, offRes, onRes }));
            """,
            {"workerSrc": worker_src},
        )
        self.assertTrue(res["ok"])

    def test_4_imu_confirmacao_filtra_pico_unico_e_aceita_esbarrao(self):
        """imuConfirmFilter ignora 1 pico ruidoso, confirma >=2 amostras em <=80ms e reage imediato em >=2x."""
        app_src = APP_JS.read_text(encoding="utf-8")
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            let nowMs = 1000;
            let pauses = 0;
            const ctx = {
              Math, Number,
              performance: { now: () => nowMs },
              DEFAULT_IMU_CONFIG: { accelThreshold: 0.7, gyroThreshold: 6.0, orientThreshold: 1.5 },
              _imuThresholdsScratch: { accelLimit: 0.7, gyroLimit: 6.0, orientLimit: 1.5, accelStable: 0.315, gyroStable: 2.7 },
              triggerImuMicroTremorPause: () => { pauses++; },
              onCameraMotionOrDriftDetected: () => {},
              state: {
                imuMonitoringActive: true,
                imuHasData: false,
                isTargetLocked: true,
                isAutoRecalibrating: false,
                perfFlags: { imuConfirmFilter: true },
                imuGravity: { x: 0, y: 0, z: 0, initialized: false },
                imuConfig: { accelThreshold: 0.7, gyroThreshold: 6.0, orientThreshold: 1.5 },
                imuMotionStreak: 0,
                imuFilteredAccel: 0,
                imuFilteredRot: 0,
                imuFilterInitialized: false,
                imuConfirmWindowStart: 0,
                imuConfirmHits: 0,
                imuStableSince: 0,
              }
            };
            vm.createContext(ctx);
            vm.runInContext(input.threshFn + "\n" + input.motionFn, ctx);

            // Estabiliza filtro perto de 0
            ctx.handleDeviceMotion({ acceleration: { x: 0, y: 0, z: 0 }, rotationRate: null });

            // 1) Pico isolado acima do limiar -> 1a amostra nao pausa
            nowMs = 1050;
            ctx.handleDeviceMotion({ acceleration: { x: 1.2, y: 0, z: 0 }, rotationRate: null });
            assert.strictEqual(pauses, 0, "1 amostra ruidosa isolada nao deve pausar");

            // 2) Amostras sustentadas acima do limiar em <= 80 ms -> confirma e pausa
            nowMs = 1200;
            ctx.handleDeviceMotion({ acceleration: { x: 1.2, y: 0, z: 0 }, rotationRate: null });
            nowMs = 1220;
            ctx.handleDeviceMotion({ acceleration: { x: 1.2, y: 0, z: 0 }, rotationRate: null });
            nowMs = 1240;
            ctx.handleDeviceMotion({ acceleration: { x: 1.2, y: 0, z: 0 }, rotationRate: null });
            assert.strictEqual(pauses, 1, "2+ amostras confirmadas em <=80ms devem confirmar micro-tremor");

            // 3) Esbarrao forte (>= 2x limiar = 1.4) dispara imediato
            nowMs = 2000;
            ctx.state.imuMotionStreak = 0;
            ctx.handleDeviceMotion({ acceleration: { x: 1.6, y: 0, z: 0 }, rotationRate: null });
            assert.strictEqual(pauses, 2, "Esbarrao >= 2x limiar deve disparar na primeira amostra");

            console.log(JSON.stringify({ ok: true }));
            """,
            {
                "threshFn": extract_js_function(app_src, "getImuThresholds"),
                "motionFn": extract_js_function(app_src, "handleDeviceMotion"),
            },
        )
        self.assertTrue(res["ok"])


if __name__ == "__main__":
    unittest.main()
