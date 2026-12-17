# 23 — Plano de Responsividade Total e UX Intuitiva (Zero-Manual)

* **Data de Criação:** 2026-12-17
* **Revisão:** v2.2 — 2026-12-17 (Fase 6 formulada a partir da revisão do usuário em §9)
* **Base Visual:** `360Virtu · Target Studio` — Design System Nickelfox (`#171821` / `#21222D` / `#A9DFD8` + Modo Claro Opcional)
* **Restrições Obrigatórias:** `Regras/05_style_css.md` e `Regras/06_regras_de_visual.md` (sem gradientes, raio máximo 16px, sem Inter, sem glow/pulso, sem Bento Grid, sem `backdrop-filter`, sem `font-weight` 800/900, ícones com `stroke-width >= 2`, sem emojis, sombras discretas).
* **Arquivos Afetados:** `edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`, `edit/src/ballistics_echarts.js`, `test/test_frontend_diagnostics.py`, `test/test_fase6_lifecycle.py`.
* **Status:** **Concluído (v2.2 — Fases 1–6 implementadas, testadas e sincronizadas; conferência visual manual no DevTools a realizar pelo operador).**

---

## 1. Objetivo

Deixar o site **responsivo de 320px a 2560px** (incluindo tablet e celular deitado no tripé) e **autoexplicativo**: quem nunca usou consegue ligar a câmera, travar o alvo, dar START e entender o resultado sem ninguém explicar.

### Os 4 Princípios
1. **O usuário sempre sabe onde está e o que fazer agora.** Etapa atual visível + status em linguagem simples.
2. **Uma ação principal por tela.** Só o próximo passo lógico usa a cor primária (`--accent-cta`).
3. **O visor é o protagonista.** Câmera e alvo aparecem inteiros sem rolar, nas telas de operação.
4. **O simples na frente, o técnico guardado.** Parâmetros de engenharia ficam recolhidos, mas a um toque.

---

## 2. Revisão Crítica da v1 (o que mudou e por quê)

A v1 foi escrita só a partir do HTML/CSS. A verificação em `app.js`, `ballistics_echarts.js` e nos testes mostrou que **parte do que a v1 propunha já existe**, que **alguns pontos quebrariam testes ou regras do projeto** e que **faltava uma base técnica simples para os estados visuais**.

### 2.1. O que a v1 propôs, mas já existe no código

| Proposta da v1 | O que o código já faz | Decisão na v2 |
| :--- | :--- | :--- |
| Mostrar `X/4 cantos` no visor | `app.js` L1621: `ENCONTRADOS X/4 (ENQUADRE A FOLHA TODA)`; L1653: `ESTABILIZANDO... N%` + barra `#lock-progress-bar`. | Não recriar. Só **suavizar o texto** (tirar CAIXA ALTA longa) e **acender cada canto** `.guide-corner.detected` individualmente (hoje a classe existe no CSS). |
| Levar o usuário ao Alvo depois de travar | `lockTargetWithCorners()` (L1761) já chama `switchTab("tab-alvo")`. | Não recriar. Adicionar apenas um **aviso curto** de "Alvo travado" na chegada. |
| START fixo cobrindo controles | `#btn-master-start` **já é arrastável** e limita a posição à tela (`app.js` L5252–5390). | Manter o arraste. Corrigir só o **limite inferior** (respeitar `.bottom-nav` e safe-area) e a **visibilidade por contexto**. |
| Redimensionar gráficos ao trocar de aba | `scheduleChartResize()` / `resizeAllCharts()` já coalescidos (testado em `test_desktop_resize_all_charts_sem_thrashing_e_coalescido`). | Reaproveitar ao revelar sub-seções em Estatísticas. |
| Classe de aba ativa para CSS | `switchTab()` já coloca `tab-camera / tab-alvo / tab-estatisticas / tab-ajustes` no `<body>`. | Base para **regras só de CSS** (ver §3). |

### 2.2. O que a v1 propôs e quebraria testes ou regras

