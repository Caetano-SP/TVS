/**
 * Motor de Reconhecimento de Área do Alvo, Gestão de Rodadas (Shot Timer + Hit Factor)
 * e Visualizações Apache ECharts para o TARGETS_VIRTU (100% Offline).
 * Compatível com navegador comum, Capacitor WebView e testes unitários em Node.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TargetAnalytics = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TARGET_W = 600;
  const TARGET_H = 800;
  const MM_PER_PX_X = 210 / TARGET_W;
  const MM_PER_PX_Y = 297 / TARGET_H;
  const ROUNDS_STORAGE_KEY = 'targets_virtu_rounds_v1';

  const CHART_FONT = '"Plus Jakarta Sans", "DM Sans", "IBM Plex Sans", "Segoe UI", system-ui, Roboto, sans-serif';

  const ZONE_COLORS = {
    X: '#A9DFD8',
    '10': '#A9DFD8',
    '9': '#56C6F6',
    '8': '#56C6F6',
    '7': '#6D6D7A',
    '6': '#6D6D7A',
    '5': '#6D6D7A',
    '4': '#87888C',
    '3': '#87888C',
    '2': '#87888C',
    '1': '#87888C',
    A: '#A9DFD8',
    C: '#56C6F6',
    D: '#87888C',
    M: '#6D6D7A',
    ERR: '#F66B79',
    'PÓS': '#F66B79',
    POS: '#F66B79',
    Y5: '#FCB859',
    Y4: '#FCB859',
    Y3: '#F07F1E',
    G5: '#6FC666',
    G4: '#6FC666',
    G3: '#4ABA42',
    R5: '#F66B79',
    R4: '#F66B79',
    R3: '#FF3F56',
    B5: '#56C6F6',
    B4: '#56C6F6',
    B3: '#20AEF3',
    C5: '#A9DFD8',
    C4: '#56C6F6',
    C3: '#87888C',
    T5: '#A9DFD8',
    T4: '#56C6F6',
    T3: '#6D6D7A',
    T2: '#87888C',
    T1: '#87888C'
  };

  // Geometria canônica (600x800) de cada modelo de alvo
  const IPSC_POLYGONS = {
    headA: [[262, 108], [338, 108], [338, 172], [262, 172]],
    headD: [[245, 95], [355, 95], [355, 185], [245, 185]],
    bodyA: [[248, 265], [352, 265], [352, 515], [248, 515]],
    bodyC: [[205, 235], [395, 235], [440, 305], [440, 585], [395, 650], [205, 650], [160, 585], [160, 305]],
    bodyD: [[170, 185], [430, 185], [495, 275], [495, 620], [430, 710], [170, 710], [105, 620], [105, 275]]
  };

  const IDPA_GEOM = {
    headA: [[260, 110], [340, 110], [340, 175], [260, 175]],
    headOuter: [[240, 95], [360, 95], [360, 195], [240, 195]],
    chestCircle: { cx: 300, cy: 365, r: 105 },
    bodyC: [[185, 235], [415, 235], [415, 610], [185, 610]],
    bodyD: [[120, 195], [480, 195], [480, 695], [120, 695]]
  };

  const CONCENTRIC_A4_RINGS = [
    { zone: 'X', r: 24, pts: 10 },
    { zone: '10', r: 42, pts: 10 },
    { zone: '9', r: 76, pts: 9 },
    { zone: '8', r: 114, pts: 8 },
    { zone: '7', r: 152, pts: 7 },
    { zone: '6', r: 190, pts: 6 },
    { zone: '5', r: 238, pts: 5 }
  ];

  const CONCENTRIC_B27_RINGS = [
    { zone: 'X', r: 26, pts: 10 },
    { zone: '10', r: 52, pts: 10 },
    { zone: '9', r: 92, pts: 9 },
    { zone: '8', r: 136, pts: 8 },
    { zone: '7', r: 185, pts: 7 },
    { zone: '6', r: 225, pts: 6 }
  ];

  // Geometria canônica (600x800) extraída das 31 máscaras PNG de lib/TargetIdentifier-master/masks/
  // Alvo Olímpico 360Virtu (11 elipses compensando a razão A4 -> 600x800)
  const OLIMPICO_360_RINGS = [
    { zone: 'X', pts: 10, cx: 299.5, cy: 394.5, rx: 10.0, ry: 9.0 },
    { zone: '10', pts: 10, cx: 300.0, cy: 395.0, rx: 22.5, ry: 21.5 },
    { zone: '9', pts: 9, cx: 300.0, cy: 394.5, rx: 50.5, ry: 47.0 },
    { zone: '8', pts: 8, cx: 300.0, cy: 394.5, rx: 82.5, ry: 77.0 },
    { zone: '7', pts: 7, cx: 300.0, cy: 394.5, rx: 111.5, ry: 104.0 },
    { zone: '6', pts: 6, cx: 300.0, cy: 395.0, rx: 140.5, ry: 131.5 },
    { zone: '5', pts: 5, cx: 299.5, cy: 395.0, rx: 170.0, ry: 159.5 },
    { zone: '4', pts: 4, cx: 300.0, cy: 394.5, rx: 199.5, ry: 187.0 },
    { zone: '3', pts: 3, cx: 299.5, cy: 394.5, rx: 229.0, ry: 214.0 },
    { zone: '2', pts: 2, cx: 299.5, cy: 395.0, rx: 259.0, ry: 242.5 },
    { zone: '1', pts: 1, cx: 301.5, cy: 397.0, rx: 288.0, ry: 269.5 }
  ];

  // Alvo 4 Cores 360Virtu (4 quadrantes x 3 anéis elípticos extraídos das 12 máscaras)
  const CORES_360_QUADRANTS = [
    {
      code: 'Y',
      label: 'AMARELO',
      hex: '#eab308',
      cx: 163.5,
      cy: 217.5,
      rings: [
        { pts: 5, cx: 163.0, cy: 218.5, rx: 60.5, ry: 57.0 },
        { pts: 4, cx: 164.0, cy: 217.5, rx: 91.5, ry: 86.0 },
        { pts: 3, cx: 163.5, cy: 217.0, rx: 123.0, ry: 115.5 }
      ]
    },
    {
      code: 'G',
      label: 'VERDE',
      hex: '#16a34a',
      cx: 438.0,
      cy: 217.5,
      rings: [
        { pts: 5, cx: 437.5, cy: 218.0, rx: 61.0, ry: 57.5 },
        { pts: 4, cx: 437.5, cy: 217.5, rx: 92.0, ry: 86.0 },
        { pts: 3, cx: 439.5, cy: 217.5, rx: 124.0, ry: 116.0 }
      ]
    },
    {
      code: 'R',
      label: 'VERMELHO',
      hex: '#dc2626',
      cx: 163.0,
      cy: 580.5,
      rings: [
        { pts: 5, cx: 163.5, cy: 580.5, rx: 61.0, ry: 57.0 },
        { pts: 4, cx: 163.0, cy: 580.5, rx: 91.5, ry: 86.0 },
        { pts: 3, cx: 162.5, cy: 580.0, rx: 123.0, ry: 115.5 }
      ]
    },
    {
      code: 'B',
      label: 'AZUL',
      hex: '#2563eb',
      cx: 438.0,
      cy: 580.5,
      rings: [
        { pts: 5, cx: 438.0, cy: 580.5, rx: 61.5, ry: 57.0 },
        { pts: 4, cx: 438.0, cy: 580.5, rx: 91.5, ry: 86.0 },
        { pts: 3, cx: 438.0, cy: 580.5, rx: 123.5, ry: 115.0 }
      ]
    }
  ];

  // Alvo Silhueta SAT 360Virtu (3 zonas de cabeça + 5 zonas de corpo extraídas das 8 máscaras)
  const SILHUETA_360_POLYGONS = {
    head: [
      { zone: 'C5', pts: 5, color: '#16a34a', poly: [[295, 71], [285, 75], [282, 77], [277, 83], [274, 90], [274, 101], [277, 108], [287, 117], [293, 119], [298, 119], [299, 120], [301, 119], [307, 119], [312, 117], [320, 111], [325, 102], [326, 93], [323, 84], [316, 76], [304, 71]] },
      { zone: 'C4', pts: 4, color: '#2563eb', poly: [[289, 60], [275, 67], [267, 75], [261, 89], [261, 103], [267, 116], [277, 126], [291, 132], [309, 132], [323, 126], [332, 118], [339, 103], [338, 84], [330, 71], [317, 62], [306, 59]] },
      { zone: 'C3', pts: 3, color: '#0284c7', poly: [[273, 53], [258, 65], [248, 84], [248, 107], [258, 126], [277, 140], [292, 144], [317, 142], [336, 132], [347, 119], [353, 101], [352, 84], [345, 69], [332, 56], [314, 48], [291, 47]] }
    ],
    body: [
      { zone: 'T5', pts: 5, color: '#4caf50', poly: [[278, 291], [247, 305], [223, 331], [214, 359], [215, 382], [220, 398], [239, 423], [265, 439], [288, 445], [312, 445], [335, 439], [363, 421], [379, 399], [386, 375], [382, 343], [368, 319], [341, 298], [309, 289]] },
      { zone: 'T4', pts: 4, color: '#2563eb', poly: [[278, 207], [253, 212], [249, 221], [228, 221], [188, 245], [156, 280], [136, 326], [143, 335], [162, 455], [180, 475], [246, 513], [288, 521], [332, 519], [389, 499], [436, 461], [457, 334], [466, 322], [439, 270], [389, 228], [367, 218], [351, 221], [341, 210]] },
      { zone: 'T3', pts: 3, color: '#0284c7', poly: [[235, 134], [254, 185], [251, 217], [153, 226], [133, 243], [125, 266], [162, 449], [165, 522], [156, 558], [203, 582], [267, 598], [326, 599], [386, 587], [445, 559], [435, 524], [436, 464], [457, 332], [474, 297], [471, 253], [436, 222], [349, 218], [345, 187], [364, 133]] },
      { zone: 'T2', pts: 2, color: '#f59e0b', poly: [[266, 48], [239, 62], [228, 104], [253, 180], [251, 218], [165, 222], [127, 259], [125, 296], [143, 334], [166, 494], [135, 639], [235, 674], [344, 678], [465, 641], [434, 490], [474, 266], [445, 226], [349, 218], [345, 188], [372, 108], [357, 57]] },
      { zone: 'T1', pts: 1, color: '#ea580c', poly: [[286, 32], [245, 54], [228, 104], [253, 180], [251, 218], [166, 222], [127, 258], [165, 482], [128, 711], [158, 720], [170, 765], [292, 765], [300, 740], [307, 765], [429, 765], [441, 720], [472, 711], [434, 490], [474, 266], [439, 224], [349, 219], [347, 177], [372, 106], [363, 67], [328, 36]] }
    ]
  };

  // Metadados da Rotina Tática 4 Cores (Cores_routine.py + áudios PT-BR offline + números daltônico 1..4)
  const FOUR_COLORS_META = {
    Y: { code: 'Y', label: 'AMARELO', speech: 'Amarelo', audioSrc: 'assets/audio/Amarelo.wav', hex: '#eab308', num: 1, numLabel: '1', numSpeech: 'Um' },
    G: { code: 'G', label: 'VERDE', speech: 'Verde', audioSrc: 'assets/audio/Verde.wav', hex: '#16a34a', num: 2, numLabel: '2', numSpeech: 'Dois' },
    R: { code: 'R', label: 'VERMELHO', speech: 'Vermelho', audioSrc: 'assets/audio/Vermelho.wav', hex: '#dc2626', num: 3, numLabel: '3', numSpeech: 'Três' },
    B: { code: 'B', label: 'AZUL', speech: 'Azul', audioSrc: 'assets/audio/Azul.wav', hex: '#2563eb', num: 4, numLabel: '4', numSpeech: 'Quatro' }
  };

  // Regras Práticas de Treino para Prova de Porte (Cartilha ANP/DGP/PF) + Treino Livre
  const EXAM_PASS_THRESHOLD_PCT = 60;
  const EXAM_PENALTY_POINTS = 5;
  const POST_TIME_CAPTURE_WINDOW_SEC = 2.5;

  const CARTILHA_SAFETY_REMINDERS = [
    'Trate a arma sempre como carregada e aponte somente para o alvo.',
    'Mantenha o dedo estendido fora do gatilho até o comando sonoro de início (ATIRE!).',
    'Em caso de nega ou pane, mantenha a arma apontada ao alvo (~30s), registre a pane e repita os disparos faltantes.',
    'Utilize óculos de proteção e abafadores durante toda a sessão de treino.',
    'Inicie na posição de retenção (arma travada, se aplicável) e aguarde a liberação da pista.'
  ];

  const CARTILHA_TRIGGER_GUIDANCE =
    'Ação simples: armada e travada até o sinal. Dupla ação: 1º disparo em ação dupla e demais em simples (revólveres: todos em dupla).';

  function createSilhuetaExamStage(distanceM) {
    return {
      id: `silhueta_${distanceM}m`,
      label: `Parte I · Silhueta ${distanceM}m`,
      shortLabel: `Silhueta ${distanceM}m`,
      profile: 'SILHUETA_360',
      distanceM,
      totalShots: 10,
      maxPoints: 50,
      passPoints: 30,
      passPct: 60,
      supportsSplitToggle: true,
      briefing: {
        reference: 'Cartilha SAT/ANP · Treino Prático de Porte',
        targetLabel: 'Silhueta Humanoide SAT/ANP (5 a 0 pts)',
        readyPosition: 'Posição de retenção, arma travada (se aplicável) e dedo fora do gatilho até o sinal sonoro.',
        scoringRule: 'Zonas decrescentes de 5 a 0 pontos. Impacto que corta a linha conta o maior valor.',
        penalties: [
          'Disparo após o encerramento do tempo ou infração de segurança encerra a simulação.'
        ],
        triggerGuidance: CARTILHA_TRIGGER_GUIDANCE,
        malfunctionGuidance: 'Em caso de pane, mantenha o cano apontado para o alvo, toque em "Registrar Pane" e repita os tiros faltantes na série.',
        safetyReminders: CARTILHA_SAFETY_REMINDERS
      }
    };
  }

  function createCoresExamStage(parTimeSec) {
    return {
      id: 'cores_7m',
      label: `Parte II · 4 Cores 7m (${parTimeSec}s)`,
      shortLabel: '4 Cores 7m',
      profile: 'CORES_360',
      distanceM: 7,
      totalShots: 24,
      seriesCount: 6,
      shotsPerSeries: 4,
      parTimeSec,
      maxPoints: 120,
      passPoints: 72,
      passPct: 60,
      supportsSplitToggle: false,
      briefing: {
        reference: 'Cartilha SAT/ANP · Treino Prático de Porte',
        targetLabel: 'Alvo 4 Cores SAT/ANP (5, 4, 3 e 0 pts)',
        readyPosition: 'Posição de retenção, dedo fora do gatilho. Aguarde o comando das 2 cores e o buzzer de início.',
        scoringRule: '6 séries de 4 tiros (2 em cada cor anunciada). Zonas 5, 4, 3 e 0 pts; corte na linha conta o maior valor. Em modo daltônico, use os números 1 a 4.',
        penalties: [
          '-5 pts para cada impacto em cor diferente da comandada.',
          '-5 pts para cada disparo efetuado após o apito de encerramento.',
          'Disparo fora do conjunto das 4 cores: 0 pts (sem penalidade extra).'
        ],
        triggerGuidance: CARTILHA_TRIGGER_GUIDANCE,
        malfunctionGuidance: 'Em caso de pane, mantenha a arma apontada para o alvo, toque em "Registrar Pane" e conclua os tiros faltantes da série.',
        safetyReminders: CARTILHA_SAFETY_REMINDERS
      }
    };
  }

  const EXAM_MODES = {
    PORTE_DEFESA: {
      id: 'PORTE_DEFESA',
      label: 'Porte · Defesa Pessoal',
      shortLabel: 'Defesa Pessoal',
      isExam: true,
      passThresholdPct: EXAM_PASS_THRESHOLD_PCT,
      silhuetaSplitOptions: ['2x5', '1x10'],
      stages: [
        createSilhuetaExamStage(5),
        createSilhuetaExamStage(7),
        createCoresExamStage(10)
      ]
    },
    PORTE_FUNCIONAL: {
      id: 'PORTE_FUNCIONAL',
      label: 'Porte · Funcional Condicionado',
      shortLabel: 'Funcional Condicionado',
      isExam: true,
      passThresholdPct: EXAM_PASS_THRESHOLD_PCT,
      silhuetaSplitOptions: ['2x5', '1x10'],
      stages: [
        createSilhuetaExamStage(5),
        createSilhuetaExamStage(7),
        createCoresExamStage(8)
      ]
    },
    TREINO_LIVRE: {
      id: 'TREINO_LIVRE',
      label: 'Treino Livre / Precisão',
      shortLabel: 'Treino Livre',
      isExam: false,
      passThresholdPct: EXAM_PASS_THRESHOLD_PCT,
      silhuetaSplitOptions: ['2x5', '1x10'],
      stages: [],
      briefing: {
        reference: 'Treino Livre de Precisão e Cadência',
        readyPosition: 'Posição de retenção ou pronto, dedo estendido fora do gatilho até o sinal sonoro de início.',
        scoringRule: 'Pontuação conforme o perfil de alvo selecionado. Referência de aproveitamento >= 60%.',
        penalties: [],
        triggerGuidance: 'Acionamento progressivo e controle de visada sem antecipação de recuo.',
        malfunctionGuidance: 'Em caso de pane, mantenha a arma apontada para o alvo e solucione com segurança.',
        safetyReminders: CARTILHA_SAFETY_REMINDERS
      }
    }
  };

  // Estado interno
  const analyticsState = {
    profileOverride: 'AUTO',
    showZonesOverlay: false,
    detectedProfile: 'OLIMPICO_360',
    lockedModelName: null,
    recognizedArea: {
      profile: 'OLIMPICO_360',
      label: 'Alvo Olímpico (10..1)',
      source: 'padrao',
      bbox: { x: 105, y: 150, w: 390, h: 500 },
      center: { x: 300, y: 394.5 },
      areaPct: 40.6,
      widthMm: 137,
      heightMm: 186,
      confidence: 0.7
    },
    lastAreaScanMs: 0,
    roundState: 'idle', // 'idle' | 'preparing' | 'running' | 'stopped'
    roundNumber: 1,
    roundStartTimeMs: 0,
    elapsedSeconds: 0,
    prepareTimerId: null,
    stabilityWaitTimerId: null,
    waitingForStability: false,
    chronoRafId: null,
    resizeRafId: null,
    statsResizeObserver: null,
    audioCtx: null,
    currentShots: [],
    previousRound: null,
    roundsHistory: [],
    sessionId: null,
    lastSyncedRoundKey: null,
    fourColors: {
      active: false,
      phase: 'idle', // 'idle' | 'announcing' | 'shooting' | 'between_series' | 'completed'
      seriesPairs: [],
      seriesIndex: 0,
      shotInSeries: 0,
      shotNumber: 0,
      lockedInput: false,
      skipAudioTimers: false,
      timers: [],
      audioCache: {}
    },
    exam: {
      mode: 'TREINO_LIVRE',
      stageIndex: 0,
      silhuetaSplitMode: '2x5',
      seriesIndex: 0,
      seriesShotsCount: 0,
      seriesStartTimeMs: 0,
      seriesElapsedAccumSec: 0,
      seriesTimerActive: false,
      colorblindMode: false,
      parTimeSec: null,
      remainingSeconds: null,
      overtimeTriggered: false,
      overtimeStartMs: 0,
      postTimeWindowOpen: false,
      postTimeWindowSec: POST_TIME_CAPTURE_WINDOW_SEC,
      postTimeTimerId: null,
      seriesPausedForPane: false,
      pendingReplayShots: 0,
      disqualified: false,
      disqualificationReason: null,
      malfunctions: [],
      stageResults: {},
      examStatus: 'IN_PROGRESS'
    },
    briefing: {
      modalOpen: false,
      modeId: null,
      instructionsOnly: false,
      overlayPhase: 'idle',
      countdownValue: 0,
      countdownTimerId: null,
      goOverlayTimerId: null
    },
    charts: {
      targetMap: null,
      hfGauge: null,
      zonesBar: null,
      radarCompare: null,
      roundsEvolution: null
    },
    callbacks: {
      getSessionId: null,
      onClearShots: null,
      onShotsChanged: null,
      onRoundStart: null,
      isDeviceStabilized: null,
      onStabilityWaitChanged: null
    }
  };

  function pointInPolygon(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      const intersect = ((yi > y) !== (yj > y)) &&
        (x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function pointInEllipse(x, y, cx, cy, rx, ry) {
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    return (dx * dx + dy * dy) <= 1.0;
  }

  function mapArucoModelToProfile(modelName) {
    if (!modelName) return null;
    const upper = String(modelName).toUpperCase();
    if (upper.includes('IPSC')) return 'IPSC';
    if (upper.includes('IDPA')) return 'IDPA';
    if (upper.includes('B-27') || upper.includes('B27')) return 'B27';
    if (upper.includes('OLIMPICO') || upper.includes('OLÍMPICO')) return 'OLIMPICO_360';
    if (upper.includes('4 CORES') || upper.includes('CORES')) return 'CORES_360';
    if (upper.includes('SILHUETA')) return 'SILHUETA_360';
    if (upper.includes('A4') || upper.includes('CONTROLE') || upper.includes('HOSTAGE')) return 'VIRTU_A4';
    return null;
  }

  function getActiveProfile() {
    if (analyticsState.profileOverride && analyticsState.profileOverride !== 'AUTO') {
      return analyticsState.profileOverride;
    }
    return analyticsState.detectedProfile || 'OLIMPICO_360';
  }

  function getProfileLabel(profile) {
    switch (profile) {
      case 'OLIMPICO_360': return 'Alvo Olímpico (10..1)';
      case 'CORES_360': return 'Alvo 4 Cores (Y/G/R/B)';
      case 'SILHUETA_360': return 'Alvo Silhueta SAT (5..1)';
      case 'IPSC': return 'IPSC (A/C/D)';
      case 'IDPA': return 'IDPA (A/C/D)';
      case 'B27': return 'Silhueta B-27 (X..6)';
      default: return 'Alvo Olímpico (10..1)';
    }
  }

  function getDefaultCenter(profile) {
    if (profile === 'OLIMPICO_360') return { x: 300, y: 394.5 };
    if (profile === 'CORES_360') return { x: 300, y: 399 };
    if (profile === 'SILHUETA_360') return { x: 300, y: 365 };
    if (profile === 'B27') return { x: 300, y: 350 };
    if (profile === 'IPSC') return { x: 300, y: 390 };
    if (profile === 'IDPA') return { x: 300, y: 365 };
    return { x: 300, y: 400 };
  }

  /**
   * Analisa o frame retificado (600x800) para reconhecer a área útil do alvo,
   * centro geométrico e dimensões em milímetros.
   */
  function analyzeTargetImageData(imageData, width, height, lockedModelName) {
    const w = width || TARGET_W;
    const h = height || TARGET_H;
    const arucoProfile = mapArucoModelToProfile(lockedModelName);
    const data = imageData && imageData.data ? imageData.data : null;

    if (!data || data.length < w * h * 4) {
      const profile = arucoProfile || getActiveProfile();
      const center = getDefaultCenter(profile);
      return {
        profile,
        label: getProfileLabel(profile),
        source: arucoProfile ? 'aruco' : 'padrao',
        bbox: { x: 105, y: 150, w: 390, h: 500 },
        center,
        areaPct: 40.6,
        widthMm: Math.round(390 * MM_PER_PX_X),
        heightMm: Math.round(500 * MM_PER_PX_Y),
        confidence: arucoProfile ? 0.92 : 0.7
      };
    }

    // Região interna que ignora as margens dos 4 marcadores ArUco
    const xStart = Math.round(w * 0.14);
    const xEnd = Math.round(w * 0.86);
    const yStart = Math.round(h * 0.11);
    const yEnd = Math.round(h * 0.89);
    const stride = 4;

    let minL = 255;
    let maxL = 0;
    const samples = [];

    for (let y = yStart; y < yEnd; y += stride) {
      const rowOffset = y * w * 4;
      for (let x = xStart; x < xEnd; x += stride) {
        const idx = rowOffset + x * 4;
        const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        if (lum < minL) minL = lum;
        if (lum > maxL) maxL = lum;
        samples.push(x, y, lum);
      }
    }

    const contrast = maxL - minL;
    let chosenProfile = arucoProfile || (analyticsState.profileOverride !== 'AUTO' ? analyticsState.profileOverride : null);

    if (contrast < 28) {
      const profile = chosenProfile || 'OLIMPICO_360';
      return {
        profile,
        label: getProfileLabel(profile),
        source: arucoProfile ? 'aruco' : 'padrao',
        bbox: { x: 105, y: 150, w: 390, h: 500 },
        center: getDefaultCenter(profile),
        areaPct: 40.6,
        widthMm: Math.round(390 * MM_PER_PX_X),
        heightMm: Math.round(500 * MM_PER_PX_Y),
        confidence: arucoProfile ? 0.88 : 0.65
      };
    }

    const threshold = minL + contrast * 0.42;
    let minX = w, minY = h, maxX = 0, maxY = 0;
    let sumX = 0, sumY = 0, darkCount = 0;

    for (let i = 0; i < samples.length; i += 3) {
      const sx = samples[i];
      const sy = samples[i + 1];
      const lum = samples[i + 2];
      if (lum <= threshold) {
        if (sx < minX) minX = sx;
        if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy;
        if (sy > maxY) maxY = sy;
        sumX += sx;
        sumY += sy;
        darkCount++;
      }
    }

    if (darkCount < 25 || maxX <= minX + 20 || maxY <= minY + 20) {
      const profile = chosenProfile || 'OLIMPICO_360';
      return {
        profile,
        label: getProfileLabel(profile),
        source: arucoProfile ? 'aruco' : 'padrao',
        bbox: { x: 105, y: 150, w: 390, h: 500 },
        center: getDefaultCenter(profile),
        areaPct: 40.6,
        widthMm: Math.round(390 * MM_PER_PX_X),
        heightMm: Math.round(500 * MM_PER_PX_Y),
        confidence: arucoProfile ? 0.85 : 0.6
      };
    }

    const bw = Math.max(40, maxX - minX);
    const bh = Math.max(40, maxY - minY);
    const cx = Math.round(sumX / darkCount);
    const cy = Math.round(sumY / darkCount);
    const aspect = bh / bw;

    if (!chosenProfile) {
      chosenProfile = aspect >= 1.32 ? 'SILHUETA_360' : 'OLIMPICO_360';
    }

    const areaPct = Number(((bw * bh) / (w * h) * 100).toFixed(1));
    const confidence = Number(Math.min(0.99, 0.55 + Math.min(contrast, 180) / 400).toFixed(2));

    // Para alvo concêntrico A4/B27, limita o desvio do centro ao núcleo; nos alvos 360Virtu mantém o centro canônico ArUco
    const defCenter = getDefaultCenter(chosenProfile);
    const isFixedCanonical = chosenProfile === 'OLIMPICO_360' || chosenProfile === 'CORES_360' || chosenProfile === 'SILHUETA_360';
    const useOpticalCenter = !isFixedCanonical && Math.hypot(cx - defCenter.x, cy - defCenter.y) <= 55;
    const finalCenter = useOpticalCenter ? { x: cx, y: cy } : defCenter;

    return {
      profile: chosenProfile,
      label: getProfileLabel(chosenProfile),
      source: arucoProfile ? 'aruco+visao' : 'visao',
      bbox: { x: minX, y: minY, w: bw, h: bh },
      center: finalCenter,
      areaPct,
      widthMm: Math.round(bw * MM_PER_PX_X),
      heightMm: Math.round(bh * MM_PER_PX_Y),
      confidence
    };
  }

  function scanTargetArea(ctx, width, height, lockedModelName, force = false) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    analyticsState.lockedModelName = lockedModelName || analyticsState.lockedModelName;
    if (!force && (now - analyticsState.lastAreaScanMs) < 450) {
      return analyticsState.recognizedArea;
    }
    analyticsState.lastAreaScanMs = now;

    if (!ctx || typeof ctx.getImageData !== 'function') {
      const profile = mapArucoModelToProfile(lockedModelName) || getActiveProfile();
      analyticsState.detectedProfile = profile;
      analyticsState.recognizedArea.profile = profile;
      analyticsState.recognizedArea.label = getProfileLabel(profile);
      return analyticsState.recognizedArea;
    }

    try {
      const imgData = ctx.getImageData(0, 0, width || TARGET_W, height || TARGET_H);
      const result = analyzeTargetImageData(imgData, width || TARGET_W, height || TARGET_H, analyticsState.lockedModelName);
      analyticsState.detectedProfile = result.profile;
      analyticsState.recognizedArea = result;
      updateRecognitionBadgeUI();
      updateFourColorsBannerUI();
      return result;
    } catch (e) {
      return analyticsState.recognizedArea;
    }
  }

  /**
   * Classifica um disparo (x, y) na zona e pontuação oficial do alvo reconhecido.
   */
  function evaluateShotZone(x, y, profileOverride) {
    const profile = profileOverride || getActiveProfile();
    const center = (analyticsState.recognizedArea && analyticsState.recognizedArea.profile === profile)
      ? analyticsState.recognizedArea.center
      : getDefaultCenter(profile);

    const dx = x - center.x;
    const dy = y - center.y;
    const distPx = Math.hypot(dx, dy);
    const distMm = Number((distPx * ((MM_PER_PX_X + MM_PER_PX_Y) / 2)).toFixed(1));

    if (profile === 'OLIMPICO_360') {
      for (let i = 0; i < OLIMPICO_360_RINGS.length; i++) {
        const ring = OLIMPICO_360_RINGS[i];
        if (pointInEllipse(x, y, ring.cx, ring.cy, ring.rx, ring.ry)) {
          const rDistPx = Math.hypot(x - ring.cx, y - ring.cy);
          const rDistMm = Number((rDistPx * ((MM_PER_PX_X + MM_PER_PX_Y) / 2)).toFixed(1));
          return {
            zone: ring.zone,
            points: ring.pts,
            distPx: rDistPx,
            distMm: rDistMm,
            color: ZONE_COLORS[ring.zone] || '#4caf50',
            profile
          };
        }
      }
      return { zone: 'M', points: 0, distPx, distMm, color: ZONE_COLORS.M, profile };
    }

    if (profile === 'CORES_360') {
      for (let qIdx = 0; qIdx < CORES_360_QUADRANTS.length; qIdx++) {
        const quad = CORES_360_QUADRANTS[qIdx];
        for (let rIdx = 0; rIdx < quad.rings.length; rIdx++) {
          const ring = quad.rings[rIdx];
          if (pointInEllipse(x, y, ring.cx, ring.cy, ring.rx, ring.ry)) {
            const qDistPx = Math.hypot(x - quad.cx, y - quad.cy);
            const qDistMm = Number((qDistPx * ((MM_PER_PX_X + MM_PER_PX_Y) / 2)).toFixed(1));
            const zone = `${quad.code}${ring.pts}`;
            return {
              zone,
              hitColor: quad.code,
              points: ring.pts,
              distPx: qDistPx,
              distMm: qDistMm,
              color: ZONE_COLORS[zone] || quad.hex,
              profile
            };
          }
        }
      }
      return { zone: 'M', hitColor: null, points: 0, distPx, distMm, color: ZONE_COLORS.M, profile };
    }

    if (profile === 'SILHUETA_360') {
      for (let i = 0; i < SILHUETA_360_POLYGONS.head.length; i++) {
        const z = SILHUETA_360_POLYGONS.head[i];
        if (pointInPolygon(x, y, z.poly)) {
          return { zone: z.zone, region: 'head', points: z.pts, distPx, distMm, color: z.color, profile };
        }
      }
      for (let i = 0; i < SILHUETA_360_POLYGONS.body.length; i++) {
        const z = SILHUETA_360_POLYGONS.body[i];
        if (pointInPolygon(x, y, z.poly)) {
          return { zone: z.zone, region: 'body', points: z.pts, distPx, distMm, color: z.color, profile };
        }
      }
      return { zone: 'M', region: null, points: 0, distPx, distMm, color: ZONE_COLORS.M, profile };
    }

    if (profile === 'IPSC') {
      if (pointInPolygon(x, y, IPSC_POLYGONS.bodyA) || pointInPolygon(x, y, IPSC_POLYGONS.headA)) {
        return { zone: 'A', points: 5, distPx, distMm, color: ZONE_COLORS.A, profile };
      }
      if (pointInPolygon(x, y, IPSC_POLYGONS.bodyC) || pointInPolygon(x, y, IPSC_POLYGONS.headD)) {
        return { zone: 'C', points: 4, distPx, distMm, color: ZONE_COLORS.C, profile };
      }
      if (pointInPolygon(x, y, IPSC_POLYGONS.bodyD)) {
        return { zone: 'D', points: 2, distPx, distMm, color: ZONE_COLORS.D, profile };
      }
      return { zone: 'M', points: -10, distPx, distMm, color: ZONE_COLORS.M, profile };
    }

    if (profile === 'IDPA') {
      const distChest = Math.hypot(x - IDPA_GEOM.chestCircle.cx, y - IDPA_GEOM.chestCircle.cy);
      if (distChest <= IDPA_GEOM.chestCircle.r || pointInPolygon(x, y, IDPA_GEOM.headA)) {
        return { zone: 'A', points: 5, distPx: distChest, distMm: Number((distChest * MM_PER_PX_X).toFixed(1)), color: ZONE_COLORS.A, profile };
      }
      if (pointInPolygon(x, y, IDPA_GEOM.bodyC) || pointInPolygon(x, y, IDPA_GEOM.headOuter)) {
        return { zone: 'C', points: 4, distPx, distMm, color: ZONE_COLORS.C, profile };
      }
      if (pointInPolygon(x, y, IDPA_GEOM.bodyD)) {
        return { zone: 'D', points: 2, distPx, distMm, color: ZONE_COLORS.D, profile };
      }
      return { zone: 'M', points: -10, distPx, distMm, color: ZONE_COLORS.M, profile };
    }

    const rings = profile === 'B27' ? CONCENTRIC_B27_RINGS : CONCENTRIC_A4_RINGS;
    for (let i = 0; i < rings.length; i++) {
      if (distPx <= rings[i].r) {
        return {
          zone: rings[i].zone,
          points: rings[i].pts,
          distPx,
          distMm,
          color: ZONE_COLORS[rings[i].zone] || '#4caf50',
          profile
        };
      }
    }
    return { zone: 'M', points: 0, distPx, distMm, color: ZONE_COLORS.M, profile };
  }

  function getCanonicalTargetShapes(profile, center, area, palette) {
    const shapes = [];
    const addEllipse = (name, cx, cy, rx, ry, color, width, dash) => {
      shapes.push({ name, kind: 'ellipse', cx, cy, rx, ry, color, width, dash: dash || 'solid' });
    };
    const addPoly = (name, pts, color, width, dash) => {
      shapes.push({ name, kind: 'poly', pts, color, width, dash: dash || 'solid' });
    };

    if (profile === 'OLIMPICO_360') {
      OLIMPICO_360_RINGS.forEach((ring, idx) => {
        const col = idx <= 1 ? palette.accent : (idx <= 4 ? palette.cyan : palette.borderStrong);
        addEllipse(`Anel ${ring.zone}`, ring.cx, ring.cy, ring.rx, ring.ry, col, idx === 1 ? 2 : 1.2, idx === 0 ? 'solid' : 'dashed');
      });
    } else if (profile === 'CORES_360') {
      CORES_360_QUADRANTS.forEach((quad) => {
        quad.rings.forEach((ring, idx) => {
          addEllipse(`${quad.label} ${ring.pts}`, ring.cx, ring.cy, ring.rx, ring.ry, quad.hex, idx === 0 ? 2 : 1.4, idx === 0 ? 'solid' : 'dashed');
        });
      });
    } else if (profile === 'SILHUETA_360') {
      SILHUETA_360_POLYGONS.body.slice().reverse().forEach((z) => {
        const col = z.pts === 5 ? palette.accent : (z.pts >= 3 ? palette.cyan : palette.borderStrong);
        addPoly(`Corpo ${z.zone}`, z.poly, col, z.pts === 5 ? 2 : 1.4, z.pts >= 4 ? 'solid' : 'dashed');
      });
      SILHUETA_360_POLYGONS.head.slice().reverse().forEach((z) => {
        const col = z.pts === 5 ? palette.accent : palette.cyan;
        addPoly(`Cabeça ${z.zone}`, z.poly, col, z.pts === 5 ? 2 : 1.3, z.pts === 5 ? 'solid' : 'dashed');
      });
    } else if (profile === 'IPSC') {
      addPoly('IPSC D', IPSC_POLYGONS.bodyD, palette.borderStrong, 1.6, 'dashed');
      addPoly('IPSC C', IPSC_POLYGONS.bodyC, palette.cyan, 1.6, 'dashed');
      addPoly('IPSC A', IPSC_POLYGONS.bodyA, palette.accent, 2, 'solid');
      addPoly('Cabeça D', IPSC_POLYGONS.headD, palette.borderStrong, 1.4, 'dashed');
      addPoly('Cabeça A', IPSC_POLYGONS.headA, palette.accent, 2, 'solid');
    } else if (profile === 'IDPA') {
      addPoly('IDPA -3', IDPA_GEOM.bodyD, palette.borderStrong, 1.6, 'dashed');
      addPoly('IDPA -1', IDPA_GEOM.bodyC, palette.cyan, 1.6, 'dashed');
      addEllipse('IDPA -0', IDPA_GEOM.chestCircle.cx, IDPA_GEOM.chestCircle.cy, IDPA_GEOM.chestCircle.r, IDPA_GEOM.chestCircle.r, palette.accent, 2, 'solid');
      addPoly('Cabeça -0', IDPA_GEOM.headA, palette.accent, 2, 'solid');
    } else {
      const rings = profile === 'B27' ? CONCENTRIC_B27_RINGS : CONCENTRIC_A4_RINGS;
      rings.forEach((ring, idx) => {
        const col = idx <= 1 ? palette.accent : (idx <= 3 ? palette.cyan : palette.borderStrong);
        addEllipse(`Anel ${ring.zone}`, center.x, center.y, ring.r, ring.r, col, idx === 1 ? 2 : 1.3, idx === 0 ? 'solid' : 'dashed');
      });
    }

    if (area && area.bbox) {
      const b = area.bbox;
      addPoly('Área Reconhecida', [
        [b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]
      ], palette.borderStrong, 1.2, 'dotted');
    }

    return shapes;
  }

  function drawCanonicalShapesOnCanvas(ctx, shapes) {
    shapes.forEach((s) => {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.setLineDash(s.dash === 'dashed' ? [4, 4] : (s.dash === 'dotted' ? [2, 3] : []));
      if (s.kind === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(s.cx, s.cy, s.rx, s.ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (s.kind === 'poly' && s.pts && s.pts.length >= 3) {
        ctx.beginPath();
        ctx.moveTo(s.pts[0][0], s.pts[0][1]);
        for (let i = 1; i < s.pts.length; i++) {
          ctx.lineTo(s.pts[i][0], s.pts[i][1]);
        }
        ctx.closePath();
        ctx.stroke();
      }
    });
    ctx.setLineDash([]);
  }

  /**
   * Desenha números grandes (1=Amarelo, 2=Verde, 3=Vermelho, 4=Azul) sobre os quadrantes
   * do Alvo 4 Cores quando o Modo Daltônico (Cartilha PF pág. 20) estiver ativo.
   */
  function drawExamColorblindOverlay(ctx, width, height) {
    if (!ctx || !analyticsState.exam.colorblindMode) return;
    if (getActiveProfile() !== 'CORES_360') return;
    const w = width || TARGET_W;
    const h = height || TARGET_H;
    const palette = getChartPalette();

    ctx.save();
    if (w !== TARGET_W || h !== TARGET_H) {
      ctx.scale(w / TARGET_W, h / TARGET_H);
    }
    CORES_360_QUADRANTS.forEach((quad) => {
      const meta = FOUR_COLORS_META[quad.code];
      if (!meta) return;
      ctx.beginPath();
      ctx.arc(quad.cx, quad.cy, 22, 0, Math.PI * 2);
      ctx.fillStyle = palette.isDark ? 'rgba(23, 24, 33, 0.78)' : 'rgba(255, 255, 255, 0.85)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = quad.hex;
      ctx.stroke();

      ctx.fillStyle = palette.textStrong;
      ctx.font = `700 22px ${CHART_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(meta.numLabel, quad.cx, quad.cy + 1);
    });
    ctx.restore();
  }

  /**
   * Desenha a área útil reconhecida e contornos das zonas sobre o canvas 600x800 do alvo
   * usando exatamente a mesma geometria e paleta do Mapa do Alvo em Estatísticas.
   */
  function drawTargetZonesOverlay(ctx, width, height) {
    if (!ctx) return;
    const showZones = !!analyticsState.showZonesOverlay;
    const showColorblind = !!analyticsState.exam.colorblindMode && getActiveProfile() === 'CORES_360';
    if (!showZones && !showColorblind) return;

    const w = width || TARGET_W;
    const h = height || TARGET_H;
    const profile = getActiveProfile();
    const area = analyticsState.recognizedArea;
    const center = (area && area.profile === profile) ? area.center : getDefaultCenter(profile);
    const palette = getChartPalette();

    if (showZones) {
      const shapes = getCanonicalTargetShapes(profile, center, area, palette);
      ctx.save();
      if (w !== TARGET_W || h !== TARGET_H) {
        ctx.scale(w / TARGET_W, h / TARGET_H);
      }
      drawCanonicalShapesOnCanvas(ctx, shapes);
      ctx.restore();
    }
    if (showColorblind) {
      drawExamColorblindOverlay(ctx, w, h);
    }
  }

  /**
   * Desenha o alvo completo no canvas 600x800 da Aba Alvo de forma idêntica ao Mapa do Alvo.
   */
  function drawCanonicalTarget(ctx, width, height, options = {}) {
    if (!ctx) return;
    const w = width || TARGET_W;
    const h = height || TARGET_H;
    const profile = getActiveProfile();
    const area = analyticsState.recognizedArea;
    const center = (area && area.profile === profile) ? area.center : getDefaultCenter(profile);
    const palette = getChartPalette();
    const shapes = getCanonicalTargetShapes(profile, center, area, palette);

    ctx.save();
    if (w !== TARGET_W || h !== TARGET_H) {
      ctx.scale(w / TARGET_W, h / TARGET_H);
    }

    if (options.drawBackground !== false) {
      ctx.fillStyle = palette.isDark ? '#171821' : '#F8F8F8';
      ctx.fillRect(0, 0, TARGET_W, TARGET_H);
    }

    if (options.drawGrid !== false) {
      ctx.strokeStyle = palette.splitLine;
      ctx.lineWidth = 1;
      ctx.setLineDash([]);
      for (let x = 0; x <= TARGET_W; x += 100) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, TARGET_H);
        ctx.stroke();
      }
      for (let y = 0; y <= TARGET_H; y += 100) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(TARGET_W, y);
        ctx.stroke();
      }
    }

    drawCanonicalShapesOnCanvas(ctx, shapes);
    ctx.restore();
    drawExamColorblindOverlay(ctx, w, h);
  }

  /**
   * Desenha os impactos e o centro médio (MPI) no canvas com o mesmo estilo visual do Mapa do Alvo.
   */
  function drawCanonicalShotsAndMpi(ctx, shots, now = (typeof performance !== 'undefined' ? performance.now() : Date.now())) {
    if (!ctx || !Array.isArray(shots) || shots.length === 0) return;
    const profile = getActiveProfile();
    const palette = getChartPalette();

    ctx.save();
    shots.forEach((s, idx) => {
      const shotNum = idx + 1;
      const isRecent = (now - (s.timestamp || now)) < 2000;
      const isPenalty = s.zone === 'ERR' || s.zone === 'PÓS' || s.zone === 'POS';
      const fillCol = isPenalty
        ? (ZONE_COLORS[s.zone] || palette.coral)
        : (profile === 'CORES_360' ? (ZONE_COLORS[s.zone] || palette.accent) : palette.accent);
      const textCol = (profile === 'CORES_360' || isPenalty) ? '#171821' : palette.impactText;

      if (isRecent) {
        ctx.beginPath();
        ctx.arc(s.x, s.y, 10, 0, Math.PI * 2);
        ctx.strokeStyle = fillCol;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(s.x, s.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = fillCol;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = palette.bg;
      ctx.stroke();

      ctx.fillStyle = textCol;
      ctx.font = `700 9px ${CHART_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(shotNum), s.x, s.y + 0.5);
    });

    if (shots.length >= 2) {
      let cx = 0;
      let cy = 0;
      shots.forEach((s) => { cx += s.x; cy += s.y; });
      const mx = cx / shots.length;
      const my = cy / shots.length;
      const r = 6;
      ctx.beginPath();
      ctx.moveTo(mx, my - r);
      ctx.lineTo(mx + r, my);
      ctx.lineTo(mx, my + r);
      ctx.lineTo(mx - r, my);
      ctx.closePath();
      ctx.fillStyle = palette.amber;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = palette.bg;
      ctx.stroke();
    }
    ctx.restore();
  }

  // ==================== GESTÃO DE RODADAS & CRONÔMETRO ====================

  function _ensureAudioContext() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!analyticsState.audioCtx) {
        analyticsState.audioCtx = new AudioCtx();
      }
      if (analyticsState.audioCtx && analyticsState.audioCtx.state === 'suspended' && typeof analyticsState.audioCtx.resume === 'function') {
        analyticsState.audioCtx.resume();
      }
      return analyticsState.audioCtx;
    } catch (e) {
      return null;
    }
  }

  function _playSynthesizedTone(options = {}) {
    try {
      const ctx = _ensureAudioContext();
      if (!ctx || typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') {
        return false;
      }
      const type = options.type || 'sine';
      const freq = Number(options.freq) || 1050;
      const endFreq = typeof options.endFreq === 'number' ? options.endFreq : null;
      const durationMs = Math.max(20, Number(options.durationMs) || 80);
      const durationSec = durationMs / 1000;
      const gainPeak = typeof options.gainPeak === 'number' ? options.gainPeak : 0.28;
      const attackSec = typeof options.attackSec === 'number' ? options.attackSec : 0.012;
      const filterFreq = typeof options.filterFreq === 'number' ? options.filterFreq : null;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = typeof ctx.currentTime === 'number' ? ctx.currentTime : 0;

      osc.type = type;
      if (osc.frequency && typeof osc.frequency.setValueAtTime === 'function') {
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq !== null && typeof osc.frequency.linearRampToValueAtTime === 'function') {
          osc.frequency.linearRampToValueAtTime(endFreq, now + durationSec);
        }
      }

      if (gain.gain && typeof gain.gain.setValueAtTime === 'function') {
        gain.gain.setValueAtTime(0.001, now);
        if (typeof gain.gain.exponentialRampToValueAtTime === 'function') {
          gain.gain.exponentialRampToValueAtTime(gainPeak, now + Math.min(attackSec, durationSec * 0.4));
          gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
        }
      }

      let tailNode = osc;
      if (filterFreq && typeof ctx.createBiquadFilter === 'function') {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        if (filter.frequency && typeof filter.frequency.setValueAtTime === 'function') {
          filter.frequency.setValueAtTime(filterFreq, now);
        }
        tailNode.connect(filter);
        tailNode = filter;
      }

      tailNode.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
      return true;
    } catch (e) {
      return false;
    }
  }

  function playCountdownTickSound() {
    return _playSynthesizedTone({
      type: 'triangle',
      freq: 660,
      durationMs: 80,
      gainPeak: 0.20,
      attackSec: 0.01
    });
  }

  function playStartTimerSound() {
    return _playSynthesizedTone({
      type: 'square',
      freq: 2400,
      durationMs: 320,
      filterFreq: 3200,
      gainPeak: 0.30,
      attackSec: 0.01
    });
  }

  function playOvertimeWhistle() {
    return _playSynthesizedTone({
      type: 'sawtooth',
      freq: 950,
      durationMs: 450,
      filterFreq: 2200,
      gainPeak: 0.28,
      attackSec: 0.015
    });
  }

  function playStopTimerSound() {
    return _playSynthesizedTone({
      type: 'triangle',
      freq: 780,
      endFreq: 520,
      durationMs: 140,
      gainPeak: 0.22,
      attackSec: 0.01
    });
  }

  function playShotTimerBeep(freq = 1850, durationMs = 220, options = {}) {
    return _playSynthesizedTone({
      type: options.type || 'sine',
      freq,
      endFreq: options.endFreq,
      durationMs,
      filterFreq: options.filterFreq,
      gainPeak: typeof options.gainPeak === 'number' ? options.gainPeak : 0.28
    });
  }

  function formatChrono(seconds) {
    const val = Math.max(0, Number(seconds) || 0);
    if (val >= 60) {
      const m = Math.floor(val / 60);
      const s = (val % 60).toFixed(1).padStart(4, '0');
      return `${m}:${s}`;
    }
    return `${val.toFixed(1)}s`;
  }

  let _summarySpatialCache = null;

  function _computeSpatialSummary(shots, profile) {
    const len = shots.length;
    const firstRef = len > 0 ? shots[0] : null;
    const lastRef = len > 0 ? shots[len - 1] : null;
    const c = _summarySpatialCache;

    // 1. Cache Hit O(1): nenhuma mudanca nos disparos ou perfil
    if (
      c &&
      c.shotsRef === shots &&
      c.length === len &&
      c.profile === profile &&
      c.firstShotRef === firstRef &&
      c.lastShotRef === lastRef &&
      (!lastRef || (
        lastRef.x === c.lastX &&
        lastRef.y === c.lastY &&
        lastRef.points === c.lastPoints &&
        lastRef.penaltyPoints === c.lastPenaltyPoints &&
        lastRef.zone === c.lastZone &&
        lastRef.totalTime === c.lastTotalTime
      ))
    ) {
      return c;
    }

    const extractShotMetrics = (s) => {
      const zone = s.zone || 'M';
      const pts = typeof s.points === 'number' ? s.points : 0;
      const explicitPen = typeof s.penaltyPoints === 'number' ? s.penaltyPoints : (pts < 0 ? Math.abs(pts) : 0);
      const gross = pts > 0 ? pts : 0;
      const splitVal = Number(s.split);
      return {
        zone,
        pts,
        gross,
        penalty: explicitPen,
        isWrongColor: zone === 'ERR' || s.penaltyReason === 'COR_ERRADA',
        isPostTime: zone === 'PÓS' || zone === 'POS' || s.penaltyReason === 'POS_TEMPO' || !!s.isPostTime,
        isMiss: zone === 'M',
        validSplit: Number.isFinite(splitVal) && splitVal > 0 ? splitVal : 0,
        hasSplit: Number.isFinite(splitVal) && splitVal > 0 ? 1 : 0
      };
    };

    // 2. Atualizacao Incremental O(S) quando apenas 1 novo disparo foi adicionado via push()
    if (
      c &&
      c.shotsRef === shots &&
      c.profile === profile &&
      c.length >= 1 &&
      len === c.length + 1 &&
      firstRef === c.firstShotRef &&
      shots[c.length - 1] === c.lastShotRef
    ) {
      const m = extractShotMetrics(lastRef);
      const totalPoints = c.totalPoints + m.pts;
      const grossPoints = c.grossPoints + m.gross;
      const penaltyPoints = c.penaltyPoints + m.penalty;
      const wrongColorCount = c.wrongColorCount + (m.isWrongColor ? 1 : 0);
      const postTimeCount = c.postTimeCount + (m.isPostTime ? 1 : 0);
      const missCount = c.missCount + (m.isMiss ? 1 : 0);
      const splitSum = c.splitSum + m.validSplit;
      const splitCount = c.splitCount + m.hasSplit;
      const zoneCounts = Object.assign({}, c.zoneCounts);
      zoneCounts[m.zone] = (zoneCounts[m.zone] || 0) + 1;

      const sumX = c.sumX + lastRef.x;
      const sumY = c.sumY + lastRef.y;
      const cx = sumX / len;
      const cy = sumY / len;

      let extremeSpread = c.extremeSpread;
      let sumDist = Math.hypot(lastRef.x - cx, lastRef.y - cy);
      for (let i = 0; i < len - 1; i++) {
        const si = shots[i];
        const dPair = Math.hypot(si.x - lastRef.x, si.y - lastRef.y);
        if (dPair > extremeSpread) extremeSpread = dPair;
        sumDist += Math.hypot(si.x - cx, si.y - cy);
      }

      const nextCache = {
        shotsRef: shots,
        length: len,
        profile,
        firstShotRef: firstRef,
        lastShotRef: lastRef,
        lastX: lastRef.x,
        lastY: lastRef.y,
        lastPoints: lastRef.points,
        lastPenaltyPoints: lastRef.penaltyPoints,
        lastZone: lastRef.zone,
        lastTotalTime: lastRef.totalTime,
        totalPoints,
        grossPoints,
        penaltyPoints,
        wrongColorCount,
        postTimeCount,
        missCount,
        splitSum,
        splitCount,
        zoneCounts,
        sumX,
        sumY,
        extremeSpread,
        meanRadius: sumDist / len,
        lastShotTotalTime: typeof lastRef.totalTime === 'number' ? lastRef.totalTime : null,
        lastZoneLabel: lastRef.zone || '-'
      };
      _summarySpatialCache = nextCache;
      return nextCache;
    }

    // 3. Computacao completa (cold start, reset ou troca de array/perfil)
    let totalPoints = 0;
    let grossPoints = 0;
    let penaltyPoints = 0;
    let wrongColorCount = 0;
    let postTimeCount = 0;
    let missCount = 0;
    let splitSum = 0;
    let splitCount = 0;
    const zoneCounts = {};
    let sumX = 0;
    let sumY = 0;

    for (let i = 0; i < len; i++) {
      const s = shots[i];
      const m = extractShotMetrics(s);
      totalPoints += m.pts;
      grossPoints += m.gross;
      penaltyPoints += m.penalty;
      if (m.isWrongColor) wrongColorCount += 1;
      if (m.isPostTime) postTimeCount += 1;
      if (m.isMiss) missCount += 1;
      splitSum += m.validSplit;
      splitCount += m.hasSplit;
      zoneCounts[m.zone] = (zoneCounts[m.zone] || 0) + 1;
      sumX += s.x;
      sumY += s.y;
    }

    let extremeSpread = 0;
    let meanRadius = 0;
    if (len >= 2) {
      const cx = sumX / len;
      const cy = sumY / len;
      let sumDist = 0;
      for (let i = 0; i < len; i++) {
        const si = shots[i];
        sumDist += Math.hypot(si.x - cx, si.y - cy);
        for (let j = i + 1; j < len; j++) {
          const sj = shots[j];
          const d = Math.hypot(si.x - sj.x, si.y - sj.y);
          if (d > extremeSpread) extremeSpread = d;
        }
      }
      meanRadius = sumDist / len;
    }

    const fullCache = {
      shotsRef: shots,
      length: len,
      profile,
      firstShotRef: firstRef,
      lastShotRef: lastRef,
      lastX: lastRef ? lastRef.x : null,
      lastY: lastRef ? lastRef.y : null,
      lastPoints: lastRef ? lastRef.points : null,
      lastPenaltyPoints: lastRef ? lastRef.penaltyPoints : null,
      lastZone: lastRef ? lastRef.zone : null,
      lastTotalTime: lastRef ? lastRef.totalTime : null,
      totalPoints,
      grossPoints,
      penaltyPoints,
      wrongColorCount,
      postTimeCount,
      missCount,
      splitSum,
      splitCount,
      zoneCounts,
      sumX,
      sumY,
      extremeSpread,
      meanRadius,
      lastShotTotalTime: (lastRef && typeof lastRef.totalTime === 'number') ? lastRef.totalTime : null,
      lastZoneLabel: lastRef ? (lastRef.zone || '-') : '-'
    };
    _summarySpatialCache = fullCache;
    return fullCache;
  }

  function computeRoundSummary(shots, fallbackElapsed = 0) {
    const list = Array.isArray(shots) ? shots : [];
    const profile = getActiveProfile();
    const spatial = _computeSpatialSummary(list, profile);

    const grossPoints = spatial.grossPoints;
    const penaltyPoints = spatial.penaltyPoints;
    const netPoints = Math.max(0, grossPoints - penaltyPoints);
    const lastTotalTime = spatial.lastShotTotalTime !== null ? spatial.lastShotTotalTime : fallbackElapsed;
    const finalTime = Math.max(0, lastTotalTime > 0 ? lastTotalTime : fallbackElapsed);
    const hitFactor = finalTime > 0 ? netPoints / finalTime : (netPoints > 0 ? netPoints : 0);

    const isFiveMax = profile === 'IPSC' || profile === 'IDPA' || profile === 'CORES_360' || profile === 'SILHUETA_360';
    const maxPossible = isFiveMax ? list.length * 5 : list.length * 10;
    const accuracyPct = maxPossible > 0 ? Math.max(0, Math.min(100, (netPoints / maxPossible) * 100)) : 0;

    const stage = getCurrentExamStage();
    const stageMaxPoints = stage && stage.profile === profile ? stage.maxPoints : maxPossible;
    const stageAccuracyPct = stageMaxPoints > 0 ? Math.max(0, Math.min(100, (netPoints / stageMaxPoints) * 100)) : 0;
    const avgPointsPerShot = list.length > 0 ? netPoints / list.length : 0;
    const avgSplit = spatial.splitCount > 0 ? spatial.splitSum / spatial.splitCount : 0;
    const colorCompliancePct = (profile === 'CORES_360' && list.length > 0)
      ? Math.max(0, Math.min(100, ((list.length - spatial.wrongColorCount) / list.length) * 100))
      : 100;
    const approved = stage
      ? (!analyticsState.exam.disqualified && netPoints >= stage.passPoints)
      : (accuracyPct >= EXAM_PASS_THRESHOLD_PCT);

    return {
      profile,
      shotCount: list.length,
      points: netPoints,
      grossPoints,
      penaltyPoints,
      netPoints,
      rawPoints: spatial.totalPoints,
      time: Number(finalTime.toFixed(2)),
      hitFactor: Number(hitFactor.toFixed(2)),
      accuracyPct: Number(accuracyPct.toFixed(1)),
      stageMaxPoints,
      stageAccuracyPct: Number(stageAccuracyPct.toFixed(1)),
      avgPointsPerShot: Number(avgPointsPerShot.toFixed(2)),
      avgSplit: Number(avgSplit.toFixed(2)),
      colorCompliancePct: Number(colorCompliancePct.toFixed(1)),
      wrongColorCount: spatial.wrongColorCount,
      postTimeCount: spatial.postTimeCount,
      missCount: spatial.missCount,
      approved,
      extremeSpread: Number(spatial.extremeSpread.toFixed(1)),
      meanRadius: Number(spatial.meanRadius.toFixed(1)),
      zoneCounts: Object.assign({}, spatial.zoneCounts),
      lastZone: spatial.lastZoneLabel
    };
  }

  let lastSyncedSessionShotCount = -1;

  function getSessionShotCount() {
    let count = analyticsState.currentShots.length;
    for (let i = 0; i < analyticsState.roundsHistory.length; i++) {
      const r = analyticsState.roundsHistory[i];
      if (r && r.roundNumber !== analyticsState.roundNumber) {
        count += Number(r.shotCount) || (Array.isArray(r.shots) ? r.shots.length : 0);
      }
    }
    return count;
  }

  function syncSessionShotsBodyState() {
    if (typeof document === 'undefined') return;
    const total = getSessionShotCount();
    const hasShots = total > 0;
    const bodyCls = document.body && document.body.classList;
    const hadShots = bodyCls && typeof bodyCls.contains === 'function'
      ? bodyCls.contains('has-shots')
      : false;
    if (bodyCls && typeof bodyCls.toggle === 'function') {
      bodyCls.toggle('has-shots', hasShots);
    }
    if (total !== lastSyncedSessionShotCount) {
      lastSyncedSessionShotCount = total;
      if (typeof document.querySelectorAll === 'function') {
        const label = total > 99 ? '99+' : String(total);
        document.querySelectorAll('[data-stats-count]').forEach((el) => {
          if (el.textContent !== label) el.textContent = label;
        });
      }
    }
    if (!hadShots && hasShots && bodyCls && typeof bodyCls.contains === 'function' && bodyCls.contains('tab-estatisticas') && isStatsTabVisible()) {
      scheduleChartResize();
    }
  }

  function atualizarBotaoStart(roundState) {
    if (typeof document === 'undefined') return;
    const active = roundState === 'preparing' || roundState === 'running';
    const bodyCls = document.body && document.body.classList;
    const wasActive = bodyCls && typeof bodyCls.contains === 'function'
      ? bodyCls.contains('is-round-active')
      : false;
    if (bodyCls && typeof bodyCls.toggle === 'function') {
      bodyCls.toggle('is-round-active', active);
    }
    if (wasActive !== active && typeof window !== 'undefined' && typeof window.updateStatusBadge === 'function') {
      if (active) {
        window.updateStatusBadge(true, 'EM RODADA');
      } else if (bodyCls && typeof bodyCls.contains === 'function') {
        if (bodyCls.contains('is-target-locked')) {
          window.updateStatusBadge(true, 'ALVO TRAVADO');
        } else if (bodyCls.contains('is-camera-on')) {
          window.updateStatusBadge(true, 'CAMERA ATIVA');
        } else {
          window.updateStatusBadge(false, 'AGUARDANDO');
        }
      }
    }
    const btnMaster = document.getElementById('btn-master-start');
    if (!btnMaster) return;
    btnMaster.classList.remove('state-start', 'state-prepare', 'state-stop');
    if (roundState === 'preparing') {
      btnMaster.innerText = 'AGUARDE';
      btnMaster.classList.add('state-prepare');
    } else if (roundState === 'running') {
      btnMaster.innerText = 'STOP';
      btnMaster.classList.add('state-stop');
    } else {
      btnMaster.innerText = 'START';
      btnMaster.classList.add('state-start');
    }
  }

  function updateExamControlsUI() {
    if (typeof document === 'undefined') return;
    const exam = analyticsState.exam;
    const modeDef = EXAM_MODES[exam.mode] || EXAM_MODES.TREINO_LIVRE;
    const stage = getCurrentExamStage();
    const examEval = evaluateExamStatus();

    const modeSel = document.getElementById('exam-mode-select');
    if (modeSel && modeSel.value !== exam.mode) {
      modeSel.value = exam.mode;
    }

    const profileSel = document.getElementById('target-profile-select');
    if (profileSel) {
      profileSel.disabled = !!modeDef.isExam;
      if (modeDef.isExam && stage) {
        profileSel.value = stage.profile;
      }
    }

    const statusChip = document.getElementById('exam-status-chip');
    if (statusChip) {
      statusChip.classList.remove('status-pass', 'status-fail', 'status-warn');
      if (examEval.status === 'APTO' || examEval.status === 'META_ATINGIDA') {
        statusChip.textContent = examEval.status === 'APTO' ? 'APTO' : 'META >= 60%';
        statusChip.classList.add('status-pass');
      } else if (examEval.status === 'INAPTO' || examEval.status === 'ELIMINADO') {
        statusChip.textContent = examEval.status;
        statusChip.classList.add('status-fail');
      } else if (exam.seriesPausedForPane) {
        statusChip.textContent = 'PANE PAUSADA';
        statusChip.classList.add('status-warn');
      } else if (modeDef.isExam) {
        statusChip.textContent = 'EM ANDAMENTO';
        statusChip.classList.add('status-warn');
      } else {
        statusChip.textContent = 'TREINO LIVRE';
      }
    }

    const stageBar = document.getElementById('exam-stage-bar');
    if (stageBar) {
      if (!modeDef.isExam) {
        stageBar.hidden = true;
        stageBar.innerHTML = '';
      } else {
        stageBar.hidden = false;
        stageBar.innerHTML = examEval.stages.map((st, idx) => {
          const isActive = idx === exam.stageIndex;
          const cls = st.completed
            ? (st.approved ? 'is-pass' : 'is-fail')
            : (isActive ? 'is-active' : '');
          const stateText = st.completed
            ? `${st.netPoints}/${st.maxPoints} ${st.approved ? 'APTO' : 'INAPTO'}`
            : (isActive ? `${st.shotCount}/${st.expectedShots} tiros` : 'Pendente');
          return `<button type="button" class="exam-stage-pill ${cls}" data-stage-idx="${idx}">` +
            `<span>${idx + 1}. ${st.shortLabel}</span>` +
            `<strong>${stateText}</strong>` +
          `</button>`;
        }).join('');
      }
    }

    const splitField = document.getElementById('silhueta-split-field');
    const splitSel = document.getElementById('silhueta-split-select');
    if (splitField) {
      splitField.hidden = !(stage && stage.supportsSplitToggle);
    }
    if (splitSel) {
      splitSel.value = exam.silhuetaSplitMode;
      splitSel.disabled = analyticsState.roundState === 'running';
    }

    const chkColorblind = document.getElementById('chk-colorblind-mode');
    if (chkColorblind) {
      chkColorblind.checked = !!exam.colorblindMode;
    }

    const btnNextStage = document.getElementById('btn-next-stage');
    if (btnNextStage) {
      const hasNext = !!(modeDef.isExam && exam.stageIndex < modeDef.stages.length - 1);
      btnNextStage.hidden = !hasNext || exam.disqualified;
    }

    const btnPane = document.getElementById('btn-register-pane');
    if (btnPane) {
      const canPane = !exam.disqualified && (modeDef.isExam || getActiveProfile() === 'CORES_360');
      btnPane.hidden = !canPane;
    }

    const btnElim = document.getElementById('btn-eliminate-safety');
    if (btnElim) {
      btnElim.hidden = !modeDef.isExam || exam.disqualified;
    }

    const completeBanner = document.getElementById('exam-complete-banner');
    const completeText = document.getElementById('exam-complete-text');
    if (completeBanner) {
      const isFinishedExam = !!(
        modeDef.isExam &&
        (examEval.status === 'APTO' || examEval.status === 'INAPTO' || examEval.status === 'ELIMINADO')
      );
      completeBanner.hidden = !isFinishedExam;
      if (isFinishedExam && completeText) {
        completeText.textContent = examEval.disqualified
          ? `Prova encerrada: ELIMINADO (${examEval.reason || 'Segurança'}).`
          : `Prova concluída: ${examEval.status} · ${examEval.netPoints}/${examEval.maxPoints} pts (${examEval.accuracyPct.toFixed(1)}%).`;
      }
    }

    updateExamActionBarUI();
    if (analyticsState.briefing.modalOpen) {
      refreshExamBriefingModal();
    }
  }

  function updateExamActionBarUI() {
    if (typeof document === 'undefined') return;
    const modeLabelEl = document.getElementById('exam-action-mode-label');
    const metaEl = document.getElementById('exam-action-meta');
    const btnOpenBriefing = document.getElementById('btn-open-exam-briefing');
    const data = getStageBriefingData();

    if (modeLabelEl) {
      modeLabelEl.textContent = data.isExam
        ? `${data.modeShortLabel} · ${data.stageShortLabel}`
        : data.modeShortLabel;
    }
    if (metaEl) {
      metaEl.textContent = data.isExam
        ? `${data.distanceLabel} · ${data.seriesLabel} · Meta ${data.passPct}%`
        : `${data.targetLabel} · Cronômetro livre`;
    }
    if (btnOpenBriefing) {
      const busy = analyticsState.roundState === 'running' || analyticsState.roundState === 'preparing';
      btnOpenBriefing.disabled = busy || !!analyticsState.exam.disqualified;
      btnOpenBriefing.textContent = analyticsState.exam.seriesPausedForPane
        ? 'Retomar Série'
        : 'Iniciar Simulado';
    }
  }

  function updateStatsPanelUI() {
    if (typeof document === 'undefined') return;
    const summary = computeRoundSummary(analyticsState.currentShots, analyticsState.elapsedSeconds);
    const stage = getCurrentExamStage();
    const examEval = evaluateExamStatus();
    const pct = stage ? summary.stageAccuracyPct : summary.accuracyPct;

    const verdictTitle = document.getElementById('stats-verdict-title');
    if (verdictTitle) {
      verdictTitle.textContent = examEval.isExam ? `Veredito · ${examEval.modeLabel}` : 'Veredito & Progresso';
    }

    const verdictBadge = document.getElementById('stats-verdict-badge');
    if (verdictBadge) {
      verdictBadge.classList.remove('status-pass', 'status-fail', 'status-warn');
      if (examEval.status === 'APTO' || examEval.status === 'META_ATINGIDA') {
        verdictBadge.textContent = examEval.status === 'APTO' ? 'APTO' : 'META >= 60%';
        verdictBadge.classList.add('status-pass');
      } else if (examEval.status === 'INAPTO' || examEval.status === 'ELIMINADO') {
        verdictBadge.textContent = examEval.status;
        verdictBadge.classList.add('status-fail');
      } else if (examEval.isExam) {
        verdictBadge.textContent = 'EM ANDAMENTO';
        verdictBadge.classList.add('status-warn');
      } else {
        verdictBadge.textContent = 'TREINO';
      }
    }

    const verdictSub = document.getElementById('stats-verdict-sub');
    if (verdictSub) {
      if (examEval.disqualified) {
        verdictSub.textContent = examEval.reason || 'Eliminado por infração de segurança.';
      } else if (examEval.isExam) {
        verdictSub.textContent = examEval.stages
          .map(st => `${st.shortLabel}: ${st.netPoints}/${st.maxPoints} (${st.accuracyPct.toFixed(0)}%)`)
          .join(' | ');
      } else {
        verdictSub.textContent = summary.shotCount > 0
          ? `Aproveitamento atual: ${pct.toFixed(1)}% (referência >= 60%)`
          : 'Referência de desempenho: >= 60% de aproveitamento';
      }
    }

    const totalEl = document.getElementById('stat-total-shots');
    if (totalEl) {
      totalEl.textContent = stage ? `${summary.shotCount}/${stage.totalShots}` : String(summary.shotCount);
    }

    const accEl = document.getElementById('stat-accuracy-pct');
    if (accEl) {
      accEl.textContent = `${pct.toFixed(1)}%`;
      accEl.style.color = summary.shotCount === 0
        ? ''
        : (pct >= EXAM_PASS_THRESHOLD_PCT ? 'var(--accent-green)' : 'var(--accent-coral)');
    }

    const penEl = document.getElementById('stat-penalties');
    if (penEl) {
      penEl.textContent = summary.penaltyPoints > 0 ? `-${summary.penaltyPoints} pts` : '0 pts';
      penEl.style.color = summary.penaltyPoints > 0 ? 'var(--accent-coral)' : '';
    }

    const avgPtsEl = document.getElementById('stat-avg-pts');
    if (avgPtsEl) {
      avgPtsEl.textContent = summary.avgPointsPerShot.toFixed(2);
    }

    const splitEl = document.getElementById('stat-split-time');
    if (splitEl) {
      splitEl.textContent = summary.avgSplit > 0 ? `${summary.avgSplit.toFixed(2)} s` : '-- s';
    }

    const compLabel = document.getElementById('stat-color-compliance');
    if (compLabel) {
      compLabel.textContent = (summary.profile === 'CORES_360' && summary.shotCount > 0)
        ? `Split | Cor ${summary.colorCompliancePct.toFixed(0)}%`
        : 'Split Médio';
    }
  }

  let chronoElCache = null;
  let lastChronoText = '';
  let lastChronoDanger = null;
  let kpisDirty = false;
  let kpisRafId = null;

  function getChronoElCached() {
    if (typeof document === 'undefined') return null;
    if (!chronoElCache || (chronoElCache.isConnected === false)) {
      chronoElCache = document.getElementById('round-chrono');
    }
    return chronoElCache;
  }

  function updateChronoOnlyUI() {
    if (typeof document === 'undefined') return;
    const chronoEl = getChronoElCached();
    if (!chronoEl) return;

    const exam = analyticsState.exam;
    const stage = getCurrentExamStage();
    const isCountdown = !!(stage && exam.parTimeSec && exam.parTimeSec > 0);
    let displayTime;
    if (isCountdown) {
      displayTime = exam.remainingSeconds !== null ? exam.remainingSeconds : exam.parTimeSec;
    } else if (analyticsState.roundState === 'running' || analyticsState.currentShots.length === 0) {
      displayTime = analyticsState.elapsedSeconds;
    } else {
      const last = analyticsState.currentShots[analyticsState.currentShots.length - 1];
      const t = last && Number(last.totalTime);
      displayTime = Number.isFinite(t) && t > 0 ? t : analyticsState.elapsedSeconds;
    }

    const nextText = formatChrono(displayTime);
    if (nextText !== lastChronoText) {
      chronoEl.textContent = nextText;
      lastChronoText = nextText;
    }

    const isDangerTime = isCountdown && analyticsState.roundState === 'running' && (displayTime <= 2.0 || exam.overtimeTriggered);
    if (isDangerTime !== lastChronoDanger) {
      chronoEl.classList.toggle('is-danger', isDangerTime);
      lastChronoDanger = isDangerTime;
    }
  }

  function scheduleRoundKpisUpdate() {
    if (typeof document === 'undefined') return;
    kpisDirty = true;
    if (typeof requestAnimationFrame !== 'function') {
      kpisDirty = false;
      updateRoundKpisUI();
      return;
    }
    if (kpisRafId !== null) return;
    kpisRafId = requestAnimationFrame(() => {
      kpisRafId = null;
      if (kpisDirty) {
        kpisDirty = false;
        updateRoundKpisUI();
      }
    });
  }

  function updateRoundKpisUI() {
    if (typeof document === 'undefined') return;
    kpisDirty = false;
    const summary = computeRoundSummary(analyticsState.currentShots, analyticsState.elapsedSeconds);
    const exam = analyticsState.exam;
    const stage = getCurrentExamStage();
    const isCountdown = !!(stage && exam.parTimeSec && exam.parTimeSec > 0);
    const displayTime = isCountdown
      ? (exam.remainingSeconds !== null ? exam.remainingSeconds : exam.parTimeSec)
      : (analyticsState.roundState === 'running'
        ? analyticsState.elapsedSeconds
        : (analyticsState.currentShots.length > 0 ? summary.time : analyticsState.elapsedSeconds));

    const setEl = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.innerText = text;
    };

    const chronoEl = getChronoElCached();
    if (chronoEl) {
      const nextText = formatChrono(displayTime);
      if (nextText !== lastChronoText) {
        chronoEl.textContent = nextText;
        lastChronoText = nextText;
      }
      const isDangerTime = isCountdown && analyticsState.roundState === 'running' && (displayTime <= 2.0 || exam.overtimeTriggered);
      if (isDangerTime !== lastChronoDanger) {
        chronoEl.classList.toggle('is-danger', isDangerTime);
        lastChronoDanger = isDangerTime;
      }
    }
    setEl('round-chrono-label', isCountdown ? 'Tempo Restante' : 'Tempo da Série');
    const chronoSub = document.getElementById('round-chrono-sub');
    if (chronoSub) {
      if (analyticsState.roundState === 'preparing') {
        chronoSub.innerText = analyticsState.waitingForStability
          ? 'Aguardando estabilização do aparelho...'
          : 'Preparando sinal de início...';
        chronoSub.className = 'kpi-sub kpi-amber';
      } else if (exam.overtimeTriggered && exam.postTimeWindowOpen) {
        chronoSub.innerText = 'PÓS-TEMPO (-5)';
        chronoSub.className = 'kpi-sub kpi-coral';
      } else if (isCountdown) {
        chronoSub.innerText = `Limite: ${exam.parTimeSec}s / série`;
        chronoSub.className = 'kpi-sub kpi-amber';
      } else {
        chronoSub.innerText = 'Cronômetro livre';
        chronoSub.className = 'kpi-sub kpi-amber';
      }
    }

    const pct = stage ? summary.stageAccuracyPct : summary.accuracyPct;
    const accEl = document.getElementById('round-accuracy-pct');
    if (accEl) {
      accEl.innerText = `${pct.toFixed(1)}%`;
      accEl.classList.toggle('is-danger', summary.shotCount > 0 && pct < EXAM_PASS_THRESHOLD_PCT);
      accEl.classList.toggle('is-pass', summary.shotCount > 0 && pct >= EXAM_PASS_THRESHOLD_PCT);
    }
    const accSub = document.getElementById('round-accuracy-sub');
    if (accSub) {
      accSub.innerText = stage ? `Corte: >= ${stage.passPoints}/${stage.maxPoints} (60%)` : 'Meta: >= 60%';
      accSub.className = (summary.shotCount > 0 && pct < EXAM_PASS_THRESHOLD_PCT)
        ? 'kpi-sub kpi-coral'
        : 'kpi-sub kpi-mint';
    }

    setEl('round-points', stage ? `${summary.points} / ${stage.maxPoints}` : String(summary.points));
    const ptsSub = document.getElementById('round-points-sub');
    if (ptsSub) {
      if (summary.penaltyPoints > 0) {
        ptsSub.innerText = `Penalidades: -${summary.penaltyPoints} pts`;
        ptsSub.className = 'kpi-sub kpi-coral';
      } else {
        ptsSub.innerText = stage ? `Bruto: ${summary.grossPoints} pts` : 'Soma da rodada';
        ptsSub.className = 'kpi-sub kpi-green';
      }
    }

    if (stage) {
      const cfg = getResolvedStageConfig(stage);
      const serIdx = Math.min(cfg.seriesCount, exam.seriesIndex + 1);
      setEl('round-badge-num', `${stage.shortLabel.toUpperCase()} · S${serIdx}/${cfg.seriesCount}`);
    } else {
      setEl('round-badge-num', `RODADA ${analyticsState.roundNumber}`);
    }

    const lastShot = analyticsState.currentShots.length > 0
      ? analyticsState.currentShots[analyticsState.currentShots.length - 1]
      : null;
    const lastZoneEl = document.getElementById('round-last-zone');
    if (lastZoneEl) {
      if (lastShot) {
        const ptsTag = lastShot.points > 0 ? `+${lastShot.points}` : String(lastShot.points);
        lastZoneEl.innerText = `${lastShot.zone || '-'} (${ptsTag})`;
      } else {
        lastZoneEl.innerText = '-';
      }
      const isPenalty = summary.lastZone === 'ERR' || summary.lastZone === 'PÓS' || summary.lastZone === 'POS';
      const isCores = summary.profile === 'CORES_360';
      if (isPenalty) {
        lastZoneEl.style.color = ZONE_COLORS.ERR;
      } else if (isCores) {
        lastZoneEl.style.color = ZONE_COLORS[summary.lastZone] || '';
      } else {
        const isTop = summary.lastZone === 'X' || summary.lastZone === '10' || summary.lastZone === 'C5' || summary.lastZone === 'T5';
        lastZoneEl.style.color = isTop ? 'var(--accent-cta)' : '';
      }
    }
    const statusSub = document.getElementById('round-status-sub');
    if (statusSub) {
      const examEval = evaluateExamStatus();
      if (examEval.disqualified) {
        statusSub.innerText = 'ELIMINADO';
        statusSub.className = 'kpi-sub kpi-coral';
      } else if (stage) {
        const stagePassed = summary.points >= stage.passPoints;
        statusSub.innerText = summary.shotCount === 0
          ? 'Aguardando disparos'
          : (stagePassed ? 'Etapa: APTO' : 'Etapa: ABAIXO 60%');
        statusSub.className = (summary.shotCount > 0 && !stagePassed) ? 'kpi-sub kpi-coral' : 'kpi-sub kpi-cyan';
      } else {
        statusSub.innerText = summary.shotCount === 0
          ? 'Impacto atual'
          : (pct >= EXAM_PASS_THRESHOLD_PCT ? 'Acima da meta' : 'Abaixo de 60%');
        statusSub.className = (summary.shotCount > 0 && pct < EXAM_PASS_THRESHOLD_PCT) ? 'kpi-sub kpi-coral' : 'kpi-sub kpi-cyan';
      }
    }

    updateExamControlsUI();
    updateStatsPanelUI();
    atualizarBotaoStart(analyticsState.roundState);
  }

  function tickChrono() {
    if (analyticsState.roundState !== 'running') return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const exam = analyticsState.exam;
    if (exam.seriesTimerActive && exam.seriesStartTimeMs > 0) {
      const seriesElapsed = Math.max(0, (now - exam.seriesStartTimeMs) / 1000);
      analyticsState.elapsedSeconds = exam.seriesElapsedAccumSec + seriesElapsed;
      if (checkParTimeExpiration(now)) {
        scheduleRoundKpisUpdate();
      }
    } else if (!exam.parTimeSec) {
      analyticsState.elapsedSeconds = Math.max(0, (now - analyticsState.roundStartTimeMs) / 1000);
    }
    const tUi0 = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : now;
    updateChronoOnlyUI();
    const chronoUiMs = Math.max(0, (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now()) - tUi0);
    analyticsState.lastChronoUiMs = chronoUiMs;
    if (typeof window !== 'undefined' && typeof window.recordPerfMetric === 'function') {
      window.recordPerfMetric('chronoUiMs', chronoUiMs);
    }
    analyticsState.chronoRafId = requestAnimationFrame(tickChrono);
  }

  // ==================== ROTINA TÁTICA 4 CORES (24 TIROS) ====================

  function createFourColorsRoutine(rng = Math.random) {
    const base = ['R', 'R', 'R', 'G', 'G', 'G', 'B', 'B', 'B', 'Y', 'Y', 'Y'];
    for (let attempt = 0; attempt < 32; attempt++) {
      const arr = base.slice();
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
      const pairs = [];
      let valid = true;
      for (let i = 0; i < 12; i += 2) {
        if (arr[i] === arr[i + 1]) {
          valid = false;
          break;
        }
        pairs.push([arr[i], arr[i + 1]]);
      }
      if (valid) return pairs;
    }
    return [
      ['R', 'G'], ['B', 'Y'], ['R', 'B'],
      ['G', 'Y'], ['R', 'Y'], ['G', 'B']
    ];
  }

  function clearFourColorsTimers() {
    const fc = analyticsState.fourColors;
    while (fc.timers.length > 0) {
      clearTimeout(fc.timers.pop());
    }
  }

  function resetFourColorsState(preserveCompleted = false) {
    clearFourColorsTimers();
    const fc = analyticsState.fourColors;
    if (preserveCompleted && fc.phase === 'completed') {
      fc.active = false;
      fc.lockedInput = false;
      updateFourColorsBannerUI();
      return;
    }
    fc.active = false;
    fc.phase = 'idle';
    fc.seriesPairs = [];
    fc.seriesIndex = 0;
    fc.shotInSeries = 0;
    fc.shotNumber = 0;
    fc.lockedInput = false;
    fc.skipAudioTimers = false;
    updateFourColorsBannerUI();
  }

  function speakColorFallback(text) {
    try {
      if (typeof window !== 'undefined' && window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined') {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'pt-BR';
        utter.rate = 1.05;
        window.speechSynthesis.speak(utter);
      }
    } catch (_) {}
  }

  function announceColorPTBR(colorCode) {
    const meta = FOUR_COLORS_META[colorCode];
    if (!meta) return;
    if (analyticsState.exam.colorblindMode) {
      speakColorFallback(meta.numSpeech);
      return;
    }
    try {
      if (typeof Audio !== 'undefined') {
        const cache = analyticsState.fourColors.audioCache;
        let audio = cache[colorCode];
        if (!audio) {
          audio = new Audio(meta.audioSrc);
          audio.preload = 'auto';
          cache[colorCode] = audio;
        }
        audio.currentTime = 0;
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => speakColorFallback(meta.speech));
        }
        return;
      }
    } catch (_) {}
    speakColorFallback(meta.speech);
  }

  function getCurrentFourColorsTarget() {
    const fc = analyticsState.fourColors;
    if (!fc.active || fc.seriesIndex >= fc.seriesPairs.length) return null;
    const pair = fc.seriesPairs[fc.seriesIndex];
    if (!pair) return null;
    return fc.shotInSeries < 2 ? pair[0] : pair[1];
  }

  function isInputBlocked() {
    if (analyticsState.exam.disqualified || analyticsState.exam.seriesPausedForPane) return true;
    return !!(analyticsState.fourColors.active && analyticsState.fourColors.lockedInput);
  }

  // ==================== MOTOR MULTI-ETAPA & CRONÔMETRO REGRESSIVO (PORTE PF) ====================

  function clearExamTimers() {
    const exam = analyticsState.exam;
    if (exam.postTimeTimerId) {
      if (typeof clearTimeout === 'function') clearTimeout(exam.postTimeTimerId);
      exam.postTimeTimerId = null;
    }
  }

  function getResolvedStageConfig(stage) {
    if (!stage) return null;
    if (stage.supportsSplitToggle) {
      const is1x10 = analyticsState.exam.silhuetaSplitMode === '1x10';
      return {
        ...stage,
        seriesCount: is1x10 ? 1 : 2,
        shotsPerSeries: is1x10 ? 10 : 5,
        parTimeSec: is1x10 ? 40 : 20,
        splitMode: is1x10 ? '1x10' : '2x5'
      };
    }
    return {
      ...stage,
      seriesCount: stage.seriesCount || 6,
      shotsPerSeries: stage.shotsPerSeries || 4,
      parTimeSec: stage.parTimeSec || 10,
      splitMode: null
    };
  }

  function getCurrentExamStage() {
    const modeDef = EXAM_MODES[analyticsState.exam.mode];
    if (!modeDef || !modeDef.isExam || !Array.isArray(modeDef.stages) || modeDef.stages.length === 0) {
      return null;
    }
    const idx = Math.max(0, Math.min(modeDef.stages.length - 1, analyticsState.exam.stageIndex || 0));
    return getResolvedStageConfig(modeDef.stages[idx]);
  }

  function syncExamStageRuntimeDefaults() {
    const exam = analyticsState.exam;
    const stage = getCurrentExamStage();
    clearExamTimers();
    exam.seriesTimerActive = false;
    exam.overtimeTriggered = false;
    exam.overtimeStartMs = 0;
    exam.postTimeWindowOpen = false;
    exam.seriesPausedForPane = false;
    exam.pendingReplayShots = 0;
    if (stage) {
      exam.parTimeSec = stage.parTimeSec;
      exam.remainingSeconds = stage.parTimeSec;
      analyticsState.profileOverride = stage.profile;
      analyticsState.recognizedArea.profile = stage.profile;
      analyticsState.recognizedArea.label = getProfileLabel(stage.profile);
    } else {
      exam.parTimeSec = null;
      exam.remainingSeconds = null;
    }
  }

  function beginSeriesCountdown(nowMs) {
    const exam = analyticsState.exam;
    const now = typeof nowMs === 'number'
      ? nowMs
      : (typeof performance !== 'undefined' ? performance.now() : Date.now());
    clearExamTimers();
    exam.seriesStartTimeMs = now;
    exam.overtimeTriggered = false;
    exam.overtimeStartMs = 0;
    exam.postTimeWindowOpen = false;
    if (exam.parTimeSec && exam.parTimeSec > 0) {
      exam.seriesTimerActive = true;
      exam.remainingSeconds = exam.parTimeSec;
    } else {
      exam.seriesTimerActive = false;
      exam.remainingSeconds = null;
    }
  }

  function checkParTimeExpiration(nowMs) {
    const exam = analyticsState.exam;
    if (!exam.seriesTimerActive || !exam.parTimeSec || exam.parTimeSec <= 0 || exam.overtimeTriggered) {
      return false;
    }
    const now = typeof nowMs === 'number'
      ? nowMs
      : (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const seriesElapsed = Math.max(0, (now - exam.seriesStartTimeMs) / 1000);
    exam.remainingSeconds = Math.max(0, Number((exam.parTimeSec - seriesElapsed).toFixed(2)));
    if (seriesElapsed >= exam.parTimeSec) {
      exam.overtimeTriggered = true;
      exam.overtimeStartMs = now;
      exam.postTimeWindowOpen = true;
      exam.remainingSeconds = 0;
      playOvertimeWhistle();
      clearExamTimers();
      const windowMs = Math.round((exam.postTimeWindowSec || POST_TIME_CAPTURE_WINDOW_SEC) * 1000);
      if (typeof setTimeout === 'function') {
        exam.postTimeTimerId = setTimeout(() => {
          exam.postTimeTimerId = null;
          closePostTimeWindow();
        }, windowMs);
      }
      return true;
    }
    return false;
  }

  function stopCurrentSeriesOnly() {
    clearFourColorsTimers();
    clearExamTimers();
    clearStartOverlayTimers();
    if (analyticsState.prepareTimerId) {
      clearTimeout(analyticsState.prepareTimerId);
      analyticsState.prepareTimerId = null;
    }
    if (analyticsState.chronoRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(analyticsState.chronoRafId);
      analyticsState.chronoRafId = null;
    }
    if (analyticsState.roundState === 'running') {
      playStopTimerSound();
    }
    analyticsState.exam.seriesTimerActive = false;
    analyticsState.roundState = 'stopped';
    const stage = getCurrentExamStage();
    if (stage && !analyticsState.exam.stageResults[stage.id] && analyticsState.exam.seriesIndex < stage.seriesCount) {
      setStartOverlayPhase('series_pause', {
        kicker: `SÉRIE ${analyticsState.exam.seriesIndex}/${stage.seriesCount} CONCLUÍDA`,
        main: 'PRÓXIMA SÉRIE',
        sub: 'Toque em START para iniciar a próxima série.'
      });
    } else {
      setStartOverlayPhase('idle');
    }
    scheduleRoundKpisUpdate();
    updateAllCharts();
  }

  function closePostTimeWindow() {
    clearExamTimers();
    const exam = analyticsState.exam;
    if (!exam.postTimeWindowOpen) return false;
    exam.postTimeWindowOpen = false;
    exam.seriesTimerActive = false;

    const stage = getCurrentExamStage();
    exam.seriesElapsedAccumSec += Number(exam.parTimeSec) || 0;
    analyticsState.elapsedSeconds = Math.max(analyticsState.elapsedSeconds, exam.seriesElapsedAccumSec);

    if (analyticsState.roundState !== 'running') {
      scheduleRoundKpisUpdate();
      return true;
    }

    const fc = analyticsState.fourColors;
    if (fc.active) {
      if (fc.seriesIndex < fc.seriesPairs.length - 1) {
        const nextIdx = fc.seriesIndex + 1;
        exam.seriesIndex = nextIdx;
        exam.seriesShotsCount = 0;
        exam.overtimeTriggered = false;
        exam.remainingSeconds = exam.parTimeSec;
        if (fc.skipAudioTimers) {
          startFourColorsSeries(nextIdx);
        } else {
          fc.phase = 'between_series';
          fc.lockedInput = true;
          setStartOverlayPhase('series_pause', {
            kicker: `SÉRIE ${nextIdx + 1}/6`,
            main: 'PRÓXIMA SÉRIE',
            sub: 'Aguarde o comando das próximas cores...'
          });
          updateFourColorsBannerUI();
          const tId = setTimeout(() => {
            if (fc.active) startFourColorsSeries(nextIdx);
          }, 500);
          fc.timers.push(tId);
        }
      } else {
        fc.phase = 'completed';
        fc.active = false;
        fc.lockedInput = false;
        updateFourColorsBannerUI();
        finalizeCurrentStage({ completed: true });
        stopCurrentRound();
      }
      updateRoundKpisUI();
      return true;
    }

    if (stage) {
      if (exam.seriesIndex < stage.seriesCount - 1) {
        exam.seriesIndex += 1;
        exam.seriesShotsCount = 0;
        exam.overtimeTriggered = false;
        exam.remainingSeconds = exam.parTimeSec;
        stopCurrentSeriesOnly();
      } else {
        finalizeCurrentStage({ completed: true });
        stopCurrentRound();
      }
    }
    return true;
  }

  function buildStageEvaluationEntry(stageCfg, shots, elapsedSec, completed, disqualified) {
    const summary = computeRoundSummary(shots, elapsedSec);
    const netPoints = summary.netPoints;
    const accuracyPct = stageCfg.maxPoints > 0
      ? Number(Math.max(0, Math.min(100, (netPoints / stageCfg.maxPoints) * 100)).toFixed(1))
      : 0;
    const approved = !disqualified && completed && netPoints >= stageCfg.passPoints;
    return {
      stageId: stageCfg.id,
      label: stageCfg.label,
      shortLabel: stageCfg.shortLabel,
      profile: stageCfg.profile,
      distanceM: stageCfg.distanceM,
      splitMode: stageCfg.splitMode,
      shotCount: summary.shotCount,
      expectedShots: stageCfg.totalShots,
      grossPoints: summary.grossPoints,
      penaltyPoints: summary.penaltyPoints,
      netPoints,
      maxPoints: stageCfg.maxPoints,
      passPoints: stageCfg.passPoints,
      accuracyPct,
      avgPointsPerShot: summary.avgPointsPerShot,
      avgSplit: summary.avgSplit,
      colorCompliancePct: summary.colorCompliancePct,
      wrongColorCount: summary.wrongColorCount,
      postTimeCount: summary.postTimeCount,
      missCount: summary.missCount,
      time: summary.time,
      parTimeSec: stageCfg.parTimeSec,
      approved,
      completed: !!completed,
      disqualified: !!disqualified,
      zoneCounts: Object.assign({}, summary.zoneCounts),
      shots: (shots || []).map(s => ({ ...s }))
    };
  }

  function evaluateExamStatus() {
    const exam = analyticsState.exam;
    const modeDef = EXAM_MODES[exam.mode] || EXAM_MODES.TREINO_LIVRE;

    if (!modeDef.isExam) {
      const summary = computeRoundSummary(analyticsState.currentShots, analyticsState.elapsedSeconds);
      const status = exam.disqualified
        ? 'ELIMINADO'
        : (summary.accuracyPct >= EXAM_PASS_THRESHOLD_PCT ? 'META_ATINGIDA' : 'TREINO');
      exam.examStatus = status;
      return {
        mode: exam.mode,
        modeLabel: modeDef.label,
        isExam: false,
        status,
        approved: !exam.disqualified && summary.accuracyPct >= EXAM_PASS_THRESHOLD_PCT,
        disqualified: !!exam.disqualified,
        reason: exam.disqualificationReason,
        stages: [],
        grossPoints: summary.grossPoints,
        penaltyPoints: summary.penaltyPoints,
        netPoints: summary.netPoints,
        maxPoints: summary.stageMaxPoints,
        accuracyPct: summary.accuracyPct,
        malfunctions: exam.malfunctions.slice()
      };
    }

    const activeStage = getCurrentExamStage();
    const stages = modeDef.stages.map((rawStage) => {
      const cfg = getResolvedStageConfig(rawStage);
      if (exam.stageResults[cfg.id]) {
        return exam.stageResults[cfg.id];
      }
      if (activeStage && activeStage.id === cfg.id) {
        return buildStageEvaluationEntry(
          cfg,
          analyticsState.currentShots,
          analyticsState.elapsedSeconds,
          false,
          exam.disqualified
        );
      }
      return buildStageEvaluationEntry(cfg, [], 0, false, exam.disqualified);
    });

    const grossPoints = stages.reduce((acc, st) => acc + st.grossPoints, 0);
    const penaltyPoints = stages.reduce((acc, st) => acc + st.penaltyPoints, 0);
    const netPoints = stages.reduce((acc, st) => acc + st.netPoints, 0);
    const maxPoints = stages.reduce((acc, st) => acc + st.maxPoints, 0);
    const accuracyPct = maxPoints > 0 ? Number(((netPoints / maxPoints) * 100).toFixed(1)) : 0;
    const allCompleted = stages.every(st => st.completed);
    const anyFailed = stages.some(st => st.completed && !st.approved);
    const allApproved = !exam.disqualified && allCompleted && stages.every(st => st.approved);

    let status = 'EM_ANDAMENTO';
    if (exam.disqualified) {
      status = 'ELIMINADO';
    } else if (anyFailed) {
      status = 'INAPTO';
    } else if (allApproved) {
      status = 'APTO';
    }
    exam.examStatus = status;

    return {
      mode: exam.mode,
      modeLabel: modeDef.label,
      isExam: true,
      status,
      approved: allApproved,
      anyFailed,
      allCompleted,
      disqualified: !!exam.disqualified,
      reason: exam.disqualificationReason,
      stages,
      grossPoints,
      penaltyPoints,
      netPoints,
      maxPoints,
      accuracyPct,
      malfunctions: exam.malfunctions.slice()
    };
  }

  function finalizeCurrentStage(options = {}) {
    const stage = getCurrentExamStage();
    if (!stage) return null;
    const completed = options.completed !== undefined
      ? !!options.completed
      : (analyticsState.currentShots.length >= stage.totalShots || analyticsState.exam.seriesIndex >= stage.seriesCount - 1);
    const entry = buildStageEvaluationEntry(
      stage,
      analyticsState.currentShots,
      analyticsState.elapsedSeconds,
      completed,
      analyticsState.exam.disqualified
    );
    analyticsState.exam.stageResults[stage.id] = entry;
    evaluateExamStatus();
    return entry;
  }

  function setExamMode(modeId, options = {}) {
    const resolvedId = EXAM_MODES[modeId] ? modeId : 'TREINO_LIVRE';
    clearFourColorsTimers();
    clearExamTimers();
    clearStartOverlayTimers();
    if (analyticsState.prepareTimerId) {
      clearTimeout(analyticsState.prepareTimerId);
      analyticsState.prepareTimerId = null;
    }
    if (analyticsState.chronoRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(analyticsState.chronoRafId);
      analyticsState.chronoRafId = null;
    }
    setStartOverlayPhase('idle');

    const exam = analyticsState.exam;
    exam.mode = resolvedId;
    exam.stageIndex = 0;
    exam.seriesIndex = 0;
    exam.seriesShotsCount = 0;
    exam.seriesStartTimeMs = 0;
    exam.seriesElapsedAccumSec = 0;
    exam.seriesTimerActive = false;
    exam.overtimeTriggered = false;
    exam.overtimeStartMs = 0;
    exam.postTimeWindowOpen = false;
    exam.seriesPausedForPane = false;
    exam.pendingReplayShots = 0;
    exam.disqualified = false;
    exam.disqualificationReason = null;
    exam.malfunctions = [];
    exam.stageResults = {};
    exam.examStatus = EXAM_MODES[resolvedId].isExam ? 'EM_ANDAMENTO' : 'TREINO';

    if (options.silhuetaSplitMode === '2x5' || options.silhuetaSplitMode === '1x10') {
      exam.silhuetaSplitMode = options.silhuetaSplitMode;
    }
    if (typeof options.colorblindMode === 'boolean') {
      exam.colorblindMode = options.colorblindMode;
    }

    analyticsState.roundState = 'idle';
    analyticsState.elapsedSeconds = 0;
    if (!options.preserveShots) {
      analyticsState.currentShots = [];
      if (typeof analyticsState.callbacks.onClearShots === 'function') {
        analyticsState.callbacks.onClearShots();
      }
    }

    if (EXAM_MODES[resolvedId].isExam) {
      syncExamStageRuntimeDefaults();
    } else {
      exam.parTimeSec = null;
      exam.remainingSeconds = null;
      if (!options.keepProfile) {
        analyticsState.profileOverride = 'AUTO';
        analyticsState.recognizedArea.profile = getActiveProfile();
        analyticsState.recognizedArea.label = getProfileLabel(analyticsState.recognizedArea.profile);
      }
    }

    resetFourColorsState(false);
    updateFourColorsBannerUI();
    updateRoundKpisUI();
    updateAllCharts();
    if (typeof analyticsState.callbacks.onRedrawTarget === 'function') {
      analyticsState.callbacks.onRedrawTarget();
    }
    return evaluateExamStatus();
  }

  function setSilhuetaSplitMode(splitMode) {
    if (splitMode !== '2x5' && splitMode !== '1x10') return false;
    analyticsState.exam.silhuetaSplitMode = splitMode;
    const stage = getCurrentExamStage();
    if (stage && stage.supportsSplitToggle && analyticsState.roundState !== 'running') {
      analyticsState.exam.parTimeSec = stage.parTimeSec;
      analyticsState.exam.remainingSeconds = stage.parTimeSec;
      updateRoundKpisUI();
    }
    return true;
  }

  function setColorblindMode(enabled) {
    analyticsState.exam.colorblindMode = !!enabled;
    updateFourColorsBannerUI();
    updateAllCharts();
    if (typeof analyticsState.callbacks.onRedrawTarget === 'function') {
      analyticsState.callbacks.onRedrawTarget();
    }
    return analyticsState.exam.colorblindMode;
  }

  function selectExamStage(stageIdxOrId, options = {}) {
    const modeDef = EXAM_MODES[analyticsState.exam.mode];
    if (!modeDef || !modeDef.isExam) return null;

    let targetIdx = -1;
    if (typeof stageIdxOrId === 'number') {
      targetIdx = stageIdxOrId;
    } else {
      targetIdx = modeDef.stages.findIndex(s => s.id === stageIdxOrId);
    }
    if (targetIdx < 0 || targetIdx >= modeDef.stages.length) return null;

    if (!options.skipFinalizeCurrent && analyticsState.currentShots.length > 0) {
      finalizeCurrentStage({ completed: options.markCurrentCompleted });
      archiveAndPrepareNextRound(true);
    } else {
      clearFourColorsTimers();
      clearExamTimers();
      analyticsState.currentShots = [];
      analyticsState.elapsedSeconds = 0;
      analyticsState.roundState = 'idle';
      if (typeof analyticsState.callbacks.onClearShots === 'function') {
        analyticsState.callbacks.onClearShots();
      }
    }

    const exam = analyticsState.exam;
    exam.stageIndex = targetIdx;
    exam.seriesIndex = 0;
    exam.seriesShotsCount = 0;
    exam.seriesStartTimeMs = 0;
    exam.seriesElapsedAccumSec = 0;
    resetFourColorsState(false);
    syncExamStageRuntimeDefaults();

    updateFourColorsBannerUI();
    updateRoundKpisUI();
    updateAllCharts();
    if (typeof analyticsState.callbacks.onRedrawTarget === 'function') {
      analyticsState.callbacks.onRedrawTarget();
    }
    return getCurrentExamStage();
  }

  function advanceExamStage(options = {}) {
    const modeDef = EXAM_MODES[analyticsState.exam.mode];
    if (!modeDef || !modeDef.isExam) return null;
    const nextIdx = analyticsState.exam.stageIndex + 1;
    if (nextIdx >= modeDef.stages.length) return null;
    return selectExamStage(nextIdx, options);
  }

  function getStageBriefingData(modeIdOverride, stageIdxOrIdOverride) {
    const exam = analyticsState.exam;
    const resolvedModeId = modeIdOverride && EXAM_MODES[modeIdOverride]
      ? modeIdOverride
      : (EXAM_MODES[exam.mode] ? exam.mode : 'TREINO_LIVRE');
    const modeDef = EXAM_MODES[resolvedModeId] || EXAM_MODES.TREINO_LIVRE;
    const targetLocked = checkTargetLocked();

    if (!modeDef.isExam || !Array.isArray(modeDef.stages) || modeDef.stages.length === 0) {
      const profile = getActiveProfile();
      const freeBriefing = modeDef.briefing || {};
      const isCores = profile === 'CORES_360';
      return {
        modeId: modeDef.id,
        modeLabel: modeDef.label,
        modeShortLabel: modeDef.shortLabel,
        isExam: false,
        stageId: null,
        stageIndex: 0,
        stageLabel: modeDef.label,
        stageShortLabel: modeDef.shortLabel,
        profile,
        targetLabel: getProfileLabel(profile),
        distanceM: null,
        distanceLabel: 'Livre',
        totalShots: isCores ? 24 : null,
        seriesCount: isCores ? 6 : null,
        shotsPerSeries: isCores ? 4 : null,
        parTimeSec: null,
        splitMode: null,
        supportsSplitToggle: false,
        seriesLabel: isCores ? '6 séries x 4 tiros (2 por cor)' : 'Disparos livres',
        timeLimitLabel: 'Cronômetro livre',
        maxPoints: null,
        passPoints: null,
        passPct: EXAM_PASS_THRESHOLD_PCT,
        minGoalLabel: `>= ${EXAM_PASS_THRESHOLD_PCT}% (referência)`,
        reference: freeBriefing.reference || 'Treino Livre de Precisão',
        readyPosition: freeBriefing.readyPosition || 'Posição de retenção ou pronto, dedo fora do gatilho até o sinal sonoro.',
        executionSummary: isCores
          ? '6 séries de 4 disparos (2 em cada cor anunciada), sem limite fixo de tempo.'
          : 'Disparos livres no perfil de alvo ativo para treino de precisão e cadência.',
        scoringRule: freeBriefing.scoringRule || 'Pontuação conforme o perfil de alvo selecionado.',
        penalties: Array.isArray(freeBriefing.penalties) ? freeBriefing.penalties.slice() : [],
        triggerGuidance: freeBriefing.triggerGuidance || CARTILHA_TRIGGER_GUIDANCE,
        malfunctionGuidance: freeBriefing.malfunctionGuidance || '',
        safetyReminders: Array.isArray(freeBriefing.safetyReminders) ? freeBriefing.safetyReminders.slice() : CARTILHA_SAFETY_REMINDERS.slice(),
        colorblindMode: !!exam.colorblindMode,
        targetLocked,
        roundState: analyticsState.roundState
      };
    }

    let stageIdx = resolvedModeId === exam.mode ? (exam.stageIndex || 0) : 0;
    if (typeof stageIdxOrIdOverride === 'number' && stageIdxOrIdOverride >= 0 && stageIdxOrIdOverride < modeDef.stages.length) {
      stageIdx = stageIdxOrIdOverride;
    } else if (typeof stageIdxOrIdOverride === 'string') {
      const found = modeDef.stages.findIndex(s => s.id === stageIdxOrIdOverride);
      if (found >= 0) stageIdx = found;
    }
    stageIdx = Math.max(0, Math.min(modeDef.stages.length - 1, stageIdx));

    const stage = getResolvedStageConfig(modeDef.stages[stageIdx]);
    const stBriefing = stage.briefing || {};
    const seriesLabel = stage.supportsSplitToggle
      ? `${stage.seriesCount}x${stage.shotsPerSeries} tiros (${stage.parTimeSec}s/série)`
      : `${stage.seriesCount} séries x ${stage.shotsPerSeries} tiros (2 por cor)`;
    const executionSummary = stage.supportsSplitToggle
      ? `${stage.totalShots} disparos a ${stage.distanceM} m (${seriesLabel}).`
      : `${stage.totalShots} disparos a ${stage.distanceM} m em ${stage.seriesCount} séries de ${stage.shotsPerSeries} tiros (2 por cor anunciada), até ${stage.parTimeSec}s/série.`;

    return {
      modeId: modeDef.id,
      modeLabel: modeDef.label,
      modeShortLabel: modeDef.shortLabel,
      isExam: true,
      stageId: stage.id,
      stageIndex: stageIdx,
      stageLabel: stage.label,
      stageShortLabel: stage.shortLabel,
      profile: stage.profile,
      targetLabel: stBriefing.targetLabel || getProfileLabel(stage.profile),
      distanceM: stage.distanceM,
      distanceLabel: `${stage.distanceM} m`,
      totalShots: stage.totalShots,
      seriesCount: stage.seriesCount,
      shotsPerSeries: stage.shotsPerSeries,
      parTimeSec: stage.parTimeSec,
      splitMode: stage.splitMode,
      supportsSplitToggle: !!stage.supportsSplitToggle,
      seriesLabel,
      timeLimitLabel: `${stage.parTimeSec}s / série`,
      maxPoints: stage.maxPoints,
      passPoints: stage.passPoints,
      passPct: stage.passPct,
      minGoalLabel: `>= ${stage.passPct}% (${stage.passPoints}/${stage.maxPoints} pts)`,
      reference: stBriefing.reference || 'Cartilha SAT/ANP · Treino Prático de Porte',
      readyPosition: stBriefing.readyPosition || 'Posição de retenção, dedo fora do gatilho até o sinal sonoro.',
      executionSummary,
      scoringRule: stBriefing.scoringRule || '',
      penalties: Array.isArray(stBriefing.penalties) ? stBriefing.penalties.slice() : [],
      triggerGuidance: stBriefing.triggerGuidance || CARTILHA_TRIGGER_GUIDANCE,
      malfunctionGuidance: stBriefing.malfunctionGuidance || '',
      safetyReminders: Array.isArray(stBriefing.safetyReminders) ? stBriefing.safetyReminders.slice() : CARTILHA_SAFETY_REMINDERS.slice(),
      colorblindMode: !!exam.colorblindMode,
      targetLocked,
      roundState: analyticsState.roundState
    };
  }

  function clearStartOverlayTimers() {
    const br = analyticsState.briefing;
    if (br.countdownTimerId) {
      if (typeof clearTimeout === 'function') clearTimeout(br.countdownTimerId);
      br.countdownTimerId = null;
    }
    if (br.goOverlayTimerId) {
      if (typeof clearTimeout === 'function') clearTimeout(br.goOverlayTimerId);
      br.goOverlayTimerId = null;
    }
  }

  function setStartOverlayPhase(phase, opts = {}) {
    const br = analyticsState.briefing;
    const nextPhase = phase || 'idle';
    if (nextPhase !== 'go' && br.goOverlayTimerId) {
      if (typeof clearTimeout === 'function') clearTimeout(br.goOverlayTimerId);
      br.goOverlayTimerId = null;
    }
    br.overlayPhase = nextPhase;
    br.countdownValue = nextPhase === 'countdown' && typeof opts.value === 'number'
      ? opts.value
      : 0;

    if (typeof document !== 'undefined') {
      const overlayEl = document.getElementById('exam-start-overlay');
      if (overlayEl) {
        overlayEl.classList.remove('phase-stabilizing', 'phase-countdown', 'phase-go', 'phase-series-pause');
        if (nextPhase === 'idle') {
          overlayEl.hidden = true;
        } else {
          overlayEl.hidden = false;
          const kickerEl = document.getElementById('exam-overlay-kicker');
          const mainEl = document.getElementById('exam-overlay-main');
          const subEl = document.getElementById('exam-overlay-sub');

          if (nextPhase === 'stabilizing') {
            overlayEl.classList.add('phase-stabilizing');
            if (kickerEl) kickerEl.textContent = opts.kicker || 'ESTABILIZANDO';
            if (mainEl) mainEl.textContent = opts.main || 'AGUARDE';
            if (subEl) subEl.textContent = opts.sub || 'Movimento detectado. Mantenha o aparelho imóvel para iniciar.';
          } else if (nextPhase === 'countdown') {
            overlayEl.classList.add('phase-countdown');
            if (kickerEl) kickerEl.textContent = opts.kicker || 'POSIÇÃO DE RETENÇÃO';
            if (mainEl) mainEl.textContent = opts.value !== undefined && opts.value !== null ? String(opts.value) : '3';
            if (subEl) subEl.textContent = opts.sub || 'Dedo fora do gatilho até o sinal sonoro';
          } else if (nextPhase === 'go') {
            overlayEl.classList.add('phase-go');
            if (kickerEl) kickerEl.textContent = opts.kicker || 'SINAL SONORO';
            if (mainEl) mainEl.textContent = opts.main || 'PISTA LIBERADA · ATIRE!';
            if (subEl) subEl.textContent = opts.sub || 'Execute os disparos dentro do limite da série';
          } else if (nextPhase === 'series_pause') {
            overlayEl.classList.add('phase-series-pause');
            if (kickerEl) kickerEl.textContent = opts.kicker || 'INTERVALO DE SÉRIE';
            if (mainEl) mainEl.textContent = opts.main || 'PRÓXIMA SÉRIE';
            if (subEl) subEl.textContent = opts.sub || 'Toque em START para iniciar a próxima série.';
          }
        }
      }
    }

    if (nextPhase === 'go' && typeof setTimeout === 'function') {
      const holdMs = Math.max(200, Number(opts.durationMs) || 700);
      br.goOverlayTimerId = setTimeout(() => {
        br.goOverlayTimerId = null;
        if (analyticsState.briefing.overlayPhase === 'go') {
          setStartOverlayPhase('idle');
        }
      }, holdMs);
    }

    if (typeof analyticsState.callbacks.onStartOverlayPhaseChange === 'function') {
      analyticsState.callbacks.onStartOverlayPhaseChange(nextPhase, opts);
    }
    return nextPhase;
  }

  function renderExamBriefingModal(data) {
    if (typeof document === 'undefined' || !data) return;
    const modalEl = document.getElementById('exam-briefing-modal');
    if (!modalEl) return;

    const setTxt = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    const fillList = (id, items, emptyFallback) => {
      const ul = document.getElementById(id);
      if (!ul) return;
      ul.innerHTML = '';
      const list = Array.isArray(items) && items.length > 0 ? items : (emptyFallback ? [emptyFallback] : []);
      list.forEach((msg) => {
        if (typeof document.createElement === 'function') {
          const li = document.createElement('li');
          li.textContent = String(msg);
          ul.appendChild(li);
        }
      });
    };

    setTxt('exam-briefing-title', data.isExam ? `${data.modeLabel} · ${data.stageLabel}` : data.modeLabel);
    setTxt('exam-briefing-subtitle', data.reference || 'Treino prático baseado na Cartilha SAT/ANP');

    const switcher = document.getElementById('briefing-mode-switcher');
    if (switcher && typeof switcher.querySelectorAll === 'function') {
      switcher.querySelectorAll('[data-briefing-mode]').forEach((btn) => {
        const isCurrent = btn.getAttribute('data-briefing-mode') === data.modeId;
        btn.classList.toggle('is-active', isCurrent);
        if (typeof btn.setAttribute === 'function') {
          btn.setAttribute('aria-pressed', String(isCurrent));
        }
      });
    }

    setTxt('briefing-stat-distance', data.distanceLabel || 'Livre');
    setTxt('briefing-stat-target', data.targetLabel || '-');
    setTxt('briefing-stat-shots', data.totalShots ? `${data.totalShots} tiros` : 'Livre');
    setTxt('briefing-stat-series', data.seriesLabel || '-');
    setTxt('briefing-stat-time', data.timeLimitLabel || 'Cronômetro livre');
    setTxt('briefing-stat-time-sub', data.isExam ? 'Início após sinal 3-2-1' : 'Sem tempo limite fixo');
    setTxt('briefing-stat-goal', data.minGoalLabel || '>= 60%');
    setTxt('briefing-stat-goal-sub', data.maxPoints ? `Corte: ${data.passPoints} de ${data.maxPoints} pts` : 'Referência técnica');

    setTxt('briefing-ready-text', data.readyPosition || '');
    setTxt('briefing-execution-text', data.executionSummary || '');
    setTxt('briefing-scoring-text', data.scoringRule || '');
    setTxt('briefing-trigger-text', data.triggerGuidance || '');
    fillList('briefing-penalties-list', data.penalties, 'Sem penalidades automáticas nesta etapa.');
    setTxt('briefing-malfunction-text', data.malfunctionGuidance || '');
    fillList('briefing-safety-list', data.safetyReminders, '');

    const readinessEl = document.getElementById('exam-briefing-readiness');
    const readinessText = document.getElementById('briefing-readiness-text');
    const btnGoCam = document.getElementById('btn-briefing-go-camera');
    const btnConfirm = document.getElementById('btn-briefing-confirm-start');
    const locked = !!data.targetLocked;

    if (readinessEl && readinessEl.classList) {
      readinessEl.classList.toggle('is-ready', locked);
      readinessEl.classList.toggle('is-not-ready', !locked);
    }
    if (readinessText) {
      readinessText.textContent = locked
        ? 'Alvo travado — pista pronta para contagem 3-2-1'
        : 'Alvo não travado — enquadre os 4 cantos na câmera antes de iniciar.';
    }
    if (btnGoCam) {
      btnGoCam.hidden = locked;
    }
    if (btnConfirm) {
      btnConfirm.disabled = !locked || analyticsState.roundState === 'running' || analyticsState.roundState === 'preparing';
      btnConfirm.textContent = analyticsState.exam.seriesPausedForPane
        ? 'Retomar Série (3-2-1)'
        : 'Confirmar e Iniciar (3-2-1)';
    }
  }

  function refreshExamBriefingModal() {
    if (!analyticsState.briefing.modalOpen) return null;
    const data = getStageBriefingData(analyticsState.briefing.modeId || analyticsState.exam.mode);
    renderExamBriefingModal(data);
    return data;
  }

  function openExamBriefingModal(options = {}) {
    const requestedMode = options && options.modeId && EXAM_MODES[options.modeId]
      ? options.modeId
      : analyticsState.exam.mode;

    if (options && options.applyMode === true && requestedMode !== analyticsState.exam.mode && analyticsState.roundState !== 'running') {
      setExamMode(requestedMode);
    }

    const data = getStageBriefingData(requestedMode, options ? options.stage : undefined);
    analyticsState.briefing.modalOpen = true;
    analyticsState.briefing.modeId = data.modeId;
    analyticsState.briefing.instructionsOnly = Boolean(options && options.instructionsOnly);

    if (typeof document !== 'undefined') {
      const modalEl = document.getElementById('exam-briefing-modal');
      if (modalEl) {
        renderExamBriefingModal(data);
        modalEl.hidden = false;
      }
    }

    if (typeof analyticsState.callbacks.onBriefingModalChange === 'function') {
      analyticsState.callbacks.onBriefingModalChange(true, data);
    }
    return data;
  }

  function closeExamBriefingModal() {
    analyticsState.briefing.modalOpen = false;
    analyticsState.briefing.instructionsOnly = false;
    if (typeof document !== 'undefined') {
      const modalEl = document.getElementById('exam-briefing-modal');
      if (modalEl) {
        modalEl.hidden = true;
      }
    }
    if (typeof analyticsState.callbacks.onBriefingModalChange === 'function') {
      analyticsState.callbacks.onBriefingModalChange(false, null);
    }
    return true;
  }

  function registerMalfunction(note = 'Incidente de tiro (pane de arma/munição)') {
    if (analyticsState.exam.disqualified) return null;
    const exam = analyticsState.exam;
    const stage = getCurrentExamStage();
    const fc = analyticsState.fourColors;
    const expectedSeriesShots = stage
      ? stage.shotsPerSeries
      : (fc.active ? 4 : 0);
    const firedInSeries = fc.active ? fc.shotInSeries : exam.seriesShotsCount;
    const missingShots = Math.max(0, expectedSeriesShots - firedInSeries);

    clearFourColorsTimers();
    clearExamTimers();
    clearStartOverlayTimers();
    if (analyticsState.prepareTimerId) {
      clearTimeout(analyticsState.prepareTimerId);
      analyticsState.prepareTimerId = null;
    }
    if (analyticsState.chronoRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(analyticsState.chronoRafId);
      analyticsState.chronoRafId = null;
    }

    if (analyticsState.roundState === 'running' && exam.seriesStartTimeMs > 0) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      exam.seriesElapsedAccumSec += Math.max(0, (now - exam.seriesStartTimeMs) / 1000);
      analyticsState.elapsedSeconds = exam.seriesElapsedAccumSec;
    }

    exam.seriesTimerActive = false;
    exam.overtimeTriggered = false;
    exam.postTimeWindowOpen = false;
    exam.seriesPausedForPane = true;
    exam.pendingReplayShots = missingShots;
    if (fc.active) {
      fc.lockedInput = true;
    }
    analyticsState.roundState = 'stopped';

    const entry = {
      timestamp: new Date().toISOString(),
      stageId: stage ? stage.id : getActiveProfile(),
      seriesIndex: fc.active ? fc.seriesIndex : exam.seriesIndex,
      shotsFired: firedInSeries,
      missingShots,
      note: String(note || 'Incidente de tiro (pane)').slice(0, 120)
    };
    exam.malfunctions.push(entry);

    setStartOverlayPhase('series_pause', {
      kicker: 'INCIDENTE DE TIRO (PANE)',
      main: 'PANE PAUSADA',
      sub: `Mantenha a arma ao alvo. Toque em START para repetir ${missingShots} tiro(s).`
    });
    updateFourColorsBannerUI();
    updateRoundKpisUI();
    updateAllCharts();
    return entry;
  }

  function eliminateForSafety(reason = 'Infração de segurança / Disparo acidental') {
    clearFourColorsTimers();
    clearExamTimers();
    clearStartOverlayTimers();
    if (analyticsState.prepareTimerId) {
      clearTimeout(analyticsState.prepareTimerId);
      analyticsState.prepareTimerId = null;
    }
    if (analyticsState.chronoRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(analyticsState.chronoRafId);
      analyticsState.chronoRafId = null;
    }
    setStartOverlayPhase('idle');

    const exam = analyticsState.exam;
    exam.seriesTimerActive = false;
    exam.postTimeWindowOpen = false;
    exam.seriesPausedForPane = false;
    exam.disqualified = true;
    exam.disqualificationReason = String(reason || 'Infração de segurança / Disparo acidental').slice(0, 160);
    exam.examStatus = 'ELIMINADO';
    analyticsState.roundState = 'stopped';
    resetFourColorsState(false);

    if (getCurrentExamStage()) {
      finalizeCurrentStage({ completed: true });
    } else {
      evaluateExamStatus();
    }
    if (analyticsState.currentShots.length > 0) {
      const snapshot = saveRoundSnapshot();
      sendRoundToBackend(snapshot);
    }

    updateRoundKpisUI();
    updateAllCharts();
    renderRoundsHistoryTable();
    return evaluateExamStatus();
  }

  function startFourColorsSeries(seriesIdx) {
    const fc = analyticsState.fourColors;
    if (!fc.active || seriesIdx >= fc.seriesPairs.length) return;
    fc.seriesIndex = seriesIdx;
    fc.shotInSeries = 0;
    analyticsState.exam.seriesIndex = seriesIdx;
    analyticsState.exam.seriesShotsCount = 0;
    const pair = fc.seriesPairs[seriesIdx];

    if (fc.skipAudioTimers) {
      fc.phase = 'shooting';
      fc.lockedInput = false;
      beginSeriesCountdown();
      updateFourColorsBannerUI();
      updateRoundKpisUI();
      return;
    }

    fc.phase = 'announcing';
    fc.lockedInput = true;
    analyticsState.exam.seriesTimerActive = false;
    analyticsState.exam.remainingSeconds = analyticsState.exam.parTimeSec;
    setStartOverlayPhase('countdown', {
      value: 'CORES',
      kicker: 'COMANDO DE VOZ',
      sub: 'Ouça as 2 cores anunciadas antes do sinal'
    });
    updateFourColorsBannerUI();
    updateRoundKpisUI();
    announceColorPTBR(pair[0]);

    const tId = setTimeout(() => {
      if (!fc.active || fc.seriesIndex !== seriesIdx) return;
      announceColorPTBR(pair[1]);
      fc.phase = 'shooting';
      fc.lockedInput = false;
      if (analyticsState.exam.parTimeSec > 0) {
        playStartTimerSound();
      }
      setStartOverlayPhase('go');
      beginSeriesCountdown();
      updateFourColorsBannerUI();
      updateRoundKpisUI();
    }, 900);
    fc.timers.push(tId);
  }

  function startFourColorsRoutine(seriesPairsOverride = null, skipAudioTimers = false) {
    clearFourColorsTimers();
    const fc = analyticsState.fourColors;
    fc.seriesPairs = Array.isArray(seriesPairsOverride) && seriesPairsOverride.length === 6
      ? seriesPairsOverride.map(p => [p[0], p[1]])
      : createFourColorsRoutine();
    fc.active = true;
    fc.seriesIndex = 0;
    fc.shotInSeries = 0;
    fc.shotNumber = 0;
    fc.skipAudioTimers = !!skipAudioTimers;
    startFourColorsSeries(0);
    return fc;
  }

  function applyFourColorsRoutineToShot(shotObj, evalRes, options = {}) {
    const fc = analyticsState.fourColors;
    const expectedColor = getCurrentFourColorsTarget();
    if (!expectedColor) return false;

    const meta = FOUR_COLORS_META[expectedColor];
    shotObj.expectedColor = expectedColor;
    shotObj.expectedColorNumber = meta ? meta.num : null;
    shotObj.hitColor = evalRes.hitColor || null;

    const isPostTime = !!(
      options.isPostTime ||
      shotObj.isPostTime ||
      (analyticsState.exam.overtimeTriggered && analyticsState.exam.postTimeWindowOpen)
    );

    if (isPostTime) {
      shotObj.routineOk = false;
      shotObj.actualZone = evalRes.zone;
      shotObj.zone = 'PÓS';
      shotObj.points = -EXAM_PENALTY_POINTS;
      shotObj.penaltyPoints = EXAM_PENALTY_POINTS;
      shotObj.penaltyReason = 'POS_TEMPO';
      shotObj.isPostTime = true;
      shotObj.color = ZONE_COLORS['PÓS'];
    } else if (evalRes.hitColor === expectedColor) {
      shotObj.routineOk = true;
      shotObj.penaltyPoints = 0;
      shotObj.penaltyReason = null;
    } else {
      shotObj.routineOk = false;
      if (evalRes.hitColor) {
        shotObj.actualZone = evalRes.zone;
        shotObj.zone = 'ERR';
        shotObj.points = -EXAM_PENALTY_POINTS;
        shotObj.penaltyPoints = EXAM_PENALTY_POINTS;
        shotObj.penaltyReason = 'COR_ERRADA';
        shotObj.color = ZONE_COLORS.ERR;
      } else {
        shotObj.zone = 'M';
        shotObj.points = 0;
        shotObj.penaltyPoints = 0;
        shotObj.penaltyReason = null;
        shotObj.color = ZONE_COLORS.M;
      }
    }

    fc.shotNumber += 1;
    fc.shotInSeries += 1;
    analyticsState.exam.seriesShotsCount = fc.shotInSeries;

    if (fc.shotInSeries >= 4) {
      clearExamTimers();
      if (analyticsState.exam.seriesTimerActive && analyticsState.exam.seriesStartTimeMs > 0) {
        const now = typeof options.nowMs === 'number'
          ? options.nowMs
          : (typeof performance !== 'undefined' ? performance.now() : Date.now());
        analyticsState.exam.seriesElapsedAccumSec += Math.max(0, (now - analyticsState.exam.seriesStartTimeMs) / 1000);
      }
      analyticsState.exam.seriesTimerActive = false;

      if (fc.seriesIndex < fc.seriesPairs.length - 1) {
        const nextIdx = fc.seriesIndex + 1;
        analyticsState.exam.seriesIndex = nextIdx;
        analyticsState.exam.seriesShotsCount = 0;
        analyticsState.exam.overtimeTriggered = false;
        analyticsState.exam.postTimeWindowOpen = false;
        analyticsState.exam.remainingSeconds = analyticsState.exam.parTimeSec;
        if (fc.skipAudioTimers) {
          startFourColorsSeries(nextIdx);
        } else {
          fc.phase = 'between_series';
          fc.lockedInput = true;
          setStartOverlayPhase('series_pause', {
            kicker: `SÉRIE ${nextIdx + 1}/6`,
            main: 'PRÓXIMA SÉRIE',
            sub: 'Aguarde o comando das próximas cores...'
          });
          updateFourColorsBannerUI();
          const tId = setTimeout(() => {
            if (fc.active) startFourColorsSeries(nextIdx);
          }, 500);
          fc.timers.push(tId);
        }
      } else {
        fc.phase = 'completed';
        fc.active = false;
        fc.lockedInput = false;
        updateFourColorsBannerUI();
        return true; // Sinaliza conclusao dos 24 disparos
      }
    } else {
      updateFourColorsBannerUI();
    }
    return false;
  }

  function updateFourColorsBannerUI() {
    if (typeof document === 'undefined') return;
    const banner = document.getElementById('four-colors-banner');
    if (!banner) return;

    const profile = getActiveProfile();
    if (profile !== 'CORES_360') {
      banner.hidden = true;
      return;
    }
    banner.hidden = false;

    const progressEl = document.getElementById('four-colors-progress');
    const seqEl = document.getElementById('four-colors-seq');
    const fc = analyticsState.fourColors;
    const colorblind = !!analyticsState.exam.colorblindMode;

    if (progressEl) {
      if (fc.phase === 'completed') {
        progressEl.textContent = 'CONCLUÍDO (24/24)';
      } else if (fc.active) {
        progressEl.textContent = `SÉRIE ${fc.seriesIndex + 1}/6 | TIRO ${Math.min(24, fc.shotNumber + 1)}/24`;
      } else {
        progressEl.textContent = 'PRONTO (0/24)';
      }
    }

    if (seqEl) {
      if (fc.phase === 'completed') {
        seqEl.textContent = 'Rotina 4 Cores finalizada (24 disparos). Clique em START para reiniciar.';
      } else if (analyticsState.roundState === 'preparing') {
        seqEl.textContent = analyticsState.waitingForStability
          ? 'Aguardando estabilização do aparelho para iniciar a fala das cores...'
          : 'Aparelho estabilizado. Iniciando comando de cores em instantes...';
      } else if (!fc.active || !fc.seriesPairs[fc.seriesIndex]) {
        seqEl.textContent = colorblind
          ? 'Modo Daltônico (1 a 4) ativo. Clique em START para sortear as 6 séries.'
          : 'Clique em START para sortear as 6 séries de cores.';
      } else {
        const pair = fc.seriesPairs[fc.seriesIndex];
        const m1 = FOUR_COLORS_META[pair[0]];
        const m2 = FOUR_COLORS_META[pair[1]];
        const label1 = colorblind ? `${m1.numLabel} (${m1.label})` : m1.label;
        const label2 = colorblind ? `${m2.numLabel} (${m2.label})` : m2.label;
        const isFirstActive = fc.shotInSeries < 2;
        const statusHint = fc.lockedInput ? 'AGUARDE ÁUDIO...' : 'DISPARO LIBERADO';
        seqEl.innerHTML =
          `<span>1º</span>` +
          `<span class="color-swatch-tag ${isFirstActive ? 'is-current' : ''}">` +
            `<span class="color-swatch-sq" style="background:${m1.hex};"></span>${label1} x2` +
          `</span>` +
          `<span>-&gt; 2º</span>` +
          `<span class="color-swatch-tag ${!isFirstActive ? 'is-current' : ''}">` +
            `<span class="color-swatch-sq" style="background:${m2.hex};"></span>${label2} x2` +
          `</span>` +
          `<span style="margin-left:auto;color:var(--text-muted);font-size:11px;">${statusHint}</span>`;
      }
    }
  }

  function clearStabilityWaitTimer() {
    if (analyticsState.stabilityWaitTimerId) {
      clearInterval(analyticsState.stabilityWaitTimerId);
      analyticsState.stabilityWaitTimerId = null;
    }
    analyticsState.waitingForStability = false;
  }

  function checkDeviceStabilized() {
    if (typeof analyticsState.callbacks.isDeviceStabilized === 'function') {
      return Boolean(analyticsState.callbacks.isDeviceStabilized());
    }
    return true;
  }

  function checkTargetLocked() {
    if (typeof analyticsState.callbacks.isTargetLocked === 'function') {
      return Boolean(analyticsState.callbacks.isTargetLocked());
    }
    if (typeof document !== 'undefined' && document.body && document.body.classList && typeof document.body.classList.contains === 'function') {
      return document.body.classList.contains('is-target-locked');
    }
    return false;
  }

  function startOrStopRound(options = {}) {
    if (analyticsState.exam.disqualified) {
      updateRoundKpisUI();
      return;
    }

    if (analyticsState.roundState === 'preparing') {
      clearStabilityWaitTimer();
      clearStartOverlayTimers();
      if (analyticsState.prepareTimerId) {
        clearTimeout(analyticsState.prepareTimerId);
        analyticsState.prepareTimerId = null;
      }
      analyticsState.roundState = 'idle';
      setStartOverlayPhase('idle');
      updateRoundKpisUI();
      return;
    }

    if (analyticsState.roundState === 'running') {
      stopCurrentRound();
      return;
    }

    if (typeof analyticsState.callbacks.onBeforeStartRecalibrate === 'function') {
      if (analyticsState.callbacks.onBeforeStartRecalibrate() === true) {
        return false;
      }
    }

    if (!checkTargetLocked()) {
      if (typeof analyticsState.callbacks.onStartBlockedNoTarget === 'function') {
        analyticsState.callbacks.onStartBlockedNoTarget('Trave o alvo antes de iniciar');
      } else {
        if (typeof document !== 'undefined') {
          const diag = document.getElementById('diagnostics-panel');
          if (diag) diag.textContent = 'Trave o alvo antes de iniciar';
        }
        if (typeof window !== 'undefined' && typeof window.switchTab === 'function') {
          window.switchTab('tab-camera');
        }
      }
      return false;
    }

    const useVisualCountdown = Boolean(options && options.visualCountdown);
    const exam = analyticsState.exam;
    const stage = getCurrentExamStage();
    const fc = analyticsState.fourColors;
    const resumingPane = !!exam.seriesPausedForPane;
    const continuingStageSeries = !!(
      stage &&
      !exam.stageResults[stage.id] &&
      analyticsState.currentShots.length > 0 &&
      (exam.seriesIndex > 0 || resumingPane) &&
      analyticsState.currentShots.length < stage.totalShots
    );

    if (!resumingPane && !continuingStageSeries) {
      // Limpa automaticamente todos os disparos anteriores (arquivando se houver rodada anterior pendente)
      if (analyticsState.currentShots.length > 0) {
        archiveAndPrepareNextRound(true);
      } else if (typeof analyticsState.callbacks.onClearShots === 'function') {
        analyticsState.callbacks.onClearShots();
      }
      if (stage) {
        exam.seriesIndex = 0;
        exam.seriesShotsCount = 0;
        exam.seriesElapsedAccumSec = 0;
      }
    }

    if (typeof window !== 'undefined' && window.ScreenKeepAwake && typeof window.ScreenKeepAwake.requestWakeLock === 'function') {
      window.ScreenKeepAwake.requestWakeLock();
    }

    analyticsState.roundState = 'preparing';
    if (!resumingPane && !continuingStageSeries) {
      analyticsState.elapsedSeconds = 0;
    }
    updateRoundKpisUI();

    const beginEffectiveRound = () => {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const activeProfile = getActiveProfile();
      const deferBeepForFourColors = activeProfile === 'CORES_360' && !fc.skipAudioTimers && !resumingPane;
      if (!deferBeepForFourColors) {
        playStartTimerSound();
        setStartOverlayPhase('go');
      }
      analyticsState.roundState = 'running';
      if (!resumingPane && !continuingStageSeries) {
        analyticsState.roundStartTimeMs = now;
        analyticsState.elapsedSeconds = 0;
      }
      if (typeof analyticsState.callbacks.onRoundStart === 'function') {
        analyticsState.callbacks.onRoundStart();
      }

      if (resumingPane) {
        exam.seriesPausedForPane = false;
        exam.pendingReplayShots = 0;
        if (fc.active) {
          fc.phase = 'shooting';
          fc.lockedInput = false;
          updateFourColorsBannerUI();
        }
        beginSeriesCountdown(now);
      } else if (activeProfile === 'CORES_360') {
        startFourColorsRoutine();
      } else {
        resetFourColorsState(false);
        beginSeriesCountdown(now);
      }
      updateRoundKpisUI();
      if (typeof requestAnimationFrame === 'function') {
        analyticsState.chronoRafId = requestAnimationFrame(tickChrono);
      }
    };

    const scheduleStartCountdown = () => {
      if (analyticsState.roundState !== 'preparing') return;
      clearStartOverlayTimers();
      if (typeof analyticsState.callbacks.onStabilityWaitChanged === 'function') {
        analyticsState.callbacks.onStabilityWaitChanged(false, 'preparing');
      }

      if (!useVisualCountdown) {
        setStartOverlayPhase('countdown', {
          value: 'ATENÇÃO',
          kicker: 'PREPARAR',
          sub: 'Aguarde o sinal sonoro de início'
        });
        const delayMs = 2000 + Math.random() * 1500;
        analyticsState.prepareTimerId = setTimeout(() => {
          analyticsState.prepareTimerId = null;
          if (analyticsState.roundState !== 'preparing') return;
          if (!checkDeviceStabilized()) {
            waitUntilDeviceStabilized();
            return;
          }
          beginEffectiveRound();
        }, delayMs);
        return;
      }

      const runStep = (step) => {
        if (analyticsState.roundState !== 'preparing') return;
        if (!checkDeviceStabilized()) {
          waitUntilDeviceStabilized();
          return;
        }
        setStartOverlayPhase('countdown', { value: step });
        playCountdownTickSound();

        if (step > 1) {
          analyticsState.briefing.countdownTimerId = setTimeout(() => {
            analyticsState.briefing.countdownTimerId = null;
            runStep(step - 1);
          }, 900);
        } else {
          const finalDelayMs = 600 + Math.random() * 400;
          analyticsState.prepareTimerId = setTimeout(() => {
            analyticsState.prepareTimerId = null;
            if (analyticsState.roundState !== 'preparing') return;
            if (!checkDeviceStabilized()) {
              waitUntilDeviceStabilized();
              return;
            }
            beginEffectiveRound();
          }, finalDelayMs);
        }
      };

      runStep(3);
    };

    const waitUntilDeviceStabilized = () => {
      clearStabilityWaitTimer();
      clearStartOverlayTimers();
      if (analyticsState.roundState !== 'preparing') return;
      if (checkDeviceStabilized()) {
        scheduleStartCountdown();
        return;
      }
      analyticsState.waitingForStability = true;
      setStartOverlayPhase('stabilizing');
      updateRoundKpisUI();
      if (typeof analyticsState.callbacks.onStabilityWaitChanged === 'function') {
        analyticsState.callbacks.onStabilityWaitChanged(true, 'preparing');
      }
      analyticsState.stabilityWaitTimerId = setInterval(() => {
        if (analyticsState.roundState !== 'preparing') {
          clearStabilityWaitTimer();
          return;
        }
        if (!checkDeviceStabilized()) return;
        clearStabilityWaitTimer();
        updateRoundKpisUI();
        scheduleStartCountdown();
      }, 100);
    };

    waitUntilDeviceStabilized();
  }

  function stopCurrentRound() {
    clearFourColorsTimers();
    clearExamTimers();
    clearStabilityWaitTimer();
    clearStartOverlayTimers();
    if (analyticsState.prepareTimerId) {
      clearTimeout(analyticsState.prepareTimerId);
      analyticsState.prepareTimerId = null;
    }
    if (analyticsState.chronoRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(analyticsState.chronoRafId);
      analyticsState.chronoRafId = null;
    }
    const wasPreparing = analyticsState.roundState === 'preparing';
    const exam = analyticsState.exam;
    if (analyticsState.roundState === 'running') {
      playStopTimerSound();
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (exam.seriesTimerActive && exam.seriesStartTimeMs > 0) {
        exam.seriesElapsedAccumSec += Math.max(0, (now - exam.seriesStartTimeMs) / 1000);
        analyticsState.elapsedSeconds = exam.seriesElapsedAccumSec;
      } else {
        analyticsState.elapsedSeconds = Math.max(0, (now - analyticsState.roundStartTimeMs) / 1000);
      }
    }
    exam.seriesTimerActive = false;
    exam.postTimeWindowOpen = false;
    analyticsState.roundState = wasPreparing ? 'idle' : 'stopped';
    setStartOverlayPhase('idle');
    resetFourColorsState(!wasPreparing);

    if (getCurrentExamStage() && analyticsState.currentShots.length > 0) {
      finalizeCurrentStage();
    }

    if (analyticsState.currentShots.length > 0) {
      const snapshot = saveRoundSnapshot();
      sendRoundToBackend(snapshot);
    }
    syncSessionShotsBodyState();
    updateRoundKpisUI();
    updateAllCharts();
    renderRoundsHistoryTable();
  }

  function _resolveSessionId() {
    if (typeof analyticsState.callbacks.getSessionId === 'function') {
      const extId = analyticsState.callbacks.getSessionId();
      if (extId) return String(extId);
    }
    if (!analyticsState.sessionId) {
      analyticsState.sessionId = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
        ? crypto.randomUUID()
        : `sess_${Date.now()}`;
    }
    return analyticsState.sessionId;
  }

  function _resolveUserIdentity() {
    if (typeof analyticsState.callbacks.getUserIdentity === 'function') {
      const ext = analyticsState.callbacks.getUserIdentity();
      if (ext && typeof ext === 'object') {
        const uid = String(ext.userId || ext.user_id || '').trim().slice(0, 64);
        const uname = String(ext.userName || ext.user_name || '').trim().slice(0, 80);
        if (uid || uname) {
          return {
            userId: uid || uname || 'local-shooter',
            userName: uname || uid || 'Atirador 1'
          };
        }
      }
    }
    return {
      userId: 'local-shooter',
      userName: 'Atirador 1'
    };
  }

  function buildSessionPayload(snapshot) {
    const baseSessionId = _resolveSessionId();
    const roundNum = Number(snapshot.roundNumber) || 1;
    const identity = _resolveUserIdentity();
    const exam = analyticsState.exam || {};
    const stage = getCurrentExamStage();
    const grossPts = typeof snapshot.grossPoints === 'number' ? snapshot.grossPoints : (Number(snapshot.points) || 0);
    const penPts = typeof snapshot.penaltyPoints === 'number' ? snapshot.penaltyPoints : 0;
    const netPts = typeof snapshot.netPoints === 'number' ? snapshot.netPoints : Math.max(0, grossPts - penPts);
    const maxPts = typeof snapshot.maxPoints === 'number'
      ? snapshot.maxPoints
      : (stage ? stage.maxPoints : ((snapshot.shotCount || (snapshot.shots || []).length) * ((snapshot.profile || getActiveProfile()) === 'OLIMPICO_360' ? 10 : 5)));

    return {
      session_id: `${baseSessionId}-r${roundNum}`,
      user_id: identity.userId,
      user_name: identity.userName,
      target: snapshot.profile || getActiveProfile(),
      examMode: snapshot.examMode || exam.mode || 'TREINO_LIVRE',
      stageId: snapshot.stageId !== undefined ? snapshot.stageId : (stage ? stage.id : null),
      examStatus: snapshot.examStatus || exam.examStatus || null,
      shots: (snapshot.shots || []).map((s) => {
        const item = {
          id: s.id,
          x: s.x,
          y: s.y,
          split: s.split,
          totalTime: s.totalTime,
          zone: s.zone,
          points: s.points
        };
        if (s.penaltyReason) item.penaltyReason = s.penaltyReason;
        if (s.expectedColor) item.expectedColor = s.expectedColor;
        return item;
      }),
      points: netPts,
      grossPoints: grossPts,
      penaltyPoints: penPts,
      netPoints: netPts,
      maxPoints: maxPts,
      hitFactor: snapshot.hitFactor,
      time: snapshot.time,
      accuracyPct: snapshot.accuracyPct,
      approved: typeof snapshot.approved === 'boolean' ? snapshot.approved : (snapshot.accuracyPct >= EXAM_PASS_THRESHOLD_PCT),
      disqualified: !!snapshot.disqualified,
      penaltiesDetail: {
        wrongColorCount: Number(snapshot.wrongColorCount) || 0,
        postTimeCount: Number(snapshot.postTimeCount) || 0,
        malfunctionsCount: Array.isArray(exam.malfunctions) ? exam.malfunctions.length : 0,
        disqualificationReason: exam.disqualificationReason || null
      },
      extremeSpread: snapshot.extremeSpread,
      meanRadius: snapshot.meanRadius,
      zoneCounts: snapshot.zoneCounts,
      roundNumber: roundNum
    };
  }

  function _utf8ByteLength(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str).length;
    }
    try {
      return unescape(encodeURIComponent(str)).length;
    } catch (_) {
      return str.length * 2;
    }
  }

  function sendRoundToBackend(snapshot) {
    if (!snapshot || !Array.isArray(snapshot.shots) || snapshot.shots.length === 0) return false;
    if (typeof fetch !== 'function') return false;
    if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') return false;

    const syncKey = `${snapshot.roundNumber}:${snapshot.shotCount}:${snapshot.time}:${snapshot.points}:${snapshot.examMode || ''}:${snapshot.stageId || ''}:${snapshot.disqualified ? 1 : 0}`;
    if (analyticsState.lastSyncedRoundKey === syncKey) return false;

    try {
      const payload = buildSessionPayload(snapshot);
      let body = JSON.stringify(payload);
      if (_utf8ByteLength(body) > 65536) {
        // Fallback compacto preservando sumário oficial sem estourar MAX_SESSION_PAYLOAD_BYTES
        const compactPayload = Object.assign({}, payload, {
          shots: payload.shots.slice(0, 120).map(({ id, zone, points, split, totalTime }) => ({
            id, zone, points, split, totalTime
          }))
        });
        body = JSON.stringify(compactPayload);
        if (_utf8ByteLength(body) > 65536) return false;
      }

      analyticsState.lastSyncedRoundKey = syncKey;
      const req = fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true
      });
      if (req && typeof req.then === 'function') {
        req.then((res) => {
          if (res && res.ok && typeof analyticsState.callbacks.onSessionSynced === 'function') {
            analyticsState.callbacks.onSessionSynced();
          }
        }).catch(() => {});
      } else if (req && typeof req.catch === 'function') {
        req.catch(() => {});
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function saveRoundSnapshot() {
    const summary = computeRoundSummary(analyticsState.currentShots, analyticsState.elapsedSeconds);
    const stage = getCurrentExamStage();
    const examEval = evaluateExamStatus();
    const snapshot = {
      roundNumber: analyticsState.roundNumber,
      profile: summary.profile,
      examMode: analyticsState.exam.mode,
      stageId: stage ? stage.id : null,
      stageLabel: stage ? stage.label : null,
      distanceM: stage ? stage.distanceM : null,
      points: summary.points,
      grossPoints: summary.grossPoints,
      penaltyPoints: summary.penaltyPoints,
      netPoints: summary.netPoints,
      maxPoints: summary.stageMaxPoints,
      time: summary.time,
      hitFactor: summary.hitFactor,
      accuracyPct: stage ? summary.stageAccuracyPct : summary.accuracyPct,
      avgPointsPerShot: summary.avgPointsPerShot,
      avgSplit: summary.avgSplit,
      colorCompliancePct: summary.colorCompliancePct,
      wrongColorCount: summary.wrongColorCount,
      postTimeCount: summary.postTimeCount,
      approved: summary.approved,
      disqualified: !!analyticsState.exam.disqualified,
      examStatus: examEval.status,
      shotCount: summary.shotCount,
      extremeSpread: summary.extremeSpread,
      meanRadius: summary.meanRadius,
      zoneCounts: summary.zoneCounts,
      shots: analyticsState.currentShots.map(s => ({ ...s }))
    };

    const existingIdx = analyticsState.roundsHistory.findIndex(r => r.roundNumber === snapshot.roundNumber);
    if (existingIdx >= 0) {
      analyticsState.roundsHistory[existingIdx] = snapshot;
    } else {
      analyticsState.roundsHistory.push(snapshot);
      if (analyticsState.roundsHistory.length > 50) {
        analyticsState.roundsHistory.shift();
      }
    }
    persistRounds();
    return snapshot;
  }

  function archiveAndPrepareNextRound(clearCanvasViaCallback = true) {
    clearExamTimers();
    clearStartOverlayTimers();
    if (analyticsState.chronoRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(analyticsState.chronoRafId);
      analyticsState.chronoRafId = null;
    }
    if (analyticsState.prepareTimerId) {
      clearTimeout(analyticsState.prepareTimerId);
      analyticsState.prepareTimerId = null;
    }
    setStartOverlayPhase('idle');

    // Mantem previousRound e roundsHistory em RAM durante a sessao ativa (limpos apenas no resetAllRounds)
    if (analyticsState.currentShots.length > 0) {
      const snapshot = saveRoundSnapshot();
      analyticsState.previousRound = snapshot;
      sendRoundToBackend(snapshot);
      analyticsState.roundNumber += 1;
    } else if (analyticsState.roundsHistory.length > 0 && !analyticsState.previousRound) {
      analyticsState.previousRound = analyticsState.roundsHistory[analyticsState.roundsHistory.length - 1];
    }

    analyticsState.roundState = 'idle';
    analyticsState.elapsedSeconds = 0;
    analyticsState.currentShots = [];
    analyticsState.exam.seriesIndex = 0;
    analyticsState.exam.seriesShotsCount = 0;
    analyticsState.exam.seriesElapsedAccumSec = 0;
    analyticsState.exam.seriesTimerActive = false;
    analyticsState.exam.overtimeTriggered = false;
    analyticsState.exam.postTimeWindowOpen = false;
    analyticsState.exam.seriesPausedForPane = false;
    analyticsState.exam.pendingReplayShots = 0;
    const stage = getCurrentExamStage();
    analyticsState.exam.remainingSeconds = stage ? stage.parTimeSec : null;
    resetFourColorsState(false);

    if (clearCanvasViaCallback && typeof analyticsState.callbacks.onClearShots === 'function') {
      analyticsState.callbacks.onClearShots();
    }

    persistRounds();
    syncSessionShotsBodyState();
    scheduleRoundKpisUpdate();
    updateAllCharts();
    renderRoundsHistoryTable();
  }

  function resetAllRounds() {
    clearExamTimers();
    clearStartOverlayTimers();
    if (analyticsState.chronoRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(analyticsState.chronoRafId);
      analyticsState.chronoRafId = null;
    }
    if (analyticsState.prepareTimerId) {
      clearTimeout(analyticsState.prepareTimerId);
      analyticsState.prepareTimerId = null;
    }
    setStartOverlayPhase('idle');
    analyticsState.roundState = 'idle';
    analyticsState.roundNumber = 1;
    analyticsState.elapsedSeconds = 0;
    analyticsState.currentShots = [];
    analyticsState.previousRound = null;
    analyticsState.roundsHistory = [];
    analyticsState.lastSyncedRoundKey = null;

    const exam = analyticsState.exam;
    exam.stageIndex = 0;
    exam.seriesIndex = 0;
    exam.seriesShotsCount = 0;
    exam.seriesStartTimeMs = 0;
    exam.seriesElapsedAccumSec = 0;
    exam.seriesTimerActive = false;
    exam.overtimeTriggered = false;
    exam.overtimeStartMs = 0;
    exam.postTimeWindowOpen = false;
    exam.seriesPausedForPane = false;
    exam.pendingReplayShots = 0;
    exam.disqualified = false;
    exam.disqualificationReason = null;
    exam.malfunctions = [];
    exam.stageResults = {};
    exam.examStatus = EXAM_MODES[exam.mode] && EXAM_MODES[exam.mode].isExam ? 'EM_ANDAMENTO' : 'TREINO';
    if (EXAM_MODES[exam.mode] && EXAM_MODES[exam.mode].isExam) {
      syncExamStageRuntimeDefaults();
    } else {
      exam.parTimeSec = null;
      exam.remainingSeconds = null;
    }

    resetFourColorsState(false);
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(ROUNDS_STORAGE_KEY);
    } catch (e) {}
    if (typeof analyticsState.callbacks.onClearShots === 'function') {
      analyticsState.callbacks.onClearShots();
    }
    atualizarBotaoStart(analyticsState.roundState);
    syncSessionShotsBodyState();
    scheduleRoundKpisUpdate();
    updateAllCharts();
    renderRoundsHistoryTable();
  }

  /**
   * Enriquece um disparo novo com zona, pontuação, penalidades e tempo acumulado de rodada/etapa.
   */
  function enrichAndRecordShot(shotObj, allCurrentShots, options = {}) {
    const now = typeof options.nowMs === 'number'
      ? options.nowMs
      : (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const exam = analyticsState.exam;

    if (exam.disqualified) {
      return null;
    }

    if (analyticsState.roundState === 'idle' || analyticsState.roundState === 'stopped') {
      const stageForAuto = getCurrentExamStage();
      const canAutoResumeNextSeries = !!(
        stageForAuto &&
        !exam.seriesPausedForPane &&
        !exam.stageResults[stageForAuto.id] &&
        exam.seriesShotsCount === 0 &&
        allCurrentShots.length <= stageForAuto.totalShots
      );
      // Inicia contagem livre automaticamente no primeiro tiro (ou próxima série em modo headless)
      if (allCurrentShots.length <= 1 || canAutoResumeNextSeries) {
        analyticsState.roundState = 'running';
        if (allCurrentShots.length <= 1) {
          analyticsState.roundStartTimeMs = now;
          analyticsState.elapsedSeconds = 0;
        }
        if (stageForAuto && !exam.seriesTimerActive) {
          beginSeriesCountdown(now);
        }
        if (typeof requestAnimationFrame === 'function') {
          analyticsState.chronoRafId = requestAnimationFrame(tickChrono);
        }
      }
    }

    if (exam.seriesTimerActive && exam.parTimeSec > 0) {
      checkParTimeExpiration(now);
    }

    const totalTime = exam.seriesTimerActive && exam.seriesStartTimeMs > 0
      ? Math.max(0.01, exam.seriesElapsedAccumSec + (now - exam.seriesStartTimeMs) / 1000)
      : (analyticsState.roundStartTimeMs > 0
        ? Math.max(0.01, (now - analyticsState.roundStartTimeMs) / 1000)
        : (allCurrentShots.length > 1
          ? (allCurrentShots[allCurrentShots.length - 2].totalTime || 0) + (Number(shotObj.split) || 0.25)
          : (Number(shotObj.split) || 0.01)));

    const evalRes = evaluateShotZone(shotObj.x, shotObj.y);
    const stage = getCurrentExamStage();
    shotObj.zone = evalRes.zone;
    shotObj.points = evalRes.points;
    shotObj.penaltyPoints = 0;
    shotObj.penaltyReason = null;
    shotObj.isPostTime = false;
    shotObj.distMm = evalRes.distMm;
    shotObj.color = evalRes.color;
    shotObj.totalTime = Number(totalTime.toFixed(2));
    shotObj.profile = evalRes.profile;
    shotObj.stageId = stage ? stage.id : null;
    shotObj.seriesIndex = analyticsState.fourColors.active
      ? analyticsState.fourColors.seriesIndex
      : (stage ? exam.seriesIndex : 0);

    let routineCompleted = false;
    let seriesStringCompleted = false;

    if (evalRes.profile === 'CORES_360' && analyticsState.fourColors.active) {
      routineCompleted = applyFourColorsRoutineToShot(shotObj, evalRes, { ...options, nowMs: now });
    } else if (stage && stage.profile === 'SILHUETA_360') {
      const isPostTime = !!(
        options.isPostTime ||
        shotObj.isPostTime ||
        (exam.overtimeTriggered && exam.postTimeWindowOpen)
      );
      if (isPostTime) {
        shotObj.actualZone = evalRes.zone;
        shotObj.zone = 'PÓS';
        shotObj.points = 0;
        shotObj.penaltyPoints = 0;
        shotObj.penaltyReason = 'POS_TEMPO';
        shotObj.isPostTime = true;
        shotObj.color = ZONE_COLORS['PÓS'];
      }
      exam.seriesShotsCount += 1;
      if (exam.seriesShotsCount >= stage.shotsPerSeries) {
        clearExamTimers();
        if (exam.seriesTimerActive && exam.seriesStartTimeMs > 0) {
          exam.seriesElapsedAccumSec += Math.max(0, (now - exam.seriesStartTimeMs) / 1000);
        }
        exam.seriesTimerActive = false;
        if (exam.seriesIndex < stage.seriesCount - 1) {
          exam.seriesIndex += 1;
          exam.seriesShotsCount = 0;
          exam.overtimeTriggered = false;
          exam.postTimeWindowOpen = false;
          exam.remainingSeconds = exam.parTimeSec;
          seriesStringCompleted = true;
        } else {
          routineCompleted = true;
        }
      }
    }

    analyticsState.currentShots = allCurrentShots;
    analyticsState.elapsedSeconds = Math.max(analyticsState.elapsedSeconds, shotObj.totalTime);

    atualizarBotaoStart(analyticsState.roundState);
    syncSessionShotsBodyState();
    scheduleRoundKpisUpdate();
    updateAllCharts();
    if (routineCompleted) {
      if (getCurrentExamStage()) {
        finalizeCurrentStage({ completed: true });
      }
      if (analyticsState.roundState === 'running') {
        stopCurrentRound();
      }
    } else if (seriesStringCompleted && analyticsState.roundState === 'running') {
      stopCurrentSeriesOnly();
    }
    return shotObj;
  }

  function removeLastShots(count = 1) {
    const removeCount = Math.max(0, Math.floor(Number(count) || 0));
    if (removeCount === 0 || analyticsState.currentShots.length === 0) {
      return [];
    }
    const actualRemove = Math.min(removeCount, analyticsState.currentShots.length);
    const removed = analyticsState.currentShots.splice(
      analyticsState.currentShots.length - actualRemove,
      actualRemove
    );
    if (analyticsState.fourColors.active) {
      analyticsState.fourColors.shotNumber = Math.max(0, analyticsState.fourColors.shotNumber - actualRemove);
      analyticsState.fourColors.shotInSeries = Math.max(0, analyticsState.fourColors.shotInSeries - actualRemove);
    }
    analyticsState.exam.seriesShotsCount = Math.max(0, analyticsState.exam.seriesShotsCount - actualRemove);
    syncSessionShotsBodyState();
    scheduleRoundKpisUpdate();
    updateAllCharts();
    return removed;
  }

  function syncShotsFromApp(shots) {
    analyticsState.currentShots = (shots || []).map((s, idx) => {
      if (!s.zone || typeof s.points !== 'number') {
        const res = evaluateShotZone(s.x, s.y);
        s.zone = res.zone;
        s.points = res.points;
        s.distMm = res.distMm;
        s.color = res.color;
      }
      if (typeof s.totalTime !== 'number') {
        const prevT = idx > 0 ? (shots[idx - 1].totalTime || 0) : 0;
        s.totalTime = Number((prevT + (Number(s.split) || 0.3)).toFixed(2));
      }
      return s;
    });
    syncSessionShotsBodyState();
    scheduleRoundKpisUpdate();
    updateAllCharts();
    renderRoundsHistoryTable();
  }

  function persistRounds() {
    // Dados 100% volateis em RAM: garante remocao de qualquer registro persistido
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(ROUNDS_STORAGE_KEY);
      }
    } catch (e) {}
  }

  function loadPersistedRounds() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(ROUNDS_STORAGE_KEY);
      }
    } catch (e) {}
  }

  // ==================== APACHE ECHARTS ENGINE ====================

  function getChartPalette() {
    const isDark = typeof document !== 'undefined' && document.body.classList.contains('dark-mode');
    return isDark ? {
      isDark: true,
      bg: '#171821',
      cardBg: '#21222D',
      surface: '#1D1E26',
      track: '#2B2B36',
      text: '#E8E8E8',
      textStrong: '#FFFFFF',
      muted: '#87888C',
      border: '#2C2D33',
      borderStrong: '#4D4D59',
      splitLine: 'rgba(255, 255, 255, 0.06)',
      accent: '#A9DFD8',
      accentHover: '#73CABE',
      amber: '#FCB859',
      cyan: '#56C6F6',
      coral: '#F66B79',
      neutralSeries: '#6D6D7A',
      neutralSoft: '#4D4D59',
      impactText: '#171821'
    } : {
      isDark: false,
      bg: '#FFFFFF',
      cardBg: '#FFFFFF',
      surface: '#EFEFF6',
      track: '#E2E3EE',
      text: '#2B2B36',
      textStrong: '#171821',
      muted: '#6D6D7A',
      border: '#E4E5EF',
      borderStrong: '#CAC9D7',
      splitLine: 'rgba(23, 24, 33, 0.08)',
      accent: '#008572',
      accentHover: '#007662',
      amber: '#D97706',
      cyan: '#0284C7',
      coral: '#E11D48',
      neutralSeries: '#6D6D7A',
      neutralSoft: '#CAC9D7',
      impactText: '#FFFFFF'
    };
  }

  function makeEllipsePoints(cx, cy, rx, ry, steps = 48) {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      pts.push([Number((cx + Math.cos(a) * rx).toFixed(1)), Number((cy + Math.sin(a) * ry).toFixed(1))]);
    }
    return pts;
  }

  function makeCirclePoints(cx, cy, r, steps = 48) {
    return makeEllipsePoints(cx, cy, r, r, steps);
  }

  function buildTargetMapOption(shots, palette) {
    const profile = getActiveProfile();
    const area = analyticsState.recognizedArea;
    const center = (area && area.profile === profile) ? area.center : getDefaultCenter(profile);
    const shapes = getCanonicalTargetShapes(profile, center, area, palette);
    const guideSeries = shapes.map((s) => {
      const pts = s.kind === 'ellipse'
        ? makeEllipsePoints(s.cx, s.cy, s.rx, s.ry)
        : s.pts.slice();
      if (pts.length > 0 && (pts[0][0] !== pts[pts.length - 1][0] || pts[0][1] !== pts[pts.length - 1][1])) {
        pts.push(pts[0]);
      }
      return {
        name: s.name,
        type: 'line',
        data: pts,
        symbol: 'none',
        silent: true,
        animation: false,
        lineStyle: { color: s.color, width: s.width, type: s.dash || 'solid' }
      };
    });

    const shotPoints = (shots || []).map((s, idx) => {
      const isPenalty = s.zone === 'ERR' || s.zone === 'PÓS' || s.zone === 'POS';
      const dotColor = isPenalty
        ? (ZONE_COLORS[s.zone] || palette.coral)
        : (profile === 'CORES_360' ? (ZONE_COLORS[s.zone] || palette.accent) : palette.accent);
      return {
        name: `#${idx + 1} (${s.zone || '?'})`,
        value: [Number(s.x.toFixed(1)), Number(s.y.toFixed(1))],
        shotNum: idx + 1,
        zone: s.zone || '-',
        pts: typeof s.points === 'number' ? s.points : 0,
        penaltyReason: s.penaltyReason || null,
        expectedColor: s.expectedColor || null,
        split: Number(s.split) || 0,
        distMm: s.distMm || 0,
        itemStyle: {
          color: dotColor,
          borderColor: palette.bg,
          borderWidth: 1.5
        }
      };
    });

    const colorblindSeries = [];
    if (profile === 'CORES_360' && analyticsState.exam.colorblindMode) {
      colorblindSeries.push({
        name: 'Daltônico',
        type: 'scatter',
        silent: true,
        symbolSize: 28,
        data: CORES_360_QUADRANTS.map(q => ({
          value: [q.cx, q.cy],
          numLabel: FOUR_COLORS_META[q.code] ? FOUR_COLORS_META[q.code].numLabel : '',
          itemStyle: { color: palette.bg, borderColor: q.hex, borderWidth: 1.5, opacity: 0.85 }
        })),
        label: {
          show: true,
          position: 'inside',
          formatter: (p) => p.data.numLabel || '',
          color: palette.textStrong,
          fontSize: 13,
          fontWeight: 700
        }
      });
    }

    const mpiData = [];
    if (shots && shots.length >= 2) {
      let cx = 0, cy = 0;
      shots.forEach(s => { cx += s.x; cy += s.y; });
      mpiData.push([Number((cx / shots.length).toFixed(1)), Number((cy / shots.length).toFixed(1))]);
    }

    return {
      animation: false,
      backgroundColor: 'transparent',
      grid: { left: '3%', right: '3%', top: '3%', bottom: '3%', containLabel: false },
      tooltip: {
        trigger: 'item',
        backgroundColor: palette.bg,
        borderColor: palette.border,
        borderWidth: 1,
        borderRadius: 6,
        textStyle: { color: palette.textStrong, fontFamily: CHART_FONT, fontSize: 12 },
        formatter: (params) => {
          if (params.seriesName === 'MPI') {
            return '<strong>MPI (Centro Médio)</strong>';
          }
          if (params.data && params.data.shotNum) {
            const d = params.data;
            const penTxt = d.penaltyReason === 'POS_TEMPO'
              ? ' | PÓS-TEMPO'
              : (d.penaltyReason === 'COR_ERRADA' ? ' | COR ERRADA' : '');
            return `<strong>Tiro #${d.shotNum}</strong> | Zona <strong>${d.zone}</strong>${penTxt}<br/>Pontos: ${d.pts} | Split: ${d.split.toFixed(2)}s<br/>Desvio: ${d.distMm} mm`;
          }
          return '';
        }
      },
      xAxis: {
        type: 'value',
        min: 0,
        max: TARGET_W,
        axisLine: { lineStyle: { color: palette.splitLine } },
        splitLine: { lineStyle: { color: palette.splitLine, type: 'solid' } },
        axisLabel: { show: false },
        axisTick: { show: false }
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: TARGET_H,
        inverse: true,
        axisLine: { lineStyle: { color: palette.splitLine } },
        splitLine: { lineStyle: { color: palette.splitLine, type: 'solid' } },
        axisLabel: { show: false },
        axisTick: { show: false }
      },
      series: [
        ...guideSeries,
        ...colorblindSeries,
        {
          name: 'Impactos',
          type: 'scatter',
          data: shotPoints,
          symbolSize: 14,
          label: {
            show: true,
            position: 'inside',
            formatter: (p) => String(p.data.shotNum),
            color: profile === 'CORES_360' ? '#171821' : palette.impactText,
            fontSize: 9,
            fontWeight: 700
          }
        },
        {
          name: 'MPI',
          type: 'scatter',
          data: mpiData,
          symbol: 'diamond',
          symbolSize: 12,
          itemStyle: { color: palette.amber, borderColor: palette.bg, borderWidth: 1.5 }
        }
      ]
    };
  }

  // Medidor de Aproveitamento (%) 0..100 com corte oficial 60% (arco flat Nickelfox)
  function buildHfGaugeOption(summary, palette) {
    const stage = getCurrentExamStage();
    const rawPct = stage ? (summary.stageAccuracyPct || 0) : (summary.accuracyPct || 0);
    const pctVal = Number(Math.min(100, Math.max(0, rawPct)).toFixed(1));
    const hasShots = (summary && summary.shotCount > 0);
    const passColor = palette.isDark ? '#6FC666' : '#008572';
    const barColor = !hasShots ? palette.accent : (pctVal >= EXAM_PASS_THRESHOLD_PCT ? passColor : palette.coral);
    return {
      animation: true,
      animationDurationUpdate: 220,
      backgroundColor: 'transparent',
      series: [{
        type: 'gauge',
        startAngle: 180,
        endAngle: 0,
        center: ['50%', '78%'],
        radius: '112%',
        min: 0,
        max: 100,
        itemStyle: {
          color: barColor,
          borderWidth: 0
        },
        progress: {
          show: true,
          roundCap: false,
          width: 24
        },
        pointer: {
          show: false
        },
        axisLine: {
          roundCap: false,
          lineStyle: {
            width: 24,
            color: [[0.592, palette.track], [0.608, palette.amber], [1, palette.track]]
          }
        },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        title: { show: false },
        detail: {
          valueAnimation: false,
          formatter: () => `${pctVal.toFixed(1)}%\nCORTE 60%`,
          color: palette.textStrong,
          fontSize: 22,
          fontWeight: 700,
          lineHeight: 24,
          offsetCenter: [0, '-4%'],
          fontFamily: CHART_FONT
        },
        data: [{ value: pctVal }]
      }]
    };
  }

  // Barras de Impactos e Penalidades (inclui ERR e PÓS em coral #F66B79)
  function buildZonesBarOption(summary, palette) {
    const profile = summary.profile || getActiveProfile();
    const zc = summary.zoneCounts || {};
    const posCount = (zc['PÓS'] || 0) + (zc.POS || 0);
    let categories;
    let values;
    let colors;

    if (profile === 'IPSC' || profile === 'IDPA') {
      categories = ['A', 'C', 'D', 'M'];
      values = [zc.A || 0, zc.C || 0, zc.D || 0, zc.M || 0];
      colors = [palette.accent, palette.cyan, palette.neutralSeries, palette.coral];
    } else if (profile === 'OLIMPICO_360') {
      categories = ['X/10', '9', '8', '7', '6', '5', '4', '3', '2', '1', 'M'];
      values = [
        (zc.X || 0) + (zc['10'] || 0),
        zc['9'] || 0, zc['8'] || 0, zc['7'] || 0, zc['6'] || 0,
        zc['5'] || 0, zc['4'] || 0, zc['3'] || 0, zc['2'] || 0, zc['1'] || 0,
        zc.M || 0
      ];
      colors = [
        palette.accent,
        palette.cyan, palette.cyan,
        palette.neutralSeries, palette.neutralSeries, palette.neutralSeries,
        palette.neutralSoft, palette.neutralSoft, palette.neutralSoft, palette.neutralSoft,
        palette.coral
      ];
    } else if (profile === 'CORES_360') {
      categories = ['Y5', 'Y4', 'Y3', 'G5', 'G4', 'G3', 'R5', 'R4', 'R3', 'B5', 'B4', 'B3', 'ERR', 'PÓS', 'M'];
      values = categories.map(k => (k === 'PÓS' ? posCount : (zc[k] || 0)));
      colors = categories.map(k => ZONE_COLORS[k] || palette.neutralSeries);
    } else if (profile === 'SILHUETA_360') {
      categories = ['C5', 'C4', 'C3', 'T5', 'T4', 'T3', 'T2', 'T1', 'PÓS', 'M'];
      values = categories.map(k => (k === 'PÓS' ? posCount : (zc[k] || 0)));
      colors = categories.map(k => {
        if (k === 'C5' || k === 'T5') return palette.accent;
        if (k === 'C4' || k === 'T4') return palette.cyan;
        if (k === 'M' || k === 'PÓS') return palette.coral;
        return palette.neutralSeries;
      });
    } else {
      categories = ['X/10', '9', '8', '7', '6', '5', 'M'];
      values = [(zc.X || 0) + (zc['10'] || 0), zc['9'] || 0, zc['8'] || 0, zc['7'] || 0, zc['6'] || 0, zc['5'] || 0, zc.M || 0];
      colors = [palette.accent, palette.cyan, palette.cyan, palette.neutralSeries, palette.neutralSoft, palette.borderStrong, palette.coral];
    }

    return {
      animationDurationUpdate: 220,
      backgroundColor: 'transparent',
      grid: { left: 26, right: 10, top: 24, bottom: 26 },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: palette.bg,
        borderColor: palette.border,
        borderWidth: 1,
        borderRadius: 6,
        textStyle: { color: palette.textStrong, fontFamily: CHART_FONT, fontSize: 12 }
      },
      xAxis: {
        type: 'category',
        data: categories,
        axisLine: { show: true, lineStyle: { color: palette.splitLine, width: 1 } },
        axisTick: { show: false },
        axisLabel: { color: palette.muted, fontWeight: 600, fontSize: 10, fontFamily: CHART_FONT }
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: palette.splitLine, width: 1 } },
        axisLabel: { color: palette.muted, fontSize: 11, fontFamily: CHART_FONT }
      },
      series: [{
        type: 'bar',
        barMaxWidth: 22,
        showBackground: true,
        backgroundStyle: { color: palette.track, borderRadius: 6 },
        data: values.map((v, i) => ({
          value: v,
          itemStyle: { color: colors[i], borderRadius: 6 }
        })),
        label: {
          show: true,
          position: 'top',
          color: palette.textStrong,
          fontWeight: 600,
          fontSize: 11,
          fontFamily: CHART_FONT
        }
      }]
    };
  }

  function normalizeRadarVector(summary) {
    if (!summary || summary.shotCount === 0) return [0, 0, 0, 0, 0];
    const acc = typeof summary.stageAccuracyPct === 'number' && summary.stageMaxPoints > 0 && analyticsState.exam.mode !== 'TREINO_LIVRE'
      ? summary.stageAccuracyPct
      : (summary.accuracyPct || 0);
    const zc = summary.zoneCounts || {};
    const topCount = (zc.X || 0) + (zc['10'] || 0) + (zc.C5 || 0) + (zc.T5 || 0) +
      (zc.Y5 || 0) + (zc.G5 || 0) + (zc.R5 || 0) + (zc.B5 || 0) + (zc.A || 0);
    const highZonePct = Math.min(100, (topCount / summary.shotCount) * 100);
    const penShots = (summary.wrongColorCount || 0) + (summary.postTimeCount || 0);
    const compliancePct = Math.max(0, Math.min(100, ((summary.shotCount - penShots) / summary.shotCount) * 100));
    const stage = getCurrentExamStage();
    const parLimit = stage && stage.parTimeSec ? stage.parTimeSec * stage.seriesCount : 0;
    const timeControlPct = parLimit > 0
      ? Math.max(0, Math.min(100, 100 - ((summary.postTimeCount || 0) * 15) - Math.max(0, ((summary.time - parLimit) / parLimit) * 100)))
      : (summary.postTimeCount > 0 ? Math.max(0, 100 - summary.postTimeCount * 15) : 90);
    const avgSplit = summary.avgSplit > 0 ? summary.avgSplit : (summary.time > 0 ? summary.time / summary.shotCount : 0);
    const cadencePct = avgSplit > 0 ? Math.max(0, Math.min(100, 100 - ((avgSplit - 0.35) / 2.2) * 100)) : 60;
    return [
      Number(acc.toFixed(1)),
      Number(highZonePct.toFixed(1)),
      Number(compliancePct.toFixed(1)),
      Number(timeControlPct.toFixed(1)),
      Number(cadencePct.toFixed(1))
    ];
  }

  // Radar de Desempenho (Aproveitamento, Zonas Altas, Conformidade, Tempo, Cadência)
  function buildRadarOption(curSummary, prevSummary, palette) {
    const curVec = normalizeRadarVector(curSummary);
    const prevVec = normalizeRadarVector(prevSummary);

    return {
      animation: false,
      backgroundColor: 'transparent',
      legend: {
        data: ['Atual', 'Anterior'],
        bottom: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: palette.muted, fontSize: 11, fontWeight: 600, fontFamily: CHART_FONT }
      },
      tooltip: {
        trigger: 'item',
        backgroundColor: palette.bg,
        borderColor: palette.border,
        borderWidth: 1,
        borderRadius: 6,
        textStyle: { color: palette.textStrong, fontFamily: CHART_FONT, fontSize: 12 }
      },
      radar: {
        center: ['50%', '46%'],
        radius: '64%',
        indicator: [
          { name: 'Aproveit.', max: 100 },
          { name: 'Zonas Altas', max: 100 },
          { name: 'Conformidade', max: 100 },
          { name: 'Tempo', max: 100 },
          { name: 'Cadência', max: 100 }
        ],
        axisName: { color: palette.muted, fontWeight: 600, fontSize: 11, fontFamily: CHART_FONT },
        splitLine: { lineStyle: { color: palette.splitLine } },
        splitArea: { areaStyle: { color: ['transparent', palette.surface] } },
        axisLine: { lineStyle: { color: palette.splitLine } }
      },
      series: [{
        type: 'radar',
        data: [
          {
            value: curVec,
            name: 'Atual',
            symbol: 'circle',
            symbolSize: 5,
            lineStyle: { color: palette.accent, width: 2 },
            itemStyle: { color: palette.accent },
            areaStyle: { color: palette.accent, opacity: 0.16 }
          },
          {
            value: prevVec,
            name: 'Anterior',
            symbol: 'circle',
            symbolSize: 5,
            lineStyle: { color: palette.amber, width: 2, type: 'dashed' },
            itemStyle: { color: palette.amber },
            areaStyle: { color: palette.amber, opacity: 0.10 }
          }
        ]
      }]
    };
  }

  // Evolução por Etapa / Série (% Aproveitamento vs. Corte 60% e Tempo utilizado)
  function buildEvolutionOption(history, curSummary, palette) {
    const list = (history || []).slice();
    const curStage = getCurrentExamStage();
    if (curSummary && curSummary.shotCount > 0) {
      const hasCur = list.some(r => r.roundNumber === analyticsState.roundNumber);
      if (!hasCur) {
        list.push({
          roundNumber: analyticsState.roundNumber,
          stageLabel: curStage ? curStage.shortLabel : null,
          accuracyPct: curStage ? curSummary.stageAccuracyPct : curSummary.accuracyPct,
          time: curSummary.time,
          points: curSummary.points
        });
      }
    }

    const labels = list.map(r => r.stageLabel ? r.stageLabel : `R${r.roundNumber}`);
    const pctData = list.map(r => Number((r.accuracyPct || 0).toFixed(1)));
    const timeData = list.map(r => Number((r.time || 0).toFixed(2)));

    return {
      animationDurationUpdate: 220,
      backgroundColor: 'transparent',
      legend: {
        data: ['Aproveitamento (%)', 'Tempo (s)'],
        top: 0,
        textStyle: { color: palette.muted, fontSize: 11, fontWeight: 600, fontFamily: CHART_FONT }
      },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'line', lineStyle: { color: palette.amber } },
        backgroundColor: palette.bg,
        borderColor: palette.border,
        borderWidth: 1,
        borderRadius: 6,
        textStyle: { color: palette.textStrong, fontFamily: CHART_FONT, fontSize: 12 }
      },
      grid: { left: 38, right: 36, top: 34, bottom: 26 },
      xAxis: {
        type: 'category',
        data: labels.length > 0 ? labels : ['R1'],
        axisLine: { lineStyle: { color: palette.splitLine, width: 1 } },
        axisTick: { show: false },
        axisLabel: { color: palette.muted, fontWeight: 600, fontSize: 11, fontFamily: CHART_FONT }
      },
      yAxis: [
        {
          type: 'value',
          name: '%',
          min: 0,
          max: 100,
          nameTextStyle: { color: palette.accent, fontSize: 10, fontWeight: 600 },
          splitLine: { lineStyle: { color: palette.splitLine } },
          axisLabel: { color: palette.muted, fontSize: 11 }
        },
        {
          type: 'value',
          name: 's',
          min: 0,
          nameTextStyle: { color: palette.amber, fontSize: 10, fontWeight: 600 },
          splitLine: { show: false },
          axisLabel: { color: palette.muted, fontSize: 11 }
        }
      ],
      series: [
        {
          name: 'Tempo (s)',
          type: 'bar',
          yAxisIndex: 1,
          barMaxWidth: 20,
          data: timeData.length > 0 ? timeData : [0],
          itemStyle: { color: palette.track, borderColor: palette.amber, borderWidth: 1, borderRadius: 6 }
        },
        {
          name: 'Aproveitamento (%)',
          type: 'line',
          smooth: false,
          symbol: 'circle',
          symbolSize: 5,
          data: pctData.length > 0 ? pctData : [0],
          lineStyle: { color: palette.accent, width: 2 },
          itemStyle: { color: palette.accent },
          areaStyle: { color: palette.accent, opacity: 0.12 },
          markLine: {
            symbol: 'none',
            silent: true,
            label: {
              show: true,
              position: 'insideEndTop',
              formatter: 'Corte 60%',
              color: palette.coral,
              fontSize: 10,
              fontWeight: 600,
              fontFamily: CHART_FONT
            },
            lineStyle: { color: palette.coral, type: 'dashed', width: 1.5 },
            data: [{ yAxis: EXAM_PASS_THRESHOLD_PCT }]
          }
        }
      ]
    };
  }

  function buildSplitsTimelineOption(shots, palette) {
    const list = Array.isArray(shots) ? shots : [];
    const labels = list.map((_, idx) => `T${idx + 1}`);
    const splits = list.map((s) => {
      const val = Number(s && s.split);
      return Number.isFinite(val) && val >= 0 ? Number(val.toFixed(2)) : 0;
    });
    const splitItems = list.map((s, idx) => {
      const isPen = s && (s.zone === 'ERR' || s.zone === 'PÓS' || s.zone === 'POS');
      return {
        value: splits[idx],
        itemStyle: { color: isPen ? palette.coral : palette.accent, borderRadius: [6, 6, 0, 0] }
      };
    });
    const validSplits = splits.filter((v) => v > 0);
    const avgSplit = validSplits.length > 0
      ? Number((validSplits.reduce((acc, v) => acc + v, 0) / validSplits.length).toFixed(2))
      : 0;

    return {
      animationDurationUpdate: 220,
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(169, 223, 216, 0.08)' } },
        backgroundColor: palette.bg,
        borderColor: palette.border,
        borderWidth: 1,
        borderRadius: 6,
        textStyle: { color: palette.textStrong, fontFamily: CHART_FONT, fontSize: 12 },
        formatter: (params) => {
          const item = Array.isArray(params) ? params[0] : params;
          if (!item) return '';
          return `${item.name}: <strong>${Number(item.value || 0).toFixed(2)}s</strong>`;
        }
      },
      grid: { left: 42, right: 20, top: 28, bottom: 26 },
      xAxis: {
        type: 'category',
        data: labels.length > 0 ? labels : ['T1'],
        axisLine: { lineStyle: { color: palette.splitLine, width: 1 } },
        axisTick: { show: false },
        axisLabel: { color: palette.muted, fontWeight: 600, fontSize: 11, fontFamily: CHART_FONT }
      },
      yAxis: {
        type: 'value',
        name: 's',
        min: 0,
        nameTextStyle: { color: palette.muted, fontSize: 10, fontWeight: 600 },
        splitLine: { lineStyle: { color: palette.splitLine } },
        axisLabel: { color: palette.muted, fontSize: 11 }
      },
      series: [
        {
          name: 'Split (s)',
          type: 'bar',
          barMaxWidth: 24,
          data: splitItems.length > 0 ? splitItems : [0],
          markLine: avgSplit > 0 ? {
            symbol: 'none',
            label: {
              show: true,
              position: 'insideEndTop',
              formatter: `Média ${avgSplit.toFixed(2)}s`,
              color: palette.amber,
              fontSize: 10,
              fontWeight: 600,
              fontFamily: CHART_FONT
            },
            lineStyle: { color: palette.amber, type: 'dashed', width: 1.5 },
            data: [{ yAxis: avgSplit }]
          } : undefined
        }
      ]
    };
  }

  function isStatsTabVisible() {
    if (typeof document === 'undefined') return false;
    const statsPanel = document.getElementById('panel-stats');
    if (!statsPanel) return true;
    const cls = statsPanel.classList;
    if (cls && typeof cls.contains === 'function') {
      if (cls.contains('is-hidden-module')) return false;
      if (!cls.contains('active-tab')) {
        return typeof document.querySelector === 'function' ? !document.querySelector('.tab-card.active-tab') : true;
      }
    }
    return true;
  }

  function ensureChartInstance(key, elementId) {
    if (typeof document === 'undefined' || typeof echarts === 'undefined') return null;
    const el = document.getElementById(elementId);
    if (!el || el.clientWidth === 0 || el.clientHeight === 0) return null;
    if (!analyticsState.charts[key] || analyticsState.charts[key].isDisposed()) {
      analyticsState.charts[key] = echarts.init(el, null, { renderer: 'canvas' });
    }
    return analyticsState.charts[key];
  }

  function updateAllCharts() {
    updateStatsPanelUI();
    if (typeof document === 'undefined' || typeof echarts === 'undefined') return;
    if (!isStatsTabVisible()) return;
    const palette = getChartPalette();
    const curSummary = computeRoundSummary(analyticsState.currentShots, analyticsState.elapsedSeconds);
    const prevSummary = analyticsState.previousRound || null;

    const cMap = ensureChartInstance('targetMap', 'chart-target-map');
    if (cMap) cMap.setOption(buildTargetMapOption(analyticsState.currentShots, palette), true);

    const cGauge = ensureChartInstance('hfGauge', 'chart-hf-gauge');
    if (cGauge) cGauge.setOption(buildHfGaugeOption(curSummary, palette), true);

    const cZones = ensureChartInstance('zonesBar', 'chart-zones-bar');
    if (cZones) cZones.setOption(buildZonesBarOption(curSummary, palette), true);

    const cRadar = ensureChartInstance('radarCompare', 'chart-radar-compare');
    if (cRadar) cRadar.setOption(buildRadarOption(curSummary, prevSummary, palette), true);

    const cEvo = ensureChartInstance('roundsEvolution', 'chart-rounds-evolution');
    if (cEvo) cEvo.setOption(buildEvolutionOption(analyticsState.roundsHistory, curSummary, palette), true);

    const cSplits = ensureChartInstance('splitsTimeline', 'chart-splits-timeline');
    if (cSplits) cSplits.setOption(buildSplitsTimelineOption(analyticsState.currentShots, palette), true);
  }

  function resizeAllCharts() {
    if (!isStatsTabVisible()) return;
    const charts = Object.values(analyticsState.charts);
    const measurements = [];

    // Fase 1: Leitura em lote das dimensões reais para evitar layout thrashing
    for (let i = 0; i < charts.length; i++) {
      const chart = charts[i];
      if (!chart || (typeof chart.isDisposed === 'function' && chart.isDisposed())) continue;
      const dom = typeof chart.getDom === 'function' ? chart.getDom() : null;
      const width = dom ? dom.clientWidth : undefined;
      const height = dom ? dom.clientHeight : undefined;
      measurements.push({ chart, dom, width, height });
    }

    // Fase 2: Redimensionamento em lote dos 6 gráficos Apache ECharts
    for (let i = 0; i < measurements.length; i++) {
      const item = measurements[i];
      try {
        if (item.dom) {
          if (item.width > 0 && item.height > 0) {
            item.chart.resize({ width: item.width, height: item.height });
          }
        } else {
          item.chart.resize();
        }
      } catch (e) {}
    }
  }

  function scheduleChartResize() {
    if (typeof requestAnimationFrame !== 'function') {
      resizeAllCharts();
      return;
    }
    if (analyticsState.resizeRafId !== null) {
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(analyticsState.resizeRafId);
      } else {
        return;
      }
    }
    analyticsState.resizeRafId = requestAnimationFrame(() => {
      analyticsState.resizeRafId = null;
      resizeAllCharts();
    });
  }

  function renderRoundsHistoryTable() {
    if (typeof document === 'undefined') return;
    const tbody = document.getElementById('rounds-history-body');
    if (!tbody) return;
    const rows = analyticsState.roundsHistory.slice().reverse();
    if (rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-row">Nenhuma rodada encerrada</td></tr>';
      return;
    }
    tbody.innerHTML = rows.map((r) => {
      const pct = Math.max(0, Math.min(100, Number(r.accuracyPct || 0)));
      const isPass = r.disqualified ? false : (typeof r.approved === 'boolean' ? r.approved : pct >= EXAM_PASS_THRESHOLD_PCT);
      const statusText = r.disqualified ? 'ELIMINADO' : (isPass ? 'APTO' : 'INAPTO');
      const chipCls = r.disqualified || !isPass ? 'hf-chip status-fail' : 'hf-chip status-pass';
      const fillCls = isPass ? 'progress-fill' : 'progress-fill is-fail';
      const stageCol = r.stageLabel ? r.stageLabel : `R${r.roundNumber}`;
      const modeCol = r.examMode && EXAM_MODES[r.examMode]
        ? `${EXAM_MODES[r.examMode].shortLabel} · ${r.profile}`
        : r.profile;
      const ptsCol = r.maxPoints ? `${r.points}/${r.maxPoints}` : String(r.points);
      return `
      <tr>
        <td><strong>${stageCol}</strong></td>
        <td>${modeCol}</td>
        <td>${r.shotCount}</td>
        <td><strong>${ptsCol}</strong></td>
        <td>
          <div class="progress-cell">
            <div class="progress-track"><div class="${fillCls}" style="width:${pct.toFixed(0)}%;"></div></div>
            <span>${pct.toFixed(0)}%</span>
          </div>
        </td>
        <td>${Number(r.time).toFixed(2)}s</td>
        <td><span class="${chipCls}">${statusText}</span></td>
      </tr>
    `;
    }).join('');
  }

  function updateRecognitionBadgeUI() {
    // Badge #target-recognition-info removido na Etapa 1; analyticsState.recognizedArea mantido para cálculo de zonas.
  }

  function initUI(callbacks = {}) {
    analyticsState.callbacks = callbacks || {};
    loadPersistedRounds();

    if (typeof document === 'undefined') return;

    const btnMasterStart = document.getElementById('btn-master-start');
    if (btnMasterStart) {
      btnMasterStart.addEventListener('click', () => {
        if (btnMasterStart.dataset.justDragged === '1') {
          btnMasterStart.dataset.justDragged = '0';
          return;
        }
        startOrStopRound({ visualCountdown: true });
      });
    }

    const btnOpenBriefing = document.getElementById('btn-open-exam-briefing');
    if (btnOpenBriefing) {
      btnOpenBriefing.addEventListener('click', () => {
        const useDefaultExam = analyticsState.exam.mode === 'TREINO_LIVRE' &&
          analyticsState.roundState !== 'running' &&
          analyticsState.currentShots.length === 0;
        openExamBriefingModal(useDefaultExam ? { modeId: 'PORTE_DEFESA', applyMode: true } : {});
      });
    }

    const btnExamInstructions = document.getElementById('btn-exam-instructions');
    if (btnExamInstructions) {
      btnExamInstructions.addEventListener('click', () => {
        openExamBriefingModal({ instructionsOnly: true });
      });
    }

    const briefingModal = document.getElementById('exam-briefing-modal');
    const btnBriefingClose = document.getElementById('btn-briefing-close');
    const btnBriefingCancel = document.getElementById('btn-briefing-cancel');
    const btnBriefingGoCam = document.getElementById('btn-briefing-go-camera');
    const btnBriefingConfirm = document.getElementById('btn-briefing-confirm-start');
    const briefingSwitcher = document.getElementById('briefing-mode-switcher');

    if (btnBriefingClose) btnBriefingClose.addEventListener('click', closeExamBriefingModal);
    if (btnBriefingCancel) btnBriefingCancel.addEventListener('click', closeExamBriefingModal);
    if (briefingModal) {
      briefingModal.addEventListener('click', (e) => {
        if (e.target === briefingModal) closeExamBriefingModal();
      });
    }
    if (briefingSwitcher) {
      briefingSwitcher.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('[data-briefing-mode]') : null;
        if (!btn) return;
        const modeId = btn.getAttribute('data-briefing-mode');
        if (!modeId || !EXAM_MODES[modeId]) return;
        if (analyticsState.roundState !== 'running' && analyticsState.roundState !== 'preparing') {
          setExamMode(modeId);
          analyticsState.briefing.modeId = modeId;
          if (typeof analyticsState.callbacks.onExamModeChanged === 'function') {
            analyticsState.callbacks.onExamModeChanged(analyticsState.exam.mode);
          }
        }
        openExamBriefingModal({ modeId });
      });
    }
    if (btnBriefingGoCam) {
      btnBriefingGoCam.addEventListener('click', () => {
        closeExamBriefingModal();
        if (typeof analyticsState.callbacks.onNavigateCamera === 'function') {
          analyticsState.callbacks.onNavigateCamera();
        } else if (typeof window !== 'undefined' && typeof window.switchTab === 'function') {
          window.switchTab('tab-camera');
        }
      });
    }
    if (btnBriefingConfirm) {
      btnBriefingConfirm.addEventListener('click', () => {
        const chosenMode = analyticsState.briefing.modeId;
        if (chosenMode && EXAM_MODES[chosenMode] && chosenMode !== analyticsState.exam.mode && analyticsState.roundState !== 'running') {
          setExamMode(chosenMode);
        }
        closeExamBriefingModal();
        startOrStopRound({ visualCountdown: true });
      });
    }
    if (typeof document.addEventListener === 'function') {
      document.addEventListener('keydown', (e) => {
        if (e && e.key === 'Escape' && analyticsState.briefing.modalOpen) {
          closeExamBriefingModal();
        }
      });
    }

    const btnResetRounds = document.getElementById('btn-reset-rounds');
    if (btnResetRounds) btnResetRounds.addEventListener('click', resetAllRounds);

    const examModeSel = document.getElementById('exam-mode-select');
    if (examModeSel) {
      examModeSel.value = analyticsState.exam.mode;
      examModeSel.addEventListener('change', (e) => {
        setExamMode(e.target.value || 'TREINO_LIVRE');
        if (typeof analyticsState.callbacks.onExamModeChanged === 'function') {
          analyticsState.callbacks.onExamModeChanged(analyticsState.exam.mode);
        }
      });
    }

    const silhuetaSplitSel = document.getElementById('silhueta-split-select');
    if (silhuetaSplitSel) {
      silhuetaSplitSel.value = analyticsState.exam.silhuetaSplitMode;
      silhuetaSplitSel.addEventListener('change', (e) => {
        setSilhuetaSplitMode(e.target.value || '2x5');
      });
    }

    const chkColorblind = document.getElementById('chk-colorblind-mode');
    if (chkColorblind) {
      chkColorblind.checked = !!analyticsState.exam.colorblindMode;
      chkColorblind.addEventListener('change', (e) => {
        setColorblindMode(!!e.target.checked);
      });
    }

    const stageBar = document.getElementById('exam-stage-bar');
    if (stageBar) {
      stageBar.addEventListener('click', (e) => {
        const pill = e.target && e.target.closest ? e.target.closest('[data-stage-idx]') : null;
        if (!pill) return;
        const idx = Number(pill.getAttribute('data-stage-idx'));
        if (Number.isInteger(idx) && analyticsState.roundState !== 'running') {
          selectExamStage(idx);
        }
      });
    }

    const btnNextStage = document.getElementById('btn-next-stage');
    if (btnNextStage) {
      btnNextStage.addEventListener('click', () => {
        if (analyticsState.roundState === 'running') {
          stopCurrentRound();
        }
        advanceExamStage();
      });
    }

    const btnPane = document.getElementById('btn-register-pane');
    if (btnPane) {
      btnPane.addEventListener('click', () => {
        const entry = registerMalfunction('Incidente de tiro (pane)');
        if (entry && typeof analyticsState.callbacks.onMalfunction === 'function') {
          analyticsState.callbacks.onMalfunction(entry);
        }
      });
    }

    const btnElim = document.getElementById('btn-eliminate-safety');
    if (btnElim) {
      btnElim.addEventListener('click', () => {
        const confirmed = typeof window !== 'undefined' && typeof window.confirm === 'function'
          ? window.confirm('Confirmar eliminação por infração de segurança / disparo acidental?')
          : true;
        if (!confirmed) return;
        const evalRes = eliminateForSafety('Infração de segurança / Disparo acidental');
        if (typeof analyticsState.callbacks.onSafetyElimination === 'function') {
          analyticsState.callbacks.onSafetyElimination(evalRes);
        }
      });
    }

    const profileSel = document.getElementById('target-profile-select');
    if (profileSel) {
      profileSel.addEventListener('change', (e) => {
        analyticsState.profileOverride = e.target.value || 'AUTO';
        analyticsState.recognizedArea.profile = getActiveProfile();
        analyticsState.recognizedArea.label = getProfileLabel(analyticsState.recognizedArea.profile);
        if (getActiveProfile() !== 'CORES_360') {
          resetFourColorsState(false);
        } else {
          updateFourColorsBannerUI();
        }
        persistRounds();
        syncShotsFromApp(analyticsState.currentShots);
        updateRecognitionBadgeUI();
        if (typeof analyticsState.callbacks.onRedrawTarget === 'function') {
          analyticsState.callbacks.onRedrawTarget();
        }
      });
    }

    const chkZones = document.getElementById('chk-show-zones');
    if (chkZones) {
      chkZones.checked = analyticsState.showZonesOverlay;
      chkZones.addEventListener('change', (e) => {
        analyticsState.showZonesOverlay = !!e.target.checked;
        if (typeof analyticsState.callbacks.onRedrawTarget === 'function') {
          analyticsState.callbacks.onRedrawTarget();
        }
      });
    }

    const btnRescan = document.getElementById('btn-rescan-area');
    if (btnRescan) {
      btnRescan.addEventListener('click', () => {
        if (typeof analyticsState.callbacks.onRescanArea === 'function') {
          analyticsState.callbacks.onRescanArea();
        }
        updateAllCharts();
      });
    }

    const statsSubtabs = document.getElementById('stats-subtabs');
    const statsGridEl = document.getElementById('stats-desktop-grid');
    if (statsSubtabs && statsGridEl) {
      statsSubtabs.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('.stats-subtab-btn[data-stats-section]') : null;
        if (!btn) return;
        const section = btn.getAttribute('data-stats-section');
        if (!section) return;
        statsGridEl.setAttribute('data-stats-section', section);
        statsSubtabs.querySelectorAll('.stats-subtab-btn[data-stats-section]').forEach((item) => {
          const isSelected = item === btn;
          item.classList.toggle('active', isSelected);
          item.setAttribute('aria-selected', String(isSelected));
        });
        if (section === 'mapa' || section === 'graficos') {
          if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => {
              updateAllCharts();
              scheduleChartResize();
            });
          } else {
            updateAllCharts();
            scheduleChartResize();
          }
        }
      });
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', scheduleChartResize);
    }

    const statsPanelEl = document.getElementById('panel-stats');
    const targetMapEl = document.getElementById('chart-target-map');
    if ((statsPanelEl || targetMapEl) && typeof ResizeObserver !== 'undefined' && !analyticsState.statsResizeObserver) {
      analyticsState.statsResizeObserver = new ResizeObserver(scheduleChartResize);
      if (statsPanelEl) analyticsState.statsResizeObserver.observe(statsPanelEl);
      if (targetMapEl) analyticsState.statsResizeObserver.observe(targetMapEl);
    }

    updateRecognitionBadgeUI();
    updateFourColorsBannerUI();
    syncSessionShotsBodyState();
    atualizarBotaoStart(analyticsState.roundState);
    updateRoundKpisUI();
    renderRoundsHistoryTable();
    updateAllCharts();
  }

  return {
    TARGET_W,
    TARGET_H,
    ZONE_COLORS,
    EXAM_MODES,
    EXAM_PASS_THRESHOLD_PCT,
    EXAM_PENALTY_POINTS,
    FOUR_COLORS_META,
    analyzeTargetImageData,
    scanTargetArea,
    evaluateShotZone,
    drawTargetZonesOverlay,
    drawExamColorblindOverlay,
    drawCanonicalTarget,
    drawCanonicalShotsAndMpi,
    computeRoundSummary,
    createFourColorsRoutine,
    startFourColorsRoutine,
    isInputBlocked,
    getFourColorsState: () => analyticsState.fourColors,
    getExamModes: () => EXAM_MODES,
    getExamState: () => analyticsState.exam,
    getCurrentExamStage,
    getStageBriefingData,
    openExamBriefingModal,
    closeExamBriefingModal,
    refreshExamBriefingModal,
    setStartOverlayPhase,
    setExamMode,
    setSilhuetaSplitMode,
    setColorblindMode,
    selectExamStage,
    advanceExamStage,
    finalizeCurrentStage,
    evaluateExamStatus,
    registerMalfunction,
    eliminateForSafety,
    checkParTimeExpiration,
    closePostTimeWindow,
    updateFourColorsBannerUI,
    playStartTimerSound,
    playCountdownTickSound,
    playOvertimeWhistle,
    playStopTimerSound,
    startOrStopRound,
    toggleStart: startOrStopRound,
    atualizarBotaoStart,
    stopCurrentRound,
    archiveAndPrepareNextRound,
    resetAllRounds,
    enrichAndRecordShot,
    removeLastShots,
    syncShotsFromApp,
    updateAllCharts,
    resizeAllCharts,
    scheduleChartResize,
    renderRoundsHistoryTable,
    onTabChange: (tabClass) => {
      const normalized = String(tabClass || '');
      if (normalized && normalized !== 'tab-estatisticas' && normalized !== 'estatisticas') {
        return;
      }
      const runUpdateAndResize = () => {
        if (analyticsState.resizeRafId !== null && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(analyticsState.resizeRafId);
          analyticsState.resizeRafId = null;
        }
        updateAllCharts();
        resizeAllCharts();
      };
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(runUpdateAndResize);
      } else {
        runUpdateAndResize();
      }
    },
    onThemeChange: () => {
      updateAllCharts();
    },
    initUI,
    getState: () => analyticsState
  };
}));
