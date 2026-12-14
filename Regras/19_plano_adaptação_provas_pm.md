# Plano 19 — Adaptação às Regras Oficiais de Prova de Porte (Cartilha PF) + Treino Livre, Substituição de Métricas (Fim do Hit Factor) e Exportação/Compartilhamento via PDF

* **Data de Criação / Revisão:** 2026-12-11
* **Documento de Referência Oficial:** `lib/cartilha-de-armamento-e-tiro.pdf` (a partir da página 18 — *Regulamento para Aplicação dos Testes de Capacidade Técnica para o Manuseio de Arma de Fogo*, padrão ANP/DGP/PF e SAT/ANP).
* **Base Visual & Arquitetural:** `360Virtu · Target Studio` (Tema Escuro Nickelfox `#171821` / `#21222D` / `#A9DFD8`, 100% offline, Zero-Build Vanilla JS, compatível com Desktop/Mobile Web e Android Capacitor, respeitando integralmente as 15 Regras Proibitivas de `Regras/06_regras_de_visual.md`).
* **Status:** **Aguardando validação final do usuário após ajustes de escopo.**
* **Regra de Governança:** Nenhuma alteração nos arquivos de código (`edit/src/`, `edit/tools/` ou `test/`) será executada antes da validação explícita deste plano revisado pelo usuário.

### Decisões de Escopo Confirmadas pelo Usuário
1. **Modalidades Enxutas (Apenas Porte + Treino Livre):** O seletor conterá exclusivamente **Porte · Defesa Pessoal**, **Porte · Funcional Condicionado** e **Treino Livre / Precisão** (removidas as modalidades de *Posse/Aquisição* e *Arma Longa Raiada*).
2. **Sem Prova Teórica:** Nenhum campo ou fluxo de prova teórica será incluído; foco **100% na prova prática de tiro e na visualização clara do desempenho do treino**.
3. **Biblioteca PDF Offline Confirmada:** Aprovada a inclusão de `edit/src/lib/jspdf.umd.min.js` (~90 KB comprimido) para geração 100% offline de relatórios PDF vetoriais com imagens dos alvos e gráficos.

> **Solicitação Original do Usuário:**
> *"Em `/home/adm360virtu/Arduino/TARGETS_VIRTU/lib` foi inserido o arquivo de nome `cartilha-de-armamento-e-tiro.pdf` onde nele a partir da página de 18, estão como é feito a prova pra porte, onde fazem justamente com os 3 alvos que estão. quero adaptar as regras. contagem de métricas que sejam importantes. e por final compartilhamento dos dados da prova via pdf. neste caso . hit factor e outros métricas iram ser substituidas com oq melhor se adequa a prova."*

---

## 1. Análise da Cartilha Oficial vs. Estado Atual do `TARGETS_VIRTU`

A leitura integral de `lib/cartilha-de-armamento-e-tiro.pdf` (páginas 18 a 26) revela aderência direta aos alvos físicos já calibrados via ArUco 5x5 no sistema, evidenciando lacunas críticas de regra e métricas que hoje ainda seguem a lógica esportiva de IPSC (*Hit Factor*):

### 1.1. Mapeamento dos 3 Alvos Existentes para a Prova de Porte e Treino Livre

| Perfil Atual (`edit/src`) | Alvo na Cartilha Oficial (Págs. 19–24) | Papel no Novo Motor |
| :--- | :--- | :--- |
| **`SILHUETA_360`** (`5..1`, cabeça `C5..C3` e corpo `T5..T1`) | **Silhueta Humanoide (padrão ANP/DGP/PF)** — zonas decrescentes de `5` a `0` pontos. | **Parte I da Prova de Porte** (Defesa Pessoal e Funcional Condicionado: 10 tiros a 5m + 10 tiros a 7m) e disponível no **Treino Livre**. |
| **`CORES_360`** (4 quadrantes `Y/G/R/B`, anéis `5/4/3`) | **Alvo Fogo Central Multicolorido (padrão SAT/ANP, 46×64cm)** — 4 cores distintas, zonas `5`, `4`, `3` e `0` fora. | **Parte II da Prova de Porte** (Defesa Pessoal `10s/série` e Funcional Condicionado `8s/série`, 6 séries × 4 tiros) e disponível no **Treino Livre**. |
| **`OLIMPICO_360`** (anéis `X/10..1`) | **Alvo de Precisão / Treino Complementar** (mantido no conjunto dos 3 alvos do sistema). | **Treino Livre / Precisão**, operando com **Aproveitamento (%)**, média por disparo e visualização de desempenho no lugar de Hit Factor. |

