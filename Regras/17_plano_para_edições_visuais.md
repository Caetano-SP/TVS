# Plano de Edições: Limpeza Visual e Remoção de Blocos Vazios, Charts nas Estatísticas, Botão START (Padrão MASTER_IPSC), Controle Manual de Câmera/Calibração, Wake Lock e Proteção IMU contra Descalibração

* **Data de Criação:** 2026-12-09
* **Base Visual:** `360Virtu · Target Studio` (Tema Escuro `#171821` / `#21222D` / `#A9DFD8` + Modo Claro Opcional, seguindo `Regras/05_style_css.md` e `Regras/06_regras_de_visual.md`)
* **Referência Funcional:** `/home/adm360virtu/Arduino/MASTER_IPSC/edit` (`#btn-master-start`, `toggleStart()`, `prepareStart()`, `doStop()`, `backgroundEngine.js` Wake Lock)
* **Status:** **Concluído (Revisão do usuário itens 1–6 aplicada, validada e sincronizada).**

---

## 1. Visão Geral da Arquitetura e Fluxo das Mudanças

```mermaid
flowchart TB
  subgraph E1["Etapa 1: Limpeza Visual, Contêineres Vazios e Estatísticas"]
    T1["Remoção de textos/badges redundantes (index.html + app.js + ballistics_echarts.js)"]
    T2["Remoção de blocos/headers vazios (.card-header-clean, .header-brand, .ajustes-group Atirador, ES/MR)"]
    T3["Reorganização da Aba Estatísticas (Grid 2 KPIs + Destaque/Expansão ECharts)"]
  end

  subgraph E2["Etapa 2: Controles de Câmera, Botão START (MASTER_IPSC) e Wake Lock"]
    C1["Calibração ArUco sob permissão explícita (#btn-start-aruco-calibration)"]
    C2["Novo botão Desligar Câmera (#btn-stop-camera -> stopCamera + reset seguro)"]
    C3["Botão START/AGUARDE/STOP (#btn-master-start) + remoção de Nova Rodada / Limpar / Limpar Disparos"]
    C4["Screen Wake Lock API + reaquisição em visibilitychange para smartphones"]
  end

  subgraph E3["Etapa 3: Proteção contra Descalibração (IMU + Watchdog Óptico)"]
    I1["Leitura IMU: Acelerômetro + Giroscópio + Bússola (DeviceMotion/DeviceOrientation)"]
    I2["Detecção de movimento intenso -> Pausa Laser imediata + Stop automático da rodada"]
    I3["Espera estabilização (~1s) -> Recalibração automática ArUco + Ambiente (800ms) -> Reativa Laser"]
  end

  E1 --> E2 --> E3
```

---

## 2. Detalhamento Técnico por Etapa

### Etapa 1 — Remoção de Textos, Contêineres Vazios e Reorganização de Charts nas Estatísticas

#### 1.1. Mapeamento Exato de Textos e Elementos a Remover

