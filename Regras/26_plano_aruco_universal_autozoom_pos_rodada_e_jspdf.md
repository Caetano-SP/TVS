# Plano 26: Captação Universal de ArUcos (A1–A4 / Qualquer Dimensão), Auto-Zoom de Calibração, Recalibração Pós-Rodada sob START e Inserção Direta do jsPDF

* **Data de Criação:** 2026-12-18
* **Status:** Concluído (Todas as 6 etapas executadas e validadas)
* **Referências Relacionadas:**
  * `Regras/00_diretrizes_e_fluxo.md`
  * `Regras/04_arquitetura_backend_e_camera.md`
  * `Regras/14_plano_integracao_target_identifier.md`
  * `Regras/18_Melhorias_Em_imu.md`
  * `Regras/22_plano_otimizacao_mobile_fps_e_cameras.md`
  * `Regras/23_plano_responsividade_e_ux_intuitiva.md`
* **Escopo:**
  1. **Captação Universal de ArUcos (Folhas A1, A2, A3 e A4 + Qualquer Dimensão de Marcador):** eliminar gargalos geométricos e de escala no detector `ArUcoUniversalDetector` (`edit/src/lib/aruco_universal.js`) e no worker (`edit/src/workers/aruco-worker.js`) para detectar do menor ao maior ArUco em qualquer folha ISO série A (retrato ou paisagem), sem perder a taxa de zero falsos positivos.
  2. **Zoom Automático na Câmera (`Auto-Zoom`):** controlador determinístico em malha fechada (`edit/src/app.js`) que combina zoom óptico/hardware (`MediaTrackCapabilities.zoom`) e fallback digital (`state.digitalZoom`) para localizar os 4 marcadores e enquadrar a folha na faixa ideal de calibração automaticamente.
  3. **Recalibração Pós-Movimento Apenas Após Pressionar `START` (Quando Já Houver Rodada Feita):** após concluir uma rodada, qualquer movimento detectado pelo IMU ou Watchdog Óptico apenas sinaliza recalibração pendente (sem destravar/recalibrar em loop nem tirar o usuário da aba de Estatísticas ou do modal PDF), executando a recalibração somente quando o usuário pressionar o botão `START`.
  4. **Inserção Direta do `jsPDF`:** inclusão explícita e 100% offline de `lib/jspdf.umd.min.js` no carregamento principal (`edit/src/index.html`), garantindo disponibilidade imediata em navegador desktop, mobile web e APK Android (Capacitor), além de suporte opcional à exportação de folhas de alvo A1–A4 com ArUcos configuráveis.

---

## 1. Diagnóstico do Estado Atual (Baseado no Código)

| Frente | Estado Atual no Código | Gargalo / Problema |
| :--- | :--- | :--- |
| **Detecção ArUco (`aruco_universal.js`)** | Pirâmide começa em `640px` até `1920px` (`detectMarkersDownsampled`); 2 passes de limiarização (`maxDim/28` e `maxDim/64`); `minPerimeter = max(32, maxDim/34)`; `_validateTargetQuartet` exige `minEdge >= avgMarkerSide * 1.8`, `maxSide/minSide <= 2.6`, `area >= 2500` e `area >= 1.5%` do frame. | **ArUcos muito pequenos** (A1/A2 distantes ou marcadores de 1,5–2 cm em A4) são descartados por `minPerimeter` e pela trava `area < 1.5%` antes de o zoom atuar. **ArUcos muito grandes** (marcadores largos perto da câmera) sofrem efeito *hollow border* (janela adaptativa menor que a borda preta) e esbarram em `minEdge < avgMarkerSide * 1.8`. |
| **Zoom da Câmera (`app.js`)** | `applyCameraZoom()` já suporta hardware zoom (`caps.zoom`) + digital zoom (`state.digitalZoom`), mas apenas por ação manual (presets `1x/1.5x/2x/3x` e slider `1.0x–4.0x`). | Exige ajuste manual do usuário conforme muda a folha (A1 vs A4) ou a distância do tripé, além de limitar o teto em `4.0x` mesmo quando o hardware suporta zoom óptico maior. |
| **Recalibração Pós-Movimento (`app.js`)** | `handleDeviceMotion`, `handleDeviceOrientation` e `evaluateOpticalDrift` disparam `onCameraMotionOrDriftDetected()` sempre que `state.isTargetLocked && !state.isAutoRecalibrating`, iniciando recalibração automática imediata e chamando `switchTab("tab-camera")` no timeout de 10s. | Ao término de uma rodada, se o usuário pegar o celular para ver a aba **Estatísticas** ou gerar o **PDF**, o sistema dispara recalibrações contínuas, bipes e redireciona para a aba Câmera. |
| **Inserção `jsPDF` (`index.html`, `exam_pdf_report.js`)** | `edit/src/lib/jspdf.umd.min.js` (v2.5.2) existe em disco e em `data/lib/`, mas **não** possui tag `<script defer src="lib/jspdf.umd.min.js">` em `edit/src/index.html`; depende de injeção dinâmica tardia em `ensureJsPdfLoaded()` ao abrir `#pdf-export-modal`. | Risco de falha ou atraso em WebView Android offline / CSP / clique rápido em exportar relatório; biblioteca não fica pronta de imediato no bootstrap da página. |

