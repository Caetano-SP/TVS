# Plano de Correção: Concorrência no Boot dos Shards SQLite WAL, Throughput de 1.000 Usuários e Leitura Persistente sob 10.000 Usuários (Locust Sandbox)

* **Data de Criação:** 2026-11-25
* **Escopo:** Correção definitiva das falhas identificadas durante a execução em ambiente sandbox das suítes de carga `test/test_locust_backend.py` (1.000 usuários) e `test/test_locust_10000_users.py` (10.000 usuários), atuando em `edit/tools/servidor_dev.py`, `test/locustfile.py`, `test/test_locust_backend.py` e `test/test_locust_10000_users.py`.
* **Regra de Governança:** A execução prática das edições de código descritas neste plano ocorrerá **somente após confirmação explícita do usuário**, podendo ser acionada etapa por etapa ou integralmente.

---

## 1. Diagnóstico Técnico dos Problemas Observados

Na execução anterior das suítes Locust dentro do ambiente sandbox, ocorreram dois sintomas principais:
1. **`test/test_locust_backend.py` (100 → 250 → 500 → 1.000 usuários):**
   - `overall.total_rps = 988.27 req/s` vs meta `>= 1000.0 req/s` (com `0` erros em `25.085` requisições, tendo atingido **`1390.65 req/s`** no Estágio 3 de 500 usuários e `1121.11 req/s` no Estágio 4 de 1.000 usuários);
   - `overall.p50_ms = 46 ms` (meta `<= 35.0 ms`) e `overall.p95_ms = 1000 ms` (meta `< 1000.0 ms`).
2. **`test/test_locust_10000_users.py` (1.000 → 2.500 → 5.000 → 10.000 usuários):**
   - `sqlite3.OperationalError: database is locked` durante o boot concorrente dos 6 processos workers do servidor HTTPS sobre os 4 shards SQLite WAL;
   - Degradação na rota `GET /api/sessions?limit=20` sob 10.000 usuários (`avg_ms = 2335.16 ms`, `p50_ms = 2200 ms`).

### 1.1. Causas Raízes Mapeadas no Código

1. **Corrida Multi-Processo no DDL e Transição `PRAGMA journal_mode=WAL` no Boot (`edit/tools/servidor_dev.py`):**
   - Os testes iniciam 6 processos (`mp_ctx.Process`) simultaneamente apontando para o mesmo `tmp_db` com `num_shards = 4`.
   - Cada processo instancia `SessionStore`, que dispara 4 threads (`_worker_loop`), totalizando **24 threads em 6 processos** executando ao mesmo tempo `PRAGMA journal_mode=WAL;`, `CREATE TABLE IF NOT EXISTS sessions ...` e 4× `CREATE INDEX IF NOT EXISTS ...` sobre os mesmos 4 arquivos `*_shard_0..3.db`.
   - No SQLite, a transição inicial para `WAL` e comandos DDL exigem lock exclusivo. Quando múltiplos processos colidem no bootstrap, o upgrade de lock falha com `sqlite3.OperationalError: database is locked` (ou excede o `timeout=3.0s` / `ready_event.wait(timeout=3.0)` sem retry com backoff).

2. **Abertura e Fechamento Repetitivos de 4 Conexões SQLite a Cada Cache Miss em `GET /api/sessions` (`edit/tools/servidor_dev.py`):**
   - Em `SessionStore._query_shard_rows()`, toda consulta que sofre cache miss em L1 (o que ocorre continuamente quando há `POST /api/sessions` paralelos invalidando a versão local nos 6 processos com `redis_url="none"`) executa `sqlite3.connect(str(shard_path), timeout=3.0)`, aplica 3 `PRAGMA`s, faz o `SELECT` e chama `conn.close()` para **cada um dos 4 shards**.
   - Sob 1.000 a 10.000 usuários, esse churn de `open()/close()` + parsing de schema do SQLite no hot-path de leitura multiplica a contenção de file locks com as threads escritoras WAL e eleva a latência de `GET /api/sessions` para mais de `2.300 ms`.

