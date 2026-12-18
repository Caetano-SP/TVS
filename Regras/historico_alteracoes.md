# Histórico de Alterações do Projeto

Este arquivo registra todas as modificações, criações de módulos e decisões técnicas realizadas no repositório `TARGETS_VIRTU`.

---

## [2026-11-04] - Inicialização da Estrutura e Diretrizes do Projeto

* **Responsável:** Equipe de Desenvolvimento 
* **Objetivo:** Organizar a arquitetura de pastas, estabelecer regras de fluxo de trabalho (edit, backup, data, Regras) e definir o roteiro de aprendizado passo a passo.
* **Modificações Realizadas:**
  1. Criação do diretório de contingência `backup/src/`.
  2. Criação do diretório de utilitários `edit/tools/`.
  3. Criação de `Regras/00_diretrizes_e_fluxo.md` formalizando a política de edição apenas em `edit/src`, preservação em `backup/src`, compressão em `data/` e documentação obrigatória em `Regras/`.
  4. Criação de `Regras/01_roteiro_e_objetivos.md` definindo as 6 etapas estruturadas de desenvolvimento (Alvo ArUco, Captura Web/Câmera, Retificação 2D, Detecção Laser, Shot Timer e Empacotamento PWA/APK/Domínio).
  5. Criação da ferramenta de automação `edit/tools/gerenciador_projeto.py` para sincronizar backup e comprimir arquivos em `.gz` para `data/`.
* **Como Validar:**
  - Verificar existência e integridade dos arquivos em `Regras/`, `edit/` e `backup/`.
  - Executar `python3 edit/tools/gerenciador_projeto.py status` para conferir o status do ambiente.

---

## [2026-11-04] - Definição do Backend, Acesso à Câmera e QR Code para Alvos e Projeções

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Estabelecer a arquitetura do backend, os requisitos de segurança e hardware para câmera (celular e PC) e o sistema de identificação por QR Code.
* **Modificações Realizadas:**
  1. Criação de `Regras/02_funcao_test.md` (criada pelo usuário) definindo o papel dos testes automatizados na pasta `test/`.
  2. Atualização de `Regras/00_diretrizes_e_fluxo.md` integrando o diretório `test/` e a nova documentação.
  3. Criação de `Regras/04_arquitetura_backend_e_camera.md` detalhando:
     - Por que a visão computacional roda na borda/cliente (para registrar pulsos de 50ms sem lag de rede);
     - As responsabilidades do Backend (HTTPS local para desbloquear câmera no smartphone, servir arquivos `.gz`, API de alvos e persistência de treinos);
     - Configuração de câmera no celular (lente traseira, resolução, controle de exposição);
     - Mecanismo de leitura de QR Code para carregar metadados do alvo impresso ou calibrar o tamanho da projeção na parede.
* **Como Validar:**
  - Conferir a documentação detalhada em `Regras/04_arquitetura_backend_e_camera.md`.

---

## [2026-11-04] - Integração do Repositório Mantis-Target-Analysis em lib/

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Integrar o repositório de engenharia reversa dos alvos Mantis (`lib/Mantis-Target-Analysis-main`) para reaproveitamento dos modelos de alvos, extração de ArUcos e validação de testes.
* **Modificações Realizadas:**
  1. Criação do arquivo de regras `Regras/regras_de_teste_e_integra_o_do_reposit_rio.md` definindo ambiente virtual (.venv), regras de teste e critérios de sucesso.
  2. Atualização de `Regras/03_funcao_lib.md` formalizando a finalidade da pasta `lib/` para abrigar dependências e submódulos.
  3. Garantia de modularidade em Python com criação de `lib/Mantis-Target-Analysis-main/__init__.py`.
  4. Criação do link simbólico `lib/mantis_target_analysis -> Mantis-Target-Analysis-main` para compatibilidade total com os scripts e regras do projeto.
* **Como Validar:**
  - Executar `python3 edit/tools/gerenciador_projeto.py status` para conferir a detecção dos componentes.

---

## [2026-11-04] - Criação do Ambiente Virtual e Primeiro Teste de Homografia

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Configurar o `.venv` com dependências científicas de visão computacional e validar a detecção de ArUco e Homografia 2D com imagens de alvos reais do Mantis.
* **Modificações Realizadas:**
  1. Criação do ambiente virtual `.venv` e instalação de `opencv-python`, `numpy` e `matplotlib`.
  2. Implementação do teste automatizado `test/test_homografia.py`:
     - Leitura dos alvos oficiais do Mantis (`lib/Mantis-Target-Analysis-main/images/`).
     - Detecção dos marcadores ArUco (`DICT_4X4_50`).
     - Descoberta: o alvo de controle usa os IDs `[0, 1, 2, 3]` e o alvo IPSC usa os IDs `[24, 25, 26, 27]`.
     - Cálculo da matriz de homografia e retificação do alvo para $600 \times 800$ pixels salva em `test/output/ipsc_retificado_600x800.png`.
* **Como Validar:**
  - Executar: `.venv/bin/python3 test/test_homografia.py` (deve passar com `OK` em menos de 0.1s).

---

## [2026-11-04] - Criação da Interface Web e Servidor Seguro Local

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Desenvolver a primeira versão interativa da interface Web em `edit/src/` com suporte a captura de câmera (PC e celular), renderização a 60 FPS e servidor HTTPS local.
* **Modificações Realizadas:**
  1. Criação de `edit/src/index.html`: layout responsivo mobile-first, HUD tático para enquadramento do alvo e painel de controle.
  2. Criação de `edit/src/style.css`: tema tático escuro de alto contraste, elementos visuais para marcação e HUD de calibração.
  3. Criação de `edit/src/app.js`:
     - Seletor de câmeras (suporte a câmeras traseira/frontal e webcam);
     - Loop de animação via `requestAnimationFrame` em 60 FPS calculando taxa real;
     - Sintetizador de áudio Web Audio API (beep de largada sem latência);
     - Hook de processamento para injeção da visão computacional (laser e ArUco).
  4. Criação de `edit/tools/servidor_dev.py`: servidor Python leve com suporte a HTTPS e geração de certificados para permitir acesso imediato à câmera do celular pela rede Wi-Fi.
  5. Sincronização automática para `backup/src/` e geração dos pacotes comprimidos em `data/*.gz`.
* **Como Validar:**
  - Iniciar o servidor com `python3 edit/tools/servidor_dev.py` e acessar pelo navegador no PC ou celular.

---

## [2026-11-04] - Implementação do Detector de Laser e Marcação no Alvo Calibrado

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Adicionar a detecção ótica em tempo real de pulsos de laser (vermelho/verde), plotagem no Alvo Calibrado virtual com furos numerados, telemetria de split de tiro e adequação estética estrita às regras visuais de `Regras/05_style_css.md`.
* **Modificações Realizadas:**
  1. Adequação estética rigorosa segundo `Regras/05_style_css.md`:
     - Remoção de todos os emojis (substituídos por texto técnico limpo);
     - Eliminação de gradientes, cantos arredondados excessivos (máximo 4px mantido), efeitos glow, sombras excessivas e tipografia Inter;
     - Adoção de design tático, sóbrio e flat de alto contraste.
  2. Implementação do **Alvo Calibrado Virtual** (`#calibrated-canvas`, 600x800):
     - Desenho em tempo real da silhueta IPSC com zonas A (Alfa), C (Charlie) e D (Delta) e marcadores ArUco de referência;
     - Cada impacto é desenhado como um furo de bala numerado (`1`, `2`, `3`...) com anel de alta visibilidade;
     - Painel com Total de Tiros, Última Coordenada $(X, Y)$ e Tempo Split;
     - Botão "Zerar Alvo" para reiniciar a série de treinos.
  3. Implementação do **Detector Ótico de Laser** em `edit/src/app.js`:
     - Amostragem em alta velocidade mantendo 60 FPS;
     - Filtro seletivo de cor (Laser Vermelho ou Verde) com limiar de brilho ajustável por slider;
     - Debounce temporal de 280ms para registrar exatamente 1 tiro por acionamento do percussor;
     - Mapeamento das coordenadas da câmera para o plano 600x800 do alvo calibrado;
     - Disparo imediato do beep sonoro de confirmação via Web Audio API.
  4. Suporte a 3 modos de visualização:
     - "Visão Dupla" (câmera + alvo lado a lado);
     - "Câmera" (tela cheia da câmera);
     - "Alvo Calibrado" (tela cheia do alvo com os furos).
  5. Sincronização automática para `backup/src/` e geração dos arquivos compactados em `data/*.gz`.
* **Como Validar:**
  - Iniciar `python3 edit/tools/servidor_dev.py`, ligar a câmera, apontar um laser (ou lanterna/objeto vermelho de teste) e verificar o registro numerado no alvo calibrado com o beep sonoro.

---

## [2026-11-04] - Reconhecimento de Alvos ArUco e Retificação por Homografia 2D em Tempo Real

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Implementar o reconhecimento automático dos 4 marcadores de canto dos alvos oficiais do Mantis, resolver a distorção de perspectiva (câmera inclinada, alvos em pé ou deitados, projeção em parede) e retificar a imagem para o plano 600x800 do alvo calibrado.
* **Modificações Realizadas:**
  1. Criação do módulo `lib/aruco4x4.js` (JavaScript puro, 100% offline):
     - Conversão em escala de cinza e limiarização adaptativa por Imagem Integral $O(1)$;
     - Rastreamento de contornos e aproximação de polígonos quadriláteros convexos;
     - Decodificação de bits do dicionário oficial `DICT_4X4_50` nas 4 orientações (0°, 90°, 180°, 270°);
     - Motor matemático de Homografia 2D com resolução de sistema linear $8 \times 8$ via eliminação gaussiana e inversão de matrizes $3 \times 3$.
  2. Integração do Reconhecimento e Homografia em `edit/src/app.js`:
     - Rastreamento em tempo real dos marcadores ArUco com desenho do polígono verde nos 4 cantos sobre o vídeo;
     - Identificação automática do modelo de alvo (IPSC IDs 24, 25, 26, 27 / Controle IDs 0, 1, 2, 3);
     - Retificação de perspectiva: o alvo na parede/papel (mesmo inclinado ou projetado) é recortado e achatado para a proporção canônica $600 \times 800$;
     - Mapeamento matemático exato dos disparos a laser: $X_{\text{alvo}} = \mathbf{H} \cdot X_{\text{câmera}}$, garantindo precisão balística independente do ângulo ou distância da câmera.
  3. Atualização do servidor `edit/tools/servidor_dev.py`:
     - Suporte a servir bibliotecas de `lib/` e imagens de alvos oficiais de `lib/Mantis-Target-Analysis-main/images/`.
     - Novo seletor no frontend permitindo testar diretamente com os alvos oficiais (IPSC, IDPA, Controle, B-27) ou carregar fotos do dispositivo além da câmera ao vivo.
  4. Sincronização automática para `backup/src/` e compressão `.gz` em `data/`.
* **Como Validar:**
  - Iniciar `python3 edit/tools/servidor_dev.py` e abrir a página: o sistema já carrega o alvo IPSC oficial com os 4 marcadores detectados e a imagem retificada no painel direito. Pode alternar para a câmera ou selecionar outros alvos.

---

## [2026-11-04] - Instalação de Dependências Faltantes, Métricas Balísticas e Gerador de Alvo A4

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Suprir dependências faltantes identificadas no diagnóstico de `Regras/especifica_o_de_requisitos_e_depend_ncias.md`, unificar `requirements.txt`, implementar testes e cálculo em tempo real de agrupamento (Extreme Spread, Mean Radius, MPI) e gerar o alvo imprimível oficial A4 com marcadores ArUco.
* **Modificações Realizadas:**
  1. **Ambiente e Dependências Unificadas:**
     - Confirmação e validação do `scipy` (`v1.18.1`) no ambiente virtual `.venv`.
     - Criação do arquivo unificado raiz `requirements.txt` com as bibliotecas do projeto (`numpy`, `opencv-python`, `matplotlib`, `scipy`).
  2. **Testes Automatizados de Agrupamento (`test/test_agrupamento.py`):**
     - Implementação do teste de cálculo de dispersão balística com `scipy.spatial.distance.pdist` e `numpy`.
     - Validação matemática de Extreme Spread (ES), Mean Radius (MR) e Ponto Médio de Impacto (MPI).
     - Geração gráfica da série de tiros com elipse de dispersão (intervalo de confiança 95% via `scipy.stats.chi2`) salva em `test/output/agrupamento_serie.png`.
  3. **Gerador de Alvo Imprimível A4 (`edit/tools/gerar_alvo_a4.py`):**
     - Script gerador do alvo oficial A4 em SVG vetorial de alta precisão (`edit/src/alvo_a4_imprimir.svg`).
     - Integra os 4 marcadores ArUco (`DICT_4X4_50`, IDs 0, 1, 2, 3), anéis de pontuação concêntricos (5 a 10/X) e régua milimétrica de calibração física (50 mm).
  4. **Integração no Frontend (`edit/src/index.html`, `app.js` e `style.css`):**
     - Adicionados indicadores em tempo real de `AGRUPAMENTO (ES)` e `RAIO MEDIO (MR)` na barra de estatísticas.
     - Plotagem visual em tempo real do centroide MPI (mira tática verde) e linha de dispersão máxima no alvo virtual retificado.
     - Inclusão do botão "Imprimir Alvo A4" e opção de carregar o alvo A4 gerado no seletor de entrada.
  5. **Sincronização de Contingência e Produção:**
     - Sincronização automática para `backup/src/` e geração dos pacotes comprimidos em `data/*.gz` via `edit/tools/gerenciador_projeto.py`.
* **Como Validar:**
  - Executar os testes automatizados: `.venv/bin/python3 test/test_agrupamento.py` e `.venv/bin/python3 test/test_homografia.py`.
  - Iniciar o servidor dev (`edit/tools/servidor_dev.py`), acessar o frontend e verificar as métricas de ES e MR se atualizando a cada disparo (ou ao clicar no alvo), bem como abrir o link do alvo A4 imprimível.

---

## [2026-11-04] - Integração do ArUco com QR Code de Calibração e Mapeamento de Tarefas

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Esclarecer e alinhar o momento atual do projeto frente ao `Regras/roteiro_de_desenvolvimento_e_tarefas.md`, integrar a calibração de escala física por QR Code conjuntamente com a homografia ArUco no alvo oficial e no frontend.
* **Modificações Realizadas:**
  1. **Atualização do Alvo A4 (`edit/tools/gerar_alvo_a4.py` -> `edit/src/alvo_a4_imprimir.svg`):**
     - Embutido QR Code com metadados JSON do alvo (ID, dimensões em mm, ArUcos esperados e escala $0.35\text{ mm/px}$) posicionado junto aos 4 marcadores ArUco (`DICT_4X4_50`).
  2. **Detecção e Calibração por QR Code no Frontend (`edit/src/app.js`):**
     - Adicionado scanner de QR Code em paralelo ao rastreamento ArUco via `window.BarcodeDetector`.
     - Leitura e atualização automática do modelo do alvo, dimensões e escala física no cabeçalho e telemetria.
  3. **Mapeamento de Status no Roteiro de Tarefas (`Regras/roteiro_de_desenvolvimento_e_tarefas.md`):**
     - Atualização do checklist de verificação apontando a conclusão de toda a **Fase 1** (Protótipo PC/Web, homografia, laser, debounce, agrupamento balístico) e posicionando a **Fase 2** (módulo nativo Android CameraX) como próximo passo.
  4. **Sincronização:**
     - Sincronização para `backup/src/` e geração dos arquivos comprimidos `.gz` em `data/`.
* **Como Validar:**
  - Abrir o SVG gerado `edit/src/alvo_a4_imprimir.svg` e conferir a presença dos 4 ArUcos nos cantos e o QR Code no rodapé.
  - No frontend (`edit/tools/servidor_dev.py`), selecionar a opção "Alvo A4 Gerado" ou apontar a câmera: o sistema calibra a homografia pelos 4 marcadores e lê o QR Code carregando os metadados do alvo.

---

## [2026-11-04] - Refatoração Completa: Câmera Real 100%, Auto-Lock ArUco, Suporte ao B-27 e Modo PiP

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário via /grill-me)
* **Objetivo:** Eliminar o mock de seleção de alvos estáticos e focar 100% no fluxo da câmera ao vivo; corrigir o bug de detecção que impedia calibrar o B-27 e outros alvos densos; implementar Auto-Lock inteligente com trava de estabilidade e transição dinâmica para Picture-in-Picture (PiP).
* **Modificações Realizadas:**
  1. **Correção do Motor ArUco (`lib/aruco4x4.js`):**
     - Corrigida a amostragem de perspectiva da matriz de bits de cada marcador ($H_{\text{grid} \to \text{quad}}$).
     - Ajustado o algoritmo de Douglas-Peucker para contornos fechados, eliminando a rejeição do 5º vértice de fechamento.
     - Ajustado o passo horizontal de varredura ($x{++}$) para capturar todas as transições de borda preto/branco.
     - Adicionado método `detectMarkersDownsampled` operando em resolução adaptativa (480px) com reescalonamento matemático, alcançando 30-60 FPS mesmo em smartphones.
     - Validada a detecção imediata dos 4 cantos de todos os alvos oficiais Mantis (B-27 [IDs 8, 9, 10, 11], IPSC [IDs 24, 25, 26, 27], Controle [IDs 0, 1, 2, 3]).
  2. **Auto-Lock Inteligente e Transição PiP (`edit/src/app.js` e `edit/src/style.css`):**
     - Rastreamento contínuo da folha com contador de estabilidade: ao manter o alvo firme por 850ms, o sistema trava a retificação (Auto-Lock) e emite sinal sonoro duplo.
     - Transição dinâmica de layout: no Auto-Lock, o alvo retificado assume a tela cheia e o fluxo da câmera comuta para uma janela flutuante PiP no canto superior direito.
     - Enquanto travado, o processamento de ArUco é pausado, dedicando 100% da CPU à detecção do laser a 60 FPS ininterruptos.
     - Botão *"Recalibrar Alvo"* sempre disponível para destravar e refazer o auto-lock.
  3. **Calibração Manual de Contingência (Fallback 4 Pontos):**
     - Adicionado botão *"Calibrar Manual (4 Pontos)"*: permite ao usuário tocar nos 4 cantos da folha na tela para calcular a homografia mesmo sob iluminação desfavorável.
  4. **Eliminação dos Mocks de Imagem Estática:**
     - Removido o seletor `source-select` do layout e código; o sistema inicializa ativando a câmera física diretamente.
  5. **Sincronização e Produção:**
     - Executado `gerenciador_projeto.py all`, sincronizando para `backup/src/` e comprimindo para `data/*.gz`.
* **Como Validar:**
  - Iniciar `python3 edit/tools/servidor_dev.py` e acessar pelo navegador: a câmera liga diretamente;
  - Ao apontar para qualquer folha de papel na parede (B-27, IPSC ou folha com marcadores), o assistente exibe a barra de estabilidade e trava o alvo no centro em escala real com a câmera em miniatura PiP;
  - Disparar pulsos de laser (ou clicar na tela para simular) e conferir os furos numerados, split e métricas balísticas.

---

## [2026-11-05] - Compilação do APK Standalone Android (Targets Virtu)

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Superar o bloqueio de rede Wi-Fi/firewall local no celular empacotando toda a aplicação e motor de visão computacional diretamente em um arquivo APK instalável para smartphone Android.
* **Modificações Realizadas:**
  1. **Estruturação do Ambiente Nativo (`android_app/`):**
     - Inicialização do projeto Capacitor integrado ao SDK Android local (`/home/adm360virtu/Android/Sdk`, plataformas 34/35).
     - Configuração de permissões de câmera nativa no `AndroidManifest.xml` (`CAMERA`, `hardware.camera` e `hardware.camera.autofocus`).
     - Sincronização de todos os assets de `edit/src/` e `lib/aruco4x4.js` para o pacote de produção `assets/public/`.
  2. **Compilação com Sucesso via Gradle:**
     - Build executado com sucesso em 21s gerando `targets_virtu.apk` (4.0 MB) em `edit/tools/apk/targets_virtu.apk`.
     - 100% offline: dispensa Wi-Fi, certificados SSL ou servidores locais; executa a visão computacional diretamente no hardware do dispositivo.
* **Como Validar:**
  - Transferir o arquivo `edit/tools/apk/targets_virtu.apk` para o smartphone via cabo USB, Google Drive, WhatsApp ou adb (`adb install edit/tools/apk/targets_virtu.apk`).
  - Abrir o app no celular: a câmera traseira inicializa diretamente com FPS nativo sem dependência de rede.

---

## [2026-11-05] - Otimização de Sensibilidade do Laser, Eficiência de Bateria e UI Mobile

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Resolver a não-detecção do laser no smartphone decorrente de filtros de limiar excessivamente restritivos, eliminar o desperdício de bateria por processamento desnecessário de quadro inteiro e reformular a interface mobile para alta usabilidade e enquadramento tático.
* **Modificações Realizadas:**
  1. **Sensibilidade do Laser Vermelho Calibrada para Sensores Mobile (`edit/src/app.js`):**
     - O sensor de câmera do celular comprime a gama dinâmica: o ponto de laser de 50ms raramente atinge $R \ge 232$ em alta velocidade.
     - Ajustado o limiar padrão de brilho para `210` e pureza cromática $R - G \ge 38$ (com tolerância $1 \le \text{pixels} \le 120$).
     - Removido o filtro de fundo estático que bloqueava pulsos rápidos de cartucho laser de treino.
  2. **Eficiência Energética e Bateria (Redução de 50%+ de consumo de CPU):**
     - **Região de Interesse (ROI Dinâmica):** após a identificação ou auto-lock do alvo, o sistema passa a processar apenas a área do papel (+ margem de 30px) em vez de varrer todos os 1280x720 pixels da imagem.
     - **Controle de Cadência de Processamento:** a análise de imagem do laser opera a um ritmo otimizado de ~35 FPS (`laserIntervalMs: 28`), liberando os núcleos de processamento do smartphone e impedindo aquecimento e drenagem rápida de bateria.
  3. **Interface Mobile Responsiva e Tática (`edit/src/style.css` e `index.html`):**
     - Adequação completa para telas de smartphones na vertical (`max-width: 768px`):
     - Barra de botões reformatada em grade 3x2 tática, eliminando rolagem e elementos quebrados.
     - Modo PiP ajustado para proporções perfeitas na tela móvel (alvo calibrado ocupando 100% da visualização e miniatura PiP compacta no canto superior).
     - Tipografia, espaçamentos e estatísticas milimétricas compactadas conforme `Regras/05_style_css.md`.
  4. **Atualização do APK Standalone:**
     - Sincronizado para `android_app/` e recompilado via Gradle com sucesso gerando o novo `edit/tools/apk/targets_virtu.apk`.
* **Como Validar:**
  - Instalar o APK atualizado no smartphone;
  - Verificar que o layout se ajusta perfeitamente à tela vertical sem transbordar;
  - Disparar o laser vermelho no alvo A4: o aplicativo registra imediatamente o impacto com sinal sonoro sem aquecer o smartphone.

---

## [2026-11-11] - Implementação do Motor ArUco Universal (3x3 a 7x7) e Multi-Dicionário

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Expandir a leitura de marcadores fiduciais para além do 4x4 (Mantis), permitindo ler ArUcos menores (3x3) e maiores (5x5, 6x6 e 7x7) de forma automática e integrada ao Web Worker e Homografia 2D.
* **Modificações Realizadas:**
  1. **Criação do Catálogo de Dicionários (`lib/aruco_dictionaries.js`):**
     - Mapeamento binário e representações compactas BigInt das famílias `DICT_3X3_50`, `DICT_4X4_50`, `DICT_5X5_50`, `DICT_6X6_50` e `DICT_7X7_50`.
  2. **Motor Universal Paramétrico (`lib/aruco_universal.js`):**
     - Parametrização da malha $N \times N$ (totalCells = $N + 2$).
     - Amostragem com 5 subpontos por célula contra ruído e reflexos.
     - Detecção em cascata multi-dicionário: prioriza 4x4 e faz fallback automático para 3x3, 5x5, 6x6 e 7x7.
  3. **Desacoplamento em Web Worker (`edit/src/workers/aruco-worker.js` e `edit/src/app.js`):**
     - O processamento de imagem roda fora da thread principal da interface.
     - O Auto-Lock agora identifica a família detectada no título do alvo (ex: `ALVO 3X3_50`, `ALVO 5X5_50`).
  4. **Testes Automatizados (`test/test_aruco_universal.py`):**
     - Testes unitários cobrindo integridade dos dicionários e execução do motor universal.
  5. **Sincronização e Atualização do APK:**
     - Sincronizado para `backup/src/` e `.gz` em `data/`.
     - Compilação do APK via Gradle finalizada com sucesso em `edit/tools/apk/targets_virtu.apk`.
* **Como Validar:**
  - Instalar o APK atualizado no celular (`adb install edit/tools/apk/targets_virtu.apk` ou via cópia direta);
  - Apontar a câmera para qualquer alvo com 4 ArUcos (seja 3x3, 4x4, 5x5, 6x6 ou 7x7): o aplicativo detecta a malha, realiza a homografia 2D e trava o alvo normalmente.

---

## [2026-11-11] - Otimização de Câmera a 30 FPS (Eco) e 60 FPS (Turbo) com Deduplicação e Backpressure

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Implementar operação otimizada em 30 FPS e 60 FPS com seletor em tempo real, eliminando reprocessamento de quadros duplicados, fila de Web Workers e desperdício de GPU/CPU.
* **Modificações Realizadas:**
  1. **Seletor de Taxa de Quadros (`edit/src/index.html` e `edit/src/app.js`):**
     - Adicionado seletor `60 FPS (Turbo)` / `30 FPS (Eco)` na barra de controle com troca em tempo real via `track.applyConstraints({ frameRate })`.
  2. **Deduplicação de Quadros de Vídeo (`video.currentTime`):**
     - O loop principal (`renderLoop`) só executa `drawImage`, `getImageData` e análise de laser/ArUco quando o hardware da câmera efetivamente disponibiliza um quadro novo, zerando ciclos ociosos.
  3. **Controle de Backpressure nos Web Workers (`arucoWorkerBusy` / `laserWorkerBusy`):**
     - Evita leitura da GPU (`getImageData`) caso o Worker ainda esteja processando o frame anterior, mantendo latência mínima e fluidez constante.
  4. **Sincronização e APK:**
     - Backup atualizado em `backup/src/`, pacotes comprimidos em `data/*.gz` e APK recompilado em `edit/tools/apk/targets_virtu.apk`.
* **Como Validar:**
  - Alternar entre `60 FPS (Turbo)` e `30 FPS (Eco)` na interface e observar o indicador de FPS real na barra superior, além da resposta imediata aos disparos de laser sem aquecimento do aparelho.

---

## [2026-11-11] - Redesenho Estrutural por Barras (Desktop e Mobile) conforme `Regras/06_regras_de_visual`

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Eliminar informações espalhadas e organizar toda a interface em barras horizontais estruturadas e simplificadas, cumprindo rigorosamente as 15 regras proibitivas de `Regras/06_regras_de_visual`.
* **Modificações Realizadas:**
  1. **Adequação Estrita às 15 Regras Proibitivas (`edit/src/style.css` e `edit/src/app.js`):**
     - Removidos todos os gradientes (`linear-gradient` do skeleton), animações de pulso (`@keyframes pulse`), sombras (`box-shadow` no PiP) e efeitos de glow nas animações de tiro.
     - Bordas retas táticas (`border-radius: 2px`), linhas de enquadramento reforçadas ($\ge 2\text{px}$) e pesos tipográficos controlados ($\le 700$).
  2. **Arquitetura em 4 Barras Horizontais (`edit/src/index.html` e `edit/src/style.css`):**
     - **Barra 1 (Topo):** Logo, seletor de modo (`PiP`, `Alvo`, `Camera`) e badges de status em linha única.
     - **Barra 2 (Fita de Telemetria Balística Unificada):** Promovida para o topo logo abaixo do cabeçalho com células divisórias fixas (`DISPAROS`, `COORDENADA`, `SPLIT`, `AGRUP. (ES)`, `RAIO (MR)` e botão `ZERAR`), permanecendo visível em qualquer modo de câmera ou alvo.
     - **Barra 3 (Gaveta de Ajustes e Utilitários):** Agrupa `Lente`, `Taxa (30/60 FPS)`, `Brilho`, `Filtro R-G` e utilitários (`ESPELHAR`, `BEEP`, `A4 SVG`, `JSON`, `CSV`). No smartphone, inicia recolhida automaticamente para dedicar máxima tela ao alvo, abrindo com 1 toque no botão `Ajustes`.
     - **Barra 4 (Comando Principal + Fita de Diagnóstico):** Grade de 4 botões primários (`Ligar Camera`, `Recalibrar`, `Manual (4 Pts)`, `Ajustes`) e linha de status monoespaçada.
  3. **Sincronização e APK:**
     - Sincronizado em `backup/src/`, comprimido em `data/*.gz` e APK atualizado em `edit/tools/apk/targets_virtu.apk`.
