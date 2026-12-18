#!/usr/bin/env python3
"""
Suíte de Diagnóstico Automatizado do Front-end (TARGETS_VIRTU)
==============================================================

Etapa 1 do plano `Regras/11_plano_diagnostico_e_melhoria_frontend.md`.

Audita `edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`,
`edit/src/ballistics_echarts.js` e os Web Workers em 5 frentes:

  1. Auditoria das Regras Proibitivas (`Regras/05_style_css.md` e `Regras/06_regras_de_visual.md`);
  2. Integridade DOM <-> JavaScript (IDs órfãos, módulos ocultos, painéis presos em `.sr-only`);
  3. Invariantes geométricas (resolução, espelhamento, zoom digital e homografia);
  4. Benchmark de frametime/alocação (`warpTargetView`) e ciclo de vida das rodadas;
  5. Contrato JSON Front-end <-> Back-end (`POST/GET /api/sessions`).

Convenção dos resultados
------------------------
* Testes normais: invariantes que DEVEM permanecer verdadeiras (guardas de regressão).
* Testes `@unittest.expectedFailure`: defeitos CONHECIDOS e documentados no diagnóstico
  (Seção 1 do plano), vinculados a uma Entrega da Seção 3. Hoje eles falham de propósito
  ("expected failure"). Quando a Entrega correspondente for implementada, o unittest
  acusará "unexpected success" (suíte vermelha) - sinal para remover o decorador e
  promover o teste a guarda de regressão.

Um relatório consolidado é gravado em `test/output/frontend_diagnostics_report.json`.

Execução:
    .venv/bin/python3 -m unittest test.test_frontend_diagnostics -v
    .venv/bin/python3 -m unittest discover -s test -v
"""

import http.client
import json
import re
import shutil
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from datetime import datetime
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SRC_DIR = BASE_DIR / "edit" / "src"
TOOLS_DIR = BASE_DIR / "edit" / "tools"
OUTPUT_DIR = BASE_DIR / "test" / "output"
REPORT_PATH = OUTPUT_DIR / "frontend_diagnostics_report.json"

INDEX_HTML = SRC_DIR / "index.html"
STYLE_CSS = SRC_DIR / "style.css"
APP_JS = SRC_DIR / "app.js"
BALLISTICS_JS = SRC_DIR / "ballistics_echarts.js"
ARUCO_JS = SRC_DIR / "lib" / "aruco_universal.js"
WORKER_FILES = [SRC_DIR / "workers" / "aruco-worker.js", SRC_DIR / "workers" / "laser-worker.js"]
UI_SOURCES = [INDEX_HTML, STYLE_CSS, APP_JS, BALLISTICS_JS, *WORKER_FILES]

sys.path.insert(0, str(TOOLS_DIR))
import servidor_dev  # noqa: E402

NODE_BIN = shutil.which("node")
requires_node = unittest.skipIf(NODE_BIN is None, "Node.js não encontrado no PATH")

# IDs referenciados no JS mas ausentes no DOM. Qualquer órfão NOVO quebra a suíte.
KNOWN_ORPHAN_IDS = set()

TARGET_W, TARGET_H = 600, 800
SUBPIXEL_TOLERANCE_PX = 1.5

REPORT = {
    "generated_at": None,
    "plan": "Regras/11_plano_diagnostico_e_melhoria_frontend.md",
    "sections": {},
}


def record(section: str, key: str, value) -> None:
    REPORT["sections"].setdefault(section, {})[key] = value


def tearDownModule():  # noqa: N802 (API do unittest)
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    REPORT["generated_at"] = datetime.now().isoformat(timespec="seconds")
    REPORT_PATH.write_text(json.dumps(REPORT, indent=2, ensure_ascii=False), encoding="utf-8")


# =====================================================================
# Utilitários de leitura / extração de código-fonte
# =====================================================================
_TEXT_CACHE: dict = {}


def read(path: Path) -> str:
    if path not in _TEXT_CACHE:
        _TEXT_CACHE[path] = path.read_text(encoding="utf-8")
    return _TEXT_CACHE[path]


def line_of(text: str, idx: int) -> int:
    return text.count("\n", 0, idx) + 1


def strip_css_comments(css: str) -> str:
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


def match_brace(src: str, open_idx: int, open_ch: str = "{", close_ch: str = "}") -> int:
    """Retorna o índice do delimitador que fecha `src[open_idx]`, ignorando strings e comentários."""
    depth = 0
    i = open_idx
    n = len(src)
    while i < n:
        c = src[i]
        if c in "'\"`":
            quote = c
            i += 1
            while i < n and src[i] != quote:
                if src[i] == "\\":
                    i += 1
                i += 1
        elif src.startswith("//", i):
            nl = src.find("\n", i)
            i = n if nl == -1 else nl
        elif src.startswith("/*", i):
            end = src.find("*/", i + 2)
            i = n if end == -1 else end + 1
        elif c == open_ch:
            depth += 1
        elif c == close_ch:
            depth -= 1
            if depth == 0:
                return i
        i += 1
    raise ValueError(f"Delimitador '{open_ch}' sem fechamento a partir de {open_idx}")


def extract_js_function(src: str, name: str) -> str:
    """Extrai o código-fonte completo de `function name(...) {...}` (ou `async function`)."""
    m = re.search(r"(?:async\s+)?function\s+%s\s*\(" % re.escape(name), src)
    if not m:
        raise AssertionError(f"Função '{name}' não encontrada")
    params_close = match_brace(src, m.end() - 1, "(", ")")
    body_open = src.index("{", params_close)
    return src[m.start(): match_brace(src, body_open) + 1]


def extract_listener(src: str, prefix: str) -> str:
    """Extrai `prefix (e) => { ... });` de um addEventListener de nível superior."""
    start = src.index(prefix)
    body_open = src.index("{", start)
    return src[start: match_brace(src, body_open) + 1] + ");"


def extract_css_block(css: str, header_regex: str) -> str:
    m = re.search(header_regex, css)
    if not m:
        return ""
    body_open = css.index("{", m.start())
    return css[body_open + 1: match_brace(css, body_open)]


def run_node(script: str, payload: dict) -> dict:
    """Executa `script` no Node.js recebendo `payload` (JSON) via stdin; retorna o JSON da última linha."""
    proc = subprocess.run(
        [NODE_BIN, "-e", script],
        cwd=BASE_DIR,
        input=json.dumps(payload),
        capture_output=True,
        text=True,
        timeout=120,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"Erro Node.js:\n{proc.stderr}")
    lines = [ln for ln in proc.stdout.strip().splitlines() if ln.strip()]
    return json.loads(lines[-1])


def html_ids(html: str) -> set:
    return set(re.findall(r'\bid\s*=\s*"([^"]+)"', html))


def js_referenced_ids(js: str) -> set:
    ids = set(re.findall(r"getElementById\(\s*['\"]([^'\"]+)['\"]\s*\)", js))
    ids |= set(re.findall(r"querySelector(?:All)?\(\s*['\"]#([A-Za-z0-9_-]+)", js))
    return ids


# =====================================================================
# 1. Auditoria das Regras Proibitivas (Regras/05 e Regras/06)
# =====================================================================
class TestVisualRulesAudit(unittest.TestCase):
    """Guardas de regressão das 15 Regras Proibitivas aplicáveis estaticamente."""

    def _scan(self, pattern: str, files=None, flags=0, css_strip=True) -> list:
        hits = []
        for path in files or UI_SOURCES:
            text = read(path)
            if css_strip and path.suffix == ".css":
                text = strip_css_comments(text)
            for m in re.finditer(pattern, text, flags):
                hits.append(f"{path.name}:{line_of(text, m.start())}: {m.group(0).strip()[:80]}")
        return hits

    def test_zero_gradientes(self):
        hits = self._scan(r"(?:repeating-)?(?:linear|radial|conic)-gradient\s*\(|echarts\.graphic\.(?:Linear|Radial)Gradient")
        record("1_regras_visuais", "gradientes", hits)
        self.assertEqual(hits, [], "Gradientes proibidos (Regras/06 #1 e #11)")

    def test_border_radius_maximo_16px(self):
        violations = []
        for path in UI_SOURCES:
            text = read(path)
            if path.suffix == ".css":
                text = strip_css_comments(text)
                # Exceção controlada (Plano 17): botão flutuante .master-start-btn (circular 50%, padrão MASTER_IPSC)
                text = re.sub(r"\.master-start-btn\s*\{[^}]*\}", "", text)
            for m in re.finditer(r"border-radius\s*:\s*([^;\"}]+)", text):
                for token in m.group(1).replace("/", " ").split():
                    num = re.match(r"(-?[\d.]+)(px|%|em|rem|vh|vw)?$", token)
                    if not num:
                        continue
                    value, unit = float(num.group(1)), (num.group(2) or "px")
                    if (unit == "px" and value > 16) or (unit != "px" and value > 0):
                        violations.append(f"{path.name}:{line_of(text, m.start())}: {m.group(0).strip()}")
            for m in re.finditer(r"borderRadius\s*[:=]\s*(\[[^\]]*\]|[\d.]+)", text):
                values = [float(v) for v in re.findall(r"[\d.]+", m.group(1))]
                if any(v > 16 for v in values):
                    violations.append(f"{path.name}:{line_of(text, m.start())}: {m.group(0).strip()}")
        record("1_regras_visuais", "border_radius_acima_16px", violations)
        self.assertEqual(violations, [], "Cantos acima de 16px / pílulas (Regras/06 #2 e #4)")

    def test_zero_tipografia_inter(self):
        hits = self._scan(r"font-family[^;{}]*\bInter\b|fontFamily\s*:\s*['\"][^'\"]*\bInter\b|['\"`][^'\"`]*\d+px\s+['\"]?Inter\b")
        record("1_regras_visuais", "tipografia_inter", hits)
        self.assertEqual(hits, [], "Tipografia Inter proibida (Regras/06 #3)")

    def test_zero_backdrop_filter(self):
        hits = self._scan(r"backdrop-filter|backdropFilter")
        record("1_regras_visuais", "backdrop_filter", hits)
        self.assertEqual(hits, [], "Vidro fosco proibido (Regras/06 #7)")

    def test_zero_glow_text_shadow_e_pulse(self):
        hits = self._scan(
            r"text-shadow\s*:\s*(?!none)[^;]+|textShadow\w*\s*:\s*[1-9]|@keyframes|animation[^;:]*:\s*[^;]*pulse"
            r"|filter\s*:\s*drop-shadow|shadowBlur\s*[:=]\s*[1-9]"
        )
        record("1_regras_visuais", "glow_pulse", hits)
        self.assertEqual(hits, [], "Glow / text-shadow / pulso proibidos (Regras/06 #5)")

    def test_sombras_discretas(self):
        """Sombras permitidas apenas discretas (blur <= 12px) para evitar 'sombras em excesso' (#14)."""
        css = strip_css_comments(read(STYLE_CSS))
        declarations = re.findall(r"(?:box-shadow|--card-shadow)\s*:\s*([^;]+);", css)
        heavy = []
        for decl in declarations:
            if decl.strip().startswith("var(") or decl.strip() == "none":
                continue
            px = [float(v) for v in re.findall(r"(-?[\d.]+)px", decl)]
            if len(px) >= 3 and px[2] > 12:
                heavy.append(decl.strip())
        record("1_regras_visuais", "sombras", {"declaracoes": len(declarations), "pesadas": heavy})
        self.assertEqual(heavy, [])

    def test_zero_font_weight_800_900(self):
        pattern = (
            r"font-weight\s*:\s*(?:800|900|bolder)\b|fontWeight\s*:\s*['\"]?(?:800|900|bolder)\b"
            r"|['\"`](?:800|900)\s+\d+px"
        )
        hits = []
        for path in UI_SOURCES:
            text = strip_css_comments(read(path)) if path.suffix == ".css" else read(path)
            if path.suffix == ".css":
                # Exceção controlada (Plano 17): botão flutuante .master-start-btn (font-weight: 900, padrão MASTER_IPSC)
                text = re.sub(r"\.master-start-btn\s*\{[^}]*\}", "", text)
            for m in re.finditer(pattern, text):
                hits.append(f"{path.name}:{line_of(text, m.start())}: {m.group(0).strip()}")
        record("1_regras_visuais", "font_weight_800_900", hits)
        self.assertEqual(hits, [], "Títulos 800/900 proibidos (Regras/06 #8)")

    def test_icones_svg_stroke_minimo_2px(self):
        thin = []
        for path in UI_SOURCES:
            text = read(path)
            for m in re.finditer(r"stroke-width\s*[=:]\s*[\"']?([\d.]+)", text):
                if float(m.group(1)) < 2:
                    thin.append(f"{path.name}:{line_of(text, m.start())}: {m.group(0)}")
        svg_count = sum(read(p).count("<svg") for p in UI_SOURCES)
        record("1_regras_visuais", "svg_stroke", {"svgs": svg_count, "finos": thin})
        self.assertGreater(svg_count, 0)
        self.assertEqual(thin, [], "Ícones com contorno < 2px (Regras/06 #10)")

    def test_zero_emojis(self):
        emoji_ranges = [(0x1F000, 0x1FAFF), (0x2600, 0x27BF), (0x2B00, 0x2BFF), (0xFE0F, 0xFE0F), (0x1F900, 0x1F9FF)]
        hits = []
        for path in UI_SOURCES:
            for n, line in enumerate(read(path).splitlines(), 1):
                for ch in line:
                    if any(lo <= ord(ch) <= hi for lo, hi in emoji_ranges):
                        hits.append(f"{path.name}:{n}: U+{ord(ch):04X}")
        record("1_regras_visuais", "emojis", hits)
        self.assertEqual(hits, [], "Emojis proibidos no código de interface")


