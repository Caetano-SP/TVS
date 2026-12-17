# Plano 25: Proteção Contra Acessos Indevidos (`/admin` e Rotas Sensíveis) e Revalidação dos Testes de Backend de Usuários Conectados

* **Data de Criação:** 2026-12-17
* **Status:** Concluído e Validado Empiricamente
* **Escopo:**
  1. **Blindagem de Rotas Administrativas e Sensíveis (`edit/tools/servidor_dev.py`):** Bloqueio explícito de `/admin` (e subrotas `/admin/*`, variações de caixa, barras duplicadas, traversal, rotas administrativas comuns como `/wp-admin`, `/administrator`, `/phpmyadmin`, `/console`, `/debug`, arquivos/diretórios ocultos `/.env`, `/.git`, `/.cert` e diretórios internos `/backup`, `/edit`, `/Regras`, `/test`) em todos os métodos HTTP (`GET`, `HEAD`, `POST`, `PUT`, `DELETE`, `PATCH`, `OPTIONS`) com resposta `403 Forbidden`, cabeçalhos de segurança HTTP e proteção contra varredura (rate-limit / bloqueio temporário por IP em O(1)).
  2. **Revalidação Completa dos Testes de Backend de Usuários Conectados (`test/`):**
     - Conclusão das Etapas 3 e 4 do [Plano 13](13_plano_correcao_locust_sandbox_e_sqlite_wal.md) (`LOCUST_POOL_CONCURRENCY`, `LOCUST_HTTP_CONCURRENCY` e pré-inicialização de shards WAL em `test/locustfile.py`, `test/test_locust_backend.py` e `test/test_locust_10000_users.py`).
     - Inclusão de testes dedicados de presença de usuários conectados (`/api/users`, `POST /api/users/heartbeat`, TTL de 60s, teto `MAX_ACTIVE_USERS_TRACKED`, envio via `/api/sessions`) e de proteção contra acessos indevidos em `/admin` (`test/test_admin_security_and_users.py`).
     - Reexecução empírica das suítes Locust de **1.000 usuários** (`100 → 250 → 500 → 1.000`) e **10.000 usuários** (`1.000 → 2.500 → 5.000 → 10.000`) com atualização de relatórios e gráficos em `test/output/`.

---

## 1. Arquitetura da Proteção `/admin` e Segurança HTTP

```mermaid
flowchart TD
  Req["Requisição HTTP/HTTPS (GET/HEAD/POST/...)"] --> BanCheck{"IP bloqueado por varredura?\n(Fast-path O(1): _banned_count == 0)"}
  BanCheck -- "Sim" --> Resp429["429 Too Many Requests\nRetry-After + Cache-Control: no-store"]
  BanCheck -- "Não" --> Norm["Normalização de Path\n(unquote + lower + // -> /)"]
  Norm --> Restricted{"Rota restrita?\n(/admin*, /wp-admin, /.*, /backup, ..)"}
  Restricted -- "Sim" --> Guard["SecurityProbeGuard.record_hit(ip)\nJanela 60s | Limite 10 hits | Ban 300s"]
  Guard --> Resp403["403 Forbidden\nX-Robots-Tag: noindex, nofollow\nHTML/JSON limpo sem vazar caminhos"]
  Restricted -- "Não" --> Normal["Roteamento Normal\n(/api/* ou estáticos com Security Headers)"]
```

### 1.1. Regras de Bloqueio de Rotas Indevidas
* **Rotas administrativas bloqueadas (case-insensitive, com ou sem subcaminho):**
  `/admin`, `/administrator`, `/wp-admin`, `/wp-login.php`, `/phpmyadmin`, `/pma`, `/adminer`, `/manager`, `/console`, `/debug`, `/server-status`, `/actuator`, `/metrics`, `/cgi-bin`.
* **Arquivos e diretórios ocultos (dotfiles):**
  Qualquer segmento iniciado por `.` (`/.env`, `/.git`, `/.git/config`, `/.cert`, `/.cert/key.pem`, `/.htaccess`, `/.venv`).
* **Diretórios internos do projeto e traversal:**
  `/backup`, `/edit`, `/regras`, `/test`, `/tools`, `/android_app`, `/requirements.txt`, além de `..`, `%2e%2e`, `\` e byte nulo `\x00`.
* **Cabeçalhos de segurança aplicados em todas as respostas (O(1) sem impacto no RPS):**
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN`
  - `Referrer-Policy: no-referrer`
  - `Permissions-Policy: camera=(self), microphone=(), geolocation=()` (preserva `getUserMedia` da câmera local)
  - `Server: TARGETS_VIRTU` (remove exposição de versão do Python/stdlib).
* **Proteção Anti-Varredura (`SecurityProbeGuard`):**
  - Janela deslizante de `60s` por IP em estrutura `OrderedDict` limitada a `4096` entradas (sem vazamento de RAM).
  - Ao atingir `10` acessos indevidos dentro da janela, o IP recebe bloqueio temporário de `300s` (`429 Too Many Requests` com `Retry-After`).
  - No caminho normal (quando nenhum IP está bloqueado), a checagem custa um único teste booleano em RAM (`_banned_count == 0`), sem adquirir locks.

---

## 2. Revalidação dos Testes de Backend (Usuários Conectados e Carga)

