# Plano de Controle Contínuo de Iluminação, Refatoração da Dark Zone, Plotter de Diagnóstico e Otimização de ArUcos

* **Data de Criação:** 2026-12-14
* **Status:** **Concluído (Etapas 1 a 6 implementadas, testadas e sincronizadas)**
* **Arquivos-alvo:** `edit/src/workers/laser-worker.js`, `edit/src/workers/aruco-worker.js`, `edit/src/laser_plotter.js`, `edit/src/app.js`, `edit/src/index.html`, `edit/src/style.css`, `test/test_frontend_diagnostics.py`, `test/test_backend_and_cadence.py`, `Regras/historico_alteracoes.md`
* **Referências de Firmware (TCS34725):**
  * `/home/adm360virtu/Arduino/ALVO_STORM_X_proposal/ALVO_STORM_X_proposal.ino`
  * `/home/adm360virtu/Arduino/ALVO_IPS/ALVO_IPS.ino`

---

## 1. Ideias Originais Registradas

> Para controlar os falsos positivos ainda gerados, pensamos em um ajuste contínuo que acompanha a variação da iluminação no ambiente, como já feito em projetos com TCS34725 (`ALVO_STORM_X_proposal.ino` e `ALVO_IPS.ino`). Além disso, colocar em gráfico (estilo Serial Plotter do Arduino), em uma interface separada, as variáveis responsáveis pela detecção para visualizar em quais momentos os falsos positivos são detectados, incluir uma explicação melhor de como funciona a Dark Zone, e verificar a demora da detecção dos ArUcos que estava boa antes dos Planos 18 e 19.

---

## 2. Diagnóstico do Código Atual (Causas-Raiz)

### 2.1. Falsos Positivos Residuais de Laser (`laser-worker.js` e `app.js`)
1. **Calibração de ambiente estática (`autoCalibrateLaserEnvironment`):**
   - A rotina `AUTO-CALIBRAR AMBIENTE (1s)` mede o ambiente por apenas 800 ms sob demanda e grava `state.threshold` e `state.colorPurity` fixos.
   - Se a iluminação da sala/estande variar depois (nuvem, lâmpada piscando, pessoa passando e criando/removendo sombra, ajuste automático de exposição/ganho da câmera), os limiares ficam defasados até o usuário recalibrar manualmente.
2. **Dark Zone (`isDarkZoneLaser`) com limiares fixos e desconectados dos sliders (`laser-worker.js` L158–166 e `app.js` L1552–1559):**
   - Mesmo quando o usuário aumenta os sliders de Brilho/Pureza ou executa a auto-calibração, `isDarkZoneLaser` continua usando constantes fixas (`prevR < 135`, `r >= 95`, `deltaR >= 22`, `rgDiff >= 14`, `rbDiff >= 14`).
   - Existe ainda **divergência** entre o worker e o fallback na main thread (`app.js` usa valores mais permissivos: `r >= 90`, `deltaR >= 18`, `rgDiff >= 10`, `rbDiff >= 10`, `(deltaR - deltaG) >= 8`, e não verifica `deltaR - deltaB`).
3. **Ausência de rejeição proporcional e de filtro de luz contínua/mudança global:**
   - Hoje o `bgBuffer` faz apenas EMA simples por pixel (`alpha = 0.18`), sem verificar se `deltaR`, `deltaG` e `deltaB` subiram **proporcionalmente** (característica clássica de luz branca/amarelada ambiente, reflexo ou auto-exposição da câmera).
   - Não há detecção de mudança global de luminância da ROI nem congelamento/reancoragem rápida da linha de base como feito nos alvos TCS34725.
4. **Gatilho permissivo em área mínima (`hitCount >= 1`):**
   - Basta **1 único pixel** da grade 2×2 satisfazer qualquer uma das 3 regras (incluindo `isDarkZoneLaser`) para disparar um tiro, deixando a zona escura vulnerável a ruído de ISO/ganho e bordas de contraste.
5. **Falta de observabilidade em tempo real das variáveis internas:**
   - O `laser-worker.js` hoje só devolve `{ hit, camX, camY, hitCount, maxR }`, sem expor `deltaR`, `deltaG`, `rgDiff`, `baseline`, `limiar dinâmico` nem qual regra (`isRedLaser`, `isDarkZoneLaser`, `isSaturatedCore`) causou o disparo.

