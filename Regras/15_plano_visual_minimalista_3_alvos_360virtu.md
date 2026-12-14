# Plano de Redesign e Nova Identidade Visual (Alta Fidelidade `nickelfox-v1.0.0`) com Foco nos 3 Alvos `TargetIdentifier-master` (360Virtu)

* **Data de Revisão:** 2026-12-08
* **Base Visual Oficial:** `lib/nickelfox-v1.0.0` (transpilado para HTML5/CSS3/Vanilla JS 100% offline, Zero-Build e Zero-GC, adaptado às 15 Regras Proibitivas de `Regras/06_regras_de_visual.md`).
* **Decisões Alinhadas para o Redesign:**
  1. **Tema Inicial & Paleta:** **Dark Nativo Nickelfox por padrão** (`#171821` canvas + `#21222D` cartões + `#A9DFD8` verde-menta luminoso + acentos suaves âmbar `#FCB859`, ciano `#56C6F6`, coral `#F66B79` e verde `#6FC666` nos KPIs e chips, mantendo opção de Modo Claro).
  2. **Estrutura de Navegação (Shell):** **Sem Sidebar lateral** — navegação concentrada exclusivamente no **cabeçalho horizontal superior** no Desktop (com nova identidade visual e botões estilo `NavItem.tsx` em `#A9DFD8`) e barra inferior de 4 colunas no Mobile.
  3. **Linguagem de Componentes:** **Alta fidelidade aos componentes do `nickelfox-v1.0.0`** — superfícies `#21222D` sem bordas pesadas (`Paper.tsx`), sub-cards KPI recuados em `#171821` com ícone colorido (`SaleCard.tsx`), títulos *Title Case* em branco + subtítulo suave (`TodaysSales.tsx`), *chips* translúcidos `12%` (`Chip.tsx`), barras de progresso finas nas tabelas (`ProductItemRow.tsx`) e gráficos ECharts fiéis a `EarningsChart.tsx`, `LevelChart.tsx` e `CustomerFulfillment.tsx`.
* **Foco Funcional:** Operação dedicada aos **3 alvos oficiais** de `lib/TargetIdentifier-master` (`Alvo Olímpico`, `Alvo 4 Cores` e `Alvo Silhueta SAT`).
* **Regra de Governança:** Nenhuma alteração nos arquivos de código (`edit/src/` ou `test/`) será executada antes da aprovação explícita deste novo plano pelo usuário.

---

## 1. Por Que a Versão Anterior Teve Pouca Diferença Visual (Diagnóstico)

1. **Abertura em Tema Claro (`#F8F8F8` / `#FFFFFF`):** O template `lib/nickelfox-v1.0.0` tem toda a sua identidade construída sobre contraste escuro profundo (`stone[900] = #171821` e `grey[900] = #21222D`). Como o app continuava iniciando no tema claro off-white sem a classe `dark-mode`, a percepção visual permaneceu quase idêntica à interface branca/cinza anterior.
2. **Perda da Cor Primária Luminosa (`teal[100] = #A9DFD8`) e dos Acentos Semânticos:** Em `nickelfox-v1.0.0/src/theme/palette.ts`, `primary.main` é o verde-menta luminoso **`#A9DFD8`** combinado aos acentos pastel dos cards e chips (`#FCB859`, `#56C6F6`, `#F66B79`, `#6FC666`). A versão anterior substituiu tudo por cinzas neutros e um verde-escuro (`#008572`), apagando o contraste característico do Nickelfox.
3. **Geometria Interna Industrial em Vez dos Componentes Nickelfox:** Os cartões mantiveram bordas cinzas contínuas de `1px`, rótulos pequenos em `CAIXA ALTA` (`11px`) e caixas chapadas, em vez da anatomia real do Nickelfox:
   - `Paper` `#21222D` limpo (sem borda pesada) sobre fundo `#171821`;
   - Títulos *Title Case* em branco (`20px–24px`, peso `600`) acompanhados de subtítulo em `#87888C`;
   - Sub-cards KPI recuados em `#171821` (`SaleCard.tsx`) alinhados à esquerda com ícone colorido no topo, métrica grande em `#FFFFFF` e legenda de status colorida;
   - `Chip` translúcido (`alpha(color, 0.12)` + borda fina `1px`) e barras horizontais de progresso nas tabelas (`ProductItemRow.tsx`).