---

## 2. Arquitetura da Solução

```mermaid
flowchart TD
  StartCal["Calibração ArUco Armada\n(Qualquer Folha A1–A4 / Qualquer Tamanho ArUco)"] --> Pyramid["Detector Multi-Escala Universal\n(320px .. origMax + 3 passes adaptativos)"]
  Pyramid --> Found{"Quantos ArUcos\ndetectados?"}
  Found -- "0 a 3" --> AutoExplore["Auto-Zoom Estágio A\n(Exploratório: recua se colado na borda\nou avança passo-a-passo se pequeno/ausente)"]
  AutoExplore --> SettleA["Aguarda 350–450ms\n(estabilização foco/AE)"]
  SettleA --> Pyramid
  Found -- "4 (Quarteto Válido)" --> FrameCheck{"Enquadramento Ideal?\n(55%–82% do frame,\nmargem >= 6%, lado >= 24px)"}
  FrameCheck -- "Não (muito longe ou perto)" --> AutoRefine["Auto-Zoom Estágio B\n(Ajuste proporcional amortecido + histerese)"]
  AutoRefine --> SettleB["Aguarda 300ms"]
  SettleB --> Pyramid
  FrameCheck -- "Sim (ou limite de zoom)" --> Lock["Trava Alvo (Homografia outerCorners)\nCongela Zoom + ISP Lock"]

  Lock --> Motion{"Movimento IMU /\nWatchdog Óptico?"}
  Motion -- "Rodada ATIVA ou\nsem rodada feita" --> ImmediateRecalib["Fluxo Atual:\nPausa laser + Recalibração imediata"]
  Motion -- "Rodada JÁ FEITA\n(stopped/idle + histórico)" --> PendingFlag["pendingPostMotionRecalibration = true\nLaser pausado | Sem loop | Sem sair de Estatísticas/PDF"]
  PendingFlag --> UserStart["Usuário pressiona START"]
  UserStart --> TriggerRecalib["Executa Recalibração ArUco + Auto-Zoom\nAo travar -> inicia rodada automaticamente"]
```

---

## 3. Especificação Técnica por Pilar

### 3.1. Pilar 1 — Captação Universal de ArUcos (A1, A2, A3, A4 e Qualquer Dimensão)

#### 3.1.1. Pirâmide Multi-Escala Estendida (`edit/src/lib/aruco_universal.js`)
* **Escalas descendentes + ascendentes:** expandir `detectMarkersDownsampled(rgbaData, origW, origH, maxDim)` para cobrir desde marcadores gigantes (muito próximos) até marcadores minúsculos (folha A1/A2 distante ou ArUco pequeno em A4):
  * Níveis de pirâmide sugeridos: `[320, 480, 640, 960, 1280, 1600, 1920, origMax]` (deduplicados e limitados ao `origMax` real do frame).
  * Ordem inteligente de busca: inicia em `_lastGoodDim` (ou `640px` por padrão), expande para cima (`960 → 1280 → 1920 → origMax`) se encontrar poucos/nenhum marcador, e testa escala reduzida (`480 → 320`) quando houver contornos gigantes ou bordas cortadas.
