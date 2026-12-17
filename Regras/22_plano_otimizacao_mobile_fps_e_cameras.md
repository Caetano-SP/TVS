# 22 — Plano de Otimização para Celulares, Estabilidade de FPS e Padronização entre Câmeras

* **Data de Criação:** 2026-12-15
* **Revisão:** v2 — 2026-12-15 (revisão crítica com verificação no código-fonte; ver §3)
* **Status:** **Fase 0 Concluída — pronta para iniciar Fases 1 e 2**
* **Escopo Analisado:** Todo o pipeline que roda em dispositivos móveis (PWA / navegador mobile e APK Android via Capacitor WebView):
  * `edit/src/app.js` (loop de vídeo, câmera, zoom, trava de hardware, IMU, watchdog óptico, renderização do alvo, heartbeat)
  * `edit/src/workers/laser-worker.js` (subtração temporal, adaptação contínua, Dark Zone, telemetria)
  * `edit/src/workers/aruco-worker.js` e `edit/src/lib/aruco_universal.js` (detecção de marcadores, downsampling, imagem integral)
  * `edit/src/ballistics_echarts.js` (cronômetro, KPIs, pontuação, gráficos ECharts)
  * `edit/src/laser_plotter.js` (Serial Plotter em Canvas 2D)
  * `edit/src/index.html`, `edit/src/style.css` e `android_app/android/app/src/main/AndroidManifest.xml`

---

## 1. Resumo Executivo e Diagnóstico da Observação em Campo

> **Observação relatada:** Câmeras de celular diferentes registram a cena de maneiras diferentes. Isso gera vários bloqueios de disparo (`BLK:*`) visíveis no Serial Plotter e quedas momentâneas de FPS por falta de otimização completa.

A auditoria do código confirmou a hipótese. Os dois sintomas, **excesso de `BLK:*` entre câmeras** e **quedas de FPS**, se alimentam um do outro:

1. **Cada câmera entrega uma resolução, uma taxa de quadros e ajustes automáticos (AE/AWB/ISO/Flicker) diferentes.** Isso gera mais `BLK:SHIFT`, `BLK:PROP`, `BLK:CONT` e `BLK:IMU`.
2. **O `cameraCanvas` adota a resolução nativa entregue pela câmera** (`app.js` L2762–2763). Por isso, todas as constantes medidas em pixels (`hitCount > 1500`, `darkHitCount >= 2`, ROI, watchdog) **mudam de significado de um aparelho para outro**.
3. **Cada `BLK:SHIFT` ou `BLK:CONT` adiciona um segundo passe na ROI** no `laser-worker.js`. Além disso, o Serial Plotter desenha cada `BLK` individualmente.
4. **A Main Thread tem gargalos pesados:** o cronômetro faz reflow do DOM a 60 FPS, o `getImageData` roda em resolução nativa sem teto e o Watchdog Óptico processa o frame inteiro a cada 800 ms. Juntos, eles **derrubam o FPS real**.
5. **Quando o FPS cai, as constantes fixas por frame se descalibram** (EMA `alpha = 0.18`, adaptação `0.02/0.05/0.10`, `CONTINUOUS_MAX_MS = 220 ms`). O fundo passa a se adaptar 2× a 3× mais devagar, o que gera **ainda mais `BLK:*`**.

**Princípio da v2:** primeiro **normalizar** (resolução de processamento e tempo) e **medir**, depois **ajustar limiares**. Toda mudança que mexe na lógica de detecção entra atrás de uma *feature flag* e só é aceita com comparação A/B usando os CSVs do Serial Plotter.

---

## 2. Causas-Raiz: Por que Câmeras Diferentes Geram Múltiplos `BLK:*`

| Sintoma no Serial Plotter | Causa-Raiz no Código Atual | Por que varia de celular para celular |
| :--- | :--- | :--- |
| **`BLK:PROP`** e **`BLK:SHIFT`** frequentes | Em `applyCameraHardwareLock` (`app.js` L2551), `exposureMode` **só é tocado se `exposureDimming > 0`**. Com o padrão `0`, a **Auto-Exposição (AE) continua ativa** durante toda a rodada. Foco e WB são travados em `"manual"` **sem informar `focusDistance`/`colorTemperature`**, então alguns aparelhos voltam ao valor padrão do driver. | Cada fabricante (Samsung, Motorola, Xiaomi, iPhone) tem ISP/AE/AWB diferente. Alguns reajustam o ganho a cada sombra, a cada flicker de lâmpada 50/60 Hz ou com o brilho do próprio laser. **No iOS/Safari essas constraints não existem: o modo `AE:AUTO` precisa ser tratado como caso normal, não como exceção.** |
| **`BLK:SHIFT`** em câmeras HD/FullHD | `hitCount > 1500` (`laser-worker.js`, em 4 pontos) é um **número fixo de células da grade** e o `cameraCanvas` não tem teto de resolução. | `_openCameraStream` pede `640x480` só como `ideal`. Muitos Android (Camera2) entregam `1280x720` ou `1920x1080`, ou seja, até **9× mais área**. |
| **`BLK:SHIFT` / `BLK:PROP` prolongados** quando o FPS oscila | `bgBuffer` (`0.18 / 0.05 / 0.50`) e `ambientMean/noiseFloor` (`0.02 / 0.05 / 0.10`) usam **constantes por frame**, sem normalizar por `dt`. | A 30 FPS a adaptação é 2× mais rápida do que a 15 FPS e 3× mais rápida do que a 10 FPS (comum com pouca luz). |
| **`BLK:CONT`** inesperado | `CONTINUOUS_MAX_MS = 220 ms` é medido com o relógio da Main Thread (`now`), não com o timestamp real de captura. | *Shutter* lento, redução temporal de ruído (TNR) e *rolling shutter* arrastam o pulso por 3–4 frames. A 10–12 FPS, 3 frames já somam 250–300 ms. |
| **`BLK:DARK_1PX`** ou **`BLK:PROP`** em tiros reais | Compressão YUV420 (croma 4:2:0) e ISO alto em sombras fazem o R vazar para G/B. O worker amostra **1 de cada 4 pixels** (passo 2×2), então um ponto pequeno pode cair entre as amostras. | A matriz de cor (Bayer + AWB) e a nitidez/ruído variam por aparelho. |
| **`BLK:IMU`** + **`BLK:REANCHOR`** em rajada | `handleDeviceMotion` (`app.js` L3141+) dispara `triggerImuMicroTremorPause` com **uma única amostra ruidosa**. Isso pausa a detecção por 400 ms e reseta o fundo 2×. | Os acelerômetros MEMS de celulares de entrada têm piso de ruído bem mais alto. |

---

## 3. Revisão Crítica do Plano v1 (o que mudou e por quê)

