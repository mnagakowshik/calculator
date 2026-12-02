/**
 * Interactive 2D Function Grapher on HTML5 Canvas.
 */
(function (root) {
  const { evaluate, cleanNumber } = root.OmniCalc.MathEngine;

  class GraphEngine {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.centerX = 0;
      this.centerY = 0;
      this.scale = 48;
      this.functions = [
        { expr: 'sin(x)', color: '#3b82f6', visible: true },
        { expr: 'x^2 / 4 - 2', color: '#10b981', visible: true },
      ];
      this.angleMode = options.angleMode || 'RAD';
      this.pointer = null;
      this.isDragging = false;
      this.dragStart = null;
      this.onTrace = options.onTrace || (() => {});
      this._bindEvents();
    }

    setAngleMode(mode) {
      this.angleMode = mode;
      this.render();
    }

    setFunctions(fns) {
      this.functions = fns;
      this.render();
    }

    resetView() {
      this.centerX = 0;
      this.centerY = 0;
      this.scale = 48;
      this.render();
    }

    zoom(factor, focusPx = null, focusPy = null) {
      const rect = this.canvas.getBoundingClientRect();
      const cx = focusPx ?? rect.width / 2;
      const cy = focusPy ?? rect.height / 2;
      const worldXBefore = this.pxToWorldX(cx, rect.width);
      const worldYBefore = this.pxToWorldY(cy, rect.height);

      this.scale = Math.min(400, Math.max(4, this.scale * factor));

      const worldXAfter = this.pxToWorldX(cx, rect.width);
      const worldYAfter = this.pxToWorldY(cy, rect.height);
      this.centerX += worldXBefore - worldXAfter;
      this.centerY += worldYBefore - worldYAfter;
      this.render();
    }

    pxToWorldX(px, width) {
      return this.centerX + (px - width / 2) / this.scale;
    }

    pxToWorldY(py, height) {
      return this.centerY - (py - height / 2) / this.scale;
    }

    worldToPxX(x, width) {
      return width / 2 + (x - this.centerX) * this.scale;
    }

    worldToPxY(y, height) {
      return height / 2 - (y - this.centerY) * this.scale;
    }

    _bindEvents() {
      const c = this.canvas;
      c.addEventListener('pointerdown', (e) => {
        this.isDragging = true;
        this.dragStart = { x: e.clientX, y: e.clientY, cx: this.centerX, cy: this.centerY };
        c.setPointerCapture(e.pointerId);
      });

      c.addEventListener('pointermove', (e) => {
        const rect = c.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        this.pointer = { px, py };

        if (this.isDragging && this.dragStart) {
          this.centerX = this.dragStart.cx - (e.clientX - this.dragStart.x) / this.scale;
          this.centerY = this.dragStart.cy + (e.clientY - this.dragStart.y) / this.scale;
        }
        this.render();
        this._emitTrace(rect.width, rect.height);
      });

      const endDrag = () => {
        this.isDragging = false;
        this.dragStart = null;
      };
      c.addEventListener('pointerup', endDrag);
      c.addEventListener('pointercancel', endDrag);
      c.addEventListener('pointerleave', () => {
        this.pointer = null;
        this.onTrace(null);
        this.render();
      });

      c.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          const rect = c.getBoundingClientRect();
          const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
          this.zoom(factor, e.clientX - rect.left, e.clientY - rect.top);
        },
        { passive: false }
      );
    }

    _emitTrace(width) {
      if (!this.pointer) return;
      const x = this.pxToWorldX(this.pointer.px, width);
      const values = this.functions
        .filter((f) => f.visible && f.expr.trim())
        .map((f) => {
          try {
            const y = evaluate(f.expr, { angleMode: this.angleMode, vars: { x } });
            return { expr: f.expr, color: f.color, y: Number.isFinite(y) ? cleanNumber(y) : null };
          } catch {
            return { expr: f.expr, color: f.color, y: null };
          }
        });
      this.onTrace({ x: cleanNumber(x), values });
    }

    _niceStep(minStep) {
      const pow = Math.pow(10, Math.floor(Math.log10(minStep)));
      const norm = minStep / pow;
      if (norm < 1.5) return pow;
      if (norm < 3.5) return 2 * pow;
      if (norm < 7.5) return 5 * pow;
      return 10 * pow;
    }

    render() {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(rect.width * dpr);
      const h = Math.round(rect.height * dpr);
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }

      const ctx = this.ctx;
      ctx.save();
      ctx.scale(dpr, dpr);

      const width = rect.width;
      const height = rect.height;

      const styles = getComputedStyle(document.documentElement);
      const bgColor = styles.getPropertyValue('--graph-bg').trim() || '#0f172a';
      const gridColor = styles.getPropertyValue('--graph-grid').trim() || 'rgba(148,163,184,0.14)';
      const subGridColor = styles.getPropertyValue('--graph-subgrid').trim() || 'rgba(148,163,184,0.06)';
      const axisColor = styles.getPropertyValue('--graph-axis').trim() || 'rgba(148,163,184,0.55)';
      const textColor = styles.getPropertyValue('--text-muted').trim() || '#94a3b8';

      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, width, height);

      const xMin = this.pxToWorldX(0, width);
      const xMax = this.pxToWorldX(width, width);
      const yMax = this.pxToWorldY(0, height);
      const yMin = this.pxToWorldY(height, height);

      const step = this._niceStep(64 / this.scale);
      const subStep = step / 4;

      ctx.strokeStyle = subGridColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = Math.floor(xMin / subStep) * subStep; x <= xMax; x += subStep) {
        const px = this.worldToPxX(x, width);
        ctx.moveTo(px, 0);
        ctx.lineTo(px, height);
      }
      for (let y = Math.floor(yMin / subStep) * subStep; y <= yMax; y += subStep) {
        const py = this.worldToPxY(y, height);
        ctx.moveTo(0, py);
        ctx.lineTo(width, py);
      }
      ctx.stroke();

      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = Math.floor(xMin / step) * step; x <= xMax; x += step) {
        const px = this.worldToPxX(x, width);
        ctx.moveTo(px, 0);
        ctx.lineTo(px, height);
      }
      for (let y = Math.floor(yMin / step) * step; y <= yMax; y += step) {
        const py = this.worldToPxY(y, height);
        ctx.moveTo(0, py);
        ctx.lineTo(width, py);
      }
      ctx.stroke();

      const originX = this.worldToPxX(0, width);
      const originY = this.worldToPxY(0, height);
      ctx.strokeStyle = axisColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (originX >= 0 && originX <= width) {
        ctx.moveTo(originX, 0);
        ctx.lineTo(originX, height);
      }
      if (originY >= 0 && originY <= height) {
        ctx.moveTo(0, originY);
        ctx.lineTo(width, originY);
      }
      ctx.stroke();

      ctx.fillStyle = textColor;
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const labelY = Math.min(Math.max(originY + 6, 6), height - 18);
      for (let x = Math.floor(xMin / step) * step; x <= xMax; x += step) {
        if (Math.abs(x) < step * 1e-6) continue;
        const px = this.worldToPxX(x, width);
        if (px > 18 && px < width - 18) ctx.fillText(String(cleanNumber(x)), px, labelY);
      }

      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const labelX = Math.min(Math.max(originX - 6, 32), width - 6);
      for (let y = Math.floor(yMin / step) * step; y <= yMax; y += step) {
        if (Math.abs(y) < step * 1e-6) continue;
        const py = this.worldToPxY(y, height);
        if (py > 14 && py < height - 14) ctx.fillText(String(cleanNumber(y)), labelX, py);
      }

      const samples = Math.min(1200, Math.max(300, Math.floor(width * 1.5)));
      for (const fn of this.functions) {
        if (!fn.visible || !fn.expr.trim()) continue;
        ctx.strokeStyle = fn.color;
        ctx.lineWidth = 2.25;
        ctx.beginPath();
        let started = false;
        let prevPy = null;

        for (let i = 0; i <= samples; i++) {
          const px = (i / samples) * width;
          const x = this.pxToWorldX(px, width);
          let y;
          try {
            y = evaluate(fn.expr, { angleMode: this.angleMode, vars: { x } });
          } catch {
            started = false;
            prevPy = null;
            continue;
          }
          if (!Number.isFinite(y)) {
            started = false;
            prevPy = null;
            continue;
          }
          const py = this.worldToPxY(y, height);
          if (prevPy !== null && Math.abs(py - prevPy) > height * 1.2) started = false;
          if (!started) {
            ctx.moveTo(px, py);
            started = true;
          } else {
            ctx.lineTo(px, py);
          }
          prevPy = py;
        }
        ctx.stroke();
      }

      if (this.pointer) {
        const { px } = this.pointer;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, height);
        ctx.stroke();
        ctx.setLineDash([]);

        const x = this.pxToWorldX(px, width);
        for (const fn of this.functions) {
          if (!fn.visible || !fn.expr.trim()) continue;
          try {
            const y = evaluate(fn.expr, { angleMode: this.angleMode, vars: { x } });
            if (Number.isFinite(y)) {
              const py = this.worldToPxY(y, height);
              if (py >= -10 && py <= height + 10) {
                ctx.fillStyle = fn.color;
                ctx.beginPath();
                ctx.arc(px, py, 4.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = bgColor;
                ctx.lineWidth = 1.5;
                ctx.stroke();
              }
            }
          } catch {
            // ignore
          }
        }
      }

      ctx.restore();
    }
  }

  root.OmniCalc = Object.assign(root.OmniCalc || {}, { GraphEngine });
})(typeof globalThis !== 'undefined' ? globalThis : window);