| Item Solicitado | Localização Exata no Código | Ação Planejada |
| :--- | :--- | :--- |
| `"(Nativo Nickelfox)"` | `edit/src/index.html` (L541) e `edit/src/app.js` (L133) | Retirar a aba inteira de `Modo Escuro` em ajustes |
| `"# Plano de Edições: Servidor Multi-Usuário..."` | **Confirmado (erro de escrita):** String não existe em `edit/src/` (existe apenas em `Regras/16_...md`). | Nenhuma alteração necessária em `edit/src/`. |
| `"Sensor Óptico ArUco"` + `"Calibração automática por visão computacional · DICT_5X5_250"` | `edit/src/index.html` (L107–113, `<div class="card-header-clean">` de `#panel-camera`) | Remover o `<div class="card-header-clean">` completo (incluindo a tag `"100% Offline"`) para não deixar cabeçalho vazio na Aba Câmera. |
| `"Alvo Olímpico (10..1) \| Área 1.7% (31x34mm)"` e variações | `edit/src/index.html` (L197, `#target-recognition-info`) e `edit/src/ballistics_echarts.js` (L2252–2259) | Remover `<span id="target-recognition-info">` do DOM e remover a escrita DOM em `updateRecognitionBadgeUI()`, preservando o objeto interno `analyticsState.recognizedArea` para cálculo de zonas. |
| `"-- px Extreme Spread"` e `"-- px Mean Radius"` | `edit/src/index.html` (L351–371, `#stat-extreme-spread` e `#stat-mean-radius`) e `edit/src/app.js` (L80–81, L1260–1276) | Remover os 2 sub-cards `.stat-box` e as referências DOM em `app.js` (evitando IDs órfãos). Ajustar `.stats-grid-4` para grid de **2 colunas** (`Split Médio` e `Último Impacto`). Manter o cálculo interno em `computeRoundSummary()` para alimentar o gráfico Radar. |
| `"Atirador 1 · 1 online"` | `edit/src/index.html` (L75, `#badge-active-users`) e `edit/src/app.js` (L55, L383–394) | Remover `#badge-active-users` do `.site-header` e limpar sua atualização em `syncUserPresenceUI()`. |
| `"360Virtu / Target Studio"` | `edit/src/index.html` (L14–35, `.header-brand`) | Remover o bloco `.header-brand` completo (emblema, `<h1>360Virtu</h1>`, `.brand-chip`, `.header-subtitle`) do `.site-header`, deixando o topo limpo e compacto com navegação + telemetria essencial. |
| `"Nome do Atirador / Baia"` + `"1 ativo"` | `edit/src/index.html` (L500–513, `.ajustes-group` com `#shooter-name-input` e `#server-users-pill`) e `edit/src/app.js` (L54, L56, L395–403, L429–431, L2430–2459) | Remover o bloco `.ajustes-group` completo da Aba Ajustes e limpar listeners/referências DOM. Manter `state.userId` interno gerado automaticamente para compatibilidade com `POST /api/sessions` no servidor multi-usuário. |

#### 1.2. Auditoria de Abas e Contêineres Vazios
* **Verificação das 4 abas principais (`Câmera`, `Alvo`, `Estatísticas`, `Ajustes`):**
  * **Câmera (`#panel-camera`):** Continua ativa (seleção de lente, preview de vídeo, zoom, calibração ArUco/manual e desligar câmera). Apenas seu cabeçalho interno `.card-header-clean` é removido.
  * **Alvo (`#panel-target`):** Continua ativa (canvas retificado, perfil do alvo, zonas, KPIs da rodada e controle `START`).
  * **Estatísticas (`#panel-stats`):** Continua ativa (disparos na rodada, Split Médio, Último Impacto, gráficos ECharts e históricos).
  * **Ajustes (`#panel-settings`):** Continua ativa (FPS, Resolução, Espelhar Câmera, Modo Escuro, Sensibilidade/Pureza/Subexposição e Auto-Calibrar Ambiente).
  * **Conclusão:** Nenhuma das 4 abas principais fica vazia; todos os **sub-blocos/cabeçalhos internos** que ficariam vazios (`.card-header-clean` da Câmera, `.header-brand`, `.ajustes-group` do Atirador e os 2 `.stat-box` de ES/MR) serão removidos integralmente do DOM e do CSS morto correspondente.

#### 1.3. Charts na Aba de Estatísticas (`edit/src/index.html` + `edit/src/ballistics_echarts.js`)
* A aba já conta com 5 gráficos Apache ECharts (`chart-target-map`, `chart-hf-gauge`, `chart-zones-bar`, `chart-radar-compare`, `chart-rounds-evolution`).
* Com o espaço liberado pela remoção de `Extreme Spread`, `Mean Radius` e do botão `Limpar Disparos da Rodada`:
  1. Reorganizar `.stats-grid-4` para 2 colunas (`Split Médio` + `Último Impacto`) e dar mais área vertical ao `Mapa do Alvo e MPI`.
  2. Inserir 1 novo gráfico Apache ECharts dedicado ao **Ritmo de Disparos (Split por Tiro)** (`#chart-splits-timeline`), exibindo o tempo de split de cada disparo da rodada ativa em barras/linha com média destacada, atualizado em tempo real junto aos demais gráficos em `updateAllCharts()` e redimensionado por `resizeAllCharts()`.