> [!NOTE]
> **Nota Técnica sobre Arma Curta Alma Lisa (Seção 2.2.2, pág. 21):** Essa variação específica usa **3 alvos silhueta posicionados lateralmente lado a lado ao mesmo tempo** (acertos nos alvos 1 e 3, reprovação se perfurar o alvo 2). Como o sistema calibra uma folha/alvo por câmera via 4 marcadores ArUco, essa variação permanece fora deste escopo.

### 1.2. Diagnóstico das Lacunas no Código Atual (`ballistics_echarts.js` e `index.html`)

1. **Penalidade incorreta no Alvo 4 Cores (`ballistics_echarts.js` L1213):**
   - **Hoje:** Acertar cor errada apenas atribui `points = 0` (`zone = 'ERR'`).
   - **Regra Oficial (Págs. 20 e 22):** Desconto de **`-5` pontos** para cada tiro que acerte **cor diferente da comandada** e **`-5` pontos** para cada tiro efetuado **após o apito do término do tempo** (`10s` em Defesa Pessoal ou `8s` em Funcional Condicionado). Se errar completamente o alvo (fora das 4 cores — `M`), vale **`0` pontos sem penalidade de `-5`**.
2. **Ausência de Cronômetro Regressivo / Tempo Limite (Par Time) com Apito:**
   - **Hoje:** O cronômetro sobe indefinidamente (`0.0s -> ∞`) até o usuário clicar em `STOP` ou completar 24 tiros.
   - **Regra Oficial:** Cada série tem limite rígido (`20s` para 5 tiros ou `40s` para 10 tiros na Silhueta; `10s` ou `8s` por série de 4 tiros no 4 Cores), com **apito sonoro de encerramento** e detecção automática de disparo pós-tempo.
3. **Ausência de Prova Multi-Etapa (Parte I 5m + Parte I 7m + Parte II 4 Cores):**
   - **Hoje:** Cada rodada é isolada e independente.
   - **Regra Oficial:** Na Parte I (Silhueta), o candidato precisa obter **no mínimo 60% (30 de 50 pontos) EM CADA DISTÂNCIA (5m e 7m separadamente)** — tirar 45 a 5m e 25 a 7m reprova. No Porte completo, precisa ser aprovado tanto na Parte I quanto na Parte II (`>= 72/120` pts = `60%`).
4. **Métricas centradas em IPSC (`Hit Factor`) em toda a UI:**
   - `#round-hf`, `#chart-hf-gauge` (*Medidor Hit Factor*), coluna `HF` no histórico, eixo `HF` na evolução e eixo `Hit Factor` no radar não refletem o desempenho exigido pela prova nem a leitura intuitiva do treino.
5. **Ausência de Recursos Regulamentares & Exportação PDF:**
   - Faltam modo daltônico (números `1` a `4` no 4 Cores), registro de **Incidente de Tiro (pane)**, registro de **Infração de Segurança / Disparo Acidental (eliminação)** e geração/compartilhamento do **Relatório de Desempenho em PDF**.

---

## 2. Arquitetura do Novo Motor de Provas (Porte + Treino Livre)