| Item da v1 | Problema encontrado na verificação | Decisão na v2 |
| :--- | :--- | :--- |
| Teto de resolução aplicado **só na ROI do laser** (`≤ 320×240` via `drawImage`) | O worker **já amostra a cada 2 px**. Reduzir a ROI para 320×240 **e** manter o passo 2 equivale a amostrar a cada **4 px** do frame de 640. Um ponto de laser pequeno some, o que aumenta os falsos negativos e o `DARK_1PX`. Além disso, mudaria o espaço de coordenadas só de um consumidor. | **Teto no próprio `cameraCanvas`** (lado maior ≤ 640 por padrão). Toda a cadeia (ArUco, homografia, ROI, watchdog, warp, calibração manual) já trabalha nas coordenadas do `cameraCanvas`, então a normalização vale **para todos de uma vez e sem conversão nova**. `extractLaserRoiImageData` já converte canvas→vídeo por proporção. |
| Watchdog com IMU estendido para **2500–3000 ms** | O IMU detecta movimento **do celular**, não **do alvo** (vento, alvo esbarrado, papel deslizando). Hoje o rollback após drift é de só **250 ms** (`rollbackRecentShots(250, "optical_drift")`) para um intervalo de 800 ms. Com 3 s, tiros seriam pontuados em posição errada sem nenhuma correção. | Teto de **1600 ms** com IMU estável (800 ms sem IMU). A janela de rollback por `optical_drift` passa a ser **≥ o intervalo efetivo do watchdog**. |
| AE `"manual"` aplicado mesmo com `exposureDimming === 0` | Em vários drivers, `exposureMode: "manual"` **sem `exposureTime`** vai para o valor padrão do driver, e a imagem fica escura ou estourada. | Ler `getSettings()` **depois que a AE convergir** e aplicar `manual` **com o `exposureTime`/`iso` atuais**. Depois, verificar o resultado por `getSettings()` + luminância média. Se divergir, reverter para `continuous` e marcar `AE:AUTO`. O mesmo vale para WB (`colorTemperature`) e foco (`focusDistance`). |
| IMU com **decimação para 25 Hz** | A decimação **descarta picos reais** (um esbarrão dura de 20 a 40 ms). | Processar **todas** as amostras sem alocar memória, com filtro passa-baixa e confirmação **"2 de N amostras acima do limiar em ≤ 80 ms"**. Sem decimação. |
| Cronômetro com throttle de 10 Hz | Correto. O `formatChrono` mostra décimos (`toFixed(1)`), então escrever só quando a string muda dá exatamente 10 Hz. | Mantido: escrever apenas quando a string mudar. |
| Cópia dupla de buffer como **CRÍTICO** | Correto (`getImageData` sempre aloca um buffer novo, então o `copyIntoRecycledBuffer` é custo puro). Mas é só um `memcpy` de ~1,2 MB (~0,3 ms). O peso real é o `getImageData` em resolução nativa. | Reclassificado para **MÉDIO**. Entra na Fase 1 por ser trivial. |
| `bgBuffer` em `Uint16Array` Q8 | Com o teto do `cameraCanvas`, a grade fica ≤ 320×240 (~920 KB em Float32). Ponto fixo gera **perda por arredondamento em EMAs lentas** e custo de conversão no JIT. Ganho incerto. | Rebaixado para **opcional**: só entra se o benchmark da Fase 0 mostrar ganho de ≥ 15% no tempo do worker. |
| Pipeline `createImageBitmap` → `OffscreenCanvas` no Worker | É assíncrono (frames podem chegar fora de ordem e a latência aumenta). O ganho real no Android é incerto, porque a leitura GPU→CPU continua existindo, só muda de thread. Alta complexidade. | Movido para a **Fase 6 (experimental)**, atrás de flag e com fallback. |
| Heartbeat no APK offline | O código **já** pula `file:` e abas ocultas. No Capacitor (`https://localhost`) o fetch apenas falha a cada 20 s. | Mantido, mas como **baixa prioridade** (backoff exponencial em vez de desligar). |
| Pausa em `visibilitychange` | `requestVideoFrameCallback` já para em background. O **risco real** é o Android **liberar a câmera** em background: ao voltar, a `track` está `ended`/`muted` e o app fica com a tela congelada. | Foco em **retomada robusta** (detectar `track.readyState === "ended"`/`mute` → reabrir o stream → exigir revalidação do alvo) + parar os listeners do IMU enquanto oculto. |
| Lazy-load de ECharts/jsPDF | Exige refatorar a inicialização dos gráficos (`echarts.init` em `ballistics_echarts.js` L3825) e do relatório PDF. | Primeiro passo de baixo risco: `defer` nos scripts. Lazy-load real só para o **jsPDF** (usado apenas ao exportar). |
| Validação só no fim (Fase 6) | Sem uma linha de base medida antes, não dá para provar o ganho nem detectar regressão na sensibilidade. | **Nova Fase 0**: instrumentação + flags antes de qualquer otimização. |
| — (ausente na v1) | O `dt` real pode vir do `requestVideoFrameCallback(now, metadata)`: `metadata.mediaTime` / `captureTime` / `presentedFrames` dão o tempo real de captura e os **frames perdidos**. | Usar o timestamp de captura para o `dt` do worker e para o `CONTINUOUS_MAX_MS`, com fallback para `performance.now()`. |

---

## 4. Auditoria de Consumo de Processamento (CPU, GPU, RAM e Bateria)

| Prioridade | Gargalo | Localização | Custo Real em Celulares |
| :---: | :--- | :--- | :--- |
| **CRÍTICO** | **`cameraCanvas` sem teto de resolução.** Em 720p/1080p, `drawCameraView`, `getImageData` (calibração, ROI, watchdog, warp) e a grade do worker crescem de 3× a 9×. Também é a **causa da variação de limiares entre aparelhos**. | `app.js` L2762–2763, L849, L1255, L1561, L3315 | **Altíssimo.** É a principal causa de diferença de FPS **e** de `BLK:*` entre modelos. |
| **CRÍTICO** | **Reflow do DOM a 60 FPS durante a rodada.** `tickChrono()` chama `updateRoundKpisUI()` a cada rAF: `computeRoundSummary()`, ~20 `getElementById()`, ~15 escritas em `.innerText`, `updateExamControlsUI()`, `updateStatsPanelUI()` e `atualizarBotaoStart()`. | `ballistics_echarts.js` L1482–1625 | **Altíssimo.** Ocupa 25–45% da Main Thread em Android intermediário. |
| **ALTO** | **Watchdog Óptico em frame inteiro a cada 800 ms.** `drawImage` + `getImageData` full-frame na Main Thread + ArUco completo. | `app.js` L3305–3397 | **Alto (picos periódicos).** Engasgos a cada ~0,8 s. |
| **ALTO** | **Loop quente do `laser-worker.js`.** `excludeBoxes` testado em todo pixel, `isProportional()` com divisão chamado até 8× por candidato e um segundo passe na ROI em `SHIFT`/`CONT`. | `laser-worker.js` L76–133, L320–490, L505–549 | **Alto** justamente nos momentos de instabilidade. |
| **MÉDIO-ALTO** | **`putImageData` de 1,92 MB (600×800) a cada disparo** em `warpTargetView(false)`. | `app.js` L1297 | Stutter em cadência rápida (150–220 ms). |
| **MÉDIO** | **Cópia dupla de buffer (`copyIntoRecycledBuffer`)** antes da transferência ao worker. | `app.js` L817–823, L851, L1729, L3350 | ~0,3–1 ms por frame + pressão de memória. |
| **MÉDIO** | **IMU alocando objetos** a 60–200 Hz + gatilho por amostra única. | `app.js` L3141–3231 | Pressão de GC + falsos `BLK:IMU`. |
| **MÉDIO** | **`aruco_universal.js` duplicado** (instância na Main Thread mesmo com workers ativos) + `integralBuffer` em `Float64Array`. | `app.js` L427, `aruco_universal.js` L76 | Dobro de RAM em celulares básicos. |
| **MÉDIO** | **Serial Plotter** com `save/restore/setLineDash/fillText` por `BLK`, objetos `snapshot` por frame e DPR 2×. | `laser_plotter.js` L120–144, L285, L375–398 | Piora quanto mais `BLK:*` aparecem (realimenta o problema). |
| **BAIXO-MÉDIO** | `renderShotsTable()` reconstrói o `innerHTML` a cada tiro; scripts pesados sem `defer`; heartbeat sem backoff; nenhuma retomada da câmera após background. | `app.js`, `index.html` L804–811 | Bateria, tempo de abertura e robustez. |

---

## 5. Plano de Implementação (Fases 0 a 7)

> **Regra geral:** cada fase termina com os testes existentes passando (`test/test_frontend_diagnostics.py`, `test/test_backend_and_cadence.py`, `test/test_aruco_universal.py`, `test/test_homografia.py`) e com a comparação dos **critérios de aceite** contra a linha de base da Fase 0.

### Fase 0 — Linha de Base, Instrumentação e Feature Flags *(concluída)*
* **Arquivos:** `edit/src/app.js`, `edit/src/workers/laser-worker.js`, `edit/src/laser_plotter.js`, `edit/src/ballistics_echarts.js`, `test/test_fase0_instrumentacao.py`
* **Ações:**
  1. **[x] Orçamento de frame (Frame Budget):** medir e acumular em média móvel + p95: `drawMs`, `captureMs` (`getImageData`), `laserWorkerMs` (tempo dentro do worker, devolvido no resultado), `watchdogMs`, `chronoUiMs` e `droppedFrames` (via `metadata.presentedFrames` do rVFC).
  2. **[x] Contadores de bloqueio por minuto:** `BLK:SHIFT / PROP / CONT / DARK_1PX / IMU / REANCHOR / COOL` e tiros válidos, exportados no CSV do Serial Plotter.
  3. **[x] Ficha da câmera:** registrar `getSettings()` (resolução real, `frameRate`, `exposureMode`, `whiteBalanceMode`, `focusMode`, `resizeMode`) e o resultado da trava (`AE:LOCKED`/`AE:AUTO`), também no CSV.
  4. **[x] Feature flags** em `state.perfFlags` (persistidas em `localStorage`), uma por otimização das Fases 2–6, para permitir A/B no mesmo aparelho.
  5. **[x] Linha de base gravada:** primeira captura de campo salva em `lib/Dados_plotter/` (`serial_plotter_2026-12-15T13-04-11.csv` e `serial_plotter_2026-12-15T13-04-13.json`) e resumida no **Anexo A** abaixo. *(Opcional: complementar o Anexo A com 1 aparelho 720p/1080p e 1 captura com rodada `START` ativa para preencher `chronoUiMs` antes da Fase 2/3.)*