3. **Estrangulamento de Conexões no Cliente Locust (`LOCUST_POOL_CONCURRENCY=64` em `test/test_locust_backend.py` e `test/locustfile.py`):**
   - Em `test/locustfile.py`, `TargetsVirtuUser` define um único `client_pool = HTTPClientPool(concurrency=_POOL_CONCURRENCY)` compartilhado por processo worker do Locust.
   - Em `test/test_locust_backend.py`, `LOCUST_POOL_CONCURRENCY` está fixado em `64` para `--processes 4` (`4 × 64 = 256` sockets máximos no cliente para `1.000` usuários simultâneos).
   - No Estágio 4 (1.000 usuários = 250 greenlets por worker Locust), 74% dos greenlets ficam bloqueados em fila **dentro do próprio cliente Locust** aguardando liberação de socket no `HTTPClientPool`, além de sofrerem com a rajada de +500 execuções de `_bootstrap_client()` (11 requests sequenciais por novo usuário em janela curta de `6.0s`). Isso derruba o RPS do Estágio 4 de `1390.65` para `1121.11 req/s` e puxa a média acumulada desde o Estágio 1 (100 usuários) para `988.27 req/s`.

---

## 2. Arquitetura da Solução Proposta

```mermaid
flowchart TD
  subgraph Boot["1. Boot Determinístico Multi-Processo (Zero Lock Collision)"]
    P["Processo Pai / SessionStore.preinitialize_shards()"] -->|"Cria schema + WAL 1 única vez"| S["4 Shards SQLite WAL (*_shard_0..3.db)"]
    W["6 Processos Workers (SO_REUSEPORT)"] -->|"Retry exponencial c/ jitter + busy_timeout=10000ms"| S
  end

  subgraph ReadPath["2. Fast-Path de Leitura GET /api/sessions"]
    G["GET /api/sessions?limit=20"] --> C["Cache L1 por Processo c/ Micro-TTL de Coalescência (50ms)"]
    C -->|"Cache Miss"| TL["Conexão SQLite Read-Only Persistente em Thread-Local (mode=ro)"]
    TL --> S
  end

  subgraph LocustClient["3. Calibração do Pool HTTP no Cliente Locust"]
    L["4 Workers Locust (1.000u) / 6 Workers Locust (10.000u)"] --> HP["HTTPClientPool Dimensionado (>= 256 por worker) + Keep-Alive"]
  end
```

---

## 3. Plano de Correção Dividido em Etapas

### Etapa 1 — Blindagem do Boot SQLite WAL Multi-Processo (`SessionStore`)
* **Arquivo-Alvo:** `edit/tools/servidor_dev.py`
* **Objetivo:** Eliminar 100% da possibilidade de `sqlite3.OperationalError: database is locked` durante a inicialização concorrente de múltiplos processos sobre os mesmos shards SQLite.
* **Ações Técnicas:**
  1. Elevar o timeout de conexão e de lock do SQLite de `3.0s` (`busy_timeout=3000`) para `10.0s` (`busy_timeout=10000`) e o `ready_event.wait()` de `3.0s` para `12.0s`.
  2. Implementar retry com backoff exponencial + jitter aleatório em `_ensure_schema()` / `_worker_loop()` (até 8 tentativas) para que, se dois processos tentarem promover o banco para `WAL` ou validar o DDL no mesmo milissegundo, o processo concorrente aguarde e prossiga sem abortar o boot.
  3. Otimizar `_ensure_schema()` para verificar previamente se o shard já está em modo `wal` e se a tabela `sessions` já existe (`SELECT 1 FROM sqlite_master WHERE type='table' AND name='sessions'`), pulando reexecuções desnecessárias de DDL quando os shards já tiverem sido inicializados.
  4. Adicionar método utilitário `SessionStore.initialize_shards(db_path, num_shards)` (ou invocá-lo automaticamente antes do `spawn` dos workers em `iniciar_servidor()` e nos testes de cluster), garantindo que os 4 shards já nasçam com schema e `WAL` criados antes da subida paralela dos 6 processos.

---

