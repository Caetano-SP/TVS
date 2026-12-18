# Plano 27 — Fluxo Visual de Início de Simulado, Instruções de Treino e Diferenciação Sonora (Baseado na Cartilha PF)

* **Data de Criação / Revisão:** 2026-12-18
* **Documento de Referência Oficial:** `lib/cartilha-de-armamento-e-tiro.pdf` (Seções 3 e 4 e Regulamento 2.2.1 / 2.2.3 — usados como **referência prática de treinamento**).
* **Base Visual & Arquitetural:** `360Virtu · Target Studio` (Tema Escuro/Claro Nickelfox `#171821` / `#21222D` / `#A9DFD8`, 100% offline, Zero-Build Vanilla JS, compatível com Desktop/Mobile Web e Android Capacitor, respeitando integralmente as 15 Regras Proibitivas de `Regras/06_regras_de_visual.md`).
* **Status:** **Concluído (Fases 1 a 4 executadas, testadas e empacotadas).**

---

## 1. Objetivo e Contexto

O motor de regras inspirado na prova de porte da Polícia Federal (Silhueta 5m, Silhueta 7m e Alvo 4 Cores 7m com penalidades `-5` e corte de `60%`) já está implementado em `edit/src/ballistics_echarts.js`. Entretanto, na interface atual:

1. O seletor de modalidade fica recolhido dentro de `<details>Opções</details>`.
2. O único ponto de início é o botão flutuante genérico `START`, que muda silenciosamente para `AGUARDE` por 2 a 3,5 segundos e inicia o cronômetro sem instruções e sem aviso visual claro no alvo.
3. Os sons de **Início (`START` — `1850 Hz` sine)** e de **Detecção de Disparo (`playHitBeep` — `1600 Hz` sine)** usam o mesmo timbre senoidal em frequências muito próximas, dificultando distinguir auditivamente quando a pista foi liberada versus quando um disparo foi detectado.

Este plano traz o **conceito prático da Cartilha para a experiência visual e sonora de início de treino/simulado**, estruturado em **4 Fases**.

---

## 2. Diretrizes de Escopo e Linguagem (Treinamento para a Prova Real)

> [!IMPORTANT]
> **Princípio Central:** O aplicativo é uma ferramenta de **treinamento e simulação para a prova real**, e **não** um substituto da avaliação oficial.
>
> 1. **Sem Aquisição / Registro:** Mantemos exclusivamente as duas modalidades de treinamento de Porte (**Defesa Pessoal** e **Funcional Condicionado**) além do **Treino Livre / Precisão**.
> 2. **Remoção de Termos Burocráticos / Cartoriais:** Sem *"Candidato"*, *"Avaliando"*, *"Instrutor da PF / credenciado"*, *"ciência de reprovação / 30 dias"* ou *"munição recarregada"*. Usamos **"Atirador"** e linguagem direta de treino prático.
> 3. **Foco no que importa para o Treino Prático:** Posição de retenção, dedo fora do gatilho até o comando, distância (`5m`/`7m`), tiros/séries, tempo limite (`20s`/`40s`/`10s`/`8s`), meta mínima (`60%`), penalidades (`-5` cor errada / `-5` pós-apito) e conduta em pane.
> 4. **Conformidade Visual (`Regras/06_regras_de_visual.md`):** Paleta Nickelfox em Tema Claro e Escuro, sem `backdrop-filter`, sem `glow`/pulso, sem gradientes roxo/azul, sem cantos `> 16px` ou botões pílula, e títulos em `font-weight: 600/700`.

---

## 3. Arquitetura Sonora Diferenciada (Start vs. Detecção vs. Contagem)