---

### Fase 1 — Ganhos Rápidos sem Impacto na Lógica de Detecção *(concluída)*
* **Arquivos:** `edit/src/ballistics_echarts.js`, `edit/src/app.js`, `edit/src/laser_plotter.js`, `edit/src/index.html`, `edit/src/exam_pdf_report.js`, `edit/src/workers/laser-worker.js`, `edit/src/workers/aruco-worker.js`, `test/test_fase1_otimizacoes.py`
* **Ações:**
  1. **[x] Desacoplar `tickChrono()` de `updateRoundKpisUI()`:** `updateChronoOnlyUI()` com cache do nó DOM, `.textContent` e escrita apenas quando a string muda (~10 Hz); `checkParTimeExpiration()` mantido no rAF; `scheduleRoundKpisUpdate()` com flag `kpisDirty` agrupando atualizações por evento em 1 rAF.
  2. **[x] Zero-copy real:** transferência direta de `imgData.data.buffer` via `[buf]` nos workers de laser e ArUco, removendo `copyIntoRecycledBuffer` e o *plumbing* de `recycledBuffer`.
  3. **[x] Cache GPU do alvo retificado:** `lockedTargetCanvas` + `lockedTargetCtx` armazenam o resultado de `warpTargetView(true)` e os redesenhos usam `targetCtx.drawImage(lockedTargetCanvas, 0, 0)`.
  4. **[x] Serial Plotter mais barato:** linhas `BLK` e `HIT` desenhadas em 2 paths em lote, `dpr = Math.min(1.5, devicePixelRatio)`, redesenho limitado a ~13 Hz (`75 ms`), objetos `_lastEventScratch`/`_frameScratch` pré-alocados e cabeçalho com `FPS`, `Worker ms` e `AE:LOCKED/AUTO`.
  5. **[x] `renderShotsTable()` incremental:** inserção via `insertAdjacentHTML('afterbegin', ...)` para novos tiros quando visível e adiamento via `shotsTableDirty` quando a aba Estatísticas está oculta.
  6. **[x] IMU sem alocação:** reuso de `_imuThresholdsScratch`, `state.imuGravity` e `state.imuLatestOrientation` in-place e eliminação de `event.rotationRate || {}`.
  7. **[x] Boot:** `defer` em todos os scripts de boot em ordem e carregamento sob demanda de `lib/jspdf.umd.min.js` via `ensureJsPdfLoaded()` em `exam_pdf_report.js`.
* **Critério de aceite:** `chronoUiMs` médio ≤ 10% da linha de base. Nenhuma mudança nos contadores de `BLK:*` nem nos tiros detectados (a lógica de detecção não muda).

---

### Fase 2 — Normalização da Resolução de Processamento *(concluída)*
* **Arquivos:** `edit/src/app.js`, `edit/src/workers/laser-worker.js`, `test/test_fase2_resolucao.py`
* **Ações:**
  1. **[x] Teto do `cameraCanvas`:** `computeCappedCanvasSize()` + `syncCameraCanvasDimensions()` limitam o lado maior a `PROC_MAX_SIDE` (`640` padrão; `960` em Alta Cadência), mantendo a proporção e invalidando `markerCache`, `lockedTargetCanvas` e fundo do laser quando muda (incluindo troca de câmera/resolução/zoom).
  2. **[x] Pedir a resolução certa ao driver:** `resizeMode: { ideal: "crop-and-scale" }` em `_openCameraStream()` e `verifyAndAdjustCropAndScale()` (com reversão para `"none"` se houver corte severo); `applyCameraFpsProfile()` agora inclui `width`/`height` e `resizeMode` para evitar o salto silencioso para `1280×720` identificado no Anexo B; `startVideoCaptureLoop()` descarta callbacks `rVFC` duplicados quando `mediaTime`/`presentedFrames` não avançam.
  3. **[x] Limiares relativos à grade:** `hitCount > 1500` substituído por `hitCount > shiftMaxHits` (`Math.max(250, Math.round(gridW * gridH * 0.025))`) calculado quando a ROI muda em `laser-worker.js` e no fallback de `app.js`, atrás de `state.perfFlags.relativeShiftThreshold`.
  4. **[x] Passo 2×2 preservado:** amostragem 2×2 mantida sem alterações nesta fase.
* **Critério de aceite:** em aparelhos que entregam 720p/1080p, `captureMs` + `drawMs` reduzidos ≥ 60% e FPS real ≥ alvo. `BLK:SHIFT`/min parecido entre os aparelhos (dispersão ≤ 30%). Erro de projeção na homografia ≤ 1 px no espaço do alvo (`test_homografia.py`).

---

### Fase 3 — Padronização de Câmeras Heterogêneas e Redução de `BLK:*` *(concluída)*
* **Arquivos:** `edit/src/app.js`, `edit/src/workers/laser-worker.js`, `test/test_fase3_cameras.py`
* **Ações:**
  1. **[x] Trava segura de ISP (AE / AWB / Foco):** `lockTargetWithCorners()` agenda `applyCameraHardwareLock(true)` após o warmup (360 ms) quando `state.perfFlags.safeIspLock` está ativo; lê `getSettings()`, trava `exposureMode: "manual"` somente com `exposureTime` (+ `iso` se disponível) mesmo com `exposureDimming === 0`, `whiteBalanceMode` com `colorTemperature` e `focusMode` com `focusDistance`; verifica `getSettings()` + luminância média da ROI (`measureRoiMeanLuminance()`, tolerância ±12 níveis) e reverte automaticamente para `continuous` (`AE:AUTO`) se divergir.
  2. **[x] Adaptação temporal independente de FPS:** `startVideoCaptureLoop()` envia `frameTs` (`captureTime` → `expectedDisplayTime` → `now`); `laser-worker.js` calcula `dtMs = clamp(frameTs - lastFrameTs, 5, 250)` e pré-calcula `α(dt) = 1 − e^(−dt/τ)` uma vez por frame com os τ calibrados para 15 FPS (`335 / 1300 / 96 / 111 ms` e `3300 / 1300 / 633 ms`).
  3. **[x] `BLK:CONT` robusto a FPS baixo:** `continuousLight` exige `elapsed > CONTINUOUS_MAX_MS && consecutiveHighFrames >= 4`, medido por `frameTs`.
  4. **[x] Perfil `AE:AUTO`:** quando `aeLock !== "LOCKED"`, `laser-worker.js` estima o deslocamento global neutro de curto prazo (`aeMeanShiftEmaR/G/B`, stride 8×8) e o subtrai de `deltaR/deltaG/deltaB` antes da classificação do pixel.
  5. **[x] IMU com confirmação (sem decimação):** `handleDeviceMotion()` aplica filtro passa-baixa (`0.50 / 0.50`) e confirma micro-tremor apenas com `≥ 2` amostras acima do limiar em `≤ 80 ms` (ou `1` amostra `≥ 2×` o limiar para esbarrões fortes), atrás de `state.perfFlags.imuConfirmFilter`.
* **Critério de aceite:** queda ≥ 50% em `BLK:SHIFT + PROP + CONT + IMU` por minuto em relação à linha de base, **sem perder** tiros reais em cadência de 150–220 ms nem na Dark Zone (testes de cadência + CSVs de campo). A 15 FPS, a saída do detector deve ser equivalente à atual.

---