### 2.2. Demora na Detecção dos ArUcos (Pós-Planos 18 e 19)
Pontos suspeitos identificados em `edit/src/app.js` e `edit/src/workers/aruco-worker.js` que serão auditados e medidos:
1. **Concorrência no `arucoWorker` e carga extra do Watchdog Óptico (Plano 18):** `opticalWatchdogIntervalMs` foi reduzido de `1500ms` para `400ms` e passou a capturar frames extras do `<video>` em canvas auxiliar, podendo manter `state.arucoWorkerBusy = true` ou elevar a pressão de CPU/GC.
2. **Fluxo de calibração armada (`arucoCalibrationArmed`) e `markerCache`:** verificar se o novo botão/gate de calibração ou a lógica de persistência/limpeza do cache está descartando marcações válidas ou atrasando o travamento (`checkAutoLock`).
3. **Custo por frame no `aruco-worker.js` (`detectMarkersDownsampled`):** medir separadamente o tempo de `getImageData`, transferência/cópia de buffer (`copyIntoRecycledBuffer`) e varredura dos dicionários (`4x4`, `5x5`, `6x6`, `7x7`) para identificar exatamente onde surgiu o gargalo após os Planos 18 e 19.

---

## 3. Como Funciona a Dark Zone (`isDarkZoneLaser`) — Explicação Detalhada

### 3.1. Por que a Dark Zone existe?
Em alvos impressos com áreas pretas ou muito escuras (como o centro preto do Alvo Olímpico, a silhueta SAT ou regiões sombreadas), o pigmento escuro absorve grande parte da energia do feixe laser:
- Sobre **papel branco/claro**, o laser eleva o canal vermelho (`R`) facilmente para `210–255`.
- Sobre **tinta preta/escura**, o mesmo laser muitas vezes eleva `R` apenas de `~40–70` para `~100–145`.

Se o sistema dependesse apenas da regra principal (`isRedLaser`, que exige `r >= effThresh`, normalmente `185–230`), disparos no centro preto do alvo seriam perdidos (falsos negativos). A **Dark Zone** foi criada como um caminho paralelo para detectar lasers sobre superfícies escuras.

### 3.2. As 3 regras paralelas atuais (`laser-worker.js`)
Para cada pixel `(x, y)` amostrado na grade 2×2 dentro da ROI do alvo, o detector mantém uma média exponencial de fundo `(prevR, prevG, prevB)` e calcula:
* `deltaR = r - prevR`, `deltaG = g - prevG`, `deltaB = b - prevB` (quanto cada canal subiu neste frame)
* `rgDiff = r - g`, `rbDiff = r - b` (pureza/dominância do vermelho no frame atual)

O pixel é aceito como candidato a laser se satisfizer **qualquer uma** das 3 regras:

| Regra | Cenário-alvo | Condição atual (`laser-worker.js`) | Usa sliders? |
| :--- | :--- | :--- | :--- |
| **`isRedLaser`** | Papel claro / normal | `r >= effThresh` · `rgDiff >= effPurity` · `rbDiff >= effPurity*0.75` · `deltaR >= minDeltaR` · `(deltaR - deltaG) >= 3` | Sim |
| **`isDarkZoneLaser`** | Área preta / escura | `prevR < 135` · `r >= 95` · `deltaR >= 22` · `rgDiff >= 14` · `rbDiff >= 14` · `(deltaR - deltaG) >= 10` · `(deltaR - deltaB) >= 10` | **Não (fixo)** |
| **`isSaturatedCore`** | Núcleo estourado no branco | `r >= 235` · `deltaR >= 14` · `rgDiff >= 14` · `rbDiff >= 16` · `(deltaR - deltaG) >= 14` · `(deltaR - deltaB) >= 14` | **Não (fixo)** |