* **3 Passes de Limiarização Adaptativa em `detectMarkers()`:**
  1. **Passe Padrão (médio):** `win = odd(max(15, round(maxDim / 28)))`, `cut = 7`.
  2. **Passe Fino (ArUcos muito pequenos / A1–A4 distantes):** `win = odd(max(5, round(maxDim / 84)))`, `cut = 4`.
  3. **Passe Largo (ArUcos muito grandes / próximos — evita *hollow border*):** `win = odd(max(31, round(maxDim / 12)))`, `cut = 9`.
  * *Otimização:* o 2º e o 3º passes só executam se os anteriores encontrarem `< 4` marcadores válidos (custo zero no caminho feliz).

#### 3.1.2. Limites de Contorno e Validação Geométrica Independentes de Escala
* **`minPerimeter` e `maxPerimeter` em `findCandidateQuads()`:**
  * Desacoplar o piso rígido de `maxDim / 34`: usar `minPerimeter = Math.max(24, Math.round(maxDim / 80))` (permite decodificar ArUcos de até `~6–7 px` de lado em alta resolução, com a validação estrita de borda 100% preta + quiet-zone + Hamming = 0 impedindo falsos positivos).
  * `maxPerimeter = 0.92 * (2 * (w + h))` para suportar ArUcos gigantes em quadro fechado.
  * Em `_isPlausibleQuad()`: flexibilizar área mínima para `area >= 36` (`6×6 px` mínimos) e `minSide >= Math.max(6, minPerimeter / 6)`.
  * Remover o salto de linha `rowStep = 2` quando estiver no passe fino de alta resolução (`maxDim > 960`), garantindo que marcadores pequenos não sejam pulados.
* **Validação de Quarteto (`_validateTargetQuartet`) para A1–A4 e Qualquer Dimensão de ArUco:**
  * **Proporção marcador/folha (ArUcos grandes em A4 até ArUcos minúsculos em A1):**
    * Reduzir trava `minEdge < avgMarkerSide * 1.8` para `minEdge < avgMarkerSide * 1.15` (impede apenas sobreposição real dos quadrados, aceitando ArUcos muito grandes proporcionalmente à folha).
  * **Perspectiva em folhas grandes (A1/A2 em tripé baixo/alto):**
    * Ajustar `maxSide / minSide` de `2.6` para `3.2`.
    * Ajustar `maxEdge / minEdge` de `4.0` para `4.5` (cobre folhas A1–A4 tanto em retrato quanto em paisagem com inclinação acentuada).
  * **Área mínima no frame (crucial para detecção pré-Auto-Zoom):**
    * Reduzir trava de `area < 2500` e `area < frameArea * 0.015` para `area < 900` e `area < frameArea * 0.0035` (`0.35%` da área do frame).
    * **Regra de segurança:** se `area < frameArea * 0.03`, o quarteto é marcado com flag `needsZoomIn: true`, disparando o **Auto-Zoom** antes de travar a homografia final, mantendo alta precisão de impacto do laser!
* **Retificação Canônica Independente da Folha (`A1`, `A2`, `A3`, `A4`):**
  * Como todas as folhas ISO série A mantêm a mesma razão $\sqrt{2} \approx 1{,}414$, a homografia via `outerCorners` normaliza qualquer folha (A1: `594×841 mm`, A2: `420×594 mm`, A3: `297×420 mm`, A4: `210×297 mm`) para o espaço canônico do alvo (`600×800` em retrato ou detecção automática de orientação) sem exigir configuração manual de tamanho de papel.
  * Retornar no objeto `corners` de `identifyTargetCorners()` as métricas geométricas para o Auto-Zoom:
    * `bbox` (`minX, minY, maxX, maxY, width, height`) baseada em `outerCorners`;
    * `coverageW`, `coverageH`, `maxCoverage`, `areaRatio`;
    * `minMarginRatio` (menor distância normalizada de qualquer canto às 4 bordas do frame);
    * `minMarkerSidePx`, `avgMarkerSidePx`.

#### 3.1.3. Refinamento de ROI de Alta Resolução no Worker (`edit/src/workers/aruco-worker.js`)
* Durante a calibração (`mode === "calibration"`), quando a pirâmide retornar `2` ou `3` marcadores válidos e faltar apenas `1–2` marcadores (caso clássico de A1/A2 distante com iluminação irregular em um canto), o worker pode estimar a posição esperada do canto faltante por paralelogramo e executar um **recorte local (ROI) em resolução nativa** naquela região antes de desistir do frame.

---

