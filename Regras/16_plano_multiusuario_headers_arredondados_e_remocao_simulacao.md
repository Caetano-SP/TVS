# Plano de Edições: Servidor Multi-Usuário na Rede Local, Arredondamento e Responsividade Anti-Colisão dos Headers, e Remoção de Simulação de Cliques nos Disparos

* **Data de Criação:** 2026-12-08
* **Base Visual:** `360Virtu · Target Studio` (`nickelfox-v1.0.0` Dark Nativo `#171821` / `#21222D` / `#A9DFD8` + Modo Claro Opcional)
* **Escopo Alinhado:**
  1. **Habilitação de Mais Usuários Conectados ao Servidor do Computador (`servidor_dev.py` + Front-end):** Ativação automática de cluster multi-processo `SO_REUSEPORT` e múltiplos shards SQLite WAL no startup do servidor, descoberta de **todos** os IPs locais (Wi-Fi, Ethernet, Hotspot offline) no certificado HTTPS SAN, identificação por usuário/atirador (`user_id` + `user_name`) nas sessões e registro de usuários ativos conectados (`GET /api/users` e filtro `GET /api/sessions?user=...`).
  2. **Arredondamento Padrão Nickelfox (`12px–16px` / `8px–10px`) e Responsividade Total de Todos os Headers (Zero Texto Atravessando Outro):** Atualização da escala de `border-radius` em headers, cards, barras de navegação, sub-cards, botões, inputs, badges e gráficos ECharts (atualizando `Regras/05_style_css.md`, `Regras/06_regras_de_visual.md` e `test/test_frontend_diagnostics.py`), combinada à blindagem estrutural (`flex-wrap`, `min-width: 0`, `overflow-wrap`, breakpoints intermediários) em todos os cabeçalhos da interface.
  3. **Remoção de Simulação de Cliques dos Disparos Detectados (`edit/src/app.js`):** Remoção completa da camada e loop de animação simulada de clique/onda nos impactos (`#hit-animation-canvas`, `spawnHitAnimation`, `updateHitAnimations`, `state.hitAnimations`) e blindagem estrita garantindo que disparos sejam registrados **exclusivamente** pela detecção óptica do laser (zero simulação por clique em canvas ou gráficos), com ressincronização integral de `data/*.gz` e `data/*.br`.
* **Regra de Governança:** Nenhuma alteração nos arquivos de código (`edit/tools/`, `edit/src/` ou `test/`) será executada antes da aprovação explícita deste plano pelo usuário.

---

## 1. Arquitetura das Mudanças

```mermaid
flowchart TB
  subgraph Frente1["Etapa 1: Servidor Multi-Usuário no Computador (servidor_dev.py + Sessões)"]
    IP["Descoberta Multi-Interface LAN/Hotspot (obter_ips_locais + SAN Multi-IP/DNS)"]
    MP["Auto-Cluster SO_REUSEPORT (2..4 Processos + Shards WAL Automáticos no Startup)"]
    USR["Identificação de Usuário/Atirador (user_id + user_name em /api/sessions e /api/users)"]
  end

  subgraph Frente2["Etapa 2: Arredondamento Nickelfox & Headers 100% Responsivos (index.html + style.css)"]
    RAD["Tokens de Raio Nickelfox: 14px-16px Headers/Cards | 10px Painéis | 8px Botões/Inputs | 6px Chips"]
    HDR["Blindagem Anti-Colisão nos 6 Grupos de Headers (320px a 2560px+, zero sobreposição)"]
  end

  subgraph Frente3["Etapa 3: Remoção de Simulação de Cliques & Validação (app.js + test/)"]
    REM["Remoção de #hit-animation-canvas / spawnHitAnimation + Guarda Zero-Click-Shot"]
    TST["Atualização de test_frontend_diagnostics.py + test_backend_and_cadence.py + Build data/*.gz/.br"]
  end

  Frente1 --> Frente2 --> Frente3
```

---

## 2. Detalhamento Técnico por Frente

### Frente 1 — Habilitação de Mais Usuários Conectados ao Servidor do Computador

