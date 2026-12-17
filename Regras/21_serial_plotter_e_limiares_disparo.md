# 21 — Serial Plotter e Limiares de Detecção de Disparo

Este documento detalha os dados exibidos no **Serial Plotter** (`edit/src/laser_plotter.js`) e os critérios exatos utilizados pelo worker de detecção (`edit/src/workers/laser-worker.js`) e pela aplicação principal (`edit/src/app.js`) para considerar ou bloquear um disparo de laser.

---

## 1. Arquitetura do Serial Plotter

- **Arquivo de renderização:** `edit/src/laser_plotter.js`
- **Fonte dos dados (telemetria):** `edit/src/workers/laser-worker.js`
- **Buffer:** Ring buffer pré-alocado de **240 frames** (~16 segundos a 15 FPS).
- **Exportação:** Suporta exportação em CSV e JSON com os campos `timestamp_ms, r, deltaR, deltaG, pureza, limiar, baselineState, eventType, eventReason`.

### O que é a ROI (Região de Interesse)
**ROI** (*Region of Interest* — Região de Interesse) é o retângulo delimitado dentro do frame da câmera (`startX` até `endX`, `startY` até `endY`) onde o sistema realmente procura o laser.
- Em vez de processar a imagem inteira da câmera (o que gastaria CPU desnecessária e capturaria reflexos fora do alvo), o worker analisa **apenas os pixels dentro da ROI**, pulando de 2 em 2 pixels (amostragem 2×2).
- Áreas marcadas em `excludeBoxes` (como marcadores ArUco ou zonas mascaradas dentro da ROI) são ignoradas tanto na detecção quanto no cálculo de média ambiente.

### Importante: o que está sendo plotado
As curvas **não representam a média do alvo inteiro**. A cada frame, o worker percorre a ROI (amostragem 2×2, ignorando `excludeBoxes`) e seleciona o **pixel de pico** — aquele que apresentou o maior salto temporal de vermelho (`peakDeltaR = r - prevR`). Os valores plotados no gráfico correspondem a esse pixel de pico.

---

## 2. Séries (Curvas) do Serial Plotter

| Série | Chave | Cor | Ativa por padrão | Definição técnica |
| :--- | :--- | :--- | :---: | :--- |
| **R (Vermelho)** | `r` | `#F66B79` (vermelho) | Sim | Valor absoluto do canal vermelho `r` (0–255) do pixel de pico no frame atual. |
| **deltaR** | `deltaR` | `#FCB859` (amarelo) | Sim | Salto temporal do vermelho em relação ao fundo adaptado: `r - prevR` (`bgBuffer`). |
| **Limiar** | `limiar` | `#56C6F6` (azul tracejado) | Não | Limiar dinâmico `redThresholdDynamic`. *Exceção:* quando o disparo ocorre pela regra `DARK`, o valor registrado naquele frame é `darkMinJumpDynamic`. |
| **Pureza** | `pureza` | `#D946EF` (roxo) | Não | Pureza cromática do vermelho: `min(r - g, r - b)`. Indica se o brilho é vermelho puro ou luz branca/amarelada. |
| **deltaG** | `deltaG` | `#6FC666` (verde) | Não | Salto temporal do canal verde: `g - prevG`. Usado para diagnosticar variação de luz ambiente/reflexo branco. |

---

## 3. Marcadores Verticais e Estados da Baseline

### Marcadores de Evento (Nome no Gráfico → Significado e Ação)
- **Linha verde sólida (`HIT:<REGRA>`)** — disparo confirmado e registrado:
  - `HIT:RED` (**Disparo Vermelho Padrão**) — pixel atingiu o limiar dinâmico de vermelho, salto temporal e pureza cromática sem proporcionalidade com verde/azul.
  - `HIT:SAT` (**Disparo Núcleo Saturado**) — núcleo super-brilhante (`r >= 235`) sobre papel branco claro, tolerando leve saturação de verde/azul à queima-roupa.
  - `HIT:DARK` (**Disparo Zona Escura**) — disparo detectado sobre área escura (`prevR < 135`, como o centro preto do alvo), exigindo coerência espacial (`>= 2 px` ou salto `1.45x`).