### 3.2. Pilar 2 — Zoom Automático na Câmera (`Auto-Zoom`) para Garantir Calibração

#### 3.2.1. Controle de Hardware + Digital Zoom (`edit/src/app.js`)
* **Teto dinâmico de zoom:**
  * Consultar `track.getCapabilities().zoom`.
  * `maxHwZoom = caps?.zoom?.max || 1.0`.
  * `maxEffectiveZoom = Math.max(4.0, Math.min(8.0, maxHwZoom))` (aproveita zoom óptico nativo acima de `4x` quando disponível, sem exceder `4.0x` em zoom puramente digital para preservar nitidez do pulso laser).
* **UI na barra `.camera-zoom-bar` (`edit/src/index.html`):**
  * Adicionar botão toggle **`Auto`** (`id="btn-zoom-auto"`, ativo por padrão ao iniciar calibração).
  * Se o usuário interagir manualmente com os presets (`1x`, `1.5x`, `2x`, `3x`) ou com o slider `#camera-zoom-slider`, o modo `Auto` é pausado manualmente (`state.autoZoomEnabled = false`) até ser reativado ou uma nova calibração automática ser disparada.
  * Exibir telemetria discreta no badge `#camera-aruco-state` durante o ajuste (ex.: `AUTO-ZOOM 2.2x · ENQUADRANDO`).

#### 3.2.2. Algoritmo em Malha Fechada (Anti-Hunting)
* **Parâmetros de estado (`state.autoZoom`):**
  * `enabled: true`
  * `phase: "idle" | "exploring" | "framing" | "settled"`
  * `lastAdjustAt: 0`
  * `settleMs: 380` (aguarda estabilização do foco automático / AE após `applyConstraints`)
  * `stepCount: 0`, `maxSteps: 6` (limite rígido por ciclo de calibração para evitar loop infinito)
  * `exploreSequence: [1.0, 1.5, 2.0, 2.6, 3.2, 4.0]` (filtrada até `maxEffectiveZoom`)
  * `exploreIndex: 0`, `noMarkerSince: 0`
* **Estágio A — Busca Exploratória (`detectedMarkers.length < 4`):**
  1. Se `detectedMarkers.length === 0`:
     * Aguarda `700 ms` no nível atual antes de avançar.
     * Se `zoomLevel > 1.05` e nunca travou nesse nível, recua primeiro para `1.0x` (caso de folha A1/A2 muito próxima).
     * Em seguida percorre `exploreSequence` até localizar marcadores.
  2. Se `1 <= detectedMarkers.length <= 3`:
     * Verifica se algum marcador está a menos de `4%` da borda do frame (`edgeClipped`): aplica **zoom out** (`zoom * 0.80`, mín. `1.0x`) para trazer o 4º canto para dentro do quadro.
     * Caso contrário, se `avgMarkerSidePx < 22`: aplica **zoom in** controlado (`+0.5x`) para dar resolução suficiente ao 4º marcador.
* **Estágio B — Enquadramento Ótimo (`4/4` ArUcos detectados):**
  * Avalia `maxCoverage = Math.max(coverageW, coverageH)`, `minMarginRatio` e `minMarkerSidePx`:
  * **Zona morta (Histerese — sem ajuste, pronto para travar):**
    * `maxCoverage` entre **`0.55` e `0.82`**, `minMarginRatio >= 0.05` e `minMarkerSidePx >= 20`.
    * Marca `phase = "settled"` e libera o `autoLock` imediato dos 4 ArUcos!
  * **Muito distante (`maxCoverage < 0.55` ou `minMarkerSidePx < 20`):**
    * Calcula fator proporcional amortecido:
      $$\text{targetZoom} = \text{clamp}\left(z_{\text{atual}} \times \left(1 + 0.7 \times \left(\frac{0.70}{\max(\text{maxCoverage}, 0.15)} - 1\right)\right),\ 1.0,\ z_{\max}\right)$$
    * Limita o salto por passo a no máximo `+0.8x` para não perder o alvo fora do eixo óptico.
    * Se já estiver no limite `z_max`, aceita o enquadramento atual (`phase = "settled"`).
  * **Muito próximo / quase cortando (`maxCoverage > 0.86` ou `minMarginRatio < 0.04`):**
    * Reduz zoom (`z_atual * 0.84`, mín. `1.0x`). Se já estiver em `1.0x`, aceita e trava (`phase = "settled"`).