---

### Etapa 2 — Controle Manual de Câmera/Calibração, Botão `START` (`MASTER_IPSC`) e Screen Wake Lock

#### 2.1. Calibração ArUco Apenas com Permissão do Usuário + Botão Desligar Câmera
* **Estado atual:** `startCamera()` inicia o stream e `processCameraFrame()` executa `processTargetDetection()` automaticamente sem aguardar confirmação.
* **Novo fluxo (`edit/src/index.html`, `edit/src/app.js`, `edit/src/style.css`):**
  1. Adicionar `state.arucoCalibrationArmed = false` no estado global.
  2. Ao clicar em `Ativar Câmera` (`#btn-authorize-camera`), a câmera abre em modo **Visualização / Enquadramento** (`CAMERA ATIVA`), permitindo escolher zoom e enquadrar a folha **sem** iniciar a leitura/travamento dos ArUcos automaticamente.
  3. **Novo botão `Iniciar Calibração ArUco` (`#btn-start-aruco-calibration`):** posicionado em `.camera-action-row`. Ao clicar:
     - Solicita permissão dos sensores IMU (no iOS 13+ exige gesto do usuário);
     - Define `state.arucoCalibrationArmed = true`;
     - Libera `processTargetDetection(now)` para buscar os 4 ArUcos e efetuar o Auto-Lock;
     - Atualiza o texto do botão para `Cancelar Calibração` enquanto busca, ou `Recalibrar ArUco` quando já travado.
  4. **Novo botão `Desligar Câmera` (`#btn-stop-camera`):** posicionado em `.camera-action-row` com estilo de ação de parada/perigo discreto (`btn-danger-action`). Ao clicar, executa `shutdownCamera()`:
     - Para qualquer rodada ativa (`TargetAnalytics.stopCurrentRound()`);
     - Reseta `state.arucoCalibrationArmed = false`, `state.isTargetLocked = false`, `state.homographyMatrix = null`, `state.targetCorners = null` e `state.manualCalibrationMode = false`;
     - Encerra todas as tracks de vídeo via `stopCamera()`;
     - Desativa o monitoramento IMU e libera o Screen Wake Lock;
     - Oculta `#camera-live-area`, exibe `#camera-permission-gate` e redefine status para `AGUARDANDO`.