- **Linha vermelha tracejada (`BLK:<MOTIVO>`)** — candidato bloqueado antes de virar disparo:
  - `BLK:PROP` (**Bloqueio Luz Proporcional / Reflexo**) — canais R, G e B subiram juntos na mesma proporção (luz ambiente, flash ou reflexo branco).
  - `BLK:SHIFT` (**Bloqueio Salto Global de Iluminação**) — mudança global na ROI (brusca `>= 26`, moderada `>= 11` com `|shiftR - shiftG| < 12`, ou `hitCount > 1500` pixels).
  - `BLK:CONT` (**Bloqueio Luz Contínua**) — sinal mantido aceso por mais de **220 ms** (`CONTINUOUS_MAX_MS`), tratado como fonte contínua e absorvido pelo fundo.
  - `BLK:DARK_1PX` (**Bloqueio Ruído Isolado Zona Escura**) — apenas 1 pixel fraco na zona escura, sem coerência espacial.
  - `BLK:COOL` (**Bloqueio Cooldown / Mesmo Pulso**) — bloqueado internamente no worker por intervalo mínimo entre tiros ou continuação do mesmo pulso no mesmo ponto.
  - `BLK:REANCHOR` (**Reancoragem de Fundo**) — fundo sendo reinicializado/reancorado (primeiros frames ou transição brusca).
  - `BLK:IMU` (**Bloqueio Tremor IMU**) — bloqueio externo por movimento/micro-tremor da câmera detectado pelo sensor IMU (`app.js`).
  - `BLK:BURST_GUARD` (**Bloqueio Proteção de Rajada**) — bloqueio externo contra rajadas espúrias consecutivas (`app.js`).
  - `BLK:COOLDOWN` (**Bloqueio Cooldown Principal**) — bloqueio externo de cadência no fluxo principal (`app.js`).

### Estados da Baseline (`baselineState`)
- `TRACKING`: adaptação contínua normal do fundo (`bgBuffer`), média ambiente (`ambientMeanR/G/B`) e pisos de ruído (`noiseFloor*`).
- `FROZEN`: fundo congelado (por até **150 ms** após detecção ou enquanto `hitCount > 0`) para evitar que o laser seja absorvido como parte do fundo.
- `REANCHORING`: reancoragem imediata do fundo após inicialização, comando explícito ou salto global abrupto.

---

## 4. Qual é realmente o limiar para considerar um disparo?

A detecção não depende de um único número fixo. Um disparo é confirmado somente após passar por **3 etapas**:

### Etapa 1 — Cálculo dos Limiares Dinâmicos
A partir dos controles de sensibilidade (`threshold`, padrão `210`; `purity`, padrão `38`; `darkZoneSensitivity`, padrão `50`):

1. **Limiares base dos sliders:**
   - `redThresholdFromSlider = clamp(threshold - 25, 105, 230)` *(padrão 210 → `185`)*
   - `redMinJumpFromSlider = clamp((threshold - 120) * 0.16, 10, 24)` *(padrão 210 → `14.4`)*
   - `redPurityFromSlider = clamp(purity * 0.45, 6, 35)` *(padrão 38 → `17.1`)*
   - Zona escura (`sensNorm = clamp((darkZoneSensitivity - 50) / 50, -1, 1)`):
     - `darkMinJumpFromSlider = 22 - sensNorm * 5` *(padrão 50 → `22`)*
     - `darkPurityFromSlider = 14 - sensNorm * 3` *(padrão 50 → `14`)*
     - `darkMinRedDynamic = clamp(95 - sensNorm * 10, 78, 120)` *(padrão 50 → `95`)*