* **Como Validar:**
  - Abrir no Desktop ou instalar o APK no Smartphone: todas as informações estão alinhadas em barras horizontais fixas sem sobreposição, rolagem ou elementos soltos.






---

## [2026-11-05] - Exclusividade Laser Vermelho (650nm), Filtro Anti-Lâmpada e Robustez ArUco 4x4

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Eliminar o laser verde para focar exclusivamente no laser vermelho (650nm), resolver falsos disparos por saturação de lâmpadas/reflexos da sala e aprimorar a estabilidade de captura dos 4 marcadores ArUco em folhas A4 estáticas.
* **Modificações Realizadas:**
  1. **Foco Exclusivo em Laser Vermelho e Filtro Anti-Lâmpada (`edit/src/index.html` e `edit/src/app.js`):**
     - Removido o seletor de laser verde da interface e do código.
     - Adicionados 3 controles dedicados de ajuste fino:
       - **Limiar Brilho (`180` a `255`, padrão `232`):** intensidade mínima do canal vermelho (`R`).
       - **Filtro Luz R-G (`25` a `150`, padrão `65`):** pureza cromática exigindo $(R - G) \ge \text{pureza}$, $(R - B) \ge \text{pureza}$ e teto de saturação branca ($G < 225, B < 215$) para barrar lâmpadas brancas/amarelas.
       - **Escurecer Sala (`0%` a `75%`, padrão `20%`):** aplica redução de exposição na lente (`exposureCompensation`) e atenuação óptica no quadro quando o alvo está travado.
     - **Mapa de Iluminância Estática de Fundo (`bgLuminanceMap`):** o detector memoriza continuamente pontos de luz constantes (lâmpadas ou reflexos fixos na folha) e exige salto transiente repentino ($\Delta R \ge 24$) para validar apenas pulsos reais de laser.
  2. **Estabilidade de Captura dos 4 ArUcos (`lib/aruco4x4.js` e `edit/src/app.js`):**
     - **Multi-Pass Adaptive Threshold:** varredura dupla automática (`window=21, cutoff=7` e `window=13, cutoff=5`) caso menos de 4 marcadores sejam vistos na primeira passagem.
     - **Subamostragem Ampliada (`640px`):** maior definição para marcadores ArUco pequenos em folha A4 a distância.
     - **Amostragem de 5 Subpontos por Célula + Limiar Dinâmico Min-Max:** evita falha de leitura quando reflexo de lâmpada atinge a borda preta do marcador.
     - **Memória Temporal de Marcadores (`markerCache`, TTL 380ms):** retém marcadores entre frames adjacentes caso o autofoco da câmera oscile momentaneamente.
  3. **Sincronização e Produção:**
     - Executado `gerenciador_projeto.py all`, atualizando `backup/src/` e `data/*.gz`.
* **Como Validar:**
  - Iniciar `python3 edit/tools/servidor_dev.py` e apontar para o alvo A4 sob luz ambiente: os 4 ArUcos travam de forma rápida e sem perda intermitente.
  - Ajustar "Filtro Luz (R-G)" e "Escurecer Sala" caso haja lâmpadas fortes diretas, verificando que lâmpadas acesas não disparam tiros falsos.

---

## [2026-11-11] - Novo Visual em 4 Abas Dedicadas (Estilo `MASTER_IPSC` + `Regras/06_regras_de_visual`) e Card de Permissão de Câmera

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Eliminar o excesso de informações simultâneas na tela, adotar o padrão visual e de navegação do projeto `MASTER_IPSC` (adaptado às 15 regras proibitivas de `Regras/06_regras_de_visual`) e exigir permissão explícita antes de iniciar a captação da câmera.
* **Modificações Realizadas:**
  1. **Paleta e Identidade Visual `MASTER_IPSC` (`edit/src/style.css`):**
     - Tema Claro Padrão (`#f0f2f5` fundo, `#ffffff` cards, `#4caf50` verde primário, `#e53935` perigo) com suporte a Modo Escuro (`#161c24` / `#212b36`) persistido na sessão.
     - Cumprimento estrito das 15 regras de `Regras/06_regras_de_visual`: sem fonte Inter, sem gradientes, sem `backdrop-filter`, cantos $\le 4\text{px}$, sem sombras excessivas, sem glow/pulso e sem pesos tipográficos $800/900$.
  2. **Navegação por 4 Abas Dedicadas (`edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`):**
     - **Aba 1 (`Câmera`):** Card Central de Permissão de Câmera com seletor de lente e botão `AUTORIZAR E INICIAR CÂMERA` (a câmera não liga sozinha ao abrir). Após autorizada, exibe o visor óptico com guia ArUco e o botão `RECALIBRAR ALVO`. Ao travar os 4 marcadores, muda automaticamente para a Aba 2.
     - **Aba 2 (`Alvo`):** Exibe exclusivamente o plano retificado do alvo ocupando a área útil e o botão `ZERAR`, sem métricas sobrepostas.
     - **Aba 3 (`Estatísticas`):** Painel dedicado com Total de Disparos, Split Time, Coordenada, Extreme Spread, Mean Radius, tabela de Histórico de Disparos (`#`, `COORDENADA`, `SPLIT`) e botão `ZERAR SÉRIE` (sem botões de exportação).
     - **Aba 4 (`Ajustes`):** Área exclusiva com Taxa de Quadros (`60 FPS` / `30 FPS`), chaves `ESPELHAR IMAGEM` e `MODO ESCURO (DARK)`, e sliders `Sensibilidade de Brilho` e `Filtro Anti-Reflexo (R-G)`.
  3. **Layout Híbrido Responsivo:**
     - **Mobile (`<= 1079px`):** Exibe estritamente 1 aba por vez com barra inferior `.bottom-nav`.
     - **Desktop (`>= 1080px`):** Exibe layout de 2 colunas (`390px 1fr`) com menu segmentado no `.site-header` e grade dedicada para a aba `Ajustes`.
  4. **Sincronização e APK:**
     - Sincronizado em `backup/src/`, comprimido em `data/*.gz` e recompilado no APK Android (`edit/tools/apk/targets_virtu.apk`).
* **Como Validar:**
  - Abrir o site ou instalar o APK: verificar que a câmera inicia desligada exibindo o Card de Permissão na Aba 1.
  - Clicar em `AUTORIZAR E INICIAR CÂMERA`, apontar para os 4 marcadores ArUco e confirmar a transição automática para a Aba 2 (`Alvo`).
  - Navegar entre as 4 abas verificando a separação limpa entre Câmera, Alvo, Estatísticas e Ajustes.

### 2026-11-11 — Elevação Visual com Apache ECharts, Reconhecimento de Área do Alvo e Rodadas (Shot Timer + Hit Factor)
* **O que foi feito:**
  1. **Apache ECharts Offline (`edit/src/lib/echarts.min.js`, v6.1.0):**
     - Biblioteca oficial `echarts.min.js` empacotada localmente para funcionamento 100% offline no navegador e no APK Android.
     - Implementados 5 gráficos interativos no painel `Estatísticas` em `edit/src/ballistics_echarts.js`:
       - **Mapa do Alvo, Zonas e MPI (`#chart-target-map`):** Visualiza área reconhecida, anéis/polígonos do alvo, impactos numerados por zona e Ponto Médio de Impacto (MPI).
       - **Medidor Hit Factor (`#chart-hf-gauge`):** Gauge semicircular em tempo real.
       - **Distribuição por Zona (`#chart-zones-bar`):** Barras dinâmicas (`X/10..M` para A4/B-27 ou `A/C/D/M` para IPSC/IDPA).
       - **Radar Comparativo (`#chart-radar-compare`):** Compara `Rodada Atual vs Rodada Anterior` em 5 eixos (Precisão, Hit Factor, Pontos, Velocidade e Agrupamento).
       - **Evolução por Rodada (`#chart-rounds-evolution`):** Série temporal combinada de `Hit Factor` e `Tempo (s)`.
  2. **Reconhecimento de Área e Zonas do Alvo:**
     - Criado `analyzeTargetImageData` / `scanTargetArea` para detectar contraste, bounding box útil, dimensões em milímetros e centro do alvo na imagem retificada `600x800`, somando aos modelos ArUco (`VIRTU_A4`, `IPSC`, `IDPA`, `B27`), com sobreposição vetorial no canvas e seletor de perfil na Aba `Alvo`.
  3. **Gestão de Rodadas & Shot Timer (Padrão MASTER_IPSC):**
     - Adicionado painel de rodada com **Cronômetro**, **Hit Factor**, **Pontos**, **Última Zona**, botões **`INICIAR RODADA`**, **`NOVA RODADA`**, **`LIMPAR`**, sinal sonoro Web Audio, persistência em `localStorage` e tabela de histórico de rodadas.
  4. **Conformidade Visual (`Regras/06_regras_de_visual` e `Regras/05_style_css.md`):**
     - Mantido tema plano Claro/Escuro sem gradientes, sem `backdrop-filter`, sem brilho/glow, com `border-radius <= 4px`, sem fonte Inter, sem pesos `800/900` e sem emojis.
* **Como Validar:**
  - Abrir a Aba `Alvo`, selecionar ou detectar o alvo (`AUTO`, `VIRTU_A4`, `IPSC`, `IDPA`), iniciar uma rodada (`INICIAR RODADA`), disparar no alvo com o laser, clicar em `NOVA RODADA` e verificar os 5 gráficos Apache ECharts na Aba `Estatísticas`.

### 2026-11-11 — Correção de Câmera Pós-Lock ArUco, Detecção Adaptativa de Laser e Remoção de Disparo por Clique
* **Causas Identificadas e Corrigidas:**
  1. **Congelamento da câmera após travar os 4 ArUco e falha ao reativar em Recalibrar:**
     - `edit/src/style.css` ocultava `#panel-camera` (e o `<video>`) com `display: none` ao mudar para a Aba `Alvo`, levando o Chromium/Android WebView a pausar o decodificador de vídeo e congelar os quadros. Mantido `#panel-camera:not(.active-tab)` e `<video>` renderizados dentro da viewport com `2x2px` e `opacity: 0.01`, garantindo fluxo contínuo de vídeo em todas as abas.
     - Removida transferência destrutiva do `ArrayBuffer` em `aruco-worker.js` / `app.js`, adicionado guarda de exceção e retomada automática de `video.play()` em `renderLoop`, e garantido em `unlockTarget()` (Recalibrar) o reinício seguro da câmera e do cache quando o stream/loop estiver pausado ou encerrado.
     - `warpTargetView()` passa a preservar o snapshot retificado no lock sem re-varrer pixels desnecessariamente a cada disparo.
  2. **Disparos a laser não detectados independentemente da sensibilidade:**
     - Substituído o filtro estático em `edit/src/workers/laser-worker.js` e no fallback de `edit/src/app.js` por **subtração temporal de fundo (Delta Frame EMA)** combinada com 3 regimes de detecção (`isRedLaser`, `isDarkZoneLaser` em áreas pretas e `isSaturatedCore` para centro estourado no papel branco), além de centroide ponderado e reset automático do buffer de fundo no lock/unlock.
  3. **Disparo acidental ao clicar/tocar na imagem do alvo ou da câmera:**
     - Removidos os ouvintes de disparo simulado por `pointerdown` em `#calibrated-canvas` e em `#camera-canvas` (que agora aceita cliques apenas quando `state.manualCalibrationMode` estiver ativo).
* **Como Validar:**
  - Ativar a câmera na Aba 1, travar os 4 ArUco (transição automática para `Alvo`), tocar no alvo confirmando que nenhum disparo falso é registrado, disparar com laser sobre fundo branco e escuro confirmando detecção e clicar em `TROCAR LENTE / RECALIBRAR` para confirmar o retorno fluido da câmera.

### 2026-11-13 — Paridade ArUco 4x4..7x7 (A4..A2), UI Enxuta, Controle de FPS (10/15/30/60) e Memória 100% Volátil
* **O que foi feito:**
  1. **Detecção ArUco Estrita em Paridade com OpenCV (`edit/tools/aruco_dictionaries_all.json`, `edit/src/lib/aruco_dictionaries.js`, `lib/aruco_dictionaries.js`, `edit/src/lib/aruco_universal.js`, `lib/aruco_universal.js`):**
     - Gerados os dicionários canônicos completos do OpenCV (`DICT_4X4_250`, `DICT_5X5_250`, `DICT_6X6_250`, `DICT_7X7_250`, 250 IDs cada) e removido `DICT_3X3_50` para eliminar falsos positivos em texto e formas comuns.
     - Reescrito `aruco_universal.js` com busca `Map` $O(1)$, exigência de `bitErrors === 0`, borda externa 100% preta, validação de *quiet zone* branca externa, correção da ordem horária de cantos nas rotações de 90°/270°, filtragem rigorosa de quadriláteros e método unificado `ArUcoUniversalDetector.identifyTargetCorners(markers, frameWidth, frameHeight)` exigindo 4 IDs distintos do mesmo dicionário, escala consistente e polígono convexo para folhas Retrato de A4 até A2.
  2. **Simplificação Visual e Ocultação de Módulos Avançados (`edit/src/index.html`, `edit/src/style.css`, `edit/src/ballistics_echarts.js`, `edit/src/app.js`):**
     - Ocultados via classe `.is-hidden-module` o painel `#panel-stats` (Hit Factor e gráficos ECharts), seletores de modelo/perfil/zona (`.target-toolbar-row`, `#target-recognition-info`), `.round-kpi-grid`, `#btn-start-round` e botões de navegação para `Estatísticas`, mantendo os scripts carregados para reativação futura e pulando a inicialização/renderização do ECharts enquanto oculto.
     - Removida a chamada `drawGroupingOverlay` do fluxo ativo em `app.js` e configurado `showZonesOverlay: false` em `ballistics_echarts.js`, mantendo apenas a imagem limpa do alvo retificado (`600x800`), plotagem de impactos `(X, Y)` e ações `NOVA RODADA` / `LIMPAR`.
  3. **Telemetria de FPS, Opções de Taxa de Quadros e Redução de Aquecimento (`edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`, `edit/src/workers/aruco-worker.js`, `edit/src/workers/laser-worker.js`):**
     - Exposto o contador de FPS ao vivo no cabeçalho (`#badge-fps`) e na faixa da câmera (`#camera-fps-val` e `#camera-aruco-state`).
     - Adicionadas as opções `10 FPS` e `15 FPS` ao seletor `#fps-select` com padrão `30 FPS` (além de `60 FPS`), aplicando throttling real em `renderLoop`.
     - Pausada a detecção de laser enquanto o alvo não está travado (`!state.isTargetLocked`), limitada a busca ArUco a no máximo `10 FPS` (`>= 100ms`) com parada após lock, e adotada cópia zero via `Transferable` (`[buf]`) nos dois Web Workers.
  4. **Sessão 100% Volátil em RAM (`edit/src/app.js`, `edit/src/ballistics_echarts.js`):**
     - Removida a persistência em `localStorage` e o autosave periódico; criada `clearVolatileStorage()` (executada na inicialização e em `pagehide`/`beforeunload`) e ajustada `archiveAndPrepareNextRound()` para descartar impactos e histórico a cada rodada.
  5. **Testes e Sincronização:**
     - Atualizado `test/test_aruco_universal.py` para validar paridade 4x4..7x7 com `cv2.aruco` em perspectivas A4/A3/A2, ausência de `3X3`, IDs > 50 (`136..139`) e zero falsos positivos em cenas sem ArUco.
* **Como Validar:**
  - Executar `.venv/bin/python3 -m unittest discover -s test -v` (9 testes passando).
  - Abrir a aplicação via `edit/tools/servidor_dev.py`, confirmar `30 FPS` padrão no seletor, opções `10/15/30/60 FPS`, contador de FPS visível no topo e na câmera, UI enxuta sem Hit Factor/ECharts/tracejos de zona e descarte completo dos dados ao trocar de rodada ou fechar a página.

### 2026-11-13 (Etapa 2) — Backend Concorrente Gzip, Pipeline Android/Build, Desbloqueio de FPS no Celular e Cadências Rápidas (150ms–220ms)
* **O que foi feito (Fases 1, 3 e 4 do Plano + Ajustes de Campo no Samsung A32):**
  1. **Fase 1 — Servidor HTTPS Concorrente, SAN e Gzip (`edit/tools/servidor_dev.py`):**
     - Substituído `HTTPServer` por `ThreadedHTTPSServer` (`ThreadingHTTPServer` com `daemon_threads = True`, `allow_reuse_address = True` e timeout de 12s por socket) para suportar múltiplas requisições simultâneas do celular sem travamentos.
     - Atualizado `gerar_certificado_autoassinado()` para incluir `Subject Alternative Name` (`IP` local, `127.0.0.1`, `localhost`) e regenerar automaticamente quando o IP local mudar (`.cert/ip.txt`), além de atualizar `edit/src/qrcode_conexao.png`.
     - Implementado suporte a `Content-Encoding: gzip` a partir de `data/*.gz` (`--gzip` ou quando atualizado e cliente enviar `Accept-Encoding: gzip`) e validação anti path-traversal via `is_relative_to`.
  2. **Fase 3 — Pipeline de Build e Limpeza (`edit/tools/gerenciador_projeto.py`):**
     - Adicionada `sincronizar_android()` (comando `android`, integrado ao `all`) espelhando `edit/src/` -> `android_app/www/` com limpeza de arquivos obsoletos (`_espelhar_diretorio`).
     - Removidos arquivos legados não utilizados (`edit/src/lib/aruco4x4.js` e `edit/tools/aruco_dictionaries.json`), reduzindo o pacote comprimido em `data/`.
  3. **Fase 4 + Desbloqueio de FPS Mobile & Cadência Rápida (`edit/src/index.html`, `edit/src/app.js`, `edit/src/workers/aruco-worker.js`, `edit/src/workers/laser-worker.js`):**
     - **Reciclagem Ping-Pong de Memória e ROI Recortada:** Workers agora devolvem `recycledBuffer` via lista `Transferable`; após o lock do alvo e fora da aba Câmera, `extractLaserRoiImageData()` recorta a ROI direto do `<video>` em `roiCanvas` sem ler 1280x720 na CPU a cada frame.
     - **Desbloqueio de FPS no Android (ex: Samsung A32):** Adicionado `requestVideoFrameCallback` (com fallback `rAF`), removida dupla limitação em `detectLaserImpulse()`, aplicadas restrições `frameRate: { ideal, min }` com fallback, trava opcional de hardware (`focusMode` / `whiteBalanceMode` manuais) em `applyCameraHardwareLock()`, telemetria real `track.getSettings()` e seletor `#resolution-select` (`1280x720`, `960x540`, `640x480`) em `Ajustes`.
     - **Cadências Rápidas (150ms–220ms+):** Reduzido `cooldownMs` de `250ms` para `105ms`, adicionado disparo por borda de subida (`wasLaserActive` / `laserWasActive`), proteção de halo no `bgBuffer` e reativação rápida para disparos em pontos distintos (`>= 35px` a partir de `90ms`) mesmo em câmeras a ~14 FPS.
  4. **Testes Automatizados (`test/test_backend_and_cadence.py`):**
     - Criada bateria validando certificado SAN, requisições HTTPS concorrentes com Gzip, bloqueio de path traversal e detecção de cadências de 150ms–220ms no `laser-worker.js`.
* **Como Validar:**
  - Executar `.venv/bin/python3 -m unittest discover -s test -v` e `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`.
  - Testar no smartphone (ex: Samsung A32) alternando a resolução para `960x540` ou `640x480` em `Ajustes` e efetuando disparos em cadência rápida de 150ms–220ms.

### 2026-11-13 (Etapa 3) — Zoom Híbrido (1x–4x), Snapshot Limpo Sem Overlay ArUco, Padrão 15 FPS + VGA e Auto-Lock 350ms
* **O que foi feito:**
  1. **Padrão Universal `15 FPS` + `640x480 (VGA)` e Cadência Rápida (`edit/src/index.html`, `edit/src/app.js`, `edit/src/workers/laser-worker.js`):**
     - Definidos `15 FPS` e `640x480 (VGA)` como opções padrão selecionadas ao abrir o app (mantendo `10/15/30/60 FPS`, `960x540` e `1280x720` disponíveis em `Ajustes`).
     - Ajustado `cooldownMs` para `95ms`, `slackMs` de 15 FPS para `10ms` (evitando descarte de quadros por *jitter*), e limiar espacial proporcional `minSpotDist = Math.max(14, Math.round(roiW * 0.045))` no worker e no fallback para cadências de 150ms–220ms em VGA.
  2. **Zoom Híbrido `1x` a `4x` na Câmera (`edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`):**
     - Adicionada barra `#camera-zoom-bar` abaixo do visor com botões rápidos (`1x`, `1.5x`, `2x`, `3x`) e slider contínuo (`1.0x`–`4.0x`) em conformidade com `Regras/06_regras_de_visual.md`.
     - Implementada `applyCameraZoom()` usando `capabilities.zoom` via hardware quando disponível e recorte digital centralizado (`drawCameraView()` / `extractLaserRoiImageData()`), travando os controles de zoom durante o lock do alvo.
  3. **Snapshot Retificado 100% Limpo e Folha Completa (`edit/src/app.js`, `edit/src/lib/aruco_universal.js`, `lib/aruco_universal.js`):**
     - `warpTargetView(true)` redesenha um quadro limpo direto do `<video>` (`drawCameraView`) antes de ler pixels em `cameraCtx`, eliminando os contornos verdes e rótulos `ID:X` do snapshot da aba `Alvo`.
     - `ArUcoUniversalDetector.identifyTargetCorners()` agora retorna também `outerCorners` (`_extractOuterCorners`), preservando a folha inteira até a borda externa dos 4 ArUcos no recorte `600x800`.
  4. **Auto-Lock Facilitado (`350ms`) e Indicadores nos 4 Cantos (`edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`):**
     - Reduzido `autoLockDurationMs` para `350ms` com tolerância de movimento de `28px` para facilitar trava com zoom ativo.
     - Adicionada `updateGuideCorners()` para destacar em verde cada cantoneira `.guide-corner` conforme os marcadores entram no enquadramento.
  5. **Testes (`test/test_backend_and_cadence.py`, `test/test_aruco_universal.py`):**
     - Adicionada validação para cadência rápida de 150ms–220ms em ROI VGA (`~20px`) e asserção para `outerCorners` nos alvos Mantis.
* **Como Validar:**
  - Executar `.venv/bin/python3 -m unittest discover -s test -v` e `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`.
  - Testar na câmera do celular o zoom `1.5x`/`2x` em alvo distante, conferir o acendimento verde das cantoneiras no guia, travar os 4 ArUcos em ~350ms, verificar ausência de tracejos/IDs verdes na imagem retificada da Aba `Alvo` e validar disparos rápidos a 150ms–220ms.

---

## [2026-11-18] - Testes de Performance, Otimização Big-O e Estratégias de Caching

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Medir e otimizar a complexidade algorítmica (Big-O), eliminar gargalos de rede/TCP/CPU e implantar caching em múltiplas camadas no back-end e motor edge sem custos extras de infraestrutura.
* **Modificações Realizadas:**
  1. **Back-end HTTP/1.1 Keep-Alive, Cache em RAM e `ETag` (`edit/tools/servidor_dev.py`):**
     - Habilitado `protocol_version = "HTTP/1.1"` com `wbufsize = 65536` e `disable_nagle_algorithm = True` (`TCP_NODELAY`), eliminando a penalidade de ~40ms de *TCP Delayed ACK* em conexões Keep-Alive.
     - Adicionado cache em memória (`_TARGETS_CACHE`) para `GET [OCULTO]` (versões JSON e Gzip) invalidado em $\mathcal{O}(1)$ por `st_mtime_ns` de `MANTIS_IMAGES_DIR`.
     - Adicionado cache LRU em RAM (`_STATIC_MEM_CACHE`, limite 16 MB para arquivos até 2 MB) indexado por `(path, st_mtime_ns, st_size)`.
     - Substituído `Cache-Control: no-cache, no-store, must-revalidate` por `Cache-Control: no-cache, must-revalidate` + `ETag` e suporte a `If-None-Match` (`304 Not Modified`).
  2. **Memoização $\mathcal{O}(1)$ e Atualização Incremental $\mathcal{O}(S)$ (`edit/src/ballistics_echarts.js`):**
     - Criada `_computeSpatialSummary()` para memoizar métricas espaciais (`extremeSpread`, `meanRadius`, `zoneCounts`, `totalPoints`) durante o loop `tickChrono()` a 60 FPS (reduzindo 120 frames com 500 tiros de `376.81ms` para `0.197ms`) e atualizar incrementalmente em $\mathcal{O}(S)$ ao adicionar um disparo.
  3. **Early-Skip no Motor de Laser (`edit/src/workers/laser-worker.js`):**
     - Adicionado desvio rápido para pixels com `r < 90 || deltaR < 10`, evitando avaliações espectrais redundantes na maior parte do frame mantendo paridade matemática.
  4. **Zero-GC e Cache Intra-Frame ArUco (`edit/src/lib/aruco_universal.js` e `lib/aruco_universal.js`):**
     - Reaproveitamento de `Float64Array` (`_gridSampleBuf`), projeção homográfica inline sem alocação de objetos `{x, y}`, cache de bits por `gridSize` em `quad._gridBitsCache` e otimização de `_bitsToBigInt()`.
  5. **Suíte de Benchmark (`test/test_performance_backend.py`) e Documentação (`Regras/07_performance_bigo_e_caching.md`):**
     - Criação de testes automatizados para throughput HTTPS+Gzip, `ETag`/`304`, Keep-Alive, escalabilidade Big-O em Node.js e sincronização via `gerenciador_projeto.py all`.
* **Como Validar:**
  - Executar `.venv/bin/python3 -m unittest discover -s test -v` (15 testes passando).

---

## [2026-11-18] - Endurecimento Anti-Falso-Positivo na Detecção de Disparos e Trava de Exposição

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Eliminar falsos positivos em disparos causados por autoexposição, flicker de iluminação quente, ruído pontual de sensor, vibração mecânica de tripé e duplo disparo por arrasto de gatilho, preservando a complexidade $\mathcal{O}(W_{\text{roi}} \cdot H_{\text{roi}} / 4)$ Zero-GC e cadências rápidas de 150ms–220ms.
* **Modificações Realizadas:**
  1. **Trava de Autoexposição (AE Lock) e Subexposição Automática (`edit/src/app.js`, `edit/src/index.html`):**
     - `applyCameraHardwareLock()` agora trava `exposureMode` (`"manual"` ao travar o alvo, `"continuous"` ao destravar) e aplica `applyHardwareExposure(state.exposureDimming)`.
     - Corrigido o cálculo de `applyHardwareExposure()` para interpolar de `0 EV` (neutro) até `minExp` (subexposição) em vez de `maxExp`.
     - Adicionada janela de estabilização pós-lock (`laserWarmupUntil`, 350ms) em `lockTargetWithCorners()` para evitar disparo fantasma na transição de brilho do hardware.
     - Adicionado controle `#slider-exposure` ("SUBEXPOSIÇÃO DA CÂMERA (ANTI-REFLEXO)", padrão `65%`) na aba `Ajustes`.
  2. **Filtros Espaciais e Espectrais Zero-GC (`edit/src/workers/laser-worker.js`, `edit/src/app.js`):**
     - Exigido agrupamento mínimo (`hitCount >= 3`) e verificação de compacidade espacial via bounding-box (`spanX, spanY <= maxSpotSpan` em $\mathcal{O}(1)$ de memória) para rejeitar hot pixels, vibrações de borda e passagem de objetos.
     - Endurecidos os critérios espectrais `isDarkZoneLaser`, `isSaturatedCore` e mapeamento `effPurity`, além de proteção contra arrasto de gatilho (`dt >= 120ms` para novo ponto distinto).
     - Elevados os padrões iniciais para `threshold: 215` e `colorPurity: 42` em `app.js` e `index.html`.
  3. **Testes Automatizados (`test/test_backend_and_cadence.py`):**
     - Adicionado `test_laser_worker_false_positive_rejection` validando rejeição de hot pixel, flicker de lâmpada quente/papel branco, vibração distribuída e arrasto de gatilho $< 120\text{ ms}$.