---

## 2. Nova Identidade Visual (`360Virtu · Target Studio`) e Tokens `nickelfox-v1.0.0`

### 2.1. Nova Marca e Cabeçalho Horizontal Superior (Sem Sidebar Lateral)
* **Novo Lockup de Marca (`.header-brand`):**
  - **Emblema Exclusivo 360Virtu:** Container quadrado `36x36px` (`border-radius: 4px`, fundo translúcido `rgba(169, 223, 216, 0.12)`, borda `1px solid rgba(169, 223, 216, 0.32)`) com ícone SVG geométrico (`stroke-width="2.2"`, cor `#A9DFD8`) combinando retículo óptico central e cantoneiras ArUco.
  - **Wordmark & Assinatura:** Título **`360Virtu`** em *Title Case* (`18px`, `font-weight: 700`, `#FFFFFF`, `letter-spacing: -0.01em`) acompanhado de chip `Target Studio` (`#A9DFD8`) e subtítulo `Estação Balística Óptica · ArUco 5x5` (`12px`, `#87888C`).
* **Navegação Horizontal Estilo `NavItem.tsx` no Cabeçalho (`.header-nav-desktop`):**
  - Sem Sidebar lateral: o `.site-header` (`height: 68px` no Desktop, fundo `#171821` integrado ao canvas com linha inferior sutil `1px solid rgba(255, 255, 255, 0.06)`) centraliza os 4 módulos com **ícone SVG (`stroke-width="2"`) + rótulo *Title Case***:
    1. `Câmera`
    2. `Alvo`
    3. `Estatísticas`
    4. `Ajustes`
  - **Item Ativo Assinatura Nickelfox:** Fundo sólido em **verde-menta `#A9DFD8`** (`primary.main`) com texto e ícone em **`#171821`** (`stone[900]`), `border-radius: 4px` (exatamente como o estado ativo de `Sidebar/NavItem.tsx`). Itens inativos em `#87888C` com hover suave em `#21222D` e texto `#FFFFFF`.
* **Cluster Direito de Telemetria em Chips Translúcidos (`Chip.tsx`) + Botão Rápido de Tema:**
  - `#badge-fps`: Chip translúcido ciano (`color: #56C6F6`, `background: rgba(86, 198, 246, 0.12)`, `border: 1px solid rgba(86, 198, 246, 0.30)`).
  - `.header-status` (`#status-dot` + `#badge-status`): Chip translúcido dinâmico — âmbar (`#FCB859`) enquanto aguarda/busca e verde-menta/verde (`#A9DFD8` / `#6FC666`) com câmera online ou alvo travado (`#status-dot` quadrado `8x8px` com `border-radius: 2px`).
  - `#btn-theme-quick`: Botão compacto (`36x36px`, `border-radius: 4px`, superfície `#21222D`) com ícone SVG Sol/Lua (`stroke-width="2"`) sincronizado bidirecionalmente com `#darkModeToggle` da aba `Ajustes`.

### 2.2. Paleta Completa Fiel a `nickelfox-v1.0.0/src/theme/colors.ts` & `palette.ts`
O documento HTML iniciará nativamente com `<body class="dark-mode">` (`<meta name="theme-color" content="#171821" />`) e `#darkModeToggle` marcado (`checked`), mantendo o Modo Claro acessível a 1 clique:

| Token CSS | Dark Nativo Nickelfox (Padrão Inicial) | Modo Claro Opcional (Off-White Limpo) | Origem em `nickelfox/colors.ts` |
| :--- | :--- | :--- | :--- |
| `--bg-body` | **`#171821`** | `#F4F5F9` | `stone[900]` (`background.default`) |
| `--bg-card` | **`#21222D`** | `#FFFFFF` | `grey[900]` (`background.paper`) |
| `--bg-well` | **`#171821`** | `#F8F8FC` | `stone[900]` (sub-card recuado `SaleCard.tsx`) |
| `--bg-surface` | **`#1D1E26`** | `#EFEFF6` | `grey.A100` / `stone[800]` (inputs `FilledInput`) |
| `--bg-track` | **`#2B2B36`** | `#E2E3EE` | `grey[800]` (trilhas `EarningsChart` / `LevelChart`) |
| `--text-strong` | **`#FFFFFF`** | `#171821` | `common.white` (títulos `h4` e valores KPI) |
| `--text-main` | **`#E8E8E8`** | `#2B2B36` | `stone[200]` (`text.secondary`) |
| `--text-muted` | **`#87888C`** | `#6D6D7A` | `stone[600]` (`text.primary` / subtítulos) |
| `--table-divider` | **`rgba(255, 255, 255, 0.06)`** | `rgba(23, 24, 33, 0.08)` | `alpha(common.white, 0.06)` (`TableCell.tsx`) |
| `--border-subtle` | **`rgba(255, 255, 255, 0.05)`** | `#E4E5EF` | Borda discreta de superfície `Paper` |
| **`--accent-cta` (Primária)** | **`#A9DFD8`** (hover `#73CABE`, texto `#171821`) | `#008572` (hover `#007662`, texto `#FFFFFF`) | **`teal[100]` (`primary.main`) / `teal[200]`** |
| `--accent-amber` | **`#FCB859`** (`rgba(252,184,89,0.12)`) | `#D97706` (`rgba(217,119,6,0.10)`) | `yellowOrange[300]` (`warning.main`) |
| `--accent-cyan` | **`#56C6F6`** (`rgba(86,198,246,0.12)`) | `#0284C7` (`rgba(2,132,199,0.10)`) | `bluishCyan[300..500]` (`info.main`) |
| `--accent-coral` | **`#F66B79`** (`rgba(246,107,121,0.12)`) | `#E11D48` (`rgba(225,29,72,0.10)`) | `pinkishRed[300]` (`error.light`) |
| `--accent-green` | **`#6FC666`** (`rgba(111,198,102,0.12)`) | `#15803D` (`rgba(21,128,61,0.10)`) | `green[300..600]` (`success`) |

---

## 3. Anatomia dos Componentes Nickelfox Aplicada às 4 Abas

```mermaid
flowchart TB
  subgraph TopShell["Cabeçalho Horizontal Nickelfox (#171821, sem Sidebar)"]
    B["Marca 360Virtu + Emblema #A9DFD8"]
    N["4 Botões c/ Ícone + Title Case (Ativo: fundo #A9DFD8 / texto #171821)"]
    T["Chips Translúcidos 12% (FPS Ciano + Status Âmbar/Menta) + Toggle Tema"]
  end

  subgraph PaperCards["Superfícies Paper (#21222D sem bordas pesadas, grade Desktop 390px 1fr)"]
    C1["Aba Câmera: Card Permissão / Controles FilledInput + Visor #171821 c/ Mira #A9DFD8"]
    C2["Aba Alvo: 4 Sub-Cards SaleCard (#171821 c/ ícone colorido) + Rotina 4 Cores + Canvas Escuro"]
    C3["Aba Estatísticas: Hero Earnings (#A9DFD8) + 5 ECharts Nickelfox + Tabelas TopProducts c/ Barra & Chip"]
    C4["Aba Ajustes: Painéis #171821 recuados + Sliders #A9DFD8 + Auto-Calibração Ambiente 1s"]
  end

  TopShell --> PaperCards
```

### 3.1. Superfícies `Paper` & Cabeçalhos *Title Case* (`TodaysSales.tsx`)
* **Cartões Principais (`.card`):** Fundo `--bg-card` (`#21222D`), `border: 1px solid var(--border-subtle)` (imperceptível, substituindo as bordas cinzas duras), `border-radius: 4px`, `box-shadow: none`, `padding: 24px`.
* **Cabeçalhos Internos (`.card-header-clean`, `.chart-panel-header`, `.shots-history-header`):**
  - Substituímos os antigos títulos pequenos em CAIXA ALTA por **títulos *Title Case* em `#FFFFFF` (`18px–22px`, `font-weight: 600`) + subtítulo descritivo abaixo em `#87888C` (`12px–13px`, `font-weight: 500`)**, acompanhados à direita por `.tag-flat` convertido no legítimo **`Chip` translúcido Nickelfox** (`background: rgba(169, 223, 216, 0.12)`, `border: 1px solid rgba(169, 223, 216, 0.28)`, `color: #A9DFD8`, `border-radius: 4px`).

