# 24 — Sugestões de Uso de IA para Detecção de Luz, Filtro de Falsos Disparos e Automatização

* **Data de Criação:** 2026-12-17
* **Status:** **Proposta / Estudo de Arquitetura**
* **Referências Relacionadas:**
  * `Regras/04_arquitetura_backend_e_camera.md`
  * `Regras/20_PLano_controle_falsos_postivos.md`
  * `Regras/21_serial_plotter_e_limiares_disparo.md`
  * `Regras/22_plano_otimizacao_mobile_fps_e_cameras.md`

---

## 1. Princípio Arquitetural

Como um disparo a laser (*dry-fire*) dura apenas **50 a 100 ms** (1 a 3 frames) e o processamento precisa rodar em tempo real no dispositivo (navegador mobile / WebView Android offline), **não** é viável substituir o detector atual por uma rede neural pesada rodando a cada frame.

A abordagem recomendada é manter o loop determinístico ultraleve em `edit/src/workers/laser-worker.js` e aplicar **IA leve e cirúrgica** apenas **sob evento** (2º estágio) ou **fora do loop de disparo** (calibração e pós-treino).

---

## 2. Onde a IA Encaixa com Alto Retorno

### 2.1. Filtro de Falsos Disparos em 2º Estágio (*TinyML* no `laser-worker.js`)
Em vez de rodar ML no frame inteiro, o detector atual continua fazendo a triagem rápida (1º estágio). **Somente quando surge um candidato a disparo**, um classificador minúsculo (ex.: árvore de decisão, Random Forest pequeno ou MLP compacto compilado para JavaScript puro, sem dependências externas) decide em **< 0,2 ms** se o evento é um tiro real ou um falso positivo.

**Entradas (features) recomendadas:**
* **Temporais e cromáticas** já calculadas no worker: `r`, `deltaR`, `deltaG`, `deltaB`, `pureza`, `prevR`, `hitCount`, `ambientMean`, `globalShift`.
* **Assinatura espacial de um micro-recorte** ao redor do pixel de pico (ex.: patch 9×9 ou 11×11 px): um ponto de laser possui formato compacto/circular com queda radial de brilho, enquanto reflexos de luz, bordas de sombra ou ruído de ISO na *Dark Zone* apresentam distribuição espacial diferente.

**Vantagem no projeto atual:**
* O `edit/src/laser_plotter.js` já exporta CSV/JSON com os eventos (`HIT:*` e `BLK:*`).
* Com uma opção simples na UI de diagnóstico para rotular eventos como *Tiro Real* (`TP`) ou *Falso Disparo* (`FP`), é possível coletar dados reais de múltiplos celulares, treinar o modelo em Python (`scikit-learn` / `lightgbm` na pasta `test/`) e exportar os pesos diretamente para JS puro, rodando 100% offline.

### 2.2. Auto-Calibração Inteligente por Câmera e Ambiente
Conforme mapeado em `Regras/22_plano_otimizacao_mobile_fps_e_cameras.md`, cada celular possui ISP, Auto-Exposição (AE), Balanço de Branco (AWB) e piso de ruído diferentes.
* Um modelo leve de regressão/classificação pode analisar uma janela curta de inicialização (2–3 segundos de ambiente: ruído na zona clara, ruído na *Dark Zone*, FPS real, presença de `AE:AUTO`) e **definir automaticamente** os parâmetros base (`threshold`, `purity`, `darkZoneSensitivity`, tolerância de `isProportional`).
* Isso reduz ou elimina a necessidade de ajuste manual nos sliders a cada mudança de ambiente ou aparelho.

### 2.3. Automatização Fora do Loop de Vídeo
* **Identificação automática de alvo na calibração:** um modelo leve de detecção (ex.: ONNX Runtime Web / MediaPipe) executado **uma única vez** no momento da calibração para localizar o contorno/silhueta do alvo automaticamente, sem consumir FPS durante os tiros.
* **Operação mãos-livres (comandos de voz):** reconhecimento de voz leve para comandos como *"iniciar"*, *"recalibrar"* e *"próxima série"*, evitando que o atirador precise tocar no celular no tripé.
* **Análise automática de técnica e relatórios:** uso de IA no pós-treino para diagnosticar padrões de agrupamento (gatilhada, antecipação, fadiga entre séries, tempo de reação) e gerar recomendações no relatório (`edit/src/exam_pdf_report.js`).

---

## 3. Onde a IA **Não** Deve Ser Aplicada

