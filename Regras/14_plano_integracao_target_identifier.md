# Plano de Integração do Acervo e Algoritmos `TargetIdentifier-master` (360Virtu) no `TARGETS_VIRTU`

* **Data de Criação:** 2026-11-26
* **Escopo:** Integração dos 3 modelos de alvos oficiais 360Virtu (`Alvo Olímpico`, `Alvo 4 Cores` e `Alvo Silhueta SAT`), extração vetorial das 31 máscaras PNG de pontuação (`lib/TargetIdentifier-master/masks/`), implementação do modo de treino tático `"Rotina 4 Cores"` com comandos sonoros (`Cores_routine.py`) e adição de Auto-Calibração Óptica do Ambiente (`calibration.py`).
* **Regra de Governança:** Nenhuma alteração nos arquivos de código (`edit/src/` ou `test/`) será executada antes da validação e aprovação explícita deste plano pelo usuário.
* **Conformidade Obrigatória:**
  - `Regras/00_diretrizes_e_fluxo.md` (edição restrita a `edit/`, sincronização posterior via `edit/tools/gerenciador_projeto.py` para `backup/src/` e `data/*.gz`, e registro em `Regras/historico_alteracoes.md`);
  - `Regras/05_style_css.md` e `Regras/06_regras_de_visual.md` (15 Regras Proibitivas: paleta `MASTER_IPSC`, zero gradientes, `border-radius <= 4px`, zero fonte `Inter`, zero pílulas, zero glow/pulse, zero Bento Grid, zero `backdrop-filter`, `font-weight <= 700`, SVGs `stroke-width >= 2px` e zero emojis);
  - `Regras/07_performance_bigo_e_caching.md` (avaliação geométrica de impacto em $O(1)$ com buffers/vetores pré-calculados, zero alocação de imagens PNG pesadas no loop de renderização);
  - `Regras/12_plano_visual_desktop_por_pixels.md` (preservação rigorosa do orçamento vertical de pixels nas 4 abas e grade Desktop `390px 1fr`).

---

## 1. Visão Geral da Arquitetura de Integração

```mermaid
flowchart TD
  subgraph Lib["Acervo Legado: lib/TargetIdentifier-master"]
    M["31 Máscaras PNG (masks/Alvo_olimpico, Alvo_4_cores, Alvo_silhueta)"]
    A["Quartetos ArUco DICT_5X5_250 (targetModels.py)"]
    C["Sorteio e Áudio 4 Cores (Cores_routine.py + *.wav)"]
    I["Calibração de Ruído Luminoso (calibration.py)"]
  end

  subgraph Passo1["Passo 1: Alvos 360Virtu + Zonas Extraídas das Máscaras"]
    U["edit/src/lib/aruco_universal.js (KNOWN_TARGETS_5X5)"]
    B["edit/src/ballistics_echarts.js (Perfis OLIMPICO_360, CORES_360, SILHUETA_360)"]
  end

  subgraph Passo2["Passo 2: Modo Treino 'Rotina 4 Cores' (24 Disparos)"]
    R["Máquina de Estados 4 Cores (6 pares x 2 tiros por cor)"]
    S["Sintetizador de Voz PT-BR / Áudio Offline + Validação de Cor"]
  end

  subgraph Passo3["Passo 3: Auto-Calibração de Laser + Suíte de Testes"]
    L["edit/src/app.js (Auto-Calibração de Ambiente em 1s na Aba Ajustes)"]
    T["test/test_aruco_universal.py & test/test_agrupamento.py"]
  end

  A --> U
  M --> B
  C --> R
  R --> S
  I --> L
  U --> T
  B --> T
```

---

## 2. Detalhamento Técnico dos 3 Passos

### Passo 1 — Reconhecimento Automático dos 3 Alvos 360Virtu (`DICT_5X5_250`) e Extração Vetorial das 31 Máscaras (`masks/`)

#### 1.1. Mapeamento dos Quartetos ArUco `DICT_5X5_250`
No código original (`lib/TargetIdentifier-master/targetModels.py` e `calibration.py`), os alvos físicos impressos da 360Virtu utilizam o dicionário **`DICT_5X5_250`** com os seguintes IDs nos 4 cantos `[TL, TR, BR, BL]`:

| Modelo 360Virtu | Arquivo de Referência em `lib/` | Dicionário ArUco | IDs `[TL, TR, BR, BL]` | Perfil de Pontuação |
| :--- | :--- | :---: | :---: | :--- |
| **360VIRTU 4 CORES** | `aruco_4_cores.jpg` | `DICT_5X5_250` | **`[1, 4, 3, 2]`** | `CORES_360` (4 quadrantes: `Y`, `G`, `R`, `B` com anéis `5, 4, 3`) |
| **360VIRTU OLÍMPICO** | `aruco_olimpico.jpg` | `DICT_5X5_250` | **`[5, 8, 7, 6]`** | `OLIMPICO_360` (11 zonas concêntricas: `X(10)` e `10` até `1`) |
| **360VIRTU SILHUETA SAT** | `aruco_silhueta.jpg` | `DICT_5X5_250` | **`[9, 12, 11, 10]`** | `SILHUETA_360` (Cabeça `5, 4, 3` e Corpo `5, 4, 3, 2, 1`) |

* **Ação em `edit/src/lib/aruco_universal.js`:**
  - Expandir `KNOWN_TARGETS` (ou adicionar `KNOWN_TARGETS_5X5`) dentro de `ArUcoUniversalDetector.identifyTargetCorners()` para verificar também quando `dictName.startsWith("DICT_5X5")`.
  - Manter a compatibilidade integral com a homografia canônica `600x800`, levando em conta o `bordersize` dos marcadores nas imagens originais para que o recorte retificado alinhe perfeitamente com as máscaras de `masks/`.

#### 1.2. Extração Matemática das 31 Máscaras PNG para Geometria `600x800` Zero-RAM
* **Por que extrair para vetores/geometria em vez de carregar 31 PNGs no navegador?**
  - Carregar 31 imagens PNG em `canvas` no cliente consumiria ~15 MB de RAM extra e quebraria a diretriz de complexidade espacial $O(1)$ (`Regras/07_performance_bigo_e_caching.md`).
  - As máscaras em `lib/TargetIdentifier-master/masks/` são formas geométricas bem definidas:
    1. **`Alvo_olimpico` (`mask0` a `mask10`):** Círculos concêntricos centrados na folha. Extrairemos via script Python (usando `cv2.findContours` e `cv2.minEnclosingCircle` sobre as máscaras redimensionadas para `600x800`) o centro $(cx, cy)$ e os 11 raios exatos em pixels para `OLIMPICO_360_RINGS` (`X/10, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1`).
    2. **`Alvo_4_cores` (`mask0..2` para `_y`, `_g`, `_r`, `_b`):** 4 conjuntos circulares/elípticos distribuídos nos 4 quadrantes (Amarelo, Verde, Vermelho e Azul), cada um com 3 anéis de pontuação (`5`, `4`, `3`). Extrairemos os 4 centros $(cx_c, cy_c)$ e os 3 raios de cada cor na escala `600x800`.
    3. **`Alvo_silhueta` (`head_mask0..2` e `body_mask0..4`):** 3 zonas de cabeça (`5, 4, 3` pontos) e 5 zonas de corpo (`5, 4, 3, 2, 1` pontos). Extrairemos os polígonos simplificados (`cv2.approxPolyDP`) na escala `600x800` para avaliação instantânea via `pointInPolygon(x, y)`.

* **Ação em `edit/src/ballistics_echarts.js` e `edit/src/index.html`:**
  - Adicionar os 3 novos perfis no `<select id="target-profile-select">` da Aba 2 (`Alvo`):
    - `OLIMPICO_360` — `360VIRTU OLÍMPICO (10..1)`
    - `CORES_360` — `360VIRTU 4 CORES (Y/G/R/B)`
    - `SILHUETA_360` — `360VIRTU SILHUETA SAT (5..1)`
  - Atualizar `mapArucoModelToProfile()`, `evaluateShotZone()`, `drawTargetZonesOverlay()` e os gráficos ECharts da Aba 3 (`#chart-target-map` e `#chart-zones-bar`) para desenhar e pontuar fielmente cada um dos 3 novos alvos.