### 3.2. Sub-Cards KPI Recuados Estilo `SaleCard.tsx` (Abas `Alvo` e `Estatísticas`)
* Tanto os 4 indicadores da rodada (`.round-kpi-box`: *Cronômetro*, *Hit Factor*, *Pontos*, *Última Zona*) quanto os 4 indicadores técnicos (`.stat-box`: *Split Médio*, *Último Impacto*, *Extreme Spread*, *Mean Radius*) adotam o desenho de `SaleCard.tsx`:
  - Fundo recuado `--bg-well` (`#171821`) dentro do cartão `#21222D`, `padding: 14px 16px`, alinhamento à esquerda (`text-align: left`), `border-radius: 4px`.
  - **Badge de Ícone Superior (`28x28px`, `border-radius: 4px`):** Ícone SVG geométrico (`stroke-width="2"`) com cor semântica dedicada:
    - *Cronômetro / Split Médio:* Âmbar `#FCB859` (`rgba(252, 184, 89, 0.12)`);
    - *Hit Factor / Último Impacto:* Verde-Menta `#A9DFD8` (`rgba(169, 223, 216, 0.12)`);
    - *Pontos / Extreme Spread:* Verde `#6FC666` / Ciano `#56C6F6`;
    - *Última Zona / Mean Radius:* Ciano `#56C6F6` / Coral suave `#F66B79`.
  - **Hierarquia:** Valor principal em `#FFFFFF` (`22px–26px`, `font-weight: 700`, `tabular-nums`), rótulo *Title Case* em `#E8E8E8` (`12px–13px`, `font-weight: 500`) e sub-linha contextual em `#87888C` / cor de destaque.
* **Card Hero de Disparos (`.stats-hero` inspirado em `Earnings.tsx`):**
  - Fundo `#171821`, alinhado à esquerda, título `Disparos na Rodada` em `#FFFFFF`, subtítulo `Volume acumulado na série ativa` em `#87888C`, e o número `#stat-total-shots` em destaque **`#A9DFD8` (`36px`, `font-weight: 700`)**.

### 3.3. Controles `FilledInput`, Botões `Button.tsx` e Visores Ópticos (`Câmera` e `Alvo`)
* **Inputs e Seletores (`.select-clean`, `.select-compact`):** Fundo `#171821`, borda `1px solid #2C2D33` (hover/focus `#A9DFD8`), texto `#FFFFFF`, *Title Case* limpo, `border-radius: 4px`.
* **Botões (`.btn`):**
  - **Primário (`.btn-primary-action`):** Fundo `#A9DFD8`, texto `#171821`, `font-weight: 600`, `border-radius: 4px`, hover `#73CABE`.
  - **Secundário (`.btn-secondary-action`):** Superfície `#2B2B36` (`grey[800]`), borda `1px solid rgba(255,255,255,0.06)`, texto `#E8E8E8`, hover `#363746` com texto `#FFFFFF`.
  - **Parada / Atenção (`.btn-danger-action`):** Estilo translúcido coral Nickelfox (`background: rgba(246, 107, 121, 0.16)`, `border: 1px solid #F66B79`, `color: #F66B79`).
* **Visor do Alvo (`drawFallbackTarget` em `edit/src/app.js`):**
  - Atualizado para renderizar o `Alvo Olímpico` inicial em tema escuro integrado ao Nickelfox quando `body.dark-mode` estiver ativo (fundo `#171821`, folha técnica `#21222D`, anéis externos sutis `#3A3B47`, zona central `X/10` destacada em `#A9DFD8` e marcadores ArUco 5x5 nítidos), evitando um retângulo branco destoante no centro da tela escura.