```mermaid
flowchart TB
  subgraph Config["1. Seleção de Modalidade (Enxuta)"]
    M1["Porte · Defesa Pessoal (Silhueta 5m+7m + 4 Cores 10s)"]
    M2["Porte · Funcional Condicionado (Silhueta 5m+7m + 4 Cores 8s)"]
    M3["Treino Livre / Precisão (Olímpico, Silhueta ou 4 Cores)"]
  end

  subgraph Engine["2. Motor de Regras & Cronômetro Regressivo"]
    E1["Controle de Etapas e Séries (5m 2x5t ou 1x10t -> 7m -> 4 Cores 6x4t)"]
    E2["Timer Regressivo (Par Time) + Apito Sonoro de Início/Fim"]
    E3["Avaliador Oficial: Pontuação Bruta - Penalidades (-5 Cor Errada / -5 Pós-Tempo)"]
    E4["Eventos Especiais: Modo Daltônico (1..4), Pane/Incidente, Eliminação Segurança"]
  end

  subgraph Metrics["3. Métricas de Desempenho (Sem Hit Factor)"]
    K1["Aproveitamento (%) com Linha de Corte 60%"]
    K2["Veredito: APTO / INAPTO / ELIMINADO (e referência >= 60% no Treino Livre)"]
    K3["Pontuação Líquida vs Máxima + Penalidades + Margem de Tempo + Média pts/tiro + Split Médio"]
  end

  subgraph Export["4. Relatório & Compartilhamento PDF (100% Offline via jsPDF)"]
    P1["Modal de Identificação Opcional (Atirador/Candidato, Arma/Calibre, Instrutor)"]
    P2["Geração PDF Vetorial A4 + Snapshot Canvas Alvo + Gráficos ECharts"]
    P3["Web Share API (WhatsApp/Drive/E-mail no Mobile) + Download Direto no Desktop"]
  end

  Config --> Engine --> Metrics --> Export
```

### 2.1. Tabela Enxuta de Modalidades e Parâmetros Regulamentares

| ID da Modalidade | Nome na Interface | Etapas / Alvos | Disparos | Tempo Limite | Regra de Penalidade | Critério de Aprovação / Meta |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `PORTE_DEFESA` | **Porte · Defesa Pessoal** | **1.** Silhueta 5m<br>**2.** Silhueta 7m<br>**3.** 4 Cores 7m | 10 (2×5 ou 1×10)<br>10 (2×5 ou 1×10)<br>24 (6×4, 2/cor) | 20s/5t ou 40s/10t<br>20s/5t ou 40s/10t<br>**10s / série** | Silhueta: alerta/marcação pós-tempo<br>4 Cores: **-5** cor errada, **-5** pós-tempo, **0** fora do alvo | `>= 30/50 (60%)` a 5m **E**<br>`>= 30/50 (60%)` a 7m **E**<br>`>= 72/120 (60%)` no 4 Cores |
| `PORTE_FUNCIONAL` | **Porte · Funcional Condicionado** | **1.** Silhueta 5m<br>**2.** Silhueta 7m<br>**3.** 4 Cores 7m | 10 (2×5 ou 1×10)<br>10 (2×5 ou 1×10)<br>24 (6×4, 2/cor) | 20s/5t ou 40s/10t<br>20s/5t ou 40s/10t<br>**8s / série** | Idem Defesa Pessoal | `>= 30/50 (60%)` a 5m **E**<br>`>= 30/50 (60%)` a 7m **E**<br>`>= 72/120 (60%)` no 4 Cores |
| `TREINO_LIVRE` | **Treino Livre / Precisão** | Olímpico, Silhueta ou 4 Cores | Livre | Livre (cronômetro progressivo) | Sem penalidade automática (exceto rotina 4 cores se ativada no alvo 4 Cores) | Referência visual de `>= 60%` de aproveitamento |

### 2.2. Regras Operacionais Específicas da Cartilha

1. **Opção de Divisão na Silhueta (5m e 7m):**
   - A cartilha permite **2 séries de 5 tiros em 20s** OU **1 série de 10 tiros em 40s**. Na configuração da etapa de Silhueta haverá o toggle rápido `2×5 tiros (20s)` (padrão) / `1×10 tiros (40s)`.