2. **Adaptação dinâmica contínua** (quando `continuousAdaptEnabled` está ativo e `ambientInitialized === true`):
   - `redThresholdDynamic = clamp(max(redThresholdFromSlider, ambientMeanR + 15), 105, 245)`
   - `redMinJumpDynamic = clamp(max(redMinJumpFromSlider, noiseFloorDeltaR * 2.2 + 6), 10, 48)`
   - `redPurityDynamic = clamp(max(redPurityFromSlider, noiseFloorPurity + 6), 8, 60)`
   - `darkMinJumpDynamic = clamp(max(darkMinJumpFromSlider, noiseFloorDarkDeltaR * 2.2 + 8), 16, 55)`
   - `darkPurityDynamic = clamp(max(darkPurityFromSlider, noiseFloorDarkPurity + 6), 11, 45)`

---

### Etapa 2 — Regras de Classificação por Pixel
O pixel precisa passar no *early-skip* (`r >= earlySkipMinRed` e `deltaR >= earlySkipMinJump`) e satisfazer **pelo menos uma** das 3 regras abaixo:

#### 1. Regra `RED` (Laser vermelho padrão)
- `r >= redThresholdDynamic` *(linha `Limiar` no plotter)*
- `deltaR >= redMinJumpDynamic`
- `r - g >= redPurityDynamic` (`redOverGreenDiff`)
- `r - b >= redPurityBlueDynamic` (`redPurityDynamic * 0.75`)
- `deltaR - deltaG >= 3`
- **Anti-proporcionalidade e dominância espectral:**
  - `!isProportional(deltaR, deltaG, 0.38)` e `!isProportional(deltaR, deltaB, 0.38)`
  - `deltaR > max(0, deltaG) * 1.30`
  - `deltaR > max(0, deltaB) * 1.20`

#### 2. Regra `DARK` (Zona escura — `darkZoneEnabled` ativo e `prevR < 135`)
- `r >= darkMinRedDynamic`
- `deltaR >= darkMinJumpDynamic`
- `r - g >= darkPurityDynamic` e `r - b >= darkPurityDynamic`
- `deltaR - deltaG >= 10` e `deltaR - deltaB >= 10`
- **Anti-proporcionalidade e dominância espectral:**
  - `!isProportional(deltaR, deltaG, 0.42)` e `!isProportional(deltaR, deltaB, 0.42)`
  - `deltaR > max(0, deltaG, deltaB) * 1.40`
- **Coerência espacial obrigatória** (quando só há pixels `DARK`, sem `RED` nem `SAT`):
  - `darkHitCount >= 2` **OU** `peakDarkDeltaR >= darkMinJumpDynamic * 1.45` (caso contrário, bloqueia como `DARK_1PX`).

#### 3. Regra `SAT` (Núcleo super-brilhante saturado sobre papel branco)
- `r >= 235`
- `deltaR >= 14`
- `r - g >= 14` e `r - b >= 16`
- `deltaR - deltaG >= 14` e `deltaR - deltaB >= 14`
- **Anti-proporcionalidade e dominância espectral:**
  - `!isProportional(deltaR, deltaG, 0.30)` e `!isProportional(deltaR, deltaB, 0.30)`
  - `deltaR > max(0, deltaG) * 1.25` e `deltaR > max(0, deltaB) * 1.25`

> **Como funciona `isProportional(a, b, tol)`:** retorna `true` se ambos os canais subirem juntos de forma que `min(a, b) / max(a, b) >= 1.0 - tol`. Quando `deltaR > 0` e `deltaG <= 0`, retorna `false` (indica ganho exclusivo de vermelho).

---

### Etapa 3 — Travações Globais, Temporais e Externas
Mesmo com pixels válidos (`1 <= hitCount <= 1500`), o disparo só é confirmado (`hit: true`) se:

1. **Sem salto global de luz (`SHIFT`):** `absGlobalShift < 26` (abrupto) e sem deslocamento moderado (`absGlobalShift >= 11` com `|meanShiftR - meanShiftG| < 12`).
2. **Sem luz contínua (`CONT`):** o pulso não está ativo continuamente há mais de `220 ms`.
3. **Regra de cadência e debounce (`shouldFire`):**
   - `effectiveCooldown = max(110 ms, cooldownMs)`
   - `minSpotDist = max(14 px, round(roiW * 0.045))`
   - `isSameSpotPulse = wasLaserActive && dist < minSpotDist && dt < 200 ms`
   - `isNewRapidDifferentSpot = dist >= minSpotDist && dt >= 120 ms`
   - **Dispara se:** `(dt >= effectiveCooldown && !isSameSpotPulse) || isNewRapidDifferentSpot`
   - Caso contrário, bloqueia como `COOL`.
4. **Filtros externos no app (`app.js`):** o evento ainda não pode estar bloqueado por `IMU`, `BURST_GUARD` ou `COOLDOWN`.

---

## 5. Processo Detalhado de Detecção e Bloqueio (Passo a Passo por Frame)

A cada frame recebido, o `laser-worker.js` executa o seguinte fluxo na ordem exata:

### Passo 1 — Inicialização ou Reancoragem (`REANCHORING`)
Se o buffer de fundo (`bgBuffer`) ainda não existe ou mudou de tamanho, ou se foi solicitado `reanchor`:
- O frame atual da ROI é copiado diretamente para `bgBuffer` e calcula-se a média inicial de cor ambiente (`ambientMeanR`, `ambientMeanG`, `ambientMeanB`).
- Nenhuma detecção ocorre nesse frame; o evento sai como `BLK:REANCHOR`.

### Passo 2 — Varredura dos Pixels da ROI e Subtração Temporal
Para cada pixel amostrado (2×2) dentro da ROI (fora de `excludeBoxes`):
1. Calcula-se a diferença temporal em relação ao fundo guardado (`bgBuffer`):
   - `deltaR = r - prevR` (quanto o vermelho subiu)
   - `deltaG = g - prevG` (quanto o verde subiu)
   - `deltaB = b - prevB` (quanto o azul subiu)
2. Calcula-se a pureza instantânea: `redOverGreenDiff = r - g` e `redOverBlueDiff = r - b`.
3. Atualiza-se o **pixel de pico** do frame (o que teve maior `deltaR`), que será enviado ao Serial Plotter.
4. **Filtro rápido (*Early-Skip*):** se `r < earlySkipMinRed` ou `deltaR < earlySkipMinJump`, o pixel é descartado na hora, alimenta as estatísticas de ruído do ambiente e é lentamente absorvido no `bgBuffer`.

### Passo 3 — Classificação do Pixel (Aceitação ou Rejeição Proporcional)
Se o pixel passou no filtro rápido, ele é testado nas 3 regras (`RED`, `DARK`, `SAT`):
- **Por que o filtro proporcional (`PROP`) bloqueia:** se o vermelho subiu, mas o verde ou o azul subiram junto na mesma proporção (ex.: `min(deltaR, deltaG) / max(deltaR, deltaG) >= 1 - tolerância`), o sistema entende que é **luz branca, reflexo ou mudança de exposição da câmera**, e não um laser vermelho. O pixel é rejeitado e incrementa `propRejectedCount`.
- Se o pixel passa em `RED`, `DARK` ou `SAT`, ele entra na soma ponderada para calcular o centroide `(camX, camY)` do disparo e incrementa `hitCount`.

### Passo 4 — Verificação de Salto Global de Iluminação (`SHIFT`)
Antes de confirmar qualquer disparo, o worker compara a média de brilho da ROI inteira no frame atual (`frameMeanR/G/B`) com a média ambiente adaptada (`ambientMeanR/G/B`):
- `absGlobalShift = max(|frameMeanR - ambientMeanR|, |frameMeanG - ambientMeanG|, |frameMeanB - ambientMeanB|)`
- **Salto Abrupto (`absGlobalShift >= 26` ou `hitCount > 1500` pixels):** significa que a luz do ambiente mudou de repente (ex.: lâmpada acesa, nuvem passando, câmera reajustando ganho/exposição). O sistema **reancora o fundo imediatamente** copiando o frame atual para `bgBuffer`, reseta o pulso e bloqueia como `BLK:SHIFT`.
- **Deslocamento Moderado (`absGlobalShift >= 11` e `|meanShiftR - meanShiftG| < 12`):** significa que o brilho geral da ROI subiu/desceu de forma uniforme (sem dominância vermelha). O sistema acelera a convergência do fundo (`alpha = 0.45`) para se adaptar rápido e bloqueia o frame como `BLK:SHIFT`.