| Proposta da v1 | Conflito encontrado | Decisão na v2 |
| :--- | :--- | :--- |
| Trocar `100vh` por `100dvh` | `test_desktop_faixas_pixels_390px_1fr_e_orcamento_viewport` exige o texto literal `calc(100vh - var(--desktop-camera-offset))` e `calc(100vh - var(--desktop-visor-offset))` no bloco `min-width: 1080px`. | **Somar, não trocar:** manter a linha com `vh` e acrescentar logo abaixo a mesma regra com `dvh` (o navegador usa a última que entende). |
| Novo breakpoint XS em `<= 420px` "substituindo" o M1 | O teste exige os blocos `max-width: 480px`, `min-width: 720px`, `1080px`, `1440px`, `1920px`. | **Manter os 5 blocos atuais** e só **acrescentar** faixas: `max-width: 360px` (telas muito estreitas), `720px–1079px` (tablet) e paisagem de altura curta. |
| Grade `360px 1fr` entre 1080–1279px | `Regras/05` e `test_entrega3_layout_desktop_390px_1fr` fixam `390px 1fr`. | **Descartado.** A faixa 1080–1279px continua `390px 1fr`, só com espaçamentos menores (já existe bloco D1b). |
| Renomear "Estatísticas" para "Resultados" no topo | Nomes diferentes entre topo e barra de navegação confundem (o oposto do objetivo). | **Um nome só em todo lugar.** O título do topo repete exatamente o rótulo da aba (`Câmera`, `Alvo`, `Estatísticas`, `Ajustes`). |
| Câmera e Alvo "lado a lado" no celular deitado | Interpretável como **duas abas ao mesmo tempo**, o que dobraria a renderização e contraria o `Regras/22` (FPS no celular). | Esclarecido: em paisagem, **cada aba** mostra **visor à esquerda + controles à direita**. Nunca duas abas juntas. |
| Esconder trechos com `display: none` | `#panel-camera` **não pode** receber `display: none` (o WebView pausa o `<video>`; ver `style.css` L321). Gráficos ECharts escondidos com `display: none` ficam com tamanho 0. | Câmera: nunca esconder o painel, só reorganizar. Gráficos: ao revelar, chamar `scheduleChartResize()`. |

### 2.3. O que faltava na v1

1. **START funciona sem alvo travado.** `startOrStopRound()` (`ballistics_echarts.js` L2601) não verifica a trava. Hoje dá para iniciar uma rodada que nunca registra tiro. Esconder o botão (v1) só disfarça. **v2.1 (Aprovado — Opção A):** estado visual "não pronto" + bloqueio no clique com aviso e redirecionamento para a aba Câmera (§5.3).
2. **Faltava uma fonte única de verdade para os estados visuais.** A v1 espalhava lógica de mostrar/esconder por vários pontos do JS. **v2:** classes de estado no `<body>` (§3).
3. **Desempenho (Regras/22).** Qualquer novo indicador (contador de tiros na aba, status) deve ser atualizado **por evento** (tiro, trava, start/stop), **nunca** dentro do laço de quadros ou do cronômetro.
4. **Status traduzido em um ponto só.** `updateStatusBadge()` (`app.js` L3904) recebe textos de vários lugares. A tradução para linguagem simples vai **dentro dessa função** (tabela de mapeamento), sem editar cada chamada.
5. **Exceções visuais já aprovadas não se ampliam.** O START tem exceções controladas nos testes (raio 50%, `font-weight: 900`, sombra). Nenhum elemento novo herda essas exceções.
6. **Faltava teste automatizado do plano.** Todos os planos anteriores criaram `test_planoNN_*`. A v2 inclui `test_plano23_*`.
7. **Meta de "zero rolagem" irreal em provas.** Nos modos `PORTE_*` com barra de etapas e banner 4 Cores, o alvo inteiro sem rolar nem sempre cabe em 667px de altura. **v2:** em treino livre, alvo 100% visível; em provas, pelo menos **80% do alvo** visível sem rolar.

---

## 3. Base Técnica: Estados Visuais no `<body>`

Em vez de mostrar/esconder elementos um por um no JS, o JS só **liga e desliga 4 classes** no `<body>` em pontos que já existem. Todo o resto é CSS.

| Classe no `<body>` | Liga em | Desliga em | Usada para |
| :--- | :--- | :--- | :--- |
| `tab-*` *(já existe)* | `switchTab()` | `switchTab()` | Título do topo, START por aba |
| `is-camera-on` | `startCamera()` com sucesso | `shutdownCamera()` / `stopCamera()` | Esconder START na tela de permissão |
| `is-target-locked` | `lockTargetWithCorners()` | Alvo perdido / recalibrar / desligar câmera | Tela vazia do Alvo, ponto verde na aba Câmera, START "pronto" |
| `is-round-active` | `roundState` = `preparing`/`running` (em `atualizarBotaoStart`) | `roundState` = `idle` | START sempre visível durante a rodada (segurança) |
| `has-shots` | Primeiro tiro da sessão | `resetAllRounds()` | Tela vazia de Estatísticas, contador na aba |