#### 2.2. Botão `START` (Padrão `/home/adm360virtu/Arduino/MASTER_IPSC/edit`) e Limpeza Automática
* **Comportamento importado do `MASTER_IPSC/edit` (`index.html`, `ballistics_echarts.js`, `app.js`, `style.css`):**
  1. Substituir `#btn-start-round` pelo botão **`#btn-master-start`** com rótulo inicial **`START`**, implementado com a mesma máquina de 3 estados e função `toggleStart()` / `atualizarBotaoStart(state)`:
     - **Estado `start` (Inativo):** texto **`START`**. Ao clicar:
       - Se houver disparos da rodada anterior, arquiva o snapshot no histórico (se ainda não arquivado) e **limpa automaticamente todos os disparos da rodada atual** (mesmo efeito de `clearAllShots()`, limpando `state.shots`, canvas do alvo, tabela de disparos, KPIs e gráficos da rodada ativa);
       - Muda para o estado `prepare` (`AGUARDE`) e agenda delay aleatório (`2000ms` a `3500ms`, configurável);
       - Ao concluir o delay: toca bipe de início (`playShotTimerBeep`), inicia o cronômetro (`roundState = 'running'`), inicia a rotina 4 Cores (se ativa), habilita detecção de laser e muda o botão para `stop` (`STOP`).
     - **Estado `prepare` (`AGUARDE`, cor âmbar):** clique durante a contagem aborta a preparação imediatamente (`clearTimeout`), mantém tudo zerado e retorna para `START`.
     - **Estado `stop` (`STOP`, cor vermelha):** clique encerra a rodada (`stopCurrentRound()`), toca bipe de encerramento, congela o tempo final, salva o snapshot no histórico de rodadas, envia ao backend (`POST /api/sessions`) e retorna o botão para `START`.
  2. **Botão Flutuante Arrastável (Idêntico ao `MASTER_IPSC`):**
     - `position: fixed`, circular (`border-radius: 50%`), `font-weight: 900`, arrastável por mouse e toque (`touchstart`/`touchmove`/`touchend` com limiar de `6px` para diferenciar arraste de clique) e encaixe magnético automático na borda esquerda ou direita respeitando a altura da `.bottom-nav` no mobile.
     - **Exceção Controlada nas Regras Visuais (`test_frontend_diagnostics.py`):** Como `Regras/06_regras_de_visual.md` restringe `border-radius > 16px` e `font-weight: 900`, será adicionada uma exceção explícita na suíte de testes apenas para o seletor `#btn-master-start` para manter o visual idêntico ao `MASTER_IPSC` sem quebrar a auditoria dos demais componentes.
  3. **Remoção de Botões Redundantes:**
     - Remover `#btn-new-round` (`Nova Rodada`) de `edit/src/index.html` (L288–290) e seu listener em `ballistics_echarts.js` (L2270–2271).
     - Remover `#btn-clear-shots` (`Limpar`) de `edit/src/index.html` (L291–293) e seu listener em `app.js` (L57, L2365).
     - Remover `#btn-clear-shots-stats` (`Limpar Disparos da Rodada`) de `edit/src/index.html` (L484–486) e seu listener em `app.js` (L58, L2366).
     - Remover `.round-actions-row` se ficar vazia após a migração para `#btn-master-start`.
     - Atualizar textos auxiliares (ex: banner 4 Cores: `"Clique em START para sortear as 6 séries de cores."`).

#### 2.3. Screen Wake Lock (Tela Sempre Ligada em Smartphones na Web)
* **Implementação em `edit/src/app.js` (inspirada em `MASTER_IPSC/edit/js/backgroundEngine.js`):**
  1. Criar utilitário `ScreenKeepAwake`:
     - `requestWakeLock()`: chama `await navigator.wakeLock.request('screen')` quando `'wakeLock' in navigator` e `document.visibilityState === 'visible'`.
     - `releaseWakeLock()`: libera explicitamente ao desligar a câmera ou fechar a página (`beforeunload`/`pagehide`).
     - Escuta `wakeLock.addEventListener('release', ...)` para atualizar estado interno.
     - Escuta `document.addEventListener('visibilitychange', ...)` para **re-adquirir automaticamente** o Wake Lock quando o usuário retornar à aba (comportamento padrão de Android/Chrome e iOS/Safari que soltam o lock ao minimizar).
     - Aciona `requestWakeLock()` automaticamente ao ativar a câmera (`startCamera`), ao clicar em `START`, e como garantia no primeiro gesto do usuário enquanto a sessão estiver ativa.
  2. **Nota técnica:** A `Screen Wake Lock API` funciona em contexto seguro (`HTTPS` ou `localhost`), já garantido pelo `servidor_dev.py` com certificado multi-IP. Em dispositivos sem suporte nativo, o `<video autoplay playsinline muted>` ativo da câmera + áudio keep-alive durante a rodada funcionam como fallback passivo sem erro.

---

### Etapa 3 — Novo Funcionamento de Detecção de ArUcos, Proteção contra Descalibração e IMU