#### 1.1. Diagnóstico do Estado Atual em `edit/tools/servidor_dev.py`
1. **Startup Monoprocesso por Padrão:** Embora o servidor possua suporte a cluster `SO_REUSEPORT` e sharding SQLite WAL, `_resolve_process_count()` retorna `1` processo único (limitado pelo GIL do Python) e `DEFAULT_DB_SHARDS = 1` quando iniciado normalmente com `python3 edit/tools/servidor_dev.py`.
2. **Detecção de IP Único Dependente de Rota Externa (`8.8.8.8`):** `obter_ip_local()` abre um socket UDP para `8.8.8.8:80`. Em redes locais isoladas sem internet (roteador de estande/sala ou Hotspot Wi-Fi direto no computador) ou computadores com múltiplas placas (Ethernet + Wi-Fi), `obter_ip_local()` pode cair para `127.0.0.1` ou omitir a interface Wi-Fi secundária no certificado TLS (`subjectAltName`), bloqueando a câmera (`getUserMedia`) nos celulares dos demais usuários.
3. **Sessões Sem Identificação de Usuário/Atirador:** `POST /api/sessions` grava `session_id` e `target`, mas não indexa nem separa quem é o atirador/estação (`user_id`, `user_name`), nem expõe quantos/quais usuários estão ativos conectados ao servidor do computador.

#### 1.2. Edições Planejadas no Back-end e Front-end Multi-Usuário
1. **Descoberta Multi-Interface LAN/Hotspot e Certificado TLS Multi-SAN (`edit/tools/servidor_dev.py`):**
   - Criar `obter_ips_locais() -> list[str]` enumerando todos os IPv4 ativos das interfaces locais (`ip -4 -o addr` / `hostname -I` / `socket.getaddrinfo` + rota padrão UDP sem depender de internet externa), preservando `obter_ip_local()` para compatibilidade com testes existentes.
   - Atualizar `gerar_certificado_autoassinado()` para incluir **todos os IPs locais detectados**, `127.0.0.1`, `localhost` e o `hostname` da máquina no `subjectAltName`, regenerando automaticamente `.cert/cert.pem` sempre que o conjunto de IPs da máquina mudar (`.cert/ip.txt`).
   - Exibir no banner de inicialização todas as URLs HTTPS da rede local prontas para conexão simultânea de múltiplos celulares/tablets/PCs, junto à capacidade ativa do servidor.
2. **Escalonamento Automático no Startup (`iniciar_servidor` em `edit/tools/servidor_dev.py`):**
   - Quando `iniciar_servidor()` for executado diretamente no computador (sem `--processes=` explícito) e `SO_REUSEPORT` estiver disponível, escalar automaticamente para `min(4, max(2, os.cpu_count() or 2))` processos workers com `num_shards = min(4, proc_count)` shards SQLite WAL pré-inicializados e `RLIMIT_NOFILE` elevado até `65536`.
   - **Compatibilidade 100% com Testes:** Manter `DEFAULT_DB_SHARDS = 1` quando `SessionStore(db_path=...)` ou `ThreadedHTTPSServer(...)` forem instanciados diretamente pelas suítes unitárias (`test_backend_and_cadence.py`).
3. **Identificação e Presença de Múltiplos Usuários (`servidor_dev.py` + `index.html` + `app.js` + `ballistics_echarts.js`):**
   - **Schema SQLite Compatível com Migração Automática:** Adicionar colunas `user_id TEXT` e `user_name TEXT` na tabela `sessions` (com `ALTER TABLE sessions ADD COLUMN` automático caso o arquivo `.db` já exista) e índice `idx_sessions_user_id_desc ON sessions(user_id, id DESC)`.
   - **Filtro por Usuário em `GET /api/sessions`:** Suportar `?user=<user_id_ou_nome>` além de `?target=` e `?limit=`, com chave de cache L1/L2 isolada por usuário.
   - **Registro Leve de Usuários Conectados (`GET /api/users` e `POST /api/users/heartbeat`):** Manter tabela em memória/L2 com TTL (`60s`) contabilizando os usuários/estações ativos conectados ao computador (`active_users`, `count`, último alvo, última rodada e timestamp), atualizada automaticamente ao conectar e ao enviar rodadas.
   - **Identificação na Interface Web:** Adicionar campo compacto de identificação do operador/atirador (`Nome do Atirador / Baia`, ex: `Atirador 1`) na Aba `Ajustes` e chip discreto de usuário/conexão no cabeçalho/estatísticas, enviando `user_id` e `user_name` em cada `POST /api/sessions` (com *silent fallback* 100% offline preservado para o APK).

