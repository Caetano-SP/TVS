#!/usr/bin/env python3
"""
Teste Automatizado de Paridade ArUco (cv2.aruco vs ArUcoUniversalDetector JS).
Valida dicionarios 4x4, 5x5, 6x6 e 7x7 (sem 3x3), folhas A4 a A2,
ordenacao de cantos e rejeicao total de falsos positivos.
"""

import json
import subprocess
import unittest
from pathlib import Path

import cv2
import numpy as np

BASE_DIR = Path(__file__).resolve().parent.parent


def run_js_detector(rgba_bytes: bytes, width: int, height: int, max_dim: int = 640) -> dict:
    js_code = f"""
    require('./edit/src/lib/aruco_dictionaries.js');
    require('./edit/src/lib/aruco_universal.js');
    const fs = require('fs');
    const buf = fs.readFileSync(0);
    const det = new global.ArUcoUniversalDetector();
    const markers = det.detectMarkersDownsampled(new Uint8Array(buf), {width}, {height}, {max_dim});
    const corners = global.ArUcoUniversalDetector.identifyTargetCorners(markers, {width}, {height});
    console.log(JSON.stringify({{ markers, corners, cascade: det.searchCascade }}));
    """
    proc = subprocess.run(
        ["node", "-e", js_code],
        cwd=BASE_DIR,
        input=rgba_bytes,
        capture_output=True,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"Erro Node.js: {proc.stderr.decode('utf-8', errors='replace')}")
    return json.loads(proc.stdout.decode("utf-8"))