| Evento Sonoro | Estado Atual | Novo Perfil Sonoro (Web Audio API) | Objetivo Auditivo |
| :--- | :--- | :--- | :--- |
| **Contagem (`3, 2, 1`)** | Inexistente | `triangle` `660 Hz`, curto (`80 ms`), envelope suave | Tick grave/médio discreto de preparação |
| **Início / `START` (`ATIRE!`)** | `sine` `1850 Hz` (`220 ms`) | **`square` filtrado (lowpass `3200 Hz`) `2400 Hz`, sustentado (`320 ms`)** — timbre clássico de *Shot Timer* | Comando inconfundível de pista liberada |
| **Detecção de Disparo (`playHitBeep`)** | `sine` `1600 Hz` (`70 ms`) | **`sine` `1050 Hz`, ultra-curto (`50 ms`)** para impacto válido (e `420 Hz` `triangle` `90 ms` para erro/fora se aplicável) | "Ping" seco e rápido, bem abaixo do buzzer de `START` |
| **Fim de Tempo (Apito Par Time)** | `sine` `950 Hz` (`450 ms`) | **`sawtooth` filtrado (lowpass `2200 Hz`) `950 Hz`, `450 ms`** | Timbre de apito de encerramento distinto do `START` e da detecção |
| **Stop Manual** | `sine` `1200 Hz` (`140 ms`) | `triangle` descendente (`780 Hz -> 520 Hz`, `140 ms`) | Confirmação clara de parada manual |

---

## 4. Execução em Fases

### Fase 1 — Motor de Regras, Briefing da Cartilha e Perfis Sonoros
* **Arquivos:** `edit/src/ballistics_echarts.js`, `edit/src/app.js`
* **Entregas:**
  1. Metadados práticos da Cartilha em `EXAM_MODES` (`silhueta_5m`, `silhueta_7m`, `cores_7m`) com linguagem direta de treino.
  2. Estado e API de briefing em `analyticsState` (`getStageBriefingData`, `openExamBriefingModal`, `closeExamBriefingModal`).
  3. Perfis sonoros distintos: `playStartTimerSound()` (`square` filtrado `2400 Hz`, `320 ms`), `playCountdownTickSound()` (`triangle` `660 Hz`, `80 ms`), `playOvertimeWhistle()` (`sawtooth` filtrado `950 Hz`, `450 ms`) e atualização de `playHitBeep` (`sine` `1050 Hz`, `50 ms`) para separar completamente o som de `START` do barulho de detecção.
  4. Manutenção de `TargetAnalytics.startOrStopRound()` programático para compatibilidade com testes existentes.

### Fase 2 — Interface de Início de Simulado, Modal de Instruções e Overlay Visual (`3 → 2 → 1 → ATIRE!`)
* **Arquivos:** `edit/src/index.html`, `edit/src/ballistics_echarts.js`, `edit/src/app.js`
* **Entregas:**
  1. Barra `#exam-action-bar` fora de `<details id="target-options-details">` com `#btn-open-exam-briefing` e `#btn-exam-instructions`.
  2. Modal `#exam-briefing-modal` com seletor rápido entre **Porte · Defesa Pessoal** e **Porte · Funcional Condicionado**, 4 cartões técnicos, orientações da etapa, `<details>` de lembretes de segurança, indicador de prontidão (`Alvo travado` / `"Ir para Câmera"`) e botão `#btn-briefing-confirm-start`.
  3. Overlay `#exam-start-overlay` sobre o alvo nos estados `'stabilizing'`, `'countdown'` (`3 → 2 → 1`), `'go'` (`"PISTA LIBERADA · ATIRE!"` por `700 ms`, `pointer-events: none`) e `'series_pause'`.

### Fase 3 — Estilos Nickelfox (Dark & Light Mode) e Responsividade
* **Arquivo:** `edit/src/style.css`
* **Entregas:**
  1. Estilos de `.exam-action-bar`, `.exam-briefing-*` e `.exam-start-overlay` (`.phase-stabilizing`, `.phase-countdown`, `.phase-go`).
  2. Suporte a `body.light-mode`, responsividade mobile (`<= 480px`) e aderência integral a `Regras/06_regras_de_visual.md`.

### Fase 4 — Testes Automatizados, Build Offline e Registro
* **Arquivos:** `test/test_frontend_diagnostics.py`, `Regras/historico_alteracoes.md`
* **Entregas:**
  1. Testes unitários validando HTML fora de `<details>`, regras visuais CSS, `getStageBriefingData()`, fluxo do modal, overlay `3 → 2 → 1 → ATIRE!` e diferenciação sonora `START` vs. detecção.
  2. Execução de `.venv/bin/pytest test/test_frontend_diagnostics.py test/test_plano26_aruco_autozoom_jspdf.py test/test_backend_and_cadence.py`.
  3. Build offline via `python3 edit/tools/gerenciador_projeto.py all` (`backup/src/`, `data/*.br`, `data/*.gz`, `android_app/www/`) e registro em `Regras/historico_alteracoes.md`.