#### 3.1. Detecção de Movimento Intenso e Descalibração (IMU + Watchdog Óptico)
* **Camada 1 — Sensores IMU (Smartphones/Tablets via Web APIs):**
  1. **`DeviceMotionEvent` (Acelerômetro + Giroscópio):**
     - **Aceleração Linear:** usa `event.acceleration` (`x, y, z`) quando disponível; caso o aparelho forneça apenas `accelerationIncludingGravity`, aplica filtro passa-alta simples (`gravity = 0.85 * gravity + 0.15 * raw`) para isolar a aceleração linear real.
     - **Taxa de Rotação:** lê `event.rotationRate` (`alpha, beta, gamma` em °/s).
     - **Limiar de Disparo de Movimento Intenso:** `linearAccelMag > 1.8 m/s²` **OU** `max(|rotAlpha|, |rotBeta|, |rotGamma|) > 15 °/s` por pelo menos 2 amostras consecutivas (evita falsos positivos por vibração mínima de mesa/som).
  2. **`DeviceOrientationEvent` (Bússola / Inclinação):**
     - Ao concluir `lockTargetWithCorners()`, salva a âncora angular `state.imuAnchor = { alpha, beta, gamma }`.
     - Monitora desvio angular contínuo (com tratamento de wrap-around `0°/360°` no eixo `alpha` da bússola). Se `Δângulo > 4.0°`, confirma deslocamento permanente da câmera em relação ao alvo.
  3. **Permissão iOS 13+:** `DeviceMotionEvent.requestPermission()` e `DeviceOrientationEvent.requestPermission()` encapsulados em `requestImuPermissions()` chamado no clique de autorização da câmera/calibração. Em desktops/notebooks sem IMU, falha silenciosamente e opera pela Camada 2.
* **Camada 2 — Watchdog Óptico Periódico (Complemento para PCs/Webcams e movimento do próprio alvo):**
  - Quando `state.isTargetLocked === true`, executa verificação leve dos cantos ArUco no `arucoWorker` a cada `1500ms` (sem bloquear o loop de detecção do laser).
  - Compara os 4 cantos encontrados com `state.targetCorners`: se o desvio médio dos cantos ultrapassar `> 12px` por 2 verificações seguidas, dispara o mesmo fluxo de descalibração acidental.

#### 3.2. Máquina de Estados de Descalibração e Recalibração Automática

```mermaid
stateDiagram-v2
  [*] --> IDLE: Câmera ligada (arucoCalibrationArmed = false)
  IDLE --> CALIBRATING: Usuário clica em Iniciar Calibração ArUco
  CALIBRATING --> LOCKED: 4 ArUcos estabilizados (Auto-Lock)
  LOCKED --> UNCALIBRATED: IMU detecta movimento intenso OU Watchdog óptico detecta drift
  UNCALIBRATED --> WAITING_STABILITY: Desativa Laser + STOP automático da rodada
  WAITING_STABILITY --> AUTO_RECALIBRATING: IMU em repouso contínuo (~1000ms)
  AUTO_RECALIBRATING --> ENV_CALIBRATING: 4 ArUcos re-travados automaticamente
  ENV_CALIBRATING --> LOCKED: autoCalibrateLaserEnvironment (800ms) concluído -> Reativa Laser
  AUTO_RECALIBRATING --> IDLE: Timeout 10s sem encontrar 4 ArUcos (avisa usuário)
```

