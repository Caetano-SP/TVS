# Plano de Formatação Visual para Desktop por Faixas de Pixels (TARGETS_VIRTU)

* **Data de Criação:** 2026-11-25
* **Escopo:** Adequação geométrica e visual do Front-end (`edit/src/index.html`, `edit/src/style.css`, `edit/src/ballistics_echarts.js`) para monitores Desktop e Notebooks (`1080px` a `2560px+`), dimensionando cada componente pelo orçamento real de pixels (largura $\times$ altura da viewport).
* **Conformidade Obrigatória:**
  - `Regras/00_diretrizes_e_fluxo.md` (edição restrita a `edit/src/`, sincronização posterior via `gerenciador_projeto.py` e log em `Regras/historico_alteracoes.md`);
  - `Regras/05_style_css.md` (paleta `MASTER_IPSC`, 4 abas dedicadas, layout Desktop `390px 1fr` a partir de `1080px` com navegação no `.site-header` e grade dedicada na aba `Ajustes`);
  - `Regras/06_regras_de_visual.md` (15 Regras Proibitivas: zero gradientes, `border-radius <= 4px`, zero fonte `Inter`, zero pílulas, zero glow/pulse, zero Bento Grid, zero `backdrop-filter`, `font-weight <= 700`, SVGs `stroke-width >= 2px`, sombras discretas `blur <= 12px` e zero emojis);
  - `Regras/07_performance_bigo_e_caching.md` (redimensionamento ECharts via `requestAnimationFrame` sem thrashing de layout).

---

## 1. Diagnóstico do Layout Desktop Atual (Por Pixels)

A inspeção do CSS atual (`edit/src/style.css`, linhas 1046–1109) mostra **4 gargalos de aproveitamento de pixels** em telas Desktop (`>= 1080px`):

1. **Subutilização Horizontal nas Abas 1 (`Câmera`) e 2 (`Alvo`):**
   - Embora `.main-layout` declare `grid-template-columns: 390px 1fr`, os cartões `#panel-camera.active-tab`, `#panel-target.active-tab` e `#panel-settings.active-tab` estão travados em `max-width: 780px; justify-self: center;`.
   - Em uma tela Full HD (`1920x1080`), mais de **58% da largura horizontal (`1140px`)** fica vazia nas laterais.
2. **Estouro Vertical da Viewport (`720px` a `900px` de altura útil) nas Abas `Câmera` e `Alvo`:**
   - Na **Aba `Alvo`**, o cabeçalho da rodada (`~96px`) + 4 KPIs (`~68px`) + canvas `600x800` (`520px x 693px`) + barra de botões (`~52px`) + paddings somam **`~965px` de altura**, ultrapassando a área útil de notebooks `1280x720`, `1366x768` e `1440x900` e obrigando o usuário a rolar a tela para clicar em `INICIAR RODADA` ou `NOVA RODADA`.
   - Na **Aba `Câmera`**, o visor `4:3` empilhado sobre a barra de zoom e os botões `TROCAR LENTE / RECALIBRAR` e `CALIBRAR MANUAL (4 PONTOS)` também ultrapassa `768px` de altura vertical.
3. **Empilhamento Excessivo na Aba 3 (`Estatísticas`):**
   - As duas tabelas (`HISTÓRICO DE RODADAS` e `HISTÓRICO DE DISPAROS`) e os painéis de gráficos ficam empilhados verticalmente em vez de aproveitar a coluna lateral de `390px` e a área expansível `1fr`.
4. **Falta de Escalonamento para Monitores Full HD (`>= 1440px`) e QHD (`>= 1920px`):**
   - `.main-layout` possui `max-width: 1440px` fixo e alturas de gráficos ECharts dimensionadas apenas para mobile (`220px` / `250px` / `320px`), subaproveitando telas widescreen.

---

## 2. Matriz de Formatação por Faixas de Pixels (Breakpoints)