**Exemplo de regra resultante (só CSS):**
```css
/* START só aparece quando faz sentido, e nunca some durante a rodada */
body:not(.is-camera-on):not(.is-round-active) .master-start-btn,
body.tab-ajustes:not(.is-round-active) .master-start-btn { display: none; }
```

---

## 4. Responsividade: Faixas de Tela

Os 5 blocos atuais (`480`, `720`, `1080`, `1440`, `1920`) **continuam**. Acrescentam-se 3 faixas:

| Faixa | Regra | Aparelhos | O que muda |
| :--- | :--- | :--- | :--- |
| **Estreita** *(nova)* | `max-width: 360px` | Androids compactos | Placar em 1 linha de 3 valores; botões de zoom menores; espaçamento 10px. |
| M1 *(existe)* | `max-width: 480px` | Celulares comuns | Mantido + ajustes da §5. |
| M2 *(existe)* | `min-width: 720px` | Celular grande, tablet | Mantido (gráficos em 2 colunas). |
| **Tablet** *(nova)* | `min-width: 840px and max-width: 1079px` | iPad, tablets Android | Câmera e Alvo: **visor + painel lateral `300px`**; Estatísticas: KPIs em 4 colunas. Navegação continua embaixo. |
| **Paisagem curta** *(nova)* | `orientation: landscape and max-height: 540px` | Celular deitado no tripé | Topo compacto (44px), barra inferior 48px, visor à esquerda e controles à direita **dentro da aba ativa**. |
| D1 / D1b / D2 / D3 *(existem)* | `>= 1080px` | Notebook, monitor | Mantidos (`390px 1fr`). |

### Regras transversais
* **Altura dinâmica:** acrescentar `dvh` depois de cada `vh` existente (o `vh` continua como reserva e mantém os testes).
* **Áreas seguras do aparelho** (`viewport-fit=cover` já está no HTML):
  * `.site-header`: `padding-top: max(8px, env(safe-area-inset-top))`.
  * `.bottom-nav`: altura `calc(var(--nav-height) + env(safe-area-inset-bottom))`.
  * `.app-shell`: `padding-bottom` somando a mesma área.
  * `.master-start-btn`: `bottom` calculado a partir de `--nav-height` + safe-area (hoje é `84px` fixo); o limite do arraste (`app.js` L5271) passa a descontar a barra inferior.
* **Toque confortável:** dentro de `@media (pointer: coarse)`, mínimo **44×44px** em `.theme-quick-btn` (hoje 34px), `.btn-compact`, `.zoom-preset-btn`, `.inline-check-label` e caixas de seleção.
* **Números que não quebram:** `clamp()` só em `.round-kpi-val` e `.big` (máximo `font-weight: 700`).
* **Zoom do navegador:** o HTML tem `user-scalable=no`. **Mantido** (o toque no visor é usado na calibração manual), mas registrado como ponto de acessibilidade a reavaliar.

---

## 5. UX Intuitiva: Tela por Tela

```mermaid
flowchart LR
  S1["Câmera: Ativar, Enquadrar, Travar"] -->|"troca automática (já existe)"| S2["Alvo: ver o alvo e dar START"]
  S2 --> S3["Estatísticas: resultado primeiro, detalhes depois"]
  S4["Ajustes: rápidos visíveis, avançados recolhidos"] -.-> S1
```

### 5.1. Topo e Navegação
* **Título da etapa no celular:** à esquerda do topo, o nome da aba ativa (mesmo rótulo da barra inferior), 14px, peso 600. Feito com CSS a partir de `body.tab-*`.
* **Status em linguagem simples *(aprovado — revisado na v2.2 para caber inteiro no mobile)*** (tabela dentro de `updateStatusBadge()`):

| Texto técnico atual | Texto exibido |
| :--- | :--- |
| `AGUARDANDO` | `DESLIGADA` |
| Câmera ligada, sem trava | `ENQUADRAR` |
| `ALVO TRAVADO` | `PRONTO` |
| Rodada em curso | `EM RODADA` |