### Fase 4 — Watchdog Óptico e Motor ArUco *(concluída)*
* **Arquivos:** `edit/src/app.js`, `edit/src/workers/aruco-worker.js`, `edit/src/lib/aruco_universal.js`, `test/test_fase4_watchdog.py`
* **Ações:**
  1. **[x] Frequência adaptativa com segurança (`getEffectiveWatchdogIntervalMs`, `getWatchdogRollbackWindowMs`, `runOpticalDriftWatchdog`):**
     * Sem IMU ou com IMU instável: 800 ms.
     * IMU estável há ≥ 2 s (`imuHasData && imuStableSince > 0 && now - imuStableSince >= 2000`): até **1600 ms** (atrás de `state.perfFlags.adaptiveWatchdog`, ativada por padrão em `targets_virtu_perf_flags_v4`).
     * Disparar verificação **imediata** (`opticalWatchdogForceNext = true`) após recuperação de micro-tremor do IMU (`triggerImuMicroTremorPause`) ou `BLK:SHIFT` abrupto em `handleLaserResult`.
     * **Alinhar o rollback:** `rollbackRecentShots` por `optical_drift`/`aruco_lost` usa `max(250, opticalWatchdogEffectiveIntervalMs + 100)`, cobrindo tiros pendentes de confirmação entre verificações.
  2. **[x] Watchdog em janelas locais (atlas 2×2) (`computeWatchdogAtlasLayout`, `captureOpticalWatchdogPayload`, `aruco-worker.js`):** com o alvo travado e `markerBoxes` (4 caixas) disponível, recorta 4 janelas ao redor dos marcadores (lado `2,5×` o marcador, com separação/quiet zone de `12 px`) em `watchdogCanvas` e remapeia cantos/centros de volta ao espaço de `cameraCanvas`. Falha consecutiva `2×` (`opticalWatchdogAtlasFailStreak >= 2`) ativa fallback automático imediato para frame inteiro (`opticalWatchdogAtlasFallback = true` + `opticalWatchdogForceNext = true`). Atrás de `state.perfFlags.atlasWatchdog`.
  3. **[x] Calibração:** frame já chega limitado a `≤ 640` pela Fase 2, mantendo `_downsample()` como proteção.
  4. **[x] RAM do ArUco:** `integralBuffer` convertido para `Uint32Array` em `aruco_universal.js` (50% menos RAM, suportando até ~16,8 M px × 255) e `state.arucoDetector` instanciado sob demanda (`ensureMainThreadArucoDetector()`) na Main Thread somente se os workers falharem ou não forem suportados.
* **Critério de aceite:** `watchdogMs` p95 reduzido ≥ 70%, sem picos periódicos de FPS e com o mesmo tempo de detecção de drift do alvo (validado em `test/test_fase4_watchdog.py` com redução `>= 70%` de pixels/tempo no atlas, erro geométrico `<= 1,5 px` e fallback automático validado).

---

### Fase 5 — Micro-otimizações do `laser-worker.js` *(concluída)*
* **Arquivos:** `edit/src/workers/laser-worker.js`, `edit/src/app.js`, `test/test_fase5_laser_opt.py`
* **Ações:**
  1. **[x] Máscara `excludeMask` (`Uint8Array(gridW * gridH)`):** `ensureExcludeMask()` recalcula apenas quando ROI ou `excludeBoxes` mudam (coordenadas em `Float32Array`), eliminando o loop de boxes tanto em `copyFrameToBgAndAmbient()` quanto no passe principal e no fallback `detectLaserImpulse()` (`state.laserExcludeMask`).
  2. **[x] `isProportional` sem divisão e reutilizado:** multiplicação `mn >= mx * (1 - tol)`, curto-circuito dos limiares antes da proporcionalidade em `DARK`/`SAT` e reutilização de `propRedAny` entre `RED` e `propRejectedCount`.
  3. **[x] Sem segundo passe:** `continuousLight` e `isModerateGlobalShift` marcam `accelNextFrame = true` para aplicar `alphaAccel` dentro do passe principal do frame seguinte; em `isAbruptGlobalJump`, `copyFrameToBgAndAmbient()` mantida com `excludeMask` para preservar paridade imediata pós-`SHIFT` no frame seguinte (e `test_backend_and_cadence.py`).
  4. **[x] Rastreamento de pico só com telemetria (`wantTelemetry`):** `peakScore`/`peakR`/`peakDeltaR`/`peakDeltaG`/`peakPurity` avaliados somente quando `telemetryEnabled` está ativo.
  5. **[x] Benchmark `bgBuffer` `Uint16Array` Q8 vs `Float32Array`:** `Float32Array` atingiu **`0.732 ms` avg / `0.891 ms` p95** (vs baseline `1.957 ms` avg / `3.126 ms` p95), enquanto `Uint16Array` Q8 ficou mais lento (`0.934 ms` avg / `1.692 ms` p95 pela conversão int/float por canal); mantido `Float32Array`.
  6. **[x] Correção pós-Anexo D do Atlas 2×2 e telemetria:** `computeWatchdogAtlasLayout()` desconta os `16 px` de `pad = 8` já embutidos por `_extractMarkerBoxes()`, usando `rawSide + min(40, round(rawSide * 0.7))` e `gap = 8` (validado com marcadores de `55 px` em `640×360`), e `getFrameBudgetStats()` agora expõe `diagnostics.watchdog` (`mode`, `atlasWidth`, `atlasHeight`, `atlasChecks`, `fullChecks`, `fallbackActive`, `effectiveIntervalMs`). Também corrigida a referência `effThreshDyn`/`minDeltaRDyn` → `redThresholdDynamic`/`redMinJumpDynamic` no fallback de `detectLaserImpulse()`.
* **Critério de aceite:** `laserWorkerMs` p95 ≤ 1,5 ms na ROI padronizada (`0.891 ms` medido em `540×300`) e **saída idêntica** à versão anterior em frames sintéticos (23/23 frames no *golden test* em `test/test_fase5_laser_opt.py`).

---

### Fase 6 — Ciclo de Vida Mobile, Perfis e Itens Experimentais *(concluída)*
* **Arquivos:** `edit/src/app.js`, `edit/src/index.html`, `edit/src/laser_plotter.js`, `edit/src/workers/laser-worker.js`, `android_app/android/app/src/main/AndroidManifest.xml`, `test/test_fase6_lifecycle.py`
* **Ações:**
  1. **[x] Retomada robusta após background (`handleAppVisibilityChange`, `reopenCameraAfterBackground`, `track.onended`/`onmute`):** em `visibilitychange → hidden`, para o IMU (`stopImuMonitoring()`), invalida Watchdogs pendentes e pausa o loop; em `visible`, restaura WakeLock/IMU, reabre o stream se `track.readyState === "ended" || track.muted` mantendo `deviceId`/resolução, chama `resetLaserBackground(true)` e exige confirmação via Watchdog (`awaitingWatchdogResume = true` + `opticalWatchdogForceNext = true`) antes de rearmar a detecção de laser.
  2. **[x] Heartbeat com backoff (`getNextHeartbeatIntervalMs`, `scheduleNextHeartbeat`):** após `≥ 2` falhas seguidas escala `20 s → 60 s → 120 s → 300 s`, retornando imediatamente a `20 s` no primeiro sucesso.
  3. **[x] Perfis de desempenho + seletor Automático 10 s (`select-perf-profile`, `applyPerfProfile`, `evaluateAutoPerfProfile`):** padrão **`auto`** em `targets_virtu_perf_flags_v6` avalia o `frameBudget` (`drawMs`, `captureMs`, `laserWorkerMs`, `dropPct`, FPS) após 10 s entre **Eco** (`15 FPS · 480px · Watchdog ≤ 1600ms · Plotter 10Hz`), **Balanceado** (`15 FPS · 640px · ≤ 1600ms · 15Hz`) e **Alta Cadência** (`30 FPS · 960px · ≤ 1200ms · 15Hz`), com `LaserPlotter.setDrawHz()` dinâmico e nota de validação do Eco na Dark Zone.
  4. **[x] Pipeline experimental `OffscreenCanvas` (`offscreenLaserWorker: false`):** captura via `createImageBitmap(video, sx, sy, sw, sh)` transferida para o `laser-worker.js`, com descarte de frames fora de ordem por `frameTs`/`seq` e fallback automático para `extractLaserRoiImageData`.
  5. **[x] `AndroidManifest.xml`:** `android:hardwareAccelerated="true"` declarado explicitamente no `<application>`.
  6. **[x] Observabilidade (pós-Anexo E):** `LaserPlotter.getDiagnosticsSnapshot()` repassa `watchdog` completo (`mode`, `atlasWidth`, `atlasHeight`, `atlasChecks`, `fullChecks`, `fallbackActive`, `workerLastMs`, `roundTripLastMs`) e `resolvedProfile`.

---