2. **Fluxo da Rotina 4 Cores (Parte II) com Timer por Série:**
   - A cada uma das 6 séries: o sistema anuncia as 2 cores (áudio PT-BR offline `.wav` ou números `1..4` no **Modo Daltônico**), libera o disparo com bipe de início e inicia a contagem regressiva de **10.0s** (Defesa Pessoal) ou **8.0s** (Funcional Condicionado).
   - Ao atingir `0.0s`, toca o **apito/bipe longo de término** (`playShotTimerBeep(950, 450)`). O sistema mantém uma janela curta de captura pós-apito (ex.: `2.5s` ou até avançar a série) para registrar eventual **tiro após o apito** e aplicar automaticamente **`-5 pontos` (`PÓS-TEMPO`)**.
   - Se acertar cor diferente da comandada: registra `zone = 'ERR'`, **`points = -5`**, `penaltyReason = 'COR_ERRADA'`, preservando `actualZone` para exibição na tabela e no PDF.
   - Se errar completamente o alvo (fora das 4 cores): registra `zone = 'M'`, **`points = 0`**, `penaltyReason = null` (conforme observação da pág. 20: *"perderá aquele tiro, sem sofrer penalidade"*).
   - **Transparência de Pontuação:** `grossPoints` (pontos brutos positivos), `penaltyPoints` (soma dos descontos `-5`) e `netPoints = Math.max(0, grossPoints - penaltyPoints)` exibidos claramente na interface e no PDF.
3. **Modo Daltônico (Acessibilidade — Pág. 20):**
   - Toggle na configuração da prova: exibe números grandes **`1`, `2`, `3`, `4`** sobre os quadrantes do canvas (`1=Amarelo`, `2=Verde`, `3=Vermelho`, `4=Azul`) e anuncia os comandos por número (`"Um"`, `"Dois"`, `"Três"`, `"Quatro"`).
4. **Incidente de Tiro (Pane de Arma/Munição — Pág. 20/22):**
   - Botão discreto **`Registrar Pane`** durante a série: pausa o cronômetro da série atual sem reprovar o atirador e permite **repetir apenas os disparos faltantes** daquela série, no mesmo tempo e cores correspondentes, registrando a ocorrência no histórico e no PDF.
5. **Infração de Segurança / Disparo Acidental (Eliminação — Pág. 19/20):**
   - Botão **`Infração / Eliminar`** (com confirmação): encerra imediatamente a prova com status **`ELIMINADO`** e registra o motivo no relatório PDF.

---

## 3. Substituição do `Hit Factor` pelas Métricas de Desempenho (Prova e Treino)

Todas as referências a **Hit Factor** na interface serão substituídas por métricas que traduzem diretamente o desempenho prático do atirador:

### 3.1. Painel KPI da Aba Alvo (4 sub-cards `SaleCard`)

| Posição | Antes (IPSC) | Depois (Prova de Porte / Treino Livre) | Detalhe Visual / Cor |
| :---: | :--- | :--- | :--- |
| **1** | `Cronômetro` (`0.0s`) | **Tempo da Série** (Regressivo `10.0s -> 0.0s` / `8.0s -> 0.0s` / `20s` / `40s` no Porte; progressivo no Treino Livre) | Âmbar `#FCB859` (fica coral `#F66B79` nos últimos `2s` ou se estourar o tempo) |
| **2** | ~~`Hit Factor` (`0.00`)~~ | **Aproveitamento (%)** (`0.0%` — sub-linha `Meta: >= 60%`) | Menta `#A9DFD8` / Verde `#6FC666` se `>= 60%`; Coral `#F66B79` se `< 60%` |
| **3** | `Pontos` (`0`) | **Pontuação** (`36 / 50` ou `84 / 120`, sub-linha com penalidades ex. `-5 pts` se houver) | Verde `#6FC666` (sub-linha coral se houver penalidade) |
| **4** | `Última Zona` (`-`) | **Status / Última Zona** (Ex.: `T5 (+5)`, `ERR (-5)`, `PÓS (-5)` + chip compacto `APTO`/`INAPTO`) | Ciano `#56C6F6` / Coral `#F66B79` em penalidade |