* **Indicadores discretos nas abas** (quadrado de 6px, sem brilho): verde na aba Câmera com `is-target-locked`; número pequeno de tiros na aba Estatísticas com `has-shots` (atualizado por evento de tiro).

### 5.2. Aba Câmera
1. **Tela de permissão:** título `Conectar Câmera`, 3 passos curtos em linha (`Escolha a lente` · `Aponte para o alvo` · `Aguarde travar`), seletor de lente e **um botão grande** `Ativar Câmera`.
2. **Câmera ligada — ordem no celular:** visor → zoom em 1 linha → **um botão principal** (`Iniciar Calibração ArUco`, texto atual mantido por ser específico) → linha de 3 botões secundários menores (`Manual 4 pontos`, `Trocar lente`, `Desligar`).
3. **Feedback no visor** (aproveitando o que já existe): cada canto acende ao ser encontrado; texto em frase normal (`2 de 4 cantos encontrados`, `Segure firme… 60%`).
4. **Ajuda quando trava demora:** após ~8s buscando sem sucesso, o botão `Manual 4 pontos` ganha borda de destaque (sem animação).

### 5.3. Aba Alvo
* **Tela vazia (sem `is-target-locked`):** sobre `.target-canvas-box`, um desenho simples de alvo com 4 cantos, a frase `Nenhum alvo travado` e o botão `Ir para Câmera`. Elemento irmão do canvas, controlado só por CSS.
* **Celular — alvo à vista sem rolar:**
  * **1 linha no topo:** `RODADA 1` + modalidade + botão `Opções` que abre/fecha (via `<details>`) os seletores Modalidade, Perfil do Alvo, Zonas, Daltônico e Reconhecer Área. Os campos continuam no DOM com os mesmos IDs.
  * **Placar compacto** (~56px): Tempo · Pontos · Aproveitamento · Última zona. No desktop, os 4 cartões atuais na coluna de 390px.
  * **Canvas** com altura calculada pela tela disponível (`dvh`).
  * Elementos de prova (`#exam-stage-bar`, `#four-colors-banner`, `#exam-complete-banner`, botões Avançar/Pane/Infração) **ficam fora do `<details>`**, sempre visíveis quando ativos — são informação de prova em andamento.
* **START sem alvo travado *(aprovado — Opção A)*:**
  * Sem `is-target-locked`, o botão assume aparência inativa (borda tracejada, cor neutra).
  * Ao tocar sem alvo travado, a guarda em `startOrStopRound()` bloqueia o início da rodada, exibe aviso claro (`Trave o alvo antes de iniciar`) e redireciona para `tab-camera`.
  * Os testes automatizados que acionam `startOrStopRound()` sem trava serão ajustados para refletir a guarda (ou simular `isTargetLocked = true` nos cenários de rodada válida).

### 5.4. Aba Estatísticas
* **Topo limpo (v2.2):** remover o cabeçalho redundante `"Telemetria Balística"` (`.card-header-clean`) de `#panel-stats` para liberar espaço útil no topo da aba.
* **Tela vazia (sem `has-shots`):** `Nenhum disparo registrado ainda.` + botão `Ir para o Alvo`. Gráficos não aparecem vazios.
* **Ordem no celular:** veredito (total, aproveitamento, status) + 4 métricas em 2×2 + `Exportar PDF` sempre no topo.
* **Seletor de seção no celular *(aprovado)*** (`< 1080px`): substitui a página longa por `Mapa` | `Gráficos` | `Histórico`. Ao abrir `Gráficos` ou `Mapa`, chamar `scheduleChartResize()`. No desktop (`>= 1080px`), tudo permanece visível simultaneamente como hoje.
* **Tabelas estreitas (`<= 480px`):** esconder colunas secundárias (Disparos: mantém `#`, `Zona`, `Pts`, `Split`; Rodadas: mantém `Rod.`, `Tiros`, `Aprov.`, `Status`). Dados continuam no PDF.

### 5.5. Aba Ajustes
* **Visíveis (v2.2):** `AUTO-CALIBRAR AMBIENTE (1s)` com uma frase de ajuda (`Aponte para o alvo sem disparar e toque aqui`). As opções `Espelhar Câmera` e `Perfil de Desempenho` são removidas da interface (o perfil `auto` continua atuando silenciosamente em segundo plano sem expor métricas técnicas ao cliente final).
* **Recolhido em `<details>` "Ajustes avançados":** FPS, Resolução, Brilho, Pureza, Subexposição, Adaptação Contínua/Dark Zone, IMU, Serial Plotter.
* Os contêineres `.ajustes-col-left` e `.ajustes-col-right` **permanecem** (exigidos por teste); o `<details>` entra **dentro** deles.