### 3.4. Tabelas Estilo `TopProducts.tsx` (`Chip` Translúcido + Barra de Progresso)
* **Cabeçalho da Tabela (`.shots-table th`):** *Title Case* (`#`, `Alvo`, `Tiros`, `Precisão`, `Tempo`, `HF` / `#`, `Zona`, `Pts`, `Split`, `Tempo`, `Coord`), cor `#87888C`, `font-weight: 500`, sem `uppercase`, linha inferior `1px solid rgba(255, 255, 255, 0.06)`.
* **Células com Barra de Progresso e `Chip` (`ProductItemRow.tsx`):**
  - No **Histórico de Rodadas** (`renderRoundsHistoryTable` em `ballistics_echarts.js`): incluímos uma barra de progresso horizontal plana (`height: 4px`, trilha `#2B2B36`, preenchimento `#A9DFD8`, `border-radius: 2px`) representando `accuracyPct` ao lado de um **`Chip` translúcido outlined** para o `Hit Factor` (`rgba(169, 223, 216, 0.12)`, borda `#A9DFD8`, texto `#A9DFD8`, `border-radius: 4px`).
  - No **Histórico de Disparos** (`renderShotsTable` em `app.js`): `.zone-chip` passa a usar o padrão `Chip.tsx` (`alpha(color, 0.14)` + borda `1px solid color` + texto luminoso, `border-radius: 4px`).

### 3.5. Os 5 Gráficos Apache ECharts Fiéis ao `nickelfox-v1.0.0` (100% Sem Gradientes)
1. **`#chart-hf-gauge` (`EarningsChart.tsx`):** Arco semicircular `180° -> 0°` plano (`roundCap: false`, largura `26px`), trilha `#2B2B36` (`grey[800]`), barra ativa em `#A9DFD8` (`teal[100]`), sem `axisTick`/`splitLine`, com número hero em `#FFFFFF` (`28px`, `font-weight: 700`) ancorado na base do arco.
2. **`#chart-zones-bar` (`LevelChart.tsx` + `Level.tsx`):** Colunas verticais (`barWidth: 20`, `borderRadius: 4`) com fundo de trilha `#2B2B36` (`showBackground: true`, `backgroundStyle: { color: '#2B2B36', borderRadius: 4 }`), preenchidas em `#A9DFD8` (ou nas 4 cores semânticas quando `CORES_360` estiver ativo), eixo X com linha única `rgba(255,255,255,0.06)` e legenda inferior dividida por traço vertical sutil.
3. **`#chart-radar-compare` (`CustomerFulfillment.tsx`):** Polígono `Rodada Atual` em `#A9DFD8` (`areaStyle` flat `rgba(169, 223, 216, 0.16)`) vs `Rodada Anterior` em `#FCB859` (`areaStyle` flat `rgba(252, 184, 89, 0.12)`), traço `2px` e pontos `circle` `5px`.
4. **`#chart-rounds-evolution` (`VisitorInsightsChart.tsx` / `CustomerFulfillmentChart.tsx` adaptado):** Curvas lineares limpas (`width: 2`, `symbol: 'circle'`, `symbolSize: 5`) comparando `Hit Factor` (`#A9DFD8` com `areaStyle` **100% flat** `rgba(169, 223, 216, 0.12)` — zero `LinearGradient`) e `Tempo` (`#FCB859`), tooltips escuros `#171821` com borda `#2C2D33`.
5. **`#chart-target-map`:** Fundo `#171821`, geometria vetorial fiel ao alvo ativo (`OLIMPICO_360`, `CORES_360` ou `SILHUETA_360`) em linhas técnicas `#4D4D59`/`#A9DFD8`, disparos numerados e centroide MPI em `#FCB859`.

---

## 4. Conformidade Estrita com as 15 Regras Proibitivas e os 3 Alvos `TargetIdentifier-master`