* **CNN / YOLO rodando a cada frame para localizar o laser:** derrubaria o FPS no WebView Android (agravando os gargalos tratados no Plano 22) e causaria perda de pulsos curtos de 50 ms.
* **IA em nuvem para detecção em tempo real:** a latência de rede e a dependência de internet no estande inviabilizam o uso durante a série de disparos.

---

## 4. Roteiro Sugerido de Validação (Baixo Risco)

1. **Coleta e Rotulagem:** estender o log do `edit/src/laser_plotter.js` para registrar também um resumo espacial do pico (ex.: brilho central vs. anel vizinho 3×3 / 5×5) e rotular eventos `TP`/`FP` em 2 ou 3 celulares diferentes.
2. **Treinamento Offline (Python):** treinar uma árvore de decisão ou regressão logística simples em `test/` usando os CSVs exportados.
3. **Integração com Feature Flag:** embarcar o classificador em JS puro no `edit/src/workers/laser-worker.js` atrás de uma *feature flag* e validar com comparação A/B (taxa de falsos positivos vs. falsos negativos) antes de ativar por padrão.

---

## 5. Detalhamento das Prioridades 1 e 2

> Ordem de implementação recomendada: **Fase 0 (telemetria)** → **Prioridade 1 (Auto-Calibração)** → **Prioridade 2 (Filtro 2º Estágio)**. A Fase 0 alimenta ambas.

### 5.0. Fase 0 — Telemetria Comum (pré-requisito)

Estender o evento de telemetria já emitido pelo `laser-worker.js` (quando `telemetryEnabled`) e consumido pelo `laser_plotter.js`:

| Campo novo | Descrição | Custo |
|---|---|---|
| `peakR`, `peakG`, `peakB` | valor do pixel de pico | já disponível |
| `ring1Mean` | média do anel 3×3 (excluindo centro) | ~8 leituras |
| `ring2Mean` | média do anel 5×5 (excluindo 3×3) | ~16 leituras |
| `radialRatio` | `peakR / ring2Mean` (queda radial) | 1 divisão |
| `blobArea` | nº de pixels > 50% do pico no patch 9×9 | 81 leituras |
| `aspect` | razão largura/altura do blob | barato |
| `inDarkZone` | 0/1 | já disponível |
| `fpsReal`, `aeAutoMode` | contexto da câmera | já disponível |
| `label` | `TP` / `FP` / vazio (preenchido pela UI) | — |

* Cálculo **somente quando há candidato** (nunca no frame inteiro).
* UI de diagnóstico: após cada evento, botões **✔ Tiro** / **✖ Falso** (ou atalho: "toda detecção sem laser ligado = FP" — modo *gravação de ruído*).
* Export CSV/JSON inclui `deviceId` (modelo do aparelho via UA) para treinar por família de câmera.

---

### 5.1. Prioridade 1 — Auto-Calibração por Câmera e Ambiente

**Objetivo:** definir automaticamente `threshold`, `purity`, `darkZoneSensitivity`, `relativeShiftThreshold` e `adaptSpeed` ao iniciar (e ao pedir *Recalibrar*), sem o usuário mexer nos sliders.

#### 5.1.1. Fluxo
1. **Janela de amostragem (2–3 s, laser desligado):** usuário vê "Medindo ambiente… não dispare".
2. O worker recebe mensagem `type: 'calibrate-start'` e, por N frames, acumula **sem disparar**:
   * Por zona (clara / *Dark Zone*): média, desvio-padrão e **percentil 99,9** de `deltaR` e de pureza.
   * `globalShift` máximo (oscilação de AE/flicker de lâmpada 50/60 Hz).
   * FPS real e jitter de `frameTs`.
3. Ao fim, `type: 'calibrate-result'` com os parâmetros sugeridos.
4. *(Opcional, recomendado)* **Tiro de confirmação:** "Dispare 1 vez no alvo". Mede o `deltaR`/pureza real do laser e posiciona o `threshold` entre o ruído e o sinal.

#### 5.1.2. Regras (v1 — determinística, sem ML)
```text
threshold       = clamp(P99.9(deltaR_clara) + k1·σ, MIN_T, MAX_T)        k1 ≈ 3
darkZoneSens    = f(P99.9(deltaR_dark) / P99.9(deltaR_clara))
purity          = clamp(P99.9(pureza_ruído) + margem, MIN_P, MAX_P)
relShiftThresh  = max(globalShift_obs) · 1.5
adaptSpeed      = fpsReal < 20 ? lento : normal
Se tiro de confirmação: threshold = média_geom(ruído_P99.9, sinal_laser·0.6)
```
* Com `aeAutoMode` ativo, aumentar margem (k1 ≈ 4) devido às flutuações de exposição.