* **Integração com `lockTarget()`:**
  * Enquanto `state.autoZoom.phase === "framing"` (ajuste de zoom em curso), o timer de `autoLock` (350ms) aguarda o `settleMs` para travar já no frame nítido e bem enquadrado.
  * Ao concluir `lockTarget()`, trava o zoom no nível final (`syncZoomControlsDisabled(true)`) e aplica o ISP lock normalmente.

---

### 3.3. Pilar 3 — Recalibração Pós-Movimento Apenas Após Pressionar `START` (Após Rodada Concluída)

#### 3.3.1. Regra de Negócio
> Após uma rodada já ter sido realizada, se o usuário movimentar o aparelho (ex.: tirar do tripé ou manusear para visualizar a aba **Estatísticas** ou exportar o **PDF**), o sistema **não deve** recalibrar automaticamente nem trocar de aba. A recalibração só será executada quando o usuário pressionar o botão **`START`** para iniciar a próxima rodada.

#### 3.3.2. Estados e Condições (`edit/src/app.js` + `edit/src/ballistics_echarts.js`)
* **Novas flags em `state` (`edit/src/app.js`):**
  * `pendingPostMotionRecalibration: false`
  * `pendingRecalibReason: null`
  * `autoStartAfterRecalib: false`
* **Função de verificação `isPostCompletedRoundIdle()`:**
  * Consulta `const taState = window.TargetAnalytics?.getState?.();`
  * Retorna `true` se e somente se:
    1. **Não há rodada ativa:** `taState.roundState !== "running" && taState.roundState !== "preparing"`
    2. **Já houve rodada realizada na sessão:**
       `taState.roundState === "stopped"` **OU** `(Array.isArray(taState.roundsHistory) && taState.roundsHistory.length > 0)` **OU** `(Array.isArray(taState.currentShots) && taState.currentShots.length > 0)`
* **Alteração em `onCameraMotionOrDriftDetected(reason)` (`edit/src/app.js`):**
  * Logo no início (após checar `isTargetLocked` e `!isAutoRecalibrating`):
    ```js
    if (isPostCompletedRoundIdle()) {
      markPendingPostMotionRecalibration(reason);
      return;
    }
    ```
  * **O que `markPendingPostMotionRecalibration(reason)` faz:**
    1. Define `state.pendingPostMotionRecalibration = true` e `state.pendingRecalibReason = reason`.
    2. Pausa detecção de laser (`state.laserDetectionPaused = true`) por segurança.
    3. **NÃO** destrava `isTargetLocked` à força de forma a redirecionar tela, **NÃO** inicia `stabilityMonitorId`, **NÃO** inicia `autoRecalibTimeoutId`, **NÃO** ativa `arucoCalibrationArmed`, **NÃO** chama `switchTab("tab-camera")` e **NÃO** emite alarme sonoro contínuo.
    4. Atualiza apenas um indicador discreto de status/diagnóstico:
       * Badge: `"MOVIMENTO — RECALIBRA NO START"`
       * Diagnóstico: `"Movimento detectado após a rodada. Visualize suas estatísticas normalmente; o alvo será recalibrado ao pressionar START."`
  * **Economia de recursos enquanto pendente:**
    * `runOpticalDriftWatchdog()` e `handleDeviceMotion()` ignoram novos disparos de drift enquanto `state.pendingPostMotionRecalibration === true` (zero CPU desperdiçada com ArUco em segundo plano enquanto o usuário lê gráficos ou exporta PDF).