### 3.3. Por que a Dark Zone gera falsos positivos na prática?
1. **Acoplamento zero com o ambiente:** por ter limiares hardcoded, ignora tanto o ajuste manual do usuário quanto a `AUTO-CALIBRAR AMBIENTE`.
2. **Ruído de ganho (ISO) em sombras:** sensores de celular/webcam elevam o ganho eletrônico em áreas escuras (`prevR < 135`), produzindo picos pontuais de ruído cromático avermelhado. Com `hitCount >= 1`, um único pixel de ruído na zona preta pode registrar tiro.
3. **Diferença subtrativa sem teste proporcional:** se uma luz quente/ambiente sobe sobre o preto (ex.: `deltaR = 42`, `deltaG = 30`, `deltaB = 26`), a diferença absoluta `(deltaR - deltaG) = 12 >= 10` passa na regra, mesmo sendo um aumento quase proporcional de luz ambiente.
4. **Sombra saindo da área preta:** quando alguém passa ou a exposição automática clareia o quadro, pixels com `prevR` em `70–120` saltam rapidamente para `110–150`, acionando `deltaR >= 22` antes da EMA (`alpha = 0.18`) convergir.

### 3.4. Como a Dark Zone será refatorada
- **Acoplamento ao ruído dinâmico e aos sliders:** `darkMinDeltaR` e `darkMinPurity` passam a ser calculados a partir do piso de ruído contínuo das zonas escuras (`noiseFloorDarkDeltaR` / `noiseFloorDarkPurity`) somado a uma margem proporcional aos sliders.
- **Filtro de dominância multiplicativa + anti-proporcionalidade (herdado do TCS34725):** exigir `deltaR > Math.max(deltaG, deltaB) * darkDominance` e `!isProportional(deltaR, deltaG, tol)` e `!isProportional(deltaR, deltaB, tol)`.
- **Coerência espacial mínima para Dark Zone:** quando um disparo depender *exclusivamente* de `isDarkZoneLaser` (sem nenhum pixel `isRedLaser` ou `isSaturatedCore`), exigir coerência mínima (ex.: `darkHitCount >= 2` ou pico de `deltaR` bem acima do piso de ruído) para eliminar ruído isolado de 1 pixel sem perder tiros reais no centro preto.
- **Unificação entre `laser-worker.js` e fallback de `app.js`:** exatamente as mesmas fórmulas e constantes nos dois caminhos.

---

## 4. Controle Contínuo de Iluminação (Adaptação dos Projetos TCS34725)

### 4.1. Equivalência entre os Firmwares TCS34725 e a Câmera RGB
Nos projetos Arduino de referência, o sensor TCS34725 lida com variações contínuas de iluminação combinando 5 mecanismos que serão adaptados para a ROI da câmera:

| Mecanismo nos Projetos TCS34725 | Referência no Firmware | Adaptação para Câmera RGB (`TARGETS_VIRTU`) |
| :--- | :--- | :--- |
| **1. Linha de base contínua (EMA / Média Móvel)** | `ALVO_STORM_X_proposal.ino` (`emaR`, `emaG`, `EMA_ALPHA`) e `ALVO_IPS.ino` (`media_movel`, `baselineR`, `BASE_ALPHA = 0.01f`) | Manter, além do `bgBuffer` por pixel, **estatísticas contínuas da ROI** via EMA lenta: luminância média (`ambientMeanR/G/B`), piso de ruído de `deltaR` (`noiseFloorDeltaR`) e piso de pureza ambiente (`noiseFloorPurity`), separando zona clara e zona escura. |
| **2. Congelamento da baseline durante evento (`baselineFreezeUntil`)** | `ALVO_STORM_X_proposal.ino` (L913, L938: congela 150 ms no pico) e `ALVO_IPS.ino` (L444, L455) | Enquanto um pulso de laser está ativo (`wasLaserActive` ou `now < baselineFreezeUntil`), **congelar** a atualização da EMA de ambiente/ruído, evitando que o próprio tiro contamine a referência de fundo. |
| **3. Filtro Proporcional + Dominância Espectral** | `proporcional(dR, dG, PROPORTIONAL_TOL)` + `(dR > dG * LASER_DOMINANCE)` em ambos os `.ino` | Aplicar `isProportional(deltaR, deltaG, tol)` e `isProportional(deltaR, deltaB, tol)` + dominância multiplicativa (`deltaR > deltaG * dominance`) nos pixels candidatos. Se R, G e B subirem proporcionalmente (lâmpada, sol, reflexo branco, auto-exposição), o pixel é descartado. |
| **4. Rejeição de Luz Contínua (`laserContinuo` + reancoragem acelerada)** | `ALVO_STORM_X_proposal.ino` (L897–916: após `CONTINUO_MAX_MS`, bloqueia disparo e usa `alpha = 0.5`) e `ALVO_IPS.ino` (L436–442: `50ms`) | Se um sinal de `deltaR` elevado persistir por mais de `CONTINUOUS_MAX_MS` (ex.: `180–250ms`) ou se houver **deslocamento global de luminância da ROI** (`|frameMeanR - ambientMeanR| > globalShiftThresh`), classificar como luz contínua/mudança de iluminação, bloquear disparos e **acelerar a convergência do `bgBuffer`** (`alpha = 0.45–0.50`). |
| **5. Reancoragem em transição brusca (`ledTransitionSamples`)** | `ALVO_STORM_X_proposal.ino` (L882–892: descarta 2 amostras e copia `ema = atual`) | Ao detectar salto brusco global de brilho/exposição da câmera (ou ao sair de pausa/IMU/START), acionar `reanchorFrames` (2–3 frames) copiando o novo fundo limpo sem disparar tiro fantasma. |

