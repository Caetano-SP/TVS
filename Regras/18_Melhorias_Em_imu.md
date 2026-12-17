# Plano de Melhorias no IMU, Watchdog ArUco e Proteção Anti-Tremor (Falsos Positivos)

* **Data de Criação:** 2026-12-11
* **Status:** **Concluído (Etapas 1 a 5 implementadas, testadas e sincronizadas)**
* **Arquivos-alvo:** `edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`, `edit/src/ballistics_echarts.js`, `edit/src/workers/laser-worker.js`, `test/test_frontend_diagnostics.py`, `test/test_backend_and_cadence.py`

---

## 1. Ideias Originais Registradas

> Ajuste analógico do IMU (para controlar sensibilidade dos 3 sensores). Ao descalibrar com menos de 4 ArUcos, a detecção de laser é pausada. Detecção de laser nos alvos apenas funciona no período de START. IMU mais sensível e câmera com os ArUcos para parar a detecção com tremedeira. Detecções muito rápidas, humanamente impossíveis, a detecção é parada ou descontada.

---

## 2. Diagnóstico do Código Atual (Causas-Raiz de Falsos Positivos)

1. **Watchdog óptico inoperante na aba Alvo (`edit/src/app.js`):** quando `state.isTargetLocked` é `true` e o usuário está na aba Alvo (`tab-alvo`), `drawCameraView()` não é chamado, fazendo `runOpticalDriftWatchdog()` ler sempre o mesmo frame congelado em `cameraCtx`.
2. **`< 4 ArUcos` ignorado silenciosamente (`edit/src/app.js`):** em `evaluateOpticalDrift()`, quando `detectedCorners` é `null` (menos de 4 marcadores detectados), a função retorna sem pausar o laser. Além disso, o intervalo de checagem (`1500ms`, exigindo 2 ciclos = ~3s) e o limiar de `12px` são lentos/altos para tremedeira.
3. **Limiares fixos e pouco sensíveis no IMU (`edit/src/app.js`):** valores hardcoded (`linearAccelMag > 1.8 m/s²`, `rotRate > 15 °/s`, `orientação > 4.0°` + `imuMotionStreak >= 2`) não capturam micro-tremedeiras de tripé/mesa (`0.4–1.0 m/s²`, `4–8 °/s`), que deslocam bordas de contraste e acionam `deltaR` no detector de laser.
4. **Detecção de laser ativa fora do START (`edit/src/app.js` / `edit/src/ballistics_echarts.js`):** `detectLaserImpulse()` e `recordTargetPlaneShot()` não validam `roundState === 'running'`, permitindo disparos falsos em `idle`, `preparing` e `stopped`.
5. **Ausência de filtro anti-rajada e rollback retroativo (`edit/src/workers/laser-worker.js` / `edit/src/app.js`):** `cooldownMs = 95ms` permite rajadas contínuas durante tremor e não desconta disparos fantasmas registrados 1 frame antes do alerta do IMU.

---

## 3. Plano de Implementação em 5 Etapas

### Etapa 1 — Gate de START (Detecção de Laser Apenas em `running`)
- **Arquivos:** `edit/src/app.js`, `edit/src/ballistics_echarts.js`
- Criar helper `isLaserArmedByRound()` exigindo `TargetAnalytics.getState().roundState === 'running' && !TargetAnalytics.isInputBlocked()`.
- Bloquear registro/detecção de laser em `detectLaserImpulse`, `handleLaserResult` e `recordTargetPlaneShot` fora do estado `'running'`.
- Adicionar gancho no instante em que a rodada entra em `'running'` (bipe de START) para disparar `reset-bg` no `laserWorker`, evitando disparo fantasma no primeiro frame.
- Manter `AUTO-CALIBRAR AMBIENTE (1s)` funcional fora do START.

### Etapa 2 — Controles Analógicos do IMU na Aba Ajustes + Limiares Mais Sensíveis
- **Arquivos:** `edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`
- Adicionar bloco **"Sensibilidade IMU (Anti-Tremor)"** na aba Ajustes com 3 sliders e botão de restaurar padrão:
  - **Acelerômetro (Vibração):** `0.2` a `3.0 m/s²` — padrão: `0.7 m/s²` (antes `1.8`).
  - **Giroscópio (Rotação):** `1.5` a `25.0 °/s` — padrão: `6.0 °/s` (antes `15.0`).
  - **Inclinação / Orientação:** `0.5` a `8.0°` — padrão: `1.5°` (antes `4.0°`).
- Conectar `handleDeviceMotion` e `handleDeviceOrientation` dinamicamente a `state.imuConfig` (incluindo limiares proporcionais de estabilidade).
- Implementar reação em **2 níveis**:
  - **Nível 1 (Micro-tremor):** 1 leitura acima do limiar pausa imediatamente o laser, reseta `bgBuffer` e retoma após breve estabilização (`~300–500ms`) se os 4 ArUcos permanecerem no lugar.
  - **Nível 2 (Descalibração real):** movimento sustentado ou mudança de orientação aciona `onCameraMotionOrDriftDetected` (para rodada e recalibra).

