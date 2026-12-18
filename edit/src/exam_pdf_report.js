/**
 * 360Virtu · Target Studio — Gerador de Relatório PDF Vetorial (100% Offline via jsPDF)
 * Compatível com Desktop, Mobile Web (Web Share API Level 2) e Android Capacitor.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ExamPdfReport = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function _pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatDateTimePtBr(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date();
    const dateStr = `${_pad2(d.getDate())}/${_pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
    const timeStr = `${_pad2(d.getHours())}:${_pad2(d.getMinutes())}`;
    return {
      dateStr,
      timeStr,
      full: `${dateStr} ${timeStr}`,
      stamp: `${d.getFullYear()}${_pad2(d.getMonth() + 1)}${_pad2(d.getDate())}_${_pad2(d.getHours())}${_pad2(d.getMinutes())}`
    };
  }

  function sanitizeText(val, maxLen = 120) {
    if (val === null || val === undefined) return '';
    return String(val).replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
  }

  function resolveJsPdfCtor() {
    if (typeof window !== 'undefined' && window.jspdf && typeof window.jspdf.jsPDF === 'function') {
      return window.jspdf.jsPDF;
    }
    if (typeof globalThis !== 'undefined' && globalThis.jspdf && typeof globalThis.jspdf.jsPDF === 'function') {
      return globalThis.jspdf.jsPDF;
    }
    if (typeof require === 'function') {
      try {
        const mod = require('./lib/jspdf.umd.min.js');
        if (mod && typeof mod.jsPDF === 'function') return mod.jsPDF;
      } catch (_) {}
    }
    return null;
  }

  function captureChartDataUrl(chartInstance) {
    try {
      if (!chartInstance || typeof chartInstance.getDataURL !== 'function') return null;
      if (typeof chartInstance.isDisposed === 'function' && chartInstance.isDisposed()) return null;
      return chartInstance.getDataURL({
        type: 'png',
        pixelRatio: 2,
        backgroundColor: '#FFFFFF'
      });
    } catch (_) {
      return null;
    }
  }

  function renderStageCanvasSnapshot(ta, profile, shots, colorblindMode) {
    if (typeof document === 'undefined' || !ta) return null;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 600;
      canvas.height = 800;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, 600, 800);

      const st = typeof ta.getState === 'function' ? ta.getState() : null;
      const prevOverride = st ? st.profileOverride : null;
      const prevColorblind = st && st.exam ? st.exam.colorblindMode : false;
      const hadDark = document.body && document.body.classList.contains('dark-mode');

      try {
        if (hadDark) document.body.classList.remove('dark-mode');
        if (st) {
          st.profileOverride = profile;
          if (st.exam) st.exam.colorblindMode = !!colorblindMode;
        }
        if (typeof ta.drawCanonicalTarget === 'function') {
          ta.drawCanonicalTarget(ctx, 600, 800, { drawBackground: false, drawGrid: true });
        }
        if (typeof ta.drawCanonicalShotsAndMpi === 'function' && Array.isArray(shots) && shots.length > 0) {
          ta.drawCanonicalShotsAndMpi(ctx, shots, Date.now() + 99999);
        }
      } finally {
        if (st) {
          st.profileOverride = prevOverride;
          if (st.exam) st.exam.colorblindMode = prevColorblind;
        }
        if (hadDark) document.body.classList.add('dark-mode');
      }

      return canvas.toDataURL('image/png');
    } catch (_) {
      return null;
    }
  }

  function collectReportSnapshot(meta = {}, targetAnalytics = null, options = {}) {
    const ta = targetAnalytics || (typeof window !== 'undefined' ? window.TargetAnalytics : null);
    const nowInfo = formatDateTimePtBr(options.now instanceof Date ? options.now : new Date());
    const st = ta && typeof ta.getState === 'function' ? ta.getState() : null;
    const examEval = ta && typeof ta.evaluateExamStatus === 'function'
      ? ta.evaluateExamStatus()
      : { mode: 'TREINO_LIVRE', modeLabel: 'Treino Livre / Precisão', isExam: false, status: 'TREINO', approved: false, disqualified: false, stages: [], grossPoints: 0, penaltyPoints: 0, netPoints: 0, maxPoints: 0, accuracyPct: 0, malfunctions: [] };
    const curSummary = ta && typeof ta.computeRoundSummary === 'function'
      ? ta.computeRoundSummary(st ? st.currentShots : [], st ? st.elapsedSeconds : 0)
      : { profile: 'OLIMPICO_360', shotCount: 0, grossPoints: 0, penaltyPoints: 0, netPoints: 0, points: 0, accuracyPct: 0, avgPointsPerShot: 0, avgSplit: 0, time: 0, wrongColorCount: 0, postTimeCount: 0 };

    const colorMeta = (ta && ta.FOUR_COLORS_META) || {
      Y: { label: 'AMARELO', numLabel: '1' },
      G: { label: 'VERDE', numLabel: '2' },
      R: { label: 'VERMELHO', numLabel: '3' },
      B: { label: 'AZUL', numLabel: '4' }
    };
    const colorblind = Boolean(st && st.exam && st.exam.colorblindMode);

    let stages = [];
    if (examEval.isExam && Array.isArray(examEval.stages)) {
      stages = examEval.stages.map(s => ({ ...s }));
    } else {
      const rounds = st && Array.isArray(st.roundsHistory) ? st.roundsHistory : [];
      if (rounds.length > 0 && (!st.currentShots || st.currentShots.length === 0)) {
        const last = rounds[rounds.length - 1];
        stages = [{
          stageId: `round_${last.roundNumber}`,
          label: `Rodada ${last.roundNumber} · ${last.profile}`,
          shortLabel: `R${last.roundNumber}`,
          profile: last.profile,
          shotCount: last.shotCount,
          expectedShots: last.shotCount,
          grossPoints: last.grossPoints !== undefined ? last.grossPoints : last.points,
          penaltyPoints: last.penaltyPoints || 0,
          netPoints: last.points,
          maxPoints: last.maxPoints || (last.shotCount * (last.profile === 'OLIMPICO_360' ? 10 : 5)),
          accuracyPct: last.accuracyPct || 0,
          avgPointsPerShot: last.avgPointsPerShot || (last.shotCount > 0 ? Number((last.points / last.shotCount).toFixed(2)) : 0),
          avgSplit: last.avgSplit || 0,
          time: last.time || 0,
          approved: typeof last.approved === 'boolean' ? last.approved : (last.accuracyPct >= 60),
          completed: true,
          shots: Array.isArray(last.shots) ? last.shots.slice() : []
        }];
      } else {
        const maxPts = curSummary.stageMaxPoints || (curSummary.shotCount * (curSummary.profile === 'OLIMPICO_360' ? 10 : 5));
        stages = [{
          stageId: 'treino_atual',
          label: `Treino Livre · ${curSummary.profile}`,
          shortLabel: curSummary.profile,
          profile: curSummary.profile,
          shotCount: curSummary.shotCount,
          expectedShots: curSummary.shotCount,
          grossPoints: curSummary.grossPoints,
          penaltyPoints: curSummary.penaltyPoints,
          netPoints: curSummary.netPoints,
          maxPoints: maxPts,
          accuracyPct: curSummary.accuracyPct,
          avgPointsPerShot: curSummary.avgPointsPerShot,
          avgSplit: curSummary.avgSplit,
          time: curSummary.time,
          approved: curSummary.accuracyPct >= 60,
          completed: curSummary.shotCount > 0,
          shots: st && Array.isArray(st.currentShots) ? st.currentShots.slice() : []
        }];
      }
    }

    const shotRows = [];
    stages.forEach((stage) => {
      (stage.shots || []).forEach((s, idx) => {
        let expectedColorTxt = '-';
        if (s.expectedColor && colorMeta[s.expectedColor]) {
          const cm = colorMeta[s.expectedColor];
          expectedColorTxt = colorblind ? `${cm.numLabel} (${cm.label})` : cm.label;
        }
        const penTxt = s.penaltyReason === 'POS_TEMPO'
          ? 'PÓS-TEMPO'
          : (s.penaltyReason === 'COR_ERRADA' ? 'COR ERRADA' : '-');
        shotRows.push({
          globalIdx: shotRows.length + 1,
          stageShort: stage.shortLabel || stage.profile,
          seriesNum: typeof s.seriesIndex === 'number' ? s.seriesIndex + 1 : 1,
          shotInStage: idx + 1,
          expectedColor: expectedColorTxt,
          zone: s.zone || '-',
          points: typeof s.points === 'number' ? s.points : 0,
          penaltyLabel: penTxt,
          split: Number(s.split) || 0,
          totalTime: typeof s.totalTime === 'number' ? s.totalTime : 0
        });
      });
    });

    const stageImages = [];
    if (!options.skipImages) {
      stages.forEach((stage) => {
        if (stage.shotCount > 0 || stage.completed) {
          const dataUrl = renderStageCanvasSnapshot(ta, stage.profile, stage.shots || [], colorblind);
          if (dataUrl) {
            stageImages.push({ label: stage.shortLabel || stage.label, dataUrl });
          }
        }
      });
    }

    const charts = st && st.charts ? st.charts : {};
    const chartZonesUrl = options.skipImages ? null : captureChartDataUrl(charts.zonesBar);
    const chartEvolutionUrl = options.skipImages ? null : captureChartDataUrl(charts.roundsEvolution);

    return {
      fileName: `relatorio_desempenho_${nowInfo.stamp}.pdf`,
      generatedAt: nowInfo.full,
      sessionId: sanitizeText((st && st.sessionId) || options.sessionId || `sess-${nowInfo.stamp}`, 48),
      mode: examEval.mode,
      modeLabel: examEval.modeLabel,
      isExam: !!examEval.isExam,
      status: examEval.status,
      approved: !!examEval.approved,
      disqualified: !!examEval.disqualified,
      disqualificationReason: sanitizeText(examEval.reason || '', 160),
      grossPoints: examEval.isExam ? examEval.grossPoints : (stages[0] ? stages[0].grossPoints : 0),
      penaltyPoints: examEval.isExam ? examEval.penaltyPoints : (stages[0] ? stages[0].penaltyPoints : 0),
      netPoints: examEval.isExam ? examEval.netPoints : (stages[0] ? stages[0].netPoints : 0),
      maxPoints: examEval.isExam ? examEval.maxPoints : (stages[0] ? stages[0].maxPoints : 0),
      accuracyPct: examEval.isExam ? examEval.accuracyPct : (stages[0] ? stages[0].accuracyPct : 0),
      meta: {
        shooterName: sanitizeText(meta.shooterName || '', 80),
        documentId: sanitizeText(meta.documentId || '', 40),
        weaponInfo: sanitizeText(meta.weaponInfo || '', 90),
        instructorName: sanitizeText(meta.instructorName || '', 80),
        notes: sanitizeText(meta.notes || '', 220)
      },
      calibration: {
        model: sanitizeText(meta.calibrationModel || '', 60),
        dictionary: sanitizeText(meta.calibrationDictionary || '', 30),
        zoom: Number(meta.calibrationZoom) > 0 ? Number(meta.calibrationZoom) : 0
      },
      stages,
      shotRows,
      malfunctions: Array.isArray(examEval.malfunctions) ? examEval.malfunctions : [],
      stageImages,
      chartZonesUrl,
      chartEvolutionUrl
    };
  }

  function buildPdfDocument(reportData, options = {}) {
    const JsPdfCtor = options.jsPDF || resolveJsPdfCtor();
    if (!JsPdfCtor) {
      throw new Error('Biblioteca jsPDF não disponível offline.');
    }

    const doc = new JsPdfCtor({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = 210;
    const pageH = 297;
    const margin = 14;
    const contentW = pageW - margin * 2;
    let y = 0;

    const ensureSpace = (neededMm) => {
      if (y + neededMm > pageH - 16) {
        doc.addPage();
        y = 14;
      }
    };

    const cal = reportData.calibration || {};
    const calParts = [];
    if (cal.model) calParts.push(cal.model);
    if (cal.dictionary) calParts.push(cal.dictionary);
    if (cal.zoom > 0) calParts.push(`Zoom ${cal.zoom.toFixed(1)}x`);
    const headerH = calParts.length > 0 ? 30 : 26;

    // 1. Cabeçalho Oficial
    doc.setFillColor(23, 24, 33); // #171821
    doc.rect(0, 0, pageW, headerH, 'F');
    doc.setFillColor(169, 223, 216); // #A9DFD8
    doc.rect(0, headerH, pageW, 1.5, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('360Virtu · Relatório de Desempenho e Avaliação Prática de Tiro', margin, 11);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(205, 210, 220);
    doc.text(`Modalidade: ${reportData.modeLabel}`, margin, 17.5);
    doc.text(`Emissão: ${reportData.generatedAt}   |   Sessão: ${reportData.sessionId}`, margin, 22.5);
    if (calParts.length > 0) {
      doc.setFontSize(8);
      doc.setTextColor(169, 223, 216);
      doc.text(`Calibração: ${calParts.join(' · ')}`, margin, 27.2);
    }

    y = headerH + 7;

    // 2. Bloco de Identificação (Opcional — Sem Prova Teórica)
    const m = reportData.meta || {};
    const hasMeta = m.shooterName || m.documentId || m.weaponInfo || m.instructorName || m.notes;
    if (hasMeta) {
      const boxH = m.notes ? 27 : 20;
      doc.setFillColor(246, 247, 250);
      doc.setDrawColor(218, 222, 232);
      doc.roundedRect(margin, y, contentW, boxH, 2, 2, 'FD');

      doc.setTextColor(23, 24, 33);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text('IDENTIFICAÇÃO DA AVALIAÇÃO', margin + 3, y + 5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(`Atirador: ${m.shooterName || '-'}`, margin + 3, y + 11);
      doc.text(`Documento: ${m.documentId || '-'}`, margin + 96, y + 11);
      doc.text(`Arma / Calibre: ${m.weaponInfo || '-'}`, margin + 3, y + 16.5);
      doc.text(`Instrutor: ${m.instructorName || '-'}`, margin + 96, y + 16.5);
      if (m.notes) {
        doc.text(`Obs.: ${m.notes}`, margin + 3, y + 22.5, { maxWidth: contentW - 6 });
      }
      y += boxH + 5;
    }

    // 3. Banner de Resultado & Desempenho
    const isPassBanner = reportData.status === 'APTO' || reportData.status === 'META_ATINGIDA';
    const isFailBanner = reportData.status === 'INAPTO' || reportData.status === 'ELIMINADO';
    const bannerRgb = isPassBanner ? [21, 128, 61] : (isFailBanner ? [220, 38, 38] : [217, 119, 6]);

    doc.setFillColor(bannerRgb[0], bannerRgb[1], bannerRgb[2]);
    doc.roundedRect(margin, y, contentW, 18, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    const statusLabel = reportData.isExam
      ? `RESULTADO: ${reportData.status}`
      : `DESEMPENHO NO TREINO: ${reportData.accuracyPct.toFixed(1)}%`;
    doc.text(statusLabel, margin + 4, y + 7.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const summaryLine = reportData.disqualified
      ? `Motivo: ${reportData.disqualificationReason || 'Infração de segurança / Disparo acidental'}`
      : reportData.stages.map(st => `${st.shortLabel}: ${st.netPoints}/${st.maxPoints} (${Number(st.accuracyPct || 0).toFixed(0)}%)`).join('  |  ');
    doc.text(summaryLine || 'Sem disparos registrados.', margin + 4, y + 13.5, { maxWidth: contentW - 8 });
    y += 24;

    // 4. Quadro Resumo por Etapa
    ensureSpace(32);
    doc.setTextColor(23, 24, 33);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Quadro Resumo por Etapa e Métricas de Desempenho', margin, y);
    y += 4;

    const cols = [
      { label: 'Etapa / Alvo', w: 42 },
      { label: 'Tiros', w: 14 },
      { label: 'Bruto', w: 14 },
      { label: 'Penal.', w: 15 },
      { label: 'Líq./Máx.', w: 21 },
      { label: 'Aprov.', w: 16 },
      { label: 'Média', w: 14 },
      { label: 'Tempo', w: 16 },
      { label: 'Split', w: 13 },
      { label: 'Status', w: 17 }
    ];

    const drawTableHeader = (headers, yPos) => {
      doc.setFillColor(33, 34, 45);
      doc.rect(margin, yPos, contentW, 7, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      let cx = margin + 1.5;
      headers.forEach((c) => {
        doc.text(c.label, cx, yPos + 4.8);
        cx += c.w;
      });
      return yPos + 7;
    };

    y = drawTableHeader(cols, y);
    reportData.stages.forEach((st, idx) => {
      ensureSpace(9);
      doc.setFillColor(idx % 2 === 0 ? 250 : 242, idx % 2 === 0 ? 250 : 244, idx % 2 === 0 ? 252 : 248);
      doc.rect(margin, y, contentW, 6.8, 'F');
      doc.setTextColor(23, 24, 33);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      const stStatus = st.disqualified ? 'ELIM.' : (st.completed ? (st.approved ? 'APTO' : 'INAPTO') : 'PEND.');
      const vals = [
        sanitizeText(st.label || st.profile, 24),
        `${st.shotCount}/${st.expectedShots || st.shotCount}`,
        String(st.grossPoints),
        st.penaltyPoints > 0 ? `-${st.penaltyPoints}` : '0',
        `${st.netPoints}/${st.maxPoints}`,
        `${Number(st.accuracyPct || 0).toFixed(1)}%`,
        Number(st.avgPointsPerShot || 0).toFixed(2),
        `${Number(st.time || 0).toFixed(1)}s`,
        `${Number(st.avgSplit || 0).toFixed(2)}s`,
        stStatus
      ];
      let cx = margin + 1.5;
      vals.forEach((v, i) => {
        doc.text(v, cx, y + 4.6);
        cx += cols[i].w;
      });
      y += 6.8;
    });
    y += 6;

    // 5. Evidência Visual dos Alvos & Gráficos
    if (reportData.stageImages.length > 0 || reportData.chartZonesUrl || reportData.chartEvolutionUrl) {
      ensureSpace(75);
      doc.setTextColor(23, 24, 33);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('Evidência Visual dos Alvos e Gráficos', margin, y);
      y += 4;

      if (reportData.stageImages.length > 0) {
        const imgCount = Math.min(3, reportData.stageImages.length);
        const imgW = 54;
        const imgH = 72;
        const gap = (contentW - imgW * 3) / 2;
        reportData.stageImages.slice(0, 3).forEach((item, idx) => {
          const ix = margin + idx * (imgW + gap);
          doc.setDrawColor(210, 214, 224);
          doc.rect(ix, y, imgW, imgH);
          try {
            doc.addImage(item.dataUrl, 'PNG', ix + 0.5, y + 0.5, imgW - 1, imgH - 1);
          } catch (_) {}
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.5);
          doc.setTextColor(50, 55, 68);
          doc.text(item.label, ix + imgW / 2, y + imgH + 4, { align: 'center' });
        });
        if (imgCount > 0) y += imgH + 9;
      }

      if (reportData.chartZonesUrl || reportData.chartEvolutionUrl) {
        ensureSpace(48);
        const cW = (contentW - 4) / 2;
        const cH = 40;
        if (reportData.chartZonesUrl) {
          try {
            doc.addImage(reportData.chartZonesUrl, 'PNG', margin, y, cW, cH);
          } catch (_) {}
        }
        if (reportData.chartEvolutionUrl) {
          try {
            doc.addImage(reportData.chartEvolutionUrl, 'PNG', margin + cW + 4, y, cW, cH);
          } catch (_) {}
        }
        y += cH + 6;
      }
    }

    // 6. Registro Cronológico de Disparos e Ocorrências
    if (reportData.shotRows.length > 0) {
      ensureSpace(22);
      doc.setTextColor(23, 24, 33);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('Registro Cronológico de Disparos', margin, y);
      y += 4;

      const sCols = [
        { label: '#', w: 12 },
        { label: 'Etapa / Série', w: 38 },
        { label: 'Cor Esp.', w: 32 },
        { label: 'Zona', w: 20 },
        { label: 'Pts', w: 16 },
        { label: 'Ocorrência', w: 28 },
        { label: 'Split', w: 18 },
        { label: 'Tempo', w: 18 }
      ];
      y = drawTableHeader(sCols, y);

      reportData.shotRows.forEach((r, idx) => {
        if (y + 6.5 > pageH - 18) {
          doc.addPage();
          y = 14;
          y = drawTableHeader(sCols, y);
        }
        doc.setFillColor(idx % 2 === 0 ? 252 : 244, idx % 2 === 0 ? 252 : 246, idx % 2 === 0 ? 254 : 250);
        doc.rect(margin, y, contentW, 5.8, 'F');
        doc.setTextColor(23, 24, 33);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        const vals = [
          `#${r.globalIdx}`,
          `${r.stageShort} · S${r.seriesNum}`,
          r.expectedColor,
          r.zone,
          r.points > 0 ? `+${r.points}` : String(r.points),
          r.penaltyLabel,
          `${r.split.toFixed(2)}s`,
          `${r.totalTime.toFixed(2)}s`
        ];
        let cx = margin + 1.5;
        vals.forEach((v, i) => {
          doc.text(v, cx, y + 4.1);
          cx += sCols[i].w;
        });
        y += 5.8;
      });
      y += 5;
    }

    if (reportData.malfunctions.length > 0 || reportData.disqualified) {
      ensureSpace(22);
      doc.setTextColor(180, 30, 30);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('Registro de Ocorrências (Panes / Segurança)', margin, y);
      y += 4.5;
      doc.setTextColor(40, 44, 52);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      reportData.malfunctions.forEach((mal, idx) => {
        ensureSpace(6);
        doc.text(
          `${idx + 1}. Pane em ${mal.stageId} (Série ${Number(mal.seriesIndex) + 1}): ${mal.shotsFired} disparo(s) antes da pane, ${mal.missingShots} repetido(s). ${mal.note || ''}`,
          margin,
          y,
          { maxWidth: contentW }
        );
        y += 5;
      });
      if (reportData.disqualified) {
        ensureSpace(6);
        doc.text(`Eliminação por Segurança: ${reportData.disqualificationReason || 'Infração registrada pelo avaliador.'}`, margin, y, { maxWidth: contentW });
        y += 5;
      }
      y += 3;
    }

    // 7. Rodapé e Assinaturas
    ensureSpace(34);
    y = Math.max(y + 4, pageH - 42);
    if (reportData.isExam && (reportData.status === 'INAPTO' || reportData.status === 'ELIMINADO')) {
      doc.setFillColor(254, 242, 242);
      doc.setDrawColor(220, 38, 38);
      doc.roundedRect(margin, y, contentW, 10, 1.5, 1.5, 'FD');
      doc.setTextColor(185, 28, 28);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text('Ciência de reprovação — nova avaliação poderá ser requerida após 30 (trinta) dias.', margin + 3, y + 6.2);
      y += 14;
    }

    doc.setDrawColor(90, 95, 110);
    doc.line(margin, y + 10, margin + 78, y + 10);
    doc.line(pageW - margin - 78, y + 10, pageW - margin, y + 10);
    doc.setTextColor(60, 65, 78);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`Instrutor Avaliador${m.instructorName ? ': ' + m.instructorName : ''}`, margin + 39, y + 14.5, { align: 'center' });
    doc.text(`Atirador / Candidato${m.shooterName ? ': ' + m.shooterName : ''}`, pageW - margin - 39, y + 14.5, { align: 'center' });

    return doc;
  }

  function triggerBlobDownload(blob, fileName) {
    if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return false;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try { document.body.removeChild(a); } catch (_) {}
      try { URL.revokeObjectURL(url); } catch (_) {}
    }, 1000);
    return true;
  }

  let jsPdfLoadPromise = null;

  function ensureJsPdfLoaded(options = {}) {
    const existingCtor = options.jsPDF || resolveJsPdfCtor();
    if (existingCtor) {
      return Promise.resolve(existingCtor);
    }
    if (typeof document === 'undefined' || !document.head) {
      return Promise.resolve(null);
    }
    if (jsPdfLoadPromise) return jsPdfLoadPromise;
    jsPdfLoadPromise = new Promise((resolve, reject) => {
      const modalEl = document.getElementById('pdf-export-modal');
      const src = (modalEl && modalEl.getAttribute('data-jspdf-src')) || 'lib/jspdf.umd.min.js';
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = () => resolve(resolveJsPdfCtor());
      script.onerror = () => {
        jsPdfLoadPromise = null;
        reject(new Error('Falha ao carregar biblioteca jsPDF offline.'));
      };
      document.head.appendChild(script);
    });
    return jsPdfLoadPromise;
  }

  async function exportReportPdf(meta = {}, targetAnalytics = null, action = 'share', options = {}) {
    await ensureJsPdfLoaded(options);
    const reportData = collectReportSnapshot(meta, targetAnalytics, options);
    const doc = buildPdfDocument(reportData, options);
    const blob = doc.output('blob');

    if (
      action === 'share' &&
      typeof navigator !== 'undefined' &&
      typeof File !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      typeof navigator.share === 'function'
    ) {
      const pdfFile = new File([blob], reportData.fileName, { type: 'application/pdf' });
      if (navigator.canShare({ files: [pdfFile] })) {
        try {
          await navigator.share({
            files: [pdfFile],
            title: `360Virtu · ${reportData.modeLabel}`,
            text: `Relatório de Desempenho (${reportData.status}) — ${reportData.netPoints}/${reportData.maxPoints} pts (${reportData.accuracyPct.toFixed(1)}%)`
          });
          return { method: 'share', fileName: reportData.fileName, reportData };
        } catch (err) {
          if (err && err.name === 'AbortError') {
            return { method: 'cancelled', fileName: reportData.fileName, reportData };
          }
        }
      }
    }

    const downloaded = triggerBlobDownload(blob, reportData.fileName);
    if (!downloaded && typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
      return { method: 'print', fileName: reportData.fileName, reportData };
    }
    return { method: 'download', fileName: reportData.fileName, reportData };
  }

  function resolveArucoDictionaries(customDicts = null) {
    if (customDicts && typeof customDicts === 'object') return customDicts;
    if (typeof window !== 'undefined' && window.ARUCO_DICTIONARIES) return window.ARUCO_DICTIONARIES;
    if (typeof globalThis !== 'undefined' && globalThis.ARUCO_DICTIONARIES) return globalThis.ARUCO_DICTIONARIES;
    if (typeof require === 'function') {
      try {
        require('./lib/aruco_dictionaries.js');
        if (typeof globalThis !== 'undefined' && globalThis.ARUCO_DICTIONARIES) {
          return globalThis.ARUCO_DICTIONARIES;
        }
      } catch (_) {}
    }
    return null;
  }

  function drawArucoMarkerVector(doc, codeBigInt, gridSize, xMm, yMm, sizeMm) {
    const totalCells = gridSize + 2;
    const cellMm = sizeMm / totalCells;
    doc.setFillColor(0, 0, 0);
    doc.rect(xMm, yMm, sizeMm, sizeMm, 'F');

    doc.setFillColor(255, 255, 255);
    const totalBits = gridSize * gridSize;
    for (let r = 0; r < gridSize; r++) {
      for (let c = 0; c < gridSize; c++) {
        const bitPos = totalBits - 1 - (r * gridSize + c);
        const bit = Number((codeBigInt >> BigInt(bitPos)) & 1n);
        if (bit === 1) {
          doc.rect(
            xMm + (c + 1) * cellMm,
            yMm + (r + 1) * cellMm,
            cellMm + 0.04,
            cellMm + 0.04,
            'F'
          );
        }
      }
    }
  }

  function generateArucoSheetPdf(options = {}) {
    const JsPdfCtor = options.jsPDF || resolveJsPdfCtor();
    if (!JsPdfCtor) {
      throw new Error('Biblioteca jsPDF não disponível offline.');
    }
    const dicts = resolveArucoDictionaries(options.dictionaries);
    const dictionary = String(options.dictionary || 'DICT_5X5_250').toUpperCase();
    const dictObj = dicts && dicts[dictionary];
    if (!dictObj || !Array.isArray(dictObj.markers)) {
      throw new Error(`Dicionário ArUco não encontrado: ${dictionary}`);
    }

    const isoSizesMm = {
      a4: [210, 297],
      a3: [297, 420],
      a2: [420, 594],
      a1: [594, 841]
    };
    const fmt = String(options.format || 'a4').toLowerCase();
    const baseDims = isoSizesMm[fmt] || isoSizesMm.a4;
    const orientation = String(options.orientation || 'portrait').toLowerCase() === 'landscape'
      ? 'landscape'
      : 'portrait';
    const widthMm = orientation === 'landscape' ? baseDims[1] : baseDims[0];
    const heightMm = orientation === 'landscape' ? baseDims[0] : baseDims[1];

    const defaultMarkerMm = Math.max(15, Math.min(80, Math.round(Math.min(widthMm, heightMm) * 0.14)));
    const markerSizeMm = Math.max(10, Math.min(Math.min(widthMm, heightMm) * 0.35, Number(options.markerSizeMm) || defaultMarkerMm));
    const marginMm = Math.max(8, Number(options.marginMm) || Math.round(markerSizeMm * 0.35));

    const defaultIds = dictionary === 'DICT_5X5_250'
      ? [5, 8, 7, 6]
      : (dictionary === 'DICT_4X4_250' ? [1, 2, 3, 0] : [0, 1, 2, 3]);
    const ids = Array.isArray(options.ids) && options.ids.length === 4 ? options.ids.map(n => Number(n) || 0) : defaultIds;

    const doc = new JsPdfCtor({ orientation, unit: 'mm', format: [widthMm, heightMm] });
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, widthMm, heightMm, 'F');

    const coords = [
      { x: marginMm, y: marginMm, id: ids[0] },
      { x: widthMm - marginMm - markerSizeMm, y: marginMm, id: ids[1] },
      { x: widthMm - marginMm - markerSizeMm, y: heightMm - marginMm - markerSizeMm, id: ids[2] },
      { x: marginMm, y: heightMm - marginMm - markerSizeMm, id: ids[3] }
    ];

    for (const item of coords) {
      const code = dictObj.markers[item.id];
      if (code === undefined) {
        throw new Error(`ID ArUco ${item.id} inválido para ${dictionary}`);
      }
      drawArucoMarkerVector(doc, BigInt(code), dictObj.gridSize, item.x, item.y, markerSizeMm);
    }

    doc.setTextColor(120, 125, 138);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(
      `360Virtu · Alvo ${fmt.toUpperCase()} (${orientation}) · ${dictionary} · IDs [${ids.join(', ')}] · ${markerSizeMm.toFixed(0)}mm`,
      widthMm / 2,
      heightMm - Math.max(3, marginMm * 0.4),
      { align: 'center' }
    );

    const fileName = sanitizeText(options.fileName || `alvo_${fmt}_${orientation}_${dictionary.toLowerCase()}.pdf`, 80);
    const blob = doc.output('blob');
    if (options.download) {
      triggerBlobDownload(blob, fileName);
    }
    return {
      doc,
      blob,
      fileName,
      format: fmt,
      orientation,
      widthMm,
      heightMm,
      markerSizeMm,
      dictionary,
      ids
    };
  }

  return {
    ensureJsPdfLoaded,
    collectReportSnapshot,
    buildPdfDocument,
    exportReportPdf,
    generateArucoSheetPdf,
    triggerBlobDownload,
    formatDateTimePtBr
  };
}));
