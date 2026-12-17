/**
 * LaserPlotter — Osciloscópio / Serial Plotter 2D leve (estilo Arduino Serial Plotter)
 * Ring buffer pré-alocado de 240 frames (~16s a 15 FPS), custo zero quando fechado,
 * foco em R e deltaR com checkboxes opcionais (limiar, pureza, deltaG),
 * marcadores verticais HIT / BLOCKED e exportação CSV/JSON.
 */
(function (global) {
  "use strict";

  const CAPACITY = 240;

  const SERIES_META = {
    r: { key: "r", label: "R (Vermelho)", color: "#F66B79", dashed: false, defaultOn: true },
    deltaR: { key: "deltaR", label: "deltaR", color: "#FCB859", dashed: false, defaultOn: true },
    limiar: { key: "limiar", label: "Limiar", color: "#56C6F6", dashed: true, defaultOn: false },
    pureza: { key: "pureza", label: "Pureza", color: "#D946EF", dashed: false, defaultOn: false },
    deltaG: { key: "deltaG", label: "deltaG", color: "#6FC666", dashed: false, defaultOn: false }
  };

  class LaserPlotterEngine {
    constructor(capacity = CAPACITY) {
      this.capacity = capacity;
      this.rBuf = new Float32Array(capacity);
      this.deltaRBuf = new Float32Array(capacity);
      this.deltaGBuf = new Float32Array(capacity);
      this.purezaBuf = new Float32Array(capacity);
      this.limiarBuf = new Float32Array(capacity);
      this.timeBuf = new Float64Array(capacity);
      this.eventTypeBuf = new Array(capacity).fill("");
      this.eventReasonBuf = new Array(capacity).fill("");
      this.baselineBuf = new Array(capacity).fill("TRACKING");

      this.head = 0;
      this.count = 0;
      this.isFrozen = false;
      this.canvas = null;
      this.ctx = null;
      this.rafPending = false;

      this.seriesEnabled = {
        r: true,
        deltaR: true,
        limiar: false,
        pureza: false,
        deltaG: false
      };

      this.lastEvent = null;
      this.onLastEventUpdate = null;
      this.diagnosticsProvider = null;
      this.minDrawIntervalMs = 75;
      this._lastDrawAt = 0;
      this._drawTimerId = null;
      this._lastEventScratch = {
        timestamp: 0,
        r: 0,
        deltaR: 0,
        deltaG: 0,
        pureza: 0,
        limiar: 0,
        baselineState: "TRACKING",
        eventType: "",
        eventReason: ""
      };
      this._frameScratch = {
        timestamp: 0,
        r: 0,
        deltaR: 0,
        deltaG: 0,
        pureza: 0,
        limiar: 0,
        baselineState: "TRACKING",
        eventType: "",
        eventReason: ""
      };
      this._resetEventCounters();
    }

    _resetEventCounters() {
      this.firstEventTs = null;
      this.lastEventTs = null;
      this.eventCounts = {
        hits: 0,
        blocks: {
          SHIFT: 0,
          PROP: 0,
          CONT: 0,
          DARK_1PX: 0,
          IMU: 0,
          REANCHOR: 0,
          COOL: 0,
          BURST_GUARD: 0,
          OPTICAL_DRIFT: 0,
          OTHER: 0
        }
      };
    }

    _recordEventCount(eventType, reason, tsMs) {
      const ts = Number(tsMs);
      if (Number.isFinite(ts) && ts > 0) {
        if (this.firstEventTs === null || ts < this.firstEventTs) this.firstEventTs = ts;
        if (this.lastEventTs === null || ts > this.lastEventTs) this.lastEventTs = ts;
      }
      if (!eventType) return;
      if (eventType === "HIT") {
        this.eventCounts.hits++;
        return;
      }
      const raw = String(reason || "OTHER").toUpperCase();
      const key = raw === "COOLDOWN" ? "COOL" : raw;
      if (Object.prototype.hasOwnProperty.call(this.eventCounts.blocks, key)) {
        this.eventCounts.blocks[key]++;
      } else {
        this.eventCounts.blocks.OTHER++;
      }
    }

    setDiagnosticsProvider(fn) {
      this.diagnosticsProvider = typeof fn === "function" ? fn : null;
    }

    setDrawHz(hz) {
      const n = Number(hz);
      if (Number.isFinite(n) && n > 0) {
        this.minDrawIntervalMs = Math.max(16, Math.round(1000 / n));
      }
      return this.minDrawIntervalMs;
    }

    getEventRatesSummary() {
      const elapsedMs = (this.firstEventTs !== null && this.lastEventTs !== null && this.lastEventTs > this.firstEventTs)
        ? (this.lastEventTs - this.firstEventTs)
        : 0;
      const durationSec = +(elapsedMs / 1000).toFixed(2);
      const minutes = elapsedMs / 60000;
      const toPerMin = (cnt) => (minutes >= (1 / 60) ? +(cnt / minutes).toFixed(2) : 0);
      const blocks = { ...this.eventCounts.blocks };
      const blocksPerMin = {};
      const keys = Object.keys(blocks);
      for (let i = 0; i < keys.length; i++) {
        blocksPerMin[keys[i]] = toPerMin(blocks[keys[i]]);
      }
      return {
        durationSec,
        hits: this.eventCounts.hits,
        hitsPerMin: toPerMin(this.eventCounts.hits),
        blocks,
        blocksPerMin
      };
    }

    getDiagnosticsSnapshot() {
      let ext = null;
      if (typeof this.diagnosticsProvider === "function") {
        try {
          ext = this.diagnosticsProvider();
        } catch (_) {
          ext = null;
        }
      }
      const fallbackEvents = this.getEventRatesSummary();
      if (!ext || typeof ext !== "object") {
        return {
          camera: null,
          fps: null,
          frameBudget: null,
          videoFrames: null,
          events: fallbackEvents,
          watchdog: null,
          perfFlags: null
        };
      }
      return {
        camera: ext.camera || null,
        fps: ext.fps || null,
        frameBudget: ext.frameBudget || null,
        videoFrames: ext.videoFrames || null,
        events: ext.events || fallbackEvents,
        watchdog: ext.watchdog || null,
        perfFlags: ext.perfFlags || null
      };
    }

    setCanvas(canvasEl) {
      this.canvas = canvasEl || null;
      this.ctx = this.canvas && typeof this.canvas.getContext === "function"
        ? this.canvas.getContext("2d")
        : null;
      this.scheduleDraw(true);
    }

    setFrozen(frozen) {
      this.isFrozen = Boolean(frozen);
      this.scheduleDraw(true);
    }

    setSeriesEnabled(key, enabled) {
      if (!Object.prototype.hasOwnProperty.call(this.seriesEnabled, key)) return;
      this.seriesEnabled[key] = Boolean(enabled);
      this.scheduleDraw(true);
    }

    clear() {
      this.head = 0;
      this.count = 0;
      this.lastEvent = null;
      this.eventTypeBuf.fill("");
      this.eventReasonBuf.fill("");
      this.baselineBuf.fill("TRACKING");
      this._resetEventCounters();
      if (typeof this.onLastEventUpdate === "function") {
        this.onLastEventUpdate(null);
      }
      this.scheduleDraw(true);
    }

    pushTelemetry(sample, nowMs) {
      if (!sample || this.isFrozen) return false;

      const idx = this.head;
      const r = Number(sample.r) || 0;
      const deltaR = Number(sample.deltaR) || 0;
      const deltaG = Number(sample.deltaG) || 0;
      const pureza = Number(sample.pureza) || 0;
      const limiar = Number(sample.limiar) || 0;
      const baselineState = sample.baselineState || "TRACKING";

      let eventType = "";
      let eventReason = "";
      if (sample.triggerRule) {
        eventType = "HIT";
        eventReason = String(sample.triggerRule);
      } else if (sample.rejectReason) {
        eventType = "BLOCKED";
        eventReason = String(sample.rejectReason);
      }

      this.rBuf[idx] = r;
      this.deltaRBuf[idx] = deltaR;
      this.deltaGBuf[idx] = deltaG;
      this.purezaBuf[idx] = pureza;
      this.limiarBuf[idx] = limiar;
      this.timeBuf[idx] = Number(nowMs) || Date.now();
      this.eventTypeBuf[idx] = eventType;
      this.eventReasonBuf[idx] = eventReason;
      this.baselineBuf[idx] = baselineState;
      this._recordEventCount(eventType, eventReason, this.timeBuf[idx]);

      this.head = (idx + 1) % this.capacity;
      if (this.count < this.capacity) {
        this.count++;
      }

      const snap = this._frameScratch;
      snap.timestamp = this.timeBuf[idx];
      snap.r = r;
      snap.deltaR = deltaR;
      snap.deltaG = deltaG;
      snap.pureza = pureza;
      snap.limiar = limiar;
      snap.baselineState = baselineState;
      snap.eventType = eventType;
      snap.eventReason = eventReason;

      const le = this._lastEventScratch;
      if (eventType || !this.lastEvent) {
        le.timestamp = snap.timestamp;
        le.r = r;
        le.deltaR = deltaR;
        le.deltaG = deltaG;
        le.pureza = pureza;
        le.limiar = limiar;
        le.baselineState = baselineState;
        le.eventType = eventType;
        le.eventReason = eventReason;
        this.lastEvent = le;
      } else {
        // Mantem o ultimo evento relevante visivel enquanto atualiza valores correntes sem alocar objeto novo
        le.r = r;
        le.deltaR = deltaR;
        le.deltaG = deltaG;
        le.pureza = pureza;
        le.limiar = limiar;
        le.baselineState = baselineState;
      }
      if (typeof this.onLastEventUpdate === "function") {
        this.onLastEventUpdate(this.lastEvent, snap);
      }

      this.scheduleDraw(false);
      return true;
    }

    /**
     * Marca um bloqueio externo (ex.: IMU, BURST_GUARD, COOLDOWN) no último slot ou como novo marcador.
     */
    recordExternalEvent(eventType, reason, nowMs) {
      if (this.isFrozen) return false;
      const cleanReason = String(reason || "EXT");
      const cleanType = eventType || "BLOCKED";
      const nextBaseline = cleanReason === "REANCHOR" ? "REANCHORING" : null;
      if (this.count > 0) {
        const lastIdx = (this.head - 1 + this.capacity) % this.capacity;
        if (!this.eventTypeBuf[lastIdx]) {
          this.eventTypeBuf[lastIdx] = cleanType;
          this.eventReasonBuf[lastIdx] = cleanReason;
          if (nextBaseline) this.baselineBuf[lastIdx] = nextBaseline;
          this._recordEventCount(cleanType, cleanReason, Number(nowMs) || this.timeBuf[lastIdx]);
          const le = this._lastEventScratch;
          le.timestamp = Number(nowMs) || this.timeBuf[lastIdx];
          le.r = this.rBuf[lastIdx];
          le.deltaR = this.deltaRBuf[lastIdx];
          le.deltaG = this.deltaGBuf[lastIdx];
          le.pureza = this.purezaBuf[lastIdx];
          le.limiar = this.limiarBuf[lastIdx];
          le.baselineState = this.baselineBuf[lastIdx];
          le.eventType = cleanType;
          le.eventReason = cleanReason;
          this.lastEvent = le;
          if (typeof this.onLastEventUpdate === "function") {
            this.onLastEventUpdate(this.lastEvent, this.lastEvent);
          }
          this.scheduleDraw(false);
          return true;
        }
        return this.pushTelemetry({
          r: this.rBuf[lastIdx],
          deltaR: this.deltaRBuf[lastIdx],
          deltaG: this.deltaGBuf[lastIdx],
          pureza: this.purezaBuf[lastIdx],
          limiar: this.limiarBuf[lastIdx],
          baselineState: nextBaseline || this.baselineBuf[lastIdx],
          triggerRule: cleanType === "HIT" ? cleanReason : null,
          rejectReason: cleanType === "HIT" ? null : cleanReason
        }, nowMs);
      }
      return this.pushTelemetry({
        r: 0,
        deltaR: 0,
        deltaG: 0,
        pureza: 0,
        limiar: 0,
        baselineState: nextBaseline || "TRACKING",
        rejectReason: cleanReason
      }, nowMs);
    }

    getFramesChronological() {
      const frames = new Array(this.count);
      const start = this.count < this.capacity ? 0 : this.head;
      for (let i = 0; i < this.count; i++) {
        const idx = (start + i) % this.capacity;
        frames[i] = {
          timestamp: this.timeBuf[idx],
          r: +this.rBuf[idx].toFixed(1),
          deltaR: +this.deltaRBuf[idx].toFixed(1),
          deltaG: +this.deltaGBuf[idx].toFixed(1),
          pureza: +this.purezaBuf[idx].toFixed(1),
          limiar: +this.limiarBuf[idx].toFixed(1),
          baselineState: this.baselineBuf[idx],
          eventType: this.eventTypeBuf[idx] || null,
          eventReason: this.eventReasonBuf[idx] || null
        };
      }
      return frames;
    }

    exportCsv() {
      const frames = this.getFramesChronological();
      const lines = ["timestamp_ms,r,deltaR,deltaG,pureza,limiar,baselineState,eventType,eventReason"];
      for (let i = 0; i < frames.length; i++) {
        const f = frames[i];
        lines.push([
          Math.round(f.timestamp),
          f.r,
          f.deltaR,
          f.deltaG,
          f.pureza,
          f.limiar,
          f.baselineState,
          f.eventType || "",
          f.eventReason || ""
        ].join(","));
      }
      const diag = this.getDiagnosticsSnapshot();
      lines.push("# --- DIAGNOSTICO FASE 0 ---");
      if (diag.camera) {
        const c = diag.camera;
        const aeLabel = c.aeLock === "LOCKED" ? "AE:LOCKED" : "AE:AUTO";
        lines.push(
          `# camera,width=${c.width || 0},height=${c.height || 0},canvas=${c.canvasWidth || 0}x${c.canvasHeight || 0},` +
          `frameRate=${c.frameRate || 0},exposureMode=${c.exposureMode || "unknown"},` +
          `whiteBalanceMode=${c.whiteBalanceMode || "unknown"},focusMode=${c.focusMode || "unknown"},` +
          `resizeMode=${c.resizeMode || "unknown"},aeLock=${aeLabel}`
        );
      }
      if (diag.fps) {
        lines.push(`# fps,current=${diag.fps.current || 0},target=${diag.fps.target || 0},hardware=${diag.fps.hardware || 0}`);
      }
      if (diag.frameBudget) {
        lines.push("# frame_budget_ms,metric,last,avg,ema,p95,max,samples");
        const metricKeys = Object.keys(diag.frameBudget);
        for (let i = 0; i < metricKeys.length; i++) {
          const mk = metricKeys[i];
          const m = diag.frameBudget[mk];
          if (m) {
            lines.push(`# frame_budget_ms,${mk},${m.last},${m.avg},${m.ema},${m.p95},${m.max},${m.samples}`);
          }
        }
      }
      if (diag.videoFrames) {
        const vf = diag.videoFrames;
        lines.push(`# video_frames,presented=${vf.presented || 0},dropped=${vf.dropped || 0},dropPct=${vf.dropPct || 0}`);
      }
      if (diag.events) {
        const ev = diag.events;
        const b = ev.blocks || {};
        const bpm = ev.blocksPerMin || {};
        const blkKeys = ["SHIFT", "PROP", "CONT", "DARK_1PX", "IMU", "REANCHOR", "COOL", "BURST_GUARD", "OPTICAL_DRIFT"];
        const blkParts = blkKeys.map(k => `BLK:${k}=${b[k] || 0},BLK:${k}_per_min=${bpm[k] || 0}`);
        lines.push(
          `# events_summary,duration_s=${ev.durationSec || 0},HIT=${ev.hits || 0},HIT_per_min=${ev.hitsPerMin || 0},` +
          blkParts.join(",")
        );
      }
      if (diag.perfFlags) {
        lines.push(`# perf_flags,${JSON.stringify(diag.perfFlags)}`);
      }
      return lines.join("\n");
    }

    exportJson() {
      return JSON.stringify({
        exportedAt: new Date().toISOString(),
        capacity: this.capacity,
        frameCount: this.count,
        seriesEnabled: { ...this.seriesEnabled },
        lastEvent: this.lastEvent ? { ...this.lastEvent } : null,
        diagnostics: this.getDiagnosticsSnapshot(),
        frames: this.getFramesChronological()
      }, null, 2);
    }

    _nowMs() {
      return typeof performance !== "undefined" && typeof performance.now === "function"
        ? performance.now()
        : Date.now();
    }

    scheduleDraw(immediate = false) {
      if (!this.ctx || !this.canvas) return;
      const now = this._nowMs();
      const elapsed = now - this._lastDrawAt;

      if (typeof requestAnimationFrame !== "function") {
        if (immediate || elapsed >= this.minDrawIntervalMs || this._lastDrawAt === 0) {
          this.draw();
        }
        return;
      }

      if (!immediate && elapsed < this.minDrawIntervalMs) {
        if (!this._drawTimerId && typeof setTimeout === "function") {
          const waitMs = Math.max(4, Math.ceil(this.minDrawIntervalMs - elapsed));
          this._drawTimerId = setTimeout(() => {
            this._drawTimerId = null;
            this.scheduleDraw(true);
          }, waitMs);
        }
        return;
      }

      if (this._drawTimerId && typeof clearTimeout === "function") {
        clearTimeout(this._drawTimerId);
        this._drawTimerId = null;
      }
      if (this.rafPending) return;
      this.rafPending = true;
      requestAnimationFrame(() => {
        this.rafPending = false;
        this.draw();
      });
    }

    _getBufferForSeries(key) {
      if (key === "r") return this.rBuf;
      if (key === "deltaR") return this.deltaRBuf;
      if (key === "limiar") return this.limiarBuf;
      if (key === "pureza") return this.purezaBuf;
      if (key === "deltaG") return this.deltaGBuf;
      return null;
    }

    draw() {
      const ctx = this.ctx;
      const canvas = this.canvas;
      if (!ctx || !canvas) return;
      this._lastDrawAt = this._nowMs();

      const dpr = (typeof window !== "undefined" && window.devicePixelRatio) ? Math.min(1.5, window.devicePixelRatio) : 1;
      const cssW = canvas.clientWidth || canvas.width || 640;
      const cssH = canvas.clientHeight || canvas.height || 260;
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const isDark = typeof document !== "undefined" && document.body && document.body.classList.contains("dark-mode");
      const bg = isDark ? "#171821" : "#F8FAFC";
      const gridColor = isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(15, 23, 42, 0.09)";
      const textColor = isDark ? "#87888C" : "#64748B";
      const padL = 44;
      const padR = 14;
      const padT = 18;
      const padB = 22;
      const plotW = Math.max(10, cssW - padL - padR);
      const plotH = Math.max(10, cssH - padT - padB);

      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cssW, cssH);

      // Calcula escala Y única a partir das séries ativas
      let minVal = 0;
      let maxVal = 60;
      const activeKeys = Object.keys(SERIES_META).filter(k => this.seriesEnabled[k]);
      const start = this.count < this.capacity ? 0 : this.head;

      if (this.count > 0 && activeKeys.length > 0) {
        minVal = Infinity;
        maxVal = -Infinity;
        for (let s = 0; s < activeKeys.length; s++) {
          const buf = this._getBufferForSeries(activeKeys[s]);
          for (let i = 0; i < this.count; i++) {
            const v = buf[(start + i) % this.capacity];
            if (v < minVal) minVal = v;
            if (v > maxVal) maxVal = v;
          }
        }
        if (this.seriesEnabled.r && maxVal < 255) maxVal = Math.max(maxVal, 255);
        if (minVal > 0) minVal = 0;
        if (maxVal - minVal < 40) {
          maxVal = minVal + 40;
        } else {
          const pad = (maxVal - minVal) * 0.08;
          maxVal = Math.ceil(maxVal + pad);
          if (minVal < 0) minVal = Math.floor(minVal - pad * 0.5);
        }
      } else if (this.seriesEnabled.r) {
        maxVal = 260;
      }

      const rangeY = Math.max(1, maxVal - minVal);
      const toY = (v) => padT + plotH - ((v - minVal) / rangeY) * plotH;
      const stepX = this.capacity > 1 ? plotW / (this.capacity - 1) : plotW;
      const xOffset = (this.capacity - this.count) * stepX;

      // Grade horizontal
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.fillStyle = textColor;
      ctx.font = "11px monospace";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      const ticks = 4;
      for (let t = 0; t <= ticks; t++) {
        const val = minVal + (rangeY * t) / ticks;
        const y = Math.round(toY(val)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(padL + plotW, y);
        ctx.stroke();
        ctx.fillText(String(Math.round(val)), padL - 6, y);
      }

      if (this.count === 0) {
        ctx.fillStyle = textColor;
        ctx.font = "12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Aguardando frames de detecção de laser...", padL + plotW / 2, padT + plotH / 2);
        ctx.restore();
        return;
      }

      // Marcadores verticais agrupados em 2 passes (BLK em 1 path + HIT em 1 path)
      let hasEvents = false;
      ctx.save();
      ctx.strokeStyle = "rgba(246, 107, 121, 0.72)";
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      let blkCount = 0;
      for (let i = 0; i < this.count; i++) {
        const idx = (start + i) % this.capacity;
        const evType = this.eventTypeBuf[idx];
        if (!evType) continue;
        hasEvents = true;
        if (evType !== "HIT") {
          const x = padL + xOffset + i * stepX;
          ctx.moveTo(x, padT);
          ctx.lineTo(x, padT + plotH);
          blkCount++;
        }
      }
      if (blkCount > 0) ctx.stroke();
      ctx.restore();

      if (hasEvents) {
        ctx.save();
        ctx.strokeStyle = "rgba(111, 198, 102, 0.9)";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        let hitCountDraw = 0;
        for (let i = 0; i < this.count; i++) {
          const idx = (start + i) % this.capacity;
          if (this.eventTypeBuf[idx] === "HIT") {
            const x = padL + xOffset + i * stepX;
            ctx.moveTo(x, padT);
            ctx.lineTo(x, padT + plotH);
            hitCountDraw++;
          }
        }
        if (hitCountDraw > 0) ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.font = "bold 9px monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        for (let i = 0; i < this.count; i++) {
          const idx = (start + i) % this.capacity;
          const evType = this.eventTypeBuf[idx];
          if (!evType) continue;
          const x = padL + xOffset + i * stepX;
          const isHit = evType === "HIT";
          const tag = `${isHit ? "HIT" : "BLK"}:${this.eventReasonBuf[idx] || ""}`;
          ctx.fillStyle = isHit ? "#6FC666" : "#F66B79";
          const labelX = Math.min(padL + plotW - 58, x + 3);
          ctx.fillText(tag, labelX, padT + 2);
        }
        ctx.restore();
      }

      // Curvas das séries ativas
      for (let s = 0; s < activeKeys.length; s++) {
        const key = activeKeys[s];
        const meta = SERIES_META[key];
        const buf = this._getBufferForSeries(key);
        ctx.save();
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = (key === "r" || key === "deltaR") ? 2 : 1.5;
        if (meta.dashed) ctx.setLineDash([5, 4]);
        ctx.beginPath();
        for (let i = 0; i < this.count; i++) {
          const idx = (start + i) % this.capacity;
          const x = padL + xOffset + i * stepX;
          const y = toY(buf[idx]);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Cabeçalho compacto: FPS | Worker ms | AE:LOCKED/AUTO
      const diag = this.getDiagnosticsSnapshot();
      if (diag && (diag.fps || diag.frameBudget || diag.camera)) {
        const fpsCur = diag.fps ? (diag.fps.current || 0) : 0;
        const workerSlot = diag.frameBudget && diag.frameBudget.laserWorkerMs;
        const workerStr = workerSlot && workerSlot.samples > 0 ? `${Number(workerSlot.avg).toFixed(1)}ms` : "--";
        const aeLabel = diag.camera && diag.camera.aeLock === "LOCKED" ? "AE:LOCKED" : "AE:AUTO";
        ctx.fillStyle = textColor;
        ctx.font = "10px monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(`FPS ${fpsCur} | Worker ${workerStr} | ${aeLabel}`, padL, 3);
      }

      // Eixo X resumo
      ctx.fillStyle = textColor;
      ctx.font = "10px monospace";
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.fillText(`${this.count}/${this.capacity} frames`, padL + plotW, cssH - 4);

      ctx.restore();
    }
  }

  const instance = new LaserPlotterEngine(CAPACITY);

  const api = {
    CAPACITY,
    SERIES_META,
    LaserPlotterEngine,
    instance,
    setCanvas: (el) => instance.setCanvas(el),
    setFrozen: (f) => instance.setFrozen(f),
    setSeriesEnabled: (k, v) => instance.setSeriesEnabled(k, v),
    clear: () => instance.clear(),
    pushTelemetry: (sample, nowMs) => instance.pushTelemetry(sample, nowMs),
    recordExternalEvent: (type, reason, nowMs) => instance.recordExternalEvent(type, reason, nowMs),
    getFramesChronological: () => instance.getFramesChronological(),
    exportCsv: () => instance.exportCsv(),
    exportJson: () => instance.exportJson(),
    draw: () => instance.draw(),
    setDrawHz: (hz) => instance.setDrawHz(hz),
    setLastEventListener: (fn) => { instance.onLastEventUpdate = fn; },
    setDiagnosticsProvider: (fn) => instance.setDiagnosticsProvider(fn),
    getDiagnosticsSnapshot: () => instance.getDiagnosticsSnapshot()
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (global) {
    global.LaserPlotter = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