---

### Passo 2 — Implementação do Modo Tático `"Rotina 4 Cores"` (`Cores_routine.py` + Comando Sonoro)

#### 2.1. Lógica Original do Treino 4 Cores (`lib/TargetIdentifier-master/Cores_routine.py`)
No sistema legado da 360Virtu, quando o alvo **`4 Cores`** está selecionado:
1. O treino possui **24 disparos** divididos em **6 séries de 4 tiros** (2 cores sorteadas por série $\times$ 2 disparos obrigatórios em cada cor).
2. O gerador (`create_routine()`) sorteia uma fila balanceada onde cada uma das 4 cores (`r` = Vermelho, `g` = Verde, `b` = Azul, `y` = Amarelo) é chamada 3 vezes ao longo das 6 séries, garantindo que um par nunca repita a mesma cor consecutivamente.
3. No início de cada série:
   - O detector de laser entra em espera enquanto o sistema anuncia em voz alta a **1ª Cor** e, após `900 ms`, anuncia a **2ª Cor**;
   - Em seguida, o laser é liberado para os 4 disparos daquela série (`[cor1, cor1, cor2, cor2]`);
   - Para cada disparo, `verify_coordinates()` retorna `(points, hitColor)`. Se `hitColor === expectedColor`, o atirador ganha os pontos do anel (`5`, `4` ou `3`); se acertar a cor errada ou fora, recebe `0` pontos;
   - Ao completar os 4 disparos da série, o sistema aguarda `500 ms` e anuncia o próximo par de cores até completar os 24 disparos.

#### 2.2. Adaptação Web-First 100% Offline para o `TARGETS_VIRTU`
* **Áudio e Voz Offline:**
  - Copiar os áudios originais enxutos (`Amarelo.wav`, `Azul.wav`, `Verde.wav`, `Vermelho.wav`) para `edit/src/assets/audio/` (ou sintetizar via `window.speechSynthesis` em `pt-BR` com fallback para os arquivos `.wav` servidos pelo backend), garantindo reprodução imediata no PC e no celular sem bloquear a thread principal.
* **Interface Tática na Aba 2 (`Alvo`) — Zero Poluição Visual:**
  - Quando o perfil `CORES_360` (`360VIRTU 4 CORES`) estiver ativo, exibir uma faixa compacta de comando da rotina (seguindo estritamente `border-radius <= 4px`, sem gradientes e sem emojis):
    - Indicador de Comando Atual: ex. `SEQUÊNCIA: 1º [VERMELHO x2] -> 2º [AZUL x2] (TIRO 1/24)`
    - Ao clicar em `INICIAR RODADA` com o perfil `CORES_360`, a rodada executa automaticamente o fluxo das 6 séries de cores com validação de cor por disparo (`Zona: R5`, `G4`, `Y3` ou `ERR` quando acertar cor trocada).

---

### Passo 3 — Auto-Calibração Óptica do Ambiente (`calibration.py`) e Suíte de Testes Automatizados

#### 3.1. Botão `"AUTO-CALIBRAR AMBIENTE"` na Aba 4 (`Ajustes`)
Inspirado no algoritmo `intensity_calibration()` de `lib/TargetIdentifier-master/calibration.py` (linhas 188–335):
* **Como funcionará no `edit/src/app.js`:**
  1. Na Aba 4 (`Ajustes`), na coluna direita (`Calibração Óptica do Laser`), adicionaremos o botão tático **`AUTO-CALIBRAR AMBIENTE (1s)`** logo abaixo dos 3 sliders (`Sensibilidade de Brilho`, `Pureza de Cor` e `Subexposição`).
  2. Ao ser acionado com a câmera ativa (sem disparar o laser):
     - O sistema amostra os quadros da ROI do alvo durante `~800 ms` (12 a 25 frames);
     - Mede o pico de brilho no canal vermelho ($\max R$) e o pico de diferença cromática ($\max(R - G)$ e $\max(R - B)$) causados pela iluminação ambiente sobre o papel;
     - Calcula automaticamente o menor `threshold` seguro ($\text{pico\_ambiente} + 15$, limitado à faixa `[165, 248]`) e a `colorPurity` ideal, atualizando os sliders e o `state` para máxima sensibilidade ao laser sem disparos fantasmas.