### Etapa 3 — Watchdog Óptico Contínuo + Pausa Imediata com `< 4 ArUcos`
- **Arquivos:** `edit/src/app.js`
- Corrigir `runOpticalDriftWatchdog()` para capturar o frame atualizado diretamente do `<video>` (canvas auxiliar) mesmo quando o usuário estiver na aba Alvo (`tab-alvo`), respeitando espelhamento/zoom.
- Reduzir `opticalWatchdogIntervalMs` de `1500ms` para `400ms` e o limiar de `avgDrift` de `12px` para `6px`.
- Em `evaluateOpticalDrift()`:
  - Preservar compatibilidade com **Calibração Manual** (`CALIBRACAO MANUAL`), mantendo apenas proteção IMU quando não há ArUcos.
  - Quando `< 4 ArUcos`: pausar imediatamente a detecção de laser (`state.arucoLossPaused = true`) com aviso no status/diagnóstico.
  - Se os 4 ArUcos retornarem íntegros no ciclo seguinte: resetar `bgBuffer` e retomar detecção.
  - Se permanecer `< 4 ArUcos` por 2 ciclos consecutivos ou `avgDrift > 6px`: disparar `onCameraMotionOrDriftDetected("aruco_lost" | "optical_drift")`.

### Etapa 4 — Filtro de Cadência Humanamente Impossível + Desconto (Rollback)
- **Arquivos:** `edit/src/app.js`, `edit/src/ballistics_echarts.js`, `edit/src/workers/laser-worker.js`
- Elevar o piso fisiológico mínimo (`minHumanSplitMs`) para `110ms`, preservando cadências rápidas legítimas (`150ms–220ms+`).
- Criar `rollbackRecentShots(windowMs, reason)` em `app.js` e `removeLastShots(count)` em `TargetAnalytics` para estornar tiros falsos de forma sincronizada (`state.shots`, `analyticsState.currentShots`, tabela, KPIs, gráficos e canvas do alvo).
- Acionar bloqueio/estorno em dois casos:
  1. **Guarda de Rajada (Burst Guard):** ≥ 3 disparos em `< 360ms` → desconta os disparos da rajada e pausa o laser brevemente com `reset-bg` e aviso no diagnóstico.
  2. **Rollback Retroativo por IMU / ArUco:** ao disparar alerta de tremor/descalibração, desconta automaticamente qualquer disparo registrado nos últimos `250ms`.

### Etapa 5 — Testes Automatizados, Documentação e Sincronização
- **Arquivos:** `test/test_frontend_diagnostics.py`, `test/test_backend_and_cadence.py`, `Regras/historico_alteracoes.md`
- Adicionar testes cobrindo:
  - Laser bloqueado fora de `START` (`idle`/`preparing`/`stopped`) e ativo em `running`.
  - Sliders e leitura dinâmica de `state.imuConfig` (3 sensores).
  - Pausa imediata do laser com `< 4 ArUcos` e retomada/recalibração.
  - Cadência legítima (`150ms–220ms`) aceita + rajada impossível (`< 110ms` / 3 tiros em `< 360ms`) descontada/pausada + rollback retroativo de `250ms` no disparo do IMU.
- Registrar alteração em `Regras/historico_alteracoes.md` e sincronizar `backup/src/` e `data/` via `edit/tools/gerenciador_projeto.py`.


---

## 4. Revisão de Escopo (2026-12-11) — Remoção da Pausa/Recalibração por `< 4 ArUcos`

* **Solicitação do Usuário:** Retirar exclusivamente a lógica que pausa o laser e dispara recalibração quando há menos de 4 marcadores ArUco detectados (`< 4 ArUcos`), voltando a detecção de ArUcos ao comportamento anterior.

### Análise Técnica da Ideia
1. **Ganho prático (por que a mudança faz sentido):**
   - No uso real em estande, sombras passageiras, variação de iluminação ou oclusão momentânea de 1 marcador ArUco fazem o contador cair para `< 4 ArUcos` mesmo com a câmera totalmente parada. Pausar e recalibrar nesses casos interrompe a série desnecessariamente.
2. **Proteções que continuam ativas (sem perda de segurança contra falsos positivos):**
   - **Gate de `START` (Etapa 1):** o laser só registra disparos durante `roundState === 'running'`.
   - **IMU em 2 níveis + sliders (Etapa 2):** vibrações e deslocamentos físicos do aparelho/tripé continuam pausando e estabilizando o laser.
   - **Filtro de cadência mínima (`110ms`), Burst Guard (`< 360ms`) e Rollback (`250ms`) (Etapa 4):** rajadas impossíveis continuam sendo bloqueadas e estornadas.
   - **Watchdog de drift óptico quando os 4 ArUcos estão visíveis:** se os 4 marcadores estiverem visíveis e houver deslocamento real (`avgDrift > 6px`), o watchdog continua atuando normalmente.
3. **Ajustes necessários quando for aplicado no código:**
   - **`edit/src/app.js`:** em `evaluateOpticalDrift()`, quando `!detectedCorners` (`< 4 ArUcos`), retornar sem ativar `state.arucoLossPaused` e sem disparar `onCameraMotionOrDriftDetected("aruco_lost")`, restaurando o comportamento anterior.
   - **`test/test_frontend_diagnostics.py`:** atualizar `test_etapa3_watchdog_optico_continuo_e_pausa_aruco_perdido` para confirmar que `< 4 ArUcos` **não** pausa nem recalibra, mantendo o teste de `optical_drift` com os 4 ArUcos visíveis.
4. **Risco residual:**
   - Caso a câmera seja movida lentamente (sem acionar o IMU) exatamente no instante em que `< 4 ArUcos` estiverem visíveis, a detecção de drift óptico só atuará quando os 4 marcadores voltarem ao quadro.