### 3.2. Painel de Estatísticas e Adaptação dos 6 Gráficos Apache ECharts (Foco em Visualização de Desempenho)

| Elemento / Gráfico | Antes (IPSC) | Depois (Desempenho na Prova e Treino) |
| :--- | :--- | :--- |
| **Card Hero** (`#stat-total-shots`) | `Disparos na Rodada` | **Veredito & Progresso** (Badge `APTO` / `INAPTO` / `EM ANDAMENTO` + `Disparos: X / Y` + Botão **`Exportar / Compartilhar PDF`**) |
| **KPIs Técnicos** (`.stats-grid-4`) | Apenas `Split Médio` | **4 métricas de desempenho:** `Aproveitamento (%)`, `Penalidades (-5)`, `Média pts/tiro`, `Split Médio` (e `Conformidade de Cor %` no 4 Cores) |
| **Gráfico 1 (`#chart-hf-gauge`)** | ~~Medidor Hit Factor~~ | **Medidor de Aproveitamento (%)** (`0%..100%`, arco plano Nickelfox com marcação visível da **nota de corte 60%**; verde `#6FC666` quando `>= 60%`, coral `#F66B79` quando `< 60%`) |
| **Gráfico 2 (`#chart-zones-bar`)** | Distribuição por Zona | **Distribuição de Impactos e Penalidades** (barras para zonas válidas `5..1` / `10..1`, `M` fora do alvo, `ERR` cor errada `-5` e `PÓS` pós-tempo `-5`) |
| **Gráfico 3 (`#chart-radar-compare`)** | Radar com eixo Hit Factor | **Radar de Desempenho** (5 eixos `0..100`: *Aproveitamento*, *Precisão/Zonas Altas*, *Conformidade (Sem Penalidades)*, *Controle de Tempo*, *Cadência/Ritmo*) |
| **Gráfico 4 (`#chart-rounds-evolution`)** | ~~Evolução Hit Factor + Tempo~~ | **Evolução por Etapa / Série** (Linha **Aproveitamento %** com `markLine` tracejada em **60% — Corte** + Barras **Tempo Utilizado vs. Tempo Limite**) |
| **Gráfico 5 (`#chart-target-map`)** | Mapa do Alvo e MPI | **Mapa do Alvo da Etapa** (impactos numerados diferenciando acertos válidos em menta/cor da zona e penalidades `ERR`/`PÓS` em coral `#F66B79`, mais centro médio MPI) |
| **Gráfico 6 (`#chart-splits-timeline`)** | Ritmo de Disparos (Split) | **Mantido:** Ritmo de Disparos (Split por Tiro) com linha de média |
| **Tabela Histórico de Rodadas** | Coluna `HF` | Colunas: `Etapa/Rod.`, `Modalidade/Alvo`, `Tiros`, `Pts (Líq.)`, `Aprov. %` (com barra de progresso), `Tempo`, `Status` (`APTO`/`INAPTO` em Chip translúcido) |
| **Tabela Histórico de Disparos** | `#`, `Zona`, `Pts`, `Split`, `Tempo` | `#`, `Alvo/Cor Esp.`, `Zona`, `Pts/Penal.`, `Split`, `Tempo` |

> [!TIP]
> **Compatibilidade com Backend e Testes:** O payload enviado a `POST /api/sessions` manterá retrocompatibilidade com o banco SQLite existente e adicionará os campos oficiais da prova (`examMode`, `stageId`, `grossPoints`, `penaltyPoints`, `netPoints`, `maxPoints`, `accuracyPct`, `approved`, `disqualified`, `penaltiesDetail`).