---

### Frente 2 — Arredondamento Padrão Nickelfox e Responsividade Anti-Colisão de Todos os Headers

#### 2.1. Nova Escala de Arredondamento (`border-radius` Nickelfox) e Atualização das Regras
Substituiremos o limite rígido anterior de `4px` pela escala original equilibrada do Design System `nickelfox-v1.0.0` (em pixels explícitos, mantendo proibição de pílulas `999px`/`50%` exageradas):

| Token CSS | Valor | Onde Será Aplicado |
| :--- | :---: | :--- |
| `--radius-header` | **`16px`** | `.site-header` (cantos inferiores `0 0 16px 16px` no mobile e barra arredondada `16px` no desktop containerizado) e `.bottom-nav` (`16px 16px 0 0`) |
| `--radius-card` | **`14px`** | Cartões principais `.card`, `.ajustes-card`, `.canvas-wrapper` e `.target-canvas-box` |
| `--radius-panel` | **`12px`** | Headers internos e blocos recuados: `.card-header-clean`, `.round-header-strip`, `.shots-history-box`, `.chart-panel`, `.stats-hero`, `.round-kpi-box`, `.stat-box`, `.permission-gate`, `.camera-telemetry-strip`, `.camera-zoom-bar`, `.target-toolbar-row`, `.four-colors-banner`, `.ajustes-group`, `.ajustes-slider-block`, `.toggle-item`, `.ajustes-auto-calibrate` |
| `--radius-control` | **`10px` / `8px`** | `.header-nav-desktop` (`10px`), botões `.nav-desktop-btn`, `.btn`, `.theme-quick-btn`, `.brand-emblem`, `.select-clean`, `.select-compact`, `.zoom-preset-btn`, `.inline-check-label`, `.camera-error-banner` (`8px`) |
| `--radius-badge` | **`6px`** | Badges e chips: `.brand-chip`, `.fps-badge`, `.header-status`, `.tag-flat`, `.round-badge`, `.target-simple-telemetry`, `.kpi-icon-badge`, `.zone-chip`, `.hf-chip`, `.slider-badge`, `.color-swatch-tag`, `.guide-label`, tooltips e barras ECharts (`borderRadius: 6`) |

* **Atualização de Governança Visual:** Atualizar o item `#2` em `Regras/05_style_css.md` e `Regras/06_regras_de_visual.md` de `acima de 4px` para `acima de 16px (padrão Nickelfox: 6px a 16px, sem botões em pílula 999px)`, refletindo a mesma regra em `test/test_frontend_diagnostics.py`.

#### 2.2. Mapa Completo de Responsividade dos Headers (Zero Texto Atravessando Outro)
Auditamos todos os **6 grupos de headers** da aplicação em todas as faixas (`320px`, `375px`, `480px`, `720px`, `1080px`, `1280px`, `1440px`, `1920px+`) para eliminar qualquer colisão, truncamento abrupto ou vazamento horizontal:

1. **Header Global (`.site-header` — Marca + Navegação Desktop + Telemetria):**
   - Aplicar `flex-wrap: wrap`, `min-width: 0` em `.header-brand`, `.brand-text`, `.brand-title-row` e `.header-telemetry`.
   - **Faixa Crítica `1080px–1279px` (Desktop Compacto):** Onde antes `.header-brand` + `.header-nav-desktop` + `.header-telemetry` colidiam na mesma linha, ocultar `.header-subtitle` até `1280px` (exibindo-o apenas em `>= 1280px`), compactar `padding` de `.nav-desktop-btn` (`7px 11px`) e permitir quebra limpa em 2 linhas caso a janela tenha muitos badges ativos.
   - **Faixa Intermediária `481px–719px` e Mobile `<= 480px`:** Ocultar `.header-subtitle` abaixo de `640px`, aplicar `overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%` nos textos de status dinâmicos (`#badge-status`, ex: `"CONFIG INCOMPATIVEL"`) e garantir que `#badge-fps`, `.header-status` e `#btn-theme-quick` nunca invadam o título `360Virtu`.
