/**
 * Laser Detection Web Worker
 * Combina subtração temporal de fundo (Delta Frame) + controle contínuo de iluminação
 * (adaptado dos projetos TCS34725: EMA ambiente/ruído, baselineFreezeUntil, filtro proporcional,
 * dominância espectral, rejeição de luz contínua e reancoragem em saltos globais) +
 * Dark Zone dinâmica com coerência espacial e telemetria opcional para o Serial Plotter.
 */

let bgBuffer = null;
let bgWidth = 0;
let bgHeight = 0;

// Estado de borda do pulso para suportar cadencias rapidas (150ms - 220ms+) sem duplicar um tiro unico
let wasLaserActive = false;
let lastTriggerTime = 0;
let lastTriggerX = -9999;
let lastTriggerY = -9999;

// Estado contínuo de iluminação, ruído e proteção anti-luz contínua (TCS34725)
let ambientInitialized = false;
let ambientMeanR = 0;
let ambientMeanG = 0;
let ambientMeanB = 0;
let noiseFloorDeltaR = 0;
let noiseFloorPurity = 0;
let noiseFloorDarkDeltaR = 0;
let noiseFloorDarkPurity = 0;

let baselineFreezeUntil = 0;
let drHighStart = 0;
let continuousLight = false;
let reanchorFrames = 0;

const PROPORTIONAL_TOL_RED = 0.38;
const PROPORTIONAL_TOL_DARK = 0.42;
const PROPORTIONAL_TOL_SAT = 0.30;
const LASER_DOMINANCE_RED = 1.30;
const LASER_DOMINANCE_DARK = 1.40;
const LASER_DOMINANCE_SAT = 1.25;
const CONTINUOUS_MAX_MS = 220;

function clamp(val, minVal, maxVal) {
  return val < minVal ? minVal : (val > maxVal ? maxVal : val);
}

/**
 * Filtro proporcional inspirado em proporcional(a, b, tol) do TCS34725.
 * Retorna true apenas quando ambos os canais sobem juntos na mesma proporção (luz ambiente/reflexo).
 * Se b <= 0 enquanto a > 0, não houve subida proporcional (vermelho puro ganhou energia).
 */
function isProportional(a, b, tol) {
  if (a <= 0 && b <= 0) return true;
  if (a > 0 && b <= 0) return false;
  if (b > 0 && a <= 0) return false;
  const mx = a > b ? a : b;
  const mn = a > b ? b : a;
  if (mx <= 0) return true;
  return (mn / mx) >= (1.0 - tol);
}

function resetAdaptiveState() {
  ambientInitialized = false;
  ambientMeanR = 0;
  ambientMeanG = 0;
  ambientMeanB = 0;
  noiseFloorDeltaR = 0;
  noiseFloorPurity = 0;
  noiseFloorDarkDeltaR = 0;
  noiseFloorDarkPurity = 0;
  baselineFreezeUntil = 0;
  drHighStart = 0;
  continuousLight = false;
  reanchorFrames = 0;
}

function copyFrameToBgAndAmbient(data, roiW, roiH, boxes, startX, startY) {
  const rowStride = roiW * 4;
  let gIdx = 0;
  let sumR = 0, sumG = 0, sumB = 0, count = 0;
  for (let y = 0; y < roiH; y += 2) {
    const rowOffset = y * rowStride;
    const absY = startY + y;
    for (let x = 0; x < roiW; x += 2) {
      let inExcluded = false;
      if (boxes) {
        const absX = startX + x;
        for (let b = 0; b < boxes.length; b++) {
          const box = boxes[b];
          if (absX >= box.minX && absX <= box.maxX && absY >= box.minY && absY <= box.maxY) {
            inExcluded = true;
            break;
          }
        }
      }
      const idx = rowOffset + (x * 4);
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      bgBuffer[gIdx] = r;
      bgBuffer[gIdx + 1] = g;
      bgBuffer[gIdx + 2] = b;
      if (!inExcluded) {
        sumR += r;
        sumG += g;
        sumB += b;
        count++;
      }
      gIdx += 3;
    }
  }
  if (count > 0) {
    ambientMeanR = sumR / count;
    ambientMeanG = sumG / count;
    ambientMeanB = sumB / count;
    ambientInitialized = true;
  }
}