### Passo 5 — Verificação de Luz Contínua (`CONT`)
Se houve pixels candidatos (`1 <= hitCount <= 1500`):
- Na primeira detecção, marca-se o tempo `drHighStart = tsNow`.
- Se o sinal continuar ativo por mais de **220 ms** (`tsNow - drHighStart > 220 ms`), o sistema conclui que **não é um pulso de laser**, e sim um ponto vermelho fixo/contínuo (ex.: laser deixado ligado ou LED).
- Ele ativa `continuousLight = true`, acelera a absorção do ponto para o fundo (`alpha = 0.45`) e bloqueia como `BLK:CONT` até o sinal desaparecer.

### Passo 6 — Coerência Espacial na Zona Escura (`DARK_1PX`)
Se todos os pixels detectados vieram apenas da regra `DARK` (nenhum `RED` nem `SAT`):
- O sistema exige **pelo menos 2 pixels** (`darkHitCount >= 2`) ou um salto muito forte (`peakDarkDeltaR >= darkMinJumpDynamic * 1.45`).
- Se houver apenas 1 pixel fraco, assume-se ruído isolado de sombra e bloqueia como `BLK:DARK_1PX`.

### Passo 7 — Cadência, Debounce e Confirmação (`COOL` vs `HIT`)
Com o centroide `(camX, camY)` calculado:
- Calcula-se o tempo desde o último disparo (`dt`) e a distância em pixels até o último disparo (`dist`).
- Se for continuação do mesmo pulso no mesmo lugar (`wasLaserActive && dist < minSpotDist && dt < 200 ms`) ou estiver dentro do `effectiveCooldown` (mínimo `110 ms`) sem ter mudado de ponto (`dist >= minSpotDist && dt >= 120 ms`), o worker bloqueia como `BLK:COOL`.
- Caso contrário, o disparo é **confirmado (`HIT:RED`, `HIT:SAT` ou `HIT:DARK`)**, o fundo é congelado por `150 ms` (`baselineFreezeUntil`) para não absorver o rastro do laser, e o evento vai para o `app.js`, onde ainda passa pelos bloqueios externos (`IMU`, `BURST_GUARD`, `COOLDOWN`).

---

## 6. Guia Rápido de Leitura no Serial Plotter

- **Disparo limpo (`HIT:RED`):** `R` cruza acima da linha tracejada `Limiar`, `deltaR` dá um pico agudo (acima de `redMinJumpDynamic`), enquanto `deltaG` permanece baixo.
- **Falso positivo de luz ambiente (`BLK:PROP`):** `R` e `deltaR` sobem, mas `deltaG` sobe quase na mesma proporção.
- **Laser mantido aceso (`BLK:CONT`):** `deltaR` permanece alto por mais de 220 ms; o sistema acelera a convergência do fundo (`alpha = 0.45`) para absorver a fonte contínua.
---

## 7. Dicionário Comentado e Traduzido das Variáveis de Detecção

