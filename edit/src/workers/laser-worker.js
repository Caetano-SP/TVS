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

let excludeMask = null;
let excludeMaskHasHits = false;
let excludeMaskStartX = -1;
let excludeMaskStartY = -1;
let excludeMaskGridW = 0;
let excludeMaskGridH = 0;
let excludeMaskBoxesCount = -1;
let excludeMaskCoords = new Float32Array(32); // ate 8 caixas sem alocacao por frame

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
let consecutiveHighFrames = 0;
let reanchorFrames = 0;
let accelNextFrame = false;
let lastFrameTs = 0;
let offscreenCanvas = null;
let offscreenCtx = null;
let offscreenCanvasW = 0;
let offscreenCanvasH = 0;
let lastOffscreenFrameTs = 0;
let aeMeanShiftEmaR = 0;
let aeMeanShiftEmaG = 0;
let aeMeanShiftEmaB = 0;

const TAU_BG_NORMAL_MS = 335;
const TAU_BG_HALO_MS = 1300;
const TAU_BG_CONT_MS = 96;
const TAU_BG_ACCEL_MS = 111;
const TAU_ADAPT_SLOW_MS = 3300;
const TAU_ADAPT_NORMAL_MS = 1300;
const TAU_ADAPT_FAST_MS = 633;

function alphaFromDt(dtMs, tauMs) {
  return 1.0 - Math.exp(-dtMs / tauMs);
}

const PROPORTIONAL_TOL_RED = 0.38;
const PROPORTIONAL_TOL_DARK = 0.42;
const PROPORTIONAL_TOL_SAT = 0.30;
const ONE_MINUS_TOL_RED = 1.0 - PROPORTIONAL_TOL_RED;
const ONE_MINUS_TOL_DARK = 1.0 - PROPORTIONAL_TOL_DARK;
const ONE_MINUS_TOL_SAT = 1.0 - PROPORTIONAL_TOL_SAT;
const LASER_DOMINANCE_RED = 1.30;
const LASER_DOMINANCE_DARK = 1.40;
const LASER_DOMINANCE_SAT = 1.25;
const CONTINUOUS_MAX_MS = 220;
const SHIFT_FRACTION = 0.025;
let cachedShiftMaxHits = 1500;

function clamp(val, minVal, maxVal) {
  return val < minVal ? minVal : (val > maxVal ? maxVal : val);
}