---

## 4. Geração e Compartilhamento do Relatório em PDF (100% Offline via `jsPDF`)

### 4.1. Estratégia Técnica (Zero-Build, Offline, Desktop + Mobile + Android Capacitor)

* **Motor PDF Local (Confirmado):** Inclusão de **`edit/src/lib/jspdf.umd.min.js`** (~90 KB comprimido em `.br`/`.gz` pelo `gerenciador_projeto.py`) + módulo dedicado **`edit/src/exam_pdf_report.js`** para montagem do documento vetorial A4.
* **Fluxo de Compartilhamento Multiplataforma:**
  1. Gera o PDF em memória como `Blob` (`application/pdf`) e `File` (`relatorio_desempenho_YYYYMMDD_HHMM.pdf`).
  2. **Botão "Compartilhar PDF" (Prioridade Mobile / Android):** Verifica `navigator.canShare && navigator.canShare({ files: [pdfFile] })` e invoca **`navigator.share({ files: [pdfFile], title, text })`**, abrindo a folha nativa do sistema (WhatsApp, E-mail, Google Drive, etc.).
  3. **Botão "Baixar PDF" / Fallback Desktop:** Quando `navigator.share` com arquivos não estiver disponível, dispara download imediato via `URL.createObjectURL(blob)` + `<a download>`.
  4. **Compatibilidade Android Capacitor (`android_app/`):** Fallback limpo via download / `window.print()` com `@media print` caso a WebView não exponha `navigator.canShare`.

### 4.2. Estrutura do Documento PDF (Layout A4 Profissional — Foco em Desempenho Prático, Sem Prova Teórica)

1. **Cabeçalho Oficial:**
   - Identificação `360Virtu · Relatório de Desempenho e Avaliação Prática de Tiro`, data/hora, código da sessão e **Modalidade** (*Porte — Defesa Pessoal*, *Porte — Funcional Condicionado* ou *Treino Livre*).
2. **Bloco de Identificação (Preenchimento Opcional via Modal antes de exportar):**
   - Nome do Atirador/Candidato, CPF/Documento (opcional), Arma / Calibre / Sistema de Acionamento, Nome do Instrutor (opcional) e Observações. *(Sem campos de prova teórica e sem poluir a tela principal de tiro.)*
3. **Banner de Resultado & Desempenho (`APTO` / `INAPTO` / `ELIMINADO` ou Resumo do Treino):**
   - Destaque visual claro (Verde `#15803D` para APTO, Vermelho `#DC2626` para INAPTO/ELIMINADO) com justificativa objetiva por etapa (ex.: *"Silhueta 5m: 42/50 (84%) | Silhueta 7m: 38/50 (76%) | 4 Cores: 96/120 (80%)"*).
4. **Quadro Resumo por Etapa & Métricas de Desempenho:**
   - Tabela consolidada: Etapa/Distância, Alvo, Disparos, Pontos Brutos, Penalidades (`-5` Cor Errada / `-5` Pós-Tempo), Pontuação Líquida / Máxima, Aproveitamento (%), Média pts/tiro, Tempo Utilizado / Limite, Split Médio e Status.
5. **Evidência Visual dos Alvos & Gráficos:**
   - **Imagem do Mapa de Impactos de cada etapa concluída** (capturada do canvas 600×800 com impactos numerados, penalidades e MPI) lado a lado com o gráfico de **Distribuição por Zona / Evolução** (capturado do ECharts via `getDataURL({ pixelRatio: 2, backgroundColor: '#FFFFFF' })`).
6. **Registro Cronológico de Disparos e Ocorrências:**
   - Tabela compacta com todos os disparos (`Série`, `#`, `Cor Esperada`, `Zona`, `Pontos`, `Penalidade`, `Split`, `Tempo`), mais registro de eventuais **Incidentes de Tiro (Panes)** e **Infrações de Segurança**.
