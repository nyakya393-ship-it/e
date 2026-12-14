/**
 * Lightweight Canvas 2D Chart implementation compatible with Chart.js config API
 * Zero external dependencies, works completely offline.
 */
(function (global) {
  'use strict';

  class Chart {
    constructor(canvasOrCtx, config) {
      this.canvas = canvasOrCtx.canvas ? canvasOrCtx.canvas : canvasOrCtx;
      this.ctx = this.canvas.getContext('2d');
      this.config = config || {};
      this.type = this.config.type || 'bar';
      this.data = this.config.data || { labels: [], datasets: [] };
      this.options = this.config.options || {};
      this._resizeHandler = () => this.render();
      window.addEventListener('resize', this._resizeHandler);
      this.render();
    }

    update() {
      this.render();
    }

    destroy() {
      window.removeEventListener('resize', this._resizeHandler);
      if (this.ctx && this.canvas) {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      }
    }

    _getThemeColors() {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      return {
        text: isDark ? '#e6e8f0' : '#1d2230',
        muted: isDark ? '#9aa3b8' : '#646d82',
        grid: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)',
        bg: isDark ? '#181c28' : '#ffffff'
      };
    }

    render() {
      const canvas = this.canvas;
      const ctx = this.ctx;
      if (!canvas || !ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(260, Math.floor(rect.width || canvas.clientWidth || 320));
      const height = Math.max(180, Math.floor(rect.height || canvas.clientHeight || 220));

      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const theme = this._getThemeColors();
      const labels = this.data.labels || [];
      const datasets = this.data.datasets || [];

      if (!labels.length || !datasets.length) {
        ctx.fillStyle = theme.muted;
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('データがありません', width / 2, height / 2);
        ctx.restore();
        return;
      }

      if (this.type === 'doughnut' || this.type === 'pie') {
        this._renderPie(ctx, width, height, labels, datasets[0], theme);
      } else if (this.type === 'line') {
        this._renderLine(ctx, width, height, labels, datasets, theme);
      } else {
        this._renderBar(ctx, width, height, labels, datasets, theme);
      }

      ctx.restore();
    }

    _renderBar(ctx, width, height, labels, datasets, theme) {
      const pad = { top: 20, right: 16, bottom: 44, left: 44 };
      const plotW = Math.max(60, width - pad.left - pad.right);
      const plotH = Math.max(60, height - pad.top - pad.bottom);

      let maxVal = 0;
      for (const ds of datasets) {
        for (const v of ds.data || []) {
          if (typeof v === 'number' && v > maxVal) maxVal = v;
        }
      }
      const suggestedMax = this.options?.scales?.y?.max;
      if (typeof suggestedMax === 'number') maxVal = Math.max(maxVal, suggestedMax);
      if (maxVal <= 0) maxVal = 10;

      // Grid lines
      const steps = 4;
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let i = 0; i <= steps; i++) {
        const y = pad.top + plotH - (plotH * i) / steps;
        const val = (maxVal * i) / steps;
        ctx.strokeStyle = theme.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(pad.left + plotW, y);
        ctx.stroke();

        ctx.fillStyle = theme.muted;
        const label = Number.isInteger(val) ? String(val) : val.toFixed(1);
        ctx.fillText(label, pad.left - 6, y);
      }

      const groupW = plotW / labels.length;
      const dsCount = datasets.length;
      const barW = Math.max(6, Math.min(36, (groupW * 0.7) / dsCount));
      const groupInnerW = barW * dsCount + Math.max(0, dsCount - 1) * 3;

      labels.forEach((lbl, i) => {
        const cx = pad.left + groupW * i + groupW / 2;
        const startX = cx - groupInnerW / 2;

        datasets.forEach((ds, dIdx) => {
          const val = Number(ds.data[i] || 0);
          const barH = Math.max(0, (val / maxVal) * plotH);
          const x = startX + dIdx * (barW + 3);
          const y = pad.top + plotH - barH;
          const color = Array.isArray(ds.backgroundColor)
            ? (ds.backgroundColor[i] || '#603aff')
            : (ds.backgroundColor || '#603aff');

          ctx.fillStyle = color;
          this._roundRect(ctx, x, y, barW, barH, 4);
          ctx.fill();
        });

        // X label
        ctx.fillStyle = theme.muted;
        ctx.font = '11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const text = String(lbl).length > 8 ? String(lbl).slice(0, 7) + '…' : String(lbl);
        ctx.fillText(text, cx, pad.top + plotH + 8);
      });
    }

    _renderLine(ctx, width, height, labels, datasets, theme) {
      const pad = { top: 20, right: 16, bottom: 40, left: 44 };
      const plotW = Math.max(60, width - pad.left - pad.right);
      const plotH = Math.max(60, height - pad.top - pad.bottom);

      let maxVal = 0;
      for (const ds of datasets) {
        for (const v of ds.data || []) {
          if (typeof v === 'number' && v > maxVal) maxVal = v;
        }
      }
      const suggestedMax = this.options?.scales?.y?.max;
      if (typeof suggestedMax === 'number') maxVal = Math.max(maxVal, suggestedMax);
      if (maxVal <= 0) maxVal = 10;

      const steps = 4;
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let i = 0; i <= steps; i++) {
        const y = pad.top + plotH - (plotH * i) / steps;
        const val = (maxVal * i) / steps;
        ctx.strokeStyle = theme.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(pad.left + plotW, y);
        ctx.stroke();

        ctx.fillStyle = theme.muted;
        ctx.fillText(Number.isInteger(val) ? String(val) : val.toFixed(1), pad.left - 6, y);
      }

      const n = labels.length;
      const stepX = n > 1 ? plotW / (n - 1) : 0;

      datasets.forEach((ds) => {
        const color = ds.borderColor || '#603aff';
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        labels.forEach((_, i) => {
          const x = n > 1 ? pad.left + stepX * i : pad.left + plotW / 2;
          const y = pad.top + plotH - ((Number(ds.data[i] || 0) / maxVal) * plotH);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();

        labels.forEach((_, i) => {
          const x = n > 1 ? pad.left + stepX * i : pad.left + plotW / 2;
          const y = pad.top + plotH - ((Number(ds.data[i] || 0) / maxVal) * plotH);
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(x, y, 3.5, 0, Math.PI * 2);
          ctx.fill();
        });
      });

      const labelStep = Math.max(1, Math.ceil(n / 6));
      ctx.fillStyle = theme.muted;
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      labels.forEach((lbl, i) => {
        if (i % labelStep !== 0 && i !== n - 1) return;
        const x = n > 1 ? pad.left + stepX * i : pad.left + plotW / 2;
        const text = String(lbl).length > 8 ? String(lbl).slice(0, 7) + '…' : String(lbl);
        ctx.fillText(text, x, pad.top + plotH + 8);
      });
    }

    _renderPie(ctx, width, height, labels, ds, theme) {
      const values = (ds.data || []).map((v) => Math.max(0, Number(v) || 0));
      const total = values.reduce((a, b) => a + b, 0);
      const colors = ds.backgroundColor || ['#603aff', '#eaff3d', '#ff4d8d', '#22c55e', '#38bdf8'];

      const legendW = Math.min(140, width * 0.42);
      const chartAreaW = width - legendW;
      const cx = chartAreaW / 2;
      const cy = height / 2;
      const r = Math.max(30, Math.min(chartAreaW, height) / 2 - 14);

      if (total <= 0) {
        ctx.fillStyle = theme.muted;
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('データなし', width / 2, height / 2);
        return;
      }

      let startAngle = -Math.PI / 2;
      values.forEach((v, i) => {
        const slice = (v / total) * Math.PI * 2;
        ctx.fillStyle = colors[i % colors.length];
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, startAngle, startAngle + slice);
        ctx.closePath();
        ctx.fill();
        startAngle += slice;
      });

      if (this.type === 'doughnut') {
        ctx.fillStyle = theme.bg;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.56, 0, Math.PI * 2);
        ctx.fill();
      }

      // Legend
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const maxLegend = Math.min(labels.length, 6);
      const startY = Math.max(16, cy - (maxLegend * 22) / 2);
      for (let i = 0; i < maxLegend; i++) {
        const y = startY + i * 22;
        ctx.fillStyle = colors[i % colors.length];
        ctx.fillRect(chartAreaW + 8, y - 5, 10, 10);
        ctx.fillStyle = theme.text;
        const pct = ((values[i] / total) * 100).toFixed(0);
        const text = `${String(labels[i]).slice(0, 8)} (${pct}%)`;
        ctx.fillText(text, chartAreaW + 24, y);
      }
    }

    _roundRect(ctx, x, y, w, h, r) {
      if (h <= 0 || w <= 0) return;
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, 0);
      ctx.arcTo(x, y + h, x, y, 0);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }
  }

  global.Chart = Chart;
})(typeof self !== 'undefined' ? self : window);