| Variável (código) | Tradução / O que é | O que mede | O que faz | Como interfere na detecção |
| :--- | :--- | :--- | :--- | :--- |
| `redThresholdFromSlider` | **Limiar de Vermelho do Slider** | `clamp(threshold - 25, 105, 230)` | Define o piso mínimo de vermelho absoluto exigido pelo usuário | Quanto maior, mais difícil disparar em ambientes pouco iluminados ou com laser fraco |
| `redThresholdDynamic` | **Limiar Dinâmico de Vermelho** (`Limiar` no plotter) | `max(redThresholdFromSlider, ambientMeanR + 15)` | Sobe o corte de vermelho automaticamente quando o fundo é claro | Evita falsos positivos em papel branco muito iluminado |
| `redMinJumpFromSlider` | **Salto Mínimo de Vermelho do Slider** | `clamp((threshold - 120) * 0.16, 10, 24)` | Define quanto o canal R precisa subir em relação ao fundo (`bgBuffer`) | Filtra oscilações lentas de câmera/sensor |
| `redMinJumpDynamic` | **Salto Mínimo Dinâmico de Vermelho** | `max(redMinJumpFromSlider, noiseFloorDeltaR * 2.2 + 6)` | Ajusta o salto mínimo conforme o ruído temporal medido na ROI | Reduz ruído de câmera em ambientes escuros ou com compressão de vídeo |
| `redPurityFromSlider` | **Pureza de Vermelho do Slider** | `clamp(purity * 0.45, 6, 35)` | Define a diferença mínima entre vermelho e verde/azul | Quanto maior, mais exige laser vermelho puro |
| `redPurityDynamic` | **Pureza Dinâmica de Vermelho** | `max(redPurityFromSlider, noiseFloorPurity + 6)` | Adapta a exigência de pureza ao ruído cromático do ambiente | Impede que luz branca ou amarelada dispare como `RED` |
| `redPurityBlueDynamic` | **Pureza Dinâmica contra Azul** | `redPurityDynamic * 0.75` | Exige `r - b` mínimo (75% da pureza principal) | Bloqueia reflexos azulados/magenta de lâmpadas |
| `redOverGreenDiff` | **Diferença Vermelho sobre Verde** | `r - g` do pixel atual | Mede o quanto o vermelho supera o verde no pixel | Entra na validação de pureza e no peso do centroide (`deltaR + redOverGreenDiff`) |
| `redOverBlueDiff` | **Diferença Vermelho sobre Azul** | `r - b` do pixel atual | Mede o quanto o vermelho supera o azul no pixel | Entra na validação de pureza contra o canal azul |
| `darkMinRedDynamic` | **Vermelho Mínimo na Zona Escura** | `clamp(95 - sensNorm * 10, 78, 120)` | Define o `r` mínimo quando `prevR < 135` | Permite detectar laser no preto do alvo onde `r` não chega a 185+ |
| `darkMinJumpFromSlider` | **Salto Mínimo na Zona Escura (Slider)** | `22 - sensNorm * 5` | Salto temporal base exigido em pixels escuros | Controla sensibilidade na área preta via `darkZoneSensitivity` |
| `darkMinJumpDynamic` | **Salto Mínimo Dinâmico na Zona Escura** | `max(darkMinJumpFromSlider, noiseFloorDarkDeltaR * 2.2 + 8)` | Adapta o salto mínimo ao ruído específico das áreas escuras | Evita ruído granular de sombra virar `HIT:DARK` |
| `darkPurityFromSlider` | **Pureza na Zona Escura (Slider)** | `14 - sensNorm * 3` | Diferença mínima `r - g` e `r - b` base em pixels escuros | Garante que o brilho na zona escura seja vermelho |
| `darkPurityDynamic` | **Pureza Dinâmica na Zona Escura** | `max(darkPurityFromSlider, noiseFloorDarkPurity + 6)` | Adapta a pureza mínima ao ruído cromático das sombras | Bloqueia ruído colorido em áreas pretas |
| `earlySkipMinRed` | **Vermelho Mínimo de Descarte Rápido** | `darkOn ? min(90, darkMinRedDynamic) : redThresholdDynamic` | Descarta pixels escuros sem potencial logo no início do loop | Otimiza performance sem perder candidatos válidos |
| `earlySkipMinJump` | **Salto Mínimo de Descarte Rápido** | `min(10, redMinJumpDynamic)` | Descarta pixels sem variação temporal relevante | Pula cálculo pesado de proporcionalidade na maior parte do frame |
