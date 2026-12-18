/**
 * ArUco Marker Detection Web Worker
 * Executa deteccao estrita (4x4, 5x5, 6x6, 7x7) em paridade com cv2.aruco.detectMarkers
 * usando Transferable ping-pong (devolve o buffer para reciclagem sem churn de GC).
 */

try {
  importScripts("../lib/aruco_dictionaries.js", "../lib/aruco_universal.js");
} catch (e1) {
  try {
    importScripts("/lib/aruco_dictionaries.js", "/lib/aruco_universal.js");
  } catch (e2) {
    console.error("Falha ao carregar scripts do ArUco no Worker:", e2);
  }
}

const detector = typeof ArUcoUniversalDetector !== "undefined" ? new ArUcoUniversalDetector() : null;
let calibrationFrameSeq = 0;
let roiBuffer = null;

function nowMs() {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

function replyWithBuffer(msg, _buffer) {
  self.postMessage(msg);
}

function remapAtlasMarkers(rawMarkers, atlasLayout) {
  if (!atlasLayout || !Array.isArray(atlasLayout.tiles) || atlasLayout.tiles.length === 0) {
    return rawMarkers;
  }
  const mapped = [];
  for (const m of rawMarkers) {
    if (!m || !m.center) continue;
    const cx = m.center.x;
    const cy = m.center.y;
    const tile = atlasLayout.tiles.find(t =>
      cx >= t.dx && cx <= (t.dx + t.dw) &&
      cy >= t.dy && cy <= (t.dy + t.dh)
    );
    if (!tile) continue;
    const scaleX = tile.dw > 0 ? (tile.sw / tile.dw) : 1;
    const scaleY = tile.dh > 0 ? (tile.sh / tile.dh) : 1;
    const scaleAvg = (scaleX + scaleY) * 0.5;
    mapped.push({
      ...m,
      avgSide: (m.avgSide || 0) * scaleAvg,
      center: {
        x: tile.sx + (cx - tile.dx) * scaleX,
        y: tile.sy + (cy - tile.dy) * scaleY
      },
      corners: Array.isArray(m.corners)
        ? m.corners.map(c => ({
            x: tile.sx + (c.x - tile.dx) * scaleX,
            y: tile.sy + (c.y - tile.dy) * scaleY
          }))
        : []
    });
  }
  return mapped;
}

function extractRoiRgba(rgbaData, fullW, fullH, rx0, ry0, rw, rh) {
  const neededBytes = rw * rh * 4;
  if (!roiBuffer || roiBuffer.length < neededBytes) {
    roiBuffer = new Uint8ClampedArray(neededBytes);
  }
  const roiView = roiBuffer.subarray(0, neededBytes);
  const rowBytes = rw * 4;
  for (let row = 0; row < rh; row++) {
    const srcStart = ((ry0 + row) * fullW + rx0) * 4;
    roiView.set(rgbaData.subarray(srcStart, srcStart + rowBytes), row * rowBytes);
  }
  return roiView;
}

function estimateParallelogramMissingCorner(threeMarkers, width, height) {
  const [m0, m1, m2] = threeMarkers;
  const dist2 = (a, b) => {
    const dx = a.center.x - b.center.x;
    const dy = a.center.y - b.center.y;
    return dx * dx + dy * dy;
  };
  const d01 = dist2(m0, m1);
  const d02 = dist2(m0, m2);
  const d12 = dist2(m1, m2);

  let diagA, diagB, pivot, maxD2;
  if (d01 >= d02 && d01 >= d12) {
    diagA = m0; diagB = m1; pivot = m2; maxD2 = d01;
  } else if (d02 >= d01 && d02 >= d12) {
    diagA = m0; diagB = m2; pivot = m1; maxD2 = d02;
  } else {
    diagA = m1; diagB = m2; pivot = m0; maxD2 = d12;
  }

  const predX = diagA.center.x + diagB.center.x - pivot.center.x;
  const predY = diagA.center.y + diagB.center.y - pivot.center.y;
  const avgSide = ((m0.avgSide || 24) + (m1.avgSide || 24) + (m2.avgSide || 24)) / 3;
  if (
    predX < -avgSide || predX > width + avgSide ||
    predY < -avgSide || predY > height + avgSide
  ) {
    return null;
  }

  const diagLen = Math.sqrt(maxD2);
  const roiHalf = Math.min(
    Math.round(Math.max(width, height) * 0.35),
    Math.max(64, Math.round(Math.max(avgSide * 2.6, diagLen * 0.18)))
  );
  return { x: predX, y: predY, half: roiHalf };
}

function estimateKnown5x5MissingCorners(twoMarkers, width, height) {
  const known5x5 = [
    [1, 4, 3, 2],
    [5, 8, 7, 6],
    [9, 12, 11, 10]
  ];
  const [mA, mB] = twoMarkers;
  const roles = known5x5.find(ids => ids.includes(mA.id) && ids.includes(mB.id));
  if (!roles) return [];

  const idxA = roles.indexOf(mA.id); // 0:TL, 1:TR, 2:BR, 3:BL
  const idxB = roles.indexOf(mB.id);
  const avgSide = ((mA.avgSide || 24) + (mB.avgSide || 24)) / 2;
  const dx = mB.center.x - mA.center.x;
  const dy = mB.center.y - mA.center.y;
  const dist = Math.hypot(dx, dy);
  if (dist < avgSide * 1.1) return [];

  const diff = (idxB - idxA + 4) % 4;
  const rois = [];
  const roiHalf = Math.min(
    Math.round(Math.max(width, height) * 0.32),
    Math.max(64, Math.round(Math.max(avgSide * 2.6, dist * 0.24)))
  );

  // Adjacentes no sentido horario (diff === 1 ou diff === 3)
  if (diff === 1 || diff === 3) {
    const first = diff === 1 ? mA : mB;
    const second = diff === 1 ? mB : mA;
    const firstIdx = diff === 1 ? idxA : idxB;
    const vx = second.center.x - first.center.x;
    const vy = second.center.y - first.center.y;
    // Se primeira aresta for horizontal (TL->TR ou BR->BL), folha tem razao ~1.414 para dentro; senao ~0.707
    const ratio = (firstIdx === 0 || firstIdx === 2) ? 1.4142 : 0.7071;
    const nx = -vy * ratio;
    const ny = vx * ratio;
    rois.push({ x: second.center.x + nx, y: second.center.y + ny, half: roiHalf });
    rois.push({ x: first.center.x + nx, y: first.center.y + ny, half: roiHalf });
  } else if (diff === 2) {
    // Diagonal oposta
    const mx = (mA.center.x + mB.center.x) * 0.5;
    const my = (mA.center.y + mB.center.y) * 0.5;
    const hx = (mB.center.x - mA.center.x) * 0.5;
    const hy = (mB.center.y - mA.center.y) * 0.5;
    rois.push({ x: mx + hy, y: my - hx, half: Math.round(roiHalf * 1.15) });
    rois.push({ x: mx - hy, y: my + hx, half: Math.round(roiHalf * 1.15) });
  }
  return rois.filter(r =>
    r.x >= -avgSide && r.x <= width + avgSide &&
    r.y >= -avgSide && r.y <= height + avgSide
  );
}

function refineMissingMarkersWithRoi(rgbaData, width, height, rawMarkers, markerCache, now, markerCacheTtlMs) {
  if (!detector || typeof detector.detectMarkers !== "function") return rawMarkers;
  if (!Array.isArray(rawMarkers) || rawMarkers.length === 0 || rawMarkers.length >= 4) return rawMarkers;

  const cacheMap = new Map(markerCache || []);
  const dominantDict = pickDominantDictionary(rawMarkers, cacheMap);
  if (!dominantDict) return rawMarkers;

  const liveById = new Map();
  for (const m of rawMarkers) {
    if (m && m.dictionary === dominantDict && !liveById.has(m.id)) {
      liveById.set(m.id, m);
    }
  }

  // Completa ate 3 referencias usando cache recente nao expirado do mesmo dicionario para estimar o 4o canto
  const combinedById = new Map(liveById);
  if (combinedById.size < 3 && cacheMap.size > 0) {
    for (const entry of cacheMap.values()) {
      if (!entry || !entry.marker) continue;
      if (entry.marker.dictionary !== dominantDict) continue;
      if (now - entry.lastSeen > markerCacheTtlMs) continue;
      if (!combinedById.has(entry.marker.id)) {
        combinedById.set(entry.marker.id, entry.marker);
        if (combinedById.size >= 3) break;
      }
    }
  }

  const refMarkers = Array.from(combinedById.values());
  let rois = [];
  if (refMarkers.length === 3) {
    const roi = estimateParallelogramMissingCorner(refMarkers, width, height);
    if (roi) rois = [roi];
  } else if (refMarkers.length === 2 && dominantDict === "DICT_5X5_250") {
    rois = estimateKnown5x5MissingCorners(refMarkers, width, height);
  }

  if (rois.length === 0) return rawMarkers;

  const origCascade = detector.searchCascade;
  const prevDict = detector.activeDictionaryName;
  const merged = rawMarkers.slice();
  const seenLiveIds = new Set(liveById.keys());

  try {
    if (detector.dictionaries && detector.dictionaries[dominantDict]) {
      detector.searchCascade = [dominantDict];
      detector.activeDictionaryName = dominantDict;
    }

    for (const roi of rois) {
      const rx0 = Math.max(0, Math.floor(roi.x - roi.half));
      const ry0 = Math.max(0, Math.floor(roi.y - roi.half));
      const rx1 = Math.min(width, Math.ceil(roi.x + roi.half));
      const ry1 = Math.min(height, Math.ceil(roi.y + roi.half));
      const rw = rx1 - rx0;
      const rh = ry1 - ry0;
      if (rw < 24 || rh < 24) continue;

      const roiView = extractRoiRgba(rgbaData, width, height, rx0, ry0, rw, rh);
      const localMarkers = detector.detectMarkers(roiView, rw, rh);
      for (const m of localMarkers) {
        if (!m || m.dictionary !== dominantDict || seenLiveIds.has(m.id)) continue;
        seenLiveIds.add(m.id);
        merged.push({
          ...m,
          corners: Array.isArray(m.corners)
            ? m.corners.map(c => ({ x: c.x + rx0, y: c.y + ry0 }))
            : [],
          center: m.center ? { x: m.center.x + rx0, y: m.center.y + ry0 } : { x: rx0, y: ry0 }
        });
      }
      if (seenLiveIds.size >= 4) break;
    }
  } finally {
    detector.searchCascade = origCascade;
    if (prevDict && prevDict !== detector.activeDictionaryName) {
      detector.activeDictionaryName = prevDict;
    }
  }

  return merged;
}

function detectForMode(rgbaData, width, height, targetSize, mode, expectedDictionary, isAtlas = false) {
  const isWatchdog = mode === "watchdog";
  const origCascade = detector.searchCascade;
  const prevDict = detector.activeDictionaryName;

  if (isWatchdog && expectedDictionary && detector.dictionaries && detector.dictionaries[expectedDictionary]) {
    detector.searchCascade = [expectedDictionary];
    detector.activeDictionaryName = expectedDictionary;
  }

  try {
    const origMax = Math.max(width, height);
    if (isWatchdog) {
      if (isAtlas) {
        return detector.detectMarkers(rgbaData, width, height);
      }
      // Em watchdog, usa somente a escala ja validada (_lastGoodDim) quando disponivel para evitar escalar ate 1920px em oclusao parcial
      const goodDim = detector._lastGoodDim;
      if (goodDim && goodDim < origMax && typeof detector._downsample === "function") {
        const scale = origMax / goodDim;
        const ds = detector._downsample(rgbaData, width, height, scale);
        return detector.detectMarkers(ds.buf, ds.w, ds.h).map(m => ({
          id: m.id,
          rotation: m.rotation,
          dictionary: m.dictionary,
          gridSize: m.gridSize,
          bitErrors: 0,
          avgSide: m.avgSide * scale,
          corners: m.corners.map(c => ({ x: c.x * scale, y: c.y * scale })),
          center: { x: m.center.x * scale, y: m.center.y * scale }
        }));
      }
      if (goodDim && goodDim >= origMax) {
        return detector.detectMarkers(rgbaData, width, height);
      }
      return detector.detectMarkersDownsampled(rgbaData, width, height, targetSize);
    }

    // Calibracao: em resolucoes > targetSize (ex. 1280x720), prioriza nivel 640px (2/3 dos frames)
    // e executa piramide completa a cada 3o frame ou quando _lastGoodDim > targetSize.
    calibrationFrameSeq += 1;
    const shouldTryFastSingleScale =
      origMax > targetSize &&
      (!detector._lastGoodDim || detector._lastGoodDim <= targetSize) &&
      (calibrationFrameSeq % 3 !== 0) &&
      typeof detector._downsample === "function";

    if (shouldTryFastSingleScale) {
      const scale = origMax / targetSize;
      const ds = detector._downsample(rgbaData, width, height, scale);
      const fastMarkers = detector.detectMarkers(ds.buf, ds.w, ds.h).map(m => ({
        id: m.id,
        rotation: m.rotation,
        dictionary: m.dictionary,
        gridSize: m.gridSize,
        bitErrors: 0,
        avgSide: m.avgSide * scale,
        corners: m.corners.map(c => ({ x: c.x * scale, y: c.y * scale })),
        center: { x: m.center.x * scale, y: m.center.y * scale }
      }));
      if (fastMarkers.length >= 4) {
        detector._lastGoodDim = targetSize;
      }
      return fastMarkers;
    }

    return detector.detectMarkersDownsampled(rgbaData, width, height, targetSize);
  } finally {
    detector.searchCascade = origCascade;
    if (isWatchdog && prevDict && prevDict !== detector.activeDictionaryName) {
      detector.activeDictionaryName = prevDict;
    }
  }
}

function pickDominantDictionary(rawMarkers, existingCache) {
  const counts = new Map();
  for (const m of rawMarkers) {
    if (!m || !m.dictionary) continue;
    counts.set(m.dictionary, (counts.get(m.dictionary) || 0) + 1);
  }
  let bestDict = rawMarkers[0].dictionary;
  let bestScore = -1;
  for (const [dict, count] of counts.entries()) {
    let bonus = 0;
    for (const entry of existingCache.values()) {
      if (entry && entry.marker && entry.marker.dictionary === dict) bonus += 0.25;
    }
    const score = count + bonus;
    if (score > bestScore) {
      bestScore = score;
      bestDict = dict;
    }
  }
  return bestDict;
}

self.onmessage = function(e) {
  const { type, payload } = e.data;

  switch (type) {
    case "detect": {
      const tStart = nowMs();
      const buf = payload && payload.buffer instanceof ArrayBuffer ? payload.buffer : null;
      const requestId = payload && payload.requestId ? payload.requestId : 0;
      const mode = payload && payload.mode ? payload.mode : "calibration";
      const sentAt = payload && payload.sentAt ? payload.sentAt : 0;

      if (!detector || !payload || !buf) {
        replyWithBuffer({
          type: "detect-result",
          payload: {
            markers: [],
            corners: null,
            markerCache: [],
            requestId,
            mode,
            sentAt,
            perf: { detectMs: 0, identifyMs: 0, workerTotalMs: 0 }
          }
        }, buf);
        return;
      }

      const { width, height, targetSize, markerCache, markerCacheTtlMs, now, expectedDictionary, atlasLayout } = payload;
      const rgbaData = new Uint8ClampedArray(buf);
      const isAtlas = Boolean(atlasLayout && Array.isArray(atlasLayout.tiles) && atlasLayout.tiles.length > 0);
      const tDetect0 = nowMs();
      let rawMarkers = detectForMode(rgbaData, width, height, targetSize, mode, expectedDictionary, isAtlas);
      if (mode === "watchdog" && isAtlas) {
        rawMarkers = remapAtlasMarkers(rawMarkers, atlasLayout);
      } else if (mode === "calibration" && rawMarkers.length >= 1 && rawMarkers.length < 4) {
        rawMarkers = refineMissingMarkersWithRoi(
          rgbaData,
          width,
          height,
          rawMarkers,
          markerCache,
          now,
          markerCacheTtlMs
        );
      }
      const tDetect1 = nowMs();

      // Modo watchdog nao precisa manter nem serializar markerCache
      if (mode === "watchdog") {
        const refW = isAtlas && atlasLayout.fullWidth ? atlasLayout.fullWidth : width;
        const refH = isAtlas && atlasLayout.fullHeight ? atlasLayout.fullHeight : height;
        const directCorners = ArUcoUniversalDetector.identifyTargetCorners(rawMarkers, refW, refH);
        const tEnd = nowMs();
        replyWithBuffer({
          type: "detect-result",
          payload: {
            markers: rawMarkers,
            corners: directCorners,
            rawCount: rawMarkers.length,
            markerCache: [],
            requestId,
            mode,
            isAtlas,
            sentAt,
            perf: {
              detectMs: +(tDetect1 - tDetect0).toFixed(2),
              identifyMs: +(tEnd - tDetect1).toFixed(2),
              workerTotalMs: +(tEnd - tStart).toFixed(2)
            }
          }
        }, buf);
        return;
      }

      // Se o frame atual ja trouxe um quarteto valido, usa diretamente sem misturar cache antigo
      const directCorners = ArUcoUniversalDetector.identifyTargetCorners(rawMarkers, width, height);
      if (directCorners) {
        const freshCache = new Map();
        rawMarkers.forEach(m => {
          freshCache.set(`${m.dictionary}:${m.id}`, { marker: m, lastSeen: now });
        });
        const tEnd = nowMs();
        replyWithBuffer({
          type: "detect-result",
          payload: {
            markers: rawMarkers,
            corners: directCorners,
            rawCount: rawMarkers.length,
            markerCache: Array.from(freshCache.entries()),
            requestId,
            mode,
            sentAt,
            perf: {
              detectMs: +(tDetect1 - tDetect0).toFixed(2),
              identifyMs: +(tEnd - tDetect1).toFixed(2),
              workerTotalMs: +(tEnd - tStart).toFixed(2)
            }
          }
        }, buf);
        return;
      }

      // Persistencia temporal (380ms) dentro do mesmo dicionario mesmo quando poucos marcadores piscam no frame
      const updatedCache = new Map(markerCache || []);
      if (rawMarkers.length > 0) {
        const dominantDict = pickDominantDictionary(rawMarkers, updatedCache);
        for (const [key, entry] of updatedCache.entries()) {
          if (!entry || !entry.marker || entry.marker.dictionary !== dominantDict || (now - entry.lastSeen > markerCacheTtlMs)) {
            updatedCache.delete(key);
          }
        }
        rawMarkers.forEach(m => {
          if (m.dictionary === dominantDict) {
            updatedCache.set(`${m.dictionary}:${m.id}`, { marker: m, lastSeen: now });
          }
        });
      } else {
        for (const [key, entry] of updatedCache.entries()) {
          if (!entry || !entry.marker || (now - entry.lastSeen > markerCacheTtlMs)) {
            updatedCache.delete(key);
          }
        }
      }

      const markers = Array.from(updatedCache.values()).map(entry => entry.marker);
      const corners = ArUcoUniversalDetector.identifyTargetCorners(markers, width, height);
      const tEnd = nowMs();

      replyWithBuffer({
        type: "detect-result",
        payload: {
          markers,
          corners,
          rawCount: rawMarkers.length,
          markerCache: Array.from(updatedCache.entries()),
          requestId,
          mode,
          sentAt,
          perf: {
            detectMs: +(tDetect1 - tDetect0).toFixed(2),
            identifyMs: +(tEnd - tDetect1).toFixed(2),
            workerTotalMs: +(tEnd - tStart).toFixed(2)
          }
        }
      }, buf);
      break;
    }

    case "identify": {
      const { markers, width, height } = payload;
      const corners = typeof ArUcoUniversalDetector !== "undefined"
        ? ArUcoUniversalDetector.identifyTargetCorners(markers, width || 0, height || 0)
        : null;
      self.postMessage({
        type: "identify-result",
        payload: { corners }
      });
      break;
    }
  }
};