* **Ações exatas ao detectar descalibração (`onCameraMotionOrDriftDetected(reason)`):**
  1. **Bloqueio imediato do laser:** define `state.laserDetectionPaused = true` e descarta qualquer resultado pendente de `laserWorker` — **zero disparos fantasmas** durante o movimento.
  2. **Stop automático da rodada:** se `TargetAnalytics` estiver em `preparing` ou `running`, chama `TargetAnalytics.stopCurrentRound()` (ou cancela preparação), preservando todos os impactos válidos registrados antes do acidente e retornando o botão flutuante para `START`.
  3. **Feedback claro ao operador:** status superior muda para `MOVIMENTO — ESTABILIZANDO` (âmbar) e som de alerta curto grave (`600Hz`).
  4. **Espera de estabilização:** aguarda janela contínua de `1000ms` com IMU estável (`linearAccelMag < 0.35 m/s²` e `rotRate < 3.5 °/s`), ou `800ms` sem variação óptica caso o dispositivo não tenha IMU.
  5. **Recalibração automática (ArUco + Ambiente):**
     - Destrava a homografia antiga sem exigir clique do usuário (`state.isAutoRecalibrating = true`, `state.arucoCalibrationArmed = true`);
     - Re-identifica os 4 marcadores ArUco e aplica `lockTargetWithCorners()` (atualizando a âncora `state.imuAnchor`);
     - Executa automaticamente `autoCalibrateLaserEnvironment()` (`800ms` sem laser) para recalibrar `threshold` e `colorPurity` ao novo enquadramento/iluminação;
     - Limpa `state.laserBgBuffer` / `laserWorker.postMessage({ type: "reset-bg" })`, define `state.laserDetectionPaused = false` e exibe status `RECALIBRADO — PRONTO`.
  6. **Guarda de Timeout (10 segundos):** se o usuário tirou a câmera do alvo de propósito e os 4 ArUcos não aparecerem em `10s`, aborta a recalibração automática (`state.isAutoRecalibrating = false`, `state.arucoCalibrationArmed = false`), muda para a Aba Câmera e exibe `ALVO PERDIDO — CALIBRE NOVAMENTE`.

---

## 3. Roteiro de Execução e Arquivos Afetados

| Fase | Escopo | Arquivos Afetados |
| :---: | :--- | :--- |
| **Fase 1** | Limpeza de textos, remoção de blocos/headers vazios, reorganização do grid de KPIs e adição do gráfico ECharts de Split por Disparo (`#chart-splits-timeline`). | `edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`, `edit/src/ballistics_echarts.js` |
| **Fase 2** | Permissão explícita de calibração ArUco (`#btn-start-aruco-calibration`), botão `Desligar Câmera` (`#btn-stop-camera`), botão `START` padrão `MASTER_IPSC` (`#btn-master-start`), remoção de `Nova Rodada` / `Limpar` / `Limpar Disparos` e Screen Wake Lock. | `edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`, `edit/src/ballistics_echarts.js` |
| **Fase 3** | Motor IMU (`DeviceMotionEvent` + `DeviceOrientationEvent`) + Watchdog óptico de drift, pausa imediata de laser, stop automático da rodada, espera de estabilização e recalibração automática (ArUco + Ambiente). | `edit/src/app.js`, `edit/src/ballistics_echarts.js` |
| **Fase 4** | Atualização da suíte de testes automatizados (remover asserções de elementos excluídos, adicionar testes para fluxo `START`, permissão de calibração, botão desligar câmera, Wake Lock e máquina de estados IMU), registro em `Regras/historico_alteracoes.md` e build de produção (`gerenciador_projeto.py all`). | `test/test_frontend_diagnostics.py`, `Regras/historico_alteracoes.md`, `data/*.gz`, `data/*.br`, `backup/src/` |

---

## 4. Critérios de Validação e Testes

1. **Zero IDs órfãos e conformidade visual:** `.venv/bin/python3 -m unittest test.test_frontend_diagnostics -v` 100% verde após atualização dos contratos do DOM.
2. **Testes completos do repositório:** `.venv/bin/python3 -m unittest discover -s test -v` sem regressões no backend multi-usuário, homografia, agrupamento e ArUco.
3. **Verificação funcional manual/simulada:**
   - Ligar câmera -> verificar que ArUcos **não** travam antes do clique em `Iniciar Calibração ArUco`;
   - Clicar em `Desligar Câmera` -> LED/track de vídeo encerra, volta ao gate de permissão e Wake Lock é liberado;
   - Clicar em `START` -> limpa disparos anteriores, exibe `AGUARDE`, bipa e vira `STOP`; clicar em `STOP` salva no histórico e volta para `START`;
   - Simular evento `devicemotion` / `deviceorientation` intenso durante rodada ativa -> laser pausa imediatamente, rodada para automaticamente, aguarda estabilização, recalibra ArUcos + ambiente e reativa o laser.
   - Em smartphone via HTTPS local -> tela permanece acesa enquanto câmera/rodada estiver ativa e recupera Wake Lock após alternar de aba.