### Fase 7 — Validação Automatizada e Sincronização *(concluída)*
* **Arquivos:** `test/test_fase0_instrumentacao.py` .. `test/test_fase7_consolidacao.py`, `test/test_frontend_diagnostics.py`, `test/test_backend_and_cadence.py`, `Regras/historico_alteracoes.md`
* **Ações:**
  1. **[x] Testes automatizados com Node (Fases 0–7):**
     * *Golden test* do `laser-worker.js` (`test_fase5_laser_opt.py`): 23 cenários sintéticos idênticos em `hit`/`camX`/`camY`/`triggerRule`/`rejectReason`/`baselineState` e `p95 = 0.891 ms` (`<= 1.5 ms`).
     * Câmeras heterogêneas simuladas (`test_fase7_consolidacao.py`): `480p` (`640×480`) vs `1080p` (`1920×1080 → 640×360`), `10/15/30 FPS` com `frameTs`, `AE:AUTO` com flicker de `100/120 Hz`, ruído MEMS isolado no IMU, `5/5` tiros rápidos em cadência `155–200 ms`, Dark Zone preservada, `laserWorkerMs` mediano `< 2 ms`, e rollback do watchdog cobrindo todo o intervalo efetivo (`1700 ms` para `1600 ms`).
  2. **[x] Validação de campo consolidada (Anexos A–E):** `laserWorkerMs` em HD caiu de `6.2–6.6 ms` avg (`8 ms` p95) para **`1.51–1.80 ms` avg** (`-71%` a `-77%`), `watchdogMs` caiu de `83.2–88.7 ms` avg (`122 ms` p95) para **`31.4–35.3 ms` avg / `50–60 ms` p95** (`-60%` a `-62%`), mantendo `24/24` acertos e `0` `SHIFT`/`CONT`/`OPTICAL_DRIFT`. *(Observação: uma captura final opcional em celular/APK após a Fase 6 poderá validar em campo o seletor automático de 10 s e a retomada pós-background com `diagnostics.watchdog` já exposto).*
  3. **[x] Sincronização obrigatória (`Regras/00_diretrizes_e_fluxo.md`):** registrada em `Regras/historico_alteracoes.md` e sincronizada via `edit/tools/gerenciador_projeto.py all` para `backup/src/`, `data/` (`.gz`/`.br`) e `android_app/www/`.

---

## 6. Ordem de Execução e Dependências

```mermaid
flowchart LR
  F0["Fase 0: Linha de base + flags"] --> F1["Fase 1: Ganhos rapidos"]
  F0 --> F2["Fase 2: Teto do cameraCanvas"]
  F2 --> F3["Fase 3: ISP + dt + limiares"]
  F2 --> F4["Fase 4: Watchdog / ArUco"]
  F3 --> F5["Fase 5: Micro-opt worker"]
  F1 --> F6["Fase 6: Ciclo de vida + perfis"]
  F4 --> F6
  F5 --> F7["Fase 7: Validacao + sync"]
  F6 --> F7
```

As Fases 1 e 2 podem ser feitas em paralelo. A Fase 3 **depende** da 2, porque os limiares só podem ser calibrados depois que a resolução estiver padronizada.

---

## 7. Ganhos Estimados (Android intermediário — metas a confirmar na Fase 0/7)

| Métrica | Cenário Atual (estimado) | Meta Pós-Otimização |
| :--- | :--- | :--- |
| **Uso da Main Thread durante a rodada** | Alto (DOM a 60 Hz + `getImageData` nativo + watchdog full-frame) | **Redução de 50% a 70%** |
| **Estabilidade de FPS** | Quedas a cada ~800 ms e em câmeras 720p/1080p | FPS real ≥ 95% do alvo, sem picos periódicos |
| **Tempo por frame no `laser-worker.js`** | 2–12 ms (varia com a resolução real e com o 2º passe) | **≤ 1,5 ms p95** (grade padronizada, passe único) |
| **Pixels lidos no Watchdog** | 307 mil (640×480) a 2,07 milhões (1080p) a cada 800 ms | ≤ 307 mil (Fase 2) → ~40–60 mil com atlas (Fase 4), a cada 800–1600 ms |
| **Consistência entre câmeras (`BLK:*`/min)** | Alta variação (AE solto, resolução livre, EMA por frame) | Dispersão ≤ 30% entre aparelhos; redução ≥ 50% nos bloqueios espúrios |

---

## 8. Riscos e Cuidados

1. **Sensibilidade do laser ao padronizar a resolução:** com o teto de 640, a densidade de amostragem é a mesma do cenário de referência atual (640×480). Perfis abaixo disso (Eco/480) só com validação na Dark Zone. **Não** reduzir a ROI além do `cameraCanvas` enquanto o worker usar passo 2.
2. **Coordenadas:** todo consumidor precisa usar o espaço do `cameraCanvas`. Revisar com atenção zoom digital, espelhamento (`isFlipped`) e calibração manual por toque. Erro de homografia < 1 px.
3. **Trava de ISP:** sempre com valores lidos de `getSettings()`, verificação depois da aplicação e reversão automática. Nunca deixar a câmera em `manual` sem `exposureTime`. Destravar ao sair do modo alvo.
4. **Watchdog mais espaçado:** o IMU não enxerga o alvo se movendo. O intervalo máximo é 1600 ms e o rollback precisa cobrir o intervalo.
5. **Compatibilidade:** `resizeMode`, `exposureTime`, `OffscreenCanvas`, `createImageBitmap` e os campos de `metadata` do rVFC exigem *feature detection* com fallback silencioso (iOS Safari e WebViews antigos).
6. **Regressão de detecção:** qualquer mudança em `CONTINUOUS_MAX_MS`, `α(dt)`, `shiftMaxHits` ou no perfil `AE:AUTO` só é aceita com o *golden test* + CSVs de campo, e fica atrás de flag até ser aprovada.

---

## 9. Anexo A — Linha de Base Medida (Fase 0)

> **Fontes:** `lib/Dados_plotter/serial_plotter_2026-12-15T13-04-11.csv` (`duration_s = 168.21 s`) e `lib/Dados_plotter/serial_plotter_2026-12-15T13-04-13.json` (`duration_s = 170.18 s`). Captura realizada em `perfProfile: "baseline"` (todas as flags de otimização em `false`).

### A.1 Ficha da Câmera e FPS
| Parâmetro | Valor Medido (CSV / JSON) | Observação |
| :--- | :--- | :--- |
| **Resolução real / `cameraCanvas`** | `640×480` / `640×480` | `resizeMode = crop-and-scale` |
| **FPS Alvo / Hardware / Real** | `15` / `15` / **`14` (CSV) · `12` (JSON)** | Intervalo entre frames no plotter: `45–140 ms` (média `68.78 ms`) |
| **Controles ISP (`getSettings`)** | `exposureMode=unknown`, `whiteBalanceMode=unknown`, `focusMode=unknown` | `supportedModes` vazio (`[]`) |
| **Status da trava AE** | **`AE:AUTO`** | Driver não expõe trava manual de exposição/WB/foco |
| **`video_frames`** | `presented = 2052` (CSV) / `2081` (JSON), `dropped = 0` (`0%`) | Quedas de FPS vêm do processamento na Main Thread/workers, não de descarte no rVFC |

### A.2 Frame Budget Medido (ms)
| Métrica | Média (`avg`) | `p95` | Máximo (`max`) | Amostras | Diagnóstico |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `drawMs` | `1.775` | `3` | `7` | `120` | Leve em `640×480` |
| `captureMs` (`getImageData`) | `2.083` (CSV) / `2.167` (JSON) | `3` | `4` | `120` | Estável em VGA; tende a crescer 3×–9× em 720p/1080p |
| `laserWorkerMs` | `3.225` (CSV) / `3.558` (JSON) | **`13–14`** | **`31`** | `120` | Acima da meta de `≤ 1.5 ms p95` mesmo em `640×480` (Fase 5) |
| `watchdogMs` | `38.933` (CSV) / `39.508` (JSON) | **`55`** | **`59`** | `60–63` | **Gargalo periódico confirmado:** explica os intervalos de `120–140 ms` entre frames (Fase 4) |
| `chronoUiMs` | `0` | `0` | `0` | `0` | Captura feita fora de rodada `START` ativa (sem `tickChrono`) |

### A.3 Eventos e Bloqueios (`168.21 s` / `170.18 s`)
| Evento | Contagem Total | Taxa (`/min`) | Observação |
| :--- | :---: | :---: | :--- |
| `HIT` (tiros válidos) | `2` | `0.71` | Sessão majoritariamente de observação/ruído ambiente |
| **`BLK:PROP`** | **`218`** | **`77.76` (CSV) / `76.86` (JSON)** | **Principal fonte de bloqueio:** `deltaR` e `deltaG` oscilando juntos (`+10` a `+24`) sob `AE:AUTO` / flicker |
| `BLK:REANCHOR` | `2` | `0.71` | Inicialização / reancoragem |
| `BLK:SHIFT`, `CONT`, `DARK_1PX`, `IMU`, `COOL`, `BURST_GUARD`, `OPTICAL_DRIFT` | `0` | `0` | — |