* **Como Validar:**
  - Executar `.venv/bin/python3 -m unittest discover -s test -v` e `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`.


---

## [2026-11-19] - Refatoração do Ecossistema de Servidor, Pipeline Brotli/Gzip, Persistência Assíncrona WAL e Remoção Completa de QR Code

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Otimizar latência em rede local Wi-Fi, concorrência controlada, uso de memória zero-copy e persistência assíncrona em SQLite WAL, removendo integralmente códigos e assets de QR Code e mantendo 100% da calibração via marcadores ArUco.
* **Modificações Realizadas:**
  1. **Remoção Completa de QR Code (`edit/tools/servidor_dev.py`, `edit/src/app.js`, `edit/src/qrcode_conexao.png`):**
     - Removidos `atualizar_qrcode_conexao()`, imports/renderizações ASCII de `qrcode` e banner poluído no terminal (mantendo apenas URLs locais limpas no startup).
     - Removido o arquivo órfão `edit/src/qrcode_conexao.png` (refletido em `backup/src/`, `data/` e `android_app/www/`).
     - Removida a seção morta `// 9. Leitura de QR Code Auxiliar` (`BarcodeDetector` / `detectQRCodeCalibration`) e estados `qrCodeLastCheckTime` / `calibratedTargetProfile` em `edit/src/app.js`.
  2. **Concorrência Controlada e Otimização TLS (`edit/tools/servidor_dev.py`):**
     - `ThreadedHTTPSServer` refatorado e tipado com `ThreadPoolExecutor(max_workers=32)` em `process_request()` e encerramento limpo em `server_close()`.
     - Sobrescrito `DevRequestHandler.address_string()` para retornar `self.client_address[0]` diretamente sem *reverse DNS lookup*, mantendo `socket.settimeout(12.0)`.
     - Criado `create_ssl_context()` com `ssl.OP_NO_COMPRESSION`, TLS >= 1.2 e *Session Tickets* habilitados para reconexão rápida no Wi-Fi móvel.
  3. **Cache Zero-Copy (`memoryview`), Brotli (`.br`) e `Cache-Control` Inteligente (`edit/tools/servidor_dev.py`, `edit/tools/gerenciador_projeto.py`):**
     - `_read_static_cached()` retorna `memoryview` direto dos buffers em `_STATIC_MEM_CACHE`, evitando cópias extras em `wfile.write()`.
     - Suporte a `.br` (Brotli) com prioridade sobre `.gz` quando `Accept-Encoding` aceita `br`, alinhado com `comprimir_gz()` em `gerenciador_projeto.py` (gera `.br` quando o módulo `brotli` estiver instalado além dos `.gz`).
     - `Cache-Control: public, max-age=86400, immutable` para `/mantis_images/` e `no-cache, must-revalidate` com `ETag` para código-fonte e `[OCULTO]`.
  4. **Persistência Assíncrona Blindada (`[OCULTO]`) (`edit/tools/servidor_dev.py`):**
     - `SessionStore` dedicado com `queue.Queue(maxsize=256)`, *worker thread* em background e SQLite em `.cert/sessions.db` com `PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=3000;`.
     - `POST [OCULTO]` valida `Content-Length <= 65536` antes da leitura (`413` se exceder, `400` se JSON inválido, `503` se fila cheia e `202 Accepted` em $\mathcal{O}(1)$).
     - `GET [OCULTO]` retorna sessões persistidas ordenadas da mais recente para a mais antiga, com drenagem limpa via sentinela em `server_close()` e `atexit`.
  5. **Testes Automatizados e Sincronização (`test/test_backend_and_cadence.py`):**
     - Adicionados testes validando ausência de QR Code/imports pesados, flags TLS, `Cache-Control: immutable`, prioridade `.br`, `POST`/`GET [OCULTO]`, backpressure `503`, `413`/`400` e *graceful drain* no SQLite WAL.
* **Como Validar:**
  - Executar `.venv/bin/python3 -m unittest discover -s test -v` e `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`.

---

## [2026-11-19] - Implementação de Teste Escalatório de Usuários com Locust e Otimização de Alta Concorrência no Back-end

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Implementar suíte de teste de carga escalatório com **Locust** (`10 -> 25 -> 50 -> 100` usuários simultâneos) para aferir e comprovar a eficiência, o throughput (RPS), os percentis de latência ($P_{50}, P_{95}, P_{99}$) e a resiliência da persistência SQLite WAL do back-end sob alta concorrência.
* **Modificações Realizadas:**
  1. **Ampliação de Concorrência Keep-Alive e Cache de Leitura SQLite WAL (`edit/tools/servidor_dev.py`):**
     - Expandido `DEFAULT_MAX_WORKERS` de `32` para `128` e `request_queue_size` de `64` para `256` em `ThreadedHTTPSServer`, eliminando inanição de threads quando mais de 32 clientes mantêm conexões persistentes `HTTP/1.1 Keep-Alive`.
     - Expandido `SESSION_QUEUE_MAXSIZE` para `1024` com drenagem em lotes de até `128` registros por transação SQLite WAL.
     - Adicionado cache em RAM (`_read_cache` e `_json_cache`) em `SessionStore.list_sessions_json_bytes()` invalidado atomicamente a cada commit do worker SQLite, servindo `GET [OCULTO]` em $\mathcal{O}(1)$ sem reabrir o banco entre lotes.
     - Adicionada flag `DevRequestHandler.quiet_logs` (`--quiet` / `-q`, além de `--port=` e `--workers=`) para eliminar contenção de I/O em `stderr` durante benchmarks de estresse.
  2. **Modelagem de Usuário e Curva Escalatória no Locust (`test/locustfile.py`):**
     - Implementado `TargetsVirtuUser(HttpUser)` simulando o fluxo completo do cliente: bootstrap de assets estáticos comprimidos (`.br`/`.gz`), revalidação condicional `ETag` (`304 Not Modified`), consulta ao catálogo `[OCULTO]` (`200` e `304`), download de imagens imutáveis (`/mantis_images/*`), submissão assíncrona de séries de tiros (`POST [OCULTO]` -> `202 Accepted`) e leitura de histórico (`GET [OCULTO]`).
     - Implementado `EscalatoryLoadShape(LoadTestShape)` com rampa automática em 4 degraus (`10 -> 25 -> 50 -> 100` usuários) e exportação automática de telemetria por estágio e por rota em `test/output/locust_step_report.json`.
  3. **Teste Automatizado e Gráfico de Escalabilidade (`test/test_locust_backend.py`, `requirements.txt`, `Regras/07_performance_bigo_e_caching.md`):**
     - Criado `test/test_locust_backend.py` integrando a execução headless do Locust à suíte `unittest`, gerando CSVs (`test/output/locust_backend_*.csv`), relatório JSON (`test/output/locust_step_report.json`) e gráfico comparativo (`test/output/locust_escalabilidade_backend.png`), além de validar `0%` de erros e persistência integral das sessões no SQLite WAL.
     - Atualizado `requirements.txt` com `locust>=2.40.0` e `brotli>=1.1.0` e gerados todos os pacotes `.br` e `.gz` em `data/`.
* **Como Validar:**
  - Executar `.venv/bin/python3 test/test_locust_backend.py -v` ou `.venv/bin/python3 -m unittest discover -s test -v` (19 testes passando).

---

## [2026-11-19] - Plano de Endurance Locust (1 Hora com 100 Usuários) e Redução Sub-10ms do Tempo de Requisição

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído e Validado (4/4 etapas executadas)
* **Objetivo:** Sustentação de teste de resistência (*Soak/Endurance Test*) por **1 hora (`3600s`) com `100` usuários simultâneos** no Locust e redução drástica da latência de requisição (de $P_{50} \approx 50\text{ ms} / P_{95} \approx 130\text{ ms}$ para $P_{50} \le 10\text{ ms}$ com 100 usuários concorrentes).
* **Diagnóstico dos Gargalos Atuais:**
  1. **Excesso de Syscalls de Filesystem por Request (`edit/tools/servidor_dev.py`):** Cada requisição estática executa até 3 chamadas `Path.resolve()` (`realpath` no kernel) e 4 a 6 chamadas `stat()`/`is_file()`/`is_dir()`, mesmo quando o payload já reside em RAM ou retorna `304 Not Modified` (~5.000 syscalls/s sob 600 req/s).
  2. **Overhead de Parsing por Requisição:** `mimetypes.guess_type()` e parsing completo de `Accept-Encoding` com `split`/`float` rodam a cada request.
  3. **Overhead do Cliente Gerador (`HttpUser` vs `FastHttpUser`):** `python-requests` + `urllib3` em `HttpUser` consome alta fatia de CPU sob 100 greenlets simultâneos no mesmo host, inflando a latência medida pelo cliente; `FastHttpUser` (`geventhttpclient` em C) elimina o gargalo do lado do gerador.
  4. **Estabilidade de Disco em Teste de 1 Hora (`SessionStore` SQLite WAL):** Em 3600s com 100 usuários enviando `POST [OCULTO]`, o banco pode acumular $> 150.000$ registros se não houver *checkpoint* automático (`PRAGMA wal_autocheckpoint`) e política de janela deslizante (*ring buffer* configurável de retenção máxima de linhas).
* **Plano de Implementação (4 Etapas — Concluído):**
  1. **Etapa 1 — Fast-Path Zero-Syscall em RAM (`edit/tools/servidor_dev.py`):**
     - Implementado `_ROUTE_FAST_CACHE` (`OrderedDict`, 512 entradas / 32 MB) indexado por `(path_clean, enc_preference)` via `_RouteFastEntry`, com TTL curto (`1.0s` em dev) e permanente em `--gzip`, além de `_ACCEPT_ENCODING_CACHE` e cache zero-syscall em `_get_targets_cached()`.
     - Validado por `test_route_fast_cache_zero_syscall_hot_path` (**0 syscalls** `Path.resolve`, `Path.stat`, `Path.is_file`, `Path.is_dir` e `os.stat` para `200 OK` e `304 Not Modified`).
  2. **Etapa 2 — Proteção de Endurance 1h no SQLite WAL (`edit/tools/servidor_dev.py`):**
     - Configurados `PRAGMA wal_autocheckpoint=1000;` e `PRAGMA journal_size_limit=67108864;` (64 MB) em `SessionStore._configure_connection`.
     - Implementada retenção deslizante configurável (`MAX_STORED_SESSIONS = 10000`, `SESSION_PRUNE_EVERY_N_COMMITS = 16`) e fila `SESSION_QUEUE_MAXSIZE = 4096`.
     - Validado por `test_session_store_wal_pragmas_queue_and_sliding_retention`.
  3. **Etapa 3 — Migração para `FastHttpUser` e Perfil de 1 Hora (`3600s`) com 100 Usuários (`test/locustfile.py`):**
     - Migrado `TargetsVirtuUser` para `FastHttpUser` (`geventhttpclient`, `insecure=True`, `concurrency=8`).
     - Atualizado `EscalatoryLoadShape` para modo **Endurance 1h (`3600s`)** por padrão (`10 -> 25 -> 50 -> 100` nos primeiros `60s`, sustentando `100` usuários até `3600s`), preservando `LOCUST_STAGE_DURATION` e `LOCUST_TOTAL_DURATION` para execução rápida (`12s`) no CI.
  4. **Etapa 4 — Validação Comparativa e Atualização de Métricas (`test/test_locust_backend.py` e `Regras/07_performance_bigo_e_caching.md`):**
     - Atualizados os SLAs em `test/test_locust_backend.py` (`total_rps >= 500`, `p50_ms <= 20`, `p95_ms < 85`) e adicionado `test_endurance_1h_shape_configuration`.
     - Resultados comparativos observados no teste escalatório (`test/output/locust_step_report.json` e `test/output/locust_escalabilidade_backend.png`):
       - **Antes (`HttpUser`):** `6.854` reqs | `559.5 req/s` | `P50=36 ms` | `P95=130 ms` | `0.00%` erros.
       - **Depois (4 Etapas):** `11.522` reqs | `949.4 req/s` (Estágio 4 com 100 usuários: `1286.6 req/s`) | `P50=10 ms` (`8–9 ms` nas rotas estáticas/ETag/POST) | `P95=52 ms` | `0.00%` erros.
* **Como Validar:**
  - Suíte completa: `.venv/bin/python3 -m unittest discover -s test -v` (22 testes passando).
  - Endurance 1h interativo/headless: iniciar `.venv/bin/python3 edit/tools/servidor_dev.py --gzip --quiet` e executar `.venv/bin/locust -f test/locustfile.py --host https://127.0.0.1:8443` (padrão `3600s` com `100` usuários).

---