* **Disparo sob Demanda no Botão `START` (`edit/src/ballistics_echarts.js` → `startOrStopRound()`):**
  * Novo callback opcional em `TargetAnalytics.initUI({ onBeforeStartRecalibrate })`:
  * Quando o usuário pressiona **`START`** (`roundState === "idle" || roundState === "stopped"`):
    * Se `state.pendingPostMotionRecalibration === true`:
      1. `onBeforeStartRecalibrate()` retorna `true` (intercepta o início imediato da contagem).
      2. Limpa `state.pendingPostMotionRecalibration = false` e marca `state.autoStartAfterRecalib = true`.
      3. Executa a recalibração completa (destrava homografia antiga, arma `arucoCalibrationArmed = true`, habilita `Auto-Zoom` e monitora estabilização IMU + timeout de 10s).
      4. Opcionalmente mostra banner/status `"RECALIBRANDO ALVO PARA INICIAR..."` (e abre a aba Câmera apenas se necessário para o usuário enquadrar).
      5. Assim que `lockTarget()` travar os 4 ArUcos e recalibrar o fundo do laser:
         * Se `state.autoStartAfterRecalib === true`, zera a flag e chama `window.TargetAnalytics.startOrStopRound()` automaticamente para iniciar a rodada!
      6. Se der timeout (10s sem alvo) ou o usuário cancelar a calibração, zera `state.autoStartAfterRecalib = false` e informa `"ALVO PERDIDO — ENQUADRE E CALIBRE NOVAMENTE"`.
  * **Nota de segurança para rodada ATIVA (`running` / `preparing`):**
    * Se o movimento ocorrer **durante** uma rodada em andamento (`running`/`preparing`), mantém-se integralmente o comportamento atual (rollback de tiros suspeitos, pausa/interrupção da rodada e recalibração de proteção).

---

### 3.4. Pilar 4 — Inserção Direta do `jsPDF`

#### 3.4.1. Carregamento Direto e Offline-First (`edit/src/index.html`)
* Inserir explicitamente a biblioteca local antes de `exam_pdf_report.js`:
  ```html
  <script defer src="lib/jspdf.umd.min.js"></script>
  <script defer src="exam_pdf_report.js"></script>
  ```
* Manter `ensureJsPdfLoaded()` em `edit/src/exam_pdf_report.js` como *fallback* idempotente: como `resolveJsPdfCtor()` já detecta `window.jspdf.jsPDF` imediatamente, o retorno passa a ser síncrono/instantâneo (`Promise.resolve(ctor)`), sem injeção tardia de `<script>` e sem risco de falha em WebView Android offline.

#### 3.4.2. Garantia de Empacotamento e Sincronia
* Verificar e garantir no `edit/tools/gerenciador_projeto.py` (e no build `android_app/www/`):
  * `edit/src/lib/jspdf.umd.min.js` → copiado para `backup/src/lib/jspdf.umd.min.js`
  * Comprimido em `data/lib/jspdf.umd.min.js.gz` e `data/lib/jspdf.umd.min.js.br`
  * Sincronizado em `android_app/www/lib/jspdf.umd.min.js`

#### 3.4.3. Uso Integrado do `jsPDF` (Relatórios + Folhas de Alvo ArUco A1–A4)
1. **Relatório de Desempenho / Estatísticas (`edit/src/exam_pdf_report.js`):**
   * Garantir que tanto em modo **Prova PM** quanto em **Treino Livre** o PDF inclua os gráficos ECharts, o snapshot canônico dos impactos e a tabela de estatísticas, funcionando sem interrupções após a rodada (integrado ao Pilar 3).
   * Incluir no cabeçalho técnico do relatório os metadados da calibração (modelo/dicionário ArUco detectado e fator de zoom aplicado, quando disponíveis).
2. **Gerador Offline de Folha de Alvo ArUco via `jsPDF` (Opcional / Etapa Complementar):**
   * Expor utilitário `generateArucoSheetPdf({ format: 'a4' | 'a3' | 'a2' | 'a1', orientation: 'portrait' | 'landscape', markerSizeMm, dictionary, ids })` usando o próprio `window.jspdf.jsPDF` já carregado, permitindo ao usuário gerar e imprimir folhas em A1, A2, A3 ou A4 com qualquer tamanho de ArUco diretamente do aplicativo (100% offline).

---

## 4. Etapas de Execução