### 5.6. Modais (PDF e Serial Plotter)
* Celular (`<= 560px`): ocupam a tela toda (`100dvh` com reserva `100vh`), cabeçalho e botões fixos, só o meio rola.
* Serial Plotter: altura do gráfico `clamp(160px, 32dvh, 260px)`.

---

## 6. Fases de Implementação

> Toda fase termina com `pytest test/test_frontend_diagnostics.py` passando, entrada em `Regras/historico_alteracoes.md` e sincronização com `edit/tools/gerenciador_projeto.py` (Regras/00).

### Fase 1 — Base responsiva (só CSS) — *risco muito baixo*
1. `dvh` somado ao `vh` existente; áreas seguras no topo, barra inferior, `app-shell`, START e modais.
2. Faixas novas: estreita (`360px`), tablet (`840–1079px`), paisagem curta.
3. Toque mínimo 44px em `pointer: coarse`; modais em tela cheia no celular.

### Fase 2 — Estados no `<body>`, status e telas vazias — *risco baixo*
1. Ligar/desligar `is-camera-on`, `is-target-locked`, `is-round-active`, `has-shots` nos pontos da §3.
2. Tabela de tradução em `updateStatusBadge()`; título da etapa no topo (CSS).
3. Telas vazias do Alvo e de Estatísticas; indicadores nas abas; visibilidade do START por CSS; limite do arraste do START.

### Fase 3 — Câmera e Alvo no celular — *risco baixo-médio*
1. Câmera: hierarquia de botões, cantos acesos individualmente, texto em frase normal, ajuda após 8s.
2. Alvo: `<details>` de Opções, placar compacto, canvas por altura de tela; elementos de prova sempre visíveis.
3. Implementar guarda de START sem alvo travado (Opção A): bloquear início sem `is-target-locked`, exibir aviso `Trave o alvo antes de iniciar`, redirecionar para `tab-camera` e atualizar os testes de START.

### Fase 4 — Estatísticas e Ajustes — *risco baixo*
1. Seletor `Mapa | Gráficos | Histórico` no celular + `scheduleChartResize()` ao revelar.
2. Colunas secundárias ocultas em `<= 480px`.
3. `<details>` de Ajustes avançados dentro das colunas existentes.

### Fase 5 — Validação final
1. `test_plano23_*` em `test_frontend_diagnostics.py`: faixas novas presentes, `dvh` + `vh` juntos, classes de estado ligadas nos pontos certos, nenhum `display: none` em `#panel-camera`, IDs preservados, zero exceção visual nova.
2. Suíte completa (`pytest test/`).
3. Conferência manual no DevTools: `360×740`, `390×844`, `844×390` (paisagem), `768×1024`, `1024×768`, `1366×768`, `1920×1080`.

### Fase 6 — Enxugamento pós-revisão do usuário (§9) — *risco baixo*
1. **Header mobile legível sem cortes:**
   * Atualizar o texto inicial de `#badge-status` em `edit/src/index.html` para `DESLIGADA` e a tabela de tradução em `updateStatusBadge()` (`edit/src/app.js`) para `DESLIGADA`, `ENQUADRAR`, `PRONTO` e `EM RODADA`.
   * Ajustar `.site-header`, `.header-telemetry` e `.header-status` em `edit/src/style.css` nas faixas `<= 480px` e `<= 360px`, removendo o corte rígido (`max-width: 136px` / `96px`) e compactando espaçamentos para que título da aba, FPS, status completo e botão de tema caibam em uma única linha sem reticências (`...`).
2. **Remoção do cabeçalho "Telemetria Balística" na aba Estatísticas:**
   * Remover o bloco `.card-header-clean` (`Telemetria Balística` / subtítulo / tag `Tempo Real`) do topo de `#panel-stats` em `edit/src/index.html`, priorizando os resultados logo no início da tela.
3. **Remoção da opção "Espelhar Câmera":**
   * Remover o bloco `.ajustes-toggle-row` (`#chk-flip` — `Espelhar Câmera Horizontalmente`) de `edit/src/index.html`.
   * Manter `state.isFlipped = false` como padrão seguro em `edit/src/app.js` (sem expor controle na UI e sem quebrar rotinas existentes de homografia/câmera).