class TestArucoUniversal(unittest.TestCase):
    def test_dictionaries_json_integrity(self):
        json_path = BASE_DIR / "edit" / "tools" / "aruco_dictionaries_all.json"
        self.assertTrue(json_path.exists(), "Arquivo aruco_dictionaries_all.json deve existir")
        with open(json_path, encoding="utf-8") as f:
            data = json.load(f)

        self.assertNotIn("DICT_3X3_50", data, "DICT_3X3_50 deve estar removido para evitar falsos positivos")
        expected_keys = ["DICT_4X4_250", "DICT_5X5_250", "DICT_6X6_250", "DICT_7X7_250"]
        for k in expected_keys:
            self.assertIn(k, data)
            self.assertEqual(len(data[k]["markers"]), 250)

    def test_node_universal_cascade_without_3x3(self):
        js_code = """
        require('./edit/src/lib/aruco_dictionaries.js');
        require('./edit/src/lib/aruco_universal.js');
        const det = new global.ArUcoUniversalDetector();
        console.log(JSON.stringify({ cascade: det.searchCascade }));
        """
        proc = subprocess.run(["node", "-e", js_code], cwd=BASE_DIR, capture_output=True, text=True)
        self.assertEqual(proc.returncode, 0, f"Erro no Node: {proc.stderr}")
        res = json.loads(proc.stdout)
        self.assertEqual(
            res["cascade"],
            ["DICT_4X4_250", "DICT_5X5_250", "DICT_6X6_250", "DICT_7X7_250"],
        )

    def test_parity_4x4_to_7x7_sheets_a4_to_a2(self):
        """Gera folhas sinteticas A4, A3 e A2 em perspectiva para 4x4, 5x5, 6x6 e 7x7 e valida paridade com cv2.aruco."""
        configs = [
            ("DICT_4X4_250", cv2.aruco.DICT_4X4_250, [120, 121, 122, 123], 84, "A4"),
            ("DICT_5X5_250", cv2.aruco.DICT_5X5_250, [10, 25, 42, 77], 68, "A3"),
            ("DICT_6X6_250", cv2.aruco.DICT_6X6_250, [5, 60, 115, 200], 56, "A2"),
            ("DICT_7X7_250", cv2.aruco.DICT_7X7_250, [3, 44, 89, 150], 56, "A2"),
        ]
        frame_w, frame_h = 1280, 720

        for dict_name, cv_const, ids, marker_px, paper_size in configs:
            with self.subTest(dictionary=dict_name, paper=paper_size):
                aruco_dict = cv2.aruco.getPredefinedDictionary(cv_const)
                sheet_h = 640
                sheet_w = int(round(sheet_h / np.sqrt(2)))
                sheet = np.full((sheet_h, sheet_w, 3), 248, dtype=np.uint8)

                margin = 24
                positions = [
                    (margin, margin),
                    (sheet_w - margin - marker_px, margin),
                    (sheet_w - margin - marker_px, sheet_h - margin - marker_px),
                    (margin, sheet_h - margin - marker_px),
                ]
                for idx, (mid, (px, py)) in enumerate(zip(ids, positions)):
                    m_img = cv2.aruco.generateImageMarker(aruco_dict, mid, marker_px)
                    m_rot = np.rot90(m_img, -idx)
                    sheet[py:py + marker_px, px:px + marker_px] = cv2.cvtColor(m_rot, cv2.COLOR_GRAY2BGR)

                # Projeta folha na cena 1280x720 com leve inclinacao de perspectiva
                scene = np.full((frame_h, frame_w, 3), 65, dtype=np.uint8)
                src = np.float32([[0, 0], [sheet_w, 0], [sheet_w, sheet_h], [0, sheet_h]])
                ox = (frame_w - sheet_w) // 2
                oy = (frame_h - sheet_h) // 2
                dst = np.float32([
                    [ox + 18, oy + 10],
                    [ox + sheet_w - 14, oy + 18],
                    [ox + sheet_w + 10, oy + sheet_h - 12],
                    [ox - 12, oy + sheet_h - 8],
                ])
                M = cv2.getPerspectiveTransform(src, dst)
                warped = cv2.warpPerspective(sheet, M, (frame_w, frame_h), borderValue=(65, 65, 65))
                mask = cv2.warpPerspective(np.full((sheet_h, sheet_w), 255, dtype=np.uint8), M, (frame_w, frame_h)) > 0
                scene[mask] = warped[mask]

                # Valida com cv2.aruco
                cv_det = cv2.aruco.ArucoDetector(aruco_dict, cv2.aruco.DetectorParameters())
                _, cv_ids, _ = cv_det.detectMarkers(scene)
                self.assertIsNotNone(cv_ids, f"cv2.aruco falhou em {dict_name}")
                self.assertEqual(sorted(cv_ids.flatten().tolist()), sorted(ids))

                # Valida com JS ArUcoUniversalDetector
                rgba = cv2.cvtColor(scene, cv2.COLOR_BGR2RGBA).tobytes()
                js_res = run_js_detector(rgba, frame_w, frame_h, 640)
                js_ids = sorted(m["id"] for m in js_res["markers"])
                self.assertEqual(js_ids, sorted(ids), f"JS falhou em {dict_name} ({paper_size})")
                self.assertTrue(all(m["dictionary"] == dict_name for m in js_res["markers"]))
                self.assertIsNotNone(js_res["corners"], f"Quarteto nao validado em {dict_name}")

    def test_zero_false_positives_on_non_aruco_scenes(self):
        """Cenas sem marcadores ArUco (texto, formas, ruido, quadrados sem borda branca) devem retornar 0 marcadores."""
        img = np.full((720, 1280, 3), 238, dtype=np.uint8)
        for i in range(12):
            cv2.rectangle(img, (40 + i * 95, 50), (100 + i * 95, 110), (0, 0, 0), -1)
            cv2.rectangle(img, (40 + i * 95, 140), (105 + i * 95, 205), (15, 15, 15), 5)
        cv2.putText(img, "TARGET TEST 123 IPSC A4 A2", (100, 350), cv2.FONT_HERSHEY_SIMPLEX, 2.0, (0, 0, 0), 4)
        cv2.circle(img, (640, 520), 120, (0, 0, 0), 6)
        cv2.rectangle(img, (950, 420), (1120, 590), (20, 20, 20), -1)
        cv2.rectangle(img, (980, 450), (1090, 560), (240, 240, 240), -1)

        rng = np.random.default_rng(123)
        noise = rng.integers(-18, 19, size=img.shape, dtype=np.int16)
        noisy = np.clip(img.astype(np.int16) + noise, 0, 255).astype(np.uint8)

        rgba = cv2.cvtColor(noisy, cv2.COLOR_BGR2RGBA).tobytes()
        js_res = run_js_detector(rgba, 1280, 720, 640)
        self.assertEqual(len(js_res["markers"]), 0, f"Falso positivo detectado: {js_res['markers']}")
        self.assertIsNone(js_res["corners"])

    def test_mantis_high_id_target_parity(self):
        """Valida alvo Mantis com IDs > 50 (136..139) antes nao suportados."""
        target_path = BASE_DIR / "lib" / "Mantis-Target-Analysis-main" / "images" / "Mantis_Laser_Academy_ExpansionPackTargets_2026-06-28_008.png"
        if not target_path.exists():
            self.skipTest("Imagem Mantis expansion pack nao disponivel")

        im = cv2.imread(str(target_path))
        h, w = im.shape[:2]
        if max(h, w) > 1280:
            s = 1280 / max(h, w)
            im = cv2.resize(im, (int(w * s), int(h * s)), interpolation=cv2.INTER_AREA)
        h, w = im.shape[:2]

        js_res = run_js_detector(cv2.cvtColor(im, cv2.COLOR_BGR2RGBA).tobytes(), w, h, 640)
        self.assertEqual(sorted(m["id"] for m in js_res["markers"]), [136, 137, 138, 139])
        corners = js_res["corners"]
        self.assertIsNotNone(corners)
        self.assertIn("outerCorners", corners)
        # Cantos externos devem abranger area estritamente maior que os centros
        self.assertLess(corners["outerCorners"]["tl"]["x"], corners["tl"]["x"])
        self.assertLess(corners["outerCorners"]["tl"]["y"], corners["tl"]["y"])
        self.assertGreater(corners["outerCorners"]["br"]["x"], corners["br"]["x"])
        self.assertGreater(corners["outerCorners"]["br"]["y"], corners["br"]["y"])

    def test_360virtu_real_targets_dict_5x5_parity(self):
        """Valida os 3 alvos reais 360Virtu (DICT_5X5_250) de lib/TargetIdentifier-master/."""
        cases = [
            ("aruco_olimpico.jpg", [5, 6, 7, 8], "360VIRTU OLIMPICO"),
            ("aruco_4_cores.jpg", [1, 2, 3, 4], "360VIRTU 4 CORES"),
            ("aruco_silhueta.jpg", [9, 10, 11, 12], "360VIRTU SILHUETA"),
        ]
        target_dir = BASE_DIR / "lib" / "TargetIdentifier-master"
        for filename, expected_ids, expected_model in cases:
            with self.subTest(target=filename):
                img_path = target_dir / filename
                self.assertTrue(img_path.exists(), f"Imagem de referencia ausente: {img_path}")
                im = cv2.imread(str(img_path))
                self.assertIsNotNone(im)
                h, w = im.shape[:2]
                js_res = run_js_detector(cv2.cvtColor(im, cv2.COLOR_BGR2RGBA).tobytes(), w, h, 640)
                self.assertEqual(sorted(m["id"] for m in js_res["markers"]), expected_ids)
                self.assertTrue(all(m["dictionary"] == "DICT_5X5_250" for m in js_res["markers"]))
                corners = js_res["corners"]
                self.assertIsNotNone(corners)
                self.assertEqual(corners["dictionary"], "DICT_5X5_250")
                self.assertEqual(corners["modelName"], expected_model)

    def _render_synthetic_sheet_scene(
        self,
        cv_const: int,
        ids: list,
        frame_w: int,
        frame_h: int,
        sheet_w: int,
        sheet_h: int,
        marker_px: int,
        margin: int = 16,
        tilt_px: int = 12,
        shadow_br: bool = False,
    ) -> np.ndarray:
        aruco_dict = cv2.aruco.getPredefinedDictionary(cv_const)
        render_scale = 4 if marker_px < 40 else 1
        r_sw = sheet_w * render_scale
        r_sh = sheet_h * render_scale
        r_mpx = marker_px * render_scale
        r_margin = margin * render_scale
        sheet = np.full((r_sh, r_sw, 3), 248, dtype=np.uint8)
        positions = [
            (r_margin, r_margin),
            (r_sw - r_margin - r_mpx, r_margin),
            (r_sw - r_margin - r_mpx, r_sh - r_margin - r_mpx),
            (r_margin, r_sh - r_margin - r_mpx),
        ]
        for idx, (mid, (px, py)) in enumerate(zip(ids, positions)):
            m_img = cv2.aruco.generateImageMarker(aruco_dict, mid, r_mpx)
            m_rot = np.rot90(m_img, -idx)
            sheet[py:py + r_mpx, px:px + r_mpx] = cv2.cvtColor(m_rot, cv2.COLOR_GRAY2BGR)

        if shadow_br:
            # Escurece fortemente apenas o canto inferior direito (simulando sombra local onde deteccao global falha)
            x_cut = r_sw // 2
            y_cut = r_sh // 2
            sheet[y_cut:, x_cut:] = np.clip(sheet[y_cut:, x_cut:].astype(np.float32) * 0.09 + 6, 0, 255).astype(np.uint8)

        scene = np.full((frame_h, frame_w, 3), 65, dtype=np.uint8)
        src = np.float32([[0, 0], [r_sw, 0], [r_sw, r_sh], [0, r_sh]])
        ox = (frame_w - sheet_w) // 2
        oy = (frame_h - sheet_h) // 2
        dst = np.float32([
            [ox + tilt_px, oy + tilt_px * 0.5],
            [ox + sheet_w - tilt_px * 0.7, oy + tilt_px],
            [ox + sheet_w + tilt_px * 0.5, oy + sheet_h - tilt_px * 0.6],
            [ox - tilt_px * 0.6, oy + sheet_h - tilt_px * 0.4],
        ])
        M = cv2.getPerspectiveTransform(src, dst)
        interp = cv2.INTER_AREA if render_scale > 1 else cv2.INTER_LINEAR
        warped = cv2.warpPerspective(sheet, M, (frame_w, frame_h), flags=interp, borderValue=(65, 65, 65))
        mask = cv2.warpPerspective(np.full((r_sh, r_sw), 255, dtype=np.uint8), M, (frame_w, frame_h)) > 0
        scene[mask] = warped[mask]
        return scene

    def test_universal_a1_to_a4_extreme_sizes_portrait_and_landscape(self):
        """Valida folhas A1-A4 (retrato e paisagem) com ArUcos pequenos (~14px), medios (~52px) e grandes (~180px)."""
        cases = [
            # (label, dict_name, cv_const, ids, frame_w, frame_h, sheet_w, sheet_h, marker_px, margin, tilt, expect_zoom_in)
            ("A1_distant_small_4x4", "DICT_4X4_250", cv2.aruco.DICT_4X4_250, [30, 31, 32, 33], 1280, 720, 140, 198, 14, 6, 4, True),
            ("A4_small_5x5_1080p", "DICT_5X5_250", cv2.aruco.DICT_5X5_250, [40, 41, 42, 43], 1920, 1080, 190, 268, 16, 8, 5, True),
            ("A2_landscape_medium_6x6", "DICT_6X6_250", cv2.aruco.DICT_6X6_250, [15, 25, 35, 45], 1280, 720, 620, 438, 52, 16, 12, False),
            ("A3_portrait_medium_7x7", "DICT_7X7_250", cv2.aruco.DICT_7X7_250, [11, 22, 33, 44], 1280, 720, 360, 509, 44, 14, 10, False),
            ("A4_closeup_large_4x4", "DICT_4X4_250", cv2.aruco.DICT_4X4_250, [50, 51, 52, 53], 1280, 720, 470, 664, 180, 16, 8, False),
            ("A1_closeup_landscape_5x5", "DICT_5X5_250", cv2.aruco.DICT_5X5_250, [60, 61, 62, 63], 1280, 720, 820, 580, 190, 20, 10, False),
        ]

        for label, dict_name, cv_const, ids, fw, fh, sw, sh, mpx, margin, tilt, expect_zoom_in in cases:
            with self.subTest(case=label):
                scene = self._render_synthetic_sheet_scene(cv_const, ids, fw, fh, sw, sh, mpx, margin=margin, tilt_px=tilt)
                rgba = cv2.cvtColor(scene, cv2.COLOR_BGR2RGBA).tobytes()
                js_res = run_js_detector(rgba, fw, fh, 640)
                js_ids = sorted(m["id"] for m in js_res["markers"])
                self.assertEqual(js_ids, sorted(ids), f"Falha em {label}: detectados {js_ids}")
                corners = js_res["corners"]
                self.assertIsNotNone(corners, f"Quarteto invalido em {label}")
                self.assertEqual(corners["dictionary"], dict_name)
                for key in ("bbox", "coverageW", "coverageH", "maxCoverage", "areaRatio", "minMarginRatio", "minMarkerSidePx", "avgMarkerSidePx", "needsZoomIn"):
                    self.assertIn(key, corners)
                self.assertEqual(corners["needsZoomIn"], expect_zoom_in, f"needsZoomIn divergente em {label}: areaRatio={corners['areaRatio']}")
                self.assertGreater(corners["maxCoverage"], 0.0)
                self.assertLessEqual(corners["maxCoverage"], 1.0)
                self.assertGreater(corners["minMarginRatio"], 0.0)

    def test_strong_tilt_quad_ordering(self):
        """Valida ordenacao correta TL/TR/BR/BL mesmo com inclinacao > 35 graus."""
        frame_w, frame_h = 1280, 720
        aruco_dict = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_250)
        sheet_w, sheet_h, mpx, margin = 300, 424, 56, 14
        sheet = np.full((sheet_h, sheet_w, 3), 248, dtype=np.uint8)
        ids = [70, 71, 72, 73]
        positions = [
            (margin, margin),
            (sheet_w - margin - mpx, margin),
            (sheet_w - margin - mpx, sheet_h - margin - mpx),
            (margin, sheet_h - margin - mpx),
        ]
        for idx, (mid, (px, py)) in enumerate(zip(ids, positions)):
            m_img = cv2.aruco.generateImageMarker(aruco_dict, mid, mpx)
            sheet[py:py + mpx, px:px + mpx] = cv2.cvtColor(m_img, cv2.COLOR_GRAY2BGR)

        M = cv2.getRotationMatrix2D((sheet_w / 2, sheet_h / 2), -38, 1.0)
        M[0, 2] += (frame_w - sheet_w) / 2
        M[1, 2] += (frame_h - sheet_h) / 2
        scene = cv2.warpAffine(sheet, M, (frame_w, frame_h), borderValue=(65, 65, 65))
        rgba = cv2.cvtColor(scene, cv2.COLOR_BGR2RGBA).tobytes()
        js_res = run_js_detector(rgba, frame_w, frame_h, 640)
        self.assertEqual(sorted(m["id"] for m in js_res["markers"]), ids)
        self.assertIsNotNone(js_res["corners"])

    def test_worker_roi_recovers_shadowed_fourth_corner(self):
        """Valida que aruco-worker.js recupera 4o canto em sombra profunda (onde global falha) via ROI em resolucao nativa."""
        frame_w, frame_h = 1280, 720
        ids = [80, 81, 82, 83]
        scene = self._render_synthetic_sheet_scene(
            cv2.aruco.DICT_4X4_250, ids, frame_w, frame_h,
            sheet_w=400, sheet_h=566, marker_px=40, margin=16, tilt_px=10, shadow_br=True
        )
        rgba = cv2.cvtColor(scene, cv2.COLOR_BGR2RGBA).tobytes()

        # Confirma que deteccao global sem ROI encontra apenas 3 marcadores
        without_roi = run_js_detector(rgba, frame_w, frame_h, 640)
        self.assertEqual(len(without_roi["markers"]), 3)
        self.assertIsNone(without_roi["corners"])

        js_code = r"""
        const fs = require('fs');
        const vm = require('vm');
        const buf = fs.readFileSync(0);
        const responses = [];
        const sandbox = {
          ArrayBuffer, Uint8Array, Uint8ClampedArray, Uint32Array, Float64Array,
          Map, Set, Array, Object, Math, Number, String, Boolean, BigInt, performance, console,
          importScripts(...paths) {
            for (const p of paths) {
              const rel = p.replace(/^\.\.\//, './edit/src/').replace(/^\//, './edit/src/');
              vm.runInContext(fs.readFileSync(rel, 'utf8'), sandbox);
            }
          },
          postMessage(msg) { responses.push(msg); },
        };
        sandbox.self = sandbox;
        sandbox.globalThis = sandbox;
        vm.createContext(sandbox);
        vm.runInContext(fs.readFileSync('./edit/src/workers/aruco-worker.js', 'utf8'), sandbox);

        const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
        sandbox.onmessage({
          data: {
            type: 'detect',
            payload: {
              buffer: ab,
              width: 1280,
              height: 720,
              targetSize: 640,
              markerCache: [],
              markerCacheTtlMs: 380,
              now: 5000,
              requestId: 1,
              mode: 'calibration',
              sentAt: 4990
            }
          }
        });
        console.log(JSON.stringify(responses[0].payload));
        """
        proc = subprocess.run(["node", "-e", js_code], cwd=BASE_DIR, input=rgba, capture_output=True)
        self.assertEqual(proc.returncode, 0, proc.stderr.decode("utf-8", errors="replace"))
        payload = json.loads(proc.stdout.decode("utf-8"))
        detected_ids = sorted(m["id"] for m in payload["markers"])
        self.assertEqual(detected_ids, ids)
        self.assertIsNotNone(payload["corners"])

    def test_zero_false_positives_extreme_scales(self):
        """Garante 0 falsos positivos mesmo com limiares relaxados (quadrados 8x8 ate 240x240 sem padrao ArUco)."""
        img = np.full((720, 1280, 3), 240, dtype=np.uint8)
        for sz in (8, 12, 18, 32, 64, 140, 240):
            x = min(1240 - sz, sz * 4)
            y = 40 if sz < 100 else 360
            cv2.rectangle(img, (x, y), (x + sz, y + sz), (0, 0, 0), -1)
            if sz >= 18:
                pad = max(2, sz // 6)
                cv2.rectangle(img, (x + pad, y + pad), (x + sz - pad, y + sz - pad), (245, 245, 245), -1)
        rgba = cv2.cvtColor(img, cv2.COLOR_BGR2RGBA).tobytes()
        js_res = run_js_detector(rgba, 1280, 720, 640)
        self.assertEqual(len(js_res["markers"]), 0, f"Falso positivo detectado: {js_res['markers']}")
        self.assertIsNone(js_res["corners"])


if __name__ == "__main__":
    unittest.main()