#### 5.1.3. v2 — Camada aprendida (opcional)
Com os CSVs da Fase 0 de vários aparelhos, treinar regressão (`scikit-learn`, em `test/`) que mapeia **estatísticas de ambiente → parâmetros ótimos** (aqueles que maximizaram TP e minimizaram FP). Exportar coeficientes como JSON e aplicar em JS puro.

#### 5.1.4. UX
* Sliders continuam visíveis em modo avançado, mostrando o valor **"Auto"** e permitindo override.
* Persistir perfil por `deviceId` + câmera em `localStorage`; próxima sessão parte dele e faz só uma checagem de 1 s.
* Aviso se o ambiente for inviável (ex.: ruído ≈ sinal do laser): "Luz muito forte/instável — reduza iluminação direta".

#### 5.1.5. Critérios de aceite
* 0 disparos falsos em 60 s de ambiente parado após calibrar, em 3 aparelhos.
* ≥ 98% dos tiros detectados sem ajuste manual.
* Nenhuma alteração de custo no loop de `detect` (calibração usa caminho separado).

---

### 5.2. Prioridade 2 — Filtro de Falsos Disparos em 2º Estágio

**Objetivo:** rejeitar candidatos que passaram pelo 1º estágio mas não têm assinatura de laser (reflexos, bordas de sombra, ruído ISO, flicker).

#### 5.2.1. Posição no pipeline
```text
frame → 1º estágio atual (threshold/purity/deltaR/darkZone) → candidato?
        └─ não → segue
        └─ sim → extrai features (5.0) → classify(features) → score
                   score ≥ τ → HIT
                   score <  τ → BLK:ML (logado no plotter)
```
* Executa no máximo 1–3 vezes por disparo → custo total desprezível (< 0,2 ms).
* Feature flag `ml2ndStageEnabled` (default **off**) + modo **shadow**: calcula o score e loga, mas não bloqueia — permite medir antes de ativar.

#### 5.2.2. v1 — Regras de forma (sem treino)
Bloquear se:
* `radialRatio < R_MIN` (sem queda radial → mancha difusa/reflexo amplo);
* `blobArea > A_MAX` (área grande demais para ponto de laser);
* `aspect > 2.5` (alongado → borda/linha de luz);
* `hitCount` alto com `deltaR` estável (fonte constante, não pulso).

Limiares iniciais estimados dos dados da Fase 0.

#### 5.2.3. v2 — Classificador treinado
* **Modelo:** árvore de decisão (profundidade ≤ 6) ou regressão logística; Random Forest pequeno (≤ 20 árvores) só se ganho for claro.
* **Treino:** `test/train_shot_classifier.py` lê CSVs rotulados, faz validação cruzada **agrupada por aparelho** (evita overfit a um celular).
* **Export:** script gera `edit/src/workers/shot_classifier.generated.js` (ifs aninhados ou vetor de pesos), sem dependências.
* **Métrica prioritária:** **recall de TP ≥ 99,5%** (perder tiro real é pior que deixar passar um falso); τ escolhido nesse ponto da curva.

#### 5.2.4. Validação
1. Modo shadow em sessões reais → comparar `BLK:ML` com rótulos.
2. A/B: taxa de FP/min e FN% com flag on vs off, ≥ 3 aparelhos, claro e escuro.
3. Ativar por padrão só se FP cair ≥ 50% sem aumento mensurável de FN.

#### 5.2.5. Riscos e mitigação
| Risco | Mitigação |
|---|---|
| Bloquear tiro real (FN) | shadow mode, τ conservador, recall como métrica principal |
| Overfit a 1 aparelho | dataset multi-device, CV agrupada |
| Laser fora de foco / longe (blob maior) | incluir distâncias variadas no dataset; features normalizadas pela resolução |
| Custo no worker | features só no candidato; medir com `workerPerfNowMs()` |

---

### 5.3. Arquivos Envolvidos
* `edit/src/workers/laser-worker.js` — features do patch, `calibrate-start/result`, chamada ao classificador.
* `edit/src/laser_plotter.js` — novos campos, rótulos TP/FP, export.
* UI de diagnóstico/calibração — tela "Medindo ambiente", botões de rótulo, valores "Auto".
* `test/` — scripts de análise e treino; `shot_classifier.generated.js` gerado.