### Etapa 2 — Conexões Read-Only Persistentes (Thread-Local) e Coalescência de Leitura em `GET /api/sessions`
* **Arquivo-Alvo:** `edit/tools/servidor_dev.py`
* **Objetivo:** Eliminar o gargalo de abrir e fechar 4 conexões SQLite a cada leitura de `/api/sessions` e reduzir a latência de `GET /api/sessions?limit=20` de `~2.335 ms` para `< 25 ms`.
* **Ações Técnicas:**
  1. Substituir o `sqlite3.connect()` efêmero em `SessionStore._query_shard_rows()` por um pool `threading.local()` de conexões SQLite persistentes em modo somente-leitura (`uri=True` com `file:...?mode=ro`, `PRAGMA query_only=ON;`, `PRAGMA busy_timeout=5000;`, `PRAGMA mmap_size=...;`), fechadas de forma limpa no `SessionStore.close()`.
  2. Adicionar uma janela de coalescência de leitura (micro-TTL de `50 ms` no cache em RAM de `get_sessions_cached` / `list_sessions`) e lock de single-flight na reconstrução do JSON de sessões, evitando que dezenas de threads de um mesmo processo consultem os 4 shards simultaneamente durante rajadas de `POST /api/sessions`.

---

### Etapa 3 — Calibração do `HTTPClientPool` do Locust e pré-inicialização nos Testes de 1.000 e 10.000 Usuários
* **Arquivos-Alvo:** `test/locustfile.py`, `test/test_locust_backend.py` e `test/test_locust_10000_users.py`
* **Objetivo:** Eliminar o enfileiramento artificial de greenlets dentro do próprio cliente Locust no sandbox e garantir que o teste de 1.000 usuários supere consistentemente `>= 1.000 req/s` com `P50 <= 35 ms`, `P95 < 1.000 ms` e `0` erros.
* **Ações Técnicas:**
  1. Em `test/locustfile.py` e `test/test_locust_backend.py`, elevar `LOCUST_POOL_CONCURRENCY` de `64` para `256` por processo worker do Locust (`4 × 256 = 1.024` sockets disponíveis no pool cliente, eliminando a fila interna do `geventhttpclient` para os 1.000 usuários) e `LOCUST_HTTP_CONCURRENCY` para `4`.
  2. Em `test/test_locust_10000_users.py`, elevar `LOCUST_POOL_CONCURRENCY` de `128` para `512` por processo worker.
  3. Pré-inicializar os shards SQLite WAL no diretório temporário (`tmp_db`) antes do loop `for idx in range(num_procs): proc.start()` em ambos os testes, em conjunto com a blindagem da Etapa 1.

---

### Etapa 4 — Validação Empírica no Sandbox, Artefatos em `test/output/` e Registro em `Regras/`
* **Arquivos-Alvo:** `test/output/*` e `Regras/historico_alteracoes.md`
* **Objetivo:** Comprovar a eficácia das correções executando ambas as suítes de carga e os testes unitários do servidor, atualizando os relatórios e registrando o histórico conforme a Regra 2 de `Regras/00_diretrizes_e_fluxo.md`.
* **Ações Técnicas:**
  1. Executar `test/test_servidor_https.py`, `test/test_locust_backend.py` e `test/test_locust_10000_users.py` verificando:
     - Zero ocorrências de `sqlite3.OperationalError: database is locked`;
     - `test_locust_backend.py`: `total_rps >= 1000.0 req/s`, `p50_ms <= 35.0 ms`, `p95_ms < 1000.0 ms` e `total_failures == 0`;
     - `test_locust_10000_users.py`: execução limpa dos 4 estágios até 10.000 usuários com drenagem integral nos 4 shards WAL.
  2. Registrar a entrada detalhada em `Regras/historico_alteracoes.md`.

---

## 4. Resumo e Checklist de Aprovação

| Ordem | Etapa | Arquivos Envolvidos | Status |
| :---: | :--- | :--- | :---: |
| **1** | **Etapa 1** | `edit/tools/servidor_dev.py` (Pré-inicialização dos shards WAL + Retry com backoff no DDL + `busy_timeout=10000`) | `[x] Concluída` |
| **2** | **Etapa 2** | `edit/tools/servidor_dev.py` (Conexões SQLite Read-Only persistentes em `threading.local` + coalescência de cache em `GET /api/sessions`) | `[x] Concluída` |
| **3** | **Etapa 3** | `test/locustfile.py`, `test/test_locust_backend.py`, `test/test_locust_10000_users.py` (Calibração do `HTTPClientPool` e pré-inicialização dos shards WAL) | `[x] Concluída` |
| **4** | **Etapa 4** | Execução e homologação das suítes Locust (1.000u e 10.000u), atualização de `test/output/` e registro em `Regras/historico_alteracoes.md` | `[x] Concluída` |