### 4.2. Fórmula do Limiar Dinâmico Contínuo
Com o rastreamento contínuo ativo (controlado inicialmente pelo toggle **"Adaptação Contínua"** na aba Ajustes, ligado por padrão; após a fase de testes e validação em campo, passará a operar como comportamento padrão fixo do sistema):
* `effThreshDyn = clamp(max(effThreshSlider, ambientMeanR + marginR), 105, 245)`
* `minDeltaRDyn = clamp(max(minDeltaRSlider, noiseFloorDeltaR * safetyFactor + marginDelta), 10, 48)`
* `effPurityDyn = clamp(max(effPuritySlider, noiseFloorPurity + marginPurity), 8, 60)`
* **Dark Zone dinâmica:** `darkMinDeltaRDyn = clamp(max(22, noiseFloorDarkDeltaR * safetyFactor + 8), 18, 55)` e `darkMinPurityDyn = clamp(max(14, noiseFloorDarkPurity + 6), 12, 45)`.

> O ajuste contínuo atua como um **piso dinâmico de proteção** somado ao controle do usuário — os sliders continuam funcionando como sensibilidade base, e `AUTO-CALIBRAR AMBIENTE (1s)` passa a servir como inicialização/reancoragem rápida imediata.

---

## 5. Interface Separada estilo "Arduino Serial Plotter" (Diagnóstico de Detecção)

### 5.1. Posicionamento na UI, Operação com Detecção Ativa e Custo Zero Quando Desligado
- Criar uma **interface separada de diagnóstico** acessível pelo botão **"Serial Plotter"** na aba **Ajustes**, abrindo um painel/modal dedicado sem poluir a aba Alvo.
- **Acesso durante a detecção ativa (requisito principal):** o **Serial Plotter** deve poder ser aberto e acompanhado **enquanto a detecção estiver rodando (`START` ativo)**, sem pausar, resetar ou interromper a rodada em andamento. Assim, cada falso disparo gerado em uso real aparece imediatamente no gráfico com seu pico exato para análise e ajuste posterior.
- A coleta detalhada de telemetria no `laser-worker.js` só é ativada quando `telemetryEnabled: true` (Serial Plotter aberto). Com o plotter fechado, **nenhum cálculo extra de histórico ou renderização ocorre**.
- **Modo Monitoramento (opcional fora do START):** se o usuário abrir o Serial Plotter antes do `START`, oferecer a opção **"Monitorar sem pontuar"** para observar a iluminação e a Dark Zone em modo somente-leitura sem registrar tiros no alvo.

### 5.2. Motor Gráfico Leve (Canvas 2D)
- Implementar em um **`<canvas>` 2D dedicado** com *ring buffer* pré-alocado (últimos **240 frames**, ~16 s a 15 FPS), evitando sobrecarga de CPU/GC que ocorreria ao redesenhar ECharts a cada frame.

### 5.3. Variáveis Plotadas (Enxuto — Foco em `R` e `deltaR` + Seleção por Checkbox)
Para manter a leitura limpa (sem excesso de curvas nem segundo eixo Y), o gráfico exibe **apenas as variáveis diretamente ligadas à detecção**, com **`R`** e **`deltaR`** como curvas principais (marcadas por padrão) e checkboxes para ativar/desativar individualmente cada uma:

| Série | Padrão | Significado | Utilidade na análise de falsos positivos |
| :--- | :--- | :--- | :--- |
| **`R`** (Vermelho — Principal) | Ligada | Valor do canal vermelho (`peakR`) do pixel candidato | Mostra o pico absoluto de vermelho no instante do falso disparo ou tiro real. |
| **`deltaR`** (Laranja — Principal) | Ligada | Variação temporal do vermelho (`r - prevR`) | Principal gatilho de detecção; mostra o tamanho real do salto que acionou o detector. |
| **`limiar`** (Ciano tracejado) | Opcional | Limiar ativo de detecção (`effThresh` / `minDeltaR`) | Permite ver o momento exato em que `R` ou `deltaR` cruzou a linha de disparo. |
| **`pureza`** (Magenta) | Opcional | Pureza do vermelho (`min(r - g, r - b)`) | Mostra se o pico tinha cor vermelha pura ou era reflexo/luz ambiente. |
| **`deltaG`** (Verde) | Opcional | Variação do canal verde (`g - prevG`) no mesmo pixel | Comparado com `deltaR`, evidencia subidas proporcionais de luz ambiente (não laser). |

> Removidas do gráfico: séries auxiliares redundantes (`bgR / ambientMeanR` e `hitCount` em eixo secundário) para manter o Serial Plotter objetivo e fácil de ler.

### 5.4. Marcadores de Evento (Triggers Verticais) e Controles
- **Linhas verticais no gráfico:**
  - **Verde (`HIT`):** disparo detectado + regra acionada (`RED`, `DARK`, `SAT`).
  - **Vermelho/Âmbar (`BLOCKED`):** pico barrado + motivo (`PROP`, `CONT`, `SHIFT`, `DARK_1PX`, `COOL`, `IMU`, `BURST`).
- **Controles:** **Pausar/Congelar (Freeze)**, **Monitorar sem START** (quando fora de rodada), **Limpar**, **Exportar CSV/JSON** (log dos últimos frames com timestamp, variáveis de detecção e regra/motivo) e card compacto **"Último Evento"** exibindo a regra disparada, estado da baseline (`TRACKING` / `FROZEN` / `REANCHORING`) e os valores de detecção (`R`, `deltaR`, `deltaG`, `pureza` e `limiar`).

---

## 6. Plano de Implementação em 6 Etapas

### Etapa 1 — Diagnóstico e Otimização da Detecção de ArUcos (Pós-Planos 18 e 19)
- **Arquivos:** `edit/src/app.js`, `edit/src/workers/aruco-worker.js`
- Instrumentar e medir o tempo de resposta da detecção de ArUcos (captura `getImageData`, transferência de buffer, execução do worker e critérios de lock).
- Revisar a frequência/concorrência do watchdog óptico (`opticalWatchdogIntervalMs`) e o fluxo de `arucoCalibrationArmed` / `markerCache` para restaurar a velocidade de reconhecimento de ArUcos anterior aos Planos 18 e 19, sem comprometer a proteção anti-tremor.

### Etapa 2 — Motor de Adaptação Contínua + Refatoração da Dark Zone no `laser-worker.js`
- **Arquivo:** `edit/src/workers/laser-worker.js`
- Implementar EMA contínua de iluminação/ruído da ROI com `baselineFreezeUntil`, `isProportional(a, b, tol)`, dominância multiplicativa, detector de `globalShift` / `continuousLight` com reancoragem acelerada (`alpha = 0.5` / `reanchorFrames`).
- Refatorar `isDarkZoneLaser` com limiares dinâmicos + filtro proporcional + coerência espacial mínima.
- Retornar `triggerRule`, `rejectReason` e objeto `telemetry` quando `telemetryEnabled: true`.

### Etapa 3 — Sincronização do Fallback e Controles na Aba Ajustes
- **Arquivos:** `edit/src/app.js`, `edit/src/index.html`, `edit/src/style.css`
- Unificar o fallback de main thread em `detectLaserImpulse()` com as mesmas fórmulas do `laser-worker.js`.
- Adicionar na aba **Ajustes**: toggle simples **"Adaptação Contínua"** (ligado por padrão durante os testes, previsto para virar comportamento padrão permanente após validação), velocidade de adaptação e controle/explicação da **Dark Zone**, persistidos em `localStorage`.