#### 3.2. Validação Automatizada na Pasta `test/`
Para comprovar matematicamente a integração sem regressões:
1. **`test/test_aruco_universal.py`:**
   - Adicionar testes carregando diretamente as 3 imagens reais de `lib/TargetIdentifier-master/` (`aruco_olimpico.jpg`, `aruco_4_cores.jpg`, `aruco_silhueta.jpg`), validando que o motor JS `ArUcoUniversalDetector` detecta os 4 marcadores `DICT_5X5_250` e retorna os modelos `"360VIRTU OLIMPICO"`, `"360VIRTU 4 CORES"` e `"360VIRTU SILHUETA"`.
2. **`test/test_agrupamento.py` e `test/test_frontend_diagnostics.py`:**
   - Validar a pontuação exata dos 3 novos perfis comparando coordenadas de teste contra as máscaras originais de `lib/TargetIdentifier-master/masks/`;
   - Validar a máquina de estados da `"Rotina 4 Cores"` (24 tiros, pontuação cheia na cor certa e `0` na cor trocada);
   - Garantir que todas as 15 Regras Proibitivas de UI (`Regras/06_regras_de_visual.md`) e o layout Desktop `390px 1fr` continuam 100% aprovados.

---

## 3. Resumo dos Arquivos que Serão Criados ou Modificados (Após Sua Validação)

| Passo | Arquivo | Tipo de Ação |
| :---: | :--- | :--- |
| **Documentação** | `Regras/14_plano_integracao_target_identifier.md` | **Criado agora** (este documento de plano para sua validação) |
| **Passo 1** | `edit/src/lib/aruco_universal.js` | Reconhecimento automático dos quartetos `DICT_5X5_250`: `[1,4,3,2]`, `[5,8,7,6]` e `[9,12,11,10]` |
| **Passo 1** | `edit/src/ballistics_echarts.js` | Geometrias `600x800` extraídas das 31 máscaras PNG (`OLIMPICO_360`, `CORES_360`, `SILHUETA_360`), overlay de zonas e gráficos ECharts |
| **Passo 1 & 2** | `edit/src/index.html` e `edit/src/style.css` | Inclusão das 3 opções no seletor de perfil, barra de status da Rotina 4 Cores na Aba Alvo e botão `AUTO-CALIBRAR AMBIENTE` na Aba Ajustes |
| **Passo 2** | `edit/src/ballistics_echarts.js` (e áudios em `edit/src/assets/audio/`) | Máquina de estados da `"Rotina 4 Cores"` (6 séries $\times$ 2 cores $\times$ 2 tiros = 24 tiros) + anúncio sonoro das cores e validação de quadrante |
| **Passo 3** | `edit/src/app.js` | Rotina `autoCalibrateLaserEnvironment()` medindo ruído óptico por 800ms + margem de segurança `+15` |
| **Passo 3** | `test/test_aruco_universal.py`, `test/test_agrupamento.py`, `test/test_frontend_diagnostics.py` | Testes automatizados contra os arquivos reais de `lib/TargetIdentifier-master/` |
| **Publicação** | `backup/src/`, `data/*.gz`, `Regras/historico_alteracoes.md` | Sincronização via `edit/tools/gerenciador_projeto.py` e log de alterações |

---

## 4. Checklist de Execução

- [x] **Passo 1:** Integrar detecção ArUco `DICT_5X5_250` dos 3 alvos 360Virtu e extrair geometria exata das 31 máscaras de `masks/` para `ballistics_echarts.js`.
- [x] **Passo 2:** Implementar o modo de treino `"Rotina 4 Cores"` com sorteio balanceado de 24 tiros, comando sonoro e validação da cor atingida.
- [x] **Passo 3:** Implementar o botão `"AUTO-CALIBRAR AMBIENTE"` na Aba Ajustes, rodar a bateria de testes contra as imagens de `lib/TargetIdentifier-master` e sincronizar `backup/` e `data/`.