| Faixa | Resolução Alvo (Largura) | Container `.main-layout` | Grade Principal | Orçamento Vertical do Visor / Alvo | Navegação |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **M1 — Mobile Compacto** | `<= 480px` | `100%` (`padding: 10px`) | 1 coluna (1 aba ativa) | `auto` (scroll natural mobile) | `.bottom-nav` fixa (`62px`, 4 colunas) |
| **M2 — Mobile / Tablet** | `481px – 1079px` | `100%` (`padding: 12px`) | 1 coluna (`>= 720px`: KPIs `4 col`, gráficos `2 col`) | `auto` | `.bottom-nav` fixa (`62px`, 4 colunas) |
| **D1 — Desktop HD / Notebook** | `1080px – 1439px` (ex.: `1280x720`, `1366x768`) | `max-width: 1380px` (`padding: 14px 16px`, `gap: 16px`) | **`390px 1fr`** | `max-height: calc(100vh - 124px)` (Zero scroll vertical na Câmera e no Alvo) | `.header-nav-desktop` no `.site-header` (`56px`) |
| **D2 — Desktop Full HD+** | `1440px – 1919px` (ex.: `1440x900`, `1920x1080`) | `max-width: 1640px` (`padding: 16px 24px`, `gap: 20px`) | **`390px 1fr`** | `max-height: calc(100vh - 132px)` | `.header-nav-desktop` no `.site-header` (`60px`) |
| **D3 — Desktop QHD / Wide** | `>= 1920px` (ex.: `1920x1080`, `2560x1440`) | `max-width: 1800px` (`padding: 20px 28px`, `gap: 24px`) | **`390px 1fr`** | `max-height: calc(100vh - 140px)` | `.header-nav-desktop` no `.site-header` (`60px`) |

---

## 3. Arquitetura Visual Desktop (`>= 1080px`) por Aba na Grade `390px 1fr`

Para cumprir estritamente `Regras/05_style_css.md` (*"Exibe layout em 2 colunas (`390px 1fr`) com navegação segmentada no `.site-header` superior, e grade dedicada quando na aba `Ajustes`"*), cada uma das 4 abas organiza seus blocos internos na proporção **`390px` (coluna de comando/telemetria à esquerda) + `1fr` (área visual principal à direita)**:

```mermaid
flowchart LR
  subgraph Header[".site-header (56px-60px fixo no topo)"]
    B["Marca + Subtítulo ArUco"]
    N[".header-nav-desktop: Câmera | Alvo | Estatísticas | Ajustes"]
    T["FPS Badge + Status Online"]
  end
  subgraph Grid[".main-layout — Grid Desktop 390px 1fr"]
    L["Coluna Esquerda (390px): Controles, KPIs, Telemetria e Ações"]
    R["Coluna Direita (1fr): Visor Câmera 4:3 / Alvo 600x800 / ECharts / Sliders"]
  end
```

### 3.1. Aba 1 — `Câmera` (`#panel-camera.active-tab` em `>= 1080px`)
* **Quando no Card de Permissão (`#camera-permission-gate`):**
  - Centralizado com largura técnica limpa (`max-width: 560px`), padding `28px 24px` e `#camera-error-banner` de alto contraste.
* **Quando com Câmera Ativa (`#camera-live-area` em grade `390px 1fr`):**
  - **Coluna Esquerda (`390px`):** Faixa de telemetria (`#camera-fps-val` + `#camera-aruco-state`), painel de Zoom Rápido (`1x`, `1.5x`, `2x`, `3x` + slider `#camera-zoom-slider`) e botões de comando empilhados com altura tática (`42px`): `TROCAR LENTE / RECALIBRAR` e `CALIBRAR MANUAL (4 PONTOS)`.
  - **Coluna Direita (`1fr`):** `.canvas-wrapper` (`aspect-ratio: 4 / 3`, `max-height: calc(100vh - 128px)`), garantindo que o vídeo ao vivo e as 4 miras ArUco ocupem o máximo de pixels sem cortar controles na parte inferior.

### 3.2. Aba 2 — `Alvo` (`#panel-target.active-tab` em `>= 1080px`)
* **Grade interna `390px 1fr` (Sem sobreposição sobre o canvas):**
  - **Coluna Esquerda (`390px` — Painel de Comando da Rodada):**
    1. `.round-header-strip`: Badge `RODADA N`, contadores `0 DISPAROS` / `Último: X,Y`, badge `#target-recognition-info` e barra `.target-toolbar-row` (`PERFIL`, checkbox `Zonas` e botão `RECONHECER ÁREA`);
    2. `.round-kpi-grid`: Grade `2x2` (`185px + 185px`) com `CRONÔMETRO`, `HIT FACTOR`, `PONTOS` e `ÚLTIMA ZONA` em fonte monoespaçada `22px`;
    3. `.round-actions-row`: Botões de ação imediata (`INICIAR RODADA` em destaque de largura total, seguido de `NOVA RODADA` e `LIMPAR` lado a lado), sempre visíveis sem rolagem.
  - **Coluna Direita (`1fr` — Visor do Alvo Retificado `600x800`):**
    1. `.target-canvas-box` ocupando toda a coluna direita com altura limitada à viewport (`max-height: calc(100vh - 128px)`), mantendo a proporção `3:4` exata (`600x800`) com furos de disparo e zonas nítidos.