| Etapa | Descrição | Arquivos Alvo | Status |
| :---: | :--- | :--- | :---: |
| **1** | **Detector ArUco Universal (A1–A4 / Qualquer Dimensão):** estender pirâmide (`320px..origMax`), adicionar 3º passe adaptativo largo + passe fino, flexibilizar `_isPlausibleQuad` e `_validateTargetQuartet`, retornar métricas `bbox`/`coverage`/`minMarginRatio` e adicionar ROI de canto faltante no worker. | `edit/src/lib/aruco_universal.js`, `edit/src/workers/aruco-worker.js` | `[x] Concluída` |
| **2** | **Auto-Zoom de Calibração:** implementar controlador em malha fechada (Estágio A exploratório + Estágio B enquadramento 55%–82% com histerese e `settleMs`), suporte a teto dinâmico de zoom hardware/digital e botão `Auto` na UI da câmera. | `edit/src/app.js`, `edit/src/index.html`, `edit/src/style.css` | `[x] Concluída` |
| **3** | **Recalibração Pós-Rodada sob `START`:** implementar `isPostCompletedRoundIdle()`, `markPendingPostMotionRecalibration()`, suspensão de watchdog/IMU enquanto pendente e gatilho automático no botão `START` (`onBeforeStartRecalibrate` + `autoStartAfterRecalib`). | `edit/src/app.js`, `edit/src/ballistics_echarts.js` | `[x] Concluída` |
| **4** | **Inserção Direta do `jsPDF`:** adicionar `<script defer src="lib/jspdf.umd.min.js">` em `edit/src/index.html`, validar fallback em `exam_pdf_report.js`, adicionar metadados de calibração no relatório e (se aprovado) utilitário de geração de folha A1–A4. | `edit/src/index.html`, `edit/src/exam_pdf_report.js`, `edit/src/app.js` | `[x] Concluída` |
| **5** | **Testes Automatizados e Validação Empírica:** criar suíte dedicada em `test/` cobrindo A1–A4 sintéticos (do menor ao maior ArUco), máquina de estados do Auto-Zoom, bloqueio de recalibração pós-rodada até `START` e geração de PDF via `jsPDF`. | `test/test_aruco_universal.py`, `test/test_plano26_aruco_autozoom_jspdf.py`, `test/test_frontend_diagnostics.py` | `[x] Concluída` |
| **6** | **Empacotamento e Documentação:** executar `gerenciador_projeto.py all` (backup + `.gz`/`.br` em `data/`), sincronizar `android_app/www/` se aplicável e atualizar `Regras/26_...md` e `Regras/historico_alteracoes.md`. | `backup/`, `data/`, `Regras/` | `[x] Concluída` |

---

## 5. Matriz de Validação e Critérios de Aceite

1. **Folhas A1, A2, A3 e A4 + Dimensões Extremas de ArUco:**
   * Testes sintéticos (Node/Python) renderizando folhas A4, A3, A2 e A1 com ArUcos **pequenos** (lado ~12–16 px no frame), **médios** (~40–80 px) e **grandes** (~160–240 px, `minEdge/avgMarkerSide ≈ 1.3`), em retrato e paisagem, com rotação/perspectiva: **100% de detecção com 0 falsos positivos**.
2. **Auto-Zoom Determinístico:**
   * Simulação de folha ocupando `12%` do frame → Auto-Zoom converge em ≤ 4 passos para `55%–82%` sem oscilar (*hunting*).
   * Simulação de folha ocupando `95%` com zoom `2.5x` → Auto-Zoom reduz zoom até recuperar margem `>= 5%`.
   * Interação manual no slider/preset desativa `Auto` imediatamente; travamento (`lockTarget`) bloqueia os controles de zoom.
3. **Recalibração Pós-Rodada Apenas no `START`:**
   * Com rodada concluída (`roundsHistory.length >= 1` ou `roundState === "stopped"`), simular `onCameraMotionOrDriftDetected("imu_motion")` e `onCameraMotionOrDriftDetected("optical_drift")`:
     * **NÃO** entra em `isAutoRecalibrating`;
     * **NÃO** chama `switchTab("tab-camera")`;
     * Marca `pendingPostMotionRecalibration === true` e `laserDetectionPaused === true`.
   * Usuário navega para Estatísticas e abre Modal PDF sem nenhuma interrupção.
   * Ao clicar em `START`: dispara recalibração (`isAutoRecalibrating = true`, `arucoCalibrationArmed = true`) e inicia a nova rodada assim que travar os 4 ArUcos.
   * Durante rodada **ativa** (`roundState === "running"`), movimento continua interrompendo e recalibrando imediatamente (sem regressão de segurança).
4. **Inserção do `jsPDF`:**
   * `edit/src/index.html` contém `<script defer src="lib/jspdf.umd.min.js">` antes de `exam_pdf_report.js`.
   * `ExamPdfReport.exportReportPdf()` gera blob PDF válido (`%PDF-`) offline sem erro.
   * `data/lib/jspdf.umd.min.js.gz` e `.br` existem e estão atualizados após `gerenciador_projeto.py all`.