4. **Remoção do bloco "Perfil de Desempenho" da UI:**
   * Remover o seletor `#select-perf-profile` e o texto técnico `#perf-profile-status` de `edit/src/index.html`, eliminando métricas internas (`frameBudget`, `480px`, `10Hz Plotter`, `Dark Zone`) da visão do cliente final.
   * Manter o perfil `auto` ativo automaticamente em segundo plano em `edit/src/app.js` (com guardas nulas já existentes para `perfProfileSelect` e `perfProfileStatus`).
5. **Testes, histórico e sincronização:**
   * Atualizar `test_plano23_fase2_estados_body_status_e_vazios` (novos textos curtos) e `test_plano23_fase4_estatisticas_subtabs_e_ajustes_details` (remoção de `chk-flip` e `select-perf-profile`) em `test/test_frontend_diagnostics.py`.
   * Atualizar `test_3_perfis_e_auto_seletor_10s_e_manifest` em `test/test_fase6_lifecycle.py` para validar o motor de auto-seleção em `app.js` sem exigir o `<select>` removido no HTML.
   * Adicionar `test_plano23_fase6_revisao_usuario` validando: textos curtos no header, ausência de `Telemetria Balística` em `#panel-stats`, ausência de `#chk-flip` e `#select-perf-profile` no HTML e ausência de corte rígido em `.header-status` no mobile.
   * Rodar `pytest test/`, registrar em `Regras/historico_alteracoes.md` e sincronizar com `edit/tools/gerenciador_projeto.py`.

---

## 7. Critérios de Aceite

1. **Teste do primeiro uso:** alguém que nunca usou chega ao primeiro disparo no celular sem perguntar o que tocar.
2. **Visor sem rolar:** Câmera ligada e Alvo travado (treino livre) cabem inteiros em `390×844`, `844×390`, `1366×768` e `1920×1080`; em modos de prova, pelo menos 80% do alvo.
3. **Sem rolagem lateral** de 320px a 2560px.
4. **Sem sobreposição:** START nunca cobre a barra inferior nem fica atrás da área de gestos; nunca some durante uma rodada.
5. **Sem perda de desempenho:** nenhuma escrita nova no DOM dentro do laço de quadros ou do cronômetro; FPS igual à linha de base do `Regras/22`.
6. **Conformidade:** 100% das regras de `Regras/05` e `Regras/06`, IDs atuais preservados e todos os testes passando.

---

## 8. Decisões Aprovadas pelo Usuário

1. **START sem alvo travado (§5.3):** **Aprovada Opção A** — aparência inativa sem trava, bloqueio em `startOrStopRound()`, aviso `Trave o alvo antes de iniciar` e redirecionamento para a aba Câmera (com ajuste dos testes de START).
2. **Seletor de seção em Estatísticas no celular (§5.4):** **Aprovado** — substituir a página longa no mobile (`< 1080px`) pelo seletor `Mapa | Gráficos | Histórico` com `scheduleChartResize()`.
3. **Textos de status (§5.1):** **Aprovada** a tabela de tradução em `updateStatusBadge()`, simplificada na v2.2 para caber inteira no header mobile (`DESLIGADA`, `ENQUADRAR`, `PRONTO`, `EM RODADA`).
4. **Enxugamento pós-revisão (§9 → Fase 6):** **Aprovada** a formulação da Fase 6 com header mobile sem truncamento, remoção do cabeçalho `Telemetria Balística` em Estatísticas e remoção das opções `Espelhar Câmera` e `Perfil de Desempenho` da UI (mantendo o perfil `auto` em segundo plano).

## 9. Revisão feita pelo Usuário

1. **Header superior mal formatado para mobile** - A aparência descrita não se encaixa no header em mobile assim não mostrando a informação inteira escrita. Reduzindo e simplificando o que está sendo descrito para melhorar leitura.
2. **Aba telemetria balística sem necessidade**
- Ocupação de espaço apenas dizendo o óbvio que pode ser retirado.
3. **Opção espelhar câmera sem necessidade alguma** - Não trás nenhuma funcionalidade que traga uma melhoria ou benefício podendo ser retirada.
4. **Perfil de Desempenho com muitos dados descritos** - Perfil de desempenho há varias métricas descritas que podem gerar confusão ou falta de noção e que não é necessário saber ao cliente final, e pode ser retirado. 