# =====================================================================
# 2. Integridade DOM <-> JavaScript (diagnósticos 1.3, 1.5, 1.6, 1.8)
# =====================================================================
class TestDomIntegrity(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        cls.html = read(INDEX_HTML)
        cls.css = strip_css_comments(read(STYLE_CSS))
        cls.app = read(APP_JS)
        cls.dom_ids = html_ids(cls.html)
        cls.js_ids = js_referenced_ids(cls.app) | js_referenced_ids(read(BALLISTICS_JS))
        cls.missing = sorted(cls.js_ids - cls.dom_ids)
        record("2_integridade_dom", "ids_no_dom", len(cls.dom_ids))
        record("2_integridade_dom", "ids_referenciados_js", len(cls.js_ids))
        record("2_integridade_dom", "ids_orfaos", cls.missing)

    def test_ids_duplicados_no_dom(self):
        all_ids = re.findall(r'\bid\s*=\s*"([^"]+)"', self.html)
        dups = sorted({i for i in all_ids if all_ids.count(i) > 1})
        self.assertEqual(dups, [])

    def test_nenhum_novo_id_orfao(self):
        """Guarda de regressão: só os órfãos já diagnosticados são tolerados."""
        new_orphans = sorted(set(self.missing) - KNOWN_ORPHAN_IDS)
        self.assertEqual(new_orphans, [], f"Novos IDs referenciados no JS e ausentes no DOM: {new_orphans}")

    def test_abas_obrigatorias_existem(self):
        """Regras/05: 4 abas dedicadas com data-tab e navegação mobile + desktop."""
        tabs = re.findall(r'class="[^"]*\btab-card\b[^"]*"[^>]*data-tab="([^"]+)"', self.html)
        self.assertEqual(sorted(tabs), sorted(["camera", "alvo", "estatisticas", "ajustes"]))
        for target in ("camera", "alvo", "estatisticas", "ajustes"):
            self.assertRegex(self.html, rf'class="nav-item[^"]*"\s+data-target="{target}"')
            self.assertRegex(self.html, rf'class="nav-desktop-btn[^"]*"\s+data-target="{target}"')

    def test_entrega2_zero_ids_orfaos(self):
        """[Entrega 2] Todos os IDs referenciados no JS existem no DOM (órfãos removidos)."""
        self.assertEqual(self.missing, [])

    def test_entrega2_zero_referencias_mortas_em_app_js(self):
        """[Entrega 2] Referências a controles removidos não devem restar em app.js (evita ReferenceError)."""
        dead_syms = ("btnToggleCamera", "btnFlip", "btnBeepTest", "tabPip", "tabTarget", "tabCamera")
        hits = [sym for sym in dead_syms if re.search(rf"\b{sym}\b", self.app)]
        self.assertEqual(hits, [])

    def test_entrega1_botao_calibracao_manual_no_dom(self):
        """[Entrega 1] Fallback manual de 4 pontos acessível na Aba 1."""
        self.assertIn("btn-manual-calibrate", self.dom_ids)

    def test_entrega3_zero_modulos_bloqueados(self):
        """[Entrega 3] Aba 3, Shot Timer, KPIs e Perfil/Zonas liberados (sem .is-hidden-module)."""
        hidden = []
        for m in re.finditer(r"<(\w+)([^>]*\bclass=\"[^\"]*\bis-hidden-module\b[^\"]*\"[^>]*)>", self.html):
            attrs = m.group(2)
            ident = re.search(r'\bid="([^"]+)"', attrs) or re.search(r'data-target="([^"]+)"', attrs) \
                or re.search(r'class="([^"]+)"', attrs)
            hidden.append(f"<{m.group(1)}> {ident.group(1)} (linha {line_of(self.html, m.start())})")
        record("2_integridade_dom", "modulos_ocultos_is_hidden_module", hidden)
        self.assertEqual(hidden, [])

    def test_entrega3_layout_desktop_390px_1fr(self):
        """[Entrega 3] Regras/05 exige grid Desktop `390px 1fr` (>= 1080px)."""
        block = extract_css_block(self.css, r"@media\s*\(\s*min-width\s*:\s*1080px\s*\)")
        cols = re.search(r"grid-template-columns\s*:\s*([^;]+);", block)
        record("2_integridade_dom", "desktop_grid_template_columns", cols.group(1).strip() if cols else None)
        self.assertIsNotNone(cols)
        self.assertRegex(cols.group(1), r"^\s*390px\s+1fr\s*$")

    def test_entrega3_desktop_respeita_aba_ativa(self):
        """[Entrega 3] No Desktop, `.tab-card` não é forçado a `display:block`; navegação segmentada funciona."""
        block = extract_css_block(self.css, r"@media\s*\(\s*min-width\s*:\s*1080px\s*\)")
        forced = []
        for m in re.finditer(r"([^{}]+)\{([^{}]*)\}", block):
            selectors = [s.strip() for s in m.group(1).split(",")]
            if re.search(r"display\s*:\s*block", m.group(2)):
                forced += [s for s in selectors if re.search(r"\.tab-card(?![\w-])(?!\.active-tab)", s)]
        record("2_integridade_dom", "desktop_tab_card_forcado_block", forced)
        self.assertEqual(forced, [])

    def test_entrega3_bottom_nav_4_colunas(self):
        """[Entrega 3] Navegação inferior mobile comporta as 4 abas em grade 4 colunas."""
        block = extract_css_block(self.css, r"\.bottom-nav\b")
        cols = re.search(r"grid-template-columns\s*:\s*([^;]+);", block)
        self.assertIsNotNone(cols)
        self.assertRegex(cols.group(1), r"repeat\(\s*4\s*,\s*1fr\s*\)")

    def test_entrega1_banner_de_erro_da_camera_visivel(self):
        """[Entrega 1] Erros de getUserMedia exibem banner visível (#camera-error-banner) no card de permissão."""
        diag_sr_only = bool(re.search(r'id="diagnostics-panel"\s+class="[^"]*\bsr-only\b', self.html))
        catch_src = extract_js_function(self.app, "startCamera")
        catch_body = catch_src[catch_src.rindex("catch"):]
        record("2_integridade_dom", "diagnostics_panel_sr_only", diag_sr_only)
        record("2_integridade_dom", "camera_error_banner_presente", "camera-error-banner" in self.dom_ids)
        self.assertIn("camera-error-banner", self.dom_ids)
        self.assertRegex(catch_body, r"cameraErrorBanner|camera-error-banner")

    def test_entrega2_zero_botoes_mortos_sr_only(self):
        """[Entrega 2] Botões legados escondidos em `.sr-only` removidos do DOM."""
        dead = re.findall(r'<button[^>]*id="([^"]+)"[^>]*class="sr-only"', self.html)
        record("2_integridade_dom", "botoes_mortos_sr_only", dead)
        self.assertEqual(dead, [])

    def test_desktop_faixas_pixels_390px_1fr_e_orcamento_viewport(self):
        """[Plano 12] Valida breakpoints M1/M2/D1/D2/D3, grade 390px 1fr nas 4 abas e orçamento 100vh."""
        required_classes = (
            "camera-controls-col",
            "target-controls-col",
            "stats-desktop-grid",
            "stats-left-col",
            "stats-right-col",
            "charts-compare-row",
            "stats-tables-row",
            "ajustes-col-left",
            "ajustes-col-right",
        )
        for cls_name in required_classes:
            self.assertIn(cls_name, self.html, f"Container '{cls_name}' ausente no HTML")

        for media_rx in (
            r"@media\s*\(\s*max-width\s*:\s*480px\s*\)",
            r"@media\s*\(\s*min-width\s*:\s*720px\s*\)",
            r"@media\s*\(\s*min-width\s*:\s*1080px\s*\)",
            r"@media\s*\(\s*min-width\s*:\s*1440px\s*\)",
            r"@media\s*\(\s*min-width\s*:\s*1920px\s*\)",
        ):
            self.assertRegex(self.css, media_rx)

        d1 = extract_css_block(self.css, r"@media\s*\(\s*min-width\s*:\s*1080px\s*\)")
        d2 = extract_css_block(self.css, r"@media\s*\(\s*min-width\s*:\s*1440px\s*\)")
        d3 = extract_css_block(self.css, r"@media\s*\(\s*min-width\s*:\s*1920px\s*\)")

        self.assertNotIn("max-width: 780px", d1)
        self.assertIn("max-width: 1380px", d1)
        self.assertIn("max-width: 1640px", d2)
        self.assertIn("max-width: 1800px", d3)

        for expected in (
            "flex: 0 0 390px",
            "#panel-target.active-tab",
            "#panel-stats.active-tab .stats-desktop-grid",
            "#panel-settings.active-tab .ajustes-card",
            "--desktop-visor-offset: 124px",
            "--desktop-camera-offset: 160px",
            "calc(100vh - var(--desktop-camera-offset))",
            "calc(100vh - var(--desktop-visor-offset))",
        ):
            self.assertIn(expected, d1)

        self.assertIn("--desktop-visor-offset: 132px", d2)
        self.assertIn("--desktop-visor-offset: 140px", d3)
        record("2_integridade_dom", "desktop_faixas_pixels_ok", True)


# =====================================================================
# 3. Invariantes Geométricas (diagnósticos 1.4 e 1.5.3)
# =====================================================================
GEOMETRY_SCRIPT = r"""
const fs = require("fs");
const input = JSON.parse(fs.readFileSync(0, "utf8"));
require(input.aruco);
const HG = globalThis.Homography;
const TW = 600, TH = 800, cw = 640, ch = 480;
const dst = [{x: 0, y: 0}, {x: TW - 1, y: 0}, {x: TW - 1, y: TH - 1}, {x: 0, y: TH - 1}];
// Quarteto externo levemente rotacionado/perspectivado (folha A4 vista a ~1.5m)
const src = [{x: 118, y: 58}, {x: 522, y: 71}, {x: 541, y: 433}, {x: 97, y: 419}];
const H = HG.getTransform(src, dst);
const Hinv = HG.invertMatrix(H);
const probes = [{x: 300, y: 400}, {x: 60, y: 80}, {x: 540, y: 720}, {x: 450, y: 150}, {x: 150, y: 650}];

function maxErr(camTransform, Huse) {
  let worst = 0;
  for (const P of probes) {
    const cam = HG.projectPoint(Hinv, P);       // ponto físico visto no frame original
    const camNow = camTransform(cam);           // mesmo ponto físico no frame atual
    const q = HG.projectPoint(Huse, camNow);    // projeção usando a homografia em uso
    worst = Math.max(worst, Math.hypot(q.x - P.x, q.y - P.y));
  }
  return worst;
}

const identity = p => p;
const scaleRes = p => ({x: p.x * (1280 / cw), y: p.y * (720 / ch)});   // 640x480 -> 1280x720
const mirror = p => ({x: cw - p.x, y: p.y});                             // drawCameraView com isFlipped
const zoom2x = p => ({x: (p.x - cw / 2) * 2 + cw / 2, y: (p.y - ch / 2) * 2 + ch / 2});

console.log(JSON.stringify({
  roundtrip: maxErr(identity, H),
  resolutionStale: maxErr(scaleRes, H),
  resolutionRelock: maxErr(scaleRes, HG.getTransform(src.map(scaleRes), dst)),
  flipStale: maxErr(mirror, H),
  flipRelock: maxErr(mirror, HG.getTransform(src.map(mirror), dst)),
  zoomStale: maxErr(zoom2x, H),
  zoomRelock: maxErr(zoom2x, HG.getTransform(src.map(zoom2x), dst))
}));
"""

ROI_SCRIPT = r"""
const fs = require("fs");
const vm = require("vm");
const input = JSON.parse(fs.readFileSync(0, "utf8"));
const fnSrc = input.fns.getDigitalZoomSourceRect + "\n" + input.fns.extractLaserRoiImageData;

function run(cfg) {
  const calls = [];
  const ctx = {
    Math, Number, Uint8ClampedArray,
    video: {videoWidth: cfg.vw, videoHeight: cfg.vh, readyState: 4},
    cameraCanvas: {width: cfg.cw, height: cfg.ch},
    state: {digitalZoom: cfg.dz, isTargetLocked: true, isFlipped: cfg.flip},
    document: {body: {classList: {contains: () => false}}},
    roiCanvas: {width: 0, height: 0},
    roiCtx: {
      save() {}, restore() {}, translate() {}, scale() {},
      drawImage(...a) { calls.push(a); },
      getImageData(x, y, w, h) { return {data: new Uint8ClampedArray(w * h * 4)}; }
    },
    cameraCtx: {getImageData() { throw new Error("caminho de canvas completo inesperado"); }}
  };
  vm.createContext(ctx);
  vm.runInContext(fnSrc, ctx);
  ctx.__c = cfg;
  const img = vm.runInContext("extractLaserRoiImageData(__c.sx, __c.sy, __c.rw, __c.rh, __c.cw, __c.ch)", ctx);
  const r = vm.runInContext("getDigitalZoomSourceRect()", ctx);
  const [, srcX, srcY, srcW, srcH] = calls[0];
  let errX = 0, errY = 0;
  for (let i = 0; i <= cfg.rw; i++) {
    const u = cfg.sx + i;
    const viaRoi = cfg.flip ? srcX + (cfg.rw - i) * srcW / cfg.rw : srcX + i * srcW / cfg.rw;
    const viaFull = cfg.flip ? r.visX + (cfg.cw - u) * r.visW / cfg.cw : r.visX + u * r.visW / cfg.cw;
    errX = Math.max(errX, Math.abs(viaRoi - viaFull) * cfg.cw / r.visW);
  }
  for (let j = 0; j <= cfg.rh; j++) {
    const v = cfg.sy + j;
    const viaRoi = srcY + j * srcH / cfg.rh;
    const viaFull = r.visY + v * r.visH / cfg.ch;
    errY = Math.max(errY, Math.abs(viaRoi - viaFull) * cfg.ch / r.visH);
  }
  return {cfg, errX, errY, bytes: img.data.length, expectedBytes: cfg.rw * cfg.rh * 4};
}

const scenarios = [];
for (const dz of [1.0, 1.5, 2.0, 3.0]) {
  for (const flip of [false, true]) {
    scenarios.push(run({vw: 640, vh: 480, cw: 640, ch: 480, dz, flip, sx: 73, sy: 34, rw: 493, rh: 423}));
    scenarios.push(run({vw: 1280, vh: 720, cw: 1280, ch: 720, dz, flip, sx: 211, sy: 17, rw: 801, rh: 690}));
    // Canvas em fallback de resolução (videoWidth ainda 0 no setup) com aspecto distinto do vídeo
    scenarios.push(run({vw: 1280, vh: 720, cw: 640, ch: 480, dz, flip, sx: 73, sy: 34, rw: 493, rh: 423}));
  }
}
console.log(JSON.stringify({scenarios}));
"""

STATE_GUARDS_SCRIPT = r"""
const fs = require("fs");
const vm = require("vm");
const input = JSON.parse(fs.readFileSync(0, "utf8"));
const H0 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

async function main() {
  // (a) applyCameraResolution com alvo travado
  const resCtx = {
    state: {isStreaming: true, isTargetLocked: true, homographyMatrix: H0, resolutionKey: "640x480"},
    cameraSelect: {value: ""},
    calls: {startCamera: 0, unlockTarget: 0},
  };
  resCtx.startCamera = async () => { resCtx.calls.startCamera++; };
  resCtx.unlockTarget = () => { resCtx.calls.unlockTarget++; resCtx.state.isTargetLocked = false; resCtx.state.homographyMatrix = null; };
  vm.createContext(resCtx);
  vm.runInContext(input.fns.applyCameraResolution, resCtx);
  await vm.runInContext('applyCameraResolution("1280x720")', resCtx);

  // (b) Toggle #chk-flip com alvo travado
  const handlers = {};
  const flipCtx = {
    Boolean,
    chkFlip: {addEventListener(ev, fn) { handlers[ev] = fn; }},
    btnFlip: null,
    state: {isFlipped: false, isTargetLocked: true, homographyMatrix: H0},
    calls: {unlockTarget: 0},
  };
  flipCtx.unlockTarget = () => { flipCtx.calls.unlockTarget++; flipCtx.state.isTargetLocked = false; flipCtx.state.homographyMatrix = null; };
  vm.createContext(flipCtx);
  vm.runInContext(input.flipListener, flipCtx);
  handlers.change({target: {checked: true}});

  // (c) applyCameraZoom deve ser ignorado com alvo travado
  const zoomCtx = {
    Math, Number,
    state: {isTargetLocked: true, zoomLevel: 1.0, digitalZoom: 1.0, markerCache: new Map(), currentStream: null},
    calls: {syncZoomUI: 0},
  };
  zoomCtx.syncZoomUI = () => { zoomCtx.calls.syncZoomUI++; };
  vm.createContext(zoomCtx);
  vm.runInContext(input.fns.applyCameraZoom, zoomCtx);
  await vm.runInContext("applyCameraZoom(3)", zoomCtx);

  console.log(JSON.stringify({
    resolution: {calls: resCtx.calls, stillLocked: resCtx.state.isTargetLocked, staleMatrix: resCtx.state.homographyMatrix === H0},
    flip: {calls: flipCtx.calls, isFlipped: flipCtx.state.isFlipped, stillLocked: flipCtx.state.isTargetLocked,
           staleMatrix: flipCtx.state.homographyMatrix === H0},
    zoom: {calls: zoomCtx.calls, zoomLevel: zoomCtx.state.zoomLevel, digitalZoom: zoomCtx.state.digitalZoom}
  }));
}
main().catch(e => { console.error(e); process.exit(1); });
"""


@requires_node
class TestGeometricInvariants(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        app = read(APP_JS)
        cls.geo = run_node(GEOMETRY_SCRIPT, {"aruco": str(ARUCO_JS)})
        cls.roi = run_node(ROI_SCRIPT, {"fns": {
            "getDigitalZoomSourceRect": extract_js_function(app, "getDigitalZoomSourceRect"),
            "extractLaserRoiImageData": extract_js_function(app, "extractLaserRoiImageData"),
        }})
        cls.guards = run_node(STATE_GUARDS_SCRIPT, {
            "fns": {
                "applyCameraResolution": extract_js_function(app, "applyCameraResolution"),
                "applyCameraZoom": extract_js_function(app, "applyCameraZoom"),
            },
            "flipListener": extract_listener(app, 'chkFlip?.addEventListener("change"'),
        })
        record("3_geometria", "homografia_erros_px", {k: round(v, 4) for k, v in cls.geo.items()})
        record("3_geometria", "roi_max_erro_px", {
            "x": round(max(s["errX"] for s in cls.roi["scenarios"]), 4),
            "y": round(max(s["errY"] for s in cls.roi["scenarios"]), 4),
            "cenarios": len(cls.roi["scenarios"]),
        })
        record("3_geometria", "guardas_de_estado", cls.guards)

    def test_homografia_roundtrip_subpixel(self):
        self.assertLess(self.geo["roundtrip"], 1e-6)

    def test_relock_apos_resolucao_flip_e_zoom_recupera_subpixel(self):
        """Estratégia de correção (Entrega 1): recalcular H com os cantos novos mantém erro < 1,5 px."""
        for key in ("resolutionRelock", "flipRelock", "zoomRelock"):
            self.assertLess(self.geo[key], SUBPIXEL_TOLERANCE_PX, key)

    def test_homografia_obsoleta_e_insegura(self):
        """Confirma o risco do diagnóstico 1.4/1.5.3: reutilizar H após troca de frame desloca o impacto."""
        for key in ("resolutionStale", "flipStale", "zoomStale"):
            self.assertGreater(self.geo[key], SUBPIXEL_TOLERANCE_PX * 10, key)

    def test_roi_laser_alinhada_ao_canvas_com_zoom_e_flip(self):
        """Diagnóstico 1.4.2: o recorte direto do <video> coincide com o mapeamento de drawCameraView()."""
        for s in self.roi["scenarios"]:
            self.assertLess(s["errX"], SUBPIXEL_TOLERANCE_PX, s["cfg"])
            self.assertLess(s["errY"], SUBPIXEL_TOLERANCE_PX, s["cfg"])
            self.assertEqual(s["bytes"], s["expectedBytes"])

    def test_zoom_bloqueado_com_alvo_travado(self):
        z = self.guards["zoom"]
        self.assertEqual(z["zoomLevel"], 1.0)
        self.assertEqual(z["calls"]["syncZoomUI"], 0)

    def test_start_camera_lista_lentes_apos_get_user_media(self):
        """Dentro de startCamera(), a enumeração ocorre depois de abrir o stream (labels liberados)."""
        start_cam = extract_js_function(read(APP_JS), "startCamera")
        self.assertLess(start_cam.index("_openCameraStream("), start_cam.index("listCameras()"))

    def test_entrega1_lista_de_lentes_somente_apos_autorizacao(self):
        """[Entrega 1] `listCameras()` só deve ser chamado após `getUserMedia()`."""
        app = read(APP_JS)
        outside = app.replace(extract_js_function(app, "startCamera"), "")
        outside = outside.replace(extract_js_function(app, "listCameras"), "")
        lines = [line_of(outside, m.start()) for m in re.finditer(r"\blistCameras\s*\(", outside)]
        record("3_geometria", "listCameras_chamadas_antes_da_autorizacao", len(lines))
        self.assertEqual(lines, [])

    def test_entrega1_troca_de_resolucao_destrava_alvo(self):
        """[Entrega 1] applyCameraResolution() destrava o alvo antes de reiniciar o stream."""
        r = self.guards["resolution"]
        self.assertTrue(r["calls"]["unlockTarget"] > 0 and not r["stillLocked"], r)

    def test_entrega1_espelhamento_destrava_ou_recalcula(self):
        """[Entrega 1] Alternar #chk-flip com alvo travado destrava para evitar inversão no eixo X."""
        f = self.guards["flip"]
        self.assertTrue(f["isFlipped"])
        self.assertTrue(f["calls"]["unlockTarget"] > 0 and not f["staleMatrix"], f)

    def test_entrega1_banner_erro_camera_cobre_cenarios_falha(self):
        """[Entrega 1] startCamera() exibe #camera-error-banner e reabre o card de permissão ao falhar."""
        app = read(APP_JS)
        script = r"""
        const fs = require("fs");
        const vm = require("vm");
        const input = JSON.parse(fs.readFileSync(0, "utf8"));
        async function testErr(errObj, secureCtx) {
          const banner = {hidden: true};
          const titleEl = {textContent: ""};
          const msgEl = {textContent: ""};
          const gate = {style: {display: "none"}};
          const live = {style: {display: "flex"}};
          const diag = {textContent: ""};
          const ctx = {
            Error, String, Math, navigator: secureCtx ? {mediaDevices: {getUserMedia: async () => { throw errObj; }}} : {},
            window: {isSecureContext: secureCtx},
            location: {hostname: secureCtx ? "localhost" : "192.168.0.10"},
            document: {querySelector: () => null},
            console: {error() {}},
            state: {targetFps: 15},
            cameraErrorBanner: banner, cameraErrorTitle: titleEl, cameraErrorMsg: msgEl,
            cameraPermissionGate: gate, cameraLiveArea: live, diagnosticsPanel: diag,
            cameraFpsVal: null, cameraArucoState: null,
            stopCamera() {}, getDesiredResolution: () => ({width: 640, height: 480}),
            updateStatusBadge() {}, syncArucoCalibrationButtonUI() {},
            ScreenKeepAwake: { requestWakeLock() {} },
            _openCameraStream: async () => { throw errObj; },
          };
          vm.createContext(ctx);
          vm.runInContext(
            input.fns.clearCameraError + "\n" + input.fns.showCameraError + "\n" +
            input.fns.formatCameraError + "\n" + input.fns.startCamera,
            ctx
          );
          await ctx.startCamera();
          return {hidden: banner.hidden, title: titleEl.textContent, msg: msgEl.textContent,
                  gateDisplay: gate.style.display, liveDisplay: live.style.display};
        }
        (async () => {
          const denied = await testErr({name: "NotAllowedError", message: "Permission denied"}, true);
          const notFound = await testErr({name: "NotFoundError", message: "No device"}, true);
          const busy = await testErr({name: "NotReadableError", message: "Device in use"}, true);
          const insecure = await testErr({name: "SecurityError", message: "Insecure"}, false);
          console.log(JSON.stringify({denied, notFound, busy, insecure}));
        })();
        """
        app_js = APP_JS.read_text(encoding="utf-8")
        res = run_node(script, {"fns": {
            "clearCameraError": extract_js_function(app, "clearCameraError"),
            "showCameraError": extract_js_function(app, "showCameraError"),
            "formatCameraError": extract_js_function(app, "formatCameraError"),
            "startCamera": extract_js_function(app, "startCamera"),
        }})
        for key in ("denied", "notFound", "busy", "insecure"):
            self.assertFalse(res[key]["hidden"], key)
            self.assertTrue(len(res[key]["title"]) > 0, key)
            self.assertTrue(len(res[key]["msg"]) > 0, key)
            self.assertEqual(res[key]["gateDisplay"], "flex", key)
            self.assertEqual(res[key]["liveDisplay"], "none", key)

    def test_entrega1_calibracao_manual_desenha_overlay(self):
        """[Entrega 1] processCameraFrame() chama drawTargetTrackingOverlay() durante manualCalibrationMode."""
        src = extract_js_function(read(APP_JS), "processCameraFrame")
        self.assertNotIn("if (!state.isTargetLocked && !state.manualCalibrationMode)", src)
        self.assertIn("drawTargetTrackingOverlay()", src)


# =====================================================================
# 4. Benchmark warpTargetView, Zero-GC e ciclo de vida das rodadas
# =====================================================================
WARP_SCRIPT = r"""
const fs = require("fs");
const vm = require("vm");
const input = JSON.parse(fs.readFileSync(0, "utf8"));
require(input.aruco);
const HG = globalThis.Homography;
const TW = 600, TH = 800, cw = 640, ch = 480;
const dst = [{x: 0, y: 0}, {x: TW - 1, y: 0}, {x: TW - 1, y: TH - 1}, {x: 0, y: TH - 1}];
const H = HG.getTransform([{x: 118, y: 58}, {x: 522, y: 71}, {x: 541, y: 433}, {x: 97, y: 419}], dst);

const camData = new Uint8ClampedArray(cw * ch * 4);
for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
  const i = (y * cw + x) * 4;
  camData[i] = x & 255; camData[i + 1] = y & 255; camData[i + 2] = (x >> 8) | ((y >> 8) << 2); camData[i + 3] = 255;
}

function makeCtx(homography) {
  const ctx = {
    Math, performance, Homography: homography,
    window: {},
    state: {homographyMatrix: H, targetWidth: TW, targetHeight: TH, lockedTargetImageData: null,
            isStreaming: false, targetCorners: null, shots: []},
    cameraCanvas: {width: cw, height: ch},
    cameraCtx: {getImageData: () => ({data: camData})},
    targetCtx: {
      createImageData: (w, h) => ({width: w, height: h, data: new Uint8ClampedArray(w * h * 4)}),
      putImageData() {}
    },
    video: {readyState: 0},
    drawFallbackTarget() { throw new Error("fallback inesperado"); },
    drawCameraView() {}, drawBulletHole() {}
  };
  vm.createContext(ctx);
  vm.runInContext(input.warpSrc, ctx);
  return ctx;
}

// 1) Contagem de chamadas/alocações em projectPoint por lock
let projectCalls = 0;
const counting = {
  invertMatrix: (M) => HG.invertMatrix(M),
  projectPoint: (M, p) => { projectCalls++; return HG.projectPoint(M, p); }
};
const cctx = makeCtx(counting);
vm.runInContext("warpTargetView(true)", cctx);
const out = cctx.state.lockedTargetImageData;

// Correção do pixel retificado no centro (300,400)
const Hinv = HG.invertMatrix(H);
const ref = HG.projectPoint(Hinv, {x: 300, y: 400});
const ti = (400 * TW + 300) * 4;
const centerOk = out.data[ti] === (Math.round(ref.x) & 255) && out.data[ti + 1] === (Math.round(ref.y) & 255);

// 2) Frametime atual (mediana de 5 execuções após aquecimento)
const tctx = makeCtx(HG);
vm.runInContext("warpTargetView(true)", tctx);
const times = [];
for (let k = 0; k < 5; k++) {
  const t0 = performance.now();
  vm.runInContext("warpTargetView(true)", tctx);
  times.push(performance.now() - t0);
}
times.sort((a, b) => a - b);

// 3) Referência Zero-GC inline (h00..h22, sem objetos efêmeros) para dimensionar a Entrega 2
function warpInline(Hi, src, dstData) {
  const h00 = Hi[0][0], h01 = Hi[0][1], h02 = Hi[0][2];
  const h10 = Hi[1][0], h11 = Hi[1][1], h12 = Hi[1][2];
  const h20 = Hi[2][0], h21 = Hi[2][1], h22 = Hi[2][2];
  for (let ty = 0; ty < TH; ty++) {
    let u = h01 * ty + h02, v = h11 * ty + h12, w = h21 * ty + h22;
    let o = ty * TW * 4;
    for (let tx = 0; tx < TW; tx++, u += h00, v += h10, w += h20, o += 4) {
      const sx = Math.round(u / w), sy = Math.round(v / w);
      if (sx >= 0 && sx < cw && sy >= 0 && sy < ch) {
        const s = (sy * cw + sx) * 4;
        dstData[o] = src[s]; dstData[o + 1] = src[s + 1]; dstData[o + 2] = src[s + 2];
      } else { dstData[o] = 20; dstData[o + 1] = 22; dstData[o + 2] = 26; }
      dstData[o + 3] = 255;
    }
  }
}
const inlineDst = new Uint8ClampedArray(TW * TH * 4);
warpInline(Hinv, camData, inlineDst);
const itimes = [];
for (let k = 0; k < 5; k++) {
  const t0 = performance.now();
  warpInline(Hinv, camData, inlineDst);
  itimes.push(performance.now() - t0);
}
itimes.sort((a, b) => a - b);
let mismatches = 0;
for (let i = 0; i < inlineDst.length; i++) if (inlineDst[i] !== out.data[i]) mismatches++;

console.log(JSON.stringify({
  projectPointCalls: projectCalls,
  ephemeralObjects: projectCalls * 2,
  centerOk,
  medianMs: times[2], minMs: times[0], maxMs: times[4],
  inlineMedianMs: itimes[2],
  inlineMismatchBytes: mismatches
}));
"""

ROUNDS_SCRIPT = r"""
const fs = require("fs");
const input = JSON.parse(fs.readFileSync(0, "utf8"));
const TA = require(input.ballistics);
const shots = [
  {id: 1, x: 300, y: 400, split: "0.00", totalTime: 0.9},
  {id: 2, x: 320, y: 380, split: "0.31", totalTime: 1.21},
  {id: 3, x: 270, y: 450, split: "0.28", totalTime: 1.49}
];
TA.syncShotsFromApp(shots);
TA.stopCurrentRound();
const st = TA.getState();
const afterStop = {history: st.roundsHistory.length, previousRound: st.previousRound !== null, roundNumber: st.roundNumber};
TA.archiveAndPrepareNextRound(false);
const st2 = TA.getState();
const afterArchive = {history: st2.roundsHistory.length, previousRound: st2.previousRound !== null,
                      roundNumber: st2.roundNumber, currentShots: st2.currentShots.length};
TA.resetAllRounds();
const st3 = TA.getState();
const afterReset = {history: st3.roundsHistory.length, previousRound: st3.previousRound !== null, roundNumber: st3.roundNumber};
console.log(JSON.stringify({afterStop, afterArchive, afterReset}));
"""


@requires_node
class TestPerformanceAndRounds(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        app = read(APP_JS)
        cls.app = app
        cls.warp = run_node(WARP_SCRIPT, {"aruco": str(ARUCO_JS), "warpSrc": extract_js_function(app, "warpTargetView")})
        cls.rounds = run_node(ROUNDS_SCRIPT, {"ballistics": str(BALLISTICS_JS)})
        record("4_performance", "warpTargetView_600x800", {
            "projectPoint_chamadas": cls.warp["projectPointCalls"],
            "objetos_efemeros_estimados": cls.warp["ephemeralObjects"],
            "mediana_ms": round(cls.warp["medianMs"], 2),
            "min_ms": round(cls.warp["minMs"], 2),
            "max_ms": round(cls.warp["maxMs"], 2),
            "referencia_inline_zero_gc_ms": round(cls.warp["inlineMedianMs"], 2),
            "ganho_estimado_pct": round(100 * (1 - cls.warp["inlineMedianMs"] / cls.warp["medianMs"]), 1)
            if cls.warp["medianMs"] > 0 else None,
            "divergencia_bytes_inline_vs_atual": cls.warp["inlineMismatchBytes"],
        })
        record("4_performance", "ciclo_de_vida_rodadas", cls.rounds)

    def test_warp_produz_pixel_correto(self):
        self.assertTrue(self.warp["centerOk"])

    def test_referencia_inline_equivalente_ao_warp_atual(self):
        """A otimização planejada (Entrega 2) deve reproduzir o mesmo resultado nearest-neighbor."""
        self.assertEqual(self.warp["inlineMismatchBytes"], 0)

    def test_workers_devolvem_buffer_reciclado_via_transferable(self):
        for path in WORKER_FILES:
            src = read(path)
            self.assertNotIn("recycledBuffer = buffer", src, path.name)
            self.assertIn("self.postMessage(msg);", src, path.name)

    def test_stop_round_arquiva_snapshot(self):
        self.assertEqual(self.rounds["afterStop"]["history"], 1)

    def test_reset_all_rounds_limpa_tudo(self):
        r = self.rounds["afterReset"]
        self.assertEqual(r["history"], 0)
        self.assertFalse(r["previousRound"])
        self.assertEqual(r["roundNumber"], 1)

    def test_entrega2_warp_sem_alocacoes_por_pixel(self):
        """[Entrega 2] warpTargetView() inline Zero-GC sem chamadas a projectPoint no loop 600x800."""
        self.assertEqual(self.warp["projectPointCalls"], 0)

    def test_entrega2_buffers_reciclados_reutilizados(self):
        """[Plano 22 - Fase 1] Zero-copy real: transferencia direta de imgData.data.buffer sem copyIntoRecycledBuffer."""
        self.assertNotIn("copyIntoRecycledBuffer", self.app)
        self.assertNotIn("recycledArucoBuffer", self.app)
        self.assertNotIn("recycledLaserBuffer", self.app)

    def test_entrega2_ping_pong_buffers_reutilizados_em_execucao(self):
        """[Plano 22 - Fase 1] processTargetDetection() e detectLaserImpulse() transferem imgData.data.buffer diretamente (zero-copy)."""
        script = r"""
        const fs = require("fs");
        const vm = require("vm");
        const input = JSON.parse(fs.readFileSync(0, "utf8"));
        const postedAruco = [];
        const postedLaser = [];

        const ctx = {
          Array, ArrayBuffer, Uint8ClampedArray, Map, Math, Number,
          workersSupported: true,
          arucoWorker: { postMessage(msg, xfer) { postedAruco.push({msg, xfer}); } },
          laserWorker: { postMessage(msg, xfer) { postedLaser.push({msg, xfer}); } },
          cameraCanvas: { width: 640, height: 480 },
          cameraCtx: {
            getImageData(x, y, w, h) {
              const d = new Uint8ClampedArray(w * h * 4);
              d[0] = 123; d[1] = 45;
              return { data: d };
            }
          },
          extractLaserRoiImageData(sx, sy, rw, rh) {
            const d = new Uint8ClampedArray(rw * rh * 4);
            d[0] = 210; d[1] = 10;
            return { data: d };
          },
          state: {
            isTargetLocked: false, manualCalibrationMode: false,
            arucoWorkerBusy: false, laserWorkerBusy: false,
            markerCache: new Map(), markerCacheTtlMs: 200,
            laserWarmupUntil: 0,
            targetCorners: { tl: {x: 100, y: 100}, tr: {x: 252, y: 100}, br: {x: 252, y: 252}, bl: {x: 100, y: 252} },
            threshold: 215, colorPurity: 42, lastShotTimestamp: 0, cooldownMs: 95
          },
          window: {
            TargetAnalytics: {
              getState: () => ({ roundState: "running" }),
              isInputBlocked: () => false
            }
          },
          console: { warn() {} }
        };
        vm.createContext(ctx);
        vm.runInContext(
          input.fns.isLaserArmedByRound + "\n" +
          input.fns.processTargetDetection + "\n" +
          input.fns.detectLaserImpulse,
          ctx
        );
        ctx.processTargetDetection(1000);
        const arucoZeroCopy = postedAruco[0].msg.payload.buffer instanceof ArrayBuffer &&
          postedAruco[0].xfer[0] === postedAruco[0].msg.payload.buffer &&
          new Uint8ClampedArray(postedAruco[0].msg.payload.buffer)[0] === 123;

        ctx.detectLaserImpulse(2000);
        const laserZeroCopy = postedLaser[0].msg.payload.buffer instanceof ArrayBuffer &&
          postedLaser[0].xfer[0] === postedLaser[0].msg.payload.buffer &&
          new Uint8ClampedArray(postedLaser[0].msg.payload.buffer)[0] === 210;

        console.log(JSON.stringify({ arucoZeroCopy, laserZeroCopy }));
        """
        res = run_node(script, {"fns": {
            "isLaserArmedByRound": extract_js_function(self.app, "isLaserArmedByRound"),
            "processTargetDetection": extract_js_function(self.app, "processTargetDetection"),
            "detectLaserImpulse": extract_js_function(self.app, "detectLaserImpulse"),
        }})
        self.assertTrue(res["arucoZeroCopy"], res)
        self.assertTrue(res["laserZeroCopy"], res)

    def test_compute_round_summary_calcula_es_e_mr_diretamente(self):
        """[Plano 17] TargetAnalytics.computeRoundSummary() calcula ES e MR em O(S) para Radar sem DOM ES/MR."""
        script = r"""
        const fs = require("fs");
        const input = JSON.parse(fs.readFileSync(0, "utf8"));
        const TA = require(input.ballistics);
        const empty = TA.computeRoundSummary([], 0);
        const one = TA.computeRoundSummary([{ x: 300, y: 400, points: 10, zone: "X", totalTime: 0.9 }], 1.0);
        const three = TA.computeRoundSummary([
          { x: 300, y: 400, points: 10, zone: "X", totalTime: 0.9 },
          { x: 330, y: 440, points: 9, zone: "9", totalTime: 1.2 },
          { x: 300, y: 400, points: 10, zone: "X", totalTime: 1.5 }
        ], 1.5);
        console.log(JSON.stringify({
          emptyEs: empty.extremeSpread,
          oneEs: one.extremeSpread,
          threeEs: Number(three.extremeSpread.toFixed(1)),
          threeMr: Number(three.meanRadius.toFixed(1))
        }));
        """
        app_js = APP_JS.read_text(encoding="utf-8")
        res = run_node(script, {"ballistics": str(BALLISTICS_JS)})
        self.assertEqual(res["emptyEs"], 0)
        self.assertEqual(res["oneEs"], 0)
        self.assertEqual(res["threeEs"], 50.0)
        self.assertEqual(res["threeMr"], 22.2)

    def test_entrega3_historico_preservado_em_nova_rodada(self):
        """[Entrega 3] archiveAndPrepareNextRound() preserva roundsHistory em RAM durante a sessão ativa."""
        self.assertEqual(self.rounds["afterArchive"]["history"], 1)

    def test_entrega3_previous_round_alimenta_radar(self):
        """[Entrega 3] previousRound é preenchido ao arquivar rodada para alimentar o Radar Atual vs Anterior."""
        self.assertTrue(self.rounds["afterArchive"]["previousRound"])

    def test_entrega3_multiplas_rodadas_sem_stop_preservam_historico_e_radar(self):
        """[Entrega 3] Avançar rodadas direto via NOVA RODADA salva snapshot, atualiza previousRound e zera só no resetAllRounds()."""
        script = r"""
        const fs = require("fs");
        const input = JSON.parse(fs.readFileSync(0, "utf8"));
        const TA = require(input.ballistics);
        TA.resetAllRounds();

        // Rodada 1 direto para NOVA RODADA sem stopCurrentRound()
        TA.syncShotsFromApp([
          {id: 1, x: 300, y: 400, split: "0.00", totalTime: 0.85},
          {id: 2, x: 315, y: 390, split: "0.25", totalTime: 1.10}
        ]);
        TA.archiveAndPrepareNextRound(false);
        const afterR1 = TA.getState();
        const r1Summary = {
          historyLen: afterR1.roundsHistory.length,
          prevRoundNum: afterR1.previousRound ? afterR1.previousRound.roundNumber : null,
          roundNumber: afterR1.roundNumber,
          currentShots: afterR1.currentShots.length
        };

        // Rodada 2
        TA.syncShotsFromApp([
          {id: 1, x: 280, y: 420, split: "0.00", totalTime: 0.95},
          {id: 2, x: 325, y: 375, split: "0.35", totalTime: 1.30}
        ]);
        TA.archiveAndPrepareNextRound(false);
        const afterR2 = TA.getState();
        const r2Summary = {
          historyLen: afterR2.roundsHistory.length,
          prevRoundNum: afterR2.previousRound ? afterR2.previousRound.roundNumber : null,
          roundNumber: afterR2.roundNumber,
          historyNums: afterR2.roundsHistory.map(r => r.roundNumber)
        };

        TA.resetAllRounds();
        const afterReset = TA.getState();
        console.log(JSON.stringify({
          r1Summary,
          r2Summary,
          resetOk: afterReset.roundsHistory.length === 0 && afterReset.previousRound === null && afterReset.roundNumber === 1
        }));
        """
        app_js = APP_JS.read_text(encoding="utf-8")
        res = run_node(script, {"ballistics": str(BALLISTICS_JS)})
        self.assertEqual(res["r1Summary"], {"historyLen": 1, "prevRoundNum": 1, "roundNumber": 2, "currentShots": 0})
        self.assertEqual(res["r2Summary"], {"historyLen": 2, "prevRoundNum": 2, "roundNumber": 3, "historyNums": [1, 2]})
        self.assertTrue(res["resetOk"])

    def test_desktop_resize_all_charts_sem_thrashing_e_coalescido(self):
        """[Plano 12 / Etapa 3] resizeAllCharts() coalescido via rAF, lê dimensões em lote e só opera com Estatísticas visível."""
        script = r"""
        const fs = require("fs");
        const vm = require("vm");
        const input = JSON.parse(fs.readFileSync(0, "utf8"));

        const ops = [];
        const rafQueue = new Map();
        let nextRafId = 1;
        let canceledCount = 0;
        const resizeListeners = [];
        let observerCb = null;

        const dims = {
          "chart-target-map": { w: 362, h: 360 },
          "chart-hf-gauge": { w: 410, h: 240 },
          "chart-zones-bar": { w: 410, h: 240 },
          "chart-radar-compare": { w: 410, h: 260 },
          "chart-rounds-evolution": { w: 410, h: 260 }
        };

        const statsClasses = new Set(["card", "tab-card"]);
        const makeClassList = (set) => ({
          contains: (c) => set.has(c),
          add: (c) => set.add(c),
          remove: (c) => set.delete(c)
        });

        const statsEl = { id: "panel-stats", classList: makeClassList(statsClasses) };
        const camEl = { id: "panel-camera", classList: makeClassList(new Set(["card", "tab-card", "active-tab"])) };

        const domMap = { "panel-stats": statsEl, "panel-camera": camEl };
        for (const [id, d] of Object.entries(dims)) {
          domMap[id] = {
            id,
            get clientWidth() {
              const val = statsClasses.has("active-tab") ? d.w : 0;
              ops.push({ type: "read", id, prop: "w", val });
              return val;
            },
            get clientHeight() {
              const val = statsClasses.has("active-tab") ? d.h : 0;
              ops.push({ type: "read", id, prop: "h", val });
              return val;
            }
          };
        }

        const inited = [];
        const resized = [];
        const sandbox = {
          console, Math, Number, String, Array, Object, JSON, Date, Set, Map,
          performance: { now: () => 1000 },
          requestAnimationFrame: (cb) => {
            const id = nextRafId++;
            rafQueue.set(id, cb);
            return id;
          },
          cancelAnimationFrame: (id) => {
            if (rafQueue.delete(id)) canceledCount++;
          },
          ResizeObserver: function (cb) {
            observerCb = cb;
            return { observe() {}, disconnect() {} };
          },
          window: {
            addEventListener: (ev, fn) => { if (ev === "resize") resizeListeners.push(fn); }
          },
          document: {
            body: { classList: { contains: () => false } },
            getElementById: (id) => domMap[id] || null,
            querySelector: (sel) => {
              if (sel === ".tab-card.active-tab") {
                return statsClasses.has("active-tab") ? statsEl : camEl;
              }
              return null;
            }
          },
          echarts: {
            init: (el) => {
              inited.push(el.id);
              return {
                isDisposed: () => false,
                setOption() {},
                getDom: () => el,
                resize: (sz) => {
                  ops.push({ type: "write", id: el.id, sz });
                  resized.push({ id: el.id, sz });
                }
              };
            }
          },
          module: { exports: {} },
          exports: {}
        };
        sandbox.globalThis = sandbox;
        vm.createContext(sandbox);
        vm.runInContext(fs.readFileSync(input.ballistics, "utf8"), sandbox);
        const TA = sandbox.module.exports;

        function flushRaf() {
          const batch = Array.from(rafQueue.entries());
          rafQueue.clear();
          for (const [, cb] of batch) cb();
        }

        // 1) Startup na aba Câmera não instancia nem redimensiona gráficos ocultos
        TA.initUI();
        const initedAtBoot = inited.length;

        // 2) Troca para aba Alvo não aciona update/resize de ECharts
        TA.onTabChange("tab-alvo");
        flushRaf();
        const initedOnTarget = inited.length;

        // 3) Ativa aba Estatísticas e aciona onTabChange('tab-estatisticas')
        camEl.classList.remove("active-tab");
        statsClasses.add("active-tab");
        TA.onTabChange("tab-estatisticas");
        flushRaf();
        const initedOnStats = inited.length;

        // 4) Rajada de 5 eventos de resize + ResizeObserver coalescida em 1 execução sem thrashing
        ops.length = 0;
        resized.length = 0;
        for (let i = 0; i < 5; i++) resizeListeners.forEach(fn => fn());
        if (observerCb) observerCb();
        const pendingAfterBurst = rafQueue.size;
        flushRaf();

        const firstWrite = ops.findIndex(o => o.type === "write");
        const lastRead = ops.map(o => o.type).lastIndexOf("read");
        const noThrashing = firstWrite > lastRead && firstWrite > 0;

        console.log(JSON.stringify({
          initedAtBoot,
          initedOnTarget,
          initedOnStats,
          pendingAfterBurst,
          canceledCount,
          resizeCountAfterBurst: resized.length,
          resized,
          noThrashing
        }));
        """
        app_js = APP_JS.read_text(encoding="utf-8")
        res = run_node(script, {"ballistics": str(BALLISTICS_JS)})
        record("4_performance", "echarts_resize_desktop", res)
        self.assertEqual(res["initedAtBoot"], 0)
        self.assertEqual(res["initedOnTarget"], 0)
        self.assertEqual(res["initedOnStats"], 5)
        self.assertEqual(res["pendingAfterBurst"], 1)
        self.assertGreaterEqual(res["canceledCount"], 5)
        self.assertEqual(res["resizeCountAfterBurst"], 5)
        self.assertTrue(res["noThrashing"], res)
        by_id = {item["id"]: item["sz"] for item in res["resized"]}
        self.assertEqual(by_id["chart-target-map"], {"width": 362, "height": 360})
        self.assertEqual(by_id["chart-hf-gauge"], {"width": 410, "height": 240})
        self.assertEqual(by_id["chart-rounds-evolution"], {"width": 410, "height": 260})


# =====================================================================
# 5. Contrato Front-end <-> Back-end (/api/sessions) - diagnóstico 1.1
# =====================================================================
PAYLOAD_SCRIPT = r"""
const fs = require("fs");
const input = JSON.parse(fs.readFileSync(0, "utf8"));
const TA = require(input.ballistics);
const shots = [
  {id: 1, x: 300, y: 400, split: "0.00", totalTime: 0.85},
  {id: 2, x: 335, y: 372, split: "0.29", totalTime: 1.14},
  {id: 3, x: 262, y: 455, split: "0.33", totalTime: 1.47},
  {id: 4, x: 590, y: 790, split: "0.41", totalTime: 1.88}
].map(s => Object.assign(s, (({zone, points}) => ({zone, points}))(TA.evaluateShotZone(s.x, s.y))));
const summary = TA.computeRoundSummary(shots, 0);
const payload = {
  session_id: "diag-frontend-001",
  target: summary.profile,
  shots: shots.map(({id, x, y, split, totalTime, zone, points}) => ({id, x, y, split, totalTime, zone, points})),
  points: summary.points,
  hitFactor: summary.hitFactor,
  time: summary.time,
  accuracyPct: summary.accuracyPct,
  extremeSpread: summary.extremeSpread,
  meanRadius: summary.meanRadius,
  zoneCounts: summary.zoneCounts,
  roundNumber: 1
};
console.log(JSON.stringify({summary, payload, bytes: Buffer.byteLength(JSON.stringify(payload))}));
"""


@requires_node
class TestFrontendBackendContract(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        cls.data = run_node(PAYLOAD_SCRIPT, {"ballistics": str(BALLISTICS_JS)})

    def test_resumo_da_rodada_e_serializavel_e_coerente(self):
        s, p = self.data["summary"], self.data["payload"]
        self.assertEqual(s["shotCount"], len(p["shots"]))
        self.assertEqual(s["points"], sum(max(0, sh["points"]) for sh in p["shots"]) or s["points"])
        self.assertAlmostEqual(s["time"], 1.88, places=2)
        self.assertAlmostEqual(s["hitFactor"], round(s["points"] / s["time"], 2), places=2)
        self.assertLess(self.data["bytes"], servidor_dev.MAX_SESSION_PAYLOAD_BYTES)

    def test_post_e_get_api_sessions_preservam_payload_da_rodada(self):
        payload = self.data["payload"]
        cert_path, key_path = servidor_dev.gerar_certificado_autoassinado()
        ctx = servidor_dev.create_ssl_context(cert_path, key_path)
        client_ctx = ssl._create_unverified_context()
        with tempfile.TemporaryDirectory() as tmp_dir:
            httpd = servidor_dev.ThreadedHTTPSServer(
                ("127.0.0.1", 0), servidor_dev.DevRequestHandler, max_workers=4,
                db_path=Path(tmp_dir) / "sessions.db",
            )
            port = httpd.server_address[1]
            httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)
            prev_quiet = getattr(servidor_dev.DevRequestHandler, "quiet_logs", None)
            servidor_dev.DevRequestHandler.quiet_logs = True
            t = threading.Thread(target=httpd.serve_forever, daemon=True)
            t.start()
            try:
                conn = http.client.HTTPSConnection("127.0.0.1", port, context=client_ctx, timeout=5)
                try:
                    raw = json.dumps(payload).encode("utf-8")
                    t0 = time.perf_counter()
                    conn.request("POST", "/api/sessions", body=raw,
                                 headers={"Content-Type": "application/json", "Content-Length": str(len(raw))})
                    r_post = conn.getresponse()
                    post_body = json.loads(r_post.read().decode("utf-8"))
                    post_ms = (time.perf_counter() - t0) * 1000
                    self.assertEqual(r_post.status, 202)
                    self.assertEqual(post_body["session_id"], payload["session_id"])

                    found = []
                    for _ in range(50):
                        conn.request("GET", f"/api/sessions?limit=5&target={payload['target']}")
                        r_get = conn.getresponse()
                        self.assertEqual(r_get.status, 200)
                        data = json.loads(r_get.read().decode("utf-8"))
                        if data["count"] >= 1:
                            found = data["sessions"]
                            break
                        time.sleep(0.02)
                finally:
                    conn.close()
            finally:
                httpd.shutdown()
                httpd.server_close()
                if prev_quiet is not None:
                    servidor_dev.DevRequestHandler.quiet_logs = prev_quiet

        self.assertEqual(len(found), 1)
        row = found[0]
        record("5_contrato_backend", "post_api_sessions", {
            "status": 202, "latencia_ms": round(post_ms, 2), "bytes": len(raw),
            "target": row["target"], "shot_count": row["shot_count"],
        })
        self.assertEqual(row["session_id"], payload["session_id"])
        self.assertEqual(row["target"], payload["target"])
        self.assertEqual(row["shot_count"], len(payload["shots"]))
        for key in ("points", "hitFactor", "time", "shots", "zoneCounts"):
            self.assertEqual(row["payload"][key], payload[key], key)

    def test_entrega4_frontend_envia_rodadas_ao_backend(self):
        """[Entrega 4] Front-end envia séries finalizadas via POST /api/sessions com keepalive."""
        pattern = r"fetch\(\s*['\"`][^'\"`]*api/sessions"
        hits = {p.name: len(re.findall(pattern, read(p))) for p in (APP_JS, BALLISTICS_JS)}
        record("5_contrato_backend", "fetch_api_sessions_no_frontend", hits)
        self.assertTrue(any(hits.values()), hits)
        self.assertIn("keepalive: true", read(BALLISTICS_JS))

    def test_entrega4_sync_round_envia_sem_duplicar_e_silent_fallback_offline(self):
        """[Entrega 4] stopCurrentRound/archiveAndPrepareNextRound disparam POST único e silenciam falha offline."""
        script = r"""
        const fs = require("fs");
        const vm = require("vm");
        const input = JSON.parse(fs.readFileSync(0, "utf8"));
        const calls = [];
        let mode = "ok";

        const sandbox = {
          console, Math, Number, String, Array, Object, JSON, Date,
          performance: { now: () => 1000 },
          crypto: { randomUUID: () => "sess-uuid-42" },
          fetch: (url, opts) => {
            calls.push({ url, opts });
            if (mode === "throw") throw new Error("Network disabled");
            if (mode === "reject") return Promise.reject(new Error("Offline APK"));
            return Promise.resolve({ ok: true, status: 202 });
          },
          module: { exports: {} },
          exports: {}
        };
        sandbox.globalThis = sandbox;
        vm.createContext(sandbox);
        vm.runInContext(fs.readFileSync(input.ballistics, "utf8"), sandbox);
        const TA = sandbox.module.exports;

        TA.initUI({ getSessionId: () => "sess-uuid-42" });

        // 0 tiros nao deve enviar POST
        TA.stopCurrentRound();
        const callsAfterEmpty = calls.length;

        // Rodada 1: stopCurrentRound envia 1x; archive logo em seguida nao duplica
        TA.syncShotsFromApp([
          { id: 1, x: 300, y: 400, split: "0.00", totalTime: 0.85 },
          { id: 2, x: 330, y: 380, split: "0.31", totalTime: 1.16 }
        ]);
        TA.stopCurrentRound();
        const callsAfterStop1 = calls.length;
        TA.archiveAndPrepareNextRound(false);
        const callsAfterArchive1 = calls.length;

        // Rodada 2 direto via archiveAndPrepareNextRound envia 1x (mesmo com fetch rejeitando offline)
        mode = "reject";
        TA.syncShotsFromApp([{ id: 1, x: 305, y: 405, split: "0.00", totalTime: 0.90 }]);
        TA.archiveAndPrepareNextRound(false);
        const callsAfterR2Reject = calls.length;

        // Rodada 3 com fetch lancando excecao sincrona nao quebra a UI
        mode = "throw";
        TA.syncShotsFromApp([{ id: 1, x: 295, y: 395, split: "0.00", totalTime: 1.05 }]);
        TA.stopCurrentRound();
        const callsAfterR3Throw = calls.length;

        const firstPayload = JSON.parse(calls[0].opts.body);
        const secondPayload = JSON.parse(calls[1].opts.body);
        console.log(JSON.stringify({
          callsAfterEmpty, callsAfterStop1, callsAfterArchive1,
          callsAfterR2Reject, callsAfterR3Throw,
          url: calls[0].url, method: calls[0].opts.method, keepalive: calls[0].opts.keepalive,
          firstPayload, secondPayload
        }));
        """
        app_js = APP_JS.read_text(encoding="utf-8")
        res = run_node(script, {"ballistics": str(BALLISTICS_JS)})
        self.assertEqual(res["callsAfterEmpty"], 0)
        self.assertEqual(res["callsAfterStop1"], 1)
        self.assertEqual(res["callsAfterArchive1"], 1)
        self.assertEqual(res["callsAfterR2Reject"], 2)
        self.assertEqual(res["callsAfterR3Throw"], 3)
        self.assertEqual(res["url"], "/api/sessions")
        self.assertEqual(res["method"], "POST")
        self.assertTrue(res["keepalive"])
        self.assertEqual(res["firstPayload"]["session_id"], "sess-uuid-42-r1")
        self.assertEqual(res["secondPayload"]["session_id"], "sess-uuid-42-r2")
        self.assertEqual(len(res["firstPayload"]["shots"]), 2)

    def test_entrega4_end_to_end_ballistics_para_servidor_dev(self):
        """[Entrega 4] Payload emitido por ballistics_echarts.js é aceito (202) e persistido no servidor_dev."""
        script = r"""
        const fs = require("fs");
        const vm = require("vm");
        const input = JSON.parse(fs.readFileSync(0, "utf8"));
        const captured = [];
        const sandbox = {
          console, Math, Number, String, Array, Object, JSON, Date,
          performance: { now: () => 2000 },
          fetch: (url, opts) => { captured.push({ url, body: opts.body }); return Promise.resolve({ status: 202 }); },
          module: { exports: {} },
          exports: {}
        };
        sandbox.globalThis = sandbox;
        vm.createContext(sandbox);
        vm.runInContext(fs.readFileSync(input.ballistics, "utf8"), sandbox);
        const TA = sandbox.module.exports;
        TA.initUI({ getSessionId: () => "e2e-session-01" });
        TA.syncShotsFromApp([
          { id: 1, x: 300, y: 400, split: "0.00", totalTime: 0.80 },
          { id: 2, x: 320, y: 390, split: "0.28", totalTime: 1.08 }
        ]);
        TA.stopCurrentRound();
        console.log(JSON.stringify({ body: captured[0].body }));
        """
        raw_body = run_node(script, {"ballistics": str(BALLISTICS_JS)})["body"]
        payload = json.loads(raw_body)
        cert_path, key_path = servidor_dev.gerar_certificado_autoassinado()
        ctx = servidor_dev.create_ssl_context(cert_path, key_path)
        client_ctx = ssl._create_unverified_context()
        with tempfile.TemporaryDirectory() as tmp_dir:
            httpd = servidor_dev.ThreadedHTTPSServer(
                ("127.0.0.1", 0), servidor_dev.DevRequestHandler, max_workers=4,
                db_path=Path(tmp_dir) / "sessions.db",
            )
            port = httpd.server_address[1]
            httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)
            prev_quiet = getattr(servidor_dev.DevRequestHandler, "quiet_logs", None)
            servidor_dev.DevRequestHandler.quiet_logs = True
            t = threading.Thread(target=httpd.serve_forever, daemon=True)
            t.start()
            try:
                conn = http.client.HTTPSConnection("127.0.0.1", port, context=client_ctx, timeout=5)
                try:
                    encoded = raw_body.encode("utf-8")
                    conn.request("POST", "/api/sessions", body=encoded,
                                 headers={"Content-Type": "application/json", "Content-Length": str(len(encoded))})
                    r_post = conn.getresponse()
                    r_post.read()
                    self.assertEqual(r_post.status, 202)

                    rows = []
                    for _ in range(50):
                        conn.request("GET", f"/api/sessions?limit=5&target={payload['target']}")
                        r_get = conn.getresponse()
                        data = json.loads(r_get.read().decode("utf-8"))
                        if data["count"] >= 1:
                            rows = data["sessions"]
                            break
                        time.sleep(0.02)
                finally:
                    conn.close()
            finally:
                httpd.shutdown()
                httpd.server_close()
                if prev_quiet is not None:
                    servidor_dev.DevRequestHandler.quiet_logs = prev_quiet

        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["session_id"], "e2e-session-01-r1")
        self.assertEqual(rows[0]["shot_count"], 2)

    def test_plano14_360virtu_dom_audio_e_autocalibracao(self):
        """[Plano 14] Valida perfis 360Virtu, banner 4 Cores, áudios offline e auto-calibração na Aba Ajustes."""
        html = (BASE_DIR / "edit" / "src" / "index.html").read_text(encoding="utf-8")
        for opt in ("OLIMPICO_360", "CORES_360", "SILHUETA_360"):
            self.assertIn(f'value="{opt}"', html)
        for dom_id in ("four-colors-banner", "btn-auto-calibrate-laser", "auto-calibrate-status"):
            self.assertIn(f'id="{dom_id}"', html)

        audio_dir = BASE_DIR / "edit" / "src" / "assets" / "audio"
        for wav in ("Amarelo.wav", "Azul.wav", "Verde.wav", "Vermelho.wav"):
            self.assertTrue((audio_dir / wav).is_file(), f"Audio ausente: {wav}")

        app_js = (BASE_DIR / "edit" / "src" / "app.js").read_text(encoding="utf-8")
        self.assertIn("function autoCalibrateLaserEnvironment", app_js)
        self.assertIn("function computeAutoCalibrationFromPeaks", app_js)

        # Valida cálculo puro de calibração (limites [165, 248] e [18, 85])
        js_code = """
        const fs = require('fs');
        const vm = require('vm');
        const code = fs.readFileSync('edit/src/app.js', 'utf8');
        const fnMatch = code.match(/function computeAutoCalibrationFromPeaks\\([\\s\\S]*?\\n\\}/);
        if (!fnMatch) throw new Error('computeAutoCalibrationFromPeaks nao encontrada');
        const sandbox = {};
        vm.runInNewContext(fnMatch[0], sandbox);
        console.log(JSON.stringify({
          low: sandbox.computeAutoCalibrationFromPeaks(110, 2),
          mid: sandbox.computeAutoCalibrationFromPeaks(185, 24),
          high: sandbox.computeAutoCalibrationFromPeaks(250, 90)
        }));
        """
        proc = subprocess.run(["node", "-e", js_code], cwd=BASE_DIR, capture_output=True, text=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        res = json.loads(proc.stdout)
        self.assertEqual(res["low"], {"threshold": 165, "colorPurity": 18})
        self.assertEqual(res["mid"], {"threshold": 200, "colorPurity": 38})
        self.assertEqual(res["high"], {"threshold": 248, "colorPurity": 85})

    def test_plano15_minimalista_nickelfox_e_3_alvos(self):
        """[Plano 15] Valida redesign Dark Nativo Nickelfox (#171821/#21222D/#A9DFD8), 3 alvos 360Virtu e DICT_5X5_250."""
        html = read(INDEX_HTML)
        self.assertIn('<body class="dark-mode">', html)
        self.assertIn('id="btn-theme-quick"', html)
        self.assertIn("Target Studio", html)
        self.assertIn("kpi-icon-badge", html)

        sel_match = re.search(
            r'<select[^>]*id="target-profile-select"[^>]*>(.*?)</select>',
            html,
            flags=re.S,
        )
        self.assertIsNotNone(sel_match)
        options = re.findall(r'<option\s+value="([^"]+)"', sel_match.group(1))
        self.assertEqual(options, ["AUTO", "OLIMPICO_360", "CORES_360", "SILHUETA_360"])

        css = strip_css_comments(read(STYLE_CSS))
        for token in (
            "#171821",
            "#21222D",
            "#2B2B36",
            "#A9DFD8",
            "#FCB859",
            "#56C6F6",
            "#F66B79",
            "#6FC666",
            "#008572",
            "--card-shadow: none",
            ".hf-chip",
        ):
            self.assertIn(token, css)

        ballistics = read(BALLISTICS_JS)
        self.assertIn("detectedProfile: 'OLIMPICO_360'", ballistics)
        self.assertIn("roundCap: false", ballistics)
        self.assertIn("borderRadius: 6", ballistics)
        self.assertIn("accent: '#A9DFD8'", ballistics)
        self.assertIn("hf-chip", ballistics)

        app_js = read(APP_JS)
        self.assertIn("function syncThemeUI", app_js)
        self.assertIn("btnThemeQuick", app_js)

        aruco_res = run_node(
            "const fs = require('fs'); const input = JSON.parse(fs.readFileSync(0, 'utf8')); "
            "require(input.dicts); require(input.aruco); "
            "const det = new global.ArUcoUniversalDetector(); "
            "console.log(JSON.stringify({ active: det.activeDictionaryName, cascade: det.searchCascade }));",
            {"dicts": str(SRC_DIR / "lib" / "aruco_dictionaries.js"), "aruco": str(ARUCO_JS)},
        )
        self.assertEqual(aruco_res["active"], "DICT_5X5_250")
        self.assertEqual(
            aruco_res["cascade"],
            ["DICT_4X4_250", "DICT_5X5_250", "DICT_6X6_250", "DICT_7X7_250"],
        )

    def test_plano16_multiusuario_headers_e_zero_simulacao_clique(self):
        """[Plano 16] Valida remoção de simulação de clique e anti-colisão dos headers."""
        html = read(INDEX_HTML)
        app_js = read(APP_JS)
        ballistics = read(BALLISTICS_JS)

        # 1. Remoção total de #hit-animation-canvas / spawnHitAnimation / updateHitAnimations
        for removed_sym in (
            "hit-animation-canvas",
            "hitAnimationCanvas",
            "hitAnimCtx",
            "spawnHitAnimation",
            "updateHitAnimations",
            "hitAnimations",
        ):
            self.assertNotIn(removed_sym, app_js)
            self.assertNotIn(removed_sym, html)

        # 2. Guarda estrita zero-disparo-por-clique
        self.assertNotRegex(
            app_js,
            r"(?:targetCanvas|cameraCanvas|chartTargetMap)\s*\.\s*addEventListener\s*\(\s*['\"](?:click|pointerdown|mousedown|touchstart)['\"][^)]*?(?:registrarDisparo|recordTargetPlaneShot)",
        )
        self.assertNotRegex(
            ballistics,
            r"addEventListener\s*\(\s*['\"](?:click|pointerdown|mousedown|touchstart)['\"][^)]*?(?:registrarDisparo|recordTargetPlaneShot)",
        )
        self.assertIn("if (!state.manualCalibrationMode) return;", app_js)

        # 3. Fluxo multi-usuário e payload com user_id/user_name
        for sym in ("getUserIdentity", "sendUserHeartbeat", "refreshActiveUsersList", "/api/users/heartbeat", "/api/users"):
            self.assertIn(sym, app_js)
        for sym in ("_resolveUserIdentity", "user_id:", "user_name:"):
            self.assertIn(sym, ballistics)

        node_res = run_node(
            r"""
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));
            const sent = [];
            const sandbox = {
              console, Math, Number, String, Array, Object, JSON, Date,
              performance: { now: () => 3000 },
              fetch: (url, opts) => { sent.push({ url, body: JSON.parse(opts.body) }); return Promise.resolve({ ok: true, status: 202 }); },
              module: { exports: {} },
              exports: {}
            };
            sandbox.globalThis = sandbox;
            vm.createContext(sandbox);
            vm.runInContext(fs.readFileSync(input.ballistics, "utf8"), sandbox);
            const TA = sandbox.module.exports;
            TA.initUI({
              getSessionId: () => "multi-sess-1",
              getUserIdentity: () => ({ userId: "usr-baia-02", userName: "Atirador Baia 02" })
            });
            TA.syncShotsFromApp([{ id: 1, x: 300, y: 400, split: "0.00", totalTime: 0.75 }]);
            TA.stopCurrentRound();
            console.log(JSON.stringify(sent[0].body));
            """,
            {"ballistics": str(BALLISTICS_JS)},
        )
        self.assertEqual(node_res["user_id"], "usr-baia-02")
        self.assertEqual(node_res["user_name"], "Atirador Baia 02")

        # 4. Escala Nickelfox (6px-16px) e blindagem anti-colisão dos 6 grupos de headers
        css = strip_css_comments(read(STYLE_CSS))
        for token in (
            "--radius-header: 16px",
            "--radius-card: 14px",
            "--radius-panel: 12px",
            "--radius-nav: 10px",
            "--radius-control: 8px",
            "--radius-badge: 6px",
            "@media (min-width: 1080px) and (max-width: 1279px)",
            ".input-clean",
        ):
            self.assertIn(token, css)

        for selector in (
            ".site-header",
            ".card-header-clean",
            ".camera-telemetry-strip",
            ".round-header-top",
            ".four-colors-header",
            ".shots-history-header",
            ".stats-hero",
            ".slider-header",
        ):
            block = extract_css_block(css, re.escape(selector))
            self.assertIn("flex-wrap: wrap", block, f"{selector} deve conter flex-wrap: wrap")

        guide_block = extract_css_block(css, r"\.guide-label")
        self.assertIn("white-space: normal", guide_block)
        scroll_block = extract_css_block(css, r"\.shots-table-scroll")
        self.assertIn("overflow-x: auto", scroll_block)

    def test_plano17_etapa1_2_3_contratos_e_imu_wake_lock(self):
        """[Plano 17] Valida limpeza visual, #chart-splits-timeline, #btn-master-start, câmera manual, Wake Lock e IMU."""
        html = read(INDEX_HTML)
        app_js = read(APP_JS)
        ballistics = read(BALLISTICS_JS)

        for removed_id in (
            "badge-active-users",
            "target-recognition-info",
            "stat-extreme-spread",
            "stat-mean-radius",
            "shooter-name-input",
            "server-users-pill",
            "darkModeToggle",
            "btn-start-round",
            "btn-new-round",
            "btn-clear-shots",
            "btn-clear-shots-stats",
        ):
            self.assertNotIn(f'id="{removed_id}"', html)
        self.assertNotIn('class="header-brand"', html)

        for required_id in (
            "chart-splits-timeline",
            "btn-start-aruco-calibration",
            "btn-stop-camera",
            "btn-master-start",
        ):
            self.assertIn(f'id="{required_id}"', html)

        for sym in (
            "ScreenKeepAwake",
            "shutdownCamera",
            "syncArucoCalibrationButtonUI",
            "requestImuPermissions",
            "handleDeviceMotion",
            "runOpticalDriftWatchdog",
            "onCameraMotionOrDriftDetected",
        ):
            self.assertIn(sym, app_js)
        self.assertNotIn("handleDeviceOrientation", app_js)

        self.assertIn("buildSplitsTimelineOption", ballistics)
        self.assertIn("atualizarBotaoStart", ballistics)
        self.assertIn("toggleStart", ballistics)

        script = r"""
        const fs = require("fs");
        const vm = require("vm");
        const input = JSON.parse(fs.readFileSync(0, "utf8"));
        let stopCalls = 0;
        const ctx = {
          state: {
            isTargetLocked: true,
            isAutoRecalibrating: false,
            laserDetectionPaused: false,
            opticalWatchdogPending: true,
            imuStableSince: 123,
            isStreaming: true,
            stabilityMonitorId: null,
            autoRecalibTimeoutId: null,
          },
          cameraArucoState: { textContent: "" },
          diagnosticsPanel: { textContent: "" },
          window: { TargetAnalytics: { stopCurrentRound() { stopCalls += 1; } } },
          performance: { now: () => 1000 },
          updateStatusBadge() {},
          playHitBeep() {},
          clearInterval,
          clearTimeout,
          setInterval: () => 1,
          setTimeout: () => 2,
        };
        vm.createContext(ctx);
        vm.runInContext(
          input.normFn + "\n" + input.clearFn + "\n" + input.motionFn,
          ctx
        );
        const deltaWrap = ctx.normalizeAngleDeltaDeg(359, 2);
        ctx.onCameraMotionOrDriftDetected("imu_motion");
        console.log(JSON.stringify({
          deltaWrap,
          paused: ctx.state.laserDetectionPaused,
          recalib: ctx.state.isAutoRecalibrating,
          stopCalls,
          statusText: ctx.cameraArucoState.textContent
        }));
        """
        app_js = APP_JS.read_text(encoding="utf-8")
        res = run_node(script, {
            "normFn": extract_js_function(app_js, "normalizeAngleDeltaDeg"),
            "clearFn": extract_js_function(app_js, "clearAutoRecalibTimers"),
            "motionFn": extract_js_function(app_js, "onCameraMotionOrDriftDetected"),
        })
        self.assertEqual(res["deltaWrap"], 3)
        self.assertTrue(res["paused"])
        self.assertTrue(res["recalib"])
        self.assertEqual(res["stopCalls"], 1)
        self.assertEqual(res["statusText"], "MOVIMENTO — ESTABILIZANDO")

    def test_plano17_revisao_usuario_5_correcoes(self):
        """[Plano 17 - Revisão] Valida drag livre do START, remoção textos legados/800ms e tabelas abaixo do Mapa."""
        html = read(INDEX_HTML)
        app_js = read(APP_JS)
        ballistics = read(BALLISTICS_JS)

        # Item 2: sem INICIAR RODADA ou NOVA RODADA em ballistics_echarts.js
        self.assertNotIn("INICIAR RODADA", ballistics)
        self.assertNotIn("NOVA RODADA", ballistics)
        self.assertIn("Clique em START para sortear as 6 séries de cores.", ballistics)

        # Item 4: texto 800ms removido da interface
        self.assertNotIn("Amostra 800ms", html)
        self.assertNotIn("800ms", app_js.split("autoCalibrateLaserEnvironment")[1].split("finally")[0])

        # Item 3: .stats-tables-row posicionada dentro de .stats-left-col logo abaixo de #chart-target-map
        idx_map = html.index('id="chart-target-map"')
        idx_tables = html.index('class="stats-tables-row"')
        idx_right = html.index('class="stats-right-col"')
        self.assertLess(idx_map, idx_tables)
        self.assertLess(idx_tables, idx_right)

        # Item 1: initMasterStartDraggable usa Pointer Events, posicionamento livre (sem snapToEdge) e nao trava click
        drag_fn = extract_js_function(app_js, "initMasterStartDraggable")
        self.assertNotIn("snapToEdge", drag_fn)
        self.assertIn("pointerdown", drag_fn)
        self.assertIn("setPointerCapture", drag_fn)

        drag_script = r"""
        const fs = require("fs");
        const vm = require("vm");
        const input = JSON.parse(fs.readFileSync(0, "utf8"));
        const btnListeners = {};
        const winListeners = {};
        const btnMasterStart = {
          style: {},
          dataset: {},
          offsetWidth: 68,
          offsetHeight: 68,
          classList: {
            set: new Set(),
            add(c) { this.set.add(c); },
            remove(c) { this.set.delete(c); },
            contains(c) { return this.set.has(c); }
          },
          getBoundingClientRect: () => ({ left: 1200, top: 600, width: 68, height: 68 }),
          setPointerCapture() {},
          hasPointerCapture: () => true,
          releasePointerCapture() {},
          addEventListener(ev, fn) {
            if (!btnListeners[ev]) btnListeners[ev] = [];
            btnListeners[ev].push(fn);
          }
        };
        const ctx = {
          btnMasterStart,
          PointerEvent: function() {},
          window: {
            innerWidth: 1280,
            innerHeight: 720,
            PointerEvent: function() {},
            getComputedStyle: () => ({ display: "none" }),
            addEventListener(ev, fn) {
              if (!winListeners[ev]) winListeners[ev] = [];
              winListeners[ev].push(fn);
            }
          },
          document: { querySelector: () => null },
          setTimeout: (fn) => 1,
          clearTimeout: () => {}
        };
        vm.createContext(ctx);
        vm.runInContext(input.dragFn + "\ninitMasterStartDraggable();", ctx);

        // Simula arraste de (1220, 620) para (920, 420)
        btnListeners.pointerdown[0]({ pointerType: "mouse", button: 0, clientX: 1220, clientY: 620, pointerId: 1 });
        winListeners.pointermove[0]({ clientX: 920, clientY: 420, pointerId: 1 });
        winListeners.pointerup[0]({ pointerId: 1 });

        const posAfterDrag = { left: btnMasterStart.style.left, top: btnMasterStart.style.top };
        // Click imediatamente apos drag deve ser bloqueado e limpar justDragged
        let stoppedProp = false;
        btnListeners.click[0]({ preventDefault() {}, stopImmediatePropagation() { stoppedProp = true; } });
        const justDraggedAfterClick = btnMasterStart.dataset.justDragged;

        console.log(JSON.stringify({ posAfterDrag, stoppedProp, justDraggedAfterClick }));
        """
        app_js = APP_JS.read_text(encoding="utf-8")
        res = run_node(drag_script, {"dragFn": drag_fn})
        self.assertEqual(res["posAfterDrag"], {"left": "900px", "top": "400px"})
        self.assertTrue(res["stoppedProp"])
        self.assertEqual(res["justDraggedAfterClick"], "0")

    def test_plano17_revisao_usuario_6_limpeza_e_mapa_responsivo(self):
        """[Plano 17 - Revisão 6] Valida remoção de Comparativo multidimensional, % rodadas, coordenadas, Mapa 3:4 e desenho unificado."""
        html = read(INDEX_HTML)
        css = strip_css_comments(read(STYLE_CSS))
        app_js = read(APP_JS)
        ballistics = read(BALLISTICS_JS)

        self.assertNotIn("Comparativo multidimensional", html)
        self.assertNotIn("target-last-xy", html)
        self.assertNotIn("stat-last-coord", html)
        self.assertNotIn("Coord (X, Y)", html)
        self.assertIn('id="shots-history-body"', html)
        self.assertIn('id="rounds-history-body"', html)

        self.assertNotIn("targetLastXy", app_js)
        self.assertNotIn("statLastCoord", app_js)
        self.assertNotIn("${s.x}, ${s.y}", app_js)

        target_box_block = extract_css_block(css, r"\.echarts-target-box")
        self.assertIn("aspect-ratio: 3 / 4", target_box_block)
        self.assertIn("height: auto", target_box_block)

        self.assertIn("getCanonicalTargetShapes", ballistics)
        self.assertIn("drawCanonicalTarget", ballistics)
        self.assertIn("drawCanonicalShotsAndMpi", ballistics)
        self.assertIn("drawCanonicalTarget", app_js)
        self.assertIn("drawCanonicalShotsAndMpi", app_js)
        self.assertNotIn("Área ${area.areaPct}%", ballistics)

        node_res = run_node(
            r"""
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));
            const tbodyRounds = { innerHTML: "" };
            const canvasOps = [];
            const mockCtx = {
              save() {}, restore() {}, scale() {},
              fillRect() {}, strokeRect() {}, beginPath() {}, closePath() {},
              moveTo() {}, lineTo() {}, stroke() {}, fill() {}, fillText() {},
              ellipse(...args) { canvasOps.push({ op: "ellipse", args }); },
              arc(...args) { canvasOps.push({ op: "arc", args }); },
              setLineDash() {},
            };
            const sandbox = {
              console, Math, Number, String, Array, Object, JSON, Date,
              performance: { now: () => 5000 },
              document: {
                body: { classList: { contains: () => true } },
                getElementById: (id) => (id === "rounds-history-body" ? tbodyRounds : null),
              },
              module: { exports: {} },
              exports: {},
            };
            sandbox.globalThis = sandbox;
            vm.createContext(sandbox);
            vm.runInContext(fs.readFileSync(input.ballistics, "utf8"), sandbox);
            const TA = sandbox.module.exports;
            TA.getState().roundsHistory.push({
              roundNumber: 1, profile: "OLIMPICO_360", shotCount: 3, points: 28, accuracyPct: 93, time: 2.5, hitFactor: 11.2
            });
            TA.renderRoundsHistoryTable();
            TA.drawCanonicalTarget(mockCtx, 600, 800, { drawBackground: true, drawGrid: true });
            TA.drawCanonicalShotsAndMpi(mockCtx, [
              { x: 300, y: 395, zone: "10", timestamp: 4500 },
              { x: 310, y: 400, zone: "9", timestamp: 4800 }
            ], 5000);
            console.log(JSON.stringify({
              roundsHtml: tbodyRounds.innerHTML,
              ellipseCount: canvasOps.filter(o => o.op === "ellipse").length,
              arcCount: canvasOps.filter(o => o.op === "arc").length,
            }));
            """,
            {"ballistics": str(BALLISTICS_JS)},
        )
        self.assertIn("<strong>28</strong>", node_res["roundsHtml"])
        self.assertIn("progress-track", node_res["roundsHtml"])
        self.assertIn("93%", node_res["roundsHtml"])
        self.assertEqual(node_res["ellipseCount"], 11)
        self.assertGreaterEqual(node_res["arcCount"], 4)

    def test_etapa1_gate_start_bloqueia_laser_fora_de_running_e_reseta_bg_no_start(self):
        """[Plano 18 - Etapa 1] Laser só arma em roundState === 'running' e dispara reset-bg no START."""
        app_js = APP_JS.read_text(encoding="utf-8")
        res = run_node(
            r"""
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            let mockRoundState = "idle";
            let mockBlocked = false;
            let shotsRecorded = [];
            let workerPosts = [];
            let registeredHits = [];

            const ctx = {
              Array, ArrayBuffer, Uint8ClampedArray, Map, Math, Number,
              performance: { now: () => 5000 },
              workersSupported: true,
              laserWorker: { postMessage(msg) { workerPosts.push(msg); } },
              cameraCanvas: { width: 640, height: 480 },
              extractLaserRoiImageData(sx, sy, rw, rh) {
                return { data: new Uint8ClampedArray(rw * rh * 4) };
              },
              copyIntoRecycledBuffer: () => null,
              registrarDisparo(x, y, t) { registeredHits.push({ x, y, t }); },
              playHitBeep() {},
              syncSimpleShotUI() {},
              renderShotsTable() {},
              redrawTargetView() {},
              diagnosticsPanel: { textContent: "" },
              state: {
                laserDetectionPaused: false,
                isAutoRecalibrating: false,
                laserWorkerBusy: false,
                recycledLaserBuffer: null,
                laserWarmupUntil: 0,
                targetWidth: 600,
                targetHeight: 800,
                shots: [],
                lastShotTimestamp: 0,
                threshold: 210,
                colorPurity: 38,
                cooldownMs: 95,
              },
              window: {
                TargetAnalytics: {
                  getState: () => ({ roundState: mockRoundState }),
                  isInputBlocked: () => mockBlocked,
                  enrichAndRecordShot: (s) => shotsRecorded.push(s),
                },
              },
              console: { warn() {} },
            };
            vm.createContext(ctx);
            vm.runInContext(
              input.fns.isLaserArmedByRound + "\n" +
              input.fns.handleLaserResult + "\n" +
              input.fns.detectLaserImpulse + "\n" +
              input.fns.recordTargetPlaneShot,
              ctx
            );

            const armedByState = {};
            for (const st of ["idle", "preparing", "stopped", "running"]) {
              mockRoundState = st;
              mockBlocked = false;
              armedByState[st] = ctx.isLaserArmedByRound();
            }
            mockRoundState = "running";
            mockBlocked = true;
            armedByState.runningBlocked = ctx.isLaserArmedByRound();

            // Fora de running: detectLaserImpulse, handleLaserResult e recordTargetPlaneShot devem bloquear
            mockRoundState = "idle";
            mockBlocked = false;
            ctx.detectLaserImpulse(1000);
            ctx.handleLaserResult({ data: { type: "detect-result", payload: { hit: true, camX: 100, camY: 120 } } });
            ctx.recordTargetPlaneShot(300, 400, 100, 120, 1000);
            const blockedCounts = {
              workerPosts: workerPosts.length,
              registeredHits: registeredHits.length,
              shotsRecorded: shotsRecorded.length,
            };

            // Em running: deve liberar os 3 pontos
            mockRoundState = "running";
            ctx.detectLaserImpulse(2000);
            ctx.handleLaserResult({ data: { type: "detect-result", payload: { hit: true, camX: 100, camY: 120 } } });
            ctx.recordTargetPlaneShot(300, 400, 100, 120, 2000);
            const runningCounts = {
              workerPosts: workerPosts.length,
              registeredHits: registeredHits.length,
              shotsRecorded: shotsRecorded.length,
            };

            // Verifica guarda sem trava e hook onRoundStart no TargetAnalytics.startOrStopRound()
            let roundStartCalls = 0;
            let blockedNoTargetMsg = null;
            let targetLocked = false;
            const scheduledTimers = [];
            const taSandbox = {
              console, Math, Number, String, Array, Object, JSON, Date,
              performance: { now: () => 5000 },
              setTimeout: (fn) => { scheduledTimers.push(fn); return scheduledTimers.length; },
              clearTimeout: () => {},
              requestAnimationFrame: () => 1,
              cancelAnimationFrame: () => {},
              document: {
                body: { classList: { contains: (c) => c === "is-target-locked" && targetLocked } },
                getElementById: () => null,
              },
              module: { exports: {} },
              exports: {},
            };
            taSandbox.globalThis = taSandbox;
            vm.createContext(taSandbox);
            vm.runInContext(fs.readFileSync(input.ballistics, "utf8"), taSandbox);
            const TA = taSandbox.module.exports;
            TA.initUI({
              isTargetLocked: () => targetLocked,
              onStartBlockedNoTarget: (msg) => { blockedNoTargetMsg = msg; },
              onRoundStart: () => { roundStartCalls += 1; },
            });
            TA.startOrStopRound();
            if (TA.getState().roundState !== "idle" || blockedNoTargetMsg !== "Trave o alvo antes de iniciar") {
              throw new Error("startOrStopRound sem trava deveria bloquear e avisar");
            }
            targetLocked = true;
            TA.startOrStopRound();
            const beforeStartTimer = {
              roundState: TA.getState().roundState,
              roundStartCalls,
            };
            scheduledTimers[0]();
            const afterStartTimer = {
              roundState: TA.getState().roundState,
              roundStartCalls,
            };

            console.log(JSON.stringify({
              armedByState,
              blockedCounts,
              runningCounts,
              beforeStartTimer,
              afterStartTimer,
            }));
            """,
            {
                "fns": {
                    "isLaserArmedByRound": extract_js_function(app_js, "isLaserArmedByRound"),
                    "handleLaserResult": extract_js_function(app_js, "handleLaserResult"),
                    "detectLaserImpulse": extract_js_function(app_js, "detectLaserImpulse"),
                    "recordTargetPlaneShot": extract_js_function(app_js, "recordTargetPlaneShot"),
                },
                "ballistics": str(BALLISTICS_JS),
            },
        )
        self.assertFalse(res["armedByState"]["idle"])
        self.assertFalse(res["armedByState"]["preparing"])
        self.assertFalse(res["armedByState"]["stopped"])
        self.assertTrue(res["armedByState"]["running"])
        self.assertFalse(res["armedByState"]["runningBlocked"])
        self.assertEqual(res["blockedCounts"], {"workerPosts": 0, "registeredHits": 0, "shotsRecorded": 0})
        self.assertEqual(res["runningCounts"], {"workerPosts": 1, "registeredHits": 1, "shotsRecorded": 1})
        self.assertEqual(res["beforeStartTimer"], {"roundState": "preparing", "roundStartCalls": 0})
        self.assertEqual(res["afterStartTimer"], {"roundState": "running", "roundStartCalls": 1})

    def test_etapa2_imu_sliders_e_reacao_dois_niveis(self):
        """[Plano 18 - Etapa 2] Valida slider analógico do Acelerômetro (sem giroscópio/inclinação), limiar dinâmico e reação em 2 níveis."""
        html = read(INDEX_HTML)
        app_js = APP_JS.read_text(encoding="utf-8")

        for required_id in (
            "imu-sensitivity-block",
            "slider-imu-accel",
            "imu-accel-val",
            "btn-reset-imu-defaults",
        ):
            self.assertIn(f'id="{required_id}"', html)

        for removed_id in (
            "slider-imu-gyro",
            "imu-gyro-val",
            "slider-imu-orient",
            "imu-orient-val",
        ):
            self.assertNotIn(f'id="{removed_id}"', html)

        self.assertIn('id="slider-imu-accel" min="0.2" max="3.0" step="0.1" value="0.7"', html)

        res = run_node(
            r"""
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            let workerPosts = [];
            let driftCalls = [];
            let scheduledTimers = [];

            const ctx = {
              Math, Number, String,
              performance: { now: () => 5000 },
              setTimeout: (fn, ms) => {
                const id = scheduledTimers.length + 1;
                scheduledTimers.push({ id, fn, ms });
                return id;
              },
              clearTimeout: (id) => {
                scheduledTimers = scheduledTimers.filter(t => t.id !== id);
              },
              laserWorker: { postMessage(msg) { workerPosts.push(msg); } },
              diagnosticsPanel: { textContent: "" },
              state: {
                imuMonitoringActive: true,
                imuHasData: false,
                isTargetLocked: true,
                isAutoRecalibrating: false,
                laserDetectionPaused: false,
                arucoLossPaused: false,
                imuMicroTremorPaused: false,
                imuMicroTremorTimerId: null,
                imuMicroTremorLastAt: 0,
                imuMotionStreak: 0,
                imuStableSince: 0,
                imuGravity: { x: 0, y: 0, z: 0, initialized: false },
                laserBgBuffer: new Float32Array(3),
                laserWasActive: true,
                imuConfig: {
                  accelThreshold: 0.7,
                },
              },
              onCameraMotionOrDriftDetected(reason) {
                driftCalls.push(reason);
              },
            };
            vm.createContext(ctx);
            vm.runInContext(
              "const DEFAULT_IMU_CONFIG = { accelThreshold: 0.7 };\n" +
              input.fns.getImuThresholds + "\n" +
              input.fns.triggerImuMicroTremorPause + "\n" +
              input.fns.handleDeviceMotion,
              ctx
            );

            const defaultThresholds = ctx.getImuThresholds();

            // Rotacao pura (giroscopio) nao deve disparar alerta (apenas acelerometro ativo)
            ctx.handleDeviceMotion({ acceleration: { x: 0.05, y: 0, z: 0 }, rotationRate: { alpha: 90, beta: 90, gamma: 90 } });
            const gyroIgnoredPaused = ctx.state.laserDetectionPaused;

            // Nível 1: 1 leitura acima do limiar (0.9 > 0.7) pausa imediatamente e reseta bgBuffer
            ctx.handleDeviceMotion({ acceleration: { x: 0.9, y: 0, z: 0 }, rotationRate: { alpha: 0, beta: 0, gamma: 0 } });
            const afterMicroTremor = {
              paused: ctx.state.laserDetectionPaused,
              microPaused: ctx.state.imuMicroTremorPaused,
              bgNull: ctx.state.laserBgBuffer === null,
              resetBgCount: workerPosts.filter(m => m.type === "reset-bg").length,
              driftCount: driftCalls.length,
              timerMs: scheduledTimers[0]?.ms,
            };

            // Leitura calma seguida da expiração do timer de ~400ms retoma detecção
            ctx.handleDeviceMotion({ acceleration: { x: 0.1, y: 0, z: 0 }, rotationRate: { alpha: 0, beta: 0, gamma: 0 } });
            scheduledTimers[0].fn();
            const afterRecovery = {
              paused: ctx.state.laserDetectionPaused,
              microPaused: ctx.state.imuMicroTremorPaused,
              resetBgCount: workerPosts.filter(m => m.type === "reset-bg").length,
            };

            // Ajuste dinâmico do slider: elevar accelThreshold para 2.0 ignora 0.9 m/s²
            ctx.state.imuConfig.accelThreshold = 2.0;
            ctx.handleDeviceMotion({ acceleration: { x: 0.9, y: 0, z: 0 }, rotationRate: { alpha: 0, beta: 0, gamma: 0 } });
            const withHigherThresholdPaused = ctx.state.laserDetectionPaused;

            // Nível 2: 2 leituras consecutivas acima do limiar acionam onCameraMotionOrDriftDetected
            ctx.handleDeviceMotion({ acceleration: { x: 2.3, y: 0, z: 0 }, rotationRate: { alpha: 0, beta: 0, gamma: 0 } });
            ctx.handleDeviceMotion({ acceleration: { x: 2.3, y: 0, z: 0 }, rotationRate: { alpha: 0, beta: 0, gamma: 0 } });

            console.log(JSON.stringify({
              defaultThresholds,
              gyroIgnoredPaused,
              afterMicroTremor,
              afterRecovery,
              withHigherThresholdPaused,
              driftCalls,
            }));
            """,
            {
                "fns": {
                    "getImuThresholds": extract_js_function(app_js, "getImuThresholds"),
                    "triggerImuMicroTremorPause": extract_js_function(app_js, "triggerImuMicroTremorPause"),
                    "handleDeviceMotion": extract_js_function(app_js, "handleDeviceMotion"),
                }
            },
        )
        self.assertAlmostEqual(res["defaultThresholds"]["accelLimit"], 0.7, places=2)
        self.assertNotIn("gyroLimit", res["defaultThresholds"])
        self.assertNotIn("orientLimit", res["defaultThresholds"])
        self.assertFalse(res["gyroIgnoredPaused"])
        self.assertTrue(res["afterMicroTremor"]["paused"])
        self.assertTrue(res["afterMicroTremor"]["microPaused"])
        self.assertTrue(res["afterMicroTremor"]["bgNull"])
        self.assertEqual(res["afterMicroTremor"]["resetBgCount"], 1)
        self.assertEqual(res["afterMicroTremor"]["driftCount"], 0)
        self.assertEqual(res["afterMicroTremor"]["timerMs"], 400)
        self.assertFalse(res["afterRecovery"]["paused"])
        self.assertFalse(res["afterRecovery"]["microPaused"])
        self.assertEqual(res["afterRecovery"]["resetBgCount"], 2)
        self.assertFalse(res["withHigherThresholdPaused"])
        self.assertEqual(res["driftCalls"], ["imu_motion"])

    def test_etapa3_watchdog_optico_continuo_e_pausa_aruco_perdido(self):
        """[Plano 18 - Etapa 3 / Plano 20] Valida watchdog óptico na aba Alvo, intervalo otimizado, limiar 6px e < 4 ArUcos."""
        app_js = APP_JS.read_text(encoding="utf-8")
        self.assertIn("opticalWatchdogIntervalMs: 800", app_js)

        res = run_node(
            r"""
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            let workerPosts = [];
            let driftCalls = [];
            let drawCameraCalls = [];
            let watchdogGets = 0;
            let cameraGets = 0;

            const refCorners = {
              tl: { x: 100, y: 100 },
              tr: { x: 200, y: 100 },
              br: { x: 200, y: 200 },
              bl: { x: 100, y: 200 },
              modelName: "OLIMPICO_360"
            };

            const ctx = {
              Math,
              document: {
                body: { classList: { contains: (cls) => cls === "tab-alvo" } }
              },
              video: { readyState: 4 },
              watchdogCanvas: { width: 0, height: 0 },
              watchdogCtx: {
                getImageData(x, y, w, h) {
                  watchdogGets += 1;
                  return { data: new Uint8ClampedArray(w * h * 4), source: "watchdog" };
                }
              },
              cameraCtx: {
                getImageData(x, y, w, h) {
                  cameraGets += 1;
                  return { data: new Uint8ClampedArray(w * h * 4), source: "camera" };
                }
              },
              drawCameraView(c, w, h) {
                drawCameraCalls.push({ isWatchdog: c === ctx.watchdogCtx, w, h });
              },
              laserWorker: { postMessage(msg) { workerPosts.push(msg); } },
              updateStatusBadge() {},
              cameraArucoState: { textContent: "" },
              diagnosticsPanel: { textContent: "" },
              state: {
                isTargetLocked: true,
                isAutoRecalibrating: false,
                laserDetectionPaused: false,
                imuMicroTremorPaused: false,
                arucoLossPaused: false,
                arucoLossStreak: 0,
                opticalWatchdogDriftStreak: 0,
                laserBgBuffer: new Float32Array(3),
                laserWasActive: true,
                targetCorners: refCorners,
              },
              onCameraMotionOrDriftDetected(reason) {
                driftCalls.push(reason);
              },
            };
            vm.createContext(ctx);
            vm.runInContext(
              input.fns.captureOpticalWatchdogImageData + "\n" +
              input.fns.evaluateOpticalDrift,
              ctx
            );

            // 1. Em tab-alvo com alvo travado, captura do video via watchdogCanvas
            const captured = ctx.captureOpticalWatchdogImageData(640, 480);

            // 2. Calibração manual ignora verificação de ArUcos
            ctx.state.targetCorners = { ...refCorners, modelName: "CALIBRACAO MANUAL" };
            ctx.evaluateOpticalDrift(null);
            const manualPaused = ctx.state.arucoLossPaused;

            // 3. Volta para alvo ArUco: < 4 ArUcos NÃO pausa nem recalibra (comportamento restaurado)
            ctx.state.targetCorners = refCorners;
            ctx.evaluateOpticalDrift(null);
            ctx.evaluateOpticalDrift(null);
            const afterLoss = {
              arucoLossPaused: ctx.state.arucoLossPaused,
              laserPaused: ctx.state.laserDetectionPaused,
              bgNull: ctx.state.laserBgBuffer === null,
              driftCount: driftCalls.length,
            };

            // 4. Retorno íntegro dos 4 ArUcos mantém detecção ativa
            ctx.evaluateOpticalDrift({
              tl: { x: 101, y: 100 },
              tr: { x: 201, y: 100 },
              br: { x: 200, y: 201 },
              bl: { x: 100, y: 200 },
            });
            const afterRestore = {
              arucoLossPaused: ctx.state.arucoLossPaused,
              laserPaused: ctx.state.laserDetectionPaused,
              resetBgCount: workerPosts.filter(m => m.type === "reset-bg").length,
            };

            // 5. 2 ciclos consecutivos com avgDrift > 6px (7px) dispara optical_drift
            ctx.state.isAutoRecalibrating = false;
            ctx.state.arucoLossPaused = false;
            ctx.state.laserDetectionPaused = false;
            const drifted = {
              tl: { x: 107, y: 100 },
              tr: { x: 207, y: 100 },
              br: { x: 207, y: 200 },
              bl: { x: 107, y: 200 },
            };
            ctx.evaluateOpticalDrift(drifted);
            ctx.evaluateOpticalDrift(drifted);

            console.log(JSON.stringify({
              capturedSource: captured.source,
              drawCameraCalls,
              watchdogGets,
              cameraGets,
              manualPaused,
              afterLoss,
              afterRestore,
              driftCalls,
            }));
            """,
            {
                "fns": {
                    "captureOpticalWatchdogImageData": extract_js_function(app_js, "captureOpticalWatchdogImageData"),
                    "evaluateOpticalDrift": extract_js_function(app_js, "evaluateOpticalDrift"),
                }
            },
        )
        self.assertEqual(res["capturedSource"], "watchdog")
        self.assertEqual(res["drawCameraCalls"], [{"isWatchdog": True, "w": 640, "h": 480}])
        self.assertEqual(res["watchdogGets"], 1)
        self.assertEqual(res["cameraGets"], 0)
        self.assertFalse(res["manualPaused"])
        self.assertFalse(res["afterLoss"]["arucoLossPaused"])
        self.assertFalse(res["afterLoss"]["laserPaused"])
        self.assertFalse(res["afterLoss"]["bgNull"])
        self.assertEqual(res["afterLoss"]["driftCount"], 0)
        self.assertFalse(res["afterRestore"]["arucoLossPaused"])
        self.assertFalse(res["afterRestore"]["laserPaused"])
        self.assertEqual(res["driftCalls"], ["optical_drift"])

    def test_etapa4_cadencia_minima_burst_guard_e_rollback_imu(self):
        """[Plano 18 - Etapa 4] Valida piso 110ms, Burst Guard (>=3 em <360ms), removeLastShots e rollback 250ms."""
        app_js = APP_JS.read_text(encoding="utf-8")

        res = run_node(
            r"""
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            // 1. Testa TargetAnalytics.removeLastShots
            const taSandbox = {
              console, Math, Number, String, Array, Object, JSON, Date,
              performance: { now: () => 5000 },
              document: {
                body: { classList: { contains: () => false } },
                getElementById: () => null,
              },
              module: { exports: {} },
              exports: {},
            };
            taSandbox.globalThis = taSandbox;
            vm.createContext(taSandbox);
            vm.runInContext(fs.readFileSync(input.ballistics, "utf8"), taSandbox);
            const TA = taSandbox.module.exports;
            TA.getState().roundState = "running";

            let workerPosts = [];
            let nowMs = 1000;
            const ctx = {
              Array, Math, Number, String,
              performance: { now: () => nowMs },
              setTimeout: () => 1,
              clearTimeout: () => {},
              setInterval: () => 1,
              clearInterval: () => {},
              laserWorker: { postMessage(msg) { workerPosts.push(msg); } },
              playHitBeep() {},
              syncSimpleShotUI() {},
              renderShotsTable() {},
              redrawTargetView() {},
              updateStatusBadge() {},
              cameraArucoState: { textContent: "" },
              diagnosticsPanel: { textContent: "" },
              state: {
                isTargetLocked: true,
                isAutoRecalibrating: false,
                laserDetectionPaused: false,
                arucoLossPaused: false,
                imuMicroTremorPaused: false,
                opticalWatchdogPending: false,
                arucoLossStreak: 0,
                imuStableSince: 0,
                isStreaming: true,
                stabilityMonitorId: null,
                autoRecalibTimeoutId: null,
                imuMicroTremorTimerId: null,
                burstGuardTimerId: null,
                laserBgBuffer: new Float32Array(3),
                laserWasActive: true,
                targetWidth: 600,
                targetHeight: 800,
                minHumanSplitMs: 110,
                cooldownMs: 110,
                shots: [],
                lastShotTimestamp: 0,
              },
              window: { TargetAnalytics: TA },
            };
            ctx.isLaserArmedByRound = () => TA.getState().roundState === "running" && !TA.isInputBlocked();

            vm.createContext(ctx);
            vm.runInContext(
              input.fns.rollbackRecentShots + "\n" +
              input.fns.triggerBurstGuardPause + "\n" +
              input.fns.recordTargetPlaneShot + "\n" +
              input.fns.clearAutoRecalibTimers + "\n" +
              input.fns.onCameraMotionOrDriftDetected,
              ctx
            );

            // A) Piso 110ms rejeita 90ms e aceita cadência legítima (180ms, 200ms)
            ctx.recordTargetPlaneShot(300, 400, 300, 400, 1000);
            ctx.recordTargetPlaneShot(305, 405, 305, 405, 1090); // < 110ms -> ignorado
            const afterSub110 = ctx.state.shots.length;

            ctx.recordTargetPlaneShot(310, 410, 310, 410, 1180); // 180ms -> aceito
            ctx.recordTargetPlaneShot(315, 415, 315, 415, 1380); // 200ms (1380-1000=380 >= 360) -> aceito
            const afterValidCadence = {
              appShots: ctx.state.shots.length,
              taShots: TA.getState().currentShots.length,
            };

            // B) Burst Guard: 3 disparos em < 360ms (2000, 2120, 2240 -> 240ms < 360ms)
            ctx.recordTargetPlaneShot(200, 200, 200, 200, 2000);
            ctx.recordTargetPlaneShot(210, 210, 210, 210, 2120);
            ctx.recordTargetPlaneShot(220, 220, 220, 220, 2240);
            const afterBurstGuard = {
              appShots: ctx.state.shots.length,
              taShots: TA.getState().currentShots.length,
              laserPaused: ctx.state.laserDetectionPaused,
              resetBgCount: workerPosts.filter(m => m.type === "reset-bg").length,
            };

            // C) Rollback retroativo de 250ms no alerta de IMU: mantém tiro antigo (1380ms) e estorna tiro fantasma (3900ms) quando alerta ocorre em 4000ms
            ctx.state.laserDetectionPaused = false;
            ctx.recordTargetPlaneShot(320, 420, 320, 420, 3900);
            const beforeImuRollback = ctx.state.shots.length;
            nowMs = 4000;
            ctx.onCameraMotionOrDriftDetected("imu_motion");
            const afterImuRollback = {
              appShots: ctx.state.shots.length,
              taShots: TA.getState().currentShots.length,
              lastTimestamp: ctx.state.lastShotTimestamp,
            };

            console.log(JSON.stringify({
              afterSub110,
              afterValidCadence,
              afterBurstGuard,
              beforeImuRollback,
              afterImuRollback,
            }));
            """,
            {
                "fns": {
                    "rollbackRecentShots": extract_js_function(app_js, "rollbackRecentShots"),
                    "triggerBurstGuardPause": extract_js_function(app_js, "triggerBurstGuardPause"),
                    "recordTargetPlaneShot": extract_js_function(app_js, "recordTargetPlaneShot"),
                    "clearAutoRecalibTimers": extract_js_function(app_js, "clearAutoRecalibTimers"),
                    "onCameraMotionOrDriftDetected": extract_js_function(app_js, "onCameraMotionOrDriftDetected"),
                },
                "ballistics": str(BALLISTICS_JS),
            },
        )
        self.assertEqual(res["afterSub110"], 1)
        self.assertEqual(res["afterValidCadence"], {"appShots": 3, "taShots": 3})
        self.assertEqual(res["afterBurstGuard"]["appShots"], 3)
        self.assertEqual(res["afterBurstGuard"]["taShots"], 3)
        self.assertTrue(res["afterBurstGuard"]["laserPaused"])
        self.assertEqual(res["afterBurstGuard"]["resetBgCount"], 1)
        self.assertEqual(res["beforeImuRollback"], 4)
        self.assertEqual(res["afterImuRollback"], {"appShots": 3, "taShots": 3, "lastTimestamp": 1380})

    def test_plano19_regras_porte_metricas_e_pdf(self):
        """[Plano 19] Valida modalidades de Porte + Treino Livre, corte 60% por distância, penalidades -5, daltônico, UI sem HF e PDF offline."""
        html = read(INDEX_HTML)
        self.assertNotRegex(html, r"(?i)hit\s*factor")
        self.assertNotIn('id="round-hf"', html)
        for req_id in (
            "exam-mode-select",
            "exam-stage-bar",
            "silhueta-split-select",
            "chk-colorblind-mode",
            "round-accuracy-pct",
            "stats-verdict-badge",
            "btn-export-pdf-modal",
            "pdf-export-modal",
        ):
            self.assertIn(f'id="{req_id}"', html)
        self.assertIn("lib/jspdf.umd.min.js", html)
        self.assertIn("exam_pdf_report.js", html)

        script = r"""
        const assert = require("assert");
        const fs = require("fs");
        const TA = require(JSON.parse(fs.readFileSync(0, "utf8")).ballistics);

        // 1. Aprovação separada 5m vs 7m
        TA.setExamMode("PORTE_DEFESA");
        assert.strictEqual(TA.getCurrentExamStage().parTimeSec, 20);
        TA.setSilhuetaSplitMode("1x10");
        assert.strictEqual(TA.getCurrentExamStage().parTimeSec, 40);
        TA.setSilhuetaSplitMode("2x5");

        const s5 = [];
        for (let i = 0; i < 10; i++) {
          const s = { id: i + 1, x: i < 9 ? 300 : 10, y: i < 9 ? 365 : 10, split: "0.45" };
          s5.push(s);
          TA.enrichAndRecordShot(s, s5, { nowMs: 1000 + i * 450 });
        }
        assert.strictEqual(TA.evaluateExamStatus().stages[0].approved, true);

        TA.advanceExamStage();
        const s7 = [];
        for (let i = 0; i < 10; i++) {
          const s = { id: i + 1, x: i < 5 ? 300 : 10, y: i < 5 ? 365 : 10, split: "0.45" };
          s7.push(s);
          TA.enrichAndRecordShot(s, s7, { nowMs: 20000 + i * 450 });
        }
        assert.strictEqual(TA.evaluateExamStatus().stages[1].approved, false);
        assert.strictEqual(TA.evaluateExamStatus().status, "INAPTO");

        // 2. Funcional 8s + penalidades -5 cor errada / -5 pós-tempo / 0 fora do alvo
        TA.setExamMode("PORTE_FUNCIONAL", { colorblindMode: true });
        TA.selectExamStage("cores_7m", { skipFinalizeCurrent: true });
        assert.strictEqual(TA.getCurrentExamStage().parTimeSec, 8);
        TA.startFourColorsRoutine([["Y","G"],["R","B"],["Y","R"],["G","B"],["Y","B"],["G","R"]], true);
        const fcShots = [
          { id: 1, x: 163, y: 218, split: "0.45" }, // Y5 (+5)
          { id: 2, x: 438, y: 218, split: "0.50" }, // ERR (-5)
          { id: 3, x: 10, y: 10, split: "0.50" },   // M (0)
          { id: 4, x: 438, y: 218, split: "0.55", isPostTime: true } // PÓS (-5)
        ];
        const list = [];
        fcShots.forEach((s, i) => {
          list.push(s);
          TA.enrichAndRecordShot(s, list, { nowMs: TA.getExamState().seriesStartTimeMs + (i + 1) * 800, isPostTime: !!s.isPostTime });
        });
        const sum = TA.computeRoundSummary(list);
        assert.strictEqual(sum.grossPoints, 5);
        assert.strictEqual(sum.penaltyPoints, 10);
        assert.strictEqual(sum.netPoints, 0);

        // 3. Pane e Eliminação
        const mal = TA.registerMalfunction("Pane teste");
        assert.strictEqual(mal.missingShots, 4);
        assert.strictEqual(TA.isInputBlocked(), true);
        const elim = TA.eliminateForSafety("Disparo acidental");
        assert.strictEqual(elim.status, "ELIMINADO");
        assert.strictEqual(TA.isInputBlocked(), true);

        console.log(JSON.stringify({ ok: true }));
        """
        res = run_node(script, {"ballistics": str(BALLISTICS_JS)})
        self.assertTrue(res["ok"])

        pdf_script = r"""
        const assert = require("assert");
        const fs = require("fs");
        const input = JSON.parse(fs.readFileSync(0, "utf8"));
        const TA = require(input.ballistics);
        const PDF = require(input.pdfReport);
        TA.setExamMode("PORTE_DEFESA");
        const f = [];
        for (let i = 0; i < 10; i++) {
          const s = { id: i + 1, x: 10, y: 10, split: "0.40" };
          f.push(s);
          TA.enrichAndRecordShot(s, f, { nowMs: 1000 + i * 400 });
        }
        const snap = PDF.collectReportSnapshot({ shooterName: "Teste PDF" }, TA, { skipImages: true });
        const raw = PDF.buildPdfDocument(snap).output();
        assert.strictEqual(raw.startsWith("%PDF-"), true);
        assert.strictEqual(raw.includes("30 \\(trinta\\) dias"), true);
        console.log(JSON.stringify({ ok: true, size: raw.length }));
        """
        pdf_res = run_node(pdf_script, {
            "ballistics": str(BALLISTICS_JS),
            "pdfReport": str(SRC_DIR / "exam_pdf_report.js"),
        })
        self.assertTrue(pdf_res["ok"])
        self.assertGreater(pdf_res["size"], 1000)

    def test_plano20_etapa1_aruco_otimizacao_e_instrumentacao(self):
        """[Plano 20 - Etapa 1] Valida instrumentação ArUco, guarda de requestId/modo, cache com rawCount>=1, grace de lock e watchdog leve."""
        app_js = APP_JS.read_text(encoding="utf-8")
        aruco_worker_js = (SRC_DIR / "workers" / "aruco-worker.js").read_text(encoding="utf-8")

        for sym in (
            "arucoPerf",
            "invalidatePendingArucoRequests",
            "recordArucoPerfMetrics",
            "getArucoPerfStats",
            "autoLockGraceMs",
        ):
            self.assertIn(sym, app_js)

        for sym in (
            "detectForMode",
            "pickDominantDictionary",
            "expectedDictionary",
            "workerTotalMs",
        ):
            self.assertIn(sym, aruco_worker_js)

        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            // 1. Testa handleArucoResult descartando resultado obsoleto + processTargetCorners com rawCount=1 e grace
            let nowMs = 1000;
            let lockCalls = 0;
            let evalCalls = 0;
            let guideCalls = 0;
            const ctx = {
              Map, Math, Number, String, Array, ArrayBuffer, Object,
              performance: { now: () => nowMs },
              state: {
                isTargetLocked: false,
                manualCalibrationMode: false,
                arucoCalibrationArmed: true,
                arucoWorkerBusy: true,
                arucoRequestSeq: 2,
                arucoInFlightId: 2,
                arucoInFlightAt: 950,
                arucoMinValidRequestId: 2,
                opticalWatchdogPending: false,
                recycledArucoBuffer: null,
                detectedMarkers: [],
                markerCache: new Map(),
                targetCorners: null,
                autoLockStartTime: 0,
                autoLockLastValidAt: 0,
                autoLockGraceMs: 240,
                autoLockDurationMs: 350,
                lastTargetCenter: null,
                arucoPerf: {
                  lastCaptureMs: 0, lastBufferPrepMs: 0,
                  lastWorkerDetectMs: 0, lastWorkerIdentifyMs: 0, lastWorkerTotalMs: 0,
                  lastRoundTripMs: 0, avgRoundTripMs: 0, samples: 0,
                  droppedBusy: 0, staleDiscarded: 0, lockStartAt: 900, lastLockLatencyMs: 0,
                  watchdogLastMs: 0, watchdogDroppedBusy: 0,
                },
              },
              cameraCanvas: { width: 640, height: 480 },
              cameraArucoState: { textContent: "" },
              badgeTarget: { textContent: "", className: "" },
              guideInstruction: { textContent: "", style: {} },
              lockProgressContainer: { style: { display: "none" } },
              lockProgressBar: { style: { width: "0%" } },
              updateGuideCorners() { guideCalls += 1; },
              identifyTargetCorners() { return null; },
              checkAutoLock() { lockCalls += 1; if (!ctx.state.autoLockStartTime) ctx.state.autoLockStartTime = nowMs; },
              evaluateOpticalDrift() { evalCalls += 1; },
            };
            vm.createContext(ctx);
            vm.runInContext(
              input.fns.perfNowMs + "\n" +
              input.fns.invalidatePendingArucoRequests + "\n" +
              input.fns.recordArucoPerfMetrics + "\n" +
              input.fns.handleArucoResult + "\n" +
              input.fns.processTargetCorners,
              ctx
            );

            // Resultado obsoleto (requestId=1 < arucoMinValidRequestId=2) deve ser descartado sem sujar markerCache
            const staleBuf = new ArrayBuffer(16);
            ctx.handleArucoResult({
              data: {
                type: "detect-result",
                payload: {
                  requestId: 1, mode: "watchdog", sentAt: 920,
                  recycledBuffer: staleBuf, markers: [{ id: 99 }], corners: null, markerCache: [["x", {}]],
                  perf: { detectMs: 12, identifyMs: 1, workerTotalMs: 13 }
                }
              }
            });
            assert.strictEqual(ctx.state.arucoPerf.staleDiscarded, 1);
            assert.strictEqual(ctx.state.markerCache.size, 0);

            // Resultado valido (requestId=2) com rawCount=1 e corners completos via markerCache deve avancar auto-lock
            const fakeCorners = {
              tl: { x: 10, y: 10 }, tr: { x: 200, y: 10 }, br: { x: 200, y: 200 }, bl: { x: 10, y: 200 },
              modelName: "360VIRTU OLIMPICO"
            };
            nowMs = 1040;
            ctx.handleArucoResult({
              data: {
                type: "detect-result",
                payload: {
                  requestId: 2, mode: "calibration", sentAt: 950,
                  markers: [{ id: 5, dictionary: "DICT_5X5_250" }],
                  corners: fakeCorners, rawCount: 1,
                  markerCache: [["DICT_5X5_250:5", { marker: { id: 5 }, lastSeen: 1040 }]],
                  perf: { detectMs: 22, identifyMs: 0.5, workerTotalMs: 22.5 }
                }
              }
            });
            assert.strictEqual(lockCalls, 1);
            assert.strictEqual(ctx.state.arucoPerf.samples, 1);
            assert.strictEqual(ctx.state.arucoPerf.watchdogLastMs, 80);
            assert.strictEqual(ctx.state.arucoPerf.lastWorkerDetectMs, 22);
            assert.strictEqual(ctx.state.arucoWorkerBusy, false);

            // 1 frame perdido dentro da janela de grace (240ms) NAO pode zerar autoLockStartTime
            nowMs = 1140;
            ctx.processTargetCorners([], null, 0);
            assert.ok(ctx.state.autoLockStartTime > 0, "autoLockStartTime deve sobreviver dentro do grace");

            // Apos expirar o grace (>240ms), ai sim zera autoLockStartTime
            nowMs = 1350;
            ctx.processTargetCorners([], null, 0);
            assert.strictEqual(ctx.state.autoLockStartTime, 0);

            // 2. Testa modo watchdog no aruco-worker.js (single-dict + cacheLen 0 + perf)
            const workerResponses = [];
            const workerSandbox = {
              ArrayBuffer, Uint8ClampedArray, Map, Set, Array, Object, Math, Number, performance, console,
              importScripts() {},
              postMessage(msg) { workerResponses.push(msg); },
              ArUcoUniversalDetector: class {
                constructor() {
                  this.dictionaries = { DICT_5X5_250: {}, DICT_4X4_250: {} };
                  this.searchCascade = ["DICT_4X4_250", "DICT_5X5_250"];
                  this.activeDictionaryName = "DICT_4X4_250";
                  this._lastGoodDim = 640;
                  this.cascadesSeen = [];
                }
                _downsample(data, w, h, scale) { return { buf: data, w: Math.round(w / scale), h: Math.round(h / scale) }; }
                detectMarkers() {
                  this.cascadesSeen.push(this.searchCascade.slice());
                  return [];
                }
                detectMarkersDownsampled() {
                  this.cascadesSeen.push(this.searchCascade.slice());
                  return [];
                }
                static identifyTargetCorners() { return null; }
              }
            };
            workerSandbox.self = workerSandbox;
            vm.createContext(workerSandbox);
            vm.runInContext(fs.readFileSync(input.arucoWorker, "utf8"), workerSandbox);
            workerSandbox.onmessage({
              data: {
                type: "detect",
                payload: {
                  buffer: new ArrayBuffer(1280 * 720 * 4),
                  width: 1280, height: 720, targetSize: 640,
                  markerCache: [], markerCacheTtlMs: 380, now: 2000,
                  requestId: 77, mode: "watchdog", expectedDictionary: "DICT_5X5_250", sentAt: 1990
                }
              }
            });
            const wRes = workerResponses[0].payload;
            assert.strictEqual(wRes.requestId, 77);
            assert.strictEqual(wRes.mode, "watchdog");
            assert.strictEqual(wRes.markerCache.length, 0);
            assert.strictEqual(typeof wRes.perf.workerTotalMs, "number");

            console.log(JSON.stringify({ ok: true, staleDiscarded: ctx.state.arucoPerf.staleDiscarded, watchdogPerf: wRes.perf }));
            """,
            {
                "arucoWorker": str(SRC_DIR / "workers" / "aruco-worker.js"),
                "fns": {
                    "perfNowMs": extract_js_function(app_js, "perfNowMs"),
                    "invalidatePendingArucoRequests": extract_js_function(app_js, "invalidatePendingArucoRequests"),
                    "recordArucoPerfMetrics": extract_js_function(app_js, "recordArucoPerfMetrics"),
                    "handleArucoResult": extract_js_function(app_js, "handleArucoResult"),
                    "processTargetCorners": extract_js_function(app_js, "processTargetCorners"),
                },
            },
        )
        self.assertTrue(res["ok"])
        self.assertEqual(res["staleDiscarded"], 1)

    def test_plano20_etapa3_fallback_e_controles_ajustes(self):
        """[Plano 20 - Etapa 3] Valida controles em Ajustes, persistência localStorage e paridade do fallback em detectLaserImpulse()."""
        html = read(INDEX_HTML)
        app_js = APP_JS.read_text(encoding="utf-8")

        for req_id in (
            "adaptive-laser-block",
            "chk-continuous-adapt",
            "select-adapt-speed",
            "chk-dark-zone",
            "slider-dark-zone-sens",
            "dark-zone-sens-val",
            "btn-reset-laser-adapt-defaults",
        ):
            self.assertIn(f'id="{req_id}"', html)
        self.assertIn('id="chk-continuous-adapt" class="toggle-input" checked', html)
        self.assertIn("Dark Zone", html)

        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            // 1. Testa persistência localStorage
            const storageMap = new Map();
            const elChkAdapt = { checked: true };
            const elSpeed = { value: "normal", disabled: false };
            const elChkDark = { checked: true };
            const elDarkSens = { value: "50", disabled: false };
            const elDarkSensVal = { textContent: "50%" };

            const cfgCtx = {
              Map, Math, Number, String, JSON, Object,
              localStorage: {
                getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
                setItem: (k, v) => storageMap.set(k, String(v)),
              },
              chkContinuousAdapt: elChkAdapt,
              selectAdaptSpeed: elSpeed,
              chkDarkZone: elChkDark,
              sliderDarkZoneSens: elDarkSens,
              darkZoneSensVal: elDarkSensVal,
              state: { laserAdaptConfig: null },
            };
            vm.createContext(cfgCtx);
            vm.runInContext(
              "const LASER_ADAPT_STORAGE_KEY = 'targets_virtu_laser_adapt_v1';\n" +
              "const DEFAULT_LASER_ADAPT_CONFIG = { continuousAdaptEnabled: true, adaptSpeed: 'normal', darkZoneEnabled: true, darkZoneSensitivity: 50 };\n" +
              input.fns.sanitizeLaserAdaptConfig + "\n" +
              input.fns.loadLaserAdaptConfig + "\n" +
              input.fns.saveLaserAdaptConfig + "\n" +
              input.fns.syncLaserAdaptConfigUI,
              cfgCtx
            );
            cfgCtx.loadLaserAdaptConfig();
            assert.strictEqual(cfgCtx.state.laserAdaptConfig.continuousAdaptEnabled, true);
            cfgCtx.state.laserAdaptConfig = { continuousAdaptEnabled: false, adaptSpeed: "fast", darkZoneEnabled: true, darkZoneSensitivity: 0 };
            cfgCtx.saveLaserAdaptConfig();
            cfgCtx.state.laserAdaptConfig = null;
            cfgCtx.loadLaserAdaptConfig();
            cfgCtx.syncLaserAdaptConfigUI();
            assert.strictEqual(cfgCtx.state.laserAdaptConfig.continuousAdaptEnabled, false);
            assert.strictEqual(cfgCtx.state.laserAdaptConfig.adaptSpeed, "fast");
            assert.strictEqual(cfgCtx.state.laserAdaptConfig.darkZoneSensitivity, 0);
            assert.strictEqual(elSpeed.disabled, true);
            assert.strictEqual(elDarkSensVal.textContent, "0%");

            // 2. Testa fallback no main thread (workersSupported = false) em detectLaserImpulse
            const W = 120, H = 120;
            let currentData = null;
            const hits = [];
            function makeFrame(r, g, b, spot = null) {
              const u8 = new Uint8ClampedArray(W * H * 4);
              for (let i = 0; i < u8.length; i += 4) {
                u8[i] = r; u8[i + 1] = g; u8[i + 2] = b; u8[i + 3] = 255;
              }
              if (spot) {
                for (let dy = -spot.half; dy <= spot.half; dy++) {
                  for (let dx = -spot.half; dx <= spot.half; dx++) {
                    const idx = ((spot.y + dy) * W + (spot.x + dx)) * 4;
                    u8[idx] = spot.r; u8[idx + 1] = spot.g; u8[idx + 2] = spot.b;
                  }
                }
              }
              return u8;
            }
            const fbCtx = {
              Array, Float32Array, Uint8ClampedArray, Math, Number,
              workersSupported: false,
              laserWorker: null,
              cameraCanvas: { width: W, height: H },
              extractLaserRoiImageData: () => ({ data: currentData }),
              isLaserArmedByRound: () => true,
              registrarDisparo(x, y, t) { hits.push({ x, y, t }); fbCtx.state.lastShotTimestamp = t; },
              console: { warn() {} },
              state: {
                laserDetectionPaused: false,
                isAutoRecalibrating: false,
                laserWarmupUntil: 0,
                lastLaserCheckTime: 0,
                targetCorners: null,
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
                laserAdaptConfig: { continuousAdaptEnabled: true, adaptSpeed: "normal", darkZoneEnabled: true, darkZoneSensitivity: 50 },
              },
            };
            vm.createContext(fbCtx);
            vm.runInContext(input.fns.detectLaserImpulse, fbCtx);

            // Base escura (72, 72, 72)
            currentData = makeFrame(72, 72, 72);
            fbCtx.detectLaserImpulse(100);
            // Luz quente proporcional na Dark Zone -> bloqueada
            currentData = makeFrame(72, 72, 72, { x: 40, y: 40, half: 3, r: 122, g: 107, b: 101 });
            fbCtx.detectLaserImpulse(180);
            assert.strictEqual(hits.length, 0, "Luz quente proporcional na Dark Zone nao deve disparar no fallback");

            // Ruido isolado de 1px -> bloqueado
            currentData = makeFrame(72, 72, 72, { x: 40, y: 40, half: 0, r: 98, g: 72, b: 72 });
            fbCtx.detectLaserImpulse(260);
            assert.strictEqual(hits.length, 0, "Ruido de 1px na Dark Zone nao deve disparar no fallback");

            // Pulso real na Dark Zone -> detectado
            currentData = makeFrame(72, 72, 72, { x: 80, y: 80, half: 2, r: 125, g: 55, b: 52 });
            fbCtx.detectLaserImpulse(400);
            assert.strictEqual(hits.length, 1, "Pulso real na Dark Zone deve disparar no fallback");

            console.log(JSON.stringify({ ok: true, hits }));
            """,
            {
                "fns": {
                    "sanitizeLaserAdaptConfig": extract_js_function(app_js, "sanitizeLaserAdaptConfig"),
                    "loadLaserAdaptConfig": extract_js_function(app_js, "loadLaserAdaptConfig"),
                    "saveLaserAdaptConfig": extract_js_function(app_js, "saveLaserAdaptConfig"),
                    "syncLaserAdaptConfigUI": extract_js_function(app_js, "syncLaserAdaptConfigUI"),
                    "detectLaserImpulse": extract_js_function(app_js, "detectLaserImpulse"),
                }
            },
        )
        self.assertTrue(res["ok"])

    def test_plano20_etapa4_serial_plotter(self):
        """[Plano 20 - Etapa 4] Valida UI do Serial Plotter, ring buffer 240, exportação CSV/JSON, desenho 2D e modo monitor sem pontuar."""
        html = read(INDEX_HTML)
        app_js = APP_JS.read_text(encoding="utf-8")
        plotter_path = SRC_DIR / "laser_plotter.js"
        self.assertTrue(plotter_path.exists())
        self.assertRegex(html, r'<script[^>]+src="laser_plotter\.js"></script>')

        for req_id in (
            "btn-open-serial-plotter",
            "serial-plotter-modal",
            "btn-plotter-close",
            "serial-plotter-canvas",
            "chk-plotter-r",
            "chk-plotter-deltar",
            "chk-plotter-limiar",
            "chk-plotter-pureza",
            "chk-plotter-deltag",
            "btn-plotter-freeze",
            "chk-plotter-monitor",
            "btn-plotter-clear",
            "btn-plotter-export-csv",
            "btn-plotter-export-json",
            "plotter-last-event",
            "plotter-event-badge",
            "plotter-baseline-badge",
            "plotter-metrics-summary",
        ):
            self.assertIn(f'id="{req_id}"', html)

        self.assertIn('id="chk-plotter-r" checked', html)
        self.assertIn('id="chk-plotter-deltar" checked', html)
        self.assertNotIn('id="chk-plotter-limiar" checked', html)

        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            const LP = require(input.plotter);
            assert.strictEqual(LP.CAPACITY, 240);

            const eng = new LP.LaserPlotterEngine(240);
            const canvasOps = [];
            const mockCtx = {
              save() {}, restore() {}, scale() {},
              fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
              stroke() { canvasOps.push("stroke"); },
              fillText() { canvasOps.push("text"); },
              setLineDash() {},
            };
            const mockCanvas = { clientWidth: 640, clientHeight: 260, width: 640, height: 260, getContext: () => mockCtx };
            eng.setCanvas(mockCanvas);

            // Ring buffer de 240 frames com wraparound em 260 inserções
            for (let i = 0; i < 260; i++) {
              eng.pushTelemetry({
                r: 150 + (i % 60),
                deltaR: i === 250 ? 75 : (i === 245 ? 30 : 2),
                deltaG: i === 245 ? 25 : 1,
                pureza: i === 250 ? 60 : 5,
                limiar: 195,
                baselineState: i === 250 ? "FROZEN" : "TRACKING",
                triggerRule: i === 250 ? "RED" : null,
                rejectReason: i === 245 ? "PROP" : null,
              }, 1000 + i * 66);
            }
            const frames = eng.getFramesChronological();
            assert.strictEqual(frames.length, 240);
            assert.strictEqual(Math.round(frames[0].timestamp), 1000 + 20 * 66);

            // Freeze deve impedir sobrescrita do buffer durante inspeção
            eng.setFrozen(true);
            const pushedFrozen = eng.pushTelemetry({ r: 255, deltaR: 99, deltaG: 0, pureza: 99, limiar: 190 }, 99999);
            assert.strictEqual(pushedFrozen, false);
            assert.strictEqual(eng.getFramesChronological().length, 240);
            eng.setFrozen(false);

            // Séries opcionais + draw 2D
            eng.setSeriesEnabled("limiar", true);
            eng.setSeriesEnabled("pureza", true);
            eng.setSeriesEnabled("deltaG", true);
            eng.draw();
            assert.ok(canvasOps.length > 5);

            // Export CSV & JSON
            const csv = eng.exportCsv();
            assert.ok(csv.startsWith("timestamp_ms,r,deltaR,deltaG,pureza,limiar,baselineState,eventType,eventReason"));
            assert.ok(csv.includes("HIT,RED"));
            assert.ok(csv.includes("BLOCKED,PROP"));
            const parsedJson = JSON.parse(eng.exportJson());
            assert.strictEqual(parsedJson.frameCount, 240);
            assert.strictEqual(parsedJson.lastEvent.eventType, "HIT");

            // Clear limpa buffer
            eng.clear();
            assert.strictEqual(eng.getFramesChronological().length, 0);

            // Modo "Monitorar sem START" encaminha telemetria sem registrar tiro
            let shotCalls = 0;
            const pushedInMonitor = [];
            const monCtx = {
              Array, ArrayBuffer, Uint8ClampedArray, Float32Array, Map, Math, Number,
              performance: { now: () => 4000 },
              workersSupported: true,
              laserWorker: { postMessage() {} },
              cameraCanvas: { width: 120, height: 120 },
              extractLaserRoiImageData: () => ({ data: new Uint8ClampedArray(120 * 120 * 4) }),
              copyIntoRecycledBuffer: () => null,
              isLaserArmedByRound: () => false,
              registrarDisparo() { shotCalls += 1; },
              window: {
                LaserPlotter: {
                  pushTelemetry(t, ts) { pushedInMonitor.push({ t, ts }); }
                }
              },
              state: {
                laserDetectionPaused: false,
                isAutoRecalibrating: false,
                laserWarmupUntil: 0,
                laserWorkerBusy: false,
                recycledLaserBuffer: null,
                laserPlotterOpen: true,
                laserPlotterMonitor: true,
                laserTelemetryEnabled: true,
                laserAdaptConfig: { continuousAdaptEnabled: true, adaptSpeed: "normal", darkZoneEnabled: true, darkZoneSensitivity: 50 },
                threshold: 210, colorPurity: 38, lastShotTimestamp: 0, cooldownMs: 110, minHumanSplitMs: 110,
                targetCorners: null,
              },
            };
            vm.createContext(monCtx);
            vm.runInContext(input.fns.handleLaserResult, monCtx);
            monCtx.handleLaserResult({
              data: {
                type: "detect-result",
                payload: {
                  hit: true, camX: 50, camY: 50,
                  telemetry: { r: 255, deltaR: 80, deltaG: 1, pureza: 90, limiar: 190, baselineState: "FROZEN", triggerRule: "RED", rejectReason: null }
                }
              }
            });
            assert.strictEqual(shotCalls, 0, "Monitorar sem START jamais pode chamar registrarDisparo");
            assert.strictEqual(pushedInMonitor.length, 1);

            console.log(JSON.stringify({ ok: true }));
            """,
            {
                "plotter": str(plotter_path),
                "fns": {
                    "handleLaserResult": extract_js_function(app_js, "handleLaserResult"),
                },
            },
        )
        self.assertTrue(res["ok"])

    def test_plano20_etapa5_integracao_protecoes_e_reset_bg(self):
        """[Plano 20 - Etapa 5] Valida Plotter ativo durante START, bloqueios IMU/BURST_GUARD/COOLDOWN e reset-bg -> REANCHOR."""
        app_js = APP_JS.read_text(encoding="utf-8")
        plotter_path = SRC_DIR / "laser_plotter.js"

        for sym in ("emitPlotterExternalEvent", "resetLaserBackground", "BURST_GUARD", "COOLDOWN", "REANCHOR"):
            self.assertIn(sym, app_js)

        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            const LP = require(input.plotter);
            const eng = new LP.LaserPlotterEngine(240);

            let workerMsgs = [];
            let roundState = "running";
            let registered = [];
            let nowMs = 1000;

            const ctx = {
              Array, ArrayBuffer, Uint8ClampedArray, Float32Array, Map, Math, Number, String,
              performance: { now: () => nowMs },
              setTimeout: () => 1,
              clearTimeout: () => {},
              clearInterval: () => {},
              setInterval: () => 1,
              laserWorker: { postMessage(m) { workerMsgs.push(m); } },
              diagnosticsPanel: { textContent: "" },
              cameraArucoState: { textContent: "" },
              playHitBeep() {},
              syncSimpleShotUI() {},
              renderShotsTable() {},
              redrawTargetView() {},
              updateStatusBadge() {},
              window: {
                LaserPlotter: {
                  pushTelemetry: (s, t) => eng.pushTelemetry(s, t),
                  recordExternalEvent: (type, reason, t) => eng.recordExternalEvent(type, reason, t),
                },
                TargetAnalytics: {
                  getState: () => ({ roundState }),
                  isInputBlocked: () => false,
                  enrichAndRecordShot: (s) => s,
                  stopCurrentRound() {},
                },
              },
              registrarDisparo(x, y, t) {
                registered.push({ x, y, t });
                ctx.recordTargetPlaneShot(x, y, x, y, t);
              },
              state: {
                isTargetLocked: true,
                isAutoRecalibrating: false,
                laserDetectionPaused: false,
                imuMicroTremorPaused: false,
                arucoLossPaused: false,
                laserPlotterOpen: true,
                laserPlotterMonitor: false,
                laserTelemetryEnabled: true,
                laserBgBuffer: new Float32Array(3),
                laserAdapt: { continuousLight: true },
                laserWasActive: true,
                laserWorkerBusy: false,
                recycledLaserBuffer: null,
                targetWidth: 600,
                targetHeight: 800,
                minHumanSplitMs: 110,
                cooldownMs: 110,
                shots: [],
                lastShotTimestamp: 0,
                burstGuardTimerId: null,
                imuMicroTremorTimerId: null,
              },
            };
            vm.createContext(ctx);
            vm.runInContext(
              input.fns.perfNowMs + "\n" +
              input.fns.emitPlotterExternalEvent + "\n" +
              input.fns.resetLaserBackground + "\n" +
              input.fns.isLaserArmedByRound + "\n" +
              input.fns.handleLaserResult + "\n" +
              input.fns.rollbackRecentShots + "\n" +
              input.fns.triggerBurstGuardPause + "\n" +
              input.fns.recordTargetPlaneShot + "\n" +
              input.fns.triggerImuMicroTremorPause,
              ctx
            );

            // 1. Durante START (running), Serial Plotter captura telemetria e NAO interfere no tiro real
            ctx.handleLaserResult({
              data: {
                type: "detect-result",
                payload: {
                  hit: true, camX: 200, camY: 300,
                  telemetry: { r: 255, deltaR: 70, deltaG: 2, pureza: 80, limiar: 190, baselineState: "FROZEN", triggerRule: "RED", rejectReason: null }
                }
              }
            });
            assert.strictEqual(registered.length, 1);
            assert.strictEqual(ctx.state.shots.length, 1);

            // 2. Bloqueio COOLDOWN (< 110ms) marca BLOCKED:COOLDOWN no Plotter
            ctx.recordTargetPlaneShot(210, 310, 210, 310, 1050);
            assert.strictEqual(ctx.state.shots.length, 1);

            // 3. Bloqueio IMU marca BLOCKED:IMU e limpa laserAdapt/bg
            nowMs = 1500;
            ctx.triggerImuMicroTremorPause("imu_micro_tremor");
            assert.strictEqual(ctx.state.laserAdapt, null);
            assert.strictEqual(ctx.state.laserBgBuffer, null);

            // 4. Bloqueio BURST_GUARD marca BLOCKED:BURST_GUARD
            ctx.state.laserDetectionPaused = false;
            ctx.state.imuMicroTremorPaused = false;
            ctx.triggerBurstGuardPause();

            // 5. resetLaserBackground(true) envia reset-bg ao worker e sinaliza REANCHOR no grafico
            ctx.resetLaserBackground(true);

            const frames = eng.getFramesChronological();
            const reasons = frames.filter(f => f.eventType).map(f => `${f.eventType}:${f.eventReason}`);
            assert.ok(reasons.includes("HIT:RED"), JSON.stringify(reasons));
            assert.ok(reasons.includes("BLOCKED:COOLDOWN"), JSON.stringify(reasons));
            assert.ok(reasons.includes("BLOCKED:IMU"), JSON.stringify(reasons));
            assert.ok(reasons.includes("BLOCKED:BURST_GUARD"), JSON.stringify(reasons));
            assert.ok(reasons.includes("BLOCKED:REANCHOR"), JSON.stringify(reasons));
            assert.strictEqual(frames[frames.length - 1].baselineState, "REANCHORING");
            assert.ok(workerMsgs.filter(m => m.type === "reset-bg").length >= 3);

            console.log(JSON.stringify({ ok: true, reasons }));
            """,
            {
                "plotter": str(plotter_path),
                "fns": {
                    "perfNowMs": extract_js_function(app_js, "perfNowMs"),
                    "emitPlotterExternalEvent": extract_js_function(app_js, "emitPlotterExternalEvent"),
                    "resetLaserBackground": extract_js_function(app_js, "resetLaserBackground"),
                    "isLaserArmedByRound": extract_js_function(app_js, "isLaserArmedByRound"),
                    "handleLaserResult": extract_js_function(app_js, "handleLaserResult"),
                    "rollbackRecentShots": extract_js_function(app_js, "rollbackRecentShots"),
                    "triggerBurstGuardPause": extract_js_function(app_js, "triggerBurstGuardPause"),
                    "recordTargetPlaneShot": extract_js_function(app_js, "recordTargetPlaneShot"),
                    "triggerImuMicroTremorPause": extract_js_function(app_js, "triggerImuMicroTremorPause"),
                },
            },
        )
        self.assertTrue(res["ok"])

    def test_plano20_etapa_c_start_estabilizacao_aparelho(self):
        """[Plano 20 - Adendo Estabilização] Valida isDeviceStabilized(), espera em AGUARDE durante movimento, cancelamento, revalidação e início após estabilizar."""
        app_js = APP_JS.read_text(encoding="utf-8")

        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            // 1. Testa isDeviceStabilized() em app.js (sem IMU, com movimento e após >= 600ms estável)
            let nowMs = 1000;
            const appCtx = {
              performance: { now: () => nowMs },
              state: {
                isAutoRecalibrating: false,
                imuMicroTremorPaused: false,
                arucoLossPaused: false,
                imuHasData: false,
                imuMotionStreak: 0,
                imuStableSince: 0,
              },
            };
            vm.createContext(appCtx);
            vm.runInContext(
              input.fns.perfNowMs + "\n" + input.fns.isDeviceStabilized,
              appCtx
            );
            assert.strictEqual(appCtx.isDeviceStabilized(), true, "Sem IMU deve liberar imediatamente");

            appCtx.state.imuHasData = true;
            appCtx.state.imuMotionStreak = 1;
            assert.strictEqual(appCtx.isDeviceStabilized(), false, "Com movimento deve bloquear");

            appCtx.state.imuMotionStreak = 0;
            appCtx.state.imuStableSince = 1000;
            nowMs = 1400; // 400ms < 600ms
            assert.strictEqual(appCtx.isDeviceStabilized(), false, "Antes de 600ms estavel ainda aguarda");

            nowMs = 1650; // 650ms >= 600ms
            assert.strictEqual(appCtx.isDeviceStabilized(), true, "Apos 600ms estavel deve liberar");

            // 2. Testa fluxo startOrStopRound() com movimento -> espera -> estabiliza -> inicia CORES_360
            let intervals = [];
            let timeouts = [];
            let clearedIntervals = 0;
            let clearedTimeouts = 0;
            let roundStarts = 0;
            let waitEvents = [];
            let deviceStable = false;

            const taSandbox = {
              console, Math, Number, String, Array, Object, JSON, Date,
              performance: { now: () => nowMs },
              setInterval: (fn, ms) => { const id = intervals.length + 1; intervals.push({ id, fn, ms, active: true }); return id; },
              clearInterval: (id) => { clearedIntervals++; const it = intervals.find(x => x.id === id); if (it) it.active = false; },
              setTimeout: (fn, ms) => { const id = timeouts.length + 1; timeouts.push({ id, fn, ms, active: true }); return id; },
              clearTimeout: (id) => { clearedTimeouts++; const t = timeouts.find(x => x.id === id); if (t) t.active = false; },
              requestAnimationFrame: () => 1,
              cancelAnimationFrame: () => {},
              document: {
                body: { classList: { contains: () => false } },
                getElementById: () => null,
              },
              module: { exports: {} },
              exports: {},
            };
            taSandbox.globalThis = taSandbox;
            vm.createContext(taSandbox);
            vm.runInContext(fs.readFileSync(input.ballistics, "utf8"), taSandbox);
            const TA = taSandbox.module.exports;

            TA.initUI({
              isTargetLocked: () => true,
              isDeviceStabilized: () => deviceStable,
              onRoundStart: () => { roundStarts += 1; },
              onStabilityWaitChanged: (isWaiting, rs) => waitEvents.push({ isWaiting, rs }),
            });
            TA.getState().profileOverride = "CORES_360";

            // Clica START enquanto aparelho se move -> fica em preparing + waitingForStability=true
            TA.startOrStopRound();
            assert.strictEqual(TA.getState().roundState, "preparing");
            assert.strictEqual(TA.getState().waitingForStability, true);
            assert.strictEqual(roundStarts, 0);
            assert.strictEqual(timeouts.filter(t => t.active).length, 0);
            assert.strictEqual(intervals.filter(x => x.active).length, 1);

            // Clica novamente em AGUARDE -> cancela espera e volta a idle
            TA.startOrStopRound();
            assert.strictEqual(TA.getState().roundState, "idle");
            assert.strictEqual(TA.getState().waitingForStability, false);
            assert.ok(clearedIntervals >= 1);

            // Clica START novamente com movimento -> estabiliza -> dispara prepareTimerId -> inicia running
            TA.startOrStopRound();
            assert.strictEqual(TA.getState().roundState, "preparing");
            assert.strictEqual(TA.getState().waitingForStability, true);
            const activeInt = intervals.find(x => x.active);
            deviceStable = true;
            activeInt.fn();
            assert.strictEqual(TA.getState().waitingForStability, false);
            const activeTo = timeouts.find(t => t.active);
            assert.ok(activeTo, "Deve agendar prepareTimerId apos estabilizar");

            // Se voltar a tremer antes de prepareTimerId disparar, volta para espera sem iniciar running
            deviceStable = false;
            activeTo.fn();
            assert.strictEqual(TA.getState().roundState, "preparing");
            assert.strictEqual(TA.getState().waitingForStability, true);
            assert.strictEqual(roundStarts, 0);

            // Estabiliza definitivamente e conclui
            deviceStable = true;
            intervals.find(x => x.active).fn();
            timeouts.find(t => t.active).fn();
            assert.strictEqual(TA.getState().roundState, "running");
            assert.strictEqual(roundStarts, 1);
            assert.strictEqual(TA.getState().fourColors.active, true);

            console.log(JSON.stringify({ ok: true, waitEvents }));
            """,
            {
                "ballistics": str(BALLISTICS_JS),
                "fns": {
                    "perfNowMs": extract_js_function(app_js, "perfNowMs"),
                    "isDeviceStabilized": extract_js_function(app_js, "isDeviceStabilized"),
                },
            },
        )
        self.assertTrue(res["ok"])

    def test_plano23_fase1_responsividade_dvh_e_faixas(self):
        """[Plano 23 - Fase 1] Valida faixas novas (360px, tablet 840-1079px, paisagem curta), dvh+vh juntos, safe-area e pointer:coarse."""
        css = strip_css_comments(read(STYLE_CSS))
        html = read(INDEX_HTML)

        # Preservação das 5 faixas originais + 3 novas + modais + pointer coarse
        for media_rx in (
            r"@media\s*\(\s*max-width\s*:\s*480px\s*\)",
            r"@media\s*\(\s*max-width\s*:\s*360px\s*\)",
            r"@media\s*\(\s*min-width\s*:\s*720px\s*\)",
            r"@media\s*\(\s*min-width\s*:\s*840px\s*\)\s*and\s*\(\s*max-width\s*:\s*1079px\s*\)",
            r"@media\s*\(\s*orientation\s*:\s*landscape\s*\)\s*and\s*\(\s*max-height\s*:\s*540px\s*\)",
            r"@media\s*\(\s*min-width\s*:\s*1080px\s*\)",
            r"@media\s*\(\s*min-width\s*:\s*1440px\s*\)",
            r"@media\s*\(\s*min-width\s*:\s*1920px\s*\)",
            r"@media\s*\(\s*max-width\s*:\s*560px\s*\)",
            r"@media\s*\(\s*pointer\s*:\s*coarse\s*\)",
        ):
            self.assertRegex(css, media_rx)

        # dvh somado ao vh existente (nunca substituído)
        for pair in (
            ("min-height: 100vh", "min-height: 100dvh"),
            ("calc(100vh - var(--desktop-camera-offset))", "calc(100dvh - var(--desktop-camera-offset))"),
            ("calc(100vh - var(--desktop-visor-offset))", "calc(100dvh - var(--desktop-visor-offset))"),
            ("clamp(160px, 32vh, 260px)", "clamp(160px, 32dvh, 260px)"),
        ):
            self.assertIn(pair[0], css)
            self.assertIn(pair[1], css)

        self.assertIn("env(safe-area-inset-top)", css)
        self.assertIn("env(safe-area-inset-bottom)", css)
        self.assertIn("viewport-fit=cover", html)

        # Nenhum display: none aplicado a #panel-camera
        for m in re.finditer(r"([^{}]+)\{([^{}]*)\}", css):
            sel = m.group(1)
            body = m.group(2)
            if "#panel-camera" in sel:
                self.assertNotRegex(body, r"display\s*:\s*none", f"#panel-camera não pode receber display:none: {sel}")

        # Toque confortável >= 44px em pointer: coarse
        coarse_block = extract_css_block(css, r"@media\s*\(\s*pointer\s*:\s*coarse\s*\)")
        for sel in (".theme-quick-btn", ".btn-compact", ".zoom-preset-btn", ".inline-check-label"):
            self.assertIn(sel, coarse_block)
        self.assertIn("44px", coarse_block)

    def test_plano23_fase2_estados_body_status_e_telas_vazias(self):
        """[Plano 23 - Fase 2] Valida classes de estado no body, tradução de status, telas vazias, indicadores e START."""
        html = read(INDEX_HTML)
        css = strip_css_comments(read(STYLE_CSS))
        app_js = read(APP_JS)
        ballistics = read(BALLISTICS_JS)

        # Estados no body ligados/desligados nos pontos certos
        start_cam = extract_js_function(app_js, "startCamera")
        stop_cam = extract_js_function(app_js, "stopCamera")
        shut_cam = extract_js_function(app_js, "shutdownCamera")
        lock_fn = extract_js_function(app_js, "lockTargetWithCorners")
        unlock_fn = extract_js_function(app_js, "unlockTarget")
        btn_start_fn = extract_js_function(ballistics, "atualizarBotaoStart")
        reset_rounds_fn = extract_js_function(ballistics, "resetAllRounds")

        self.assertIn("is-camera-on", start_cam)
        self.assertIn("is-camera-on", stop_cam)
        self.assertIn("is-camera-on", shut_cam)
        self.assertIn("is-target-locked", lock_fn)
        self.assertIn("is-target-locked", unlock_fn)
        self.assertIn("is-target-locked", shut_cam)
        self.assertIn("is-round-active", btn_start_fn)
        self.assertIn("syncSessionShotsBodyState", reset_rounds_fn)

        # Elementos de tela vazia e indicadores
        for req_id in ("target-empty-state", "btn-empty-go-camera", "stats-empty-state", "btn-empty-go-target"):
            self.assertIn(f'id="{req_id}"', html)
        self.assertIn("tab-lock-dot", html)
        self.assertIn("data-stats-count", html)

        # CSS de título no topo, telas vazias e visibilidade START
        for token in (
            "body.tab-camera .site-header::before",
            "body.tab-alvo .site-header::before",
            "body.tab-estatisticas .site-header::before",
            "body.tab-ajustes .site-header::before",
            "body:not(.is-camera-on):not(.is-round-active) .master-start-btn",
            "body.tab-ajustes:not(.is-round-active) .master-start-btn",
            "body.is-target-locked .target-empty-state",
            "body:not(.has-shots) #panel-stats .stats-desktop-grid",
        ):
            self.assertIn(token, css)

        # Tradução em updateStatusBadge()
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));
            const classes = new Set();
            const badgeStatus = { textContent: "" };
            const statusDot = { classList: { toggle() {} } };
            const ctx = {
              badgeStatus, statusDot,
              document: { body: { classList: { contains: c => classes.has(c) } } },
              window: {}
            };
            vm.createContext(ctx);
            vm.runInContext(input.statusMap + "\n" + input.updateFn, ctx);
            ctx.updateStatusBadge(false, "AGUARDANDO");
            assert.strictEqual(badgeStatus.textContent, "DESLIGADA");
            ctx.updateStatusBadge(true, "CAMERA ATIVA");
            assert.strictEqual(badgeStatus.textContent, "ENQUADRAR");
            ctx.updateStatusBadge(true, "ALVO TRAVADO");
            assert.strictEqual(badgeStatus.textContent, "PRONTO");
            classes.add("is-round-active");
            ctx.updateStatusBadge(true, "ALVO TRAVADO");
            assert.strictEqual(badgeStatus.textContent, "EM RODADA");
            console.log(JSON.stringify({ ok: true }));
            """,
            {
                "statusMap": re.search(r"const STATUS_BADGE_MAP\s*=\s*\{[\s\S]*?\};", app_js).group(0),
                "updateFn": extract_js_function(app_js, "updateStatusBadge"),
            },
        )
        self.assertTrue(res["ok"])

    def test_plano23_fase3_camera_alvo_e_guarda_start(self):
        """[Plano 23 - Fase 3] Valida UX de Câmera, Alvo (<details> Opções + provas visíveis) e guarda de START (Opção A)."""
        html = read(INDEX_HTML)
        css = strip_css_comments(read(STYLE_CSS))
        app_js = read(APP_JS)
        ballistics = read(BALLISTICS_JS)

        self.assertIn("Conectar Câmera", html)
        self.assertIn("permission-steps", html)
        self.assertIn('id="target-options-details"', html)
        self.assertIn('id="target-lock-notice"', html)
        self.assertIn('id="target-guard-notice"', html)
        self.assertIn("body:not(.is-target-locked) .master-start-btn.state-start", css)

        # Elementos de prova devem ficar FORA de <details id="target-options-details">
        details_end = html.index("</details>", html.index('id="target-options-details"'))
        for exam_id in ("exam-stage-bar", "exam-controls-row", "four-colors-banner", "exam-complete-banner"):
            self.assertGreater(html.index(f'id="{exam_id}"'), details_end, f"{exam_id} deve estar fora de <details> Opções")

        # IDs de opções preservados
        for opt_id in ("exam-mode-select", "target-profile-select", "chk-show-zones", "chk-colorblind-mode", "btn-rescan-area"):
            self.assertIn(f'id="{opt_id}"', html)

        # Fluxo Node: cantos individuais + frases normais + guarda de START sem trava
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));
            const mkCorner = () => {
              const s = new Set();
              return { classList: { add: c => s.add(c), remove: c => s.delete(c), toggle: (c, f) => (f ? s.add(c) : s.delete(c)), has: c => s.has(c) } };
            };
            const guideCorners = { tl: mkCorner(), tr: mkCorner(), br: mkCorner(), bl: mkCorner() };
            const guideInstruction = { textContent: "", style: {} };
            const ctx = {
              Array, Object, Math, performance: { now: () => 2000 }, perfNowMs: () => 2000,
              guideCorners, guideInstruction,
              cameraArucoState: { textContent: "" },
              badgeTarget: { textContent: "", className: "" },
              lockProgressContainer: { style: { display: "none" } },
              lockProgressBar: { style: { width: "0%" } },
              cameraCanvas: { width: 640, height: 480 },
              identifyTargetCorners: () => null,
              checkAutoLock() {},
              state: { targetCorners: null, autoLockStartTime: 0, autoLockLastValidAt: 0, autoLockGraceMs: 240, lastTargetCenter: null }
            };
            vm.createContext(ctx);
            vm.runInContext(input.fns.updateGuideCorners + "\n" + input.fns.processTargetCorners, ctx);
            ctx.processTargetCorners([
              { center: { x: 80, y: 80 }, dictionary: "DICT_5X5_250" },
              { center: { x: 520, y: 400 }, dictionary: "DICT_5X5_250" }
            ], null, 2);
            assert.strictEqual(guideCorners.tl.classList.has("detected"), true);
            assert.strictEqual(guideCorners.br.classList.has("detected"), true);
            assert.strictEqual(guideCorners.tr.classList.has("detected"), false);
            assert.strictEqual(guideInstruction.textContent, "2 de 4 cantos encontrados");

            // Guarda de START sem trava bloqueia e redireciona para tab-camera
            let tabRedirect = null;
            const diagEl = { textContent: "" };
            const taSandbox = {
              console, Math, Number, String, Array, Object, JSON, Date, Set,
              performance: { now: () => 1000 },
              setTimeout: () => 1, clearTimeout: () => {},
              setInterval: () => 1, clearInterval: () => {},
              requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
              document: {
                body: { classList: { contains: () => false, toggle() {} } },
                getElementById: (id) => id === "diagnostics-panel" ? diagEl : null,
                querySelectorAll: () => []
              },
              module: { exports: {} }, exports: {}
            };
            taSandbox.globalThis = taSandbox;
            taSandbox.window = { switchTab: (t) => { tabRedirect = t; } };
            vm.createContext(taSandbox);
            vm.runInContext(fs.readFileSync(input.ballistics, "utf8"), taSandbox);
            const ok = taSandbox.module.exports.startOrStopRound();
            assert.strictEqual(ok, false);
            assert.strictEqual(diagEl.textContent, "Trave o alvo antes de iniciar");
            assert.strictEqual(tabRedirect, "tab-camera");
            console.log(JSON.stringify({ ok: true }));
            """,
            {
                "ballistics": str(BALLISTICS_JS),
                "fns": {
                    "updateGuideCorners": extract_js_function(app_js, "updateGuideCorners"),
                    "processTargetCorners": extract_js_function(app_js, "processTargetCorners"),
                },
            },
        )
        self.assertTrue(res["ok"])

    def test_plano23_fase4_estatisticas_subtabs_e_ajustes_details(self):
        """[Plano 23 - Fase 4] Valida seletor Mapa|Gráficos|Histórico, colunas ocultas <=480px e <details> em Ajustes."""
        html = read(INDEX_HTML)
        css = strip_css_comments(read(STYLE_CSS))

        for req_id in (
            "stats-subtabs",
            "stats-desktop-grid",
            "ajustes-advanced-camera",
            "ajustes-advanced-laser",
            "fps-select",
            "resolution-select",
            "btn-auto-calibrate-laser",
            "slider-threshold",
            "slider-purity",
            "slider-exposure",
            "adaptive-laser-block",
            "imu-sensitivity-block",
            "btn-open-serial-plotter",
        ):
            self.assertIn(f'id="{req_id}"', html)

        self.assertIn("Aponte para o alvo sem disparar e toque aqui.", html)
        self.assertIn(".rounds-history-table th:nth-child(2)", css)
        self.assertIn(".shots-history-table th:nth-child(2)", css)

        # Ajustes avançados dentro de .ajustes-col-left e .ajustes-col-right
        idx_left = html.index('class="ajustes-col-left"')
        idx_right = html.index('class="ajustes-col-right"')
        idx_adv_cam = html.index('id="ajustes-advanced-camera"')
        idx_adv_laser = html.index('id="ajustes-advanced-laser"')
        self.assertLess(idx_left, idx_adv_cam)
        self.assertLess(idx_adv_cam, idx_right)
        self.assertLess(idx_right, idx_adv_laser)

        # Seletor de Estatísticas dispara scheduleChartResize ao abrir Mapa ou Gráficos
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));
            let resizeCalls = 0;
            const rafQueue = [];
            const attrs = { "data-stats-section": "mapa" };
            const btns = ["mapa", "graficos", "historico"].map((sec, i) => ({
              active: i === 0, aria: String(i === 0),
              getAttribute: (k) => k === "data-stats-section" ? sec : null,
              setAttribute: (k, v) => { if (k === "aria-selected") btns[i].aria = v; },
              classList: { toggle: (c, f) => { if (c === "active") btns[i].active = !!f; } }
            }));
            let onClick = null;
            const statsSubtabs = { addEventListener: (ev, fn) => { if (ev === "click") onClick = fn; }, querySelectorAll: () => btns };
            const statsGrid = { setAttribute: (k, v) => { attrs[k] = v; }, getAttribute: (k) => attrs[k] };
            const statsEl = { id: "panel-stats", classList: { contains: c => c === "active-tab" } };
            const sandbox = {
              console, Math, Number, String, Array, Object, JSON, Date, Set, Map,
              performance: { now: () => 1000 },
              setTimeout: () => 1, clearTimeout: () => {},
              setInterval: () => 1, clearInterval: () => {},
              requestAnimationFrame: (cb) => { rafQueue.push(cb); return rafQueue.length; },
              cancelAnimationFrame: () => {},
              echarts: { init: (el) => ({ isDisposed: () => false, setOption() {}, getDom: () => el, resize: () => { resizeCalls++; } }) },
              document: {
                body: { classList: { contains: () => false, toggle() {} } },
                getElementById: (id) => ({
                  "stats-subtabs": statsSubtabs,
                  "stats-desktop-grid": statsGrid,
                  "panel-stats": statsEl,
                  "chart-target-map": { id: "chart-target-map", clientWidth: 320, clientHeight: 420 },
                  "chart-hf-gauge": { id: "chart-hf-gauge", clientWidth: 320, clientHeight: 220 }
                }[id] || null),
                querySelector: sel => sel === ".tab-card.active-tab" ? statsEl : null,
                querySelectorAll: () => []
              },
              module: { exports: {} }, exports: {}
            };
            sandbox.globalThis = sandbox;
            vm.createContext(sandbox);
            vm.runInContext(fs.readFileSync(input.ballistics, "utf8"), sandbox);
            sandbox.module.exports.initUI({});
            onClick({ target: { closest: () => btns[1] } });
            while (rafQueue.length) rafQueue.shift()();
            assert.strictEqual(attrs["data-stats-section"], "graficos");
            assert.ok(resizeCalls > 0);
            console.log(JSON.stringify({ ok: true, resizeCalls }));
            """,
            {"ballistics": str(BALLISTICS_JS)},
        )
        self.assertTrue(res["ok"])

    def test_plano23_fase6_revisao_usuario(self):
        """[Plano 23 - Fase 6] Valida header mobile curto sem corte, remoção de Telemetria Balística, Espelhar Câmera e Perfil de Desempenho."""
        html = read(INDEX_HTML)
        css = strip_css_comments(read(STYLE_CSS))
        app_js = read(APP_JS)

        # 1. Header mobile com texto curto inicial e sem corte rígido de largura
        self.assertIn('<span id="badge-status">DESLIGADA</span>', html)
        self.assertNotIn("max-width: 136px", css)
        self.assertNotIn("max-width: 96px", css)
        self.assertIn('"AGUARDANDO": "DESLIGADA"', app_js)
        self.assertIn('"CAMERA ATIVA": "ENQUADRAR"', app_js)
        self.assertIn('"ALVO TRAVADO": "PRONTO"', app_js)

        # 2. Remoção do cabeçalho redundante "Telemetria Balística" na aba Estatísticas
        self.assertNotIn("Telemetria Balística", html)

        # 3. Remoção da opção "Espelhar Câmera" e do bloco "Perfil de Desempenho" da UI
        self.assertNotIn('id="chk-flip"', html)
        self.assertNotIn("Espelhar Câmera", html)
        self.assertNotIn('id="select-perf-profile"', html)
        self.assertNotIn('id="perf-profile-status"', html)
        self.assertNotIn("Perfil de Desempenho", html)

    def test_plano26_aruco_universal_autozoom_pos_rodada_e_jspdf(self):
        """[Plano 26] Valida contratos de ArUco universal (A1-A4), Auto-Zoom, recalibracao no START e jsPDF direto."""
        html = read(INDEX_HTML)
        css = strip_css_comments(read(STYLE_CSS))
        app_js = read(APP_JS)
        aruco_js = read(ARUCO_JS)
        worker_js = read(SRC_DIR / "workers" / "aruco-worker.js")
        ballistics_js = read(BALLISTICS_JS)
        pdf_js = read(SRC_DIR / "exam_pdf_report.js")

        # 1. ArUco Universal + Worker ROI
        for sym in ("_closedDouglasPeucker", "_computeTargetMetrics", "needsZoomIn", "maxCoverage", "minMarginRatio"):
            self.assertIn(sym, aruco_js)
        for sym in ("extractRoiRgba", "estimateParallelogramMissingCorner", "refineMissingMarkersWithRoi"):
            self.assertIn(sym, worker_js)

        # 2. Auto-Zoom UI + Controlador
        self.assertIn('id="btn-zoom-auto"', html)
        self.assertIn(".zoom-auto-btn.active", css)
        for sym in ("getMaxEffectiveZoom", "evaluateAutoZoom", "setAutoZoomEnabled", "resetAutoZoomCycle"):
            self.assertIn(sym, app_js)

        # 3. Recalibracao Pos-Rodada sob START
        for sym in ("isPostCompletedRoundIdle", "markPendingPostMotionRecalibration", "activateImmediateArucoRecalibration", "onBeforeStartRecalibrate"):
            self.assertIn(sym, app_js)
        self.assertIn("onBeforeStartRecalibrate", ballistics_js)

        # 4. jsPDF direto com defer antes de exam_pdf_report.js + gerador de folhas A1-A4
        idx_jspdf = html.find('<script defer src="lib/jspdf.umd.min.js"></script>')
        idx_report = html.find('<script defer src="exam_pdf_report.js"></script>')
        self.assertNotEqual(idx_jspdf, -1)
        self.assertNotEqual(idx_report, -1)
        self.assertLess(idx_jspdf, idx_report)
        self.assertIn("generateArucoSheetPdf", pdf_js)

    def test_plano27_inicio_simulado_briefing_e_audio_diferenciado(self):
        """[Plano 27] Valida #exam-action-bar fora de <details>, CSS Nickelfox, briefing Cartilha PF, modal, overlay 3->2->1->ATIRE! e diferenciação sonora."""
        html = read(INDEX_HTML)
        css = strip_css_comments(read(STYLE_CSS))
        app_js = read(APP_JS)
        ballistics_js = read(BALLISTICS_JS)

        # 1. HTML fora de <details id="target-options-details">
        details_end = html.index("</details>", html.index('id="target-options-details"'))
        for req_id in (
            "exam-action-bar",
            "btn-open-exam-briefing",
            "btn-exam-instructions",
        ):
            self.assertIn(f'id="{req_id}"', html)
            self.assertGreater(html.index(f'id="{req_id}"'), details_end, f"{req_id} deve estar fora de <details> Opções")

        for modal_id in (
            "exam-briefing-modal",
            "briefing-mode-switcher",
            "btn-briefing-mode-defesa",
            "btn-briefing-mode-funcional",
            "exam-briefing-grid",
            "exam-briefing-safety",
            "exam-briefing-readiness",
            "btn-briefing-go-camera",
            "btn-briefing-confirm-start",
            "exam-start-overlay",
        ):
            self.assertIn(f'id="{modal_id}"', html)
        self.assertIn("Porte · Defesa Pessoal", html)
        self.assertIn("Porte · Funcional Condicionado", html)
        self.assertEqual(html.count('class="exam-briefing-stat"'), 4)
        self.assertIn("pointer-events: none", html)

        # 2. Regras CSS Nickelfox (Dark/Light Mode e Responsividade <= 480px)
        for css_token in (
            ".exam-action-bar",
            ".exam-briefing-backdrop",
            ".exam-briefing-card",
            ".exam-briefing-mode-btn.is-active",
            ".exam-briefing-grid",
            ".exam-briefing-readiness.is-ready",
            ".exam-start-overlay",
            ".exam-start-overlay.phase-stabilizing",
            ".exam-start-overlay.phase-countdown",
            ".exam-start-overlay.phase-go",
            ".exam-start-overlay.phase-series-pause",
            "body.light-mode .exam-start-overlay",
        ):
            self.assertIn(css_token, css)

        # 3. Fluxo JS: getStageBriefingData(), modal, overlay 3->2->1->ATIRE! e diferenciação sonora
        res = run_node(
            r"""
            const assert = require("assert");
            const fs = require("fs");
            const vm = require("vm");
            const input = JSON.parse(fs.readFileSync(0, "utf8"));

            const makeEl = (id, tag = "div") => {
              const classes = new Set();
              const listeners = {};
              const attrs = {};
              const el = {
                id,
                tagName: tag.toUpperCase(),
                hidden: id === "exam-briefing-modal" || id === "exam-start-overlay" || id === "btn-briefing-go-camera",
                disabled: false,
                textContent: "",
                innerText: "",
                innerHTML: "",
                value: "",
                dataset: {},
                children: [],
                style: {},
                classList: {
                  add: (...cs) => cs.forEach(c => classes.add(c)),
                  remove: (...cs) => cs.forEach(c => classes.delete(c)),
                  toggle: (c, f) => { if (f === undefined ? !classes.has(c) : f) classes.add(c); else classes.delete(c); },
                  contains: (c) => classes.has(c)
                },
                setAttribute: (k, v) => { attrs[k] = String(v); },
                getAttribute: (k) => attrs[k] ?? null,
                appendChild: (ch) => { el.children.push(ch); return ch; },
                addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
                dispatch: (ev, payload = {}) => {
                  const event = { target: payload.target || el, key: payload.key };
                  (listeners[ev] || []).forEach(fn => fn(event));
                },
                querySelectorAll: (sel) => sel === "[data-briefing-mode]" ? modeBtns : []
              };
              return el;
            };

            const els = {};
            const getEl = (id) => (els[id] = els[id] || makeEl(id));
            const modeBtns = [
              Object.assign(makeEl("btn-briefing-mode-defesa", "button"), { closest: (s) => s === "[data-briefing-mode]" ? modeBtns[0] : null }),
              Object.assign(makeEl("btn-briefing-mode-funcional", "button"), { closest: (s) => s === "[data-briefing-mode]" ? modeBtns[1] : null }),
              Object.assign(makeEl("btn-briefing-mode-livre", "button"), { closest: (s) => s === "[data-briefing-mode]" ? modeBtns[2] : null })
            ];
            modeBtns[0].setAttribute("data-briefing-mode", "PORTE_DEFESA");
            modeBtns[1].setAttribute("data-briefing-mode", "PORTE_FUNCIONAL");
            modeBtns[2].setAttribute("data-briefing-mode", "TREINO_LIVRE");
            els["btn-briefing-mode-defesa"] = modeBtns[0];
            els["btn-briefing-mode-funcional"] = modeBtns[1];
            els["btn-briefing-mode-livre"] = modeBtns[2];

            const timeouts = [];
            const intervals = [];
            const audioEvents = [];
            let locked = false;
            let stable = false;
            let navCam = 0;

            class AudioCtxMock {
              constructor() { this.state = "running"; this.currentTime = 1.0; this.destination = {}; }
              createOscillator() {
                const ev = { kind: "osc", type: null, freq: null, endFreq: null, start: null, stop: null, filterFreq: null };
                audioEvents.push(ev);
                return {
                  set type(v) { ev.type = v; },
                  get type() { return ev.type; },
                  frequency: {
                    setValueAtTime: (v) => { ev.freq = v; },
                    linearRampToValueAtTime: (v) => { ev.endFreq = v; }
                  },
                  connect: (node) => { if (node && node._isFilter) node._owner = ev; },
                  start: (t) => { ev.start = t; },
                  stop: (t) => { ev.stop = t; }
                };
              }
              createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
              createBiquadFilter() {
                const f = { _isFilter: true, _owner: null, type: null, frequency: { setValueAtTime: (v) => { if (f._owner) f._owner.filterFreq = v; else f._freq = v; } }, connect() {} };
                const origSet = f.frequency.setValueAtTime;
                f.frequency.setValueAtTime = (v) => { f._freq = v; if (f._owner) f._owner.filterFreq = v; };
                return f;
              }
            }

            const fireTimeout = (pred) => {
              const t = timeouts.find(x => x.active && pred(x));
              assert.ok(t, "Timeout esperado não encontrado");
              t.active = false;
              t.fn();
            };

            const sandbox = {
              console, Math, Number, String, Array, Object, JSON, Date, Set,
              performance: { now: () => 1000 },
              setTimeout: (fn, ms) => { const t = { id: timeouts.length + 1, fn, ms, active: true }; timeouts.push(t); return t.id; },
              clearTimeout: (id) => { const t = timeouts.find(x => x.id === id); if (t) t.active = false; },
              setInterval: (fn, ms) => { const i = { id: intervals.length + 1, fn, ms, active: true }; intervals.push(i); return i.id; },
              clearInterval: (id) => { const i = intervals.find(x => x.id === id); if (i) i.active = false; },
              requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
              window: { AudioContext: AudioCtxMock },
              AudioContext: AudioCtxMock,
              document: {
                body: { classList: { contains: () => false, toggle() {} } },
                getElementById: (id) => getEl(id),
                createElement: (tag) => makeEl("dyn_" + tag, tag),
                querySelectorAll: () => [],
                addEventListener: () => {}
              },
              module: { exports: {} }, exports: {}
            };
            sandbox.globalThis = sandbox;
            vm.createContext(sandbox);
            vm.runInContext(fs.readFileSync(input.ballistics, "utf8"), sandbox);
            const TA = sandbox.module.exports;

            // Metadados Cartilha sem termos burocráticos
            const forbidden = /\b(candidato|avaliando|credenciado|30 dias|recarregada)\b/i;
            const modes = TA.getExamModes();
            for (const mId of ["PORTE_DEFESA", "PORTE_FUNCIONAL"]) {
              assert.strictEqual(modes[mId].stages.length, 3);
              modes[mId].stages.forEach((st) => {
                assert.strictEqual(forbidden.test(JSON.stringify(st)), false);
              });
            }

            TA.initUI({
              isTargetLocked: () => locked,
              isDeviceStabilized: () => stable,
              onNavigateCamera: () => { navCam += 1; }
            });

            // getStageBriefingData()
            const bDef = TA.getStageBriefingData("PORTE_DEFESA", "silhueta_5m");
            assert.strictEqual(bDef.distanceM, 5);
            assert.strictEqual(bDef.parTimeSec, 20);
            assert.strictEqual(bDef.passPoints, 30);
            const bFunc = TA.getStageBriefingData("PORTE_FUNCIONAL", "cores_7m");
            assert.strictEqual(bFunc.parTimeSec, 8);
            assert.strictEqual(bFunc.passPoints, 72);

            // Fluxo do modal: bloqueio sem trava -> Ir para Câmera -> trava -> confirmar início
            getEl("btn-open-exam-briefing").dispatch("click");
            assert.strictEqual(TA.getState().briefing.modalOpen, true);
            assert.strictEqual(getEl("exam-briefing-modal").hidden, false);
            assert.strictEqual(getEl("btn-briefing-go-camera").hidden, false);
            assert.strictEqual(getEl("btn-briefing-confirm-start").disabled, true);

            getEl("btn-briefing-go-camera").dispatch("click");
            assert.strictEqual(TA.getState().briefing.modalOpen, false);
            assert.strictEqual(navCam, 1);

            locked = true;
            getEl("btn-open-exam-briefing").dispatch("click");
            assert.strictEqual(getEl("btn-briefing-go-camera").hidden, true);
            assert.strictEqual(getEl("btn-briefing-confirm-start").disabled, false);

            // Overlay stabilizing -> 3 -> 2 -> 1 -> PISTA LIBERADA · ATIRE! -> 700ms idle
            getEl("btn-briefing-confirm-start").dispatch("click");
            assert.strictEqual(getEl("exam-briefing-modal").hidden, true);
            assert.strictEqual(TA.getState().briefing.overlayPhase, "stabilizing");
            assert.strictEqual(getEl("exam-start-overlay").classList.contains("phase-stabilizing"), true);

            stable = true;
            intervals.find(x => x.active).fn();
            assert.strictEqual(TA.getState().briefing.overlayPhase, "countdown");
            assert.strictEqual(getEl("exam-overlay-main").textContent, "3");
            assert.strictEqual(audioEvents[audioEvents.length - 1].type, "triangle");
            assert.strictEqual(audioEvents[audioEvents.length - 1].freq, 660);

            fireTimeout(t => t.ms === 900);
            assert.strictEqual(getEl("exam-overlay-main").textContent, "2");
            fireTimeout(t => t.ms === 900);
            assert.strictEqual(getEl("exam-overlay-main").textContent, "1");
            fireTimeout(t => t.ms !== 700);
            assert.strictEqual(TA.getState().roundState, "running");
            assert.strictEqual(TA.getState().briefing.overlayPhase, "go");
            assert.strictEqual(getEl("exam-overlay-main").textContent, "PISTA LIBERADA · ATIRE!");
            const startTone = audioEvents[audioEvents.length - 1];
            assert.strictEqual(startTone.type, "square");
            assert.strictEqual(startTone.freq, 2400);

            fireTimeout(t => t.ms === 700);
            assert.strictEqual(TA.getState().briefing.overlayPhase, "idle");
            assert.strictEqual(getEl("exam-start-overlay").hidden, true);

            // Overtime whistle & Stop manual
            TA.playOvertimeWhistle();
            const whistleTone = audioEvents[audioEvents.length - 1];
            assert.strictEqual(whistleTone.type, "sawtooth");
            assert.strictEqual(whistleTone.freq, 950);

            TA.stopCurrentRound();
            const stopTone = audioEvents[audioEvents.length - 1];
            assert.strictEqual(stopTone.type, "triangle");
            assert.strictEqual(stopTone.freq, 780);
            assert.strictEqual(stopTone.endFreq, 520);

            // Diferenciação sonora playHitBeep (app.js) vs START (ballistics_echarts.js)
            const hitEvents = [];
            const hitCtx = {
              audioCtx: null,
              console,
              window: {
                AudioContext: class {
                  constructor() { this.state = "running"; this.currentTime = 2.0; this.destination = {}; }
                  createOscillator() {
                    const ev = { type: null, freq: null, stopAt: null };
                    hitEvents.push(ev);
                    return { set type(v) { ev.type = v; }, frequency: { setValueAtTime: (v) => { ev.freq = v; } }, connect() {}, start() {}, stop(t) { ev.stopAt = t; } };
                  }
                  createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
                }
              }
            };
            vm.createContext(hitCtx);
            vm.runInContext(input.playHitBeepFn, hitCtx);
            hitCtx.playHitBeep();
            assert.strictEqual(hitEvents[0].type, "sine");
            assert.strictEqual(hitEvents[0].freq, 1050);
            assert.ok(Math.abs((hitEvents[0].stopAt - 2.0) - 0.05) < 0.001);
            assert.notStrictEqual(hitEvents[0].type, startTone.type);
            assert.notStrictEqual(hitEvents[0].freq, startTone.freq);

            hitCtx.playHitBeep(420, 90, "triangle");
            assert.strictEqual(hitEvents[1].type, "triangle");
            assert.strictEqual(hitEvents[1].freq, 420);

            console.log(JSON.stringify({ ok: true }));
            """,
            {
                "ballistics": str(BALLISTICS_JS),
                "playHitBeepFn": extract_js_function(app_js, "playHitBeep"),
            },
        )
        self.assertTrue(res["ok"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