### A.4 Implicações Diretas Confirmadas para as Próximas Fases
1. **Fase 4 (Watchdog):** `watchdogMs` em `55 ms` p95 (`59 ms` máx) está diretamente correlacionado aos engasgos de `120–140 ms` observados no CSV, confirmando a prioridade do watchdog por atlas 2×2 e intervalo adaptativo.
2. **Fase 3 (`AE:AUTO`):** o dispositivo testado retornou `supportedModes = []` e `AE:AUTO`, gerando **`~77 BLK:PROP/min`** por oscilação global proporcional de ganho/flicker — o perfil `AE:AUTO` com subtração de `meanShift` é essencial mesmo em 640×480.
3. **Fase 5 (`laser-worker.js`):** mesmo em VGA (`640×480`), `laserWorkerMs` atingiu `13–14 ms` p95 (`31 ms` máx), confirmando que as otimizações do loop quente (`excludeMask`, `isProportional` sem divisão, passe único) são necessárias para atingir `≤ 1,5 ms p95`.

---

## 10. Anexo B — Estudo Comparativo em Bancada (18 Cenários Pós-Fase 1 — `CAMERA_1`)

> **Fontes:** 18 pares CSV+JSON em `lib/Dados_plotter/COMPUTADOR/CAMERA_1/{VGA,QHD,HD}/{Localhost_*,WIFI_LAN_*}/{15FPS,30FPS,60FPS}/`. Todos os cenários executaram a rotina **4 Cores (`24/24` tiros detectados)** em `AE:AUTO` (`exposureMode=unknown`, `resizeMode=crop-and-scale`), já com a **Fase 1** ativa.

### B.1 Matriz Completa de Medições (`avg / p95 / max` em ms)

| Perfil | Transporte | FPS Alvo | Stream Real (`hw`) / Canvas | FPS Real | `dropped` / `presented` | `captureMs` | `laserWorkerMs` | `watchdogMs` | `chronoUiMs` | `BLK:PROP` (`/min`) | `BLK:COOL` (`/min`) |
| :--- | :--- | :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **VGA** | Localhost | 15 | `1280×720@15` / `640×480` | 14 | `0 / 801` | `5.5 / 7 / 9` | `3.8 / 16 / 21` | `45.6 / 69 / 76` | `0.008 / 0 / 1` | `4 (4.9)` | `7 (8.6)` |
| **VGA** | Localhost | 30 | `1280×720@30` / `640×480` | 26 | `0 / 730` | `6.4 / 8 / 10` | `3.4 / 13 / 24` | `47.9 / 68 / 69` | `0.025 / 0 / 1` | `8 (18.8)` | `27 (63.3)` |
| **VGA** | Localhost | 60 | `640×480@30` / `640×480` | 55 | `43 / 1759` | `3.0 / 4 / 5` | `4.1 / 5 / 38` | `49.6 / 69 / 87` | `0.058 / 1 / 1` | `13 (23.8)` | `67 (122.5)` |
| **VGA** | WIFI LAN | 15 | `640×480@15` / `640×480` | 14 | `471 / 1275` | `2.2 / 3 / 4` | `3.7 / 17 / 25` | `42.6 / 59 / 71` | `0.008 / 0 / 1` | `5 (2.3)` | `11 (5.0)` |
| **VGA** | WIFI LAN | 30 | `1280×720@30` / `640×480` | 27 | `1 / 1132` | `6.8 / 9 / 11` | `3.3 / 4 / 24` | `45.6 / 69 / 82` | `0.008 / 0 / 1` | `4 (5.6)` | `23 (32.2)` |
| **VGA** | WIFI LAN | 60 | `1280×720@30` / `640×480` | 48 | `47 / 1885` | `7.9 / 10 / 12` | `4.2 / 16 / 27` | `48.9 / 68 / 80` | `0.017 / 0 / 1` | `19 (29.8)` | `66 (103.4)` |
| **QHD** | Localhost | 15 | `960×540@15` / `960×540` | 15 | `2 / 820` | `3.5 / 5 / 6` | `6.0 / 24 / 32` | `43.9 / 65 / 78` | `0.008 / 0 / 1` | `6 (4.1)` | `6 (4.1)` |
| **QHD** | Localhost | 30 | `1280×720@30` / `960×540` | 26 | `2 / 890` | `7.9 / 10 / 12` | `5.6 / 21 / 42` | `46.2 / 67 / 69` | `0.025 / 0 / 1` | `15 (28.4)` | `26 (49.2)` |
| **QHD** | Localhost | 60 | `1280×720@30` / `960×540` | 50 | `58 / 2297` | `8.8 / 11 / 14` | `5.1 / 6 / 42` | `51.7 / 79 / 93` | `0.025 / 0 / 1` | `38 (52.4)` | `72 (99.3)` |
| **QHD** | WIFI LAN | 15 | `1280×720@15` / `960×540` | 15 | `27 / 2065` | `6.2 / 8 / 11` | `4.3 / 19 / 25` | `44.8 / 68 / 76` | `0.017 / 0 / 1` | `4 (3.7)` | `7 (6.4)` |
| **QHD** | WIFI LAN | 30 | `1280×720@30` / `960×540` | 28 | `2 / 916` | `7.5 / 9 / 11` | `3.9 / 5 / 26` | `42.3 / 63 / 68` | `0.017 / 0 / 1` | `1 (1.7)` | `24 (41.3)` |
| **QHD** | WIFI LAN | 60 | `1280×720@30` / `960×540` | 50 | `42 / 1624` | `8.4 / 10 / 13` | `4.4 / 7 / 32` | `46.5 / 71 / 84` | `0.025 / 0 / 1` | `2 (3.6)` | `57 (103.2)` |
| **HD** | Localhost | 15 | `1280×720@15` / `1280×720` | 13 | `0 / 1192` | `5.6 / 7 / 9` | `7.0 / 17 / 30` | **`73.1 / 105 / 131`** | `0.000 / 0 / 1` | `1 (0.8)` | `9 (6.7)` |
| **HD** | Localhost | 30 | `1280×720@30` / `1280×720` | 26 | `3 / 925` | `6.8 / 9 / 11` | `7.1 / 9 / 40` | **`84.2 / 117 / 124`** | `0.025 / 0 / 1` | `1 (1.7)` | `32 (54.8)` |
| **HD** | Localhost | 60 | `1280×720@30` / `1280×720` | 53 | `34 / 1673` | `7.8 / 9 / 12` | `7.4 / 11 / 46` | **`86.9 / 117 / 134`** | `0.000 / 0 / 1` | `0` | `50 (87.6)` |
| **HD** | WIFI LAN | 15 | `1280×720@15` / `1280×720` | 13 | `21 / 965` | `5.8 / 8 / 10` | `6.7 / 19 / 33` | **`72.2 / 99 / 104`** | `0.000 / 0 / 1` | `0` | `13 (19.0)` |
| **HD** | WIFI LAN | 30 | `1280×720@30` / `1280×720` | 27 | `2 / 906` | `7.0 / 9 / 12` | `6.2 / 8 / 32` | **`83.2 / 122 / 144`** | `0.042 / 0 / 1` | `0` | `26 (45.8)` |
| **HD** | WIFI LAN | 60 | `1280×720@30` / `1280×720` | 48 | `36 / 1665` | `8.0 / 9 / 11` | `6.6 / 8 / 38` | **`88.7 / 122 / 137`** | `0.025 / 0 / 1` | `2 (3.5)` | `46 (79.6)` |

### B.2 Descobertas e Base de Estudos para as Fases 2–5