/**
 * Filtro proporcional sem divisao (mn >= mx * (1 - tol)), inspirado em proporcional(a, b, tol) do TCS34725.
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
  return mn >= mx * (1.0 - tol);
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
  consecutiveHighFrames = 0;
  reanchorFrames = 0;
  accelNextFrame = false;
  lastFrameTs = 0;
  aeMeanShiftEmaR = 0;
  aeMeanShiftEmaG = 0;
  aeMeanShiftEmaB = 0;
}

function ensureExcludeMask(gridW, gridH, boxes, startX, startY) {
  const boxCount = boxes ? boxes.length : 0;
  if (boxCount === 0) {
    excludeMaskHasHits = false;
    excludeMaskBoxesCount = 0;
    return;
  }
  const maskLen = gridW * gridH;
  if (excludeMaskCoords.length < boxCount * 4) {
    excludeMaskCoords = new Float32Array(boxCount * 4);
  }
  let unchanged = (
    excludeMask &&
    excludeMask.length === maskLen &&
    excludeMaskStartX === startX &&
    excludeMaskStartY === startY &&
    excludeMaskGridW === gridW &&
    excludeMaskGridH === gridH &&
    excludeMaskBoxesCount === boxCount
  );
  if (unchanged) {
    for (let b = 0, c = 0; b < boxCount; b++, c += 4) {
      const box = boxes[b];
      if (excludeMaskCoords[c] !== box.minX ||
          excludeMaskCoords[c + 1] !== box.maxX ||
          excludeMaskCoords[c + 2] !== box.minY ||
          excludeMaskCoords[c + 3] !== box.maxY) {
        unchanged = false;
        break;
      }
    }
    if (unchanged) return;
  }

  if (!excludeMask || excludeMask.length !== maskLen) {
    excludeMask = new Uint8Array(maskLen);
  } else {
    excludeMask.fill(0);
  }
  excludeMaskStartX = startX;
  excludeMaskStartY = startY;
  excludeMaskGridW = gridW;
  excludeMaskGridH = gridH;
  excludeMaskBoxesCount = boxCount;

  let anyHit = false;
  for (let b = 0, c = 0; b < boxCount; b++, c += 4) {
    const box = boxes[b];
    excludeMaskCoords[c] = box.minX;
    excludeMaskCoords[c + 1] = box.maxX;
    excludeMaskCoords[c + 2] = box.minY;
    excludeMaskCoords[c + 3] = box.maxY;

    const gxStart = Math.max(0, Math.ceil((box.minX - startX) * 0.5));
    const gxEnd = Math.min(gridW - 1, Math.floor((box.maxX - startX) * 0.5));
    const gyStart = Math.max(0, Math.ceil((box.minY - startY) * 0.5));
    const gyEnd = Math.min(gridH - 1, Math.floor((box.maxY - startY) * 0.5));
    if (gxEnd < gxStart || gyEnd < gyStart) continue;
    anyHit = true;
    for (let gy = gyStart; gy <= gyEnd; gy++) {
      excludeMask.fill(1, gy * gridW + gxStart, gy * gridW + gxEnd + 1);
    }
  }
  excludeMaskHasHits = anyHit;
}

function copyFrameToBgAndAmbient(data, roiW, roiH) {
  const rowStride = roiW * 4;
  let gIdx = 0;
  let pIdx = 0;
  let sumR = 0, sumG = 0, sumB = 0, count = 0;
  const hasMask = excludeMaskHasHits;
  for (let y = 0; y < roiH; y += 2) {
    const rowOffset = y * rowStride;
    for (let x = 0; x < roiW; x += 2) {
      const idx = rowOffset + (x * 4);
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      bgBuffer[gIdx] = r;
      bgBuffer[gIdx + 1] = g;
      bgBuffer[gIdx + 2] = b;
      if (!hasMask || !excludeMask[pIdx]) {
        sumR += r;
        sumG += g;
        sumB += b;
        count++;
      }
      gIdx += 3;
      pIdx++;
    }
  }
  if (count > 0) {
    ambientMeanR = sumR / count;
    ambientMeanG = sumG / count;
    ambientMeanB = sumB / count;
    ambientInitialized = true;
  }
}

function getAdaptAlpha(adaptSpeed) {
  if (adaptSpeed === 'fast') return 0.10;
  if (adaptSpeed === 'slow') return 0.02;
  return 0.05;
}

function workerPerfNowMs() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function replyWithBuffer(msg, _buffer, detectStartMs) {
  if (msg && msg.payload && typeof detectStartMs === 'number' && detectStartMs > 0) {
    msg.payload.workerMs = +Math.max(0, workerPerfNowMs() - detectStartMs).toFixed(3);
  }
  self.postMessage(msg);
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
    lastOffscreenFrameTs = 0;
    resetAdaptiveState();
    return;
  }

  if (type === 'reanchor') {
    reanchorFrames = 2;
    drHighStart = 0;
    continuousLight = false;
    consecutiveHighFrames = 0;
    wasLaserActive = false;
    baselineFreezeUntil = 0;
    lastFrameTs = 0;
    return;
  }

  if (type === 'detect') {
    const tDetectStart = workerPerfNowMs();
    const {
      imageData, buffer, bitmap, isFlipped,
      startX, endX, startY, endY,
      threshold, purity,
      lastShotTimestamp, cooldownMs, now,
      excludeBoxes,
      continuousAdaptEnabled,
      adaptSpeed,
      darkZoneEnabled,
      darkZoneSensitivity,
      telemetryEnabled,
      reanchor,
      relativeShiftThreshold,
      frameTs,
      dtNormalizedEma,
      aeAutoMode
    } = payload || {};

    const boxes = Array.isArray(excludeBoxes) && excludeBoxes.length > 0 ? excludeBoxes : null;
    const adaptOn = continuousAdaptEnabled !== false;
    const darkOn = darkZoneEnabled !== false;
    const wantTelemetry = Boolean(telemetryEnabled);
    const tsNow = Number(now) || 0;
    const useDtNorm = dtNormalizedEma !== false;
    const rawFrameTs = Number(frameTs) || tsNow;

    if (bitmap) {
      if (lastOffscreenFrameTs > 0 && rawFrameTs > 0 && rawFrameTs < lastOffscreenFrameTs) {
        if (typeof bitmap.close === 'function') bitmap.close();
        replyWithBuffer({ type: 'detect-result', payload: { hit: false, droppedStale: true, triggerRule: null, rejectReason: null } }, null, tDetectStart);
        return;
      }
      if (rawFrameTs > 0) lastOffscreenFrameTs = rawFrameTs;
    }

    const dtMs = (useDtNorm && lastFrameTs > 0 && rawFrameTs > lastFrameTs)
      ? clamp(rawFrameTs - lastFrameTs, 5, 250)
      : 66.6667;
    lastFrameTs = rawFrameTs;

    if (reanchor) {
      reanchorFrames = 2;
      drHighStart = 0;
      continuousLight = false;
      consecutiveHighFrames = 0;
      wasLaserActive = false;
      baselineFreezeUntil = 0;
    }

    const transferBuf = buffer instanceof ArrayBuffer ? buffer : null;
    const roiW = endX - startX;
    const roiH = endY - startY;
    let data = transferBuf ? new Uint8ClampedArray(transferBuf) : (imageData && imageData.data);
    if (!data && bitmap) {
      if (typeof OffscreenCanvas === 'undefined' || roiW <= 0 || roiH <= 0) {
        if (typeof bitmap.close === 'function') bitmap.close();
        replyWithBuffer({ type: 'detect-result', payload: { hit: false, offscreenUnsupported: true, triggerRule: null, rejectReason: null } }, null, tDetectStart);
        return;
      }
      try {
        if (!offscreenCanvas || offscreenCanvasW !== roiW || offscreenCanvasH !== roiH) {
          offscreenCanvas = new OffscreenCanvas(roiW, roiH);
          offscreenCtx = offscreenCanvas.getContext('2d', { willReadFrequently: true });
          offscreenCanvasW = roiW;
          offscreenCanvasH = roiH;
        }
        if (!offscreenCtx) {
          if (typeof bitmap.close === 'function') bitmap.close();
          replyWithBuffer({ type: 'detect-result', payload: { hit: false, offscreenUnsupported: true, triggerRule: null, rejectReason: null } }, null, tDetectStart);
          return;
        }
        if (isFlipped) {
          offscreenCtx.save();
          offscreenCtx.translate(roiW, 0);
          offscreenCtx.scale(-1, 1);
          offscreenCtx.drawImage(bitmap, 0, 0, roiW, roiH);
          offscreenCtx.restore();
        } else {
          offscreenCtx.drawImage(bitmap, 0, 0, roiW, roiH);
        }
        if (typeof bitmap.close === 'function') bitmap.close();
        data = offscreenCtx.getImageData(0, 0, roiW, roiH).data;
      } catch (_) {
        if (typeof bitmap.close === 'function') bitmap.close();
        replyWithBuffer({ type: 'detect-result', payload: { hit: false, offscreenUnsupported: true, triggerRule: null, rejectReason: null } }, null, tDetectStart);
        return;
      }
    }
    if (roiW <= 0 || roiH <= 0 || !data) {
      replyWithBuffer({ type: 'detect-result', payload: { hit: false, triggerRule: null, rejectReason: null } }, transferBuf, tDetectStart);
      return;
    }

    const gridW = Math.ceil(roiW / 2);
    const gridH = Math.ceil(roiH / 2);
    const gridLen = gridW * gridH * 3;
    ensureExcludeMask(gridW, gridH, boxes, startX, startY);

    // Inicializa o buffer de fundo e estatísticas da ROI na primeira leitura
    if (!bgBuffer || bgWidth !== gridW || bgHeight !== gridH || bgBuffer.length !== gridLen) {
      bgBuffer = new Float32Array(gridLen);
      bgWidth = gridW;
      bgHeight = gridH;
      cachedShiftMaxHits = Math.max(250, Math.round((gridW * gridH) * SHIFT_FRACTION));
      wasLaserActive = false;
      resetAdaptiveState();
      copyFrameToBgAndAmbient(data, roiW, roiH);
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
      replyWithBuffer({ type: 'detect-result', payload: out }, transferBuf, tDetectStart);
      return;
    }

    // Reancoragem em transição brusca (equivalente a ledTransitionSamples no TCS34725)
    if (reanchorFrames > 0) {
      reanchorFrames--;
      accelNextFrame = false;
      copyFrameToBgAndAmbient(data, roiW, roiH);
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
      replyWithBuffer({ type: 'detect-result', payload: out }, transferBuf, tDetectStart);
      return;
    }

    // Limiares base dos sliders + piso dinâmico contínuo (quando ativo)
    const rawThresh = Number(threshold) || 210;
    const rawPurity = Number(purity) || 38;
    const redThresholdFromSlider = clamp(rawThresh - 25, 105, 230);
    const redPurityFromSlider = clamp(rawPurity * 0.45, 6, 35);
    const redMinJumpFromSlider = clamp((rawThresh - 120) * 0.16, 10, 24);

    const sensNorm = clamp(((darkZoneSensitivity !== undefined ? Number(darkZoneSensitivity) : 50) - 50) / 50, -1, 1);
    const darkMinJumpFromSlider = 22 - sensNorm * 5;
    const darkPurityFromSlider = 14 - sensNorm * 3;
    const darkMinRedDynamic = clamp(95 - sensNorm * 10, 78, 120);

    let redThresholdDynamic = redThresholdFromSlider;
    let redMinJumpDynamic = redMinJumpFromSlider;
    let redPurityDynamic = redPurityFromSlider;
    let darkMinJumpDynamic = darkMinJumpFromSlider;
    let darkPurityDynamic = darkPurityFromSlider;

    if (adaptOn && ambientInitialized) {
      redThresholdDynamic = clamp(Math.max(redThresholdFromSlider, ambientMeanR + 15), 105, 245);
      redMinJumpDynamic = clamp(Math.max(redMinJumpFromSlider, noiseFloorDeltaR * 2.2 + 6), 10, 48);
      redPurityDynamic = clamp(Math.max(redPurityFromSlider, noiseFloorPurity + 6), 8, 60);
      darkMinJumpDynamic = clamp(Math.max(darkMinJumpFromSlider, noiseFloorDarkDeltaR * 2.2 + 8), 16, 55);
      darkPurityDynamic = clamp(Math.max(darkPurityFromSlider, noiseFloorDarkPurity + 6), 11, 45);
    }

    const redPurityBlueDynamic = redPurityDynamic * 0.75;
    const earlySkipMinRed = darkOn ? Math.min(90, darkMinRedDynamic) : redThresholdDynamic;
    const earlySkipMinJump = Math.min(10, redMinJumpDynamic);
    const rowStride = roiW * 4;

    // Pre-calculo unico por frame das constantes EMA normalizadas por dtMs
    const alphaCont = useDtNorm ? alphaFromDt(dtMs, TAU_BG_CONT_MS) : 0.50;
    const alphaHalo = useDtNorm ? alphaFromDt(dtMs, TAU_BG_HALO_MS) : 0.05;
    const alphaNormal = useDtNorm ? alphaFromDt(dtMs, TAU_BG_NORMAL_MS) : 0.18;
    const alphaAccel = useDtNorm ? alphaFromDt(dtMs, TAU_BG_ACCEL_MS) : 0.45;
    const adaptTauMs = adaptSpeed === 'fast'
      ? TAU_ADAPT_FAST_MS
      : (adaptSpeed === 'slow' ? TAU_ADAPT_SLOW_MS : TAU_ADAPT_NORMAL_MS);
    const alphaStats = useDtNorm ? alphaFromDt(dtMs, adaptTauMs) : getAdaptAlpha(adaptSpeed);

    // Perfil AE:AUTO: estima deslocamento global de curto prazo (stride 8x8) para neutralizar ganho/flicker
    let aeCompR = 0;
    let aeCompG = 0;
    let aeCompB = 0;
    if (aeAutoMode === true && adaptOn && ambientInitialized) {
      let preDr = 0, preDg = 0, preDb = 0, preCnt = 0;
      for (let gy = 0; gy < gridH; gy += 4) {
        const y = gy * 2;
        const rowOffset = y * rowStride;
        const gRowOff = gy * gridW * 3;
        for (let gx = 0; gx < gridW; gx += 4) {
          const idx = rowOffset + (gx * 8);
          const gi = gRowOff + (gx * 3);
          preDr += (data[idx] - bgBuffer[gi]);
          preDg += (data[idx + 1] - bgBuffer[gi + 1]);
          preDb += (data[idx + 2] - bgBuffer[gi + 2]);
          preCnt++;
        }
      }
      if (preCnt > 0) {
        const estR = preDr / preCnt;
        const estG = preDg / preCnt;
        const estB = preDb / preCnt;
        const maxEst = Math.max(Math.abs(estR), Math.abs(estG), Math.abs(estB));
        const neutralEst = Math.abs(estR - estG) < 10 && Math.abs(estR - estB) < 12;
        if (neutralEst && maxEst < 24) {
          aeMeanShiftEmaR = aeMeanShiftEmaR * 0.15 + estR * 0.85;
          aeMeanShiftEmaG = aeMeanShiftEmaG * 0.15 + estG * 0.85;
          aeMeanShiftEmaB = aeMeanShiftEmaB * 0.15 + estB * 0.85;
          if (Math.abs(aeMeanShiftEmaR - aeMeanShiftEmaG) < 10 &&
              Math.max(Math.abs(aeMeanShiftEmaR), Math.abs(aeMeanShiftEmaG), Math.abs(aeMeanShiftEmaB)) < 22) {
            aeCompR = aeMeanShiftEmaR;
            aeCompG = aeMeanShiftEmaG;
            aeCompB = aeMeanShiftEmaB;
          }
        } else {
          aeMeanShiftEmaR *= 0.5;
          aeMeanShiftEmaG *= 0.5;
          aeMeanShiftEmaB *= 0.5;
        }
      }
    }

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

    const useAccelAlpha = accelNextFrame;
    accelNextFrame = false;
    const forceSteadyAlpha = useAccelAlpha || continuousLight;
    const steadyAlpha = useAccelAlpha ? alphaAccel : (continuousLight ? alphaCont : alphaNormal);
    const steadyKeep = 1 - steadyAlpha;
    const haloKeep = 1 - alphaHalo;
    const hasExMask = excludeMaskHasHits;
    const exMask = excludeMask;
    const bg = bgBuffer;

    let gIdx = 0;
    let pIdx = 0;
    for (let y = 0; y < roiH; y += 2) {
      const rowOffset = y * rowStride;
      const absY = startY + y;
      for (let x = 0; x < roiW; x += 2, gIdx += 3, pIdx++) {
        if (hasExMask && exMask[pIdx]) {
          continue;
        }

        const idx = rowOffset + (x * 4);
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];

        frameSumR += r;
        frameSumG += g;
        frameSumB += b;
        framePixels++;

        const prevR = bg[gIdx];
        const prevG = bg[gIdx + 1];
        const prevB = bg[gIdx + 2];

        const deltaR = (r - prevR) - aeCompR;
        const deltaG = (g - prevG) - aeCompG;
        const deltaB = (b - prevB) - aeCompB;
        const redOverGreenDiff = r - g;
        const redOverBlueDiff = r - b;
        const minPurity = redOverGreenDiff < redOverBlueDiff ? redOverGreenDiff : redOverBlueDiff;

        if (wantTelemetry && deltaR > peakScore) {
          peakScore = deltaR;
          peakR = r;
          peakDeltaR = deltaR;
          peakDeltaG = deltaG;
          peakPurity = minPurity;
        }

        // Early-skip para pixels sem salto mínimo de vermelho
        if (r < earlySkipMinRed || deltaR < earlySkipMinJump) {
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
          if (!forceSteadyAlpha && deltaR > 8 && redOverGreenDiff > 8) {
            bg[gIdx] = prevR * haloKeep + r * alphaHalo;
            bg[gIdx + 1] = prevG * haloKeep + g * alphaHalo;
            bg[gIdx + 2] = prevB * haloKeep + b * alphaHalo;
          } else {
            bg[gIdx] = prevR * steadyKeep + r * steadyAlpha;
            bg[gIdx + 1] = prevG * steadyKeep + g * steadyAlpha;
            bg[gIdx + 2] = prevB * steadyKeep + b * steadyAlpha;
          }
          continue;
        }

        // Filtro proporcional sem divisao (reutilizado entre RED e propRejectedCount)
        const posDg = deltaG > 0 ? deltaG : 0;
        const posDb = deltaB > 0 ? deltaB : 0;
        const propRedG = deltaG > 0 && (deltaG < deltaR ? (deltaG >= deltaR * ONE_MINUS_TOL_RED) : (deltaR >= deltaG * ONE_MINUS_TOL_RED));
        const propRedB = deltaB > 0 && (deltaB < deltaR ? (deltaB >= deltaR * ONE_MINUS_TOL_RED) : (deltaR >= deltaB * ONE_MINUS_TOL_RED));
        const propRedAny = propRedG || propRedB;

        // 1. Ponto vermelho puro com variação temporal positiva
        const isRedLaser = (
          !propRedAny &&
          r >= redThresholdDynamic &&
          redOverGreenDiff >= redPurityDynamic &&
          redOverBlueDiff >= redPurityBlueDynamic &&
          deltaR >= redMinJumpDynamic &&
          (deltaR - deltaG) >= 3 &&
          deltaR > posDg * LASER_DOMINANCE_RED &&
          deltaR > posDb * 1.20
        );

        // 2. Dark Zone dinâmica + anti-proporcionalidade + dominância espectral (curto-circuito nos limiares antes da proporcionalidade)
        let isDarkZoneLaser = false;
        if (darkOn && prevR < 135 && r >= darkMinRedDynamic && deltaR >= darkMinJumpDynamic &&
            redOverGreenDiff >= darkPurityDynamic && redOverBlueDiff >= darkPurityDynamic &&
            (deltaR - deltaG) >= 10 && (deltaR - deltaB) >= 10) {
          const darkMaxOther = posDg > posDb ? posDg : posDb;
          if (deltaR > darkMaxOther * LASER_DOMINANCE_DARK) {
            const propDarkG = deltaG > 0 && (deltaG < deltaR ? (deltaG >= deltaR * ONE_MINUS_TOL_DARK) : (deltaR >= deltaG * ONE_MINUS_TOL_DARK));
            const propDarkB = deltaB > 0 && (deltaB < deltaR ? (deltaB >= deltaR * ONE_MINUS_TOL_DARK) : (deltaR >= deltaB * ONE_MINUS_TOL_DARK));
            isDarkZoneLaser = !propDarkG && !propDarkB;
          }
        }

        // 3. Núcleo super-brilhante saturado sobre papel branco claro
        let isSaturatedCore = false;
        if (r >= 235 && deltaR >= 14 && redOverGreenDiff >= 14 && redOverBlueDiff >= 16 &&
            (deltaR - deltaG) >= 14 && (deltaR - deltaB) >= 14 &&
            deltaR > posDg * LASER_DOMINANCE_SAT && deltaR > posDb * LASER_DOMINANCE_SAT) {
          const propSatG = deltaG > 0 && (deltaG < deltaR ? (deltaG >= deltaR * ONE_MINUS_TOL_SAT) : (deltaR >= deltaG * ONE_MINUS_TOL_SAT));
          const propSatB = deltaB > 0 && (deltaB < deltaR ? (deltaB >= deltaR * ONE_MINUS_TOL_SAT) : (deltaR >= deltaB * ONE_MINUS_TOL_SAT));
          isSaturatedCore = !propSatG && !propSatB;
        }

        if (isRedLaser || isDarkZoneLaser || isSaturatedCore) {
          highDeltaSeen = true;
          const weight = Math.max(1, deltaR + redOverGreenDiff);
          weightedX += (startX + x) * weight;
          weightedY += absY * weight;
          totalWeight += weight;
          hitCount++;
          if (isRedLaser) redHitCount++;
          if (isSaturatedCore) satHitCount++;
          if (isDarkZoneLaser) {
            darkHitCount++;
            if (deltaR > peakDarkDeltaR) peakDarkDeltaR = deltaR;
          }
          if (r > maxR) maxR = r;
          if (wantTelemetry && deltaR >= peakScore - 1e-6) {
            peakR = r;
            peakDeltaR = deltaR;
            peakDeltaG = deltaG;
            peakPurity = minPurity;
          }
        } else {
          // Detecta rejeição especificamente por proporcionalidade / luz branca (reutilizando propRedAny)
          if (deltaR >= redMinJumpDynamic && propRedAny) {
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
          if (!forceSteadyAlpha && deltaR > 8 && redOverGreenDiff > 8) {
            bg[gIdx] = prevR * haloKeep + r * alphaHalo;
            bg[gIdx + 1] = prevG * haloKeep + g * alphaHalo;
            bg[gIdx + 2] = prevB * haloKeep + b * alphaHalo;
          } else {
            bg[gIdx] = prevR * steadyKeep + r * steadyAlpha;
            bg[gIdx + 1] = prevG * steadyKeep + g * steadyAlpha;
            bg[gIdx + 2] = prevB * steadyKeep + b * steadyAlpha;
          }
        }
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

    const shiftMaxHits = relativeShiftThreshold === false ? 1500 : cachedShiftMaxHits;
    const isAbruptGlobalJump = adaptOn && ambientInitialized && (absGlobalShift >= 26 || hitCount > shiftMaxHits);
    const isModerateGlobalShift = adaptOn && ambientInitialized && !isAbruptGlobalJump &&
      (aeCompR === 0 && aeCompG === 0 && aeCompB === 0
        ? (absGlobalShift >= 11 && Math.abs(meanShiftR - meanShiftG) < 12)
        : (Math.max(Math.abs(meanShiftR - aeCompR), Math.abs(meanShiftG - aeCompG), Math.abs(meanShiftB - aeCompB)) >= 11 &&
           Math.abs((meanShiftR - aeCompR) - (meanShiftG - aeCompG)) < 12));

    if (isAbruptGlobalJump) {
      reanchorFrames = 0;
      accelNextFrame = false;
      copyFrameToBgAndAmbient(data, roiW, roiH);
      wasLaserActive = false;
      drHighStart = 0;
      continuousLight = false;
      consecutiveHighFrames = 0;
      baselineFreezeUntil = 0;
      const out = { hit: false, triggerRule: null, rejectReason: 'SHIFT', hitCount, maxR };
      if (wantTelemetry) {
        out.telemetry = {
          r: Math.round(peakR || frameMeanR),
          deltaR: +peakDeltaR.toFixed(1),
          deltaG: +peakDeltaG.toFixed(1),
          pureza: +peakPurity.toFixed(1),
          limiar: +redThresholdDynamic.toFixed(1),
          minDeltaR: +redMinJumpDynamic.toFixed(1),
          baselineState: 'REANCHORING',
          triggerRule: null,
          rejectReason: 'SHIFT'
        };
      }
      replyWithBuffer({ type: 'detect-result', payload: out }, transferBuf, tDetectStart);
      return;
    }

    // Controle de luz contínua (TCS34725 CONTINUOUS_MAX_MS + >=4 frames consecutivos em FPS baixo)
    if (adaptOn && highDeltaSeen && hitCount >= 1 && hitCount <= shiftMaxHits) {
      consecutiveHighFrames += 1;
      if (drHighStart === 0) {
        drHighStart = rawFrameTs;
      } else if ((rawFrameTs - drHighStart) > CONTINUOUS_MAX_MS && (!useDtNorm || consecutiveHighFrames >= 4)) {
        continuousLight = true;
      }
    } else if (hitCount === 0) {
      drHighStart = 0;
      continuousLight = false;
      consecutiveHighFrames = 0;
    }

    if (continuousLight || isModerateGlobalShift) {
      // Convergencia acelerada aplicada no passe principal do frame seguinte (sem 2o passe)
      accelNextFrame = true;
      if (isModerateGlobalShift && ambientInitialized) {
        const kAcc = 1 - alphaAccel;
        ambientMeanR = ambientMeanR * kAcc + frameMeanR * alphaAccel;
        ambientMeanG = ambientMeanG * kAcc + frameMeanG * alphaAccel;
        ambientMeanB = ambientMeanB * kAcc + frameMeanB * alphaAccel;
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
    } else if (hitCount >= 1 && hitCount <= shiftMaxHits && totalWeight > 0) {
      const isDarkOnly = (redHitCount === 0 && satHitCount === 0);
      const darkCoherenceOk = !isDarkOnly || darkHitCount >= 2 || peakDarkDeltaR >= (darkMinJumpDynamic * 1.45);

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
              limiar: +(triggerRule === 'DARK' ? darkMinJumpDynamic : redThresholdDynamic).toFixed(1),
              minDeltaR: +(triggerRule === 'DARK' ? darkMinJumpDynamic : redMinJumpDynamic).toFixed(1),
              baselineState: 'FROZEN',
              triggerRule,
              rejectReason: null
            };
          }
          replyWithBuffer({ type: 'detect-result', payload: out }, transferBuf, tDetectStart);
          return;
        } else {
          rejectReason = 'COOL';
        }
      }
    } else {
      // Laser apagou ou dispersão macroscópica de ruído -> rearma sem disparar
      wasLaserActive = false;
      if (hitCount > shiftMaxHits) {
        rejectReason = 'SHIFT';
      } else if (propRejectedCount > 0) {
        rejectReason = 'PROP';
      }
    }

    // Atualiza estatísticas contínuas da ROI somente fora da janela de congelamento e sem pulso/deslocamento
    const frozen = tsNow <= baselineFreezeUntil || hitCount > 0;
    if (adaptOn && !frozen && !continuousLight && !isModerateGlobalShift) {
      const a = alphaStats;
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
        limiar: +redThresholdDynamic.toFixed(1),
        minDeltaR: +redMinJumpDynamic.toFixed(1),
        baselineState,
        triggerRule: null,
        rejectReason
      };
    }

    replyWithBuffer({ type: 'detect-result', payload: out }, transferBuf, tDetectStart);
  }
};