### 3.3. Aba 3 — `Estatísticas` (`#panel-stats.active-tab` em `>= 1080px`)
* **Distribuição em 2 colunas (`390px 1fr`):**
  - **Coluna Esquerda (`390px`):**
    - `.stats-hero` (`DISPAROS NA RODADA ATUAL`) + `.stats-grid-4` em grade `2x2` (`SPLIT MÉDIO`, `ÚLTIMO IMPACTO`, `EXTREME SPREAD`, `MEAN RADIUS`);
    - Painel `MAPA DO ALVO, ZONAS RECONHECIDAS & MPI` (`#chart-target-map`, altura `360px` em Full HD).
  - **Coluna Direita (`1fr`):**
    - Linha superior (`.charts-duo-row` em `1fr 1fr`): `MEDIDOR HIT FACTOR` (`#chart-hf-gauge`, `230px–250px`) + `DISTRIBUIÇÃO POR ZONA` (`#chart-zones-bar`, `230px–250px`);
    - Linha intermediária (`1fr 1fr` em `>= 1440px` ou empilhada em `1080px–1439px`): `COMPARATIVO: RODADA ATUAL VS ANTERIOR` (`#chart-radar-compare`, `260px`) + `EVOLUÇÃO POR RODADA` (`#chart-rounds-evolution`, `260px`);
    - Linha inferior (`1fr 1fr`): Tabelas `HISTÓRICO DE RODADAS` e `HISTÓRICO DE DISPAROS` lado a lado (`max-height: 240px`) + botão `LIMPAR DISPAROS DA RODADA`.

### 3.4. Aba 4 — `Ajustes` (`#panel-settings.active-tab` em `>= 1080px`)
* **Grade dedicada `390px 1fr` dentro de `.ajustes-card`:**
  - **Coluna Esquerda (`390px` — Sensor & Interface):** Seletor `TAXA DE QUADROS (FPS)`, Seletor `RESOLUÇÃO DA CÂMERA` e switches `Espelhar Câmera Horizontalmente` + `Modo Escuro (Tema Noturno)`.
  - **Coluna Direita (`1fr` — Calibração Óptica do Laser):** Os 3 blocos de sliders (`SENSIBILIDADE DE BRILHO LASER`, `PUREZA DE COR DO LASER` e `SUBEXPOSIÇÃO DA CÂMERA`) distribuídos com leitura monoespaçada e espaçamento vertical uniforme.

---

## 4. Roteiro de Execução e Checklist

| Etapa | Descrição | Arquivos | Status |
| :---: | :--- | :--- | :---: |
| **1** | Especificação do plano visual Desktop por pixels em `Regras/12_plano_visual_desktop_por_pixels.md` | `Regras/12_plano_visual_desktop_por_pixels.md` | `[x]` |
| **2** | Reestruturação CSS Desktop (`1080px`, `1440px`, `1920px`) em grade `390px 1fr` para as 4 abas com orçamento de altura `calc(100vh - ...)` (zero scroll no Alvo/Câmera) | `edit/src/style.css`, `edit/src/index.html` | `[x]` |
| **3** | Ajuste responsivo de redimensionamento dos 5 gráficos ECharts (`resizeAllCharts`) e validação automatizada na suíte `test/test_frontend_diagnostics.py` (15 Regras Proibitivas + invariantes Desktop `390px 1fr`) | `edit/src/ballistics_echarts.js`, `test/test_frontend_diagnostics.py` | `[ ]` |
| **4** | Sincronização de produção (`gerenciador_projeto.py all`), execução da bateria completa de testes (`unittest`) e registro em `Regras/historico_alteracoes.md` | `backup/src/`, `data/`, `android_app/www/`, `Regras/historico_alteracoes.md` | `[ ]` |