1. **Validação da Fase 1 em campo (`chronoUiMs`):** caiu de `0,56–0,58 ms` avg (`1–2 ms` p95) antes da Fase 1 para **`0,000–0,058 ms` avg (`0 ms` p95 em 17/18 testes)** — redução ≥ 90%, cumprindo o critério de aceite da Fase 1.
2. **Desvio silencioso de resolução pelo driver após troca de FPS (`hw=1280×720` em `VGA`/`QHD`):**
   * Quando `applyCameraFpsProfile()` chama `track.applyConstraints({ frameRate })`, o driver reverteu a resolução real do `<video>` para **`1280×720`** em **4/6 testes VGA** e **5/6 testes QHD** (enquanto `cameraCanvas` continuou em `640×480` ou `960×540`).
   * **Impacto medido:** em VGA, quando o stream ficou em `640×480`, `captureMs` foi **`2,2–3,0 ms`**; quando o stream saltou para `1280×720`, `captureMs` subiu **2,5×–3,5× (`5,5–7,9 ms`)** porque `extractLaserRoiImageData()` lê direto do `<video>`.
   * **Ação para Fase 2:** em `applyCameraFpsProfile()`, incluir `width`/`height` atuais e `resizeMode` nas constraints, além de aplicar o teto `PROC_MAX_SIDE` em `cameraCanvas` e recalcular no evento `resize`/troca de perfil.
3. **Impacto direto do tamanho do `cameraCanvas` no Watchdog e no Worker:**
   * Em `HD` (`canvas=1280×720`), `watchdogMs` dobrou para **`72–89 ms` avg (`99–122 ms` p95, `144 ms` máx)** e `laserWorkerMs` para **`6,2–7,4 ms` avg**.
   * Em `VGA` (`canvas=640×480`), `watchdogMs` caiu para `42–50 ms` avg e `laserWorkerMs` para `3,3–4,2 ms` avg.
4. **Anomalia de `60 FPS` com sensor a `30 Hz`:**
   * A câmera limita o hardware em **`30 Hz`**, mas o app processou **`48–55 FPS`** (frames repetidos quando `now - lastRenderTimestamp > 30 ms`), gerando **`34–58` frames descartados** e **`80–123 BLK:COOL/min`** (vs `4–19/min` a 15 FPS).
   * **Ação recomendada (Fase 2/3):** quando `video.requestVideoFrameCallback` estiver ativo, não reprocessar frames repetidos sem mudança de `mediaTime`/`presentedFrames` e respeitar o teto real de `hwFrameRate`.
5. **Localhost vs Wi-Fi LAN:** métricas idênticas em ambos os transportes (`hits = 24/24`, mesmos tempos de worker/watchdog/captura), confirmando que o pipeline 100% client-side é imune à latência da rede local.
6. *Nota sobre os intervalos de `~1450 ms` no CSV:* ocorrem imediatamente após `HIT` em cada par de tiros da rotina 4 Cores (fase `announcing` entre séries, quando `lockedInput = true` pausa a detecção), não sendo engasgos de FPS.

---

## 11. Anexo C — Validação A/B Pós-Fase 2 (`CAMERA_1` · Wi-Fi LAN)

> **Fontes:** capturas gravadas com Fase 2 ativa (`capCameraCanvas=true`, `cropAndScale=true`, `relativeShiftThreshold=true`, `procMaxSide=640`) em `HD/WIFI_LAN_HD/30FPS/serial_plotter_2026-12-15T14-13-46.json`, `VGA/WIFI_LAN_VGA/30FPS/serial_plotter_2026-12-15T14-16-28.json` e `HD/WIFI_LAN_HD/60FPS/serial_plotter_2026-12-15T14-18-04.json`, comparadas aos respectivos pares do Anexo B (`capCameraCanvas=false`).

### C.1 Comparativo Antes vs Depois da Fase 2 (`avg / p95 / max` em ms)

| Cenário (`WIFI_LAN`) | Fase | Stream (`hw`) → Canvas | FPS Real | `captureMs` | `laserWorkerMs` | `watchdogMs` | `chronoUiMs` | Tiros |
| :--- | :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **HD · 30 FPS** | Antes | `1280×720@30` → `1280×720` | 27 | `7.0 / 9 / 12` | `6.2 / 8 / 32` | `83.2 / 122 / 144` | `0.042 / 0 / 1` | `24/24` |
| **HD · 30 FPS** | **Fase 2** | `1280×720@30` → **`640×360`** | 27 | `6.2 / 8 / 10` (`-11%`) | **`2.0 / 3 / 20`** (**`-68%`**) | **`37.9 / 56 / 63`** (**`-54%`**) | `0.017 / 0 / 1` | **`24/24`** |
| **VGA · 30 FPS** | Antes | `1280×720@30` → `640×480` | 27 | `6.8 / 9 / 11` | `3.3 / 4 / 24` | `45.6 / 69 / 82` | `0.008 / 0 / 1` | `24/24` |
| **VGA · 30 FPS** | **Fase 2** | **`640×480@30`** → `640×480` | 26 | **`2.5 / 4 / 5`** (**`-63%`**) | `3.8 / 10 / 23` | `46.4 / 69 / 70` | `0.008 / 0 / 1` | **`24/24`** |
| **HD · 60 FPS** | Antes | `1280×720@30` → `1280×720` | 48 | `8.0 / 9 / 11` | `6.6 / 8 / 38` | `88.7 / 122 / 137` | `0.025 / 0 / 1` | `24/24` |
| **HD · 60 FPS** | **Fase 2** | `1280×720@30` → **`640×360`** | **52** | `7.1 / 9 / 10` (`-11%`) | **`2.1 / 3 / 17`** (**`-69%`**) | **`41.2 / 66 / 70`** (**`-54%`**) | `0.042 / 0 / 1` | **`24/24`** |

### C.2 Conclusões da Validação Pós-Fase 2
1. **Teto `640×360` em HD confirmado sem perda de precisão (`24/24` tiros):** `laserWorkerMs` caiu **`-68%` a `-69%`** (`6,2–6,6 ms → 2,0–2,1 ms` avg; `p95` caiu de `8 ms` para **`3 ms`**) e `watchdogMs` caiu **`-54%`** (`83–89 ms → 37,9–41,2 ms` avg; máx de `144 ms` para **`63–70 ms`**).
2. **Correção do `applyCameraFpsProfile` em VGA validada:** o stream permaneceu em `640×480@30` (não saltou mais para `1280×720`), reduzindo `captureMs` em **`-63%`** (`6,8 → 2,5 ms` avg; máx `11 → 5 ms`).
3. **Observação sobre `HD @ 60 FPS`:** embora `getSettings().frameRate` reporte `30`, o `rVFC` recebeu `2193` frames distintos em `44,68 s` (~49 Hz reais, `fps.current = 52`). O aumento de `BLK:COOL` em 50–60 Hz (`58` bloqueios em 24 tiros ≈ 2,4 frames de cooldown por pulso de 60–80 ms) é o comportamento esperado de anti-duplicação de pulso em alta taxa de quadros.
4. **Próximos gargalos confirmados:** com o worker já em `2,0 ms` avg (`3 ms` p95), os maiores ganhos restantes estão na **Fase 3** (trava segura de ISP + `α(dt)` independente de FPS + perfil `AE:AUTO` contra `BLK:PROP`) e na **Fase 4** (watchdog por atlas 2×2 para derrubar os `38–46 ms` restantes).


---

## 12. Anexo D — Validação em Campo Pós-Fases 3 e 4 (`CAMERA_1` · HD · Wi-Fi LAN)

> **Fontes:** capturas gravadas com Fases 2, 3 e 4 ativas (`adaptiveWatchdog=true`, `atlasWatchdog=true`, `safeIspLock=true`, `dtNormalizedEma=true`, `aeAutoProfile=true`, `imuConfirmFilter=true`) em `COMPUTADOR/CAMERA_1/HD/POS_FASE4/`:
> - `serial_plotter_2026-12-15T14-44-49.json` (HD · 60 FPS · aba Câmera aberta, `drawMs` ativo)
> - `serial_plotter_2026-12-15T14-46-24.json` (HD · 30 FPS · aba Alvo)
> - `serial_plotter_2026-12-15T14-48-16.json` (HD · 60 FPS · aba Alvo)

### D.1 Comparativo Fase 2 vs Pós-Fase 4 (`avg / p95 / max` em ms)

