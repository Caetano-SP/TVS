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
