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
    }

    setCanvas(canvasEl) {
      this.canvas = canvasEl || null;
      this.ctx = this.canvas && typeof this.canvas.getContext === "function"
        ? this.canvas.getContext("2d")
        : null;
      this.scheduleDraw();
    }

    setFrozen(frozen) {
      this.isFrozen = Boolean(frozen);
      this.scheduleDraw();
    }

    setSeriesEnabled(key, enabled) {
      if (!Object.prototype.hasOwnProperty.call(this.seriesEnabled, key)) return;
      this.seriesEnabled[key] = Boolean(enabled);
      this.scheduleDraw();
    }

    clear() {
      this.head = 0;
      this.count = 0;
      this.lastEvent = null;
      this.eventTypeBuf.fill("");
      this.eventReasonBuf.fill("");
      this.baselineBuf.fill("TRACKING");
      if (typeof this.onLastEventUpdate === "function") {
        this.onLastEventUpdate(null);
      }
      this.scheduleDraw();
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

      this.head = (idx + 1) % this.capacity;
      if (this.count < this.capacity) {
        this.count++;
      }

      const snapshot = {
        timestamp: this.timeBuf[idx],
        r,
        deltaR,
        deltaG,
        pureza,
        limiar,
        baselineState,
        eventType,
        eventReason
      };
      if (eventType || !this.lastEvent) {
        this.lastEvent = snapshot;
      } else {
        // Mantem o ultimo evento relevante visivel enquanto atualiza valores correntes se desejar
        this.lastEvent = {
          ...this.lastEvent,
          r,
          deltaR,
          deltaG,
          pureza,
          limiar,
          baselineState
        };
      }
      if (typeof this.onLastEventUpdate === "function") {
        this.onLastEventUpdate(this.lastEvent, snapshot);
      }

      this.scheduleDraw();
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
          this.lastEvent = {
            timestamp: Number(nowMs) || this.timeBuf[lastIdx],
            r: this.rBuf[lastIdx],
            deltaR: this.deltaRBuf[lastIdx],
            deltaG: this.deltaGBuf[lastIdx],
            pureza: this.purezaBuf[lastIdx],
            limiar: this.limiarBuf[lastIdx],
            baselineState: this.baselineBuf[lastIdx],
            eventType: cleanType,
            eventReason: cleanReason
          };
          if (typeof this.onLastEventUpdate === "function") {
            this.onLastEventUpdate(this.lastEvent, this.lastEvent);
          }
          this.scheduleDraw();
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
      return lines.join("\n");
    }

    exportJson() {
      return JSON.stringify({
        exportedAt: new Date().toISOString(),
        capacity: this.capacity,
        frameCount: this.count,
        seriesEnabled: { ...this.seriesEnabled },
        lastEvent: this.lastEvent,
        frames: this.getFramesChronological()
      }, null, 2);
    }

    scheduleDraw() {
      if (!this.ctx || !this.canvas) return;
      if (typeof requestAnimationFrame !== "function") {
        this.draw();
        return;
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

      const dpr = (typeof window !== "undefined" && window.devicePixelRatio) ? Math.min(2, window.devicePixelRatio) : 1;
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

      // Marcadores verticais HIT / BLOCKED
      for (let i = 0; i < this.count; i++) {
        const idx = (start + i) % this.capacity;
        const evType = this.eventTypeBuf[idx];
        if (!evType) continue;
        const x = padL + xOffset + i * stepX;
        const isHit = evType === "HIT";
        ctx.save();
        ctx.strokeStyle = isHit ? "rgba(111, 198, 102, 0.9)" : "rgba(246, 107, 121, 0.72)";
        ctx.lineWidth = isHit ? 1.8 : 1.2;
        ctx.setLineDash(isHit ? [] : [3, 3]);
        ctx.beginPath();
        ctx.moveTo(x, padT);
        ctx.lineTo(x, padT + plotH);
        ctx.stroke();

        const tag = `${isHit ? "HIT" : "BLK"}:${this.eventReasonBuf[idx] || ""}`;
        ctx.font = "bold 9px monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillStyle = isHit ? "#6FC666" : "#F66B79";
        const labelX = Math.min(padL + plotW - 58, x + 3);
        ctx.fillText(tag, labelX, padT + 2);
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
    setLastEventListener: (fn) => { instance.onLastEventUpdate = fn; }
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (global) {
    global.LaserPlotter = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