### Etapa 4 — Interface Separada do Serial Plotter (Tempo Real)
- **Arquivos:** `edit/src/index.html`, `edit/src/style.css`, `edit/src/laser_plotter.js` (novo módulo dedicado), `edit/src/app.js`
- Adicionar botão **"Serial Plotter"** na aba Ajustes abrindo o painel/modal separado **sem interromper a detecção ativa (`START`)**.
- Implementar `LaserPlotter` em Canvas 2D com ring buffer de 240 frames, curvas enxutas focadas em **`R`** e **`deltaR`** (ligadas por padrão) + checkboxes opcionais para **`limiar`**, **`pureza`** e **`deltaG`**, marcadores verticais de `HIT`/`BLOCKED`, controles de Freeze/Monitorar sem START/Limpar/Exportar CSV-JSON e card compacto de Último Evento.

### Etapa 5 — Integração com Proteções Existentes (IMU, Burst Guard, Gate de START)
- **Arquivo:** `edit/src/app.js`
- Garantir que o **Serial Plotter** capture normalmente os picos e eventos quando a detecção estiver ativa (`roundState === 'running'`), sem bloquear nem interferir nos disparos reais, e que o modo opcional **"Monitorar sem START"** nunca pontue em `state.shots` ou `TargetAnalytics`.
- Enviar bloqueios externos (`IMU`, `BURST_GUARD`, `COOLDOWN`) como marcadores verticais no Serial Plotter.
- Sincronizar `reset-bg` para limpar acumuladores de `continuousLight` e sinalizar `REANCHOR` no gráfico.

### Etapa 6 — Testes Automatizados, Documentação e Sincronização
- **Arquivos:** `test/test_frontend_diagnostics.py`, `test/test_backend_and_cadence.py`, `Regras/historico_alteracoes.md`
- Adicionar testes para: variação gradual/brusca de iluminação sem falso positivo + pulso real detectado; luz branca/quente proporcional rejeitada na Dark Zone + pulso vermelho na área preta aceito; luz contínua bloqueada com reancoragem; cadência rápida (`150–220ms+`) preservada; interface do Plotter e tempo/fluxo de detecção dos ArUcos.
- Registrar em `Regras/historico_alteracoes.md` e sincronizar `backup/src/` e `data/`.

---

## 7. Riscos e Pontos de Atenção

1. **Falsos negativos na área preta (Dark Zone):** coeficientes muito agressivos no filtro proporcional ou no piso dinâmico podem mascarar lasers fracos no centro preto. Validar com disparos reais usando o próprio Plotter antes de fechar os padrões.
2. **Desempenho em celulares (15–30 FPS):** o Plotter só deve desenhar quando aberto, usando ring buffer pré-alocado em Canvas 2D.
3. **Núcleo saturado (`isSaturatedCore`) à queima-roupa:** calibrar `PROPORTIONAL_TOL` para não rejeitar o núcleo estourado de um tiro real muito próximo onde R e G saturam juntos.
4. **Paridade Worker vs. Fallback:** manter `laser-worker.js` e o fallback de `app.js` sempre sincronizados para evitar comportamentos distintos entre navegadores/dispositivos.

---

## 8. Registro de Revisão e Aprovação

* **Status da Revisão:** Plano concluído com os 3 ajustes incorporados:
  1. Toggle renomeado para **"Adaptação Contínua"** (temporário durante a fase de testes; passará a comportamento padrão fixo após validação).
  2. **Serial Plotter** acessível durante a detecção ativa (`START`) sem interromper a rodada, permitindo monitorar os picos dos falsos disparos em tempo real.
  3. Variáveis do gráfico enxugadas para foco em **`R`** e **`deltaR`** (principais) + **`limiar`**, **`pureza`** e **`deltaG`** (selecionáveis por checkbox), removendo `bgR/ambientMeanR` e `hitCount` do gráfico.
* **Execução:** Etapas 1 a 6 concluídas, testadas e sincronizadas.

## 9. Anotação
>Nota do Usuário a rodada de cada alvo apenas começa após a estabilização do aparelho . caso movimento ainda esta sendo detectado. o botão "start está disponivel, Mas deve ficar aguarde até estabilização e ai sim iniciar a rodada e a fala dependendo se alvo houver como 4 cores.