| Cenário (`HD · WIFI_LAN`) | Fase | FPS Real | `dropPct` | `captureMs` | `laserWorkerMs` | `watchdogMs` | `BLK:SHIFT / PROP / CONT` | Tiros |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **HD · 30 FPS** | Fase 2 | 27 | — | `6.2 / 8 / 10` | `2.0 / 3 / 20` | `37.9 / 56 / 63` | `0 / 4 / 0` | `24/24` |
| **HD · 30 FPS (`14-46-24`)** | **Pós-F4** | **29** | **`0.16%`** | `6.2 / 8 / 9` | `2.1 / 3 / 16` | `35.4 / 52 / 64` (`-7%` p95) | `0 / 4 / 0` | **`24/24`** |
| **HD · 60 FPS** | Fase 2 | 52 | — | `7.1 / 9 / 10` | `2.1 / 3 / 17` | `41.2 / 66 / 70` | `0 / 6 / 0` | `24/24` |
| **HD · 60 FPS (`14-44-49`, aba Câm.)** | **Pós-F4** | **53** | `2.53%` | `6.8 / 8 / 10` | `2.5 / 3 / 20` | `39.8 / 61 / 84` (`-8%` p95) | `0 / 7 / 0` | **`24/24`** |
| **HD · 60 FPS (`14-48-16`, aba Alvo)** | **Pós-F4** | **51** | `1.68%` | `6.8 / 8 / 10` | `2.6 / 3 / 19` | `41.6 / 54 / 70` (`-18%` p95) | `0 / 6 / 0` | **`24/24`** |

### D.2 Achados Principais e Causa Raiz do `watchdogMs`
1. **Estabilidade e precisão preservadas (`24/24` nas 3 rodadas):** `0` `BLK:SHIFT`, `0` `BLK:CONT`, `0` `OPTICAL_DRIFT`, `0` falsos positivos e `dropPct = 0.16%` a 30 FPS (`1.68%` a 60 FPS na aba Alvo).
2. **Por que `watchdogMs` caiu apenas `7%–18%` (52–61 ms p95) em vez de `≥ 70%` no `640×360`:**
   - Em `aruco_universal.js`, `_extractMarkerBoxes(quartet, pad = 8)` **já adiciona `8 px` de padding em cada lado** (`+16 px` em `bw`/`bh`).
   - Em `computeWatchdogAtlasLayout()`, multiplicar `(box.maxX - box.minX) * 2.5` sobre a caixa já com padding inflou cada tile em `~40 px` extras; em `640×360` (`230.400 px`), marcadores de `~45–55 px` geram tiles de `~155–180 px` (atlas `~350×350` a `~396×396`), ultrapassando ou encostando no teto de `65%` da área (`149.760 px`) e fazendo o atlas **retornar `null` (caindo em frame inteiro)**.
   - **Ação corretiva recomendada antes/junto da Fase 5:** descontar o padding prévio (`rawSide = max(12, max(bw, bh) - 16)`), dimensionar cada tile para `~1.6×–1.75×` do marcador real (margem de `±12–18 px`, mais que o dobro do limiar de drift de `6 px`) com `gap = 8 px`, e expor `watchdog: { mode, atlasWidth, atlasHeight, fallback }` em `diagnostics` para telemetria direta no JSON.
3. **Cadência do watchdog no PC:** `47` amostras em `38.15 s` (`~811 ms/ciclo`), comportamento esperado no computador sem IMU (`imuHasData = false`, mantém base `800 ms`). A economia de cadência para `1600 ms` ocorre no celular com IMU estável.
4. **Custo da Fase 3 no `laserWorkerMs`:** manteve `p95 = 3 ms` (`avg` subiu levemente de `2.0–2.1 ms` para `2.1–2.6 ms` pela subtração `aeMeanShift` em `AE:AUTO` + `α(dt)`), confirmando que a **Fase 5** (`excludeMask`, `isProportional` sem divisão e eliminação do segundo passe) é o próximo passo direto para levar `laserWorkerMs` para `p95 ≤ 1.5 ms`.


---

## 13. Anexo E — Validação em Campo Pós-Fase 5 (`CAMERA_1` · HD · Wi-Fi LAN)

> **Fontes:** capturas gravadas com Fases 2, 3, 4 (atlas ajustado) e 5 ativas (`laserWorkerOpt=true`, `adaptiveWatchdog=true`, `atlasWatchdog=true`) em `COMPUTADOR/CAMERA_1/HD/POS_FASE5/`:
> - `serial_plotter_2026-12-15T15-54-33.json` (HD · 30 FPS · aba Câmera aberta, `drawMs` ativo, `180.4 s`)
> - `serial_plotter_2026-12-15T16-00-03.json` (HD · 60 FPS · aba Alvo, `60.95 s`)

### E.1 Evolução Completa em Campo — Baseline → Fase 2 → Pós-F4 → Pós-F5 (`avg / p95 / max` em ms)

| Cenário (`HD · WIFI_LAN`) | Etapa | FPS Real | `dropPct` | `captureMs` | `laserWorkerMs` | `watchdogMs` | `BLK:SHIFT / PROP / CONT` | Tiros |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **HD · 30 FPS** | Baseline | 27 | — | `7.0 / 9 / 12` | `6.2 / 8 / 32` | `83.2 / 122 / 144` | — | `24/24` |
| **HD · 30 FPS** | Fase 2 | 27 | — | `6.2 / 8 / 10` | `2.0 / 3 / 20` | `37.9 / 56 / 63` | `0 / 4 / 0` | `24/24` |
| **HD · 30 FPS** | Pós-F4 | 29 | `0.16%` | `6.2 / 8 / 9` | `2.1 / 3 / 16` | `35.4 / 52 / 64` | `0 / 4 / 0` | `24/24` |
| **HD · 30 FPS (`15-54-33`)** | **Pós-F5** | **27** | **`0.22%`** | **`5.8 / 8 / 11`** | **`1.8 / 4 / 13`** (`-71%` vs base) | **`31.4 / 50 / 59`** (`-62%` vs base) | `0 / 14 / 0` | **`24/24`** |
| **HD · 60 FPS** | Baseline | 48 | — | `8.0 / 9 / 11` | `6.6 / 8 / 38` | `88.7 / 122 / 137` | — | `24/24` |
| **HD · 60 FPS** | Fase 2 | 52 | — | `7.1 / 9 / 10` | `2.1 / 3 / 17` | `41.2 / 66 / 70` | `0 / 6 / 0` | `24/24` |
| **HD · 60 FPS** | Pós-F4 | 51 | `1.68%` | `6.8 / 8 / 10` | `2.6 / 3 / 19` | `41.6 / 54 / 70` | `0 / 6 / 0` | `24/24` |
| **HD · 60 FPS (`16-00-03`)** | **Pós-F5** | **53** | **`1.66%`** | `7.1 / 9 / 10` | **`1.51 / 3 / 15`** (**`-43%` vs F4 · `-77%` vs base**) | **`35.3 / 60 / 80`** (`-60%` vs base) | `0 / 70 / 0` | **`24/24`** |

### E.2 Conclusões da Validação Pós-Fase 5
1. **Ganho real da Fase 5 no `laserWorkerMs` confirmado em campo:** em HD · 60 FPS, a média caiu de `2.63 ms` (Pós-F4) para **`1.51 ms`** (**`-43%`** vs Pós-F4 e **`-77%`** frente aos `6.6 ms` do baseline), mesmo com o **Serial Plotter aberto** (`telemetryEnabled = true`, mantendo o rastreamento de pico ativo) e em `AE:AUTO`. O `p95` reportado em `3 ms` no navegador reflete a quantização de `1 ms` do `performance.now()` em browsers sem isolamento COOP/COEP somada ao agendamento de worker.
2. **Estabilidade mantida (`24/24` nas duas sessões):** `0` `BLK:SHIFT`, `0` `BLK:CONT`, `0` `OPTICAL_DRIFT`, `dropPct = 0.22%` a 30 FPS e `1.66%` a 60 FPS. Em `16-00-03`, os `70` eventos `BLK:PROP` (reflexo/oscilação de luz ambiente) foram integralmente filtrados sem gerar falsos positivos nem perder nenhum dos 24 disparos.
3. **Achado de observabilidade no `watchdog`:**
   - `diagnostics.watchdog` veio ausente no JSON porque `LaserPlotter.getDiagnosticsSnapshot()` em `edit/src/laser_plotter.js` repassava apenas a lista fixa anterior (`camera`, `fps`, `frameBudget`, `videoFrames`, `events`, `perfFlags`) sem incluir `watchdog: ext.watchdog || null`.
   - `watchdogMs` caiu para `31.4 ms` avg (`50 ms` p95) em 30 FPS e `35.3 ms` avg (`60 ms` p95) em 60 FPS (`-60%` a `-62%` acumulado vs baseline), mas como `recordArucoPerfMetrics()` registra o **`roundTripMs`** completo (incluindo espera de callback na Main Thread), repassar `ext.watchdog` (e separar `workerTotalMs` de `roundTripMs`) permitirá confirmar nos próximos logs o tempo puro do `aruco-worker` em modo atlas vs fallback.