function accelerateBgConvergence(data, roiW, roiH, alpha) {
  const rowStride = roiW * 4;
  const keep = 1 - alpha;
  let gIdx = 0;
  for (let y = 0; y < roiH; y += 2) {
    const rowOffset = y * rowStride;
    for (let x = 0; x < roiW; x += 2) {
      const idx = rowOffset + (x * 4);
      bgBuffer[gIdx] = bgBuffer[gIdx] * keep + data[idx] * alpha;
      bgBuffer[gIdx + 1] = bgBuffer[gIdx + 1] * keep + data[idx + 1] * alpha;
      bgBuffer[gIdx + 2] = bgBuffer[gIdx + 2] * keep + data[idx + 2] * alpha;
      gIdx += 3;
    }
  }
}

function getAdaptAlpha(adaptSpeed) {
  if (adaptSpeed === 'fast') return 0.10;
  if (adaptSpeed === 'slow') return 0.02;
  return 0.05;
}

function replyWithBuffer(msg, buffer) {
  if (buffer instanceof ArrayBuffer && buffer.byteLength > 0) {
    msg.payload.recycledBuffer = buffer;
    self.postMessage(msg, [buffer]);
  } else {
    self.postMessage(msg);
  }
}

self.onmessage = function(e) {
  const { type, payload } = e.data;

  if (type === 'reset-bg') {
    bgBuffer = null;
    bgWidth = 0;
    bgHeight = 0;
    wasLaserActive = false;
    lastTriggerTime = 0;
    lastTriggerX = -9999;
    lastTriggerY = -9999;
    resetAdaptiveState();
    return;
  }

  if (type === 'reanchor') {
    reanchorFrames = 2;
    drHighStart = 0;
    continuousLight = false;
    wasLaserActive = false;
    baselineFreezeUntil = 0;
    return;
  }

  if (type === 'detect') {
    const {
      imageData, buffer,
      startX, endX, startY, endY,
      threshold, purity,
      lastShotTimestamp, cooldownMs, now,
      excludeBoxes,
      continuousAdaptEnabled,
      adaptSpeed,
      darkZoneEnabled,
      darkZoneSensitivity,
      telemetryEnabled,
      reanchor
    } = payload || {};

    const boxes = Array.isArray(excludeBoxes) && excludeBoxes.length > 0 ? excludeBoxes : null;
    const adaptOn = continuousAdaptEnabled !== false;
    const darkOn = darkZoneEnabled !== false;
    const wantTelemetry = Boolean(telemetryEnabled);
    const tsNow = Number(now) || 0;

    if (reanchor) {
      reanchorFrames = 2;
      drHighStart = 0;
      continuousLight = false;
      wasLaserActive = false;
      baselineFreezeUntil = 0;
    }

    const transferBuf = buffer instanceof ArrayBuffer ? buffer : null;
    const roiW = endX - startX;
    const roiH = endY - startY;
    const data = transferBuf ? new Uint8ClampedArray(transferBuf) : (imageData && imageData.data);
    if (roiW <= 0 || roiH <= 0 || !data) {
      replyWithBuffer({ type: 'detect-result', payload: { hit: false, triggerRule: null, rejectReason: null } }, transferBuf);
      return;
    }

    const gridW = Math.ceil(roiW / 2);
    const gridH = Math.ceil(roiH / 2);
    const gridLen = gridW * gridH * 3;

    // Inicializa o buffer de fundo e estatísticas da ROI na primeira leitura
    if (!bgBuffer || bgWidth !== gridW || bgHeight !== gridH || bgBuffer.length !== gridLen) {
      bgBuffer = new Float32Array(gridLen);
      bgWidth = gridW;
      bgHeight = gridH;
      wasLaserActive = false;
      resetAdaptiveState();
      copyFrameToBgAndAmbient(data, roiW, roiH, boxes, startX, startY);
      const out = { hit: false, triggerRule: null, rejectReason: 'REANCHOR' };
      if (wantTelemetry) {
        out.telemetry = {
          r: Math.round(ambientMeanR),
          deltaR: 0,
          deltaG: 0,
          pureza: 0,
          limiar: clamp((Number(threshold) || 210) - 25, 105, 230),
          minDeltaR: clamp(((Number(threshold) || 210) - 120) * 0.16, 10, 24),
          baselineState: 'REANCHORING',
          triggerRule: null,
          rejectReason: 'REANCHOR'
        };
      }
      replyWithBuffer({ type: 'detect-result', payload: out }, transferBuf);
      return;
    }

    // Reancoragem em transição brusca (equivalente a ledTransitionSamples no TCS34725)
    if (reanchorFrames > 0) {
      reanchorFrames--;
      copyFrameToBgAndAmbient(data, roiW, roiH, boxes, startX, startY);
      wasLaserActive = false;
      drHighStart = 0;
      continuousLight = false;
      baselineFreezeUntil = 0;
      const out = { hit: false, triggerRule: null, rejectReason: 'REANCHOR' };
      if (wantTelemetry) {
        out.telemetry = {
          r: Math.round(ambientMeanR),
          deltaR: 0,
          deltaG: 0,
          pureza: 0,
          limiar: clamp((Number(threshold) || 210) - 25, 105, 230),
          minDeltaR: clamp(((Number(threshold) || 210) - 120) * 0.16, 10, 24),
          baselineState: 'REANCHORING',
          triggerRule: null,
          rejectReason: 'REANCHOR'
        };
      }
      replyWithBuffer({ type: 'detect-result', payload: out }, transferBuf);
      return;
    }

    // Limiares base dos sliders + piso dinâmico contínuo (quando ativo)
    const rawThresh = Number(threshold) || 210;
    const rawPurity = Number(purity) || 38;
    const effThreshSlider = clamp(rawThresh - 25, 105, 230);
    const effPuritySlider = clamp(rawPurity * 0.45, 6, 35);
    const minDeltaRSlider = clamp((rawThresh - 120) * 0.16, 10, 24);

    const sensNorm = clamp(((darkZoneSensitivity !== undefined ? Number(darkZoneSensitivity) : 50) - 50) / 50, -1, 1);
    const darkBaseDelta = 22 - sensNorm * 5;
    const darkBasePurity = 14 - sensNorm * 3;
    const darkMinRDyn = clamp(95 - sensNorm * 10, 78, 120);

    let effThreshDyn = effThreshSlider;
    let minDeltaRDyn = minDeltaRSlider;
    let effPurityDyn = effPuritySlider;
    let darkMinDeltaRDyn = darkBaseDelta;
    let darkMinPurityDyn = darkBasePurity;

    if (adaptOn && ambientInitialized) {
      effThreshDyn = clamp(Math.max(effThreshSlider, ambientMeanR + 15), 105, 245);
      minDeltaRDyn = clamp(Math.max(minDeltaRSlider, noiseFloorDeltaR * 2.2 + 6), 10, 48);
      effPurityDyn = clamp(Math.max(effPuritySlider, noiseFloorPurity + 6), 8, 60);
      darkMinDeltaRDyn = clamp(Math.max(darkBaseDelta, noiseFloorDarkDeltaR * 2.2 + 8), 16, 55);
      darkMinPurityDyn = clamp(Math.max(darkBasePurity, noiseFloorDarkPurity + 6), 11, 45);
    }

    const effPurity075 = effPurityDyn * 0.75;
    const fastEarlySkipR = darkOn ? Math.min(90, darkMinRDyn) : effThreshDyn;
    const fastEarlySkipDelta = Math.min(10, minDeltaRDyn);
    const rowStride = roiW * 4;

    let weightedX = 0;
    let weightedY = 0;
    let totalWeight = 0;
    let hitCount = 0;
    let redHitCount = 0;
    let darkHitCount = 0;
    let satHitCount = 0;
    let peakDarkDeltaR = 0;
    let maxR = 0;

    // Estatísticas globais da ROI e piso de ruído (1 única passagem)
    let frameSumR = 0, frameSumG = 0, frameSumB = 0, framePixels = 0;
    let lightSampleCount = 0, lightSumDeltaR = 0, lightSumPurity = 0;
    let darkSampleCount = 0, darkSumDeltaR = 0, darkSumPurity = 0;
    let propRejectedCount = 0;
    let highDeltaSeen = false;

    // Pico de observabilidade para Serial Plotter
    let peakScore = -1;
    let peakR = 0;
    let peakDeltaR = 0;
    let peakDeltaG = 0;
    let peakPurity = 0;

    let gIdx = 0;
    for (let y = 0; y < roiH; y += 2) {
      const rowOffset = y * rowStride;
      const absY = startY + y;
      for (let x = 0; x < roiW; x += 2) {
        if (boxes) {
          const absX = startX + x;
          let inExcluded = false;
          for (let b = 0; b < boxes.length; b++) {
            const box = boxes[b];
            if (absX >= box.minX && absX <= box.maxX && absY >= box.minY && absY <= box.maxY) {
              inExcluded = true;
              break;
            }
          }
          if (inExcluded) {
            gIdx += 3;
            continue;
          }
        }

        const idx = rowOffset + (x * 4);
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];

        frameSumR += r;
        frameSumG += g;
        frameSumB += b;
        framePixels++;

        const prevR = bgBuffer[gIdx];
        const prevG = bgBuffer[gIdx + 1];
        const prevB = bgBuffer[gIdx + 2];

        const deltaR = r - prevR;
        const deltaG = g - prevG;
        const deltaB = b - prevB;
        const rgDiff = r - g;
        const rbDiff = r - b;
        const minPurity = rgDiff < rbDiff ? rgDiff : rbDiff;

        if (deltaR > peakScore) {
          peakScore = deltaR;
          peakR = r;
          peakDeltaR = deltaR;
          peakDeltaG = deltaG;
          peakPurity = minPurity;
        }

        // Early-skip para pixels sem salto mínimo de vermelho
        if (r < fastEarlySkipR || deltaR < fastEarlySkipDelta) {
          const posDr = deltaR > 0 ? deltaR : 0;
          const posPur = minPurity > 0 ? minPurity : 0;
          if (prevR < 135) {
            darkSampleCount++;
            darkSumDeltaR += posDr;
            darkSumPurity += posPur;
          } else {
            lightSampleCount++;
            lightSumDeltaR += posDr;
            lightSumPurity += posPur;
          }
          const alpha = continuousLight ? 0.50 : ((deltaR > 8 && rgDiff > 8) ? 0.05 : 0.18);
          const keep = 1 - alpha;
          bgBuffer[gIdx] = prevR * keep + r * alpha;
          bgBuffer[gIdx + 1] = prevG * keep + g * alpha;
          bgBuffer[gIdx + 2] = prevB * keep + b * alpha;
          gIdx += 3;
          continue;
        }

        // Filtro proporcional + dominância multiplicativa (TCS34725)
        const nonPropRed = !isProportional(deltaR, deltaG, PROPORTIONAL_TOL_RED) &&
                           !isProportional(deltaR, deltaB, PROPORTIONAL_TOL_RED) &&
                           deltaR > (deltaG > 0 ? deltaG : 0) * LASER_DOMINANCE_RED &&
                           deltaR > (deltaB > 0 ? deltaB : 0) * 1.20;

        // 1. Ponto vermelho puro com variação temporal positiva
        const isRedLaser = (
          r >= effThreshDyn &&
          rgDiff >= effPurityDyn &&
          rbDiff >= effPurity075 &&
          deltaR >= minDeltaRDyn &&
          (deltaR - deltaG) >= 3 &&
          nonPropRed
        );

        // 2. Dark Zone dinâmica + anti-proporcionalidade + dominância espectral
        const darkMaxOtherDelta = deltaG > deltaB ? (deltaG > 0 ? deltaG : 0) : (deltaB > 0 ? deltaB : 0);
        const nonPropDark = !isProportional(deltaR, deltaG, PROPORTIONAL_TOL_DARK) &&
                            !isProportional(deltaR, deltaB, PROPORTIONAL_TOL_DARK) &&
                            deltaR > darkMaxOtherDelta * LASER_DOMINANCE_DARK;

        const isDarkZoneLaser = darkOn && (
          prevR < 135 &&
          r >= darkMinRDyn &&
          deltaR >= darkMinDeltaRDyn &&
          rgDiff >= darkMinPurityDyn &&
          rbDiff >= darkMinPurityDyn &&
          (deltaR - deltaG) >= 10 &&
          (deltaR - deltaB) >= 10 &&
          nonPropDark
        );

        // 3. Núcleo super-brilhante saturado sobre papel branco claro (permite leve subida de G à queima-roupa)
        const nonPropSat = !isProportional(deltaR, deltaG, PROPORTIONAL_TOL_SAT) &&
                           !isProportional(deltaR, deltaB, PROPORTIONAL_TOL_SAT) &&
                           deltaR > (deltaG > 0 ? deltaG : 0) * LASER_DOMINANCE_SAT &&
                           deltaR > (deltaB > 0 ? deltaB : 0) * LASER_DOMINANCE_SAT;

        const isSaturatedCore = (
          r >= 235 &&
          deltaR >= 14 &&
          rgDiff >= 14 &&
          rbDiff >= 16 &&
          (deltaR - deltaG) >= 14 &&
          (deltaR - deltaB) >= 14 &&
          nonPropSat
        );

        if (isRedLaser || isDarkZoneLaser || isSaturatedCore) {
          highDeltaSeen = true;
          const weight = Math.max(1, deltaR + rgDiff);
          weightedX += (startX + x) * weight;
          weightedY += (startY + y) * weight;
          totalWeight += weight;
          hitCount++;
          if (isRedLaser) redHitCount++;
          if (isSaturatedCore) satHitCount++;
          if (isDarkZoneLaser) {
            darkHitCount++;
            if (deltaR > peakDarkDeltaR) peakDarkDeltaR = deltaR;
          }
          if (r > maxR) maxR = r;
          if (deltaR >= peakScore - 1e-6) {
            peakR = r;
            peakDeltaR = deltaR;
            peakDeltaG = deltaG;
            peakPurity = minPurity;
          }
        } else {
          // Detecta rejeição especificamente por proporcionalidade / luz branca
          if (deltaR >= minDeltaRDyn && (isProportional(deltaR, deltaG, PROPORTIONAL_TOL_RED) || isProportional(deltaR, deltaB, PROPORTIONAL_TOL_RED))) {
            propRejectedCount++;
          }
          const posDr = deltaR > 0 ? deltaR : 0;
          const posPur = minPurity > 0 ? minPurity : 0;
          if (prevR < 135) {
            darkSampleCount++;
            darkSumDeltaR += posDr;
            darkSumPurity += posPur;
          } else {
            lightSampleCount++;
            lightSumDeltaR += posDr;
            lightSumPurity += posPur;
          }
          // Desacelera absorção de halos vermelhos fracos para não mascarar o próximo disparo rápido no mesmo ponto
          const alpha = continuousLight ? 0.50 : ((deltaR > 8 && rgDiff > 8) ? 0.05 : 0.18);
          const keep = 1 - alpha;
          bgBuffer[gIdx] = prevR * keep + r * alpha;
          bgBuffer[gIdx + 1] = prevG * keep + g * alpha;
          bgBuffer[gIdx + 2] = prevB * keep + b * alpha;
        }

        gIdx += 3;
      }
    }

    // Análise de deslocamento global de luminância da ROI
    const frameMeanR = framePixels > 0 ? (frameSumR / framePixels) : ambientMeanR;
    const frameMeanG = framePixels > 0 ? (frameSumG / framePixels) : ambientMeanG;
    const frameMeanB = framePixels > 0 ? (frameSumB / framePixels) : ambientMeanB;

    const meanShiftR = ambientInitialized ? (frameMeanR - ambientMeanR) : 0;
    const meanShiftG = ambientInitialized ? (frameMeanG - ambientMeanG) : 0;
    const meanShiftB = ambientInitialized ? (frameMeanB - ambientMeanB) : 0;
    const absGlobalShift = Math.max(Math.abs(meanShiftR), Math.abs(meanShiftG), Math.abs(meanShiftB));

    const isAbruptGlobalJump = adaptOn && ambientInitialized && (absGlobalShift >= 26 || hitCount > 1500);
    const isModerateGlobalShift = adaptOn && ambientInitialized && !isAbruptGlobalJump && (absGlobalShift >= 11 && Math.abs(meanShiftR - meanShiftG) < 12);

    if (isAbruptGlobalJump) {
      reanchorFrames = 0;
      copyFrameToBgAndAmbient(data, roiW, roiH, boxes, startX, startY);
      wasLaserActive = false;
      drHighStart = 0;
      continuousLight = false;
      baselineFreezeUntil = 0;
      const out = { hit: false, triggerRule: null, rejectReason: 'SHIFT', hitCount, maxR };
      if (wantTelemetry) {
        out.telemetry = {
          r: Math.round(peakR || frameMeanR),
          deltaR: +peakDeltaR.toFixed(1),
          deltaG: +peakDeltaG.toFixed(1),
          pureza: +peakPurity.toFixed(1),
          limiar: +effThreshDyn.toFixed(1),
          minDeltaR: +minDeltaRDyn.toFixed(1),
          baselineState: 'REANCHORING',
          triggerRule: null,
          rejectReason: 'SHIFT'
        };
      }
      replyWithBuffer({ type: 'detect-result', payload: out }, transferBuf);
      return;
    }

    // Controle de luz contínua (TCS34725 CONTINUOUS_MAX_MS)
    if (adaptOn && highDeltaSeen && hitCount >= 1 && hitCount <= 1500) {
      if (drHighStart === 0) {
        drHighStart = tsNow;
      } else if (tsNow - drHighStart > CONTINUOUS_MAX_MS) {
        continuousLight = true;
      }
    } else if (hitCount === 0) {
      drHighStart = 0;
      continuousLight = false;
    }

    if (continuousLight || isModerateGlobalShift) {
      accelerateBgConvergence(data, roiW, roiH, 0.45);
      if (isModerateGlobalShift && ambientInitialized) {
        ambientMeanR = ambientMeanR * 0.55 + frameMeanR * 0.45;
        ambientMeanG = ambientMeanG * 0.55 + frameMeanG * 0.45;
        ambientMeanB = ambientMeanB * 0.55 + frameMeanB * 0.45;
      }
    }

    const minHumanSplitMs = 110;
    const effectiveCooldown = Math.max(minHumanSplitMs, Number(cooldownMs) || minHumanSplitMs);
    const minSpotDist = Math.max(14, Math.round(roiW * 0.045));

    let rejectReason = null;
    let triggerRule = null;

    if (isModerateGlobalShift) {
      wasLaserActive = false;
      rejectReason = 'SHIFT';
    } else if (continuousLight) {
      wasLaserActive = false;
      rejectReason = 'CONT';
    } else if (hitCount >= 1 && hitCount <= 1500 && totalWeight > 0) {
      const isDarkOnly = (redHitCount === 0 && satHitCount === 0);
      const darkCoherenceOk = !isDarkOnly || darkHitCount >= 2 || peakDarkDeltaR >= (darkMinDeltaRDyn * 1.45);

      if (!darkCoherenceOk) {
        wasLaserActive = false;
        rejectReason = 'DARK_1PX';
      } else {
        const camX = Math.round(weightedX / totalWeight);
        const camY = Math.round(weightedY / totalWeight);

        const refTime = Math.max(Number(lastShotTimestamp) || 0, lastTriggerTime || 0);
        const dt = refTime > 0 ? (tsNow - refTime) : 9999;
        const dist = Math.hypot(camX - lastTriggerX, camY - lastTriggerY);

        // Bloqueia continuação do mesmo pulso ou arrasto de gatilho (< 120ms)
        const isSameSpotPulse = wasLaserActive && dist < minSpotDist && dt < 200;
        const isNewRapidDifferentSpot = dist >= minSpotDist && dt >= 120;
        const shouldFire = (dt >= effectiveCooldown && !isSameSpotPulse) || isNewRapidDifferentSpot;

        wasLaserActive = true;
        baselineFreezeUntil = Math.max(baselineFreezeUntil, tsNow + 150);

        if (isNewRapidDifferentSpot) {
          drHighStart = tsNow;
        }

        if (shouldFire) {
          triggerRule = redHitCount > 0 ? 'RED' : (satHitCount > 0 ? 'SAT' : 'DARK');
          lastTriggerTime = tsNow;
          lastTriggerX = camX;
          lastTriggerY = camY;
          const out = {
            hit: true,
            camX,
            camY,
            hitCount,
            maxR,
            triggerRule,
            rejectReason: null
          };
          if (wantTelemetry) {
            out.telemetry = {
              r: Math.round(peakR || maxR),
              deltaR: +peakDeltaR.toFixed(1),
              deltaG: +peakDeltaG.toFixed(1),
              pureza: +peakPurity.toFixed(1),
              limiar: +(triggerRule === 'DARK' ? darkMinDeltaRDyn : effThreshDyn).toFixed(1),
              minDeltaR: +(triggerRule === 'DARK' ? darkMinDeltaRDyn : minDeltaRDyn).toFixed(1),
              baselineState: 'FROZEN',
              triggerRule,
              rejectReason: null
            };
          }
          replyWithBuffer({ type: 'detect-result', payload: out }, transferBuf);
          return;
        } else {
          rejectReason = 'COOL';
        }
      }
    } else {
      // Laser apagou ou dispersão macroscópica de ruído -> rearma sem disparar
      wasLaserActive = false;
      if (hitCount > 1500) {
        rejectReason = 'SHIFT';
      } else if (propRejectedCount > 0) {
        rejectReason = 'PROP';
      }
    }

    // Atualiza estatísticas contínuas da ROI somente fora da janela de congelamento e sem pulso/deslocamento
    const frozen = tsNow <= baselineFreezeUntil || hitCount > 0;
    if (adaptOn && !frozen && !continuousLight && !isModerateGlobalShift) {
      const a = getAdaptAlpha(adaptSpeed);
      const k = 1 - a;
      if (!ambientInitialized) {
        ambientMeanR = frameMeanR;
        ambientMeanG = frameMeanG;
        ambientMeanB = frameMeanB;
        ambientInitialized = true;
      } else {
        ambientMeanR = ambientMeanR * k + frameMeanR * a;
        ambientMeanG = ambientMeanG * k + frameMeanG * a;
        ambientMeanB = ambientMeanB * k + frameMeanB * a;
      }
      if (lightSampleCount > 0) {
        const frameLightDr = lightSumDeltaR / lightSampleCount;
        const frameLightPur = lightSumPurity / lightSampleCount;
        noiseFloorDeltaR = noiseFloorDeltaR * k + frameLightDr * a;
        noiseFloorPurity = noiseFloorPurity * k + frameLightPur * a;
      }
      if (darkSampleCount > 0) {
        const frameDarkDr = darkSumDeltaR / darkSampleCount;
        const frameDarkPur = darkSumPurity / darkSampleCount;
        noiseFloorDarkDeltaR = noiseFloorDarkDeltaR * k + frameDarkDr * a;
        noiseFloorDarkPurity = noiseFloorDarkPurity * k + frameDarkPur * a;
      }
    }

    const baselineState = reanchorFrames > 0
      ? 'REANCHORING'
      : (frozen ? 'FROZEN' : 'TRACKING');

    const out = {
      hit: false,
      triggerRule: null,
      rejectReason
    };
    if (wantTelemetry) {
      out.telemetry = {
        r: Math.round(peakR || frameMeanR),
        deltaR: +peakDeltaR.toFixed(1),
        deltaG: +peakDeltaG.toFixed(1),
        pureza: +peakPurity.toFixed(1),
        limiar: +effThreshDyn.toFixed(1),
        minDeltaR: +minDeltaRDyn.toFixed(1),
        baselineState,
        triggerRule: null,
        rejectReason
      };
    }

    replyWithBuffer({ type: 'detect-result', payload: out }, transferBuf);
  }
};