2. **Headers Principais de Seção (`.card-header-clean` nas Abas Câmera/Estatísticas e `.ajustes-title` na Aba Ajustes):**
   - Converter `.card-header-clean` e `.ajustes-title` em blocos de cabeçalho internos arredondados (`background: var(--bg-well)`, `padding: 14px 18px`, `border-radius: var(--radius-panel)`, `border: 1px solid var(--border-subtle)`).
   - Aplicar `flex-wrap: wrap; align-items: center; gap: 8px 12px;` com `.card-title-group { flex: 1 1 210px; min-width: 0; }` e `overflow-wrap: break-word`, garantindo que `.tag-flat` (`100% Offline`, `Tempo Real`) desça suavemente para a linha seguinte em telas estreitas em vez de atravessar o título.
3. **Header de Telemetria da Câmera (`.camera-telemetry-strip`) e Rótulo Guia (`.guide-label`):**
   - `.camera-telemetry-strip`: adicionar `flex-wrap: wrap; gap: 6px 12px;` com `min-width: 0` nos dois elementos (`#camera-fps-val` e `#camera-aruco-state`), evitando colisão tanto em smartphones de `320px` quanto na coluna esquerda de `390px` do Desktop.
   - `.guide-label`: remover `white-space: nowrap` irrestrito e aplicar `max-width: calc(100% - 24px); white-space: normal; text-align: center; line-height: 1.3;`, impedindo frases como `"ENCONTRADOS 2/4 (ENQUADRE A FOLHA TODA)"` de atravessarem as bordas do visor.
4. **Header da Rodada e Alvo (`.round-header-strip`, `.round-header-top` e `.four-colors-header`):**
   - Estilizar `.round-header-strip` como header arredondado unificado; em `.round-header-top`, definir `min-width: 0` em todos os itens e fazer `#target-recognition-info` ocupar `flex: 1 1 100%` na coluna de `390px` do Desktop e em telas `<= 560px`, com `overflow-wrap: break-word` para nunca colidir com `RODADA 1`, `0 DISPAROS` e `Último: X:... Y:...`.
   - Em `.four-colors-header`: adicionar `flex-wrap: wrap; gap: 6px 10px;` para que `"Rotina 4 Cores (24 Tiros)"` e `"SÉRIE 1/6 | TIRO 12/24"` nunca se sobreponham.
5. **Headers de Gráficos e Tabelas (`.chart-panel-header`, `.shots-history-header` e `.shots-table th`):**
   - `.chart-panel-header` e `.shots-history-header`: `flex-wrap: wrap; gap: 8px 12px;` com container de título `flex: 1 1 170px; min-width: 0;`, impedindo o botão `Zerar Rodadas` de atravessar `"Histórico de Rodadas"` quando as 2 tabelas ficam lado a lado em `1080px–1320px`.
   - `.shots-table-scroll`: habilitar `overflow-x: auto` com `white-space: nowrap` controlado nas células/cabeçalhos `th` para que colunas como `Coord (X, Y)`, `Split` e `Tempo` nunca encavalem texto umas sobre as outras.
6. **Headers de KPIs Hero e Sliders (`.stats-hero` e `.slider-header`):**
   - Adicionar `flex-wrap: wrap; gap: 8px 12px;` e `.slider-header label, .stats-hero-head { flex: 1 1 160px; min-width: 0; overflow-wrap: break-word; }`, evitando que rótulos longos como `"Subexposição da Câmera (Anti-Reflexo)"` atravessem o badge de valor (`0%`, `210`, `38`).

---

### Frente 3 — Remoção da Simulação de Cliques nos Disparos Detectados

1. **Remoção Integral do Overlay e Loop de Animação de Clique no Impacto (`edit/src/app.js`):**
   - Remover a criação e inserção no DOM do canvas `#hit-animation-canvas` e seu contexto `hitAnimCtx`.
   - Remover `spawnHitAnimation(x, y)`, `updateHitAnimations(now)`, o array `state.hitAnimations` e as chamadas a `updateHitAnimations(now)` em `startVideoCaptureLoop()` e `renderLoop()`, além da chamada a `spawnHitAnimation()` em `recordTargetPlaneShot()`.
   - Resultado: quando um disparo a laser é detectado, o alvo exibe diretamente o furo técnico numerado (`drawBulletHole`), **sem efeito simulado de clique/onda na tela** e com menos overhead de canvas por frame.