### 4.1. Blindagem das 15 Regras Proibitivas (`Regras/06_regras_de_visual.md`)
* **Zero Gradientes (`#1` e `#11`):** Os `echarts.graphic.LinearGradient` originais de `CustomerFulfillmentChart.tsx` e `VisitorInsightsChart.tsx` são substituídos por preenchimentos planos translúcidos (`rgba(169, 223, 216, 0.12)`).
* **Raio Máximo `4px` (`#2` e `#4`):** Todos os cartões, sub-cards, botões, inputs, chips, indicadores quadrados (`.status-dot`, `.color-swatch-sq`) e barras ECharts respeitam estritamente `0px` a `4px` em `px` (zero `50%` ou `borderRadius > 4`).
* **Zero Fonte `Inter` e Zero Peso `800/900` (`#3` e `#8`):** Pilha offline `'Plus Jakarta Sans', 'DM Sans', 'IBM Plex Sans', 'Segoe UI', system-ui, sans-serif` + monoespaçada tabular, com pesos restritos a `400..700`.
* **Zero Bento Grid, Glow, Vidro Fosco, Emojis ou Sombras Pesadas (`#5`, `#6`, `#7`, `#10`, `#14`):** `box-shadow: none`, zero `@keyframes`, zero `backdrop-filter`, ícones SVG com `stroke-width >= 2px` e 1 aba ativa por vez na grade Desktop `390px 1fr` (`1080px`, `1440px`, `1920px`).

### 4.2. Preservação Integral dos 3 Alvos Principais (`lib/TargetIdentifier-master`)
* **Dicionário Prioritário `DICT_5X5_250`:** Mantido como padrão em `ArUcoUniversalDetector` para lock imediato dos 3 alvos físicos (`[5,8,7,6]` Olímpico, `[1,4,3,2]` 4 Cores, `[9,12,11,10]` Silhueta SAT).
* **Seletor Enxuto Exclusivo:** Apenas `AUTO`, `OLIMPICO_360` (padrão inicial), `CORES_360` (com faixa `#four-colors-banner` reestilizada em chips Nickelfox e áudio offline `.wav` para a rotina de 24 tiros) e `SILHUETA_360`, mantendo paridade matemática com as **31 máscaras PNG** e a **Auto-Calibração Óptica do Ambiente (`1s`)**.

---

## 5. Roteiro de Execução (Aguardando Aprovação do Plano)

| Etapa | Escopo | Arquivos Afetados |
| :---: | :--- | :--- |
| **Etapa 1** | **Nova Identidade Visual & Shell Horizontal Nickelfox (HTML + CSS):** Ativação do Dark Nativo Nickelfox por padrão (`<body class="dark-mode">`, `#171821` / `#21222D` / `#A9DFD8`), novo emblema e wordmark `360Virtu · Target Studio`, navegação superior horizontal com ícone + *Title Case* e item ativo `#A9DFD8` (sem Sidebar), botão rápido de tema na Topbar, superfícies `Paper` sem bordas pesadas, sub-cards `SaleCard` (`#171821`) com ícones semânticos, inputs `FilledInput` e chips translúcidos `12%` preservando os breakpoints `M1`, `M2`, `D1`, `D2`, `D3` (`390px 1fr`). | `edit/src/index.html`, `edit/src/style.css` |
| **Etapa 2** | **Gráficos ECharts, Tabelas `TopProducts` e Canvas Inicial Escuro (JS):** Reestilização dos 5 gráficos Apache ECharts segundo `EarningsChart.tsx`, `LevelChart.tsx` e `CustomerFulfillment.tsx` (flat, sem gradientes, paleta `#A9DFD8` / `#FCB859` / `#2B2B36`), inclusão de barra de progresso plana + `Chip` translúcido nas tabelas de rodadas/disparos, sincronização do botão rápido de tema com `#darkModeToggle` e atualização de `drawFallbackTarget()` para o visual escuro Nickelfox nos 3 alvos 360Virtu. | `edit/src/ballistics_echarts.js`, `edit/src/app.js` |
| **Etapa 3** | **Validação Automatizada & Sincronização de Produção:** Atualização das asserções de tokens do Plano 15 em `test/test_frontend_diagnostics.py` (validando dark padrão `#171821`/`#21222D`/`#A9DFD8`, 15 Regras Proibitivas, 0 IDs órfãos, grade `390px 1fr` e 3 alvos `DICT_5X5_250`), execução completa das suítes de testes (`test_frontend_diagnostics.py`, `test_aruco_universal.py`, `test_agrupamento.py`), execução de `gerenciador_projeto.py all` (`backup/src/`, `data/*.gz`, `data/*.br`, `android_app/www/`) e registro em `Regras/historico_alteracoes.md`. | `test/test_frontend_diagnostics.py`, `backup/src/`, `data/`, `android_app/www/`, `Regras/historico_alteracoes.md` |