7. **Rodapé e Assinaturas:**
   - Campos de assinatura para **Instrutor Avaliador** e **Atirador/Candidato**.
   - Em provas de Porte com resultado `INAPTO` / `ELIMINADO`, inclusão automática do termo de ciência da Cartilha PF (*"Ciência de reprovação — nova avaliação poderá ser requerida após 30 (trinta) dias"*).

---

## 5. Roteiro de Execução em Etapas (Aguardando Validação Final)

| Etapa | Escopo | Arquivos Afetados |
| :---: | :--- | :--- |
| **Etapa 1** | **Motor de Regras (Porte + Treino Livre) & Cronômetro Regressivo:** Criar estrutura enxuta de modalidades (`PORTE_DEFESA`, `PORTE_FUNCIONAL`, `TREINO_LIVRE`), controle multi-etapa (Silhueta 5m -> Silhueta 7m -> 4 Cores 7m), temporizador regressivo (`20s`/`40s`/`10s`/`8s`) com apito de encerramento, correção das penalidades oficiais no 4 Cores (`-5` cor errada, `-5` pós-tempo, `0` fora do alvo), modo daltônico (`1..4`), registro de pane e eliminação por segurança. | `edit/src/ballistics_echarts.js`, `edit/src/app.js` |
| **Etapa 2** | **Substituição de Métricas (Fim do Hit Factor) na UI e nos 6 Gráficos ECharts:** Atualizar os 4 KPIs da Aba Alvo (`Tempo da Série`, `Aproveitamento %`, `Pontuação`, `Status/Zona`), adicionar barra de progresso de etapas da prova, atualizar a Aba Estatísticas (Veredito `APTO`/`INAPTO`, KPIs de desempenho/penalidades/média/conformidade, tabelas sem coluna `HF`) e reconfigurar os 6 gráficos ECharts (Gauge `0..100%` com corte `60%`, Distribuição com penalidades, Radar de desempenho, Evolução `%` vs corte `60%`). | `edit/src/index.html`, `edit/src/style.css`, `edit/src/ballistics_echarts.js`, `edit/src/app.js` |
| **Etapa 3** | **Motor de Relatório & Compartilhamento PDF (`jsPDF` 100% Offline):** Adicionar `jspdf.umd.min.js` em `edit/src/lib/`, criar `edit/src/exam_pdf_report.js`, adicionar modal enxuto de dados opcionais (sem prova teórica) e botões `Compartilhar PDF` / `Baixar PDF` na Aba Estatísticas (e ao concluir uma prova), integrando snapshots de canvas/ECharts, Web Share API Level 2 e fallback download. | `edit/src/lib/jspdf.umd.min.js`, `edit/src/exam_pdf_report.js`, `edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js` |
| **Etapa 4** | **Persistência Compatível no Backend (`/api/sessions`):** Garantir que o servidor aceite e persista os novos campos da prova/desempenho no JSON da sessão sem quebrar sessões legadas nem exceder `MAX_SESSION_PAYLOAD_BYTES`. | `edit/src/ballistics_echarts.js`, `edit/tools/servidor_dev.py` (se necessário) |
| **Etapa 5** | **Testes Automatizados, Build Offline e Documentação:** Criar/atualizar testes unitários para todas as regras do Porte (aprovação por distância separada 5m/7m, penalidade `-5` cor errada, `-5` pós-tempo, `0` fora do alvo, corte 60%, modo daltônico, geração do relatório PDF), validar todas as suítes (`test_frontend_diagnostics.py`, `test_backend_and_cadence.py`, `test_aruco_universal.py`, `test_agrupamento.py`), executar `gerenciador_projeto.py all` (`backup/src/`, `data/*.br`, `data/*.gz`, `android_app/www/`) e registrar em `Regras/historico_alteracoes.md`. | `test/test_frontend_diagnostics.py`, `test/test_backend_and_cadence.py`, `backup/src/`, `data/`, `android_app/www/`, `Regras/historico_alteracoes.md` |