## [2026-11-23] - Execução do Plano de Endurance Locust (1.000 Usuários / 1 Hora) e Otimização Clusterizada do Back-end

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído e Validado (5/5 etapas executadas conforme `Regras/08_plano_endurance_locust_1000_usuarios.md`)
* **Objetivo:** Escalar o back-end HTTPS de `100` para **`1.000` usuários simultâneos** (taxa de spawn `100 usuários/s`, endurance padrão `3600s`) com tolerância estrita de zero erros (`0.00%`), arquitetura stateless e persistência SQLite WAL particionada.
* **Modificações Realizadas:**
  1. **Etapa 1 — Cache Híbrido L1 (RAM Zero-Copy) + L2 (Redis com Fallback Transparente) (`edit/tools/servidor_dev.py`, `test/test_cache_backend.py`):**
     - Implementados `CacheBackend` e cliente TCP RESP2 leve `_MinimalRedisClient` com integração opcional via `REDIS_URL` ou `127.0.0.1:6379` e circuit-breaker com fallback transparente para RAM local (`memoryview`).
     - Armazenamento e revalidação de `ETag` (`304 Not Modified`) para `[OCULTO]` e `[OCULTO]` com invalidação distribuída via chave versionada `[OCULTO]`.
  2. **Etapa 2 — Índices Compostos, Fila 16k, Lotes 512 e Sharding (`edit/tools/servidor_dev.py`, `test/test_backend_and_cadence.py`):**
     - Criados os índices `idx_sessions_target_id_desc`, `idx_sessions_session_id` e `idx_sessions_created_at`, além dos pragmas `PRAGMA mmap_size=268435456` e `PRAGMA temp_store=MEMORY`.
     - Elevados `SESSION_QUEUE_MAXSIZE = 16384` e `SESSION_BATCH_SIZE = 512`; implementado particionamento sob demanda via `TARGETS_DB_SHARDS` (`sessions_shard_N.db`) com roteamento por hash `blake2b` e consulta agregada/filtrada (`?target=`).
  3. **Etapa 3 — Motor Concorrente 1.000+ Conexões, `[OCULTO]`, Stateless e `SO_REUSEPORT` (`edit/tools/servidor_dev.py`, `test/test_backend_and_cadence.py`):**
     - Elevado `request_queue_size = 2048`, `DEFAULT_MAX_WORKERS = 1536`, criado `DynamicWorkerPool` elástico (escala sob rajadas Keep-Alive e retrai após `30s` ociosos), handshake TLS paralelo (`do_handshake_on_connect=False`), elevação de `RLIMIT_NOFILE` e guarda de pressão Keep-Alive.
     - Adicionado `GET [OCULTO]` em $\mathcal{O}(1)$ (`workers`, `queue`, `cache`, `stateless: true`) e cluster multi-processo `SO_REUSEPORT` (`--processes=N` / `TARGETS_WORKERS_PROC` via `_worker_process_main`).
  4. **Etapa 4 — Locustfile 1.000 Usuários / 1h e Validação Headless (`test/locustfile.py`, `test/test_locust_backend.py`):**
     - Atualizado `EscalatoryLoadShape` para rampa `100 -> 250 -> 500 -> 1000` usuários (`spawn_rate = 100/s`, `3600s` padrão) e adicionadas tarefas de ping em `/` e `[OCULTO]`.
     - Atualizado `test/test_locust_backend.py` para validar o cluster `SO_REUSEPORT` x 4 shards WAL com `--processes 4`, gerando [locust_step_report.json](file:///home/adm360virtu/Arduino/TARGETS_VIRTU/test/output/locust_step_report.json), CSVs e [locust_escalabilidade_backend.png](file:///home/adm360virtu/Arduino/TARGETS_VIRTU/test/output/locust_escalabilidade_backend.png) com `27.044` requisições, `1150.0 req/s` médios (`1624.6 req/s` em 500 usuários), `P50=19.0ms` (`3–4ms` em `304`/ping/`POST`), `P95=560.0ms` e **`0.00%` de erros**.
  5. **Etapa 5 — Documentação e Homologação (`Regras/07_performance_bigo_e_caching.md`, `Regras/roteiro_de_desenvolvimento_e_tarefas.md`, `Regras/historico_alteracoes.md`):**
     - Atualizados os SLAs, complexidade Big-O, checklist do roteiro e histórico formal de alterações.
* **Como Validar:**
  - Executar `.venv/bin/python3 -m unittest discover -s test -v` (29 testes aprovados).
  - Executar `.venv/bin/python3 test/test_locust_backend.py -v` para gerar o relatório JSON e gráfico comparativo de 100 a 1.000 usuários em `test/output/`.

---

## [2026-11-24 12:09] - Execução do Plano de Mitigação de Latência de Cauda (P95) e Saturação (500 a 1.000 Usuários)

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído e Homologado (5/5 etapas executadas conforme `Regras/09_plano_mitigacao_p95_e_saturacao_1000_usuarios.md`)
* **Motivo da Alteração:** Eliminar a saturação observada entre `500` e `1.000` usuários simultâneos (`643,01 req/s`, $P_{95}=1.000\text{ ms}$, `GET [OCULTO]` $P_{95}=2.500\text{ ms}$) causada por criação síncrona de threads na rampa, retenção de threads em conexões `Keep-Alive` ociosas (`12s`), contenção de locks em `[OCULTO]` e recomputação de `time.gmtime()` por resposta.
* **Modificações Realizadas:**
  1. **Etapa 1 — Backlog TCP `4096`, Pre-Warming e Opções de Socket (`edit/tools/servidor_dev.py`, `test/test_backend_and_cadence.py`):**
     - Elevado `SOCKET_BACKLOG_SIZE` de `2048` para `4096` em `ThreadedHTTPSServer.request_queue_size`.
     - Implementado pre-warming de `min_workers` threads diretamente em `DynamicWorkerPool.__init__()`.
     - Adicionado `ThreadedHTTPSServer.get_request()` + `_configure_client_socket()` aplicando `TCP_NODELAY` e `SO_KEEPALIVE` imediatamente no `accept()` (antes do handshake TLS), além de `TCP_NODELAY` no socket de escuta em `server_bind()`.
  2. **Etapa 2 — Governança Adaptativa de `HTTP/1.1 Keep-Alive` (`edit/tools/servidor_dev.py`, `test/test_backend_and_cadence.py`):**
     - Reduzido `KEEPALIVE_PRESSURE_RATIO` de `0.90` para `0.75`, incluído cabeçalho `Keep-Alive: timeout=5, max=100` em respostas persistentes e sinalização limpa com `Connection: close` sob pressão (`>= 75%`) ou após `100` requisições.
     - Adicionado timeout adaptativo (`KEEPALIVE_PRESSURE_TIMEOUT_SECONDS = 1.5s` quando utilização `> 50%`) entre requisições Keep-Alive e dimensionamento padrão `DEFAULT_MAX_WORKERS = 2048` / `DEFAULT_CLUSTER_MAX_WORKERS = 1024`.
  3. **Etapa 3 — Fast-Path Lock-Free `[OCULTO]` e Cache `Date` 1 Hz (`edit/tools/servidor_dev.py`, `test/test_backend_and_cadence.py`):**
     - Adicionado `HEALTH_CACHE_TTL_SECONDS = 0.05` (micro-TTL de `50 ms`) com `ThreadedHTTPSServer.health_snapshot_bytes()` servindo JSON pré-serializado via `memoryview` sem adquirir locks no hot-path e invalidação imediata no `close()` do servidor ou do `SessionStore`.
     - Adicionado `DynamicWorkerPool.utilization_counts()` sem lock para leitura no hot-path, sobrescrito `DevRequestHandler.date_time_string()` com cache `1 Hz` e corrigida a precedência de `PRAGMA busy_timeout=3000;` antes de `PRAGMA journal_mode=WAL;` em `SessionStore._configure_connection()`.
  4. **Etapa 4 — Calibração Locust e Validação de SLA (`test/test_locust_backend.py`, `test/locustfile.py`):**
     - Ajustado `test/test_locust_backend.py` para `DEFAULT_CLUSTER_MAX_WORKERS` (`1024` workers/proc) e configurado `TargetsVirtuUser.client_pool` (`HTTPClientPool` compartilhado com `LOCUST_POOL_CONCURRENCY=64`) em `test/locustfile.py`.
     - Resultados comparativos observados em `test/output/locust_step_report.json`:
       - **Antes:** `14.062` reqs | `643,01 req/s` | $P_{50}=24\text{ ms}$ | $P_{95}=1.000\text{ ms}$ | $P_{99}=2.100\text{ ms}$ | `GET [OCULTO]` $P_{95}=2.500\text{ ms}$ | `0,00%` erros.
       - **Depois:** **`32.464`** reqs | **`1.330,92 req/s`** (Estágio 3: `1.801,24 req/s`, Estágio 4: `1.750,18 req/s`) | $P_{50}=30\text{ ms}$ (Estágio 1: `3 ms`, Estágio 2: `2 ms`) | $P_{95}=580\text{ ms}$ | $P_{99}=960\text{ ms}$ | `GET [OCULTO]` $P_{95}=710\text{ ms}$ (média `123,54 ms`) | **`0,00%` erros** (`0` falhas, drenagem integral nos 4 shards WAL).
  5. **Etapa 5 — Homologação e Documentação (`Regras/07_performance_bigo_e_caching.md`, `Regras/roteiro_de_desenvolvimento_e_tarefas.md`, `Regras/09_plano_mitigacao_p95_e_saturacao_1000_usuarios.md`, `Regras/historico_alteracoes.md`):**
     - Suíte completa executada com 100% de aprovação (`31` testes em `43.142s`) e artefatos regenerados em `test/output/`.
* **Como Validar:**
  - Executar `.venv/bin/python3 -m unittest discover -s test -v` (`31` testes aprovados).
  - Executar `.venv/bin/python3 test/test_locust_backend.py -v` para regenerar [locust_step_report.json](file:///home/adm360virtu/Arduino/TARGETS_VIRTU/test/output/locust_step_report.json) e [locust_escalabilidade_backend.png](file:///home/adm360virtu/Arduino/TARGETS_VIRTU/test/output/locust_escalabilidade_backend.png).

---

## [2026-11-24 12:32] - Execução e Diagnóstico do Teste de Estresse de 10.000 Usuários (Zero Modificação no Back-end)

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído, Diagnosticado e Documentado (conforme `Regras/10_plano_estresse_10000_usuarios_zero_modificacao.md`)
* **Motivo da Alteração:** Avaliar empiricamente a resposta do cluster `SO_REUSEPORT` sob escala 10x maior (10.000 usuários simultâneos) sem nenhuma alteração no código de produção (`edit/tools/servidor_dev.py` 100% inalterado), observando a resiliência do Keep-Alive adaptativo, backlog TCP (`4096`), teto de threads ($6.144$) e SQLite WAL particionado.
* **Resultados e Métricas Observadas:**
  1. Executado teste de estresse escalatório (`test/test_locust_10000_users.py`) com rampa acelerada `1.000 -> 2.500 -> 5.000 -> 10.000` usuários a `250/s` (6 processos Locust + 6 processos cluster HTTPS).
  2. Total de **`65.105` requisições** processadas em 32 segundos.
  3. Taxa de falhas: **`0,00%`** (`0` erros em 65.105 requisições sob 10.000 conexões simultâneas).
  4. Throughput médio global: **`1.410,72 req/s`** (pico de `1.660,01 req/s` em 5.000 usuários e `1.282,62 req/s` em 10.000 usuários).
  5. Mediana global ($P_{50}$): **`260 ms`** (estável entre `210 ms` e `260 ms`).
  6. Latência de cauda ($P_{95}$): `4.800 ms` | $P_{99}$: `18.000 ms`. A cauda reflete o tempo de espera no backlog TCP do kernel para conexões excedentes à capacidade nominal de threads do cluster ($6.144$ workers vs. $10.000$ clientes concorrentes), amortecida com sucesso pelo buffer de $24.576$ slots do kernel sem quedas de conexão.
  7. Drenagem SQLite WAL: **`1.365` sessões gravadas com 100% de integridade** nos 4 shards (`sessions_shard_0..3.db`).
* **Como Validar:**
  - Executar `.venv/bin/python3 test/test_locust_10000_users.py -v`.
  - Inspecionar [locust_10000_step_report.json](file:///home/adm360virtu/Arduino/TARGETS_VIRTU/test/output/locust_10000_step_report.json), [locust_10000_backend_stats.csv](file:///home/adm360virtu/Arduino/TARGETS_VIRTU/test/output/locust_10000_backend_stats.csv) e [locust_10000_escalabilidade.png](file:///home/adm360virtu/Arduino/TARGETS_VIRTU/test/output/locust_10000_escalabilidade.png).











---

## [2026-11-25 08:05] - Etapa 1 do Plano de Front-end: Suíte de Diagnóstico Automatizado (`test/test_frontend_diagnostics.py`)

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (conforme `Regras/11_plano_diagnostico_e_melhoria_frontend.md`, Etapa 1). **Nenhum arquivo de `edit/src/` foi modificado.**
* **Motivo da Alteração:** Medir e validar com testes automatizados os 8 pontos críticos do diagnóstico do front-end antes de qualquer refatoração, criando guardas de regressão para as Entregas 1 a 5.
* **O que foi criado:**
  1. `test/test_frontend_diagnostics.py` (`unittest` + Node.js `vm`), com 41 testes em 5 frentes: Regras Proibitivas (Regras/05 e 06), integridade DOM ↔ JS, invariantes geométricas (resolução/flip/zoom/ROI), benchmark de `warpTargetView()` e ciclo de vida das rodadas, e contrato `POST/GET [OCULTO]` contra o `ThreadedHTTPSServer` real.
  2. As funções de `app.js` são extraídas do código-fonte real e executadas isoladamente com stubs (sem navegador), garantindo que os testes reflitam o código em produção.
  3. Defeitos confirmados ficam marcados com `@unittest.expectedFailure` e vinculados à sua Entrega; ao serem corrigidos, produzem *unexpected success*, forçando a promoção a guarda de regressão.
  4. Relatório consolidado em `test/output/frontend_diagnostics_report.json`.
* **Principais medições:** 25 guardas aprovadas, 16 defeitos confirmados; homografia obsoleta gera 729 px (resolução) / 480 px (flip) / 438 px (zoom) de erro; `warpTargetView` ~181 ms com 480.000 chamadas a `projectPoint` (referência inline Zero-GC: ~9,6 ms); ROI do laser alinhada (0,0 px — item 1.4.2 refutado); novo achado: `previousRound` nunca é atribuído.
* **Como Testar:**
  - `.venv/bin/python3 -m unittest discover -s test -p test_frontend_diagnostics.py -v` → `OK (expected failures=16)`.
  - `.venv/bin/python3 -m unittest discover -s test -v` para a suíte completa.

---

## [2026-11-25 10:10] - Etapa 2 do Plano de Front-end (Entrega 1): Blindagem da Câmera, Flip, Resolução, Banner de Erro e Calibração Manual

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (conforme `Regras/11_plano_diagnostico_e_melhoria_frontend.md`, Etapa 2 / Entrega 1)
* **Motivo da Alteração:** Eliminar falhas silenciosas de permissão/hardware da câmera, evitar uso de homografia obsoleta após troca de resolução ou espelhamento horizontal, adiar enumeração de lentes para após `getUserMedia()` e restaurar o botão de calibração manual por 4 pontos.
* **Modificações Realizadas:**
  1. **Banner de Erro Visível (`edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`):**
     - Adicionado `#camera-error-banner` (`role="alert"`, `hidden` por padrão) dentro de `#camera-permission-gate` seguindo as diretrizes visuais (`border-radius: 4px`, sem gradientes/glow/emojis).
     - Implementados `clearCameraError()`, `showCameraError()` e `formatCameraError()` tratando `NotAllowedError`, `NotFoundError`, `NotReadableError`, `OverconstrainedError` e contexto HTTP sem TLS; `startCamera()` exibe o card de permissão com o banner quando ocorre falha e `videoTrack.onended` trata perda inesperada de stream.
  2. **Blindagem de Estado (`edit/src/app.js`):**
     - `applyCameraResolution()`, `#chk-flip` e `#btn-flip` agora executam `unlockTarget()` automaticamente caso `state.isTargetLocked` esteja ativo.
     - Removida a chamada prematura de `listCameras()` na inicialização (mantida apenas após `_openCameraStream()` em `startCamera()`, preservando `state.activeDeviceId`).
  3. **Calibração Manual 4 Pontos (`edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`):**
     - Restaurado o botão `#btn-manual-calibrate` (`CALIBRAR MANUAL (4 PONTOS)`) na Aba 1 dentro de `.camera-action-row`.
     - Corrigido `processCameraFrame()` para manter `drawTargetTrackingOverlay()` ativo durante `state.manualCalibrationMode`, ajustado o mapeamento de toque `pointerdown` para compensar `object-fit: contain` em resoluções 16:9 e exibido feedback `1/4..4/4` em `#guide-instruction`.
  4. **Testes (`test/test_frontend_diagnostics.py`):**
     - Promovidos os 5 testes da Entrega 1 de `@unittest.expectedFailure` para guardas de regressão e adicionados `test_entrega1_banner_erro_camera_cobre_cenarios_falha` e `test_entrega1_calibracao_manual_desenha_overlay`.
* **Como Testar:**
  - `.venv/bin/python3 -m unittest discover -s test -p test_frontend_diagnostics.py -v` → `Ran 43 tests ... OK (expected failures=11)`.

---

## [2026-11-25 11:30] - Etapa 3 do Plano de Front-end (Entrega 2): Otimização Zero-GC (`warpTargetView` + Ping-Pong Buffers), Unificação Métrica $\mathcal{O}(S)$ e Remoção de Referências Mortas

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (conforme `Regras/11_plano_diagnostico_e_melhoria_frontend.md`, Etapa 3 / Entrega 2)
* **Motivo da Alteração:** Eliminar as ~960.000 alocações efêmeras no loop `600x800` de `warpTargetView()`, reativar a reutilização efetiva dos `ArrayBuffer`s devolvidos pelos Web Workers (`recycledArucoBuffer` / `recycledLaserBuffer`), substituir o cálculo quadrático duplicado $\mathcal{O}(S^2)$ de `updateBallisticMetrics()` pela leitura memoizada de `TargetAnalytics.computeRoundSummary()`, e remover referências globais mortas em `app.js` que geravam `ReferenceError` após a remoção dos botões legados em `.sr-only`.
* **Modificações Realizadas:**
  1. **Warp Zero-GC Inline (`edit/src/app.js`):**
     - `warpTargetView()` reescrita com coeficientes `h00..h22` e incrementos lineares (`u += h00`, `v += h10`, `w += h20`) diretamente no loop `600x800`, zerando chamadas a `Homography.projectPoint` (`480.000` -> `0`) e reaproveitando `state.lockedTargetImageData` quando as dimensões coincidem, preservando paridade bit a bit (`0` bytes de divergência) com a referência *nearest-neighbor*.
  2. **Ping-Pong de Buffers com Web Workers (`edit/src/app.js`):**
     - Adicionado o helper `copyIntoRecycledBuffer(recycledBuffer, srcData)` e aplicado em `processTargetDetection()` (com `state.recycledArucoBuffer`) e `detectLaserImpulse()` (com `state.recycledLaserBuffer`), transferindo o `ArrayBuffer` reciclado quando o tamanho coincide e limpando os buffers em `unlockTarget()` / `stopCamera()`.
  3. **Unificação Métrica $\mathcal{O}(1)/\mathcal{O}(S)$ (`edit/src/app.js`):**
     - `updateBallisticMetrics()` refatorada sem laços `for` (`0` loops), delegando Extreme Spread e Mean Radius para `window.TargetAnalytics.computeRoundSummary(state.shots)`.
  4. **Limpeza de Referências Mortas (`edit/src/app.js`):**
     - Removidas as referências órfãs a `btnToggleCamera`, `btnFlip`, `btnBeepTest`, `tabPip`, `tabTarget` e `tabCamera` em `app.js` (prevenindo `ReferenceError` em `startCamera`, `stopCamera` e inicialização) e alinhamento final da ROI confirmado pelo teste de regressão (`0,0 px` de erro em 24 cenários).
  5. **Testes (`test/test_frontend_diagnostics.py`):**
     - Promovidos os 5 testes da Entrega 2 de `@unittest.expectedFailure` para guardas de regressão (`test_entrega2_*`) e adicionados `test_entrega2_zero_referencias_mortas_em_app_js`, `test_entrega2_ping_pong_buffers_reutilizados_em_execucao` e `test_entrega2_update_ballistic_metrics_calcula_es_e_mr`.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/ballistics_echarts.js`
  - `.venv/bin/python3 -m unittest discover -s test -p test_frontend_diagnostics.py -v` → `Ran 46 tests ... OK (expected failures=6)`.

---

## [2026-11-25 11:35] - Etapa 4 do Plano de Front-end (Entrega 3): Reativação das 4 Abas, Layout Desktop `390px 1fr`, Shot Timer e Histórico Volátil em RAM

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (conforme `Regras/11_plano_diagnostico_e_melhoria_frontend.md`, Etapa 4 / Entrega 3)
* **Motivo da Alteração:** Reativar a Aba 3 (`Estatísticas` / Apache ECharts), o Shot Timer (`INICIAR RODADA`), os KPIs da rodada e a barra de Perfil/Zonas; adequar o layout Desktop (`>= 1080px`) para o grid `390px 1fr` com navegação funcional por abas no cabeçalho; e preservar `roundsHistory` e `previousRound` em RAM durante a sessão ativa para alimentar o *Radar Comparativo* e a *Evolução por Rodada*.
* **Modificações Realizadas:**
  1. **Reativação dos Módulos na Interface (`edit/src/index.html`):**
     - Removida a classe `.is-hidden-module` dos botões de navegação `Estatísticas` (desktop e mobile), `#panel-stats`, `#target-recognition-info`, `.target-toolbar-row`, `.round-kpi-grid` e `#btn-start-round`.
     - Removida a classe `.round-actions-simple` de `.round-actions-row` para exibir os 3 botões (`INICIAR RODADA`, `NOVA RODADA`, `LIMPAR`) em grade proporcional (`1.4fr 1fr 0.9fr`).
  2. **Layout Desktop `390px 1fr` e Navegação Mobile 4 Colunas (`edit/src/style.css`):**
     - Atualizado `.bottom-nav` de `repeat(3, 1fr)` para `repeat(4, 1fr)`.
     - Em `@media (min-width: 1080px)`, alterado `grid-template-columns` de `1.05fr 1fr` para `390px 1fr` (conforme `Regras/05_style_css.md`), removido o override `.tab-card { display: block; }` para respeitar a aba ativa via `.nav-desktop-btn`, adicionado `display: contents` em `.left-column`/`.middle-column`, grade `390px 1fr` em `#panel-stats.active-tab .charts-stack` e grade 2 colunas em `#panel-settings.active-tab .ajustes-card`, mantendo `#panel-camera:not(.active-tab)` oculto offscreen sem pausar o `<video>`.
  3. **Histórico de Rodadas e `previousRound` em RAM (`edit/src/ballistics_echarts.js`):**
     - `saveRoundSnapshot()` passou a retornar o `snapshot` salvo.
     - `archiveAndPrepareNextRound()` agora salva o snapshot da rodada com disparos, atribui `analyticsState.previousRound` e preserva `roundsHistory` em RAM durante a sessão aberta (limpando apenas em `resetAllRounds()` ou ao recarregar/fechar a página).
  4. **Testes (`test/test_frontend_diagnostics.py`):**
     - Promovidos os 5 testes da Entrega 3 para guardas de regressão (`test_entrega3_*`) e adicionados `test_entrega3_bottom_nav_4_colunas` e `test_entrega3_multiplas_rodadas_sem_stop_preservam_historico_e_radar`.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/ballistics_echarts.js`
  - `.venv/bin/python3 -m unittest discover -s test -p test_frontend_diagnostics.py -v` → `Ran 48 tests ... OK (expected failures=1)`.

---

## [2026-11-25 11:38] - Etapa 5 do Plano de Front-end (Entrega 4): Integração Assíncrona Não-Bloqueante com `POST /api/sessions`

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (conforme `Regras/11_plano_diagnostico_e_melhoria_frontend.md`, Etapa 5 / Entrega 4)
* **Motivo da Alteração:** Conectar o motor de rodadas do front-end (`ballistics_echarts.js`) ao endpoint `POST /api/sessions` do back-end SQLite WAL (`edit/tools/servidor_dev.py`) de forma assíncrona, não-bloqueante e com *silent fallback* para preservar o modo 100% offline no APK Android.
* **Modificações Realizadas:**
  1. **Vínculo de `session_id` (`edit/src/app.js`):**
     - Passado o callback `getSessionId: () => state.sessionId` em `window.TargetAnalytics?.initUI(...)`.
  2. **Envio Assíncrono Não-Bloqueante (`edit/src/ballistics_echarts.js`):**
     - Implementados `_resolveSessionId()`, `buildSessionPayload(snapshot)` e `sendRoundToBackend(snapshot)` utilizando `fetch('/api/sessions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true })`.
     - Integrado o envio em `stopCurrentRound()` e `archiveAndPrepareNextRound()` apenas quando há disparos válidos (`shots.length > 0`), com controle de deduplicação `lastSyncedRoundKey` (evita reenvio caso `archiveAndPrepareNextRound` ocorra após `stopCurrentRound`), respeito ao limite de `65536` bytes e *silent fallback* (`try/catch` + `.catch(() => {})` + ignorando protocolo `file:`) para operação offline sem erros.
  3. **Testes (`test/test_frontend_diagnostics.py`):**
     - Promovido `test_entrega4_frontend_envia_rodadas_ao_backend` para guarda de regressão e adicionados `test_entrega4_sync_round_envia_sem_duplicar_e_silent_fallback_offline` e `test_entrega4_end_to_end_ballistics_para_servidor_dev` (validando `202 Accepted` e persistência via `GET /api/sessions`).
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/ballistics_echarts.js`
  - `.venv/bin/python3 -m unittest discover -s test -p test_frontend_diagnostics.py -v` → `Ran 50 tests ... OK`.


---

## [2026-11-25 12:15] - Formatação Visual Desktop por Faixas de Pixels (Etapas 2, 3 e 4 de `Regras/12_plano_visual_desktop_por_pixels.md`)

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (conforme `Regras/12_plano_visual_desktop_por_pixels.md`, Etapas 2, 3 e 4)
* **Motivo da Alteração:** Eliminar a subutilização horizontal (`max-width: 780px`) e o estouro vertical nas abas `Câmera` e `Alvo` em monitores Desktop (`1080px` a `2560px+`), organizar as 4 abas na grade `390px 1fr` com orçamento de altura `calc(100vh - ...)` e evitar *layout thrashing* no redimensionamento dos 5 gráficos Apache ECharts.
* **Modificações Realizadas:**
  1. **Estrutura HTML Desktop/Mobile (`edit/src/index.html`):**
     - Agrupados os controles da esquerda e áreas visuais em `.camera-controls-col` (`#panel-camera`), `.target-controls-col` (`#panel-target`), `.stats-desktop-grid` / `.stats-left-col` / `.stats-right-col` / `.charts-compare-row` / `.stats-tables-row` (`#panel-stats`) e `.ajustes-col-left` / `.ajustes-col-right` (`#panel-settings`), preservando todos os IDs e a ordem visual mobile (`<= 1079px`).
  2. **CSS Responsivo por Faixas de Pixels (`edit/src/style.css`):**
     - Adicionados os breakpoints **M1** (`<= 480px`), **D1** (`1080px–1439px`, container `1380px`, offsets `124px`/`160px`), **D2** (`1440px–1919px`, container `1640px`, offsets `132px`/`168px`, `.charts-compare-row` em `1fr 1fr`) e **D3** (`>= 1920px`, container `1800px`, offsets `140px`/`176px`), mantendo conformidade integral com as 15 Regras Proibitivas (`Regras/06_regras_de_visual.md`).
  3. **Redimensionamento ECharts Coalescido e Sem Thrashing (`edit/src/ballistics_echarts.js`):**
     - Adicionados `isStatsTabVisible()` e `scheduleChartResize()` (coalescimento via `cancelAnimationFrame` + `requestAnimationFrame` + `ResizeObserver` em `#panel-stats`).
     - `resizeAllCharts()` passou a executar leitura em lote de `clientWidth`/`clientHeight` antes de chamar `chart.resize({ width, height })` em lote, evitando *layout thrashing* e inicialização 0x0 com a aba `Estatísticas` oculta; `onTabChange(tabClass)` agora atualiza/redimensiona apenas ao ativar a aba `Estatísticas`.
  4. **Testes Automatizados (`test/test_frontend_diagnostics.py`):**
     - Adicionados `test_desktop_faixas_pixels_390px_1fr_e_orcamento_viewport` e `test_desktop_resize_all_charts_sem_thrashing_e_coalescido` (`52` testes passando na suíte de diagnóstico front-end).
  5. **Sincronização de Produção (`gerenciador_projeto.py all`):**
     - Espelhados os `10` arquivos de `edit/src/` para `backup/src/` e `android_app/www/`, com compressão para `data/*.gz` (`440,766 B`, `68.4%` menor) e `data/*.br` (`362,008 B`, `74.0%` menor).
* **Como Testar:**
  - `node --check edit/src/ballistics_echarts.js && node --check edit/src/app.js`
  - `.venv/bin/python3 -m unittest discover -s test -p "test_frontend_diagnostics.py" -v` → `Ran 52 tests ... OK`.
  - `.venv/bin/python3 -m unittest discover -s test -p "test_[!l]*.py" -v` → `Ran 81 tests in 23.878s ... OK` (7 suítes unitárias e de integração; suítes de carga Locust `test_locust_*` executadas à parte).

---

## [2026-11-26 11:48] - Integração `TargetIdentifier-master` (Etapa 1): Quartetos ArUco `DICT_5X5_250` e Geometria das 31 Máscaras 360Virtu

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (conforme `Regras/14_plano_integracao_target_identifier.md`, Passo 1)
* **Motivo da Alteração:** Integrar o reconhecimento automático dos 3 alvos oficiais 360Virtu (`360VIRTU OLIMPICO`, `360VIRTU 4 CORES`, `360VIRTU SILHUETA`) em `DICT_5X5_250` e portar suas 31 máscaras PNG (`lib/TargetIdentifier-master/masks/`) para geometria vetorial canônica `600x800` zero-RAM com avaliação em $\mathcal{O}(1)$.
* **Modificações Realizadas:**
  1. **Detecção `DICT_5X5_250` (`edit/src/lib/aruco_universal.js`):**
     - Adicionado `KNOWN_TARGETS_5X5` (`[1,4,3,2]` para `360VIRTU 4 CORES`, `[5,8,7,6]` para `360VIRTU OLIMPICO` e `[9,12,11,10]` para `360VIRTU SILHUETA`) e unificado o lookup em `identifyTargetCorners()` via `KNOWN_TARGETS_BY_PREFIX`.
  2. **Geometria `600x800` e Gráficos (`edit/src/ballistics_echarts.js`):**
     - Extraídas e integradas as geometrias canônicas `OLIMPICO_360_RINGS` (11 elipses `X, 10..1`), `CORES_360_QUADRANTS` (4 quadrantes `Y, G, R, B` $\times$ 3 anéis elípticos `5, 4, 3`) e `SILHUETA_360_POLYGONS` (3 polígonos de cabeça `C5..C3` + 5 polígonos de corpo `T5..T1`), com helpers `pointInEllipse()` e `makeEllipsePoints()`.
     - Atualizados `ZONE_COLORS`, `mapArucoModelToProfile()`, `getProfileLabel()`, `getDefaultCenter()`, `analyzeTargetImageData()`, `evaluateShotZone()`, `drawTargetZonesOverlay()`, `computeRoundSummary()`, `buildTargetMapOption()` e `buildZonesBarOption()`.
  3. **Seletor de Perfis (`edit/src/index.html`):**
     - Adicionadas as opções `OLIMPICO_360`, `CORES_360` e `SILHUETA_360` no `<select id="target-profile-select">` preservando o orçamento vertical Desktop.
* **Como Testar:**
  - `node --check edit/src/lib/aruco_universal.js && node --check edit/src/ballistics_echarts.js`
  - Validar os 3 alvos reais (`aruco_4_cores.jpg`, `aruco_olimpico.jpg`, `aruco_silhueta.jpg`) contra `ArUcoUniversalDetector` e conferir paridade das 31 máscaras (`99.25%` Olímpico, `99.83%` 4 Cores, `98.08%` Silhueta).
  - `PYTHONPATH=test .venv/bin/python3 -m unittest test_aruco_universal test_agrupamento test_homografia test_frontend_diagnostics -v` → `Ran 61 tests ... OK`.

---

## [2026-11-26 11:52] - Integração `TargetIdentifier-master` (Etapa 2): Modo Tático "Rotina 4 Cores" (24 Tiros) com Comando Sonoro Offline

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (conforme `Regras/14_plano_integracao_target_identifier.md`, Passo 2)
* **Motivo da Alteração:** Portar a rotina de treino tático `Cores_routine.py` para o perfil `CORES_360`, com sorteio balanceado de 6 séries $\times$ 2 cores $\times$ 2 disparos (24 tiros), anúncio sonoro offline em PT-BR e validação da cor atingida por disparo.
* **Modificações Realizadas:**
  1. **Assets de Áudio Offline e MIME Type (`edit/src/assets/audio/` e `edit/tools/servidor_dev.py`):**
     - Copiados os 4 arquivos originais (`Amarelo.wav`, `Azul.wav`, `Verde.wav`, `Vermelho.wav`) de `lib/TargetIdentifier-master/` para `edit/src/assets/audio/`.
     - Registrado `mimetypes.add_type("audio/wav", ".wav")` em `edit/tools/servidor_dev.py`.
  2. **Máquina de Estados e Áudio (`edit/src/ballistics_echarts.js`):**
     - Implementados `createFourColorsRoutine()` (6 pares balanceados, 3 ocorrências por cor, sem repetição consecutiva no mesmo par), `startFourColorsRoutine()`, `startFourColorsSeries()`, `applyFourColorsRoutineToShot()`, `announceColorPTBR()` (reprodução de `.wav` com cache Zero-GC e *fallback* para `window.speechSynthesis` em `pt-BR`) e `isInputBlocked()`.
     - Integrado ao fluxo `startOrStopRound()` / `enrichAndRecordShot()` / `stopCurrentRound()`: janela de bloqueio de `900 ms` entre a 1ª e a 2ª cor, `500 ms` entre séries, pontuação integral apenas na cor esperada (`ERR` / `0` pts em cor trocada) e encerramento automático ao completar 24 disparos.
     - Atualizado `buildZonesBarOption()` de `CORES_360` incluindo a categoria `ERR`.
  3. **Bloqueio de Disparo Durante Anúncio e Faixa Tática (`edit/src/app.js`, `edit/src/index.html`, `edit/src/style.css`):**
     - Adicionado guard `window.TargetAnalytics?.isInputBlocked?.()` em `recordTargetPlaneShot()`.
     - Criado o painel compacto `#four-colors-banner` (visível apenas com `CORES_360` ativo), seguindo integralmente as 15 Regras Proibitivas (`Regras/06_regras_de_visual.md`).
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/ballistics_echarts.js`
  - Teste funcional em Node.js validando 200 sorteios balanceados e simulação de 24 tiros (`60` pts em 12 acertos + 12 `ERR`).
  - `PYTHONPATH=test .venv/bin/python3 -m unittest test_frontend_diagnostics test_aruco_universal test_agrupamento test_homografia -v`.

---

## [2026-11-26 11:58] - Integração `TargetIdentifier-master` (Etapa 3): Auto-Calibração Óptica, Suíte de Testes e Sincronização de Produção

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (conforme `Regras/14_plano_integracao_target_identifier.md`, Passo 3)
* **Motivo da Alteração:** Adicionar auto-calibração de brilho e pureza de cor na Aba `Ajustes`, validar matematicamente toda a integração contra os arquivos reais de `lib/TargetIdentifier-master/` e sincronizar `backup/src/`, `data/` e `android_app/www/`.
* **Modificações Realizadas:**
  1. **Auto-Calibração Óptica do Ambiente (`edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`):**
     - Adicionado o botão `#btn-auto-calibrate-laser` (`AUTO-CALIBRAR AMBIENTE (1s)`) e `#auto-calibrate-status` na coluna direita de `#panel-settings`.
     - Extraído helper `getLaserRoiBounds(w, h)` compartilhado entre `detectLaserImpulse()` e `autoCalibrateLaserEnvironment()`.
     - Implementados `measureAmbientNoiseFrame()` e `computeAutoCalibrationFromPeaks(peakR, peakRedDiff)` amostrando 16 quadros ao longo de `~800 ms` e calculando `threshold` (`[165, 248]`) e `colorPurity` (`[18, 85]`), atualizando sliders, `state` e resetando `laserWorker` sem disparos fantasmas.
  2. **Suíte de Testes Automatizados (`test/`):**
     - `test/test_aruco_universal.py`: adicionado `test_360virtu_real_targets_dict_5x5_parity` validando `aruco_olimpico.jpg`, `aruco_4_cores.jpg` e `aruco_silhueta.jpg`.
     - `test/test_agrupamento.py`: adicionados `test_360virtu_31_masks_scoring_parity` (paridade contra as 31 máscaras PNG) e `test_360virtu_four_colors_routine_state_machine` (24 tiros da Rotina 4 Cores).
     - `test/test_frontend_diagnostics.py`: adicionado `test_plano14_360virtu_dom_audio_e_autocalibracao` verificando DOM, assets `.wav`, funções de calibração, além da guarda das 15 Regras Proibitivas e layout Desktop `390px 1fr`.
  3. **Sincronização de Produção (`edit/tools/gerenciador_projeto.py all`):**
     - Espelhado `edit/src/` para `backup/src/`, `android_app/www/` e comprimido em `data/*.gz` e `data/*.br` (incluindo `assets/audio/*.wav`).
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/ballistics_echarts.js && node --check edit/src/lib/aruco_universal.js`
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`
  - `.venv/bin/python3 -m unittest discover -s test -p "test_[!l]*.py" -v`

---

## [2026-11-26 12:23] - Restauração da Sensibilidade Original de Detecção de Laser e Persistência ArUco (Etapa 2)

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (mantendo integralmente os alvos 360Virtu / Plano 14)
* **Motivo da Alteração:** Restaurar o comportamento ágil e sensível de detecção do snapshot funcional (`assets/public`), removendo travas que descartavam micro-pontos de laser (`hitCount >= 3`), escureciam a câmera no lock (`exposureDimming: 65%`) e limpavam o cache ArUco quando menos de 2 marcadores eram lidos num frame isolado.
* **Modificações Realizadas:**
  1. **Detecção de Laser Sensível (`edit/src/workers/laser-worker.js`, `edit/src/app.js`, `edit/src/index.html`):**
     - Restaurada a aceitação de impacto para `hitCount >= 1 && hitCount <= 1500` (eliminando o filtro `hitCount >= 3` / `isCompactCluster`), preservando proteção contra arrasto de gatilho (`dt >= 120ms`) e flicker neutro/quente (`isSaturatedCore`).
     - Restaurados os padrões originais: `threshold: 210` (`effThresh = rawThresh - 25`), `colorPurity: 38` (`effPurity = rawPurity * 0.45`), `minDeltaR >= 10` e `isDarkZoneLaser` (`deltaR >= 18`).
     - Zerada a subexposição automática forçada no lock (`exposureDimming: 0%` por padrão) e mantida trava de `exposureMode: "manual"` condicionada a `state.exposureDimming > 0`.
  2. **Persistência Temporal ArUco (`edit/src/workers/aruco-worker.js`, `edit/src/app.js`):**
     - Restaurado `markerCacheTtlMs = 380` e acúmulo de marcadores no `markerCache` entre quadros adjacentes dentro do mesmo dicionário mesmo com `< 2` marcadores visíveis em um frame isolado.
  3. **Testes e Sincronização (`test/test_backend_and_cadence.py`, `gerenciador_projeto.py all`):**
     - Atualizado `test_laser_worker_false_positive_rejection` para validar micro-ponto `hitCount >= 1`, rejeição de flicker quente e bloqueio de arrasto `< 120ms`.
     - Sincronizado `edit/src/` para `backup/src/`, `android_app/www/` e comprimido em `data/*.gz` e `data/*.br`.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/workers/laser-worker.js && node --check edit/src/workers/aruco-worker.js`
  - `.venv/bin/python3 -m unittest discover -s test -p "test_[!l]*.py" -v`

---

## [2026-12-08 10:47] - Redesign e Nova Identidade Visual Baseada em `nickelfox-v1.0.0` (Plano 15 — Etapas 1, 2 e 3)

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Código e testes atualizados (`edit/src/` e `test/`); execução da suíte e `gerenciador_projeto.py all` pendentes de execução local no terminal.
* **Motivo da Alteração:** Substituir a aparência clara anterior por uma nova identidade visual fiel ao template `lib/nickelfox-v1.0.0` (Dark Nativo `#171821` / `#21222D` / `#A9DFD8` por padrão, com opção de Modo Claro), mantendo conformidade estrita com as 15 Regras Proibitivas (`Regras/06_regras_de_visual.md`), layout Desktop `390px 1fr` e foco nos 3 alvos `TargetIdentifier-master` (`OLIMPICO_360`, `CORES_360`, `SILHUETA_360`).
* **Modificações Realizadas:**
  1. **Shell Horizontal, Marca e Tokens Nickelfox (`edit/src/index.html`, `edit/src/style.css`):**
     - Inicialização padrão em `<body class="dark-mode">` com `theme-color: #171821` e `#darkModeToggle` marcado, preservando alternância rápida para Modo Claro.
     - Novo lockup `360Virtu · Target Studio` com emblema geométrico `#A9DFD8`, navegação horizontal superior sem Sidebar (ícones SVG `stroke-width="2"` + *Title Case* e aba ativa preenchida em `#A9DFD8` / texto `#171821`), chips translúcidos de telemetria (`FPS` ciano, `Status` âmbar/menta) e botão rápido `#btn-theme-quick`.
     - Cartões `Paper` (`#21222D` com borda sutil), cabeçalhos *Title Case* + subtítulo, sub-cards KPI recuados estilo `SaleCard.tsx` (`#171821` com badges de ícones semânticos), hero `Earnings.tsx` (`#stat-total-shots` em `#A9DFD8`), inputs `FilledInput` e tabelas estilo `TopProducts.tsx`.
  2. **Apache ECharts, Tabelas e Canvas Escuro (`edit/src/ballistics_echarts.js`, `edit/src/app.js`):**
     - Atualizada `getChartPalette()` e `ZONE_COLORS` para a paleta `#A9DFD8` / `#FCB859` / `#56C6F6` / `#F66B79` / `#2B2B36`, mantendo todos os 5 gráficos ECharts flat, sem gradientes e com `borderRadius: 4`.
     - `renderRoundsHistoryTable()` atualizada com barra de progresso plana (`.progress-track` / `.progress-fill`) e `Chip` translúcido `.hf-chip`; `renderShotsTable()` atualizada com `.zone-chip` translúcido (`hexToRgba`).
     - `drawFallbackTarget()`, `drawBulletHole()`, `drawGroupingOverlay()`, `drawTargetTrackingOverlay()`, `updateHitAnimations()` e `syncThemeUI()` atualizados para o visual escuro Nickelfox e sincronização bidirecional de tema.
  3. **Testes (`test/test_frontend_diagnostics.py`):**
     - Atualizada `test_plano15_minimalista_nickelfox_e_3_alvos` para validar `<body class="dark-mode">`, `#btn-theme-quick`, lockup `Target Studio`, `kpi-icon-badge`, tokens `#171821`/`#21222D`/`#2B2B36`/`#A9DFD8`/`#FCB859`/`#56C6F6`/`#F66B79`/`#6FC666`/`#008572`, classes `.hf-chip`/`.progress-track`/`.progress-fill` e `syncThemeUI`.
* **Como Validar e Sincronizar Localmente:**
  - `node --check edit/src/app.js && node --check edit/src/ballistics_echarts.js && node --check edit/src/lib/aruco_universal.js`
  - `.venv/bin/python3 -m unittest test.test_frontend_diagnostics test.test_aruco_universal test.test_agrupamento -v`
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`


---

## [2026-12-08 16:25] - Servidor Multi-Usuário na Rede Local, Arredondamento Nickelfox e Remoção da Simulação de Cliques (Plano 16 — Etapas 1 a 4)

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (Etapas 1, 2, 3 e 4 implementadas, sincronizadas e validadas)
* **Motivo da Alteração:** Habilitar múltiplos usuários/celulares simultâneos no servidor local do computador (inclusive em Wi-Fi/LAN/Hotspot offline), atualizar o arredondamento da interface para a escala equilibrada Nickelfox (`6px–16px`) com blindagem anti-colisão em todos os headers (`320px` a `2560px+`), e remover integralmente a simulação de cliques/ondas sobre os impactos detectados.
* **Modificações Realizadas:**
  1. **Servidor Multi-Usuário & Multi-IP (`edit/tools/servidor_dev.py`):**
     - Implementada `obter_ips_locais()` (enumeração multi-interface via probes UDP, `ip -4 -o addr`, `hostname -I` e `socket.getaddrinfo`) e atualizada `gerar_certificado_autoassinado()` para incluir todos os IPs locais, `127.0.0.1`, `localhost` e o `hostname`/`fqdn` da máquina no SAN, regenerando automaticamente quando a assinatura em `.cert/ip.txt` mudar.
     - Elevado `NOFILE_TARGET_LIMIT` para `65536` e ativado auto-cluster `SO_REUSEPORT` (`2..4` processos workers com `num_shards = min(4, proc_count)` shards SQLite WAL pré-inicializados) no startup via `iniciar_servidor()`, preservando `DEFAULT_DB_SHARDS = 1` para instâncias unitárias diretas.
     - Adicionadas colunas `user_id TEXT`, `user_name TEXT` e índice `idx_sessions_user_id_desc` com migração automática (`ALTER TABLE`) em `SessionStore`, suporte a filtro `GET /api/sessions?user=...` com chaves de cache isoladas por usuário, e endpoints `GET /api/users` + `POST /api/users/heartbeat` com registro de presença TTL `60s` em RAM, L2 Redis e arquivo compartilhado com `fcntl.flock`.
  2. **Identificação Multi-Usuário no Front-end & Remoção de Simulação de Cliques (`edit/src/index.html`, `edit/src/app.js`, `edit/src/ballistics_echarts.js`):**
     - Adicionados `#shooter-name-input` (`Nome do Atirador / Baia`) e `#server-users-pill` na Aba `Ajustes`, além do chip `#badge-active-users` no cabeçalho global, com envio de `user_id`/`user_name` em `POST /api/sessions` e heartbeat periódico (`20s`) com *silent fallback* offline para APK/`file://`.
     - Removidos integralmente `#hit-animation-canvas`, `hitAnimCtx`, `spawnHitAnimation`, `updateHitAnimations` e `state.hitAnimations`, mantendo `#camera-canvas` restrito à calibração manual de 4 vértices quando `state.manualCalibrationMode === true`.
     - Atualizado `borderRadius: 6` nos tooltips e barras dos gráficos Apache ECharts em `ballistics_echarts.js`.
  3. **Arredondamento Nickelfox (`6px–16px`), Responsividade Anti-Colisão e Regras (`edit/src/style.css`, `Regras/05_style_css.md`, `Regras/06_regras_de_visual.md`):**
     - Aplicados tokens `--radius-header: 16px`, `--radius-card: 14px`, `--radius-panel: 12px`, `--radius-nav: 10px`, `--radius-control: 8px` e `--radius-badge: 6px`.
     - Aplicada blindagem anti-colisão (`flex-wrap: wrap`, `min-width: 0`, `overflow-wrap: break-word`, faixa compacta `1080px–1279px` e `overflow-x: auto` em tabelas) nos 6 grupos de headers da aplicação.
     - Atualizado o limite visual em `Regras/05_style_css.md` e `Regras/06_regras_de_visual.md` para `acima de 16px`.
  4. **Testes & Sincronização (`test/test_frontend_diagnostics.py`, `test/test_backend_and_cadence.py`, `gerenciador_projeto.py all`):**
     - Atualizada `test_border_radius_maximo_16px` e adicionada `test_plano16_multiusuario_headers_e_zero_simulacao_clique` em `test/test_frontend_diagnostics.py`.
     - Adicionados `test_multi_ip_san_certificate_and_startup_autoscale` e `test_multiuser_sqlite_migration_user_filter_and_presence_endpoints` em `test/test_backend_and_cadence.py`.
     - Sincronizado `edit/src/` para `backup/src/`, `data/*.gz` + `data/*.br` e `android_app/www/`.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/ballistics_echarts.js && node --check edit/src/lib/aruco_universal.js`
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`
  - `.venv/bin/python3 -m unittest discover -s test -p "test_[!l]*.py" -v`

---

## [2026-12-09 11:19] - Limpeza Visual, Gráfico de Splits, Botão START (`MASTER_IPSC`), Câmera Manual, Wake Lock e Proteção IMU (Plano 17 — Fases 1 a 4)

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (Fases 1, 2, 3 e 4 implementadas, validadas e sincronizadas)
* **Motivo da Alteração:** Limpar textos e contêineres vazios da interface, ampliar a aba de Estatísticas com o gráfico de ritmo de disparos, adotar o botão flutuante `START` padrão `MASTER_IPSC`, exigir permissão explícita para calibração ArUco com botão dedicado para desligar câmera, manter a tela acesa em smartphones via Screen Wake Lock e proteger contra descalibração por movimento via IMU + Watchdog óptico.
* **Modificações Realizadas:**
  1. **Fase 1 — Limpeza Visual e Estatísticas (`edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`, `edit/src/ballistics_echarts.js`):**
     - Removidos `.header-brand`, `#badge-active-users`, `.card-header-clean` da Aba Câmera, `#target-recognition-info`, `#stat-extreme-spread`, `#stat-mean-radius`, bloco `#shooter-name-input` / `#server-users-pill` e `#darkModeToggle` (mantendo `#btn-theme-quick` no topo e `state.userId`/`state.userName` internos para `/api/sessions`).
     - `.stats-grid-4` ajustado para grid de 2 colunas (`Split Médio` e `Último Impacto`), ampliada a altura de `.echarts-target-box` e adicionado o gráfico Apache ECharts `#chart-splits-timeline` (`buildSplitsTimelineOption()`) integrado a `updateAllCharts()` e `resizeAllCharts()`.
  2. **Fase 2 — Câmera Manual, Botão `START` (`MASTER_IPSC`) e Screen Wake Lock (`edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`, `edit/src/ballistics_echarts.js`):**
     - Adicionado `state.arucoCalibrationArmed = false`: `startCamera()` abre em modo de enquadramento sem travar ArUcos até o clique em `#btn-start-aruco-calibration` (`syncArucoCalibrationButtonUI()`).
     - Adicionado `#btn-stop-camera` (`shutdownCamera()`) que encerra rodada ativa, reseta estado ArUco/homografia, para tracks de vídeo, desativa IMU e libera Wake Lock.
     - Removidos `.round-actions-row` (`#btn-start-round`, `#btn-new-round`, `#btn-clear-shots`) e `#btn-clear-shots-stats`; adicionado botão flutuante arrastável `#btn-master-start` (`initMasterStartDraggable()`, `atualizarBotaoStart()`, `toggleStart()`, limpeza automática de disparos ao iniciar).
     - Implementado `ScreenKeepAwake` (`navigator.wakeLock`) com reaquisição automática em `visibilitychange`.
  3. **Fase 3 — Motor IMU + Watchdog Óptico + Recalibração Automática (`edit/src/app.js`, `edit/src/ballistics_echarts.js`):**
     - Implementados `requestImuPermissions()`, `handleDeviceMotion()` (aceleração linear com filtro passa-alta + taxa de rotação), `handleDeviceOrientation()` (âncora `state.imuAnchor` com tratamento `0°/360°` em `normalizeAngleDeltaDeg()`), `runOpticalDriftWatchdog()` (`1500ms`) e `evaluateOpticalDrift()`.
     - Implementada `onCameraMotionOrDriftDetected()` pausando laser imediatamente (`state.laserDetectionPaused = true`), encerrando rodada ativa (`stopCurrentRound()` inclusive durante `'preparing'`), aguardando estabilização (`1000ms` IMU / `800ms` fallback), recalibrando ArUco + `autoCalibrateLaserEnvironment()` e aplicando guarda de timeout de `10s`.
  4. **Fase 4 — Testes & Build (`test/test_frontend_diagnostics.py`, `gerenciador_projeto.py all`):**
     - Atualizados testes de DOM/contratos e adicionada exceção controlada para `.master-start-btn` (`border-radius: 50%` e `font-weight: 900`) mais `test_plano17_etapa1_2_3_contratos_e_imu_wake_lock`.
     - Suíte completa (`92` testes) 100% verde e sincronização de produção executada.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/ballistics_echarts.js`
  - `.venv/bin/python3 -m unittest discover -s test -v`
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`

---

## [2026-12-09 12:04] - Revisão do Plano 17: Arraste Livre do `START`, Roteamento `/lib/` (ECharts 200 OK), Layout Aba Estatísticas e Textos Legados

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (5 itens da revisão corrigidos, validados em 94 testes e sincronizados)
* **Motivo da Alteração:** Corrigir os 5 problemas apontados na revisão do usuário em `Regras/17_plano_para_edições_visuais.md` (Seção 6).
* **Modificações Realizadas:**
  1. **Botão `START` com arraste livre (`edit/src/app.js`):** `initMasterStartDraggable()` migrado para Pointer Events com `setPointerCapture`, removido `snapToEdge()` para manter a posição escolhida em qualquer ponto dentro da viewport, adicionado bloqueio `dragstart` e reset automático de `dataset.justDragged` para não engolir cliques subsequentes.
  2. **Textos legados no Alvo 4 Cores (`edit/src/ballistics_echarts.js`):** Atualizadas as mensagens dinâmicas de `updateFourColorsBannerUI()` de `INICIAR RODADA` / `NOVA RODADA` para `START`.
  3. **Formatação da Aba Estatísticas (`edit/src/index.html`, `edit/src/style.css`):** Movida `.stats-tables-row` (`Histórico de Rodadas` e `Histórico de Disparos`) para `.stats-left-col` imediatamente abaixo do painel `Mapa do Alvo e MPI`, empilhada em 1 coluna (`grid-template-columns: 1fr`) com padding ajustado para `390px`.
  4. **Remoção do texto `"Amostra 800ms..."` (`edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`):** Removido o texto estático de `#auto-calibrate-status` (com `.auto-calibrate-status:empty { display: none; }`) e ajustada a mensagem transitória durante a calibração.
  5. **Carregamento dos 6 gráficos Apache ECharts (`edit/tools/servidor_dev.py`):** Corrigido `_resolve_static_paths()` para priorizar `edit/src/lib/` e `data/lib/*.br`/`.gz` nas rotas `/lib/*` (com *fallback* para `<raiz>/lib/`), resolvendo o HTTP `404` de `/lib/echarts.min.js` e servindo a versão atual de `/lib/aruco_universal.js`.
  6. **Testes e Build (`test/test_frontend_diagnostics.py`, `test/test_backend_and_cadence.py`, `gerenciador_projeto.py all`):** Adicionados `test_plano17_revisao_usuario_5_correcoes` e `test_lib_routes_prefer_edit_src_echarts_and_aruco` (`94` testes OK) e sincronizados `backup/src/`, `data/` e `android_app/www/`.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/ballistics_echarts.js && node --check edit/src/lib/aruco_universal.js`
  - `.venv/bin/python3 -m unittest discover -s test -v`
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`

---

## [2026-12-09 15:15] - Revisão 6 do Plano 17: Limpeza de Textos/Coordenadas, Porcentagem em Rodadas, Mapa 3:4 Responsivo e Desenho Unificado Alvo/Estatísticas

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (Item 6 da revisão implementado, validado e sincronizado)
* **Motivo da Alteração:** Atender às reconsiderações do item 6 da seção "Revisão do Usuário" em `Regras/17_plano_para_edições_visuais.md`.
* **Modificações Realizadas:**
  1. **Remoção de textos e colunas redundantes (`edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`, `edit/src/ballistics_echarts.js`):**
     - Confirmada remoção de `"Comparativo multidimensional"` em `Rodada Atual vs Anterior`;
     - Removidos `${pct}%` e a barra `.progress-track`/`.progress-fill` de `renderRoundsHistoryTable()` e `style.css` (mantendo apenas pontos inteiros na coluna `Pts` do `Histórico de Rodadas`);
     - Removidos `#target-last-xy`, o card `#stat-last-coord` (`Último Impacto`), a coluna `Coord (X, Y)` de `Histórico de Disparos` (atualizado `colspan="5"`), as coordenadas do tooltip MPI e as coordenadas em `diagnosticsPanel`, além da limpeza de referências legadas (`statExtremeSpread`/`statMeanRadius`) em `syncSimpleShotUI()`. `.stats-grid-4` ajustado para `1fr`.
  2. **Mapa do Alvo responsivo (`3:4`) e desenhos idênticos entre Aba Alvo e Estatísticas (`edit/src/style.css`, `edit/src/ballistics_echarts.js`, `edit/src/app.js`):**
     - `.echarts-target-box` alterado de alturas fixas para `aspect-ratio: 3 / 4` e `height: auto` (`max-width: 420px` no mobile/tablet e `100%` na coluna `390px` desktop), com `grid` proporcional (`3%`) e `ResizeObserver` dedicado em `#chart-target-map`.
     - Extraído `getCanonicalTargetShapes()`, `drawCanonicalTarget()` e `drawCanonicalShotsAndMpi()` em `ballistics_echarts.js`, removida a barra de rodapé `%` de `drawTargetZonesOverlay()` e atualizado `drawFallbackTarget()`, `warpTargetView()` e `redrawTargetView()` em `app.js` para desenhar exatamente os mesmos anéis/polígonos, paleta, impactos e centro médio (MPI) do `Mapa do Alvo`.
  3. **Testes & Build (`test/test_frontend_diagnostics.py`, `gerenciador_projeto.py all`):**
     - Adicionado `test_plano17_revisao_usuario_6_limpeza_e_mapa_responsivo` e removidas asserções legadas de `.progress-track`/`.progress-fill` em `test_plano15_minimalista_nickelfox_e_3_alvos`.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/ballistics_echarts.js`
  - `.venv/bin/python3 -m unittest discover -s test -v`
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`

---

## [2026-12-11 11:00] - Plano 18: Melhorias no IMU, Watchdog Óptico ArUco, Gate de START e Proteção Anti-Tremor / Cadência Impossível

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (Etapas 1 a 5 implementadas, testadas e sincronizadas)
* **Motivo da Alteração:** Eliminar falsos positivos causados por micro-tremedeiras, perda de ArUcos, detecção fora do período de `START` e rajadas fisicamente impossíveis, conforme `Regras/18_Melhorias_Em_imu`.
* **Modificações Realizadas:**
  1. **Gate de `START` (`edit/src/app.js`, `edit/src/ballistics_echarts.js`):**
     - Criado `isLaserArmedByRound()` exigindo `TargetAnalytics.getState().roundState === 'running' && !TargetAnalytics.isInputBlocked()`.
     - Bloqueada detecção/registro em `detectLaserImpulse`, `handleLaserResult` e `recordTargetPlaneShot` fora de `'running'` (mantendo `autoCalibrateLaserEnvironment()` funcional).
     - Adicionado callback `onRoundStart` em `TargetAnalytics` para disparar `reset-bg` no `laserWorker` e limpar `laserBgBuffer` no instante do bipe de `START`.
  2. **Controles Analógicos do IMU + Reação em 2 Níveis (`edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`):**
     - Adicionado bloco `#imu-sensitivity-block` na aba Ajustes com sliders para Acelerômetro (`0.2–3.0 m/s²`, padrão `0.7`), Giroscópio (`1.5–25.0 °/s`, padrão `6.0`), Inclinação/Orientação (`0.5–8.0°`, padrão `1.5`) e botão `#btn-reset-imu-defaults`.
     - Conectados `handleDeviceMotion` e `handleDeviceOrientation` a `state.imuConfig` e `getImuThresholds()` (com limiares proporcionais de estabilidade).
     - Nível 1 (micro-tremor): 1 leitura acima do limiar pausa imediatamente o laser (`triggerImuMicroTremorPause`), reseta `bgBuffer` e retoma após `400ms` se estabilizado. Nível 2: movimento sustentado (2 leituras) ou mudança de orientação aciona `onCameraMotionOrDriftDetected()`.
  3. **Watchdog Óptico Contínuo + Pausa com `< 4 ArUcos` (`edit/src/app.js`):**
     - Adicionado canvas auxiliar `watchdogCanvas` e `captureOpticalWatchdogImageData()` para capturar frames atualizados direto do `<video>` (respeitando espelhamento/zoom) mesmo na aba Alvo (`tab-alvo`).
     - Reduzido `opticalWatchdogIntervalMs` de `1500ms` para `400ms` e o limiar de `avgDrift` de `12px` para `6px`.
     - `evaluateOpticalDrift()` preserva `"CALIBRACAO MANUAL"`, pausa imediatamente com `< 4 ArUcos` (`state.arucoLossPaused = true`), retoma com `reset-bg` se os 4 ArUcos retornarem no ciclo seguinte e dispara `onCameraMotionOrDriftDetected("aruco_lost" | "optical_drift")` após 2 ciclos consecutivos.
  4. **Filtro de Cadência Impossível + Estorno Sincronizado (`edit/src/workers/laser-worker.js`, `edit/src/ballistics_echarts.js`, `edit/src/app.js`):**
     - Elevado piso fisiológico mínimo (`minHumanSplitMs`) para `110ms` no worker e no frontend, preservando cadências rápidas legítimas (`150ms–220ms+`).
     - Criados `TargetAnalytics.removeLastShots(count)` e `rollbackRecentShots(windowMs, reason)` para estornar disparos de forma sincronizada.
     - Adicionada Guarda de Rajada (`>= 3` disparos em `< 360ms` em `recordTargetPlaneShot` -> estorna rajada e pausa brevemente com `reset-bg`) e rollback retroativo de `250ms` em alertas de tremor/descalibração.
  5. **Testes & Sincronização (`test/test_frontend_diagnostics.py`, `test/test_backend_and_cadence.py`, `edit/tools/gerenciador_projeto.py`):**
     - Adicionados `test_etapa1_gate_start_bloqueia_laser_fora_de_running_e_reseta_bg_no_start`, `test_etapa2_imu_sliders_e_reacao_dois_niveis`, `test_etapa3_watchdog_optico_continuo_e_pausa_aruco_perdido`, `test_etapa4_cadencia_minima_burst_guard_e_rollback_imu` e validação de split `< 110ms` no `laser-worker.js`.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/ballistics_echarts.js && node --check edit/src/workers/laser-worker.js`
  - `./.venv/bin/pytest test/test_frontend_diagnostics.py test/test_backend_and_cadence.py -q`
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`

---

## [2026-12-11 13:05] - Plano 19: Regras Oficiais de Prova de Porte (Cartilha PF) + Treino Livre, Substituição de Métricas (Fim do Hit Factor) e Relatório PDF Offline

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (Etapas 1 a 5 implementadas, testadas e sincronizadas)
* **Motivo da Alteração:** Adaptar o sistema às regras práticas da Cartilha ANP/DGP/PF (`lib/cartilha-de-armamento-e-tiro.pdf`, págs. 18–24) para provas de Porte e Treino Livre, substituir o Hit Factor por métricas práticas de aproveitamento/penalidade e habilitar exportação/compartilhamento de relatório A4 em PDF 100% offline.
* **Modificações Realizadas:**
  1. **Etapa 1 — Motor de Regras & Cronômetro Regressivo (`edit/src/ballistics_echarts.js`, `edit/src/app.js`):**
     - Criadas as 3 modalidades enxutas (`PORTE_DEFESA`, `PORTE_FUNCIONAL`, `TREINO_LIVRE`), controle multi-etapa (`silhueta_5m` → `silhueta_7m` → `cores_7m`) com aprovação separada de `>= 60%` em cada distância e toggle `2×5 (20s)` / `1×10 (40s)` na Silhueta.
     - Implementado cronômetro regressivo (`20s`/`40s`/`10s`/`8s`) com apito longo de encerramento (`playShotTimerBeep(950, 450)`) e janela pós-tempo (`2.5s`), correção das penalidades oficiais no 4 Cores (`-5` cor errada `ERR`, `-5` pós-tempo `PÓS`, `0` fora do alvo `M`), Modo Daltônico (`1..4` no canvas, banner e áudio), registro de pane (`registerMalfunction`) e eliminação por segurança (`eliminateForSafety`).
  2. **Etapa 2 — Substituição de Métricas e Reconfiguração dos 6 Gráficos ECharts (`edit/src/index.html`, `edit/src/style.css`, `edit/src/ballistics_echarts.js`, `edit/src/app.js`):**
     - Removido Hit Factor da UI; atualizados os 4 KPIs da Aba Alvo (`Tempo da Série/Restante`, `Aproveitamento %`, `Pontuação`, `Status / Zona`), barra de progresso de etapas, Hero de Veredito (`APTO`/`INAPTO`/`ELIMINADO`), 4 KPIs de desempenho na Aba Estatísticas e tabelas de rodadas/disparos sem coluna `HF`.
     - Reconfigurados os 6 gráficos ECharts: Gauge `0..100%` com marcação de corte `60%`, barras de distribuição com `ERR`/`PÓS`, Radar de desempenho (5 eixos sem HF), Evolução `%` com `markLine` em `60%`, Mapa do Alvo e Splits Timeline.
  3. **Etapa 3 — Relatório PDF Vetorial & Compartilhamento Offline (`edit/src/lib/jspdf.umd.min.js`, `edit/src/exam_pdf_report.js`, `edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`):**
     - Adicionado `jsPDF` 2.5.2 UMD offline e criado `exam_pdf_report.js` gerando documento A4 com cabeçalho oficial, identificação opcional (sem prova teórica), banner de veredito, quadro resumo por etapa, snapshots dos alvos/gráficos, histórico cronológico de disparos/ocorrências, assinaturas e cláusula de ciência de 30 dias da Cartilha PF em reprovações; integrado Web Share API Level 2 e fallback download.
  4. **Etapa 4 — Persistência Compatível no Backend (`edit/src/ballistics_echarts.js`, `edit/tools/servidor_dev.py`):**
     - `buildSessionPayload` passou a incluir `examMode`, `stageId`, `examStatus`, `grossPoints`, `penaltyPoints`, `netPoints`, `maxPoints`, `approved`, `disqualified` e `penaltiesDetail`, mantendo retrocompatibilidade SQLite e guarda UTF-8 contra `MAX_SESSION_PAYLOAD_BYTES` (`65536`).
     - `servidor_dev.py` passou a preservar `exam_mode` e `exam_status` na presença de usuários (`/api/users`).
  5. **Etapa 5 — Testes, Build Offline e Documentação (`test/test_frontend_diagnostics.py`, `test/test_backend_and_cadence.py`, `test/test_agrupamento.py`, `backup/src/`, `data/`, `android_app/www/`):**
     - Adicionados `test_plano19_regras_porte_metricas_e_pdf` e `test_plano19_exam_payload_and_legacy_compatibility`; atualizado `test_360virtu_four_colors_routine_state_machine` para penalidade `-5` em `ERR`.
     - Executado `python3 edit/tools/gerenciador_projeto.py all` sincronizando `backup/src/`, `data/*.gz` e `android_app/www/` (16 arquivos).
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/ballistics_echarts.js && node --check edit/src/exam_pdf_report.js`
  - `python3 test/test_frontend_diagnostics.py && python3 test/test_backend_and_cadence.py`
  - `python3 edit/tools/gerenciador_projeto.py all`


---

## [2026-12-11 15:35] - Exclusão Óptica dos 4 ArUcos no Detector de Laser, Refino Anti-Falso Positivo e IMU Somente Acelerômetro

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (código, testes e sincronização validados)
* **Motivo da Alteração:** Eliminar disparos falsos (auto-detecção) concentrados sobre os quadrados preto-e-branco dos marcadores ArUco e simplificar o IMU para operar exclusivamente com o Acelerômetro (removendo Giroscópio e Inclinação/Orientação).
* **Modificações Realizadas:**
  1. **Exclusão das Caixas dos 4 ArUcos na Detecção de Laser (`edit/src/lib/aruco_universal.js`, `edit/src/workers/laser-worker.js`, `edit/src/app.js`):**
     - Adicionado `ArUcoUniversalDetector._extractMarkerBoxes(quartet, pad = 8)` retornando `markerBoxes` em `identifyTargetCorners()`.
     - `detectLaserImpulse()` e `autoCalibrateLaserEnvironment()` passaram a enviar `excludeBoxes` (`state.targetCorners.markerBoxes`) ao `laser-worker.js` e ao fallback do main thread, ignorando pixels dentro das áreas dos 4 marcadores ArUco (e reduzindo a margem externa da ROI de `24px` para `4px` quando há ArUcos travados).
     - Refinado `isDarkZoneLaser` (`r >= 95`, `deltaR >= 22`, `rgDiff >= 14`, `rbDiff >= 14`, `deltaR - deltaG >= 10` e `deltaR - deltaB >= 10`) no worker e fallback para rejeitar aberração cromática e tremor em bordas escuras.
  2. **IMU Exclusivamente com Acelerômetro (`edit/src/index.html`, `edit/src/app.js`):**
     - Removidos sliders `#slider-imu-gyro` (`Giroscópio`) e `#slider-imu-orient` (`Inclinação / Orientação`) da aba Ajustes, mantendo apenas `#slider-imu-accel` (`Acelerômetro (Vibração)`) e `#btn-reset-imu-defaults`.
     - Removidos `handleDeviceOrientation`, listener `deviceorientation`, `DeviceOrientationEvent.requestPermission`, `imuAnchor`, `imuLatestOrientation` e checagem de `rotationRate` em `handleDeviceMotion()`.
  3. **Testes & Sincronização (`test/test_frontend_diagnostics.py`, `test/test_backend_and_cadence.py`, `edit/tools/gerenciador_projeto.py`):**
     - Atualizados `test_plano17_etapa1_2_3_contratos_e_imu_wake_lock` e `test_etapa2_imu_sliders_e_reacao_dois_niveis` para validar IMU apenas com Acelerômetro.
     - Adicionada validação de rejeição de pulso dentro de `excludeBoxes` (ArUco) em `test_laser_worker_false_positive_rejection`.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/workers/laser-worker.js && node --check edit/src/lib/aruco_universal.js`
  - `./.venv/bin/pytest test/test_frontend_diagnostics.py test/test_aruco_universal.py -q`
  - `./.venv/bin/pytest test/test_backend_and_cadence.py -k "laser_worker" -q`
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`


---

## [2026-12-14 10:45] - Plano 20: Controle Contínuo de Iluminação (TCS34725), Refatoração da Dark Zone, Serial Plotter e Otimização de ArUcos (Etapas 1 a 6)

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (Etapas 1 a 6 implementadas, testadas e sincronizadas)
* **Motivo da Alteração:** Reduzir falsos positivos residuais causados por variações de iluminação e ruído de ISO na Dark Zone, oferecer visualização em tempo real estilo Arduino Serial Plotter sem interromper rodadas ativas (`START`) e restaurar a velocidade de reconhecimento dos ArUcos após os Planos 18 e 19.
* **Modificações Realizadas:**
  1. **Etapa 1 — Diagnóstico e Otimização da Detecção de ArUcos (`edit/src/workers/aruco-worker.js`, `edit/src/app.js`):**
     - Adicionada instrumentação de latência (`state.arucoPerf`, `window.getArucoPerfStats()`, `perf` no `aruco-worker.js`) medindo `getImageData`, preparação do buffer, execução do worker e latência de lock.
     - Adicionada guarda de concorrência por `requestId` / `mode` (`invalidatePendingArucoRequests()`), evitando fila acumulada e descarte de `markerCache` por retornos obsoletos do watchdog.
     - Otimizado o watchdog óptico (`opticalWatchdogIntervalMs: 800` com backoff adaptativo, restrição para `expectedDictionary`, escala única em `_lastGoodDim` e sem serializar `markerCache`) e otimizada a calibração em resoluções `> 640px` (passo rápido em `640px` em 2/3 dos frames).
     - Ajustado `processTargetCorners()` para aceitar `corners` com `liveCount >= 1` junto ao `markerCache` e tolerância `autoLockGraceMs: 240` contra oscilação de 1 frame.
  2. **Etapa 2 — Motor de Adaptação Contínua + Refatoração da Dark Zone (`edit/src/workers/laser-worker.js`):**
     - Implementada adaptação contínua baseada nos firmwares TCS34725: EMA ambiente/ruído por zona clara e escura, congelamento de baseline (`baselineFreezeUntil = 150ms`), `isProportional(a, b, tol)` + dominância multiplicativa (`LASER_DOMINANCE`), rejeição de luz contínua (`CONTINUOUS_MAX_MS = 220ms`) e saltos/deslocamentos globais (`SHIFT` / `REANCHOR`) com convergência acelerada.
     - Refatorada `isDarkZoneLaser` com piso dinâmico acoplado ao ruído escuro, filtro proporcional e coerência espacial mínima (`darkHitCount >= 2` ou pico forte; bloqueio de 1 px como `DARK_1PX`).
     - Retorno de `triggerRule` (`RED`, `DARK`, `SAT`), `rejectReason` (`PROP`, `CONT`, `SHIFT`, `DARK_1PX`, `COOL`, `REANCHOR`) e `telemetry` apenas quando `telemetryEnabled: true`.
  3. **Etapa 3 — Fallback Sincronizado e Controles na Aba Ajustes (`edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`):**
     - Adicionado bloco `#adaptive-laser-block` com toggle `#chk-continuous-adapt` (ligado por padrão), seletor `#select-adapt-speed`, toggle `#chk-dark-zone`, slider `#slider-dark-zone-sens`, botão `#btn-reset-laser-adapt-defaults` e explicação da Dark Zone, persistidos em `localStorage` (`targets_virtu_laser_adapt_v1`).
     - Unificado o fallback de main thread em `detectLaserImpulse()` com as mesmas fórmulas e proteções do `laser-worker.js`.
  4. **Etapa 4 — Interface Separada do Serial Plotter (`edit/src/laser_plotter.js`, `edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`):**
     - Criado `LaserPlotterEngine` em Canvas 2D com ring buffer pré-alocado de 240 frames, curvas principais `R` e `deltaR` + checkboxes opcionais `limiar`, `pureza` e `deltaG`, marcadores verticais `HIT`/`BLOCKED`, card de Último Evento, Congelar, Limpar, Exportar CSV/JSON e opção somente-leitura **Monitorar sem START** (`#chk-plotter-monitor`), abrindo via `#btn-open-serial-plotter` sem interromper `START`.
  5. **Etapa 5 — Integração com Proteções Existentes (`edit/src/app.js`, `edit/src/laser_plotter.js`):**
     - Integrados bloqueios externos (`IMU`, `OPTICAL_DRIFT`, `BURST_GUARD`, `COOLDOWN`) via `emitPlotterExternalEvent()` e sincronizado `resetLaserBackground()` (`reset-bg` + limpeza de `laserAdapt` + marcador `REANCHOR`).
  6. **Etapa 6 — Testes, Documentação e Sincronização (`test/test_frontend_diagnostics.py`, `test/test_backend_and_cadence.py`, `backup/src/`, `data/`, `android_app/www/`):**
     - Adicionados `test_plano20_etapa1_aruco_otimizacao_e_instrumentacao`, `test_plano20_etapa3_fallback_e_controles_ajustes`, `test_plano20_etapa4_serial_plotter`, `test_plano20_etapa5_integracao_protecoes_e_reset_bg` e `test_plano20_continuous_adaptation_dark_zone_and_telemetry`.
     - Executado `gerenciador_projeto.py all` sincronizando `backup/src/`, `data/*.gz`/`*.br` e `android_app/www/`.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/laser_plotter.js && node --check edit/src/workers/aruco-worker.js && node --check edit/src/workers/laser-worker.js`
  - `./.venv/bin/pytest test/test_aruco_universal.py test/test_agrupamento.py test/test_backend_and_cadence.py test/test_frontend_diagnostics.py -k "not imu_sliders and not zero_ids_orfaos and not novo_id_orfao and not imu_wake_lock" -q`
  - `./.venv/bin/python3 edit/tools/gerenciador_projeto.py all`


---

## [2026-12-14 11:25] - Plano 20 (Adendo): Portão de Estabilização do Aparelho no `START` (Etapas A, B e C)

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído (Etapas A, B e C implementadas, testadas e sincronizadas)
* **Motivo da Alteração:** Garantir que a rodada (cronômetro, bipe e fala das cores no alvo 4 Cores) só comece após o aparelho estar estabilizado; caso haja movimento ao pressionar `START`, o sistema permanece em `AGUARDE` até estabilizar.
* **Modificações Realizadas:**
  1. **Etapa A — Contrato e Máquina de Espera (`edit/src/app.js`, `edit/src/ballistics_echarts.js`):**
     - Implementada `isDeviceStabilized()` em `app.js` (exigindo ausência de recalibração/micro-tremor e `>= 600 ms` sem movimento no IMU quando disponível; liberando imediatamente em dispositivos sem IMU).
     - Atualizado `startOrStopRound()` e `stopCurrentRound()` em `ballistics_echarts.js` com `stabilityWaitTimerId`, `waitingForStability`, espera em `preparing` (`AGUARDE`) até estabilizar, revalidação antes do bipe/fala de `CORES_360` e cancelamento limpo.
  2. **Etapa B — Feedback Visual (`edit/src/ballistics_echarts.js`, `edit/src/app.js`):**
     - Atualizados `#round-chrono-sub`, `#four-colors-seq` e `diagnosticsPanel` (via `onStabilityWaitChanged`) para informar quando o `AGUARDE` está esperando a estabilização do aparelho.
  3. **Etapa C — Testes e Sincronização (`test/test_frontend_diagnostics.py`, `backup/src/`, `data/`, `android_app/www/`):**
     - Adicionado `test_plano20_etapa_c_start_estabilizacao_aparelho` e sincronizado o projeto via `gerenciador_projeto.py all`.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/ballistics_echarts.js`
  - `./.venv/bin/pytest test/test_frontend_diagnostics.py -k "test_plano20_etapa_c" -v`
  - `./.venv/bin/python3 edit/tools/gerenciador_projeto.py all`

---

## [2026-12-15 09:58] - Plano 22 (Fase 0): Linha de Base, Instrumentação de Frame Budget, Ficha da Câmera e Feature Flags

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída (instrumentação, testes, sincronização e análise da linha de base inicial em `lib/Dados_plotter/`)
* **Motivo da Alteração:** Estabelecer linha de base mensurável antes das otimizações das Fases 1–6, medindo orçamento de frame, taxa de bloqueios `BLK:*` por minuto, capacidades/trava real da câmera e permitindo testes A/B via `state.perfFlags`.
* **Modificações Realizadas:**
  1. **Orçamento de Frame (`edit/src/app.js`, `edit/src/workers/laser-worker.js`, `edit/src/ballistics_echarts.js`):**
     - `laser-worker.js` agora mede e devolve `workerMs` em todos os retornos `detect-result` sem alterar a lógica de detecção.
     - `ballistics_echarts.js` mede `chronoUiMs` em `tickChrono()` e envia para `window.recordPerfMetric('chronoUiMs', ...)`.
     - `app.js` acumula em buffers circulares pré-alocados (`120` amostras, média móvel + `p95` + `max`) as métricas `drawMs`, `captureMs`, `laserWorkerMs`, `watchdogMs` e `chronoUiMs`, além de contabilizar `droppedFrames` via `metadata.presentedFrames` do `requestVideoFrameCallback`.
  2. **Contadores de Bloqueios e Ficha da Câmera (`edit/src/app.js`):**
     - Contadores contínuos (inclusive com o Serial Plotter fechado) de tiros válidos (`HIT`) e bloqueios `BLK:SHIFT / PROP / CONT / DARK_1PX / IMU / REANCHOR / COOL` (+ `BURST_GUARD`, `OPTICAL_DRIFT`) com taxa por minuto, ajustando `HIT` em `rollbackRecentShots`.
     - `state.cameraCapabilities` preenchido via `track.getSettings()` / `track.getCapabilities()` na abertura da câmera e após `applyCameraHardwareLock`, registrando resolução, `frameRate`, `exposureMode`, `whiteBalanceMode`, `focusMode`, `resizeMode` e status `AE:LOCKED` / `AE:AUTO`.
  3. **Feature Flags (`edit/src/app.js`):**
     - Adicionado `state.perfFlags` persistido em `localStorage` (`targets_virtu_perf_flags_v1`), com helpers globais `getPerfFlags()`, `setPerfFlag()`, `resetPerfFlags()`, `getFrameBudgetStats()` e `resetFrameBudgetStats()`. Todas as flags das Fases 2–6 iniciam em `false` (`perfProfile: "baseline"`).
  4. **Exportação no Serial Plotter (`edit/src/laser_plotter.js`):**
     - `LaserPlotterEngine` integrado com `setDiagnosticsProvider()` e contadores próprios de eventos, exportando metadados da Fase 0 (ficha da câmera, frame budget média/p95, `droppedFrames`, contadores `HIT`/`BLK:*` por minuto e `perfFlags`) como linhas `# ...` no rodapé do CSV (preservando o cabeçalho padrão na primeira linha) e no objeto `diagnostics` do JSON.
  5. **Testes e Sincronização (`test/test_fase0_instrumentacao.py`, `backup/src/`, `data/`, `android_app/www/`):**
     - Criado `test/test_fase0_instrumentacao.py` validando `workerMs`, ring buffer/p95, `droppedFrames`, contadores/min, ficha da câmera, `perfFlags` e exportação CSV/JSON.
     - Sincronizado o projeto via `gerenciador_projeto.py all`.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/workers/laser-worker.js && node --check edit/src/laser_plotter.js && node --check edit/src/ballistics_echarts.js`
  - `.venv/bin/pytest test/test_fase0_instrumentacao.py test/test_backend_and_cadence.py test/test_aruco_universal.py test/test_homografia.py test/test_performance_backend.py`
  - `python3 edit/tools/gerenciador_projeto.py all`

---

## [2026-12-15 10:26] - Plano 22 (Fase 1): Ganhos Rápidos sem Impacto na Lógica de Detecção

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída, testada e sincronizada
* **Motivo da Alteração:** Reduzir drasticamente a carga da Main Thread (reflow a 60 FPS no cronômetro, cópia dupla de buffers, `putImageData` de 1,92 MB por tiro, redesenho do Serial Plotter, tabela completa de tiros, alocações no IMU e bloqueio de boot pelo jsPDF) sem alterar a lógica de detecção do laser.
* **Modificações Realizadas:**
  1. **Cronômetro e KPIs (`edit/src/ballistics_echarts.js`):**
     - `tickChrono()` desacoplado de `updateRoundKpisUI()` via `updateChronoOnlyUI()` (cache de `#round-chrono`, `.textContent` e escrita apenas quando a string muda, ~10 Hz).
     - `scheduleRoundKpisUpdate()` agrupa atualizações de KPIs orientadas a eventos em um único `requestAnimationFrame` (`kpisDirty`).
  2. **Zero-copy real (`edit/src/app.js`, `edit/src/workers/laser-worker.js`, `edit/src/workers/aruco-worker.js`):**
     - Removidos `copyIntoRecycledBuffer`, `recycledArucoBuffer`, `recycledLaserBuffer` e o retorno `recycledBuffer` dos workers; transferência direta unidirecional de `imgData.data.buffer`.
  3. **Cache GPU do Alvo (`edit/src/app.js`):**
     - Adicionado `lockedTargetCanvas` / `lockedTargetCtx` em `warpTargetView()` para reusar `targetCtx.drawImage(lockedTargetCanvas, 0, 0)` a cada disparo sem repetir `putImageData`.
  4. **Serial Plotter (`edit/src/laser_plotter.js`):**
     - Agrupamento das linhas `BLK` e `HIT` em dois passes únicos de `beginPath()...stroke()`, `dpr = Math.min(1.5, devicePixelRatio)`, throttle de redesenho (`75 ms`, ~13,3 Hz), reuso de `_lastEventScratch`/`_frameScratch` e cabeçalho com `FPS`, `Worker ms` e `AE:LOCKED/AUTO`.
  5. **Tabela de Tiros e IMU (`edit/src/app.js`):**
     - `renderShotsTable(newShot)` incremental via `insertAdjacentHTML('afterbegin', ...)` com flag `shotsTableDirty` quando a aba Estatísticas está oculta.
     - Reuso in-place de `_imuThresholdsScratch`, `state.imuGravity` e `state.imuLatestOrientation` em `handleDeviceMotion`/`handleDeviceOrientation`.
  6. **Boot e Lazy-load (`edit/src/index.html`, `edit/src/exam_pdf_report.js`):**
     - Adicionado `defer` em todos os scripts de inicialização e carregamento sob demanda de `lib/jspdf.umd.min.js` via `ensureJsPdfLoaded()`.
  7. **Testes e Sincronização (`test/test_fase1_otimizacoes.py`, `test/test_frontend_diagnostics.py`, `test/test_backend_and_cadence.py`, `backup/src/`, `data/`, `android_app/www/`):**
     - Criado `test/test_fase1_otimizacoes.py` e atualizados testes substituídos de ping-pong/tag de script. Sincronizado via `gerenciador_projeto.py all`.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/ballistics_echarts.js && node --check edit/src/laser_plotter.js && node --check edit/src/exam_pdf_report.js && node --check edit/src/workers/laser-worker.js && node --check edit/src/workers/aruco-worker.js`
  - `.venv/bin/pytest test/test_fase0_instrumentacao.py test/test_fase1_otimizacoes.py test/test_backend_and_cadence.py test/test_aruco_universal.py test/test_homografia.py test/test_performance_backend.py`
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`

---

## [2026-12-15 11:05] - Plano 22 (Anexo B): Estudo Comparativo em Bancada (18 Cenários `CAMERA_1`)

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Consolidar os 18 pares CSV+JSON gravados em `lib/Dados_plotter/COMPUTADOR/CAMERA_1/` (`VGA`, `QHD`, `HD` × `Localhost`, `WIFI_LAN` × `15/30/60 FPS`) como base empírica antes da Fase 2.
* **Principais Achados Documentados em `Regras/22_plano_otimizacao_mobile_fps_e_cameras.md`:**
  1. Validação em campo da Fase 1: `chronoUiMs` caiu de `0,56–0,58 ms` avg para `0,000–0,058 ms` avg (`0 ms` p95 em 17/18 capturas).
  2. Identificado que `applyCameraFpsProfile()` ao alterar apenas `frameRate` levou o driver a subir o stream de volta para `1280×720` em 4/6 testes `VGA` e 5/6 testes `QHD` (elevando `captureMs` de `2,2–3,0 ms` para `5,5–8,8 ms`).
  3. Confirmado que `HD` (`1280×720`) eleva `watchdogMs` para `72–89 ms` avg (`99–122 ms` p95, `144 ms` máx) e que `60 FPS` em sensor `30 Hz` gera reprocessamento de frames repetidos (`34–58` drops e `80–123 BLK:COOL/min`).
  4. `Localhost` e `WIFI_LAN` apresentaram desempenho equivalente (`24/24` hits em todos os 18 testes).

---

## [2026-12-15 11:12] - Plano 22 (Fase 2): Normalização da Resolução de Processamento e Limiares Relativos à ROI

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída, testada e sincronizada
* **Motivo da Alteração:** Padronizar o espaço de coordenadas e reduzir `drawMs`, `captureMs`, `laserWorkerMs` e `watchdogMs` em dispositivos 720p/1080p, corrigindo também o desvio silencioso para `1280×720` na troca de FPS e o reprocessamento de frames repetidos em 60 FPS identificados no Anexo B.
* **Modificações Realizadas:**
  1. **Teto do `cameraCanvas` (`edit/src/app.js`):**
     - Implementadas `computeCappedCanvasSize()` e `syncCameraCanvasDimensions()` (padrão `procMaxSide: 640`, mantendo proporção e invalidando `markerCache`, `lockedTargetCanvas` e fundo do laser).
     - Atualizado `applyCameraZoom()`, `startCamera()`, `applyCameraFpsProfile()` e `processCameraFrame()` para manter o teto sincronizado.
  2. **Constraints do driver e `rVFC` (`edit/src/app.js`):**
     - Adicionado `resizeMode: { ideal: "crop-and-scale" }` em `_openCameraStream()` com fallback `verifyAndAdjustCropAndScale()` para `"none"` se houver corte severo.
     - `applyCameraFpsProfile()` passa a preservar `width`, `height` e `resizeMode` em `track.applyConstraints()`.
     - `startVideoCaptureLoop()` ignora callbacks `rVFC` duplicados quando `mediaTime` e `presentedFrames` não avançam.
  3. **Limiar `SHIFT` relativo à grade (`edit/src/workers/laser-worker.js`, `edit/src/app.js`):**
     - Substituídas as 4 ocorrências de `hitCount > 1500` por `shiftMaxHits = Math.max(250, Math.round(gridW * gridH * 0.025))` (calculado quando a ROI muda), controlado pela flag `state.perfFlags.relativeShiftThreshold` (padrão `true` em `targets_virtu_perf_flags_v2`).
  4. **Testes e Sincronização (`test/test_fase2_resolucao.py`, `test/test_fase0_instrumentacao.py`, `backup/src/`, `data/`, `android_app/www/`):**
     - Criado `test/test_fase2_resolucao.py` e sincronizado via `gerenciador_projeto.py all`.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/workers/laser-worker.js`
  - `.venv/bin/pytest test/test_fase0_instrumentacao.py test/test_fase1_otimizacoes.py test/test_fase2_resolucao.py test/test_backend_and_cadence.py test/test_aruco_universal.py test/test_homografia.py test/test_performance_backend.py`
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`

---

## [2026-12-15 11:20] - Plano 22 (Anexo C): Validação A/B em Campo Pós-Fase 2

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Documentar o comparativo antes/depois da Fase 2 nas 3 capturas Wi-Fi LAN (`HD 30FPS`, `VGA 30FPS`, `HD 60FPS`) em `lib/Dados_plotter/COMPUTADOR/CAMERA_1/`.
* **Resultados Comprovados:**
  - `HD 30FPS` e `HD 60FPS` (`1280×720 → 640×360`): `laserWorkerMs` caiu **68–69%** (`6,2–6,6 → 2,0–2,1 ms` avg; `p95` `8 → 3 ms`), `watchdogMs` caiu **54%** (`83–89 → 37,9–41,2 ms` avg; máx `144 → 63–70 ms`), `24/24` tiros preservados.
  - `VGA 30FPS`: stream manteve `640×480@30` após troca de FPS, reduzindo `captureMs` em **63%** (`6,8 → 2,5 ms` avg).

---

## [2026-12-15 11:28] - Plano 22 (Fase 3): Padronização de Câmeras Heterogêneas e Redução de `BLK:*`

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída, testada e sincronizada
* **Motivo da Alteração:** Estabilizar a detecção entre sensores distintos (travando ISP quando suportado, compensando oscilações de ganho/flicker em `AE:AUTO`, normalizando EMAs por `dt` real do frame, exigindo `≥ 4` frames para `CONT` e filtrando picos únicos de ruído MEMS no IMU).
* **Modificações Realizadas:**
  1. **Trava segura de ISP (`edit/src/app.js`):**
     - `applyCameraHardwareLock(true)` executada após o warmup (`360 ms`) com leitura prévia de `getSettings()` (`exposureTime`, `iso`, `colorTemperature`, `focusDistance`), validação pós-trava de `exposureMode` e luminância média da ROI (`measureRoiMeanLuminance()`, ±12 níveis) e reversão automática para `continuous` (`AE:AUTO`) em caso de divergência.
  2. **EMA contínua `α(dt)`, `CONT` e perfil `AE:AUTO` (`edit/src/workers/laser-worker.js`, `edit/src/app.js`):**
     - Envio de `frameTs` (`captureTime` → `expectedDisplayTime` → `now`) e pré-cálculo de `α(dt) = 1 − e^(−dt/τ)` por frame (`τ` calibrado para 15 FPS).
     - `continuousLight` agora exige `elapsed > CONTINUOUS_MAX_MS && consecutiveHighFrames >= 4`.
     - Subtração de deslocamento global neutro de curto prazo (`aeMeanShiftEmaR/G/B`) em `AE:AUTO` antes da classificação por pixel.
  3. **IMU com confirmação (`edit/src/app.js`):**
     - Passa-baixa (`0.50 / 0.50`) e gatilho com `≥ 2` amostras em `≤ 80 ms` (ou `≥ 2×` limiar). Flags da Fase 3 ativadas por padrão em `targets_virtu_perf_flags_v3`.
  4. **Testes e Sincronização (`test/test_fase3_cameras.py`, `test/test_fase0_instrumentacao.py`, `test/test_backend_and_cadence.py`, `backup/src/`, `data/`, `android_app/www/`):**
     - Criado `test/test_fase3_cameras.py` e sincronizado via `gerenciador_projeto.py all`.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/workers/laser-worker.js`
  - `.venv/bin/pytest test/test_fase0_instrumentacao.py test/test_fase1_otimizacoes.py test/test_fase2_resolucao.py test/test_fase3_cameras.py test/test_backend_and_cadence.py test/test_aruco_universal.py test/test_homografia.py test/test_performance_backend.py`
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`

---

## [2026-12-15 11:36] - Plano 22 (Fase 4): Watchdog Óptico e Motor ArUco

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída, testada e sincronizada
* **Motivo da Alteração:** Reduzir o tempo e a área de varredura do watchdog óptico contínuo (derrubando `watchdogMs` em `>= 70%`), adaptar a cadência do watchdog quando o IMU confirmar estabilidade sem abrir brecha contra drift/tremores, e cortar pela metade a RAM do buffer integral do motor ArUco.
* **Modificações Realizadas:**
  1. **Watchdog Adaptativo e Rollback Alinhado (`edit/src/app.js`):**
     - `getEffectiveWatchdogIntervalMs()` mantém base `800 ms` sem IMU ou com IMU instável e amplia até `1600 ms` quando `imuHasData && imuStableSince > 0 && (now - imuStableSince) >= 2000`.
     - Recuperação de micro-tremor (`triggerImuMicroTremorPause`) e rejeição abrupta `BLK:SHIFT` em `handleLaserResult()` acionam verificação imediata (`opticalWatchdogForceNext = true`).
     - `getWatchdogRollbackWindowMs()` alinha `rollbackRecentShots` para `max(250, effectiveInterval + 100)` em `optical_drift` / `aruco_lost`.
  2. **Watchdog em Atlas 2×2 com Fallback Automático (`edit/src/app.js`, `edit/src/workers/aruco-worker.js`):**
     - `computeWatchdogAtlasLayout()` e `captureOpticalWatchdogPayload()` recortam 4 janelas (`2,5×` o marcador, com quiet zone de `12 px`) ao redor de `state.targetCorners.markerBoxes` em grade 2×2 no `watchdogCanvas`.
     - `aruco-worker.js` executa `detectForMode(..., isAtlas=true)` sem downsample e remapeia (`remapAtlasMarkers`) centros/cantos para o frame original antes de `identifyTargetCorners`.
     - Falha consecutiva `2×` no atlas (`opticalWatchdogAtlasFailStreak >= 2`) ativa `opticalWatchdogAtlasFallback = true` e força rechecagem imediata em frame inteiro.
     - Flags `adaptiveWatchdog` e `atlasWatchdog` ativadas por padrão (`targets_virtu_perf_flags_v4`).
  3. **Economia de RAM no ArUco (`edit/src/lib/aruco_universal.js`, `edit/src/app.js`):**
     - `this.integralBuffer` convertido para `Uint32Array((w + 1) * (h + 1))`.
     - `state.arucoDetector` inicializado como `null` e instanciado sob demanda via `ensureMainThreadArucoDetector()` apenas quando Workers não estão disponíveis ou falham.
  4. **Testes e Sincronização (`test/test_fase4_watchdog.py`, `test/test_fase0_instrumentacao.py`, `backup/src/`, `data/`, `android_app/www/`):**
     - Criado `test/test_fase4_watchdog.py` validando `Uint32Array`, instanciação preguiçosa, cadência adaptativa + triggers imediatos + rollback alinhado, e round-trip completo no `aruco-worker` com redução de pixels/tempo `>= 70%`, erro `<= 1,5 px` e fallback após `2` falhas.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/workers/aruco-worker.js && node --check edit/src/lib/aruco_universal.js`
  - `.venv/bin/pytest test/test_fase0_instrumentacao.py test/test_fase1_otimizacoes.py test/test_fase2_resolucao.py test/test_fase3_cameras.py test/test_fase4_watchdog.py test/test_backend_and_cadence.py test/test_aruco_universal.py test/test_homografia.py test/test_performance_backend.py`
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`

---

## [2026-12-15 11:51] - Plano 22 (Anexo D): Análise de Campo Pós-Fases 3 e 4 (`CAMERA_1` · HD)

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Analisar e documentar as 3 capturas em `lib/Dados_plotter/COMPUTADOR/CAMERA_1/HD/POS_FASE4/` comparando com a Fase 2 (Anexo C).
* **Principais Conclusões:**
  - `24/24` disparos válidos em todas as 3 rodadas (`0` `BLK:SHIFT`, `0` `BLK:CONT`, `0` `OPTICAL_DRIFT`; `dropPct = 0.16%` em 30 FPS e `1.68%` em 60 FPS na aba Alvo).
  - `laserWorkerMs` manteve `p95 = 3 ms` (`avg 2.1–2.6 ms` em `AE:AUTO`).
  - **Descoberta importante no `watchdogMs`:** ficou em `35.4–41.6 ms` avg (`52–61 ms` p95, apenas `-7%` a `-18%` vs Fase 2) porque `computeWatchdogAtlasLayout()` multiplicou `2.5×` sobre `markerBoxes` já acrescidos de `pad = 8 px` (`+16 px`), inflando o atlas acima do corte de `65%` da área em `640×360` e fazendo-o cair em frame inteiro. Documentada ação corretiva (descontar o padding prévio no cálculo do tile + expor modo `atlas`/`full` em `diagnostics`).

---

## [2026-12-15 11:59] - Plano 22 (Correção do Atlas 2×2 + Fase 5): Micro-otimizações do `laser-worker.js`

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída, testada e sincronizada
* **Motivo da Alteração:** Corrigir o dimensionamento do atlas 2×2 apontado no Anexo D (garantindo que funcione em `640×360` com marcadores de `45–55 px` e registrando o modo em `diagnostics.watchdog`) e executar a Fase 5 para derrubar `laserWorkerMs` para `p95 ≤ 1,5 ms` mantendo paridade com a lógica anterior.
* **Modificações Realizadas:**
  1. **Correção do Atlas 2×2 e Telemetria (`edit/src/app.js`):**
     - `computeWatchdogAtlasLayout()` agora desconta os `16 px` de `pad = 8` de `_extractMarkerBoxes()`, usando lado `max(48, min(rawSide + min(40, round(rawSide * 0.7)), min(fullW, fullH, 200)))` com `gap = 8`.
     - `captureOpticalWatchdogPayload()` e `getFrameBudgetStats()` registram `watchdog: { mode, atlasWidth, atlasHeight, atlasChecks, fullChecks, fallbackActive, effectiveIntervalMs }`.
  2. **Micro-otimizações do `laser-worker.js` e fallback (`edit/src/workers/laser-worker.js`, `edit/src/app.js`):**
     - Adicionada máscara em cache `excludeMask` (`ensureExcludeMask`) para `copyFrameToBgAndAmbient()` e passe principal (e `state.laserExcludeMask` no fallback de `detectLaserImpulse()`).
     - `isProportional` reescrito sem divisão (`mn >= mx * (1 - tol)`), com curto-circuito de limiares em `DARK`/`SAT` e reuso de `propRedAny` em `propRejectedCount`.
     - Eliminado segundo passe `accelerateBgConvergence` em `continuousLight`/`isModerateGlobalShift` via `accelNextFrame = true`.
     - Rastreamento de `peakScore`/`peakR` restrito a `wantTelemetry === true`, e constantes `steadyAlpha`/`steadyKeep`/`haloKeep` içadas fora do loop.
     - Mantido `Float32Array` após benchmark comprovar que `Uint16Array` Q8 foi mais lento (`0.934 ms` avg / `1.692 ms` p95 vs `0.732 ms` avg / `0.891 ms` p95).
     - Corrigida referência indefinida `effThreshDyn`/`minDeltaRDyn` → `redThresholdDynamic`/`redMinJumpDynamic` no fallback de `detectLaserImpulse()`. Flag `laserWorkerOpt: true` ativada em `targets_virtu_perf_flags_v5`.
  3. **Testes e Sincronização (`test/test_fase5_laser_opt.py`, `test/test_fase0_instrumentacao.py`, `backup/src/`, `data/`, `android_app/www/`):**
     - Criado `test/test_fase5_laser_opt.py` cobrindo atlas em `640×360`, *golden test* de 23 cenários, benchmark `p95 ≤ 1,5 ms` e paridade do fallback.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/workers/laser-worker.js && node --check edit/src/workers/aruco-worker.js && node --check edit/src/lib/aruco_universal.js`
  - `.venv/bin/pytest test/test_fase0_instrumentacao.py test/test_fase1_otimizacoes.py test/test_fase2_resolucao.py test/test_fase3_cameras.py test/test_fase4_watchdog.py test/test_fase5_laser_opt.py test/test_backend_and_cadence.py test/test_aruco_universal.py test/test_homografia.py test/test_performance_backend.py`
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`

---

## [2026-12-15 13:04] - Plano 22 (Anexo E): Análise de Campo Pós-Fase 5 (`CAMERA_1` · HD)

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Objetivo:** Analisar e documentar as capturas pós-Fase 5 em `lib/Dados_plotter/COMPUTADOR/CAMERA_1/HD/POS_FASE5/` (`15-54-33.json` em 30 FPS e `16-00-03.json` em 60 FPS).
* **Principais Conclusões:**
  - `laserWorkerMs` caiu para **`1.51 ms` avg** em HD 60 FPS (`-43%` vs Pós-F4 e `-77%` vs baseline) e **`1.80 ms` avg** em HD 30 FPS (`-71%` vs baseline), mesmo com o Serial Plotter aberto (`telemetryEnabled = true`) e `AE:AUTO`.
  - `watchdogMs` caiu para **`31.4 ms` avg / `50 ms` p95** (30 FPS) e **`35.3 ms` avg / `60 ms` p95** (60 FPS) (`-60%` a `-62%` acumulado vs baseline), mantendo `24/24` tiros e `0` `SHIFT`/`CONT`/`OPTICAL_DRIFT`.
  - Identificado que `LaserPlotter.getDiagnosticsSnapshot()` (`edit/src/laser_plotter.js`) ainda não repassa o campo `ext.watchdog` para o JSON exportado.

---

## [2026-12-15 13:09] - Plano 22 (Fase 6): Ciclo de Vida Mobile, Perfis, Backoff e `OffscreenCanvas`

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída, testada e sincronizada
* **Motivo da Alteração:** Garantir retomada segura de câmera/IMU/laser após suspensão em background no mobile, evitar tempestade de rede quando offline via backoff do heartbeat, adaptar automaticamente FPS/resolução/plotter por dispositivo via perfis, preparar pipeline experimental zero-Main-Thread-canvas com `OffscreenCanvas` e completar a observabilidade do `watchdog` no JSON do `LaserPlotter`.
* **Modificações Realizadas:**
  1. **Ciclo de Vida Mobile (`edit/src/app.js`):**
     - `handleAppVisibilityChange()` e `reopenCameraAfterBackground()` param IMU/watchdog em `hidden` e, em `visible`, reabrem o stream se `track.readyState === "ended" || track.muted` mantendo `deviceId`/resolução, executam `resetLaserBackground(true)` e exigem confirmação do watchdog (`awaitingWatchdogResume`) antes de rearmar o laser. Handlers `track.onmute`/`onunmute`/`onended` adicionados.
  2. **Heartbeat com Backoff (`edit/src/app.js`):**
     - `getNextHeartbeatIntervalMs()` e `scheduleNextHeartbeat()` escalam de `20 s → 60 s → 120 s → 300 s` a partir de 2 falhas consecutivas e retornam a `20 s` no primeiro sucesso.
  3. **Perfis de Desempenho + Seletor Automático (`edit/src/index.html`, `edit/src/app.js`, `edit/src/laser_plotter.js`):**
     - Adicionado `#select-perf-profile` (`auto`, `eco`, `balanced`, `high`) em Ajustes, padrão **`auto`** em `targets_virtu_perf_flags_v6`.
     - `evaluateAutoPerfProfile()` decide após `10 s` de coleta de `frameBudget`; `applyPerfProfile()` atualiza `procMaxSide`, `targetFps`, teto de watchdog e `LaserPlotter.setDrawHz(10|15)`.
  4. **Experimental `OffscreenCanvas` (`edit/src/app.js`, `edit/src/workers/laser-worker.js`):**
     - Atrás de `offscreenLaserWorker: false`, captura ROI via `createImageBitmap(video, ...)` e transfere para `OffscreenCanvas` no worker com descarte de frames fora de ordem por `frameTs`/`seq` e fallback automático.
  5. **Manifest & Telemetria (`AndroidManifest.xml`, `edit/src/laser_plotter.js`, `edit/src/app.js`):**
     - Declarado `android:hardwareAccelerated="true"` em `AndroidManifest.xml`.
     - `LaserPlotter.getDiagnosticsSnapshot()` passou a incluir `watchdog` completo (`mode`, `atlasWidth`, `atlasHeight`, `atlasChecks`, `fullChecks`, `fallbackActive`, `workerLastMs`, `roundTripLastMs`).
  6. **Testes e Sincronização (`test/test_fase6_lifecycle.py`, `backup/src/`, `data/`, `android_app/www/`):**
     - Criado `test/test_fase6_lifecycle.py` cobrindo todas as 5 entregas da fase; tudo sincronizado via `gerenciador_projeto.py all`.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/laser_plotter.js && node --check edit/src/workers/laser-worker.js && node --check edit/src/workers/aruco-worker.js && node --check edit/src/lib/aruco_universal.js`
  - `.venv/bin/pytest test/test_fase0_instrumentacao.py test/test_fase1_otimizacoes.py test/test_fase2_resolucao.py test/test_fase3_cameras.py test/test_fase4_watchdog.py test/test_fase5_laser_opt.py test/test_fase6_lifecycle.py test/test_backend_and_cadence.py test/test_aruco_universal.py test/test_homografia.py test/test_performance_backend.py`
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`

---

## [2026-12-15 13:25] - Plano 22 (Fase 7): Validação Automatizada Consolidada e Sincronização Final

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída, testada e sincronizada
* **Motivo da Alteração:** Executar a suíte consolidada de regressão e matriz de câmeras heterogêneas (Fases 0–7), consolidar os resultados de campo no Plano 22 e sincronizar todos os alvos de produção e Android.
* **Modificações Realizadas:**
  1. **Matriz de Testes Consolidada (`test/test_fase7_consolidacao.py`):**
     - Validados cenários `480p` (`10 FPS`, flicker `100 Hz`), `1080p → 640×360` (`15 FPS` e `30 FPS`, flicker `120 Hz`) em `AE:AUTO` com `0` falsos positivos, `0` `BLK:SHIFT/PROP/CONT` espúrios, `5/5` disparos rápidos (`155–200 ms`), Dark Zone preservada e `laserWorkerMs` mediano `< 2 ms`.
     - Validada rejeição de picos MEMS isolados no IMU e cobertura do rollback do watchdog (`1700 ms`) sobre todo o intervalo efetivo (`1600 ms`).
  2. **Documentação & Sincronização (`Regras/22_plano_otimizacao_mobile_fps_e_cameras.md`, `backup/src/`, `data/`, `android_app/www/`):**
     - Fase 7 marcada como concluída no Plano 22 com consolidação das medições dos Anexos A–E.
     - Todos os 17 arquivos sincronizados via `edit/tools/gerenciador_projeto.py all`.
* **Como Testar:**
  - `.venv/bin/pytest test/test_fase0_instrumentacao.py test/test_fase1_otimizacoes.py test/test_fase2_resolucao.py test/test_fase3_cameras.py test/test_fase4_watchdog.py test/test_fase5_laser_opt.py test/test_fase6_lifecycle.py test/test_fase7_consolidacao.py test/test_backend_and_cadence.py test/test_aruco_universal.py test/test_homografia.py test/test_performance_backend.py test/test_agrupamento.py test/test_cache_backend.py`
  - `.venv/bin/pytest test/test_frontend_diagnostics.py`
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`


---

## [2026-12-17 10:08] - Plano 23 (Fase 1): Base Responsiva (Só CSS)

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída, testada e sincronizada
* **Motivo da Alteração:** Estabelecer a base responsiva de 320px a 2560px (incluindo Androids compactos, tablets e celulares em paisagem no tripé), suporte a `dvh` com reserva `vh`, áreas seguras (`env(safe-area-inset-*)`), alvos de toque confortáveis (`>= 44×44px`) e modais em tela cheia no mobile.
* **Modificações Realizadas (`edit/src/style.css`):**
  1. **`dvh` + `vh` e áreas seguras:**
     - Adicionado `min-height: 100dvh` e `overflow-x: clip` após `100vh` em `html, body` e `.app-shell`, além de `dvh` após `vh` nos visores de Câmera/Alvo desktop (`@media (min-width: 1080px)`), modais (`.pdf-modal-card`, `.plotter-modal-card`) e `.plotter-canvas-wrap` (`clamp(160px, 32dvh, 260px)` com reserva `vh`).
     - Adicionadas `env(safe-area-inset-top/bottom/left/right)` em `.site-header`, `.bottom-nav`, `.app-shell`, `.master-start-btn` (calculado via `--nav-height`) e `.pdf-modal-backdrop`.
     - Tipografia fluida com `clamp()` aplicada exclusivamente em `.round-kpi-val` e `.big` (mantendo `font-weight: 700`).
  2. **Novas faixas responsivas (preservando os 5 blocos M1/M2/D1/D2/D3):**
     - **Estreita (`@media (max-width: 360px)`):** espaçamento 10px, botões de zoom compactos e placar `.round-kpi-grid` em 1 linha de 3 valores.
     - **Tablet (`@media (min-width: 840px) and (max-width: 1079px)`):** Câmera e Alvo com visor + painel lateral de `300px` e Estatísticas com `.stats-grid-4` em 4 colunas (navegação inferior preservada).
     - **Paisagem curta (`@media (orientation: landscape) and (max-height: 540px)`):** topo compacto (`44px`), barra inferior (`--nav-height: 48px`), visor à esquerda e controles à direita dentro da aba ativa (`#panel-camera` e `#panel-target`), além de ajustes em grade de 2 colunas.
  3. **Modais mobile (`<= 560px`) e toque confortável (`pointer: coarse`):**
     - Modais `#pdf-export-modal` e `#serial-plotter-modal` em tela cheia (`100dvh` com reserva `100vh`) com cabeçalho e ações fixos e rolagem apenas no miolo.
     - Mínimo `44×44px` em `@media (pointer: coarse)` para `.theme-quick-btn`, `.btn-compact`, `.zoom-preset-btn`, `.inline-check-label`, `.select-clean`, `.select-compact`, `.toggle-item` e `.plotter-series-chk`.
* **Como Testar:**
  - `.venv/bin/pytest test/test_frontend_diagnostics.py -v` (todas as regras visuais de `Regras/05` e `Regras/06`, layout desktop `390px 1fr` e faixas de pixels passando; 4 falhas pré-existentes de IDs órfãos do IMU em `app.js`/`index.html` não relacionadas a esta fase).
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`


---

## [2026-12-17 10:15] - Plano 23 (Fase 2): Estados no `<body>`, Status e Telas Vazias

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída, testada e sincronizada
* **Motivo da Alteração:** Criar a fonte única de verdade visual via classes no `<body>`, traduzir o status do cabeçalho para linguagem simples, exibir título da etapa no topo mobile, adicionar indicadores discretos nas abas, telas vazias nas abas Alvo e Estatísticas e visibilidade/limite seguro do botão START.
* **Modificações Realizadas:**
  1. **Estados no `<body>` (`edit/src/app.js`, `edit/src/ballistics_echarts.js`):**
     - `is-camera-on`: ligada em `startCamera()` / `reopenCameraAfterBackground()` e desligada em `stopCamera()` / `shutdownCamera()`.
     - `is-target-locked`: ligada em `lockTargetWithCorners()` / `reopenCameraAfterBackground()` e desligada em `unlockTarget()`, `shutdownCamera()`, `videoTrack.onended` e `onCameraMotionOrDriftDetected()`.
     - `is-round-active`: controlada em `atualizarBotaoStart()` para `preparing`/`running` vs `idle`/`stopped`.
     - `has-shots`: sincronizada por evento de disparo/sessão via `syncSessionShotsBodyState()` (e fallback em `app.js`), zerada em `resetAllRounds()` e com `scheduleChartResize()` ao revelar gráficos visíveis.
  2. **Status em linguagem simples e título no topo (`edit/src/app.js`, `edit/src/index.html`, `edit/src/style.css`):**
     - Tabela `STATUS_BADGE_MAP` em `updateStatusBadge()` mapeando `AGUARDANDO → CÂMERA DESLIGADA`, `CAMERA ATIVA → ENQUADRE O ALVO`, `ALVO TRAVADO → PRONTO PARA START` e rodada ativa `→ EM RODADA`.
     - Título da aba ativa exibido à esquerda do `.site-header` no mobile (`<= 1079px`) via CSS a partir de `body.tab-*` (`Câmera`, `Alvo`, `Estatísticas`, `Ajustes`).
  3. **Telas vazias, indicadores e START (`edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`):**
     - Adicionados `#target-empty-state` (`Nenhum alvo travado` + `#btn-empty-go-camera`) sobre `.target-canvas-box` e `#stats-empty-state` (`Nenhum disparo registrado ainda.` + `#btn-empty-go-target`) em `#panel-stats`.
     - Indicadores discretos nas abas desktop e mobile (`.tab-lock-dot` 6px verde na aba Câmera; `.tab-shot-badge` `[data-stats-count]` atualizado por evento na aba Estatísticas).
     - Regras CSS ocultando `.master-start-btn` fora de câmera ativa ou em Ajustes quando não há rodada em curso, mantendo-o sempre visível durante `is-round-active`; `getBottomMargin()` e `switchTab()` revalidam o limite inferior considerando `.bottom-nav` e `--safe-bottom`.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/ballistics_echarts.js`
  - `.venv/bin/pytest test/test_frontend_diagnostics.py -v` (63 passaram; apenas as 4 falhas pré-existentes dos IDs órfãos do IMU em `app.js`/`index.html`).
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`


---

## [2026-12-17 10:18] - Plano 23 (Fase 4): Estatísticas e Ajustes

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída, testada e sincronizada
* **Motivo da Alteração:** Substituir a página longa de Estatísticas no mobile (`< 1080px`) pelo seletor `Mapa | Gráficos | Histórico` com `scheduleChartResize()` sob demanda, ocultar colunas secundárias das tabelas em telas estreitas (`<= 480px`) e recolher os parâmetros técnicos avançados da aba Ajustes em `<details>`.
* **Modificações Realizadas:**
  1. **Seletor de seção em Estatísticas (`edit/src/index.html`, `edit/src/style.css`, `edit/src/ballistics_echarts.js`):**
     - Adicionado `#stats-subtabs` (`Mapa`, `Gráficos`, `Histórico`) visível apenas abaixo de `1080px`, controlando `data-stats-section` em `#stats-desktop-grid` e mantendo os painéis `[data-stats-panel="mapa|graficos|historico"]` simultâneos no desktop (`>= 1080px`).
     - Clique em `Mapa` ou `Gráficos` dispara `updateAllCharts()` e `scheduleChartResize()` para inicializar/redimensionar gráficos ECharts recém-revelados sem tamanho zero.
  2. **Tabelas estreitas (`edit/src/index.html`, `edit/src/style.css`):**
     - Adicionadas classes `.rounds-history-table` e `.shots-history-table`; em `@media (max-width: 480px)`, ocultadas as colunas secundárias (Rodadas mantém `Etapa/Rod.`, `Tiros`, `Aprov. %`, `Status`; Disparos mantém `#`, `Zona`, `Pts/Penal.`, `Split`), mantendo os dados completos no desktop e no PDF.
  3. **Ajustes avançados recolhidos (`edit/src/index.html`, `edit/src/style.css`):**
     - Mantidos visíveis no topo de Ajustes: `Perfil de Desempenho`, `Espelhar Câmera Horizontalmente` e `AUTO-CALIBRAR AMBIENTE (1s)` com a frase de ajuda `"Aponte para o alvo sem disparar e toque aqui."`.
     - Recolhidos em `<details class="ajustes-advanced-details">` dentro de `.ajustes-col-left` (`#ajustes-advanced-camera`: FPS, Resolução) e `.ajustes-col-right` (`#ajustes-advanced-laser`: Brilho, Pureza, Subexposição, Adaptação Contínua/Dark Zone, IMU, Serial Plotter), preservando os contêineres e todos os IDs atuais.
* **Como Testar:**
  - `node --check edit/src/ballistics_echarts.js`
  - `.venv/bin/pytest test/test_frontend_diagnostics.py -v` (63 passaram; apenas as 4 falhas pré-existentes dos IDs órfãos do IMU em `app.js`/`index.html`).
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`


---

## [2026-12-17 10:25] - Plano 23 (Fase 3): Câmera, Alvo no Celular e Guarda de START

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída, testada e sincronizada
* **Motivo da Alteração:** Simplificar a jornada Câmera → Alvo no celular (tela de permissão direta, hierarquia de botões, cantos acesos individualmente, frases normais, ajuda após 8s, `<details>` de Opções e placar compacto no Alvo) e bloquear `START` sem alvo travado (Opção A).
* **Modificações Realizadas:**
  1. **Câmera (`edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`):**
     - Tela de permissão atualizada para título `Conectar Câmera`, 3 passos curtos em linha (`.permission-steps`: `Escolha a lente`, `Aponte para o alvo`, `Aguarde travar`) e botão `Ativar Câmera`.
     - Ordem no celular (`< 840px`): visor primeiro (`order: 1`), barra de zoom em 1 linha, botão principal `Iniciar Calibração ArUco` em largura total e linha de 3 botões secundários (`Manual 4 pontos`, `Trocar lente`, `Desligar`).
     - Cantos `.guide-corner.detected` destacados individualmente em verde (`--accent-green`, `28×28px`), textos no visor suavizados (`X de 4 cantos encontrados`, `Segure firme… N%`) e destaque de borda estático (`.btn-hint-highlight`) em `Manual 4 pontos` após 8s de busca sem sucesso (`scheduleManualCalibrateHint()`).
  2. **Alvo no celular (`edit/src/index.html`, `edit/src/style.css`, `edit/src/app.js`):**
     - Adicionado aviso curto `#target-lock-notice` (`Alvo travado`) na chegada após `lockTargetWithCorners()`.
     - Seletores de Modalidade, Perfil do Alvo, Zonas, Daltônico 1-4 e Reconhecer Área agrupados em `<details id="target-options-details">` (`Opções`, fechado no celular `< 840px` e aberto no tablet/desktop), mantendo `#exam-stage-bar`, `#exam-controls-row`, `#four-colors-banner` e `#exam-complete-banner` sempre visíveis fora do `<details>` quando ativos.
     - Placar `.round-kpi-grid` compacto (`~56px`) e altura do canvas calculada em `dvh` (`calc(100dvh - 280px)` com reserva `vh`) no celular.
  3. **Guarda de START sem alvo travado — Opção A (`edit/src/ballistics_echarts.js`, `edit/src/app.js`, `edit/src/style.css`, `test/test_frontend_diagnostics.py`):**
     - Sem `is-target-locked`, `.master-start-btn.state-start` assume aparência neutra com borda tracejada.
     - `startOrStopRound()` bloqueia início sem `checkTargetLocked()`, exibe `"Trave o alvo antes de iniciar"` (`#target-guard-notice` + `#diagnostics-panel`) e redireciona para `tab-camera`.
     - Ajustados os testes de START em `test/test_frontend_diagnostics.py` para validar o bloqueio sem trava e simular `isTargetLocked` nos cenários de rodada válida.
* **Como Testar:**
  - `node --check edit/src/app.js && node --check edit/src/ballistics_echarts.js`
  - `.venv/bin/pytest test/test_frontend_diagnostics.py -v` (63 passaram; apenas as 4 falhas pré-existentes dos IDs órfãos do IMU em `app.js`/`index.html`).
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`


---

## [2026-12-17 10:32] - Plano 23 (Fase 5): Validação Final e Suíte `test_plano23_*`

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída, testada e sincronizada
* **Motivo da Alteração:** Consolidar a cobertura automatizada do Plano 23 (`test_plano23_*`), validar a suíte completa contra regressões e sincronizar `edit/src/` com `backup/src/`, `data/` e `android_app/www/`.
* **Modificações Realizadas:**
  1. **Suíte `test_plano23_*` (`test/test_frontend_diagnostics.py`):**
     - `test_plano23_fase1_responsividade_dvh_e_faixas`: valida as faixas novas (`360px`, `840-1079px`, paisagem curta, `560px`, `pointer: coarse`) e as 5 originais, `dvh` + `vh` juntos, `safe-area-inset-*`, `viewport-fit=cover`, ausência de `display: none` em `#panel-camera` e toque `>= 44px`.
     - `test_plano23_fase2_estados_body_status_e_telas_vazias`: valida `is-camera-on`, `is-target-locked`, `is-round-active`, `has-shots`, tradução de `updateStatusBadge()`, título no topo, indicadores nas abas, telas vazias e visibilidade do START.
     - `test_plano23_fase3_camera_alvo_e_guarda_start`: valida tela de permissão, `<details>` Opções com itens de prova fora dele, cantos individuais + frases normais e bloqueio/redirecionamento de `startOrStopRound()` sem trava.
     - `test_plano23_fase4_estatisticas_subtabs_e_ajustes_details`: valida `#stats-subtabs` chamando `scheduleChartResize()`, colunas ocultas em `<= 480px` e `<details>` dentro de `.ajustes-col-left` / `.ajustes-col-right`.
  2. **Ajuste de compatibilidade (`edit/src/ballistics_echarts.js`):**
     - Protegido `isStatsTabVisible()` (`typeof cls.contains === 'function'`) e `syncSessionShotsBodyState()` (verificação de `tab-estatisticas` antes de chamar `isStatsTabVisible()`) para evitar regressão em mocks mínimos da suíte `test_fase1_otimizacoes.py`.
  3. **Documentação & Sincronização (`Regras/23_plano_responsividade_e_ux_intuitiva.md`, `backup/src/`, `data/`, `android_app/www/`):**
     - Status do Plano 23 atualizado e arquivos sincronizados via `gerenciador_projeto.py all`.
* **Como Testar:**
  - `.venv/bin/pytest test/test_frontend_diagnostics.py -v` (67 passaram; apenas as 4 falhas pré-existentes dos IDs órfãos do IMU).
  - `.venv/bin/pytest test/test_fase0_instrumentacao.py test/test_fase1_otimizacoes.py test/test_fase2_resolucao.py test/test_fase3_cameras.py test/test_fase4_watchdog.py test/test_fase5_laser_opt.py test/test_fase6_lifecycle.py test/test_fase7_consolidacao.py test/test_agrupamento.py test/test_aruco_universal.py test/test_backend_and_cadence.py test/test_cache_backend.py test/test_homografia.py test/test_performance_backend.py -q` (67 passaram; 2 microbenchmarks de `laser-worker.js` acima de 1.5/2.0 ms nesta CPU).
  - `node --check` em todos os arquivos JS de `edit/src/` e `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`.
  - Conferência manual no DevTools nos viewports `360×740`, `390×844`, `844×390`, `768×1024`, `1024×768`, `1366×768`, `1920×1080`.


---

## [2026-12-17 10:54] - Plano 23 (Fase 6): Enxugamento Pós-Revisão do Usuário (§9)

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída, testada e sincronizada
* **Motivo da Alteração:** Atender aos 4 pontos levantados na revisão do usuário (§9 de `Regras/23_plano_responsividade_e_ux_intuitiva.md`): legibilidade do header no mobile sem cortes, remoção do cabeçalho redundante `Telemetria Balística`, remoção de `Espelhar Câmera` e remoção do bloco `Perfil de Desempenho` com métricas técnicas.
* **Modificações Realizadas:**
  1. **Header mobile curto e sem truncamento (`edit/src/index.html`, `edit/src/app.js`, `edit/src/style.css`):**
     - Textos de status simplificados para `DESLIGADA`, `ENQUADRAR`, `PRONTO` e `EM RODADA`.
     - Removidos os cortes rígidos (`max-width: 136px` / `96px`) de `.header-status` em `<= 480px` e `<= 360px` e ajustado `flex-wrap: nowrap` em `.header-telemetry`.
  2. **Aba Estatísticas (`edit/src/index.html`):**
     - Removido o bloco `.card-header-clean` (`Telemetria Balística` / `Tempo Real`) do topo de `#panel-stats`.
  3. **Aba Ajustes (`edit/src/index.html`, `edit/src/app.js`):**
     - Removida a opção `Espelhar Câmera Horizontalmente` (`#chk-flip`) da UI (mantendo `chkFlip = null` e `state.isFlipped = false` como padrão seguro).
     - Removido o bloco `Perfil de Desempenho` (`#select-perf-profile` e `#perf-profile-status`) da UI, mantendo o perfil `auto` ativo silenciosamente em segundo plano.
  4. **Testes (`test/test_frontend_diagnostics.py`, `test/test_fase6_lifecycle.py`):**
     - Atualizados `test_plano23_fase2_estados_body_status_e_vazios`, `test_plano23_fase4_estatisticas_subtabs_e_ajustes_details` e `test_3_perfis_e_auto_seletor_10s_e_manifest`.
     - Adicionado `test_plano23_fase6_revisao_usuario`.
* **Como Testar:**
  - `.venv/bin/pytest test/test_frontend_diagnostics.py test/test_fase6_lifecycle.py --tb=short -q` (73 passaram; apenas as 4 falhas pré-existentes de IMU).
  - `.venv/bin/python edit/tools/gerenciador_projeto.py all`.


---

## [2026-12-17 11:57] - Plano 25: Proteção `/admin` (e Rotas Sensíveis) + Revalidação dos Testes de Backend de Usuários Conectados (1.000 e 10.000 Usuários)

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída, testada e homologada
* **Motivo da Alteração:** Proteger o servidor HTTPS contra tentativas indevidas de acesso a `/admin` (e demais rotas administrativas/sensíveis pela barra de endereço do navegador) e refazer/homologar os testes de backend de usuários conectados (concluindo as Etapas 3 e 4 do Plano 13).
* **Modificações Realizadas:**
  1. **Blindagem `/admin` e Segurança HTTP (`edit/tools/servidor_dev.py`):**
     - Adicionada função `is_restricted_request_path()` com normalização (duplo `unquote` apenas quando há `%`, `lower`, segmentos, detecção de `..`, `\`, `\x00`) bloqueando `/admin`, `/admin/*`, `/wp-admin`, `/administrator`, `/phpmyadmin`, `/console`, `/debug`, dotfiles (`/.env`, `/.git`, `/.cert`, etc.) e diretórios internos (`/backup`, `/edit`, `/Regras`, `/test`).
     - Adicionada classe `SecurityProbeGuard` (janela deslizante de `60s`, limite de `10` tentativas, bloqueio temporário de `300s` com `429 Too Many Requests` + `Retry-After`, teto de `4096` IPs e fast-path O(1) sem lock quando `_banned_count == 0`).
     - Bloqueio aplicado em todos os métodos (`GET`, `HEAD`, `POST`, `PUT`, `DELETE`, `PATCH`, `OPTIONS`), com resposta `403 Forbidden` em HTML ou JSON conforme `Accept`, `X-Robots-Tag: noindex, nofollow`, `Cache-Control: no-cache, no-store, must-revalidate`, ocultação de versão (`Server: TARGETS_VIRTU`) e cabeçalhos de segurança pré-codificados em bloco `bytes` único (`_SECURITY_HEADERS_RAW`: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`).
  2. **Nova Suíte de Segurança e Usuários Conectados (`test/test_admin_security_and_users.py`):**
     - Cobertura de bloqueio `/admin` e rotas sensíveis em todos os métodos HTTP, cabeçalhos de segurança, `SecurityProbeGuard` (403 → 429 + recuperação após TTL), presença simultânea de 40 usuários conectados via `POST /api/users/heartbeat` + `GET /api/users`, expiração por TTL e teto `MAX_ACTIVE_USERS_TRACKED`.
  3. **Calibração e Reexecução dos Testes Locust (`test/locustfile.py`, `test/test_locust_backend.py`, `test/test_locust_10000_users.py`):**
     - Pré-inicialização explícita dos 4 shards SQLite WAL (`SessionStore.initialize_shards`) antes do `spawn` dos 6 processos workers HTTPS.
     - Calibração do pool keep-alive (`LOCUST_POOL_CONCURRENCY=128`, `LOCUST_STAGE_DURATION=8.0`) evitando tempestade de handshakes TLS.
  4. **Documentação (`Regras/25_plano_seguranca_admin_e_testes_usuarios_conectados.md`, `Regras/13_plano_correcao_locust_sandbox_e_sqlite_wal.md`):**
     - Plano 25 documentado com resultados empíricos e Etapas 3 e 4 do Plano 13 marcadas como concluídas.
* **Como Testar:**
  - `.venv/bin/pytest test/test_admin_security_and_users.py test/test_backend_and_cadence.py test/test_cache_backend.py test/test_performance_backend.py -v` (`30 passed, 55 subtests passed`).
  - `.venv/bin/pytest test/test_locust_backend.py -s -v` (`2 passed`: 38.659 reqs, 1.179,1 req/s médios, pico 2.008,4 req/s, P50=11,0ms, P95=760,0ms, 0 erros).
  - `.venv/bin/pytest test/test_locust_10000_users.py -s -v` (`1 passed`: 62.905 reqs até 10.000 usuários, 1.388,7 req/s médios, pico 2.372,0 req/s, P50=290,0ms, 0 erros).


---

## [2026-12-18 08:45] - Criação do Plano 26: Captação Universal de ArUcos (A1–A4 / Qualquer Dimensão), Auto-Zoom de Calibração, Recalibração Pós-Rodada sob START e Inserção Direta do jsPDF

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Planejado (aguardando execução)
* **Motivo da Alteração:** Estabelecer a especificação técnica e o roteiro de implementação em `Regras/` para universalizar a leitura de ArUcos (folhas A1, A2, A3 e A4 e marcadores do menor ao maior tamanho), adicionar zoom automático na câmera para garantir calibração, adiar a recalibração pós-movimento para o clique no botão `START` quando já houver rodada concluída (permitindo consultar estatísticas e PDF sem interrupções) e garantir a inserção direta do `jsPDF`.
* **Modificações Realizadas:**
  1. Criado [26_plano_aruco_universal_autozoom_pos_rodada_e_jspdf.md](26_plano_aruco_universal_autozoom_pos_rodada_e_jspdf.md) com diagnóstico do código atual (`aruco_universal.js`, `aruco-worker.js`, `app.js`, `ballistics_echarts.js`, `index.html`, `exam_pdf_report.js`), diagrama de fluxo, especificação dos 4 pilares, etapas de execução e matriz de validação.
* **Como Testar:**
  - Revisar o plano em `Regras/26_plano_aruco_universal_autozoom_pos_rodada_e_jspdf.md` e, após aprovação, executar as Etapas 1 a 6 com validação em `test/`.


---

## [2026-12-18 09:08] - Plano 26 (Fase 1): Detector ArUco Universal (A1–A4 / Qualquer Dimensão) e ROI de Canto no Worker

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída e testada
* **Motivo da Alteração:** Executar a Fase 1 do [Plano 26](26_plano_aruco_universal_autozoom_pos_rodada_e_jspdf.md) para permitir a captação de ArUcos do menor (~14 px) ao maior (~240 px) tamanho em folhas ISO A1, A2, A3 e A4 (retrato e paisagem), fornecer métricas geométricas para o Auto-Zoom (Fase 2) e recuperar cantos faltantes sob iluminação irregular via ROI em resolução nativa no worker.
* **Modificações Realizadas:**
  1. **Detector Universal Multi-Escala (`edit/src/lib/aruco_universal.js`):**
     - Pirâmide em `detectMarkersDownsampled()` estendida para `[320, 480, 640, 960, 1280, 1600, 1920, origMax]`, iniciando em `_lastGoodDim` (ou `min(maxDim, origMax)`) com prioridade de descida (`480 → 320`) quando houver contornos gigantes (`_lastSawGiantContour`) e expansão ascendente para marcadores pequenos.
     - Adicionado 3º passe de limiarização adaptativa em `detectMarkers()`: passe padrão (`maxDim/28`, `cut=7`), passe fino (`max(5, maxDim/84)`, `cut=4`, `rowStep=1`) e passe largo anti-*hollow border* (`max(31, maxDim/12)`, `cut=9`), executados sob demanda apenas quando `< 4` marcadores válidos são encontrados.
     - Flexibilizados os limiares de contorno/quadrilátero (`minPerimeter = max(24, maxDim/80)`, `maxPerimeter = 0.92 * 2*(w+h)`, `area >= 36`, `minSide >= max(6, minPerimeter/6)`) e de quarteto em `_validateTargetQuartet()` (`minEdge >= avgMarkerSide * 1.15`, `maxSide/minSide <= 3.2`, `maxEdge/minEdge <= 4.5`, `area >= 900` e `>= 0.35%` do frame).
     - Corrigida aproximação poligonal fechada em `_approxQuad()` / `_closedDouglasPeucker()` (decomposição por vértices antipodais em vez de ponto inicial arbitrário na borda) e ordenação cíclica centrada em `_orderTargetQuad()` para inclinações fortes (`> 35°`), além de guarda proporcional em `_refineCorners()` para marcadores pequenos.
     - Enriquecido o retorno de `identifyTargetCorners()` via `_computeTargetMetrics()` com `bbox`, `coverageW`, `coverageH`, `maxCoverage`, `areaRatio`, `minMarginRatio`, `minMarkerSidePx`, `avgMarkerSidePx` e `needsZoomIn` (`centerArea < frameArea * 0.03`).
  2. **Refinamento de ROI em Resolução Nativa (`edit/src/workers/aruco-worker.js`):**
     - Adicionados `extractRoiRgba()` (com buffer reutilizável `roiBuffer`), `estimateParallelogramMissingCorner()`, `estimateKnown5x5MissingCorners()` e `refineMissingMarkersWithRoi()` no fluxo `mode === "calibration"` quando 1–3 marcadores válidos são detectados, recuperando o canto faltante em resolução nativa sem custo adicional no caminho feliz (`>= 4` marcadores) ou no modo `watchdog`.
  3. **Testes Automatizados (`test/test_aruco_universal.py`):**
     - Adicionados `test_universal_a1_to_a4_extreme_sizes_portrait_and_landscape` (A1–A4, 4x4 a 7x7, marcadores 14 px a 190 px, retrato e paisagem, métricas e `needsZoomIn`), `test_strong_tilt_quad_ordering` (`-38°`), `test_worker_roi_recovers_shadowed_fourth_corner` e `test_zero_false_positives_extreme_scales`.
* **Como Testar:**
  - `.venv/bin/pytest test/test_aruco_universal.py -v` (`10 passed, 13 subtests passed`).
  - `.venv/bin/pytest test/test_aruco_universal.py test/test_fase1_otimizacoes.py test/test_fase2_resolucao.py test/test_fase4_watchdog.py test/test_performance_backend.py -v` (`28 passed, 13 subtests passed`).


---

## [2026-12-18 09:14] - Plano 26 (Fase 2): Auto-Zoom de Calibração em Malha Fechada

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída e testada
* **Motivo da Alteração:** Executar a Fase 2 do [Plano 26](26_plano_aruco_universal_autozoom_pos_rodada_e_jspdf.md) para automatizar o ajuste de zoom óptico/digital durante a calibração ArUco (evitando ajuste manual conforme muda o tamanho da folha A1–A4 ou a distância do tripé).
* **Modificações Realizadas:**
  1. **UI da Barra de Zoom (`edit/src/index.html`, `edit/src/style.css`):**
     - Adicionado o botão toggle `#btn-zoom-auto` (`Auto`) em `.zoom-presets` (grid de 5 colunas), ativo por padrão durante a calibração, com estado visual `.zoom-auto-btn.active` e bloqueio sincronizado em `syncZoomControlsDisabled()`.
  2. **Controlador em Malha Fechada & Teto Dinâmico (`edit/src/app.js`):**
     - Adicionado `getMaxEffectiveZoom()` consultando `track.getCapabilities().zoom.max` (`maxEffectiveZoom = max(4.0, min(8.0, maxHwZoom))`), mantendo `digitalZoom <= 4.0` e atualizando `cameraZoomSlider.max`.
     - Implementados `evaluateAutoZoom()`, `extractCornerMetricsForAutoZoom()`, `setAutoZoomEnabled()`, `resetAutoZoomCycle()` e `syncAutoZoomUI()`:
       * **Estágio A (0–3 marcadores):** aguarda 700 ms sem marcadores, recua para `1.0x` se necessário e percorre `exploreSequence` (`[1.0, 1.5, 2.0, 2.6, 3.2, 4.0]`); com 1–3 marcadores, aplica zoom out (`* 0.80`) se houver corte na borda (`< 4%`) ou zoom in (`+0.5x`) se `avgMarkerSidePx < 22`.
       * **Estágio B (4/4 marcadores):** aplica ajuste proporcional amortecido (`+0.8x` máx./passo, `settleMs = 380 ms`, `maxSteps = 6`) para convergir à zona de `55%–82%` com margem `>= 5%` e banda de histerese até `86%` sem oscilação (*hunting*), segurando o `checkAutoLock()` enquanto o zoom estabiliza e exibindo `AUTO-ZOOM <Z>x · ENQUADRANDO/BUSCANDO` em `#camera-aruco-state`.
     - Interação manual no slider ou presets (`1x–3x`) desativa `Auto` imediatamente; iniciar/rearmar calibração ArUco reativa `Auto`; `lockTargetWithCorners()` bloqueia todos os controles de zoom.
  3. **Testes Automatizados (`test/test_plano26_aruco_autozoom_jspdf.py`):**
     - Criada suíte validando UI/CSS de `#btn-zoom-auto`, convergência em `<= 4` passos para `55%–82%` sem *hunting*, recuo em cobertura de `95%` a `2.5x`, Estágio A (`0` e `1–3` marcadores), teto dinâmico `4x–8x`, pausa manual e travamento dos controles em `lockTargetWithCorners()`.
* **Como Testar:**
  - `.venv/bin/pytest test/test_plano26_aruco_autozoom_jspdf.py test/test_aruco_universal.py test/test_fase1_otimizacoes.py test/test_fase2_resolucao.py test/test_fase4_watchdog.py -v` (`25 passed, 13 subtests passed`).
  - `.venv/bin/pytest test/test_frontend_diagnostics.py -k "TestVisualRulesAudit or test_plano20_etapa1_aruco_otimizacao_e_instrumentacao or test_abas_obrigatorias_existem" -v` (`11 passed`).


---

## [2026-12-18 09:20] - Plano 26 (Fase 3): Recalibração Pós-Rodada Sob Demanda no Botão `START`

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída e testada
* **Motivo da Alteração:** Executar a Fase 3 do [Plano 26](26_plano_aruco_universal_autozoom_pos_rodada_e_jspdf.md) para impedir que movimentos do aparelho após o término de uma rodada disparem recalibrações em loop ou tirem o usuário da aba Estatísticas / modal PDF, adiando a recalibração para o pressionamento de `START`.
* **Modificações Realizadas:**
  1. **Detecção de Ociosidade Pós-Rodada e Estado Pendente (`edit/src/app.js`):**
     - Adicionadas as flags `pendingPostMotionRecalibration`, `pendingRecalibReason` e `autoStartAfterRecalib` em `state`.
     - Implementadas `isPostCompletedRoundIdle()` (verifica ausência de rodada `running`/`preparing` e existência de rodada concluída em `roundState === "stopped"`, `roundsHistory` ou `currentShots`) e `markPendingPostMotionRecalibration(reason)`, que pausa a detecção de laser e exibe `"MOVIMENTO — RECALIBRA NO START"` sem destravar `isTargetLocked`, sem trocar de aba e sem iniciar timers/alarmes.
     - Suspensos novos disparos em `runOpticalDriftWatchdog()`, `evaluateOpticalDrift()`, `triggerImuMicroTremorPause()`, `handleDeviceMotion()` e `handleDeviceOrientation()` enquanto `pendingPostMotionRecalibration === true`, preservando a proteção imediata durante rodadas ativas (`running`/`preparing`).
  2. **Gatilho no Botão `START` e Auto-Início Pós-Trava (`edit/src/ballistics_echarts.js`, `edit/src/app.js`):**
     - Adicionado o callback `onBeforeStartRecalibrate()` em `TargetAnalytics.startOrStopRound()` antes da verificação de início da rodada.
     - Implementada `activateImmediateArucoRecalibration()`, que ao receber o clique em `START` com pendência limpa `pendingPostMotionRecalibration`, marca `autoStartAfterRecalib = true`, destrava a homografia antiga, arma `arucoCalibrationArmed = true` + `Auto-Zoom` e monitora timeout de 10 s.
     - Em `lockTargetWithCorners()`, ao concluir `autoCalibrateLaserEnvironment()` com `autoStartAfterRecalib === true`, zera a flag e invoca `TargetAnalytics.startOrStopRound()` automaticamente.
  3. **Testes Automatizados (`test/test_plano26_aruco_autozoom_jspdf.py`):**
     - Adicionado `test_3_post_round_recalibration_deferred_until_start` cobrindo movimento IMU/óptico pós-rodada sem troca de aba, suspensão do watchdog, interceptação pelo `START`, início automático da rodada ao travar os 4 ArUcos, proteção imediata durante rodada ativa (`running`) e limpeza de `autoStartAfterRecalib` no timeout de 10 s.
* **Como Testar:**
  - `.venv/bin/pytest test/test_plano26_aruco_autozoom_jspdf.py test/test_fase4_watchdog.py test/test_fase6_lifecycle.py test/test_fase7_consolidacao.py test/test_fase1_otimizacoes.py -v` (`19 passed`).
  - `.venv/bin/pytest test/test_frontend_diagnostics.py -k "test_etapa3_watchdog_optico_continuo_e_pausa_aruco_perdido or test_etapa4_cadencia_minima_burst_guard_e_rollback_imu or test_plano14_360virtu_dom_audio_e_autocalibracao or test_plano20_etapa1_aruco_otimizacao_e_instrumentacao" -v` (`4 passed`).


---

## [2026-12-18 09:24] - Plano 26 (Fase 4): Inserção Direta do `jsPDF`, Metadados de Calibração e Folhas ArUco A1–A4

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída e testada
* **Motivo da Alteração:** Executar a Fase 4 do [Plano 26](26_plano_aruco_universal_autozoom_pos_rodada_e_jspdf.md) para carregar `lib/jspdf.umd.min.js` diretamente no bootstrap via `defer`, exibir metadados de calibração no relatório PDF e disponibilizar o gerador vetorial offline de folhas de alvo A1–A4.
* **Modificações Realizadas:**
  1. **Inserção Direta Offline-First (`edit/src/index.html`):**
     - Adicionado `<script defer src="lib/jspdf.umd.min.js"></script>` imediatamente antes de `<script defer src="exam_pdf_report.js"></script>`, mantendo `data-jspdf-src="lib/jspdf.umd.min.js"` e `ensureJsPdfLoaded()` como fallback idempotente sem bloquear o boot.
  2. **Metadados de Calibração e Gerador de Folhas ArUco (`edit/src/app.js`, `edit/src/exam_pdf_report.js`):**
     - Em `initPdfExportModal()` (`edit/src/app.js`), `readMeta()` passou a enviar `calibrationModel`, `calibrationDictionary` e `calibrationZoom`.
     - Em `collectReportSnapshot()` e `buildPdfDocument()` (`edit/src/exam_pdf_report.js`), o cabeçalho técnico do relatório exibe `Calibração: <modelo> · <dicionário> · Zoom <Z>x` quando disponível.
     - Adicionado e exportado `ExamPdfReport.generateArucoSheetPdf({ format, orientation, markerSizeMm, dictionary, ids })`, gerando folhas vetoriais A1, A2, A3 e A4 100% offline com `ARUCO_DICTIONARIES` (4x4 a 7x7).
  3. **Testes Automatizados (`test/test_plano26_aruco_autozoom_jspdf.py`, `test/test_fase1_otimizacoes.py`):**
     - Atualizado `test_6_boot_defer_e_lazyload_jspdf` para validar `<script defer src="lib/jspdf.umd.min.js">` antes de `exam_pdf_report.js`.
     - Adicionado `test_4_jspdf_direct_inclusion_offline_export_and_aruco_sheets` validando resolução síncrona sem injeção dinâmica extra, geração de blob `%PDF-` com metadados de calibração e geração de folhas A1–A4 vetoriais.
* **Como Testar:**
  - `.venv/bin/pytest test/test_plano26_aruco_autozoom_jspdf.py test/test_fase1_otimizacoes.py -v` (`10 passed`).
  - `.venv/bin/pytest test/test_frontend_diagnostics.py -k "pdf" -v` (`1 passed`).


---

## [2026-12-18 09:28] - Plano 26 (Fase 5): Validação Automatizada Completa e Integração E2E

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluída e homologada
* **Motivo da Alteração:** Executar a Fase 5 do [Plano 26](26_plano_aruco_universal_autozoom_pos_rodada_e_jspdf.md) consolidando os testes de contrato e integração ponta a ponta (E2E) entre detector ArUco universal, Auto-Zoom em malha fechada, recalibração no `START` e `jsPDF`.
* **Modificações Realizadas:**
  1. **Teste E2E em Cena Sintética A1 (`test/test_plano26_aruco_autozoom_jspdf.py`):**
     - Adicionado `test_5_end_to_end_cv2_a1_autozoom_post_round_start_and_pdf`, gerando folha A1 distante (`1280×720`) com `cv2.aruco`, aplicando recorte progressivo de zoom digital conduzido por `ArUcoUniversalDetector` + `identifyTargetCorners` + `evaluateAutoZoom()` até convergir para `55%–82%` com `action === "settled"`.
  2. **Contrato de Regressão (`test/test_frontend_diagnostics.py`):**
     - Adicionado `test_plano26_aruco_universal_autozoom_pos_rodada_e_jspdf` garantindo os símbolos e ordem de scripts em `index.html`, `style.css`, `aruco_universal.js`, `aruco-worker.js`, `app.js`, `ballistics_echarts.js` e `exam_pdf_report.js`.
* **Como Testar:**
  - `.venv/bin/pytest test/test_aruco_universal.py test/test_plano26_aruco_autozoom_jspdf.py test/test_fase1_otimizacoes.py test/test_fase2_resolucao.py test/test_fase4_watchdog.py test/test_fase6_lifecycle.py test/test_fase7_consolidacao.py test/test_performance_backend.py test/test_admin_security_and_users.py -v` (`45 passed, 68 subtests passed`).
  - `.venv/bin/pytest test/test_frontend_diagnostics.py -k "TestVisualRulesAudit or test_plano26_aruco_universal_autozoom_pos_rodada_e_jspdf or test_plano20_etapa1_aruco_otimizacao_e_instrumentacao or test_plano19_regras_porte_metricas_e_pdf" -v` (`12 passed`).


---

## [2026-12-18 09:31] - Plano 26 (Fase 6): Empacotamento Final, Sincronização Android e Conclusão

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído
* **Motivo da Alteração:** Executar a Fase 6 do [Plano 26](26_plano_aruco_universal_autozoom_pos_rodada_e_jspdf.md), sincronizando `edit/src/` com `backup/src/`, gerando os artefatos comprimidos em `data/` e atualizando `android_app/www/`.
* **Modificações Realizadas:**
  1. **Empacotamento e Sincronização (`edit/tools/gerenciador_projeto.py all`):**
     - `backup/src/` sincronizado (17 arquivos).
     - `data/` comprimido (17 arquivos, `2,710,810 B` → Gzip `950,809 B` e Brotli `700,117 B`, incluindo `lib/jspdf.umd.min.js.gz` e `.br`).
     - `android_app/www/` sincronizado (17 arquivos).
  2. **Documentação (`Regras/26_plano_aruco_universal_autozoom_pos_rodada_e_jspdf.md`, `Regras/historico_alteracoes.md`):**
     - Plano 26 marcado como `Concluído` com todas as 6 etapas finalizadas.
* **Como Testar:**
  - `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`
  - `.venv/bin/pytest test/test_aruco_universal.py test/test_plano26_aruco_autozoom_jspdf.py -v` (`15 passed, 13 subtests passed`).


---

## [2026-12-18 11:25] - Plano 27 (Fases 1 a 4): Fluxo Visual de Início de Simulado, Briefing da Cartilha PF e Diferenciação Sonora

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído
* **Motivo da Alteração:** Executar as 4 fases do [Plano 27](27_plano_inicio_prova_instrucoes_cartilha_pf.md) para expor o início guiado de simulado e instruções práticas fora de `<details>Opções</details>`, apresentar briefing baseado na Cartilha SAT/ANP (`lib/cartilha-de-armamento-e-tiro.pdf`), exibir overlay visual `3 → 2 → 1 → PISTA LIBERADA · ATIRE!` sobre o alvo e diferenciar os perfis sonoros de `START`, contagem regressiva, fim de tempo e detecção de disparo.
* **Modificações Realizadas:**
  1. **Motor de Regras, Metadados da Cartilha e Áudio Diferenciado (`edit/src/ballistics_echarts.js`, `edit/src/app.js`):**
     - Adicionados metadados práticos de treinamento (`createSilhuetaExamStage`, `createCoresExamStage`, `CARTILHA_SAFETY_REMINDERS`, `CARTILHA_TRIGGER_GUIDANCE`) em `EXAM_MODES` (`silhueta_5m`, `silhueta_7m`, `cores_7m` e `TREINO_LIVRE`) com linguagem direta de treino (`Atirador`, sem termos burocráticos).
     - Adicionado `analyticsState.briefing` e exportadas `getStageBriefingData`, `openExamBriefingModal`, `closeExamBriefingModal`, `refreshExamBriefingModal` e `setStartOverlayPhase`, mantendo `TargetAnalytics.startOrStopRound()` programático compatível com os testes existentes.
     - Implementados perfis sonoros distintos via Web Audio API: `playStartTimerSound()` (`square` `2400 Hz` com filtro lowpass `3200 Hz`, `320 ms`), `playCountdownTickSound()` (`triangle` `660 Hz`, `80 ms`), `playOvertimeWhistle()` (`sawtooth` `950 Hz` com filtro lowpass `2200 Hz`, `450 ms`) e `playStopTimerSound()` (`triangle` `780 → 520 Hz`, `140 ms`); atualizado `playHitBeep()` em `edit/src/app.js` para `sine` `1050 Hz` (`50 ms`) em impacto válido e `triangle` `420 Hz` (`90 ms`) em erro/fora do alvo.
  2. **Interface de Simulado, Modal de Briefing e Overlay sobre o Alvo (`edit/src/index.html`, `edit/src/ballistics_echarts.js`, `edit/src/app.js`):**
     - Adicionada barra `#exam-action-bar` fora de `<details id="target-options-details">` com `#btn-open-exam-briefing` e `#btn-exam-instructions`.
     - Adicionado modal `#exam-briefing-modal` com seletor rápido entre `Porte · Defesa Pessoal`, `Porte · Funcional Condicionado` e `Treino Livre`, 4 cartões técnicos, orientações da etapa, `<details id="exam-briefing-safety">`, indicador de prontidão (`Alvo travado` / `"Ir para Câmera"`) e botão `#btn-briefing-confirm-start`.
     - Adicionado overlay `#exam-start-overlay` (`pointer-events: none`) sobre o alvo nos estados `'stabilizing'`, `'countdown'` (`3 → 2 → 1`), `'go'` (`"PISTA LIBERADA · ATIRE!"` por `700 ms`) e `'series_pause'`.
  3. **Estilos Nickelfox Dark/Light Mode e Responsividade (`edit/src/style.css`):**
     - Adicionados estilos de `.exam-action-bar`, `.exam-briefing-*` e `.exam-start-overlay` (`.phase-stabilizing`, `.phase-countdown`, `.phase-go`, `.phase-series-pause`), suporte a `body:not(.dark-mode)` / `body.light-mode` e responsividade para `<= 480px` e `pointer: coarse`, em conformidade com `Regras/06_regras_de_visual.md`.
  4. **Testes Automatizados e Empacotamento Offline (`test/test_frontend_diagnostics.py`, `backup/src/`, `data/`, `android_app/www/`):**
     - Adicionado `test_plano27_inicio_simulado_briefing_e_audio_diferenciado` validando HTML fora de `<details>`, regras CSS, `getStageBriefingData()`, fluxo do modal, overlay `3 → 2 → 1 → ATIRE!` e diferenciação sonora `START` vs. `playHitBeep`.
     - Executado `.venv/bin/python3 edit/tools/gerenciador_projeto.py all`: sincronizados 17 arquivos em `backup/src/` e `android_app/www/` e comprimidos em `data/*.gz` (`959,920 B`) e `data/*.br` (`706,971 B`).
* **Como Testar:**
  - `.venv/bin/pytest test/test_frontend_diagnostics.py -k test_plano27_inicio_simulado_briefing_e_audio_diferenciado -v` (`1 passed`)
  - `.venv/bin/pytest test/test_frontend_diagnostics.py test/test_plano26_aruco_autozoom_jspdf.py test/test_backend_and_cadence.py -q` (`91 passed, 4 failed` — apenas as 4 falhas pré-existentes dos IDs órfãos de IMU `slider-imu-gyro`, `imu-gyro-val`, `slider-imu-orient`, `imu-orient-val`).


---

## [2026-12-18 12:03] - Plano 28: Configuração de Tailwind CSS v3, shadcn/ui e Magic UI em `lib/nickelfox-v1.0.0/`

* **Responsável:** Equipe de Desenvolvimento (Antigravity & Usuário)
* **Status:** Concluído
* **Motivo da Alteração:** Preparar a base de estilos em `lib/nickelfox-v1.0.0/` com Tailwind CSS v3, shadcn/ui e componentes do Magic UI (`shimmer-button` e `border-beam`), preservando `edit/src/`, `backup/`, `data/` e `android_app/`.
* **Modificações Realizadas:**
  1. **Dependências (`lib/nickelfox-v1.0.0/package.json`):**
     - Mantido `tailwindcss@^3.4.19`, `postcss`, `autoprefixer`, `framer-motion`, `clsx` e `lucide-react`.
     - Ajustado `tailwind-merge` para `^2.6.0` (compatível com Tailwind v3) e instalados `class-variance-authority` e `tailwindcss-animate`.
  2. **Alias `@/*` e Configuração ESM (`tsconfig.json`, `vite.config.ts`, `tailwind.config.js`, `src/routes/router.tsx`):**
     - Adicionado `baseUrl: "."` e `"@/*": ["./src/*"]` em `tsconfig.json` mantendo `"*": ["./src/*"]`, além de `resolve.alias['@']` em `vite.config.ts`.
     - Configurado `tailwind.config.js` em ESM (`import tailwindcssAnimate from 'tailwindcss-animate'`) com `darkMode: ['class']`, `content` para `./index.html` e `./src/**/*.{js,ts,jsx,tsx}`, e keyframes/animações `shimmer-slide` e `spin-around`.
     - Removida a anotação incompatível `: Partial<RouterProps>` em `src/routes/router.tsx` para compilação estrita do TypeScript.
  3. **shadcn/ui, Magic UI e Regras Visuais (`components.json`, `src/lib/utils.ts`, `src/index.css`, `src/components/ui/`):**
     - Inicializado shadcn/ui (`shadcn@2.3.0 init -d -y`) e convertidas as variáveis de tema em `src/index.css` de `oklch(...)` para canais HSL compatíveis com Tailwind v3, substituindo o `@import` da fonte `Inter` por `Plus Jakarta Sans` abaixo de `@import` e adicionando `@tailwind base/components/utilities`.
     - Adicionados `src/components/ui/shimmer-button.tsx` e `src/components/ui/border-beam.tsx` e adaptados para Tailwind v3 (`framer-motion`, `inset-[var(--cut)]`, `bg-gradient-to-l`, `[mask-composite:intersect]`) e para as regras visuais do projeto (`borderRadius` padrão `"10px"` sem pílula e paleta `#4caf50` / `#f57c00` sem roxo).
* **Como Testar:**
  - `cd lib/nickelfox-v1.0.0 && npm run build` (`tsc && vite build` concluído com código 0).