2. **Blindagem Estrita Zero-Disparo-por-Clique (`edit/src/app.js` e `edit/src/ballistics_echarts.js`):**
   - Garantir por código e por teste automatizado em `test/test_frontend_diagnostics.py` que `#calibrated-canvas`, `#chart-target-map` e `#camera-canvas` **jamais** chamam `registrarDisparo()` ou `recordTargetPlaneShot()` em eventos de mouse/toque (`click`, `pointerdown`, `mousedown`, `touchstart`).
   - Manter em `#camera-canvas` exclusivamente a marcação dos 4 vértices da folha quando o usuário acionar explicitamente `#btn-manual-calibrate` (`state.manualCalibrationMode === true`), e manter o bipe sonoro de confirmação (`playHitBeep`) — *salvo se você desejar remover algum desses dois também*.
3. **Ressincronização Completa dos Bundles Comprimidos (`data/*.gz`, `data/*.br`, `backup/src/`, `android_app/www/`):**
   - Executar `gerenciador_projeto.py all` ao final das edições para garantir que o servidor nunca entregue versões antigas em cache.

---

## 3. Roteiro de Execução em 4 Etapas

| Etapa | Escopo | Arquivos Afetados |
| :---: | :--- | :--- |
| **Etapa 1** | **Servidor Multi-Usuário & Multi-IP (`servidor_dev.py`):** `obter_ips_locais()` multi-interface (Wi-Fi/Ethernet/Hotspot offline), certificado HTTPS com todos os IPs/DNS no SAN, auto-cluster `SO_REUSEPORT` + shards WAL no startup do computador, colunas/índice `user_id`/`user_name` com migração automática em `SessionStore`, filtro `GET /api/sessions?user=...` e endpoints `GET /api/users` + `POST /api/users/heartbeat`. | `edit/tools/servidor_dev.py` |
| **Etapa 2** | **Identificação Multi-Usuário no Front-end & Remoção da Simulação de Cliques (`index.html`, `app.js`, `ballistics_echarts.js`):** Campo de identificação `Atirador / Estação`, chip de usuários conectados ao servidor, envio de `user_id`/`user_name` em `/api/sessions` e heartbeat leve, remoção completa de `#hit-animation-canvas` / `spawnHitAnimation` / `updateHitAnimations` e atualização de `borderRadius: 6` nos gráficos ECharts. | `edit/src/index.html`, `edit/src/app.js`, `edit/src/ballistics_echarts.js` |
| **Etapa 3** | **Arredondamento Nickelfox (`6px–16px`) & Responsividade Anti-Colisão dos Headers (`style.css` + `Regras/`):** Aplicação dos tokens `--radius-header` (`16px`), `--radius-card` (`14px`), `--radius-panel` (`12px`), `--radius-control` (`8px–10px`) e `--radius-badge` (`6px`), blindagem responsiva dos 6 grupos de headers (`320px` a `2560px+` mantendo a grade Desktop `390px 1fr` e orçamento `100vh`), e atualização de `Regras/05_style_css.md` e `Regras/06_regras_de_visual.md`. | `edit/src/style.css`, `Regras/05_style_css.md`, `Regras/06_regras_de_visual.md` |
| **Etapa 4** | **Testes Automatizados & Sincronização de Produção:** Atualização de `test/test_frontend_diagnostics.py` (novo limite `border-radius <= 16px`, guarda anti-simulação de clique nos disparos, validação anti-colisão dos headers e campos multi-usuário) e `test/test_backend_and_cadence.py` (multi-IP SAN, `/api/users` e filtro `?user=`), execução da suíte de testes, `gerenciador_projeto.py all` e registro em `Regras/historico_alteracoes.md`. | `test/test_frontend_diagnostics.py`, `test/test_backend_and_cadence.py`, `backup/src/`, `data/`, `android_app/www/`, `Regras/historico_alteracoes.md` |