---

## 5. Decisões Confirmadas pelo Usuário

1. **Texto `"# Plano de Edições: Servidor Multi-Usuário..."`:** Confirmado que foi apenas um erro de escrita; não existe no front-end e não requer ação.
2. **Formato visual do botão `START` (`#btn-master-start`):** Confirmado manter **idêntico ao `MASTER_IPSC`** (flutuante, arrastável, circular `50%`, `font-weight: 900`), com exceção controlada apenas para `#btn-master-start` em `test_frontend_diagnostics.py`.
3. **Novo gráfico na Aba Estatísticas:** Aprovado adicionar o gráfico de **Split por Disparo (`#chart-splits-timeline`)** no espaço liberado pela remoção de `Extreme Spread` e `Mean Radius

## 6. Revisão do Usuário (Resolvida)
1. **Funcionalidade START (`edit/src/app.js`):** `initMasterStartDraggable()` migrado para Pointer Events com `setPointerCapture`, posicionamento livre 2D sem retorno forçado para as bordas (`snapToEdge` removido) e bloqueio de clique pós-arraste com reset automático.
2. **Texto não editado (`edit/src/ballistics_echarts.js`):** Atualizadas as mensagens dinâmicas de `updateFourColorsBannerUI()` de `INICIAR RODADA` / `NOVA RODADA` para **`START`**.
3. **Formatação da aba Estatísticas (`edit/src/index.html` + `edit/src/style.css`):** `.stats-tables-row` (`Histórico de Rodadas` e `Histórico de Disparos`) movida para `.stats-left-col` imediatamente abaixo do `Mapa do Alvo e MPI`, empilhada em 1 coluna com largura total da coluna esquerda.
4. **Texto `"Amostra 800ms..."` removido (`edit/src/index.html` + `edit/src/style.css` + `edit/src/app.js`):** Texto estático removido de `#auto-calibrate-status` (com `.auto-calibrate-status:empty { display: none; }`) e mensagem transitória ajustada.
5. **Gráficos Apache ECharts (`edit/tools/servidor_dev.py`):** Corrigido `_resolve_static_paths()` para priorizar `edit/src/lib/` (e `data/lib/*.br`/`.gz`) sobre `<raiz>/lib/`, eliminando o `404` de `/lib/echarts.min.js` (e garantindo a versão atual de `/lib/aruco_universal.js`) para renderizar todos os 6 gráficos ECharts.
6. **Limpeza de textos/colunas e unificação visual do Alvo (`edit/src/index.html` + `edit/src/style.css` + `edit/src/app.js` + `edit/src/ballistics_echarts.js`):**
   - Removido o subtítulo `"Comparativo multidimensional"` em `Rodada Atual vs Anterior`;
   - Removidos `${pct}%` e a barra `.progress-track`/`.progress-fill` de `Histórico de Rodadas` (mantendo apenas os pontos inteiros em `Pts`);
   - Removidas as coordenadas de disparo da interface (`#target-last-xy`, card `#stat-last-coord`, coluna `Coord (X, Y)` do `Histórico de Disparos`, tooltip MPI e texto do painel de diagnóstico, mantendo a tabela `Histórico de Disparos` com 5 colunas);
   - `.echarts-target-box` atualizado para `aspect-ratio: 3 / 4` e `height: auto` (com `ResizeObserver` em `#chart-target-map` e `grid: { left: '3%', right: '3%', top: '3%', bottom: '3%' }`) para manter proporção fiel e responsividade em qualquer tela;
   - Geometria, paleta, anéis/polígonos, impactos e MPI unificados via `getCanonicalTargetShapes()`, `drawCanonicalTarget()` e `drawCanonicalShotsAndMpi()` para que os desenhos da Aba **Alvo** sejam idênticos aos do `Mapa do Alvo` em **Estatísticas** (sem retângulo simplificado e sem barra de `%` no rodapé).