### 2.1. Calibração Pendente do Plano 13 (`test/locustfile.py`, `test/test_locust_backend.py`, `test/test_locust_10000_users.py`)
1. Pré-inicializar os 4 shards SQLite WAL (`servidor_dev.SessionStore.initialize_shards(tmp_db, num_shards=num_shards)`) antes do `spawn` dos 6 processos workers HTTPS em ambos os testes de carga.
2. Ajustar o pool HTTP do cliente Locust para eliminar fila interna no gerador de carga:
   - `test/test_locust_backend.py` (1.000 usuários, 4 workers Locust): `LOCUST_POOL_CONCURRENCY=256`, `LOCUST_HTTP_CONCURRENCY=4`.
   - `test/test_locust_10000_users.py` (10.000 usuários, 6 workers Locust): `LOCUST_POOL_CONCURRENCY=512`, `LOCUST_HTTP_CONCURRENCY=4`.
3. Incluir registro inicial de presença de usuário conectado (`POST /api/users/heartbeat`) e consulta periódica (`GET /api/users`) no fluxo do Locust de forma realista (sem saturar `flock` em disco), validando o funcionamento do rastreamento de usuários conectados sob carga.

### 2.2. Nova Suíte Automatizada (`test/test_admin_security_and_users.py`)
1. **Proteção `/admin` e Rotas Sensíveis:**
   - `GET`, `HEAD`, `POST`, `PUT`, `DELETE` em `/admin`, `/admin/`, `/admin/login`, `/ADMIN`, `//admin//users`, `/%61dmin`, `/wp-admin`, `/.env`, `/.git/config`, `/.cert/key.pem`, `/backup`, `/Regras` retornando `403 Forbidden` sem vazar caminhos internos.
   - Verificação de cabeçalhos de segurança (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Server`).
   - Validação de que rotas legítimas (`/`, `/index.html`, `/api/health`, `/api/targets`, `/api/sessions`, `/api/users`) continuam retornando `200`/`202` normalmente.
   - Validação do `SecurityProbeGuard`: após `N` tentativas em `/admin`, o IP é bloqueado temporariamente com `429 Too Many Requests` + `Retry-After` e desbloqueado após expirar o TTL.
2. **Testes de Usuários Conectados (`/api/users` e `/api/users/heartbeat`):**
   - Registro simultâneo de múltiplos usuários conectados via `POST /api/users/heartbeat` e via `POST /api/sessions`.
   - Contagem exata em `GET /api/users` (`count`, `active_users`, `ttl_seconds`).
   - Renovação de presença sem duplicação de `user_id`, expiração por TTL e respeito ao teto `MAX_ACTIVE_USERS_TRACKED`.

---

## 3. Etapas de Execução

| Etapa | Descrição | Arquivos | Status |
| :---: | :--- | :--- | :---: |
| **1** | Implementar bloqueio `/admin`, cabeçalhos de segurança e `SecurityProbeGuard` | `edit/tools/servidor_dev.py` | `[x] Concluída` |
| **2** | Calibrar testes Locust (Plano 13 Etapa 3) e criar suíte de segurança + usuários conectados | `test/locustfile.py`, `test/test_locust_backend.py`, `test/test_locust_10000_users.py`, `test/test_admin_security_and_users.py` | `[x] Concluída` |
| **3** | Executar testes unitários, segurança `/admin`, usuários conectados, Locust 1.000u e Locust 10.000u | `test/output/*` | `[x] Concluída` |
| **4** | Atualizar documentação em `Regras/` (`13`, `25` e `historico_alteracoes.md`) | `Regras/` | `[x] Concluída` |

---

## 4. Resultados Empíricos Obtidos (2026-12-17)

| Suíte | Cenário / Usuários | Requisições | Throughput Médio (Pico) | P50 / P95 | Erros | Status |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `test_admin_security_and_users.py` | Bloqueio `/admin` + `SecurityProbeGuard` + 40 usuários simultâneos `/api/users` | 5 testes / 55 subtestes | — | — | 0 | **PASSED** |
| `test_backend_and_cadence.py` + `test_cache_backend.py` + `test_performance_backend.py` | Regressão completa de backend, cache L1/L2, SQLite WAL e cadência | 25 testes | — | — | 0 | **PASSED** |
| `test_locust_backend.py` | `100 → 250 → 500 → 1.000` usuários (6 workers HTTPS + 4 shards WAL) | **38.659** | **1.179,1 req/s** (pico **2.008,4 req/s** em 500u) | **11,0 ms** / **760,0 ms** | **0 (0,00%)** | **PASSED** |
| `test_locust_10000_users.py` | `1.000 → 2.500 → 5.000 → 10.000` usuários (6 workers HTTPS + 4 shards WAL) | **62.905** | **1.388,7 req/s** (pico **2.372,0 req/s** em 2.500u) | **290,0 ms** / **3.700,0 ms** | **0 (0,00%)** | **PASSED** |

* **Nota de Calibração Empírica:** No pool do cliente Locust, `LOCUST_POOL_CONCURRENCY=128` por worker apresentou o melhor equilíbrio entre reuso de conexões Keep-Alive e ausência de tempestade de handshakes TLS RSA-2048, combinada à otimização zero-alocação dos cabeçalhos de segurança (`_SECURITY_HEADERS_RAW`) e fast-path em `is_restricted_request_path()` no `servidor_dev.py`.
